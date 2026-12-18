// Sound effects, made on the fly with the Web Audio API (no sound files to download).
// Browsers only allow sound after the first touch/click, so the audio context starts on the first tap.

export type Sfx =
  | "chop" | "mine" | "harvest" | "coins" | "build" | "remove" | "fail" | "ram" | "crash" | "alert" | "plane" | "pickup"
  | "takeoff" | "landing" | "launch" | "boom"
  | "load" | "unload" | "store" | "toss" | "sow" | "till" | "getOn" | "getOff" | "hitch" | "buy"
  | "splash" | "pop" | "tug" | "fanfare" | "cluck" | "baa" | "moo" | "cook" | "levelUp" | "lucky" | "gift" | "claim" | "tap"
  | "fall" | "crumble";

let ctx: AudioContext | null = null;
let muted = localStorage.getItem("muted") === "1";

function audio(): AudioContext | null {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
// Unlock audio on the first touch, so the first sound is not lost.
window.addEventListener("pointerdown", () => { if (!muted) audio(); }, { once: true });

export const isMuted = () => muted;
/** The audio context (made on first use), or null while muted; for the music. */
export const audioContext = () => audio();
export function setMuted(m: boolean) {
  muted = m;
  const kind = engineKind;
  if (m) { stopEngine(); } // (engineKind stays: switching sound on again starts it)
  localStorage.setItem("muted", m ? "1" : "0");
  if (!m) { play("pickup"); engineKind = null; engineOn(kind); }
}

/** A short tone: frequency slides from f1 to f2. */
function tone(a: AudioContext, at: number, f1: number, f2: number, dur: number, type: OscillatorType, vol: number) {
  const o = a.createOscillator(), g = a.createGain();
  f1 *= rate; f2 *= rate;
  o.type = type;
  o.frequency.setValueAtTime(f1, at);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), at + dur);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** A burst of noise through a filter (knocks, thuds, crashes). */
function noise(a: AudioContext, at: number, dur: number, freq: number, vol: number, q = 1) {
  const len = Math.ceil(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = buf;
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  g.gain.value = vol;
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
}

let lastPlayed: Partial<Record<Sfx, number>> = {};
/** Pitch of the sound being made (a combo plays the same sound higher and higher). */
let rate = 1;

// A short buzz on phones for the moments that matter (switched off together with the sound). Milliseconds, or a
// pattern: buzz, pause, buzz.
const BUZZ: Partial<Record<Sfx, number | number[]>> = {
  chop: 18, mine: 18, harvest: 12, buy: 10, coins: 10, fail: [8, 40, 8], levelUp: [30, 60, 30, 60, 60], lucky: [15, 40, 15],
  gift: 40, claim: [12, 30, 12], tug: [25, 30, 25], crash: 120, boom: 60,
};
function buzz(s: Sfx) {
  const b = BUZZ[s];
  if (b === undefined || muted || !navigator.vibrate) return;
  try { navigator.vibrate(b); } catch { /* not allowed before the first touch: no buzz */ }
}

export function play(s: Sfx, pitch = 1) {
  rate = pitch;
  buzz(s);
  try { playAt(s); } finally { rate = 1; }
}
function playAt(s: Sfx) {
  (window as unknown as { __sfx?: string[] }).__sfx?.push(s); // for automated UI tests
  const a = audio();
  if (!a) return;
  const now = a.currentTime;
  if ((lastPlayed[s] ?? -1) > now - 0.06) return; // a tractor harvesting 9 tiles: one sound, not nine
  lastPlayed[s] = now;
  switch (s) {
    case "chop": noise(a, now, 0.12, 900, 1.2, 2); noise(a, now + 0.14, 0.1, 700, 0.9, 2); break;
    case "mine": tone(a, now, 1800, 1200, 0.08, "square", 0.08); noise(a, now, 0.1, 2500, 0.8, 4); break;
    case "harvest": tone(a, now, 500, 900, 0.12, "sine", 0.2); tone(a, now + 0.08, 700, 1200, 0.12, "sine", 0.15); break;
    case "pickup": tone(a, now, 600, 900, 0.1, "triangle", 0.18); break;
    case "coins": for (let k = 0; k < 3; k++) tone(a, now + k * 0.07, 1500 + k * 300, 2200 + k * 300, 0.09, "triangle", 0.12); break;
    case "build": noise(a, now, 0.15, 250, 2, 1); tone(a, now, 160, 90, 0.15, "sine", 0.3); break;
    case "remove": noise(a, now, 0.2, 400, 1.5, 1); break;
    case "fail": tone(a, now, 220, 160, 0.18, "square", 0.08); break;
    case "ram": noise(a, now, 0.25, 300, 2.5, 0.7); tone(a, now, 120, 60, 0.25, "sawtooth", 0.15); break;
    case "crash": noise(a, now, 0.5, 600, 3, 0.5); noise(a, now + 0.1, 0.4, 250, 2.5, 0.7); break;
    case "alert": tone(a, now, 880, 880, 0.12, "triangle", 0.2); tone(a, now + 0.15, 660, 660, 0.18, "triangle", 0.2); break;
    case "plane": tone(a, now, 180, 420, 0.9, "sawtooth", 0.06); noise(a, now, 0.9, 800, 0.4, 0.5); break;
    case "takeoff": tone(a, now, 200, 520, 1.4, "sawtooth", 0.09); noise(a, now, 1.4, 1500, 0.6, 0.6); break;
    case "landing": tone(a, now, 480, 200, 1.2, "sawtooth", 0.08); noise(a, now + 0.9, 0.3, 900, 1.2, 1); break; // engine down, wheels touch
    case "launch": noise(a, now, 0.6, 1800, 1.2, 0.8); tone(a, now, 300, 1400, 0.5, "sawtooth", 0.05); break;
    case "boom": noise(a, now, 0.7, 180, 4, 0.6); tone(a, now, 90, 40, 0.6, "sine", 0.4); break;
    // crates thumping into a vehicle, one after another
    case "load": for (let k = 0; k < 3; k++) { noise(a, now + k * 0.11, 0.08, 350, 2, 1.2); tone(a, now + k * 0.11, 220, 140, 0.08, "sine", 0.25); } break;
    // the same, lifted out: rising
    case "unload": for (let k = 0; k < 3; k++) { noise(a, now + k * 0.11, 0.08, 500, 2, 1.2); tone(a, now + k * 0.11, 150 + k * 60, 260 + k * 60, 0.08, "sine", 0.2); } break;
    // a wooden door and things set down
    case "store": tone(a, now, 300, 180, 0.12, "triangle", 0.18); noise(a, now + 0.12, 0.15, 260, 1.5, 1); noise(a, now + 0.3, 0.1, 400, 1.5, 0.8); break;
    // thrown away: a whoosh down
    case "toss": noise(a, now, 0.3, 1200, 0.8, 0.5); tone(a, now, 600, 200, 0.25, "sine", 0.1); break;
    // seeds trickling
    case "sow": for (let k = 0; k < 4; k++) noise(a, now + k * 0.05, 0.03, 3000, 3, 0.6); break;
    // a spade in the soil
    case "till": noise(a, now, 0.18, 450, 1.2, 1.3); noise(a, now + 0.2, 0.12, 350, 1.2, 1); break;
    // engine starting / stopping
    case "getOn": tone(a, now, 120, 260, 0.35, "sawtooth", 0.08); tone(a, now + 0.3, 260, 200, 0.25, "square", 0.04); break;
    case "getOff": tone(a, now, 240, 90, 0.4, "sawtooth", 0.07); break;
    // metal clank of the coupling
    case "hitch": tone(a, now, 1300, 900, 0.08, "square", 0.08); tone(a, now + 0.09, 900, 700, 0.12, "square", 0.06); break;
    // paying: coins dropping out
    case "buy": for (let k = 0; k < 2; k++) tone(a, now + k * 0.08, 1800 - k * 300, 1300 - k * 300, 0.09, "triangle", 0.1); break;
    // the line whizzes out, the float plops into the water
    case "splash": noise(a, now, 0.25, 2500, 0.7, 0.35); tone(a, now + 0.28, 900, 300, 0.12, "sine", 0.25); noise(a, now + 0.3, 0.2, 700, 1.4, 1); break;
    // a speech bubble pops up
    case "pop": tone(a, now, 500, 1100, 0.08, "sine", 0.2); break;
    case "tug": tone(a, now, 900, 600, 0.07, "triangle", 0.25); tone(a, now + 0.09, 1000, 700, 0.07, "triangle", 0.25); break; // something bites
    // an order delivered: a little tune
    // animals: a chicken clucks, a sheep bleats (wobbling), a cow moos (low, falling)
    case "cluck": for (let k = 0; k < 3; k++) tone(a, now + k * 0.09, 900 + k * 80, 600, 0.06, "square", 0.06); break;
    case "baa": for (let k = 0; k < 6; k++) tone(a, now + k * 0.07, 520 + (k % 2) * 40, 480 + (k % 2) * 40, 0.08, "sawtooth", 0.05); break;
    case "moo": tone(a, now, 260, 200, 0.7, "sawtooth", 0.07); tone(a, now, 262, 198, 0.7, "triangle", 0.08); break;
    // sizzling in the pan, then a little "ding"
    case "cook": noise(a, now, 0.5, 4000, 0.5, 0.4); tone(a, now + 0.5, 1568, 1568, 0.35, "sine", 0.15); break;
    // a rising run of notes
    case "levelUp": [523, 659, 784, 1047, 1319].forEach((f, k) => tone(a, now + k * 0.08, f, f, k === 4 ? 0.45 : 0.1, "triangle", 0.18)); break;
    // a lucky find: glittering bells
    case "lucky": [1568, 2093, 1760, 2349, 2637].forEach((f, k) => tone(a, now + k * 0.06, f, f * 1.01, 0.25, "sine", 0.1)); break;
    // a present opens: a whoosh up and a bright chord
    case "gift": noise(a, now, 0.35, 2500, 0.5, 0.5); [784, 988, 1175, 1568].forEach((f) => tone(a, now + 0.3, f, f, 0.6, "triangle", 0.08)); break;
    // a reward collected: coins pouring in
    case "tap": tone(a, now, 1200, 900, 0.03, "sine", 0.05); break; // very soft: every tap gets an answer
    case "fall": noise(a, now, 0.5, 500, 0.9, 0.8); noise(a, now + 0.45, 0.25, 160, 2.2, 1); break; // creak, then thud
    case "crumble": for (let k = 0; k < 5; k++) noise(a, now + k * 0.05, 0.06, 1400 - k * 150, 0.7, 3); break;
    case "claim": for (let k = 0; k < 8; k++) tone(a, now + k * 0.05, 1400 + (k % 3) * 260, 2000 + (k % 3) * 260, 0.08, "triangle", 0.09); break;
    case "fanfare": [523, 659, 784, 1047].forEach((f, k) => tone(a, now + k * 0.11, f, f, k === 3 ? 0.3 : 0.12, "triangle", 0.18)); break;
  }
}

// ---- the engine of the vehicle I sit in: a hum for as long as I fly or drive ----
// Phone speakers hardly play anything below ~200 Hz, so the engine is a buzzy mid tone (not a deep rumble),
// with the propeller / pistons as a fast wobble in its loudness.
type Engine = { oscs: OscillatorNode[]; gain: GainNode; vol: number; level: number };
let engine: Engine | null = null;
let engineKind: "plane" | "tractor" | null = null;
export function engineOn(kind: "plane" | "tractor" | null) {
  if (kind === engineKind) return;
  stopEngine();
  engineKind = kind;
  const a = audio();
  if (!kind || !a) return;
  const plane = kind === "plane";
  const filter = a.createBiquadFilter(), gain = a.createGain(), wobble = a.createGain();
  filter.type = "lowpass";
  filter.frequency.value = plane ? 1800 : 1200;
  const oscs: OscillatorNode[] = [];
  for (const [f, type] of [[plane ? 220 : 150, "sawtooth"], [plane ? 331 : 226, "square"]] as [number, OscillatorType][]) {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.value = f;
    o.connect(filter);
    oscs.push(o);
  }
  // loudness wobble: the propeller (fast) or the pistons (slower, chugging)
  const lfo = a.createOscillator(), depth = a.createGain();
  lfo.frequency.value = plane ? 28 : 9;
  depth.gain.value = 0.5;
  wobble.gain.value = 0.6;
  lfo.connect(depth).connect(wobble.gain);
  oscs.push(lfo);
  const vol = plane ? 0.08 : 0.035;
  gain.gain.setValueAtTime(0, a.currentTime); // silent until it moves (engineLevel)
  filter.connect(wobble).connect(gain).connect(a.destination);
  for (const o of oscs) o.start();
  engine = { oscs, gain, vol, level: 0 };
}
/** How hard the engine works, 0 (standing: silent) … 1 (full speed); changes smoothly. */
export function engineLevel(level: number) {
  if (!engine || !ctx) return;
  level = Math.round(level * 10) / 10;
  if (level === engine.level) return;
  engine.level = level;
  const g = engine.gain.gain;
  g.cancelScheduledValues(ctx.currentTime);
  g.setValueAtTime(g.value, ctx.currentTime);
  g.linearRampToValueAtTime(engine.vol * level, ctx.currentTime + 0.4);
}
// Never keep humming in the background (app switched away, screen off).
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { const k = engineKind; stopEngine(); engineKind = null; hiddenKind = k; }
  else if (hiddenKind) { const k = hiddenKind; hiddenKind = null; engineOn(k); }
});
let hiddenKind: "plane" | "tractor" | null = null;
function stopEngine() {
  if (!engine || !ctx) { engine = null; return; }
  const e = engine;
  engine = null;
  e.gain.gain.cancelScheduledValues(ctx.currentTime);
  e.gain.gain.setValueAtTime(e.gain.gain.value, ctx.currentTime);
  e.gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
  for (const o of e.oscs) o.stop(ctx.currentTime + 0.6);
}
