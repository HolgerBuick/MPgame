// World persistence. Today: one JSON file per world on disk.
// The WorldStore interface is the seam to swap in PostgreSQL / Firestore / object storage later.
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Animal, Inventory, Landmark, Order, Project, Visit, Offer } from "@mpgame/shared";

/**
 * The save format's version. When a change needs old saves to be converted, raise it and add a step to `migrate`
 * in manager.ts (old saves are converted when the server loads them; a backup from before is in data/backups).
 */
export const SAVE_VERSION = 4;

export interface SavedWorld {
  /** save format version (missing: from before versions were counted) */
  version?: number;
  id: string;
  code: string;
  name: string;
  owner: string;
  members: string[];
  /** every member's name as last seen here, so others can read who built something while they are away */
  names?: Record<string, string>;
  w: number;
  h: number;
  tiles: number[];
  /** growing crops by tile index */
  crops: Record<string, { type: string; at: number; wet?: boolean }>;
  /** items per user id (each world has its own inventories) */
  inventories: Record<string, Record<string, number>>;
  /** progress counters per user id (for goals) */
  stats: Record<string, Record<string, number>>;
  /** last known position per user id */
  positions: Record<string, { x: number; y: number }>;
  /** who built what: tile index -> player id */
  builtBy: Record<string, string>;
  /** saves before version 4 only: storehouse contents, tile index -> items (now everything is in `inventories`) */
  stores?: Record<string, Record<string, number>>;
  /** wooden buildings hit by a tractor: tile index -> hits */
  damage: Record<string, number>;
  /** what happened to a player's things while they were away */
  notices: Record<string, { k: "rammed" | "broken" | "hit" | "shotDown"; who: string; tile: number; x: number; y: number; at: number }[]>;
  /** hits on each player's plane */
  planeDamage?: Record<string, number>;
  /** vehicles nobody sits in: "userId/tractor" -> where it stands (cargo: saves before version 4 only) */
  parked?: Record<string, { x: number; y: number; h?: number; cargo?: Inventory }>;
  /** the market orders everyone can deliver, and the id the next one gets */
  orders?: Order[];
  nextOrder?: number;
  /** everybody's animals, and the id the next one gets */
  animals?: Animal[];
  nextAnimal?: number;
  /** the world project being built (missing until someone brings the first thing for the next one) */
  project?: Project;
  /** the finished world projects (missing: none yet) */
  built?: Landmark[];
  /** today's visit of the boat: what of its wish was brought (missing or an old day: nothing yet) */
  board?: Offer[];
  visit?: Visit;
  created: number;
}

export interface WorldStore {
  list(): Promise<SavedWorld[]>;
  save(world: SavedWorld): Promise<void>;
  delete(id: string): Promise<void>;
}

export class FileWorldStore implements WorldStore {
  constructor(private dir: string) {}

  async list(): Promise<SavedWorld[]> {
    await mkdir(this.dir, { recursive: true });
    const out: SavedWorld[] = [];
    for (const f of await readdir(this.dir)) {
      if (!f.endsWith(".json")) continue;
      try {
        out.push(JSON.parse(await readFile(join(this.dir, f), "utf8")));
      } catch (e) {
        console.error("Skipping unreadable world file", f, e);
      }
    }
    return out;
  }

  async save(world: SavedWorld): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    const file = join(this.dir, `${world.id}.json`);
    await writeFile(file + ".tmp", JSON.stringify(world)); // write-then-rename: no half-written saves
    await rename(file + ".tmp", file);
  }

  async delete(id: string): Promise<void> {
    if (!/^[\w-]+$/.test(id)) return; // never a path
    await rm(join(this.dir, `${id}.json`), { force: true });
  }
}
