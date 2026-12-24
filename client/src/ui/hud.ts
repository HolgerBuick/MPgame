// The top bar (coins, wood, stone, backpack, level), things flying into it, the vehicle button, notices, emotes,
// day/rain messages.
import {
  ITEMS, ITEM_IDS, TILE, EMOTES, loadOf, isRaining, levelOf, type Inventory, type Notice,
} from "@mpgame/shared";
import { lang, t, tileName } from "../i18n";
import { currentSeason, darkness, dayTime } from "../daytime";
import { play as sound } from "../sfx";
import { $, el, show, toast } from "./dom";
import { game, inv, room, selection, stats } from "./state";
import { have } from "./format";
import { renderActions } from "./actions";

// ---- Messages about my things (rammed fences…), also from while I was away ----
let notices: { n: Notice; old: boolean }[] = [];
let noticeTimer = 0;
export function noticeText(n: Notice) {
  return t(n.k, n.who, tileName(n.tile ?? TILE.FENCE));
}
/** Shows a notice; several in a short time become one toast. */
export function showNotice(n: Notice, old: boolean) {
  notices.push({ n, old });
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
export function rideNow() { return game?.ride() ?? { flying: false, tractor: false, trailer: false }; }
export function renderFly() {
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

// ---- Top bar: coins, wood, stone (tap = backpack) ----
export function renderChips(instant = false) {
  const lv = levelOf(stats);
  $("cLevel").textContent = `⭐${lv.level}`;
  $("xpFill").style.width = `${Math.round(100 * (lv.xp - lv.from) / Math.max(1, lv.to - lv.from))}%`;
  countTo("cCoins", "🪙", have("coins"), instant);
  countTo("cWood", "🪵", have("wood"), instant);
  countTo("cStone", "🪨", have("stone"), instant);
  const load = loadOf(inv), cap = room.size;
  $("cLoad").textContent = `🎒 ${load}/${cap}`;
  $("cLoad").classList.toggle("full", load >= cap);
  $("cLoad").classList.toggle("warn", load < cap && load >= cap * 0.9); // nearly full: a warning before it stops
  renderFly();
}

/** The numbers in the top bar count up (or down) to their new value, and pop when they grow. */
export const shown: Record<string, number> = {};
export const counting: Record<string, number> = {};
/** A count short enough for the top bar on a phone: 9999, 12k, 1.2M. */
export const shortCount = (n: number) =>
  n >= 1e6 ? `${(Math.floor(n / 1e5) / 10).toLocaleString(lang)}M` : n >= 1e4 ? `${Math.floor(n / 1000)}k` : String(n);
export function countTo(id: string, icon: string, value: number, instant: boolean) {
  const from = shown[id] ?? value;
  shown[id] = value;
  cancelAnimationFrame(counting[id]);
  if (instant || from === value) { $(id).textContent = `${icon} ${shortCount(value)}`; return; }
  const start = performance.now(), dur = Math.min(900, 250 + Math.abs(value - from) * 20);
  const stepFn = (now: number) => {
    const k = Math.min(1, (now - start) / dur), v = Math.round(from + (value - from) * (1 - Math.pow(1 - k, 3)));
    $(id).textContent = `${icon} ${shortCount(v)}`;
    if (k < 1) counting[id] = requestAnimationFrame(stepFn);
  };
  counting[id] = requestAnimationFrame(stepFn);
}
export function popChip(id: string) {
  const e = $(id);
  e.classList.remove("pop");
  void e.offsetWidth; // restart the animation
  e.classList.add("pop");
}
/** What I just got flies from my figure into the top bar (coins, wood, stone to their counters, the rest into the backpack). */
export function flyGains(before: Inventory, after: Inventory) {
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
export function xpFloat(xp: number) {
  if (xp <= 0) return;
  const r = $("cLevel").getBoundingClientRect();
  const f = el("span", "xpFloat", `+${xp} ✨`);
  f.style.left = `${r.left}px`;
  f.style.top = `${r.bottom + 2}px`;
  $("fx").append(f);
  setTimeout(() => f.remove(), 1200);
}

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
  if (wasRaining !== null && rain !== wasRaining) toast(t(rain ? (currentSeason(game.now()) === "winter" ? "snow" : "rain") : "rainStop"));
  wasRaining = rain;
  if (selection?.animal) renderActions(); // the countdown
}, 1000);
setInterval(() => {
  if (!game) { wasDark = null; return; }
  const dark = darkness(dayTime(Date.now())) > 0.5;
  if (wasDark !== null && dark !== wasDark) toast(t(dark ? "evening" : "morning"));
  wasDark = dark;
}, 5000);
