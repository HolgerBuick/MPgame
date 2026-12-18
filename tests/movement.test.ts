// Moving: straight paths, steering with speeding up and braking, gliding in at the end of a route.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PLAYER_SPEED, TILE, WORLD_H, WORLD_W, clearLine, findPath, isSolid, routeSpeed, smoothPath, speedOf, steer,
  type Mover,
} from "../shared/src/index.ts";

/** An empty meadow with a wall from (20,10) to (20,30). */
function meadow() {
  const tiles = new Array(WORLD_W * WORLD_H).fill(TILE.GRASS);
  for (let y = 10; y <= 30; y++) tiles[y * WORLD_W + 20] = TILE.WALL;
  return tiles;
}
const passOf = (tiles: number[]) => (i: number) => !isSolid(tiles[i]);

test("across an open meadow the figure walks one straight line, not along the grid", () => {
  const tiles = meadow(), pass = passOf(tiles);
  const path = findPath(tiles, { x: 5, y: 5 }, (x, y) => x === 15 && y === 9, pass)!;
  const pts = smoothPath(pass, { x: 5.5, y: 5.5 }, path.map((t) => ({ x: t.x + 0.5, y: t.y + 0.5 })));
  assert.deepEqual(pts, [{ x: 15.5, y: 9.5 }]);
});

test("a straightened path never cuts through a wall", () => {
  const tiles = meadow(), pass = passOf(tiles);
  const path = findPath(tiles, { x: 15, y: 20 }, (x, y) => x === 25 && y === 21, pass)!;
  const pts = smoothPath(pass, { x: 15.5, y: 20.5 }, path.map((t) => ({ x: t.x + 0.5, y: t.y + 0.5 })));
  assert.ok(pts.length >= 2 && pts.length < path.length, `${pts.length} points instead of ${path.length}`);
  let from = { x: 15.5, y: 20.5 };
  for (const p of pts) { assert.ok(clearLine(pass, from.x, from.y, p.x, p.y)); from = p; }
  assert.ok(!clearLine(pass, 15.5, 20.5, 25.5, 21.5), "the direct line would go through the wall");
});

test("steering: on foot up to speed almost at once, stops at once, slides along a wall", () => {
  const pass = passOf(meadow());
  const m: Mover = { x: 10.5, y: 20.5, vx: 0, vy: 0 };
  steer(m, 1, 0, {}, 0.05, pass);
  steer(m, 1, 0, {}, 0.05, pass);
  assert.equal(Math.hypot(m.vx, m.vy), PLAYER_SPEED);
  for (let k = 0; k < 60; k++) steer(m, 1, 0, {}, 0.05, pass); // into the wall at x = 20
  assert.ok(m.x < 20 - 0.3 + 1e-9 && m.x > 19, `stopped at the wall: ${m.x}`);
  const y0 = m.y;
  for (let k = 0; k < 10; k++) steer(m, Math.SQRT1_2, Math.SQRT1_2, {}, 0.05, pass); // diagonally: slides down
  assert.ok(m.y > y0 + 1, "slid along the wall");
  steer(m, 0, 0, {}, 0.05, pass);
  steer(m, 0, 0, {}, 0.05, pass);
  assert.equal(Math.hypot(m.vx, m.vy), 0);
});

test("a tractor rolls up to speed and stops within half a tile; a plane glides", () => {
  const pass = passOf(meadow());
  const t: Mover = { x: 5.5, y: 40.5, vx: 0, vy: 0 };
  steer(t, 1, 0, { tractor: true }, 0.05, pass);
  assert.ok(t.vx > 0 && t.vx < speedOf({ tractor: true }), "not at full speed at once");
  for (let k = 0; k < 20; k++) steer(t, 1, 0, { tractor: true }, 0.05, pass);
  assert.equal(t.vx, speedOf({ tractor: true }));
  const x0 = t.x;
  for (let k = 0; k < 20; k++) steer(t, 0, 0, { tractor: true }, 0.05, pass);
  assert.ok(t.vx === 0 && t.x - x0 < 0.6, `rolled ${t.x - x0} tiles`);
  // a tractor driving along a row is pulled to its middle
  const r: Mover = { x: 5.5, y: 42.8, vx: 0, vy: 0 };
  for (let k = 0; k < 10; k++) steer(r, 1, 0, { tractor: true }, 0.05, pass);
  assert.equal(r.y, 42.5);
  // the plane: a sharp turn becomes a curve
  const p: Mover = { x: 30.5, y: 50.5, vx: speedOf({ flying: true }), vy: 0 };
  steer(p, 0, 1, { flying: true }, 0.05, () => true);
  assert.ok(p.vx > 0 && p.vy > 0 && p.vy < speedOf({ flying: true }), "still flying on while turning");
});

test("along a route: speeds up, and a plane slows down before the end", () => {
  const plane = { flying: true };
  assert.ok(routeSpeed(0, 50, plane, 0.05) < 2, "starts slowly");
  assert.equal(routeSpeed(speedOf(plane), 50, plane, 0.05), speedOf(plane));
  assert.ok(routeSpeed(speedOf(plane), 1, plane, 0.05) < speedOf(plane) / 2, "glides in");
  assert.equal(routeSpeed(PLAYER_SPEED, 0.3, {}, 0.05), PLAYER_SPEED, "on foot it walks right up to the spot");
});
