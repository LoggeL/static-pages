/**
 * Where the GPU time of one frozen battle frame goes, headless and muted.
 *   node tools/passes.mjs [--case fleet:rings:carrier[:bastion]] [--at 30] [--quality 2] [--size 1600x900] [--seed 5] [--rounds 5] [--only shadow,ao] [--nohull] [--root dir]
 * A seeded battle is played by hand up to the given second, then the same frame is drawn again and again, once as it is and once without one part, in turns, so that
 * clock changes of the GPU hit both. Each value is the best of several runs of 20 pictures in a row with one gl.readPixels at the end: with a sync after every picture
 * the GPU waits, clocks down and makes small things look expensive. Numbers near the CPU time per picture (present + render) only say that the GPU is faster than that.
 * --levels compares the three levels in the same battle. --alone waits until no other capture runs. --nohull leaves the hull meshes out from the start, which shows what everything around them costs; --root measures another copy of the repository.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const root = path.resolve(arg('root', path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'))), { capture } = await import(pathToFileURL(path.join(root, 'tools/shot.mjs')).href);
const [width, height] = arg('size', '1600x900').split('x').map(Number), [size, map, ship, station] = arg('case', 'fleet:rings:carrier').split(':');

/** Plays a seeded battle by hand. Everything random is seeded, so two builds reach the same state. */
export const battle = ({ size, map, ship, station, at, quality, seed }) => `
  const g = game, gl = g.renderer.getContext(); g.manualLoop = true; let s0 = ${seed} * 7919; Math.random = () => { s0 = (s0 + 0x6d2b79f5) | 0; let t = Math.imul(s0 ^ (s0 >>> 15), 1 | s0); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  g.ui.settings.quality = ${quality}; g.ui.settings.dynamic = false; g.ui.settings.shake = 0; g.setting('quality', ${quality}); g.meter = () => {}; const stations = [];
  if ('${station || ''}') { g.setEnv('${map}'); const f = g.env.spawn.friend; stations.push({ classId: '${station}', side: 1, pos: f.pos.clone().addScaledVector(f.dir, 1500).add(f.dir.clone().cross(g.camera.up).multiplyScalar(420)), quat: g.camera.quaternion.clone().identity() }); }
  await g.start({ ship: '${ship}', map: '${map}', size: '${size}', difficulty: 'normal', seed: ${seed}, now: true, stations }); g.player.player = false;
  for (let i = 0, n = Math.round(${at} * 60); i < n; i++) { if (g.state !== 'battle') g.state = 'battle'; g.endT = null; if (n - i > 240 && i % 3) { g.world.step(1 / 60); continue; } g.frame(1 / 60); if (i % 30 === 0) await new Promise((r) => setTimeout(r, 0)); }
  g.state = 'battle'; g.endT = null;
`;

const page = `${battle({ size, map, ship, station, at: Number(arg('at', 30)), quality: Number(arg('quality', 2)), seed: Number(arg('seed', 5)) })}
  const px = new Uint8Array(4), P = g.pipeline, R = g.renderer, sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), gasScene = g.fx.gas, hidden = [];
  let cast = true; const S = g.sun.shadow, rest = () => new Promise((r) => setTimeout(r, 0));
  const draw = async (n) => { sync(); const a = performance.now(); for (let i = 0; i < n; i++) { if (!S.autoUpdate) S.needsUpdate = cast; g.renderFrame(0); } sync(); const t = (performance.now() - a) / n; await rest(); return t; };
  g.cameraFrame(0); g.present(0);
  const hide = (list) => { const l = list.filter((o) => o && o.visible); return { on() { for (const o of l) o.visible = false; }, off() { for (const o of l) o.visible = true; } }; };
  const only = (keep) => { const d = P.draw; return { on() { P.draw = function (m, t) { if (keep(m, t)) d.call(this, m, t); }; }, off() { delete P.draw; } }; };
  // the last pass has to draw something, or the sync has nothing to wait for
  const plain = (keep) => { const d = P.draw, f = P.mFinal, m0 = f.clone(); m0.uniforms = { t: { value: null } }; m0.vertexShader = P.mHalf.vertexShader; m0.fragmentShader = 'precision highp float; uniform highp sampler2D t; layout(location = 0) out vec4 o; void main() { o = texelFetch(t, ivec2(0), 0); }';
    return { on() { m0.uniforms.t.value = P.target.texture; P.draw = function (m, t) { if (!t) d.call(this, m0, t); else if (keep(m, t)) d.call(this, m, t); }; }, off() { delete P.draw; } }; };
  const setSamples = (n) => { P.target.samples = n; P.target.dispose(); };
  const shadowOf = (list) => { const l = []; for (const o of [list].flat()) o.traverse((x) => { if (x.castShadow) l.push(x); }); return { on() { for (const o of l) o.castShadow = false; }, off() { for (const o of l) o.castShadow = true; } }; };
  const swap = (o, k, v) => { const old = o[k]; return { on() { o[k] = v; }, off() { o[k] = old; } }; };
  const hulls = [...g.views.values()].flatMap((v) => [...v.pieces.values()].map((p) => p.group)), env = g.env, bare = ${process.argv.includes('--nohull')}; if (bare) for (const o of hulls) o.visible = false;
  const farRender = (() => { const r = P.render; return { on() { P.render = function (o) { r.call(this, { ...o, farScene: null }); }; }, off() { delete P.render; } }; })();
  const cases = {
    'Schatten zeichnen': g.shadow ? { on() { cast = false; }, off() { cast = true; } } : swap(R.shadowMap, 'autoUpdate', false),
    'Schatten filtern': { on() { g.sun.castShadow = false; }, off() { g.sun.castShadow = true; } },
    'Rumpf (alles)': hide(hulls), 'Props (alles)': hide([g.props.group]), 'Umgebung nah': hide([env.group]), 'Staub': hide([env.dust]), 'Himmel': farRender,
    'AO': only((m) => m !== P.mAo && m !== P.mBlur), 'Bloom': only((m) => m !== P.mDown && m !== P.mUp && m !== P.mBright), 'Tiefe halb': only((m) => m !== P.mHalf), 'Endbild': plain((m) => m !== P.mFinal), 'Post (alles)': plain(() => false),
    'MSAA': { on() { setSamples(0); }, off() { setSamples(P.level.samples); } }, 'Schatten Rümpfe': shadowOf([...g.views.values()].flatMap((v) => [...v.pieces.values()].flatMap((p) => [p.ext, p.int, p.solid, p.torn].filter(Boolean)))), 'Schatten Props': shadowOf(g.props.group.children), 'Schatten Umgebung': shadowOf(env.group),
    'Gas (alles)': hide(gasScene.children), 'Gas: Schwaden': hide([g.fx.vapour.mesh]), 'Gas: Volumen': hide([g.fx.volume.mesh]), 'Gas: Feuer': hide([g.fx.hot.mesh]), 'Gas: Triebwerke': hide([g.fx.plume.mesh]),
    'Funken': hide([g.fx.points.mesh]), 'Splitter': hide(g.fx.shard.sets.map((s) => s.mesh)), 'Leuchtspur': hide([g.fx.shots.mesh, g.fx.flames.mesh]), 'Schilde': hide([...g.shells.values()].map((s) => s.mesh)),
    ...(P.mask ? { 'Tiefe auflösen': swap(P, 'mask', gl.COLOR_BUFFER_BIT) } : {}),
    ...(P.level?.hull ? { 'Rumpf halb so fein': { on() { P.level.was = P.level.hull; P.level.hull *= .5; g.sight(); }, off() { P.level.hull = P.level.was; g.sight(); } }, 'Bild auf 70 %': { on() { P.setScale(.7); }, off() { P.setScale(1); } } } : {}),
    'Lampen (8)': { on() { for (const s of g.fx.light.slots) s.light.visible = false; }, off() { for (const s of g.fx.light.slots) s.light.visible = true; } },
  };
  const pick = '${arg('only', '')}'.split(',').filter(Boolean), out = {}, med = (l) => { l.sort((a, b) => a - b); return l[l.length >> 2]; };      // lower quartile: other programs only ever add time
  await draw(30); const info = { calls: R.info.render.calls, tris: R.info.render.triangles }, base = [];
  for (const [k, c] of Object.entries(cases)) {
    if (bare && k.includes('Rumpf')) continue; if (pick.length && !pick.some((p) => k.toLowerCase().includes(p.toLowerCase()))) continue;
    const A = [], B = []; for (let r = 0; r < ${arg('rounds', 5)}; r++) { await draw(3); A.push(await draw(20)); c.on(); await draw(3); B.push(await draw(20)); c.off(); }
    const a = Math.min(...A), b = Math.min(...B); base.push(a); out[k] = [a, b];
  }
  // cost of the levels: many pictures in a row without a sync, so that the GPU neither waits nor clocks down
  const flow = {}; if (${process.argv.includes('--levels')}) {
    const run = async (n) => { sync(); const a = performance.now(); for (let i = 0; i < n; i++) { g.cameraFrame(0); g.present(0); if (!S.autoUpdate) S.needsUpdate = i % 2 === 0; g.renderFrame(0); } sync(); const t = (performance.now() - a) / n; await new Promise((r) => setTimeout(r, 0)); return t; };
    const set = (q) => { g.ui.settings.quality = q; g.setting('quality', q); };
    for (let r = 0; r < 4; r++) for (const q of [2, 1, 0]) { set(q); await run(6); const t = await run(50); if (r) (flow[q] ||= []).push(t); } set(${arg('quality', 2)});
  }
  const cpu = []; for (let i = 0; i < 40; i++) { const a = performance.now(); g.present(0); const b = performance.now(); g.renderFrame(0); const c = performance.now(); sync(); cpu.push([b - a, c - b]); }
  window.OUT = { flow, all: base.length ? med(base) : await draw(20), out, ...info, present: med(cpu.map((x) => x[0])), submit: med(cpu.map((x) => x[1])), time: g.world.time, px: [P.width, P.height] };
`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const log = console.log; let got = null; console.log = (...a) => { got = a.at(-1); };
  const { errors } = await capture('src/main.js', [{ wait: 'window.READY' }, { eval: page }, { log: 'window.OUT' }], { width, height, exclusive: process.argv.includes('--alone') }); console.log = log;
  if (errors.length) { console.error(errors.slice(0, 4).join('\n')); process.exitCode = 1; }
  if (got) {
    const o = JSON.parse(got), n = (x) => x.toFixed(2).padStart(6); console.log(`${arg('case', 'fleet:rings:carrier')} Stufe ${arg('quality', 2)} bei ${o.time.toFixed(0)} s, ${o.px.join('x')}, ${n(o.all)} ms je Bild am Stück, ${o.calls} Aufrufe, ${(o.tris / 1e6).toFixed(2)} M Dreiecke, CPU present ${n(o.present)} render ${n(o.submit)} ms`);
    for (const q of [2, 1, 0]) if (o.flow[q]) console.log(`  Stufe ${q}: ${n(Math.min(...o.flow[q]))} ms je Bild  (${o.flow[q].map((x) => x.toFixed(1)).join(', ')})`);
    for (const [k, [a, b]] of Object.entries(o.out).sort((x, y) => y[1][0] - y[1][1] - x[1][0] + x[1][1])) console.log(`  ${n(a - b)} ms  ${k}`);
  }
}
