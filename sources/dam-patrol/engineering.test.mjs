import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Flood, CAMPAIGN_LENGTH, maps } from './src/river.mjs';
import {
  types,
  specs,
  updateRange,
  stats,
  beginTower,
  prepareTowers,
  operate,
  refreshLinks,
  describe,
} from './src/engineering.mjs';

const dt = 1 / 60;
function field(...layout) {
  const g = new Flood();
  g.f = { hazard: '' };
  g.mode = 'running';
  g.towers = [];
  g.hp = 80;
  g.cells = [0, 50, 175, 280, 620].map((x, i) => ({
    x,
    y: 0,
    p: i === 1 ? 2 : 1,
    remain: 1000 - x,
    dx: 10,
    h: 0,
    v: 120,
    cold: 0,
    kick: 0,
  }));
  g.removed = 0;
  for (const [kind, spec = '', x = 0, level = spec ? 3 : 1] of layout) {
    const t = { kind, spec, level, id: g.towers.length, x, y: 0 };
    g.towers.push(t);
    updateRange(g, t);
    beginTower(g, t);
  }
  refreshLinks(g);
  return g;
}

function advance(g, ticks = 1) {
  for (let n = 0; n < ticks; n++) {
    const mass = () => g.removed + g.cells.reduce((s, c) => s + c.h, 0);
    const before = mass();
    for (const c of g.cells) c.cold = 0;
    prepareTowers(g, dt);
    for (const t of g.towers) if (t) operate(g, t, dt);
    g.time += dt;
    assert.ok(Math.abs(before - mass()) < 1e-7, 'Tower volume drift');
    assert.ok(
      g.cells.every((c) => c.h >= 0),
      'Negative volume',
    );
    for (const t of g.towers)
      if (t && t.kind === 'cistern') assert.ok(t.tank >= 0 && t.tank <= t.store + 1e-7);
  }
}

function fired(g, name) {
  assert.ok(
    g.events.some((e) => e.type === 'cap' && e.label === name),
    'Missing trigger ' + name,
  );
}

test('each defense has two distinct level-two paths and unique capstones', () => {
  const keys = Object.keys(types);
  assert.equal(keys.length, 6);
  assert.equal(
    new Set(
      Object.values(specs)
        .flat()
        .map((x) => x.capName),
    ).size,
    12,
  );
  for (const k of keys) {
    const [a, b] = specs[k];
    assert.notDeepEqual(stats(k, 2, [], a.id), stats(k, 2, [], b.id));
    assert.deepEqual(stats(k, 1), stats(k, 1, [], a.id));
  }
});

test('front, deep and fork targeting, with fallback and weather-resistant screened intake', () => {
  for (const [priority, index] of [
    ['deep', 0],
    ['front', 2],
    ['upper', 2],
    ['lower', 1],
  ]) {
    const g = field(['pump']);
    const t = g.towers[0];
    t.priority = priority;
    g.cells[0].h = 3;
    g.cells[1].h = g.cells[2].h = 1;
    advance(g);
    assert.equal(t.target, g.cells[index]);
    if (priority === 'lower') {
      g.cells[1].h = 0;
      advance(g);
      assert.equal(t.target, g.cells[2]);
    }
  }
  for (const spec of ['', 'screen']) {
    const g = field(['pump', spec]);
    g.f.hazard = 'silt';
    g.cells[0].h = 5;
    refreshLinks(g);
    assert.equal(g.towers[0].penalty, spec ? 1 : 0.65);
    advance(g);
    assert.equal(g.towers[0].penalty, spec ? 1 : 0.65);
  }
});

test('pump capstones throw a pressure wave or bank idle suction', () => {
  const g = field(['pump', 'pressure']);
  g.cells[0].h = 80;
  advance(g, 155);
  assert.ok(g.cells[0].kick > 0);
  fired(g, 'Water hammer');
  const h = field(['pump', 'screen']);
  advance(h, 240);
  assert.equal(h.towers[0].bank, 28);
  h.cells[0].h = 60;
  advance(h, 60);
  fired(h, 'Vacuum bank');
  assert.ok(h.removed > 36);
  beginTower(h, h.towers[0]);
  assert.equal(h.towers[0].bank, 0);
});

test('ice dam thaws and slap shattering only triggers once per slap', () => {
  const g = field(['frost', 'glacier']);
  g.cells[0].h = 4;
  advance(g);
  assert.equal(g.cells[0].cold, 1);
  fired(g, 'Ice dam');
  advance(g, 115);
  assert.ok(g.cells[0].cold < 1);
  const h = field(['frost', 'rime']);
  h.f.hazard = 'warm';
  h.cells[0].h = 80;
  h.cells[0].kick = 352;
  h.cells[4].h = 5;
  h.slaps = 0;
  assert.ok(h.slap(620, 0));
  advance(h);
  assert.equal(h.removed, 0, 'A distant slap cannot shatter a water hammer');
  h.slapCool = 0;
  assert.ok(h.slap(0, 0));
  h.slapCool = 0;
  advance(h, 12);
  assert.equal(h.removed, 24);
  assert.equal(h.towers[0].penalty, 1);
  fired(h, 'Shatter');
});

test('boiler jets chain over a gap, geyser boils chilled pools and leaves steam', () => {
  const g = field(['boiler', 'jets']);
  g.cells[0].h = 180;
  g.cells[3].h = 38;
  advance(g, 175);
  fired(g, 'Chain flare');
  assert.ok(g.cells[3].h < 38);
  const h = field(['boiler', 'geyser'], ['frost']);
  h.cells[0].h = 140;
  advance(h);
  const first = h.removed;
  assert.ok(first > h.towers[0].burst);
  advance(h, 12);
  assert.ok(h.removed > first);
  fired(h, 'Steam field');
  const j = field(['boiler']);
  j.f.hazard = 'cold';
  j.cells[0].h = 100;
  advance(j);
  assert.ok(Math.abs(j.removed - j.towers[0].burst * 0.7) < 1e-6);
});

test('orchard repairs with collected water, willow grafts and loses its link on sale', () => {
  const g = field(['grove', 'orchard']);
  g.cells[0].h = 48;
  advance(g, 65);
  assert.ok(g.hp > 80 && g.towers[0].earned > 0);
  fired(g, 'Nectar');
  const h = field(['grove', 'willow'], ['pump', '', 280]);
  h.cells[3].h = 12;
  advance(h);
  assert.equal(h.cells[3].cold, 0.3);
  fired(h, 'Graft');
  h.towers[1] = null;
  refreshLinks(h);
  advance(h);
  assert.equal(h.cells[3].cold, 0);
  assert.equal(h.towers[0].graft, -1);
});

test('groves cap their earnings each wave, even with deep roots', () => {
  for (const [spec, max] of [
    ['', 8],
    ['willow', 6],
    ['orchard', 14],
  ]) {
    for (const multiplier of [1, 2]) {
      const g = field(['grove', spec]);
      if (multiplier === 2) g.bonuses.push('leaf');
      const t = g.towers[0];
      updateRange(g, t);
      const before = g.coins;
      g.hp = 0;
      g.cells[0].h = 1000;
      advance(g, 960);
      assert.equal(g.hp, 0);
      assert.equal(g.coins - before, max * multiplier);
      assert.equal(t.earned, t.goldLimit);
      beginTower(g, t);
      advance(g, 300);
      assert.ok(t.earned > 0 && g.coins > before + max * multiplier);
    }
  }
});

test('only extra pumps or groves cause crowding and a sale restores full throughput', () => {
  for (const kind of ['pump', 'grove']) {
    const g = field([kind], [kind], [kind], ['frost'], ['frost'], ['frost']);
    const t = g.towers[0];
    const base = kind === 'pump' ? t.pump : t.intake;
    g.cells[0].h = 100;
    advance(g);
    assert.ok(Math.abs(g.removed - 2.5 * base * dt) < 1e-8);
    if (kind === 'grove') assert.equal(t.store, Math.round((t.baseStore * 2.5) / 3));
    assert.match(describe(t), /Crowding/);
    assert.equal(g.towers[3].efficiency, 1);
    g.towers[1] = null;
    refreshLinks(g);
    advance(g);
    assert.equal(t.efficiency, 1);
    if (kind === 'grove') assert.equal(t.store, t.baseStore);
    assert.ok(Math.abs(g.removed - 4.5 * base * dt) < 1e-8);
  }
});

test('crowding during a wave preserves water already collected by roots', () => {
  const g = field(['grove'], ['grove']);
  g.cells[0].h = 500;
  advance(g, 180);
  const first = g.towers[0];
  assert.equal(first.tank, first.store);
  const third = { id: 2, x: 1200, y: 0, kind: 'grove', level: 1 };
  g.towers.push(third);
  updateRange(g, third);
  refreshLinks(g);
  const before = g.removed;
  assert.ok(first.tank > first.store);
  advance(g, 30);
  assert.equal(g.removed, before);
  advance(g, 180);
  assert.ok(g.removed > before);
});

test('mills harvest moving water only, power does not stack and relay extends to one more tower', () => {
  const g = field(['mill', 'flywheel'], ['mill', '', 50], ['pump', '', 180]);
  g.cells[0].h = 100;
  g.cells[0].v = 0;
  advance(g, 60);
  assert.equal(g.towers[2].boost, 0);
  g.cells[0].v = 60;
  g.cool = 12;
  advance(g, 65);
  assert.equal(g.cool, 7);
  fired(g, 'Overdrive');
  assert.equal(g.towers[2].boost, g.towers[0].power);
  const h = field(['mill', 'grid'], ['pump', '', 440], ['pump', '', 610]);
  h.cells[0].h = 20;
  advance(h, 60);
  fired(h, 'Relay');
  assert.equal(h.towers[2].boost, 0.5 * h.towers[0].power);
});

test('cistern storage fills once, linked pumps make room, capstones catch distant or excess water', () => {
  for (const linked of [true, false]) {
    const g = field(['cistern'], ...(linked ? [['pump', '', 280]] : []));
    g.cells[0].h = 200;
    advance(g, 600);
    const t = g.towers[0];
    assert.equal(t.tank, t.store);
    if (linked) assert.ok(g.removed > t.store + 10);
    else assert.equal(g.removed, t.store);
  }
  const h = field(['cistern', 'silo']);
  h.cells[4].h = 80;
  advance(h, 60);
  assert.ok(Math.abs(h.removed - 9) < 1e-5);
  fired(h, 'Storm hatch');
  const j = field(['cistern', 'aquifer']);
  j.cells[0].h = 240;
  advance(j, 190);
  fired(j, 'Sinkhole');
  assert.ok(j.removed > j.towers[0].store + 32);
});

test('both workshop paths finish the final flood on all rivers with exact water accounting', () => {
  for (const map of Object.keys(maps))
    for (const path of [0, 1]) {
      const g = new Flood(
        map,
        'normal',
        ['mill', 'cistern', 'echo', 'chill', 'spill', 'mirror', 'wake'],
        true,
      );
      g.bonuses = ['leaf', 'whirl', 'slap'];
      g.wave = CAMPAIGN_LENGTH;
      const layout = ['pump', 'grove', 'mill', 'boiler', 'frost', 'pump', 'cistern', 'mill'];
      // Let Aquifer take the first crest. Silo guards a downstream bend and
      // can still catch remote surges after the wave has passed its inlet.
      if (path === 1) [layout[0], layout[6]] = [layout[6], layout[0]];
      for (const [id, kind] of layout.entries()) {
        const branch = specs[kind][path].id;
        assert.ok(g.build(id, kind) && g.upgrade(id, branch) && g.upgrade(id));
        assert.equal(g.towers[id].spec, branch);
      }
      g.start();
      const events = new Set();
      for (let i = 0; g.mode === 'running' && i < 7200; i++) {
        if (i % 30 === 0 && g.water > 10) {
          const pt = g.cells.reduce((a, b) => (a.h > b.h ? a : b));
          if (!g.cool) g.cast(pt.x, pt.y);
          if (g.vortex) g.move(pt.x, pt.y);
          if (!g.slapCool) g.slap(pt.x, pt.y);
        }
        if (i % 300 === 0) g.setRoute(Math.floor(i / 300) % 3);
        g.step();
        for (const event of g.events) if (event.type === 'cap') events.add(event.label);
        g.events.length = 0;
        assert.ok(Math.abs(g.injected - g.water - g.removed - g.leaked) < 1e-5, map + ' water drift');
      }
      assert.ok(events.size > 1, map + ' capstones');
      assert.equal(g.mode, 'won', map + ' path ' + path);
    }
});
