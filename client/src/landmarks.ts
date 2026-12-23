// The world projects as buildings over their building-site tile: the lighthouse, the windmill and the harbor, each
// growing stage by stage (a wooden scaffold shows the stage being built). Drawn in code like everything else.
// The game (game.ts) hands over what stands where; `update` moves what moves (sails, the beam, the boat) every frame.
import Phaser from "phaser";
import { PROJECT_BY_ID, WORLD_W, type ProjectId } from "@mpgame/shared";

const T = 32; // pixels per tile, as in game.ts

type G = Phaser.GameObjects.Graphics;
/** A building to draw: which one, where (tile index), and how many stages are finished. */
export interface Site { id: ProjectId; site: number; stage: number }
export interface Light { x: number; y: number }

/** Bottom centre of a site tile, where a building stands. */
const foot = (site: number) => ({ cx: (site % WORLD_W + 0.5) * T, base: (Math.floor(site / WORLD_W) + 1) * T - 5 });
const done = (s: Site) => s.stage >= PROJECT_BY_ID[s.id].stages.length;

function scaffold(g: G, cx: number, base: number, top: number, w: number) {
  g.lineStyle(2, 0x8a5a2b, 1);
  g.lineBetween(cx - w, base, cx - w, top).lineBetween(cx + w, base, cx + w, top);
  for (let y = base - 8; y > top; y -= 10) g.lineBetween(cx - w, y, cx + w, y);
  g.lineStyle(1, 0x8a5a2b, 0.8).lineBetween(cx - w, base, cx + w, top);
}

/** A round stone base (the first stage of the lighthouse and the windmill). */
function stoneBase(g: G, cx: number, base: number, w: number, h: number) {
  g.fillStyle(0x000000, 0.25).fillEllipse(cx + 3, base + 1, w * 2 + 4, 9);
  g.fillStyle(0x8c8c8c).fillRect(cx - w, base - h, w * 2, h);
  g.fillStyle(0xa9a9a9).fillEllipse(cx, base - h, w * 2, 8);
  g.fillStyle(0x777777).fillRect(cx - w, base - h / 2, w * 2, 1).fillRect(cx - 4, base - h, 1, h / 2).fillRect(cx + 6, base - h / 2, 1, h / 2);
  g.fillStyle(0x5b3a24).fillRect(cx - 3, base - 9, 6, 9); // door
}

/** A tapered tower from y `bottom` up to `top`, in bands of colours. */
function tower(g: G, cx: number, bottom: number, top: number, w0: number, w1: number, colors: number[]) {
  const h = bottom - top, n = colors.length;
  for (let k = 0; k < n; k++) {
    const y0 = bottom - (h * k) / n, y1 = bottom - (h * (k + 1)) / n;
    const a = w0 + ((w1 - w0) * k) / n, b = w0 + ((w1 - w0) * (k + 1)) / n;
    g.fillStyle(colors[k]).fillPoints([{ x: cx - a, y: y0 }, { x: cx + a, y: y0 }, { x: cx + b, y: y1 }, { x: cx - b, y: y1 }], true);
  }
  g.fillStyle(0x000000, 0.12).fillRect(cx + 2, top, (w0 + w1) / 2 - 3, h); // shade on one side
}

/** The lighthouse: a stone base, then the striped tower, then the lamp room. */
function lighthouse(g: G, s: Site) {
  const { cx, base } = foot(s.site);
  if (s.stage < 1) return scaffold(g, cx, base, base - 18, 13);
  stoneBase(g, cx, base, 13, 14);
  const top = base - 14 - T * 1.9; // almost two tiles high
  if (s.stage < 2) return scaffold(g, cx, base, top, 9);
  tower(g, cx, base - 14, top, 9, 6, [0xf4f1ea, 0xd83b3b, 0xf4f1ea, 0xd83b3b]);
  if (s.stage < 3) return scaffold(g, cx, base, top - 12, 7);
  g.fillStyle(0x333333).fillRect(cx - 9, top - 2, 18, 3); // the gallery
  g.fillStyle(0xffe08a).fillRect(cx - 5, top - 12, 10, 10); // warm glass
  g.fillStyle(0x333333).fillRect(cx - 1, top - 12, 2, 10);
  g.fillStyle(0xb32d2d).fillTriangle(cx - 8, top - 12, cx + 8, top - 12, cx, top - 21); // a red cap
}
const LIGHTHOUSE_TOP = 14 + T * 1.9 + 7; // the lamp, above the foot

/** The windmill: a round stone base, then the whitewashed body with its cap, then the sails (drawn in `update`). */
const MILL_HUB = 16 + T * 1.3 + 4;
function windmill(g: G, s: Site) {
  const { cx, base } = foot(s.site);
  if (s.stage < 1) return scaffold(g, cx, base, base - 18, 13);
  stoneBase(g, cx, base, 12, 16);
  const top = base - 16 - T * 1.3;
  if (s.stage < 2) return scaffold(g, cx, base, top, 9);
  tower(g, cx, base - 16, top, 10, 7, [0xeee4cf, 0xe6dac0, 0xeee4cf]);
  g.fillStyle(0x6b4a2b).fillRect(cx - 2, base - 16 - 14, 4, 6); // a little window
  g.fillStyle(0x7a3b22).fillTriangle(cx - 10, top + 1, cx + 10, top + 1, cx, top - 11); // the cap
}
function sails(g: G, s: Site, angle: number) {
  const { cx, base } = foot(s.site), hy = base - MILL_HUB, cloth = done(s);
  for (let k = 0; k < 4; k++) {
    const a = angle + (k * Math.PI) / 2, ca = Math.cos(a), sa = Math.sin(a), px = -sa, py = ca; // along, across
    const len = 24, w = 6, from = 4;
    const p = (l: number, d: number) => ({ x: cx + ca * l + px * d, y: hy + sa * l + py * d });
    g.lineStyle(2, 0x5a3a20, 1).lineBetween(cx, hy, p(len, 0).x, p(len, 0).y);
    if (cloth) g.fillStyle(0xf7f3e8, 0.95).fillPoints([p(from, 0), p(len, 0), p(len, w), p(from, w)], true);
    g.lineStyle(1, 0x5a3a20, 0.9);
    for (let l = from; l <= len; l += 5) { const q = p(l, 0), r = p(l, w); g.lineBetween(q.x, q.y, r.x, r.y); } // the lattice
    const e = p(len, w), f = p(from, w);
    g.lineBetween(e.x, e.y, f.x, f.y);
  }
  g.fillStyle(0x3d2a18).fillCircle(cx, hy, 2.5);
}

/** The harbor: a pier out over the water, then a crane, then flags and a lamp at the end. The boat is drawn in `update`. */
const PIER_LEN = T * 2.4;
function harbor(g: G, s: Site) {
  const { cx, base } = foot(s.site);
  const y0 = base - 8, y1 = base + PIER_LEN;
  if (s.stage < 1) { // posts rammed into the water
    g.fillStyle(0x6b4423);
    for (let y = y0 + 12; y < y1; y += 14) g.fillRect(cx - 9, y, 3, 8).fillRect(cx + 6, y, 3, 8);
    return scaffold(g, cx, base, base - 14, 10);
  }
  g.fillStyle(0x000000, 0.2).fillRect(cx - 8, y0 + 4, 19, PIER_LEN + 6); // its shadow on the water
  g.fillStyle(0x5a3a1e);
  for (let y = y0 + 10; y < y1 + 4; y += 14) g.fillRect(cx - 10, y, 3, 9).fillRect(cx + 7, y, 3, 9); // the posts
  g.fillStyle(0xa8743f).fillRect(cx - 9, y0, 18, PIER_LEN);
  g.fillStyle(0x8a5a2b);
  for (let y = y0 + 4; y < y1; y += 4) g.fillRect(cx - 9, y, 18, 1); // the planks
  if (s.stage < 2) return scaffold(g, cx - 14, base, base - T, 4);
  // a wooden crane on the land end, with a rope and a crate
  const kx = cx - 12, ky = base - 2;
  g.fillStyle(0x6b4423).fillRect(kx - 2, ky - T * 1.3, 4, T * 1.3);
  g.lineStyle(3, 0x6b4423, 1).lineBetween(kx, ky - T * 1.3, kx + 20, ky - T * 1.3 + 4);
  g.lineStyle(1, 0x3a2a1a, 1).lineBetween(kx + 18, ky - T * 1.3 + 4, kx + 18, ky - 16);
  g.fillStyle(0xc08a4a).fillRect(kx + 14, ky - 16, 8, 7);
  g.fillStyle(0x8a5a2b).fillRect(kx + 14, ky - 13, 8, 1);
  if (s.stage < 3) return;
  // finished: a lamp post at the end and a line of little flags along the pier
  g.fillStyle(0x333333).fillRect(cx + 6, y1 - 22, 2, 18);
  g.fillStyle(0xffe08a).fillRect(cx + 4, y1 - 27, 6, 6);
  const flags = [0xd83b3b, 0xf2c230, 0x3b82d8, 0x4caf50];
  g.lineStyle(1, 0xe8d8a8, 1).lineBetween(cx - 8, y0 + 2, cx - 8, y1 - 6);
  for (let k = 0, y = y0 + 6; y < y1 - 8; k++, y += 8) g.fillStyle(flags[k % 4]).fillTriangle(cx - 8, y, cx - 8, y + 5, cx - 13, y + 2.5);
}
function boat(g: G, s: Site, t: number) {
  const { cx, base } = foot(s.site), x = cx + 18, y = base + PIER_LEN - 18 + Math.sin(t / 700) * 1.5;
  g.fillStyle(0x000000, 0.18).fillEllipse(x + 2, y + 7, 26, 6);
  g.fillStyle(0x8a4b2b).fillPoints([{ x: x - 12, y: y - 2 }, { x: x + 12, y: y - 2 }, { x: x + 8, y: y + 5 }, { x: x - 8, y: y + 5 }], true);
  g.fillStyle(0xf4f1ea).fillRect(x - 11, y - 3, 22, 2);
  g.fillStyle(0x5a3a1e).fillRect(x - 1, y - 18, 2, 16); // the mast
  g.fillStyle(0xf7f3e8).fillTriangle(x + 1, y - 17, x + 1, y - 5, x + 9 + Math.sin(t / 500), y - 6); // the sail
}

const DRAW: Record<ProjectId, (g: G, s: Site) => void> = { lighthouse, windmill, harbor };

export class Landmarks {
  private g: G;
  private moving: G;
  private beam: G;
  private sites: Site[] = [];

  constructor(scene: Phaser.Scene) {
    this.g = scene.add.graphics().setDepth(1.5);
    this.moving = scene.add.graphics().setDepth(1.55);
    this.beam = scene.add.graphics().setDepth(9.2).setBlendMode(Phaser.BlendModes.ADD);
  }

  /** What stands where (only sites whose tile still is a building site). */
  set(sites: Site[]) {
    this.sites = sites;
    this.g.clear();
    for (const s of sites) DRAW[s.id](this.g, s);
  }

  /** Where the buildings are, to sparkle over (a stage done). */
  top(site: number) { const { cx, base } = foot(site); return { x: cx, y: base - T * 1.5 }; }

  /**
   * Moves what moves: the windmill's sails, the boat, the lighthouse beam at night. `dark` is 0 by day … 1 at night;
   * `calm` holds everything still. Returns the night lights (lamps) for the darkness layer.
   */
  update(now: number, dark: number, calm: boolean): Light[] {
    const lights: Light[] = [];
    this.moving.clear();
    this.beam.clear();
    for (const s of this.sites) {
      const { cx, base } = foot(s.site);
      if (s.id === "windmill" && s.stage >= 2) sails(this.moving, s, done(s) && !calm ? now / 1600 : 0.4);
      if (s.id === "harbor" && s.stage >= 2) boat(this.moving, s, calm ? 0 : now);
      if (s.id === "harbor" && done(s) && dark >= 0.2) lights.push({ x: cx + 7, y: base + PIER_LEN - 24 });
      if (s.id === "lighthouse" && done(s) && dark >= 0.2) {
        const cy = base - LIGHTHOUSE_TOP, a = calm ? 0.6 : now / 1400, len = T * 9;
        for (const turn of [0, Math.PI]) { // a turning beam of light
          const d = a + turn, w = 0.12;
          this.beam.fillStyle(0xfff3b0, 0.22 * dark).fillTriangle(cx, cy, cx + Math.cos(d - w) * len, cy + Math.sin(d - w) * len * 0.6,
            cx + Math.cos(d + w) * len, cy + Math.sin(d + w) * len * 0.6);
        }
        lights.push({ x: cx, y: cy + T * 0.3 });
      }
    }
    return lights;
  }
}
