import * as THREE from 'three';
import { blackbody } from './glsl.js';
import { bakeMilkyWay, createStars, createSun, skyMesh } from './sky.js';
import { createOcean, R } from './ocean.js';
import { createMoon } from './moon.js';
import { createStation } from './station.js';
import { createScrap } from './scrap.js';
import { createHaze, createSheath } from './forces.js';
import { HAZARDS } from './hazards.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

export function orbit(ctx) {
  const { baker, noise, quality, far } = ctx;
  const h = HAZARDS.orbit[0], up = new THREE.Vector3().copy(h.up), sunDir = V(0.79, 0.26, -0.47), sunColor = new THREE.Color(1, 0.965, 0.91), galaxy = [0.55, 0.25, 0.8];
  const sky = bakeMilkyWay(baker, noise, [512, 768, 1024][quality], { pole: galaxy, centre: [-0.6, 0.7, -0.2], gain: 0.55 });
  far.add(skyMesh(sky.texture, noise, { grain: quality ? 0.25 : 0 }));
  const stars = createStars({ count: [2500, 6000, 9000][quality], seed: 3, pole: galaxy, gain: 1.3 }); far.add(stars);
  const sun = createSun({ dir: sunDir, color: sunColor, noise }); far.add(sun);
  // the planet's pole leans so that the fleet passes over 20 degrees of latitude; lon picks the coastline in view
  const pole = V(-0.75, 0.42, 0.5);
  const base = new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 3.9).multiply(new THREE.Quaternion().setFromUnitVectors(pole, V(0, 1, 0)));
  const ocean = createOcean({ baker, noise, quality, up, sunDir, sunColor, sunGain: 2.3, altitude: 900,
    spin: { axis: V(-0.8, 0.45, 0.2), rate: 0.0011, base } });
  far.add(ocean.mesh, createMoon({ noise, rock: ctx.rock, dir: V(0.24, 0.31, -0.92), radius: 0.026, sunDir, sunColor, gain: 1.6, seed: 0.3 }));
  const station = createStation(ctx.renderer, ctx.shared, { position: new THREE.Vector3(-3300, 620, -3500), quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, -0.75, 0.10)), sunDir });
  // a thin litter of old plating and yard waste shares the orbit
  const k = [0.25, 0.6, 1][quality], litter = createScrap({ shared: ctx.shared, count: 620 * k, box: [2600, 1300, 2600], sizes: [0.5, 5], seed: 19, power: 1.9 });
  // the top of the atmosphere, close below the battle
  const haze = createHaze({ shared: ctx.shared, up: h.up, levels: quality ? [h.top - 900, h.top - 380, h.top] : [h.top - 200], color: [0.34, 0.80, 0.86], thick: 0.10, reach: 6800, size: 2400, streak: 2.6, back: 0.5 }), sheath = createSheath({ shared: ctx.shared, h });
  ctx.group.add(station.group, litter.group, haze.mesh, sheath.mesh);
  return {
    sunDir, sunColor, sunIntensity: 4.1, exposure: 1, envIntensity: 1, farScale: 0.001,
    planet: { centre: ocean.centre, radius: R + 6 },
    dust: { gain: 0.5, density: 0.8 },
    update(time) { ocean.update(time, far.camera.position); },
    avoid(list) { sheath.track(list); },
    dispose() { sky.dispose(); ocean.dispose(); haze.dispose(); sheath.dispose(); station.dispose(); litter.dispose(); },
  };
}
