import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Flood, STEP, price, specs, types } from './src/river.mjs';
import { award, emptyProfile, learn, mapCost, stars, wins } from './src/unlocks.mjs';

const split = 0,
  upper = 1,
  lower = 2;
const researchOrder = [
  'chill',
  'wake',
  'echo',
  'mirror',
  'cistern',
  'mill',
  'spill',
  'crew',
  'precision',
  'backwash',
  'bank',
  'dynamo',
];

// Each purchase lists the pad and a tower or branch. A pad alone buys level 3.
// Each gate plan gives the opening route, then up to two [second, route] turns.
const strategies = {
  valley: {
    perks: ['motor', 'whirl', 'reach'],
    purchases: [
      [0, 'grove'],
      [9, 'pump'],
      [10, 'pump'],
      [6, 'frost'],
      [9, 'screen'],
      [10, 'pressure'],
      [6, 'rime'],
      [9],
      [10],
      [6],
      [5, 'boiler'],
      [5, 'jets'],
      [5],
      [0, 'orchard'],
      [0],
      [4, 'cistern'],
      [4, 'aquifer'],
      [4],
      [3, 'mill'],
      [3, 'grid'],
      [3],
    ],
    gates: [
      [split],
      [upper, [5, split]],
      [split],
      [split],
      [upper, [4, lower], [8, split]],
      [upper, [5, split]],
      [lower, [4, split], [10, upper]],
      [split],
      [lower, [7, split]],
      [split, [4, upper], [11, split]],
      [split, [5, lower], [11, upper]],
      [split, [5, upper], [13, lower]],
    ],
  },
  canyon: {
    perks: ['leaf', 'pay', 'reach'],
    purchases: [
      [7, 'grove'],
      [6, 'pump'],
      [5, 'cistern'],
      [7, 'orchard'],
      [6, 'screen'],
      [5, 'aquifer'],
      [7],
      [6],
      [5],
      [2, 'mill'],
      [2, 'grid'],
      [2],
      [9, 'grove'],
      [9, 'willow'],
      [9],
      [8, 'boiler'],
      [8, 'jets'],
      [8],
      [1, 'cistern'],
      [1, 'silo'],
      [1],
      [10, 'pump'],
      [10, 'pressure'],
      [10],
      [3, 'frost'],
      [3, 'rime'],
      [3],
    ],
    gates: [
      [lower],
      [lower, [6, split]],
      [lower],
      [lower],
      [split],
      [lower, [7, split]],
      [lower, [5, split], [9, upper]],
      [split, [5, lower], [10, split]],
      [lower, [5, split], [9, lower]],
      [split, [4, upper], [10, split]],
      [split, [7, lower]],
      [split, [5, lower], [11, upper]],
    ],
  },
  alpine: {
    perks: ['mist', 'snow', 'slap'],
    purchases: [
      [9, 'pump'],
      [10, 'boiler'],
      [7, 'frost'],
      [4, 'cistern'],
      [10, 'geyser'],
      [9, 'screen'],
      [10],
      [7, 'glacier'],
      [7],
      [4, 'silo'],
      [4],
      [9],
      [8, 'mill'],
      [8, 'flywheel'],
      [8],
      [5, 'boiler'],
      [5, 'jets'],
      [5],
      [2, 'grove'],
      [2, 'willow'],
      [2],
    ],
    gates: [
      [split],
      [lower, [4, upper]],
      [lower, [6, upper]],
      [split],
      [lower],
      [split],
      [split, [4, upper], [10, lower]],
      [split, [6, upper]],
      [split],
      [lower, [4, split], [11, upper]],
      [lower, [5, upper], [10, lower]],
      [split],
    ],
  },
};

function prepare(g, profile, queue) {
  for (const id of researchOrder) {
    if (!profile.skills.includes(id) && !learn(profile, id)) break;
  }
  g.skills = [...profile.skills];
  const reserve = g.wave === 6 ? 35 : g.wave === 11 ? 50 : 0;
  while (queue.length) {
    const [pad, choice] = queue[0],
      tower = g.towers[pad];
    const cost = tower ? price(tower.kind, tower.level) : types[choice].cost;
    if (g.coins < cost + reserve) break;
    assert.ok(
      tower ? g.upgrade(pad, choice) : g.build(pad, choice),
      `${g.mapId} wave ${g.wave} could not buy ${choice || 'level 3'} on pad ${pad}`,
    );
    queue.shift();
  }
}

// Track the largest crest past the gate. While dragging a whirlpool the
// player cannot simultaneously slap. Stop pushing after the last surge.
function playPowers(g) {
  if (g.water <= 5) return;
  let crest;
  for (const c of g.cells) {
    if (c.p && c.frac > 0.1 && c.h > (crest?.h ?? 0.01)) crest = c;
  }
  if (!crest) return;
  if (g.vortex) g.move(crest.x, crest.y);
  else if (g.wave !== 3 && !g.cool && g.water > 18) g.cast(crest.x, crest.y);
  else if (g.wave !== 9 && !g.slapCool && g.water > 10 && g.time < g.f.duration + 2)
    g.slap(crest.x, crest.y);
}

test('one normal profile can earn all 36 objectives and master both paths of every tower', () => {
  const profile = emptyProfile(),
    mastered = new Set();
  for (const [map, strategy] of Object.entries(strategies)) {
    assert.ok(wins(profile) >= mapCost[map]);
    const g = new Flood(map, 'normal', profile.skills);
    const queue = [...strategy.purchases];
    assert.equal(g.coins, 155);
    for (let wave = 1; wave <= 12; wave++) {
      const label = `${map} wave ${wave}`;
      assert.equal(g.wave, wave, label);
      prepare(g, profile, queue);
      const [route, ...turns] = strategy.gates[wave - 1];
      g.setRoute(route);
      g.plan = turns.map(([time, route]) => ({ time, route }));
      assert.ok(g.start(), label);
      for (let frame = 0; frame < 120 / STEP && g.mode === 'running'; frame++) {
        if (frame % 30 === 0) playPowers(g);
        g.step();
        g.events.length = 0;
      }
      assert.ok(g.hp > 0 && g.last?.wave === wave, `${label} ended in ${g.mode}`);
      assert.ok(g.last.goal, `${label} failed ${g.last.challenge}`);
      assert.equal(award(profile, g), 2, label);
      assert.ok(stars(profile) >= 0);
      if (g.mode === 'perk') g.choose(strategy.perks[wave / 3 - 1]);
    }
    assert.equal(g.mode, 'won', map);
    for (const t of g.towers) if (t?.level === 3) mastered.add(t.spec);
  }
  assert.equal(wins(profile), 36);
  assert.deepEqual(profile.skills, researchOrder);
  assert.deepEqual(
    mastered,
    new Set(
      Object.values(specs)
        .flat()
        .map((s) => s.id),
    ),
  );
});
