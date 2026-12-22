/**
 * One-shot recipes. Everything on the own ship is built the way structure-borne sound arrives: a hard contact, a low body that couples into
 * the hull, then inharmonic ringing that outlives the event. `db` is the target loudness (loudest 125 ms, K-weighted) at gain 1.
 *
 * bus: 'own' through hull and suit, 'far' is chosen at play time for events elsewhere, 'ui' is the cockpit computer.
 * rate: booms and roars are stored at 32 kHz, which saves a third of the memory and loses nothing the hull filter would let through.
 * lead: seconds before the actual blow; a sound of the own ship starts right there, elsewhere it is heard in full.
 * max: simultaneous voices, gap: shortest time between two starts, jitter: random pitch range, reach: distance scale for far events.
 */
export const IMPULSES = {
  // Hull: long low plate ringing plus a diffuse cloud, the resonant tail behind every own-ship hit.
  hull: { dur: 2.6, channels: 2, seed: 11, *make(s) {
    for (const side of [-0.8, 0.8]) {
      const p = s.pan(side);
      s.modes(0.001, { n: 30, lo: 62, hi: 1000, t0: 2.4, t1: 1.5, g: 0.5, tilt: 0.05, beat: 0.9, to: p }); yield;
      s.modes(0.004, { n: 30, lo: 800, hi: 5000, t0: 1.4, t1: 0.35, g: 0.42, tilt: 0.35, beat: 0.6, to: p });
      s.burst(0.003, { type: 'lowpass', f: 2600, f2: 300, sweep: 0.3, a: 0.004, tau: 0.22, g: 0.12, to: p }); yield;
    }
  } },
  // Room: a steel corridor. Flutter between parallel walls, then a short dense tail.
  room: { dur: 1.3, channels: 2, seed: 12, make(s) {
    for (const side of [-1, 1]) {
      const p = s.pan(side);
      for (let i = 0; i < 9; i++) s.burst(0.004 + i * 0.0071 + s.R() * 0.004, { type: 'bandpass', f: 1500 - i * 90, q: 0.6, a: 0.0003, tau: 0.0012, g: 0.9 * Math.pow(0.78, i), to: p });
      s.burst(0.012, { type: 'lowpass', f: 6500, f2: 900, sweep: 0.22, a: 0.01, tau: 0.16, g: 0.3, hp: 160, to: p });
      s.modes(0.006, { n: 10, lo: 210, hi: 1700, t0: 0.6, t1: 0.3, g: 0.05, tilt: 0.3, to: p });
    }
  } },
  // Space: the long dark hall behind music and sensor sounds.
  space: { dur: 5.5, channels: 2, seed: 13, make(s) {
    for (const side of [-1, 1]) {
      const p = s.pan(side);
      s.burst(0.02, { type: 'lowpass', f: 4200, f2: 500, sweep: 1.1, a: 0.09, tau: 0.85, g: 0.4, hp: 110, to: p });
      s.burst(0.05, { type: 'lowpass', f: 900, f2: 300, sweep: 1.5, a: 0.3, tau: 1.0, g: 0.4, hp: 90, to: p });
    }
  } },
};

const clank = (s, t, g, { lo = 260, hi = 3400, t0 = 0.5, t1 = 0.09, n = 16, to = s.out } = {}) => {
  s.modes(t, { n, lo, hi, t0, t1, g, tilt: 0.25, beat: 0.6, bend: 0.01, to });
  s.burst(t, { type: 'bandpass', f: hi * 0.7, q: 0.7, tau: 0.006, g: g * 0.9, to });
  s.thump(t, { f0: lo * 0.9, f1: lo * 0.55, drop: 0.012, tau: 0.03, g: g * 0.6, to });
};

export const SHOTS = {
  ui_click: { bus: 'ui', n: 2, dur: 0.12, db: -35, prio: 9, max: 3, gap: 0.02, jitter: 0.02, make(s, v) {
    s.burst(0.0005, { type: 'bandpass', f: 2600 + v * 300, q: 1.4, tau: 0.0035, g: 0.7 });
    s.thump(0.0005, { f0: 1250 + v * 120, f1: 820, drop: 0.006, tau: 0.011, g: 0.55 });
    s.thump(0.012, { f0: 640, f1: 560, drop: 0.01, tau: 0.012, g: 0.22 });
  } },
  ui_hover: { bus: 'ui', n: 2, dur: 0.08, db: -43, prio: 4, max: 2, gap: 0.04, jitter: 0.03, make(s, v) {
    s.thump(0.0005, { f0: 1500 + v * 90, f1: 1380, drop: 0.01, a: 0.003, tau: 0.009, g: 0.6 });
    s.burst(0.0005, { type: 'bandpass', f: 4200, q: 1.2, a: 0.002, tau: 0.004, g: 0.12 });
  } },

  // Point defence: six rounds at about 72 per second. Repeated calls overlap into a continuous dry burr.
  pdc: { bus: 'own', n: 4, dur: 0.34, db: -25, prio: 2, max: 5, gap: 0.044, jitter: 0.07, reach: 0.55, make(s, v) {
    const bus = s.drive(2.4), rate = 70 + v * 2.5;
    for (let i = 0; i < 6; i++) {
      const t = 0.001 + i / rate + s.R.range(-0.0006, 0.0006), g = (1 - i * 0.07) * s.R.range(0.85, 1);
      s.burst(Math.max(0.0005, t), { type: 'bandpass', f: 1500 + s.R() * 500, f2: 700, sweep: 0.004, q: 0.8, a: 0.0004, tau: 0.0032, g: 1.1 * g, to: bus });
      s.thump(Math.max(0.0005, t), { f0: 330, f1: 150, drop: 0.004, a: 0.0006, tau: 0.007, g: 0.8 * g, to: bus });
    }
    s.modes(0.004, { n: 9, lo: 190, hi: 2100, t0: 0.16, t1: 0.05, g: 0.28, tilt: 0.4 });
    s.burst(0.075, { type: 'bandpass', f: 520, q: 0.8, a: 0.004, tau: 0.028, g: 0.16 });
  } },

  // Medium autocannon: tight punch, breech clank, short ring.
  cannon: { bus: 'own', rate: 32000, n: 4, dur: 1.5, db: -18, prio: 5, max: 5, gap: 0.03, jitter: 0.05, reach: 0.9, duck: 0.12, *make(s, v) {
    const R = s.R, bus = s.drive(2.6), hull = s.conv('hull', 1.2); yield;
    s.burst(0.0008, { type: 'highpass', f: 1300, tau: 0.0035, g: 0.7, to: bus });
    s.thump(0.0008, { f0: 240 + v * 9, f1: 74, drop: 0.02, tau: 0.06, g: 1.05, to: bus }); s.burst(0.001, { color: 'pink', type: 'bandpass', f: 950, f2: 420, sweep: 0.04, q: 0.6, tau: 0.045, g: 2, to: s.drive(3, s.out, 0.62) });
    s.burst(0.001, { color: 'pink', type: 'lowpass', f: 3600, f2: 260, sweep: 0.03, a: 0.0012, tau: 0.045, g: 1.5, to: bus });
    s.thump(0.004, { f0: 92, f1: 54, drop: 0.05, a: 0.006, tau: 0.1, g: 0.3 });
    clank(s, 0.052 + R() * 0.01, 0.62, { lo: 330, hi: 3000, t0: 0.34, t1: 0.07, n: 12 });
    clank(s, 0.15 + R() * 0.02, 0.27, { lo: 480, hi: 3600, t0: 0.2, t1: 0.05, n: 9 });
    s.burst(0.001, { color: 'pink', type: 'lowpass', f: 2600, f2: 400, sweep: 0.03, tau: 0.03, g: 1, to: s.hp(180, hull) });
  } },

  // Main battery: chest hit, blast, recoil carriage slamming home, long hull ring.
  heavy: { bus: 'own', rate: 32000, n: 3, dur: 4, channels: 2, db: -12, prio: 8, max: 4, gap: 0.04, jitter: 0.04, reach: 1.3, duck: 0.4, *make(s, v) {
    const R = s.R, bus = s.drive(3.4), hull = s.conv('hull', 2.6); yield;
    s.burst(0.0008, { type: 'highpass', f: 900, tau: 0.005, g: 0.9, to: bus });
    s.thump(0.0008, { f0: 185 - v * 10, f1: 41, drop: 0.036, tau: 0.17, g: 1.5, to: bus });
    s.burst(0.0012, { color: 'pink', type: 'lowpass', f: 3000, f2: 130, sweep: 0.055, a: 0.0015, tau: 0.13, g: 1.9, to: bus });
    s.burst(0.0015, { color: 'pink', type: 'bandpass', f: 620, f2: 260, sweep: 0.09, q: 0.6, a: 0.002, tau: 0.12, g: 2.8, to: s.drive(3, s.out, 1.1) });
    s.thump(0.01, { f0: 70, f1: 38, drop: 0.12, a: 0.012, tau: 0.3, g: 0.55, to: s.drive(1.6, s.out, 0.7) });
    s.burst(0.02, { color: 'brown', type: 'lowpass', f: 420, f2: 90, sweep: 0.3, a: 0.02, tau: 0.38, g: 0.9 });
    const l = s.pan(-0.35), r = s.pan(0.3); yield;
    clank(s, 0.085 + R() * 0.012, 0.95, { lo: 190, hi: 2400, t0: 0.9, t1: 0.12, n: 18, to: l });
    clank(s, 0.36 + R() * 0.04, 0.6, { lo: 260, hi: 2900, t0: 0.6, t1: 0.08, n: 14, to: r });
    clank(s, 0.56 + R() * 0.05, 0.27, { lo: 420, hi: 3600, t0: 0.4, t1: 0.07, n: 10, to: l });
    s.burst(0.4, { type: 'bandpass', f: 900, f2: 420, sweep: 0.2, q: 0.9, a: 0.05, tau: 0.13, g: 0.12, to: r });
    s.burst(0.001, { color: 'pink', type: 'lowpass', f: 2200, f2: 300, sweep: 0.05, tau: 0.05, g: 1.4, to: s.hp(130, hull) }); clank(s, 0.088, 0.5, { lo: 220, hi: 1800, t0: 0.2, n: 8, to: hull });
    s.thump(0.001, { f0: 120, f1: 60, drop: 0.03, tau: 0.06, g: 0.4, to: hull });
  } },

  // Rail gun: 40 ms capacitor chirp, supersonic crack, arcing tail, bank whining back up.
  rail: { bus: 'own', n: 3, dur: 3.1, channels: 2, db: -15, prio: 7, max: 4, gap: 0.05, jitter: 0.04, reach: 1.4, duck: 0.3, *make(s, v) {
    const R = s.R, t = 0.042, bus = s.drive(3), hull = s.conv('hull', 1.1); yield;
    const pre = s.osc('sawtooth', 500, 0, 0.06, s.bp(2600, 1.2, s.swell(0, [[0, 0], [0.036, 0.3], [0.044, 0]])));
    s.env(pre.frequency, 0, [[0, 420], [0.043, 3900 + v * 200]], true);
    s.burst(t, { type: 'highpass', f: 1800, tau: 0.007, g: 1.5, to: bus });
    s.burst(t, { type: 'bandpass', f: 5200, f2: 700, sweep: 0.018, q: 0.6, tau: 0.028, g: 1.6, to: bus });
    s.thump(t, { f0: 420, f1: 58, drop: 0.016, tau: 0.1, g: 1.35, to: bus });
    s.thump(t + 0.004, { f0: 74, f1: 40, drop: 0.08, a: 0.006, tau: 0.2, g: 0.6 });
    // Arcing: mains-rate buzz gated by noise, dying in irregular steps.
    const arc = s.perc(t + 0.01, 0.01, 0.24, 0.55, s.pan(0.25)), ring = s.bank([[1150, 0.012, 0.5], [2350, 0.01, 0.6], [4100, 0.008, 0.5]], arc);
    s.crackle(t + 0.01, 1.6, (x) => 900 * Math.pow(1 - x, 2.2) + 8, ring, { hard: 2 });
    const buzz = s.swell(t, [[0, 0.5], [0.09, 0.32], [0.12, 0.05], [0.18, 0.3], [0.27, 0.02], [0.33, 0.2], [0.4, 0]], s.bp(1800, 0.8, arc));
    const saw = s.osc('sawtooth', 118 + v * 5, t, 1.4, buzz); saw.frequency.setTargetAtTime(82, t, 0.4);
    yield;
    // Discharge whine falling, then the bank charging again far below it.
    const fall = s.perc(t + 0.004, 0.006, 0.17, 0.13, s.pan(-0.3)), w1 = s.osc('triangle', 3400, t, 1.8, fall); w1.frequency.setValueAtTime(3300 + v * 160, t); w1.frequency.setTargetAtTime(480, t, 0.22);
    const up = s.swell(t + 0.5, [[0, 0], [0.5, 0.02], [1.5, 0.026], [1.95, 0]], s.lp(2400, s.pan(-0.15)));
    for (const m of [1, 1.503]) { const o = s.osc('triangle', 300 * m, t + 0.5, 2, up); s.env(o.frequency, t + 0.5, [[0, 210 * m], [1.95, 1180 * m]], true); }
    clank(s, t + 0.11 + R() * 0.01, 0.4, { lo: 300, hi: 3200, t0: 0.5, t1: 0.08, n: 12 });
    s.burst(t, { color: 'pink', type: 'lowpass', f: 4200, f2: 500, sweep: 0.04, tau: 0.03, g: 1.2, to: s.hp(200, hull) });
  } },

  // Cold launch: gas ejection, then the motor lights and pulls away.
  missile: { bus: 'own', rate: 32000, n: 3, dur: 2.4, db: -20, prio: 4, max: 4, gap: 0.05, jitter: 0.06, reach: 0.8, make(s, v) {
    const bus = s.drive(1.8);
    s.thump(0.001, { f0: 150, f1: 62, drop: 0.03, a: 0.003, tau: 0.07, g: 0.9, to: bus });
    s.burst(0.001, { type: 'bandpass', f: 850, f2: 350, sweep: 0.06, q: 0.7, a: 0.004, tau: 0.05, g: 0.7, to: bus });
    clank(s, 0.03, 0.22, { lo: 380, hi: 2600, t0: 0.22, t1: 0.06, n: 9 });
    const t = 0.13, body = s.lp(5200, s.swell(t, [[0, 0], [0.035, 1], [0.16, 0.75], [0.7, 0.34], [1.5, 0.07], [2.2, 0]], bus));
    body.frequency.setValueAtTime(900, t); body.frequency.linearRampToValueAtTime(5200, t + 0.07); body.frequency.setTargetAtTime(420, t + 0.12, 0.5);
    s.noise(t, 2.3, 'pink', s.gain(1.5, body));
    const flutter = s.gain(0.55, body); s.noise(t, 2.3, 'white', s.bp(1900 + v * 200, 0.8, flutter)); s.drift(34, 0.5, flutter.gain);
    const low = s.osc('sawtooth', 74, t, 2.3, s.lp(210, s.gain(0.5, body))); low.frequency.setValueAtTime(92, t); low.frequency.setTargetAtTime(58, t, 0.5); s.drift(20, 9, low.frequency);
  } },

  // Heavy tube launch: hydraulic clunk, slug of pressure, slow deep motor.
  torpedo: { bus: 'own', rate: 32000, n: 2, dur: 3.8, channels: 2, db: -17, prio: 6, max: 3, gap: 0.08, jitter: 0.04, reach: 1, duck: 0.15, *make(s, v) {
    const bus = s.drive(2.2), hull = s.conv('hull', 0.4); yield;
    clank(s, 0.002, 0.45, { lo: 170, hi: 2200, t0: 0.5, t1: 0.08, n: 15, to: s.pan(-0.2) });
    s.thump(0.1, { f0: 118, f1: 38, drop: 0.05, a: 0.006, tau: 0.2, g: 1.3, to: bus });
    s.burst(0.1, { color: 'pink', type: 'lowpass', f: 1600, f2: 240, sweep: 0.12, a: 0.012, tau: 0.13, g: 1.1, to: bus });
    s.thump(0.1, { f0: 120, f1: 50, drop: 0.04, tau: 0.08, g: 0.7, to: hull });
    s.burst(0.17, { type: 'highpass', f: 2200, a: 0.03, tau: 0.16, g: 0.1, to: s.pan(0.3) });
    const t = 0.42, body = s.lp(2600, s.swell(t, [[0, 0], [0.09, 1], [0.5, 0.75], [1.5, 0.3], [3.2, 0]], bus));
    body.frequency.setValueAtTime(320, t); body.frequency.linearRampToValueAtTime(2600, t + 0.22); body.frequency.setTargetAtTime(240, t + 0.3, 0.7);
    s.noise(t, 3.3, 'pink', s.gain(1.3, body));
    const rough = s.gain(0.6, body); s.noise(t, 3.3, 'brown', rough); s.drift(16, 0.5, rough.gain);
    for (const m of [1, 1.498]) { const o = s.osc('sawtooth', 47 * m, t, 3.3, s.lp(260, s.gain(0.42, body))); s.drift(9, 4, o.frequency); }
  } },

  // Fighter catapult: clamps, magnetic sled spinning up along the rail, end stop.
  launch: { bus: 'own', rate: 32000, n: 2, dur: 3, channels: 2, db: -19, prio: 5, max: 3, gap: 0.1, jitter: 0.04, reach: 0.7, *make(s, v) {
    const R = s.R, l = s.pan(-0.45), r = s.pan(0.45), hull = s.conv('hull', 0.35), t = 0.16, end = t + 0.82; yield;
    clank(s, 0.002, 0.4, { lo: 300, hi: 3000, t0: 0.3, t1: 0.07, n: 12, to: l }); clank(s, 0.075, 0.28, { lo: 360, hi: 3300, t0: 0.25, t1: 0.06, n: 10, to: l });
    const sled = s.lp(1500, s.swell(t, [[0, 0], [0.1, 0.35], [0.76, 0.8], [0.83, 0]])); s.env(sled.frequency, t, [[0, 500], [0.8, 3200]], true);
    for (const m of [1, 2.01, 3.02]) { const o = s.osc('sawtooth', 50 * m, t, 0.9, s.gain(0.4 / m, sled)); s.env(o.frequency, t, [[0, 46 * m], [0.82, (225 + v * 14) * m]], true); }
    s.track(t, 0.84, (d, rate) => { // Rail joints passing under the sled, faster and faster.
      const secs = d.length / rate;
      for (let t1 = 0; t1 < secs; t1 += 1 / (14 + 64 * t1 / secs)) {
        const i = Math.round(t1 * rate), amp = 0.5 + t1 / secs;
        for (let k = 0; k < 40 && i + k < d.length; k++) d[i + k] += (1 - k / 40) * (R() - 0.5) * amp;
      }
    }, s.bank([[310, 0.05, 1.2], [740, 0.04, 0.9], [1650, 0.03, 0.7]], s.gain(1.3, sled)));
    s.noise(t, 0.84, 'pink', s.gain(0.7, sled));
    s.thump(end, { f0: 130, f1: 44, drop: 0.03, tau: 0.13, g: 1.1, to: s.drive(2, r) }); clank(s, end, 0.45, { lo: 210, hi: 2600, t0: 0.55, t1: 0.08, n: 15, to: r });
    s.thump(end, { f0: 130, f1: 60, tau: 0.05, g: 0.7, to: hull });
    const jet = s.lp(1800, s.swell(end, [[0, 0], [0.04, 0.55], [0.4, 0.25], [1.6, 0]], r)); jet.frequency.setValueAtTime(2600, end); jet.frequency.setTargetAtTime(260, end, 0.35); s.noise(end, 1.7, 'pink', jet);
  } },

  // Rounds and fragments on the plating: tick, thud, ping.
  impact_small: { bus: 'own', n: 4, dur: 1, db: -22, prio: 3, max: 6, gap: 0.028, jitter: 0.12, reach: 0.5, *make(s, v) {
    const hull = s.conv('hull', 0.2), lo = [430, 610, 340, 760][v]; yield;
    s.burst(0.0006, { type: 'highpass', f: 2600, tau: 0.0022, g: 0.8 });
    s.modes(0.0006, { n: 15, lo, hi: 5400, t0: [0.4, 0.55, 0.3, 0.48][v], t1: 0.09, g: 1.5, tilt: 0.2, beat: 0.5, bend: 0.02 });
    s.thump(0.0006, { f0: 330, f1: 135, drop: 0.012, tau: 0.026, g: 0.6, to: s.drive(1.8) });
    s.crackle(0.02, 0.24, (x) => 170 * (1 - x), s.debris(8, 1300, 6500, 0.05, 0.7));
    s.burst(0.0006, { type: 'lowpass', f: 3200, tau: 0.01, g: 0.9, to: s.hp(220, hull) });
  } },

  // Shield: a soft electric slap that slides down, no metal in it.
  shield: { bus: 'own', n: 3, dur: 0.7, db: -25, prio: 4, max: 4, gap: 0.05, jitter: 0.1, reach: 0.7, make(s, v) {
    const f = [520, 610, 460][v], p = s.swell(0.001, [[0, 0], [0.006, 0.5], [0.09, 0.22], [0.5, 0]], s.lp(3600));
    for (const [m, g] of [[1, 0.5], [1.51, 0.28], [2.67, 0.12]]) { const o = s.osc('sine', f * m, 0.001, 0.55, s.gain(g, p)); s.env(o.frequency, 0.001, [[0, f * m * 1.7], [0.06, f * m], [0.5, f * m * 0.72]], true); }
    s.burst(0.001, { type: 'bandpass', f: 3400, f2: 700, sweep: 0.12, q: 0.8, a: 0.001, tau: 0.07, g: 0.7 });
    s.thump(0.001, { f0: 150, f1: 62, drop: 0.03, tau: 0.07, g: 0.6 });
  } },
  shield_down: { bus: 'own', rate: 32000, n: 1, dur: 2, channels: 2, db: -18, prio: 8, max: 2, gap: 0.3, jitter: 0.03, reach: 0.9, make(s) {
    const p = s.swell(0.001, [[0, 0], [0.01, 0.6], [0.3, 0.35], [1.5, 0]], s.lp(2600));
    for (const [f, g] of [[392, 0.4], [415, 0.34], [784, 0.12]]) { const o = s.osc('sawtooth', f, 0.001, 1.6, s.gain(g * 0.5, p)); s.env(o.frequency, 0.001, [[0, f * 1.5], [0.12, f], [1.5, f * 0.16]], true); }
    for (let i = 0; i < 14; i++) { const t = 0.02 + s.R() * s.R() * 0.7; s.burst(t, { type: 'bandpass', f: 1800 + s.R() * 4200, q: 1.4, a: 0.0006, tau: 0.008 + s.R() * 0.02, g: 0.8, to: s.pan(s.R() * 1.6 - 0.8) }); }
    s.thump(0.001, { f0: 120, f1: 36, drop: 0.08, tau: 0.24, g: 1 });
  } },

  // Shell hit: slam, plate crumpling, the whole frame ringing, bits settling.
  impact_big: { bus: 'own', rate: 32000, n: 4, dur: 3.4, channels: 2, db: -14, prio: 7, max: 4, gap: 0.04, jitter: 0.07, reach: 0.9, duck: 0.35, *make(s, v) {
    const R = s.R, bus = s.drive(3), hull = s.conv('hull', 2.2), l = s.pan(-0.4), r = s.pan(0.4); yield;
    s.burst(0.0008, { type: 'highpass', f: 1500, tau: 0.004, g: 0.9, to: bus });
    s.thump(0.0008, { f0: 175, f1: 46, drop: 0.028, tau: 0.11, g: 1.25, to: bus });
    s.burst(0.001, { color: 'pink', type: 'lowpass', f: 3800, f2: 220, sweep: 0.05, tau: 0.07, g: 1.4, to: bus });
    yield;
    s.modes(0.001, { n: 24, lo: 95 + v * 13, hi: 2600, t0: 1.7, t1: 0.2, g: 1.5, tilt: 0.25, beat: 0.8, bend: 0.03, to: l });
    s.modes(0.012, { n: 18, lo: 140 + v * 9, hi: 3100, t0: 1.2, t1: 0.16, g: 1.1, tilt: 0.25, beat: 0.8, bend: 0.02, to: r });
    yield;
    const crumple = s.debris(12, 230 + v * 25, 3200, 0.1, 1.5, s.drive(3, s.out, 0.85));
    s.crackle(0.015, 0.42, (x) => 640 * Math.pow(1 - x, 1.6) + 10, crumple, { hard: 1.4, width: 0.0012 });
    for (let i = 0; i < 6; i++) { const t = 0.32 + i * 0.13 + R() * 0.12; clank(s, t, 0.2 * Math.pow(0.8, i), { lo: 500 + R() * 500, hi: 4200, t0: 0.2, t1: 0.05, n: 7, to: R.chance(0.5) ? l : r }); }
    s.burst(0.001, { color: 'pink', type: 'lowpass', f: 2800, f2: 400, sweep: 0.05, tau: 0.04, g: 1.4, to: s.hp(140, hull) });
  } },

  explosion: { bus: 'own', rate: 32000, n: 4, dur: 3.2, channels: 2, db: -15, prio: 6, max: 5, gap: 0.04, jitter: 0.09, reach: 1.7, duck: 0.15, make(s, v) {
    const R = s.R, bus = s.drive(2.8);
    s.burst(0.001, { type: 'highpass', f: 700, tau: 0.008, g: 0.8, to: bus });
    s.thump(0.001, { f0: 130 - v * 6, f1: 34, drop: 0.055, tau: 0.22, g: 1.3, to: bus });
    s.burst(0.002, { color: 'pink', type: 'lowpass', f: 4200, f2: 150, sweep: 0.13, a: 0.003, tau: 0.24, g: 1.7, to: bus });
    s.burst(0.002, { color: 'pink', type: 'bandpass', f: 1300, f2: 300, sweep: 0.12, q: 0.5, a: 0.002, tau: 0.17, g: 2, to: s.drive(3, s.out, 0.5) });
    if (v % 2) { const t = 0.07 + R() * 0.05; s.burst(t, { color: 'pink', type: 'lowpass', f: 2200, f2: 160, sweep: 0.12, a: 0.004, tau: 0.16, g: 1, to: bus }); s.thump(t, { f0: 95, f1: 36, tau: 0.14, g: 0.7, to: bus }); }
    for (const p of [-0.7, 0.7]) {
      const roll = s.lp(700, s.swell(0.05, [[0, 0], [0.12, 0.8], [0.7, 0.42], [1.7, 0.12], [2.9, 0]], s.pan(p))); roll.frequency.setTargetAtTime(110, 0.1, 0.7);
      const body = s.gain(0.75, roll); s.noise(0.05, 3, 'brown', body); s.drift(7, 0.7, body.gain);
      s.crackle(0.12, 1.7, (x) => 130 * Math.pow(1 - x, 1.5) + 4, s.debris(9, 320, 4200, 0.06, 0.9, s.pan(p * 0.9, s.gain(1))), { hard: 3 });
    }
  } },

  // Ship-sized: a first flash, the main charge a beat later, secondaries, long rolling rumble with tearing steel in it.
  explosion_big: { bus: 'own', rate: 32000, n: 3, dur: 6.4, channels: 2, db: -11, prio: 10, max: 3, gap: 0.08, jitter: 0.06, reach: 2.4, duck: 0.55, *make(s, v) {
    const R = s.R, bus = s.drive(3.6), t = 0.1 + v * 0.03;
    s.burst(0.001, { color: 'pink', type: 'lowpass', f: 5200, f2: 500, sweep: 0.03, tau: 0.05, g: 1, to: bus }); s.thump(0.001, { f0: 170, f1: 60, drop: 0.02, tau: 0.06, g: 0.8, to: bus });
    s.burst(t, { type: 'highpass', f: 500, tau: 0.012, g: 0.9, to: bus });
    s.thump(t, { f0: 120, f1: 29, drop: 0.09, tau: 0.42, g: 1.6, to: bus });
    s.thump(t + 0.02, { f0: 72, f1: 46, drop: 0.3, a: 0.02, tau: 0.55, g: 0.7, to: bus });
    s.burst(t, { color: 'pink', type: 'lowpass', f: 3600, f2: 120, sweep: 0.26, a: 0.004, tau: 0.45, g: 2, to: bus });
    s.burst(t, { color: 'pink', type: 'bandpass', f: 1200, f2: 240, sweep: 0.2, q: 0.5, a: 0.003, tau: 0.34, g: 2.2, to: s.drive(3, s.out, 0.6) });
    yield;
    for (let i = 0; i < 4; i++) { const u = t + 0.45 + i * 0.36 + R() * 0.25, g = 0.75 * Math.pow(0.72, i); s.burst(u, { color: 'pink', type: 'lowpass', f: 1700, f2: 140, sweep: 0.12, a: 0.005, tau: 0.17, g, to: bus }); s.thump(u, { f0: 90, f1: 34, drop: 0.05, tau: 0.15, g: g * 0.8, to: bus }); }
    for (const p of [-0.75, 0.75]) {
      const roll = s.lp(900, s.swell(t, [[0, 0], [0.2, 1], [1.2, 0.6], [3, 0.24], [6, 0]], s.pan(p))); roll.frequency.setTargetAtTime(95, t, 1.3);
      const body = s.gain(0.9, roll); s.noise(t, 6.2, 'brown', body); s.drift(5, 0.9, body.gain);
      s.crackle(t + 0.2, 4, (x) => 110 * Math.pow(1 - x, 1.4) + 3, s.debris(11, 190, 3600, 0.09, 1, s.pan(p * 0.8, s.gain(1.2))), { hard: 3, width: 0.001 });
      yield;
    }
    const tear = s.bank([[142, 0.5, 0.8], [231, 0.45, 0.8], [377, 0.4, 0.6], [590, 0.3, 0.4]], s.swell(t + 0.5, [[0, 0], [0.5, 0.3], [1.6, 0.22], [3.6, 0]], s.conv('hull', 0.6)));
    const saw = s.osc('sawtooth', 44, t + 0.5, 4, tear); s.curve(saw.frequency, t + 0.5, 3.8, [58, 41, 52, 33, 27]); s.drift(12, 10, saw.frequency);
  } },

  // Something inside the own hull going off, heard through bulkheads.
  internal: { bus: 'own', rate: 32000, n: 3, dur: 3, channels: 2, db: -15, prio: 7, max: 3, gap: 0.05, jitter: 0.07, reach: 0.8, duck: 0.25, *make(s, v) {
    const R = s.R, bus = s.drive(2.6, s.lp(1250, s.out, 1)), hull = s.conv('hull', 1.6); yield;
    s.thump(0.002, { f0: 120, f1: 47, drop: 0.05, a: 0.004, tau: 0.13, g: 0.9, to: bus });
    s.burst(0.002, { color: 'pink', type: 'lowpass', f: 1700, f2: 240, sweep: 0.1, a: 0.005, tau: 0.14, g: 2.6, to: bus });
    for (let i = 1; i < 4; i++) s.burst(0.002 + i * (0.062 + v * 0.009), { color: 'pink', type: 'lowpass', f: 700, f2: 180, sweep: 0.05, a: 0.004, tau: 0.05, g: 0.75 * Math.pow(0.6, i), to: bus });
    s.burst(0.002, { color: 'pink', type: 'lowpass', f: 1100, tau: 0.03, g: 1.3, to: s.hp(110, hull) });
    yield;
    for (const p of [-0.6, 0.6]) s.crackle(0.05, 1.4, (x) => 240 * Math.pow(1 - x, 2) + 3, s.debris(9, 300, 2800, 0.12, 0.9, s.pan(p, s.gain(1.1))), { hard: 2.2, width: 0.001 });
    clank(s, 0.31 + R() * 0.1, 0.12, { lo: 350, hi: 2700, t0: 0.4, n: 10, to: s.pan(0.5) }); clank(s, 0.62 + R() * 0.2, 0.08, { lo: 420, hi: 3100, t0: 0.3, n: 9, to: s.pan(-0.5) });
  } },

  // Frame giving way: snaps, a stick-slip tear that slows down, the groan of everything still attached.
  hull_break: { bus: 'own', rate: 32000, n: 3, dur: 5.4, channels: 2, db: -13, prio: 9, max: 2, gap: 0.25, jitter: 0.05, reach: 1.3, duck: 0.45, *make(s, v) {
    const R = s.R, bus = s.drive(3), hull = s.conv('hull', 0.75), l = s.pan(-0.5), r = s.pan(0.5); yield;
    const snap = (t, g, to) => {
      s.burst(t, { type: 'highpass', f: 1100, tau: 0.004, g: g * 1.1, to: bus }); s.thump(t, { f0: 190, f1: 46, drop: 0.022, tau: 0.1, g: g * 1.2, to: bus });
      s.modes(t, { n: 16, lo: 130 + R() * 60, hi: 3000, t0: 1.1, t1: 0.12, g: g * 0.8, tilt: 0.4, beat: 0.8, bend: 0.05, to }); s.burst(t, { type: 'lowpass', f: 1300, tau: 0.02, g: g * 0.9, to: hull });
    };
    yield;
    snap(0.001, 1, l); snap(0.19 + R() * 0.08, 0.6, r); snap(0.62 + R() * 0.2, 0.75, r); snap(1.35 + R() * 0.3, 0.55, l); snap(2.3 + R() * 0.4, 0.4, r); yield;
    for (const [p, k] of [[-0.45, 1], [0.45, 1.13]]) {
      const tear = s.bank([[165 * k, 0.16, 0.8], [340 * k, 0.13, 0.9], [610 * k, 0.1, 0.9], [1120 * k, 0.07, 0.8], [2050 * k, 0.045, 0.55]], s.drive(2.6, s.pan(p, s.swell(0.05, [[0, 0], [0.1, 0.8], [0.9, 0.55], [1.9, 0.5], [3.2, 0]])), 1));
      sag(s, s.last, 0.05, 3.1);
      s.crackle(0.05, 3.2, (x) => 420 * Math.pow(1 - x, 1.7) + 9, tear, { hard: 1.3, width: 0.0016 }); yield;
    }
    moan(s, 0.35, 4.3, [62, 78, 55, 47, 34], [1, 1.22, 0.92, 0.8, 0.66], 0.55, s.pan(0.1, hull), 0.9); yield;
    moan(s, 0.35, 4.3, [62, 78, 55, 47, 34], [1, 1.22, 0.92, 0.8, 0.66], 0.42, s.pan(-0.2), 0.9);
  } },

  // Steel under load: slow, whale-like, never the same contour twice.
  groan: { bus: 'own', rate: 32000, n: 4, dur: 6, channels: 2, db: -23, prio: 3, max: 2, gap: 0.8, jitter: 0.1, reach: 0.6, *make(s, v) {
    const shape = [[1, 1.16, 1.05, 0.82, 0.74], [0.8, 0.86, 1.18, 1.1, 0.95], [1.1, 0.9, 1.02, 0.78, 0.86], [0.92, 1.0, 0.84, 1.12, 0.7]][v], base = [46, 58, 39, 66][v];
    const len = [4.2, 3.6, 4.8, 3.9][v], hull = s.conv('hull', 0.55); yield;
    for (const [p, k, g] of [[-0.35, 1, 0.7], [0.4, 1.347, 0.42]]) { const to = s.pan(p); moan(s, 0.02, len, shape.map((x) => x * base * k), shape, g, to, k); moan(s, 0.02, len, shape.map((x) => x * base * k), shape, g * 0.6, hull, k); yield; }
    s.crackle(0.3, len - 0.6, (x) => 5 + 16 * Math.sin(x * Math.PI), s.bank([[510, 0.12, 0.5], [1240, 0.08, 0.4], [2300, 0.04, 0.2]], s.gain(0.3)), { hard: 2.5, width: 0.001 });
  } },

  // Pressure door: bolts, pneumatic hiss, servo, seal.
  door: { bus: 'own', rate: 32000, n: 2, dur: 1.5, db: -27, prio: 4, max: 3, gap: 0.05, jitter: 0.04, reach: 0.12, make(s, v) {
    clank(s, 0.002, 0.3, { lo: 280, hi: 2600, t0: 0.16, t1: 0.05, n: 9 });
    s.burst(0.02, { type: 'bandpass', f: 4200, f2: 2100, sweep: 0.2, q: 0.6, a: 0.012, tau: 0.13, g: 0.6 });
    const servo = s.lp(1300, s.swell(0.09, [[0, 0], [0.07, 0.36], [0.44, 0.3], [0.52, 0]]));
    for (const m of [1, 2.02, 3.01]) { const o = s.osc('sawtooth', 95 * m, 0.09, 0.56, s.gain(0.5 / m, servo)); s.env(o.frequency, 0.09, [[0, 70 * m], [0.1, (150 + v * 12) * m], [0.4, 142 * m], [0.52, 84 * m]]); }
    s.noise(0.09, 0.55, 'pink', s.bp(620, 0.8, s.swell(0.09, [[0, 0], [0.06, 0.32], [0.42, 0.26], [0.52, 0]])));
    s.thump(0.61, { f0: 150, f1: 62, drop: 0.02, tau: 0.045, g: 0.7, to: s.drive(1.6) }); clank(s, 0.61, 0.5, { lo: 230, hi: 2200, t0: 0.26, t1: 0.06, n: 11 });
    s.burst(0.64, { type: 'highpass', f: 2600, a: 0.01, tau: 0.07, g: 0.07 });
  } },

  // A compartment emptying: a bang, a roar, and then ever less air left to carry it.
  decompress: { bus: 'own', rate: 32000, n: 3, dur: 6.2, channels: 2, db: -16, prio: 8, max: 2, gap: 0.15, jitter: 0.07, reach: 0.5, duck: 0.3, make(s, v) {
    const len = 5.6, bus = s.drive(1.9);
    s.thump(0.001, { f0: 140, f1: 44, drop: 0.03, tau: 0.12, g: 1.2, to: bus }); s.burst(0.001, { color: 'pink', type: 'lowpass', f: 5200, f2: 700, sweep: 0.05, tau: 0.06, g: 1.2, to: bus });
    for (const p of [-0.6, 0.6]) {
      const out = s.pan(p, bus), air = s.gain(0, out), lowcut = s.hp(60, air), top = s.lp(5200, lowcut, 0);
      air.gain.setValueAtTime(0, 0.004); air.gain.linearRampToValueAtTime(0.9, 0.05); air.gain.setTargetAtTime(0.001, 0.25, 1.05); air.gain.setValueAtTime(0.9 * Math.exp(-(len - 0.65) / 1.05), len - 0.4); air.gain.linearRampToValueAtTime(0, len);
      top.frequency.setTargetAtTime(900, 0.3, 1.5); lowcut.frequency.setTargetAtTime(560, 0.5, 1.6);
      const roar = s.gain(1, top); s.noise(0.004, len, 'pink', roar); s.drift(19, 0.55, roar.gain); s.drift(3.5, 0.4, roar.gain);
      // The hole itself whistles, sliding down as the pressure behind it goes.
      const wh = s.bp(1300 + v * 210 + p * 60, 14, s.gain(1.5, air)); wh.frequency.setTargetAtTime(560 + v * 80, 0.1, 1.9); s.drift(6, 70, wh.frequency); s.noise(0.004, len, 'white', wh);
    }
    s.crackle(0.03, 1.8, (x) => 120 * Math.pow(1 - x, 1.6) + 2, s.bank([[420, 0.06, 0.4], [1300, 0.05, 0.35], [2800, 0.03, 0.25]], s.gain(0.55)), { hard: 2.4 });
  } },

  // Magnetic boot on open grating: heel, the bar grid answering, toe.
  step: { bus: 'own', n: 4, dur: 0.55, db: -30, prio: 3, max: 3, gap: 0.12, jitter: 0.09, reach: 0.12, make(s, v) {
    const R = s.R, toe = 0.062 + v * 0.007;
    s.thump(0.0008, { f0: 175 + v * 9, f1: 92, drop: 0.012, a: 0.0015, tau: 0.026, g: 0.9 });
    s.modes(0.0012, { n: 14, lo: 520 + v * 45, hi: 4600, t0: 0.2, t1: 0.06, g: 0.95, tilt: 0.25, beat: 0.4 });
    s.burst(0.001, { type: 'bandpass', f: 2300, q: 0.7, tau: 0.005, g: 0.3 });
    s.thump(toe, { f0: 230, f1: 130, drop: 0.01, tau: 0.014, g: 0.34 }); s.modes(toe, { n: 9, lo: 780 + R() * 120, hi: 5200, t0: 0.13, t1: 0.045, g: 0.5, tilt: 0.2 });
    s.crackle(0.02, 0.13, (x) => 190 * (1 - x), s.debris(6, 1200, 5000, 0.04, 0.8));
  } },

  // Cockpit computer.
  lock: { bus: 'ui', n: 1, dur: 0.5, db: -31, prio: 8, max: 1, gap: 0.15, jitter: 0, make(s) {
    [[0.002, 1174.7], [0.085, 1760]].forEach(([t, f], i) => { const p = s.swell(t, [[0, 0], [0.004, 0.5], [0.05, 0.4], [0.062 + i * 0.1, 0]], s.lp(4200)); s.osc('triangle', f, t, 0.25, p); s.osc('sine', f * 2.001, t, 0.25, s.gain(0.18, p)); });
  } },
  warn: { bus: 'ui', n: 1, dur: 0.8, db: -29, prio: 9, max: 1, gap: 0.4, jitter: 0, make(s) {
    for (const t of [0.002, 0.21]) { const p = s.swell(t, [[0, 0], [0.008, 0.5], [0.11, 0.42], [0.15, 0]], s.lp(2600)); s.osc('triangle', 698.5, t, 0.2, p); s.osc('triangle', 740, t, 0.2, s.gain(0.55, p)); s.osc('sine', 349.2, t, 0.2, s.gain(0.4, p)); }
  } },
  kill: { bus: 'ui', n: 1, dur: 1.8, db: -27, prio: 8, max: 2, gap: 0.12, jitter: 0, make(s) {
    s.thump(0.001, { f0: 130, f1: 58, drop: 0.03, tau: 0.09, g: 0.9 });
    [[0.012, 587.3, 0.3], [0.085, 880, 0.26], [0.085, 1318.5, 0.1]].forEach(([t, f, g]) => { for (const [m, a, d] of [[1, 1, 0.24], [2.004, 0.32, 0.12], [3.01, 0.1, 0.06]]) s.osc('sine', f * m, t, 1.6, s.perc(t, 0.003, d, g * a)); });
  } },

  // Ship's horn over the speakers: two blown-out reeds in a steel hall.
  klaxon: { bus: 'own', rate: 32000, n: 1, dur: 2.6, channels: 2, db: -22, prio: 8, max: 1, gap: 1, jitter: 0, reach: 0.2, make(s) {
    const horn = s.lp(1500, s.gain(1)), room = s.conv('room', 0.5), body = s.peak(620, 1.4, 7, horn); horn.connect(room);
    for (const t of [0.01, 0.74]) {
      const p = s.swell(t, [[0, 0], [0.035, 0.55], [0.14, 0.5], [0.46, 0.46], [0.56, 0]], s.drive(1.6, body));
      for (const f of [146.8, 147.7, 220.2, 293.2]) { const o = s.osc('sawtooth', f, t, 0.62, s.gain(f > 250 ? 0.2 : 0.34, p)); s.env(o.frequency, t, [[0, f * 0.93], [0.07, f], [0.44, f], [0.56, f * 0.95]]); }
    }
  } },

  // Reactor going critical: rising sirens a semitone apart over a pulsing core.
  reactor_alarm: { bus: 'own', rate: 32000, n: 1, dur: 3.2, channels: 2, db: -20, prio: 9, max: 1, gap: 1.5, jitter: 0, reach: 0.2, make(s) {
    const horn = s.lp(2100, s.gain(1)), room = s.conv('room', 0.4); horn.connect(room);
    for (const t of [0.01, 0.92, 1.83]) {
      const p = s.swell(t, [[0, 0], [0.05, 0.4], [0.62, 0.5], [0.74, 0]], s.drive(1.5, horn));
      for (const [f, g] of [[293.7, 0.4], [311.1, 0.32], [587.3, 0.12]]) { const o = s.osc('sawtooth', f, t, 0.8, s.gain(g, p)); s.env(o.frequency, t, [[0, f * 0.8], [0.62, f * 1.12], [0.76, f * 1.1]], true); }
      s.thump(t, { f0: 92, f1: 49, drop: 0.05, a: 0.008, tau: 0.16, g: 0.4, to: s.drive(1.8) });
    }
  } },

  // ---- lances, decoys, mines ----

  // The lance burns for 2.5 s from the first moment; the charging before it is the loop beam_hum. Crack, a snarling column of current, dying coil.
  beam: { bus: 'own', rate: 32000, n: 2, dur: 3.4, channels: 2, db: -15, prio: 8, max: 3, gap: 0.2, jitter: 0.02, reach: 1.5, duck: 0.25, *make(s, v) {
    const END = 2.5, bus = s.drive(2.4), hull = s.conv('hull', 0.7); yield;
    s.burst(0.0008, { type: 'highpass', f: 1500, tau: 0.008, g: 1.1, to: bus }); s.thump(0.0008, { f0: 260, f1: 44, drop: 0.03, tau: 0.16, g: 1.3, to: bus });
    s.burst(0.001, { color: 'pink', type: 'lowpass', f: 3400, f2: 400, sweep: 0.06, tau: 0.05, g: 1.2, to: s.hp(150, hull) });
    const body = s.swell(0, [[0, 0], [0.012, 1], [0.22, 0.66], [END - 0.3, 0.6], [END - 0.02, 0.5], [END + 0.05, 0]], bus); yield;
    for (const [p, k] of [[-0.45, 1], [0.45, 1.0065]]) {
      const res = s.bank([[196, 0.03, 0.8], [466, 0.02, 0.9], [932, 0.014, 0.8], [2150, 0.008, 0.6]], s.pan(p, body)), snarl = s.gain(1.5, res); s.drift(31, 0.6, snarl.gain, END);
      for (const m of [1, 1.5, 3.01]) { const o = s.osc('sawtooth', 58.3 * m * k, 0, END + 0.1, s.gain(0.5 / Math.sqrt(m), snarl)); s.env(o.frequency, 0, [[0, 92 * m * k], [0.09, (58.3 + v * 3) * m * k], [END - 0.35, (60 + v * 3) * m * k], [END + 0.05, 40 * m * k]], true); }
      const air = s.gain(0.3, s.pan(p * 1.5, body)); s.noise(0, END + 0.1, 'white', s.bp(3300 + p * 500, 0.7, air)); s.drift(43, 0.4, air.gain, END); yield;
    }
    s.noise(0, END + 0.1, 'brown', s.lp(120, s.gain(0.55, body)));
    s.crackle(0.03, END - 0.05, () => 150, s.debris(9, 900, 6200, 0.018, 0.9, s.gain(0.8, body)), { hard: 2.2 });
    // the capacitors are empty: breaker, then hot metal ticking
    s.thump(END + 0.03, { f0: 150, f1: 52, drop: 0.03, tau: 0.09, g: 0.7, to: bus }); clank(s, END + 0.05, 0.3, { lo: 260, hi: 2600, t0: 0.4, t1: 0.08, n: 12, to: s.pan(0.2) });
    const down = s.perc(END, 0.01, 0.16, 0.2, s.lp(2400)); const w = s.osc('triangle', 900, END, 0.9, down); w.frequency.setValueAtTime(900, END); w.frequency.setTargetAtTime(110, END, 0.2);
  } },

  // Where the lance bites: boiling metal, spitting droplets.
  beam_hit: { bus: 'own', rate: 32000, n: 3, dur: 1.3, db: -21, prio: 5, max: 3, gap: 0.24, jitter: 0.09, reach: 0.9, make(s, v) {
    const p = s.swell(0, [[0, 0], [0.02, 1], [0.35, 0.6], [1.1, 0]], s.drive(2.4)), boil = s.lp(2600, s.gain(1, p)); boil.frequency.setTargetAtTime(700, 0.05, 0.4);
    const rough = s.gain(0.8, boil); s.noise(0, 1.2, 'pink', s.gain(1.3, rough)); s.drift(27, 0.7, rough.gain);
    s.noise(0, 1.2, 'white', s.bp(4200 + v * 400, 1.2, s.gain(0.35, p)));
    s.crackle(0.005, 1.05, (x) => 520 * (1 - x) + 20, s.debris(9, 700 + v * 90, 6800, 0.03, 1.1, s.gain(0.9)), { hard: 2 });
    s.thump(0.001, { f0: 190, f1: 70, drop: 0.03, tau: 0.07, g: 0.7, to: s.drive(1.8) });
  } },

  // Flare cartridge: hollow pop, then magnesium burning away.
  decoy: { bus: 'own', rate: 32000, n: 3, dur: 1.5, db: -24, prio: 4, max: 4, gap: 0.05, jitter: 0.09, reach: 0.6, make(s, v) {
    s.thump(0.001, { f0: 310 + v * 25, f1: 105, drop: 0.018, tau: 0.045, g: 1.1, to: s.drive(2) }); s.burst(0.001, { type: 'bandpass', f: 1500, f2: 500, sweep: 0.03, q: 0.9, tau: 0.03, g: 1.1 });
    const p = s.swell(0.03, [[0, 0], [0.04, 0.55], [0.3, 0.28], [1.35, 0]]); s.noise(0.03, 1.4, 'white', s.hp(2300, s.lp(7500, p))); s.crackle(0.05, 1.3, (x) => 260 * (1 - x) + 8, s.hp(1800, s.gain(0.8, p)), { hard: 2.6, width: 0.0004 });
    clank(s, 0.055, 0.16, { lo: 520, hi: 3400, t0: 0.14, t1: 0.05, n: 7 });
  } },

  // Mine leaving its rack: latch, a push of gas, the sled running into its stop.
  mine_drop: { bus: 'own', rate: 32000, n: 2, dur: 1.3, db: -25, prio: 4, max: 3, gap: 0.06, jitter: 0.06, reach: 0.4, make(s, v) {
    clank(s, 0.002, 0.45, { lo: 340 + v * 30, hi: 2900, t0: 0.18, t1: 0.06, n: 10 });
    s.burst(0.07, { type: 'bandpass', f: 1300, f2: 520, sweep: 0.12, q: 0.7, a: 0.015, tau: 0.09, g: 0.9 }); s.thump(0.07, { f0: 140, f1: 58, drop: 0.05, a: 0.008, tau: 0.08, g: 0.8, to: s.drive(1.8) });
    s.thump(0.27, { f0: 170, f1: 72, drop: 0.015, tau: 0.05, g: 0.6 }); clank(s, 0.27, 0.32, { lo: 230, hi: 2300, t0: 0.34, t1: 0.07, n: 11 });
  } },

  // A shaped charge: harder and shorter than a warhead, then fragments passing and striking.
  mine_blast: { bus: 'own', rate: 32000, n: 2, dur: 3.2, channels: 2, db: -13, prio: 7, max: 3, gap: 0.06, jitter: 0.07, reach: 1.7, duck: 0.3, *make(s, v) {
    const bus = s.drive(3.6), hull = s.conv('hull', 1.1); yield;
    for (const [t, g] of [[0.001, 1], [0.034 + v * 0.006, 0.7]]) { s.burst(t, { type: 'highpass', f: 1300, tau: 0.006, g: 1.2 * g, to: bus }); s.thump(t, { f0: 250, f1: 38, drop: 0.03, tau: 0.17, g: 1.35 * g, to: bus }); }
    s.burst(0.001, { color: 'pink', type: 'lowpass', f: 5200, f2: 180, sweep: 0.08, tau: 0.17, g: 1.8, to: bus }); s.burst(0.002, { color: 'pink', type: 'bandpass', f: 900, f2: 260, sweep: 0.1, q: 0.6, tau: 0.12, g: 1.8, to: s.drive(3, s.out, 0.5) });
    s.burst(0.001, { color: 'pink', type: 'lowpass', f: 2600, f2: 400, sweep: 0.05, tau: 0.04, g: 1, to: s.hp(140, hull) }); yield;
    for (const p of [-0.7, 0.7]) {
      s.crackle(0.03, 1.1, (x) => 420 * Math.pow(1 - x, 2) + 4, s.debris(9, 1100, 6400, 0.08, 1, s.pan(p)), { hard: 2.6 });
      const roll = s.lp(520, s.swell(0.03, [[0, 0], [0.1, 0.7], [0.8, 0.26], [2.9, 0]], s.pan(p))); roll.frequency.setTargetAtTime(100, 0.1, 0.5); s.noise(0.03, 3, 'brown', roll);
    }
  } },

  // ---- jump drive ----

  // Space tears for `lead` seconds, then the ship is there: the blow, a cold ring, thunder that rolls off. On the own ship only the blow is played.
  jump_in: { bus: 'own', rate: 32000, n: 2, lead: 0.9, dur: 5.6, channels: 2, db: -11.5, prio: 9, max: 3, gap: 0.15, jitter: 0.03, reach: 2.6, duck: 0.5, *make(s, v) {
    const t = 0.9, bus = s.drive(3.2), hull = s.conv('hull', 1.4); yield;
    for (const p of [-0.6, 0.6]) {
      const a = s.swell(0, [[0, 0], [0.3, 0.05], [0.7, 0.24], [0.885, 0.8], [0.9, 0]], s.pan(p)), rip = s.bp(300, 2.2, a); s.env(rip.frequency, 0, [[0, 160], [0.9, 3400 + p * 500]], true); s.noise(0, 0.92, 'white', s.gain(1.6, rip));
      const o = s.osc('sawtooth', 60, 0, 0.92, s.gain(0.10, rip)); s.env(o.frequency, 0, [[0, 41], [0.9, 640 + p * 14]], true);
    }
    yield;
    s.burst(t, { type: 'highpass', f: 900, tau: 0.012, g: 1.2, to: bus }); s.thump(t, { f0: 160, f1: 27, drop: 0.075, tau: 0.42, g: 1.7, to: bus }); s.thump(t + 0.015, { f0: 82, f1: 44, drop: 0.2, a: 0.012, tau: 0.4, g: 0.7, to: bus });
    s.burst(t, { color: 'pink', type: 'lowpass', f: 6200, f2: 170, sweep: 0.16, a: 0.002, tau: 0.3, g: 1.9, to: bus }); s.burst(t, { color: 'pink', type: 'bandpass', f: 1500, f2: 300, sweep: 0.14, q: 0.6, tau: 0.2, g: 1.7, to: s.drive(3, s.out, 0.5) });
    s.burst(t, { color: 'pink', type: 'lowpass', f: 2400, f2: 300, sweep: 0.08, tau: 0.07, g: 1.2, to: s.hp(110, hull) }); yield;
    for (const p of [-0.75, 0.75]) {
      s.modes(t + 0.01, { n: 14, lo: 510 + v * 40, hi: 4600, t0: 3.4, t1: 0.9, g: 0.62, tilt: 0.35, beat: 0.9, a: 0.02, to: s.pan(p) }); yield;
      const roll = s.lp(1500, s.swell(t, [[0, 0], [0.06, 1], [0.7, 0.45], [2.2, 0.16], [4.5, 0]], s.pan(p))); roll.frequency.setTargetAtTime(90, t, 0.7); const body = s.gain(0.9, roll); s.noise(t, 4.6, 'brown', body); s.drift(6, 0.6, body.gain);
      const fall = s.bp(2600, 2, s.perc(t, 0.004, 0.3, 0.5, s.pan(-p))); fall.frequency.setValueAtTime(3600, t); fall.frequency.setTargetAtTime(240, t, 0.3); s.noise(t, 2.6, 'white', fall);
    }
  } },

  // The other way round: the drive winds up, the ship is gone with a clap, and the hole falls shut.
  jump_out: { bus: 'own', rate: 32000, n: 1, lead: 0.9, dur: 3.4, channels: 2, db: -15, prio: 8, max: 3, gap: 0.15, jitter: 0.03, reach: 2.2, duck: 0.3, *make(s, v) {
    const t = 0.9, bus = s.drive(2.8), hull = s.conv('hull', 0.6); yield;
    const wind = s.lp(500, s.swell(0, [[0, 0], [0.25, 0.25], [0.8, 0.75], [0.89, 1], [0.905, 0]], bus)); s.env(wind.frequency, 0, [[0, 260], [0.9, 4200]], true);
    for (const m of [1, 1.498, 2.01]) { const o = s.osc('sawtooth', 55 * m, 0, 0.92, s.gain(0.36 / m, wind)); s.env(o.frequency, 0, [[0, 49 * m], [0.55, 88 * m], [0.9, (330 + v * 20) * m]], true); } s.noise(0, 0.92, 'pink', s.gain(0.6, wind)); yield;
    s.burst(t, { type: 'highpass', f: 1200, tau: 0.006, g: 1.3, to: bus }); s.thump(t, { f0: 210, f1: 33, drop: 0.04, tau: 0.2, g: 1.4, to: bus }); s.burst(t, { color: 'pink', type: 'lowpass', f: 4200, f2: 260, sweep: 0.05, tau: 0.08, g: 1.4, to: bus });
    s.burst(t, { color: 'pink', type: 'lowpass', f: 2000, tau: 0.03, g: 0.9, to: s.hp(130, hull) }); yield;
    for (const p of [-0.6, 0.6]) {
      const suck = s.bp(1800, 1.6, s.swell(t, [[0, 0], [0.02, 0.9], [0.3, 0.45], [1.1, 0.08], [2.2, 0]], s.pan(p))); suck.frequency.setValueAtTime(5200, t); suck.frequency.setTargetAtTime(130, t, 0.26); s.noise(t, 2.3, 'white', suck);
      const roll = s.lp(300, s.swell(t, [[0, 0], [0.08, 0.7], [0.7, 0.2], [2.3, 0]], s.pan(p))); s.noise(t, 2.4, 'brown', roll);
    }
  } },

  // ---- boarding ----

  // Assault pod leaving its cradle: clamps, a charge behind it, a short hard motor.
  board_launch: { bus: 'own', rate: 32000, n: 1, dur: 2.3, channels: 2, db: -20, prio: 6, max: 3, gap: 0.08, jitter: 0.05, reach: 0.8, *make(s, v) {
    const bus = s.drive(2.2), hull = s.conv('hull', 0.5); yield;
    clank(s, 0.002, 0.4, { lo: 250, hi: 2700, t0: 0.3, t1: 0.07, n: 12, to: s.pan(-0.4) }); clank(s, 0.11, 0.4, { lo: 290, hi: 3000, t0: 0.3, t1: 0.07, n: 12, to: s.pan(0.4) });
    const t = 0.24; s.thump(t, { f0: 165, f1: 46, drop: 0.035, tau: 0.13, g: 1.3, to: bus }); s.burst(t, { color: 'pink', type: 'lowpass', f: 2800, f2: 300, sweep: 0.06, a: 0.003, tau: 0.08, g: 1.2, to: bus }); s.thump(t, { f0: 130, f1: 60, tau: 0.05, g: 0.7, to: hull }); yield;
    const jet = s.lp(3600, s.swell(t + 0.05, [[0, 0], [0.05, 0.8], [0.6, 0.4], [1.9, 0]], bus)); jet.frequency.setTargetAtTime(300, t + 0.15, 0.45); const rough = s.gain(1, jet); s.noise(t, 2.05, 'pink', rough); s.drift(24, 0.5, rough.gain);
    const o = s.osc('sawtooth', 88, t, 2.05, s.lp(320, s.gain(0.6, jet))); o.frequency.setValueAtTime(104 + v * 6, t); o.frequency.setTargetAtTime(58, t, 0.4);
  } },

  // Heard inside: something slams against the hull and holds, a cutter eats its way round, the plate drops onto the deck.
  board_breach: { bus: 'own', rate: 32000, n: 1, dur: 5.2, channels: 2, db: -18, prio: 8, max: 2, gap: 0.4, jitter: 0.04, reach: 0.9, duck: 0.2, *make(s, v) {
    const bus = s.drive(2.4), hull = s.conv('hull', 0.9), room = s.conv('room', 0.5), END = 3.3 + v * 0.25; yield;
    s.thump(0.002, { f0: 150, f1: 41, drop: 0.035, tau: 0.17, g: 1.3, to: bus }); clank(s, 0.002, 0.7, { lo: 170, hi: 2100, t0: 0.9, t1: 0.1, n: 16 }); s.thump(0.002, { f0: 120, f1: 55, tau: 0.06, g: 0.7, to: hull });
    for (let i = 0; i < 4; i++) clank(s, 0.24 + i * 0.075, 0.24, { lo: 380 + i * 35, hi: 2900, t0: 0.16, t1: 0.05, n: 7, to: s.pan(i % 2 ? 0.5 : -0.5) }); yield;
    const cut = s.swell(0.62, [[0, 0], [0.12, 0.7], [1.2, 0.6], [END - 0.8, 0.85], [END - 0.62, 0]]), plate = s.bank([[310, 0.16, 0.7], [742, 0.12, 0.9], [1330, 0.09, 0.9], [2480, 0.06, 0.7]], s.drive(2.6, cut)); sag(s, s.last, 0.62, END - 0.62);
    const teeth = s.gain(0.55, plate); s.drift(18, 0.5, teeth.gain); s.drift(2.6, 0.3, teeth.gain); const o = s.osc('sawtooth', 96, 0.62, END, teeth); s.curve(o.frequency, 0.62, END - 0.64, [84, 118, 104, 126, 111, 148]); s.drift(17, 14, o.frequency);
    s.noise(0.62, END, 'white', s.hp(2600, s.gain(0.16, cut))); s.crackle(0.65, END - 0.7, () => 210, s.debris(8, 1400, 6200, 0.03, 0.8, cut), { hard: 2.4 }); yield;
    s.thump(END, { f0: 135, f1: 48, drop: 0.03, tau: 0.13, g: 1.2, to: bus }); clank(s, END, 0.95, { lo: 150, hi: 2600, t0: 1.2, t1: 0.14, n: 18 }); clank(s, END + 0.004, 0.5, { lo: 200, hi: 2400, t0: 0.4, n: 8, to: room });
    clank(s, END + 0.23, 0.42, { lo: 190, hi: 2400, t0: 0.7, t1: 0.1, n: 12, to: s.pan(0.3) }); clank(s, END + 0.37, 0.2, { lo: 210, hi: 2300, t0: 0.5, t1: 0.1, n: 9, to: s.pan(0.3) });
    s.burst(END + 0.02, { type: 'highpass', f: 1500, a: 0.03, tau: 0.22, g: 0.2 });
  } },

  // Two decks away: bursts of fire, boots, a grenade, all of it through steel.
  board_fight: { bus: 'own', rate: 32000, n: 2, dur: 3.2, channels: 2, db: -24, prio: 4, max: 2, gap: 0.6, jitter: 0.07, reach: 0.35, *make(s, v) {
    const R = s.R, wall = s.lp(1000, s.gain(1), 1), far = s.lp(380, s.gain(0.9)), hull = s.conv('hull', 0.35); yield;
    let t = 0.03; const sides = [s.pan(-0.4, wall), s.pan(0.45, wall)];
    for (let b = 0; b < 4; b++) {
      const n = 3 + (b + v) % 4, gap = 0.082 + 0.02 * ((b + v) % 3), to = sides[(b + v) % 2], g = 0.7 + 0.3 * R();
      for (let i = 0; i < n; i++) { const u = t + i * gap; s.thump(u, { f0: 260, f1: 105, drop: 0.012, tau: 0.03, g: g * R.range(0.8, 1), to }); s.burst(u, { color: 'pink', type: 'bandpass', f: 700, q: 0.7, tau: 0.018, g: 2.6 * g, to }); }
      t += n * gap + 0.14 + R() * 0.28; yield;
    }
    const boom = 0.9 + v * 0.55; s.thump(boom, { f0: 120, f1: 41, drop: 0.05, a: 0.004, tau: 0.16, g: 1.6, to: s.drive(2, far) }); s.burst(boom, { color: 'pink', type: 'lowpass', f: 900, f2: 160, sweep: 0.08, tau: 0.12, g: 1.6, to: far }); s.thump(boom, { f0: 110, f1: 60, tau: 0.05, g: 0.6, to: hull });
    for (let i = 0; i < 7; i++) s.thump(0.4 + i * 0.29 + R() * 0.06, { f0: 150, f1: 84, drop: 0.01, tau: 0.03, g: 0.3, to: sides[i % 2] });
    clank(s, 2.2 + R() * 0.3, 0.3, { lo: 260, hi: 1500, t0: 0.5, n: 8, to: wall });
  } },

  // The ship is ours: hatch bolts, then an open fifth that settles.
  captured: { bus: 'ui', n: 1, dur: 2.8, channels: 2, db: -25, prio: 9, max: 1, gap: 0.5, jitter: 0, *make(s) {
    s.thump(0.001, { f0: 125, f1: 49, drop: 0.04, tau: 0.12, g: 0.7 });
    for (const [t, f, g] of [[0.01, 146.8, 0.34], [0.01, 220, 0.26], [0.17, 293.7, 0.3], [0.34, 440, 0.26], [0.34, 587.3, 0.16]]) {
      const p = s.swell(t, [[0, 0], [0.05, g], [0.5, g * 0.7], [2.3 - t, 0]]), lp = s.lp(500, p); s.env(lp.frequency, t, [[0, 420], [0.12, 2300], [1.6, 600]], true); for (const d of [-0.0025, 0.0025]) s.osc('sawtooth', f * (1 + d), t, 2.4, s.gain(1.5, s.pan(d * 220, lp)));
      yield;
    }
  } },

  // ---- stations and orders ----

  dock_on: { bus: 'own', rate: 32000, n: 1, dur: 2.6, channels: 2, db: -21, prio: 6, max: 1, gap: 0.5, jitter: 0.04, reach: 0.4, *make(s, v) {
    const hull = s.conv('hull', 0.6), bus = s.drive(1.8), l = s.pan(-0.5), r = s.pan(0.5); yield;
    const pull = s.lp(900, s.swell(0.02, [[0, 0], [0.1, 0.4], [0.62, 0.5], [0.7, 0]])); for (const m of [1, 2.01, 3.03]) { const o = s.osc('sawtooth', 70 * m, 0.02, 0.75, s.gain(0.5 / m, pull)); s.env(o.frequency, 0.02, [[0, 58 * m], [0.62, 104 * m], [0.7, 60 * m]], true); }
    s.thump(0.72, { f0: 118, f1: 40, drop: 0.04, a: 0.004, tau: 0.2, g: 1.2, to: bus }); clank(s, 0.72, 1.1, { lo: 210, hi: 2400, t0: 1.1, t1: 0.12, n: 16 }); s.thump(0.72, { f0: 100, f1: 56, tau: 0.06, g: 0.6, to: hull }); yield;
    for (const [t, to] of [[0.98, l], [1.08 + v * 0.02, r], [1.2, l]]) clank(s, t, 0.7, { lo: 330, hi: 2800, t0: 0.24, t1: 0.06, n: 9, to });
    s.burst(1.3, { type: 'bandpass', f: 3600, f2: 1500, sweep: 0.3, q: 0.6, a: 0.04, tau: 0.17, g: 0.5 });
  } },
  dock_off: { bus: 'own', rate: 32000, n: 1, dur: 1.9, channels: 2, db: -22, prio: 6, max: 1, gap: 0.5, jitter: 0.04, reach: 0.4, make(s, v) {
    s.burst(0.002, { type: 'bandpass', f: 2600, f2: 4200, sweep: 0.12, q: 0.6, a: 0.02, tau: 0.09, g: 0.7 });
    for (const [t, p] of [[0.16, -0.5], [0.25 + v * 0.02, 0.5], [0.35, -0.3]]) clank(s, t, 0.4, { lo: 300, hi: 2700, t0: 0.26, t1: 0.06, n: 10, to: s.pan(p) });
    s.thump(0.5, { f0: 105, f1: 46, drop: 0.06, a: 0.008, tau: 0.17, g: 1.1, to: s.drive(1.8) }); clank(s, 0.5, 0.7, { lo: 220, hi: 2200, t0: 0.8, t1: 0.1, n: 12 });
    s.burst(0.5, { color: 'pink', type: 'lowpass', f: 900, f2: 200, sweep: 0.3, a: 0.03, tau: 0.2, g: 0.6 });
  } },

  objective: { bus: 'ui', n: 1, dur: 1.7, db: -28, prio: 9, max: 1, gap: 0.3, jitter: 0, make(s) {
    [[0.002, 440, 0.24], [0.11, 659.3, 0.26], [0.22, 880, 0.3]].forEach(([t, f, g]) => { for (const [m, a, d] of [[1, 1, 0.22], [2.003, 0.25, 0.1], [3.99, 0.07, 0.04]]) s.osc('sine', f * m, t, 1.4, s.perc(t, 0.004, d, g * a)); });
  } },
  objective_fail: { bus: 'ui', n: 1, dur: 1.7, db: -27, prio: 9, max: 1, gap: 0.3, jitter: 0, make(s) {
    [[0.002, 440], [0.24, 349.2], [0.24, 261.6]].forEach(([t, f], i) => { const p = s.swell(t, [[0, 0], [0.012, 0.4], [0.16, 0.32], [0.24 + (i ? 0.9 : 0), 0]], s.lp(1900)); s.osc('triangle', f, t, 1.3, p); s.osc('sawtooth', f * 0.5, t, 1.3, s.lp(700, s.gain(0.3, p))); });
    s.thump(0.24, { f0: 110, f1: 52, drop: 0.05, tau: 0.14, g: 0.6 });
  } },
  // Order to the squadron: the transmitter keys up, two short tones, keys off.
  order: { bus: 'ui', n: 2, dur: 0.42, db: -31, prio: 7, max: 2, gap: 0.08, jitter: 0, make(s, v) {
    s.burst(0.0005, { type: 'bandpass', f: 2400, q: 1, tau: 0.006, g: 0.6 }); s.noise(0.004, 0.24, 'white', s.bp(1900, 0.9, s.swell(0.004, [[0, 0], [0.01, 0.09], [0.2, 0.07], [0.215, 0]])));
    [[0.03, 988], [0.105, v ? 1318.5 : 1174.7]].forEach(([t, f]) => { s.osc('triangle', f, t, 0.12, s.swell(t, [[0, 0], [0.004, 0.42], [0.045, 0.34], [0.058, 0]], s.lp(3600))); }); s.burst(0.222, { type: 'bandpass', f: 1700, q: 1.2, tau: 0.005, g: 0.4 });
  } },
  // Chart unfolding: a breath of air and a fine scale of ticks.
  map_open: { bus: 'ui', n: 1, dur: 0.75, channels: 2, db: -32, prio: 6, max: 1, gap: 0.1, jitter: 0.02, make(s) {
    const a = s.bp(900, 0.8, s.swell(0, [[0, 0], [0.12, 0.6], [0.24, 0.3], [0.55, 0]])); s.env(a.frequency, 0, [[0, 500], [0.26, 3600]], true); s.noise(0, 0.6, 'pink', s.gain(1.4, a)); s.thump(0.001, { f0: 210, f1: 120, drop: 0.03, a: 0.004, tau: 0.05, g: 0.4 });
    for (let i = 0; i < 6; i++) s.thump(0.03 + i * 0.033, { f0: 1480 * Math.pow(1.122, i), f1: 1400 * Math.pow(1.122, i), drop: 0.01, a: 0.001, tau: 0.012, g: 0.16, to: s.pan(-0.6 + i * 0.24) });
  } },
  shutter: { bus: 'ui', n: 1, dur: 0.3, db: -31, prio: 7, max: 1, gap: 0.1, jitter: 0, make(s) {
    for (const [t, g, f] of [[0.001, 1, 2100], [0.062, 0.7, 2700], [0.088, 0.45, 1800]]) { s.burst(t, { type: 'bandpass', f, q: 0.9, a: 0.0004, tau: 0.006, g }); s.modes(t, { n: 6, lo: 900, hi: 5200, t0: 0.05, t1: 0.02, g: 0.5 * g, tilt: 0.2 }); s.thump(t, { f0: 320, f1: 170, drop: 0.006, tau: 0.012, g: 0.5 * g }); }
  } },

  // ---- forces of nature ----

  // The star is about to throw off a front: counters start to tick, a slow rising call.
  flare_warn: { bus: 'ui', n: 1, dur: 3.4, channels: 2, db: -26, prio: 9, max: 1, gap: 1, jitter: 0, *make(s) {
    for (const [t, g] of [[0.01, 0.7], [1.02, 0.85], [2.03, 1]]) {
      const p = s.swell(t, [[0, 0], [0.09, 0.4 * g], [0.6, 0.5 * g], [0.78, 0]], s.lp(1900)); for (const [f, a] of [[311.1, 0.6], [466.2, 0.4], [932.3, 0.1]]) { const o = s.osc('triangle', f, t, 0.85, s.gain(a, p)); s.env(o.frequency, t, [[0, f * 0.84], [0.6, f * 1.06], [0.78, f * 1.06]], true); }
    }
    yield; for (const p of [-0.5, 0.5]) s.crackle(0.05, 3.1, (x) => 6 + 90 * x * x, s.bp(3000, 0.8, s.pan(p, s.gain(1.1))), { hard: 1.2, width: 0.0005 });
  } },
  // The front needs about five seconds to reach the battle and burns for another five: a roar that swells, breaks over the ship and thins out.
  flare: { bus: 'own', rate: 24000, n: 1, dur: 11, channels: 2, db: -17, prio: 8, max: 1, gap: 2, jitter: 0, reach: 3, *make(s) {
    const bus = s.drive(2);
    for (const p of [-0.7, 0.7]) {
      const a = s.swell(0, [[0, 0], [2, 0.12], [4.2, 0.45], [5.3, 1], [6.4, 0.72], [9, 0.3], [10.8, 0]], s.pan(p, bus)), top = s.lp(200, a); s.env(top.frequency, 0, [[0, 130], [3.5, 420], [5.3, 4600], [7, 2400], [10.8, 260]], true);
      const roar = s.gain(0.9, top); s.noise(0, 11, 'pink', s.gain(1.2, roar)); s.noise(0, 11, 'brown', s.gain(1.1, roar)); s.drift(9, 0.45, roar.gain); s.drift(1.4, 0.3, roar.gain); yield;
      s.crackle(3.6, 6.4, (x) => 30 + 520 * Math.exp(-((x - 0.28) ** 2) * 22), s.debris(9, 900, 7000, 0.02, 0.8, s.swell(3.6, [[0, 0], [1.6, 0.8], [6.3, 0]], s.pan(p))), { hard: 2 }); yield;
    }
    const sub = s.swell(3, [[0, 0], [2.3, 0.8], [4, 0.4], [7, 0]], bus); for (const f of [41, 61.7]) { const o = s.osc('sine', f, 3, 7.2, s.gain(0.5, sub)); s.drift(3, 2, o.frequency); }
  } },

  // Discharge into a hull: the channel strikes three times (0, 0.10, 0.24 s, like the picture), then thunder in the gas.
  lightning: { bus: 'own', rate: 32000, n: 2, dur: 3.4, channels: 2, db: -13, prio: 8, max: 3, gap: 0.08, jitter: 0.05, reach: 1.8, duck: 0.35, *make(s, v) {
    const bus = s.drive(3.4), hull = s.conv('hull', 0.8), R = s.R; yield;
    for (const [t, g] of [[0.001, 1], [0.1, 0.7], [0.24, 0.85]]) {
      s.burst(t, { type: 'highpass', f: 1700, tau: 0.014, g: 1.3 * g, to: bus }); s.burst(t, { type: 'bandpass', f: 4200, f2: 800, sweep: 0.03, q: 0.6, tau: 0.04, g: 1.4 * g, to: bus }); s.thump(t, { f0: 300, f1: 48, drop: 0.02, tau: 0.11, g: 1.2 * g, to: bus });
      s.crackle(t, 0.3, (x) => 2600 * Math.pow(1 - x, 2) + 10, s.bank([[1300, 0.012, 0.6], [2700, 0.01, 0.7], [5200, 0.006, 0.6]], s.pan(R.range(-0.6, 0.6), s.gain(1.3 * g))), { hard: 1.6 }); s.burst(t, { type: 'lowpass', f: 2400, tau: 0.02, g: 0.8 * g, to: s.hp(160, hull) }); yield;
    }
    const buzz = s.swell(0.02, [[0, 0.5], [0.08, 0.2], [0.24, 0.55], [0.4, 0.16], [0.5, 0.26], [0.62, 0.04], [0.72, 0.14], [0.9, 0]], s.bp(1500, 0.7)); const saw = s.osc('sawtooth', 100 + v * 6, 0.02, 1, buzz); s.drift(20, 12, saw.frequency);
    for (const p of [-0.75, 0.75]) { const roll = s.lp(1100, s.swell(0.05, [[0, 0], [0.12, 0.9], [0.8, 0.45], [1.5, 0.5], [3.2, 0]], s.pan(p))); roll.frequency.setTargetAtTime(120, 0.1, 0.6); const b = s.gain(0.7, roll); s.noise(0.05, 3.3, 'brown', b); s.drift(6, 0.8, b.gain); }
  } },

  // Ice, grit and cinders on the plating at speed. Called about every 0.7 s while it lasts, so the pieces overlap.
  pelt: { bus: 'own', rate: 32000, n: 3, dur: 1.5, channels: 2, db: -23, prio: 3, max: 3, gap: 0.3, jitter: 0.1, reach: 0.3, *make(s, v) {
    for (const p of [-0.6, 0.6]) {
      const a = s.swell(0, [[0, 0], [0.18, 1], [0.8, 0.8], [1.4, 0]], s.pan(p)); s.crackle(0.002, 1.4, () => 210 + v * 40, s.debris(10, 700 + v * 60, 6800, 0.05, 1, a), { hard: 3 }); yield;
      s.crackle(0.002, 1.4, () => 1500, s.bp(4200, 0.6, s.gain(0.30, a)), { hard: 1.6, width: 0.0002 }); s.crackle(0.05, 1.2, () => 9, s.bank([[170, 0.08, 0.8], [410, 0.07, 0.8], [930, 0.05, 0.6]], s.gain(1.3, a)), { hard: 1.6, width: 0.002 }); yield;
    }
  } },

  // A gust of comet gas takes the ship: a slap, buffeting, plates that answer, slowly letting go.
  gust: { bus: 'own', rate: 32000, n: 1, dur: 5, channels: 2, db: -17, prio: 6, max: 1, gap: 1.5, jitter: 0.05, reach: 0.6, *make(s, v) {
    const bus = s.drive(1.9), hull = s.conv('hull', 0.4); yield;
    for (const p of [-0.65, 0.65]) {
      const a = s.swell(0, [[0, 0], [0.22 + p * 0.1, 0.9], [0.8, 0.6], [1.5, 0.85], [2.8, 0.4], [4.8, 0]], s.pan(p, bus)), air = s.gain(0.8, a); s.drift(6.5, 0.6, air.gain); s.drift(1.6, 0.35, air.gain);
      s.noise(0, 4.9, 'brown', s.lp(170, s.gain(1.7, air))); s.noise(0, 4.9, 'pink', s.lp(1300, s.gain(0.8, air))); const w = s.bp(480 + p * 60, 7, s.gain(1.2, air)); s.noise(0, 4.9, 'white', w); s.curve(w.frequency, 0, 4.8, [320, 760 + v * 60, 520, 690, 300]); yield;
    }
    s.thump(0.12, { f0: 96, f1: 38, drop: 0.08, a: 0.03, tau: 0.24, g: 1, to: bus }); moan(s, 0.4, 3.6, [54, 66, 49, 41], [1, 1.15, 0.9, 0.8], 0.3, s.gain(0.8)); s.crackle(0.1, 3.4, (x) => 60 * (1 - x) + 4, s.debris(8, 420, 3200, 0.08, 0.7, s.gain(0.5)), { hard: 3 }); s.thump(0.14, { f0: 100, f1: 50, tau: 0.08, g: 0.6, to: hull });
  } },

  // Boulders on their way: far thunder that does not stop, blocks grinding against each other.
  stream: { bus: 'own', rate: 24000, n: 1, dur: 8, channels: 2, db: -20, prio: 7, max: 1, gap: 2, jitter: 0, reach: 1, *make(s) {
    const R = s.R, bus = s.drive(2);
    for (const p of [-0.7, 0.7]) {
      const a = s.swell(0, [[0, 0], [1.6, 0.6], [3.6, 1], [5.6, 0.7], [7.8, 0]], s.pan(p, bus)), roll = s.gain(0.8, a); s.drift(4, 0.6, roll.gain); s.drift(13, 0.35, roll.gain); s.noise(0, 8, 'brown', s.lp(150, s.gain(1.1, roll))); s.noise(0, 8, 'pink', s.bp(300, 0.7, s.gain(2, roll)));
      s.crackle(0.6, 6.4, (x) => 26 * Math.sin(Math.PI * x) + 2, s.debris(9, 180, 1900, 0.07, 1.2, s.gain(2.6, a)), { hard: 2, width: 0.004 }); yield;
    }
    for (let i = 0; i < 9; i++) { const t = 0.7 + i * 0.62 + R() * 0.3, g = 0.4 + 0.6 * Math.sin(Math.PI * (i + 1) / 10); s.thump(t, { f0: 85 + R() * 30, f1: 36, drop: 0.05, a: 0.006, tau: 0.12, g, to: bus }); s.burst(t, { color: 'pink', type: 'lowpass', f: 700, f2: 180, sweep: 0.06, a: 0.004, tau: 0.07, g: 0.9 * g, to: bus }); }
  } },

  // The whole frame under a weight it was not built for: lower than groan, rivets letting go.
  deep: { bus: 'own', rate: 32000, n: 2, dur: 6.6, channels: 2, db: -20, prio: 5, max: 2, gap: 2, jitter: 0.06, reach: 0.6, *make(s, v) {
    const base = [31, 27, 35][v], shape = [[1, 0.9, 1.12, 0.86, 0.7], [0.9, 1.1, 0.96, 1.16, 0.8], [1.1, 1, 0.82, 0.92, 0.66]][v], hull = s.conv('hull', 0.6), R = s.R; yield;
    for (const [p, k, g] of [[-0.3, 0.62, 0.9], [0.35, 0.83, 0.6]]) { const to = s.pan(p); moan(s, 0.02, 5.6, shape.map((x) => x * base * k * 1.5), shape, g, to, k); moan(s, 0.02, 5.6, shape.map((x) => x * base * k * 1.5), shape, g * 0.5, hull, k); yield; }
    const sub = s.swell(0.05, [[0, 0], [1.4, 0.2], [3.4, 0.24], [5.8, 0]], s.drive(1.6)); const o = s.osc('sine', base * 1.4, 0.05, 6, sub); s.curve(o.frequency, 0.05, 5.8, shape.map((x) => x * base * 1.4));
    for (let i = 0; i < 4; i++) { const t = 1 + i * 1.05 + R() * 0.5; s.thump(t, { f0: 160, f1: 60, drop: 0.015, tau: 0.05, g: 0.4 }); clank(s, t, 0.5, { lo: 210 + R() * 120, hi: 2500, t0: 0.6, t1: 0.08, n: 10, to: R.chance(0.5) ? s.pan(-0.5) : s.pan(0.5) }); }
  } },

  // Beyond the horizon, or burnt up: the frame folds, every pitch sinks, and nothing comes back.
  swallowed: { bus: 'own', rate: 32000, n: 1, dur: 6, channels: 2, db: -13, prio: 10, max: 2, gap: 0.5, jitter: 0.02, reach: 2.6, duck: 0.5, *make(s) {
    const bus = s.drive(3), hull = s.conv('hull', 0.7), l = s.pan(-0.5), r = s.pan(0.5); yield;
    s.thump(0.002, { f0: 170, f1: 45, drop: 0.04, tau: 0.16, g: 1.2, to: bus }); s.burst(0.002, { color: 'pink', type: 'lowpass', f: 3200, f2: 240, sweep: 0.08, tau: 0.1, g: 1.4, to: bus });
    for (const [p, k] of [[l, 1], [r, 1.12]]) {
      const tear = s.bank([[290 * k, 0.16, 0.9], [560 * k, 0.13, 0.9], [1050 * k, 0.09, 0.8], [2100 * k, 0.05, 0.5]], s.drive(2.6, s.swell(0.05, [[0, 0], [0.2, 0.8], [1.8, 0.7], [3.6, 0.35], [4.8, 0]], p)));
      for (const f of s.last) { const f0 = f.frequency.value; s.env(f.frequency, 0.05, [[0, f0 * 1.2], [4.8, f0 * 0.16]], true); } s.crackle(0.05, 4.6, (x) => 420 * Math.pow(1 - x, 1.3) + 6, tear, { hard: 1.3, width: 0.0016 }); yield;
      const a = s.swell(0.1, [[0, 0], [0.6, 0.5], [2.6, 0.6], [5, 0]], p), o = s.osc('sawtooth', 90 * k, 0.1, 5.1, s.lp(700, s.gain(0.8, a))); s.env(o.frequency, 0.1, [[0, 118 * k], [5, 17 * k]], true); s.drift(8, 6, o.frequency); const n = s.bp(2200 * k, 1.4, s.gain(0.9, a)); s.env(n.frequency, 0.1, [[0, 2400 * k], [5, 70]], true); s.noise(0.1, 5.1, 'pink', n);
    }
    moan(s, 0.1, 4.6, [70, 61, 44, 31, 20], [1.1, 0.95, 0.7, 0.5, 0.36], 0.6, hull);
  } },
};

/** Tear resonances sag while the plate opens. */
function sag(s, filters, t, len) {
  for (const f of filters) { const f0 = f.frequency.value; s.curve(f.frequency, t, len, [1, 1.12, 0.94, 1.02, 0.8, 0.7].map((x) => x * f0 * s.R.range(0.95, 1.05))); }
}

/** Stressed steel: a rough stick-slip pulse train sliding along `pitch`, through resonances that slide along `shape`. */
function moan(s, t, len, pitch, shape, g, to, k = 1) {
  const R = s.R, amp = s.swell(t, [[0, 0], [len * 0.12, 0.45], [len * 0.3, 1], [len * 0.45, 0.55], [len * 0.62, 0.95], [len * 0.82, 0.4], [len, 0]], s.gain(g, to));
  const bank = s.bank([[128 * k, 0.32, 0.8], [217 * k, 0.4, 1], [346 * k, 0.36, 0.85], [523 * k, 0.3, 0.6], [872 * k, 0.2, 0.32], [1390 * k, 0.12, 0.14]], s.drive(1.6, s.hp(52, amp)));
  for (const b of s.last) { const f0 = b.frequency.value * R.range(0.94, 1.06); s.curve(b.frequency, t, len, shape.map((x) => f0 * (1 + (x - 1) * R.range(0.8, 1.3)))); }
  const rough = s.gain(0.5, bank); s.drift(11, 0.5, rough.gain, len + t); s.drift(2.2, 0.35, rough.gain, len + t);
  const saw = s.osc('sawtooth', 50, t, len, rough); s.curve(saw.frequency, t, len, pitch); s.drift(14, pitch[0] * 0.16, saw.frequency, len + t); s.drift(1.3, pitch[0] * 0.12, saw.frequency, len + t);
  s.noise(t, len, 'pink', s.gain(0.12, rough));
}
