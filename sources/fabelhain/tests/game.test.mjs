import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import {
  CREATURES as C,
  WAVES,
  BIOMES,
  MODES,
  TYPES,
  RELICS,
  XP,
  RATES,
  STARS,
  HALF,
  FIELD,
  SLOTS,
  sprite,
  traits,
  rankBonuses,
  bonusLabel,
} from '../src/data.js';
import * as G from '../src/game.js';

const clone = (x) => JSON.parse(JSON.stringify(x));
const unique = (xs) => new Set(xs).size === xs.length;
const fresh = () => G.fresh(0x4478a9ab);
const value = (s) => s.roster.reduce((n, u) => n + G.saleValue(u), 0);
const fakeBattle = (win = true) => ({
  win,
  time: 6100,
  units: [
    {
      id: 0,
      star: 2,
      enemy: false,
      hp: win ? 56 : 0,
      max: 272,
      damage: 210,
      healing: 3,
      blocked: 0,
      taken: 220,
    },
  ],
});

function intact(s) {
  assert.ok(G.validSave(clone(s)), 'Spielstand nach JSON-Rundlauf ungültig');
  assert.ok(G.active(s).length <= G.cap(s));
  assert.ok(s.roster.filter((u) => u.pos >= FIELD).length <= SLOTS);
  assert.ok(unique(s.roster.map((u) => u.uid)));
  assert.ok(unique(s.roster.map((u) => u.pos)));
  assert.ok(s.roster.every((u) => u.pos >= HALF && u.pos < FIELD + SLOTS));
  for (const id of new Set(s.roster.map((u) => u.id))) {
    assert.ok(G.owned(s, id, 1) < 3 && G.owned(s, id, 2) < 3, 'überfällige Entwicklung');
  }
  assert.ok(s.gold >= 0);
}

function rejected(s, action) {
  const snapshot = clone(s);
  assert.equal(action(), false);
  assert.deepEqual(s, snapshot, 'abgelehnte Aktion muss atomar sein');
}

// Play only the state transitions. The combat engine has its own test suite.
function beforeWave(n) {
  const s = fresh();
  for (let i = 0; i < n - 1; i++) {
    assert.ok(G.finish(s, fakeBattle()));
    assert.ok(G.advance(s, s.reward?.type === 'friend' ? -2 : s.reward?.items[0]));
  }
  return s;
}

function full() {
  const s = fresh();
  for (const id of [3, 4, 5, 6, 7, 8, 9, 10]) assert.ok(G.add(s, id));
  assert.equal(G.firstBench(s), -1);
  assert.equal(G.firstField(s, 1), -1);
  intact(s);
  return s;
}

test('Katalog, Grafiken, sechs Elemente, vier Rollen und 15 gültige Begegnungen', () => {
  const pets = C.filter((c) => !c.wild);
  assert.equal(pets.length, 24);
  assert.ok(unique(pets.map((c) => [c.element, c.role].join('/'))));
  assert.ok(unique(C.map((c) => c.name)));
  for (const c of C) {
    assert.equal(c, C[c.id]);
    assert.ok(c.hp > 0 && c.atk > 0 && c.range > 0 && c.delay > 0 && c.spell && c.desc);
    assert.ok(c.element < 6 && c.role >= 6 && c.role < 10);
    for (const star of [1, 2, 3]) {
      const file = sprite(c.id, star) + '.webp';
      assert.ok(existsSync(new URL('../assets/' + file, import.meta.url)), file);
      assert.ok(STARS[star] > (STARS[star - 1] || 0));
    }
  }
  for (const r of RELICS) assert.ok(existsSync(new URL('../assets/r' + r.id + '.webp', import.meta.url)));
  for (const b of BIOMES) assert.ok(existsSync(new URL('../assets/' + b.key + '.webp', import.meta.url)));
  assert.equal(WAVES.length, 15);
  for (const [i, w] of WAVES.entries()) {
    assert.ok(w.power > 0);
    assert.equal(w.biome, Math.floor(i / 5));
    assert.equal(w.boss, (i + 1) % 5 === 0);
    assert.equal(w.foes.filter((u) => C[u.id].boss).length, +w.boss);
    assert.ok(unique(w.foes.map((u) => u.uid)));
    assert.ok(unique(w.foes.map((u) => u.pos)));
    assert.ok(w.foes.every((u) => u.uid < 0 && u.pos >= 0 && u.pos < HALF && STARS[u.star]));
  }
  assert.ok(RATES.every((row) => row.reduce((a, b) => a + b) === 100));
});

test('alle Startteams, Modi und Seeds sind unabhängig voneinander und speicherbar', () => {
  for (const [mode, d] of MODES.entries())
    for (const [i, starter] of G.STARTS.entries()) {
      const s = G.fresh(0, mode, i);
      intact(s);
      assert.equal(s.hearts, d.hearts);
      assert.deepEqual(
        G.active(s).map((u) => u.id),
        starter.units
      );
      assert.deepEqual(s.shop, starter.offers);
      assert.notEqual(s.shop, starter.offers);
      assert.equal(G.owned(s, starter.units[0]), 2);
      const copy = G.fresh(0, mode, i);
      G.buy(s, s.shop.indexOf(starter.units[0]));
      assert.deepEqual(copy, G.fresh(0, mode, i));
      assert.deepEqual(copy.shop, starter.offers);
    }
  for (const n of [-1, 0, 1, 2 ** 32, 2 ** 32 + 1]) intact(G.fresh(n));
});

test('Synergien zählen nur verschiedene Arten auf dem Feld, unabhängig von Sternen', () => {
  const team = [
    { id: 0, pos: HALF },
    { id: 0, star: 2, pos: HALF + 1 },
    { id: 6, pos: FIELD },
  ];
  assert.equal(traits(team)[0].count, 1);
  assert.equal(rankBonuses(team)[0], 0);
  team[2].pos = HALF + 2;
  assert.equal(rankBonuses(team)[0], TYPES[0].levels[0]);
  for (const trait of TYPES) {
    const choices = C.filter((c) => !c.wild && (c.element === trait.id || c.role === trait.id));
    for (let n = 0; n <= choices.length; n++) {
      const data = choices.slice(0, n).map((u, i) => ({ ...u, pos: HALF + i }));
      const t = traits(data)[trait.id];
      assert.equal(t.count, n);
      assert.deepEqual(
        t.contributors,
        data.map((u) => u.id)
      );
      assert.equal(t.tier, trait.steps.filter((k) => n >= k).length);
      assert.equal(t.bonus, trait.levels[t.tier - 1] || 0);
      if (t.tier) assert.ok(bonusLabel(t, t.tier - 1).includes(String(t.bonus)));
    }
  }
});

test('Dreiergruppe verschmilzt beim Kauf auf dem ursprünglichen Feld', () => {
  const s = fresh(),
    origin = clone(s.roster[0]);
  const slot = s.shop.indexOf(origin.id),
    gold = s.gold;
  const { unit, merges } = G.buy(s, slot);
  assert.equal(merges, 1);
  assert.deepEqual(unit, { ...origin, star: 2 });
  assert.equal(G.copies(s, unit.id), 3);
  assert.equal(G.owned(s, unit.id, 1), 0);
  assert.equal(G.firstBench(s), FIELD);
  assert.equal(s.shop[slot], null);
  assert.equal(s.gold, gold - C[unit.id].cost);
  assert.equal(s.bought, 1);
  rejected(s, () => G.buy(s, slot));
  intact(s);
});

test('neun Kopien werden in vier Schritten zu drei Sternen, Verkauf bewahrt den Wert', () => {
  for (let id = 0; id < 24; id++) {
    const s = fresh();
    s.roster = s.roster.filter((u) => u.id !== id);
    const total = value(s) + s.gold;
    let u;
    for (let j = 1; j <= 9; j++) {
      const out = G.add(s, id);
      u = out.unit;
      assert.equal(G.copies(s, id), j);
      assert.equal(out.merges, j === 9 ? 2 : +(j % 3 === 0));
      intact(s);
    }
    assert.equal(s.merges, 4);
    assert.equal(G.owned(s, id, 3), 1);
    assert.equal(G.sell(s, u.uid), 9 * C[id].cost);
    assert.equal(value(s) + s.gold, total + 9 * C[id].cost);
    rejected(s, () => G.sell(s, u.uid));
  }
});

test('volle Bank und volles Feld erlauben nur Käufe mit direkter Verschmelzung', () => {
  const s = full();
  assert.equal(G.fits(s, 11), false);
  assert.equal(G.fits(s, 0), true);
  s.shop = [11, 0, 3, 7, 2];
  rejected(s, () => G.buy(s, 0));
  const { unit } = G.buy(s, 1);
  assert.equal(unit.pos, 29);
  assert.equal(unit.star, 2);
  assert.equal(G.firstBench(s), FIELD);
  assert.equal(G.buy(s, 0).unit.pos, FIELD);
  intact(s);
});

test('auch die neunte Kopie benötigt bei voller Bank keinen zusätzlichen Platz', () => {
  const s = fresh();
  for (let i = 0; i < 6; i++) assert.ok(G.add(s, 0));
  for (let id = 3; s.roster.length < G.cap(s) + SLOTS; id++) assert.ok(G.add(s, id));
  const slot = s.shop.indexOf(0);
  assert.equal(G.firstBench(s), -1);
  assert.equal(G.copies(s, 0), 8);
  const out = G.buy(s, slot);
  assert.equal(out.merges, 2);
  assert.equal(out.unit.star, 3);
  assert.equal(out.unit.pos, 29);
  assert.equal(s.roster.length, G.cap(s) + SLOTS - 3);
  intact(s);
});

test('Tausch mit Bank bei voller Aufstellung, leere Felder und Grenzen', () => {
  const s = full();
  const a = G.find(s, 29),
    b = G.find(s, FIELD);
  for (const pos of [-1, 0, HALF - 1, HALF + 0.1, FIELD + SLOTS, undefined, NaN, a.pos]) {
    rejected(s, () => G.move(s, a.uid, pos));
  }
  rejected(s, () => G.move(s, b.uid, HALF));
  rejected(s, () => G.move(s, 123456, HALF));
  assert.ok(G.move(s, b.uid, a.pos));
  assert.equal(b.pos, 29);
  assert.equal(a.pos, FIELD);
  assert.ok(G.move(s, b.uid, HALF));
  assert.ok(G.move(s, a.uid, HALF));
  assert.equal(G.active(s).length, G.cap(s));
  assert.equal(b.pos, FIELD);
  assert.equal(G.byUid(s, a.uid), a);
  assert.ok(G.sell(s, b.uid));
  assert.ok(G.move(s, a.uid, FIELD));
  assert.equal(G.active(s).length, G.cap(s) - 1);
  assert.ok(G.move(s, a.uid, FIELD - 1));
  assert.equal(G.active(s).length, G.cap(s));
  intact(s);
});

test('Verkauf des letzten Monsters ist gesperrt, auch auf der Bank', () => {
  const s = fresh();
  for (const u of s.roster.slice(0, -1)) assert.ok(G.sell(s, u.uid));
  const u = s.roster[0];
  assert.ok(u.pos >= FIELD);
  rejected(s, () => G.sell(s, u.uid));
  assert.ok(G.move(s, u.uid, HALF));
  rejected(s, () => G.sell(s, u.uid));
  intact(s);
});

test('Automatische Aufstellung bevorzugt Nahkämpfer vorne, Fernkämpfer hinten und Dubletten auf der Bank', () => {
  const s = fresh();
  assert.equal(Math.floor(G.firstField(s, 5) / 7), 3);
  assert.equal(Math.floor(G.firstField(s, 3) / 7), 4);
  assert.equal(Math.floor(G.firstField(s, 4) / 7), 5);
  assert.ok(G.add(s, 2).unit.pos >= FIELD);
  assert.ok(G.add(s, 5).unit.pos < FIELD);
  assert.ok(G.add(s, 3).unit.pos >= FIELD);
  intact(s);
});

test('unbezahlbare oder ungültige Aktionen kosten nichts', () => {
  const s = fresh();
  s.gold = 0;
  rejected(s, () => G.raise(s));
  rejected(s, () => G.reroll(s));
  rejected(s, () => G.buy(s, 0));
  s.gold = 30;
  rejected(s, () => G.buy(s, -1));
  rejected(s, () => G.buy(s, 5));
  s.shop[2] = 24;
  rejected(s, () => G.buy(s, 2));
});

test('EP-Übertrag, steigende Kosten und Obergrenze', () => {
  const s = fresh();
  const total = XP.reduce((a, b) => a + b);
  assert.equal(G.levelCost(s), XP[0]);
  assert.equal(G.raise(s).levels, 0);
  assert.equal(s.gold, 4);
  assert.equal(s.xp, 4);
  assert.equal(G.raise(s).levels, 1);
  assert.equal(s.gold, 0);
  assert.equal(s.xp, 8 - XP[0]);
  assert.equal(G.cap(s), 5);
  assert.equal(G.addXP(s, total - 9), 2);
  assert.equal(G.levelCost(s) - s.xp, 1);
  assert.equal(G.addXP(s, 5), 1);
  assert.equal(s.level, 8);
  assert.equal(s.xp, 0);
  s.gold = 12;
  assert.equal(G.raise(s).training, 3);
  assert.equal(s.training, 3);
  assert.equal(s.gold, 8);
  assert.equal(G.raise(s).training, 3);
  assert.equal(s.training, 6);
  assert.equal(s.level, 8);
  assert.equal(G.cap(s), 8);
  assert.equal(G.addXP(s, 999), 0);
  assert.equal(s.xp, 0);
  intact(s);
});

test('Shop bleibt reproduzierbar, frei von Bossen und ohne voll entwickelte Arten', () => {
  const a = fresh();
  for (let i = 0; i < 7; i++) G.add(a, 0);
  const b = clone(a);
  for (let lvl = 4; lvl <= 8; lvl++) {
    for (const s of [a, b]) s.level = lvl;
    for (let n = 0; n < 100; n++) {
      G.shop(a);
      G.shop(b);
      assert.deepEqual(a.shop, b.shop);
      assert.equal(a.seed, b.seed);
      assert.equal(a.shop.length, 5);
      assert.ok(unique(a.shop));
      for (const id of a.shop) {
        assert.ok(id !== 0 && !C[id].wild);
        assert.ok(RATES[lvl - 4][C[id].cost - 1] > 0);
      }
    }
  }
  assert.equal(G.battleSeed(a), G.battleSeed(b));
  b.losses++;
  assert.notEqual(G.battleSeed(a), G.battleSeed(b));
});

test('Kapitaleinkommen, Bossprämie und Glückstasche', () => {
  const s = fresh();
  for (const [gold, bonus] of [
    [0, 0],
    [9, 0],
    [10, 1],
    [19, 1],
    [20, 2],
    [29, 2],
    [30, 3],
    [90, 3],
  ]) {
    s.gold = gold;
    assert.equal(G.interest(s), bonus);
    assert.equal(G.income(s), G.baseIncome(s) + bonus);
  }
  s.wave = 4;
  assert.equal(G.baseIncome(s), 8);
  s.relics.push(3);
  assert.equal(G.baseIncome(s), 10);
  const original = s.gold;
  G.finish(s, fakeBattle());
  assert.equal(s.gold, original + 13);
  assert.equal(s.last.bonus, 3);
  assert.equal(s.last.bounty, 13);
  assert.equal(s.xp, 2);
  assert.ok(s.reward.items.every((id) => !s.relics.includes(id)));
});

test('Shop-Sperre erhält die verbleibenden Angebote für genau einen Übergang', () => {
  const s = fresh();
  G.buy(s, 0);
  const stock = s.shop.slice();
  s.locked = true;
  G.finish(s, fakeBattle());
  G.advance(s);
  assert.deepEqual(s.shop, stock);
  assert.equal(s.locked, false);
  G.finish(s, fakeBattle(false));
  G.advance(s);
  assert.ok(!s.shop.includes(null));
  s.locked = true;
  const gold = s.gold;
  assert.equal(G.rollCost(s), 2);
  assert.ok(G.reroll(s));
  assert.equal(s.gold, gold - 2);
  assert.equal(s.locked, false);
  intact(s);
});

test('Belohnungen sind eindeutig und erlauben weder Doppelauszahlung noch Verkauf am Ergebnisbildschirm', () => {
  const s = beforeWave(2);
  const original = s.gold;
  assert.ok(G.finish(s, fakeBattle()));
  assert.equal(s.reward.type, 'friend');
  assert.equal(s.reward.items.length, 3);
  assert.ok(unique(s.reward.items));
  assert.ok(s.reward.items.includes(0));
  assert.ok(s.reward.items.every((id) => !C[id].wild && C[id].cost <= 2));
  assert.equal(s.gold, original + s.last.bounty);
  for (const fn of [
    () => G.finish(s, fakeBattle()),
    () => G.move(s, s.roster[0].uid, HALF),
    () => G.sell(s, s.roster[0].uid),
    () => G.reroll(s),
    () => G.raise(s),
    () => G.buy(s, 1),
    () => G.advance(s, 25),
  ])
    rejected(s, fn);
  const saved = clone(s);
  const { got } = G.advance(saved, 0);
  assert.equal(got.merges, 1);
  assert.equal(saved.wave, 2);
  assert.equal(saved.gold, s.gold);
  assert.equal(saved.reward, null);
  assert.equal(saved.phase, 'prep');
  rejected(saved, () => G.advance(saved, 0));
  intact(saved);
});

test('bei voller Bank können Belohnungen verschmelzen oder gegen Gold getauscht werden', () => {
  const s = full();
  s.wave = s.won = 1;
  G.finish(s, fakeBattle());
  const item = s.reward.items.find((id) => !G.fits(s, id));
  assert.notEqual(item, undefined);
  rejected(s, () => G.advance(s, item));
  const twin = clone(s),
    gold = s.gold;
  assert.ok(G.advance(twin, 0).got.merges);
  assert.ok(G.advance(s, -2));
  assert.equal(s.gold, gold + 3);
  assert.equal(s.wave, 2);
  intact(s);
  intact(twin);
});

test('Glückstasche, Ruf des Rudels und Zeitsand greifen im richtigen Zug', () => {
  const s = beforeWave(3);
  G.finish(s, fakeBattle());
  assert.equal(s.reward.type, 'relic');
  assert.ok(unique(s.reward.items));
  s.reward.items = [3, 4, 7];
  const purse = clone(s),
    pack = clone(s),
    time = clone(s);
  rejected(s, () => G.advance(s, -2));
  assert.ok(G.advance(purse, 3));
  assert.equal(purse.gold, s.gold + 5);
  assert.equal(G.baseIncome(purse), 7);
  assert.ok(G.advance(pack, 4));
  assert.equal(G.cap(pack), pack.level + 1);
  assert.ok(G.advance(time, 7));
  assert.equal(G.rollCost(time), 0);
  time.gold = 0;
  assert.ok(G.reroll(time));
  assert.equal(time.gold, 0);
  assert.equal(G.rollCost(time), 2);
  rejected(time, () => G.reroll(time));
  G.finish(time, fakeBattle(false));
  G.advance(time);
  assert.equal(G.rollCost(time), 0);
  for (const x of [purse, pack, time]) intact(x);
});

test('Niederlagen kosten je ein Herz, geben einmalig Trostgold und wiederholen die Welle', () => {
  for (let m = 0; m < MODES.length; m++) {
    const s = G.fresh(1, m);
    for (let i = 1; i <= MODES[m].hearts; i++) {
      const was = s.gold,
        oldSeed = G.battleSeed(s);
      G.finish(s, fakeBattle(false));
      assert.equal(s.losses, i);
      assert.equal(s.hearts, MODES[m].hearts - i);
      assert.equal(s.won, 0);
      assert.equal(s.xp, 0);
      assert.equal(s.reward, null);
      assert.equal(s.gold, was + (s.hearts ? 4 : 0));
      if (s.hearts) {
        assert.equal(s.phase, 'result');
        assert.ok(G.advance(s));
        assert.equal(s.wave, 0);
        assert.notEqual(G.battleSeed(s), oldSeed);
      } else {
        assert.equal(s.phase, 'defeat');
        rejected(s, () => G.advance(s));
        rejected(s, () => G.finish(s, fakeBattle()));
      }
      intact(s);
    }
  }
});

test('15 Siege führen einmalig ins Finale, mit 5 einzigartigen Relikten und 6 Rekrutierungen', () => {
  for (let seed = 1; seed < 25; seed++) {
    let s = G.fresh(seed, seed % 3, seed % G.STARTS.length),
      friends = 0;
    for (let i = 0; i < WAVES.length; i++) {
      assert.equal(s.phase, 'prep');
      assert.equal(s.wave, i);
      const gold = s.gold;
      assert.ok(G.finish(s, fakeBattle()));
      assert.equal(s.won, i + 1);
      intact(s);
      s = clone(s);
      if (i < WAVES.length - 1) {
        assert.equal(s.phase, 'result');
        if (s.reward) {
          assert.equal(s.reward.type, WAVES[i].reward);
          assert.equal(s.reward.items.length, 3);
          assert.ok(unique(s.reward.items));
          if (s.reward.type === 'friend') friends++;
          else assert.ok(s.reward.items.every((id) => !s.relics.includes(id)));
        }
        assert.ok(G.advance(s, s.reward?.items[0]));
      } else {
        assert.equal(s.phase, 'victory');
        assert.equal(s.gold, gold);
        assert.equal(s.last.bounty, 0);
        rejected(s, () => G.advance(s));
        rejected(s, () => G.finish(s, fakeBattle()));
      }
      intact(s);
    }
    assert.equal(friends, 6);
    assert.equal(s.relics.length, 5);
    assert.ok(unique(s.relics));
  }
});

test('beschädigte Spielstände und ungültige Figuren werden zurückgewiesen', () => {
  const s = beforeWave(3);
  G.finish(s, fakeBattle());
  intact(s);
  for (const x of [null, undefined, 0, {}, [], 'bad']) assert.equal(G.validSave(x), false);
  for (const modify of [
    (x) => delete x.v,
    (x) => (x.mode = 42),
    (x) => (x.wave = -1),
    (x) => (x.seed = 0),
    (x) => (x.phase = 'cheat'),
    (x) => (x.level = 9),
    (x) => (x.xp = -1),
    (x) => (x.gold = Infinity),
    (x) => (x.hearts = 40),
    (x) => x.shop.pop(),
    (x) => (x.shop[0] = 29),
    (x) => (x.relics = [-5]),
    (x) => (x.uid = 0),
    (x) => delete x.locked,
    (x) => (x.free = 'true'),
    (x) => (x.roster[0].id = 24),
    (x) => (x.roster[1].star = 4),
    (x) => (x.roster[2].pos = 0),
    (x) => (x.roster[0].uid = x.roster[1].uid),
    (x) => (x.roster[0].pos = x.roster[1].pos),
    (x) => (x.reward.items = [12]),
    (x) => (x.reward.type = 'bad'),
    (x) => delete x.last,
    (x) => (x.last.units[0].damage = NaN),
    (x) => (x.last.units[0].id = 400),
    (x) => (x.last.time = Infinity),
  ]) {
    const p = clone(s);
    modify(p);
    assert.equal(G.validSave(p), false, String(modify));
  }
});

test('zufällige Käufe, Verkäufe und Züge erhalten Gold und Einheitenwert', () => {
  const rng = { seed: 0x15a9f32b };
  const n = (limit) => Math.floor(G.random(rng) * limit);
  for (let seed = 1; seed <= 20; seed++) {
    const s = G.fresh(seed, seed % 3, seed % 3);
    s.gold = 110;
    const total = s.gold + value(s);
    let sunk = 0;
    for (let turn = 0; turn < 90; turn++) {
      const u = s.roster[n(s.roster.length)];
      const before = s.gold;
      switch (n(7)) {
        case 0:
          G.sell(s, u.uid);
          break;
        case 1:
          G.move(s, u.uid, n(FIELD + SLOTS + 1));
          break;
        case 2:
          G.reroll(s);
          sunk += before - s.gold;
          break;
        case 3:
          G.raise(s);
          sunk += before - s.gold;
          break;
        default:
          G.buy(s, n(5));
      }
      assert.equal(s.gold + value(s) + sunk, total);
      intact(s);
    }
  }
});

test('lokale Wiederaufnahme, Journal und Einstellungen sind voneinander unabhängig', async (t) => {
  // Replace only this isolated Node test process's browser globals.
  const globals = ['window', 'localStorage'];
  const original = globals.map((key) => Object.getOwnPropertyDescriptor(globalThis, key));
  t.after(() =>
    globals.forEach((key, i) => {
      if (original[i]) Object.defineProperty(globalThis, key, original[i]);
      else delete globalThis[key];
    })
  );
  const db = new Map();
  let denied = false;
  const storage = {
    getItem(k) {
      if (denied) throw Error('Speicher gesperrt');
      return db.get(k) ?? null;
    },
    setItem(k, v) {
      if (denied) throw Error('Speicher gesperrt');
      db.set(k, v);
    },
  };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { matchMedia: () => ({ matches: true }) },
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  const first = await import('../src/storage.js?first');
  assert.equal(first.options.reduce, true);
  assert.equal(first.load().wave, 0);
  const s = fresh();
  G.buy(s, s.shop.indexOf(0));
  G.finish(s, fakeBattle());
  G.advance(s);
  G.finish(s, fakeBattle());
  assert.equal(s.reward.type, 'friend');
  assert.ok(first.saveRun(s));
  first.record(s);
  first.options.speed = 3;
  first.options.mute = true;
  assert.ok(first.saveOptions());
  const second = await import('../src/storage.js?reload');
  const current = second.load();
  assert.deepEqual(current, s);
  assert.equal(second.options.speed, 3);
  assert.equal(second.options.mute, true);
  assert.equal(second.journal.best[1], 2);
  assert.equal(second.journal.found[0], 2);
  second.record(fresh());
  assert.equal(second.journal.best[1], 2);
  assert.equal(second.journal.found[0], 2);
  assert.ok(G.advance(current, -2));
  assert.equal(current.gold, s.gold + 3);
  assert.ok(second.saveRun(current));
  rejected(current, () => G.advance(current, -2));
  assert.deepEqual(second.load(), current);

  // Invalid JSON and private-mode storage errors must still allow a new game.
  for (const key of db.keys()) db.set(key, '{');
  const broken = await import('../src/storage.js?broken');
  const clean = broken.load();
  intact(clean);
  assert.equal(clean.wave, 0);
  assert.ok(broken.journal.found.every((n) => n === 0));
  denied = true;
  const blocked = await import('../src/storage.js?denied');
  intact(blocked.load());
  assert.equal(blocked.saveRun(current), false);
  assert.equal(blocked.saveOptions(), false);
  assert.doesNotThrow(() => blocked.record(current));
});

test('Browser-Testpartie gewinnt mit gültigen Käufen und Belohnungen nach jeder Wiederaufnahme', async () => {
  const { simulate } = await import('../src/combat.js');
  const { seed, mode, starter, rounds } = JSON.parse(
    readFileSync(new URL('./victory.json', import.meta.url), 'utf8')
  );
  let s = G.fresh(seed, mode, starter);
  assert.equal(rounds.length, WAVES.length);
  for (const { wave, actions, reward } of rounds) {
    assert.equal(s.wave + 1, wave);
    for (const [op, ...args] of actions) {
      assert.ok(['buy', 'raise', 'move', 'reroll', 'sell'].includes(op));
      assert.ok(G[op](s, ...args), 'ungültiger Zug in Welle ' + wave);
      intact(s);
    }
    const result = simulate(s);
    assert.ok(result.win, 'Kampf verloren in Welle ' + wave);
    assert.ok(G.finish(s, result));
    intact(s);
    s = clone(s);
    if (s.phase === 'result') {
      if (s.reward)
        assert.ok(s.reward.items.includes(reward) || (reward === -2 && s.reward.type === 'friend'));
      else assert.equal(reward, null);
      assert.ok(G.advance(s, reward ?? -1));
      intact(s);
    }
  }
  assert.equal(s.won, WAVES.length);
  assert.equal(s.phase, 'victory');
  assert.equal(s.hearts, MODES[s.mode].hearts);
});
