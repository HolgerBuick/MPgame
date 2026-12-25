// Companions (bought once, seen by others, taken along and sent home) and no experience for building again what was
// just taken down.
import { sleep, ok, start, stop, api, join, send, idle, setup, editSave, dayNow, W, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
import { PET_PRICES, petCode, xpOf } from "../../shared/src/index.ts";
setup("pets");
await start();
const na = "Tier" + (Date.now() % 1000), nb = "Freund" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Zoo" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
const ida = a.you, idb = b.you;
a.ws.close(); b.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = 40; y <= 58; y++) for (let x = 24; x <= 44; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  save.positions[ida] = { x: 30.5, y: 50.5 };
  save.positions[idb] = { x: 32.5, y: 51.5 };
  save.inventories[ida] = { coins: PET_PRICES.dog + 10, wood: 20 };
  for (const id of [ida, idb]) save.stats[id] = { lvlPaid: 99, dailyDay: dayNow(), chop: 1, "goal:chop": 1 };
});
await start();
a = await join(ta, w.code); b = await join(tb, w.code);
// building the same thing again gives no experience
send(a, { t: "goto", x: 31, y: 50, action: "build:fence" }); await idle(a);
const xp = xpOf(a.stats);
for (let k = 0; k < 2; k++) {
  send(a, { t: "goto", x: 31, y: 50, action: "remove" }); await idle(a);
  send(a, { t: "goto", x: 31, y: 50, action: "build:fence" }); await idle(a);
}
ok(`no experience from building again: ${xp} -> ${xpOf(a.stats)}`, xpOf(a.stats) === xp && a.stats["build:fence"] === 3);
send(a, { t: "goto", x: 29, y: 50, action: "build:fence" }); await idle(a);
ok("a further fence counts", xpOf(a.stats) === xp + 2);
// companions
send(a, { t: "pet", v: petCode("duck") }); await sleep(400);
ok("too dear: " + a.fails.at(-1), !a.stats.pet && a.fails.includes("cantAfford"));
send(a, { t: "pet", v: petCode("dog") }); await sleep(600);
ok("bought a dog", a.stats.pet === petCode("dog") && a.inv.coins === 10);
send(a, { t: "pet", v: 99 }); await sleep(300);
ok("nonsense is ignored", a.stats.pet === petCode("dog"));
let seen = null; b.ws.on("message", (d) => { const m = JSON.parse(d); if (m.t === "state") seen = m.players.find((p) => p.id === ida); });
await sleep(500);
ok("the others see it", seen?.pet === petCode("dog"));
send(a, { t: "pet", v: 0 }); await sleep(300);
send(a, { t: "pet", v: petCode("dog") }); await sleep(300);
ok("home and back for free", a.stats.pet === petCode("dog") && a.inv.coins === 10);
a.ws.close(); b.ws.close(); await sleep(300);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234", { zoom: "2" });
await closeCards(p);
await p.addStyleTag({ content: "#side { display: none !important; }" });
await sleep(800);
await p.screenshot({ path: OUT + "/p-dog.png" });
await p.click("#menuBtn"); await sleep(300);
await p.click("#menu-look"); await sleep(300);
ok("companions in the menu", /Heimschicken/.test(await p.textContent("#sheetBody")));
await p.screenshot({ path: OUT + "/p-menu.png" });
await p.click("#sheetBody button.pet:has-text('Heimschicken')"); await sleep(500);
ok("sent home", /Mitnehmen/.test(await p.textContent("#sheetBody")));
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
