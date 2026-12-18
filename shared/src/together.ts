// Playing together: gifts between players, the world ticker, and the world project everyone builds together.
import type { Inventory, ItemId } from "./items.ts";
import { ITEMS } from "./items.ts";

/** How close (tiles, centre to centre) two players must stand to hand something over. */
export const GIFT_REACH = 3;
/** Most of one item handed over in one go (coins: per tap the client sends 10). */
export const GIFT_MAX = 50;

/** Can this item be given away? Vehicles stay with their owner (they stand in the world). */
export const giftable = (item: ItemId) => ITEMS[item].kind !== "tool";

/**
 * The world project: a lighthouse on the shore near the market. Every player brings materials at the market; when a
 * stage is full, everybody who belongs to the world gets `reward`, and whoever brought something gets `perItem`
 * coins for each item on top (so helping more pays more). Stage 3 done: the lighthouse shines at night.
 */
export interface ProjectStage { need: Inventory; reward: Inventory; perItem: number }
export const PROJECT_STAGES: ProjectStage[] = [
  { need: { wood: 60, stone: 40 }, reward: { coins: 60 }, perItem: 1 }, // the foundation
  { need: { stone: 80, iron: 15 }, reward: { coins: 100 }, perItem: 2 }, // the tower
  { need: { iron: 25, gold: 4, bread: 5 }, reward: { coins: 150, gold: 1 }, perItem: 3 }, // the lamp (and a feast)
];

/** What a world saves about its project. stage = stages finished (PROJECT_STAGES.length: all done). */
export interface Project {
  /** where the lighthouse stands (tile index), chosen when the first thing is brought */
  site: number;
  stage: number;
  /** what was brought for the current stage */
  have: Inventory;
  /** how many items each player brought for the current stage */
  by: Record<string, number>;
}

/** What is still missing for the current stage (empty: nothing, or the project is done). */
export function projectMissing(p: Pick<Project, "stage" | "have"> | null | undefined): Inventory {
  const stage = PROJECT_STAGES[p?.stage ?? 0];
  if (!stage) return {};
  const out: Inventory = {};
  for (const [k, n] of Object.entries(stage.need) as [ItemId, number][]) {
    const left = n - (p?.have[k] ?? 0);
    if (left > 0) out[k] = left;
  }
  return out;
}

/** How far the current stage is (0…1); 1 when the whole project is done. */
export function projectShare(p: Pick<Project, "stage" | "have"> | null | undefined): number {
  const stage = PROJECT_STAGES[p?.stage ?? 0];
  if (!stage) return 1;
  let need = 0, have = 0;
  for (const [k, n] of Object.entries(stage.need) as [ItemId, number][]) { need += n; have += Math.min(n, p?.have[k] ?? 0); }
  return need ? have / need : 1;
}

/**
 * The world ticker: short lines about what the others did, so one notices them.
 * v: a level, an item, a page or a project stage, depending on k.
 */
export type NewsKind = "level" | "vehicle" | "rareFish" | "lucky" | "page" | "tasks" | "gift" | "project" | "projectDone" | "badge";

/**
 * How a player looks: 0 = picked from their id (as always); else 1 + shirt + SHIRT_COUNT × hat. Kept per world in
 * the stats key "look" and sent with every player in "state" (the client has the colours, `client/src/figure.ts`).
 */
export const SHIRT_COUNT = 8;
export const HAT_COUNT = 5;
export const lookCode = (shirt: number, hat: number) => 1 + shirt + SHIRT_COUNT * hat;
export const isLook = (v: number) => Number.isInteger(v) && v >= 0 && v <= SHIRT_COUNT * HAT_COUNT;
