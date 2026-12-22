import * as THREE from 'three';
import { rng } from '../../math.js';
import { WIND } from './hazards.js';

/** Fleets start here on the Z axis, spread over WING metres to each side. */
export const SPAWN = 1900, WING = 1350;
/** Free space around a station (surface of a rock to the centre of the site) at the start of a battle. */
export const SITE_CLEAR = 470;

const UP = new THREE.Vector3(0, 1, 0), at = (side, x, y, z, yaw) => ({ side, pos: new THREE.Vector3(x, y, z), quat: new THREE.Quaternion().setFromAxisAngle(UP, yaw) });
const wreck = (classId, x, y, z, ex, ey, ez, seed) => ({ classId, pos: new THREE.Vector3(x, y, z), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(ex, ey, ez)), seed });
const flat = (r, p, far, y) => { const a = r.range(0, 6.2832), d = Math.sqrt(r.range(0.01, 1)) * far; p.set(Math.cos(a) * d, y, Math.sin(a) * d); };

/**
 * Everything of a map that the simulation touches: places for stations, collidable rocks, wrecks. No WebGL in here, so tools/env-test.mjs can check it.
 * sites: side 0 behind the own fleet, 1 behind the enemy, -1 open to both; the first open one has the best backdrop as seen from the own fleet.
 * rocks: arguments of AsteroidField and of scatter.
 */
export const LAYOUT = {
  orbit: { sites: [at(0, -1080, -430, 2580, .5), at(1, 760, 160, -2760, Math.PI + .5), at(-1, 900, -210, 60, 1.2), at(-1, -860, 120, -420, -.7)] },

  rings: {
    sites: [at(0, 720, 160, 2740, .4), at(1, -820, 190, -2780, Math.PI - .5), at(-1, -760, 210, 260, -.9), at(-1, 880, 150, -340, .9)],
    // a slab along the ring plane, thicker towards its core below the fleets
    rocks: { kinds: ['ice', 'rock'], seed: 21, scatter: { count: 165, seed: 77, sizes: [14, 240, 1.25], kind: (r) => (r() < 0.6 ? 'ice' : 'rock'), speed: 1.6, place: (r, p, size) => {
      const a = r.range(0, 6.2832), d = Math.sqrt(r.range(0.002, 1)) * 7200, y = -(r() ** 1.4) * 900 + r.range(-1, 1) * 330; p.set(Math.cos(a) * d, y - (size > 110 ? 260 : 0), Math.sin(a) * d); } } },
  },

  nebula: {
    sites: [at(0, -680, 60, 2740, .6), at(1, 700, -120, -2760, Math.PI + .4), at(-1, 760, -140, 120, 1.0), at(-1, -900, 220, 560, -.8)],
    rocks: { kinds: ['dark'], seed: 33, scatter: { count: 74, seed: 19, sizes: [15, 330, 1.05], kind: 'dark', speed: 1.2, place: (r, p, size) => {
      const c = r.pick(CLUMPS), s = 350 + r() * 1100 + (size > 150 ? 500 : 0), z = r.range(-1, 1), a = r.range(0, 6.2832), q = Math.sqrt(1 - z * z); p.set(c[0] + Math.cos(a) * q * s, c[1] + z * s * 0.7, c[2] + Math.sin(a) * q * s); } } },
  },

  graveyard: {
    sites: [at(0, 680, 80, 2760, -.5), at(1, 820, 90, -2800, Math.PI + .6), at(-1, 900, 40, -140, .8), at(-1, -820, -160, 700, -1.0)],
    // the heaviest hull comes last, lower quality leaves it out
    wrecks: [wreck('cruiser', -760, 90, -420, 0.35, 1.05, 0.7, 501), wreck('destroyer', 420, -250, 640, -0.5, 2.3, 1.9, 502), wreck('corvette', -260, -240, 380, 1.2, 0.3, 2.4, 504), wreck('carrier', 1150, 260, -1060, 0.25, -0.6, -0.45, 503)],
    rocks: { kinds: ['crust'], seed: 55, glow: true, scatter: { count: 62, seed: 23, sizes: [13, 210, 1.2], kind: 'crust', speed: 3, heat: (r) => (r() < 0.3 ? r.range(0.35, 1) : 0), place: (r, p) => flat(r, p, 6200, r.range(-1, 1) * 900 * r()) } },
  },

  blackhole: {
    sites: [at(0, 900, -260, 2700, -.6), at(1, -860, 160, -2760, Math.PI - .6), at(-1, -760, 170, 320, -.8), at(-1, 860, -160, -260, 1.0)],
    rocks: { kinds: ['dark'], seed: 88, glow: true, scatter: { count: 30, seed: 5, sizes: [14, 190, 1.1], kind: 'dark', speed: 4, heat: (r) => (r() < 0.45 ? r.range(0.4, 1) : 0), place: (r, p) => flat(r, p, 5600, r.range(-900, 700)) } },
  },

  binary: {
    sites: [at(0, 840, 110, 2740, -.5), at(1, -780, 170, -2800, Math.PI + .5), at(-1, -900, 60, 40, -.9), at(-1, 860, 130, -520, .8)],
    // few bodies, but moonlets: each is a wall to hide a whole squadron behind, with open space between them
    rocks: { kinds: ['slag'], seed: 91, glow: true, scatter: { count: 34, seed: 31, sizes: [34, 430, 0.62], kind: 'slag', speed: 1.1, heat: (r) => (r() < 0.7 ? r.range(0.45, 1) : 0), place: (r, p, size) => flat(r, p, size > 260 ? 3400 : 5600, r.range(-1, 1) * (size > 260 ? 620 : 900)) } },
  },
};

/** Way of the gas on the comet map: away from the star. */
export const TAIL = new THREE.Vector3().copy(WIND);
{
  // blocks travel in lanes along the tail, with open water between them; the lanes pass above, below and beside the line between the fleets
  const lanes = [[-1150, 380], [900, -420], [300, 760], [-420, -780], [1900, 260], [-2300, -320], [2700, -900], [-3100, 700]], u = new THREE.Vector3(0, 1, 0).cross(TAIL).normalize(), w = TAIL.clone().cross(u);
  LAYOUT.comet = {
    sites: [at(0, -860, -140, 2700, .6), at(1, 900, 150, -2780, Math.PI - .5), at(-1, 820, 110, 160, .9), at(-1, -900, -190, -260, -.8)],
    rocks: { kinds: ['frost'], seed: 47, scatter: { count: 118, seed: 14, sizes: [15, 300, 1.05], kind: 'frost', speed: 1.6, place: (r, p, size) => {
      const l = r.pick(lanes), s = r.range(-1, 1), a = r.range(0, 6.2832), d = (90 + 420 * r()) * (size > 140 ? 1.5 : 1); p.copy(TAIL).multiplyScalar(s * 6200).addScaledVector(u, l[0] + Math.cos(a) * d).addScaledVector(w, l[1] + Math.sin(a) * d); } } },
  };
}
const CLUMPS = [[-1500, -300, -300], [1700, 350, 500], [900, -500, -1500], [-2600, 500, 1700], [3400, -200, -2600], [-3300, -500, -3400], [300, 700, 300]];

/** Distance from a point to the line on which a fleet lines up; z is SPAWN * 1.05, because the ships stagger to the rear. */
export function toLine(p, z) { const x = Math.max(-WING, Math.min(WING, p.x)); return Math.hypot(p.x - x, p.y, p.z - z); }

/**
 * Scatters collidable bodies. Every body keeps 700 m clearance (surface to point) from both spawn points, a lane free along both fleets, SITE_CLEAR
 * around every site and does not overlap others. Its drift never carries it into a station.
 * sizes: [min, max, power]; place: (rand, out, size) => writes a position.
 */
export function scatter(field, { count, seed, sizes, kind, place, sites = [], wrecks = [], clear = 700, speed = 2, heat }) {
  const r = rng(seed), p = new THREE.Vector3(), d = new THREE.Vector3(), ends = [new THREE.Vector3(0, 0, SPAWN), new THREE.Vector3(0, 0, -SPAWN)]; let n = 0;
  for (let tries = 0; n < count && tries < count * 60; tries++) {
    const u = n < 3 ? 0.985 + 0.005 * n : r(), size = sizes[0] * (1 - u * (1 - (sizes[0] / sizes[1]) ** sizes[2])) ** (-1 / sizes[2]), reach = size * 1.15;
    place(r, p, size); if (ends.some((e) => e.distanceTo(p) < clear + 20 + reach || toLine(p, e.z * 1.05) < 330 + reach)) continue;
    if (sites.some((s) => s.pos.distanceTo(p) < SITE_CLEAR + reach) || wrecks.some((w) => w.pos.distanceTo(p) < size + 330)) continue;
    if (field.list.some((a) => a.pos.distanceTo(p) < (a.r + size) * 1.25)) continue;
    const vel = new THREE.Vector3(r.range(-1, 1), r.range(-0.4, 0.4), r.range(-1, 1)).multiplyScalar(speed);
    for (const s of sites) { d.subVectors(s.pos, p); const k = vel.dot(d); if (k > 0 && d.lengthSq() - k * k / vel.lengthSq() < (reach + 380) ** 2) vel.addScaledVector(d, -2 * k / d.lengthSq()); }
    field.add(p, size, typeof kind === 'function' ? kind(r) : kind, { vel, heat: heat ? heat(r) : 0 }); n++;
  }
  return n;
}

/** Fills a field with the rocks of a map. */
export const populate = (id, field) => { const L = LAYOUT[id]; scatter(field, { ...L.rocks.scatter, sites: L.sites, wrecks: L.wrecks }); return field; };

/** Moves a point until a ball of radius r around it touches no rock. Writes into p; true when it found room. */
export function makeRoom(list, p, r) {
  for (let k = 0; k < 24; k++) {
    let hit = null, depth = 0; for (const a of list) { if (!a.alive) continue; const q = a.r * 1.15 + r - a.pos.distanceTo(p); if (q > depth) { depth = q; hit = a; } }
    if (!hit) return true; const dx = p.x - hit.pos.x, dy = p.y - hit.pos.y, dz = p.z - hit.pos.z, l = Math.hypot(dx, dy, dz) || 1, s = (depth + 5) / l; p.x += dx * s; p.y += (dy || 1) * s; p.z += dz * s;
  }
  return false;
}
