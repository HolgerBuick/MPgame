// Rewards: level coins, goal rewards, the daily gift, lucky finds.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  ITEMS, GOALS, goalKey, dailyGift, dayNumber, nextStreak, LUCKY_ACTIONS, rollLucky, type Inventory, type ItemId,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";

// ---- rewards ----
/** Give a reward: things that don't fit in the backpack come as coins instead. */
export function grant(w: World, c: Conn, items: Inventory): Inventory {
  const given: Inventory = {};
  for (const [k, n] of Object.entries(items) as [ItemId, number][]) {
    if (k === "coins" || w.fits(c, { [k]: n })) { w.give(c, { [k]: n }); given[k] = (given[k] ?? 0) + n; }
    else { const v = n * (ITEMS[k].buy ?? ITEMS[k].sell ?? 5); w.give(c, { coins: v }); given.coins = (given.coins ?? 0) + v; }
  }
  return given;
}

/** Gathering: now and then a lucky find on top. */
export function lucky(w: World, c: Conn, action: string) {
  if (!LUCKY_ACTIONS.has(action)) return;
  const found = rollLucky(Math.random);
  if (!found) return;
  w.add(c, "lucky");
  w.send(c.ws, { t: "reward", why: "lucky", gives: grant(w, c, found) });
}

/** A finished goal's reward (each once). */
export function claimGoal(w: World, c: Conn, k: number) {
  const g = GOALS[k];
  if (!g) return;
  const st = w.stats(c.user.id);
  if (!(st[g.stat] > 0) || st[goalKey(g.stat)]) return;
  st[goalKey(g.stat)] = 1;
  w.send(c.ws, { t: "reward", why: "goal", gives: grant(w, c, g.reward) });
  w.sendInv(c);
}

/** Today's gift and how many days in a row it would be (null: already opened today). */
export function daily(w: World, c: Conn) {
  const st = w.stats(c.user.id), today = dayNumber(Date.now());
  if (st.dailyDay === today) return null;
  const streak = nextStreak(st.dailyDay, st.dailyStreak, today);
  return { today, streak, gives: dailyGift(streak) };
}

export function offerDaily(w: World, c: Conn) {
  const d = daily(w, c);
  if (d) w.send(c.ws, { t: "daily", streak: d.streak, gives: d.gives });
}

export function claimDaily(w: World, c: Conn) {
  const d = daily(w, c);
  if (!d) return;
  const st = w.stats(c.user.id);
  st.dailyDay = d.today;
  st.dailyStreak = d.streak;
  w.send(c.ws, { t: "reward", why: "daily", streak: d.streak, gives: grant(w, c, d.gives) });
  w.sendInv(c);
}
