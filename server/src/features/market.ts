// The market (buying, selling, crafting in the workshop, orders) and fishing.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  CRAFTS, ITEMS, MAX_STACK, TILE, WORLD_H, WORLD_W, canAfford, isItem, type Order, FISH_REST_MS, ORDER_COUNT,
  makeOrder, rollCatch, isRaining, isNight, sellPrice, eventAt, FISH_SWARM_BONUS, BITE_MIN_MS, BITE_MAX_MS, REEL_MS, REEL_SLACK_MS,
  REEL_BONUS, REEL_BIG, FINE_ROD_BIG, LIGHTHOUSE_NIGHT_FISH, hasBuilt, orderPay,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { isVehicle } from "../util.js";
import { lucky } from "./rewards.js";
import { newVehicle, sellVehicle } from "./vehicles.js";
import { news } from "./together.js";

/** Market: sell items for coins, or buy seeds with coins. */
export function trade(w: World, c: Conn, kind: "sell" | "buy", item: unknown, n: unknown) {
  if (!isItem(item)) return;
  const count = Math.floor(Number(n));
  if (!(count >= 1 && count <= MAX_STACK)) return;
  const price = kind === "sell" ? sellPrice(item, Date.now()) : ITEMS[item].buy; // some goods are wanted today
  if (!price) return;
  if (kind === "buy" && ITEMS[item].kind === "tool" && (count > 1 || w.count(c, item) > 0)) return; // one is enough
  if (c.flying) return w.fail(c, "flying");
  if (!nearMarket(w, c)) return w.fail(c, "farFromMarket");
  if (kind === "buy" && !w.fits(c, { [item]: count })) return w.fail(c, "full");
  if (kind === "sell") {
    // (checked before anything happens to a vehicle, so a wrong request leaves it standing)
    if (w.count(c, item) < count) return w.fail(c, "cantAfford");
    if (isVehicle(item) && !sellVehicle(w, c, item)) return;
    w.take(c, { [item]: count });
    w.give(c, { coins: price * count });
    w.add(c, "sell", count);
  } else {
    if (w.count(c, "coins") < price * count) return w.fail(c, "cantAfford");
    w.take(c, { coins: price * count });
    w.give(c, { [item]: count });
    w.add(c, `buy:${item}`, count);
    if (isVehicle(item)) { w.add(c, item); newVehicle(w, c, item); news(w, c, "vehicle", item); }
  }
  w.sendInv(c);
}


/** The market orders of this world (made up when missing). */
export function orders(w: World): Order[] {
  const d = w.data;
  d.orders ??= [];
  d.nextOrder ??= 1;
  while (d.orders.length < ORDER_COUNT) {
    d.orders.push(makeOrder(d.nextOrder++, Math.random, d.orders.map((o) => o.item)));
    w.dirty = true;
  }
  return d.orders;
}


/** Hand in an order at the market: the items go, the reward comes, and a new order takes its place. */
export function deliver(w: World, c: Conn, id: unknown) {
  const list = orders(w);
  const k = list.findIndex((o) => o.id === id);
  if (k < 0) return w.send(c.ws, { t: "orders", list }); // someone else was quicker
  const o = list[k];
  if (c.flying) return w.fail(c, "flying");
  if (!nearMarket(w, c)) return w.fail(c, "farFromMarket");
  if (w.count(c, o.item) < o.n) return w.fail(c, "cantAfford");
  w.take(c, { [o.item]: o.n });
  w.give(c, { coins: orderPay(o.reward, w.data.built) }); // the harbor pays more
  w.add(c, "order");
  list.splice(k, 1, makeOrder(w.data.nextOrder!++, Math.random, list.map((x) => x.item)));
  w.dirty = true;
  w.sendInv(c);
  w.broadcast({ t: "orders", list, done: { who: c.user.id, name: c.user.name, order: o } });
}


/**
 * Casting a line from the shore. A tile fished lately stays quiet (nothing bites, at once). Otherwise something tugs
 * at the line a moment later ("bite"): reeling in right then catches better; waiting is an ordinary catch (stepFishing).
 */
export function fish(w: World, c: Conn, x: number, y: number) {
  const i = y * WORLD_W + x, now = Date.now();
  if (c.bite) landCatch(w, c, false); // a line was still out (e.g. casting one tile after another): that one first
  const rested = now - (w.fished.get(i) ?? 0) >= FISH_REST_MS;
  w.fished.set(i, now);
  if (w.fished.size > 2000) for (const [j, at] of w.fished) if (now - at > FISH_REST_MS) w.fished.delete(j);
  w.add(c, "cast");
  if (!rested) { w.broadcast({ t: "splash", id: c.user.id, x, y, caught: null }); w.sendInv(c); return null; }
  const wait = BITE_MIN_MS + Math.random() * (BITE_MAX_MS - BITE_MIN_MS);
  c.bite = { x, y, at: now + wait };
  w.send(c.ws, { t: "bite", x, y, in: Math.round(wait) });
  return null;
}

/** Reel in: right after the tug it is a good catch; too early it is just an ordinary one. */
export function reel(w: World, c: Conn) {
  if (!c.bite) return;
  const d = Date.now() - c.bite.at;
  landCatch(w, c, d >= -150 && d <= REEL_MS + REEL_SLACK_MS);
}

/** Nobody reeled in: after the moment has passed the line comes in by itself. */
export function stepFishing(w: World, c: Conn) {
  if (c.bite && Date.now() > c.bite.at + REEL_MS + REEL_SLACK_MS) landCatch(w, c, false);
}

/** What was on the line: better luck in the rain, with a fish swarm, the fine rod, and after a well-timed reel. */
function landCatch(w: World, c: Conn, good: boolean) {
  const { x, y } = c.bite!, now = Date.now();
  c.bite = undefined;
  const night = isNight(now), lit = night && hasBuilt(w.data.built, "lighthouse"); // its light draws the fish at night
  const bonus = (isRaining(now) ? 0.2 : 0) + (eventAt(now)?.kind === "fishSwarm" ? FISH_SWARM_BONUS : 0) + (good ? REEL_BONUS : 0)
    + (lit ? LIGHTHOUSE_NIGHT_FISH : 0);
  const big = (good ? REEL_BIG : 0) + (w.count(c, "fineRod") > 0 ? FINE_ROD_BIG : 0);
  const caught = rollCatch(Math.random, bonus, big, night);
  if (good) w.add(c, "reel");
  if (caught) {
    w.give(c, caught);
    if (caught.fish || caught.bigFish || caught.nightFish) w.add(c, "fish");
    if (caught.bigFish) news(w, c, "rareFish", "bigFish");
    if (caught.nightFish) news(w, c, "rareFish", "nightFish");
    lucky(w, c, "fish");
  }
  w.broadcast({ t: "splash", id: c.user.id, x, y, caught, ...(good ? { good } : {}) });
  w.sendInv(c);
}


/** Trading and the workshop only work standing next to a market. */
export function nearMarket(w: World, c: Conn) {
  const px = Math.floor(c.x), py = Math.floor(c.y);
  for (let y = py - 1; y <= py + 1; y++) for (let x = px - 1; x <= px + 1; x++) {
    if (x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && w.data.tiles[y * WORLD_W + x] === TILE.MARKET) return true;
  }
  return false;
}


/** Workshop: makes a tool from materials. */
export function craft(w: World, c: Conn, item: unknown) {
  if (!isItem(item)) return;
  const cost = CRAFTS[item];
  if (!cost || w.count(c, item) > 0) return;
  if (!nearMarket(w, c)) return w.fail(c, "farFromMarket"); // the workshop is at the market
  if (!canAfford(w.inventory(c.user.id), cost)) return w.fail(c, "cantAfford");
  w.take(c, cost);
  w.give(c, { [item]: 1 });
  w.add(c, `craft:${item}`);
  if (isVehicle(item)) { w.add(c, item); newVehicle(w, c, item); news(w, c, "vehicle", item); }
  w.sendInv(c);
}
