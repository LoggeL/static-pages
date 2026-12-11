import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { armExpression } from "../src/player/armExpression.js";
import { Arm } from "../src/weapon/arms.js";
const b = readFileSync(new URL("../../../public/bodycam-demo/assets/models/viewmodel.glb", import.meta.url));
const json = JSON.parse(b.slice(20, 20 + b.readUInt32LE(12)));
const nodes = json.nodes.map(({ name, translation, rotation, scale }) => {
  const n = new T.Group();
  n.name = name;
  if (translation) n.position.fromArray(translation);
  if (rotation) n.quaternion.fromArray(rotation);
  if (scale) n.scale.fromArray(scale);
  return n;
});
json.nodes.forEach(({ children = [] }, i) => children.forEach((j) => nodes[i].add(nodes[j])));
const root = new T.Group();
root.add(...nodes.filter((n) => !n.parent));
const left = new Arm(root, "L"),
  right = new Arm(root, "R");
assert.ok(left.valid && right.valid);
const start = new T.Vector3(-0.21, -0.52, -0.12);
const wp = (bone) => bone.getWorldPosition(new T.Vector3());
const rest = new T.Quaternion();
function sample(t, strain, variant, enabled = true) {
  const hand = { position: start.clone(), quaternion: rest.clone() };
  left.setStance();
  right.setStance();
  const baseline = left.shoulder.clone();
  const action = Object.freeze({ fumble: t, strain, variant });
  armExpression(action, left, right, enabled ? hand : null);
  left.solve(hand);
  assert.ok(wp(left.hand).distanceTo(hand.position) < 1e-5);
  assert.ok(Math.abs(wp(left.upper).distanceTo(wp(left.fore)) - left.l1) < 1e-5);
  assert.ok(Math.abs(wp(left.fore).distanceTo(wp(left.hand)) - left.l2) < 1e-5);
  assert.ok(Math.abs(hand.quaternion.length() - 1) < 1e-5);
  assert.ok(Math.abs(left.shoulder.y - baseline.y) < 0.055);
  if (!enabled || t <= 0 || t >= 1) {
    assert.deepEqual(hand.position, start);
    assert.deepEqual(hand.quaternion, rest);
  }
  if (t <= 0 || t >= 1) assert.deepEqual(left.shoulder, baseline);
  return { ...hand, weight: left.shoulder.distanceTo(baseline) };
}
let n = 0;
for (const fps of [20, 30, 60, 90, 120, 144])
  for (const duration of [0.52, 0.68, 0.8])
    for (const variant of [0, 1])
      for (const strain of [0, 0.5, 0.75, 1]) {
        const interval = duration * fps;
        let maxSpeed = 0,
          maxTravel = 0,
          peakShoulder = 0,
          visible = 0,
          prev;
        for (let f = 0; f <= Math.ceil(interval); f++) {
          const t = f / interval;
          const s = sample(t, strain, variant);
          const { position: p } = s;
          sample(t, strain, variant, false);
          maxTravel = Math.max(maxTravel, p.distanceTo(start));
          peakShoulder = Math.max(peakShoulder, s.weight);
          if (prev) maxSpeed = Math.max(maxSpeed, p.distanceTo(prev) * fps);
          if (Math.abs(p.x) < -p.z * 1.1 && Math.abs(p.y) < -p.z * 0.65) visible++;
          prev = p;
        }
        if (strain === 0) assert.ok(maxTravel < 0.055 && peakShoulder < 0.006);
        if (strain >= 0.75) assert.ok(visible / interval > 0.18 && peakShoulder > 0.04 && maxSpeed < 4.4);
        if (fps === 60 && duration === 0.68 && strain === 1)
          console.log({ variant, maxSpeed, peakShoulder, visibleFrames: visible });
        n++;
      }
const a = sample(0.41, 1, 0),
  b1 = sample(0.41, 1, 1);
assert.ok(a.position.distanceTo(b1.position) > 0.025);
assert.ok(a.quaternion.angleTo(b1.quaternion) > 0.75);
assert.deepEqual(a, sample(0.41, 1, 0));
armExpression({}, left, right, null);
armExpression({ fumble: 0.3, strain: 1 }, { valid: false }, right, null);
console.log(n, "arm-expression tests passed");
