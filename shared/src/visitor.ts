// The visiting boat: every day it lies at the island with a wish (things to bring, paid double) and two rare
// decorations for coins. What the visitor wishes and sells is a pure function of the day, like the events; only how
// much of the wish was brought is saved with the world. Nothing runs out: every piece is paid when it is handed over.
import { hashRand } from "./daily.ts";
import { ITEMS, type Inventory, type ItemId } from "./items.ts";

/** Decorations only the visitor has. They are things one owns (no room needed), placed like other decoration. */
export type DecoId = "gnome" | "parasol" | "campfire" | "fountain";
export const DECO_PRICES: Record<DecoId, number> = { gnome: 150, parasol: 200, campfire: 300, fountain: 600 };
export const DECO_IDS = Object.keys(DECO_PRICES) as DecoId[];
export const isDeco = (v: unknown): v is DecoId => typeof v === "string" && Object.hasOwn(DECO_PRICES, v);
/** A thank-you everybody who helped with a whole wish gets (the fountain is only for sale). */
const KEEPSAKES: DecoId[] = ["gnome", "parasol", "campfire"];

/** What can be wished for: how many, and from which level of the island's most experienced player. */
const WISHES: { item: ItemId; n: number; level: number }[] = [
  { item: "wood", n: 20, level: 1 }, { item: "stone", n: 20, level: 1 }, { item: "wheat", n: 12, level: 1 },
  { item: "shell", n: 3, level: 2 }, { item: "carrot", n: 9, level: 3 }, { item: "fish", n: 5, level: 4 },
  { item: "egg", n: 4, level: 4 }, { item: "iron", n: 6, level: 4 }, { item: "pumpkin", n: 4, level: 5 },
  { item: "wool", n: 3, level: 6 }, { item: "bread", n: 3, level: 6 }, { item: "honey", n: 4, level: 6 },
  { item: "milk", n: 3, level: 7 }, { item: "soup", n: 2, level: 7 },
];
export const WISH_SIZE = 3;
/** A wished thing is paid this many times its market price. */
export const WISH_PAY = 2;

/** Today's wish: three different things, the same all day for one island. */
export function wishOn(day: number, level: number): Inventory {
  const pool = WISHES.filter((w) => w.level <= level), out: Inventory = {};
  for (let k = 0; Object.keys(out).length < Math.min(WISH_SIZE, pool.length) && k < 60; k++) {
    const w = pool[Math.floor(hashRand(day, 911, k) * pool.length)];
    out[w.item] = w.n;
  }
  return out;
}
/** The two decorations aboard today. */
export function stockOn(day: number): DecoId[] {
  const first = Math.floor(hashRand(day, 912) * DECO_IDS.length);
  const second = (first + 1 + Math.floor(hashRand(day, 913) * (DECO_IDS.length - 1))) % DECO_IDS.length;
  return [DECO_IDS[first], DECO_IDS[second]];
}
export const keepsakeOn = (day: number): DecoId => KEEPSAKES[Math.floor(hashRand(day, 914) * KEEPSAKES.length)];
/** What n of a wished thing bring. */
export const wishPay = (item: ItemId, n: number) => (ITEMS[item].sell ?? 1) * WISH_PAY * n;

/** What a world saves about today's visit. */
export interface Visit {
  day: number;
  /** the island's level when the day's wish was made (it stays the same all day) */
  level: number;
  have: Inventory;
  /** player ids who brought something */
  helpers: string[];
}
/** What the clients are told. */
export interface VisitView { day: number; need: Inventory; have: Inventory; stock: DecoId[]; keepsake: DecoId; helpers: string[] }

/** What is still missing from the wish (empty: all there). */
export function visitMissing(v: Pick<VisitView, "need" | "have">): Inventory {
  const out: Inventory = {};
  for (const [k, n] of Object.entries(v.need) as [ItemId, number][]) if (n > (v.have[k] ?? 0)) out[k] = n - (v.have[k] ?? 0);
  return out;
}
