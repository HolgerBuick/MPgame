// Vehicles standing in the world: getting in and out, the trailer, flying, driving and ramming.
// Functions of a running World (server/src/world.ts), split out by topic; `w` is the world.
import {
  AREA_ACTIONS, DRIVE_UNDER, TILE, WORLD_H, WORLD_W, HEAL_EVERY_MS, VEHICLES, type ParkedVehicle, type VehicleKind,
  RAM_EVERY_MS, RAM_HP, loadOf, takesRoom, type FailReason, type Inventory, type ItemId, LAND_MS, clearLine,
} from "@mpgame/shared";
import type { Conn, World } from "../world.js";
import { round, SPAWN } from "../util.js";

// ---- flying ----
export function fly(w: World, c: Conn, on: boolean) {
  if (on === c.flying || c.landing !== undefined) return;
  if (on) return board(w, c, "plane"); // walks to the plane first if it stands elsewhere
  if (w.blocked(c.user.id, c.x, c.y)) return w.fail(c, "cantLand"); // over water, a fence, a tree…
  // come down here: the plane glides to the middle of the tile and rolls out (stepLanding), then the pilot gets out
  c.landing = Date.now() + LAND_MS;
  c.landToward = c.route?.land ? c.route.toward : undefined;
  c.queue = [];
  w.sendQueue(c);
  if (c.route && !c.route.land) w.endRoute(c, "cancelled");
}

/** While the plane comes down: it slows to a stop in the middle of its tile; when down, the pilot gets out. */
export function stepLanding(w: World, c: Conn, dt: number) {
  const k = Math.min(1, dt * 5), x0 = c.x, y0 = c.y;
  c.x += (Math.floor(c.x) + 0.5 - c.x) * k; // stays inside its tile, which it can stand on (checked in fly)
  c.y += (Math.floor(c.y) + 0.5 - c.y) * k;
  c.vx = (c.x - x0) / dt; c.vy = (c.y - y0) / dt;
  if (Date.now() >= (c.landing ?? 0)) touchDown(w, c, true);
}

/** Down: the plane stands here now (with what doesn't fit in the backpack), the pilot gets out (walks or hops). */
function touchDown(w: World, c: Conn, walk: boolean) {
  const toward = c.landToward;
  c.landing = c.landToward = undefined;
  c.flying = false;
  c.vx = c.vy = 0;
  c.x = Math.floor(c.x) + 0.5;
  c.y = Math.floor(c.y) + 0.5;
  park(w, c, "plane", c.x, c.y);
  c.queue = [];
  w.sendQueue(c);
  getOff(w, c, walk, toward);
}

// ---- vehicles: they stand somewhere in the world; get in, get out, hitch the trailer ----
export function parkedAll(w: World) { return (w.data.parked ??= {}); }

export function parkedOf(w: World, c: Conn, kind: VehicleKind) { return parkedAll(w)[`${c.user.id}/${kind}`]; }

export function vehicleList(w: World): ParkedVehicle[] {
  return Object.entries(parkedAll(w)).map(([k, v]) => {
    const [owner, kind] = k.split("/") as [string, VehicleKind];
    return { owner, kind, x: v.x, y: v.y, ...(v.h !== undefined ? { h: v.h } : {}), ...(v.cargo && Object.keys(v.cargo).length ? { cargo: { ...v.cargo } } : {}) };
  });
}

export function sendVehicles(w: World) { w.dirty = true; w.broadcast({ t: "vehicles", list: vehicleList(w) }); }

/**
 * Leave vehicle `kind` standing at (x, y), pointing `h`; what no longer fits in what I carry stays in it (biggest
 * piles first).
 */
export function park(w: World, c: Conn, kind: VehicleKind, x: number, y: number, h = c.heading) {
  const inv = w.inventory(c.user.id), cargo: Inventory = {};
  let over = loadOf(inv) - w.cap(c);
  for (const k of (Object.keys(inv) as ItemId[]).filter(takesRoom).sort((a, b) => (inv[b] ?? 0) - (inv[a] ?? 0))) {
    if (over <= 0) break;
    const m = Math.min(over, inv[k] ?? 0);
    if (m <= 0) continue;
    inv[k] = (inv[k] ?? 0) - m;
    cargo[k] = m;
    over -= m;
  }
  parkedAll(w)[`${c.user.id}/${kind}`] = { x: round(x), y: round(y), h: round(h), ...(Object.keys(cargo).length ? { cargo } : {}) };
  sendVehicles(w);
  w.sendInv(c);
}

/** Take vehicle `kind` (it is near): its load comes with me. */
export function unpark(w: World, c: Conn, kind: VehicleKind) {
  const v = parkedOf(w, c, kind);
  if (!v) return;
  delete parkedAll(w)[`${c.user.id}/${kind}`];
  if (v.cargo) w.give(c, v.cargo);
  sendVehicles(w);
  w.sendInv(c);
}

/**
 * Get on the tractor / into the plane / hitch the trailer. One walks (or drives) right up to the vehicle and gets in
 * where it stands, instead of jumping into it; `walked`: already went there (then a small last gap is fine).
 */
export function board(w: World, c: Conn, kind: VehicleKind, walked = false) {
  if (w.count(c, kind) < 1) return;
  if (c.flying) return w.fail(c, "flying");
  if (kind === "tractor" && c.driving) return;
  if (kind === "trailer" && (c.hitched || !c.driving)) return;
  const v = parkedOf(w, c, kind);
  if (!v) return;
  const d = Math.hypot(v.x - c.x, v.y - c.y), again = () => board(w, c, kind, true);
  if (kind === "trailer") { // back up next to it and hitch it on
    if (d > 1.6) return walked ? undefined : w.goNear(c, Math.floor(v.x), Math.floor(v.y), again);
    c.hitched = true;
    unpark(w, c, "trailer");
    return;
  }
  if (d > 0.05 && !walked) return w.goNear(c, Math.floor(v.x), Math.floor(v.y), again, true, { x: v.x, y: v.y });
  if (d > 1.6) return; // couldn't get there after all
  c.vx = c.vy = 0;
  if (v.h !== undefined) c.heading = v.h; // it drives off the way it stood
  if (kind === "plane") {
    leaveTractor(w, c, "stay"); // the tractor (and trailer) stay here
    c.x = v.x; c.y = v.y;
    c.flying = true;
    unpark(w, c, "plane");
    c.queue = [];
    w.sendQueue(c);
    w.add(c, "fly");
    return;
  }
  if (!w.blocked(c.user.id, v.x, v.y)) { c.x = v.x; c.y = v.y; }
  c.driving = true;
  unpark(w, c, "tractor");
  // the trailer, if it stands right there, is hitched on at once
  const t = parkedOf(w, c, "trailer");
  if (t && Math.hypot(t.x - c.x, t.y - c.y) <= 1.6) { c.hitched = true; unpark(w, c, "trailer"); }
}

/**
 * Get off the tractor: it stays exactly where it stands, pointing the way it drove. "walk": the farmer climbs down
 * and walks a step aside; "jump": stands beside it at once (leaving the game); "stay": stays (gets into the plane).
 */
export function leaveTractor(w: World, c: Conn, how: "walk" | "jump" | "stay" = "walk") {
  if (!c.driving) return;
  unhitch(w, c);
  c.driving = false;
  c.vx = c.vy = 0;
  park(w, c, "tractor", c.x, c.y);
  if (how !== "stay") getOff(w, c, how === "walk");
}

/**
 * Getting out: the figure goes one step to the side of the vehicle – to its left first, as a driver climbs out, or
 * toward `toward` (where the player tapped) – onto a free spot without another vehicle of mine. `walk`: it walks
 * there (one sees it climb out), else it stands there at once.
 */
export function getOff(w: World, c: Conn, walk: boolean, toward?: { x: number; y: number }) {
  const mine = vehicleList(w).filter((v) => v.owner === c.user.id);
  const free = (x: number, y: number) => !w.blocked(c.user.id, x, y) && !mine.some((v) => Math.hypot(v.x - x, v.y - y) < 0.8);
  const pass = (i: number) => w.passable(c.user.id, i);
  const h = c.heading, q = Math.PI / 4;
  let dirs = [h - 2 * q, h + 2 * q, h + 4 * q, h, h - 3 * q, h + 3 * q, h - q, h + q];
  if (toward && Math.hypot(toward.x - c.x, toward.y - c.y) > 0.5) { // the side closest to where one wanted to go
    const t = Math.atan2(toward.y - c.y, toward.x - c.x), off = (a: number) => Math.abs(Math.atan2(Math.sin(a - t), Math.cos(a - t)));
    dirs = dirs.sort((a, b) => off(a) - off(b));
  }
  for (const a of dirs) {
    const x = c.x + Math.cos(a), y = c.y + Math.sin(a);
    if (!free(x, y) || !clearLine(pass, c.x, c.y, x, y)) continue;
    if (walk) c.route = { path: [{ x: round(x), y: round(y) }], idx: 0, act: false };
    else { c.x = round(x); c.y = round(y); }
    return;
  }
  // cramped: the nearest free tile around (as before vehicles had a direction)
  const bx = Math.floor(c.x) + 0.5, by = Math.floor(c.y) + 0.5;
  for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    if (free(bx + dx, by + dy)) { c.x = bx + dx; c.y = by + dy; return; }
  }
}

/** Leave the trailer standing where it is pulled: right behind the tractor (or else beside it). */
export function unhitch(w: World, c: Conn) {
  if (!c.hitched) return;
  c.hitched = false;
  const h = c.heading;
  const back = [{ x: c.x - Math.cos(h) * 0.8, y: c.y - Math.sin(h) * 0.8 },
    ...[[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: Math.floor(c.x) + 0.5 + dx, y: Math.floor(c.y) + 0.5 + dy }))]
    .find((p) => !w.blocked(c.user.id, p.x, p.y)) ?? { x: c.x, y: c.y };
  park(w, c, "trailer", back.x, back.y, h);
}

/** Out of every vehicle at once (leaving the game): a plane comes down on the nearest land. */
export function getOut(w: World, c: Conn) {
  if (c.flying) {
    if (c.landing === undefined) { const spot = landSpot(w, c.x, c.y); c.x = spot.x; c.y = spot.y; }
    touchDown(w, c, false);
  }
  leaveTractor(w, c, "jump");
}

/** The middle of the nearest tile one could stand on. */
export function landSpot(w: World, x0: number, y0: number) {
  const px = Math.floor(x0), py = Math.floor(y0);
  for (let r = 0; r < 60; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (!w.blocked("", px + dx + 0.5, py + dy + 0.5)) return { x: px + dx + 0.5, y: py + dy + 0.5 };
    }
  }
  return SPAWN;
}

/** Bought or built a vehicle at the market: the tractor you get on, the others stand next to you. */
export function newVehicle(w: World, c: Conn, kind: VehicleKind) {
  if (kind === "tractor" && !c.flying) { c.driving = true; return; }
  if (kind === "trailer" && c.driving && !c.hitched) { c.hitched = true; return; }
  const spot = landSpot(w, c.x, c.y + 1);
  parkedAll(w)[`${c.user.id}/${kind}`] = { x: spot.x, y: spot.y };
  sendVehicles(w);
}

/** Every vehicle I own stands somewhere or carries me; ones from before vehicles stood anywhere are placed. */
export function checkVehicles(w: World, c: Conn) {
  let changed = false;
  for (const kind of VEHICLES) {
    const key = `${c.user.id}/${kind}`, owned = w.count(c, kind) > 0, v = parkedAll(w)[key];
    if (!owned && v) { delete parkedAll(w)[key]; changed = true; }
    if (owned && !v) {
      if (kind === "tractor") c.driving = true; // as before: on the tractor
      else if (kind === "trailer" && c.driving) c.hitched = true;
      else { const s = landSpot(w, c.x, c.y + 1); parkedAll(w)[key] = { x: s.x, y: s.y }; changed = true; }
    }
  }
  // (the trailer is checked after the tractor, so an old tractor owner gets theirs hitched)
  if (changed) sendVehicles(w);
}

/** Selling a vehicle at the market: it must be empty; if I sit in it, I get out first. */
export function sellVehicle(w: World, c: Conn, kind: VehicleKind): boolean {
  if (kind === "tractor") leaveTractor(w, c);
  if (kind === "trailer") unhitch(w, c);
  const v = parkedOf(w, c, kind);
  if (v?.cargo && loadOf(v.cargo) > 0) { w.fail(c, "notEmpty"); return false; }
  delete parkedAll(w)[`${c.user.id}/${kind}`];
  sendVehicles(w);
  return true;
}

// ---- ramming: a tractor breaking someone else's wooden building ----
export function ram(w: World, c: Conn, i: number) {
  const owner = w.data.builtBy[i], hp = RAM_HP[w.data.tiles[i]];
  if (!hp || !owner || owner === c.user.id) return;
  const now = Date.now();
  if (now - c.ramAt < RAM_EVERY_MS) return;
  c.ramAt = now;
  const hits = (w.data.damage[i] ?? 0) + 1, tile = w.data.tiles[i];
  const x = i % WORLD_W, y = Math.floor(i / WORLD_W);
  w.add(c, "ram");
  if (hits >= hp) {
    w.setTile(i, TILE.GRASS, null);
    w.tell(owner, { k: "broken", who: c.user.name, tile, x, y, at: now });
    w.add(c, "break");
    w.sendInv(c);
  } else {
    w.data.damage[i] = hits;
    w.dirty = true;
    w.broadcast({ t: "damage", i, hits });
    if (hits === 1) w.tell(owner, { k: "rammed", who: c.user.name, tile, x, y, at: now });
  }
}

/** Damaged wooden buildings slowly get repaired. */
export function heal(w: World) {
  if (Date.now() - w.lastHeal < HEAL_EVERY_MS) return;
  w.lastHeal = Date.now();
  for (const [k, hits] of Object.entries(w.data.planeDamage ?? {})) { // planes get repaired too
    if (hits <= 1) delete w.data.planeDamage![k]; else w.data.planeDamage![k] = hits - 1;
  }
  for (const [k, hits] of Object.entries(w.data.damage)) {
    const i = Number(k);
    if (hits <= 1) delete w.data.damage[k]; else w.data.damage[k] = hits - 1;
    w.broadcast({ t: "damage", i, hits: Math.max(0, hits - 1) });
    w.dirty = true;
  }
}

/** Pushing a tractor against something: ram it (when it is someone else's wooden building). */
export function pushAgainst(w: World, c: Conn) {
  if (c.flying || !w.hasTractor(c) || (!c.dx && !c.dy)) return;
  const ahead = 0.3 + 0.15; // a little past the edge of the tractor
  const tx = Math.floor(c.x + Math.sign(c.dx) * ahead), ty = Math.floor(c.y + Math.sign(c.dy) * ahead);
  for (const [x, y] of [[tx, Math.floor(c.y)], [Math.floor(c.x), ty], [tx, ty]]) {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
    const i = y * WORLD_W + x;
    if (RAM_HP[w.data.tiles[i]] && w.data.builtBy[i] && w.data.builtBy[i] !== c.user.id) return ram(w, c, i);
  }
}

/** Tractor: work the tiles it drives over (each time it reaches a new tile). */
export function drive(w: World, c: Conn) {
  const px = Math.floor(c.x), py = Math.floor(c.y), here = py * WORLD_W + px;
  if (here === c.workedFrom || !w.hasTractor(c) || c.flying) return;
  c.workedFrom = here;
  let done = false, why: FailReason | null = null;
  const tryAct = (x: number, y: number, id: string) => {
    if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
    const r = w.act(c, x, y, id, false);
    if (r === null) done = true; else if (r === "cantAfford" || r === "full") why = r;
  };
  const imp = c.implement;
  for (let y = py - 1; y <= py + 1; y++) for (let x = px - 1; x <= px + 1; x++) {
    tryAct(x, y, "harvest");
    if (imp && imp !== "harvest" && AREA_ACTIONS.has(imp)) tryAct(x, y, imp);
  }
  if (imp && DRIVE_UNDER.has(imp)) tryAct(px, py, imp);
  if (done) w.sendInv(c);
  if (why && !c.toldFail) { c.toldFail = true; w.fail(c, why); }
  if (done && !why) c.toldFail = false;
}
