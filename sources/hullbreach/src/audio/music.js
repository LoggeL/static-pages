import { rng, smooth } from '../math.js';
import { midi } from './dsp.js';

/**
 * Generative score. There is no recording and no fixed sequence: a composer walks through dark modal harmony around D, lets string voices enter
 * and leave one by one, and places single felt-piano and glass tones with long silences between them. The tension part is a separate pulse
 * whose layers appear with the level.
 */

/** Bowed ensemble on one pitch: many slightly out-of-tune players, each with a private vibrato. */
function strings(s, note, { players = 9, spread = 9, bright = 1, tremolo = 0 }) {
  const f0 = midi(note), R = s.R;
  for (const side of [-1, 1]) {
    const body = s.peak(310, 1.1, 4, s.peak(1150, 1.2, 3, s.pan(side * 0.55))), tone = s.lp(Math.min(3400, 520 + f0 * 3.2) * bright, s.lp(3600, body, -3), -3);
    for (let i = 0; i < players; i++) {
      const cents = R.range(-spread, spread) + side * 1.5, f = f0 * Math.pow(2, cents / 1200), a = s.gain(R.range(0.5, 1) / players, tone), o = s.osc('sawtooth', f, 0, 0, a);
      s.lfo(R.range(4.3, 5.6), f * 0.0024 * R.range(0.4, 1.2), o.frequency); s.lfo(R.range(0.125, 0.5), 0.25 / players, a.gain);
      if (tremolo) s.lfo(tremolo * R.range(0.9, 1.1), 0.42 / players, a.gain);
    }
    const bow = s.gain(0.02, body); s.noise(0, 0, 'pink', s.bp(Math.min(2600, f0 * 5), 0.8, bow)); s.drift(3, 0.012, bow.gain);
  }
}

/** Felt-damped piano string: soft hammer, stretched partials, two-stage decay. */
function felt(s, note) {
  const f0 = midi(note), B = 0.0005, len = s.dur - 0.05, top = s.lp(Math.min(4200, 900 + f0 * 4));
  for (let k = 1; k <= 11; k++) {
    const f = f0 * k * Math.sqrt(1 + B * k * k); if (f > 9000) break;
    const amp = Math.pow(k, -1.35) * (k % 7 === 0 ? 0.3 : 1) * s.R.range(0.8, 1.1), tau = 1.5 / (1 + 0.32 * k) * Math.pow(261 / f0, 0.35);
    for (const d of [-0.35, 0.4]) { s.osc('sine', f * (1 + d / 1200), 0.001, len, s.perc(0.001, 0.007, tau * 0.35, amp * 0.34, top)); s.osc('sine', f * (1 - d / 1500), 0.001, len, s.perc(0.001, 0.012, tau, amp * 0.18, top)); }
  }
  s.burst(0.001, { type: 'bandpass', f: 380, q: 0.8, a: 0.003, tau: 0.022, g: 0.13 }); s.thump(0.001, { f0: 105, f1: 84, tau: 0.03, g: 0.07 });
}

/** Glass and bowed-vibraphone hybrid: few inharmonic partials, slow bloom on the lowest. */
function glass(s, note) {
  const f0 = midi(note), len = s.dur - 0.05;
  for (const [m, g, tau, a] of [[1, 0.6, 1.5, 0.02], [1.0022, 0.1, 1.7, 0.08], [2.003, 0.16, 0.8, 0.006], [2.76, 0.12, 0.42, 0.003], [4.07, 0.04, 0.28, 0.002], [5.42, 0.035, 0.16, 0.002]]) s.osc('sine', f0 * m, 0.001, len, s.perc(0.001, a, tau, g));
}

const PADS = [38, 45, 52, 59, 66], FELTS = [38, 50, 62, 74], GLASSES = [74, 86];
export const INSTRUMENTS = {};
const inst = (key, d) => { INSTRUMENTS[key] = d; };
for (const n of PADS) inst(`pad${n}`, { loop: true, dur: 8, rate: 24000, channels: 2, seed: 200 + n, db: -35, make: (s) => strings(s, n, {}) });
inst('drone', { loop: true, dur: 16, rate: 24000, channels: 2, seed: 241, db: -36, make(s) {
  for (const [f, g] of [[36.75, 0.5], [55, 0.22], [73.4375, 0.42], [110, 0.24], [146.875, 0.13], [220, 0.07], [293.75, 0.035]]) for (const p of [-0.7, 0.7]) {
    const a = s.gain(g * (p < 0 ? 0.65 : 0.45), s.pan(p)); s.osc('triangle', f + (f > 40 ? p * 0.09 * (1 + f / 60) : 0), 0, 0, a); s.lfo(0.0625 * (1 + s.R.int(0, 4)), g * 0.3, a.gain);
  }
  for (const p of [-0.8, 0.8]) { const a = s.gain(0.09, s.pan(p)); s.noise(0, 0, 'pink', s.bp(293.7, 9, a)); s.lfo(0.0625, 0.05, a.gain); }
} });
// A thin cold band far above everything, bowed metal at the edge of hearing.
inst('air', { loop: true, dur: 16, rate: 32000, channels: 2, seed: 242, db: -52, make(s) {
  for (const [f, g] of [[880, 1], [1174.7, 0.8], [1318.5, 0.5], [1760, 0.6], [2349.3, 0.3]]) for (const p of [-0.8, 0.8]) { const a = s.gain(g * 0.5, s.pan(p * s.R())); s.noise(0, 0, 'white', s.bp(f + p * 2, 60, s.gain(3, a))); s.lfo(0.0625 * s.R.int(1, 3), g * 0.45, a.gain); }
} });
for (const n of FELTS) inst(`felt${n}`, { dur: 6, rate: 32000, channels: 1, seed: 250 + n, db: -23, make: (s) => felt(s, n) });
for (const n of GLASSES) inst(`glass${n}`, { dur: 7, rate: 32000, channels: 1, seed: 260 + n, db: -27, make: (s) => glass(s, n) });
for (const v of [0, 1]) {
  inst(`pulse${v}`, { dur: 0.9, rate: 32000, channels: 1, seed: 270 + v, db: -21, make(s) {
    s.thump(0.001, { f0: 112, f1: 55 + v * 1.5, drop: 0.02, a: 0.003, tau: 0.1, g: 1, to: s.drive(1.7) }); s.burst(0.001, { type: 'lowpass', f: 700, f2: 200, sweep: 0.02, a: 0.002, tau: 0.018, g: 0.5 }); s.thump(0.002, { f0: 82, f1: 73.4, a: 0.006, tau: 0.16, g: 0.4 });
  } });
  inst(`taiko${v}`, { dur: 2.6, rate: 32000, channels: 2, seed: 272 + v, db: -17, make(s) {
    const bus = s.drive(2);
    for (const p of [-0.35, 0.35]) { const b = s.pan(p, bus); s.thump(0.001 + (p > 0) * 0.009, { f0: 128 + p * 14, f1: 51 + v * 4, drop: 0.03, a: 0.002, tau: 0.26, g: 0.9, to: b }); s.burst(0.001 + (p > 0) * 0.009, { type: 'lowpass', f: 1900, f2: 260, sweep: 0.03, tau: 0.035, g: 0.7, to: b }); }
    s.modes(0.001, { n: 9, lo: 92, hi: 640, t0: 0.9, t1: 0.2, g: 0.6, tilt: 0.7, beat: 0.3 });
  } });
  // Short bow strokes for the ostinato.
  inst(`spic${v}`, { dur: 0.7, rate: 32000, channels: 2, seed: 274 + v, db: -27, make(s) {
    for (const p of [-0.6, 0.6]) {
      const t = 0.001 + s.R() * 0.008, body = s.peak(290, 1.2, 5, s.pan(p)), env = s.perc(t, 0.011, 0.075, 0.6, body), flt = s.lp(3000, env); flt.frequency.setValueAtTime(3000, t); flt.frequency.setTargetAtTime(480, t, 0.07);
      for (let i = 0; i < 5; i++) s.osc('sawtooth', midi(38 + v * 12) * (1 + s.R.range(-0.006, 0.006)), t, 0.65, s.gain(0.2, flt));
      s.burst(t, { type: 'bandpass', f: 2100, q: 0.9, a: 0.003, tau: 0.016, g: 0.16, to: body });
    }
  } });
}
inst('cluster', { loop: true, dur: 8, rate: 24000, channels: 2, seed: 281, db: -34, *make(s) { for (const n of [62, 63, 68, 69]) { strings(s, n, { players: 3, spread: 14, bright: 0.8, tremolo: 9 }); yield; } } });
// Dry ticking, like a watch under a coat.
inst('tick', { dur: 0.12, rate: 48000, channels: 1, seed: 282, db: -34, make(s) { s.burst(0.0006, { type: 'bandpass', f: 3400, q: 2.2, tau: 0.005, g: 0.6 }); s.modes(0.0006, { n: 5, lo: 1700, hi: 5200, t0: 0.06, t1: 0.03, g: 0.3 }); } });

// Voicings (MIDI) with the chords that may follow. Common tones carry over; nothing resolves for long.
const CHORDS = [
  { bass: 38, notes: [45, 53, 57, 64], next: [1, 2, 3, 6, 7] },   // Dm9
  { bass: 34, notes: [46, 53, 57, 62], next: [0, 2, 4, 5] },      // Bbmaj7
  { bass: 31, notes: [43, 50, 58, 65], next: [0, 3, 5, 1] },      // Gm7
  { bass: 33, notes: [45, 52, 60, 64], next: [0, 1, 4] },         // Am
  { bass: 41, notes: [48, 57, 60, 64], next: [2, 1, 0] },         // Fmaj7
  { bass: 39, notes: [46, 55, 58, 62], next: [0, 0, 3] },         // Ebmaj7, the cold one
  { bass: 38, notes: [45, 50, 55, 64], next: [0, 1, 5] },         // Dsus
  { bass: 38, notes: [44, 50, 53, 59], next: [0, 6] },            // Ddim, rare shadow
];
const SCALE = [62, 64, 65, 69, 72, 74, 76, 77, 81];
const nearest = (list, n) => list.reduce((a, b) => (Math.abs(b - n) < Math.abs(a - n) ? b : a));

export class Composer {
  /** `mixer.note(chain, buffer, ...)` is supplied by the audio system; the composer only decides what happens when. */
  constructor(mixer, seed = 7) {
    this.m = mixer; this.R = rng(seed);
    this.chord = 0; this.nextChord = 0; this.nextTone = 0; this.density = 0.5; this.motif = [0, 2, 1]; this.count = 0;
    this.step = 0; this.nextStep = 0; this.bar = 0; this.pattern = new Uint8Array(16); this.line = new Uint8Array(16); this.rest = false; this.recompose();
  }

  update(now, music, tension) {
    if (music > 0.02) {
      if (this.nextChord < now) this.nextChord = now + 0.1;
      if (this.nextChord < now + 1.5) this.playChord(this.nextChord, tension);
      if (this.nextTone < now) this.nextTone = now + 2 + this.R() * 3;
      if (this.nextTone < now + 0.6) this.playTone(this.nextTone, tension);
    } else { this.nextChord = 0; this.nextTone = 0; }
    if (tension > 0.03) {
      if (this.nextStep < now) this.nextStep = now + 0.06;
      while (this.nextStep < now + 0.22) this.playStep(this.nextStep, tension);
    } else this.nextStep = 0;
  }

  playChord(t, tension) {
    const R = this.R, prev = this.chord, c = CHORDS[this.chord = this.count ? R.pick(CHORDS[prev].next) : 0], len = R.range(13, 21) * (1 - tension * 0.25);
    this.count++; this.density += (R() - this.density) * 0.65; // Bare passages of one or two voices alternate with full ones.
    const voices = 1 + Math.round(this.density * 3.4), from = R.int(0, 3), force = 0.6 + 0.5 * this.density; this.m.bedLevel = R.range(0.45, 1);
    for (let i = 0; i < c.notes.length; i++) {
      if ((i + from) % c.notes.length >= voices) continue;
      const enter = t + (i === 0 ? 0 : R.range(0.4, 4.5)), attack = R.range(3.2, 6), hold = len + R.range(-1, 2) - (enter - t);
      this.m.pad(c.notes[i], enter, attack, Math.max(4, hold), R.range(4.5, 7.5), R.range(0.55, 0.85) * force, R.range(-0.6, 0.6), 700 + 1500 * this.density + tension * 900);
    }
    if (R.chance(0.7)) this.m.pad(c.bass, t + 0.2, 4.5, len, 6, 0.7, 0, 420 + 380 * this.density);
    if (R.chance(0.55)) this.m.tone('felt', c.bass < 36 ? c.bass + 12 : c.bass, t + R.range(0.1, 0.6), R.range(0.5, 0.8), R.range(-0.2, 0.2));
    if (this.count % 3 === 0) for (let i = 0; i < this.motif.length; i++) if (R.chance(0.4)) this.motif[i] = R.int(0, 4);
    this.nextChord = t + len + (this.density < 0.3 ? R.range(1, 5) : 0);
  }

  playTone(t, tension) {
    const R = this.R, c = CHORDS[this.chord], calm = 1 - tension * 0.7;
    if (R.chance(0.34)) { // A fragment of the motif, bent onto the present chord.
      let u = t; const root = R.pick(c.notes) + 12, at = SCALE.indexOf(nearest(SCALE, root));
      for (let i = 0; i < this.motif.length; i++) { this.m.tone('felt', SCALE[Math.min(SCALE.length - 1, at + this.motif[i])], u, R.range(0.3, 0.6) * calm, -0.25 + i * 0.2); u += R.pick([0.9, 1.35, 1.8, 2.7]) * R.range(0.95, 1.08); }
      this.nextTone = u + R.range(4, 11);
    } else {
      const note = R.pick(c.notes) + 12 * R.int(1, 2), high = note > 72;
      this.m.tone(high && R.chance(0.7) ? 'glass' : 'felt', note, t, R.range(0.25, 0.65) * calm, R.range(-0.6, 0.6));
      if (R.chance(0.22)) this.m.tone('glass', nearest(SCALE, note + 7) + 12, t + R.range(0.2, 0.9), 0.22 * calm, R.range(-0.7, 0.7));
      this.nextTone = t + R.range(2.2, 8.5) * (1.5 - this.density * 0.7);
    }
  }

  /** New rhythm every few bars: the first beat stays, the rest shifts. */
  recompose() {
    const R = this.R;
    for (let i = 0; i < 16; i++) { this.pattern[i] = i === 0 ? 3 : i % 8 === 3 ? 2 : i % 4 === 0 ? (R.chance(0.7) ? 2 : 0) : R.chance(0.16) ? 1 : 0; this.line[i] = R.chance(0.68) ? 0 : R.pick([1, 1, 3, 6]); }
  }

  playStep(t, x) {
    const R = this.R, i = this.step, sixteenth = 60 / (74 + 14 * smooth(0.4, 1, x)) / 4, hit = this.pattern[i];
    if (hit && !(this.rest && i > 2)) this.m.drum('pulse', t, (hit === 3 ? 0.95 : hit === 2 ? 0.66 : 0.4) * (0.6 + 0.4 * x), 1, 0);
    if (x > 0.3 && i % 2 === 0) this.m.drum('tick', t, (i % 4 ? 0.35 : 0.6) * smooth(0.3, 0.6, x), R.range(0.96, 1.04), 0.35);
    if (x > 0.45 && !this.rest) { const g = smooth(0.45, 0.8, x) * (i % 4 === 0 ? 0.8 : R.range(0.36, 0.55)); this.m.drum('spic', t, g, Math.pow(2, this.line[i] / 12), i % 2 ? 0.25 : -0.25); }
    if (x > 0.62) {
      const g = smooth(0.62, 0.95, x);
      if (i === 0 && (this.bar % 2 === 0 || R.chance(0.4))) this.m.drum('taiko', t, 0.9 * g, 1, 0);
      else if (i === 10 && R.chance(0.55)) this.m.drum('taiko', t, 0.5 * g, 1.12, 0.2);
      else if (i > 12 && this.bar % 4 === 3) this.m.drum('taiko', t, 0.42 * g, 1.2, -0.2);
    }
    this.nextStep = t + sixteenth; this.step = (i + 1) & 15;
    if (this.step === 0) { this.bar++; this.rest = this.bar % 8 === 7 && x < 0.85; if (this.bar % 4 === 0) this.recompose(); }
  }
}

/** Continuous layers under the score; `bus` picks music or tension, `level` is what drives them. */
export const BEDS = {
  drone: { bus: 'music', rise: 3, fall: 2, layers: [{ gain: (x) => x, speed: () => 1, cutoff: () => 9000 }] },
  air: { bus: 'music', rise: 6, fall: 2, layers: [{ gain: (x) => x, speed: () => 0.997, cutoff: () => 9000 }] },
  cluster: { bus: 'tension', rise: 2.5, fall: 2, layers: [{ gain: (x) => smooth(0.3, 0.95, x), speed: (x) => 0.98 + 0.03 * x, cutoff: (x) => 500 + 2600 * x * x }] },
};
export const base = (kind, note) => { const list = kind === 'pad' ? PADS : kind === 'felt' ? FELTS : GLASSES; let b = list[0]; for (const n of list) if (Math.abs(n - note) < Math.abs(b - note)) b = n; return b; };
