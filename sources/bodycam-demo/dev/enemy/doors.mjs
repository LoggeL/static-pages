// node sources/bodycam-demo/dev/enemy/doors.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Object3D, Vector3 } from 'three';
import { Door } from '../../src/world/doors.js';
import { Agent } from '../../src/enemy/agent.js';
import { J } from '../../src/enemy/ragdoll.js';

const bytes = readFileSync(new URL('../../../../public/bodycam-demo/assets/level/level.glb', import.meta.url));
const gltf = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)).toString());
const doors = gltf.nodes.filter((n) => n.name?.startsWith('door_'));
assert.equal(doors.length, 8);
const expected = {
  door_front: 0,
  door_hall_back: Math.PI,
  door_bath_hall: -Math.PI / 2,
  door_bed_hall: Math.PI / 2,
  door_bed_shop: Math.PI / 2,
  door_dark_hall: -Math.PI / 2,
  door_dark_shop: -Math.PI / 2,
  door_living_fd_b: Math.PI / 2,
  custom: 0.839,
};
doors.push({ name: 'custom', translation: [0, 0, 0], extras: { closedAngle: expected.custom, startAngle: 0.539 } });
const near = (x, y) => assert.ok(Math.abs(x - y) < 0.0001, x + ' vs ' + y);
let cycles = 0,
  blocked = 0,
  longestClose = 0;
const rates = [[20], [30], [60], [90], [144], [20, 120, 45, 80]];
for (const n of doors)
  for (const sign of [-1, 1])
    for (const hz of rates) {
      const obj = new Object3D();
      obj.position.fromArray(n.translation);
      if (n.rotation) obj.quaternion.fromArray(n.rotation);
      obj.userData = { ...n.extras };
      const sounds = [];
      const d = new Door(obj, 1, {
        emit(event, data) {
          if (event !== 'door:sound') return;
          sounds.push(data.name);
          if (data.name === 'door_slam') {
            assert.equal(d.latched, true);
            near(d.pivot.rotation.y, expected[n.name]);
          }
        },
      });
      const side = d.center.clone().addScaledVector(d.normal, sign * 1.2);
      const tick = (seconds, stopAtLatch = false, actors = [], player = null) => {
        let t = 0,
          i = 0;
        while (t < seconds && !(stopAtLatch && d.latched)) {
          const step = 1 / hz[i++ % hz.length];
          d.update(step, actors, player);
          t += step;
        }
        return t;
      };
      const checkReset = () => {
        near(d.pivot.rotation.y, n.extras.startAngle);
        near(d.closedAngle, expected[n.name]);
        assert.equal(d.latched, Math.abs(n.extras.startAngle - expected[n.name]) < 0.0001);
        assert.equal(d.shouldClose(), false);
        assert.equal(d.velocity, 0);
      };
      checkReset();
      for (const speed of [2.7, 2.7, 8]) {
        sounds.length = 0;
        d.open(side, speed);
        tick(2.5);
        assert.ok(d.isOpen() && d.shouldClose(), n.name + ' ' + hz + ' ' + speed + ' ' + d.angle);
        assert.equal(Math.sign(d.angle), sign);
        assert.ok(!sounds.includes('door_slam'));
        d.close();
        assert.equal(d.shouldClose(), false);
        longestClose = Math.max(longestClose, tick(1.5, true));
        tick(0.35);
        assert.ok(d.latched);
        assert.equal(d.angle, 0);
        assert.equal(d.velocity, 0);
        assert.equal(sounds.filter((x) => x === 'door_slam').length, 1);
        ++cycles;
      }
      // Reverse a moving door; stop mid-close by pushing, then reset mid-animation.
      d.open(side, 2.7);
      tick(0.35);
      assert.ok(d.shouldClose());
      d.close();
      tick(0.05);
      d.open(side, 2.7);
      tick(0.35);
      assert.ok(d.shouldClose());
      d.close();
      tick(0.05);
      const feet = d.localToWorld(new Vector3(0.7 * d.width, 0, sign * 0.16));
      const push = new Vector3(0, 0, -sign * 1.6).applyQuaternion(d.pivot.quaternion);
      assert.ok(d.collide(feet, 0.28, push));
      assert.equal(d.closeSpeed, 0);
      assert.equal(Math.sign(d.velocity), sign);
      d.reset();
      checkReset();

      // Start on the frame, including doors shipped ajar.
      d.close();
      tick(1);
      const start = d.localToWorld(new Vector3(0.55 * d.width, 0, sign * 0.35));
      const end = d.localToWorld(new Vector3(0.55 * d.width, 0, -sign * 0.35));
      assert.ok(d.collide(end, 0.28, null, start));
      near(d.toLocal(end).z * sign, 0.28 + d.thickness / 2);
      const tip = d.localToWorld(new Vector3(d.width + 0.12, 0, sign * 0.35));
      const pastTip = d.localToWorld(new Vector3(d.width + 0.12, 0, -sign * 0.35));
      assert.ok(d.collide(pastTip, 0.28, null, tip));
      assert.ok(d.toLocal(pastTip).z * sign > 0.2);

      // A planted actor, an outstretched hand and the player each obstruct the swing.
      const at = d.localToWorld(new Vector3(d.width * 0.6, 0, -sign * 0.55));
      const pos = d.localToWorld(new Vector3(d.width * 0.6, 0, -sign * 1.05));
      const a = Object.assign(Object.create(Agent.prototype), {
        pos, alive: true, hasJoints: true,
        joints: Object.keys(J).map(() => pos.clone()),
      });
      a.joints[J.haL].copy(at).setY(1.25);
      for (const [actors, player, radius] of [
        [[{ alive: true, pos: at }], null, 0.28],
        [[a], null, 0.05],
        [[], { alive: true, position: at }, 0.28],
      ]) {
        d.open(side, 8);
        tick(1, false, actors, player);
        assert.ok(!d.latched && sign * d.angle > 0);
        near(d.velocity, 0);
        const contact = d.toLocal(at);
        assert.ok(-sign * contact.z > 0);
        near(Math.hypot(contact.z, Math.max(0, contact.x - d.width)), radius + d.thickness / 2);
        d.close();
        tick(1, false, actors, player);
        assert.ok(d.latched, 'free to swing away');
        ++blocked;
      }

      // A body in the frame also blocks a closing leaf. Never latch through it.
      const threshold = d.localToWorld(new Vector3(0.75 * d.width, 0, 0));
      d.open(side, 2.7);
      tick(2);
      d.close();
      tick(2, false, [{ alive: true, pos: threshold }]);
      assert.ok(!d.latched && sign * d.angle > 0);
      near(sign * d.toLocal(threshold).z, 0.28 + d.thickness / 2);
      near(d.velocity, 0);
      d.close();
      tick(1);
      assert.ok(d.latched);
      ++blocked;
      d.impulse(sign * 1.2);
      tick(0.02);
      assert.notEqual(d.velocity, 0);
      d.reset();
      checkReset();
    }
console.log({ passedOpenCloseCycles: cycles, blocked, houseDoors: 8, customDoors: 1, rates, longestClose });
