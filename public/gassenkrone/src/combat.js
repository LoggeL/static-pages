'use strict';
// Die Simulation läuft in 60 Schritten pro Spielsekunde. Die Koordinaten
// bleiben von Kamera, Pixelzahl und Darstellungsmodus unabhängig.
const BW = 1120,
  BH = 467;
let b = null,
  ctx,
  raf = 0,
  elapsedFrame = 0,
  acc = 0;

// Auf jeder Seite gilt dieselbe Epochenstärke für Truppen, Tore und Magie.
// Gefechte in derselben Epoche dauern damit auch später ähnlich lange.
const eraPower = [1, 2.3, 5.29, 12.17];
const garrisons = [
  // Ausbildung, Torleben, Sekunden zwischen Verstärkungen, Reihenfolge der Truppen
  { drill: 0.76, gate: 205, pace: 5.4, ranks: [0, 0, 1, 0, 1] },
  { drill: 0.9, gate: 245, pace: 4.7, ranks: [0, 1, 0, 0, 1] },
  { drill: 0.99, gate: 300, pace: 4.35, ranks: [0, 1, 0, 2, 1] },
  { drill: 1.08, gate: 330, pace: 4, ranks: [0, 1, 2, 0, 1, 0] },
  { drill: 1.18, gate: 365, pace: 3.65, ranks: [2, 0, 1, 1, 0, 1] },
  { drill: 1.28, gate: 410, pace: 3.45, ranks: [2, 1, 0, 1, 2, 0, 0] },
  { drill: 1.45, gate: 480, pace: 3.1, ranks: [2, 1, 0, 2, 1, 1, 0] },
];

function troopStats(i, era = s.era, team = 0, placeId = 0) {
  const m = soldiers[i],
    scale = eraPower[era];
  const drill = garrisons[placeId].drill;
  const hpFactor = team ? drill : 1 + (techBonus('hp') + Math.min(60, armor() * 3)) / 100;
  const atkFactor = team ? drill : 1 + ((s.lv.barracks - 1) * 6 + clanBonus(1) + techBonus('damage')) / 100;
  const dmg = Math.round(m.dmg * scale * atkFactor);
  return {
    hp: Math.round(m.hp * scale * hpFactor),
    dmg,
    atk: dmg,
    speed: m.speed,
    cost: m.cost,
    delay: m.delay,
    // Die zweite Reihe kann aus der Distanz angreifen. Die Front bleibt
    // mindestens eine Figurenbreite vom Gegner entfernt.
    reach: i === 1 ? m.reach + 12 + era * 5 : 51,
  };
}
function gateHealth(level = s.lv.hall, era = s.era) {
  return Math.round((260 + 55 * level) * eraPower[era]) + cityPlotBonus('gate');
}
function difficulty(placeId) {
  const p = places[placeId];
  const delta = p.era - s.era;
  const report = (label, tone, hint) => ({ label, tone, hint, delta });
  if (delta >= 2)
    return report(
      'Übermächtig',
      'dire',
      'Dieser Gegner ist dir mehrere Zeitalter voraus. Erforsche zuerst neue Technologien.',
    );
  if (delta > 0)
    return report(
      'Schwer',
      'hard',
      'Eine Epoche Vorsprung macht die gegnerischen Truppen deutlich stärker. Entwickle deine Siedlung weiter.',
    );
  if (delta < 0)
    return report('Leicht', 'easy', 'Deine Truppen und dein Tor profitieren vom Vorsprung deiner Siedlung.');
  const own = troopStats(0),
    foe = troopStats(0, p.era, 1, placeId);
  const ratio = Math.sqrt((own.hp * own.dmg) / (foe.hp * foe.dmg));
  if (ratio > 1.23 && placeId < 5)
    return report('Vorteil', 'easy', 'Deine Truppen sind den Verteidigern im direkten Vergleich überlegen.');
  if (ratio < 0.89 || (placeId >= 3 && !s.army[2]) || s.army[1] < 2)
    return report(
      'Fordernd',
      'hard',
      'Verstärke dein Heer mit schweren Einheiten und Fernkämpfern. Forschung verbessert ihre Werte.',
    );
  return report(
    'Ausgeglichen',
    'even',
    'Setze den Runensturm gegen eine Gruppe ein. Nutze den Ansturm, sobald sich deine Truppen dem Tor nähern.',
  );
}
function gate(team, max) {
  return { team, x: team ? 1030 : 90, y: 375, hp: max, max, flash: 0, base: true };
}
function battleState(id) {
  const foeAge = places[id].era;
  return {
    id,
    time: 0,
    speed: 1,
    started: false,
    paused: false,
    done: false,
    mut: 68,
    renown: 0,
    age: s.era,
    foeAge,
    cast: 0,
    rush: 0,
    cd: [0, 0, 0],
    gates: [gate(0, gateHealth()), gate(1, Math.round(garrisons[id].gate * eraPower[foeAge]))],
    units: [],
    missiles: [],
    fx: [],
    wave: 0,
    enemyAt: 0.1,
    serial: 0,
  };
}
const alive = (team) => b.units.some((u) => u.team === team && u.hp > 0);
const deployed = (i) => b.units.filter((u) => !u.team && u.type === i && u.hp > 0).length;
const available = (i) => Math.max(0, s.army[i] - deployed(i));
const moraleRate = () => 6.4 + 0.55 * b.age;
const rushNeed = () => 35;
const canRush = () => b.started && !b.done && !b.paused && b.renown >= rushNeed() && b.rush <= 0 && alive(0);
const canCast = () => b.started && !b.done && !b.paused && b.cast <= 0 && alive(1);

// Zwei gestaffelte Reihen lassen Nahkämpfer an Schützen vorbeiziehen.
// Am Tor wartet eine Verstärkung, bis der Aufstellplatz frei ist.
const fileOf = (type) => (type === 1 ? 0 : 1);
const spacing = (a, b) => (a === 2 || b === 2 ? 50 : 44);
function hasRoom(type, team) {
  const start = b.gates[team].x;
  return !b.units.some(
    (u) =>
      u.team === team &&
      u.hp > 0 &&
      fileOf(type) === fileOf(u.type) &&
      Math.abs(u.x - start) < spacing(type, u.type),
  );
}
function canDeploy(i) {
  return !b.done && !b.paused && available(i) > 0 && b.mut >= soldiers[i].cost && b.cd[i] <= 0 && hasRoom(i, 0);
}
function spawn(type, team) {
  const era = team ? b.foeAge : b.age;
  const m = troopStats(type, era, team, b.id);
  const index = b.serial++;
  b.units.push({
    team,
    type,
    era,
    hp: m.hp,
    max: m.hp,
    atk: m.atk,
    x: b.gates[team].x,
    y: 375 + (fileOf(type) ? 15 : -16),
    step: 0,
    moving: true,
    cd: 0,
    swing: 0,
    flash: 0,
    index,
    speed: m.speed,
    reach: m.reach,
    delay: m.delay,
  });
}
function floatAt(x, y, text, color, life = 0.78) {
  b.fx.push({ x, y, text, color, life, left: life });
}
function damage(target, num) {
  if (target.hp <= 0) return;
  const d = Math.min(Math.round(num), target.hp);
  target.hp -= d;
  target.flash = 0.14;
  if (s.motion || target.base)
    floatAt(
      target.x,
      target.y - (target.base ? 97 : target.type === 2 ? 89 : 76),
      '-' + d,
      target.team ? '#ffdead' : '#c3ebff',
    );
  if (target.hp <= 0 && !target.base) {
    if (target.team) {
      b.renown = Math.min(100, b.renown + 7);
      b.mut = Math.min(100, b.mut + 4);
    }
    if (s.motion)
      for (let i = 0; i < 7; i++)
        b.fx.push({
          x: target.x,
          y: target.y - 18,
          dx: Math.sin(i * 2.7) * 50,
          dy: -30 - i * 14,
          life: 0.56,
          left: 0.56,
          color: target.team ? '#ffae65' : '#91ceff',
        });
  }
}
function deploy(i) {
  if (!canDeploy(i)) return false;
  b.started = true;
  b.mut -= soldiers[i].cost;
  b.cd[i] = [0.74, 1.15, 1.6][i];
  spawn(i, 0);
  return true;
}
function cast() {
  if (!canCast()) return false;
  b.cast = 16;
  const power = (25 + Math.min(49, attack() * 1.08)) * eraPower[b.age];
  for (const u of b.units.filter((u) => u.team && u.hp > 0)) {
    b.fx.push({ bolt: true, x: u.x, y: u.y, life: 0.46, left: 0.46, color: '#dca1ff' });
    damage(u, power);
  }
  chime('cast');
  return true;
}
function rush() {
  if (!canRush()) return false;
  b.renown -= rushNeed();
  b.rush = 8;
  floatAt(BW / 2, 185, 'Ansturm!', '#ffec92', 1.45);
  chime('reward');
  return true;
}
function reinforce() {
  if (b.time < b.enemyAt) return;
  const { pace, ranks } = garrisons[b.id];
  const type = ranks[b.wave % ranks.length];
  if (!hasRoom(type, 1) || b.units.filter((u) => u.team).length >= 15) return;
  spawn(type, 1);
  b.wave++;
  b.enemyAt = b.time + pace - Math.min(0.55, b.time / 165);
}
function advanceUnit(u, dt) {
  const dir = u.team ? -1 : 1;
  let objective = b.gates[1 - u.team],
    dist = Math.abs(objective.x - u.x),
    space = Infinity;
  for (const v of b.units) {
    if (v === u || v.hp <= 0) continue;
    const dx = (v.x - u.x) * dir;
    if (v.team === u.team) {
      if (dx > 0 && fileOf(v.type) === fileOf(u.type)) space = Math.min(space, dx - spacing(v.type, u.type));
    } else if (dx >= 0 && dx < dist) {
      objective = v;
      dist = dx;
    }
  }
  u.cd = Math.max(0, u.cd - dt);
  u.swing = Math.max(0, u.swing - dt);
  u.flash = Math.max(0, u.flash - dt);
  const rushActive = !u.team && b.rush > 0;
  u.moving = false;
  if (dist > u.reach + 0.001) {
    const by = Math.min(u.speed * dt * (rushActive ? 1.4 : 1), dist - u.reach, space);
    if (by > 0) {
      u.x += dir * by;
      u.step += by * 0.18;
      u.moving = true;
    }
  } else if (u.cd <= 0) {
    // Schwere Einheiten halten die Front. Am Tor zählen Nahkämpfer
    // besonders, Fernkämpfer zielen effizienter auf ungepanzerte Gegner.
    const impact = objective.base ? [1.12, 0.7, 1.42][u.type] : u.type === 1 && objective.type === 2 ? 0.72 : 1;
    const strike = u.atk * (rushActive ? 1.35 : 1) * impact;
    if (u.type === 1) {
      const flight = Math.max(0.15, dist / 490);
      b.missiles.push({ x: u.x, y: u.y - 39, target: objective, d: flight, left: flight, strike });
    } else damage(objective, strike);
    u.cd = u.delay;
    u.swing = 0.41;
  }
}
function simulate(dt) {
  if (!b.started || b.done || b.paused) return;
  b.time += dt;
  if (b.time > 150 - 1e-8) b.time = 150;
  b.mut = Math.min(100, b.mut + dt * moraleRate());
  b.renown = Math.min(100, b.renown + dt * 0.88);
  b.cast = b.cast > dt + 1e-8 ? b.cast - dt : 0;
  b.rush = b.rush > dt + 1e-8 ? b.rush - dt : 0;
  for (let i = 0; i < 3; i++) b.cd[i] = Math.max(0, b.cd[i] - dt);
  for (const gate of b.gates) gate.flash = Math.max(0, gate.flash - dt);
  reinforce();
  for (const u of b.units) if (u.hp > 0) advanceUnit(u, dt);
  for (const shot of b.missiles) {
    shot.left -= dt;
    if (shot.left <= 0) damage(shot.target, shot.strike);
  }
  b.missiles = b.missiles.filter((v) => v.left > 0);
  b.units = b.units.filter((v) => v.hp > 0);
  for (const f of b.fx) f.left -= dt;
  b.fx = b.fx.filter((v) => v.left > 0);
  if (b.time >= 150 || b.gates.some((g) => g.hp <= 0)) b.done = true;
}
