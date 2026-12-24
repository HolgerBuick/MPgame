// Animals (buying, feeding, collecting, following, roaming) and cooking in the kitchen.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  TILE, WORLD_H, WORLD_W, canAfford, inReach, isSolid, loadOf, ANIMALS, ANIMAL_KINDS, ANIMAL_ROAM, MAX_ANIMALS,
  RECIPES, animalEveryMs, treesNear, type Animal, type AnimalKind, type RecipeId, type Inventory, recipeCost,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { round } from "../util.js";
import { lucky } from "./rewards.js";
import { nearMarket } from "./market.js";

// ---- animals ----
export function animals(w: World): Animal[] { return (w.data.animals ??= []); }

export function sendAnimals(w: World) { w.dirty = true; w.animalsMoved = false; w.broadcast({ t: "animals", list: animals(w) }); }


/** Buy an animal at the market: it walks behind me until I tell it to stay. */
export function buyAnimal(w: World, c: Conn, kind: unknown) {
  if (typeof kind !== "string" || !(ANIMAL_KINDS as string[]).includes(kind)) return;
  const k = kind as AnimalKind, def = ANIMALS[k];
  if (c.flying) return w.fail(c, "flying");
  if (!nearMarket(w, c)) return w.fail(c, "farFromMarket");
  if (animals(w).filter((a) => a.owner === c.user.id).length >= MAX_ANIMALS) return w.fail(c, "tooManyAnimals");
  if (w.count(c, "coins") < def.buy) return w.fail(c, "cantAfford");
  w.take(c, { coins: def.buy });
  w.add(c, `buy:${k}`);
  const id = (w.data.nextAnimal ??= 1);
  w.data.nextAnimal++;
  animals(w).push({ id, owner: c.user.id, kind: k, x: round(c.x + 0.7), y: round(c.y + 0.7), readyAt: null, follow: true });
  w.sendInv(c);
  sendAnimals(w);
}


/** How long the animal takes where it is now (a pig is quicker near the woods). */
const everyMs = (w: World, a: Animal) =>
  animalEveryMs(a.kind, treesNear((x, y) => (x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H ? w.data.tiles[y * WORLD_W + x] : TILE.WATER), Math.floor(a.x), Math.floor(a.y)));

/** My animal: feed, collect, follow me, stay here, or sell. Feeding and collecting walk there first. */
export function animalCmd(w: World, c: Conn, id: number, what: unknown, retry = true) {
  const a = animals(w).find((x) => x.id === id && x.owner === c.user.id);
  if (!a) return;
  const def = ANIMALS[a.kind];
  if (what === "follow") { a.follow = true; delete a.hx; delete a.hy; return sendAnimals(w); }
  if (what === "stay") { a.follow = false; a.hx = Math.floor(a.x); a.hy = Math.floor(a.y); w.roam.delete(a.id); return sendAnimals(w); }
  if (what === "sell") {
    w.data.animals = animals(w).filter((x) => x !== a);
    w.give(c, { coins: def.sell });
    w.add(c, "sell");
    w.sendInv(c);
    return sendAnimals(w);
  }
  if (what !== "feed" && what !== "collect") return;
  const ax = Math.floor(a.x), ay = Math.floor(a.y);
  if (!inReach(c.x, c.y, ax, ay) || c.flying) {
    if (!retry) return w.fail(c, "tooFar");
    w.held.set(a.id, Date.now() + 20_000); // it waits for me
    return w.goNear(c, ax, ay, () => animalCmd(w, c, id, what, false)); // next to it is close enough
  }
  w.held.delete(a.id);
  const now = Date.now();
  if (what === "feed") {
    if (a.readyAt !== null) return; // already fed
    if (!canAfford(w.inventory(c.user.id), def.feed)) return w.fail(c, "needFeed");
    w.take(c, def.feed);
    a.readyAt = now + everyMs(w, a);
    w.add(c, "feed");
  } else {
    if (a.readyAt === null || now < a.readyAt) return w.fail(c, "notReady");
    const gives = { [def.product]: 1 } as Inventory;
    if (!w.fits(c, gives)) return w.fail(c, "full");
    w.give(c, gives);
    w.add(c, "collect");
    lucky(w, c, "collect");
    w.add(c, `collect:${a.kind}`);
    a.readyAt = null;
    if (canAfford(w.inventory(c.user.id), def.feed)) { // feed it again straight away
      w.take(c, def.feed);
      a.readyAt = now + everyMs(w, a);
      w.add(c, "feed");
    }
  }
  w.sendInv(c);
  sendAnimals(w);
}


/** Animals walk: behind their owner, or slowly around the spot where they stay (never through fences). */
export function stepAnimals(w: World, dt: number) {
  const now = Date.now();
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && !isSolid(w.data.tiles[y * WORLD_W + x]);
  for (const a of animals(w)) {
    if (a.follow) {
      const o = w.conns.get(a.owner);
      if (!o) continue;
      const d = Math.hypot(o.x - a.x, o.y - a.y);
      if (d > 25) { a.x = round(o.x + 0.8); a.y = round(o.y + 0.8); w.animalsMoved = true; continue; } // left far behind (a flight)
      if (d <= 1.2) continue;
      const v = Math.min(d - 1.2, Math.max(3, w.speed(o)) * (d > 3 ? 1.3 : 1) * dt);
      a.x = round(a.x + ((o.x - a.x) / d) * v);
      a.y = round(a.y + ((o.y - a.y) / d) * v);
      w.animalsMoved = true;
      continue;
    }
    if ((w.held.get(a.id) ?? 0) > now) continue;
    let r = w.roam.get(a.id);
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
      w.roam.set(a.id, r);
    }
    const d = Math.hypot(r.x - a.x, r.y - a.y), v = Math.min(d, 0.9 * dt);
    if (d > 0) { a.x = round(a.x + ((r.x - a.x) / d) * v); a.y = round(a.y + ((r.y - a.y) / d) * v); w.animalsMoved = true; }
  }
  if (w.animalsMoved && w.tick % 10 === 0) sendAnimals(w);
}


// ---- cooking in my kitchen ----
export function cook(w: World, c: Conn, i: unknown, recipe: unknown) {
  const idx = Number(i);
  if (!Number.isInteger(idx) || idx < 0 || idx >= WORLD_W * WORLD_H || w.data.tiles[idx] !== TILE.KITCHEN) return;
  if (typeof recipe !== "string" || !Object.hasOwn(RECIPES, recipe)) return;
  if (w.data.builtBy[idx] !== c.user.id) return w.fail(c, "notYours");
  const kx = idx % WORLD_W, ky = Math.floor(idx / WORLD_W);
  if (!inReach(c.x, c.y, kx, ky)) return w.goNear(c, kx, ky, () => cook(w, c, idx, recipe));
  if (c.flying) return w.fail(c, "flying");
  const r = RECIPES[recipe as RecipeId], cost = recipeCost(recipe, r.cost, w.data.built); // the windmill saves wheat
  if (!canAfford(w.inventory(c.user.id), cost)) return w.fail(c, "cantAfford");
  if (!w.fits(c, r.gives, cost)) return w.fail(c, "full");
  w.take(c, cost);
  w.give(c, r.gives);
  w.add(c, "cook");
  w.add(c, `cook:${recipe}`);
  w.sendInv(c);
  w.broadcast({ t: "cooked", i: idx, recipe: recipe as RecipeId });
}
