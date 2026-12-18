// Fishing, market orders, emotes (protocol).
import fs from "node:fs";
import { sleep, ok, start, stop, api, join, send, idle, go, findAll, near, reachable, setup, editSave, dayNow, W, B, OUT } from "./lib.mjs";
const { DIR } = setup("fun");
await start();
const ta = (await api("POST", "/api/register", { name: "Fin" + (Date.now() % 1000), password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: "Bo" + (Date.now() % 1000), password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Spass" }, ta);
let a = await join(ta, w.code);
ok("orders on join (3)", a.orders?.list?.length === 3);
const o0 = a.orders.list[0];
ok("order fields", o0.n > 0 && o0.reward > 0 && typeof o0.item === "string");
const me = a.you;
a.ws.close(); await sleep(300); await stop();
const f = DIR + "/" + w.id + ".json"; let save = JSON.parse(fs.readFileSync(f));
save.inventories[me] = { coins: 100, wood: 10, gold: 1 };
save.orders = [{ id: 1, item: "wood", n: 5, reward: 20 }, { id: 2, item: "fish", n: 1, reward: 18 }, { id: 3, item: "gold", n: 1, reward: 60 }];
save.nextOrder = 4;
// a generated island can wall the start in with trees and rocks: clear the home island so the shore can be reached
for (let y = 16; y < 80; y++) for (let x = 0; x < 64; x++) if (![1, 13].includes(save.tiles[y * W + x])) save.tiles[y * W + x] = 0;
fs.writeFileSync(f, JSON.stringify(save)); await start();
a = await join(ta, w.code);
let b = await join(tb, w.code);
// fishing without a rod
const land = reachable(a, Math.floor(a.me.x), Math.floor(a.me.y));
const water = near(findAll(a, (t, x, y) => t === 1 && [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => land.has((y+dy)*W+x+dx))), 32, 48);
const wt = water[0];
send(a, { t: "goto", x: wt.x, y: wt.y, action: "fish" }); await idle(a);
ok("no rod → needRod", a.fails.includes("needRod"));
ok("saved orders kept", a.orders.list.map((o) => o.id).join() === "1,2,3");
send(a, { t: "deliver", id: 1 }); await sleep(400);
ok("deliver far from market fails", a.fails.includes("farFromMarket"));
// go next to the market (34,46)
send(a, { t: "goto", x: 34, y: 46, action: null }); for (let k = 0; k < 150; k++) { await sleep(100); if (a.me && Math.max(Math.abs(Math.floor(a.me.x) - 34), Math.abs(Math.floor(a.me.y) - 46)) <= 1) break; } await sleep(400);
send(a, { t: "deliver", id: 1 }); await sleep(500);
ok("wood taken, reward given", a.inv.wood === 5 && a.inv.coins === 120);
ok("order replaced, broadcast to B", b.orders.list.length === 3 && !b.orders.list.some((o) => o.id === 1) && b.orders.done?.order.id === 1);
ok("stat order", a.stats.order === 1);
send(a, { t: "deliver", id: 2 }); await sleep(400);
ok("not enough fish → cantAfford", a.fails.includes("cantAfford"));
// buy a rod, then fish many times
send(a, { t: "buy", item: "rod", n: 1 }); await sleep(400);
ok("rod bought", a.inv.rod === 1 && a.inv.coins === 95);
send(a, { t: "craft", item: "rod" }); await sleep(300);
ok("no second rod", a.inv.rod === 1);
let casts = 0;
near(water, a.me.x, a.me.y);
near(water, water[0].x, water[0].y); // one stretch of shore, not back and forth across the island
for (const t of water.slice(0, 12)) { send(a, { t: "goto", x: t.x, y: t.y, action: "fish" }); casts++; }
for (let k = 0; k < 600 && (a.splash?.length ?? 0) < casts; k++) await sleep(100); await sleep(300);
ok("splash per cast", (a.splash?.length ?? 0) === casts);
ok("B sees splashes too", (b.splash?.length ?? 0) === casts);
console.log("dbg", JSON.stringify(a.fails), JSON.stringify(a.me), JSON.stringify(water.slice(0,4)), a.queue.length);
const caught = a.splash.filter((s) => s.caught).length; console.log("splash", a.splash.length, casts, JSON.stringify(a.stats), JSON.stringify(a.splash.map(s=>[s.x,s.y,s.caught])));
ok(`some catches (${caught}/${casts})`, caught > 0);
ok("fish stat counts fish", (a.stats.fish ?? 0) === a.splash.filter((s) => s.caught && (s.caught.fish || s.caught.bigFish)).length && a.stats.cast === casts);
// same tile again right away: nothing bites
const before = a.splash.length;
send(a, { t: "goto", x: water[11].x, y: water[11].y, action: "fish" }); for (let k = 0; k < 400 && a.splash.length === before; k++) await sleep(100);
ok("rested tile: nothing", a.splash.length === before + 1 && a.splash[a.splash.length - 1].caught === null);
// emotes
send(a, { t: "emote", e: "👋" }); await sleep(300);
send(a, { t: "emote", e: "🎉" }); await sleep(100); // too soon: dropped
send(a, { t: "emote", e: "<script>" }); await sleep(900);
send(a, { t: "emote", e: "😊" }); await sleep(300);
ok("emotes broadcast, rate-limited, only known ones", (b.emotes ?? []).map((e) => e.e).join("") === "👋😊" && b.emotes[0].id === a.you);
// persisted
a.ws.close(); b.ws.close(); await sleep(300); await stop();
save = JSON.parse(fs.readFileSync(f));
ok("orders saved", save.orders.length === 3 && save.nextOrder >= 5);
