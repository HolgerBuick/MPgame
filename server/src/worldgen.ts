import { WORLD_H, WORLD_W } from "@mpgame/shared";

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

/**
 * An island: land in the middle, sea at the edges, with forests and rock outcrops.
 * The spawn area in the centre is always solid land.
 */
export function generateWorld(seed: number): number[] {
  const rand = mulberry32(seed);
  const height = noiseField(rand, 14);
  const detail = noiseField(rand, 5);
  const forest = noiseField(rand, 9);
  const rocks = noiseField(rand, 7);
  const tiles: number[] = [];
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const dx = (x + 0.5 - WORLD_W / 2) / (WORLD_W / 2), dy = (y + 0.5 - WORLD_H / 2) / (WORLD_H / 2);
      const d = Math.min(1, Math.hypot(dx, dy)); // 0 = centre, 1 = edge
      const h = 0.5 * (height(x, y) * 0.75 + detail(x, y) * 0.25) + 0.5 * (1 - Math.pow(d, 1.8));
      let t = 0; // grass
      if (h < 0.44) t = 1; // water
      else if (h < 0.49) t = 3; // sand (beach)
      else if (rocks(x, y) > 0.66 && h > 0.6) t = rocks(x, y) > 0.74 && rand() < 0.35 ? 11 : 2; // rock outcrops, iron ore inside them
      else if (forest(x, y) > 0.55 ? rand() < 0.45 : rand() < 0.03) t = 4; // forests + a few lone trees
      tiles.push(t);
    }
  }
  // At least a few iron ore deposits (enough for a tractor), taken from the rocks.
  const stones = tiles.flatMap((t, i) => (t === 2 ? [i] : []));
  for (let ore = tiles.filter((t) => t === 11).length; ore < 8 && stones.length; ore++) {
    tiles[stones.splice(Math.floor(rand() * stones.length), 1)[0]] = 11;
  }
  // Guarantee a walkable spawn area in the middle.
  const cx = WORLD_W >> 1, cy = WORLD_H >> 1;
  for (let y = cy - 3; y <= cy + 3; y++) for (let x = cx - 3; x <= cx + 3; x++) tiles[y * WORLD_W + x] = 0;
  return tiles;
}
