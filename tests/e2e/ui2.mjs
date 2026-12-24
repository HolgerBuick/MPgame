// Browser: animals in a pen, collecting milk, cooking in the kitchen, market, rain, menu.
import fs from "node:fs";
import { sleep, ok, start, stop, api, join, send, idle, go, findAll, near, setup, editSave, dayNow, W, B, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
const { DIR } = setup("ui2");
const O = OUT;
await start();
const na = "Ida" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Hof" }, ta);
let a = await join(ta, w.code); const me = a.you;
a.ws.close(); await sleep(300); await stop();
const f = DIR + "/" + w.id + ".json"; let save = JSON.parse(fs.readFileSync(f));
save.inventories[me] = { coins: 300, wood: 12, wheat: 9, egg: 3, milk: 2, fish: 2, carrot: 2, pumpkin: 1, bread: 2 };
save.stats[me] = { chop: 10, harvest: 10, order: 2, lvlPaid: 99, dailyDay: Math.floor((Date.now() + 3600000) / 86400000) };
save.positions[me] = { x: 31.5, y: 49.5 };
const put = (x, y, t) => { save.tiles[y * W + x] = t; save.builtBy[y * W + x] = me; };
for (let x = 26; x <= 31; x++) { put(x, 51, 6); put(x, 56, 6); } for (let y = 52; y <= 55; y++) { put(26, y, 6); put(31, y, 6); } put(28, 51, 10);
for (let x = 27; x <= 30; x++) for (let y = 52; y <= 55; y++) { save.tiles[y * W + x] = 0; delete save.builtBy[y * W + x]; }
for (let y = 44; y <= 58; y++) for (let x = 24; x <= 36; x++) if (save.tiles[y * W + x] !== 0) { save.tiles[y * W + x] = 0; delete save.builtBy[y * W + x]; } // clear the yard
for (let x = 26; x <= 31; x++) { put(x, 51, 6); put(x, 56, 6); } for (let y = 52; y <= 55; y++) { put(26, y, 6); put(31, y, 6); } put(28, 51, 10);
put(33, 48, 18);
const now = Date.now();
save.animals = [
  { id: 1, owner: me, kind: "chicken", x: 27.6, y: 52.6, readyAt: now - 1000, follow: false, hx: 27, hy: 52 },
  { id: 2, owner: me, kind: "chicken", x: 29.4, y: 53.5, readyAt: null, follow: false, hx: 29, hy: 53 },
  { id: 3, owner: me, kind: "sheep", x: 28.5, y: 54.5, readyAt: now + 60000, follow: false, hx: 28, hy: 54 },
  { id: 4, owner: me, kind: "cow", x: 30.2, y: 52.8, readyAt: now - 5000, follow: false, hx: 30, hy: 52 },
];
save.nextAnimal = 5;
fs.writeFileSync(f, JSON.stringify(save)); await start();
const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const frames = [];
p.on("websocket", (ws) => { ws.on("framesent", (f) => { if (!String(f.payload).includes('"input"')) frames.push("> " + f.payload); }); ws.on("framereceived", (f) => { const t = String(f.payload); if (t.includes('"animals"')) { frames.push("< cow " + JSON.stringify(JSON.parse(t).list.find((a) => a.id === 4))); return; } if (t.includes('"state"')) { const m = JSON.parse(t); frames.push("< me " + JSON.stringify(m.players[0])); return; } frames.push("< " + t.slice(0, 200)); }); }); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(B + "/"); await p.evaluate(() => { localStorage.setItem("helpSeen2", "1"); localStorage.setItem("zoom", "1.2"); localStorage.setItem("goalSmall", "1"); });
await p.reload(); await sleep(800);
await p.fill("#name", na); await p.fill("#password", "1234"); await p.click("#loginBtn"); await sleep(800);
await p.click("#worlds button"); await sleep(2500); /*__dismiss*/ for (let q = 0; q < 3; q++) { if (await p.isVisible("#celebrate")) { await p.click("#celBtn"); await sleep(900); } } await sleep(400);
await p.evaluate(() => { window.__dayTime = 0.5; window.__rain = false; window.__sfx = []; });
await p.addStyleTag({ content: "#side { display: none !important; }" });
const tap = async (x, y) => { const s = await p.evaluate(([x, y]) => window.__toScreen(x, y), [(x + 0.5) * 32, (y + 0.5) * 32]); await p.touchscreen.tap(s.x, s.y); };
await sleep(1500);
await p.screenshot({ path: O + "/f-farm.png" });
const animalAt = async (id) => p.evaluate((id) => 0, id);
// tap the cow (id 4): its position from the screen hook isn't known; use the saved home
const tapAt = async (wx, wy) => { const s = await p.evaluate(([x, y]) => window.__toScreen(x, y), [wx * 32, wy * 32]); await p.touchscreen.tap(s.x, s.y); };
const cow = (await p.evaluate(() => window.__animals())).find((a) => a.kind === "cow");
await tapAt(cow.x, cow.y - 0.4); await sleep(700);
await p.screenshot({ path: O + "/f-cow.png" });
const title = await p.textContent("#actionsTitle");
ok("cow bar: " + title, /Kuh/.test(title));
await p.click("#actionList button:has-text('Einsammeln')"); await sleep(700); await p.screenshot({ path: O + '/f-collect.png' }); console.log('toast', await p.textContent('#toasts'), await p.isVisible('#toasts')); await sleep(2800);
const inv = await p.textContent("#chips");
const sfx = await p.evaluate(() => window.__sfx);
ok("moo on tap: " + sfx.join(","), sfx.includes("moo"));
console.log(frames.slice(-12).join("\n"));
// one milk: 31/50 – or 32 when a lucky find came along (it is random)
const chips = await p.textContent("#chips"); ok("milk collected: " + chips, sfx.includes("lucky") ? /3[12]\/50/.test(chips) : /31\/50/.test(chips));
await p.click("#actionsClose").catch(() => {}); await sleep(3500);
await tap(33, 48); await sleep(700);
await p.screenshot({ path: O + "/f-kitchen.png" });
const kb = await p.$$eval("#actionList button", (bs) => bs.map((b) => b.textContent));
ok("kitchen recipes: " + kb.join(" | "), kb.some((x) => x.includes("Brot")) && kb.some((x) => x.includes("Käse")));
await p.click("#actionList button:has-text('Käse')"); await sleep(3000);
await p.screenshot({ path: O + "/f-cooked.png" });
await p.click("#actionsClose").catch(() => {});
await p.click("#marketBtn"); await sleep(500);
await p.click("#tab-buy"); await sleep(300);
await p.evaluate(() => { const b = document.getElementById("sheetBody"); const h = [...b.querySelectorAll("h4")].find((x) => x.textContent.includes("Tiere")); h?.scrollIntoView(); });
await sleep(300); await p.screenshot({ path: O + "/f-market.png" });
await p.click("#marketBtn"); await sleep(300);
await p.evaluate(() => { window.__rain = true; }); await sleep(4000);
await p.screenshot({ path: O + "/f-rain.png" });
await p.click("#menuBtn"); await sleep(500);
await p.screenshot({ path: O + "/f-menu.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
