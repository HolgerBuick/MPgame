// Crops, buildings and what can be done on a tile (actionsAt: the rules of the game).
import { TILE } from "./world.ts";
import type { Inventory, ItemId } from "./items.ts";
import { SEASON_CROP, seasonAt } from "./seasons.ts";

export type CropId = "wheat" | "carrot" | "pumpkin" | "tree" | "strawberry" | "sunflower" | "corn" | "cabbage" | "honey";
export interface CropDef {
  growMs: number;
  /** the item used to sow/plant it */
  seed: ItemId;
  /** what harvesting the ripe crop gives (always one seed back, so you can sow again) */
  yields?: Inventory;
  /** when grown, the crop turns into this tile by itself (saplings -> trees) */
  becomes?: number;
  /** made by bees in a beehive: never sown or watered; after collecting it starts again by itself */
  hive?: true;
}
export const CROPS: Record<CropId, CropDef> = {
  wheat: { growMs: 240_000, seed: "seeds", yields: { wheat: 4, seeds: 1 } },
  carrot: { growMs: 480_000, seed: "carrotSeeds", yields: { carrot: 3, carrotSeeds: 1 } },
  pumpkin: { growMs: 900_000, seed: "pumpkinSeeds", yields: { pumpkin: 2, pumpkinSeeds: 1 } },
  tree: { growMs: 300_000, seed: "sapling", becomes: TILE.TREE },
  // season plants: sown with season seeds, whichever plant belongs to the season (SEASON_CROP); a ripe one can still
  // be harvested after its season
  strawberry: { growMs: 480_000, seed: "seasonSeeds", yields: { strawberry: 3, seasonSeeds: 1 } },
  sunflower: { growMs: 480_000, seed: "seasonSeeds", yields: { sunflower: 3, seasonSeeds: 1 } },
  corn: { growMs: 480_000, seed: "seasonSeeds", yields: { corn: 3, seasonSeeds: 1 } },
  cabbage: { growMs: 480_000, seed: "seasonSeeds", yields: { cabbage: 3, seasonSeeds: 1 } },
  // the bees of a beehive: flower beds nearby make them quicker (see hiveStart)
  honey: { growMs: 720_000, seed: "honey", yields: { honey: 2 }, hive: true },
};

// ---- Beehives: honey, sooner with flowers around ----
/** How far bees fly for flowers (tiles, in each direction), and how many flower beds count. */
export const HIVE_REACH = 2, HIVE_FLOWERS = 4;
/** Each flower bed nearby saves this share of the honey's time (4 beds: 60 % sooner). */
export const HIVE_FLOWER_SAVE = 0.15;
/** Flower beds (and grown sunflowers) within HIVE_REACH of tile (x, y), at most HIVE_FLOWERS. */
export function flowersNear(tileAt: (x: number, y: number) => number, cropAt: (x: number, y: number) => Crop | undefined, x: number, y: number) {
  let n = 0;
  for (let dy = -HIVE_REACH; dy <= HIVE_REACH; dy++) for (let dx = -HIVE_REACH; dx <= HIVE_REACH; dx++) {
    if (tileAt(x + dx, y + dy) === TILE.FLOWERS || cropAt(x + dx, y + dy)?.type === "sunflower") n++;
  }
  return Math.min(HIVE_FLOWERS, n);
}
/** When a hive's honey counts as started, with `flowers` flower beds around it. */
export const hiveStart = (now: number, flowers: number) => now - Math.round(Math.min(HIVE_FLOWERS, flowers) * HIVE_FLOWER_SAVE * CROPS.honey.growMs);
/** Until a player has harvested once, what they sow is ripe this quickly: the whole loop is seen in the first minutes. */
export const FIRST_CROP_MS = 30_000;
/** When a crop sown now counts as planted: earlier for a player's very first harvest (see FIRST_CROP_MS). */
export function plantedAt(crop: CropId, now: number, harvestedBefore: boolean) {
  const def = CROPS[crop];
  return def.yields && !harvestedBefore ? now - Math.max(0, def.growMs - FIRST_CROP_MS) : now;
}
/** Crops sown on a field. */
export const FIELD_CROPS: CropId[] = ["wheat", "carrot", "pumpkin"];

export type BuildId = "fence" | "gate" | "floor" | "path" | "scarecrow" | "wall" | "store" | "bridge" | "flak" | "kitchen"
  | "flowers" | "bench" | "lantern" | "well" | "hedge" | "house" | "house2" | "house3" | "hive"
  | "gnome" | "parasol" | "campfire" | "fountain";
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
  // decoration
  flowers: { tile: TILE.FLOWERS, cost: { coins: 5 } },
  bench: { tile: TILE.BENCH, cost: { wood: 3 } },
  lantern: { tile: TILE.LANTERN, cost: { wood: 1, iron: 1 } },
  well: { tile: TILE.WELL, cost: { stone: 8, wood: 2 } },
  hedge: { tile: TILE.HEDGE, cost: { sapling: 1 } },
  // my house: a hut, made bigger on the spot (taking a stage down goes back to the one before)
  house: { tile: TILE.HOUSE1, cost: { wood: 20, stone: 10 } },
  house2: { tile: TILE.HOUSE2, cost: { wood: 20, stone: 20, iron: 5 }, on: [TILE.HOUSE1] },
  house3: { tile: TILE.HOUSE3, cost: { stone: 30, iron: 10, gold: 3 }, on: [TILE.HOUSE2] },
  // bees: honey, quicker with flower beds around
  hive: { tile: TILE.HIVE, cost: { wood: 6, iron: 1 } },
  // rare decoration from the visiting boat: placing uses the thing up, taking it down gives it back
  gnome: { tile: TILE.GNOME, cost: { gnome: 1 } },
  parasol: { tile: TILE.PARASOL, cost: { parasol: 1 } },
  campfire: { tile: TILE.CAMPFIRE, cost: { campfire: 1 } },
  fountain: { tile: TILE.FOUNTAIN, cost: { fountain: 1 } },
};
/** Pure decoration (the "🌸 Decorate" group in the action bar). */
export const DECO_BUILDS = new Set<string>(["build:flowers", "build:bench", "build:lantern", "build:well", "build:hedge",
  "build:gnome", "build:parasol", "build:campfire", "build:fountain"]);
const BUILD_BY_TILE = new Map(Object.values(BUILDS).map((b) => [b.tile, b]));
/** Tiles players build (they remember who built them). */
export const isBuilt = (tile: number) => BUILD_BY_TILE.has(tile);

export interface Crop {
  type: CropId;
  at: number; // planted at (server time, ms)
  /** watered (by a player or the rain): it is ripe WATER_SAVE of its time sooner, once */
  wet?: boolean;
}
/** Watering saves this share of a crop's growing time (once per crop; rain waters every growing crop). */
export const WATER_SAVE = 0.25;
/** A crop watered now: planted earlier by WATER_SAVE of its growing time. */
export const watered = (c: Crop): Crop => ({ ...c, at: c.at - Math.round(WATER_SAVE * CROPS[c.type].growMs), wet: true });
/** Can this crop still be watered (growing, not yet watered, a field crop)? */
export const thirsty = (c: Crop, now: number) => !c.wet && !!CROPS[c.type]?.yields && !CROPS[c.type].hive && now - c.at < CROPS[c.type].growMs;

/** One thing you can do on a tile: what it costs, what you get, and how the tile changes. */
export interface ActionOption {
  id: string; // "chop", "mine", "harvest", "till", "untill", "plantTree", "sow:<crop>", "build:<id>", "remove"
  cost: Inventory;
  gives: Inventory;
  tile?: number; // tile afterwards
  crop?: CropId | null; // crop afterwards (null = removed)
  /** a tool that is needed (and kept), e.g. the fishing rod */
  needs?: ItemId;
  /** waters the crop on the tile (see `watered`) */
  water?: true;
}
/** Actions a plain tap does straight away (no menu). */
export const TAP_ACTIONS = new Set(["chop", "mine", "mineOre", "mineGold", "harvest", "beach", "dig"]);

/** The game rules in one place: everything possible on a tile. Used by the server (to check) and the client (menus). */
/**
 * `near(dx, dy)`: the tile next to this one (only needed for bridges: they must start at land or another bridge).
 * (Taking down a storehouse also needs one's things to fit in the room left; the server checks that.)
 */
export function actionsAt(
  tile: number, crop: Crop | undefined, now: number, near?: (dx: number, dy: number) => number,
): ActionOption[] {
  if (crop) {
    const def = CROPS[crop.type];
    if (thirsty(crop, now)) return [{ id: "water", cost: {}, gives: {}, needs: "can", water: true }];
    // collecting honey leaves the bees at work: the crop starts again (the server adds the flowers' head start)
    const ripe = def?.yields && now - crop.at >= def.growMs ? [{ id: "harvest", cost: {}, gives: def.yields, crop: def.hive ? crop.type : null }] : [];
    if (tile === TILE.HIVE) return [...ripe, { id: "remove", cost: {}, gives: BUILDS.hive.cost, tile: TILE.GRASS, crop: null }];
    return ripe;
  }
  const out: ActionOption[] = [];
  if (tile === TILE.TREE) out.push({ id: "chop", cost: {}, gives: { wood: 2, sapling: 1 }, tile: TILE.GRASS });
  if (tile === TILE.STONE) out.push({ id: "mine", cost: {}, gives: { stone: 2 }, tile: TILE.GRASS });
  if (tile === TILE.ORE) out.push({ id: "mineOre", cost: {}, gives: { iron: 1, stone: 1 }, tile: TILE.GRASS });
  if (tile === TILE.GOLD) out.push({ id: "mineGold", cost: {}, gives: { gold: 1, stone: 1 }, tile: TILE.GRASS });
  // something washed up: what it holds is decided by the server (see rollBeach); "gives" is only a guess for the room
  if (tile === TILE.FLOTSAM) out.push({ id: "beach", cost: {}, gives: { wood: 3 }, tile: TILE.SAND });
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
    out.push({ id: "sow:season", cost: { seasonSeeds: 1 }, gives: {}, crop: SEASON_CROP[seasonAt(now)] });
    out.push({ id: "untill", cost: {}, gives: {}, tile: TILE.GRASS });
  }
  // fishing from the shore: what bites is decided by the server (see FISHING); "gives" is the most it can be
  if (tile === TILE.WATER) out.push({ id: "fish", cost: {}, gives: { fish: 1 }, needs: "rod" });
  if (tile === TILE.FENCE) out.push({ id: "build:gate", cost: { wood: 1 }, gives: {}, tile: TILE.GATE }); // fence wood is reused
  const built = BUILD_BY_TILE.get(tile);
  if (built) out.push({ id: "remove", cost: {}, gives: built.cost, tile: built.on?.[0] ?? TILE.GRASS });
  return out;
}

/** Better tools bring a little more of the same (only when it fits in the backpack). */
export const TOOL_BONUS: { tool: ItemId; actions: string[]; gives: Inventory }[] = [
  { tool: "axe", actions: ["chop"], gives: { wood: 1 } },
  { tool: "pickaxe", actions: ["mine", "mineOre", "mineGold"], gives: { stone: 1 } },
];
export function toolBonus(action: string, inv: Inventory): { tool: ItemId; gives: Inventory } | null {
  const b = TOOL_BONUS.find((t) => t.actions.includes(action) && (inv[t.tool] ?? 0) > 0);
  return b ? { tool: b.tool, gives: b.gives } : null;
}
/** Do I have the tool an action needs? The fine rod does what a rod does. */
export const hasTool = (inv: Inventory, tool: ItemId) => (inv[tool] ?? 0) > 0 || (tool === "rod" && (inv.fineRod ?? 0) > 0);
