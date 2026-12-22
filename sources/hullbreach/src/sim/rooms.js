import * as THREE from 'three';
import { DIRS, SUB } from '../ship/generate.js';

const AREA = [3.2 * 4, 3.2 * 4, 16, 16, 4 * 3.2, 4 * 3.2];
const v = new THREE.Vector3(), d = new THREE.Vector3();
const linkTo = new Int32Array(1024), linkA = new Float64Array(1024); let linkN = 0, far = 0;     // rooms the rays of one probe ended in

/** Outermost point of the hull on the line through p along x (0) or y (1), seen from side s. Null when there is none. Kept per class on the grid of the voxels. */
function skin(cls, axis, p, s) {
  const { org, vs, vdim } = cls, u = axis ? 0 : 1, k = Math.floor(((axis ? p.x : p.y) - org[u]) / vs[u]), z = Math.floor((p.z - org[2]) / vs[2]); if (k < 0 || z < 0 || k >= vdim[u] || z >= vdim[2]) return null;
  const all = cls.skins ||= [null, null, null, null], n = axis * 2 + (s > 0 ? 1 : 0), map = all[n] ||= new Float32Array(vdim[u] * vdim[2]).fill(1e9), o = k + vdim[u] * z; let t = map[o];
  if (t === 1e9) {   // big steps first, then 10 cm
    const w = org[u] + (k + .5) * vs[u], d = org[2] + (z + .5) * vs[2], big = axis ? .8 : 1.6, end = axis ? Math.max(Math.abs(org[1]), Math.abs(org[1] + cls.n[1] * 3.2)) + 1 : cls.n[0] * 2 + 2, at = (x) => (axis ? cls.inside(w, x, d) : cls.inside(x, w, d));
    for (t = s * end; !at(t);) { t -= s * big; if (t * s < -end) { t = NaN; break; } }
    for (let i = 0; i * .1 < big && at(t + s * .1); i++) t += s * .1; map[o] = t; t = map[o];
  }
  return Number.isNaN(t) ? null : t;
}

/** Air, fire, damage and crew for every compartment of one ship. */
export class Compartments {
  constructor(ship) {
    this.ship = ship; const { cls } = ship;
    this.rooms = cls.rooms.map((r) => ({
      id: r.id, type: r.type, name: r.name, def: r, p: r.type === 'hangar' ? 0 : 101, o2: 1, fire: 0, shock: 0, hp: 1, breach: 0, lost: false, crew: 0, vent: false,
      links: [], out: new THREE.Vector3(), dir: new THREE.Vector3(1, 0, 0), dirty: false, light: 1, red: 0, fl: 0, ventT: 0, unsealed: r.type === 'hangar',
      hyp: 0, loud: false, alive: r.cells.length, w: 0, cooked: false, air: Math.max(20, r.volume), half: Math.cbrt(r.volume) * .5,
    }));
    this.doors = cls.doors.map((x) => ({ id: x.id, a: x.a, b: x.b, c: x.c, d: x.d, kind: x.kind, closed: (this.rooms[x.a].p < 1) === (this.rooms[x.b].p < 1) ? 0 : 1, broken: false, A: this.rooms[x.a], B: this.rooms[x.b] }));
    const lit = cls.rooms.map(() => []); for (const c of cls.cells) if (cls.litBy[c] >= 0) lit[cls.litBy[c]].push(c);
    this.lit = lit;
    const weight = { bridge: 4, cic: 5, engine: 1.2, reactor: 1, hangar: .4, crew: 2, mess: 1.5, medbay: 1.5, magazine: .7, tank: .1 };
    let sum = 0; for (const r of this.rooms) { r.w = (weight[r.type] || 1) * r.def.cells.length; sum += r.w; }
    const all = cls.spec.crew || 0; let left = all; for (const r of this.rooms) { r.crew = Math.floor(all * r.w / sum); left -= r.crew; }
    for (const r of this.rooms) if (left > 0 && r.type !== 'hangar') { r.crew++; left--; }
    this.queue = []; this.queueAt = 0; this.still = false; this.lightCursor = 0; this.air = 1; this.version = 0;
  }

  crew() { let n = 0; for (const r of this.rooms) n += r.crew; return n; }

  touch(id) { const r = this.rooms[id]; if (r && !r.dirty) { r.dirty = true; this.queue.push(id); } }

  /** Cells changed: re-check their rooms and the rooms behind the plating. */
  touchCells(cells) {
    for (let i = 0; i < cells.length; i++) this.touchCell(cells[i]);
  }
  touchCell(c) {
    const { room, litBy, nb } = this.ship.cls; if (room[c] >= 0) this.touch(room[c]); else if (litBy[c] >= 0) this.touch(litBy[c]);
    for (let o = c * 6, e = o + 6; o < e; o++) { const n = nb[o]; if (n >= 0 && room[n] >= 0) this.touch(room[n]); }
  }

  /**
   * Trace from every wall face through the damage field. Open paths become breaches or links. Sixteen rays per face are dear, so each class remembers how many
   * cells the rays of a face need in an intact hull; as long as none of these cells is hurt the face is still tight.
   */
  probe(id) {
    const { hull, cls } = this.ship, r = this.rooms[id], { room, wall, nb } = cls, { owner, hurt } = hull, slot = this.ship.body.slot, cells = r.def.cells, tight = cls.tight ||= new Uint8Array(cls.count * 6);
    r.dirty = false; r.links.length = 0; linkN = 0;
    let alive = 0, integ = 0, area = 0, unsealed = r.type === 'hangar'; r.out.set(0, 0, 0); r.dir.set(0, 0, 0);
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i]; if (owner[c] !== slot) { unsealed = true; continue; }
      alive++; integ += hull.integrity(c);
      for (let f = 0; f < 6; f++) {
        const o = c * 6 + f; if (!wall[o]) { const k = nb[o]; if (k >= 0 && owner[k] !== slot) { area += AREA[f]; v.set(cls.px[c], cls.py[c], cls.pz[c]); d.set(DIRS[f][0], DIRS[f][1], DIRS[f][2]); r.out.addScaledVector(v, AREA[f]); r.dir.addScaledVector(d, AREA[f]); } continue; }
        let t = tight[o]; if (!t) t = tight[o] = this.depth(c, f, id);
        if (t < 9) { let k = c, whole = true; for (let n = 0; n < t; n++, k = nb[k * 6 + f]) if (hurt[k] || owner[k] !== slot) { whole = false; break; } if (whole) continue; }
        const open = this.rays(c, f, id, slot, hull.dmg, owner);
        if (open) { const a = open / 16 * AREA[f]; area += a; v.set(cls.px[c], cls.py[c], cls.pz[c]); d.set(DIRS[f][0], DIRS[f][1], DIRS[f][2]); r.out.addScaledVector(v, a); r.dir.addScaledVector(d, a); }
      }
    }
    for (let i = 0; i < linkN; i++) r.links.push([linkTo[i], linkA[i]]);
    const before = r.breach; r.breach = area; r.unsealed = unsealed && area > 0;
    if (area > 0) {
      r.out.multiplyScalar(1 / area); if (r.dir.lengthSq() < .01) r.dir.copy(r.out); r.dir.normalize();
      // move the outlet to the skin so jets start at the hole
      const s = Math.sign(r.dir.x) || 1; if (Math.abs(r.dir.x) > .6) { const x = skin(cls, 0, r.out, s); if (x !== null && Math.abs(x - r.out.x) < 12) r.out.x = x; } else if (Math.abs(r.dir.y) > .6) { const y = skin(cls, 1, r.out, Math.sign(r.dir.y)); if (y !== null && Math.abs(y - r.out.y) < 12) r.out.y = y; }
    }
    r.hp = integ / r.def.cells.length; r.alive = alive;
    if (!alive && !r.lost) { r.lost = true; this.ship.casualties(r.crew, 'lost'); r.crew = 0; r.p = 0; r.fire = 0; }
    if (before === 0 && area > 0 && r.p > 40 && r.type !== 'hangar') this.ship.onBreach(r);
    this.version++;
  }

  /** Sixteen rays out of one face. Returns how many reach space; those that end in another room are noted as links. */
  rays(c, f, id, slot, dmg, owner) {
    const { cls } = this.ship, { room, seal, n, vdim, iz } = cls, VX = vdim[0], VY = vdim[1], VZ = vdim[2], n0 = n[0], n1 = n[1], ax = f >> 1, step = f & 1 ? -1 : 1, x0 = (c % n0) * SUB, y0 = (Math.floor(c / n0) % n1) * SUB, z0 = iz[c] * SUB, start = step > 0 ? 2 : 1; let open = 0;
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      let x = x0, y = y0, z = z0; if (ax === 0) { x += start; y += i; z += j; } else if (ax === 1) { y += start; x += i; z += j; } else { z += start; x += i; y += j; }
      for (let s = 0; s < 22; s++) {
        if (ax === 0) x += step; else if (ax === 1) y += step; else z += step;
        if (x < 0 || y < 0 || z < 0 || x >= VX || y >= VY || z >= VZ) { open++; break; }
        const k = (x >> 2) + n0 * ((y >> 2) + n1 * (z >> 2)); if (owner && owner[k] !== slot) { open++; break; }
        const w = x + VX * (y + VY * z); if (seal[w] && (!dmg || dmg[w * 2] < 165)) { if (s > far) far = s; break; }
        const o = room[k]; if (o >= 0 && o !== id) { let q = 0; while (q < linkN && linkTo[q] !== o) q++; if (q === linkN) { linkN++; linkTo[q] = o; linkA[q] = 0; } linkA[q] += AREA[f] / 16; break; }
        if (s === 21) far = 99;
      }
    }
    return open;
  }

  /** Cells (this one included) that keep a face tight in an intact hull, 9 when it has a gap by design and needs the rays every time. */
  depth(c, f, id) {
    const { cls } = this.ship, n = linkN; far = 0; const open = this.rays(c, f, id, 0, null, null); if (open || linkN !== n || far > 40) { linkN = n; return 9; }
    // rays start in the middle of the cell, one voxel before the first they look at
    const s = (f & 1 ? 1 - 1 - far : 2 + 1 + far), k = f & 1 ? Math.floor(-s / SUB + .999) : Math.floor(s / SUB); return Math.min(8, k + 1);
  }

  step(dt) {
    const { rooms, doors, ship } = this, n = rooms.length;
    for (let left = 110; left > 0 && this.queueAt < this.queue.length;) { const id = this.queue[this.queueAt++]; left -= 8 + rooms[id].def.cells.length; this.probe(id); } if (this.queueAt >= this.queue.length) this.queue.length = this.queueAt = 0;
    if (ship.dead && this.still) { if (ship.world.time - ship.deadAt < 45) this.lights(); return; }     // a cold wreck
    let wind = false;
    for (let i = 0; i < n; i++) {
      const r = rooms[i]; if (r.p > .05 || r.fire > 0) wind = true; r.loud = r.fire > .15 || r.vent; if (r.lost || (r.breach === 0 && !r.vent && !r.links.length)) { if (!r.lost) r.ventT = 0; continue; }
      const V = r.air, open = r.breach + (r.vent ? 1.6 : 0);
      if (open > 0 && r.p > .05) {
        const f = 1 - Math.exp(-dt * open * 26 / V), dp = r.p * f; r.p -= dp;
        r.ventT = Math.min(1, r.p / 60) * Math.min(1, .25 + open / 5);
        // reaction of the escaping air on the hull
        if (r.breach > 0) { v.copy(r.dir).multiplyScalar(-dp * 1000 * V * .009); ship.localImpulse(v, r.out); }
      } else r.ventT = 0;
      for (let k = 0; k < r.links.length; k++) { const l = r.links[k], q = rooms[l[0]]; if (q.p < r.p) this.flow(r, q, l[1], dt); }
    }
    for (let i = 0; i < doors.length; i++) {
      const x = doors[i], a = x.A, b = x.B; if (a.lost || b.lost) { if (!a.lost || !b.lost) x.closed = 1; continue; }
      const dp = a.p - b.p, loud = a.loud || b.loud; if (x.closed === 0 && !loud && dp <= .02 && dp >= -.02) continue;
      const diff = loud || dp > 6 || dp < -6;
      x.closed = Math.max(0, Math.min(1, x.closed + (diff ? dt / 1.6 : -dt / 3)));
      if (x.closed < 1) { this.flow(a, b, 2.2 * (1 - x.closed), dt); this.flow(b, a, 2.2 * (1 - x.closed), dt); }
    }
    // fire, crew, repairs, life support
    let air = 0, vol = 0; const life = ship.fn.life * ship.power, medics = ship.fn.medbay;
    for (let i = 0; i < n; i++) {
      const r = rooms[i], V = r.def.volume; if (r.lost) { vol += V; continue; }
      if (r.type === 'hangar') { r.p = 0; continue; } air += r.p * V; vol += V;
      if (r.p >= 100 && r.fire === 0 && r.shock === 0 && r.o2 === 1 && r.hyp === 0) continue;     // nothing happens here
      if (!r.breach && !r.vent && r.p < 100) r.p = Math.min(101, r.p + dt * life * (ship.reserve > 0 ? 1.4 : 0)), ship.reserve -= dt * V * .00002;
      if (r.fire > 0) {
        const oxy = r.p / 101 * r.o2; r.fire += r.fire * (oxy - .38) * .28 * dt; r.o2 = Math.max(0, r.o2 - r.fire * dt * .02);
        r.fire -= Math.min(.09, r.crew * .012) * dt * (oxy > .2 ? 1 : 0); r.shock = Math.min(1, r.shock + r.fire * .03 * dt);
        if (r.p < 14) r.fire -= dt * .9;
        if (r.fire > .55 && ship.rand() < dt * .05) { const x = this.doors[Math.floor(ship.rand() * this.doors.length)]; const o = x && (x.a === r.id ? x.b : x.b === r.id ? x.a : -1); if (o >= 0 && rooms[o].p > 50) rooms[o].fire = Math.max(rooms[o].fire, .2); }
        if (r.fire > .4 && r.crew > 0 && ship.rand() < dt * r.fire * .25) { r.crew--; ship.casualties(1, 'fire'); }
        if (r.fire <= .02) r.fire = 0; else if (r.fire > 1) r.fire = 1;
      } else r.o2 = Math.min(1, r.o2 + dt * .02 * life);
      if (r.p < 25 && r.crew > 0) { r.hyp += dt; if (r.hyp > 3 && ship.rand() < dt * (r.hyp > 25 ? .5 : .06) * (r.crew > 4 ? 2 : 1)) { const k = Math.min(r.crew, 1 + (r.crew >> 3)); r.crew -= k; ship.casualties(k, 'air'); } } else r.hyp = 0;
      if (r.shock > 0) r.shock = Math.max(0, r.shock - dt * ship.repairRate * (r.type === 'crew' || r.type === 'corridor' ? .5 : 1.4) * (r.p > 30 ? 1 : .5));
      if (medics < 0) r.crew = 0;
    }
    this.air = vol ? air / vol / 101 : 0; this.still = !wind;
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
    const { rooms, lit } = this, blink = Math.floor(t * 7);
    for (let k = Math.ceil(rooms.length / 14); k > 0; k--) {
      const i = this.lightCursor = (this.lightCursor + 1) % rooms.length, r = rooms[i]; if (r.lost) continue;
      let p = ship.power > .12 ? .35 + .65 * Math.min(1, ship.power) : (ship.dead ? 0 : .16);
      if (ship.dead) p = Math.sin(i * 12.9 + blink) > .93 && t - ship.deadAt < 40 ? .5 : 0;
      else if (r.shock > .35 && Math.sin(t * 31 + i * 7) + Math.sin(t * 13 + i) > 1.1 - r.shock) p *= .15;
      if (r.hp < .5) p *= .25;
      const red = r.p < 45 && r.type !== 'hangar' ? 1 : 0, fire = r.fire > .03 ? Math.round(r.fire * 8) / 8 + .1 : 0;
      p = Math.round(p * 16) / 16;
      if (p === r.light && red === r.red && fire === r.fl) continue;
      r.light = p; r.red = red; r.fl = fire; const room = ship.cls.room, l = lit[i]; for (let j = 0; j < l.length; j++) hull.light(l[j], p, red, room[l[j]] === i ? fire : 0);
    }
  }
}
