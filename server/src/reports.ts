// What players and their browsers report: ideas and problems ("💬" in the menu) and errors in the browser. Kept in
// one small file next to the worlds (the newest MAX_REPORTS), shown to admins in the admin area. Nothing leaves the
// server. Errors are kept without the player's name (the message and the browser are enough to fix them).
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

export interface Report { at: number; kind: "feedback" | "error"; name: string; world?: string; text: string }

const MAX_REPORTS = 300;
const MAX_TEXT = 1000;
/** How many of each a player may send in an hour (more are dropped quietly). */
const PER_HOUR = { feedback: 5, error: 20 };

export class Reports {
  private list: Report[] = [];
  private recent = new Map<string, number[]>();
  private saving: Promise<void> = Promise.resolve();
  constructor(private file: string) {}

  async load() {
    try { this.list = JSON.parse(await readFile(this.file, "utf8")) as Report[]; } catch { this.list = []; }
  }

  /** Newest first. */
  all() { return [...this.list].reverse(); }

  /** Keeps a report from player `userId`; false if it was empty, too many, or the same error again. */
  add(userId: string, kind: Report["kind"], name: string, text: unknown, world?: unknown): boolean {
    const body = String(text ?? "").trim().slice(0, MAX_TEXT);
    if (!body) return false;
    const now = Date.now(), key = `${kind}:${userId}`;
    const times = (this.recent.get(key) ?? []).filter((t) => now - t < 3_600_000);
    if (times.length >= PER_HOUR[kind]) return false;
    if (kind === "error" && this.list.some((r) => r.kind === "error" && r.text === body)) return false; // known already
    times.push(now);
    this.recent.set(key, times);
    const w = typeof world === "string" && world ? world.slice(0, 12) : undefined;
    this.list.push(kind === "feedback" ? { at: now, kind, name, ...(w ? { world: w } : {}), text: body } : { at: now, kind, name: "", text: body });
    if (this.list.length > MAX_REPORTS) this.list.splice(0, this.list.length - MAX_REPORTS);
    void this.save();
    return true;
  }

  clear() { this.list = []; return this.save(); }

  private save() {
    // one write at a time, always the latest state
    this.saving = this.saving.then(async () => {
      await mkdir(dirname(this.file), { recursive: true });
      await writeFile(this.file + ".tmp", JSON.stringify(this.list));
      await rename(this.file + ".tmp", this.file);
    }).catch((e) => console.error("saving reports failed", e));
    return this.saving;
  }
}
