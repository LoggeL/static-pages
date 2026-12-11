// Wetter und Straßenverkehr, prozeduraler Ersatzklang, Raum-Impulsantworten und Grundrauschen.

const TAU = Math.PI * 2;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function toBuffer(ctx, channels, sampleRate = ctx.sampleRate) {
  const len = channels[0].length;
  const buf = ctx.createBuffer(channels.length, len, sampleRate);
  channels.forEach((data, c) => buf.getChannelData(c).set(data));
  return buf;
}

const lpCoef = (fc, sr) => 1 - Math.exp((-TAU * fc) / sr);

function lowpass(x, fc, sr) {
  const k = lpCoef(fc, sr);
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    s += k * (x[i] - s);
    x[i] = s;
  }
  return x;
}

function highpass(x, fc, sr) {
  const k = lpCoef(fc, sr);
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    s += k * (x[i] - s);
    x[i] -= s;
  }
  return x;
}

function normalize(x, peak) {
  let m = 0;
  for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  if (m > 0) for (let i = 0; i < x.length; i++) x[i] *= peak / m;
  return x;
}

// Rauschstoß mit Filter und Exponentialhülle, optional dazu abklingende Sinustöne [freq, amp, tau]
function burst(sr, rnd, { dur, attack = 0.001, tau, lp = 12000, hp = 20, noise = 1, modes = [], delay = 0 }) {
  const n = Math.ceil((dur + delay) * sr);
  const x = new Float32Array(n);
  const d = Math.floor(delay * sr);
  for (let i = d; i < n; i++) x[i] = (rnd() * 2 - 1) * noise;
  lowpass(x, lp, sr);
  highpass(x, hp, sr);
  for (let i = d; i < n; i++) {
    const t = (i - d) / sr;
    const env = Math.min(1, t / attack) * Math.exp(-t / tau);
    let v = x[i] * env;
    for (const [f, a, mt] of modes) v += a * Math.sin(TAU * f * t) * Math.exp(-t / mt) * Math.min(1, t / attack);
    x[i] = v;
  }
  const fade = Math.min(n, Math.floor(0.005 * sr));
  for (let i = 0; i < fade; i++) x[n - 1 - i] *= i / fade;
  return x;
}

function mix(...parts) {
  const n = Math.max(...parts.map((p) => p.length));
  const y = new Float32Array(n);
  for (const p of parts) for (let i = 0; i < p.length; i++) y[i] += p[i];
  return y;
}

const STEP = {
  wood: { lp: 1800, tau: 0.04, modes: [[110, 0.5, 0.05], [260, 0.25, 0.03]] },
  concrete: { lp: 3500, tau: 0.025, modes: [[90, 0.35, 0.03]] },
  tile: { lp: 6000, tau: 0.02, modes: [[140, 0.25, 0.02], [2100, 0.08, 0.015]] },
  metal: { lp: 4000, tau: 0.04, modes: [[190, 0.4, 0.12], [610, 0.25, 0.15], [1340, 0.12, 0.1]] },
  glass: { lp: 9000, tau: 0.09, modes: [[3300, 0.1, 0.03], [5100, 0.1, 0.02]] },
  dirt: { lp: 1200, tau: 0.05, modes: [[70, 0.4, 0.04]] },
  grass: { lp: 5000, tau: 0.07, modes: [] },
  gravel: { lp: 7000, tau: 0.08, modes: [[80, 0.3, 0.03]] },
  fabric: { lp: 900, tau: 0.035, modes: [[75, 0.35, 0.03]] },
};

function click(sr, rnd, f, delay = 0, tau = 0.012) {
  return burst(sr, rnd, { dur: 0.09, tau, lp: 9000, hp: 500, delay, modes: [[f, 0.35, 0.02], [f * 2.31, 0.2, 0.012]] });
}

// Liefert Mono-Float32 für eine Kategorie und Variante.
function synthOne(name, v, sr, rnd) {
  const j = 0.9 + rnd() * 0.2;
  if (/^shot_(rifle|pistol|enemy|enemy_far)$/.test(name)) {
    const pistol = name === 'shot_pistol';
    const far = name === 'shot_enemy_far';
    const x = mix(
      burst(sr, rnd, { dur: 0.45, attack: 0.0001, tau: far ? 0.11 : pistol ? 0.05 : 0.07, lp: far ? 4500 : 13000, hp: pistol ? 150 : 60, noise: 3 }),
      burst(sr, rnd, { dur: 0.45, attack: 0.001, tau: 0.06, noise: 0, modes: [[pistol ? 190 * j : 90 * j, far ? 0.3 : 0.6, 0.05]] }),
      burst(sr, rnd, { dur: 0.03, attack: 0.0001, tau: 0.003, lp: 14000, hp: 1500, noise: far ? 0.2 : 1.2 }),
    );
    for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * 2.2);
    return normalize(x, 0.89);
  }
  if (name.startsWith('tail_')) {
    const out = name.endsWith('_out');
    const x = burst(sr, rnd, { dur: out ? 2.0 : 0.8, attack: 0.012, tau: out ? 0.45 : 0.16, lp: out ? 1100 : 2200, hp: 60 });
    if (out) {
      for (const [t, g] of [[0.27, 0.8], [0.46, 0.5], [0.71, 0.3]]) {
        const d = Math.floor(t * sr * j);
        const e = burst(sr, rnd, { dur: 0.3, attack: 0.004, tau: 0.06, lp: 900, hp: 60, noise: g });
        for (let i = 0; i < e.length && d + i < x.length; i++) x[d + i] += e[i];
      }
    }
    return normalize(x, 0.89);
  }
  if (name.endsWith('_mech')) return normalize(mix(click(sr, rnd, 1700 * j, 0.012), click(sr, rnd, 1200 * j, 0.052)), 0.89);
  if (name === 'crack') {
    return normalize(mix(
      burst(sr, rnd, { dur: 0.04, attack: 0.00005, tau: 0.0025, lp: 15000, hp: 900, noise: 2 }),
      burst(sr, rnd, { dur: 0.18, attack: 0.012, tau: 0.04, lp: 5200 * j, hp: 1400, noise: 0.35 }),
    ), 0.89);
  }
  if (name.startsWith('step_')) {
    const p = STEP[name.slice(5)] || STEP.concrete;
    const heel = burst(sr, rnd, { dur: 0.22, attack: 0.003, tau: p.tau, lp: p.lp * j, hp: 50, modes: p.modes });
    const toe = burst(sr, rnd, { dur: 0.14, attack: 0.004, tau: p.tau * 0.6, lp: p.lp * 0.8, hp: 120, noise: 0.45, delay: 0.07 + rnd() * 0.03 });
    return normalize(mix(heel, toe), 0.89);
  }
  if (name.startsWith('impact_')) {
    const s = name.slice(7);
    const p = {
      wood: { lp: 4000, tau: 0.03, modes: [[240 * j, 0.7, 0.05], [900, 0.3, 0.03]] },
      concrete: { lp: 9000, tau: 0.045, modes: [[160, 0.4, 0.03]] },
      plaster: { lp: 5000, tau: 0.06, modes: [[130, 0.4, 0.03]] },
      tile: { lp: 11000, tau: 0.04, modes: [[2400 * j, 0.35, 0.05], [4100, 0.2, 0.03]] },
      metal: { lp: 9000, tau: 0.02, modes: [[520 * j, 0.5, 0.35], [1370 * j, 0.45, 0.3], [2890, 0.3, 0.2]] },
      glass: { lp: 14000, tau: 0.05, modes: [[3100 * j, 0.4, 0.09], [5600, 0.35, 0.06]] },
      dirt: { lp: 1500, tau: 0.07, modes: [[90, 0.6, 0.04]] },
      grass: { lp: 2500, tau: 0.06, modes: [[90, 0.4, 0.03]] },
      gravel: { lp: 6000, tau: 0.07, modes: [[100, 0.4, 0.03]] },
      fabric: { lp: 1000, tau: 0.04, modes: [[100, 0.4, 0.03]] },
      flesh: { lp: 1400, tau: 0.045, modes: [[85 * j, 0.9, 0.05]] },
    }[s] || { lp: 5000, tau: 0.04, modes: [] };
    return normalize(burst(sr, rnd, { dur: 0.4, attack: 0.0005, tau: p.tau, lp: p.lp, hp: 60, noise: 1.4, modes: p.modes }), 0.89);
  }
  if (name.startsWith('casing_')) {
    const soft = name === 'casing_soft';
    const base = name === 'casing_metal' ? 3900 : name === 'casing_wood' ? 3100 : 4600;
    const parts = [0, 0.09 + rnd() * 0.05, 0.19 + rnd() * 0.06, 0.25 + rnd() * 0.08].map((t, k) =>
      burst(sr, rnd, {
        dur: 0.2, attack: 0.0003, tau: 0.002, lp: soft ? 900 : 12000, hp: soft ? 80 : 2000, noise: (soft ? 1 : 0.4) / (k + 1), delay: t,
        modes: soft ? [] : [[base * j, 0.4 / (k + 1), 0.045], [base * 1.47 * j, 0.25 / (k + 1), 0.03]],
      }));
    return normalize(mix(...(soft ? parts.slice(0, 2) : parts)), 0.89);
  }
  if (name.startsWith('breath_') || name === 'gasp') {
    const inh = name.endsWith('_in') || name === 'gasp';
    const level = name.includes('panic') ? 2 : name.includes('heavy') ? 1 : 0;
    const dur = name === 'gasp' ? 0.7 : [1.2, 0.75, 0.38][level];
    const x = new Float32Array(Math.ceil(dur * sr));
    for (let i = 0; i < x.length; i++) x[i] = rnd() * 2 - 1;
    highpass(x, inh ? 700 : 250, sr);
    lowpass(x, (inh ? 3200 : 1900) * j, sr);
    for (let i = 0; i < x.length; i++) {
      const u = i / x.length;
      x[i] *= Math.sin(Math.PI * Math.pow(u, inh ? 0.8 : 0.5)) ** 2;
    }
    return normalize(x, 0.89);
  }
  if (name === 'heartbeat') {
    return normalize(mix(
      burst(sr, rnd, { dur: 0.3, attack: 0.012, tau: 0.05, lp: 150, noise: 0.6, modes: [[52, 1, 0.055]] }),
      burst(sr, rnd, { dur: 0.25, attack: 0.01, tau: 0.04, lp: 180, noise: 0.4, modes: [[64, 0.65, 0.04]], delay: 0.19 }),
    ), 0.89);
  }
  if (name.startsWith('vo_') || name.startsWith('player_')) {
    const dur = name === 'vo_death' || name === 'player_death' ? 0.9 : name.endsWith('pain') ? 0.35 : 0.55;
    const f0 = (105 + v * 18) * j;
    const x = new Float32Array(Math.ceil(dur * sr));
    let ph = 0;
    for (let i = 0; i < x.length; i++) {
      const u = i / x.length;
      ph += (f0 * (1.2 - 0.45 * u) * (1 + 0.03 * Math.sin(i / sr * 31))) / sr;
      x[i] = ((ph % 1) * 2 - 1) * 0.7 + (rnd() * 2 - 1) * 0.35;
    }
    const a = lowpass(highpass(x.slice(), 450, sr), 850, sr);
    const b = lowpass(highpass(x.slice(), 1000, sr), 1500, sr);
    for (let i = 0; i < x.length; i++) {
      const u = i / x.length;
      x[i] = Math.tanh((a[i] * 2 + b[i] * 1.4) * 2) * Math.min(1, u * 18) * Math.min(1, (1 - u) * 5);
    }
    return normalize(x, 0.89);
  }
  if (name.startsWith('door_')) {
    if (name === 'door_creak' || name === 'door_open') {
      const dur = name === 'door_creak' ? 1.3 : 0.7;
      const x = new Float32Array(Math.ceil(dur * sr));
      let ph = 0;
      let f = 190 * j;
      for (let i = 0; i < x.length; i++) {
        if (i % 480 === 0) f = Math.max(90, Math.min(420, f + (rnd() - 0.5) * 55));
        ph += f / sr;
        x[i] = Math.pow(ph % 1, 8) * Math.sin(Math.PI * (i / x.length));
      }
      highpass(x, 300, sr);
      return normalize(mix(x, click(sr, rnd, 900, 0)), 0.89);
    }
    const k = name === 'door_kick' ? 1.5 : 1;
    return normalize(mix(
      burst(sr, rnd, { dur: 0.6, tau: 0.07 * k, lp: 1800, hp: 40, noise: 1.5, modes: [[82 * j, k, 0.09], [187, 0.4, 0.08]] }),
      click(sr, rnd, 1300, 0.02),
    ), 0.89);
  }
  if (name === 'glass_break') {
    const parts = [burst(sr, rnd, { dur: 0.5, attack: 0.0005, tau: 0.09, lp: 15000, hp: 1200, noise: 1.5 })];
    for (let k = 0; k < 28; k++) {
      parts.push(burst(sr, rnd, { dur: 0.12, tau: 0.004, hp: 3000, noise: 0.15, delay: rnd() ** 1.6 * 0.9, modes: [[2500 + rnd() * 7000, 0.12 + rnd() * 0.2, 0.025]] }));
    }
    return normalize(mix(...parts), 0.89);
  }
  if (name === 'body_fall') {
    return normalize(mix(
      burst(sr, rnd, { dur: 0.4, attack: 0.006, tau: 0.07, lp: 600, noise: 1.6, modes: [[62, 1, 0.08]] }),
      burst(sr, rnd, { dur: 0.4, attack: 0.01, tau: 0.06, lp: 900, noise: 0.9, delay: 0.19 }),
      click(sr, rnd, 1900, 0.24),
    ), 0.89);
  }
  if (name === 'cloth' || name === 'gear' || name === 'weapon_raise' || name === 'weapon_switch' || name.startsWith('ads_')) {
    const parts = [burst(sr, rnd, { dur: 0.28, attack: 0.05, tau: 0.07, lp: 3800 * j, hp: 600, noise: 0.8 })];
    if (name !== 'cloth') parts.push(click(sr, rnd, 2300 * j, 0.06 + rnd() * 0.08, 0.006));
    return normalize(mix(...parts), 0.89);
  }
  if (name === 'radio') {
    // PTT-Knacken, bandbegrenztes Rauschen mit Flattern, Squelch-Schwanz
    const n = Math.ceil(0.4 * sr);
    const x = new Float32Array(n);
    let am = 0.7;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      if (i % 220 === 0) am = 0.45 + rnd() * 0.55;
      const hiss = t > 0.018 && t < 0.3 ? am * 0.55 : 0;
      const tail = t >= 0.3 && t < 0.37 ? 1 : 0;
      x[i] = (rnd() * 2 - 1) * (hiss + tail);
    }
    highpass(x, 520, sr);
    highpass(x, 520, sr);
    lowpass(x, 3000 * j, sr);
    lowpass(x, 3400, sr);
    for (const [at, g] of [[0.002, 1.2], [0.372, 0.7]]) {
      const s = Math.floor(at * sr);
      for (let i = 0; i < 0.006 * sr && s + i < n; i++) x[s + i] += g * Math.sin(TAU * 1100 * (i / sr)) * Math.exp(-i / (0.0016 * sr));
    }
    for (let i = 0; i < n; i++) x[i] = Math.tanh(x[i] * 3.2) * Math.min(1, (n - i) / (0.012 * sr));
    return normalize(x, 0.89);
  }
  if (name === 'glitch') {
    const x = new Float32Array(Math.ceil(0.7 * sr));
    let hold = 0;
    for (let i = 0; i < x.length; i++) {
      if (i % (40 + v * 7) === 0) hold = rnd() * 2 - 1;
      const gate = Math.sin(i / sr * 90) > -0.4 ? 1 : 0.1;
      x[i] = (hold * 0.6 + (rnd() - 0.5) * 0.6) * gate * (1 - i / x.length);
    }
    return normalize(x, 0.89);
  }
  if (name === 'handling') {
    return normalize(lowpass(burst(sr, rnd, { dur: 0.22, attack: 0.008, tau: 0.05, lp: 150, noise: 1, modes: [[48, 0.3, 0.05]] }), 150, sr), 0.89);
  }
  if (name === 'bird') {
    const x = new Float32Array(Math.ceil(0.8 * sr));
    const base = 2600 + rnd() * 2000;
    for (let k = 0; k < 3 + (v % 3); k++) {
      const s = Math.floor((k * 0.14 + rnd() * 0.03) * sr);
      let ph = 0;
      for (let i = 0; i < 0.08 * sr && s + i < x.length; i++) {
        const u = i / (0.08 * sr);
        ph += (base * (1 + 0.25 * Math.sin(Math.PI * u))) / sr;
        x[s + i] += Math.sin(TAU * ph) * Math.sin(Math.PI * u) ** 2;
      }
    }
    return normalize(x, 0.89);
  }
  if (name === 'creak') {
    return normalize(mix(click(sr, rnd, 420 * j, 0, 0.03), click(sr, rnd, 330 * j, 0.11 + rnd() * 0.1, 0.02)), 0.89);
  }
  if (name === 'rain_tap') {
    // Ein paar Tropfen treffen Blech oder Glas, die meisten bleiben im Rauschen.
    const f = (580 + 270 * v) * j;
    return normalize(burst(sr, rnd, {
      dur: 0.12, attack: 0.0006, tau: 0.004, hp: 650, lp: 7100, noise: 0.55,
      modes: [[f, 0.17, 0.016], [f * 2.67, 0.085, 0.01]],
    }), 0.89);
  }
  if (name === 'distant') {
    return normalize(burst(sr, rnd, { dur: 1.4, attack: 0.008, tau: 0.28, lp: 450, hp: 40 }), 0.89);
  }
  // Mechanik: ein bis drei Klicks
  const f = { mag_out: 1500, mag_in: 1100, mag_stow: 700, mag_drop: 900, bolt_release: 1900, charging: 1300, slide_back: 1700, slide_release: 2100, dry_fire: 2600, fire_mode: 3000, light_click: 3600 }[name] || 1800;
  const n = { mag_in: 2, mag_drop: 3, charging: 3, slide_back: 2, bolt_release: 2 }[name] || 1;
  const parts = [];
  for (let k = 0; k < n; k++) parts.push(click(sr, rnd, f * j * (1 + k * 0.17), k * (name === 'charging' ? 0.11 : 0.055)));
  if (name === 'mag_stow' || name === 'mag_drop') parts.push(burst(sr, rnd, { dur: 0.25, tau: 0.05, lp: 900, noise: 1, modes: [[95, 0.5, 0.05]] }));
  return normalize(mix(...parts), 0.89);
}

// Vorbeifahrt: Reifenrauschen, tiefer Motor und Tonhöhenwechsel am nächsten Punkt.
function passBy(sr, rnd, heavy) {
  const n = Math.round(sr * (heavy ? 8.3 : 6.4));
  const x = new Float32Array(n);
  const base = (heavy ? 78 : 121) + rnd() * 12;
  for (let i = 0; i < n; i++) x[i] = rnd() * 2 - 1;
  lowpass(x, heavy ? 1150 : 2100, sr);
  highpass(x, 100, sr);
  let phase = 0, rumble = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, d = (u - 0.5) * 5.4;
    const distance = Math.sqrt(1 + d * d);
    phase += (TAU * base / sr) * (1 - 0.046 * d / distance + 0.007 * Math.sin(17 * u));
    rumble += (rnd() * 2 - 1 - rumble) * 0.095;
    const engine = Math.sin(phase) + 0.42 * Math.sin(2 * phase) + 0.19 * Math.sin(3 * phase);
    const fade = Math.sin(Math.PI * u);
    x[i] = (x[i] + rumble * 1.4 + (heavy ? 0.16 : 0.087) * engine) * fade * fade / distance;
  }
  return normalize(x, 0.89);
}

// Nahtlose Schleifen. Wind und Regen laufen gegeneinander versetzt.
function synthLoop(name, sr, rnd) {
  const rain = name === 'amb_rain', wind = name === 'amb_wind';
  const L = rain ? 6.83 : wind ? 5.37 : 4;
  const n = Math.floor(L * sr);
  const pad = Math.floor(0.25 * sr);
  const xf = Math.floor(0.5 * sr);
  const raw = new Float32Array(n + xf);
  for (let i = 0; i < raw.length; i++) raw[i] = rnd() * 2 - 1;
  lowpass(raw, rain ? 1750 : wind ? 750 : name === 'amb_room' ? 260 : name === 'amb_night' ? 420 : 600, sr);
  highpass(raw, rain ? 150 : 40, sr);
  if (wind) lowpass(raw, 250, sr);
  if (rain) {
    // Vereinzelte kleine Spritzer vor dem Überblenden einrechnen.
    for (let j = 0; j < L * 73; j++) {
      const start = Math.floor(rnd() * raw.length);
      const len = Math.floor((0.004 + 0.019 * rnd()) * sr);
      const gain = 0.18 + rnd() ** 3 * 1.5;
      const pitch = TAU * (460 + 1700 * rnd()) / sr;
      for (let i = 0; i < len && start + i < raw.length; i++) {
        const splash = rnd() * 2 - 1 + 0.24 * Math.sin(i * pitch * (1 + i / len * 0.17));
        raw[start + i] += splash * gain * (1 - i / len) ** 2;
      }
    }
    lowpass(raw, 4600, sr);
  }
  const body = raw.slice(0, n);
  for (let i = 0; i < xf; i++) {
    const u = i / xf;
    body[i] = raw[i] * Math.sqrt(u) + raw[n + i] * Math.sqrt(1 - u);
  }
  if (name === 'amb_night') {
    let rms = 0;
    for (let i = 0; i < n; i++) rms += body[i] * body[i];
    const a = Math.sqrt(rms / n) * 0.5;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      body[i] += a * Math.sin(TAU * 4300 * t) * Math.max(0, Math.sin(TAU * 27 * t)) * (Math.sin(TAU * 1.5 * t) > 0 ? 1 : 0);
    }
  }
  let rms = 0;
  for (let i = 0; i < n; i++) rms += body[i] * body[i];
  const g = Math.pow(10, -23 / 20) / Math.sqrt(rms / n);
  const out = new Float32Array(n + pad * 2);
  for (let i = 0; i < out.length; i++) out[i] = body[(i - pad + n) % n] * g;
  return { data: out, loopStart: pad / sr, loopLength: n / sr };
}

export function synthEntry(ctx, name, rnd, count = 4) {
  if (name === 'traffic') {
    // Die Straße liegt jenseits des Zauns. Hohe Frequenzen werden ohnehin gedämpft.
    const sr = Math.min(ctx.sampleRate, 16000);
    const buffers = [false, true].map((heavy) => toBuffer(ctx, [passBy(sr, rnd, heavy)], sr));
    return { buffers, offsets: [0, 0], synth: true };
  }
  const sr = name === 'amb_rain' || name === 'amb_wind' ? Math.min(ctx.sampleRate, 24000) : ctx.sampleRate;
  if (name.startsWith('amb_')) {
    const l = synthLoop(name, sr, rnd);
    return { buffers: [toBuffer(ctx, [l.data], sr)], offsets: [0], loop: { start: l.loopStart, length: l.loopLength }, synth: true };
  }
  const buffers = [];
  for (let v = 0; v < count; v++) buffers.push(toBuffer(ctx, [synthOne(name, v, sr, rnd)]));
  return { buffers, offsets: buffers.map(() => 0), synth: true };
}

// Raumtypen. rt = Nachhallzeit (spät), early = schneller erster Abfall (STYLE: -10 dB nach ~100 ms, -28 dB nach 400 ms).
export const ROOMS = {
  small: { rt: 0.65, early: 0.3, pre: 0.003, mix: 0.62, damp: 5200, taps: 14, tapSpan: 0.022, dur: 0.9 },
  room: { rt: 0.95, early: 0.42, pre: 0.008, mix: 0.6, damp: 4800, taps: 16, tapSpan: 0.038, dur: 1.25 },
  hall: { rt: 1.45, early: 0.7, pre: 0.016, mix: 0.52, damp: 4200, taps: 18, tapSpan: 0.07, dur: 1.8 },
  outdoor: { rt: 2.1, early: 0.5, pre: 0.03, mix: 0.7, damp: 2400, taps: 0, tapSpan: 0, dur: 2.2 },
};

// bright: Antwort für Schüsse (kaum Höhendämpfung, härtere frühe Rückwürfe)
export function makeImpulse(ctx, env, rnd, bright = false) {
  const base = ROOMS[env] || ROOMS.room;
  // In Räumen hallt ein Schuss lange nach, draußen tragen die einzelnen Echos
  const long = env === 'outdoor' ? { rt: base.rt * 1.1 } : { rt: base.rt * 1.5, early: base.early * 1.35, dur: base.dur * 1.4 };
  const p = bright ? { ...base, ...long, damp: base.damp * 1.9 } : base;
  const sr = ctx.sampleRate;
  const n = Math.floor(p.dur * sr);
  const chans = [];
  for (let c = 0; c < 2; c++) {
    const x = new Float32Array(n);
    const pre = Math.floor(p.pre * sr);
    const kLo = lpCoef(450, sr);
    const kHi = lpCoef(p.damp, sr);
    let lo = 0;
    let mid = 0;
    for (let i = pre; i < n; i++) {
      const t = (i - pre) / sr;
      const w = rnd() * 2 - 1;
      lo += kLo * (w - lo);
      mid += kHi * (w - mid);
      const env2 = (mt) => p.mix * Math.exp((-6.9 * t) / (p.early * mt)) + (1 - p.mix) * Math.exp((-6.9 * t) / (p.rt * mt));
      x[i] = (lo * 1.4 * env2(1.12) + (mid - lo) * env2(1.0) + (w - mid) * 0.35 * env2(0.55)) * Math.min(1, t / 0.006);
    }
    if (env === 'outdoor') {
      // Draußen: wenig diffuser Anteil, dafür einzelne Rückwürfe von Wänden und Waldrand
      for (let i = 0; i < n; i++) x[i] *= 0.28;
      for (const [at, g] of [[0.11, 0.9], [0.27, 1.0], [0.43, 0.7], [0.62, 0.5], [0.95, 0.3], [1.35, 0.17]]) {
        const s = Math.floor((at + (rnd() - 0.5) * 0.02 + c * 0.004) * sr);
        let sm = 0;
        const k = lpCoef((2600 - at * 1300) * (bright ? 2.2 : 1), sr);
        for (let i = 0; i < 0.07 * sr && s + i < n; i++) {
          sm += k * (rnd() * 2 - 1 - sm);
          x[s + i] += sm * g * 1.6 * Math.exp(-i / (0.016 * sr));
        }
      }
    } else {
      for (let k = 0; k < p.taps; k++) {
        const at = pre + Math.floor((0.002 + rnd() * p.tapSpan) * sr);
        const g = (rnd() < 0.5 ? -1 : 1) * (1 - (at - pre) / sr / (p.tapSpan + 0.01)) * (bright ? 4 : 2.4);
        if (at + 2 < n) {
          x[at] += g * 0.7;
          x[at + 1] += g * 0.3;
        }
      }
    }
    const fade = Math.floor(0.08 * sr);
    for (let i = 0; i < fade; i++) x[n - 1 - i] *= i / fade;
    chans.push(x);
  }
  // Einheitsenergie je Kanal, damit der Hallanteil allein über den Send gesteuert wird (normalize = false).
  for (const x of chans) {
    let e = 0;
    for (let i = 0; i < n; i++) e += x[i] * x[i];
    const g = 1 / Math.sqrt(e);
    for (let i = 0; i < n; i++) x[i] *= g;
  }
  return toBuffer(ctx, chans);
}

// Rosa Rauschen (Paul-Kellet-Näherung), RMS auf rmsDb.
export function makePinkNoise(ctx, seconds, rmsDb, rnd) {
  const n = Math.floor(seconds * ctx.sampleRate);
  const x = new Float32Array(n);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const w = rnd() * 2 - 1;
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    x[i] = b0 + b1 + b2 + w * 0.1848;
    sum += x[i] * x[i];
  }
  const g = Math.pow(10, rmsDb / 20) / Math.sqrt(sum / n);
  for (let i = 0; i < n; i++) x[i] *= g;
  return toBuffer(ctx, [x]);
}
