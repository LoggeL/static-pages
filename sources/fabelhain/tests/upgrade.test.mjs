import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../src/game.js';
import { FIELD, SLOTS, training } from '../src/data.js';
import { BAG_LIMIT, ITEMS, equip, combine } from '../src/gear.js';
import { simulate } from '../src/combat.js';
import { exportRun, readRun } from '../src/transfer.js';
import { run, roundStats } from './balance.mjs';

// Captured from version 1 by replaying victory.json. These fixtures deliberately
// do not call the current fresh(), finish() or exportRun() to build old saves.
function archive(phase) {
  const boss = phase === 'victory';
  const units = (rows) =>
    rows.map(([id, star, enemy, damage, healing, blocked, taken, hp, max]) => ({
      id,
      star,
      enemy,
      damage,
      healing,
      blocked,
      taken,
      hp,
      max,
    }));
  const before = {
    wave: 13,
    win: true,
    bounty: 6,
    bonus: 1,
    time: 7100,
    levels: 0,
    units: units([
      [0, 2, false, 598, 18, 80, 154, 290, 321],
      [2, 2, false, 281, 39, 157, 247, 523, 626],
      [1, 2, false, 418, 5, 60, 212, 239, 239],
      [8, 2, false, 563, 0, 0, 0, 260, 260],
      [13, 2, false, 670, 24, 103, 390, 151, 412],
      [6, 2, false, 379, 42, 174, 194, 648, 695],
      [12, 2, false, 660, 0, 0, 0, 292, 292],
      [18, 2, false, 472, 432, 0, 0, 386, 386],
      [7, 1, false, 154, 195, 0, 0, 159, 159],
      [22, 2, true, 168, 0, 0, 760, 0, 760],
      [19, 2, true, 116, 0, 0, 722, 0, 722],
      [20, 2, true, 234, 0, 0, 454, 0, 454],
      [10, 2, true, 272, 0, 0, 359, 0, 359],
      [18, 2, true, 325, 110, 0, 447, 0, 392],
      [21, 2, true, 288, 0, 0, 374, 0, 374],
      [23, 2, true, 188, 169, 141, 639, 0, 415],
      [29, 2, true, 180, 0, 0, 299, 0, 299],
    ]),
  };
  const after = {
    wave: 14,
    win: true,
    bounty: 0,
    bonus: 0,
    time: 10550,
    units: units([
      [0, 2, false, 190, 6, 80, 327, 0, 321],
      [2, 2, false, 367, 65, 276, 549, 352, 626],
      [1, 2, false, 717, 5, 60, 57, 239, 239],
      [8, 2, false, 963, 5, 65, 52, 260, 260],
      [13, 2, false, 1447, 32, 103, 494, 355, 412],
      [6, 2, false, 462, 70, 285, 662, 508, 695],
      [12, 2, false, 1076, 6, 73, 44, 292, 292],
      [18, 2, false, 798, 861, 97, 20, 386, 386],
      [7, 1, false, 196, 393, 40, 77, 159, 159],
      [26, 1, true, 1446, 0, 596, 2592, 0, 2592],
      [22, 2, true, 112, 0, 0, 760, 0, 760],
      [20, 2, true, 373, 76, 0, 530, 0, 454],
      [20, 2, true, 156, 0, 0, 454, 0, 454],
      [29, 2, true, 240, 0, 0, 299, 0, 299],
      [29, 2, true, 558, 0, 0, 299, 0, 299],
      [16, 2, true, 188, 0, 0, 312, 0, 312],
      [21, 2, true, 288, 0, 0, 374, 0, 374],
    ]),
  };
  const save = {
    v: 1,
    mode: 1,
    starter: 0,
    seed: 1450326170,
    phase,
    wave: 14,
    losses: 0,
    hearts: 3,
    gold: 16,
    level: 8,
    xp: 0,
    free: false,
    locked: false,
    shop: [17, 12, 8, 9, 13],
    uid: 27,
    roster: [
      [1, 0, 2, 29],
      [2, 2, 2, 24],
      [3, 1, 2, 33],
      [6, 8, 2, 38],
      [7, 13, 2, 23],
      [16, 6, 2, 25],
      [19, 6, 1, 42],
      [20, 12, 2, 37],
      [23, 18, 2, 39],
      [26, 7, 1, 36],
      [27, 7, 1, 43],
    ].map(([uid, id, star, pos]) => ({ uid, id, star, pos })),
    relics: [10, 9, 6, 4, 0],
    reward: null,
    last: boss ? after : before,
    won: boss ? 15 : 14,
    merges: 8,
    bought: 17,
    spent: 72,
  };
  if (phase === 'result') {
    save.roster.pop();
    Object.assign(save, {
      seed: 2224779589,
      wave: 13,
      uid: 26,
      shop: [12, null, 2, 8, 0],
      reward: { type: 'friend', items: [7, 18, 0] },
    });
  }
  return save;
}
function book(s) {
  const found = Array(24).fill(0),
    best = [0, 0, 0];
  for (const u of s.roster) found[u.id] = Math.max(found[u.id], u.star);
  best[s.mode] = s.won;
  return { found, best };
}
function portable(s) {
  const journal = book(s),
    file = exportRun(s, journal);
  assert.equal(JSON.parse(file).format, 'fabelhain-2');
  const copy = readRun(file);
  assert.deepEqual(copy, { run: s, journal });
  return copy.run;
}

// Use the release keys verbatim. Each import recreates the storage module as
// a page reload would, keeping only the serialized values between instances.
let page = 0;
function browserStore(t, old) {
  const key = 'fabelhain-run-1',
    meta = 'fabelhain-book-1',
    config = 'fabelhain-options-1';
  const options = { music: 13, sfx: 5, speed: 2, mute: true, reduce: true, values: false };
  const db = new Map([
    [key, JSON.stringify(old)],
    [meta, JSON.stringify(book(old))],
    [config, JSON.stringify(options)],
  ]);
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => db.get(k) ?? null,
      setItem: (k, v) => db.set(k, v),
    },
  });
  return async () => {
    const store = await import(`../src/storage.js?upgrade=${++page}`);
    assert.deepEqual([...db.keys()], [key, meta, config]);
    for (const [k, v] of Object.entries(options)) assert.equal(store.options[k], v);
    assert.equal(store.options.ui, options.sfx);
    // Older versions have no explicit default team or difficulty. Fall back
    // to the current journey, which can change across simulated reloads.
    const current = JSON.parse(db.get(key));
    assert.equal(store.options.mode, current.mode);
    assert.equal(store.options.starter, current.starter);
    assert.deepEqual(store.journal, JSON.parse(db.get(meta)));
    return store;
  };
}

for (const phase of ['prep', 'result', 'victory'])
  test('Altes lokales Spiel bleibt nach einem Neustart erhalten (' + phase + ')', async (t) => {
    const old = archive(phase);
    const reload = browserStore(t, old);
    const first = await reload();
    const s = first.load();
    const expected = {
      ...old,
      v: 2,
      training: 0,
      gearBought: false,
      roster: old.roster.map((u) => ({ ...u, gear: [] })),
      last: {
        ...old.last,
        loot: null,
        extra: 0,
        units: old.last.units.map((u) => ({ ...u, skillDamage: 0, shielding: 0, casts: 0 })),
      },
    };
    // One replacement component per past win, including the final victory.
    // The next drop must continue that stream without restarting it.
    const { bag, lootSeed, ...current } = s;
    const rng = { seed: G.fresh(old.seed).lootSeed };
    const drops = Array.from({ length: old.won }, () => Math.floor(G.random(rng) * 6));
    assert.deepEqual(bag, [0, 2, 4, 1, ...drops]);
    assert.equal(lootSeed, rng.seed);
    assert.deepEqual(current, expected);
    assert.equal(G.validSave(s), true);
    assert.deepEqual(first.load(), s);
    assert.ok(first.saveRun(s));
    const second = await reload();
    assert.deepEqual(second.load(), s);
    assert.deepEqual(second.journal, book(old));

    const legacyFile = JSON.stringify({ format: 'fabelhain-1', run: old, journal: book(old) });
    if (phase === 'prep') {
      assert.deepEqual(readRun(legacyFile), { run: s, journal: book(old) });
      // The equipment RNG starts independently of the shop and enemy rolls.
      const copy = portable(s);
      assert.deepEqual(G.buyGear(s), G.buyGear(copy));
      assert.deepEqual(s, copy);
      assert.equal(s.seed, old.seed);
    } else {
      assert.equal(readRun(legacyFile), null);
      if (phase === 'result') {
        assert.ok(G.advance(s, 7));
        assert.equal(G.advance(s, 7), false);
        assert.equal(s.roster.length, old.roster.length + 1);
        assert.equal(s.gold, old.gold);
      } else {
        const gold = s.gold + G.income(s);
        assert.ok(G.endless(s));
        assert.equal(G.endless(s), false);
        assert.equal(s.wave, 15);
        assert.equal(s.last.levels, 0);
        assert.equal(s.gold, gold);
      }
      assert.equal(s.phase, 'prep');
      assert.equal(s.bag.length, 4 + old.won);
      portable(s);
    }
    assert.ok(second.saveRun(s));
    assert.deepEqual((await reload()).load(), s);
  });

test('Ein später Export erhält Ausrüstung, Training, Berichte und beide Zufallsfolgen', async (t) => {
  // A real journey exercises reward depletion, a new boss and large reports.
  const s = run({ seed: 1457683801, mode: 0, starter: 1, player: 'plan', rounds: roundStats(55) });
  assert.equal(s.won, 55);
  assert.equal(s.last.loot, null);
  assert.equal(s.reward, null);
  assert.equal(s.relics.length, 12);
  assert.ok(s.last.units.some((u) => u.enemy && u.id === 31 && u.skillDamage > 0));
  assert.ok(s.last.units.some((u) => !u.enemy && u.shielding > 0));
  assert.ok(s.roster.some((u) => u.gear.length === 3 && u.gear.every((id) => ITEMS[id].parts)));
  assert.ok(G.advance(s));
  assert.ok(G.raise(s).training > 0);
  assert.ok(training(s) > s.training && s.training > 0);
  assert.ok(G.buyGear(s));
  s.locked = true;
  const old = archive('prep');
  const reload = browserStore(t, old);
  const storage = await reload();
  const copy = portable(s);
  assert.ok(storage.mergeJournal(book(copy)));
  assert.ok(storage.saveRun(copy));
  const next = await reload();
  const imported = next.load();
  assert.deepEqual(imported, s);
  assert.deepEqual(next.journal.best, [55, 14, 0]);
  const discovered = book(copy).found;
  assert.deepEqual(
    next.journal.found,
    book(old).found.map((n, i) => Math.max(n, discovered[i]))
  );
  assert.equal(G.buyGear(imported), false);
  assert.deepEqual(imported, s);

  const locked = s.shop.slice();
  for (const journey of [s, imported]) {
    assert.ok(G.finish(journey, simulate(journey, false)));
    assert.ok(journey.last.win);
    assert.equal(journey.last.loot, journey.bag.at(-1));
    assert.ok(G.advance(journey));
    assert.deepEqual(journey.shop, locked);
    assert.equal(journey.gearBought, false);
    assert.ok(G.buyGear(journey));
    assert.ok(G.reroll(journey));
  }
  assert.deepEqual(imported, s);
  portable(imported);
  next.record(imported);
  assert.deepEqual((await reload()).journal.best, [56, 14, 0]);
});

test('Der Dateiimport lehnt kaputte Inventare, Beute und Kampfstatistiken ab', () => {
  const clean = G.upgradeRun(archive('prep'));
  assert.ok(combine(clean, 0, 1));
  assert.ok(equip(clean, 1, 0));
  const file = JSON.parse(exportRun(clean, book(clean)));
  for (const change of [
    (f) => (f.format = 'fabelhain-1'),
    (f) => (f.run.v = 3),
    (f) => (f.run.training = 2),
    (f) => (f.run.lootSeed = 0),
    (f) => (f.run.lootSeed = 2 ** 32),
    (f) => (f.run.gearBought = 'false'),
    (f) => (f.run.bag[0] = '0'),
    (f) => (f.run.bag[0] = ITEMS.length),
    (f) => (f.run.bag = null),
    (f) => (f.run.roster[0].gear = [0, 1, 2, 3]),
    (f) => (f.run.roster[0].gear[0] = -1),
    (f) => (f.run.last.loot = 6),
    (f) => (f.run.last.extra = 3),
    (f) => (f.run.last.extra = 1),
    (f) => Object.assign(f.run.last, { extra: 2, loot: 5 }),
    (f) => Object.assign(f.run.last, { extra: 2, win: false }),
    (f) => (f.run.last.units[0].skillDamage = -1),
    (f) => (f.run.last.units[0].casts = 1.5),
    (f) => (f.run.last.units[0].shielding = '0'),
    (f) => f.run.relics.push(3),
  ]) {
    const clone = structuredClone(file);
    change(clone);
    assert.equal(readRun(JSON.stringify(clone)), null, String(change));
  }
  file.run.last.units[0].gear = [999];
  file.run.roster[0].stats = { atk: 1000 };
  file.run.last.badge = 'extra';
  assert.deepEqual(readRun(JSON.stringify(file)), { run: clean, journal: book(clean) });
});

test('Doppelte Entwicklung auf vollem Feld und voller Bank erhält auch die überzähligen Gegenstände', () => {
  for (const [loadouts, kept, returned] of [
    [
      [[17], [0], [26, 3, 2], [21]],
      [17, 0, 26],
      [3, 2, 21],
    ],
    [
      [[26, 4, 0], [6, 0, 8], [9, 9], [24]],
      [26, 4, 0],
      [6, 0, 8, 9, 9, 24],
    ],
  ]) {
    const s = G.fresh(31);
    // Eight copies. The youngest one-star fighter on the board takes
    // precedence over both older two-star copies on the bench.
    for (let i = 0; i < 6; i++) assert.ok(G.add(s, 0));
    const copies = s.roster.filter((u) => u.id === 0);
    const order = [...copies.filter((u) => u.star === 1), ...copies.filter((u) => u.star === 2)];
    const deployed = order[0];
    const pos = order[2].pos;
    assert.ok(G.move(s, deployed.uid, pos));
    for (let id = 3; s.roster.length < G.cap(s) + SLOTS; id++) assert.ok(G.add(s, id));
    assert.equal(G.firstBench(s), -1);
    assert.equal(G.active(s).length, G.cap(s));
    assert.ok(order.slice(1).every((u) => u.pos >= FIELD));
    const initial = Array(BAG_LIMIT).fill(5);
    s.bag = loadouts.flat().concat(initial);
    for (const [i, unit] of order.entries())
      for (const id of loadouts[i]) assert.equal(equip(s, unit.uid, 0).id, id);
    const reloaded = portable(s);
    const result = G.buy(reloaded, 2);
    assert.equal(result.merges, 2);
    assert.equal(result.unit.uid, deployed.uid);
    assert.equal(result.unit.star, 3);
    assert.equal(result.unit.pos, pos);
    assert.deepEqual(result.unit.gear, kept);
    assert.deepEqual(reloaded.bag, [...initial, ...returned]);
    assert.equal(G.buyGear(reloaded), false);
    const after = portable(reloaded);
    const gold = after.gold;
    assert.equal(G.sell(after, deployed.uid), 9);
    assert.equal(G.sell(after, deployed.uid), false);
    assert.equal(after.gold, gold + 9);
    assert.deepEqual(after.bag, [...initial, ...returned, ...kept]);
    portable(after);
  }
});

test('Eine volle Tasche liefert einmal Ersatzgold und verbraucht keinen Beutewurf', () => {
  for (const size of [BAG_LIMIT - 1, BAG_LIMIT, BAG_LIMIT + 1]) {
    const s = G.upgradeRun(archive('prep'));
    while (s.bag.length < size) s.bag.push(0);
    const before = portable(s),
      gold = s.gold;
    const expected = G.buyGear({ ...before, bag: [] });
    const report = simulate(s, false);
    assert.ok(report.win && G.finish(s, report));
    assert.equal(s.phase, 'victory');
    const full = size >= BAG_LIMIT;
    assert.equal(s.last.extra, full ? 2 : 0);
    assert.equal(s.gold, gold + s.last.extra);
    assert.equal(s.last.loot, full ? null : expected.id);
    assert.equal(s.bag.length, size + Number(!full));
    assert.equal(s.lootSeed === before.lootSeed, full);
    assert.equal(G.finish(s, report), false);
    const payout = G.income(s);
    assert.ok(G.endless(s));
    assert.equal(s.gold, gold + s.last.extra + payout);
    const restored = portable(s);
    assert.equal(G.buyGear(restored), false);
    while (restored.bag.length >= BAG_LIMIT) assert.ok(equip(restored, 1, 0));
    const next = G.buyGear(restored);
    assert.ok(next);
    if (full) assert.equal(next.id, expected.id);
    portable(restored);
  }
});
