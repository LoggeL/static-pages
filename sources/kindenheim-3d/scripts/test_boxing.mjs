// Run with Node 24: node scripts/test_boxing.mjs
import assert from 'node:assert/strict';
import { BoxingMatch, ROUND_SECONDS, WIN_SCORE } from '../src/boxingMatch.ts';

const noop = () => {};
const seeded = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32);

// Large and small frame deltas must produce the same series of contacts.
function unattended(dt) {
  const events = [];
  const match = new BoxingMatch((kind, actor) => {
    events.push([kind, actor]);
    if (kind === 'point') {
      assert.equal(actor, 'jonny');
      assert.equal(match.jonny.pose[match.cue], 1);
      assert.equal(match.player.pose.hit, 1);
    }
  }, seeded(73));
  match.attack('cross');
  match.step(2.99);
  assert.equal(match.phase, 'countdown');
  assert.equal(events.length, 0);
  match.step(0.01);
  assert.equal(match.phase, 'fight');
  assert.equal(match.remaining, ROUND_SECONDS);
  for (let t = 0; t <= ROUND_SECONDS; t += dt) match.step(dt);
  assert.equal(match.winner, 'jonny');
  assert.equal(match.jonny.score, WIN_SCORE);
  assert.equal(match.jonny.pose.win, 1);
  assert.equal(match.player.pose.loss, 1);
  assert.equal(events.filter(([k]) => k === 'bell').length, 2);
  return events;
}
assert.deepEqual(unattended(1 / 144), unattended(1 / 12));
assert.deepEqual(unattended(1 / 60), unattended(ROUND_SECONDS));

// Guarding only on the warning can force a draw, or protect an early lead.
for (const lead of [false, true]) {
  const match = new BoxingMatch(noop, seeded(131));
  match.step(3);
  if (lead) match.attack('jab');
  for (let i = 0; i < ROUND_SECONDS * 30; i++) {
    match.block(!!match.cue);
    match.step(1 / 30);
    for (const f of [match.player, match.jonny]) {
      for (const value of [f.stamina, ...Object.values(f.pose)]) assert(value >= 0 && value <= 1);
    }
  }
  assert.equal(match.remaining, 0);
  assert.equal(match.winner, lead ? 'player' : 'draw');
  match.attack('cross');
  match.step(2);
  assert.equal(match.player.score, lead ? 1 : 0);
  assert.equal(match.jonny.score, 0);
}

const held = new BoxingMatch(noop, seeded(53));
held.block(true);
held.step(48);
assert.equal(held.winner, 'jonny');
assert(held.player.stamina < 0.04);

// Simulate a 350 ms response to both the cue and the block. Each counter
// must score in the vulnerable window even at a 20 fps render cadence.
for (const move of ['jab', 'cross']) {
  let spamWins = 0;
  for (let seed = 1; seed <= 200; seed++) {
    let reaction = 0, counter = 0;
    const points = [];
    const match = new BoxingMatch((kind, actor) => {
      if (kind === 'block' && actor === 'player') counter = 7;
      if (kind === 'point' && actor === 'player') points.push(match.player.score);
    }, seeded(seed));
    for (let tick = 0; tick <= 48 * 20 && !match.winner; tick++) {
      reaction = match.cue ? reaction + 1 : 0;
      match.block(reaction > 7);
      if (counter && --counter === 0) match.attack(move);
      match.step(1 / 20);
    }
    assert.equal(match.winner, 'player');
    assert.deepEqual(points, move === 'jab' ? [1, 2, 3, 4, 5] : [2, 4, 5]);
    const spam = new BoxingMatch(noop, seeded(seed));
    for (let tick = 0; tick <= 48 * 60 && !spam.winner; tick++) {
      spam.attack(move);
      spam.step(1 / 60);
    }
    if (spam.winner === 'player') spamWins++;
  }
  assert(spamWins < 10, 'Repeated attacks without defence are too effective');
}
console.log('Boxing timing, countdown, guard, stamina, scoring and 800 simulated bouts passed.');
