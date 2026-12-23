// Server parts that need no running server (run with: npm test).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dailyBackup, startBackups } from "../server/src/backup";
import { numbers } from "../server/src/numbers";
import { Reports } from "../server/src/reports";
import { Bucket, MSG_PER_SEC, Window } from "../server/src/limit";
import { CROPS, GOALS, TILE, WORLD_H, WORLD_W, dayNumber, goalKey } from "@mpgame/shared";
import { Push, pushDue, whatToTell } from "../server/src/push";
import { migrate } from "../server/src/manager";
import { SAVE_VERSION, type SavedWorld } from "../server/src/store";

test("backups: a copy at start and one a day, old ones removed", async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "mpgame-backup-"));
  const worldsDir = path.join(base, "worlds"), usersFile = path.join(base, "users.json"), backupDir = path.join(base, "backups");
  fs.mkdirSync(worldsDir);
  fs.writeFileSync(path.join(worldsDir, "abc.json"), '{"id":"abc"}');
  fs.writeFileSync(usersFile, "[]");
  // ten old daily backups and six old start backups
  for (let d = 1; d <= 10; d++) fs.mkdirSync(path.join(backupDir, `2020-01-${String(d).padStart(2, "0")}`), { recursive: true });
  for (let k = 0; k < 6; k++) fs.mkdirSync(path.join(backupDir, `start-2020-01-01T00-00-0${k}`), { recursive: true });
  const o = { worldsDir, usersFile, backupDir, keepDays: 3, keepStarts: 2 };
  clearInterval(await startBackups(o));
  await dailyBackup(o); // a second time the same day: nothing new
  const names = fs.readdirSync(backupDir).sort();
  const days = names.filter((n) => /^\d{4}-/.test(n)), starts = names.filter((n) => n.startsWith("start-"));
  assert.equal(days.length, 3, names.join(" "));
  assert.equal(starts.length, 2, names.join(" "));
  const today = new Date().toISOString().slice(0, 10);
  assert.ok(days.includes(today));
  assert.equal(fs.readFileSync(path.join(backupDir, today, "worlds", "abc.json"), "utf8"), '{"id":"abc"}');
  assert.ok(fs.existsSync(path.join(backupDir, starts[1], "users.json")), "the newest start backup has the accounts");
  fs.rmSync(base, { recursive: true, force: true });
});

test("admin numbers: only sums – how far islands got, where they stopped, who came back", () => {
  const done = (n: number) => Object.fromEntries(GOALS.slice(0, n).map((g) => [goalKey(g.stat), 1]));
  const world = (stats: Record<string, Record<string, number>>) => ({ stats }) as never;
  const now = 10 * 86_400_000;
  const n = numbers(
    [world({ a: { ...done(0) }, b: { ...done(3), harvest: 5 } }), world({ a: { ...done(GOALS.length), harvest: 2, chop: 400 } })],
    [{ lastLogin: now - 1000 }, { lastLogin: now - 3 * 86_400_000 }, { lastLogin: null }], now,
  );
  assert.deepEqual([n.players, n.active1, n.active7, n.worlds, n.islands], [3, 1, 2, 2, 3]);
  assert.deepEqual(n.goals.map(([, c]) => c), [1, 1, 0, 0, 0, 1], JSON.stringify(n.goals));
  assert.equal(n.goals[0][0], "0"); assert.equal(n.goals.at(-1)![0], String(GOALS.length));
  assert.deepEqual(n.stuck, [[1, 1], [4, 1]], "stopped before goal 1 and goal 4");
  assert.equal(n.totals.harvest, 7);
  assert.ok(n.levels.reduce((s, [, c]) => s + c, 0) === 3);
  assert.ok(!JSON.stringify(n).includes('"a"'), "no player ids");
});

test("limits: bursts pass, floods are dropped, windows forget", () => {
  const b = new Bucket(5, 10, 0);
  assert.equal([0, 0, 0, 0, 0, 0].map(() => b.take(0)).filter(Boolean).length, 5, "a burst of five, then nothing");
  assert.ok(b.take(100), "one more after a tenth of a second");
  assert.ok(!b.take(100));
  const w = new Window(2, 1000);
  w.add("a", 0); w.add("a", 10);
  assert.ok(w.full("a", 20) && !w.full("b", 20));
  assert.ok(!w.full("a", 1005), "the first one is forgotten after the window");
  assert.ok(MSG_PER_SEC >= 2 * 20, "steering (20 a second) stays far below the limit");
});

test("reports: kept newest first, limited per hour, errors without names and only once", async () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "mpgame-rep-")), "reports.json");
  const r = new Reports(file);
  await r.load();
  assert.ok(r.add("u1", "feedback", "Anna", "Mehr Tiere!", "ABC123"));
  assert.ok(!r.add("u1", "feedback", "Anna", "   "), "empty");
  assert.ok(r.add("u1", "error", "Anna", "TypeError x"));
  assert.ok(!r.add("u2", "error", "Ben", "TypeError x"), "the same error is kept once");
  for (let k = 0; k < 10; k++) r.add("u1", "feedback", "Anna", `idea ${k}`);
  const all = r.all();
  assert.equal(all.filter((x) => x.kind === "feedback").length, 5, "five ideas an hour");
  assert.equal(all.find((x) => x.kind === "error")?.name, "");
  assert.equal(all.at(-1)?.text, "Mehr Tiere!");
  await r.clear();
  const again = new Reports(file); await again.load();
  assert.equal(again.all().length, 0);
});

test("push: when a reminder may go, and what it tells", () => {
  const noon = Date.UTC(2026, 11, 22, 12), hour = 3_600_000;
  const u = { devices: [{} as never], seen: noon - 5 * hour };
  assert.ok(pushDue(u, 0, noon), "away for five hours, noon in London");
  assert.ok(!pushDue({ ...u, seen: noon - hour }, 0, noon), "just played");
  assert.ok(!pushDue({ ...u, sent: noon - 10 * hour }, 0, noon), "one a day");
  assert.ok(!pushDue(u, -12 * 60, noon), "midnight in New Zealand (UTC+12)");
  assert.ok(pushDue(u, -60, noon), "1 pm in Berlin");
  assert.ok(!pushDue({ ...u, seen: noon - 15 * 86_400_000 }, 0, noon), "away for two weeks: no more");
  assert.ok(!pushDue({ devices: [], seen: noon - 5 * hour }, 0, noon));

  const w = {
    id: "w", code: "ABC", name: "Insel", members: ["a", "b"], tiles: new Array(WORLD_W * WORLD_H).fill(TILE.SOIL),
    crops: {} as Record<string, unknown>, stats: { a: { harvest: 3, dailyDay: dayNumber(noon) }, b: {} },
    builtBy: {}, animals: [] as unknown[],
  };
  const world = () => w as never;
  assert.equal(whatToTell("a", [world()], noon), null, "nothing ripe, gift opened today");
  for (let i = 0; i < 4; i++) w.crops[i] = { type: "wheat", at: noon - CROPS.wheat.growMs - 1 };
  w.crops[9] = { type: "wheat", at: noon }; // still growing
  assert.deepEqual(whatToTell("a", [world()], noon), { k: "ripe", n: 4, world: "Insel", code: "ABC" });
  assert.equal(whatToTell("b", [world()], noon), null, "never played here");
  assert.equal(whatToTell("x", [world()], noon), null, "not a member");
  w.crops = {};
  w.animals = [{ id: 1, owner: "a", kind: "chicken", x: 0, y: 0, readyAt: noon - 1, follow: false }];
  assert.equal(whatToTell("a", [world()], noon)?.k, "animals");
  w.animals = [];
  w.stats.a.dailyDay = dayNumber(noon) - 1;
  assert.deepEqual(whatToTell("a", [world()], noon), { k: "daily", n: 1, world: "Insel", code: "ABC" });
});

test("push: devices on and off, one account per device, a reminder at most once a day", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mpgame-push-"));
  const sink = path.join(dir, "sent.jsonl");
  const p = new Push(path.join(dir, "push.json"), { sink });
  await p.load();
  assert.ok(p.publicKey().length > 40, "a key pair made on the first start");
  const sub = { endpoint: "https://push.example/abc", keys: { p256dh: "k", auth: "a" } };
  assert.ok(!p.subscribe("a", { ...sub, endpoint: "http://evil/" }, "de", 0), "only https addresses");
  assert.ok(p.subscribe("a", sub, "de", -60, "https://game.example"));
  assert.ok(p.subscribe("b", sub, "en", 0), "the same device, now another account");
  assert.equal(p.devices("a"), 0);
  assert.equal(p.devices("b"), 1);
  const again = new Push(path.join(dir, "push.json"));
  await again.load();
  assert.equal(again.publicKey(), p.publicKey(), "the key is kept");

  const noon = Date.UTC(2026, 11, 22, 12);
  const w = { id: "w", code: "C", name: "N", members: ["b"], tiles: [TILE.SOIL, TILE.SOIL, TILE.SOIL], builtBy: {},
    crops: { 0: { type: "wheat", at: 0 }, 1: { type: "wheat", at: 0 }, 2: { type: "wheat", at: 0 } }, stats: { b: { harvest: 1, dailyDay: dayNumber(noon) } } };
  (p as unknown as { data: { users: Record<string, { seen: number }> } }).data.users.b.seen = noon - 4 * 3_600_000;
  await p.check(noon, [w as never], () => true);
  assert.ok(!fs.existsSync(sink), "not while playing");
  (p as unknown as { data: { users: Record<string, { seen: number }> } }).data.users.b.seen = noon - 4 * 3_600_000;
  await p.check(noon, [w as never], () => false);
  await p.check(noon + 3_600_000, [w as never], () => false);
  const sent = fs.readFileSync(sink, "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(sent.length, 1, "once, not every hour");
  assert.deepEqual([sent[0].user, sent[0].k, sent[0].n, sent[0].lang], ["b", "ripe", 3, "en"]);
  p.forget("b");
  assert.equal(p.devices("b"), 0);
  p.stop();
});

test("push: a real message can be built for a browser's address (encrypted, signed with the key)", async () => {
  const crypto = await import("node:crypto");
  const webpush = (await import("web-push")).default;
  const ecdh = crypto.createECDH("prime256v1"); ecdh.generateKeys();
  const sub = { endpoint: "https://push.example/x", keys: { p256dh: ecdh.getPublicKey("base64url"), auth: crypto.randomBytes(16).toString("base64url") } };
  const vapid = webpush.generateVAPIDKeys();
  const req = webpush.generateRequestDetails(sub, JSON.stringify({ k: "ripe", n: 3 }), {
    vapidDetails: { subject: "https://game.example", ...vapid }, TTL: 60,
  });
  assert.equal(req.method, "POST");
  assert.ok(String(req.headers.Authorization).startsWith("vapid t="));
  assert.ok((req.body as Buffer).length > 20);
});

test("save version 4: what lay in storehouses and vehicles joins the owner's things", () => {
  const tiles = new Array(WORLD_W * WORLD_H).fill(TILE.GRASS);
  tiles[0] = TILE.MARKET; tiles[5] = TILE.STORE; tiles[9] = TILE.STORE;
  const w = {
    id: "00000001", name: "old", code: "X", owner: "a", w: WORLD_W, h: WORLD_H, version: 3, tiles,
    crops: {}, damage: {}, builtBy: { 5: "a", 9: "b" }, positions: {}, stats: {}, created: 0,
    inventories: { a: { coins: 5, wood: 10 }, b: { coins: 1 } },
    stores: { 5: { wood: 40, wheat: 3 }, 9: { stone: 7, nonsense: 4 } },
    parked: { "a/trailer": { x: 3, y: 3, cargo: { fish: 2 } }, "b/plane": { x: 4, y: 4, cargo: { gold: 1 } } },
  } as unknown as SavedWorld;
  migrate(w);
  assert.equal(w.version, SAVE_VERSION);
  assert.deepEqual(w.inventories.a, { coins: 5, wood: 50, wheat: 3, fish: 2 });
  assert.deepEqual(w.inventories.b, { coins: 1, stone: 7, gold: 1 });
  assert.equal(w.stores, undefined);
  assert.deepEqual(w.parked?.["a/trailer"], { x: 3, y: 3 });
});
