/** Maps without WebGL: texts complete, rocks and forces of nature keep fleets, stations and wrecks free, every sound of the contract exists. */
import { readFile, readdir } from 'node:fs/promises';
import { MAPS, MAP_ORDER } from '../src/maps.js';
import { LAYOUT, SPAWN, WING, makeRoom, populate, toLine } from '../src/render/env/placement.js';

import { SHOTS } from '../src/audio/shots.js';
import { LOOPS } from '../src/audio/loops.js';
import { HAZARDS, HOLE, across, airDepth, boulder, boulders, inFlare, inGas, inGust, inStreak, onLane } from '../src/render/env/hazards.js';

const bad = [], check = (ok, text) => { if (!ok) bad.push(text); };
const env = await readFile(new URL('../src/render/environment.js', import.meta.url), 'utf8'), built = env.match(/const BUILD = \{([^}]*)\}/)[1].split(',').map((x) => x.trim());

/** Distance by which every deadly zone of a map misses a point; a flare reaches everything and only wears shields down. */
function margin(id, p, rocks) {
  let m = 1e9; const on = {};
  for (const h of HAZARDS[id]) {
    if (h.type === 'air') m = Math.min(m, p.x * h.up.x + p.y * h.up.y + p.z * h.up.z - h.top);
    if (h.lanes) for (const l of h.lanes) m = Math.min(m, onLane(l, p, on).d - h.r);
    if (h.type === 'storm') for (const c of h.clouds) m = Math.min(m, Math.hypot(p.x - c.pos.x, p.y - c.pos.y, p.z - c.pos.z) - c.r);
    if (h.type === 'hole') m = Math.min(m, Math.hypot(p.x - h.pos.x, p.y - h.pos.y, p.z - h.pos.z) - h.disc.outer);
    if (h.type === 'lava') for (const a of rocks) if (a.heat >= h.hot) m = Math.min(m, a.pos.distanceTo(p) - a.r * h.near[0] - h.near[1]);
  }
  return m;
}
function safe(id, L) {
  check(HAZARDS[id]?.length, `${id}: no force of nature`); const rocks = []; if (L.rocks) populate(id, { list: rocks, add(p, r, kind, o) { rocks.push({ pos: p.clone(), r, ...o }); } });
  for (const [i, s] of L.sites.entries()) { const m = margin(id, s.pos, rocks); check(m > 175, `${id}: site ${i} is ${Math.round(m)} m from a deadly zone`); }
  for (const z of [1, -1]) for (let x = -WING; x <= WING; x += 90) { const m = margin(id, { x, y: 0, z: z * SPAWN * 1.05 }, rocks); check(m > 160, `${id}: spawn line at ${x}, ${z} is ${Math.round(m)} m from a deadly zone`); }
}
{ // the helpers agree with what the data says
  const o = { x: 0, y: 0, z: 0 }, S = HAZARDS.rings[0], J = HAZARDS.comet[0], F = HAZARDS.binary[0], C = HAZARDS.nebula[0].clouds[0], A = HAZARDS.orbit[0], at = (v, k) => ({ x: v.x * k, y: v.y * k, z: v.z * k }), on = {};
  for (const d of [S.lanes[0].dir, { x: 0, y: 1, z: 0 }]) { const u = {}, w = {}; across(d, u, w); check(Math.abs(Math.hypot(u.x, u.y, u.z) - 1) < 1e-6 && Math.abs(Math.hypot(w.x, w.y, w.z) - 1) < 1e-6, 'across'); }
  boulders(S); for (let i = 0; i < S.count; i++) for (const t of [0, 30, S.lasts]) { const r = boulder(S, 1, i, t, o); check(r >= S.sizes[0] && r <= S.sizes[1] && onLane(S.lanes[1], o, on).d < S.r && (t || on.s <= -S.reach) && (t < S.lasts || on.s > S.reach - 500), `boulder ${i} at ${t}`); }
  check(airDepth(A, at(A.up, A.top + 1)) === 0 && airDepth(A, at(A.up, A.deep)) > 0.999, 'airDepth'); check(inGas(HAZARDS.nebula[0], C.pos) === 1 && inGas(HAZARDS.nebula[0], { x: 0, y: 3000, z: 0 }) === 0, 'inGas');
  const mid = J.lanes[0].pos; check(inGust(J, 0, 1, mid) === 0 && inGust(J, 0, (J.reach + 800) / J.speed, mid) > 0.9 && inGust(J, 0, J.lasts, mid) === 0 && inStreak(J, J.streaks[0].pos) === 1, 'inGust, inStreak');
  const z = { x: 0, y: 0, z: 0 }; check(inFlare(F, 0, 5, z) === 0 && inFlare(F, 0, F.reach / F.speed + 0.1, z) > 0.9 && inFlare(F, 0, F.lasts, z) === 0, 'inFlare'); check(Math.abs(Math.hypot(...Object.values(HAZARDS.blackhole[0].pos)) - 12000) < 1 && HOLE.rs > 300, 'hole');
}
check(new Set(MAP_ORDER).size === MAP_ORDER.length, 'map listed twice');
for (const id of new Set([...MAP_ORDER, ...Object.keys(MAPS), ...Object.keys(LAYOUT), ...built])) {
  const m = MAPS[id]; check(MAP_ORDER.includes(id) && m?.id === id && m.name && /\.$/.test(m.text || '') && /\.$/.test(m.effect || ''), `${id}: maps.js incomplete`); check(built.includes(id), `${id}: no builder`); const L = LAYOUT[id]; if (!L) { bad.push(`${id}: no layout`); continue; }
  for (const side of [0, 1, -1]) check(L.sites.some((s) => s.side === side), `${id}: no site for side ${side}`);
  for (const [i, s] of L.sites.entries()) {
    check(Math.abs(s.quat.length() - 1) < 1e-6, `${id}: site ${i} quat`); for (const z of [1, -1]) check(toLine(s.pos, z * SPAWN * 1.05) > 560, `${id}: site ${i} on a spawn line`);
    check(Math.hypot(s.pos.x, s.pos.y) > 600, `${id}: site ${i} in the line of fire`); if (s.side >= 0) check(s.pos.z * (s.side ? -1 : 1) > SPAWN + 500, `${id}: site ${i} not behind its fleet`);
    for (const o of L.sites.slice(i + 1)) check(o.pos.distanceTo(s.pos) > 900, `${id}: sites too close`); for (const w of L.wrecks || []) check(w.pos.distanceTo(s.pos) > 480, `${id}: wreck ${w.classId} at site ${i}: ${Math.round(w.pos.distanceTo(s.pos))} m`);
  }
  safe(id, L);
  if (!L.rocks) continue;
  const list = [], field = { list, add(p, r, kind, o) { list.push({ pos: p.clone(), r, kind, alive: true, ...o }); } }; populate(id, field);
  check(list.length === L.rocks.scatter.count, `${id}: only ${list.length} of ${L.rocks.scatter.count} rocks placed`);
  for (const a of list) {
    const R = a.r * 1.15; check(a.r >= 12 && L.rocks.kinds.includes(a.kind), `${id}: bad rock`);
    for (const z of [1, -1]) check(toLine(a.pos, z * SPAWN * 1.05) - R > 320, `${id}: rock on a spawn line`);
    for (const s of L.sites) { let near = 1e9; for (let t = 0; t <= 1500; t += 30) near = Math.min(near, a.pos.clone().addScaledVector(a.vel, t).distanceTo(s.pos) - R); check(a.pos.distanceTo(s.pos) - R >= 450 && near > 200, `${id}: rock ${Math.round(a.r)} m comes within ${Math.round(near)} m of a site`); }
    for (const w of L.wrecks || []) check(w.pos.distanceTo(a.pos) > a.r + 300, `${id}: rock in a wreck`);
  }
  const p = list[0].pos.clone(); check(makeRoom(list, p, 200) && list.every((a) => a.pos.distanceTo(p) >= a.r + 200), `${id}: makeRoom`);
}
{ // what the contract names, and whatever any part of the game asks for
  const src = new URL('../src/', import.meta.url), has = (l, k) => Object.hasOwn(l, k);
  for (const k of 'beam beam_hit decoy mine_drop mine_blast jump_in jump_out board_launch board_breach board_fight captured dock_on dock_off objective objective_fail order map_open shutter flare_warn flare lightning pelt gust stream deep swallowed'.split(' ')) check(has(SHOTS, k), `sound ${k} missing`);
  for (const k of ['beam_hum', 'hyperspace']) check(has(LOOPS, k), `loop ${k} missing`);
  for (const f of await readdir(src, { recursive: true })) {
    if (!f.endsWith('.js') || f.startsWith('audio')) continue; const t = await readFile(new URL(f, src), 'utf8');
    for (const m of t.matchAll(/audio\??\.play\(\s*'(\w+)'|\bau\.play\('(\w+)'/g)) check(has(SHOTS, m[1] || m[2]), `${f} plays ${m[1] || m[2]}, which does not exist`);
    for (const m of t.matchAll(/setLoop\('(\w+)'/g)) check(has(LOOPS, m[1]) || m[1].startsWith('music'), `${f} sets loop ${m[1]}, which does not exist`);
  }
  for (const [k, d] of Object.entries(SHOTS)) check(d.dur > 0 && d.dur < 12 && d.n > 0 && Number.isFinite(d.db) && (!d.lead || d.lead < d.dur), `sound ${k}: bad numbers`);
}
if (bad.length) { console.error(bad.join('\n')); process.exitCode = 1; } else console.log(`${MAP_ORDER.length} maps ok`);
