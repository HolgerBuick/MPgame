// Shared between server and client: constants and the network protocol.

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
] as const;

export const TILE = {
  GRASS: 0, WATER: 1, STONE: 2, SAND: 3, TREE: 4, SOIL: 5, FENCE: 6, FLOOR: 7, SCARECROW: 8, PATH: 9, GATE: 10, ORE: 11,
  STORE: 12, MARKET: 13, WALL: 14, GOLD: 15, BRIDGE: 16, FLAK: 17, KITCHEN: 18,
} as const;

export function isSolid(tile: number): boolean {
  return TILES[tile]?.solid ?? true;
}

// ---- Content tables: items, crops, buildings, market prices ----

export type ItemId =
  | "coins" | "wood" | "stone" | "iron" | "seeds" | "carrotSeeds" | "pumpkinSeeds" | "sapling" | "wheat" | "carrot" | "pumpkin"
  | "gold" | "tractor" | "plane" | "trailer" | "rocket" | "rod" | "fish" | "bigFish"
  | "egg" | "wool" | "milk" | "bread" | "soup" | "cheese" | "cake";
/** material: for building · seed: to sow/plant · produce: harvest, to sell · food: cooked · weapon: to shoot at planes */
export type ItemKind = "money" | "material" | "seed" | "produce" | "food" | "tool" | "weapon";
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
  gold: { icon: "🥇", kind: "material", sell: 25 },
  tractor: { icon: "🚜", kind: "tool", buy: 150, sell: 75 },
  plane: { icon: "✈️", kind: "tool", buy: 1500, sell: 750 },
  trailer: { icon: "🛞", kind: "tool", buy: 120, sell: 60 },
  rocket: { icon: "🚀", kind: "weapon", buy: 20 },
  rod: { icon: "🎣", kind: "tool", buy: 25, sell: 10 },
  fish: { icon: "🐟", kind: "produce", sell: 4 },
  bigFish: { icon: "🐠", kind: "produce", sell: 15 },
  egg: { icon: "🥚", kind: "produce", sell: 5 },
  wool: { icon: "🧶", kind: "produce", sell: 12 },
  milk: { icon: "🥛", kind: "produce", sell: 14 },
  bread: { icon: "🍞", kind: "food", sell: 10 },
  soup: { icon: "🍲", kind: "food", sell: 26 },
  cheese: { icon: "🧀", kind: "food", sell: 36 },
  cake: { icon: "🥧", kind: "food", sell: 70 },
  wheat: { icon: "🌾", kind: "produce", sell: 2 },
  carrot: { icon: "🥕", kind: "produce", sell: 6 },
  pumpkin: { icon: "🎃", kind: "produce", sell: 20 },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const isItem = (v: unknown): v is ItemId => typeof v === "string" && Object.hasOwn(ITEMS, v);

/** Things made in the workshop (market sheet) from materials. Tools: you can own one. */
export const CRAFTS: Partial<Record<ItemId, Inventory>> = {
  tractor: { wood: 10, iron: 5 },
  plane: { wood: 20, iron: 20, gold: 10 },
  trailer: { wood: 8, iron: 4 },
  rod: { wood: 3 },
};
/** Flying: fast, over water, fences and everything; you can't work while flying and only land where you can stand. */
export const PLANE_SPEED = 12;
/** Hits a plane takes before it crashes (it heals one a minute); how far rockets reach; the anti-aircraft gun. */
export const PLANE_HP = 3;
export const ROCKET_RANGE = 10;
export const ROCKET_HIT = 0.75;
export const FLAK_RANGE = 6;
export const FLAK_EVERY_MS = 4000;
export const FLAK_HIT = 0.5;

// ---- Carrying: the backpack is small; a trailer (behind the tractor) and a plane carry more; storehouses keep the rest.
// Vehicles stand somewhere in the world. What is loaded stays in the vehicle when you get out. ----
export const BAG_SIZE = 50;
export const TRAILER_SIZE = 100;
export const PLANE_CARGO = 150;
export const STORE_SIZE = 500;
/** Coins and tools don't take room. */
export const takesRoom = (item: ItemId) => ITEMS[item].kind !== "money" && ITEMS[item].kind !== "tool";
export const loadOf = (inv: Inventory) =>
  (Object.entries(inv) as [ItemId, number][]).reduce((s, [k, n]) => s + (isItem(k) && takesRoom(k) ? n : 0), 0);
/** What one can carry: the backpack, plus the trailer behind the tractor one drives, plus the plane one flies. */
export const capacityOf = (ride: { trailer?: boolean; flying?: boolean }) =>
  BAG_SIZE + (ride.trailer ? TRAILER_SIZE : 0) + (ride.flying ? PLANE_CARGO : 0);
/** How much fits into a parked vehicle. */
export const VEHICLE_ROOM: Record<VehicleKind, number> = { tractor: 0, trailer: TRAILER_SIZE, plane: PLANE_CARGO };
/** Does `gives` still fit, after paying `cost`, into `cap`? */
export function fits(inv: Inventory, gives: Inventory, cost: Inventory = {}, cap = BAG_SIZE) {
  const add = loadOf(gives) - loadOf(cost);
  return add <= 0 || loadOf(inv) + add <= cap;
}

// ---- Ramming: a tractor pushing against someone else's wooden building damages it ----
/** Hits it takes, by tile; stone walls (and everything else) can't be rammed. A damaged piece heals one hit a minute. */
export const RAM_HP: Partial<Record<number, number>> = { 6: 3, 10: 4, 8: 2 }; // fence, gate, scarecrow
export const RAM_EVERY_MS = 700;
export const HEAL_EVERY_MS = 60_000;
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

export type BuildId = "fence" | "gate" | "floor" | "path" | "scarecrow" | "wall" | "store" | "bridge" | "flak" | "kitchen";
/**
 * Things built directly from materials, on grass or sand unless `on` says otherwise (the first `on` tile is what
 * is left after taking it down). Taking them down gives the materials back.
 */
export const BUILDS: Record<BuildId, { tile: number; cost: Inventory; on?: number[] }> = {
  fence: { tile: TILE.FENCE, cost: { wood: 1 } },
  gate: { tile: TILE.GATE, cost: { wood: 2 } },
  wall: { tile: TILE.WALL, cost: { stone: 3, iron: 1 } },
  path: { tile: TILE.PATH, cost: { stone: 1 } },
  floor: { tile: TILE.FLOOR, cost: { wood: 1 } },
  scarecrow: { tile: TILE.SCARECROW, cost: { wood: 2, wheat: 2 } },
  store: { tile: TILE.STORE, cost: { wood: 12, stone: 6 } },
  bridge: { tile: TILE.BRIDGE, cost: { wood: 2, stone: 1 }, on: [TILE.WATER] },
  flak: { tile: TILE.FLAK, cost: { stone: 10, iron: 5 } },
  kitchen: { tile: TILE.KITCHEN, cost: { stone: 8, wood: 6, iron: 1 } },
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
  /** a tool that is needed (and kept), e.g. the fishing rod */
  needs?: ItemId;
}
/** Actions a plain tap does straight away (no menu). */
export const TAP_ACTIONS = new Set(["chop", "mine", "mineOre", "mineGold", "harvest"]);

/** The game rules in one place: everything possible on a tile. Used by the server (to check) and the client (menus). */
/**
 * `near(dx, dy)`: the tile next to this one (only needed for bridges: they must start at land or another bridge).
 * `opts.empty`: for a storehouse, whether nothing is stored in it (only an empty one can be taken down).
 */
export function actionsAt(
  tile: number, crop: Crop | undefined, now: number, near?: (dx: number, dy: number) => number, opts: { empty?: boolean } = {},
): ActionOption[] {
  if (crop) {
    const def = CROPS[crop.type];
    return def?.yields && now - crop.at >= def.growMs ? [{ id: "harvest", cost: {}, gives: def.yields, crop: null }] : [];
  }
  const out: ActionOption[] = [];
  if (tile === TILE.TREE) out.push({ id: "chop", cost: {}, gives: { wood: 2, sapling: 1 }, tile: TILE.GRASS });
  if (tile === TILE.STONE) out.push({ id: "mine", cost: {}, gives: { stone: 2 }, tile: TILE.GRASS });
  if (tile === TILE.ORE) out.push({ id: "mineOre", cost: {}, gives: { iron: 1, stone: 1 }, tile: TILE.GRASS });
  if (tile === TILE.GOLD) out.push({ id: "mineGold", cost: {}, gives: { gold: 1, stone: 1 }, tile: TILE.GRASS });
  if (tile === TILE.GRASS) {
    out.push({ id: "till", cost: {}, gives: {}, tile: TILE.SOIL });
    out.push({ id: "plantTree", cost: { sapling: 1 }, gives: {}, crop: "tree" });
  }
  for (const [id, b] of Object.entries(BUILDS)) {
    if (!(b.on ?? [TILE.GRASS, TILE.SAND]).includes(tile)) continue;
    if (id === "bridge" && !(near && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => near(dx, dy) !== TILE.WATER))) continue;
    out.push({ id: `build:${id}`, cost: b.cost, gives: {}, tile: b.tile });
  }
  if (tile === TILE.SOIL) {
    for (const c of FIELD_CROPS) out.push({ id: `sow:${c}`, cost: { [CROPS[c].seed]: 1 }, gives: {}, crop: c });
    out.push({ id: "untill", cost: {}, gives: {}, tile: TILE.GRASS });
  }
  // fishing from the shore: what bites is decided by the server (see FISHING); "gives" is the most it can be
  if (tile === TILE.WATER) out.push({ id: "fish", cost: {}, gives: { fish: 1 }, needs: "rod" });
  if (tile === TILE.FENCE) out.push({ id: "build:gate", cost: { wood: 1 }, gives: {}, tile: TILE.GATE }); // fence wood is reused
  const built = BUILD_BY_TILE.get(tile);
  if (built && (tile !== TILE.STORE || opts.empty !== false)) out.push({ id: "remove", cost: {}, gives: built.cost, tile: built.on?.[0] ?? TILE.GRASS });
  return out;
}

// ---- Animals: bought at the market, they follow their owner until told to stay; fed with wheat, they give eggs, wool, milk ----
export type AnimalKind = "chicken" | "sheep" | "cow";
export const ANIMAL_KINDS: AnimalKind[] = ["chicken", "sheep", "cow"];
export interface AnimalDef { icon: string; buy: number; sell: number; product: ItemId; everyMs: number; feed: Inventory }
export const ANIMALS: Record<AnimalKind, AnimalDef> = {
  chicken: { icon: "🐔", buy: 40, sell: 20, product: "egg", everyMs: 90_000, feed: { wheat: 1 } },
  sheep: { icon: "🐑", buy: 100, sell: 50, product: "wool", everyMs: 180_000, feed: { wheat: 2 } },
  cow: { icon: "🐄", buy: 160, sell: 80, product: "milk", everyMs: 240_000, feed: { wheat: 3 } },
};
/** How many animals one player may keep. */
export const MAX_ANIMALS = 12;
/** A staying animal wanders this far (tiles) around the spot where it was told to stay. */
export const ANIMAL_ROAM = 3;
export interface Animal {
  id: number; owner: string; kind: AnimalKind; x: number; y: number;
  /** when its product is ready; null = hungry (feed it to start) */
  readyAt: number | null;
  /** walks behind its owner (true) or stays around home */
  follow: boolean;
  /** where it was told to stay (it wanders around there) */
  hx?: number; hy?: number;
}

// ---- Cooking: in your own kitchen ----
export type RecipeId = "bread" | "soup" | "cheese" | "cake";
export const RECIPES: Record<RecipeId, { cost: Inventory; gives: Inventory }> = {
  bread: { cost: { wheat: 3 }, gives: { bread: 1 } },
  soup: { cost: { fish: 2, carrot: 1 }, gives: { soup: 1 } },
  cheese: { cost: { milk: 2 }, gives: { cheese: 1 } },
  cake: { cost: { pumpkin: 1, egg: 2, wheat: 2 }, gives: { cake: 1 } },
};
export const RECIPE_IDS = Object.keys(RECIPES) as RecipeId[];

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
  chop: 2, mine: 2, mineOre: 3, mineGold: 6, harvest: 3, till: 1, plantTree: 2, "sow:": 1, "build:": 2,
  fish: 4, order: 30, cook: 6, collect: 3, feed: 1,
};
export function xpOf(stats: Record<string, number>): number {
  let xp = 0;
  for (const [k, n] of Object.entries(stats)) {
    const per = XP[k] ?? (k.startsWith("sow:") ? XP["sow:"] : k.startsWith("build:") ? XP["build:"] : 0);
    xp += per * n;
  }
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
  { stat: "store", reward: { coins: 30 } },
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
export const dailyGift = (streak: number): Inventory => DAILY_GIFTS[(Math.max(1, streak) - 1) % DAILY_GIFTS.length];
/** The day number for the daily gift (days start at midnight central European time). */
export const dayNumber = (now: number) => Math.floor((now + 3_600_000) / 86_400_000);

/** Lucky finds: now and then gathering brings a little extra. */
export const LUCKY_ACTIONS = new Set(["chop", "mine", "mineOre", "mineGold", "harvest", "fish", "collect"]);
export const LUCKY_CHANCE = 0.06;
const LUCKY: [number, Inventory][] = [
  [40, { coins: 15 }], [15, { coins: 40 }], [15, { iron: 1 }], [15, { carrotSeeds: 2 }], [8, { pumpkinSeeds: 1 }], [7, { gold: 1 }],
];
export function rollLucky(rand: () => number): Inventory | null {
  if (rand() >= LUCKY_CHANCE) return null;
  let r = rand() * LUCKY.reduce((s, [w]) => s + w, 0);
  for (const [w, gives] of LUCKY) if ((r -= w) < 0) return gives;
  return LUCKY[0][1];
}

// ---- Fishing ----
/** What a cast brings (by chance), tried in order: the first whose chance hits. Nothing at all otherwise. */
export const FISHING: { chance: number; gives: Inventory }[] = [
  { chance: 0.04, gives: { coins: 15 } }, // an old purse
  { chance: 0.1, gives: { bigFish: 1 } },
  { chance: 0.6, gives: { fish: 1 } },
];
/** A water tile that was fished needs a while before something bites there again. */
export const FISH_REST_MS = 20_000;
/** In the rain, fish bite more often (`bonus` is added to the chance of a plain fish). */
export function rollCatch(rand: () => number, bonus = 0): Inventory | null {
  for (const f of FISHING) if (rand() < f.chance + (f.gives.fish ? bonus : 0)) return f.gives;
  return null;
}

// ---- Market orders: everyone in the world sees the same three; whoever delivers first gets the reward ----
export interface Order { id: number; item: ItemId; n: number; reward: number }
export const ORDER_COUNT = 3;
/** What the market may ask for, and how many (min, max). */
export const ORDER_ITEMS: [ItemId, number, number][] = [
  ["wood", 10, 30], ["stone", 10, 30], ["wheat", 8, 24], ["carrot", 5, 15], ["pumpkin", 2, 6],
  ["iron", 3, 10], ["fish", 3, 8], ["gold", 1, 3], ["bigFish", 1, 2],
  ["egg", 3, 8], ["wool", 2, 5], ["milk", 2, 5], ["bread", 2, 5], ["soup", 1, 3], ["cheese", 1, 2], ["cake", 1, 1],
];
/** A new order: pays about twice what selling the items would bring, plus a bonus. */
export function makeOrder(id: number, rand: () => number, avoid: ItemId[] = []): Order {
  const pool = ORDER_ITEMS.filter(([it]) => !avoid.includes(it));
  const [item, lo, hi] = pool[Math.floor(rand() * pool.length)] ?? ORDER_ITEMS[0];
  const n = lo + Math.floor(rand() * (hi - lo + 1));
  const reward = Math.round((ITEMS[item].sell ?? 1) * n * 2 + 10);
  return { id, item, n, reward };
}

// ---- Emotes ----
export const EMOTES = ["👋", "😊", "😂", "❤️", "👍", "😮", "😢", "🎉"] as const;

// ---- Walking: path-finding on the tile grid (used by the server to walk players to a tapped spot) ----

export interface Tile { x: number; y: number }

/** Shortest walkable path (8 directions, no corner cutting) from `start` to the first tile where `goal` is true. */
/** Whether tile index i can be walked on; by default everything that is not solid (a player's own gates are passable for them). */
export type Passable = (i: number) => boolean;

export function findPath(tiles: number[], start: Tile, goal: (x: number, y: number) => boolean, passable?: Passable): Tile[] | null {
  // Dijkstra with real distances (diagonal steps cost √2) and a tiny cost for every change of direction,
  // so the figure takes straight lines instead of zigzagging between equally short paths.
  const n = WORLD_W * WORLD_H;
  const prev = new Int32Array(n).fill(-2);
  const cost = new Float64Array(n).fill(Infinity);
  const dir = new Int8Array(n).fill(-1);
  const si = start.y * WORLD_W + start.x;
  if (si < 0 || si >= n) return null;
  prev[si] = -1;
  cost[si] = 0;
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && (passable ? passable(y * WORLD_W + x) : !isSolid(tiles[y * WORLD_W + x]));
  // a small binary heap of [cost, index]
  const heap: [number, number][] = [[0, si]];
  const push = (e: [number, number]) => {
    heap.push(e);
    for (let k = heap.length - 1; k > 0;) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  const done = new Uint8Array(n);
  while (heap.length) {
    const [c, i] = pop();
    if (done[i]) continue;
    done[i] = 1;
    const x = i % WORLD_W, y = (i / WORLD_W) | 0;
    if (goal(x, y)) {
      const path: Tile[] = [];
      for (let j = i; j !== si; j = prev[j]) path.push({ x: j % WORLD_W, y: (j / WORLD_W) | 0 });
      return path.reverse();
    }
    let d = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      d++;
      const nx = x + dx, ny = y + dy;
      if (!free(nx, ny)) continue;
      if (dx && dy && !(free(x + dx, y) && free(x, y + dy))) continue; // no squeezing past corners
      const j = ny * WORLD_W + nx;
      const nc = c + (dx && dy ? Math.SQRT2 : 1) + (dir[i] >= 0 && dir[i] !== d ? 0.01 : 0);
      if (done[j] || nc >= cost[j]) continue;
      cost[j] = nc;
      prev[j] = i;
      dir[j] = d;
      push([nc, j]);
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

export type VehicleKind = "tractor" | "plane" | "trailer";
export const VEHICLES: VehicleKind[] = ["tractor", "plane", "trailer"];
/** A vehicle nobody sits in (a trailer not behind a driven tractor), with what is loaded in it. */
export interface ParkedVehicle { owner: string; kind: VehicleKind; x: number; y: number; cargo?: Inventory }

export interface PlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  tractor?: boolean; // drives a tractor
  trailer?: boolean; // …with the trailer behind it
  flying?: boolean; // in a plane
  level?: number; // experience level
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
  | { t: "implement"; action: string | null }
  // storehouse at tile index i: n > 0 puts n of item in, n < 0 takes them out; n = 0 just asks what is inside
  // (from: instead of the backpack, my vehicle standing next to the storehouse)
  | { t: "store"; i: number; item?: ItemId; n?: number; from?: VehicleKind }
  | { t: "fly"; on: boolean }
  /** get on (true) or off my tractor; if it stands elsewhere, the figure walks there first */
  | { t: "drive"; on: boolean }
  /** hitch (true) the trailer behind my tractor (driving there first), or leave it standing here */
  | { t: "hitch"; on: boolean }
  /** my parked vehicle: load (n > 0) from my backpack or unload (n < 0) into it */
  | { t: "cargo"; kind: VehicleKind; item: ItemId; n: number }
  /** my parked vehicle: load everything from my backpack ("in") or unload as much as fits ("out"); walks there first */
  | { t: "cargoAll"; kind: VehicleKind; dir: "in" | "out" }
  /** my storehouse at tile index i: put in everything from my backpack and my vehicles beside it; walks there first */
  | { t: "storeAll"; i: number }
  // throw away n of an item (a way out when the backpack is full)
  | { t: "drop"; item: ItemId; n: number }
  // fire a rocket at another player's plane
  | { t: "shoot"; at: string }
  /** hand in a market order (standing at the market) */
  | { t: "deliver"; id: number }
  /** a speech bubble over my figure (one of EMOTES) */
  | { t: "emote"; e: string }
  /** buy an animal at the market: it follows me */
  | { t: "buyAnimal"; kind: AnimalKind }
  /** my animal: feed it, collect its product, let it follow me, make it stay here, or sell it (walks there first) */
  | { t: "animal"; id: number; do: "feed" | "collect" | "follow" | "stay" | "sell" }
  /** cook a recipe in my kitchen at tile index i (walks there first) */
  | { t: "cook"; i: number; recipe: RecipeId }
  /** collect the reward of a finished goal (index into GOALS) */
  | { t: "claimGoal"; k: number }
  /** open today's daily gift */
  | { t: "claimDaily" };

export interface CropState extends Crop {
  i: number; // tile index (y * WORLD_W + x)
}

/** Why an action could not be done. */
export type FailReason =
  | "inTheWay" | "cantAfford" | "notYours" | "full" | "storeFull" | "notEmpty" | "farFromMarket" | "cantLand" | "flying"
  | "tooFar" | "noRocket" | "vehicleFull" | "nothingToMove" | "needRod" | "tooManyAnimals" | "needFeed" | "notReady";

/** Something that happened to you (also while you were away). */
export interface Notice { k: "rammed" | "broken" | "hit" | "shotDown"; who: string; tile: number; x: number; y: number; at: number }

// ---- Server -> client (WebSocket) ----
export type ServerMsg =
  | {
      t: "welcome"; you: string; now: number; inv: Inventory; stats: Stats; crops: CropState[];
      /** who built what (tile index -> player id); only they can walk through their gates or take it down */
      builtBy: Record<string, string>;
      /** wooden buildings hit by a tractor: tile index -> hits */
      damage: Record<string, number>;
      /** what happened while you were away */
      notices: Notice[];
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
  | { t: "damage"; i: number; hits: number } // 0 = repaired
  | { t: "notice"; notice: Notice }
  | { t: "storage"; i: number; items: Inventory }
  /** where the vehicles stand that nobody sits in (all of them, sent whenever one moves) */
  | { t: "vehicles"; list: ParkedVehicle[] }
  /** things moved for me: into a vehicle (the backpack was full), the storehouse, the backpack, or thrown away */
  | { t: "moved"; items: Inventory; into: VehicleKind | "store" | "bag" | "gone" }
  /** a rocket (from a player or an anti-aircraft gun at x, y) flies at a plane; hit or not; down: it crashed */
  | { t: "shot"; x: number; y: number; tx: number; ty: number; at: string; hit: boolean; down: boolean }
  /** the market orders (all of them); done: who just delivered which one */
  | { t: "orders"; list: Order[]; done?: { who: string; name: string; order: Order } }
  /** someone cast a line at tile (x, y); what they caught (null = nothing bit) */
  | { t: "splash"; id: string; x: number; y: number; caught: Inventory | null }
  /** all animals of the world (sent when one moves or changes) */
  | { t: "animals"; list: Animal[] }
  /** something was cooked at tile index i (for the smoke and the sound) */
  | { t: "cooked"; i: number; recipe: RecipeId }
  /** something nice for me: a level reached, a goal or the daily gift collected, a lucky find */
  | { t: "reward"; why: "level" | "goal" | "daily" | "lucky"; gives: Inventory; level?: number; streak?: number }
  /** today's daily gift is waiting (streak: the how-manyth day in a row it will be) */
  | { t: "daily"; streak: number; gives: Inventory }
  /** a player shows an emote */
  | { t: "emote"; id: string; e: string }
  | { t: "error"; message: string };
