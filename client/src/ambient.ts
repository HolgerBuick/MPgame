// Atmosphere: things that make the island feel alive but don't change the game.
//   – a day that turns into evening and a (mild) night, the same for everyone (it follows the clock)
//   – glints on the water, cloud shadows drifting over the land
//   – butterflies over the meadows by day, fireflies at night, gulls over the sea
//   – at night a warm lantern glow around every figure
//   – the season: snow instead of rain in winter, falling leaves in autumn, no butterflies in the cold
import Phaser from "phaser";
import { TILE, isRaining } from "@mpgame/shared";
import { currentSeason, darkness, dayTime, tintAt } from "./daytime";
export { darkness, dayTime } from "./daytime";

interface Glint { x: number; y: number; born: number; life: number }
interface Flyer { x: number; y: number; vx: number; vy: number; phase: number; color: number; until: number; kind: "butterfly" | "firefly" | "gull" | "leaf" }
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
  /** how hard it rains, 0…1 (eased, so rain comes and goes softly) */
  private rain = 0;
  private drops: Phaser.GameObjects.Graphics;
  private ripples: { x: number; y: number; born: number }[] = [];
  /** eased time between frames (ms), and how many of the small effects to draw (1 = all; less on a slow phone) */
  private frameMs = 16;
  private quality = 1;

  constructor(private scene: Phaser.Scene, private T: number, private w: number, private h: number,
    private tileAt: (x: number, y: number) => number, private clock: () => number) {
    this.fx = scene.add.graphics().setDepth(0.45); // on the ground and water, under trees and figures
    this.air = scene.add.graphics().setDepth(6.5); // butterflies and gulls, above figures
    this.drops = scene.add.graphics().setDepth(8.9);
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
    this.meadow();
    for (let k = 0; k < 5; k++) {
      const x = Math.random() * w * T, y = Math.random() * h * T;
      const img = scene.add.image(x, y, "cloud").setDepth(4.5).setAlpha(0.22).setScale(2.5 + Math.random() * 2);
      this.clouds.push({ img, x, y, speed: 6 + Math.random() * 6 });
    }
  }

  /**
   * Soft lighter and darker patches over the meadows, so large grass areas don't look like one flat carpet. Always in
   * the same places; drawn right over the ground, under everything that stands on it.
   */
  private meadow() {
    if (!this.scene.textures.exists("patch")) {
      const c = this.scene.textures.createCanvas("patch", 128, 128)!;
      const ctx = c.getContext(), gr = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.55, "rgba(255,255,255,0.6)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128); c.refresh();
    }
    const T = this.T, STEP = 5; // one candidate per 5 × 5 tiles
    for (let gy = 0; gy < this.h; gy += STEP) for (let gx = 0; gx < this.w; gx += STEP) {
      const r = (k: number) => Math.abs(Math.sin(gx * 12.9898 + gy * 78.233 + k * 37.7) * 43758.5453) % 1;
      const x = gx + r(1) * STEP, y = gy + r(2) * STEP, size = (3 + r(3) * 3) * T;
      // only well inside the land: a patch must not colour the sea or the beach
      const reach = Math.ceil(size / T / 2);
      const onLand = [[0, 0], [reach, 0], [-reach, 0], [0, reach], [0, -reach]].every(([dx, dy]) => {
        const t = this.tileAt(Math.floor(x + dx), Math.floor(y + dy));
        return t !== TILE.WATER && t !== TILE.SAND;
      });
      if (!onLand) continue;
      const light = r(4) < 0.5;
      this.scene.add.image(x * T, y * T, "patch").setDisplaySize(size, size * 0.75).setDepth(0.4)
        .setTint(light ? 0xf4ff9a : 0x0d4a30).setAlpha(light ? 0.16 : 0.13);
    }
  }

  /** Rain: slanted streaks over the view and rings on the water. In winter it snows instead. */
  private drawRain(view: Phaser.Geom.Rectangle, now: number, snow: boolean) {
    const g = this.drops;
    g.clear();
    if (this.rain <= 0) return;
    if (snow) { // flakes in a sheet that slides down slowly and sways
      const n = Math.round(Math.min(160, (view.width * view.height) / 4000) * this.rain * this.quality);
      for (let k = 0; k < n; k++) {
        const seedX = (k * 7919) % 1000 / 1000, seedY = (k * 104729) % 1000 / 1000, speed = 0.7 + ((k * 31) % 10) / 20;
        const y = view.y + ((seedY * view.height + (now / 1000) * 45 * speed) % (view.height + 20)) - 10;
        const x = view.x + ((seedX * view.width + Math.sin(now / 900 + k) * 8 + view.width) % view.width);
        g.fillStyle(0xffffff, 0.85).fillCircle(x, y, 1.2 + (k % 3) * 0.5);
      }
      return;
    }
    const n = Math.round(Math.min(220, (view.width * view.height) / 3000) * this.rain * this.quality);
    const fall = 900, len = 14; // pixels per second, streak length
    g.lineStyle(1.2, 0xdfe9f5, 0.55);
    for (let k = 0; k < n; k++) {
      // each drop has a fixed place in a repeating sheet that slides down: no objects to keep
      const seedX = (k * 7919) % 1000 / 1000, seedY = (k * 104729) % 1000 / 1000, speed = 0.8 + ((k * 31) % 10) / 25;
      const y = view.y + ((seedY * view.height + (now / 1000) * fall * speed) % (view.height + 40)) - 20;
      const x = view.x + ((seedX * view.width + (y - view.y) * 0.25) % view.width);
      g.lineBetween(x, y, x - len * 0.25, y - len);
    }
    // rings where drops hit the water
    if (Math.random() < this.rain * 0.9) {
      const T = this.T, x = view.x + Math.random() * view.width, y = view.y + Math.random() * view.height;
      if (this.tileAt(Math.floor(x / T), Math.floor(y / T)) === TILE.WATER) this.ripples.push({ x, y, born: now });
    }
    this.ripples = this.ripples.filter((r) => now - r.born < 700);
    for (const r of this.ripples) {
      const k = (now - r.born) / 700;
      g.lineStyle(1, 0xffffff, 0.5 * (1 - k)).strokeEllipse(r.x, r.y, 3 + k * 12, 1.5 + k * 6);
    }
  }

  /** Called every frame. `lights`: world positions (pixels) that glow at night. */
  update(cam: Phaser.Cameras.Scene2D.Camera, lights: { x: number; y: number }[]) {
    const now = performance.now();
    const dt = Math.min(0.1, this.last ? (now - this.last) / 1000 : 0);
    this.last = now;
    // a phone that can't keep up gets fewer glints, butterflies and raindrops (with some slack, so it doesn't flicker)
    if (dt > 0) this.frameMs += (Math.min(200, dt * 1000) - this.frameMs) * 0.03;
    const q = this.frameMs > 45 ? 0.35 : this.frameMs > 30 ? 0.65 : this.frameMs < 22 ? 1 : this.quality;
    if (q !== this.quality) { this.quality = q; (window as unknown as { __quality?: number }).__quality = q; }
    const T = this.T, view = cam.worldView;
    const fixed = (window as unknown as { __dayTime?: number }).__dayTime; // test hook
    const t = fixed ?? dayTime(this.clock()), dark = darkness(t);

    // day and night: the whole view is multiplied with a colour
    const forced = (window as unknown as { __rain?: boolean }).__rain; // test hook
    const raining = forced ?? isRaining(this.clock());
    this.rain += ((raining ? 1 : 0) - this.rain) * Math.min(1, dt * 0.5);
    if (this.rain < 0.01) this.rain = raining ? 0.01 : 0;
    // rain makes the light grey and a little darker: multiply both colours
    const day = tintAt(t), wet = this.rain * 0.28;
    const ch = (c: number, sh: number) => Math.round(((c >> sh) & 255) * (1 - wet * (sh === 0 ? 0.6 : 1)));
    const col = (ch(day, 16) << 16) | (ch(day, 8) << 8) | ch(day, 0);
    this.tint.setPosition(view.x - 4, view.y - 4).setSize(view.width + 8, view.height + 8).setFillStyle(col);
    this.tint.setVisible(dark > 0 || this.rain > 0);
    const season = currentSeason(this.clock());
    this.drawRain(view, now, season === "winter");
    let n = 0;
    if (dark > 0.2) {
      for (const l of lights) {
        if (!view.contains(l.x, l.y)) continue;
        const img = this.glows[n] ?? (this.glows[n] = this.scene.add.image(0, 0, "glow").setDepth(9.1).setBlendMode(Phaser.BlendModes.ADD));
        img.setPosition(l.x, l.y - T * 0.3).setDisplaySize(T * 5, T * 5).setAlpha(dark * 0.7).setVisible(true);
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
    const want = Math.round(Math.min(60, area / 25) * this.quality);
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
    const want2 = Math.round(Math.min(14, area / 90) * this.quality);
    for (let tries = 0; this.flyers.length < want2 && tries < 4; tries++) {
      const x = x0 + Math.floor(Math.random() * (x1 - x0 + 1)), y = y0 + Math.floor(Math.random() * (y1 - y0 + 1));
      const tile = this.tileAt(x, y);
      const life = now + 8000 + Math.random() * 12000;
      if (tile === TILE.WATER) {
        if (dark > 0.5 || Math.random() < 0.7) continue; // fewer gulls, none at night
        const a = Math.random() * Math.PI * 2;
        this.flyers.push({ x: (x + 0.5) * T, y: (y + 0.5) * T, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40, phase: Math.random() * 6, color: 0xffffff, until: life, kind: "gull" });
      } else if (tile === TILE.TREE && season === "autumn" && dark < 0.5 && this.rain < 0.3 && Math.random() < 0.5) {
        // a leaf lets go of a tree and drifts down
        const colors = [0xe08a2a, 0xc0601e, 0xf2b24a, 0x9a4a1a];
        this.flyers.push({ x: (x + 0.3 + Math.random() * 0.4) * T, y: (y + 0.2) * T, vx: 6 + Math.random() * 6, vy: 14, phase: Math.random() * 6, color: colors[Math.floor(Math.random() * colors.length)], until: now + 2500 + Math.random() * 1500, kind: "leaf" });
      } else if ((tile === TILE.GRASS || tile === TILE.SOIL) && this.rain < 0.3 && season !== "winter") {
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
      if (f.kind === "leaf") { // falls, swinging from side to side
        f.x += (f.vx + Math.sin(f.phase * 3) * 14) * dt; f.y += f.vy * dt;
        a.fillStyle(f.color, 0.95 * fade).fillEllipse(f.x, f.y, 4 + Math.sin(f.phase * 3) * 1.5, 2.5);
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
