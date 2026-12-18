// Moving figures and vehicles: the rules both sides use. The server moves everybody (it decides); the client runs
// the same steps for its own figure while the player steers, so the figure answers the stick at once instead of a
// network round trip later (see "prediction" in client/src/game.ts).
import { PLAYER_SPEED, WORLD_H, WORLD_W } from "./world.ts";
import { PLANE_SPEED, TRACTOR_SPEED } from "./items.ts";
import type { Passable } from "./path.ts";

/** Collision half-size of a figure (and of the vehicle it sits in), in tiles. */
export const HALF = 0.3;

/** What one moves with: on foot, on the tractor, in the plane. */
export interface Ride { flying?: boolean; tractor?: boolean }
export const speedOf = (r: Ride) => (r.flying ? PLANE_SPEED : r.tractor ? TRACTOR_SPEED : PLAYER_SPEED);
/**
 * Getting up to speed and slowing down, in tiles/s²: on foot almost at once, a tractor in a moment (it still stops
 * within half a tile, for neat field rows), a plane rolls and glides – it flies curves instead of sharp corners.
 */
export const accelOf = (r: Ride) => (r.flying ? 14 : r.tractor ? 20 : 40);
export const brakeOf = (r: Ride) => (r.flying ? 16 : r.tractor ? 50 : 60);
/** How long a plane takes to come down and roll out before one gets out (ms). */
export const LAND_MS = 900;

/** Whether a figure standing at (x, y) would overlap a tile it can't enter (or the edge of the world). */
export function blockedAt(passable: Passable, x: number, y: number, half = HALF): boolean {
  for (const [cx, cy] of [[x - half, y - half], [x + half, y - half], [x - half, y + half], [x + half, y + half]]) {
    const tx = Math.floor(cx), ty = Math.floor(cy);
    if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return true;
    if (!passable(ty * WORLD_W + tx)) return true;
  }
  return false;
}

/**
 * Whether a figure can go in a straight line from a to b. Checked every tenth of a tile with a slightly bigger box,
 * so no point between two checks can touch a wall either.
 */
export function clearLine(passable: Passable, ax: number, ay: number, bx: number, by: number): boolean {
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.1));
  for (let k = 0; k <= n; k++) {
    if (blockedAt(passable, ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, HALF + 0.05)) return false;
  }
  return true;
}

export interface Point { x: number; y: number }
/**
 * Straightens a path of tile centres: from where the figure stands it goes straight to the furthest point it can
 * see, so it walks across a meadow in one line instead of along the grid (and never steps back to the middle of its
 * own tile first). Looks at most `ahead` points forward, which keeps it cheap.
 */
export function smoothPath(passable: Passable, from: Point, pts: Point[], ahead = 16): Point[] {
  const out: Point[] = [];
  let cur = from;
  for (let i = 0; i < pts.length;) {
    let j = Math.min(pts.length - 1, i + ahead);
    while (j > i && !clearLine(passable, cur.x, cur.y, pts[j].x, pts[j].y)) j--;
    out.push(pts[j]);
    cur = pts[j];
    i = j + 1;
  }
  return out;
}

/** Something that moves: position and speed (tiles, tiles per second). */
export interface Mover { x: number; y: number; vx: number; vy: number }

/**
 * One step of steering by hand (stick, finger or keys) toward direction (dx, dy) (length at most 1): speed up or slow
 * down smoothly, slide along walls, and a tractor driving straight keeps to the middle of its row. The server and the
 * player's own client run exactly this. Returns whether something was in the way (a tractor may ram it).
 */
export function steer(m: Mover, dx: number, dy: number, ride: Ride, dt: number, passable: Passable): boolean {
  const top = speedOf(ride);
  const wx = dx * top, wy = dy * top;
  const ex = wx - m.vx, ey = wy - m.vy, e = Math.hypot(ex, ey);
  // brake when letting go or turning back, accelerate otherwise
  const rate = (!dx && !dy) || m.vx * wx + m.vy * wy < 0 ? brakeOf(ride) : accelOf(ride);
  if (e > 0) { const k = Math.min(1, (rate * dt) / e); m.vx += ex * k; m.vy += ey * k; }
  if (!m.vx && !m.vy) return false;
  let bumped = false;
  const nx = m.x + m.vx * dt;
  if (!blockedAt(passable, nx, m.y)) m.x = nx; else { m.vx = 0; bumped = true; } // axis by axis: slide along walls
  const ny = m.y + m.vy * dt;
  if (!blockedAt(passable, m.x, ny)) m.y = ny; else { m.vy = 0; bumped = true; }
  // a tractor driving straight along a row is pulled to the middle of it (straight fields)
  if (ride.tractor && !ride.flying) {
    const pull = 2.5 * dt;
    const toward = (v: number) => { const mid = Math.floor(v) + 0.5; return Math.abs(mid - v) <= pull ? mid : v + Math.sign(mid - v) * pull; };
    if (dx && !dy) { const y2 = toward(m.y); if (!blockedAt(passable, m.x, y2)) m.y = y2; }
    if (dy && !dx) { const x2 = toward(m.x); if (!blockedAt(passable, x2, m.y)) m.x = x2; }
  }
  return bumped;
}

/**
 * Speed along a route: speeds up from `now`, and slows down in time to stop at the end (`left` tiles to go).
 * On foot this is nearly instant; a plane glides in.
 */
export function routeSpeed(now: number, left: number, ride: Ride, dt: number): number {
  return Math.max(0.5, Math.min(speedOf(ride), now + accelOf(ride) * dt, Math.sqrt(2 * brakeOf(ride) * left)));
}
