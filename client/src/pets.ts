// The companions, drawn in code like the farm animals (side view, looking left). Two frames: standing, and a hop.
import type Phaser from "phaser";
import type { PetId } from "@mpgame/shared";
import { ellipse, outline } from "./animals";

const W = 40, H = 34;

/** Texture key of a pet picture; frame "0" stands, "1" runs. */
export function petTexture(scene: Phaser.Scene, id: PetId): string {
  const key = `pet-${id}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W * 2, H)!;
  const g = tex.getContext();
  for (let f = 0; f < 2; f++) {
    g.save();
    g.translate(f * W, 0);
    draw(g, id, f === 1);
    g.restore();
    tex.add(String(f), 0, f * W, 0, W, H);
  }
  tex.refresh();
  return key;
}

function draw(g: CanvasRenderingContext2D, id: PetId, step: boolean) {
  ellipse(g, 20, 31, 12, 2.5, "#0003"); // shadow
  const up = step ? -1.5 : 0;
  const legs = (color: string) => [13, 17, 25, 29].forEach((x, k) => {
    g.fillStyle = color;
    g.fillRect(x + (step ? (k % 2 ? 2 : -2) : 0), 24, 3, 7);
  });
  const body = (x: number, y: number, rx: number, ry: number, color: string) => { ellipse(g, x, y, rx, ry, color); outline(g); };
  const eye = (x: number, y: number) => ellipse(g, x, y, 1.3, 1.3, "#222");
  const triangle = (color: string, p: number[]) => {
    g.fillStyle = color; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[2], p[3]); g.lineTo(p[4], p[5]); g.fill();
  };
  if (id === "dog") {
    legs("#a8713c");
    ellipse(g, 32, 16 + up, 2.5, 6, "#c98d4f"); // wagging tail
    body(22, 21 + up, 11, 7, "#d9a05b");
    body(12, 14 + up, 8, 7.5, "#d9a05b");
    ellipse(g, 17, 14 + up, 3, 6, "#7a4a24"); // ear
    ellipse(g, 6, 17 + up, 4.5, 3.5, "#f0cfa0"); // muzzle
    ellipse(g, 2.5, 16 + up, 1.6, 1.4, "#222");
    eye(9, 12 + up);
    ellipse(g, 7, 21 + up, 1.6, 2, "#e86a7a"); // tongue
  } else if (id === "cat") {
    legs("#6d6d76");
    g.strokeStyle = "#8b8b95"; g.lineWidth = 3; g.lineCap = "round"; g.beginPath();
    g.moveTo(31, 21 + up); g.quadraticCurveTo(39, 18, 35, 7 + up); g.stroke(); // tail held high
    body(22, 21 + up, 10, 6.5, "#8b8b95");
    triangle("#8b8b95", [6, 11 + up, 7, 2 + up, 13, 9 + up]);
    triangle("#8b8b95", [13, 9 + up, 19, 2 + up, 19, 12 + up]);
    body(13, 14 + up, 7.5, 7, "#8b8b95");
    ellipse(g, 9, 17 + up, 3.5, 2.5, "#f1f1f1");
    ellipse(g, 7.5, 15.5 + up, 1.2, 1, "#e86a7a");
    eye(10, 12 + up); eye(15, 12 + up);
  } else if (id === "duck") {
    g.fillStyle = "#f29a2e";
    g.fillRect(17 + (step ? 3 : 0), 27, 3, 4); g.fillRect(23 - (step ? 3 : 0), 27, 3, 4);
    triangle("#f7d744", [29, 18 + up, 37, 13 + up, 33, 25 + up]); // tail
    body(23, 22 + up, 11, 7, "#ffe14d");
    ellipse(g, 24, 21 + up, 6, 3.5, "#f2c93a"); // wing
    body(14, 12 + up, 7, 6.5, "#ffe14d");
    ellipse(g, 6.5, 14 + up, 4, 2.2, "#f29a2e"); // beak
    eye(12, 10.5 + up);
  } else {
    legs("#d8d2c8");
    ellipse(g, 32, 20 + up, 3.5, 3.5, "#ffffff"); // cottontail
    body(22, 21 + up, 10, 7.5, "#eee8de");
    body(11, 5 + up, 2.6, 7.5, "#eee8de"); body(17, 6 + up, 2.6, 7.5, "#eee8de"); // long ears
    ellipse(g, 11, 6 + up, 1.1, 5, "#f4b6c2");
    body(13, 17 + up, 7, 6.5, "#eee8de");
    ellipse(g, 7, 18.5 + up, 1.3, 1.1, "#e86a7a");
    eye(11, 15 + up);
  }
}
