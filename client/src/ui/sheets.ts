// The bottom sheets: my things, market (with tabs), map and the ☰ menu.
import {
  CRAFTS, CROPS, SEASON_CROP, TILE, seasonAt, ITEMS, ITEM_IDS, PLANE_CARGO, TRAILER_SIZE, BAG_SIZE, WORLD_H, WORLD_W, canAfford, loadOf, takesRoom,
  VEHICLES, STORE_SIZE, ANIMALS, ANIMAL_KINDS, levelOf, sellPrice, wantedItems, type Inventory, type ItemId,
  PROJECT_BY_ID, nextProject, orderPay, projectMissing, projectShare, SHIRT_COUNT, lookCode, TOOLS, DECO_IDS, DECO_PRICES, visitMissing, wishPay, BOARD_LOT, BOARD_MAX, offerable, offerPrice, PET_IDS, PET_ICONS, PET_PRICES, petCode,
  type VehicleKind,
} from "@mpgame/shared";
import { albumParts, badgeParts, rankParts } from "./today";
import { needsHomeScreen, pushOn, pushSupported, setPush } from "./remind";
import { animalName, itemName, lang, otherLang, switchLang, projectGood, projectName, stageName, t } from "../i18n";
import { drawMap } from "../minimap";
import { HATS, SHIRTS, shirtOf } from "../figure";
import { isMuted, setMuted } from "../sfx";
import { calm, setCalm } from "../motion";
import { musicOn, setMusic } from "../music";
import { bigText, feedbackParts, setBigText } from "./comfort";
import { $, el, show, toast } from "./dom";
import { leave, showLobby } from "../main";
import {
  type Sheet, account, bagTab, built, game, inv, marketTab, menuTab, orders, room, setBagTab, setMarketTab, setMenuTab, setSheet, sheet, stats, visit, world, board,
} from "./state";
import { rideNow } from "./hud";
import { duration, have, list, missing, seedCrop } from "./format";
import { updateInset } from "./actions";

// ---- Bottom sheets. Places (market, storehouse, a vehicle) all work the same way: the sheet says how far away it is
// (with a button to go there), then "from your backpack" (sell / put in / load), then what the place has
// (buy / take out / unload). Its buttons work once you stand next to it. ----
export function openSheet(kind: Sheet) {
  if (sheet === kind) { closeSheet(); return; } // the same button again closes it
  game?.deselect();
  setSheet(kind);
  $("sheetBody").scrollTop = 0; // a new sheet starts at the top
  if (kind === "menu") game?.ranks(); // the leaderboard is asked for fresh each time
  renderSheet();
}
export function closeSheet() {
  setSheet(null);
  renderSheet();
}

export function itemLine(k: ItemId, extra: string, buttons: HTMLButtonElement[] = [], count = have(k)) {
  const row = el("div", "line");
  row.append(el("span", "ic", ITEMS[k].icon), el("span", "nm", `${itemName(k)}${extra ? `<small>${extra}</small>` : ""}`), el("span", "n", String(count)), ...buttons);
  return row;
}
export function btn(label: string, onclick: () => void, disabled = false, cls = "") {
  const b = el("button", cls);
  b.textContent = label;
  b.disabled = disabled;
  b.onclick = onclick;
  return b;
}
export const myVehicle = (k: VehicleKind) => game?.myVehicles().find((v) => v.kind === k);
/**
 * What sells in one go at the market ("Sell everything": harvest, catch and food; materials and seeds stay, they
 * are needed for building and sowing) and what it brings now.
 */
export function goodsToSell() {
  const now = game?.now() ?? Date.now();
  const goods = ITEM_IDS.filter((k) => ITEMS[k].sell && takesRoom(k) && have(k) > 0 && (ITEMS[k].kind === "produce" || ITEMS[k].kind === "food"));
  return { goods, n: goods.reduce((n, k) => n + have(k), 0), worth: goods.reduce((n, k) => n + sellPrice(k, now) * have(k), 0) };
}
/** Sells everything `goodsToSell` lists (only standing at the market; the server checks). */
export const sellGoods = () => { for (const k of goodsToSell().goods) game?.sell(k, have(k)); };

/** "You are here" or "n tiles away" with a button to go there. */
export function placeHead(parts: HTMLElement[], here: boolean, x: number, y: number) {
  if (here) { parts.push(el("p", "note", t("here"))); return; }
  // away: one button that says how far and why (the sheet's own buttons work once there)
  const d = Math.max(1, Math.round(game?.dist(x, y) ?? 0));
  const b = btn("", () => game?.walkTo(x, y), false, "bigBtn goBtn");
  b.innerHTML = `${rideNow().flying ? t("flyThere") : t("goThere")}<small>${t("away", d)}</small>`;
  parts.push(b);
}


/**
 * How much room my things have and what makes it: everything I own is in one place, wherever I am. Storehouses, the
 * trailer and the plane only add room, so there is nothing to carry around. A bar shows how full it is.
 */
export function roomParts(): HTMLElement[] {
  const used = loadOf(inv), share = Math.min(100, Math.round((used / Math.max(1, room.size)) * 100));
  const parts = [`🎒 ${BAG_SIZE}`];
  if (room.stores) parts.push(`🏚 ${room.stores > 1 ? `${room.stores} × ` : ""}${STORE_SIZE}`);
  if (room.trailer) parts.push(`🛞 ${TRAILER_SIZE}`);
  if (room.plane) parts.push(`✈️ ${PLANE_CARGO}`);
  const bar = el("div", `projBar roomBar${share >= 90 ? " full" : ""}`, `<b style="width:${share}%"></b><span>${t("roomUsed", used, room.size)}</span>`);
  bar.id = "roomBar";
  const out = [bar, el("p", "roomFrom", t("roomFrom", parts.join(" + ")))];
  if (share >= 70) { // what would add room (a storehouse always can; trailer and plane once)
    const more = [`🏚 ${t("store")} +${STORE_SIZE}`];
    if (!room.trailer) more.push(`🛞 ${itemName("trailer")} +${TRAILER_SIZE}`);
    if (!room.plane) more.push(`✈️ ${itemName("plane")} +${PLANE_CARGO}`);
    out.push(el("p", "roomFrom", `${t("moreRoom")}: ${more.join(" · ")}`));
  }
  return out;
}

export function renderSheet() {
  show("sheet", !!sheet);
  $("today").classList.toggle("covered", !!sheet); // its details would shine through the open sheet
  $("sheet").classList.toggle("tall", sheet === "market" || sheet === "bag" || sheet === "menu"); // shopping needs room more than the view of the island
  for (const [id, k] of [["bagBtn", "bag"], ["marketBtn", "market"], ["mapBtn", "map"]] as const) $(id).classList.toggle("on", sheet === k);
  if (!sheet) { updateInset(); return; }
  const parts: HTMLElement[] = [];
  const r = rideNow();

  if (sheet === "bag") {
    bagParts(parts);
  } else if (sheet === "market") {
    marketParts(parts);
  } else if (sheet === "map") {
    $("sheetTitle").textContent = `🗺 ${t("map")} · ${world.name}`;
    parts.push(el("p", "", t(r.flying ? "mapFly" : "mapHint")));
    const canvas = document.createElement("canvas");
    canvas.id = "mapCanvas";
    canvas.onclick = (e) => {
      const box = canvas.getBoundingClientRect(), s = box.width / WORLD_W;
      const x = Math.floor((e.clientX - box.left) / s), y = Math.floor((e.clientY - box.top) / s);
      if (x < 0 || y < 0 || x >= WORLD_W || y >= WORLD_H) return;
      game?.walkTo(x, y);
      closeSheet();
    };
    parts.push(canvas);
    parts.push(el("p", "mapKey", `<b style="color:#ffe14d">●</b> ${t("mapRipe")} · <b style="color:#ff5a5a">○</b> ${t("mapHungry")} · <b style="color:#3fe06a">○</b> ${t("mapReady")}`));
  } else {
    menuParts(parts);
  }
  $("sheetBody").replaceChildren(...parts);
  if (sheet === "map") redrawMap();
  updateInset();
}
// ---- The ☰ menu: four tabs, each one question. How is my island doing? What have I collected? How do I look?
// And the settings with the help. ----
/** Help topics that are unfolded (the sheet is drawn anew now and then; they stay as the player left them). */
const openHelp = new Set<string>();
/** The feedback box is made once, so half-written words survive the sheet being drawn anew. */
let feedback: HTMLElement[] | null = null;

function menuParts(parts: HTMLElement[]) {
  $("sheetTitle").textContent = `☰ ${world.name || t("menu")}`;
  const tabs = el("div", "mtabs");
  for (const [id, icon, label] of [
    ["island", "🏝️", t("tabIsland")], ["collect", "🏅", t("tabCollect")], ["look", "👕", t("tabLook")], ["settings", "⚙️", t("tabSettings")],
  ] as const) {
    const b = el("button", menuTab === id ? "on" : "", `${icon}<small>${label}</small>`);
    b.id = `menu-${id}`;
    b.onclick = () => { setMenuTab(id); $("sheetBody").scrollTop = 0; renderSheet(); };
    tabs.append(b);
  }
  parts.push(tabs);

  if (menuTab === "island") {
    const lv = levelOf(stats);
    parts.push(el("h4", "", `⭐ ${t("level", lv.level)}`), el("div", "xpBar", `<i style="width:${Math.round(100 * (lv.xp - lv.from) / (lv.to - lv.from))}%"></i><span>${t("xpLine", lv.xp, lv.to)}</span>`));
    if ((stats.dailyStreak ?? 0) >= 2) parts.push(el("p", "", t("streak", stats.dailyStreak)));
    parts.push(el("p", "", t("invite")), el("div", "code", world.code || "…"));
    parts.push(...rankParts());
    parts.push(btn(t("goHome"), () => { game?.home(); closeSheet(); toast(t("goneHome")); }, false, "bigBtn"));
    parts.push(btn(t("leave"), () => { leave(); void showLobby(); }, false, "bigBtn red"));
  }
  if (menuTab === "collect") parts.push(...badgeParts(), ...albumParts());
  if (menuTab === "look") parts.push(...lookParts(), ...petParts());
  if (menuTab === "settings") {
    parts.push(btn(`${isMuted() ? "🔇" : "🔊"} ${t("sound")}: ${isMuted() ? t("off") : t("on")}`, () => { setMuted(!isMuted()); renderSheet(); }, false, "bigBtn"));
    parts.push(btn(`🎵 ${t("music")}: ${musicOn() ? t("on") : t("off")}`, () => { setMusic(!musicOn()); renderSheet(); }, false, "bigBtn"));
    parts.push(btn(`🍃 ${t("calm")}: ${calm() ? t("on") : t("off")}`, () => { setCalm(!calm()); renderSheet(); }, false, "bigBtn"));
    parts.push(btn(`${t("textSize")}: ${bigText() ? t("textBig") : t("textNormal")}`, () => { setBigText(!bigText()); renderSheet(); }, false, "bigBtn"));
    parts.push(btn(otherLang(), switchLang, false, "bigBtn"));
    if (pushSupported()) {
      const b = btn(`🔔 ${t("remind")}: ${pushOn() ? t("on") : t("off")}`, async () => {
        b.disabled = true;
        const r = await setPush(!pushOn());
        toast(t(r === "on" ? "remindOn" : r === "off" ? "remindOff" : r === "denied" ? "remindDenied" : "remindFail"), 6000);
        renderSheet();
      }, false, "bigBtn");
      parts.push(b);
    } else if (needsHomeScreen()) parts.push(el("p", "", t("remindIphone")));
    // help: one fold-out section per topic, instead of a long wall of text
    parts.push(el("h4", "", t("help")));
    for (const part of t("helpText").split("<br><br>")) {
      const m = /^<b>(.*?)<\/b>(.*)$/s.exec(part);
      const title = m ? m[1] : "…";
      const d = el("details", "help", `<summary>${title}</summary><div>${(m ? m[2] : part).replace(/^\s*(–|<br>)\s*/, "")}</div>`);
      d.open = openHelp.has(title);
      d.ontoggle = () => { if (d.open) openHelp.add(title); else openHelp.delete(title); };
      parts.push(d);
    }
    parts.push(...(feedback ??= feedbackParts()));
    parts.push(el("p", "", `${t("version")}: ${built.toLocaleString(lang)}`));
  }
}
export function redrawMap() {
  const c = document.getElementById("mapCanvas") as HTMLCanvasElement | null;
  if (c && game) drawMap(c, game.mapInfo(), account?.id ?? null);
}
setInterval(() => { if (sheet === "map") redrawMap(); }, 500); // players move

// ---- My things: three tabs like the market (things, animals, gear), each row explains itself ----
function bagParts(parts: HTMLElement[]) {
  $("sheetTitle").textContent = `🎒 ${t("backpack")} · 🪙 ${have("coins")}`;
  const now = game?.now() ?? Date.now();
  const things = ITEM_IDS.filter((k) => takesRoom(k) && have(k) > 0);
  const pets = game?.myAnimals() ?? [];
  const gear = [...TOOLS, ...VEHICLES, ...DECO_IDS].filter((k) => have(k) > 0);
  const waiting = pets.filter((a) => a.readyAt === null || now >= a.readyAt).length; // hungry or ready
  const tabs = el("div", "mtabs");
  for (const [id, icon, label, badge] of [
    ["things", "🎒", t("tabThings"), ""],
    ["animals", "🐾", t("tabAnimals"), waiting ? String(waiting) : ""],
    ["gear", "🔧", t("tabGear"), ""],
  ] as const) {
    const b = el("button", bagTab === id ? "on" : "", `${icon}<small>${label}</small>${badge ? `<i>${badge}</i>` : ""}`);
    b.id = `bag-${id}`;
    b.onclick = () => { setBagTab(id); $("sheetBody").scrollTop = 0; renderSheet(); };
    tabs.append(b);
  }
  parts.push(tabs);
  const toMarket = (label: string) => btn(label, () => { setMarketTab("buy"); openSheet("market"); }, false, "bigBtn");

  if (bagTab === "things") {
    parts.push(...roomParts());
    // what sells in one go, and the way there: one tap from "full" to "room again"
    const sale = goodsToSell(), atMarket = !!game?.nearMarket();
    if (sale.n) {
      parts.push(btn(atMarket ? `💰 ${t("sellAll")} +${sale.worth} 🪙` : `🏪 ${t("sellAtMarket", sale.n, sale.worth)}`, () => {
        if (atMarket) sellGoods();
        else { game?.gotoMarket(); setMarketTab("sell"); openSheet("market"); }
      }, false, "bigBtn sellGoods"));
    }
    if (!things.length) parts.push(el("p", "", t("nothingYet")));
    const groups: [string, ItemId[]][] = [
      [t("grpGoods"), things.filter((k) => ITEMS[k].kind === "produce" || ITEMS[k].kind === "food")],
      [t("grpMaterial"), things.filter((k) => ITEMS[k].kind === "material")],
      [t("grpSeeds"), things.filter((k) => ITEMS[k].kind === "seed")],
      [t("grpOther"), things.filter((k) => !["produce", "food", "material", "seed"].includes(ITEMS[k].kind))],
    ];
    for (const [title, ks] of groups) {
      if (!ks.length) continue;
      parts.push(el("h4", "", title));
      for (const k of ks) {
        const seed = ITEMS[k].kind === "seed" ? seedInfo(k, now) : null;
        const sub = seed ? seed.line : k === "rocket" ? t("rocketInfo") : ITEMS[k].sell ? t("priceEach", sellPrice(k, now)) : "";
        // throwing away is a way out when the room is full; quiet, and a toast offers to undo it
        parts.push(mrow(seed?.icon ?? ITEMS[k].icon, itemName(k), have(k), sub, [btn("🗑", () => game?.drop(k, have(k)), false, "drop")]));
      }
    }
  }

  if (bagTab === "animals") {
    if (!pets.length) parts.push(toMarket(`🛒 ${t("buyAnimals")}`));
    for (const a of pets) {
      const def = ANIMALS[a.kind], d = Math.round(game?.dist(Math.floor(a.x), Math.floor(a.y)) ?? 0);
      const state = a.readyAt === null ? `${t("hungry")} · ${t("eats")} ${list(def.feed)}` : now >= a.readyAt ? `${ITEMS[def.product].icon} ${t("readyNow")}` : t("readyIn", duration(a.readyAt - now));
      const where = a.follow ? t("followsYou") : d <= 1 ? t("standsHere") : t("standsAway", d);
      const row = mrow(def.icon, animalName(a.kind), 0, `${state}<br>${where}`,
        !a.follow && d > 1 ? [btn(t("goThere"), () => { game?.walkTo(Math.floor(a.x), Math.floor(a.y)); closeSheet(); })] : []);
      if (a.readyAt === null || now >= a.readyAt) row.classList.add("order", "ready"); // something to do there
      parts.push(row);
    }
  }

  if (bagTab === "gear") {
    if (!gear.length) parts.push(toMarket(`🛒 ${t("buyGear")}`));
    const deco = DECO_IDS.filter((k) => have(k) > 0);
    for (const k of deco) parts.push(mrow(ITEMS[k].icon, itemName(k), have(k), t("visitShopHint"), []));
    for (const k of gear.filter((x) => TOOLS.includes(x))) parts.push(mrow(ITEMS[k].icon, itemName(k), 0, vehicleInfo(k), []));
    for (const k of gear.filter((x) => VEHICLES.includes(x as VehicleKind))) {
      const v = myVehicle(k as VehicleKind);
      if (!v) { parts.push(mrow(ITEMS[k].icon, itemName(k), 0, k === "plane" ? t("youFly") : k === "tractor" ? t("youDrive") : t("behindYou"), [])); continue; }
      const d = Math.round(game?.dist(Math.floor(v.x), Math.floor(v.y)) ?? 0);
      parts.push(mrow(ITEMS[k].icon, itemName(k), 0, `${vehicleInfo(k)}<br>${d <= 1 ? t("standsHere") : t("standsAway", d)}`,
        d > 1 ? [btn(t("goThere"), () => { game?.walkTo(Math.floor(v.x), Math.floor(v.y)); closeSheet(); })] : []));
    }
  }
}

// ---- The market: four tabs, each one thing to do (sell, deliver orders, buy, build together) ----
/**
  * One row of the market or my things: the picture, the name with how many I have, one short line, the buttons. Everything a row
 * says is about that row, so nothing needs explaining.
 */
function mrow(icon: string, name: string, n: number, sub: string, buttons: HTMLButtonElement[]) {
  const row = el("div", "line mrow");
  row.append(el("span", "ic", icon), el("span", "nm", `${name}${n ? `<span class="cnt">×${n}</span>` : ""}${sub ? `<small>${sub}</small>` : ""}`), ...buttons);
  return row;
}
/** What a seed grows into (season seeds: this week's plant), for its picture and its line. */
function seedInfo(k: ItemId, now: number) {
  const crop = k === "seasonSeeds" ? CROPS[SEASON_CROP[seasonAt(now)]] : seedCrop(k);
  const main = crop?.yields ? (Object.keys(crop.yields) as ItemId[]).find((i) => ITEMS[i].kind === "produce") : undefined;
  const into = crop?.yields ? list(crop.yields) : crop?.becomes === TILE.TREE ? "🌳" : "";
  return { icon: main ? ITEMS[main].icon : ITEMS[k].icon, line: crop ? `${duration(crop.growMs)} → ${into}` : "" };
}

function marketParts(parts: HTMLElement[]) {
  $("sheetTitle").textContent = `🏪 ${t("market")} · 🪙 ${have("coins")}`;
  const here = !!game?.nearMarket();
  if (!here) { const mi = game?.nearestMarket() ?? -1; placeHead(parts, false, mi % WORLD_W, Math.floor(mi / WORLD_W)); }
  const now = game?.now() ?? Date.now();
  const sellable = ITEM_IDS.filter((k) => ITEMS[k].sell && takesRoom(k) && have(k) > 0);
  const deliverable = orders.filter((o) => have(o.item) >= o.n).length;
  // the world project: the one being built, or the next one (not started yet), or null when all are done
  const built = game?.built() ?? [], proj = game?.project() ?? null;
  const pdef = proj ? PROJECT_BY_ID[proj.id] : nextProject(built);
  const need = projectMissing(proj ?? (pdef && { id: pdef.id, stage: 0, have: {} }));
  const canBring = (Object.keys(need) as ItemId[]).some((k) => have(k) > 0);
  const wished = visit ? (Object.keys(visitMissing(visit)) as ItemId[]) : [];
  // the tabs, with a badge where something can be done right now
  const tabs = el("div", "mtabs");
  for (const [id, icon, label, badge] of [
    ["sell", "🪙", t("tabSell"), sellable.length ? String(sellable.length) : ""],
    ["orders", "📜", t("tabOrders"), deliverable ? `✓${deliverable}` : board.some((o) => o.by !== account?.id) ? "📌" : ""],
    ["buy", "🛒", t("tabBuy"), ""],
    ["project", pdef?.icon ?? "🏛️", t("tabProject"), canBring ? "!" : ""],
    ["visit", "⛵", t("tabVisit"), wished.some((k) => have(k) > 0) ? "!" : ""],
  ] as const) {
    const b = el("button", marketTab === id ? "on" : "", `${icon}<small>${label}</small>${badge ? `<i${id === "orders" ? ' class="go"' : ""}>${badge}</i>` : ""}`);
    b.id = `tab-${id}`;
    b.onclick = () => { setMarketTab(id); $("sheetBody").scrollTop = 0; renderSheet(); };
    tabs.append(b);
  }
  parts.push(tabs);

  if (marketTab === "sell") {
    const wanted = wantedItems(now), sale = goodsToSell();
    parts.push(el("p", "wanted", t("wantedLine", wanted.map((k) => `${ITEMS[k].icon} ${itemName(k)}`).join(", "))));
    if (!sellable.length) parts.push(el("p", "", t("nothingToSell")));
    if (sale.n) { // harvest, catch and food in one tap (materials and seeds stay: they are for building and sowing)
      const b = btn("", sellGoods, !here, "bigBtn");
      b.innerHTML = `💰 ${t("sellAll")} +${sale.worth} 🪙<small>${sale.goods.map((k) => `${ITEMS[k].icon}${have(k)}`).join(" ")}</small>`;
      parts.push(b);
    }
    const groups: [string, ItemId[]][] = [
      [t("grpGoods"), sellable.filter((k) => ITEMS[k].kind === "produce" || ITEMS[k].kind === "food")],
      [t("grpMaterial"), sellable.filter((k) => ITEMS[k].kind === "material")],
      [t("grpOther"), sellable.filter((k) => !["produce", "food", "material"].includes(ITEMS[k].kind))],
    ];
    for (const [title, ks] of groups) {
      if (!ks.length) continue;
      parts.push(el("h4", "", title));
      for (const k of ks) {
        const price = sellPrice(k, now), hot = wanted.includes(k);
        parts.push(mrow(ITEMS[k].icon, itemName(k), have(k), `${hot ? "🔥 " : ""}${t("priceEach", price)}`, [
          btn("1", () => game?.sell(k, 1), !here, "small"),
          btn(t("allFor", price * have(k)), () => game?.sell(k, have(k)), !here),
        ]));
      }
    }
  }

  if (marketTab === "orders") {
    if (!orders.length) parts.push(el("p", "", t("noOrders")));
    // the ones I can deliver right now first, marked: what to do here is seen at a glance
    for (const o of [...orders].sort((a, b) => Number(have(b.item) >= b.n) - Number(have(a.item) >= a.n))) {
      const ready = have(o.item) >= o.n;
      const row = mrow(ITEMS[o.item].icon, `${o.n} × ${itemName(o.item)}`, 0, t("orderLine", orderPay(o.reward, game?.built()), have(o.item), o.n),
        [btn(t("deliver"), () => game?.deliver(o.id), !here || !ready, "deliver")]);
      row.classList.add("order");
      if (ready) row.classList.add("ready");
      parts.push(row);
    }
    boardParts(parts, here);
  }

  if (marketTab === "buy") {
    const coins = have("coins");
    const buyBtns = (k: ItemId, price: number) => [
      btn(t("buyN", 1, price), () => game?.buy(k, 1), !here || coins < price),
      btn(t("buyN", 5, price * 5), () => game?.buy(k, 5), !here || coins < price * 5),
    ];
    parts.push(el("h4", "", t("grpSeeds")));
    for (const k of ITEM_IDS.filter((x) => ITEMS[x].buy && ITEMS[x].kind === "seed")) {
      const s = seedInfo(k, now);
      parts.push(mrow(s.icon, itemName(k), have(k), s.line, buyBtns(k, ITEMS[k].buy!)));
    }
    parts.push(el("h4", "", t("grpAnimals")));
    for (const k of ANIMAL_KINDS) {
      const d = ANIMALS[k], mine = game?.myAnimals().filter((a) => a.kind === k).length ?? 0;
      const woods = k === "pig" ? ` · ${t("woodsFaster")}` : "";
      parts.push(mrow(d.icon, animalName(k), mine, `${t("everyTime", ITEMS[d.product].icon, duration(d.everyMs))} · ${t("eats")} ${list(d.feed)}${woods}`,
        [btn(`${d.buy} 🪙`, () => game?.buyAnimal(k), !here || coins < d.buy)]));
    }
    // tools and vehicles: with coins, or built from materials (the workshop); one of each is enough
    for (const [title, ks] of [[t("grpTools"), TOOLS], [t("grpVehicles"), VEHICLES]] as const) {
      parts.push(el("h4", "", title));
      for (const k of ks) {
        const price = ITEMS[k].buy!, cost = CRAFTS[k] ?? {};
        if (have(k)) {
          parts.push(mrow(ITEMS[k].icon, itemName(k), 0, `✓ ${t("owned")} · ${vehicleInfo(k)}`,
            VEHICLES.includes(k as VehicleKind) ? [btn(t("sellFor", ITEMS[k].sell!), () => game?.sell(k, 1), !here, "small")] : []));
          continue;
        }
        const can = canAfford(inv, cost);
        parts.push(mrow(ITEMS[k].icon, itemName(k), 0, `${vehicleInfo(k)}<br>${t("orBuild", list(cost))}`, [
          btn(`${price} 🪙`, () => game?.buy(k, 1), !here || coins < price),
          btn(`🔧 ${t("build")}`, () => game?.craft(k), !here || !can),
        ]));
      }
    }
    parts.push(el("h4", "", t("grpOther")));
    for (const k of ITEM_IDS.filter((x) => ITEMS[x].buy && ITEMS[x].kind === "weapon")) {
      parts.push(mrow(ITEMS[k].icon, itemName(k), have(k), t("rocketInfo"), buyBtns(k, ITEMS[k].buy!)));
    }
  }

  // the visiting boat: today's wish (bring things, paid at once) and its rare decorations
  if (marketTab === "visit" && visit) {
    const left = visitMissing(visit), done = !Object.keys(left).length;
    parts.push(el("h4", "", t("visitTitle")), el("p", "", t("visitHint")));
    for (const [k, n] of Object.entries(visit.need) as [ItemId, number][]) {
      const got = Math.min(n, visit.have[k] ?? 0), bring = Math.min(n - got, have(k));
      parts.push(mrow(ITEMS[k].icon, itemName(k), 0, `${got} / ${n}${got < n ? ` · ${t("visitOwned", have(k))}` : ""}`,
        got < n ? [btn(bring > 0 ? `${t("bringAll", bring)} · ${wishPay(k, bring)} 🪙` : t("bringAll", 0), () => game?.bringWish(k, bring), !here || bring <= 0, "wish")] : [btn("✓", () => {}, true)]));
    }
    parts.push(el("p", "projGood", done ? t("visitDone") : t("visitKeepsake", `${ITEMS[visit.keepsake].icon} ${itemName(visit.keepsake)}`)));
    if (visit.helpers.length) { const p = el("p", ""); p.textContent = t("visitHelpers", visit.helpers.join(", ")); parts.push(p); }
    parts.push(el("h4", "", t("visitShop")));
    for (const k of visit.stock) {
      parts.push(mrow(ITEMS[k].icon, itemName(k), have(k), t("visitShopHint"),
        [btn(`${DECO_PRICES[k]} 🪙`, () => game?.buyDeco(k), !here || have("coins") < DECO_PRICES[k], "deco")]));
    }
  }

  // the building everybody builds: what the current stage still needs, and a button to bring it; what is built
  if (marketTab === "project") {
    const stage = proj?.stage ?? 0, def = pdef?.stages[stage];
    if (!pdef || !def) parts.push(el("h4", "", t("projectsTitle")), el("p", "", t("projectsAllDone")));
    else {
      parts.push(el("h4", "", `${pdef.icon} ${t("projectTitle", projectName(pdef.id))}`));
      parts.push(el("p", "projGood", `✨ ${t("projectGood", projectGood(pdef.id))}`));
      const share = Math.round(projectShare(proj) * 100);
      const bar = el("div", "projBar", `<b style="width:${share}%"></b><span>${t("projectStage", stage + 1, pdef.stages.length, stageName(pdef.id, stage))} · ${share} %</span>`);
      bar.id = "projBar";
      parts.push(bar, el("p", "", t("stageRewardLine", list(def.reward), def.perItem)));
      for (const [k, n] of Object.entries(def.need) as [ItemId, number][]) {
        const got = Math.min(n, proj?.have[k] ?? 0), left = n - got, bring = Math.min(left, have(k));
        parts.push(mrow(ITEMS[k].icon, itemName(k), 0, `${got} / ${n}`,
          left ? [btn(t("bringAll", bring), () => game?.contribute(k, bring), !here || bring <= 0, "bring")] : [btn("✓", () => {}, true)]));
      }
    }
    // what already stands, and what it does for everybody
    if (built.length) {
      parts.push(el("h4", "", t("projectsBuilt")));
      for (const b of built) parts.push(el("p", "projGood", `${PROJECT_BY_ID[b.id].icon} <b>${projectName(b.id)}</b> – ${projectGood(b.id)}`));
    }
  }
}

export function vehicleInfo(k: ItemId) {
  if (k === "rod") return t("rodInfo");
  if (k === "axe") return t("axeInfo");
  if (k === "pickaxe") return t("pickaxeInfo");
  if (k === "fineRod") return t("fineRodInfo");
  if (k === "can") return t("canInfo");
  return k === "plane" ? t("planeInfo", PLANE_CARGO) : k === "trailer" ? t("trailerInfo", TRAILER_SIZE) : t("tractorInfo");
}

// While a place is open, its buttons turn on as soon as the figure gets there (and the distance stays current).
let placeSig = "";
setInterval(() => {
  if (!sheet || !game) return;
  let sig = "";
  if (sheet === "market") { const i = game.nearestMarket(); sig = `${game.nearMarket()}|${Math.round(game.dist(i % WORLD_W, Math.floor(i / WORLD_W)))}`; }
  else if (sheet === "bag") sig = `${game.nearMarket()}|${game.myVehicles().map((v) => Math.round(game!.dist(Math.floor(v.x), Math.floor(v.y)))).join(",")}`;
  if (sig !== placeSig) { placeSig = sig; renderSheet(); }
}, 400);

$("menuBtn").onclick = () => openSheet("menu");
$("chips").onclick = () => { setBagTab("things"); openSheet("bag"); }; // the room counter opens the things
$("bagBtn").onclick = () => openSheet("bag");
$("marketBtn").onclick = () => openSheet("market");
$("mapBtn").onclick = () => openSheet("map");
$("sheetClose").onclick = closeSheet;
$("centerBtn").onclick = () => game?.recenter();

/** Choosing my shirt and hat colour: two rows of colour dots (the figure changes for everybody at once). */
function lookParts(): HTMLElement[] {
  const code = stats.look ?? 0;
  const shirt = code ? (code - 1) % SHIRT_COUNT : shirtOf(account?.id ?? ""), hat = code ? Math.floor((code - 1) / SHIRT_COUNT) : 0;
  const row = (label: string, colors: string[], on: number, pick: (k: number) => void) => {
    const r = el("div", "swatches", `<b>${label}</b>`);
    colors.forEach((c, k) => {
      const b = el("button", k === on ? "on" : "");
      b.style.background = c;
      b.setAttribute("aria-label", `${label} ${k + 1}`);
      b.onclick = () => pick(k);
      r.append(b);
    });
    return r;
  };
  const hex = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
  return [
    el("h4", "", t("lookTitle")),
    row(t("lookShirt"), SHIRTS.map(hex), shirt, (k) => game?.setLook(lookCode(k, hat))),
    row(t("lookHat"), HATS.map(([c]) => c), hat, (k) => game?.setLook(lookCode(shirt, k))),
  ];
}

/** The island's board: what the others offer (one tap buys it), mine, and what I could put up. */
function boardParts(parts: HTMLElement[], here: boolean) {
  const me = account?.id;
  const others = board.filter((o) => o.by !== me), mine = board.filter((o) => o.by === me);
  parts.push(el("h4", "", t("boardTitle")), el("p", "", t("boardHint")));
  for (const o of [...others, ...mine]) {
    const own = o.by === me, price = offerPrice(o.item, o.n);
    const row = mrow(ITEMS[o.item].icon, `${o.n} × ${itemName(o.item)}`, 0, "",
      [btn(own ? t("boardBack") : t("boardBuy", price), () => game?.takeOffer(o.id), !here || (!own && have("coins") < price), own ? "small" : "take")]);
    const who = el("small", "", "");
    who.textContent = own ? t("boardMine", price) : o.name; // a name is text, never markup
    row.querySelector(".nm")!.append(who);
    parts.push(row);
  }
  if (mine.length >= BOARD_MAX) return;
  const spare = ITEM_IDS.filter((k) => offerable(k) && have(k) > 0);
  if (!spare.length) return;
  parts.push(el("h4", "", t("boardPut")));
  for (const k of spare) {
    const n = Math.min(BOARD_LOT, have(k));
    parts.push(mrow(ITEMS[k].icon, itemName(k), have(k), "",
      [btn(t("boardOffer", n, offerPrice(k, n)), () => game?.offer(k), !here, "offer")]));
  }
}

/** Companions: buy one once, then take it along or send it home. */
function petParts(): HTMLElement[] {
  return [
    el("h4", "", t("petTitle")),
    el("p", "", t("petHint")),
    ...PET_IDS.map((id) => {
      const code = petCode(id), owned = !!stats[`pet:${id}`], along = stats.pet === code;
      const label = along ? t("petHome") : owned ? t("petTake") : `${PET_PRICES[id]} 🪙`;
      return mrow(PET_ICONS[id], t(`pet_${id}`), 0, along ? t("petAlong") : owned ? t("petWaits") : "",
        [btn(label, () => game?.setPet(along ? 0 : code), !owned && have("coins") < PET_PRICES[id], "pet")]);
    }),
  ];
}
