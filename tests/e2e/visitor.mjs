// The visiting boat: two players bring the day's wish (one by protocol, one tapping in the browser), both get the
// keepsake; a rare decoration is bought, placed and taken back.
import { sleep, ok, start, stop, api, join, send, idle, go, setup, editSave, dayNow, findAll, W, OUT, chromium, enterGame, closeCards, tapStill } from "./lib.mjs";
import { TILE, DECO_PRICES, dayNumber, keepsakeOn, stockOn, wishOn, wishPay } from "../../shared/src/index.ts";
setup("visitor");
await start();
const na = "Boot" + (Date.now() % 1000), nb = "Gast" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Hafen" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
const ida = a.you, idb = b.you;
const market = findAll(a, (t) => t === TILE.MARKET)[0];
a.ws.close(); b.ws.close(); await sleep(300); await stop();
const day = dayNumber(Date.now()), need = wishOn(day, 1), keep = keepsakeOn(day), ware = stockOn(day)[0];
// free grass around the market, where the visitor stands and the decoration goes
editSave(w.id, (save) => {
  for (let y = market.y - 3; y <= market.y + 4; y++) for (let x = market.x - 4; x <= market.x + 4; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== TILE.MARKET) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  save.positions[ida] = { x: market.x + 0.5, y: market.y + 2.5 };
  save.positions[idb] = { x: market.x + 1.5, y: market.y + 1.5 };
  save.inventories[ida] = { coins: 700, ...need };
  save.inventories[idb] = { coins: 0, wood: 5 };
  for (const id of [ida, idb]) save.stats[id] = { lvlPaid: 99, dailyDay: dayNow() };
});
await start();
b = await join(tb, w.code);
await go(b, market.x + 1, market.y + 1);
send(b, { t: "bringWish", item: "wood", n: 2 }); await sleep(400);
ok(`paid at once: ${b.inv.coins}`, b.inv.coins === wishPay("wood", 2) && b.inv.wood === 3);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234");
await closeCards(p);
await p.addStyleTag({ content: "#side { display: none !important; }" });
await sleep(1000);
await p.screenshot({ path: OUT + "/v-island.png" });
await tapStill(p, market.x - 1, market.y); await sleep(2500);
ok("tapping the visitor opens the boat", /Wunsch von heute/.test(await p.textContent("#sheetBody")));
await p.screenshot({ path: OUT + "/v-boat.png" });
for (let k = 0; k < 3; k++) { const buttons = await p.$$("#sheetBody button.wish:not([disabled])"); if (!buttons.length) break; await buttons[0].click(); await sleep(700); }
ok("a thank-you card", await p.isVisible("#celebrate"));
await p.screenshot({ path: OUT + "/v-thanks.png" });
await closeCards(p);
ok("wish done", /Wunsch erfüllt/.test(await p.textContent("#sheetBody")));
await sleep(500);
ok("the other helper got the keepsake too", b.inv[keep] === 1 && b.rewards.some((r) => r.why === "visit"));
await p.click(`#sheetBody button.deco:has-text("${DECO_PRICES[ware]}")`); await sleep(700);
await p.screenshot({ path: OUT + "/v-bought.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close();

a = await join(ta, w.code);
const x = market.x + 2, y = market.y + 2, tile = TILE[ware.toUpperCase()];
ok(`bought: ${ware}`, a.inv[ware] === (ware === keep ? 2 : 1));
const had = a.inv[ware];
send(a, { t: "goto", x, y, action: `build:${ware}` }); await idle(a);
ok("placed", a.tiles[y * W + x] === tile && (a.inv[ware] ?? 0) === had - 1);
send(a, { t: "goto", x, y, action: "remove" }); await idle(a);
ok("taken back", a.tiles[y * W + x] === TILE.GRASS && a.inv[ware] === had);
a.ws.close(); b.ws.close(); await sleep(300); await stop();
