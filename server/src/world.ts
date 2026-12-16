import type { WebSocket } from "ws";
import {
  AREA_ACTIONS, CRAFTS, DRIVE_UNDER, CROPS, INTEREST_RADIUS, ITEMS, TRACTOR_SPEED, MAX_PLAYERS_PER_WORLD, MAX_STACK, PLAYER_SPEED, START_ITEMS,
  TICK_RATE, TILE, WORLD_H, WORLD_W, actionsAt, canAfford, inReach, isBuilt, isItem, isSolid, planRoute,
  type FailReason,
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
  /** walking to a tapped spot: tile centres to pass; `act`: do queue[0] on arrival */
  route: { path: Tile[]; idx: number; act: boolean } | null;
  /** waiting actions, done one after another (the first one is being walked to) */
  queue: { x: number; y: number; action: string }[];
  /** chosen repeat-mode action (a tractor does it while driving), the last tile worked from, "out of x" told */
  implement: string | null;
  workedFrom: number;
  toldCantAfford: boolean;
}

const HALF = 0.3; // player collision half-size in tiles
const SPAWN = { x: WORLD_W / 2 + 0.5, y: WORLD_H / 2 + 0.5 }; // middle of a tile, so a new player blocks only one

/** A running world: authoritative simulation for up to MAX_PLAYERS_PER_WORLD players. */
export class World {
  readonly conns = new Map<string, Conn>();
  dirty = false;
  private tick = 0;
  private timer: NodeJS.Timeout | null = null;

  constructor(public data: SavedWorld, private onEmpty: (w: World) => void) {}

  get online() { return this.conns.size; }
  get isFull() { return this.conns.size >= MAX_PLAYERS_PER_WORLD; }

  /** Can this player walk on tile i? Their own gates let them through. */
  private passable(userId: string, i: number) {
    const tile = this.data.tiles[i];
    return !isSolid(tile) || (tile === TILE.GATE && this.data.builtBy[i] === userId);
  }

  private blocked(userId: string, x: number, y: number): boolean {
    for (const [cx, cy] of [[x - HALF, y - HALF], [x + HALF, y - HALF], [x - HALF, y + HALF], [x + HALF, y + HALF]]) {
      const tx = Math.floor(cx), ty = Math.floor(cy);
      if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return true;
      if (!this.passable(userId, ty * WORLD_W + tx)) return true;
    }
    return false;
  }

  join(user: User, ws: WebSocket): boolean {
    const existing = this.conns.get(user.id);
    if (existing) existing.ws.close(4000, "Logged in elsewhere"); // one connection per user
    else if (this.isFull) return false;
    this.growTrees(); // before adding the newcomer, so they get the result in the welcome message

    const saved = this.data.positions[user.id];
    const p = saved && !this.blocked(user.id, saved.x, saved.y) ? saved : SPAWN;
    this.conns.set(user.id, { user, ws, x: p.x, y: p.y, dx: 0, dy: 0, route: null, queue: [], implement: null, workedFrom: -1, toldCantAfford: false });
    if (!this.data.members.includes(user.id)) { this.data.members.push(user.id); this.dirty = true; }

    const crops: CropState[] = Object.entries(this.data.crops).map(([i, c]) => ({ i: Number(i), ...(c as Crop) }));
    this.send(ws, {
      t: "welcome", you: user.id, now: Date.now(), inv: this.inventory(user.id), stats: this.stats(user.id), crops,
      builtBy: this.data.builtBy,
      world: { name: this.data.name, code: this.data.code, w: WORLD_W, h: WORLD_H, tiles: this.data.tiles },
    });
    if (!this.timer) this.timer = setInterval(() => this.step(1 / TICK_RATE), 1000 / TICK_RATE);
    return true;
  }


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
      if ((c.dx || c.dy) && (c.route || c.queue.length)) { // steering by hand wins
        c.queue = [];
        this.sendQueue(c);
        if (c.route) this.endRoute(c, "cancelled");
      }
    } else if (msg.t === "goto") {
      this.goto(c, msg);
    } else if (msg.t === "implement") {
      c.implement = typeof msg.action === "string" && msg.action.length < 40 ? msg.action : null;
      c.workedFrom = -1; // start working right where the tractor stands
      c.toldCantAfford = false;
    } else if (msg.t === "craft") {
      this.craft(c, msg.item);
    } else if (msg.t === "sell" || msg.t === "buy") {
      this.trade(c, msg.t, msg.item, msg.n);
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
  private add(c: Conn, key: string, n = 1) {
    const st = this.stats(c.user.id);
    st[key] = (st[key] ?? 0) + n;
  }
  private sendInv(c: Conn) {
    this.dirty = true;
    this.send(c.ws, { t: "inv", items: { ...this.inventory(c.user.id) }, stats: { ...this.stats(c.user.id) } });
  }

  /** Market: sell items for coins, or buy seeds with coins. */
  private trade(c: Conn, kind: "sell" | "buy", item: unknown, n: unknown) {
    if (!isItem(item)) return;
    const count = Math.floor(Number(n));
    if (!(count >= 1 && count <= MAX_STACK)) return;
    const price = kind === "sell" ? ITEMS[item].sell : ITEMS[item].buy;
    if (!price) return;
    if (kind === "buy" && ITEMS[item].kind === "tool" && (count > 1 || this.count(c, item) > 0)) return; // one is enough
    if (kind === "sell") {
      if (this.count(c, item) < count) return this.fail(c, "cantAfford");
      this.take(c, { [item]: count });
      this.give(c, { coins: price * count });
      this.add(c, "sell", count);
    } else {
      if (this.count(c, "coins") < price * count) return this.fail(c, "cantAfford");
      this.take(c, { coins: price * count });
      this.give(c, { [item]: count });
      this.add(c, `buy:${item}`, count);
      if (item === "tractor") this.add(c, "tractor");
    }
    this.sendInv(c);
  }

  /** Workshop: makes a tool from materials. */
  private craft(c: Conn, item: unknown) {
    if (!isItem(item)) return;
    const cost = CRAFTS[item];
    if (!cost || this.count(c, item) > 0) return;
    if (!canAfford(this.inventory(c.user.id), cost)) return this.fail(c, "cantAfford");
    this.take(c, cost);
    this.give(c, { [item]: 1 });
    this.add(c, `craft:${item}`);
    if (item === "tractor") this.add(c, "tractor");
    this.sendInv(c);
  }

  private hasTractor(c: Conn) { return this.count(c, "tractor") > 0; }

  private fail(c: Conn, reason: FailReason) {
    this.send(c.ws, { t: "fail", reason });
  }

  // ---- using an item (or bare hands) on a tile ----
  private setTile(i: number, tile: number, by: string | null = null) {
    this.data.tiles[i] = tile;
    if (by) this.data.builtBy[i] = by; else delete this.data.builtBy[i];
    this.dirty = true;
    this.broadcast({ t: "tile", x: i % WORLD_W, y: Math.floor(i / WORLD_W), tile, by });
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

  private wouldWallIn(c: Conn, x: number, y: number, actionId: string) {
    const i = y * WORLD_W + x;
    const opt = actionsAt(this.data.tiles[i], this.data.crops[i] as Crop | undefined, Date.now()).find((o) => o.id === actionId);
    return opt?.tile !== undefined && isSolid(opt.tile) && Math.abs(c.x - (x + 0.5)) < 0.5 + HALF && Math.abs(c.y - (y + 0.5)) < 0.5 + HALF;
  }

  /**
   * Does one action (from actionsAt) on a tile in reach: pays the cost, gives the yield, changes the tile/crop.
   * Returns why it could not be done (null = done, "gone" = no longer possible there).
   */
  private act(c: Conn, x: number, y: number, actionId: string, area = true): FailReason | "gone" | null {
    if (!inReach(c.x, c.y, x, y)) return "gone"; // server enforces reach
    const i = y * WORLD_W + x;
    const opt = actionsAt(this.data.tiles[i], this.data.crops[i] as Crop | undefined, Date.now()).find((o) => o.id === actionId);
    if (!opt) return "gone"; // someone else was quicker, or it changed meanwhile
    const owner = this.data.builtBy[i];
    if (owner && owner !== c.user.id) return "notYours"; // only the builder may change what they built
    if (!canAfford(this.inventory(c.user.id), opt.cost)) return "cantAfford";
    if (opt.tile !== undefined && isSolid(opt.tile) && this.someoneOn(x, y)) return "inTheWay";

    this.take(c, opt.cost);
    this.give(c, opt.gives);
    this.add(c, opt.id);
    if (opt.tile !== undefined) this.setTile(i, opt.tile, isBuilt(opt.tile) ? c.user.id : null);
    if (opt.crop !== undefined) this.setCrop(i, opt.crop ? { type: opt.crop, at: Date.now() } : null);
    // Tractor: sowing and harvesting is done on every matching tile around the figure at once.
    if (area && AREA_ACTIONS.has(actionId) && this.hasTractor(c)) {
      const px = Math.floor(c.x), py = Math.floor(c.y);
      for (let ny = py - 1; ny <= py + 1; ny++) for (let nx = px - 1; nx <= px + 1; nx++) {
        if ((nx !== x || ny !== y) && nx >= 0 && ny >= 0 && nx < WORLD_W && ny < WORLD_H) this.act(c, nx, ny, actionId, false);
      }
    }
    if (area) this.sendInv(c); // one update for the whole area
    return null;
  }

  private sendQueue(c: Conn) {
    this.send(c.ws, { t: "queue", tiles: c.queue.map((q) => q.y * WORLD_W + q.x) });
  }

  // ---- walking to a tapped spot (done here, so network delay can't make the figure overshoot) ----
  private goto(c: Conn, msg: Extract<ClientMsg, { t: "goto" }>) {
    const x = Math.floor(msg.x), y = Math.floor(msg.y);
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
    const action = typeof msg.action === "string" && msg.action.length < 40 ? msg.action : null;

    if (!action) { // plain walking: forget waiting actions
      c.queue = [];
      this.sendQueue(c);
      const path = planRoute(this.data.tiles, { x: Math.floor(c.x), y: Math.floor(c.y) }, x, y, false, (i) => this.passable(c.user.id, i));
      if (!path) return this.endRoute(c, "noPath");
      c.route = { path: [{ x: Math.floor(c.x), y: Math.floor(c.y) }, ...path], idx: 0, act: false };
      c.dx = c.dy = 0;
      return;
    }
    // An action joins the waiting list; the same tile again takes it off.
    const k = c.queue.findIndex((q) => q.x === x && q.y === y);
    if (k >= 0) {
      c.queue.splice(k, 1);
      if (k === 0 && c.route?.act) { c.route = null; this.send(c.ws, { t: "routeEnd", reason: "cancelled" }); this.next(c); }
      return this.sendQueue(c);
    }
    if (c.queue.length >= 64) return;
    c.queue.push({ x, y, action });
    if (c.route && !c.route.act) c.route = null; // was just walking somewhere: do this instead
    if (!c.route) this.next(c);
    this.sendQueue(c);
  }

  /** Works through the waiting actions: does those in reach at once, walks to the next one otherwise. */
  private next(c: Conn) {
    while (c.queue.length && !c.route) {
      const q = c.queue[0];
      if (inReach(c.x, c.y, q.x, q.y) && !this.wouldWallIn(c, q.x, q.y, q.action)) {
        c.queue.shift();
        this.reportAct(c, this.act(c, q.x, q.y, q.action));
        continue;
      }
      const start = { x: Math.floor(c.x), y: Math.floor(c.y) };
      const path = planRoute(this.data.tiles, start, q.x, q.y, true, (i) => this.passable(c.user.id, i));
      if (!path) { c.queue.shift(); this.send(c.ws, { t: "routeEnd", reason: "noPath" }); continue; }
      // first go to the centre of the current tile, then from centre to centre
      c.route = { path: [start, ...path], idx: 0, act: true };
      c.dx = c.dy = 0;
    }
    this.sendQueue(c);
  }

  private reportAct(c: Conn, r: FailReason | "gone" | null) {
    if (!r || r === "gone") return; // "gone": the tile changed meanwhile, nothing to tell
    this.fail(c, r);
    if (r === "cantAfford") c.queue = []; // the rest would fail the same way
  }

  private endRoute(c: Conn, reason: "arrived" | "blocked" | "noPath" | "cancelled") {
    const acting = c.route?.act;
    c.route = null;
    if (acting && reason !== "cancelled") {
      const q = c.queue.shift(); // done, or not reachable: either way off the list
      if (q && reason === "arrived") this.reportAct(c, this.act(c, q.x, q.y, q.action));
    }
    this.send(c.ws, { t: "routeEnd", reason });
    if (reason !== "cancelled") this.next(c);
  }

  /** Moves along the route at walking speed; exact, so it never overshoots a corner. */
  private walkRoute(c: Conn, dt: number) {
    const r = c.route!;
    let budget = this.speed(c) * dt;
    while (budget > 0) {
      const wp = r.path[r.idx];
      if (!wp) return this.endRoute(c, "arrived");
      const tx = wp.x + 0.5, ty = wp.y + 0.5;
      const d = Math.hypot(tx - c.x, ty - c.y);
      const step = Math.min(d, budget);
      const nx = d > 0 ? c.x + ((tx - c.x) / d) * step : tx, ny = d > 0 ? c.y + ((ty - c.y) / d) * step : ty;
      if (this.blocked(c.user.id, nx, ny)) return this.endRoute(c, "blocked"); // e.g. a fence was put up on the way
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

  /** Tractor: work the tiles it drives over (each time it reaches a new tile). */
  private drive(c: Conn) {
    const px = Math.floor(c.x), py = Math.floor(c.y), here = py * WORLD_W + px;
    if (here === c.workedFrom || !this.hasTractor(c)) return;
    c.workedFrom = here;
    let done = false, broke = false;
    const tryAct = (x: number, y: number, id: string) => {
      if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
      const r = this.act(c, x, y, id, false);
      if (r === null) done = true; else if (r === "cantAfford") broke = true;
    };
    const imp = c.implement;
    for (let y = py - 1; y <= py + 1; y++) for (let x = px - 1; x <= px + 1; x++) {
      tryAct(x, y, "harvest");
      if (imp && imp !== "harvest" && AREA_ACTIONS.has(imp)) tryAct(x, y, imp);
    }
    if (imp && DRIVE_UNDER.has(imp)) tryAct(px, py, imp);
    if (done) this.sendInv(c);
    if (broke && !done && !c.toldCantAfford) { c.toldCantAfford = true; this.send(c.ws, { t: "fail", reason: "cantAfford" }); }
    if (done) c.toldCantAfford = false;
  }

  private speed(c: Conn) { return this.hasTractor(c) ? TRACTOR_SPEED : PLAYER_SPEED; }

  private step(dt: number) {
    this.tick++;
    if (this.tick % TICK_RATE === 0) this.growTrees();
    for (const c of this.conns.values()) {
      if (c.route) this.walkRoute(c, dt);
      else {
        const nx = c.x + c.dx * this.speed(c) * dt, ny = c.y + c.dy * this.speed(c) * dt;
        if (!this.blocked(c.user.id, nx, c.y)) c.x = nx; // axis-separated so players slide along walls
        if (!this.blocked(c.user.id, c.x, ny)) c.y = ny;
      }
      this.drive(c);
    }
    // Area of interest: each client only gets players near them.
    const all: PlayerState[] = [...this.conns.values()].map((c) => ({
      id: c.user.id, name: c.user.name, x: round(c.x), y: round(c.y), ...(this.hasTractor(c) ? { tractor: true } : {}),
    }));
    for (const c of this.conns.values()) {
      const near = all.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) <= INTEREST_RADIUS);
      this.send(c.ws, { t: "state", tick: this.tick, players: near });
    }
  }

  /** Sends one player out (e.g. their account was deleted). */
  kick(userId: string, message: string) {
    const c = this.conns.get(userId);
    if (!c) return;
    this.send(c.ws, { t: "error", message });
    c.ws.close();
    this.leave(c.user, c.ws);
  }

  /** Sends everybody out (e.g. the world is being deleted). */
  kickAll(message: string) {
    for (const c of [...this.conns.values()]) {
      this.send(c.ws, { t: "error", message });
      c.ws.close();
      this.leave(c.user, c.ws);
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
