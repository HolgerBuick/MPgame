// Weather, experience and levels, rewards (goals, daily gift, lucky finds).
import type { Inventory } from "./items.ts";

// ---- Weather: the same for everyone (it follows the clock), no messages needed ----
/** Weather changes every few minutes; about one slot in four is rainy. */
export const WEATHER_SLOT_MS = 5 * 60_000;
export function isRaining(now: number): boolean {
  const slot = Math.floor(now / WEATHER_SLOT_MS);
  let h = Math.imul(slot ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x165667b1);
  return ((h >>> 0) % 100) < 25;
}

// ---- Experience and levels: everything you do counts (from the stats every player has) ----
/** Experience per counted action (stats keys; "build:" and "sow:" count for every kind). */
export const XP: Record<string, number> = {
  chop: 2, mine: 2, mineOre: 3, mineGold: 6, harvest: 3, till: 1, plantTree: 2, "sow:": 1, water: 1, "build:": 2,
  fish: 4, order: 30, cook: 6, collect: 3, feed: 1, beach: 3, treasure: 25, visit: 1,
  // building again what was just taken down gives nothing (see World.act): this takes the "build:" XP back
  rebuilt: -2,
};
/** Experience for doing one `key` (a stats key) once. */
export const xpPer = (key: string) => XP[key] ?? (key.startsWith("sow:") ? XP["sow:"] : key.startsWith("build:") ? XP["build:"] : 0);
export function xpOf(stats: Record<string, number>): number {
  let xp = 0;
  for (const [k, n] of Object.entries(stats)) xp += xpPer(k) * n;
  return xp;
}
/** Experience needed to reach a level (level 1 needs none, then 40, 120, 240, …). */
export const xpForLevel = (level: number) => 20 * level * (level - 1);
export function levelOf(stats: Record<string, number>) {
  const xp = xpOf(stats);
  let level = 1;
  while (xp >= xpForLevel(level + 1)) level++;
  return { level, xp, from: xpForLevel(level), to: xpForLevel(level + 1) };
}

// ---- Rewards: something nice for doing things ----
/** Coins for reaching a level. */
export const levelReward = (level: number): Inventory => ({ coins: 15 * level, ...(level % 5 === 0 ? { gold: 1 } : {}) });

/** The step-by-step goals (texts in the client's i18n, same order) and what finishing each one brings. */
export const GOALS: { stat: string; reward: Inventory }[] = [
  { stat: "chop", reward: { coins: 10 } },
  { stat: "mine", reward: { coins: 10 } },
  { stat: "till", reward: { coins: 10, seeds: 2 } },
  { stat: "sow:wheat", reward: { coins: 10 } },
  { stat: "harvest", reward: { coins: 15, carrotSeeds: 2 } },
  { stat: "sell", reward: { coins: 20 } },
  { stat: "buy:carrotSeeds", reward: { coins: 15 } },
  { stat: "build:fence", reward: { coins: 15, wood: 5 } },
  { stat: "build:gate", reward: { coins: 20 } },
  { stat: "plantTree", reward: { coins: 20 } },
  { stat: "mineOre", reward: { coins: 25 } },
  { stat: "order", reward: { coins: 30 } },
  { stat: "fish", reward: { coins: 25 } },
  { stat: "buy:chicken", reward: { coins: 30, wheat: 5 } },
  { stat: "collect", reward: { coins: 30 } },
  { stat: "build:kitchen", reward: { coins: 40 } },
  { stat: "cook", reward: { coins: 40, pumpkinSeeds: 1 } },
  { stat: "tractor", reward: { coins: 60 } },
  { stat: "build:store", reward: { coins: 50 } },
  { stat: "trailer", reward: { coins: 40 } },
  { stat: "build:bridge", reward: { coins: 60 } },
  { stat: "mineGold", reward: { coins: 80 } },
  { stat: "plane", reward: { coins: 200, gold: 2 } },
];
/** Stats key that marks a goal's reward as collected. */
export const goalKey = (stat: string) => `goal:${stat}`;

/** The daily gift: one a day, a bit more for every day in a row (the 7th is special, then it starts again). */
export const DAILY_GIFTS: Inventory[] = [
  { coins: 20, seeds: 3 }, { coins: 30, carrotSeeds: 2 }, { coins: 40, wheat: 5 }, { coins: 50, iron: 2 },
  { coins: 60, pumpkinSeeds: 2 }, { coins: 80, iron: 3 }, { coins: 150, gold: 2 },
];
/**
 * The day in the row for today's gift. Missing days is not punished hard: every missed day takes one step back
 * (a streak of 5, one day missed: today is day 5 again), and it never goes below day 1.
 */
export function nextStreak(lastDay: number | undefined, streak: number | undefined, today: number) {
  if (lastDay === undefined || !streak) return 1;
  const missed = today - lastDay - 1;
  return Math.max(1, streak + 1 - Math.max(0, missed));
}
export const dailyGift = (streak: number): Inventory => DAILY_GIFTS[(Math.max(1, streak) - 1) % DAILY_GIFTS.length];
/** The day number for the daily gift (days start at midnight central European time). */
export const dayNumber = (now: number) => Math.floor((now + 3_600_000) / 86_400_000);

/** Lucky finds: now and then gathering brings a little extra. */
export const LUCKY_ACTIONS = new Set(["chop", "mine", "mineOre", "mineGold", "harvest", "fish", "collect"]);
export const LUCKY_CHANCE = 0.06;
const LUCKY: [number, Inventory][] = [
  [40, { coins: 15 }], [15, { coins: 40 }], [15, { iron: 1 }], [15, { carrotSeeds: 2 }], [8, { pumpkinSeeds: 1 }], [7, { gold: 1 }],
];
export function rollLucky(rand: () => number, chance = LUCKY_CHANCE): Inventory | null {
  if (rand() >= chance) return null;
  let r = rand() * LUCKY.reduce((s, [w]) => s + w, 0);
  for (const [w, gives] of LUCKY) if ((r -= w) < 0) return gives;
  return LUCKY[0][1];
}
