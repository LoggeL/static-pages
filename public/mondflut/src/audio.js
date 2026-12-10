// Klang von MONDFLUT: Wasser, Mondwerkzeuge, Ereignisse und generative Musik.
// Reines Web Audio ohne Samples – jedes Rauschen und jeder Ton entsteht hier im Code.
//
// Signalweg: Quellen -> Busse -> Summe -> Limiter -> Begrenzerkurve -> Stumm-Regler -> Ausgang
import { CX } from './config.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const num = (v, fallback = 0) => (Number.isFinite(v) ? v : fallback);
const rand = (a, b) => a + Math.random() * (b - a);
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

// Pentatonik je Stimmung, damit auch die Effekt-Glöckchen in der Tonart bleiben.
const SCALES = {
  menu: { base: 62, steps: [0, 2, 4, 7, 9] },
  level: { base: 65, steps: [0, 2, 4, 7, 9] },
  boss: { base: 62, steps: [0, 3, 5, 7, 10] },
};
const degree = (scale, i) => scale.base + 12 * Math.floor(i / 5) + scale.steps[((i % 5) + 5) % 5];

// span = Achtel je Akkord, density = Wahrscheinlichkeit eines Melodietons
const SONGS = {
  menu: {
    bpm: 62, span: 16, density: 0.42, volume: 1,
    chords: [[50, 57, 61, 64, 66], [47, 54, 57, 61, 62], [43, 50, 54, 57, 59], [45, 52, 59, 62, 66]],
  },
  level: {
    bpm: 68, span: 16, density: 0.27, volume: 0.82,
    chords: [[53, 57, 60, 64, 67], [50, 53, 57, 60, 64], [46, 53, 57, 62, 64], [48, 55, 58, 62, 65]],
  },
  boss: {
    bpm: 116, span: 8, density: 0.5, volume: 1.15,
    chords: [[50, 53, 57], [50, 53, 57], [46, 50, 53], [45, 49, 52, 55]],
  },
};

// Mindestabstand je Ereignis in Sekunden (viele Ereignisse kommen jeden Simulationsschritt)
const GAPS = {
  splash: 0.055, douse: 0.12, ignite: 0.3, extinguished: 0.35, bloom: 0.5, shard: 0.12, power: 0.6, light: 0.8,
  arrive: 0.8, steam: 0.28, rock: 0.2, burst: 0.09, meteor: 0.35, hit: 0.22, defeated: 2, drown: 1.2,
  freeze: 0.11, melt: 0.16, rain: 0.07, absorb: 0.1, goal: 0.6, win: 2, lose: 2,
};

// Obergrenzen gleichzeitiger Kurzklänge: Kleinkram < Ereignisse < Musik
const CAP_GRAIN = 36;
const CAP_EVENT = 90;
const CAP_MUSIC = 120;
const LOOKAHEAD = 0.35;

// Chromium/WebKit heben im Kompressor automatisch an; dieser Regler gleicht das wieder aus.
const LIMITER_TRIM = 0.63;
const WATER_LEVEL = 1.0;
const TOOL_LEVEL = 1.0;
const MUSIC_LEVEL = 0.9;

function createEngine(ctx, startMuted, ambience) {
  const offline = typeof ctx.startRendering === 'function';
  const sampleRate = ctx.sampleRate;
  let muted = startMuted;
  let liveNodes = 0; // Knoten kurzlebiger Klänge, die noch nicht abgeräumt sind
  let ends = []; // Endzeiten laufender Kurzklänge
  let scale = SCALES.level;

  const gainNode = (value, dest) => {
    const g = ctx.createGain();
    g.gain.value = value;
    if (dest) g.connect(dest);
    return g;
  };
  const filterNode = (type, frequency, q, dest) => {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    if (dest) f.connect(dest);
    return f;
  };

  // ---------- Summe ----------
  const output = gainNode(muted ? 0 : 1, ctx.destination);
  const clipper = ctx.createWaveShaper();
  clipper.curve = softClipCurve();
  clipper.connect(output);
  const trim = gainNode(LIMITER_TRIM, clipper);
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -10;
  limiter.knee.value = 6;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.002;
  limiter.release.value = 0.22;
  limiter.connect(trim);
  const mix = gainNode(1, limiter);

  // ---------- Hall, Busse, Echo ----------
  const reverb = ctx.createConvolver();
  reverb.buffer = impulseResponse(2.4);
  reverb.connect(gainNode(0.9, mix));

  const waterBus = gainNode(0, mix);
  const toolBus = gainNode(TOOL_LEVEL, mix);
  toolBus.connect(gainNode(0.18, reverb));
  const dry = gainNode(1, mix);
  const wet = gainNode(1, mix);
  wet.connect(gainNode(0.5, reverb));
  const duck = gainNode(1, mix); // Musik wird bei Sieg/Niederlage kurz leiser
  duck.connect(gainNode(0.45, reverb));
  const musicBus = gainNode(MUSIC_LEVEL, duck);

  const echoIn = gainNode(1);
  const delay = ctx.createDelay(1);
  delay.delayTime.value = 0.44;
  const damp = filterNode('lowpass', 2200, 0.5);
  echoIn.connect(delay);
  delay.connect(damp);
  const feedback = gainNode(0.38, delay);
  damp.connect(feedback);
  damp.connect(gainNode(0.5, musicBus));

  // ---------- Rauschen und Hall-Antwort ----------
  function noiseBuffer(seconds, color) {
    const length = Math.floor(sampleRate * seconds);
    const fade = Math.floor(sampleRate * 0.2);
    const raw = new Float32Array(length + fade);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let last = 0;
    for (let i = 0; i < raw.length; i++) {
      const white = Math.random() * 2 - 1;
      if (color === 'pink') {
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        raw[i] = b0 + b1 + b2 + white * 0.1848;
      } else if (color === 'brown') {
        last = (last + 0.02 * white) / 1.02;
        raw[i] = last;
      } else {
        raw[i] = white;
      }
    }
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    data.set(raw.subarray(0, length));
    // Ende in den Anfang überblenden, damit die Schleife nicht knackt
    for (let i = 0; i < fade; i++) {
      const w = i / fade;
      data[i] = raw[i] * Math.sqrt(w) + raw[length + i] * Math.sqrt(1 - w);
    }
    let sum = 0;
    for (let i = 0; i < length; i++) sum += data[i] * data[i];
    const norm = 0.25 / Math.sqrt(sum / length || 1);
    for (let i = 0; i < length; i++) data[i] *= norm;
    return buffer;
  }

  function impulseResponse(seconds) {
    const length = Math.floor(sampleRate * seconds);
    const pre = Math.floor(sampleRate * 0.012);
    const buffer = ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      let low = 0;
      for (let i = pre; i < length; i++) {
        const t = (i - pre) / (length - pre);
        low += (Math.random() * 2 - 1 - low) * (0.75 - 0.6 * t); // Höhen klingen schneller aus
        data[i] = low * Math.exp(-4.5 * t) * (1 - t) * Math.min(1, (i - pre) / (sampleRate * 0.006));
      }
    }
    return buffer;
  }

  const white = noiseBuffer(3, 'white');
  const pink = noiseBuffer(3.7, 'pink');
  const brown = noiseBuffer(4.3, 'brown');

  // ---------- Kurzklänge ----------
  function hasRoom(cap) {
    if (ends.length >= cap) {
      const now = ctx.currentTime;
      ends = ends.filter((e) => e > now);
    }
    return ends.length < cap;
  }

  function releaseWhenDone(source, nodes) {
    liveNodes += nodes.length;
    source.onended = () => {
      source.onended = null;
      for (const n of nodes) n.disconnect();
      liveNodes -= nodes.length;
    };
  }

  // Ein kurzer Klang: Oszillator (f: [von, nach]) oder Rauschen, optional Filter, Hüllkurve, Panorama, Echo.
  function blip({
    at = 0, wave = 'sine', noise = null, f = [440], glide = 0, filter = null, peak = 0.1,
    attack = 0.006, hold = 0, decay = 0.2, pan = 0, dest = dry, echo = null, cap = CAP_EVENT,
  }) {
    if (!hasRoom(cap)) return;
    const t = Math.max(at, ctx.currentTime) + 0.004;
    const end = t + attack + hold + decay;

    const env = gainNode(0);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + attack);
    if (hold > 0) env.gain.setValueAtTime(peak, t + attack + hold);
    env.gain.exponentialRampToValueAtTime(Math.max(peak * 0.004, 0.00001), end);
    env.gain.linearRampToValueAtTime(0, end + 0.012);

    let source;
    if (noise) {
      source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
    } else {
      source = ctx.createOscillator();
      source.type = wave;
      const [from, to = from] = f;
      source.frequency.setValueAtTime(from, t);
      if (to !== from) source.frequency.exponentialRampToValueAtTime(to, t + (glide || end - t));
    }
    const nodes = [source, env];

    let head = source;
    if (filter) {
      const [from, to = from] = filter.f;
      const node = filterNode(filter.type, from, filter.q ?? 0.7);
      node.frequency.setValueAtTime(from, t);
      if (to !== from) node.frequency.exponentialRampToValueAtTime(to, end);
      head.connect(node);
      head = node;
      nodes.push(node);
    }
    head.connect(env);

    let tail = env;
    if (Math.abs(pan) > 0.04 && ctx.createStereoPanner) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = clamp(pan, -1, 1);
      env.connect(panner);
      tail = panner;
      nodes.push(panner);
    }
    tail.connect(dest);
    if (echo) tail.connect(echo);

    ends.push(end);
    releaseWhenDone(source, nodes);
    if (noise) source.start(t, Math.random() * (noise.duration - 0.5));
    else source.start(t);
    source.stop(end + 0.025);
  }

  // Tropfen-„Blubb“: Sinus, dessen Tonhöhe beim Ausklingen steigt (wie eine Luftblase im Wasser)
  const drop = (at, freq, peak, pan = 0, extra = {}) =>
    blip({ at, f: [freq, freq * 1.85], glide: 0.075, peak, attack: 0.004, decay: 0.09, pan, ...extra });

  // Glöckchen aus Grundton und einem unharmonischen Oberton
  function bell(at, midi, peak, { pan = 0, decay = 0.9, dest = wet, echo = null, cap = CAP_EVENT } = {}) {
    const freq = mtof(midi);
    blip({ at, f: [freq], peak, attack: 0.007, decay, pan, dest, echo, cap });
    if (freq * 2.76 < 9000) {
      blip({ at, f: [freq * 2.76], peak: peak * 0.2, attack: 0.004, decay: decay * 0.35, pan, dest, cap });
    }
  }

  const hiss = (at, from, to, peak, decay, pan = 0, extra = {}) =>
    blip({ at, noise: white, filter: { type: 'bandpass', f: [from, to], q: 0.8 }, peak, decay, pan, ...extra });

  function crackle(at, peak, pan, extra = {}) {
    blip({
      at, noise: white, filter: { type: 'bandpass', f: [rand(2200, 5200)], q: 3.5 },
      peak, attack: 0.001, decay: rand(0.012, 0.03), pan, ...extra,
    });
  }

  function duckMusic(seconds) {
    const now = ctx.currentTime;
    duck.gain.cancelScheduledValues(now);
    duck.gain.setTargetAtTime(0.22, now, 0.09);
    duck.gain.setTargetAtTime(1, now + seconds, 0.8);
  }

  // ---------- Ereignisse ----------
  const EVENTS = {
    splash(t, pan, data) {
      const strength = clamp((num(data.speed, 16) - 8) / 32, 0, 1);
      if (strength < 0.28) {
        drop(t, rand(330, 760), 0.09 + 0.15 * strength, pan);
        return;
      }
      hiss(t, rand(1300, 2300), 420, 0.14 + 0.46 * strength, 0.16 + 0.3 * strength, pan, { attack: 0.01 });
      blip({ at: t, f: [rand(150, 190), 58], peak: 0.2 * strength, decay: 0.2, pan });
      drop(t + rand(0.07, 0.14), rand(260, 520), 0.05 + 0.08 * strength, pan);
      if (strength > 0.6) drop(t + rand(0.16, 0.28), rand(480, 950), 0.07, -pan * 0.5);
    },
    douse(t, pan) {
      hiss(t, 4600, 2000, 0.38, 0.3, pan, { attack: 0.012 });
      drop(t + 0.04, rand(500, 800), 0.05, pan);
    },
    ignite(t, pan) {
      blip({ at: t, noise: brown, filter: { type: 'lowpass', f: [160, 1700] }, peak: 0.44, attack: 0.14, decay: 0.45, pan });
      blip({ at: t, f: [62, 125], peak: 0.13, attack: 0.1, decay: 0.35, pan });
      for (let i = 0; i < 5; i++) crackle(t + rand(0.08, 0.5), rand(0.1, 0.22), pan);
    },
    extinguished(t, pan) {
      hiss(t, 5000, 1200, 0.28, 0.7, pan, { attack: 0.02, dest: wet });
      bell(t + 0.14, degree(scale, 5), 0.11, { pan });
      bell(t + 0.28, degree(scale, 8), 0.1, { pan, decay: 1.2 });
    },
    bloom(t, pan) {
      [0, 2, 4, 5, 7].forEach((d, i) => {
        const at = t + i * 0.085;
        blip({ at, wave: 'triangle', f: [mtof(degree(scale, d))], peak: 0.095, attack: 0.012, decay: 0.8, pan, dest: wet });
        bell(at, degree(scale, d + 5), 0.035, { pan: pan + (i - 2) * 0.12, decay: 0.7 });
      });
    },
    shard(t, pan) {
      bell(t, degree(scale, 7), 0.12, { pan, decay: 0.7 });
      bell(t + 0.075, degree(scale, 9), 0.11, { pan, decay: 0.8 });
      bell(t + 0.15, degree(scale, 12), 0.1, { pan, decay: 1.4 });
      hiss(t, 8000, 6000, 0.04, 0.35, pan, { dest: wet });
    },
    power(t, pan) {
      const low = mtof(degree(scale, -10));
      blip({ at: t, wave: 'triangle', f: [low, low * 4], glide: 0.7, peak: 0.12, attack: 0.35, decay: 0.55, pan, dest: wet });
      blip({ at: t, f: [low * 2, low * 8], glide: 0.7, peak: 0.04, attack: 0.5, decay: 0.4, pan, dest: wet });
      bell(t + 0.68, degree(scale, 10), 0.12, { pan, decay: 1.2 });
    },
    light(t, pan) {
      [0, 2, 4, 6].forEach((d, i) => {
        blip({
          at: t + i * 0.05, wave: i < 2 ? 'triangle' : 'sine', f: [mtof(degree(scale, d))],
          peak: 0.055, attack: 0.55, hold: 0.3, decay: 1.5, pan: pan + (i - 1.5) * 0.2, dest: wet,
        });
      });
      bell(t + 0.5, degree(scale, 10), 0.06, { pan, decay: 1.6 });
    },
    arrive(t, pan) {
      const horn = (at, d, hold) => blip({
        at, wave: 'sawtooth', f: [mtof(degree(scale, d))], filter: { type: 'lowpass', f: [620], q: 0.9 },
        peak: 0.09, attack: 0.07, hold, decay: 0.2, pan, dest: wet,
      });
      horn(t, -5, 0.14);
      horn(t, -2, 0.14);
      horn(t + 0.48, -5, 0.4);
      horn(t + 0.48, -2, 0.4);
      bell(t + 1.0, degree(scale, 7), 0.09, { pan });
      bell(t + 1.14, degree(scale, 10), 0.08, { pan, decay: 1.2 });
    },
    steam(t, pan) {
      blip({
        at: t, noise: white, filter: { type: 'bandpass', f: [1800, 4800], q: 0.7 },
        peak: 0.34, attack: 0.05, hold: 0.08, decay: 0.45, pan,
      });
    },
    rock(t, pan) {
      blip({ at: t, f: [135, 44], peak: 0.25, decay: 0.26, pan });
      blip({ at: t, noise: brown, filter: { type: 'lowpass', f: [1100, 220] }, peak: 0.5, attack: 0.003, decay: 0.2, pan });
      crackle(t + 0.03, 0.12, pan);
      crackle(t + 0.09, 0.07, pan);
    },
    burst(t, pan) {
      blip({ at: t, f: [rand(170, 220), 980], glide: 0.08, peak: 0.2, attack: 0.004, decay: 0.12, pan });
      hiss(t + 0.03, 2400, 650, 0.24, 0.17, pan);
      drop(t + 0.11, rand(600, 900), 0.07, pan - 0.2);
      drop(t + 0.17, rand(400, 700), 0.06, pan + 0.2);
    },
    meteor(t, pan) {
      blip({
        at: t, noise: pink, filter: { type: 'bandpass', f: [2600, 340], q: 5 },
        peak: 0.6, attack: 0.3, decay: 0.55, pan,
      });
      blip({ at: t, f: [920, 210], peak: 0.035, attack: 0.3, decay: 0.5, pan });
    },
    hit(t, pan) {
      blip({ at: t, f: [155, 40], peak: 0.42, attack: 0.004, decay: 0.45, pan });
      blip({
        at: t, wave: 'square', f: [98, 58], filter: { type: 'lowpass', f: [1300, 180] },
        peak: 0.12, decay: 0.32, pan, dest: wet,
      });
      hiss(t, 2400, 380, 0.34, 0.25, pan, { attack: 0.003 });
    },
    defeated(t, pan) {
      duckMusic(3.2);
      blip({
        at: t, wave: 'sawtooth', f: [220, 36], filter: { type: 'lowpass', f: [1600, 130] },
        peak: 0.2, attack: 0.06, decay: 1.8, pan, dest: wet,
      });
      blip({ at: t, noise: brown, filter: { type: 'lowpass', f: [1500, 90] }, peak: 0.6, attack: 0.02, decay: 1.6, pan, dest: wet });
      for (let i = 0; i <= 8; i++) {
        bell(t + 0.85 + i * 0.1, degree(scale, i + 3), 0.08, { pan: (i / 8 - 0.5) * 0.8, decay: 1.3 });
      }
    },
    drown(t, pan) {
      blip({ at: t, f: [430, 250], peak: 0.1, attack: 0.012, decay: 0.2, pan, dest: wet });
      blip({ at: t + 0.2, f: [320, 175], peak: 0.09, attack: 0.012, decay: 0.28, pan, dest: wet });
      drop(t + 0.44, 280, 0.05, pan);
    },
    freeze(t, pan) {
      for (let i = 0; i < 3; i++) crackle(t + i * rand(0.018, 0.035), rand(0.24, 0.42), pan);
      blip({ at: t, f: [rand(2400, 4200)], peak: 0.07, attack: 0.003, decay: 0.2, pan, dest: wet });
    },
    melt(t, pan) {
      drop(t, rand(620, 1150), 0.12, pan, { dest: wet });
    },
    rain(t, pan) {
      drop(t, rand(1100, 2300), 0.085, pan + rand(-0.15, 0.15));
    },
    absorb(t, pan) {
      blip({ at: t, f: [rand(220, 320), rand(780, 1050)], glide: 0.1, peak: 0.115, attack: 0.02, decay: 0.1, pan });
    },
    goal(t, pan) {
      [2, 4, 7].forEach((d, i) => bell(t + i * 0.11, degree(scale, d + 5), 0.13, { pan: pan * 0.5, decay: 0.9 + i * 0.3 }));
    },
    win(t) {
      duckMusic(3.4);
      [0, 2, 4, 5, 7, 9, 10].forEach((d, i) => bell(t + i * 0.105, degree(scale, d + 5), 0.11, { pan: (i - 3) * 0.12, decay: 1.2 }));
      [0, 2, 4, 5].forEach((d) => {
        blip({
          at: t + 0.7, wave: 'triangle', f: [mtof(degree(scale, d))],
          peak: 0.075, attack: 0.25, hold: 0.8, decay: 1.6, dest: wet,
        });
      });
    },
    lose(t) {
      duckMusic(3);
      [69, 65, 62, 57].forEach((midi, i) => {
        blip({
          at: t + i * 0.3, wave: 'triangle', f: [mtof(midi), mtof(midi) * 0.985],
          peak: 0.12, attack: 0.03, decay: i === 3 ? 1.8 : 0.7, dest: wet,
        });
      });
      blip({ at: t + 0.9, f: [mtof(38)], peak: 0.12, attack: 0.2, decay: 1.8, dest: wet });
    },
  };

  const lastPlayed = Object.create(null);
  let splashTokens = 4;
  let lastSplashRefill = 0;
  let lastSplashSpeed = 0;
  let rainSeen = -100; // letztes 'rain'-Ereignis: bei leerer Wolke bleibt der Regen fast still

  function event(name, data) {
    if (!Object.hasOwn(EVENTS, name) || muted) return;
    const play = EVENTS[name];
    const now = ctx.currentTime;
    if (name === 'rain') rainSeen = now;
    const info = data || {};
    const since = now - (lastPlayed[name] ?? -100);
    if (name === 'splash') {
      const speed = num(info.speed, 16);
      splashTokens = Math.min(4, splashTokens + (now - lastSplashRefill) * 8);
      lastSplashRefill = now;
      // Ein deutlich härterer Aufschlag darf einen leisen direkt davor überstimmen
      const louder = since > 0.02 && speed > lastSplashSpeed * 1.5 && speed > 22;
      if ((since < GAPS.splash && !louder) || splashTokens < 1) return;
      splashTokens -= 1;
      lastSplashSpeed = speed;
    } else if (since < GAPS[name]) {
      return;
    }
    lastPlayed[name] = now;
    const pan = Number.isFinite(info.x) ? clamp((info.x - CX) / 70, -1, 1) * 0.6 : 0;
    play(now, pan, info);
  }

  // ---------- Dauerklänge: Meer und Werkzeuge ----------
  function loop(buffer, dest) {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(dest);
    source.start(ctx.currentTime, Math.random() * (buffer.duration - 0.5));
    return source;
  }
  function lfo(frequency, depth, param, type = 'sine') {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const amount = gainNode(depth);
    osc.connect(amount);
    amount.connect(param);
    osc.start();
    return osc;
  }
  function tone(type, frequency, level, dest) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.connect(gainNode(level, dest));
    osc.start();
    return osc;
  }
  function panned(value, dest) {
    if (!ctx.createStereoPanner) return gainNode(1, dest);
    const p = ctx.createStereoPanner();
    p.pan.value = value;
    p.connect(dest);
    return p;
  }

  // Dünung: zwei unabhängige tiefe Rauschquellen links und rechts, die langsam atmen
  const swell = gainNode(0.09, waterBus);
  [[-0.6, 0.11], [0.6, 0.143]].forEach(([side, rate]) => {
    const breathe = gainNode(1, panned(side, swell));
    lfo(rate, 0.5, breathe.gain);
    loop(brown, filterNode('highpass', 70, 0.5, filterNode('lowpass', 430, 0.5, breathe)));
  });
  // Strömung (folgt energy) und Gischt (folgt fast)
  const wash = gainNode(0, waterBus);
  const washMove = gainNode(1, wash);
  lfo(0.37, 0.3, washMove.gain);
  const washBand = filterNode('bandpass', 600, 0.7, washMove);
  loop(pink, washBand);
  const spray = gainNode(0, waterBus);
  const sprayMove = gainNode(1, spray);
  lfo(5.3, 0.22, sprayMove.gain);
  lfo(1.7, 0.18, sprayMove.gain);
  loop(white, filterNode('highpass', 1600, 0.5, filterNode('lowpass', 5200, 0.5, sprayMove)));

  // Ziehen: kreisender Wirbel aus zwei gegenläufigen Bändern und ein summender Mondton
  const whirl = gainNode(0, toolBus);
  const whirlPan = panned(0, whirl);
  const whirlA = filterNode('bandpass', 480, 5, whirlPan);
  const whirlB = filterNode('bandpass', 900, 6, whirlPan);
  const whirlSource = gainNode(1);
  whirlSource.connect(whirlA);
  whirlSource.connect(whirlB);
  loop(pink, whirlSource);
  const whirlLfo = lfo(1.6, 210, whirlA.frequency);
  const whirlAmount = gainNode(-330, whirlB.frequency);
  whirlLfo.connect(whirlAmount);
  if (whirlPan.pan) {
    const turn = gainNode(0.45, whirlPan.pan);
    whirlLfo.connect(turn);
  }
  const hum = gainNode(0, toolBus);
  const humPulse = gainNode(1, hum);
  lfo(3.1, 0.25, humPulse.gain);
  const humLow = tone('sine', 98, 0.75, humPulse);
  const humHigh = tone('triangle', 147.4, 0.3, humPulse);

  // Abstoßen: Pusten mit leichtem Flattern
  const blow = gainNode(0, toolBus);
  const blowMove = gainNode(1, blow);
  lfo(9.5, 0.2, blowMove.gain);
  const blowBand = filterNode('bandpass', 900, 0.9, blowMove);
  loop(white, filterNode('highpass', 300, 0.5, blowBand));

  // Aufsaugen: ein Band, das schlürfend auf und ab fährt
  const suck = gainNode(0, toolBus);
  const suckBand = filterNode('bandpass', 900, 3.2, suck);
  loop(pink, suckBand);
  lfo(2.3, 380, suckBand.frequency, 'triangle');

  // Regen und Frosthauch
  const shower = gainNode(0, toolBus);
  loop(white, filterNode('highpass', 1400, 0.4, filterNode('lowpass', 5600, 0.4, shower)));
  const chill = gainNode(0, toolBus);
  const chillBand = filterNode('bandpass', 5200, 2.5, chill);
  loop(white, chillBand);
  lfo(0.9, 900, chillBand.frequency);

  const targets = new Map();
  // Nur neu setzen, wenn sich merklich etwas ändert – hält die Automationslisten kurz
  function aim(param, value, tau = 0.08) {
    const last = targets.get(param);
    if (last !== undefined && Math.abs(last - value) <= Math.abs(value) * 0.015 + 0.0004) return;
    targets.set(param, value);
    param.setTargetAtTime(value, ctx.currentTime, tau);
  }

  const pending = Object.create(null);
  function sprinkle(key, rate, dt, play) {
    let a = Math.min((pending[key] || 0) + rate * dt * rand(0.4, 1.6), 3);
    while (a >= 1) {
      a -= 1;
      play(ctx.currentTime + Math.random() * dt);
    }
    pending[key] = a;
  }

  let energy = 0.1;
  let fast = 0;
  let lastUpdate = -100;
  const follow = (current, target, dt, rise, fall) =>
    current + (target - current) * (1 - Math.exp(-dt / (target > current ? rise : fall)));

  function applyWater(playing) {
    aim(swell.gain, 0.085 + 0.25 * energy, 0.2);
    aim(wash.gain, 0.015 + 0.34 * energy * energy + 0.06 * energy, 0.12);
    aim(washBand.frequency, 480 + 750 * energy, 0.15);
    aim(spray.gain, 0.28 * fast * fast + 0.07 * fast, 0.09);
    aim(waterBus.gain, ambience ? (playing ? 1 : 0.75) * WATER_LEVEL : 0, 0.5);
  }

  function applyTools(tool, action, power, dt) {
    const on = (t, a) => (tool === t && action === a ? 0.4 + 0.6 * power : 0);
    const pull = on('tide', 1);
    const push = on('tide', -1);
    const absorb = on('cloud', 1);
    const rain = on('cloud', -1) * (ctx.currentTime - rainSeen < 0.45 ? 1 : 0.2);
    const freeze = on('frost', 1);
    const thaw = on('frost', -1);

    aim(whirl.gain, 1.15 * pull, pull ? 0.09 : 0.12);
    aim(hum.gain, 0.07 * pull, 0.1);
    aim(blow.gain, 0.56 * push, push ? 0.05 : 0.09);
    aim(suck.gain, 0.68 * absorb, 0.07);
    aim(shower.gain, 0.2 * rain, 0.12);
    aim(chill.gain, 0.15 * freeze, 0.1);
    if (pull) {
      aim(whirlLfo.frequency, 1.4 + 2.4 * power, 0.25);
      aim(humLow.frequency, 98 * (1 + 0.32 * power), 0.2);
      aim(humHigh.frequency, 147.4 * (1 + 0.32 * power), 0.2);
    }
    if (push) aim(blowBand.frequency, 700 + 700 * power, 0.15);
    if (muted) return;

    if (absorb) sprinkle('suck', 11 * absorb, dt, (at) => blip({
      at, f: [rand(210, 340), rand(700, 1100)], glide: 0.08, peak: 0.055, attack: 0.012, decay: 0.07,
      pan: rand(-0.3, 0.3), dest: toolBus, cap: CAP_GRAIN,
    }));
    if (rain) sprinkle('rain', 24 * rain, dt, (at) => drop(
      at, rand(900, 2800), rand(0.015, 0.055), rand(-0.6, 0.6), { dest: toolBus, cap: CAP_GRAIN },
    ));
    if (freeze) {
      sprinkle('glint', 13 * freeze, dt, (at) => blip({
        at, f: [rand(1900, 4800)], peak: rand(0.018, 0.06), attack: 0.003, decay: rand(0.08, 0.22),
        pan: rand(-0.7, 0.7), dest: wet, cap: CAP_GRAIN,
      }));
      sprinkle('crack', 10 * freeze, dt, (at) => crackle(at, rand(0.12, 0.32), rand(-0.4, 0.4), { dest: toolBus, cap: CAP_GRAIN }));
    }
    if (thaw) sprinkle('thaw', 9 * thaw, dt, (at) => drop(
      at, rand(520, 1300), rand(0.055, 0.12), rand(-0.5, 0.5), { dest: wet, cap: CAP_GRAIN },
    ));
  }

  function update(state, dt) {
    const s = state || {};
    const step = clamp(num(dt, 1 / 60), 0, 0.1);
    const playing = !!s.playing;
    // energy ist ein mittleres |v|², deshalb logarithmisch; fast ist eine Teilchenzahl
    const wantEnergy = playing ? clamp(Math.log1p(Math.max(0, num(s.energy))) / Math.log(201), 0, 1) : 0.1;
    const wantFast = playing ? clamp(Math.sqrt(Math.max(0, num(s.fast)) / 1400), 0, 1) : 0;
    energy = follow(energy, wantEnergy, step, 0.12, 0.6);
    fast = follow(fast, wantFast, step, 0.07, 0.4);
    lastUpdate = ctx.currentTime;
    applyWater(playing);
    applyTools(s.tool, playing ? Math.sign(num(s.action)) : 0, clamp(num(s.power, 1), 0, 1), step);
    // Gurgeln: einzelne Blasen, dichter und lauter, je bewegter das Wasser ist
    if (!muted) {
      sprinkle('gurgle', 0.8 + 15 * energy * energy + 5 * fast, step, (at) => drop(
        at, 240 + rand(0, 1) ** 2 * 780, rand(0.012, 0.03) + 0.045 * energy * Math.random(), rand(-0.7, 0.7),
        { dest: waterBus, cap: CAP_GRAIN },
      ));
    }
    musicTick();
  }

  // ---------- Musik ----------
  let track = null;
  const retired = [];

  function music(mode) {
    const song = SONGS[mode];
    if (song) scale = SCALES[mode];
    if ((track ? track.mode : 'off') === (song ? mode : 'off')) return;
    const now = ctx.currentTime;
    if (track) {
      track.group.gain.setTargetAtTime(0, now, 0.45);
      track.send.gain.setTargetAtTime(0, now, 0.3);
      retired.push({ nodes: [track.group, track.send], at: now + 4 });
      track = null;
    }
    if (!song) return;
    const group = gainNode(0, musicBus);
    const send = gainNode(0, echoIn);
    group.gain.setTargetAtTime(song.volume, now, 0.5);
    send.gain.setTargetAtTime(0.6, now, 0.5);
    track = { mode, group, send, next: now + 0.08, index: 0, melody: 7 };
  }

  // Weicher Flächenakkord: je Ton zwei leicht verstimmte Oszillatoren durch einen Tiefpass
  function pad(dest, at, notes, duration, { type, cutoff, peak, attack, release }) {
    if (!hasRoom(CAP_MUSIC)) return;
    const env = gainNode(0, dest);
    const low = filterNode('lowpass', cutoff, 0.6, env);
    const end = at + duration + release;
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(peak, at + attack);
    env.gain.setValueAtTime(peak, at + duration);
    env.gain.linearRampToValueAtTime(0, end);
    const nodes = [env, low];
    const oscillators = [];
    for (const midi of notes) {
      for (const [wave, detune] of [[type, 5], ['sine', -5]]) {
        const osc = ctx.createOscillator();
        osc.type = wave;
        osc.frequency.value = mtof(midi);
        osc.detune.value = detune + rand(-2, 2);
        osc.connect(low);
        osc.start(at);
        osc.stop(end + 0.02);
        oscillators.push(osc);
      }
    }
    nodes.push(...oscillators);
    ends.push(end);
    releaseWhenDone(oscillators[oscillators.length - 1], nodes);
  }

  function dreamStep(current, song, at, step) {
    const { group, send, index } = current;
    const chord = song.chords[Math.floor(index / song.span) % song.chords.length];
    const pos = index % song.span;
    if (pos === 0) {
      pad(group, at, chord, song.span * step, { type: 'triangle', cutoff: 1300, peak: 0.03, attack: 2.2, release: 2.8 });
      blip({
        at, f: [mtof(chord[0] - 12)], peak: 0.075, attack: 0.7, hold: song.span * step * 0.45, decay: 2.2,
        dest: group, cap: CAP_MUSIC,
      });
    }
    if (Math.random() < song.density * (pos % 2 === 0 ? 1 : 0.3)) {
      const moves = [-2, -1, -1, 1, 1, 2];
      current.melody += moves[Math.floor(Math.random() * moves.length)];
      if (current.melody < 3) current.melody = 5;
      if (current.melody > 12) current.melody = 10;
      bell(at, degree(SCALES[current.mode], current.melody), rand(0.035, 0.06), {
        pan: rand(-0.45, 0.45), decay: 1.7, dest: group, echo: send, cap: CAP_MUSIC,
      });
    }
    // Ferne Sternchen
    if (pos % 8 === 5 && Math.random() < 0.3) {
      bell(at, degree(SCALES[current.mode], current.melody + 10), 0.013, {
        pan: rand(-0.8, 0.8), decay: 1.2, dest: group, echo: send, cap: CAP_MUSIC,
      });
    }
  }

  function bossStep(current, song, at, step) {
    const { group, send, index } = current;
    const bar = Math.floor(index / 8);
    const chord = song.chords[bar % song.chords.length];
    const pos = index % 8;
    const base = { dest: group, cap: CAP_MUSIC };
    blip({
      ...base, at, wave: 'sawtooth', f: [mtof(chord[0] - 12 + [0, 0, 12, 0, 0, 7, 0, 12][pos])],
      filter: { type: 'lowpass', f: [1700, 240], q: 3 }, peak: pos % 4 === 0 ? 0.15 : 0.11, decay: step * 0.85,
    });
    if (pos === 0 || pos === 4 || (pos === 7 && bar % 4 === 3)) {
      blip({ ...base, at, f: [125, 43], glide: 0.12, peak: 0.24, attack: 0.003, decay: 0.24 });
    }
    if (pos % 2 === 1) {
      blip({ ...base, at, noise: white, filter: { type: 'highpass', f: [6000] }, peak: 0.07, attack: 0.002, decay: 0.045, pan: 0.25 });
    }
    if (pos === 2 || pos === 6) {
      blip({ ...base, at, noise: white, filter: { type: 'bandpass', f: [1700], q: 1.2 }, peak: 0.22, attack: 0.003, decay: 0.11 });
    }
    for (let k = 0; k < 2; k++) {
      const midi = chord[(pos * 2 + k) % chord.length] + (pos >= 4 && k ? 24 : 12);
      blip({
        ...base, at: at + k * step * 0.5, wave: 'triangle', f: [mtof(midi)], peak: 0.075, decay: 0.15,
        pan: k ? 0.35 : -0.35, echo: send,
      });
    }
    if (pos === 0) {
      pad(group, at, chord.map((n) => n + 12), 8 * step, { type: 'sawtooth', cutoff: 1100, peak: 0.024, attack: 0.3, release: 0.8 });
    }
    // Drängendes Motiv in jeder zweiten Vierergruppe
    if (bar % 8 >= 4 && (pos === 0 || pos === 3 || pos === 6)) {
      const motif = [[7, 8, 7], [5, 7, 8], [8, 7, 5], [9, 8, 7]][bar % 4];
      blip({
        ...base, at, wave: 'square', f: [mtof(degree(SCALES.boss, motif[pos / 3]))],
        filter: { type: 'lowpass', f: [2400, 900] }, peak: 0.065, attack: 0.02, decay: step * 2.4, echo: send,
      });
    }
  }

  function musicTick() {
    const now = ctx.currentTime;
    for (let i = retired.length - 1; i >= 0; i--) {
      if (now < retired[i].at) continue;
      for (const node of retired[i].nodes) node.disconnect();
      retired.splice(i, 1);
    }
    if (!track) return;
    const song = SONGS[track.mode];
    const step = 30 / song.bpm; // Achtelnote
    if (track.next < now - 0.05) track.next = now + 0.05; // nach Aussetzern nicht nachholen
    while (track.next < now + LOOKAHEAD) {
      if (!muted) (track.mode === 'boss' ? bossStep : dreamStep)(track, song, track.next, step);
      track.index++;
      track.next += step;
    }
  }

  // Läuft unabhängig vom Spiel: hält die Musik am Leben und beruhigt alles, wenn update() ausbleibt
  function tick() {
    if (ctx.currentTime - lastUpdate > 0.4) {
      energy = 0.1;
      fast = 0;
      applyWater(false);
      applyTools(null, 0, 0, 0);
    }
    musicTick();
  }

  function setMuted(value) {
    muted = value;
    output.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.03);
  }

  // Sanft einblenden
  waterBus.gain.setValueAtTime(0, ctx.currentTime);
  applyWater(false);

  if (!offline) {
    setInterval(tick, 90);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        const done = document.hidden ? ctx.suspend() : ctx.resume();
        done?.catch?.(() => {});
      });
      // Auf Touch-Geräten zählt oft erst das Loslassen als Nutzergeste
      const retry = () => {
        if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
      };
      for (const type of ['pointerup', 'touchend']) document.addEventListener(type, retry, { capture: true, passive: true });
    }
  }

  return {
    ctx, offline, mix, output, event, update, music, setMuted, tick,
    stats: () => ({ voices: ends.filter((e) => e > ctx.currentTime).length, liveNodes, mode: track?.mode ?? 'off' }),
  };
}

// Linear bis 0,7, darüber weich begrenzt: nie mehr als etwa 0,91 am Ausgang
function softClipCurve() {
  const curve = new Float32Array(4097);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    const a = Math.abs(x);
    curve[i] = Math.sign(x) * (a < 0.7 ? a : 0.7 + 0.25 * Math.tanh((a - 0.7) / 0.25));
  }
  return curve;
}

/**
 * options.context und options.ambience (false = ohne Meeresrauschen) sind nur für Tests gedacht.
 * Vor unlock() sind alle Methoden still und folgenlos (Stumm-Zustand und Musikwunsch werden gemerkt).
 */
export function createAudio(options = {}) {
  let engine = null;
  let muted = false;
  let mode = 'off';
  let failed = false;
  const running = () => engine && (engine.offline || engine.ctx.state === 'running');

  // Klang darf das Spiel niemals anhalten
  const guard = (fn) => {
    try {
      fn();
    } catch (error) {
      if (!failed) console.warn('Audio:', error);
      failed = true;
    }
  };

  const audio = {
    // Aus einer Nutzergeste heraus aufrufen; mehrfaches Aufrufen ist unschädlich
    unlock() {
      guard(() => {
        // Nach einem Fehlstart nicht bei jedem Klick einen neuen AudioContext anlegen
        if (!engine && failed) return;
        if (!engine) {
          const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
          const context = options.context || (Context ? new Context({ latencyHint: 'interactive' }) : null);
          if (!context) return;
          engine = createEngine(context, muted, options.ambience !== false);
          engine.music(mode);
        }
        if (!engine.offline && engine.ctx.state !== 'running') engine.ctx.resume().catch(() => {});
      });
    },
    setMuted(value) {
      muted = !!value;
      if (engine) guard(() => engine.setMuted(muted));
    },
    get muted() {
      return muted;
    },
    update(state, dt) {
      if (running()) guard(() => engine.update(state, dt));
    },
    event(name, data) {
      if (running()) guard(() => engine.event(name, data));
    },
    music(next) {
      mode = next === 'menu' || next === 'level' || next === 'boss' ? next : 'off';
      if (engine) guard(() => engine.music(mode));
    },
  };
  // Nur für die Testseite, nicht Teil der Schnittstelle
  Object.defineProperty(audio, 'debug', { get: () => engine });
  return audio;
}
