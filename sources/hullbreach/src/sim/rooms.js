import * as THREE from 'three';
import { DIRS, SUB } from '../ship/generate.js';

const AREA = [3.2 * 4, 3.2 * 4, 16, 16, 4 * 3.2, 4 * 3.2];
const v = new THREE.Vector3(), d = new THREE.Vector3();

/** Air, fire, damage and crew for every compartment of one ship. */
export class Compartments {
  constructor(ship) {
    this.ship = ship; const { cls } = ship;
    this.rooms = cls.rooms.map((r) => ({
      id: r.id, type: r.type, name: r.name, def: r, p: r.type === 'hangar' ? 0 : 101, o2: 1, fire: 0, shock: 0, hp: 1, breach: 0, lost: false, crew: 0, vent: false,
      holes: [], links: [], out: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), dirty: false, light: 1, red: 0, ventT: 0, unsealed: r.type === 'hangar',
    }));
    this.doors = cls.doors.map((x) => ({ ...x, closed: 0, broken: false }));
    const lit = cls.rooms.map(() => []); for (const c of cls.cells) if (cls.litBy[c] >= 0) lit[cls.litBy[c]].push(c);
    this.lit = lit;
    const weight = { bridge: 4, cic: 5, engine: 1.2, reactor: 1, hangar: .4, crew: 2, mess: 1.5, medbay: 1.5, magazine: .7 };
    let sum = 0; for (const r of this.rooms) { r.w = (weight[r.type] || 1) * r.def.cells.length; sum += r.w; }
    let left = cls.spec.crew; for (const r of this.rooms) { r.crew = Math.floor(cls.spec.crew * r.w / sum); left -= r.crew; }
    for (const r of this.rooms) if (left > 0 && r.type !== 'hangar') { r.crew++; left--; }
    this.queue = []; this.cursor = 0; this.lightCursor = 0; this.air = 1; this.version = 0;
  }

  crew() { let n = 0; for (const r of this.rooms) n += r.crew; return n; }

  touch(id) { const r = this.rooms[id]; if (r && !r.dirty) { r.dirty = true; this.queue.push(id); } }

  /** Cells changed: re-check their rooms and the rooms behind the plating. */
  touchCells(cells) {
    const { room, litBy, neighbour } = this.ship.cls;
    for (const c of cells) {
      if (room[c] >= 0) this.touch(room[c]);
      else if (litBy[c] >= 0) this.touch(litBy[c]);
      for (let k = 0; k < 6; k++) { const n = neighbour(c, k); if (n >= 0 && room[n] >= 0) this.touch(room[n]); }
    }
  }

  /** Trace from every wall face through the damage field. Open paths become breaches or links. */
  probe(id) {
    const { hull, cls } = this.ship, r = this.rooms[id], { room, wall, vdim, seal, n } = cls, [VX, VY] = vdim, slot = this.ship.body.slot;
    r.dirty = false; r.holes.length = 0; r.links.length = 0;
    let alive = 0, integ = 0, area = 0, unsealed = r.type === 'hangar'; r.out.set(0, 0, 0); r.dir.set(0, 0, 0);
    const links = new Map(), lc = [0, 0, 0];
    for (const c of r.def.cells) {
      if (hull.owner[c] !== slot) { unsealed = true; continue; }
      alive++; integ += hull.integrity(c);
      const cx = c % n[0], cy = Math.floor(c / n[0]) % n[1], cz = Math.floor(c / (n[0] * n[1]));
      for (let f = 0; f < 6; f++) {
        if (!wall[c * 6 + f]) { const k = cls.neighbour(c, f); if (k >= 0 && hull.owner[k] !== slot) { area += AREA[f]; hull.localCentre(c, lc); v.set(lc[0], lc[1], lc[2]); d.set(...DIRS[f]); r.out.addScaledVector(v, AREA[f]); r.dir.addScaledVector(d, AREA[f]); } continue; }
        const ax = f >> 1, step = f & 1 ? -1 : 1; let open = 0;
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
          let x = cx * SUB, y = cy * SUB, z = cz * SUB;
          if (ax === 0) { x += step > 0 ? 2 : 1; y += i; z += j; } else if (ax === 1) { y += step > 0 ? 2 : 1; x += i; z += j; } else { z += step > 0 ? 2 : 1; x += i; y += j; }
          for (let s = 0; s < 22; s++) {
            if (ax === 0) x += step; else if (ax === 1) y += step; else z += step;
            if (x < 0 || y < 0 || z < 0 || x >= VX || y >= VY || z >= vdim[2]) { open++; break; }
            const k = (x >> 2) + n[0] * ((y >> 2) + n[1] * (z >> 2));
            if (hull.owner[k] !== slot) { open++; break; }
            const w = x + VX * (y + VY * z); if (seal[w] && hull.dmg[w * 2] < 165) break;
            const o = room[k]; if (o >= 0 && o !== id) { links.set(o, (links.get(o) || 0) + AREA[f] / 16); break; }
          }
        }
        if (open) { const a = open / 16 * AREA[f]; area += a; hull.localCentre(c, lc); v.set(lc[0], lc[1], lc[2]); d.set(...DIRS[f]); r.out.addScaledVector(v, a); r.dir.addScaledVector(d, a); }
      }
    }
    for (const [o, a] of links) r.links.push([o, a]);
    const before = r.breach; r.breach = area; r.unsealed = unsealed && area > 0;
    if (area > 0) {
      r.out.multiplyScalar(1 / area); if (r.dir.lengthSq() < .01) r.dir.copy(r.out); r.dir.normalize();
      // move the outlet to the skin so jets start at the hole
      const s = Math.sign(r.dir.x) || 1; if (Math.abs(r.dir.x) > .6) { const x = cls.surfaceX(r.out.y, r.out.z, s); if (x !== null && Math.abs(x - r.out.x) < 12) r.out.x = x; } else if (Math.abs(r.dir.y) > .6) { const y = cls.surfaceY(r.out.x, r.out.z, Math.sign(r.dir.y)); if (y !== null && Math.abs(y - r.out.y) < 12) r.out.y = y; }
    }
    r.hp = integ / r.def.cells.length; r.alive = alive;
    if (!alive && !r.lost) { r.lost = true; this.ship.casualties(r.crew, 'lost'); r.crew = 0; r.p = 0; r.fire = 0; }
    if (before === 0 && area > 0 && r.p > 40 && r.type !== 'hangar') this.ship.onBreach(r);
    this.version++;
  }

  step(dt) {
    const { rooms, ship } = this;
    for (let k = 0; k < 6 && this.queue.length; k++) this.probe(this.queue.shift());
    for (const r of rooms) {
      if (r.lost) continue;
      const V = Math.max(20, r.def.volume);
      const open = r.breach + (r.vent ? 1.6 : 0);
      if (open > 0 && r.p > .05) {
        const f = 1 - Math.exp(-dt * open * 26 / V), dp = r.p * f; r.p -= dp;
        r.ventT = Math.min(1, r.p / 60) * Math.min(1, .25 + open / 5);
        // reaction of the escaping air on the hull
        if (r.breach > 0) { v.copy(r.dir).multiplyScalar(-dp * 1000 * V * .009); ship.localImpulse(v, r.out); }
      } else r.ventT = 0;
      for (const [o, a] of r.links) { const q = rooms[o]; if (q.p < r.p) this.flow(r, q, a, dt); }
    }
    for (const x of this.doors) {
      const a = rooms[x.a], b = rooms[x.b]; if (a.lost && b.lost) continue;
      if (a.lost || b.lost) { x.closed = 1; continue; }
      const diff = Math.abs(a.p - b.p) > 6 || a.fire > .15 || b.fire > .15 || a.vent || b.vent;
      x.closed = Math.max(0, Math.min(1, x.closed + (diff ? dt / 1.6 : -dt / 3)));
      if (x.closed < 1) { this.flow(a, b, 2.2 * (1 - x.closed), dt); this.flow(b, a, 2.2 * (1 - x.closed), dt); }
    }
    // fire, crew, repairs, life support
    let air = 0, vol = 0; const life = ship.fn.life * ship.power, medics = ship.fn.medbay;
    for (const r of rooms) {
      if (r.lost) { vol += r.def.volume; continue; }
      const V = r.def.volume; if (r.type !== 'hangar') { air += r.p * V; vol += V; }
      if (r.type === 'hangar') { r.p = 0; continue; }
      if (!r.breach && !r.vent && r.p < 100) r.p = Math.min(101, r.p + dt * life * (ship.reserve > 0 ? 1.4 : 0)), ship.reserve -= dt * V * .00002;
      if (r.fire > 0) {
        const oxy = r.p / 101 * r.o2; r.fire += r.fire * (oxy - .38) * .28 * dt; r.o2 = Math.max(0, r.o2 - r.fire * dt * .02);
        r.fire -= Math.min(.09, r.crew * .012) * dt * (oxy > .2 ? 1 : 0); r.shock = Math.min(1, r.shock + r.fire * .03 * dt);
        if (r.p < 14) r.fire -= dt * .9;
        if (r.fire > .55 && ship.rand() < dt * .05) { const x = this.doors[Math.floor(ship.rand() * this.doors.length)]; const o = x && (x.a === r.id ? x.b : x.b === r.id ? x.a : -1); if (o >= 0 && rooms[o].p > 50) rooms[o].fire = Math.max(rooms[o].fire, .2); }
        if (r.fire > .4 && r.crew > 0 && ship.rand() < dt * r.fire * .25) { r.crew--; ship.casualties(1, 'fire'); }
        if (r.fire <= .02) r.fire = 0; else if (r.fire > 1) r.fire = 1;
      } else r.o2 = Math.min(1, r.o2 + dt * .02 * life);
      if (r.p < 25 && r.crew > 0) { r.hyp = (r.hyp || 0) + dt; if (r.hyp > 3 && ship.rand() < dt * (r.hyp > 25 ? .5 : .06) * (r.crew > 4 ? 2 : 1)) { const k = Math.min(r.crew, 1 + (r.crew >> 3)); r.crew -= k; ship.casualties(k, 'air'); } } else r.hyp = 0;
      if (r.shock > 0) r.shock = Math.max(0, r.shock - dt * ship.repairRate * (r.type === 'crew' || r.type === 'corridor' ? .5 : 1.4) * (r.p > 30 ? 1 : .5));
      if (medics < 0) r.crew = 0;
    }
    this.air = vol ? air / vol / 101 : 0;
    this.lights(dt);
  }

  flow(a, b, area, dt) {
    const dp = a.p - b.p; if (dp <= .02) return;
    const Va = a.def.volume, Vb = b.def.volume, k = Math.min(.45, area * 22 * dt * Math.sqrt(dp / 101) * (1 / Va + 1 / Vb));
    const m = dp * k * (Va * Vb) / (Va + Vb); a.p -= m / Va; b.p += m / Vb;
  }

  /** A few rooms per step get their lamp state refreshed. */
  lights() {
    const { ship } = this, { hull } = ship, t = ship.world.time;
    for (let k = 0; k < Math.ceil(this.rooms.length / 14); k++) {
      const i = this.lightCursor = (this.lightCursor + 1) % this.rooms.length, r = this.rooms[i]; if (r.lost) continue;
      let p = ship.power > .12 ? .35 + .65 * Math.min(1, ship.power) : (ship.dead ? 0 : .16);
      if (ship.dead) p = Math.sin(i * 12.9 + Math.floor(t * 7)) > .93 && t - ship.deadAt < 40 ? .5 : 0;
      else if (r.shock > .35 && Math.sin(t * 31 + i * 7) + Math.sin(t * 13 + i) > 1.1 - r.shock) p *= .15;
      if (r.hp < .5) p *= .25;
      const red = r.p < 45 && r.type !== 'hangar' ? 1 : 0, fire = r.fire > .03 ? Math.round(r.fire * 8) / 8 + .1 : 0;
      p = Math.round(p * 16) / 16;
      if (p === r.light && red === r.red && fire === r.fl) continue;
      r.light = p; r.red = red; r.fl = fire; for (const c of this.lit[i]) hull.light(c, p, red, this.ship.cls.room[c] === i ? fire : 0);
    }
  }
}
