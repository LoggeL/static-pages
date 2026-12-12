import { CREATURES as C, TYPES, STARS, waveAt, training, MODES, FIELD, WIDTH, rankBonuses } from './data.js';
import { gearStats } from './gear.js';
import { BURN_TIMES, PATTERNS, PHASE_LIMITS, SPELLS, WEAKNESS } from './skills.js';
import { active, battleSeed, random } from './game.js';

const STEP = 50;
const LIMIT = 45000;
const WALK = 300;
const cells = Array.from({ length: FIELD }, (_, i) => i);
const row = (p) => Math.floor(p / WIDTH);
const axial = (p) => (p % WIDTH) - Math.floor(row(p) / 2);
const distances = cells.map((a) =>
  cells.map((b) => {
    const x = axial(a) - axial(b),
      z = row(a) - row(b);
    return Math.max(Math.abs(x), Math.abs(z), Math.abs(x + z));
  })
);
export const dist = (a, b) => distances[a][b];
const neighbors = cells.map((p) => cells.filter((q) => dist(p, q) === 1));
const xAt = (p) => (p % WIDTH) + (row(p) % 2) / 2;
const toward = cells.map((p) =>
  cells.map((q) =>
    [...neighbors[p]].sort(
      (a, b) => dist(a, q) - dist(b, q) || Math.abs(xAt(a) - xAt(q)) - Math.abs(xAt(b) - xAt(q))
    )
  )
);
const healthy = (u) => u.hp > 0;
const weakest = (a, b) => a.hp / a.max - b.hp / b.max || a.hp + a.shield - b.hp - b.shield;
const strongest = (a, b) => b.atk - a.atk;
const nearby = (target, units, radius) => units.filter((u) => dist(target.pos, u.pos) <= radius);
const charged = (u, amount) => {
  u.mana = Math.max(0, Math.min(100, u.mana + amount));
};

// A new set of plain values keeps preview, replay and save completely independent.
function makeFighter(s, unit, bonuses, power) {
  const { id, pos = FIELD, star = 1 } = unit;
  const uid = unit.uid || Math.max(0, ...s.roster.map((u) => u.uid)) + 1;
  const c = C[id],
    enemy = uid < 0 || unit.enemy === true;
  const g = gearStats(unit);
  const bonus = (i) => (enemy ? 0 : bonuses[i]);
  const boost = (i, value) => (!enemy && s.relics.includes(i) ? value : 0);
  const scale = STARS[star] * (enemy ? power * MODES[s.mode].mult : 1 + training(s) / 100);
  const max = Math.round(c.hp * scale * (1 + ((c.role === 7 ? bonus(7) : 0) + boost(10, 18) + g.hp) / 100));
  const atk = Math.round(c.atk * scale * (1 + (bonus(0) + boost(0, 15) + g.atk) / 100));
  const delay = Math.round(c.delay / (1 + (bonus(3) + boost(9, 16) + g.speed) / 100));
  const shield = Math.round((max * (bonus(5) + boost(6, 25) + g.shield)) / 100);
  const mana = Math.min(100, (c.boss ? 25 : 8) + boost(1, 45) + g.mana);
  const powerUp = (1 + boost(11, 28) / 100) * (1 + g.skill / 100);
  return {
    uid,
    id,
    pos,
    star,
    enemy,
    face: enemy ? -1 : 1,
    phase: c.boss ? 1 : 0,
    hp: max,
    max,
    shield,
    mana,
    atk,
    delay,
    range: c.range,
    skill: powerUp * (c.role === 8 ? 1 + bonus(8) / 100 : 1),
    support: powerUp * (c.role === 9 ? 1 + bonus(9) / 100 : 1),
    crit: Math.min(100, (c.role === 6 ? bonus(6) : 0) + g.crit),
    drain: bonus(4) + boost(5, 16) + g.drain,
    energy: 23 + bonus(1) + g.energy,
    damage: 0,
    skillDamage: 0,
    casts: 0,
    taken: 0,
    healing: 0,
    shielding: shield,
    blocked: 0,
    stun: 0,
    burn: 0,
    haste: 0,
    weak: 0,
  };
}
function createTeam(s, party, bonuses) {
  const wave = waveAt(s.wave);
  return [...party, ...wave.foes].map((unit) => makeFighter(s, unit, bonuses, wave.power));
}
export function inspectFighter(s, unit) {
  // A bench preview receives the current bonuses but never unlocks a synergy.
  return makeFighter(s, unit, rankBonuses(active(s)), waveAt(s.wave).power);
}
export function fighters(s) {
  const party = active(s);
  return createTeam(s, party, rankBonuses(party));
}

// Find a free attack position, not the occupied cell of the enemy itself.
// Search in rings, favoring a straight route, but go around allies if necessary.
function nextStep(u, foes, grid) {
  const queue = [u.pos],
    first = new Int8Array(FIELD).fill(-1);
  first[u.pos] = u.pos;
  const goal = foes[0].pos;
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    for (const n of toward[p][goal]) {
      if (first[n] !== -1 || grid[n]) continue;
      first[n] = p === u.pos ? n : first[p];
      for (const f of foes) if (dist(n, f.pos) <= u.range) return first[n];
      queue.push(n);
    }
  }
  return -1;
}

export function simulate(s, record = true) {
  const party = active(s),
    bonus = rankBonuses(party),
    rng = { seed: battleSeed(s) };
  const units = createTeam(s, party, bonus);
  const own = units.filter((u) => !u.enemy),
    others = units.filter((u) => u.enemy);
  const allies = (u) => (u.enemy ? others : own).filter(healthy);
  const enemies = (u) => (u.enemy ? own : others).filter(healthy);
  const relic = (i) => s.relics.includes(i);
  const potion = relic(2),
    revive = relic(8);
  const grid = Array(FIELD).fill(null),
    frames = [],
    events = [],
    queue = new Map();
  const stats = new Map();
  let group = 0,
    time = 0,
    revived = false;
  for (const u of units) {
    grid[u.pos] = u;
    stats.set(u, {
      cd: 150 + Math.floor(random(rng) * 5) * STEP,
      target: null,
      baseDelay: u.delay,
      belowHalf: false,
      life: 0,
      nextHazard: 1050,
      clearAt: 0,
      movingUntil: 0,
    });
  }
  // Use seeded initiative without favoring the player when both sides act on one tick.
  const order = [...units];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random(rng) * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  function emit(type, a, detail) {
    if (record) events.push({ t: time, type, a: a.uid, ...detail });
  }
  function later(ms, fn) {
    const t = time + ms;
    if (!queue.has(t)) queue.set(t, []);
    queue.get(t).push(fn);
  }
  function move(a, to, duration, jump = false) {
    if (to < 0 || grid[to]) return;
    if (record) emit('move', a, { from: a.pos, to, duration, jump });
    a.face = Math.sign(xAt(to) - xAt(a.pos)) || a.face;
    stats.get(a).movingUntil = time + duration;
    grid[a.pos] = null;
    grid[to] = a;
    a.pos = to;
  }
  function heal(a, b, n, spell = false) {
    if (!b.hp) return;
    const value = Math.min(b.max - b.hp, Math.round(n * (spell ? a.support : 1)));
    if (value <= 0) return;
    b.hp += value;
    a.healing += value;
    if (record) emit('heal', a, { b: b.uid, value, spell });
  }
  function shield(a, b, n) {
    if (!b.hp) return;
    const value = Math.min(b.max - b.shield, Math.round(n * a.support));
    if (value <= 0) return;
    b.shield += value;
    a.shielding += value;
    if (record) emit('shield', a, { b: b.uid, value, spell: true });
  }
  function stun(b, ms) {
    if (!b.hp) return;
    b.stun = Math.max(b.stun, time + ms);
    emit('stun', b);
  }
  function kill(b) {
    const meta = stats.get(b);
    b.stun = b.burn = b.weak = b.haste = b.mana = 0;
    meta.life++;
    emit('death', b);
    if (!b.enemy && revive && !revived) {
      revived = true;
      b.hp = Math.round(0.55 * b.max);
      meta.cd = 400;
      meta.target = null;
      emit('revive', b, { value: b.hp });
    } else {
      grid[b.pos] = null;
    }
  }
  function hit(a, b, mult = 1, spell = true, dot = false, waveGroup = 0) {
    if (!b?.hp) return 0;
    const target = stats.get(b);
    const crit = !dot && a.crit > 0 && random(rng) * 100 < a.crit;
    const strong = TYPES[C[a.id].element].strong === C[b.id].element;
    // Escalation breaks otherwise perpetual duels between healers and guardians.
    const frenzy = 1 + Math.max(0, time - 22000) / 5000;
    const power =
      a.atk *
      mult *
      (spell ? a.skill : 1) *
      (strong ? 1.25 : 1) *
      (crit ? 1.7 : 1) *
      (a.weak > time ? 1 - WEAKNESS : 1) *
      frenzy;
    const value = Math.min(b.hp + b.shield, Math.max(1, Math.round(power)));
    const block = Math.min(value, b.shield),
      loss = value - block;
    b.shield -= block;
    b.blocked += block;
    b.hp -= loss;
    b.taken += loss;
    a.damage += value;
    if (spell) a.skillDamage += value;
    if (!dot) charged(b, 5);
    if (record) {
      const detail = { b: b.uid, value, crit, strong, spell, dot, block };
      if (waveGroup) detail.group = waveGroup;
      emit('damage', a, detail);
    }
    if (!b.hp) kill(b);
    else if (b.phase) {
      while (b.phase < 3 && b.hp <= b.max * PHASE_LIMITS[b.phase - 1]) {
        b.phase++;
        const pattern = PATTERNS[b.id];
        target.nextHazard = Math.min(target.nextHazard, Math.max(time + 150, target.clearAt));
        if (record)
          emit('phase', b, {
            id: b.id,
            phase: b.phase,
            name: pattern.titles[b.phase - 1],
            kind: pattern.kind,
            duration: 1100,
          });
      }
      if (!target.belowHalf && b.hp < b.max / 2) {
        target.belowHalf = true;
        if (b.id === 26) shield(b, b, b.max * SPELLS[26].shield);
        if (b.id === 25) {
          b.delay = Math.round(target.baseDelay * SPELLS[25].interval);
          target.cd *= SPELLS[25].interval;
        }
      }
    }
    if (a.drain) heal(a, a, (value * a.drain) / 100);
    if (a.id === 24) heal(a, a, value * (spell ? SPELLS[24].leech : SPELLS[24].passive), spell);
    return value;
  }
  function burn(a, b, scale) {
    if (!b.hp) return;
    const life = stats.get(b).life;
    b.burn = time + BURN_TIMES.at(-1);
    for (const dt of BURN_TIMES) {
      later(dt, () => {
        if (stats.get(b).life === life) hit(a, b, scale, true, true);
      });
    }
  }

  // A telegraph names fixed hexes, not victims. If a target walks away between
  // pulses it escapes. A unit entering the area takes the remaining pulse.
  function quakeRing(phase, radius) {
    return phase === 3 ? radius > 0 && radius <= 2 : radius === phase;
  }
  function quakeOrigin(a, foes) {
    // The boss may be standing behind an allied guard. Project the epicentre
    // just far enough for the ring to reach the closest line of attackers.
    let best = a.pos,
      bestDistance = Infinity,
      bestCount = 0;
    for (const p of cells) {
      const gap = dist(a.pos, p);
      if (gap > bestDistance) continue;
      const n = foes.filter((b) => quakeRing(a.phase, dist(p, b.pos))).length;
      if (n && (gap < bestDistance || n > bestCount)) {
        best = p;
        bestDistance = gap;
        bestCount = n;
        if (!gap) break;
      }
    }
    return best;
  }
  function hazardCells(a, foes, pattern, origin) {
    const { phase } = a;
    const density = (center) => nearby(center, foes, 1).length;
    const count = (axis, index) => foes.reduce((n, f) => n + Number(axis(f.pos) === index), 0);
    const column = (p) => p % WIDTH;
    const busiest = (axis) =>
      [...new Set(foes.map((f) => axis(f.pos)))].sort((i, j) => count(axis, j) - count(axis, i) || i - j);
    switch (pattern.kind) {
      case 'roots': {
        const center = foes.slice().sort((x, y) => density(y) - density(x) || strongest(x, y))[0].pos;
        return [center, ...neighbors[center]];
      }
      case 'fire': {
        const lanes = busiest(column).slice(0, phase);
        // Keep the advertised number of lanes even with one opponent left.
        for (let i = 1; lanes.length < phase && i < WIDTH; i++) {
          for (const j of [lanes[0] + i, lanes[0] - i]) {
            if (j >= 0 && j < WIDTH && !lanes.includes(j)) lanes.push(j);
            if (lanes.length === phase) break;
          }
        }
        return cells.filter((p) => lanes.includes(column(p)));
      }
      case 'stars':
        return foes
          .slice()
          .sort(strongest)
          .slice(0, phase + 1)
          .map((u) => u.pos);
      case 'tide': {
        const main = busiest(row)[0],
          rows = [main];
        if (phase === 3) {
          const adjacent = [main - 1, main + 1].filter((r) => r >= 0 && r < FIELD / WIDTH);
          rows.push(adjacent.sort((i, j) => count(row, j) - count(row, i))[0]);
        }
        return cells.filter((p) => rows.includes(row(p)));
      }
      case 'storm': {
        const targets = foes.slice().sort(strongest);
        const chain = [targets.shift().pos];
        while (targets.length && chain.length < phase * 2) {
          const p = chain.at(-1);
          targets.sort((x, y) => dist(p, x.pos) - dist(p, y.pos) || strongest(x, y));
          const next = targets.shift();
          if (dist(p, next.pos) > pattern.reach) break;
          chain.push(next.pos);
        }
        return chain;
      }
      case 'quake':
        return cells.filter((p) => quakeRing(phase, dist(p, origin)));
    }
  }
  function pushBack(a, b) {
    const meta = stats.get(b);
    if (!b.hp || time < meta.movingUntil) return;
    const backRow = row(b.pos) + (a.enemy ? 1 : -1);
    const space = neighbors[b.pos]
      .filter((p) => row(p) === backRow && !grid[p])
      .sort((p, q) => dist(q, a.pos) - dist(p, a.pos))[0];
    if (space === undefined) return;
    move(b, space, WALK);
    meta.cd = Math.max(meta.cd, WALK + STEP);
  }
  function hazard(a) {
    const { id, phase } = a,
      meta = stats.get(a),
      pattern = PATTERNS[id];
    const foes = enemies(a);
    if (!foes.length) return;
    const center = id === 32 ? quakeOrigin(a, foes) : a.pos;
    const marks = hazardCells(a, foes, pattern, center);
    const origin = id === 24 ? marks[0] : center;
    const duration = [1300, 1100, 900][phase - 1],
      linger = 800;
    const key = ++group;
    const event = record
      ? { id, phase, name: pattern.name, kind: pattern.kind, group: key, cells: marks, origin }
      : null;
    meta.nextHazard = time + [5100, 4200, 3300][phase - 1];
    meta.clearAt = time + duration + linger;
    if (record) emit('hazard', a, { ...event, duration, linger });
    function pulse(aftershock) {
      const power = pattern.power[phase - 1] * (aftershock ? 0.48 : 1);
      const there = enemies(a).filter((b) => marks.includes(b.pos));
      if (id === 30) there.sort((x, y) => row(y.pos) - row(x.pos));
      for (const b of there) {
        const life = stats.get(b).life;
        hit(a, b, power, true, aftershock, key);
        if (aftershock || !b.hp || life !== stats.get(b).life) continue;
        if (id === 24 && phase >= 2) stun(b, pattern.stun[phase - 1]);
        if (id === 26 && phase === 3) charged(b, -pattern.mana);
        if (id === 30 && phase >= 2) pushBack(a, b);
      }
    }
    later(duration, () => {
      // A prepared ground effect persists independently of its caster.
      if (record) emit('impact', a, { ...event, duration: linger });
      pulse(false);
      later(600, () => pulse(true));
    });
  }
  // All area effects are evaluated at impact. A moving target may leave a cluster.
  function special(a, b) {
    const friends = allies(a).sort(weakest),
      foes = enemies(a);
    if (!foes.length || !friends.length) return;
    const near = foes.sort((x, y) => dist(a.pos, x.pos) - dist(a.pos, y.pos));
    if (!b.hp) b = near[0];
    const centered = () => nearby(b, foes, 1);
    const ring = (r = 1) => nearby(a, foes, r);
    const closest = () => [
      b,
      ...foes.filter((x) => x !== b).sort((x, y) => dist(b.pos, x.pos) - dist(b.pos, y.pos)),
    ];
    const p = SPELLS[a.id];
    switch (a.id) {
      case 0:
        hit(a, b, p.damage);
        burn(a, b, p.dot);
        break;
      case 1:
      case 5:
        for (const x of centered()) hit(a, x, x === b ? p.damage : p.splash);
        if (p.stun) stun(b, p.stun);
        break;
      case 2:
        shield(a, a, p.shield * a.max);
        hit(a, b, p.damage);
        stun(b, p.stun);
        break;
      case 3:
      case 31: {
        const left = [...foes];
        const first = b;
        for (const scale of p.chain) {
          hit(a, b, scale);
          left.splice(left.indexOf(b), 1);
          if (!left.length) break;
          b = left.sort((x, y) => dist(b.pos, x.pos) - dist(b.pos, y.pos))[0];
        }
        if (p.stun) stun(first, p.stun);
        break;
      }
      case 4:
        heal(a, a, p.leech * hit(a, b, p.damage), true);
        break;
      case 6:
        shield(a, a, p.shield * a.max);
        for (const x of ring()) burn(a, x, p.dot);
        break;
      case 7:
        heal(a, friends[0], a.atk * p.heal, true);
        break;
      case 8:
        for (const x of closest().slice(0, p.targets)) {
          hit(a, x, x === b ? p.damage : p.splash);
          stun(x, p.stun);
        }
        break;
      case 9:
        for (const x of friends.slice(0, p.targets)) {
          shield(a, x, a.atk * p.ward);
          charged(x, p.mana);
        }
        break;
      case 10:
        hit(a, b, p.damage + p.execute * (1 - b.hp / b.max));
        break;
      case 11:
        b.shield = 0;
        b.weak = Math.max(b.weak, time + p.weak);
        hit(a, b, p.damage);
        break;
      case 12:
        for (const x of centered()) {
          if (x === b) hit(a, x, p.damage);
          burn(a, x, x === b ? p.dot : p.spread);
        }
        break;
      case 13:
        hit(a, b, b.hp / b.max < p.threshold ? p.execute : p.damage);
        break;
      case 14:
      case 18:
        for (const x of friends) heal(a, x, a.atk * p.heal, true);
        if (p.dot) burn(a, foes.sort(strongest)[0], p.dot);
        break;
      case 15:
      case 24:
        for (const x of ring(p.radius)) {
          hit(a, x, p.damage);
          stun(x, p.stun);
        }
        break;
      case 16:
        for (const x of friends.slice(0, p.targets)) {
          heal(a, x, a.atk * p.heal, true);
          if (x.haste <= time) stats.get(x).cd /= p.speed;
          x.haste = time + p.haste;
        }
        break;
      case 17:
        for (let i = 0; i < p.hits; i++) {
          if (!b.hp) b = near.find(healthy);
          if (!b) break;
          hit(a, b, p.damage);
        }
        break;
      case 19:
        for (const x of nearby(a, friends, 1)) shield(a, x, a.max * (x === a ? p.shield : p.cover));
        break;
      case 20:
        for (const x of closest()
          .filter((u) => dist(a.pos, u.pos) <= p.radius)
          .slice(0, p.targets))
          heal(a, a, p.leech * hit(a, x, x === b ? p.damage : p.splash), true);
        break;
      case 21:
        for (const x of closest().slice(0, p.targets)) hit(a, x, x === b ? p.damage : p.splash);
        stun(b, p.stun);
        break;
      case 22:
        for (const x of ring(p.radius)) x.weak = Math.max(x.weak, time + p.weak);
        heal(a, a, p.recovery * (a.max - a.hp), true);
        break;
      case 23:
        heal(a, friends[0], a.atk * p.heal, true);
        shield(a, friends[0], a.atk * p.ward);
        break;
      case 25:
        for (const x of foes) burn(a, x, p.dot);
        break;
      case 26:
        for (const x of foes) hit(a, x, p.damage);
        break;
      case 27:
        hit(a, b, p.damage);
        break;
      case 28:
        for (const x of ring()) {
          hit(a, x, p.damage);
          burn(a, x, p.dot);
        }
        break;
      case 29:
        for (const x of closest().slice(0, p.targets)) {
          const stolen = Math.min(x.mana, p.mana);
          charged(x, -stolen);
          charged(a, stolen);
          hit(a, x, p.damage);
        }
        break;
      case 30:
        for (const x of foes.sort(strongest).slice(0, p.targets)) {
          x.weak = Math.max(x.weak, time + p.weak);
          hit(a, x, p.damage);
        }
        break;
      case 32:
        shield(a, a, a.max * p.shield);
        for (const x of ring(p.radius)) hit(a, x, p.damage);
        break;
    }
  }
  function attack(a, b, spell, foes) {
    const meta = stats.get(a),
      life = meta.life;
    let ranged = a.range > 1,
      jump = false;
    if (spell) {
      a.mana = 0;
      a.casts++;
      if (a.id === 10 || a.id === 27) b = foes.sort(weakest)[0];
      if (a.id === 27) ranged = true;
      if (a.id === 28) b = foes.sort((x, y) => (a.enemy ? 1 : -1) * (row(y.pos) - row(x.pos)))[0];
      if (a.id === 10 || a.id === 28) {
        // Keep jumps inside the playable field, even when the backline is full.
        const landing = neighbors[b.pos]
          .filter((p) => !grid[p])
          .sort((p, q) => (a.enemy ? 1 : -1) * (row(q) - row(p)) || dist(p, a.pos) - dist(q, a.pos))[0];
        if (landing !== undefined && (a.id === 28 || dist(a.pos, b.pos) > 1)) {
          jump = true;
          move(a, landing, 400, true);
        }
      }
      if ([7, 9, 14, 16, 19, 23].includes(a.id)) b = allies(a).sort(weakest)[0];
      if (a.id === 18 || a.id === 30) b = foes.sort(strongest)[0];
    } else charged(a, a.energy);
    const duration = jump ? 400 : (ranged ? 200 + dist(a.pos, b.pos) * 50 : 150) + (spell ? 100 : 0);
    a.face = Math.sign(xAt(b.pos) - xAt(a.pos)) || a.face;
    if (record) emit('attack', a, { b: b.uid, duration, spell, ranged });
    meta.cd = Math.max(a.delay, duration + 100);
    meta.target = b.enemy !== a.enemy ? b : null;
    const targetLife = stats.get(b).life;
    later(duration, () => {
      if (spell) {
        if (a.hp && meta.life === life) special(a, b);
      } else if (targetLife === stats.get(b).life && (ranged || (a.hp && meta.life === life))) {
        hit(a, b, 1, false);
      }
    });
  }
  function act(a) {
    if (!a.hp) return;
    const meta = stats.get(a);
    a.delay = Math.round(
      meta.baseDelay *
        (a.haste > time ? 1 / SPELLS[16].speed : 1) *
        (a.id === 25 && meta.belowHalf ? SPELLS[25].interval : 1)
    );
    if (a.stun > time) return;
    if (a.phase && time >= meta.nextHazard) hazard(a);
    if (meta.cd > 0) meta.cd -= STEP;
    if (meta.cd > 0) return;
    const foes = enemies(a);
    if (!foes.length) return;
    const ready = a.mana >= 100;
    const spell = ready && (![7, 14].includes(a.id) || allies(a).some((x) => x.hp < x.max));
    const freeCast = spell && [7, 9, 10, 14, 16, 18, 23, 25, 26, 27, 28, 30].includes(a.id);
    let b = meta.target;
    if (!b?.hp || dist(a.pos, b.pos) > a.range) {
      foes.sort(
        (x, y) =>
          dist(a.pos, x.pos) - dist(a.pos, y.pos) ||
          Math.abs(xAt(x.pos) - xAt(a.pos)) - Math.abs(xAt(y.pos) - xAt(a.pos))
      );
      b = foes[0];
    }
    if (freeCast || dist(a.pos, b.pos) <= a.range) attack(a, b, spell, foes);
    else {
      const to = nextStep(a, foes, grid);
      if (to < 0) {
        meta.cd = 100;
        return;
      }
      move(a, to, WALK);
      meta.cd = WALK;
      meta.target = null;
    }
  }
  for (; time <= LIMIT; time += STEP) {
    if (time > 0) {
      const tasks = queue.get(time);
      if (tasks) {
        for (const fn of tasks) fn();
        queue.delete(time);
      }
      if (bonus[2] && time % 2000 === 0) for (const u of own) heal(u, u, (u.max * bonus[2]) / 100);
      if (potion && time % 3000 === 0) for (const u of own) heal(u, u, u.max * 0.05);
    }
    const done = !own.some(healthy) || !others.some(healthy) || time === LIMIT;
    if (time && !done) for (const a of order) act(a);
    if (record) frames.push({ t: time, units: units.map((u) => ({ ...u })) });
    if (done) break;
  }
  return { win: own.some(healthy) && !others.some(healthy), time, units, frames, events };
}
