// Shared between server and client: constants and the network protocol.

export const WORLD_W = 64;
export const WORLD_H = 64;
export const MAX_PLAYERS_PER_WORLD = 8;
export const TICK_RATE = 20; // server ticks per second
export const PLAYER_SPEED = 4; // tiles per second
export const REACH = 4; // how far (in tiles) a player may edit the world
/** Players further away than this (in tiles) are not sent to a client. */
export const INTEREST_RADIUS = 24;

/** Tile ids. Content lives in data tables like this so new tiles are easy to add. */
export const TILES = [
  { id: 0, name: "Grass", solid: false },
  { id: 1, name: "Water", solid: true },
  { id: 2, name: "Rock", solid: true },
  { id: 3, name: "Sand", solid: false },
  { id: 4, name: "Tree", solid: true },
  { id: 5, name: "Soil", solid: false }, // tilled with a hoe, crops grow here
  { id: 6, name: "Fence", solid: true },
  { id: 7, name: "Wooden floor", solid: false },
  { id: 8, name: "Scarecrow", solid: true },
] as const;

export const TILE = { GRASS: 0, WATER: 1, STONE: 2, SAND: 3, TREE: 4, SOIL: 5, FENCE: 6, FLOOR: 7, SCARECROW: 8 } as const;

export function isSolid(tile: number): boolean {
  return TILES[tile]?.solid ?? true;
}

// ---- Content tables: add new items, recipes and crops here ----

export const ITEMS = {
  wood: { name: "Wood", icon: "🪵" },
  stone: { name: "Stone", icon: "🪨" },
  seeds: { name: "Wheat seeds", icon: "🌱" },
  wheat: { name: "Wheat", icon: "🌾" },
  sapling: { name: "Sapling", icon: "🌳" },
  hoe: { name: "Hoe", icon: "⛏️" },
  fence: { name: "Fence", icon: "🚧" },
  floor: { name: "Wooden floor", icon: "🟫" },
  scarecrow: { name: "Scarecrow", icon: "🧑‍🌾" },
} as const;
export type ItemId = keyof typeof ITEMS;
export const isItem = (v: unknown): v is ItemId => typeof v === "string" && Object.hasOwn(ITEMS, v);

/** Items that can be selected in the hotbar and used on a tile. Everything else is material. */
export const USABLE: readonly ItemId[] = ["hoe", "seeds", "sapling", "fence", "floor", "scarecrow"];

export type Inventory = Partial<Record<ItemId, number>>;
export const MAX_STACK = 999;
export const START_ITEMS: Inventory = { seeds: 5 };

export interface Recipe {
  id: string;
  out: Inventory;
  needs: Inventory;
}
export const RECIPES: readonly Recipe[] = [
  { id: "hoe", out: { hoe: 1 }, needs: { wood: 2, stone: 1 } },
  { id: "fence", out: { fence: 2 }, needs: { wood: 2 } },
  { id: "floor", out: { floor: 2 }, needs: { wood: 2 } },
  { id: "scarecrow", out: { scarecrow: 1 }, needs: { wood: 2, wheat: 3 } },
];

export type CropId = "wheat" | "tree";
export interface CropDef {
  growMs: number;
  /** what harvesting a ripe crop with bare hands gives */
  yields?: Inventory;
  /** when grown, the crop turns into this tile by itself */
  becomes?: number;
}
export const CROPS: Record<CropId, CropDef> = {
  wheat: { growMs: 90_000, yields: { wheat: 2, seeds: 1 } },
  tree: { growMs: 120_000, becomes: TILE.TREE },
};

/** Planting: which item grows which crop, and on which tile. */
export const PLANTS: Partial<Record<ItemId, { crop: CropId; on: number }>> = {
  seeds: { crop: "wheat", on: TILE.SOIL },
  sapling: { crop: "tree", on: TILE.GRASS },
};

/** Placing: which item becomes which tile (on grass or sand). */
export const PLACE: Partial<Record<ItemId, number>> = {
  fence: TILE.FENCE,
  floor: TILE.FLOOR,
  scarecrow: TILE.SCARECROW,
};

/** Bare hands on a tile: what it gives. The tile turns into grass. */
export const GATHER: Partial<Record<number, Inventory>> = {
  [TILE.TREE]: { wood: 2, sapling: 1 },
  [TILE.STONE]: { stone: 1 },
  [TILE.FENCE]: { fence: 1 },
  [TILE.FLOOR]: { floor: 1 },
  [TILE.SCARECROW]: { scarecrow: 1 },
};

export interface Crop {
  type: CropId;
  at: number; // planted at (server time, ms)
}

export type Action =
  | { kind: "gather"; gives: Inventory }
  | { kind: "harvest"; gives: Inventory }
  | { kind: "till" }
  | { kind: "plant"; crop: CropId }
  | { kind: "place"; tile: number };

/**
 * The game rules in one place: what using `item` (null = bare hands) on a tile does, or null if nothing.
 * The server applies it; the client uses it to decide between "act" and "walk there", and to explain.
 */
export function actionFor(item: ItemId | null, tile: number, crop: Crop | undefined, now: number): Action | null {
  if (crop) {
    const def = CROPS[crop.type];
    if (item === null && def?.yields && now - crop.at >= def.growMs) return { kind: "harvest", gives: def.yields };
    return null;
  }
  if (item === null) {
    const g = GATHER[tile];
    return g ? { kind: "gather", gives: g } : null;
  }
  if (item === "hoe") return tile === TILE.GRASS ? { kind: "till" } : null;
  const plant = PLANTS[item];
  if (plant) return tile === plant.on ? { kind: "plant", crop: plant.crop } : null;
  const place = PLACE[item];
  if (place !== undefined) return tile === TILE.GRASS || tile === TILE.SAND ? { kind: "place", tile: place } : null;
  return null;
}

// ---- Walking: path-finding on the tile grid (used by the server to walk players to a tapped spot) ----

export interface Tile { x: number; y: number }

/** Shortest walkable path (8 directions, no corner cutting) from `start` to the first tile where `goal` is true. */
export function findPath(tiles: number[], start: Tile, goal: (x: number, y: number) => boolean): Tile[] | null {
  const prev = new Int32Array(WORLD_W * WORLD_H).fill(-2);
  const si = start.y * WORLD_W + start.x;
  if (si < 0 || si >= prev.length) return null;
  prev[si] = -1;
  const queue = [si];
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && !isSolid(tiles[y * WORLD_W + x]);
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
export function planRoute(tiles: number[], start: Tile, tx: number, ty: number, act: boolean): Tile[] | null {
  const goal = act
    ? (x: number, y: number) => Math.hypot(tx - x, ty - y) <= REACH - 0.8
    : isSolid(tiles[ty * WORLD_W + tx])
      ? (x: number, y: number) => Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= 1
      : (x: number, y: number) => x === tx && y === ty;
  return findPath(tiles, start, goal);
}

/** Progress counters per player, used for the goals ("chop", "mine", "craft:hoe", "plant:wheat", ...). */
export type Stats = Record<string, number>;

export interface PlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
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
  | { t: "use"; x: number; y: number; item: ItemId | null } // use the selected item (null = bare hands) on a tile
  | { t: "craft"; id: string }
  | { t: "goto"; x: number; y: number; act: boolean; item: ItemId | null }; // walk there (and use the item there if act)

export interface CropState extends Crop {
  i: number; // tile index (y * WORLD_W + x)
}

// ---- Server -> client (WebSocket) ----
export type ServerMsg =
  | {
      t: "welcome"; you: string; now: number; inv: Inventory; stats: Stats; crops: CropState[];
      world: { name: string; code: string; w: number; h: number; tiles: number[] };
    }
  | { t: "inv"; items: Inventory; stats: Stats }
  | { t: "crop"; i: number; crop: Crop | null }
  | { t: "state"; tick: number; players: PlayerState[] }
  | { t: "tile"; x: number; y: number; tile: number }
  | { t: "routeEnd"; reason: "arrived" | "blocked" | "noPath" | "cancelled" }
  | { t: "error"; message: string };
