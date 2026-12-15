import { ITEMS, RECIPES, USABLE, type Inventory, type ItemId } from "@mpgame/shared";
import { api } from "./api";
import { startGame, type GameHandle } from "./game";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, on: boolean) => $(id).classList.toggle("hidden", !on);

let game: GameHandle | null = null;

function setScreen(s: "login" | "lobby" | "game") {
  show("login", s === "login");
  show("lobby", s === "lobby");
  for (const id of ["hud", "hotbar"]) show(id, s === "game");
}

async function showLobby(message = "") {
  setScreen("lobby");
  $("msg").textContent = message;
  try {
    const worlds = await api.worlds();
    const box = $("worlds");
    box.replaceChildren(...worlds.map((w) => {
      const b = document.createElement("button");
      b.className = "secondary";
      b.textContent = `${w.name} · ${w.code} · ${w.players} online`;
      b.onclick = () => play(w.code);
      return b;
    }));
  } catch {
    api.logout();
    setScreen("login");
  }
}

function play(code: string) {
  code = code.trim();
  if (!code) return;
  setScreen("game");
  $("info").textContent = "Connecting…";
  inv = {};
  selected = null;
  game = startGame($("game"), api.token, code, {
    onInfo: (t) => ($("info").textContent = t),
    onInv: renderInventory,
    onClose: (reason) => { leave(); void showLobby(reason); },
  });
}

function leave() {
  game?.destroy();
  game = null;
  show("craft", false);
}

// ---- Inventory, hotbar and crafting ----
let inv: Inventory = {};
let selected: ItemId | null = null; // null = bare hands

const chip = (item: ItemId, n: number) => `${ITEMS[item].icon} ${n}`;

function renderInventory(items: Inventory) {
  inv = items;
  const have = (k: ItemId) => inv[k] ?? 0;
  if (selected && have(selected) < 1) { selected = null; game?.setItem(null); }

  // Materials line (everything that is not a hotbar item)
  const materials = (Object.keys(ITEMS) as ItemId[]).filter((k) => !USABLE.includes(k) && have(k) > 0);
  $("inv").textContent = materials.map((k) => chip(k, have(k))).join("   ") || "Gather wood and stone: select ✋ and tap a tree or rock";

  // Hotbar: bare hands + every usable item you own
  const bar = $("hotbar");
  const buttons: HTMLButtonElement[] = [];
  const add = (label: string, title: string, item: ItemId | null) => {
    const b = document.createElement("button");
    b.textContent = label;
    b.title = title;
    b.classList.toggle("sel", item === selected);
    b.onclick = () => { selected = item; game?.setItem(item); renderInventory(inv); };
    buttons.push(b);
  };
  add("✋", "Hands: chop, mine, pick up, harvest", null);
  for (const k of USABLE) if (have(k) > 0) add(`${ITEMS[k].icon} ${have(k)}`, ITEMS[k].name, k);
  bar.replaceChildren(...buttons);

  // Crafting panel
  const list = $("craftList");
  list.replaceChildren(...RECIPES.map((r) => {
    const b = document.createElement("button");
    const cost = (Object.entries(r.needs) as [ItemId, number][]).map(([k, n]) => `${n}${ITEMS[k].icon}`).join(" ");
    const out = (Object.entries(r.out) as [ItemId, number][]).map(([k, n]) => `${n}× ${ITEMS[k].icon} ${ITEMS[k].name}`).join(", ");
    b.textContent = `${out}  ←  ${cost}`;
    b.disabled = (Object.entries(r.needs) as [ItemId, number][]).some(([k, n]) => have(k) < n);
    b.onclick = () => game?.craft(r.id);
    return b;
  }));
}

$("craftBtn").onclick = () => $("craft").classList.toggle("hidden");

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

if (api.hasToken()) void showLobby(); else setScreen("login");
