// Messende Tests für src/sim/fluid.js:  node --test tests/fluid.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Terrain, polar, radiusOf, angleOf } from '../src/sim/terrain.js';
import { FluidSim } from '../src/sim/fluid.js';
import { CX, CY, DT, SKY_R, ICE_SECONDS, MAX_PARTICLES } from '../src/config.js';

function basins(base = 44, amp = 6) {
  const terrain = new Terrain();
  terrain.setPlanet((a) => base + amp * Math.cos(3 * a));
  return terrain;
}

function sea(terrain = basins(), level = 49) {
  const sim = new FluidSim(terrain);
  sim.fill((x, y) => radiusOf(x, y) < level);
  return sim;
}

const run = (sim, seconds, each) => {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) {
    each?.((i + 1) * DT, i);
    sim.step(DT);
  }
};

function moonAt(sim, angle, r, force, vx = 0, vy = 0) {
  const p = polar(angle, r);
  sim.setMoon({ x: p.x, y: p.y, vx, vy, force, radius: 20 });
  return p;
}

// Wasseroberfläche (äußerster Radius mit Dichte) entlang eines Strahls, 0 = trocken.
function surfaceAt(sim, angle) {
  for (let r = SKY_R; r > 30; r -= 0.1) {
    const p = polar(angle, r);
    if (sim.sample(p.x, p.y).density > 0.5) return r;
  }
  return 0;
}

function checkSane(sim, label) {
  for (let p = 0; p < sim.count; p++) {
    const x = sim.x[p];
    const y = sim.y[p];
    assert.ok(Number.isFinite(x + y + sim.vx[p] + sim.vy[p]), `${label}: NaN bei Partikel ${p}`);
    assert.ok(radiusOf(x, y) <= SKY_R + 1e-3, `${label}: außerhalb der Hülle`);
    if (sim.state[p] === 0) {
      assert.ok(sim.terrain.dist(x, y) >= -1e-3, `${label}: Partikel im Gelände (${sim.terrain.dist(x, y)})`);
    }
  }
}

const MID = Math.PI / 3; // Mitte einer Mulde

test('Ruhe: Volumen, Dichte und Oberfläche bleiben über 20 s erhalten', () => {
  const sim = sea();
  const n = sim.count;
  const angles = [MID, Math.PI, -MID];
  const before = angles.map((a) => surfaceAt(sim, a));
  run(sim, 20);
  checkSane(sim, 'Ruhe');
  const after = angles.map((a) => surfaceAt(sim, a));
  let rho = 0;
  let m = 0;
  for (let p = 0; p < sim.count; p++) {
    const r = radiusOf(sim.x[p], sim.y[p]);
    if (r < surfaceAt(sim, angleOf(sim.x[p], sim.y[p])) - 2 && sim.terrain.dist(sim.x[p], sim.y[p]) > 1.5) {
      const d = sim.sample(sim.x[p], sim.y[p]).density;
      rho += d;
      m++;
    }
    if (m >= 800) break;
  }
  rho /= m;
  console.log(`  n=${n} Oberfläche vorher ${before.map((v) => v.toFixed(2))} nachher ${after.map((v) => v.toFixed(2))}`
    + ` Dichte innen ${rho.toFixed(3)} Energie ${sim.stats.energy.toFixed(4)}`);
  assert.equal(sim.count, n);
  after.forEach((v, i) => assert.ok(Math.abs(v - before[i]) < 0.8, `Oberfläche ${before[i]} → ${v}`));
  assert.ok(rho > 0.93 && rho < 1.08, `Dichte ${rho}`);
  assert.ok(sim.stats.energy < 0.15, `Meer unruhig: ${sim.stats.energy}`);
  assert.equal(sim.stats.splashes.length, 0);
});

test('Flutberg nach 1 s, Wasserkugel nach 2 s, folgt dem Mond mit 40 Zellen/s und fliegt weiter', () => {
  const sim = sea();
  run(sim, 2);
  const s0 = surfaceAt(sim, MID);
  const mr = s0 + 8;
  run(sim, 1, () => moonAt(sim, MID, mr, 1));
  const bulge = surfaceAt(sim, MID) - s0;
  run(sim, 1, () => moonAt(sim, MID, mr, 1));
  let p = polar(MID, mr);
  const ball = sim.countInCircle(p.x, p.y, 9);

  let angle = MID;
  let worst = Infinity;
  const w = 40 / (mr + 6);
  run(sim, 2.2, (t, i) => {
    // erst abheben, dann mit 40 Zellen/s um den Planeten, in der Mitte abrupt wenden
    const dir = i < 66 ? 1 : -1;
    angle += dir * w * DT;
    if (i > 0) {
      const q = polar(angle - dir * w * DT, mr + 6);
      worst = Math.min(worst, sim.countInCircle(q.x, q.y, 11));
    }
    moonAt(sim, angle, mr + 6, 1, -Math.sin(angle) * 40 * dir, Math.cos(angle) * 40 * dir);
  });

  // Schwung beim Loslassen
  run(sim, 0.5, () => {
    angle -= w * DT;
    moonAt(sim, angle, mr + 14, 1, Math.sin(angle) * 40, -Math.cos(angle) * 40);
  });
  p = polar(angle, mr + 14);
  const momentum = () => {
    let vx = 0;
    let vy = 0;
    let c = 0;
    for (let i = 0; i < sim.count; i++) {
      if (radiusOf(sim.x[i], sim.y[i]) < mr + 4) continue;
      vx += sim.vx[i];
      vy += sim.vy[i];
      c++;
    }
    return { speed: c ? Math.hypot(vx / c, vy / c) : 0, c };
  };
  const held = momentum();
  moonAt(sim, angle, mr + 14, 0);
  run(sim, 0.2);
  const free = momentum();
  let splashes = 0;
  run(sim, 5, () => { splashes += sim.stats.splashes.length; }); // fast auf Umlaufbahn: flacher, langer Bogen
  checkSane(sim, 'Kugel');
  console.log(`  Berg +${bulge.toFixed(1)} Zellen, Kugel ${ball}, Minimum beim Schwingen ${worst}, `
    + `Tempo gehalten ${held.speed.toFixed(0)} → frei ${free.speed.toFixed(0)}, Aufschläge ${splashes}`);
  assert.ok(bulge > 5, `Flutberg ${bulge}`);
  assert.ok(ball >= 300, `Kugel ${ball}`);
  assert.ok(worst >= 300, `Kugel zerrissen: ${worst}`);
  assert.ok(free.speed > 20, `kein Schwung: ${free.speed}`);
  assert.ok(splashes > 0, 'keine Aufschläge gemeldet');
});

test('Abstoßung gräbt eine Mulde', () => {
  const sim = sea();
  run(sim, 2);
  const s0 = surfaceAt(sim, MID);
  run(sim, 1.2, () => moonAt(sim, MID, s0 + 7, -1));
  const s1 = surfaceAt(sim, MID);
  checkSane(sim, 'Mulde');
  console.log(`  Oberfläche ${s0.toFixed(1)} → ${s1.toFixed(1)}`);
  assert.ok(s1 < s0 - 4);
});

test('60 s wildes Mondschwingen: stabil, kein NaN, nichts im Gelände', () => {
  const terrain = basins(42, 7);
  const pole = polar(-Math.PI / 2, 38);
  const tip = polar(-Math.PI / 2, 62);
  terrain.addCapsule(pole.x, pole.y, tip.x, tip.y, 1.2);
  const sim = sea(terrain, 51);
  const n = sim.count;
  let maxV = 0;
  const p = { x: CX, y: CY - 60 };
  run(sim, 60, (t, i) => {
    const angle = 2.4 * t + 3 * Math.sin(1.7 * t);
    const r = 52 + 20 * Math.sin(3.1 * t);
    const q = polar(angle, r);
    const force = Math.floor(t / 1.3) % 4 === 3 ? -1 : Math.floor(t / 4.1) % 3 === 2 ? 0 : 1;
    // gelegentliche Sprünge wie beim Neuansetzen des Fingers
    sim.setMoon({ x: q.x, y: q.y, vx: (q.x - p.x) / DT, vy: (q.y - p.y) / DT, force, radius: 20 });
    Object.assign(p, q);
    if (i % 90 === 45) sim.freeze(q.x, q.y, 3);
    if (i % 90 === 0) checkSane(sim, `Schwingen t=${t.toFixed(1)}`);
    for (let k = 0; k < sim.count; k += 7) maxV = Math.max(maxV, Math.hypot(sim.vx[k], sim.vy[k]));
  });
  checkSane(sim, 'Schwingen Ende');
  console.log(`  n=${n} max |v|=${maxV.toFixed(0)}`);
  assert.equal(sim.count, n);
  assert.ok(maxV < 100);
});

test('Partikel kleben nicht an steilen Wänden', () => {
  const terrain = basins();
  const a = polar(0, 40);
  const b = polar(0, 70);
  terrain.addCapsule(a.x, a.y, b.x, b.y, 3);
  const sim = new FluidSim(terrain);
  for (let r = 55; r <= 67; r += 4) {
    const q = polar(0.1, r);
    sim.addWater(q.x, q.y, 0, -6, 120, 2); // gegen die Wand geworfen
  }
  run(sim, 6);
  checkSane(sim, 'Wand');
  let high = 0;
  for (let p = 0; p < sim.count; p++) {
    // „kleben“ = nah an der Flanke, oberhalb des Meeres und fast ohne Bewegung (nicht im Flug)
    const r = radiusOf(sim.x[p], sim.y[p]);
    if (r > 55 && r < 69 && sim.terrain.dist(sim.x[p], sim.y[p]) < 1.5 && Math.hypot(sim.vx[p], sim.vy[p]) < 4) high++;
  }
  console.log(`  ${high} von ${sim.count} Partikeln kleben an der Wand`);
  assert.ok(high <= sim.count * 0.01);
});

test('Eis staut Wasser, lässt sich schmelzen und taut von selbst', () => {
  const terrain = new Terrain();
  terrain.setPlanet(() => 40);
  const w0 = polar(-0.45, 38);
  const w1 = polar(-0.45, 58);
  terrain.addCapsule(w0.x, w0.y, w1.x, w1.y, 1.5);

  const build = () => {
    const sim = new FluidSim(terrain);
    // Damm: erst Wasser entlang der Linie setzen, dann einfrieren
    sim.fill((x, y) => Math.abs(angleOf(x, y)) * radiusOf(x, y) < 2 && radiusOf(x, y) < 52);
    let frozen = 0;
    for (let r = 40; r <= 51; r += 1) {
      const q = polar(0, r);
      frozen += sim.freeze(q.x, q.y, 2.2);
    }
    sim.removeInCircle(CX, CY, SKY_R);
    sim.fill((x, y) => {
      const a = angleOf(x, y);
      const r = radiusOf(x, y);
      return a > -0.43 && a < -2.4 / r && r < 49;
    });
    return { sim, frozen };
  };

  const beyond = (sim) => {
    let c = 0;
    for (let p = 0; p < sim.count; p++) {
      if (sim.state[p] === 0 && angleOf(sim.x[p], sim.y[p]) > 0.04) c++;
    }
    return c;
  };

  const { sim, frozen } = build();
  const water = sim.countInCircle(CX, CY, SKY_R);
  run(sim, 10);
  checkSane(sim, 'Eis');
  const leaked = beyond(sim);
  console.log(`  Eis ${frozen}, Wasser ${water}, durchgesickert ${leaked}`);
  assert.ok(frozen > 100);
  assert.equal(leaked, 0);
  assert.equal(sim.totalWater(), water + frozen);

  run(sim, ICE_SECONDS - 10 + 1);
  assert.equal(sim.countInCircle(CX, CY, SKY_R), water + frozen, 'alles aufgetaut');
  run(sim, 3);
  assert.ok(beyond(sim) > water * 0.15, 'Wasser fließt nach dem Tauen');

  const second = build().sim;
  const q = polar(0, 45);
  assert.ok(second.melt(q.x, q.y, 20) > 100);
  run(second, 3);
  assert.ok(beyond(second) > water * 0.15);
});

test('Schwimmkörper: leicht schwimmt, schwer sinkt, fest verdrängt', () => {
  const sim = sea(basins(), 49);
  run(sim, 1);
  const make = (angle, r, density, extra = {}) => {
    const p = polar(angle, r);
    return { x: p.x, y: p.y, vx: 0, vy: 0, r: 2.5, density, moonPull: 0, ...extra };
  };
  const light = make(MID, 52, 0.4);
  const heavy = make(Math.PI, 52, 2);
  const fixed = make(-MID, 45, 1, { fixed: true });
  const whale = make(MID + 0.25, 50, 0.7, { r: 5 });
  const bodies = [light, heavy, fixed, whale];
  const fx = fixed.x;
  run(sim, 8, () => sim.coupleBodies(bodies, DT));
  checkSane(sim, 'Körper');
  const depth = (b) => surfaceAt(sim, angleOf(b.x, b.y) + 0.12) - radiusOf(b.x, b.y);
  console.log(`  leicht: nass ${light.wet.toFixed(2)} Tiefe ${depth(light).toFixed(1)} · `
    + `schwer: nass ${heavy.wet.toFixed(2)} grounded ${heavy.grounded} · Wal: nass ${whale.wet.toFixed(2)}`);
  assert.ok(light.wet > 0.2 && light.wet < 0.65, `leicht nass ${light.wet}`);
  assert.ok(!light.grounded);
  assert.ok(Math.hypot(light.vx, light.vy) < 2, 'leichter Körper kommt zur Ruhe');
  assert.ok(heavy.grounded && heavy.wet > 0.8, `schwer: ${heavy.wet} ${heavy.grounded}`);
  assert.ok(whale.wet > 0.4 && whale.wet < 0.9, `Wal nass ${whale.wet}`);
  assert.equal(fixed.x, fx);
  assert.equal(sim.countInCircle(fixed.x, fixed.y, fixed.r - 0.3), 0, 'Wasser verdrängt');

  // Wellen und Mond bewegen Körper
  const before = { x: light.x, y: light.y };
  light.moonPull = 0.6;
  run(sim, 1.5, () => {
    moonAt(sim, MID, 60, 1);
    sim.coupleBodies(bodies, DT);
  });
  assert.ok(radiusOf(light.x, light.y) > radiusOf(before.x, before.y) + 4, 'Boot wird mitgenommen');
});

test('Hilfsfunktionen: zählen, entfernen, hinzufügen, abtasten', () => {
  const sim = sea();
  run(sim, 1);
  const q = polar(MID, 43);
  const brute = (r) => {
    let c = 0;
    for (let p = 0; p < sim.count; p++) if ((sim.x[p] - q.x) ** 2 + (sim.y[p] - q.y) ** 2 <= r * r) c++;
    return c;
  };
  assert.equal(sim.countInCircle(q.x, q.y, 5), brute(5));
  assert.ok(Math.abs(sim.sample(q.x, q.y).density - 1) < 0.25);
  const n = sim.count;
  assert.equal(sim.removeInCircle(q.x, q.y, 5, 40), 40);
  assert.equal(sim.count, n - 40);
  const left = sim.countInCircle(q.x, q.y, 5);
  assert.equal(sim.removeInCircle(q.x, q.y, 5), left);
  assert.equal(sim.countInCircle(q.x, q.y, 5), 0);
  const air = polar(0, 75);
  assert.equal(sim.addWater(air.x, air.y, 3, 0, 200), 200);
  assert.ok(sim.countInCircle(air.x, air.y, 6) >= 195);
  assert.equal(sim.addWater(CX, CY, 0, 0, 10), 0, 'nicht ins Planeteninnere');
  sim.addWater(air.x, air.y, 0, 0, 1e6);
  assert.ok(sim.count <= MAX_PARTICLES);
  run(sim, 2);
  checkSane(sim, 'Überfüllung');
});

test('Geländeänderung schiebt Wasser heraus', () => {
  const sim = sea();
  run(sim, 1);
  const q = polar(MID, 41);
  sim.terrain.addCircle(q.x, q.y, 6);
  sim.step(DT);
  checkSane(sim, 'Basalt');
});

test('Leistung: step mit 10 000 Partikeln', () => {
  const sim = sea(basins(42, 7), 51.5);
  assert.ok(sim.count >= 10000, `${sim.count}`);
  sim.removeInCircle(CX, CY, SKY_R, sim.count - 10000);
  run(sim, 1);
  const times = [];
  for (let i = 0; i < 600; i++) {
    const a = i * 0.012;
    moonAt(sim, a, 58, 1, -Math.sin(a) * 40, Math.cos(a) * 40);
    const t0 = performance.now();
    sim.step(DT);
    times.push(performance.now() - t0);
  }
  const mean = times.reduce((s, v) => s + v, 0) / times.length;
  times.sort((a, b) => a - b);
  console.log(`  mittel ${mean.toFixed(2)} ms, p95 ${times[570].toFixed(2)} ms (${sim.count} Partikel)`);
  assert.ok(mean < 8, `${mean} ms`);
});
