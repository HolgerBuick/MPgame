import {
  CRAFTS, CROPS, ITEMS, ITEM_IDS, PLANE_CARGO, TRAILER_SIZE, TILE, canAfford, capacityOf, loadOf, takesRoom,
  type ActionOption, type Inventory, type ItemId, type Notice, type Stats,
} from "@mpgame/shared";
import { ApiError, api, type AdminUser, type AdminWorld, type Me } from "./api";
import { startGame, type GameHandle, type Selection } from "./game";
import { GOALS, actionName, itemName, lang, t, tileName, tr } from "./i18n";
import { isMuted, play as sound, setMuted } from "./sfx";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, on: boolean) => $(id).classList.toggle("hidden", !on);
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", html = "") => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};

// Static texts in the page: data-i18n (text), data-i18n-ph (placeholder), data-i18n-title (tooltip).
document.documentElement.lang = lang;
document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((e) => (e.textContent = t(e.dataset.i18n as never)));
document.querySelectorAll<HTMLInputElement>("[data-i18n-ph]").forEach((e) => (e.placeholder = t(e.dataset.i18nPh as never)));
document.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((e) => (e.title = t(e.dataset.i18nTitle as never)));
const built = new Date(__BUILD__);
document.querySelectorAll(".version").forEach((e) => (e.textContent = `${t("version")}: ${built.toLocaleString(lang)}`));

let game: GameHandle | null = null;
let world = { name: "", code: "" };
let inv: Inventory = {};
let stats: Stats = {};
let tileIcons: string[] = [];
let selection: Selection | null = null;
/** The open bottom sheet (only one at a time; the action bar is closed while one is open). */
let sheet: "bag" | "market" | "menu" | "store" | null = null;
/** The storehouse shown in the "store" sheet (tile index) and what is in it. */
let storeAt = -1;
let storeItems: Inventory = {};

type Screen = "login" | "lobby" | "game" | "password" | "admin";
function setScreen(s: Screen) {
  show("login", s === "login");
  show("lobby", s === "lobby");
  show("pwPanel", s === "password");
  show("admin", s === "admin");
  show("hud", s === "game");
  show("bottom", s === "game");
  if (s !== "game") { closeSheet(); showActions(null); }
}

let lobbyRetry = 0;
let account: Me | null = null;
const errText = (e: unknown) => tr((e as Error).message);

async function showLobby(message = "") {
  clearTimeout(lobbyRetry);
  setScreen("lobby");
  $("msg").textContent = message;
  try {
    account = await api.me();
    if (account.mustChange) { showPassword(); return; }
    $("meName").textContent = `👤 ${account.name}`;
    show("adminBtn", account.admin);
    const worlds = await api.worlds();
    const box = $("worlds");
    if (!worlds.length) { box.replaceChildren(el("p", "", t("noWorlds"))); return; }
    box.replaceChildren(...worlds.map((w) => {
      const b = el("button", "secondary");
      b.textContent = `${w.name} · ${w.code} · ${w.players} ${t("online")}`;
      b.onclick = () => play(w.code);
      return b;
    }));
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) { api.logout(); setScreen("login"); return; } // the login really is invalid
    if (e instanceof ApiError && e.message === "mustChange") { showPassword(); return; }
    // No answer (e.g. the server is restarting for an update): keep the login and try again shortly.
    $("msg").textContent = t("retrying");
    lobbyRetry = window.setTimeout(() => { if (!game) void showLobby(message); }, 3000);
  }
}

function play(code: string) {
  code = code.trim().toUpperCase();
  if (!code) return;
  setScreen("game");
  armed = null;
  waiting = 0;
  show("mode", false);
  inv = {};
  stats = {};
  world = { name: "", code };
  goalIndex = -1;
  renderChips();
  game = startGame($("game"), api.token, code, {
    onWorld: (name, c) => { world = { name, code: c }; if (sheet === "menu") renderSheet(); },
    onTileIcons: (icons) => (tileIcons = icons),
    onSelect: showActions,
    onInv: (items, st) => { inv = items; stats = st; renderChips(); renderGoal(); renderSheet(); renderActions(); renderMode(); },
    onToast: toast,
    onQueue: (n) => { waiting = n; renderMode(); },
    onFollow: (following) => show("centerBtn", !following),
    onClose: (reason) => { leave(); void showLobby(reason); },
    onNotice: (n, old) => { notices.push({ n, old }); showNotices(); },
    onStorage: (i, items) => { if (i === storeAt) { storeItems = items; if (sheet === "store") renderSheet(); } },
    onOpen: (kind, i) => {
      if (kind === "store") { storeAt = i; storeItems = {}; }
      sheet = null; // (re)open, also if it was open
      openSheet(kind);
    },
    onFlying: () => renderFly(),
  });
  renderFly();
  if (!localStorage.getItem("helpSeen2")) { openSheet("menu"); localStorage.setItem("helpSeen2", "1"); }
}

function leave() {
  game?.destroy();
  game = null;
}

// ---- Messages about my things (rammed fences…), also from while I was away ----
let notices: { n: Notice; old: boolean }[] = [];
let noticeTimer = 0;
function noticeText(n: Notice) {
  return t(n.k, n.who, tileName(n.tile ?? TILE.FENCE));
}
function showNotices() {
  clearTimeout(noticeTimer);
  noticeTimer = window.setTimeout(() => { // collect a moment, then one toast
    const old = notices.filter((x) => x.old).map((x) => noticeText(x.n));
    const fresh = notices.filter((x) => !x.old).map((x) => noticeText(x.n));
    notices = [];
    if (old.length) { toast(t("whileAway", [...new Set(old)].join(" · "))); sound("alert"); }
    else if (fresh.length) toast(fresh[fresh.length - 1]);
  }, 300);
}

// ---- Plane: take off / land ----
function renderFly() {
  show("flyBtn", have("plane") > 0);
  $("flyBtn").textContent = game?.flying() ? t("land") : t("takeOff");
}
$("flyBtn").onclick = () => game?.fly(!game.flying());

// ---- Toasts ----
let toastTimer = 0;
function toast(text: string) {
  $("toast").textContent = text;
  show("toast", true);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => show("toast", false), 3500);
}

// ---- Small helpers for amounts ----
const have = (k: ItemId) => inv[k] ?? 0;
const list = (items: Inventory) => (Object.entries(items) as [ItemId, number][]).map(([k, n]) => `${n} ${ITEMS[k].icon}`).join(" + ");
const missing = (cost: Inventory): Inventory => {
  const out: Inventory = {};
  for (const [k, n] of Object.entries(cost) as [ItemId, number][]) if (have(k) < n) out[k] = n - have(k);
  return out;
};
const named = (items: Inventory) => (Object.entries(items) as [ItemId, number][]).map(([k, n]) => `${n} ${ITEMS[k].icon} ${itemName(k)}`).join(", ");
const duration = (ms: number) => (ms >= 90_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 1000)} s`);
const seedCrop = (k: ItemId) => Object.values(CROPS).find((c) => c.seed === k);

// ---- Top bar: coins, wood, stone (tap = backpack) ----
function renderChips() {
  $("cCoins").textContent = `🪙 ${have("coins")}`;
  $("cWood").textContent = `🪵 ${have("wood")}`;
  $("cStone").textContent = `🪨 ${have("stone")}`;
  const load = loadOf(inv), cap = capacityOf(inv);
  $("cLoad").textContent = `🎒 ${load}/${cap}`;
  $("cLoad").classList.toggle("full", load >= cap);
  renderFly();
}

// ---- Goals ----
let goalIndex = -1;
function renderGoal() {
  const next = GOALS.findIndex((g) => !(stats[g.stat] > 0));
  if (goalIndex !== -1 && next !== goalIndex) toast(next === -1 ? t("allDone") : t("goalDone"));
  goalIndex = next;
  if (next === -1) { show("goal", false); return; }
  show("goal", true);
  $("goalTitle").textContent = `🎯 ${t("goal", next + 1, GOALS.length)}: ${GOALS[next].title}`;
  $("goalHow").textContent = GOALS[next].how;
}
// Tap the goal to fold its explanation away (or back).
$("goal").classList.toggle("small", localStorage.getItem("goalSmall") === "1");
$("goal").onclick = () => localStorage.setItem("goalSmall", $("goal").classList.toggle("small") ? "1" : "0");

// ---- Action bar: what can be done on the tapped tile ----
function actionIcon(o: ActionOption): string {
  const sow: Record<string, string> = { "sow:wheat": "🌾", "sow:carrot": "🥕", "sow:pumpkin": "🎃" };
  if (sow[o.id]) return sow[o.id];
  if (o.id === "plantTree") return "🌳";
  if (o.id === "remove") return "🔨";
  if (o.id === "ram") return "💥";
  return o.tile !== undefined && tileIcons[o.tile] ? `<img src="${tileIcons[o.tile]}" alt="" />` : "❓";
}

function actionLines(o: ActionOption): string[] {
  const crop = o.crop ? CROPS[o.crop] : undefined;
  const lines = [Object.keys(o.cost).length ? list(o.cost) : t("free")];
  if (crop) lines.push(`${t("grows")} ${duration(crop.growMs)}`);
  if (crop?.yields) lines.push(`→ ${list(crop.yields)}`);
  if (o.id === "remove") lines.push(`${list(o.gives)} ${t("back")}`);
  return lines;
}

/** Tell the game how much of the screen the bottom menus cover (beyond the always-visible buttons). */
function updateInset() {
  const covered = (id: string) => ($(id).classList.contains("hidden") ? 0 : $(id).offsetHeight + 8);
  game?.setBottomInset(covered("actions") + covered("sheet") + covered("mode"));
}

function showActions(sel: Selection | null) {
  selection = sel;
  if (sel) closeSheet();
  renderActions();
}

function renderActions() {
  const sel = selection;
  show("actions", !!sel);
  updateInset();
  if (!sel) return;
  $<HTMLImageElement>("actionsIcon").src = tileIcons[sel.tile] ?? "";
  $("actionsTitle").textContent = tileName(sel.tile);
  $("actionList").replaceChildren(...sel.options.map((o) => {
    const ok = canAfford(inv, o.cost);
    const b = el("button", ok ? "act" : "act no");
    const lines = actionLines(o);
    if (!ok) lines[0] = `<span class="miss">${t("missing")}: ${list(missing(o.cost))}</span>`;
    b.innerHTML = `<span class="ic">${actionIcon(o)}</span><b>${actionName(o.id)}</b>${lines.map((l) => `<small>${l}</small>`).join("")}`;
    b.onclick = () => {
      if (!ok) {
        const miss = missing(o.cost);
        const buyable = (Object.keys(miss) as ItemId[]).some((k) => ITEMS[k].buy);
        toast(t(buyable ? "needMore" : "needMaterial", named(miss)));
        return;
      }
      game?.act(sel.x, sel.y, o.id);
      arm(o); // keep it chosen: further taps do the same
    };
    return b;
  }));
  updateInset();
}
$("actionsClose").onclick = () => game?.deselect();

// ---- Repeat mode: the chosen action stays active, every tap on a tile does it there ----
let armed: ActionOption | null = null;
let waiting = 0;
function arm(o: ActionOption | null) {
  armed = o;
  game?.setArmed(o?.id ?? null);
  renderMode();
}
function renderMode() {
  show("mode", !!armed);
  updateInset();
  if (!armed) return;
  $("modeIcon").innerHTML = actionIcon(armed);
  $("modeTitle").textContent = actionName(armed.id);
  const cost = Object.keys(armed.cost).length
    ? `${list(armed.cost)} · ${t("youHave", (Object.keys(armed.cost) as ItemId[]).map((k) => `${have(k)} ${ITEMS[k].icon}`).join(" "))}`
    : t("free");
  $("modeSub").textContent = `${t("repeatHint")} · ${cost}${waiting ? ` · ${t("waiting", waiting)}` : ""}`;
}
$("modeDone").onclick = () => arm(null);

// ---- Bottom sheets: backpack, market, menu ----
function openSheet(kind: "bag" | "market" | "menu" | "store") {
  if (sheet === kind) { closeSheet(); return; } // the same button again closes it
  game?.deselect();
  sheet = kind;
  renderSheet();
}
function closeSheet() {
  sheet = null;
  renderSheet();
}

function itemLine(k: ItemId, extra: string, buttons: HTMLButtonElement[] = [], count = have(k)) {
  const row = el("div", "line");
  row.append(el("span", "ic", ITEMS[k].icon), el("span", "nm", `${itemName(k)}${extra ? `<small>${extra}</small>` : ""}`), el("span", "n", String(count)), ...buttons);
  return row;
}
function btn(label: string, onclick: () => void, disabled = false, cls = "") {
  const b = el("button", cls);
  b.textContent = label;
  b.disabled = disabled;
  b.onclick = onclick;
  return b;
}

function renderSheet() {
  show("sheet", !!sheet);
  $("bagBtn").classList.toggle("on", sheet === "bag");
  $("marketBtn").classList.toggle("on", sheet === "market");
  if (!sheet) { updateInset(); return; }
  const parts: HTMLElement[] = [];

  if (sheet === "bag") {
    $("sheetTitle").textContent = `🎒 ${t("backpack")} · ${t("load", loadOf(inv), capacityOf(inv))}`;
    parts.push(el("p", "", t("bagInfo", TRAILER_SIZE, PLANE_CARGO)));
    const groups: [string, ItemId[]][] = [
      [t("materials"), ["coins", "wood", "stone", "iron", "gold"]],
      [t("seedsGroup"), ITEM_IDS.filter((k) => ITEMS[k].kind === "seed")],
      [t("produce"), ITEM_IDS.filter((k) => ITEMS[k].kind === "produce")],
      [t("tools"), ITEM_IDS.filter((k) => ITEMS[k].kind === "tool" || ITEMS[k].kind === "weapon")],
    ];
    for (const [title, ids] of groups) {
      parts.push(el("h4", "", title));
      for (const k of ids) {
        const crop = seedCrop(k);
        const extra = crop?.yields ? `${t("grows")} ${duration(crop.growMs)} → ${list(crop.yields)}`
          : crop ? `${t("grows")} ${duration(crop.growMs)}`
          : k === "tractor" ? t("tractorInfo")
          : k === "plane" ? t("planeInfo", PLANE_CARGO)
          : k === "rocket" ? t("rocketInfo")
          : k === "gold" ? `${t("goldInfo")} · ${t("sell")}: ${ITEMS[k].sell} 🪙`
          : k === "iron" ? `${t("ironInfo")} · ${t("sell")}: ${ITEMS[k].sell} 🪙`
          : ITEMS[k].sell ? `${t("sell")}: ${ITEMS[k].sell} 🪙 ${t("each")}` : "";
        // things that take room can be thrown away (a way out when the backpack is full)
        const drop = takesRoom(k) && have(k) > 0
          ? [btn("🗑", () => {
              const n = have(k);
              if (n === 1 || confirm(t("dropConfirm", n, `${ITEMS[k].icon} ${itemName(k)}`))) game?.drop(k, n);
            }, false, "drop")]
          : [];
        parts.push(itemLine(k, extra, drop));
      }
    }
    parts.push(btn(`🏪 ${t("market")}`, () => openSheet("market"), false, "bigBtn"));
  } else if (sheet === "market") {
    $("sheetTitle").textContent = `🏪 ${t("market")} · 🪙 ${have("coins")}`;
    const here = !!game?.nearMarket();
    marketWasNear = here;
    if (here) parts.push(el("p", "note", `✅ ${t("atMarket")}`));
    else parts.push(el("p", "note warn", t("notAtMarket")), btn(t("goToMarket"), () => game?.gotoMarket(), false, "bigBtn"));
    parts.push(el("h4", "", t("sell")), el("p", "", t("sellHint")));
    const sellable = ITEM_IDS.filter((k) => ITEMS[k].sell && have(k) > 0);
    if (!sellable.length) parts.push(el("p", "", t("nothingToSell")));
    for (const k of sellable) {
      const price = ITEMS[k].sell!;
      parts.push(itemLine(k, `${price} 🪙 ${t("each")}`, [
        btn(`1`, () => game?.sell(k, 1), !here),
        btn(`${t("all")} +${price * have(k)} 🪙`, () => game?.sell(k, have(k)), !here),
      ]));
    }
    parts.push(el("h4", "", t("buy")), el("p", "", t("buyHint")));
    for (const k of ITEM_IDS.filter((x) => ITEMS[x].buy)) {
      const price = ITEMS[k].buy!;
      if (ITEMS[k].kind === "tool") { // vehicles: one is enough
        const info = k === "plane" ? t("planeInfo", PLANE_CARGO) : t("tractorInfo");
        parts.push(itemLine(k, `${price} 🪙 · ${have(k) ? t("owned") : info}`, [btn("+1", () => game?.buy(k, 1), !here || have("coins") < price || have(k) > 0)]));
        continue;
      }
      const crop = seedCrop(k);
      const extra = `${price} 🪙${crop ? ` · ${duration(crop.growMs)} → ${list(crop.yields ?? {})}` : k === "rocket" ? ` · ${t("rocketInfo")}` : ""}`;
      parts.push(itemLine(k, extra, [
        btn("+1", () => game?.buy(k, 1), !here || have("coins") < price),
        btn("+5", () => game?.buy(k, 5), !here || have("coins") < price * 5),
      ]));
    }
    parts.push(el("h4", "", `🔧 ${t("workshop")}`), el("p", "", t("workshopHint")));
    for (const [k, cost] of Object.entries(CRAFTS) as [ItemId, Inventory][]) {
      const can = canAfford(inv, cost) && !have(k);
      const missingText = have(k) ? t("owned") : canAfford(inv, cost) ? "" : ` · ${t("missing")}: ${list(missing(cost))}`;
      parts.push(itemLine(k, `${list(cost)}${missingText}`, [btn(t("build"), () => game?.craft(k), !can || !here)]));
    }
  } else if (sheet === "store") {
    $("sheetTitle").textContent = `🏚 ${t("storehouse")}`;
    const here = !!game?.near(storeAt);
    storeWasNear = here;
    parts.push(el("p", here ? "" : "note warn", here ? t("storeHint") : t("goCloser")));
    parts.push(el("h4", "", `${t("inStore")} · ${loadOf(storeItems)}/500`));
    const stored = (Object.keys(storeItems) as ItemId[]).filter((k) => (storeItems[k] ?? 0) > 0);
    if (!stored.length) parts.push(el("p", "", t("storeEmpty")));
    const room = capacityOf(inv) - loadOf(inv);
    for (const k of stored) {
      const n = storeItems[k] ?? 0;
      parts.push(itemLine(k, "", [
        btn("1", () => game?.store(storeAt, k, -1), !here || room < 1),
        btn(`${t("takeOut")} ${Math.min(n, room)}`, () => game?.store(storeAt, k, -Math.min(n, room)), !here || room < 1),
      ], n));
    }
    parts.push(el("h4", "", `🎒 ${t("backpack")} · ${t("load", loadOf(inv), capacityOf(inv))}`));
    for (const k of ITEM_IDS.filter((x) => takesRoom(x) && have(x) > 0)) {
      parts.push(itemLine(k, "", [
        btn("1", () => game?.store(storeAt, k, 1), !here),
        btn(`${t("putIn")} ${have(k)}`, () => game?.store(storeAt, k, have(k)), !here),
      ]));
    }
  } else {
    $("sheetTitle").textContent = `☰ ${world.name || t("menu")}`;
    parts.push(el("p", "", t("invite")), el("div", "code", world.code || "…"));
    parts.push(btn(`${isMuted() ? "🔇" : "🔊"} ${t("sound")}: ${isMuted() ? t("off") : t("on")}`, () => { setMuted(!isMuted()); renderSheet(); }, false, "bigBtn"));
    parts.push(el("h4", "", t("help")), el("div", "", t("helpText")));
    parts.push(btn(t("leave"), () => { leave(); void showLobby(); }, false, "bigBtn red"));
    parts.push(el("p", "", `${t("version")}: ${built.toLocaleString(lang)}`));
  }
  $("sheetBody").replaceChildren(...parts);
  updateInset();
}

// While the market or a storehouse is open, its buttons turn on as soon as the figure gets there.
let marketWasNear = false, storeWasNear = false;
setInterval(() => {
  if (sheet === "market" && !!game?.nearMarket() !== marketWasNear) renderSheet();
  if (sheet === "store" && !!game?.near(storeAt) !== storeWasNear) renderSheet();
}, 400);

$("menuBtn").onclick = () => openSheet("menu");
$("chips").onclick = () => openSheet("bag");
$("bagBtn").onclick = () => openSheet("bag");
$("marketBtn").onclick = () => openSheet("market");
$("sheetClose").onclick = closeSheet;
$("centerBtn").onclick = () => game?.recenter();

// ---- Login, new account, password ----
async function enter(kind: "login" | "register") {
  const name = $<HTMLInputElement>("name").value.trim(), pw = $<HTMLInputElement>("password").value;
  if (!name || !pw) { $("loginMsg").textContent = t("fillIn"); return; }
  $("loginMsg").textContent = "";
  try {
    account = kind === "login" ? await api.login(name, pw) : await api.register(name, pw);
    $<HTMLInputElement>("password").value = "";
    if (account.mustChange) showPassword(); else await showLobby();
  } catch (e) {
    $("loginMsg").textContent = e instanceof ApiError && e.status === 0 ? t("retrying") : errText(e);
  }
}
$("loginBtn").onclick = () => enter("login");
$("registerBtn").onclick = () => enter("register");
$("password").onkeydown = (e) => { if (e.key === "Enter") void enter("login"); };
$("logoutBtn").onclick = () => { api.logout(); account = null; $("loginMsg").textContent = ""; setScreen("login"); };

function showPassword() {
  setScreen("password");
  const forced = !!account?.mustChange;
  show("pwNote", forced);
  show("pwCancel", !forced);
  for (const id of ["pwOld", "pwNew", "pwNew2"]) $<HTMLInputElement>(id).value = "";
  $("pwMsg").textContent = "";
}
$("pwBtn").onclick = showPassword;
$("pwCancel").onclick = () => void showLobby();
$("pwSave").onclick = async () => {
  const old = $<HTMLInputElement>("pwOld").value, pw = $<HTMLInputElement>("pwNew").value;
  if (pw !== $<HTMLInputElement>("pwNew2").value) { $("pwMsg").textContent = t("pwMismatch"); return; }
  try {
    account = await api.changePassword(old, pw);
    await showLobby(t("pwChanged"));
  } catch (e) { $("pwMsg").textContent = errText(e); }
};

// ---- Admin: all worlds and players ----
let adminTab: "worlds" | "users" = "worlds";
const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString(lang, { dateStyle: "short", timeStyle: "short" }) : t("never"));
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

async function showAdmin(tab = adminTab) {
  adminTab = tab;
  setScreen("admin");
  $("tabWorlds").classList.toggle("on", tab === "worlds");
  $("tabUsers").classList.toggle("on", tab === "users");
  const body = $("adminBody");
  try {
    if (tab === "worlds") renderAdminWorlds(await api.admin.worlds());
    else renderAdminUsers(await api.admin.users());
  } catch (e) {
    body.replaceChildren(el("p", "err", esc(errText(e))));
  }
}

/** Runs an admin action, then shows the list again (or the error). */
async function adminDo(action: () => Promise<unknown>, done = "") {
  try { await action(); await showAdmin(); if (done) toastAdmin(done); }
  catch (e) { alert(errText(e)); }
}
const toastAdmin = (text: string) => $("adminBody").prepend(el("p", "note", esc(text)));

function renderAdminWorlds(worlds: AdminWorld[]) {
  const parts: HTMLElement[] = [];
  if (worlds.length) {
    parts.push(btn(`🗑 ${t("deleteAll")} (${worlds.length})`, () => {
      if (confirm(t("confirmDelAll", worlds.length))) void adminDo(async () => {
        const r = await api.admin.deleteAllWorlds();
        return r;
      }, t("deletedN", worlds.length));
    }, false, "bigBtn red"));
  } else parts.push(el("p", "", t("noneYet")));
  for (const w of worlds) {
    const item = el("div", "item", `<b>${esc(w.name)}</b> · ${esc(w.code)}${w.players ? ` · 🟢 ${w.players} ${t("online")}` : ""}
      <div class="sub">${t("owner")}: ${esc(w.ownerName)} · ${t("members")}: ${esc(w.memberNames.join(", "))}<br>${t("created")}: ${when(w.created)}</div>`);
    const row = el("div", "row2");
    row.append(
      btn(`▶ ${t("enter")}`, () => play(w.code)),
      btn(`🗑 ${t("del")}`, () => { if (confirm(t("confirmDelWorld", w.name))) void adminDo(() => api.admin.deleteWorld(w.id)); }, false, "danger"),
    );
    item.append(row);
    parts.push(item);
  }
  $("adminBody").replaceChildren(...parts);
}

function renderAdminUsers(list: AdminUser[]) {
  const parts: HTMLElement[] = [];
  for (const u of list) {
    const mine = u.id === account?.id;
    const item = el("div", "item", `<b>${esc(u.name)}</b>${u.admin ? '<span class="badge">Admin</span>' : ""}
      <div class="sub">${t("created")}: ${when(u.created)} · ${t("lastLogin")}: ${when(u.lastLogin)}<br>${t("worlds")}: ${esc(u.worlds.join(", ") || "—")}</div>`);
    const row = el("div", "row2");
    row.append(btn(t("changePw"), () => {
      if (mine) { showPassword(); return; }
      const pw = prompt(t("newPwFor", u.name));
      if (pw) void adminDo(() => api.admin.setPassword(u.id, pw), t("pwChanged"));
    }));
    if (!mine) {
      row.append(
        btn(u.admin ? t("removeAdmin") : t("makeAdmin"), () => void adminDo(() => api.admin.setAdmin(u.id, !u.admin))),
        btn(`🗑 ${t("del")}`, () => { if (confirm(t("confirmDelUser", u.name))) void adminDo(() => api.admin.deleteUser(u.id)); }, false, "danger"),
      );
    }
    item.append(row);
    parts.push(item);
  }
  $("adminBody").replaceChildren(...parts);
}
$("adminBtn").onclick = () => void showAdmin("worlds");
$("adminBack").onclick = () => void showLobby();
$("tabWorlds").onclick = () => void showAdmin("worlds");
$("tabUsers").onclick = () => void showAdmin("users");
$("createBtn").onclick = async () => {
  try { const w = await api.createWorld($<HTMLInputElement>("newName").value); play(w.code); }
  catch (e) { $("msg").textContent = (e as Error).message; }
};
$("joinBtn").onclick = () => play($<HTMLInputElement>("joinCode").value);

// ---- Installing as an app (PWA): Android/Chrome offer it through "beforeinstallprompt" ----
interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> }
let installPrompt: InstallPrompt | null = null;
const showInstall = (on: boolean) => document.querySelectorAll(".installBtn").forEach((b) => b.classList.toggle("hidden", !on));
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault(); // show our own button instead of the browser's banner
  installPrompt = e as InstallPrompt;
  showInstall(true);
});
window.addEventListener("appinstalled", () => { installPrompt = null; showInstall(false); });
document.querySelectorAll<HTMLButtonElement>(".installBtn").forEach((b) => (b.onclick = async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  await installPrompt.userChoice;
  installPrompt = null;
  showInstall(false);
}));
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});

$<HTMLInputElement>("name").value = localStorage.getItem("name") ?? "";

(window as unknown as { __started: boolean }).__started = true;
if (!$("boot").classList.contains("err")) show("boot", false);
if (api.hasToken()) void showLobby(); else setScreen("login");
