// Each defense chooses one branch at level 2. Its level 3 ability is free of
// randomness so a simulation preview and the real wave use the same rules.
const clamp = (x, lo, hi) => Math.min(hi, Math.max(x, lo));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const pct = (n) => Math.round(100 * n) + '%';

export const types = {
  pump: {
    name: 'Pump',
    cost: 60,
    range: 195,
    color: '#36dbbd',
    text: 'Steady suction. Also empties nearby cisterns so they can catch another surge.',
    hint: 'Steady suction',
  },
  frost: {
    name: 'Frost',
    cost: 45,
    range: 204,
    color: '#60cfff',
    text: 'Slows water in range. Boilers evaporate more water when it is chilled.',
    hint: 'Slows the flow',
  },
  boiler: {
    name: 'Boiler',
    cost: 90,
    range: 203,
    color: '#ff9448',
    text: 'Boils away pools in bursts. Deep and chilled water yield the strongest bursts.',
    hint: 'Steam bursts',
  },
  grove: {
    name: 'Grove',
    cost: 70,
    range: 200,
    color: '#93db52',
    text: 'Roots soak up surges and earn one coin per 4 water, up to 8 per wave.',
    hint: 'Soaks and earns',
  },
  mill: {
    name: 'Mill',
    cost: 70,
    range: 320,
    color: '#ffcf53',
    text: 'Moving water powers nearby towers. The strongest mill wins where their ranges overlap.',
    hint: 'Powers neighbors',
  },
  cistern: {
    name: 'Cistern',
    cost: 80,
    range: 182,
    color: '#bd99ff',
    text: 'Catches a surge in a tank. Link up to two nearby pumps to empty it during a wave.',
    hint: 'Stores a surge',
  },
};

function branch(id, name, desc, capName, capDesc) {
  return { id, name, desc, capName, capDesc };
}
export const specs = {
  pump: [
    branch(
      'pressure',
      'Surge motor',
      'Draw 45% more in deep water, 10% less in shallows.',
      'Water hammer',
      'Every 36 water pumped knocks a surge upstream.',
    ),
    branch(
      'screen',
      'Screened intake',
      'Gain 25% reach and filter out silt.',
      'Vacuum bank',
      'Save 28 unused suction for the next surge.',
    ),
  ],
  frost: [
    branch(
      'glacier',
      'Glacier',
      'Much stronger chill in a 15% smaller radius.',
      'Ice dam',
      'Hold a deep pool in place for 1.8s every 7s.',
    ),
    branch(
      'rime',
      'Rime',
      'Cover 16% more ground and resist heat. Lighter chill.',
      'Shatter',
      'Slap chilled water to shatter up to 24 water.',
    ),
  ],
  boiler: [
    branch(
      'jets',
      'Flash jets',
      'Fire almost twice as often in smaller bursts.',
      'Chain flare',
      'Every third burst sparks a second, distant blast.',
    ),
    branch(
      'geyser',
      'Geyser',
      'Boil 55% more when the target is slowed by 40% or more.',
      'Steam field',
      'A hot cloud keeps evaporating water for 2s.',
    ),
  ],
  grove: [
    branch(
      'orchard',
      'Orchard',
      'Earn up to 14 coins per wave. Roots drain 20% slower.',
      'Nectar',
      'Every 12 water absorbed repairs one dam point.',
    ),
    branch(
      'willow',
      'Willow',
      'Roots slow water by 30%. Earn up to 6 coins per wave.',
      'Graft',
      "Extend the slowdown into a nearby ally's range.",
    ),
  ],
  mill: [
    branch(
      'flywheel',
      'Flywheel',
      'Stronger power lasts up to 7s after the flow stops.',
      'Overdrive',
      'At full power, cut 5s off ability cooldowns every 8s.',
    ),
    branch(
      'grid',
      'Grid',
      'Reach 30% farther and spin up faster at lower power.',
      'Relay',
      'Linked allies pass half power to their neighbors.',
    ),
  ],
  cistern: [
    branch(
      'silo',
      'Silo',
      'Store 45% more with a 20% slower intake.',
      'Storm hatch',
      'When idle, catch up to 9 water/s anywhere on the map.',
    ),
    branch(
      'aquifer',
      'Aquifer',
      'Drain into bedrock even without a linked pump.',
      'Sinkhole',
      'A full tank opens a sinkhole for 32 water every 7s.',
    ),
  ],
};

export function price(kind, level) {
  return Math.round((types[kind].cost * [1, 0.87, 1.32][level]) / 5) * 5;
}

export function stats(kind, level, bonuses = [], spec = '') {
  const i = level - 1,
    b = (k) => bonuses.includes(k);
  if (level === 1) spec = '';
  const range =
    types[kind].range *
    (1 + i * 0.085) *
    (b('reach') ? 1.16 : 1) *
    (kind === 'frost' && b('snow') ? 1.28 : 1) *
    ({ screen: 1.25, glacier: 0.85, rime: 1.16, grid: 1.3 }[spec] || 1);
  const pump = [3.95, 6.65, 10.6][i] * (b('motor') ? 1.25 : 1);
  const slow = Math.min(
    0.86,
    [0.53, 0.67, 0.78][i] +
      (b('snow') ? 0.08 : 0) +
      (spec === 'glacier' ? 0.1 : spec === 'rime' ? -0.12 : 0),
  );
  const burst = Math.round([19, 34, 54][i] * (spec === 'jets' ? 0.61 : 1));
  const interval = (b('mist') ? 1.95 : 2.5) * (spec === 'jets' ? 0.56 : 1);
  const power = [0.33, 0.46, 0.59][i] * (spec === 'grid' ? 0.83 : 1);
  const store = Math.round(
    kind === 'cistern'
      ? [52, 82, 127][i] * (spec === 'silo' ? 1.45 : 1)
      : [22, 40, 70][i] * (b('leaf') ? 1.35 : 1),
  );
  const root =
    kind === 'cistern'
      ? spec === 'aquifer'
        ? [0, 3.2, 5][i]
        : 0
      : [1.8, 3.15, 5.25][i] * (spec === 'orchard' ? 0.8 : 1);
  const intake = kind === 'cistern' ? [26, 38, 53][i] * (spec === 'silo' ? 0.8 : 1) : root * 6;
  const gold = b('leaf') ? 2 : 1;
  const goldLimit = gold * (spec === 'orchard' ? 14 : spec === 'willow' ? 6 : 8);
  const readout = {
    pump: pump.toFixed(1) + ' water/s',
    frost: pct(slow) + ' slower',
    boiler: burst + ' per ' + Number(interval.toFixed(2)) + 's',
    grove: store + ' storage + ' + root.toFixed(1) + '/s',
    mill: 'Up to +' + pct(power) + ' power',
    cistern: store + ' storage' + (root ? ' + ' + root + '/s' : ''),
  }[kind];
  return { range, pump, slow, burst, interval, power, store, root, intake, gold, goldLimit, readout };
}

// Selection orders are cached when reach changes. A lane priority means
// prefer its cells, then use otherwise wasted capacity elsewhere in reach.
export function updateRange(g, t) {
  Object.assign(t, stats(t.kind, t.level, g.bonuses, t.spec));
  t.baseStore = t.store;
  t.zone = g.cells.filter((c) => distance(c, t) <= t.range).sort((a, b) => a.remain - b.remain);
  const laneFirst = (lane) => t.zone.filter((c) => c.p === lane).concat(t.zone.filter((c) => c.p !== lane));
  t.upperZone = laneFirst(1);
  t.lowerZone = laneFirst(2);
  if (!['front', 'deep', 'upper', 'lower'].includes(t.priority))
    t.priority = ['boiler', 'cistern'].includes(t.kind) ? 'deep' : 'front';
  if (t.charge == null) beginTower(g, t);
}

export function beginTower(g, t) {
  t.delay = t.tank = t.accrued = t.energy = t.charge = t.boost = t.age = t.bank = t.earned = 0;
  t.capDelay = t.bannerDelay = t.pressureCount = t.shots = t.nectar = t.freezeTime = t.steamTime = 0;
  t.frozenAt = t.steamAt = t.target = null;
  t.lastSlap = g.slaps || 0;
  t.efficiency ??= 1;
  t.penalty = weatherPenalty(g.f.hazard, t);
  t.total ??= 0;
}

function weatherPenalty(hazard, t) {
  if (hazard === 'warm' && t.kind === 'frost' && t.spec !== 'rime') return 0.65;
  if (hazard === 'silt' && t.kind === 'pump' && t.spec !== 'screen') return 0.65;
  if (hazard === 'cold' && t.kind === 'boiler') return 0.7;
  return 1;
}

const cap = (t, id) => t.level === 3 && t.spec === id;
function trigger(g, t, at = t) {
  if (t.bannerDelay > 0) return;
  t.bannerDelay = 2.7;
  g.emit('cap', { at, tower: t, label: specs[t.kind].find((v) => v.id === t.spec).capName });
}

export function refreshLinks(g) {
  const all = g.towers.filter(Boolean);
  // Pumps share one discharge pipe and groves draw on the same soil.
  // After two of a kind, each extra tower adds half the normal throughput.
  const counts = { pump: 0, grove: 0 };
  for (const t of all) if (t.kind in counts) counts[t.kind]++;
  for (const t of all) {
    t.links = [];
    t.relay = [];
    t.graft = -1;
    t.pumpCount = 0;
    t.boost = 0;
    t.penalty = weatherPenalty(g.f.hazard, t);
    const n = counts[t.kind];
    t.efficiency = n > 2 ? 0.5 + 1 / n : 1;
    // A new grove can crowd out capacity already in use mid-wave. Existing
    // roots stay saturated and must drain below the new limit to absorb again.
    if (t.kind === 'grove') t.store = Math.round(t.baseStore * t.efficiency);
  }
  // Store IDs only. Rebuilding the list on construction/sale prevents a
  // stale reference from keeping a dismantled mill or pump alive.
  function link(a, b) {
    if (!a.links.includes(b.id)) a.links.push(b.id);
    if (!b.links.includes(a.id)) b.links.push(a.id);
  }
  for (const t of all) {
    if (t.kind === 'mill') {
      for (const other of all) if (other.kind !== 'mill' && distance(t, other) <= t.range) link(t, other);
      if (cap(t, 'grid')) {
        for (const other of all) {
          if (other.kind === 'mill' || t.links.includes(other.id)) continue;
          if (t.links.some((id) => distance(g.towers[id], other) <= 225)) t.relay.push(other.id);
        }
      }
    }
    if (t.kind === 'cistern') {
      for (const other of all)
        if (other.kind === 'pump' && distance(t, other) <= 300) {
          link(t, other);
          t.pumpCount++;
        }
    }
    if (cap(t, 'willow')) {
      let best = 300;
      for (const other of all) {
        if (other.kind === 'grove') continue;
        const d = distance(t, other);
        if (d <= best) {
          t.graft = other.id;
          best = d;
        }
      }
      if (t.graft >= 0) link(t, g.towers[t.graft]);
    }
  }
}

function spin(g, t, dt) {
  let flux = 0;
  t.target = null;
  for (const c of t.zone) {
    // Power comes from moving volume. A dense but motionless ice plug cannot
    // charge a wheel. Taking the best cross-section avoids double-counting.
    const q = (Math.abs(c.v - c.kick) * c.h) / c.dx;
    if (q > flux) {
      flux = q;
      t.target = c;
    }
  }
  const demand = Math.min(1, flux / 12);
  const old = t.charge;
  const rise = t.spec === 'grid' ? 0.32 : 0.85,
    fall = t.spec === 'flywheel' ? 7 : 1.65;
  t.charge = clamp(demand, old - dt / fall, old + dt / rise);
  t.energy = t.charge;
  const output = t.charge * t.power;
  for (const id of t.links) {
    const other = g.towers[id];
    if (other.kind !== 'mill') other.boost = Math.max(other.boost, output);
  }
  for (const id of t.relay) {
    const other = g.towers[id];
    other.boost = Math.max(other.boost, output * 0.5);
  }
  if (cap(t, 'grid') && t.relay.length && t.charge >= 0.8 && old < 0.8) trigger(g, t);
  if (cap(t, 'flywheel') && t.charge >= 0.98 && t.capDelay <= 0 && (g.cool > 0 || g.slapCool > 0)) {
    g.cool = Math.max(0, g.cool - 5);
    g.slapCool = Math.max(0, g.slapCool - 5);
    t.capDelay = 8;
    trigger(g, t);
  }
}

function chill(zone, fraction) {
  for (const c of zone) c.cold = Math.max(c.cold, fraction);
}

// Called once per step after inflow and before the finite-volume fluxes.
// Cooling affects transport, so it must run before any pump removes water.
export function prepareTowers(g, dt) {
  const hazard = g.f.hazard;
  for (const t of g.towers)
    if (t) {
      t.boost = 0;
      t.penalty = weatherPenalty(hazard, t);
      t.capDelay = Math.max(0, t.capDelay - dt);
      t.bannerDelay = Math.max(0, t.bannerDelay - dt);
    }
  for (const t of g.towers) if (t?.kind === 'mill') spin(g, t, dt);
  for (const t of g.towers)
    if (t) {
      if (t.kind === 'frost') {
        chill(t.zone, Math.min(0.86, t.slow * (1 + t.boost * 0.35)) * t.penalty);
        if (cap(t, 'glacier')) {
          if (t.capDelay <= 0) {
            const pt = deepest(t.zone, 0.83);
            if (pt) {
              t.frozenAt = pt;
              t.freezeTime = 1.8;
              t.capDelay = 7;
              trigger(g, t, pt);
            }
          }
          if (t.freezeTime > 0) {
            for (const c of t.zone) if (distance(c, t.frozenAt) < 100) c.cold = 1;
            t.freezeTime -= dt;
          }
        }
        if (cap(t, 'rime') && g.slaps > t.lastSlap) {
          let hit = null;
          // A hammer or emergency backwash can also reverse the current.
          // Only the player's latest slap can trigger ice shattering.
          for (const c of t.zone) if (c.slapId === g.slaps && c.h > 0.005 && (!hit || c.h > hit.h)) hit = c;
          if (hit) {
            const amount = g.drain(t.zone, hit, 154, 24);
            t.total += amount;
            if (amount > 0) trigger(g, t, hit);
          }
        }
        t.lastSlap = g.slaps || 0;
      } else if (t.kind === 'grove' && t.spec === 'willow') {
        chill(t.zone, 0.3);
        if (t.graft >= 0) {
          const ally = g.towers[t.graft];
          chill(ally.zone, 0.3);
          if (t.capDelay <= 0 && ally.zone.some((c) => c.h > 0.05)) {
            t.capDelay = 8;
            trigger(g, t, ally);
          }
        }
      }
    }
}

function deepest(zone, min = 0) {
  let best = null;
  for (const c of zone)
    if (c.h > min) {
      best = c;
      min = c.h;
    }
  return best;
}
function ordered(t) {
  return t.priority === 'upper' ? t.upperZone : t.priority === 'lower' ? t.lowerZone : t.zone;
}
function pick(t, min) {
  if (t.priority === 'deep') return deepest(t.zone, min);
  for (const c of ordered(t)) if (c.h > min) return c;
  return null;
}
function draw(t, capacity, selected) {
  // First collect the chosen cell, then spend remaining capacity across
  // nearby water in the selected order. No volume is created or discarded.
  if (!selected || capacity <= 0) return 0;
  let amount = Math.min(selected.h, capacity),
    biggest = amount;
  selected.h -= amount;
  t.target = selected;
  if (amount < capacity) {
    for (const c of ordered(t)) {
      if (c.h <= 0) continue;
      const take = Math.min(capacity - amount, c.h);
      if (take > biggest) {
        biggest = take;
        t.target = c;
      }
      c.h -= take;
      amount += take;
      if (amount >= capacity) break;
    }
  }
  return amount;
}

function suction(g, t, dt) {
  const selected = pick(t, 0);
  let speed = t.pump * (1 + t.boost) * t.penalty * t.efficiency;
  if (t.spec === 'pressure') speed *= deepest(t.zone, 0.94) ? 1.45 : 0.9;
  const duty = speed * dt;
  const fromBank = cap(t, 'screen') ? Math.min(t.bank, 3 * duty) : 0;
  const amount = draw(t, duty + fromBank, selected);
  if (cap(t, 'screen')) {
    if (t.bank >= 8 && amount > duty) trigger(g, t, t.target);
    t.bank = clamp(t.bank + duty - amount, 0, 28);
  }
  if (cap(t, 'pressure') && (t.pressureCount += amount) >= 36) {
    t.pressureCount -= 36;
    for (const c of g.cells) if (distance(c, t.target) < 124) c.kick = Math.max(c.kick, 352);
    trigger(g, t, t.target);
  }
  return amount;
}

function absorb(g, t, dt) {
  const pumpDrain = t.kind === 'cistern' ? Math.min(2, t.pumpCount || 0) * 1.8 : 0;
  const multiplier = (1 + t.boost) * t.efficiency;
  t.tank = Math.max(0, t.tank - (t.root + pumpDrain) * multiplier * dt);
  const allowance = Math.min(Math.max(0, t.store - t.tank), t.intake * multiplier * dt);
  let amount = draw(t, allowance, pick(t, 0));
  if (cap(t, 'silo') && amount <= 0.00001 && allowance > amount) {
    const remote = deepest(g.cells, 0.005);
    const extra = Math.min(allowance - amount, 9 * dt, remote?.h || 0);
    if (extra > 0) {
      remote.h -= extra;
      t.target = remote;
      amount += extra;
      trigger(g, t, remote);
    }
  }
  t.tank += amount;
  if (t.kind === 'grove') {
    t.accrued += amount;
    const cost = t.spec === 'orchard' ? 2.5 : t.spec === 'willow' ? 6 : 4;
    if (t.accrued >= cost && t.earned < t.goldLimit) {
      t.accrued -= cost;
      g.coins += t.gold;
      t.earned += t.gold;
      g.emit('gold', { at: t, count: t.gold });
    }
    if (cap(t, 'orchard') && (t.nectar += amount) >= 12) {
      t.nectar -= 12;
      if (g.hp > 0 && g.hp < 100) {
        g.hp = Math.min(100, g.hp + 1);
        trigger(g, t);
      }
    }
  }
  return amount;
}

function boil(g, t, dt) {
  let amount = 0;
  const boost = t.penalty;
  if (cap(t, 'geyser') && t.steamTime > 0) {
    amount = g.drain(t.zone, t.steamAt, 132, 7 * dt * boost);
    t.steamTime -= dt;
  }
  if (t.delay > 0) return amount;
  const target = pick(t, 0.015);
  if (!target) return amount;
  const thermal = t.spec === 'geyser' && target.cold >= 0.4 ? 1.55 : 1;
  const peak = t.burst * clamp(0.65 + target.h * 0.26 + target.cold * 0.35, 0.65, 1);
  const reach = t.spec === 'jets' ? 98 : 150 + t.level * 15;
  const removed = g.drain(t.zone, target, reach, peak * thermal * boost);
  t.delay = t.interval;
  t.target = target;
  g.emit('boil', { at: target, tower: t, amount: removed });
  amount += removed;
  if (cap(t, 'geyser')) {
    t.steamTime = 2;
    t.steamAt = target;
    trigger(g, t, target);
  }
  if (cap(t, 'jets') && ++t.shots % 3 === 0) {
    let remote = null;
    for (const c of g.cells) {
      const d = distance(c, t);
      if (c.h > 0.015 && d < t.range * 1.65 && distance(c, target) > 100 && (!remote || remote.h < c.h))
        remote = c;
    }
    if (remote) {
      const extra = g.drain(g.cells, remote, 101, peak * 0.68 * boost);
      amount += extra;
      trigger(g, t, remote);
      g.emit('boil', { at: remote, tower: t, amount: extra });
    }
  }
  return amount;
}

export function operate(g, t, dt) {
  t.age += dt;
  t.delay = Math.max(0, t.delay - dt * (t.kind === 'boiler' ? 1 + t.boost : 1));
  if (t.kind === 'mill') return;
  let amount = 0;
  t.target = null;
  if (t.kind === 'frost') {
    t.target = t.zone.find((c) => c.h > 0.015);
    if (t.target && t.delay <= 0) {
      g.emit('frost', { at: t.target, tower: t });
      t.delay = 1.15;
    }
  } else if (t.kind === 'boiler') {
    // g.drain already books each of these withdrawals in g.removed.
    amount = boil(g, t, dt);
  } else {
    amount = t.kind === 'pump' ? suction(g, t, dt) : absorb(g, t, dt);
    g.removed += amount;
    if (cap(t, 'aquifer') && t.tank >= t.store - 0.0001 && t.capDelay <= 0 && t.target) {
      amount += g.drain(t.zone, t.target, 172, 32);
      t.capDelay = 7;
      trigger(g, t, t.target);
    }
  }
  t.total += amount;
  t.energy = clamp(t.energy + dt * (amount > 0.0001 || (t.kind === 'frost' && t.target) ? 12 : -3.4), 0, 1);
}

export function describe(t) {
  const details = [];
  if (t.kind === 'mill') {
    const n = t.links.length;
    return n
      ? n +
          ' link' +
          (n > 1 ? 's' : '') +
          (t.relay.length ? ' + ' + t.relay.length + ' relayed' : '') +
          ' · Power +' +
          pct(t.charge * t.power)
      : 'Build beside another tower';
  }
  if (t.kind === 'cistern' || t.kind === 'grove')
    details.push('Tank ' + Math.round(t.tank) + '/' + t.store);
  if (t.kind === 'cistern') {
    const n = Math.min(2, t.pumpCount);
    details.push(n ? n + ' pump' + (n > 1 ? 's' : '') : 'No pump linked');
  }
  if (t.kind === 'grove') details.push('+' + t.earned + '/' + t.goldLimit + ' coins');
  if (cap(t, 'screen')) details.push('Bank ' + Math.floor(t.bank) + '/28');
  if (t.penalty < 1) details.push('Weather −' + pct(1 - t.penalty));
  if (t.efficiency < 1) details.push('Crowding −' + pct(1 - t.efficiency));
  if (t.boost > 0.005) details.push('Mill +' + pct(t.boost));
  if (!details.length) {
    if (t.kind === 'frost') return cap(t, 'rime') ? 'Slap the ice to shatter it' : 'Pair with a boiler';
    if (t.kind === 'pump' && t.links.length) return t.links.length + ' connected';
    return t.kind === 'boiler' ? 'Boil deep or chilled pools' : 'Draws water continuously';
  }
  return details.join(' · ');
}
