import * as THREE from 'three';
import plan from './atlas/farm.json';
import type { TerrainSystem } from './terrain';
import type { BuildingCollider } from './collision';

export const classic =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('welt') === 'klassik';

// Raiffeisenstraße 47. Local u follows the ridge, +v points out into the yard.
// Use the LoD2 footprint of the old shed and Jonny's east lane at u = 6 m.
export const HALL_ID = 'lod2/DERPLP110000QOGj';
const X = -262.11,
  Z = 391.64,
  TURN = 0.3252;
const C = Math.cos(TURN),
  S = Math.sin(TURN);
type XZ = [number, number];
const world = (u: number, v: number): XZ => [X + C * u + S * v, Z - S * u + C * v];
const local = (x: number, z: number): XZ => [C * (x - X) - S * (z - Z), S * (x - X) + C * (z - Z)];
export const farmSpawn = [...world(6, 22), TURN + Math.PI] as const;
export const farmOutline = [
  world(-19, -18.5),
  world(54, -18.5),
  world(54, -7.4),
  world(28, -7.4),
  world(26, 18),
  world(22, 42),
  world(-30, 43),
  world(-30, 29),
  world(-19, 8),
];

export function inFarm(x: number, z: number): boolean {
  if (classic || Math.abs(x - X) > 62 || Math.abs(z - Z) > 54) return false;
  const [u, v] = local(x, z);
  return (
    (u > -20 && u < 26 && v > -18 && v < 42) ||
    (u >= -30 && u <= -16 && v > 28 && v < 43) ||
    (u >= -22 && u <= -18 && v > 16 && v < 32) ||
    (u >= 26 && u < 54 && v > -18 && v < -8)
  );
}

// Only collision and camera constraints live here. The hall, workshop, stonework,
// pavers and gates are the actual Stand 208 meshes from cells 2013/14 and 2077/78.
export function farmObstacles(map: TerrainSystem, collider: BuildingCollider) {
  const obstacle = (l: number, r: number, a: number, d: number, h: number) =>
    collider.addPolygon([world(l, a), world(r, a), world(r, d), world(l, d)], h);
  for (const sign of [-1, 1]) {
    const v = sign * 9.9,
      u = sign * 17.9;
    obstacle(-18, 3.8, v - 0.15, v + 0.15, 6);
    obstacle(8.2, 18, v - 0.15, v + 0.15, 6);
    obstacle(u - 0.16, u + 0.16, -10, 10, 7.6);
  }
  obstacle(-2.8, 1.4, 9, 10, 2.4);
  obstacle(40.31, 42.22, -10.01, -8.15, 0.88);
  for (const line of [plan.west, plan.hinten, plan.oben, plan.zaun, plan.park, plan.front]) {
    for (let n = 1; n < line.length; n++) {
      const [x, z] = line[n - 1],
        [r, w] = line[n],
        du = r - x,
        dv = w - z;
      const length = Math.hypot(du, dv);
      if (length < 0.01) continue;
      const pad = (line === plan.zaun ? 0.055 : 0.14) / length,
        a = -dv * pad,
        d = du * pad;
      collider.addPolygon([world(x + a, z + d), world(r + a, w + d), world(r - a, w - d), world(x - a, z - d)], 1.2);
    }
  }
  // An invisible ceiling for chase-camera ray casts only. Never submitted for rendering.
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(36, 1.2, 21));
  ceiling.position.set(X, map.getTerrainHeight(X, Z) + 5.62, Z);
  ceiling.rotation.y = TURN;
  return ceiling;
}
