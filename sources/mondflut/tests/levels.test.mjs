// node --test tests/levels.test.mjs
// Prüft die Geometrie aller Level mit echter Simulation und echten Wesen (ohne DOM, ohne Audio).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { LEVELS, SANDBOX } from '../src/game/levels.js';
import { createSession } from '../src/game/session.js';
import { DEFAULT_THEME } from '../src/config.js';
import { polar, angleOf, radiusOf } from '../src/sim/terrain.js';
import { buildLevel } from './levels.render.mjs';

const ALL = [...LEVELS, SANDBOX];
const GOAL_TYPES = ['garden', 'fire', 'cistern', 'harbor', 'lighthouse', 'vent', 'drinker', 'wyrm'];
const STANDING = ['house', 'fire', 'garden', 'vent', 'lighthouse'];
const FLOATING = ['boat', 'whale', 'duck'];
const deg = (a) => (a * 180) / Math.PI;

test('Angaben je Level sind vollständig', () => {
  assert.equal(LEVELS.length, 8);
  assert.equal(new Set(ALL.map((l) => l.id)).size, ALL.length);
  for (const level of ALL) {
    for (const key of ['id', 'name', 'tagline', 'hint']) assert.ok(level[key]?.length > 0, `${level.id}: ${key}`);
    assert.ok(level.intro.length >= 1, level.id);
    assert.ok(level.tools.every((t) => ['tide', 'cloud', 'frost'].includes(t)), level.id);
    assert.deepEqual(Object.keys(level.theme).sort(), Object.keys(DEFAULT_THEME).sort(), level.id);
    if (level !== SANDBOX) assert.ok(level.par > 0, level.id);
  }
  assert.deepEqual(SANDBOX.tools, ['tide', 'cloud', 'frost']);
});

// Gibt es von (x, y) aus einen Weg in den Himmel, der nie bergab führt? Dann kann Wasser dorthin fließen.
function pourable(terrain, x, y) {
  const seen = new Set();
  const stack = [[Math.round(x * 2), Math.round(y * 2)]];
  while (stack.length) {
    const [gx, gy] = stack.pop();
    const r = radiusOf(gx / 2, gy / 2);
    if (r >= 74) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const nx = gx + dx;
      const ny = gy + dy;
      const key = ny * 1000 + nx;
      if (seen.has(key)) continue;
      if (terrain.dist(nx / 2, ny / 2) < 0.4 || radiusOf(nx / 2, ny / 2) < r - 0.3) continue;
      seen.add(key);
      stack.push([nx, ny]);
    }
  }
  return false;
}

// Niedrigster Pegel, bei dem ein Körper mit Radius `size` schwimmend vom Start zum Hafenwinkel käme.
function passLevel(terrain, start, size, harborAngle) {
  for (let level = 36; level <= 66; level++) {
    const seen = new Set();
    const stack = [[Math.round(start.x), Math.round(start.y)]];
    while (stack.length) {
      const [x, y] = stack.pop();
      if (Math.abs(Math.atan2(Math.sin(angleOf(x, y) - harborAngle), Math.cos(angleOf(x, y) - harborAngle))) < 0.05) return level;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        const key = ny * 1000 + nx;
        if (seen.has(key) || radiusOf(nx, ny) > level || terrain.dist(nx, ny) < size * 0.8) continue;
        seen.add(key);
        stack.push([nx, ny]);
      }
    }
  }
  return Infinity;
}

for (const level of ALL) {
  test(`${level.id}: Gelände, Wasser und Wesen`, async (t) => {
    const initial = buildLevel(level);
    const { terrain } = initial;
    const session = createSession(level);
    const { sim, world } = session;
    const entities = world.entities;

    await t.test('Wassermenge 5000 bis 11000', () => {
      assert.ok(initial.count >= 5000 && initial.count <= 11000, `${initial.count} Partikel`);
    });

    await t.test('nichts steckt fest oder steht unter Wasser', () => {
      for (const e of entities) {
        const where = `${e.type} bei ${deg(e.angle).toFixed(0)}°`;
        const up = (h) => polar(e.angle, e.r + h);
        const wet = (p, r) => sim.countInCircle(p.x, p.y, r);
        if (STANDING.includes(e.type)) {
          assert.ok(terrain.dist(up(2).x, up(2).y) > 0.5, `${where} steckt im Gelände`);
          assert.ok(terrain.dist(up(3.5).x, up(3.5).y) > 0.5, `${where} steckt im Gelände`);
          assert.ok(terrain.dist(up(-1).x, up(-1).y) < 0.2, `${where} schwebt`);
          assert.ok(wet(up(2.2), 1.6) < 4, `${where} steht unter Wasser`);
        } else if (FLOATING.includes(e.type)) {
          assert.ok(terrain.dist(e.body.x, e.body.y) > e.body.r * 0.6, `${where} steckt im Gelände`);
          assert.ok(wet(e.body, e.body.r + 2) > 10, `${where} liegt auf dem Trockenen`);
        } else if (e.type === 'shard') {
          assert.ok(terrain.dist(e.x, e.y) > 1.5, `${where} steckt im Gelände`);
          assert.ok(wet(e, 2.4) < 2, `${where} ist schon nass`);
        } else if (e.type === 'drinker') {
          assert.ok(terrain.dist(e.body.x, e.body.y) > 0.5, `${where} steckt im Gelände`);
        } else if (e.type === 'wheel') {
          assert.ok(terrain.dist(e.x, e.y) > 2, `${where} steckt im Gelände`);
          assert.ok(wet(e, 3) < 4, `${where} steht unter Wasser`);
        } else if (e.type === 'cistern') {
          assert.equal(e.need, e.baseNeed, `${where}: Kreis zu klein für den Bedarf`);
        }
      }
    });

    await t.test('Wege zu den Zielen', () => {
      for (const e of entities) {
        const where = `${e.type} bei ${deg(e.angle).toFixed(0)}°`;
        if (['garden', 'fire', 'vent'].includes(e.type)) {
          const p = polar(e.angle, e.r + 2);
          assert.ok(pourable(terrain, p.x, p.y), `${where}: kein Wasser kommt hin`);
        } else if (e.type === 'cistern' || e.type === 'wheel') {
          assert.ok(pourable(terrain, e.x, e.y), `${where}: kein Wasser kommt hin`);
        } else if (e.type === 'harbor' && level !== SANDBOX) {
          const guest = entities.find((g) => g.type === e.accepts);
          const needed = passLevel(terrain, guest.body, guest.body.r, e.angle);
          assert.ok(needed <= 62, `${where}: ${e.accepts} kommt nicht durch (Pegel ${needed})`);
        }
      }
    });

    await t.test('Sternsplitter und Ziele', () => {
      if (level !== SANDBOX) assert.equal(world.shards().total, 3);
      const goals = entities.filter((e) => GOAL_TYPES.includes(e.type));
      assert.equal(goals.length === 0, level === SANDBOX);
    });

    await t.test('15 Sekunden Nichtstun erfüllen und zerstören nichts', () => {
      const bins = new Set();
      for (let p = 0; p < initial.sim.count; p++) {
        const b = Math.floor(deg(angleOf(initial.sim.x[p], initial.sim.y[p])) / 3);
        for (let k = -2; k <= 2; k++) bins.add(b + k);
      }
      for (let i = 0; i < 15 * 60; i++) session.step({ tx: 100, ty: 20, primary: false, secondary: false });
      assert.equal(world.shards().found, 0, 'Splitter von selbst eingesammelt');
      assert.ok(world.goals().every((g) => !g.done), 'Ziel von selbst erfüllt');
      assert.equal(world.failReason(), null);
      assert.ok(entities.every((e) => e.type !== 'house' || e.state !== 'drowned'), 'Haus geflutet');
      let outside = 0;
      for (let p = 0; p < sim.count; p++) if (!bins.has(Math.floor(deg(angleOf(sim.x[p], sim.y[p])) / 3))) outside++;
      // Der Wurm darf Gischt verspritzen, sonst bleibt jedes Meer in seiner Mulde.
      assert.ok(outside < (level.id === 'sonnenwurm' ? 600 : 80), `${outside} Partikel ausgelaufen`);
    });
  });
}
