// Items, prices, crafting, carrying, vehicles and the backpack.

// ---- Content tables: items, crops, buildings, market prices ----

export type ItemId =
  | "coins" | "wood" | "stone" | "iron" | "seeds" | "carrotSeeds" | "pumpkinSeeds" | "sapling" | "wheat" | "carrot" | "pumpkin"
  | "gold" | "tractor" | "plane" | "trailer" | "rocket" | "rod" | "fish" | "bigFish"
  | "egg" | "wool" | "milk" | "bread" | "soup" | "cheese" | "cake"
  | "axe" | "pickaxe" | "fineRod" | "sandwich" | "feast"
  | "seasonSeeds" | "strawberry" | "sunflower" | "corn" | "cabbage" | "nightFish" | "can" | "honey" | "honeyCake" | "truffle" | "truffleBread" | "shell" | "coral"
  | "gnome" | "parasol" | "campfire" | "fountain";
/** material: for building · seed: to sow/plant · produce: harvest, to sell · food: cooked · weapon: to shoot at planes · deco: rare decoration from the visiting boat */
export type ItemKind = "money" | "material" | "seed" | "produce" | "food" | "tool" | "weapon" | "deco";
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
  sandwich: { icon: "🥪", kind: "food", sell: 60 }, // bread + cheese
  feast: { icon: "🍱", kind: "food", sell: 240 }, // soup + pie + sandwich: the end of the recipe chain
  // better tools (one of each): they bring a little more (TOOL_BONUS) or better catches
  axe: { icon: "🪓", kind: "tool", buy: 40, sell: 15 },
  pickaxe: { icon: "⛏️", kind: "tool", buy: 60, sell: 20 },
  fineRod: { icon: "🪝", kind: "tool", buy: 120, sell: 40 },
  can: { icon: "🪣", kind: "tool", buy: 20, sell: 8 }, // watering can: growing crops are ripe sooner
  wheat: { icon: "🌾", kind: "produce", sell: 2 },
  carrot: { icon: "🥕", kind: "produce", sell: 6 },
  pumpkin: { icon: "🎃", kind: "produce", sell: 20 },
  // the seasons (shared/src/seasons.ts): one kind of seed that grows into the plant of the season it is sown in
  seasonSeeds: { icon: "🌰", kind: "seed", buy: 8 },
  strawberry: { icon: "🍓", kind: "produce", sell: 7 },
  sunflower: { icon: "🌻", kind: "produce", sell: 7 },
  corn: { icon: "🌽", kind: "produce", sell: 7 },
  cabbage: { icon: "🥬", kind: "produce", sell: 7 },
  nightFish: { icon: "🐡", kind: "produce", sell: 30 }, // only bites at night
  honey: { icon: "🍯", kind: "produce", sell: 12 }, // from a beehive
  shell: { icon: "🐚", kind: "produce", sell: 8 }, // washed up on the beach
  coral: { icon: "🪸", kind: "produce", sell: 40 },
  honeyCake: { icon: "🍰", kind: "food", sell: 55 }, // honey + egg + wheat
  truffle: { icon: "🍄", kind: "produce", sell: 32 }, // a pig digs it up
  truffleBread: { icon: "🥖", kind: "food", sell: 60 }, // bread + truffle
  // rare decoration (shared/src/visitor.ts): no market price, only the visiting boat has it
  gnome: { icon: "🧙", kind: "deco" },
  parasol: { icon: "⛱️", kind: "deco" },
  campfire: { icon: "🔥", kind: "deco" },
  fountain: { icon: "⛲", kind: "deco" },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const isItem = (v: unknown): v is ItemId => typeof v === "string" && Object.hasOwn(ITEMS, v);

/** Things made in the workshop (market sheet) from materials. Tools: you can own one. */
export const CRAFTS: Partial<Record<ItemId, Inventory>> = {
  tractor: { wood: 10, iron: 5 },
  plane: { wood: 20, iron: 20, gold: 10 },
  trailer: { wood: 8, iron: 4 },
  rod: { wood: 3 },
  axe: { wood: 4, iron: 2 },
  pickaxe: { wood: 4, iron: 4 },
  fineRod: { wood: 3, iron: 3, gold: 1 },
  can: { iron: 2 },
};
/** The better tools, in the order the workshop shows them. */
export const TOOLS: ItemId[] = ["rod", "can", "axe", "pickaxe", "fineRod"];
/** Flying: fast, over water, fences and everything; you can't work while flying and only land where you can stand. */
export const PLANE_SPEED = 12;
/** Hits a plane takes before it crashes (it heals one a minute); how far rockets reach; the anti-aircraft gun. */
export const PLANE_HP = 3;
export const ROCKET_RANGE = 10;
export const ROCKET_HIT = 0.75;
export const FLAK_RANGE = 6;
export const FLAK_EVERY_MS = 4000;
export const FLAK_HIT = 0.5;

// ---- Room: everything one owns is in one place, one's store of things (shown as the backpack 🎒), wherever one is.
// Nothing is carried back and forth: every storehouse one builds, one's trailer and one's plane just make it bigger. ----
export const BAG_SIZE = 50;
/** What was thrown away can be taken back this long (a mistake on a small screen is easy). */
export const UNDO_MS = 30_000;
export const TRAILER_SIZE = 100;
export const PLANE_CARGO = 150;
export const STORE_SIZE = 500;
/** Coins, tools and rare decorations don't take room. */
export const takesRoom = (item: ItemId) => !["money", "tool", "deco"].includes(ITEMS[item].kind);
export const loadOf = (inv: Inventory) =>
  (Object.entries(inv) as [ItemId, number][]).reduce((s, [k, n]) => s + (isItem(k) && takesRoom(k) ? n : 0), 0);
/** What makes room: how many storehouses one built, and whether one owns a trailer and a plane. */
export interface RoomParts { stores: number; trailer: boolean; plane: boolean }
/** How much room one's things have. */
export const roomOf = (p: RoomParts) => BAG_SIZE + p.stores * STORE_SIZE + (p.trailer ? TRAILER_SIZE : 0) + (p.plane ? PLANE_CARGO : 0);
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
export const AREA_ACTIONS = new Set(["harvest", "sow:wheat", "sow:carrot", "sow:pumpkin", "sow:season", "water"]);
/**
 * Driving a tractor: ripe crops in the 3×3 around it are always harvested; with a repeat-mode action chosen,
 * AREA_ACTIONS are done in the 3×3 around it and these on the tile under it.
 */
export const DRIVE_UNDER = new Set(["till", "build:path", "build:floor"]);

export type Inventory = Partial<Record<ItemId, number>>;
export const MAX_STACK = 9999;
/** Coins pile up much higher than things (a plane alone sells for 750). */
export const MAX_COINS = 9_999_999;
/** The most one can have of an item. */
export const stackLimit = (item: ItemId) => (ITEMS[item].kind === "money" ? MAX_COINS : MAX_STACK);
export const START_ITEMS: Inventory = { seeds: 3, coins: 10 };

export function canAfford(inv: Inventory, cost: Inventory): boolean {
  return (Object.entries(cost) as [ItemId, number][]).every(([k, n]) => (inv[k] ?? 0) >= n);
}

export type VehicleKind = "tractor" | "plane" | "trailer";
export const VEHICLES: VehicleKind[] = ["tractor", "plane", "trailer"];
/** A vehicle nobody sits in (a trailer not behind a driven tractor). `h`: the way it points (radians, 0 = right). */
export interface ParkedVehicle { owner: string; kind: VehicleKind; x: number; y: number; h?: number }
