import * as THREE from 'three';
import { bakeMilkyWay, createStars, createSun, skyMesh } from './sky.js';
import { createGasGiant } from './gasgiant.js';
import { createMoon } from './moon.js';
import { AsteroidField, createRubble, createSmallRocks } from './rocks.js';
import { scatter } from './placement.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

export function rings(ctx) {
  const { baker, noise, quality, far, shared, group } = ctx;
  const pole = V(0.10, 1, 0.035), sunDir = V(0.88, 0.27, -0.38), sunColor = new THREE.Color(1, 0.955, 0.88), galaxy = [-0.55, 0.62, 0.55];
  const sky = bakeMilkyWay(baker, noise, [512, 768, 1024][quality], { pole: galaxy, centre: [0.4, 0.5, 0.75], gain: 0.9 });
  far.add(skyMesh(sky.texture, noise), createStars({ count: [2500, 6000, 9000][quality], seed: 8, pole: galaxy, gain: 1.2 }), createSun({ dir: sunDir, color: sunColor, noise, radius: 0.0026, gain: 110 }));
  // the planet sits 1.75 radii away, its centre lies in the ring plane, which passes a little below the battle
  const out = new THREE.Vector3(-0.44, 0, -0.90); out.addScaledVector(pole, -out.dot(pole)).normalize();
  const centre = out.multiplyScalar(1.78).addScaledVector(pole, -0.05);
  const giant = createGasGiant({ baker, noise, quality, centre, pole, sunDir, sunColor, gain: 1.15 });
  far.add(giant.mesh, createMoon({ noise, rock: ctx.rock, dir: V(0.62, 0.20, -0.72), radius: 0.017, sunDir, sunColor, gain: 1.5, albedo: [0.52, 0.52, 0.50], seed: 1.7 }), createMoon({ noise, rock: ctx.rock, dir: V(-0.95, 0.33, 0.25), radius: 0.009, sunDir, sunColor, gain: 1.3, albedo: [0.46, 0.38, 0.30], seed: 2.9 }));

  const field = new AsteroidField({ shared, quality, kinds: ['ice', 'rock'], seed: 21 });
  // a slab along the ring plane, thicker towards its core below the fleets
  scatter(field, { count: 165, seed: 77, sizes: [14, 240, 1.25], spawn: ctx.spawn, kind: (r) => (r() < 0.6 ? 'ice' : 'rock'), speed: 1.6, place: (r, p, size) => {
    const a = r.range(0, 6.2832), d = Math.sqrt(r.range(0.002, 1)) * 7200, y = -(r() ** 1.4) * 900 + r.range(-1, 1) * 330; p.set(Math.cos(a) * d, y - (size > 110 ? 260 : 0), Math.sin(a) * d); } });
  const k = [0.22, 0.6, 1][quality];
  const small = [
    createSmallRocks({ shared, kind: 'ice', count: 2600 * k, box: [3400, 900, 3400], sizes: [0.7, 13], seed: 5, detail: [8, 4], power: 1.7 }),
    createSmallRocks({ shared, kind: 'rock', count: 1300 * k, box: [3100, 860, 3100], sizes: [0.6, 11], seed: 6, detail: [8, 4], power: 1.7 }),
    createSmallRocks({ shared, kind: 'ice', count: 3400 * k, box: [15000, 1, 15000], level: [420, -760], sizes: [7, 46], seed: 9, detail: [7, 3], power: 2.2 }),
  ];
  for (const s of small) group.add(s.group);
  const rubble = createRubble({ shared, kind: 'ice', seed: 3 }); group.add(rubble.mesh);
  return {
    sunDir, sunColor, sunIntensity: 4.0, exposure: 1, envIntensity: 0.5, planet: { centre, radius: 1.003 }, field, rubble,
    dust: { gain: 0.9, density: 1.5, color: [0.95, 0.98, 1] },
    update(time) { giant.update(time); },
    dispose() { sky.dispose(); giant.dispose(); for (const s of small) s.dispose(); },
  };
}
