// Storehouses, throwing things away, and moving loads between backpack, vehicles and storehouses (a full backpack spills into a vehicle nearby).
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  MAX_STACK, TILE, UNDO_MS, WORLD_H, WORLD_W, inReach, isItem, VEHICLE_ROOM, type VehicleKind, STORE_SIZE, loadOf, takesRoom,
  type Inventory, type ItemId, type ActionOption, type Crop, canAfford, isSolid,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { isVehicleKind } from "../util.js";
import { parkedOf, sendVehicles } from "./vehicles.js";

// ---- storehouses: n > 0 puts things in, n < 0 takes them out, n = 0 only shows what is inside ----
export function store(w: World, c: Conn, i: unknown, item: unknown, n: unknown, from?: unknown) {
  const idx = Number(i);
  if (!Number.isInteger(idx) || idx < 0 || idx >= WORLD_W * WORLD_H || w.data.tiles[idx] !== TILE.STORE) return;
  if (w.data.builtBy[idx] !== c.user.id) return w.fail(c, "notYours");
  const box = (w.data.stores[idx] ??= {}) as Inventory;
  const count = Math.trunc(Number(n) || 0);
  if (count && isItem(item) && takesRoom(item) && Math.abs(count) <= MAX_STACK) {
    if (!inReach(c.x, c.y, idx % WORLD_W, Math.floor(idx / WORLD_W))) return w.send(c.ws, { t: "storage", i: idx, items: { ...box } });
    if (c.flying) return w.fail(c, "flying");
    if (from !== undefined) { // straight between my vehicle next to the storehouse and the storehouse
      const v = isVehicleKind(from) ? parkedOf(w, c, from) : undefined;
      if (!v || Math.hypot(v.x - (idx % WORLD_W + 0.5), v.y - (Math.floor(idx / WORLD_W) + 0.5)) > 3) return;
      const cargo = (v.cargo ??= {});
      if (count > 0) {
        const m = Math.min(count, cargo[item] ?? 0, STORE_SIZE - loadOf(box));
        if (m < 1) return w.fail(c, "storeFull");
        cargo[item] = (cargo[item] ?? 0) - m;
        if (!cargo[item]) delete cargo[item];
        box[item] = (box[item] ?? 0) + m;
        w.add(c, "store", m);
        tellMoved(w, c, { [item]: m }, "store");
      } else {
        const m = Math.min(-count, box[item] ?? 0, VEHICLE_ROOM[from as VehicleKind] - loadOf(cargo));
        if (m < 1) return w.fail(c, "vehicleFull");
        box[item] = (box[item] ?? 0) - m;
        if (!box[item]) delete box[item];
        cargo[item] = (cargo[item] ?? 0) + m;
        tellMoved(w, c, { [item]: m }, from as VehicleKind);
      }
      sendVehicles(w);
    } else if (count > 0) {
      if (w.count(c, item) < count) return w.fail(c, "cantAfford");
      if (loadOf(box) + count > STORE_SIZE) return w.fail(c, "storeFull");
      w.take(c, { [item]: count });
      box[item] = (box[item] ?? 0) + count;
      w.add(c, "store", count);
      tellMoved(w, c, { [item]: count }, "store");
    } else {
      const m = Math.min(-count, box[item] ?? 0);
      if (!m) return;
      if (!w.fits(c, { [item]: m })) return w.fail(c, "full");
      box[item] = (box[item] ?? 0) - m;
      if (!box[item]) delete box[item];
      w.give(c, { [item]: m });
      tellMoved(w, c, { [item]: m }, "bag");
    }
    w.sendInv(c);
  }
  if (!Object.keys(box).length) delete w.data.stores[idx];
  w.dirty = true;
  w.send(c.ws, { t: "storage", i: idx, items: { ...box } });
}

/** Throws things away (only things that take room: not coins, not vehicles). */
export function drop(w: World, c: Conn, item: unknown, n: unknown) {
  if (!isItem(item) || !takesRoom(item)) return;
  const m = Math.min(Math.floor(Number(n)) || 0, w.count(c, item));
  if (m < 1) return;
  w.take(c, { [item]: m });
  c.dropped = { items: { [item]: m }, at: Date.now() };
  tellMoved(w, c, { [item]: m }, "gone");
  w.sendInv(c);
}

/** Takes back what was thrown away last, if it was only just now and there is room for it. */
export function undrop(w: World, c: Conn) {
  const d = c.dropped;
  if (!d || Date.now() - d.at > UNDO_MS) return;
  if (!w.fits(c, d.items)) return w.fail(c, "full");
  c.dropped = undefined;
  w.give(c, d.items);
  tellMoved(w, c, d.items, "bag");
  w.sendInv(c);
}

/** Something taken down: the tile, what stood there (with its honey, if a beehive), and what it gave back. */
export interface Removed { i: number; tile: number; by?: string; crop?: Crop; after: number; gives: Inventory }

/** Remember a taking-down (before it happens) so it can be put back; the player is told and gets a button. */
export function noteRemoved(w: World, c: Conn, i: number, opt: ActionOption) {
  const now = Date.now();
  if (!c.removed || now - c.removed.at > UNDO_MS) c.removed = { at: now, list: [] };
  const r = c.removed;
  r.at = now;
  r.list.push({ i, tile: w.data.tiles[i], by: w.data.builtBy[i], crop: w.data.crops[i] as Crop | undefined, after: opt.tile ?? w.data.tiles[i], gives: opt.gives });
  if (r.list.length > 50) r.list.shift(); // a long swipe: the last fifty
  const gives: Inventory = {};
  for (const x of r.list) for (const [k, n] of Object.entries(x.gives) as [ItemId, number][]) gives[k] = (gives[k] ?? 0) + n;
  w.send(c.ws, { t: "removed", n: r.list.length, gives });
}

/**
 * Put back what was taken down last: each piece whose spot is still as it was left (nobody built there, nobody
 * stands in the way), as long as the materials it gave are still there to hand back. The newest first.
 */
export function unremove(w: World, c: Conn) {
  const r = c.removed;
  if (!r || Date.now() - r.at > UNDO_MS) return;
  c.removed = undefined;
  let back = 0, short = false;
  for (const x of [...r.list].reverse()) {
    if (w.data.tiles[x.i] !== x.after || w.data.crops[x.i] || w.data.builtBy[x.i]) continue;
    if (isSolid(x.tile) && w.someoneOn(x.i % WORLD_W, Math.floor(x.i / WORLD_W))) continue;
    if (!canAfford(w.inventory(c.user.id), x.gives)) { short = true; continue; }
    w.take(c, x.gives);
    w.setTile(x.i, x.tile, x.by ?? null);
    if (x.crop) w.setCrop(x.i, x.crop);
    back++;
  }
  if (short && !back) w.fail(c, "cantAfford");
  w.sendInv(c);
}

/** Tells the player that things were moved for them (the client shows it and plays a sound). */
export function tellMoved(w: World, c: Conn, items: Inventory, into: VehicleKind | "store" | "bag" | "gone") {
  w.send(c.ws, { t: "moved", items, into });
}

const SPILL_RANGE = 8;

export function spillTargets(w: World, c: Conn) {
  return (["plane", "trailer"] as VehicleKind[]).map((k) => ({ k, v: parkedOf(w, c, k) }))
    .filter((x): x is { k: VehicleKind; v: NonNullable<typeof x.v> } => !!x.v && Math.hypot(x.v.x - c.x, x.v.y - c.y) <= SPILL_RANGE);
}

/** Room for `n` more things in my vehicles nearby? */
export function spillRoom(w: World, c: Conn, n: number) {
  const inv = w.inventory(c.user.id);
  const free = spillTargets(w, c).reduce((s, { k, v }) => s + VEHICLE_ROOM[k] - loadOf(v.cargo ?? {}), 0);
  return loadOf(inv) + n - w.cap(c) <= free;
}

/** Moves what no longer fits in what I carry into my vehicles nearby (what I just got first). */
export function spill(w: World, c: Conn, prefer: Inventory = {}) {
  const inv = w.inventory(c.user.id);
  let over = loadOf(inv) - w.cap(c);
  if (over <= 0) return;
  const order = (Object.keys(inv) as ItemId[]).filter(takesRoom).sort((a, b) => (prefer[b] ? 1 : 0) - (prefer[a] ? 1 : 0));
  for (const { k, v } of spillTargets(w, c)) {
    const cargo = (v.cargo ??= {}), moved: Inventory = {};
    for (const it of order) {
      const m = Math.min(over, inv[it] ?? 0, VEHICLE_ROOM[k] - loadOf(cargo));
      if (m <= 0) continue;
      inv[it] = (inv[it] ?? 0) - m;
      cargo[it] = (cargo[it] ?? 0) + m;
      moved[it] = m;
      over -= m;
    }
    if (Object.keys(moved).length) tellMoved(w, c, moved, k);
    if (!Object.keys(cargo).length) delete v.cargo;
    if (over <= 0) break;
  }
  sendVehicles(w);
}

/** Everything from my backpack into my parked vehicle ("in"), or as much as fits out of it ("out"). */
export function cargoAll(w: World, c: Conn, kind: unknown, dir: unknown) {
  if (!isVehicleKind(kind) || !VEHICLE_ROOM[kind]) return;
  const v = parkedOf(w, c, kind);
  if (!v) return;
  if (Math.hypot(v.x - c.x, v.y - c.y) > 1.6) return w.goNear(c, Math.floor(v.x), Math.floor(v.y), () => cargoAll(w, c, kind, dir));
  const inv = w.inventory(c.user.id), cargo = (v.cargo ??= {}), moved: Inventory = {};
  const [from, to, room] = dir === "in"
    ? [inv, cargo, VEHICLE_ROOM[kind] - loadOf(cargo)]
    : [cargo, inv, w.cap(c) - loadOf(inv)];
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
  if (!Object.keys(moved).length) return w.fail(c, dir === "in" ? (loadOf(inv) ? "vehicleFull" : "nothingToMove") : (loadOf(cargo) ? "full" : "nothingToMove"));
  tellMoved(w, c, moved, dir === "in" ? kind : "bag");
  sendVehicles(w);
  w.sendInv(c);
}

/** My storehouse: everything from my backpack and from my vehicles standing next to it goes in (as far as it fits). */
export function storeAll(w: World, c: Conn, i: unknown) {
  const idx = Number(i);
  if (!Number.isInteger(idx) || idx < 0 || idx >= WORLD_W * WORLD_H || w.data.tiles[idx] !== TILE.STORE) return;
  if (w.data.builtBy[idx] !== c.user.id) return w.fail(c, "notYours");
  const sx = idx % WORLD_W, sy = Math.floor(idx / WORLD_W);
  if (!inReach(c.x, c.y, sx, sy)) return w.goNear(c, sx, sy, () => storeAll(w, c, idx));
  if (c.flying) return w.fail(c, "flying");
  const box = (w.data.stores[idx] ??= {}) as Inventory, moved: Inventory = {};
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
  pour(w.inventory(c.user.id));
  for (const k of ["plane", "trailer"] as VehicleKind[]) {
    const v = parkedOf(w, c, k);
    if (v?.cargo && Math.hypot(v.x - (sx + 0.5), v.y - (sy + 0.5)) <= 3) { pour(v.cargo); if (!Object.keys(v.cargo).length) delete v.cargo; }
  }
  const n = loadOf(moved);
  if (!n) return w.fail(c, loadOf(box) >= STORE_SIZE ? "storeFull" : "nothingToMove");
  w.add(c, "store", n);
  tellMoved(w, c, moved, "store");
  w.send(c.ws, { t: "storage", i: idx, items: { ...box } });
  sendVehicles(w);
  w.sendInv(c);
}

/** Loading my parked vehicle from my backpack (n > 0) or unloading it into the backpack (n < 0). */
export function cargo(w: World, c: Conn, kind: unknown, item: unknown, n: unknown) {
  if (!isVehicleKind(kind) || !isItem(item) || !takesRoom(item)) return;
  const v = parkedOf(w, c, kind);
  const count = Math.trunc(Number(n) || 0);
  if (!v || !count || Math.abs(count) > MAX_STACK) return;
  if (c.flying) return w.fail(c, "flying");
  if (Math.hypot(v.x - c.x, v.y - c.y) > 1.6) return w.fail(c, "tooFar");
  const cargo = (v.cargo ??= {});
  if (count > 0) {
    const m = Math.min(count, w.count(c, item), VEHICLE_ROOM[kind] - loadOf(cargo));
    if (m < 1) return w.fail(c, w.count(c, item) < 1 ? "cantAfford" : "vehicleFull");
    w.take(c, { [item]: m });
    cargo[item] = (cargo[item] ?? 0) + m;
    tellMoved(w, c, { [item]: m }, kind);
  } else {
    const m = Math.min(-count, cargo[item] ?? 0, w.cap(c) - loadOf(w.inventory(c.user.id)));
    if (m < 1) return w.fail(c, "full");
    cargo[item] = (cargo[item] ?? 0) - m;
    if (!cargo[item]) delete cargo[item];
    w.give(c, { [item]: m });
    tellMoved(w, c, { [item]: m }, "bag");
  }
  if (!Object.keys(cargo).length) delete v.cargo;
  sendVehicles(w);
  w.sendInv(c);
}
