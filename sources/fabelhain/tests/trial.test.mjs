import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CREATURES, traits, waveAt } from '../src/data.js';
import { active, cap, validSave } from '../src/game.js';
import { simulate } from '../src/combat.js';
import { trialState } from '../src/trial.js';

const indices = [4, 9, 14, 19, 24, 29];

test('Die Bossproben erlauben ausschließlich die sechs vorgesehenen Wellen', () => {
  for (const index of [0, -1, 5, 28, 34, 39, 4.1, null, '4', NaN, undefined]) {
    assert.throws(() => trialState(index), RangeError);
  }
  const species = indices.flatMap((i) => active(trialState(i)).map((u) => u.id));
  assert.deepEqual(new Set(species), new Set(CREATURES.filter((c) => !c.wild).map((c) => c.id)));
});

for (const index of indices) {
  test(waveAt(index).name + ' zeigt in allen drei Phasen echte Treffer und endet knapp', () => {
    const s = trialState(index);
    assert.ok(validSave(s));
    assert.equal(s.phase, 'prep');
    assert.equal(s.mode, 1);
    assert.equal(s.wave, index);
    assert.equal(active(s).length, cap(s));
    assert.ok(traits(s.roster).filter((t) => t.tier > 0).length >= 3);
    const saved = structuredClone(s);
    const r = simulate(s);
    assert.deepEqual(s, saved);
    assert.deepEqual(simulate(s, false), { ...r, events: [], frames: [] });
    assert.deepEqual(s, saved);
    assert.equal(r.win, true);
    assert.ok(r.time >= 14000 && r.time <= 23000);
    const boss = r.units.find((u) => u.enemy && CREATURES[u.id].boss);
    assert.ok(boss.casts >= 1);
    assert.equal(boss.phase, 3);
    const events = r.events.filter((e) => e.a === boss.uid);
    assert.deepEqual(
      events.filter((e) => e.type === 'phase').map((e) => e.phase),
      [2, 3]
    );
    const hits = new Set(
      events.filter((e) => e.type === 'damage' && e.group && e.value > 0).map((e) => e.group)
    );
    const impacts = events.filter((e) => e.type === 'impact' && hits.has(e.group));
    assert.deepEqual(new Set(impacts.map((e) => e.phase)), new Set([1, 2, 3]));
    assert.equal(events.find((e) => e.type === 'death').t, r.time);
    const allies = r.units.filter((u) => !u.enemy);
    const survivors = allies.filter((u) => u.hp > 0);
    assert.equal(survivors.length, 1);
    assert.ok(survivors[0].hp < allies.reduce((sum, u) => sum + u.max, 0) * 0.1);

    // Replaying the trial must not inherit mutable inventory or formation state.
    s.roster[0].gear.length = 0;
    s.roster.pop();
    s.bag.push(2);
    s.shop[0] = null;
    s.relics.length = 0;
    assert.deepEqual(trialState(index), saved);
  });
}
