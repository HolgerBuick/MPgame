// German or English, picked from the browser language.
import type { CropId, ItemId } from "@mpgame/shared";

export const lang: "de" | "en" = (navigator.language || "en").toLowerCase().startsWith("de") ? "de" : "en";

const en = {
  login: "Log in", register: "Create new account", passwordPh: "Password", logout: "Log out", changePw: "🔑 Password",
  oldPwPh: "Current password", newPwPh: "New password", newPw2Ph: "New password again", save: "Save", cancel: "Cancel",
  mustChangeNote: "Please choose your own password first.", pwMismatch: "The two new passwords are different.",
  pwChanged: "Password changed.", back2: "Back", worlds: "Worlds", players: "Players",
  nameShort: "The name needs at least 3 letters or digits.", nameTaken: "This name is taken – please choose another.",
  passwordShort: "The password needs at least 4 characters.", wrongLogin: "Name or password is wrong.",
  wrongPassword: "The current password is wrong.", samePassword: "The new password must be different.",
  tooMany: "Too many wrong tries. Please wait 10 minutes.", notYourself: "You can't do that to your own account.",
  fillIn: "Please enter name and password.",
  enter: "Enter", del: "Delete", deleteAll: "Delete all worlds", confirmDelWorld: "Delete world „{0}“ for good?",
  confirmDelAll: "Really delete ALL {0} worlds for good?", confirmDelUser: "Delete player „{0}“? Their worlds stay.",
  newPwFor: "New password for {0}:", makeAdmin: "Make admin", removeAdmin: "Remove admin",
  owner: "Owner", members: "Players", created: "created", lastLogin: "last login", never: "never",
  noneYet: "Nothing here yet.", deletedN: "{0} world(s) deleted.",
  namePh: "Your name", play: "Play", yourWorlds: "Your worlds", noWorlds: "No worlds yet – create one!",
  newWorldPh: "New world name", create: "Create", joinPh: "Join code", join: "Join", online: "online",
  code: "Code", leave: "Leave world", connecting: "Connecting…", version: "Version",
  retrying: "Server not reachable – trying again…", install: "📲 Install as app", centerTitle: "Back to your figure", help: "How to play", close: "Close", menu: "Menu",
  backpack: "Backpack", market: "Market", invite: "Invite friends with this code:",
  free: "free", costs: "costs", missing: "missing", grows: "grows", gives: "gives", back: "back",
  needMore: "You're missing {0}. You can buy seeds at the market 🏪.",
  needMaterial: "You're missing {0}. Chop trees 🪵 or mine rocks 🪨.",
  materials: "Materials", seedsGroup: "Seeds", produce: "Harvest", tools: "Vehicles", empty: "empty",
  workshop: "Workshop", workshopHint: "Build it yourself from materials:", build: "Build", owned: "you have one",
  tractorInfo: "faster · harvests everything it drives past, and sows on the way",
  ironInfo: "from iron ore (rust-brown rocks)",
  sell: "Sell", buy: "Buy", all: "all", each: "each", sellHint: "Sell what you gathered or harvested for coins:",
  buyHint: "Buy seeds. Better seeds take longer to grow, but earn more:", nothingToSell: "Nothing to sell yet.",
  growing: "{0} is growing – ready in {1}",
  blocked: "Can't get there. Chop trees or mine rocks to open a path.",
  inTheWay: "Somebody is standing there – step aside first.",
  cantAfford: "You don't have enough for that.",
  gone: "That's no longer possible here.", notYours: "Somebody else built that – only they can change it.",
  notHere: "Not possible here.", done: "✓ Done", repeatHint: "tap or swipe over tiles", waiting: "{0} waiting", youHave: "you have {0}",
  full: "Your backpack is full! Sell things at the market 🏪, put them in your storehouse 🏚 or throw some away (🗑 in the backpack).",
  dropConfirm: "Throw away all {0} {1}?",
  storeFull: "The storehouse is full.", notEmpty: "Empty the storehouse first.",
  farFromMarket: "You can only trade at the market stall 🏪 – walk there first.",
  cantLand: "You can't land here – fly over grass, sand or a path.", flying: "Not while flying – land first.",
  rocketInfo: "tap a flying plane (up to 10 tiles away) to shoot at it",
  tooFar: "Too far away – a rocket reaches 10 tiles.", noRocket: "You have no rocket – buy some at the market 🚀",
  hit: "🚀 {0} hit your plane!", shotDown: "💥 {0} shot down your plane! You landed with a parachute.",
  load: "{0}/{1} full", bagInfo: "Coins and vehicles take no room. A tractor's trailer carries {0} more, a plane {1} more.",
  goToMarket: "🧭 Walk to the market", atMarket: "You are at the market stall.",
  notAtMarket: "Trading works only at the market stall 🏪 in the middle of the island.",
  storehouse: "Storehouse", inStore: "In the storehouse", putIn: "Put in", takeOut: "Take out",
  storeHint: "Everything here is safe and takes no room in your backpack. Only you can open it.",
  goCloser: "Walk next to the storehouse to put things in or take them out.", storeEmpty: "Nothing stored yet.",
  takeOff: "✈️ Take off", land: "🛬 Land", planeInfo: "flies over water and fences · carries {0} more",
  goldInfo: "from gold ore on the rocky island – for the plane",
  rammed: "🚜 {0} rammed your {1}!", broken: "💥 {0} broke your {1} with a tractor!",
  whileAway: "While you were away: {0}", sound: "Sound", on: "on", off: "off",
  goal: "Goal {0}/{1}", goalDone: "✅ Goal done!", allDone: "🎉 All goals done! Keep building your island.",
  helpText: `<b>Moving</b><br>• Tap a spot: your figure walks there.<br>• Press on your figure and drag: it follows your finger.<br>• Drag the landscape to look around, pinch to zoom. 📍 brings you back.<br><br><b>Gathering</b> – just tap it:<br>• Tree 🌳 → 2 🪵 wood + 1 sapling<br>• Rock → 2 🪨 stone<br>• Iron ore (rust-brown rock) → 1 🔩 iron + 1 🪨<br>• Gold ore (only on the rocky island) → 1 🥇 gold + 1 🪨<br>• Ripe crop (sparkles) → harvest<br><br><b>Farming</b><br>1. Tap grass → „Make a field“<br>2. Tap the field → sow wheat, carrots or pumpkins<br>3. Wait: wheat 4 min, carrots 8 min, pumpkin 15 min – you see it grow. When it sparkles, tap to harvest. You always get a seed back.<br><br><b>Backpack 🎒 and storehouse 🏚</b><br>Your backpack holds 50 things (coins and vehicles take no room; 🗑 throws something away). Build a storehouse (12 🪵 + 6 🪨) and tap it to put things in or take them out – up to 500. A tractor's trailer carries 60 more.<br><br><b>Market 🏪</b><br>The market is a stall in the middle of the island: bring your goods there to sell them and buy seeds. Its <b>workshop</b> builds a 🚜 tractor (10 🪵 + 5 🔩) and a ✈️ plane (20 🪵 + 20 🔩 + 10 🥇).<br><br><b>Tractor 🚜</b><br>Faster, and it works while driving: ripe crops next to it are harvested by themselves. Choose an action for many tiles (e.g. „Sow wheat“) and it sows every free field you drive past; with „Make a field“ or „Stone path“ it works the ground under it.<br><br><b>Ramming 💥</b><br>Drive your tractor against someone else's fence, gate or scarecrow (or tap it → „Ram“): a fence breaks after 3 hits, a gate after 4. Damage heals by itself, one hit a minute. The owner gets a message. A <b>stone wall</b> (3 🪨 + 1 🔩) stops every tractor.<br><br><b>Other islands 🌉</b><br>In the east are a rocky island (lots of iron, the only gold) and a forest island. Tap water at the shore → „Bridge“ (2 🪵 + 1 🪨 per piece) and build over the sea, piece by piece. Everybody can use bridges.<br><br><b>Plane ✈️</b><br>„Take off“ (button at the top), then tap where you want to go: the plane flies there – over water, fences and woods – and lands by itself (next to it, if the spot itself is no place to land). It carries 150 things more than your backpack: fly to the rocky island, fill it up, and land right in front of your storehouse – tap the storehouse while flying – to unload. You can't work while flying.<br><br><b>Rockets 🚀 and anti-aircraft</b><br>Buy rockets at the market (20 coins). Tap someone else's plane while it flies within 10 tiles: a rocket hits 3 times out of 4, after 3 hits the plane is shot down – it is lost, the pilot lands with a parachute, and what doesn't fit in the backpack falls out. An <b>anti-aircraft gun</b> (10 🪨 + 5 🔩, tap grass) shoots every 4 seconds at other people's planes within 6 tiles. A damaged plane repairs itself, one hit a minute.<br><br><b>Building</b><br>Tap grass or sand: fences, gates, walls, floors, paths, scarecrows, storehouses, anti-aircraft guns. Tap something you built to take it down – you get the materials back. Only you can change what you built.<br><br><b>Garden with a gate</b><br>Fences keep other players out. Tap a piece of fence → „Gate“: only you can walk through your gate (green knob); for others it is closed (red knob).<br><br><b>Many tiles at once</b><br>A chosen action stays active (orange bar at the bottom): just tap more tiles, or swipe over many at once – your figure does them one after another. Tap one again to take it back. While it is active, move the map with two fingers. „✓ Done“ ends it.`,
};
type Dict = typeof en;

const de: Dict = {
  login: "Anmelden", register: "Neues Konto erstellen", passwordPh: "Passwort", logout: "Abmelden", changePw: "🔑 Passwort",
  oldPwPh: "Bisheriges Passwort", newPwPh: "Neues Passwort", newPw2Ph: "Neues Passwort wiederholen", save: "Speichern", cancel: "Abbrechen",
  mustChangeNote: "Bitte wähle zuerst ein eigenes Passwort.", pwMismatch: "Die beiden neuen Passwörter sind verschieden.",
  pwChanged: "Passwort geändert.", back2: "Zurück", worlds: "Welten", players: "Spieler",
  nameShort: "Der Name braucht mindestens 3 Buchstaben oder Ziffern.", nameTaken: "Diesen Namen gibt es schon – bitte einen anderen wählen.",
  passwordShort: "Das Passwort braucht mindestens 4 Zeichen.", wrongLogin: "Name oder Passwort stimmt nicht.",
  wrongPassword: "Das bisherige Passwort stimmt nicht.", samePassword: "Das neue Passwort muss anders sein.",
  tooMany: "Zu viele falsche Versuche. Bitte 10 Minuten warten.", notYourself: "Das geht nicht mit deinem eigenen Konto.",
  fillIn: "Bitte Name und Passwort eingeben.",
  enter: "Betreten", del: "Löschen", deleteAll: "Alle Welten löschen", confirmDelWorld: "Welt „{0}“ endgültig löschen?",
  confirmDelAll: "Wirklich ALLE {0} Welten endgültig löschen?", confirmDelUser: "Spieler „{0}“ löschen? Seine Welten bleiben erhalten.",
  newPwFor: "Neues Passwort für {0}:", makeAdmin: "Zum Admin machen", removeAdmin: "Admin entfernen",
  owner: "Besitzer", members: "Spieler", created: "erstellt", lastLogin: "zuletzt angemeldet", never: "nie",
  noneYet: "Noch nichts da.", deletedN: "{0} Welt(en) gelöscht.",
  namePh: "Dein Name", play: "Spielen", yourWorlds: "Deine Welten", noWorlds: "Noch keine Welt – erstelle eine!",
  newWorldPh: "Name der neuen Welt", create: "Erstellen", joinPh: "Beitritts-Code", join: "Beitreten", online: "online",
  code: "Code", leave: "Welt verlassen", connecting: "Verbinde…", version: "Version",
  retrying: "Server nicht erreichbar – neuer Versuch…", install: "📲 Als App installieren", centerTitle: "Zurück zur Figur", help: "So geht's", close: "Schließen", menu: "Menü",
  backpack: "Rucksack", market: "Markt", invite: "Lade Freunde mit diesem Code ein:",
  free: "kostenlos", costs: "kostet", missing: "fehlt", grows: "wächst", gives: "bringt", back: "zurück",
  needMore: "Dir fehlt {0}. Samen kannst du im Markt 🏪 kaufen.",
  needMaterial: "Dir fehlt {0}. Fälle Bäume 🪵 oder baue Felsen ab 🪨.",
  materials: "Material", seedsGroup: "Saatgut", produce: "Ernte", tools: "Fahrzeuge", empty: "leer",
  workshop: "Werkstatt", workshopHint: "Selbst bauen aus Material:", build: "Bauen", owned: "hast du schon",
  tractorInfo: "schneller · erntet alles, woran er vorbeifährt, und sät unterwegs",
  ironInfo: "aus Eisenerz (rostbraune Felsen)",
  sell: "Verkaufen", buy: "Kaufen", all: "alle", each: "je", sellHint: "Verkaufe Gesammeltes und Geerntetes für Münzen:",
  buyHint: "Kaufe Samen. Bessere Samen wachsen länger, bringen aber mehr:", nothingToSell: "Noch nichts zu verkaufen.",
  growing: "{0} wächst – fertig in {1}",
  blocked: "Da komme ich nicht hin. Bäume fällen oder Felsen abbauen öffnet Wege.",
  inTheWay: "Da steht jemand – geh erst einen Schritt zur Seite.",
  cantAfford: "Dafür hast du nicht genug.",
  gone: "Das geht hier nicht mehr.", notYours: "Das hat jemand anderes gebaut – nur er kann es ändern.",
  notHere: "Hier nicht möglich.", done: "✓ Fertig", repeatHint: "Felder antippen oder drüberwischen", waiting: "{0} in Arbeit", youHave: "du hast {0}",
  full: "Dein Rucksack ist voll! Verkauf etwas im Markt 🏪, bring es ins Lagerhaus 🏚 oder wirf etwas weg (🗑 im Rucksack).",
  dropConfirm: "Alle {0} {1} wegwerfen?",
  storeFull: "Das Lagerhaus ist voll.", notEmpty: "Räum das Lagerhaus zuerst aus.",
  farFromMarket: "Handeln geht nur am Marktstand 🏪 – lauf erst hin.",
  cantLand: "Hier kannst du nicht landen – flieg über Gras, Sand oder einen Weg.", flying: "Nicht beim Fliegen – erst landen.",
  rocketInfo: "ein fliegendes Flugzeug antippen (bis 10 Felder weit) und abschießen",
  tooFar: "Zu weit weg – eine Rakete fliegt 10 Felder weit.", noRocket: "Du hast keine Rakete – kauf welche am Markt 🚀",
  hit: "🚀 {0} hat dein Flugzeug getroffen!", shotDown: "💥 {0} hat dein Flugzeug abgeschossen! Du bist mit dem Fallschirm gelandet.",
  load: "{0}/{1} voll", bagInfo: "Münzen und Fahrzeuge brauchen keinen Platz. Der Anhänger am Traktor trägt {0} mehr, ein Flugzeug {1} mehr.",
  goToMarket: "🧭 Zum Markt laufen", atMarket: "Du stehst am Marktstand.",
  notAtMarket: "Handeln geht nur am Marktstand 🏪 in der Inselmitte.",
  storehouse: "Lagerhaus", inStore: "Im Lagerhaus", putIn: "Einlagern", takeOut: "Rausholen",
  storeHint: "Hier ist alles sicher und braucht keinen Platz im Rucksack. Nur du kannst es öffnen.",
  goCloser: "Stell dich neben das Lagerhaus, um etwas einzulagern oder rauszuholen.", storeEmpty: "Noch nichts eingelagert.",
  takeOff: "✈️ Abheben", land: "🛬 Landen", planeInfo: "fliegt über Wasser und Zäune · trägt {0} mehr",
  goldInfo: "aus Golderz auf der Felseninsel – für das Flugzeug",
  rammed: "🚜 Gerammt von {0}: dein(e) {1}!", broken: "💥 Mit dem Traktor kaputt gefahren von {0}: dein(e) {1}!",
  whileAway: "Während du weg warst: {0}", sound: "Ton", on: "an", off: "aus",
  goal: "Ziel {0}/{1}", goalDone: "✅ Ziel geschafft!", allDone: "🎉 Alle Ziele geschafft! Gestalte deine Insel weiter.",
  helpText: `<b>Bewegen</b><br>• Auf eine Stelle tippen: die Figur läuft hin.<br>• Auf die Figur drücken und ziehen: sie folgt dem Finger.<br>• Landschaft ziehen = umschauen, zwei Finger = zoomen. 📍 bringt dich zurück.<br><br><b>Sammeln</b> – einfach antippen:<br>• Baum 🌳 → 2 🪵 Holz + 1 Setzling<br>• Felsen → 2 🪨 Stein<br>• Eisenerz (rostbrauner Felsen) → 1 🔩 Eisen + 1 🪨<br>• Golderz (nur auf der Felseninsel) → 1 🥇 Gold + 1 🪨<br>• Reife Pflanze (funkelt) → ernten<br><br><b>Anbauen</b><br>1. Gras antippen → „Beet anlegen“<br>2. Beet antippen → Weizen, Karotten oder Kürbis säen<br>3. Warten: Weizen 4 Min, Karotten 8 Min, Kürbis 15 Min – du siehst sie wachsen. Wenn es funkelt: antippen und ernten. Einen Samen bekommst du immer zurück.<br><br><b>Rucksack 🎒 und Lagerhaus 🏚</b><br>In den Rucksack passen 50 Sachen (Münzen und Fahrzeuge brauchen keinen Platz; 🗑 wirft etwas weg). Bau ein Lagerhaus (12 🪵 + 6 🪨) und tippe es an, um etwas einzulagern oder rauszuholen – bis zu 500. Der Anhänger am Traktor trägt 60 mehr.<br><br><b>Markt 🏪</b><br>Der Markt ist ein Stand in der Inselmitte: Bring deine Waren dorthin, verkauf sie und kauf Samen. In seiner <b>Werkstatt</b> baust du einen 🚜 Traktor (10 🪵 + 5 🔩) und ein ✈️ Flugzeug (20 🪵 + 20 🔩 + 10 🥇).<br><br><b>Traktor 🚜</b><br>Schneller, und er arbeitet beim Fahren: Reife Pflanzen neben ihm erntet er von selbst. Wählst du eine Aktion für viele Felder (z. B. „Weizen säen“), sät er auf jedes freie Beet, an dem du vorbeifährst; mit „Beet anlegen“ oder „Steinweg“ bearbeitet er den Boden unter sich.<br><br><b>Rammen 💥</b><br>Fahr mit dem Traktor gegen den Zaun, das Tor oder die Vogelscheuche eines anderen (oder antippen → „Rammen“): Ein Zaun geht nach 3 Stößen kaputt, ein Tor nach 4. Schäden heilen von selbst, ein Stoß pro Minute. Der Besitzer bekommt eine Nachricht. Gegen eine <b>Steinmauer</b> (3 🪨 + 1 🔩) kommt kein Traktor an.<br><br><b>Andere Inseln 🌉</b><br>Im Osten liegen eine Felseninsel (viel Eisen, das einzige Gold) und eine Waldinsel. Tippe am Ufer aufs Wasser → „Brücke“ (2 🪵 + 1 🪨 pro Stück) und bau Stück für Stück übers Meer. Brücken darf jeder benutzen.<br><br><b>Flugzeug ✈️</b><br>„Abheben“ (Knopf oben), dann tippst du dein Ziel an: Das Flugzeug fliegt hin – über Wasser, Zäune und Wald – und landet von selbst (daneben, wenn man genau dort nicht landen kann). Es trägt 150 Sachen mehr als der Rucksack: Flieg zur Felseninsel, lade voll und lande direkt vor deinem Lagerhaus – im Flug das Lagerhaus antippen – und lade aus. Beim Fliegen kannst du nicht arbeiten.<br><br><b>Raketen 🚀 und Flugabwehr</b><br>Raketen gibt's am Markt (20 Münzen). Tippe das Flugzeug eines anderen an, wenn es höchstens 10 Felder entfernt fliegt: Eine Rakete trifft 3 von 4 Mal, nach 3 Treffern ist das Flugzeug abgeschossen – es ist weg, der Pilot landet am Fallschirm, und was nicht in den Rucksack passt, fällt heraus. Eine <b>Flugabwehr</b> (10 🪨 + 5 🔩, Gras antippen) schießt alle 4 Sekunden auf fremde Flugzeuge im Umkreis von 6 Feldern. Ein beschädigtes Flugzeug repariert sich, ein Treffer pro Minute.<br><br><b>Bauen</b><br>Gras oder Sand antippen: Zaun, Tor, Mauer, Holzboden, Steinweg, Vogelscheuche, Lagerhaus, Flugabwehr. Gebautes antippen → „Abbauen“, das Material bekommst du zurück. Was du gebaut hast, kann nur du ändern.<br><br><b>Garten mit Tor</b><br>Zäune halten andere Spieler fern. Tippe auf ein Zaunstück → „Tor“: durch dein Tor (grüner Knauf) kannst nur du gehen, für andere ist es zu (roter Knauf).<br><br><b>Viele Felder auf einmal</b><br>Eine gewählte Aktion bleibt aktiv (oranger Rahmen unten): tippe weitere Felder an oder wische mit dem Finger über viele auf einmal – die Figur arbeitet sie der Reihe nach ab. Nochmal antippen nimmt ein Feld zurück. Solange das aktiv ist, verschiebst du die Karte mit zwei Fingern. „✓ Fertig“ beendet das.`,
};

const dict = lang === "de" ? de : en;
export function t(key: keyof Dict, ...args: (string | number)[]): string {
  return dict[key].replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)]));
}

const ITEM_NAMES: Record<"de" | "en", Record<ItemId, string>> = {
  en: {
    coins: "Coins", wood: "Wood", stone: "Stone", iron: "Iron", gold: "Gold", tractor: "Tractor", plane: "Plane", rocket: "Rocket", seeds: "Wheat seeds", carrotSeeds: "Carrot seeds", pumpkinSeeds: "Pumpkin seeds",
    sapling: "Sapling", wheat: "Wheat", carrot: "Carrot", pumpkin: "Pumpkin",
  },
  de: {
    coins: "Münzen", wood: "Holz", stone: "Stein", iron: "Eisen", gold: "Gold", tractor: "Traktor", plane: "Flugzeug", rocket: "Rakete", seeds: "Weizensamen", carrotSeeds: "Karottensamen", pumpkinSeeds: "Kürbissamen",
    sapling: "Setzling", wheat: "Weizen", carrot: "Karotte", pumpkin: "Kürbis",
  },
};
export const itemName = (id: ItemId) => ITEM_NAMES[lang][id];

const CROP_NAMES: Record<"de" | "en", Record<CropId, string>> = {
  en: { wheat: "Wheat", carrot: "Carrots", pumpkin: "Pumpkin", tree: "The tree" },
  de: { wheat: "Weizen", carrot: "Karotten", pumpkin: "Kürbis", tree: "Der Baum" },
};
export const cropName = (id: CropId) => CROP_NAMES[lang][id];

const TILE_NAMES = {
  en: ["Grass", "Water", "Rock", "Sand", "Tree", "Field", "Fence", "Wooden floor", "Scarecrow", "Stone path", "Gate", "Iron ore", "Storehouse", "Market", "Stone wall", "Gold ore", "Bridge", "Anti-aircraft gun"],
  de: ["Gras", "Wasser", "Felsen", "Sand", "Baum", "Beet", "Zaun", "Holzboden", "Vogelscheuche", "Steinweg", "Tor", "Eisenerz", "Lagerhaus", "Markt", "Steinmauer", "Golderz", "Brücke", "Flugabwehr"],
};
export const tileName = (id: number) => TILE_NAMES[lang][id] ?? "?";

const ACTION_NAMES: Record<"de" | "en", Record<string, string>> = {
  en: {
    till: "Make a field", untill: "Remove field", plantTree: "Plant a tree", "sow:wheat": "Sow wheat", "sow:carrot": "Sow carrots",
    "sow:pumpkin": "Sow pumpkin", "build:fence": "Fence", "build:gate": "Gate", "build:floor": "Wooden floor", "build:path": "Stone path",
    "build:scarecrow": "Scarecrow", remove: "Take down", chop: "Chop", mine: "Mine", mineOre: "Mine ore", harvest: "Harvest",
    mineGold: "Mine gold", "build:wall": "Stone wall", "build:store": "Storehouse", "build:bridge": "Bridge", "build:flak": "Anti-aircraft gun", ram: "Ram 💥",
  },
  de: {
    till: "Beet anlegen", untill: "Beet entfernen", plantTree: "Baum pflanzen", "sow:wheat": "Weizen säen", "sow:carrot": "Karotten säen",
    "sow:pumpkin": "Kürbis säen", "build:fence": "Zaun", "build:gate": "Tor", "build:floor": "Holzboden", "build:path": "Steinweg",
    "build:scarecrow": "Vogelscheuche", remove: "Abbauen", chop: "Fällen", mine: "Abbauen", mineOre: "Erz abbauen", harvest: "Ernten",
    mineGold: "Gold abbauen", "build:wall": "Steinmauer", "build:store": "Lagerhaus", "build:bridge": "Brücke", "build:flak": "Flugabwehr", ram: "Rammen 💥",
  },
};
export const actionName = (id: string) => ACTION_NAMES[lang][id] ?? id;

/** Step-by-step goals; each is done when a server-side counter (stats) reaches 1. */
export const GOALS: { stat: string; title: string; how: string }[] = lang === "de" ? [
  { stat: "chop", title: "Fälle einen Baum 🌳", how: "Tippe auf einen Baum. Deine Figur läuft hin und fällt ihn: 2 🪵 Holz + 1 Setzling." },
  { stat: "mine", title: "Baue einen Felsen ab 🪨", how: "Tippe auf einen grauen Felsen: 2 🪨 Stein." },
  { stat: "till", title: "Lege ein Beet an", how: "Tippe auf Gras und wähle unten „Beet anlegen“." },
  { stat: "sow:wheat", title: "Säe Weizen 🌱", how: "Tippe auf das braune Beet und wähle „Weizen säen“. Du hast 3 Weizensamen." },
  { stat: "harvest", title: "Ernte den Weizen 🌾", how: "Weizen braucht 4 Minuten – du siehst ihn jede Minute ein Stück wachsen. Wenn er golden ist und funkelt: antippen. Du bekommst 4 🌾 und einen Samen zurück." },
  { stat: "sell", title: "Verkaufe im Markt 🪙", how: "Lauf zum Marktstand 🏪 in der Inselmitte (antippen), dann Weizen, Holz oder Stein verkaufen." },
  { stat: "buy:carrotSeeds", title: "Kaufe Karottensamen 🥕", how: "Im Markt für 6 🪙. Karotten wachsen 8 Minuten und bringen mehr Münzen als Weizen." },
  { stat: "build:fence", title: "Baue einen Zaun", how: "Tippe auf Gras und wähle „Zaun“ (1 🪵). Die Auswahl bleibt aktiv: wische gleich über weitere Felder, dann „✓ Fertig“." },
  { stat: "build:gate", title: "Baue ein Tor in deinen Zaun 🚪", how: "Tippe auf ein Zaunstück und wähle „Tor“ (1 🪵). Nur du kannst hindurchgehen – so wird dein Garten privat." },
  { stat: "plantTree", title: "Pflanze einen Baum 🌳", how: "Tippe auf Gras und wähle „Baum pflanzen“. Aus dem Setzling wächst in 5 Minuten ein neuer Baum." },
  { stat: "mineOre", title: "Baue Eisenerz ab 🔩", how: "Suche zwischen den Felsen die rostbraunen mit Erzbrocken und tippe sie an: 1 🔩 Eisen + 1 🪨 Stein." },
  { stat: "tractor", title: "Hol dir einen Traktor 🚜", how: "Im 🏪 Markt unter „Werkstatt“: bauen aus 10 🪵 + 5 🔩 oder kaufen für 150 🪙. Damit fährst du schneller, und er erntet und sät beim Drüberfahren." },
  { stat: "build:store", title: "Bau ein Lagerhaus 🏚", how: "Dein Rucksack fasst nur 50 Sachen. Tippe auf Gras und wähle „Lagerhaus“ (12 🪵 + 6 🪨)." },
  { stat: "store", title: "Lagere etwas ein", how: "Tippe auf dein Lagerhaus und lege Holz, Stein oder Ernte hinein." },
  { stat: "build:bridge", title: "Bau eine Brücke 🌉", how: "Im Osten liegen zwei Inseln. Tippe am Ufer aufs Wasser → „Brücke“ und bau Stück für Stück hinüber." },
  { stat: "mineGold", title: "Finde Gold 🥇", how: "Auf der Felseninsel gibt es Golderz (goldene Brocken im Fels). Antippen zum Abbauen." },
  { stat: "plane", title: "Bau ein Flugzeug ✈️", how: "In der Werkstatt am Markt: 20 🪵 + 20 🔩 + 10 🥇. Dann oben „Abheben“." },
] : [
  { stat: "chop", title: "Chop a tree 🌳", how: "Tap a tree. Your figure walks there and chops it: 2 🪵 wood + 1 sapling." },
  { stat: "mine", title: "Mine a rock 🪨", how: "Tap a grey rock: 2 🪨 stone." },
  { stat: "till", title: "Make a field", how: "Tap grass and choose „Make a field“ at the bottom." },
  { stat: "sow:wheat", title: "Sow wheat 🌱", how: "Tap the brown field and choose „Sow wheat“. You have 3 wheat seeds." },
  { stat: "harvest", title: "Harvest the wheat 🌾", how: "Wheat takes 4 minutes – you can see it grow a step every minute. When it is golden and sparkles, tap it. You get 4 🌾 and a seed back." },
  { stat: "sell", title: "Sell at the market 🪙", how: "Walk to the market stall 🏪 in the middle of the island (tap it), then sell wheat, wood or stone." },
  { stat: "buy:carrotSeeds", title: "Buy carrot seeds 🥕", how: "At the market for 6 🪙. Carrots take 8 minutes and earn more coins than wheat." },
  { stat: "build:fence", title: "Build a fence", how: "Tap grass and choose „Fence“ (1 🪵). It stays selected: swipe over more tiles right away, then „✓ Done“." },
  { stat: "build:gate", title: "Put a gate in your fence 🚪", how: "Tap a piece of fence and choose „Gate“ (1 🪵). Only you can walk through – your garden becomes private." },
  { stat: "plantTree", title: "Plant a tree 🌳", how: "Tap grass and choose „Plant a tree“. The sapling grows into a new tree in 5 minutes." },
  { stat: "mineOre", title: "Mine iron ore 🔩", how: "Among the rocks, look for the rust-brown ones with ore lumps and tap them: 1 🔩 iron + 1 🪨 stone." },
  { stat: "tractor", title: "Get a tractor 🚜", how: "In the 🏪 market under „Workshop“: build it from 10 🪵 + 5 🔩 or buy it for 150 🪙. You drive faster, and it harvests and sows as you drive over fields." },
  { stat: "build:store", title: "Build a storehouse 🏚", how: "Your backpack holds only 50 things. Tap grass and choose „Storehouse“ (12 🪵 + 6 🪨)." },
  { stat: "store", title: "Store something", how: "Tap your storehouse and put wood, stone or harvest in it." },
  { stat: "build:bridge", title: "Build a bridge 🌉", how: "There are two islands in the east. Tap water at the shore → „Bridge“ and build across piece by piece." },
  { stat: "mineGold", title: "Find gold 🥇", how: "The rocky island has gold ore (golden lumps in the rock). Tap it to mine." },
  { stat: "plane", title: "Build a plane ✈️", how: "In the workshop at the market: 20 🪵 + 20 🔩 + 10 🥇. Then „Take off“ at the top." },
];

/** Translates a server error code (e.g. "nameTaken"); other messages are shown as they are. */
export const tr = (msg: string) => (Object.hasOwn(dict, msg) ? t(msg as keyof Dict) : msg);
