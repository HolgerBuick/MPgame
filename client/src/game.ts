import Phaser from "phaser";
import {
  CROPS, ITEMS, flowersNear, HIVE_FLOWER_SAVE, RAM_HP, REACH, TAP_ACTIONS, hasTool, isRaining, lookCode, petOf, HOME, TILE, TILES, WORLD_H, WORLD_W, actionsAt, canAfford, isSolid, steer, LAND_MS, TICK_RATE,
  type ActionOption, type Notice, type Order, type Animal, type AnimalKind, type RecipeId, ANIMALS, type ParkedVehicle, type ClientMsg, type Crop, type Inventory, type ItemId, type PlayerState, type ServerMsg, type Stats, type Project, type Landmark, PROJECT_BY_ID, type RoomParts,
  type VisitView, type DecoId, type OfferView,
} from "@mpgame/shared";
import { petTexture } from "./pets";
import { Ambient, darkness, dayTime } from "./ambient";
import { currentSeason } from "./daytime";
import { animalTexture } from "./animals";
import type { MapInfo } from "./minimap";
import { SEA_COLOR, framePos, groundFrame, makeTileTexture, objectFrame, setSeason } from "./tiles";
import { FIGURE_SCALE, figureTexture, frameName, shirtColor, planeTexture, tractorTexture, trailerTexture, type Facing } from "./figure";
import { cropName, projectGood, projectName, t, tileInfo, tileName } from "./i18n";
import { engineLevel, engineOn, play } from "./sfx";
import { cropSound, invSound, movedSound, rideSound, tileSound, type Ride } from "./soundRules";
import { calm } from "./motion";
import { Landmarks, type Site } from "./landmarks";

const T = 32; // pixels per tile on screen
/** Tiles that give light at night. */
const GLOWING: number[] = [TILE.LANTERN, TILE.CAMPFIRE, TILE.HOUSE1, TILE.HOUSE2, TILE.HOUSE3, TILE.KITCHEN, TILE.MARKET];
const glows = (tile: number) => GLOWING.includes(tile);
/** The figure's feet are a little below the middle of its tile. */
const FEET = 0.8;
/**
 * Others are drawn this long in the past, gliding between the positions the server sent (20 a second), so they move
 * evenly even when a message comes late. My own figure answers the stick at once (prediction, see update).
 */
const INTERP_MS = 100;
const TICK_MS = 1000 / TICK_RATE;
/** One position from the server, with the server time it belongs to. */
type Snap = { t: number; p: PlayerState };

/** How much room my things have, and what makes it (from the server). */
export type Room = RoomParts & { size: number };

export interface GameHandle {
  destroy(): void;
  /** Walk close to tile (x, y) and do the action there. */
  act(x: number, y: number, action: string): void;
  /** Close the action bar (unselect the tile). */
  deselect(): void;
  /** Repeat mode: every tap on a tile does this action there (null = off). */
  setArmed(action: string | null): void;
  sell(item: ItemId, n: number): void;
  buy(item: ItemId, n: number): void;
  craft(item: ItemId): void;
  /** Throw away n of an item. */
  drop(item: ItemId, n: number): void;
  /** Takes back what was just thrown away (for a little while). */
  undrop(): void;
  /** Put back what was taken down last. */
  unremove(): void;
  /** Height (screen px) covered by menus at the bottom: the figure is kept in view above them. */
  setBottomInset(px: number): void;
  /** Make the camera follow the figure again. */
  recenter(): void;
  /** Take off (true; walks to the plane first) or land. */
  fly(on: boolean): void;
  flying(): boolean;
  /** Get on my tractor (walks there first) or off it. */
  drive(on: boolean): void;
  /** Hitch my trailer (drives there first) or leave it standing. */
  hitch(on: boolean): void;
  /** What I sit in right now. */
  ride(): { flying: boolean; tractor: boolean; trailer: boolean };
  /** My vehicles standing somewhere (not the one I sit in). */
  myVehicles(): ParkedVehicle[];
  /** My storehouses, nearest first. */
  myStores(): number[];
  /** The tile at (x, y) (water outside the world). */
  tileAt(x: number, y: number): number;
  /** Did I build what stands on tile index i? */
  builtByMe(i: number): boolean;
  /** Distance (tiles) from me to the middle of tile (x, y). */
  dist(x: number, y: number): number;
  /** Walk (or fly) to tile (x, y). */
  walkTo(x: number, y: number): void;
  /** Standing next to a market (trading works only there). */
  nearMarket(): boolean;
  /** Walk to the nearest market. */
  gotoMarket(): void;
  /** Tile index of the market closest to me. */
  nearestMarket(): number;
  /** Standing next to tile index i. */
  near(i: number): boolean;
  /** Hand in a market order. */
  deliver(id: number): void;
  /** Show a speech bubble over my figure. */
  emote(e: string): void;
  /** My animal: feed, collect, follow me, stay, sell. */
  animal(id: number, what: "feed" | "collect" | "follow" | "stay" | "sell"): void;
  buyAnimal(kind: AnimalKind): void;
  /** Cook in my kitchen at tile index i (walks there first). */
  cook(i: number, recipe: RecipeId): void;
  /** My animals. */
  myAnimals(): Animal[];
  /** Server time (ms), for ripeness and readiness. */
  now(): number;
  /** Where my figure is on the screen (CSS pixels), for things flying into the top bar. */
  meOnScreen(): { x: number; y: number } | null;
  claimGoal(k: number): void;
  claimDaily(): void;
  /** Ask for the world's leaderboard (comes back through onRanks). */
  ranks(): void;
  /** Back to the start of the island (stuck somewhere). */
  home(): void;
  /** Put something up on the island's board. */
  offer(item: ItemId): void;
  /** Buy an offer, or take my own back. */
  takeOffer(id: number): void;
  /** Take a companion along (petCode; buys it the first time) or send it home (0). */
  setPet(v: number): void;
  /** Choose my shirt and hat colour (lookCode; 0: as before). */
  setLook(v: number): void;
  /** Give n of an item to another player standing close by. */
  gift(to: string, item: ItemId, n: number): void;
  /** Bring n of an item for the lighthouse (standing at the market). */
  contribute(item: ItemId, n: number): void;
  /** Hand over a thing the visiting boat wishes (standing at the market). */
  bringWish(item: ItemId, n: number): void;
  /** Buy one of the boat's decorations. */
  buyDeco(item: DecoId): void;
  /** The world project being built (null: the next one, nextProject(built()), is not started yet). */
  project(): Project | null;
  /** The world's finished buildings. */
  built(): Landmark[];
  /** Distance (tiles) from me to another player (Infinity: not in sight). */
  distTo(id: string): number;
  /** Show a bouncing arrow over the nearest place for this goal (its stats key, e.g. "chop"), or none (null). */
  setHint(stat: string | null): void;
  /** Harvest every ripe crop within `range` tiles, nearest first (the figure walks the round). How many. */
  harvestAll(range: number): number;
  /** Ripe crops and my animals with something to collect, within `range` tiles; the nearest of them. */
  ready(range: number): { crops: number; animals: number; nearest: { x: number; y: number; animal?: number } | null };
  /** Everything the map needs: tiles, players, my vehicles and storehouses. */
  mapInfo(): MapInfo;
}

/** The tapped tile and what can be done there. */
export interface Selection {
  x: number;
  y: number;
  tile: number;
  crop?: Crop;
  options: ActionOption[];
  /** one of my vehicles was tapped (it stands there): get in */
  vehicle?: ParkedVehicle;
  /** one of my animals was tapped: feed, collect, follow, stay, sell */
  animal?: Animal;
  /** my kitchen was tapped (tile index): cook */
  kitchen?: number;
  /** another player was tapped: give them something */
  player?: { id: string; name: string };
}

interface Callbacks {
  onWorld(name: string, code: string): void;
  /** Small pictures of every tile type (data URLs, by tile id), for menus. */
  onTileIcons(icons: string[]): void;
  onSelect(sel: Selection | null): void;
  onInv(items: Inventory, stats: Stats, room?: Room): void;
  onToast(text: string): void;
  /** a finger held on the map: what is there (name, what it is for, whose it is) */
  onInfo(text: string): void;
  /** no room left for my things: explain what helps */
  onFull(): void;
  /** In repeat mode: how many actions are still waiting. */
  onQueue(count: number): void;
  onFollow(following: boolean): void;
  onClose(reason: string): void;
  /** Something happened to my things (`old`: while I was away). */
  onNotice(n: Notice, old: boolean): void;
  /** Tapped the market (tile index i): open its sheet. */
  onOpen(kind: "market" | "project" | "visit", i: number): void;
  /** I got into or out of a vehicle. */
  onRide(): void;
  /** Where my vehicles stand changed. */
  onVehicles(): void;
  /** Things were thrown away ("gone") or taken back ("bag"). */
  onMoved(items: Inventory, into: "bag" | "gone"): void;
  /** I took something down (n since the last pause, giving these materials back): it can be undone */
  onRemoved(n: number, gives: Inventory): void;
  /** The market orders changed (done: someone just delivered one). */
  onOrders(list: Order[], done?: { who: string; name: string; order: Order }): void;
  /** Something nice for me (a level, a goal, the daily gift, a lucky find). */
  onReward(r: Extract<ServerMsg, { t: "reward" }>): void;
  /** Today's daily gift is waiting. */
  onDaily(d: Extract<ServerMsg, { t: "daily" }>): void;
  /** Someone gave someone a present (maybe me). */
  onGift(g: Extract<ServerMsg, { t: "gift" }>): void;
  /** The world project changed. */
  onProject(p: Project | null): void;
  /** Today's visiting boat (its wish and wares). */
  onVisit(v: VisitView): void;
  /** What is offered on the island's board. */
  onBoard(offers: OfferView[]): void;
  /** A line for the world ticker. */
  onNews(n: Extract<ServerMsg, { t: "news" }>): void;
  /** The world's leaderboard came (asked for with ranks()). */
  onRanks(r: Extract<ServerMsg, { t: "ranks" }>): void;
  /** The connection dropped and is being made again (true), or is back (false). */
  onReconnect(trying: boolean): void;
}

export function startGame(parent: HTMLElement, token: string, code: string, cb: Callbacks): GameHandle {
  let ws: WebSocket | null = null;
  let you = "";
  let tiles: number[] = [];
  let selected: Selection | null = null;
  /** who built what (tile index -> player id) */
  const builtBy = new Map<number, string>();
  /** name and colour of builders who may be away (from the welcome; players here are known from their state) */
  let owners: Record<string, { name: string; look?: number }> = {};
  const ownerName = (id: string) => players.get(id)?.target.name ?? owners[id]?.name;
  const ownerColor = (id: string) => shirtColor(id, players.get(id)?.target.look ?? owners[id]?.look ?? 0);
  /** tiles with a waiting action of mine */
  let queued = new Set<number>();
  let armed: string | null = null;
  let lastNotHere = 0;
  let lastInv: Inventory | null = null;
  const crops = new Map<number, Crop>();
  /** wooden buildings hit by a tractor: tile index -> hits */
  const damage = new Map<number, number>();
  /** what I sit in (to notice getting in and out) */
  let ride: Ride = { flying: false, tractor: false, trailer: false };
  /** when things were last moved for me (that sound replaces the backpack's) */
  let movedAt = -1e9;
  /** gathering streak: how many in a row, and when the last one came */
  let combo = 0, comboAt = -1e9;
  let comboText: Phaser.GameObjects.Text | null = null;
  /** ripe crops (tile indices), for the twinkling stars */
  let ripe: number[] = [];
  /** beehives with their bees (tile indices; bees are drawn every frame around those on screen) */
  let hives: number[] = [];
  /** where my treasure map says a chest is buried (a tile index), or null */
  let myTreasure: number | null = null;
  let engineLoad = 0;
  /** vehicles nobody sits in, and what draws them */
  let parked: ParkedVehicle[] = [];
  let parkedObjs: Phaser.GameObjects.GameObject[] = [];
  let crashedAt = -1e9;
  /** the goal the arrow points the way to (new players), the arrow, and when to look for its place again */
  let hint: string | null = null;
  let hintArrow: Phaser.GameObjects.Text | null = null;
  let hintAt: { x: number; y: number } | null = null;
  let nextHint = 0;
  /** the world project being built, the finished buildings, and what draws them over their tiles */
  let proj: Project | null = null;
  let built: Landmark[] = [];
  let landmarks: Landmarks | null = null;
  /** the visiting boat's figure by the market */
  let visitor: { sprite: Phaser.GameObjects.Sprite; label: Phaser.GameObjects.Text; x: number; y: number } | null = null;
  /** my line in the water (float, line, "❗"), and when it last tugged */
  let bobber: Phaser.GameObjects.Container | null = null;
  let biteAt = 0;
  /** lanterns (tile indices): they glow at night */
  let lanterns = new Set<number>();
  /** the animals of the world, with what draws them */
  type AnimalView = { a: Animal; sprite: Phaser.GameObjects.Sprite; badge: Phaser.GameObjects.Text; badgeText: string; walkT: number; left: boolean };
  const animals = new Map<number, AnimalView>();
  let timeOffset = 0; // server time minus local time
  let flash: { x: number; y: number; until: number; ok: boolean } | null = null;
  let nextCropDraw = 0;
  let sentDir = { x: 9, y: 9 };
  let lastSend = 0;
  /** local time minus server time (the quickest a message came), for drawing others a moment in the past */
  let clockOffset: number | null = null;
  /**
   * Prediction: while I steer, my figure moves here at once by the same rules as on the server (shared steer), and
   * the server's answer (which includes my steering up to its "ct") only nudges it. predHist: where it was when.
   */
  let predicting = false;
  const pred = { x: 0, y: 0, vx: 0, vy: 0 };
  let predHist: { t: number; x: number; y: number }[] = [];
  /** since when my predicted figure stands still without steering (then the server's position takes over again) */
  let stillSince: number | null = null;
  /** vehicles as last seen standing (also after someone got in): to get in pointing the way it stood */
  const lastParked = new Map<string, ParkedVehicle>();
  /** Tile the figure is walking to (the server does the walking); shown as a marker. */
  let routeTarget: { x: number; y: number } | null = null;
  let following = true;
  let bottomInset = 0;
  // Pressing on the figure (within GRAB tiles) and then moving the finger steers it toward the finger.
  // A press there that does not move is an ordinary tap, so tiles right next to the figure can be used.
  const GRAB = 0.9;
  /** a finger held this long without moving asks "what is this?" (ms) */
  const HOLD_MS = 550;
  let dragPtr: Phaser.Input.Pointer | null = null;
  // Any other press: a tap (act / walk there), or, once it moves, panning the landscape.
  // In repeat mode a moving finger "paints": every tile it crosses gets the chosen action.
  type Press = {
    ptr: Phaser.Input.Pointer; x: number; y: number; lastX: number; lastY: number; t: number;
    panning: boolean; onFigure: boolean; painting: boolean; tile: { x: number; y: number };
    /** held still long enough: "what is this?" was shown, so lifting the finger is no tap */
    held?: boolean;
  };
  let press: Press | null = null;
  /** Last tap time: while the player taps tile after tile the camera holds still (see update). */
  let lastTapAt = -1e9;
  /** tiles already handled during the current swipe, and how many more actions the backpack allows */
  let painted = new Set<number>();
  let paintBudget = 0;
  // Two fingers on the landscape: pinch to zoom, move both to pan.
  let pinch: { a: Phaser.Input.Pointer; b: Phaser.Input.Pointer; dist: number; zoom: number; mx: number; my: number; moved: number } | null = null;
  const MAX_ZOOM = 2.5;
  const MAP_W = (WORLD_W + 4) * T, MAP_H = (WORLD_H + 4) * T; // the islands plus the sea border the camera may show
  /** Zoomed out as far as the whole map fits on the screen. */
  const minZoom = () => Math.min(0.5, window.innerWidth / MAP_W, window.innerHeight / MAP_H);
  let zoom = Math.min(MAX_ZOOM, Math.max(minZoom(), Number(localStorage.getItem("zoom")) || 1));
  const players = new Map<string, PlayerEntry>();
  interface PlayerEntry {
    target: PlayerState; sprite: Phaser.GameObjects.Sprite; label: Phaser.GameObjects.Text; ride: Phaser.GameObjects.Image;
    /** the last positions from the server (drawn INTERP_MS in the past); what is drawn now (tiles) and how fast */
    buf: Snap[]; view: PlayerState; dx: number; dy: number; vx: number; vy: number;
    /** a soft hand-over between prediction and the server's positions: what is still added, fading away */
    offX: number; offY: number; predicted: boolean;
    /** where the trailer is (pixels): it is pulled along behind, so it swings out in curves */
    trailX?: number; trailY?: number;
    /** the plane leaning into a turn */
    bank: number;
    /** which way it looks, and how long it has been walking (for the walking frames) */
    facing: Facing; walkT: number;
    plane: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse; trail: Phaser.GameObjects.Image;
    /** height in the air, 0 (on the ground) … 1 (cruising): eased, so take-off and landing can be seen */
    alt: number; heading: number;
    /** the walking frame last shown (a new step makes a little dust) */
    step?: number;
    /** the companion trotting behind, and how long it has been running / sitting */
    pet?: Phaser.GameObjects.Sprite; petRun?: number;
    /** an emote over its head, until when */
    bubble?: Phaser.GameObjects.Container; bubbleUntil?: number;
  }
  let layer: Phaser.Tilemaps.TilemapLayer | null = null;
  let objLayer: Phaser.Tilemaps.TilemapLayer | null = null;
  let scene: MainScene | null = null;
  let closed = false;
  /** when the connection dropped (0: it is fine); how long to keep trying */
  let lostAt = 0;
  const RECONNECT_FOR_MS = 90_000;

  (window as unknown as { __animals: unknown }).__animals = () => [...animals.values()].map((e) => ({ id: e.a.id, kind: e.a.kind, x: e.sprite.x / T, y: e.sprite.y / T })); // test hook
  const this_pet = (e: { a: Animal; sprite: Phaser.GameObjects.Sprite }) => scene?.pet(e);
  // what was tapped while the connection was gone (a server update takes some seconds) is sent once it is back:
  // only deliberate requests, never steering, and nothing older than a few moments
  const KEEP = new Set<ClientMsg["t"]>(["goto", "sell", "buy", "gift", "contribute", "bringWish", "buyDeco", "offer", "takeOffer", "pet", "look"]);
  const HELD_MS = 15_000;
  let held: { at: number; m: ClientMsg }[] = [];
  const send = (m: ClientMsg) => {
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
    else if (KEEP.has(m.t) && !closed) held = [...held.slice(-19), { at: Date.now(), m }];
  };
  const serverNow = () => Date.now() + timeOffset;

  class MainScene extends Phaser.Scene {
    keys!: Record<string, Phaser.Input.Keyboard.Key>;
    overlay!: Phaser.GameObjects.Graphics;
    cropsG!: Phaser.GameObjects.Graphics;
    sparkG: Phaser.GameObjects.Graphics | null = null;
    ambient: Ambient | null = null;

    create() {
      // for automated UI tests: where a world point is on screen
      (window as unknown as { __me: unknown }).__me = () => { const e = players.get(you); return e && { x: e.target.x, y: e.target.y, facing: e.facing, frame: e.sprite.frame.name, heading: e.heading, alt: e.alt }; };
      // the crop on a tile, as this client knows it (test hook)
      (window as unknown as { __crop: unknown }).__crop = (x: number, y: number) => crops.get(y * WORLD_W + x);
      (window as unknown as { __tile: unknown }).__tile = (x: number, y: number) => tiles[y * WORLD_W + x];
      // where my figure is drawn (tiles), and whether that is my own prediction (test hook)
      (window as unknown as { __drawn: unknown }).__drawn = () => { const e = players.get(you); return e && { x: e.dx, y: e.dy, predicting, heading: e.heading }; };
      (window as unknown as { __toScreen: unknown }).__toScreen = (wx: number, wy: number) => { const c = this.cameras.main; return { x: (wx - c.worldView.x) * c.zoom, y: (wy - c.worldView.y) * c.zoom }; };
      scene = this;
      setSeason(currentSeason()); // meadows and trees in the colours of the week's season
      makeTileTexture(this, T);
      cb.onTileIcons(tileIcons(this));
      this.cameras.main.setBackgroundColor(SEA_COLOR); // open sea around the island (same as water tiles)
      this.keys = this.input.keyboard!.addKeys("W,A,S,D,UP,DOWN,LEFT,RIGHT") as Record<string, Phaser.Input.Keyboard.Key>;
      this.cropsG = this.add.graphics().setDepth(1);
      landmarks = new Landmarks(this);
      this.overlay = this.add.graphics().setDepth(5);

      this.cameras.main.setZoom(zoom);
      this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
        const me = players.get(you);
        const w = this.cameras.main.getWorldPoint(p.x, p.y);
        const grab = Math.max(GRAB * T, 28 / this.cameras.main.zoom); // at least ~28 screen pixels
        if (press && !pinch && press.ptr.id !== p.id) {
          // second finger: the first one is no longer a tap or a pan, both now pinch
          pinch = {
            a: press.ptr, b: p, dist: Math.max(1, Math.hypot(p.x - press.ptr.x, p.y - press.ptr.y)), zoom: this.cameras.main.zoom,
            mx: (p.x + press.ptr.x) / 2, my: (p.y + press.ptr.y) / 2, moved: 0,
          };
          press = null;
        } else if (!press && !pinch && !dragPtr) {
          const onFigure = !!me && Math.hypot(w.x - me.sprite.x, w.y - (me.sprite.y - T * 0.4)) <= grab; // its middle, not its feet
          const pr = press = { ptr: p, x: p.x, y: p.y, lastX: p.x, lastY: p.y, t: performance.now(), panning: false, onFigure, painting: false,
            tile: { x: Math.floor(w.x / T), y: Math.floor(w.y / T) } } as Press; // the tile under the finger when it touched
          // a finger held still on the map: "what is this?"
          setTimeout(() => {
            if (press !== pr || pr.panning || pr.painting || pinch || dragPtr || pr.onFigure) return;
            pr.held = true;
            navigator.vibrate?.(12);
            flash = { x: pr.tile.x, y: pr.tile.y, until: performance.now() + 400, ok: true };
            cb.onInfo(infoAt(pr.tile.x, pr.tile.y));
          }, HOLD_MS);
        }
      });
      this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
        if (pinch && (p.id === pinch.a.id || p.id === pinch.b.id)) {
          const { a, b } = pinch;
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
          zoomAt(mx, my, pinch.zoom * (d / pinch.dist));
          pinch.moved += Math.hypot(mx - pinch.mx, my - pinch.my);
          if (pinch.moved > 12) { // both fingers moved together: pan
            if (following) setFollow(false);
            const cam = this.cameras.main;
            cam.scrollX -= (mx - pinch.mx) / cam.zoom;
            cam.scrollY -= (my - pinch.my) / cam.zoom;
          }
          pinch.mx = mx;
          pinch.my = my;
          return;
        }
        if (!press || press.ptr.id !== p.id || !p.isDown) return;
        if (!press.panning && !press.painting && Math.hypot(p.x - press.x, p.y - press.y) > 10) {
          if (armed) { // repeat mode: swipe over tiles to mark them all (also when starting on the figure)
            press.painting = true;
            if (following) this.cameras.main.stopFollow(); // hold the map still under the finger while the figure works
            startPainting();
            paintAlong(this.cameras.main.getWorldPoint(press.x, press.y), this.cameras.main.getWorldPoint(press.x, press.y));
          } else if (press.onFigure) { dragPtr = press.ptr; press = null; lastTapAt = -1e9; return; } // started on the figure: steer it
          else { press.panning = true; setFollow(false); }
        }
        if (press.painting) {
          const cam = this.cameras.main;
          paintAlong(cam.getWorldPoint(press.lastX, press.lastY), cam.getWorldPoint(p.x, p.y));
          press.lastX = p.x;
          press.lastY = p.y;
          return;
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
          if (press.painting && following) { const me = players.get(you); if (me) this.cameras.main.startFollow(me.sprite, true, 0.15, 0.15); }
          const wasTap = !press.panning && !press.painting && !press.held && performance.now() - press.t < 600;
          const tile = press.tile; // not where the finger is lifted: the map may have moved meanwhile
          const at = this.cameras.main.getWorldPoint(press.x, press.y);
          press = null;
          if (wasTap) { lastTapAt = performance.now(); onTap(tile.x, tile.y, at.x / T, at.y / T); }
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

      this.connect();
    }

    /**
     * The connection to the world. When it drops without the server saying why (it restarts for an update, the phone
     * lost its network for a moment), try again for a while and carry on where we were; the welcome brings
     * everything new. Logged in elsewhere (4000) or an error from the server: back to the lobby.
     */
    connect() {
      const proto = location.protocol === "https:" ? "wss" : "ws";
      const sock = new WebSocket(`${proto}://${location.host}/ws?token=${encodeURIComponent(token)}&code=${encodeURIComponent(code)}`);
      ws = sock;
      sock.onmessage = (ev) => this.onMessage(JSON.parse(ev.data) as ServerMsg);
      sock.onclose = (ev) => {
        if (closed || ws !== sock) return;
        if (ev.code === 4000 || Date.now() - lostAt > RECONNECT_FOR_MS && lostAt > 0) { cb.onClose(ev.reason || "Disconnected"); return; }
        if (!lostAt) { lostAt = Date.now(); cb.onReconnect(true); }
        bobber?.destroy(); bobber = null;
        setTimeout(() => { if (!closed && ws === sock) this.connect(); }, 1500);
      };
    }

    onMessage(m: ServerMsg) {
      if (m.t === "welcome") {
        if (lostAt) { lostAt = 0; cb.onReconnect(false); }
        // (re)connected: the server's clock may have started anew; everybody is placed afresh
        clockOffset = null;
        predicting = false;
        for (const e of players.values()) e.buf = [];
        // the server starts a new figure: its waiting actions are gone, and the tractor's work mode must be told again
        queued = new Set();
        routeTarget = null;
        cb.onQueue(0);
        if (armed) send({ t: "implement", action: armed });
        for (const h of held.splice(0)) if (Date.now() - h.at < HELD_MS) send(h.m);
        you = m.you;
        tiles = m.world.tiles;
        lanterns = new Set(tiles.flatMap((v, i) => (glows(v) ? [i] : [])));
        this.placeVisitor();
        timeOffset = m.now - Date.now();
        crops.clear();
        for (const c of m.crops) crops.set(c.i, { type: c.type, at: c.at, ...(c.wet ? { wet: true } : {}) });
        builtBy.clear();
        for (const [i, by] of Object.entries(m.builtBy ?? {})) builtBy.set(Number(i), by);
        owners = m.owners ?? {};
        damage.clear();
        for (const [i, h] of Object.entries(m.damage ?? {})) damage.set(Number(i), h);
        for (const n of m.notices ?? []) cb.onNotice(n, true);
        // two layers: the ground (with shores and fringes) and what stands on it (trees, fences, buildings)
        const ground: number[][] = [], objects: number[][] = [];
        for (let y = 0; y < WORLD_H; y++) {
          ground.push([]); objects.push([]);
          for (let x = 0; x < WORLD_W; x++) { ground[y].push(groundFrame(tiles, x, y)); objects[y].push(objectFrame(tiles, x, y)); }
        }
        for (const l of [layer, objLayer]) l?.tilemap.destroy();
        const gmap = this.make.tilemap({ data: ground, tileWidth: T, tileHeight: T });
        layer = gmap.createLayer(0, gmap.addTilesetImage("tiles", "tiles", T, T, 1, 2)!, 0, 0)!.setDepth(0);
        const omap = this.make.tilemap({ data: objects, tileWidth: T, tileHeight: T });
        objLayer = omap.createLayer(0, omap.addTilesetImage("tiles", "tiles", T, T, 1, 2)!, 0, 0)!.setDepth(0.5);
        if (!this.ambient) this.ambient = new Ambient(this, T, WORLD_W, WORLD_H, (x, y) => tiles[y * WORLD_W + x], serverNow);
        cb.onWorld(m.world.name, m.world.code);
        lastInv = m.inv;
        myTreasure = m.stats.treasureAt ?? null;
        cb.onInv(m.inv, m.stats, m.room);
      } else if (m.t === "reward") {
        if (m.why === "lucky") this.luckyBurst(m.gives);
        else if (m.why === "prize") this.luckyBurst(m.gives, t("prize"), m.x, m.y); // bursts out of the field
        else if (m.why === "beach") this.luckyBurst(m.gives, t("beachFind"), m.x, m.y);
        else if (m.why === "treasure") { this.luckyBurst(m.gives, "🧭", m.x, m.y); this.cameras.main.shake(180, 0.004); }
        cb.onReward(m);
      } else if (m.t === "daily") {
        cb.onDaily(m);
      } else if (m.t === "gift") {
        this.hearts(m.from, m.to);
        if (m.to === you || m.from === you) play("gift");
        cb.onGift(m);
      } else if (m.t === "project") {
        const before = proj, wasBuilt = built.length;
        proj = m.project;
        built = m.built ?? [];
        this.drawLandmarks();
        // a stage done (or the whole building): stars over it
        const at = proj && before && proj.id === before.id && proj.stage > before.stage ? proj.site : built.length > wasBuilt && before ? before.site : -1;
        if (at >= 0 && landmarks) { const p = landmarks.top(at); this.sparkle(p.x, p.y); }
        cb.onProject(proj);
      } else if (m.t === "board") {
        cb.onBoard(m.offers);
      } else if (m.t === "visit") {
        cb.onVisit(m.visit);
      } else if (m.t === "news") {
        cb.onNews(m);
      } else if (m.t === "ranks") {
        cb.onRanks(m);
      } else if (m.t === "inv") {
        if (lastInv) this.showGain(lastInv, m.items);
        lastInv = m.items;
        myTreasure = m.stats.treasureAt ?? null;
        cb.onInv(m.items, m.stats, m.room);
      } else if (m.t === "crop") {
        if (this.nearMe(m.i)) {
          const watered = !!m.crop?.wet && crops.has(m.i) && !crops.get(m.i)!.wet && !isRaining(serverNow());
          const s = cropSound(crops.has(m.i) || m.crop?.type === "honey", !!m.crop, watered); // bees aren't sown
          if (s) play(s);
        }
        if (m.crop) crops.set(m.i, m.crop); else crops.delete(m.i);
        nextCropDraw = 0;
        if (selected && selected.y * WORLD_W + selected.x === m.i) select(selected.x, selected.y);
      } else if (m.t === "fail") {
        if (m.reason === "full") cb.onFull(); else cb.onToast(t(m.reason));
        play("fail");
      } else if (m.t === "damage") {
        if (m.hits) { damage.set(m.i, m.hits); if (this.nearMe(m.i)) play("ram"); } else damage.delete(m.i);
        nextCropDraw = 0;
      } else if (m.t === "vehicles") {
        for (const v of m.list) lastParked.set(`${v.owner}/${v.kind}`, v);
        // shown when the figures (drawn INTERP_MS in the past) get there, so nobody gets out next to a vehicle that
        // already stands there, or into one that is already gone
        const list = m.list;
        setTimeout(() => {
          if (!scene) return;
          parked = list;
          this.drawParked();
          if (selected?.vehicle) { // keep the vehicle's buttons up to date (or close them: I got in)
            const k = selected.vehicle.kind, v = parked.find((p) => p.owner === you && p.kind === k);
            if (v) { selected = { ...selected, vehicle: v }; cb.onSelect(selected); } else deselect();
          }
          cb.onVehicles();
        }, INTERP_MS);
      } else if (m.t === "removed") {
        cb.onRemoved(m.n, m.gives);
      } else if (m.t === "moved") {
        movedAt = performance.now();
        play(movedSound(m.into));
        cb.onMoved(m.items, m.into);
      } else if (m.t === "orders") {
        cb.onOrders(m.list, m.done);
        if (m.done?.who === you) play("fanfare");
      } else if (m.t === "animals") {
        this.setAnimals(m.list);
      } else if (m.t === "cooked") {
        this.cooked(m.i);
      } else if (m.t === "splash") {
        if (m.id === you) { bobber?.destroy(); bobber = null; }
        this.splash(m.id, m.x, m.y, m.caught, m.good);
      } else if (m.t === "bite") {
        this.bite(m.x, m.y, m.in);
      } else if (m.t === "emote") {
        this.bubble(m.id, m.e);
      } else if (m.t === "shot") {
        this.rocket(m);
      } else if (m.t === "notice") {
        cb.onNotice(m.notice, false);
        play("alert");
      } else if (m.t === "queue") {
        queued = new Set(m.tiles);
        cb.onQueue(queued.size);
      } else if (m.t === "routeEnd") {
        routeTarget = null;
        if (m.reason === "blocked" || m.reason === "noPath") cb.onToast(t("blocked"));
      } else if (m.t === "tile") {
        const i = m.y * WORLD_W + m.x, before = tiles[i];
        if (this.nearMe(i)) { // sounds for what happens around me
          const s = tileSound(before, m.tile, m.by, builtBy.has(i), damage.has(i));
          if (s) play(s);
          this.tileFx(m.x, m.y, before, m.tile);
        }
        tiles[i] = m.tile;
        if (m.by) builtBy.set(m.y * WORLD_W + m.x, m.by); else builtBy.delete(m.y * WORLD_W + m.x);
        // the tile and its neighbours (shores, fringes and fences depend on them)
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const x = m.x + dx, y = m.y + dy;
          if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) continue;
          layer?.putTileAt(groundFrame(tiles, x, y), x, y);
          const o = objectFrame(tiles, x, y);
          if (o >= 0) objLayer?.putTileAt(o, x, y); else objLayer?.removeTileAt(x, y);
        }
        if (selected && selected.x === m.x && selected.y === m.y) select(m.x, m.y); // keep the action bar up to date
        if (m.tile === TILE.LANDMARK || before === TILE.LANDMARK) this.drawLandmarks();
        // something built where the visitor stands (or a market changed): they step aside, so taps reach the tile
        if ((visitor && visitor.x === m.x && visitor.y === m.y) || m.tile === TILE.MARKET || before === TILE.MARKET) this.placeVisitor();
        if (glows(m.tile)) lanterns.add(i); else lanterns.delete(i);
      } else if (m.t === "state") {
        const seen = new Set<string>();
        // the server's clock: the quickest a message ever came is the best guess (slowly let go of, if it drifts)
        const st = m.tick * TICK_MS, sample = performance.now() - st;
        clockOffset = clockOffset === null || sample < clockOffset ? sample : clockOffset + (sample - clockOffset) * 0.02;
        for (const p of m.players) {
          seen.add(p.id);
          let e = players.get(p.id);
          if (!e) {
            const mine = p.id === you;
            const sprite = this.add.sprite(p.x * T, p.y * T, figureTexture(this, p.id, p.look), frameName("down", 0))
              .setScale(FIGURE_SCALE).setOrigin(0.5, FEET).setDepth(2);
            const label = this.add.text(p.x * T, p.y * T - T * 0.7, p.name, { fontSize: "12px", color: "#fff", stroke: "#000", strokeThickness: 3 }).setOrigin(0.5).setDepth(3);
            const ride = this.add.image(p.x * T, p.y * T, tractorTexture(this, p.id, p.look)).setScale(0.5).setDepth(1.9).setVisible(false);
            const plane = this.add.image(p.x * T, p.y * T, planeTexture(this, p.id, p.look)).setScale(0.5).setDepth(7).setVisible(false);
            const shadow = this.add.ellipse(p.x * T, p.y * T, 30, 10, 0x000000, 0.3).setDepth(1.8).setVisible(false);
            const trail = this.add.image(p.x * T, p.y * T, trailerTexture(this)).setScale(0.5).setDepth(1.85).setVisible(false);
            e = {
              target: p, sprite, label, ride, plane, shadow, trail, facing: "down", walkT: 0, alt: p.flying ? 1 : 0, heading: 0,
              buf: [], view: p, dx: p.x, dy: p.y, vx: 0, vy: 0, offX: 0, offY: 0, predicted: false, bank: 0,
            };
            players.set(p.id, e);
            if (mine) this.cameras.main.startFollow(sprite, true, 0.15, 0.15);
          }
          if ((p.look ?? 0) !== (e.target.look ?? 0)) { // a new look: new pictures, same frame
            e.sprite.setTexture(figureTexture(this, p.id, p.look), e.sprite.frame.name);
            e.plane.setTexture(planeTexture(this, p.id, p.look));
            e.ride.setTexture(tractorTexture(this, p.id, p.look));
          }
          // keep the last second of positions; a jump (back to the start, a crash) is not glided over
          const prev = e.buf[e.buf.length - 1];
          if (prev && Math.hypot(p.x - prev.p.x, p.y - prev.p.y) > 3) e.buf = [];
          if (!prev || st > prev.t) e.buf.push({ t: st, p });
          while (e.buf.length > 2 && e.buf[1].t < st - 1000) e.buf.shift();
          const label = p.level ? `${p.name} ⭐${p.level}` : p.name;
          if (e.label.text !== label) e.label.setText(label);
          e.target = p;
        }
        for (const [id, e] of players) {
          if (!seen.has(id)) { e.sprite.destroy(); e.label.destroy(); e.bubble?.destroy(); e.ride.destroy(); e.plane.destroy(); e.shadow.destroy(); e.trail.destroy(); e.pet?.destroy(); players.delete(id); }
        }
        const meNow = players.get(you)?.target;
        // my prediction: the server walks me by itself now (a route, landing), or nudge it toward the server's answer
        if (meNow && predicting) {
          if (meNow.landing || (m.auto && !this.steering())) predicting = false;
          else if (m.ct !== undefined) this.reconcile(meNow, m.ct);
        }
        const rideNow: Ride = { flying: !!meNow?.flying, tractor: !!meNow?.tractor, trailer: !!meNow?.trailer };
        if (meNow && (rideNow.flying !== ride.flying || rideNow.tractor !== ride.tractor || rideNow.trailer !== ride.trailer)) {
          const s = rideSound(ride, rideNow, performance.now() < crashedAt + 2000);
          if (s) play(s);
          if (rideNow.flying && !ride.flying) deselect();
          ride = rideNow;
          engineOn(meNow.flying ? "plane" : meNow.tractor ? "tractor" : null);
          cb.onRide();
        }
      } else if (m.t === "error") {
        closed = true;
        cb.onClose(m.message);
      }
    }

    /** Vehicles standing around: tractors, planes (on the ground, small), trailers; a crate on loaded ones. */
    drawParked() {
      for (const o of parkedObjs) o.destroy();
      parkedObjs = [];
      for (const v of parked) {
        // standing the way it was left, in its owner's colour, just as it looked while driven
        const x = v.x * T, y = v.y * T, h = v.h ?? 0, look = players.get(v.owner)?.target.look;
        if (v.kind === "tractor") {
          parkedObjs.push(this.add.image(x + Math.cos(h) * T * 0.25, y - 2 + Math.sin(h) * T * 0.25, tractorTexture(this, v.owner, look)).setScale(0.5).setRotation(h).setDepth(1.7));
        } else if (v.kind === "trailer") parkedObjs.push(this.add.image(x, y, trailerTexture(this)).setScale(0.5).setRotation(h).setDepth(1.6));
        else {
          parkedObjs.push(this.add.ellipse(x, y + 4, 30, 10, 0x000000, 0.25).setDepth(1.6));
          parkedObjs.push(this.add.image(x, y - T * 0.15, planeTexture(this, v.owner, look)).setScale(0.36).setRotation(h).setDepth(1.7));
        }
        if (v.owner === you) parkedObjs.push(this.add.circle(x, y + T * 0.45, 3, 0xffd34d).setDepth(1.75)); // mine: a little dot
      }
    }

    /** A rocket flying from (x, y) to a plane: a trail, then a bang (hit) or a puff (miss). */
    rocket(m: Extract<ServerMsg, { t: "shot" }>) {
      const target = players.get(m.at);
      const near = (px: number, py: number) => {
        const me = players.get(you)?.target;
        return !!me && Math.abs(px - me.x) < 14 && Math.abs(py - me.y) < 14;
      };
      const sx = m.x * T, sy = m.y * T - T * 0.3;
      const ex = m.tx * T + (m.hit ? 0 : T * 0.8), ey = m.ty * T - T * 1.05 + (m.hit ? 0 : -T * 0.5);
      const loud = near(m.x, m.y) || near(m.tx, m.ty) || m.at === you;
      if (loud) play("launch");
      const r = this.add.text(sx, sy, "🚀", { fontSize: "22px" }).setOrigin(0.5).setDepth(8).setRotation(Math.atan2(ey - sy, ex - sx) + Math.PI / 4);
      const trail = this.add.graphics().setDepth(7.9);
      this.tweens.add({
        targets: r, x: ex, y: ey, duration: 450, ease: "Quad.easeIn",
        onUpdate: () => { trail.fillStyle(0xdddddd, 0.5).fillCircle(r.x, r.y, 3); },
        onComplete: () => {
          r.destroy();
          this.tweens.add({ targets: trail, alpha: 0, duration: 600, onComplete: () => trail.destroy() });
          const bang = this.add.text(ex, ey, m.hit ? "💥" : "💨", { fontSize: m.down ? "56px" : "34px" }).setOrigin(0.5).setDepth(8);
          this.tweens.add({ targets: bang, scale: 1.6, alpha: 0, duration: 800, onComplete: () => bang.destroy() });
          if (loud && m.hit) play("boom");
          if (m.down) {
            if (target) target.alt = 0; // falls out of the sky (the pilot lands on the nearest ground)
            if (m.at === you) crashedAt = performance.now();
            if (loud) play("crash");
          }
        },
      });
    }

    /** Someone cast a line at tile (x, y): rings on the water, and what came out of it. */
    /** My line is out: a float bobs on the water; when it tugs, a "❗" says: tap now. Any tap reels in. */
    bite(x: number, y: number, inMs: number) {
      bobber?.destroy();
      const cx = (x + 0.5) * T, cy = (y + 0.5) * T, me = players.get(you)?.sprite;
      const c = this.add.container(0, 0).setDepth(2.5);
      const line = this.add.graphics();
      const float = this.add.container(cx, cy, [
        this.add.ellipse(0, 3, 12, 4, 0x000000, 0.2), this.add.circle(0, 0, 4, 0xffffff), this.add.rectangle(0, -2, 8, 4, 0xe2453c),
      ]);
      const mark = this.add.text(cx, cy - T * 0.9, "❗", { fontSize: "22px" }).setOrigin(0.5).setVisible(false);
      c.add([line, float, mark]);
      c.update = () => { // keep the line between the rod and the float while the figure stands there
        line.clear();
        if (me) line.lineStyle(1, 0xffffff, 0.8).lineBetween(me.x + 6, me.y - T * 0.9, float.x, float.y);
      };
      c.update();
      this.tweens.add({ targets: float, y: cy + 1.5, yoyo: true, repeat: -1, duration: 700, ease: "Sine.easeInOut" });
      bobber = c;
      if (!localStorage.getItem("fishTip")) { localStorage.setItem("fishTip", "1"); cb.onToast(t("fishTip")); }
      // by the real clock, not the game's: on a slow phone the game's timer lags, and the server would reel in before
      // the player ever saw the tug
      window.setTimeout(() => {
        if (bobber !== c || !c.active) return;
        play("tug");
        mark.setVisible(true).setScale(0.3);
        this.tweens.add({ targets: mark, scale: 1, duration: 160, ease: "Back.easeOut" });
        this.tweens.add({ targets: float, y: cy + 6, duration: 90, yoyo: true, repeat: 3 }); // it dips under
        biteAt = performance.now();
        (window as unknown as { __bite?: number }).__bite = biteAt; // test hook
      }, inMs);
    }

    splash(id: string, x: number, y: number, caught: Inventory | null, good = false) {
      const cx = (x + 0.5) * T, cy = (y + 0.5) * T, p = players.get(id);
      if (this.nearMe(y * WORLD_W + x)) play("splash");
      if (p) { // the line from the figure to the float
        const line = this.add.graphics().setDepth(2.5);
        line.lineStyle(1, 0xffffff, 0.8).lineBetween(p.sprite.x + 6, p.sprite.y - T * 0.9, cx, cy);
        this.tweens.add({ targets: line, alpha: 0, delay: 600, duration: 500, onComplete: () => line.destroy() });
      }
      for (let k = 0; k < 2; k++) {
        const ring = this.add.ellipse(cx, cy, 8, 4).setStrokeStyle(2, 0xffffff, 0.9).setDepth(0.6);
        this.tweens.add({ targets: ring, scaleX: 4, scaleY: 4, alpha: 0, delay: 250 + k * 250, duration: 900, onComplete: () => ring.destroy() });
      }
      const icon = caught ? Object.keys(caught).map((k) => ITEMS[k as ItemId].icon).join("") : "💧";
      const fly = this.add.text(cx, cy, icon, { fontSize: caught ? "24px" : "16px" }).setOrigin(0.5).setDepth(6).setAlpha(0);
      this.tweens.add({ targets: fly, y: cy - T * 1.2, alpha: { from: 1, to: caught ? 1 : 0 }, delay: 450, duration: 600, ease: "Back.easeOut",
        onComplete: () => this.tweens.add({ targets: fly, alpha: 0, delay: 300, duration: 300, onComplete: () => fly.destroy() }) });
      if (id === you && !caught) cb.onToast(t("noBite"));
      if (id === you && good) {
        const txt = this.add.text(cx, cy - T * 1.9, t("perfectCatch"), { fontSize: "15px", color: "#ffe28a", stroke: "#000", strokeThickness: 3, fontStyle: "bold" }).setOrigin(0.5).setDepth(7);
        this.tweens.add({ targets: txt, y: txt.y - T * 0.6, alpha: 0, delay: 700, duration: 700, onComplete: () => txt.destroy() });
      }
    }

    /** The animals changed: new ones appear, sold ones go, the others walk to where they are now. */
    setAnimals(list: Animal[]) {
      const seen = new Set<number>();
      for (const a of list) {
        seen.add(a.id);
        let e = animals.get(a.id);
        if (!e) {
          const sprite = this.add.sprite(a.x * T, a.y * T, animalTexture(this, a.kind), "0")
            .setOrigin(0.5, 0.9).setScale(a.kind === "chicken" ? 0.55 : a.kind === "pig" ? 0.65 : 0.75).setDepth(1.95);
          const badge = this.add.text(a.x * T, a.y * T - T, "", { fontSize: "16px" }).setOrigin(0.5).setDepth(3);
          e = { a, sprite, badge, badgeText: "", walkT: 0, left: true };
          animals.set(a.id, e);
        }
        e.a = a;
      }
      for (const [id, e] of animals) if (!seen.has(id)) { e.sprite.destroy(); e.badge.destroy(); animals.delete(id); }
      if (selected?.animal) {
        const a = animals.get(selected.animal.id)?.a;
        if (a) { selected = { ...selected, animal: a }; cb.onSelect(selected); } else deselect();
      }
    }
    /** Every frame: animals walk smoothly to their place; mine show what they need or have. */
    drawAnimals(dt: number) {
      const now = serverNow();
      for (const e of animals.values()) {
        const tx = e.a.x * T, ty = e.a.y * T, dx = tx - e.sprite.x, dy = ty - e.sprite.y;
        const moving = Math.hypot(dx, dy) > 0.5;
        if (Math.abs(dx) > 0.5) e.left = dx < 0;
        e.sprite.x += dx * Math.min(1, dt * 6);
        e.sprite.y += dy * Math.min(1, dt * 6);
        e.walkT = moving ? e.walkT + dt : 0;
        e.sprite.setFrame(moving && Math.floor(e.walkT * 6) % 2 ? "1" : "0").setFlipX(!e.left);
        // over my animals: its food when hungry (small, pale), its product when ready (bobbing)
        let text = "";
        const food = ITEMS[Object.keys(ANIMALS[e.a.kind].feed)[0] as ItemId].icon;
        if (e.a.owner === you) {
          if (e.a.readyAt === null) text = food;
          else if (now >= e.a.readyAt) text = ITEMS[ANIMALS[e.a.kind].product].icon;
        }
        if (text !== e.badgeText) { e.badgeText = text; e.badge.setText(text).setAlpha(text === food ? 0.6 : 1).setFontSize(text === food ? 12 : 18); }
        const bob = text && text !== food ? Math.sin(performance.now() / 250) * 2 : 0;
        e.badge.setPosition(e.sprite.x, e.sprite.y - T * (e.a.kind === "cow" ? 1.15 : 0.95) + bob);
      }
    }
    /** Smoke from a chimney: something was cooked. */
    cooked(i: number) {
      const x = (i % WORLD_W) * T + 25, y = Math.floor(i / WORLD_W) * T + 2;
      if (this.nearMe(i)) play("cook");
      for (let k = 0; k < 5; k++) {
        const puff = this.add.circle(x, y, 4, 0xeeeeee, 0.8).setDepth(6);
        this.tweens.add({ targets: puff, y: y - 30 - k * 6, x: x + (k % 2 ? 6 : -4), scale: 2.5, alpha: 0, delay: k * 150, duration: 1300, onComplete: () => puff.destroy() });
      }
    }
    /** Petting an animal: little hearts and its voice. */
    pet(e: { a: Animal; sprite: Phaser.GameObjects.Sprite }) {
      play(e.a.kind === "chicken" ? "cluck" : e.a.kind === "sheep" ? "baa" : e.a.kind === "pig" ? "oink" : "moo");
      for (let k = 0; k < 3; k++) {
        const h = this.add.text(e.sprite.x + (k - 1) * 8, e.sprite.y - T * 0.6, "❤️", { fontSize: "12px" }).setOrigin(0.5).setDepth(6);
        this.tweens.add({ targets: h, y: h.y - T, alpha: 0, delay: k * 120, duration: 900, onComplete: () => h.destroy() });
      }
    }

    /** A puff of dust at the feet (sand is lighter); skipped over water, off screen and with "less motion". */
    dust(x: number, y: number, big: boolean) {
      const tx = Math.floor(x / T), ty = Math.floor(y / T), tile = tiles[ty * WORLD_W + tx];
      if (calm() || tile === TILE.WATER || tile === TILE.BRIDGE || !this.cameras.main.worldView.contains(x, y)) return;
      const color = tile === TILE.SAND || tile === TILE.FLOTSAM ? 0xf3e6bd : tile === TILE.PATH || tile === TILE.FLOOR ? 0xd8d2c4 : 0xc9b48a;
      const d = this.add.circle(x + (Math.random() - 0.5) * 8, y - 1, big ? 3.5 : 2.2, color, 0.7).setDepth(1.9);
      this.tweens.add({ targets: d, y: d.y - 4, scale: big ? 2.6 : 1.9, alpha: 0, duration: big ? 650 : 420, onComplete: () => d.destroy() });
    }

    /** A present: little hearts fly from the giver to the receiver. */
    hearts(from: string, to: string) {
      const a = players.get(from)?.sprite, b = players.get(to)?.sprite;
      if (!a || !b) return;
      for (let k = 0; k < 5; k++) {
        const h = this.add.text(a.x, a.y - T * 0.6, k % 2 ? "💝" : "❤️", { fontSize: "14px" }).setOrigin(0.5).setDepth(6);
        this.tweens.add({
          targets: h, x: b.x + (k - 2) * 5, y: b.y - T * 0.8, delay: k * 110, duration: 650, ease: "Sine.easeInOut",
          onComplete: () => this.tweens.add({ targets: h, y: h.y - T * 0.6, alpha: 0, duration: 500, onComplete: () => h.destroy() }),
        });
      }
    }

    /** A little burst of stars at a world point (pixels), e.g. when a lighthouse stage is done. */
    sparkle(x: number, y: number) {
      for (let k = 0; k < 10; k++) {
        const s = this.add.text(x, y, k % 3 ? "✨" : "⭐", { fontSize: "16px" }).setOrigin(0.5).setDepth(7);
        const a = (k / 10) * Math.PI * 2;
        this.tweens.add({ targets: s, x: x + Math.cos(a) * T * 1.4, y: y + Math.sin(a) * T * 1.4, alpha: 0, duration: 1100, onComplete: () => s.destroy() });
      }
    }

    /**
     * The visitor from the boat stands on free grass by the market (nobody has to search for them); a tap on them
     * opens their wish. Only a picture: the server doesn't know about the figure.
     */
    placeVisitor() {
      visitor?.sprite.destroy(); visitor?.label.destroy(); visitor = null;
      let market = -1, best = Infinity;
      tiles.forEach((tl, i) => {
        const d = Math.hypot((i % WORLD_W) - HOME.x, Math.floor(i / WORLD_W) - HOME.y);
        if (tl === TILE.MARKET && d < best) { best = d; market = i; }
      });
      if (market < 0) return;
      const mx = market % WORLD_W, my = Math.floor(market / WORLD_W);
      const spot = [[-1, 0], [1, 0], [-2, 0], [2, 0], [-1, -1], [1, -1], [0, -1]]
        .map(([dx, dy]) => ({ x: mx + dx, y: my + dy }))
        .find((p) => [TILE.GRASS, TILE.SAND, TILE.PATH, TILE.FLOOR].includes(tiles[p.y * WORLD_W + p.x] as 0));
      if (!spot) return;
      const x = (spot.x + 0.5) * T, y = (spot.y + 0.5) * T;
      const sprite = this.add.sprite(x, y, figureTexture(this, "visitor", lookCode(5, 2)), frameName("down", 0))
        .setScale(FIGURE_SCALE).setOrigin(0.5, FEET).setDepth(1.96);
      const label = this.add.text(x, y - T * 1.3, "⛵", { fontSize: "18px" }).setOrigin(0.5).setDepth(3);
      visitor = { sprite, label, x: spot.x, y: spot.y };
    }

    /** The world's buildings over their tiles: the finished ones and the one being built. */
    drawLandmarks() {
      const sites: Site[] = built.map((b) => ({ ...b, stage: PROJECT_BY_ID[b.id].stages.length }));
      if (proj) sites.push(proj);
      landmarks?.set(sites.filter((s) => tiles[s.site] === TILE.LANDMARK));
    }

    /** A speech bubble with an emote over a player's head. */
    bubble(id: string, e: string) {
      const p = players.get(id);
      if (!p) return;
      if (Math.hypot(p.target.x - (players.get(you)?.target.x ?? 0), p.target.y - (players.get(you)?.target.y ?? 0)) < 16) play("pop");
      p.bubble?.destroy();
      const b = this.add.container(p.sprite.x, p.sprite.y - T * 1.9).setDepth(6.6);
      const bg = this.add.graphics();
      bg.fillStyle(0xffffff, 0.95).fillRoundedRect(-17, -15, 34, 28, 10).fillTriangle(-5, 12, 5, 12, 0, 19);
      bg.lineStyle(1.5, 0x333333, 0.4).strokeRoundedRect(-17, -15, 34, 28, 10);
      b.add([bg, this.add.text(0, -1, e, { fontSize: "18px" }).setOrigin(0.5)]);
      b.setScale(0.2);
      this.tweens.add({ targets: b, scale: 1, duration: 220, ease: "Back.easeOut" });
      p.bubble = b;
      p.bubbleUntil = performance.now() + 3000;
    }

    /** Tile index i is on screen near my figure (for sounds). */
    nearMe(i: number) {
      const me = players.get(you)?.target;
      return !!me && Math.abs((i % WORLD_W) - me.x) < 12 && Math.abs(Math.floor(i / WORLD_W) - me.y) < 12;
    }

    /** A lucky find: stars burst out of the figure (or the tile `tx`,`ty`), and what was found rises in gold. */
    luckyBurst(gives: Inventory, title = t("lucky"), tx?: number, ty?: number) {
      const me = players.get(you);
      if (!me) return;
      play("lucky");
      const onTile = tx !== undefined && ty !== undefined;
      const x = onTile ? (tx + 0.5) * T : me.sprite.x, y = onTile ? (ty + 0.3) * T : me.sprite.y - T * 0.6;
      for (let k = 0; k < 14; k++) {
        const a = (k / 14) * Math.PI * 2, r = T * (1.2 + Math.random() * 0.8);
        const s = this.add.text(x, y, k % 3 ? "✨" : "⭐", { fontSize: `${12 + Math.random() * 10}px` }).setOrigin(0.5).setDepth(7);
        this.tweens.add({ targets: s, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.8, alpha: 0, scale: 0.4, duration: 900 + Math.random() * 300, ease: "Cubic.easeOut", onComplete: () => s.destroy() });
      }
      const label = (Object.entries(gives) as [ItemId, number][]).map(([k, n]) => `+${n} ${ITEMS[k].icon}`).join(" ");
      const txt = this.add.text(x, y - T * 0.6, `${title} ${label}`, {
        fontSize: "17px", fontStyle: "bold", color: "#ffe066", stroke: "#5a3a00", strokeThickness: 5,
      }).setOrigin(0.5).setDepth(7).setScale(0.3);
      this.tweens.add({ targets: txt, scale: 1, duration: 300, ease: "Back.easeOut" });
      this.tweens.add({ targets: txt, y: txt.y - T * 1.6, alpha: 0, delay: 1400, duration: 900, onComplete: () => txt.destroy() });
    }

    /** "×5" next to the figure while gathering quickly, one thing after another. */
    showCombo(n: number) {
      const me = players.get(you);
      if (!me || n < 3) return;
      const big = n % 10 === 0;
      const color = n >= 20 ? "#ff6bd6" : n >= 10 ? "#ffb02e" : n >= 5 ? "#ffe066" : "#ffffff";
      comboText?.destroy();
      const txt = this.add.text(me.sprite.x + T * 0.9, me.sprite.y - T * 1.2, big ? `${t("combo")} ×${n}!` : `×${n}`, {
        fontSize: big ? "22px" : `${Math.min(24, 14 + n)}px`, fontStyle: "bold", color, stroke: "#000", strokeThickness: 4,
      }).setOrigin(0, 0.5).setDepth(7).setScale(1.6).setAngle(-8);
      comboText = txt;
      this.tweens.add({ targets: txt, scale: 1, duration: 220, ease: "Back.easeOut" });
      this.tweens.add({ targets: txt, alpha: 0, y: txt.y - T * 0.6, delay: 900, duration: 500, onComplete: () => { txt.destroy(); if (comboText === txt) comboText = null; } });
      if (big) play("fanfare");
    }

    /** "+2 🪵 +1 🌳" rising from the figure when the backpack changes. */
    showGain(before: Inventory, after: Inventory) {
      const me = players.get(you);
      if (!me) return;
      const parts: string[] = [];
      for (const k of Object.keys(ITEMS) as ItemId[]) {
        const d = (after[k] ?? 0) - (before[k] ?? 0);
        if (d) parts.push(`${d > 0 ? "+" : "−"}${Math.abs(d)} ${ITEMS[k].icon}`);
      }
      if (!parts.length) return;
      const gained = parts.some((p) => p.startsWith("+"));
      // gathering quickly, one thing after another: a combo, each sound a little higher
      const tNow = performance.now(), byMove = tNow < movedAt + 600; // a move has its own sound
      const gathered = !byMove && (Object.keys(ITEMS) as ItemId[]).some((k) => k !== "coins" && (after[k] ?? 0) > (before[k] ?? 0));
      if (gathered) { combo = tNow - comboAt < 3000 ? combo + 1 : 1; comboAt = tNow; this.showCombo(combo); }
      if (!byMove) { const s = invSound(before, after); if (s) play(s, gathered ? 1 + Math.min(combo - 1, 12) * 0.05 : 1); }
      const txt = this.add.text(me.sprite.x, me.sprite.y - T * 1.7, parts.join("  "), {
        fontSize: "16px", color: gained ? "#fff" : "#ffd0d0", stroke: "#000", strokeThickness: 4,
      }).setOrigin(0.5).setDepth(6);
      this.tweens.add({ targets: txt, y: txt.y - T * 1.4, alpha: 0, delay: 700, duration: 1100, onComplete: () => txt.destroy() });
    }

    /** Ripe crops twinkle: a four-pointed star that grows and shrinks, each at its own pace. */
    /**
     * A tree falls over, a rock crumbles: what stood there is drawn once more and goes away with a little show.
     * Called before the tile changes, so its old picture can still be found.
     */
    tileFx(x: number, y: number, before: number, after: number) {
      const felled = before === TILE.TREE, broken = before === TILE.STONE || before === TILE.ORE || before === TILE.GOLD;
      if ((!felled && !broken) || after === before || calm()) return;
      const f = objectFrame(tiles, x, y);
      if (f < 0) return;
      const tex = this.textures.get("tiles"), key = `f${f}`;
      if (!tex.has(key)) { const p = framePos(f, T); tex.add(key, 0, p.x, p.y, T, T); }
      const cx = (x + 0.5) * T, base = (y + 1) * T;
      const img = this.add.image(cx, base - 2, "tiles", key).setOrigin(0.5, 1).setDepth(1.5);
      if (felled) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        play("fall");
        this.tweens.add({
          targets: img, angle: 86 * dir, duration: 520, ease: "Quad.easeIn",
          onComplete: () => {
            this.crumbs(cx + dir * T * 0.8, base - 6, [0x3f8f3a, 0x2f6f2c, 0x6b4a2b], 9); // leaves and bark where it lands
            this.cameras.main.shake(90, 0.002);
            this.tweens.add({ targets: img, alpha: 0, duration: 260, onComplete: () => img.destroy() });
          },
        });
      } else {
        play("crumble");
        const color = before === TILE.GOLD ? 0xffd34d : before === TILE.ORE ? 0xa0522d : 0x9a9a9a;
        this.crumbs(cx, base - T * 0.4, [color, 0x8a8a8a, 0xbdbdbd], 11);
        this.tweens.add({ targets: img, scaleY: 0.15, scaleX: 1.2, alpha: 0, duration: 280, ease: "Quad.easeIn", onComplete: () => img.destroy() });
      }
    }

    /** Little bits flying out in an arc and falling (leaves, stone chips). */
    crumbs(x: number, y: number, colors: number[], n: number) {
      for (let k = 0; k < n; k++) {
        const s = 2 + Math.random() * 3;
        const bit = this.add.rectangle(x, y, s, s, colors[k % colors.length]).setDepth(2.6);
        const dx = (Math.random() - 0.5) * T * 1.8, up = T * (0.3 + Math.random() * 0.6), spin = (Math.random() - 0.5) * 720;
        this.tweens.addCounter({
          from: 0, to: 1, duration: 450 + Math.random() * 250,
          onUpdate: (tw) => { const q = tw.getValue() ?? 0; bit.setPosition(x + dx * q, y - up * 4 * q * (1 - q) + T * 0.35 * q).setAngle(spin * q); },
          onComplete: () => bit.destroy(),
        });
      }
    }

    /** Every tap gets an answer: a small ring where the finger touched. */
    tapRing(x: number, y: number) {
      const ring = this.add.circle(x * T, y * T, 5).setStrokeStyle(2, 0xffffff, 0.9).setDepth(6);
      this.tweens.add({ targets: ring, scale: 3, alpha: 0, duration: 320, ease: "Quad.easeOut", onComplete: () => ring.destroy() });
    }

    /** The arrow for new players: over the nearest place where the current goal can be done, bobbing. */
    drawHint(now: number) {
      if (now >= nextHint) {
        nextHint = now + 500;
        hintAt = hint ? hintTarget(hint) : null;
        if (!hintAt && myTreasure !== null && !selected) { // no goal to show: point at my treasure when it is close
          const me = players.get(you)?.target, tx = myTreasure % WORLD_W, ty = Math.floor(myTreasure / WORLD_W);
          if (me && !me.flying && Math.hypot(tx + 0.5 - me.x, ty + 0.5 - me.y) < 14) hintAt = { x: tx, y: ty };
        }
        (window as unknown as { __hint: unknown }).__hint = hintAt; // for automated UI tests
      }
      if (!hintAt) { hintArrow?.setVisible(false); return; }
      if (!hintArrow) hintArrow = this.add.text(0, 0, "👇", { fontSize: "26px" }).setOrigin(0.5, 1).setDepth(6.5);
      const bob = calm() ? 0 : Math.abs(Math.sin(now / 220)) * 7;
      hintArrow.setVisible(true).setPosition((hintAt.x + 0.5) * T, hintAt.y * T + 4 - bob);
    }

    twinkle(now: number) {
      const g = this.sparkG ??= this.add.graphics().setDepth(1.05);
      g.clear();
      const v = this.cameras.main.worldView;
      for (const i of ripe) {
        const px = (i % WORLD_W) * T, py = Math.floor(i / WORLD_W) * T;
        if (px < v.x - T || py < v.y - T || px > v.right || py > v.bottom) continue;
        const ph = (i * 0.618) % 1, k = 0.5 + 0.5 * Math.sin(now / 260 + ph * 6.28);
        const cx = px + 26 - 4 * ph, cy = py + 6 + 3 * ph, r = 2 + 4 * k;
        g.fillStyle(0xffffff, 0.55 + 0.45 * k);
        g.fillTriangle(cx - r, cy, cx + r, cy, cx, cy - r * 0.28).fillTriangle(cx - r, cy, cx + r, cy, cx, cy + r * 0.28);
        g.fillTriangle(cx, cy - r, cx, cy + r, cx - r * 0.28, cy).fillTriangle(cx, cy - r, cx, cy + r, cx + r * 0.28, cy);
        g.fillStyle(0xfff3a0, 0.9).fillCircle(cx, cy, 1.4);
      }
      // my treasure: a red ✖ painted on the ground, gently pulsing
      if (myTreasure !== null) {
        const px = (myTreasure % WORLD_W) * T, py = Math.floor(myTreasure / WORLD_W) * T, k = calm() ? 1 : 0.5 + 0.5 * Math.sin(now / 300);
        g.lineStyle(7, 0x5a1a10, 0.35).lineBetween(px + 7, py + 9, px + 25, py + 27).lineBetween(px + 25, py + 9, px + 7, py + 27);
        g.lineStyle(4, 0xd8342a, 0.7 + 0.3 * k).lineBetween(px + 7, py + 7, px + 25, py + 25).lineBetween(px + 25, py + 7, px + 7, py + 25);
      }
      // flotsam on the beach glints now and then, so it catches the eye
      const tx0 = Math.max(0, Math.floor(v.x / T)), tx1 = Math.min(WORLD_W - 1, Math.ceil(v.right / T));
      const ty0 = Math.max(0, Math.floor(v.y / T)), ty1 = Math.min(WORLD_H - 1, Math.ceil(v.bottom / T));
      for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
        const i = ty * WORLD_W + tx;
        if (tiles[i] !== TILE.FLOTSAM) continue;
        const k = Math.max(0, Math.sin(now / 450 + i * 1.7)) ** 3, cx = tx * T + 23, cy = ty * T + 11, r = 1 + 5 * k;
        if (k < 0.05) continue;
        g.fillStyle(0xffffff, 0.9 * k);
        g.fillTriangle(cx - r, cy, cx + r, cy, cx, cy - r * 0.28).fillTriangle(cx - r, cy, cx + r, cy, cx, cy + r * 0.28);
        g.fillTriangle(cx, cy - r, cx, cy + r, cx - r * 0.28, cy).fillTriangle(cx, cy - r, cx, cy + r, cx + r * 0.28, cy);
      }
      // bees buzzing around each beehive on screen (not with "less motion")
      if (calm()) return;
      for (const i of hives) {
        const px = (i % WORLD_W) * T, py = Math.floor(i / WORLD_W) * T;
        if (px < v.x - T * 2 || py < v.y - T * 2 || px > v.right + T || py > v.bottom + T) continue;
        for (let k = 0; k < 3; k++) {
          const s = 1 + k * 0.23, ph = i * 0.37 + k * 2.1;
          const bx = px + 16 + 13 * Math.sin(now / 520 * s + ph), by = py + 10 + 7 * Math.sin(now / 330 * s + ph * 1.7);
          g.fillStyle(0xffffff, 0.7).fillEllipse(bx, by - 2, 3, 2);
          g.fillStyle(0xf5c518).fillEllipse(bx, by, 4, 3);
          g.fillStyle(0x2b2b2b).fillRect(bx - 0.4, by - 1.5, 1, 3);
        }
      }
    }

    /**
     * Whose is what: a thin edge in the builder's colour around each group of things one player built (only when
     * more than one player has built here; alone on an island it would only be clutter).
     */
    drawOwners(g: Phaser.GameObjects.Graphics) {
      let first: string | undefined, several = false;
      for (const by of builtBy.values()) { if (first === undefined) first = by; else if (by !== first) { several = true; break; } }
      if (!several) return;
      const v = this.cameras.main.worldView, x0 = Math.floor(v.x / T) - 1, y0 = Math.floor(v.y / T) - 1;
      const x1 = Math.ceil(v.right / T) + 1, y1 = Math.ceil(v.bottom / T) + 1;
      const colors = new Map<string, number>();
      for (let y = Math.max(0, y0); y <= Math.min(WORLD_H - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(WORLD_W - 1, x1); x++) {
        const i = y * WORLD_W + x, by = builtBy.get(i);
        if (!by) continue;
        let c = colors.get(by);
        if (c === undefined) colors.set(by, (c = ownerColor(by)));
        const other = (dx: number, dy: number) => {
          const nx = x + dx, ny = y + dy;
          return nx < 0 || ny < 0 || nx >= WORLD_W || ny >= WORLD_H || builtBy.get(ny * WORLD_W + nx) !== by;
        };
        const px = x * T, py = y * T, a = 1.5, b = T - 1.5;
        const up = other(0, -1), down = other(0, 1), left = other(-1, 0), right = other(1, 0);
        // a line runs on into the next tile of the same group, so a long fence gets one unbroken edge
        const x0 = px + (left ? a : 0), x1 = px + (right ? b : T), y0 = py + (up ? a : 0), y1 = py + (down ? b : T);
        g.lineStyle(2, c, by === you ? 0.45 : 0.7); // others' things a little clearer: those I can't change
        if (up) g.lineBetween(x0, py + a, x1, py + a);
        if (down) g.lineBetween(x0, py + b, x1, py + b);
        if (left) g.lineBetween(px + a, y0, px + a, y1);
        if (right) g.lineBetween(px + b, y0, px + b, y1);
      }
    }

    drawCrops() {
      const g = this.cropsG;
      g.clear();
      this.drawOwners(g);
      // gates: a green knob on mine (I can go through), a red one and a little padlock on other players' gates
      // (the lock says it without colour, too)
      for (const [i, by] of builtBy) {
        if (tiles[i] !== TILE.GATE) continue;
        const gx = (i % WORLD_W) * T, gy = Math.floor(i / WORLD_W) * T;
        g.fillStyle(by === you ? 0x3fd65a : 0xe04848).fillCircle(gx + 20, gy + 17, 2.5);
        if (by !== you) {
          g.lineStyle(1.5, 0x2b2b2b).strokeCircle(gx + 16, gy + 22, 2.2); // shackle (its lower half hides behind the body)
          g.fillStyle(0xd9b44a).fillRect(gx + 13, gy + 22, 6, 5);
          g.fillStyle(0x2b2b2b).fillRect(gx + 15.5, gy + 23.5, 1, 2); // keyhole
        }
      }
      // rammed wooden buildings: cracks, more with every hit
      for (const [i, hits] of damage) {
        const px = (i % WORLD_W) * T, py = Math.floor(i / WORLD_W) * T;
        g.lineStyle(2, 0x2b1a0a, 0.9);
        const cracks = [[6, 6, 14, 16, 10, 26], [24, 4, 18, 14, 26, 24], [12, 10, 22, 20, 16, 28], [4, 18, 12, 22, 8, 30]];
        for (const c of cracks.slice(0, Math.min(4, hits + 1))) g.beginPath().moveTo(px + c[0], py + c[1]).lineTo(px + c[2], py + c[3]).lineTo(px + c[4], py + c[5]).strokePath();
      }
      const now = serverNow();
      ripe = [];
      hives = [];
      for (const [i, c] of crops) {
        const def = CROPS[c.type];
        if (!def) continue;
        const px = (i % WORLD_W) * T, py = Math.floor(i / WORLD_W) * T, cx = px + T / 2;
        const p = Math.min(1, (now - c.at) / def.growMs);
        if (def.hive) { // honey in a beehive: a bar while the bees work, then honey running down the skep
          hives.push(i);
          if (p < 1) {
            g.fillStyle(0x000000, 0.45).fillRect(px + 6, py + 29, T - 12, 3);
            g.fillStyle(0xffc93c, 0.95).fillRect(px + 6, py + 29, (T - 12) * p, 3);
            continue;
          }
          g.fillStyle(0xf2a51a, 0.95).fillEllipse(cx, py + 6, 10, 4);
          for (const [dx, len] of [[-5, 9], [1, 13], [5, 7]]) g.fillRect(cx + dx, py + 6, 2, len).fillCircle(cx + dx + 1, py + 6 + len, 1.6);
          ripe.push(i);
          continue;
        }
        if (c.type === "tree") { // sapling growing into a tree
          g.fillStyle(0x6d4c2f).fillRect(px + 15, py + 30 - (6 + 10 * p), 3, 6 + 10 * p);
          g.fillStyle(0x3fa34d).fillCircle(px + 16, py + 30 - (6 + 10 * p), 4 + 6 * p);
          continue;
        }
        if (p < 1) {
          if (c.wet) { // watered: darker, damp soil with a few drops
            g.fillStyle(0x2a1a0e, 0.35).fillRect(px + 2, py + 2, T - 4, T - 4);
            g.fillStyle(0x8fd0ff, 0.9).fillCircle(px + 6, py + 7, 1.5).fillCircle(px + 26, py + 10, 1.5).fillCircle(px + 8, py + 24, 1.2);
          }
          // growing: 4 visible stages (seed, sprout, young plant, almost ripe), plus a progress bar
          drawStage(g, c.type, Math.floor(p * 4), cx, py);
          g.fillStyle(0x000000, 0.45).fillRect(px + 4, py + 28, T - 8, 3);
          g.fillStyle(0xffffff, 0.9).fillRect(px + 4, py + 28, (T - 8) * p, 3);
          continue;
        }
        // ripe
        if (c.type === "wheat") {
          for (const dx of [-8, 0, 8]) g.fillStyle(0xe6b422).fillRect(cx + dx - 1, py + 8, 3, 20).fillEllipse(cx + dx, py + 7, 6, 10);
        } else if (c.type === "carrot") {
          for (const dx of [-7, 7]) {
            g.fillStyle(0x3fae3f).fillTriangle(cx + dx - 5, py + 8, cx + dx + 5, py + 8, cx + dx, py + 18);
            g.fillStyle(0xf08a24).fillTriangle(cx + dx - 4, py + 16, cx + dx + 4, py + 16, cx + dx, py + 29);
          }
        } else if (c.type === "pumpkin") {
          g.fillStyle(0x3fae3f).fillRect(cx - 1, py + 5, 3, 6);
          g.fillStyle(0xe8771e).fillEllipse(cx, py + 19, 24, 18);
          g.fillStyle(0xc65f12).fillRect(cx - 1, py + 11, 2, 16).fillRect(cx - 7, py + 13, 2, 12).fillRect(cx + 5, py + 13, 2, 12);
        } else if (c.type === "strawberry") { // a low bush with red berries
          g.fillStyle(0x3fae3f).fillEllipse(cx, py + 20, 26, 14);
          for (const [dx, dy] of [[-7, 20], [1, 24], [8, 19], [-2, 16]]) {
            g.fillStyle(0xe23a3a).fillTriangle(cx + dx - 3, py + dy - 2, cx + dx + 3, py + dy - 2, cx + dx, py + dy + 4);
            g.fillStyle(0x3fae3f).fillRect(cx + dx - 1, py + dy - 4, 2, 2);
          }
        } else if (c.type === "sunflower") { // a tall stalk with a big yellow head
          g.fillStyle(0x3f9e3a).fillRect(cx - 1, py + 10, 3, 20).fillEllipse(cx - 5, py + 22, 8, 4).fillEllipse(cx + 6, py + 19, 8, 4);
          g.fillStyle(0xffcc22);
          for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; g.fillCircle(cx + Math.cos(a) * 6, py + 8 + Math.sin(a) * 6, 3); }
          g.fillStyle(0x6b3d12).fillCircle(cx, py + 8, 4.5);
        } else if (c.type === "corn") { // two tall green plants with yellow cobs
          for (const dx of [-6, 6]) {
            g.fillStyle(0x4f9e3a).fillRect(cx + dx - 1, py + 4, 3, 26).fillTriangle(cx + dx, py + 18, cx + dx - 8, py + 12, cx + dx - 1, py + 22);
            g.fillStyle(0xf2cf3a).fillEllipse(cx + dx + 3, py + 15, 5, 11);
            g.fillStyle(0x8fbf4a).fillTriangle(cx + dx + 1, py + 20, cx + dx + 6, py + 20, cx + dx + 3, py + 9);
          }
        } else if (c.type === "cabbage") { // a round pale-green head with leaves around it
          g.fillStyle(0x4f9e3a).fillEllipse(cx - 7, py + 22, 12, 8).fillEllipse(cx + 7, py + 22, 12, 8);
          g.fillStyle(0x9fd47a).fillCircle(cx, py + 18, 9);
          g.fillStyle(0x7fbf5a).fillCircle(cx - 2, py + 17, 5);
          g.lineStyle(1, 0x5f9e4a).strokeCircle(cx, py + 18, 9);
        }
        ripe.push(i); // ready to harvest: it twinkles (twinkle(), every frame)
      }
    }

    update() {
      const now = performance.now();
      if (now >= nextCropDraw) { this.drawCrops(); nextCropDraw = now + 500; }
      const me = players.get(you);
      this.drawAnimals(this.game.loop.delta / 1000);
      this.twinkle(now);
      this.drawHint(now);
      bobber?.update();
      const fixed = (window as unknown as { __dayTime?: number }).__dayTime; // test hook, as in ambient.ts
      const lights = [...players.values()].map((p) => ({ x: p.sprite.x, y: p.sprite.y }));
      if (landmarks) lights.push(...landmarks.update(now, darkness(fixed ?? dayTime(serverNow())), calm()));
      for (const i of lanterns) lights.push({ x: (i % WORLD_W + 0.5) * T, y: Math.floor(i / WORLD_W) * T + T * 0.5 });
      this.ambient?.update(this.cameras.main, lights);

      // Camera limits: the map plus a sea border; when zoomed out further than the map, keep the map centred.
      const cam = this.cameras.main;
      const vw = cam.width / cam.zoom, vh = cam.height / cam.zoom;
      const bw = Math.max(MAP_W, vw), bh = Math.max(MAP_H, vh);
      cam.setBounds(-2 * T - (bw - MAP_W) / 2, -2 * T - (bh - MAP_H) / 2, bw, bh);
      // Keep the figure in the middle of the part of the screen that menus don't cover.
      const wantOffset = -bottomInset / 2 / cam.zoom;
      cam.followOffset.y += (wantOffset - cam.followOffset.y) * 0.15;
      // While the player is tapping tiles (repeat mode, waiting actions, or a tap in the last few seconds)
      // the camera only moves when the figure gets near the edge, so the map doesn't slide under the finger.
      const walking = !!me && Math.hypot(me.target.x * T - me.sprite.x, me.target.y * T - me.sprite.y) > 1;
      const tapping = !!armed || queued.size > 0 || (now - lastTapAt < 2500) || (walking && now - lastTapAt < 15000);
      if (tapping) {
        const dw = vw * 0.7, dh = Math.max(T, (cam.height - bottomInset) / cam.zoom * 0.6);
        // (not cam.setDeadzone: that snaps the camera onto the figure)
        if (!cam.deadzone) cam.deadzone = new Phaser.Geom.Rectangle(cam.midPoint.x - dw / 2, cam.midPoint.y - dh / 2, dw, dh);
        else { cam.deadzone.width = dw; cam.deadzone.height = dh; }
      } else if (cam.deadzone) cam.deadzone = null; // back to following smoothly

      // Keyboard (desktop)
      const k = this.keys;
      let x = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
      let y = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
      if ((x || y) && !following) setFollow(true);

      // Overlay: reach circle, tap feedback, finger marker
      const o = this.overlay;
      o.clear();
      if (me) { // the tiles the figure can work on right now: its own and the 8 around it
        const fx = Math.floor(me.target.x) - REACH, fy = Math.floor(me.target.y) - REACH, n = 2 * REACH + 1;
        // only the corners, softly: it shows the reach without boxing the figure in
        const x0 = fx * T, y0 = fy * T, x1 = x0 + n * T, y1 = y0 + n * T, c = T * 0.35;
        o.lineStyle(2, 0xffffff, 0.35).beginPath()
          .moveTo(x0, y0 + c).lineTo(x0, y0).lineTo(x0 + c, y0).moveTo(x1 - c, y0).lineTo(x1, y0).lineTo(x1, y0 + c)
          .moveTo(x1, y1 - c).lineTo(x1, y1).lineTo(x1 - c, y1).moveTo(x0 + c, y1).lineTo(x0, y1).lineTo(x0, y1 - c).strokePath();
      }
      if (selected) o.lineStyle(3, 0xffe066, 1).strokeRect(selected.x * T + 1, selected.y * T + 1, T - 2, T - 2);
      if (flash && now < flash.until) {
        o.lineStyle(3, flash.ok ? 0xffffff : 0xff5555, 0.9).strokeRect(flash.x * T + 1, flash.y * T + 1, T - 2, T - 2);
      }
      for (const i of queued) { // waiting actions: dashed-looking orange frame
        const qx = (i % WORLD_W) * T, qy = Math.floor(i / WORLD_W) * T;
        o.lineStyle(2, 0xffa64d, 0.95).strokeRect(qx + 3, qy + 3, T - 6, T - 6);
        o.fillStyle(0xffa64d, 0.25).fillRect(qx + 3, qy + 3, T - 6, T - 6);
      }
      if (routeTarget) o.lineStyle(2, 0xffffff, 0.7).strokeCircle(routeTarget.x * T + T / 2, routeTarget.y * T + T / 2, T * 0.3);

      if (!x && !y && dragPtr && me) {
        // Walk toward the finger; slow down and stop as the figure reaches it.
        const w = this.cameras.main.getWorldPoint(dragPtr.x, dragPtr.y);
        const dx = (w.x - me.sprite.x) / T, dy = (w.y - me.sprite.y) / T;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.2) {
          const speed = Math.min(1, dist / 1.2);
          // on a tractor: only the 8 straight directions (straight rows for fields), not every wiggle of the finger
          let a = Math.atan2(dy, dx);
          if (me.target.tractor && !me.target.flying) a = Math.round(a / (Math.PI / 4)) * (Math.PI / 4);
          x = Math.round(Math.cos(a) * speed * 100) / 100;
          y = Math.round(Math.sin(a) * speed * 100) / 100;
        }
        o.lineStyle(2, 0xffffff, 0.6).strokeCircle(w.x, w.y, T * 0.45);
      }

      // Send direction changes, at most 20 per second (a stop is always sent at once), with my clock time: the
      // server says which of my steering its positions include (state.ct), so the prediction can be checked.
      if ((x !== sentDir.x || y !== sentDir.y) && (now - lastSend >= 50 || (!x && !y))) {
        sentDir = { x, y };
        lastSend = now;
        send({ t: "input", dx: x, dy: y, ct: Math.round(now) });
      }
      const dt = Math.min(0.25, this.game.loop.delta / 1000);
      if (me) this.predict(me, dt, now);

      const rt = now - (clockOffset ?? 0) - INTERP_MS; // the server time others are drawn at
      for (const e of players.values()) {
        // where to draw it: my prediction while I steer, else gliding between the server's positions
        const mine = e === me && predicting;
        const at = mine ? { x: pred.x, y: pred.y, p: e.target } : this.sampleAt(e, rt);
        if (mine !== e.predicted) { e.offX = e.dx - at.x; e.offY = e.dy - at.y; e.predicted = mine; } // hand over softly
        const fade = Math.exp(-dt * 10);
        e.offX *= fade; e.offY *= fade;
        const nx = at.x + e.offX, ny = at.y + e.offY;
        e.vx = (nx - e.dx) / Math.max(0.001, dt); e.vy = (ny - e.dy) / Math.max(0.001, dt);
        e.dx = nx; e.dy = ny;
        this.rideChange(e, e.view, at.p);
        e.view = at.p;
        const ox = e.sprite.x, oy = e.sprite.y;
        e.sprite.setPosition(nx * T, ny * T);
        // walking frames: look the way it moves, step while moving
        const vx = e.sprite.x - ox, vy = e.sprite.y - oy;
        const speed = Math.hypot(e.vx, e.vy); // tiles per second
        const moving = speed > 0.4;
        if (moving) {
          e.facing = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? "right" : "left") : vy > 0 ? "down" : "up";
          e.walkT += dt * Math.min(1.5, Math.max(0.6, speed / 4)); // steps keep pace with the speed
        } else e.walkT = 0;
        const v = e.view, flying = !!v.flying, riding = !!v.tractor && !flying;
        if (e === me) { // my engine: silent while standing, louder the faster I go
          const want = flying ? Math.max(0.3, Math.min(1, speed / 8)) : riding ? Math.min(1, speed / 4) : 0;
          engineLoad += (want - engineLoad) * 0.1;
          engineLevel(engineLoad < 0.05 ? 0 : engineLoad);
        }
        // the way it points: turns smoothly toward where it goes (a vehicle keeps it while standing)
        let turn = 0;
        if (speed > 0.6) {
          let d = Math.atan2(vy, vx) - e.heading;
          d = Math.atan2(Math.sin(d), Math.cos(d));
          turn = d * Math.min(1, dt * (riding ? 7 : 9));
          e.heading += turn;
        }
        e.label.setPosition(e.sprite.x, e.sprite.y - T * 1.45);
        // on a tractor: the tractor below (the seat at the back is where the figure is), the farmer small on top
        const fx = Math.cos(e.heading), fy = Math.sin(e.heading);
        const rumble = riding && moving ? Math.sin(now / 45) * 0.6 : 0;
        e.ride.setVisible(riding).setRotation(e.heading).setPosition(e.sprite.x + fx * T * 0.25, e.sprite.y - 2 + fy * T * 0.25 + rumble);
        const hitched = riding && !!v.trailer;
        e.trail.setVisible(hitched);
        if (hitched) { // pulled by its bar from the back of the tractor: swings out in curves, follows the track
          const hx = e.sprite.x - fx * T * 0.3, hy = e.sprite.y - 2 - fy * T * 0.3, bar = T * 0.5;
          if (e.trailX === undefined || e.trailY === undefined || Math.hypot(e.trailX - hx, e.trailY - hy) > T * 2) {
            e.trailX = hx - fx * bar; e.trailY = hy - fy * bar;
          }
          const ddx = e.trailX - hx, ddy = e.trailY - hy, dd = Math.hypot(ddx, ddy) || 1;
          e.trailX = hx + (ddx / dd) * bar; e.trailY = hy + (ddy / dd) * bar;
          e.trail.setRotation(Math.atan2(hy - e.trailY, hx - e.trailX)).setPosition(e.trailX, e.trailY);
        } else e.trailX = e.trailY = undefined;
        // on a tractor the farmer sits small on the seat and doesn't step; walking: 8 steps a second
        const step = moving && !riding ? Math.floor(e.walkT * 8) % 4 : 0;
        if (riding) e.facing = Math.abs(fx) > Math.abs(fy) ? (fx > 0 ? "right" : "left") : fy > 0 ? "down" : "up";
        e.sprite.setFrame(frameName(e.facing, step));
        // a little dust at every footstep (more behind a tractor); none in the air or over water
        if (moving && !flying && (riding ? Math.random() < 0.25 : step !== e.step && step % 2 === 1)) this.dust(e.sprite.x - (riding ? fx * T * 0.35 : 0), e.sprite.y - (riding ? fy * T * 0.35 : 0), riding);
        e.step = step;
        e.sprite.setScale(riding ? FIGURE_SCALE * 0.62 : FIGURE_SCALE).setOrigin(0.5, riding ? 1.02 : FEET);
        // the plane: climbs after take-off, comes down while landing (alt), nose toward where it flies, leaning
        // into turns
        if (v.landing) e.alt = Math.max(0, e.alt - dt / (LAND_MS / 1000));
        else e.alt = Math.max(0, Math.min(1, e.alt + (flying ? dt : -dt) / 1.2));
        e.bank += (Math.max(-1, Math.min(1, turn / Math.max(0.001, dt) / 3)) - e.bank) * Math.min(1, dt * 6);
        const inAir = flying || e.alt > 0;
        const h = e.alt * e.alt * (3 - 2 * e.alt); // smooth start and end
        const cruise = flying && !v.landing ? Math.sin(now / 300) * 2 * h : 0;
        e.plane.setVisible(inAir).setRotation(e.heading).setScale(0.36 + 0.18 * h, (0.36 + 0.18 * h) * (1 - 0.3 * Math.abs(e.bank) * h))
          .setPosition(e.sprite.x, e.sprite.y - T * 0.15 - T * 0.9 * h + cruise);
        e.shadow.setVisible(inAir).setPosition(e.sprite.x, e.sprite.y + 4).setScale(1 - 0.35 * h).setAlpha(0.6 + 0.4 * (1 - h));
        e.sprite.setVisible(!inAir);
        if (inAir) e.label.setY(e.sprite.y - T * (0.9 + 0.9 * h));
        this.drawPet(e, dt, inAir);
        if (e.bubble) {
          if (now > (e.bubbleUntil ?? 0)) { const b = e.bubble; e.bubble = undefined; this.tweens.add({ targets: b, alpha: 0, scale: 0.5, duration: 200, onComplete: () => b.destroy() }); }
          else e.bubble.setPosition(e.label.x, e.label.y - T * 0.75);
        }
      }
    }

    /**
     * The companion: stays a step behind its person (only drawn here, the server just says which one is along).
     * It runs when left behind, sits when they stand, and waits out a flight.
     */
    drawPet(e: PlayerEntry, dt: number, inAir: boolean) {
      const id = petOf(e.view.pet);
      if (!id || inAir) { e.pet?.destroy(); e.pet = undefined; return; }
      const tx = e.sprite.x, ty = e.sprite.y;
      if (e.pet && e.pet.texture.key !== `pet-${id}`) { e.pet.destroy(); e.pet = undefined; }
      e.pet ??= this.add.sprite(tx + T * 0.8, ty, petTexture(this, id), "0").setOrigin(0.5, 0.9).setScale(0.75);
      const dx = tx - e.pet.x, dy = ty - e.pet.y, d = Math.hypot(dx, dy), gap = T * 0.9;
      let moved = 0;
      if (d > T * 8) e.pet.setPosition(tx + T * 0.8, ty); // a jump (back to the start): it comes along
      else if (d > gap) {
        moved = (d - gap) * Math.min(1, dt * 7);
        e.pet.x += (dx / d) * moved; e.pet.y += (dy / d) * moved;
      }
      e.petRun = moved > 0.3 ? (e.petRun ?? 0) + dt : 0;
      if (Math.abs(dx) > 2) e.pet.setFlipX(dx > 0);
      // behind or in front of its person, whichever stands further down
      e.pet.setFrame(e.petRun && Math.floor(e.petRun * 9) % 2 ? "1" : "0").setDepth(e.pet.y < ty ? 1.97 : 2.02);
    }

    /** Is the player steering by hand right now (stick, finger or keys)? */
    steering() { return sentDir.x !== 9 && (sentDir.x !== 0 || sentDir.y !== 0); }

    /** My figure while I steer: moved here at once by the server's own rules; remembered for reconcile. */
    predict(me: NonNullable<ReturnType<typeof players.get>>, dt: number, now: number) {
      if (!predicting && this.steering() && !me.target.landing) {
        predicting = true;
        Object.assign(pred, { x: me.dx, y: me.dy, vx: me.vx, vy: me.vy }); // from where it is drawn now
        predHist = [];
      }
      if (!predicting) return;
      const d = this.steering() ? sentDir : { x: 0, y: 0 };
      steer(pred, d.x, d.y, { flying: !!me.target.flying, tractor: !!me.target.tractor }, dt, canWalk);
      predHist.push({ t: now, x: pred.x, y: pred.y });
      while (predHist.length > 2 && predHist[0].t < now - 2000) predHist.shift();
      // let go and standing: the server's position takes over again (softly), so nothing can stay off
      if (this.steering() || pred.vx || pred.vy) stillSince = null;
      else if ((stillSince ??= now) < now - 400) predicting = false;
    }

    /**
     * The server's position of me includes my steering up to my clock time `ct`: compare it with where my prediction
     * was then, and move the prediction (and its past) part of the way, so a difference melts away unseen. A big
     * one (a wall the server knew about, being pushed back) is taken over at once.
     */
    reconcile(server: PlayerState, ct: number) {
      const k = predHist.findIndex((h) => h.t >= ct);
      if (k === 0 || !predHist.length) return; // older than what is remembered: nothing to compare with
      let px: number, py: number;
      if (k < 0) { // newer than the last frame (a slow phone draws seldom): from there on at the current speed
        const last = predHist[predHist.length - 1], ahead = Math.min(0.25, (ct - last.t) / 1000);
        px = last.x + pred.vx * ahead; py = last.y + pred.vy * ahead;
      } else {
        const a = predHist[k - 1], b = predHist[k], f = (ct - a.t) / Math.max(1, b.t - a.t);
        px = a.x + (b.x - a.x) * f; py = a.y + (b.y - a.y) * f;
      }
      const ex = server.x - px, ey = server.y - py;
      const err = Math.hypot(ex, ey);
      if (err < 0.02) return;
      const part = err > 2 ? 1 : 0.25;
      pred.x += ex * part; pred.y += ey * part;
      for (const h of predHist) { h.x += ex * part; h.y += ey * part; }
    }

    /** Where a figure was at server time `rt`: between the two positions around it (or the nearest one). */
    sampleAt(e: NonNullable<ReturnType<typeof players.get>>, rt: number): { x: number; y: number; p: PlayerState } {
      const b = e.buf;
      if (!b.length) return { x: e.target.x, y: e.target.y, p: e.target };
      if (rt <= b[0].t) return { x: b[0].p.x, y: b[0].p.y, p: b[0].p };
      for (let i = b.length - 2; i >= 0; i--) {
        if (b[i].t > rt) continue;
        const f = (rt - b[i].t) / (b[i + 1].t - b[i].t), p = b[i].p, q = b[i + 1].p;
        return { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, p };
      }
      const last = b[b.length - 1].p; // a message is late: wait there
      return { x: last.x, y: last.y, p: last };
    }

    /** Getting in: the vehicle points the way it stood; a hitched trailer starts where it stood. */
    rideChange(e: NonNullable<ReturnType<typeof players.get>>, was: PlayerState, now: PlayerState) {
      const near = (kind: string) => {
        const v = lastParked.get(`${now.id}/${kind}`);
        return v && Math.hypot(v.x - now.x, v.y - now.y) < 2 ? v : undefined;
      };
      if (now.tractor && !was.tractor) { const v = near("tractor"); if (v?.h !== undefined) e.heading = v.h; }
      if (now.flying && !was.flying) { const v = near("plane"); if (v?.h !== undefined) e.heading = v.h; }
      if (now.trailer && !was.trailer) { const v = near("trailer"); if (v) { e.trailX = v.x * T; e.trailY = v.y * T; } }
    }
  }

  /** Zoom to `z`, keeping the world point under screen position (sx, sy) in place (or the figure, if following). */
  function zoomAt(sx: number, sy: number, z: number) {
    const cam = scene?.cameras.main;
    if (!cam) return;
    z = Math.min(MAX_ZOOM, Math.max(minZoom(), z));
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

  /** What I can do on tile i (built things of other players can't be changed). */
  const tileNear = (i: number) => (dx: number, dy: number) => {
    const x = (i % WORLD_W) + dx, y = Math.floor(i / WORLD_W) + dy;
    return x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H ? TILE.WATER : tiles[y * WORLD_W + x];
  };
  const optionsAt = (i: number, now = serverNow()): ActionOption[] => {
    if (i === myTreasure) return [{ id: "dig", cost: {}, gives: {} }]; // my map's ✖: dig first, whatever is on it
    const owner = builtBy.get(i);
    if (owner && owner !== you) { // someone else's: only a tractor can do something about it
      return RAM_HP[tiles[i]] && players.get(you)?.target.tractor ? [{ id: "ram", cost: {}, gives: {} }] : [];
    }
    return actionsAt(tiles[i], crops.get(i), now, tileNear(i));
  };
  const othersBuilt = (i: number) => { const o = builtBy.get(i); return !!o && o !== you; };
  /** "Not yours": with the builder's name when it is known. */
  const notYours = (i: number) => { const n = ownerName(builtBy.get(i) ?? ""); return n ? t("notYoursBy", n) : t("notYours"); };
  const inText = (ms: number) => { const s = Math.max(1, Math.ceil(ms / 1000)); return s >= 90 ? `${Math.round(s / 60)} min` : `${s} s`; };
  /** A beehive's state: honey ready, or how long the bees still need and what the flowers around it do. */
  function hiveText(i: number, crop: Crop) {
    const left = CROPS.honey.growMs - (serverNow() - crop.at);
    if (left <= 0) return t("hiveRipe");
    const x = i % WORLD_W, y = Math.floor(i / WORLD_W), inside = (x: number, y: number) => x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H;
    const n = flowersNear((x, y) => (inside(x, y) ? tiles[y * WORLD_W + x] : TILE.WATER), (x, y) => (inside(x, y) ? crops.get(y * WORLD_W + x) : undefined), x, y);
    return `${t("hiveBusy", inText(left))} · ${n ? t("hiveFlowers", n, Math.round(n * HIVE_FLOWER_SAVE * 100)) : t("hiveNoFlowers")}`;
  }
  /** "What is this?": the tile's name and what it is for, the crop on it, and whose it is. */
  function infoAt(x: number, y: number): string {
    const i = y * WORLD_W + x, tile = x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H ? TILE.WATER : tiles[i];
    const site = tile === TILE.LANDMARK ? (proj?.site === i ? proj : built.find((b) => b.site === i)) : undefined;
    const parts = [site ? `${PROJECT_BY_ID[site.id].icon} ${projectName(site.id)}: ${built.includes(site as Landmark) ? projectGood(site.id) : tileInfo(tile)}` : `${tileName(tile)}: ${tileInfo(tile)}`];
    const crop = crops.get(i), def = crop && CROPS[crop.type];
    if (crop && def?.hive) parts.push(hiveText(i, crop));
    else if (crop && def) {
      const left = def.growMs - (serverNow() - crop.at);
      parts.push(left > 0 ? t("growing", cropName(crop.type), inText(left)) + (crop.wet ? " 💧" : "") : t("infoRipe", cropName(crop.type)));
    }
    const by = builtBy.get(i);
    if (by) parts.push(by === you ? t("ownMine") : t("ownBy", ownerName(by) ?? t("someone")));
    else if (tile === TILE.LANDMARK) parts.push(t("ownAll"));
    return parts.join(" · ");
  }
  /** Walkable for me: not solid, or my own gate. */
  const canWalk = (i: number) => !!players.get(you)?.target.flying || !isSolid(tiles[i]) || (tiles[i] === TILE.GATE && builtBy.get(i) === you);
  const near = (i: number) => {
    const me = players.get(you)?.target;
    return !!me && Math.max(Math.abs(Math.floor(me.x) - (i % WORLD_W)), Math.abs(Math.floor(me.y) - Math.floor(i / WORLD_W))) <= REACH;
  };
  /** The market tile closest to me. */
  const nearestMarket = () => {
    const me = players.get(you)?.target;
    let best = -1, bestD = Infinity;
    tiles.forEach((t, i) => {
      if (t !== TILE.MARKET || !me) return;
      const d = Math.hypot((i % WORLD_W) - me.x, Math.floor(i / WORLD_W) - me.y);
      if (d < bestD) { best = i; bestD = d; }
    });
    return best;
  };

  /** Show the action bar for tile (x, y). */
  function select(x: number, y: number) {
    const i = y * WORLD_W + x;
    const options = optionsAt(i).filter((o) => !TAP_ACTIONS.has(o.id));
    selected = options.length ? { x, y, tile: tiles[i], crop: crops.get(i), options } : null;
    cb.onSelect(selected);
  }
  function deselect() {
    if (selected) { selected = null; cb.onSelect(null); }
  }

  /** The server walks the figure there (and acts on arrival), so network delay can't make it overshoot. */
  function walk(x: number, y: number, action: string | null) {
    send({ t: "goto", x, y, action });
    const me = players.get(you)?.target;
    routeTarget = action ? null : { x, y }; // waiting actions have their own markers
    if (!following) setFollow(true);
  }

  /**
   * Tap on tile (x, y). Trees, rocks and ripe crops: walk there and do it straight away.
   * Anything else: walk there and show what can be done on that tile in the action bar.
   */
  /** (fx, fy): exactly where the finger was, in tiles (for things that stand between tiles, like animals). */
  function onTap(x: number, y: number, fx = x + 0.5, fy = y + 0.5) {
    const me = players.get(you);
    if (!me || x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
    if (bobber) { // a line is out: any tap reels in (right after the tug: a better catch)
      send({ t: "reel" });
      bobber.destroy();
      bobber = null;
      return;
    }
    scene?.tapRing(fx, fy);
    play("tap");
    const i = y * WORLD_W + x;
    const crop = crops.get(i);
    // Somebody else's plane right there, and I have a rocket: shoot at it.
    if (!me.target.flying && (lastInv?.rocket ?? 0) > 0) {
      const plane = [...players.entries()].find(([id, e]) => id !== you && e.target.flying
        && Math.hypot(e.target.x - (x + 0.5), e.target.y - 1 - (y + 0.5)) < 1.6); // the plane is drawn a tile above its position
      if (plane) { flash = { x, y, until: performance.now() + 300, ok: true }; send({ t: "shoot", at: plane[0] }); return; }
    }
    if (me.target.flying) { // in the air: fly there and land (next to a market: open it)
      flash = { x, y, until: performance.now() + 300, ok: true };
      walk(x, y, null);
      if (tiles[i] === TILE.MARKET) cb.onOpen("market", i);
      else deselect();
      return;
    }
    // another player: give them something
    if (!armed) {
      let other: string | null = null, bestD = 0.7;
      for (const [id, e] of players) {
        if (id === you || e.target.flying) continue;
        const d = Math.hypot(e.sprite.x / T - fx, e.sprite.y / T - 0.45 - fy); // the figure's middle, not its feet
        if (d < bestD) { other = id; bestD = d; }
      }
      if (other) {
        flash = { x, y, until: performance.now() + 300, ok: true };
        selected = { x, y, tile: tiles[i], options: [], player: { id: other, name: players.get(other)!.target.name } };
        cb.onSelect(selected);
        return;
      }
    }
    // the lighthouse: what it still needs (brought at the market)
    if (!armed && tiles[i] === TILE.LANDMARK) {
      flash = { x, y, until: performance.now() + 300, ok: true };
      deselect();
      cb.onOpen("project", i);
      return;
    }
    // an animal: mine gets its buttons (feed, collect…), anyone's can be petted
    if (!armed) {
      let best: AnimalView | null = null, bestD = 0.75;
      for (const e of animals.values()) {
        // the animal's body: a little above where it stands (its feet)
        const d = Math.hypot(e.sprite.x / T - fx, e.sprite.y / T - (e.a.kind === "chicken" ? 0.25 : 0.4) - fy);
        if (d < bestD) { best = e; bestD = d; }
      }
      if (best) {
        flash = { x, y, until: performance.now() + 300, ok: true };
        this_pet(best);
        if (best.a.owner === you) { selected = { x, y, tile: tiles[i], options: [], animal: best.a }; cb.onSelect(selected); }
        return;
      }
    }
    // my kitchen: the recipes
    if (!armed && tiles[i] === TILE.KITCHEN && builtBy.get(i) === you) {
      flash = { x, y, until: performance.now() + 300, ok: true };
      selected = { x, y, tile: tiles[i], options: optionsAt(i), kitchen: i };
      cb.onSelect(selected);
      return;
    }
    // one of my vehicles: go there and open it (its load; get in)
    const mine = !armed && parked.find((v) => v.owner === you && Math.floor(v.x) === x && Math.floor(v.y) === y);
    if (mine) { // the buttons (get in, load, unload) walk there by themselves
      flash = { x, y, until: performance.now() + 300, ok: true };
      selected = { x, y, tile: tiles[i], options: [], vehicle: mine };
      cb.onSelect(selected);
      return;
    }
    // the visitor from the boat: walk there and see what they wish for
    if (!armed && visitor && visitor.x === x && visitor.y === y) {
      flash = { x, y, until: performance.now() + 300, ok: true };
      deselect();
      if (!near(nearestMarket())) walk(x, y, null);
      cb.onOpen("visit", nearestMarket());
      return;
    }
    // the market: walk there and open it
    if (!armed && tiles[i] === TILE.MARKET) {
      flash = { x, y, until: performance.now() + 300, ok: true };
      deselect();
      if (!near(i)) walk(x, y, null);
      cb.onOpen("market", i);
      return;
    }
    const all = optionsAt(i, serverNow() - 500); // a little margin: ripe on the server too
    if (armed) { // repeat mode: do the chosen action here too (tap a waiting tile again to take it back)
      const opt = all.find((o) => o.id === armed);
      const ok = queued.has(i) || !!opt;
      flash = { x, y, until: performance.now() + 300, ok };
      if (opt && !queued.has(i) && lastInv && !canAfford(lastInv, opt.cost)) { cb.onToast(t("cantAfford")); return; }
      if (ok) send({ t: "goto", x, y, action: armed });
      // not possible there: just go there (on the tractor working on the way), unless that would drop waiting work
      else if (canWalk(i) && (me.target.tractor || queued.size === 0)) walk(x, y, null);
      else if (performance.now() - lastNotHere > 1500) { lastNotHere = performance.now(); cb.onToast(othersBuilt(i) ? notYours(i) : t("notHere")); }
      return;
    }
    const direct = all.find((o) => TAP_ACTIONS.has(o.id));
    flash = { x, y, until: performance.now() + 300, ok: true };
    if (queued.has(i)) { send({ t: "goto", x, y, action: direct?.id ?? "-" }); return; } // take it back
    if (direct) { deselect(); walk(x, y, direct.id); return; }
    if (crop && CROPS[crop.type]?.hive) { // a beehive at work: how long, and how flowers help; its bar to take it down
      cb.onToast(hiveText(i, crop));
      if (selected && selected.x === x && selected.y === y) deselect(); else select(x, y);
      return;
    }
    if (crop) {
      // growing and not yet watered: with a watering can, a tap waters it (ripe a quarter sooner)
      if (all.some((o) => o.id === "water") && lastInv && hasTool(lastInv, "can")) { deselect(); walk(x, y, "water"); return; }
      const hint = all.some((o) => o.id === "water") ? ` · ${t("canHint")}` : crop.wet ? " 💧" : "";
      cb.onToast(t("growing", cropName(crop.type), inText(CROPS[crop.type].growMs - (serverNow() - crop.at))) + hint);
      deselect();
      if (canWalk(i)) walk(x, y, null); // fields can be walked on (also out of the middle of a big field)
      return;
    }
    if (selected && selected.x === x && selected.y === y) { deselect(); return; } // tap again: close
    select(x, y);
    if (!selected && othersBuilt(i) && !canWalk(i)) cb.onToast(notYours(i));
    if (canWalk(i) || !selected) walk(x, y, null);
  }

  // ---- Swiping in repeat mode ----
  function startPainting() {
    painted = new Set();
    const opt = armed ? optionsAtAny(armed) : null;
    paintBudget = Infinity;
    if (opt && lastInv) for (const [k, n] of Object.entries(opt.cost) as [ItemId, number][]) {
      paintBudget = Math.min(paintBudget, Math.floor((lastInv[k] ?? 0) / n) - queued.size);
    }
  }
  /** The armed action's cost, from any tile where it is possible (costs don't depend on the tile). */
  function optionsAtAny(id: string): ActionOption | undefined {
    for (const tile of [TILE.GRASS, TILE.SOIL, TILE.FENCE, TILE.TREE, TILE.STONE]) {
      const o = actionsAt(tile, undefined, 0).find((x) => x.id === id);
      if (o) return o;
    }
    return undefined;
  }
  /** Marks every tile on the line between two world points (small steps, so fast swipes skip nothing). */
  function paintAlong(from: Phaser.Math.Vector2, to: Phaser.Math.Vector2) {
    const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / (T / 4)));
    for (let k = 0; k <= steps; k++) {
      const x = Math.floor((from.x + ((to.x - from.x) * k) / steps) / T), y = Math.floor((from.y + ((to.y - from.y) * k) / steps) / T);
      if (x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H) paintTile(x, y);
    }
  }
  function paintTile(x: number, y: number) {
    const i = y * WORLD_W + x;
    if (!armed || painted.has(i)) return;
    painted.add(i);
    if (queued.has(i) || !optionsAt(i, serverNow() - 500).some((o) => o.id === armed)) return; // swiping never takes tiles back
    if (paintBudget <= 0) {
      if (paintBudget === 0) cb.onToast(t("cantAfford"));
      paintBudget = -1; // say it only once per swipe
      return;
    }
    paintBudget--;
    queued.add(i); // shown right away; the server confirms with its list
    send({ t: "goto", x, y, action: armed });
  }

  /** Each tile drawn small, as a data URL, for the menus. */
  /** Ripe crops within `range` tiles of me (tile positions). */
  function ripeAround(range: number) {
    const me = players.get(you)?.target, out: { x: number; y: number }[] = [];
    if (!me) return out;
    const now = serverNow();
    for (const [i, c] of crops) {
      const def = CROPS[c.type];
      if (!def?.yields || now - c.at < def.growMs) continue;
      if (def.hive && builtBy.get(i) !== you) continue; // someone else's honey is theirs
      const x = i % WORLD_W, y = Math.floor(i / WORLD_W);
      if (Math.hypot(x + 0.5 - me.x, y + 0.5 - me.y) <= range) out.push({ x, y });
    }
    return out;
  }

  /** Where the arrow for a goal points: the nearest tile (within 25) where it can be done; null when none or busy. */
  function hintTarget(stat: string): { x: number; y: number } | null {
    const me = players.get(you)?.target;
    if (!me || me.flying || me.tractor || selected) return null;
    const mx = Math.floor(me.x), my = Math.floor(me.y);
    const want: Record<string, (i: number, x: number, y: number) => boolean> = {
      chop: (i) => tiles[i] === TILE.TREE,
      mine: (i) => tiles[i] === TILE.STONE,
      mineOre: (i) => tiles[i] === TILE.ORE,
      till: (i, x, y) => tiles[i] === TILE.GRASS && !crops.has(i) && Math.max(Math.abs(x - mx), Math.abs(y - my)) >= 2,
      "sow:wheat": (i) => tiles[i] === TILE.SOIL && !crops.has(i) && (builtBy.get(i) ?? you) === you,
      harvest: (i) => { const c = crops.get(i), d = c && CROPS[c.type]; return !!c && !!d?.yields && serverNow() - c.at >= d.growMs; },
      sell: (i) => tiles[i] === TILE.MARKET,
    };
    const f = want[stat];
    if (!f) return null;
    let best: { x: number; y: number } | null = null, bestD = Infinity;
    for (let y = Math.max(0, my - 25); y <= Math.min(WORLD_H - 1, my + 25); y++) {
      for (let x = Math.max(0, mx - 25); x <= Math.min(WORLD_W - 1, mx + 25); x++) {
        const d = Math.hypot(x + 0.5 - me.x, y + 0.5 - me.y);
        if (d < bestD && f(y * WORLD_W + x, x, y)) { bestD = d; best = { x, y }; }
      }
    }
    return best;
  }

  function tileIcons(sc: Phaser.Scene): string[] {
    const src = sc.textures.get("tiles").getSourceImage() as HTMLCanvasElement;
    const c = document.createElement("canvas");
    c.width = c.height = T;
    const ctx = c.getContext("2d")!;
    return TILES.map((tl) => {
      ctx.clearRect(0, 0, T, T);
      const p = framePos(tl.id, T);
      ctx.drawImage(src, p.x, p.y, T, T, 0, 0, T, T);
      return c.toDataURL();
    });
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
      engineOn(null);
      closed = true;
      window.removeEventListener("resize", onScreenChange);
      window.removeEventListener("orientationchange", onScreenChange);
      window.visualViewport?.removeEventListener("resize", onScreenChange);
      ws?.close();
      game.destroy(true);
      players.clear();
    },
    act(x, y, action) { walk(x, y, action); },
    deselect,
    setArmed(action) { if (action !== armed) send({ t: "implement", action }); armed = action; if (action) deselect(); },
    sell(item, n) { send({ t: "sell", item, n }); },
    buy(item, n) { send({ t: "buy", item, n }); },
    craft(item) { send({ t: "craft", item }); },
    drop(item, n) { send({ t: "drop", item, n }); },
    undrop() { send({ t: "undrop" }); },
    unremove() { send({ t: "unremove" }); },
    recenter() { lastTapAt = -1e9; setFollow(true); },
    fly(on) { send({ t: "fly", on }); },
    flying: () => !!players.get(you)?.target.flying,
    drive(on) { send({ t: "drive", on }); },
    hitch(on) { send({ t: "hitch", on }); },
    ride() {
      const p = players.get(you)?.target;
      return { flying: !!p?.flying, tractor: !!p?.tractor, trailer: !!p?.trailer };
    },
    myVehicles: () => parked.filter((v) => v.owner === you),
    builtByMe: (i) => builtBy.get(i) === you,
    tileAt: (x, y) => (x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H ? tiles[y * WORLD_W + x] : TILE.WATER),
    myStores() {
      const me = players.get(you)?.target;
      const list: number[] = [];
      tiles.forEach((tl, i) => { if (tl === TILE.STORE && builtBy.get(i) === you) list.push(i); });
      const d = (i: number) => (me ? Math.hypot((i % WORLD_W) + 0.5 - me.x, Math.floor(i / WORLD_W) + 0.5 - me.y) : 0);
      return list.sort((a, b) => d(a) - d(b));
    },
    dist(x, y) {
      const me = players.get(you)?.target;
      return me ? Math.hypot(x + 0.5 - me.x, y + 0.5 - me.y) : Infinity;
    },
    walkTo(x, y) { walk(x, y, null); },
    nearMarket() {
      const me = players.get(you)?.target;
      if (!me) return false;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = Math.floor(me.x) + dx, y = Math.floor(me.y) + dy;
        if (x >= 0 && y >= 0 && x < WORLD_W && y < WORLD_H && tiles[y * WORLD_W + x] === TILE.MARKET) return true;
      }
      return false;
    },
    gotoMarket() {
      const i = nearestMarket();
      if (i >= 0) walk(i % WORLD_W, Math.floor(i / WORLD_W), null);
    },
    nearestMarket: () => nearestMarket(),
    near,
    setBottomInset(px) { bottomInset = px; },
    deliver(id) { send({ t: "deliver", id }); },
    animal(id, what) { send({ t: "animal", id, do: what }); },
    buyAnimal(kind) { send({ t: "buyAnimal", kind }); },
    cook(i, recipe) { send({ t: "cook", i, recipe }); },
    myAnimals: () => [...animals.values()].map((e) => e.a).filter((a) => a.owner === you),
    now: () => serverNow(),
    meOnScreen() {
      const me = players.get(you), c = scene?.cameras.main;
      if (!me || !c) return null;
      return { x: (me.sprite.x - c.worldView.x) * c.zoom, y: (me.sprite.y - T * 0.6 - c.worldView.y) * c.zoom };
    },
    claimGoal(k) { send({ t: "claimGoal", k }); },
    claimDaily() { send({ t: "claimDaily" }); },
    ranks() { send({ t: "ranks" }); },
    setHint(stat) { if (stat !== hint) { hint = stat; nextHint = 0; } },
    harvestAll(range) {
      const me = players.get(you)?.target;
      if (!me || me.flying) return 0;
      // nearest first, then always the nearest to the last one: a short round
      let left = ripeAround(range), at = { x: me.x - 0.5, y: me.y - 0.5 }, n = 0;
      while (left.length && n < 60) {
        left.sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y));
        at = left.shift()!;
        send({ t: "goto", x: at.x, y: at.y, action: "harvest" });
        n++;
      }
      return n;
    },
    ready(range) {
      const me = players.get(you)?.target;
      const out = { crops: 0, animals: 0, nearest: null as { x: number; y: number; animal?: number } | null };
      if (!me) return out;
      let best = Infinity;
      const consider = (x: number, y: number, animal?: number) => { const d = Math.hypot(x + 0.5 - me.x, y + 0.5 - me.y); if (d < best) { best = d; out.nearest = { x, y, animal }; } };
      const now = serverNow();
      for (const [i, c] of crops) {
        const def = CROPS[c.type];
        if (!def?.yields || now - c.at < def.growMs) continue;
        if (def.hive && builtBy.get(i) !== you) continue; // someone else's honey is theirs
        const x = i % WORLD_W, y = Math.floor(i / WORLD_W);
        if (Math.hypot(x + 0.5 - me.x, y + 0.5 - me.y) > range) continue;
        consider(x, y); out.crops++;
      }
      for (const e of animals.values()) {
        if (e.a.owner !== you || e.a.readyAt === null || now < e.a.readyAt) continue;
        consider(Math.floor(e.a.x), Math.floor(e.a.y), e.a.id); out.animals++;
      }
      return out;
    },
    emote(e) { send({ t: "emote", e }); },
    gift(to, item, n) { send({ t: "gift", to, item, n }); },
    setLook(v) { send({ t: "look", v }); },
    setPet(v) { send({ t: "pet", v }); },
    offer(item) { send({ t: "offer", item }); },
    takeOffer(id) { send({ t: "takeOffer", id }); },
    home() { send({ t: "home" }); setFollow(true); },
    contribute(item, n) { send({ t: "contribute", item, n }); },
    bringWish(item, n) { send({ t: "bringWish", item, n }); },
    buyDeco(item) { send({ t: "buyDeco", item }); },
    project() { return proj; },
    built() { return built; },
    distTo(id) {
      const a = players.get(you)?.target, b = players.get(id)?.target;
      return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : Infinity;
    },
    mapInfo() {
      const me = players.get(you)?.target;
      const stores: number[] = [];
      tiles.forEach((tl, i) => { if (tl === TILE.STORE && builtBy.get(i) === you) stores.push(i); });
      // ripe crops (as the last drawing found them), so the map shows where to harvest
      return {
        tiles, me: me ? { x: me.x, y: me.y } : null, stores, vehicles: parked.filter((v) => v.owner === you), ripe: [...ripe], now: serverNow(),
        ...(myTreasure !== null ? { treasure: myTreasure } : {}),
        animals: [...animals.values()].map((e) => e.a).filter((a) => a.owner === you),
        players: [...players.entries()].map(([id, p]) => ({ id, name: p.target.name, x: p.target.x, y: p.target.y, flying: !!p.target.flying })),
      };
    },
  };
}

/** A growing crop at stage 0–3 (seed, sprout, young plant, almost ripe), on the tile with centre x `cx`, top `py`. */
function drawStage(g: Phaser.GameObjects.Graphics, type: string, stage: number, cx: number, py: number) {
  const leaf = 0x6fcf5a, dark = 0x3fae3f;
  if (stage === 0) { // seeds in the soil
    g.fillStyle(0x4a3220).fillEllipse(cx, py + 21, 16, 6);
    g.fillStyle(0xd9c38a).fillCircle(cx - 4, py + 20, 1.5).fillCircle(cx + 1, py + 21, 1.5).fillCircle(cx + 5, py + 20, 1.5);
    return;
  }
  if (stage === 1) { // a small sprout with two leaves
    g.fillStyle(leaf).fillRect(cx - 1, py + 16, 2, 9).fillEllipse(cx - 3, py + 16, 6, 3).fillEllipse(cx + 3, py + 15, 6, 3);
    return;
  }
  const big = stage === 3;
  if (type === "wheat") { // green stalks, with pale ears when almost ripe
    const h = big ? 18 : 11;
    for (const dx of [-8, 0, 8]) {
      g.fillStyle(big ? 0x9fc23a : leaf).fillRect(cx + dx - 1, py + 26 - h, 2, h);
      if (big) g.fillStyle(0xcfd47a).fillEllipse(cx + dx, py + 26 - h, 5, 8);
    }
  } else if (type === "carrot") { // leafy tops, the orange root peeks out when almost ripe
    const s = big ? 1 : 0.65;
    for (const dx of [-7, 7]) {
      g.fillStyle(dark).fillTriangle(cx + dx - 5 * s, py + 24 - 14 * s, cx + dx + 5 * s, py + 24 - 14 * s, cx + dx, py + 24);
      if (big) g.fillStyle(0xf08a24).fillEllipse(cx + dx, py + 25, 7, 4);
    }
  } else if (type === "pumpkin") { // a vine with leaves, a small green pumpkin when almost ripe
    g.fillStyle(dark).fillRect(cx - 10, py + 21, 20, 2);
    g.fillStyle(leaf).fillCircle(cx - 8, py + 18, big ? 4 : 3).fillCircle(cx + 7, py + 17, big ? 4 : 3);
    if (big) g.fillStyle(0x7fae3a).fillEllipse(cx, py + 20, 13, 10);
    else g.fillStyle(leaf).fillCircle(cx, py + 18, 3);
  } else if (type === "sunflower" || type === "corn") { // a tall green stalk, a closed bud when almost ripe
    const h = big ? 20 : 12;
    g.fillStyle(dark).fillRect(cx - 1, py + 26 - h, 3, h).fillEllipse(cx - 4, py + 22, 7, 3).fillEllipse(cx + 5, py + 20, 7, 3);
    if (big) g.fillStyle(type === "corn" ? 0xbfd47a : 0x9fbf3a).fillCircle(cx, py + 26 - h, 3);
  } else { // strawberry, cabbage: a low leafy rosette, wider when almost ripe
    const r = big ? 7 : 5;
    g.fillStyle(dark).fillCircle(cx - r / 1.5, py + 21, r / 1.6).fillCircle(cx + r / 1.5, py + 21, r / 1.6);
    g.fillStyle(leaf).fillCircle(cx, py + 19, r / 1.4);
    if (big && type === "strawberry") g.fillStyle(0xffffff).fillCircle(cx - 3, py + 17, 1.5).fillCircle(cx + 4, py + 18, 1.5); // flowers
  }
}
