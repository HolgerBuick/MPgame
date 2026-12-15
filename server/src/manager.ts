// World manager: knows every world, starts one when somebody joins, saves and unloads it when empty.
import { randomBytes } from "node:crypto";
import { WORLD_H, WORLD_W, type WorldInfo } from "@mpgame/shared";
import type { SavedWorld, WorldStore } from "./store.js";
import { generateWorld } from "./worldgen.js";
import { World } from "./world.js";
import type { User } from "./auth.js";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no look-alikes (0/O, 1/I)
const makeCode = () => Array.from(randomBytes(6), (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");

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
      crops: {}, inventories: {}, stats: {}, positions: {}, created: Date.now(),
    };
    this.worlds.set(id, w);
    await this.store.save(w);
    return w;
  }

  info(w: SavedWorld): WorldInfo {
    return { id: w.id, code: w.code, name: w.name, owner: w.owner, players: this.running.get(w.id)?.online ?? 0 };
  }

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

  private close(w: World) {
    this.running.delete(w.data.id);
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
