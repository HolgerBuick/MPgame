// The page's state while playing: the game, my things, what is open. One place, so every part sees the same.
import { BAG_SIZE, type ActionOption, type Inventory, type Order, type Stats, type VisitView, type OfferView } from "@mpgame/shared";
import { type Me } from "../api";
import { type GameHandle, type Room, type Selection } from "../game";

/** When this version was built (shown in the menu). */
export const built = new Date(__BUILD__);

export let game: GameHandle | null = null;
export let world = { name: "", code: "" };
export let inv: Inventory = {};
/** how much room my things have (the backpack, my storehouses, my trailer and plane) */
export let room: Room = { stores: 0, trailer: false, plane: false, size: BAG_SIZE };
export let stats: Stats = {};
export let tileIcons: string[] = [];
export let selection: Selection | null = null;
/** The open bottom sheet (only one at a time; the action bar is closed while one is open). */
export let sheet: Sheet | null = null;
export type Sheet = "bag" | "market" | "menu" | "map";
/** the market orders of this world */
export let orders: Order[] = [];
/** the open tab of the market sheet */
export type MarketTab = "sell" | "orders" | "buy" | "project" | "visit";
export let marketTab: MarketTab = "sell";
/** today's visiting boat (null until the world has told) */
export let visit: VisitView | null = null;
export function setVisit(v: VisitView | null) { visit = v; }
/** what is offered on the island's board */
export let board: OfferView[] = [];
export function setBoard(v: OfferView[]) { board = v; }
export let account: Me | null = null;
export let armed: ActionOption | null = null;
export let waiting = 0;
export let goalPending = false;
/** my backpack, as this page knows it (test hook) */
(window as unknown as { __inv: unknown }).__inv = () => inv;

// Other files read these directly (live bindings) and change them through the setters.
export function setGame(v: GameHandle | null) { game = v; }
export function setWorld(v: typeof world) { world = v; }
export function setInv(v: Inventory) { inv = v; }
export function setRoom(v: Room) { room = v; }
export function setStats(v: Stats) { stats = v; }
export function setTileIcons(v: string[]) { tileIcons = v; }
export function setSelection(v: Selection | null) { selection = v; }
export function setSheet(v: Sheet | null) { sheet = v; }
export function setOrders(v: Order[]) { orders = v; }
export function setMarketTab(v: MarketTab) { marketTab = v; }
/** Which tab of my things is open. */
export let bagTab: "things" | "animals" | "gear" = "things";
export function setBagTab(v: "things" | "animals" | "gear") { bagTab = v; }
/** Which tab of the ☰ menu is open. */
export type MenuTab = "island" | "collect" | "look" | "settings";
export let menuTab: MenuTab = "island";
export function setMenuTab(v: MenuTab) { menuTab = v; }
export function setAccount<T extends Me | null>(v: T): T { account = v; return v; }
export function setArmed(v: ActionOption | null) { armed = v; }
export function setWaiting(v: number) { waiting = v; }
export function setGoalPending(v: boolean) { goalPending = v; }
