// Client logic that needs no browser: sounds, time of day, tile pictures (run with: npm test).
import { test } from "node:test";
import assert from "node:assert/strict";
import { TILE, TILES, WORLD_W, WORLD_H } from "@mpgame/shared";
import { cropSound, invSound, movedSound, rideSound, tileSound } from "../client/src/soundRules";
import { DAY_MS, darkness, dayTime, tintAt } from "../client/src/daytime";
import { FRAME_COUNT, groundFrame, objectFrame, tileHash } from "../client/src/tiles";
import { GOALS as GOAL_REWARDS } from "@mpgame/shared";
import { GOALS, TILE_INFO } from "../client/src/i18n";

test("every kind of tile says what it is for, in both languages", () => {
  for (const l of ["en", "de"] as const) {
    assert.equal(TILE_INFO[l].length, TILES.length, l);
    assert.ok(TILE_INFO[l].every((s) => s.length > 3), l);
  }
});

test("goal texts match the goals the server rewards", () => {
  assert.deepEqual(GOALS.map((g) => g.stat), GOAL_REWARDS.map((g) => g.stat));
});

test("sounds: every change near me has the right one", () => {
  assert.equal(tileSound(TILE.TREE, TILE.GRASS, null, false, false), "chop");
  assert.equal(tileSound(TILE.ORE, TILE.GRASS, null, false, false), "mine");
  assert.equal(tileSound(TILE.GRASS, TILE.SOIL, null, false, false), "till");
  assert.equal(tileSound(TILE.GRASS, TILE.FENCE, "me", false, false), "build");
  assert.equal(tileSound(TILE.FENCE, TILE.GRASS, null, true, true), "crash");
  assert.equal(cropSound(false, true), "sow");
  assert.equal(cropSound(true, false), null, "harvest has its own sound (the backpack)");
  assert.equal(cropSound(true, true, true), "splash", "watering");
  assert.equal(movedSound("bag"), "unload");
  assert.equal(movedSound("gone"), "toss");
  assert.equal(invSound({ coins: 1 }, { coins: 5 }), "coins");
  assert.equal(invSound({ coins: 5, seeds: 0 }, { coins: 3, seeds: 1 }), "buy");
  assert.equal(invSound({}, { fish: 1 }), "harvest");
  assert.equal(invSound({}, { wood: 2 }), "pickup");
  const off = { flying: false, tractor: false, trailer: false };
  assert.equal(rideSound(off, { ...off, flying: true }, false), "takeoff");
  assert.equal(rideSound({ ...off, flying: true }, off, false), "landing");
  assert.equal(rideSound({ ...off, flying: true }, off, true), null, "shot down: the crash says it");
  assert.equal(rideSound(off, { ...off, tractor: true }, false), "getOn");
  assert.equal(rideSound({ ...off, tractor: true }, { ...off, tractor: true, trailer: true }, false), "hitch");
});

test("time of day: bright day, dark night, smooth in between", () => {
  assert.equal(darkness(0.5), 0);
  assert.equal(darkness(0.0), 1);
  assert.ok(darkness(0.84) > 0 && darkness(0.84) < 1, "dusk");
  assert.ok(darkness(0.13) > 0 && darkness(0.13) < 1, "dawn");
  assert.equal(tintAt(0.5), 0xffffff);
  for (let t = 0; t < 1; t += 0.01) assert.ok(Math.abs(darkness(t) - darkness(t + 0.005)) < 0.1, `no jumps at ${t}`);
  assert.ok(Math.abs(dayTime(1000) - dayTime(1000 + DAY_MS)) < 1e-9, "one day later: the same time");
  // most of the time it is light enough to play comfortably
  let light = 0;
  for (let t = 0; t < 1; t += 0.001) if (darkness(t) < 0.5) light++;
  assert.ok(light > 650, `${light / 10}% light`);
});

test("tile pictures: shores, fringes and joined fences", () => {
  const tiles = new Array(WORLD_W * WORLD_H).fill(TILE.WATER);
  const set = (x: number, y: number, t: number) => { tiles[y * WORLD_W + x] = t; };
  for (let y = 10; y < 20; y++) for (let x = 10; x < 20; x++) set(x, y, TILE.GRASS);
  set(12, 12, TILE.FENCE); set(13, 12, TILE.FENCE); set(14, 12, TILE.GATE); set(15, 12, TILE.FENCE);
  const open = groundFrame(tiles, 2, 2), shore = groundFrame(tiles, 9, 15);
  assert.notEqual(open, shore, "water beside land has foam");
  const sea = new Set(Array.from({ length: 40 }, (_, k) => groundFrame(tiles, 40 + k, 40)));
  assert.ok(sea.size <= 3 && !sea.has(shore), "open sea: a few wave patterns, never foam");
  assert.equal(objectFrame(tiles, 11, 11), -1, "nothing stands on grass");
  const lone = objectFrame(tiles, 12, 12), mid = objectFrame(tiles, 13, 12);
  assert.notEqual(lone, mid, "a fence joins its neighbours");
  assert.notEqual(objectFrame(tiles, 14, 12), -1);
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) {
    const g = groundFrame(tiles, x, y), o = objectFrame(tiles, x, y);
    assert.ok(g >= TILES.length && g < FRAME_COUNT && o < FRAME_COUNT);
  }
  const h = tileHash(3, 4);
  assert.equal(h, tileHash(3, 4), "grass variants don't flicker");
  assert.ok(h >= 0 && h < 1);
});

test("the service worker turns a reminder into words in the device's language and opens that world", async () => {
  const { readFileSync } = await import("node:fs");
  const vm = await import("node:vm");
  const on: Record<string, (e: unknown) => void> = {};
  const shown: { title: string; opts: { body: string; data: { url: string } } }[] = [];
  const self = {
    addEventListener: (k: string, f: (e: unknown) => void) => { on[k] = f; },
    registration: { showNotification: (title: string, opts: never) => { shown.push({ title, opts }); return Promise.resolve(); } },
    skipWaiting() {}, clients: { claim() {} },
  };
  vm.runInNewContext(readFileSync(new URL("../client/public/sw.js", import.meta.url), "utf8"), { self, fetch, Response, encodeURIComponent });
  const push = (d: unknown) => on.push({ data: { json: () => d }, waitUntil: () => {} });
  push({ k: "ripe", n: 12, world: "Sonneninsel", code: "ABC234", lang: "de" });
  assert.equal(shown[0].title, "🌾 Erntezeit auf deiner Insel");
  assert.equal(shown[0].opts.body, "Auf „Sonneninsel“ sind 12 Pflanzen reif.");
  assert.equal(shown[0].opts.data.url, "/?play=ABC234");
  push({ k: "daily", n: 3, world: "Isle", code: "X", lang: "en" });
  assert.equal(shown[1].opts.body, "Day 3 in a row – it is ready on „Isle“.");
  push({ k: "animals", n: 2, world: "W", code: "X", lang: "fr" });
  assert.ok(shown[2].title.includes("animals"), "other languages: English");
  on.push({ data: { json: () => { throw new Error("not json"); } }, waitUntil: () => {} });
  assert.equal(shown.length, 4, "something unreadable still shows a friendly reminder");
});
