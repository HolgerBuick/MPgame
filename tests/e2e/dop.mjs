// Browser: daily gift, goal reward, level-up card, flying loot, the "Ready" button, market tabs, help.
import fs from "node:fs";
import { sleep, ok, start, stop, api, join, send, idle, go, findAll, near, setup, editSave, dayNow, W, B, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
const { DIR } = setup("dop");
const O = OUT;
await start();
const na = "Mia" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Hof" }, ta);
let a = await join(ta, w.code); const me = a.you;
a.ws.close(); await sleep(300); await stop();
const f = DIR + "/" + w.id + ".json"; let save = JSON.parse(fs.readFileSync(f));
save.inventories[me] = { coins: 120, wood: 4, stone: 3, egg: 2 };
save.stats[me] = { chop: 19, lvlPaid: 1 };
save.positions[me] = { x: 32.5, y: 49.5 };
for (let y = 44; y <= 56; y++) for (let x = 26; x <= 40; x++) { save.tiles[y * W + x] = 0; delete save.builtBy[y * W + x]; }
const put = (x, y, t) => { save.tiles[y * W + x] = t; };
put(34, 49, 4); put(35, 48, 4); put(30, 48, 4);
const now = Date.now();
for (const [x, y] of [[30, 51], [31, 51], [32, 51], [30, 52], [31, 52]]) { put(x, y, 5); save.crops[y * W + x] = { type: "wheat", at: now - 3600000 }; }
fs.writeFileSync(f, JSON.stringify(save)); await start();
const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(B + "/"); await p.evaluate(() => { localStorage.setItem("helpSeen2", "1"); localStorage.setItem("zoom", "1.3"); });
await p.reload(); await sleep(800);
await p.fill("#name", na); await p.fill("#password", "1234"); await p.click("#loginBtn"); await sleep(800);
await p.click("#worlds button"); await sleep(2500);
await p.evaluate(() => { window.__dayTime = 0.5; window.__rain = false; window.__sfx = []; });
await p.addStyleTag({ content: "#side { display: none !important; }" });
const tap = async (x, y) => { const s = await p.evaluate(([x, y]) => window.__toScreen(x, y), [(x + 0.5) * 32, (y + 0.5) * 32]); await p.touchscreen.tap(s.x, s.y); };
ok("daily card shown", await p.isVisible("#celebrate") && /Tagesgeschenk/.test(await p.textContent("#celTitle")));
await p.screenshot({ path: O + "/d-daily.png" });
const coins0 = await p.textContent("#cCoins");
await p.click("#celBtn"); await sleep(900);
ok("daily opened: " + await p.textContent("#celTitle") + " " + await p.textContent("#celGives"), /Tag 1/.test(await p.textContent("#celTitle")));
await p.screenshot({ path: O + "/d-dailyopen.png" });
await p.click("#celBtn"); await sleep(1200);
ok("card closed", !(await p.isVisible("#celebrate")));
ok("coins counted up: " + coins0 + " -> " + await p.textContent("#cCoins"), /140/.test(await p.textContent("#cCoins")));
const goalCls = await p.getAttribute("#goal", "class");
ok("goal glows: " + await p.textContent("#goalTitle"), /claim/.test(goalCls));
await p.screenshot({ path: O + "/d-goal.png" });
await p.click("#goal"); await sleep(900);
ok("goal reward card: " + await p.textContent("#celGives"), /Ziel geschafft/.test(await p.textContent("#celTitle")));
await p.click("#celBtn"); await sleep(600);
ok("next goal shown: " + await p.textContent("#goalTitle"), /Ziel 2/.test(await p.textContent("#goalTitle")));
ok("ready pill: " + await p.textContent("#readyBtn"), await p.isVisible("#readyBtn"));
await tap(34, 49); await sleep(600);
await p.click("#actionList button:has-text('Fällen')").catch(async () => { const b = await p.$$eval("#actionList button", (bs) => bs.map((x) => x.textContent)); console.log("buttons", b); });
await sleep(1500);
await p.screenshot({ path: O + "/d-fly.png" });
await sleep(1500);
ok("level-up card: " + await p.textContent("#celTitle") + " " + await p.textContent("#celGives"), await p.isVisible("#celebrate") && /Stufe 2/.test(await p.textContent("#celTitle")));
await p.screenshot({ path: O + "/d-level.png" });
await p.click("#celBtn"); await sleep(500);
await p.click("#modeDone").catch(() => {});
// ready: one tap harvests the nearest
await p.evaluate(() => { window.__sfx = []; });
let shot = false;
for (let k = 0; k < 5; k++) {
  await p.click("#readyBtn").catch(() => {});
  for (let q = 0; q < 7; q++) { await sleep(200); if (!shot && await p.$$eval("#fx .flyer", (f) => f.length) >= 2) { shot = true; await p.screenshot({ path: O + "/d-fly.png" }); } }
}
ok("saw things flying", shot);
await p.screenshot({ path: O + "/d-combo.png" });
const sfx = await p.evaluate(() => window.__sfx);
ok("harvested via ready: " + sfx.join(","), sfx.filter((x) => x === "harvest").length >= 3);
ok("ready pill gone", !(await p.isVisible("#readyBtn")));
await p.click("#marketBtn"); await sleep(500);
await p.screenshot({ path: O + "/d-market.png" });
await p.click(".mtabs button >> nth=2"); await sleep(300);
await p.screenshot({ path: O + "/d-market2.png" });
await p.click("#marketBtn"); await sleep(300);
await p.click("#menuBtn"); await sleep(400);
await p.click("#menu-settings"); await sleep(200);
await p.click("details.help >> nth=0"); await sleep(300);
await p.screenshot({ path: O + "/d-menu.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
