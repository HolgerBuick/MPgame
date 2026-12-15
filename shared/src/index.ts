// Shared between server and client: constants and the network protocol.

export const WORLD_W = 64;
export const WORLD_H = 64;
export const MAX_PLAYERS_PER_WORLD = 8;
export const TICK_RATE = 20; // server ticks per second
export const PLAYER_SPEED = 4; // tiles per second
export const REACH = 4; // how far (in tiles) a player may edit the world
/** Players further away than this (in tiles) are not sent to a client. */
export const INTEREST_RADIUS = 24;

/** Tile ids. Content lives in data tables like this so new tiles are easy to add. */
export const TILES = [
  { id: 0, name: "Grass", color: 0x4a9d4a, solid: false },
  { id: 1, name: "Water", color: 0x2f6fd6, solid: true },
  { id: 2, name: "Stone", color: 0x8a8a8a, solid: true },
  { id: 3, name: "Sand", color: 0xe0cf8a, solid: false },
  { id: 4, name: "Tree", color: 0x1f5d2a, solid: true },
] as const;

export function isSolid(tile: number): boolean {
  return TILES[tile]?.solid ?? true;
}

export interface PlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
}

export interface WorldInfo {
  id: string;
  code: string;
  name: string;
  owner: string;
  players: number; // currently online
}

// ---- Client -> server (WebSocket) ----
export type ClientMsg =
  | { t: "input"; dx: number; dy: number } // direction, each -1..1
  | { t: "set"; x: number; y: number; tile: number };

// ---- Server -> client (WebSocket) ----
export type ServerMsg =
  | { t: "welcome"; you: string; world: { name: string; code: string; w: number; h: number; tiles: number[] } }
  | { t: "state"; tick: number; players: PlayerState[] }
  | { t: "tile"; x: number; y: number; tile: number }
  | { t: "error"; message: string };
