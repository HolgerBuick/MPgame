import Phaser from "phaser";
import { TILES, WORLD_H, WORLD_W, type ClientMsg, type PlayerState, type ServerMsg } from "@mpgame/shared";

const T = 32; // pixels per tile on screen

export interface GameHandle {
  destroy(): void;
  setTile(tile: number): void;
  setDir(dx: number, dy: number): void;
}

interface Callbacks {
  onInfo(text: string): void;
  onClose(reason: string): void;
}

export function startGame(parent: HTMLElement, token: string, code: string, cb: Callbacks): GameHandle {
  let ws: WebSocket | null = null;
  let you = "";
  let tiles: number[] = [];
  let selectedTile = 2;
  let dir = { x: 0, y: 0 };
  let sentDir = { x: 9, y: 9 };
  const players = new Map<string, { target: PlayerState; sprite: Phaser.GameObjects.Arc; label: Phaser.GameObjects.Text }>();
  let ground: Phaser.GameObjects.Graphics;
  let closed = false;

  const send = (m: ClientMsg) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));

  class MainScene extends Phaser.Scene {
    keys!: Record<string, Phaser.Input.Keyboard.Key>;

    create() {
      ground = this.add.graphics();
      this.cameras.main.setBackgroundColor(0x14181f);
      const kb = this.input.keyboard!;
      this.keys = kb.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as Record<string, Phaser.Input.Keyboard.Key>;

      // Click / tap a tile to place the selected tile. Clicking a tile that already holds it clears it to grass.
      this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
        const x = Math.floor(p.worldX / T), y = Math.floor(p.worldY / T);
        if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
        send({ t: "set", x, y, tile: tiles[y * WORLD_W + x] === selectedTile ? 0 : selectedTile });
      });

      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/ws?token=${encodeURIComponent(token)}&code=${encodeURIComponent(code)}`);
      ws.onmessage = (ev) => this.onMessage(JSON.parse(ev.data) as ServerMsg);
      ws.onclose = (ev) => { if (!closed) cb.onClose(ev.reason || "Disconnected"); };
    }

    onMessage(m: ServerMsg) {
      if (m.t === "welcome") {
        you = m.you;
        tiles = m.world.tiles;
        this.drawGround();
        this.cameras.main.setBounds(0, 0, WORLD_W * T, WORLD_H * T);
        cb.onInfo(`${m.world.name} · code ${m.world.code}`);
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

    update() {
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
      if (x === 0 && y === 0) { x = dir.x; y = dir.y; } // on-screen d-pad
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
    setTile(t) { selectedTile = t; },
    setDir(x, y) { dir = { x, y }; },
  };
}
