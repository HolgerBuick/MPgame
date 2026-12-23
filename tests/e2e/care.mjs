// Tending (protocol, then the phone browser): a watering can makes growing crops ripe a quarter sooner (once per
// crop); the admin area shows anonymous numbers; the small effects get fewer on a slow phone.
import { B, sleep, ok, start, stop, api, join, send, idle, editSave, dayNow, setup, W, OUT, chromium, enterGame, closeCards, tapStill } from "./lib.mjs";
import { CROPS, CRAFTS, WATER_SAVE, isRaining } from "../../shared/src/index.ts";
setup("care");
await start();
const name = "Gärtner" + (Date.now() % 1000);
const tok = (await api("POST", "/api/register", { name, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Garten" }, tok);
let a = await join(tok, w.code);
const id = a.you;
a.ws.close(); await sleep(300); await stop();
const now0 = Date.now();
editSave(w.id, (save) => {
  for (let y = 40; y <= 56; y++) for (let x = 24; x <= 40; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  for (let x = 30; x <= 33; x++) { save.tiles[49 * W + x] = 5; save.crops[49 * W + x] = { type: "carrot", at: now0 }; } // growing
  save.positions[id] = { x: 34.5, y: 47.5 }; // next to the market (34, 46)
  save.inventories[id] = { coins: 100, iron: 2 };
  save.stats[id] = { lvlPaid: 99, dailyDay: dayNow(), chop: 1, "goal:chop": 1, "goal:mine": 1 };
});
await start();
a = await join(tok, w.code);
// the weather is the real one: when it rains, the rain waters the fields by itself (checked instead of the can)
const wet0 = isRaining(Date.now());
send(a, { t: "goto", x: 30, y: 49, action: "water" }); await idle(a);
ok("no can, no watering: " + a.fails, wet0 || a.fails.includes("needCan"));
send(a, { t: "goto", x: 34, y: 47 }); await idle(a); // back to the market's workshop
send(a, { t: "craft", item: "can" }); await sleep(400);
ok("a watering can from the workshop: " + JSON.stringify(a.inv), a.inv.can === 1 && !a.inv.iron && CRAFTS.can.iron === 2);
send(a, { t: "goto", x: 30, y: 49, action: "water" }); await idle(a);
const c = a.crops?.[49 * W + 30];
ok("watered: ripe a quarter sooner " + JSON.stringify(c), c?.wet && Math.abs(c.at - (now0 - WATER_SAVE * CROPS.carrot.growMs)) < 5);
ok("it counts: " + a.stats.water, a.stats.water === 1 || (isRaining(Date.now()) && !a.stats.water));
a.fails = [];
send(a, { t: "goto", x: 30, y: 49, action: "water" }); await idle(a);
ok("once is enough: " + a.crops?.[49 * W + 30]?.at, a.crops?.[49 * W + 30]?.at === c.at);
a.ws.close(); await sleep(300);

// admin numbers
const first = await api("POST", "/api/login", { name: "admin", password: "admin" });
const admin = (await api("POST", "/api/password", { old: "admin", password: "geheim123" }, first.token)).token;
const n = await api("GET", "/api/admin/numbers", undefined, admin);
ok("numbers: " + JSON.stringify(n), n.players === 2 && n.worlds === 1 && n.islands === 1 && n.totals.water === a.stats.water && n.stuck[0][0] === 3);
ok("players can't read them", (await api("GET", "/api/admin/numbers", undefined, tok)).error);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, name, "1234", { zoom: "1.5" });
await closeCards(p);
const tap = async (x, y) => { const s = await p.evaluate(([x, y]) => window.__toScreen(x, y), [(x + 0.5) * 32, (y + 0.5) * 32]); await p.touchscreen.tap(s.x, s.y); };
let sfx = [];
for (let tries = 0; tries < 3 && !sfx.includes("splash"); tries++) { // (tapped again if the gliding camera made it miss)
  await tapStill(p, 31, 49);
  for (let k = 0; k < 15 && !sfx.includes("splash"); k++) { await sleep(200); sfx = await p.evaluate(() => window.__sfx); }
  if (isRaining(Date.now())) break;
}
if (isRaining(Date.now())) {
  const wetNow = await p.evaluate(() => window.__crop?.(31, 49)?.wet);
  ok("raining: the rain watered the field by itself: " + wetNow, wetNow === true);
} else ok("a tap on a growing field waters it (splash): " + sfx.join(","), sfx.includes("splash"));
await tap(32, 49); await sleep(2500);
await p.screenshot({ path: OUT + "/care-water.png" });
// a slow phone (every frame takes 50 ms more): fewer small effects
await p.evaluate(() => { window.__busy = true; const spin = () => { const t = performance.now(); while (performance.now() - t < 50); if (window.__busy) requestAnimationFrame(spin); }; requestAnimationFrame(spin); });
let q = 1;
for (let k = 0; k < 20 && q >= 1; k++) { await sleep(1000); q = await p.evaluate(() => window.__quality ?? 1); }
await p.evaluate(() => { window.__busy = false; });
ok("slow phone: fewer effects (quality " + q + ")", q < 1);
// the admin area
const ap = await (await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 })).newPage();
await ap.goto(B + "/"); await ap.evaluate(() => localStorage.setItem("helpSeen2", "1")); await ap.reload(); await sleep(800);
await ap.fill("#name", "admin"); await ap.fill("#password", "geheim123"); await ap.click("#loginBtn"); await sleep(1200);
await ap.click("#adminBtn"); await sleep(600); await ap.click("#tabNumbers"); await sleep(800);
const txt = await ap.textContent("#adminBody");
ok("admin: numbers tab: " + txt.slice(0, 120), txt.includes("2 Spieler") && txt.includes("Ziel 3: ") && /\d-mal gegossen/.test(txt));
const tabs = await ap.evaluate(() => Math.max(...[...document.querySelectorAll(".tabs button")].map((b) => b.getBoundingClientRect().right)));
ok("four tabs fit on the phone: " + tabs, tabs <= 390);
await ap.screenshot({ path: OUT + "/care-numbers.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
