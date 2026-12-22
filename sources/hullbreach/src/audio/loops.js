import { smooth } from '../math.js';

/**
 * Loop recipes. Each layer is rendered as an exactly periodic buffer. Layers of one loop run at slightly different speeds, so their sum does not
 * repeat audibly. `gain`, `speed` and `cutoff` map the level (0..1) to the live parameters.
 */
const one = () => 1;
const open = () => 16000;

export const LOOPS = {
  // Drive heard through the frame: sub drone first, then combustion roar, then plasma hiss at full burn.
  engine: { rise: 0.45, fall: 0.9, layers: [
    { dur: 8, rate: 24000, channels: 2, seed: 101, db: -29, gain: (x) => Math.pow(x, 0.55), speed: (x) => 0.86 + 0.2 * x, cutoff: (x) => 140 + 900 * x, make(s) {
      const bus = s.drive(1.8);
      for (const [f, g] of [[36.75, 0.5], [55, 0.42], [73.5, 0.36], [110.1, 0.2], [147, 0.12]]) for (const d of [-0.12, 0.13]) { const a = s.gain(g * 0.5, bus); s.osc('sine', f + d, 0, 0, a); s.lfo(0.25 + s.R() * 0.6, g * 0.16, a.gain); }
      for (const p of [-0.8, 0.8]) { const a = s.gain(0.9, s.pan(p, bus)); s.noise(0, 0, 'brown', s.lp(150, a)); s.drift(3, 0.35, a.gain); }
    } },
    { dur: 8, rate: 32000, channels: 2, seed: 102, db: -29, gain: (x) => Math.pow(x, 1.25), speed: (x) => 0.8 + 0.27 * x, cutoff: (x) => 260 + 3600 * x * x, make(s) {
      for (const p of [-0.75, 0.75]) {
        const bus = s.drive(1.6, s.pan(p)), rough = s.gain(0.8, bus); s.drift(17, 0.45, rough.gain); s.drift(0.9, 0.2, rough.gain);
        s.noise(0, 0, 'pink', s.bp(330 + p * 30, 0.7, s.gain(1.5, rough))); s.noise(0, 0, 'pink', s.bp(860 - p * 60, 0.9, s.gain(0.7, rough)));
        for (const f of [73.5, 110.25, 183.75]) { const o = s.osc('sawtooth', f + p * 0.2, 0, 0, s.lp(620, s.gain(0.09, rough))); s.lfo(0.375, 0.5, o.frequency); }
      }
    } },
    { dur: 7, rate: 32000, channels: 2, seed: 103, db: -37, gain: (x) => smooth(0.45, 1, x), speed: (x) => 0.9 + 0.12 * x, cutoff: open, make(s) {
      for (const p of [-0.9, 0.9]) { const a = s.gain(0.8, s.pan(p)); s.noise(0, 0, 'pink', s.hp(900, s.lp(4200, a))); s.drift(26, 0.45, a.gain); s.noise(0, 0, 'white', s.bp(2300 + p * 120, 9, s.gain(0.5, a))); }
    } },
  ] },

  // Reactor: transformer hum tuned to the key of the score, with a slow containment throb.
  reactor: { rise: 0.8, fall: 1.2, layers: [
    { dur: 8, rate: 24000, channels: 2, seed: 111, db: -40, gain: (x) => 0.4 * smooth(0, 0.15, x) + 0.6 * x, speed: (x) => 0.94 + 0.08 * x, cutoff: (x) => 260 + 1200 * x, make(s) {
      for (const [f, g] of [[55, 0.5], [73.5, 0.4], [110, 0.42], [165.25, 0.16], [220, 0.2], [330, 0.09], [440.25, 0.06]]) for (const d of [-0.125, 0.125]) { const a = s.gain(g * 0.5, s.pan(d * 5)); s.osc('sine', f + d * (1 + f / 200), 0, 0, a); s.lfo(0.5, g * 0.14, a.gain); s.lfo(0.125, g * 0.12, a.gain); }
      const n = s.gain(0.14); s.noise(0, 0, 'pink', s.bp(420, 1.2, n)); s.lfo(0.5, 0.05, n.gain);
    } },
  ] },

  // Air leaving through a hole in the hull.
  vent: { rise: 0.12, fall: 0.5, layers: [
    { dur: 8, rate: 32000, channels: 2, seed: 121, db: -30, gain: (x) => Math.pow(x, 0.7), speed: (x) => 0.82 + 0.2 * x, cutoff: (x) => 700 + 7000 * x, make(s) {
      for (const p of [-0.55, 0.55]) {
        const a = s.gain(0.8, s.pan(p)); s.drift(21, 0.4, a.gain); s.drift(1.1, 0.3, a.gain);
        s.noise(0, 0, 'pink', s.hp(220, s.lp(5200, a))); const w = s.bp(1240 + p * 170, 11, s.gain(0.9, a)); s.noise(0, 0, 'white', w); s.drift(1.6, 160, w.frequency);
        s.noise(0, 0, 'pink', s.lp(190, s.gain(1.1, a)));
      }
    } },
  ] },

  // Fire: breathing roar with pops and the spitting crackle of burning insulation.
  fire: { rise: 0.6, fall: 0.8, layers: [
    { dur: 8, rate: 32000, channels: 2, seed: 131, db: -33, gain: (x) => Math.pow(x, 0.8), speed: (x) => 0.9 + 0.15 * x, cutoff: open, make(s) {
      for (const p of [-0.7, 0.7]) { const a = s.gain(0.9, s.pan(p)); s.drift(5, 0.6, a.gain); s.drift(0.7, 0.3, a.gain); s.noise(0, 0, 'brown', s.lp(420, s.gain(1.5, a))); s.noise(0, 0, 'pink', s.bp(900, 0.6, s.gain(0.35, a))); }
    } },
    { dur: 9, rate: 32000, channels: 2, seed: 132, db: -35, gain: (x) => x, speed: one, cutoff: open, make(s) {
      for (const p of [-0.6, 0.6]) {
        s.crackle(0, 0, (x) => 11 + 8 * Math.sin(x * Math.PI * 4 + p), s.bank([[700, 0.02, 0.8], [1500, 0.014, 0.8], [3100, 0.009, 0.7]], s.pan(p)), { hard: 3.5, width: 0.0009 });
        s.crackle(0, 0, () => 70, s.hp(2800, s.lp(7500, s.pan(p, s.gain(0.4)))), { hard: 5, width: 0.0002 });
      }
    } },
  ] },

  // Two soft tones and a pause. The mixer lets it sink after a while, so it stays a reminder.
  alarm: { rise: 0.05, fall: 0.25, tire: 0.36, layers: [
    { dur: 3.2, rate: 48000, channels: 2, seed: 141, db: -36, gain: one, speed: one, cutoff: (x) => 700 + 1700 * x, make(s) {
      const bus = s.lp(1700, s.gain(1)); bus.connect(s.conv('room', 0.35));
      for (const [t, f] of [[0.02, 440], [0.52, 349.2]]) s.each(t, (u) => { const p = s.swell(u, [[0, 0], [0.03, 0.5], [0.3, 0.42], [0.46, 0]], bus); for (const [m, g] of [[1, 0.8], [2, 0.16], [3, 0.08]]) { const o = s.ctx.createOscillator(); o.frequency.value = f * m; o.connect(s.gain(g, p)); o.start(u); o.stop(u + 0.5); } });
    } },
  ] },

  // Draught through a breached compartment: low buffeting and a wandering howl.
  wind: { rise: 0.35, fall: 0.8, layers: [
    { dur: 8, rate: 32000, channels: 2, seed: 151, db: -29, gain: (x) => Math.pow(x, 0.8), speed: (x) => 0.75 + 0.35 * x, cutoff: (x) => 500 + 6500 * x, make(s) {
      for (const p of [-0.7, 0.7]) {
        const a = s.gain(0.75, s.pan(p)); s.drift(1.2, 0.5, a.gain); s.drift(8, 0.25, a.gain);
        s.noise(0, 0, 'pink', s.lp(700, s.gain(1, a))); s.noise(0, 0, 'brown', s.lp(120, s.gain(1.3, a)));
        for (const [f, q, g] of [[430, 12, 1.5], [690, 16, 1.1], [1130, 18, 0.6]]) { const b = s.bp(f + p * 25, q, s.gain(g, a)); s.noise(0, 0, 'white', b); s.drift(0.6, f * 0.35, b.frequency); }
      }
    } },
    { dur: 7, rate: 32000, channels: 2, seed: 152, db: -37, gain: (x) => smooth(0.3, 1, x), speed: one, cutoff: open, make(s) {
      for (const p of [-0.9, 0.9]) { const a = s.gain(0.7, s.pan(p)); s.drift(3, 0.5, a.gain); s.noise(0, 0, 'pink', s.hp(1600, s.lp(6500, a))); }
    } },
  ] },

  // Particle lance: coils winding up while it charges (level up to about 0.75), then the burning column itself.
  beam_hum: { rise: 0.07, fall: 0.22, layers: [
    { dur: 6, rate: 32000, channels: 2, seed: 171, db: -29, gain: (x) => Math.pow(x, 0.8), speed: (x) => 0.62 + 0.62 * x, cutoff: (x) => 500 + 5200 * x * x, make(s) {
      const bus = s.drive(1.8);
      for (const p of [-0.5, 0.5]) for (const [f, g] of [[73.5, 0.42], [110.17, 0.32], [220.5, 0.24], [441, 0.12], [882.17, 0.07]]) { const a = s.gain(g * 0.6, s.pan(p, bus)); s.osc('sawtooth', f + p * 0.34, 0, 0, s.lp(f * 3.2, a)); s.lfo(7.5, g * 0.2, a.gain); }
      const n = s.gain(0.3, bus); s.noise(0, 0, 'pink', s.bp(1250, 5, n)); s.lfo(15, 0.12, n.gain);
    } },
    { dur: 7, rate: 32000, channels: 2, seed: 172, db: -31, gain: (x) => smooth(0.72, 1, x), speed: one, cutoff: open, make(s) {
      for (const p of [-0.75, 0.75]) { const a = s.gain(0.8, s.pan(p)); s.drift(37, 0.5, a.gain); s.noise(0, 0, 'white', s.bp(2700 + p * 300, 0.8, s.gain(0.8, a))); s.noise(0, 0, 'brown', s.lp(210, s.gain(1.4, a))); s.crackle(0, 0, () => 120, s.bp(4600, 0.8, s.gain(1.2, a)), { hard: 2.2 }); }
    } },
  ] },

  // Inside the jump tunnel: a hard deep beat, pressure all around, and waves that climb over each other, so that it rises without ever arriving.
  hyperspace: { rise: 0.12, fall: 0.07, layers: [
    { dur: 8, rate: 24000, channels: 2, seed: 181, db: -20, gain: one, speed: one, cutoff: (x) => 500 + 6000 * x, *make(s) {
      const bus = s.drive(2.4);
      for (let i = 0; i < 24; i++) s.each(i / 3, (u) => s.thump(u, { f0: i % 3 ? 84 : 108, f1: 37, drop: 0.045, a: 0.006, tau: 0.075, g: i % 3 ? 0.6 : 1, to: bus })); yield;
      for (const p of [-0.7, 0.7]) { const a = s.gain(0.8, s.pan(p, bus)); s.noise(0, 0, 'brown', s.lp(190, s.gain(1.5, a))); s.lfo(3, 0.28, a.gain); s.drift(1.5, 0.2, a.gain); for (const f of [36.75, 55.125, 73.5]) s.osc('sawtooth', f + p * 0.18, 0, 0, s.lp(240, s.gain(0.24, a))); }
    } },
    { dur: 8, rate: 32000, channels: 2, seed: 182, db: -24, gain: one, speed: one, cutoff: open, *make(s) {
      const bus = s.drive(1.6);
      for (let i = 0; i < 8; i++) {
        const p = i % 2 ? 0.6 : -0.6, k = 1 + 0.05 * ((i * 5) % 8 - 3.5) / 3.5;
        s.each(i, (u) => {
          const a = s.swell(u, [[0, 0], [1, 0.55], [1.7, 0.8], [2.3, 0]], s.pan(p, bus)), w = s.bp(300, 1.8, a); s.env(w.frequency, u, [[0, 170 * k], [2.3, 2300 * k]], true); s.noise(0, 0, 'pink', s.gain(2.2, w));
          for (const m of [1, 2.01]) { const o = s.osc('sawtooth', 60 * m, 0, 0, s.lp(900, s.gain(0.22 / m, a))); s.env(o.frequency, u, [[0, 58 * m * k], [2.3, 104 * m * k]], true); }
        }); yield;
      }
    } },
    { dur: 7, rate: 32000, channels: 2, seed: 183, db: -33, gain: (x) => x, speed: one, cutoff: open, make(s) {
      for (const p of [-0.9, 0.9]) { const a = s.gain(0.8, s.pan(p)); s.noise(0, 0, 'white', s.hp(2400, s.lp(8000, a))); s.lfo(3, 0.3, a.gain); s.drift(29, 0.4, a.gain); s.crackle(0, 0, () => 60, s.bp(5200, 1, s.gain(1, a)), { hard: 3, width: 0.0003 }); }
    } },
  ] },

  // Ventilation while walking: fan hum and moving air. Driven by setListener, not by name.
  hvac: { hidden: true, rise: 0.6, fall: 0.6, layers: [
    { dur: 8, rate: 24000, channels: 2, seed: 161, db: -41, gain: (x) => x, speed: one, cutoff: open, make(s) {
      for (const p of [-0.8, 0.8]) { const a = s.gain(0.8, s.pan(p)); s.drift(0.8, 0.2, a.gain); s.noise(0, 0, 'pink', s.lp(900, s.gain(1, a))); s.noise(0, 0, 'pink', s.bp(2400, 0.8, s.gain(0.12, a))); }
      for (const [f, g] of [[49, 0.16], [98.1, 0.2], [147, 0.08], [196.2, 0.09], [294.4, 0.04]]) { const a = s.gain(g); s.osc('sine', f, 0, 0, a); s.lfo(0.5, g * 0.2, a.gain); s.lfo(0.875, g * 0.15, a.gain); }
    } },
  ] },
};
