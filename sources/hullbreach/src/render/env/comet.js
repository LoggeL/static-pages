import * as THREE from 'three';
import { bakeMilkyWay, createStars, createSun, skyMesh } from './sky.js';
import { AsteroidField, createRubble, createSmallRocks } from './rocks.js';
import { LAYOUT, TAIL, populate } from './placement.js';
import { bakeTail, createNucleus } from './nucleus.js';
import { createGale, createTails } from './gale.js';
import { createBanks } from './forces.js';
import { HAZARDS, inGust, inStreak } from './hazards.js';

/** Inside the tail of a giant comet, close to a blue-white star. Everything streams away from the light. */
export function comet(ctx) {
  const { baker, noise, quality, far, shared, group } = ctx, sunDir = TAIL.clone().negate(), sunColor = new THREE.Color(0.80, 0.90, 1), tint = [0.84, 0.92, 1.0], galaxy = [0.5, 0.6, -0.62];
  const at = new THREE.Vector3(0.40, 0.075, -0.90).normalize().multiplyScalar(4.0);
  const back = bakeMilkyWay(baker, noise, 256, { pole: galaxy, centre: [-0.8, 0.3, -0.4], gain: 0.22 }), sky = bakeTail({ baker, noise, back: back.texture, quality, at, sun: sunDir, tint }); back.dispose();
  // the flow is baked, a scrolling pattern along the same lines makes it move
  const mesh = skyMesh(sky.texture, noise, { grain: 0.10, uniforms: { uS: { value: sunDir }, uT: { value: 0 } }, extra: `
  float c = dot(d,uS); vec3 pr = d-uS*c; float sn = max(length(pr),0.02), z = clamp(c/sn,-7.0,7.0); vec3 q = pr/sn*0.85+uS*(z*0.11-uT*0.0075); float n = textureLod(uNoise,q,0.0).r+0.55*textureLod(uNoise,q*vec3(2.7)+0.3,0.0).g; col *= 1.0+0.85*n*smoothstep(7.0,2.5,abs(z));` });
  mesh.material.fragmentShader = mesh.material.fragmentShader.replace('uniform samplerCube uSky;', 'uniform samplerCube uSky; uniform vec3 uS; uniform float uT;');
  const turn = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.25, 0.55, -0.42)));
  const core = createNucleus({ baker, noise, rock: ctx.rock, quality, at, sun: sunDir, turn, tint });
  far.add(mesh, createStars({ count: [1200, 2600, 4200][quality], seed: 52, pole: galaxy, gain: 0.7 }), createSun({ dir: sunDir, color: sunColor, noise, radius: 0.0066, gain: 130, halo: 2.2 }), core.mesh);

  const field = populate('comet', new AsteroidField({ shared, quality, ...LAYOUT.comet.rocks })), k = [0.22, 0.6, 1][quality], drift = (v) => TAIL.clone().multiplyScalar(v).toArray();
  const small = [
    createSmallRocks({ shared, kind: 'frost', count: 1900 * k, box: [2400, 1500, 2400], sizes: [0.6, 11], seed: 35, detail: [6, 3], power: 1.7, flow: drift(26) }),
    createSmallRocks({ shared, kind: 'frost', count: 900 * k, box: [7600, 3600, 7600], sizes: [5, 34], seed: 36, detail: [7, 3], power: 2.0, flow: drift(12) }),
  ];
  for (const s of small) group.add(s.group);
  const rubble = createRubble({ shared, kind: 'frost', seed: 12 }), gale = createGale({ shared, quality, flow: TAIL, color: tint, gain: 0.5 }), tails = createTails({ shared, flow: TAIL, speed: 60, color: tint, max: [24, 48, 72][quality] });
  const h = HAZARDS.comet[0], streaks = createBanks({ shared, h, quality, color: [0.72, 0.84, 1], fixed: h.streaks, gain: 0.8 }), gust = createBanks({ shared, h, quality, color: [0.92, 0.97, 1], gain: 1.15, seed: 15 }), way = new THREE.Vector3(); let start = 1e9, n = 0, blow = 0;
  group.add(rubble.mesh, gale.group, tails.mesh, streaks.mesh, gust.mesh);
  return {
    sunDir, sunColor, sunIntensity: 4.6, exposure: 1, envIntensity: 0.8, field, rubble, floor: [0.010, 0.016, 0.022],
    dust: { gain: 0.8, density: 0.6, color: tint },
    update(time, dt) {
      mesh.material.uniforms.uT.value = time; core.update(time); const age = time - start; gust.at(age);
      // inside a gust or a dense streak the grains fly faster and thicker
      const e = shared.uEye.value, g = age > 0 && age < h.lasts ? inGust(h, n, age, e) : 0; blow += (Math.max(g, inStreak(h, e) * 0.35) - blow) * Math.min(1, dt * 2.5);
      gale.drive(dt, way.copy(TAIL).lerp(h.lanes[n % h.lanes.length].dir, g).normalize(), 85 + 420 * blow, 0.5 + 0.9 * blow);
    },
    react(name, x) { if (name !== 'hazard' || x.type !== 'jets' || x.phase === 'off') return; n = x.n || 0; gust.on(n); start = shared.uTime.value + (x.phase === 'warn' ? h.warn : 0); },
    sync() { tails.sync(field.list); },
    dispose() { sky.dispose(); core.dispose(); gale.dispose(); tails.dispose(); streaks.dispose(); gust.dispose(); for (const s of small) s.dispose(); },
  };
}
