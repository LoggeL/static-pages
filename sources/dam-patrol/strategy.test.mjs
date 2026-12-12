import test from 'node:test';
import assert from 'node:assert/strict';
import { Flood, forecast, maps, snapshot, fromSnapshot, predict, specs } from './src/river.mjs';
import {
  emptyProfile,
  readProfile,
  award,
  stars,
  wins,
  learn,
  reachable,
  research,
  slotKey,
} from './src/unlocks.mjs';
const skills = Object.keys(research);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' differs from ' + b);
function finish(g) {
  let ticks = 0;
  while (g.mode === 'running' && ticks++ < 10000) {
    g.step();
    close(g.injected, g.removed + g.leaked + g.water);
    g.events.length = 0;
  }
  assert.ok(ticks < 10000);
}
function credit(p, mapId, wave, goal = true, difficulty = 'normal') {
  return award(p, { mapId, difficulty, last: { wave, goal, leaked: 0 } });
}
test('first clears are unique per map and difficulty, replays can recover missed stars', () => {
  const p = emptyProfile();
  assert.equal(stars(p), 2);
  assert.equal(credit(p, 'valley', 1, false), 1);
  assert.equal(credit(p, 'valley', 1), 1);
  assert.equal(credit(p, 'valley', 1), 0);
  assert.equal(credit(p, 'valley', 1, true, 'expert'), 2);
  assert.equal(credit(p, 'canyon', 1), 2);
  assert.equal(stars(p), 8);
  assert.equal(wins(p), 3);
  assert.equal(award(p, { practice: true, last: { wave: 12, goal: true, leaked: 0 } }), 0);
  for (let i = 2; i <= 12; i++) assert.equal(credit(p, 'valley', i), 2);
  assert.equal(credit(p, 'valley', 13), 0);
  assert.deepEqual(readProfile(JSON.stringify(p)), p);
  assert.equal(p.records['valley:normal'].objectives, 4095);
});
test('skills require a connected path, allow either middle choice, and survive reload', () => {
  for (const id of ['bank', 'precision']) {
    const p = emptyProfile();
    assert.equal(learn(p, 'bank'), false);
    assert.equal(learn(p, 'mill'), true);
    assert.equal(learn(p, 'mill'), false);
    assert.equal(learn(p, id), false);
    for (let i = 1; i <= 6; i++) credit(p, 'valley', i);
    assert.equal(learn(p, 'dynamo'), false);
    assert.equal(learn(p, id), true);
    assert.equal(reachable(p, research.dynamo), true);
    assert.equal(learn(p, 'dynamo'), true);
    assert.equal(stars(p), 0);
    assert.deepEqual(readProfile(JSON.stringify(p)), p);
  }
  assert.deepEqual(readProfile('malformed'), emptyProfile());
  assert.deepEqual(readProfile('{"records":{},"skills":["mirror","unknown","bank"]}'), emptyProfile());
});
test('workshop shopping, priority, plan and branch survive a JSON save', () => {
  const g = new Flood('alpine', 'expert', skills);
  g.coins = 3000;
  for (const [id, kind] of Object.keys(specs).entries()) {
    assert.ok(g.build(id, kind));
    assert.ok(!g.upgrade(id, 'invalid'));
    assert.ok(g.upgrade(id, specs[kind][1].id));
    assert.ok(g.upgrade(id));
    assert.equal(g.towers[id].spec, specs[kind][1].id);
    assert.ok(g.prioritize(id, 'lower'));
  }
  g.plan = [
    { time: 2, route: 1 },
    { time: 5, route: 0 },
  ];
  g.wave = 9;
  g.refresh();
  const rec = JSON.parse(JSON.stringify(snapshot(g)));
  const n = fromSnapshot(rec, skills);
  assert.equal(slotKey(n), 'alpine:expert');
  assert.deepEqual(snapshot(n), rec);
  assert.equal(n.towers[0].spec, 'screen');
  assert.equal(n.towers[3].priority, 'lower');
  assert.ok(n.towers.every((t) => !t || t.zone.every((c) => n.cells.includes(c))));
  assert.equal(n.f.volume, forecast(9, 'alpine', 'expert').volume);
});
test('old saves keep wave and investment while upgraded towers get a valid first branch', () => {
  const g = fromSnapshot({
    hp: 61,
    wave: 8,
    route: 2,
    coins: 21,
    perfect: 2,
    saved: 199,
    bonuses: ['snow'],
    towers: [{ id: 2, kind: 'boiler', level: 2, spent: 170, total: 400 }],
  });
  assert.equal(g.wave, 8);
  assert.equal(g.mapId, 'valley');
  assert.equal(g.difficulty, 'normal');
  assert.equal(g.towers[2].spec, 'jets');
  assert.equal(g.towers[2].total, 400);
  assert.ok(g.sell(2));
  assert.equal(g.coins, 21 + 136);
  assert.ok(!g.build(2, 'mill'));
  assert.ok(!g.build(2, 'cistern'));
});
test('planner simulates scheduled gates without moving towers, consuming funds or leaking into the live game', () => {
  for (const mapId of Object.keys(maps)) {
    const g = new Flood(mapId, 'normal', skills, true);
    g.build(4, 'pump');
    g.build(3, 'grove');
    g.upgrade(3, 'orchard');
    g.upgrade(3);
    g.wave = 2;
    g.refresh();
    g.hp = 82;
    const before = JSON.stringify(snapshot(g));
    const plan = [
      { time: 3, route: 1 },
      { time: 8, route: 2 },
    ];
    const f = predict(g, 0, plan);
    assert.equal(JSON.stringify(snapshot(g)), before);
    assert.equal(g.mode, 'build');
    assert.ok(g.cells.every((c) => c.h === 0));
    g.plan = plan;
    g.start();
    finish(g);
    assert.equal(f.breach, g.mode === 'lost');
    if (!f.breach) {
      close(f.after, g.hp);
      close(f.leak, g.last.leaked);
      close(f.stopped, g.last.removed);
      assert.equal(f.goal, g.last.goal);
      assert.equal(g.last.report.turns, 2);
      assert.equal(g.route, 2);
    }
    close(f.leak + f.stopped, forecast(2, mapId).volume);
  }
});
test('preview distinguishes a real breach from damage offset by repairs', () => {
  const g = new Flood('valley', 'normal', ['crew']);
  g.hp = 44;
  g.build(3, 'pump');
  g.build(4, 'grove');
  const f = predict(g);
  assert.equal(f.breach, false);
  assert.equal(f.after, 49);
  g.start();
  finish(g);
  close(f.after, g.hp);
  const n = new Flood();
  n.hp = 30;
  const noDefense = predict(n);
  assert.equal(noDefense.breach, true);
  assert.equal(noDefense.after, 0);
  assert.equal(noDefense.goal, false);
  assert.ok(noDefense.stopped < 0.035);
  close(noDefense.leak + noDefense.stopped, forecast(1).volume);
});
test('echo, ice, a stationary drain and a moving twin all use the opposite fork correctly', () => {
  const g = new Flood('canyon', 'normal', ['echo', 'chill', 'mirror', 'wake']);
  g.start();
  const a = g.paths[1].cells[20],
    b = g.otherFork(a);
  assert.equal(b.p, 2);
  assert.ok(Math.abs(a.frac - b.frac) < 0.02);
  a.h = b.h = 2;
  g.injected = 4;
  assert.ok(g.slap(a.x, a.y));
  assert.equal(a.chill, 2.5);
  assert.equal(b.chill, 2.5);
  assert.ok(a.kick > 0 && b.kick > 0);
  assert.ok(g.cast(a.x, a.y));
  g.step();
  assert.equal(g.mirror, b);
  assert.equal(g.eddy.x, a.x);
  assert.ok(g.removed > 0.35);
  const c = g.paths[1].cells.at(-3);
  g.move(c.x, c.y);
  for (let i = 0; i < 60; i++) g.step();
  assert.equal(g.eddy.x, a.x);
  assert.ok(g.vortex.x > a.x);
  assert.equal(g.mirror.p, 2);
  close(g.injected, g.water + g.removed + g.leaked);
});
test('two thunder gate pulses, then only ordinary switching', () => {
  const g = new Flood('valley', 'normal', ['dynamo']);
  g.start();
  g.paths[0].cells.at(-1).h = 40;
  g.setRoute(1);
  close(g.removed, 14);
  g.setRoute(0);
  close(g.removed, 28);
  g.setRoute(2);
  close(g.removed, 28);
  assert.equal(g.wetTurns, 3);
});
test('emergency spillway and backwash protect the dam once', () => {
  const g = new Flood('valley', 'normal', ['spill', 'backwash']);
  g.start();
  for (let i = 0; i < 1300; i++) g.step();
  assert.equal(g.backwash, false);
  assert.equal(g.spill, 0);
  assert.equal(g.events.filter((e) => e.label === 'Backwash!').length, 1);
  finish(g);
  // The solver also clears the last thin film below 0.035 units.
  assert.ok(g.last.removed >= 8 && g.last.removed < 8.035);
  close(g.last.report.bonus, g.last.removed);
});
test('wave report counts sold towers, new placements, abilities and saved earnings', () => {
  const g = new Flood('valley', 'normal', ['precision', 'bank'], true);
  g.build(3, 'pump');
  g.build(4, 'grove');
  g.start();
  for (let i = 0; i < 590; i++) g.step();
  assert.ok(g.towers[3].total > 0);
  g.sell(3);
  g.build(3, 'pump');
  g.cast(887, 650);
  finish(g);
  const { report, removed, interest } = g.last;
  assert.equal(report.rows.length, 3);
  assert.ok(report.rows[0].sold);
  assert.equal(interest, 14);
  assert.ok(report.rows[0].stopped > 0);
  assert.ok(report.bonus > 0);
  assert.ok(report.rows.find((r) => r.kind === 'grove').earned > 0);
  close(report.rows.reduce((s, r) => s + r.stopped, 0) + report.bonus, removed);
  const n = fromSnapshot(JSON.parse(JSON.stringify(snapshot(g))), g.skills);
  assert.deepEqual(n.last, g.last);
});
test('replays end after one wave and cash spent while frozen counts against savings goals', () => {
  const g = new Flood();
  g.replay = true;
  g.build(3, 'pump');
  g.build(4, 'grove');
  g.start();
  finish(g);
  assert.equal(g.wave, 1);
  assert.equal(g.mode, 'replayed');
  assert.equal(g.last.goal, true);
  const h = new Flood();
  h.wave = 6;
  h.start();
  h.build(3, 'pump');
  h.build(4, 'grove');
  h.sell(4);
  assert.ok(h.coins >= 35);
  assert.equal(h.challenge.pass(h), false);
});

test('pending perk and victory survive closing the tab before making a choice', () => {
  for (const wave of [3, 6, 9, 12]) {
    const g = new Flood();
    g.wave = wave;
    g.hp = 10000;
    g.start();
    finish(g);
    assert.equal(g.mode, wave === 12 ? 'won' : 'perk');
    const n = fromSnapshot(JSON.parse(JSON.stringify(snapshot(g))));
    assert.equal(n.mode, g.mode);
    assert.equal(n.last.reward, g.last.reward);
    assert.equal(n.coins, g.coins);
    if (wave === 12) n.next();
    else n.choose({ 3: 'leaf', 6: 'pay', 9: 'reach' }[wave]);
    assert.equal(n.mode, 'build');
    assert.equal(n.wave, wave + 1);
  }
});
