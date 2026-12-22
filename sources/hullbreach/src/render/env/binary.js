import * as THREE from 'three';
import { bakeMilkyWay, createStars, createSun, skyMesh } from './sky.js';
import { AsteroidField, createRubble, createSmallRocks } from './rocks.js';
import { LAYOUT, populate } from './placement.js';
import { createFront } from './forces.js';
import { HAZARDS } from './hazards.js';
import { bakeShroud, createBridge, createCapture, createGiant, createLava } from './twins.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();

/**
 * Low above a lava world that circles two stars. The hot one on the right is the directional light, blue-white and hard; the red giant on the left and the
 * glowing ground light the ships through the reflection map, which is taken with both turned up to their true power.
 */
export function binary(ctx) {
  const { baker, noise, quality, far, shared, group } = ctx, h = HAZARDS.binary[0], white = new THREE.Vector3().copy(h.from[1].dir), red = new THREE.Vector3().copy(h.from[0].dir), whiteCol = new THREE.Color(0.76, 0.87, 1);
  const pole = new THREE.Vector3().crossVectors(white, red).normalize(), galaxy = [0.2, 0.75, 0.6];
  const back = bakeMilkyWay(baker, noise, 256, { pole: galaxy, centre: [0.7, -0.2, 0.7], gain: 0.95 }), sky = bakeShroud({ baker, noise, back: back.texture, quality, pole, hot: red, cold: white }); back.dispose();
  const giant = createGiant({ noise, dir: red, to: white, radius: 0.245 }), disc = createCapture({ noise, dir: white, to: red, radius: 0.105 });
  const A = red.clone().multiplyScalar(10), B = white.clone().multiplyScalar(8.4), out = B.clone().sub(A), lift = pole.clone();
  const curve = new THREE.CubicBezierCurve3(A.clone().addScaledVector(out, 0.262).addScaledVector(lift, -0.03), A.clone().addScaledVector(out, 0.46).addScaledVector(lift, 0.22), A.clone().addScaledVector(out, 0.74).addScaledVector(lift, 0.80), B.clone().addScaledVector(out, -0.055).addScaledVector(lift, 0.12));
  const bridge = createBridge({ noise, curve, width: (t) => THREE.MathUtils.lerp(1.25, 0.26, t ** 0.6) });
  const lava = createLava({ baker, noise, rock: ctx.rock, quality, centre: V(0.06, -0.675, -0.735).multiplyScalar(1.62), white, whiteCol: whiteCol.toArray(), red, redCol: [1, 0.25, 0.06] });
  far.add(skyMesh(sky.texture, noise, { grain: quality ? 0.18 : 0 }), createStars({ count: [2000, 4500, 7000][quality], seed: 73, pole: galaxy, gain: 1.0 }), giant.mesh, disc.mesh, bridge.mesh, createSun({ dir: white, color: whiteCol, noise, radius: 0.0062, gain: 130, halo: 1.8, order: 5 }), lava.mesh);

  const field = populate('binary', new AsteroidField({ shared, quality, ...LAYOUT.binary.rocks })), k = [0.25, 0.6, 1][quality];
  const small = [createSmallRocks({ shared, kind: 'slag', count: 1300 * k, box: [3800, 2000, 3800], sizes: [0.7, 15], seed: 63, detail: [7, 4], power: 1.6, glow: 0.45 })];
  for (const s of small) group.add(s.group);
  const rubble = createRubble({ shared, kind: 'slag', seed: 17 }); group.add(rubble.mesh);
  const front = createFront({ shared, h }); group.add(...front.meshes); let start = 1e9, n = 0;
  return {
    sunDir: white, sunColor: whiteCol, sunIntensity: 4.3, exposure: 1, envIntensity: 1, field, rubble, floor: [0.016, 0.010, 0.010],
    dust: { gain: 0.9, density: 1.6, color: [1, 0.90, 0.86], ember: 0.10 },
    reflect(on) { giant.U.uGain.value = on ? 4.2 : 1; lava.U.uGain.value = on ? 1.8 : 1; },
    update(time) { giant.U.uTime.value = disc.U.uTime.value = bridge.U.uTime.value = lava.U.uTime.value = time;
      // the star swells up while the warning runs, throws the front off and calms down again
      const age = time - start, k = age < 0 ? Math.max(0, 1 + age / h.warn) ** 2 : Math.exp(-age * 0.22); giant.U.uFlare.value = n % 2 ? 0 : k; disc.U.uFlare.value = n % 2 ? k : 0; front.at(age, field.list);
    },
    react(name, e) { if (name !== 'hazard' || e.type !== 'flare' || e.phase === 'off') return; n = e.n || 0; front.on(n); start = shared.uTime.value + (e.phase === 'warn' ? h.warn : 0); },
    dispose() { sky.dispose(); lava.dispose(); front.dispose(); for (const s of small) s.dispose(); },
  };
}
