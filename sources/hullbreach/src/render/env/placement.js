import * as THREE from 'three';
import { rng } from '../../math.js';

/**
 * Scatters collidable bodies. Every body keeps 700 m clearance (surface to point) from both spawn points and does not overlap others.
 * sizes: [min, max, power]; shape: (rand, out) => writes a position.
 */
export function scatter(field, { count, seed, sizes, kind, place, spawn, clear = 700, speed = 2, heat }) {
  const r = rng(seed), p = new THREE.Vector3(), ends = [new THREE.Vector3(0, 0, spawn), new THREE.Vector3(0, 0, -spawn)]; let n = 0;
  for (let tries = 0; n < count && tries < count * 60; tries++) {
    const u = n < 3 ? 0.985 + 0.005 * n : r(), size = sizes[0] * (1 - u * (1 - (sizes[0] / sizes[1]) ** sizes[2])) ** (-1 / sizes[2]);
    place(r, p, size); if (ends.some((e) => e.distanceTo(p) < clear + 20 + size * 1.15)) continue;
    if (field.list.some((a) => a.pos.distanceTo(p) < (a.r + size) * 1.25)) continue;
    field.add(p, size, typeof kind === 'function' ? kind(r) : kind, { vel: new THREE.Vector3(r.range(-1, 1), r.range(-0.4, 0.4), r.range(-1, 1)).multiplyScalar(speed), heat: heat ? heat(r) : 0 }); n++;
  }
}
