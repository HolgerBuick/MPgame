// Playing together (protocol, then a look in the browser): gifts between players, the world ticker, and the
// lighthouse everybody builds at the market.
import { sleep, ok, start, stop, api, join, send, go, setup, editSave, dayNow, W, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
import { PROJECT_STAGES } from "../../shared/src/index.ts";
setup("together");
await start();
const na = "Anna" + (Date.now() % 1000), nb = "Ben" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Zusammen" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
const ida = a.you, idb = b.you;
a.ws.close(); b.ws.close(); await sleep(300); await stop();
// a cleared meadow around the market (34, 46), with a little pond whose point (36, 44) is the nearest shore spot
const prep = (save, extra = () => {}) => {
  for (let y = 36; y <= 60; y++) for (let x = 22; x <= 46; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13 && save.tiles[i] !== 19) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  save.tiles[43 * W + 36] = 1; save.tiles[44 * W + 37] = 1;
  for (const id of [ida, idb]) save.stats[id] = { lvlPaid: 99, dailyDay: dayNow(), ...save.stats[id] };
  extra(save);
};
editSave(w.id, (save) => prep(save, () => {
  save.positions[ida] = { x: 33.5, y: 47.5 };
  save.positions[idb] = { x: 35.5, y: 47.5 };
  save.inventories[ida] = { coins: 300, wood: 100, stone: 200, iron: 50, gold: 5, bread: 5 };
  save.inventories[idb] = { coins: 300 };
}));
await start();
a = await join(ta, w.code); b = await join(tb, w.code);
ok("no project yet", a.project === null);

// a gift: three pieces of wood from Anna to Ben
send(a, { t: "gift", to: idb, item: "wood", n: 3 }); await sleep(500);
ok("gift arrives: Ben has " + b.inv.wood, b.inv.wood === 3 && a.inv.wood === 97);
ok("both see the hearts", a.gifts?.length === 1 && b.gifts?.[0]?.fromName === na && a.stats.gift === 1);
send(a, { t: "gift", to: idb, item: "tractor", n: 1 }); await sleep(300); // vehicles can't be given
send(a, { t: "gift", to: idb, item: "wood", n: 1000 }); await sleep(300); // too many at once
ok("no vehicles, no floods", b.inv.wood === 3 && !b.inv.tractor);

// the lighthouse: the first things brought choose its place and start the building site
send(a, { t: "contribute", item: "wood", n: 60 }); await sleep(500);
const site = a.project?.site;
ok(`site at the pond's point: ${site % W},${Math.floor(site / W)}`, site === 44 * W + 36 && a.tiles[site] === 19 && b.tiles[site] === 19);
ok("wood counted: " + JSON.stringify(a.project?.have), a.project.have.wood === 60 && a.inv.wood === 37 && b.project?.have.wood === 60);
send(a, { t: "contribute", item: "wood", n: 5 }); await sleep(300); // enough wood already
ok("no more wood than needed", a.inv.wood === 37);
const coinsA = a.inv.coins, coinsB = b.inv.coins;
send(a, { t: "contribute", item: "stone", n: 40 }); await sleep(600);
const ra = a.rewards.find((r) => r.why === "project"), rb = b.rewards.find((r) => r.why === "project");
const st0 = PROJECT_STAGES[0];
ok("stage 1 done: everybody is paid " + JSON.stringify([ra, rb]), ra?.stage === 1 && rb?.stage === 1 && rb.gives.coins === st0.reward.coins);
ok(`the helper gets a share: +${a.inv.coins - coinsA}`, ra.share === 100 * st0.perItem && a.inv.coins - coinsA === st0.reward.coins + 100 * st0.perItem && b.inv.coins - coinsB === st0.reward.coins);
ok("ticker news about the stage", b.news?.some((n) => n.k === "project" && n.v === 1));
send(a, { t: "contribute", item: "stone", n: 150 }); await sleep(400);
ok("only what the stage needs: " + JSON.stringify(a.project), a.project.stage === 1 && a.project.have.stone === 80 && a.inv.stone === 80);

// away from the market: no bringing; too far for a gift
await go(b, 41, 50);
send(b, { t: "contribute", item: "wood", n: 1 }); await sleep(300);
send(a, { t: "gift", to: idb, item: "wood", n: 1 }); await sleep(300);
ok("rules: " + JSON.stringify([b.fails, a.fails]), b.fails.includes("farFromMarket") && a.fails.includes("giftTooFar"));
// a vehicle bought is news for the others
send(a, { t: "buy", item: "trailer", n: 1 }); await sleep(400);
ok("news: Anna's trailer", b.news?.some((n) => n.k === "vehicle" && n.v === "trailer" && n.name === na) && !a.news?.some((n) => n.k === "vehicle" && n.id !== ida));
a.ws.close(); b.ws.close(); await sleep(300); await stop();

// it is saved: a new start knows the stage and what was brought
editSave(w.id, (save) => {
  ok("project saved", save.project?.stage === 1 && save.project.have.stone === 80);
  prep(save, () => {
    save.positions[ida] = { x: 33.5, y: 47.5 };
    save.positions[idb] = { x: 35.5, y: 47.5 }; // next to the market (to buy)
    save.inventories[ida].iron = 50;
  });
});
await start();

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234", { zoom: "1" });
await closeCards(p);
b = await join(tb, w.code); await sleep(1200);
await p.addStyleTag({ content: "#side { display: none !important; }" });
const tap = async (x, y) => { const s = await p.evaluate(([x, y]) => window.__toScreen(x, y), [x * 32, y * 32]); await p.touchscreen.tap(s.x, s.y); };
// tap Ben's figure: the gift buttons
await tap(35.5, 47.05); await sleep(500);
ok("gift bar: " + await p.textContent("#actionsTitle"), (await p.textContent("#actionsTitle")).includes(nb));
await p.screenshot({ path: OUT + "/t-gift.png" });
const wood0 = b.inv.wood ?? 0;
await p.click("#actionList button:has-text('Holz')"); await sleep(600);
ok(`Ben got wood from the browser: ${wood0} → ${b.inv.wood}`, b.inv.wood === wood0 + 1);
// Ben does something worth telling: the ticker shows it
send(b, { t: "buy", item: "tractor", n: 1 }); await sleep(800);
const ticker = await p.evaluate(() => window.__ticker.join(" | "));
ok("ticker: " + ticker, ticker.includes(nb) && /Fahrzeug/.test(ticker));
await p.screenshot({ path: OUT + "/t-ticker.png" });
await p.click("#actionsClose").catch(() => {}); await sleep(300);
// tap the lighthouse: the market opens at its tab
await tap(36.5, 44.5); await sleep(700);
ok("lighthouse tab: " + (await p.textContent("#projBar"))?.trim(), await p.isVisible("#projBar") && /Stufe 2 von 3/.test(await p.textContent("#projBar")));
await p.screenshot({ path: OUT + "/t-project.png" });
await p.click("#sheetBody button.bring"); await sleep(600); // the iron (the stone is complete)
ok("iron brought from the browser finishes stage 2: " + JSON.stringify(b.project), b.project?.stage === 2 && b.rewards.some((r) => r.why === "project" && r.stage === 2));
await p.screenshot({ path: OUT + "/t-stage2.png" });
await p.click("#sheetClose").catch(() => {}); await sleep(300);
b.ws.close(); await sleep(300);
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();

// the finished lighthouse at night: its beam turns
editSave(w.id, (save) => { save.project.stage = PROJECT_STAGES.length; save.project.have = {}; save.positions[ida] = { x: 34.5, y: 48.5 }; });
await start();
const br2 = await browserType.launch();
const p2 = await (await br2.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 })).newPage();
await enterGame(p2, na, "1234", { zoom: "1" });
await closeCards(p2);
await p2.evaluate(() => { window.__dayTime = 0.02; }); await sleep(1500);
await p2.screenshot({ path: OUT + "/t-night.png" });
ok("night shot taken", true);
await br2.close(); await stop();
