// Plane: flying, rockets, anti-aircraft (protocol).
import fs from "node:fs";
import { sleep, ok, start, stop, api, join, send, idle, go, findAll, near, setup, editSave, dayNow, W, B, OUT } from "./lib.mjs";
const { DIR } = setup("plane");
await start();
const ta = (await api("POST", "/api/register", { name: "Pia" + (Date.now() % 1000), password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: "Rob" + (Date.now() % 1000), password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Luft" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
a.ws.close(); b.ws.close(); await sleep(300); await stop();
const f = DIR + "/" + w.id + ".json"; let save = JSON.parse(fs.readFileSync(f));
const [aid, bid] = [a.you, b.you];
save.inventories[aid] = { coins: 100, wood: 30, stone: 30, plane: 1 };
save.inventories[bid] = { coins: 100, rocket: 5, stone: 20, iron: 10 };
// a storehouse of A at (36,52) with grass around
for (let y = 50; y <= 54; y++) for (let x = 34; x <= 38; x++) save.tiles[y * W + x] = 0;
save.tiles[52 * W + 36] = 12; save.builtBy[52 * W + 36] = aid;
fs.writeFileSync(f, JSON.stringify(save)); await start();
a = await join(ta, w.code); b = await join(tb, w.code);
a.ws.on("message", (d) => { const m = JSON.parse(d); if (m.t === "vehicles") a.veh = m.list; });
let shots = []; b.ws.on("message", (d) => { const m = JSON.parse(d); if (m.t === "shot") shots.push(m); });
// fly to the ore island, land there by itself
send(a, { t: "fly", on: true }); await sleep(400);
ok("A flies", a.me.flying);
const target = near(findAll(a, (t, x) => t === 0 && x > 80), 90, 20)[0];
send(a, { t: "goto", x: target.x, y: target.y, action: null });
for (let k = 0; k < 150 && a.me.flying; k++) await sleep(100);
ok(`landed by itself at ${a.me.x},${a.me.y} (target ${target.x},${target.y})`, !a.me.flying && Math.hypot(Math.floor(a.me.x) - target.x, Math.floor(a.me.y) - target.y) <= 1.5);
const plane = () => a.veh.find((x) => x.owner === aid && x.kind === "plane");
// load: 60 + 60 already = 60 in bag; mine stone up to beyond 50
const rocks = near(findAll(a, (t) => t === 2), a.me.x, a.me.y).slice(0, 15);
for (const r of rocks) send(a, { t: "goto", x: r.x, y: r.y, action: "mine" });
await idle(a, 60000);
// backpack full: load it into the plane, mine more
const p0 = plane(); await go(a, Math.floor(p0.x), Math.floor(p0.y) + 1);
send(a, { t: "cargo", kind: "plane", item: "stone", n: a.inv.stone }); await sleep(400);
ok(`loaded the plane (${JSON.stringify(plane().cargo)})`, plane().cargo?.stone > 20);
const rocks2 = near(findAll(a, (t) => t === 2), a.me.x, a.me.y).slice(0, 10);
for (const r of rocks2) send(a, { t: "goto", x: r.x, y: r.y, action: "mine" });
await idle(a, 60000);
// (asked again if the walk back to the plane was cut short, e.g. by the end of the last mining walk)
for (let tries = 0; tries < 3 && !a.me.flying; tries++) { send(a, { t: "fly", on: true }); for (let k = 0; k < 80 && !a.me.flying; k++) await sleep(100); }
ok(`in the air the plane's load comes with me (${loadOf(a.inv)} > 50)`, a.me.flying && loadOf(a.inv) > 50);
// fly back: tap the storehouse -> land next to it
send(a, { t: "goto", x: 36, y: 52, action: null });
for (let k = 0; k < 150 && a.me.flying; k++) await sleep(100);
const d = Math.max(Math.abs(Math.floor(a.me.x) - 36), Math.abs(Math.floor(a.me.y) - 52));
ok(`landed next to the storehouse (${a.me.x},${a.me.y}), plane at ${JSON.stringify(plane())}`, !a.me.flying && d <= 2 && plane().cargo);
const bagStone = a.inv.stone; // how much was mined depends on the rocks the random island has near by
send(a, { t: "store", i: 52 * W + 36, item: "stone", n: bagStone }); await sleep(400);
const inPlane = plane().cargo.stone; console.log("  plane before", JSON.stringify(plane()), "inv", JSON.stringify(a.inv), "fails", a.fails);
send(a, { t: "store", i: 52 * W + 36, item: "stone", n: inPlane, from: "plane" }); await sleep(400);
ok(`unloaded backpack + plane into the storehouse (${a.storage?.stone} = ${bagStone} + ${inPlane}), plane empty: ${!plane().cargo}`,
  a.storage?.stone === bagStone + inPlane && inPlane > 0 && !plane().cargo);
// B shoots: first too far, then close
send(a, { t: "fly", on: true }); for (let k = 0; k < 80 && !a.me.flying; k++) await sleep(100); // it rolls first, then lifts off
send(b, { t: "shoot", at: aid }); await sleep(300);
const dist = Math.hypot(a.me.x - b.me.x, a.me.y - b.me.y);
ok(`shooting from ${dist.toFixed(1)} tiles: ${dist > 10 ? "tooFar" : "fires"}`, dist > 10 ? b.fails.pop() === "tooFar" : shots.length === 1);
await go(b, Math.floor(a.me.x), Math.floor(a.me.y) + 2);
shots = [];
const rocketsBefore = b.inv.rocket ?? 0;
for (let k = 0; k < 5 && a.me.flying; k++) { send(b, { t: "shoot", at: aid }); await sleep(300); }
ok(`shots ${shots.map((s) => (s.hit ? "hit" : "miss")).join(",")}; plane down: ${!a.me.flying}`, shots.length >= 2 && shots.every((s) => s.tx !== undefined));
ok(`A lost the plane if shot down (plane=${a.inv.plane}), got notices ${a.notices.map((n) => n.k)}`, a.me.flying || (!a.inv.plane && a.notices.some((n) => n.k === "shotDown")));
await sleep(800); // the last shot message may still be on its way
ok(`one rocket per shot: ${rocketsBefore - (b.inv.rocket ?? 0)} used, ${shots.length} shots`, rocketsBefore - (b.inv.rocket ?? 0) === shots.length);
send(b, { t: "shoot", at: aid }); await sleep(300);
// flak: B builds one, C… A flies over it (needs a new plane: give coins)
a.ws.close(); b.ws.close(); await sleep(300); await stop();
save = JSON.parse(fs.readFileSync(f));
save.inventories[aid].plane = 1; delete save.planeDamage;
save.tiles[48 * W + 40] = 17; save.builtBy[48 * W + 40] = bid;
fs.writeFileSync(f, JSON.stringify(save)); await start();
a = await join(ta, w.code);
let flak = []; a.ws.on("message", (d) => { const m = JSON.parse(d); if (m.t === "shot") flak.push(m); });
await go(a, 40, 46);
send(a, { t: "fly", on: true });
for (let k = 0; k < 150 && !a.me?.flying; k++) await sleep(100); // it rolls first (slower on a busy machine)
for (let k = 0; k < 140 && flak.length < 2; k++) await sleep(100); // one shot every 4 s
ok(`flak fired at A ${flak.length}x (${flak.map((s) => s.hit ? "hit" : "miss")}) from ${flak[0]?.x},${flak[0]?.y}`, flak.length >= 2 && flak[0].x === 40.5);
a.ws.close(); await sleep(300); await stop();
function loadOf(inv) { return Object.entries(inv).filter(([k]) => !["coins", "tractor", "plane"].includes(k)).reduce((s, [, n]) => s + n, 0); }
