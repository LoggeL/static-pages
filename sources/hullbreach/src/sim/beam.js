import * as THREE from 'three';
import { clamp } from '../math.js';
import { DRAIN } from './shield.js';
import { WEAPONS } from './weapons.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), e = V(), f = V(), lo = V(), ld = V(), to = V(), hitAt = V();
const near = [], entry = [];
const HULL = 1, SHIELD = 2, ROCK = 3;
let found = 0, tough = 0;   // hardness of the voxel that solid() met; the one lanceRay() settled on
DRAIN.beam ??= WEAPONS.beam.drain;

/** Distance along a ray (body coordinates) to the first solid voxel of a body, or -1. Same tests as World.pierce. */
function solid(B, o, d, reach) {
  const { hull } = B, { cls } = hull, { org, vs, vdim, hard, n } = cls, { owner, dmg } = hull, slot = B.slot, m = B.mid, h = B.half; let t0 = 0, t1 = reach;
  for (let i = 0; i < 3; i++) {
    const D = i === 0 ? d.x : i === 1 ? d.y : d.z, P = i === 0 ? o.x : i === 1 ? o.y : o.z, M = i === 0 ? m.x : i === 1 ? m.y : m.z, H = i === 0 ? h.x : i === 1 ? h.y : h.z;
    if (Math.abs(D) < 1e-7) { if (Math.abs(P - M) > H) return -1; continue; }
    let u = (M - H - P) / D, v = (M + H - P) / D; if (u > v) { const x = u; u = v; v = x; } if (u > t0) t0 = u; if (v < t1) t1 = v; if (t0 > t1) return -1;
  }
  const [VX, VY, VZ] = vdim, nx = n[0], ny = n[1], ix = d.x / vs[0], iy = d.y / vs[1], iz = d.z / vs[2], ox = (o.x - org[0]) / vs[0], oy = (o.y - org[1]) / vs[1], oz = (o.z - org[2]) / vs[2];
  for (let t = t0; t <= t1; t += .5) {
    const x = Math.floor(ox + ix * t), y = Math.floor(oy + iy * t), z = Math.floor(oz + iz * t); if (x < 0 || y < 0 || z < 0 || x >= VX || y >= VY || z >= VZ) continue;
    if (owner[(x >> 2) + nx * ((y >> 2) + ny * (z >> 2))] !== slot) continue;
    const v = x + VX * (y + VY * z); if (hard[v] && dmg[v * 2] <= 185) { found = hard[v]; return t; }
  }
  return -1;
}

/** Structural cells the beam has scorched and passed through hang on by threads: they let go, or a finished cut would still hold. off: metres beside the beam
 * along its path over the hull, for the width of the kerf. At most two per call. */
function sever(world, t, B, off) {
  const { hull } = B, { cls } = hull, { n, org } = cls, m = B.mid; B.toLocal(t.from, lo); B.dirLocal(t.dir, ld); const k = (m.x - lo.x) * ld.x + (m.y - lo.y) * ld.y + (m.z - lo.z) * ld.z, R = B.half.length(), P = t.mark; let done = 0, last = -1;
  a.copy(lo).addScaledVector(ld, k); if (t.markOn !== B) { t.markOn = B; P.copy(a); } b.copy(a).sub(P); const l = b.length(); if (l > .6) { P.addScaledVector(b, (l - .6) / l); lo.addScaledVector(b, off / l); }
  for (let s = Math.max(0, k - R), e = Math.min(t.reach + .5, k + R); s < e && done < 2; s += 1.6) {
    const i = Math.floor((lo.x + ld.x * s - org[0]) / 4), j = Math.floor((lo.y + ld.y * s - org[1]) / 3.2), z = Math.floor((lo.z + ld.z * s - org[2]) / 4); if (i < 0 || j < 0 || z < 0 || i >= n[0] || j >= n[1] || z >= n[2]) continue;
    const c = i + n[0] * (j + n[1] * z); if (c === last || hull.owner[c] !== B.slot) continue; last = c; if (hull.integrity(c) > .985) continue; world.tearLoose(B, c, null, 45); done++;
  }
  return done;
}

/**
 * The particle lance: charges, burns, cuts. Mixed into Ship.prototype by gunnery.js. State lives on the turret:
 * phase 0 idle, 1 charging, 2 burning; charge 0..1; left seconds of burn; from, to, dir in world space; hit 0 nothing, 1 hull, 2 shield, 3 rock; struck: the ship it meets.
 * world.beams lists the turrets that charge or burn.
 */
export const LANCE = {
  /** One time setup. A mount with a narrow arc is spinal: the captain has to point the ship. */
  lanceInit(t) {
    t.arc = (t.m.arc ?? 180) * Math.PI / 180; t.spinal = t.arc < .8; if (t.spinal) t.pitch = 0;
    t.phase = 0; t.charge = 0; t.left = 0; t.owner = this; t.from = V(); t.to = V(); t.dir = V(); t.hit = 0; t.struck = null; t.bite = 0; t.tell = 0; t.cut = null; t.done = { hull: 0, shield: 0, cells: 0, ship: null }; t.reach = 0; t.saw = 0; t.mark = V(); t.markOn = null;
  },

  /** Would the lance get through? The side that faces us has to be open, or so weak that it breaks early in the burn. Who has waited long enough also breaks a fresher side. */
  lanceWorth(tgt, eager, idle = 0) {
    const S = tgt.shield; if (!S) return false; const i = S.facing(this.pos), left = S.up(i) ? S.q[i] * S.cap : 0;
    return left <= (eager ? WEAPONS.beam.drain * WEAPONS.beam.burn * clamp(.4 + (idle - 5) * .08, .4, 1.1) : 0);
  },

  /** No friend between muzzle and target. */
  lanceFree(t, dist) {
    for (const s of this.world.ships) if (s !== this && s.side === this.side && !s.dead) { a.copy(s.pos).sub(t.from); const k = a.dot(t.dir); if (k > 0 && k - s.radius < dist && a.lengthSq() - k * k < (s.radius * .75) ** 2) return false; }
    return true;
  },

  /** Where a captain drags the beam: across the keel, where the hull is thinnest. */
  lancePlan(t, B) {
    const { hull } = B, { cls } = hull, nxy = cls.n[0] * cls.n[1], cnt = new Float32Array(cls.n[2]); for (const c of B.cells) if (hull.owner[c] === B.slot) cnt[Math.floor(c / nxy)] += cls.cellHard[c] * hull.integrity(c);
    let best = -1, bs = 1e18; const z0 = B.mid.z - B.half.z, len = B.half.z * 2;
    for (let z = 0; z < cnt.length; z++) { const u = (cls.org[2] + (z + .5) * 4 - z0) / len; if (!cnt[z] || u < .2 || u > .8) continue; const s = cnt[z] * (1 + this.rand() * (1.6 - this.skill)); if (s < bs) { bs = s; best = z; } }
    B.toLocal(t.from, a).sub(B.mid); const c = V().set(a.y, -a.x, 0); if (c.lengthSq() < .02 * a.lengthSq()) c.set(1, 0, 0); c.normalize(); if (this.rand() < .5) c.negate();
    t.cut = { B, c, z: best < 0 ? B.mid.z : cls.org[2] + (best + .5) * 4, ext: (Math.abs(c.x) * B.half.x + Math.abs(c.y) * B.half.y) * 1.08, wob: (1 - this.skill) * 5, ph: this.rand() * 6 };
  },

  lance(t, dt, ready, tgt) {
    if (t.phase === undefined) this.lanceInit(t);
    const { world } = this, w = t.w, hand = this.player && this.manual === 'beam', B = this.body, up = t.m.up; t.cool -= dt * ready; this.axisWorld(t, b); let has = true, want = false;
    if ((t.think -= dt) <= 0) {
      t.think = .2 + this.rand() * .1; t.blocked = !this.clear(t); const far = tgt ? tgt.pos.distanceTo(b) : 1e9;
      t.worth = !!tgt?.cls && far < w.range * .97 * (world.hazards ? this.sight ?? 1 : 1) && (this.lanceWorth(tgt, !this.player, -t.cool) || (this.skill < .4 && !this.player && this.rand() < .02));
      if (t.spinal && !this.player) this.wantNose = tgt && (t.phase > 0 || far > 900) ? tgt : null;
      if (t.phase === 0 && t.worth && !hand && !this.holdFire) { this.muzzle(t, 0, t.from, t.dir); t.free = this.lanceFree(t, far); }
    }
    // where to: the crosshair, the planned cut or the middle of the target
    if (hand) f.copy(this.aim);
    else if (t.cut && !t.cut.B.dead) { const c = t.cut, u = clamp(1 - t.left / w.burn, 0, 1) * 2 - 1; f.copy(c.c).multiplyScalar(u * c.ext); f.x += c.B.mid.x; f.y += c.B.mid.y; f.z = c.z + Math.sin(world.time * 3.1 + c.ph) * c.wob; c.B.toWorld(f, f); }
    else if (tgt) f.copy(tgt.pos); else has = false;
    let yaw = t.rest, pitch = 0;
    if (has) { B.dirLocal(e.copy(f).sub(b), e).normalize(); yaw = Math.atan2(-e.x * up, -e.z); pitch = Math.asin(clamp(e.y * up, -1, 1)); }
    let off = yaw - t.rest; off = Math.atan2(Math.sin(off), Math.cos(off)); const A = t.arc; t.inArc = has && Math.abs(off) <= A * 1.03 && (t.spinal ? Math.abs(pitch) <= A * 1.03 : pitch > -.12);
    off = clamp(off, -A, A); pitch = t.spinal ? clamp(pitch, -A, A) : clamp(pitch, -.1, 1.45);
    let dy = t.rest + off - t.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const dp = pitch - t.pitch, m = (t.phase === 2 ? w.sweep : w.turn) * dt * (.3 + .7 * this.power), miss = Math.hypot(dy, dp), k = miss > m ? m / miss : 1;
    t.yaw += dy * k; t.pitch += dp * k; t.aligned = t.inArc && miss < .02 + m;
    want = hand ? this.trigger : t.worth && t.aligned && t.free && !this.holdFire;
    if (t.phase === 0) { if (want && t.cool <= 0 && !t.blocked && this.power > .15) { t.phase = 1; t.charge = 0; t.goal = tgt; (world.beams ||= []).push(t); world.emit('beamCharge', { owner: this, t, target: tgt }); } else return; }
    this.muzzle(t, 0, t.from, t.dir);
    if (t.phase === 1) {
      t.charge = Math.min(1, t.charge + dt * ready / w.charge); this.lanceRay(t, 0);
      if (this.power < .1 || (!hand && (!tgt || tgt.gone))) { this.lanceEnd(t, w.reload * .4); return; }
      if (t.charge < 1) return;
      if (!hand) { if (!t.aligned || !this.lanceFree(t, tgt.pos.distanceTo(b))) { t.hold = (t.hold || 0) + dt; if (t.hold > 3) this.lanceEnd(t, w.reload * .4); return; } this.lancePlan(t, tgt.body); }
      t.hold = 0; t.phase = 2; t.left = w.burn; t.bite = 0; t.tell = 0; const D = t.done; D.hull = D.shield = D.cells = 0; D.ship = null; if (this.player) this.stats.shots++; world.emit('beamStart', { owner: this, t });
    }
    // the current comes out of the own shield on the side that faces the target
    t.left -= dt; const S = this.shield, i = B.dirLocal(t.dir, e) && S.sideOf(e.x, e.z); if (!S.down[i] && S.q[i] > .06) S.q[i] = Math.max(.06, S.q[i] - w.feed * dt / S.gain('weapon') / S.cap);
    this.lanceBurn(t, dt); if (t.left <= 0 || this.power < .1) this.lanceEnd(t, w.reload);
  },

  lanceEnd(t, cool) { const l = this.world.beams, i = l ? l.indexOf(t) : -1; if (i >= 0) l.splice(i, 1); const was = t.phase; t.phase = 0; t.charge = 0; t.left = 0; t.cut = null; t.cool = cool * (.94 + this.rand() * .12); t.hit = 0; if (this.wantNose && t.spinal) this.wantNose = null; if (was) this.world.emit('beamEnd', { owner: this, t, burnt: was === 2 }); },

  /** Find what the beam meets first. Sets t.to, t.reach, t.hit and t.struck; returns the body, shield hit or rock. skip: metres to leave out, for the next bite behind the last. */
  lanceRay(t) {
    const { world } = this, { from, dir } = t; let reach = t.w.range, kind = 0, what = null; near.length = entry.length = 0;
    const R = world.asteroids; for (let i = 0; i < R.length; i++) { const x = R[i]; if (!x.alive) continue; a.copy(x.pos).sub(from); const k = a.dot(dir); if (k < 0 || k - x.r > reach) continue; const d = x.r * x.r - (a.lengthSq() - k * k); if (d <= 0) continue; const s = k - Math.sqrt(d); if (s < reach) { reach = Math.max(0, s); kind = ROCK; what = i; } }
    for (const B of world.bodies) {
      if (B.dead || B === this.body) continue; const S = B.ship && B.ship !== this && !B.ship.dead ? B.ship.shield : null, r = S ? Math.max(S.radius, B.radius) : B.radius; a.copy(B.pos).sub(from); const k = a.dot(dir); if (k < -r || k - r > reach) continue;
      const d = r * r - (a.lengthSq() - k * k); if (d > 0) { const s = k - Math.sqrt(d); let i = near.length; while (i > 0 && entry[i - 1] > s) { near[i] = near[i - 1]; entry[i] = entry[i - 1]; i--; } near[i] = B; entry[i] = s; }
    }
    for (let i = 0; i < near.length && entry[i] < reach; i++) {
      const B = near[i], S = B.ship && !B.ship.dead ? B.ship.shield : null;
      if (S) { const h = S.enter(from, to.copy(from).addScaledVector(dir, reach)); if (h) { reach *= h.t; kind = SHIELD; what = h; t.struck = B.ship; continue; } }
      const s = solid(B, B.toLocal(from, lo), B.dirLocal(dir, ld), reach); if (s >= 0 && s < reach) { reach = s; kind = HULL; what = B; tough = found; t.struck = B.ship; }
    }
    if (kind !== HULL && kind !== SHIELD) t.struck = null; t.reach = reach; t.hit = kind; t.to.copy(from).addScaledVector(dir, reach); return what;
  },

  lanceBurn(t, dt) {
    const { world } = this, w = t.w, { from, dir, done } = t; let what = this.lanceRay(t); t.tell -= dt; const tell = t.tell <= 0; if (tell) t.tell += .1;
    // the lens is ground for distance: close up the beam is broad and bites less
    const sharp = w.near[2] + (1 - w.near[2]) * Math.max(0, Math.min(1, (t.reach - w.near[0]) / (w.near[1] - w.near[0]))); t.bite0 = (t.bite0 || 0) + sharp; const cuts = t.bite0 >= 1; if (cuts) t.bite0 -= 1;
    if (cuts) t.saw ^= 1; if (cuts) for (let i = 0; i < near.length && entry[i] < t.reach; i++) if (!near[i].dead) done.cells += sever(world, t, near[i], t.saw * -1.3);
    if (t.hit === SHIELD) { const S = t.struck.shield; done.shield += dt; done.ship = t.struck; t.soak = (t.soak || 0) + dt * sharp; if (tell || S.q[what.side] * S.cap < w.drain * t.soak) { S.absorb(what, 'beam', t.soak); t.soak = 0; } }
    else if (t.hit === ROCK) { if (tell) world.hurtRock(what, 20, t.to, dir); }
    else if (t.hit === HULL) {
      if (!done.ship && t.struck) done.ship = t.struck; if (this.player && !done.hull && t.struck) this.stats.hits++; done.hull += dt; t.bite += w.power * dt * sharp; let cells = 0; hitAt.copy(t.to);
      for (let n = 0; n < 4; n++) {
        const B = what, h = tough * B.hull.armor, cost = 40 + h; if (t.bite < cost) break; t.bite -= cost; f.copy(t.to).addScaledVector(dir, w.r * .35);
        // drawn half way to the middle of the structural cell, or a clean cut along a seam would leave both neighbours standing
        B.toLocal(f, lo); const O = B.hull.cls.org; lo.x += .5 * (O[0] + (Math.floor((lo.x - O[0]) / 4) + .5) * 4 - lo.x); lo.y += .5 * (O[1] + (Math.floor((lo.y - O[1]) / 3.2) + .5) * 3.2 - lo.y); lo.z += .5 * (O[2] + (Math.floor((lo.z - O[2]) / 4) + .5) * 4 - lo.z); B.toWorld(lo, f); cells += world.wound(B, f, w.r, (h + 8) * 3, 2.6, 45);
        const s = B.ship; if (s && !s.gone) { const c = B.hull.cls.cellAt([lo.x, lo.y, lo.z]), id = c >= 0 ? B.hull.cls.room[c] : -1; if (id >= 0) { const r = s.comp.rooms[id]; r.shock = Math.min(1, r.shock + .015); if (r.p > 40 && s.rand() < .03) r.fire = Math.max(r.fire, .2); if (r.crew && s.rand() < .04) { r.crew--; s.casualties(1, 'blast'); } } }
        if (t.bite < 50) break; what = this.lanceRay(t); if (t.hit !== HULL) break;
      }
      done.cells += cells; t.to.copy(hitAt); t.hit = HULL;
      if (t.struck && (t.shout = (t.shout || 0) - dt) <= 0) { t.shout = .3; world.emit('hit', { ship: t.struck, pos: t.to.clone(), power: 110, r: 2.5, cells, inside: false }); }
    }
    // everything small in the line burns
    const len = t.reach, close = (p, r) => { a.copy(p).sub(from); const k = a.dot(dir); return k > 0 && k < len && a.lengthSq() - k * k < r * r; };
    for (const m of world.missiles) if (m.side !== this.side && !m.gone && close(m.pos, 4)) { m.hp -= 12; if (m.hp <= 0) { m.gone = m.shot = true; world.fx.explosion(m.pos, m.vel, m.kind === 'torpedo' ? 6 : 3.2, 'missile'); world.emit('intercept', { m, by: this }); } }
    if (world.gadgets) for (const m of world.gadgets.mines) if (m.side !== this.side && !m.gone && close(m.pos, 4)) { m.hp -= 12; if (m.hp <= 0) world.gadgets.kill(m, this); }
    for (const x of world.craft) if (x.side !== this.side && !x.gone && close(x.pos, x.radius + 1)) { x.lastHit = this; x.hit(14); }
    if (tell) world.emit('beam', { owner: this, t, from, to: t.to, ship: t.struck });
  },
};
