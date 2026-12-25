// The island's notice board (rules in shared/board.ts): put something up, buy it, or take it back.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import { BOARD_LOT, BOARD_MAX, isItem, offerable, offerPrice, type OfferView } from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { nearMarket } from "./market.js";
import { news } from "./together.js";

const view = (w: World): OfferView[] => (w.data.board ?? []).map((o) => ({ ...o, name: w.nameOf(o.by) }));

export function sendBoard(w: World, c?: Conn) {
  const m = { t: "board" as const, offers: view(w) };
  if (c) w.send(c.ws, m); else w.broadcast(m);
}

export function offer(w: World, c: Conn, item: unknown) {
  if (!isItem(item) || !offerable(item)) return;
  if (c.flying) return w.fail(c, "flying");
  if (!nearMarket(w, c)) return w.fail(c, "farFromMarket");
  const board = (w.data.board ??= []);
  if (board.filter((o) => o.by === c.user.id).length >= BOARD_MAX) return sendBoard(w, c);
  const n = Math.min(BOARD_LOT, w.count(c, item));
  if (n <= 0) return w.fail(c, "cantAfford");
  w.take(c, { [item]: n });
  board.push({ id: board.reduce((m, o) => Math.max(m, o.id), 0) + 1, by: c.user.id, item, n });
  w.dirty = true;
  w.sendInv(c);
  sendBoard(w);
  news(w, c, "offer", item);
}

export function takeOffer(w: World, c: Conn, id: unknown) {
  const board = w.data.board ?? [];
  const k = board.findIndex((o) => o.id === id);
  if (k < 0) return sendBoard(w, c); // somebody else was quicker
  const o = board[k], mine = o.by === c.user.id;
  if (c.flying) return w.fail(c, "flying");
  if (!nearMarket(w, c)) return w.fail(c, "farFromMarket");
  const price = mine ? 0 : offerPrice(o.item, o.n);
  if (w.count(c, "coins") < price) return w.fail(c, "cantAfford");
  if (!w.fits(c, { [o.item]: o.n })) return w.fail(c, "full");
  board.splice(k, 1);
  if (price) {
    w.take(c, { coins: price });
    pay(w, o.by, price);
    w.add(c, "boardBuy");
  }
  w.give(c, { [o.item]: o.n });
  w.dirty = true;
  w.sendInv(c);
  sendBoard(w);
}

/** The seller gets the coins at once; if they are away, they are told the next time they come. */
function pay(w: World, seller: string, coins: number) {
  const o = w.conns.get(seller);
  if (o) {
    w.give(o, { coins });
    w.send(o.ws, { t: "reward", why: "sold", gives: { coins } });
    w.sendInv(o);
  } else if (w.data.inventories[seller]) {
    w.data.inventories[seller].coins = (w.data.inventories[seller].coins ?? 0) + coins;
    const st = w.stats(seller);
    st.soldAway = (st.soldAway ?? 0) + coins;
  }
}

/** On joining: what was bought from me while I was away. */
export function tellSold(w: World, c: Conn) {
  const st = w.stats(c.user.id);
  if (!st.soldAway) return;
  w.send(c.ws, { t: "reward", why: "sold", gives: { coins: st.soldAway } });
  delete st.soldAway;
  w.dirty = true;
}
