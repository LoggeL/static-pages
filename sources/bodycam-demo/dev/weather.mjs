import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import * as THREE from "three";
import { Weather } from "../src/fx/weather.js";
const level = JSON.parse(readFileSync(new URL("../../../public/bodycam-demo/assets/level/level.json", import.meta.url)));
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(82, 16 / 9, 0.05, 200);
const weather = new Weather(scene, { level }, "day");
const night = new Weather(scene, { level }, "night");
const dev = new Weather(scene, { level: { rooms: [{ name: "testroom", indoor: true }] } }, "night");
const metrics = [];
for (const w of [weather, night, dev]) {
  w.reset(42);
  const old = w.mesh.geometry.attributes.aDrop.array.slice(),
    rank = w.mesh.geometry.attributes.aRank.array;
  for (const n of old) assert.ok(n >= 0 && n <= 1);
  assert.ok(w.mesh.material.depthTest && !w.mesh.material.depthWrite);
  assert.ok(w.mesh.material.transparent && w.mesh.material.forceSinglePass && w.mesh.renderOrder < 3);
  assert.ok(!w.mesh.castShadow && !w.mesh.receiveShadow);
  const log = [];
  let min = 1,
    max = 0;
  for (let i = 0; i < 60 * 90; i++) {
    const before = w.intensity;
    const t = w.update(1 / 60, camera);
    assert.ok(t >= 0 && t <= 1 && t === w.intensity);
    if (w === dev) {
      assert.equal(w.mesh.visible, false);
      assert.equal(t, 0);
      continue;
    }
    assert.ok(w.mesh.geometry.instanceCount <= rank.length);
    assert.ok(Math.abs(t - before) < 0.005);
    min = Math.min(t, min);
    max = Math.max(t, max);
    if (i % 300 === 0) log.push(+t.toFixed(3));
  }
  if (w !== dev) {
    assert.ok(min < 0.24 && max > 0.74);
    assert.deepEqual(old, w.mesh.geometry.attributes.aDrop.array);
    w.reset(42);
    assert.deepEqual(old, w.mesh.geometry.attributes.aDrop.array);
    const slow = [];
    for (let i = 0; i < 20 * 90; i++) {
      if (i % 100 === 0) slow.push(+w.intensity.toFixed(3));
      w.update(1 / 20, camera);
    }
    assert.ok(log.every((v, i) => Math.abs(v - slow[i]) < 0.005));
    w.reset(77);
    assert.notDeepEqual(old, w.mesh.geometry.attributes.aDrop.array);
    assert.equal(w.mesh.visible, true);
    assert.equal(w.intensity, 0.59);
    metrics.push({ night: w.uniforms.uNight.value, log, min, max, count: w.mesh.geometry.instanceCount });
  }
  let cleaned = 0;
  w.mesh.geometry.addEventListener("dispose", () => cleaned++);
  w.mesh.material.addEventListener("dispose", () => cleaned++);
  w.dispose();
  assert.equal(cleaned, 2);
}
assert.equal(scene.children.length, 0);
console.log(metrics);
