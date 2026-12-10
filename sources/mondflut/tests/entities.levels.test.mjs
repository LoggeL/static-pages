// Wesen mit echter Simulation in den echten Leveln (stumm, ohne DOM): node --test tests/entities.levels.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/game/session.js';
import { LEVELS, SANDBOX } from '../src/game/levels.js';
import { polar, angleOf, radiusOf } from '../src/sim/terrain.js';

const IDLE = { tx: 100, ty: 18, primary: false, secondary: false };
const DEG = Math.PI / 180;

function run(s, seconds, control = IDLE) {
  for (let i = 0; i < seconds * 60; i++) s.step(typeof control === 'function' ? control() : control);
}

function start(level) {
  const events = [];
  const s = createSession(level, { emit: (name) => events.push(name) });
  return { s, events, of: (type) => s.world.entities.filter((e) => e.type === type) };
}

// Mond über ein Ziel stellen und aus der Wolke regnen, bis done() wahr ist; gibt die Regendauer zurück.
function rainOn(s, entity, done, maxSeconds = 12) {
  const m = s.moon;
  if (!m.tools.includes('cloud')) m.tools = [...m.tools, 'cloud'];
  m.tool = 'cloud';
  const above = () => polar(angleOf(entity.x, entity.y), Math.min(82, radiusOf(entity.x, entity.y) + 13));
  m.cloud = 1400;
  run(s, 1, () => ({ tx: above().x, ty: above().y, primary: false, secondary: false }));
  let t = 0;
  while (!done() && t < maxSeconds) {
    const p = above();
    s.step({ tx: p.x, ty: p.y, primary: false, secondary: true });
    if (m.cloud <= 0) m.cloud = 1400;
    t += 1 / 60;
  }
  return t;
}

for (const level of [...LEVELS, SANDBOX]) {
  test(`${level.id}: ohne Eingabe erledigt, verliert und sammelt sich nichts von selbst`, () => {
    const { s, events, of } = start(level);
    run(s, 25);
    assert.equal(s.world.failReason(), null);
    assert.equal(s.world.shards().found, 0, 'Sternsplitter');
    for (const g of s.world.goals()) assert.equal(g.done, false, g.label);
    for (const d of of('drinker')) assert.equal(d.done, false, 'Durstling von selbst geplatzt');
    for (const w of of('wyrm')) assert.equal(w.hp, w.hpMax, 'Wurm verletzt sich selbst');
    for (const w of of('wheel')) assert.equal(w.charge, 0, 'Wasserrad lädt von selbst');
    assert.ok(!events.includes('drown') && !events.includes('burst'));
  });
}

test('Regen erfüllt Garten, Brand und Lavaschlot in wenigen Sekunden', () => {
  for (const [index, type] of [[0, 'garden'], [2, 'fire'], [6, 'vent']]) {
    const { s, of } = start(LEVELS[index]);
    const target = of(type)[0];
    const seconds = rainOn(s, target, () => target.done);
    assert.ok(target.done, `${type}: ${target.progress.toFixed(2)}`);
    assert.ok(seconds < 6, `${type} brauchte ${seconds.toFixed(1)} s`);
  }
});

test('Platzregen lässt Durstlinge zerplatzen', () => {
  const { s, of, events } = start(LEVELS[6]);
  const d = of('drinker')[0];
  rainOn(s, d, () => d.done, 6);
  assert.ok(d.done && events.includes('burst'));
});

test('Boot und Wal legen im Hafen an', () => {
  for (const [index, type] of [[3, 'boat'], [5, 'whale']]) {
    const { s, of, events } = start(LEVELS[index]);
    const guest = of(type)[0];
    const harbor = of('harbor')[0];
    const p = polar(harbor.angle, harbor.level);
    s.sim.removeInCircle(p.x, p.y, guest.body.r);
    Object.assign(guest.body, { x: p.x, y: p.y, vx: 0, vy: 0 });
    run(s, 4);
    assert.ok(harbor.done, `${type} nicht angekommen`);
    assert.ok(events.includes('arrive') && s.world.isWon());
  }
});

test('Sonnenwurm: mit Regen besiegbar, aber kein Spaziergang', () => {
  const { s, of, events } = start(LEVELS[7]);
  const w = of('wyrm')[0];
  const m = s.moon;
  m.tool = 'cloud';
  let t = 0;
  let fetching = true;
  while (!w.done && !s.world.failReason() && t < 150) {
    const head = w.segments[0];
    let control;
    if (fetching) {
      const basin = [-30, 90, 210].map((d) => d * DEG).sort((a, b) => Math.cos(b - w.headAngle) - Math.cos(a - w.headAngle))[0];
      const q = polar(basin, 42);
      control = { tx: q.x, ty: q.y, primary: true, secondary: false };
      if (m.cloud >= 1000) fetching = false;
    } else {
      const q = polar(angleOf(head.x, head.y) + (w.dir * 9) / radiusOf(head.x, head.y), Math.min(82, radiusOf(head.x, head.y) + 10));
      control = { tx: q.x, ty: q.y, primary: false, secondary: Math.hypot(m.x - q.x, m.y - q.y) < 8 };
      if (m.cloud <= 0) fetching = true;
    }
    s.step(control);
    t += 1 / 60;
  }
  assert.ok(w.done, `nach ${t.toFixed(0)} s noch ${w.hp.toFixed(0)} HP, ${s.world.failReason()}`);
  assert.ok(t > 25, `zu leicht: ${t.toFixed(1)} s`);
  assert.ok(events.includes('hit') && events.includes('defeated'));
});
