// The game rules shared by server and client (run with: npm test).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BAG_SIZE, CRAFTS, EMOTES, FISHING, ITEMS, ORDER_COUNT, ORDER_ITEMS, PLANE_CARGO, TILE, TRAILER_SIZE, WORLD_W, WORLD_H,
  actionsAt, canAfford, capacityOf, findPath, fits, loadOf, makeOrder, planRoute, rollCatch, takesRoom, type ItemId,
} from "@mpgame/shared";

/** A tiny pseudo-random sequence, so tests are repeatable. */
const seq = (...v: number[]) => { let k = 0; return () => v[k++ % v.length]; };
const empty = () => new Array(WORLD_W * WORLD_H).fill(TILE.GRASS);

test("every item has an icon; things for sale have prices that make sense", () => {
  for (const [id, it] of Object.entries(ITEMS)) {
    assert.ok(it.icon, id);
    if (it.buy && it.sell) assert.ok(it.sell <= it.buy, `${id}: selling must not earn more than buying costs`);
  }
  for (const [id, cost] of Object.entries(CRAFTS)) {
    for (const k of Object.keys(cost!)) assert.ok(k in ITEMS, `${id} needs unknown ${k}`);
  }
});

test("room: coins and tools take none; trailer and plane add room", () => {
  assert.equal(takesRoom("coins"), false);
  assert.equal(takesRoom("rod"), false);
  assert.equal(takesRoom("fish"), true);
  assert.equal(loadOf({ coins: 500, wood: 3, fish: 2, rod: 1 }), 5);
  assert.equal(capacityOf({}), BAG_SIZE);
  assert.equal(capacityOf({ trailer: true }), BAG_SIZE + TRAILER_SIZE);
  assert.equal(capacityOf({ flying: true }), BAG_SIZE + PLANE_CARGO);
  assert.equal(fits({ wood: 49 }, { wood: 1 }), true);
  assert.equal(fits({ wood: 50 }, { wood: 1 }), false);
  assert.equal(fits({ wood: 50 }, { stone: 2 }, { wood: 2 }), true, "what is paid makes room");
  assert.equal(canAfford({ wood: 2 }, { wood: 3 }), false);
});

test("tiles offer the right actions", () => {
  const ids = (tile: number) => actionsAt(tile, undefined, 0).map((o) => o.id);
  assert.ok(ids(TILE.TREE).includes("chop"));
  assert.ok(ids(TILE.GRASS).includes("till"));
  assert.ok(ids(TILE.SOIL).includes("sow:wheat"));
  const fish = actionsAt(TILE.WATER, undefined, 0).find((o) => o.id === "fish");
  assert.equal(fish?.needs, "rod", "fishing needs a rod");
  assert.deepEqual(fish?.cost, {}, "the rod is kept");
  // a bridge only starts at land (or another bridge)
  assert.ok(!actionsAt(TILE.WATER, undefined, 0, () => TILE.WATER).some((o) => o.id === "build:bridge"));
  assert.ok(actionsAt(TILE.WATER, undefined, 0, (dx) => (dx === 1 ? TILE.SAND : TILE.WATER)).some((o) => o.id === "build:bridge"));
});

test("crops: nothing to do while growing, harvest when ripe", () => {
  const crop = { type: "wheat" as const, at: 0 };
  assert.deepEqual(actionsAt(TILE.SOIL, crop, 1000), []);
  const ripe = actionsAt(TILE.SOIL, crop, 10 * 60_000);
  assert.equal(ripe[0]?.id, "harvest");
  assert.ok((ripe[0].gives.seeds ?? 0) >= 1, "one seed always comes back");
});

test("fishing: chances in order, sometimes nothing", () => {
  assert.equal(rollCatch(seq(0.99)), null, "nothing bites");
  assert.deepEqual(rollCatch(seq(0.0)), FISHING[0].gives, "the rare one first");
  assert.deepEqual(rollCatch(seq(0.5, 0.5, 0.1)), { fish: 1 });
  // over many casts: mostly fish, a few big ones, some misses
  let fish = 0, none = 0, rnd = 1;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 5000; k++) { const c = rollCatch(rand); if (!c) none++; else if (c.fish) fish++; }
  assert.ok(fish > 2000 && none > 1000, `fish ${fish}, none ${none}`);
});

test("orders: known items, rewards beat selling, no two alike", () => {
  for (let k = 0; k < 200; k++) {
    const o = makeOrder(k, Math.random);
    const def = ORDER_ITEMS.find(([it]) => it === o.item)!;
    assert.ok(def, o.item);
    assert.ok(o.n >= def[1] && o.n <= def[2]);
    assert.ok(o.reward > (ITEMS[o.item].sell ?? 0) * o.n, "an order pays more than the market");
  }
  const list = [makeOrder(1, Math.random)];
  while (list.length < ORDER_COUNT) list.push(makeOrder(list.length + 1, Math.random, list.map((o) => o.item)));
  assert.equal(new Set(list.map((o) => o.item)).size, ORDER_COUNT);
  for (const [item] of ORDER_ITEMS) assert.ok(takesRoom(item as ItemId), `${item} can be carried to the market`);
});

test("emotes are short and distinct", () => {
  assert.equal(new Set(EMOTES).size, EMOTES.length);
  for (const e of EMOTES) assert.ok(e.length <= 4);
});

test("walking: around obstacles, straight lines, no corner cutting", () => {
  const tiles = empty();
  for (let y = 0; y < 10; y++) tiles[y * WORLD_W + 5] = TILE.STONE; // a wall at x = 5, open below y = 10
  const path = findPath(tiles, { x: 2, y: 2 }, (x, y) => x === 8 && y === 2)!;
  assert.ok(path, "found a way");
  assert.ok(path.every((p) => tiles[p.y * WORLD_W + p.x] !== TILE.STONE), "never through rock");
  assert.ok(path.some((p) => p.y >= 10), "goes round the end of the wall");
  // to act on a rock, the route ends next to it
  const r = planRoute(tiles, { x: 2, y: 2 }, 5, 2, true)!;
  const end = r[r.length - 1];
  assert.ok(Math.max(Math.abs(end.x - 5), Math.abs(end.y - 2)) <= 1 && !(end.x === 5 && end.y === 2));
  // fully walled in: no way
  const closed = empty();
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) if (x === 0 || y === 0 || x === 4 || y === 4) closed[y * WORLD_W + x] = TILE.WALL;
  assert.equal(findPath(closed, { x: 2, y: 2 }, (x, y) => x === 20 && y === 20), null);
});
