// Anonymous numbers for the admin area: how far players get, where they stop, how many come back. Only sums over
// all worlds – no names, nothing stored: worked out from the saves whenever the admin looks.
import { GOALS, goalKey, levelOf } from "@mpgame/shared";
import type { SavedWorld } from "./store.js";

export interface Numbers {
  /** accounts, and how many logged in within the last day / week */
  players: number; active1: number; active7: number;
  worlds: number;
  /** a player in a world (someone in two worlds counts twice) */
  islands: number;
  /** islands by goals done: [label, count] */
  goals: [string, number][];
  /** islands by level */
  levels: [string, number][];
  /** the goals most islands stopped at (goal number from 1, how many), most first */
  stuck: [number, number][];
  /** a few totals over everything */
  totals: Record<string, number>;
}

const bucket = (n: number, edges: number[]) => {
  for (let k = edges.length - 1; k >= 0; k--) if (n >= edges[k]) return k;
  return 0;
};
const labels = (edges: number[], last: number) =>
  edges.map((e, k) => (k === edges.length - 1 ? (e >= last ? `${e}` : `${e}+`) : edges[k + 1] - 1 === e ? `${e}` : `${e}–${edges[k + 1] - 1}`));

export function numbers(worlds: SavedWorld[], accounts: { lastLogin: number | null }[], now = Date.now()): Numbers {
  const goalEdges = [0, 1, 5, 10, 20, GOALS.length], levelEdges = [1, 2, 5, 10, 20];
  const goals = new Array(goalEdges.length).fill(0), levels = new Array(levelEdges.length).fill(0);
  const stuck = new Map<number, number>();
  const totals: Record<string, number> = { harvest: 0, fish: 0, cook: 0, order: 0, water: 0 };
  let islands = 0;
  for (const w of worlds) {
    for (const st of Object.values(w.stats ?? {})) {
      islands++;
      const done = GOALS.filter((g) => st[goalKey(g.stat)]).length;
      goals[bucket(done, goalEdges)]++;
      levels[bucket(levelOf(st).level, levelEdges)]++;
      if (done < GOALS.length) {
        const next = GOALS.findIndex((g) => !st[goalKey(g.stat)]);
        stuck.set(next + 1, (stuck.get(next + 1) ?? 0) + 1);
      }
      for (const k of Object.keys(totals)) totals[k] += st[k] ?? 0;
    }
  }
  const day = 86_400_000;
  return {
    players: accounts.length,
    active1: accounts.filter((a) => a.lastLogin && now - a.lastLogin < day).length,
    active7: accounts.filter((a) => a.lastLogin && now - a.lastLogin < 7 * day).length,
    worlds: worlds.length,
    islands,
    goals: labels(goalEdges, GOALS.length).map((l, k) => [l, goals[k]]),
    levels: labels(levelEdges, Infinity).map((l, k) => [l, levels[k]]),
    stuck: [...stuck.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    totals,
  };
}
