// Ortswahl im Gefecht: Deckung (aus level.cover, sonst aus dem Navigationsraster gesucht) und Flankenpunkte.
import * as THREE from 'three';
import { clamp, wrapAngle } from './math.js';

const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _d = V();

export function loadCover(level) {
  return (level?.cover || []).map(c => ({
    pos: V().fromArray(c.pos), normal: V().fromArray(c.normal).setY(0).normalize(), low: !!c.low,
  }));
}

const hidden = (env, threatEye, p, h) => !env.world.lineOfSight(threatEye, _a.set(p.x, p.y + h, p.z));
const visible = (env, threatEye, x, y, z) => env.world.lineOfSight(_b.set(x, y, z), threatEye);

// Prüft, ob ein Punkt gegen die Bedrohung schützt und von dort aus geschossen werden kann.
function evaluate(env, threatEye, p) {
  if (!hidden(env, threatEye, p, 0.72) || !hidden(env, threatEye, p, 1.02)) return null;
  if (visible(env, threatEye, p.x, p.y + 1.52, p.z)) {
    return { pos: p.clone(), low: true, peek: null, side: 0 };
  }
  // Seitlich hervorlehnen: Schritt quer zur Schussrichtung
  _d.set(threatEye.x - p.x, 0, threatEye.z - p.z).normalize();
  const rx = -_d.z, rz = _d.x; // rechts von der Blickrichtung
  const first = env.rng() < 0.5 ? 1 : -1;
  for (const side of [first, -first]) {
    for (const off of [0.55, 0.85]) {
      const x = p.x + rx * side * off, z = p.z + rz * side * off;
      const i = env.nav.lookup(Math.round(x / env.nav.cell), Math.round(z / env.nav.cell), p.y, 0.5);
      if (i < 0) continue;
      if (visible(env, threatEye, x, p.y + 1.45, z)) return { pos: p.clone(), low: false, peek: V().set(x, p.y, z), side };
    }
  }
  return null;
}

function crowd(env, agent, p) {
  let pen = 0;
  for (const o of env.agents) {
    if (o === agent || !o.alive) continue;
    const q = o.brain.cover?.pos || o.pos;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < 0.9) pen += 100;
    else if (d < 2.5) pen += 2.5 - d;
  }
  return pen;
}

export function chooseCover(env, agent, threat, threatEye, { exclude = null, advance = false } = {}) {
  const here = agent.pos;
  const dNow = Math.hypot(here.x - threat.x, here.z - threat.z);
  const list = [];
  for (const c of env.cover) {
    const dMe = Math.hypot(c.pos.x - here.x, c.pos.z - here.z);
    if (dMe > 12 || Math.abs(c.pos.y - here.y) > 1) continue;
    if (agent.bound && !env.indoor(c.pos)) continue;
    if (exclude && c.pos.distanceTo(exclude) < 1) continue;
    const dT = Math.hypot(c.pos.x - threat.x, c.pos.z - threat.z);
    if (dT < 3.2) continue;
    const facing = (c.normal.x * (c.pos.x - threat.x) + c.normal.z * (c.pos.z - threat.z)) / dT;
    if (facing < 0.25) continue;
    let score = -dMe * 0.55 - Math.abs(dT - (advance ? 5.5 : 8)) * 0.3 + facing * 2 - crowd(env, agent, c.pos) + env.rng() * 1.2;
    if (advance) score += clamp(dNow - dT, -4, 4) * 0.8;
    list.push({ c, score });
  }
  list.sort((a, b) => b.score - a.score);
  for (let i = 0; i < list.length && i < 6; i++) {
    const res = evaluate(env, threatEye, list[i].c.pos);
    if (res && !(agent.bound && res.peek && !env.indoor(res.peek))) return res;
  }
  // Nichts Passendes in level.cover: selbst im Raster suchen.
  let best = null, bs = -Infinity, found = 0;
  for (let k = 0; k < 28 && found < 4; k++) {
    const p = env.nav.randomNear(here, 0.5, 6.5, env.rng, _tmp, agent.bound);
    if (!p) continue;
    const dT = Math.hypot(p.x - threat.x, p.z - threat.z);
    if (dT < 3.2 || (exclude && p.distanceTo(exclude) < 1.5)) continue;
    const score = -p.distanceTo(here) * 0.6 - Math.abs(dT - 8) * 0.25 - crowd(env, agent, p) + (advance ? clamp(dNow - dT, -4, 4) : 0);
    if (score <= bs) continue;
    const res = evaluate(env, threatEye, p);
    if (res && !(agent.bound && res.peek && !env.indoor(res.peek))) { best = res; bs = score; found++; }
  }
  return best;
}
const _tmp = V();

export function chooseFlank(env, agent, threat, threatEye, axisYaw) {
  // axisYaw: Richtung von der Bedrohung zu den eigenen Leuten
  const side = agent.perk.flankSide;
  let best = null, bs = -Infinity;
  for (let k = 0; k < 10; k++) {
    const s = k < 6 ? side : -side;
    const a = axisYaw + s * (1.1 + env.rng() * 1.1), r = 4.5 + env.rng() * 5;
    _a.set(threat.x + Math.sin(a) * r, threat.y, threat.z + Math.cos(a) * r);
    const i = env.nav.lookup(Math.round(_a.x / env.nav.cell), Math.round(_a.z / env.nav.cell), threat.y, 1.2);
    if (i < 0 || env.nav.clear[i] < 1 || (agent.bound && !env.nav.indoor[i])) continue;
    const p = env.nav.pos(i);
    let score = -p.distanceTo(agent.pos) * 0.25 + (k < 6 ? 1 : 0) + env.rng();
    if (visible(env, threatEye, p.x, p.y + 1.45, p.z)) score += 2.5;
    score -= crowd(env, agent, p);
    if (score > bs) { bs = score; best = p; }
  }
  if (!best) return null;
  const extra = (x, z) => {
    const dx = x - threat.x, dz = z - threat.z, d = Math.hypot(dx, dz);
    if (d > 13) return 0;
    let c = 0;
    if (Math.abs(wrapAngle(Math.atan2(dx, dz) - axisYaw)) < 0.65 && d > 2) c += 1.4;
    if (d < 4) c += (4 - d) * 1.5;
    return c;
  };
  return { goal: best, extra };
}
