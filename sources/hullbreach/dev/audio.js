import { AudioSystem } from '../src/audio.js';
import { Bank } from '../src/audio/bank.js';
import { measure } from '../src/audio/dsp.js';
import { SHOTS } from '../src/audio/shots.js';
import { LOOPS } from '../src/audio/loops.js';
import { INSTRUMENTS } from '../src/audio/music.js';

/**
 * Sound bench. Renders everything offline, measures it and draws spectrogram sheets (window.show(page)). Nothing is played unless a person clicks
 * a tile. Driven by tools/audio-check.mjs.
 */
const dB = (x) => 20 * Math.log10(Math.max(1e-9, x));
const only = window.AUDIO_ONLY || '';

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, h = len >> 1;
    for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < n; i += len) { const x = re[i + h] * c - im[i + h] * s, y = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - x; im[i + h] = im[i] - y; re[i] += x; im[i] += y; } }
  }
}
const mono = (b) => { const a = b.getChannelData(0); if (b.numberOfChannels < 2) return a; const c = b.getChannelData(1), o = new Float32Array(a.length); for (let i = 0; i < o.length; i++) o[i] = (a[i] + c[i]) / 2; return o; };

function centroid(x, rate) {
  const N = 4096, re = new Float64Array(N), im = new Float64Array(N); let num = 0, den = 0, low = 0;
  const hops = Math.min(40, Math.max(1, Math.floor(x.length / 1024)));
  for (let h = 0; h < hops; h++) {
    const at = Math.floor(h * Math.max(0, x.length - N) / Math.max(1, hops - 1)) || 0; im.fill(0);
    for (let i = 0; i < N; i++) re[i] = (x[at + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / N));
    fft(re, im);
    for (let k = 1; k < N / 2; k++) { const p = re[k] * re[k] + im[k] * im[k], f = k * rate / N; num += f * p; den += p; if (f < 150) low += p; }
  }
  return { centroid: num / (den || 1), low: low / (den || 1) };
}

function stats(buf, loop) {
  const m = measure(buf), x = buf.getChannelData(0), n = buf.length, rate = buf.sampleRate; let nan = 0, dc = 0, maxd = 0, first = 0, last = 0, seam = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const d = buf.getChannelData(c); let s = 0; for (let i = 0; i < n; i++) { if (!Number.isFinite(d[i])) nan++; s += d[i]; if (i) maxd = Math.max(maxd, Math.abs(d[i] - d[i - 1])); }
    dc = Math.max(dc, Math.abs(s / n)); first = Math.max(first, Math.abs(d[0])); last = Math.max(last, Math.abs(d[n - 1])); seam = Math.max(seam, Math.abs(d[0] - d[n - 1]));
  }
  let tail = 0; const w = Math.min(n, Math.round(rate * 0.005)); for (let i = n - w; i < n; i++) tail += x[i] * x[i];
  // What is left on small speakers: the same loudness with everything under 170 Hz removed.
  const small = highpassed(buf, 170), c = centroid(mono(buf), rate);
  return { dur: n / rate, peak: dB(m.peak), loud: loop ? m.mean : m.loud, small: loop ? small.mean : small.loud, centroid: c.centroid, low: c.low, dc: dB(dc), nan, edge: dB(Math.max(first, last) / m.peak), tail: dB(Math.sqrt(tail / w) / m.peak), seam: seam / (maxd || 1), bytes: n * buf.numberOfChannels * 4 };
}
function highpassed(buf, f) {
  const w = 2 * Math.PI * f / buf.sampleRate, c = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al, b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0;
  const o = new AudioBuffer({ length: buf.length, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate });
  for (let ch = 0; ch < buf.numberOfChannels; ch++) { const x = buf.getChannelData(ch), y = o.getChannelData(ch); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } }
  return measure(o);
}

const HOT = (() => { // Perceptual ramp from black over violet and orange to pale yellow.
  const stops = [[0, 0, 4], [40, 11, 84], [101, 21, 110], [159, 42, 99], [212, 72, 66], [245, 125, 21], [250, 193, 39], [252, 255, 164]], out = new Uint8Array(768);
  for (let i = 0; i < 256; i++) { const x = i / 255 * 7, k = Math.min(6, Math.floor(x)); for (let c = 0; c < 3; c++) out[i * 3 + c] = stops[k][c] + (stops[k + 1][c] - stops[k][c]) * (x - k); }
  return out;
})();
const F0 = 30, F1 = 15000;
function drawTile(g, X, Y, W, H, label, buf, note = '') {
  const x = mono(buf), rate = buf.sampleRate, N = 4096, wave = 34, h = H - wave - 18, img = g.createImageData(W, h), re = new Float64Array(N), im = new Float64Array(N), cols = [];
  // Two resolutions: long windows below 400 Hz, short ones above, so both pitch and transients stay readable.
  let top = -200;
  for (let c = 0; c < W; c++) {
    const at = Math.floor(c / W * x.length), col = new Float32Array(h);
    for (const [size, lo, hi] of [[N, 0, 400], [1024, 400, 1e9]]) {
      re.fill(0); im.fill(0); let sum = 0;
      for (let i = 0; i < size; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / size); re[i] = (x[at - (size >> 1) + i] || 0) * w; sum += w; }
      fft(re, im);
      for (let y = 0; y < h; y++) { const f = F0 * Math.pow(F1 / F0, 1 - y / h); if (f < lo || f >= hi || f > rate / 2) continue; const k = f * N / rate, i = Math.max(1, Math.round(k)); const p = dB(2 * Math.hypot(re[i], im[i]) / sum) + 10 * Math.log10(f / 100) * 0.6; col[y] = p; if (p > top) top = p; }
    }
    cols.push(col);
  }
  for (let c = 0; c < W; c++) for (let y = 0; y < h; y++) { const v = Math.max(0, Math.min(255, Math.round(255 * (cols[c][y] - top + 72) / 72))), o = (y * W + c) * 4; img.data[o] = HOT[v * 3]; img.data[o + 1] = HOT[v * 3 + 1]; img.data[o + 2] = HOT[v * 3 + 2]; img.data[o + 3] = cols[c][y] === 0 ? 0 : 255; }
  g.putImageData(img, X, Y + 18);
  g.fillStyle = '#ece7dc'; g.font = '12px ui-monospace, Menlo, monospace'; g.textBaseline = 'top'; g.fillText(`${label}  ${(buf.duration).toFixed(2)} s  ${note}`, X + 3, Y + 3);
  g.fillStyle = 'rgba(255,255,255,.4)'; g.font = '9px ui-monospace, Menlo, monospace';
  for (const f of [100, 1000, 10000]) { const y = Y + 18 + h * (1 - Math.log(f / F0) / Math.log(F1 / F0)); g.fillRect(X, y, 6, 1); g.fillText(f >= 1000 ? `${f / 1000}k` : f, X + 8, y - 5); }
  const step = buf.duration > 30 ? 10 : buf.duration > 6 ? 1 : buf.duration > 1.2 ? 0.5 : 0.1; for (let t = step; t < buf.duration; t += step) g.fillRect(X + t / buf.duration * W, Y + 18 + h - 5, 1, 5);
  let peak = 0; for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  g.fillStyle = '#d9a441'; const mid = Y + H - wave / 2;
  for (let c = 0; c < W; c++) { let a = 0, b = 0; const s = Math.floor(c / W * x.length), e = Math.floor((c + 1) / W * x.length); for (let i = s; i < e; i++) { if (x[i] < a) a = x[i]; if (x[i] > b) b = x[i]; } g.fillRect(X + c, mid - b / peak * wave / 2, 1, Math.max(1, (b - a) / peak * wave / 2)); }
}

/** Run the real AudioSystem inside an OfflineAudioContext, calling `frame(t, sys, dt)` at the given rate. */
async function simulate(bank, seconds, fps, frame) {
  const ctx = new OfflineAudioContext(2, Math.round(seconds * 48000), 48000), sys = new AudioSystem({ context: ctx, warm: false, bank });
  sys.connectRooms(bank.impulses); sys.setVolume(1); sys.master.gain.cancelScheduledValues(0); sys.master.gain.value = 1;
  const id = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0, w: 1 }; sys.setListener(id, q, false);
  let used = 0, prev = 0, cpu = 0; const n = Math.floor(seconds * fps);
  const at = (i) => Math.max(1, Math.ceil(i / fps * 48000 / 128)) * 128 / 48000;
  for (let i = 0; i < n; i++) if (at(i) < seconds) ctx.suspend(at(i)).then(() => {
    const t = ctx.currentTime, c0 = performance.now(); frame(t, sys, t - prev); sys.update(t - prev); prev = t; cpu = Math.max(cpu, performance.now() - c0);
    let k = 0; for (const p of [sys.ownVoices, sys.farVoices, sys.uiVoices]) for (const v of p) if (v.end > t) k++; used = Math.max(used, k); ctx.resume();
  }).catch((e) => console.error(`simulate: ${e}`));
  const t0 = performance.now(), buf = await ctx.startRendering();
  return { buf, sys, voices: used, cpu, realtime: seconds * 1000 / (performance.now() - t0) };
}
const summary = (r) => { const m = measure(r.buf, 0.4), x = r.buf.getChannelData(0); let hot = 0, jump = 0, nan = 0; for (let i = 1; i < x.length; i++) { if (Math.abs(x[i]) > 0.9) hot++; jump = Math.max(jump, Math.abs(x[i] - x[i - 1])); if (!Number.isFinite(x[i])) nan++; } return { peak: dB(m.peak), loud: m.loud, mean: m.mean, hot: hot / x.length, jump, nan, voices: r.voices, cpu: r.cpu, realtime: r.realtime }; };
const V = (x, y, z) => ({ x, y, z });

async function scenarios(bank) {
  const out = {}, tiles = [], add = (name, r) => { out[name] = summary(r); tiles.push([name, r.buf]); return r; };
  // Level the limiter returns for a quiet input: shows the make-up gain to undo.
  { const ctx = new OfflineAudioContext(2, 48000, 48000), sys = new AudioSystem({ context: ctx, warm: false, bank }); sys.master.gain.value = 1; const o = ctx.createOscillator(), g = ctx.createGain(); g.gain.value = 0.02; o.frequency.value = 1000; o.connect(g); g.connect(sys.sum); o.start(); const b = await ctx.startRendering(); let p = 0; const d = b.getChannelData(0); for (let i = 24000; i < 48000; i++) p = Math.max(p, Math.abs(d[i])); out.makeup = p / 0.02; }
  const mix = ['heavy', 'cannon', 'explosion_big', 'impact_big', 'rail', 'explosion', 'hull_break', 'pdc', 'impact_small', 'internal', 'decompress', 'torpedo'];
  let k = 0;
  add('stress: 60 calls in 1 s', await simulate(bank, 6, 60, (t, s) => { if (t < 1) s.play(mix[k++ % mix.length], { own: true, pos: V(20, 0, -30) }); }));
  add('stress: 60 heavy in 1 s', await simulate(bank, 5, 60, (t, s) => { if (t < 1) s.play('heavy', { own: true }); }));
  add('single heavy, full chain', await simulate(bank, 4, 60, (() => { let d = 0; return (t, s) => { if (!d && t > 0.1) { d = 1; s.play('heavy', { own: true }); } }; })()));
  add('pdc stream, 20 calls/s', await simulate(bank, 3, 60, (() => { let i = 0; return (t, s) => { if (i++ % 3 === 0 && t < 2.4) s.play('pdc', { own: true, pos: V(-30, 0, 5) }); }; })()));
  { let i = 0; const d = [300, 800, 1600, 2600, 3500, 4100]; add('explosion_big at 0.3 0.8 1.6 2.6 3.5 4.1 km', await simulate(bank, 21, 30, (t, s) => { if (t > i * 3.5 && i < 6) { s.play('explosion_big', { pos: V(d[i] * 0.6, 0, -d[i] * 0.8), own: false }); i++; } })); }
  { const r = tiles.at(-1)[1], cut = (i) => { const b = new AudioBuffer({ length: 48000 * 3.4, numberOfChannels: 2, sampleRate: 48000 }); for (const c of [0, 1]) b.copyToChannel(r.getChannelData(c).subarray(i * 168000 + 2000, i * 168000 + 2000 + b.length), c); return measure(b, 0.4).loud; }; out.falloff = [0, 1, 2, 3, 4].map(cut); }
  { let on = 0; const r = await simulate(bank, 2, 60, (t, s) => { if (!on) { on = 1; s.setListener(V(0, 0, 0), { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 }); s.play('explosion', { pos: V(0, 0, -400) }); } }), e = [0, 1].map((c) => r.buf.getChannelData(c).reduce((a, x) => a + x * x, 0)); out.pan = 10 * Math.log10(e[1] / e[0]); } // Turned 90 degrees to the left, something at -Z is on the right.
  { const b = new AudioBuffer({ length: 48000, numberOfChannels: 1, sampleRate: 48000 }), d = b.getChannelData(0); for (let i = 0; i < 48000; i++) d[i] = Math.sin(i * Math.PI * 2 * 100 / 48000) * Math.min(1, i / 480, (47999 - i) / 480); let n = 0; const r = await simulate(bank, 1.4, 60, (t, s) => { if (t > 0.1 + n * 0.27 && n < 3) { n++; s.launch(s.uiVoices[0], b, t, 0.3, 18000, 0, 1); } }), x = r.buf.getChannelData(0); let j = 0; for (let i = 2; i < x.length; i++) j = Math.max(j, Math.abs(x[i] - 2 * x[i - 1] + x[i - 2])); out.steal = j; }
  add('battle, 24 s', await simulate(bank, 24, 60, (() => {
    let s0 = 1, next = {}; const r = () => (s0 = (s0 * 16807) % 2147483647) / 2147483647, every = (t, key, a, b) => { if (t < (next[key] ?? r() * b)) return false; next[key] = t + a + (b - a) * r(); return true; }, far = () => { const d = 300 + 2800 * r(), a = r() * 6.28; return V(Math.cos(a) * d, 0, Math.sin(a) * d); }, near = () => V((r() - 0.5) * 60, 0, (r() - 0.5) * 160);
    return (t, s) => {
      if (t < 0.05) { s.setLoop('engine', 0.6); s.setLoop('reactor', 0.8); s.setLoop('music', 0.7); s.setLoop('music_tension', 0.75); }
      if (t > 12 && t < 12.1) { s.setLoop('vent', 0.6); s.setLoop('fire', 0.4); s.setLoop('alarm', 0.8); }
      if (every(t, 'h', 2.2, 3)) s.play('heavy', { own: true, pos: near() }); if (every(t, 'c', 0.5, 1.1)) s.play('cannon', { own: true, pos: near() }); if (t % 5 < 1.6 && every(t, 'p', 0.05, 0.06)) s.play('pdc', { own: true, pos: near() });
      if (every(t, 'fc', 0.15, 0.6)) s.play('cannon', { pos: far(), own: false }); if (every(t, 'fh', 1, 2.5)) s.play('heavy', { pos: far(), own: false }); if (every(t, 'fe', 1.5, 4)) s.play('explosion', { pos: far(), own: false }); if (every(t, 'is', 0.3, 1.2)) s.play('impact_small', { own: true, pos: near() }); if (every(t, 'ib', 3, 6)) s.play('impact_big', { own: true, pos: near() });
      if (every(t, 'g', 6, 9)) s.play('groan', { own: true }); if (t > 12 && every(t, 'd', 60, 61)) s.play('decompress', { own: true });
    };
  })()));
  add('inside: walk, door, groan', await simulate(bank, 12, 60, (() => { let n = 0.5, d = 0, q = 0; return (t, s) => { if (t < 0.05) { s.setListener(V(0, 0, 0), null, true); s.setLoop('engine', 0.3); s.setLoop('reactor', 0.7); } if (t > n) { n += 0.52; s.play('step', { own: true, pos: V(0.2, -1.6, 0) }); } if (!d && t > 4) { d = 1; s.play('door', { own: true, pos: V(2, 0, -3) }); } if (!q && t > 7) { q = 1; s.play('groan', { own: true, pos: V(-20, 0, 10) }); } }; })()));
  add('pause at 2 s, resume at 3 s', await simulate(bank, 5, 60, (t, s) => { if (t < 0.05) { s.setLoop('engine', 1); s.setLoop('vent', 1); } if (t > 2 && t < 2.05) s.setPaused(true); if (t > 3 && t < 3.05) s.setPaused(false); if (t > 1.5 && t < 1.52) s.play('explosion_big', { own: true }); }));
  { // Loop starts, level changes and stops must not click: largest sample step against a steady stretch.
    const r = await simulate(bank, 9, 60, (t, s) => { const on = t > 1 && t < 6; for (const n of ['engine', 'reactor', 'vent', 'fire', 'wind']) s.setLoop(n, on ? 0.5 + 0.5 * Math.sin(t * 3) : 0); }), x = r.buf.getChannelData(0); let edge = 0, mid = 0;
    for (let i = 1; i < x.length; i++) { const t = i / 48000, d = Math.abs(x[i] - x[i - 1]); if (t < 1.4 || t > 5.9) edge = Math.max(edge, d); else mid = Math.max(mid, d); } out.loopEdge = edge / mid; add('loops on and off', r);
  }
  return { out, tiles };
}
async function score(bank) {
  const a = await simulate(bank, 120, 20, (t, s) => { if (t < 0.1) s.setLoop('music', 1); });
  const b = await simulate(bank, 60, 30, (t, s) => { if (t < 0.1) s.setLoop('music', 0.6); s.setLoop('music_tension', Math.min(1, t / 50)); });
  return { out: { music: summary(a), 'music + rising tension': summary(b) }, tiles: [['music, 120 s', a.buf], ['music with tension rising 0 to 1, 60 s', b.buf]] };
}

const canvas = document.createElement('canvas'), W = canvas.width = 1600, H = canvas.height = 900, g = canvas.getContext('2d'); document.getElementById('app').append(canvas);
canvas.style.cssText = 'width:1600px;height:900px;position:absolute;left:0;top:0'; document.body.style.overflow = 'auto';
const pages = [], hits = []; let page = 0;
window.show = (i) => {
  page = (i + pages.length) % pages.length; g.fillStyle = '#0b0c0e'; g.fillRect(0, 0, W, H); hits.length = 0; const { cols, rows, tiles } = pages[page], w = Math.floor(W / cols), h = Math.floor(H / rows);
  tiles.forEach(([label, buf, note, act], k) => { const x = (k % cols) * w, y = Math.floor(k / cols) * h; drawTile(g, x + 3, y + 3, w - 8, h - 8, label, buf, note); hits.push([x, y, w, h, act]); }); return pages.length;
};
const sheet = (tiles, cols, rows) => { for (let i = 0; i < tiles.length; i += cols * rows) pages.push({ cols, rows, tiles: tiles.slice(i, i + cols * rows) }); };

(async () => {
  const bank = new Bank(); bank.start(); await bank.ready;
  const res = { warm: { ms: bank.stats.ms, slice: bank.stats.slice, slices: bank.stats.slices.sort((a, b) => b[1] - a[1]).slice(0, 8), mb: bank.stats.bytes / 1048576, failed: bank.stats.failed, count: bank.stats.total }, shots: {}, loops: {}, instruments: {}, live: {} };
  let sys = null; const live = () => { sys ||= new AudioSystem({ bank }); sys.unlock(); return sys; }, on = {};
  const note = (m) => `${m.loud.toFixed(1)} LU  pk ${m.peak.toFixed(1)}`;
  const s1 = [], s2 = [];
  for (const k in SHOTS) { res.shots[k] = bank.shots[k].map((b) => stats(b, false)); bank.shots[k].forEach((b, v) => (v ? s2 : s1).push([v ? `${k} ${v + 1}` : k, b, note(res.shots[k][v]), () => live().play(k)])); }
  const l = []; for (const k in LOOPS) { res.loops[k] = bank.layers[k].map((b) => stats(b, true)); bank.layers[k].forEach((b, v) => l.push([`${k} layer ${v + 1}`, b, note(res.loops[k][v]), () => live().setLoop(k, (on[k] = !on[k]) ? 0.8 : 0)])); }
  const m = []; for (const k in INSTRUMENTS) { res.instruments[k] = stats(bank.instruments[k], !!INSTRUMENTS[k].loop); m.push([k, bank.instruments[k], note(res.instruments[k]), () => live().setLoop('music', (on.music = !on.music) ? 0.9 : 0)]); }
  sheet(s1, 4, 3); sheet(l, 4, 3); if (only !== 'fast') { const a = await scenarios(bank); Object.assign(res.live, a.out); const b = await score(bank); Object.assign(res.live, b.out); sheet(a.tiles, 3, 3); sheet(b.tiles, 1, 2); }
  sheet(m, 6, 4); sheet(s2, 6, 4);
  res.pages = pages.length; window.RESULT = res; window.show(0); console.log(`AUDIO ${JSON.stringify(res)}`);
  addEventListener('keydown', (e) => { if (e.code === 'ArrowRight') window.show(page + 1); if (e.code === 'ArrowLeft') window.show(page - 1); });
  canvas.addEventListener('pointerdown', (e) => { const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, t = hits.find((h) => x >= h[0] && x < h[0] + h[2] && y >= h[1] && y < h[1] + h[3]); t?.[4]?.(); });
  let last = performance.now(); const tick = (n) => { sys?.update((n - last) / 1000); last = n; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  window.LIVE = async () => { // A real context after a real click: states, timing and nonsense arguments. The browser is muted.
    const s = live(), wait = (ms) => new Promise((r) => setTimeout(r, ms)); s.setVolume(0.1); await wait(300); const t0 = s.ctx.currentTime;
    for (const n of ['engine', 'reactor', 'vent', 'fire', 'alarm', 'wind', 'music', 'music_tension', 'nothing', '__proto__', 'hvac']) s.setLoop(n, 0.7);
    for (let i = 0; i < 90; i++) { for (const n of ['heavy', 'pdc', 'rail', 'step', 'nonsense', 'constructor', 'toString', undefined]) s.play(n, { pos: { x: i, y: 0, z: -40 }, own: i % 2 === 0 }); s.play('explosion'); s.play('cannon', null); s.play('heavy', { pos: { x: NaN, y: 0, z: 0 }, gain: NaN, pitch: 'x' }); s.setListener({ x: 0, y: 0, z: i }, { x: 0, y: 0, z: 0, w: 1 }, i > 45); s.setLoop('engine', NaN); s.setLoop('engine', 0.5); await wait(16); }
    s.setPaused(true); await wait(200); const quiet = s.world.gain.value; s.setPaused(false); await wait(400); for (const n in s.loops) s.setLoop(n, 0); s.setLoop('music', 0); s.setLoop('music_tension', 0);
    return { state: s.ctx.state, rate: s.ctx.sampleRate, advanced: s.ctx.currentTime - t0, quiet, back: s.world.gain.value, room: !!s.room, running: Object.values(s.loops).filter((l) => l.parts.some((p) => p.src)).length };
  };
  window.READY = true;
})().catch((e) => console.error(e.stack || String(e)));
