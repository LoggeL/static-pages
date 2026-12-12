import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exportRun, readRun, maxBytes } from '../src/transfer.js';
import * as G from '../src/game.js';
import { simulate } from '../src/combat.js';

const journal = { found: Array(24).fill(0), best: [4, 2, 6] };
test('Zwischen allen Wellen bleiben Käufe, Gegner, Team, Bericht und Belohnungen beim Übertragen erhalten', () => {
  const { seed, mode, starter, rounds } = JSON.parse(
    readFileSync(new URL('./victory.json', import.meta.url), 'utf8')
  );
  let run = G.fresh(seed, mode, starter);
  for (const { actions, reward } of rounds) {
    for (const [op, ...args] of actions) assert.ok(G[op](run, ...args));
    const saved = exportRun(run, journal);
    assert.ok(Buffer.byteLength(saved) < maxBytes);
    const loaded = readRun(saved);
    assert.deepEqual(loaded, { run, journal });
    run = loaded.run;
    assert.ok(G.finish(run, simulate(run)));
    assert.equal(readRun(exportRun(run, journal)), null);
    if (run.phase === 'result') assert.ok(G.advance(run, reward ?? -1));
  }
  assert.equal(run.phase, 'victory');
});

test('Übertragen funktioniert nach einer Niederlage und auch mit leerem Feld', () => {
  const run = G.fresh(87654, 0, 1);
  for (const u of G.active(run)) assert.ok(G.move(run, u.uid, G.firstBench(run)));
  const roundtrip = () => readRun(exportRun(run, journal));
  assert.deepEqual(roundtrip(), { run, journal });
  G.move(run, 1, 25);
  const report = simulate(run);
  assert.equal(report.win, false);
  G.finish(run, report);
  assert.ok(G.advance(run));
  assert.deepEqual(roundtrip(), { run, journal });
});

test('Dateiimport verwirft ungültige Daten und übernimmt ausschließlich Spielfelder', () => {
  const run = G.fresh(1);
  const clean = exportRun(run, journal);
  for (const bad of ['{', 'null', '', undefined, ' '.repeat(maxBytes) + clean]) {
    assert.equal(readRun(bad), null);
  }
  for (const change of [
    (f) => (f.format = 'newer'),
    (f) => (f.run = null),
    (f) => (f.run.roster = []),
    (f) => (f.run.roster[0].pos = 999),
    (f) => (f.run.roster[1].uid = 1),
    (f) => (f.run.roster[0].id = 29),
    (f) => (f.run.last = true),
    (f) => (f.run.won = 1),
    (f) => (f.run.relics = [5]),
    (f) => (f.run.free = true),
    (f) => (f.run.gold = '<b>8</b>'),
    (f) => (f.journal.found[0] = 4),
    (f) => (f.journal.best[0] = 10000001),
    (f) => f.journal.best.pop(),
    (f) => (f.journal = null),
    (f) => (f.run.hearts = 0),
    (f) => (f.run.losses = 2),
    (f) => (f.run.reward = { type: 'friend', items: [0] }),
  ]) {
    const payload = JSON.parse(clean);
    change(payload);
    assert.equal(readRun(JSON.stringify(payload)), null, String(change));
  }
  const extra = JSON.parse(clean);
  extra.run.roster[0].max = '<b>8</b>';
  extra.run.roster[0].enemy = true;
  extra.run.roster[0].hp = 200;
  extra.run.custom = 'ignored';
  extra.journal.favourite = 5;
  assert.deepEqual(readRun(JSON.stringify(extra)), { run, journal });
});
