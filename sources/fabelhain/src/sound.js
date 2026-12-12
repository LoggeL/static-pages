// The six regions and title share a tonal centre so interface cues can ring across
// scene changes. Chord rows are bass / broken-chord notes, in MIDI pitches.
// Zeroes in the lead line leave space for battle sounds and the room decay.
const scores = [
  {
    // Smaragdforst, two groups of three
    eighth: 0.315,
    pluck: [1, 3, 4, 2, 4, 5],
    chords: [
      [50, 57, 62, 64, 66, 69],
      [49, 52, 57, 61, 64, 69],
      [47, 54, 57, 62, 66, 69],
      [43, 50, 59, 62, 66, 69],
      [40, 52, 55, 59, 62, 66],
      [42, 54, 57, 62, 66, 69],
      [43, 50, 55, 59, 62, 69],
      [45, 52, 57, 62, 64, 69],
    ],
    melody: [
      [0, 0, 69, 74, 0, 76],
      [73, 0, 0, 0, 69, 0],
      [71, 0, 74, 78, 0, 0],
      [76, 0, 74, 0, 0, 0],
      [0, 0, 67, 71, 0, 74],
      [69, 0, 66, 0, 0, 0],
      [67, 0, 69, 71, 0, 0],
      [69, 0, 0, 0, 0, 0],
    ],
  },
  {
    // Glutklippen, minor with open fifths
    eighth: 0.37,
    pluck: [1, 2, 4, 0, 3, 1, 5, 0],
    chords: [
      [38, 50, 53, 57, 62, 65],
      [46, 53, 57, 62, 65, 69],
      [41, 53, 57, 60, 65, 69],
      [48, 55, 60, 62, 64, 67],
      [43, 50, 55, 58, 62, 65],
      [38, 50, 53, 57, 62, 65],
      [46, 53, 58, 62, 65, 69],
      [45, 52, 57, 61, 64, 69],
    ],
    melody: [
      [62, 0, 0, 65, 64, 0, 62, 0],
      [0, 0, 57, 0, 60, 62, 0, 0],
      [0, 0, 0, 65, 69, 0, 0, 0],
      [67, 0, 64, 0, 0, 0, 0, 0],
      [0, 0, 62, 65, 70, 0, 69, 67],
      [65, 0, 0, 0, 62, 0, 0, 0],
      [58, 0, 0, 62, 65, 0, 0, 0],
      [64, 0, 0, 61, 57, 0, 0, 0],
    ],
  },
  {
    // Mondgarten, suspended harmonies and high chimes
    eighth: 0.425,
    pluck: [2, 0, 4, 5, 0, 3, 0, 1],
    chords: [
      [38, 50, 57, 61, 64, 66],
      [40, 52, 56, 59, 64, 66],
      [42, 54, 57, 61, 64, 68],
      [45, 52, 56, 59, 61, 64],
      [47, 54, 57, 61, 62, 66],
      [45, 52, 56, 59, 64, 68],
      [40, 52, 56, 59, 64, 66],
      [38, 50, 57, 61, 64, 66],
    ],
    melody: [
      [0, 0, 78, 0, 0, 76, 73, 0],
      [0, 0, 71, 0, 0, 0, 0, 0],
      [0, 73, 0, 0, 76, 0, 80, 0],
      [0, 0, 0, 76, 0, 0, 0, 0],
      [0, 0, 74, 78, 0, 0, 0, 0],
      [76, 0, 0, 73, 0, 0, 0, 0],
      [0, 0, 68, 71, 0, 0, 76, 0],
      [74, 0, 0, 0, 0, 0, 0, 0],
    ],
  },
  {
    // Gezeitengrotte: each wave has an outgoing and a returning figure.
    eighth: 0.345,
    pluck: [1, 3, 5, 0, 4, 2],
    chords: [
      [38, 50, 57, 60, 64, 65],
      [43, 50, 55, 59, 62, 69],
      [48, 55, 60, 62, 64, 67],
      [41, 53, 57, 60, 64, 67],
      [38, 50, 53, 57, 62, 69],
      [45, 52, 57, 60, 64, 67],
      [43, 50, 55, 59, 62, 64],
      [38, 50, 57, 62, 64, 69],
    ],
    melody: [
      [0, 64, 65, 69, 0, 0],
      [0, 0, 71, 67, 0, 62],
      [64, 0, 0, 67, 0, 0],
      [0, 0, 69, 72, 0, 0],
      [74, 0, 72, 69, 0, 0],
      [0, 67, 69, 64, 0, 0],
      [0, 62, 64, 67, 0, 64],
      [62, 0, 0, 0, 0, 0],
    ],
  },
  {
    // Gewittergrat: a quick, syncopated 3 + 3 + 2 over open strings.
    eighth: 0.262,
    pluck: [1, 4, 0, 2, 5, 0, 3, 4],
    chords: [
      [38, 50, 57, 62, 66, 69],
      [48, 55, 60, 64, 67, 71],
      [43, 50, 55, 59, 62, 67],
      [38, 50, 57, 62, 64, 69],
      [40, 52, 55, 59, 62, 67],
      [48, 55, 60, 62, 64, 67],
      [43, 50, 55, 59, 62, 69],
      [45, 52, 57, 61, 64, 67],
    ],
    melody: [
      [69, 0, 66, 74, 0, 0, 0, 0],
      [0, 72, 0, 67, 0, 71, 0, 0],
      [67, 0, 0, 62, 0, 0, 64, 67],
      [69, 0, 0, 0, 0, 0, 0, 0],
      [71, 0, 0, 74, 0, 71, 67, 0],
      [0, 0, 0, 64, 0, 67, 72, 0],
      [71, 0, 0, 69, 0, 67, 62, 0],
      [64, 0, 0, 61, 0, 0, 0, 0],
    ],
  },
  {
    // Kristallkluft: widely spaced glass notes over a descending bass.
    eighth: 0.38,
    pluck: [1, 0, 3, 5, 0, 4, 0, 2],
    chords: [
      [50, 57, 62, 65, 69, 76],
      [48, 55, 60, 64, 67, 74],
      [46, 53, 58, 62, 65, 69],
      [45, 52, 57, 61, 64, 69],
      [43, 50, 55, 58, 62, 69],
      [41, 53, 57, 60, 65, 72],
      [40, 52, 55, 58, 62, 67],
      [45, 52, 57, 61, 64, 69],
    ],
    melody: [
      [0, 0, 69, 0, 77, 0, 76, 0],
      [0, 74, 0, 0, 72, 0, 0, 0],
      [70, 0, 0, 0, 0, 74, 0, 0],
      [73, 0, 0, 0, 69, 0, 0, 0],
      [67, 0, 70, 0, 74, 0, 0, 0],
      [0, 0, 0, 72, 0, 69, 0, 0],
      [0, 64, 0, 67, 70, 0, 0, 0],
      [0, 69, 0, 64, 61, 0, 0, 0],
    ],
  },
];

// Twelve bars of 6/8. The opening flute call returns above the strings after
// a quieter horn response, then the last two notes lead back to the first D.
const menu = scores.length;
const title = [
  // Bass, four harp notes, then one lead pitch per eighth note (0 = sustain).
  [
    [38, 50, 57, 64, 66],
    [74, 0, 69, 76, 78, 0],
  ],
  [
    [37, 52, 57, 61, 64],
    [76, 0, 0, 73, 0, 69],
  ],
  [
    [35, 54, 57, 62, 66],
    [71, 0, 73, 74, 0, 78],
  ],
  [
    [43, 50, 59, 62, 66],
    [76, 0, 74, 0, 0, 0],
  ],
  [
    [40, 52, 55, 59, 62],
    [67, 0, 64, 71, 0, 0],
  ],
  [
    [42, 50, 57, 62, 66],
    [69, 0, 66, 64, 0, 62],
  ],
  [
    [43, 50, 55, 59, 64],
    [67, 0, 69, 71, 0, 74],
  ],
  [
    [45, 52, 57, 62, 64],
    [76, 0, 0, 0, 69, 73],
  ],
  [
    [43, 50, 59, 62, 66],
    [74, 0, 69, 76, 78, 0],
  ],
  [
    [35, 54, 57, 62, 66],
    [81, 0, 0, 78, 0, 74],
  ],
  [
    [36, 48, 55, 62, 64],
    [79, 0, 76, 74, 0, 0],
  ],
  [
    [45, 52, 57, 61, 64],
    [69, 0, 0, 0, 71, 73],
  ],
];

// Boss signatures use encounter order, not the elements of regular attacks.
// The first four scale intervals also form the herald's call on the downbeat.
const bosses = [
  { beat: 0.228, bass: [38, 41, 43, 36, 38, 43, 46, 45], call: [0, 7, 5, 3] },
  { beat: 0.207, bass: [38, 39, 38, 45, 46, 43, 39, 45], call: [0, 1, 7, 6] },
  { beat: 0.246, bass: [38, 46, 41, 36, 38, 43, 40, 45], call: [12, 7, 14, 12] },
  { beat: 0.234, bass: [38, 36, 43, 45, 38, 41, 36, 45], call: [7, 12, 10, 5] },
  { beat: 0.196, bass: [38, 38, 36, 43, 46, 41, 43, 45], call: [7, 12, 7, 14] },
  { beat: 0.219, bass: [38, 46, 43, 45, 41, 36, 39, 45], call: [12, 10, 7, 0] },
];
const fxLimits = { attack: 0.078, hit: 0.085, spell: 0.15, heal: 0.21, death: 0.16 };
const cueLimits = {
  bossIntro: 0.74,
  phase: 0.44,
  hazard: 0.245,
  impact: 0.18,
  bossDown: 0.85,
  forge: 0.23,
  uiTest: 0.135,
  sfxTest: 0.215,
};
const uiCues = new Set([
  'uiTest',
  'click',
  'select',
  'move',
  'buy',
  'sell',
  'roll',
  'xp',
  'level',
  'merge',
  'relic',
  'loot',
  'equip',
  'forge',
  'lock',
  'error',
]);
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const volume = (v, old) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : old);
const random = (lo, hi) => lo + Math.random() * (hi - lo);
const zero = 0.00001;

function orchestra() {
  let ctx, bus, noise, waves, timer, sleepTimer;
  let music = 0.2,
    sfx = 0.65,
    ui = sfx,
    area = 0,
    combat = false,
    boss = false,
    phase = 0,
    hidden = false;
  let step = 0,
    beatTime = 0,
    density = 0,
    lastFx = 0;
  const last = new Map(),
    voices = new Set();

  function gain(dest, value = 1) {
    const node = ctx.createGain();
    node.gain.value = value;
    node.connect(dest);
    return node;
  }
  function smooth(node, val, duration = 0.012) {
    const p = node.gain,
      t = ctx.currentTime;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(val, t, duration);
  }
  // Stereo early reflections and a diffuse tail, synthesized once on unlock.
  function room(dest, length, amount) {
    const conv = ctx.createConvolver(),
      rate = ctx.sampleRate;
    const impulse = ctx.createBuffer(2, Math.ceil(length * rate), rate);
    for (let i = 0; i < 2; i++) {
      const data = impulse.getChannelData(i);
      for (let j = Math.round(0.026 * rate); j < data.length; j++) {
        data[j] = random(-1, 1) * Math.exp((-6 * j) / data.length) * Math.sqrt(26 / data.length);
      }
    }
    conv.normalize = false;
    conv.buffer = impulse;
    conv.connect(gain(dest, amount));
    const input = gain(dest),
      filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 4700;
    input.connect(filter);
    filter.connect(conv);
    return input;
  }
  function setup() {
    const output = gain(ctx.destination, 0.95);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 9;
    limiter.ratio.value = 7;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.155;
    limiter.connect(output);
    const gate = gain(limiter, 0),
      mix = gain(gate, music),
      effects = gain(gate, sfx),
      panel = gain(gate, ui),
      duck = gain(mix);
    bus = {
      gate,
      mix,
      effects,
      panel,
      duck,
      orch: room(duck, 1.58, 0.29),
      fx: room(effects, 0.48, 0.15),
      controls: room(panel, 0.36, 0.13),
    };
    bus.score = gain(bus.orch, combat && boss ? 1.32 : 1);
    bus.skirmish = gain(bus.fx);
    noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 1.6), ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = random(-1, 1);
    // Relative partial strengths, no samples or network access.
    const wave = (a) => ctx.createPeriodicWave(new Float32Array(a.length), Float32Array.from(a));
    waves = {
      reed: wave([0, 1, 0.25, 0.13, 0.048, 0.03, 0.018]),
      string: wave([0, 1, 0.44, 0.28, 0.1, 0.05, 0.024, 0.021, 0.01]),
      flute: wave([0, 1, 0.11, 0.08, 0.019, 0.016]),
      wood: wave([0, 1, 0.037, 0.19, 0, 0.052]),
      horn: wave([0, 1, 0.61, 0.41, 0.42, 0.3, 0.2, 0.08, 0.02]),
      cello: wave([0, 1, 0.58, 0.35, 0.18, 0.22, 0.18, 0.06, 0.04, 0.011, 0.022]),
    };
  }
  function outputFor(dest, pan) {
    if (!pan || !ctx.createStereoPanner) return dest;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(dest);
    return p;
  }
  // Envelopes end at silence. The node naturally expires once its source stops.
  function fire(source, node, dest, t, len, level, attack, pan, hold = 0, offset) {
    const amp = gain(outputFor(dest, pan), 0),
      env = amp.gain;
    env.setValueAtTime(0, t);
    env.linearRampToValueAtTime(level, t + attack);
    if (hold) env.linearRampToValueAtTime(level * 0.84, t + attack + hold);
    const body = t + attack + hold;
    env.exponentialRampToValueAtTime(level * 0.09, body + (t + len - body) * 0.72);
    env.exponentialRampToValueAtTime(zero, t + len);
    node.connect(amp);
    voices.add(source);
    source.onended = () => voices.delete(source);
    if (offset === undefined) source.start(t);
    else source.start(t, offset);
    source.stop(t + len + 0.01);
  }
  function tone(dest, t, shape, pitch, len, level, end = pitch, attack = 0.006, pan = 0, hold = 0) {
    const source = ctx.createOscillator();
    if (waves[shape]) source.setPeriodicWave(waves[shape]);
    else source.type = shape;
    source.frequency.setValueAtTime(pitch, t);
    if (pitch !== end) source.frequency.exponentialRampToValueAtTime(end, t + len * 0.85);
    if (shape === 'flute' && len > 0.3) {
      // A slight human breath and a vibrato that comes in late.
      source.detune.setValueAtTime(-7, t);
      source.detune.linearRampToValueAtTime(0, t + 0.09);
      for (let i = 0.2, d = 5; i < len; i += 0.092, d = -d) source.detune.linearRampToValueAtTime(d, t + i);
    }
    fire(source, source, dest, t, len, level, attack, pan, hold);
  }
  function breath(dest, t, pitch, end, len, level, attack = 0.006, q = 0.7, pan = 0) {
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    source.buffer = noise;
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(pitch, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + len);
    source.connect(filter);
    fire(source, filter, dest, t, len, level, attack, pan, 0, random(0, 0.35));
  }
  function bell(dest, t, n, len, level, pan = 0) {
    const f = hz(n);
    tone(dest, t, 'sine', f, len, level, f, 0.006, pan);
    tone(dest, t, 'sine', f * 2.013, len * 0.45, 0.22 * level, f * 2.005, 0.004, pan);
    tone(dest, t, 'sine', f * 3.97, len * 0.19, 0.085 * level, f * 3.9, 0.003, pan);
  }
  function drum(dest, t, from, level) {
    tone(dest, t, 'wood', from, 0.32, level, from * 0.33, 0.004);
    breath(dest, t, 980, 240, 0.115, level * 0.74);
  }

  function deepDrum(dest, t, level, high = false, pan = 0) {
    // Skin attack and two independently decaying resonances. The upper one
    // keeps the pulse audible even on a phone speaker without deep bass.
    const f = high ? 139 : 83;
    tone(dest, t, 'wood', f * 1.34, 0.27, level * 0.81, f, 0.003, pan);
    tone(dest, t + 0.005, 'sine', f * 0.87, high ? 0.31 : 0.52, level * 0.91, f * 0.74, 0.008, pan);
    breath(dest, t, high ? 1640 : 970, 230, 0.136, level * 0.78, 0.002, 0.8, pan);
  }
  function glass(dest, t, note, level, pan = 0) {
    const f = hz(note);
    tone(dest, t, 'sine', f, 1.1, level, f, 0.008, pan);
    tone(dest, t + 0.004, 'sine', f * 2.71, 0.47, 0.24 * level, f * 2.7, 0.004, pan);
    tone(dest, t + 0.175, 'sine', f * 0.998, 0.88, 0.26 * level, f, 0.023, -pan);
  }
  function bossBeat(t) {
    const score = bosses[area],
      dest = bus.score;
    const bar = Math.floor(step / 8),
      i = step % 8;
    const root = score.bass[bar % 8],
      minor = [38, 40, 43].includes(root);
    const dt = score.beat * (1 - 0.067 * phase);
    const accent = i === 0 || i === 3 || i === 6;

    if (!i) {
      const base = hz(root),
        span = dt * 8;
      tone(dest, t, 'cello', base, span * 1.1, 0.136, base * 0.998, 0.026, -0.07, span * 0.42);
      tone(dest, t, 'sine', base / 2, span, 0.089, base / 2, 0.04, 0, span * 0.3);
      for (const [interval, pan] of [
        [7, -0.36],
        [minor ? 15 : 16, 0.34],
      ]) {
        const f = hz(root + interval);
        tone(dest, t, 'string', f * 0.998, span * 1.22, 0.052, f * 1.002, 0.12, pan, span * 0.54);
      }
    }

    // Pulsing low strings and antiphonal horn calls. The second phase adds
    // octave upstrokes and a two-stroke fill that signals the next bar.
    const pattern = [0, 7, 12, 0, 7, minor ? 15 : 16, 12, 7];
    const pulse = hz(root + pattern[i]);
    tone(dest, t, 'cello', pulse, dt * 1.47, accent ? 0.125 : 0.077, pulse, 0.014, i % 2 ? 0.14 : -0.14);
    if (phase && (accent || i === 5)) {
      tone(dest, t + dt / 2, 'string', pulse * 2, dt, 0.069, pulse * 2, 0.016, 0.19);
    }
    if (!(bar % 2) && (i === 0 || i === 3 || i === 4 || i === 6)) {
      const index = i === 0 ? 0 : i === 3 ? 1 : i === 4 ? 2 : 3;
      const note = root + 12 + score.call[index],
        f = hz(note);
      const len = (i === 0 ? 3.6 : i === 3 ? 1.42 : 2.5) * dt;
      tone(dest, t, 'horn', f * 0.99, len, 0.094, f, 0.045, -0.21, len * 0.34);
      tone(dest, t + 0.009, 'reed', f * 1.004, len, 0.058, f * 1.001, 0.038, 0.22, len * 0.29);
    } else if (bar % 2 && (i === 0 || i === 4 || (phase && i === 6))) {
      const note = root + (i === 0 ? 19 : i === 4 ? 24 : 26);
      if (area === 2 || area === 5) glass(dest, t, note, 0.074, 0.33);
      else {
        const f = hz(note);
        tone(dest, t, area === 3 ? 'flute' : 'string', f, dt * 3.3, 0.068, f, 0.058, 0.3, dt * 0.7);
      }
    }
    if (i === 0 || i === 4) deepDrum(dest, t, i ? 0.122 : 0.162);
    if (i === 3 || i === 6) deepDrum(dest, t, i === 3 ? 0.082 : 0.1, true, i === 3 ? -0.25 : 0.25);
    if (i % 2 === 1) breath(dest, t, 3400, 1130, 0.14, 0.042, 0.005, 1.26, 0.15);
    if (i === 7 && (phase || bar % 2)) {
      deepDrum(dest, t, 0.077, true, 0.2);
      if (phase) deepDrum(dest, t + dt / 2, 0.091, true, -0.25);
    }
    step++;
    beatTime += dt;
  }
  function menuBeat(t) {
    const dt = 0.3,
      bar = Math.floor(step / 6) % title.length,
      i = step % 6;
    const [chord, line] = title[bar],
      dest = bus.score;
    const middle = bar >= 4 && bar < 8,
      reprise = bar >= 8 && bar < 11;
    if (!i) {
      const bass = hz(chord[0]);
      tone(dest, t, 'cello', bass, 2.26, 0.135, bass, 0.08, -0.07, 0.81);
      tone(dest, t, 'sine', bass * 2, 1.65, 0.063, bass * 2, 0.022, 0.04, 0.17);
      for (const [k, pan] of [
        [2, -0.42],
        [3, 0.44],
        [4, -0.21],
      ]) {
        const f = hz(chord[k]);
        tone(dest, t, 'string', f * 0.998, 2.27, reprise ? 0.067 : 0.047, f * 1.002, 0.31, pan, 0.71);
      }
      if (reprise) deepDrum(dest, t, 0.055);
      if (bar === 3 || bar === 7) breath(dest, t + 0.68, 390, 1680, 1.22, 0.033, 0.69, 0.81, -0.38);
    }

    // Alternate harp hands in the gaps between phrases. Chimes answer the
    // quieter middle section before the flute returns an octave above the horn.
    const pick = (middle ? [1, 3, 4, 2, 3, 0] : [1, 2, 4, 3, 2, 4])[i];
    if (pick) {
      const f = hz(chord[pick]),
        pan = i % 2 ? 0.31 : -0.32;
      tone(dest, t, 'wood', f * 1.002, 0.94, i % 3 ? 0.071 : 0.102, f, 0.009, pan);
      tone(dest, t, 'sine', f * 2, 0.35, 0.025, f * 1.995, 0.006, pan);
    }
    if ((middle && i === 4) || (bar === 3 && i === 5)) glass(dest, t, chord[4] + 12, 0.054, -0.42);
    if ((bar === 0 || bar === 8) && !i) bell(dest, t, 74, 1.54, 0.073, -0.24);
    const n = line[i];
    if (n) {
      const next = line.slice(i + 1).findIndex(Boolean);
      const beats = next === -1 ? Math.min(6 - i, 3.4) : next + 1;
      const len = dt * (beats + 0.55),
        f = hz(n);
      tone(
        dest,
        t + 0.016,
        middle ? 'horn' : 'flute',
        f,
        len,
        middle ? 0.092 : 0.103,
        f,
        0.058,
        0.17,
        beats * dt * 0.51
      );
      if (reprise) tone(dest, t, 'horn', f / 2, len, 0.068, f / 2, 0.079, -0.23, beats * dt * 0.42);
    }
    step++;
    beatTime += dt;
  }
  function scoreNote(t) {
    if (area === menu) return menuBeat(t);
    if (combat && boss) return bossBeat(t);
    const song = scores[area],
      meter = song.pluck.length;
    const bar = Math.floor(step / meter),
      i = step % meter;
    const row = bar % 8,
      phrase = Math.floor(bar / 8) % 4;
    const dt = song.eighth * (combat ? 0.76 : 1);
    const chord = song.chords[row],
      dest = bus.score;
    if (i === 0) {
      const f = hz(chord[0]),
        sustain = meter * dt;
      tone(dest, t, 'reed', f, sustain * 1.22, 0.119, f, 0.061, -0.035, sustain * 0.3);
      for (const [j, pan] of [
        [1, -0.38],
        [3, 0.41],
        [4, 0.15],
      ]) {
        const note = hz(chord[j]);
        const length = sustain * 1.36;
        tone(dest, t, 'string', note * 0.998, length, 0.043, note * 1.001, 0.25, pan, sustain * 0.38);
        tone(dest, t, 'flute', note * 1.002, length, 0.032, note * 0.999, 0.26, -pan, sustain * 0.39);
      }
      if (area === 3) {
        breath(dest, t, 340, 1120, 1.06, 0.041, 0.57, 0.85, -0.48);
        breath(dest, t + sustain * 0.42, 1120, 250, 1.12, 0.034, 0.33, 0.85, 0.48);
      }
      if (area === 4 && row % 4 === 3) {
        breath(dest, t, 166, 68, 1.22, 0.186, 0.18, 0.8);
        tone(dest, t + 0.17, 'cello', 75, 0.99, 0.051, 42, 0.12);
      }
      if (area === 5) tone(dest, t, 'cello', f * 0.5, sustain, 0.084, f * 0.5, 0.091, 0, sustain * 0.42);
    }
    let j = song.pluck[phrase === 2 ? meter - 1 - i : i];
    if (combat && !j) j = 1;
    if (j && !(phrase === 3 && i % 2 && !combat)) {
      const n = chord[j] + (phrase === 1 && i === meter - 2 ? 12 : 0),
        pan = Math.sin(step * 0.85) * 0.31;
      if (area === 2 && !combat) bell(dest, t, n, dt * 4, 0.081, pan);
      else if (area === 5) glass(dest, t, n, 0.082, pan);
      else {
        const f = hz(n);
        tone(
          dest,
          t,
          area === 1 ? 'reed' : area === 4 ? 'string' : 'wood',
          f * 1.003,
          dt * (combat ? 1.95 : 3.2),
          0.107,
          f,
          0.006,
          pan
        );
        tone(dest, t, 'sine', f * 2, dt * 0.95, 0.029, f * 1.99, 0.003, pan);
        if (area === 3 && i === 2) {
          tone(dest, t + dt, 'sine', f * 0.88, 0.31, 0.04, f * 1.04, 0.013, -0.51);
          tone(dest, t + dt * 1.55, 'sine', f * 1.72, 0.26, 0.027, f * 2.05, 0.013, 0.47);
        }
      }
    }
    if (combat) {
      if (!i || i === meter / 2) drum(dest, t, i === 0 ? 153 : 197, i === 0 ? 0.127 : 0.072);
      if (i % 2) breath(dest, t, area === 1 ? 1450 : 3500, 1040, 0.1, 0.035, 0.01, 1.4);
      if (area === 4 && (i === 3 || i === 6)) drum(dest, t, 242, 0.077);
    } else {
      const n = song.melody[row][i];
      if (n && phrase % 2 === 0) {
        const next = song.melody[row].slice(i + 1).findIndex(Boolean);
        const length = dt * (next < 0 ? Math.min(meter + 1 - i, 3.8) : next + 1.35);
        const f = hz(n);
        if (phrase === 2 || area === 2) bell(dest, t, n, 1.6, 0.083, 0.3);
        else
          tone(
            dest,
            t,
            area === 1 || area === 4 ? 'reed' : 'flute',
            f,
            length,
            0.087,
            f,
            0.094,
            0.22,
            length * 0.39
          );
      } else if (phrase === 1 && i === meter / 2 && row % 2 === 0) {
        bell(dest, t, chord[3] + 12, dt * 5, 0.059, 0.36);
      }
      if (i === meter - 1 && row % 3 === 0) breath(dest, t, 730, 270, 0.79, 0.026, 0.29, 1.3, -0.56);
    }
    step++;
    beatTime += dt;
  }
  function schedule() {
    if (!ctx || !music || hidden || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    if (beatTime < t) beatTime = t + 0.025; // no burst after a blocked main thread
    while (beatTime < t + 0.21) scoreNote(beatTime);
  }
  function sync() {
    if (!ctx || !bus) return;
    const quiet = hidden || !(sfx || ui || music);
    clearTimeout(sleepTimer);
    smooth(bus.gate, quiet ? 0 : 1);
    smooth(bus.mix, music);
    smooth(bus.effects, sfx);
    smooth(bus.panel, ui);
    if (!music || quiet) {
      clearInterval(timer);
      timer = null;
    }
    if (quiet) {
      // Some engines report "suspended" until after the gesture callback.
      sleepTimer = setTimeout(() => {
        if (!ctx || !bus || (!hidden && (sfx || ui || music)) || ctx.state === 'closed') return;
        for (const v of voices) {
          try {
            v.stop();
          } catch {}
        }
        voices.clear();
        last.clear();
        density = 0;
        beatTime = 0;
        if (ctx.state !== 'suspended') ctx.suspend().catch(() => {});
      }, 95);
      return;
    }
    if (ctx.state !== 'running')
      ctx
        .resume()
        .then(schedule)
        .catch(() => {});
    if (music && !timer) {
      schedule();
      timer = setInterval(schedule, 84);
    }
  }
  function visibility(e) {
    hidden = e.type === 'pagehide' || !!globalThis.document?.hidden;
    sync();
  }
  function unlock() {
    const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Context) return;
    try {
      if (!ctx || ctx.state === 'closed') {
        clearInterval(timer);
        timer = null;
        voices.clear();
        last.clear();
        density = 0;
        beatTime = 0;
        lastFx = 0;
        ctx = new Context();
        setup();
        globalThis.document?.addEventListener('visibilitychange', visibility);
        globalThis.addEventListener?.('pagehide', visibility);
        globalThis.addEventListener?.('pageshow', visibility);
        hidden = !!globalThis.document?.hidden;
        sync();
      } else if (ctx.state !== 'running' && !hidden && (sfx || ui || music)) sync();
    } catch {
      ctx?.close?.().catch(() => {});
      ctx = null;
      bus = null;
    }
  }
  function configure(opts = {}) {
    sfx = volume(opts?.sfx, sfx);
    // Older settings carry one effects slider for both categories.
    ui = volume(opts?.ui, Number.isFinite(opts?.sfx) ? sfx : ui);
    music = volume(opts?.music, music);
    sync();
  }
  function scene(biomeIndex = 0, fighting = false, final = false) {
    const next = Number.isInteger(biomeIndex) && biomeIndex >= 0 && biomeIndex <= menu ? biomeIndex : 0;
    if (next === menu) fighting = final = false;
    const changed = area !== next || (combat && boss) !== !!(fighting && final);
    area = next;
    combat = !!fighting;
    boss = !!final;
    if (changed) {
      phase = 0;
      step = 0;
      beatTime = 0;
      if (ctx && bus && ctx.state !== 'closed') {
        // Already scheduled notes fade on their own bus. Never restart a
        // passage when an ordinary UI update repeats the same scene.
        smooth(bus.score, 0, 0.075);
        bus.score = gain(bus.orch, combat && boss ? 1.32 : 1);
        schedule();
      }
    }
  }
  function play(name, elementId = 0) {
    if (name === 'start' && boss) {
      name = 'bossIntro';
      elementId = area;
    }
    // Phase changes affect the score even when effects alone are disabled.
    if (name === 'phase' && combat && boss) phase = 1;
    // Permit a cue in the gesture that resumes the context. currentTime
    // remains stationary while suspended, so it is still heard on resume.
    const control = uiCues.has(name);
    if (!ctx || !bus || !(control ? ui : sfx) || hidden || ctx.state === 'closed') return;
    const t = ctx.currentTime + 0.006;
    const limit = fxLimits[name];
    if (t - (last.get(name) ?? -1) < (limit || cueLimits[name] || 0.04)) return;
    last.set(name, t);
    let scale = 1;
    if (limit) {
      density *= Math.exp((lastFx - t) / 0.21);
      scale = 1 / Math.sqrt(1 + density * (name === 'spell' ? 0.19 : 0.42));
      if (combat && boss) scale *= 0.75;
      density += name === 'spell' ? 2 : 1;
      lastFx = t;
    }
    const e = Number.isInteger(elementId) && elementId >= 0 && elementId < 6 ? elementId : 0;
    const dest = control ? bus.controls : limit ? bus.skirmish : bus.fx;
    const sing = (a, b, len, v, dt = 0, shape = 'sine', rise = 0.005, pan = 0) =>
      tone(dest, t + dt, shape, a, len, v * scale, b, rise, pan);
    const air = (a, b, len, v, dt = 0, rise = 0.004, q = 0.8, pan = 0) =>
      breath(dest, t + dt, a, b, len, v * scale, rise, q, pan);
    const ping = (n, dt = 0, v = 0.088, len = 0.46, pan = 0) => bell(dest, t + dt, n, len, v * scale, pan);
    const thud = (from, v, dt = 0) => drum(dest, t + dt, from, v * scale);
    const motif = (notes, spacing, level = 0.09, len = 0.57, offset = 0) => {
      notes.forEach((n, i) => ping(n, offset + i * spacing, level, len, ((i % 3) - 1) * 0.16));
    };
    const tap = (f, v = 0.104) => {
      sing(f, f * 0.6, 0.085, v, 0, 'wood', 0.002);
      air(1740, 650, 0.055, 0.073);
    };
    const duck = (duration, target = 0.27) => {
      smooth(bus.duck, target, 0.046);
      bus.duck.gain.setTargetAtTime(1, t + duration, 0.25);
    };
    const spotlight = (duration, target) => {
      duck(duration, target);
      smooth(bus.skirmish, 0.42, 0.016);
      bus.skirmish.gain.setTargetAtTime(1, t + duration, 0.125);
    };
    // A boss has a consistent sonic texture at its entrance, phase change
    // and impact. Keep the impact short so the next tell is easy to hear.
    const signature = (power, offset = 0) => {
      switch (e) {
        case 0:
          [187, 131, 262].forEach((f, i) =>
            sing(f * 1.21, f * 0.94, 0.18, 0.11 * power, offset + i * 0.042, 'wood', 0.003, i * 0.21 - 0.21)
          );
          air(2020, 490, 0.36, 0.156 * power, offset, 0.071);
          break;
        case 1:
          air(380, 1470, 0.38, 0.21 * power, offset, 0.047, 0.49);
          sing(235, 72, 0.45, 0.112 * power, offset, 'horn', 0.031);
          break;
        case 2:
          [81, 76, 86].forEach((n, i) => ping(n, offset + i * 0.049, 0.068 * power, 0.62, 0.4 - i * 0.4));
          sing(589, 292, 0.41, 0.058 * power, offset, 'flute', 0.063);
          break;
        case 3:
          air(271, 1705, 0.42, 0.156 * power, offset, 0.071, 0.54);
          [209, 328, 494, 586].forEach((f, i) =>
            sing(f * 0.7, f * 1.3, 0.168, 0.087 * power, offset + i * 0.069, 'sine', 0.014, i * 0.23 - 0.36)
          );
          break;
        case 4:
          for (const i of [0, 1, 2]) {
            air(3120, 405, 0.083, 0.145 * power, offset + 0.045 * i, 0.002, 0.62, i * 0.26 - 0.26);
            sing(847 - i * 90, 163, 0.089, 0.06 * power, offset + 0.045 * i, 'reed', 0.002);
          }
          air(230, 97, 0.46, 0.245 * power, offset + 0.048, 0.036);
          break;
        case 5:
          [57, 69, 76].forEach((n, i) =>
            glass(dest, t + offset + i * 0.052, n, 0.069 * power, i * 0.28 - 0.28)
          );
          air(856, 174, 0.32, 0.19 * power, offset, 0.004, 0.83);
          break;
      }
    };
    switch (name) {
      case 'uiTest':
        tap(546, 0.083);
        motif([74, 81], 0.061, 0.083, 0.258);
        break;
      case 'sfxTest':
        air(550, 2080, 0.131, 0.088, 0, 0.055);
        thud(223, 0.102, 0.072);
        sing(305, 189, 0.201, 0.059, 0.083, 'horn', 0.016);
        break;
      case 'click':
        tap(625);
        break;
      case 'select': {
        const f = [465, 590, 440, 650, 385, 335][e] * random(0.96, 1.04);
        sing(f * 0.78, f * 1.24, 0.104, 0.082, 0, 'flute');
        sing(f * 1.12, f * 0.96, 0.123, 0.052, 0.066, 'flute');
        break;
      }
      case 'move':
        tap(305, 0.145);
        sing(427, 380, 0.112, 0.051, 0.041, 'wood');
        break;
      case 'buy':
        tap(365, 0.069);
        motif([81, 86], 0.063, 0.09, 0.38);
        break;
      case 'sell':
        motif([81, 76, 69], 0.048, 0.081, 0.29);
        air(1340, 710, 0.18, 0.065);
        break;
      case 'roll':
        air(530, 3280, 0.225, 0.129, 0, 0.057);
        [410, 532, 648, 754].forEach((f, i) => sing(f, f * 0.72, 0.068, 0.084, 0.043 * i, 'wood'));
        break;
      case 'xp':
        motif([69, 76], 0.064, 0.078, 0.38);
        break;
      case 'level':
        thud(220, 0.145);
        motif([62, 69, 74, 78, 81], 0.084, 0.108, 0.82);
        break;
      case 'merge':
        duck(0.52);
        air(380, 2670, 0.52, 0.131, 0, 0.28);
        sing(151, 437, 0.41, 0.043, 0, 'flute', 0.12);
        motif([62, 69, 76, 78, 81, 86], 0.063, 0.098, 0.97);
        thud(177, 0.14, 0.324);
        [50, 57, 62, 66].forEach((n) => sing(hz(n), hz(n), 1.27, 0.063, 0.335, 'reed', 0.052));
        break;
      case 'relic':
        air(880, 3310, 0.4, 0.086, 0, 0.14);
        motif([74, 78, 81, 88, 86], 0.085, 0.087, 1.04);
        break;
      case 'loot':
        tap(356, 0.114);
        air(790, 3270, 0.28, 0.08, 0.035, 0.072);
        motif([69, 74, 81, 78], 0.061, 0.072, 0.51, 0.061);
        break;
      case 'equip':
        tap(395, 0.085);
        sing(189, 263, 0.164, 0.091, 0.023, 'wood');
        glass(dest, t + 0.07, 74, 0.084);
        break;
      case 'forge':
        duck(0.35, 0.55);
        for (const dt of [0, 0.209]) {
          thud(264, 0.111, dt);
          air(2610, 413, 0.158, 0.163, dt, 0.002);
          sing(882, 878, 0.33, 0.067, dt, 'sine', 0.003, 0.17);
          sing(1612, 1606, 0.23, 0.039, dt, 'sine', 0.003, -0.18);
        }
        air(684, 3250, 0.426, 0.102, 0.246, 0.112);
        motif([62, 69, 74, 81], 0.054, 0.077, 0.77, 0.258);
        break;
      case 'lock':
        tap(710, 0.081);
        sing(304, 247, 0.084, 0.12, 0.064, 'wood');
        break;
      case 'error':
        sing(293, 218, 0.171, 0.099, 0, 'reed');
        sing(221, 185, 0.207, 0.078, 0.092, 'reed');
        break;
      case 'start':
        duck(0.45);
        thud(205, 0.21);
        thud(163, 0.19, 0.157);
        air(275, 2170, 0.37, 0.139, 0.04, 0.16);
        sing(293, 294, 0.43, 0.105, 0.094, 'horn', 0.028);
        sing(438, 440, 0.47, 0.12, 0.199, 'horn', 0.032);
        break;
      case 'bossIntro': {
        spotlight(0.53, 0.53);
        deepDrum(dest, t, 0.157);
        deepDrum(dest, t + 0.197, 0.112, true, 0.16);
        signature(0.79, 0.073);
        const throat = [97, 135, 174, 149, 117, 86][e];
        air(175, 643, 0.61, 0.202, 0.075, 0.147, 2.04);
        air(716, 264, 0.75, 0.171, 0.261, 0.069, 1.35);
        for (const f of [throat, throat * 1.053]) {
          const voice = e === 3 ? 'flute' : e === 2 ? 'reed' : 'horn';
          sing(f * 0.69, f * 1.44, 0.36, 0.084, 0.072, voice, 0.098);
          sing(f * 1.42, f * 0.54, 0.85, 0.102, 0.303, voice, 0.059);
        }
        if (e === 0 || e === 1 || e === 5) {
          for (let i = 0; i < 8; i++)
            sing(throat + 42 - i * 7, 75 - i * 3, 0.079, 0.071, 0.286 + i * 0.062, 'horn');
        }
        bosses[e].call.slice(0, 3).forEach((delta, i) => {
          const f = hz(50 + delta);
          sing(f * 0.975, f, i === 2 ? 0.68 : 0.31, 0.091, 0.352 + i * 0.172, 'horn', 0.035, i * 0.17 - 0.17);
        });
        break;
      }
      case 'phase':
        spotlight(0.39, 0.48);
        deepDrum(dest, t, 0.119, true, -0.18);
        deepDrum(dest, t + 0.132, 0.165);
        air(352, 2450, 0.38, 0.179, 0, 0.145);
        signature(0.87, 0.14);
        [38, 45, 50].forEach((n, i) => sing(hz(n), hz(n + 7), 0.48, 0.079, i * 0.043, 'cello', 0.047));
        break;
      case 'hazard': {
        // A consistent two-tone alert. The warning remains shorter than the
        // telegraph even at the fastest battle speed.
        spotlight(0.19, 0.65);
        const first = hz(72 + [0, 1, 4, 2, 5, -2][e]);
        sing(first, first * 1.01, 0.127, 0.109, 0, 'reed', 0.009);
        sing(first * 1.249, first * 1.252, 0.173, 0.125, 0.096, 'horn', 0.009);
        air(1340, 2870, 0.21, 0.075, 0, 0.075);
        break;
      }
      case 'impact':
        spotlight(0.133, 0.66);
        deepDrum(dest, t, 0.153);
        air(1100, 119, 0.206, 0.153, 0.008, 0.011);
        signature(0.85, 0.008);
        break;
      case 'bossDown':
        spotlight(0.77, 0.21);
        deepDrum(dest, t, 0.164);
        signature(0.72, 0.02);
        sing(180, 51, 0.56, 0.103, 0.013, 'cello', 0.041);
        air(104, 2340, 0.55, 0.137, 0.093, 0.129);
        motif([57, 62, 69, 74], 0.093, 0.081, 0.754, 0.256);
        [50, 57, 62].forEach((n, i) => sing(hz(n), hz(n), 0.77, 0.073, 0.43 + i * 0.048, 'horn', 0.041));
        break;
      case 'endless':
        duck(0.61, 0.39);
        deepDrum(dest, t, 0.108);
        air(295, 2110, 0.76, 0.103, 0, 0.259);
        motif([62, 64, 69, 74, 76, 81, 83, 86], 0.085, 0.068, 0.763);
        [50, 57, 64, 69].forEach((n, i) =>
          sing(hz(n), hz(n), 1.25, 0.067, 0.29 + i * 0.044, 'string', 0.059)
        );
        break;
      case 'attack': {
        const f = [290, 483, 337, 670, 225, 182][e] * random(0.86, 1.14);
        air(f * 2.7, f * 6.2, 0.142, 0.096, 0, 0.036, 0.84, random(-0.17, 0.17));
        sing(f * 0.83, f * 1.38, 0.102, 0.041, 0, 'wood', 0.019);
        break;
      }
      case 'spell':
        if (e === 0) {
          // Flame
          air(810, 148, 0.59, 0.234, 0, 0.075, 0.52);
          air(885, 2530, 0.32, 0.095, 0.015, 0.1);
          sing(196, 72, 0.46, 0.108, 0.05, 'horn', 0.047);
        } else if (e === 1) {
          // Water
          air(520, 1580, 0.4, 0.133, 0, 0.07);
          [392, 584, 475, 740].forEach((f, i) =>
            sing(f * 0.76, f * 1.35, 0.143, 0.11, i * 0.062, 'sine', 0.009, i * 0.13 - 0.21)
          );
        } else if (e === 2) {
          // Leaves
          [62, 69, 74].forEach((n, i) => sing(hz(n) * 0.91, hz(n), 0.278, 0.089, i * 0.058, 'flute', 0.016));
          air(2380, 805, 0.4, 0.105, 0, 0.06, 1.7, -0.21);
        } else if (e === 3) {
          // Lightning
          [0, 0.063, 0.127].forEach((dt, i) => {
            air(3320 - i * 640, 610, 0.101, 0.139, dt);
            sing(1220 - i * 223, 118, 0.085, 0.064, dt, 'reed', 0.002);
          });
          thud(203, 0.122, 0.125);
        } else if (e === 4) {
          // Night
          sing(238, 107, 0.54, 0.106, 0, 'reed', 0.038, -0.18);
          sing(246, 102, 0.57, 0.086, 0, 'flute', 0.028, 0.18);
          air(2980, 340, 0.49, 0.145, 0, 0.12, 2.5);
          ping(78, 0.185, 0.049, 0.52);
        } else {
          // Stone
          thud(156, 0.126);
          thud(183, 0.105, 0.095);
          air(231, 725, 0.37, 0.193, 0.014, 0.026, 0.55);
          [520, 392, 328].forEach((f, i) => sing(f, f * 0.8, 0.103, 0.071, 0.089 + i * 0.059, 'wood'));
        }
        break;
      case 'hit': {
        const f = [192, 304, 258, 345, 173, 149][e] * random(0.89, 1.11);
        sing(f, f * 0.36, 0.138, 0.101, 0, 'wood', 0.003);
        air(random(850, 1720), 270, 0.102, 0.111);
        if (e === 1 || e === 3) sing(f * 1.79, f * 1.5, 0.086, 0.047, 0.015, 'sine');
        break;
      }
      case 'heal':
        motif([74, 81, 86], 0.067, 0.057, 0.56);
        break;
      case 'death': {
        const f = random(300, 445);
        sing(f, f * 0.38, 0.329, 0.099, 0, 'flute', 0.016);
        air(1300, 360, 0.34, 0.112, 0, 0.046);
        break;
      }
      case 'victory':
      case 'complete': {
        const final = name === 'complete';
        const third = [1, 3, 5].includes(area) && !final ? 65 : 66;
        duck(final ? 1.99 : 1.04);
        thud(175, 0.16);
        motif([62, third, 69, 74, 81], 0.107, 0.11, 0.88);
        [50, 57, 62, third].forEach((n, i) =>
          sing(hz(n), hz(n), 1.28, 0.071, 0.318 + i * 0.045, 'reed', 0.051)
        );
        if (final) {
          thud(214, 0.12, 0.855);
          motif([78, 76, 74, 81, 86], 0.142, 0.092, 1.15, 0.85);
          [50, 57, 62, 66, 69].forEach((n) => sing(hz(n), hz(n), 1.75, 0.081, 1.43, 'string', 0.057));
          air(630, 2630, 0.97, 0.109, 1, 0.41);
          thud(161, 0.21, 1.43);
        }
        break;
      }
      case 'defeat':
        duck(1.14);
        [65, 64, 62, 57].forEach((n, i) => sing(hz(n), hz(n) * 0.995, 1.03, 0.099, i * 0.198, 'flute', 0.03));
        sing(147, 146.8, 1.41, 0.108, 0.572, 'reed', 0.057);
        break;
    }
  }
  return { unlock, configure, scene, play };
}
export const sound = orchestra();
