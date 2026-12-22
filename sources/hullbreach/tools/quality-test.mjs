/** Scale controller against a small model of a GPU behind vsync: it converges, holds, recovers, and leaves alone what resolution cannot fix. */
import { levelAfter, levelFor, ScaleControl } from '../src/render/scale.js';
import * as THREE from 'three';
import { MIN_SCALE, QUALITY } from '../src/render/quality.js';
import { SunShadow } from '../src/render/shadow.js';

let bad = 0; const ok = (name, pass, info = '') => { console.log(`${pass ? 'ok  ' : 'FEHL'} ${name} ${info}`); if (!pass) bad++; };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Milliseconds of a picture: fixed part, part that grows with the pixels, JavaScript; hz: display, 0 = no vsync. load(t) scales both parts. */
function run({ fixed = 4, pixels = 8, js = 2, hz = 60, seconds = 20, load = () => 1, min = .55, spike = 0, c = new ScaleControl({ min }) }) {
  const log = []; let t = 0, next = spike || Infinity;
  while (t < seconds) {
    const k = load(t), gpu = (fixed + pixels * c.scale ** 2) * k * (1 + (rnd() - .5) * .08); let ms = Math.max(gpu, js); if (t > next) { ms += 90; next += spike; }
    const tick = hz ? 1000 / hz : 0; if (tick) ms = Math.ceil(ms / tick - .02) * tick;
    t += ms / 1000; c.sample(ms / 1000, js / 1000); log.push({ t, ms, s: c.scale });
  }
  const from = (a) => log.filter((x) => x.t >= a), mean = (l, k) => l.reduce((n, x) => n + x[k], 0) / l.length; let changes = 0, turns = 0, dir = 0;
  for (let i = 1; i < log.length; i++) { const d = Math.sign(log[i].s - log[i - 1].s); if (!d || log[i].t < seconds / 2) continue; changes++; if (dir && d !== dir) turns++; dir = d; }
  return { c, log, from, mean, changes, turns, end: log.at(-1).s };
}

let r = run({}); ok('a fast machine keeps full resolution', r.log.every((x) => x.s === 1));
r = run({ hz: 120, fixed: 4, pixels: 7 }); ok('90 pictures on a 120 Hz display are no reason to act', r.log.every((x) => x.s === 1));
r = run({ fixed: 5, pixels: 22, hz: 0 }); { const first = r.log.find((x) => x.s < 1).t; ok('reacts within about half a second', first < .75, `${first.toFixed(2)} s`); }
r = run({ fixed: 5, pixels: 22, seconds: 60 }); { const ms = r.mean(r.from(30), 'ms'); ok('converges to 60 pictures behind vsync', ms < 17.6, `${ms.toFixed(1)} ms at ${r.end.toFixed(2)}`); ok('does not oscillate', r.turns <= 4, `${r.turns} turns, ${r.changes} changes in 30 s`); }
r = run({ fixed: 5, pixels: 22, seconds: 40, hz: 0 }); { const ms = r.mean(r.from(20), 'ms'); ok('converges without vsync', ms < 18.8 && ms > 12, `${ms.toFixed(1)} ms at ${r.end.toFixed(2)}`); }
r = run({ fixed: 8, pixels: 60, seconds: 10 }); ok('never goes below the lower end', r.log.every((x) => x.s >= .55) && r.end < .6, r.end.toFixed(2)); ok('notices that it starves', r.c.starved > 5, `${r.c.starved.toFixed(1)} s`);
r = run({ spike: 1.7, seconds: 30 }); ok('ignores single hiccups', r.log.every((x) => x.s === 1));
r = run({ fixed: 5, pixels: 9, seconds: 50, load: (t) => (t > 5 && t < 12 ? 2.2 : 1) }); { const low = Math.min(...r.log.map((x) => x.s)); ok('gives way under load and recovers fully', low < .8 && r.end === 1, `down to ${low.toFixed(2)}, back at ${r.log.find((x) => x.t > 12 && x.s === 1)?.t.toFixed(0)} s`); }
r = run({ js: 26, seconds: 20 }); ok('leaves the picture alone when JavaScript is the brake', r.log.every((x) => x.s === 1));
r = run({ hz: 50, seconds: 60 }); { const l = r.from(5), full = l.filter((x) => x.s === 1).length / l.length; ok('accepts a 50 Hz display', full > .85, `${Math.round(full * 100)} % at full resolution`); }
r = run({ hz: 30, seconds: 60 }); { const l = r.from(5), full = l.filter((x) => x.s === 1).length / l.length; ok('accepts a browser that saves power at 30 Hz', full > .85, `${Math.round(full * 100)} % at full resolution`); }
{ const c = new ScaleControl(); for (let i = 0; i < 40; i++) c.sample(1 / 60); c.sample(3); for (let i = 0; i < 40; i++) c.sample(1 / 60); c.sample(0); c.sample(NaN); ok('a hidden tab changes nothing', c.scale === 1); }
ok('first guess of the level', levelFor(4) === 2 && levelFor(14) === 1 && levelFor(60) === 0 && levelAfter(2, 60, 120) === 1 && levelAfter(2, 5, 120) === 2 && levelAfter(0, 90, 100) === 0);
ok('the levels only ever cost more', QUALITY.every((q, i) => !i || ['ratio', 'scale', 'samples', 'bloom', 'slices'].every((k) => q[k] >= QUALITY[i - 1][k]) && q.shadow.size >= QUALITY[i - 1].shadow.size) && QUALITY.every((q) => q.scale > MIN_SCALE));

// The shadow map is drawn again only when something in it has moved against the ship it sticks to.
const V = (x, y, z) => new THREE.Vector3(x, y, z), body = (pos, vel) => ({ pos, origin: pos, quat: new THREE.Quaternion(), vel, omega: V(0, 0, 0), radius: 60, dead: false, velAt: (p, o) => o.copy(vel) });
const redraws = (other, frames = 40) => {
  const sun = new THREE.DirectionalLight(), L = new SunShadow(sun), me = body(V(0, 0, 0), V(0, 0, -80)), B = [me, other], dir = V(.4, .8, .3).normalize(); sun.shadow.map = { dispose() {} }; L.setLevel({ ...QUALITY[1].shadow, every: 20 });
  for (let i = 0; i < frames; i++) { L.aim(dir, me.pos, 230, me, B, 1 / 60); for (const b of B) b.pos.addScaledVector(b.vel, 1 / 60); } return [L.count, L];
};
{ const [still, L] = redraws(body(V(150, 0, 0), V(0, 0, -80))), [fast] = redraws(body(V(150, 0, 0), V(0, 60, -80))), [far] = redraws(body(V(4000, 3000, 9000), V(0, 300, 0)));
  ok('shadows of ships in formation are drawn rarely', still <= 4, `${still} of 40`); ok('a passing ship has them drawn often', fast >= 20, `${fast} of 40`); ok('what is outside the map does not count', far === still, `${far} of 40`); ok('the beam covers what lies along the sun', L.covers(L.focus.clone().addScaledVector(L.dir, 5000), 1) && !L.covers(L.focus.clone().addScaledVector(L.right, 900), 60)); }
process.exitCode = bad ? 1 : 0;
