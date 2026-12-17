// Backups of all worlds and the accounts, in <data>/backups (the same disk volume as the worlds):
//  - one per day (folder "YYYY-MM-DD"), kept for BACKUP_DAYS days (default 14);
//  - one at every server start (folder "start-<time>"), the last 5 kept — a start happens after every update,
//    so there is always a copy from just before new code touched the saves.
// They protect against bugs and mistakes (a world deleted by accident, a broken update), not against losing the
// server's disk: for that, copy the backups folder somewhere else now and then (see docs/OPERATIONS.md).
import { copyFile, mkdir, readdir, rm, stat } from "node:fs/promises";
import { basename, join } from "node:path";

export interface BackupOptions {
  worldsDir: string;
  usersFile: string;
  backupDir: string;
  keepDays?: number;
  keepStarts?: number;
}

/** Copy every world file and the accounts file into `folder` (inside the backup dir). */
async function snapshot(o: BackupOptions, folder: string) {
  const dest = join(o.backupDir, folder);
  await mkdir(join(dest, "worlds"), { recursive: true });
  let n = 0;
  for (const f of await readdir(o.worldsDir).catch(() => [] as string[])) {
    if (!f.endsWith(".json")) continue;
    await copyFile(join(o.worldsDir, f), join(dest, "worlds", f));
    n++;
  }
  await copyFile(o.usersFile, join(dest, basename(o.usersFile))).catch(() => {}); // no accounts yet: nothing to copy
  return n;
}

/** Remove the oldest folders matching `prefix`, keeping `keep` of them (folder names sort by time). */
async function prune(dir: string, match: (name: string) => boolean, keep: number) {
  const names = (await readdir(dir).catch(() => [] as string[])).filter(match).sort();
  for (const old of names.slice(0, Math.max(0, names.length - keep))) await rm(join(dir, old), { recursive: true, force: true });
}

const today = () => new Date().toISOString().slice(0, 10);
const isDay = (n: string) => /^\d{4}-\d{2}-\d{2}$/.test(n);
const isStart = (n: string) => n.startsWith("start-");

/** The daily backup, if today's doesn't exist yet; then old ones are removed. */
export async function dailyBackup(o: BackupOptions) {
  const folder = today();
  const exists = await stat(join(o.backupDir, folder)).then(() => true, () => false);
  if (!exists) {
    const n = await snapshot(o, folder);
    console.log(`Backup ${folder}: ${n} world(s)`);
  }
  await prune(o.backupDir, isDay, o.keepDays ?? 14);
}

/** A backup now (at server start), then the daily one every few hours. */
export async function startBackups(o: BackupOptions): Promise<NodeJS.Timeout> {
  try {
    await snapshot(o, `start-${new Date().toISOString().replace(/[:.]/g, "-")}`);
    await prune(o.backupDir, isStart, o.keepStarts ?? 5);
    await dailyBackup(o);
  } catch (e) {
    console.error("Backup failed", e);
  }
  const timer = setInterval(() => void dailyBackup(o).catch((e) => console.error("Backup failed", e)), 3 * 3600_000);
  timer.unref();
  return timer;
}
