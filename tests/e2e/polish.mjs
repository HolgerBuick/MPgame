// Polish: back to the start when walled in, and carrying on after the server restarts (the page reconnects by itself).
import { sleep, ok, start, stop, api, join, send, setup, editSave, dayNow, W, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
setup("polish");
await start();
const na = "Heim" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Feinschliff" }, ta);
let a = await join(ta, w.code); const me = a.you;
a.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  // walled in by someone else's fence, away from the start
  for (let y = 38; y <= 46; y++) for (let x = 20; x <= 28; x++) { const i = y * W + x; save.tiles[i] = 0; delete save.crops[i]; }
  for (let y = 40; y <= 44; y++) for (let x = 22; x <= 26; x++) {
    if (x === 22 || x === 26 || y === 40 || y === 44) { save.tiles[y * W + x] = 6; save.builtBy[y * W + x] = "someoneElse"; }
  }
  save.positions[me] = { x: 24.5, y: 42.5 };
  save.stats[me] = { lvlPaid: 99, dailyDay: dayNow(), chop: 1, "goal:chop": 1 };
});
await start();
a = await join(ta, w.code); await sleep(300);
send(a, { t: "goto", x: 30, y: 48, action: null }); await sleep(1500);
ok("walled in: can't get out " + JSON.stringify(a.me), Math.floor(a.me.x) === 24 && Math.floor(a.me.y) === 42);
send(a, { t: "home" }); await sleep(600);
ok("back at the start: " + JSON.stringify(a.me), Math.abs(a.me.x - 32.5) < 3 && Math.abs(a.me.y - 48.5) < 3);
a.ws.close(); await sleep(300);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234");
await closeCards(p);
ok("in the game", await p.isVisible("#hud"));
await stop(); await sleep(1500); // the server restarts (e.g. an update)
ok("'reconnecting' shows: " + await p.textContent("#reconnect"), await p.isVisible("#reconnect"));
await p.screenshot({ path: OUT + "/p-reconnect.png" });
await start(); await sleep(5000);
ok("back without the lobby", await p.isVisible("#hud") && !(await p.isVisible("#reconnect")) && !(await p.isVisible("#lobby")));
const pos = await p.evaluate(() => window.__me?.());
ok("the figure is there again: " + JSON.stringify(pos), !!pos && Math.abs(pos.x - 32.5) < 3);
// the menu's way home
await p.click("#menuBtn"); await sleep(400);
ok("menu has 'back to the start'", await p.isVisible("#sheetBody button:has-text('Zurück zum Start')"));
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
