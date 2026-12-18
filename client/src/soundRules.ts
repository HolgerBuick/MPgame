// Which sound goes with which event: all of these decisions in one place (pure functions, the game calls play()).
import { ITEMS, RAM_HP, TILE, TILES, isSolid, type Inventory, type ItemId, type VehicleKind } from "@mpgame/shared";
import type { Sfx } from "./sfx";

/** A tile near me changed from `before` to `after` (`by`: someone built it; `wasBuilt`: it had been built; `damaged`: rammed). */
export function tileSound(before: number, after: number, by: string | null | undefined, wasBuilt: boolean, damaged: boolean): Sfx | null {
  if (RAM_HP[before] && after === TILE.GRASS && damaged) return "crash"; // rammed to pieces
  if (before === TILE.TREE) return "chop";
  if (before === TILE.STONE || before === TILE.ORE || before === TILE.GOLD) return "mine";
  if (after === TILE.SOIL && before !== TILE.SOIL) return "till";
  if (by) return "build";
  if (TILES[before] && !isSolid(after) && wasBuilt) return "remove";
  return null;
}

/** Something was planted on a tile near me (a crop appeared where there was none). */
export function cropSound(had: boolean, has: boolean, watered = false): Sfx | null {
  if (watered) return "splash"; // a watering can (the rain waters quietly)
  return !had && has ? "sow" : null;
}

/** Things were moved for me. */
export function movedSound(into: VehicleKind | "store" | "bag" | "gone"): Sfx {
  return into === "store" ? "store" : into === "bag" ? "unload" : into === "gone" ? "toss" : "load";
}

/** My backpack changed (not by a move: those have their own sound). */
export function invSound(before: Inventory, after: Inventory): Sfx | null {
  const diff = (k: ItemId) => (after[k] ?? 0) - (before[k] ?? 0);
  const ids = Object.keys(ITEMS) as ItemId[];
  if (diff("coins") > 0) return "coins"; // sold
  if (diff("coins") < 0 && ids.some((k) => k !== "coins" && diff(k) > 0)) return "buy";
  if (ids.some((k) => ITEMS[k].kind === "produce" && diff(k) > 0)) return "harvest";
  if (ids.some((k) => diff(k) > 0)) return "pickup";
  return null; // only paid something: the build / sow sound says it
}

export interface Ride { flying: boolean; tractor: boolean; trailer: boolean }
/** I got into or out of a vehicle (landing and take-off included). */
export function rideSound(was: Ride, now: Ride, crashed: boolean): Sfx | null {
  if (now.flying && !was.flying) return "takeoff";
  if (!now.flying && was.flying) return crashed ? null : "landing";
  if (now.tractor && !was.tractor) return "getOn";
  if (!now.tractor && was.tractor) return "getOff";
  if (now.trailer !== was.trailer) return "hitch";
  return null;
}
