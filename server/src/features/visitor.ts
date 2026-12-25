// The visiting boat (rules in shared/visitor.ts): today's wish of the island, and the rare decorations for sale.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  DECO_PRICES, dayNumber, isDeco, isItem, keepsakeOn, levelOf, stockOn, visitMissing, wishOn, wishPay, MAX_STACK,
  type VisitView,
} from "@mpgame/shared";
import type { Visit } from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { grant } from "./rewards.js";
import { nearMarket } from "./market.js";
import { news } from "./together.js";

/** Today's visit (a new day brings a new wish, sized for the island's most experienced player). */
export function visit(w: World): Visit {
  const day = dayNumber(Date.now());
  if (w.data.visit?.day !== day) {
    const level = Math.max(1, ...w.data.members.map((id) => levelOf(w.data.stats[id] ?? {}).level));
    w.data.visit = { day, level, have: {}, helpers: [] };
    w.dirty = true;
  }
  return w.data.visit;
}

function view(w: World): VisitView {
  const v = visit(w);
  return { day: v.day, need: wishOn(v.day, v.level), have: v.have, stock: stockOn(v.day), keepsake: keepsakeOn(v.day), helpers: v.helpers.map((id) => w.nameOf(id)) };
}

const told = new WeakMap<World, number>();
export function sendVisit(w: World, c?: Conn) {
  const m = { t: "visit" as const, visit: view(w) };
  if (c) w.send(c.ws, m); else { told.set(w, m.visit.day); w.broadcast(m); }
}
/** A new day has begun while people play: the boat tells them. */
export function visitDay(w: World) {
  const day = dayNumber(Date.now());
  if (w.data.visit?.day !== day || (told.get(w) ?? day) !== day) sendVisit(w);
  else told.set(w, day);
}

/** Hand over wished things at the market: paid at once; a whole wish brings every helper a decoration. */
export function bringWish(w: World, c: Conn, item: unknown, n: unknown) {
  if (!isItem(item)) return;
  const count = Math.floor(Number(n));
  if (!(count >= 1 && count <= MAX_STACK)) return;
  if (c.flying) return w.fail(c, "flying");
  if (!nearMarket(w, c)) return w.fail(c, "farFromMarket");
  const v = visit(w), need = wishOn(v.day, v.level);
  const left = visitMissing({ need, have: v.have })[item] ?? 0;
  if (!left) return sendVisit(w, c); // not wished (any more): show how it stands now
  const give = Math.min(left, count, w.count(c, item));
  if (give <= 0) return w.fail(c, "cantAfford");
  w.take(c, { [item]: give });
  w.give(c, { coins: wishPay(item, give) });
  w.add(c, "visit", give);
  v.have[item] = (v.have[item] ?? 0) + give;
  if (!v.helpers.includes(c.user.id)) v.helpers.push(c.user.id);
  w.dirty = true;
  if (!Object.keys(visitMissing({ need, have: v.have })).length) thank(w, v);
  w.sendInv(c);
  sendVisit(w);
}

/** The wish is whole: everybody who helped gets today's keepsake (in their things, also when away). */
function thank(w: World, v: Visit) {
  const gift = { [keepsakeOn(v.day)]: 1 };
  for (const id of v.helpers) {
    const o = w.conns.get(id);
    if (o) {
      w.send(o.ws, { t: "reward", why: "visit", gives: grant(w, o, gift) });
      w.sendInv(o);
    } else if (w.data.inventories[id]) {
      const inv = w.data.inventories[id], k = keepsakeOn(v.day);
      inv[k] = (inv[k] ?? 0) + 1;
    }
  }
  w.broadcast({ t: "news", id: "", name: "", k: "visit" });
}

/** Buy one of today's decorations. */
export function buyDeco(w: World, c: Conn, item: unknown) {
  if (!isDeco(item)) return;
  if (c.flying) return w.fail(c, "flying");
  if (!nearMarket(w, c)) return w.fail(c, "farFromMarket");
  if (!stockOn(visit(w).day).includes(item)) return sendVisit(w, c); // yesterday's ware
  const price = DECO_PRICES[item];
  if (w.count(c, "coins") < price) return w.fail(c, "cantAfford");
  w.take(c, { coins: price });
  w.give(c, { [item]: 1 });
  w.add(c, `buy:${item}`);
  news(w, c, "deco", item);
  w.sendInv(c);
}
