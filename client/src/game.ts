import Phaser from "phaser";
import {
  CROPS, REACH, TILES, WORLD_H, WORLD_W,
  type ClientMsg, type CropId, type Inventory, type ItemId, type PlayerState, type ServerMsg,
} from "@mpgame/shared";

const T = 32; // pixels per tile on screen

export interface GameHandle {
  destroy(): void;
  /** Select the item used by taps (null = bare hands). */
  setItem(item: ItemId | null): void;
  craft(id: string): void;
}

interface Callbacks {
  onInfo(text: string): void;
  onInv(items: Inventory): void;
  onClose(reason: string): void;
}

export function startGame(parent: HTMLElement, token: string, code: string, cb: Callbacks): GameHandle {
  let ws: WebSocket | null = null;
  let you = "";
  let tiles: number[] = [];
  let selectedItem: ItemId | null = null;
  const crops = new Map<number, { type: CropId; at: number }>();
  let timeOffset = 0; // server time minus local time
  let flash: { x: number; y: number; until: number; ok: boolean } | null = null;
  let nextCropDraw = 0;
  let sentDir = { x: 9, y: 9 };
  // Drag-to-move: touching within GRAB tiles of the figure makes it walk toward the finger.
  const GRAB = 1.6;
  let dragPtr: Phaser.Input.Pointer | null = null;
  let tap: { id: number; x: number; y: number; t: number } | null = null;
  const players = new Map<string, { target: PlayerState; sprite: Phaser.GameObjects.Arc; label: Phaser.GameObjects.Text }>();
  let ground: Phaser.GameObjects.Graphics;
  let closed = false;

  const send = (m: ClientMsg) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));

  class MainScene extends Phaser.Scene {
    keys!: Record<string, Phaser.Input.Keyboard.Key>;
    finger!: Phaser.GameObjects.Graphics;
    cropsG!: Phaser.GameObjects.Graphics;

    create() {
      ground = this.add.graphics();
      this.cameras.main.setBackgroundColor(0x14181f);
      const kb = this.input.keyboard!;
      this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as Record<string, Phaser.Input.Keyboard.Key>;

      this.cropsG = this.add.graphics().setDepth(1);
      this.finger = this.add.graphics().setDepth(5);

      // Press on the figure: drag to walk. Press elsewhere: a quick tap/click uses the selected item on that tile.
      this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
        const me = players.get(you);
        const w = this.cameras.main.getWorldPoint(p.x, p.y);
        if (me && !dragPtr && Math.hypot(w.x - me.sprite.x, w.y - me.sprite.y) <= GRAB * T) {
          dragPtr = p;
        } else {
          tap = { id: p.id, x: p.x, y: p.y, t: performance.now() };
        }
      });
      const release = (p: Phaser.Input.Pointer) => {
        if (dragPtr?.id === p.id) dragPtr = null;
        if (tap && tap.id === p.id) {
          const quick = performance.now() - tap.t < 500 && Math.hypot(p.x - tap.x, p.y - tap.y) < 12;
          tap = null;
          if (!quick) return;
          const w = this.cameras.main.getWorldPoint(p.x, p.y);
          const x = Math.floor(w.x / T), y = Math.floor(w.y / T);
          if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
          const me = players.get(you);
          const ok = !!me && Math.hypot(x + 0.5 - me.sprite.x / T, y + 0.5 - me.sprite.y / T) <= REACH;
          flash = { x, y, until: performance.now() + 250, ok };
          if (ok) send({ t: "use", x, y, item: selectedItem });
        }
      };
      this.input.on("pointerup", release);
      this.input.on("pointerupoutside", release);

      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/ws?token=${encodeURIComponent(token)}&code=${encodeURIComponent(code)}`);
      ws.onmessage = (ev) => this.onMessage(JSON.parse(ev.data) as ServerMsg);
      ws.onclose = (ev) => { if (!closed) cb.onClose(ev.reason || "Disconnected"); };
    }

    onMessage(m: ServerMsg) {
      if (m.t === "welcome") {
        you = m.you;
        tiles = m.world.tiles;
        timeOffset = m.now - Date.now();
        crops.clear();
        for (const c of m.crops) crops.set(c.i, { type: c.type, at: c.at });
        cb.onInv(m.inv);
        this.drawGround();
        this.cameras.main.setBounds(0, 0, WORLD_W * T, WORLD_H * T);
        cb.onInfo(`${m.world.name} · code ${m.world.code}`);
      } else if (m.t === "inv") {
        cb.onInv(m.items);
      } else if (m.t === "crop") {
        if (m.crop) crops.set(m.i, m.crop); else crops.delete(m.i);
        nextCropDraw = 0;
      } else if (m.t === "tile") {
        tiles[m.y * WORLD_W + m.x] = m.tile;
        this.drawGround();
      } else if (m.t === "state") {
        const seen = new Set<string>();
        for (const p of m.players) {
          seen.add(p.id);
          let e = players.get(p.id);
          if (!e) {
            const mine = p.id === you;
            const sprite = this.add.circle(p.x * T, p.y * T, T * 0.35, mine ? 0xffd34d : 0xff6f6f).setStrokeStyle(2, 0x000000).setDepth(2);
            const label = this.add.text(p.x * T, p.y * T - T * 0.7, p.name, { fontSize: "12px", color: "#fff", stroke: "#000", strokeThickness: 3 }).setOrigin(0.5).setDepth(3);
            e = { target: p, sprite, label };
            players.set(p.id, e);
            sprite.setPosition(p.x * T, p.y * T);
            if (mine) this.cameras.main.startFollow(sprite, true, 0.15, 0.15);
          }
          e.target = p;
        }
        for (const [id, e] of players) {
          if (!seen.has(id)) { e.sprite.destroy(); e.label.destroy(); players.delete(id); }
        }
      } else if (m.t === "error") {
        closed = true;
        cb.onClose(m.message);
      }
    }

    drawGround() {
      ground.clear();
      for (let y = 0; y < WORLD_H; y++) {
        for (let x = 0; x < WORLD_W; x++) {
          ground.fillStyle(TILES[tiles[y * WORLD_W + x]]?.color ?? 0xff00ff);
          ground.fillRect(x * T, y * T, T, T);
        }
      }
    }

    drawCrops() {
      const g = this.cropsG;
      g.clear();
      const now = Date.now() + timeOffset;
      for (const [i, c] of crops) {
        const def = CROPS[c.type];
        if (!def) continue;
        const px = (i % WORLD_W) * T, py = Math.floor(i / WORLD_W) * T;
        const p = (now - c.at) / def.growMs;
        if (p < 0.34) {
          g.fillStyle(0x6fcf5a).fillCircle(px + T / 2, py + T / 2, 4);
        } else if (p < 1) {
          g.fillStyle(0x4fbf3f).fillRect(px + T / 2 - 2, py + 10, 4, 14).fillCircle(px + T / 2, py + 10, 6);
        } else {
          for (const dx of [-8, 0, 8]) g.fillStyle(0xe6b422).fillRect(px + T / 2 + dx - 2, py + 6, 4, 20).fillCircle(px + T / 2 + dx, py + 6, 4);
        }
      }
    }

    update() {
      if (performance.now() >= nextCropDraw) { this.drawCrops(); nextCropDraw = performance.now() + 500; }
      // Smooth remote + local motion toward the latest server position.
      for (const e of players.values()) {
        const k = 0.35;
        e.sprite.x += (e.target.x * T - e.sprite.x) * k;
        e.sprite.y += (e.target.y * T - e.sprite.y) * k;
        e.label.setPosition(e.sprite.x, e.sprite.y - T * 0.7);
      }
      const k = this.keys;
      let x = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
      let y = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
      this.finger.clear();
      if (flash && performance.now() < flash.until) {
        this.finger.lineStyle(3, flash.ok ? 0xffffff : 0xff5555, 0.9).strokeRect(flash.x * T + 1, flash.y * T + 1, T - 2, T - 2);
      }
      const me = players.get(you);
      if (x === 0 && y === 0 && dragPtr && me) {
        // Walk toward the finger; slow down and stop as the figure reaches it.
        const w = this.cameras.main.getWorldPoint(dragPtr.x, dragPtr.y);
        const dx = (w.x - me.sprite.x) / T, dy = (w.y - me.sprite.y) / T;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.2) {
          const speed = Math.min(1, dist / 1.2);
          x = Math.round((dx / dist) * speed * 100) / 100;
          y = Math.round((dy / dist) * speed * 100) / 100;
        }
        this.finger.lineStyle(2, 0xffffff, 0.6).strokeCircle(w.x, w.y, T * 0.45);
      }
      if (x !== sentDir.x || y !== sentDir.y) {
        sentDir = { x, y };
        send({ t: "input", dx: x, dy: y });
      }
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
    scene: MainScene,
    input: { activePointers: 3 },
  });

  return {
    destroy() { closed = true; ws?.close(); game.destroy(true); players.clear(); },
    setItem(item) { selectedItem = item; },
    craft(id) { send({ t: "craft", id }); },
  };
}
