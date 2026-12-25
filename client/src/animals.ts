// Farm animals, drawn in code (side view, looking left; flipped to look right). Two frames each: standing, and a step.
import type Phaser from "phaser";
import type { AnimalKind } from "@mpgame/shared";

const W = 48, H = 40;

/** Texture key of an animal picture; frame "0" stands, "1" walks. */
export function animalTexture(scene: Phaser.Scene, kind: AnimalKind): string {
  const key = `animal-${kind}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, W * 2, H)!;
  const g = tex.getContext();
  for (let f = 0; f < 2; f++) {
    g.save();
    g.translate(f * W, 0);
    draw(g, kind, f === 1);
    g.restore();
    tex.add(String(f), 0, f * W, 0, W, H);
  }
  tex.refresh();
  return key;
}

export function ellipse(g: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}
function rect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
}
export function outline(g: CanvasRenderingContext2D) {
  g.lineWidth = 1.5;
  g.strokeStyle = "#0005";
  g.stroke();
}

function draw(g: CanvasRenderingContext2D, kind: AnimalKind, step: boolean) {
  ellipse(g, 24, 37, 15, 3, "#0003"); // shadow
  const legs = (xs: number[], top: number, len: number, color: string) => {
    xs.forEach((x, k) => rect(g, x + (step && k % 2 ? 2 : 0), top, 3, len - (step && k % 2 === 0 ? 1 : 0), color));
  };
  if (kind === "chicken") {
    legs([21, 26], 29, 7, "#e8a23a");
    ellipse(g, 26, 24, 10, 8, "#fbfbf5"); // body
    g.beginPath(); g.ellipse(26, 24, 10, 8, 0, 0, Math.PI * 2); outline(g);
    ellipse(g, 34, 20, 4, 6, "#ecece2"); // tail
    ellipse(g, 28, 24, 5, 3.5, "#e9e6d8"); // wing
    ellipse(g, 17, 15, 6, 6, "#fbfbf5"); // head
    g.beginPath(); g.ellipse(17, 15, 6, 6, 0, 0, Math.PI * 2); outline(g);
    ellipse(g, 17, 9, 3, 2.5, "#e03b2f"); ellipse(g, 14, 10, 2, 2, "#e03b2f"); // comb
    g.fillStyle = "#f2a533"; g.beginPath(); g.moveTo(11, 15); g.lineTo(7, 17); g.lineTo(11, 18); g.fill(); // beak
    ellipse(g, 12, 20, 1.6, 2.2, "#e03b2f"); // wattle
    ellipse(g, 15, 14, 1.2, 1.2, "#222");
    return;
  }
  if (kind === "sheep") {
    legs([15, 20, 29, 34], 27, 9, "#3b3b3b");
    for (const [x, y, r] of [[18, 22, 7], [25, 19, 8], [32, 22, 7], [22, 26, 7], [30, 26, 7], [36, 24, 5]]) ellipse(g, x, y, r, r, "#f4f1ea");
    for (const [x, y] of [[20, 19], [28, 17], [33, 21], [25, 25]]) ellipse(g, x, y, 2.5, 2, "#e2ded2"); // curls
    ellipse(g, 11, 20, 5.5, 6.5, "#3d3d3d"); // head
    ellipse(g, 13, 14, 4, 3, "#f4f1ea"); // wool on the head
    ellipse(g, 15, 19, 3, 2, "#3d3d3d"); // ear
    ellipse(g, 9, 19, 1.2, 1.2, "#fff");
    return;
  }
  if (kind === "pig") {
    legs([14, 19, 29, 34], 28, 8, "#e79aa6");
    g.fillStyle = "#f4b3bd"; g.beginPath(); g.roundRect(11, 14, 28, 16, 8); g.fill(); outline(g); // body
    ellipse(g, 24, 18, 9, 3, "#f8c8cf"); // light on its back
    ellipse(g, 32, 25, 4, 2.5, "#c98a63"); // mud
    g.strokeStyle = "#e08a98"; g.lineWidth = 1.6; g.beginPath(); // curly tail
    g.arc(41, 18, 2.5, Math.PI, Math.PI * 2.6); g.stroke();
    ellipse(g, 10, 19, 7, 6.5, "#f4b3bd"); // head
    g.beginPath(); g.ellipse(10, 19, 7, 6.5, 0, 0, Math.PI * 2); outline(g);
    ellipse(g, 4, 21, 3.5, 3, "#ee9aa8"); // snout
    ellipse(g, 3, 20.5, 0.8, 1, "#9a4a58"); ellipse(g, 5.2, 20.5, 0.8, 1, "#9a4a58");
    ellipse(g, 8, 17, 1.2, 1.2, "#222");
    g.fillStyle = "#e58e9c"; g.beginPath(); g.moveTo(11, 13); g.lineTo(16, 9); g.lineTo(16, 15); g.fill(); // ear
    return;
  }
  // cow
  legs([12, 17, 31, 36], 26, 10, "#f3efe8");
  rect(g, 12, 34, 3, 2, "#4a3a2a"); rect(g, 36, 34, 3, 2, "#4a3a2a");
  g.fillStyle = "#f7f4ee"; g.beginPath(); g.roundRect(10, 12, 32, 17, 7); g.fill(); outline(g);
  ellipse(g, 20, 17, 5, 4, "#2b2b2b"); ellipse(g, 33, 22, 6, 4, "#2b2b2b"); ellipse(g, 27, 14, 3, 2, "#2b2b2b"); // spots
  ellipse(g, 24, 28, 4, 2.5, "#f4b6c2"); // udder
  rect(g, 41, 14, 2, 10, "#e9e4da"); ellipse(g, 42, 25, 2, 2.5, "#2b2b2b"); // tail
  ellipse(g, 8, 15, 7, 6.5, "#f7f4ee"); // head
  g.beginPath(); g.ellipse(8, 15, 7, 6.5, 0, 0, Math.PI * 2); outline(g);
  ellipse(g, 5, 19, 5, 3.5, "#f4b6c2"); // muzzle
  ellipse(g, 3, 19, 0.9, 0.9, "#7a4a52"); ellipse(g, 7, 19, 0.9, 0.9, "#7a4a52");
  ellipse(g, 6, 13, 1.3, 1.3, "#222");
  ellipse(g, 13, 10, 3, 1.6, "#2b2b2b"); // ear
  rect(g, 6, 6, 2, 4, "#e8d9a8"); rect(g, 11, 6, 2, 4, "#e8d9a8"); // horns
}
