// Browser: fishing from the action bar, splash sound, market orders.
import fs from "node:fs";
import { sleep, ok, start, stop, api, join, send, idle, go, findAll, near, setup, editSave, dayNow, W, B, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
const { DIR } = setup("ui");
const O = OUT;
await start();
const na = "Ida" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Hof" }, ta);
let a = await join(ta, w.code); const me = a.you;
a.ws.close(); await sleep(300); await stop();
const f = DIR + "/" + w.id + ".json"; let save = JSON.parse(fs.readFileSync(f));
save.inventories[me] = { coins: 300, wood: 12, rod: 1, fish: 2 };
// a shore spot near the middle: grass with water to the east
let spot = null, wx = 0, wy = 0;
for (let r = 0; r < 60 && !spot; r++) for (let y = 48 - r; y <= 48 + r && !spot; y++) for (let x = 32 - r; x <= 32 + r && !spot; x++) {
  if ([0, 3].includes(save.tiles[y * W + x]) && save.tiles[y * W + x + 1] === 1) { spot = { x: x + 0.5, y: y + 0.5 }; wx = x + 1; wy = y; }
}
save.positions[me] = spot;
fs.writeFileSync(f, JSON.stringify(save)); await start();
const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(B + "/"); await p.evaluate(() => { localStorage.setItem("helpSeen2", "1"); localStorage.setItem("zoom", "1.5"); localStorage.setItem("goalSmall", "1"); });
await p.reload(); await sleep(800);
await p.fill("#name", na); await p.fill("#password", "1234"); await p.click("#loginBtn"); await sleep(800);
await p.click("#worlds button"); await sleep(2500); /*__dismiss*/ for (let q = 0; q < 3; q++) { if (await p.isVisible("#celebrate")) { await p.click("#celBtn"); await sleep(900); } } await sleep(400);
await p.evaluate(() => { window.__dayTime = 0.5; window.__rain = false; window.__sfx = []; });
const tap = async (x, y) => { const s = await p.evaluate(([x, y]) => window.__toScreen(x, y), [(x + 0.5) * 32, (y + 0.5) * 32]); await p.touchscreen.tap(s.x, s.y); };
await tap(wx, wy); await sleep(700);
await p.screenshot({ path: O + "/ui-water.png" });
const btns = await p.$$eval("#actionList button", (bs) => bs.map((b) => b.textContent));
ok("water bar has Angeln: " + btns.join(" | "), btns.some((b) => b.includes("Angeln")));
await p.click("#actionList button:has-text('Angeln')");
for (let k = 0; k < 80 && !(await p.evaluate(() => window.__bite)); k++) await sleep(100); // the float tugs: ❗
await p.screenshot({ path: O + "/ui-bite.png" });
await tap(wx, wy); await sleep(1100); // reel in
await p.screenshot({ path: O + "/ui-fish.png" });
const sfx = await p.evaluate(() => window.__sfx ?? []);
ok("tug and splash sounds: " + sfx.join(","), sfx.includes("tug") && sfx.includes("splash"));
await p.click("#modeDone").catch(() => {});
await p.click("#emoteBtn"); await sleep(300);
await p.click("#emotes button >> nth=0"); await sleep(500);
await p.screenshot({ path: O + "/ui-emote.png" });
await p.click("#marketBtn"); await sleep(500);
await p.screenshot({ path: O + "/ui-market.png" });
await p.click("#tab-orders"); await sleep(400);
const orderRows = await p.$$eval(".line.order", (r) => r.length);
ok("3 orders shown", orderRows === 3);
await p.click("#mapBtn"); await sleep(700);
await p.screenshot({ path: O + "/ui-map.png" });
await p.evaluate(() => { window.__dayTime = 0.0; }); await sleep(1500);
await p.click("#mapBtn"); await sleep(500);
await p.screenshot({ path: O + "/ui-night.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
