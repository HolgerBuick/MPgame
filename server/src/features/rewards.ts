// Rewards: level coins, goal rewards, the daily gift, lucky finds.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  ITEMS, GOALS, goalKey, dailyGift, dayNumber, nextStreak, LUCKY_ACTIONS, LUCKY_CHANCE, LUCKY_HOUR_FACTOR, rollLucky,
  eventAt, endlessGoal, ENDLESS_KEY, BADGES, TIER_REWARD, badgeKey, badgeTier, type BadgeId, type Inventory, type ItemId,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { news } from "./together.js";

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
  const luckyHour = eventAt(Date.now())?.kind === "luckyHour";
  const found = rollLucky(Math.random, LUCKY_CHANCE * (luckyHour ? LUCKY_HOUR_FACTOR : 1));
  if (!found) return;
  w.add(c, "lucky");
  w.send(c.ws, { t: "reward", why: "lucky", gives: grant(w, c, found) });
  if (found.gold) news(w, c, "lucky", "gold");
}

/**
 * Pay the badge steps reached since the last time, in one message (an old player gets the steps their earlier
 * counters already reached all at once, on one card). A gold step is news for the world.
 */
export function payBadges(w: World, c: Conn): boolean {
  const st = w.stats(c.user.id);
  const badges: { id: BadgeId; tier: number }[] = [], gives: Inventory = {};
  for (const b of BADGES) {
    const reached = badgeTier(st, b), key = badgeKey(b.id);
    if ((st[key] ?? 0) >= reached) continue;
    for (let tier = (st[key] ?? 0) + 1; tier <= reached; tier++) {
      for (const [k, n] of Object.entries(grant(w, c, TIER_REWARD[tier - 1])) as [ItemId, number][]) gives[k] = (gives[k] ?? 0) + n;
    }
    st[key] = reached;
    badges.push({ id: b.id, tier: reached });
    if (reached === 3) news(w, c, "badge", b.id);
  }
  if (badges.length) w.send(c.ws, { t: "reward", why: "badge", badges, gives });
  return badges.length > 0;
}

/** A finished goal's reward (each once). */
export function claimGoal(w: World, c: Conn, k: number) {
  const st = w.stats(c.user.id);
  if (Number.isInteger(k) && k >= GOALS.length) { // the goals after the fixed ones: one after the other
    const j = k - GOALS.length, e = endlessGoal(j);
    if (j !== (st[ENDLESS_KEY] ?? 0) || GOALS.some((x) => !st[goalKey(x.stat)]) || !((st[e.stat] ?? 0) >= e.n)) return;
    st[ENDLESS_KEY] = j + 1;
    w.send(c.ws, { t: "reward", why: "goal", gives: grant(w, c, e.reward) });
    w.sendInv(c);
    return;
  }
  const g = GOALS[k];
  if (!g) return;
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
