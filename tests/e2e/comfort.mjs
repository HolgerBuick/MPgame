// Comfort (protocol, API, then the phone browser): throwing something away can be undone, ideas/problems and
// browser errors reach the admins, bigger text, the map marks ripe fields and hungry animals, loading tips,
// no room left explains itself and offers the way to the market, where everything sells at once.
import { B, sleep, ok, start, stop, api, join, send, editSave, dayNow, setup, W, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
setup("comfort");
await start();
const name = "Komfort" + (Date.now() % 1000);
const tok = (await api("POST", "/api/register", { name, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Bequem" }, tok);
let a = await join(tok, w.code);
const id = a.you;
a.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = 40; y <= 56; y++) for (let x = 24; x <= 40; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  save.tiles[50 * W + 30] = 5; save.crops[50 * W + 30] = { type: "wheat", at: Date.now() - 3_600_000 }; // ripe
  save.tiles[50 * W + 35] = 5; save.crops[50 * W + 35] = { type: "wheat", at: Date.now() - 3_600_000 }; // ripe, for the full bag
  save.positions[id] = { x: 32.5, y: 48.5 };
  save.inventories[id] = { coins: 50, wood: 5, stone: 3, fish: 42 }; // 50: full (a harvest of 5 never fits)
  save.stats[id] = { lvlPaid: 99, dailyDay: dayNow(), chop: 1, "goal:chop": 1 };
});
await start();
a = await join(tok, w.code);

// ---- undo ----
send(a, { t: "drop", item: "wood", n: 5 }); await sleep(400);
ok("thrown away: " + JSON.stringify(a.inv), !a.inv.wood);
send(a, { t: "undrop" }); await sleep(400);
ok("taken back: " + JSON.stringify(a.inv), a.inv.wood === 5);
send(a, { t: "undrop" }); await sleep(300);
ok("only once", a.inv.wood === 5);
send(a, { t: "drop", item: "stone", n: 3 }); await sleep(300);
send(a, { t: "drop", item: "wood", n: 2 }); await sleep(300);
send(a, { t: "undrop" }); await sleep(400);
ok("the last throw is undone: " + JSON.stringify(a.inv), a.inv.wood === 5 && !a.inv.stone);

// ---- ideas and problems, errors ----
const fb = await api("POST", "/api/feedback", { text: "Mehr Tiere bitte! <b>", world: w.code }, tok);
ok("feedback accepted: " + JSON.stringify(fb), fb.ok === true);
ok("empty feedback refused", (await api("POST", "/api/feedback", { text: "  " }, tok)).error);
await api("POST", "/api/report", { text: "TypeError: x is undefined (game.ts:1:2)" }, tok);
await api("POST", "/api/report", { text: "TypeError: x is undefined (game.ts:1:2)" }, tok);
ok("players can't read the reports", (await api("GET", "/api/admin/reports", undefined, tok)).error);
const first = await api("POST", "/api/login", { name: "admin", password: "admin" });
const admin = (await api("POST", "/api/password", { old: "admin", password: "geheim123" }, first.token)).token;
let reports = await api("GET", "/api/admin/reports", undefined, admin);
ok("the admin reads them, newest first, the same error once: " + JSON.stringify(reports),
  reports.length === 2 && reports[0].kind === "error" && reports[1].kind === "feedback" && reports[1].name === name && reports[1].world === w.code && reports[1].text === "Mehr Tiere bitte! <b>");
a.ws.close(); await sleep(300);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, name, "1234", { zoom: "1.5" });
await closeCards(p);
ok("loading tips kept for the next start", (await p.evaluate(() => localStorage.getItem("bootTips")))?.startsWith("Tipp:"));
// undo in the backpack
await p.click("#bagBtn"); await sleep(500);
// tapped just below its edge: small buttons have a bigger tap area than they look
const bin = await p.evaluate(() => { const r = document.querySelector("#sheetBody button.drop").getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.bottom + 3 }; });
await p.touchscreen.tap(bin.x, bin.y); await sleep(600);
const tst = await p.textContent("#toasts");
ok("thrown away without a question, with an undo button: " + tst, tst.includes("🗑") && tst.includes("Rückgängig"));
await p.screenshot({ path: OUT + "/comfort-undo.png" });
await p.click("#toasts button"); await sleep(800);
ok("undone: back in the backpack", (await p.textContent("#sheetBody")).includes("Holz"));
await p.click("#sheetClose"); await sleep(300);
// the map: a yellow dot on the ripe field
await p.click("#mapBtn"); await sleep(700);
ok("the map explains its dots", (await p.textContent(".mapKey"))?.includes("reif"));
const dot = await p.evaluate(() => {
  const c = document.getElementById("mapCanvas"), g = c.getContext("2d"), s = c.width / 128;
  const d = g.getImageData(Math.round(30.5 * s), Math.round(50.5 * s), 1, 1).data;
  return [d[0], d[1], d[2]];
});
ok("a yellow dot on the ripe field: " + dot, dot[0] > 200 && dot[1] > 180 && dot[2] < 120);
await p.screenshot({ path: OUT + "/comfort-map.png" });
await p.click("#sheetClose"); await sleep(300);
// no room left: harvesting fails, the message says why and offers the way to the market
await p.evaluate(() => (window.__sfx = []));
// tap the field once the camera stands still (it glides after the figure for a while)
const tapField = async () => {
  let f = await p.evaluate(() => window.__toScreen(35.5 * 32, 50.5 * 32));
  for (let k = 0; k < 20; k++) {
    await sleep(250);
    const g = await p.evaluate(() => window.__toScreen(35.5 * 32, 50.5 * 32));
    const still = Math.hypot(g.x - f.x, g.y - f.y) < 1;
    f = g;
    if (still) break;
  }
  await p.touchscreen.tap(f.x, f.y);
};
for (let tries = 0; tries < 3 && !(await p.textContent("#toasts")).includes("Kein Platz"); tries++) {
  await tapField();
  for (let k = 0; k < 30 && !(await p.textContent("#toasts")).includes("Kein Platz"); k++) await sleep(200);
}
const full = await p.textContent("#toasts");
ok("full: how full, what helps, a market button: " + full, /Kein Platz mehr \(4\d\/50\)/.test(full) && full.includes("Lagerhaus") && (await p.isVisible("#toasts button:has-text('Zum Markt')")));
await p.screenshot({ path: OUT + "/comfort-full.png" });
await p.click("#toasts button:has-text('Zum Markt')");
// the figure walks to the market and its sheet is open: "sell everything" once standing there
const sellAll = "#sheetBody button.bigBtn:has-text('Alles verkaufen')";
for (let k = 0; k < 150 && !(await p.isEnabled(sellAll).catch(() => false)); k++) await sleep(200);
await p.click(sellAll, { timeout: 10000 });
let bag = {};
for (let k = 0; k < 30; k++) { bag = await p.evaluate(() => window.__inv()); if (bag && !bag.fish) break; await sleep(200); }
ok("walked to the market and sold the catch: " + JSON.stringify(bag), bag && !bag.fish && bag.coins > 50);
// my things: a bar for the room and what makes it
await p.click("#bagBtn"); await sleep(500);
const roomText = await p.textContent("#sheetBody");
ok("my things show the room: " + roomText.slice(0, 160), (await p.isVisible("#roomBar")) && roomText.includes("Platz belegt") && roomText.includes("🎒 50"));
await p.screenshot({ path: OUT + "/comfort-things.png" });
await p.click("#sheetClose"); await sleep(300);
// (the camera may still glide after the walk back: tap again if the first tap missed the field)
for (let tries = 0; tries < 3 && !bag?.wheat; tries++) {
  await tapField();
  for (let k = 0; k < 25 && !bag?.wheat; k++) { await sleep(200); bag = await p.evaluate(() => window.__inv()); }
}
ok("then the harvest works: " + JSON.stringify(bag), bag?.wheat > 0);
// away from the market, my things offer the way there to sell the harvest, and list only what I have
await p.click("#bagBtn"); await sleep(500);
const sellBtn = (await p.textContent("#sheetBody button.sellGoods").catch(() => "")) ?? "";
ok("my things: a button to sell at the market: " + sellBtn, sellBtn.includes("Zum Markt") && /\d+ Sachen/.test(sellBtn));
const names = await p.$$eval("#sheetBody .line .nm", (els) => els.map((e) => e.firstChild?.textContent ?? ""));
ok("only what I have is listed: " + names.join(", "), names.includes("Weizen") && !names.includes("Eisen") && !names.includes("Gold"));
// three tabs like the market: things, animals (none yet: a way to buy some), gear
await p.click("#bag-animals"); await sleep(300);
ok("animals tab: none yet, a way to the market", (await p.textContent("#sheetBody")).includes("Tiere im Markt kaufen") && !(await p.isVisible("#roomBar")));
await p.click("#bag-gear"); await sleep(300);
const gearText = await p.textContent("#sheetBody");
ok("gear tab: " + gearText.slice(gearText.indexOf("Ausrüstung"), 160), (await p.$$("#sheetBody .mrow")).length + (gearText.includes("im Markt") ? 1 : 0) > 0);
await p.click("#bag-things"); await sleep(300);
await p.click("#sheetClose"); await sleep(300);
// bigger text, and an idea sent from the menu
await p.click("#menuBtn"); await sleep(400);
await p.click("#menu-settings"); await sleep(200);
const h0 = await p.evaluate(() => document.getElementById("nav").getBoundingClientRect().height);
await p.click("#sheetBody button:has-text('Schriftgröße')"); await sleep(400);
const h1 = await p.evaluate(() => document.getElementById("nav").getBoundingClientRect().height);
ok(`bigger text: the bottom bar grows (${h0} → ${h1})`, await p.evaluate(() => document.body.classList.contains("bigText")) && h1 > h0 * 1.1);
const wide = await p.evaluate(() => Math.max(...[...document.querySelectorAll("#nav button")].map((b) => b.getBoundingClientRect().right)));
ok("still fits on the phone: " + wide, wide <= 390);
await p.click("#sheetBody summary:has-text('Idee')"); await sleep(300);
await p.fill("#sheetBody textarea", "Die Jahreszeiten sind schön"); await p.click("#sheetBody button:has-text('Senden')"); await sleep(800);
ok("thanks: " + (await p.textContent("#toasts")), (await p.textContent("#toasts")).includes("Danke"));
await p.screenshot({ path: OUT + "/comfort-big.png" });
await p.click("#sheetClose"); await sleep(300);
// an error in the page is reported
await p.evaluate(() => setTimeout(() => { throw new Error("comfort test boom"); }, 0)); await sleep(1200);
reports = await api("GET", "/api/admin/reports", undefined, admin);
ok("the idea and the browser error arrived: " + reports.map((r) => r.text.slice(0, 30)).join(" | "),
  reports.some((r) => r.kind === "feedback" && r.text === "Die Jahreszeiten sind schön") && reports.some((r) => r.kind === "error" && r.text.includes("comfort test boom")));
// the admin sees them in the admin area
const q = await (await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE" })).newPage();
await q.goto(B + "/"); await q.evaluate(() => localStorage.setItem("helpSeen2", "1")); await q.reload(); await sleep(800);
await q.fill("#name", "admin"); await q.fill("#password", "geheim123"); await q.click("#loginBtn"); await sleep(1200);
if (await q.isVisible("#adminBtn")) {
  await q.click("#adminBtn"); await sleep(600);
  await q.click("#tabReports"); await sleep(800);
  const txt = await q.textContent("#adminBody");
  ok("admin area: reports tab", txt.includes("Mehr Tiere bitte! <b>") && txt.includes("comfort test boom"));
  await q.screenshot({ path: OUT + "/comfort-admin.png" });
} else ok("admin button visible in the lobby", false);
// the language can be chosen, whatever the phone is set to (German here)
const lq = await (await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE" })).newPage();
await lq.goto(B + "/"); await sleep(800);
ok("login offers English: " + (await lq.textContent("#langBtn")), (await lq.textContent("#langBtn")) === "🌐 English" && (await lq.textContent("#registerBtn")).includes("Konto"));
await lq.click("#langBtn"); await lq.waitForLoadState(); await sleep(1200);
ok("now in English: " + (await lq.textContent("#registerBtn")), (await lq.textContent("#registerBtn")).includes("account") && (await lq.textContent("#langBtn")) === "🌐 Deutsch");
await lq.click("#langBtn"); await lq.waitForLoadState(); await sleep(1200);
ok("and back in German", (await lq.textContent("#registerBtn")).includes("Konto"));
ok("no errors in the page except the test's own" + (errs.length ? ": " + errs.join(" | ") : ""), errs.every((e) => e.includes("comfort test boom")));
await br.close(); await stop();
