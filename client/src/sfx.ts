// Sound effects, made on the fly with the Web Audio API (no sound files to download).
// Browsers only allow sound after the first touch/click, so the audio context starts on the first tap.

export type Sfx = "chop" | "mine" | "harvest" | "coins" | "build" | "remove" | "fail" | "ram" | "crash" | "alert" | "plane" | "pickup";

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
export function setMuted(m: boolean) {
  muted = m;
  localStorage.setItem("muted", m ? "1" : "0");
  if (!m) play("pickup");
}

/** A short tone: frequency slides from f1 to f2. */
function tone(a: AudioContext, at: number, f1: number, f2: number, dur: number, type: OscillatorType, vol: number) {
  const o = a.createOscillator(), g = a.createGain();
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

export function play(s: Sfx) {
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
  }
}
