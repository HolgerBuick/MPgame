import type { WebSocket } from "ws";
import {
  INTEREST_RADIUS, MAX_PLAYERS_PER_WORLD, PLAYER_SPEED, REACH, TICK_RATE, TILES, WORLD_H, WORLD_W,
  isSolid, type ClientMsg, type PlayerState, type ServerMsg,
} from "@mpgame/shared";
import type { SavedWorld } from "./store.js";
import type { User } from "./auth.js";

interface Conn {
  user: User;
  ws: WebSocket;
  x: number;
  y: number;
  dx: number;
  dy: number;
}

const HALF = 0.3; // player collision half-size in tiles
const SPAWN = { x: WORLD_W / 2, y: WORLD_H / 2 };

/** A running world: authoritative simulation for up to MAX_PLAYERS_PER_WORLD players. */
export class World {
  readonly conns = new Map<string, Conn>();
  dirty = false;
  private tick = 0;
  private timer: NodeJS.Timeout | null = null;

  constructor(public data: SavedWorld, private onEmpty: (w: World) => void) {}

  get online() { return this.conns.size; }
  get isFull() { return this.conns.size >= MAX_PLAYERS_PER_WORLD; }

  private blocked(x: number, y: number): boolean {
    for (const [cx, cy] of [[x - HALF, y - HALF], [x + HALF, y - HALF], [x - HALF, y + HALF], [x + HALF, y + HALF]]) {
      const tx = Math.floor(cx), ty = Math.floor(cy);
      if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return true;
      if (isSolid(this.data.tiles[ty * WORLD_W + tx])) return true;
    }
    return false;
  }

  join(user: User, ws: WebSocket): boolean {
    const existing = this.conns.get(user.id);
    if (existing) existing.ws.close(4000, "Logged in elsewhere"); // one connection per user
    else if (this.isFull) return false;

    const saved = this.data.positions[user.id];
    const p = saved && !this.blockedAt(saved) ? saved : SPAWN;
    this.conns.set(user.id, { user, ws, x: p.x, y: p.y, dx: 0, dy: 0 });
    if (!this.data.members.includes(user.id)) { this.data.members.push(user.id); this.dirty = true; }

    this.send(ws, {
      t: "welcome", you: user.id,
      world: { name: this.data.name, code: this.data.code, w: WORLD_W, h: WORLD_H, tiles: this.data.tiles },
    });
    if (!this.timer) this.timer = setInterval(() => this.step(1 / TICK_RATE), 1000 / TICK_RATE);
    return true;
  }

  private blockedAt(p: { x: number; y: number }) { return this.blocked(p.x, p.y); }

  leave(user: User, ws: WebSocket) {
    const c = this.conns.get(user.id);
    if (!c || c.ws !== ws) return; // stale socket replaced by a newer one
    this.data.positions[user.id] = { x: c.x, y: c.y };
    this.dirty = true;
    this.conns.delete(user.id);
    if (this.conns.size === 0) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.onEmpty(this);
    }
  }

  handle(user: User, msg: ClientMsg) {
    const c = this.conns.get(user.id);
    if (!c) return;
    if (msg.t === "input") {
      const dx = Math.max(-1, Math.min(1, Number(msg.dx) || 0));
      const dy = Math.max(-1, Math.min(1, Number(msg.dy) || 0));
      const len = Math.hypot(dx, dy) || 1;
      c.dx = dx / Math.max(1, len); c.dy = dy / Math.max(1, len);
    } else if (msg.t === "set") {
      const x = Math.floor(msg.x), y = Math.floor(msg.y), tile = msg.tile;
      if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
      if (!Number.isInteger(tile) || tile < 0 || tile >= TILES.length) return;
      if (Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) > REACH) return; // server enforces reach
      if (this.data.tiles[y * WORLD_W + x] === tile) return;
      // Don't allow walling a player in: refuse solid tiles on top of anyone.
      if (isSolid(tile)) {
        for (const o of this.conns.values()) {
          if (Math.floor(o.x) === x && Math.floor(o.y) === y) return;
        }
      }
      this.data.tiles[y * WORLD_W + x] = tile;
      this.dirty = true;
      this.broadcast({ t: "tile", x, y, tile });
    }
  }

  private step(dt: number) {
    this.tick++;
    for (const c of this.conns.values()) {
      const nx = c.x + c.dx * PLAYER_SPEED * dt, ny = c.y + c.dy * PLAYER_SPEED * dt;
      if (!this.blocked(nx, c.y)) c.x = nx; // axis-separated so players slide along walls
      if (!this.blocked(c.x, ny)) c.y = ny;
    }
    // Area of interest: each client only gets players near them.
    const all: PlayerState[] = [...this.conns.values()].map((c) => ({
      id: c.user.id, name: c.user.name, x: round(c.x), y: round(c.y),
    }));
    for (const c of this.conns.values()) {
      const near = all.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) <= INTEREST_RADIUS);
      this.send(c.ws, { t: "state", tick: this.tick, players: near });
    }
  }

  snapshot(): SavedWorld {
    for (const c of this.conns.values()) this.data.positions[c.user.id] = { x: c.x, y: c.y };
    return this.data;
  }

  private send(ws: WebSocket, msg: ServerMsg) {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  }
  private broadcast(msg: ServerMsg) {
    for (const c of this.conns.values()) this.send(c.ws, msg);
  }
}

const round = (n: number) => Math.round(n * 100) / 100;
