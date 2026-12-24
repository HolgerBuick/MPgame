// Animals and cooking.
import type { Inventory, ItemId } from "./items.ts";
import { TILE } from "./world.ts";

// ---- Animals: bought at the market, they follow their owner until told to stay; fed, they give eggs, wool, milk, truffles ----
export type AnimalKind = "chicken" | "sheep" | "cow" | "pig";
export const ANIMAL_KINDS: AnimalKind[] = ["chicken", "sheep", "cow", "pig"];
export interface AnimalDef { icon: string; buy: number; sell: number; product: ItemId; everyMs: number; feed: Inventory }
export const ANIMALS: Record<AnimalKind, AnimalDef> = {
  chicken: { icon: "🐔", buy: 40, sell: 20, product: "egg", everyMs: 90_000, feed: { wheat: 1 } },
  sheep: { icon: "🐑", buy: 100, sell: 50, product: "wool", everyMs: 180_000, feed: { wheat: 2 } },
  cow: { icon: "🐄", buy: 160, sell: 80, product: "milk", everyMs: 240_000, feed: { wheat: 3 } },
  // eats carrots and digs up truffles – twice as fast near the woods (WOODS_TREES trees around it)
  pig: { icon: "🐖", buy: 220, sell: 110, product: "truffle", everyMs: 360_000, feed: { carrot: 2 } },
};
/** A pig is "in the woods" with this many trees within WOODS_REACH tiles; there it finds truffles WOODS_FACTOR as slowly. */
export const WOODS_REACH = 2, WOODS_TREES = 3, WOODS_FACTOR = 0.5;
/** Trees within WOODS_REACH of tile (x, y). */
export function treesNear(tileAt: (x: number, y: number) => number, x: number, y: number) {
  let n = 0;
  for (let dy = -WOODS_REACH; dy <= WOODS_REACH; dy++) for (let dx = -WOODS_REACH; dx <= WOODS_REACH; dx++) if (tileAt(x + dx, y + dy) === TILE.TREE) n++;
  return n;
}
/** How long an animal fed at a spot with `trees` around it takes for its product. */
export const animalEveryMs = (kind: AnimalKind, trees: number) =>
  kind === "pig" && trees >= WOODS_TREES ? Math.round(ANIMALS[kind].everyMs * WOODS_FACTOR) : ANIMALS[kind].everyMs;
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
export type RecipeId = "bread" | "soup" | "cheese" | "cake" | "honeyCake" | "sandwich" | "feast" | "truffleBread";
export const RECIPES: Record<RecipeId, { cost: Inventory; gives: Inventory }> = {
  bread: { cost: { wheat: 3 }, gives: { bread: 1 } },
  soup: { cost: { fish: 2, carrot: 1 }, gives: { soup: 1 } },
  cheese: { cost: { milk: 2 }, gives: { cheese: 1 } },
  cake: { cost: { pumpkin: 1, egg: 2, wheat: 2 }, gives: { cake: 1 } },
  honeyCake: { cost: { honey: 2, egg: 1, wheat: 2 }, gives: { honeyCake: 1 } },
  // chains: dishes made from dishes, so planning ahead pays
  sandwich: { cost: { bread: 1, cheese: 1 }, gives: { sandwich: 1 } },
  feast: { cost: { soup: 1, cake: 1, sandwich: 1 }, gives: { feast: 1 } },
  truffleBread: { cost: { bread: 1, truffle: 1 }, gives: { truffleBread: 1 } },
};
export const RECIPE_IDS = Object.keys(RECIPES) as RecipeId[];
