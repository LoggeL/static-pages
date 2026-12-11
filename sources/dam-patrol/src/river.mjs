// Dam Patrol. All distances on the river use the illustration's native coordinates.
export const W = 1672,
  H = 941,
  STEP = 1 / 60;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const types = {
  pump: {
    name: 'Pump',
    cost: 60,
    range: 195,
    color: '#36dbbd',
    text: 'Sucks up a steady stream. Targets water closest to the dam.',
    hint: 'Steady suction',
  },
  frost: {
    name: 'Frost',
    cost: 45,
    range: 204,
    color: '#60cfff',
    text: 'Slows the current. Pair it with a boiler to evaporate larger pools.',
    hint: 'Slows the flow',
  },
  boiler: {
    name: 'Boiler',
    cost: 90,
    range: 203,
    color: '#ff9448',
    text: 'Flash-boils a pool every 2.5 seconds. Deeper water makes it more efficient.',
    hint: 'Steam bursts',
  },
  grove: {
    name: 'Grove',
    cost: 70,
    range: 200,
    color: '#93db52',
    text: 'Stores a surge in its roots, then drains slowly. Earns coins as it drinks.',
    hint: 'Soaks and earns',
  },
};
export const pads = [
  [366, 339],
  [382, 623],
  [535, 232],
  [750, 370],
  [789, 544],
  [1102, 232],
  [980, 444],
  [514, 727],
  [1092, 703],
  [1234, 320],
  [1240, 603],
].map(([x, y], id) => ({ x, y, id }));
export const fork = { x: 415, y: 480 };
const join = [1161, 458, 53],
  split = [fork.x, fork.y, 52];
export const channels = [
  [[250, 461, 53], [295, 458, 51], [336, 461, 51], [381, 474, 52], split],
  [
    split,
    [466, 463, 45],
    [520, 421, 44],
    [559, 360, 45],
    [603, 304, 46],
    [665, 265, 43],
    [734, 237, 43],
    [800, 226, 43],
    [868, 229, 44],
    [930, 246, 43],
    [977, 278, 43],
    [1023, 333, 41],
    [1064, 368, 40],
    [1113, 407, 45],
    join,
  ],
  [
    split,
    [463, 499, 47],
    [510, 526, 45],
    [555, 580, 46],
    [601, 623, 44],
    [673, 653, 43],
    [753, 668, 41],
    [809, 664, 43],
    [885, 639, 43],
    [968, 613, 43],
    [1023, 580, 42],
    [1070, 533, 43],
    [1110, 491, 48],
    join,
  ],
  [
    join,
    [1206, 462, 53],
    [1252, 458, 54],
    [1314, 438, 57],
    [1365, 428, 60],
    [1417, 431, 62],
    [1466, 454, 57],
  ],
];
function path(points, id) {
  const fine = [];
  let len = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i - 1] || points[0],
      b = points[i],
      c = points[i + 1],
      d = points[i + 2] || c;
    for (let j = 0; j <= 32; j++) {
      if (i && j === 0) continue;
      const t = j / 32;
      const [x, y, w] = a.map(
        (v, k) =>
          b[k] +
          0.5 *
            t *
            (c[k] - v + t * (2 * v - 5 * b[k] + 4 * c[k] - d[k] + t * (-v + 3 * b[k] - 3 * c[k] + d[k]))),
      );
      if (fine.length) len += dist(fine.at(-1), { x, y });
      fine.push({ x, y, w, s: len });
    }
  }
  const n = Math.round(len / 10),
    dx = len / n;
  function at(s) {
    let j = 0;
    while (j < fine.length - 2 && fine[j + 1].s < s) j++;
    const p = fine[j],
      q = fine[j + 1],
      m = (s - p.s) / (q.s - p.s);
    const x = p.x + (q.x - p.x) * m,
      y = p.y + (q.y - p.y) * m,
      w = p.w + (q.w - p.w) * m;
    return { x, y, w, s, p: id, tx: (q.x - p.x) / (q.s - p.s), ty: (q.y - p.y) / (q.s - p.s) };
  }
  const nodes = Array.from({ length: n + 1 }, (_, i) => at(i * dx));
  const cells = Array.from({ length: n }, (_, i) => ({
    ...at((i + 0.5) * dx),
    i,
    dx,
    h: 0,
    v: 0,
    cold: 0,
    kick: 0,
  }));
  return { cells, dx, n, len, id, nodes };
}
export function geometry() {
  const paths = channels.map(path);
  for (const p of paths)
    for (const c of p.cells) {
      c.frac = c.s / p.len;
      c.prev = p.cells[c.i - 1] || null;
      c.next = p.cells[c.i + 1] || null;
      c.remain = p.len - c.s + (p.id === 3 ? 0 : paths[3].len) + (p.id === 0 ? paths[1].len : 0);
    }
  return paths;
}
const UP = 1,
  DOWN = 2;
// Pulse entries are [seconds to start, seconds of flow, units/second].
// Weather adds its own measured amount, shared across the two tributaries.
export const waves = [
  [
    'First trickle',
    'Two gentle surges. Try a pump beside each fork.',
    103,
    [
      [0, 4.4, 11],
      [6.7, 3.8, 12],
    ],
    0,
  ],
  [
    'Twin crests',
    'Two tall crests. Slap a crest to push it upstream.',
    115,
    [
      [0, 4.7, 17],
      [6.5, 4.4, 18],
    ],
    0,
  ],
  [
    'Spring melt',
    'A long, heavy flow. Slow the current so your towers get more time.',
    112,
    [
      [0, 12, 16],
      [3, 2, 9],
      [8, 2, 9],
    ],
    0,
  ],
  [
    'Cloudburst',
    'Rain falls on both forks. Cover the stretch before the dam.',
    118,
    [
      [0, 6, 16],
      [8, 4.5, 18],
    ],
    85,
  ],
  [
    'Flash flood',
    'Short, fast peaks. Save the whirlpool for the tallest one.',
    155,
    [
      [0, 3.2, 25],
      [5, 3.6, 36],
      [10, 3.5, 27],
    ],
    0,
  ],
  [
    'Monsoon',
    'A steady downpour feeds both branches, even with the gate turned.',
    127,
    [
      [0, 12.5, 22],
      [6, 2.4, 13],
    ],
    125,
  ],
  [
    'King tide',
    'One enormous surge. Pool it behind frost and boil it away.',
    121,
    [
      [0, 10.5, 30],
      [2.5, 5, 28],
    ],
    0,
  ],
  [
    'Thunder run',
    'Fast water and rain on the forks. Watch the lower bend.',
    162,
    [
      [0, 5, 35],
      [6, 6, 35],
      [2, 1.9, 14],
    ],
    127,
  ],
  [
    'High water',
    'Three consecutive crests. Keep the whirlpool moving.',
    143,
    [
      [0, 4.5, 43],
      [5.3, 4, 50],
      [10.5, 4.5, 48],
    ],
    0,
  ],
  [
    'The deluge',
    'The whole valley is flooding. Hold the line!',
    153,
    [
      [0, 15, 34],
      [1, 3.4, 18],
      [9, 4, 23],
    ],
    157,
  ],
];
export function forecast(n) {
  const [name, hint, speed, pulses, rain] = waves[Math.min(9, n - 1)],
    scale = Math.pow(1.115, Math.max(0, n - 10));
  const duration = Math.max(...pulses.map(([a, b]) => a + b));
  const volume = (pulses.reduce((sum, [, l, v]) => sum + l * v, 0) + rain) * scale;
  return {
    name: n > 10 ? 'Overtime ' + (n - 10) : name,
    hint,
    speed: Math.min(205, speed + Math.max(0, n - 10) * 4),
    pulses,
    duration,
    volume,
    rain,
    scale,
  };
}
export const perks = {
  motor: { name: 'Brass gears', icon: 'pump', desc: 'All pumps draw 25% more water.' },
  mist: { name: 'Steam power', icon: 'boiler', desc: 'Boilers fire 28% more often.' },
  leaf: { name: 'Deep roots', icon: 'grove', desc: 'Groves hold 70% more and earn twice as much gold.' },
  snow: { name: 'Permafrost', icon: 'frost', desc: 'Frost reaches 28% farther and chills more deeply.' },
  whirl: {
    name: 'Undertow',
    icon: 'vortex',
    desc: 'Whirlpools last 2 seconds longer and recharge in 10 seconds.',
  },
  slap: {
    name: 'Power tail',
    icon: 'slap',
    desc: 'Tail slaps push back harder and recharge twice as fast.',
  },
  reach: { name: 'High ground', icon: 'flag', desc: 'Every tower gains 16% more reach.' },
  rescue: { name: 'Repair crew', icon: 'heart', desc: 'Repair 45 dam points and collect 80 coins now.' },
  pay: { name: 'Gold rush', icon: 'coin', desc: 'Get 115 coins now and 18 extra after every wave.' },
};
export const drafts = [
  ['motor', 'mist', 'leaf'],
  ['whirl', 'snow', 'pay'],
  ['reach', 'slap', 'rescue'],
];
export function price(kind, level) {
  return Math.round((types[kind].cost * [1, 0.87, 1.32][level]) / 5) * 5;
}
export function stats(kind, level, bonuses = []) {
  const l = level - 1,
    b = (k) => bonuses.includes(k);
  const range =
    types[kind].range *
    (1 + l * 0.085) *
    (b('reach') ? 1.16 : 1) *
    (kind === 'frost' && b('snow') ? 1.28 : 1);
  const pump = [3.95, 6.65, 10.6][l] * (b('motor') ? 1.25 : 1),
    slow = [0.53, 0.67, 0.78][l] + (b('snow') ? 0.08 : 0);
  const burst = [19, 34, 54][l],
    interval = b('mist') ? 1.95 : 2.5;
  const store = [22, 40, 70][l] * (b('leaf') ? 1.7 : 1),
    root = [1.8, 3.15, 5.25][l],
    gold = b('leaf') ? 2 : 1;
  return {
    range,
    pump,
    burst,
    interval,
    slow,
    store,
    root,
    gold,
    readout: {
      pump: pump.toFixed(1) + ' water/s',
      frost: Math.round(slow * 100) + '% slower',
      boiler: 'Up to ' + burst + ' per burst',
      grove: Math.floor(store) + ' storage + ' + root.toFixed(1) + '/s',
    }[kind],
  };
}
export class Flood {
  constructor() {
    this.paths = geometry();
    this.cells = this.paths.flatMap((p) => p.cells);
    this.rainCells = this.cells.filter((c) => (c.p === 1 || c.p === 2) && c.frac > 0.1 && c.frac < 0.78);
    this.towers = Array(pads.length).fill(null);
    this.hp = 100;
    this.coins = 155;
    this.wave = 1;
    this.route = 0;
    this.bonuses = [];
    this.mode = 'build';
    this.time = 0;
    this.saved = 0;
    this.perfect = 0;
    this.vortex = null;
    this.cool = 0;
    this.slapCool = 0;
    this.water = 0;
    this.events = [];
    this.f = forecast(1);
    this._idle = 0;
  }
  emit(type, params = {}) {
    this.events.push({ type, ...params });
  }
  get cd() {
    return this.bonuses.includes('whirl') ? 10 : 17;
  }
  get tailCD() {
    return this.bonuses.includes('slap') ? 1.7 : 3.4;
  }
  nearest(x, y) {
    let best = 1e9,
      res;
    for (const c of this.cells) {
      const d = (x - c.x) ** 2 + (y - c.y) ** 2;
      if (d < best) {
        best = d;
        res = c;
      }
    }
    return res;
  }
  tower(id, kind, level, spent) {
    const t = {
      ...pads[id],
      kind,
      level,
      spent,
      delay: 0,
      energy: 0,
      progress: 0,
      total: 0,
      tank: 0,
      accrued: 0,
      age: 0,
      target: null,
    };
    this.towers[id] = t;
    this.updateRange(t);
    return t;
  }
  updateRange(t) {
    Object.assign(t, stats(t.kind, t.level, this.bonuses));
    t.zone = this.cells.filter((c) => dist(c, t) <= t.range).sort((a, b) => a.remain - b.remain);
  }
  build(id, kind) {
    const cost = types[kind]?.cost;
    if (
      !['build', 'running'].includes(this.mode) ||
      !pads[id] ||
      this.towers[id] ||
      !cost ||
      this.coins < cost
    )
      return false;
    this.coins -= cost;
    this.tower(id, kind, 1, cost);
    this.emit('place', { at: pads[id] });
    return true;
  }
  upgrade(id) {
    const t = this.towers[id];
    if (!t || t.level >= 3 || !['build', 'running'].includes(this.mode)) return false;
    const cost = price(t.kind, t.level);
    if (this.coins < cost) return false;
    this.coins -= cost;
    t.spent += cost;
    t.level++;
    this.updateRange(t);
    t.age = 0;
    this.emit('level', { at: t });
    return true;
  }
  sell(id) {
    const t = this.towers[id];
    if (!t || !['build', 'running'].includes(this.mode)) return false;
    const cash = Math.floor(t.spent * 0.8);
    this.towers[id] = null;
    this.coins += cash;
    this.emit('sell', { cash, at: t });
    return true;
  }
  start() {
    if (this.mode !== 'build') return false;
    this.f = forecast(this.wave);
    this.mode = 'running';
    this.time = 0;
    this.slapCool = this.cool = 0;
    this.injected = this.removed = this.leaked = this.water = this._idle = 0;
    this.vortex = null;
    for (const t of this.towers)
      if (t) {
        t.delay = t.tank = t.accrued = t.energy = 0;
        t.target = null;
      }
    for (const c of this.cells) {
      c.h = c.v = c.cold = c.kick = 0;
    }
    this.emit('start');
    return true;
  }
  cast(x, y) {
    if (this.mode !== 'running' || this.cool > 0 || this.vortex) return false;
    const pt = this.nearest(x, y),
      duration = this.bonuses.includes('whirl') ? 5.8 : 3.8;
    this.vortex = { x: pt.x, y: pt.y, tx: pt.x, ty: pt.y, duration, life: duration };
    this.cool = this.cd;
    this.emit('vortex', { at: pt });
    return true;
  }
  move(x, y) {
    if (this.vortex) {
      const pt = this.nearest(x, y);
      this.vortex.tx = pt.x;
      this.vortex.ty = pt.y;
    }
  }
  slap(x, y) {
    if (this.slapCool > 0 || this.mode !== 'running') return false;
    const pt = this.nearest(x, y);
    const big = this.bonuses.includes('slap');
    if (!this.cells.some((c) => c.h > 0.008 && dist(c, pt) < 116)) return false;
    this.slapCool = this.tailCD;
    for (const c of this.cells) {
      const d = dist(c, pt);
      if (d < (big ? 200 : 156)) c.kick = (big ? 565 : 429) * (1 - (0.55 * d) / (big ? 200 : 156));
    }
    this.emit('slap', { at: pt });
    return true;
  }
  choose(k) {
    if (this.mode !== 'perk' || !drafts[this.wave / 3 - 1]?.includes(k)) return;
    this.bonuses.push(k);
    if (k === 'rescue') {
      this.hp = Math.min(100, this.hp + 45);
      this.coins += 80;
    }
    if (k === 'pay') this.coins += 115;
    for (const t of this.towers) if (t) this.updateRange(t);
    this.next();
  }
  next() {
    this.wave++;
    this.mode = 'build';
    this.f = forecast(this.wave);
    this.time = 0;
    this.vortex = null;
    this.cool = this.slapCool = 0;
  }
  end() {
    this.saved += this.removed;
    this.vortex = null;
    if (this.leaked < 0.5) this.perfect++;
    const reward =
      38 +
      Math.floor(this.removed / 10) +
      (this.leaked < 0.5 ? 10 : 0) +
      (this.bonuses.includes('pay') ? 18 : 0);
    this.coins += reward;
    this.last = { wave: this.wave, reward, removed: this.removed, leaked: this.leaked };
    this.emit('end', this.last);
    for (const c of this.cells) {
      c.h = c.kick = c.v = c.cold = 0;
    }
    for (const t of this.towers)
      if (t) {
        t.target = null;
        t.tank = t.delay = 0;
      }
    if (this.wave === 10) this.mode = 'won';
    else if ([3, 6, 9].includes(this.wave)) this.mode = 'perk';
    else this.next();
  }
  // Finite volume transport. An edge moves exactly the volume the next cell
  // receives. The downhill velocity relaxes towards gravity/friction balance.
  // A difference in head accelerates a front or backs water up behind a jam.
  flow(dt) {
    const f = this.f,
      paths = this.paths;
    let add = 0;
    for (const [a, d, v] of f.pulses)
      add += Math.max(0, Math.min(this.time + dt, a + d) - Math.max(this.time, a)) * v * f.scale;
    paths[0].cells[0].h += add;
    this.injected += add;
    if (f.rain && this.time < f.duration) {
      const amount = (f.rain * f.scale * Math.min(dt, f.duration - this.time)) / f.duration;
      this.injected += amount;
      for (const c of this.rainCells) c.h += amount / this.rainCells.length;
    }
    for (const c of this.cells) {
      c.delta = 0;
      c.cold = 0;
    }
    for (const t of this.towers)
      if (t?.kind === 'frost') for (const c of t.zone) c.cold = Math.max(c.cold, t.slow);
    const n = paths[1].cells[0],
      s = paths[2].cells[0],
      tail = paths[3].cells[0];
    const north =
      this.route === UP ? 1 : this.route === DOWN ? 0 : clamp(0.5 + (s.h - n.h) * 0.14, 0.12, 0.88);
    for (const c of this.cells) {
      let out = c.next;
      if (!out && (c.p === 1 || c.p === 2)) out = tail;
      const h = c.h,
        back = c.prev?.h ?? h,
        front = out ? out.h : c.p === 0 ? n.h * north + s.h * (1 - north) : h;
      const head = clamp((back - front) * 47, -80, 84);
      const target = (f.speed * (0.87 + 0.13 * Math.sqrt(Math.min(h, 4))) + head) * (1 - c.cold);
      c.v += (target - c.v) * Math.min(1, dt * 11);
      const speed = c.v - c.kick;
      c.kick = Math.max(0, c.kick * (1 - 2.95 * dt) - dt * 2);
      if (h <= 0) continue;
      if (speed < 0) {
        // Reflected water cannot exit the raised sluice or jump back to a
        // different branch. It piles up there until gravity takes over.
        if (c.prev) {
          const q = Math.min(h, (-speed * dt * h) / c.dx);
          c.delta -= q;
          c.prev.delta += q;
        }
        continue;
      }
      const rate = Math.min(1, (speed * dt) / c.dx);
      const a = h - back,
        b = front - h;
      const slope = a * b > 0 ? Math.sign(a) * Math.min(Math.abs(a), Math.abs(b)) : 0;
      const q = clamp(rate * (h + 0.5 * (1 - rate) * slope), 0, h);
      c.delta -= q;
      if (out) out.delta += q;
      else if (c.p === 0) {
        n.delta += q * north;
        s.delta += q * (1 - north);
      } else {
        this.leaked += q;
        this.hp = Math.max(0, this.hp - q);
      }
    }
    for (const c of this.cells) c.h = Math.max(0, c.h + c.delta);
  }
  // Drain a local area proportionally. This lets several small streams
  // merge into a single suction vortex without consuming a dry gap.
  drain(cells, point, r, capacity) {
    let volume = 0;
    const r2 = r * r;
    for (const c of cells) if (c.h > 0 && (point.x - c.x) ** 2 + (point.y - c.y) ** 2 < r2) volume += c.h;
    if (!volume) return 0;
    const amount = Math.min(volume, capacity),
      frac = 1 - amount / volume;
    for (const c of cells) if (c.h > 0 && (point.x - c.x) ** 2 + (point.y - c.y) ** 2 < r2) c.h *= frac;
    this.removed += amount;
    return amount;
  }
  operate(t, dt) {
    t.delay = Math.max(0, t.delay - dt);
    t.age += dt;
    const k = t.kind;
    let amount = 0;
    if (k === 'pump' || k === 'grove') {
      if (k === 'grove') t.tank = Math.max(0, t.tank - t.root * dt);
      let cap = k === 'pump' ? t.pump * dt : Math.min(t.store - t.tank, t.root * 6 * dt);
      let target = null,
        deepest = 0;
      for (const c of t.zone) {
        if (c.h <= 0) continue;
        const take = Math.min(cap, c.h);
        if (take > deepest) {
          target = c;
          deepest = take;
        }
        c.h -= take;
        amount += take;
        cap -= take;
        if (cap <= 0) break;
      }
      t.target = target;
      if (k === 'grove') {
        t.tank += amount;
        t.accrued += amount;
        if (t.accrued >= 4) {
          t.accrued -= 4;
          this.coins += t.gold;
          this.emit('gold', { at: t, count: t.gold });
        }
      }
      this.removed += amount;
    } else if (k === 'boiler') {
      t.target = null;
      if (t.delay <= 0) {
        let target = null,
          best = 0.015;
        for (const c of t.zone)
          if (c.h > best) {
            best = c.h;
            target = c;
          }
        if (target) {
          const peak = t.burst * clamp(0.65 + best * 0.26 + target.cold * 0.35, 0.65, 1);
          amount = this.drain(t.zone, target, 150 + t.level * 15, peak);
          t.delay = t.interval;
          t.target = target;
          this.emit('boil', { at: target, tower: t, amount });
        }
      }
    } else {
      const target = t.zone.find((c) => c.h > 0.015);
      t.target = target;
      if (target) {
        amount = dt;
        if (t.delay <= 0) {
          this.emit('frost', { at: target, tower: t });
          t.delay = 1.15;
        }
      }
    }
    if (k !== 'frost') t.total += amount;
    t.energy = clamp(t.energy + dt * (amount > 0.0001 ? 12 : -3.4), 0, 1);
  }
  step(dt = STEP) {
    if (this.mode !== 'running') return;
    this.cool = Math.max(0, this.cool - dt);
    this.slapCool = Math.max(0, this.slapCool - dt);
    this.flow(dt);
    for (const t of this.towers) if (t) this.operate(t, dt);
    const v = this.vortex;
    if (v) {
      const m = Math.min(1, dt * 10);
      v.x += (v.tx - v.x) * m;
      v.y += (v.ty - v.y) * m;
      v.life -= dt;
      this.drain(this.cells, v, 156, 12 * dt);
      if (v.life <= 0) this.vortex = null;
    }
    this.time += dt;
    let mass = 0;
    for (const c of this.cells) mass += c.h;
    this.water = mass;
    if (this.hp < 0.00001) {
      this.mode = 'lost';
      this.emit('lost');
      return;
    }
    if (this.time >= this.f.duration && mass < 0.035) {
      // Collect residual film below the display precision.
      this.removed += mass;
      this.water = 0;
      this.end();
    }
  }
}
