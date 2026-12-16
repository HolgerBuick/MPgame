// German or English, picked from the browser language.
import type { ItemId } from "@mpgame/shared";

export const lang: "de" | "en" = (navigator.language || "en").toLowerCase().startsWith("de") ? "de" : "en";

const en = {
  namePh: "Your name", play: "Play", yourWorlds: "Your worlds", noWorlds: "No worlds yet – create one!",
  newWorldPh: "New world name", create: "Create", joinPh: "Join code", join: "Join", online: "online",
  code: "code", craft: "Craft", leave: "Leave", connecting: "Connecting…", version: "Version",
  centerTitle: "Back to your figure", help: "Help", close: "Close",
  hands: "Hands: chop, mine, pick up, harvest",
  invEmpty: "Nothing gathered yet",
  helpText: `<b>Moving</b><br>• Tap a spot: your figure walks there.<br>• Press on your figure and drag: it follows your finger.<br>• Drag the landscape: look around. 📍 brings you back.<br><br><b>Doing things</b><br>• Pick a tool or item in the bar at the bottom (✋ = bare hands).<br>• Tap a tile: your figure walks close and uses it there.<br>• The goals at the top lead you step by step.`,
  growing: "Still growing – ready in {0} s",
  treeGrowing: "The tree is growing – {0} s left",
  hoeOnGrass: "The hoe only works on grass.",
  seedsOnSoil: "Seeds need soil. Use the hoe ⛏️ on grass first.",
  saplingOnGrass: "Plant saplings on grass.",
  placeOnGrass: "Place this on grass or sand.",
  blocked: "Can't get there. Chop trees or mine rocks to open a path.",
  inTheWay: "You're standing in the way – step aside first.",
  goal: "Goal {0}/{1}", goalDone: "✅ Goal done!", allDone: "🎉 All goals done! Keep building your island.",
};
type Dict = typeof en;

const de: Dict = {
  namePh: "Dein Name", play: "Spielen", yourWorlds: "Deine Welten", noWorlds: "Noch keine Welt – erstelle eine!",
  newWorldPh: "Name der neuen Welt", create: "Erstellen", joinPh: "Beitritts-Code", join: "Beitreten", online: "online",
  code: "Code", craft: "Herstellen", leave: "Verlassen", connecting: "Verbinde…", version: "Version",
  centerTitle: "Zurück zur Figur", help: "Hilfe", close: "Schließen",
  hands: "Hände: fällen, abbauen, aufheben, ernten",
  invEmpty: "Noch nichts gesammelt",
  helpText: `<b>Bewegen</b><br>• Auf eine Stelle tippen: die Figur läuft hin.<br>• Auf die Figur drücken und ziehen: sie folgt dem Finger.<br>• Die Landschaft ziehen: umschauen. 📍 bringt dich zurück.<br><br><b>Etwas tun</b><br>• Unten ein Werkzeug oder Ding wählen (✋ = Hände).<br>• Ein Feld antippen: die Figur läuft hin und benutzt es dort.<br>• Die Ziele oben führen dich Schritt für Schritt.`,
  growing: "Wächst noch – fertig in {0} s",
  treeGrowing: "Der Baum wächst – noch {0} s",
  hoeOnGrass: "Die Hacke wirkt nur auf Gras.",
  seedsOnSoil: "Samen brauchen ein Beet. Hacke ⛏️ zuerst Gras um.",
  saplingOnGrass: "Setzlinge pflanzt man auf Gras.",
  placeOnGrass: "Das kannst du auf Gras oder Sand stellen.",
  blocked: "Da komme ich nicht hin. Bäume fällen oder Felsen abbauen öffnet Wege.",
  inTheWay: "Du stehst im Weg – geh erst einen Schritt zur Seite.",
  goal: "Ziel {0}/{1}", goalDone: "✅ Ziel geschafft!", allDone: "🎉 Alle Ziele geschafft! Gestalte deine Insel weiter.",
};

const dict = lang === "de" ? de : en;
export function t(key: keyof Dict, ...args: (string | number)[]): string {
  return dict[key].replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)]));
}

const ITEM_NAMES: Record<"de" | "en", Record<ItemId, string>> = {
  en: { wood: "Wood", stone: "Stone", seeds: "Wheat seeds", wheat: "Wheat", sapling: "Sapling", hoe: "Hoe", fence: "Fence", floor: "Wooden floor", scarecrow: "Scarecrow" },
  de: { wood: "Holz", stone: "Stein", seeds: "Weizensamen", wheat: "Weizen", sapling: "Setzling", hoe: "Hacke", fence: "Zaun", floor: "Holzboden", scarecrow: "Vogelscheuche" },
};
export const itemName = (id: ItemId) => ITEM_NAMES[lang][id];

/** Step-by-step goals; each is done when a server-side counter (stats) reaches 1. */
export const GOALS: { stat: string; title: string; how: string }[] = lang === "de" ? [
  { stat: "chop", title: "Fälle einen Baum 🌳", how: "Wähle unten ✋ und tippe auf einen Baum. Deine Figur läuft hin." },
  { stat: "mine", title: "Baue einen Felsen ab 🪨", how: "Mit ✋ auf einen grauen Felsen tippen." },
  { stat: "craft:hoe", title: "Stelle eine Hacke her ⛏️", how: "Oben auf „Herstellen“ tippen. Du brauchst 2 🪵 und 1 🪨." },
  { stat: "till", title: "Lege ein Beet an", how: "Wähle unten die Hacke ⛏️ und tippe auf Gras." },
  { stat: "plant:wheat", title: "Säe Weizen 🌱", how: "Wähle die Samen 🌱 und tippe auf das braune Beet." },
  { stat: "harvest", title: "Ernte Weizen 🌾", how: "Warte, bis der Weizen golden ist (ca. 90 s), dann mit ✋ antippen." },
  { stat: "plant:tree", title: "Pflanze einen Setzling 🌳", how: "Jeder gefällte Baum gibt einen Setzling. Wähle ihn und tippe auf Gras – daraus wächst ein neuer Baum." },
  { stat: "place:scarecrow", title: "Stelle eine Vogelscheuche auf 🧑‍🌾", how: "Herstellen aus 2 🪵 und 3 🌾, dann wählen und auf Gras tippen." },
] : [
  { stat: "chop", title: "Chop a tree 🌳", how: "Pick ✋ at the bottom and tap a tree. Your figure walks there." },
  { stat: "mine", title: "Mine a rock 🪨", how: "Tap a grey rock with ✋." },
  { stat: "craft:hoe", title: "Craft a hoe ⛏️", how: "Tap “Craft” at the top. You need 2 🪵 and 1 🪨." },
  { stat: "till", title: "Make a field", how: "Pick the hoe ⛏️ at the bottom and tap grass." },
  { stat: "plant:wheat", title: "Sow wheat 🌱", how: "Pick the seeds 🌱 and tap the brown field." },
  { stat: "harvest", title: "Harvest wheat 🌾", how: "Wait until the wheat is golden (about 90 s), then tap it with ✋." },
  { stat: "plant:tree", title: "Plant a sapling 🌳", how: "Every chopped tree gives a sapling. Pick it and tap grass – a new tree grows." },
  { stat: "place:scarecrow", title: "Put up a scarecrow 🧑‍🌾", how: "Craft it from 2 🪵 and 3 🌾, then pick it and tap grass." },
];
