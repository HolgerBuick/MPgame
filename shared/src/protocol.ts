// Player state and the network protocol (client <-> server messages).

import type { OfferView } from "./board.ts";
import type { Inventory, ItemId, ParkedVehicle, RoomParts } from "./items.ts";
import type { Crop } from "./farming.ts";
import type { Animal, AnimalKind, RecipeId } from "./animals.ts";

import type { Order } from "./market.ts";
import type { DecoId, VisitView } from "./visitor.ts";
import type { Landmark, NewsKind, Project, ProjectId } from "./together.ts";
import type { BadgeId, RankRow } from "./badges.ts";

/** Progress counters per player, used for the goals (action ids like "chop", "sow:wheat", plus "sell", "buy:<item>"). */
export type Stats = Record<string, number>;

export interface PlayerState {
  id: string;
  name: string;
  x: number;
  y: number;
  tractor?: boolean; // drives a tractor
  trailer?: boolean; // …with the trailer behind it
  flying?: boolean; // in a plane
  landing?: boolean; // the plane is coming down (LAND_MS), then the pilot gets out
  level?: number; // experience level
  look?: number; // chosen shirt and hat colour (lookCode; missing: from the id)
  pet?: number; // the companion along (petCode)
}

export interface WorldInfo {
  id: string;
  code: string;
  name: string;
  owner: string;
  players: number; // currently online
}

// ---- Client -> server (WebSocket) ----
export type ClientMsg =
  // direction, each -1..1; ct: the client's clock (ms) when it was sent, echoed back in "state" (see there)
  | { t: "input"; dx: number; dy: number; ct?: number }
  // walk there (clears waiting actions); with an action: add it to the waiting actions (same tile again: remove it)
  | { t: "goto"; x: number; y: number; action: string | null }
  | { t: "sell"; item: ItemId; n: number }
  | { t: "buy"; item: ItemId; n: number }
  | { t: "craft"; item: ItemId }
  // the chosen repeat-mode action: a tractor also does it on the tiles it drives over (null = none)
  | { t: "implement"; action: string | null }
  | { t: "fly"; on: boolean }
  /** get on (true) or off my tractor; if it stands elsewhere, the figure walks there first */
  | { t: "drive"; on: boolean }
  /** hitch (true) the trailer behind my tractor (driving there first), or leave it standing here */
  | { t: "hitch"; on: boolean }
  // throw away n of an item (a way out when the backpack is full)
  | { t: "drop"; item: ItemId; n: number }
  /** take back what was thrown away last (within UNDO_MS) */
  | { t: "undrop" }
  /** put back what I took down last (within UNDO_MS), giving the materials back */
  | { t: "unremove" }
  // fire a rocket at another player's plane
  | { t: "shoot"; at: string }
  /** hand in a market order (standing at the market) */
  | { t: "deliver"; id: number }
  /** a speech bubble over my figure (one of EMOTES) */
  | { t: "emote"; e: string }
  /** buy an animal at the market: it follows me */
  | { t: "buyAnimal"; kind: AnimalKind }
  /** my animal: feed it, collect its product, let it follow me, make it stay here, or sell it (walks there first) */
  | { t: "animal"; id: number; do: "feed" | "collect" | "follow" | "stay" | "sell" }
  /** cook a recipe in my kitchen at tile index i (walks there first) */
  | { t: "cook"; i: number; recipe: RecipeId }
  /** collect the reward of a finished goal (index into GOALS) */
  | { t: "claimGoal"; k: number }
  /** the world's leaderboard, please (answered with "ranks") */
  | { t: "ranks" }
  /** open today's daily gift */
  | { t: "claimDaily" }
  /** give n of an item to another player standing close by */
  | { t: "gift"; to: string; item: ItemId; n: number }
  /** bring n of an item for the world project (standing at the market) */
  | { t: "contribute"; item: ItemId; n: number }
  /** bring n of a thing the visiting boat wishes today (standing at the market) */
  | { t: "bringWish"; item: ItemId; n: number }
  /** buy one of the visiting boat's decorations (standing at the market) */
  | { t: "buyDeco"; item: DecoId }
  /** put something up on the island's board (standing at the market) */
  | { t: "offer"; item: ItemId }
  /** buy somebody's offer, or take my own back */
  | { t: "takeOffer"; id: number }
  /** take a companion along (petCode; buys it the first time) or send it home (0) */
  | { t: "pet"; v: number }
  /** choose my shirt and hat colour (lookCode; 0: as picked from my id) */
  | { t: "look"; v: number }
  /** reel in: something tugs at my line (see "bite") */
  | { t: "reel" }
  /** stuck somewhere? back to the start of the island (vehicles stay where they are) */
  | { t: "home" };

export interface CropState extends Crop {
  i: number; // tile index (y * WORLD_W + x)
}

/** Why an action could not be done. */
export type FailReason =
  | "inTheWay" | "cantAfford" | "notYours" | "full" | "roomInUse" | "notEmpty" | "farFromMarket" | "cantLand" | "flying"
  | "tooFar" | "noRocket" | "needRod" | "needCan" | "tooManyAnimals" | "needFeed" | "notReady"
  | "theirBagFull" | "giftTooFar";

/** Something that happened to you (also while you were away). */
export interface Notice { k: "rammed" | "broken" | "hit" | "shotDown"; who: string; tile: number; x: number; y: number; at: number }

// ---- Server -> client (WebSocket) ----
export type ServerMsg =
  | {
      t: "welcome"; you: string; now: number; inv: Inventory; stats: Stats; room: RoomParts & { size: number }; crops: CropState[];
      /** who built what (tile index -> player id); only they can walk through their gates or take it down */
      builtBy: Record<string, string>;
      /** wooden buildings hit by a tractor: tile index -> hits */
      damage: Record<string, number>;
      /** name and colour of the builders (as far as known), for "whose is this?" */
      owners?: Record<string, { name: string; look?: number }>;
      /** what happened while you were away */
      notices: Notice[];
      world: { name: string; code: string; w: number; h: number; tiles: number[] };
    }
  /** my things (all in one place), with how much room they have and what makes it */
  | { t: "inv"; items: Inventory; stats: Stats; room: RoomParts & { size: number } }
  | { t: "crop"; i: number; crop: Crop | null }
  /**
   * Everybody nearby, 20 times a second. For the receiver only: ct = the client clock time whose steering this
   * position includes (so the client can compare it with its own prediction); auto = the figure moves by itself
   * (walking a route, landing), not by the stick.
   */
  | { t: "state"; tick: number; players: PlayerState[]; ct?: number; auto?: boolean }
  | { t: "tile"; x: number; y: number; tile: number; by: string | null }
  /** the player's waiting actions (tile indices), done one after another */
  | { t: "queue"; tiles: number[] }
  | { t: "routeEnd"; reason: "arrived" | "blocked" | "noPath" | "cancelled" }
  | { t: "fail"; reason: FailReason } // an action could not be done
  | { t: "damage"; i: number; hits: number } // 0 = repaired
  | { t: "notice"; notice: Notice }
  /** where the vehicles stand that nobody sits in (all of them, sent whenever one moves) */
  | { t: "vehicles"; list: ParkedVehicle[] }
  /** things thrown away ("gone") or taken back ("bag") */
  | { t: "moved"; items: Inventory; into: "bag" | "gone" }
  /** I took something down: n things since the last pause, which gave these materials (can be undone: "unremove") */
  | { t: "removed"; n: number; gives: Inventory }
  /** a rocket (from a player or an anti-aircraft gun at x, y) flies at a plane; hit or not; down: it crashed */
  | { t: "shot"; x: number; y: number; tx: number; ty: number; at: string; hit: boolean; down: boolean }
  /** the market orders (all of them); done: who just delivered which one */
  | { t: "orders"; list: Order[]; done?: { who: string; name: string; order: Order } }
  /** someone cast a line at tile (x, y); what they caught (null = nothing bit) */
  | { t: "splash"; id: string; x: number; y: number; caught: Inventory | null; good?: boolean }
  /** my line is out at (x, y): in `in` ms something tugs at it – reel in then for a better catch */
  | { t: "bite"; x: number; y: number; in: number }
  /** all animals of the world (sent when one moves or changes) */
  | { t: "animals"; list: Animal[] }
  /** something was cooked at tile index i (for the smoke and the sound) */
  | { t: "cooked"; i: number; recipe: RecipeId }
  /** something nice for me: a level reached, a goal or the daily gift collected, a lucky find */
  | {
    t: "reward"; why: "level" | "goal" | "daily" | "lucky" | "prize" | "task" | "tasks" | "album" | "project" | "badge" | "sold"
      | "beach" | "bottle" | "treasure" | "visit"; gives: Inventory; level?: number;
    streak?: number;
    /** why "task": which of today's tasks (index into TASKS) · why "album": the page that is full */
    task?: number; page?: string;
    /** why "badge": the steps just reached (1 = bronze … 3 = gold); more than one when old counters catch up */
    badges?: { id: BadgeId; tier: number }[];
    /** why "project": which building, the stage just finished (1 = the first) and the extra coins for what I brought */
    project?: ProjectId; stage?: number; share?: number;
    /** why "prize", "beach", "treasure": the tile it came from · why "bottle": where the chest is buried */
    x?: number; y?: number;
  }
  /** a gift was handed over (for the hearts; the receiver also gets a toast) */
  | { t: "gift"; from: string; to: string; fromName: string; item: ItemId; n: number }
  /**
   * the world projects (sent on joining and whenever someone brings something): the one being built (null: the next
   * one, nextProject(built), has not been started) and the finished buildings
   */
  | { t: "project"; project: Project | null; built: Landmark[] }
  /** everything offered on the island's board */
  | { t: "board"; offers: OfferView[] }
  /** today's visiting boat: its wish and wares (on joining, when something is brought, and on a new day) */
  | { t: "visit"; visit: VisitView }
  /** a line for the world ticker: who did what (v: a level, item, page or stage, by k; p: the building, for k project…) */
  | { t: "news"; id: string; name: string; k: NewsKind; v?: string | number; p?: ProjectId }
  /** today's daily gift is waiting (streak: the how-manyth day in a row it will be) */
  | { t: "daily"; streak: number; gives: Inventory }
  /** a player shows an emote */
  | { t: "emote"; id: string; e: string }
  /** the leaderboard: every member of this world, with this week's counters */
  | { t: "ranks"; list: RankRow[]; ends: number }
  | { t: "error"; message: string };
