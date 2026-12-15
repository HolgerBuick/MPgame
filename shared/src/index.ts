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
  { id: 0, name: "Grass", color: 0x4a9d4a, solid: false },
  { id: 1, name: "Water", color: 0x2f6fd6, solid: true },
  { id: 2, name: "Stone", color: 0x8a8a8a, solid: true },
  { id: 3, name: "Sand", color: 0xe0cf8a, solid: false },
  { id: 4, name: "Tree", color: 0x1f5d2a, solid: true },
  { id: 5, name: "Soil", color: 0x7a5230, solid: false }, // tilled with a hoe, crops grow here
  { id: 6, name: "Fence", color: 0xb07a3a, solid: true },
  { id: 7, name: "Wooden floor", color: 0xc99a5b, solid: false },
] as const;

export const TILE = { GRASS: 0, WATER: 1, STONE: 2, SAND: 3, TREE: 4, SOIL: 5, FENCE: 6, FLOOR: 7 } as const;

// ---- Content tables: add new items, recipes and crops here, no other code needed ----

export const ITEMS = {
  wood: { name: "Wood", icon: "🌲" },
  stone: { name: "Stone", icon: "⛰️" },
  seeds: { name: "Wheat seeds", icon: "🌱" },
  wheat: { name: "Wheat", icon: "🌾" },
  hoe: { name: "Hoe", icon: "⛏️" },
  fence: { name: "Fence", icon: "🚧" },
  floor: { name: "Wooden floor", icon: "🟫" },
} as const;
export type ItemId = keyof typeof ITEMS;
export const isItem = (v: unknown): v is ItemId => typeof v === "string" && Object.hasOwn(ITEMS, v);

/** Items that can be selected in the hotbar and used on a tile. Everything else is material. */
export const USABLE: readonly ItemId[] = ["hoe", "seeds", "fence", "floor"];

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
];

export const CROPS = {
  wheat: { name: "Wheat", growMs: 90_000, yields: { wheat: 2, seeds: 1 } as Inventory },
} as const;
export type CropId = keyof typeof CROPS;

/** What chopping/mining a tile gives (by tile id). The tile turns into grass. */
export const GATHER: Partial<Record<number, Inventory>> = {
  [TILE.TREE]: { wood: 2 },
  [TILE.STONE]: { stone: 1 },
};

export function isSolid(tile: number): boolean {
  return TILES[tile]?.solid ?? true;
}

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
  | { t: "craft"; id: string };

export interface CropState {
  i: number; // tile index (y * WORLD_W + x)
  type: CropId;
  at: number; // planted at (server time, ms)
}

// ---- Server -> client (WebSocket) ----
export type ServerMsg =
  | {
      t: "welcome"; you: string; now: number; inv: Inventory; crops: CropState[];
      world: { name: string; code: string; w: number; h: number; tiles: number[] };
    }
  | { t: "inv"; items: Inventory }
  | { t: "crop"; i: number; crop: { type: CropId; at: number } | null }
  | { t: "state"; tick: number; players: PlayerState[] }
  | { t: "tile"; x: number; y: number; tile: number }
  | { t: "error"; message: string };
