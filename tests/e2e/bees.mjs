// Bees (protocol, then the phone browser): a beehive makes honey by itself, flower beds around it make it sooner,
// collecting leaves the bees at work, only its builder takes the honey, taking it down gives everything back.
import { sleep, ok, start, stop, api, join, send, editSave, dayNow, setup, W, OUT, chromium, enterGame } from "./lib.mjs";
import { CROPS, HIVE_FLOWER_SAVE } from "../../shared/src/index.ts";
setup("bees");
await start();
const na = "Imker" + (Date.now() % 1000), nb = "Nachbar" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Bienen" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
const ida = a.you, idb = b.you;
a.ws.close(); b.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = 40; y <= 56; y++) for (let x = 24; x <= 42; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  save.positions[ida] = { x: 30.5, y: 48.5 };
  save.positions[idb] = { x: 33.5, y: 48.5 };
  save.inventories[ida] = { coins: 100, wood: 20, iron: 3 };
  save.inventories[idb] = { coins: 10 };
  for (const id of [ida, idb]) save.stats[id] = { lvlPaid: 99, dailyDay: dayNow(), harvest: 1 };
});
await start();
a = await join(ta, w.code); b = await join(tb, w.code);
const crop = (i) => a.crops?.[i];
// two flower beds, then the hive between them
send(a, { t: "goto", x: 29, y: 50, action: "build:flowers" }); await sleep(1500);
send(a, { t: "goto", x: 31, y: 50, action: "build:flowers" }); await sleep(1500);
const before = Date.now();
send(a, { t: "goto", x: 30, y: 50, action: "build:hive" }); await sleep(1500);
const hive = 50 * W + 30, c0 = crop(hive);
ok("a beehive: " + a.tiles[hive] + " " + JSON.stringify(c0), a.tiles[hive] === 28 && c0?.type === "honey" && a.inv.iron === 2);
const head = before - c0.at, expect = 2 * HIVE_FLOWER_SAVE * CROPS.honey.growMs;
ok(`two flower beds: a head start of ${Math.round(head / 1000)} s (${expect / 1000} s)`, Math.abs(head - expect) < 3000);
// the bees are busy: no honey yet, and nobody waters them
send(a, { t: "goto", x: 30, y: 50, action: "harvest" }); await sleep(800);
ok("no honey yet", !a.inv.honey);
// make it ripe (server stopped), then: only its builder collects
a.ws.close(); b.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => { save.crops[hive] = { type: "honey", at: Date.now() - CROPS.honey.growMs - 1000 }; });
await start();
a = await join(ta, w.code); b = await join(tb, w.code);
send(b, { t: "goto", x: 30, y: 50, action: "harvest" }); await sleep(1500);
ok("the neighbour can't take it: " + b.fails.join(","), b.fails.includes("notYours") && !b.inv.honey);
const t0 = Date.now();
send(a, { t: "goto", x: 30, y: 50, action: "harvest" }); await sleep(1500);
const c1 = crop(hive);
ok("honey collected: " + JSON.stringify(a.inv), a.inv.honey >= 2);
ok("the bees start again (with the flowers' head start): " + JSON.stringify(c1), c1?.type === "honey" && Math.abs(t0 - c1.at - expect) < 3000);
ok("still a beehive", a.tiles[hive] === 28);
a.ws.close(); b.ws.close(); await sleep(300);

// the browser: the hive with its bees, a tap tells how long and what flowers do
const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234", { zoom: "2" });
await sleep(1000);
const at = (x, y) => p.evaluate(([x, y]) => window.__toScreen((x + 0.5) * 32, (y + 0.5) * 32), [x, y]);
let s = await at(30, 50); await p.touchscreen.tap(s.x, s.y); await sleep(900);
const tx = await p.textContent("#toasts");
ok("tapped: the bees are busy, two flower beds help: " + tx, tx.includes("Bienen sind fleißig") && tx.includes("2 Blumenbeete") && tx.includes("30 %"));
ok("its bar offers to take it down: " + (await p.textContent("#actionsTitle")), (await p.textContent("#actionsTitle")).includes("Bienenstock") && (await p.isVisible("#actionList button:has-text('Abbauen')")));
await p.screenshot({ path: OUT + "/bees-hive.png" });
await p.click("#actionList button:has-text('Abbauen')"); await sleep(1500);
const inv = await p.evaluate(() => window.__inv());
const left = await p.evaluate(() => window.__crop(30, 50));
ok("taken down: wood and iron back, the bees gone: " + JSON.stringify(inv), inv.wood === 20 && inv.iron === 3 && !left);
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
