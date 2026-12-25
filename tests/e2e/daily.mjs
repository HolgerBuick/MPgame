// Something new every day (protocol, then a look in the browser): daily tasks and their bonus, the album, the
// market's wanted goods, the goals after the last fixed one.
import { sleep, ok, start, stop, api, join, send, idle, setup, editSave, W, B, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
import { TASKS, GOALS, goalKey, dayNumber, wantedItems, sellPrice, endlessGoal } from "../../shared/src/index.ts";
setup("daily");
await start();
const na = "Tag" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Alltag" }, ta);
let a = await join(ta, w.code); const me = a.you;
const today = dayNumber(Date.now());
ok("tasks picked on join: " + [0, 1, 2].map((k) => a.stats["task" + k]).join(","), a.stats.taskDay === today && [0, 1, 2].every((k) => TASKS[a.stats["task" + k]]));
a.ws.close(); await sleep(300); await stop();
const idx = (stat) => TASKS.findIndex((t) => t.stat === stat);
const wanted = wantedItems(Date.now())[0];
const now = Date.now();
editSave(w.id, (save) => {
  for (let y = 40; y <= 58; y++) for (let x = 24; x <= 44; x++) if (![1, 13].includes(save.tiles[y * W + x])) { save.tiles[y * W + x] = 0; delete save.crops[y * W + x]; delete save.builtBy[y * W + x]; }
  save.tiles[49 * W + 30] = 4; // a tree
  save.tiles[49 * W + 34] = 2; // a rock
  save.tiles[52 * W + 32] = 5; save.crops[52 * W + 32] = { type: "pumpkin", at: now - 3_600_000 }; // ripe
  save.positions[me] = { x: 32.5, y: 50.5 };
  save.inventories[me] = { coins: 10, [wanted]: 3 };
  const st = { taskDay: today, lvlPaid: 99, "seen:wheat": 1, "seen:carrot": 1 };
  ["chop", "mine", "harvest"].forEach((stat, k) => { st["task" + k] = idx(stat); st["taskN" + k] = TASKS[idx(stat)].n - 1; });
  for (const g of GOALS) { st[g.stat] = Math.max(st[g.stat] ?? 0, 1); st[goalKey(g.stat)] = 1; }
  st.harvest = endlessGoal(0).n - 1; // one harvest more finishes the first goal after the fixed ones
  st.dailyDay = dayNumber(Date.now());
  save.stats[me] = st;
});
await start();
a = await join(ta, w.code);
for (const [x, y, act] of [[30, 49, "chop"], [34, 49, "mine"], [32, 52, "harvest"]]) { send(a, { t: "goto", x, y, action: act }); await idle(a); }
await sleep(500);
const why = (k) => a.rewards.filter((r) => r.why === k);
ok("three tasks done: " + JSON.stringify(why("task").map((r) => r.task)), why("task").length === 3 && [0, 1, 2].every((k) => a.stats["taskDone" + k] === 1));
ok("bonus for all three: " + JSON.stringify(why("tasks")[0]?.gives), why("tasks").length === 1 && why("tasks")[0].gives.coins === 50);
ok("album page 'field' full: " + JSON.stringify(why("album")), why("album").some((r) => r.page === "field") && a.stats["seen:pumpkin"] === 1 && a.stats["page:field"] === 1);
// the first goal after the fixed ones
send(a, { t: "claimGoal", k: GOALS.length + 1 }); await sleep(300); // not this one yet
ok("goals in order only", !a.stats.endless);
send(a, { t: "claimGoal", k: GOALS.length }); await sleep(400);
ok("endless goal collected: " + JSON.stringify(why("goal")[0]?.gives), a.stats.endless === 1 && why("goal").length === 1);
// the market pays more for what it wants today
send(a, { t: "goto", x: 34, y: 47, action: null }); for (let k = 0; k < 100; k++) { await sleep(100); if (a.me && Math.abs(a.me.x - 34.5) < 0.2 && Math.abs(a.me.y - 47.5) < 0.2) break; } await sleep(300);
const coins0 = a.inv.coins;
send(a, { t: "sell", item: wanted, n: 1 }); await sleep(400);
ok(`wanted ${wanted} sells for ${sellPrice(wanted, Date.now())}: ${a.inv.coins - coins0}`, a.inv.coins - coins0 === sellPrice(wanted, Date.now()));
a.ws.close(); await sleep(300);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234");
await closeCards(p);
await p.addStyleTag({ content: "#side { display: none !important; }" });
ok("today line: " + await p.textContent("#todayLine"), await p.isVisible("#today") && /📅/.test(await p.textContent("#todayLine")));
await p.click("#today"); await sleep(300);
ok("today opens: " + (await p.textContent("#todayMore")).slice(0, 80), /Aufgaben/.test(await p.textContent("#todayMore")));
ok("goal 25 shown: " + await p.textContent("#goalTitle"), /Ziel 25\/∞/.test(await p.textContent("#goalTitle")));
await p.screenshot({ path: OUT + "/y-today.png" });
await p.click("#menuBtn"); await sleep(400);
await p.click("#menu-collect"); await sleep(200);
ok("album in the menu", (await p.$$eval(".albumPage.full", (e) => e.length)) >= 1);
await p.evaluate(() => document.querySelector(".albumPage")?.scrollIntoView());
await p.screenshot({ path: OUT + "/y-album.png" });
// music plays (notes are planned), and stops when switched off in the menu
const m0 = await p.evaluate(() => window.__music ?? 0);
ok("music plays: " + m0, m0 > 0);
await p.click("#menu-settings"); await sleep(200);
await p.click("#sheetBody button:has-text('Musik')"); await sleep(1500);
const m1 = await p.evaluate(() => window.__music ?? 0); await sleep(6000);
ok("music off: no more notes", (await p.evaluate(() => window.__music ?? 0)) === m1);
await p.click("#menuBtn"); await sleep(300);
await p.click("#marketBtn"); await sleep(500);
ok("market says what is wanted", /Heute gefragt/.test(await p.textContent("#sheetBody")));
await p.screenshot({ path: OUT + "/y-market.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close(); await stop();
