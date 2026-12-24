// The beach: finds wash up on the sand while someone is on the island; a message in a bottle sends its finder on a
// treasure hunt (the spot is kept in their stats as `treasureAt`, a tile index, until they dig the chest up).
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  BEACH_EVERY_MS, BEACH_MAX, TILE, TREASURE_GROUND, TREASURE_MIN_DIST, WORLD_H, WORLD_W, planRoute, rollBeach, rollChest,
  type FailReason,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { grant } from "./rewards.js";
import { news } from "./together.js";

const next = new WeakMap<World, number>();

/** Now and then (and at once when the first player arrives) something washes up on a free beach tile by the water. */
export function washUp(w: World, now = Date.now()) {
  if (!w.conns.size || now < (next.get(w) ?? 0)) return;
  next.set(w, now + BEACH_EVERY_MS);
  const t = w.data.tiles;
  let lying = 0;
  const spots: number[] = [];
  for (let i = 0; i < t.length; i++) {
    if (t[i] === TILE.FLOTSAM) { lying++; continue; }
    if (t[i] !== TILE.SAND || w.data.builtBy[i] || w.data.crops[i]) continue;
    const x = i % WORLD_W, y = Math.floor(i / WORLD_W);
    if (x < 1 || y < 1 || x >= WORLD_W - 1 || y >= WORLD_H - 1) continue;
    const n = [t[i - 1], t[i + 1], t[i - WORLD_W], t[i + WORLD_W]];
    if (n.includes(TILE.WATER) && !n.includes(TILE.BRIDGE)) spots.push(i); // right at the water, never at a bridge
  }
  if (lying >= BEACH_MAX || !spots.length) return;
  for (let k = 0; k < 20; k++) {
    const i = spots[Math.floor(Math.random() * spots.length)];
    if (w.someoneOn(i % WORLD_W, Math.floor(i / WORLD_W))) continue;
    w.setTile(i, TILE.FLOTSAM, null);
    return;
  }
}

/** Picking up a find (the tile is in reach, checked by `act`): what it holds, or a treasure map. */
export function pickUp(w: World, c: Conn, x: number, y: number): FailReason | null {
  const st = w.stats(c.user.id), i = y * WORLD_W + x;
  let found = rollBeach(Math.random(), st.treasureAt !== undefined);
  let spot: number | null = null;
  if (found === "map") spot = treasureSpot(w, c, x, y);
  if (found === "map" && spot === null) found = { shell: 2 }; // nowhere to bury it (a tiny island): shells instead
  if (found !== "map" && !w.fits(c, found)) return "full";
  w.setTile(i, TILE.SAND, null);
  w.add(c, "beach");
  if (found === "map") {
    st.treasureAt = spot!;
    w.send(c.ws, { t: "reward", why: "bottle", gives: {}, x: spot! % WORLD_W, y: Math.floor(spot! / WORLD_W) });
  } else {
    w.give(c, found);
    w.send(c.ws, { t: "reward", why: "beach", gives: found, x, y });
  }
  w.sendInv(c);
  return null;
}

/** A spot for the chest: open ground far enough away that the player can walk to. */
function treasureSpot(w: World, c: Conn, fx: number, fy: number): number | null {
  const t = w.data.tiles;
  const open: number[] = [];
  for (let i = 0; i < t.length; i++) {
    if (!TREASURE_GROUND.includes(t[i]) || w.data.builtBy[i] || w.data.crops[i]) continue;
    if (Math.hypot(i % WORLD_W - fx, Math.floor(i / WORLD_W) - fy) >= TREASURE_MIN_DIST) open.push(i);
  }
  const from = { x: Math.floor(c.x), y: Math.floor(c.y) };
  for (let k = 0; k < 12 && open.length; k++) {
    const i = open[Math.floor(Math.random() * open.length)];
    if (planRoute(t, from, i % WORLD_W, Math.floor(i / WORLD_W), false, (j) => w.passable(c.user.id, j))) return i;
  }
  return null;
}

/** Digging where my map says (in reach, checked by `act`): the chest. Elsewhere there is nothing to dig. */
export function dig(w: World, c: Conn, x: number, y: number): "gone" | null {
  const st = w.stats(c.user.id);
  if (st.treasureAt !== y * WORLD_W + x) return "gone";
  delete st.treasureAt;
  const gives = grant(w, c, rollChest(Math.random()));
  w.add(c, "treasure");
  w.send(c.ws, { t: "reward", why: "treasure", gives, x, y });
  news(w, c, "treasure");
  w.sendInv(c);
  return null;
}
