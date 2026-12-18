import { HOME, TILE, WORLD_H, WORLD_W, isSolid } from "@mpgame/shared";

// Small seeded PRNG so a world's terrain is reproducible.
function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Value noise: random lattice, bilinearly smoothed. */
function noiseField(rand: () => number, cell: number) {
  const gw = Math.ceil(WORLD_W / cell) + 2, gh = Math.ceil(WORLD_H / cell) + 2;
  const g = Array.from({ length: gw * gh }, rand);
  return (x: number, y: number) => {
    const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    const s = (t: number) => t * t * (3 - 2 * t);
    const v = (a: number, b: number) => g[b * gw + a];
    const top = v(ix, iy) * (1 - s(tx)) + v(ix + 1, iy) * s(tx);
    const bot = v(ix, iy + 1) * (1 - s(tx)) + v(ix + 1, iy + 1) * s(tx);
    return top * (1 - s(ty)) + bot * s(ty);
  };
}

interface IslandKind {
  /** rocks appear where the rock noise is above this (lower = more rocks) */
  rockLevel: number;
  /** chance that an outcrop tile is iron ore / gold ore */
  ore: number;
  gold: number;
  /** tree chance inside forests and outside */
  forest: number;
  loneTrees: number;
}
const HOME_ISLAND: IslandKind = { rockLevel: 0.66, ore: 0.35, gold: 0, forest: 0.45, loneTrees: 0.03 };
/** Rocky, with lots of iron and the only gold. */
const ORE_ISLAND: IslandKind = { rockLevel: 0.5, ore: 0.45, gold: 0.1, forest: 0.15, loneTrees: 0.01 };
/** Thick forest. */
const FOREST_ISLAND: IslandKind = { rockLevel: 0.8, ore: 0.3, gold: 0, forest: 0.7, loneTrees: 0.2 };

/**
 * One island in the box (bx, by, size × size): land in the middle, beach, sea at the edges, forests and rock outcrops.
 * Only tiles inside the box are written.
 */
function island(tiles: number[], seed: number, bx: number, by: number, size: number, kind: IslandKind) {
  const rand = mulberry32(seed);
  const height = noiseField(rand, 14 * size / 64);
  const detail = noiseField(rand, 5);
  const forest = noiseField(rand, 9);
  const rocks = noiseField(rand, 7);
  for (let ly = 0; ly < size; ly++) {
    for (let lx = 0; lx < size; lx++) {
      const x = bx + lx, y = by + ly;
      if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
      const dx = (lx + 0.5 - size / 2) / (size / 2), dy = (ly + 0.5 - size / 2) / (size / 2);
      const d = Math.min(1, Math.hypot(dx, dy)); // 0 = centre, 1 = edge
      const h = 0.5 * (height(lx, ly) * 0.75 + detail(lx, ly) * 0.25) + 0.5 * (1 - Math.pow(d, 1.8));
      let t: number = TILE.GRASS;
      if (h < 0.44) t = TILE.WATER;
      else if (h < 0.49) t = TILE.SAND; // beach
      else if (rocks(lx, ly) > kind.rockLevel && h > 0.6) { // rock outcrops, with ore inside them
        const deep = rocks(lx, ly) > kind.rockLevel + 0.08, r = rand();
        t = deep && r < kind.gold ? TILE.GOLD : deep && r < kind.gold + kind.ore ? TILE.ORE : TILE.STONE;
      } else if (forest(lx, ly) > 0.55 ? rand() < kind.forest : rand() < kind.loneTrees) t = TILE.TREE; // forests + lone trees
      tiles[y * WORLD_W + x] = t;
    }
  }
  return rand;
}

/** At least `n` tiles of `want`, made from rocks inside the box. */
function atLeast(tiles: number[], rand: () => number, bx: number, by: number, size: number, want: number, n: number) {
  const inBox = (i: number) => i % WORLD_W >= bx && i % WORLD_W < bx + size && Math.floor(i / WORLD_W) >= by && Math.floor(i / WORLD_W) < by + size;
  const stones = tiles.flatMap((t, i) => (t === TILE.STONE && inBox(i) ? [i] : []));
  for (let have = tiles.filter((t, i) => t === want && inBox(i)).length; have < n && stones.length; have++) {
    tiles[stones.splice(Math.floor(rand() * stones.length), 1)[0]] = want;
  }
}

/** The home island (where everybody starts) at x 0–63, y 16–79. Older worlds consist of just this island. */
export const HOME_BOX = { x: 0, y: 16, size: 64 };

/**
 * The sea with three islands: the home island in the west, a rocky ore island (the only gold) in the north-east and
 * a forest island in the south-east. Bridges have to be built to get there.
 */
export function generateWorld(seed: number): number[] {
  const tiles: number[] = new Array(WORLD_W * WORLD_H).fill(TILE.WATER);
  const rand = island(tiles, seed, HOME_BOX.x, HOME_BOX.y, HOME_BOX.size, HOME_ISLAND);
  atLeast(tiles, rand, HOME_BOX.x, HOME_BOX.y, HOME_BOX.size, TILE.ORE, 8); // enough iron for a tractor
  // Guarantee a walkable spawn area in the middle, with the market.
  for (let y = HOME.y - 3; y <= HOME.y + 3; y++) for (let x = HOME.x - 3; x <= HOME.x + 3; x++) tiles[y * WORLD_W + x] = TILE.GRASS;
  tiles[(HOME.y - 2) * WORLD_W + HOME.x + 2] = TILE.MARKET;
  shorePath(tiles);
  addIslands(tiles, seed);
  return tiles;
}

/**
 * From the start one must be able to walk to the water (to fish, and to build the first bridge). Woods and rocks can
 * close the start in; then a straight way of grass is cut from the start to the nearest water.
 */
export function shorePath(tiles: number[]) {
  const seen = new Set([HOME.y * WORLD_W + HOME.x]), todo = [HOME.y * WORLD_W + HOME.x];
  const next = (i: number) => [i - 1, i + 1, i - WORLD_W, i + WORLD_W].filter((j) => j >= 0 && j < tiles.length && Math.abs((j % WORLD_W) - (i % WORLD_W)) <= 1);
  while (todo.length) {
    const i = todo.pop()!;
    for (const j of next(i)) {
      if (tiles[j] === TILE.WATER) return false; // the shore can be reached: nothing to do
      if (!seen.has(j) && !isSolid(tiles[j])) { seen.add(j); todo.push(j); }
    }
  }
  let best = -1, bestD = Infinity;
  tiles.forEach((t, i) => {
    const d = Math.hypot((i % WORLD_W) - HOME.x, Math.floor(i / WORLD_W) - HOME.y);
    if (t === TILE.WATER && d < bestD) { best = i; bestD = d; }
  });
  let x = HOME.x, y = HOME.y;
  const tx = best % WORLD_W, ty = Math.floor(best / WORLD_W);
  while (x !== tx || y !== ty) { // one step at a time, sideways or up/down (never diagonally: paths don't cut corners)
    const alongX = Math.abs(tx - x) >= Math.abs(ty - y);
    let nx = x + (alongX ? Math.sign(tx - x) : 0), ny = y + (alongX ? 0 : Math.sign(ty - y));
    if (tiles[ny * WORLD_W + nx] === TILE.MARKET) { // around the market stall, the other way
      nx = x + (alongX ? 0 : Math.sign(tx - x) || 1); ny = y + (alongX ? Math.sign(ty - y) || 1 : 0);
    }
    x = nx; y = ny;
    const i = y * WORLD_W + x;
    if (tiles[i] === TILE.WATER) break;
    if (isSolid(tiles[i]) && tiles[i] !== TILE.MARKET) tiles[i] = TILE.GRASS;
  }
  return true;
}

/** The two far islands (also added to worlds made before they existed). Only writes outside the home island's box. */
export function addIslands(tiles: number[], seed: number) {
  const r1 = island(tiles, seed + 1, 72, 2, 44, ORE_ISLAND);
  atLeast(tiles, r1, 72, 2, 44, TILE.GOLD, 12);
  atLeast(tiles, r1, 72, 2, 44, TILE.ORE, 15);
  island(tiles, seed + 2, 74, 54, 40, FOREST_ISLAND);
}
