// The bottom sheets: backpack, market (with tabs), storehouse, map and the ☰ menu.
import {
  CRAFTS, ITEMS, ITEM_IDS, PLANE_CARGO, TRAILER_SIZE, WORLD_H, WORLD_W, canAfford, capacityOf, loadOf, takesRoom,
  VEHICLES, STORE_SIZE, ANIMALS, ANIMAL_KINDS, levelOf, sellPrice, wantedItems, type Inventory, type ItemId,
  PROJECT_BY_ID, nextProject, orderPay, projectMissing, projectShare, SHIRT_COUNT, lookCode, TOOLS,
  type VehicleKind,
} from "@mpgame/shared";
import { albumParts, badgeParts, rankParts } from "./today";
import { needsHomeScreen, pushOn, pushSupported, setPush } from "./remind";
import { animalName, itemName, lang, projectGood, projectName, stageName, t } from "../i18n";
import { drawMap } from "../minimap";
import { HATS, SHIRTS, shirtOf } from "../figure";
import { isMuted, setMuted } from "../sfx";
import { calm, setCalm } from "../motion";
import { musicOn, setMusic } from "../music";
import { bigText, feedbackParts, setBigText } from "./comfort";
import { $, el, show, toast } from "./dom";
import { leave, showLobby } from "../main";
import {
  type Sheet, account, built, game, inv, marketTab, orders, setMarketTab, setSheet, setStoreAt, setStoreItems, sheet,
  stats, storeAt, storeItems, world,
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
  if (kind === "store") {
    const mine = game?.myStores() ?? [];
    if (!mine.includes(storeAt)) { setStoreAt(mine[0] ?? -1); setStoreItems({}); }
    if (storeAt >= 0) game?.store(storeAt); // ask what is inside
  }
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
export const vehicleIcon = (k: VehicleKind) => ITEMS[k].icon;
export const myVehicle = (k: VehicleKind) => game?.myVehicles().find((v) => v.kind === k);
export const room = () => capacityOf(rideNow()) - loadOf(inv);
export const takesRoomHeld = () => ITEM_IDS.filter((k) => takesRoom(k) && have(k) > 0);

/** "You are here" or "n tiles away" with a button to go there. */
export function placeHead(parts: HTMLElement[], here: boolean, x: number, y: number) {
  if (here) { parts.push(el("p", "note", t("here"))); return; }
  const d = Math.max(1, Math.round(game?.dist(x, y) ?? 0));
  parts.push(el("p", "note warn", t("away", d)));
  parts.push(btn(rideNow().flying ? t("flyThere") : t("goThere"), () => game?.walkTo(x, y), false, "bigBtn"));
}
/** Rows of things with "1" and "all" buttons. */
export function moveRows(parts: HTMLElement[], items: Inventory, allLabel: string, move: (k: ItemId, n: number) => void, can: boolean, max: (k: ItemId) => number = () => Infinity) {
  const ids = (Object.keys(items) as ItemId[]).filter((k) => takesRoom(k) && (items[k] ?? 0) > 0);
  if (!ids.length) { parts.push(el("p", "", t("empty"))); return; }
  for (const k of ids) {
    const n = items[k] ?? 0, m = Math.min(n, max(k));
    parts.push(itemLine(k, "", [btn("1", () => move(k, 1), !can || m < 1), btn(`${allLabel} ${Math.max(0, m)}`, () => move(k, m), !can || m < 1)], n));
  }
}


export function renderSheet() {
  show("sheet", !!sheet);
  for (const [id, k] of [["bagBtn", "bag"], ["marketBtn", "market"], ["storeBtn", "store"], ["mapBtn", "map"]] as const) $(id).classList.toggle("on", sheet === k);
  if (!sheet) { updateInset(); return; }
  const parts: HTMLElement[] = [];
  const r = rideNow();

  if (sheet === "bag") {
    $("sheetTitle").textContent = `🎒 ${t("backpack")} · ${t("load", loadOf(inv), capacityOf(r))}`;
    parts.push(el("p", "", t("bagInfo", TRAILER_SIZE, PLANE_CARGO)));
    const groups: [string, ItemId[]][] = [
      [t("materials"), ["coins", "wood", "stone", "iron", "gold"]],
      [t("seedsGroup"), ITEM_IDS.filter((k) => ITEMS[k].kind === "seed")],
      [t("produce"), ITEM_IDS.filter((k) => ITEMS[k].kind === "produce")],
      [t("foodGroup"), ITEM_IDS.filter((k) => ITEMS[k].kind === "food")],
      [t("weapons"), ["rod", ...ITEM_IDS.filter((k) => ITEMS[k].kind === "weapon")]],
    ];
    for (const [title, ids] of groups) {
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
        const status = `${d <= 1 ? t("standsHere") : t("standsAway", d)}${v.cargo ? ` · 📦 ${list(v.cargo)}` : ""}`;
        parts.push(itemLine(k, status, d > 1 ? [btn(t("goThere"), () => { game?.walkTo(Math.floor(v.x), Math.floor(v.y)); closeSheet(); })] : [], 1));
      }
    }
  } else if (sheet === "market") {
    $("sheetTitle").textContent = `🏪 ${t("market")} · 🪙 ${have("coins")}`;
    const here = !!game?.nearMarket();
    const mi = game?.nearestMarket() ?? -1;
    placeHead(parts, here, mi % WORLD_W, Math.floor(mi / WORLD_W));
    // tabs, so the market isn't one long list; a badge says where something can be done right now
    const deliverable = orders.filter((o) => have(o.item) >= o.n).length;
    const sellCount = ITEM_IDS.filter((k) => ITEMS[k].sell && takesRoom(k) && have(k) > 0).length;
    const tabs = el("div", "mtabs");
    // the world project: the one being built, or the next one (not started yet), or null when all are done
    const built = game?.built() ?? [], proj = game?.project() ?? null;
    const pdef = proj ? PROJECT_BY_ID[proj.id] : nextProject(built);
    const need = projectMissing(proj ?? (pdef && { id: pdef.id, stage: 0, have: {} }));
    const canBring = (Object.keys(need) as ItemId[]).some((k) => have(k) > 0);
    for (const [id, icon, label, badge] of [["sell", "🪙", t("tabSell"), deliverable ? "📜" : sellCount ? String(sellCount) : ""], ["buy", "🌱", t("tabBuy"), ""],
      ["animals", "🐾", t("tabAnimals"), ""], ["vehicles", "🚜", t("tabVehicles"), ""], ["project", pdef?.icon ?? "🏛️", t("tabProject"), canBring ? "!" : ""]] as const) {
      const b = el("button", marketTab === id ? "on" : "", `${icon}<small>${label}</small>${badge ? `<i>${badge}</i>` : ""}`);
      b.id = `tab-${id}`;
      b.onclick = () => { setMarketTab(id); renderSheet(); };
      tabs.append(b);
    }
    parts.push(tabs);
    // the orders everyone in this world can deliver (they pay more than selling)
    if (marketTab === "sell" && orders.length) {
      parts.push(el("h4", "", `📜 ${t("orders")}`), el("p", "", t("ordersHint")));
      for (const o of orders) {
        const row = itemLine(o.item, t("orderLine", orderPay(o.reward, game?.built()), have(o.item), o.n), [btn(t("deliver"), () => game?.deliver(o.id), !here || have(o.item) < o.n, "deliver")], o.n);
        row.classList.add("order");
        parts.push(row);
      }
    }
    if (marketTab === "sell") {
    parts.push(el("h4", "", t("sellFromBag")));
    const sellable = ITEM_IDS.filter((k) => ITEMS[k].sell && takesRoom(k) && have(k) > 0);
    if (!sellable.length) parts.push(el("p", "", t("nothingToSell")));
    // harvest, catch and food in one go (materials and seeds stay: they are needed for building and sowing)
    const goods = sellable.filter((k) => ITEMS[k].kind === "produce" || ITEMS[k].kind === "food");
    const now = game?.now() ?? Date.now(), wanted = wantedItems(now);
    const worth = goods.reduce((n, k) => n + sellPrice(k, now) * have(k), 0);
    parts.push(el("p", "wanted", t("wantedLine", wanted.map((k) => `${ITEMS[k].icon} ${itemName(k)}`).join(", "))));
    if (goods.length > 1) {
      const b = btn(`💰 ${t("sellAll")} +${worth} 🪙`, () => { for (const k of goods) game?.sell(k, have(k)); }, !here, "bigBtn");
      b.title = t("sellAllHint");
      parts.push(b);
    }
    for (const k of sellable) {
      const price = sellPrice(k, now);
      parts.push(itemLine(k, `${price} 🪙 ${t("each")}${wanted.includes(k) ? ` · <b class="hot">${t("wanted")}</b>` : ""}`, [
        btn("1", () => game?.sell(k, 1), !here),
        btn(`${t("all")} +${price * have(k)} 🪙`, () => game?.sell(k, have(k)), !here),
      ]));
    }
    }
    if (marketTab === "buy") {
    parts.push(el("h4", "", t("buy")));
    for (const k of ITEM_IDS.filter((x) => ITEMS[x].buy && ITEMS[x].kind !== "tool")) {
      const price = ITEMS[k].buy!;
      const crop = seedCrop(k);
      const extra = `${price} 🪙${crop ? ` · ${duration(crop.growMs)} → ${list(crop.yields ?? {})}` : k === "rocket" ? ` · ${t("rocketInfo")}` : ""}`;
      parts.push(itemLine(k, extra, [
        btn("+1", () => game?.buy(k, 1), !here || have("coins") < price),
        btn("+5", () => game?.buy(k, 5), !here || have("coins") < price * 5),
      ]));
    }
    }
    // animals: they follow me home
    if (marketTab === "animals") {
    parts.push(el("h4", "", `🐾 ${t("animalsTitle")}`), el("p", "", t("animalsHint")));
    for (const k of ANIMAL_KINDS) {
      const d = ANIMALS[k], mine = game?.myAnimals().filter((a) => a.kind === k).length ?? 0;
      const row = el("div", "line");
      row.append(el("span", "ic", d.icon), el("span", "nm", `${animalName(k)}<small>${t("everyTime", ITEMS[d.product].icon, duration(d.everyMs))} · 🌾 ${list(d.feed)}</small>`),
        el("span", "n", mine ? `×${mine}` : ""), btn(`${d.buy} 🪙`, () => game?.buyAnimal(k), !here || have("coins") < d.buy));
      parts.push(row);
    }
    }
    // the building everybody builds: what the current stage still needs, and a button to bring it; what is built
    if (marketTab === "project") {
      const stage = proj?.stage ?? 0, def = pdef?.stages[stage];
      if (!pdef || !def) parts.push(el("h4", "", t("projectsTitle")), el("p", "", t("projectsAllDone")));
      else {
        parts.push(el("h4", "", `${pdef.icon} ${t("projectTitle", projectName(pdef.id))}`), el("p", "", t("projectHint")));
        parts.push(el("p", "projGood", `✨ ${t("projectGood", projectGood(pdef.id))}`));
        const share = Math.round(projectShare(proj) * 100);
        const bar = el("div", "projBar", `<b style="width:${share}%"></b><span>${t("projectStage", stage + 1, pdef.stages.length, stageName(pdef.id, stage))} · ${share} %</span>`);
        bar.id = "projBar";
        parts.push(bar, el("p", "", t("stageRewardLine", list(def.reward), def.perItem)));
        for (const [k, n] of Object.entries(def.need) as [ItemId, number][]) {
          const got = Math.min(n, proj?.have[k] ?? 0), left = n - got, bring = Math.min(left, have(k));
          parts.push(itemLine(k, `${got} / ${n}`, left ? [btn(t("bringAll", bring), () => game?.contribute(k, bring), !here || bring <= 0, "bring")] : [btn("✓", () => {}, true)], n));
        }
      }
      // what already stands, and what it does for everybody
      if (built.length) {
        parts.push(el("h4", "", t("projectsBuilt")));
        for (const b of built) parts.push(el("p", "projGood", `${PROJECT_BY_ID[b.id].icon} <b>${projectName(b.id)}</b> – ${projectGood(b.id)}`));
      }
    }
    // vehicles: buy with coins, or build them in the workshop from materials; sell them back
    if (marketTab === "vehicles") {
    parts.push(el("h4", "", `${t("vehicles")} · 🔧 ${t("workshop")}`), el("p", "", t("vehiclesHint")));
    for (const k of [...VEHICLES, ...TOOLS]) {
      const price = ITEMS[k].buy!, cost = CRAFTS[k] ?? {};
      if (have(k)) {
        parts.push(itemLine(k, `${t("owned")} · ${vehicleInfo(k)}`, [btn(t("sellFor", ITEMS[k].sell!), () => game?.sell(k, 1), !here)]));
        continue;
      }
      const can = canAfford(inv, cost);
      parts.push(itemLine(k, `${vehicleInfo(k)}<br>🔧 ${list(cost)}${can ? "" : ` · ${t("missing")}: ${list(missing(cost))}`}`, [
        btn(`${price} 🪙`, () => game?.buy(k, 1), !here || have("coins") < price),
        btn(t("build"), () => game?.craft(k), !here || !can),
      ]));
    }
    }
  } else if (sheet === "store") {
    const stores = game?.myStores() ?? [];
    if (storeAt < 0 || !stores.includes(storeAt)) {
      $("sheetTitle").textContent = `🏚 ${t("storehouse")}`;
      parts.push(el("p", "", t("noStore")));
    } else {
      const sx = storeAt % WORLD_W, sy = Math.floor(storeAt / WORLD_W);
      const here = !!game?.near(storeAt);
      $("sheetTitle").textContent = `🏚 ${t("storehouse")} · ${loadOf(storeItems)}/${STORE_SIZE}`;
      placeHead(parts, here, sx, sy);
      if (stores.length > 1) parts.push(el("p", "", t("moreStores", stores.length)));
      parts.push(el("h4", "", `${t("putInFromBag")} · ${t("load", loadOf(inv), capacityOf(r))}`));
      moveRows(parts, inv, t("all"), (k, n) => game?.store(storeAt, k, n), here, () => STORE_SIZE - loadOf(storeItems));
      parts.push(el("h4", "", t("inStore")));
      moveRows(parts, storeItems, t("takeOut"), (k, n) => game?.store(storeAt, k, -n), here, () => room());
      // a loaded vehicle of mine standing next to the storehouse: straight from it into the storehouse
      for (const v of game?.myVehicles() ?? []) {
        if (!v.cargo || Math.hypot(v.x - (sx + 0.5), v.y - (sy + 0.5)) > 3) continue;
        parts.push(el("h4", "", t("fromVehicle", `${vehicleIcon(v.kind)} ${itemName(v.kind)}`)));
        moveRows(parts, v.cargo, t("all"), (k, n) => game?.store(storeAt, k, n, v.kind), here, () => STORE_SIZE - loadOf(storeItems));
      }
    }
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
  else if (sheet === "store" && storeAt >= 0) sig = `${game.near(storeAt)}|${Math.round(game.dist(storeAt % WORLD_W, Math.floor(storeAt / WORLD_W)))}`;
  else if (sheet === "bag") sig = game.myVehicles().map((v) => Math.round(game!.dist(Math.floor(v.x), Math.floor(v.y)))).join(",");
  if (sig !== placeSig) { placeSig = sig; renderSheet(); }
}, 400);

$("menuBtn").onclick = () => openSheet("menu");
$("chips").onclick = () => openSheet("bag");
$("bagBtn").onclick = () => openSheet("bag");
$("marketBtn").onclick = () => openSheet("market");
$("storeBtn").onclick = () => openSheet("store");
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
