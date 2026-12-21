import * as THREE from 'three';
import { bakeMilkyWay, createStars, createSun, skyMesh } from './sky.js';
import { createShattered } from './shattered.js';
import { AsteroidField, createRubble, createSmallRocks } from './rocks.js';
import { createHulks, createScrap } from './scrap.js';
import { scatter } from './placement.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

export function graveyard(ctx) {
  const { baker, noise, quality, far, shared, group } = ctx;
  const sunDir = V(-0.90, 0.34, 0.02), sunColor = new THREE.Color(1, 0.60, 0.36), galaxy = [0.25, 0.9, -0.35];
  const sky = bakeMilkyWay(baker, noise, [512, 768, 1024][quality], { pole: galaxy, centre: [-0.75, 0.0, 0.66], gain: 0.7, cool: [0.50, 0.68, 1] });
  far.add(skyMesh(sky.texture, noise), createStars({ count: [2500, 6000, 9000][quality], seed: 41, pole: galaxy, gain: 1.0 }));
  far.add(createSun({ dir: sunDir, color: new THREE.Color(1, 0.40, 0.13), noise, radius: 0.034, gain: 4.6, granules: 1, halo: 1.5 }));
  const centre = V(0.42, 0.03, -0.90).multiplyScalar(470), world = createShattered({ baker, noise, rock: ctx.rock, quality, centre, radius: 100, burst: V(-0.66, 0.62, 0.36), sunDir, sunColor, gain: 1.7 });
  far.add(...world.objects);

  const field = new AsteroidField({ shared, quality, kinds: ['crust'], seed: 55, glow: true });
  scatter(field, { count: 62, seed: 23, sizes: [13, 210, 1.2], spawn: ctx.spawn, kind: 'crust', speed: 3, heat: (r) => (r() < 0.3 ? r.range(0.35, 1) : 0), place: (r, p) => {
    const a = r.range(0, 6.2832), d = Math.sqrt(r.range(0.01, 1)) * 6200; p.set(Math.cos(a) * d, r.range(-1, 1) * 900 * r(), Math.sin(a) * d); } });
  const k = [0.25, 0.6, 1][quality];
  const parts = [
    createScrap({ shared, count: 4200 * k, box: [1700, 950, 1700], sizes: [1.1, 13], seed: 71, power: 1.15 }),
    createScrap({ shared, count: 900 * k, box: [420, 300, 420], sizes: [0.12, 0.9], seed: 72, power: 1.6 }),
    createSmallRocks({ shared, kind: 'crust', count: 900 * k, box: [3600, 1700, 3600], sizes: [0.7, 13], seed: 73, detail: [7, 4], power: 1.6, glow: 0.12 }),
  ];
  for (const p of parts) group.add(p.group);
  const hulks = createHulks(shared, { count: [6, 11, 15][quality], seed: 400 }); group.add(hulks.mesh);
  const rubble = createRubble({ shared, kind: 'crust', seed: 6 }); group.add(rubble.mesh);
  const wreck = (classId, x, y, z, ex, ey, ez, seed) => ({ classId, pos: new THREE.Vector3(x, y, z), quat: new THREE.Quaternion().setFromEuler(new THREE.Euler(ex, ey, ez)), seed });
  const wrecks = [wreck('cruiser', -760, 90, -120, 0.35, 1.05, 0.7, 501), wreck('destroyer', 640, -190, 420, -0.5, 2.3, 1.9, 502), wreck('carrier', 1150, 260, -900, 0.25, -0.6, -0.45, 503), wreck('corvette', -260, -240, 640, 1.2, 0.3, 2.4, 504)];
  for (const w of wrecks) for (const a of field.list) if (a.pos.distanceTo(w.pos) < a.r + 330) a.pos.sub(w.pos).setLength(a.r + 340).add(w.pos);
  return {
    sunDir, sunColor, sunIntensity: 5.2, exposure: 1.3, envIntensity: 1.5, field, rubble, wrecks,
    dust: { gain: 1.0, density: 1.6, color: [1, 0.86, 0.72], ember: 0.012 },
    update(time) { world.update(time); },
    dispose() { sky.dispose(); world.dispose(); hulks.dispose(); for (const p of parts) p.dispose(); },
  };
}
