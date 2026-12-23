// Helpers for the end-to-end tests: a real game server on a test port with its own data folder, a protocol client
// (WebSocket, like the game uses) and, for the browser tests, Playwright with Chromium.
// Every scenario prints PASS/FAIL lines and sets the exit code; run them all with `npm run test:e2e`.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const PORT = Number(process.env.E2E_PORT ?? 3080);
export const B = `http://localhost:${PORT}`;
export const W = 128;
/** Screenshots of the browser tests (not in git). */
export const OUT = path.join(ROOT, "tests/e2e/out");
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const ok = (name, cond) => { console.log(cond ? "PASS" : "FAIL", name); if (!cond) process.exitCode = 1; };

let DIR = "";
let srv = null;
/** A fresh, empty data folder for this scenario; returns the worlds folder (save files: `${DIR}/${id}.json`). */
export function setup(name) {
  const base = path.join(os.tmpdir(), "mpgame-e2e", name);
  fs.rmSync(base, { recursive: true, force: true });
  DIR = path.join(base, "worlds");
  fs.mkdirSync(DIR, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  return { DIR };
}
/** Start the game server (serving the built client from client/dist). */
export async function start(env = {}) {
  srv = spawn(process.execPath, ["--import", "tsx", "src/index.ts"], {
    cwd: path.join(ROOT, "server"),
    env: { ...process.env, DATA_DIR: DIR, PORT: String(PORT), CLIENT_DIST: "../client/dist", AUTH_SECRET: "test", ...env },
    stdio: process.env.E2E_LOG ? "inherit" : "ignore",
  });
  for (let k = 0; k < 100; k++) { await sleep(200); try { await fetch(B + "/api/worlds"); return; } catch {} }
  throw new Error("server did not start");
}
/** Stop the server (it saves all worlds first) and wait until the port is free. */
export async function stop() {
  if (!srv) return;
  const p = srv; srv = null;
  const exited = new Promise((r) => p.once("exit", r));
  p.kill("SIGTERM");
  await Promise.race([exited, sleep(5000)]);
  for (let k = 0; k < 50; k++) { try { await fetch(B + "/api/worlds"); await sleep(100); } catch { break; } }
}
process.on("exit", () => srv?.kill("SIGKILL"));

/** Read a world's save file, change it, write it back (only while the server is stopped). */
export function editSave(worldId, change) {
  const f = path.join(DIR, `${worldId}.json`);
  const save = JSON.parse(fs.readFileSync(f, "utf8"));
  change(save);
  fs.writeFileSync(f, JSON.stringify(save));
  return save;
}

export const api = async (m, p, body, tok) =>
  (await fetch(B + p, { method: m, headers: tok ? { authorization: `Bearer ${tok}` } : {}, body: body ? JSON.stringify(body) : undefined })).json();

/** Join a world as a protocol client; the returned object keeps the latest state the server sent. */
export async function join(token, code) {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws?token=${token}&code=${code}`);
  const st = { inv: {}, stats: {}, tiles: null, fails: [], notices: [], damage: {}, storage: null, queue: [], ws, me: null, rewards: [] };
  ws.on("message", (d) => {
    const m = JSON.parse(d);
    if (m.t === "welcome") { st.you = m.you; st.inv = m.inv; st.stats = m.stats; st.tiles = m.world.tiles; st.w = m.world.w; st.notices.push(...m.notices); st.damage = m.damage; st.welcomeNotices = m.notices; st.owners = m.owners; }
    if (m.t === "inv") { st.inv = m.items; st.stats = m.stats; }
    if (m.t === "tile") st.tiles[m.y * W + m.x] = m.tile;
    if (m.t === "fail") st.fails.push(m.reason);
    if (m.t === "queue") st.queue = m.tiles;
    if (m.t === "notice") st.notices.push(m.notice);
    if (m.t === "damage") st.damage[m.i] = m.hits;
    if (m.t === "storage") st.storage = m.items;
    if (m.t === "vehicles") st.veh = m.list;
    if (m.t === "orders") st.orders = m;
    if (m.t === "animals") st.animals = m.list;
    if (m.t === "cooked") (st.cooked ??= []).push(m);
    if (m.t === "splash") (st.splash ??= []).push(m);
    if (m.t === "crop") (st.crops ??= {})[m.i] = m.crop;
    if (m.t === "emote") (st.emotes ??= []).push(m);
    if (m.t === "reward") st.rewards.push(m);
    if (m.t === "daily") st.daily = m;
    if (m.t === "gift") (st.gifts ??= []).push(m);
    if (m.t === "bite") (st.bites ??= []).push({ ...m, got: Date.now() });
    if (m.t === "news") (st.news ??= []).push(m);
    if (m.t === "project") { st.project = m.project; st.built = m.built; }
    if (m.t === "ranks") st.ranks = m;
    if (m.t === "removed") st.removed = m;
    if (m.t === "state") st.me = m.players.find((p) => p.id === st.you) ?? st.me;
  });
  await new Promise((r) => ws.on("open", r));
  await sleep(500);
  return st;
}
export const send = (s, m) => s.ws.send(JSON.stringify(m));
/** Wait until the player's waiting actions are done. */
export const idle = async (s, ms = 30000) => { await sleep(300); for (let t = 0; t < ms; t += 100) { await sleep(100); if (!s.queue.length) break; } await sleep(400); };
/** Walk to tile (x, y) and wait until there. */
export const go = async (s, x, y) => {
  send(s, { t: "goto", x, y, action: null });
  for (let t = 0; t < 150; t++) { await sleep(100); if (s.me && Math.floor(s.me.x) === x && Math.floor(s.me.y) === y) break; }
  await sleep(300);
};
export const findAll = (s, f) => { const out = []; for (let i = 0; i < W * 96; i++) if (f(s.tiles[i], i % W, (i / W) | 0)) out.push({ x: i % W, y: (i / W) | 0 }); return out; };
/** Tiles the figure can walk to from (x, y): a generated island can hide shore spots behind trees and rocks. */
export function reachable(s, x, y) {
  const walk = new Set([0, 3, 5, 7, 9, 16]); // grass, sand, field, floor, path, bridge
  const seen = new Set([y * W + x]), todo = [y * W + x];
  while (todo.length) {
    const i = todo.pop(), cx = i % W, cy = (i / W) | 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx, ny = cy + dy, j = ny * W + nx;
      if (nx < 0 || ny < 0 || nx >= W || ny >= 96 || seen.has(j) || !walk.has(s.tiles[j])) continue;
      seen.add(j); todo.push(j);
    }
  }
  return seen;
}
export const near = (list, x, y) => list.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
/** Today's day number for the daily gift (to mark it as opened in a save, so it doesn't pop up). */
export const dayNow = () => Math.floor((Date.now() + 3_600_000) / 86_400_000);

/** Playwright's Chromium, or null when Playwright isn't installed (the browser tests are skipped then). */
export function chromium() {
  try { return createRequire(path.join(ROOT, "package.json"))("playwright").chromium; } catch {}
  try { return createRequire(import.meta.url)("playwright").chromium; } catch {}
  return null;
}
/** Log in with name/password and enter the first world; closes the daily-gift card if one shows. */
export async function enterGame(p, name, password, { zoom = "1.5" } = {}) {
  await p.goto(B + "/");
  await p.evaluate((z) => { localStorage.setItem("helpSeen2", "1"); localStorage.setItem("zoom", z); localStorage.setItem("goalSmall", "1"); }, zoom);
  await p.reload(); await sleep(800);
  await p.fill("#name", name); await p.fill("#password", password); await p.click("#loginBtn"); await sleep(800);
  await p.click("#worlds button"); await sleep(2500);
  await p.evaluate(() => { window.__dayTime = 0.5; window.__rain = false; window.__sfx = []; });
}
/** Tap tile (x, y) once the camera stands still (it glides after the figure for a while, and a tap could miss). */
export async function tapStill(p, x, y) {
  const at = () => p.evaluate(([x, y]) => window.__toScreen((x + 0.5) * 32, (y + 0.5) * 32), [x, y]);
  let f = await at();
  for (let k = 0; k < 20; k++) {
    await sleep(250);
    const g = await at();
    const still = Math.hypot(g.x - f.x, g.y - f.y) < 1;
    f = g;
    if (still) break;
  }
  await p.touchscreen.tap(f.x, f.y);
}
export async function closeCards(p) {
  for (let q = 0; q < 3; q++) { if (await p.isVisible("#celebrate")) { await p.click("#celBtn"); await sleep(900); } }
}
