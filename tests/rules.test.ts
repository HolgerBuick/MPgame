// The game rules shared by server and client (run with: npm test).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANIMALS, ANIMAL_KINDS, animalEveryMs, treesNear, WOODS_TREES, BEACH_FINDS, rollBeach, rollChest, actionsAt, TAP_ACTIONS, DAILY_GIFTS, GOALS, LUCKY_CHANCE, dailyGift, dayNumber, levelReward, rollLucky, BAG_SIZE, BUILDS, CRAFTS, RECIPES, RECIPE_IDS, WEATHER_SLOT_MS, isRaining, levelOf, xpForLevel, xpOf, EMOTES, FISHING, ITEMS, ORDER_COUNT, ORDER_ITEMS, PLANE_CARGO, TILE, TRAILER_SIZE, WORLD_W, WORLD_H,
  actionsAt, canAfford, roomOf, STORE_SIZE, findPath, fits, loadOf, makeOrder, planRoute, rollCatch, takesRoom, type ItemId,
  CROPS, FIRST_CROP_MS, nextStreak, plantedAt, ALBUM, TASKS, TASKS_PER_DAY, pickTasks, wantedItems, sellPrice, eventAt,
  EVENT_SLOT_MS, endlessGoal, XP, PROJECT_BY_ID, PROJECTS, nextProject, orderPay, recipeCost, HARBOR_ORDER_BONUS, MILL_WHEAT_SAVE, stackLimit, MAX_STACK, projectMissing, projectShare, giftable, lookCode, isLook, SHIRT_COUNT,
  HAT_COUNT, DECO_BUILDS, TILES, watered, thirsty, WATER_SAVE, SEASONS, SEASON_CROP, seasonAt, seasonEnds, isNight, DAY_MS,
  flowersNear, hiveStart, HIVE_FLOWER_SAVE, HIVE_FLOWERS, BADGES, BADGE_BY_ID, TIER_REWARD, badgeCount, badgeTier, badgeTotal,
  countWeek, weekValue, offerable, offerPrice, wishOn, WISH_SIZE, stockOn, DECO_IDS, visitMissing,
} from "@mpgame/shared";
import { generateWorld } from "../server/src/worldgen.ts";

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

test("room: coins and tools take none; storehouses, trailer and plane add room wherever they are", () => {
  assert.equal(takesRoom("coins"), false);
  assert.equal(takesRoom("rod"), false);
  assert.equal(takesRoom("fish"), true);
  assert.equal(loadOf({ coins: 500, wood: 3, fish: 2, rod: 1 }), 5);
  assert.equal(roomOf({ stores: 0, trailer: false, plane: false }), BAG_SIZE);
  assert.equal(roomOf({ stores: 2, trailer: false, plane: false }), BAG_SIZE + 2 * STORE_SIZE);
  assert.equal(roomOf({ stores: 1, trailer: true, plane: true }), BAG_SIZE + STORE_SIZE + TRAILER_SIZE + PLANE_CARGO);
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

test("crops: only watering while growing (once), harvest when ripe", () => {
  const crop = { type: "wheat" as const, at: 0 };
  assert.deepEqual(actionsAt(TILE.SOIL, crop, 1000).map((o) => [o.id, o.needs]), [["water", "can"]]);
  const wet = watered(crop);
  assert.ok(wet.wet && wet.at === -Math.round(WATER_SAVE * CROPS.wheat.growMs), "ripe a quarter sooner");
  assert.deepEqual(actionsAt(TILE.SOIL, wet, 1000), [], "watered once is enough");
  assert.equal(actionsAt(TILE.SOIL, wet, CROPS.wheat.growMs * (1 - WATER_SAVE) + 1)[0]?.id, "harvest");
  assert.ok(!thirsty({ type: "tree", at: 0 }, 1000), "saplings need no can");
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

test("at night a rare night fish bites, never by day", () => {
  assert.deepEqual(rollCatch(seq(0.0), 0, 0, true), { nightFish: 1 });
  assert.notDeepEqual(rollCatch(seq(0.0), 0, 0, false), { nightFish: 1 });
  let night = 0, rnd = 1;
  const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 5000; k++) if (rollCatch(rand, 0, 0, true)?.nightFish) night++;
  assert.ok(night > 200 && night < 800, `night fish ${night}`);
  // a quarter or so of every in-game day is night
  let dark = 0;
  for (let k = 0; k < 240; k++) if (isNight((k / 240) * DAY_MS)) dark++;
  assert.ok(dark > 30 && dark < 90, `night slots ${dark}`);
});

test("seasons: one a week, in order, Monday to Sunday; season seeds grow the season's plant", () => {
  const DAY = 86_400_000, monday = Date.UTC(2026, 11, 14, 0, 0); // Monday 14 December 2026, 01:00 in Germany
  assert.equal(seasonAt(monday), "winter");
  assert.equal(seasonAt(monday + 6 * DAY + 22 * 3_600_000), "winter", "still winter on Sunday evening");
  assert.equal(seasonAt(monday + 7 * DAY), "spring", "a new year starts the next Monday");
  assert.equal(seasonEnds(monday), monday + 7 * DAY - 3_600_000, "ends at midnight (German winter time)");
  const seen = new Set<string>();
  for (let w = 0; w < 4; w++) seen.add(seasonAt(monday + w * 7 * DAY));
  assert.equal(seen.size, SEASONS.length);
  for (let w = 0; w < 4; w++) {
    const now = monday + w * 7 * DAY + DAY, s = seasonAt(now);
    const sow = actionsAt(TILE.SOIL, undefined, now).find((o) => o.id === "sow:season");
    assert.equal(sow?.crop, SEASON_CROP[s]);
    assert.deepEqual(sow?.cost, { seasonSeeds: 1 });
    const ripe = actionsAt(TILE.SOIL, { type: SEASON_CROP[s], at: now }, now + CROPS[SEASON_CROP[s]].growMs);
    assert.equal(ripe[0]?.id, "harvest");
    assert.ok((ripe[0].gives[SEASON_CROP[s]] ?? 0) > 0 && ripe[0].gives.seasonSeeds === 1);
  }
});

test("rain makes fish bite more often", () => {
  let dry = 0, wet = 0, a = 1, b = 1;
  const r1 = () => ((a = (a * 16807) % 2147483647) / 2147483647), r2 = () => ((b = (b * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 5000; k++) { if (rollCatch(r1)?.fish) dry++; if (rollCatch(r2, 0.2)?.fish) wet++; }
  assert.ok(wet > dry * 1.2, `dry ${dry}, wet ${wet}`);
});

test("animals: pay for themselves, eat what the island grows", () => {
  for (const k of ANIMAL_KINDS) {
    const d = ANIMALS[k];
    assert.ok(d.sell < d.buy, `${k} sells for less than it costs`);
    assert.ok(ITEMS[d.product].kind === "produce", `${k} gives produce`);
    const feedValue = Object.entries(d.feed).reduce((s, [i, n]) => s + (ITEMS[i as ItemId].sell ?? 0) * n!, 0);
    assert.ok(ITEMS[d.product].sell! > feedValue, `${k}: the product is worth more than its feed`);
    assert.ok(d.buy / (ITEMS[d.product].sell! - feedValue) < 25, `${k} pays for itself within 25 rounds`);
  }
});

test("pig: carrots in, truffles out – twice as fast near the woods", () => {
  assert.deepEqual(Object.keys(ANIMALS.pig.feed), ["carrot"]);
  assert.equal(ANIMALS.pig.product, "truffle");
  // trees in a 5×5 square around (10, 10); one just outside does not count
  const trees = new Set(["9,9", "11,10", "12,12", "13,10"]);
  const at = (x: number, y: number) => (trees.has(`${x},${y}`) ? TILE.TREE : TILE.GRASS);
  assert.equal(treesNear(at, 10, 10), 3);
  assert.ok(3 >= WOODS_TREES);
  assert.equal(animalEveryMs("pig", 3), ANIMALS.pig.everyMs / 2);
  assert.equal(animalEveryMs("pig", WOODS_TREES - 1), ANIMALS.pig.everyMs);
  assert.equal(animalEveryMs("cow", 10), ANIMALS.cow.everyMs, "only pigs like the woods");
});

test("beach: finds are mostly small, a map now and then, never two at once; the chest is worth the walk", () => {
  const n = 1000, rolls = Array.from({ length: n }, (_, k) => rollBeach((k + 0.5) / n, false));
  const maps = rolls.filter((r) => r === "map").length / n;
  assert.ok(maps > 0.1 && maps < 0.3, `a map in ${maps * 100} % of finds`);
  assert.ok(Array.from({ length: n }, (_, k) => rollBeach((k + 0.5) / n, true)).every((r) => r !== "map"), "no second map");
  for (const f of BEACH_FINDS) if (f.gives !== "map") for (const k of Object.keys(f.gives)) assert.ok(ITEMS[k as ItemId], k);
  for (let k = 0; k < 10; k++) {
    const c = rollChest(k / 10);
    assert.ok(c.coins! >= 120 && c.gold! >= 1 && (Object.keys(c).length >= 3 || c.gold! >= 2), `a chest: ${JSON.stringify(c)}`);
  }
  // flotsam: one tap picks it up, and the beach is sand again
  const opts = actionsAt(TILE.FLOTSAM, undefined, 0);
  assert.equal(opts[0].id, "beach");
  assert.equal(opts[0].tile, TILE.SAND);
  assert.ok(TAP_ACTIONS.has("beach") && TAP_ACTIONS.has("dig"));
});

test("kitchen: cooking is worth more than selling the ingredients", () => {
  assert.ok(BUILDS.kitchen, "a kitchen can be built");
  for (const r of RECIPE_IDS) {
    const raw = Object.entries(RECIPES[r].cost).reduce((s, [i, n]) => s + (ITEMS[i as ItemId].sell ?? 0) * n!, 0);
    assert.equal(ITEMS[r].kind, "food");
    assert.ok(ITEMS[r].sell! > raw, `${r}: ${ITEMS[r].sell} > ${raw}`);
  }
});

test("weather: the same for everyone, rains now and then", () => {
  let rain = 0;
  const n = 2000;
  for (let k = 0; k < n; k++) {
    const t = (5_000_000 + k) * WEATHER_SLOT_MS;
    assert.equal(isRaining(t), isRaining(t + WEATHER_SLOT_MS - 1), "steady within a slot");
    if (isRaining(t)) rain++;
  }
  assert.ok(rain > n * 0.15 && rain < n * 0.35, `${rain / n * 100}% rainy`);
});

test("levels: more doing, higher level, each step a bit longer", () => {
  assert.equal(levelOf({}).level, 1);
  assert.equal(xpOf({ chop: 5, store: 1000 }), 10, "storing gives no experience");
  let last = 0;
  for (let n = 2; n < 30; n++) { const step = xpForLevel(n) - xpForLevel(n - 1); assert.ok(step > last); last = step; }
  let lv = 1;
  for (let k = 0; k < 500; k += 7) { const l = levelOf({ harvest: k, fish: k }); assert.ok(l.level >= lv && l.xp >= l.from && l.xp < l.to); lv = l.level; }
  assert.ok(lv >= 10);
});

test("rewards: goals, levels and daily gifts give known things, more later on", () => {
  assert.equal(new Set(GOALS.map((g) => g.stat)).size, GOALS.length, "each goal once");
  for (const g of GOALS) for (const k of Object.keys(g.reward)) assert.ok(k in ITEMS, `${g.stat}: ${k}`);
  assert.ok(GOALS.at(-1)!.reward.coins! > GOALS[0].reward.coins!, "later goals pay more");
  for (let l = 2; l < 30; l++) assert.ok(levelReward(l + 1).coins! > levelReward(l).coins!);
  assert.ok(levelReward(5).gold && !levelReward(4).gold, "every 5th level brings gold");
  assert.deepEqual(dailyGift(1), DAILY_GIFTS[0]);
  assert.deepEqual(dailyGift(8), DAILY_GIFTS[0], "after a week it starts again");
  assert.ok(dailyGift(7).gold, "day 7 is special");
  for (let d = 2; d <= 7; d++) assert.ok(dailyGift(d).coins! > dailyGift(d - 1).coins!);
  assert.equal(dayNumber(Date.UTC(2026, 0, 1, 22, 59)), dayNumber(Date.UTC(2026, 0, 1, 0, 0)), "still the same day in Germany");
  assert.equal(dayNumber(Date.UTC(2026, 0, 1, 23, 1)), dayNumber(Date.UTC(2026, 0, 1, 0, 0)) + 1, "midnight in Germany: next day");
});

test("lucky finds: rare, and always something real", () => {
  let found = 0, s = 7;
  const rand = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 20000; k++) { const f = rollLucky(rand); if (f) { found++; for (const i of Object.keys(f)) assert.ok(i in ITEMS); } }
  assert.ok(Math.abs(found / 20000 - LUCKY_CHANCE) < 0.01, `${found / 200}%`);
  assert.equal(rollLucky(() => 0.99), null);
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

test("daily streak: grows day by day, a missed day costs one step, never below 1", () => {
  assert.equal(nextStreak(undefined, undefined, 100), 1);
  assert.equal(nextStreak(99, 3, 100), 4); // yesterday: one more
  assert.equal(nextStreak(98, 5, 100), 5); // one day missed: the same day again
  assert.equal(nextStreak(97, 5, 100), 4); // two missed: one step back
  assert.equal(nextStreak(80, 5, 100), 1);
});

test("the first crop of a new player is ripe quickly, later ones take their time", () => {
  const now = 1_000_000_000;
  assert.equal(now - plantedAt("wheat", now, false), CROPS.wheat.growMs - FIRST_CROP_MS);
  assert.equal(plantedAt("wheat", now, true), now);
  assert.equal(plantedAt("tree", now, false), now); // saplings are not a harvest
});

test("daily tasks: three different ones, the same all day, only what the level allows", () => {
  for (let day = 20000; day < 20060; day++) {
    for (const level of [1, 3, 8]) {
      const a = pickTasks(day, level);
      assert.equal(a.length, TASKS_PER_DAY);
      assert.equal(new Set(a.map((i) => TASKS[i].stat)).size, TASKS_PER_DAY);
      assert.ok(a.every((i) => TASKS[i].level <= level));
      assert.deepEqual(pickTasks(day, level), a);
    }
  }
  // every task follows a counter that earns experience (so it is really counted somewhere)
  for (const t of TASKS) assert.ok(XP[t.stat] !== undefined || t.stat.startsWith("sow:") || t.stat === "sell", t.stat);
});

test("the market wants two goods a day, and pays half as much again for them", () => {
  const now = Date.UTC(2026, 11, 17, 12);
  const w = wantedItems(now);
  assert.equal(w.length, 2);
  assert.notEqual(w[0], w[1]);
  for (const k of w) assert.equal(sellPrice(k, now), Math.ceil(ITEMS[k].sell! * 1.5));
  assert.equal(sellPrice("rocket", now), 0); // not bought by the market
});

test("events: about one hour in three, each lasting to the end of its hour", () => {
  let n = 0;
  const start = Date.UTC(2026, 0, 1);
  for (let h = 0; h < 2000; h++) {
    const at = start + h * EVENT_SLOT_MS + 1000, e = eventAt(at);
    if (e) { n++; assert.equal(e.until, start + (h + 1) * EVENT_SLOT_MS); }
  }
  assert.ok(n > 500 && n < 830, String(n));
});

test("album pages hold distinct items; endless goals grow", () => {
  const all = ALBUM.flatMap((p) => p.items);
  assert.equal(new Set(all).size, all.length);
  const a = endlessGoal(0), b = endlessGoal(8);
  assert.equal(a.stat, b.stat);
  assert.equal(b.n, a.n * 2);
  assert.ok((b.reward.coins ?? 0) > (a.reward.coins ?? 0) && (b.reward.gold ?? 0) >= 1);
});

test("world projects: what is missing, how far it is, done after the last stage, then the next one", () => {
  const p = { id: "lighthouse" as const, stage: 0, have: { wood: 30 } as Record<string, number> };
  const stages = PROJECT_BY_ID.lighthouse.stages, need = stages[0].need;
  assert.equal(projectMissing(p).wood, need.wood! - 30);
  assert.ok(projectShare(p) > 0 && projectShare(p) < 1);
  assert.deepEqual(projectMissing({ id: "lighthouse", stage: stages.length, have: {} }), {});
  assert.equal(projectShare({ id: "lighthouse", stage: stages.length, have: {} }), 1);
  assert.equal(projectShare(null), 0);
  // one after another; what the finished ones do
  assert.equal(nextProject([])?.id, "lighthouse");
  assert.equal(nextProject([{ id: "lighthouse", site: 1 }])?.id, "windmill");
  assert.equal(nextProject(PROJECTS.map((x, k) => ({ id: x.id, site: k }))), null);
  assert.equal(orderPay(40, []), 40);
  assert.equal(orderPay(40, [{ id: "harbor", site: 1 }]), 40 * (1 + HARBOR_ORDER_BONUS));
  assert.deepEqual(recipeCost("bread", RECIPES.bread.cost, undefined), RECIPES.bread.cost);
  assert.equal(recipeCost("bread", RECIPES.bread.cost, [{ id: "windmill", site: 1 }]).wheat, RECIPES.bread.cost.wheat! - MILL_WHEAT_SAVE);
  assert.deepEqual(recipeCost("cheese", RECIPES.cheese.cost, [{ id: "windmill", site: 1 }]), RECIPES.cheese.cost);
  assert.equal(stackLimit("wood"), MAX_STACK);
  assert.ok(stackLimit("coins") > 100 * MAX_STACK);
  assert.ok(giftable("wood") && giftable("coins") && !giftable("tractor") && !giftable("plane"));
});

test("houses grow in stages, and taking one down goes a stage back", () => {
  const hut = actionsAt(TILE.HOUSE1, undefined, 0);
  assert.ok(hut.some((o) => o.id === "build:house2" && o.tile === TILE.HOUSE2));
  const removeCottage = actionsAt(TILE.HOUSE2, undefined, 0).find((o) => o.id === "remove");
  assert.equal(removeCottage?.tile, TILE.HOUSE1);
  assert.deepEqual(removeCottage?.gives, BUILDS.house2.cost);
  assert.ok(!actionsAt(TILE.GRASS, undefined, 0).some((o) => o.id === "build:house2")); // no cottage without a hut
  for (const id of DECO_BUILDS) assert.ok(actionsAt(TILE.GRASS, undefined, 0).some((o) => o.id === id), id);
  assert.equal(TILES[TILE.FLOWERS].solid, false); // one can walk through flower beds
});

test("beehives: honey starts again after collecting, flowers make it sooner, no watering", () => {
  const honey = { type: "honey" as const, at: 0 };
  assert.deepEqual(actionsAt(TILE.HIVE, honey, 1000).map((o) => o.id), ["remove"], "busy bees: it can only be taken down");
  const remove = actionsAt(TILE.HIVE, honey, 1000)[0];
  assert.ok(remove.crop === null && remove.tile === TILE.GRASS && remove.gives.wood === BUILDS.hive.cost.wood, "the bees go with it");
  const ripe = actionsAt(TILE.HIVE, honey, CROPS.honey.growMs);
  assert.equal(ripe[0].id, "harvest");
  assert.equal(ripe[0].crop, "honey", "collecting leaves the bees at work");
  assert.ok((ripe[0].gives.honey ?? 0) > 0);
  assert.ok(!thirsty(honey, 1000), "bees need no watering can");
  assert.ok(actionsAt(TILE.GRASS, undefined, 0).some((o) => o.id === "build:hive" && o.tile === TILE.HIVE));
  // flowers: beds and sunflowers within two tiles count, at most four
  const tiles = new Map([[`1,0`, TILE.FLOWERS], [`-2,2`, TILE.FLOWERS], [`3,0`, TILE.FLOWERS]]);
  const n = flowersNear((x, y) => tiles.get(`${x},${y}`) ?? TILE.GRASS, (x, y) => (x === 0 && y === 1 ? { type: "sunflower", at: 0 } : undefined), 0, 0);
  assert.equal(n, 3, "two beds and a sunflower in reach, one bed too far");
  assert.equal(flowersNear(() => TILE.FLOWERS, () => undefined, 0, 0), HIVE_FLOWERS);
  assert.equal(hiveStart(1_000_000, 2), 1_000_000 - Math.round(2 * HIVE_FLOWER_SAVE * CROPS.honey.growMs));
  assert.equal(hiveStart(1_000_000, 9), hiveStart(1_000_000, HIVE_FLOWERS));
  assert.ok(ITEMS.honeyCake.sell! > 2 * ITEMS.honey.sell! + ITEMS.egg.sell! + 2 * ITEMS.wheat.sell!, "honey cake pays for its honey");
});

test("look codes cover every shirt and hat, and nothing else", () => {
  assert.ok(isLook(0) && isLook(lookCode(SHIRT_COUNT - 1, HAT_COUNT - 1)));
  assert.ok(!isLook(lookCode(SHIRT_COUNT - 1, HAT_COUNT - 1) + 1) && !isLook(-1) && !isLook(1.5));
});

test("on every new island the start can walk to the water", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const tiles = generateWorld(seed * 7919);
    const start = 48 * WORLD_W + 32, seen = new Set([start]), todo = [start];
    let shore = false;
    while (todo.length && !shore) {
      const i = todo.pop()!;
      for (const j of [i - 1, i + 1, i - WORLD_W, i + WORLD_W]) {
        if (tiles[j] === TILE.WATER) { shore = true; break; }
        if (!seen.has(j) && !TILES[tiles[j]].solid) { seen.add(j); todo.push(j); }
      }
    }
    assert.ok(shore, `seed ${seed * 7919}`);
  }
});

test("badges: steps by counters, prefixes count together, all paid steps add up", () => {
  const miner = BADGE_BY_ID.miner, builder = BADGE_BY_ID.builder;
  const st: Record<string, number> = { mine: 20, mineOre: 8, mineGold: 2, "build:fence": 15, "build:gate": 5, "badge:farmer": 2, "badge:angler": 1 };
  assert.equal(badgeCount(st, miner), 30);
  assert.equal(badgeTier(st, miner), 1, "30 rocks: bronze");
  assert.equal(badgeCount(st, builder), 20, "every build: key counts");
  assert.equal(badgeTier({}, miner), 0);
  assert.equal(badgeTier({ fish: 10_000 }, BADGE_BY_ID.angler), 3, "never more than gold");
  assert.equal(badgeTotal(st), 3);
  assert.equal(new Set(BADGES.map((b) => b.id)).size, BADGES.length);
  for (const b of BADGES) assert.ok(b.tiers[0] < b.tiers[1] && b.tiers[1] < b.tiers[2], `${b.id}: growing steps`);
  assert.equal(TIER_REWARD.length, 3);
});

test("weekly counters: experience and categories, a new week starts from zero, old weeks read as zero", () => {
  const monday = Date.UTC(2026, 11, 14, 12), nextMonday = monday + 7 * 86_400_000;
  const st: Record<string, number> = {};
  countWeek(st, "harvest", 2, monday);
  countWeek(st, "chop", 1, monday);
  countWeek(st, "sow:wheat", 3, monday);
  assert.equal(st["wk:xp"], 2 * XP.harvest + XP.chop + 3 * XP["sow:"]);
  assert.equal(st["wk:harvest"], 2);
  assert.equal(st["wk:chop"], undefined, "only the leaderboard's categories are kept");
  assert.equal(weekValue(st, "harvest", monday + 3 * 86_400_000), 2, "the same week");
  assert.equal(weekValue(st, "harvest", nextMonday), 0, "next week it reads as zero");
  assert.equal(xpOf(st), 0, "the weekly keys add no experience themselves");
  countWeek(st, "fish", 1, nextMonday);
  assert.equal(st["wk:harvest"], undefined, "a new week clears the old counters");
  assert.equal(st["wk:xp"], XP.fish);
});

test("the visiting boat: a wish that fits the level, two different wares, rare decoration needs no room", () => {
  for (let day = 20000; day < 20200; day++) {
    assert.deepEqual(wishOn(day, 1), { wood: 20, stone: 20, wheat: 12 });
    assert.equal(Object.keys(wishOn(day, 9)).length, WISH_SIZE);
    assert.deepEqual(wishOn(day, 5), wishOn(day, 5));
    assert.equal(wishOn(day, 3).honey, undefined);
    const [a, b] = stockOn(day);
    assert.notEqual(a, b);
  }
  for (const k of DECO_IDS) {
    assert.equal(takesRoom(k), false);
    assert.ok(TILES[BUILDS[k].tile].solid);
  }
  assert.deepEqual(visitMissing({ need: { wood: 5, egg: 2 }, have: { wood: 5, egg: 1 } }), { egg: 1 });
});

test("the island board: only goods, a price between selling and buying, no new coins", () => {
  assert.ok(offerable("wood") && offerable("egg") && !offerable("coins") && !offerable("rod") && !offerable("gnome") && !offerable("seeds"));
  assert.equal(offerPrice("wheat", 10), Math.ceil(ITEMS.wheat.sell! * 1.5 * 10));
});
