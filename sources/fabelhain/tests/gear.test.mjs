import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/game.js';
import {
  ITEMS,
  BAG_LIMIT,
  GEAR_SLOTS,
  recipe,
  gearStats,
  bonusText,
  equip,
  unequip,
  combine,
  dismantle,
} from '../src/gear.js';

function setup(bag, gear = []) {
  return {
    phase: 'prep',
    bag: [...bag],
    seed: 3462,
    gold: 4,
    wave: 11,
    roster: [
      { uid: 3, pos: 25, gear: [...gear] },
      { uid: 2, pos: 42 },
    ],
  };
}

function contents(s) {
  return [...s.bag, ...s.roster.flatMap((u) => u.gear || [])]
    .flatMap((id) => ITEMS[id].parts || [id])
    .sort((a, b) => a - b);
}

const fields = ['hp', 'atk', 'speed', 'skill', 'shield', 'crit', 'drain', 'mana', 'energy'];

test('Schmiede: vollständiger Katalog und alle 21 ungeordneten Rezepte samt Doppelrezepten', () => {
  assert.equal(ITEMS.length, 27);
  assert.equal(new Set(ITEMS.map((item) => item.name)).size, ITEMS.length);
  for (const [index, item] of ITEMS.entries()) {
    assert.equal(item.id, index);
    assert.ok(item.name.length > 1);
    assert.equal(item.desc, bonusText(item.stats));
    assert.ok(item.desc.includes('+'));
    for (const [field, n] of Object.entries(item.stats)) {
      assert.ok(fields.includes(field), field);
      assert.ok(Number.isInteger(n) && n > 0);
    }
    if (item.id < 6) assert.equal(item.parts, null);
  }
  let next = 6;
  for (let a = 0; a < 6; a++) {
    for (let b = a; b < 6; b++) {
      assert.equal(recipe(a, b), next);
      assert.equal(recipe(b, a), next);
      assert.deepEqual(ITEMS[next++].parts, [a, b]);
    }
  }
  assert.equal(next, ITEMS.length);
  for (const n of [-1, 0.1, null, false, NaN, Infinity, '0', 6, 26, 27, undefined]) {
    assert.equal(recipe(n, 2), -1);
    assert.equal(recipe(0, n), -1);
  }
});

test('Zwei unterschiedliche Plätze sind nötig, auch bei derselben Komponente', () => {
  for (let a = 0; a < 6; a++) {
    for (let b = 0; b < 6; b++) {
      for (const [first, second] of [
        [1, 3],
        [3, 1],
      ]) {
        const s = setup([21, a, 16, b, 15]);
        const before = contents(s);
        assert.equal(combine(s, first, first), false);
        const result = combine(s, first, second);
        const index = first > second ? first - 1 : first;
        assert.deepEqual(result, { kind: 'combine', id: recipe(a, b), index });
        assert.equal(s.bag[index], result.id);
        assert.deepEqual(
          s.bag.filter((_, i) => i !== index),
          [21, 16, 15]
        );
        assert.deepEqual(contents(s), before);
        const split = dismantle(s, index);
        assert.deepEqual(split.parts, [Math.min(a, b), Math.max(a, b)]);
        assert.deepEqual(s.bag.slice(index, index + 2), split.parts);
        assert.deepEqual(contents(s), before);
      }
    }
  }
});

test('Feld und Bank dürfen drei Gegenstände tragen, leere Positionen erzeugen keine Löcher', () => {
  for (const uid of [3, 2]) {
    const s = setup([0, 5, 4, 0]);
    const wearer = s.roster.find((u) => u.uid === uid);
    const before = contents(s);
    assert.deepEqual(equip(s, uid, 0, 2), { kind: 'equip', id: 0, uid, slot: 0 });
    assert.deepEqual(equip(s, uid, 0), { kind: 'equip', id: 5, uid, slot: 1 });
    assert.deepEqual(equip(s, uid, 0), { kind: 'equip', id: 4, uid, slot: 2 });
    assert.equal(equip(s, uid, 0), false);
    assert.deepEqual(wearer.gear, [0, 5, 4]);
    assert.deepEqual(unequip(s, uid, 1), { kind: 'unequip', id: 5, uid, index: 1 });
    assert.deepEqual(wearer.gear, [0, 4]);
    assert.deepEqual(s.bag, [0, 5]);
    assert.deepEqual(contents(s), before);
    assert.equal(s.seed, 3462);
    assert.equal(s.gold, 4);
  }
});

test('Direktes Auflegen auf ein belegtes Feld kombiniert passende Komponenten oder tauscht verlustfrei', () => {
  for (let previous = 0; previous < ITEMS.length; previous++) {
    for (let incoming = 0; incoming < ITEMS.length; incoming++) {
      const s = setup([17, incoming, 24], [13, previous, 22]);
      const before = contents(s);
      const result = equip(s, 3, 1, 1);
      const expected = recipe(previous, incoming);
      if (expected !== -1) {
        assert.deepEqual(result, { kind: 'combine', id: expected, uid: 3, slot: 1 });
        assert.deepEqual(s.bag, [17, 24]);
        assert.deepEqual(s.roster[0].gear, [13, expected, 22]);
      } else {
        if (previous === incoming) assert.equal(result, false);
        else assert.deepEqual(result, { kind: 'swap', id: incoming, uid: 3, slot: 1, returned: previous });
        assert.deepEqual(s.bag, [17, previous, 24]);
        assert.deepEqual(s.roster[0].gear, [13, incoming, 22]);
      }
      assert.equal(s.roster[0].gear.length, GEAR_SLOTS);
      assert.deepEqual(contents(s), before);
    }
  }
});

test('Die Kaufgrenze blockiert weder das Ablegen noch das Zerlegen', () => {
  const s = setup(Array(BAG_LIMIT).fill(13), [26, 1, 2]);
  const before = contents(s);
  const a = unequip(s, 3, 0);
  assert.equal(a.index, BAG_LIMIT);
  assert.equal(dismantle(s, a.index).id, 5);
  assert.equal(s.bag.length, BAG_LIMIT + 2);
  assert.deepEqual(contents(s), before);
});

test('Fehler und Zugriffe außerhalb der Vorbereitung ändern weder Inventar noch Spielstand', () => {
  const calls = [
    (s) => equip(s, 3, 0),
    (s) => unequip(s, 3, 0),
    (s) => combine(s, 0, 1),
    (s) => dismantle(s, 2),
  ];
  for (const phase of ['result', 'combat', 'defeat', 'victory']) {
    const s = { ...setup([0, 1, 9], [0]), phase },
      prev = structuredClone(s);
    for (const fn of calls) assert.equal(fn(s), false);
    assert.deepEqual(s, prev);
  }
  const s = setup([0, 1, 9], [2]),
    prev = structuredClone(s);
  for (const n of [null, NaN, 0.5, -4, 3, 99, '0']) {
    assert.equal(equip(s, 3, n), false);
    assert.equal(equip(s, 3, 1, n), false);
    assert.equal(unequip(s, 3, n), false);
    assert.equal(combine(s, n, 0), false);
    assert.equal(combine(s, 0, n), false);
    assert.equal(dismantle(s, n), false);
  }
  assert.equal(equip(s, -1, 0), false);
  assert.equal(equip(s, 900, 0), false);
  assert.equal(unequip(s, 900, 0), false);
  assert.equal(combine(s, 0, 2), false);
  assert.equal(dismantle(s, 0), false);
  assert.deepEqual(s, prev);
});

test('Die Kampfwerte sind reine Summen. Prozentpunkte und flache Manawerte bleiben getrennt.', () => {
  const zero = Object.fromEntries(fields.map((f) => [f, 0]));
  assert.deepEqual(gearStats({}), zero);
  assert.deepEqual(gearStats(null), zero);
  assert.equal(bonusText(zero), '');
  const u = { gear: [6, 6, 26] };
  const summed = gearStats(u);
  assert.deepEqual(summed, { ...zero, atk: 50, mana: 40, energy: 5 });
  assert.equal(bonusText(summed), '+50 % Angriff · +40 Startmana · +5 Mana je Angriff');
  summed.atk = 999;
  assert.equal(gearStats(u).atk, 50);
  assert.deepEqual(u.gear, [6, 6, 26]);
  for (const item of ITEMS) {
    assert.deepEqual(gearStats({ gear: [item.id] }), { ...zero, ...item.stats });
  }
});

test('Ein Zusatzkauf je Vorbereitung lässt die Zufallsfolge für Kampf und Markt unverändert', () => {
  const s = G.fresh(876),
    control = structuredClone(s);
  const bought = G.buyGear(s);
  assert.ok(bought && ITEMS[bought.id].parts === null);
  assert.equal(s.bag[bought.index], bought.id);
  assert.equal(s.gold, control.gold - 4);
  assert.equal(s.spent, control.spent + 4);
  assert.equal(s.seed, control.seed);
  assert.equal(G.battleSeed(s), G.battleSeed(control));
  assert.equal(G.buyGear(s), false);
  assert.ok(G.validSave(s));
  const before = s.bag.length;
  for (const run of [s, control]) {
    assert.ok(G.finish(run, { win: true, time: 1000, units: [] }));
    assert.equal(G.buyGear(run), false);
    assert.ok(G.validSave(run));
    assert.ok(G.advance(run));
  }
  assert.equal(s.bag.length, before + 1);
  assert.equal(s.bag.at(-1), s.last.loot);
  assert.deepEqual(s.shop, control.shop);
  assert.ok(G.buyGear(s));
  assert.ok(G.validSave(s));
  for (const partial of [{ bag: Array(BAG_LIMIT).fill(3) }, { gold: 3 }]) {
    const invalid = { ...G.fresh(34), ...partial },
      snapshot = structuredClone(invalid);
    assert.equal(G.buyGear(invalid), false);
    assert.deepEqual(invalid, snapshot);
  }
});

test('Beim Aufstieg bleiben angelegte Gegenstände erhalten, beim Verkauf kommen sie in die Tasche', () => {
  const s = G.fresh(3000);
  s.bag = [7, 0, 9, 13, 22];
  const before = contents(s);
  for (const uid of [1, 1, 4, 4, 4]) assert.ok(equip(s, uid, 0));
  const upgraded = G.buy(s, 2);
  assert.equal(upgraded.merges, 1);
  assert.equal(upgraded.unit.uid, 1);
  assert.deepEqual(upgraded.unit.gear, [7, 0, 9]);
  assert.deepEqual(s.bag, [13, 22]);
  assert.deepEqual(contents(s), before);
  assert.ok(G.validSave(s));
  assert.ok(G.sell(s, 1));
  assert.deepEqual(s.bag, [13, 22, 7, 0, 9]);
  assert.deepEqual(contents(s), before);
  assert.ok(G.validSave(s));
});

test('Alte Spielstände erhalten eine eigene Tasche. Ungültige Ausrüstung wird abgewiesen.', () => {
  const base = G.fresh(7627);
  const legacy = { ...base, v: 1, roster: base.roster.map(({ gear, ...rest }) => rest) };
  for (const key of ['bag', 'gearBought', 'lootSeed', 'training']) delete legacy[key];
  const migrated = G.upgradeRun(legacy);
  assert.deepEqual(migrated, base);
  assert.ok(G.validSave(migrated));
  assert.ok(equip(migrated, 1, 0));
  assert.equal(legacy.roster[0].gear, undefined);
  assert.ok(G.validSave(JSON.parse(JSON.stringify(migrated))));
  for (const gear of [[0, 1, 2, 3], [-1], [27], [0.2], ['0'], null]) {
    const invalid = structuredClone(migrated);
    invalid.roster[0].gear = gear;
    assert.equal(G.validSave(invalid), false);
  }
});
