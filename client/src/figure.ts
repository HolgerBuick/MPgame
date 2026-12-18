// The player figure: a little farmer with a straw hat, drawn here (no image files), seen from the front, back and
// both sides, with 4 walking frames each. Every player gets their own shirt colour (picked from their id).
import type Phaser from "phaser";

export type Facing = "down" | "up" | "left" | "right";
const FACINGS: Facing[] = ["down", "up", "left", "right"];
export const FRAMES = 4;
/** Size of one frame in the texture; drawn at twice the size so it stays sharp when zoomed in. */
export const FW = 64, FH = 80;
/** Shown at half size: 32 × 40 screen pixels at zoom 1 (one tile wide). */
export const FIGURE_SCALE = 0.5;

export const SHIRTS = [0x3d7dd8, 0xd8463d, 0x3da35a, 0x9b59b6, 0xe67e22, 0x16a3a3, 0xd63b8f, 0x6d6d6d];
/** hat colours to choose from: straw (as always), red, blue, green, white */
export const HATS: [string, string][] = [["#e8c66a", "#c9a24a"], ["#d8463d", "#a8322b"], ["#3d6fd8", "#2c50a0"], ["#3da35a", "#2b7a42"], ["#f2f2ee", "#c8c8c0"]];
const PANTS = [0x3b4a6b, 0x5a4632, 0x2f3b2f, 0x4a3b5a];
const SKINS = [0xf2c9a0, 0xd9a37a, 0xa86f4c, 0x7a4b2e];
const HAIR = [0x4a2e1a, 0x1e1e1e, 0xc98b3c, 0x8a3b1e];

const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** This player's colour (their shirt), e.g. for the edge around what they built. */
export const shirtColor = (playerId: string, code = 0) => (code ? SHIRTS[(code - 1) % SHIRTS.length] : SHIRTS[hash(playerId) % SHIRTS.length]);

/** The texture key for this player's figure (made the first time it is needed). */
export function figureTexture(scene: Phaser.Scene, playerId: string, code = 0): string {
  const h = hash(playerId);
  const look = {
    shirt: code ? SHIRTS[(code - 1) % SHIRTS.length] : SHIRTS[h % SHIRTS.length], pants: PANTS[(h >>> 4) % PANTS.length],
    skin: SKINS[(h >>> 8) % SKINS.length], hair: HAIR[(h >>> 12) % HAIR.length],
    hat: code ? Math.floor((code - 1) / SHIRTS.length) % HATS.length : 0,
  };
  const key = `fig-${look.shirt}-${look.pants}-${look.skin}-${look.hair}-${look.hat}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, FW * FRAMES, FH * FACINGS.length)!;
  const ctx = tex.getContext();
  FACINGS.forEach((facing, row) => {
    for (let f = 0; f < FRAMES; f++) {
      ctx.save();
      ctx.translate(f * FW, row * FH);
      ctx.scale(2, 2); // draw in 32 × 40 units
      drawFigure(ctx, facing, f, look);
      ctx.restore();
      tex.add(frameName(facing, f), 0, f * FW, row * FH, FW, FH);
    }
  });
  tex.refresh();
  return key;
}

export const frameName = (facing: Facing, f: number) => `${facing}${f}`;

interface Look { shirt: number; pants: number; skin: number; hair: number; hat: number }

/** One frame, in a 32 × 40 box; the feet stand at about y = 36. Frame 0 and 2 stand, 1 and 3 are the steps. */
function drawFigure(c: CanvasRenderingContext2D, facing: Facing, f: number, look: Look) {
  const step = f === 1 ? 1 : f === 3 ? -1 : 0; // which leg is in front
  const bob = step ? -1 : 0; // the body goes up a little on each step
  const outline = "rgba(0,0,0,0.55)";
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  const round = (x: number, y: number, w: number, h: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
    c.strokeStyle = outline;
    c.lineWidth = 1;
    c.stroke();
  };
  const ellipse = (x: number, y: number, rx: number, ry: number, color: string, stroke = true) => {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    c.fill();
    if (stroke) { c.strokeStyle = outline; c.lineWidth = 1; c.stroke(); }
  };
  const shirt = hex(look.shirt), shirtDark = hex(darker(look.shirt)), pants = hex(look.pants), skin = hex(look.skin), hair = hex(look.hair);
  const shoe = "#3a2a1e", [straw, strawDark] = HATS[look.hat] ?? HATS[0];

  // shadow on the ground
  ellipse(16, 37, 9, 2.6, "rgba(0,0,0,0.25)", false);

  if (facing === "down" || facing === "up") {
    // legs: one forward (lower), one back (higher)
    const lY = 29 + (step > 0 ? 1 : step < 0 ? -1 : 0), rY = 29 + (step < 0 ? 1 : step > 0 ? -1 : 0);
    round(11, lY + bob, 4.5, 7, 1.5, pants);
    round(16.5, rY + bob, 4.5, 7, 1.5, pants);
    rect(11, lY + 5.5 + bob, 4.5, 2, shoe);
    rect(16.5, rY + 5.5 + bob, 4.5, 2, shoe);
    // arms swing the other way
    round(6.5, 19 + bob - step, 3.5, 9, 1.5, shirtDark);
    round(22, 19 + bob + step, 3.5, 9, 1.5, shirtDark);
    ellipse(8.2, 28 + bob - step, 1.8, 1.8, skin);
    ellipse(23.8, 28 + bob + step, 1.8, 1.8, skin);
    // body
    round(9.5, 18 + bob, 13, 12, 3, shirt);
    if (facing === "down") rect(14.5, 19 + bob, 3, 9, shirtDark); // overall strap / buttons
    // head
    ellipse(16, 12 + bob, 7, 6.5, facing === "down" ? skin : hair);
    if (facing === "down") {
      c.fillStyle = hair; // fringe under the hat
      c.fillRect(10, 8 + bob, 12, 2);
      c.fillStyle = "#2b1d14";
      c.fillRect(13, 12 + bob, 1.6, 2);
      c.fillRect(17.4, 12 + bob, 1.6, 2);
      c.fillStyle = "rgba(220,90,80,0.5)"; // cheeks
      c.fillRect(11.5, 14.5 + bob, 2, 1);
      c.fillRect(18.5, 14.5 + bob, 2, 1);
    }
  } else {
    const dir = facing === "right" ? 1 : -1;
    const x = (v: number) => 16 + (v - 16) * dir; // mirror for "left"
    // legs: apart on a step, together when standing
    const spread = step ? 3 : 0;
    round(x(16 - spread) - 2.25, 29 + bob, 4.5, 7, 1.5, pants);
    round(x(16 + spread) - 2.25, 29 + bob, 4.5, 7, 1.5, pants);
    rect(x(16 - spread + 1) - 2.25, 34.5 + bob, 4.5, 2, shoe);
    rect(x(16 + spread + 1) - 2.25, 34.5 + bob, 4.5, 2, shoe);
    // body
    round(11, 18 + bob, 10, 12, 3, shirt);
    // the arm on this side swings
    const swing = step * 2.5;
    round(x(15 + swing) - 1.75, 19 + bob, 3.5, 9, 1.5, shirtDark);
    ellipse(x(15 + swing), 28 + bob, 1.8, 1.8, skin);
    // head with hair at the back
    ellipse(16, 12 + bob, 6.5, 6.5, skin);
    c.fillStyle = hair;
    c.beginPath();
    c.ellipse(x(13.5), 11 + bob, 4.5, 5.5, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#2b1d14";
    c.fillRect(x(19) - 0.8, 12 + bob, 1.6, 2); // eye
    c.fillStyle = hex(darker(look.skin));
    c.fillRect(x(22) - 0.6, 13.5 + bob, 1.2, 1.2); // nose
  }

  // straw hat: brim and crown, with a band in the shirt colour
  ellipse(16, 8 + bob, 11, 3.6, straw);
  ellipse(16, 6 + bob, 6, 3.6, straw);
  c.fillStyle = strawDark;
  c.fillRect(10.5, 6.5 + bob, 11, 1);
  c.fillStyle = shirt;
  c.fillRect(10.5, 7 + bob, 11, 1.6);
}

function darker(c: number) {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  return (Math.round(r * 0.72) << 16) | (Math.round(g * 0.72) << 8) | Math.round(b * 0.72);
}

/**
 * A small plane seen from above, nose pointing right (rotate it to the heading). The body has the player's shirt
 * colour. Drawn at 2× like the figure: 96 × 96 texture pixels.
 */
export function planeTexture(scene: Phaser.Scene, playerId: string, code = 0): string {
  const h = hash(playerId);
  const body = code ? SHIRTS[(code - 1) % SHIRTS.length] : SHIRTS[h % SHIRTS.length];
  const key = `plane-${body}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 96, 96)!;
  const c = tex.getContext();
  c.scale(2, 2); // 48 × 48 units, centre (24, 24)
  const outline = "rgba(0,0,0,0.6)";
  const shape = (pts: [number, number][], color: string) => {
    c.fillStyle = color;
    c.beginPath();
    pts.forEach(([x, y], k) => (k ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
    c.strokeStyle = outline;
    c.lineWidth = 1;
    c.stroke();
  };
  const light = "#f4f1ea", main = hex(body), dark = hex(darker(body));
  shape([[22, 4], [28, 4], [30, 22], [30, 26], [28, 44], [22, 44], [20, 26], [20, 22]], light); // wings
  c.fillStyle = main;
  c.fillRect(22.5, 5, 5, 3);
  c.fillRect(22.5, 40, 5, 3); // coloured wing tips
  shape([[5, 18], [9, 18], [10, 22], [10, 26], [9, 30], [5, 30], [6, 26], [6, 22]], light); // tail plane
  shape([[4, 22], [36, 20], [42, 22], [44, 24], [42, 26], [36, 28], [4, 26]], main); // body
  c.fillStyle = dark;
  c.fillRect(10, 23.2, 24, 1.6); // a stripe
  c.fillStyle = "#9fd3ff";
  c.beginPath();
  c.ellipse(33, 24, 3.5, 2.6, 0, 0, Math.PI * 2); // cockpit
  c.fill();
  c.fillStyle = "#555";
  c.fillRect(44, 17, 1.6, 14); // propeller
  tex.refresh();
  return key;
}

/**
 * A small tractor seen from above, bonnet pointing right (rotate it to the heading), in the player's colour: big rear
 * wheels, small front wheels, the seat at the back (where the farmer sits). 80 × 56 texture pixels (40 × 28 units).
 */
export function tractorTexture(scene: Phaser.Scene, playerId: string, code = 0): string {
  const h = hash(playerId);
  const body = code ? SHIRTS[(code - 1) % SHIRTS.length] : SHIRTS[h % SHIRTS.length];
  const key = `tractor-${body}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 80, 56)!;
  const c = tex.getContext();
  c.scale(2, 2);
  const main = hex(body), dark = hex(darker(body));
  const rect = (x: number, y: number, w: number, hh: number, color: string, r = 1.5) => {
    c.fillStyle = color; // (by hand: older phones lack ctx.roundRect)
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + hh, r);
    c.arcTo(x + w, y + hh, x, y + hh, r);
    c.arcTo(x, y + hh, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
    c.fill();
  };
  // wheels, with tread
  for (const y of [0.5, 20.5]) {
    rect(3, y, 13, 7, "#2a2a2a", 2);
    c.fillStyle = "#4a4a4a";
    for (let x = 4.5; x < 15; x += 2.5) c.fillRect(x, y + 0.5, 1, 6);
  }
  for (const y of [3.5, 19.5]) rect(28, y, 8, 5, "#2a2a2a", 1.5);
  c.fillStyle = "#555";
  c.fillRect(30.5, 8, 2, 12); // front axle
  rect(2, 7, 16, 14, dark, 2); // the back with the fenders
  rect(15, 9.5, 21, 9, main, 3); // bonnet
  c.fillStyle = "rgba(255,255,255,0.35)";
  c.fillRect(17, 10.5, 17, 2); // shine on the bonnet
  c.fillStyle = "#333";
  c.fillRect(35, 11, 1.5, 6); // grille
  c.beginPath();
  c.arc(22, 12, 1.4, 0, Math.PI * 2); // exhaust pipe
  c.fill();
  rect(5, 10, 7, 8, "#3b2a1a", 2); // seat
  c.strokeStyle = "rgba(0,0,0,0.55)";
  c.lineWidth = 0.8;
  c.strokeRect(15, 9.5, 21, 9);
  tex.refresh();
  return key;
}

/** A small wooden trailer seen from above, drawbar pointing right (rotate it to the heading). 64 × 48 px. */
export function trailerTexture(scene: Phaser.Scene): string {
  const key = "trailer";
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, 64, 48)!;
  const c = tex.getContext();
  c.fillStyle = "#2b2b2b";
  for (const [x, y] of [[14, 4], [14, 38], [34, 4], [34, 38]]) c.fillRect(x, y, 12, 6); // wheels
  c.fillStyle = "#555";
  c.fillRect(48, 22, 14, 4); // drawbar
  c.fillStyle = "#8a5a2b";
  c.fillRect(6, 8, 44, 32);
  c.fillStyle = "#b07a3f";
  c.fillRect(9, 11, 38, 26);
  c.strokeStyle = "#6b4420";
  c.lineWidth = 1.5;
  for (let x = 16; x < 46; x += 8) { c.beginPath(); c.moveTo(x, 11); c.lineTo(x, 37); c.stroke(); }
  tex.refresh();
  return key;
}

/** The shirt colour (index into SHIRTS) a player gets from their id, before they choose one. */
export const shirtOf = (playerId: string) => hash(playerId) % SHIRTS.length;
