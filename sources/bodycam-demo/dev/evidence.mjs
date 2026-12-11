// node sources/bodycam-demo/dev/evidence.mjs
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { CaseFile } from "../src/game/evidence.js";
const guide = { hidden: true };
globalThis.document = { getElementById: () => guide };
const clues = [
  { id: "prints", title: "Test A", room: "living", point: new Vector3(0, 1.5, 0), normal: new Vector3(0, 0, 1) },
  { id: "train", title: "Test B", room: "kitchen", point: new Vector3(0, 1.5, 0), normal: new Vector3(1, 0, 0) },
];
let room = "living",
  clear = true,
  press = true,
  signal;
const osd = {
  epoch: Date.now(),
  time: 12,
  setSubtitle() {},
  setHint(text) {
    signal = text;
  },
};
const camera = new PerspectiveCamera(80, 16 / 9, 0.05, 200);
const game = {
  camera,
  osd,
  time: 12,
  quiet: true,
  player: { position: new Vector3(0, 0, -4) },
  world: { roomAt: () => ({ name: room }), lineOfSight: () => clear },
  input: { wasPressed: (a) => press && a === "capture" },
  audio: { play() {} },
  renderer: { domElement: { toDataURL: () => "fake".repeat(18) } },
  manager: { enemies: [] },
};
const update = (c) => c.update(game, 1 / 60);
for (const reverse of [false, true]) {
  const c = new CaseFile(clues);
  for (const clue of reverse ? [...clues].reverse() : clues) {
    for (const dist of [1.4, -1.5, 3.2, 0.1, 1.4]) {
      camera.position.copy(clue.point).addScaledVector(clue.normal, dist);
      camera.lookAt(clue.point);
      room = "hall";
      update(c);
      assert.equal(c.pending, null);
      room = clue.room;
      clear = false;
      update(c);
      assert.equal(c.pending, null);
      clear = true;
      if (dist === 1.4) {
        press = false;
        update(c);
        assert.equal(guide.hidden, false);
        assert.equal(c.pending, null);
        press = true;
      } else {
        update(c);
        assert.equal(c.pending, null);
      }
    }
    game.manager.enemies = [{ alive: true, pos: camera.position.clone().lerp(clue.point, 0.5).setY(0) }];
    update(c);
    assert.equal(c.pending, null);
    game.manager.enemies = [];
    update(c);
    assert.equal(c.pending, clue);
    assert.ok(signal.includes(clue.title.toUpperCase()));
    c.record(game);
    assert.match(c.captures.at(-1).stamp, /^\d{2}:\d{2}:\d{2}$/);
    update(c);
    assert.equal(c.pending, null);
    assert.equal(c.returned, false);
  }
  assert.equal(c.captures.length, 2);
  game.player.position.set(0, 0, 1);
  update(c);
  assert.equal(c.returned, true);
  game.player.position.set(0, 0, -4);
}
console.log("Passed both clue orders, framing, obstructions, duplicates, porch completion and reset");
