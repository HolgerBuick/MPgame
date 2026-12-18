// Playing together: gifts, the world ticker, and the world project (a lighthouse everyone builds).
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  GIFT_MAX, GIFT_REACH, HOME, ITEMS, capacityOf, fits, MAX_STACK, PROJECT_STAGES, TILE, WORLD_H, WORLD_W, giftable, isItem, isSolid,
  projectMissing, type Inventory, type ItemId, type NewsKind, type Project, type RankRow, WEEK_STATS, badgeTotal, levelOf,
  seasonEnds, weekValue,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { nearMarket } from "./market.js";
import { grant } from "./rewards.js";

/** A line for everybody's world ticker (the doer's own client skips it: they already got a card or toast). */
export function news(w: World, c: Conn, k: NewsKind, v?: string | number) {
  w.broadcast({ t: "news", id: c.user.id, name: c.user.name, k, ...(v !== undefined ? { v } : {}) });
}

/** Hand n of an item to another player standing close by. */
export function gift(w: World, c: Conn, to: unknown, item: unknown, n: unknown) {
  if (typeof to !== "string" || to === c.user.id || !isItem(item) || !giftable(item)) return;
  const count = Math.floor(Number(n));
  if (!(count >= 1 && count <= GIFT_MAX)) return;
  const o = w.conns.get(to);
  if (!o || Math.hypot(o.x - c.x, o.y - c.y) > GIFT_REACH) return w.fail(c, "giftTooFar");
  if (w.count(c, item) < count) return w.fail(c, "cantAfford");
  if (!w.fits(o, { [item]: count })) return w.fail(c, "theirBagFull");
  w.take(c, { [item]: count });
  w.give(o, { [item]: count });
  w.add(c, "gift");
  w.sendInv(c);
  w.sendInv(o);
  w.broadcast({ t: "gift", from: c.user.id, to, fromName: c.user.name, item, n: count });
}

/** The leaderboard: every member of the world with their level, badges and this week's counters. */
export function ranks(w: World, c: Conn) {
  const now = Date.now();
  const list: RankRow[] = w.data.members.map((id) => {
    const st = w.data.stats[id] ?? {};
    return {
      id, name: w.nameOf(id), level: levelOf(st).level, badges: badgeTotal(st), xp: weekValue(st, "xp", now),
      week: Object.fromEntries(WEEK_STATS.map((k) => [k, weekValue(st, k, now)])), online: w.conns.has(id),
    };
  });
  w.send(c.ws, { t: "ranks", list, ends: seasonEnds(now) });
}

/** The world project as the clients see it (null: nobody has brought anything yet). */
export function project(w: World): Project | null {
  return w.data.project ?? null;
}

/**
 * Where the lighthouse goes: a free shore tile (sand or grass with water on two sides) close to the market nearest
 * the start, so everybody passes it. Falls back to any free land tile near the market.
 */
function pickSite(w: World): number {
  const t = w.data.tiles;
  let mx = HOME.x, my = HOME.y, best = Infinity;
  t.forEach((tile, i) => {
    if (tile !== TILE.MARKET) return;
    const d = Math.hypot(i % WORLD_W - HOME.x, Math.floor(i / WORLD_W) - HOME.y);
    if (d < best) { best = d; mx = i % WORLD_W; my = Math.floor(i / WORLD_W); }
  });
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H ? TILE.WATER : t[y * WORLD_W + x]);
  const free = (i: number) => (t[i] === TILE.SAND || t[i] === TILE.GRASS) && !w.data.crops[i] && !w.data.builtBy[i];
  let site = -1, siteD = Infinity, any = -1, anyD = Infinity;
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) {
    const i = y * WORLD_W + x;
    if (!free(i)) continue;
    const d = Math.hypot(x - mx, y - my);
    const wet = [at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y)].filter((n) => n === TILE.WATER).length;
    // on a point of the shore (water on two sides), with land behind it, so it walls nobody in
    const land = [at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y)].filter((n) => !isSolid(n)).length;
    if (wet >= 2 && land >= 1 && d < siteD) { site = i; siteD = d; }
    if (d >= 3 && d < anyD) { any = i; anyD = d; }
  }
  return site >= 0 ? site : any;
}

/** Bring things for the world project at the market; a full stage pays everybody. */
export function contribute(w: World, c: Conn, item: unknown, n: unknown) {
  if (!isItem(item)) return;
  const count = Math.floor(Number(n));
  if (!(count >= 1 && count <= MAX_STACK)) return;
  if (c.flying) return w.fail(c, "flying");
  if (!nearMarket(w, c)) return w.fail(c, "farFromMarket");
  const p = w.data.project ?? { site: -1, stage: 0, have: {}, by: {} };
  const left = projectMissing(p)[item] ?? 0;
  if (!left) return w.send(c.ws, { t: "project", project: project(w) }); // not needed (any more)
  const give = Math.min(left, count, w.count(c, item));
  if (give <= 0) return w.fail(c, "cantAfford");
  if (!w.data.project) {
    const site = pickSite(w);
    if (site < 0) return;
    w.data.project = { ...p, site };
    w.setTile(site, TILE.LIGHTHOUSE); // the building site appears
  }
  const pr = w.data.project;
  w.take(c, { [item]: give });
  pr.have[item] = (pr.have[item] ?? 0) + give;
  pr.by[c.user.id] = (pr.by[c.user.id] ?? 0) + give;
  w.add(c, "project", give);
  w.dirty = true;
  if (!Object.keys(projectMissing(pr)).length) finishStage(w, pr);
  w.sendInv(c);
  w.broadcast({ t: "project", project: pr });
}

/** A stage is full: everybody of the world gets the reward, the helpers a share for what they brought. */
function finishStage(w: World, pr: Project) {
  const stage = PROJECT_STAGES[pr.stage];
  for (const id of w.data.members) {
    const share = (pr.by[id] ?? 0) * stage.perItem;
    const gives: Inventory = { ...stage.reward };
    if (share) gives.coins = (gives.coins ?? 0) + share;
    const o = w.conns.get(id);
    if (o) {
      w.send(o.ws, { t: "reward", why: "project", stage: pr.stage + 1, share, gives: grant(w, o, gives) });
      w.sendInv(o);
    } else { // away: it waits in their backpack (what does not fit comes as coins, like grant)
      const inv = (w.data.inventories[id] ??= {});
      for (const [k, v] of Object.entries(gives) as [ItemId, number][]) {
        const [key, add] = k === "coins" || fits(inv, { [k]: v }, {}, capacityOf({})) ? [k, v] : ["coins" as ItemId, v * (ITEMS[k].sell ?? 5)];
        inv[key] = Math.min(MAX_STACK, (inv[key] ?? 0) + add);
      }
    }
  }
  pr.stage++;
  pr.have = {};
  pr.by = {};
  w.broadcast({ t: "news", id: "", name: "", k: pr.stage >= PROJECT_STAGES.length ? "projectDone" : "project", v: pr.stage });
}
