// Badges and the weekly leaderboard (protocol, then the phone browser): counters from before badges existed pay
// their steps once, on one card; a gold step is news for the others; the leaderboard lists every member with this
// week's experience; the menu shows both.
import { sleep, ok, start, stop, api, join, send, idle, editSave, dayNow, setup, W, OUT, chromium, enterGame } from "./lib.mjs";
setup("ranks");
await start();
const na = "Anna" + (Date.now() % 1000), nb = "Ben" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Rangliste" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
const ida = a.you, idb = b.you;
a.ws.close(); b.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = 42; y <= 52; y++) for (let x = 26; x <= 38; x++) {
    const i = y * W + x;
    if (save.tiles[i] !== 13) { save.tiles[i] = 0; delete save.crops[i]; delete save.builtBy[i]; }
  }
  save.tiles[47 * W + 33] = 4; // a tree to chop
  save.positions[ida] = { x: 31.5, y: 47.5 };
  save.inventories[ida] = { coins: 0 };
  save.inventories[idb] = { coins: 0 };
  // counters from before badges: farmer silver (320 ≥ 300), builder bronze (25 ≥ 20, all build: keys together)
  save.stats[ida] = { lvlPaid: 99, dailyDay: dayNow(), harvest: 320, "build:fence": 15, "build:gate": 10 };
  save.stats[idb] = { lvlPaid: 99, dailyDay: dayNow(), fish: 300 }; // angler gold
});
await start();
a = await join(ta, w.code);
await sleep(300);
let r = a.rewards.filter((x) => x.why === "badge");
ok("old counters pay their steps on one card: " + JSON.stringify(r), r.length === 1
  && r[0].badges.some((x) => x.id === "farmer" && x.tier === 2) && r[0].badges.some((x) => x.id === "builder" && x.tier === 1));
ok("bronze + silver + bronze = 180 coins: " + a.inv.coins, a.inv.coins === 30 + 120 + 30 && r[0].gives.coins === 180);
ok("the steps are remembered", a.stats["badge:farmer"] === 2 && a.stats["badge:builder"] === 1 && !a.stats["badge:angler"]);

send(a, { t: "ranks" }); await sleep(400);
ok("the leaderboard lists both members, Ben away: " + JSON.stringify(a.ranks?.list), a.ranks?.list.length === 2
  && a.ranks.list.find((x) => x.id === ida)?.online === true && a.ranks.list.find((x) => x.id === idb)?.online === false
  && a.ranks.list.find((x) => x.id === idb)?.name === nb && a.ranks.list.find((x) => x.id === ida)?.badges === 3);
ok("the week ends in the future", a.ranks.ends > Date.now() && a.ranks.ends - Date.now() <= 7 * 86_400_000 + 3_600_000);

b = await join(tb, w.code);
await sleep(400);
r = b.rewards.filter((x) => x.why === "badge");
ok("Ben's gold step: 550 coins and a gold nugget: " + JSON.stringify(r), r.length === 1 && r[0].badges[0].id === "angler"
  && r[0].badges[0].tier === 3 && b.inv.coins === 550 && b.inv.gold === 1);
ok("Anna hears about the gold badge: " + JSON.stringify(a.news), (a.news ?? []).some((n) => n.k === "badge" && n.v === "angler" && n.id === idb));

send(a, { t: "goto", x: 33, y: 47, action: "chop" }); await idle(a);
send(a, { t: "ranks" }); await sleep(400);
const me = a.ranks.list.find((x) => x.id === ida);
ok("chopping counts for this week: " + JSON.stringify(me), me.xp === 2 && a.stats["wk:xp"] === 2 && a.stats.wk > 0);
b.ws.close();
a.ws.close(); await sleep(300);
a = await join(ta, w.code); await sleep(300);
ok("coming back pays nothing twice", !a.rewards.some((x) => x.why === "badge"));
a.ws.close(); await sleep(300);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234");
await p.tap("#menuBtn"); await sleep(800);
ok("the menu shows twelve badges, the harvest one in silver", await p.locator(".badge").count() === 12 && await p.locator(".badge.t2").count() === 1);
ok("and the leaderboard with both, mine first and marked: " + await p.textContent(".ranks"), await p.locator(".rank").count() === 2
  && (await p.textContent(".rank.me")).includes(na) && (await p.locator(".rank").first().getAttribute("class")).includes("me"));
await p.locator(".ranks").scrollIntoViewIfNeeded();
await p.screenshot({ path: OUT + "/ranks-menu.png" });
await p.locator(".badge").first().tap(); await sleep(400);
const tx = await p.textContent("#toasts");
ok("a tap on a badge says how far: " + tx, tx.includes("Ernte") && tx.includes("320 von 1500"));
await p.locator(".badges").scrollIntoViewIfNeeded();
await p.screenshot({ path: OUT + "/ranks-badges.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close();
await stop();
