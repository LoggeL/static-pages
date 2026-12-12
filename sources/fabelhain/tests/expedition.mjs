// Legal journeys from wave one through the campaign and into endless play.
// node tests/expedition.mjs 24 100  (runs per mode, target in won waves)
// MODE=1 PLAYER=basis START=0 node tests/expedition.mjs 30 60
// DETAILS=1 prints all reached waves. GEAR=0 disables equipment decisions.
import assert from 'node:assert/strict';
import { CREATURES, HALF, MODES, RELICS, WAVES, waveAt, training } from '../src/data.js';
import { validSave, active, dropsGear } from '../src/game.js';
import { GEAR_SLOTS, ITEMS, BAG_LIMIT } from '../src/gear.js';
import { exportRun, readRun } from '../src/transfer.js';
import { roundStats, run, sample, printRounds, selections } from './balance.mjs';

const bounded = (input, fallback, low, high) =>
  Math.max(low, Math.min(high, Number.parseInt(input, 10) || fallback));
const n = bounded(process.argv[2], 24, 1, 1000);
const goal = bounded(process.argv[3], 100, WAVES.length + 1, 500);
const pct = (value, total) => (total ? ((100 * value) / total).toFixed(1) + '%' : '·');
const count = (items, predicate) => items.filter(predicate).length;

// Compare base materials by type. Forging a pair changes its representation
// and selling/merging its wearer changes its location, not the material count.
function materials(s) {
  const counts = ITEMS.filter((item) => !item.parts).map(() => 0);
  const items = s.bag.concat(...s.roster.map((u) => u.gear));
  for (const id of items) {
    assert.ok(ITEMS[id], 'Unbekannter Gegenstand');
    for (const part of ITEMS[id].parts ?? [id]) counts[part]++;
  }
  return counts;
}
function portable(s, journal) {
  for (const u of s.roster) journal.found[u.id] = Math.max(journal.found[u.id], u.star);
  journal.best[s.mode] = Math.max(journal.best[s.mode], s.won);
  const result = readRun(exportRun(s, journal));
  assert.ok(result, 'Export in Welle ' + (s.wave + 1) + ' ist nicht wieder einlesbar');
  assert.deepEqual(result.journal, journal);
  assert.deepEqual(result.run, s);
}
function inspector(counters) {
  const journal = { found: Array(24).fill(0), best: MODES.map(() => 0) };
  let previous,
    bagSize,
    gold,
    lastWave = -1;
  return (step, state) => {
    const s = JSON.parse(JSON.stringify(state));
    assert.ok(validSave(s), 'Ungültiger Spielstand nach ' + step + ' in Welle ' + (s.wave + 1));
    assert.ok(
      Array.isArray(s.bag) && s.roster.every((u) => Array.isArray(u.gear) && u.gear.length <= GEAR_SLOTS)
    );
    assert.equal(new Set(s.relics).size, s.relics.length);
    assert.ok(s.relics.length <= RELICS.length);
    assert.ok(s.wave >= lastWave && s.wave <= lastWave + 1, 'Übersehene Welle');
    assert.ok(Number.isFinite(training(s)) && training(s) >= 0);
    const current = materials(s);
    if (previous) {
      const diff = current.map((n, i) => n - previous[i]);
      assert.ok(
        diff.every((n) => n >= 0),
        'Komponente verschwunden'
      );
      const added = diff.reduce((a, b) => a + b, 0);
      if (step === 'ready')
        assert.equal(added, Number(s.gearBought), 'Falsche Materialmenge nach Einkauf und Schmieden');
      if (step === 'next' || step === 'endless') assert.equal(added, 0, 'Zusatzbeute beim nächsten Zug');
      if (step === 'report') {
        const earnsLoot = s.last.win && dropsGear(s.wave);
        const receivesItem = earnsLoot && bagSize < BAG_LIMIT;
        assert.equal(added, Number(receivesItem), 'Falsche Beutemenge');
        if (receivesItem) assert.equal(diff[s.last.loot], 1, 'Falscher Beutetyp');
        else assert.equal(s.last.loot, null);
        assert.equal(s.last.extra, earnsLoot && !receivesItem ? 2 : 0);
        assert.equal(s.gold, gold + s.last.bounty + s.last.extra);
      }
    }
    if (step === 'report') {
      assert.ok(s.last && s.last.wave === s.wave);
      assert.equal(s.won, s.wave + Number(s.last.win));
      if (s.phase === 'victory') assert.equal(s.won, WAVES.length);
      if (s.reward) assert.ok(s.reward.items.length > 0, 'Leere Belohnung');
    } else {
      assert.equal(s.phase, 'prep');
      assert.equal(s.won, s.wave);
    }
    if (step === 'endless') {
      assert.equal(s.wave, WAVES.length);
      counters.endless++;
    }
    if (step === 'ready') {
      counters.fights++;
      if (s.gearBought) counters.buys++;
      if (active(s).some((u) => u.gear.length)) counters.equipped++;
      if (s.wave >= WAVES.length) counters.late++;
      if (process.env.PORTABLE !== '0' && (s.wave === 0 || s.wave === WAVES.length || s.wave % 5 === 4)) {
        portable(s, journal);
        counters.exports++;
      }
    }
    previous = current;
    bagSize = s.bag.length;
    gold = s.gold;
    lastWave = s.wave;
    return s;
  };
}

function checkWaves() {
  for (let i = 0; i < goal; i++) {
    const wave = waveAt(i);
    assert.ok(wave?.name && Number.isFinite(wave.power) && wave.power > 0);
    assert.equal(wave.boss, (i + 1) % 5 === 0);
    const foes = wave.foes;
    assert.ok(foes.length && foes.length <= HALF);
    assert.ok(
      foes.every((u) => u.uid < 0 && u.pos >= 0 && u.pos < HALF && CREATURES[u.id]),
      'Gegner außerhalb des Felds'
    );
    assert.equal(new Set(foes.map((u) => u.pos)).size, foes.length);
    assert.equal(new Set(foes.map((u) => u.uid)).size, foes.length);
  }
}
function expedition(profile) {
  const rounds = roundStats(goal);
  const totals = { fights: 0, late: 0, buys: 0, equipped: 0, exports: 0, endless: 0 };
  const results = [];
  let best;
  for (let i = 0; i < n; i++) {
    const config = { ...profile, ...sample(i) };
    let end;
    try {
      end = run({
        ...config,
        rounds,
        checkpoint: inspector(totals),
        verbose: !!process.env.TRACE && i === 0,
      });
      // Replaying the same seed without loading checkpoints must agree.
      if (i === 0) assert.deepEqual(run({ ...config, rounds: roundStats(goal) }), end);
    } catch (error) {
      console.error(config);
      throw error;
    }
    results.push(end.won);
    if (!best || best.won < end.won) best = { seed: config.seed, starter: config.starter, won: end.won };
  }
  results.sort((a, b) => a - b);
  assert.equal(
    totals.endless,
    count(results, (w) => w >= WAVES.length)
  );
  if (profile.gear) assert.ok(totals.equipped > 0, 'Keine Ausrüstung angelegt');
  else assert.equal(totals.equipped + totals.buys, 0);
  const median = (results[Math.floor((n - 1) / 2)] + results[Math.floor(n / 2)]) / 2;
  const marks = [...new Set([15, 20, 30, 40, 50, 60, 80, 100, goal])].filter((m) => m <= goal);
  const rates = marks
    .map(
      (m) =>
        m +
        ' ' +
        pct(
          count(results, (w) => w >= m),
          n
        )
    )
    .join(' · ');
  console.log(
    '\n' + MODES[profile.mode].name,
    profile.player,
    profile.gear ? 'mit Ausrüstung' : 'ohne Ausrüstung',
    n +
      ' Partien, Median ' +
      median +
      ' Siege, Maximum ' +
      best.won +
      ' (Seed ' +
      best.seed +
      ', Start ' +
      best.starter +
      ')'
  );
  console.log('Anteil mit mindestens so vielen Siegen · ' + rates);
  console.log(
    totals.fights +
      ' Kämpfe, davon ' +
      totals.late +
      ' im Endlosmodus, ' +
      totals.equipped +
      ' mit Ausrüstung, ' +
      totals.buys +
      ' Teile gekauft, ' +
      totals.exports +
      ' Exporte geprüft'
  );
  if (process.env.DETAILS) printRounds(rounds);
}

checkWaves();
for (const profile of selections([process.env.PLAYER || 'plan'])) expedition(profile);
