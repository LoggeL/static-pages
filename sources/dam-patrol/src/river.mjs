import {
  types,
  price,
  stats,
  specs,
  updateRange,
  beginTower,
  prepareTowers,
  operate,
  refreshLinks,
} from './engineering.mjs';
import { forecast, inject, CAMPAIGN_LENGTH } from './weather.mjs';
import { challenge } from './unlocks.mjs';
import { alpine } from './alpine.mjs';
import { canyon } from './canyon.mjs';
export { forecast, CAMPAIGN_LENGTH, types, price, stats, specs };
// Dam Patrol. All distances on the river use the illustration's native coordinates.
export const W = 1672,
  H = 941,
  STEP = 1 / 60;
export const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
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
const valley = {
  name: 'Willow Valley',
  id: 'valley',
  label: 'Twin forks',
  note: 'Two balanced channels wind around a grassy island. Watch for springs after the fifth wave.',
  pads: pads.map(({ x, y }) => [x, y]),
  channels,
  inlet: [250, 461],
  falls: [96, 321],
  dam: [1466, 454],
  chimney: [1635, 406],
};
export const maps = { valley, canyon, alpine };
export function geometry(mapId = 'valley') {
  const paths = maps[mapId].channels.map(path);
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
export const perks = {
  motor: { name: 'Brass gears', icon: 'pump', desc: 'All pumps draw 25% more water.' },
  mist: { name: 'Steam power', icon: 'boiler', desc: 'Boilers fire 28% more often.' },
  leaf: { name: 'Deep roots', icon: 'grove', desc: 'Groves hold 35% more and earn twice as much gold.' },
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
  rescue: { name: 'Dam builders', icon: 'heart', desc: 'Repair 45 dam points and collect 80 coins now.' },
  pay: { name: 'Gold rush', icon: 'coin', desc: 'Get 115 coins now and 18 extra after every wave.' },
};
export const drafts = [
  ['motor', 'mist', 'leaf'],
  ['whirl', 'snow', 'pay'],
  ['reach', 'slap', 'rescue'],
];
export class Flood {
  constructor(mapId = 'valley', difficulty = 'normal', skills = [], practice = false) {
    this.mapId = mapId;
    this.map = maps[mapId];
    this.difficulty = difficulty;
    this.skills = [...skills];
    this.practice = practice;
    this.replay = false;
    this.pads = this.map.pads.map(([x, y], id) => ({ x, y, id }));
    const [x, y] = this.map.channels[1][0];
    this.fork = { x, y };
    this.plan = [];
    this.paths = geometry(mapId);
    this.cells = this.paths.flatMap((p) => p.cells);
    this.rainCells = this.cells.filter((c) => (c.p === 1 || c.p === 2) && c.frac > 0.1 && c.frac < 0.78);
    this.towers = Array(this.pads.length).fill(null);
    this.hp = 100;
    this.coins = practice ? 5000 : 155;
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
    this.refresh();
    this._idle = 0;
  }
  refresh() {
    this.f = forecast(this.wave, this.mapId, this.difficulty);
    this.challenge = challenge(this.wave);
    refreshLinks(this);
  }
  has(k) {
    return this.skills.includes(k);
  }
  available(k) {
    return !['mill', 'cistern'].includes(k) || this.has(k);
  }
  emit(type, params = {}) {
    if (this.simulating) return;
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
  tower(id, kind, level, spent, spec, priority) {
    const t = {
      ...this.pads[id],
      spec: level > 1 ? specs[kind].find((opt) => opt.id === spec)?.id || specs[kind][0].id : '',
      priority: priority || (['boiler', 'cistern'].includes(kind) ? 'deep' : 'front'),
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
    refreshLinks(this);
    if (this.mode === 'running') beginTower(this, t);
    return t;
  }
  updateRange(t) {
    updateRange(this, t);
  }
  prioritize(id, value) {
    const t = this.towers[id];
    if (!t || !['front', 'deep', 'upper', 'lower'].includes(value)) return false;
    t.priority = value;
    this.updateRange(t);
    refreshLinks(this);
    return true;
  }
  build(id, kind) {
    const cost = types[kind]?.cost;
    if (
      !['build', 'running'].includes(this.mode) ||
      !this.pads[id] ||
      !this.available(kind) ||
      this.towers[id] ||
      !cost ||
      this.coins < cost
    )
      return false;
    this.coins -= cost;
    if (this.mode === 'running') this.lowestCoins = Math.min(this.lowestCoins, this.coins);
    this.tower(id, kind, 1, cost);
    this.emit('place', { at: this.pads[id] });
    return true;
  }
  upgrade(id, spec) {
    const t = this.towers[id];
    if (!t || t.level >= 3 || !['build', 'running'].includes(this.mode)) return false;
    const cost = price(t.kind, t.level);
    if (this.coins < cost) return false;
    if (t.level === 1) {
      if (spec && !specs[t.kind].some((s) => s.id === spec)) return false;
      t.spec = spec || specs[t.kind][0].id;
    }
    this.coins -= cost;
    if (this.mode === 'running') this.lowestCoins = Math.min(this.lowestCoins, this.coins);
    t.spent += cost;
    t.level++;
    this.updateRange(t);
    refreshLinks(this);
    t.age = 0;
    this.emit('level', { at: t });
    return true;
  }
  sell(id) {
    const t = this.towers[id];
    if (!t || !['build', 'running'].includes(this.mode)) return false;
    const cash = Math.floor(t.spent * 0.8);
    if (this.mode === 'running' && !this.simulating) this.retired.push(this.towerReport(t, true));
    this.towers[id] = null;
    refreshLinks(this);
    this.coins += cash;
    this.emit('sell', { cash, at: t });
    return true;
  }
  towerReport(t, sold = false) {
    return {
      kind: t.kind,
      id: t.id,
      level: t.level,
      spec: t.spec,
      stopped: t.total - (t.initial || 0),
      active: t.active || 0,
      earned: t.earned || 0,
      sold,
    };
  }
  start() {
    if (this.mode !== 'build') return false;
    this.refresh();
    this.mode = 'running';
    this.time = 0;
    this.slapCool = this.cool = 0;
    this.lowestCoins = this.coins;
    this.retired = [];
    this.turns = this.slaps = this.casts = this.wetTurns = this.nextTurn = 0;
    this.spill = this.has('spill') ? 8 : 0;
    this.backwash = this.has('backwash');
    this.eddy = this.mirror = null;
    this.injected = this.removed = this.leaked = this.water = this._idle = 0;
    this.vortex = null;
    for (const t of this.towers)
      if (t) {
        t.delay = t.tank = t.accrued = t.energy = 0;
        t.target = null;
        t.active = 0;
        t.initial = t.total;
        beginTower(this, t);
      }
    for (const c of this.cells) {
      c.h = c.v = c.cold = c.kick = c.chill = c.slapId = 0;
    }
    this.emit('start', { at: { x: this.map.inlet[0], y: this.map.inlet[1] } });
    return true;
  }
  get twinAvailable() {
    return this.has('mirror');
  }
  otherFork(pt) {
    if (pt.p !== 1 && pt.p !== 2) return null;
    const cs = this.paths[3 - pt.p].cells;
    return cs[Math.min(cs.length - 1, Math.floor(pt.frac * cs.length))];
  }
  setRoute(route) {
    if (![0, 1, 2].includes(route) || route === this.route) return;
    this.route = route;
    if (this.mode === 'running') {
      this.turns++;
      if (this.paths[0].cells.at(-1).h > 0.005) this.wetTurns++;
      if (this.turns <= 2 && this.has('dynamo')) {
        const v = this.drain(this.cells, this.fork, 152, 14);
        if (v > 0.01) this.emit('slap', { at: this.fork });
      }
    }
    this.emit('gate', { at: this.fork, label: ['Split flow', 'Upper fork', 'Lower fork'][route] });
  }
  cast(x, y) {
    if (this.mode !== 'running' || this.cool > 0 || this.vortex) return false;
    const pt = this.nearest(x, y),
      duration = this.bonuses.includes('whirl') ? 5.8 : 3.8;
    this.vortex = { x: pt.x, y: pt.y, tx: pt.x, ty: pt.y, duration, life: duration };
    this.casts++;
    if (this.has('wake')) this.eddy = { x: pt.x, y: pt.y, life: 4, duration: 4 };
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
    this.slaps++;
    this.slapCool = this.tailCD;
    const apply = (p) => {
      for (const c of this.cells) {
        const d = dist(c, p);
        if (d < (big ? 200 : 156)) {
          c.slapId = this.slaps;
          c.kick = (big ? 565 : 429) * (1 - (0.55 * d) / (big ? 200 : 156));
          if (this.has('chill')) c.chill = 2.5;
        }
      }
      this.emit('slap', { at: p });
    };
    apply(pt);
    const twin = this.otherFork(pt);
    if (this.has('echo') && twin) apply(twin);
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
    refreshLinks(this);
    this.next();
  }
  next() {
    this.plan = [];
    this.wave++;
    this.mode = 'build';
    this.refresh();
    this.time = 0;
    this.vortex = null;
    this.cool = this.slapCool = 0;
  }
  end() {
    this.saved += this.removed;
    this.vortex = this.eddy = this.mirror = null;
    const clean = this.leaked < 0.5;
    if (clean) this.perfect++;
    const goal = this.challenge.pass(this);
    const interest = this.has('bank') ? Math.min(14, Math.floor(this.coins / 10)) : 0;
    const reward =
      38 +
      Math.floor(this.removed / 10) +
      (clean ? (this.has('precision') ? 24 : 10) : 0) +
      (this.bonuses.includes('pay') ? 18 : 0) +
      interest;
    if (this.has('crew') && this.leaked < 10) this.hp = Math.min(100, this.hp + 5);
    this.coins += reward;
    this.last = {
      wave: this.wave,
      reward,
      removed: this.removed,
      leaked: this.leaked,
      goal,
      interest,
      challenge: this.challenge.name,
    };
    if (!this.simulating) {
      const rows = [...this.retired, ...this.towers.filter(Boolean).map((t) => this.towerReport(t))];
      this.last.report = {
        rows,
        seconds: this.time,
        slaps: this.slaps,
        casts: this.casts,
        turns: this.turns,
        bonus: Math.max(0, this.removed - rows.reduce((n, r) => n + r.stopped, 0)),
      };
    }
    this.emit('end', this.last);
    for (const c of this.cells) {
      c.h = c.kick = c.v = c.cold = 0;
    }
    for (const t of this.towers)
      if (t) {
        t.target = null;
        beginTower(this, t);
      }
    if (this.replay) this.mode = 'replayed';
    else if (this.wave === CAMPAIGN_LENGTH) this.mode = 'won';
    else if ([3, 6, 9].includes(this.wave)) this.mode = 'perk';
    else this.next();
  }
  // Finite volume transport. An edge moves exactly the volume the next cell
  // receives. The downhill velocity relaxes towards gravity/friction balance.
  // A difference in head accelerates a front or backs water up behind a jam.
  flow(dt) {
    const f = this.f,
      paths = this.paths;
    inject(this, dt);
    for (const c of this.cells) {
      c.delta = 0;
      c.chill = Math.max(0, c.chill - dt);
      c.cold = c.chill > 0 ? 0.53 : 0;
    }
    prepareTowers(this, dt);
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
      const target =
        (f.speed * f.current[c.p] * (0.87 + 0.13 * Math.sqrt(Math.min(h, 4))) + head) * (1 - c.cold);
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
        const held = Math.min(this.spill, q);
        this.spill -= held;
        this.removed += held;
        const loss = q - held;
        this.leaked += loss;
        this.hp = Math.max(0, this.hp - loss);
        if (this.backwash && loss > 0.0001) {
          this.backwash = false;
          for (const cell of this.cells) if (cell.remain < 307) cell.kick = 730;
          this.emit('gate', { at: c, label: 'Backwash!' });
        }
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
    operate(this, t, dt);
  }
  step(dt = STEP) {
    if (this.mode !== 'running') return;
    this.cool = Math.max(0, this.cool - dt);
    this.slapCool = Math.max(0, this.slapCool - dt);
    this.lowestCoins = Math.min(this.lowestCoins, this.coins);
    while (this.nextTurn < this.plan.length && this.plan[this.nextTurn].time <= this.time + 1e-8) {
      this.setRoute(this.plan[this.nextTurn++].route);
    }
    this.flow(dt);
    for (const t of this.towers)
      if (t) {
        this.operate(t, dt);
        if (!this.simulating && (t.kind === 'mill' ? t.charge > 0.05 && t.links.length > 0 : !!t.target))
          t.active = (t.active || 0) + dt;
      }
    const v = this.vortex;
    if (v) {
      const m = Math.min(1, dt * 10);
      v.x += (v.tx - v.x) * m;
      v.y += (v.ty - v.y) * m;
      v.life -= dt;
      this.drain(this.cells, v, 156, 12 * dt);
      if (this.twinAvailable) {
        this.mirror = this.otherFork(this.nearest(v.x, v.y));
        if (this.mirror) this.drain(this.cells, this.mirror, 121, 7 * dt);
      }
      if (v.life <= 0) this.vortex = this.mirror = null;
    }
    if (this.eddy) {
      this.drain(this.cells, this.eddy, 88, 5 * dt);
      this.eddy.life -= dt;
      if (this.eddy.life <= 0) this.eddy = null;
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

// A checkpoint records choices, never transient cell references or animation state.
export function snapshot(g) {
  return {
    wave: g.wave,
    mapId: g.mapId,
    difficulty: g.difficulty,
    practice: g.practice,
    replay: g.replay,
    ...(g.last ? { last: g.last } : {}),
    ...(['perk', 'won'].includes(g.mode) ? { pending: g.mode } : {}),
    coins: g.coins,
    hp: g.hp,
    route: g.route,
    saved: g.saved,
    perfect: g.perfect,
    bonuses: [...g.bonuses],
    plan: g.plan.map((p) => ({ ...p })),
    towers: g.towers
      .filter(Boolean)
      .map(({ id, kind, level, spent, total, spec, priority }) => ({
        id,
        kind,
        level,
        spent,
        total,
        spec,
        priority,
      })),
  };
}
export function fromSnapshot(rec, skills = []) {
  const n = new Flood(rec.mapId, rec.difficulty, skills, rec.practice);
  n.replay = !!rec.replay;
  if (Array.isArray(rec.last?.report?.rows)) {
    if (rec.last.wave === rec.wave - 1) n.last = rec.last;
    else if (
      rec.last.wave === rec.wave &&
      Number.isFinite(rec.last.reward) &&
      ((rec.pending === 'perk' && [3, 6, 9].includes(rec.wave)) ||
        (rec.pending === 'won' && rec.wave === CAMPAIGN_LENGTH))
    ) {
      n.mode = rec.pending;
      n.last = rec.last;
    }
  }
  for (const key of ['wave', 'coins', 'hp', 'route', 'saved', 'perfect'])
    if (Number.isFinite(rec[key])) n[key] = rec[key];
  n.bonuses = (rec.bonuses || []).filter((k) => Object.hasOwn(perks, k));
  n.plan = (rec.plan || [])
    .filter((p) => [0, 1, 2].includes(p.route) && Number.isFinite(p.time))
    .map((p) => ({ ...p }));
  n.refresh();
  for (const t of rec.towers || [])
    if (n.pads[t.id] && Object.hasOwn(types, t.kind)) {
      const tower = n.tower(t.id, t.kind, t.level, t.spent, t.spec, t.priority);
      tower.total = t.total || 0;
    }
  refreshLinks(n);
  return n;
}
export function predict(g, route = g.route, plan = g.plan) {
  const sim = fromSnapshot({ ...snapshot(g), pending: undefined }, g.skills);
  sim.route = route;
  sim.plan = plan;
  sim.simulating = true;
  sim.start();
  let time = 0,
    breach = false;
  // Track actual HP including midwave orchard healing and post-wave repairs.
  // After a breach, still measure the full volume that a player must intercept.
  while (sim.mode === 'running' && time < 180) {
    sim.step();
    time += STEP;
    if (sim.mode === 'lost') {
      breach = true;
      sim.mode = 'running';
      sim.hp = 100;
    }
  }
  return {
    leak: sim.leaked + sim.water,
    seconds: time,
    stopped: sim.removed,
    goal: !breach && !!sim.last?.goal,
    breach,
    after: breach ? 0 : sim.hp,
  };
}
