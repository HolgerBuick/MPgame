// Server parts that need no running server (run with: npm test).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { dailyBackup, startBackups } from "../server/src/backup";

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
