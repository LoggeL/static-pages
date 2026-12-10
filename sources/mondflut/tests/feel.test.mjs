// Spielgefühl mit ungenauer Hand, in den echten Leveln (stumm, ohne DOM): node --test tests/feel.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSession } from '../src/game/session.js';
import { LEVELS } from '../src/game/levels.js';
import { polar } from '../src/sim/terrain.js';

const DEG = Math.PI / 180;

// Mond an eine Stelle setzen und `seconds` lang den Zeiger von dort nach `to` führen.
function hold(s, seconds, from, to = from, primary = true) {
  const steps = Math.round(seconds * 60);
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    s.step({ tx: from.x + (to.x - from.x) * f, ty: from.y + (to.y - from.y) * f, primary, secondary: false });
  }
}

function at(level, deg, r) {
  const s = createSession(level);
  const p = polar(deg * DEG, r);
  Object.assign(s.moon, { x: p.x, y: p.y });
  return { s, p, ball: () => s.sim.countInCircle(s.moon.x, s.moon.y, 15) };
}

test('Auch 20 Zellen über dem Meer gehalten kommt eine Kugel hoch', () => {
  for (const [index, deg, sea] of [[0, 100, 45.8], [2, 100, 45.5], [4, 90, 41.5], [5, 60, 40.5]]) {
    const { s, p, ball } = at(LEVELS[index], deg, sea + 20);
    hold(s, 3, p);
    assert.ok(ball() >= 500, `${LEVELS[index].id}: nur ${ball()} Partikel`);
  }
});

test('Ein hastiger gerader Mausstrich verliert die Kugel nicht', () => {
  // vom Meer unten quer über den Planeten zum Ziel, in einer Sekunde
  for (const [index, from, to, r] of [[4, 90, -90, 64], [0, 100, -39, 60], [6, 90, -57, 62]]) {
    const { s, p, ball } = at(LEVELS[index], from, 46);
    hold(s, 2.5, p);
    const goal = polar(to * DEG, r);
    hold(s, 1, p, goal);
    hold(s, 1.5, goal);
    assert.ok(ball() >= 600, `${LEVELS[index].id} nach ${to}°: nur ${ball()} Partikel`);
  }
});

test('Boot und Wal auf dem Trockenen bitten sichtbar um Wasser', () => {
  for (const [index, type, deg] of [[3, 'boat', -52], [5, 'whale', -33]]) {
    const s = createSession(LEVELS[index]);
    const guest = s.world.entities.find((e) => e.type === type);
    const harbor = () => s.world.goals().find((g) => g.key.startsWith('harbor')).detail;
    assert.equal(harbor(), 'unterwegs');
    const p = polar(deg * DEG, s.terrain.surfaceR(deg * DEG) + guest.body.r);
    s.sim.removeInCircle(p.x, p.y, guest.body.r + 1);
    Object.assign(guest.body, { x: p.x, y: p.y, vx: 0, vy: 0 });
    for (let i = 0; i < 120; i++) s.step({ tx: 100, ty: 18, primary: false, secondary: false });
    assert.ok(guest.stranded);
    assert.equal(harbor(), 'braucht Wasser');
  }
});

test('Zisterne zählt gefrorenes Wasser mit', () => {
  const s = createSession(LEVELS[4]);
  const c = s.world.entities.find((e) => e.type === 'cistern');
  s.sim.addWater(c.x, c.y, 0, 0, 400, 4);
  s.sim.freeze(c.x, c.y, c.radius);
  s.step({ tx: 100, ty: 18, primary: false, secondary: false });
  assert.ok(c.count >= c.need, `${c.count} von ${c.need}`);
});
