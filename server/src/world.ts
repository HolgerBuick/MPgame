import type { WebSocket } from "ws";
import {
  CROPS, INTEREST_RADIUS, MAX_PLAYERS_PER_WORLD, MAX_STACK, PLAYER_SPEED, RECIPES, REACH, START_ITEMS,
  TICK_RATE, TILE, USABLE, WORLD_H, WORLD_W, actionFor, isItem, isSolid, planRoute,
  type ClientMsg, type Crop, type CropState, type Inventory, type ItemId, type PlayerState, type ServerMsg, type Stats, type Tile,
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
  /** walking to a tapped spot: tile centres to pass, and what to do on arrival */
  route: { path: Tile[]; idx: number; then: { x: number; y: number; item: ItemId | null } | null } | null;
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
    this.growTrees(); // before adding the newcomer, so they get the result in the welcome message

    const saved = this.data.positions[user.id];
    const p = saved && !this.blockedAt(saved) ? saved : SPAWN;
    this.conns.set(user.id, { user, ws, x: p.x, y: p.y, dx: 0, dy: 0, route: null });
    if (!this.data.members.includes(user.id)) { this.data.members.push(user.id); this.dirty = true; }

    const crops: CropState[] = Object.entries(this.data.crops).map(([i, c]) => ({ i: Number(i), ...(c as Crop) }));
    this.send(ws, {
      t: "welcome", you: user.id, now: Date.now(), inv: this.inventory(user.id), stats: this.stats(user.id), crops,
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
      if ((c.dx || c.dy) && c.route) this.endRoute(c, "cancelled"); // steering by hand wins
    } else if (msg.t === "use") {
      this.use(c, msg);
    } else if (msg.t === "craft") {
      this.craft(c, String(msg.id));
    } else if (msg.t === "goto") {
      this.goto(c, msg);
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
  private stats(userId: string): Stats {
    return (this.data.stats[userId] ??= {});
  }
  private count1(c: Conn, key: string) {
    const st = this.stats(c.user.id);
    st[key] = (st[key] ?? 0) + 1;
  }
  private sendInv(c: Conn) {
    this.dirty = true;
    this.send(c.ws, { t: "inv", items: { ...this.inventory(c.user.id) }, stats: { ...this.stats(c.user.id) } });
  }

  private craft(c: Conn, id: string) {
    const r = RECIPES.find((x) => x.id === id);
    if (!r) return;
    for (const [k, n] of Object.entries(r.needs) as [ItemId, number][]) if (this.count(c, k) < n) return;
    this.take(c, r.needs);
    this.give(c, r.out);
    this.count1(c, `craft:${r.id}`);
    this.sendInv(c);
  }

  // ---- using an item (or bare hands) on a tile ----
  private setTile(i: number, tile: number) {
    this.data.tiles[i] = tile;
    this.dirty = true;
    this.broadcast({ t: "tile", x: i % WORLD_W, y: Math.floor(i / WORLD_W), tile });
  }
  private setCrop(i: number, crop: Crop | null) {
    if (crop) this.data.crops[i] = crop; else delete this.data.crops[i];
    this.dirty = true;
    this.broadcast({ t: "crop", i, crop });
  }
  private someoneOn(x: number, y: number) {
    for (const o of this.conns.values()) if (Math.abs(o.x - (x + 0.5)) < 0.5 + HALF && Math.abs(o.y - (y + 0.5)) < 0.5 + HALF) return true;
    return false;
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
    const a = actionFor(item, tile, this.data.crops[i] as Crop | undefined, Date.now());
    if (!a) return;

    switch (a.kind) {
      case "gather":
        this.give(c, a.gives);
        this.count1(c, tile === TILE.TREE ? "chop" : tile === TILE.STONE ? "mine" : "pickup");
        this.setTile(i, TILE.GRASS);
        break;
      case "harvest":
        this.give(c, a.gives);
        this.count1(c, "harvest");
        this.setCrop(i, null);
        break;
      case "till":
        this.count1(c, "till");
        this.setTile(i, TILE.SOIL);
        break;
      case "plant":
        this.take(c, { [item!]: 1 });
        this.count1(c, `plant:${a.crop}`);
        this.setCrop(i, { type: a.crop, at: Date.now() });
        break;
      case "place":
        if (isSolid(a.tile) && this.someoneOn(x, y)) return; // don't wall anybody in
        this.take(c, { [item!]: 1 });
        this.count1(c, `place:${item}`);
        this.setTile(i, a.tile);
        break;
    }
    this.sendInv(c);
  }

  // ---- walking to a tapped spot (done here, so network delay can't make the figure overshoot) ----
  private goto(c: Conn, msg: Extract<ClientMsg, { t: "goto" }>) {
    const x = Math.floor(msg.x), y = Math.floor(msg.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
    const item = msg.item ?? null;
    if (item !== null && !isItem(item)) return;
    const start = { x: Math.floor(c.x), y: Math.floor(c.y) };
    const path = planRoute(this.data.tiles, start, x, y, !!msg.act);
    if (!path) return this.endRoute(c, "noPath");
    // first go to the centre of the current tile, then from centre to centre
    c.route = { path: [start, ...path], idx: 0, then: msg.act ? { x, y, item } : null };
    c.dx = c.dy = 0;
  }

  private endRoute(c: Conn, reason: "arrived" | "blocked" | "noPath" | "cancelled") {
    const then = reason === "arrived" ? c.route?.then : null;
    c.route = null;
    if (then) this.use(c, { t: "use", ...then });
    this.send(c.ws, { t: "routeEnd", reason });
  }

  /** Moves along the route at walking speed; exact, so it never overshoots a corner. */
  private walkRoute(c: Conn, dt: number) {
    const r = c.route!;
    let budget = PLAYER_SPEED * dt;
    while (budget > 0) {
      const wp = r.path[r.idx];
      if (!wp) return this.endRoute(c, "arrived");
      const tx = wp.x + 0.5, ty = wp.y + 0.5;
      const d = Math.hypot(tx - c.x, ty - c.y);
      const step = Math.min(d, budget);
      const nx = d > 0 ? c.x + ((tx - c.x) / d) * step : tx, ny = d > 0 ? c.y + ((ty - c.y) / d) * step : ty;
      if (this.blocked(nx, ny)) return this.endRoute(c, "blocked"); // e.g. a fence was put up on the way
      c.x = nx;
      c.y = ny;
      budget -= step;
      if (step === d) r.idx++;
    }
    if (!r.path[r.idx]) this.endRoute(c, "arrived");
  }

  /** Crops that turn into a tile when grown (saplings -> trees). Skips tiles someone stands on. */
  private growTrees() {
    const now = Date.now();
    for (const [key, c] of Object.entries(this.data.crops)) {
      const def = CROPS[c.type as Crop["type"]];
      if (def?.becomes === undefined || now - c.at < def.growMs) continue;
      const i = Number(key);
      if (this.someoneOn(i % WORLD_W, Math.floor(i / WORLD_W))) continue;
      this.setCrop(i, null);
      this.setTile(i, def.becomes);
    }
  }

  private step(dt: number) {
    this.tick++;
    if (this.tick % TICK_RATE === 0) this.growTrees();
    for (const c of this.conns.values()) {
      if (c.route) { this.walkRoute(c, dt); continue; }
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
