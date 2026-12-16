import type { WebSocket } from "ws";
import {
  AREA_ACTIONS, CRAFTS, DRIVE_UNDER, CROPS, INTEREST_RADIUS, ITEMS, TRACTOR_SPEED, MAX_PLAYERS_PER_WORLD, MAX_STACK, PLAYER_SPEED, START_ITEMS,
  TICK_RATE, TILE, WORLD_H, WORLD_W, actionsAt, canAfford, inReach, isBuilt, isItem, isSolid, planRoute, findPath,
  HEAL_EVERY_MS, HOME, PLANE_SPEED, PLANE_HP, ROCKET_RANGE, ROCKET_HIT, FLAK_RANGE, FLAK_EVERY_MS, FLAK_HIT, capacityOf, RAM_EVERY_MS, RAM_HP, STORE_SIZE, fits, loadOf, takesRoom,
  type FailReason, type Notice, type ActionOption,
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
  route: { path: Tile[]; idx: number; act: boolean; land?: boolean } | null;
  /** waiting actions, done one after another (the first one is being walked to) */
  queue: { x: number; y: number; action: string }[];
  /** chosen repeat-mode action (a tractor does it while driving), the last tile worked from, "out of x" told */
  implement: string | null;
  workedFrom: number;
  /** a "can't do" already told while driving (not again until something works) */
  toldFail: boolean;
  flying: boolean;
  /** last time this tractor rammed something */
  ramAt: number;
}

const HALF = 0.3; // player collision half-size in tiles
const SPAWN = { x: HOME.x + 0.5, y: HOME.y + 0.5 }; // middle of a tile, so a new player blocks only one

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
  private passable(userId: string, i: number, flying = false) {
    if (flying) return true; // over everything
    const tile = this.data.tiles[i];
    return !isSolid(tile) || (tile === TILE.GATE && this.data.builtBy[i] === userId);
  }

  private blocked(userId: string, x: number, y: number, flying = false): boolean {
    for (const [cx, cy] of [[x - HALF, y - HALF], [x + HALF, y - HALF], [x - HALF, y + HALF], [x + HALF, y + HALF]]) {
      const tx = Math.floor(cx), ty = Math.floor(cy);
      if (tx < 0 || ty < 0 || tx >= WORLD_W || ty >= WORLD_H) return true;
      if (!this.passable(userId, ty * WORLD_W + tx, flying)) return true;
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
    this.conns.set(user.id, { user, ws, x: p.x, y: p.y, dx: 0, dy: 0, route: null, queue: [], implement: null, workedFrom: -1, toldFail: false, flying: false, ramAt: 0,
    });
    if (!this.data.members.includes(user.id)) { this.data.members.push(user.id); this.dirty = true; }

    const crops: CropState[] = Object.entries(this.data.crops).map(([i, c]) => ({ i: Number(i), ...(c as Crop) }));
    this.send(ws, {
      t: "welcome", you: user.id, now: Date.now(), inv: this.inventory(user.id), stats: this.stats(user.id), crops,
      builtBy: this.data.builtBy, damage: this.data.damage, notices: this.data.notices[user.id] ?? [],
      world: { name: this.data.name, code: this.data.code, w: WORLD_W, h: WORLD_H, tiles: this.data.tiles },
    });
    delete this.data.notices[user.id]; // told now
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
      c.toldFail = false;
    } else if (msg.t === "store") {
      this.store(c, msg.i, msg.item, msg.n);
    } else if (msg.t === "fly") {
      this.fly(c, !!msg.on);
    } else if (msg.t === "drop") {
      this.drop(c, msg.item, msg.n);
    } else if (msg.t === "shoot") {
      this.shoot(c, msg.at);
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
    if (c.flying) return this.fail(c, "flying");
    if (!this.nearMarket(c)) return this.fail(c, "farFromMarket");
    if (kind === "sell" && ITEMS[item].kind === "tool" && !fits(this.withoutTool(c, item), {})) return this.fail(c, "full"); // the trailer is full
    if (kind === "buy" && !fits(this.inventory(c.user.id), { [item]: count })) return this.fail(c, "full");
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
      if (item === "tractor" || item === "plane") this.add(c, item);
    }
    this.sendInv(c);
  }

  /** The inventory as it would be without that tool (to check that what it carries still fits in the rest). */
  private withoutTool(c: Conn, tool: ItemId): Inventory {
    return { ...this.inventory(c.user.id), [tool]: 0 };
  }

  /** Trading and the workshop only work standing next to a market. */
  private nearMarket(c: Conn) {
    const px = Math.floor(c.x), py = Math.floor(c.y);
    for (let y = py - 1; y <= py + 1; y++) for (let x = px - 1; x <= px + 1; x++) {
      if (x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && this.data.tiles[y * WORLD_W + x] === TILE.MARKET) return true;
    }
    return false;
  }

  // ---- storehouses: n > 0 puts things in, n < 0 takes them out, n = 0 only shows what is inside ----
  private store(c: Conn, i: unknown, item: unknown, n: unknown) {
    const idx = Number(i);
    if (!Number.isInteger(idx) || idx < 0 || idx >= WORLD_W * WORLD_H || this.data.tiles[idx] !== TILE.STORE) return;
    if (this.data.builtBy[idx] !== c.user.id) return this.fail(c, "notYours");
    const box = (this.data.stores[idx] ??= {}) as Inventory;
    const count = Math.trunc(Number(n) || 0);
    if (count && isItem(item) && takesRoom(item) && Math.abs(count) <= MAX_STACK) {
      if (!inReach(c.x, c.y, idx % WORLD_W, Math.floor(idx / WORLD_W))) return this.send(c.ws, { t: "storage", i: idx, items: { ...box } });
      if (c.flying) return this.fail(c, "flying");
      if (count > 0) {
        if (this.count(c, item) < count) return this.fail(c, "cantAfford");
        if (loadOf(box) + count > STORE_SIZE) return this.fail(c, "storeFull");
        this.take(c, { [item]: count });
        box[item] = (box[item] ?? 0) + count;
        this.add(c, "store", count);
      } else {
        const m = Math.min(-count, box[item] ?? 0);
        if (!m) return;
        if (!fits(this.inventory(c.user.id), { [item]: m })) return this.fail(c, "full");
        box[item] = (box[item] ?? 0) - m;
        if (!box[item]) delete box[item];
        this.give(c, { [item]: m });
      }
      this.sendInv(c);
    }
    if (!Object.keys(box).length) delete this.data.stores[idx];
    this.dirty = true;
    this.send(c.ws, { t: "storage", i: idx, items: { ...box } });
  }

  /** Throws things away (only things that take room: not coins, not vehicles). */
  private drop(c: Conn, item: unknown, n: unknown) {
    if (!isItem(item) || !takesRoom(item)) return;
    const m = Math.min(Math.floor(Number(n)) || 0, this.count(c, item));
    if (m < 1) return;
    this.take(c, { [item]: m });
    this.sendInv(c);
  }

  // ---- flying ----
  private fly(c: Conn, on: boolean) {
    if (on === c.flying) return;
    if (on && !(this.count(c, "plane") > 0)) return;
    if (!on && this.blocked(c.user.id, c.x, c.y)) return this.fail(c, "cantLand"); // over water, a fence, a tree…
    c.flying = on;
    c.queue = [];
    this.sendQueue(c);
    if (c.route && !c.route.land) this.endRoute(c, "cancelled");
    if (on) this.add(c, "fly");
  }

  // ---- rockets and anti-aircraft guns against planes ----
  private shoot(c: Conn, at: unknown) {
    const target = typeof at === "string" ? this.conns.get(at) : undefined;
    if (!target || target === c || !target.flying || c.flying) return;
    if (this.count(c, "rocket") < 1) return this.fail(c, "noRocket");
    if (Math.hypot(target.x - c.x, target.y - c.y) > ROCKET_RANGE) return this.fail(c, "tooFar");
    this.take(c, { rocket: 1 });
    this.add(c, "shoot");
    this.sendInv(c);
    this.fire(c.x, c.y, target, ROCKET_HIT, c.user.name, c);
  }

  /** A rocket from (x, y) at a flying plane: hit or miss, and after PLANE_HP hits the plane crashes. */
  private fire(x: number, y: number, target: Conn, chance: number, who: string, shooter?: Conn) {
    const hit = Math.random() < chance;
    const tx = round(target.x), ty = round(target.y); // where the rocket meets the plane (before a crash moves the pilot)
    const dmg = (this.data.planeDamage ??= {});
    let down = false;
    if (hit) {
      dmg[target.user.id] = (dmg[target.user.id] ?? 0) + 1;
      down = dmg[target.user.id] >= PLANE_HP;
      if (down) this.crash(target);
      this.tell(target.user.id, { k: down ? "shotDown" : "hit", who, tile: TILE.FLAK, x: Math.floor(target.x), y: Math.floor(target.y), at: Date.now() });
      if (down && shooter) this.add(shooter, "shotDown");
      this.dirty = true;
    }
    this.broadcast({ t: "shot", x: round(x), y: round(y), tx, ty, at: target.user.id, hit, down });
  }

  /** A shot-down plane: it is gone, the pilot ends up on the nearest land, what doesn't fit any more is lost. */
  private crash(c: Conn) {
    delete this.data.planeDamage![c.user.id];
    c.flying = false;
    c.route = null;
    c.queue = [];
    this.take(c, { plane: 1 });
    const px = Math.floor(c.x), py = Math.floor(c.y);
    outer: for (let r = 0; r < 40; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!this.blocked(c.user.id, px + dx + 0.5, py + dy + 0.5)) { c.x = px + dx + 0.5; c.y = py + dy + 0.5; break outer; }
      }
    }
    const inv = this.inventory(c.user.id);
    // the cargo that only fitted in the plane falls out, the biggest piles first
    let over = loadOf(inv) - capacityOf(inv);
    for (const k of (Object.keys(inv) as ItemId[]).filter(takesRoom).sort((a, b) => (inv[b] ?? 0) - (inv[a] ?? 0))) {
      if (over <= 0) break;
      const m = Math.min(over, inv[k] ?? 0);
      inv[k] = (inv[k] ?? 0) - m;
      over -= m;
    }
    this.sendQueue(c);
    this.send(c.ws, { t: "routeEnd", reason: "cancelled" });
    this.sendInv(c);
  }

  /** Anti-aircraft guns shoot now and then at the nearest plane of somebody else. */
  private lastFlak = Date.now();
  private flak() {
    if (Date.now() - this.lastFlak < FLAK_EVERY_MS) return;
    this.lastFlak = Date.now();
    const planes = [...this.conns.values()].filter((o) => o.flying);
    if (!planes.length) return;
    this.data.tiles.forEach((t, i) => {
      if (t !== TILE.FLAK) return;
      const gx = (i % WORLD_W) + 0.5, gy = Math.floor(i / WORLD_W) + 0.5, owner = this.data.builtBy[i];
      const target = planes
        .filter((o) => o.flying && o.user.id !== owner && Math.hypot(o.x - gx, o.y - gy) <= FLAK_RANGE)
        .sort((a, b) => Math.hypot(a.x - gx, a.y - gy) - Math.hypot(b.x - gx, b.y - gy))[0];
      if (target) this.fire(gx, gy, target, FLAK_HIT, this.nameOf(owner));
    });
  }
  private nameOf(userId: string | undefined) {
    return (userId && this.conns.get(userId)?.user.name) || "🎯";
  }

  // ---- ramming: a tractor breaking someone else's wooden building ----
  private ram(c: Conn, i: number) {
    const owner = this.data.builtBy[i], hp = RAM_HP[this.data.tiles[i]];
    if (!hp || !owner || owner === c.user.id) return;
    const now = Date.now();
    if (now - c.ramAt < RAM_EVERY_MS) return;
    c.ramAt = now;
    const hits = (this.data.damage[i] ?? 0) + 1, tile = this.data.tiles[i];
    const x = i % WORLD_W, y = Math.floor(i / WORLD_W);
    this.add(c, "ram");
    if (hits >= hp) {
      this.setTile(i, TILE.GRASS, null);
      this.tell(owner, { k: "broken", who: c.user.name, tile, x, y, at: now });
      this.add(c, "break");
      this.sendInv(c);
    } else {
      this.data.damage[i] = hits;
      this.dirty = true;
      this.broadcast({ t: "damage", i, hits });
      if (hits === 1) this.tell(owner, { k: "rammed", who: c.user.name, tile, x, y, at: now });
    }
  }

  /** Tells a player something now, or when they come back. */
  private tell(userId: string, notice: Notice) {
    const o = this.conns.get(userId);
    if (o) return this.send(o.ws, { t: "notice", notice });
    const list = (this.data.notices[userId] ??= []);
    list.push(notice);
    if (list.length > 20) list.shift();
    this.dirty = true;
  }

  /** Damaged wooden buildings slowly get repaired. */
  private lastHeal = Date.now();
  private heal() {
    if (Date.now() - this.lastHeal < HEAL_EVERY_MS) return;
    this.lastHeal = Date.now();
    for (const [k, hits] of Object.entries(this.data.planeDamage ?? {})) { // planes get repaired too
      if (hits <= 1) delete this.data.planeDamage![k]; else this.data.planeDamage![k] = hits - 1;
    }
    for (const [k, hits] of Object.entries(this.data.damage)) {
      const i = Number(k);
      if (hits <= 1) delete this.data.damage[k]; else this.data.damage[k] = hits - 1;
      this.broadcast({ t: "damage", i, hits: Math.max(0, hits - 1) });
      this.dirty = true;
    }
  }

  /** Pushing a tractor against something: ram it (when it is someone else's wooden building). */
  private pushAgainst(c: Conn) {
    if (c.flying || !this.hasTractor(c) || (!c.dx && !c.dy)) return;
    const ahead = 0.3 + 0.15; // a little past the edge of the tractor
    const tx = Math.floor(c.x + Math.sign(c.dx) * ahead), ty = Math.floor(c.y + Math.sign(c.dy) * ahead);
    for (const [x, y] of [[tx, Math.floor(c.y)], [Math.floor(c.x), ty], [tx, ty]]) {
      if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
      const i = y * WORLD_W + x;
      if (RAM_HP[this.data.tiles[i]] && this.data.builtBy[i] && this.data.builtBy[i] !== c.user.id) return this.ram(c, i);
    }
  }

  /** Workshop: makes a tool from materials. */
  private craft(c: Conn, item: unknown) {
    if (!isItem(item)) return;
    const cost = CRAFTS[item];
    if (!cost || this.count(c, item) > 0) return;
    if (!this.nearMarket(c)) return this.fail(c, "farFromMarket"); // the workshop is at the market
    if (!canAfford(this.inventory(c.user.id), cost)) return this.fail(c, "cantAfford");
    this.take(c, cost);
    this.give(c, { [item]: 1 });
    this.add(c, `craft:${item}`);
    if (item === "tractor" || item === "plane") this.add(c, item);
    this.sendInv(c);
  }

  private hasTractor(c: Conn) { return this.count(c, "tractor") > 0; }

  private fail(c: Conn, reason: FailReason) {
    this.send(c.ws, { t: "fail", reason });
  }

  // ---- using an item (or bare hands) on a tile ----
  private setTile(i: number, tile: number, by: string | null = null) {
    this.data.tiles[i] = tile;
    if (this.data.damage[i]) { delete this.data.damage[i]; this.broadcast({ t: "damage", i, hits: 0 }); }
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
    const opt = this.options(i).find((o) => o.id === actionId);
    return opt?.tile !== undefined && isSolid(opt.tile) && Math.abs(c.x - (x + 0.5)) < 0.5 + HALF && Math.abs(c.y - (y + 0.5)) < 0.5 + HALF;
  }

  /** Everything possible on tile i right now (the shared rules, with what only the server knows). */
  private options(i: number): ActionOption[] {
    const x = i % WORLD_W, y = Math.floor(i / WORLD_W);
    const near = (dx: number, dy: number) => {
      const nx = x + dx, ny = y + dy;
      return nx < 0 || ny < 0 || nx >= WORLD_W || ny >= WORLD_H ? TILE.WATER : this.data.tiles[ny * WORLD_W + nx];
    };
    const empty = !this.data.stores[i] || !Object.keys(this.data.stores[i]).length;
    return actionsAt(this.data.tiles[i], this.data.crops[i] as Crop | undefined, Date.now(), near, { empty });
  }

  /**
   * Does one action (from actionsAt) on a tile in reach: pays the cost, gives the yield, changes the tile/crop.
   * Returns why it could not be done (null = done, "gone" = no longer possible there).
   */
  private act(c: Conn, x: number, y: number, actionId: string, area = true): FailReason | "gone" | null {
    if (c.flying) return "flying";
    if (!inReach(c.x, c.y, x, y)) return "gone"; // server enforces reach
    const i = y * WORLD_W + x;
    if (actionId === "ram") {
      if (!this.hasTractor(c)) return "gone";
      c.ramAt = 0; // a tap rams once straight away
      this.ram(c, i);
      return null;
    }
    const opt = this.options(i).find((o) => o.id === actionId);
    if (!opt) return "gone"; // someone else was quicker, or it changed meanwhile
    const owner = this.data.builtBy[i];
    if (owner && owner !== c.user.id) return "notYours"; // only the builder may change what they built
    if (!canAfford(this.inventory(c.user.id), opt.cost)) return "cantAfford";
    if (!fits(this.inventory(c.user.id), opt.gives, opt.cost)) return "full";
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
    let action = typeof msg.action === "string" && msg.action.length < 40 ? msg.action : null;
    if (c.flying && action) { this.fail(c, "flying"); action = null; } // in the air: just fly there

    if (!action && c.flying) { // flying there: land by itself where one can stand (next to a building, e.g. to unload)
      c.queue = [];
      this.sendQueue(c);
      const canStand = (i: number) => this.passable(c.user.id, i);
      // where to land: right there, or else the nearest free spot around it (next to a storehouse, beside rocks);
      // over open water it just flies there and stays up
      let spot: { x: number; y: number } | null = null;
      const ti = y * WORLD_W + x;
      if (canStand(ti) || this.data.tiles[ti] === TILE.WATER) spot = { x, y };
      for (let r = 1; !spot && r <= 6; r++) {
        let best = Infinity;
        for (let gy = y - r; gy <= y + r; gy++) for (let gx = x - r; gx <= x + r; gx++) {
          if (Math.max(Math.abs(gx - x), Math.abs(gy - y)) !== r || gx < 0 || gy < 0 || gx >= WORLD_W || gy >= WORLD_H) continue;
          const d = Math.hypot(gx - x, gy - y) + Math.hypot(gx - c.x, gy - c.y) * 0.01; // the nearest, on my side
          if (canStand(gy * WORLD_W + gx) && d < best) { best = d; spot = { x: gx, y: gy }; }
        }
      }
      const to = spot ?? { x, y };
      const path = findPath(this.data.tiles, { x: Math.floor(c.x), y: Math.floor(c.y) }, (gx, gy) => gx === to.x && gy === to.y, () => true);
      if (!path) return this.endRoute(c, "noPath");
      const land = !!spot && this.data.tiles[to.y * WORLD_W + to.x] !== TILE.WATER;
      c.route = { path: [{ x: Math.floor(c.x), y: Math.floor(c.y) }, ...path], idx: 0, act: false, land };
      c.dx = c.dy = 0;
      return;
    }
    if (!action) { // plain walking: forget waiting actions
      c.queue = [];
      this.sendQueue(c);
      const path = planRoute(this.data.tiles, { x: Math.floor(c.x), y: Math.floor(c.y) }, x, y, false, (i) => this.passable(c.user.id, i, c.flying));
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
      const path = planRoute(this.data.tiles, start, q.x, q.y, true, (i) => this.passable(c.user.id, i, c.flying));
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
    if (r === "cantAfford" || r === "full" || r === "flying") c.queue = []; // the rest would fail the same way
  }

  private endRoute(c: Conn, reason: "arrived" | "blocked" | "noPath" | "cancelled") {
    const acting = c.route?.act;
    if (reason === "arrived" && c.route?.land && c.flying) this.fly(c, false); // flew to the spot: land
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
      if (this.blocked(c.user.id, nx, ny, c.flying)) return this.endRoute(c, "blocked"); // e.g. a fence was put up on the way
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
    if (here === c.workedFrom || !this.hasTractor(c) || c.flying) return;
    c.workedFrom = here;
    let done = false, why: FailReason | null = null;
    const tryAct = (x: number, y: number, id: string) => {
      if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
      const r = this.act(c, x, y, id, false);
      if (r === null) done = true; else if (r === "cantAfford" || r === "full") why = r;
    };
    const imp = c.implement;
    for (let y = py - 1; y <= py + 1; y++) for (let x = px - 1; x <= px + 1; x++) {
      tryAct(x, y, "harvest");
      if (imp && imp !== "harvest" && AREA_ACTIONS.has(imp)) tryAct(x, y, imp);
    }
    if (imp && DRIVE_UNDER.has(imp)) tryAct(px, py, imp);
    if (done) this.sendInv(c);
    if (why && !c.toldFail) { c.toldFail = true; this.fail(c, why); }
    if (done && !why) c.toldFail = false;
  }

  private speed(c: Conn) { return c.flying ? PLANE_SPEED : this.hasTractor(c) ? TRACTOR_SPEED : PLAYER_SPEED; }

  private step(dt: number) {
    this.tick++;
    if (this.tick % TICK_RATE === 0) { this.growTrees(); this.heal(); }
    if (this.tick % 5 === 0) this.flak();
    for (const c of this.conns.values()) {
      if (c.route) this.walkRoute(c, dt);
      else {
        const nx = c.x + c.dx * this.speed(c) * dt, ny = c.y + c.dy * this.speed(c) * dt;
        const bx = this.blocked(c.user.id, nx, c.y, c.flying);
        if (!bx) c.x = nx; // axis-separated so players slide along walls
        const by = this.blocked(c.user.id, c.x, ny, c.flying);
        if (!by) c.y = ny;
        if (bx || by) this.pushAgainst(c);
        // Tractor driving straight along a row: keep it in the middle of the row (straight fields).
        if (this.hasTractor(c) && !c.flying) {
          const pull = 2.5 * dt;
          const toward = (v: number) => { const m = Math.floor(v) + 0.5; return Math.abs(m - v) <= pull ? m : v + Math.sign(m - v) * pull; };
          if (c.dx && !c.dy) { const ny2 = toward(c.y); if (!this.blocked(c.user.id, c.x, ny2)) c.y = ny2; }
          if (c.dy && !c.dx) { const nx2 = toward(c.x); if (!this.blocked(c.user.id, nx2, c.y)) c.x = nx2; }
        }
      }
      this.drive(c);
    }
    // Area of interest: each client only gets players near them.
    const all: PlayerState[] = [...this.conns.values()].map((c) => ({
      id: c.user.id, name: c.user.name, x: round(c.x), y: round(c.y), ...(this.hasTractor(c) ? { tractor: true } : {}), ...(c.flying ? { flying: true } : {}),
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
