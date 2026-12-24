// The bottom sheets: my things, market (with tabs), map and the ☰ menu.
import {
  CRAFTS, CROPS, SEASON_CROP, seasonAt, ITEMS, ITEM_IDS, PLANE_CARGO, TRAILER_SIZE, BAG_SIZE, WORLD_H, WORLD_W, canAfford, loadOf, takesRoom,
  VEHICLES, STORE_SIZE, ANIMALS, ANIMAL_KINDS, levelOf, sellPrice, wantedItems, type Inventory, type ItemId,
  PROJECT_BY_ID, nextProject, orderPay, projectMissing, projectShare, SHIRT_COUNT, lookCode, TOOLS,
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
  type Sheet, account, built, game, inv, marketTab, orders, room, setMarketTab, setSheet, sheet, stats, world,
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
  const out = [bar, el("p", "", `${t("roomInfo")} ${t("roomFrom", parts.join(" + "))}`)];
  if (share >= 70) out.push(el("p", "note warn", t("roomMore", STORE_SIZE, TRAILER_SIZE, PLANE_CARGO)));
  return out;
}

export function renderSheet() {
  show("sheet", !!sheet);
  $("sheet").classList.toggle("tall", sheet === "market"); // shopping needs room more than the view of the island
  for (const [id, k] of [["bagBtn", "bag"], ["marketBtn", "market"], ["mapBtn", "map"]] as const) $(id).classList.toggle("on", sheet === k);
  if (!sheet) { updateInset(); return; }
  const parts: HTMLElement[] = [];
  const r = rideNow();

  if (sheet === "bag") {
    $("sheetTitle").textContent = `🎒 ${t("backpack")} · ${loadOf(inv)}/${room.size}`;
    parts.push(...roomParts());
    // what sells in one go, and the way there: one tap from "full" to "room again"
    const sale = goodsToSell(), atMarket = !!game?.nearMarket();
    if (sale.n) {
      parts.push(btn(atMarket ? `💰 ${t("sellAll")} +${sale.worth} 🪙` : `🏪 ${t("sellAtMarket", sale.n, sale.worth)}`, () => {
        if (atMarket) sellGoods();
        else { game?.gotoMarket(); setMarketTab("sell"); openSheet("market"); }
      }, false, "bigBtn sellGoods"));
    }
    // only what I have: a short list is an overview (the album shows everything there is)
    const groups: [string, ItemId[]][] = [
      [t("materials"), ["coins", "wood", "stone", "iron", "gold"]],
      [t("seedsGroup"), ITEM_IDS.filter((k) => ITEMS[k].kind === "seed")],
      [t("produce"), ITEM_IDS.filter((k) => ITEMS[k].kind === "produce")],
      [t("foodGroup"), ITEM_IDS.filter((k) => ITEMS[k].kind === "food")],
      [t("weapons"), ["rod", ...ITEM_IDS.filter((k) => ITEMS[k].kind === "weapon")]],
    ];
    for (const [title, all] of groups) {
      const ids = all.filter((k) => have(k) > 0);
      if (!ids.length) continue;
      parts.push(el("h4", "", title));
      for (const k of ids) {
        const crop = seedCrop(k);
        const extra = crop?.yields ? `${t("grows")} ${duration(crop.growMs)} → ${list(crop.yields)}`
          : crop ? `${t("grows")} ${duration(crop.growMs)}`
          : k === "rocket" ? t("rocketInfo")
          : k === "rod" ? t("rodInfo")
          : k === "gold" ? `${t("goldInfo")} · ${t("sell")}: ${sellPrice(k, Date.now())} 🪙`
          : k === "iron" ? `${t("ironInfo")} · ${t("sell")}: ${sellPrice(k, Date.now())} 🪙`
          : ITEMS[k].sell ? `${t("sell")}: ${sellPrice(k, Date.now())} 🪙 ${t("each")}` : "";
        // things that take room can be thrown away (a way out when the backpack is full)
        const drop = takesRoom(k) && have(k) > 0
          ? [btn("🗑", () => game?.drop(k, have(k)), false, "drop")] // no question: a toast offers to undo it
          : [];
        parts.push(itemLine(k, extra, drop));
      }
    }
    // my animals: what they do, and a way to find them
    const pets = game?.myAnimals() ?? [];
    if (pets.length) {
      parts.push(el("h4", "", t("myAnimals")));
      const now = game?.now() ?? Date.now();
      for (const a of pets) {
        const def = ANIMALS[a.kind], d = Math.round(game?.dist(Math.floor(a.x), Math.floor(a.y)) ?? 0);
        const state = a.readyAt === null ? t("hungry") : now >= a.readyAt ? `${ITEMS[def.product].icon} ${t("readyNow")}` : t("readyIn", duration(a.readyAt - now));
        const row = el("div", "line");
        row.append(el("span", "ic", def.icon), el("span", "nm", `${animalName(a.kind)}<small>${state} · ${a.follow ? t("followsYou") : d <= 1 ? t("standsHere") : t("standsAway", d)}</small>`), el("span", "n", ""));
        if (!a.follow && d > 1) row.append(btn(t("goThere"), () => { game?.walkTo(Math.floor(a.x), Math.floor(a.y)); closeSheet(); }));
        parts.push(row);
      }
    }
    // my vehicles: where they stand (tap one on the map for its buttons)
    const owned = VEHICLES.filter((k) => have(k) > 0);
    if (owned.length) {
      parts.push(el("h4", "", t("vehicles")), el("p", "", t("vehiclesTapHint")));
      for (const k of owned) {
        const v = myVehicle(k);
        if (!v) { parts.push(itemLine(k, k === "plane" ? t("youFly") : k === "tractor" ? t("youDrive") : t("behindYou"), [], 1)); continue; }
        const d = Math.round(game?.dist(Math.floor(v.x), Math.floor(v.y)) ?? 0);
        const status = d <= 1 ? t("standsHere") : t("standsAway", d);
        parts.push(itemLine(k, status, d > 1 ? [btn(t("goThere"), () => { game?.walkTo(Math.floor(v.x), Math.floor(v.y)); closeSheet(); })] : [], 1));
      }
    }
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
    $("sheetTitle").textContent = `☰ ${world.name || t("menu")}`;
    const lv = levelOf(stats);
    parts.push(el("h4", "", `⭐ ${t("level", lv.level)}`), el("div", "xpBar", `<i style="width:${Math.round(100 * (lv.xp - lv.from) / (lv.to - lv.from))}%"></i><span>${t("xpLine", lv.xp, lv.to)}</span>`));
    if ((stats.dailyStreak ?? 0) >= 2) parts.push(el("p", "", t("streak", stats.dailyStreak)));
    parts.push(...rankParts());
    parts.push(...badgeParts());
    parts.push(...albumParts());
    parts.push(...lookParts());
    parts.push(el("p", "", t("invite")), el("div", "code", world.code || "…"));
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
    parts.push(btn(t("goHome"), () => { game?.home(); closeSheet(); toast(t("goneHome")); }, false, "bigBtn"));
    parts.push(...feedbackParts());
    // help: one fold-out section per topic, instead of a long wall of text
    parts.push(el("h4", "", t("help")));
    for (const part of t("helpText").split("<br><br>")) {
      const m = /^<b>(.*?)<\/b>(.*)$/s.exec(part);
      const d = el("details", "help", `<summary>${m ? m[1] : "…"}</summary><div>${(m ? m[2] : part).replace(/^\s*(–|<br>)\s*/, "")}</div>`);
      parts.push(d);
    }
    parts.push(btn(t("leave"), () => { leave(); void showLobby(); }, false, "bigBtn red"));
    parts.push(el("p", "", `${t("version")}: ${built.toLocaleString(lang)}`));
  }
  $("sheetBody").replaceChildren(...parts);
  if (sheet === "map") redrawMap();
  updateInset();
}
export function redrawMap() {
  const c = document.getElementById("mapCanvas") as HTMLCanvasElement | null;
  if (c && game) drawMap(c, game.mapInfo(), account?.id ?? null);
}
setInterval(() => { if (sheet === "map") redrawMap(); }, 500); // players move

// ---- The market: four tabs, each one thing to do (sell, deliver orders, buy, build together) ----
/**
 * One row of the market: the picture, the name with how many I have, one short line, the buttons. Everything a row
 * says is about that row, so nothing needs explaining.
 */
function mrow(icon: string, name: string, n: number, sub: string, buttons: HTMLButtonElement[]) {
  const row = el("div", "line mrow");
  row.append(el("span", "ic", icon), el("span", "nm", `${name}${n ? ` <span class="cnt">×${n}</span>` : ""}${sub ? `<small>${sub}</small>` : ""}`), ...buttons);
  return row;
}
/** What a seed grows into (season seeds: this week's plant), for its picture and its line. */
function seedInfo(k: ItemId, now: number) {
  const crop = k === "seasonSeeds" ? CROPS[SEASON_CROP[seasonAt(now)]] : seedCrop(k);
  const main = crop?.yields ? (Object.keys(crop.yields) as ItemId[]).find((i) => ITEMS[i].kind === "produce") : undefined;
  return { icon: main ? ITEMS[main].icon : ITEMS[k].icon, line: crop ? `${duration(crop.growMs)} → ${list(crop.yields ?? {})}` : "" };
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
  // the tabs, with a badge where something can be done right now
  const tabs = el("div", "mtabs");
  for (const [id, icon, label, badge] of [
    ["sell", "🪙", t("tabSell"), sellable.length ? String(sellable.length) : ""],
    ["orders", "📜", t("tabOrders"), deliverable ? `✓${deliverable}` : ""],
    ["buy", "🛒", t("tabBuy"), ""],
    ["project", pdef?.icon ?? "🏛️", t("tabProject"), canBring ? "!" : ""],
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
$("chips").onclick = () => openSheet("bag");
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
