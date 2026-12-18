// Taking down by mistake (protocol, then the phone browser): what was taken down last can be put back for a little
// while – the whole row, a beehive with its honey still going – as long as the spot is free and the materials are
// still there.
import { sleep, ok, start, stop, api, join, send, idle, editSave, dayNow, setup, W, OUT, chromium, enterGame } from "./lib.mjs";
import { TILE } from "../../shared/src/index.ts";
setup("undo");
await start();
const na = "Anna" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Hoppla" }, ta);
let a = await join(ta, w.code);
const ida = a.you;
a.ws.close(); await sleep(300); await stop();
const honeyAt = Date.now() - 300_000;
editSave(w.id, (save) => {
  for (let y = 42; y <= 56; y++) for (let x = 24; x <= 40; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  for (const x of [30, 31, 32]) { save.tiles[50 * W + x] = TILE.FENCE; save.builtBy[50 * W + x] = ida; }
  save.tiles[47 * W + 34] = TILE.HIVE; save.builtBy[47 * W + 34] = ida; save.crops[47 * W + 34] = { type: "honey", at: honeyAt };
  save.positions[ida] = { x: 31.5, y: 48.5 };
  save.inventories[ida] = { coins: 50 };
  save.stats[ida] = { lvlPaid: 99, dailyDay: dayNow() };
});
await start();
a = await join(ta, w.code);
const at = (x, y) => a.tiles[y * W + x];
for (const x of [30, 31, 32]) send(a, { t: "goto", x, y: 50, action: "remove" });
await idle(a);
ok("a row of fence taken down, told as one: " + JSON.stringify(a.removed), [30, 31, 32].every((x) => at(x, 50) === TILE.GRASS)
  && a.removed?.n === 3 && a.removed.gives.wood === 3 && a.inv.wood === 3);
send(a, { t: "unremove" }); await sleep(600);
ok("undo: the whole row stands again, the wood handed back", [30, 31, 32].every((x) => at(x, 50) === TILE.FENCE) && !a.inv.wood);
send(a, { t: "unremove" }); await sleep(400);
ok("a second undo does nothing", !a.inv.wood && a.fails.length === 0);

send(a, { t: "goto", x: 34, y: 47, action: "remove" }); await idle(a);
ok("the beehive taken down: " + JSON.stringify(a.inv), at(34, 47) === TILE.GRASS && a.inv.wood === 6 && a.inv.iron === 1);
send(a, { t: "unremove" }); await sleep(600);
ok("undo: the hive is back with its honey still going: " + JSON.stringify(a.crops?.[47 * W + 34]), at(34, 47) === TILE.HIVE
  && a.crops?.[47 * W + 34]?.at === honeyAt && !a.inv.wood && !a.inv.iron);

// a spot changed meanwhile stays as it is; what was sold off can't come back
send(a, { t: "goto", x: 30, y: 50, action: "remove" }); await idle(a);
send(a, { t: "goto", x: 30, y: 50, action: "till" }); await idle(a);
ok("a field where the fence was", at(30, 50) === TILE.SOIL);
send(a, { t: "unremove" }); await sleep(600);
ok("undo leaves the field alone", at(30, 50) === TILE.SOIL);
send(a, { t: "goto", x: 31, y: 50, action: "remove" }); await idle(a);
send(a, { t: "drop", item: "wood", n: 99 }); await sleep(300);
send(a, { t: "unremove" }); await sleep(600);
ok("without the wood it can't be put back: " + a.fails.join(","), at(31, 50) === TILE.GRASS && a.fails.includes("cantAfford"));
a.ws.close(); await sleep(300);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234", { zoom: "2" });
await sleep(1000);
const scr = (x, y) => p.evaluate(([x, y]) => window.__toScreen((x + 0.5) * 32, (y + 0.5) * 32), [x, y]);
let s = await scr(32, 50); await p.touchscreen.tap(s.x, s.y); await sleep(900);
await p.click("#actionList button:has-text('Abbauen')"); await sleep(1800);
const tx = await p.textContent("#toasts");
ok("the toast says what came back and offers to undo: " + tx, tx.includes("Abgebaut") && tx.includes("🪵") && await p.isVisible(".toast.act button:has-text('Rückgängig')"));
await p.screenshot({ path: OUT + "/undo-toast.png" });
await p.click(".toast.act button:has-text('Rückgängig')"); await sleep(1000);
const back = await p.evaluate(() => window.__inv());
ok("tapped: the fence is back, the wood gone again: " + JSON.stringify(back), !back.wood);
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
