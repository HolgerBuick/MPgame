// Moving: straight walks, walking onto vehicles and climbing off, speeding up, landing, and the page's own figure
// answering the keys at once (prediction) while others glide.
import { sleep, ok, start, stop, api, join, send, setup, editSave, dayNow, W, OUT, chromium, enterGame, closeCards } from "./lib.mjs";
setup("move");
await start();
const na = "Lauf" + (Date.now() % 1000), nb = "Fahr" + (Date.now() % 1000);
const ta = (await api("POST", "/api/register", { name: na, password: "1234" })).token;
const tb = (await api("POST", "/api/register", { name: nb, password: "1234" })).token;
const w = await api("POST", "/api/worlds", { name: "Bewegung" }, ta);
let a = await join(ta, w.code), b = await join(tb, w.code);
const [me, ben] = [a.you, b.you];
a.ws.close(); b.ws.close(); await sleep(300); await stop();
editSave(w.id, (save) => {
  for (let y = 38; y <= 62; y++) for (let x = 24; x <= 62; x++) { const i = y * W + x; if (save.tiles[i] !== 13) save.tiles[i] = 0; delete save.crops[i]; }
  save.positions[me] = { x: 30.5, y: 45.5 };
  save.positions[ben] = { x: 47.5, y: 61.5 };
  save.inventories[me] = { coins: 100, tractor: 1, plane: 1 };
  save.inventories[ben] = { coins: 100, tractor: 1, trailer: 1 };
  save.parked = { [`${me}/tractor`]: { x: 36.5, y: 45.5, h: Math.PI }, [`${me}/plane`]: { x: 44.5, y: 50.5, h: 0 } };
  for (const id of [me, ben]) save.stats[id] = { lvlPaid: 99, dailyDay: dayNow(), chop: 1, "goal:chop": 1 };
});
await start();
a = await join(ta, w.code);
let track = [], states = [];
a.ws.on("message", (d) => { const m = JSON.parse(d); if (m.t === "state") { states.push(m); const p = m.players.find((q) => q.id === me); if (p) track.push(p); } if (m.t === "vehicles") a.veh = m.list; });
const v = (k) => a.veh?.find((x) => x.owner === me && x.kind === k);
const maxStep = () => Math.max(0, ...track.slice(1).map((p, k) => Math.hypot(p.x - track[k].x, p.y - track[k].y)));
await sleep(500);

// 1. A walk across the meadow is one straight line (no zigzag along the grid, no step back to the tile's middle)
track = [];
send(a, { t: "goto", x: 40, y: 52, action: null });
for (let k = 0; k < 60 && !(Math.floor(a.me.x) === 40 && Math.floor(a.me.y) === 52); k++) await sleep(100);
await sleep(200);
const [sx, sy, ex, ey] = [30.5, 45.5, 40.5, 52.5], len = Math.hypot(ex - sx, ey - sy);
const off = Math.max(...track.map((p) => Math.abs((p.x - sx) * (ey - sy) - (p.y - sy) * (ex - sx)) / len));
ok(`a straight walk: at most ${off.toFixed(2)} tiles off the line, ${track.length} positions`, off < 0.1 && track.length > 20);

// 2. Getting on: walk up to the tractor, get on where it stands; it points the way it was parked
track = [];
send(a, { t: "drive", on: true });
for (let k = 0; k < 60 && !a.me.tractor; k++) await sleep(100);
ok(`walked onto the tractor (largest step ${maxStep().toFixed(2)})`, a.me.tractor && Math.hypot(a.me.x - 36.5, a.me.y - 45.5) < 0.05 && maxStep() < 0.45);
// speeding up: the tractor rolls off, it doesn't jump to full speed
track = [];
send(a, { t: "input", dx: 1, dy: 0, ct: 1000 }); await sleep(900);
send(a, { t: "input", dx: 0, dy: 0, ct: 1900 }); await sleep(500);
const steps = track.slice(1).map((p, k) => Math.hypot(p.x - track[k].x, p.y - track[k].y)).filter((d) => d > 0);
ok(`the tractor speeds up (${steps.slice(0, 4).map((d) => d.toFixed(2))} … ${Math.max(...steps).toFixed(2)} per tick)`, steps[0] < Math.max(...steps) * 0.6);
const cts = states.slice(-12).map((m) => m.ct).filter((c) => c !== undefined);
ok(`the server says which steering its positions include (ct ${cts.slice(-2)})`, cts.length > 5 && cts.at(-1) - cts.at(-2) === 50 && cts.at(-1) > 1900);
// getting off: the tractor stays exactly where it stands, the farmer climbs off to its left and walks a step
const at = { x: a.me.x, y: a.me.y };
track = [];
send(a, { t: "drive", on: false }); await sleep(800);
const tr = v("tractor");
ok(`tractor parked where it stood, pointing the way it drove: ${JSON.stringify(tr)}`, tr && Math.hypot(tr.x - at.x, tr.y - at.y) < 0.02 && Math.abs(tr.h) < 0.1);
ok(`climbed off to the left (${a.me.x},${a.me.y}) in steps (largest ${maxStep().toFixed(2)})`, a.me.y < at.y - 0.9 && maxStep() < 0.45 && track.length > 3);

// 3. The plane: walk to it, take off, fly straight, glide in, come down (landing) and get out
send(a, { t: "fly", on: true });
for (let k = 0; k < 80 && !a.me.flying; k++) await sleep(100);
ok("walked to the plane and took off", a.me.flying);
track = [];
send(a, { t: "goto", x: 56, y: 58, action: null });
for (let k = 0; k < 100 && a.me.flying; k++) await sleep(100);
await sleep(400);
const landing = track.filter((p) => p.landing);
const pl = v("plane");
ok(`came down for ${landing.length} ticks, then parked: ${JSON.stringify(pl)}`, landing.length >= 12 && pl && Math.floor(pl.x) === 56 && Math.floor(pl.y) === 58);
const fly = track.filter((p) => p.flying && !p.landing), speeds = fly.slice(1).map((p, k) => Math.hypot(p.x - fly[k].x, p.y - fly[k].y));
ok(`the plane rolls off and glides in (first ${speeds[0]?.toFixed(2)}, top ${Math.max(...speeds).toFixed(2)}, last ${speeds.at(-1)?.toFixed(2)})`,
  speeds[0] < 0.3 && Math.max(...speeds) > 0.5 && speeds.at(-1) < 0.35);
track = track.slice(track.findLastIndex((p) => p.landing));
ok(`got out next to the plane, in steps (largest ${maxStep().toFixed(2)})`, !a.me.flying && Math.hypot(a.me.x - pl.x, a.me.y - pl.y) > 0.8 && maxStep() < 0.3 && track.length > 3);
a.ws.close(); await sleep(300);

// 4. In the page: my figure answers the keys at once; Ben drives by with tractor and trailer
const browserType = chromium();
if (!browserType) { console.log("SKIP (Playwright is not installed)"); await stop(); process.exit(0); }
const br = await browserType.launch();
const ctx = await br.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true, locale: "de-DE", deviceScaleFactor: 2 });
const p = await ctx.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await enterGame(p, na, "1234");
await closeCards(p);
await sleep(800);
const d0 = await p.evaluate(() => window.__drawn());
// every frame: where my figure is drawn and where the server has it; the drawn one must start first
await p.evaluate(() => {
  window.__trace = [];
  const f = () => { const d = window.__drawn(), m = window.__me(); window.__trace.push({ d: d.x, s: m.x, pr: d.predicting }); if (window.__trace.length < 300) requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
await p.keyboard.down("ArrowLeft");
await sleep(800);
const trace = await p.evaluate(() => window.__trace);
const dGo = trace.findIndex((f) => f.d < d0.x - 0.01), sGo = trace.findIndex((f) => f.s < d0.x - 0.01);
ok(`moves at once: drawn from frame ${dGo}, the server's answer from frame ${sGo} (${trace.length} frames)`, dGo >= 0 && sGo >= 0 && dGo <= sGo && trace[dGo].pr);
await p.keyboard.up("ArrowLeft");
await sleep(700);
const d2 = await p.evaluate(() => window.__drawn()), s2 = await p.evaluate(() => window.__me());
ok(`after letting go the drawn figure stands where the server has it (${d2.x.toFixed(2)} / ${s2.x.toFixed(2)})`, Math.hypot(d2.x - s2.x, d2.y - s2.y) < 0.1 && d0.x - d2.x > 2);
// the same on a slow phone (the CPU slowed down 6×, few frames a second)
const cdp = await ctx.newCDPSession(p);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
await p.keyboard.down("ArrowUp"); await sleep(900); await p.keyboard.up("ArrowUp");
await sleep(1000);
const d3 = await p.evaluate(() => window.__drawn()), s3 = await p.evaluate(() => window.__me());
ok(`slow phone: after letting go it stands where the server has it (${d3.y.toFixed(2)} / ${s3.y.toFixed(2)})`, Math.hypot(d3.x - s3.x, d3.y - s3.y) < 0.1 && d2.y - d3.y > 1);
await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
b = await join(tb, w.code);
send(b, { t: "drive", on: true }); await sleep(400);
send(b, { t: "hitch", on: true }); await sleep(300);
send(b, { t: "goto", x: Math.floor(s2.x) - 1, y: Math.floor(s2.y) + 3, action: null }); await sleep(700);
await p.screenshot({ path: OUT + "/move-tractor.png" });
await sleep(1500);
await p.screenshot({ path: OUT + "/move-tractor2.png" });
ok(`Ben drives with the trailer (${b.me.tractor}, ${b.me.trailer})`, b.me.tractor && b.me.trailer);
ok("no errors in the page" + (errs.length ? ": " + errs.join(" | ") : ""), errs.length === 0);
b.ws.close(); await br.close(); await stop();
