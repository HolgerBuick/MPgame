// The map of the whole world: every tile as a few pixels, with players, my vehicles, storehouses and markets, and
// what wants attention: ripe crops (yellow dots), my animals that are hungry (red ring) or ready (green ring).
import { ANIMALS, ITEMS, TILE, WORLD_H, WORLD_W, type Animal, type ParkedVehicle } from "@mpgame/shared";

/** Map colour of each tile type (by tile id). */
const COLORS: Record<number, string> = {
  [TILE.GRASS]: "#5fae4a", [TILE.WATER]: "#3b7fd9", [TILE.STONE]: "#9aa3ad", [TILE.SAND]: "#e6d39a", [TILE.TREE]: "#2f7a35",
  [TILE.SOIL]: "#8a5a35", [TILE.FENCE]: "#6b4a2b", [TILE.FLOOR]: "#c99a5b", [TILE.SCARECROW]: "#d7b55a", [TILE.PATH]: "#c8c8c0",
  [TILE.GATE]: "#6b4a2b", [TILE.ORE]: "#a0613d", [TILE.STORE]: "#c0392b", [TILE.MARKET]: "#ffffff", [TILE.WALL]: "#6f7680",
  [TILE.GOLD]: "#f2c230", [TILE.BRIDGE]: "#a87a48", [TILE.FLAK]: "#4b5563", [TILE.KITCHEN]: "#d9cdb8", [TILE.LANDMARK]: "#f4f1ea",
  [TILE.FLOWERS]: "#e87ab0", [TILE.BENCH]: "#b07a40", [TILE.LANTERN]: "#ffd970", [TILE.WELL]: "#a8a8a8", [TILE.HEDGE]: "#2f7a34",
  [TILE.HOUSE1]: "#a8743d", [TILE.HOUSE2]: "#b3523a", [TILE.HOUSE3]: "#46627d", [TILE.HIVE]: "#d9a53a", [TILE.FLOTSAM]: "#ffffff",
  [TILE.GNOME]: "#e2453c", [TILE.PARASOL]: "#e2453c", [TILE.CAMPFIRE]: "#f2741e", [TILE.FOUNTAIN]: "#9fd3f0",
};

export interface MapInfo {
  tiles: number[];
  me: { x: number; y: number } | null;
  players: { id: string; name: string; x: number; y: number; flying: boolean }[];
  vehicles: ParkedVehicle[];
  stores: number[];
  animals?: Animal[];
  /** tile indexes of ripe crops */
  ripe?: number[];
  /** where my treasure map's ✖ is (a tile index) */
  treasure?: number;
  /** the server's clock (for the animals' readiness) */
  now?: number;
}

/** Draws the map into the canvas (its size decides the scale) and returns pixels per tile. */
export function drawMap(canvas: HTMLCanvasElement, info: MapInfo, you: string | null) {
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 320;
  const s = cssW / WORLD_W; // css pixels per tile
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(WORLD_H * s * dpr);
  canvas.style.height = `${WORLD_H * s}px`;
  const g = canvas.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = COLORS[TILE.WATER];
  g.fillRect(0, 0, cssW, WORLD_H * s);
  for (let y = 0; y < WORLD_H; y++) for (let x = 0; x < WORLD_W; x++) {
    const tl = info.tiles[y * WORLD_W + x];
    if (tl === TILE.WATER) continue;
    g.fillStyle = COLORS[tl] ?? "#000";
    g.fillRect(x * s, y * s, s + 0.5, s + 0.5);
  }
  const label = (txt: string, x: number, y: number, size: number) => {
    g.font = `${size}px sans-serif`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(txt, x, y);
  };
  // markets and my storehouses as small pictures, so they can be found
  info.tiles.forEach((tl, i) => { if (tl === TILE.MARKET) label("🏪", (i % WORLD_W + 0.5) * s, (Math.floor(i / WORLD_W) + 0.5) * s, 14); });
  for (const i of info.stores) label("🏚", (i % WORLD_W + 0.5) * s, (Math.floor(i / WORLD_W) + 0.5) * s, 13);
  for (const v of info.vehicles) label(ITEMS[v.kind].icon, v.x * s, v.y * s, 13);
  if (info.treasure !== undefined) { // my treasure: a big red ✖
    const tx = (info.treasure % WORLD_W + 0.5) * s, ty = (Math.floor(info.treasure / WORLD_W) + 0.5) * s, r = Math.max(5, s * 2);
    g.lineCap = "round";
    for (const [w, c] of [[5, "#fff"], [3, "#d8342a"]] as const) {
      g.lineWidth = w; g.strokeStyle = c;
      g.beginPath(); g.moveTo(tx - r, ty - r); g.lineTo(tx + r, ty + r); g.moveTo(tx + r, ty - r); g.lineTo(tx - r, ty + r); g.stroke();
    }
  }
  // ripe crops: small yellow dots with a dark edge, so they stand out on the brown fields
  for (const i of info.ripe ?? []) {
    g.beginPath(); g.arc((i % WORLD_W + 0.5) * s, (Math.floor(i / WORLD_W) + 0.5) * s, Math.max(3, s * 0.6), 0, Math.PI * 2);
    g.fillStyle = "#ffe14d"; g.fill(); g.lineWidth = 1; g.strokeStyle = "#5a3a00"; g.stroke();
  }
  const now = info.now ?? Date.now();
  for (const a of info.animals ?? []) {
    const ring = a.readyAt === null ? "#ff5a5a" : now >= a.readyAt ? "#3fe06a" : "";
    if (ring) { g.beginPath(); g.arc(a.x * s, a.y * s, 7, 0, Math.PI * 2); g.lineWidth = 2.5; g.strokeStyle = ring; g.stroke(); }
    label(ANIMALS[a.kind].icon, a.x * s, a.y * s, 10);
  }
  // the players: others white, me yellow and a bit bigger, with names
  for (const p of info.players) {
    const mine = p.id === you;
    g.beginPath();
    g.arc(p.x * s, p.y * s, mine ? 5 : 4, 0, Math.PI * 2);
    g.fillStyle = mine ? "#ffd34d" : "#ffffff";
    g.fill();
    g.lineWidth = 2; g.strokeStyle = "#000a"; g.stroke();
    if (p.flying) label("✈️", p.x * s + 9, p.y * s - 8, 11);
    g.font = "bold 11px sans-serif"; g.textAlign = "center"; g.textBaseline = "bottom";
    g.lineWidth = 3; g.strokeStyle = "#000c"; g.strokeText(p.name, p.x * s, p.y * s - 6);
    g.fillStyle = mine ? "#ffd34d" : "#fff"; g.fillText(p.name, p.x * s, p.y * s - 6);
  }
  return s;
}
