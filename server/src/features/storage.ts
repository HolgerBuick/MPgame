// Throwing things away and taking down, with "undo" for both. (Storehouses, the trailer and the plane need no code here:
// they only add room to one's things, see World.cap.)
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import { UNDO_MS, WORLD_W, isItem, takesRoom, type Inventory, type ItemId, type ActionOption, type Crop, canAfford, isSolid } from "@mpgame/shared";
import type { Conn, World } from "../world.js";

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
  // put back, not rebuilt: the next new building counts again
  const st = w.stats(c.user.id);
  if (st.unbuilt) st.unbuilt = Math.max(0, st.unbuilt - back);
  if (short && !back) w.fail(c, "cantAfford");
  w.sendInv(c);
}

/** Tells the player that things were thrown away or taken back (the client shows it and plays a sound). */
export function tellMoved(w: World, c: Conn, items: Inventory, into: "bag" | "gone") {
  w.send(c.ws, { t: "moved", items, into });
}
