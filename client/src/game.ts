import Phaser from "phaser";
import {
  CROPS, REACH, WORLD_H, WORLD_W, actionFor, isSolid,
  type ClientMsg, type Crop, type Inventory, type ItemId, type PlayerState, type ServerMsg, type Stats,
} from "@mpgame/shared";
import { makeTileTexture } from "./tiles";
import { t } from "./i18n";

const T = 32; // pixels per tile on screen

export interface GameHandle {
  destroy(): void;
  /** Select the item used by taps (null = bare hands). */
  setItem(item: ItemId | null): void;
  craft(id: string): void;
  /** Make the camera follow the figure again. */
  recenter(): void;
}

interface Callbacks {
  onInfo(text: string): void;
  onInv(items: Inventory, stats: Stats): void;
  onToast(text: string): void;
  onFollow(following: boolean): void;
  onClose(reason: string): void;
}

type Tile = { x: number; y: number };
interface Route { path: Tile[]; idx: number; then: { x: number; y: number; item: ItemId | null } | null; checkAt: number; checkPos: Tile }

/** Shortest walkable path (8 directions, no corner cutting) from `start` to the first tile where `goal` is true. */
function findPath(tiles: number[], start: Tile, goal: (x: number, y: number) => boolean): Tile[] | null {
  const prev = new Int32Array(WORLD_W * WORLD_H).fill(-2);
  const si = start.y * WORLD_W + start.x;
  prev[si] = -1;
  const queue = [si];
  const free = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && !isSolid(tiles[y * WORLD_W + x]);
  for (let qi = 0; qi < queue.length; qi++) {
    const i = queue[qi], x = i % WORLD_W, y = (i / WORLD_W) | 0;
    if (goal(x, y)) {
      const path: Tile[] = [];
      for (let j = i; j !== si; j = prev[j]) path.push({ x: j % WORLD_W, y: (j / WORLD_W) | 0 });
      return path.reverse();
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy;
      if (!free(nx, ny)) continue;
      if (dx && dy && !(free(x + dx, y) && free(x, y + dy))) continue; // no squeezing past corners
      const j = ny * WORLD_W + nx;
      if (prev[j] !== -2) continue;
      prev[j] = i;
      queue.push(j);
    }
  }
  return null;
}

/** Why using `item` on a tile does nothing (null = no explanation needed, e.g. plain walking). */
function explain(item: ItemId | null, tile: number, crop: Crop | undefined, now: number): string | null {
  if (crop) {
    const left = Math.max(1, Math.ceil((CROPS[crop.type].growMs - (now - crop.at)) / 1000));
    return crop.type === "tree" ? t("treeGrowing", left) : t("growing", left);
  }
  if (item === "hoe") return t("hoeOnGrass");
  if (item === "seeds") return t("seedsOnSoil");
  if (item === "sapling") return t("saplingOnGrass");
  if (item === "fence" || item === "floor" || item === "scarecrow") return t("placeOnGrass");
  return null;
}

export function startGame(parent: HTMLElement, token: string, code: string, cb: Callbacks): GameHandle {
  let ws: WebSocket | null = null;
  let you = "";
  let tiles: number[] = [];
  let selectedItem: ItemId | null = null;
  const crops = new Map<number, Crop>();
  let timeOffset = 0; // server time minus local time
  let flash: { x: number; y: number; until: number; ok: boolean } | null = null;
  let nextCropDraw = 0;
  let sentDir = { x: 9, y: 9 };
  let lastSend = 0;
  let route: Route | null = null;
  let following = true;
  // Pressing within GRAB tiles of the figure and dragging makes it walk toward the finger.
  const GRAB = 1.4;
  let dragPtr: Phaser.Input.Pointer | null = null;
  // Any other press: a tap (act / walk there), or, once it moves, panning the landscape.
  let press: { ptr: Phaser.Input.Pointer; x: number; y: number; lastX: number; lastY: number; t: number; panning: boolean } | null = null;
  // Two fingers on the landscape: pinch to zoom.
  let pinch: { a: Phaser.Input.Pointer; b: Phaser.Input.Pointer; dist: number; zoom: number } | null = null;
  const MIN_ZOOM = 0.5, MAX_ZOOM = 2.5;
  let zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Number(localStorage.getItem("zoom")) || 1));
  const players = new Map<string, { target: PlayerState; sprite: Phaser.GameObjects.Arc; label: Phaser.GameObjects.Text }>();
  let layer: Phaser.Tilemaps.TilemapLayer | null = null;
  let scene: MainScene | null = null;
  let closed = false;

  const send = (m: ClientMsg) => ws?.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m));
  const serverNow = () => Date.now() + timeOffset;

  class MainScene extends Phaser.Scene {
    keys!: Record<string, Phaser.Input.Keyboard.Key>;
    overlay!: Phaser.GameObjects.Graphics;
    cropsG!: Phaser.GameObjects.Graphics;

    create() {
      scene = this;
      makeTileTexture(this, T);
      this.cameras.main.setBackgroundColor(0x1d4f9a); // open sea around the island
      this.keys = this.input.keyboard!.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as Record<string, Phaser.Input.Keyboard.Key>;
      this.cropsG = this.add.graphics().setDepth(1);
      this.overlay = this.add.graphics().setDepth(5);

      this.cameras.main.setZoom(zoom);
      this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
        const me = players.get(you);
        const w = this.cameras.main.getWorldPoint(p.x, p.y);
        const grab = Math.max(GRAB * T, 36 / this.cameras.main.zoom); // at least ~36 screen pixels
        if (press && !pinch && press.ptr.id !== p.id) {
          // second finger: the first one is no longer a tap or a pan, both now pinch
          pinch = { a: press.ptr, b: p, dist: Math.max(1, Math.hypot(p.x - press.ptr.x, p.y - press.ptr.y)), zoom: this.cameras.main.zoom };
          press = null;
        } else if (me && !dragPtr && !pinch && Math.hypot(w.x - me.sprite.x, w.y - me.sprite.y) <= grab) {
          dragPtr = p;
          route = null;
        } else if (!press && !pinch) {
          press = { ptr: p, x: p.x, y: p.y, lastX: p.x, lastY: p.y, t: performance.now(), panning: false };
        }
      });
      this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
        if (pinch && (p.id === pinch.a.id || p.id === pinch.b.id)) {
          const { a, b } = pinch;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, pinch.zoom * (d / pinch.dist));
          return;
        }
        if (!press || press.ptr.id !== p.id || !p.isDown) return;
        if (!press.panning && Math.hypot(p.x - press.x, p.y - press.y) > 10) {
          press.panning = true;
          setFollow(false);
        }
        if (press.panning) {
          const cam = this.cameras.main;
          cam.scrollX -= (p.x - press.lastX) / cam.zoom;
          cam.scrollY -= (p.y - press.lastY) / cam.zoom;
        }
        press.lastX = p.x;
        press.lastY = p.y;
      });
      const release = (p: Phaser.Input.Pointer) => {
        if (dragPtr?.id === p.id) dragPtr = null;
        if (pinch && (p.id === pinch.a.id || p.id === pinch.b.id)) {
          pinch = null; // the other finger is ignored until lifted
          localStorage.setItem("zoom", String(this.cameras.main.zoom));
        }
        if (press && press.ptr.id === p.id) {
          const wasTap = !press.panning && performance.now() - press.t < 600;
          press = null;
          if (wasTap) {
            const w = this.cameras.main.getWorldPoint(p.x, p.y);
            onTap(Math.floor(w.x / T), Math.floor(w.y / T));
          }
        }
      };
      this.input.on("pointerup", release);
      this.input.on("pointerupoutside", release);
      // Mouse wheel zooms (desktop).
      this.input.on("wheel", (p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
        zoomAt(p.x, p.y, this.cameras.main.zoom * (dy > 0 ? 0.9 : 1.1));
        localStorage.setItem("zoom", String(this.cameras.main.zoom));
      });

      // Keep the canvas and camera matching the screen, also after turning the phone.
      this.scale.on("resize", (size: Phaser.Structs.Size) => this.cameras.main.setSize(size.width, size.height));

      const proto = location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${location.host}/ws?token=${encodeURIComponent(token)}&code=${encodeURIComponent(code)}`);
      ws.onmessage = (ev) => this.onMessage(JSON.parse(ev.data) as ServerMsg);
      ws.onclose = (ev) => { if (!closed) cb.onClose(ev.reason || "Disconnected"); };
    }

    onMessage(m: ServerMsg) {
      if (m.t === "welcome") {
        you = m.you;
        tiles = m.world.tiles;
        timeOffset = m.now - Date.now();
        crops.clear();
        for (const c of m.crops) crops.set(c.i, { type: c.type, at: c.at });
        const rows: number[][] = [];
        for (let y = 0; y < WORLD_H; y++) rows.push(tiles.slice(y * WORLD_W, (y + 1) * WORLD_W));
        const map = this.make.tilemap({ data: rows, tileWidth: T, tileHeight: T });
        layer = map.createLayer(0, map.addTilesetImage("tiles", "tiles", T, T, 1, 2)!, 0, 0)!.setDepth(0);
        this.cameras.main.setBounds(-2 * T, -2 * T, (WORLD_W + 4) * T, (WORLD_H + 4) * T);
        cb.onInfo(`${m.world.name} · ${t("code")} ${m.world.code}`);
        cb.onInv(m.inv, m.stats);
      } else if (m.t === "inv") {
        cb.onInv(m.items, m.stats);
      } else if (m.t === "crop") {
        if (m.crop) crops.set(m.i, m.crop); else crops.delete(m.i);
        nextCropDraw = 0;
      } else if (m.t === "tile") {
        tiles[m.y * WORLD_W + m.x] = m.tile;
        layer?.putTileAt(m.tile, m.x, m.y);
      } else if (m.t === "state") {
        const seen = new Set<string>();
        for (const p of m.players) {
          seen.add(p.id);
          let e = players.get(p.id);
          if (!e) {
            const mine = p.id === you;
            const sprite = this.add.circle(p.x * T, p.y * T, T * 0.35, mine ? 0xffd34d : 0xff6f6f).setStrokeStyle(2, 0x000000).setDepth(2);
            const label = this.add.text(p.x * T, p.y * T - T * 0.7, p.name, { fontSize: "12px", color: "#fff", stroke: "#000", strokeThickness: 3 }).setOrigin(0.5).setDepth(3);
            e = { target: p, sprite, label };
            players.set(p.id, e);
            if (mine) this.cameras.main.startFollow(sprite, true, 0.15, 0.15);
          }
          e.target = p;
        }
        for (const [id, e] of players) {
          if (!seen.has(id)) { e.sprite.destroy(); e.label.destroy(); players.delete(id); }
        }
      } else if (m.t === "error") {
        closed = true;
        cb.onClose(m.message);
      }
    }

    drawCrops() {
      const g = this.cropsG;
      g.clear();
      const now = serverNow();
      for (const [i, c] of crops) {
        const def = CROPS[c.type];
        if (!def) continue;
        const px = (i % WORLD_W) * T, py = Math.floor(i / WORLD_W) * T;
        const p = Math.min(1, (now - c.at) / def.growMs);
        if (c.type === "tree") { // sapling growing into a tree
          g.fillStyle(0x6d4c2f).fillRect(px + 15, py + 30 - (6 + 10 * p), 3, 6 + 10 * p);
          g.fillStyle(0x3fa34d).fillCircle(px + 16, py + 30 - (6 + 10 * p), 4 + 6 * p);
        } else if (p < 0.34) {
          g.fillStyle(0x6fcf5a).fillCircle(px + T / 2, py + T / 2, 4);
        } else if (p < 1) {
          g.fillStyle(0x4fbf3f).fillRect(px + T / 2 - 2, py + 10, 4, 14).fillCircle(px + T / 2, py + 10, 6);
        } else {
          for (const dx of [-8, 0, 8]) g.fillStyle(0xe6b422).fillRect(px + T / 2 + dx - 2, py + 6, 4, 20).fillCircle(px + T / 2 + dx, py + 6, 4);
        }
      }
    }

    update() {
      const now = performance.now();
      if (now >= nextCropDraw) { this.drawCrops(); nextCropDraw = now + 500; }
      const me = players.get(you);

      // Keyboard (desktop)
      const k = this.keys;
      let x = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
      let y = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
      if (x || y) { route = null; if (!following) setFollow(true); }

      // Overlay: reach circle, tap feedback, finger marker
      const o = this.overlay;
      o.clear();
      if (me) o.lineStyle(1, 0xffffff, 0.25).strokeCircle(me.sprite.x, me.sprite.y, REACH * T);
      if (flash && now < flash.until) {
        o.lineStyle(3, flash.ok ? 0xffffff : 0xff5555, 0.9).strokeRect(flash.x * T + 1, flash.y * T + 1, T - 2, T - 2);
      }
      if (route) {
        const end = route.path[route.path.length - 1] ?? route.then;
        if (end) o.fillStyle(0xffffff, 0.35).fillCircle(end.x * T + T / 2, end.y * T + T / 2, 5);
      }

      if (!x && !y && dragPtr && me) {
        // Walk toward the finger; slow down and stop as the figure reaches it.
        const w = this.cameras.main.getWorldPoint(dragPtr.x, dragPtr.y);
        const dx = (w.x - me.sprite.x) / T, dy = (w.y - me.sprite.y) / T;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.2) {
          const speed = Math.min(1, dist / 1.2);
          x = Math.round((dx / dist) * speed * 100) / 100;
          y = Math.round((dy / dist) * speed * 100) / 100;
        }
        o.lineStyle(2, 0xffffff, 0.6).strokeCircle(w.x, w.y, T * 0.45);
      } else if (!x && !y && route && me) {
        [x, y] = followRoute(me.target, now);
      }

      // Smooth all figures toward the latest server position.
      for (const e of players.values()) {
        e.sprite.x += (e.target.x * T - e.sprite.x) * 0.35;
        e.sprite.y += (e.target.y * T - e.sprite.y) * 0.35;
        e.label.setPosition(e.sprite.x, e.sprite.y - T * 0.7);
      }

      // Send direction changes, at most 20 per second (a stop is always sent at once).
      if ((x !== sentDir.x || y !== sentDir.y) && (now - lastSend >= 50 || (!x && !y))) {
        sentDir = { x, y };
        lastSend = now;
        send({ t: "input", dx: x, dy: y });
      }
    }
  }

  /** Zoom to `z`, keeping the world point under screen position (sx, sy) in place (or the figure, if following). */
  function zoomAt(sx: number, sy: number, z: number) {
    const cam = scene?.cameras.main;
    if (!cam) return;
    z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
    if (following) { cam.setZoom(z); return; }
    // Phaser camera: world = scroll + (screen - size * origin) / zoom + size * origin
    const ox = cam.width * cam.originX, oy = cam.height * cam.originY;
    const wx = cam.scrollX + (sx - ox) / cam.zoom + ox, wy = cam.scrollY + (sy - oy) / cam.zoom + oy;
    cam.setZoom(z);
    cam.setScroll(wx - (sx - ox) / z - ox, wy - (sy - oy) / z - oy);
  }

  function fitToScreen() {
    if (closed) return;
    game.scale.resize(window.innerWidth, window.innerHeight);
  }
  const onScreenChange = () => {
    fitToScreen();
    setTimeout(fitToScreen, 300); // some phones report the new size only a little later
    setTimeout(fitToScreen, 1000);
  };
  window.addEventListener("resize", onScreenChange);
  window.addEventListener("orientationchange", onScreenChange);
  window.visualViewport?.addEventListener("resize", onScreenChange);

  function setFollow(on: boolean) {
    const cam = scene?.cameras.main;
    const me = players.get(you);
    if (!cam) return;
    if (on && me) cam.startFollow(me.sprite, true, 0.15, 0.15);
    else cam.stopFollow();
    following = on && !!me;
    cb.onFollow(following);
  }

  /** Tap on tile (x, y): use the selected item there if that does something (walking into reach first), else walk there. */
  function onTap(x: number, y: number) {
    const me = players.get(you);
    if (!me || x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
    route = null;
    const i = y * WORLD_W + x;
    const pos = me.target;
    const inReach = Math.hypot(x + 0.5 - pos.x, y + 0.5 - pos.y) <= REACH - 0.2;
    const action = actionFor(selectedItem, tiles[i], crops.get(i), serverNow());
    flash = { x, y, until: performance.now() + 300, ok: !!action };

    if (action) {
      if (inReach) send({ t: "use", x, y, item: selectedItem });
      else walk(x, y, { x, y, item: selectedItem });
      return;
    }
    const why = explain(selectedItem, tiles[i], crops.get(i), serverNow());
    if (why && inReach) cb.onToast(why);
    else walk(x, y, null);
  }

  function walk(tx: number, ty: number, then: Route["then"]) {
    const me = players.get(you)!;
    const start = { x: Math.floor(me.target.x), y: Math.floor(me.target.y) };
    const target = tiles[ty * WORLD_W + tx];
    const goal = then
      ? (x: number, y: number) => Math.hypot(tx - x, ty - y) <= REACH - 0.8 // close enough to act
      : isSolid(target)
        ? (x: number, y: number) => Math.max(Math.abs(tx - x), Math.abs(ty - y)) <= 1 // next to water/rock
        : (x: number, y: number) => x === tx && y === ty;
    const path = findPath(tiles, start, goal);
    if (!path) { cb.onToast(t("blocked")); return; }
    if (!following) setFollow(true);
    route = { path, idx: 0, then, checkAt: performance.now() + 800, checkPos: { x: me.target.x, y: me.target.y } };
  }

  /** Direction to steer along the route; acts or stops at its end. */
  function followRoute(pos: PlayerState, now: number): [number, number] {
    const r = route!;
    let wp = r.path[r.idx];
    while (wp) {
      const last = r.idx === r.path.length - 1;
      if (Math.hypot(wp.x + 0.5 - pos.x, wp.y + 0.5 - pos.y) > (last ? 0.15 : 0.35)) break;
      wp = r.path[++r.idx];
    }
    if (!wp) {
      if (r.then) send({ t: "use", x: r.then.x, y: r.then.y, item: r.then.item });
      route = null;
      return [0, 0];
    }
    if (now >= r.checkAt) { // stuck (e.g. another player in the way)?
      if (Math.hypot(pos.x - r.checkPos.x, pos.y - r.checkPos.y) < 0.1) { route = null; return [0, 0]; }
      r.checkAt = now + 800;
      r.checkPos = { x: pos.x, y: pos.y };
    }
    const dx = wp.x + 0.5 - pos.x, dy = wp.y + 0.5 - pos.y, d = Math.hypot(dx, dy);
    const speed = r.idx === r.path.length - 1 ? Math.min(1, d / 0.6) : 1;
    return [Math.round((dx / d) * speed * 100) / 100, Math.round((dy / d) * speed * 100) / 100];
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    scale: { mode: Phaser.Scale.RESIZE, width: "100%", height: "100%" },
    render: { roundPixels: true },
    scene: MainScene,
    input: { activePointers: 3 },
  });

  return {
    destroy() {
      closed = true;
      window.removeEventListener("resize", onScreenChange);
      window.removeEventListener("orientationchange", onScreenChange);
      window.visualViewport?.removeEventListener("resize", onScreenChange);
      ws?.close();
      game.destroy(true);
      players.clear();
    },
    setItem(item) { selectedItem = item; },
    craft(id) { send({ t: "craft", id }); },
    recenter() { setFollow(true); },
  };
}

