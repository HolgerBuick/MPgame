// Reminders (protocol, then the phone browser): a device switches them on, the server sends one when crops are ripe
// – not while the player was just here, and only once a day – and a tapped reminder ("/?play=CODE") leads straight
// into that world. The push services are replaced by a file (PUSH_SINK): the test can't reach them.
import fs from "node:fs";
import path from "node:path";
import { sleep, ok, start, stop, api, join, editSave, dayNow, setup, W, OUT, chromium } from "./lib.mjs";
const { DIR } = setup("push");
const base = path.dirname(DIR), sink = path.join(base, "sent.jsonl"), pushFile = path.join(base, "push.json");
const env = { PUSH_SINK: sink, PUSH_CHECK_MS: "400" };
const sent = () => (fs.existsSync(sink) ? fs.readFileSync(sink, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
await start(env);
const na = "Anna" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Erinnerland" }, ta);
let a = await join(ta, w.code);
const ida = a.you;
a.ws.close(); await sleep(300);

let info = await api("GET", "/api/push", undefined, ta);
ok("the server has a key for the browsers: " + info.key?.slice(0, 12), typeof info.key === "string" && info.key.length > 40 && info.devices === 0);
const tz = (new Date().getUTCHours() - 12) * 60; // the device's clock says noon: daytime
const sub = { endpoint: "https://push.example.invalid/anna", keys: { p256dh: "BKey", auth: "auth" } };
const bad = await api("POST", "/api/push", { sub: { ...sub, endpoint: "javascript:alert(1)" }, lang: "de", tz }, ta);
ok("a strange address is refused", bad.error === "Bad request");
await api("POST", "/api/push", { sub, lang: "de", tz }, ta);
info = await api("GET", "/api/push", undefined, ta);
ok("this device gets reminders now", info.devices === 1);
await sleep(1200);
ok("nothing right after playing", sent().length === 0);
await stop();

editSave(w.id, (save) => {
  for (let x = 30; x < 35; x++) { save.tiles[50 * W + x] = 5; save.crops[50 * W + x] = { type: "wheat", at: Date.now() - 3_600_000 }; }
  save.stats[ida] = { lvlPaid: 99, dailyDay: dayNow(), harvest: 2 };
});
const pf = JSON.parse(fs.readFileSync(pushFile, "utf8"));
pf.users[ida].seen = Date.now() - 4 * 3_600_000; // away for four hours
fs.writeFileSync(pushFile, JSON.stringify(pf));
ok("the key pair is kept in push.json, next to the worlds", pf.vapid?.privateKey && pf.vapid.publicKey === info.key);
await start(env);
await sleep(1500);
let s = sent();
ok("away for a while, five ripe crops: one reminder: " + JSON.stringify(s), s.length === 1 && s[0].user === ida
  && s[0].k === "ripe" && s[0].n === 5 && s[0].world === "Erinnerland" && s[0].code === w.code && s[0].lang === "de");
await sleep(1500);
ok("and no second one the same day", sent().length === 1);

const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
await ctx.grantPermissions(["notifications"]);
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
// the reminder was tapped: the game opens at /?play=CODE
await p.goto(`http://localhost:${process.env.E2E_PORT ?? 3080}/?play=${w.code}`);
await p.evaluate(() => { localStorage.setItem("helpSeen2", "1"); localStorage.setItem("goalSmall", "1"); });
await p.fill("#name", na); await p.fill("#password", "1234"); await p.click("#loginBtn"); await sleep(3000);
ok("straight into the world, no list to pick from", await p.isVisible("#hud") && !(await p.isVisible("#lobby")) && !p.url().includes("play="));
await p.tap("#menuBtn"); await sleep(600);
await p.tap("#menu-settings"); await sleep(300);
const btn = p.locator("button:has-text('Erinnerungen')");
ok("the menu has the switch: " + await btn.textContent().catch(() => "-"), (await btn.count()) === 1 && (await btn.textContent()).includes("aus"));
await btn.scrollIntoViewIfNeeded();
await btn.tap(); await sleep(2500);
const tx = await p.textContent("#toasts");
// headless Chromium has no push service to talk to: switching on fails politely there (on a phone it works)
ok("tapped: a clear answer either way: " + tx, tx.includes("Erinnerungen an") || tx.includes("gehen in diesem Browser gerade nicht"));
await p.screenshot({ path: OUT + "/push-menu.png" });
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
await br.close();

await api("POST", "/api/push/off", { endpoint: sub.endpoint }, ta);
info = await api("GET", "/api/push", undefined, ta);
ok("switched off again", info.devices === 0);
await stop();
