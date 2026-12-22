import * as THREE from 'three';
import { clamp } from '../math.js';
import { DRAIN } from './shield.js';
import { WEAPONS } from './weapons.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), d = V(), TAU = Math.PI * 2;
/** Pause between two salvos and between two strings in seconds; how long a decoy burns. */
export const DECOY = { gap: 20, burn: 3.6, near: 1.5, far: 4, lure: { missile: .72, torpedo: .5 } };
/** String of n every `every` seconds, armed after `arm`; springs at an enemy hull closer than sense; point defence sees it from seen metres. */
export const MINE = { gap: 12, n: 4, every: .5, arm: 3, sense: 160, seen: 260, cap: 96 };
DRAIN.mine ??= WEAPONS.mine.drain;
const drop = (list, i) => { list[i] = list[list.length - 1]; list.pop(); };

/**
 * Decoys and mines. Lives in world.gadgets and runs with world.systems.
 *   decoy(ship), mine(ship)                       use one charge: 'ok', 'wait' (still loading), 'empty' or 'none' (the class has none)
 *   lay({ side, pos, vel, armed, owner })         one mine, for missions that place a field in advance; returns it
 * Charges are ship.ammo.decoy and ship.ammo.mine, so stations restock them; the pauses are ship.decoyT and ship.mineT.
 * The player decides alone, unless ship.unattended is set (fighter, walk).
 */
export class Gadgets {
  constructor(world) { this.world = world; this.decoys = []; this.salvos = []; this.mines = []; this.strings = []; this.live = []; this.nobody = []; this.t = 0; this.tick = 0; world.gadgets = this; world.systems.push(this); }

  outfit(s) {
    const { spec, length } = s.cls; s.ammo.decoy = s.ammoMax.decoy = spec.decoys ?? (s.fixed ? 0 : s.noncombat ? 2 : length < 90 ? 3 : length < 150 ? 4 : length < 200 ? 5 : 6);
    s.ammo.mine = s.ammoMax.mine = spec.mines ?? ({ frigate: 6, destroyer: 3 }[s.classId] || 0); s.decoyT = s.mineT = 0;
  }
  ready(s, kind) { if (s.decoyT === undefined) this.outfit(s); return s.dead || !s.ammoMax[kind] ? 'none' : s.ammo[kind] < 1 ? 'empty' : s[`${kind}T`] > 0 ? 'wait' : 'ok'; }

  // --- decoys ----------------------------------------------------------------------------
  /** Flares and chaff in all directions, a little towards the stern. */
  decoy(ship) {
    const st = this.ready(ship, 'decoy'); if (st !== 'ok') return st; const { world } = this, B = ship.body, h = B.half, len = ship.cls.length, n = len < 100 ? 6 : len < 190 ? 7 : 8, S = { id: world.nextId++, owner: ship, age: 0, list: [], looks: 0, fooled: 0 }; ship.ammo.decoy--; ship.decoyT = DECOY.gap;
    for (let i = 0; i < n; i++) {
      const u = (i + world.rand() * .6) / n * TAU, x = Math.cos(u), y = Math.sin(u), v = 32 + world.rand() * 14;
      const o = { id: world.nextId++, kind: 'decoy', name: 'Täuschkörper', owner: ship, side: ship.side, radius: 2, gone: false, age: 0, life: DECOY.burn + .4 + world.rand(), pos: V(), vel: V() };
      B.toWorld(a.set(x * h.x * .8, y * h.y * .8, h.z * (.2 + .4 * world.rand())).add(B.mid), o.pos); B.velAt(o.pos, o.vel).add(B.dirWorld(b.set(x * v, y * v, 24 + 16 * world.rand()), b)); S.list.push(o); this.decoys.push(o);
    }
    this.salvos.push(S); world.emit('decoy', { owner: ship, n, pos: ship.pos }); return 'ok';
  }

  /** Seconds until a missile reaches its target; it still gains speed on the way. */
  eta(m) { b.copy(m.target.pos).sub(m.pos); const l = b.length(), D = Math.max(0, l - m.target.radius * .5), v = Math.max(20, c.copy(m.vel).sub(m.target.vel).dot(b) / l), { accel, top } = m.w, t = Math.max(0, (top - v) / accel), s = v * t + accel * t * t / 2; return s >= D ? (Math.sqrt(v * v + 2 * accel * D) - v) / accel : t + (D - s) / Math.max(top, v); }

  /** Every missile looks once per salvo. It falls for a decoy that burns brightly, lies ahead of it and stands clear of the ship: thrown at 4 to 1.5 s, seen from the stern or the side. */
  lure(S) {
    const { world } = this, ship = S.owner, glow = clamp(S.age / .35) * clamp((DECOY.burn - S.age) / 1.6); if (glow < .02) return;
    for (const m of world.missiles) {
      const base = DECOY.lure[m.kind]; if (!base || m.gone || m.target !== ship || m.looked === S.id || m.age < m.delay) continue;
      const T = this.eta(m); if (T > DECOY.far || (S.age < .4 && T > .8)) continue; m.looked = S.id; S.looks++; const D = m.pos.distanceTo(ship.pos); let best = null, bs = 0;
      for (const o of S.list) { if (o.gone) continue; a.copy(o.pos).sub(m.pos); const l = a.length(), cone = 1 - a.angleTo(m.dir) / .7; if (cone <= 0) continue; const s = Math.min(1, cone * 1.25) * clamp(.72 + (D - l) / (ship.body.half.z * 1.6), .3, 1) * (.92 + .08 * world.rand()); if (s > bs) { bs = s; best = o; } }
      if (best && world.rand() < base * bs * glow * clamp((T - .6) / (DECOY.near - .6))) { m.target = best; S.fooled++; world.emit('decoyed', { m, ship }); }
    }
  }

  // --- mines -------------------------------------------------------------------------------
  mine(ship) { const st = this.ready(ship, 'mine'); if (st !== 'ok') return st; ship.ammo.mine--; ship.mineT = MINE.gap; this.strings.push({ ship, n: 0, t: 0 }); return 'ok'; }

  lay({ side, pos, vel = null, armed = false, owner = null }) {
    const { world, mines } = this; if (mines.length >= MINE.cap) mines.shift().gone = true;
    const m = { id: world.nextId++, kind: 'mine', name: 'Mine', side, owner: owner || (this.nobody[side] ||= { side, vel: V(), name: 'Minenfeld' }), pos: V().copy(pos), vel: V(), radius: 1.5, hp: WEAPONS.mine.hp, age: armed ? MINE.arm : 0, gone: false, hunt: 0 }; if (vel) m.vel.copy(vel); mines.push(m); return m;
  }

  pay(S, dt) { // one after the other over the stern, a little to alternating sides
    const { ship } = S, B = ship.body; if (ship.dead) return true; if ((S.t -= dt) > 0) return false; S.t += MINE.every; const k = S.n++, side = k & 1 ? 1 : -1;
    B.toWorld(a.set(side * B.half.x * .3, 0, B.half.z + 6).add(B.mid), a); B.velAt(a, b).add(B.dirWorld(c.set(side * (22 + 10 * this.world.rand()), (this.world.rand() - .5) * 50, 30), c)); const m = this.lay({ side: ship.side, pos: a, vel: b, owner: ship }); this.world.emit('mine', { owner: ship, mine: m, first: k === 0 }); return S.n >= MINE.n;
  }

  /** Enemy hull within reach, measured from its box. */
  sense(m) {
    for (const s of this.world.ships) if (s.side !== m.side && !s.dead) { const B = s.body, r = B.radius + MINE.sense; if (B.pos.distanceToSquared(m.pos) > r * r) continue; B.toLocal(m.pos, a).sub(B.mid); const h = B.half, x = Math.max(0, Math.abs(a.x) - h.x), y = Math.max(0, Math.abs(a.y) - h.y), z = Math.max(0, Math.abs(a.z) - h.z); if (x * x + y * y + z * z < MINE.sense ** 2) return s; }
    return null;
  }

  /** From here on it is a missile like any other: shields, hull, point defence and reports work as usual. */
  spring(m, ship) {
    const { world } = this, r = () => world.rand() - .5, M = { id: m.id, kind: 'mine', name: 'Mine', w: WEAPONS.mine, owner: m.owner, side: m.side, pos: m.pos, vel: m.vel, dir: V().copy(ship.pos).sub(m.pos).normalize(), quat: new THREE.Quaternion(), target: ship, hp: m.hp, age: 0, gone: false, aim: V().set(r(), r(), r()), delay: .3, radius: 2 };
    m.gone = true; world.missiles.push(M); this.live.push(M); world.emit('mineSprung', { mine: M, ship });
  }

  kill(m, by) { if (m.gone) return; m.gone = true; m.shot = true; this.world.fx.explosion(m.pos, m.vel, 6, 'missile'); this.world.emit('mineBlast', { mine: m, pos: m.pos, shot: true, by }); }

  /** Nearest enemy mine for a point defence mount at `from`; up is the axis of the mount. */
  prey(side, from, up) { let best = null, bd = MINE.seen; for (const m of this.mines) if (m.side !== side && !m.gone) { a.copy(m.pos).sub(from); const l = a.length(); if (l < bd && a.dot(up) > -.12 * l) { bd = l; best = m; } } if (best) best.hunt = this.world.time + .5; return best; }

  /** Rounds that meet a mine somebody aims at. */
  flak(m, dt) { for (const s of this.world.shots) { if (s.kind !== 'pdc' || s.side === m.side || s.age > s.life) continue; a.copy(m.pos).sub(s.prev); const k = clamp(a.dot(s.vel) / (s.vel.lengthSq() * dt)); if (a.addScaledVector(s.vel, -dt * k).lengthSq() > 11) continue; s.age = s.life + 1; if (--m.hp <= 0) { this.kill(m, s.owner); return; } } }

  // --- seekers -------------------------------------------------------------------------------
  /** Gas, dust and flares shorten what a seeker sees (world.hazards.lockRange). A missile that loses its target flies to where it expects it, then straight on, and takes it up again when it is near enough. */
  seek(dt) {
    const { world } = this, H = world.hazards; if (!H?.lockRange) return;
    for (const m of world.missiles) {
      const t = m.target?.cls ? m.target : m.lost, g = m.target; if (m.gone || m.kind === 'mine' || !t) continue; if (t.gone || t.dead) { if (m.lost) m.lost = m.target = null; continue; }
      if (m.pos.distanceTo(t.pos) - t.radius < (m.w.range || 6000) * clamp(H.lockRange(m, t))) { m.target = t; m.lost = null; } else if (!m.lost) { m.lost = t; m.target = { kind: 'guess', pos: V().copy(t.pos), vel: V().copy(t.vel), radius: 0, gone: false }; world.emit('lockLost', { m, ship: t }); }
      else if (g && g.pos.addScaledVector(g.vel, dt).distanceToSquared(m.pos) < 160000) m.target = null;
    }
  }

  // --- captains ------------------------------------------------------------------------------
  think() {
    const { world } = this, { ships } = world; for (const s of ships) { s.inbound = 0; s.torpIn = 0; s.early = 0; }
    for (const m of world.missiles) { const t = m.target; if (m.gone || !t?.cls || t.dead || t.side === m.side || !DECOY.lure[m.kind]) continue; const T = this.eta(m); if (T > 1.7 && T < 4.3) { t.inbound++; if (m.kind === 'torpedo') t.torpIn++; } else if (T >= 4.3 && T < 9) t.early++; }
    for (const s of ships) {
      if (s.dead || (s.player && !s.unattended)) continue; const { skill } = s;
      if ((s.inbound || s.early) && this.ready(s, 'decoy') === 'ok') {
        const worth = s.inbound >= 2 || s.torpIn || (s.inbound && (s.ammo.decoy > 3 || s.health() < .6));
        if (worth ? world.rand() < .2 + .75 * skill : s.early > 1 && skill < .45 && world.rand() < .08) this.decoy(s);   // green crews throw too early
      }
      if (this.ready(s, 'mine') === 'ok' && !s.holdFire && world.rand() < .04 + .16 * skill) { // somebody sits on our tail
        s.forward(d); for (const x of ships) { if (x.side === s.side || x.dead || x.fixed) continue; a.copy(x.pos).sub(s.pos); const l = a.length(); if (l > 1500 || l < 280 || a.dot(d) > -.4 * l || x.forward(b).dot(a) > -.5 * l || s.vel.length() < 30) continue; this.mine(s); break; }
      }
    }
  }

  step(dt) {
    const { world, decoys, salvos, mines, strings, live } = this; this.tick++;
    for (const s of world.ships) { if (s.decoyT === undefined) this.outfit(s); else { if (s.decoyT > 0) s.decoyT -= dt; if (s.mineT > 0) s.mineT -= dt; } }
    if (world.beams) for (let i = world.beams.length - 1; i >= 0; i--) { const t = world.beams[i]; if (t.owner.dead || !t.alive) t.owner.lanceEnd(t, 1); }
    if ((this.t -= dt) <= 0) { this.t += .2; this.seek(.2); this.think(); }
    for (let i = salvos.length - 1; i >= 0; i--) { const S = salvos[i]; if ((S.age += dt) > DECOY.burn) { drop(salvos, i); world.emit('decoyEnd', { owner: S.owner, looks: S.looks, fooled: S.fooled }); } else this.lure(S); }
    if (decoys.length) {
      for (let i = decoys.length - 1; i >= 0; i--) { const o = decoys[i]; o.pos.addScaledVector(o.vel, dt); if ((o.age += dt) > o.life) { o.gone = true; drop(decoys, i); } }
      for (const m of world.missiles) { const t = m.target; if (m.gone || t?.kind !== 'decoy') continue; const l = a.copy(t.pos).sub(m.pos).length(); b.copy(m.vel).sub(t.vel); if (l < 16 + b.length() * dt * 1.1) { m.gone = true; world.fx.explosion(m.pos, m.vel, m.kind === 'torpedo' ? 9 : 4, 'missile'); world.emit('strike', { m, ship: null, shield: false, decoy: true }); } }
    }
    for (let i = strings.length - 1; i >= 0; i--) if (this.pay(strings[i], dt)) drop(strings, i);
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i]; if (!m.gone) { m.age += dt; if (m.vel.lengthSq() > .01) { m.pos.addScaledVector(m.vel, dt); m.vel.multiplyScalar(Math.exp(-1.1 * dt)); } if (m.hunt > world.time) this.flak(m, dt); if (!m.gone && m.age > MINE.arm && (this.tick + m.id) % 6 === 0) { const s = this.sense(m); if (s) this.spring(m, s); } }
      if (m.gone) mines.splice(i, 1);
    }
    for (let i = live.length - 1; i >= 0; i--) { const m = live[i]; if (!m.gone) continue; drop(live, i); if (!m.shot) world.emit('mineBlast', { mine: m, pos: m.pos, shot: false }); }
  }
}
