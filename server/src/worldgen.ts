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

export function generateWorld(seed: number): number[] {
  const rand = mulberry32(seed);
  const height = noiseField(rand, 12);
  const detail = noiseField(rand, 4);
  const tiles: number[] = [];
  for (let y = 0; y < WORLD_H; y++) {
    for (let x = 0; x < WORLD_W; x++) {
      const h = height(x, y) * 0.8 + detail(x, y) * 0.2;
      let t = 0; // grass
      if (h < 0.34) t = 1; // water
      else if (h < 0.40) t = 3; // sand
      else if (h > 0.72) t = 2; // stone
      else if (rand() < 0.07) t = 4; // trees
      tiles.push(t);
    }
  }
  // Guarantee a walkable spawn area in the middle.
  const cx = WORLD_W >> 1, cy = WORLD_H >> 1;
  for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) tiles[y * WORLD_W + x] = 0;
  return tiles;
}
