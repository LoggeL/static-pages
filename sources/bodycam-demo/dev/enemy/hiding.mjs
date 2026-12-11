// node sources/bodycam-demo/dev/enemy/hiding.mjs
// Original house collisions, placeholder skeletons, no player or rendering.
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { EnemyManager } from '../../src/enemy/manager.js';
import { assignHiding } from '../../src/enemy/hiding.js';
import { loadCover } from '../../src/enemy/tactics.js';
import { makeRng } from '../../src/enemy/math.js';
import { world, nav, indoor, v } from './house.js';
import { createPlaceholderEnemy } from './placeholder.js';
import { createEvents } from './testworld.js';

const cover = loadCover(world.level);
const assets = { enemyGltf: createPlaceholderEnemy() };
const rooms = new Set();
for (const hard of [false, true]) {
  const counts = {};
  for (let seed = 1; seed <= 1000; seed++) {
    const rng = makeRng(seed);
    const agents = world.level.spawnEnemies
      .map(s => ({ pos: v(...s.pos), alive: true, bound: indoor(v(...s.pos)), brain: {}, order: rng() }))
      .sort((a, b) => a.order - b.order).slice(0, hard ? 11 : 7);
    assignHiding({ agents, world, nav, cover }, agents, makeRng(seed), hard);
    const hidden = agents.filter(a => a.brain.hide);
    counts[hidden.length] = (counts[hidden.length] ?? 0) + 1;
    assert.ok(hidden.length <= (hard ? 3 : 2) && hidden.length <= agents.filter(a => a.bound).length / 2);
    assert.equal(new Set(hidden.map(a => a.brain.hide.room)).size, hidden.length);
    for (const a of hidden) {
      const {room, goal, hold} = a.brain.hide;
      rooms.add(room);
      assert.ok(a.bound && indoor(goal));
      assert.equal(world.roomAt(a.pos).name, room);
      assert.equal(world.roomAt(goal).name, room);
      assert.ok(!world.doors.some(d => Math.hypot(d.center.x - goal.x, d.center.z - goal.z) < d.width + 0.8));
      assert.ok(hard ? hold >= 16 && hold <= 26 : hold >= 10 && hold <= 17);
    }
  }
  assert.ok(counts[hard ? 3 : 2] > 100 && counts[hard ? 2 : 1] > 100);
  console.log(hard ? 'Hard' : 'Normal', counts);
}
assert.ok(rooms.size >= 4);

function mission(seed, difficulty) {
  for (const d of world.doors) d.reset();
  nav.penalty.fill(0);
  nav.penalized.clear();
  nav.doorPen.fill(0);
  const events = createEvents();
  const m = new EnemyManager({ scene: new Scene(), world, events, seed, assets, difficulty });
  m.env.nav = nav;
  m.env.cover = cover;
  m.spawn(world.level.spawnEnemies.slice(0, difficulty === 'normal' ? 7 : 11));
  const hidden = m.enemies.filter(a => a.brain.hide);
  assert.ok(hidden.length > 0);
  const initial = hidden.map(a => [a.id, a.brain.hide.goal.toArray(), a.brain.hide.hold]);
  return { m, events, hidden, initial };
}

for (const [seed, difficulty, hz] of [[3, 'normal', 30], [14, 'hard', 60]]) {
  const { m, events, hidden, initial } = mission(seed, difficulty);
  const reached = new Set(), cues = new Set(), returned = new Set();
  events.on('enemy:footstep', ({ pos }) => {
    for (const a of hidden) {
      const h = a.brain.hide;
      if (h?.stage === 'hold' && h.cue <= 0 && pos.equals(a.pos)) cues.add(a);
    }
  });
  for (let i = 0; i < 41 * hz && hidden.some(a => a.brain.hide); i++) {
    world.update(1 / hz, m.enemies);
    m.update(1 / hz, null);
    for (const a of hidden) {
      const h = a.brain.hide;
      if (!h) continue;
      assert.equal(a.mode, 'patrol');
      assert.ok(indoor(a.pos));
      if (h.stage === 'hold') {
        assert.ok(a.brain.intent.crouch > 0.5);
        assert.equal(a.brain.intent.goal, null);
        reached.add(a);
      } else if (h.stage === 'return') returned.add(a);
    }
  }
  for (const set of [reached, cues, returned]) assert.equal(set.size, hidden.length);
  assert.ok(hidden.every(a => !a.brain.hide));
  m.dispose();

  const retry = mission(seed, difficulty);
  assert.deepEqual(retry.initial, initial);
  const b = retry.hidden[0].brain;
  b.set('alert');
  assert.equal(b.hide, null);
  retry.m.dispose();
}

const {m, hidden} = mission(14, 'hard');
const [last, blocked] = hidden;
blocked.stuckGiveUp = true;
blocked.brain.patrol(1 / 30);
assert.equal(blocked.brain.hide, null);
for (const a of m.enemies) if (a !== last) a.alive = false;
last.pos.copy(last.brain.hide.goal);
for (let i = 0; i < 90; i++) last.brain.patrol(1 / 30);
assert.equal(last.brain.hide.stage, 'return');
m.dispose();
console.log('Seeded hiding, sound cues, exit, retry, interruption and timeout checks passed.');
