import { ITEMS, RECIPES, USABLE, type Inventory, type ItemId, type Stats } from "@mpgame/shared";
import { api } from "./api";
import { startGame, type GameHandle } from "./game";
import { GOALS, itemName, lang, t } from "./i18n";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, on: boolean) => $(id).classList.toggle("hidden", !on);

// Static texts in the page: data-i18n (text), data-i18n-ph (placeholder), data-i18n-title (tooltip).
document.documentElement.lang = lang;
document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n as never)));
document.querySelectorAll<HTMLInputElement>("[data-i18n-ph]").forEach((el) => (el.placeholder = t(el.dataset.i18nPh as never)));
document.querySelectorAll<HTMLElement>("[data-i18n-title]").forEach((el) => (el.title = t(el.dataset.i18nTitle as never)));
$("helpText").innerHTML = t("helpText");
const built = new Date(__BUILD__);
document.querySelectorAll(".version").forEach((el) => (el.textContent = `${t("version")}: ${built.toLocaleString(lang)}`));

let game: GameHandle | null = null;

function setScreen(s: "login" | "lobby" | "game") {
  show("login", s === "login");
  show("lobby", s === "lobby");
  for (const id of ["hud", "hotbar"]) show(id, s === "game");
  if (s !== "game") for (const id of ["craft", "help", "centerBtn"]) show(id, false);
}

async function showLobby(message = "") {
  setScreen("lobby");
  $("msg").textContent = message;
  try {
    const worlds = await api.worlds();
    const box = $("worlds");
    if (!worlds.length) {
      const p = document.createElement("p");
      p.textContent = t("noWorlds");
      box.replaceChildren(p);
      return;
    }
    box.replaceChildren(...worlds.map((w) => {
      const b = document.createElement("button");
      b.className = "secondary";
      b.textContent = `${w.name} · ${w.code} · ${w.players} ${t("online")}`;
      b.onclick = () => play(w.code);
      return b;
    }));
  } catch {
    api.logout();
    setScreen("login");
  }
}

function play(code: string) {
  code = code.trim().toUpperCase();
  if (!code) return;
  setScreen("game");
  $("info").textContent = t("connecting");
  inv = {};
  goalIndex = -1;
  selected = null;
  game = startGame($("game"), api.token, code, {
    onInfo: (text) => ($("info").textContent = text),
    onInv: renderInventory,
    onToast: toast,
    onFollow: (following) => show("centerBtn", !following),
    onClose: (reason) => { leave(); void showLobby(reason); },
  });
  if (!localStorage.getItem("helpSeen")) { show("help", true); localStorage.setItem("helpSeen", "1"); }
}

function leave() {
  game?.destroy();
  game = null;
}

// ---- Toasts ----
let toastTimer = 0;
function toast(text: string) {
  const el = $("toast");
  el.textContent = text;
  show("toast", true);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => show("toast", false), 3000);
}

// ---- Goals ----
let goalIndex = -1;
function renderGoal(stats: Stats) {
  const next = GOALS.findIndex((g) => !(stats[g.stat] > 0));
  if (goalIndex !== -1 && next !== goalIndex) toast(next === -1 ? t("allDone") : t("goalDone"));
  goalIndex = next;
  if (next === -1) { show("goal", false); return; }
  show("goal", true);
  $("goalTitle").textContent = `🎯 ${t("goal", next + 1, GOALS.length)}: ${GOALS[next].title}`;
  $("goalHow").textContent = GOALS[next].how;
}

// ---- Inventory, hotbar and crafting ----
let inv: Inventory = {};
let selected: ItemId | null = null; // null = bare hands

function renderInventory(items: Inventory, stats: Stats) {
  inv = items;
  renderGoal(stats);
  const have = (k: ItemId) => inv[k] ?? 0;
  if (selected && have(selected) < 1) { selected = null; game?.setItem(null); }

  // Materials line (everything that is not a hotbar item)
  const materials = (Object.keys(ITEMS) as ItemId[]).filter((k) => !USABLE.includes(k) && have(k) > 0);
  $("inv").textContent = materials.map((k) => `${ITEMS[k].icon} ${have(k)}`).join("   ") || t("invEmpty");

  // Hotbar: bare hands + every usable item you own
  const buttons: HTMLButtonElement[] = [];
  const add = (label: string, title: string, item: ItemId | null) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.title = title;
    b.classList.toggle("sel", item === selected);
    b.onclick = () => { selected = item; game?.setItem(item); renderInventory(inv, stats); toast(title); };
    buttons.push(b);
  };
  add("✋", t("hands"), null);
  for (const k of USABLE) if (have(k) > 0) add(`${ITEMS[k].icon} ${have(k)}`, itemName(k), k);
  $("hotbar").replaceChildren(...buttons);

  // Crafting panel
  $("craftList").replaceChildren(...RECIPES.map((r) => {
    const b = document.createElement("button");
    const cost = (Object.entries(r.needs) as [ItemId, number][]).map(([k, n]) => `${n} ${ITEMS[k].icon}`).join(" + ");
    const out = (Object.entries(r.out) as [ItemId, number][]).map(([k, n]) => `${n}× ${ITEMS[k].icon} ${itemName(k)}`).join(", ");
    b.innerHTML = `<b>${out}</b><span>${cost}</span>`;
    b.disabled = (Object.entries(r.needs) as [ItemId, number][]).some(([k, n]) => have(k) < n);
    b.onclick = () => game?.craft(r.id);
    return b;
  }));
}

$("craftBtn").onclick = () => { show("help", false); $("craft").classList.toggle("hidden"); };
$("helpBtn").onclick = () => { show("craft", false); $("help").classList.toggle("hidden"); };
$("helpClose").onclick = () => show("help", false);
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
$("leaveBtn").onclick = () => { leave(); void showLobby(); };

(window as unknown as { __started: boolean }).__started = true;
if (!$("boot").classList.contains("err")) show("boot", false);
if (api.hasToken()) void showLobby(); else setScreen("login");
