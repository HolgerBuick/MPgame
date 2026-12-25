// The island's board: one puts something up, the other buys it (also with the seller away, who is told on coming
// back); taking back; nobody gets coins or goods from nowhere.
import { sleep, ok, start, stop, api, join, send, setup, editSave, dayNow, findAll, W, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
import { TILE, offerPrice } from "../../shared/src/index.ts";
setup("board");
await start();
const na = "Brett" + (Date.now() % 1000), nb = "Kunde" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Handel" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
const ida = a.you, idb = b.you;
const m = findAll(a, (t) => t === TILE.MARKET)[0];
a.ws.close(); b.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = m.y - 2; y <= m.y + 3; y++) for (let x = m.x - 2; x <= m.x + 2; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== TILE.MARKET) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  save.positions[ida] = { x: m.x - 0.5, y: m.y + 1.5 };
  save.positions[idb] = { x: m.x + 1.5, y: m.y + 1.5 };
  save.inventories[ida] = { coins: 0, wood: 25, stone: 5 };
  save.inventories[idb] = { coins: 100 };
  for (const id of [ida, idb]) save.stats[id] = { lvlPaid: 99, dailyDay: dayNow() };
});
await start();
const listen = (s) => { s.board = []; s.ws.on("message", (d) => { const msg = JSON.parse(d); if (msg.t === "board") s.board = msg.offers; }); };
a = await join(ta, w.code); listen(a);
b = await join(tb, w.code); listen(b);
send(a, { t: "offer", item: "wood" }); await sleep(500);
ok("ten wood put up, and gone from the seller", a.inv.wood === 15 && b.board.length === 1 && b.board[0].n === 10);
send(a, { t: "offer", item: "coins" }); await sleep(300);
ok("coins can't be offered", b.board.length === 1);
send(a, { t: "offer", item: "stone" }); await sleep(300);
send(a, { t: "offer", item: "wood" }); await sleep(300);
send(a, { t: "offer", item: "wood" }); await sleep(400);
ok(`three offers at most (${b.board.length})`, b.board.length === 3 && a.inv.wood === 5);
a.ws.close(); await sleep(400);
const price = offerPrice("wood", 10), id = b.board[0].id;
send(b, { t: "takeOffer", id }); send(b, { t: "takeOffer", id }); await sleep(600);
ok("bought once, paid once", b.inv.wood === 10 && b.inv.coins === 100 - price && b.board.length === 2);
a = await join(ta, w.code); listen(a); await sleep(300);
ok("the seller has the coins and is told", a.inv.coins === price && a.rewards.some((r) => r.why === "sold" && r.gives.coins === price));
const stoneOffer = b.board.find((o) => o.item === "stone");
send(a, { t: "takeOffer", id: stoneOffer.id }); await sleep(500);
ok("taken back for free", a.inv.stone === 5 && a.inv.coins === price);
b.ws.close(); await sleep(300);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, nb, "1234");
await closeCards(p);
await p.addStyleTag({ content: "#side { display: none !important; }" });
await p.click("#marketBtn"); await sleep(500);
await p.click(".mtabs button:has-text('Aufträge')"); await sleep(400);
ok("the board shows who offers", (await p.textContent("#sheetBody")).includes(na));
await p.evaluate(() => [...document.querySelectorAll("#sheetBody h4")].find((h) => h.textContent.includes("Inselbrett"))?.scrollIntoView());
await p.screenshot({ path: OUT + "/b-board.png" });
await p.click("#sheetBody button.take"); await sleep(700);
ok("bought by tapping", !(await p.textContent("#sheetBody")).includes(na));
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); a.ws.close(); await sleep(200); await stop();
