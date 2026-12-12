import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Flood, STEP, drafts, forecast, types } from './src/river.mjs';
function step(g) {
  g.step();
  g.events.length = 0;
  const err = Math.abs(g.injected - g.removed - g.water - g.leaked);
  assert.ok(err < 1e-7, 'water balance drift ' + err);
  assert.ok(
    g.cells.every((c) => Number.isFinite(c.h) && c.h >= 0),
    'invalid water height',
  );
}
function play(g, actions) {
  assert.ok(g.start());
  const expected = g.f.volume;
  let i = 0;
  while (g.mode === 'running' && i < 7200) {
    if (actions) actions(g, i);
    step(g);
    i++;
  }
  assert.ok(i < 7200, 'wave stalled');
  if (g.mode !== 'lost') assert.ok(Math.abs(g.injected - expected) < 1e-6);
  return i;
}
test('a dry start, through both arms and into the dam', () => {
  const g = new Flood();
  play(g);
  assert.equal(g.wave, 2);
  assert.ok(Math.abs(100 - g.hp - forecast(1).volume) < 0.05);
  play(g);
  assert.equal(g.mode, 'lost');
  assert.equal(g.hp, 0);
});
test('reversible gate routes the front and preserves volume', () => {
  for (const route of [0, 1, 2]) {
    const g = new Flood();
    g.route = route;
    g.start();
    for (let i = 0; i < 240; i++) step(g);
    assert.equal(
      g.paths[1].cells.some((c) => c.h > 0.1),
      route !== 2,
    );
    assert.equal(
      g.paths[2].cells.some((c) => c.h > 0.1),
      route !== 1,
    );
    assert.ok(g.slap(415, 480));
    assert.ok(!g.slap(415, 480));
    g.route = (g.route + 1) % 3;
    for (let i = 0; i < 120; i++) step(g);
    assert.ok(g.cast(690, 226));
    assert.ok(!g.cast(690, 226));
    g.move(555, 580);
    for (let i = 0; i < 720; i++) step(g);
    assert.ok(!g.vortex && g.cool > 0 && g.removed > 0);
  }
});
test('charges, sells, caps levels and prevents purchases without coins', () => {
  const g = new Flood();
  assert.ok(g.build(3, 'pump'));
  assert.ok(!g.build(3, 'boiler'));
  assert.ok(g.upgrade(3));
  assert.ok(!g.upgrade(3));
  assert.equal(g.coins, 45);
  assert.ok(g.sell(3));
  assert.equal(g.coins, 133);
  assert.ok(!g.sell(3));
  g.coins = 500;
  assert.ok(g.build(3, 'frost'));
  assert.ok(g.upgrade(3));
  assert.ok(g.upgrade(3));
  assert.ok(!g.upgrade(3));
  assert.equal(g.towers[3].level, 3);
});
test('all four tower effects and mixed rain, slaps and gates conserve water', () => {
  for (let wave = 1; wave <= 14; wave++) {
    const g = new Flood();
    g.wave = wave;
    g.hp = 9000;
    g.coins = 1000;
    [3, 6, 9, 4].forEach((id, i) => assert.ok(g.build(id, Object.keys(types)[i])));
    play(g, (sim, i) => {
      if (i % 111 === 0) sim.route = (sim.route + 1) % 3;
      if (i % 256 === 48) sim.slap(510, 488);
      if (i === 320) sim.cast(776, 660);
      if (i === 404) sim.move(1110, 459);
    });
    assert.ok(g.removed > 0 && g.leaked >= 0);
  }
});
test('two central towers protect wave one', () => {
  const g = new Flood();
  g.build(3, 'pump');
  g.build(4, 'grove');
  play(g);
  assert.equal(g.perfect, 1);
  assert.ok(g.coins > 80);
  assert.equal(g.hp, 100);
});
test('twelve waves using earned gold, perk choices, then endless', () => {
  const g = new Flood();
  g.route = 1;
  const plan = [
    '0:pump',
    '3:grove',
    '3',
    '5:frost',
    '9:boiler',
    '9',
    '0',
    '5',
    '3',
    '9',
    '10:pump',
    '10',
    '10',
    '2:pump',
    '2',
    '2',
    '0',
    '1:boiler',
    '1',
    '1',
  ];
  let index = 0;
  for (let wave = 1; wave <= 12; wave++) {
    assert.equal(g.wave, wave);
    while (plan[index]) {
      const [id, k] = plan[index].split(':');
      if (!(k ? g.build(+id, k) : g.upgrade(+id))) break;
      index++;
    }
    play(g, (s) => {
      if (s.time > 4 && s.water > 24 && !s.cool) s.cast(1161, 458);
      if (s.vortex && s.water > 0) {
        const t = s.cells.reduce((a, b) =>
          a.h * (1 + 1 / (a.remain + 1)) >= b.h * (1 + 1 / (b.remain + 1)) ? a : b,
        );
        s.move(t.x, t.y);
      }
    });
    if (wave % 3 === 0 && wave < 12) {
      assert.equal(g.mode, 'perk');
      const key = ['leaf', 'whirl', 'reach'][wave / 3 - 1];
      assert.ok(drafts[wave / 3 - 1].includes(key));
      g.choose(key);
    }
    assert.notEqual(g.mode, 'lost');
  }
  assert.equal(g.mode, 'won');
  assert.ok(g.hp > 0);
  console.log('Finished with ' + Math.round(g.hp) + ' HP and ' + g.perfect + ' perfect waves.');
  g.next();
  assert.equal(g.wave, 13);
  assert.ok(g.f.volume > forecast(12).volume);
  assert.ok(g.start());
});
