// Shared between server and client: constants and the network protocol.

export const WORLD_W = 64;
export const WORLD_H = 64;
export const MAX_PLAYERS_PER_WORLD = 8;
export const TICK_RATE = 20; // server ticks per second
export const PLAYER_SPEED = 4; // tiles per second
/** A player can act on the tile they stand on and the 8 tiles around it (so not over a fence). */
export const REACH = 1;
/** Can a player standing at (px, py) act on tile (tx, ty)? */
export const inReach = (px: number, py: number, tx: number, ty: number) =>
  Math.max(Math.abs(Math.floor(px) - tx), Math.abs(Math.floor(py) - ty)) <= REACH;
/** Players further away than this (in tiles) are not sent to a client. */
export const INTEREST_RADIUS = 24;

/** Tile ids. Content lives in data tables like this so new tiles are easy to add. */
export const TILES = [
  { id: 0, name: "Grass", solid: false },
  { id: 1, name: "Water", solid: true },
  { id: 2, name: "Rock", solid: true },
  { id: 3, name: "Sand", solid: false },
  { id: 4, name: "Tree", solid: true },
  { id: 5, name: "Field", solid: false }, // a bed: crops are sown here
  { id: 6, name: "Fence", solid: true },
  { id: 7, name: "Wooden floor", solid: false },
  { id: 8, name: "Scarecrow", solid: true },
  { id: 9, name: "Stone path", solid: false },
  { id: 10, name: "Gate", solid: true }, // only the player who built it can walk through
  { id: 11, name: "Iron ore", solid: true },
] as const;

export const TILE = { GRASS: 0, WATER: 1, STONE: 2, SAND: 3, TREE: 4, SOIL: 5, FENCE: 6, FLOOR: 7, SCARECROW: 8, PATH: 9, GATE: 10, ORE: 11 } as const;

export function isSolid(tile: number): boolean {
  return TILES[tile]?.solid ?? true;
}

// ---- Content tables: items, crops, buildings, market prices ----

export type ItemId =
  | "coins" | "wood" | "stone" | "iron" | "seeds" | "carrotSeeds" | "pumpkinSeeds" | "sapling" | "wheat" | "carrot" | "pumpkin"
  | "tractor";
/** material: for building · seed: to sow/plant · produce: harvest, to sell */
export type ItemKind = "money" | "material" | "seed" | "produce" | "tool";
export interface ItemDef { icon: string; kind: ItemKind; sell?: number; buy?: number }

export const ITEMS: Record<ItemId, ItemDef> = {
  coins: { icon: "🪙", kind: "money" },
  wood: { icon: "🪵", kind: "material", sell: 1 },
  stone: { icon: "🪨", kind: "material", sell: 1 },
  seeds: { icon: "🌱", kind: "seed", buy: 2 }, // wheat seeds
  carrotSeeds: { icon: "🌱", kind: "seed", buy: 6 },
  pumpkinSeeds: { icon: "🌱", kind: "seed", buy: 15 },
  sapling: { icon: "🌳", kind: "seed" },
  iron: { icon: "🔩", kind: "material", sell: 5 },
  tractor: { icon: "🚜", kind: "tool", buy: 150, sell: 75 },
  wheat: { icon: "🌾", kind: "produce", sell: 2 },
  carrot: { icon: "🥕", kind: "produce", sell: 6 },
  pumpkin: { icon: "🎃", kind: "produce", sell: 20 },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const isItem = (v: unknown): v is ItemId => typeof v === "string" && Object.hasOwn(ITEMS, v);

/** Things made in the workshop (market sheet) from materials. Tools: you can own one. */
export const CRAFTS: Partial<Record<ItemId, Inventory>> = {
  tractor: { wood: 10, iron: 5 },
};
/** With a tractor the figure drives faster, and these actions are done on every matching tile around it at once. */
export const TRACTOR_SPEED = 7;
export const AREA_ACTIONS = new Set(["harvest", "sow:wheat", "sow:carrot", "sow:pumpkin"]);
/**
 * Driving a tractor: ripe crops in the 3×3 around it are always harvested; with a repeat-mode action chosen,
 * AREA_ACTIONS are done in the 3×3 around it and these on the tile under it.
 */
export const DRIVE_UNDER = new Set(["till", "build:path", "build:floor"]);

export type Inventory = Partial<Record<ItemId, number>>;
export const MAX_STACK = 9999;
export const START_ITEMS: Inventory = { seeds: 3, coins: 10 };

export function canAfford(inv: Inventory, cost: Inventory): boolean {
  return (Object.entries(cost) as [ItemId, number][]).every(([k, n]) => (inv[k] ?? 0) >= n);
}

export type CropId = "wheat" | "carrot" | "pumpkin" | "tree";
export interface CropDef {
  growMs: number;
  /** the item used to sow/plant it */
  seed: ItemId;
  /** what harvesting the ripe crop gives (always one seed back, so you can sow again) */
  yields?: Inventory;
  /** when grown, the crop turns into this tile by itself (saplings -> trees) */
  becomes?: number;
}
export const CROPS: Record<CropId, CropDef> = {
  wheat: { growMs: 240_000, seed: "seeds", yields: { wheat: 4, seeds: 1 } },
  carrot: { growMs: 480_000, seed: "carrotSeeds", yields: { carrot: 3, carrotSeeds: 1 } },
  pumpkin: { growMs: 900_000, seed: "pumpkinSeeds", yields: { pumpkin: 2, pumpkinSeeds: 1 } },
  tree: { growMs: 300_000, seed: "sapling", becomes: TILE.TREE },
};
/** Crops sown on a field. */
export const FIELD_CROPS: CropId[] = ["wheat", "carrot", "pumpkin"];

export type BuildId = "fence" | "gate" | "floor" | "path" | "scarecrow";
/** Things built directly from materials on grass or sand. Taking them down gives the materials back. */
export const BUILDS: Record<BuildId, { tile: number; cost: Inventory }> = {
  fence: { tile: TILE.FENCE, cost: { wood: 1 } },
  gate: { tile: TILE.GATE, cost: { wood: 2 } },
  path: { tile: TILE.PATH, cost: { stone: 1 } },
  floor: { tile: TILE.FLOOR, cost: { wood: 1 } },
  scarecrow: { tile: TILE.SCARECROW, cost: { wood: 2, wheat: 2 } },
};
const BUILD_BY_TILE = new Map(Object.values(BUILDS).map((b) => [b.tile, b]));
/** Tiles players build (they remember who built them). */
export const isBuilt = (tile: number) => BUILD_BY_TILE.has(tile);

export interface Crop {
  type: CropId;
  at: number; // planted at (server time, ms)
}

/** One thing you can do on a tile: what it costs, what you get, and how the tile changes. */
export interface ActionOption {
  id: string; // "chop", "mine", "harvest", "till", "untill", "plantTree", "sow:<crop>", "build:<id>", "remove"
  cost: Inventory;
  gives: Inventory;
  tile?: number; // tile afterwards
  crop?: CropId | null; // crop afterwards (null = removed)
}
/** Actions a plain tap does straight away (no menu). */
export const TAP_ACTIONS = new Set(["chop", "mine", "mineOre", "harvest"]);

/** The game rules in one place: everything possible on a tile. Used by the server (to check) and the client (menus). */
export function actionsAt(tile: number, crop: Crop | undefined, now: number): ActionOption[] {
  if (crop) {
    const def = CROPS[crop.type];
    return def?.yields && now - crop.at >= def.growMs ? [{ id: "harvest", cost: {}, gives: def.yields, crop: null }] : [];
  }
  const out: ActionOption[] = [];
  if (tile === TILE.TREE) out.push({ id: "chop", cost: {}, gives: { wood: 2, sapling: 1 }, tile: TILE.GRASS });
  if (tile === TILE.STONE) out.push({ id: "mine", cost: {}, gives: { stone: 2 }, tile: TILE.GRASS });
  if (tile === TILE.ORE) out.push({ id: "mineOre", cost: {}, gives: { iron: 1, stone: 1 }, tile: TILE.GRASS });
  if (tile === TILE.GRASS) {
    out.push({ id: "till", cost: {}, gives: {}, tile: TILE.SOIL });
    out.push({ id: "plantTree", cost: { sapling: 1 }, gives: {}, crop: "tree" });
  }
  if (tile === TILE.GRASS || tile === TILE.SAND) {
    for (const [id, b] of Object.entries(BUILDS)) out.push({ id: `build:${id}`, cost: b.cost, gives: {}, tile: b.tile });
  }
  if (tile === TILE.SOIL) {
    for (const c of FIELD_CROPS) out.push({ id: `sow:${c}`, cost: { [CROPS[c].seed]: 1 }, gives: {}, crop: c });
    out.push({ id: "untill", cost: {}, gives: {}, tile: TILE.GRASS });
  }
  if (tile === TILE.FENCE) out.push({ id: "build:gate", cost: { wood: 1 }, gives: {}, tile: TILE.GATE }); // fence wood is reused
  const built = BUILD_BY_TILE.get(tile);
  if (built) out.push({ id: "remove", cost: {}, gives: built.cost, tile: TILE.GRASS });
  return out;
}

// ---- Walking: path-finding on the tile grid (used by the server to walk players to a tapped spot) ----

export interface Tile { x: number; y: number }

/** Shortest walkable path (8 directions, no corner cutting) from `start` to the first tile where `goal` is true. */
/** Whether tile index i can be walked on; by default everything that is not solid (a player's own gates are passable for them). */
export type Passable = (i: number) => boolean;

export function findPath(tiles: number[], start: Tile, goal: (x: number, y: number) => boolean, passable?: Passable): Tile[] | null {
  const prev = new Int32Array(WORLD_W * WORLD_H).fill(-2);
  const si = start.y * WORLD_W + start.x;
  if (si < 0 || si >= prev.length) return null;
  prev[si] = -1;
  const queue = [si];
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && (passable ? passable(y * WORLD_W + x) : !isSolid(tiles[y * WORLD_W + x]));
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi], x = i % WORLD_W, y = (i / WORLD_W) | 0;
    if (goal(x, y)) {
      const path: Tile[] = [];
      for (let j = i; j !== si; j = prev[j]) path.push({ x: j % WORLD_W, y: (j / WORLD_W) | 0 });
      return path.reverse();
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!free(nx, ny)) continue;
      if (dx && dy && !(free(x + dx, y) && free(x, y + dy))) continue; // no squeezing past corners
      const j = ny * WORLD_W + nx;
      if (prev[j] !== -2) continue;
      prev[j] = i;
      queue.push(j);
    }
  }
  return null;
}

/**
 * Path for "walk to tile (tx, ty)". With `act`, it ends close enough to use an item on that tile;
 * for water/rock etc. it ends next to it; otherwise on the tile itself.
 */
export function planRoute(tiles: number[], start: Tile, tx: number, ty: number, act: boolean, passable?: Passable): Tile[] | null {
  const canWalk = passable ?? ((i: number) => !isSolid(tiles[i]));
  const goal = act
    ? (x: number, y: number) => (x !== tx || y !== ty) && Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= REACH
    : !canWalk(ty * WORLD_W + tx)
      ? (x: number, y: number) => Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= 1
      : (x: number, y: number) => x === tx && y === ty;
  return findPath(tiles, start, goal, canWalk);
}

/** Progress counters per player, used for the goals (action ids like "chop", "sow:wheat", plus "sell", "buy:<item>"). */
export type Stats = Record<string, number>;

export interface PlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  tractor?: boolean; // drives a tractor
}

export interface WorldInfo {
  id: string;
  code: string;
  name: string;
  owner: string;
  players: number; // currently online
}

// ---- Client -> server (WebSocket) ----
export type ClientMsg =
  | { t: "input"; dx: number; dy: number } // direction, each -1..1
  // walk there (clears waiting actions); with an action: add it to the waiting actions (same tile again: remove it)
  | { t: "goto"; x: number; y: number; action: string | null }
  | { t: "sell"; item: ItemId; n: number }
  | { t: "buy"; item: ItemId; n: number }
  | { t: "craft"; item: ItemId }
  // the chosen repeat-mode action: a tractor also does it on the tiles it drives over (null = none)
  | { t: "implement"; action: string | null };

export interface CropState extends Crop {
  i: number; // tile index (y * WORLD_W + x)
}

/** Why an action could not be done. */
export type FailReason = "inTheWay" | "cantAfford" | "notYours";

// ---- Server -> client (WebSocket) ----
export type ServerMsg =
  | {
      t: "welcome"; you: string; now: number; inv: Inventory; stats: Stats; crops: CropState[];
      /** who built what (tile index -> player id); only they can walk through their gates or take it down */
      builtBy: Record<string, string>;
      world: { name: string; code: string; w: number; h: number; tiles: number[] };
    }
  | { t: "inv"; items: Inventory; stats: Stats }
  | { t: "crop"; i: number; crop: Crop | null }
  | { t: "state"; tick: number; players: PlayerState[] }
  | { t: "tile"; x: number; y: number; tile: number; by: string | null }
  /** the player's waiting actions (tile indices), done one after another */
  | { t: "queue"; tiles: number[] }
  | { t: "routeEnd"; reason: "arrived" | "blocked" | "noPath" | "cancelled" }
  | { t: "fail"; reason: FailReason } // an action could not be done
  | { t: "error"; message: string };
