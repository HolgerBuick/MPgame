// Vehicles parked in the world: tractor, trailer, plane (protocol).
import fs from "node:fs";
import { sleep, ok, start, stop, api, join, send, idle, go, findAll, near, setup, editSave, dayNow, W, B, OUT } from "./lib.mjs";
const { DIR } = setup("veh");
await start();
const ta = (await api("POST", "/api/register", { name: "Vera" + (Date.now() % 1000), password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Fahr" }, ta);
let a = await join(ta, w.code);
const me = a.you;
a.ws.close(); await sleep(300); await stop();
const f = DIR + "/" + w.id + ".json"; let save = JSON.parse(fs.readFileSync(f));
save.inventories[me] = { coins: 3000, stone: 40 };
for (let y = 44; y <= 56; y++) for (let x = 28; x <= 40; x++) if (save.tiles[y * W + x] !== 13) save.tiles[y * W + x] = 0;
save.tiles[52 * W + 36] = 12; save.builtBy[52 * W + 36] = me;
fs.writeFileSync(f, JSON.stringify(save)); await start();
a = await join(ta, w.code);
const v = (k) => a.veh?.find((x) => x.owner === me && x.kind === k);
await go(a, 33, 47);
send(a, { t: "buy", item: "tractor", n: 1 }); await sleep(300);
ok("bought tractor: sitting on it", a.me.tractor && !v("tractor"));
send(a, { t: "buy", item: "trailer", n: 1 }); await sleep(300);
ok("bought trailer: hitched", a.me.trailer && !v("trailer"));
send(a, { t: "buy", item: "plane", n: 1 }); await sleep(300);
ok(`bought plane: stands at ${JSON.stringify(v("plane"))}`, !!v("plane"));
// drive to 30,52, load up to 150 (have 40 stone, buy... give via mining is slow: check capacity instead via buying seeds)
await go(a, 30, 52);
send(a, { t: "buy", item: "seeds", n: 5 }); await sleep(200); ok("trading away from market refused", a.fails.pop() === "farFromMarket");
send(a, { t: "drive", on: false }); await sleep(300);
ok(`got off: tractor at ${JSON.stringify(v("tractor"))}, trailer at ${JSON.stringify(v("trailer"))}`, !a.me.tractor && v("tractor") && v("trailer"));
await go(a, 36, 50);
send(a, { t: "drive", on: true }); for (let k = 0; k < 50 && !a.me.tractor; k++) await sleep(100);
ok(`walked back and got on; trailer hitched again: ${a.me.trailer}`, a.me.tractor && a.me.trailer && !v("tractor") && !v("trailer"));
// overload: 40 stone + 100 via save? Use cargo: unhitch with 40 stone -> fits backpack; so put into trailer via cargo
send(a, { t: "hitch", on: false }); await sleep(300);
ok("unhitched", !a.me.trailer && v("trailer"));
const tr = v("trailer"); await go(a, Math.floor(tr.x), Math.floor(tr.y) - 1);
send(a, { t: "drive", on: false }); await sleep(200);
send(a, { t: "cargo", kind: "trailer", item: "stone", n: 30 }); await sleep(300);
ok(`loaded 30 stone into the trailer (${JSON.stringify(v("trailer").cargo)}, bag ${a.inv.stone})`, v("trailer").cargo?.stone === 30 && a.inv.stone === 10);
send(a, { t: "drive", on: true }); await sleep(400);
ok(`back on tractor: trailer hitched, stone carried ${a.inv.stone}`, a.me.trailer && a.inv.stone === 40);
// to the storehouse, unhitch next to it, store straight from the trailer
await go(a, 35, 51); send(a, { t: "hitch", on: false }); await sleep(300);
send(a, { t: "drive", on: false }); await sleep(300);
console.log("  trailer", v("trailer"), "tractor", v("tractor"), "inv", a.inv.stone);
// plane: walk there and take off
send(a, { t: "fly", on: true }); for (let k = 0; k < 80 && !a.me.flying; k++) await sleep(100);
ok("walked to the plane and took off", a.me.flying);
send(a, { t: "goto", x: 90, y: 20, action: null }); for (let k = 0; k < 150 && a.me.flying; k++) await sleep(100);
ok(`landed far away; plane parked there ${JSON.stringify(v("plane"))}`, !a.me.flying && Math.hypot(v("plane").x - a.me.x, v("plane").y - a.me.y) < 1.6);
send(a, { t: "drive", on: true }); await sleep(300);
ok(`tractor stayed home ${JSON.stringify(v("tractor"))}, can't drive it here`, !a.me.tractor && v("tractor").x < 50);
// leaving while flying: plane lands
send(a, { t: "fly", on: true }); await sleep(300);
send(a, { t: "goto", x: 70, y: 30, action: null }); await sleep(800);
a.ws.close(); await sleep(500);
a = await join(ta, w.code);
ok(`left while flying: plane landed at ${JSON.stringify(v("plane"))}, me at ${a.me?.x},${a.me?.y} on foot`, !a.me.flying && v("plane"));
a.ws.close(); await sleep(300); await stop();
