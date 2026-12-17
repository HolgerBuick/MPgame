// Atmosphere: things that make the island feel alive but don't change the game.
//   – a day that turns into evening and a (mild) night, the same for everyone (it follows the clock)
//   – glints on the water, cloud shadows drifting over the land
//   – butterflies over the meadows by day, fireflies at night, gulls over the sea
//   – at night a warm lantern glow around every figure
import Phaser from "phaser";
import { TILE } from "@mpgame/shared";

/** One in-game day, in real milliseconds (everyone sees the same time of day). */
export const DAY_MS = 24 * 60 * 1000;

/** 0 = midnight, 0.25 = morning, 0.5 = noon, 0.75 = evening */
export const dayTime = (now: number) => (now / DAY_MS + 0.3) % 1;

/** How dark it is: 0 by day, 1 in the middle of the night (with dawn and dusk in between). */
export function darkness(t: number) {
  // day from 0.25 to 0.8, night from 0.88 to 0.17, smooth in between
  const ramp = (a: number, b: number, v: number) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  if (t >= 0.25 && t <= 0.8) return 0;
  if (t > 0.8) return ramp(0.8, 0.88, t);
  if (t < 0.17) return 1;
  return 1 - ramp(0.17, 0.25, t);
}

/** Colour the world is multiplied with: white by day, golden at dusk and dawn, blue at night. */
export function tintAt(t: number): number {
  const d = darkness(t);
  const lerp = (a: number, b: number, k: number) => {
    const ch = (c: number, s: number) => (c >> s) & 255;
    const mix = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * k);
    return (mix(16) << 16) | (mix(8) << 8) | mix(0);
  };
  const dusk = 0xffcf9e, night = 0x6f7fc0;
  if (d <= 0) return 0xffffff;
  if (d < 0.4) return lerp(0xffffff, dusk, d / 0.4);
  return lerp(dusk, night, (d - 0.4) / 0.6);
}

interface Glint { x: number; y: number; born: number; life: number }
interface Flyer { x: number; y: number; vx: number; vy: number; phase: number; color: number; until: number; kind: "butterfly" | "firefly" | "gull" }
interface Cloud { img: Phaser.GameObjects.Image; x: number; y: number; speed: number }

export class Ambient {
  private fx: Phaser.GameObjects.Graphics;
  private air: Phaser.GameObjects.Graphics;
  private tint: Phaser.GameObjects.Rectangle;
  private glows: Phaser.GameObjects.Image[] = [];
  private glints: Glint[] = [];
  private flyers: Flyer[] = [];
  private clouds: Cloud[] = [];
  private last = 0;

  constructor(private scene: Phaser.Scene, private T: number, private w: number, private h: number,
    private tileAt: (x: number, y: number) => number, private clock: () => number) {
    this.fx = scene.add.graphics().setDepth(0.45); // on the ground and water, under trees and figures
    this.air = scene.add.graphics().setDepth(6.5); // butterflies and gulls, above figures
    this.tint = scene.add.rectangle(0, 0, 10, 10, 0xffffff).setOrigin(0).setDepth(9).setBlendMode(Phaser.BlendModes.MULTIPLY);
    if (!scene.textures.exists("glow")) {
      const c = scene.textures.createCanvas("glow", 128, 128)!;
      const ctx = c.getContext(), gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, "rgba(255,190,110,0.55)"); gr.addColorStop(0.45, "rgba(255,170,90,0.22)"); gr.addColorStop(1, "rgba(255,160,80,0)");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128); c.refresh();
    }
    if (!scene.textures.exists("cloud")) {
      const c = scene.textures.createCanvas("cloud", 256, 160)!;
      const ctx = c.getContext();
      for (const [cx, cy, r] of [[90, 85, 60], [150, 70, 55], [190, 95, 45], [60, 100, 40], [130, 105, 50]]) {
        const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, "rgba(0,0,0,0.5)"); gr.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
      }
      c.refresh();
    }
    for (let k = 0; k < 5; k++) {
      const x = Math.random() * w * T, y = Math.random() * h * T;
      const img = scene.add.image(x, y, "cloud").setDepth(4.5).setAlpha(0.22).setScale(2.5 + Math.random() * 2);
      this.clouds.push({ img, x, y, speed: 6 + Math.random() * 6 });
    }
  }

  /** Called every frame. `lights`: world positions (pixels) that glow at night. */
  update(cam: Phaser.Cameras.Scene2D.Camera, lights: { x: number; y: number }[]) {
    const now = performance.now();
    const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0);
    this.last = now;
    const T = this.T, view = cam.worldView;
    const fixed = (window as unknown as { __dayTime?: number }).__dayTime; // test hook
    const t = fixed ?? dayTime(this.clock()), dark = darkness(t);

    // day and night: the whole view is multiplied with a colour
    this.tint.setPosition(view.x - 4, view.y - 4).setSize(view.width + 8, view.height + 8).setFillStyle(tintAt(t));
    this.tint.setVisible(dark > 0);
    let n = 0;
    if (dark > 0.2) {
      for (const l of lights) {
        if (!view.contains(l.x, l.y)) continue;
        const img = this.glows[n] ?? (this.glows[n] = this.scene.add.image(0, 0, "glow").setDepth(9.1).setBlendMode(Phaser.BlendModes.ADD));
        img.setPosition(l.x, l.y - T * 0.3).setDisplaySize(T * 6, T * 6).setAlpha(dark).setVisible(true);
        n++;
      }
    }
    for (let k = n; k < this.glows.length; k++) this.glows[k].setVisible(false);

    // cloud shadows drift east; when one leaves the map it comes back on the other side
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x > (this.w + 8) * T) { c.x = -8 * T; c.y = Math.random() * this.h * T; }
      c.img.setPosition(c.x, c.y).setAlpha(0.22 * (1 - dark));
    }

    // glints on the water
    const g = this.fx;
    g.clear();
    const x0 = Math.max(0, Math.floor(view.x / T)), y0 = Math.max(0, Math.floor(view.y / T));
    const x1 = Math.min(this.w - 1, Math.floor(view.right / T)), y1 = Math.min(this.h - 1, Math.floor(view.bottom / T));
    const area = (x1 - x0 + 1) * (y1 - y0 + 1);
    const want = Math.min(60, Math.round(area / 25));
    for (let tries = 0; this.glints.length < want && tries < 6; tries++) {
      const x = x0 + Math.floor(Math.random() * (x1 - x0 + 1)), y = y0 + Math.floor(Math.random() * (y1 - y0 + 1));
      if (this.tileAt(x, y) !== TILE.WATER) continue;
      this.glints.push({ x: (x + Math.random()) * T, y: (y + Math.random()) * T, born: now, life: 900 + Math.random() * 900 });
    }
    this.glints = this.glints.filter((s) => now - s.born < s.life && view.contains(s.x, s.y));
    for (const s of this.glints) {
      const k = (now - s.born) / s.life, a = Math.sin(k * Math.PI) * (dark > 0.5 ? 0.45 : 0.85), len = 2 + 3 * Math.sin(k * Math.PI);
      g.lineStyle(1.5, 0xffffff, a).lineBetween(s.x - len, s.y, s.x + len, s.y);
      g.lineStyle(1, 0xffffff, a * 0.7).lineBetween(s.x, s.y - len * 0.5, s.x, s.y + len * 0.5);
    }

    // butterflies (day) or fireflies (night) over grass near the view, gulls over water
    const want2 = Math.min(14, Math.round(area / 90));
    for (let tries = 0; this.flyers.length < want2 && tries < 4; tries++) {
      const x = x0 + Math.floor(Math.random() * (x1 - x0 + 1)), y = y0 + Math.floor(Math.random() * (y1 - y0 + 1));
      const tile = this.tileAt(x, y);
      const life = now + 8000 + Math.random() * 12000;
      if (tile === TILE.WATER) {
        if (dark > 0.5 || Math.random() < 0.7) continue; // fewer gulls, none at night
        const a = Math.random() * Math.PI * 2;
        this.flyers.push({ x: (x + 0.5) * T, y: (y + 0.5) * T, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, phase: Math.random() * 6, color: 0xffffff, until: life, kind: "gull" });
      } else if (tile === TILE.GRASS || tile === TILE.SOIL) {
        const night = dark > 0.5;
        const colors = [0xffe14d, 0xff8fc8, 0xffffff, 0x9ad0ff, 0xffa64d];
        this.flyers.push({
          x: (x + 0.5) * T, y: (y + 0.5) * T, vx: 0, vy: 0, phase: Math.random() * 6,
          color: night ? 0xeaff8a : colors[Math.floor(Math.random() * colors.length)], until: life, kind: night ? "firefly" : "butterfly",
        });
      }
    }
    const a = this.air;
    a.clear();
    this.flyers = this.flyers.filter((f) => now < f.until && f.x > view.x - 4 * T && f.x < view.right + 4 * T && f.y > view.y - 4 * T && f.y < view.bottom + 4 * T);
    for (const f of this.flyers) {
      f.phase += dt;
      const fade = Math.min(1, (f.until - now) / 800);
      if (f.kind === "gull") {
        f.x += f.vx * dt; f.y += f.vy * dt;
        const flap = Math.sin(f.phase * 7) * 4;
        // its shadow on the water, then the bird itself: a flapping "v"
        a.lineStyle(2, 0x000000, 0.12 * fade).beginPath().moveTo(f.x - 7, f.y + 20 + flap).lineTo(f.x, f.y + 24).lineTo(f.x + 7, f.y + 20 + flap).strokePath();
        a.lineStyle(2.2, 0xffffff, 0.95 * fade).beginPath().moveTo(f.x - 8, f.y - 2 + flap).lineTo(f.x, f.y + 2).lineTo(f.x + 8, f.y - 2 + flap).strokePath();
        continue;
      }
      // wander: a slowly turning direction plus a little bobbing
      const dir = Math.sin(f.phase * 0.7) * 3 + f.phase * 0.4;
      const speed = f.kind === "firefly" ? 10 : 22;
      f.x += Math.cos(dir) * speed * dt; f.y += Math.sin(dir) * speed * dt + Math.sin(f.phase * 5) * 0.3;
      if (f.kind === "firefly") {
        const on = 0.5 + 0.5 * Math.sin(f.phase * 3);
        a.fillStyle(f.color, 0.25 * on * fade).fillCircle(f.x, f.y, 5);
        a.fillStyle(f.color, 0.95 * on * fade).fillCircle(f.x, f.y, 1.6);
      } else {
        const wing = 2 + Math.abs(Math.sin(f.phase * 14)) * 3;
        a.fillStyle(f.color, 0.95 * fade).fillEllipse(f.x - 2, f.y, wing, 4).fillEllipse(f.x + 2, f.y, wing, 4);
        a.fillStyle(0x333333, fade).fillRect(f.x - 0.5, f.y - 2, 1, 4);
      }
    }
  }
}
