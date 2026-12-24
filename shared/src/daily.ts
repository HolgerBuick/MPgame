// Something new every day: daily tasks, the market's wanted goods, small events, the collection album, and goals
// that go on after the last fixed one. Everything that changes with the date is a pure function of the clock, so
// server and client agree without any messages (like the weather).
import { ITEMS, type Inventory, type ItemId } from "./items.ts";
import { dayNumber } from "./progress.ts";

/** A repeatable pseudo-random number 0…1 from a few integers (a day, a slot, a salt). */
export function hashRand(...v: number[]): number {
  let h = 0x9e3779b9;
  for (const x of v) { h = Math.imul(h ^ x, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; }
  return (h >>> 0) / 4294967296;
}

// ---- Daily tasks: three small tasks a day, picked for the player's level when the day begins ----
/** stat: the counter it follows (as in the goals); n: how many today; level: from which level it can come. */
export interface TaskDef { stat: string; n: number; reward: Inventory; level: number }
export const TASKS: TaskDef[] = [
  { stat: "chop", n: 6, reward: { coins: 20 }, level: 1 },
  { stat: "mine", n: 6, reward: { coins: 20 }, level: 1 },
  { stat: "harvest", n: 8, reward: { coins: 25, carrotSeeds: 1 }, level: 1 },
  { stat: "till", n: 4, reward: { coins: 15, seeds: 3 }, level: 1 },
  { stat: "sow:wheat", n: 6, reward: { coins: 20 }, level: 1 },
  { stat: "plantTree", n: 3, reward: { coins: 20 }, level: 2 },
  { stat: "sell", n: 20, reward: { coins: 30 }, level: 2 },
  { stat: "mineOre", n: 3, reward: { coins: 30 }, level: 3 },
  { stat: "sow:carrot", n: 4, reward: { coins: 30 }, level: 3 },
  { stat: "fish", n: 4, reward: { coins: 35 }, level: 4 },
  { stat: "order", n: 1, reward: { coins: 40 }, level: 4 },
  { stat: "collect", n: 3, reward: { coins: 35, wheat: 3 }, level: 5 },
  { stat: "cook", n: 2, reward: { coins: 50 }, level: 6 },
  { stat: "sow:pumpkin", n: 3, reward: { coins: 45 }, level: 6 },
  { stat: "beach", n: 2, reward: { coins: 25 }, level: 2 }, // (new tasks go at the end: players keep today's by index)
];
export const TASKS_PER_DAY = 3;
/** Doing all three tasks of a day brings this on top. */
export const TASKS_BONUS: Inventory = { coins: 50, gold: 1 };
/** Today's tasks (indices into TASKS) for a player of this level: three different ones, the same all day. */
export function pickTasks(day: number, level: number): number[] {
  const pool = TASKS.map((t, i) => ({ t, i })).filter((x) => x.t.level <= level);
  const out: number[] = [];
  for (let k = 0; out.length < TASKS_PER_DAY && k < 50; k++) {
    const pick = pool[Math.floor(hashRand(day, level, k) * pool.length)];
    if (pick && !out.includes(pick.i) && !out.some((j) => TASKS[j].stat === pick.t.stat)) out.push(pick.i);
  }
  return out;
}
/** Stats keys of a player's tasks: which task (index), how far, done (all reset when a new day begins). */
export const taskKeys = (k: number) => ({ which: `task${k}`, done: `taskDone${k}`, count: `taskN${k}` });

// ---- The market wants something today: two goods sell for half as much again ----
export const WANTED_FACTOR = 1.5;
const WANTED_POOL: ItemId[] = ["wheat", "carrot", "pumpkin", "fish", "egg", "wool", "milk", "bread", "soup", "cheese", "cake", "iron"];
export function wantedItems(now: number): ItemId[] {
  const day = dayNumber(now), out: ItemId[] = [];
  for (let k = 0; out.length < 2 && k < 20; k++) {
    const it = WANTED_POOL[Math.floor(hashRand(day, 77, k) * WANTED_POOL.length)];
    if (!out.includes(it)) out.push(it);
  }
  return out;
}
/** What the market pays for one of this today (0: it doesn't buy it). */
export function sellPrice(item: ItemId, now: number): number {
  const base = ITEMS[item].sell ?? 0;
  return base && wantedItems(now).includes(item) ? Math.ceil(base * WANTED_FACTOR) : base;
}

// ---- Small events: now and then, for an hour, something is special (the same for everybody) ----
export type EventKind = "harvestFest" | "fishSwarm" | "luckyHour";
export const EVENT_SLOT_MS = 60 * 60_000;
/** harvestFest: one more of the crop at every harvest · fishSwarm: fish bite much better · luckyHour: lucky finds 3× */
export const EVENT_KINDS: EventKind[] = ["harvestFest", "fishSwarm", "luckyHour"];
/** About one hour in three has an event. */
export function eventAt(now: number): { kind: EventKind; until: number } | null {
  const slot = Math.floor(now / EVENT_SLOT_MS);
  if (hashRand(slot, 501) >= 0.33) return null;
  return { kind: EVENT_KINDS[Math.floor(hashRand(slot, 502) * EVENT_KINDS.length)], until: (slot + 1) * EVENT_SLOT_MS };
}
export const FISH_SWARM_BONUS = 0.25;
export const LUCKY_HOUR_FACTOR = 3;

// ---- The collection album: everything found once gets its place; a full page brings a reward ----
export interface AlbumPage { id: string; icon: string; items: ItemId[]; reward: Inventory }
export const ALBUM: AlbumPage[] = [
  { id: "ground", icon: "⛏", items: ["wood", "stone", "iron", "gold"], reward: { coins: 60 } },
  { id: "field", icon: "🌾", items: ["wheat", "carrot", "pumpkin"], reward: { coins: 50, pumpkinSeeds: 2 } },
  { id: "water", icon: "🎣", items: ["fish", "bigFish"], reward: { coins: 40 } },
  { id: "farm", icon: "🐾", items: ["egg", "wool", "milk", "honey"], reward: { coins: 80 } },
  { id: "kitchen", icon: "🍳", items: ["bread", "soup", "cheese", "cake", "honeyCake"], reward: { coins: 120, gold: 1 } },
  // a page for the whole year: each season plant only grows in its week, the night fish only bites at night
  { id: "year", icon: "🍂", items: ["strawberry", "sunflower", "corn", "cabbage", "nightFish"], reward: { coins: 250, gold: 2 } },
  { id: "woods", icon: "🐖", items: ["truffle", "truffleBread"], reward: { coins: 120 } },
  { id: "beach", icon: "🐚", items: ["shell", "coral"], reward: { coins: 80 } },
];
export const seenKey = (item: ItemId) => `seen:${item}`;
export const pageKey = (page: string) => `page:${page}`;
export const inAlbum = (item: ItemId) => ALBUM.some((p) => p.items.includes(item));

// ---- Goals after the last fixed one: the same things again, more each round ----
const ENDLESS: { stat: string; base: number; reward: Inventory }[] = [
  { stat: "harvest", base: 50, reward: { coins: 60 } },
  { stat: "chop", base: 40, reward: { coins: 50 } },
  { stat: "fish", base: 15, reward: { coins: 60 } },
  { stat: "mine", base: 40, reward: { coins: 50 } },
  { stat: "cook", base: 10, reward: { coins: 80 } },
  { stat: "collect", base: 15, reward: { coins: 60 } },
  { stat: "order", base: 5, reward: { coins: 80 } },
  { stat: "sell", base: 150, reward: { coins: 60 } },
];
/** The j-th goal after the fixed ones (counted from 0): a stat, how many in total, and its reward. */
export function endlessGoal(j: number): { stat: string; n: number; reward: Inventory } {
  const e = ENDLESS[j % ENDLESS.length], round = Math.floor(j / ENDLESS.length);
  const reward: Inventory = {};
  for (const [k, v] of Object.entries(e.reward) as [ItemId, number][]) reward[k] = v * (round + 1);
  if (round >= 1) reward.gold = round; // later rounds bring gold too
  return { stat: e.stat, n: e.base * 2 ** round, reward };
}
/** Stats key: how many of the goals after the fixed ones are collected. */
export const ENDLESS_KEY = "endless";
