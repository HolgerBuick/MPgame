// Browser: the first minutes of a new player — the arrow to the first goal, the daily gift only after the first
// goal, a quick first crop, the "welcome back" card with "harvest all", tap feedback, "less motion".
import { sleep, ok, start, stop, api, join, send, idle, setup, editSave, W, B, OUT, chromium, enterGame } from "./lib.mjs";
setup("start");
await start();
const na = "Neu" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: "Bo" + (Date.now() % 1000), password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Anfang" }, ta);
let a = await join(ta, w.code); const me = a.you;
let b = await join(tb, w.code); const you = b.you;
a.ws.close(); b.ws.close(); await sleep(300); await stop();
const now = Date.now();
editSave(w.id, (save) => {
  for (let y = 40; y <= 60; y++) for (let x = 20; x <= 44; x++) if (save.tiles[y * W + x] !== 13) { save.tiles[y * W + x] = 0; delete save.builtBy[y * W + x]; delete save.crops[y * W + x]; }
  save.tiles[49 * W + 34] = 4; // the tree the arrow should point at
  save.tiles[47 * W + 33] = 5; // a field for the second player's very first sowing
  save.positions[me] = { x: 31.5, y: 50.5 };
  save.positions[you] = { x: 33.5, y: 48.5 };
  save.inventories[me] = { coins: 20 };
  save.inventories[you] = { seeds: 2 };
  save.stats[me] = {}; save.stats[you] = {};
  for (const [x, y] of [[29, 52], [30, 52]]) { save.tiles[y * W + x] = 5; save.crops[y * W + x] = { type: "wheat", at: now - 3_600_000 }; }
});
await start();
// the first crop of someone who never harvested is ripe in half a minute
b = await join(tb, w.code);
send(b, { t: "goto", x: 33, y: 47, action: "sow:wheat" }); await idle(b);
const c = b.crops?.[47 * W + 33];
ok("first crop ripe soon: " + JSON.stringify(c), !!c && Date.now() - c.at > 240_000 - 30_000 - 10_000);
b.ws.close();

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
// a phone that was never asked about notifications (headless Chromium always says "denied", and the game won't ask)
await ctx.addInitScript(() => Object.defineProperty(Notification, "permission", { get: () => "default" }));
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(B + "/");
await p.evaluate(([code, t]) => localStorage.setItem("seen:" + code, String(t)), [w.code, now - 3 * 3_600_000]);
await enterGame(p, na, "1234", { zoom: "1.3" });
await p.addStyleTag({ content: "#side { display: none !important; }" });
await sleep(1200);
const title = async () => (await p.isVisible("#celebrate")) ? await p.textContent("#celTitle") : "";
ok("welcome back card: " + await title() + " / " + await p.textContent("#celSub"), /Willkommen zurück/.test(await title()) && /3 Std/.test(await p.textContent("#celSub")));
await p.screenshot({ path: OUT + "/s-welcome.png" });
ok("button harvests all: " + await p.textContent("#celBtn"), /Alles ernten \(2\)/.test(await p.textContent("#celBtn")));
await p.click("#celBtn"); await sleep(4000);
let sfx = await p.evaluate(() => window.__sfx);
ok("both harvested: " + sfx.join(","), sfx.filter((s) => s === "harvest" || s === "lucky").length >= 2); // a lucky find sounds instead
ok("no daily gift yet for a brand-new player", !/Tagesgeschenk/.test(await title()));
ok("something was waiting: once, the game offers reminders: " + await p.textContent("#toasts"), (await p.textContent("#toasts")).includes("Bescheid sagen")
  && await p.evaluate(() => localStorage.getItem("remindAsked") === "1"));
const hint = await p.evaluate(() => window.__hint);
ok("arrow points at the tree: " + JSON.stringify(hint), hint?.x === 34 && hint?.y === 49);
await p.screenshot({ path: OUT + "/s-arrow.png" });
// chop it: a tap answers with a ring and a click, the tree falls
await p.evaluate(() => { window.__sfx = []; });
const s = await p.evaluate(([x, y]) => window.__toScreen(x, y), [34.5 * 32, 49.5 * 32]);
await p.touchscreen.tap(s.x, s.y);
for (let k = 0; k < 40 && !(await p.evaluate(() => window.__sfx.includes("fall"))); k++) await sleep(100);
await sleep(300); await p.screenshot({ path: OUT + "/s-fall.png" }); // the tree half-way down
await sleep(3000);
sfx = await p.evaluate(() => window.__sfx);
ok("tap, chop and fall heard: " + sfx.join(","), sfx.includes("tap") && sfx.includes("chop") && sfx.includes("fall"));
ok("goal glows", /claim/.test(await p.getAttribute("#goal", "class")));
await p.click("#goal"); await sleep(900);
ok("goal card: " + await title(), /Ziel geschafft/.test(await title()));
await p.click("#celBtn"); await sleep(900);
ok("then the daily gift: " + await title(), /Tagesgeschenk/.test(await title()));
await p.click("#celBtn"); await sleep(900); await p.click("#celBtn"); await sleep(900);
ok("arrow moved on to the next goal (a rock, or none nearby)", JSON.stringify(await p.evaluate(() => window.__hint)) !== JSON.stringify(hint));
// less motion
await p.click("#menuBtn"); await sleep(400);
await p.click("#menu-settings"); await sleep(200);
await p.click("#sheetBody button:has-text('Weniger Bewegung')"); await sleep(300);
ok("less motion switched on", await p.evaluate(() => document.body.classList.contains("calm")));
await p.screenshot({ path: OUT + "/s-menu.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
