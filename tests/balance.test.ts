// The economy in numbers: invariants that keep the game fair and rewarding when prices or recipes change, and a
// simulated first hour of play (run with: npm test; the simulation prints what it found).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CRAFTS, CROPS, FIELD_CROPS, ITEMS, SEASON_CROPS, ORDER_ITEMS, PROJECTS, RECIPES, isItem, RECIPE_IDS, levelOf, levelReward, makeOrder,
  type Inventory, type ItemId,
} from "@mpgame/shared";

/** What a pile of things would bring at the market (at the normal price). */
const worth = (items: Inventory) => (Object.entries(items) as [ItemId, number][])
  .reduce((s, [k, n]) => s + (k === "coins" ? n : (ITEMS[k].sell ?? ITEMS[k].buy ?? 0) * n), 0);
const HOUR = 3_600_000;

test("every crop pays, and slower crops pay a little more per hour (they need less tending)", () => {
  let last = 0;
  for (const c of FIELD_CROPS) {
    const def = CROPS[c], seed = def.seed;
    const perHarvest = worth(def.yields ?? {}) - worth({ [seed]: 1 }); // a seed is sown each time
    const perHour = (perHarvest * HOUR) / def.growMs;
    console.log(`  ${c}: ${perHarvest} coins a harvest, ${Math.round(perHour)} an hour per field`);
    assert.ok(perHarvest > 0, `${c} must pay`);
    assert.ok(perHour >= last, `${c} should pay at least as much per hour as a faster crop`);
    assert.ok(perHour < 3 * 120, `${c} pays far too much`);
    last = perHour;
  }
});

test("the season's plant is a small treat: a little better than carrots, not better than pumpkins", () => {
  const perHour = (c: keyof typeof CROPS) => {
    const def = CROPS[c];
    return ((worth(def.yields ?? {}) - worth({ [def.seed]: 1 })) * HOUR) / def.growMs;
  };
  for (const c of SEASON_CROPS) {
    assert.ok(perHour(c) >= perHour("carrot"), `${c}: ${perHour(c)}`);
    assert.ok(perHour(c) <= perHour("pumpkin"), `${c}: ${perHour(c)}`);
  }
});

test("cooking always adds value", () => {
  for (const id of RECIPE_IDS) {
    const r = RECIPES[id];
    assert.ok(worth(r.gives) >= 1.2 * worth(r.cost), `${id}: ${worth(r.gives)} for ${worth(r.cost)}`);
  }
});

test("orders pay at least twice what selling brings", () => {
  let seed = 1;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 200; k++) {
    const o = makeOrder(k, rand);
    assert.ok(o.reward >= 2 * worth({ [o.item]: o.n }), JSON.stringify(o));
  }
  assert.ok(ORDER_ITEMS.every(([it]) => ITEMS[it].sell), "everything ordered can also be sold");
});

test("building in the workshop is cheaper than buying", () => {
  for (const [item, cost] of Object.entries(CRAFTS) as [ItemId, Inventory][]) {
    const buy = ITEMS[item].buy;
    if (buy) assert.ok(worth(cost) < buy, `${item}: materials ${worth(cost)}, buy ${buy}`);
  }
});

test("a world project never costs a lone builder: each stage pays back what they bring", () => {
  for (const p of PROJECTS) for (const [k, s] of p.stages.entries()) {
    const pieces = Object.values(s.need).reduce((a, n) => a + n, 0);
    const back = worth(s.reward) + s.perItem * pieces;
    assert.ok(back >= worth(s.need), `${p.id} stage ${k + 1}: brings ${worth(s.need)}, gets ${back}`);
    for (const item of Object.keys(s.need)) assert.ok(isItem(item), `${p.id}: ${item}`);
  }
});

test("a simulated first hour: a few levels and enough coins for a tractor, but not for a plane", () => {
  // a steady player: chops and mines a little, keeps 8 wheat fields going, sells the harvest
  const stats: Record<string, number> = {};
  const add = (k: string, n = 1) => { stats[k] = (stats[k] ?? 0) + n; };
  let coins = 0;
  add("chop", 12); add("mine", 10); add("till", 8);
  const fields = 8, rounds = Math.floor(HOUR / CROPS.wheat.growMs);
  for (let r = 0; r < rounds; r++) {
    add("sow:wheat", fields); add("harvest", fields);
    coins += fields * worth({ wheat: CROPS.wheat.yields!.wheat! });
  }
  const { level } = levelOf(stats);
  for (let l = 2; l <= level; l++) coins += worth(levelReward(l));
  console.log(`  after an hour: level ${level}, about ${coins} coins`);
  assert.ok(level >= 3 && level <= 12, `level ${level}`);
  assert.ok(coins >= ITEMS.tractor.buy! && coins < ITEMS.plane.buy!, `${coins} coins`);
});
