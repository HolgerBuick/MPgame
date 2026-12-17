import {
  CRAFTS, CROPS, ITEMS, ITEM_IDS, PLANE_CARGO, TRAILER_SIZE, TILE, WORLD_H, WORLD_W, EMOTES, canAfford, capacityOf, loadOf, takesRoom,
  VEHICLES, VEHICLE_ROOM, STORE_SIZE,
  ANIMALS, ANIMAL_KINDS, RECIPES, RECIPE_IDS, isRaining, levelOf, GOALS as GOAL_REWARDS, goalKey, DAILY_GIFTS,
  type ActionOption, type Inventory, type ItemId, type Notice, type Order, type Stats, type VehicleKind,
} from "@mpgame/shared";
import { ApiError, api, type AdminUser, type AdminWorld, type Me } from "./api";
import { startGame, type GameHandle, type Selection } from "./game";
import { GOALS, actionName, animalName, itemName, lang, t, tileName, tr } from "./i18n";
import { drawMap } from "./minimap";
import { darkness, dayTime } from "./daytime";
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
let sheet: Sheet | null = null;
type Sheet = "bag" | "market" | "menu" | "store" | "map";
/** The storehouse shown in the "store" sheet (tile index) and what is in it. */
let storeAt = -1;
let storeItems: Inventory = {};
/** the market orders of this world */
let orders: Order[] = [];
/** the open tab of the market sheet */
let marketTab: "sell" | "buy" | "animals" | "vehicles" = "sell";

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
  goalPending = false;
  renderChips(true);
  game = startGame($("game"), api.token, code, {
    onWorld: (name, c) => { world = { name, code: c }; if (sheet === "menu") renderSheet(); },
    onTileIcons: (icons) => (tileIcons = icons),
    onSelect: showActions,
    onInv: (items, st) => {
      const first = !Object.keys(stats).length && !Object.keys(inv).length;
      if (!first) { flyGains(inv, items); xpFloat(levelOf(st).xp - levelOf(stats).xp); }
      inv = items; stats = st; renderChips(first); renderGoal(); renderSheet(); renderActions(); renderMode(); renderReady(); },
    onReward: (r) => {
      if (r.why === "level") celebrate({ icon: "⭐", title: t("levelTitle", r.level ?? 1), sub: t("levelSub"), gives: r.gives, sound: "levelUp" });
      else if (r.why === "goal") { goalPending = false; celebrate({ icon: "🎯", title: t("goalTitle"), sub: "", gives: r.gives, sound: "fanfare" }); }
      else if (r.why === "daily") dailyOpened(r.streak ?? 1, r.gives);
    },
    onDaily: (d) => showDaily(d.streak),
    onToast: toast,
    onQueue: (n) => { waiting = n; renderMode(); },
    onFollow: (following) => show("centerBtn", !following),
    onClose: (reason) => { leave(); void showLobby(reason); },
    onNotice: (n, old) => { notices.push({ n, old }); showNotices(); },
    onStorage: (i, items) => { if (i === storeAt) { storeItems = items; if (sheet === "store") renderSheet(); renderActions(); } },
    onOpen: (kind) => {
      sheet = null; // (re)open, also if it was open
      openSheet(kind);
    },
    onRide: () => { renderChips(); renderSheet(); renderActions(); },
    onVehicles: () => { if (sheet) renderSheet(); renderActions(); },
    onOrders: (list, done) => {
      orders = list;
      if (done) toast(done.who === account?.id ? t("youDelivered", done.order.reward) : t("orderDone", done.name, `${done.order.n} ${ITEMS[done.order.item].icon}`, done.order.reward));
      if (sheet === "market") renderSheet();
    },
    onMoved: (items, into) => {
      const where = into === "store" ? "🏚" : into === "bag" ? "🎒" : into === "gone" ? "🗑" : ITEMS[into].icon;
      toast(`${list(items)} → ${where}`);
    },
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

// ---- The vehicle button at the top: land / get off the tractor / take off ----
function rideNow() { return game?.ride() ?? { flying: false, tractor: false, trailer: false }; }
function renderFly() {
  const r = rideNow();
  const label = r.flying ? t("land") : r.tractor ? t("getOff") : have("plane") > 0 ? t("takeOff") : "";
  show("flyBtn", !!label);
  $("flyBtn").textContent = label;
}
$("flyBtn").onclick = () => {
  const r = rideNow();
  if (r.flying) game?.fly(false);
  else if (r.tractor) game?.drive(false);
  else game?.fly(true); // walks to the plane first if it stands elsewhere
};

// ---- Toasts ----
/** Short messages above the bottom bar: a few at once, each fades after a while (the same one isn't repeated). */
function toast(text: string) {
  const box = $("toasts");
  for (const old of Array.from(box.children)) if (old.textContent === text) old.remove();
  const d = el("div", "toast");
  d.textContent = text;
  box.append(d);
  while (box.children.length > 3) box.firstElementChild!.remove();
  setTimeout(() => { d.style.opacity = "0"; setTimeout(() => d.remove(), 400); }, 3500);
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
function renderChips(instant = false) {
  const lv = levelOf(stats);
  $("cLevel").textContent = `⭐${lv.level}`;
  $("xpFill").style.width = `${Math.round(100 * (lv.xp - lv.from) / Math.max(1, lv.to - lv.from))}%`;
  countTo("cCoins", "🪙", have("coins"), instant);
  countTo("cWood", "🪵", have("wood"), instant);
  countTo("cStone", "🪨", have("stone"), instant);
  const load = loadOf(inv), cap = capacityOf(rideNow());
  $("cLoad").textContent = `🎒 ${load}/${cap}`;
  $("cLoad").classList.toggle("full", load >= cap);
  renderFly();
}

/** The numbers in the top bar count up (or down) to their new value, and pop when they grow. */
const shown: Record<string, number> = {};
const counting: Record<string, number> = {};
function countTo(id: string, icon: string, value: number, instant: boolean) {
  const from = shown[id] ?? value;
  shown[id] = value;
  cancelAnimationFrame(counting[id]);
  if (instant || from === value) { $(id).textContent = `${icon} ${value}`; return; }
  const start = performance.now(), dur = Math.min(900, 250 + Math.abs(value - from) * 20);
  const stepFn = (now: number) => {
    const k = Math.min(1, (now - start) / dur), v = Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3)));
    $(id).textContent = `${icon} ${v}`;
    if (k < 1) counting[id] = requestAnimationFrame(stepFn);
  };
  counting[id] = requestAnimationFrame(stepFn);
}
function popChip(id: string) {
  const e = $(id);
  e.classList.remove("pop");
  void e.offsetWidth; // restart the animation
  e.classList.add("pop");
}
/** What I just got flies from my figure into the top bar (coins, wood, stone to their counters, the rest into the backpack). */
function flyGains(before: Inventory, after: Inventory) {
  const from = game?.meOnScreen();
  if (!from) return;
  let k = 0;
  for (const id of ITEM_IDS) {
    const d = (after[id] ?? 0) - (before[id] ?? 0);
    if (d <= 0 || ITEMS[id].kind === "tool") continue;
    const target = id === "coins" ? "cCoins" : id === "wood" ? "cWood" : id === "stone" ? "cStone" : "cLoad";
    const to = $(target).getBoundingClientRect();
    for (let n = 0; n < Math.min(d, id === "coins" ? 8 : 4) && k < 14; n++, k++) {
      const f = el("span", "flyer", ITEMS[id].icon);
      $("fx").append(f);
      const sx = from.x + (Math.random() - 0.5) * 30, sy = from.y + (Math.random() - 0.5) * 20;
      const mx = (sx + to.left) / 2 + (Math.random() - 0.5) * 120, my = Math.min(sy, to.top) - 40 - Math.random() * 60;
      const ex = to.left + to.width / 2 - 11, ey = to.top + to.height / 2 - 13;
      const anim = f.animate([
        { transform: `translate(${sx - 11}px, ${sy - 13}px) scale(0.6)`, opacity: 0 },
        { transform: `translate(${sx - 11}px, ${sy - 33}px) scale(1.3)`, opacity: 1, offset: 0.18 },
        { transform: `translate(${mx}px, ${my}px) scale(1.1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(${ex}px, ${ey}px) scale(0.7)`, opacity: 0.9 },
      ], { duration: 750 + Math.random() * 200, delay: k * 55, easing: "ease-in", fill: "backwards" });
      anim.onfinish = () => { f.remove(); popChip(target); };
    }
  }
}
/** "+3 ✨" rising from the level star when experience comes in. */
function xpFloat(xp: number) {
  if (xp <= 0) return;
  const r = $("cLevel").getBoundingClientRect();
  const f = el("span", "xpFloat", `+${xp} ✨`);
  f.style.left = `${r.left}px`;
  f.style.top = `${r.bottom + 2}px`;
  $("fx").append(f);
  setTimeout(() => f.remove(), 1200);
}

// ---- The celebration card (a level, a goal reward, the daily gift); more than one wait their turn ----
type Party = { icon: string; title: string; sub: string; gives?: Inventory; sound?: Parameters<typeof sound>[0]; days?: number; button?: string; onButton?: () => void };
const parties: Party[] = [];
function celebrate(p: Party) {
  parties.push(p);
  if (parties.length === 1) showParty();
}
function showParty() {
  const p = parties[0];
  if (!p) { show("celebrate", false); return; }
  show("celebrate", true);
  $("celIcon").textContent = p.icon;
  $("celTitle").textContent = p.title;
  $("celSub").textContent = p.sub;
  show("celSub", !!p.sub);
  $("celGives").replaceChildren(...(Object.entries(p.gives ?? {}) as [ItemId, number][]).map(([k, n], i) => {
    const s = el("span", "", `+${n} ${ITEMS[k].icon}`);
    s.style.animationDelay = `${0.25 + i * 0.12}s`;
    return s;
  }));
  show("celDays", p.days !== undefined);
  if (p.days !== undefined) {
    const day = ((p.days - 1) % DAILY_GIFTS.length) + 1, opened = !p.onButton;
    $("celDays").replaceChildren(...DAILY_GIFTS.map((g, i) => {
      const d = el("div", i + 1 < day || (opened && i + 1 === day) ? "done" : i + 1 === day ? "today" : "",
        `${t("dailyDay", i + 1)}<b>${g.gold ? "🥇" : "🪙"}</b>${g.coins}`);
      return d;
    }));
  }
  $("celBtn").textContent = p.button ?? t("great");
  if (p.sound) sound(p.sound);
  if (p.gives) { confetti(); setTimeout(() => sound("claim"), 350); }
}
$("celBtn").onclick = () => {
  const p = parties[0];
  if (p?.onButton) { p.onButton(); return; } // (the card changes when the answer comes)
  parties.shift();
  showParty();
};
function confetti() {
  const colors = ["#ffd34d", "#ff6b6b", "#4dd2ff", "#7cff6b", "#ff8cf0", "#ffffff"];
  for (let i = 0; i < 70; i++) {
    const c = el("span", "confetti");
    c.style.left = `${Math.random() * 100}vw`;
    c.style.background = colors[i % colors.length];
    c.style.setProperty("--dx", `${(Math.random() - 0.5) * 160}px`);
    c.style.setProperty("--r", `${(Math.random() - 0.5) * 1440}deg`);
    c.style.animationDuration = `${1.6 + Math.random() * 1.6}s`;
    c.style.animationDelay = `${Math.random() * 0.4}s`;
    $("fx").append(c);
    setTimeout(() => c.remove(), 3800);
  }
}
// ---- The daily gift: shown when I come in, opened with a tap ----
function showDaily(streak: number) {
  celebrate({ icon: "🎁", title: t("dailyTitle"), sub: t("dailyHint"), days: streak, button: t("dailyOpen"), sound: "pop",
    onButton: () => { $<HTMLButtonElement>("celBtn").disabled = true; game?.claimDaily(); } });
}
function dailyOpened(streak: number, gives: Inventory) {
  $<HTMLButtonElement>("celBtn").disabled = false;
  const p = parties[0];
  const card = { icon: "🎉", title: t("dailyGot", streak), sub: "", days: streak, gives, sound: "gift" as const };
  if (p?.days !== undefined && p.onButton) { parties[0] = card; showParty(); } else celebrate(card);
}

// ---- Goals: one at a time; a finished one glows green until its reward is collected ----
let goalPending = false;
function currentGoal() { return GOAL_REWARDS.findIndex((g) => !stats[goalKey(g.stat)]); }
function renderGoal() {
  const k = currentGoal();
  if (k === -1 || !GOALS[k]) { show("goal", false); return; }
  show("goal", true);
  const done = stats[GOAL_REWARDS[k].stat] > 0, reward = list(GOAL_REWARDS[k].reward);
  const was = $("goal").classList.contains("claim");
  $("goal").classList.toggle("claim", done);
  if (done) {
    if (!was) sound("pop");
    $("goalTitle").textContent = t("goalClaim", GOALS[k].title, reward);
    $("goalHow").textContent = "";
  } else {
    $("goalTitle").innerHTML = `🎯 ${t("goal", k + 1, GOALS.length)}: ${GOALS[k].title} <span class="gr">· 🎁 ${reward}</span>`;
    $("goalHow").textContent = GOALS[k].how;
  }
}
// Tap the goal: collect its reward when done, otherwise fold its explanation away (or back).
$("goal").classList.toggle("small", localStorage.getItem("goalSmall") === "1");
$("goal").onclick = () => {
  const k = currentGoal();
  if (k >= 0 && stats[GOAL_REWARDS[k].stat] > 0) {
    if (!goalPending) { goalPending = true; game?.claimGoal(k); setTimeout(() => (goalPending = false), 3000); }
    return;
  }
  localStorage.setItem("goalSmall", $("goal").classList.toggle("small") ? "1" : "0");
};

// ---- "✨ Ready": ripe crops and my full animals nearby; a tap collects the nearest ----
function renderReady() {
  const r = game?.ready(14);
  if (!r || (!r.crops && !r.animals) || rideNow().flying) { show("readyBtn", false); return; }
  show("readyBtn", true);
  $("readyBtn").innerHTML = `${t("readyLine")}: ${[r.crops ? `🌾 ${r.crops}` : "", r.animals ? `🐾 ${r.animals}` : ""].filter(Boolean).join(" · ")}<small>${t("readyHint")}</small>`;
}
$("readyBtn").onclick = () => {
  const n = game?.ready(14).nearest;
  if (!n) return;
  if (n.animal !== undefined) game?.animal(n.animal, "collect");
  else game?.act(n.x, n.y, "harvest");
};
setInterval(() => { if (game) renderReady(); }, 1000);

// ---- Action bar: what can be done on the tapped tile ----
function actionIcon(o: ActionOption): string {
  const sow: Record<string, string> = { "sow:wheat": "🌾", "sow:carrot": "🥕", "sow:pumpkin": "🎃" };
  if (sow[o.id]) return sow[o.id];
  if (o.id === "plantTree") return "🌳";
  if (o.id === "fish") return "🎣";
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
  if (o.id === "fish") lines.push("→ 🐟 / 🐠");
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
  if (sel.vehicle || sel.store !== undefined || sel.animal || sel.kitchen !== undefined) { renderPlaceButtons(sel); updateInset(); return; }
  show("actionsIcon", true);
  $<HTMLImageElement>("actionsIcon").src = tileIcons[sel.tile] ?? "";
  $("actionsTitle").textContent = tileName(sel.tile);
  $("actionList").replaceChildren(...sel.options.map((o) => {
    const tool = !o.needs || have(o.needs) > 0;
    const ok = canAfford(inv, o.cost) && tool;
    const b = el("button", ok ? "act" : "act no");
    const lines = actionLines(o);
    if (!tool) lines[0] = `<span class="miss">${t("needs")}: ${ITEMS[o.needs!].icon} ${itemName(o.needs!)}</span>`;
    else if (!ok) lines[0] = `<span class="miss">${t("missing")}: ${list(missing(o.cost))}</span>`;
    b.innerHTML = `<span class="ic">${actionIcon(o)}</span><b>${actionName(o.id)}</b>${lines.map((l) => `<small>${l}</small>`).join("")}`;
    b.onclick = () => {
      if (!tool) { toast(t("needRod")); return; }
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

/** One big button in the action bar. */
function actButton(icon: string, title: string, lines: string[], ok: boolean, run: () => void) {
  const b = el("button", ok ? "act" : "act no");
  b.innerHTML = `<span class="ic">${icon}</span><b>${title}</b>${lines.map((l) => `<small>${l}</small>`).join("")}`;
  b.onclick = () => { if (ok) run(); };
  return b;
}
/** My vehicle or storehouse was tapped: a few direct buttons (each walks there by itself). */
function renderPlaceButtons(sel: Selection) {
  show("actionsIcon", false);
  const r = rideNow(), bag = loadOf(inv);
  const buttons: HTMLButtonElement[] = [];
  if (sel.vehicle) {
    const v = sel.vehicle, k = v.kind, size = VEHICLE_ROOM[k], load = loadOf(v.cargo ?? {});
    $("actionsTitle").textContent = `${ITEMS[k].icon} ${itemName(k)}${size ? ` · 📦 ${load}/${size}` : ""}`;
    if (k === "tractor") buttons.push(actButton("🚜", t("getIn").replace(/^\S+ /, ""), [t("goesThere")], !r.flying, () => { game?.drive(true); game?.deselect(); }));
    if (k === "plane") buttons.push(actButton("✈️", t("takeOff").replace(/^\S+ /, ""), [load ? t("takesLoad", load) : t("goesThere")], !r.flying, () => { game?.fly(true); game?.deselect(); }));
    if (k === "trailer") buttons.push(actButton("🔗", t("hitchOn").replace(/^\S+ /, ""), [r.tractor ? t("drivesThere") : t("needTractorShort")], r.tractor, () => { game?.hitch(true); game?.deselect(); }));
    if (size) {
      buttons.push(actButton("📥", t("loadIn"), [bag ? t("fromBag", bag) : t("bagEmpty"), load >= size ? t("vehicleFull") : ""], bag > 0 && load < size && !r.flying, () => game?.cargoAll(k, "in")));
      buttons.push(actButton("📤", t("unload"), [load ? list(v.cargo ?? {}) : t("empty")], load > 0 && !r.flying, () => game?.cargoAll(k, "out")));
    }
  } else if (sel.store !== undefined) {
    const i = sel.store;
    storeAt = i;
    $("actionsTitle").textContent = `🏚 ${t("storehouse")} · ${loadOf(storeItems)}/${STORE_SIZE}`;
    // my loaded vehicles standing next to it are emptied too
    const beside = (game?.myVehicles() ?? []).filter((v) => v.cargo && Math.hypot(v.x - (sel.x + 0.5), v.y - (sel.y + 0.5)) <= 3);
    const total = bag + beside.reduce((n, v) => n + loadOf(v.cargo ?? {}), 0);
    const what = [bag ? `🎒 ${bag}` : "", ...beside.map((v) => `${ITEMS[v.kind].icon} ${loadOf(v.cargo ?? {})}`)].filter(Boolean).join(" + ");
    buttons.push(actButton("📥", t("storeAll"), [what || t("bagEmpty")], total > 0, () => game?.storeAll(i)));
    buttons.push(actButton("📦", t("openStore"), [loadOf(storeItems) ? list(storeItems) : t("empty")], true, () => { game?.deselect(); sheet = null; openSheet("store"); }));
  } else if (sel.animal) {
    const a = sel.animal, def = ANIMALS[a.kind], now = game?.now() ?? Date.now();
    const product = `${ITEMS[def.product].icon} ${itemName(def.product)}`;
    const state = a.readyAt === null ? t("hungry") : now >= a.readyAt ? `${product}: ${t("readyNow")}` : `${product}: ${t("readyIn", duration(a.readyAt - now))}`;
    $("actionsTitle").textContent = `${def.icon} ${animalName(a.kind)} · ${state}`;
    const canFeed = canAfford(inv, def.feed);
    if (a.readyAt === null) buttons.push(actButton("🌾", t("feed"), [canFeed ? list(def.feed) : `<span class="miss">${t("missing")}: ${list(missing(def.feed))}</span>`, t("everyTime", ITEMS[def.product].icon, duration(def.everyMs))], canFeed, () => game?.animal(a.id, "feed")));
    else buttons.push(actButton(ITEMS[def.product].icon, t("collect"), [now >= a.readyAt ? `+1 ${product}` : t("readyIn", duration(a.readyAt - now))], now >= a.readyAt, () => game?.animal(a.id, "collect")));
    if (a.follow) buttons.push(actButton("📍", t("stay"), [t("followsYou")], true, () => { game?.animal(a.id, "stay"); }));
    else buttons.push(actButton("🐾", t("follow"), [t("staysHere")], true, () => { game?.animal(a.id, "follow"); }));
    buttons.push(actButton("🪙", t("sellAnimal"), [`+${def.sell} 🪙`], true, () => { if (confirm(`${def.icon} ${animalName(a.kind)}: ${t("sellAnimal")} (+${def.sell} 🪙)?`)) game?.animal(a.id, "sell"); }));
  } else if (sel.kitchen !== undefined) {
    const i = sel.kitchen;
    $("actionsTitle").textContent = `🍳 ${t("cookTitle")}`;
    for (const id of RECIPE_IDS) {
      const r = RECIPES[id], out = Object.keys(r.gives)[0] as ItemId, ok = canAfford(inv, r.cost);
      buttons.push(actButton(ITEMS[out].icon, itemName(out), [ok ? list(r.cost) : `<span class="miss">${t("missing")}: ${list(missing(r.cost))}</span>`, `→ ${ITEMS[out].sell} 🪙`], ok, () => game?.cook(i, id)));
    }
    const remove = sel.options.find((o) => o.id === "remove");
    if (remove) buttons.push(actButton("🔨", actionName("remove"), [`${list(remove.gives)} ${t("back")}`], true, () => game?.act(sel.x, sel.y, "remove")));
  }
  $("actionList").replaceChildren(...buttons);
}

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

// ---- Bottom sheets. Places (market, storehouse, a vehicle) all work the same way: the sheet says how far away it is
// (with a button to go there), then "from your backpack" (sell / put in / load), then what the place has
// (buy / take out / unload). Its buttons work once you stand next to it. ----
function openSheet(kind: Sheet) {
  if (sheet === kind) { closeSheet(); return; } // the same button again closes it
  game?.deselect();
  sheet = kind;
  $("sheetBody").scrollTop = 0; // a new sheet starts at the top
  if (kind === "store") {
    const mine = game?.myStores() ?? [];
    if (!mine.includes(storeAt)) { storeAt = mine[0] ?? -1; storeItems = {}; }
    if (storeAt >= 0) game?.store(storeAt); // ask what is inside
  }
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
const vehicleIcon = (k: VehicleKind) => ITEMS[k].icon;
const myVehicle = (k: VehicleKind) => game?.myVehicles().find((v) => v.kind === k);
const room = () => capacityOf(rideNow()) - loadOf(inv);
const takesRoomHeld = () => ITEM_IDS.filter((k) => takesRoom(k) && have(k) > 0);

/** "You are here" or "n tiles away" with a button to go there. */
function placeHead(parts: HTMLElement[], here: boolean, x: number, y: number) {
  if (here) { parts.push(el("p", "note", t("here"))); return; }
  const d = Math.max(1, Math.round(game?.dist(x, y) ?? 0));
  parts.push(el("p", "note warn", t("away", d)));
  parts.push(btn(rideNow().flying ? t("flyThere") : t("goThere"), () => game?.walkTo(x, y), false, "bigBtn"));
}
/** Rows of things with "1" and "all" buttons. */
function moveRows(parts: HTMLElement[], items: Inventory, allLabel: string, move: (k: ItemId, n: number) => void, can: boolean, max: (k: ItemId) => number = () => Infinity) {
  const ids = (Object.keys(items) as ItemId[]).filter((k) => takesRoom(k) && (items[k] ?? 0) > 0);
  if (!ids.length) { parts.push(el("p", "", t("empty"))); return; }
  for (const k of ids) {
    const n = items[k] ?? 0, m = Math.min(n, max(k));
    parts.push(itemLine(k, "", [btn("1", () => move(k, 1), !can || m < 1), btn(`${allLabel} ${Math.max(0, m)}`, () => move(k, m), !can || m < 1)], n));
  }
}


function renderSheet() {
  show("sheet", !!sheet);
  for (const [id, k] of [["bagBtn", "bag"], ["marketBtn", "market"], ["storeBtn", "store"], ["mapBtn", "map"]] as const) $(id).classList.toggle("on", sheet === k);
  if (!sheet) { updateInset(); return; }
  const parts: HTMLElement[] = [];
  const r = rideNow();

  if (sheet === "bag") {
    $("sheetTitle").textContent = `🎒 ${t("backpack")} · ${t("load", loadOf(inv), capacityOf(r))}`;
    parts.push(el("p", "", t("bagInfo", TRAILER_SIZE, PLANE_CARGO)));
    const groups: [string, ItemId[]][] = [
      [t("materials"), ["coins", "wood", "stone", "iron", "gold"]],
      [t("seedsGroup"), ITEM_IDS.filter((k) => ITEMS[k].kind === "seed")],
      [t("produce"), ITEM_IDS.filter((k) => ITEMS[k].kind === "produce")],
      [t("foodGroup"), ITEM_IDS.filter((k) => ITEMS[k].kind === "food")],
      [t("weapons"), ["rod", ...ITEM_IDS.filter((k) => ITEMS[k].kind === "weapon")]],
    ];
    for (const [title, ids] of groups) {
      parts.push(el("h4", "", title));
      for (const k of ids) {
        const crop = seedCrop(k);
        const extra = crop?.yields ? `${t("grows")} ${duration(crop.growMs)} → ${list(crop.yields)}`
          : crop ? `${t("grows")} ${duration(crop.growMs)}`
          : k === "rocket" ? t("rocketInfo")
          : k === "rod" ? t("rodInfo")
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
    // my animals: what they do, and a way to find them
    const pets = game?.myAnimals() ?? [];
    if (pets.length) {
      parts.push(el("h4", "", t("myAnimals")));
      const now = game?.now() ?? Date.now();
      for (const a of pets) {
        const def = ANIMALS[a.kind], d = Math.round(game?.dist(Math.floor(a.x), Math.floor(a.y)) ?? 0);
        const state = a.readyAt === null ? t("hungry") : now >= a.readyAt ? `${ITEMS[def.product].icon} ${t("readyNow")}` : t("readyIn", duration(a.readyAt - now));
        const row = el("div", "line");
        row.append(el("span", "ic", def.icon), el("span", "nm", `${animalName(a.kind)}<small>${state} · ${a.follow ? t("followsYou") : d <= 1 ? t("standsHere") : t("standsAway", d)}</small>`), el("span", "n", ""));
        if (!a.follow && d > 1) row.append(btn(t("goThere"), () => { game?.walkTo(Math.floor(a.x), Math.floor(a.y)); closeSheet(); }));
        parts.push(row);
      }
    }
    // my vehicles: where they stand (tap one on the map for its buttons)
    const owned = VEHICLES.filter((k) => have(k) > 0);
    if (owned.length) {
      parts.push(el("h4", "", t("vehicles")), el("p", "", t("vehiclesTapHint")));
      for (const k of owned) {
        const v = myVehicle(k);
        if (!v) { parts.push(itemLine(k, k === "plane" ? t("youFly") : k === "tractor" ? t("youDrive") : t("behindYou"), [], 1)); continue; }
        const d = Math.round(game?.dist(Math.floor(v.x), Math.floor(v.y)) ?? 0);
        const status = `${d <= 1 ? t("standsHere") : t("standsAway", d)}${v.cargo ? ` · 📦 ${list(v.cargo)}` : ""}`;
        parts.push(itemLine(k, status, d > 1 ? [btn(t("goThere"), () => { game?.walkTo(Math.floor(v.x), Math.floor(v.y)); closeSheet(); })] : [], 1));
      }
    }
  } else if (sheet === "market") {
    $("sheetTitle").textContent = `🏪 ${t("market")} · 🪙 ${have("coins")}`;
    const here = !!game?.nearMarket();
    const mi = game?.nearestMarket() ?? -1;
    placeHead(parts, here, mi % WORLD_W, Math.floor(mi / WORLD_W));
    // tabs, so the market isn't one long list; a badge says where something can be done right now
    const deliverable = orders.filter((o) => have(o.item) >= o.n).length;
    const sellCount = ITEM_IDS.filter((k) => ITEMS[k].sell && takesRoom(k) && have(k) > 0).length;
    const tabs = el("div", "mtabs");
    for (const [id, label, badge] of [["sell", `🪙 ${t("tabSell")}`, deliverable ? "📜" : sellCount ? String(sellCount) : ""], ["buy", `🌱 ${t("tabBuy")}`, ""],
      ["animals", `🐾 ${t("tabAnimals")}`, ""], ["vehicles", `🚜 ${t("tabVehicles")}`, ""]] as const) {
      const b = el("button", marketTab === id ? "on" : "", `${label}${badge ? `<i>${badge}</i>` : ""}`);
      b.onclick = () => { marketTab = id; renderSheet(); };
      tabs.append(b);
    }
    parts.push(tabs);
    // the orders everyone in this world can deliver (they pay more than selling)
    if (marketTab === "sell" && orders.length) {
      parts.push(el("h4", "", `📜 ${t("orders")}`), el("p", "", t("ordersHint")));
      for (const o of orders) {
        const row = itemLine(o.item, t("orderLine", o.reward, have(o.item), o.n), [btn(t("deliver"), () => game?.deliver(o.id), !here || have(o.item) < o.n, "deliver")], o.n);
        row.classList.add("order");
        parts.push(row);
      }
    }
    if (marketTab === "sell") {
    parts.push(el("h4", "", t("sellFromBag")));
    const sellable = ITEM_IDS.filter((k) => ITEMS[k].sell && takesRoom(k) && have(k) > 0);
    if (!sellable.length) parts.push(el("p", "", t("nothingToSell")));
    // harvest, catch and food in one go (materials and seeds stay: they are needed for building and sowing)
    const goods = sellable.filter((k) => ITEMS[k].kind === "produce" || ITEMS[k].kind === "food");
    const worth = goods.reduce((n, k) => n + (ITEMS[k].sell ?? 0) * have(k), 0);
    if (goods.length > 1) {
      const b = btn(`💰 ${t("sellAll")} +${worth} 🪙`, () => { for (const k of goods) game?.sell(k, have(k)); }, !here, "bigBtn");
      b.title = t("sellAllHint");
      parts.push(b);
    }
    for (const k of sellable) {
      const price = ITEMS[k].sell!;
      parts.push(itemLine(k, `${price} 🪙 ${t("each")}`, [
        btn("1", () => game?.sell(k, 1), !here),
        btn(`${t("all")} +${price * have(k)} 🪙`, () => game?.sell(k, have(k)), !here),
      ]));
    }
    }
    if (marketTab === "buy") {
    parts.push(el("h4", "", t("buy")));
    for (const k of ITEM_IDS.filter((x) => ITEMS[x].buy && ITEMS[x].kind !== "tool")) {
      const price = ITEMS[k].buy!;
      const crop = seedCrop(k);
      const extra = `${price} 🪙${crop ? ` · ${duration(crop.growMs)} → ${list(crop.yields ?? {})}` : k === "rocket" ? ` · ${t("rocketInfo")}` : ""}`;
      parts.push(itemLine(k, extra, [
        btn("+1", () => game?.buy(k, 1), !here || have("coins") < price),
        btn("+5", () => game?.buy(k, 5), !here || have("coins") < price * 5),
      ]));
    }
    }
    // animals: they follow me home
    if (marketTab === "animals") {
    parts.push(el("h4", "", `🐾 ${t("animalsTitle")}`), el("p", "", t("animalsHint")));
    for (const k of ANIMAL_KINDS) {
      const d = ANIMALS[k], mine = game?.myAnimals().filter((a) => a.kind === k).length ?? 0;
      const row = el("div", "line");
      row.append(el("span", "ic", d.icon), el("span", "nm", `${animalName(k)}<small>${t("everyTime", ITEMS[d.product].icon, duration(d.everyMs))} · 🌾 ${list(d.feed)}</small>`),
        el("span", "n", mine ? `×${mine}` : ""), btn(`${d.buy} 🪙`, () => game?.buyAnimal(k), !here || have("coins") < d.buy));
      parts.push(row);
    }
    }
    // vehicles: buy with coins, or build them in the workshop from materials; sell them back
    if (marketTab === "vehicles") {
    parts.push(el("h4", "", `${t("vehicles")} · 🔧 ${t("workshop")}`), el("p", "", t("vehiclesHint")));
    for (const k of [...VEHICLES, "rod"] as const) {
      const price = ITEMS[k].buy!, cost = CRAFTS[k] ?? {};
      if (have(k)) {
        parts.push(itemLine(k, `${t("owned")} · ${vehicleInfo(k)}`, [btn(t("sellFor", ITEMS[k].sell!), () => game?.sell(k, 1), !here)]));
        continue;
      }
      const can = canAfford(inv, cost);
      parts.push(itemLine(k, `${vehicleInfo(k)}<br>🔧 ${list(cost)}${can ? "" : ` · ${t("missing")}: ${list(missing(cost))}`}`, [
        btn(`${price} 🪙`, () => game?.buy(k, 1), !here || have("coins") < price),
        btn(t("build"), () => game?.craft(k), !here || !can),
      ]));
    }
    }
  } else if (sheet === "store") {
    const stores = game?.myStores() ?? [];
    if (storeAt < 0 || !stores.includes(storeAt)) {
      $("sheetTitle").textContent = `🏚 ${t("storehouse")}`;
      parts.push(el("p", "", t("noStore")));
    } else {
      const sx = storeAt % WORLD_W, sy = Math.floor(storeAt / WORLD_W);
      const here = !!game?.near(storeAt);
      $("sheetTitle").textContent = `🏚 ${t("storehouse")} · ${loadOf(storeItems)}/${STORE_SIZE}`;
      placeHead(parts, here, sx, sy);
      if (stores.length > 1) parts.push(el("p", "", t("moreStores", stores.length)));
      parts.push(el("h4", "", `${t("putInFromBag")} · ${t("load", loadOf(inv), capacityOf(r))}`));
      moveRows(parts, inv, t("all"), (k, n) => game?.store(storeAt, k, n), here, () => STORE_SIZE - loadOf(storeItems));
      parts.push(el("h4", "", t("inStore")));
      moveRows(parts, storeItems, t("takeOut"), (k, n) => game?.store(storeAt, k, -n), here, () => room());
      // a loaded vehicle of mine standing next to the storehouse: straight from it into the storehouse
      for (const v of game?.myVehicles() ?? []) {
        if (!v.cargo || Math.hypot(v.x - (sx + 0.5), v.y - (sy + 0.5)) > 3) continue;
        parts.push(el("h4", "", t("fromVehicle", `${vehicleIcon(v.kind)} ${itemName(v.kind)}`)));
        moveRows(parts, v.cargo, t("all"), (k, n) => game?.store(storeAt, k, n, v.kind), here, () => STORE_SIZE - loadOf(storeItems));
      }
    }
  } else if (sheet === "map") {
    $("sheetTitle").textContent = `🗺 ${t("map")} · ${world.name}`;
    parts.push(el("p", "", t(r.flying ? "mapFly" : "mapHint")));
    const canvas = document.createElement("canvas");
    canvas.id = "mapCanvas";
    canvas.onclick = (e) => {
      const box = canvas.getBoundingClientRect(), s = box.width / WORLD_W;
      const x = Math.floor((e.clientX - box.left) / s), y = Math.floor((e.clientY - box.top) / s);
      if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
      game?.walkTo(x, y);
      closeSheet();
    };
    parts.push(canvas);
  } else {
    $("sheetTitle").textContent = `☰ ${world.name || t("menu")}`;
    const lv = levelOf(stats);
    parts.push(el("h4", "", `⭐ ${t("level", lv.level)}`), el("div", "xpBar", `<i style="width:${Math.round(100 * (lv.xp - lv.from) / (lv.to - lv.from))}%"></i><span>${t("xpLine", lv.xp, lv.to)}</span>`));
    if ((stats.dailyStreak ?? 0) >= 2) parts.push(el("p", "", t("streak", stats.dailyStreak)));
    parts.push(el("p", "", t("invite")), el("div", "code", world.code || "…"));
    parts.push(btn(`${isMuted() ? "🔇" : "🔊"} ${t("sound")}: ${isMuted() ? t("off") : t("on")}`, () => { setMuted(!isMuted()); renderSheet(); }, false, "bigBtn"));
    // help: one fold-out section per topic, instead of a long wall of text
    parts.push(el("h4", "", t("help")));
    for (const part of t("helpText").split("<br><br>")) {
      const m = /^<b>(.*?)<\/b>(.*)$/s.exec(part);
      const d = el("details", "help", `<summary>${m ? m[1] : "…"}</summary><div>${(m ? m[2] : part).replace(/^\s*(–|<br>)\s*/, "")}</div>`);
      parts.push(d);
    }
    parts.push(btn(t("leave"), () => { leave(); void showLobby(); }, false, "bigBtn red"));
    parts.push(el("p", "", `${t("version")}: ${built.toLocaleString(lang)}`));
  }
  $("sheetBody").replaceChildren(...parts);
  if (sheet === "map") redrawMap();
  updateInset();
}
function redrawMap() {
  const c = document.getElementById("mapCanvas") as HTMLCanvasElement | null;
  if (c && game) drawMap(c, game.mapInfo(), account?.id ?? null);
}
setInterval(() => { if (sheet === "map") redrawMap(); }, 500); // players move

// ---- Emotes: a speech bubble over my figure ----
$("emotes").replaceChildren(...EMOTES.map((e) => {
  const b = el("button", "", e);
  b.onclick = () => { game?.emote(e); show("emotes", false); };
  return b;
}));
$("emoteBtn").onclick = () => show("emotes", $("emotes").classList.contains("hidden"));

// ---- Morning and nightfall are told once ----
let wasDark: boolean | null = null;
let wasRaining: boolean | null = null;
setInterval(() => {
  if (!game) { wasRaining = null; return; }
  const rain = isRaining(game.now());
  if (wasRaining !== null && rain !== wasRaining) toast(t(rain ? "rain" : "rainStop"));
  wasRaining = rain;
  if (selection?.animal) renderActions(); // the countdown
}, 1000);
setInterval(() => {
  if (!game) { wasDark = null; return; }
  const dark = darkness(dayTime(Date.now())) > 0.5;
  if (wasDark !== null && dark !== wasDark) toast(t(dark ? "evening" : "morning"));
  wasDark = dark;
}, 5000);
function vehicleInfo(k: VehicleKind | "rod") {
  if (k === "rod") return t("rodInfo");
  return k === "plane" ? t("planeInfo", PLANE_CARGO) : k === "trailer" ? t("trailerInfo", TRAILER_SIZE) : t("tractorInfo");
}

// While a place is open, its buttons turn on as soon as the figure gets there (and the distance stays current).
let placeSig = "";
setInterval(() => {
  if (!sheet || !game) return;
  let sig = "";
  if (sheet === "market") { const i = game.nearestMarket(); sig = `${game.nearMarket()}|${Math.round(game.dist(i % WORLD_W, Math.floor(i / WORLD_W)))}`; }
  else if (sheet === "store" && storeAt >= 0) sig = `${game.near(storeAt)}|${Math.round(game.dist(storeAt % WORLD_W, Math.floor(storeAt / WORLD_W)))}`;
  else if (sheet === "bag") sig = game.myVehicles().map((v) => Math.round(game!.dist(Math.floor(v.x), Math.floor(v.y)))).join(",");
  if (sig !== placeSig) { placeSig = sig; renderSheet(); }
}, 400);

$("menuBtn").onclick = () => openSheet("menu");
$("chips").onclick = () => openSheet("bag");
$("bagBtn").onclick = () => openSheet("bag");
$("marketBtn").onclick = () => openSheet("market");
$("storeBtn").onclick = () => openSheet("store");
$("mapBtn").onclick = () => openSheet("map");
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
