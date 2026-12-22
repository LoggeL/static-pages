/**
 * Renders and measures every sound offline in the muted headless browser.
 *   node tools/audio-check.mjs            table, checks and shots/audio-*.png spectrogram sheets
 *   node tools/audio-check.mjs --quiet    checks only
 *   node tools/audio-check.mjs --page     also writes shots/audio.html, a page for auditioning by ear: click a tile, arrow keys change the sheet
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bundle } from './build.mjs';
import { capture } from './shot.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), quiet = process.argv.includes('--quiet');
const steps = [{ wait: 'window.READY', timeout: 150000 }];
if (!quiet) for (let i = 0; i < 12; i++) steps.push({ eval: `window.show(${i})` }, { shot: `shots/audio-${i}.png` });
if (process.argv.includes('--page')) { await mkdir(path.join(root, 'shots'), { recursive: true }); await writeFile(path.join(root, 'shots/audio.html'), await bundle('dev/audio.js', { title: 'Hullbreach audio' })); }
steps.push({ mouse: [1598, 898], type: 'mousePressed', button: 'left' }, { mouse: [1598, 898], type: 'mouseReleased', button: 'left' }, { eval: 'console.log("LIVE " + JSON.stringify(await window.LIVE()))' });
const { errors, logs } = await capture('dev/audio.js', steps, { width: 1600, height: 900 });
const line = logs.find((l) => l.startsWith('log: AUDIO ')); const live = logs.find((l) => l.startsWith('log: LIVE ')); for (const l of logs) if (l !== line && l !== live) console.log(l);
if (!line) { console.error(errors.join('\n') || 'no result'); process.exit(1); }
const res = JSON.parse(line.slice(11)), bad = [...errors], f = (x, n = 1) => (Number.isFinite(x) ? x.toFixed(n) : '-').padStart(7);
const need = (ok, text) => { if (!ok) bad.push(text); };

const row = (name, m) => console.log(`${name.padEnd(20)}${f(m.dur, 2)}${f(m.peak)}${f(m.loud)}${f(m.small)}${f(m.centroid, 0)}${f(m.low * 100, 0)}${f(m.tail, 0)}${f(m.edge, 0)}${f(m.dc, 0)}${f(m.seam, 2)}`);
const head = (t) => console.log(`\n${t.padEnd(20)}   dur   peak   loud  small  centr  %low   tail   edge     dc   seam`);
const check = (name, m, loop) => {
  need(!m.nan, `${name}: NaN`); need(m.dc < -50, `${name}: DC ${m.dc.toFixed(0)} dB`); need(m.peak > -60, `${name}: silent`); need(m.peak <= 3, `${name}: peak ${m.peak.toFixed(1)} dB`);
  if (loop) need(m.seam < 1, `${name}: seam ${m.seam.toFixed(2)}`); else { need(m.tail < -58, `${name}: tail ${m.tail.toFixed(0)} dB`); need(m.edge < -58, `${name}: edge ${m.edge.toFixed(0)} dB`); }
};
if (!quiet) head('one-shots');
const loud = {};
for (const [k, list] of Object.entries(res.shots)) { loud[k] = list.reduce((a, m) => a + m.loud, 0) / list.length; list.forEach((m, v) => { check(`${k} ${v + 1}`, m, false); if (!quiet) row(`${k} ${v + 1}`, m); }); }
if (!quiet) head('loops');
for (const [k, list] of Object.entries(res.loops)) list.forEach((m, v) => { check(`${k} layer ${v + 1}`, m, true); if (!quiet) row(`${k} layer ${v + 1}`, m); });
if (!quiet) head('instruments');
for (const [k, m] of Object.entries(res.instruments)) { check(k, m, /^(pad|drone|air|cluster)/.test(k)); if (!quiet) row(k, m); }

const order = ['explosion_big', 'heavy', 'cannon', 'pdc', 'step', 'ui_click', 'ui_hover'];
for (let i = 1; i < order.length; i++) need(loud[order[i - 1]] > loud[order[i]] + 0.5, `${order[i - 1]} not louder than ${order[i]}`);
console.log('\nlive mix                                          peak   max.4   mean  >0.9 %   jump voices  js ms  x real');
for (const [k, m] of Object.entries(res.live)) {
  if (typeof m === 'number' || Array.isArray(m)) continue;
  console.log(`${k.padEnd(46)}${f(m.peak)}${f(m.loud)}${f(m.mean)}${f(m.hot * 100, 3)}${f(m.jump, 3)}${f(m.voices, 0)}${f(m.cpu, 2)}${f(m.realtime, 0)}`);
  need(!m.nan, `${k}: NaN`); need(m.peak < -0.1, `${k}: clips at ${m.peak.toFixed(2)} dB`); need(m.voices <= 39, `${k}: ${m.voices} voices`);
}
if (res.live.makeup) { console.log(`\nlimiter gain for quiet input ${res.live.makeup.toFixed(3)}, loop edge step ${res.live.loopEdge.toFixed(2)} of the steady maximum`); need(Math.abs(res.live.makeup - 1) < 0.06, 'limiter trim off'); need(res.live.loopEdge < 1, 'loop start or stop clicks'); }
console.log(`warm-up ${(res.warm.ms / 1000).toFixed(1)} s for ${res.warm.count} buffers, ${res.warm.mb.toFixed(1)} MB, longest main thread slice ${res.warm.slice.toFixed(1)} ms (${res.warm.slices.map(([n, d]) => `${n} ${d.toFixed(1)}`).join(', ')})`);
console.log(`explosion_big at 0.3 0.8 1.6 2.6 3.5 km: ${res.live.falloff.map((x) => x.toFixed(0)).join(' ')} LU, right minus left for a sound on the right ${res.live.pan.toFixed(1)} dB, voice takeover kink ${res.live.steal.toFixed(4)}`);
need(res.live.falloff.every((x, i, a) => !i || x < a[i - 1] - 1), 'falloff not monotonic'); need(res.live.pan > 3, 'panning'); need(res.live.steal < 0.004, 'voice takeover clicks');
const lv = live && JSON.parse(live.slice(10)); console.log('real context after a click:', JSON.stringify(lv)); need(lv?.state === 'running' && lv.quiet < 0.02 && lv.back > 0.8 && lv.room, 'live context');
need(res.warm.slice < 12, 'warm-up blocks the main thread');
{ // Node has no Web Audio at all, which is the worst case the game can meet.
  const { AudioSystem } = await import('../src/audio.js'); const s = new AudioSystem(); s.unlock(); s.setVolume(0.5); s.setPaused(true); s.setListener({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, true); s.play('heavy', { own: true }); s.setLoop('music', 1); s.update(0.016); s.setPaused(false); await new Promise((r) => setTimeout(r, 120));
}
need(!res.warm.failed, `${res.warm.failed} sounds failed to render`);
if (bad.length) { console.error(`\nFAILED\n${bad.join('\n')}`); process.exitCode = 1; } else console.log('\nall checks passed');
