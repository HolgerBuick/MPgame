// One place for all my things: storehouses, trailer and plane only add room (protocol).
import fs from "node:fs";
import { sleep, ok, start, stop, api, join, send, idle, go, setup, W } from "./lib.mjs";
const { DIR } = setup("easy");
await start();
const ta = (await api("POST", "/api/register", { name: "Eva" + (Date.now() % 1000), password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Leicht" }, ta);
let a = await join(ta, w.code); const me = a.you;
ok(`a new player has the backpack's room: ${JSON.stringify(a.room)}`, a.room?.size === 50 && a.room.stores === 0);
a.ws.close(); await sleep(300); await stop();
// a save from before (version 3): things in a storehouse and in the plane
const f = DIR + "/" + w.id + ".json"; let save = JSON.parse(fs.readFileSync(f));
save.version = 3;
save.inventories[me] = { coins: 10, stone: 49, plane: 1 };
for (let y = 44; y <= 56; y++) for (let x = 26; x <= 40; x++) if (save.tiles[y * W + x] !== 13) save.tiles[y * W + x] = 0;
for (const [x, y] of [[28, 46], [28, 47], [28, 48], [28, 49]]) save.tiles[y * W + x] = 2; // rocks
const store = 52 * W + 36;
save.tiles[store] = 12; save.builtBy[store] = me;
save.stores = { [store]: { wood: 300, wheat: 4 } };
save.parked = { [`${me}/plane`]: { x: 31.5, y: 47.5, cargo: { stone: 6 } } };
save.positions[me] = { x: 29.5, y: 47.5 };
fs.writeFileSync(f, JSON.stringify(save)); await start();
a = await join(ta, w.code);
ok(`old storehouse and plane cargo joined my things: ${JSON.stringify(a.inv)}`, a.inv.wood === 300 && a.inv.wheat === 4 && a.inv.stone === 55);
ok(`room = 50 + storehouse 500 + plane 150: ${JSON.stringify(a.room)}`, a.room.size === 700 && a.room.stores === 1 && a.room.plane && !a.room.trailer);
// gathering goes on far beyond the backpack's 50, nothing to move around
for (const [x, y] of [[28, 46], [28, 47], [28, 48]]) send(a, { t: "goto", x, y, action: "mine" });
await idle(a);
ok(`mined on with a full backpack: stone ${a.inv.stone}, no fails ${a.fails}`, a.inv.stone >= 58 && a.fails.length === 0);
// the storehouse holds room that is in use: it can't be taken down
send(a, { t: "goto", x: 36, y: 52, action: "remove" }); await idle(a);
ok(`taking the storehouse down with ${a.inv.wood} wood refused: ${a.fails}`, a.fails.includes("roomInUse") && a.tiles[store] === 12);
// a second storehouse: 500 more
a.fails.length = 0;
send(a, { t: "goto", x: 33, y: 50, action: "build:store" }); await idle(a);
ok(`built a second storehouse: room ${a.room.size}`, a.room.size === 1200 && a.room.stores === 2 && !a.fails.length);
// now the first can go (its room isn't needed any more)
send(a, { t: "goto", x: 36, y: 52, action: "remove" }); await idle(a);
ok(`first storehouse taken down: room ${a.room.size}, fails ${a.fails}`, a.room.size === 700 && a.tiles[store] !== 12 && !a.fails.length);
a.ws.close(); await sleep(300); await stop();
const after = JSON.parse(fs.readFileSync(f));
ok(`saved as version ${after.version}, without storehouse contents or cargo`, after.version >= 4 && !after.stores && !Object.values(after.parked).some((v) => v.cargo));
