// Whose is what (protocol, then the phone browser): a world remembers its members' names, so the builder of a fence
// is named while they are away; a finger held on the map says what a thing is and whose; a thin edge in the
// builder's colour marks who built what; deleting an account forgets the name.
import { B, sleep, ok, start, stop, api, join, send, editSave, dayNow, setup, W, OUT, chromium, enterGame } from "./lib.mjs";
setup("whose");
await start();
const na = "Anna" + (Date.now() % 1000), nb = "Ben" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Wessen" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
const ida = a.you, idb = b.you;
a.ws.close(); b.ws.close(); await sleep(300); await stop();
let names;
editSave(w.id, (save) => {
  names = save.names;
  for (let y = 40; y <= 56; y++) for (let x = 24; x <= 42; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  for (const x of [30, 31, 32]) { save.tiles[50 * W + x] = x === 32 ? 10 : 6; save.builtBy[50 * W + x] = idb; } // Ben's fence and gate
  for (const x of [30, 31, 32]) { save.tiles[52 * W + x] = 9; save.builtBy[52 * W + x] = ida; } // Anna's path
  save.tiles[47 * W + 33] = 4; // a tree
  save.positions[ida] = { x: 31.5, y: 48.5 };
  save.inventories[ida] = { coins: 50 };
  for (const id of [ida, idb]) save.stats[id] = { lvlPaid: 99, dailyDay: dayNow() };
});
ok("the save keeps both names: " + JSON.stringify(names), names?.[ida] === na && names?.[idb] === nb);
await start();
a = await join(ta, w.code); // Ben is away
ok("the welcome names the builders, also those away: " + JSON.stringify(a.owners), a.owners?.[idb]?.name === nb && a.owners?.[ida]?.name === na);
send(a, { t: "goto", x: 31, y: 50, action: "remove" }); await sleep(1500);
ok("Ben's fence stays Ben's: " + a.fails.join(","), a.fails.includes("notYours") && a.tiles[50 * W + 31] === 6);
a.ws.close(); await sleep(300);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234", { zoom: "2" });
await sleep(800);
const cdp = await ctx.newCDPSession(p);
const at = (x, y) => p.evaluate(([x, y]) => window.__toScreen((x + 0.5) * 32, (y + 0.5) * 32), [x, y]);
/** a finger held on a tile for a while, then lifted */
const hold = async (x, y, ms = 900) => {
  const s = await at(x, y);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: s.x, y: s.y }] });
  await sleep(ms);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(400);
};
const toasts = () => p.textContent("#toasts");
const before = await p.evaluate(() => window.__me());
await hold(31, 50);
let tx = await toasts();
ok("held on Ben's fence: what it is and whose: " + tx, tx.includes("Zaun") && tx.includes("Tor") && tx.includes(`gehört ${nb}`));
await p.screenshot({ path: OUT + "/whose-hold.png" });
await sleep(1500);
const after = await p.evaluate(() => window.__me());
ok("holding is no tap: the figure stayed", Math.hypot(after.x - before.x, after.y - before.y) < 0.05);
await hold(31, 52);
tx = await toasts();
ok("held on my path: mine: " + tx, tx.includes("Steinweg") && tx.includes("gehört dir"));
await hold(33, 47);
tx = await toasts();
ok("held on a tree: what it gives: " + tx, tx.includes("Baum") && tx.includes("Holz"));
// tapped (not held): Ben's fence names Ben
const s = await at(31, 50); await p.touchscreen.tap(s.x, s.y); await sleep(800);
tx = await toasts();
ok("tapped on Ben's fence: " + tx, tx.includes(`Das hat ${nb} gebaut`));
// the edges in the builders' colours (looked at in the picture)
await p.screenshot({ path: OUT + "/whose-edges.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close();

// deleting Ben's account forgets his name in the world
const first = await api("POST", "/api/login", { name: "admin", password: "admin" });
const admin = (await api("POST", "/api/password", { old: "admin", password: "geheim123" }, first.token)).token;
await api("DELETE", "/api/admin/users/" + idb, undefined, admin);
await sleep(500); await stop();
editSave(w.id, (save) => { names = save.names; });
ok("Ben's name is gone with his account: " + JSON.stringify(names), names?.[ida] === na && !names?.[idb]);
