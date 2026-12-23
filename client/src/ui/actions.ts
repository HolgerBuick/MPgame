// The action bar (what can be done on the tapped tile, or with my vehicle/storehouse/animal/kitchen) and repeat mode.
import {
  CROPS, ITEMS, SEASON_CROP, seasonAt, canAfford, loadOf, VEHICLE_ROOM, STORE_SIZE, ANIMALS, RECIPES, RECIPE_IDS, recipeCost, GIFT_REACH, giftable, DECO_BUILDS, hasTool, toolBonus, type ActionOption,
  type ItemId,
} from "@mpgame/shared";
import { type Selection } from "../game";
import { actionName, animalName, itemName, t, tileName } from "../i18n";
import { $, el, show, toast } from "./dom";
import {
  armed, game, inv, selection, setArmed, setSelection, setSheet, setStoreAt, storeItems, tileIcons, waiting,
} from "./state";
import { rideNow } from "./hud";
import { duration, have, list, missing, named } from "./format";
import { closeSheet, openSheet } from "./sheets";

// ---- Action bar: what can be done on the tapped tile ----
/** the selection whose decoration buttons are unfolded */
let decoFor: Selection | null = null;
export function actionIcon(o: ActionOption): string {
  const sow: Record<string, string> = { "sow:wheat": "🌾", "sow:carrot": "🥕", "sow:pumpkin": "🎃" };
  if (sow[o.id]) return sow[o.id];
  if (o.id === "water") return "💧";
  if (o.id === "sow:season") return ITEMS[SEASON_CROP[seasonAt(game?.now() ?? Date.now())]].icon; // what it grows into
  if (o.id === "plantTree") return "🌳";
  if (o.id === "fish") return "🎣";
  if (o.id === "remove") return "🔨";
  if (o.id === "ram") return "💥";
  return o.tile !== undefined && tileIcons[o.tile] ? `<img src="${tileIcons[o.tile]}" alt="" />` : "❓";
}

export function actionLines(o: ActionOption): string[] {
  const crop = o.crop ? CROPS[o.crop] : undefined;
  const lines = [Object.keys(o.cost).length ? list(o.cost) : t("free")];
  if (crop) lines.push(`${t("grows")} ${duration(crop.growMs)}`);
  if (crop?.yields) lines.push(`→ ${list(crop.yields)}`);
  if (o.id === "remove") lines.push(`${list(o.gives)} ${t("back")}`);
  if (o.id === "fish") lines.push("→ 🐟 / 🐠");
  const better = toolBonus(o.id, inv);
  if (better) lines.push(`+${list(better.gives)} ${ITEMS[better.tool].icon}`);
  return lines;
}

/** Tell the game how much of the screen the bottom menus cover (beyond the always-visible buttons). */
export function updateInset() {
  const covered = (id: string) => ($(id).classList.contains("hidden") ? 0 : $(id).offsetHeight + 8);
  game?.setBottomInset(covered("actions") + covered("sheet") + covered("mode"));
}

export function showActions(sel: Selection | null) {
  setSelection(sel);
  if (sel) closeSheet();
  renderActions();
}

export function renderActions() {
  const sel = selection;
  show("actions", !!sel);
  updateInset();
  if (!sel) return;
  if (sel.vehicle || sel.store !== undefined || sel.animal || sel.kitchen !== undefined || sel.player) { renderPlaceButtons(sel); updateInset(); return; }
  show("actionsIcon", true);
  $<HTMLImageElement>("actionsIcon").src = tileIcons[sel.tile] ?? "";
  $("actionsTitle").textContent = tileName(sel.tile);
  // decoration is folded into one "🌸 Decorate" button, so the list of useful things stays short
  const deco = sel.options.filter((o) => DECO_BUILDS.has(o.id)), open = decoFor === sel && deco.length > 0;
  const shown = open ? deco : sel.options.filter((o) => !DECO_BUILDS.has(o.id));
  const extra: HTMLButtonElement[] = [];
  if (open) extra.push(actButton("↩", t("decoBack"), [], true, () => { decoFor = null; renderActions(); $("actionList").scrollLeft = 0; }));
  else if (deco.length) extra.push(actButton("🌸", actionName("deco"), [t("decoHint")], true, () => { decoFor = sel; renderActions(); $("actionList").scrollLeft = 0; }));
  $("actionList").replaceChildren(...(open ? extra : []), ...shown.map((o) => {
    const tool = !o.needs || hasTool(inv, o.needs);
    const ok = canAfford(inv, o.cost) && tool;
    const b = el("button", ok ? "act" : "act no");
    const lines = actionLines(o);
    if (!tool) lines[0] = `<span class="miss">${t("needs")}: ${ITEMS[o.needs!].icon} ${itemName(o.needs!)}</span>`;
    else if (!ok) lines[0] = `<span class="miss">${t("missing")}: ${list(missing(o.cost))}</span>`;
    b.innerHTML = `<span class="ic">${actionIcon(o)}</span><b>${actionName(o.id)}</b>${lines.map((l) => `<small>${l}</small>`).join("")}`;
    b.onclick = () => {
      if (!tool) { toast(t("needRod")); return; }
      if (!ok) {
        const miss = missing(o.cost);
        const buyable = (Object.keys(miss) as ItemId[]).some((k) => ITEMS[k].buy);
        toast(t(buyable ? "needMore" : "needMaterial", named(miss)));
        return;
      }
      game?.act(sel.x, sel.y, o.id);
      arm(o); // keep it chosen: further taps do the same
    };
    return b;
  }), ...(open ? [] : extra));
  updateInset();
}
$("actionsClose").onclick = () => game?.deselect();

/** One big button in the action bar. */
export function actButton(icon: string, title: string, lines: string[], ok: boolean, run: () => void) {
  const b = el("button", ok ? "act" : "act no");
  b.innerHTML = `<span class="ic">${icon}</span><b>${title}</b>${lines.map((l) => `<small>${l}</small>`).join("")}`;
  b.onclick = () => { if (ok) run(); };
  return b;
}
/** My vehicle or storehouse was tapped: a few direct buttons (each walks there by itself). */
export function renderPlaceButtons(sel: Selection) {
  show("actionsIcon", false);
  const r = rideNow(), bag = loadOf(inv);
  const buttons: HTMLButtonElement[] = [];
  if (sel.vehicle) {
    const v = sel.vehicle, k = v.kind, size = VEHICLE_ROOM[k], load = loadOf(v.cargo ?? {});
    $("actionsTitle").textContent = `${ITEMS[k].icon} ${itemName(k)}${size ? ` · 📦 ${load}/${size}` : ""}`;
    if (k === "tractor") buttons.push(actButton("🚜", t("getIn").replace(/^\S+ /, ""), [t("goesThere")], !r.flying, () => { game?.drive(true); game?.deselect(); }));
    if (k === "plane") buttons.push(actButton("✈️", t("takeOff").replace(/^\S+ /, ""), [load ? t("takesLoad", load) : t("goesThere")], !r.flying, () => { game?.fly(true); game?.deselect(); }));
    if (k === "trailer") buttons.push(actButton("🔗", t("hitchOn").replace(/^\S+ /, ""), [r.tractor ? t("drivesThere") : t("needTractorShort")], r.tractor, () => { game?.hitch(true); game?.deselect(); }));
    if (size) {
      buttons.push(actButton("📥", t("loadIn"), [bag ? t("fromBag", bag) : t("bagEmpty"), load >= size ? t("vehicleFull") : ""], bag > 0 && load < size && !r.flying, () => game?.cargoAll(k, "in")));
      buttons.push(actButton("📤", t("unload"), [load ? list(v.cargo ?? {}) : t("empty")], load > 0 && !r.flying, () => game?.cargoAll(k, "out")));
    }
  } else if (sel.store !== undefined) {
    const i = sel.store;
    setStoreAt(i);
    $("actionsTitle").textContent = `🏚 ${t("storehouse")} · ${loadOf(storeItems)}/${STORE_SIZE}`;
    // my loaded vehicles standing next to it are emptied too
    const beside = (game?.myVehicles() ?? []).filter((v) => v.cargo && Math.hypot(v.x - (sel.x + 0.5), v.y - (sel.y + 0.5)) <= 3);
    const total = bag + beside.reduce((n, v) => n + loadOf(v.cargo ?? {}), 0);
    const what = [bag ? `🎒 ${bag}` : "", ...beside.map((v) => `${ITEMS[v.kind].icon} ${loadOf(v.cargo ?? {})}`)].filter(Boolean).join(" + ");
    buttons.push(actButton("📥", t("storeAll"), [what || t("bagEmpty")], total > 0, () => game?.storeAll(i)));
    buttons.push(actButton("📦", t("openStore"), [loadOf(storeItems) ? list(storeItems) : t("empty")], true, () => { game?.deselect(); setSheet(null); openSheet("store"); }));
  } else if (sel.player) {
    // another player: each tap gives one (coins: ten), most plentiful things first
    const p = sel.player;
    $("actionsTitle").textContent = t("giftTitle", p.name);
    const things = (Object.keys(inv) as ItemId[])
      .filter((k) => k !== "coins" && giftable(k) && have(k) > 0)
      .sort((a, b) => have(b) - have(a)).slice(0, 7);
    if (have("coins") >= 10) buttons.push(actButton("🪙", t("giftCoins"), [t("giftHint")], true, () => gift(p, "coins", 10)));
    for (const k of things) buttons.push(actButton(ITEMS[k].icon, itemName(k), [`×${have(k)}`, t("giftHint")], true, () => gift(p, k, 1)));
    if (!buttons.length) buttons.push(actButton("🎒", t("giftNothing"), [], false, () => {}));
  } else if (sel.animal) {
    const a = sel.animal, def = ANIMALS[a.kind], now = game?.now() ?? Date.now();
    const product = `${ITEMS[def.product].icon} ${itemName(def.product)}`;
    const state = a.readyAt === null ? t("hungry") : now >= a.readyAt ? `${product}: ${t("readyNow")}` : `${product}: ${t("readyIn", duration(a.readyAt - now))}`;
    $("actionsTitle").textContent = `${def.icon} ${animalName(a.kind)} · ${state}`;
    const canFeed = canAfford(inv, def.feed);
    if (a.readyAt === null) buttons.push(actButton("🌾", t("feed"), [canFeed ? list(def.feed) : `<span class="miss">${t("missing")}: ${list(missing(def.feed))}</span>`, t("everyTime", ITEMS[def.product].icon, duration(def.everyMs))], canFeed, () => game?.animal(a.id, "feed")));
    else buttons.push(actButton(ITEMS[def.product].icon, t("collect"), [now >= a.readyAt ? `+1 ${product}` : t("readyIn", duration(a.readyAt - now))], now >= a.readyAt, () => game?.animal(a.id, "collect")));
    if (a.follow) buttons.push(actButton("📍", t("stay"), [t("followsYou")], true, () => { game?.animal(a.id, "stay"); }));
    else buttons.push(actButton("🐾", t("follow"), [t("staysHere")], true, () => { game?.animal(a.id, "follow"); }));
    buttons.push(actButton("🪙", t("sellAnimal"), [`+${def.sell} 🪙`], true, () => { if (confirm(`${def.icon} ${animalName(a.kind)}: ${t("sellAnimal")} (+${def.sell} 🪙)?`)) game?.animal(a.id, "sell"); }));
  } else if (sel.kitchen !== undefined) {
    const i = sel.kitchen;
    $("actionsTitle").textContent = `🍳 ${t("cookTitle")}`;
    for (const id of RECIPE_IDS) {
      const r = RECIPES[id], out = Object.keys(r.gives)[0] as ItemId, cost = recipeCost(id, r.cost, game?.built()), ok = canAfford(inv, cost);
      buttons.push(actButton(ITEMS[out].icon, itemName(out), [ok ? list(cost) : `<span class="miss">${t("missing")}: ${list(missing(cost))}</span>`, `→ ${ITEMS[out].sell} 🪙`], ok, () => game?.cook(i, id)));
    }
    const remove = sel.options.find((o) => o.id === "remove");
    if (remove) buttons.push(actButton("🔨", actionName("remove"), [`${list(remove.gives)} ${t("back")}`], true, () => game?.act(sel.x, sel.y, "remove")));
  }
  $("actionList").replaceChildren(...buttons);
}

// ---- Repeat mode: the chosen action stays active, every tap on a tile does it there ----
export function arm(o: ActionOption | null) {
  setArmed(o);
  game?.setArmed(o?.id ?? null);
  renderMode();
}
export function renderMode() {
  show("mode", !!armed);
  updateInset();
  if (!armed) return;
  $("modeIcon").innerHTML = actionIcon(armed);
  $("modeTitle").textContent = actionName(armed.id);
  const cost = Object.keys(armed.cost).length
    ? `${list(armed.cost)} · ${t("youHave", (Object.keys(armed.cost) as ItemId[]).map((k) => `${have(k)} ${ITEMS[k].icon}`).join(" "))}`
    : t("free");
  $("modeSub").textContent = `${t("repeatHint")} · ${cost}${waiting ? ` · ${t("waiting", waiting)}` : ""}`;
}
$("modeDone").onclick = () => arm(null);

/** Give one thing (or ten coins) to another player; too far away: say so instead of asking the server. */
function gift(p: { id: string; name: string }, item: ItemId, n: number) {
  if ((game?.distTo(p.id) ?? Infinity) > GIFT_REACH) { toast(t("giftTooFar")); return; }
  game?.gift(p.id, item, n);
}
