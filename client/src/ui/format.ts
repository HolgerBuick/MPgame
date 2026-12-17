// Writing amounts and times for people: "3 🪵 + 1 🪨", "4 min".
import { CROPS, ITEMS, type Inventory, type ItemId } from "@mpgame/shared";
import { itemName, lang, t } from "../i18n";
import { inv } from "./state";

// ---- Small helpers for amounts ----
export const have = (k: ItemId) => inv[k] ?? 0;
export const list = (items: Inventory) => (Object.entries(items) as [ItemId, number][]).map(([k, n]) => `${n} ${ITEMS[k].icon}`).join(" + ");
export const missing = (cost: Inventory): Inventory => {
  const out: Inventory = {};
  for (const [k, n] of Object.entries(cost) as [ItemId, number][]) if (have(k) < n) out[k] = n - have(k);
  return out;
};
export const named = (items: Inventory) => (Object.entries(items) as [ItemId, number][]).map(([k, n]) => `${n} ${ITEMS[k].icon} ${itemName(k)}`).join(", ");
export const duration = (ms: number) => (ms >= 90_000 ? `${Math.round(ms / 60_000)} min` : `${Math.round(ms / 1000)} s`);
export const seedCrop = (k: ItemId) => Object.values(CROPS).find((c) => c.seed === k);
/** A date and time, short ("17.12.26, 14:05"), or "never". */
export const when = (ms: number | null) => (ms ? new Date(ms).toLocaleString(lang, { dateStyle: "short", timeStyle: "short" }) : t("never"));
