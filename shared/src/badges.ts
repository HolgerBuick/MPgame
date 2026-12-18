// Badges and the weekly leaderboard of a world.
// A badge grows in three steps (bronze, silver, gold) as a stats counter grows; each step pays once.
// The leaderboard compares this week's counters ("wk:…" stats keys, cleared when a new week starts).
import type { Inventory } from "./items.ts";
import { weekOf } from "./seasons.ts";
import { xpPer } from "./progress.ts";

export type BadgeId =
  | "farmer" | "lumberjack" | "miner" | "angler" | "cook" | "trader"
  | "builder" | "keeper" | "gardener" | "friend" | "lucky" | "pilot";

export interface BadgeDef {
  id: BadgeId;
  icon: string;
  /** the stats keys that count; one ending in ":" counts every key starting with it */
  stats: string[];
  /** how many it takes for bronze, silver and gold */
  tiers: [number, number, number];
}

export const BADGES: BadgeDef[] = [
  { id: "farmer", icon: "🌾", stats: ["harvest"], tiers: [50, 300, 1500] },
  { id: "lumberjack", icon: "🪓", stats: ["chop"], tiers: [30, 200, 1000] },
  { id: "miner", icon: "⛏️", stats: ["mine", "mineOre", "mineGold"], tiers: [30, 200, 1000] },
  { id: "angler", icon: "🎣", stats: ["fish"], tiers: [10, 75, 300] },
  { id: "cook", icon: "🍳", stats: ["cook"], tiers: [5, 40, 200] },
  { id: "trader", icon: "📜", stats: ["order"], tiers: [3, 20, 100] },
  { id: "builder", icon: "🔨", stats: ["build:"], tiers: [20, 150, 600] },
  { id: "keeper", icon: "🐾", stats: ["collect"], tiers: [10, 80, 400] },
  { id: "gardener", icon: "💧", stats: ["water"], tiers: [10, 80, 400] },
  { id: "friend", icon: "🎁", stats: ["gift"], tiers: [3, 20, 100] },
  { id: "lucky", icon: "🍀", stats: ["lucky"], tiers: [3, 15, 60] },
  { id: "pilot", icon: "✈️", stats: ["fly"], tiers: [5, 30, 150] },
];
export const BADGE_BY_ID = Object.fromEntries(BADGES.map((b) => [b.id, b])) as Record<BadgeId, BadgeDef>;

/** What each step pays: bronze, silver, gold. */
export const TIER_REWARD: Inventory[] = [{ coins: 30 }, { coins: 120 }, { coins: 400, gold: 1 }];
export const TIER_ICONS = ["🥉", "🥈", "🥇"];

/** Stats key holding the step already paid for a badge (0 = none yet, 3 = gold). */
export const badgeKey = (id: BadgeId) => `badge:${id}`;

/** How far a player is for a badge. */
export function badgeCount(stats: Record<string, number>, b: BadgeDef): number {
  let n = 0;
  for (const s of b.stats) {
    if (s.endsWith(":")) { for (const [k, v] of Object.entries(stats)) if (k.startsWith(s)) n += v; }
    else n += stats[s] ?? 0;
  }
  return n;
}
/** The step reached (0–3) by the counters, paid or not. */
export const badgeTier = (stats: Record<string, number>, b: BadgeDef) => b.tiers.filter((n) => badgeCount(stats, b) >= n).length;
/** All steps paid so far, over every badge (what the leaderboard shows). */
export const badgeTotal = (stats: Record<string, number>) => BADGES.reduce((s, b) => s + (stats[badgeKey(b.id)] ?? 0), 0);

// ---- This week's counters ----
/** Stats key of the week the "wk:…" counters belong to. */
export const WEEK_KEY = "wk";
/** The counters kept per week besides experience ("wk:xp"); also the leaderboard's categories. */
export const WEEK_STATS = ["harvest", "fish", "cook", "order"] as const;
export const weekKey = (stat: string) => `wk:${stat}`;
/** A player's counter for this week (0 when the stored week is an old one). */
export const weekValue = (stats: Record<string, number>, stat: string, now: number) =>
  stats[WEEK_KEY] === weekOf(now) ? stats[weekKey(stat)] ?? 0 : 0;

/** Count `n` of stats key `key` for this week too (a new week starts the "wk:…" counters from zero). */
export function countWeek(stats: Record<string, number>, key: string, n: number, now: number) {
  const week = weekOf(now);
  if (stats[WEEK_KEY] !== week) {
    for (const k of Object.keys(stats)) if (k.startsWith("wk:")) delete stats[k];
    stats[WEEK_KEY] = week;
  }
  const xp = xpPer(key) * n;
  if (xp) stats[weekKey("xp")] = (stats[weekKey("xp")] ?? 0) + xp;
  if ((WEEK_STATS as readonly string[]).includes(key)) stats[weekKey(key)] = (stats[weekKey(key)] ?? 0) + n;
}

/** One line of the leaderboard (sent to the client). */
export interface RankRow {
  id: string;
  name: string;
  level: number;
  badges: number;
  /** this week: experience, then the WEEK_STATS counters */
  xp: number;
  week: Record<string, number>;
  online: boolean;
}
