// Small helpers used across the server's world code.
import { HOME, VEHICLES, type ItemId, type VehicleKind } from "@mpgame/shared";

/** Positions are sent with two decimals. */
export const round = (n: number) => Math.round(n * 100) / 100;
export const isVehicleKind = (v: unknown): v is VehicleKind => typeof v === "string" && (VEHICLES as string[]).includes(v);
export const isVehicle = (item: ItemId): item is VehicleKind => isVehicleKind(item);
/** Player collision half-size in tiles. */
export const HALF = 0.3;
/** Where new players start: the middle of a tile, so a new player blocks only one. */
export const SPAWN = { x: HOME.x + 0.5, y: HOME.y + 0.5 };
