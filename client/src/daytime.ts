// The time of day: the same for everyone (it follows the clock). Pure functions, no drawing.

// (the clock itself is shared with the server: night fish bite only at night)
import { darkness, seasonAt, type Season } from "@mpgame/shared";
export { DAY_MS, darkness, dayTime } from "@mpgame/shared";

/** Colour the world is multiplied with: white by day, golden at dusk and dawn, blue at night. */
export function tintAt(t: number): number {
  const d = darkness(t);
  const lerp = (a: number, b: number, k: number) => {
    const ch = (c: number, s: number) => (c >> s) & 255;
    const mix = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * k);
    return (mix(16) << 16) | (mix(8) << 8) | mix(0);
  };
  const dusk = 0xffcf9e, night = 0x6f7fc0;
  if (d <= 0) return 0xffffff;
  if (d < 0.4) return lerp(0xffffff, dusk, d / 0.4);
  return lerp(dusk, night, (d - 0.4) / 0.6);
}

/** The season everyone has this week (tests can force one with `window.__season`). */
export function currentSeason(now = Date.now()): Season {
  return (window as unknown as { __season?: Season }).__season ?? seasonAt(now);
}
