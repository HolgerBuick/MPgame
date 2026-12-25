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
 * The world projects: buildings everybody of a world builds together, one after another (PROJECTS). Every player
 * brings materials at the market; when a stage is full, everybody who belongs to the world gets `reward`, and whoever
 * brought something gets `perItem` coins for each item on top (so helping more pays more). A finished building stays
 * and helps the whole world for good (`bonus`, see the functions below); then the next one starts.
 */
export interface ProjectStage { need: Inventory; reward: Inventory; perItem: number }
export type ProjectId = "lighthouse" | "windmill" | "harbor";
export interface ProjectDef {
  id: ProjectId;
  icon: string;
  /** where it goes: on a point of the shore, on open land, or at the shore with water in front (a pier) */
  place: "shore" | "land" | "pier";
  stages: ProjectStage[];
}
export const PROJECTS: ProjectDef[] = [
  { id: "lighthouse", icon: "🗼", place: "shore", stages: [ // finished: it shines at night, and more fish bite at night
    { need: { wood: 60, stone: 40 }, reward: { coins: 60 }, perItem: 1 }, // the foundation
    { need: { stone: 80, iron: 15 }, reward: { coins: 100 }, perItem: 2 }, // the tower
    { need: { iron: 25, gold: 4, bread: 5 }, reward: { coins: 150, gold: 1 }, perItem: 3 }, // the lamp (and a feast)
  ] },
  { id: "windmill", icon: "🌬️", place: "land", stages: [ // finished: bread needs less wheat
    { need: { wood: 80, stone: 60 }, reward: { coins: 80 }, perItem: 1 }, // the round base
    { need: { wood: 60, iron: 15, wool: 6 }, reward: { coins: 120 }, perItem: 2 }, // the sails (wool for the cloth)
    { need: { wheat: 60, egg: 10, honey: 6 }, reward: { coins: 180, gold: 1 }, perItem: 2 }, // the first milling, with a party
  ] },
  { id: "harbor", icon: "⚓", place: "pier", stages: [ // finished: orders pay more
    { need: { wood: 120, stone: 40 }, reward: { coins: 100 }, perItem: 1 }, // the pier
    { need: { wood: 60, iron: 30, fish: 20 }, reward: { coins: 150 }, perItem: 2 }, // the crane and the boat
    { need: { soup: 6, cake: 3, gold: 4 }, reward: { coins: 350, gold: 2 }, perItem: 6 }, // the opening feast
  ] },
];
export const PROJECT_BY_ID = Object.fromEntries(PROJECTS.map((p) => [p.id, p])) as Record<ProjectId, ProjectDef>;
export const isProjectId = (v: unknown): v is ProjectId => typeof v === "string" && Object.hasOwn(PROJECT_BY_ID, v);

/** What a world saves about the project being built. stage = stages finished. */
export interface Project {
  /** which building (saves from before there were several: the lighthouse) */
  id: ProjectId;
  /** where it stands (tile index), chosen when the first thing is brought */
  site: number;
  stage: number;
  /** what was brought for the current stage */
  have: Inventory;
  /** how many items each player brought for the current stage */
  by: Record<string, number>;
}
/** A finished building of the world. */
export interface Landmark { id: ProjectId; site: number }

/** The project to build next (null: all are done). */
export const nextProject = (built: readonly Landmark[]): ProjectDef | null =>
  PROJECTS.find((p) => !built.some((b) => b.id === p.id)) ?? null;
export const hasBuilt = (built: readonly Landmark[] | undefined, id: ProjectId) => !!built?.some((b) => b.id === id);

// ---- what the finished buildings do for everybody ----
/** The lighthouse: at night fish bite this much more often. */
export const LIGHTHOUSE_NIGHT_FISH = 0.15;
/** The windmill: bread takes this much less wheat. */
export const MILL_WHEAT_SAVE = 1;
/** The harbor: orders pay this share more. */
export const HARBOR_ORDER_BONUS = 0.25;
/** What an order pays in this world. */
export const orderPay = (reward: number, built: readonly Landmark[] | undefined) =>
  hasBuilt(built, "harbor") ? Math.round(reward * (1 + HARBOR_ORDER_BONUS)) : reward;
/** What a recipe costs in this world (the windmill grinds the wheat for bread). */
export function recipeCost(recipe: string, cost: Inventory, built: readonly Landmark[] | undefined): Inventory {
  if (recipe !== "bread" || !hasBuilt(built, "windmill")) return cost;
  return { ...cost, wheat: Math.max(1, (cost.wheat ?? 0) - MILL_WHEAT_SAVE) };
}

/** What is still missing for the current stage (empty: nothing, or the project is done). */
export function projectMissing(p: Pick<Project, "id" | "stage" | "have"> | null | undefined): Inventory {
  const stage = p && PROJECT_BY_ID[p.id]?.stages[p.stage];
  if (!stage) return {};
  const out: Inventory = {};
  for (const [k, n] of Object.entries(stage.need) as [ItemId, number][]) {
    const left = n - (p?.have[k] ?? 0);
    if (left > 0) out[k] = left;
  }
  return out;
}

/** How far the current stage is (0…1); 1 when the whole project is done. */
export function projectShare(p: Pick<Project, "id" | "stage" | "have"> | null | undefined): number {
  if (!p) return 0;
  const stage = PROJECT_BY_ID[p.id]?.stages[p.stage];
  if (!stage) return 1;
  let need = 0, have = 0;
  for (const [k, n] of Object.entries(stage.need) as [ItemId, number][]) { need += n; have += Math.min(n, p?.have[k] ?? 0); }
  return need ? have / need : 1;
}

/**
 * The world ticker: short lines about what the others did, so one notices them.
 * v: a level, an item, a page or a project stage, depending on k.
 */
export type NewsKind = "level" | "vehicle" | "rareFish" | "lucky" | "page" | "tasks" | "gift" | "project" | "projectDone" | "badge" | "treasure" | "visit" | "deco" | "pet" | "offer";

/**
 * How a player looks: 0 = picked from their id (as always); else 1 + shirt + SHIRT_COUNT × hat. Kept per world in
 * the stats key "look" and sent with every player in "state" (the client has the colours, `client/src/figure.ts`).
 */
export const SHIRT_COUNT = 8;
export const HAT_COUNT = 5;
export const lookCode = (shirt: number, hat: number) => 1 + shirt + SHIRT_COUNT * hat;
export const isLook = (v: number) => Number.isInteger(v) && v >= 0 && v <= SHIRT_COUNT * HAT_COUNT;
