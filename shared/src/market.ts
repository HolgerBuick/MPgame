// Fishing, market orders, emotes.
import { ITEMS, type Inventory, type ItemId } from "./items.ts";
import { NIGHT_FISH_CHANCE } from "./seasons.ts";

// ---- Fishing ----
/** What a cast brings (by chance), tried in order: the first whose chance hits. Nothing at all otherwise. */
export const FISHING: { chance: number; gives: Inventory }[] = [
  { chance: 0.04, gives: { coins: 15 } }, // an old purse
  { chance: 0.1, gives: { bigFish: 1 } },
  { chance: 0.6, gives: { fish: 1 } },
];
/** A water tile that was fished needs a while before something bites there again. */
export const FISH_REST_MS = 20_000;
/**
 * In the rain, fish bite more often (`bonus` is added to the chance of a plain fish, `big` to a tropical fish); at
 * night (`night`) the rare night fish may bite first.
 */
export function rollCatch(rand: () => number, bonus = 0, big = 0, night = false): Inventory | null {
  if (night && rand() < NIGHT_FISH_CHANCE) return { nightFish: 1 };
  for (const f of FISHING) if (rand() < f.chance + (f.gives.fish ? bonus : 0) + (f.gives.bigFish ? big : 0)) return f.gives;
  return null;
}
/**
 * The fishing moment: after casting, something tugs at the line after BITE_MIN_MS…BITE_MAX_MS. Reeling in within
 * REEL_MS of the tug (timed on the server, with REEL_SLACK_MS for the network) catches better: REEL_BONUS more for
 * a fish, REEL_BIG for a tropical one. Not reeling in is fine too: then it is an ordinary catch.
 */
export const BITE_MIN_MS = 900, BITE_MAX_MS = 2600, REEL_MS = 1000, REEL_SLACK_MS = 350;
export const REEL_BONUS = 0.25, REEL_BIG = 0.15;
/** The better rod: tropical fish bite more often. */
export const FINE_ROD_BIG = 0.08;

// ---- Market orders: everyone in the world sees the same three; whoever delivers first gets the reward ----
export interface Order { id: number; item: ItemId; n: number; reward: number }
export const ORDER_COUNT = 3;
/** What the market may ask for, and how many (min, max). */
export const ORDER_ITEMS: [ItemId, number, number][] = [
  ["wood", 10, 30], ["stone", 10, 30], ["wheat", 8, 24], ["carrot", 5, 15], ["pumpkin", 2, 6],
  ["iron", 3, 10], ["fish", 3, 8], ["gold", 1, 3], ["bigFish", 1, 2],
  ["egg", 3, 8], ["wool", 2, 5], ["milk", 2, 5], ["bread", 2, 5], ["soup", 1, 3], ["cheese", 1, 2], ["cake", 1, 1], ["sandwich", 1, 2],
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
