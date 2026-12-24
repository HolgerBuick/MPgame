// Seasons (protocol, then a look in the browser): season seeds grow the plant of this week's season, a prize crop
// brings more and a celebration, and the island looks different in every season (winter with snow).
import { sleep, ok, start, stop, api, join, send, idle, editSave, dayNow, setup, W, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
import { CROPS, ITEMS, PRIZE_EXTRA, SEASON_CROP, seasonAt, eventAt } from "../../shared/src/index.ts";
setup("season");
const env = { GROW_SCALE: "0.02", PRIZE_ODDS: "1" }; // plants ripe in seconds, every harvest a prize crop
await start(env);
const name = "Saison" + (Date.now() % 1000);
const tok = (await api("POST", "/api/register", { name, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Jahreszeiten" }, tok);
let a = await join(tok, w.code);
const id = a.you;
a.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = 40; y <= 56; y++) for (let x = 24; x <= 40; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  for (let x = 30; x <= 32; x++) save.tiles[49 * W + x] = 5; // a row of fields (SOIL)
  save.positions[id] = { x: 34.5, y: 47.5 }; // next to the market (34, 46)
  save.inventories[id] = { coins: 100 };
  save.stats[id] = { lvlPaid: 99, dailyDay: dayNow(), harvest: 3, "goal:harvest": 1 };
});
await start(env);
a = await join(tok, w.code);
const crop = SEASON_CROP[seasonAt(Date.now())];
send(a, { t: "buy", item: "seasonSeeds", n: 2 }); await sleep(500);
ok("season seeds bought at the market: " + JSON.stringify(a.inv), a.inv.seasonSeeds === 2 && a.inv.coins === 100 - 2 * ITEMS.seasonSeeds.buy);
send(a, { t: "goto", x: 30, y: 49, action: "sow:season" }); await idle(a);
ok(`it grows into this week's plant (${crop}): ` + JSON.stringify(a.crops?.[49 * W + 30]), a.crops?.[49 * W + 30]?.type === crop);
await sleep(CROPS[crop].growMs * 0.02 + 1500);
send(a, { t: "goto", x: 30, y: 49, action: "harvest" }); await idle(a);
const prize = a.rewards.find((r) => r.why === "prize");
ok("a prize crop: " + JSON.stringify(prize), prize && prize.gives[crop] === PRIZE_EXTRA && prize.x === 30 && prize.y === 49);
const fest = eventAt(Date.now())?.kind === "harvestFest" ? 1 : 0; // during a harvest festival, one more
ok("harvested 3 + the prize + a seed back: " + JSON.stringify(a.inv), a.inv[crop] === 3 + PRIZE_EXTRA + fest && a.inv.seasonSeeds === 2 && a.stats.prize === 1);
a.ws.close(); await sleep(300); await stop();
// a ripe one for the browser (the browser doesn't know the plants grow faster in this test)
editSave(w.id, (save) => { save.crops[49 * W + 31] = { type: crop, at: Date.now() - 3_600_000 }; });
await start(env);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, name, "1234", { zoom: "1.5" });
await closeCards(p);
const line = await p.textContent("#todayLine");
ok("the season is shown under the goal: " + line, /[🌸☀️🍂❄️]/u.test(line ?? ""));
await p.click("#today"); await sleep(300);
const more = await p.textContent("#todayMore");
ok("tapped: name, days left and what season seeds grow into: " + more, more.includes("Saison-Saat") && /Frühling|Sommer|Herbst|Winter/.test(more));
await p.click("#today"); await sleep(200);
await p.screenshot({ path: OUT + "/season-now.png" });
// the second field is ripe now: harvest it from the browser, a prize crop bursts out of the field
const tap = async (x, y) => { const s = await p.evaluate(([x, y]) => window.__toScreen(x, y), [(x + 0.5) * 32, (y + 0.5) * 32]); await p.touchscreen.tap(s.x, s.y); };
await tap(31, 49); await sleep(2500);
await p.screenshot({ path: OUT + "/season-prize.png" });
const sfx = await p.evaluate(() => window.__sfx);
ok("the prize crop is celebrated (sound): " + sfx.join(","), sfx.includes("lucky"));
ok("no card for a prize crop", !(await p.isVisible("#celebrate")));
// every season once, in its own colours (the tile pictures are made when the game starts)
const looks = [];
for (const s of ["spring", "autumn", "winter"]) {
  const c2 = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
  const q = await c2.newPage(); q.on("pageerror", (e) => errs.push(e.message));
  await q.addInitScript((s) => { window.__season = s; }, s);
  await enterGame(q, name, "1234", { zoom: "1.5" });
  await closeCards(q);
  await q.evaluate(() => { window.__rain = true; }); await sleep(2500); // in winter the rain is snow
  await q.screenshot({ path: OUT + `/season-${s}.png` });
  looks.push(await q.evaluate(() => window.__season));
  await c2.close();
}
ok("each season loaded: " + looks.join(","), looks.join(",") === "spring,autumn,winter");
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
