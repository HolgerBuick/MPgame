// The page's state while playing: the game, my things, what is open. One place, so every part sees the same.
import { type ActionOption, type Inventory, type Order, type Stats } from "@mpgame/shared";
import { type Me } from "../api";
import { type GameHandle, type Selection } from "../game";

/** When this version was built (shown in the menu). */
export const built = new Date(__BUILD__);

export let game: GameHandle | null = null;
export let world = { name: "", code: "" };
export let inv: Inventory = {};
export let stats: Stats = {};
export let tileIcons: string[] = [];
export let selection: Selection | null = null;
/** The open bottom sheet (only one at a time; the action bar is closed while one is open). */
export let sheet: Sheet | null = null;
export type Sheet = "bag" | "market" | "menu" | "store" | "map";
/** The storehouse shown in the "store" sheet (tile index) and what is in it. */
export let storeAt = -1;
export let storeItems: Inventory = {};
/** the market orders of this world */
export let orders: Order[] = [];
/** the open tab of the market sheet */
export let marketTab: "sell" | "buy" | "animals" | "vehicles" | "project" = "sell";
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
export function setStats(v: Stats) { stats = v; }
export function setTileIcons(v: string[]) { tileIcons = v; }
export function setSelection(v: Selection | null) { selection = v; }
export function setSheet(v: Sheet | null) { sheet = v; }
export function setStoreAt(v: number) { storeAt = v; }
export function setStoreItems(v: Inventory) { storeItems = v; }
export function setOrders(v: Order[]) { orders = v; }
export function setMarketTab(v: "sell" | "buy" | "animals" | "vehicles" | "project") { marketTab = v; }
export function setAccount<T extends Me | null>(v: T): T { account = v; return v; }
export function setArmed(v: ActionOption | null) { armed = v; }
export function setWaiting(v: number) { waiting = v; }
export function setGoalPending(v: boolean) { goalPending = v; }
