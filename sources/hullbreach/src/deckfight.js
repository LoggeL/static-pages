import { clamp } from './math.js';
import { CELL } from './ship/generate.js';

const NEAR = 3, LIMIT = 44, REACH = 34, EYE = 1.5;     // doors around the player that are played out; figures at once; m, how far they shoot
const HALF = CELL.map((x) => x / 2), O = [0, 0, 0], D = [0, 0, 0];

/**
 * The boarding fight as somebody aboard sees it: every marine of the squads near the player as a figure, plus armed crew
 * where no marines defend. The fight itself stays with sim/boarding.js: figures fall when a squad loses men, and only what
 * the player shoots is taken from the squads here. Knows nothing about drawing, so tools/boarding-test.mjs can run it.
 */
export class DeckFight {
  constructor(walk, action, me = 0) {
    this.walk = walk; this.ship = walk.ship; this.cls = walk.ship.cls; this.action = action; this.me = me; this.groups = new Map(); this.dead = []; this.shots = []; this.ring = 0; this.health = 1; this.hurtT = 9; this.hits = 0; this.kills = 0; this.ammo = 30; this.cool = 0; this.reload = 0; this.recoil = 0; this.hitT = 0; this.near = new Uint8Array(this.cls.rooms.length); this.nearT = 0; this.nextId = 1; this.count = 0;
    this.hall = this.cls.rooms.map(() => null); this.places = new Map(); this.dir = [0, 0, 0];
  }

  /** Rooms within a few doors of the player. */
  around() {
    this.near.fill(0); const r = this.walk.room(); if (!r) return; const Q = [r.id]; this.near[r.id] = 1; for (let i = 0; i < Q.length; i++) { const k = this.near[Q[i]]; if (k > NEAR) continue; for (const x of this.doorsOf(Q[i])) { const o = x.a === Q[i] ? x.b : x.a; if (!this.near[o]) { this.near[o] = k + 1; Q.push(o); } } }
  }
  doorsOf(id) { return this.hall[id] ||= this.ship.comp.doors.filter((x) => x.a === id || x.b === id); }

  /** Standing places of a room, four to a cell, starting next to a door or as far away from it as possible. */
  spot(room, i, door, far) {
    const { cls } = this, { cells } = cls.rooms[room]; let list = cells; if (door) { const p = cls.centre(door.c), key = room * 4096 + door.id * 2 + (far ? 1 : 0); list = this.places.get(key); if (!list) { const D = (c) => { const q = cls.centre(c); return (q[0] - p[0]) ** 2 + ((q[1] - p[1]) * 3) ** 2 + (q[2] - p[2]) ** 2; }; list = cells.slice().sort((a, b) => (far ? D(b) - D(a) : D(a) - D(b))); this.places.set(key, list); } }
    const n = Math.max(1, Math.min(list.length, far ? Math.ceil(list.length * .6) : 4)), c = list[i % n], k = Math.floor(i / n) + i, p = cls.centre(c); return { c, x: p[0] + (k & 1 ? 1 : -1) * (.62 + (i * 7 % 5) * .1), z: p[2] + ((k + (i >> 1)) & 1 ? 1 : -1) * (.7 + (i * 3 % 5) * .1), y: p[1] - CELL[1] / 2 + .1 };
  }

  /** Way between two cells through open cells, doors and hatches of the given rooms. */
  route(from, to, a, b, c) {
    if (from === to) return []; const { cls } = this, { wall, room } = cls, P = new Map([[from, -1]]), Q = [from];
    for (let i = 0; i < Q.length && i < 260; i++) { const k = Q[i]; for (let d = 0; d < 6; d++) { if (wall[k * 6 + d] === 1) continue; const n = cls.neighbour(k, d), r = n >= 0 ? room[n] : -1; if (r < 0 || P.has(n) || (r !== a && r !== b && r !== c)) continue; P.set(n, k); if (n === to) { const out = []; for (let x = n; x !== from; x = P.get(x)) out.unshift(x); return out; } Q.push(n); } }
    return null;
  }

  spawn(g, i, at) { const s = at || this.spot(g.room, i, g.door, g.side !== this.action.side), f = { id: this.nextId++, x: s.x, y: s.y, z: s.z, cell: s.c, yaw: (i * 2.4) % 6.28, stride: 0, step: 0, path: null, goal: s, cool: .4 + (i * .37) % 1.3, burst: 0, hp: g.crew ? 2 : 3, side: g.side, aim: false, foe: null, sees: false, lookT: (i % 7) * .06, pitch: 0, mark: 0 }; g.figs.push(f); return f; }

  /** Bring the figures of every nearby squad up to date with its numbers and its whereabouts. */
  sync() {
    const { action: A, near, groups, ship } = this; let total = 0; for (const g of groups.values()) g.live = false;
    const over = !!A.over;
    for (const s of A.squads) { if (s.n <= 0 || (!near[s.room] && !(s.to >= 0 && near[s.to]))) continue; if (total + s.n > LIMIT) continue; total += s.n; let g = groups.get(s.id); if (!g) groups.set(s.id, g = { id: s.id, side: s.side, s, figs: [], room: s.room, door: null, crew: false, state: '' }); g.live = true; this.group(g, s.n, s.room, s.to, s.door, s.to >= 0 ? (s.cut > 0 ? 'cut' : 'go') : 'hold', s.fighting && !over); }
    // crew without marines takes up arms where the intruders are
    if (!over) for (const s of A.squads) if (s.side === A.side && s.n > 0 && s.fighting && near[s.room] && !A.foes(s.room)) { const r = ship.comp.rooms[s.room], key = -1 - s.room, n = Math.min(5, r.crew); if (n <= 0 || total + n > LIMIT) continue; let g = groups.get(key); if (g?.live) continue; total += n; if (!g) groups.set(key, g = { id: key, side: ship.side, s: null, figs: [], room: s.room, door: this.ship.comp.doors[s.door] || null, crew: true, state: '' }); g.live = true; this.group(g, n, s.room, -1, -1, 'hold', true); }
    for (const [k, g] of groups) if (!g.live) { const gone = g.crew ? g.done || A.hold[g.room] : !A.squads.some((s) => s.id === g.id && s.n > 0); if (g.crew && gone && near[g.room]) { for (const f of g.figs) { f.aim = false; f.given = true; } g.live = true; g.done = true; continue; } if (gone && !over && near[g.room]) for (const f of g.figs) this.fall(f); groups.delete(k); }
    this.count = total;
  }

  group(g, n, room, to, door, state, fighting) {
    if (g.done) return; const { cls, ship } = this, attack = g.side === this.action.side; if (room !== g.room || state !== g.state || to !== g.to) {
      const old = g.room; g.state = state; g.to = to; if (room !== g.room) { g.room = room; const x = ship.comp.doors.find((d) => (d.a === old && d.b === room) || (d.b === old && d.a === room)); g.door = x || null; }
      const x = door >= 0 ? ship.comp.doors[door] : null; g.figs.forEach((f, i) => { let s = this.spot(room, i, state === 'hold' ? g.door : x, state === 'hold' && !attack && !!g.door); if (state === 'go' && x) { const c = cls.room[x.c] === to ? x.c : cls.neighbour(x.c, x.d), p = cls.centre(c); s = { c, x: p[0] + (i % 3 - 1) * .5, y: p[1] - CELL[1] / 2 + .1, z: p[2] + ((i >> 1) % 3 - 1) * .5 }; } f.goal = s; f.path = this.route(f.cell, s.c, cls.room[f.cell], room, to >= 0 ? to : old); if (!f.path) { f.x = s.x; f.y = s.y; f.z = s.z; f.cell = s.c; f.path = []; } });
    }
    g.fighting = fighting; while (g.figs.length < n) this.spawn(g, g.figs.length); while (g.figs.length > n) { let k = 0; for (let i = 1; i < g.figs.length; i++) if (g.figs[i].mark > g.figs[k].mark) k = i; this.fall(g.figs.splice(k, 1)[0]); }
  }
  fall(f) { this.dead.push({ x: f.x, y: f.y, z: f.z, cell: f.cell, yaw: f.yaw, side: f.side, t: 0, turn: f.id % 2 ? 1 : -1 }); if (this.dead.length > 28) this.dead.shift(); }

  /** How far a straight line gets through open cells and open doors, up to `max` metres. */
  sight(x, y, z, dx, dy, dz, max) {
    const { cls, walk } = this, { wall, room } = cls; const o = O, d = D; o[0] = x; o[1] = y; o[2] = z; d[0] = dx; d[1] = dy; d[2] = dz; let c = cls.cellAt(o), t = 0; if (c < 0) return 0;
    for (let i = 0; i < 40; i++) {
      const p = cls.centre(c); let ax = -1, best = 1e9; for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-6) continue; const e = (p[k] + Math.sign(d[k]) * HALF[k] - o[k]) / d[k]; if (e < best) { best = e; ax = k; } } if (ax < 0) return max; if (best >= max) return max; t = Math.max(t, best);
      const f = ax * 2 + (d[ax] > 0 ? 0 : 1), w = wall[c * 6 + f]; if (w === 1) return t; if (w === 2) { if (ax === 1) return t; const door = walk.doorAt.get(c * 6 + f), side = ax === 0 ? 2 : 0; if (!door || door.kind !== 'door' || walk.open[door.id] < .5 || Math.abs(o[side] + d[side] * t - p[side]) > .66 || o[1] + d[1] * t > p[1] - HALF[1] + 2.35) return t; }
      const n = cls.neighbour(c, f); if (n < 0 || room[n] < 0) return t; c = n;
    }
    return t;
  }
  sees(f, x, y, z) { const dx = x - f.x, dy = y - f.y - EYE, dz = z - f.z, l = Math.hypot(dx, dy, dz) || 1; return l < REACH && this.sight(f.x, f.y + EYE, f.z, dx / l, dy / l, dz / l, l) >= l - .3; }

  shot(x, y, z, dx, dy, dz, len, side, mine = false) { const s = this.shots[this.ring] ||= {}; this.ring = (this.ring + 1) % 32; s.x = x; s.y = y; s.z = z; s.dx = dx; s.dy = dy; s.dz = dz; s.len = len; s.t = 0; s.side = side; s.mine = mine; s.fresh = true; }

  step(dt, fire, rand = Math.random) {
    const { walk } = this; if (walk.done) return; if ((this.nearT -= dt) <= 0) { this.nearT = .4; this.around(); } this.sync(); for (const s of this.shots) s.t += dt; for (const f of this.dead) f.t += dt;
    this.hurtT += dt; if (this.hurtT > 4) this.health = Math.min(1, this.health + dt * .12); const px = walk.pos.x, py = walk.pos.y, pz = walk.pos.z, quick = Math.hypot(walk.vel.x, walk.vel.z) > 2 ? .6 : 1; this.threat = 0;
    for (const g of this.groups.values()) for (let i = 0; i < g.figs.length; i++) { const f = g.figs[i]; this.move(f, dt); if (f.given || this.action.over) { f.aim = false; continue; } this.fight(g, f, dt, px, py, pz, quick, rand); }
    this.trigger(dt, fire, rand); if (this.health <= 0) walk.done = 'hurt';
  }

  move(f, dt) {
    const { cls, walk } = this; f.mark = Math.max(0, f.mark - dt); let tx = f.goal.x, ty = f.goal.y, tz = f.goal.z, last = true; if (f.path?.length) { const c = f.path[0], p = cls.centre(c), q = cls.centre(f.cell); last = false; const d = p[0] > q[0] + 1 ? 0 : p[0] < q[0] - 1 ? 1 : p[1] > q[1] + 1 ? 2 : p[1] < q[1] - 1 ? 3 : p[2] > q[2] + 1 ? 4 : 5; ty = p[1] - CELL[1] / 2 + .1; const door = walk.doorAt.get(f.cell * 6 + d); if (door) walk.hot[door.id] = .5; if (d === 2 || d === 3) { tx = q[0]; tz = q[2]; if (Math.hypot(f.x - tx, f.z - tz) > .3) ty = f.y; } else { const w = cls.wall[f.cell * 6 + d] === 2; tx = p[0]; tz = p[2]; if (!w) { if (d < 2) tz += clamp(f.z - p[2], -.9, .9); else tx += clamp(f.x - p[0], -.9, .9); } else { const off = d < 2 ? f.z - q[2] : f.x - q[0]; if (Math.abs(off) > .3 && Math.abs(d < 2 ? f.x - q[0] : f.z - q[2]) > .9) { tx = q[0]; tz = q[2]; } } ty = f.y; } }
    const dx = tx - f.x, dy = ty - f.y, dz = tz - f.z, l = Math.hypot(dx, dz), v = Math.min(last ? 3.4 : 4.6, l / dt); f.speed = l > .05 ? v : 0; if (l > .05) { f.x += dx / l * v * dt; f.z += dz / l * v * dt; f.turnTo = Math.atan2(-dx, -dz); f.stride += dt * v * 2.3; } if (Math.abs(dy) > .01) { f.y += Math.sign(dy) * Math.min(Math.abs(dy), dt * 3.2); f.speed = Math.max(f.speed, 1.5); f.stride += dt * 5; }
    if (!last) { const c = f.path[0], p = cls.centre(c); if (Math.abs(f.x - p[0]) < 1.7 && Math.abs(f.z - p[2]) < 1.7 && Math.abs(f.y - (p[1] - CELL[1] / 2 + .1)) < .15) { f.cell = c; f.path.shift(); } }
    const want = f.foe && f.aim ? f.lookYaw : f.turnTo ?? f.yaw, d = Math.atan2(Math.sin(want - f.yaw), Math.cos(want - f.yaw)); f.yaw += clamp(d, -dt * 7, dt * 7);
  }

  /** Look for somebody to shoot at: the player when in view, otherwise the closest figure of the other side. */
  fight(g, f, dt, px, py, pz, quick, rand) {
    const hostile = f.side !== this.me; if ((f.lookT -= dt) <= 0) {
      f.lookT = .3 + rand() * .15; const l = Math.hypot(px - f.x, py - f.y, pz - f.z); f.sees = hostile && l < REACH && this.sees(f, px, py + 1.3, pz); let best = null, bd = REACH; for (const o of this.groups.values()) if (o.side !== f.side && !o.done) for (const t of o.figs) { const k = Math.hypot(t.x - f.x, (t.y - f.y) * 2, t.z - f.z); if (k < bd && this.sees(f, t.x, t.y + 1.2, t.z)) { bd = k; best = t; } }
      if (f.sees && (!best || l < bd * 1.3 || rand() < .3)) best = this.walk; f.foe = best; if (!best && g.fighting && f.speed < .1) f.foe = null;
    }
    const t = f.foe; f.aim = !!t; if (!t) { f.burst = 0; return; } const me = t === this.walk, x = me ? px : t.x, y = (me ? py : t.y) + 1.2, z = me ? pz : t.z, dx = x - f.x, dy = y - f.y - 1.4, dz = z - f.z, l = Math.hypot(dx, dy, dz) || 1; f.lookYaw = Math.atan2(-dx, -dz); f.pitch = Math.asin(clamp(dy / l, -.9, .9)); if (me) this.threat++;
    if ((f.cool -= dt) > 0) return; let turn = f.lookYaw - f.yaw; turn = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))); if (turn > .25) { f.cool = .08; return; } if (f.burst <= 0) f.burst = 2 + Math.floor(rand() * 3);
    f.burst--; f.cool = f.burst > 0 ? .11 : .7 + rand() * 1.1; const e = .035, ex = dx / l + (rand() - .5) * e, ey = dy / l + (rand() - .5) * e, ez = dz / l + (rand() - .5) * e, sx = f.x + dx / l * .75, sy = f.y + 1.4, sz = f.z + dz / l * .75; this.shot(sx, sy, sz, ex, ey, ez, this.sight(f.x, sy, f.z, ex, ey, ez, 60) - .75, f.side);
    if (!me) { t.mark = 1.5; return; } if (this.hurtT > .6 && rand() < .16 * quick * (1.15 - l / REACH)) { this.health -= .14 + rand() * .1; this.hurtT = 0; this.hits++; }
  }

  /** The player's carbine: 30 rounds, reloads by itself. */
  trigger(dt, fire, rand) {
    this.cool -= dt; this.hitT -= dt; this.recoil *= Math.exp(-dt * 14); if (this.reload > 0) { if ((this.reload -= dt) <= 0) { this.reload = 0; this.ammo = 30; } return; } if (!fire || this.cool > 0) return;
    const { walk } = this, e = .008, cy = Math.cos(walk.pitch), d = this.dir; d[0] = -Math.sin(walk.yaw) * cy + (rand() - .5) * e; d[1] = Math.sin(walk.pitch) + (rand() - .5) * e; d[2] = -Math.cos(walk.yaw) * cy + (rand() - .5) * e; this.cool = .115; this.recoil = 1; this.fired = true; if (--this.ammo <= 0) this.reload = 1.5;
    const x = walk.pos.x, y = walk.pos.y + 1.68, z = walk.pos.z; let len = this.sight(x, y, z, d[0], d[1], d[2], 70), hit = null, group = null;
    for (const g of this.groups.values()) if (g.side !== this.me && !g.done) for (const f of g.figs) { const rx = f.x - x, rz = f.z - z, k = d[0] * d[0] + d[2] * d[2]; if (k < 1e-5) continue; const t = (rx * d[0] + rz * d[2]) / k; if (t < 0 || t > len) continue; const h = y + d[1] * t - f.y; if (h < 0 || h > 1.86 || Math.hypot(rx - d[0] * t, rz - d[2] * t) > (h > 1.5 ? .17 : .3)) continue; len = t; hit = f; group = g; hit.head = h > 1.5; }
    this.shot(x + d[0] * 1.02 + Math.cos(walk.yaw) * .115, y - .11 + d[1] * 1.02, z + d[2] * 1.02 - Math.sin(walk.yaw) * .115, d[0], d[1] + .1 / Math.max(3, len), d[2], len - 1, this.me, true); if (!hit) return; this.hitT = .12; hit.hp -= hit.head ? 3 : 1; hit.foe = walk; hit.aim = true; hit.lookT = .5; if (hit.hp > 0) return;
    this.kills++; group.figs.splice(group.figs.indexOf(hit), 1); this.fall(hit); if (group.crew) this.action.crewLoss(this.ship.comp.rooms[group.room], 1); else this.action.shoot(group.s);
  }
}
