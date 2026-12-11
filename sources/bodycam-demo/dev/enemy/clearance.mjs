// node sources/bodycam-demo/dev/enemy/clearance.mjs
// Load the exact skeleton and attachment transforms. Only mesh bounds are needed for animation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock } from 'node:test';
import { BoxGeometry, Group, Mesh, Scene } from 'three';
import { EnemyManager } from '../../src/enemy/manager.js';
import { J } from '../../src/enemy/ragdoll.js';
import { createEvents } from './testworld.js';
import { world, nav, v, scenarios } from './house.js';

const data = readFileSync(new URL('../../../../public/bodycam-demo/assets/models/enemy.glb', import.meta.url));
const gltf = JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)));
const nodes = gltf.nodes.map(n => {
  const o = new Group();
  o.name = n.name;
  if (n.translation) o.position.fromArray(n.translation);
  if (n.scale) o.scale.fromArray(n.scale);
  if (n.rotation) o.quaternion.fromArray(n.rotation);
  if (n.mesh != null) {
    const primitive = gltf.meshes[n.mesh].primitives[0];
    const a = gltf.accessors[primitive.attributes.POSITION];
    const lo = v(...a.min), hi = v(...a.max), size = v().subVectors(hi, lo);
    const box = new Mesh(new BoxGeometry(size.x, size.y, size.z));
    box.position.lerpVectors(lo, hi, 0.5);
    o.add(box);
  }
  return o;
});
for (const [i, n] of gltf.nodes.entries()) for (const c of n.children || []) nodes[i].add(nodes[c]);
const scene = new Scene();
for (const i of gltf.scenes[0].nodes) scene.add(nodes[i]);
const assets = { enemyGltf: { scene } };
const probes = Object.entries({
  pelvis: 0.18, chest: 0.22, headTop: 0.12, shL: 0.1, shR: 0.1,
  elL: 0.07, elR: 0.07, wrL: 0.055, wrR: 0.055, haL: 0.05, haR: 0.05,
  knL: 0.085, knR: 0.085, anL: 0.06, anR: 0.06, toL: 0.05, toR: 0.05,
});
const local = v();
let checks = 0, trials = 0;
function check(d, point, radius, label) {
  d.toLocal(point, local);
  const x = Math.max(0, -local.x, local.x - d.width);
  const z = Math.max(0, Math.abs(local.z) - d.thickness / 2);
  assert.ok(Math.hypot(x, z) >= radius - 0.0001, d.name + ' ' + label);
  checks++;
}
function trial(name, route, speed, hz, staged = false) {
  for (const d of world.doors) d.reset();
  nav.penalty.fill(0);
  nav.penalized.clear();
  nav.doorPen.fill(0);
  const events = createEvents();
  const m = new EnemyManager({ scene: new Scene(), world, events, seed: 137, assets });
  m.env.nav = nav;
  for (const d of world.doors) d.events = events;
  m.spawn(route.map(([x, z], i) => {
    const [gx, gz] = route[1 - i];
    const yaw = staged ? (i ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(gx - x, gz - z) - Math.PI;
    return { pos: [x, 0, z], yaw };
  }), { patrols: [] });
  const player = staged ? { alive: false, position: v(0, 0, 45), eye: v(0, 1.5, 45), velocity: v() } : null;
  const opening = staged && world.doors.map(d => mock.method(d, 'open'));
  for (const [i, a] of m.enemies.entries()) {
    const [gx, gz] = route[1 - i];
    a.goal = v(gx, 0, gz);
    if (staged) {
      // The bedroom preview switches destinations immediately after spawning.
      // Keep the initial path, as in the actual game, to exercise invalidation.
      a.brain.update = () => {
        const I = a.brain.intent;
        if (a.pos.distanceTo(a.goal) < 0.35) a.arrived = true;
        I.goal = a.arrived ? null : a.goal;
        I.speed = speed;
        I.look.copy(a.pos).add(v(Math.sin(a.anim.bodyYaw) * 3, 1.5, Math.cos(a.anim.bodyYaw) * 3));
        I.aim.copy(I.look);
      };
      continue;
    }
    a.brain.update = () => {};
    a.brain.hide = null;
    a.repath();
    Object.assign(a.brain.intent, { goal: a.goal, look: v(gx, 1.4, gz), aim: v(gx, 1.4, gz), speed });
  }
  const done = () => m.enemies.every(a => staged ? a.arrived : !a.brain.intent.goal);
  const limit = staged ? 7 : name === 'bedshop' ? 35 : 20;
  let frame = 0;
  for (; frame < limit * hz && !done(); frame++) {
    world.update(1 / hz, m.enemies);
    m.update(1 / hz, player);
    for (const a of m.enemies) {
      if (!staged && a.pos.distanceTo(a.goal) < 0.35) a.brain.intent.goal = null;
      for (const d of world.doors) {
        if (a.pos.distanceTo(d.pivot.position) > d.width + 1) continue;
        check(d, a.pos, 0.28, 'body');
        for (const [joint, r] of probes) check(d, a.joints[J[joint]], r, joint);
      }
    }
  }
  assert.ok(done(), JSON.stringify({ name, route, speed, hz, staged }));
  if (staged) {
    const opens = opening.reduce((sum, fn) => sum + fn.mock.callCount(), 0);
    mock.restoreAll();
    assert.ok(opens >= 1 && opens <= 2, 'repeated opening attempts');
    console.log({ stagedBedroomFrames: frame, opens });
  }
  m.dispose();
  trials++;
}
for (const [name, route] of Object.entries(scenarios)) {
  if (['frontHall', 'hall', 'gallery'].includes(name)) continue;
  for (const speed of [0.98, 1.15, 1.26]) for (const hz of [30, 60, 90]) {
    trial(name, route, speed, hz);
    trial(name, route.slice().reverse(), speed, hz);
  }
}
trial('bedroom', scenarios.bedroom, 1.15, 60, true);
assert.equal(trials, 109);
assert.ok(checks > 10000);
console.log({ animatedDoorCrossings: trials, bodyAndJointChecks: checks });
