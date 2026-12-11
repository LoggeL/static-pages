// node sources/bodycam-demo/dev/gestures.mjs
// Test the game clock and the two expressive beats, independently of WebGL.
import assert from "node:assert/strict";
import { Events } from "../src/core/events.js";
import { Weapons } from "../src/weapon/weapons.js";

let count = 0;
const input = { isDown: () => false, wasPressed: () => false };
const variants = new Set();

function run(hz, style, name, stress, seed, cancel = false) {
  const events = new Events(),
    state = new Weapons(events);
  const player = { alive: true, health: 100, stamina: 1, stress, ads: 0, holdBreath: 0 };
  const cues = [];
  for (const id of ["startle", "recover"]) events.on("player:" + id, () => cues.push(id));
  state.reset(seed);
  state.current = style;
  state.start(name);
  const action = state.action;
  let frames = 0,
    prev = 0;
  while (state.action && frames < 10 * hz) {
    state.update(1 / hz, input, player);
    assert.ok(action.t + 1e-10 >= prev);
    prev = action.t;
    frames++;
    if (cancel && action.fumble > 0) {
      state.reset(seed);
      for (let i = 0; i < hz; i++) state.update(1 / hz, input, player);
      assert.deepEqual(cues, ["startle"]);
      assert.equal(state.action, null);
      return;
    }
  }
  assert.ok(!cancel);
  assert.equal(state.action, null);
  const stressed = stress > 0.9 && name.startsWith("reload");
  assert.deepEqual(cues, stressed ? ["startle", "recover"] : []);
  assert.equal(Boolean(action.stumble), stressed);
  if (stressed) {
    variants.add(action.variant);
    assert.equal(action.fumble, 1);
    assert.ok(action.stumble.duration > 0.5 && action.stumble.duration <= 0.81);
  }
  const elapsed = frames / hz;
  assert.ok(Math.abs(elapsed - action.def.duration - (action.stumble?.duration ?? 0)) < 1 / hz + 1e-7);
  count++;
  return [elapsed, action.variant];
}

for (const hz of [20, 30, 60, 90, 144])
  for (const style of ["rifle", "pistol"]) {
    for (const name of ["reload", "reloadEmpty", "magCheck"]) {
      run(hz, style, name, 0.12, 17);
      for (const seed of [8, 2]) {
        assert.deepEqual(run(hz, style, name, 0.95, seed), run(hz, style, name, 0.95, seed));
      }
      if (name.startsWith("reload")) run(hz, style, name, 0.95, 8, true);
    }
  }
assert.equal(variants.size, 2);
console.log("Passed", count, "gesture timing and replay cases plus 20 interruptions");
