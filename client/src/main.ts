import { TILES } from "@mpgame/shared";
import { api } from "./api";
import { startGame, type GameHandle } from "./game";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const show = (id: string, on: boolean) => $(id).classList.toggle("hidden", !on);

let game: GameHandle | null = null;
let heldDirs = new Set<string>();

function setScreen(s: "login" | "lobby" | "game") {
  show("login", s === "login");
  show("lobby", s === "lobby");
  for (const id of ["hud", "palette", "dpad"]) show(id, s === "game");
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
  game = startGame($("game"), api.token, code, {
    onInfo: (t) => ($("info").textContent = t),
    onClose: (reason) => { leave(); void showLobby(reason); },
  });
  game.setTile(2);
}

function leave() {
  game?.destroy();
  game = null;
  heldDirs.clear();
}

// Palette: one button per tile type.
const palette = $("palette");
TILES.forEach((t) => {
  const b = document.createElement("button");
  b.title = t.name;
  b.style.background = "#" + t.color.toString(16).padStart(6, "0");
  b.onclick = () => {
    game?.setTile(t.id);
    palette.querySelectorAll("button").forEach((x) => x.classList.toggle("sel", x === b));
  };
  if (t.id === 2) b.classList.add("sel");
  palette.appendChild(b);
});

// On-screen d-pad (shown on touch devices).
$("dpad").querySelectorAll<HTMLButtonElement>("button[data-d]").forEach((b) => {
  const d = b.dataset.d!;
  const update = () => {
    let x = 0, y = 0;
    for (const h of heldDirs) { const [a, c] = h.split(",").map(Number); x += a; y += c; }
    game?.setDir(Math.sign(x), Math.sign(y));
  };
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); heldDirs.add(d); update(); });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, () => { heldDirs.delete(d); update(); });
});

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
