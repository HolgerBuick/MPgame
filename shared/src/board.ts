// The island's notice board at the market: players sell things to each other, also while the seller is away. What is
// offered leaves the seller's things until somebody takes it (or the seller takes it back). The price is fixed, so it
// is one tap for both: more than the market pays the seller, and the buyer gets things they may not be able to make yet.
// No coins are created: they move from the buyer to the seller.
import { ITEMS, type ItemId } from "./items.ts";

export interface Offer { id: number; by: string; item: ItemId; n: number }
/** What the clients are told. */
export type OfferView = Offer & { name: string };

/** Offers one player can have up at once, and how many of a thing one offer holds at most. */
export const BOARD_MAX = 3;
export const BOARD_LOT = 10;
export const BOARD_MARKUP = 1.5;
export const offerable = (item: ItemId) => ["material", "produce", "food"].includes(ITEMS[item].kind) && !!ITEMS[item].sell;
export const offerPrice = (item: ItemId, n: number) => Math.ceil((ITEMS[item].sell ?? 0) * BOARD_MARKUP * n);
