import { Sketch, RATE, canRender, db, measure, scale, trim, releaseNoise } from './dsp.js';
import { IMPULSES, SHOTS } from './shots.js';
import { LOOPS } from './loops.js';
import { INSTRUMENTS } from './music.js';

/** Both lanes share one gap after every slice that took time, so a frame of a running battle meets at most one of them. */
const GAP = 14; let busy = 0;
const pause = async (ms = 3) => { do await new Promise((r) => setTimeout(r, ms)); while (performance.now() < busy); };

/**
 * Renders every sound once in the background. The graph runs on the browser's own audio thread; what stays on the main thread is cut into
 * slices with a pause in between. Sounds asked for early jump the queue.
 */
export class Bank {
  constructor() {
    this.shots = {}; this.layers = {}; this.instruments = {}; this.impulses = {};
    this.stats = { done: 0, total: 0, bytes: 0, slice: 0, slices: [], ms: 0, failed: 0 };
    this.jobs = []; this.dull = {}; this.started = false; this.ready = new Promise((r) => { this.resolve = r; });
    for (const k in SHOTS) this.shots[k] = [];
    for (const k in LOOPS) this.layers[k] = LOOPS[k].layers.map(() => null);
    const shot = (k) => SHOTS[k].n && Array.from({ length: SHOTS[k].n }, (_, v) => ({ kind: 'shot', name: k, v }));
    const music = Object.keys(INSTRUMENTS).map((name) => ({ kind: 'instrument', name }));
    // First variants of everything, then the score, loops and the remaining variants.
    const all = Object.keys(SHOTS).flatMap(shot);
    this.jobs.push(...all.filter((j) => j.v === 0), ...music.filter((j) => /^(pad|drone|air|felt|glass)/.test(j.name)),
      ...Object.keys(LOOPS).flatMap((k) => LOOPS[k].layers.map((_, v) => ({ kind: 'layer', name: k, v }))), ...all.filter((j) => j.v > 0), ...music.filter((j) => !/^(pad|drone|air|felt|glass)/.test(j.name)));
    this.stats.total = this.jobs.length;
  }

  request(name) {
    const at = this.jobs.findIndex((j) => j.name === name);
    if (at > 0) this.jobs.unshift(this.jobs.splice(at, 1)[0]);
  }

  start(lanes = 2) {
    if (this.started || !canRender) return; this.started = true;
    const t0 = performance.now();
    (async () => {
      this.impulses = await this.renderImpulses(RATE); this.dull = await this.renderImpulses(32000, ['hull', 'room']);
      await Promise.all(Array.from({ length: lanes }, () => this.lane()));
      releaseNoise(); this.dull = {}; this.impulses.hull = null; this.stats.ms = performance.now() - t0; this.resolve(this);
    })();
  }

  async lane() {
    while (this.jobs.length) {
      const job = this.jobs.shift();
      try { await this.run(job); this.stats.done++; } catch (e) { this.stats.failed++; console.warn(`audio: ${job.name}`, e); }
      await pause();
    }
  }

  slice(name, fn) {
    const t = performance.now(), r = fn(), d = performance.now() - t; if (d > 1.5) busy = Math.max(busy, t + d + GAP);
    this.stats.slice = Math.max(this.stats.slice, d); if (d > 5) this.stats.slices.push([name, d]);
    return r;
  }

  /** Convolvers need responses in the rate of their context, so a device that insists on 44.1 kHz gets its own set. */
  async renderImpulses(rate, names = Object.keys(IMPULSES)) {
    if (rate === RATE && this.impulses.space) return this.impulses;
    const out = {};
    for (const name of names) {
      const r = IMPULSES[name];
      out[name] = (await this.draw(name, r, 0, { ...r, rate })).raw; await pause(1);
    }
    return out;
  }

  /** Build one graph and render it. Large recipes are generators and hand the thread back between their parts. */
  async draw(name, recipe, v, options) {
    const s = this.slice(`${name} open`, () => new Sketch(options)), g = this.slice(`${name} build`, () => recipe.make(s, v));
    if (g && g.next) while (!this.slice(`${name} build`, () => g.next()).done) await pause(1);
    const p = this.slice(`${name} start`, () => ({ wait: s.render() }));
    return { s, raw: await p.wait };
  }

  async run({ kind, name, v = 0 }) {
    const r = kind === 'shot' ? SHOTS[name] : kind === 'layer' ? LOOPS[name].layers[v] : INSTRUMENTS[name], loop = kind === 'layer' || !!r.loop;
    const seed = (r.seed || [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) | 0, 7)) + v * 977;
    const { s, raw } = await this.draw(name, r, v, { dur: r.dur, channels: r.channels, rate: r.rate, seed, loop, irs: r.rate === 32000 ? this.dull : this.impulses }); await pause(1);
    const buf = this.slice(`${name} cut`, () => (loop ? s.cutLoop(raw) : trim(s, raw))); await pause(1);
    const m = this.slice(`${name} measure`, () => measure(buf)); await pause(1);
    this.slice(`${name} scale`, () => scale(buf, Math.min(db(r.db - (loop ? m.mean : m.loud)), 1.4 / m.peak)));
    this.stats.bytes += buf.length * buf.numberOfChannels * 4;
    if (kind === 'shot') this.shots[name].push(buf); else if (kind === 'layer') this.layers[name][v] = buf; else this.instruments[name] = buf;
    return buf;
  }
}
