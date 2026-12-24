// The beach: now and then something washes up on the sand (a tile of its own, picked up with one tap). Most finds are
// small things, but a message in a bottle holds a treasure map: a spot somewhere on the island where a chest is buried.
// This gives a reason to walk around the island and a little surprise that nobody has planned for.
import type { Inventory } from "./items.ts";
import { TILE } from "./world.ts";

/** One new find this often (while someone is on the island), and never more than BEACH_MAX on the beach at once. */
export const BEACH_EVERY_MS = 180_000;
export const BEACH_MAX = 5;

/** What a find holds (rolled by the server when it is picked up). "map": a message in a bottle with a treasure map. */
export const BEACH_FINDS: { gives: Inventory | "map"; weight: number }[] = [
  { gives: { wood: 3 }, weight: 26 }, // driftwood
  { gives: { shell: 2 }, weight: 26 },
  { gives: { coral: 1 }, weight: 9 },
  { gives: { carrotSeeds: 2 }, weight: 8 },
  { gives: { pumpkinSeeds: 1 }, weight: 6 },
  { gives: { seasonSeeds: 1 }, weight: 7 },
  { gives: "map", weight: 18 },
];

/** Which find: r is a random number 0…1. Someone who still has a map to dig up gets shells instead of a second one. */
export function rollBeach(r: number, hasMap: boolean): Inventory | "map" {
  const total = BEACH_FINDS.reduce((s, f) => s + f.weight, 0);
  let x = r * total;
  for (const f of BEACH_FINDS) {
    if ((x -= f.weight) < 0) return f.gives === "map" && hasMap ? { shell: 2 } : f.gives;
  }
  return { shell: 2 };
}

/** Where a chest may be buried: open ground (grass or sand), at least this far from where the bottle was found. */
export const TREASURE_GROUND: number[] = [TILE.GRASS, TILE.SAND];
export const TREASURE_MIN_DIST = 18;

/** What the chest holds: coins and a gold nugget, plus one of these (r: 0…1). */
export function rollChest(r: number): Inventory {
  const extra: Inventory[] = [{ coral: 2 }, { gold: 1 }, { seasonSeeds: 3 }, { shell: 4, coral: 1 }];
  return addTo({ coins: 120, gold: 1 }, extra[Math.min(extra.length - 1, Math.floor(r * extra.length))]);
}
const addTo = (a: Inventory, b: Inventory): Inventory => {
  for (const [k, n] of Object.entries(b) as [keyof Inventory, number][]) a[k] = (a[k] ?? 0) + n;
  return a;
};
