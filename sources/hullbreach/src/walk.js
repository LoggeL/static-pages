import * as THREE from 'three';
import { CELL, DIRS } from './ship/generate.js';
import { airlock } from './sim/boarding.js';
import { ROOM_NAMES } from './ship/classes.js';

const V = () => new THREE.Vector3();
const EYE = 1.68, RAD = .32, CYCLE = 1.35;     // m, m, seconds an airlock takes before it opens

/** First person inside a ship, in its own coordinates. Walls, doors, ladders, wind towards breaches. `room` says where to begin, without it on the bridge. */
export class Walk {
  constructor(ship, room = null) {
    this.ship = ship; const { cls } = ship; this.yaw = 0; this.pitch = 0; this.vel = V(); this.oxygen = 1; this.bob = 0; this.done = null; this.climb = 0; this.stepT = 0;
    const slot = ship.body.slot, own = ship.hull.owner, pick = (t) => ship.comp.rooms.filter((r) => r.type === t && !r.lost && r.p > 50 && r.def.cells.some((c) => own[c] === slot));
    const r = room || pick('bridge')[0] || pick('cic')[0] || pick('corridor')[0] || ship.comp.rooms.find((x) => !x.lost);
    const c = r.def.cells.find((k) => own[k] === slot && cls.wall[k * 6 + 3] !== 2) ?? r.def.cells[0], p = cls.centre(c); this.pos = V().set(p[0], p[1] - CELL[1] / 2 + .1, p[2]); this.cell = c;
    if (room && room.type !== 'bridge') { let far = 0; for (const [d, yaw] of [[5, 0], [4, Math.PI], [0, -Math.PI / 2], [1, Math.PI / 2]]) { let n = 0, k = c; while (n < 12 && cls.wall[k * 6 + d] === 0) { k = cls.neighbour(k, d); n++; } if (n > far) { far = n; this.yaw = yaw; } } }   // look along the room, not at its wall
    this.doorAt = new Map(); ship.comp.doors.forEach((d) => { this.doorAt.set(d.c * 6 + d.d, d); this.doorAt.set(cls.neighbour(d.c, d.d) * 6 + (d.d ^ 1), d); }); this.open = new Float32Array(ship.comp.doors.length); this.hot = new Float32Array(ship.comp.doors.length);   // hot: seconds a door stays open for others
    this.cycle = new Float32Array(ship.comp.doors.length); this.want = 0; this.wait = 0;   // seconds spent in front of an airlock; direction chosen at a ladder and seconds spent below or above a hatch that is one
  }

  room() { const id = this.ship.cls.room[this.cell]; return id >= 0 ? this.ship.comp.rooms[id] : null; }

  step(dt, i, audio) {
    const { ship } = this, { cls } = ship; if (this.done) return;
    this.yaw -= i.lookX; this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - i.lookY));
    const r = this.room(); if (!r || ship.hull.owner[this.cell] !== ship.body.slot) { this.done = 'space'; return; }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), run = i.boost ? 5.4 : 2.9, wx = (-s * i.fwd + c * i.side) * run, wz = (-c * i.fwd - s * i.side) * run, k = 1 - Math.exp(-dt * 11);
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k; this.wind = 0;
    if (r.breach > 0 && r.p > 3) { const x = r.out.x - this.pos.x, z = r.out.z - this.pos.z, l = Math.hypot(x, z) || 1; this.wind = Math.min(1, r.p / 60) * Math.min(1, r.breach / 5); const f = this.wind * 26 * dt * Math.min(1, 6 / l + .35); this.vel.x += x / l * f; this.vel.z += z / l * f; if (l < 1.7 && this.wind > .25) { this.done = 'space'; return; } }
    this.oxygen = Math.max(0, Math.min(1, this.oxygen + (r.p < 30 && (r.type !== 'hangar' || r.lost) ? -dt / 75 : dt / 10) - (r.fire > .2 ? dt * r.fire * .16 : 0))); if (this.oxygen <= 0) { this.done = 'air'; return; }
    // doors slide when someone stands in front of them, unless pressure keeps them shut
    this.prompt = '';
    ship.comp.doors.forEach((d, n) => { const near = d.kind === 'door' && this.near(d), hot = this.hot[n] > 0 || d.broken, A = ship.comp.rooms[d.a], B = ship.comp.rooms[d.b], free = d.broken || d.closed < .5 || (d.locked && ship.side === 0 && Math.abs(A.p - B.p) < 6 && !A.vent && !B.vent), lock = near && !free && this.lock(d);
      if (lock) { if (!this.cycle[n]) audio?.play('door', { own: true, gain: .35, pitch: .7 }); this.cycle[n] += dt; } else if (!near) this.cycle[n] = 0; const pass = free || (lock && this.cycle[n] >= CYCLE);
      if (hot) this.hot[n] -= dt; if (near && !pass) this.prompt = lock ? 'Schleuse: Druckausgleich' : d.locked ? 'Schott verriegelt' : 'Schott verriegelt: Druckunterschied'; const was = this.open[n]; this.open[n] += ((hot || (near && pass) ? 1 : 0) - was) * Math.min(1, dt * 7); if (near && was < .1 && this.open[n] >= .1) audio?.play('door', { own: true, gain: .6 }); });
    this.move(0, this.vel.x * dt); this.move(2, this.vel.z * dt);
    // ladders
    const p = cls.centre(this.cell), wu = cls.wall[this.cell * 6 + 2], wd = cls.wall[this.cell * 6 + 3], up = wu === 2, down = wd === 2, floor = p[1] - CELL[1] / 2 + .1, at = Math.hypot(this.pos.x - p[0], this.pos.z - p[2]) < 1.15;
    if (at && (up || down)) { this.prompt = up && down ? 'Leertaste hoch, C runter' : up ? 'Leertaste: Leiter hoch' : 'C: Leiter runter'; const dir = (i.up && up ? 1 : 0) - (i.down && down ? 1 : 0); if (dir && dir !== this.want && !this.climb) { this.want = dir; this.wait = 0; }
      if (this.want && !this.climb) {
        const h = this.doorAt.get(this.cell * 6 + (this.want > 0 ? 2 : 3)), bolt = h && h.locked && !h.broken && ship.side !== 0; if (bolt) { this.prompt = 'Luke verriegelt'; this.want = 0; } else if (h && h.closed > .5 && this.lock(h) && (this.wait += dt) < CYCLE) this.prompt = 'Schleuse: Druckausgleich'; else { this.climb = this.want; this.want = this.wait = 0; this.ladder = [p[0], p[2]]; }
      }
    } else this.want = this.wait = 0;
    // tall halls have no deck to stand on halfway up: let go of the floor and float
    if (!this.climb && (wu === 0 || wd === 0)) { if (!this.prompt) this.prompt = wu === 0 && wd === 0 ? 'Leertaste hochschweben, C runter' : wu === 0 ? 'Leertaste: hochschweben' : 'C: runterschweben'; const dir = (i.up && wu === 0 ? 1 : 0) - (i.down && wd === 0 ? 1 : 0); if (dir) { this.climb = dir; this.ladder = [this.pos.x, this.pos.z]; } }
    if (this.climb) {
      this.pos.x += (this.ladder[0] - this.pos.x) * Math.min(1, dt * 8); this.pos.z += (this.ladder[1] - this.pos.z) * Math.min(1, dt * 8); this.pos.y += this.climb * dt * 2.6; const n = this.find(); if (n >= 0) this.cell = n;
      const f = cls.centre(this.cell)[1] - CELL[1] / 2 + .1; if (this.climb > 0 ? this.pos.y >= this.goal(1) : this.pos.y <= this.goal(-1)) { this.pos.y = Math.round((this.pos.y - .1 - cls.org[1]) / CELL[1]) * CELL[1] + cls.org[1] + .1; this.climb = 0; this.from = undefined; } void f;
    } else { this.from = undefined; if (this.pos.y > floor + .01) this.pos.y = Math.max(floor, this.pos.y - dt * 6); else this.pos.y = floor; }
    const v = Math.hypot(this.vel.x, this.vel.z); if (v > .6 && !this.climb) { this.bob += dt * v * 2.1; if ((this.stepT -= dt * v) < 0) { this.stepT = 1.55; audio?.play('step', { own: true, gain: .5, pitch: .92 + Math.random() * .16 }); } }
  }

  goal(dir) { if (this.from === undefined) this.from = this.pos.y; return this.from + dir * CELL[1]; }
  /** An airlock this person can use: bolted ones obey the crew only. */
  lock(d) { return airlock(d) && (!d.locked || this.ship.side === 0); }
  near(d) { const p = this.ship.cls.centre(d.c), D = DIRS[d.d]; return Math.abs(p[1] - this.pos.y - 1) < 1.6 && Math.hypot(p[0] + D[0] * 2 - this.pos.x, p[2] + D[2] * 2 - this.pos.z) < 1.9; }
  find() { return this.ship.cls.cellAt([this.pos.x, this.pos.y + .5, this.pos.z]); }

  move(ax, d) {
    const { cls, hull } = this.ship, key = ax === 0 ? 'x' : 'z', other = ax === 0 ? 'z' : 'x', p = cls.centre(this.cell), size = 2;
    let n = this.pos[key] + d; const o = this.pos[other] - p[ax === 0 ? 2 : 0], rel = n - p[ax], f = (ax === 0 ? 0 : 4) + (rel > 0 ? 0 : 1), w = cls.wall[this.cell * 6 + f];
    // door jambs also stop sideways movement inside the frame
    if (Math.abs(rel) > size - RAD) {
      const door = w === 2 ? this.doorAt.get(this.cell * 6 + f) : null, pass = w === 0 || (door && door.kind === 'door' && Math.abs(o) < .68 - RAD * .6 && this.open[door.id] > .6);
      if (!pass) { n = p[ax] + Math.sign(rel) * (size - RAD); this.vel[key] = 0; }
    }
    this.pos[key] = n; const c = this.find(); if (c !== this.cell && c >= 0) { if (cls.room[c] >= 0 && hull.owner[c] === this.ship.body.slot) this.cell = c; else if (hull.owner[c] !== this.ship.body.slot) this.done = 'space'; else this.pos[key] -= d; }
  }

  camera(cam, shake) {
    const b = this.ship.body, h = EYE + Math.sin(this.bob * 2) * .028; b.toWorld(P.set(this.pos.x + Math.cos(this.bob) * .012, this.pos.y + h, this.pos.z), cam.position);
    E.set(this.pitch + shake.x, this.yaw + shake.y, shake.z, 'YXZ'); cam.quaternion.setFromEuler(E).premultiply(b.quat);
  }

  view() { const r = this.room(); return { roomId: r ? r.id : -1, room: r ? ROOM_NAMES[r.type] : 'Weltraum', deck: r ? this.ship.cls.n[1] - this.ship.cls.xyz(this.cell)[1] : 0, pressure: r ? r.p : 0, oxygen: this.oxygen, prompt: this.prompt || '' }; }
}
const P = V(), E = new THREE.Euler();
