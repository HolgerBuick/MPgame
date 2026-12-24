// Animals, kitchen, levels (protocol).
import fs from "node:fs";
import { sleep, ok, start, stop, api, join, send, idle, go, findAll, near, setup, editSave, dayNow, W, B, OUT } from "./lib.mjs";
const { DIR } = setup("farm");
await start();
const ta = (await api("POST", "/api/register", { name: "Hof" + (Date.now() % 1000), password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: "Nachbar" + (Date.now() % 1000), password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Bauernhof" }, ta);
let a = await join(ta, w.code); const me = a.you;
ok("animals list on join", Array.isArray(a.animals) && a.animals.length === 0);
let b0 = await join(tb, w.code); const bid = b0.you; b0.ws.close();
a.ws.close(); await sleep(300); await stop();
const f = DIR + "/" + w.id + ".json"; let save = JSON.parse(fs.readFileSync(f));
save.inventories[me] = { coins: 300, wheat: 8, fish: 2, carrot: 1 };
// a generated island can have trees and rocks anywhere: clear the area the test walks in
for (let y = 36; y < 60; y++) for (let x = 20; x < 44; x++) if (![1, 13].includes(save.tiles[y * W + x])) save.tiles[y * W + x] = 0;
// my kitchen and the neighbour's kitchen, near the start
const grass = []; for (let y = 40; y < 56; y++) for (let x = 24; x < 40; x++) if (save.tiles[y * W + x] === 0) grass.push({ x, y });
const kit = near(grass.filter((g) => Math.hypot(g.x - 30, g.y - 50) > 2), 30, 50)[0];
save.tiles[kit.y * W + kit.x] = 18; save.builtBy[kit.y * W + kit.x] = me;
const kit2 = near(grass.filter((g) => Math.hypot(g.x - kit.x, g.y - kit.y) > 3 && Math.hypot(g.x - 30, g.y - 50) > 2), 30, 50)[0];
save.tiles[kit2.y * W + kit2.x] = 18; save.builtBy[kit2.y * W + kit2.x] = bid;
fs.writeFileSync(f, JSON.stringify(save)); await start();
a = await join(ta, w.code);
const at = () => { const m = a.me; return m; };
// buying far from the market
send(a, { t: "goto", x: 26, y: 54, action: null }); await sleep(3000);
send(a, { t: "buyAnimal", kind: "chicken" }); await sleep(400);
ok("buy far from market fails", a.fails.includes("farFromMarket"));
send(a, { t: "goto", x: 34, y: 46, action: null }); for (let k = 0; k < 150; k++) { await sleep(100); if (a.me && Math.max(Math.abs(Math.floor(a.me.x) - 34), Math.abs(Math.floor(a.me.y) - 46)) <= 1) break; } await sleep(400);
send(a, { t: "buyAnimal", kind: "chicken" }); await sleep(500);
ok("chicken bought", a.inv.coins === 260 && a.animals.length === 1 && a.animals[0].follow && a.animals[0].owner === me);
send(a, { t: "buyAnimal", kind: "dragon" }); await sleep(300);
ok("unknown animal ignored", a.animals.length === 1);
const id = a.animals[0].id;
// it follows me
const tgt = near(grass.filter((g) => Math.hypot(g.x - 34, g.y - 46) > 6), 34, 46)[0];
await go(a, tgt.x, tgt.y); await sleep(1500);
const an = () => a.animals.find((x) => x.id === id);
ok(`follows me (${Math.hypot(an().x - a.me.x, an().y - a.me.y).toFixed(1)})`, Math.hypot(an().x - a.me.x, an().y - a.me.y) < 2.5);
// stay here, walk away: it stays near home
send(a, { t: "animal", id, do: "stay" }); await sleep(300);
const home = { x: an().hx, y: an().hy };
ok("stays: home set", an().follow === false && Number.isInteger(home.x));
await go(a, kit.x + 1 <= 127 ? (save.tiles[kit.y * W + kit.x + 1] === 0 ? kit.x + 1 : kit.x - 1) : kit.x - 1, kit.y); await sleep(6000);
ok(`roams near home (${an().x},${an().y} vs ${home.x},${home.y})`, Math.abs(an().x - home.x) <= 4.5 && Math.abs(an().y - home.y) <= 4.5);
// cooking
send(a, { t: "cook", i: kit.y * W + kit.x, recipe: "bread" }); await sleep(3000);
ok("bread cooked", a.inv.bread === 1 && a.inv.wheat === 5 && (a.cooked ?? []).length === 1);
send(a, { t: "cook", i: kit.y * W + kit.x, recipe: "soup" }); await sleep(500);
ok("soup cooked", a.inv.soup === 1 && !a.inv.fish && !a.inv.carrot);
send(a, { t: "cook", i: kit.y * W + kit.x, recipe: "cheese" }); await sleep(500);
ok("no milk: cantAfford", a.fails.includes("cantAfford"));
send(a, { t: "cook", i: kit2.y * W + kit2.x, recipe: "bread" }); await sleep(500);
ok("someone else's kitchen: notYours", a.fails.includes("notYours"));
send(a, { t: "cook", i: kit.y * W + kit.x, recipe: "poison" }); await sleep(300);
// feeding: walks there
a.fails = [];
send(a, { t: "animal", id, do: "feed" });
// the backpack and the animal list come in separate messages: wait for both
for (let k = 0; k < 150 && (a.inv.wheat === 5 || !(an().readyAt > Date.now())); k++) await sleep(100);
ok("fed (walked there)", a.inv.wheat === 4 && an().readyAt > Date.now());
send(a, { t: "animal", id, do: "collect" }); await sleep(500);
ok("not ready yet", a.fails.includes("notReady"));
a.ws.close(); await sleep(300); await stop();
save = JSON.parse(fs.readFileSync(f));
ok("animal saved", save.animals?.length === 1 && save.animals[0].readyAt > 0 && save.animals[0].follow === false);
save.animals[0].readyAt = Date.now() - 1000;
save.stats[me] = { ...save.stats[me], order: 10 };
fs.writeFileSync(f, JSON.stringify(save)); await start();
a = await join(ta, w.code); await sleep(500);
ok(`level shown (${a.me?.level})`, a.me?.level >= 4);
send(a, { t: "animal", id, do: "collect" }); for (let k = 0; k < 150 && !a.inv.egg; k++) await sleep(100);
ok("egg collected, fed again", a.inv.egg === 1 && a.inv.wheat === 3 && an().readyAt > Date.now());
// someone else can't use my animal
let b = await join(tb, w.code);
send(b, { t: "animal", id, do: "sell" }); await sleep(400);
ok("others can't sell my animal", a.animals.length === 1);
send(a, { t: "animal", id, do: "sell" }); await sleep(400);
ok("sold", a.animals.length === 0 && b.animals.length === 0);
a.ws.close(); b.ws.close(); await sleep(300); await stop();

// ---- a pig: eats carrots, finds truffles twice as fast near the woods ----
save = JSON.parse(fs.readFileSync(f));
save.inventories[me] = { ...save.inventories[me], coins: 600, carrot: 6 };
// a ring of trees around (23, 40), open to the east so the figure and the pig can walk in
for (let y = 38; y <= 42; y++) for (let x = 21; x <= 25; x++) {
  const ring = x === 21 || x === 25 || y === 38 || y === 42;
  save.tiles[y * W + x] = ring && !(x === 25 && y >= 39 && y <= 41) ? 4 : 0; // trees
}
fs.writeFileSync(f, JSON.stringify(save)); await start();
a = await join(ta, w.code);
send(a, { t: "goto", x: 34, y: 46, action: null }); for (let k = 0; k < 150; k++) { await sleep(100); if (a.me && Math.max(Math.abs(Math.floor(a.me.x) - 34), Math.abs(Math.floor(a.me.y) - 46)) <= 1) break; } await sleep(400);
send(a, { t: "buyAnimal", kind: "pig" }); for (let k = 0; k < 20 && !a.animals?.length; k++) await sleep(100);
const pig = () => a.animals.find((x) => x.kind === "pig");
ok(`bought a pig: ${JSON.stringify(pig())}, coins ${a.inv.coins}`, !!pig() && a.inv.coins === 380);
await go(a, 23, 40); await sleep(1500); // the pig trots after me into the woods
send(a, { t: "animal", id: pig().id, do: "stay" }); await sleep(300);
const t0 = Date.now();
send(a, { t: "animal", id: pig().id, do: "feed" }); for (let k = 0; k < 50 && pig().readyAt === null; k++) await sleep(100);
const wait = pig().readyAt - t0;
ok(`fed 2 carrots in the woods (pig at ${pig().x},${pig().y}): truffle in ${Math.round(wait / 1000)} s (half of 6 min)`, a.inv.carrot === 4 && wait > 170_000 && wait < 190_000);
a.ws.close(); await sleep(300); await stop();
