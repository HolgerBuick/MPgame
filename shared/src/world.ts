// The world map: size, tiles, reach.

/** The sea with all islands. The home island is the 64×64 block at x 0–63, y 16–79 (older worlds were only that). */
export const WORLD_W = 128;
export const WORLD_H = 96;
/** Where new players start: the middle of the home island. */
export const HOME = { x: 32, y: 48 };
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
  { id: 12, name: "Storehouse", solid: true }, // its builder keeps things in it
  { id: 13, name: "Market", solid: true }, // trading only next to it
  { id: 14, name: "Stone wall", solid: true }, // a tractor can't break it
  { id: 15, name: "Gold ore", solid: true },
  { id: 16, name: "Bridge", solid: false }, // built over water, everybody may cross
  { id: 17, name: "Anti-aircraft", solid: true }, // shoots at other players' planes nearby
  { id: 18, name: "Kitchen", solid: true }, // its builder cooks food in it
  { id: 19, name: "Landmark", solid: true }, // a world project (lighthouse, windmill, harbor): everybody builds it together, nobody owns it
  // decoration: only for joy (it gives nothing), and taking it down gives everything back
  { id: 20, name: "Flower bed", solid: false }, // its colour comes from where it is
  { id: 21, name: "Bench", solid: true },
  { id: 22, name: "Lantern", solid: true }, // glows at night
  { id: 23, name: "Well", solid: true },
  { id: 24, name: "Hedge", solid: true }, // joins up with its neighbours like a fence
  // my house, in three stages (each one is built on the one before)
  { id: 25, name: "Hut", solid: true },
  { id: 26, name: "Cottage", solid: true },
  { id: 27, name: "Manor", solid: true },
  { id: 28, name: "Beehive", solid: true }, // its bees make honey (a "honey" crop on it that starts again)
  { id: 29, name: "Flotsam", solid: false }, // washed up on the sand: one tap picks it up (see beach.ts)
  // rare decoration from the visiting boat (visitor.ts)
  { id: 30, name: "Garden gnome", solid: true },
  { id: 31, name: "Parasol", solid: true },
  { id: 32, name: "Campfire", solid: true }, // glows at night
  { id: 33, name: "Fountain", solid: true },
] as const;

export const TILE = {
  GRASS: 0, WATER: 1, STONE: 2, SAND: 3, TREE: 4, SOIL: 5, FENCE: 6, FLOOR: 7, SCARECROW: 8, PATH: 9, GATE: 10, ORE: 11,
  STORE: 12, MARKET: 13, WALL: 14, GOLD: 15, BRIDGE: 16, FLAK: 17, KITCHEN: 18, LANDMARK: 19,
  FLOWERS: 20, BENCH: 21, LANTERN: 22, WELL: 23, HEDGE: 24, HOUSE1: 25, HOUSE2: 26, HOUSE3: 27, HIVE: 28, FLOTSAM: 29,
  GNOME: 30, PARASOL: 31, CAMPFIRE: 32, FOUNTAIN: 33,
} as const;

export function isSolid(tile: number): boolean {
  return TILES[tile]?.solid ?? true;
}
