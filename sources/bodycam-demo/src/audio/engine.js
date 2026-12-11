// AudioEngine: Ton der Bodycam-Demo (CONTRACT.md Abschnitt 7). Nur Web Audio, keine Abhängigkeiten.
//
// Signalweg:
//   Welt (Ortung HRTF, Distanz, Verdeckung) + Hall + Ambiente -> Ducking -> Taubheit (Tinnitus) -> Stereobreite
//   Körper (Atem, Herz)                                       -> Ducking
//   -> Mikrofon: HP 60 Hz, TP 12 kHz, Präsenz +3 dB @ 2,5 kHz -> Kompressor 6:1 (Pumpen) + Rauschen
//      -> Softclip (tanh, +6 dB)
//   Schüsse (eigene, gegnerische, Überschallknall) samt eigenem Raumhall laufen NICHT durch Mikrofonfilter,
//   Kompressor oder Taubheit: Schussbus -> HP 30 Hz -> weicher Begrenzer. Nur so bleiben Anriss, Höhen und der
//   Nachhall des Raums erhalten, und nur die übrigen Klänge werden dumpf, nie der Schuss selbst.
//   Beides -> weiche Decke -0,3 dBFS (+ Tinnitus) -> Gesamtlautstärke
import { synthEntry, makeImpulse, makePinkNoise, mulberry32 } from './synth.js';

const dB = (v) => Math.pow(10, v / 20);
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

const DRIVE = 2.0; // +6 dB vor tanh
const CEIL = dB(-0.3);
const GUN_KNEE = 0.7; // Schussbus: bis -3 dBFS unverändert, darüber weich begrenzt
const CEIL_KNEE = 0.84;
// Pfeifen und Dumpfheit nach dem eigenen Schuss je Raum: [Pfeifen Gewehr, Dumpfheit Gewehr] (Pistole: 0,7 / 0,85)
const EARS = { small: [0.3, 0.7], room: [0.22, 0.6], hall: [0.18, 0.52], outdoor: [0.07, 0.22] };
const FILE_PEAK = -1; // Einzelklänge sind auf -1 dBFS Spitze normiert
const FILE_RMS = -23; // Schleifen sind auf -23 dBFS RMS normiert
const TINNITUS_HZ = 4078;

// level: Spitzenpegel in dBFS vor der Mikrofonkette (Clipper hebt kleine Signale um ~6 dB an).
// send: Anteil in den Raumhall. ref/roll: Distanzmodell. max: Stimmen je Gruppe. rate/vol: Streuung.
const MIX = {
  // eigene Waffe (Schussbus)
  shot_rifle: { level: 6.5, send: 0.38, bus: 'gun', max: 7, rate: 0.025, vol: 0.5, prio: 10 },
  shot_pistol: { level: 5.5, send: 0.32, bus: 'gun', max: 6, rate: 0.025, vol: 0.5, prio: 10 },
  shot_rifle_mech: { level: -6, send: 0.04, bus: 'gun', max: 3, rate: 0.03, vol: 1, prio: 6 },
  shot_pistol_mech: { level: -7, send: 0.04, bus: 'gun', max: 3, rate: 0.03, vol: 1, prio: 6 },
  tail_rifle_in: { level: 4, send: 0.12, bus: 'gun', max: 3, rate: 0.03, vol: 0.8, prio: 7 },
  tail_rifle_out: { level: 0, send: 0.06, bus: 'gun', max: 3, rate: 0.03, vol: 0.8, prio: 7 },
  tail_pistol_in: { level: 3, send: 0.12, bus: 'gun', max: 3, rate: 0.03, vol: 0.8, prio: 7 },
  tail_pistol_out: { level: -3, send: 0.06, bus: 'gun', max: 3, rate: 0.03, vol: 0.8, prio: 7 },
  // Gegnerschüsse
  shot_enemy: { level: 0.5, send: 0.25, ref: 9, roll: 0.45, bus: 'gun', max: 8, rate: 0.03, vol: 0.8, prio: 8 },
  shot_enemy_far: { level: 0, send: 0.25, ref: 24, roll: 1.3, bus: 'gun', max: 6, rate: 0.04, vol: 1.2, prio: 7 },
  tail_enemy_in: { level: -3, send: 0.22, ref: 9, roll: 0.45, bus: 'gun', max: 4, rate: 0.05, vol: 1.2, prio: 5 },
  tail_enemy_out: { level: -2, send: 0.15, ref: 16, roll: 0.85, bus: 'gun', max: 4, rate: 0.05, vol: 1.2, prio: 5 },
  crack: { level: 0, send: 0.15, ref: 2.5, roll: 0.6, bus: 'gun', max: 5, rate: 0.08, vol: 1.5, prio: 7 },
  // Einschläge, Hülsen
  impact: { level: -11, send: 0.25, ref: 2, roll: 0.7, max: 8, rate: 0.08, vol: 2.5, prio: 4 },
  casing: { level: -28, send: 0.12, ref: 1, roll: 1, max: 6, rate: 0.07, vol: 3, prio: 2 },
  // Schritte
  step: { level: -28, send: 0.14, ref: 1.6, roll: 0.9, max: 8, rate: 0.07, vol: 2, prio: 3 },
  step_other: { level: -21, send: 0.22, ref: 1.8, roll: 0.75, max: 8, rate: 0.07, vol: 2, prio: 5 },
  handling: { level: -32, send: 0, bus: 'body', max: 2, rate: 0.12, vol: 2.5, prio: 1 },
  cloth: { level: -34, send: 0.05, ref: 1.2, roll: 1, max: 4, rate: 0.1, vol: 3, prio: 1 },
  gear: { level: -33, send: 0.07, ref: 1.2, roll: 1, max: 4, rate: 0.08, vol: 3, prio: 1 },
  // Waffenmechanik (Pegel nach STYLE 7: magOut -18..-11, magIn -11, magDrop -6, Verstauen -4)
  mag_out: { level: -17, send: 0.07, max: 2, rate: 0.03, vol: 1, prio: 6 },
  mag_in: { level: -11, send: 0.08, max: 2, rate: 0.03, vol: 1, prio: 6 },
  mag_stow: { level: -7, send: 0.05, max: 2, rate: 0.05, vol: 1.5, prio: 4 },
  mag_drop: { level: -6, send: 0.22, ref: 1.5, roll: 0.8, max: 3, rate: 0.05, vol: 1.5, prio: 5 },
  bolt_release: { level: -11, send: 0.1, max: 2, rate: 0.03, vol: 1, prio: 6 },
  charging: { level: -12, send: 0.1, max: 2, rate: 0.03, vol: 1, prio: 6 },
  slide_back: { level: -13, send: 0.08, max: 2, rate: 0.03, vol: 1, prio: 6 },
  slide_release: { level: -12, send: 0.09, max: 2, rate: 0.03, vol: 1, prio: 6 },
  ads_in: { level: -30, send: 0.03, max: 2, rate: 0.06, vol: 2, prio: 2 },
  ads_out: { level: -32, send: 0.03, max: 2, rate: 0.06, vol: 2, prio: 2 },
  weapon_raise: { level: -22, send: 0.04, max: 2, rate: 0.06, vol: 2, prio: 2 },
  weapon_switch: { level: -19, send: 0.05, max: 2, rate: 0.05, vol: 1.5, prio: 4 },
  dry_fire: { level: -15, send: 0.1, max: 2, rate: 0.03, vol: 1, prio: 6 },
  fire_mode: { level: -19, send: 0.06, max: 2, rate: 0.04, vol: 1, prio: 4 },
  light_click: { level: -20, send: 0.06, max: 2, rate: 0.05, vol: 1, prio: 4 },
  // Funkgerät an der Weste: läuft am Mikrofon vorbei, bleibt also auch beim Trennen der Kamera hörbar
  radio: { level: -15, send: 0, bus: 'head', max: 2, rate: 0.03, vol: 0.8, prio: 8 },
  // Türen, Glas, Körper
  door_open: { level: -17, send: 0.3, ref: 2, roll: 0.7, max: 3, rate: 0.06, vol: 1.5, prio: 5 },
  door_creak: { level: -19, send: 0.3, ref: 2, roll: 0.7, max: 3, rate: 0.09, vol: 2, prio: 4 },
  door_slam: { level: -6, send: 0.45, ref: 3, roll: 0.55, max: 3, rate: 0.05, vol: 1.5, prio: 7 },
  door_kick: { level: -4, send: 0.45, ref: 3, roll: 0.55, max: 3, rate: 0.05, vol: 1, prio: 8 },
  door_hit: { level: -12, send: 0.3, ref: 2, roll: 0.7, max: 4, rate: 0.07, vol: 2, prio: 5 },
  glass_break: { level: -8, send: 0.35, ref: 3, roll: 0.6, max: 4, rate: 0.05, vol: 1.5, prio: 6 },
  body_fall: { level: -11, send: 0.25, ref: 2.5, roll: 0.65, max: 4, rate: 0.06, vol: 1.5, prio: 6 },
  // Stimmen
  vo: { level: -9, send: 0.35, ref: 3, roll: 0.6, max: 5, rate: 0.02, vol: 1, prio: 6 },
  player_pain: { level: -13, send: 0.05, bus: 'body', max: 1, rate: 0.04, vol: 1, prio: 9 },
  player_death: { level: -9, send: 0.12, bus: 'body', max: 1, rate: 0.03, vol: 0.5, prio: 10 },
  // Körper
  breath_calm: { level: -40, send: 0.02, bus: 'body', max: 2, rate: 0.05, vol: 1.5, prio: 5 },
  breath_heavy: { level: -29, send: 0.03, bus: 'body', max: 2, rate: 0.05, vol: 1.5, prio: 5 },
  breath_panic: { level: -23, send: 0.04, bus: 'body', max: 2, rate: 0.06, vol: 1.5, prio: 5 },
  gasp: { level: -21, send: 0.04, bus: 'body', max: 1, rate: 0.04, vol: 1, prio: 6 },
  heartbeat: { level: -21, send: 0, bus: 'body', max: 3, rate: 0.02, vol: 0.8, prio: 5 },
  glitch: { level: -12, send: 0, bus: 'head', max: 2, rate: 0.03, vol: 0.5, prio: 10 },
  // Ambiente-Ereignisse
  bird: { level: -31, send: 0.1, ref: 10, roll: 0.5, bus: 'amb', max: 3, rate: 0.06, vol: 3, prio: 0 },
  creak: { level: -34, send: 0.35, ref: 3, roll: 0.6, bus: 'amb', max: 2, rate: 0.12, vol: 3, prio: 0 },
  distant: { level: -29, send: 0.25, ref: 25, roll: 0.4, bus: 'amb', max: 2, rate: 0.08, vol: 3, prio: 0 },
  traffic: { level: -25, send: 0, ref: 38, roll: 0.55, bus: 'amb', max: 1, rate: 0.14, vol: 2, prio: 0 },
  rain_tap: { level: -34, send: 0.13, ref: 2.4, roll: 0.75, max: 4, rate: 0.2, vol: 4, prio: 0 },
  // Schleifen: Ziel-RMS vor der Kette
  amb_day: { rms: -50 },
  amb_night: { rms: -51 },
  amb_room: { rms: -55 },
  amb_wind: { rms: -44 },
  amb_rain: { rms: -46 },
};

// Fensterbänke und Tropfkanten des Hauses aus blender/level/layout.py.
const LEDGES = [
  [-5.55, 0.9, 0.28], [-2.95, 0.9, 0.28], [-7.38, 0.9, -2.9], [-7.38, 1, -9],
  [-3.1, 1.15, -12.48], [0, 2.4, -12.48], [3.35, 0.9, 0.28], [5.88, 0.9, -1.35],
  [11.8, 2.25, -2.72], [13.88, 2.4, -4.6], [13.88, 2.4, -11.2], [8.2, 2.25, -12.48],
];

const IMPACT_SURFACES = ['wood', 'concrete', 'plaster', 'tile', 'metal', 'glass', 'dirt', 'grass', 'gravel', 'fabric', 'flesh'];
const STEP_SURFACE = { plaster: 'concrete', flesh: 'fabric' };
const CASING_SET = {
  concrete: 'casing_hard', plaster: 'casing_hard', tile: 'casing_hard', glass: 'casing_hard',
  wood: 'casing_wood', metal: 'casing_metal',
  dirt: 'casing_soft', grass: 'casing_soft', gravel: 'casing_soft', fabric: 'casing_soft', flesh: 'casing_soft',
};
const ENVS = ['small', 'room', 'hall', 'outdoor'];
const ENV_AMB = { // [Tiefpass Außenambiente, Pegel dB, Raumton dB, Ereignisse draußen dB]
  outdoor: [18000, 0, -60, 0],
  hall: [2600, -8, -2, -10],
  room: [1700, -11, 0, -14],
  small: [1200, -14, 0, -18],
};

const mixFor = (name) => {
  if (MIX[name]) return MIX[name];
  if (name.startsWith('impact_')) return MIX.impact;
  if (name.startsWith('casing_')) return MIX.casing;
  if (name.startsWith('step_')) return MIX.step;
  if (name.startsWith('vo_')) return MIX.vo;
  if (name.startsWith('breath_')) return MIX[name.replace(/_(in|out)$/, '')] || MIX.breath_calm;
  return { level: -18, send: 0.1, max: 3, rate: 0.04, vol: 1, prio: 3 };
};

function hashId(id) {
  const s = String(id ?? 0);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export class AudioEngine {
  constructor({ baseUrl = './assets/audio/', context = null, seed = (Math.random() * 1e9) | 0, stereoWidth = 0.82 } = {}) {
    this.baseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
    this.ctx = null;
    this._extCtx = context;
    this.offline = typeof OfflineAudioContext !== 'undefined' && context instanceof OfflineAudioContext;
    this.rnd = mulberry32(seed);
    this.synthRnd = mulberry32(seed ^ 0x5eed);
    this.stereoWidth = stereoWidth;
    this.bank = Object.create(null);
    this.synth = Object.create(null);
    this.loaded = false;
    this.volume = 0.9;
    this.ringingEnabled = true;
    this.env = 'outdoor';
    this.occlusionFn = null;
    this.listener = { pos: { x: 0, y: 1.4, z: 0 }, fwd: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 } };
    this.player = { exertion: 0, health: 1, stress: 0, crouched: false, holdingBreath: false };
    this.voices = [];
    this.last = Object.create(null);
    this.speakers = new Map();
    this.ambKind = null;
    this._loops = {};
    this._fadingLoops = new Set();
    this._resetState();
  }

  _resetState() {
    this.ring = { level: 0, t: 0, tau: 3 };
    this.deaf = { level: 0, t: 0 };
    this.arousal = 0;
    this.heartBoost = 0;
    this.breathNext = 0;
    this.breathIn = true;
    this.heartNext = 0;
    this.eventNext = 0;
    this.creakNext = 0;
    this.boardNext = 0;
    this.trafficNext = 0;
    this.weather = 0;
    this.weatherNext = 0;
    this.gustNext = 0;
    this.tapNext = 0;
    this.wasHolding = false;
    this.dead = false;
    this.ownTails = [];
    this.lastOwnShot = -1;
  }

  // ------------------------------------------------------------------ Aufbau

  _ensureContext() {
    if (this.ctx) return this.ctx;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!this._extCtx && !AC) return null;
    this.ctx = this._extCtx || new AC({ latencyHint: 'interactive' });
    this._buildGraph();
    this.setListener(this.listener.pos, this.listener.fwd, this.listener.up);
    return this.ctx;
  }

  _buildGraph() {
    const c = this.ctx;
    const gain = (v = 1) => {
      const g = c.createGain();
      g.gain.value = v;
      return g;
    };
    const biquad = (type, f, q = 0.707, g = 0) => {
      const b = c.createBiquadFilter();
      b.type = type;
      b.frequency.value = Math.min(f, c.sampleRate * 0.45);
      b.Q.value = q;
      b.gain.value = g;
      return b;
    };
    const chain = (...nodes) => {
      for (let i = 0; i + 1 < nodes.length; i++) nodes[i].connect(nodes[i + 1]);
      return nodes[nodes.length - 1];
    };
    const micEQ = () => {
      const hp = biquad('highpass', 60, 0.707);
      // Bei Lowpass/Highpass ist Q in Web Audio in dB angegeben
      hp.Q.value = -3;
      const lp = biquad('lowpass', 12000);
      lp.Q.value = -3;
      const pk = biquad('peaking', 2500, 1, 3);
      chain(hp, lp, pk);
      return { in: hp, out: pk };
    };

    // Ausgang: weiche Decke -> Lautstärke
    this.master = gain(this.volume);
    this.ceiling = c.createWaveShaper();
    const n = 4097;
    // linear bis zum Knie, darüber läuft die Kennlinie sanft gegen CEIL (keine harten Digitalkanten)
    const knee = (v, k) => {
      const a = Math.abs(v);
      return a <= k ? v : Math.sign(v) * (k + (CEIL - k) * Math.tanh((a - k) / (CEIL - k)));
    };
    const ceilCurve = new Float32Array(n);
    for (let i = 0; i < n; i++) ceilCurve[i] = knee((i / (n - 1)) * 2 - 1, CEIL_KNEE);
    this.ceiling.curve = ceilCurve;
    chain(this.ceiling, this.master, c.destination);

    const PRE = 0.25; // Aussteuerungsreserve vor dem Shaper (bis +12 dB weich)
    this.preClip = gain(PRE);
    const shaper = c.createWaveShaper();
    const soft = new Float32Array(n);
    for (let i = 0; i < n; i++) soft[i] = clamp(Math.tanh((DRIVE * ((i / (n - 1)) * 2 - 1)) / PRE), -CEIL, CEIL);
    shaper.curve = soft;
    shaper.oversample = '2x';
    chain(this.preClip, shaper, this.ceiling);

    // Kompressor. Der Web-Audio-Kompressor hebt selbst um (1/Kennlinie(0 dB))^0,6 an, das wird zurückgenommen.
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 4;
    comp.ratio.value = 6;
    comp.attack.value = 0.001;
    comp.release.value = 0.25;
    this.comp = comp;
    const autoMakeupDb = -0.6 * (-24 + 24 / 6);
    this.compOut = gain(dB(-autoMakeupDb + 6));
    const eqWorld = micEQ();
    this.compIn = eqWorld.in;
    chain(eqWorld.out, comp, this.compOut, this.preClip);

    // Schussbus: an Mikrofonfiltern, Kompressor und Taubheit vorbei, eigener weicher Begrenzer
    this.gunBus = gain(1);
    this.gunDuck = gain(1); // nur beim Tod
    const gunHP = biquad('highpass', 30);
    gunHP.Q.value = -3;
    const gunPre = gain(PRE);
    const gunClip = c.createWaveShaper();
    const lim = new Float32Array(n);
    for (let i = 0; i < n; i++) lim[i] = knee(((i / (n - 1)) * 2 - 1) / PRE, GUN_KNEE);
    gunClip.curve = lim;
    gunClip.oversample = '2x';
    chain(this.gunBus, this.gunDuck, gunHP, gunPre, gunClip, this.ceiling);

    // Welt -> Ducking -> Taubheit -> Breite -> Mikrofon
    this.worldBus = gain(1);
    this.duck = gain(1);
    this.deafLP = biquad('lowpass', 20000);
    this.deafLP.Q.value = -3;
    this.deafGain = gain(1);
    chain(this.worldBus, this.duck, this.deafLP, this.deafGain);
    // Stereobreite einer Strecke begrenzen (1 = unverändert, 0 = mono)
    const narrow = (input, width, dest) => {
      input.channelCount = 2;
      input.channelCountMode = 'explicit';
      const split = c.createChannelSplitter(2);
      const merge = c.createChannelMerger(2);
      input.connect(split);
      const w = clamp(width, 0, 1);
      for (let from = 0; from < 2; from++) {
        for (let to = 0; to < 2; to++) {
          const g = gain(from === to ? (1 + w) / 2 : (1 - w) / 2);
          split.connect(g, from);
          g.connect(merge, 0, to);
        }
      }
      merge.connect(dest);
    };
    narrow(this.deafGain, this.stereoWidth, this.compIn);

    this.bodyBus = gain(1);
    this.bodyDuck = gain(1);
    chain(this.bodyBus, this.bodyDuck, this.compIn);

    // direkt im Kopf (Tinnitus, Kamera-Störung): nur durch die Decke
    this.headBus = gain(1);
    this.headBus.connect(this.ceiling);

    // Ambiente
    this.ambOut = gain(1);
    this.ambLP = biquad('lowpass', 18000);
    this.ambLP.Q.value = -3;
    this.ambEnvGain = gain(1);
    chain(this.ambLP, this.ambEnvGain, this.ambOut, this.worldBus);
    // die Schleifen selbst fast mono (STYLE 8: höchstens 20 % Breite), geortete Ereignisse bleiben räumlich
    this.ambBed = gain(1);
    narrow(this.ambBed, 0.24, this.ambLP);
    this.windBed = gain(0);
    this.rainBed = gain(0);
    this.windBed.connect(this.ambBed);
    this.rainBed.connect(this.ambBed);
    this.roomToneGain = gain(0);
    this.roomBed = gain(1);
    narrow(this.roomBed, 0.24, this.roomToneGain);
    this.roomToneGain.connect(this.ambOut);
    this.eventBus = gain(1);
    this.eventBus.connect(this.ambLP);

    // Hall
    this.reverb = {};
    const irRnd = mulberry32(12345);
    for (const env of ENVS) {
      const conv = c.createConvolver();
      conv.normalize = false;
      conv.buffer = makeImpulse(c, env, irRnd);
      const input = gain(1);
      const ret = gain(env === 'outdoor' ? 0.9 : 1.0);
      // Rückwege liegen hinter der Duck-Stufe: der eigene Schuss soll seinen Raum behalten
      chain(input, conv, ret, this.deafLP);
      this.reverb[env] = input;
    }
    // Schüsse haben ihren eigenen, helleren Raum; er liegt am Kompressor und an der Taubheit vorbei
    this.shotReverb = {};
    for (const env of ENVS) {
      const conv = c.createConvolver();
      conv.normalize = false;
      conv.buffer = makeImpulse(c, env, irRnd, true);
      const input = gain(1);
      chain(input, conv, this.gunDuck);
      this.shotReverb[env] = input;
    }
    // Slapback außen: Echo von Wänden und Waldrand
    const sIn = gain(1);
    for (const [t, g, f, pan] of [[0.19, 0.2, 5200, -0.6], [0.34, 0.14, 3600, 0.6], [0.58, 0.09, 2400, -0.3], [0.93, 0.05, 1700, 0.4]]) {
      const d = c.createDelay(1);
      d.delayTime.value = t;
      const lp = biquad('lowpass', f);
      const a = gain(g);
      const p = c.createStereoPanner ? c.createStereoPanner() : gain(1);
      if (p.pan) p.pan.value = pan;
      chain(sIn, d, lp, a, p, this.gunDuck);
    }
    this.slapIn = sIn;

    // Die HRTF-Daten lädt der Browser erst mit dem ersten Panner nach; ohne Vorlauf fehlt der erste geortete Klang
    this.hrtfWarmup = c.createPanner();
    this.hrtfWarmup.panningModel = 'HRTF';

    // Mikrofonrauschen: rosa, -58 dBFS am Ausgang
    const noise = c.createBufferSource();
    noise.buffer = makePinkNoise(c, 3, -58 - 10, mulberry32(77));
    noise.loop = true;
    noise.connect(this.compIn);
    noise.start();

    // Tinnitus
    this.tinGain = gain(0);
    this.ringingOutput = gain(this.ringingEnabled ? 1 : 0);
    chain(this.tinGain, this.ringingOutput, this.headBus);
    for (const [f, a] of [[TINNITUS_HZ, 1], [TINNITUS_HZ + 3.1, 0.22], [TINNITUS_HZ * 2, 0.07]]) {
      const o = c.createOscillator();
      o.frequency.value = f;
      const g = gain(a / 1.22);
      chain(o, g, this.tinGain);
      o.start();
    }
    this._applyEnv(true);
  }

  async resume() {
    const c = this._ensureContext();
    if (!c || this.offline) return;
    if (c.state !== 'running') {
      try {
        await c.resume();
      } catch { /* ohne Nutzergeste: später erneut */ }
    }
  }

  suspend() {
    if (this.ctx && !this.offline) this.ctx.suspend().catch(() => {});
  }

  // Mit onPrimed wartet die zweite Ladestufe auf die Freigabe nach dem ersten Bild.
  // Der Fortschritt zählt in beiden Fällen alle Dateien.
  async load(onProgress, onPrimed) {
    const c = this._ensureContext();
    let manifest = null;
    if (c) {
      try {
        manifest = JSON.parse(new TextDecoder().decode(await fetchData(`${this.baseUrl}sounds.json`)));
      } catch { /* ohne Dateien: synthetischer Ersatz */ }
    }
    if (!manifest?.sounds) {
      onProgress?.(1);
      await onPrimed?.();
      return false;
    }
    const first = [], variants = [];
    for (const [name, def] of Object.entries(manifest.sounds)) {
      const entry = { buffers: [], offsets: [], actors: [], loop: def.loop || null };
      def.files.forEach((file, i) => {
        const queue = onPrimed && i > 0 ? variants : first;
        queue.push({ name, entry, file, actor: def.actors?.[i] ?? 0 });
      });
    }
    // Wichtiges zuerst: das Spiel startet notfalls, bevor alles geladen ist
    const rank = (name) => (name.startsWith('amb_') ? 9 : mixFor(name).prio ?? 3);
    const total = first.length + variants.length;
    let done = 0;
    const decode = (data) => new Promise((res, rej) => {
      const p = c.decodeAudioData(data, res, rej);
      p?.then?.(res, rej);
    });
    const loadBatch = async (jobs) => {
      jobs.sort((a, b) => rank(b.name) - rank(a.name));
      let next = 0;
      const worker = async () => {
        while (next < jobs.length) {
          const job = jobs[next++];
          try {
            const buf = await decode(await fetchData(this.baseUrl + job.file));
            job.entry.buffers.push(buf);
            job.entry.offsets.push(job.entry.loop ? 0 : onsetOf(buf));
            job.entry.actors.push(job.actor);
            this.bank[job.name] = job.entry;
            // Bei einem frühen Spielstart nur synthetische Schleifen überblenden.
            if (job.name === `amb_${this.ambKind}` && this._loops.main?.fallback) this._startLoop('main', job.name, this.ambBed);
            if (job.name === 'amb_room' && this._loops.room?.fallback) this._startLoop('room', job.name, this.roomBed);
          } catch (e) {
            console.warn(`audio: ${job.file} nicht ladbar (${e.message || e})`);
          }
          onProgress?.(++done / total);
        }
      };
      await Promise.all(Array.from({ length: 12 }, worker));
    };
    await loadBatch(first);
    if (onPrimed) {
      await onPrimed();
      await loadBatch(variants);
    }
    this.loaded = true;
    return true;
  }

  // ------------------------------------------------------------------ Hilfen

  _entry(name) {
    return this.bank[name] || (this.synth[name] ||= synthEntry(this.ctx, name, this.synthRnd, name.startsWith('vo_') ? 5 : 4));
  }

  // Variante ohne direkte Wiederholung (optional nur ein Sprecher)
  _pick(name, actorKey = null) {
    const e = this._entry(name);
    let idx = e.buffers.map((_, i) => i);
    if (actorKey !== null && e.actors?.length) {
      const actors = [...new Set(e.actors)].sort();
      const a = actors[actorKey % actors.length];
      idx = idx.filter((i) => e.actors[i] === a);
    }
    const key = actorKey === null ? name : `${name}#${actorKey}`;
    const recent = (this.last[key] ||= []);
    const keep = Math.min(idx.length - 1, Math.ceil(idx.length / 2));
    while (recent.length > keep) recent.shift();
    const free = idx.filter((i) => !recent.includes(i));
    const pool = free.length ? free : idx;
    const i = pool[Math.floor(this.rnd() * pool.length)];
    recent.push(i);
    return { buffer: e.buffers[i], offset: e.offsets[i] };
  }

  _ready() {
    return !!this.ctx && (this.offline || this.ctx.state === 'running');
  }

  _spatial(pos, m) {
    const L = this.listener.pos;
    const d = Math.hypot(pos.x - L.x, pos.y - L.y, pos.z - L.z);
    let occ = 0;
    if (this.occlusionFn) {
      try {
        occ = clamp(+this.occlusionFn(pos) || 0);
      } catch { occ = 0; }
    }
    const ref = m.ref ?? 2;
    const gain = (ref / (ref + (m.roll ?? 0.8) * Math.max(0, d - ref))) * (1 - 0.6 * occ);
    // Schüsse sind so laut, dass ihr Knall auch auf Distanz scharf bleibt; leise Klänge verlieren die Höhen früh
    const air = 20000 / (1 + (d / (m.bus === 'gun' ? 55 : 9)) ** 1.3);
    const wall = 20000 * (750 / 20000) ** occ;
    return { d, occ, gain, cut: clamp(Math.min(air, wall), 450, 20000) };
  }

  // Zentrale Wiedergabe. Gibt die Stimme zurück oder null.
  play(name, o = {}) {
    if (!this._ready()) return null;
    const c = this.ctx;
    const m = o.mix || mixFor(name);
    const { buffer, offset } = this._pick(name, o.actor ?? null);
    if (!buffer) return null;
    const now = c.currentTime;
    const sp = o.pos ? this._spatial(o.pos, m) : null;
    let when = now + (o.delay || 0);
    if (sp && o.travel) when += Math.min(0.5, sp.d / 343);
    const rate = (o.rate || 1) * (1 + (this.rnd() * 2 - 1) * m.rate);
    const level = m.level + (o.db || 0) + (this.rnd() * 2 - 1) * m.vol;
    let g = dB(level - FILE_PEAK);
    if (sp) g *= sp.gain;
    if (g < 0.0004) return null;

    const group = o.group || name;
    this._limit(group, m.max, m.prio);

    const src = c.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = rate;
    const dur = (buffer.duration - offset) / rate;
    const vg = c.createGain();
    vg.gain.value = g;
    if (o.fadeIn) {
      vg.gain.setValueAtTime(0, when);
      vg.gain.linearRampToValueAtTime(g, when + o.fadeIn);
    }
    let head = src;
    const nodes = [src, vg];
    let cut = Math.min(o.lp || 20000, sp ? sp.cut : 20000);
    if (cut < 17000) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = -3;
      f.frequency.value = cut;
      head.connect(f);
      head = f;
      nodes.push(f);
    }
    if (o.hp) {
      const f = c.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = o.hp;
      head.connect(f);
      head = f;
      nodes.push(f);
    }
    // Der HRTF-Panner schluckt oben bis über 10 dB: bei Schüssen vorher ausgleichen, sonst klingen Gegner dumpf
    if (sp && m.bus === 'gun' && sp.occ < 0.5) {
      const f = c.createBiquadFilter();
      f.type = 'highshelf';
      f.frequency.value = 3800;
      f.gain.value = 8 * (1 - 2 * sp.occ);
      head.connect(f);
      head = f;
      nodes.push(f);
    }
    head.connect(vg);

    const busName = o.bus || m.bus || 'world';
    const gun = busName === 'gun';
    const bus = { gun: this.gunBus, body: this.bodyBus, amb: this.eventBus, head: this.headBus }[busName] || this.worldBus;
    if (sp) {
      const p = c.createPanner();
      p.panningModel = 'HRTF';
      p.distanceModel = 'inverse';
      p.rolloffFactor = 0;
      if (p.positionX) {
        if (o.endX != null) {
          p.positionX.setValueAtTime(o.pos.x, when);
          p.positionX.linearRampToValueAtTime(o.endX, when + dur);
        } else p.positionX.value = o.pos.x;
        p.positionY.value = o.pos.y;
        p.positionZ.value = o.pos.z;
      } else p.setPosition(o.pos.x, o.pos.y, o.pos.z);
      vg.connect(p);
      p.connect(bus);
      nodes.push(p);
    } else if (o.pan && c.createStereoPanner) {
      const p = c.createStereoPanner();
      p.pan.value = o.pan;
      vg.connect(p);
      p.connect(bus);
      nodes.push(p);
    } else vg.connect(bus);

    // Hallanteil: entfernte und verdeckte Quellen kommen relativ stärker über den Raum
    const send = (o.send ?? m.send ?? 0);
    if (send > 0) {
      const s = c.createGain();
      let sg = send;
      if (sp) sg *= Math.min(2.4, 1 + sp.d / 14) * (1 + sp.occ * 0.8);
      s.gain.value = sg;
      vg.connect(s);
      const env = ENVS.includes(o.env) ? o.env : this.env;
      s.connect((gun ? this.shotReverb : this.reverb)[env]);
      if (o.slap && env === 'outdoor') s.connect(this.slapIn);
      nodes.push(s);
    }

    const voice = { src, gain: vg, level: g, group, prio: m.prio ?? 3, start: when, end: when + dur, nodes, stopped: false };
    src.onended = () => this._release(voice);
    src.start(when, offset);
    this.voices.push(voice);
    return voice;
  }

  _release(v) {
    const i = this.voices.indexOf(v);
    if (i >= 0) this.voices.splice(i, 1);
    for (const n of v.nodes) {
      try {
        n.disconnect();
      } catch { /* schon getrennt */ }
    }
  }

  _stopVoice(v, fade = 0.025) {
    if (v.stopped) return;
    v.stopped = true;
    const now = this.ctx.currentTime;
    v.gain.gain.cancelScheduledValues(now);
    v.gain.gain.setTargetAtTime(0, now, fade / 3);
    try {
      v.src.stop(Math.max(now, v.start) + fade);
    } catch { /* bereits gestoppt */ }
  }

  _limit(group, max = 4, prio = 3) {
    const now = this.ctx.currentTime;
    for (let i = this.voices.length - 1; i >= 0; i--) if (this.voices[i].end < now - 0.1) this._release(this.voices[i]);
    const same = this.voices.filter((v) => v.group === group && !v.stopped).sort((a, b) => a.start - b.start);
    while (same.length >= max) this._stopVoice(same.shift());
    const alive = this.voices.filter((v) => !v.stopped);
    if (alive.length >= 56) {
      alive.sort((a, b) => a.prio - b.prio || a.start - b.start);
      if (alive[0].prio <= prio) this._stopVoice(alive[0]);
    }
  }

  // Welt kurz wegdrücken (AGC-Pumpen)
  _duck(depthDb, release = 0.22, hold = 0.05, at = 0) {
    const t = this.ctx.currentTime + at;
    for (const [node, k] of [[this.duck, 1], [this.bodyDuck, 0.6]]) {
      node.gain.cancelScheduledValues(t);
      node.gain.setTargetAtTime(dB(-depthDb * k), t, 0.004);
      node.gain.setTargetAtTime(1, t + hold, release);
    }
  }

  // ------------------------------------------------------------------ Hörer, Raum

  setListener(pos, forward, up = { x: 0, y: 1, z: 0 }) {
    if (!pos || !forward) return;
    const l = this.listener;
    l.pos.x = pos.x; l.pos.y = pos.y; l.pos.z = pos.z;
    l.fwd.x = forward.x; l.fwd.y = forward.y; l.fwd.z = forward.z;
    l.up.x = up.x; l.up.y = up.y; l.up.z = up.z;
    const al = this.ctx?.listener;
    if (!al) return;
    if (al.positionX) {
      // Direktes Setzen statt Automationsliste, sonst wächst diese in jedem Frame
      al.positionX.value = pos.x;
      al.positionY.value = pos.y;
      al.positionZ.value = pos.z;
      al.forwardX.value = forward.x;
      al.forwardY.value = forward.y;
      al.forwardZ.value = forward.z;
      al.upX.value = up.x;
      al.upY.value = up.y;
      al.upZ.value = up.z;
    } else {
      al.setPosition(pos.x, pos.y, pos.z);
      al.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
  }

  setOcclusion(fn) {
    this.occlusionFn = typeof fn === 'function' ? fn : null;
  }

  setEnvironment(env) {
    if (!ENVS.includes(env) || env === this.env) return;
    this.env = env;
    if (this.ctx) this._applyEnv(false);
  }

  _applyEnv(immediate) {
    const [cut, level, room] = ENV_AMB[this.env];
    const t = this.ctx.currentTime;
    const set = (param, v) => {
      param.cancelScheduledValues(t);
      if (immediate) param.setValueAtTime(v, t);
      else param.setTargetAtTime(v, t, 0.25);
    };
    set(this.ambLP.frequency, Math.min(cut, this.ctx.sampleRate * 0.45));
    set(this.ambEnvGain.gain, dB(level));
    set(this.roomToneGain.gain, this.env === 'outdoor' ? 0 : dB(room));
  }

  // ------------------------------------------------------------------ Waffen

  gunshot({ weapon = 'rifle', pos = null, env = this.env } = {}) {
    if (!this._ready()) return;
    const outdoor = env === 'outdoor';
    const now = this.ctx.currentTime;
    if (!pos && weapon !== 'enemy') {
      const w = weapon === 'pistol' ? 'pistol' : 'rifle';
      this._duck(20, 0.4, 0.12);
      const rapid = this.lastOwnShot >= 0 && now - this.lastOwnShot < 0.16;
      this.lastOwnShot = now;
      // im Feuerstoß treten die vorigen Schüsse zurück, damit jeder Anriss einzeln steht
      for (const v of this.voices) {
        if (v.group === 'own_shot' && !v.stopped && v.start < now) v.gain.gain.setTargetAtTime(v.level * 0.16, now, 0.006);
      }
      const shot = this.play(`shot_${w}`, { env, slap: true, group: 'own_shot' });
      // Folgeschüsse bleiben kurz (Anriss, dann Platz für den nächsten); der Einzelschuss behält seinen vollen Körper
      if (shot && rapid) shot.gain.gain.setTargetAtTime(shot.level * 0.4, shot.start + 0.025, 0.012);
      this.play(`shot_${w}_mech`, { delay: 0.004, env, group: 'own_mech' });
      // Fahne: im Feuerstoß nur die jüngste stehen lassen
      for (const v of this.ownTails) if (this.voices.includes(v)) this._stopVoice(v, 0.09);
      const tail = this.play(`tail_${w}_${outdoor ? 'out' : 'in'}`, { env, delay: outdoor ? 0.045 : 0.006, group: 'own_tail' });
      this.ownTails = tail ? [tail] : [];
      // im Feuerstoß blüht der Raum erst nach dem Anriss auf
      if (tail && rapid) {
        tail.gain.gain.setValueAtTime(tail.level * 0.35, tail.start);
        tail.gain.gain.setTargetAtTime(tail.level, tail.start + 0.075, 0.025);
      }
      // Pfeifen und taube Ohren: die Welt wird dumpf, der Schuss selbst nie
      const [ring, deaf] = EARS[env] || EARS.room;
      this._ears(ring * (w === 'rifle' ? 1 : 0.7), deaf * (w === 'rifle' ? 1 : 0.85), 1, 2.8);
      this.heartBoost = Math.min(1, this.heartBoost + 0.04);
      return;
    }
    const p = pos || this.listener.pos;
    const sp = this._spatial(p, MIX.shot_enemy);
    const near = clamp(1 - (sp.d - 12) / 26);
    if (near > 0.05) this.play('shot_enemy', { pos: p, env, travel: true, slap: true, db: 20 * Math.log10(near) });
    if (near < 0.95) this.play('shot_enemy_far', { pos: p, env, travel: true, slap: true, db: 20 * Math.log10(1 - near) });
    this.play(`tail_enemy_${outdoor ? 'out' : 'in'}`, { pos: p, env, travel: true, delay: outdoor ? 0.04 : 0.008 });
    const open = 1 - 0.6 * sp.occ;
    if (sp.d < 14) this._duck(14 * (1 - sp.d / 14) * open, 0.3, 0.07, sp.d / 343);
    // Nahe Schüsse, vor allem in Räumen, gehen auf die Ohren
    const reach = outdoor ? 4 : 8;
    if (sp.d < reach && sp.occ < 0.5) {
      const k = (1 - sp.d / reach) * open;
      this._ears((outdoor ? 0.18 : 0.35) * k, (outdoor ? 0.4 : 0.65) * k, 1, 3.5);
    }
  }

  bulletCrack(pos) {
    if (!this._ready()) return;
    this.play('crack', { pos: pos || this.listener.pos });
    this._duck(3, 0.12, 0.02);
    this.heartBoost = Math.min(1, this.heartBoost + 0.12);
  }

  impact(pos, surface = 'concrete') {
    if (!this._ready() || !pos) return;
    const s = IMPACT_SURFACES.includes(surface) ? surface : 'concrete';
    this.play(`impact_${s}`, { pos, group: 'impact', travel: true });
  }

  casing(pos, surface = 'concrete', weapon = 'rifle') {
    if (!this._ready()) return;
    const set = CASING_SET[surface] || 'casing_hard';
    this.play(set, { pos, group: 'casing', rate: weapon === 'pistol' ? 1.18 : 1, db: weapon === 'pistol' ? -2 : 0 });
  }

  // ------------------------------------------------------------------ Bewegung, Foley

  footstep(pos, surface = 'concrete', intensity = 0.5, gait = 'walk') {
    if (!this._ready()) return;
    const s = STEP_SURFACE[surface] || surface;
    let name = `step_${['wood', 'concrete', 'tile', 'metal', 'glass', 'dirt', 'grass', 'gravel', 'fabric'].includes(s) ? s : 'concrete'}`;
    // eigene Aufnahmen fürs Rennen, wo es sie gibt
    if (gait === 'sprint' && this.bank[`${name}_run`]) name = `${name}_run`;
    const self = !pos;
    const k = clamp(intensity);
    const G = {
      sneak: { db: -9, rate: 0.92, lp: 3800, gear: 0.15, cloth: 0.35 },
      walk: { db: 0, rate: 1, lp: 20000, gear: 0.4, cloth: 0.5 },
      sprint: { db: 4.5, rate: 1.05, lp: 20000, gear: 1, cloth: 0.7 },
      land: { db: 6, rate: 0.9, lp: 20000, gear: 1, cloth: 1 },
    }[gait] || { db: 0, rate: 1, lp: 20000, gear: 0.4, cloth: 0.5 };
    const db = G.db + lerp(-5, 2, k);
    const m = self ? MIX.step : MIX.step_other;
    const base = { pos, mix: m, group: self ? 'step_self' : 'step', rate: G.rate, lp: G.lp };
    this.play(name, { ...base, db });
    if (self && s === 'wood') this._boardCreak(gait, k);
    if (gait === 'land') {
      this.play(name, { ...base, db: db - 3, delay: 0.035 + this.rnd() * 0.03 });
      this.play('body_fall', { pos, db: -13, lp: 900, rate: 1.25 });
    }
    // beim eigenen Schritt halb so oft: die Spiel-Engine legt selbst Rascheln dazu
    const share = self ? 0.5 : 1;
    if (this.rnd() < G.gear * share) this.play('gear', { pos, db: db * 0.6, delay: 0.01 + this.rnd() * 0.04 });
    if (this.rnd() < G.cloth * share) this.play('cloth', { pos, db: db * 0.6, delay: this.rnd() * 0.08 });
    if (self) this.play('handling', { db: db * 0.7 });
  }

  _boardCreak(gait, weight) {
    const now = this.ctx.currentTime;
    if (now < this.boardNext) return;
    const { x, y, z } = this.listener.pos;
    // Manche Dielen geben am selben Ort immer wieder nach. Leichte Schritte sind leiser.
    const plank = Math.sin(Math.floor(x * 1.3) * 51.3 + Math.floor(z * 2.8) * 17.7) * 43758.5453;
    const loose = plank - Math.floor(plank);
    if (loose < 0.68 - 0.14 * weight) return;
    const pos = { x: x + 0.24 * (this.rnd() - 0.5), y: y - (this.player.crouched ? 0.85 : 1.33), z };
    this.play('creak', {
      pos, bus: 'world', group: 'floorboard', rate: 0.77 + loose * 0.26,
      db: (gait === 'sneak' ? -4 : 2) + 4 * weight, delay: 0.05 + this.rnd() * 0.15,
    });
    this.boardNext = now + 1.35 + this.rnd() * 1.95;
    this.creakNext = Math.max(this.creakNext, now + 3.6);
  }

  foley(name, pos = null) {
    if (!this._ready() || !MIX[name]) return;
    if (name === 'door_kick' || name === 'door_slam') {
      this.play(name, { pos });
      if (pos) {
        const sp = this._spatial(pos, MIX[name]);
        if (sp.d < 5) this._duck(4, 0.2);
      }
      return;
    }
    if (name === 'door_open') {
      this.play('door_open', { pos });
      if (this.rnd() < 0.7) this.play('door_creak', { pos, db: -3, delay: 0.12 });
      return;
    }
    this.play(name, { pos });
    // Handgriffe an der Waffe rascheln immer ein wenig mit
    if (!pos && /^(mag_|ads_|weapon_|charging|bolt_|slide_)/.test(name)) {
      this.play('cloth', { db: name.startsWith('weapon_') ? 3 : -3, delay: this.rnd() * 0.05 });
      if (name === 'weapon_switch' || name === 'weapon_raise' || name === 'mag_stow') this.play('gear', { db: 0, delay: 0.05 });
    }
  }

  // ------------------------------------------------------------------ Stimmen, Spieler

  voice(pos, type = 'combat', speakerId = 0) {
    if (!this._ready() || !pos) return;
    const t = ['alert', 'combat', 'contact', 'reload', 'pain', 'death', 'search'].includes(type) ? type : 'combat';
    const h = hashId(speakerId);
    const now = this.ctx.currentTime;
    const cur = this.speakers.get(speakerId);
    const urgent = t === 'pain' || t === 'death';
    if (cur && cur.end > now) {
      if (!urgent) return;
      this._stopVoice(cur, 0.03);
    }
    const v = this.play(`vo_${t}`, {
      pos,
      group: 'vo',
      actor: h % 997,
      rate: 0.93 + ((h >>> 10) % 15) / 100,
      db: t === 'search' ? -6 : t === 'death' ? 1 : 0,
    });
    if (v) this.speakers.set(speakerId, v);
  }

  playerHurt(amount01 = 0.3, dirPos = null) {
    if (!this._ready() || this.dead) return;
    const a = clamp(amount01);
    let pan = 0;
    if (dirPos) {
      const { pos, fwd } = this.listener;
      const dx = dirPos.x - pos.x;
      const dz = dirPos.z - pos.z;
      const len = Math.hypot(dx, dz) || 1;
      pan = clamp((dx * -fwd.z + dz * fwd.x) / len, -1, 1) * 0.6;
    }
    this._duck(6 + 8 * a, 0.35, 0.08);
    this.play('impact_flesh', { db: 4 + 4 * a, pan, group: 'hurt' });
    this.play('player_pain', { delay: 0.07, db: lerp(-4, 2, a) });
    this.play('gear', { db: 4, delay: 0.02 });
    this._ears(0.1 + 0.25 * a, 0.3 + 0.35 * a, 1);
    this.heartBoost = Math.min(1, this.heartBoost + 0.35 + 0.4 * a);
  }

  playerDeath() {
    if (!this._ready() || this.dead) return;
    this.dead = true;
    const t = this.ctx.currentTime;
    this.play('player_death', {});
    this.play('body_fall', { delay: 0.55, db: 4 });
    this.play('gear', { delay: 0.6, db: 6 });
    this.play('glitch', { delay: 1.25 });
    this.gunDuck.gain.cancelScheduledValues(t);
    this.gunDuck.gain.setTargetAtTime(0.25, t + 0.4, 0.3);
    this.gunDuck.gain.setTargetAtTime(0, t + 1.25, 0.08);
    for (const node of [this.duck, this.bodyDuck]) {
      node.gain.cancelScheduledValues(t);
      node.gain.setTargetAtTime(0.25, t + 0.4, 0.3);
      node.gain.setTargetAtTime(0, t + 1.25, 0.08);
    }
    this.deafLP.frequency.cancelScheduledValues(t);
    this.deafLP.frequency.setTargetAtTime(600, t, 0.35);
    this.tinGain.gain.cancelScheduledValues(t);
    this.tinGain.gain.setTargetAtTime(dB(-22), t, 0.2);
    this.tinGain.gain.setTargetAtTime(0, t + 1.25, 0.05);
    this.ownTails = [];
    this.lastOwnShot = -1;
  }

  // Gehör: ring = Pfeifen, deaf = Dumpfheit der übrigen Klänge; beides klingt selbsttätig ab
  _ears(addRing, deaf, cap = 1, tau = 6) {
    const t = this.ctx.currentTime;
    const ringNow = this.ring.level * Math.exp(-Math.max(0, t - this.ring.t - 0.3) / this.ring.tau);
    const deafNow = this.deaf.level * Math.exp(-Math.max(0, t - this.deaf.t - 0.3) / 1.2);
    const ring = Math.max(ringNow, Math.min(cap, ringNow + addRing));
    const dull = Math.max(deafNow, Math.min(1, deaf));
    this.ring = { level: ring, t, tau: addRing > 0 ? (ringNow > 0.05 ? Math.max(this.ring.tau, tau) : tau) : this.ring.tau };
    this.deaf = { level: dull, t };
    if (this.dead) return;
    const g = this.tinGain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(dB(-11) * Math.min(1, ring), t + 0.02, 0.05);
    g.setTargetAtTime(0, t + 0.3, this.ring.tau);
    const top = Math.min(20000, this.ctx.sampleRate * 0.45);
    const f = this.deafLP.frequency;
    f.cancelScheduledValues(t);
    f.setTargetAtTime(top * (800 / top) ** dull, t, 0.012);
    f.setTargetAtTime(top, t + 0.3, 1.2);
    this.deafGain.gain.cancelScheduledValues(t);
    this.deafGain.gain.setTargetAtTime(1 - 0.45 * dull, t, 0.012);
    this.deafGain.gain.setTargetAtTime(1, t + 0.3, 1.2);
  }

  tinnitus(amount01 = 0.7) {
    if (!this._ready()) return;
    const a = clamp(amount01);
    if (a <= 0) return;
    const t = this.ctx.currentTime;
    const cur = this.ring.level * Math.exp(-Math.max(0, t - this.ring.t - 0.3) / this.ring.tau);
    this._ears(Math.max(0, a - cur), a, 1);
  }

  setPlayerState(s = {}) {
    Object.assign(this.player, s);
    if (this.dead && this.player.health > 0) this._revive();
  }

  _revive() {
    this.dead = false;
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const p of [this.duck.gain, this.bodyDuck.gain, this.deafGain.gain, this.gunDuck.gain]) {
      p.cancelScheduledValues(t);
      p.setValueAtTime(1, t);
    }
    this.deafLP.frequency.cancelScheduledValues(t);
    this.deafLP.frequency.setValueAtTime(Math.min(20000, this.ctx.sampleRate * 0.45), t);
    this.tinGain.gain.cancelScheduledValues(t);
    this.tinGain.gain.setValueAtTime(0, t);
    this.ring = { level: 0, t, tau: 3 };
    this.deaf = { level: 0, t };
  }

  // ------------------------------------------------------------------ Ambiente

  ambience(kind) {
    if (kind !== 'day' && kind !== 'night') return;
    if (this.ambKind === kind && this._loops.main) return;
    this.ambKind = kind;
    if (!this._ensureContext()) return;
    this._startLoop('main', `amb_${kind}`, this.ambBed);
    if (!this._loops.room) this._startLoop('room', 'amb_room', this.roomBed);
    if (!this._loops.wind) this._startLoop('wind', 'amb_wind', this.windBed);
    if (!this._loops.rain) this._startLoop('rain', 'amb_rain', this.rainBed);
    this._entry('traffic');
    this._updateWeather(this.ctx.currentTime);
  }

  setWeather(intensity) {
    this.weather = clamp(+intensity || 0);
  }

  _updateWeather(now) {
    if (now < this.weatherNext) return;
    this.weatherNext = now + 0.12;
    const rain = this.weather;
    if (now >= this.gustNext) {
      this.gust = 0.44 + this.rnd() * 0.56;
      this.gustNext = now + lerp(4, 1.1, rain) + this.rnd() * 2.2;
    }
    // Langsame Böen, schneller einsetzender Regen. Beide werden im Haus gedämpft.
    this.windBed.gain.setTargetAtTime((0.18 + 0.89 * rain) * this.gust, now, 0.82);
    this.rainBed.gain.setTargetAtTime(rain * (0.78 + 0.22 * this.gust), now, 0.28);
    if (rain < 0.09 || now < this.tapNext || !this._ready()) return;
    const L = this.listener.pos;
    let best = Infinity, pos;
    for (const [x, y, z] of LEDGES) {
      const d = ((L.x - x) ** 2 + (L.z - z) ** 2) * (0.65 + this.rnd());
      if (d < best) { best = d; pos = { x, y, z }; }
    }
    if (best < 90) this.play('rain_tap', { pos, db: -9 * (1 - rain) });
    this.tapNext = now + (0.13 + this.rnd() ** 2 * 0.78) / rain;
  }

  _startLoop(slot, name, dest) {
    const c = this.ctx;
    const e = this._entry(name);
    const t = c.currentTime;
    const old = this._loops[slot];
    if (old) {
      this._fadingLoops.add(old);
      old.src.onended = () => {
        old.gain.disconnect();
        this._fadingLoops.delete(old);
      };
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setTargetAtTime(0, t, 0.5);
      old.src.stop(t + 2.5);
    }
    const src = c.createBufferSource();
    src.buffer = e.buffers[0];
    src.loop = true;
    const lp = e.loop || { start: 0.1, length: src.buffer.duration - 0.2 };
    src.loopStart = lp.start;
    src.loopEnd = lp.start + lp.length;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(dB(mixFor(name).rms - FILE_RMS), t + 1.2);
    src.connect(g);
    g.connect(dest);
    src.start(t, lp.start + this.rnd() * lp.length * 0.9);
    this._loops[slot] = { src, gain: g, fallback: !!e.synth };
  }

  _stopLoops() {
    for (const loop of [...Object.values(this._loops), ...this._fadingLoops]) {
      try {
        loop.src.onended = null;
        loop.gain.disconnect();
        loop.src.stop();
      } catch { /* egal */ }
    }
    this._loops = {};
    this._fadingLoops.clear();
    for (const g of [this.windBed.gain, this.rainBed.gain]) {
      g.cancelScheduledValues(this.ctx.currentTime);
      g.setValueAtTime(0, this.ctx.currentTime);
    }
  }

  // ------------------------------------------------------------------ Takt

  update(dt = 1 / 60) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime;
    this._updateBody(now, clamp(dt, 0, 0.25));
    this._updateAmbient(now);
  }

  _updateBody(now, dt) {
    if (this.dead) return;
    const p = this.player;
    this.heartBoost *= Math.exp(-dt / 6);
    const target = clamp(Math.max(p.exertion || 0, (p.stress || 0) * 0.92, (1 - (p.health ?? 1)) * 0.85));
    // Aufregung steigt schnell, beruhigt sich langsam
    this.arousal += (target - this.arousal) * (1 - Math.exp(-dt / (target > this.arousal ? 1.2 : 6)));
    const a = this.arousal;

    if (p.holdingBreath) {
      if (!this.wasHolding) {
        this.wasHolding = true;
        for (const v of this.voices) if (v.group === 'breath') this._stopVoice(v, 0.15);
      }
      this.breathNext = now + 0.1;
    } else {
      if (this.wasHolding) {
        this.wasHolding = false;
        this.play('gasp', { db: -4 + 8 * a });
        this.breathNext = now + 0.75;
        this.breathIn = false;
      }
      if (this.breathNext < now - 1) this.breathNext = now;
      if (now + 0.1 >= this.breathNext) {
        const set = a < 0.34 ? 'calm' : a < 0.7 ? 'heavy' : 'panic';
        const bpm = lerp(13, 46, a ** 1.2);
        const cycle = (60 / bpm) * (0.9 + this.rnd() * 0.2);
        const part = this.breathIn ? 'in' : 'out';
        const share = this.breathIn ? 0.42 : 0.58;
        const nominal = { calm: [1.5, 1.8], heavy: [0.75, 0.95], panic: [0.42, 0.5] }[set][this.breathIn ? 0 : 1];
        // Tempo nur leicht über die Abspielrate angleichen
        const rate = clamp(nominal / (cycle * share), 0.85, 1.2);
        const crouch = p.crouched && a < 0.4 ? -3 : 0;
        this.play(`breath_${set}_${part}`, {
          group: 'breath',
          delay: Math.max(0, this.breathNext - now),
          rate,
          db: crouch + (set === 'calm' ? a * 8 : (a - (set === 'heavy' ? 0.5 : 0.85)) * 10),
        });
        this.breathNext += cycle * share;
        this.breathIn = !this.breathIn;
      }
    }

    const hurt = clamp((0.65 - (p.health ?? 1)) / 0.65);
    const heart = clamp(Math.max(hurt, ((p.stress || 0) - 0.3) / 0.7, ((p.exertion || 0) - 0.55) / 0.45, this.heartBoost * 0.85));
    if (heart > 0.06) {
      const bpm = lerp(72, 158, clamp(Math.max(heart, a)));
      if (this.heartNext < now - 0.5) this.heartNext = now + 0.05;
      if (now + 0.1 >= this.heartNext) {
        this.play('heartbeat', {
          delay: Math.max(0, this.heartNext - now),
          db: lerp(-14, 0, heart) + (p.holdingBreath ? 3 : 0),
          rate: bpm > 125 ? 1.12 : 1,
        });
        this.heartNext += 60 / bpm;
      }
    }
  }

  _updateAmbient(now) {
    if (!this.ambKind) return;
    this._updateWeather(now);
    if (!this.trafficNext) this.trafficNext = now + 3.8 + this.rnd() * 5;
    if (now >= this.trafficNext) {
      // Auf der Straße südlich des Hofs, in der Nacht mit längeren Pausen.
      const x = this.rnd() < 0.5 ? -52 : 52;
      this.play('traffic', { pos: { x, y: 0.7, z: 28 + this.rnd() * 5 }, endX: -x, db: 2 * this.weather });
      this.trafficNext = now + (this.ambKind === 'day' ? 18 + this.rnd() * 22 : 36 + this.rnd() * 43);
    }
    const L = this.listener.pos;
    const around = (rMin, rMax, y) => {
      const a = this.rnd() * Math.PI * 2;
      const r = lerp(rMin, rMax, this.rnd());
      return { x: L.x + Math.cos(a) * r, y: L.y + y, z: L.z + Math.sin(a) * r };
    };
    if (!this.eventNext) this.eventNext = now + 2 + this.rnd() * 4;
    if (now >= this.eventNext) {
      const out = ENV_AMB[this.env][3];
      if (this.ambKind === 'day' && this.rnd() < 0.78) this.play('bird', { pos: around(8, 28, 2 + this.rnd() * 5), db: out * 0.5 - this.weather * 12 });
      else this.play('distant', { pos: around(40, 90, 0), db: out * 0.5 });
      this.eventNext = now + (this.ambKind === 'day' ? 2.5 + this.rnd() * 6 + this.weather * 6 : 14 + this.rnd() * 22);
    }
    if (!this.creakNext) this.creakNext = now + 5;
    if (now >= this.creakNext) {
      if (this.env !== 'outdoor') this.play('creak', { pos: around(2, 7, this.rnd() * 2 - 0.5), bus: 'world', db: this.ambKind === 'night' ? 3 : -2 });
      this.creakNext = now + (this.ambKind === 'night' ? 5 + this.rnd() * 11 : 12 + this.rnd() * 20);
    }
  }

  // ------------------------------------------------------------------ Steuerung

  setMasterVolume(v) {
    this.volume = clamp(+v || 0, 0, 1);
    if (this.master) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
  }

  setRingingEnabled(enabled) {
    this.ringingEnabled = !!enabled;
    if (!this.ringingOutput) return;
    const g = this.ringingOutput.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    if (this.ctx.state === 'running') g.setTargetAtTime(+this.ringingEnabled, t, 0.005);
    else g.setValueAtTime(+this.ringingEnabled, t);
  }

  stopAll() {
    if (this.ctx) {
      for (const v of [...this.voices]) this._stopVoice(v, 0.02);
      this._stopLoops();
    }
    this.ambKind = null;
    this.speakers.clear();
    this._revive();
    const keep = this.ctx?.currentTime ?? 0;
    this._resetState();
    this.ring.t = this.deaf.t = keep;
  }
}

// Laden mit Zeitlimit und Wiederholung: abgebrochene oder hängende Verbindungen dürfen load() nicht blockieren
async function fetchData(url, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 8000 * attempt);
    try {
      const r = await fetch(url, { signal: abort.signal });
      if (r.ok) return await r.arrayBuffer();
      throw Object.assign(new Error(`HTTP ${r.status}`), { final: r.status < 500 });
    } catch (e) {
      if (e.final || attempt >= tries) throw e;
      await new Promise((res) => setTimeout(res, 200 * attempt));
    } finally {
      clearTimeout(timer);
    }
  }
}

// Erstes hörbares Sample: MP3-Dekoder lassen je nach Browser einen kurzen Vorlauf stehen
function onsetOf(buf) {
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  const thr = Math.max(0.0008, peak * 0.004);
  let i = 0;
  while (i < d.length && Math.abs(d[i]) < thr) i++;
  return Math.max(0, i - Math.floor(buf.sampleRate * 0.001)) / buf.sampleRate;
}
