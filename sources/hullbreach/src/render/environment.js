import * as THREE from 'three';
import { Baker, bakeNoise, bakeRock, fullscreen } from './env/bake.js';
import { FULL_VERT } from './env/glsl.js';
import { AVOID } from './env/rocks.js';
import { LAYOUT, SPAWN, makeRoom } from './env/placement.js';
import { HAZARDS } from './env/hazards.js';
import { createDust } from './env/dust.js';
import { orbit } from './env/orbit.js';
import { rings } from './env/rings.js';
import { nebula } from './env/nebula.js';
import { graveyard } from './env/graveyard.js';
import { blackhole } from './env/blackhole.js';
import { comet } from './env/comet.js';
import { binary } from './env/binary.js';

const BUILD = { orbit, rings, nebula, graveyard, blackhole, comet, binary };
const copy = (x) => ({ ...x, pos: x.pos.clone(), quat: x.quat.clone() });

/**
 * Sky, planets, asteroids and dust of one map. See "Environment" in docs/ARCHITECTURE.md for the contract.
 * Extras beyond it: avoid(list) keeps small rocks and dust out of ships, and `dust.visible` can be switched off.
 */
export function createEnvironment(renderer, mapId, { quality = 2 } = {}) {
  const baker = new Baker(renderer), noiseRT = bakeNoise(baker), rockRT = bakeRock(baker);
  const far = new THREE.Scene(), group = new THREE.Group(), farCamera = new THREE.PerspectiveCamera(55, 16 / 9, 1, 2e5);
  far.camera = farCamera; group.matrixAutoUpdate = false;
  const eye = new THREE.Vector3(), last = new THREE.Vector3(), motion = new THREE.Vector3(), sunE = new THREE.Vector3(), size = new THREE.Vector2();
  const vec4s = () => Array.from({ length: AVOID }, () => new THREE.Vector4());
  const shared = {
    uNoise: { value: noiseRT.texture }, uRock: { value: rockRT.texture }, uTime: { value: 0 }, uEye: { value: eye }, uMotion: { value: motion }, uPixel: { value: 0.001 },
    uSunW: { value: new THREE.Vector3() }, uSunE: { value: sunE }, uAvoidA: { value: vec4s() }, uAvoidB: { value: vec4s() }, uAvoidN: { value: 0 },
  };
  const trash = [baker, noiseRT, rockRT], ctx = { renderer, baker, noise: noiseRT.texture, rock: rockRT.texture, quality, far, group, shared, trash };
  const map = BUILD[mapId](ctx), field = map.field || null;
  shared.uSunW.value.copy(map.sunDir); sunE.set(map.sunColor.r, map.sunColor.g, map.sunColor.b).multiplyScalar(map.sunIntensity / 4);
  const dust = createDust({ shared, quality, ...map.dust }); group.add(dust.group);

  // Reflections: everything in the far scene except the sun disc, which the directional light already covers.
  map.update?.(0, 0); map.reflect?.(true);
  const hidden = far.children.filter((o) => o.isPoints || o.userData.noReflection); for (const o of hidden) o.visible = false;
  // A faint floor stands in for light bounced between ships, so shaded hull keeps a trace of form.
  const floor = fullscreen(new THREE.ShaderMaterial({ vertexShader: FULL_VERT, fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }', uniforms: { c: { value: new THREE.Vector3(...(map.floor || [0.014, 0.016, 0.020])) } }, transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }), 50);
  far.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(far, 0.02, 1, 2e5); pmrem.dispose();
  for (const o of hidden) o.visible = true; map.reflect?.(false);
  far.remove(floor); floor.geometry.dispose(); floor.material.dispose();
  const pointMats = far.children.filter((o) => o.isPoints).map((o) => o.material.uniforms.uPx);
  let started = false;
  if (field) { group.add(field.group); field.sync(); map.sync?.(); }

  // What waits for an event is drawn during the first two frames, or its shader would be built in the middle of a battle.
  const asleep = []; let warm = 3; group.traverse((o) => { if (!o.visible || o.geometry?.instanceCount === 0) asleep.push(o); });
  const wake = (on) => { for (const o of asleep) { o.visible = on; const g = o.geometry; if (g?.isInstancedBufferGeometry && (on ? !g.instanceCount : g.instanceCount === 1)) g.instanceCount = on ? 1 : 0; } };

  const centre = map.planet ? map.planet.centre : null, toC = new THREE.Vector3();
  return {
    farScene: far, farCamera, group, sunDir: map.sunDir, sunColor: map.sunColor, sunIntensity: map.sunIntensity, envMap: env.texture, envIntensity: map.envIntensity, exposure: map.exposure,
    asteroids: field ? field.list : [], spawn: map.spawn || { friend: { pos: new THREE.Vector3(0, 0, SPAWN), dir: new THREE.Vector3(0, 0, -1) }, foe: { pos: new THREE.Vector3(0, 0, -SPAWN), dir: new THREE.Vector3(0, 0, 1) } },
    wrecks: (LAYOUT[mapId].wrecks || []).slice(0, [2, 3, 4][quality]).map(copy), dust: dust.group, sites: LAYOUT[mapId].sites.map(copy), hazards: HAZARDS[mapId],

    sunOcclusion(p) {
      if (!centre) return 1;
      toC.copy(p).multiplyScalar(map.farScale || 0).sub(centre).negate();
      const along = toC.dot(map.sunDir); if (along < 0) return 1;
      const miss = Math.sqrt(Math.max(0, toC.lengthSq() - along * along)), soft = along * 0.009;
      return Math.min(1, Math.max(0, (miss - map.planet.radius) / soft + 0.5));
    },

    syncAsteroids() { field?.sync(); map.sync?.(); },
    breakAsteroid(i) { if (!field) return []; const a = field.list[i]; if (!a?.alive) return []; map.rubble?.burst(a, shared.uTime.value); return field.break(i); },

    /** Moves p away from rocks until a ship or station of radius r fits there, for example for arrivals in the middle of a battle. */
    makeRoom(p, r) { return makeRoom(field ? field.list : [], p, r); },

    /** What the forces of nature do, by event name: 'hazard' { type, phase, n, rock }, 'lightning' { from, to }, 'boulder' { i, pos, r }. See env/hazards.js. */
    react(name, data) { map.react?.(name, data); },

    /** Optional: [{ pos: Vector3, axis: unit Vector3, half: half length, r }]; at most 8 ships keep rocks and dust outside their hull. */
    avoid(list) {
      const n = Math.min(AVOID, list.length); shared.uAvoidN.value = n;
      for (let i = 0; i < n; i++) { const s = list[i]; shared.uAvoidA.value[i].set(s.pos.x, s.pos.y, s.pos.z, s.r); shared.uAvoidB.value[i].set(s.axis.x * s.half, s.axis.y * s.half, s.axis.z * s.half, 0); }
      map.avoid?.(list);
    },

    update(time, dt, camera, high = 0) {   // high: height of the picture really drawn, smaller than the window at reduced resolution
      camera.updateMatrixWorld(); eye.setFromMatrixPosition(camera.matrixWorld);
      if (started && dt > 0) { motion.subVectors(eye, last); if (motion.length() > 60) motion.set(0, 0, 0); motion.multiplyScalar(Math.min(1, 0.016 / dt)); } else motion.set(0, 0, 0);
      last.copy(eye); started = true; shared.uTime.value = time; if (field) field.eye.copy(eye);
      camera.matrixWorld.decompose(farCamera.position, farCamera.quaternion, farCamera.scale); farCamera.scale.set(1, 1, 1);
      farCamera.position.copy(eye).multiplyScalar(map.farScale || 0);
      if (farCamera.fov !== camera.fov || farCamera.aspect !== camera.aspect) { farCamera.fov = camera.fov; farCamera.aspect = camera.aspect; farCamera.updateProjectionMatrix(); }
      farCamera.updateMatrixWorld(); if (high) size.y = high; else renderer.getDrawingBufferSize(size);
      const px = Math.max(1, size.y / 1000); for (const u of pointMats) u.value = px;
      shared.uPixel.value = 2 * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, size.y);
      map.update?.(time, dt);
      if (warm) { warm--; wake(warm > 0); if (!warm) map.sync?.(); }
    },

    dispose() {
      map.dispose?.(); dust.dispose(); field?.dispose(); map.rubble?.dispose(); env.dispose(); for (const t of trash) t.dispose();
      far.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.(); }); group.clear(); far.clear();
    },
  };
}
