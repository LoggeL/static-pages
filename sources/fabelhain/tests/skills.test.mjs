import test from 'node:test';
import assert from 'node:assert/strict';
import { CREATURES as C, FIELD, STARS, WIDTH, training, waveAt } from '../src/data.js';
import { fresh } from '../src/game.js';
import { ITEMS } from '../src/gear.js';
import { dist, fighters, inspectFighter, simulate } from '../src/combat.js';
import { bossPhases, phaseNames, skillText } from '../src/skills.js';

function bossParty(wave, stars, seed = 11) {
  const s = fresh(seed);
  s.wave = wave;
  s.level = 8;
  s.relics = [0, 1, 6, 9, 10, 5];
  s.roster = [13, 15, 14, 7, 21, 6, 17, 0].slice(0, wave === 4 ? 5 : 8).map((id, j) => ({
    id,
    uid: j + 1,
    star: stars,
    pos: [22, 24, 37, 39, 33, 26, 40, 25][j],
    gear: [],
  }));
  s.uid = s.roster.length;
  return s;
}

test('Beschreibungen für alle Fähigkeiten enthalten echte Zahlen und keine Formatierung', () => {
  assert.equal(C.length, 33);
  for (const c of C) {
    for (const input of [c, c.id, { id: c.id, star: 3 }, inspectFighter(fresh(1), { id: c.id, star: 2 })]) {
      const description = skillText(input);
      assert.match(description, /\d/);
      assert.doesNotMatch(description, /NaN|undefined|Infinity|<|>|\[object/);
      assert.ok(description.length < 170);
    }
    assert.equal(bossPhases(c.id).length, c.boss ? 3 : 0);
    assert.equal(phaseNames(c.id).length, c.boss ? 3 : 0);
    if (c.boss) assert.equal(new Set(bossPhases(c.id)).size, 3);
  }
  assert.equal(skillText(null), '');
  assert.equal(skillText({ id: 9000 }), '');
  assert.ok(
    skillText({ id: 0, star: 3 }).includes(String(Math.round(Math.round(C[0].atk * STARS[3]) * 1.65)))
  );
});

test('Vorschau berücksichtigt alle neun Ausrüstungswerte und lässt Bank und Spielstand unverändert', () => {
  const s = fresh(4711);
  s.roster[0].gear = [9, 11, 23];
  s.roster[1].gear = [12, 17, 24];
  s.roster[2].gear = [4, 5, 26];
  const initial = structuredClone(s);
  const r = fighters(s),
    [a, b, c] = r;
  assert.equal(a.atk, Math.round(C[0].atk * 1.27));
  assert.equal(a.delay, Math.round(C[0].delay / 1.12));
  assert.equal(a.crit, 16);
  assert.equal(a.drain, 12);
  assert.equal(a.energy, 29);
  assert.equal(b.hp, Math.round(C[2].hp * 1.36));
  assert.equal(b.shield, Math.round(b.max * 0.38));
  assert.equal(b.support, 1.45);
  assert.ok(skillText(b).includes(String(Math.round(b.max * 0.19 * 1.45))));
  assert.equal(c.skill, 1.2);
  assert.equal(c.mana, 73);
  assert.equal(c.energy, 28);
  assert.deepEqual(inspectFighter(s, s.roster[0]), a);
  const bench = inspectFighter(s, { id: 6, gear: [0], star: 2 });
  assert.ok(bench.uid > 0);
  assert.equal(bench.pos, FIELD);
  assert.equal(bench.atk, Math.round(C[6].atk * STARS[2] * 1.1));
  assert.deepEqual(inspectFighter(s, waveAt(0).foes[0]), r[3]);
  const replay = simulate(s);
  assert.deepEqual(replay.frames[0].units, r);
  assert.deepEqual(initial, s);
  const first = replay.events.find((e) => e.a === a.uid && e.type === 'attack');
  const firstUnit = replay.frames[first.t / 50].units[0];
  assert.ok(firstUnit.mana >= a.mana + a.energy);
  for (const item of ITEMS) {
    const base = inspectFighter(s, { id: 0, gear: [] });
    const equip = inspectFighter(s, { id: 0, gear: [item.id] });
    assert.notDeepEqual(base, equip, item.name);
  }
});

test('Ausrüstung, Synergien, Relikte und Training wirken zusammen und begrenzen Mana und kritische Treffer', () => {
  const s = bossParty(19, 3);
  s.training = 15;
  s.relics = [1, 5, 11];
  s.roster = [0, 3, 10, 11, 13, 20, 1, 7].map((id, i) => ({
    id,
    pos: 21 + i,
    star: 3,
    uid: i + 1,
    gear: [],
  }));
  s.roster[0].gear = [9, 9, 11];
  s.roster[6].gear = [26, 26, 24];
  const [a, ...rest] = fighters(s);
  assert.equal(a.crit, 100);
  assert.equal(a.drain, 28);
  assert.equal(a.max, Math.round(C[0].hp * STARS[3] * (1 + training(s) / 100)));
  assert.equal(a.atk, Math.round(C[0].atk * STARS[3] * (1 + training(s) / 100) * 1.41));
  const caster = rest[5];
  assert.equal(caster.mana, 100);
  assert.equal(caster.energy, 23 + 10 + 10);
  assert.equal(caster.skill, 1.28 * 1.45);
  assert.equal(caster.support, caster.skill);
  for (const u of rest.filter((u) => u.enemy)) {
    assert.equal(u.crit, 0);
    assert.equal(u.drain, 0);
    assert.equal(u.skill, 1);
    assert.equal(u.max, Math.round(C[u.id].hp * STARS[u.star] * waveAt(s.wave).power));
  }
});

test('Kampfstatistik trennt Grundschaden, Fähigkeiten, Schilde und Manazauber', () => {
  const s = bossParty(14, 3);
  s.roster[1].gear = [8, 17, 4];
  s.roster[5].gear = [1, 21, 25];
  const r = simulate(s);
  assert.ok(r.units.some((u) => u.skillDamage > 0));
  assert.ok(r.events.some((e) => e.type === 'shield'));
  for (const u of r.units) {
    const start = r.frames[0].units.find((x) => x.uid === u.uid);
    const all = r.events.filter((e) => e.a === u.uid);
    const sum = (type, spellOnly = false) =>
      all.filter((e) => e.type === type && (!spellOnly || e.spell)).reduce((n, e) => n + e.value, 0);
    assert.equal(u.damage, sum('damage'));
    assert.equal(u.skillDamage, sum('damage', true));
    assert.equal(u.healing, sum('heal'));
    assert.equal(u.shielding, start.shield + sum('shield'));
    assert.equal(u.casts, all.filter((e) => e.type === 'attack' && e.spell).length);
  }
});

test('Jeder Boss wechselt zweimal die Phase, warnt vor Einschlägen und verursacht echten Flächenschaden', () => {
  const kinds = new Set(),
    bosses = new Set(),
    casts = new Set();
  for (const wave of [4, 9, 14, 19, 24, 29]) {
    const reached = new Set(),
      hit = new Set();
    for (const stars of [1, 2, 3]) {
      const s = bossParty(wave, stars);
      const r = simulate(s);
      assert.deepEqual(simulate(s, false), { ...r, events: [], frames: [] });
      const boss = r.units.find((u) => u.phase);
      const id = boss.id;
      bosses.add(id);
      const warnings = new Map(),
        impacts = new Map();
      let previous = 1;
      for (const e of r.events) {
        if (e.a !== boss.uid) continue;
        if (e.type === 'attack' && e.spell) casts.add(id);
        if (e.type === 'phase') {
          assert.equal(e.phase, previous + 1);
          assert.equal(e.name, phaseNames(id)[e.phase - 1]);
          assert.equal(e.duration, 1100);
          reached.add(e.phase);
          previous = e.phase;
        }
        if (e.type === 'hazard') {
          assert.ok(!warnings.has(e.group) && e.group > 0);
          assert.ok(e.duration >= 900 && e.duration <= 1400);
          assert.ok(e.cells.length > 0 && e.cells.every((p) => Number.isInteger(p) && p >= 0 && p < FIELD));
          assert.equal(e.cells.length, new Set(e.cells).size);
          assert.equal(e.phase, previous);
          kinds.add(e.kind);
          warnings.set(e.group, e);
          if (e.kind === 'roots') assert.ok(e.cells.every((p) => dist(p, e.origin) <= 1));
          if (e.kind === 'fire') assert.equal(new Set(e.cells.map((p) => p % WIDTH)).size, e.phase);
          if (e.kind === 'stars') assert.ok(e.cells.length <= e.phase + 1);
          if (e.kind === 'tide')
            assert.equal(new Set(e.cells.map((p) => Math.floor(p / WIDTH))).size, e.phase === 3 ? 2 : 1);
          if (e.kind === 'storm') {
            assert.ok(e.cells.length <= 2 * e.phase);
            for (let j = 1; j < e.cells.length; j++) assert.ok(dist(e.cells[j], e.cells[j - 1]) <= 2);
          }
          if (e.kind === 'quake')
            assert.ok(
              e.cells.every((p) =>
                e.phase === 3 ? [1, 2].includes(dist(p, e.origin)) : dist(p, e.origin) === e.phase
              )
            );
        }
        if (e.type === 'impact') {
          const w = warnings.get(e.group);
          assert.equal(e.t, w.t + w.duration);
          assert.equal(e.duration, w.linger);
          assert.deepEqual(e.cells, w.cells);
          assert.equal(e.kind, w.kind);
          impacts.set(e.group, e);
        }
        if (e.type === 'damage' && e.group) {
          const impact = impacts.get(e.group);
          assert.ok(e.spell && e.value > 0);
          assert.equal(e.t, impact.t + (e.dot ? 600 : 0));
          const u = r.frames[e.t / 50].units.find((x) => x.uid === e.b);
          const step = r.events.find((x) => x.type === 'move' && x.a === u.uid && x.t === e.t);
          assert.ok(impact.cells.includes(u.pos) || impact.cells.includes(step?.from));
          hit.add(e.dot ? 'after' : 'direct');
        }
      }
      for (const [key, e] of warnings) if (e.t + e.duration <= r.time) assert.ok(impacts.has(key));
    }
    assert.deepEqual(reached, new Set([2, 3]), 'Welle ' + (wave + 1));
    assert.deepEqual(hit, new Set(['direct', 'after']), 'Welle ' + (wave + 1));
  }
  assert.deepEqual(bosses, new Set([24, 25, 26, 30, 31, 32]));
  assert.deepEqual(kinds, new Set(['roots', 'fire', 'stars', 'tide', 'storm', 'quake']));
  assert.deepEqual(casts, bosses);
});
