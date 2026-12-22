import * as THREE from 'three';
import { bakeMilkyWay, createStars, createSun, skyMesh } from './sky.js';
import { createShattered } from './shattered.js';
import { AsteroidField, createRubble, createSmallRocks } from './rocks.js';
import { createHulks, createScrap } from './scrap.js';
import { LAYOUT, populate } from './placement.js';
import { createLavaWorks } from './forces.js';
import { HAZARDS } from './hazards.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

export function graveyard(ctx) {
  const { baker, noise, quality, far, shared, group } = ctx;
  const sunDir = V(-0.90, 0.34, 0.02), sunColor = new THREE.Color(1, 0.60, 0.36), galaxy = [0.25, 0.9, -0.35];
  const sky = bakeMilkyWay(baker, noise, [512, 768, 1024][quality], { pole: galaxy, centre: [-0.75, 0.0, 0.66], gain: 0.7, cool: [0.50, 0.68, 1] });
  far.add(skyMesh(sky.texture, noise, { grain: quality ? 0.25 : 0 }), createStars({ count: [2500, 6000, 9000][quality], seed: 41, pole: galaxy, gain: 1.0 }));
  far.add(createSun({ dir: sunDir, color: new THREE.Color(1, 0.40, 0.13), noise, radius: 0.034, gain: 4.6, granules: 1, halo: 1.5 }));
  const centre = V(0.42, 0.03, -0.90).multiplyScalar(470), world = createShattered({ baker, noise, rock: ctx.rock, quality, centre, radius: 100, burst: V(-0.66, 0.62, 0.36), sunDir, sunColor, gain: 1.7 });
  far.add(...world.objects);

  const field = populate('graveyard', new AsteroidField({ shared, quality, ...LAYOUT.graveyard.rocks }));
  const k = [0.25, 0.6, 1][quality];
  const parts = [
    createScrap({ shared, count: 4200 * k, box: [1700, 950, 1700], sizes: [1.1, 13], seed: 71, power: 1.15 }),
    createScrap({ shared, count: 900 * k, box: [420, 300, 420], sizes: [0.12, 0.9], seed: 72, power: 1.6 }),
    createSmallRocks({ shared, kind: 'crust', count: 900 * k, box: [3600, 1700, 3600], sizes: [0.7, 13], seed: 73, detail: [7, 4], power: 1.6, glow: 0.12 }),
  ];
  for (const p of parts) group.add(p.group);
  const hulks = createHulks(shared, { count: [6, 11, 15][quality], seed: 400 }); group.add(hulks.mesh);
  const rubble = createRubble({ shared, kind: 'crust', seed: 6 }); group.add(rubble.mesh);
  const h = HAZARDS.graveyard.find((x) => x.type === 'lava'), lava = createLavaWorks({ shared, h, quality, hot: h.hot }); group.add(...lava.meshes);
  return {
    sunDir, sunColor, sunIntensity: 5.2, exposure: 1.3, envIntensity: 1.5, field, rubble,
    dust: { gain: 1.0, density: 1.6, color: [1, 0.86, 0.72], ember: 0.012 },
    update(time) { world.update(time); }, sync() { lava.sync(field.list); },
    react(name, e) { if (name !== 'hazard' || e.type !== 'lava' || !field.list[e.rock]) return; if (e.phase === 'warn') lava.warn(field.list[e.rock]); else if (e.phase === 'on') lava.erupt(field.list[e.rock]); },
    dispose() { lava.dispose(); sky.dispose(); world.dispose(); hulks.dispose(); for (const p of parts) p.dispose(); },
  };
}
