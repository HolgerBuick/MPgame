// The clock of the world: day and night, and the seasons. Pure functions of the time, the same for everybody (like
// the weather), so server and client agree without any messages.
import { dayNumber } from "./progress.ts";
import type { CropId } from "./farming.ts";
import type { ItemId } from "./items.ts";

// ---- Day and night ----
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
export const isNight = (now: number) => darkness(dayTime(now)) > 0.5;

// ---- Seasons: one a week, spring → summer → autumn → winter (a week runs Monday to Sunday) ----
export type Season = "spring" | "summer" | "autumn" | "winter";
export const SEASONS: Season[] = ["spring", "summer", "autumn", "winter"];
const WEEK_MS = 7 * 86_400_000;
/** (3: the week of 14 December 2026 is winter) */
const SEASON_SHIFT = 3;
export const weekOf = (now: number) => Math.floor((dayNumber(now) + 3) / 7); // day 0 was a Thursday
export const seasonAt = (now: number): Season => SEASONS[(weekOf(now) + SEASON_SHIFT) % 4];
/** When the current season ends (ms). */
export const seasonEnds = (now: number) => (weekOf(now) + 1) * WEEK_MS - 3 * 86_400_000 - 3_600_000;
export const SEASON_ICON: Record<Season, string> = { spring: "🌸", summer: "☀️", autumn: "🍂", winter: "❄️" };
/** What season seeds grow into when sown now: each season has its own plant. */
export const SEASON_CROP: Record<Season, CropId & ItemId> = { spring: "strawberry", summer: "sunflower", autumn: "corn", winter: "cabbage" };
export const SEASON_CROPS: (CropId & ItemId)[] = SEASONS.map((s) => SEASON_CROP[s]);

// ---- Surprises ----
/** Now and then a harvest is a prize crop: this many more of the crop (PRIZE_EXTRA) on top. */
export const PRIZE_CHANCE = 0.04;
export const PRIZE_EXTRA = 2;
/** At night a rare fish bites (before everything else is tried). */
export const NIGHT_FISH_CHANCE = 0.08;
