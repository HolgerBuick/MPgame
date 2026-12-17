// Quiet music and the sounds of the island, made in code with the Web Audio API (no files): soft chords and a
// melody wandering over a five-note scale – lower, slower and sparser at night and in the rain – plus birds by day,
// crickets at night, rain when it rains and the sea all the time. Its own switch in the menu; muting all sound
// silences it too, and it stops while the app is in the background.
import { isRaining } from "@mpgame/shared";
import { darkness, dayTime } from "./daytime";
import { audioContext, isMuted } from "./sfx";

let wanted = localStorage.getItem("music") !== "0";
/** Playing while a world is open. */
let active = false;
export const musicOn = () => wanted;
export function setMusic(on: boolean) {
  wanted = on;
  localStorage.setItem("music", on ? "1" : "0");
}
export function startMusic() { active = true; }
export function stopMusic() { active = false; }

const MUSIC_VOL = 0.8, AMB_VOL = 0.7; // under the sound effects (those reach 0.1 … 0.3)
const C4 = 261.63;
const hz = (semi: number) => C4 * 2 ** (semi / 12);
// I – vi – IV – V by day; a darker turn at night (semitones from C4)
const DAY: number[][] = [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]];
const NIGHT: number[][] = [[-3, 0, 4], [-7, -3, 0, 4], [-12, -5, 0, 4], [-5, -1, 2]];
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21]; // C D E G A over two octaves

type Nodes = { music: GainNode; amb: GainNode; rain: GainNode; sea: GainNode; sources: AudioScheduledSourceNode[] };
let nodes: Nodes | null = null;
let nextBar = 0, bar = 0, melodyAt = 4;
let notes = 0; // counted for the automated tests

function noiseBuffer(a: AudioContext, seconds: number) {
  const buf = a.createBuffer(1, Math.ceil(a.sampleRate * seconds), a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

/** The parts that play all the time (sea, rain) and the two volume knobs. */
function build(a: AudioContext): Nodes {
  const music = a.createGain(), amb = a.createGain();
  music.gain.value = 0; amb.gain.value = 0;
  music.gain.linearRampToValueAtTime(MUSIC_VOL, a.currentTime + 3); // fade in
  amb.gain.linearRampToValueAtTime(AMB_VOL, a.currentTime + 3);
  music.connect(a.destination); amb.connect(a.destination);
  const loop = (freq: number, type: BiquadFilterType) => {
    const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    src.buffer = noiseBuffer(a, 3); src.loop = true;
    f.type = type; f.frequency.value = freq;
    g.gain.value = 0;
    src.connect(f).connect(g).connect(amb);
    src.start();
    return { src, g };
  };
  const sea = loop(420, "lowpass"), rain = loop(1800, "highpass");
  // the sea swells slowly
  const lfo = a.createOscillator(), depth = a.createGain();
  lfo.frequency.value = 0.09; depth.gain.value = 0.012;
  lfo.connect(depth).connect(sea.g.gain);
  sea.g.gain.value = 0.02;
  lfo.start();
  return { music, amb, rain: rain.g, sea: sea.g, sources: [sea.src, rain.src, lfo] };
}

function silence() {
  if (!nodes) return;
  const a = audioContext(), n = nodes;
  nodes = null;
  if (!a) { for (const s of n.sources) s.stop(); return; }
  for (const g of [n.music, n.amb]) { g.gain.cancelScheduledValues(a.currentTime); g.gain.setValueAtTime(g.gain.value, a.currentTime); g.gain.linearRampToValueAtTime(0, a.currentTime + 0.8); }
  setTimeout(() => { for (const s of n.sources) s.stop(); n.music.disconnect(); n.amb.disconnect(); }, 1000);
}

/** One soft note: a quick rise, then a slow fade (pads swell slowly, plucked notes fade fast). */
function note(a: AudioContext, out: AudioNode, at: number, f: number, dur: number, vol: number, type: OscillatorType, attack: number, cutoff = 2400) {
  const o = a.createOscillator(), g = a.createGain(), lp = a.createBiquadFilter();
  o.type = type; o.frequency.value = f;
  lp.type = "lowpass"; lp.frequency.value = cutoff;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(lp).connect(g).connect(out);
  o.start(at); o.stop(at + dur + 0.05);
  notes++;
}

/** Plans one bar of music and the island's small sounds in it. */
function scheduleBar(a: AudioContext, n: Nodes, t: number, len: number) {
  const now = Date.now();
  const tod = (window as unknown as { __dayTime?: number }).__dayTime ?? dayTime(now);
  const night = darkness(tod) > 0.5, rain = (window as unknown as { __rain?: boolean }).__rain ?? isRaining(now);
  const chord = (night ? NIGHT : DAY)[bar % 4];
  // pad: the chord, swelling in and out
  for (const s of chord) note(a, n.music, t, hz(s - (night ? 12 : 0)), len + 1.2, 0.016, "triangle", len * 0.4, night ? 700 : 1100);
  // bass: the root, soft (not too deep: phone speakers hardly play below ~120 Hz)
  note(a, n.music, t, hz(chord[0] - 12), len * 0.9, 0.04, "sine", 0.05, 500);
  // melody: a few notes per bar, mostly a step from the last one
  const steps = 8, p = rain ? 0.22 : night ? 0.18 : 0.34;
  for (let k = 0; k < steps; k++) {
    if (Math.random() > (k === 0 ? 0.7 : p)) continue;
    melodyAt = Math.max(0, Math.min(SCALE.length - 1, melodyAt + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
    note(a, n.music, t + (k * len) / steps, hz(SCALE[melodyAt] + (night ? 0 : 12)), 1.1, 0.028, "triangle", 0.01, 2600);
  }
  // the island: birds by day, crickets at night, rain
  if (!night && !rain) {
    for (let k = Math.floor(Math.random() * 3); k > 0; k--) {
      const at = t + Math.random() * len, f = 2600 + Math.random() * 1400;
      for (let c = 0; c < 2 + Math.floor(Math.random() * 3); c++) note(a, n.amb, at + c * 0.09, f + c * 180, 0.07, 0.012, "sine", 0.005, 8000);
    }
  }
  if (night) {
    for (let at = t + Math.random(); at < t + len; at += 0.8 + Math.random() * 1.2) {
      for (let c = 0; c < 3; c++) note(a, n.amb, at + c * 0.045, 4300, 0.03, 0.006, "sine", 0.003, 9000);
    }
  }
  n.rain.gain.setTargetAtTime(rain ? 0.035 : 0, t, 1.5);
  bar++;
}

// Plans a little ahead, so timers that are late now and then don't make the music stumble.
setInterval(() => {
  if (!active || !wanted || isMuted() || document.hidden) { silence(); return; }
  const a = audioContext();
  if (!a || a.state !== "running") return;
  if (!nodes) { nodes = build(a); nextBar = a.currentTime + 0.3; }
  const tod = (window as unknown as { __dayTime?: number }).__dayTime ?? dayTime(Date.now());
  const len = darkness(tod) > 0.5 ? 6.4 : 4.8;
  while (nextBar < a.currentTime + 1.2) { scheduleBar(a, nodes, nextBar, len); nextBar += len; }
  (window as unknown as { __music?: number }).__music = notes; // for automated UI tests
}, 250);
