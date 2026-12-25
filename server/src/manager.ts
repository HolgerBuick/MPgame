// World manager: knows every world, starts one when somebody joins, saves and unloads it when empty.
import { randomBytes } from "node:crypto";
import { CROPS, HOME, PROJECT_BY_ID, TILE, WORLD_H, WORLD_W, isItem, stackLimit, type Project, type WorldInfo } from "@mpgame/shared";
import { SAVE_VERSION, type SavedWorld, type WorldStore } from "./store.js";
import { HOME_BOX, addIslands, generateWorld } from "./worldgen.js";
import { World } from "./world.js";
import type { User } from "./auth.js";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no look-alikes (0/O, 1/I)
const makeCode = () => Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");

/** How many worlds one account may own (each is a file on the server). */
export const MAX_OWN_WORLDS = 10;

export class WorldManager {
  private worlds = new Map<string, SavedWorld>(); // all known worlds (metadata + data)
  private running = new Map<string, World>(); // worlds with players online
  private autosave: NodeJS.Timeout;

  constructor(private store: WorldStore) {
    this.autosave = setInterval(() => void this.saveAll(false), 30_000);
  }

  async load() {
    for (const w of await this.store.list()) {
      w.crops ??= {}; // worlds saved by older versions lack these fields
      w.inventories ??= {};
      w.stats ??= {};
      w.builtBy ??= {};
      w.damage ??= {};
      w.notices ??= {};
      migrate(w);
      this.worlds.set(w.id, w);
    }
    console.log(`Loaded ${this.worlds.size} world(s)`);
  }

  private byCode(code: string) {
    code = code.trim().toUpperCase();
    for (const w of this.worlds.values()) if (w.code === code) return w;
    return undefined;
  }

  async create(owner: User, name: string): Promise<SavedWorld> {
    let code = makeCode();
    while (this.byCode(code)) code = makeCode();
    const id = randomBytes(8).toString("hex");
    const w: SavedWorld = {
      id, code, owner: owner.id, members: [owner.id],
      name: name.trim().slice(0, 32) || `${owner.name}'s world`,
      w: WORLD_W, h: WORLD_H, tiles: generateWorld(randomBytes(4).readUInt32LE()),
      crops: {}, inventories: {}, stats: {}, positions: {}, builtBy: {}, damage: {}, notices: {},
      created: Date.now(), version: SAVE_VERSION,
    };
    this.worlds.set(id, w);
    await this.store.save(w);
    return w;
  }

  info(w: SavedWorld): WorldInfo {
    return { id: w.id, code: w.code, name: w.name, owner: w.owner, players: this.running.get(w.id)?.online ?? 0 };
  }

  ownedBy(userId: string) { return [...this.worlds.values()].filter((w) => w.owner === userId).length; }

  listFor(user: User): WorldInfo[] {
    return [...this.worlds.values()].filter((w) => w.members.includes(user.id)).map((w) => this.info(w));
  }

  /** Returns the running World for a join code, starting it if needed. */
  open(code: string): World | undefined {
    const data = this.byCode(code);
    if (!data) return undefined;
    let run = this.running.get(data.id);
    if (!run) {
      run = new World(data, (w) => this.close(w));
      this.running.set(data.id, run);
    }
    return run;
  }

  /** Everything an admin sees about a world. */
  adminInfo(w: SavedWorld) {
    return { ...this.info(w), members: w.members, created: w.created };
  }
  all() { return [...this.worlds.values()]; }
  /** Is this player in any world right now? */
  isOnline(userId: string) { for (const w of this.running.values()) if (w.conns.has(userId)) return true; return false; }

  /** Deletes a world for good (players in it are sent back to the lobby). */
  async delete(id: string): Promise<boolean> {
    const w = this.worlds.get(id);
    if (!w) return false;
    this.worlds.delete(id); // first, so closing the running world does not save it again
    const run = this.running.get(id);
    this.running.delete(id);
    run?.kickAll("This world was deleted");
    await this.store.delete(id);
    return true;
  }

  /** A deleted account: remove it from every world (its worlds stay for the other players). */
  removeMember(userId: string) {
    for (const w of this.worlds.values()) {
      if (this.running.has(w.id)) this.running.get(w.id)!.kick(userId, "Account deleted");
      w.members = w.members.filter((m) => m !== userId);
      delete w.inventories[userId];
      delete w.stats[userId];
      delete w.positions[userId];
      if (w.names) delete w.names[userId];
      if (w.animals) w.animals = w.animals.filter((x) => x.owner !== userId);
      delete w.notices[userId];
      if (w.board) w.board = w.board.filter((o) => o.by !== userId);
      if (w.visit) w.visit.helpers = w.visit.helpers.filter((h) => h !== userId);
      for (const k of Object.keys(w.parked ?? {})) if (k.startsWith(`${userId}/`)) delete w.parked![k];
      void this.store.save(w).catch((e) => console.error("save failed", e));
    }
  }

  private close(w: World) {
    this.running.delete(w.data.id);
    if (!this.worlds.has(w.data.id)) return; // deleted meanwhile
    void this.store.save(w.snapshot()).catch((e) => console.error("save failed", e));
  }

  async saveAll(force: boolean) {
    for (const w of this.running.values()) {
      if (w.dirty || force) {
        w.dirty = false;
        await this.store.save(w.snapshot()).catch((e) => { w.dirty = true; console.error("save failed", e); });
      }
    }
  }

  async shutdown() {
    clearInterval(this.autosave);
    await this.saveAll(true);
  }
}

/** Old saves had tools and crafted items in the backpack; turn them back into materials (new rules build from materials directly). */
export function migrate(w: SavedWorld) {
  const refund: Record<string, Record<string, number>> = {
    hoe: { wood: 2, stone: 1 }, fence: { wood: 1 }, floor: { wood: 1 }, scarecrow: { wood: 2, wheat: 2 },
  };
  for (const inv of Object.values(w.inventories) as Record<string, number>[]) {
    for (const [old, gives] of Object.entries(refund)) {
      const n = inv[old];
      if (!n) continue;
      for (const [k, m] of Object.entries(gives)) inv[k] = (inv[k] ?? 0) + m * n;
      delete inv[old];
    }
    for (const k of Object.keys(inv)) if (!isItem(k)) delete inv[k];
    inv.coins ??= 10;
  }
  const renamed: Record<string, string> = { "plant:wheat": "sow:wheat", "plant:tree": "plantTree", "place:fence": "build:fence" };
  for (const st of Object.values(w.stats) as Record<string, number>[]) {
    for (const [o, n] of Object.entries(renamed)) if (st[o]) { st[n] = (st[n] ?? 0) + st[o]; delete st[o]; }
  }
  for (const [i, c] of Object.entries(w.crops)) if (!(c.type in CROPS)) delete w.crops[i];
  // Worlds from before iron existed: turn about every 7th rock into iron ore.
  if (!w.tiles.includes(TILE.ORE)) w.tiles.forEach((t, i) => { if (t === TILE.STONE && (i * 2654435761) % 7 === 0) w.tiles[i] = TILE.ORE; });
  // Worlds from before the far islands: the old map becomes the home island, the sea around it gets two more islands.
  if (w.w !== WORLD_W || w.h !== WORLD_H || w.tiles.length !== WORLD_W * WORLD_H) {
    const oldW = w.w, oldH = w.h;
    const move = (i: number | string) => { const n = Number(i); return (n / oldW | 0) + HOME_BOX.y < WORLD_H ? ((n / oldW | 0) + HOME_BOX.y) * WORLD_W + (n % oldW) + HOME_BOX.x : -1; };
    const moveKeys = <T>(o: Record<string, T>) => {
      const out: Record<string, T> = {};
      for (const [k, v] of Object.entries(o)) { const j = move(k); if (j >= 0) out[j] = v; }
      return out;
    };
    const tiles: number[] = new Array(WORLD_W * WORLD_H).fill(TILE.WATER);
    for (let y = 0; y < oldH; y++) for (let x = 0; x < oldW; x++) tiles[(y + HOME_BOX.y) * WORLD_W + x + HOME_BOX.x] = w.tiles[y * oldW + x];
    addIslands(tiles, parseInt(w.id.slice(0, 8), 16) || 1);
    w.tiles = tiles;
    w.crops = moveKeys(w.crops);
    w.builtBy = moveKeys(w.builtBy);
    if (w.stores) w.stores = moveKeys(w.stores);
    w.damage = moveKeys(w.damage);
    for (const p of Object.values(w.positions)) { p.x += HOME_BOX.x; p.y += HOME_BOX.y; }
    w.w = WORLD_W;
    w.h = WORLD_H;
  }
  // Worlds from before the market was a place: put one near the start, on the nearest free grass.
  if (!w.tiles.includes(TILE.MARKET)) {
    let best = -1, bestD = Infinity;
    w.tiles.forEach((t, i) => {
      const x = i % WORLD_W, y = Math.floor(i / WORLD_W), d = Math.hypot(x - (HOME.x + 2), y - (HOME.y - 2));
      if (t === TILE.GRASS && !w.crops[i] && d < bestD) { best = i; bestD = d; }
    });
    if (best >= 0) w.tiles[best] = TILE.MARKET;
  }
  // Version 3: several world projects. The old one was always the lighthouse; a finished one becomes a landmark.
  if ((w.version ?? 1) < 3 && w.project) {
    const p = w.project as Project;
    p.id ??= "lighthouse";
    if (p.stage >= PROJECT_BY_ID[p.id].stages.length) { (w.built ??= []).push({ id: p.id, site: p.site }); delete w.project; }
  }
  // Version 4: a player's things are all in one place. What lay in their storehouses and vehicles joins the rest
  // (storehouses, the trailer and the plane now only add room).
  if ((w.version ?? 1) < 4) {
    const into = (owner: string | undefined, items: Record<string, number> | undefined) => {
      if (!owner || !items) return;
      const inv = (w.inventories[owner] ??= {}) as Record<string, number>;
      for (const [k, n] of Object.entries(items)) if (isItem(k) && n > 0) inv[k] = Math.min(stackLimit(k), (inv[k] ?? 0) + n);
    };
    for (const [i, items] of Object.entries(w.stores ?? {})) into(w.builtBy[i], items);
    delete w.stores;
    for (const [key, v] of Object.entries(w.parked ?? {})) { into(key.split("/")[0], v.cargo as Record<string, number>); delete v.cargo; }
  }
  // Steps for later save versions go here, e.g. `if ((w.version ?? 1) < 5) { … }`.
  w.version = SAVE_VERSION;
}
