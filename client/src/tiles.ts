// Draws every tile type once into a texture ("tiles"), used by the tilemap.
import type Phaser from "phaser";
import { TILE, TILES } from "@mpgame/shared";

function grass(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number) {
  g.fillStyle(0x4a9d4a).fillRect(x, y, s, s);
  g.fillStyle(0x3f8c40);
  for (const [bx, by] of [[5, 7], [19, 4], [12, 18], [25, 22], [4, 26]]) g.fillRect(x + bx, y + by, 2, 4);
}

export function drawTileArt(g: Phaser.GameObjects.Graphics, id: number, x: number, y: number, s: number) {
  switch (id) {
    case TILE.WATER:
      g.fillStyle(0x2f6fd6).fillRect(x, y, s, s);
      g.lineStyle(2, 0x5b8fe6, 1);
      g.lineBetween(x + 4, y + 9, x + 13, y + 9).lineBetween(x + 18, y + 22, x + 28, y + 22);
      break;
    case TILE.SAND:
      g.fillStyle(0xe0cf8a).fillRect(x, y, s, s);
      g.fillStyle(0xcdb870);
      for (const [bx, by] of [[6, 6], [20, 10], [12, 22], [26, 26], [3, 17]]) g.fillRect(x + bx, y + by, 2, 2);
      break;
    case TILE.STONE: // a rock on grass
      grass(g, x, y, s);
      g.fillStyle(0x6b6b6b).fillEllipse(x + 16, y + 19, 26, 20);
      g.fillStyle(0x9a9a9a).fillEllipse(x + 15, y + 16, 22, 16);
      g.fillStyle(0xbdbdbd).fillEllipse(x + 11, y + 12, 8, 5);
      break;
    case TILE.ORE: // a rust-brown rock with dark ore lumps
      grass(g, x, y, s);
      g.fillStyle(0x6a4a3a).fillEllipse(x + 16, y + 19, 26, 20);
      g.fillStyle(0x9a6b4f).fillEllipse(x + 15, y + 16, 22, 16);
      g.fillStyle(0x3b3f46).fillCircle(x + 10, y + 16, 3).fillCircle(x + 19, y + 12, 2.5).fillCircle(x + 20, y + 20, 3);
      g.fillStyle(0xc0c6cf).fillCircle(x + 9, y + 15, 1).fillCircle(x + 19, y + 19, 1);
      break;
    case TILE.TREE: // trunk + crown on grass
      grass(g, x, y, s);
      g.fillStyle(0x6d4c2f).fillRect(x + 13, y + 18, 6, 12);
      g.fillStyle(0x1f6a2c).fillCircle(x + 16, y + 13, 12);
      g.fillStyle(0x2e8b3d).fillCircle(x + 13, y + 10, 7);
      break;
    case TILE.SOIL:
      g.fillStyle(0x7a5230).fillRect(x, y, s, s);
      g.fillStyle(0x5e3e22);
      for (const ry of [6, 14, 22]) g.fillRect(x + 3, y + ry, s - 6, 3);
      break;
    case TILE.FENCE:
      grass(g, x, y, s);
      g.fillStyle(0x8a5a2b).fillRect(x, y + 10, s, 4).fillRect(x, y + 20, s, 4);
      g.fillStyle(0xb07a3a).fillRect(x + 4, y + 5, 5, 24).fillRect(x + 23, y + 5, 5, 24);
      break;
    case TILE.FLOOR:
      g.fillStyle(0xc99a5b).fillRect(x, y, s, s);
      g.fillStyle(0xa87a40);
      for (const ry of [0, 8, 16, 24]) g.fillRect(x, y + ry, s, 1);
      g.fillRect(x + 10, y, 1, 8).fillRect(x + 22, y + 8, 1, 8).fillRect(x + 6, y + 16, 1, 8).fillRect(x + 18, y + 24, 1, 8);
      break;
    case TILE.SCARECROW:
      grass(g, x, y, s);
      g.fillStyle(0x8a5a2b).fillRect(x + 15, y + 8, 3, 23).fillRect(x + 5, y + 14, 23, 3);
      g.fillStyle(0xc0392b).fillRect(x + 11, y + 14, 11, 9);
      g.fillStyle(0xe8c07a).fillCircle(x + 16, y + 9, 5);
      g.fillStyle(0x5d4037).fillTriangle(x + 9, y + 6, x + 23, y + 6, x + 16, y);
      break;
    case TILE.GATE: // a wooden door between two fence posts
      grass(g, x, y, s);
      g.fillStyle(0x8a5a2b).fillRect(x, y + 10, 4, 4).fillRect(x + s - 4, y + 10, 4, 4).fillRect(x, y + 20, 4, 4).fillRect(x + s - 4, y + 20, 4, 4);
      g.fillStyle(0x6d4320).fillRect(x + 2, y + 3, 5, 27).fillRect(x + s - 7, y + 3, 5, 27);
      g.fillStyle(0xc4894a).fillRect(x + 8, y + 7, 16, 21);
      g.fillStyle(0x9c6a35).fillRect(x + 8, y + 12, 16, 2).fillRect(x + 8, y + 20, 16, 2).fillRect(x + 15, y + 7, 2, 21);
      break;
    case TILE.PATH: // flat stones on grass
      grass(g, x, y, s);
      g.fillStyle(0x8f8a80);
      for (const [bx, by, w, h] of [[2, 2, 13, 12], [17, 3, 13, 10], [3, 16, 10, 13], [15, 15, 15, 14]]) g.fillRoundedRect(x + bx, y + by, w, h, 3);
      g.fillStyle(0xaaa59a);
      for (const [bx, by, w] of [[4, 4, 7], [19, 5, 7], [5, 18, 5], [17, 17, 8]]) g.fillRect(x + bx, y + by, w, 2);
      break;
    case TILE.GOLD: // a grey rock with shiny gold lumps
      grass(g, x, y, s);
      g.fillStyle(0x6b6b6b).fillEllipse(x + 16, y + 19, 26, 20);
      g.fillStyle(0x8f8f8f).fillEllipse(x + 15, y + 16, 22, 16);
      g.fillStyle(0xe0a91a).fillCircle(x + 10, y + 16, 3.5).fillCircle(x + 19, y + 12, 3).fillCircle(x + 21, y + 20, 3.5);
      g.fillStyle(0xfff1a8).fillCircle(x + 9, y + 15, 1.2).fillCircle(x + 18, y + 11, 1).fillCircle(x + 20, y + 19, 1.2);
      break;
    case TILE.WALL: // grey stone blocks
      grass(g, x, y, s);
      g.fillStyle(0x5f6266).fillRect(x, y + 4, s, 25);
      g.fillStyle(0x8d9196);
      for (const [bx, by, w] of [[1, 5, 14], [17, 5, 14], [1, 13, 8], [11, 13, 12], [25, 13, 6], [1, 21, 14], [17, 21, 14]]) g.fillRect(x + bx, y + by, w, 7);
      g.fillStyle(0xb0b4b8);
      for (const [bx, by, w] of [[2, 5, 6], [18, 5, 6], [12, 13, 5], [2, 21, 6], [18, 21, 6]]) g.fillRect(x + bx, y + by, w, 2);
      break;
    case TILE.STORE: // a little barn: red walls, dark roof, a door
      grass(g, x, y, s);
      g.fillStyle(0xa83a2c).fillRect(x + 3, y + 12, s - 6, 18);
      g.fillStyle(0x4b3226).fillTriangle(x, y + 13, x + s, y + 13, x + 16, y + 1);
      g.fillStyle(0xf2e6d0).fillRect(x + 11, y + 18, 10, 12);
      g.lineStyle(1.5, 0xa83a2c, 1).lineBetween(x + 11, y + 18, x + 21, y + 30).lineBetween(x + 21, y + 18, x + 11, y + 30);
      break;
    case TILE.MARKET: // a stall with a striped awning and crates
      grass(g, x, y, s);
      g.fillStyle(0x8a5a2b).fillRect(x + 4, y + 10, 3, 20).fillRect(x + s - 7, y + 10, 3, 20);
      for (let k = 0; k < 4; k++) g.fillStyle(k % 2 ? 0xffffff : 0xd83b3b).fillRect(x + 2 + k * 7, y + 3, 7, 8);
      g.fillStyle(0xc4894a).fillRect(x + 5, y + 20, 22, 9);
      g.fillStyle(0xe8771e).fillCircle(x + 10, y + 19, 3);
      g.fillStyle(0x6fcf5a).fillCircle(x + 16, y + 19, 3);
      g.fillStyle(0xe6b422).fillCircle(x + 22, y + 19, 3);
      break;
    case TILE.BRIDGE: // wooden planks over water
      g.fillStyle(0x2f6fd6).fillRect(x, y, s, s);
      g.fillStyle(0xa0703a).fillRect(x + 3, y, s - 6, s);
      g.fillStyle(0x7a5228);
      for (let ry = 0; ry < s; ry += 6) g.fillRect(x + 3, y + ry, s - 6, 1);
      g.fillStyle(0x5e3e1f).fillRect(x + 2, y, 2, s).fillRect(x + s - 4, y, 2, s);
      break;
    case TILE.FLAK: // anti-aircraft gun: sandbags around a gun pointing up
      grass(g, x, y, s);
      g.fillStyle(0xc9b27a).fillCircle(x + s / 2, y + s / 2 + 3, 12);
      g.fillStyle(0xa8915c);
      for (let k = 0; k < 8; k++) g.fillCircle(x + s / 2 + Math.cos(k * Math.PI / 4) * 10, y + s / 2 + 3 + Math.sin(k * Math.PI / 4) * 10, 3);
      g.fillStyle(0x4a5a3a).fillCircle(x + s / 2, y + s / 2 + 3, 6);
      g.fillStyle(0x2e3a25).fillRect(x + s / 2 - 2, y + 3, 4, 16).fillRect(x + s / 2 + 3, y + 5, 3, 14);
      break;
    default:
      grass(g, x, y, s);
  }
}

/**
 * Builds the "tiles" texture: each tile drawn once, with a 1-pixel border that repeats its edge pixels.
 * Without that border, thin lines appear between tiles when zoomed. Use with margin 1 and spacing 2.
 */
export function makeTileTexture(scene: Phaser.Scene, size: number) {
  const g = scene.make.graphics({}, false);
  for (const tl of TILES) drawTileArt(g, tl.id, tl.id * size, 0, size);
  g.generateTexture("tilesRaw", size * TILES.length, size);
  g.destroy();
  const src = scene.textures.get("tilesRaw").getSourceImage() as CanvasImageSource;
  const step = size + 2;
  const tex = scene.textures.createCanvas("tiles", step * TILES.length, step)!;
  const ctx = tex.getContext();
  for (const tl of TILES) {
    const sx = tl.id * size, ox = tl.id * step + 1;
    ctx.drawImage(src, sx, 0, size, size, ox, 1, size, size); // the tile
    ctx.drawImage(src, sx, 0, 1, size, ox - 1, 1, 1, size); // left edge
    ctx.drawImage(src, sx + size - 1, 0, 1, size, ox + size, 1, 1, size); // right edge
    ctx.drawImage(tex.getSourceImage() as CanvasImageSource, ox - 1, 1, size + 2, 1, ox - 1, 0, size + 2, 1); // top edge
    ctx.drawImage(tex.getSourceImage() as CanvasImageSource, ox - 1, size, size + 2, 1, ox - 1, size + 1, size + 2, 1); // bottom edge
  }
  tex.refresh();
  scene.textures.remove("tilesRaw");
}
