import test from 'node:test';
import assert from 'node:assert/strict';
import { dist, fighters, simulate } from '../src/combat.js';
import { CREATURES as C, WAVES, TYPES, MODES, FIELD, STARS } from '../src/data.js';
import { fresh, buy, finish, advance, validSave } from '../src/game.js';

function setup(ids, { wave = 0, mode = 1, star = 2, relics = [], seed = 11 } = {}) {
  const s = fresh(seed, mode);
  s.wave = wave;
  s.level = 8;
  s.relics = [...relics];
  s.uid = ids.length;
  s.roster = ids.map((id, j) => ({ id, pos: [22, 24, 37, 39, 33, 26, 40, 25, 29][j], uid: j + 1, star }));
  return s;
}

test('Hexabstand berücksichtigt den Versatz und springt nie über den Rand', () => {
  const cells = Array.from({ length: FIELD }, (_, i) => i);
  const adjacent = (p) => cells.filter((q) => dist(p, q) === 1);
  assert.deepEqual(adjacent(0), [1, 7]);
  assert.deepEqual(adjacent(6), [5, 12, 13]);
  assert.deepEqual(adjacent(10), [3, 4, 9, 11, 17, 18]);
  assert.deepEqual(adjacent(17), [9, 10, 16, 18, 23, 24]);
  assert.deepEqual(adjacent(41), [34, 40]);
  for (const a of cells) {
    assert.equal(dist(a, a), 0);
    for (const b of cells) {
      assert.equal(dist(a, b), dist(b, a));
      for (const q of adjacent(a)) assert.ok(dist(q, b) <= dist(a, b) + 1);
    }
  }
});

test('Vorschau und erster Kampfzustand verwenden dieselben Sterne, Elemente, Rollen und Relikte', () => {
  const s = setup([0, 6, 2, 7, 1, 3, 9], { wave: 7, mode: 2, relics: [0, 1, 6, 9, 10] });
  const preview = fighters(s);
  assert.ok(preview.every((u) => u.face === (u.enemy ? -1 : 1)));
  const [fire, turtle, ox, otter] = preview;
  assert.equal(ox.max, Math.round(C[2].hp * STARS[2] * (1 + 0.35 + 0.18)));
  assert.equal(turtle.max, Math.round(C[6].hp * STARS[2] * (1 + 0.35 + 0.18)));
  assert.equal(otter.max, Math.round(C[7].hp * STARS[2] * 1.18));
  assert.equal(fire.atk, Math.round(C[0].atk * STARS[2] * (1 + 0.12 + 0.15)));
  assert.equal(fire.delay, Math.round(C[0].delay / (1 + 0.12 + 0.16)));
  for (const u of preview.filter((x) => !x.enemy)) {
    assert.equal(u.mana, 53);
    assert.equal(u.shield, Math.round(u.max * 0.25));
  }
  for (const u of preview.filter((x) => x.enemy)) {
    assert.equal(u.shield, 0);
    assert.equal(u.max, Math.round(C[u.id].hp * STARS[u.star] * (WAVES[s.wave].power * MODES[s.mode].mult)));
    assert.equal(u.delay, C[u.id].delay);
  }
  const r = simulate(s);
  assert.deepEqual(r.frames[0], { t: 0, units: preview });
  assert.deepEqual(r.frames.at(-1), { t: r.time, units: r.units });
  assert.notEqual(r.frames.at(-1).units[0], r.units[0]);
});

test('Nur verschiedene Arten auf dem Feld aktivieren Synergien', () => {
  const s = setup([0, 0, 2, 2, 5], { star: 1 });
  s.roster[4].pos = FIELD;
  const p = fighters(s).filter((u) => !u.enemy);
  assert.equal(p.length, 4);
  assert.equal(p[0].atk, C[0].atk);
  assert.equal(p[2].hp, C[2].hp);
  assert.ok(p.every((u) => u.shield === 0));
  s.roster[4].pos = 30;
  assert.equal(fighters(s)[2].max, Math.round(C[2].hp * 1.35));
});

test('Kampf und Wiederholung verändern weder den Spielstand noch die nächste Shopauswahl', () => {
  const s = fresh(11);
  buy(s, 2);
  const initial = structuredClone(s),
    a = simulate(s),
    b = simulate(s),
    fast = simulate(s, false);
  assert.deepEqual(a, b);
  assert.deepEqual(fast, { ...a, events: [], frames: [] });
  assert.deepEqual(s, initial);
  assert.ok(a.win);
  assert.ok(finish(s, a));
  assert.ok(finish(initial, fast));
  assert.ok(validSave(s));
  assert.ok(advance(s));
  assert.ok(advance(initial));
  assert.deepEqual(s, initial);
});

test('Normale Angriffe berücksichtigen die Reichweite und vor Rundung genau 25 % Typvorteil', () => {
  for (let id = 0; id < 24; id++) {
    const s = setup([id], { star: 1 });
    const r = simulate(s);
    const e = r.events.find((e) => e.type === 'damage' && e.a === 1);
    assert.ok(e, C[id].name + ' attacks');
    const foe = r.units.find((u) => u.uid === e.b);
    const strong = TYPES[C[id].element].strong === C[foe.id].element;
    assert.equal(e.strong, strong);
    assert.equal(e.value, Math.round(C[id].atk * (strong ? 1.25 : 1)));
    const shot = r.events.find((x) => x.type === 'attack' && x.a === 1);
    assert.equal(shot.t + shot.duration, e.t);
    const frame = r.frames[shot.t / 50].units;
    assert.ok(dist(frame[0].pos, frame.find((u) => u.uid === shot.b).pos) <= frame[0].range);
  }
});

test('Sonnenherz belebt genau ein eigenes Monster wieder', () => {
  const s = setup([0, 1, 2], { star: 1, wave: 14, relics: [8] });
  const r = simulate(s);
  const revives = r.events.filter((e) => e.type === 'revive');
  assert.equal(revives.length, 1);
  const [{ t, a, value }] = revives;
  const unit = r.units.find((x) => x.uid === a);
  assert.ok(!unit.enemy);
  assert.equal(value, Math.round(unit.max * 0.55));
  assert.deepEqual(
    r.events.filter((e) => e.type === 'death' && e.t === t && e.a === a),
    [{ t, type: 'death', a }]
  );
  assert.equal(r.events.filter((e) => e.type === 'death' && e.a === a).length, 2);
  s.relics = [];
  assert.ok(!simulate(s).events.some((e) => e.type === 'revive'));
});

test('Alle 30 Fähigkeiten der Kampagne, eindeutige Feldbelegung und konsistente Kampfstatistik', () => {
  const teams = [
    [0, 1, 2, 3, 4, 5],
    [6, 7, 8, 9, 10, 11],
    [12, 13, 14, 15, 16, 17],
    [18, 19, 20, 21, 22, 23],
    [7, 14, 16, 23, 9, 18],
    [0, 2, 1, 7, 3, 5, 21, 6],
  ];
  const powers = new Set(),
    jumps = new Set(),
    revives = new Set(),
    effects = new Set();
  for (let wave = 0; wave < WAVES.length; wave++) {
    const weak = fresh(11);
    weak.wave = wave;
    const cases = [weak, ...teams.map((ids) => setup(ids, { wave, relics: [1, 8] }))];
    for (const s of cases) {
      const r = simulate(s),
        byUid = new Map(r.units.map((u) => [u.uid, u]));
      assert.ok(r.time > 0 && r.time < 45000);
      assert.equal(r.time, (r.frames.length - 1) * 50);
      assert.ok(!r.units.some((u) => u.hp > 0 && u.enemy === r.win));
      let damage = 0,
        absorbed = 0,
        healed = 0,
        missing = 0,
        restored = 0;
      for (const u of r.units) {
        damage += u.damage;
        absorbed += u.blocked + u.taken;
        healed += u.healing;
        missing += u.max - u.hp;
        restored += u.taken;
      }
      assert.equal(absorbed, damage);
      let prev = -1;
      for (const e of r.events) {
        assert.ok(e.t >= prev && e.t <= r.time);
        prev = e.t;
        const caster = byUid.get(e.a);
        assert.ok(caster);
        effects.add(e.type);
        if (e.type === 'attack') {
          assert.ok(e.duration > 0 && e.duration % 50 === 0);
          assert.ok(byUid.has(e.b));
        }
        if (e.type === 'move') {
          if (e.jump) jumps.add(caster.id);
          else assert.equal(dist(e.from, e.to), 1);
          assert.equal(r.frames[e.t / 50].units.find((u) => u.uid === e.a).pos, e.to);
        }
        if (e.type === 'revive') {
          healed += e.value;
          revives.add(caster.id);
        }
        if (['heal', 'damage', 'shield'].includes(e.type)) {
          if (e.spell) powers.add(caster.id);
          assert.ok(e.value > 0 && Number.isInteger(e.value));
          assert.equal(caster.enemy !== byUid.get(e.b).enemy, e.type === 'damage');
        }
      }
      assert.equal(restored, missing + healed);
      for (const frame of r.frames) {
        const occupied = new Set();
        for (const u of frame.units) {
          assert.ok(Math.abs(u.face) === 1);
          assert.ok(u.hp >= 0 && u.hp <= u.max && u.shield >= 0 && u.mana >= 0 && u.mana <= 100);
          if (!u.hp) continue;
          assert.ok(u.pos >= 0 && u.pos < FIELD && !occupied.has(u.pos));
          occupied.add(u.pos);
        }
      }
    }
  }
  assert.deepEqual(powers, new Set(C.slice(0, 30).map((c) => c.id)));
  assert.deepEqual(jumps, new Set([10, 28]));
  assert.ok(revives.size > 1);
  for (const key of ['heal', 'damage', 'stun', 'death', 'revive', 'shield', 'attack', 'move'])
    assert.ok(effects.has(key));
});

test('Ein leeres Feld verliert sofort', () => {
  const s = setup([]),
    r = simulate(s);
  assert.equal(r.time, 0);
  assert.equal(r.win, false);
  assert.deepEqual(r.events, []);
  assert.deepEqual(r.frames, [{ t: 0, units: fighters(s) }]);
});

test('Wurzelkönig heilt sich, Aschmähne wird schneller und Astravor erhält genau einen Schild', () => {
  const team = [0, 1, 2, 3, 4, 5],
    relics = [1, 8];
  const forest = simulate(setup(team, { wave: 4, relics }));
  const king = forest.units.find((u) => u.id === 24);
  assert.ok(forest.events.some((e) => e.a === king.uid && e.type === 'heal' && e.b === king.uid));
  assert.ok(forest.events.some((e) => e.type === 'stun' && e.a > 0));
  const volcano = simulate(setup(team, { wave: 9, relics }));
  const lion = volcano.units.find((u) => u.id === 25);
  assert.ok(volcano.events.some((e) => e.a === lion.uid && e.dot));
  const injured = simulate(setup(team, { wave: 9, relics, star: 3 }));
  assert.ok(
    injured.frames.some((f) =>
      f.units.some((u) => u.id === 25 && u.hp > 0 && u.hp < u.max / 2 && u.delay < C[25].delay)
    )
  );
  const sky = simulate(setup(team, { wave: 14, star: 3, relics: [0, 1, 6, 9, 10] }));
  const dragon = sky.units.find((u) => u.id === 26);
  const wards = sky.events.filter((e) => e.type === 'shield' && e.a === dragon.uid);
  assert.equal(wards.length, 1);
  const caster = sky.frames[wards[0].t / 50].units.find((u) => u.id === 26);
  assert.ok(caster.hp < caster.max / 2);
  assert.equal(wards[0].value, Math.round(caster.max * 0.23));
  assert.equal(sky.win, true);
});
