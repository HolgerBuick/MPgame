// Companions: a pet that trots after the figure and that everybody sees. Only for joy (and somewhere to put coins):
// it does nothing for the economy. Bought once, then it can be taken along or sent home at any time.
// Saved in the player's stats: "pet:<id>" = 1 when owned, "pet" = which one is along (petCode; 0: none).

export type PetId = "dog" | "cat" | "duck" | "bunny";
export const PET_PRICES: Record<PetId, number> = { dog: 250, cat: 250, duck: 400, bunny: 400 };
/** The order is part of the save format (petCode): only add at the end. */
export const PET_IDS: PetId[] = ["dog", "cat", "duck", "bunny"];
export const PET_ICONS: Record<PetId, string> = { dog: "🐶", cat: "🐱", duck: "🦆", bunny: "🐰" };
export const petCode = (id: PetId) => PET_IDS.indexOf(id) + 1;
export const petOf = (code: number | undefined): PetId | null => PET_IDS[(code ?? 0) - 1] ?? null;
