import type { WebSocket } from "ws";
import {
  AREA_ACTIONS, CROPS, INTEREST_RADIUS, MAX_PLAYERS_PER_WORLD, stackLimit, START_ITEMS, HALF, blockedAt, clearLine,
  TICK_RATE, TILE, WORLD_H, WORLD_W, actionsAt, canAfford, inReach, isBuilt, isSolid, planRoute, smoothPath, steer,
  routeSpeed, speedOf, type Point, type Ride, roomOf, type RoomParts, STORE_SIZE, fits, loadOf, type FailReason, type Notice, type ActionOption, EMOTES, levelOf,
  levelReward, type ClientMsg, type Crop, type CropState, type Inventory, type ItemId, type PlayerState,
  type ServerMsg, type Stats, type Tile, plantedAt, eventAt, ITEMS, PRIZE_CHANCE, PRIZE_EXTRA, isLook, toolBonus, hasTool, HOME,
  isRaining, thirsty, watered, flowersNear, hiveStart, countWeek,
} from "@mpgame/shared";
import type { SavedWorld } from "./store.js";
import type { User } from "./auth.js";
import { round, SPAWN } from "./util.js";
import { claimDaily, claimGoal, grant, lucky, offerDaily, payBadges } from "./features/rewards.js";
import { craft, deliver, fish, orders, reel, stepFishing, trade } from "./features/market.js";
import { animalCmd, animals, buyAnimal, cook, stepAnimals } from "./features/farm.js";
import { dig, pickUp, washUp } from "./features/beach.js";
import { drop, noteRemoved, undrop, unremove, type Removed } from "./features/storage.js";
import { board, checkVehicles, drive, fly, getOut, heal, leaveTractor, pushAgainst, ram, stepLanding, unhitch, vehicleList } from "./features/vehicles.js";
import { flak, shoot } from "./features/combat.js";
import { albumSeen, ensureTasks, taskProgress } from "./features/daily.js";
import { contribute, gift, news, ranks, sendProject } from "./features/together.js";
import { bringWish, buyDeco, sendVisit, visitDay } from "./features/visitor.js";
import { choosePet } from "./features/pets.js";
import { offer, sendBoard, takeOffer, tellSold } from "./features/board.js";

/** For automated tests only: PRIZE_ODDS=1 makes every harvest a prize crop. */
const PRIZE_ODDS = Number(process.env.PRIZE_ODDS) || PRIZE_CHANCE;

export interface Conn {
  user: User;
  ws: WebSocket;
  x: number;
  y: number;
  /** the direction steered by hand (stick, finger, keys), each -1..1 */
  dx: number;
  dy: number;
  /** current speed (tiles/s): figures and vehicles speed up and slow down (see shared/src/movement.ts) */
  vx: number;
  vy: number;
  /** the way it last moved (radians, 0 = right): a vehicle is parked pointing that way, one gets out to its left */
  heading: number;
  /** walking to a tapped spot: the points to pass (straightened, see smoothPath); `act`: do queue[0] on arrival */
  /** land: land on arrival (flying); then: what to do on arrival (get in, load, store…) */
  /** toward: the tapped spot (after landing one gets out on that side, e.g. next to the storehouse) */
  route: { path: Point[]; idx: number; act: boolean; land?: boolean; toward?: Point; then?: () => void } | null;
  /** the plane is coming down: when it touches down (Date.now() ms), and which side to get out; see stepLanding */
  landing?: number;
  landToward?: Point;
  /** the client's clock (ms) of the last steering input and the tick it started to count in (for "state".ct) */
  inT?: number;
  inTick?: number;
  inNew?: boolean;
  /** what was thrown away last, and when (it can be taken back for UNDO_MS) */
  dropped?: { items: Inventory; at: number };
  /** what was taken down last (one after another, without a pause of UNDO_MS): it can be put back */
  removed?: { at: number; list: Removed[] };
  /** waiting actions, done one after another (the first one is being walked to) */
  queue: { x: number; y: number; action: string }[];
  /** chosen repeat-mode action (a tractor does it while driving), the last tile worked from, "out of x" told */
  implement: string | null;
  workedFrom: number;
  /** a "can't do" already told while driving (not again until something works) */
  toldFail: boolean;
  flying: boolean;
  /** sitting on my tractor, with my trailer behind it */
  driving: boolean;
  hitched: boolean;
  /** last time this tractor rammed something */
  ramAt: number;
  /** last emote (so nobody can flood the others with bubbles) */
  emoteAt?: number;
  /** experience level (shown over the figure) */
  level?: number;
  /** my line is out: where, and when something tugs at it (see fish/reel in features/market.ts) */
  bite?: { x: number; y: number; at: number };
}

/**
 * A running world: authoritative simulation for up to MAX_PLAYERS_PER_WORLD players.
 * This file has the core (players joining, messages, inventory, walking, actions on tiles, the tick); the topics
 * (rewards, market, animals, storage, vehicles, combat) are functions in ./features/ that get the world as `w`.
 * That is why most members are not `private`: they are shared with those files, not meant for other code.
 */
export class World {
  readonly conns = new Map<string, Conn>();
  dirty = false;
  tick = 0;
  private timer: NodeJS.Timeout | null = null;
  /** water tiles fished lately: tile index -> when (nothing bites there for a while) */
  fished = new Map<number, number>();
  /** where each staying animal is walking to, and how long it stands still (not saved) */
  roam = new Map<number, { x: number; y: number; until: number }>();
  /** animals that keep still while their owner walks up to them: id -> until when */
  held = new Map<number, number>();
  animalsMoved = false;
  /** when the anti-aircraft guns last fired, and damaged buildings were last repaired */
  lastFlak = Date.now();
  lastHeal = Date.now();

  constructor(public data: SavedWorld, private onEmpty: (w: World) => void) {}

  get online() { return this.conns.size; }
  get isFull() { return this.conns.size >= MAX_PLAYERS_PER_WORLD; }

  /** Can this player walk on tile i? Their own gates let them through. */
  passable(userId: string, i: number, flying = false) {
    if (flying) return true; // over everything
    const tile = this.data.tiles[i];
    return !isSolid(tile) || (tile === TILE.GATE && this.data.builtBy[i] === userId);
  }

  blocked(userId: string, x: number, y: number, flying = false): boolean {
    return blockedAt((i) => this.passable(userId, i, flying), x, y);
  }

  join(user: User, ws: WebSocket): boolean {
    const existing = this.conns.get(user.id);
    if (existing) { // one connection per user
      existing.ws.close(4000, "Logged in elsewhere");
      // Often the same phone back after a dead spot, before the old line was noticed gone: keep where it stands now.
      this.settle(existing);
    } else if (this.isFull) return false;
    this.growTrees(); // before adding the newcomer, so they get the result in the welcome message

    const saved = this.data.positions[user.id];
    const p = saved && !this.blocked(user.id, saved.x, saved.y) ? saved : SPAWN;
    this.conns.set(user.id, { user, ws, x: p.x, y: p.y, dx: 0, dy: 0, vx: 0, vy: 0, heading: 0, route: null, queue: [], implement: null, workedFrom: -1, toldFail: false, flying: false, driving: false, hitched: false, ramAt: 0,
    });
    if (!this.data.members.includes(user.id)) { this.data.members.push(user.id); this.dirty = true; }
    const names = (this.data.names ??= {});
    if (names[user.id] !== user.name) { names[user.id] = user.name; this.dirty = true; }
    ensureTasks(this, this.conns.get(user.id)!); // today's tasks, in the welcome's stats

    const crops: CropState[] = Object.entries(this.data.crops).map(([i, c]) => ({ i: Number(i), ...(c as Crop) }));
    this.send(ws, {
      t: "welcome", you: user.id, now: Date.now(), inv: this.inventory(user.id), stats: this.stats(user.id), room: this.roomInfo(user.id), crops,
      builtBy: this.data.builtBy, damage: this.data.damage, notices: this.data.notices[user.id] ?? [], owners: this.owners(),
      world: { name: this.data.name, code: this.data.code, w: WORLD_W, h: WORLD_H, tiles: this.data.tiles },
    });
    delete this.data.notices[user.id]; // told now
    checkVehicles(this, this.conns.get(user.id)!);
    this.send(ws, { t: "vehicles", list: vehicleList(this) });
    this.send(ws, { t: "orders", list: orders(this) });
    this.send(ws, { t: "animals", list: animals(this) });
    const st = this.stats(user.id), c = this.conns.get(user.id)!;
    sendProject(this, c);
    sendVisit(this, c);
    sendBoard(this, c);
    tellSold(this, c);
    c.level = levelOf(st).level;
    st.lvlPaid ??= c.level; // level rewards count from now on (no flood for old saves)
    offerDaily(this, c);
    if (payBadges(this, c)) this.sendInv(c); // steps reached before badges existed (or while away): one card now
    if (!this.timer) this.timer = setInterval(() => this.step(1 / TICK_RATE), 1000 / TICK_RATE);
    return true;
  }

  leave(user: User, ws: WebSocket) {
    const c = this.conns.get(user.id);
    if (!c || c.ws !== ws) return; // stale socket replaced by a newer one
    this.settle(c);
    if (this.conns.size === 0) {
      if (this.timer) clearInterval(this.timer);
      this.timer = null;
      this.onEmpty(this);
    }
  }

  /** A connection goes: vehicles stay where one left them (a plane lands first), and the spot is remembered. */
  private settle(c: Conn) {
    getOut(this, c);
    this.data.positions[c.user.id] = { x: c.x, y: c.y };
    this.dirty = true;
    this.conns.delete(c.user.id);
  }

  handle(user: User, msg: ClientMsg) {
    const c = this.conns.get(user.id);
    if (!c) return;
    if (msg.t === "input") {
      const dx = Math.max(-1, Math.min(1, Number(msg.dx) || 0));
      const dy = Math.max(-1, Math.min(1, Number(msg.dy) || 0));
      const len = Math.hypot(dx, dy) || 1;
      c.dx = dx / Math.max(1, len); c.dy = dy / Math.max(1, len);
      if (Number.isFinite(msg.ct)) { c.inT = Number(msg.ct); c.inNew = true; }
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
    } else if (msg.t === "fly") {
      fly(this, c, !!msg.on);
    } else if (msg.t === "drive") {
      if (msg.on) board(this, c, "tractor"); else leaveTractor(this, c);
    } else if (msg.t === "hitch") {
      if (msg.on) board(this, c, "trailer"); else unhitch(this, c);
    } else if (msg.t === "drop") {
      drop(this, c, msg.item, msg.n);
    } else if (msg.t === "undrop") {
      undrop(this, c);
    } else if (msg.t === "unremove") {
      unremove(this, c);
    } else if (msg.t === "shoot") {
      shoot(this, c, msg.at);
    } else if (msg.t === "craft") {
      craft(this, c, msg.item);
    } else if (msg.t === "deliver") {
      deliver(this, c, msg.id);
    } else if (msg.t === "emote") {
      if (!(EMOTES as readonly string[]).includes(msg.e) || Date.now() - (c.emoteAt ?? 0) < 800) return;
      c.emoteAt = Date.now();
      this.broadcast({ t: "emote", id: c.user.id, e: msg.e });
    } else if (msg.t === "buyAnimal") {
      buyAnimal(this, c, msg.kind);
    } else if (msg.t === "animal") {
      animalCmd(this, c, Number(msg.id), msg.do);
    } else if (msg.t === "cook") {
      cook(this, c, msg.i, msg.recipe);
    } else if (msg.t === "claimGoal") {
      claimGoal(this, c, Number(msg.k));
    } else if (msg.t === "ranks") {
      ranks(this, c);
    } else if (msg.t === "claimDaily") {
      claimDaily(this, c);
    } else if (msg.t === "gift") {
      gift(this, c, msg.to, msg.item, msg.n);
    } else if (msg.t === "contribute") {
      contribute(this, c, msg.item, msg.n);
    } else if (msg.t === "bringWish") {
      bringWish(this, c, msg.item, msg.n);
    } else if (msg.t === "buyDeco") {
      buyDeco(this, c, msg.item);
    } else if (msg.t === "home") {
      this.home(c);
    } else if (msg.t === "reel") {
      reel(this, c);
    } else if (msg.t === "offer") {
      offer(this, c, msg.item);
    } else if (msg.t === "takeOffer") {
      takeOffer(this, c, msg.id);
    } else if (msg.t === "pet") {
      choosePet(this, c, msg.v);
    } else if (msg.t === "look") {
      const v = Number(msg.v);
      if (!isLook(v)) return;
      this.stats(c.user.id).look = v;
      this.sendInv(c); // the menu shows the choice
    } else if (msg.t === "sell" || msg.t === "buy") {
      trade(this, c, msg.t, msg.item, msg.n);
    }
  }

  // ---- inventory ----
  inventory(userId: string): Inventory {
    return (this.data.inventories[userId] ??= { ...START_ITEMS });
  }
  count(c: Conn, item: ItemId) { return this.inventory(c.user.id)[item] ?? 0; }
  give(c: Conn, items: Inventory) {
    const inv = this.inventory(c.user.id);
    for (const [k, n] of Object.entries(items) as [ItemId, number][]) inv[k] = Math.min(stackLimit(k), (inv[k] ?? 0) + n);
    albumSeen(this, c, items);
  }
  take(c: Conn, items: Inventory) {
    const inv = this.inventory(c.user.id);
    for (const [k, n] of Object.entries(items) as [ItemId, number][]) inv[k] = (inv[k] ?? 0) - n;
  }
  stats(userId: string): Stats {
    return (this.data.stats[userId] ??= {});
  }
  add(c: Conn, key: string, n = 1) {
    const st = this.stats(c.user.id);
    st[key] = (st[key] ?? 0) + n;
    countWeek(st, key, n, Date.now());
    taskProgress(this, c, key, n);
  }
  sendInv(c: Conn) {
    this.dirty = true;
    ensureTasks(this, c);
    const st = this.stats(c.user.id);
    c.level = levelOf(st).level;
    // a new level: coins (and every 5th a gold nugget), once per level
    while ((st.lvlPaid ?? 1) < c.level) {
      st.lvlPaid = (st.lvlPaid ?? 1) + 1;
      const gives = levelReward(st.lvlPaid);
      grant(this, c, gives);
      this.send(c.ws, { t: "reward", why: "level", level: st.lvlPaid, gives });
      if (st.lvlPaid >= 3) news(this, c, "level", st.lvlPaid);
    }
    payBadges(this, c);
    this.send(c.ws, { t: "inv", items: { ...this.inventory(c.user.id) }, stats: { ...this.stats(c.user.id) }, room: this.roomInfo(c.user.id) });
  }
  /** Go next to tile (x, y) (onto it: `onto`), then do `then`; right away if already there. */
  /** `end`: an exact spot to finish on (where a vehicle stands), if it can be reached in a straight line. */
  goNear(c: Conn, x: number, y: number, then: () => void, onto = false, end?: Point) {
    if (c.flying) return this.fail(c, "flying");
    c.queue = [];
    this.sendQueue(c);
    const path = planRoute(this.data.tiles, { x: Math.floor(c.x), y: Math.floor(c.y) }, x, y, !onto, (i) => this.passable(c.user.id, i));
    if (!path) return this.endRoute(c, "noPath");
    this.setRoute(c, path, { then, end });
  }

  /**
   * Start going along a path of tiles: from where the figure stands straight to the furthest point it can see
   * (smoothPath), so it walks in natural lines instead of along the grid. `end`: an exact last point.
   */
  setRoute(c: Conn, path: Tile[], opts: { act?: boolean; land?: boolean; toward?: Point; then?: () => void; end?: Point } = {}) {
    const start = { x: Math.floor(c.x), y: Math.floor(c.y) };
    const pass = (i: number) => this.passable(c.user.id, i, c.flying);
    const pts = smoothPath(pass, c, [start, ...path].map((t) => ({ x: t.x + 0.5, y: t.y + 0.5 })));
    const last = pts[pts.length - 1];
    if (opts.end && clearLine(pass, last.x, last.y, opts.end.x, opts.end.y)) pts.push({ x: opts.end.x, y: opts.end.y });
    c.route = { path: pts, idx: 0, act: !!opts.act, land: opts.land, toward: opts.toward, then: opts.then };
    c.dx = c.dy = 0;
  }

  ride(c: Conn): Ride { return { flying: c.flying, tractor: c.driving }; }

  nameOf(userId: string | undefined) {
    return (userId && (this.conns.get(userId)?.user.name ?? this.data.names?.[userId])) || "🎯";
  }

  /** Name and colour of everybody who built something here (to say whose it is, also when they are away). */
  owners() {
    const out: Record<string, { name: string; look?: number }> = {};
    for (const id of new Set(Object.values(this.data.builtBy))) {
      const name = this.data.names?.[id];
      if (!name) continue;
      const look = this.data.stats[id]?.look;
      out[id] = look ? { name, look } : { name };
    }
    return out;
  }

  /** Tells a player something now, or when they come back. */
  tell(userId: string, notice: Notice) {
    const o = this.conns.get(userId);
    if (o) return this.send(o.ws, { t: "notice", notice });
    const list = (this.data.notices[userId] ??= []);
    list.push(notice);
    if (list.length > 20) list.shift();
    this.dirty = true;
  }

  hasTractor(c: Conn) { return c.driving; }
  /**
   * The room a player's things have, wherever they are: the backpack, every storehouse they built, and their trailer
   * and plane (all things are in one place, so nobody has to carry them back and forth).
   */
  roomParts(userId: string): RoomParts {
    const inv = this.inventory(userId);
    return { stores: this.storesOf(userId), trailer: (inv.trailer ?? 0) > 0, plane: (inv.plane ?? 0) > 0 };
  }
  room(userId: string) { return roomOf(this.roomParts(userId)); }
  roomInfo(userId: string) { const p = this.roomParts(userId); return { ...p, size: roomOf(p) }; }
  cap(c: Conn) { return this.room(c.user.id); }
  fits(c: Conn, gives: Inventory, cost: Inventory = {}) { return fits(this.inventory(c.user.id), gives, cost, this.cap(c)); }
  /** How many storehouses each player built (counted again when a storehouse appears or goes). */
  private storeCount: Map<string, number> | null = null;
  storesOf(userId: string) {
    if (!this.storeCount) {
      this.storeCount = new Map();
      for (const [i, by] of Object.entries(this.data.builtBy)) {
        if (this.data.tiles[Number(i)] === TILE.STORE) this.storeCount.set(by, (this.storeCount.get(by) ?? 0) + 1);
      }
    }
    return this.storeCount.get(userId) ?? 0;
  }

  fail(c: Conn, reason: FailReason) {
    this.send(c.ws, { t: "fail", reason });
  }

  // ---- using an item (or bare hands) on a tile ----
  setTile(i: number, tile: number, by: string | null = null) {
    // a storehouse appears or goes: its owner's room changes (they are told, whoever changed the tile)
    const storeOwner = tile === TILE.STORE ? by : this.data.tiles[i] === TILE.STORE ? this.data.builtBy[i] : undefined;
    if (storeOwner !== undefined) this.storeCount = null;
    this.data.tiles[i] = tile;
    if (this.data.damage[i]) { delete this.data.damage[i]; this.broadcast({ t: "damage", i, hits: 0 }); }
    if (by) this.data.builtBy[i] = by; else delete this.data.builtBy[i];
    this.dirty = true;
    this.broadcast({ t: "tile", x: i % WORLD_W, y: Math.floor(i / WORLD_W), tile, by });
    const owner = storeOwner ? this.conns.get(storeOwner) : undefined;
    if (owner) this.sendInv(owner);
  }
  /** A beehive's honey starting now, with a head start for every flower bed around it. */
  private honeyStart(i: number): Crop {
    const x = i % WORLD_W, y = Math.floor(i / WORLD_W);
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
    const flowers = flowersNear(
      (x, y) => (inside(x, y) ? this.data.tiles[y * WORLD_W + x] : TILE.WATER),
      (x, y) => (inside(x, y) ? (this.data.crops[y * WORLD_W + x] as Crop | undefined) : undefined), x, y);
    return { type: "honey", at: hiveStart(Date.now(), flowers) };
  }
  setCrop(i: number, crop: Crop | null) {
    if (crop) this.data.crops[i] = crop; else delete this.data.crops[i];
    this.dirty = true;
    this.broadcast({ t: "crop", i, crop });
  }
  someoneOn(x: number, y: number) {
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
    return actionsAt(this.data.tiles[i], this.data.crops[i] as Crop | undefined, Date.now(), near);
  }

  /**
   * Does one action (from actionsAt) on a tile in reach: pays the cost, gives the yield, changes the tile/crop.
   * Returns why it could not be done (null = done, "gone" = no longer possible there).
   */
  act(c: Conn, x: number, y: number, actionId: string, area = true): FailReason | "gone" | null {
    if (c.flying) return "flying";
    if (!inReach(c.x, c.y, x, y)) return "gone"; // server enforces reach
    const i = y * WORLD_W + x;
    if (actionId === "ram") {
      if (!this.hasTractor(c)) return "gone";
      c.ramAt = 0; // a tap rams once straight away
      ram(this, c, i);
      return null;
    }
    if (actionId === "dig") return dig(this, c, x, y); // my treasure map: only I know the spot
    const opt = this.options(i).find((o) => o.id === actionId);
    if (!opt) return "gone"; // someone else was quicker, or it changed meanwhile
    const owner = this.data.builtBy[i];
    if (owner && owner !== c.user.id) return "notYours"; // only the builder may change what they built
    if (!canAfford(this.inventory(c.user.id), opt.cost)) return "cantAfford";
    if (opt.needs && !hasTool(this.inventory(c.user.id), opt.needs)) return opt.needs === "can" ? "needCan" : "needRod";
    if (!this.fits(c, opt.gives, opt.cost)) return "full";
    // a storehouse taken down takes its room with it: only if everything still fits without it
    if (opt.id === "remove" && this.data.tiles[i] === TILE.STORE && loadOf(this.inventory(c.user.id)) + loadOf(opt.gives) > this.cap(c) - STORE_SIZE) return "roomInUse";
    if (opt.tile !== undefined && isSolid(opt.tile) && this.someoneOn(x, y)) return "inTheWay";
    if (opt.id === "fish") return fish(this, c, x, y);
    if (opt.id === "beach") return pickUp(this, c, x, y);

    if (opt.id === "remove") noteRemoved(this, c, i, opt);
    this.take(c, opt.cost);
    this.give(c, opt.gives);
    const better = toolBonus(opt.id, this.inventory(c.user.id)); // a better tool brings a little more
    if (better && this.fits(c, better.gives)) this.give(c, better.gives);
    if (opt.id === "harvest") {
      const main = (Object.keys(opt.gives) as ItemId[]).find((k) => ITEMS[k].kind === "produce");
      if (main && eventAt(Date.now())?.kind === "harvestFest" && this.fits(c, { [main]: 1 })) this.give(c, { [main]: 1 }); // one more today
      // now and then a prize crop: more of it, and a little celebration
      if (main && Math.random() < PRIZE_ODDS && this.fits(c, { [main]: PRIZE_EXTRA })) {
        this.give(c, { [main]: PRIZE_EXTRA });
        this.add(c, "prize");
        this.send(c.ws, { t: "reward", why: "prize", gives: { [main]: PRIZE_EXTRA }, x, y });
      }
    }
    this.add(c, opt.id);
    // taking down and building again must not be a way to gain experience (goals still count the building)
    if (opt.id === "remove" && isBuilt(this.data.tiles[i])) this.add(c, "unbuilt");
    else if (opt.id.startsWith("build:") && (this.stats(c.user.id).unbuilt ?? 0) > 0) {
      this.stats(c.user.id).unbuilt--;
      this.add(c, "rebuilt");
    }
    lucky(this, c, opt.id);
    if (opt.tile !== undefined) this.setTile(i, opt.tile, isBuilt(opt.tile) ? c.user.id : null);
    if (opt.water) this.setCrop(i, watered(this.data.crops[i] as Crop));
    if (opt.crop !== undefined) {
      this.setCrop(i, !opt.crop ? null : CROPS[opt.crop].hive ? this.honeyStart(i)
        : { type: opt.crop, at: plantedAt(opt.crop, Date.now(), this.stats(c.user.id).harvest > 0) });
    } else if (opt.tile === TILE.HIVE) this.setCrop(i, this.honeyStart(i)); // a new beehive: the bees start at once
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

  sendQueue(c: Conn) {
    this.send(c.ws, { t: "queue", tiles: c.queue.map((q) => q.y * WORLD_W + q.x) });
  }

  // ---- walking to a tapped spot (done here, so network delay can't make the figure overshoot) ----
  private goto(c: Conn, msg: Extract<ClientMsg, { t: "goto" }>) {
    if (c.landing !== undefined) return; // coming down: first get out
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
      const land = !!spot && this.data.tiles[to.y * WORLD_W + to.x] !== TILE.WATER;
      this.setRoute(c, [to], { land, toward: { x: x + 0.5, y: y + 0.5 } }); // in the air: one straight line
      return;
    }
    if (!action) { // plain walking: forget waiting actions
      c.queue = [];
      this.sendQueue(c);
      const path = planRoute(this.data.tiles, { x: Math.floor(c.x), y: Math.floor(c.y) }, x, y, false, (i) => this.passable(c.user.id, i, c.flying));
      if (!path) return this.endRoute(c, "noPath");
      this.setRoute(c, path);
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
      this.setRoute(c, path, { act: true });
    }
    this.sendQueue(c);
  }

  private reportAct(c: Conn, r: FailReason | "gone" | null) {
    if (!r || r === "gone") return; // "gone": the tile changed meanwhile, nothing to tell
    this.fail(c, r);
    if (r === "cantAfford" || r === "full" || r === "flying" || r === "needRod") c.queue = []; // the rest would fail the same way
  }

  endRoute(c: Conn, reason: "arrived" | "blocked" | "noPath" | "cancelled") {
    const acting = c.route?.act;
    if (reason === "arrived" && c.route?.land && c.flying) fly(this, c, false); // flew to the spot: land
    const then = reason === "arrived" ? c.route?.then : undefined;
    c.route = null;
    if (then) then();
    if (acting && reason !== "cancelled") {
      const q = c.queue.shift(); // done, or not reachable: either way off the list
      if (q && reason === "arrived") this.reportAct(c, this.act(c, q.x, q.y, q.action));
    }
    this.send(c.ws, { t: "routeEnd", reason });
    if (reason !== "cancelled") this.next(c);
  }

  /**
   * Moves along the route; exact, so it never overshoots a corner. Speeds up at the start and slows down toward the
   * end (a plane glides in, a tractor rolls to a stop; on foot it is nearly instant).
   */
  private walkRoute(c: Conn, dt: number) {
    const r = c.route!;
    let left = 0;
    for (let k = r.idx, px = c.x, py = c.y; k < r.path.length; k++) {
      left += Math.hypot(r.path[k].x - px, r.path[k].y - py);
      px = r.path[k].x; py = r.path[k].y;
    }
    let budget = routeSpeed(Math.hypot(c.vx, c.vy), left, this.ride(c), dt) * dt;
    const x0 = c.x, y0 = c.y;
    while (budget > 0) {
      const wp = r.path[r.idx];
      if (!wp) break;
      const d = Math.hypot(wp.x - c.x, wp.y - c.y);
      const step = Math.min(d, budget);
      const nx = d > 0 ? c.x + ((wp.x - c.x) / d) * step : wp.x, ny = d > 0 ? c.y + ((wp.y - c.y) / d) * step : wp.y;
      if (this.blocked(c.user.id, nx, ny, c.flying)) { c.vx = c.vy = 0; return this.endRoute(c, "blocked"); } // e.g. a fence was put up on the way
      c.x = nx;
      c.y = ny;
      budget -= step;
      if (step === d) r.idx++;
    }
    c.vx = (c.x - x0) / dt; c.vy = (c.y - y0) / dt; // so taking the stick afterwards goes on smoothly
    if (!r.path[r.idx]) { c.vx = c.vy = 0; this.endRoute(c, "arrived"); }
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

  /** While it rains, every growing field crop gets watered by itself (the same as a watering can). */
  private rainWaters() {
    const now = Date.now();
    if (!isRaining(now)) return;
    for (const [key, c] of Object.entries(this.data.crops)) if (thirsty(c as Crop, now)) this.setCrop(Number(key), watered(c as Crop));
  }

  speed(c: Conn) { return speedOf(this.ride(c)); }

  private step(dt: number) {
    this.tick++;
    if (this.tick % TICK_RATE === 0) { this.growTrees(); heal(this); }
    if (this.tick % (TICK_RATE * 5) === 0) { this.rainWaters(); washUp(this); visitDay(this); }
    if (this.tick % 5 === 0) flak(this);
    stepAnimals(this, dt);
    for (const c of this.conns.values()) {
      if (c.bite) stepFishing(this, c);
      const x0 = c.x, y0 = c.y;
      if (c.landing !== undefined) stepLanding(this, c, dt);
      else if (c.route) this.walkRoute(c, dt);
      else {
        // steering by hand: the same step the player's client runs to answer the stick at once
        if (c.inNew) { c.inNew = false; c.inTick = this.tick - 1; } // the new direction counts from this tick on
        if (steer(c, c.dx, c.dy, this.ride(c), dt, (i) => this.passable(c.user.id, i, c.flying))) pushAgainst(this, c);
      }
      if (Math.hypot(c.x - x0, c.y - y0) > 0.001) c.heading = Math.atan2(c.y - y0, c.x - x0);
      drive(this, c);
    }
    // Area of interest: each client only gets players near them.
    const all: PlayerState[] = [...this.conns.values()].map((c) => ({
      id: c.user.id, name: c.user.name, x: round(c.x), y: round(c.y), ...(c.driving ? { tractor: true } : {}), ...(c.driving && c.hitched ? { trailer: true } : {}), ...(c.flying ? { flying: true } : {}), ...(c.landing !== undefined ? { landing: true } : {}),
      ...(c.level && c.level > 1 ? { level: c.level } : {}),
      ...(this.data.stats[c.user.id]?.look ? { look: this.data.stats[c.user.id].look } : {}),
      ...(this.data.stats[c.user.id]?.pet ? { pet: this.data.stats[c.user.id].pet } : {}),
    }));
    for (const c of this.conns.values()) {
      const near = all.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) <= INTEREST_RADIUS);
      // ct: the client clock time whose steering this position includes (one tick = 1000 / TICK_RATE ms)
      const ct = c.inT !== undefined && c.inTick !== undefined ? Math.round(c.inT + ((this.tick - c.inTick) * 1000) / TICK_RATE) : undefined;
      this.send(c.ws, {
        t: "state", tick: this.tick, players: near, ...(ct !== undefined ? { ct } : {}), ...(c.route || c.landing !== undefined ? { auto: true } : {}),
      });
    }
  }

  /**
   * Back to the start (a way out if one ever walls oneself in): gets out of the vehicle, forgets the waiting work, and
   * stands at the start, or on the nearest free tile around it.
   */
  home(c: Conn) {
    if (c.flying) return this.fail(c, "flying");
    getOut(this, c);
    c.queue = [];
    this.sendQueue(c);
    if (c.route) this.endRoute(c, "cancelled");
    c.dx = c.dy = c.vx = c.vy = 0;
    for (let r = 0; r <= 8; r++) {
      for (let y = HOME.y - r; y <= HOME.y + r; y++) for (let x = HOME.x - r; x <= HOME.x + r; x++) {
        if (Math.max(Math.abs(x - HOME.x), Math.abs(y - HOME.y)) !== r || this.blocked(c.user.id, x + 0.5, y + 0.5)) continue;
        c.x = x + 0.5; c.y = y + 0.5;
        return;
      }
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

  send(ws: WebSocket, msg: ServerMsg) {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg));
  }
  broadcast(msg: ServerMsg) {
    for (const c of this.conns.values()) this.send(c.ws, msg);
  }
}

