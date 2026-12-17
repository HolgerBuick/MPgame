// The time of day: the same for everyone (it follows the clock). Pure functions, no drawing.

/** One in-game day, in real milliseconds (everyone sees the same time of day). */
export const DAY_MS = 24 * 60 * 1000;

/** 0 = midnight, 0.25 = morning, 0.5 = noon, 0.75 = evening */
export const dayTime = (now: number) => (now / DAY_MS + 0.3) % 1;

/** How dark it is: 0 by day, 1 in the middle of the night (with dawn and dusk in between). */
export function darkness(t: number) {
  // day from 0.16 to 0.82, night from 0.88 to 0.1 (about a quarter of the time), smooth in between
  const ramp = (a: number, b: number, v: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  if (t >= 0.16 && t <= 0.82) return 0;
  if (t > 0.82) return ramp(0.82, 0.88, t);
  if (t < 0.1) return 1;
  return 1 - ramp(0.1, 0.16, t);
}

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
