// Messungen für src/audio.js mit OfflineAudioContext: entsteht Signal, übersteuert nichts, wächst nichts an?
import { createAudio } from '../src/audio.js';

const RATE = 44100;
const STEP = 1 / 30;

export const EVENT_NAMES = [
  'splash', 'douse', 'ignite', 'extinguished', 'bloom', 'shard', 'power', 'light', 'arrive', 'steam', 'rock',
  'burst', 'meteor', 'hit', 'defeated', 'drown', 'freeze', 'melt', 'rain', 'absorb', 'goal', 'win', 'lose',
];
export const TOOL_CASES = [
  ['tide', 1], ['tide', -1], ['cloud', 1], ['cloud', -1], ['frost', 1], ['frost', -1],
];

const db = (v) => (v > 0 ? Math.round(200 * Math.log10(v)) / 10 : -999);

// script(audio, t, dt) wird alle 33 ms während des Renderns aufgerufen
async function render(seconds, script, options = {}) {
  const context = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
  const audio = createAudio({ context, ...options });
  audio.unlock();
  let maxVoices = 0;
  let maxNodes = 0;
  let error = null;
  const run = (t) => {
    try {
      script(audio, t, STEP);
      const s = audio.debug.stats();
      maxVoices = Math.max(maxVoices, s.voices);
      maxNodes = Math.max(maxNodes, s.liveNodes);
    } catch (e) {
      error = e;
    }
  };
  for (let i = 1; i * STEP < seconds - STEP; i++) {
    context.suspend(i * STEP).then(() => {
      run(i * STEP);
      context.resume();
    });
  }
  run(0);
  const buffer = await context.startRendering();
  if (error) throw error;
  // ausstehende onended-Meldungen abwarten
  await new Promise((resolve) => setTimeout(resolve, 60));
  return { buffer, audio, maxVoices, maxNodes, end: audio.debug.stats() };
}

function analyse(buffer, from = 0, to = buffer.duration) {
  const a = Math.floor(from * buffer.sampleRate);
  const b = Math.min(buffer.length, Math.floor(to * buffer.sampleRate));
  let peak = 0;
  let sum = 0;
  let jump = 0;
  let bad = 0;
  let clipped = 0;
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = a; i < b; i++) {
      const v = d[i];
      if (!Number.isFinite(v)) bad++;
      const m = Math.abs(v);
      if (m > peak) peak = m;
      if (m >= 0.999) clipped++;
      sum += v * v;
      if (i > a) jump = Math.max(jump, Math.abs(v - d[i - 1]));
    }
  }
  const rms = Math.sqrt(sum / ((b - a) * buffer.numberOfChannels));
  return { peak, rms, peakDb: db(peak), rmsDb: db(rms), jump, bad, clipped };
}

// grobe Verteilung der Energie auf vier Frequenzbänder (in Prozent)
function bands(buffer) {
  const size = 4096;
  const data = buffer.getChannelData(0);
  const edges = [250, 2000, 6000];
  const out = [0, 0, 0, 0];
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  for (let start = 0; start + size <= data.length; start += size) {
    for (let i = 0; i < size; i++) {
      re[i] = data[start + i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
      im[i] = 0;
    }
    fft(re, im);
    for (let k = 1; k < size / 2; k++) {
      const f = (k * buffer.sampleRate) / size;
      const band = f < edges[0] ? 0 : f < edges[1] ? 1 : f < edges[2] ? 2 : 3;
      out[band] += re[k] * re[k] + im[k] * im[k];
    }
  }
  const total = out.reduce((s, v) => s + v, 0) || 1;
  return out.map((v) => Math.round((100 * v) / total));
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const angle = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) {
      for (let k = 0; k < len / 2; k++) {
        const cos = Math.cos(angle * k);
        const sin = Math.sin(angle * k);
        const p = i + k;
        const q = p + len / 2;
        const x = re[q] * cos - im[q] * sin;
        const y = re[q] * sin + im[q] * cos;
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
      }
    }
  }
}

const state = (extra = {}) => ({ energy: 0, fast: 0, tool: 'tide', action: 0, power: 0, playing: true, ...extra });

export async function measureAll(log = () => {}) {
  const rows = [];
  const checks = [];
  const row = (name, buffer, from, to, extra = {}) => {
    const r = analyse(buffer, from, to);
    rows.push({ name, ...r, ...extra });
    log(rows[rows.length - 1]);
    return r;
  };
  const check = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail: String(detail) });

  // 1. Schnittstelle und Stille vor unlock()
  {
    const context = new OfflineAudioContext(2, RATE, RATE);
    const audio = createAudio({ context });
    audio.setMuted(true);
    audio.setMuted(false);
    audio.music('menu');
    audio.update(state({ energy: 50 }), STEP);
    audio.event('splash', { x: 100, y: 50, speed: 30 });
    check('vor unlock(): keine Engine, kein Fehler', audio.debug === null);
    const keys = Object.keys(audio).join(',');
    check('API-Form', keys === 'unlock,setMuted,muted,update,event,music', keys);
    const buffer = await context.startRendering();
    check('vor unlock(): still', analyse(buffer).peak === 0);
  }

  // 2. Limiter: Verstärkung eines leisen Signals soll etwa 1 sein
  for (const level of [0.03, 0.1, 1.5]) {
    const context = new OfflineAudioContext(2, RATE * 2, RATE);
    const audio = createAudio({ context, ambience: false });
    audio.unlock();
    const osc = context.createOscillator();
    osc.frequency.value = 440;
    const g = context.createGain();
    g.gain.value = level;
    osc.connect(g);
    g.connect(audio.debug.mix);
    osc.start();
    const r = analyse(await context.startRendering(), 1, 2);
    rows.push({ name: `Sinus ${level} durch die Summe`, ...r });
    if (level === 0.1) check('Summe: leise Signale etwa unverändert', r.peak > 0.07 && r.peak < 0.14, r.peak.toFixed(3));
    if (level === 1.5) check('Summe: Überpegel wird begrenzt', r.peak < 0.95, r.peak.toFixed(3));
  }

  // 3. Wasser folgt energy/fast
  const waterCases = [
    ['Wasser Titel (playing=false)', state({ playing: false, energy: 300, fast: 2000 })],
    ['Wasser ruhig', state({ energy: 0.5 })],
    ['Wasser bewegt', state({ energy: 20, fast: 150 })],
    ['Wasser wild', state({ energy: 250, fast: 1800 })],
  ];
  const water = [];
  for (const [name, s] of waterCases) {
    const { buffer } = await render(8, (audio) => audio.update(s, STEP));
    water.push(row(name, buffer, 2, 8, { bands: bands(buffer) }));
  }
  check('Wasser: Signal vorhanden', water[1].rmsDb > -50, water[1].rmsDb);
  check('Wasser: wird mit Bewegung lauter', water[1].rms < water[2].rms && water[2].rms < water[3].rms,
    `${water[1].rmsDb} < ${water[2].rmsDb} < ${water[3].rmsDb}`);

  // 4. Werkzeuge (ohne Meeresrauschen, damit nur der Werkzeugklang zählt)
  for (const [tool, action] of TOOL_CASES) {
    let lastRain = -1;
    const { buffer, end } = await render(4.5, (audio, t) => {
      const on = t > 0.2 && t < 2.5;
      if (tool === 'cloud' && action === -1 && on && t - lastRain > 0.2) {
        audio.event('rain', { x: 100, y: 40 });
        lastRain = t;
      }
      audio.update(state({ tool, action: on ? action : 0, power: on ? 1 : 0 }), STEP);
    }, { ambience: false });
    const label = `Werkzeug ${tool} ${action > 0 ? '+1' : '-1'}`;
    const r = row(label, buffer, 0.5, 2.5, { bands: bands(buffer) });
    const after = analyse(buffer, 4, 4.5);
    check(`${label}: Signal`, r.peakDb > -34 && r.bad === 0, `${r.peakDb} dB Spitze`);
    check(`${label}: klingt nach Loslassen aus`, after.rms < r.rms * 0.15, `${after.rmsDb} dB, ${end.voices} Stimmen`);
  }

  // 5. Jedes Ereignis einzeln
  for (const name of EVENT_NAMES) {
    let fired = false;
    const { buffer } = await render(3, (audio, t) => {
      if (!fired && t >= 0.1) {
        audio.event(name, { x: 130, y: 60, speed: 34, label: 'Ziel' });
        fired = true;
      }
    }, { ambience: false });
    const r = row(`Ereignis ${name}`, buffer, 0, 3, { bands: bands(buffer) });
    check(`Ereignis ${name}`, r.peakDb > -34 && r.peakDb < -3 && r.bad === 0, `${r.peakDb} dB Spitze`);
  }

  // 6. Musik
  const songs = {};
  for (const mode of ['menu', 'level', 'boss']) {
    const { buffer, end } = await render(18, (audio, t) => {
      if (t === 0) audio.music(mode);
      audio.update(state({ playing: false }), STEP);
    }, { ambience: false });
    songs[mode] = row(`Musik ${mode}`, buffer, 3, 18, { bands: bands(buffer) });
    check(`Musik ${mode}: Signal ohne Übersteuern`, songs[mode].rmsDb > -40 && songs[mode].peakDb < -3,
      `RMS ${songs[mode].rmsDb}, Spitze ${songs[mode].peakDb}, ${end.liveNodes} Knoten`);
  }

  // 7. Moduswechsel, Ausschalten und Stummschalten
  {
    const done = new Set();
    const once = (t, at, fn) => {
      if (t >= at && !done.has(at)) {
        done.add(at);
        fn();
      }
    };
    const { buffer } = await render(20, (audio, t) => {
      once(t, 0, () => audio.music('menu'));
      once(t, 4, () => audio.music('level'));
      once(t, 8, () => audio.setMuted(true));
      once(t, 10, () => audio.setMuted(false));
      once(t, 13, () => audio.music('off'));
      audio.update(state({ playing: false }), STEP);
    }, { ambience: false });
    const steady = analyse(buffer, 2, 3.9);
    const switching = analyse(buffer, 3.9, 6);
    const muting = analyse(buffer, 7.95, 8.4);
    const unmuting = analyse(buffer, 9.95, 10.5);
    const silent = analyse(buffer, 8.6, 9.9);
    const off = analyse(buffer, 19, 20);
    row('Musik mit Wechseln', buffer, 0, 20);
    check('stumm = still', silent.rmsDb < -90, silent.rmsDb);
    check('nach Entstummen wieder Musik', analyse(buffer, 10.5, 13).rmsDb > -45);
    check("music('off') verklingt", off.rmsDb < -55, off.rmsDb);
    const worst = Math.max(switching.jump, muting.jump, unmuting.jump);
    check('keine Sprünge bei Wechsel/Stumm', worst < Math.max(0.05, steady.jump * 2.5),
      `max. Sprung ${worst.toFixed(4)}, sonst ${steady.jump.toFixed(4)}`);
  }

  // 8. Dauerfeuer: alles gleichzeitig, danach Ruhe
  {
    let i = 0;
    const { buffer, maxVoices, maxNodes, end } = await render(40, (audio, t) => {
      if (t === 0) audio.music('boss');
      const busy = t < 25;
      if (busy) {
        for (const name of EVENT_NAMES) audio.event(name, { x: Math.random() * 200, y: 40, speed: 60 });
        for (let k = 0; k < 16; k++) audio.event('splash', { x: Math.random() * 200, y: 40, speed: 10 + Math.random() * 60 });
        const [tool, action] = TOOL_CASES[Math.floor(i / 45) % TOOL_CASES.length];
        audio.update(state({ tool, action, power: 1, energy: 900, fast: 8000 }), STEP);
      } else {
        if (t >= 25 && t < 25 + STEP * 1.5) audio.music('off');
        audio.update(state({ playing: false }), STEP);
      }
      i++;
    });
    const r = row('Dauerfeuer', buffer, 0, 25, { bands: bands(buffer) });
    check('Dauerfeuer: kein Übersteuern', r.clipped === 0 && r.peak < 0.95 && r.bad === 0, `Spitze ${r.peakDb} dB`);
    check('Dauerfeuer: Stimmen begrenzt', maxVoices <= 125, `max. ${maxVoices} Stimmen, ${maxNodes} Knoten`);
    check('Knoten werden wieder abgeräumt', end.liveNodes < 40, `am Ende ${end.liveNodes} (max. ${maxNodes})`);
  }

  // 9. Unsinnige Eingaben dürfen nichts kaputt machen
  {
    const { buffer } = await render(1.5, (audio, t) => {
      audio.update(undefined, undefined);
      audio.update({ energy: NaN, fast: Infinity, tool: 'x', action: NaN, power: NaN, playing: true }, NaN);
      if (t > 0.1) {
        audio.event('splash', { x: NaN, speed: NaN });
        audio.event('goal');
        audio.event('toString', {});
        audio.event('unbekannt', null);
        audio.music('quatsch');
      }
    });
    const r = analyse(buffer);
    check('unsinnige Eingaben: kein NaN', r.bad === 0 && r.peak < 0.95, r.peakDb);
  }

  return { rows, checks };
}
