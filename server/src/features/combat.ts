// Rockets and anti-aircraft guns against planes.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  TILE, WORLD_W, PLANE_HP, ROCKET_RANGE, ROCKET_HIT, FLAK_RANGE, FLAK_EVERY_MS, FLAK_HIT, loadOf, takesRoom,
  type ItemId,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { round } from "../util.js";
import { landSpot } from "./vehicles.js";

// ---- rockets and anti-aircraft guns against planes ----
export function shoot(w: World, c: Conn, at: unknown) {
  const target = typeof at === "string" ? w.conns.get(at) : undefined;
  if (!target || target === c || !target.flying || c.flying) return;
  if (w.count(c, "rocket") < 1) return w.fail(c, "noRocket");
  if (Math.hypot(target.x - c.x, target.y - c.y) > ROCKET_RANGE) return w.fail(c, "tooFar");
  w.take(c, { rocket: 1 });
  w.add(c, "shoot");
  w.sendInv(c);
  fire(w, c.x, c.y, target, ROCKET_HIT, c.user.name, c);
}


/** A rocket from (x, y) at a flying plane: hit or miss, and after PLANE_HP hits the plane crashes. */
export function fire(w: World, x: number, y: number, target: Conn, chance: number, who: string, shooter?: Conn) {
  const hit = Math.random() < chance;
  const tx = round(target.x), ty = round(target.y); // where the rocket meets the plane (before a crash moves the pilot)
  const dmg = (w.data.planeDamage ??= {});
  let down = false;
  if (hit) {
    dmg[target.user.id] = (dmg[target.user.id] ?? 0) + 1;
    down = dmg[target.user.id] >= PLANE_HP;
    if (down) crash(w, target);
    w.tell(target.user.id, { k: down ? "shotDown" : "hit", who, tile: TILE.FLAK, x: Math.floor(target.x), y: Math.floor(target.y), at: Date.now() });
    if (down && shooter) w.add(shooter, "shotDown");
    w.dirty = true;
  }
  w.broadcast({ t: "shot", x: round(x), y: round(y), tx, ty, at: target.user.id, hit, down });
}


/** A shot-down plane: it is gone, the pilot ends up on the nearest land, what doesn't fit any more is lost. */
export function crash(w: World, c: Conn) {
  delete w.data.planeDamage![c.user.id];
  c.flying = false;
  c.landing = undefined;
  c.vx = c.vy = 0;
  c.route = null;
  c.queue = [];
  w.take(c, { plane: 1 });
  const spot = landSpot(w, c.x, c.y);
  c.x = spot.x; c.y = spot.y;
  const inv = w.inventory(c.user.id);
  // the cargo that only fitted in the plane falls out, the biggest piles first
  let over = loadOf(inv) - w.cap(c);
  for (const k of (Object.keys(inv) as ItemId[]).filter(takesRoom).sort((a, b) => (inv[b] ?? 0) - (inv[a] ?? 0))) {
    if (over <= 0) break;
    const m = Math.min(over, inv[k] ?? 0);
    inv[k] = (inv[k] ?? 0) - m;
    over -= m;
  }
  w.sendQueue(c);
  w.send(c.ws, { t: "routeEnd", reason: "cancelled" });
  w.sendInv(c);
}

/** Anti-aircraft guns shoot now and then at the nearest plane of somebody else. */
export function flak(w: World) {
  if (Date.now() - w.lastFlak < FLAK_EVERY_MS) return;
  w.lastFlak = Date.now();
  const planes = [...w.conns.values()].filter((o) => o.flying);
  if (!planes.length) return;
  w.data.tiles.forEach((t, i) => {
    if (t !== TILE.FLAK) return;
    const gx = (i % WORLD_W) + 0.5, gy = Math.floor(i / WORLD_W) + 0.5, owner = w.data.builtBy[i];
    const target = planes
      .filter((o) => o.flying && o.user.id !== owner && Math.hypot(o.x - gx, o.y - gy) <= FLAK_RANGE)
      .sort((a, b) => Math.hypot(a.x - gx, a.y - gy) - Math.hypot(b.x - gx, b.y - gy))[0];
    if (target) fire(w, gx, gy, target, FLAK_HIT, w.nameOf(owner));
  });
}
