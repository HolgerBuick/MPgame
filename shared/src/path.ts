// Walking: path-finding on the tile grid.
import { REACH, WORLD_H, WORLD_W, isSolid } from "./world.ts";

// ---- Walking: path-finding on the tile grid (used by the server to walk players to a tapped spot) ----

export interface Tile { x: number; y: number }

/** Shortest walkable path (8 directions, no corner cutting) from `start` to the first tile where `goal` is true. */
/** Whether tile index i can be walked on; by default everything that is not solid (a player's own gates are passable for them). */
export type Passable = (i: number) => boolean;

export function findPath(tiles: number[], start: Tile, goal: (x: number, y: number) => boolean, passable?: Passable): Tile[] | null {
  // Dijkstra with real distances (diagonal steps cost √2) and a tiny cost for every change of direction,
  // so the figure takes straight lines instead of zigzagging between equally short paths.
  const n = WORLD_W * WORLD_H;
  const prev = new Int32Array(n).fill(-2);
  const cost = new Float64Array(n).fill(Infinity);
  const dir = new Int8Array(n).fill(-1);
  const si = start.y * WORLD_W + start.x;
  if (si < 0 || si >= n) return null;
  prev[si] = -1;
  cost[si] = 0;
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && (passable ? passable(y * WORLD_W + x) : !isSolid(tiles[y * WORLD_W + x]));
  // a small binary heap of [cost, index]
  const heap: [number, number][] = [[0, si]];
  const push = (e: [number, number]) => {
    heap.push(e);
    for (let k = heap.length - 1; k > 0;) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  const done = new Uint8Array(n);
  while (heap.length) {
    const [c, i] = pop();
    if (done[i]) continue;
    done[i] = 1;
    const x = i % WORLD_W, y = (i / WORLD_W) | 0;
    if (goal(x, y)) {
      const path: Tile[] = [];
      for (let j = i; j !== si; j = prev[j]) path.push({ x: j % WORLD_W, y: (j / WORLD_W) | 0 });
      return path.reverse();
    }
    let d = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      d++;
      const nx = x + dx, ny = y + dy;
      if (!free(nx, ny)) continue;
      if (dx && dy && !(free(x + dx, y) && free(x, y + dy))) continue; // no squeezing past corners
      const j = ny * WORLD_W + nx;
      const nc = c + (dx && dy ? Math.SQRT2 : 1) + (dir[i] >= 0 && dir[i] !== d ? 0.01 : 0);
      if (done[j] || nc >= cost[j]) continue;
      cost[j] = nc;
      prev[j] = i;
      dir[j] = d;
      push([nc, j]);
    }
  }
  return null;
}

/**
 * Path for "walk to tile (tx, ty)". With `act`, it ends close enough to use an item on that tile;
 * for water/rock etc. it ends next to it; otherwise on the tile itself.
 */
export function planRoute(tiles: number[], start: Tile, tx: number, ty: number, act: boolean, passable?: Passable): Tile[] | null {
  const canWalk = passable ?? ((i: number) => !isSolid(tiles[i]));
  const goal = act
    ? (x: number, y: number) => (x !== tx || y !== ty) && Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= REACH
    : !canWalk(ty * WORLD_W + tx)
      ? (x: number, y: number) => Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= 1
      : (x: number, y: number) => x === tx && y === ty;
  return findPath(tiles, start, goal, canWalk);
}
