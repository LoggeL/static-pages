import { rng, clamp } from '../math.js';

/**
 * Offline synthesis toolkit. A Sketch wraps one OfflineAudioContext: the graph is built on the main thread in a millisecond or two and rendered
 * on the browser's audio thread, so even long sounds never block a frame.
 */
export const RATE = 48000;
const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
export const canRender = !!Offline;
export const db = (x) => Math.pow(10, x / 20);
export const midi = (n) => 440 * Math.pow(2, (n - 69) / 12);

const NOISE_SECONDS = 10;
const noise = new Map();
/** Shared white noise per sample rate; released once every sound is rendered. */
function whiteNoise(ctx) {
  let b = noise.get(ctx.sampleRate);
  if (!b) {
    const n = Math.round(NOISE_SECONDS * ctx.sampleRate), d = new Float32Array(n);
    let x = 0x9e3779b9 | 0;
    for (let i = 0; i < n; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; d[i] = x * 4.656612875e-10; }
    b = ctx.createBuffer(1, n, ctx.sampleRate); b.copyToChannel(d, 0); noise.set(ctx.sampleRate, b);
  }
  return b;
}
export const releaseNoise = () => { noise.clear(); curves.clear(); };

const curves = new Map();
function tanhCurve(k) {
  let c = curves.get(k);
  if (!c) { c = new Float32Array(2049); for (let i = 0; i < 2049; i++) c[i] = Math.tanh((i / 1024 - 1) * k) / Math.tanh(k); curves.set(k, c); }
  return c;
}

/** Pre-roll of loop renders: filters and tails settle before the kept part begins. */
const PRE = 2.5, SEAM = 0.02;

export class Sketch {
  /**
   * `loop` renders a section that is periodic by construction: every oscillator completes whole cycles and every noise source repeats inside
   * the loop length, so the end runs into the start without a crossfade that would dip or bump.
   */
  constructor({ dur, channels = 1, rate = RATE, seed = 1, loop = false, irs = {} }) {
    this.loop = loop; this.dur = dur; this.irs = irs; this.R = rng(seed);
    this.ctx = new Offline(channels, Math.ceil((loop ? PRE + dur + SEAM : dur) * rate), rate);
    this.rate = rate; this.channels = channels;
    const hp = this.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 18; hp.Q.value = -3;
    hp.connect(this.ctx.destination);
    this.out = this.ctx.createGain(); this.out.connect(hp);
  }

  /** Snap a frequency to whole cycles per loop. */
  q(f) { return this.loop ? Math.max(1, Math.round(f * this.dur)) / this.dur : f; }

  gain(v, to = this.out) { const n = this.ctx.createGain(); n.gain.value = v; n.connect(to); return n; }

  filter(type, f, q, to = this.out, boost = 0) {
    const n = this.ctx.createBiquadFilter(); n.type = type;
    n.frequency.value = clamp(f, 10, this.rate * 0.48); n.Q.value = q; n.gain.value = boost; n.connect(to); return n;
  }
  lp(f, to, res = -3) { return this.filter('lowpass', f, res, to); }
  hp(f, to, res = -3) { return this.filter('highpass', f, res, to); }
  bp(f, q, to) { return this.filter('bandpass', f, q, to); }
  peak(f, q, boost, to) { return this.filter('peaking', f, q, to, boost); }

  /** Saturation. `k` is the gain into a tanh curve: 1 is gentle, 6 is crushed. */
  drive(k, to = this.out, level = 1) {
    const s = this.ctx.createWaveShaper(); s.curve = tanhCurve(4); s.oversample = '2x'; s.connect(this.gain(level, to));
    return this.gain(k / 4, s);
  }

  conv(name, amount, to = this.out) {
    const buffer = this.irs[name];
    if (!buffer) return this.gain(0, to);
    const c = this.ctx.createConvolver(); c.buffer = buffer; c.connect(this.gain(amount, to));
    return this.gain(1, c);
  }

  pan(p, to = this.out) {
    if (this.channels < 2 || !this.ctx.createStereoPanner) return this.gain(1, to);
    const n = this.ctx.createStereoPanner(); n.pan.value = p; n.connect(to); return n;
  }

  /** Percussive envelope: linear attack, exponential decay with time constant tau. */
  perc(t, a, tau, peak, to = this.out) {
    const n = this.gain(0, to), g = n.gain;
    g.setValueAtTime(0, t); g.linearRampToValueAtTime(peak, t + a); g.setTargetAtTime(0, t + a, tau);
    return n;
  }

  /** Piecewise envelope from [time, value] pairs, relative to t. */
  env(param, t, points, exp = false) {
    param.setValueAtTime(points[0][1], t + points[0][0]);
    for (let i = 1; i < points.length; i++) {
      if (exp) param.exponentialRampToValueAtTime(Math.max(1e-4, points[i][1]), t + points[i][0]);
      else param.linearRampToValueAtTime(points[i][1], t + points[i][0]);
    }
    return param;
  }

  /** Gain node that follows a piecewise envelope. */
  swell(t, points, to = this.out) { const n = this.gain(0, to); this.env(n.gain, t, points); return n; }

  color(kind, to) {
    const c = this.ctx;
    if (kind === 'white' || !c.createIIRFilter) return to;
    const n = kind === 'pink'
      ? c.createIIRFilter([0.1996881, -0.3839741, 0.2024508, -0.0176351], [1, -2.494956002, 2.017265875, -0.5221894])
      : c.createIIRFilter([0.09], [1, -Math.exp(-2 * Math.PI * 40 / this.rate)]);
    n.connect(to); return n;
  }

  /** Noise source. In loop sketches it runs all the time and repeats with the loop. */
  noise(t, len, color = 'white', to = this.out) {
    const s = this.ctx.createBufferSource(); s.buffer = whiteNoise(this.ctx); s.loop = true;
    s.connect(this.color(color, to));
    if (this.loop) {
      const period = this.dur > NOISE_SECONDS - 1 ? this.dur / 2 : this.dur;
      const off = Math.floor(this.R() * (NOISE_SECONDS - period) * this.rate) / this.rate;
      s.loopStart = off; s.loopEnd = off + period; s.start(0, off);
    } else { s.start(t, this.R() * (NOISE_SECONDS - 0.5)); s.stop(t + len); }
    return s;
  }

  osc(type, f, t, len, to = this.out) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = this.q(f); o.connect(to);
    if (this.loop) o.start(this.R() * 0.25); else { o.start(t); o.stop(t + len); } // A late start is a random phase; aligned players would sweep together once per loop.
    return o;
  }

  /** Slow modulation of a parameter; periodic in loop sketches. The phase is one of eight, because building a wave table is expensive. */
  lfo(f, depth, param) {
    const o = this.ctx.createOscillator(), n = this.ctx.createGain(), k = Math.floor(this.R() * 8), w = k * Math.PI / 4;
    const waves = this.waves ||= [];
    waves[k] ||= this.ctx.createPeriodicWave(new Float32Array([0, Math.cos(w)]), new Float32Array([0, Math.sin(w)]), { disableNormalization: true });
    o.setPeriodicWave(waves[k]);
    o.frequency.value = this.q(f); n.gain.value = depth; o.connect(n); n.connect(param); o.start(0); return o;
  }

  /** Random wander of a parameter: low-passed noise. */
  drift(rate, depth, param, len = this.dur) {
    const n = this.gain(depth, param), f = this.filter('lowpass', rate, -3, n);
    this.noise(0, len, 'white', this.gain(Math.sqrt(this.rate / 2 / rate) * 0.5, f)); return n;
  }

  /** Filtered noise burst; f may sweep to f2 with time constant `sweep`. */
  burst(t, { color = 'white', type = 'lowpass', f = 2000, f2 = 0, sweep = 0.1, q = -3, hp = 0, a = 0.001, tau = 0.05, g = 1, to = this.out }) {
    const env = this.perc(t, a, tau, g, hp ? this.hp(hp, to) : to), flt = this.filter(type, f, q, env);
    if (f2) { flt.frequency.setValueAtTime(clamp(f, 10, this.rate * 0.48), t); flt.frequency.setTargetAtTime(f2, t + a, sweep); }
    this.noise(t, a + tau * 9, color, flt); return env;
  }

  /** Pitch-dropping body, the chest part of a shot. */
  thump(t, { f0 = 120, f1 = 45, drop = 0.03, a = 0.002, tau = 0.12, g = 1, type = 'sine', to = this.out }) {
    const o = this.osc(type, f0, t, a + tau * 9, this.perc(t, a, tau, g, to));
    o.frequency.setValueAtTime(f0, t); o.frequency.setTargetAtTime(f1, t, drop); return o;
  }

  /**
   * Struck metal: inharmonic decaying partials between lo and hi. T60 runs from t0 at the bottom to t1 at the top, `tilt` darkens,
   * `beat` splits partials into close pairs, which is what makes large plates shimmer instead of ping.
   */
  modes(t, { n = 12, lo = 200, hi = 3000, t0 = 0.8, t1 = 0.2, g = 1, tilt = 0.5, beat = 0.5, a = 0.0008, bend = 0, to = this.out }) {
    const R = this.R;
    for (let i = 0; i < n; i++) {
      const x = clamp((i + R.range(-0.4, 0.4)) / Math.max(1, n - 1)), f = lo * Math.pow(hi / lo, x);
      const amp = g * R.range(0.35, 1) * Math.pow(f / lo, -tilt) / Math.sqrt(n), tau = (t0 * Math.pow(t1 / t0, x)) / 6.9 * R.range(0.7, 1.3);
      const pair = R.chance(beat) ? 2 : 1;
      for (let k = 0; k < pair; k++) {
        const ff = f * (k ? 1 + R.range(0.002, 0.009) : 1), o = this.osc('sine', ff, t, a + tau * 8, this.perc(t, a, tau, amp / pair, to));
        if (bend) { o.frequency.setValueAtTime(ff * (1 + bend), t); o.frequency.setTargetAtTime(ff, t, 0.02); }
      }
    }
  }

  /** Bank of ringing band-passes to be driven by an excitation; returns its input. */
  bank(list, to = this.out) {
    const input = this.ctx.createGain(); this.last = [];
    for (const [f, t60, g] of list) {
      const q = Math.max(0.7, Math.PI * f * t60 / 6.9), b = this.bp(f, q, this.gain(g * Math.sqrt(q), to));
      input.connect(b); this.last.push(b);
    }
    return input;
  }

  /** Loose parts: a bank of many small random resonances, so scattered hits sound like different pieces. */
  debris(n, lo, hi, t60, g, to = this.out) {
    const R = this.R;
    return this.bank(Array.from({ length: n }, (_, i) => { const f = lo * Math.pow(hi / lo, (i + R()) / n); return [f, t60 * R.range(0.5, 1.4) * Math.pow(lo / f, 0.35), g * R.range(0.5, 1) * Math.pow(lo / f, 0.25)]; }), to);
  }

  /** Buffer source filled by `fill(data, rate, R)`; loops with the sketch. */
  track(t, len, fill, to = this.out) {
    const b = this.ctx.createBuffer(1, Math.round((this.loop ? this.dur : len) * this.rate), this.rate);
    fill(b.getChannelData(0), this.rate, this.R);
    const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = this.loop; s.connect(to); s.start(this.loop ? 0 : t); return s;
  }

  /** Random clicks with a density in events per second that may vary over 0..1 of the length. */
  crackle(t, len, density, to = this.out, { hard = 2.5, width = 0.0006 } = {}) {
    return this.track(t, len, (d, rate, R) => {
      const w = Math.max(2, Math.round(width * rate));
      let i = 0;
      while (i < d.length) {
        const rho = Math.max(0.5, density(i / d.length));
        i += Math.max(1, Math.round(-Math.log(1 - R() * 0.9999) / rho * rate));
        if (i >= d.length) break;
        const amp = Math.pow(R(), hard) * (R.chance(0.5) ? 1 : -1), m = Math.max(2, Math.round(w * R.range(0.5, 2)));
        for (let k = 0; k < m && i + k < d.length; k++) d[i + k] += amp * (1 - k / m) * (k % 2 ? -0.4 : 1);
      }
    }, to);
  }

  /** Schedule an event at time t of the loop in every period the render touches, so tails wrap around. */
  each(t, fn) { for (let u = PRE + t - Math.ceil((PRE + t) / this.dur) * this.dur; u < PRE + this.dur + SEAM; u += this.dur) if (u >= 0.001) fn(u); }

  /** Smooth curve through the given control points, for groans. */
  curve(param, t, len, points) {
    const n = 64, c = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const x = i / (n - 1) * (points.length - 1), k = Math.min(points.length - 2, Math.floor(x)), u = x - k, s = u * u * (3 - 2 * u);
      c[i] = points[k] + (points[k + 1] - points[k]) * s;
    }
    param.setValueCurveAtTime(c, t, len);
  }

  render() {
    const p = this.ctx.startRendering();
    return p || new Promise((resolve) => { this.ctx.oncomplete = (e) => resolve(e.renderedBuffer); });
  }

  /** Cut the settled period out of a loop render and blend the last few milliseconds into the pre-roll as insurance against rounding. */
  cutLoop(buf) {
    const n = Math.round(this.dur * this.rate), at = Math.round(PRE * this.rate), m = Math.round(SEAM * this.rate) - 8;
    const out = this.ctx.createBuffer(this.channels, n, this.rate);
    for (let c = 0; c < this.channels; c++) {
      const src = buf.getChannelData(c), dst = src.slice(at, at + n);
      for (let i = 0; i < m; i++) { const w = (i + 1) / (m + 1); dst[i] = dst[i] * w + src[at + n + i] * (1 - w); }
      out.copyToChannel(dst, c);
    }
    return out;
  }
}

/** K-weighting coefficients (ITU-R BS.1770) for any sample rate. */
function kWeight(rate) {
  const mk = (b0, b1, b2, a0, a1, a2) => [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
  const k1 = Math.tan(Math.PI * 1681.974450955533 / rate), vh = 1.584864701130855, vb = 1.258720930232562, q1 = 0.7071752369554196;
  const k2 = Math.tan(Math.PI * 38.13547087602444 / rate), q2 = 0.5003270373238773;
  return [
    mk(vh + vb * k1 / q1 + k1 * k1, 2 * (k1 * k1 - vh), vh - vb * k1 / q1 + k1 * k1, 1 + k1 / q1 + k1 * k1, 2 * (k1 * k1 - 1), 1 - k1 / q1 + k1 * k1),
    mk(1, -2, 1, 1 + k2 / q2 + k2 * k2, 2 * (k2 * k2 - 1), 1 - k2 / q2 + k2 * k2),
  ];
}

/** Loudest `window` seconds and overall mean in LUFS-like dB, plus the peak. */
export function measure(buf, window = 0.125) {
  const rate = buf.sampleRate, n = buf.length, w = Math.max(1, Math.round(rate * window / 4)), slots = new Float64Array(Math.ceil(n / w));
  const [p, r] = kWeight(rate);
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c);
    let a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    for (let i = 0, s = 0, k = 0, sum = 0; i < n; i++) {
      const x = d[i], ax = x < 0 ? -x : x; if (ax > peak) peak = ax;
      const y = p[0] * x + a1; a1 = p[1] * x - p[3] * y + a2; a2 = p[2] * x - p[4] * y;
      const z = r[0] * y + b1; b1 = r[1] * y - r[3] * z + b2; b2 = r[2] * y - r[4] * z;
      sum += z * z;
      if (++k === w || i === n - 1) { slots[s++] += sum; sum = 0; k = 0; }
    }
  }
  // A mono buffer reaches both ears, so it counts twice like a stereo one would.
  const mono = buf.numberOfChannels === 1 ? 2 : 1;
  let best = 0, total = 0;
  for (let i = 0; i < slots.length; i++) {
    let s = 0; for (let k = 0; k < 4 && i + k < slots.length; k++) s += slots[i + k];
    if (s > best) best = s; total += slots[i];
  }
  const lk = (e) => -0.691 + 10 * Math.log10(Math.max(1e-12, e));
  return { peak, loud: lk(best * mono / (w * 4)), mean: lk(total * mono / n) };
}

export function scale(buf, g) {
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= g; }
}

/** Drop the silent end of a one-shot and round off both edges. */
export function trim(sk, buf, { fadeIn = 0.0004, fadeOut = 0.04, floor = -64 } = {}) {
  const rate = buf.sampleRate; let peak = 0, end = 0;
  const chans = []; for (let c = 0; c < buf.numberOfChannels; c++) chans.push(buf.getChannelData(c));
  for (const d of chans) for (let i = 0; i < d.length; i++) { const x = Math.abs(d[i]); if (x > peak) peak = x; }
  const th = peak * db(floor);
  for (const d of chans) { let i = d.length - 1; while (i > end && Math.abs(d[i]) < th) i--; end = Math.max(end, i); }
  const n = Math.min(buf.length, end + Math.round(rate * fadeOut * 0.5)), out = sk.ctx.createBuffer(chans.length, Math.max(64, n), rate);
  const fi = Math.max(1, Math.round(fadeIn * rate)), fo = Math.min(n >> 1, Math.round(fadeOut * rate));
  chans.forEach((d, c) => {
    const x = d.slice(0, out.length);
    for (let i = 0; i < fi; i++) x[i] *= i / fi;
    for (let i = 0; i < fo; i++) { const w = i / fo; x[x.length - 1 - i] *= w * w * (3 - 2 * w); }
    out.copyToChannel(x, c);
  });
  return out;
}
