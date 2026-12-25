// The landscape's pictures, drawn in code into one texture ("tiles") that the tilemap layers use.
//
// The map is drawn in two layers:
//   ground  – grass (in several variants, some with flowers), sand with a grassy fringe, water with a foamy
//             shore where it meets land, field soil, wooden floor, stone path;
//   objects – everything standing on the ground (trees, rocks, fences, buildings…) on a transparent background,
//             with a soft shadow. Fences and walls join up with their neighbours.
// Which picture a tile gets depends on its neighbours (shores, fringes, fences), see groundFrame / objectFrame.
// Frames 0…TILES.length-1 are each tile type as a whole (ground + object), used as icons in the menus.
import type Phaser from "phaser";
import { TILE, TILES, WORLD_H, WORLD_W, type Season } from "@mpgame/shared";

type G = Phaser.GameObjects.Graphics;
const COLS = 16;
/** Room around each picture while drawing: a shadow reaching past its tile must not end up in the next picture. */
const PAD = 8;

// ---- frame numbers ----
const N_TYPES = TILES.length;
let next = N_TYPES;
const take = (n: number) => { const f = next; next += n; return f; };
const F = {
  grass: take(6), // variants: plain, tufts, more tufts, flowers, clover, pebbles
  sand: take(16), // by which sides have grass next to them (N=1, E=2, S=4, W=8)
  water: take(16), // by which sides have land next to them
  soil: take(16), // by which sides are not field (grass grows over the edge there)
  floor: take(1),
  path: take(16), // by which sides are not path or floor
  sea: take(3), // open water, with waves in different places
  // objects (transparent)
  tree: take(4), // round, fir, double crown, fruit tree
  stone: take(3), // one boulder, two stones, a mossy one
  ore: take(1),
  gold: take(1),
  fence: take(16), // by which sides join another fence, gate or wall
  wall: take(16),
  gate: take(2), // across a horizontal fence, across a vertical one
  scarecrow: take(1),
  store: take(1),
  market: take(1),
  bridge: take(2), // planks running north-south, east-west
  flak: take(1),
  kitchen: take(1),
  landmark: take(1), // the building site; the building itself is drawn over it by stage (landmarks.ts)
  flowers: take(4), // colours: red, yellow, blue, pink (from the tile's position)
  bench: take(1),
  lantern: take(1),
  well: take(1),
  hedge: take(16), // by which sides join another hedge
  house: take(3), // hut, cottage, manor
  hive: take(1),
  flotsam: take(1), // washed up on the beach
  rare: take(4), // the visiting boat's decorations: gnome, parasol, campfire, fountain
};
const FRAMES = next;
/** How many pictures the "tiles" texture holds. */
export const FRAME_COUNT = FRAMES;
const ROWS = Math.ceil(FRAMES / COLS);

/** Where frame f sits in the "tiles" texture (top-left pixel of the tile itself). */
export function framePos(f: number, size: number) {
  return { x: (f % COLS) * (size + 2) + 1, y: Math.floor(f / COLS) * (size + 2) + 1 };
}

// ---- which frame a tile gets ----
/** A stable pseudo-random number 0…1 for a tile position (grass variants, decorations). */
export const tileHash = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const at = (tiles: ArrayLike<number>, x: number, y: number) =>
  x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H ? TILE.WATER : tiles[y * WORLD_W + x];
const isWet = (t: number) => t === TILE.WATER || t === TILE.BRIDGE;
const isSand = (t: number) => t === TILE.SAND || t === TILE.FLOTSAM; // flotsam lies on sand
const mask = (tiles: ArrayLike<number>, x: number, y: number, f: (t: number) => boolean) =>
  (f(at(tiles, x, y - 1)) ? 1 : 0) | (f(at(tiles, x + 1, y)) ? 2 : 0) | (f(at(tiles, x, y + 1)) ? 4 : 0) | (f(at(tiles, x - 1, y)) ? 8 : 0);

function grassFrame(x: number, y: number) {
  const r = tileHash(x, y);
  return F.grass + (r < 0.42 ? 0 : r < 0.66 ? 1 : r < 0.8 ? 2 : r < 0.87 ? 3 : r < 0.94 ? 4 : 5);
}

/** The ground picture for tile (x, y). */
export function groundFrame(tiles: ArrayLike<number>, x: number, y: number): number {
  const t = at(tiles, x, y);
  switch (t) {
    case TILE.WATER:
    case TILE.BRIDGE: {
      const m = mask(tiles, x, y, (n) => !isWet(n));
      return m ? F.water + m : F.sea + Math.floor(tileHash(x + 2, y + 9) * 3);
    }
    case TILE.SAND:
    case TILE.FLOTSAM:
      return F.sand + mask(tiles, x, y, (n) => !isWet(n) && !isSand(n));
    case TILE.SOIL: return F.soil + mask(tiles, x, y, (n) => n !== TILE.SOIL);
    case TILE.FLOOR: return F.floor;
    case TILE.PATH: return F.path + mask(tiles, x, y, (n) => n !== TILE.PATH && n !== TILE.FLOOR && n !== TILE.BRIDGE);
    default: return grassFrame(x, y);
  }
}

/** The object standing on tile (x, y), or -1. */
export function objectFrame(tiles: ArrayLike<number>, x: number, y: number): number {
  const t = at(tiles, x, y);
  const joins = (n: number) => n === TILE.FENCE || n === TILE.GATE || n === TILE.WALL;
  switch (t) {
    case TILE.TREE: return F.tree + Math.floor(tileHash(x + 11, y + 5) * 4);
    case TILE.STONE: return F.stone + Math.floor(tileHash(x + 3, y + 13) * 3);
    case TILE.ORE: return F.ore;
    case TILE.GOLD: return F.gold;
    case TILE.FENCE: return F.fence + mask(tiles, x, y, joins);
    case TILE.WALL: return F.wall + mask(tiles, x, y, joins);
    case TILE.GATE: { const m = mask(tiles, x, y, joins); return F.gate + ((m & 5) && !(m & 10) ? 1 : 0); }
    case TILE.SCARECROW: return F.scarecrow;
    case TILE.STORE: return F.store;
    case TILE.MARKET: return F.market;
    case TILE.FLAK: return F.flak;
    case TILE.KITCHEN: return F.kitchen;
    case TILE.LANDMARK: return F.landmark;
    case TILE.FLOWERS: return F.flowers + Math.floor(tileHash(x + 7, y + 3) * 4);
    case TILE.BENCH: return F.bench;
    case TILE.LANTERN: return F.lantern;
    case TILE.WELL: return F.well;
    case TILE.HEDGE: return F.hedge + mask(tiles, x, y, (n) => n === TILE.HEDGE);
    case TILE.HOUSE1: return F.house;
    case TILE.HOUSE2: return F.house + 1;
    case TILE.HOUSE3: return F.house + 2;
    case TILE.HIVE: return F.hive;
    case TILE.FLOTSAM: return F.flotsam;
    case TILE.GNOME: case TILE.PARASOL: case TILE.CAMPFIRE: case TILE.FOUNTAIN: return F.rare + t - TILE.GNOME;
    case TILE.BRIDGE: { const m = mask(tiles, x, y, (n) => !isWet(n) || n === TILE.BRIDGE); return F.bridge + ((m & 10) && !(m & 5) ? 1 : 0); }
    default: return -1;
  }
}

// ---- drawing ----
const C = {
  grass: 0x5aa94f, grassDark: 0x4c9443, grassLight: 0x72c062,
  sand: 0xe9d6a0, sandDark: 0xd8c084,
  water: 0x3b7fd9, waterLight: 0x67a7ec, foam: 0xf4fbff,
  shadow: 0x000000,
  // tree crowns: dark underside, body, light top, highlight
  leaf: [0x1e6a2c, 0x2a8a3b, 0x45a856, 0x6cc174],
};
/** What changes with the season: meadow and tree colours, flowers, blossoms and snow. */
const SEASON_LOOK: Record<Season, { grass: number[]; leaf: number[]; flowers: boolean; blossom?: number; snow?: boolean }> = {
  spring: { grass: [0x62b552, 0x52a046, 0x7fcc6a], leaf: [0x23753a, 0x34984a, 0x55b864, 0x7fd08a], flowers: true, blossom: 0xffb8d8 },
  summer: { grass: [0x5aa94f, 0x4c9443, 0x72c062], leaf: [0x1e6a2c, 0x2a8a3b, 0x45a856, 0x6cc174], flowers: true },
  autumn: { grass: [0x8ea64a, 0x7a9040, 0xa8b85a], leaf: [0x8a3a16, 0xc0601e, 0xe08a2a, 0xf2b24a], flowers: false },
  winter: { grass: [0x9fb89a, 0x86a382, 0xdfe8e2], leaf: [0x1d4f35, 0x2a6646, 0x3d7d58, 0x5f9a78], flowers: false, snow: true },
};
let look = SEASON_LOOK.summer;
/** Picks the colours for the next makeTileTexture (the season only changes once a week: a reload is enough). */
export function setSeason(s: Season) {
  look = SEASON_LOOK[s];
  [C.grass, C.grassDark, C.grassLight] = look.grass;
  C.leaf = look.leaf;
}
/** The colour of the open sea around the islands (the camera background). */
export const SEA_COLOR = C.water;

function drawGrass(g: G, x: number, y: number, s: number, v: number) {
  g.fillStyle(C.grass).fillRect(x, y, s, s);
  const tufts: number[][][] = [
    [[6, 8], [22, 20]],
    [[5, 7], [19, 4], [12, 18], [25, 22]],
    [[5, 7], [19, 4], [12, 18], [25, 22], [4, 26], [27, 10]],
    [[6, 22], [24, 6]],
    [[25, 5]], // clover
    [[5, 6]], // pebbles
  ];
  for (const [bx, by] of tufts[v]) {
    g.fillStyle(C.grassDark).fillRect(x + bx, y + by, 1.5, 4).fillRect(x + bx + 2, y + by - 1, 1.5, 5);
    g.fillStyle(C.grassLight).fillRect(x + bx + 1, y + by + 1, 1, 3);
  }
  if (look.snow && v >= 1) { // patches of snow
    g.fillStyle(0xf6fbff, 0.9).fillEllipse(x + 9 + v * 3, y + 12, 10, 5);
    if (v >= 2) g.fillEllipse(x + 22, y + 24 - v * 2, 8, 4);
  }
  if (v === 4) { // a patch of clover
    for (const [bx, by] of [[10, 11], [15, 16], [21, 22], [9, 24]]) {
      g.fillStyle(C.grassLight).fillCircle(x + bx, y + by, 1.8).fillCircle(x + bx + 3, y + by, 1.8).fillCircle(x + bx + 1.5, y + by - 2.5, 1.8);
    }
  }
  if (v === 5) { // two pebbles
    g.fillStyle(C.shadow, 0.18).fillEllipse(x + 12, y + 21, 7, 3).fillEllipse(x + 21, y + 11, 5, 2.5);
    g.fillStyle(0xb9c0b0).fillEllipse(x + 11, y + 20, 6, 4).fillEllipse(x + 20, y + 10, 4, 3);
  }
  if (v === 3 && look.flowers) { // a few flowers
    for (const [bx, by, c] of [[10, 10, 0xffffff], [20, 16, 0xffe14d], [13, 24, 0xff8fb8], [25, 27, 0xffffff]] as const) {
      g.fillStyle(c).fillCircle(x + bx, y + by, 1.6);
      g.fillStyle(0xffc23d).fillCircle(x + bx, y + by, 0.7);
    }
  }
}

/** Grass growing over the sides m (N=1, E=2, S=4, W=8) of a field or path, so they don't end in a hard line. */
function fringe(g: G, x: number, y: number, s: number, m: number) {
  g.fillStyle(C.grass);
  for (const side of [1, 2, 4, 8]) {
    if (!(m & side)) continue;
    for (let k = 0; k <= 8; k++) {
      const a = k * 4, d = 1.6 + ((k * 7) % 3) * 0.7;
      if (side === 1) g.fillCircle(x + a, y, d);
      if (side === 2) g.fillCircle(x + s, y + a, d);
      if (side === 4) g.fillCircle(x + a, y + s, d);
      if (side === 8) g.fillCircle(x, y + a, d);
    }
  }
}

function drawSand(g: G, x: number, y: number, s: number, m: number) {
  g.fillStyle(C.sand).fillRect(x, y, s, s);
  g.fillStyle(C.sandDark);
  for (const [bx, by] of [[6, 6], [20, 10], [12, 22], [26, 26], [3, 17], [16, 3]]) g.fillRect(x + bx, y + by, 1.5, 1.5);
  // a wavy grassy fringe on the sides next to grass
  for (const side of [1, 2, 4, 8]) {
    if (!(m & side)) continue;
    g.fillStyle(C.grass);
    for (let k = 0; k < 8; k++) {
      const a = k * 4 + 2, d = 3 + ((k * 7) % 3);
      if (side === 1) g.fillCircle(x + a, y, d);
      if (side === 2) g.fillCircle(x + s, y + a, d);
      if (side === 4) g.fillCircle(x + a, y + s, d);
      if (side === 8) g.fillCircle(x, y + a, d);
    }
  }
}

/** Two little waves; open water has three arrangements so the sea doesn't look like wallpaper. */
function drawWaves(g: G, x: number, y: number, v: number) {
  const waves = [[[5, 10], [19, 23]], [[16, 6], [6, 20]], [[9, 27], [20, 14]]][v];
  g.lineStyle(1.5, 0x5f9be6, 0.8);
  for (const [wx, wy] of waves) g.lineBetween(x + wx, y + wy, x + wx + 3, y + wy - 1.5).lineBetween(x + wx + 3, y + wy - 1.5, x + wx + 7, y + wy);
}

/** Where two shores meet, the corner is rounded off with sand and foam instead of ending square. */
function roundCorner(g: G, cx: number, cy: number, sx: number, sy: number) {
  const r = 13;
  const arc = Array.from({ length: 9 }, (_, k) => {
    const a = (k / 8) * (Math.PI / 2);
    return { x: cx + sx * r * (1 - Math.sin(a)), y: cy + sy * r * (1 - Math.cos(a)) };
  });
  g.fillStyle(C.sand).fillPoints([{ x: cx, y: cy }, ...arc], true);
  g.fillStyle(C.foam, 0.9);
  for (const p of arc) g.fillCircle(p.x + sx * 0.8, p.y + sy * 0.8, 1.8);
}

function drawWater(g: G, x: number, y: number, s: number, m: number) {
  g.fillStyle(C.water).fillRect(x, y, s, s);
  drawWaves(g, x, y, 0);
  // shallow water and foam along the shore
  for (const side of [1, 2, 4, 8]) {
    if (!(m & side)) continue;
    for (const [w, a] of [[13, 0.45], [7, 0.9]] as const) {
      g.fillStyle(C.waterLight, a);
      if (side === 1) g.fillRect(x, y, s, w);
      if (side === 2) g.fillRect(x + s - w, y, w, s);
      if (side === 4) g.fillRect(x, y + s - w, s, w);
      if (side === 8) g.fillRect(x, y, w, s);
    }
  }
  for (const side of [1, 2, 4, 8]) {
    if (!(m & side)) continue;
    g.fillStyle(C.foam, 0.85);
    for (let k = 0; k < 8; k++) {
      const a = k * 4 + 2, r = 1.6 + ((k * 5) % 3) * 0.5;
      if (side === 1) g.fillCircle(x + a, y + 2.5, r);
      if (side === 2) g.fillCircle(x + s - 2.5, y + a, r);
      if (side === 4) g.fillCircle(x + a, y + s - 2.5, r);
      if (side === 8) g.fillCircle(x + 2.5, y + a, r);
    }
  }
  for (const [a, b, cx, cy, sx, sy] of [[1, 8, 0, 0, 1, 1], [1, 2, s, 0, -1, 1], [4, 2, s, s, -1, -1], [4, 8, 0, s, 1, -1]]) {
    if (m & a && m & b) roundCorner(g, x + cx, y + cy, sx, sy);
  }
}

function drawSoil(g: G, x: number, y: number, s: number, m: number) {
  g.fillStyle(0x7d5433).fillRect(x, y, s, s);
  for (const ry of [5, 13, 21]) {
    g.fillStyle(0x5c3c22).fillRoundedRect(x + 2, y + ry, s - 4, 4, 2);
    g.fillStyle(0x94683f).fillRect(x + 3, y + ry + 4, s - 6, 1);
  }
  fringe(g, x, y, s, m);
}
function drawFloor(g: G, x: number, y: number, s: number) {
  g.fillStyle(0xc99a5b).fillRect(x, y, s, s);
  g.fillStyle(0xa87a40);
  for (const ry of [0, 8, 16, 24]) g.fillRect(x, y + ry, s, 1);
  g.fillRect(x + 10, y, 1, 8).fillRect(x + 22, y + 8, 1, 8).fillRect(x + 6, y + 16, 1, 8).fillRect(x + 18, y + 24, 1, 8);
  g.fillStyle(0xdcb478);
  for (const ry of [1, 9, 17, 25]) g.fillRect(x, y + ry, s, 1);
}
/** A trodden earth path with cobbles; neighbouring path tiles run into each other. */
function drawPath(g: G, x: number, y: number, s: number, m: number) {
  g.fillStyle(0xc2a878).fillRect(x, y, s, s);
  const stones = [[8, 7, 11, 8], [23, 9, 9, 7], [15, 17, 12, 9], [6, 25, 8, 7], [26, 25, 9, 8]];
  g.fillStyle(0x8f8676);
  for (const [bx, by, w, h] of stones) g.fillEllipse(x + bx, y + by + 1, w, h);
  g.fillStyle(0xb5ad9c);
  for (const [bx, by, w, h] of stones) g.fillEllipse(x + bx, y + by, w - 1, h - 1);
  g.fillStyle(0xcfc8b8);
  for (const [bx, by, w] of stones) g.fillEllipse(x + bx - 1.5, y + by - 1.5, w / 2.5, 2);
  fringe(g, x, y, s, m);
}

const shadow = (g: G, cx: number, cy: number, w: number, h: number) => g.fillStyle(C.shadow, 0.22).fillEllipse(cx, cy, w, h);

function drawRock(g: G, x: number, y: number, dark: number, mid: number, light: number) {
  shadow(g, x + 18, y + 26, 26, 9);
  g.fillStyle(dark).fillEllipse(x + 16, y + 19, 26, 19);
  g.fillStyle(mid).fillEllipse(x + 15, y + 16, 22, 15);
  g.fillStyle(light).fillEllipse(x + 11, y + 12, 8, 4);
}

function drawFence(g: G, m: number, x: number, y: number, s: number) {
  // rails toward the joined sides (or across, when standing alone)
  const h = m & 10 || !(m & 5), v = m & 5;
  g.fillStyle(0x9a6634);
  if (h) {
    const x0 = m & 8 || !m ? x : x + 13, x1 = m & 2 || !m ? x + s : x + 19;
    g.fillRect(x0, y + 11, x1 - x0, 3).fillRect(x0, y + 20, x1 - x0, 3);
  }
  if (v) {
    const y0 = m & 1 ? y : y + 12, y1 = m & 4 ? y + s : y + 20;
    g.fillRect(x + 12, y0, 3, y1 - y0).fillRect(x + 18, y0, 3, y1 - y0);
  }
  shadow(g, x + 17, y + 28, 10, 4);
  g.fillStyle(0x7e5128).fillRect(x + 13, y + 6, 6, 22);
  g.fillStyle(0xc08a4c).fillRect(x + 13, y + 6, 6, 2);
}

function drawWall(g: G, m: number, x: number, y: number) {
  const block = (bx: number, by: number, w: number, h: number) => {
    g.fillStyle(0x5f6266).fillRect(bx, by, w, h);
    g.fillStyle(0x8d9196);
    for (let yy = by + 1, row = 0; yy < by + h - 1; yy += 7, row++) {
      for (let xx = bx + (row % 2 ? 4 : 0); xx < bx + w - 1; xx += 9) g.fillRect(xx, yy, Math.min(8, bx + w - 1 - xx), Math.min(6, by + h - 1 - yy));
    }
    g.fillStyle(0xb0b4b8).fillRect(bx, by, w, 2);
  };
  shadow(g, x + 17, y + 29, 26, 6);
  block(x + 6, y + 5, 20, 22); // the middle
  if (m & 8) block(x, y + 5, 7, 22);
  if (m & 2) block(x + 25, y + 5, 7, 22);
  if (m & 1) block(x + 6, y, 20, 6);
  if (m & 4) block(x + 6, y + 26, 20, 6);
}

function drawObject(g: G, f: number, x: number, y: number, s: number) {
  if (f >= F.tree && f < F.tree + 4) return drawTree(g, f - F.tree, x, y);
  if (f >= F.stone && f < F.stone + 3) return drawStones(g, f - F.stone, x, y);
  if (f >= F.fence && f < F.fence + 16) return drawFence(g, f - F.fence, x, y, s);
  if (f >= F.hedge && f < F.hedge + 16) return drawHedge(g, f - F.hedge, x, y, s);
  if (f >= F.flowers && f < F.flowers + 4) return drawFlowers(g, f - F.flowers, x, y);
  if (f >= F.house && f < F.house + 3) return drawHouse(g, f - F.house, x, y, s);
  if (f >= F.wall && f < F.wall + 16) return drawWall(g, f - F.wall, x, y);
  if (f >= F.rare && f < F.rare + 4) return drawRare(g, f - F.rare, x, y);
  if (f === F.gate || f === F.gate + 1) {
    shadow(g, x + 16, y + 29, 26, 5);
    if (f === F.gate) { // in a horizontal fence: the door faces us
      g.fillStyle(0x6d4320).fillRect(x + 1, y + 4, 5, 25).fillRect(x + s - 6, y + 4, 5, 25);
      g.fillStyle(0xc4894a).fillRect(x + 7, y + 8, 18, 20);
      g.fillStyle(0x9c6a35).fillRect(x + 7, y + 13, 18, 2).fillRect(x + 7, y + 21, 18, 2).fillRect(x + 15, y + 8, 2, 20);
    } else {
      g.fillStyle(0x6d4320).fillRect(x + 12, y, 8, 5).fillRect(x + 12, y + s - 5, 8, 5);
      g.fillStyle(0xc4894a).fillRect(x + 11, y + 5, 10, 22);
      g.fillStyle(0x9c6a35).fillRect(x + 11, y + 10, 10, 2).fillRect(x + 11, y + 20, 10, 2);
    }
    return;
  }
  if (f === F.bridge || f === F.bridge + 1) {
    const ns = f === F.bridge;
    const rect = (a: number, w: number) => (ns ? g.fillRect(x + a, y, w, s) : g.fillRect(x, y + a, s, w));
    g.fillStyle(C.shadow, 0.25); rect(5, s - 7);
    g.fillStyle(0xa0703a); rect(3, s - 6);
    g.fillStyle(0x7a5228);
    for (let r = 0; r < s; r += 6) { if (ns) g.fillRect(x + 3, y + r, s - 6, 1); else g.fillRect(x + r, y + 3, 1, s - 6); }
    g.fillStyle(0x5e3e1f); rect(2, 2); rect(s - 4, 2);
    return;
  }
  switch (f) {
    case F.ore:
      drawRock(g, x, y, 0x6a4a3a, 0x9a6b4f, 0xc29274);
      g.fillStyle(0x3b3f46).fillCircle(x + 10, y + 17, 3).fillCircle(x + 19, y + 13, 2.5).fillCircle(x + 20, y + 21, 3);
      g.fillStyle(0xc0c6cf).fillCircle(x + 9, y + 16, 1).fillCircle(x + 19, y + 20, 1);
      break;
    case F.gold:
      drawRock(g, x, y, 0x676767, 0x8f8f8f, 0xbdbdbd);
      g.fillStyle(0xe0a91a).fillCircle(x + 10, y + 17, 3.5).fillCircle(x + 19, y + 13, 3).fillCircle(x + 21, y + 21, 3.5);
      g.fillStyle(0xfff1a8).fillCircle(x + 9, y + 16, 1.2).fillCircle(x + 18, y + 12, 1).fillCircle(x + 20, y + 20, 1.2);
      break;
    case F.scarecrow:
      shadow(g, x + 18, y + 29, 16, 5);
      g.fillStyle(0x8a5a2b).fillRect(x + 15, y + 8, 3, 22).fillRect(x + 5, y + 14, 23, 3);
      g.fillStyle(0xc0392b).fillRect(x + 11, y + 14, 11, 9);
      g.fillStyle(0xe8c07a).fillCircle(x + 16, y + 9, 5);
      g.fillStyle(0x5d4037).fillTriangle(x + 9, y + 6, x + 23, y + 6, x + 16, y);
      g.fillStyle(0xe0b84a).fillRect(x + 4, y + 13, 3, 6).fillRect(x + 26, y + 13, 3, 6); // straw hands
      break;
    case F.store:
      shadow(g, x + 18, y + 29, 30, 6);
      g.fillStyle(0xa83a2c).fillRect(x + 3, y + 12, s - 6, 17);
      g.fillStyle(0x8e2f23).fillRect(x + 3, y + 12, s - 6, 2);
      g.fillStyle(0x4b3226).fillTriangle(x, y + 13, x + s, y + 13, x + 16, y + 1);
      g.fillStyle(0x6b4a38).fillTriangle(x + 4, y + 12, x + s - 4, y + 12, x + 16, y + 4);
      g.fillStyle(0xf2e6d0).fillRect(x + 11, y + 17, 10, 12);
      g.lineStyle(1.5, 0xa83a2c, 1).lineBetween(x + 11, y + 17, x + 21, y + 29).lineBetween(x + 21, y + 17, x + 11, y + 29);
      break;
    case F.market:
      shadow(g, x + 17, y + 29, 30, 6);
      g.fillStyle(0x8a5a2b).fillRect(x + 4, y + 10, 3, 19).fillRect(x + s - 7, y + 10, 3, 19);
      for (let k = 0; k < 4; k++) g.fillStyle(k % 2 ? 0xffffff : 0xd83b3b).fillRect(x + 2 + k * 7, y + 3, 7, 8);
      g.fillStyle(0xb32d2d).fillRect(x + 2, y + 10, 28, 2);
      g.fillStyle(0xc4894a).fillRect(x + 5, y + 20, 22, 9);
      g.fillStyle(0xa06c35).fillRect(x + 5, y + 24, 22, 1);
      g.fillStyle(0xe8771e).fillCircle(x + 10, y + 19, 3);
      g.fillStyle(0x6fcf5a).fillCircle(x + 16, y + 19, 3);
      g.fillStyle(0xe6b422).fillCircle(x + 22, y + 19, 3);
      break;
    case F.flak:
      shadow(g, x + 17, y + 26, 28, 10);
      g.fillStyle(0xc9b27a).fillCircle(x + s / 2, y + s / 2 + 3, 12);
      g.fillStyle(0xa8915c);
      for (let k = 0; k < 8; k++) g.fillCircle(x + s / 2 + Math.cos(k * Math.PI / 4) * 10, y + s / 2 + 3 + Math.sin(k * Math.PI / 4) * 10, 3);
      g.fillStyle(0x4a5a3a).fillCircle(x + s / 2, y + s / 2 + 3, 6);
      g.fillStyle(0x2e3a25).fillRect(x + s / 2 - 2, y + 3, 4, 16).fillRect(x + s / 2 + 3, y + 5, 3, 14);
      break;
    case F.kitchen: // a small stone cottage with a chimney and a glowing window
      shadow(g, x + 18, y + 29, 30, 6);
      g.fillStyle(0xd9cdb8).fillRect(x + 3, y + 13, s - 6, 16);
      g.fillStyle(0xb9ab93);
      for (const [bx, by] of [[5, 16], [14, 20], [22, 15], [7, 24], [20, 25]]) g.fillRect(x + bx, y + by, 5, 3);
      g.fillStyle(0x7a4b32).fillRect(x + 22, y + 1, 5, 9); // chimney
      g.fillStyle(0x8c3b2a).fillTriangle(x, y + 14, x + s, y + 14, x + 16, y + 3);
      g.fillStyle(0xa94c36).fillTriangle(x + 4, y + 13, x + s - 4, y + 13, x + 16, y + 5);
      g.fillStyle(0x5b3a24).fillRect(x + 6, y + 19, 7, 10); // door
      g.fillStyle(0xffc95c).fillRect(x + 18, y + 18, 8, 6); // window, the fire inside
      g.fillStyle(0x5b3a24).fillRect(x + 21, y + 18, 1, 6).fillRect(x + 18, y + 20, 8, 1);
      break;
    case F.bench: // a wooden bench seen from the front
      shadow(g, x + 17, y + 26, 28, 6);
      g.fillStyle(0x5e3e1f).fillRect(x + 6, y + 19, 3, 9).fillRect(x + s - 9, y + 19, 3, 9);
      g.fillStyle(0xb07a40).fillRect(x + 3, y + 17, s - 6, 4);
      g.fillStyle(0x9c6a35).fillRect(x + 3, y + 9, s - 6, 3).fillRect(x + 3, y + 13, s - 6, 3);
      g.fillStyle(0x5e3e1f).fillRect(x + 5, y + 8, 2, 11).fillRect(x + s - 7, y + 8, 2, 11);
      break;
    case F.lantern: // a post with a warm lamp
      shadow(g, x + 17, y + 28, 12, 4);
      g.fillStyle(0x2f2f35).fillRect(x + 15, y + 9, 3, 19).fillRect(x + 12, y + 27, 9, 2);
      g.fillStyle(0x2f2f35).fillRect(x + 11, y + 3, 11, 2).fillRect(x + 11, y + 13, 11, 2);
      g.fillStyle(0xffd970).fillRect(x + 12, y + 5, 9, 8);
      g.fillStyle(0xfff4c2).fillRect(x + 14, y + 6, 3, 5);
      g.fillStyle(0x2f2f35).fillTriangle(x + 10, y + 3, x + 23, y + 3, x + 16.5, y);
      break;
    case F.well: // a round stone well with a little roof
      shadow(g, x + 17, y + 28, 28, 6);
      g.fillStyle(0x8a8a8a).fillEllipse(x + 16, y + 24, 24, 10).fillRect(x + 4, y + 18, 24, 6);
      g.fillStyle(0xa8a8a8).fillEllipse(x + 16, y + 18, 24, 8);
      g.fillStyle(0x2a4f7a).fillEllipse(x + 16, y + 18, 17, 5);
      g.fillStyle(0x6d4320).fillRect(x + 5, y + 5, 2, 14).fillRect(x + s - 7, y + 5, 2, 14).fillRect(x + 6, y + 9, s - 12, 1);
      g.fillStyle(0x8c3b2a).fillTriangle(x + 2, y + 7, x + s - 2, y + 7, x + 16, y);
      g.fillStyle(0xd9c79a).fillRect(x + 15, y + 9, 2, 7); // the rope and bucket
      g.fillStyle(0x7a5228).fillRect(x + 13, y + 15, 6, 3);
      break;
    case F.flotsam: // a bleached piece of driftwood, a pink shell and a green bottle glinting in the sand
      shadow(g, x + 16, y + 24, 26, 6);
      g.fillStyle(0x9c8466).fillRoundedRect(x + 4, y + 17, 20, 6, 3); // the driftwood
      g.fillStyle(0xc2ab8a).fillRoundedRect(x + 5, y + 17, 18, 3, 2);
      g.fillStyle(0x7d6850).fillCircle(x + 9, y + 20, 1).fillCircle(x + 17, y + 21, 1); // knots
      g.fillStyle(0x7d6850).fillRect(x + 20, y + 14, 2, 4); // a broken twig
      g.fillStyle(0x3f9a6b, 0.9).fillRoundedRect(x + 18, y + 10, 10, 5, 2); // the bottle, lying down
      g.fillStyle(0x3f9a6b, 0.9).fillRect(x + 27, y + 11, 3, 3);
      g.fillStyle(0xffffff, 0.8).fillRect(x + 19, y + 10, 6, 1); // glint
      g.fillStyle(0xf29bb0).fillTriangle(x + 8, y + 15, x + 14, y + 15, x + 11, y + 9); // a scallop shell
      g.fillStyle(0xf7c1cd).fillTriangle(x + 9.5, y + 14, x + 12.5, y + 14, x + 11, y + 10.5);
      break;
    case F.hive: { // a straw skep on a little wooden stand: rings of straw, a dark doorway at the bottom
      shadow(g, x + 17, y + 29, 24, 6);
      g.fillStyle(0x6d4320).fillRect(x + 6, y + 25, 20, 3).fillRect(x + 8, y + 27, 2, 3).fillRect(x + 22, y + 27, 2, 3);
      const rings = [[22, 23], [24, 19], [23, 15], [20, 11], [15, 7]] as const; // width, y of each ring, bottom up
      for (const [w, ry] of rings) {
        g.fillStyle(0xc98f2f).fillEllipse(x + 16, y + ry, w, 6);
        g.fillStyle(0xe8b84e).fillEllipse(x + 16, y + ry - 1, w - 3, 3);
      }
      g.fillStyle(0xf3d27a).fillEllipse(x + 16, y + 5, 8, 3);
      g.fillStyle(0x3a2410).fillEllipse(x + 16, y + 22, 6, 4); // the doorway
      break;
    }
    case F.landmark: // a round stone foundation with stakes and a rope: here something big is being built
      shadow(g, x + 17, y + 26, 30, 10);
      g.fillStyle(0x8f8f8f).fillEllipse(x + 16, y + 22, 28, 14);
      g.fillStyle(0xb5b5b5).fillEllipse(x + 16, y + 20, 24, 11);
      g.fillStyle(0x9a9a9a);
      for (let k = 0; k < 6; k++) g.fillRect(x + 7 + k * 3.4, y + 18 + (k % 2) * 2, 3, 2);
      g.fillStyle(0x8a5a2b).fillRect(x + 2, y + 10, 2, 14).fillRect(x + s - 4, y + 10, 2, 14);
      g.lineStyle(1, 0xe8d8a8, 1).lineBetween(x + 3, y + 11, x + s - 3, y + 11);
      g.fillStyle(0xd83b3b).fillTriangle(x + 14, y + 11, x + 19, y + 11, x + 16.5, y + 15); // a little flag on the rope
      break;
  }
}

/** Four kinds of tree, in the season's colours: a round one, a fir, one with two crowns and a fruit tree. */
function drawTree(g: G, v: number, x: number, y: number) {
  const [dark, body, light, high] = C.leaf;
  shadow(g, x + 19, y + 27, v === 1 ? 22 : 26, 8);
  g.fillStyle(0x6d4c2f).fillRect(x + 13, y + 18, 6, 11);
  g.fillStyle(0x5a3d24).fillRect(x + 17, y + 18, 2, 11);
  if (v === 1) { // a fir: three tiers, pointed
    for (const [w, top, bottom] of [[13, 10, 24], [11, 5, 17], [8, 0, 11]]) {
      g.fillStyle(dark).fillTriangle(x + 16 - w, y + bottom, x + 16 + w, y + bottom, x + 16, y + top);
      g.fillStyle(body).fillTriangle(x + 16 - w, y + bottom - 1, x + 16 + w * 0.3, y + bottom - 1, x + 16, y + top);
      g.fillStyle(light).fillTriangle(x + 16 - w * 0.6, y + bottom - 3, x + 15, y + bottom - 3, x + 16, y + top + 2);
    }
    if (look.snow) g.fillStyle(0xf6fbff).fillTriangle(x + 12, y + 6, x + 20, y + 6, x + 16, y).fillEllipse(x + 8, y + 22, 7, 3).fillEllipse(x + 24, y + 22, 6, 3);
    return;
  }
  const crowns = v === 2
    ? { dark: [[11, 15, 9.5], [21, 11, 10]], body: [[10, 13, 7.5], [20, 9, 8]], light: [[8, 11, 4], [18, 6, 4.5]], high: [[7, 10, 1.6], [17, 5, 1.8]] }
    : { dark: [[16, 13, 12.5]], body: [[13, 11, 9], [20, 13, 7]], light: [[11, 8, 4.5], [19, 8, 2.5]], high: [[10, 7, 1.8]] };
  for (const [color, list] of [[dark, crowns.dark], [body, crowns.body], [light, crowns.light], [high, crowns.high]] as const) {
    g.fillStyle(color);
    for (const [cx, cy, r] of list) g.fillCircle(x + cx, y + cy, r);
  }
  const dots = [[9, 14], [15, 6], [22, 11], [18, 18], [11, 19], [24, 16]];
  if (look.blossom) { // spring: blossoms on the crown
    g.fillStyle(look.blossom);
    for (const [bx, by] of dots) g.fillCircle(x + bx, y + by, 1.7);
  } else if (v === 3 && !look.snow) { // the fruit tree bears
    for (const [bx, by] of dots) g.fillStyle(0xd8392f).fillCircle(x + bx, y + by, 2).fillStyle(0xff8a80).fillCircle(x + bx - 0.6, y + by - 0.6, 0.7);
  }
  if (look.snow) g.fillStyle(0xf6fbff).fillEllipse(x + 13, y + 4, 14, 5).fillEllipse(x + 21, y + 8, 8, 3); // winter: snow on top
}

function drawStones(g: G, v: number, x: number, y: number) {
  if (v === 1) { // a big one and a small one
    shadow(g, x + 17, y + 26, 28, 9);
    g.fillStyle(0x676767).fillEllipse(x + 13, y + 17, 20, 18).fillEllipse(x + 24, y + 22, 13, 11);
    g.fillStyle(0x9a9a9a).fillEllipse(x + 12, y + 14.5, 17, 13).fillEllipse(x + 23, y + 20.5, 10, 8);
    g.fillStyle(0xc8c8c8).fillEllipse(x + 9, y + 11, 6, 3.5).fillEllipse(x + 21, y + 18, 3.5, 2);
    return;
  }
  drawRock(g, x, y, 0x676767, 0x9a9a9a, 0xc8c8c8);
  if (v === 2) g.fillStyle(C.leaf[1]).fillEllipse(x + 19, y + 11, 9, 4).fillEllipse(x + 23, y + 14, 5, 4).fillStyle(C.leaf[2]).fillEllipse(x + 18, y + 10, 4, 2); // moss
}

/** A flower bed: a dark soil patch with blossoms in one of four colours. */
function drawFlowers(g: G, v: number, x: number, y: number) {
  const [petal, middle] = ([[0xe2453c, 0xffd34d], [0xf2c230, 0xb5651d], [0x5a7de0, 0xfff1a8], [0xe87ab0, 0xfff1a8]] as const)[v];
  g.fillStyle(0x6b4a2b, 0.55).fillEllipse(x + 16, y + 18, 28, 20);
  for (const [cx, cy] of [[8, 12], [17, 9], [25, 14], [11, 21], [21, 21], [16, 16], [6, 18], [26, 22]] as const) {
    g.fillStyle(0x3fae3f).fillRect(x + cx - 0.5, y + cy + 2, 1.5, 5);
    g.fillStyle(petal);
    for (let k = 0; k < 5; k++) g.fillCircle(x + cx + Math.cos(k * 1.26) * 2.2, y + cy + Math.sin(k * 1.26) * 2.2, 1.7);
    g.fillStyle(middle).fillCircle(x + cx, y + cy, 1.2);
  }
}

/** The rare decorations from the visiting boat: a garden gnome, a parasol, a campfire, a fountain. */
function drawRare(g: G, k: number, x: number, y: number) {
  shadow(g, x + 17, y + 28, k === 0 ? 16 : 28, k === 0 ? 5 : 7);
  if (k === 0) { // the gnome: blue coat, white beard, tall red cap
    g.fillStyle(0x3d6fd9).fillRoundedRect(x + 11, y + 17, 11, 11, 3);
    g.fillStyle(0x5b3a24).fillRect(x + 11, y + 27, 4, 2).fillRect(x + 18, y + 27, 4, 2);
    g.fillStyle(0xf2c7a0).fillCircle(x + 16.5, y + 15, 4.5);
    g.fillStyle(0xf4f4f4).fillTriangle(x + 12, y + 16, x + 21, y + 16, x + 16.5, y + 25);
    g.fillStyle(0xe2453c).fillTriangle(x + 11, y + 13, x + 22, y + 13, x + 18, y + 1);
    g.fillStyle(0x222222).fillCircle(x + 15, y + 14.5, 0.8).fillCircle(x + 18, y + 14.5, 0.8);
  } else if (k === 1) { // the parasol: a striped shade over a towel
    g.fillStyle(0x4db6d9).fillRoundedRect(x + 4, y + 22, 18, 6, 2);
    g.fillStyle(0xffffff).fillRect(x + 8, y + 22, 2, 6).fillRect(x + 15, y + 22, 2, 6);
    g.fillStyle(0x8a5a2b).fillRect(x + 17, y + 8, 2, 20);
    g.fillStyle(0xe2453c).fillTriangle(x + 3, y + 13, x + 33 - 2, y + 13, x + 18, y + 1);
    g.fillStyle(0xfff3d0).fillTriangle(x + 10, y + 13, x + 16, y + 13, x + 18, y + 1).fillTriangle(x + 22, y + 13, x + 27, y + 13, x + 18, y + 1);
  } else if (k === 2) { // the campfire: a ring of stones, crossed logs, flames
    g.fillStyle(0x8a8a8a);
    for (let i = 0; i < 8; i++) g.fillCircle(x + 16 + Math.cos((i / 8) * 6.28) * 11, y + 23 + Math.sin((i / 8) * 6.28) * 5, 3);
    g.lineStyle(4, 0x6d4320).lineBetween(x + 9, y + 26, x + 23, y + 19).lineBetween(x + 9, y + 19, x + 23, y + 26);
    g.fillStyle(0xf2741e).fillTriangle(x + 9, y + 22, x + 23, y + 22, x + 16, y + 4);
    g.fillStyle(0xffc93c).fillTriangle(x + 12, y + 22, x + 21, y + 22, x + 17, y + 10);
    g.fillStyle(0xfff4c2).fillTriangle(x + 14, y + 22, x + 19, y + 22, x + 16, y + 15);
  } else { // the fountain: a stone basin with a jet of water
    g.fillStyle(0x9a9a9a).fillEllipse(x + 16, y + 24, 30, 12);
    g.fillStyle(0xc2c2c2).fillEllipse(x + 16, y + 22, 30, 10);
    g.fillStyle(0x4f9fe0).fillEllipse(x + 16, y + 22, 23, 7);
    g.fillStyle(0xb5b5b5).fillRect(x + 14, y + 11, 4, 12).fillEllipse(x + 16, y + 11, 12, 5);
    g.fillStyle(0x9fd3f0);
    for (const [dx, dy] of [[16, 3], [16, 6], [11, 6], [21, 6], [9, 10], [23, 10], [8, 15], [24, 15]]) g.fillCircle(x + dx, y + dy, 1.7);
  }
}

/** A trimmed hedge; it reaches over to the hedges next to it (m: N=1, E=2, S=4, W=8). */
function drawHedge(g: G, m: number, x: number, y: number, s: number) {
  const l = m & 8 ? 0 : 4, r = m & 2 ? s : s - 4, t = m & 1 ? 0 : 6, b = m & 4 ? s : s - 3;
  g.fillStyle(C.shadow, 0.2).fillRect(x + l + 2, y + t + 3, r - l, b - t);
  g.fillStyle(0x2f7a34).fillRoundedRect(x + l, y + t, r - l, b - t, Math.min(6, (r - l) / 2));
  g.fillStyle(0x3f9645);
  for (let k = 0; k < 6; k++) g.fillCircle(x + l + 4 + ((k * 7) % Math.max(1, r - l - 6)), y + t + 4 + ((k * 5) % Math.max(1, b - t - 6)), 3);
  g.fillStyle(0x5cb85f).fillRect(x + l + 2, y + t + 1, r - l - 4, 2);
}

/** My house: a wooden hut, a stone cottage, a manor with two windows up and a little flag. */
function drawHouse(g: G, stage: number, x: number, y: number, s: number) {
  shadow(g, x + 18, y + 29, 32, 6);
  if (stage === 0) {
    g.fillStyle(0xa8743d).fillRect(x + 4, y + 14, s - 8, 15);
    g.fillStyle(0x8a5a2b);
    for (let k = 0; k < 4; k++) g.fillRect(x + 4, y + 17 + k * 3.5, s - 8, 1);
    g.fillStyle(0x6d4320).fillTriangle(x + 1, y + 15, x + s - 1, y + 15, x + 16, y + 3);
    g.fillStyle(0xc9a15a).fillTriangle(x + 5, y + 14, x + s - 5, y + 14, x + 16, y + 6); // straw roof
    g.fillStyle(0x5b3a24).fillRect(x + 13, y + 20, 7, 9);
    return;
  }
  if (stage === 1) {
    g.fillStyle(0xe6dccb).fillRect(x + 3, y + 13, s - 6, 16);
    g.fillStyle(0xc9bda8).fillRect(x + 3, y + 13, s - 6, 1);
    g.fillStyle(0x8c3b2a).fillTriangle(x, y + 14, x + s, y + 14, x + 16, y + 1);
    g.fillStyle(0xb3523a).fillTriangle(x + 4, y + 13, x + s - 4, y + 13, x + 16, y + 4);
    g.fillStyle(0x5b3a24).fillRect(x + 7, y + 19, 7, 10);
    g.fillStyle(0x9fd3f0).fillRect(x + 18, y + 18, 8, 6);
    g.fillStyle(0xffffff).fillRect(x + 21.5, y + 18, 1, 6).fillRect(x + 18, y + 20.5, 8, 1);
    g.fillStyle(0xe2453c).fillCircle(x + 19, y + 26, 1.6).fillCircle(x + 23, y + 26, 1.6); // flowers under the window
    return;
  }
  g.fillStyle(0xd9cdb8).fillRect(x + 1, y + 10, s - 2, 19);
  g.fillStyle(0xb9ab93).fillRect(x + 1, y + 19, s - 2, 1);
  g.fillStyle(0x34495e).fillTriangle(x - 1, y + 11, x + s + 1, y + 11, x + 16, y);
  g.fillStyle(0x46627d).fillTriangle(x + 3, y + 10, x + s - 3, y + 10, x + 16, y + 3);
  g.fillStyle(0x6d4320).fillRect(x + 22, y - 2, 1, 7);
  g.fillStyle(0xf2c230).fillTriangle(x + 23, y - 2, x + 28, y, x + 23, y + 2); // a little flag
  for (const wx of [4, 23]) {
    g.fillStyle(0xffe08a).fillRect(x + wx, y + 12, 5, 5).fillRect(x + wx, y + 21, 5, 5);
    g.fillStyle(0xffffff).fillRect(x + wx + 2, y + 12, 1, 5).fillRect(x + wx + 2, y + 21, 1, 5);
  }
  g.fillStyle(0x5b3a24).fillRoundedRect(x + 12, y + 19, 8, 10, 3);
  g.fillStyle(0xffd34d).fillCircle(x + 18, y + 24, 0.9);
}

function drawGround(g: G, f: number, x: number, y: number, s: number) {
  if (f >= F.grass && f < F.grass + 6) return drawGrass(g, x, y, s, f - F.grass);
  if (f >= F.sand && f < F.sand + 16) return drawSand(g, x, y, s, f - F.sand);
  if (f >= F.water && f < F.water + 16) return drawWater(g, x, y, s, f - F.water);
  if (f >= F.soil && f < F.soil + 16) return drawSoil(g, x, y, s, f - F.soil);
  if (f === F.floor) return drawFloor(g, x, y, s);
  if (f >= F.path && f < F.path + 16) return drawPath(g, x, y, s, f - F.path);
  if (f >= F.sea && f < F.sea + 3) { g.fillStyle(C.water).fillRect(x, y, s, s); drawWaves(g, x, y, f - F.sea); }
}

/** Each tile type as a whole (for the menu icons): its ground, plus the object standing alone. */
function drawWhole(g: G, id: number, x: number, y: number, s: number) {
  const ground = id === TILE.WATER || id === TILE.BRIDGE ? F.water : isSand(id) ? F.sand : id === TILE.SOIL ? F.soil
    : id === TILE.FLOOR ? F.floor : id === TILE.PATH ? F.path : F.grass;
  drawGround(g, ground, x, y, s);
  const obj: Partial<Record<number, number>> = {
    [TILE.TREE]: F.tree, [TILE.STONE]: F.stone, [TILE.ORE]: F.ore, [TILE.GOLD]: F.gold, [TILE.FENCE]: F.fence + 10,
    [TILE.WALL]: F.wall + 10, [TILE.GATE]: F.gate, [TILE.SCARECROW]: F.scarecrow, [TILE.STORE]: F.store,
    [TILE.MARKET]: F.market, [TILE.FLAK]: F.flak, [TILE.BRIDGE]: F.bridge, [TILE.KITCHEN]: F.kitchen,
    [TILE.LANDMARK]: F.landmark, [TILE.FLOWERS]: F.flowers, [TILE.BENCH]: F.bench, [TILE.LANTERN]: F.lantern,
    [TILE.WELL]: F.well, [TILE.HEDGE]: F.hedge + 10, [TILE.HOUSE1]: F.house, [TILE.HOUSE2]: F.house + 1,
    [TILE.HOUSE3]: F.house + 2, [TILE.HIVE]: F.hive, [TILE.FLOTSAM]: F.flotsam,
    [TILE.GNOME]: F.rare, [TILE.PARASOL]: F.rare + 1, [TILE.CAMPFIRE]: F.rare + 2, [TILE.FOUNTAIN]: F.rare + 3,
  };
  if (obj[id] !== undefined) drawObject(g, obj[id]!, x, y, s);
}

/**
 * Builds the "tiles" texture: every frame drawn once, with a 1-pixel border that repeats its edge pixels.
 * Without that border, thin lines appear between tiles when zoomed. Use with margin 1 and spacing 2.
 */
export function makeTileTexture(scene: Phaser.Scene, size: number) {
  const g = scene.make.graphics({}, false);
  const cell = size + PAD * 2;
  const raw = (f: number) => ({ x: (f % COLS) * cell + PAD, y: Math.floor(f / COLS) * cell + PAD });
  for (let f = 0; f < FRAMES; f++) {
    const { x, y } = raw(f);
    if (f < N_TYPES) drawWhole(g, f, x, y, size);
    else if (f < F.tree) drawGround(g, f, x, y, size);
    else drawObject(g, f, x, y, size);
  }
  g.generateTexture("tilesRaw", cell * COLS, cell * ROWS);
  g.destroy();
  const src = scene.textures.get("tilesRaw").getSourceImage() as CanvasImageSource;
  const tex = scene.textures.createCanvas("tiles", (size + 2) * COLS, (size + 2) * ROWS)!;
  const ctx = tex.getContext();
  const self = tex.getSourceImage() as CanvasImageSource;
  for (let f = 0; f < FRAMES; f++) {
    const { x: sx, y: sy } = raw(f);
    const { x: ox, y: oy } = framePos(f, size);
    ctx.drawImage(src, sx, sy, size, size, ox, oy, size, size); // the tile
    ctx.drawImage(src, sx, sy, 1, size, ox - 1, oy, 1, size); // left edge
    ctx.drawImage(src, sx + size - 1, sy, 1, size, ox + size, oy, 1, size); // right edge
    ctx.drawImage(self, ox - 1, oy, size + 2, 1, ox - 1, oy - 1, size + 2, 1); // top edge
    ctx.drawImage(self, ox - 1, oy + size - 1, size + 2, 1, ox - 1, oy + size, size + 2, 1); // bottom edge
  }
  tex.refresh();
  scene.textures.remove("tilesRaw");
}
