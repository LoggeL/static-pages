// Mechanik der Wesen gegen die Fluid-Attrappe: node --test tests/entities.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { DT, CX, CY } from '../src/config.js';
import { Terrain, polar, radiusOf } from '../src/sim/terrain.js';
import { World, TUNING } from '../src/game/entities.js';
import { FakeSim, mockCtx } from './entities.fake.js';

const UP = -Math.PI / 2;

function setup(radiusFn = () => 46) {
  const terrain = new Terrain();
  terrain.setPlanet(radiusFn);
  const sim = new FakeSim(terrain);
  const events = [];
  const world = new World({ sim, terrain, emit: (name, data) => events.push({ name, ...data }) });
  const run = (seconds, each, moon = null) => {
    for (let t = 0; t < seconds; t += DT) {
      each?.(t);
      sim.step(DT);
      world.update(DT, typeof moon === 'function' ? moon() : moon);
    }
  };
  // Wasser über dem Fußpunkt eines Objekts nachfüllen
  const pour = (angle, r, n = 8, v = 0, spread = 1.5) => {
    const p = polar(angle, r);
    sim.addWater(p.x, p.y, -Math.cos(angle) * v, -Math.sin(angle) * v, n, spread);
  };
  const names = () => events.map((e) => e.name);
  return { terrain, sim, world, events, run, pour, names };
}

test('Objekte ohne r stehen auf der Oberfläche, mit r dort, wo verlangt', () => {
  const { world } = setup();
  const a = world.add({ type: 'house', angle: 0.4 });
  const b = world.add({ type: 'fire', angle: 0.4, r: 30 });
  assert.ok(Math.abs(a.r - 46) < 0.3);
  assert.equal(b.r, 30);
  assert.throws(() => world.add({ type: 'drache', angle: 0 }), /Unbekannt/);
});

test('Garten blüht durch Wasser, nicht ohne', () => {
  const { world, run, pour, names } = setup();
  const g = world.add({ type: 'garden', angle: UP, need: 150 });
  run(3);
  assert.equal(g.progress, 0);
  assert.equal(world.isWon(), false);
  run(4, () => pour(UP, g.r + 1.5, 3));
  assert.equal(g.done, true);
  assert.equal(world.isWon(), true);
  assert.deepEqual(world.goals().map((x) => [x.key, x.done, x.progress]), [['garden', true, 1]]);
  assert.ok(names().includes('bloom') && names().includes('goal'));
});

test('Feuer: Wasser löscht und verdampft, ohne Wasser erholt es sich langsam', () => {
  const { world, sim, run, pour, names } = setup();
  const f = world.add({ type: 'fire', angle: UP, kind: 'house', need: 150 });
  pour(UP, f.r + 2.8, 60);
  run(2);
  assert.ok(Math.abs(f.progress - 0.4) < 0.05, `progress ${f.progress}`);
  assert.equal(sim.totalWater(), 0, 'das Wasser ist verdampft');
  run(6);
  assert.ok(f.progress > 0.2 && f.progress < 0.35, `Erholung ${f.progress}`);
  run(3, () => pour(UP, f.r + 2.8, 3));
  assert.equal(f.done, true);
  assert.ok(names().includes('douse') && names().includes('extinguished'));
});

test('Eis im Feuer schmilzt und löscht', () => {
  const { world, sim, run, pour } = setup();
  const f = world.add({ type: 'fire', angle: UP, need: 80 });
  pour(UP, f.r + 2.8, 120);
  const p = polar(UP, f.r + 2.8);
  sim.freeze(p.x, p.y, 5);
  run(3);
  assert.equal(f.done, true);
});

test('Zisterne: Wasser 3 Sekunden halten; need wird auf das Fassungsvermögen begrenzt', () => {
  const { world, sim, run } = setup();
  const c = world.add({ type: 'cistern', angle: UP, r: 56, radius: 6, need: 99999 });
  run(0.1);
  assert.ok(c.need < Math.PI * 36 * 4 && c.need > 300, `need ${c.need}`);
  const p = polar(UP, 56);
  sim.addWater(p.x, p.y, 0, 0, c.need + 5, 5.5);
  run(2.5);
  assert.equal(c.done, false);
  assert.ok(c.progress > 0.8);
  run(1);
  assert.equal(c.done, true);
});

test('Schwimmer reisen zum Hafen; passende Art 1,5 s halten', () => {
  const { world, run, names } = setup();
  const boat = world.add({ type: 'boat', angle: UP });
  const whaleHarbor = world.add({ type: 'harbor', angle: UP, accepts: 'whale' });
  const harbor = world.add({ type: 'harbor', angle: UP + 0.3, accepts: 'boat' });
  run(2);
  assert.equal(harbor.done, false);
  const p = polar(UP + 0.3, 49);
  boat.body.x = p.x;
  boat.body.y = p.y;
  run(2);
  assert.equal(harbor.done, true);
  assert.equal(whaleHarbor.done, false, 'der Walhafen nimmt kein Boot');
  assert.equal(boat.docked, harbor);
  assert.ok(names().includes('arrive'));
  assert.deepEqual(world.goals().map((g) => g.key), ['harbor-whale', 'harbor-boat']);
});

test('Mond kann Boot und Wal nur im Wasser mitnehmen', () => {
  const { world, run, sim } = setup();
  const boat = world.add({ type: 'boat', angle: 0 });
  const whale = world.add({ type: 'whale', angle: 2 });
  run(1);
  assert.ok(boat.body.moonPull <= TUNING.boat.pullDry);
  assert.equal(whale.body.moonPull, 0);
  sim.addWater(boat.body.x, boat.body.y, 0, 0, 200, 3);
  run(0.2);
  assert.equal(boat.body.moonPull, TUNING.boat.pullWet);
});

test('Sternsplitter wird erst durch Wasser gesammelt', () => {
  const { world, run, pour, names } = setup();
  const s = world.add({ type: 'shard', angle: 1, r: 58 });
  run(1);
  assert.deepEqual(world.shards(), { found: 0, total: 1 });
  pour(1, 58, 6, 0, 0.8);
  run(0.1);
  assert.deepEqual(world.shards(), { found: 1, total: 1 });
  assert.equal(s.done, true);
  assert.equal(names().filter((n) => n === 'shard').length, 1);
  assert.equal(world.isWon(), false, 'ohne Ziele kein Sieg');
});

test('Wasserrad lädt nur durch bewegtes Wasser und entzündet den Leuchtturm', () => {
  const { world, sim, run, names } = setup();
  const tower = world.add({ type: 'lighthouse', angle: UP + 0.5, wheel: 'm' });
  const wheel = world.add({ type: 'wheel', angle: UP, id: 'm' });
  sim.addWater(wheel.x, wheel.y, 0, 0, 300, 4.5);
  run(6);
  assert.equal(wheel.charge, 0, 'ruhendes Wasser treibt nicht an');
  run(4, () => {
    for (let i = 0; i < sim.count; i++) {
      const dx = sim.x[i] - wheel.x;
      const dy = sim.y[i] - wheel.y;
      const d = Math.hypot(dx, dy) || 1;
      sim.x[i] = wheel.x + Math.max(-4, Math.min(4, dx));
      sim.y[i] = wheel.y + Math.max(-4, Math.min(4, dy));
      sim.vx[i] = (-dy / d) * 10;
      sim.vy[i] = (dx / d) * 10;
    }
  });
  assert.equal(wheel.powered, true);
  assert.equal(tower.done, true);
  assert.ok(names().includes('power') && names().includes('light'));
});

test('Lavaschlot: genug Wasser versiegelt ihn mit Basalt, Nachbarn rücken auf die neue Oberfläche', () => {
  const { world, terrain, run, pour, names } = setup();
  const v = world.add({ type: 'vent', angle: UP, need: 200 });
  const flower = world.add({ type: 'garden', angle: UP + 0.02 });
  const before = flower.r;
  const version = terrain.version;
  run(5, () => v.done || pour(UP, v.r + 1.8, 4));
  assert.equal(v.done, true);
  assert.ok(terrain.version > version);
  assert.ok(v.r > 47.5, `neue Kuppe ${v.r}`);
  assert.ok(flower.r > before + 1, `Garten steht jetzt auf ${flower.r}`);
  assert.ok(names().includes('rock') && names().includes('steam'));
});

test('Durstling: ruhiges Wasser nippt er nur, schnelles Wasser lässt ihn platzen', () => {
  const { world, sim, run, names } = setup();
  const d = world.add({ type: 'drinker', angle: UP, speed: 0 });
  run(2);
  const p = polar(d.angle + 0.06, 46.8);
  sim.addWater(p.x, p.y, 0, 0, 120, 1.2);
  run(2);
  assert.equal(d.done, false);
  // ein paar schnelle Spritzer reichen nicht (Regen muss eine Weile treffen) …
  sim.addWater(d.x, d.y, -20, 0, 30, 1.2);
  run(0.1);
  assert.equal(d.done, false);
  assert.ok(d.soak > 0.1 && d.progress > 0.1, 'er zeigt, dass es ihm zusetzt');
  // … ein richtiger Schwall schon
  sim.addWater(d.x, d.y, -20, 0, 120, 2);
  run(0.2);
  assert.equal(d.done, true);
  assert.ok(names().includes('burst'));
  assert.equal(d.body, null);
});

test('Durstling platzt auch, wenn der Mond ihn überschwemmt, und gibt das Wasser zurück', () => {
  const { world, sim, run, pour } = setup();
  const d = world.add({ type: 'drinker', angle: UP, speed: 0 });
  run(2);
  const flood = () => d.done || pour(d.angle, d.r + 0.5, Math.max(0, 200 - sim.countInCircle(d.x, d.y, 3.6)), 0, 3.4);
  run(4, flood);
  assert.equal(d.done, false, 'ohne Mond platzt er auch im Wasser nicht');
  run(4, flood, () => ({ x: d.x, y: d.y - 12, action: 1, tool: 'tide', radius: 20, cloud: 0 }));
  assert.equal(d.done, true);
  assert.ok(sim.countInCircle(CX, CY - 47, 20) >= TUNING.drinker.capacity * 0.9, 'Bauchinhalt spritzt heraus');
});

test('Meteore: Wasser in der Luft löscht, heiße zünden Häuser an', () => {
  const { world, sim, run, names } = setup();
  const h = world.add({ type: 'house', angle: UP });
  run(0.1);
  world.addProjectile('meteor', CX, CY - 70, 0, 0);
  for (let r = 54; r <= 66; r += 2) sim.addWater(CX, CY - r, 0, 0, 20, 1.5);
  run(4);
  assert.equal(h.state, 'ok');
  assert.ok(!names().includes('meteor'));
  assert.ok(names().includes('steam'));
  sim.removeInCircle(CX, CY - 60, 30);
  world.addProjectile('meteor', CX, CY - 70, 0, 0);
  run(4);
  assert.equal(h.state, 'burning');
  assert.ok(names().includes('meteor') && names().includes('ignite'));
});

test('Meteorschauer kündigt Einschläge an und wiederholt sich', () => {
  const { world, run, events } = setup();
  world.add({ type: 'meteors', every: 4 });
  run(30);
  const hits = events.filter((e) => e.name === 'meteor').length;
  assert.ok(hits >= 4 && hits <= 9, `${hits} Einschläge`);
});

test('Haus: längeres Überfluten ergibt genau ein drown, danach erholt es sich', () => {
  const { world, sim, run, names } = setup();
  const h = world.add({ type: 'house', angle: UP });
  const p = polar(UP, h.r + 2.2);
  sim.addWater(p.x, p.y, 0, 0, 90, 2);
  run(6);
  assert.equal(h.state, 'drowned');
  assert.equal(names().filter((n) => n === 'drown').length, 1);
  sim.removeInCircle(p.x, p.y, 6);
  run(6);
  assert.equal(h.state, 'ok');
});

test('Sonnenwurm: ruhendes Meer schadet nicht, geworfenes Wasser schon, Phasen bis zum Sieg', () => {
  const { world, sim, run, events, names } = setup();
  sim.fill((x, y) => radiusOf(x, y) < 50);
  const w = world.add({ type: 'wyrm', angle: UP, orbit: 66, hp: 900 });
  run(30);
  assert.equal(w.hp, 900, 'das Meer allein tut ihm nichts');
  assert.ok(sim.totalWater() > 500);
  let steps = 0;
  let maxStep = 0;
  run(90, () => {
    if (w.done || steps++ % 30) return;
    maxStep = Math.max(maxStep, 900 - w.hp);
    const s = w.segments[0];
    sim.addWater(s.x, s.y, 12, 0, 120, 2);
  });
  assert.equal(w.done, true, `Rest-HP ${w.hp}`);
  assert.ok(names().includes('hit') && names().includes('defeated'));
  assert.deepEqual(events.filter((e) => e.name === 'hit' && e.phase).map((e) => e.phase), [2, 3]);
  assert.equal(world.isWon(), true);
});

test('Sonnenwurm: ein einziger Riesenschwall erledigt ihn nicht', () => {
  const { world, sim, run } = setup();
  const w = world.add({ type: 'wyrm', angle: UP, orbit: 66 });
  run(0.1);
  sim.addWater(w.x, w.y, 12, 0, 3000, 8);
  run(0.5);
  assert.equal(w.hpMax, TUNING.wyrm.hp);
  assert.ok(w.hp > TUNING.wyrm.hp * 0.7, `HP ${w.hp}`);
});

test('Niederlage nur, wenn das Wasser wirklich nicht mehr reicht', () => {
  const { world, sim, run } = setup();
  sim.fill((x, y) => radiusOf(x, y) < 48 && y < CY);
  world.add({ type: 'garden', angle: 1.2, need: 150 });
  run(6);
  assert.equal(world.failReason(), null);
  sim.removeInCircle(CX, CY, 99);
  run(2);
  assert.equal(world.failReason(), null, 'erst nach kurzer Bedenkzeit');
  run(2);
  assert.match(world.failReason(), /Wasser/);
});

test('coupleBodies genau einmal je Schritt; Zeichnen aller Typen ohne NaN', () => {
  const { world, sim, run } = setup();
  sim.fill((x, y) => radiusOf(x, y) < 48);
  const types = ['garden', 'house', 'boat', 'whale', 'duck', 'drinker', 'shard', 'meteors'];
  types.forEach((type, i) => world.add({ type, angle: i * 0.5 }));
  world.add({ type: 'fire', angle: -1, kind: 'tree' });
  world.add({ type: 'fire', angle: -1.4 });
  world.add({ type: 'cistern', angle: UP, r: 58 });
  world.add({ type: 'harbor', angle: 0.4, accepts: 'whale' });
  world.add({ type: 'harbor', angle: 0.7, accepts: 'boat', r: 48 });
  world.add({ type: 'wheel', angle: 2.4, id: 'a' });
  world.add({ type: 'lighthouse', angle: 2.8, wheel: 'a' });
  world.add({ type: 'vent', angle: 3.1 });
  world.add({ type: 'wyrm', angle: -2 });
  run(1);
  assert.equal(sim.coupleCalls, 60);
  const ctx = mockCtx();
  const camera = { scale: 2.1, ox: 0, oy: 0, width: 360, height: 640, dpr: 1 };
  for (let k = 0; k < 40; k++) {
    run(0.7);
    world.draw(ctx, camera, k * 0.7);
  }
  assert.ok(ctx.calls > 1000);
  assert.equal(ctx.depth, 0, 'save/restore ausgeglichen');
});
