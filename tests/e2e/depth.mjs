// Mastery and depth (protocol): better tools bring more, recipes form chains, and reeling in at the right moment
// catches better fish.
import { sleep, ok, start, stop, api, join, send, idle, go, setup, editSave, dayNow, W } from "./lib.mjs";
import { CRAFTS, RECIPES, REEL_MS } from "../../shared/src/index.ts";
setup("depth");
await start();
const na = "Meister" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Tiefe" }, ta);
let a = await join(ta, w.code); const me = a.you;
a.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = 38; y <= 58; y++) for (let x = 22; x <= 44; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  for (const [x, y] of [[30, 49], [31, 49], [30, 51], [31, 51]]) save.tiles[y * W + x] = 4; // trees
  for (const [x, y] of [[36, 49], [36, 51]]) save.tiles[y * W + x] = 2; // rocks
  for (let x = 26; x <= 29; x++) for (let y = 54; y <= 56; y++) save.tiles[y * W + x] = 1; // a pond for fishing
  save.tiles[49 * W + 33] = 18; save.builtBy[49 * W + 33] = me; // my kitchen
  save.positions[me] = { x: 34.5, y: 47.5 }; // next to the market (34, 46)
  save.inventories[me] = { coins: 300, wood: 8, iron: 6, rod: 1, bread: 1, milk: 2, soup: 1, cake: 1 };
  save.stats[me] = { lvlPaid: 99, dailyDay: dayNow(), chop: 1, "goal:chop": 1 };
});
await start();
a = await join(ta, w.code);
// tools: build an axe, buy a pickaxe
send(a, { t: "craft", item: "axe" }); await sleep(300);
send(a, { t: "buy", item: "pickaxe", n: 1 }); await sleep(300);
ok("axe built, pickaxe bought", a.inv.axe === 1 && a.inv.pickaxe === 1 && a.inv.wood === 8 - CRAFTS.axe.wood);
const wood0 = a.inv.wood ?? 0, stone0 = a.inv.stone ?? 0;
send(a, { t: "goto", x: 30, y: 49, action: "chop" }); await idle(a);
ok(`the axe brings one more wood: +${a.inv.wood - wood0}`, a.inv.wood - wood0 === 3);
send(a, { t: "goto", x: 36, y: 49, action: "mine" }); await idle(a);
ok(`the pickaxe brings one more stone: +${a.inv.stone - stone0}`, a.inv.stone - stone0 === 3);
// a recipe chain: cheese, then a sandwich from bread and cheese, then a feast
const kitchen = 49 * W + 33;
for (const r of ["cheese", "sandwich", "feast"]) { send(a, { t: "cook", i: kitchen, recipe: r }); await sleep(2500); }
ok("cheese → sandwich → feast: " + JSON.stringify(a.inv), a.inv.feast === 1 && !a.inv.sandwich && !a.inv.cheese && !a.inv.soup && !a.inv.cake);
// fishing: reel in right after the tug, many times; and once just wait
await go(a, 28, 53);
let good = 0, casts = 0;
for (const [x, y] of [[26, 54], [27, 54], [28, 54], [29, 54], [26, 55], [26, 56]]) { // shore tiles (the middle of the pond is out of reach)
  const n = a.bites?.length ?? 0, s = a.splash?.length ?? 0;
  send(a, { t: "goto", x, y, action: "fish" }); casts++;
  for (let k = 0; k < 50 && (a.bites?.length ?? 0) === n; k++) await sleep(100);
  const b = a.bites.at(-1);
  await sleep(Math.max(0, b.got + b.in - Date.now()) + 150); // the tug, then a quick tap
  send(a, { t: "reel" });
  for (let k = 0; k < 30 && (a.splash?.length ?? 0) === s; k++) await sleep(100);
  if (a.splash.length > s && a.splash.at(-1).good) good++;
  else console.log("  not good:", JSON.stringify({ bite: b, splash: a.splash.at(-1), n: a.splash.length, s }));
}
await sleep(400);
ok(`well-timed reels count as good: ${good}/${casts}, stat ${a.stats.reel}`, good === casts && a.stats.reel === casts);
const n = a.bites.length, s = a.splash.length;
send(a, { t: "goto", x: 29, y: 56, action: "fish" }); // a corner of the pond (the middle can't be reached)
for (let k = 0; k < 50 && a.bites.length === n; k++) await sleep(100);
const t0 = Date.now();
for (let k = 0; k < 80 && a.splash.length === s; k++) await sleep(100);
const waited = Date.now() - t0;
ok(`no reel: the line comes in by itself after the moment (${waited} ms), an ordinary catch`, a.splash.length === s + 1 && !a.splash.at(-1).good && waited >= a.bites.at(-1).in + REEL_MS - 200);
send(a, { t: "reel" }); await sleep(300); // nothing on the line: nothing happens
ok("reel without a line does nothing", a.splash.length === s + 1);
ok("recipes in the table", RECIPES.feast.cost.sandwich === 1);
a.ws.close(); await stop();
