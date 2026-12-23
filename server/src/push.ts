// Push notifications: a short reminder on the phone while the game is closed ("Your crops are ripe", "Your daily
// gift is waiting"). Only for players who switched it on in the menu (per device), at most one a day, only in the
// daytime of the player's own clock, never while they play or right after, and not any more after two weeks away.
//
// What is kept (push.json next to the worlds): the server's key pair (made on the first start; the browsers' push
// services check with it that a message comes from this server), and per player the devices' push addresses with
// their language and time zone. No e-mail, no phone number. The texts are made by the service worker
// (client/public/sw.js) from a kind and a number, in the device's language.
import { mkdir, readFile, rename, writeFile, appendFile } from "node:fs/promises";
import { dirname } from "node:path";
import webpush from "web-push";
import { CROPS, TILE, dayNumber, nextStreak, xpOf, type Crop } from "@mpgame/shared";
import type { SavedWorld } from "./store.js";

/** A device's push address, as the browser's PushSubscription.toJSON() gives it. */
export interface PushSub { endpoint: string; keys: { p256dh: string; auth: string } }
export interface Device { sub: PushSub; lang: "de" | "en"; /** minutes behind UTC (getTimezoneOffset) */ tz: number; at: number }
interface PushUser { devices: Device[]; /** last reminder sent */ sent?: number; /** last time in the game */ seen?: number }
interface PushFile { vapid: { publicKey: string; privateKey: string }; contact?: string; users: Record<string, PushUser> }

/** What a reminder tells: ripe crops, animals with something to collect, or the daily gift (n = days in a row). */
export interface Tell { k: "ripe" | "animals" | "daily"; n: number; world: string; code: string }

export const PUSH_GAP = 20 * 3_600_000; // at most one a day (a little less, so the time of day can stay the same)
export const PUSH_AWAY = 3 * 3_600_000; // not right after playing
export const PUSH_GIVE_UP = 14 * 86_400_000; // away for longer: they chose to stop, so the game stops asking too
export const PUSH_HOURS = [9, 20] as const; // only from 9 to 20 o'clock on the player's own clock
export const MAX_DEVICES = 5;
const RIPE_MIN = 3; // a single ripe carrot is no reason to send a message

/** May a reminder go to this player now (leaving aside whether there is something to tell)? */
export function pushDue(u: PushUser, tz: number, now: number): boolean {
  if (!u.devices.length) return false;
  if (u.sent && now - u.sent < PUSH_GAP) return false;
  if (u.seen && now - u.seen < PUSH_AWAY) return false;
  if (!u.seen || now - u.seen > PUSH_GIVE_UP) return false;
  const local = new Date(now - tz * 60_000).getUTCHours();
  return local >= PUSH_HOURS[0] && local < PUSH_HOURS[1];
}

/** The most useful thing to tell a player about their worlds now, or null. */
export function whatToTell(userId: string, worlds: SavedWorld[], now: number): Tell | null {
  let best: Tell | null = null, gift: Tell | null = null;
  for (const w of worlds) {
    if (!w.members.includes(userId)) continue;
    const st = w.stats?.[userId];
    if (!st || xpOf(st) === 0) continue; // never really played here
    let ripe = 0;
    for (const [i, c] of Object.entries(w.crops ?? {}) as [string, Crop][]) {
      const def = CROPS[c.type];
      if (!def?.yields || now - c.at < def.growMs) continue;
      if (w.tiles[Number(i)] === TILE.HIVE && w.builtBy?.[Number(i)] !== userId) continue; // others' bees
      ripe++;
    }
    const animals = (w.animals ?? []).filter((a) => a.owner === userId && a.readyAt !== null && a.readyAt <= now).length;
    const t: Tell | null = ripe >= RIPE_MIN ? { k: "ripe", n: ripe, world: w.name, code: w.code }
      : animals > 0 ? { k: "animals", n: animals, world: w.name, code: w.code } : null;
    if (t && (!best || (t.k === "ripe" ? t.n + 1000 : t.n) > (best.k === "ripe" ? best.n + 1000 : best.n))) best = t;
    const today = dayNumber(now);
    if (!gift && st.dailyDay !== today) gift = { k: "daily", n: nextStreak(st.dailyDay, st.dailyStreak, today), world: w.name, code: w.code };
  }
  return best ?? gift;
}

/** A push address that looks like one (https, sensible lengths) – anything else is refused. */
export function validSub(s: unknown): s is PushSub {
  const x = s as PushSub;
  return !!x && typeof x.endpoint === "string" && x.endpoint.length < 1000 && /^https:\/\//.test(x.endpoint)
    && typeof x.keys?.p256dh === "string" && x.keys.p256dh.length < 200 && typeof x.keys?.auth === "string" && x.keys.auth.length < 100;
}

export class Push {
  private data: PushFile = { vapid: { publicKey: "", privateKey: "" }, users: {} };
  private saving: Promise<void> = Promise.resolve();
  private timer: NodeJS.Timeout | null = null;
  /**
   * `contact`: who the push services can write to about problems (PUSH_CONTACT, "mailto:…" or "https://…"); without
   * it, the game's own address as players open it. `sink`: for tests, a file that gets the messages instead.
   */
  constructor(private file: string, private opts: { contact?: string; sink?: string } = {}) {}

  async load() {
    try { this.data = JSON.parse(await readFile(this.file, "utf8")) as PushFile; } catch { /* first start */ }
    this.data.users ??= {};
    if (!this.data.vapid?.publicKey) { this.data.vapid = webpush.generateVAPIDKeys(); await this.save(); }
  }

  publicKey() { return this.data.vapid.publicKey; }
  devices(userId: string) { return this.data.users[userId]?.devices.length ?? 0; }

  /** A device switched reminders on (a device belongs to one player: it leaves any other player it was with). */
  subscribe(userId: string, sub: unknown, lang: unknown, tz: unknown, origin?: string): boolean {
    if (!validSub(sub)) return false;
    for (const [id, u] of Object.entries(this.data.users)) {
      u.devices = u.devices.filter((d) => d.sub.endpoint !== sub.endpoint);
      if (!u.devices.length && id !== userId) delete this.data.users[id];
    }
    const u = (this.data.users[userId] ??= { devices: [] });
    const offset = Math.round(Number(tz));
    u.devices.push({ sub: { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } },
      lang: lang === "de" ? "de" : "en", tz: Math.abs(offset) <= 14 * 60 ? offset : 0, at: Date.now() });
    if (u.devices.length > MAX_DEVICES) u.devices.shift();
    u.seen = Date.now();
    if (!this.data.contact && origin && /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin)) this.data.contact = origin;
    void this.save();
    return true;
  }
  unsubscribe(userId: string, endpoint: unknown) {
    const u = this.data.users[userId];
    if (!u) return;
    u.devices = u.devices.filter((d) => d.sub.endpoint !== endpoint);
    if (!u.devices.length) delete this.data.users[userId];
    void this.save();
  }
  /** The player is in the game (or just left it): no reminder for a while. */
  seen(userId: string) {
    const u = this.data.users[userId];
    if (u) { u.seen = Date.now(); void this.save(); }
  }
  /** An account was deleted. */
  forget(userId: string) {
    if (this.data.users[userId]) { delete this.data.users[userId]; void this.save(); }
  }

  /** Look every `everyMs` whether someone should get a reminder. */
  start(everyMs: number, worlds: () => SavedWorld[], online: (userId: string) => boolean) {
    this.timer = setInterval(() => void this.check(Date.now(), worlds(), online), everyMs);
  }
  stop() { if (this.timer) clearInterval(this.timer); }

  async check(now: number, worlds: SavedWorld[], online: (userId: string) => boolean) {
    for (const [userId, u] of Object.entries(this.data.users)) {
      if (online(userId)) { u.seen = now; continue; }
      if (!pushDue(u, u.devices[0]?.tz ?? 0, now)) continue;
      const tell = whatToTell(userId, worlds, now);
      if (!tell) continue;
      u.sent = now;
      for (const d of [...u.devices]) await this.send(userId, d, tell);
    }
    await this.save();
  }

  private async send(userId: string, d: Device, tell: Tell) {
    const payload = JSON.stringify({ ...tell, lang: d.lang });
    if (this.opts.sink) { await appendFile(this.opts.sink, JSON.stringify({ user: userId, endpoint: d.sub.endpoint, ...JSON.parse(payload) }) + "\n"); return; }
    try {
      await webpush.sendNotification(d.sub, payload, {
        TTL: 6 * 3600, urgency: "low",
        vapidDetails: { subject: this.opts.contact || this.data.contact || "mailto:push@localhost", ...this.data.vapid },
      });
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) this.unsubscribe(userId, d.sub.endpoint); // the device dropped it
      else console.error("push failed", code ?? (e as Error).message);
    }
  }

  private save() {
    this.saving = this.saving.then(async () => {
      await mkdir(dirname(this.file), { recursive: true });
      await writeFile(this.file + ".tmp", JSON.stringify(this.data));
      await rename(this.file + ".tmp", this.file);
    }).catch((e) => console.error("saving push.json failed", e));
    return this.saving;
  }
}
