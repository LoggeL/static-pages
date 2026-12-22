/**
 * Frame cost of real battles on the real GPU, headless and muted.
 *   node tools/bench.mjs [--size 1600x900] [--quality 2] [--case fleet:orbit:cruiser] [--json out.json]
 * Prints per case: loading time, CPU per frame split into simulation, scene update and draw submission, GPU per frame, draw calls and triangles.
 * The game loop is driven by hand, so the numbers do not depend on the display rate.
 */
import { writeFile } from 'node:fs/promises';
import { capture } from './shot.mjs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const [width, height] = arg('size', '1600x900').split('x').map(Number), quality = Number(arg('quality', 2));
const cases = arg('case', 'fleet:orbit:cruiser,fleet:graveyard:battleship,fleet:rings:carrier,duel:nebula:corvette').split(',');

const page = (size, map, ship) => `
  const g = game, gl = g.renderer.getContext(); g.manualLoop = true; g.ui.settings.quality = ${quality}; g.setting('quality', ${quality}); g.meter = () => {};
  const t0 = performance.now(); await g.start({ ship: '${ship}', map: '${map}', size: '${size}', difficulty: 'normal', now: true }); const load = performance.now() - t0;
  const px = new Uint8Array(4), sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), W = g.world, sum = { sim: 0, cpu: 0, total: 0, calls: 0, tris: 0, n: 0 }, all = [], simAll = [];
  const step = W.step.bind(W); let sim = 0; W.step = (dt) => { const a = performance.now(); step(dt); sim += performance.now() - a; };
  const P = g.player; P.player = false;   // the captain steers, so every run fights a battle
  const phase = (seconds, measure) => { for (let i = 0; i < seconds * 60; i++) { if (g.state !== 'battle') { g.state = 'battle'; } g.endT = null; g.yaw += .002; sim = 0;
    if (!measure || i % 3) { W.step(1 / 60); continue; }
    const a = performance.now(); g.frame(1 / 60); const b = performance.now(); sync(); const c = performance.now(); all.push(c - a); simAll.push(sim); sum.sim += sim; sum.cpu += b - a - sim; sum.total += c - a; sum.calls += g.renderer.info.render.calls; sum.tris += g.renderer.info.render.triangles; sum.n++; } };
  phase(1, true); all.length = simAll.length = 0; for (const k in sum) sum[k] = 0;
  phase(6, true); const early = { ...sum, all: all.slice() }; for (const k in sum) sum[k] = 0; all.length = 0; phase(22, false); phase(8, true); const late = { ...sum, all: all.slice() };
  const pack = (s) => { const l = s.all.sort((x, y) => x - y), n = s.n, r = (x) => Math.round(x * 100) / 100; return { frame: r(s.total / n), mid: r(l[n >> 1]), p95: r(l[Math.floor(l.length * .95)]), worst: r(l.at(-1)), sim: r(s.sim / n), cpu: r(s.cpu / n), gpu: r((s.total - s.sim - s.cpu) / n), calls: Math.round(s.calls / n), tris: Math.round(s.tris / n) }; };
  window.BENCH = { load: Math.round(load), early: pack(early), late: pack(late), geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures, heap: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6), bodies: W.bodies.length, ships: W.ships.filter((s) => !s.dead).length };
`;
const out = {};
for (const c of cases) {
  const [size, map, ship] = c.split(':'), log = console.log; let got = null; console.log = (...a) => { got = a.at(-1); };
  const { errors } = await capture('src/main.js', [{ wait: 'window.READY' }, { eval: page(size, map, ship) }, { log: 'window.BENCH' }], { width, height, exclusive: true }); console.log = log;
  if (errors.length) { console.error(c, errors.slice(0, 4).join('\n')); process.exitCode = 1; }
  if (!got) continue; const b = out[c] = JSON.parse(got); console.log(`${c}  Laden ${b.load} ms, ${b.geometries} Geometrien, ${b.textures} Texturen, Heap ${b.heap} MB`);
  for (const k of ['early', 'late']) { const x = b[k]; console.log(`  ${k === 'early' ? 'Beginn ' : 'Trümmer'}  Bild ${x.mid} ms (Mittel ${x.frame}, p95 ${x.p95}, max ${x.worst})  Simulation ${x.sim}  Szene+Aufrufe ${x.cpu}  GPU ${x.gpu}  ${x.calls} Aufrufe  ${(x.tris / 1e6).toFixed(2)} M Dreiecke`); }
}
if (arg('json')) await writeFile(arg('json'), JSON.stringify(out, null, 1));
