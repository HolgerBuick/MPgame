// Full backpack spills into a vehicle; load, unload, store everything (protocol).
import fs from "node:fs";
import { sleep, ok, start, stop, api, join, send, idle, go, findAll, near, setup, editSave, dayNow, W, B, OUT } from "./lib.mjs";
const { DIR } = setup("easy");
await start();
const ta = (await api("POST", "/api/register", { name: "Eva" + (Date.now() % 1000), password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Leicht" }, ta);
let a = await join(ta, w.code); const me = a.you;
a.ws.close(); await sleep(300); await stop();
const f = DIR + "/" + w.id + ".json"; let save = JSON.parse(fs.readFileSync(f));
save.inventories[me] = { coins: 10, stone: 49, plane: 1 };
for (let y = 44; y <= 56; y++) for (let x = 26; x <= 40; x++) if (save.tiles[y * W + x] !== 13) save.tiles[y * W + x] = 0;
for (const [x, y] of [[28, 46], [28, 47], [28, 48], [28, 49]]) save.tiles[y * W + x] = 2; // rocks
save.tiles[52 * W + 36] = 12; save.builtBy[52 * W + 36] = me;
save.parked = { [`${me}/plane`]: { x: 31.5, y: 47.5 } };
save.positions[me] = { x: 29.5, y: 47.5 };
fs.writeFileSync(f, JSON.stringify(save)); await start();
a = await join(ta, w.code);
let moved = []; a.ws.on("message", (d) => { const m = JSON.parse(d); if (m.t === "moved") moved.push(m); });
const pl = () => a.veh.find((v) => v.kind === "plane");
for (const [x, y] of [[28, 46], [28, 47], [28, 48]]) send(a, { t: "goto", x, y, action: "mine" });
await idle(a);
ok(`bag full (${a.inv.stone}), the rest went into the plane: ${JSON.stringify(pl().cargo)}, told: ${moved.map((m) => JSON.stringify(m.items) + "->" + m.into)}`, a.inv.stone === 50 && pl().cargo?.stone >= 4 && moved.length && a.fails.length === 0);
send(a, { t: "cargoAll", kind: "plane", dir: "in" }); await sleep(1500);
ok(`"Load in": walked there, bag empty ${a.inv.stone}, plane ${JSON.stringify(pl().cargo)}`, !a.inv.stone && pl().cargo.stone >= 54);
send(a, { t: "cargoAll", kind: "plane", dir: "out" }); await sleep(400);
ok(`"Unload": as much as fits (${a.inv.stone})`, a.inv.stone === 50);
send(a, { t: "cargoAll", kind: "plane", dir: "in" }); await sleep(400);
// fly to the storehouse: plane lands next to it; store everything
send(a, { t: "fly", on: true }); await sleep(500);
send(a, { t: "goto", x: 36, y: 52, action: null }); for (let k = 0; k < 60 && a.me.flying; k++) await sleep(100);
send(a, { t: "storeAll", i: 52 * W + 36 }); await sleep(1500);
ok(`"Store everything": store ${JSON.stringify(a.storage)}, bag ${a.inv.stone}, plane ${JSON.stringify(pl().cargo)}`, a.storage?.stone >= 54 && !a.inv.stone && !pl().cargo);
// storeAll from far away walks there
await go(a, 30, 45); a.inv.stone; 
a.ws.close(); await sleep(300); await stop();
