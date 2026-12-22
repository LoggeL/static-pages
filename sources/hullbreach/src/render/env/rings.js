import * as THREE from 'three';
import { bakeMilkyWay, createStars, createSun, skyMesh } from './sky.js';
import { createGasGiant } from './gasgiant.js';
import { createMoon } from './moon.js';
import { AsteroidField, createConvoy, createRubble, createSmallRocks } from './rocks.js';
import { createHaze, createWake } from './forces.js';
import { HAZARDS } from './hazards.js';
import { LAYOUT, populate } from './placement.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

export function rings(ctx) {
  const { baker, noise, quality, far, shared, group } = ctx;
  const pole = V(0.10, 1, 0.035), sunDir = V(0.88, 0.27, -0.38), sunColor = new THREE.Color(1, 0.955, 0.88), galaxy = [-0.55, 0.62, 0.55];
  const sky = bakeMilkyWay(baker, noise, [512, 768, 1024][quality], { pole: galaxy, centre: [0.4, 0.5, 0.75], gain: 0.9 });
  far.add(skyMesh(sky.texture, noise, { grain: quality ? 0.25 : 0 }), createStars({ count: [2500, 6000, 9000][quality], seed: 8, pole: galaxy, gain: 1.2 }), createSun({ dir: sunDir, color: sunColor, noise, radius: 0.0026, gain: 110 }));
  // the planet sits 1.75 radii away, its centre lies in the ring plane, which passes a little below the battle
  const out = new THREE.Vector3(-0.44, 0, -0.90); out.addScaledVector(pole, -out.dot(pole)).normalize();
  const centre = out.multiplyScalar(1.78).addScaledVector(pole, -0.05);
  const giant = createGasGiant({ baker, noise, quality, centre, pole, sunDir, sunColor, gain: 1.15 });
  far.add(giant.mesh, createMoon({ noise, rock: ctx.rock, dir: V(0.62, 0.20, -0.72), radius: 0.017, sunDir, sunColor, gain: 1.5, albedo: [0.52, 0.52, 0.50], seed: 1.7 }), createMoon({ noise, rock: ctx.rock, dir: V(-0.95, 0.33, 0.25), radius: 0.009, sunDir, sunColor, gain: 1.3, albedo: [0.46, 0.38, 0.30], seed: 2.9 }));

  const field = populate('rings', new AsteroidField({ shared, quality, ...LAYOUT.rings.rocks }));
  const k = [0.22, 0.6, 1][quality];
  const small = [
    createSmallRocks({ shared, kind: 'ice', count: 2600 * k, box: [3400, 900, 3400], sizes: [0.7, 13], seed: 5, detail: [8, 4], power: 1.7 }),
    createSmallRocks({ shared, kind: 'rock', count: 1300 * k, box: [3100, 860, 3100], sizes: [0.6, 11], seed: 6, detail: [8, 4], power: 1.7 }),
    createSmallRocks({ shared, kind: 'ice', count: 3400 * k, box: [15000, 1, 15000], level: [420, -760], sizes: [7, 46], seed: 9, detail: [7, 3], power: 2.2 }),
  ];
  for (const s of small) group.add(s.group);
  const rubble = createRubble({ shared, kind: 'ice', seed: 3 }); group.add(rubble.mesh);
  // the dust of the ring plane as a layer with a visible top, and the boulder stream
  const h = HAZARDS.rings[0], L = h.layer, haze = createHaze({ shared, up: { x: 0, y: 1, z: 0 }, levels: quality ? [L.y - L.half, L.y, L.y + L.half] : [L.y + L.half], color: [0.95, 0.98, 1.0], thick: 0.055, reach: 9000, size: 3000, streak: 2.2 });
  const convoy = createConvoy({ shared, h, kind: 'ice', quality }), wake = createWake({ shared, h, uniforms: convoy.uniforms, color: [0.85, 0.92, 1] }); group.add(haze.mesh, convoy.group, wake.mesh); const hit = { pos: null, r: 0, vel: new THREE.Vector3() }; let start = 1e9; wake.mesh.visible = false;
  return {
    sunDir, sunColor, sunIntensity: 4.0, exposure: 1, envIntensity: 0.5, planet: { centre, radius: 1.003 }, field, rubble,
    dust: { gain: 0.9, density: 1.5, color: [0.95, 0.98, 1] },
    update(time) { giant.update(time); convoy.at(time - start); wake.mesh.visible = convoy.group.visible; },
    react(name, e) {
      if (name === 'boulder') { convoy.kill(e.i); hit.pos = e.pos; hit.r = e.r; hit.vel.copy(convoy.uniforms.uDir.value).multiplyScalar(h.speed * 0.4); rubble.burst(hit, shared.uTime.value); }
      else if (name === 'hazard' && e.type === 'stream' && e.phase !== 'off') { if (e.phase === 'warn' || Math.abs(shared.uTime.value - start) > 2) convoy.on(e.n || 0); start = shared.uTime.value + (e.phase === 'warn' ? h.warn : 0); }
    },
    dispose() { sky.dispose(); giant.dispose(); haze.dispose(); convoy.dispose(); wake.dispose(); for (const s of small) s.dispose(); },
  };
}
