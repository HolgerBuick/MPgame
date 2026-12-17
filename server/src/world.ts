import type { WebSocket } from "ws";
import {
  AREA_ACTIONS, CRAFTS, DRIVE_UNDER, CROPS, INTEREST_RADIUS, ITEMS, TRACTOR_SPEED, MAX_PLAYERS_PER_WORLD, MAX_STACK, PLAYER_SPEED, START_ITEMS,
  TICK_RATE, TILE, WORLD_H, WORLD_W, actionsAt, canAfford, inReach, isBuilt, isItem, isSolid, planRoute, findPath,
  HEAL_EVERY_MS, HOME, PLANE_SPEED, PLANE_HP, ROCKET_RANGE, ROCKET_HIT, FLAK_RANGE, FLAK_EVERY_MS, FLAK_HIT, capacityOf, VEHICLES, VEHICLE_ROOM, type ParkedVehicle, type VehicleKind, RAM_EVERY_MS, RAM_HP, STORE_SIZE, fits, loadOf, takesRoom,
  type FailReason, type Notice, type ActionOption, type Order, EMOTES, FISH_REST_MS, ORDER_COUNT, makeOrder, rollCatch,
  ANIMALS, ANIMAL_KINDS, ANIMAL_ROAM, MAX_ANIMALS, RECIPES, isRaining, levelOf, type Animal,
  GOALS, goalKey, dailyGift, dayNumber, LUCKY_ACTIONS, rollLucky, levelReward, type AnimalKind, type RecipeId,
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
  /** land: land on arrival (flying); then: what to do on arrival (get in, load, store…) */
  route: { path: Tile[]; idx: number; act: boolean; land?: boolean; then?: () => void } | null;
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
}

const HALF = 0.3; // player collision half-size in tiles
const SPAWN = { x: HOME.x + 0.5, y: HOME.y + 0.5 }; // middle of a tile, so a new player blocks only one

/** A running world: authoritative simulation for up to MAX_PLAYERS_PER_WORLD players. */
export class World {
  readonly conns = new Map<string, Conn>();
  dirty = false;
  private tick = 0;
  private timer: NodeJS.Timeout | null = null;
  /** water tiles fished lately: tile index -> when (nothing bites there for a while) */
  private fished = new Map<number, number>();
  /** where each staying animal is walking to, and how long it stands still (not saved) */
  private roam = new Map<number, { x: number; y: number; until: number }>();
  /** animals that keep still while their owner walks up to them: id -> until when */
  private held = new Map<number, number>();
  private animalsMoved = false;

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
    this.conns.set(user.id, { user, ws, x: p.x, y: p.y, dx: 0, dy: 0, route: null, queue: [], implement: null, workedFrom: -1, toldFail: false, flying: false, driving: false, hitched: false, ramAt: 0,
    });
    if (!this.data.members.includes(user.id)) { this.data.members.push(user.id); this.dirty = true; }

    const crops: CropState[] = Object.entries(this.data.crops).map(([i, c]) => ({ i: Number(i), ...(c as Crop) }));
    this.send(ws, {
      t: "welcome", you: user.id, now: Date.now(), inv: this.inventory(user.id), stats: this.stats(user.id), crops,
      builtBy: this.data.builtBy, damage: this.data.damage, notices: this.data.notices[user.id] ?? [],
      world: { name: this.data.name, code: this.data.code, w: WORLD_W, h: WORLD_H, tiles: this.data.tiles },
    });
    delete this.data.notices[user.id]; // told now
    this.checkVehicles(this.conns.get(user.id)!);
    this.send(ws, { t: "vehicles", list: this.vehicleList() });
    this.send(ws, { t: "orders", list: this.orders() });
    this.send(ws, { t: "animals", list: this.animals() });
    const st = this.stats(user.id), c = this.conns.get(user.id)!;
    c.level = levelOf(st).level;
    st.lvlPaid ??= c.level; // level rewards count from now on (no flood for old saves)
    this.offerDaily(c);
    if (!this.timer) this.timer = setInterval(() => this.step(1 / TICK_RATE), 1000 / TICK_RATE);
    return true;
  }


  leave(user: User, ws: WebSocket) {
    const c = this.conns.get(user.id);
    if (!c || c.ws !== ws) return; // stale socket replaced by a newer one
    this.getOut(c); // vehicles stay where one left them (a plane lands first)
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
      this.store(c, msg.i, msg.item, msg.n, msg.from);
    } else if (msg.t === "fly") {
      this.fly(c, !!msg.on);
    } else if (msg.t === "drive") {
      if (msg.on) this.board(c, "tractor"); else this.leaveTractor(c);
    } else if (msg.t === "hitch") {
      if (msg.on) this.board(c, "trailer"); else this.unhitch(c);
    } else if (msg.t === "cargoAll") {
      this.cargoAll(c, msg.kind, msg.dir);
    } else if (msg.t === "storeAll") {
      this.storeAll(c, msg.i);
    } else if (msg.t === "cargo") {
      this.cargo(c, msg.kind, msg.item, msg.n);
    } else if (msg.t === "drop") {
      this.drop(c, msg.item, msg.n);
    } else if (msg.t === "shoot") {
      this.shoot(c, msg.at);
    } else if (msg.t === "craft") {
      this.craft(c, msg.item);
    } else if (msg.t === "deliver") {
      this.deliver(c, msg.id);
    } else if (msg.t === "emote") {
      if (!(EMOTES as readonly string[]).includes(msg.e) || Date.now() - (c.emoteAt ?? 0) < 800) return;
      c.emoteAt = Date.now();
      this.broadcast({ t: "emote", id: c.user.id, e: msg.e });
    } else if (msg.t === "buyAnimal") {
      this.buyAnimal(c, msg.kind);
    } else if (msg.t === "animal") {
      this.animalCmd(c, Number(msg.id), msg.do);
    } else if (msg.t === "cook") {
      this.cook(c, msg.i, msg.recipe);
    } else if (msg.t === "claimGoal") {
      this.claimGoal(c, Number(msg.k));
    } else if (msg.t === "claimDaily") {
      this.claimDaily(c);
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
    const st = this.stats(c.user.id);
    c.level = levelOf(st).level;
    // a new level: coins (and every 5th a gold nugget), once per level
    while ((st.lvlPaid ?? 1) < c.level) {
      st.lvlPaid = (st.lvlPaid ?? 1) + 1;
      const gives = levelReward(st.lvlPaid);
      this.grant(c, gives);
      this.send(c.ws, { t: "reward", why: "level", level: st.lvlPaid, gives });
    }
    this.send(c.ws, { t: "inv", items: { ...this.inventory(c.user.id) }, stats: { ...this.stats(c.user.id) } });
  }

  // ---- rewards ----
  /** Give a reward: things that don't fit in the backpack come as coins instead. */
  private grant(c: Conn, items: Inventory): Inventory {
    const given: Inventory = {};
    for (const [k, n] of Object.entries(items) as [ItemId, number][]) {
      if (k === "coins" || this.fits(c, { [k]: n })) { this.give(c, { [k]: n }); given[k] = (given[k] ?? 0) + n; }
      else { const v = n * (ITEMS[k].buy ?? ITEMS[k].sell ?? 5); this.give(c, { coins: v }); given.coins = (given.coins ?? 0) + v; }
    }
    return given;
  }
  /** Gathering: now and then a lucky find on top. */
  private lucky(c: Conn, action: string) {
    if (!LUCKY_ACTIONS.has(action)) return;
    const found = rollLucky(Math.random);
    if (!found) return;
    this.add(c, "lucky");
    this.send(c.ws, { t: "reward", why: "lucky", gives: this.grant(c, found) });
  }
  /** A finished goal's reward (each once). */
  private claimGoal(c: Conn, k: number) {
    const g = GOALS[k];
    if (!g) return;
    const st = this.stats(c.user.id);
    if (!(st[g.stat] > 0) || st[goalKey(g.stat)]) return;
    st[goalKey(g.stat)] = 1;
    this.send(c.ws, { t: "reward", why: "goal", gives: this.grant(c, g.reward) });
    this.sendInv(c);
  }
  /** Today's gift and how many days in a row it would be (null: already opened today). */
  private daily(c: Conn) {
    const st = this.stats(c.user.id), today = dayNumber(Date.now());
    if (st.dailyDay === today) return null;
    const streak = st.dailyDay === today - 1 ? (st.dailyStreak ?? 0) + 1 : 1;
    return { today, streak, gives: dailyGift(streak) };
  }
  private offerDaily(c: Conn) {
    const d = this.daily(c);
    if (d) this.send(c.ws, { t: "daily", streak: d.streak, gives: d.gives });
  }
  private claimDaily(c: Conn) {
    const d = this.daily(c);
    if (!d) return;
    const st = this.stats(c.user.id);
    st.dailyDay = d.today;
    st.dailyStreak = d.streak;
    this.send(c.ws, { t: "reward", why: "daily", streak: d.streak, gives: this.grant(c, d.gives) });
    this.sendInv(c);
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
    if (kind === "buy" && !this.fits(c, { [item]: count })) return this.fail(c, "full");
    if (kind === "sell" && isVehicle(item) && !this.sellVehicle(c, item)) return;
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
      if (isVehicle(item)) { this.add(c, item); this.newVehicle(c, item); }
    }
    this.sendInv(c);
  }

  /** The market orders of this world (made up when missing). */
  private orders(): Order[] {
    const d = this.data;
    d.orders ??= [];
    d.nextOrder ??= 1;
    while (d.orders.length < ORDER_COUNT) {
      d.orders.push(makeOrder(d.nextOrder++, Math.random, d.orders.map((o) => o.item)));
      this.dirty = true;
    }
    return d.orders;
  }

  /** Hand in an order at the market: the items go, the reward comes, and a new order takes its place. */
  private deliver(c: Conn, id: unknown) {
    const list = this.orders();
    const k = list.findIndex((o) => o.id === id);
    if (k < 0) return this.send(c.ws, { t: "orders", list }); // someone else was quicker
    const o = list[k];
    if (c.flying) return this.fail(c, "flying");
    if (!this.nearMarket(c)) return this.fail(c, "farFromMarket");
    if (this.count(c, o.item) < o.n) return this.fail(c, "cantAfford");
    this.take(c, { [o.item]: o.n });
    this.give(c, { coins: o.reward });
    this.add(c, "order");
    list.splice(k, 1, makeOrder(this.data.nextOrder!++, Math.random, list.map((x) => x.item)));
    this.dirty = true;
    this.sendInv(c);
    this.broadcast({ t: "orders", list, done: { who: c.user.id, name: c.user.name, order: o } });
  }

  /** Casting a line from the shore: something bites (or not); a tile fished lately stays quiet for a while. */
  private fish(c: Conn, x: number, y: number) {
    const i = y * WORLD_W + x, now = Date.now();
    const rested = now - (this.fished.get(i) ?? 0) >= FISH_REST_MS;
    this.fished.set(i, now);
    if (this.fished.size > 2000) for (const [j, at] of this.fished) if (now - at > FISH_REST_MS) this.fished.delete(j);
    const caught = rested ? rollCatch(Math.random, isRaining(now) ? 0.2 : 0) : null; // fish bite better in the rain
    this.add(c, "cast");
    if (caught) {
      this.give(c, caught);
      if (caught.fish || caught.bigFish) this.add(c, "fish");
      this.spill(c, caught);
      this.lucky(c, "fish");
    }
    this.broadcast({ t: "splash", id: c.user.id, x, y, caught });
    this.sendInv(c);
    return null;
  }

  // ---- animals ----
  private animals(): Animal[] { return (this.data.animals ??= []); }
  private sendAnimals() { this.dirty = true; this.animalsMoved = false; this.broadcast({ t: "animals", list: this.animals() }); }

  /** Buy an animal at the market: it walks behind me until I tell it to stay. */
  private buyAnimal(c: Conn, kind: unknown) {
    if (typeof kind !== "string" || !(ANIMAL_KINDS as string[]).includes(kind)) return;
    const k = kind as AnimalKind, def = ANIMALS[k];
    if (c.flying) return this.fail(c, "flying");
    if (!this.nearMarket(c)) return this.fail(c, "farFromMarket");
    if (this.animals().filter((a) => a.owner === c.user.id).length >= MAX_ANIMALS) return this.fail(c, "tooManyAnimals");
    if (this.count(c, "coins") < def.buy) return this.fail(c, "cantAfford");
    this.take(c, { coins: def.buy });
    this.add(c, `buy:${k}`);
    const id = (this.data.nextAnimal ??= 1);
    this.data.nextAnimal++;
    this.animals().push({ id, owner: c.user.id, kind: k, x: round(c.x + 0.7), y: round(c.y + 0.7), readyAt: null, follow: true });
    this.sendInv(c);
    this.sendAnimals();
  }

  /** My animal: feed, collect, follow me, stay here, or sell. Feeding and collecting walk there first. */
  private animalCmd(c: Conn, id: number, what: unknown, retry = true) {
    const a = this.animals().find((x) => x.id === id && x.owner === c.user.id);
    if (!a) return;
    const def = ANIMALS[a.kind];
    if (what === "follow") { a.follow = true; delete a.hx; delete a.hy; return this.sendAnimals(); }
    if (what === "stay") { a.follow = false; a.hx = Math.floor(a.x); a.hy = Math.floor(a.y); this.roam.delete(a.id); return this.sendAnimals(); }
    if (what === "sell") {
      this.data.animals = this.animals().filter((x) => x !== a);
      this.give(c, { coins: def.sell });
      this.add(c, "sell");
      this.sendInv(c);
      return this.sendAnimals();
    }
    if (what !== "feed" && what !== "collect") return;
    const ax = Math.floor(a.x), ay = Math.floor(a.y);
    if (!inReach(c.x, c.y, ax, ay) || c.flying) {
      if (!retry) return this.fail(c, "tooFar");
      this.held.set(a.id, Date.now() + 20_000); // it waits for me
      return this.goNear(c, ax, ay, () => this.animalCmd(c, id, what, false)); // next to it is close enough
    }
    this.held.delete(a.id);
    const now = Date.now();
    if (what === "feed") {
      if (a.readyAt !== null) return; // already fed
      if (!canAfford(this.inventory(c.user.id), def.feed)) return this.fail(c, "needFeed");
      this.take(c, def.feed);
      a.readyAt = now + def.everyMs;
      this.add(c, "feed");
    } else {
      if (a.readyAt === null || now < a.readyAt) return this.fail(c, "notReady");
      const gives = { [def.product]: 1 } as Inventory;
      if (!this.fits(c, gives) && !this.spillRoom(c, 1)) return this.fail(c, "full");
      this.give(c, gives);
      this.spill(c, gives);
      this.add(c, "collect");
      this.lucky(c, "collect");
      this.add(c, `collect:${a.kind}`);
      a.readyAt = null;
      if (canAfford(this.inventory(c.user.id), def.feed)) { // feed it again straight away
        this.take(c, def.feed);
        a.readyAt = now + def.everyMs;
        this.add(c, "feed");
      }
    }
    this.sendInv(c);
    this.sendAnimals();
  }

  /** Animals walk: behind their owner, or slowly around the spot where they stay (never through fences). */
  private stepAnimals(dt: number) {
    const now = Date.now();
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && !isSolid(this.data.tiles[y * WORLD_W + x]);
    for (const a of this.animals()) {
      if (a.follow) {
        const o = this.conns.get(a.owner);
        if (!o) continue;
        const d = Math.hypot(o.x - a.x, o.y - a.y);
        if (d > 25) { a.x = round(o.x + 0.8); a.y = round(o.y + 0.8); this.animalsMoved = true; continue; } // left far behind (a flight)
        if (d <= 1.2) continue;
        const v = Math.min(d - 1.2, Math.max(3, this.speed(o)) * (d > 3 ? 1.3 : 1) * dt);
        a.x = round(a.x + ((o.x - a.x) / d) * v);
        a.y = round(a.y + ((o.y - a.y) / d) * v);
        this.animalsMoved = true;
        continue;
      }
      if ((this.held.get(a.id) ?? 0) > now) continue;
      let r = this.roam.get(a.id);
      if (!r || (Math.abs(r.x - a.x) < 0.01 && Math.abs(r.y - a.y) < 0.01)) {
        if (r && now < r.until) continue; // stands still a moment, grazing
        // the next step: a free tile next to it, not too far from home
        const cx = Math.floor(a.x), cy = Math.floor(a.y), hx = a.hx ?? cx, hy = a.hy ?? cy;
        const options: [number, number][] = [];
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (free(nx, ny) && Math.abs(nx - hx) <= ANIMAL_ROAM && Math.abs(ny - hy) <= ANIMAL_ROAM) options.push([nx, ny]);
        }
        const pick = options[Math.floor(Math.random() * options.length)];
        const pause = now + 1500 + Math.random() * 5000;
        r = pick ? { x: pick[0] + 0.3 + Math.random() * 0.4, y: pick[1] + 0.3 + Math.random() * 0.4, until: pause } : { x: a.x, y: a.y, until: pause };
        this.roam.set(a.id, r);
      }
      const d = Math.hypot(r.x - a.x, r.y - a.y), v = Math.min(d, 0.9 * dt);
      if (d > 0) { a.x = round(a.x + ((r.x - a.x) / d) * v); a.y = round(a.y + ((r.y - a.y) / d) * v); this.animalsMoved = true; }
    }
    if (this.animalsMoved && this.tick % 10 === 0) this.sendAnimals();
  }

  // ---- cooking in my kitchen ----
  private cook(c: Conn, i: unknown, recipe: unknown) {
    const idx = Number(i);
    if (!Number.isInteger(idx) || idx < 0 || idx >= WORLD_W * WORLD_H || this.data.tiles[idx] !== TILE.KITCHEN) return;
    if (typeof recipe !== "string" || !Object.hasOwn(RECIPES, recipe)) return;
    if (this.data.builtBy[idx] !== c.user.id) return this.fail(c, "notYours");
    const kx = idx % WORLD_W, ky = Math.floor(idx / WORLD_W);
    if (!inReach(c.x, c.y, kx, ky)) return this.goNear(c, kx, ky, () => this.cook(c, idx, recipe));
    if (c.flying) return this.fail(c, "flying");
    const r = RECIPES[recipe as RecipeId];
    if (!canAfford(this.inventory(c.user.id), r.cost)) return this.fail(c, "cantAfford");
    if (!this.fits(c, r.gives, r.cost) && !this.spillRoom(c, loadOf(r.gives) - loadOf(r.cost))) return this.fail(c, "full");
    this.take(c, r.cost);
    this.give(c, r.gives);
    this.spill(c, r.gives);
    this.add(c, "cook");
    this.add(c, `cook:${recipe}`);
    this.sendInv(c);
    this.broadcast({ t: "cooked", i: idx, recipe: recipe as RecipeId });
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
  private store(c: Conn, i: unknown, item: unknown, n: unknown, from?: unknown) {
    const idx = Number(i);
    if (!Number.isInteger(idx) || idx < 0 || idx >= WORLD_W * WORLD_H || this.data.tiles[idx] !== TILE.STORE) return;
    if (this.data.builtBy[idx] !== c.user.id) return this.fail(c, "notYours");
    const box = (this.data.stores[idx] ??= {}) as Inventory;
    const count = Math.trunc(Number(n) || 0);
    if (count && isItem(item) && takesRoom(item) && Math.abs(count) <= MAX_STACK) {
      if (!inReach(c.x, c.y, idx % WORLD_W, Math.floor(idx / WORLD_W))) return this.send(c.ws, { t: "storage", i: idx, items: { ...box } });
      if (c.flying) return this.fail(c, "flying");
      if (from !== undefined) { // straight between my vehicle next to the storehouse and the storehouse
        const v = isVehicleKind(from) ? this.parkedOf(c, from) : undefined;
        if (!v || Math.hypot(v.x - (idx % WORLD_W + 0.5), v.y - (Math.floor(idx / WORLD_W) + 0.5)) > 3) return;
        const cargo = (v.cargo ??= {});
        if (count > 0) {
          const m = Math.min(count, cargo[item] ?? 0, STORE_SIZE - loadOf(box));
          if (m < 1) return this.fail(c, "storeFull");
          cargo[item] = (cargo[item] ?? 0) - m;
          if (!cargo[item]) delete cargo[item];
          box[item] = (box[item] ?? 0) + m;
          this.add(c, "store", m);
          this.moved(c, { [item]: m }, "store");
        } else {
          const m = Math.min(-count, box[item] ?? 0, VEHICLE_ROOM[from as VehicleKind] - loadOf(cargo));
          if (m < 1) return this.fail(c, "vehicleFull");
          box[item] = (box[item] ?? 0) - m;
          if (!box[item]) delete box[item];
          cargo[item] = (cargo[item] ?? 0) + m;
          this.moved(c, { [item]: m }, from as VehicleKind);
        }
        this.sendVehicles();
      } else if (count > 0) {
        if (this.count(c, item) < count) return this.fail(c, "cantAfford");
        if (loadOf(box) + count > STORE_SIZE) return this.fail(c, "storeFull");
        this.take(c, { [item]: count });
        box[item] = (box[item] ?? 0) + count;
        this.add(c, "store", count);
        this.moved(c, { [item]: count }, "store");
      } else {
        const m = Math.min(-count, box[item] ?? 0);
        if (!m) return;
        if (!this.fits(c, { [item]: m })) return this.fail(c, "full");
        box[item] = (box[item] ?? 0) - m;
        if (!box[item]) delete box[item];
        this.give(c, { [item]: m });
        this.moved(c, { [item]: m }, "bag");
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
    this.moved(c, { [item]: m }, "gone");
    this.sendInv(c);
  }
  /** Tells the player that things were moved for them (the client shows it and plays a sound). */
  private moved(c: Conn, items: Inventory, into: VehicleKind | "store" | "bag" | "gone") {
    this.send(c.ws, { t: "moved", items, into });
  }

  // ---- flying ----
  private fly(c: Conn, on: boolean) {
    if (on === c.flying) return;
    if (on) return this.board(c, "plane"); // walks to the plane first if it stands elsewhere
    if (this.blocked(c.user.id, c.x, c.y)) return this.fail(c, "cantLand"); // over water, a fence, a tree…
    c.flying = false;
    c.x = Math.floor(c.x) + 0.5;
    c.y = Math.floor(c.y) + 0.5;
    this.park(c, "plane", c.x, c.y); // the plane stands here now, with what doesn't fit in the backpack
    this.stepAside(c);
    c.queue = [];
    this.sendQueue(c);
    if (c.route && !c.route.land) this.endRoute(c, "cancelled");
  }

  // ---- vehicles: they stand somewhere in the world; get in, get out, hitch the trailer ----
  private parkedAll() { return (this.data.parked ??= {}); }
  private parkedOf(c: Conn, kind: VehicleKind) { return this.parkedAll()[`${c.user.id}/${kind}`]; }
  private vehicleList(): ParkedVehicle[] {
    return Object.entries(this.parkedAll()).map(([k, v]) => {
      const [owner, kind] = k.split("/") as [string, VehicleKind];
      return { owner, kind, x: v.x, y: v.y, ...(v.cargo && Object.keys(v.cargo).length ? { cargo: { ...v.cargo } } : {}) };
    });
  }
  private sendVehicles() { this.dirty = true; this.broadcast({ t: "vehicles", list: this.vehicleList() }); }

  /** Leave vehicle `kind` standing at (x, y); what no longer fits in what I carry stays in it (biggest piles first). */
  private park(c: Conn, kind: VehicleKind, x: number, y: number) {
    const inv = this.inventory(c.user.id), cargo: Inventory = {};
    let over = loadOf(inv) - this.cap(c);
    for (const k of (Object.keys(inv) as ItemId[]).filter(takesRoom).sort((a, b) => (inv[b] ?? 0) - (inv[a] ?? 0))) {
      if (over <= 0) break;
      const m = Math.min(over, inv[k] ?? 0);
      if (m <= 0) continue;
      inv[k] = (inv[k] ?? 0) - m;
      cargo[k] = m;
      over -= m;
    }
    this.parkedAll()[`${c.user.id}/${kind}`] = { x: round(x), y: round(y), ...(Object.keys(cargo).length ? { cargo } : {}) };
    this.sendVehicles();
    this.sendInv(c);
  }
  /** Take vehicle `kind` (it is near): its load comes with me. */
  private unpark(c: Conn, kind: VehicleKind) {
    const v = this.parkedOf(c, kind);
    if (!v) return;
    delete this.parkedAll()[`${c.user.id}/${kind}`];
    if (v.cargo) this.give(c, v.cargo);
    this.sendVehicles();
    this.sendInv(c);
  }

  /** Get on the tractor / into the plane / hitch the trailer; if it stands further away, go there first. */
  private board(c: Conn, kind: VehicleKind) {
    if (this.count(c, kind) < 1) return;
    if (c.flying) return this.fail(c, "flying");
    if (kind === "tractor" && c.driving) return;
    if (kind === "trailer" && (c.hitched || !c.driving)) return;
    const v = this.parkedOf(c, kind);
    if (!v) return;
    if (Math.hypot(v.x - c.x, v.y - c.y) > 1.6) return this.goNear(c, Math.floor(v.x), Math.floor(v.y), () => this.board(c, kind), kind !== "trailer");
    if (kind === "trailer") { c.hitched = true; this.unpark(c, "trailer"); return; }
    if (kind === "plane") {
      this.leaveTractor(c); // the tractor (and trailer) stay here
      c.x = v.x; c.y = v.y;
      c.flying = true;
      this.unpark(c, "plane");
      c.queue = [];
      this.sendQueue(c);
      this.add(c, "fly");
      return;
    }
    if (!this.blocked(c.user.id, v.x, v.y)) { c.x = v.x; c.y = v.y; }
    c.driving = true;
    this.unpark(c, "tractor");
    // the trailer, if it stands right there, is hitched on at once
    const t = this.parkedOf(c, "trailer");
    if (t && Math.hypot(t.x - c.x, t.y - c.y) <= 1.6) { c.hitched = true; this.unpark(c, "trailer"); }
  }
  private leaveTractor(c: Conn) {
    if (!c.driving) return;
    this.unhitch(c);
    c.driving = false;
    this.park(c, "tractor", Math.floor(c.x) + 0.5, Math.floor(c.y) + 0.5);
    this.stepAside(c);
  }
  /** Getting out: the figure steps next to the vehicle (onto a free tile without another vehicle of mine). */
  private stepAside(c: Conn) {
    const taken = (x: number, y: number) => this.vehicleList().some((v) => v.owner === c.user.id && Math.floor(v.x) === Math.floor(x) && Math.floor(v.y) === Math.floor(y));
    const bx = Math.floor(c.x) + 0.5, by = Math.floor(c.y) + 0.5;
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const x = bx + dx, y = by + dy;
      if (!this.blocked(c.user.id, x, y) && !taken(x, y)) { c.x = x; c.y = y; return; }
    }
  }
  /** Leave the trailer standing behind the tractor (or right here). */
  private unhitch(c: Conn) {
    if (!c.hitched) return;
    c.hitched = false;
    const back = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: c.x + dx, y: c.y + dy }))
      .find((p) => !this.blocked(c.user.id, p.x, p.y)) ?? { x: c.x, y: c.y };
    this.park(c, "trailer", Math.floor(back.x) + 0.5, Math.floor(back.y) + 0.5);
  }
  /** Out of every vehicle (leaving the game): a plane comes down on the nearest land. */
  private getOut(c: Conn) {
    if (c.flying) {
      const spot = this.landSpot(c.x, c.y);
      c.x = spot.x; c.y = spot.y;
      this.fly(c, false);
    }
    this.leaveTractor(c);
  }
  /** The middle of the nearest tile one could stand on. */
  private landSpot(x0: number, y0: number) {
    const px = Math.floor(x0), py = Math.floor(y0);
    for (let r = 0; r < 60; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!this.blocked("", px + dx + 0.5, py + dy + 0.5)) return { x: px + dx + 0.5, y: py + dy + 0.5 };
      }
    }
    return SPAWN;
  }
  /** Bought or built a vehicle at the market: the tractor you get on, the others stand next to you. */
  private newVehicle(c: Conn, kind: VehicleKind) {
    if (kind === "tractor" && !c.flying) { c.driving = true; return; }
    if (kind === "trailer" && c.driving && !c.hitched) { c.hitched = true; return; }
    const spot = this.landSpot(c.x, c.y + 1);
    this.parkedAll()[`${c.user.id}/${kind}`] = { x: spot.x, y: spot.y };
    this.sendVehicles();
  }
  /** Every vehicle I own stands somewhere or carries me; ones from before vehicles stood anywhere are placed. */
  private checkVehicles(c: Conn) {
    let changed = false;
    for (const kind of VEHICLES) {
      const key = `${c.user.id}/${kind}`, owned = this.count(c, kind) > 0, v = this.parkedAll()[key];
      if (!owned && v) { delete this.parkedAll()[key]; changed = true; }
      if (owned && !v) {
        if (kind === "tractor") c.driving = true; // as before: on the tractor
        else if (kind === "trailer" && c.driving) c.hitched = true;
        else { const s = this.landSpot(c.x, c.y + 1); this.parkedAll()[key] = { x: s.x, y: s.y }; changed = true; }
      }
    }
    // (the trailer is checked after the tractor, so an old tractor owner gets theirs hitched)
    if (changed) this.sendVehicles();
  }
  /** Selling a vehicle at the market: it must be empty; if I sit in it, I get out first. */
  private sellVehicle(c: Conn, kind: VehicleKind): boolean {
    if (kind === "tractor") this.leaveTractor(c);
    if (kind === "trailer") this.unhitch(c);
    const v = this.parkedOf(c, kind);
    if (v?.cargo && loadOf(v.cargo) > 0) { this.fail(c, "notEmpty"); return false; }
    delete this.parkedAll()[`${c.user.id}/${kind}`];
    this.sendVehicles();
    return true;
  }
  /** Go next to tile (x, y) (onto it: `onto`), then do `then`; right away if already there. */
  private goNear(c: Conn, x: number, y: number, then: () => void, onto = false) {
    if (c.flying) return this.fail(c, "flying");
    c.queue = [];
    this.sendQueue(c);
    const path = planRoute(this.data.tiles, { x: Math.floor(c.x), y: Math.floor(c.y) }, x, y, !onto, (i) => this.passable(c.user.id, i));
        if (!path) return this.endRoute(c, "noPath");
    c.route = { path: [{ x: Math.floor(c.x), y: Math.floor(c.y) }, ...path], idx: 0, act: false, then };
    c.dx = c.dy = 0;
  }

  // ---- a full backpack spills into my vehicle standing nearby ----
  private static SPILL_RANGE = 8;
  private spillTargets(c: Conn) {
    return (["plane", "trailer"] as VehicleKind[]).map((k) => ({ k, v: this.parkedOf(c, k) }))
      .filter((x): x is { k: VehicleKind; v: NonNullable<typeof x.v> } => !!x.v && Math.hypot(x.v.x - c.x, x.v.y - c.y) <= World.SPILL_RANGE);
  }
  /** Room for `n` more things in my vehicles nearby? */
  private spillRoom(c: Conn, n: number) {
    const inv = this.inventory(c.user.id);
    const free = this.spillTargets(c).reduce((s, { k, v }) => s + VEHICLE_ROOM[k] - loadOf(v.cargo ?? {}), 0);
    return loadOf(inv) + n - this.cap(c) <= free;
  }
  /** Moves what no longer fits in what I carry into my vehicles nearby (what I just got first). */
  private spill(c: Conn, prefer: Inventory = {}) {
    const inv = this.inventory(c.user.id);
    let over = loadOf(inv) - this.cap(c);
    if (over <= 0) return;
    const order = (Object.keys(inv) as ItemId[]).filter(takesRoom).sort((a, b) => (prefer[b] ? 1 : 0) - (prefer[a] ? 1 : 0));
    for (const { k, v } of this.spillTargets(c)) {
      const cargo = (v.cargo ??= {}), moved: Inventory = {};
      for (const it of order) {
        const m = Math.min(over, inv[it] ?? 0, VEHICLE_ROOM[k] - loadOf(cargo));
        if (m <= 0) continue;
        inv[it] = (inv[it] ?? 0) - m;
        cargo[it] = (cargo[it] ?? 0) + m;
        moved[it] = m;
        over -= m;
      }
      if (Object.keys(moved).length) this.moved(c, moved, k);
      if (!Object.keys(cargo).length) delete v.cargo;
      if (over <= 0) break;
    }
    this.sendVehicles();
  }

  /** Everything from my backpack into my parked vehicle ("in"), or as much as fits out of it ("out"). */
  private cargoAll(c: Conn, kind: unknown, dir: unknown) {
    if (!isVehicleKind(kind) || !VEHICLE_ROOM[kind]) return;
    const v = this.parkedOf(c, kind);
    if (!v) return;
    if (Math.hypot(v.x - c.x, v.y - c.y) > 1.6) return this.goNear(c, Math.floor(v.x), Math.floor(v.y), () => this.cargoAll(c, kind, dir));
    const inv = this.inventory(c.user.id), cargo = (v.cargo ??= {}), moved: Inventory = {};
    const [from, to, room] = dir === "in"
      ? [inv, cargo, VEHICLE_ROOM[kind] - loadOf(cargo)]
      : [cargo, inv, this.cap(c) - loadOf(inv)];
    let left = room;
    for (const it of (Object.keys(from) as ItemId[]).filter(takesRoom).sort((a, b) => (from[b] ?? 0) - (from[a] ?? 0))) {
      const m = Math.min(left, from[it] ?? 0);
      if (m <= 0) continue;
      from[it] = (from[it] ?? 0) - m;
      if (!from[it] && from === cargo) delete from[it];
      to[it] = (to[it] ?? 0) + m;
      moved[it] = m;
      left -= m;
    }
    if (!Object.keys(cargo).length) delete v.cargo;
    if (!Object.keys(moved).length) return this.fail(c, dir === "in" ? (loadOf(inv) ? "vehicleFull" : "nothingToMove") : (loadOf(cargo) ? "full" : "nothingToMove"));
    this.moved(c, moved, dir === "in" ? kind : "bag");
    this.sendVehicles();
    this.sendInv(c);
  }

  /** My storehouse: everything from my backpack and from my vehicles standing next to it goes in (as far as it fits). */
  private storeAll(c: Conn, i: unknown) {
    const idx = Number(i);
    if (!Number.isInteger(idx) || idx < 0 || idx >= WORLD_W * WORLD_H || this.data.tiles[idx] !== TILE.STORE) return;
    if (this.data.builtBy[idx] !== c.user.id) return this.fail(c, "notYours");
    const sx = idx % WORLD_W, sy = Math.floor(idx / WORLD_W);
    if (!inReach(c.x, c.y, sx, sy)) return this.goNear(c, sx, sy, () => this.storeAll(c, idx));
    if (c.flying) return this.fail(c, "flying");
    const box = (this.data.stores[idx] ??= {}) as Inventory, moved: Inventory = {};
    const pour = (from: Inventory) => {
      for (const it of (Object.keys(from) as ItemId[]).filter(takesRoom)) {
        const m = Math.min(from[it] ?? 0, STORE_SIZE - loadOf(box));
        if (m <= 0) continue;
        from[it] = (from[it] ?? 0) - m;
        if (!from[it]) delete from[it];
        box[it] = (box[it] ?? 0) + m;
        moved[it] = (moved[it] ?? 0) + m;
      }
    };
    pour(this.inventory(c.user.id));
    for (const k of ["plane", "trailer"] as VehicleKind[]) {
      const v = this.parkedOf(c, k);
      if (v?.cargo && Math.hypot(v.x - (sx + 0.5), v.y - (sy + 0.5)) <= 3) { pour(v.cargo); if (!Object.keys(v.cargo).length) delete v.cargo; }
    }
    const n = loadOf(moved);
    if (!n) return this.fail(c, loadOf(box) >= STORE_SIZE ? "storeFull" : "nothingToMove");
    this.add(c, "store", n);
    this.moved(c, moved, "store");
    this.send(c.ws, { t: "storage", i: idx, items: { ...box } });
    this.sendVehicles();
    this.sendInv(c);
  }

  /** Loading my parked vehicle from my backpack (n > 0) or unloading it into the backpack (n < 0). */
  private cargo(c: Conn, kind: unknown, item: unknown, n: unknown) {
    if (!isVehicleKind(kind) || !isItem(item) || !takesRoom(item)) return;
    const v = this.parkedOf(c, kind);
    const count = Math.trunc(Number(n) || 0);
    if (!v || !count || Math.abs(count) > MAX_STACK) return;
    if (c.flying) return this.fail(c, "flying");
    if (Math.hypot(v.x - c.x, v.y - c.y) > 1.6) return this.fail(c, "tooFar");
    const cargo = (v.cargo ??= {});
    if (count > 0) {
      const m = Math.min(count, this.count(c, item), VEHICLE_ROOM[kind] - loadOf(cargo));
      if (m < 1) return this.fail(c, this.count(c, item) < 1 ? "cantAfford" : "vehicleFull");
      this.take(c, { [item]: m });
      cargo[item] = (cargo[item] ?? 0) + m;
      this.moved(c, { [item]: m }, kind);
    } else {
      const m = Math.min(-count, cargo[item] ?? 0, this.cap(c) - loadOf(this.inventory(c.user.id)));
      if (m < 1) return this.fail(c, "full");
      cargo[item] = (cargo[item] ?? 0) - m;
      if (!cargo[item]) delete cargo[item];
      this.give(c, { [item]: m });
      this.moved(c, { [item]: m }, "bag");
    }
    if (!Object.keys(cargo).length) delete v.cargo;
    this.sendVehicles();
    this.sendInv(c);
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
    const spot = this.landSpot(c.x, c.y);
    c.x = spot.x; c.y = spot.y;
    const inv = this.inventory(c.user.id);
    // the cargo that only fitted in the plane falls out, the biggest piles first
    let over = loadOf(inv) - this.cap(c);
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
    if (isVehicle(item)) { this.add(c, item); this.newVehicle(c, item); }
    this.sendInv(c);
  }

  private hasTractor(c: Conn) { return c.driving; }
  /** What I can carry right now (backpack, + trailer behind my tractor, + the plane I fly). */
  private cap(c: Conn) { return capacityOf({ trailer: c.driving && c.hitched, flying: c.flying }); }
  private fits(c: Conn, gives: Inventory, cost: Inventory = {}) { return fits(this.inventory(c.user.id), gives, cost, this.cap(c)); }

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
    if (opt.needs && !this.count(c, opt.needs)) return "needRod";
    if (!this.fits(c, opt.gives, opt.cost) && !this.spillRoom(c, loadOf(opt.gives) - loadOf(opt.cost))) return "full";
    if (opt.tile !== undefined && isSolid(opt.tile) && this.someoneOn(x, y)) return "inTheWay";
    if (opt.id === "fish") return this.fish(c, x, y);

    this.take(c, opt.cost);
    this.give(c, opt.gives);
    this.add(c, opt.id);
    this.spill(c, opt.gives);
    this.lucky(c, opt.id);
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
    if (r === "cantAfford" || r === "full" || r === "flying" || r === "needRod") c.queue = []; // the rest would fail the same way
  }

  private endRoute(c: Conn, reason: "arrived" | "blocked" | "noPath" | "cancelled") {
    const acting = c.route?.act;
    if (reason === "arrived" && c.route?.land && c.flying) this.fly(c, false); // flew to the spot: land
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
    this.stepAnimals(dt);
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
      id: c.user.id, name: c.user.name, x: round(c.x), y: round(c.y), ...(c.driving ? { tractor: true } : {}), ...(c.driving && c.hitched ? { trailer: true } : {}), ...(c.flying ? { flying: true } : {}),
      ...(c.level && c.level > 1 ? { level: c.level } : {}),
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
const isVehicleKind = (v: unknown): v is VehicleKind => typeof v === "string" && (VEHICLES as string[]).includes(v);
const isVehicle = (item: ItemId): item is VehicleKind => isVehicleKind(item);
