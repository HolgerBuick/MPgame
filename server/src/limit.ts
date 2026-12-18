// Against floods: limits that a normal player never reaches, so one misbehaving client can't slow everybody down.

/**
 * A token bucket: up to `size` at once, refilled at `perSec`. Each message takes one; when none is left the message
 * is dropped. (Steering sends at most 20 a second, a quick swipe over many tiles a burst of a few dozen.)
 */
export class Bucket {
  private tokens: number;
  private at: number;
  constructor(private size: number, private perSec: number, now = Date.now()) {
    this.tokens = size;
    this.at = now;
  }
  take(now = Date.now()): boolean {
    this.tokens = Math.min(this.size, this.tokens + ((now - this.at) / 1000) * this.perSec);
    this.at = now;
    if (this.tokens < 1) return false;
    this.tokens -= 1;
    return true;
  }
}

/** At most `max` events per key within `windowMs` (failed logins, new accounts per address). */
export class Window {
  private seen = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  full(key: string, now = Date.now()): boolean {
    return this.recent(key, now).length >= this.max;
  }
  add(key: string, now = Date.now()) {
    this.seen.set(key, [...this.recent(key, now), now]);
    if (this.seen.size > 10_000) for (const k of [...this.seen.keys()]) this.recent(k, now); // forget old addresses
  }
  private recent(key: string, now: number) {
    const r = (this.seen.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (r.length) this.seen.set(key, r); else this.seen.delete(key);
    return r;
  }
}

/** Messages per connection: a burst of MSG_BURST, MSG_PER_SEC on average; past MSG_DROPS dropped ones it is closed. */
export const MSG_BURST = 200, MSG_PER_SEC = 50, MSG_DROPS = 200;
