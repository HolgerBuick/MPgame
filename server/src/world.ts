import type { WebSocket } from "ws";
import {
  CROPS, GATHER, INTEREST_RADIUS, MAX_PLAYERS_PER_WORLD, MAX_STACK, PLAYER_SPEED, RECIPES, REACH, START_ITEMS,
  TICK_RATE, TILE, USABLE, WORLD_H, WORLD_W, isItem, isSolid,
  type ClientMsg, type CropId, type CropState, type Inventory, type ItemId, type PlayerState, type ServerMsg,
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

    const crops: CropState[] = Object.entries(this.data.crops).map(([i, c]) => ({ i: Number(i), type: c.type as CropId, at: c.at }));
    this.send(ws, {
      t: "welcome", you: user.id, now: Date.now(), inv: this.inventory(user.id), crops,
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
    } else if (msg.t === "use") {
      this.use(c, msg);
    } else if (msg.t === "craft") {
      this.craft(c, String(msg.id));
    }
  }

  // ---- inventory ----
  private inventory(userId: string): Inventory {
    return (this.data.inventories[userId] ??= { ...START_ITEMS });
  }
  private count(c: Conn, item: ItemId) { return this.inventory(c.user.id)[item] ?? 0; }
  private give(c: Conn, items: Inventory) {
    const inv = this.inventory(c.user.id);
    for (const [k, n] of Object.entries(items) as [ItemId, number][]) inv[k] = Math.min(MAX_STACK, (inv[k] ?? 0) + n);
  }
  private take(c: Conn, items: Inventory) {
    const inv = this.inventory(c.user.id);
    for (const [k, n] of Object.entries(items) as [ItemId, number][]) inv[k] = (inv[k] ?? 0) - n;
  }
  private sendInv(c: Conn) {
    this.dirty = true;
    this.send(c.ws, { t: "inv", items: { ...this.inventory(c.user.id) } });
  }

  private craft(c: Conn, id: string) {
    const r = RECIPES.find((x) => x.id === id);
    if (!r) return;
    for (const [k, n] of Object.entries(r.needs) as [ItemId, number][]) if (this.count(c, k) < n) return;
    this.take(c, r.needs);
    this.give(c, r.out);
    this.sendInv(c);
  }

  // ---- using an item (or bare hands) on a tile ----
  private setTile(i: number, tile: number) {
    this.data.tiles[i] = tile;
    this.dirty = true;
    this.broadcast({ t: "tile", x: i % WORLD_W, y: Math.floor(i / WORLD_W), tile });
  }
  private setCrop(i: number, crop: { type: CropId; at: number } | null) {
    if (crop) this.data.crops[i] = crop; else delete this.data.crops[i];
    this.dirty = true;
    this.broadcast({ t: "crop", i, crop });
  }

  private use(c: Conn, msg: Extract<ClientMsg, { t: "use" }>) {
    const x = Math.floor(msg.x), y = Math.floor(msg.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
    if (Math.hypot(x + 0.5 - c.x, y + 0.5 - c.y) > REACH) return; // server enforces reach

    const item = msg.item;
    if (item !== null) {
      if (!isItem(item) || !USABLE.includes(item) || this.count(c, item) < 1) return;
    }
    const i = y * WORLD_W + x;
    const tile = this.data.tiles[i];
    const crop = this.data.crops[i];

    if (crop) {
      // Only bare hands do anything to a crop: harvest it when ripe.
      const def = CROPS[crop.type as CropId];
      if (item === null && def && Date.now() - crop.at >= def.growMs) {
        this.give(c, def.yields);
        this.setCrop(i, null);
        this.sendInv(c);
      }
      return;
    }

    const standsOn = () => [...this.conns.values()].some((o) => Math.floor(o.x) === x && Math.floor(o.y) === y);
    const placeable = tile === TILE.GRASS || tile === TILE.SAND;

    if (item === null) {
      const gathered = GATHER[tile];
      if (gathered) { this.give(c, gathered); this.setTile(i, TILE.GRASS); this.sendInv(c); }
      else if (tile === TILE.FENCE) { this.give(c, { fence: 1 }); this.setTile(i, TILE.GRASS); this.sendInv(c); }
      else if (tile === TILE.FLOOR) { this.give(c, { floor: 1 }); this.setTile(i, TILE.GRASS); this.sendInv(c); }
    } else if (item === "hoe") {
      if (tile === TILE.GRASS) this.setTile(i, TILE.SOIL);
    } else if (item === "seeds") {
      if (tile === TILE.SOIL) {
        this.take(c, { seeds: 1 });
        this.setCrop(i, { type: "wheat", at: Date.now() });
        this.sendInv(c);
      }
    } else if (item === "fence") {
      if (placeable && !standsOn()) { this.take(c, { fence: 1 }); this.setTile(i, TILE.FENCE); this.sendInv(c); }
    } else if (item === "floor") {
      if (placeable) { this.take(c, { floor: 1 }); this.setTile(i, TILE.FLOOR); this.sendInv(c); }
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
