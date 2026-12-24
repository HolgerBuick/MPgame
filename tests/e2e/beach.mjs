// The beach (protocol, then the phone browser): finds wash up by themselves, one tap picks them up, a message in a
// bottle never comes twice, only the map's owner digs up the chest, and the ✖ shows on the island.
import { sleep, ok, start, stop, api, join, send, editSave, dayNow, setup, W, OUT, chromium, enterGame } from "./lib.mjs";
import { TREASURE_MIN_DIST } from "../../shared/src/index.ts";
setup("beach");
await start();
const na = "Finder" + (Date.now() % 1000), nb = "Taucher" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Strand" }, ta);
let a = await join(ta, w.code);
const ida = a.you;
const lying = (s) => s.tiles.filter((t) => t === 29).length;
for (let k = 0; k < 80 && !lying(a); k++) await sleep(100);
ok(`something washed up when the first player came: ${lying(a)}`, lying(a) >= 1);
let b = await join(tb, w.code);
const idb = b.you;
a.ws.close(); b.ws.close(); await sleep(300); await stop();

// a beach of our own: grass, then a line of sand along the water with five finds on it
const spot = 50 * W + 36; // a's treasure
editSave(w.id, (save) => {
  for (let i = 0; i < save.tiles.length; i++) if (save.tiles[i] === 29) save.tiles[i] = 3; // only ours
  for (let y = 40; y <= 58; y++) for (let x = 24; x <= 42; x++) {
    const i = y * W + x;
    if (save.tiles[i] === 13) continue;
    save.tiles[i] = y >= 56 ? 1 : y === 55 ? 3 : 0; delete save.crops[i]; delete save.builtBy[i];
  }
  for (const x of [28, 30, 32, 34, 36]) save.tiles[55 * W + x] = 29;
  save.positions[ida] = { x: 30.5, y: 52.5 };
  save.positions[idb] = { x: 33.5, y: 52.5 };
  save.inventories[ida] = { coins: 100 };
  save.inventories[idb] = { coins: 100 };
  save.stats[ida] = { lvlPaid: 99, dailyDay: dayNow(), harvest: 1, treasureAt: spot };
  save.stats[idb] = { lvlPaid: 99, dailyDay: dayNow(), harvest: 1 };
});
await start();
a = await join(ta, w.code); b = await join(tb, w.code);
// a already has a map: picking things up never brings a second one
for (const x of [28, 30]) {
  send(a, { t: "goto", x, y: 55, action: "beach" }); for (let k = 0; k < 40 && a.tiles[55 * W + x] === 29; k++) await sleep(100);
}
await sleep(300);
ok(`picked up two finds: ${JSON.stringify(a.rewards.map((r) => [r.why, r.gives]))}`, a.tiles[55 * W + 28] === 3 && a.tiles[55 * W + 30] === 3 && a.stats.beach === 2);
// (a find can also fill the album page or today's task: those rewards are coins and come on top)
ok("no second map while one is waiting", !a.rewards.some((r) => r.why === "bottle") && a.rewards.filter((r) => r.why === "beach").length === 2 && a.stats.treasureAt === spot);
const got = a.rewards.filter((r) => r.why === "beach").reduce((s, r) => s + Object.entries(r.gives).filter(([k]) => k !== "coins").reduce((x, [, n]) => x + n, 0), 0);
ok("the finds are in the things", Object.entries(a.inv).filter(([k]) => k !== "coins").reduce((s, [, n]) => s + n, 0) === got);
// b picks up the other three: each is a find or a message in a bottle with a far-away spot
for (const x of [32, 34, 36]) {
  send(b, { t: "goto", x, y: 55, action: "beach" }); for (let k = 0; k < 40 && b.tiles[55 * W + x] === 29; k++) await sleep(100);
}
await sleep(300);
const bottle = b.rewards.find((r) => r.why === "bottle");
ok(`b: ${b.rewards.map((r) => r.why).join(",")}${bottle ? ` – a map to ${bottle.x},${bottle.y}` : ""}`, b.stats.beach === 3
  && b.rewards.filter((r) => r.why === "beach" || r.why === "bottle").length === 3
  && (!bottle || (b.stats.treasureAt === bottle.y * W + bottle.x && Math.hypot(bottle.x - 34, bottle.y - 55) >= TREASURE_MIN_DIST - 2)));
// digging: not at somebody else's spot, and only the map's owner finds the chest
send(b, { t: "goto", x: 36, y: 50, action: "dig" }); await sleep(2000);
ok("b finds nothing at a's spot", !b.rewards.some((r) => r.why === "treasure"));
const coins = a.inv.coins;
send(a, { t: "goto", x: 36, y: 50, action: "dig" }); for (let k = 0; k < 40 && !a.rewards.some((r) => r.why === "treasure"); k++) await sleep(100);
await sleep(300);
const chest = a.rewards.find((r) => r.why === "treasure");
ok(`a digs up the chest: ${JSON.stringify(chest?.gives)}`, !!chest && a.inv.coins >= coins + 120 && a.inv.gold >= 1);
ok("the map is used up, the dig counted", a.stats.treasureAt === undefined && a.stats.treasure === 1);
ok("the world hears about it", (b.news ?? []).some((n) => n.k === "treasure" && n.id === ida));
a.ws.close(); b.ws.close(); await sleep(300); await stop();

// the browser: a find on the sand, the ✖ on the grass; tapping the ✖ digs
editSave(w.id, (save) => {
  save.stats[ida].treasureAt = 50 * W + 33;
  Object.assign(save.stats[ida], { "page:beach": 1, "seen:shell": 1, "seen:coral": 1 }); // no album card in the way
  save.tiles[55 * W + 31] = 29;
  save.positions[ida] = { x: 30.5, y: 51.5 };
});
await start();
const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234", { zoom: "2" });
await sleep(1500);
await p.screenshot({ path: OUT + "/beach-island.png" });
const at = (x, y) => p.evaluate(([x, y]) => window.__toScreen((x + 0.5) * 32, (y + 0.5) * 32), [x, y]);
let s = await at(31, 55); await p.touchscreen.tap(s.x, s.y);
for (let k = 0; k < 40 && (await p.evaluate(() => window.__tile?.(31, 55))) === 29; k++) await sleep(100);
await sleep(800);
ok("picked up with one tap", (await p.evaluate(() => window.__tile?.(31, 55))) === 3);
s = await at(33, 50); await p.touchscreen.tap(s.x, s.y);
for (let k = 0; k < 40 && !(await p.isVisible("#celebrate")); k++) await sleep(150);
await sleep(600);
await p.screenshot({ path: OUT + "/beach-chest.png" });
const title = await p.textContent("#celTitle").catch(() => "");
ok("tapping the ✖ digs up the chest: " + title, title.includes("Schatz"));
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
