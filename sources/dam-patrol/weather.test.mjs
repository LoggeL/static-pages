import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPAIGN_LENGTH, forecast, inject } from './src/weather.mjs';

const maps = ['valley', 'canyon', 'alpine'];
const difficulties = ['normal', 'expert'];
const sum = (cells) => cells.reduce((v, c) => v + c.h, 0);

function close(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, 'expected ' + expected + ', got ' + actual);
}

// No transport or towers: a unit of rain stays in the cell that caught it.
function mock(f) {
  const paths = [12, 73, 128, 27].map((n) => ({
    cells: Array.from({ length: n }, () => ({ h: 0 })),
  }));
  const rainCells = [1, 2].flatMap((p) => paths[p].cells.slice(8, -8));
  return { paths, rainCells, f, time: 0, injected: 0 };
}

test('forecasts and actual inflow agree on every map, mode and overtime pattern', () => {
  for (const map of maps)
    for (const difficulty of difficulties)
      for (let wave = 1; wave <= CAMPAIGN_LENGTH + 12; wave++) {
        const f = forecast(wave, map, difficulty);
        assert.equal(f.duration, Math.max(...[...f.pulses, ...f.springs].map(([s, d]) => s + d)));
        for (const tick of [1 / 60, 0.137, f.duration + 1]) {
          const g = mock(f);
          while (g.time < f.duration) {
            inject(g, tick);
            g.time += tick;
          }
          close(g.injected, f.volume);
          const totals = g.paths.map((p) => sum(p.cells));
          close(
            totals.reduce((a, b) => a + b, 0),
            f.volume,
          );
          close(totals[0], f.pulses.reduce((v, [, d, r]) => v + d * r, 0) * f.scale);
          close(totals[3], 0);
          for (const id of [1, 2]) {
            const branchRain = ((g.paths[id].cells.length - 16) * f.rain) / g.rainCells.length;
            const springs = f.springs.filter((s) => s[3] === id);
            close(totals[id], (branchRain + springs.reduce((v, [, d, r]) => v + d * r, 0)) * f.scale);
          }
          const before = g.injected;
          inject(g, 9);
          assert.equal(g.injected, before);
        }
      }
});

test('springs open independently of the gate and use the exact forecast cell', () => {
  const g = mock(forecast(1, 'alpine'));
  g.time = 2.75;
  inject(g, 0.5); // Straddles the end of both springs and the start of the first pulse.
  close(g.paths[0].cells[0].h, 11 * 0.25);
  for (const [, , rate, pathId, fraction] of g.f.springs) {
    const branch = g.paths[pathId].cells;
    const source = branch[Math.floor(fraction * branch.length)];
    close(source.h, rate * 0.25);
    close(sum(branch), source.h);
  }
  close(g.injected, 0.25 * (11 + 5 + 5));
});

test('campaigns tell different stories and overtime intensifies without changing old forecasts', () => {
  const names = new Set();
  for (const map of maps) {
    let previous = 0;
    const patterns = new Set();
    for (let wave = 1; wave <= CAMPAIGN_LENGTH + 12; wave++) {
      const f = forecast(wave, map);
      const expert = forecast(wave, map, 'expert');
      assert.ok(f.volume > previous && expert.volume > f.volume);
      assert.ok(expert.speed >= f.speed);
      previous = f.volume;
      assert.ok(f.hint && f.hazardHint && f.hazardName);
      assert.ok(f.current.length === 4 && f.current.every((c) => c > 0));
      for (const [s, d, r, p, x] of f.springs) {
        assert.ok(s >= 0 && d > 0 && r > 0 && [1, 2].includes(p) && x > 0 && x < 1);
      }
      if (wave <= CAMPAIGN_LENGTH) names.add(f.name);
      else patterns.add(JSON.stringify([f.pulses, f.springs, f.hazard]));
    }
    assert.ok(patterns.size >= 6);
  }
  assert.equal(names.size, maps.length * CAMPAIGN_LENGTH);
  const old = forecast(1, 'alpine');
  old.pulses[0][0] = old.springs[0][3] = old.current[1] = -1;
  const fresh = forecast(1, 'alpine');
  assert.ok(fresh.pulses[0][0] >= 0 && fresh.springs[0][3] === 1 && fresh.current[1] > 0);
});
