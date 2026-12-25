// Rewards on screen: the celebration card (level, goal, daily gift), confetti, the goal banner and the "✨ Ready"
// button.
import {
  ITEMS, GOALS as GOAL_REWARDS, goalKey, DAILY_GIFTS, xpOf, endlessGoal, ENDLESS_KEY, type Inventory, type ItemId,
} from "@mpgame/shared";
import { calm } from "../motion";
import { GOALS, statText, t } from "../i18n";
import { play as sound } from "../sfx";
import { $, el, show, toast, toastAction } from "./dom";
import { pushOn, pushSupported, setPush } from "./remind";
import { game, goalPending, setGoalPending, stats } from "./state";
import { rideNow } from "./hud";
import { list } from "./format";

// ---- The celebration card (a level, a goal reward, the daily gift); more than one wait their turn ----
export type Party = { icon: string; title: string; sub: string; gives?: Inventory; sound?: Parameters<typeof sound>[0]; days?: number; button?: string; onButton?: () => void };
export const parties: Party[] = [];
/** Leaving a world: cards that waited for their turn belong to it. */
export function clearParties() {
  parties.length = 0;
  heldDaily = 0;
  show("celebrate", false);
}
export function celebrate(p: Party) {
  parties.push(p);
  if (parties.length === 1) showParty();
}
export function showParty() {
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
export function confetti() {
  if (calm()) return;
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
/** A gift held back: a brand-new player first plays a little (the first goal), then gets it. */
let heldDaily = 0;
export function offerDaily(streak: number) {
  if (xpOf(stats) === 0) heldDaily = streak; else showDaily(streak);
}
/** The first goal reward came: now the waiting daily gift. */
export function releaseDaily() {
  const s = heldDaily;
  heldDaily = 0;
  if (s) showDaily(s);
}
export function showDaily(streak: number) {
  celebrate({ icon: "🎁", title: t("dailyTitle"), sub: t("dailyHint"), days: streak, button: t("dailyOpen"), sound: "pop",
    onButton: () => { $<HTMLButtonElement>("celBtn").disabled = true; game?.claimDaily(); } });
}
export function dailyOpened(streak: number, gives: Inventory) {
  $<HTMLButtonElement>("celBtn").disabled = false;
  const p = parties[0];
  const card = { icon: "🎉", title: t("dailyGot", streak), sub: "", days: streak, gives, sound: "gift" as const };
  if (p?.days !== undefined && p.onButton) { parties[0] = card; showParty(); } else celebrate(card);
}

// ---- Goals: one at a time; a finished one glows green until its reward is collected ----
/** For the first goals an arrow in the world shows where to tap (the game finds the nearest place). */
const HINT_GOALS = 6;
/** The goal shown now: the first fixed one not collected, then the endless ones after them (index ≥ GOALS.length). */
export function currentGoal() {
  const k = GOAL_REWARDS.findIndex((g) => !stats[goalKey(g.stat)]);
  return k >= 0 ? k : GOAL_REWARDS.length + (stats[ENDLESS_KEY] ?? 0);
}
/** A goal's counter, how many it needs, its reward, title and how-to text. */
function goalInfo(k: number) {
  if (k < GOAL_REWARDS.length) return { stat: GOAL_REWARDS[k].stat, n: 1, reward: GOAL_REWARDS[k].reward, title: GOALS[k].title, how: GOALS[k].how };
  const e = endlessGoal(k - GOAL_REWARDS.length);
  return { ...e, title: statText(e.stat, e.n), how: t("endlessHow", Math.min(stats[e.stat] ?? 0, e.n), e.n) };
}
export function renderGoal() {
  const k = currentGoal(), g = goalInfo(k);
  show("goal", true);
  const done = (stats[g.stat] ?? 0) >= g.n, reward = list(g.reward);
  game?.setHint(k < HINT_GOALS && !done ? GOAL_REWARDS[k].stat : null);
  const was = $("goal").classList.contains("claim");
  $("goal").classList.toggle("claim", done);
  if (done) {
    if (!was) sound("pop");
    $("goalTitle").textContent = t("goalClaim", g.title, reward);
    $("goalHow").textContent = "";
  } else {
    const num = k < GOALS.length ? t("goal", k + 1, GOALS.length) : t("goal", k + 1, "∞");
    $("goalTitle").innerHTML = `🎯 ${num}: ${g.title} <span class="gr">· 🎁 ${reward}</span>`;
    $("goalHow").textContent = g.how;
  }
}
// Tap the goal: collect its reward when done, otherwise fold its explanation away (or back).
$("goal").classList.toggle("small", localStorage.getItem("goalSmall") === "1");
$("goal").onclick = () => {
  const k = currentGoal(), g = goalInfo(k);
  if ((stats[g.stat] ?? 0) >= g.n) {
    if (!goalPending) { setGoalPending(true); game?.claimGoal(k); setTimeout(() => setGoalPending(false), 3000); }
    return;
  }
  localStorage.setItem("goalSmall", $("goal").classList.toggle("small") ? "1" : "0");
};

// ---- "✨ Ready": ripe crops and my full animals nearby; a tap collects the nearest ----
export function renderReady() {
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

// ---- Welcome back: what happened while I was away, and one tap to harvest it all ----
/** Away at least this long before the card shows. */
const WELCOME_AFTER_MS = 30 * 60_000;
export function welcomeBack(lastSeen: number) {
  const away = Date.now() - lastSeen;
  if (!lastSeen || away < WELCOME_AFTER_MS || !game) return;
  const r = game.ready(40);
  const ready = [r.crops ? `🌾 ${r.crops}` : "", r.animals ? `🐾 ${r.animals}` : ""].filter(Boolean).join(" · ");
  const h = Math.floor(away / 3_600_000);
  const sub = t("awayFor", h >= 1 ? t("hours", h) : t("minutes", Math.round(away / 60_000))) + (ready ? ` ${t("awayReady", ready)}` : "");
  const card: Party = { icon: "👋", title: t("welcomeBack"), sub, button: t("letsGo"), sound: "pop" };
  if (r.crops) {
    card.button = t("harvestAll", r.crops);
    card.onButton = () => { game?.harvestAll(40); parties.shift(); showParty(); };
  }
  celebrate(card);
  if (ready) offerReminders();
}

/**
 * Something was waiting while I was away: the right moment to ask once whether the phone should say so next time.
 * Asked only once per device (and not if reminders are on already or can't work here).
 */
function offerReminders() {
  if (!pushSupported() || pushOn() || localStorage.getItem("remindAsked") || Notification.permission === "denied") return;
  localStorage.setItem("remindAsked", "1");
  setTimeout(() => toastAction(t("remindAsk"), t("remindYes"), async () => {
    const r = await setPush(true);
    toast(t(r === "on" ? "remindOn" : r === "denied" ? "remindDenied" : "remindFail"), 6000);
  }, 15_000), 1500);
}
