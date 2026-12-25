// The server restarts (an update) while somebody plays: what they tap in the gap is done once they are back.
import { sleep, ok, start, stop, api, join, setup, editSave, dayNow, W, chromium, enterGame, closeCards, tapStill } from "./lib.mjs";
setup("reconnect");
await start();
const na = "Netz" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Funkloch" }, ta);
let a = await join(ta, w.code); const me = a.you;
a.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = 44; y <= 56; y++) for (let x = 24; x <= 40; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  save.tiles[50 * W + 33] = 4; // a tree next to the start
  save.positions[me] = { x: 30.5, y: 50.5 };
  save.stats[me] = { lvlPaid: 99, dailyDay: dayNow() };
});

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); process.exit(0); }
await start();
const br = await browserType.launch();
const p = await (await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE" })).newPage();
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234");
await closeCards(p);
await p.addStyleTag({ content: "#side { display: none !important; }" });
await stop();
await sleep(500);
await tapStill(p, 33, 50); // the tree, while nobody is there to answer
await sleep(1000);
await start();
await sleep(8000);
await stop();
const save = editSave(w.id, () => {});
ok("the tree tapped during the restart was felled", save.tiles[50 * W + 33] !== 4 && save.inventories[me].wood >= 2);
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close();
