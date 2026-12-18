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
import { GOALS, goalKey } from "@mpgame/shared";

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
