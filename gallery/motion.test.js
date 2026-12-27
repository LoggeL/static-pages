import assert from "node:assert/strict";
import test from "node:test";
import { advance, altitude, pose, routes, width } from "./motion.js";

test("the ship leaves both edges before turning and returns within the visible crop", () => {
  for (const [left, right] of [[0, width], [100, width - 100], [938, width]]) {
    const ship = { x: 1019, direction: 1 };
    const turns = [];
    for (let frame = 0; frame < 30 * 32; frame++) {
      const {x, direction} = ship;
      advance(ship, 1 / 30, left, right);
      assert.ok(Math.abs(ship.x - x) < 8);
      if (direction === ship.direction) continue;
      turns.push(direction);
      const distance = direction === 1 ? ship.x - right : left - ship.x;
      assert.ok(distance > 330 && distance < 350);
    }
    assert.deepEqual(turns.slice(0, 2), [1, -1]);
  }
});

test("the return path dips in front of the planet and both routes clear the robot", () => {
  const outbound = { direction: 1, routes: routes(152) };
  const inbound = { direction: -1, routes: routes(152) };
  assert.ok(altitude(1300, outbound) < 110);
  assert.ok(altitude(1300, inbound) > 240);
  for (const direction of [1, -1]) {
    for (const lane of [36, 90, 130, 152, 184]) {
      const ship = { direction, routes: routes(lane) };
      for (let x = 0; x < width; x++) {
        const y = altitude(x, ship);
        assert.ok(y > 20 && y < 270);
        assert.ok(Math.abs(y - altitude(x + 1, ship)) < 1);
        if (x > 1530 && x < 1800) assert.ok(y < 200);
      }
    }
  }
});

test("the robot waves, rests, follows the pilot and can greet visitors independently", () => {
  const ship = { x: 1400 };
  const greeting = pose(1, ship, 1, 10);
  assert.equal(greeting.wave, 1);
  assert.equal(greeting.smile, 1);
  assert.equal(greeting.hello, 0);
  assert.ok(greeting.lookY < 0);
  const rest = pose(4, { x: 2000 }, 4, 10);
  assert.equal(rest.wave, 0);
  assert.equal(rest.lookY, 0);
  assert.equal(pose(5, ship, 5, 1).hello, 1);
});
