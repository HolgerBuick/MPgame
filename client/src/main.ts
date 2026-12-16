import { CROPS, ITEMS, ITEM_IDS, canAfford, type ActionOption, type Inventory, type ItemId, type Stats } from "@mpgame/shared";
import { ApiError, api } from "./api";
import { startGame, type GameHandle, type Selection } from "./game";
import { GOALS, actionName, itemName, lang, t, tileName } from "./i18n";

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
let sheet: "bag" | "market" | "menu" | null = null;

function setScreen(s: "login" | "lobby" | "game") {
  show("login", s === "login");
  show("lobby", s === "lobby");
  show("hud", s === "game");
  show("bottom", s === "game");
  if (s !== "game") { closeSheet(); showActions(null); }
}

let lobbyRetry = 0;
async function showLobby(message = "") {
  clearTimeout(lobbyRetry);
  setScreen("lobby");
  $("msg").textContent = message;
  try {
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
    // No answer (e.g. the server is restarting for an update): keep the login and try again shortly.
    $("msg").textContent = t("retrying");
    lobbyRetry = window.setTimeout(() => { if (!game) void showLobby(message); }, 3000);
  }
}

function play(code: string) {
  code = code.trim().toUpperCase();
  if (!code) return;
  setScreen("game");
  inv = {};
  stats = {};
  world = { name: "", code };
  goalIndex = -1;
  renderChips();
  game = startGame($("game"), api.token, code, {
    onWorld: (name, c) => { world = { name, code: c }; if (sheet === "menu") renderSheet(); },
    onTileIcons: (icons) => (tileIcons = icons),
    onSelect: showActions,
    onInv: (items, st) => { inv = items; stats = st; renderChips(); renderGoal(); renderSheet(); renderActions(); },
    onToast: toast,
    onFollow: (following) => show("centerBtn", !following),
    onClose: (reason) => { leave(); void showLobby(reason); },
  });
  if (!localStorage.getItem("helpSeen2")) { openSheet("menu"); localStorage.setItem("helpSeen2", "1"); }
}

function leave() {
  game?.destroy();
  game = null;
}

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
  game?.setBottomInset(covered("actions") + covered("sheet"));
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
    };
    return b;
  }));
  updateInset();
}
$("actionsClose").onclick = () => game?.deselect();

// ---- Bottom sheets: backpack, market, menu ----
function openSheet(kind: "bag" | "market" | "menu") {
  if (sheet === kind) { closeSheet(); return; } // the same button again closes it
  game?.deselect();
  sheet = kind;
  renderSheet();
}
function closeSheet() {
  sheet = null;
  renderSheet();
}

function itemLine(k: ItemId, extra: string, buttons: HTMLButtonElement[] = []) {
  const row = el("div", "line");
  row.append(el("span", "ic", ITEMS[k].icon), el("span", "nm", `${itemName(k)}${extra ? `<small>${extra}</small>` : ""}`), el("span", "n", String(have(k))), ...buttons);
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
    $("sheetTitle").textContent = `🎒 ${t("backpack")}`;
    const groups: [string, ItemId[]][] = [
      [t("materials"), ["coins", "wood", "stone"]],
      [t("seedsGroup"), ITEM_IDS.filter((k) => ITEMS[k].kind === "seed")],
      [t("produce"), ITEM_IDS.filter((k) => ITEMS[k].kind === "produce")],
    ];
    for (const [title, ids] of groups) {
      parts.push(el("h4", "", title));
      for (const k of ids) {
        const crop = seedCrop(k);
        const extra = crop?.yields ? `${t("grows")} ${duration(crop.growMs)} → ${list(crop.yields)}`
          : crop ? `${t("grows")} ${duration(crop.growMs)}`
          : ITEMS[k].sell ? `${t("sell")}: ${ITEMS[k].sell} 🪙 ${t("each")}` : "";
        parts.push(itemLine(k, extra));
      }
    }
    parts.push(btn(`🏪 ${t("market")}`, () => openSheet("market"), false, "bigBtn"));
  } else if (sheet === "market") {
    $("sheetTitle").textContent = `🏪 ${t("market")} · 🪙 ${have("coins")}`;
    parts.push(el("h4", "", t("sell")), el("p", "", t("sellHint")));
    const sellable = ITEM_IDS.filter((k) => ITEMS[k].sell && have(k) > 0);
    if (!sellable.length) parts.push(el("p", "", t("nothingToSell")));
    for (const k of sellable) {
      const price = ITEMS[k].sell!;
      parts.push(itemLine(k, `${price} 🪙 ${t("each")}`, [
        btn(`1`, () => game?.sell(k, 1)),
        btn(`${t("all")} +${price * have(k)} 🪙`, () => game?.sell(k, have(k))),
      ]));
    }
    parts.push(el("h4", "", t("buy")), el("p", "", t("buyHint")));
    for (const k of ITEM_IDS.filter((x) => ITEMS[x].buy)) {
      const price = ITEMS[k].buy!;
      const crop = seedCrop(k);
      const extra = `${price} 🪙${crop ? ` · ${duration(crop.growMs)} → ${list(crop.yields ?? {})}` : ""}`;
      parts.push(itemLine(k, extra, [
        btn("+1", () => game?.buy(k, 1), have("coins") < price),
        btn("+5", () => game?.buy(k, 5), have("coins") < price * 5),
      ]));
    }
  } else {
    $("sheetTitle").textContent = `☰ ${world.name || t("menu")}`;
    parts.push(el("p", "", t("invite")), el("div", "code", world.code || "…"));
    parts.push(el("h4", "", t("help")), el("div", "", t("helpText")));
    parts.push(btn(t("leave"), () => { leave(); void showLobby(); }, false, "bigBtn red"));
    parts.push(el("p", "", `${t("version")}: ${built.toLocaleString(lang)}`));
  }
  $("sheetBody").replaceChildren(...parts);
  updateInset();
}

$("menuBtn").onclick = () => openSheet("menu");
$("chips").onclick = () => openSheet("bag");
$("bagBtn").onclick = () => openSheet("bag");
$("marketBtn").onclick = () => openSheet("market");
$("sheetClose").onclick = closeSheet;
$("centerBtn").onclick = () => game?.recenter();

$("loginBtn").onclick = async () => {
  try { await api.login($<HTMLInputElement>("name").value); await showLobby(); }
  catch (e) { alert((e as Error).message); }
};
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
