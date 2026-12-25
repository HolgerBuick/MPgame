// Making the island one's own (protocol, then a look in the browser): decoration, a house in three stages, and
// choosing the figure's shirt and hat colour.
import { sleep, ok, start, stop, api, join, send, idle, setup, editSave, dayNow, W, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
import { BUILDS, TILE, lookCode } from "../../shared/src/index.ts";
setup("deco");
await start();
const na = "Deko" + (Date.now() % 1000), nb = "Nachbar" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Gestalten" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
const ida = a.you, idb = b.you;
a.ws.close(); b.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = 38; y <= 58; y++) for (let x = 22; x <= 44; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  save.positions[ida] = { x: 30.5, y: 50.5 };
  save.positions[idb] = { x: 33.5, y: 52.5 };
  save.inventories[ida] = { coins: 100, wood: 45, stone: 60, iron: 16, gold: 3, sapling: 2 }; // just enough: the bag must have room for what comes back
  save.inventories[idb] = { coins: 100, wood: 80, stone: 80, iron: 30, gold: 5 };
  for (const id of [ida, idb]) save.stats[id] = { lvlPaid: 99, dailyDay: dayNow(), chop: 1, "goal:chop": 1 };
});
await start();
a = await join(ta, w.code); b = await join(tb, w.code);
const at = (x, y) => a.tiles[y * W + x];
// decoration
for (const [x, y, id] of [[29, 49, "build:flowers"], [30, 49, "build:lantern"], [31, 49, "build:bench"], [29, 51, "build:hedge"], [30, 51, "build:hedge"]]) {
  send(a, { t: "goto", x, y, action: id }); await idle(a);
}
ok("decoration built: " + [at(29, 49), at(30, 49), at(31, 49), at(29, 51), at(30, 51)], at(29, 49) === TILE.FLOWERS && at(30, 49) === TILE.LANTERN && at(31, 49) === TILE.BENCH && at(29, 51) === TILE.HEDGE && at(30, 51) === TILE.HEDGE);
ok("flowers cost coins: " + a.inv.coins, a.inv.coins === 100 - BUILDS.flowers.cost.coins);
// a house, made bigger twice
send(a, { t: "goto", x: 32, y: 49, action: "build:house" }); await idle(a);
ok("a hut", at(32, 49) === TILE.HOUSE1);
send(b, { t: "goto", x: 32, y: 49, action: "build:house2" }); await idle(b);
ok("the neighbour can't enlarge it: " + b.fails, at(32, 49) === TILE.HOUSE1 && b.fails.includes("notYours"));
send(a, { t: "goto", x: 32, y: 49, action: "build:house2" }); await idle(a);
send(a, { t: "goto", x: 32, y: 49, action: "build:house3" }); await idle(a);
ok("a manor: " + at(32, 49), at(32, 49) === TILE.HOUSE3 && a.stats["build:house3"] === 1);
const gold = a.inv.gold;
send(a, { t: "goto", x: 32, y: 49, action: "remove" }); await idle(a);
ok("taking the top stage down: a cottage again, the gold back " + [at(32, 49), gold, a.inv.gold, a.fails], at(32, 49) === TILE.HOUSE2 && a.inv.gold === gold + BUILDS.house3.cost.gold);
send(a, { t: "goto", x: 32, y: 49, action: "build:house3" }); await idle(a);
// the look: everybody sees the new colours
send(a, { t: "look", v: lookCode(3, 2) }); await sleep(500);
ok("look saved: " + a.stats.look, a.stats.look === lookCode(3, 2));
send(a, { t: "look", v: 999 }); await sleep(300);
ok("nonsense looks are ignored", a.stats.look === lookCode(3, 2));
a.ws.close(); await sleep(300);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234", { zoom: "1.5" });
await closeCards(p);
await p.addStyleTag({ content: "#side { display: none !important; }" });
const tap = async (x, y) => { const s = await p.evaluate(([x, y]) => window.__toScreen(x, y), [(x + 0.5) * 32, (y + 0.5) * 32]); await p.touchscreen.tap(s.x, s.y); };
await tap(31, 51); await sleep(600);
const names = async () => (await p.$$eval("#actionList button b", (e) => e.map((x) => x.textContent))).join(", ");
const before = await names();
ok("one 'Dekorieren' button, no flowers yet: " + before, before.includes("Dekorieren") && !before.includes("Blumenbeet"));
await p.click("#actionList button:has-text('Dekorieren')"); await sleep(300);
const deco = await names();
ok("unfolded: " + deco, deco.includes("Blumenbeet") && deco.includes("Laterne") && deco.includes("Zurück") && !deco.includes("Zaun"));
await p.screenshot({ path: OUT + "/d-deco.png" });
await p.click("#actionList button:has-text('Blumenbeet')"); await sleep(2500);
ok("flower bed from the browser (the neighbour sees it)", b.tiles[51 * W + 31] === TILE.FLOWERS);
await p.click("#modeDone").catch(() => {}); await sleep(300);
// the look in the menu
await p.click("#menuBtn"); await sleep(400);
await p.click("#menu-look"); await sleep(200);
await p.evaluate(() => document.querySelector(".swatches")?.scrollIntoView());
await p.click(".swatches >> nth=0 >> button >> nth=5"); await sleep(600);
const chosen = await p.locator(".swatches").first().locator("button.on").getAttribute("aria-label");
ok("a shirt chosen in the menu: " + chosen, chosen?.endsWith(" 6"));
await p.screenshot({ path: OUT + "/d-look.png" });
await p.click("#sheetClose"); await sleep(300);
await p.evaluate(() => { window.__dayTime = 0.02; }); await sleep(1200);
await p.screenshot({ path: OUT + "/d-night.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
b.ws.close(); await br.close(); await stop();
