/** Forces of the maps, headless: each one warns before it hurts, shelter works, the hole keeps what it has, captains survive, nothing turns into NaN. */
import * as THREE from 'three';
import { LAYOUT, populate } from '../src/render/env/placement.js';
import { HAZARDS } from '../src/render/env/hazards.js';
import { Captain } from '../src/sim/ai.js';
import { Hazards, LOOSE, SHELL } from '../src/sim/hazards.js';
import { World } from '../src/sim/world.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), DT = 1 / 60, Q = (dir) => new THREE.Quaternion().setFromUnitVectors(V(0, 0, -1), V().copy(dir).normalize()); let bad = 0, log;
const ok = (text, on, more = '') => { if (!on) bad++; console.log(`${on ? 'ok  ' : 'FEHL'} ${text}${more ? ` (${more})` : ''}`); };
const count = (n, f = () => true) => log.filter((x) => x.n === n && f(x.x)).length;
/** skip: seconds of the clock of the first force that have passed already */
function make(map, skip = 0, only = null, seed = 3) {
  log = []; const w = new World({ seed, onEvent: (n, x) => log.push({ n, x, t: w.time }) }); w.later = () => { const H = new Hazards(w, HAZARDS[map].filter((h) => !only || h.type === only)); for (const f of H.list) if (f.data.every) f.t = Math.max(.1, f.t - skip); return H; }; return w;
}
const ship = (w, classId, pos, dir = V(0, 0, -1), side = 0) => { const s = w.addShip({ classId, side, name: classId, pos, quat: Q(dir), seed: 2 + w.ships.length }); s.input.throttle = 0; return s; };
const rock = (w, pos, r, heat = 0) => { const x = { pos, vel: V(), r, hp: r * r * .9, alive: true, quat: new THREE.Quaternion(), spin: V(), kind: 'rock', shape: 0, look: [0, 1, heat] }; w.asteroids.push(x); return x; };
const charge = (s) => s.shield.q.reduce((a, b) => a + b, 0), finite = (w) => w.bodies.every((b) => Number.isFinite(b.pos.x + b.vel.x + b.quat.w)) && w.asteroids.every((x) => Number.isFinite(x.pos.x + x.vel.x)) && w.craft.every((x) => Number.isFinite(x.pos.x));
let fine = true; const run = (w, sec, each = null) => { for (let i = 0; i < sec * 60; i++) { each?.(w.time); w.step(DT); } fine &&= finite(w); };
/** Runs and notes when the bridge first spoke and when the ship first lost shield or hull. */
function watch(w, s, sec, each) { const o = { told: null, hurt: null, states: new Set() }, H = w.hazards, q0 = charge(s); let low = q0; run(w, sec, (t) => { each?.(t); const r = H.report(s); if (r) { o.told ??= t; o.states.add(r.state); } if (o.hurt === null && (charge(s) < low - .02 || s.shield.down.some((x) => x > 0) || s.hull.alive < s.hull.total)) o.hurt = t; low = Math.max(low, charge(s)); }); return o; }
const lead = (o) => `Meldung ${o.told?.toFixed(1)} s, Schaden ${o.hurt?.toFixed(1)} s, ${[...o.states].join(' ')}`;

{ // air
  const h = HAZARDS.orbit[0], up = V().copy(h.up), w = make('orbit'), s = ship(w, 'cruiser', up.clone().multiplyScalar(h.top + 420), V(1, 0, 0)), t = ship(w, 'destroyer', up.clone().multiplyScalar(h.top - 900).add(V(600, 0, 0)), V(1, 0, 0), 1), H = w.later(); s.assist = t.assist = false; s.vel.copy(up).multiplyScalar(-75); w.killShip(t, 'test'); t.vel.set(150, 0, 0); const n0 = t.hull.alive;
  const o = watch(w, s, 13); ok('Luft: Warnung vor dem Schaden', o.told !== null && o.hurt > o.told + 2, lead(o)); ok('Luft heizt die Unterseite', s.hull.hot.length > 0); ok('Luft bremst', Math.abs(t.vel.dot(V(1, 0, 0))) < 120, `${t.vel.x.toFixed(0)} statt 150 m/s`); ok('Wracks sinken und verglühen', t.vel.dot(up) < -15 && t.hull.alive < n0 - 30, `${n0 - t.hull.alive} Teile, ${t.vel.dot(up).toFixed(0)} m/s`);
  t.body.pos.copy(up).multiplyScalar(h.deep - 50); run(w, .5); ok('Unten bleibt nichts übrig', count('swallowed', (x) => x.how === 'air') >= 1); void H;
}
{ // stream and dust
  const h = HAZARDS.rings[0], l = h.lanes[0], dir = V().copy(l.dir), w = make('rings', 40), mid = V().copy(l.pos), s = ship(w, 'cruiser', mid.clone(), V(1, 0, 0)), wall = rock(w, mid.clone().addScaledVector(dir, 900), 330), t = ship(w, 'cruiser', mid.clone().addScaledVector(dir, 1450), V(1, 0, 0), 1); w.later(); wall.hp = 1e9;
  const d0 = wall.pos.clone(), o = watch(w, s, 62), warn = log.find((x) => x.n === 'hazard' && x.x.phase === 'warn')?.t, hits = count('boulder', (x) => x.ship === s), safe = count('boulder', (x) => x.ship === t); ok('Felsstrom: mindestens 8 s vorher angekündigt', warn !== undefined && o.hurt - warn > 8 && hits > 0, `${lead(o)}, ${hits} Treffer`); ok('Hinter einem großen Felsen ist es ruhiger', safe * 3 <= hits, `${safe} gegen ${hits}`); void d0;
  const w2 = make('rings'), f = ship(w2, 'corvette', V(0, h.layer.y, 0), V(0, 0, -1)), g = ship(w2, 'corvette', V(900, h.layer.y, 0), V(0, 0, -1)); w2.later(); f.input.throttle = 1; g.input.throttle = .4; const p = watch(w2, f, 12); ok('Ringstaub trifft nur, wer schnell ist', p.told < p.hurt && f.shield.q[0] < .8 && charge(g) > 3.99, `Bug ${f.shield.q[0].toFixed(2)}, langsam ${g.shield.q[0].toFixed(2)}`);
}
{ // storm
  const h = HAZARDS.nebula[0], c = h.clouds[0], w = make('nebula'), s = ship(w, 'cruiser', V(c.pos.x + c.r + 300, c.pos.y, c.pos.z)), t = ship(w, 'cruiser', V(c.pos.x - c.r - 300, c.pos.y, c.pos.z), V(0, 0, -1), 1); w.later(); const said = new Map(); run(w, 21, (time) => { for (const x of [s, t]) if (w.hazards.report(x)?.state === 'bolt' && !said.has(x)) said.set(x, time); }); const first = log.find((x) => x.n === 'lightning'), at = first.x.ship, i = first.x.side; ok('Blitz: Schiff vorher gewarnt', first.t - said.get(at) > 6, `${(first.t - said.get(at)).toFixed(1)} s`); ok('Blitz legt eine Schildseite lahm', at && i >= 0 && count('shieldDown', (x) => x.ship === at) > 0);
  s.shield.q.fill(1); t.shield.q.fill(1); s.shield.down.fill(0); t.shield.down.fill(0); s.shield.set(0, 3, 3); log.length = 0; run(w, 14); const l = log.find((x) => x.n === 'lightning'); ok('Wer die Schilde senkt, wird verschont', l.x.ship === t && w.hazards.target(s) === false);
  ok('Im Gas sieht die Zielsuche wenig', w.hazards.lockRange({ pos: V().copy(c.pos) }, s) < .4 && w.hazards.lockRange({ pos: V(9000, 0, 0) }, null) === 1);
}
{ // hulks and lava
  const w = make('graveyard', 0, 'derelict'), k = ship(w, 'cruiser', V()), s = ship(w, 'destroyer', V(240, 0, 0)); k.dead = k.gone = k.hulk = true; k.deadAt = -999; k.power = 0; w.ships.splice(0, 1); w.hulks = [k]; const H = w.later(), n = H.list[0].loads.length, o = watch(w, s, 1); const m = H.list[0].loads[0].room; for (let i = 0; i < 4; i++) w.explode(k.body.toWorld(V(...m.def.centre), V()), V(), { r: 10, power: 520, kind: 'torpedo', body: k.body }); const q = charge(s); run(w, 7); ok('Alte Wracks: gemeldet, explodieren in einer Kette', n > 1 && o.states.has('hulk') && o.hurt === null && count('derelict') > 1, `${count('derelict')} von ${n}`); ok('Die Druckwelle trifft Schiffe in der Nähe', charge(s) < q - .1 || s.hull.alive < s.hull.total, `Ladung ${q.toFixed(1)} auf ${charge(s).toFixed(1)}`);
  const w2 = make('graveyard', 18, 'lava'), x = rock(w2, V(), 60, .8), t = ship(w2, 'destroyer', V(320, 0, 0)); w2.later(); const p = watch(w2, t, 16), on = log.find((y) => y.n === 'hazard' && y.x.phase === 'on')?.t; ok('Glutbrocken: 8 s Warnung, dann Druckwelle und Bruchstücke', p.told < on - 6 && p.hurt >= on && !x.alive && w2.asteroids.some((y) => y.alive && y.vel.length() > 2), lead(p));
}
{ // hole
  const h = HAZARDS.blackhole[0], H0 = V().copy(h.pos), out = V(0, 1, 0), w = make('blackhole'), s = ship(w, 'cruiser', H0.clone().addScaledVector(out, 5200), out), t = ship(w, 'cruiser', H0.clone().addScaledVector(out, 1500).add(V(900, 0, 0)), out, 1), u = ship(w, 'corvette', H0.clone().add(V(0, 0, h.horizon * .6)), out, 1), H = w.later(); s.input.throttle = 1; s.input.boost = true; w.killCraft; const n0 = t.hull.alive;
  run(w, 1); ok('Loch: Was den Horizont überquert, ist weg, ohne Explosion', u.dead && u.body.dead && count('swallowed', (x) => x.ship === u) === 1 && count('explosion') === 0); ok('Loch: tief unten reicht der Antrieb nicht', H.report(t)?.state === 'lost');
  run(w, 24); ok('Loch: außen kommt man mit laufendem Antrieb weg', !s.dead && s.pos.distanceTo(H0) > 5400, `${s.pos.distanceTo(H0).toFixed(0)} m, Schwerkraft ${(H.report(s).k * 100).toFixed(0)} %`); ok('Loch: Gezeiten zerren am Rumpf, dann ist Schluss', t.hull.alive < n0 && t.body.dead);
  const p = V(4000, 0, 0).add(H0); ok('Loch: Geschosse fallen auch', H.pull(p, V(), SHELL).x < -8 && H.pull(V(), V()).length() < 1.2); for (const x of w.shots) void x;
}
{ // jets
  const h = HAZARDS.comet[0], w = make('comet', 20), s = ship(w, 'corvette', V(120, 0, 0), V(1, 0, 0)); w.later(); w.killShip; s.assist = false; const o = watch(w, s, 26), warn = log.find((x) => x.n === 'hazard')?.t, v = s.vel.dot(V().copy(h.wind)); ok('Böe: angekündigt, dann schiebt sie', warn < o.hurt - 6 && v > 25, `${v.toFixed(0)} m/s, ${lead(o)}`); const k = h.streaks[0]; ok('Dichte Gasstreifen verbergen', w.hazards.lockRange({ pos: V(9000, 0, 0) }, { pos: V().copy(k.pos) }) < .4); void LOOSE;
}
{ // flare
  const h = HAZARDS.binary[0], D = V().copy(h.from[0].dir), w = make('binary', 38), s = ship(w, 'cruiser', V(0, 900, 0)), t = ship(w, 'cruiser', V(0, -900, 0), V(0, 0, -1), 1); rock(w, t.pos.clone().addScaledVector(D, 420), 190); w.later(); const o = watch(w, s, 21), i = s.shield.towards(D), warn = log.find((x) => x.n === 'hazard')?.t; let lowS = 0, lowT = 0; for (const e of log) if (e.n === 'shieldDown') { if (e.x.ship === s) lowS++; else lowT++; }
  ok('Strahlungsausbruch: 8 s Warnung, dann leidet die Seite zum Stern', o.hurt - warn > 8 && (lowS > 0 || s.shield.q[i] < .6), `${lead(o)}, Seite ${i} ${s.shield.q[i].toFixed(2)}`); ok('Schatten schützt', !lowT && charge(t) > 3.95, `Ladung ${charge(t).toFixed(2)}`);
}
{ // rocks move
  const w = make('rings'), x = rock(w, V(), 24), y = rock(w, V(0, 0, -130), 26); for (let i = 0; i < 3; i++) w.explode(V(0, 0, 24), V(), { r: 6, power: 215 }); const v = x.vel.length(); run(w, 14); ok('Treffer schieben Felsen, Felsen stoßen Felsen', v > 6 && x.vel.z > -v && y.vel.length() > .5 && fine, `${v.toFixed(0)} m/s, dann ${y.vel.length().toFixed(1)} m/s`);
}
{ // captains on every map without an enemy shot: nobody is lost to nature
  let lost = 0, all = 0, ms = 0, n = 0, most = 0; const think = Captain.prototype.think, own = /hazards/.test(Captain.toString()); if (!own) Captain.prototype.think = function () { think.call(this); this.ship.world.hazards?.guide(this); };
  for (const map of Object.keys(HAZARDS)) {
    const w = make(map, 22, null, 7); if (LAYOUT[map].rocks) populate(map, { list: w.asteroids, add: (p, r, kind, o) => { Object.assign(rock(w, p.clone(), r, o.heat), { vel: o.vel }); } });
    for (const side of [0, 1]) ['cruiser', 'destroyer', 'corvette'].forEach((id, i) => { const s = ship(w, id, V((i - 1) * 420, 0, side ? -1900 : 1900), V(0, 0, side ? 1 : -1), side); for (const t of s.turrets) t.alive = false; for (const k in s.ammo) s.ammo[k] = 0; if (s.wing) s.wing.stock = { interceptor: 0, bomber: 0 }; w.captains.push(new Captain(s)); all++; });
    const H = w.later(), f = H.step.bind(H); H.step = (dt) => { const t = performance.now(); f(dt); const q = performance.now() - t; ms += q; n++; }; run(w, 50); lost += w.ships.filter((s) => s.dead).length; most = Math.max(most, ms / n);
  }
  ok('Kapitäne überleben die Umgebung', lost === 0, `${lost} von ${all} verloren`); ok('Aufwand unter 0,1 ms je Schritt', ms / n < .1, `${(ms / n * 1000).toFixed(1)} µs`);
}
ok('Alle Werte endlich', fine);
if (bad) process.exitCode = 1;
