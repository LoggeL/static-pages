import * as THREE from 'three';
import { clamp } from '../math.js';
import { WORTH } from '../missions/forces.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), d = V(), e = V(), g = V(), h = V(), k0 = V(), m = V(), want = V(), UP = new THREE.Vector3(0, 1, 0);

/** Turn the bow towards a world direction and keep the ship level, or its deck square to `up`. */
export function steer(ship, dir, gain = 1, up = UP) {
  const B = ship.body, i = ship.input, turn = ship.turn || 1; B.dirLocal(dir, a);
  const w = B.dirLocal(B.omega, b), yaw = Math.atan2(a.x, -a.z), pitch = Math.atan2(a.y, Math.hypot(a.x, a.z));
  i.yaw = clamp(yaw * 1.6 * gain + w.y / turn * .55, -1, 1); i.pitch = clamp(pitch * 1.6 * gain - w.x / turn * .55, -1, 1);
  B.dirLocal(c.copy(up), c); i.roll = clamp(Math.atan2(c.x, Math.max(.05, c.y)) * .8 + w.z / turn * .3, -.6, .6);
}

/** What a captain can be told. `target` is a ship or station, `pos` a point in space. */
export const ORDERS = ['free', 'attack', 'guard', 'move', 'hold', 'retreat', 'dock', 'board'];
const FREE = 'free', FAR = 7500, EDGE = 13000;
/** Small ships stay with the big ones, carriers keep out, everybody else forms the line. */
export const roleOf = (s) => (s.noncombat ? 'cargo' : (s.cls.spec.fighters || 0) >= 12 ? 'carrier' : s.cls.length < 125 ? 'escort' : 'line');
/** ship.wantNose: the target a spinal weapon needs the bow on, null when it does not care (src/sim/beam.js). A lance ship lives from its bow and keeps it there until the enemy is close. */
const bowOn = (s, dist = 1e9) => !!s.wantNose || (s.groups[0] === 'beam' && dist > 900);

/** 0 for a cruiser and everything bigger, about 1 for a corvette. */
const small = (s) => (s.fixed ? 0 : clamp((s.cls.spec.priority || 0) / 900));

const value = (s) => WORTH[s.classId] ?? 2;

/** What the captains of one side know together. Refreshed once a second by whoever thinks first. */
class Fleet {
  constructor(side) {
    this.side = side; this.t = -9; this.axis = V(); this.across = V(); this.mid = V(); this.foe = V(); this.line = []; this.escorts = []; this.big = [];
    this.focus = null; this.cry = null; this.lead = null; this.cruise = 100; this.fit = 0; this.away = 0; this.volleyT = -99; this.volleyOn = null; this.press = 0; this.calmT = this.freshT = 0; this.foes = 0; this.sum = -1;
  }

  update(w) {
    if (w.time - this.t < 1) return; this.t = w.time;
    const { side, line, escorts, big, mid, foe, axis, across } = this; line.length = escorts.length = big.length = 0; this.fit = this.away = 0; this.cry = this.lead = null; let foes = 0;
    foe.set(0, 0, 0); mid.set(0, 0, 0);
    for (const s of w.ships) {
      if (s.dead) continue; if (s.side !== side) { if (!s.noncombat) { foe.add(s.pos); foes++; } continue; }
      if (s.alarm?.level > 1 && w.time - s.alarm.at < 20 && s.alarm.foe && !s.alarm.foe.dead) this.cry = s.alarm.foe;   // a station calls for help
      if (s.player) this.lead = s; if (s.fixed || s.noncombat) continue;
      const k = s.captain, role = roleOf(s); if (role !== 'escort') big.push(s); if (k?.recover && !s.player) { this.away++; continue; } this.fit++;
      if (s.player || !k?.order || k.order.type !== FREE) continue; k.charge = null; (role === 'escort' ? escorts : line).push(k);
    }
    if (foes) foe.multiplyScalar(1 / foes);
    // nobody lost for a good minute: everybody goes closer, down to where even the point defence bites, so that no battle ends in a stand-off. The same some minutes after the last enemy arrived
    const sum = foes * 100 + this.fit + this.away; if (sum !== this.sum) { this.sum = sum; this.calmT = w.time; } if (foes > this.foes) this.freshT = w.time; this.foes = foes;
    this.press = Math.max(clamp((w.time - this.calmT - 75) / 75), clamp((w.time - this.freshT - 200) / 100));
    // one escort each for the two most valuable ships, the others hunt with the line
    big.sort((x, y) => (roleOf(y) === 'carrier') - (roleOf(x) === 'carrier') || y.cls.length - x.cls.length || x.id - y.id);
    for (let i = 0; i < escorts.length; i++) if (i < 2 && big[i]) escorts[i].charge = big[i]; else line.push(escorts[i]);
    this.cruise = 1e9; for (const k of line) { mid.add(k.ship.pos); if (roleOf(k.ship) !== 'carrier') this.cruise = Math.min(this.cruise, k.ship.vmax); } if (this.cruise > 1e8) this.cruise = 90;
    if (line.length) mid.multiplyScalar(1 / line.length);
    if (foes) { a.copy(foe).sub(mid).normalize(); if (axis.lengthSq() < .5) axis.copy(a); else axis.lerp(a, .25).normalize(); }
    across.set(-axis.z, 0, axis.x); if (across.lengthSq() < .01) across.set(1, 0, 0); across.normalize();
    // the line abreast keeps the order the ships already have, so nobody has to cross
    for (const k of line) k.lane = b.copy(k.ship.pos).sub(mid).dot(across);
    line.sort((x, y) => x.lane - y.lane); let wide = 0; for (let i = 0; i < line.length; i++) { const r = line[i].ship.radius; wide += i ? r + line[i - 1].ship.radius + 230 : 0; line[i].slotX = wide; }
    for (let i = 0; i < line.length; i++) { const k = line[i], role = roleOf(k.ship); k.slotX -= wide / 2; k.slotY = (i % 3 - 1) * 110; k.slotZ = role === 'carrier' ? -900 : role === 'escort' ? 240 : k.ship.groups[0] === 'beam' ? -220 : 0; }
    // common target: near for everybody, already hurt, shield open. The player is not singled out at once, less so by good captains. A small ship is worth the fire of all
    // only when nothing better is near, otherwise every battle starts with the death of the escort
    let best = null, bs = 1e9, skill = 0; for (const k of line) skill += k.ship.skill / line.length;
    for (const x of w.ships) {
      if (x.side === side || x.dead || x.noncombat) continue; let D = 0; for (const k of line) D += k.ship.pos.distanceTo(x.pos); D = line.length ? D / line.length : 0;
      const S = x.shield, q = (S.q[0] + S.q[1] + S.q[2] + S.q[3]) / 4, u = (D / 1000 + x.health() * 1.6 + q * 1.1 + (x.fixed ? 1.5 : 0) + (x.player ? .25 + (1 - skill) : 0) + small(x) * 1.5) * (x === this.focus ? .8 : 1); if (u < bs) { bs = u; best = x; }
    }
    this.focus = best;
  }
}
export const fleetOf = (w, side) => (w.fleets ||= [new Fleet(0), new Fleet(1)])[side ? 1 : 0];

/**
 * Captain of a capital ship. Skill changes how fast he reacts and how well he keeps to the plan of the fleet, never what the ship can do.
 * `order` overrides his own judgement: { type, target, pos }, set it with give(), add more with queue() (`orders`). When an order is done or has become pointless the world
 * emits 'orderDone' { ship, order, why: 'arrived' | 'target' | 'lost' }; a ship that falls back on its own emits 'pullBack' { ship }.
 */
export class Captain {
  constructor(ship) {
    this.ship = ship; ship.captain = this; this.t = ship.rand(); this.sideSign = ship.rand() < .5 ? -1 : 1; this.dir = V().set(0, 0, -1).applyQuaternion(ship.body.quat); this.up = V().copy(UP); this.throttle = .7; this.boost = false;
    this.mt = 6 + ship.rand() * 10; this.tt = 12 + ship.rand() * 12; this.wt = 3 + ship.rand() * 5; this.order = { type: FREE, target: null, pos: null }; this.orders = []; this.arrived = false; this.still = false; this.dockAt = null; this.haven = null; this.flank = 0; this.side = ship.side;
    this.recover = 0; this.restT = 0; this.run = 0; this.runT = 12 + ship.rand() * 14; this.charge = null; this.slotX = this.slotY = this.slotZ = this.lane = 0; this.foe = null; this.foeD = 1e9; this.slipT = 0; this.beat = .55 + (1 - ship.skill) * .5; this.heave = ship.rand() * 6.28;
  }

  give(type, target = null, pos = null) { this.orders.length = 0; return this.begin(type, target, pos); }
  /** Do this after what is already ordered, up to five deep. Orders without an end (free hunting, guard, hold, retreat) give way at once. */
  queue(type, target = null, pos = null) {
    const O = this.order, busy = O.type === 'attack' || O.type === 'board' || O.type === 'dock' || (O.type === 'move' && !this.arrived); if (!busy) { this.begin(type, target, pos); return true; }
    if (this.orders.length >= 5) return false; this.orders.push({ type, target, pos: pos ? pos.clone() : null }); return true;
  }
  next() { const n = this.orders.shift(); if (!n) return false; this.begin(n.type, n.target, n.pos); return true; }
  begin(type, target = null, pos = null) {
    const { ship } = this; this.order = { type, target, pos: pos ? pos.clone() : type === 'hold' ? ship.pos.clone() : null }; this.arrived = false; this.recover = 0; this.run = 0; this.charge = null; this.t = 0; fleetOf(ship.world, ship.side).t = -9; return this.order;
  }
  /** A docked ship stays until it is served, see dock(). */
  done(why) { const { order, ship } = this; ship.world.emit('orderDone', { ship, order, why, more: this.orders.length }); if (order.type === 'dock' && why === 'arrived') return; if (!this.next() && why !== 'arrived') this.begin(FREE); }

  step(dt) {
    const s = this.ship; if (s.dead) return;
    if ((this.t -= dt) <= 0) { this.t = this.beat * (.85 + s.rand() * .3); fleetOf(s.world, s.side).update(s.world); this.think(); }
    this.helm(dt); this.fight(dt);
  }

  helm(dt) {
    const s = this.ship; steer(s, this.dir, 1, this.up); s.input.throttle = this.throttle; s.input.boost = this.boost;
    // light ships live by not being where the shell was aimed
    const light = s.cls.spec.dodge || 0; if (!light) return; if (this.still || this.dockAt || !this.foe) { s.input.strafe = 0; return; }
    this.jink = (this.jink ?? s.rand() * 9) + dt; s.input.strafe = Math.sin(this.jink * 1.15) + Math.sin(this.jink * .47 + 2) > 0 ? light : -light; if (!s.wantNose) s.input.pitch = clamp(s.input.pitch + Math.sin(this.jink * .8) * .25 * light, -1, 1);
  }

  /** Missiles break a side, torpedoes go through the open one, and both arrive together. */
  fight(dt) {
    const s = this.ship, w = s.world, t = s.target; this.mt -= dt; this.tt -= dt;
    if (s.wing && (this.wt -= dt) <= 0) {
      this.wt = 16; const all = roleOf(s) === 'carrier'; let out = 0; for (const x of w.craft) if (x.home === s && !x.gone) out++; if (t && out < (all ? 18 : 6)) s.launchWing(all ? 8 : 3);
      if (s.skill > .4) s.wing.order = this.foeD < 1600 ? 'defend' : 'attack';
    }
    if (!t || t.gone || (s.holdFire && this.order.type === 'board')) return; const F = fleetOf(w, s.side), plan = s.skill > .4;
    if (plan && this.mt > 0 && this.mt < 9 * s.skill && F.volleyOn === t && w.time - F.volleyT < 1.2) this.mt = 0;   // join the volley of the others
    if (this.mt > 0 && this.tt > 0 && !this.run) return;
    const dist = t.pos.distanceTo(s.pos), wall = t.shield, i = wall ? wall.facing(s.pos) : 0, bare = wall ? !wall.up(i) || wall.q[i] < .25 : true, aim = s.forward(d).dot(c.copy(t.pos).sub(s.pos).multiplyScalar(1 / (dist || 1)));
    const tube = s.torpT <= 0 && s.ammo.torpedo > 0 && dist < 2600 && aim > .6;
    if (this.mt <= 0 || (this.run && tube && bare)) {
      this.mt = 13 + s.rand() * 14 - s.skill * 5; if (dist < 6000 && s.salvo(t, s.cls.spec.salvoAI ?? s.cls.spec.salvo ?? 2) && w.time - F.volleyT > 5) { F.volleyT = w.time; F.volleyOn = t; }
      if (bare && plan && tube) { s.torpedo(t); this.tt = 9 + s.rand() * 10; this.run = 0; }
    }
    if (this.tt <= 0) { this.tt = 9 + s.rand() * 10; if (!bare && plan && s.rand() < .8) this.tt = 1.5; else if (dist < 2600 && aim > .75) s.torpedo(t); }
  }

  /** Divide the energy between shields, engines and guns and shift the shield towards the enemy. */
  energy(foe) {
    const s = this.ship, S = s.shield; if (!foe) { S.even(); S.focus = -1; return; }
    const dist = foe.pos.distanceTo(s.pos), side = S.facing(foe.pos), left = S.down[side] > 0 ? 0 : S.q[side], pref = s.cls.spec.range; if (fleetOf(s.world, s.side).press > .5 && dist < 4500) { S.set(0, 2, 4); S.focus = -1; return; } if (s.skill < .4) { S.focus = -1; return; }
    if (this.recover || this.order.type === 'retreat') { if (dist < 5000) S.set(3, 3, 0); else S.set(4, 1, 1); S.focus = left < .8 && dist < pref * 2 ? side : -1; return; }
    if (dist > pref * 2) S.set(2, 3, 1); else if (left < .35) S.set(3, 1, 2); else if (left < .7) S.set(2, 1, 3); else S.set(1, 1, 4);
    S.focus = left < .8 && dist < pref * 2 ? side : -1;
    const wind = s.world.hazards?.side?.(s) ?? -1; if (wind >= 0 && !(dist < pref && left < .5)) S.focus = wind;   // dust, hail or a flare comes from there
  }

  // --- decisions -----------------------------------------------------------------------------------
  think() {
    const s = this.ship, w = s.world, F = fleetOf(w, s.side); this.near(); if (this.side !== s.side) { this.side = s.side; this.give(FREE); }   // captured: nobody follows the old orders
    this.check(); const best = this.pick(F, this.order); if (best !== s.target) { s.target = best; s.aimCell = -1; this.run = 0; } if (s.rand() < .26 - .28 * s.skill) s.aimCell = -1;   // good gunners stay on one spot
    this.wounded(F, this.order); this.energy(best); this.lineOfFire(best); this.navigate(F, best);
  }

  /** An order whose target is gone or has changed sides is over. */
  check() { const O = this.order, T = O.target, foe = O.type === 'attack' || O.type === 'board'; if (T && (T.dead || T.left || foe === (T.side === this.ship.side))) this.done(foe ? 'target' : 'lost'); }

  /** Autopilot of the player's ship: course and thrust only, guns, energy and target stay with the player. */
  pilot(dt) {
    const s = this.ship, w = s.world; if (s.dead) return;
    if ((this.t -= dt) <= 0) { this.t = .4; const F = fleetOf(w, s.side); F.update(w); this.near(); this.check(); this.recover = this.run = 0; this.runT = w.time + 9; this.navigate(F, this.order.type === 'attack' || this.order.type === 'board' ? this.order.target : s.target || this.foe); }
    this.helm(dt);
  }

  /** Nearest fighting enemy, however little he may interest the guns. */
  near() { const s = this.ship; this.foe = null; this.foeD = 1e9; for (const x of s.world.ships) if (x.side !== s.side && !x.dead && !x.noncombat) { const D = x.pos.distanceTo(s.pos); if (D < this.foeD) { this.foeD = D; this.foe = x; } } }

  /** Whom the guns shoot at. Disciplined captains join the fire of the others when the common target is not much farther away. */
  pick(F, O) {
    const s = this.ship; if (O.type === 'attack' || O.type === 'board') return O.target; if (!s.groups.length && !s.cls.missiles.length) return null;
    const heart = O.type === 'guard' ? O.target : this.charge, big = s.cls.length > 150, join = s.skill > .4 ? .38 + .3 * s.skill : 0, his = F.lead?.target; let best = null, bs = 1e9;
    for (const x of s.world.ships) {
      if (x.side === s.side || x.dead) continue;
      const D = x.pos.distanceTo(s.pos); let k = D * (x === s.target ? .75 : 1) * (.7 + .3 * x.health()) + (big ? x.cls.spec.priority || 0 : 0);
      if (x.noncombat) k = k * 1.4 + 1200; if (x.fixed) k += big ? 500 : 1800;
      // enough fire on this one already: a target is worth a little more than its own weight in attackers, then the others look for another
      let on = value(s); for (const y of s.world.ships) if (y !== s && y.side === s.side && !y.dead && y.target === x) on += value(y); on /= value(x) * (.6 + .7 * s.skill); const full = on > 1; if (full) k *= 1 + Math.min(3, on - 1) * 3;
      if (!full) { if (x === F.focus) k *= 1 - join * (1 - .6 * small(x)); else if (x === his) k *= .8; } if (x === F.cry) k *= .8;          // the fleet also helps the player with his target
      if (heart) k = k * .6 + x.pos.distanceTo(heart.pos) * .7;
      if (k < bs) { bs = k; best = x; }
    }
    return best;
  }

  /** Do at least n enemies shoot at this ship? */
  hunted(n) { const s = this.ship; for (const x of s.world.ships) if (x.side !== s.side && !x.dead && x.target === s && --n <= 0) return true; return false; }

  /** Pull back behind the others when the hull or two sides are gone, come back when the shields stand. */
  wounded(F, O) {
    const s = this.ship, w = s.world, S = s.shield; if (O.type !== FREE || s.skill < .4 || s.noncombat) { this.recover = 0; return; }
    const light = small(s) > .6; let down = 0, low = 1; for (let i = 0; i < 4; i++) { if (S.down[i] > 0) down++; low = Math.min(low, S.down[i] > 0 ? 0 : S.q[i]); }
    if (this.recover) {
      const long = w.time - this.recover, st = this.haven; if (st && (st.dead || st.works() < .08)) this.haven = null;
      if ((low > .7 && (!this.haven || s.health() > .7)) || long > (this.haven ? 75 : 32) || F.fit < 1 || this.foeD < 700) { this.recover = 0; this.haven = null; this.restT = w.time + 38; } return;
    }
    if (w.time < this.restT || F.fit < 2 || F.away >= Math.ceil((F.fit + F.away) / 3) || this.foeD > 4500) return;
    if (down >= 2 || (s.health() < .4 && low < .35) || (light && (down || low < .2) && this.hunted(2))) { this.recover = w.time; F.away++; F.fit--; this.haven = w.serviceFor(s, 7000); w.emit('pullBack', { ship: s }); }
  }

  /** Own ships in front of the guns: hold fire and slide out from behind them. A ship to be boarded is not shot to pieces. */
  lineOfFire(t) {
    const s = this.ship; s.holdFire = s.release > s.world.time || (this.order.type === 'board' && !!t && (!!s.world.boarding?.on(t) || t.health() < .35)); if (!t || s.holdFire) return; c.copy(t.pos).sub(s.pos); const D = c.length(); c.multiplyScalar(1 / (D || 1));
    for (const x of s.world.ships) {
      if (x === s || x.side !== s.side || x.dead) continue; d.copy(x.pos).sub(s.pos); const k = d.dot(c); if (k < 0 || k > D) continue; d.addScaledVector(c, -k); if (d.length() > x.radius * .5 + 14) continue;
      s.holdFire = true; if (s.world.time > this.slipT) { this.slipT = s.world.time + 9; const z = d.x * c.z - d.z * c.x; if (Math.abs(z) > 1) this.sideSign = z > 0 ? -1 : 1; } return;
    }
  }

  // --- movement --------------------------------------------------------------------------------------
  /** Choose course and thrust for the current order. The autopilot of the player's ship calls this too. */
  navigate(F = fleetOf(this.ship.world, this.ship.side), t = this.ship.target) {
    const s = this.ship, O = this.order, w = s.world; if (t?.gone) t = null; this.still = this.show = false; this.dockAt = null; this.boost = false; this.up.copy(UP); if (this.run && w.time > this.run) this.run = 0;
    if (O.type === 'move') { if (this.course(O.pos, null, 70) < 140 && !this.arrived) { this.arrived = true; this.done('arrived'); } }
    else if (O.type === 'hold') { if (O.pos.distanceTo(s.pos) > 350) this.course(O.pos, null, 70); else this.rest(t); }
    else if (O.type === 'guard') this.cover(O.target, F, O.target.radius + s.radius + (O.target.fixed ? 320 : 190));
    else if (O.type === 'dock') this.dock(O.target);
    else if (O.type === 'retreat') this.flee(F);
    else if (this.recover) this.fallBack(F);
    else if (O.type === 'board' && t) { this.engage(t, F, true); this.board(t); }
    else if (O.type === 'attack' && t) this.engage(t, F, true);
    else if (s.noncombat) { if (this.foeD < 3500) this.flee(F); else this.rest(null); }
    else if (this.charge && !this.charge.dead && !(t && this.charge.pos.distanceTo(t.pos) < 1100)) this.cover(this.charge, F, this.charge.radius + s.radius + 190);
    else if (t) this.engage(t, F, s.player);
    else { s.forward(this.dir); this.throttle = .15; }
    this.avoid(w);
  }

  /** Speed the ship reaches at full thrust in its present state. */
  top() { const s = this.ship, eng = s.engineLeft * (.15 + .85 * s.fn.engine) * (.2 + .8 * s.power); return Math.max(8, s.vmax * s.shield.gain('engine') * clamp(eng * 1.4, 0, 1)); }

  /** Fly to a point and arrive there with the given velocity. Returns the distance left. */
  course(p, vel = null, near = 60) {
    const s = this.ship, top = this.top(); e.copy(p).sub(s.pos); const l = e.length(), v = l < near ? 0 : Math.min(top * 1.6, Math.sqrt(Math.max(0, l - near * .5) * (s.accel || 1) * .34)); e.multiplyScalar(v / (l || 1)); if (vel) e.add(vel); const sp = e.length();
    if (sp < 9) { this.rest(s.target); return l; }
    this.dir.copy(e).multiplyScalar(1 / sp); this.boost = sp > top * 1.1 && l > (vel ? 160 : 900); const ahead = s.forward(g).dot(this.dir); this.throttle = clamp(sp / (this.boost ? top * 1.6 : top), 0, 1) * clamp(ahead * 1.4 - .1, l > 600 ? .15 : 0, 1); return l;
  }

  /** Lie still and show the enemy the side with the most guns. */
  rest(t) {
    const s = this.ship; this.still = true; this.throttle = 0; s.forward(g); if (!t || t.gone) { this.dir.set(g.x, g.y * .5, g.z).normalize(); return; }
    c.copy(t.pos).sub(s.pos).normalize(); if (bowOn(s)) { this.dir.copy(c); return; } d.set(c.z, 0, -c.x); if (d.dot(g) < 0) d.negate(); this.dir.copy(d).addScaledVector(c, .15).normalize();
  }

  engage(t, F, alone) {
    const s = this.ship, spec = s.cls.spec, w = s.world; c.copy(t.pos).sub(s.pos); const dist = c.length(); c.multiplyScalar(1 / (dist || 1));
    const pref = THREE.MathUtils.lerp((this.order.type === 'board' ? Math.min(spec.range, 1000) : spec.range) * (s.health() < .4 ? 1.4 : 1), 650 + s.radius, F.press) + (t.fixed ? t.radius * .8 : 0), S = t.shield, bare = !S.up(S.facing(s.pos));
    if (!alone && s.skill > .4 && F.press < .2 && dist > pref * 1.1 && this.wait(F, c)) return;
    if (!alone && F.line.length > 1 && s.skill > .4 && dist > pref * 1.6 && this.foeD > pref * 1.4) { this.form(F, dist, pref); return; }
    // bow on for a torpedo as long as the near side of the target is open
    if (!this.run && bare && s.skill > .4 && s.torpT <= 0 && s.ammo.torpedo > 0 && s.cls.tubes.length && spec.turn >= .24 && dist < Math.min(2500, pref * 1.7) && s.health() > .45 && this.left(0) > .35 && w.time > this.runT) { this.run = w.time + 7; this.runT = w.time + 34 - 14 * s.skill + s.rand() * 14; }
    if (s.wantNose || this.run || (bowOn(s, dist) && s.shield.q[0] > .3 && !s.shield.down[0])) { if (s.wantNose?.pos) c.copy(s.wantNose.pos).sub(s.pos).normalize(); this.dir.copy(c); this.throttle = dist > pref * 1.15 ? .85 : dist < pref * .65 ? -.4 : this.run ? .5 : .12; this.boost = dist > pref * 2.6; this.level(c, dist); return; }
    // show the enemy a side that still stands: the other flank when this one is gone, and a flank instead of an open bow already on the way in
    if (s.skill > .4 && dist < 5500) { const now = this.left(this.sideSign > 0 ? 3 : 2), other = this.left(this.sideSign > 0 ? 2 : 3); if (now < .35 && other > now + .3 && (now <= 0 || this.left(0) > .3) && w.time > (this.swapT || 0)) { this.swapT = w.time + 3.2 / (s.turn || 1); this.sideSign *= -1; } }
    d.set(c.z, 0, -c.x).normalize().multiplyScalar(this.sideSign); let near = clamp((pref * 1.35 - dist) / (pref * .7), 0, 1.3); if (s.skill > .4 && dist < 5500 && near < .75 && this.left(0) < .6 && this.left(this.sideSign > 0 ? 3 : 2) > this.left(0) + .1) near = .75; this.show = near >= .75;
    this.dir.copy(c).multiplyScalar(1 - Math.min(1, near)).addScaledVector(d, near).addScaledVector(UP, Math.sin(this.heave + w.time * .05) * .22);
    if (near > 1) this.dir.addScaledVector(c, -(near - 1) * 1.2);
    this.throttle = dist > pref * 1.6 ? 1 : s.holdFire ? .8 : .55; this.boost = dist > pref * 2.6; if (dist < pref * 2) this.level(c, dist);
  }

  /** Charge of a shield side, 0 while it is broken. */
  left(i) { const S = this.ship.shield; return S.down[i] > 0 ? 0 : S.q[i]; }

  /** Heel over until the enemy lies just above the plane of the deck, and steer within that plane: turrets above and below both reach him there, while a ship high above him could only show its keel. */
  level(way, dist) {
    const { up } = this, l = Math.hypot(way.x, way.z); if (dist < 200 || l < .2) return;
    up.set(way.x, 0, way.z).multiplyScalar(-clamp(way.y / l - .04, -.55, .55) / l).add(UP).normalize(); this.dir.addScaledVector(up, -this.dir.dot(up));
  }

  /** Nobody storms ahead of the player: whoever is in front of the flagship on the way to the enemy lets it catch up. */
  wait(F, way) {
    const s = this.ship, L = F.lead; if (!L || L === s || L.dead || L.fixed) return false; const ahead = d.copy(s.pos).sub(L.pos).dot(F.axis); if (ahead < 120 || ahead > 4000) return false;
    this.dir.copy(way); this.boost = false; this.throttle = clamp(Math.max(0, L.vel.dot(F.axis)) / this.top() - (ahead - 220) / 500, -.2, .8); return true;
  }

  /** Send the marines over as soon as the way is open. Without marines the order is over. */
  board(t) { const s = this.ship, B = s.world.boarding, no = B ? B.check(s, t) : { code: 'none' }; if (!no) B.launch(s, t); else if (no.code === 'none' || (no.code === 'empty' && !B.on(t) && s.world.time - (s.boardT ?? -99) > 45)) this.done('empty'); }

  /** Close in as a line abreast at the pace of the slowest. */
  form(F, dist, pref) {
    const s = this.ship, top = this.top(); e.copy(F.mid).addScaledVector(F.axis, F.cruise * (s.world.time - F.t) + this.slotZ).addScaledVector(F.across, this.slotX).addScaledVector(UP, this.slotY).sub(s.pos);
    const along = e.dot(F.axis); e.addScaledVector(F.axis, -along).multiplyScalar(1 / 300); if (e.lengthSq() > 1) e.normalize();
    this.dir.copy(F.axis).add(e).normalize(); this.throttle = clamp(F.cruise * s.shield.gain('engine') / top + along / 500, .2, 1); this.boost = along > 450 || (dist > pref * 2.6 && along > -120 && s.vmax < F.cruise * 1.15);
  }

  /** Stay close to a ship, off its line of fire, and move between it and whatever flies at it. */
  cover(x, F, gap) {
    const s = this.ship, w = s.world; let best = null, bd = 3600, i = 0, first = null;
    for (const y of w.ships) { const k = y.captain; if (y.side === s.side && !y.dead && !y.player && y.id < s.id && k?.order && (k.charge === x || (k.order.type === 'guard' && k.order.target === x))) { i++; first ||= k; } }
    if (s.skill > .4) for (const y of w.missiles) if (y.side !== s.side && !y.gone && (y.target === x || y.target === s)) { const D = y.pos.distanceTo(x.pos); if (D < bd) { bd = D; best = y; } }
    const P = best || this.foe || F.focus; if (P) c.copy(P.pos).sub(x.pos).normalize(); else x.forward(c);
    // two escorts take one flank each, further ones the sector above and below
    const lat = (s.pos.x - x.pos.x) * c.z - (s.pos.z - x.pos.z) * c.x; if (!first && (Math.abs(lat) > 90 || !this.flank)) this.flank = lat < 0 ? -1 : 1; else if (first) this.flank = (first.flank || 1) * (i % 2 ? -1 : 1);
    const turn = (best ? .4 : P && P.pos.distanceTo(x.pos) > s.cls.spec.range * 1.15 ? 2.1 : 1.25) * this.flank, cs = Math.cos(turn), sn = Math.sin(turn), y = c.y * .5 + (i > 1 ? (i % 4 < 2 ? .7 : -.7) : .18);
    m.set(c.x * cs + c.z * sn, y, -c.x * sn + c.z * cs).normalize();
    // around the ship, never through it: one step along the sphere at a time
    d.copy(s.pos).sub(x.pos).normalize(); const cos = d.dot(m); if (cos < .6) { m.addScaledVector(d, -cos); if (m.lengthSq() < .01) m.set(0, 1, 0).addScaledVector(d, -d.y); m.normalize().multiplyScalar(.8).addScaledVector(d, .6); }
    m.multiplyScalar(gap + (best ? 120 : 0) + Math.floor(i / 4) * 160).add(x.pos); this.course(m, x.vel, 70);
  }

  /** Get away from the enemy and stay away. */
  flee(F) {
    const s = this.ship; if (this.foeD > FAR || !this.foe) { this.rest(null); return; }
    c.copy(s.pos).sub(F.foe).normalize(); d.copy(s.pos).sub(this.foe.pos).normalize(); this.dir.copy(c).add(d).setY((c.y + d.y) * .4); if (this.dir.lengthSq() < .05) this.dir.copy(d); this.dir.normalize();
    const out = s.pos.length(); if (out > EDGE) { c.copy(s.pos).multiplyScalar(-1 / out); this.dir.addScaledVector(c, 1.6 * Math.min(1, (out - EDGE) / 2000) + .4).normalize(); }
    this.throttle = 1; this.boost = this.foeD < 6000;
  }

  /** Behind the own line, or to a station that repairs. */
  fallBack(F) {
    if (this.haven) { this.dock(this.haven); return; }
    const s = this.ship; m.copy(F.fit && F.line.length ? F.mid : s.pos).addScaledVector(F.axis, -1700 - s.radius).addScaledVector(F.across, clamp(b.copy(s.pos).sub(F.mid).dot(F.across), -700, 700)); if (this.course(m, null, 160) < 200) return;
    this.boost = this.foeD < s.cls.spec.range * 1.5;
  }

  /** Lie still within reach of a station, at a free berth or on the side the ship comes from. */
  dock(x) {
    const s = this.ship, r = x.reach?.() ?? x.radius + 400, room = x.radius + s.radius * .8 + 50; this.dockAt = x; m.copy(s.pos).sub(x.pos); if (m.lengthSq() < 1) m.set(1, 0, 0); m.setLength(Math.min(room, r * .9)).add(x.pos);
    let bd = 1e9; for (const q of x.cls.docks || []) {
      const o = s.radius + 25; x.body.toWorld(k0.set(q.pos[0] + q.dir[0] * o, q.pos[1] + q.dir[1] * o, q.pos[2] + q.dir[2] * o), h); if (h.distanceTo(x.pos) > r * .95) continue;
      let free = true; for (const y of s.world.ships) if (y !== s && y !== x && !y.dead && y.pos.distanceTo(h) < y.radius + s.radius) { free = false; break; } const D = h.distanceTo(s.pos); if (free && D < bd) { bd = D; m.copy(h); }
    }
    const l = this.course(m, null, 40); if ((l < 110 || s.served === x) && s.vel.distanceToSquared(x.vel) < 400) { this.rest(null); if (this.order.type === 'dock') { if (!this.arrived) { this.arrived = true; this.done('arrived'); } else if (this.orders.length && s.care && !s.care.mending && !(s.care.ammo < .99)) this.next(); } }
  }

  /** Keep clear of hulls, stations and rocks: look along the coming course and push it away from the closest pass. */
  avoid(w) {
    const s = this.ship, f = s.forward(g), T = clamp(1.7 / (s.turn || 1), 6, 13), v = Math.max(30, s.vel.length()); k0.copy(f).add(this.dir).normalize().multiplyScalar(v);
    w.hazards?.guide?.(this);   // forces of nature: out of the zone or into shelter, before the way around hulls and rocks is chosen
    want.copy(this.dir).normalize(); this.tight = false;
    for (const x of w.bodies) if (x !== s.body && x.cells.length > 60) { const y = x.ship, own = !!y && y === this.dockAt; const r = y?.fixed ? (own ? x.radius * .55 : x.radius) : x.radius * .75, pal = y && !y.dead && y.side === s.side; this.dodge(x.pos, x.vel, k0, r, pal ? 80 : 40, T, v, own); if (pal) this.dodge(x.pos, x.vel, s.vel, r, 60, T, v, own); }
    for (const x of w.asteroids) if (x.alive) { this.dodge(x.pos, x.vel, k0, x.r, 45, T, v, false); if (this.dodge(x.pos, x.vel, s.vel, x.r, 45, T, v, false)) { this.tight = true; if (e.dot(s.vel) > 0 && e.length() < (x.r + s.radius) * 2.4) this.throttle = e.dot(f) > 0 ? Math.min(this.throttle, -.6) : Math.max(this.throttle, .7); } }   // drifting towards a rock: that comes first, engines astern until the bow is past it, then ahead
    this.dir.normalize();
    // broadside to the enemy with somebody in the way: the shield side matters more than the course, so the ship turns on the spot instead of keeping its open bow on the enemy
    if (this.show && !this.tight && this.dir.dot(want) < .92) { this.dir.copy(want); this.throttle = Math.min(this.throttle, s.vel.dot(f) > 12 ? -.2 : 0); this.boost = false; }
  }

  dodge(p, vel, way, r, gap, T, v, soft) {
    const s = this.ship, l = e.copy(p).sub(s.pos).length(), need = r + s.radius * .85 + (soft ? 10 : gap); if (l > need + (v + vel.length()) * T) return; if (l < need * .85) this.tight = true;
    h.copy(way).sub(vel); const u2 = h.lengthSq(), t = u2 > 1 ? clamp(e.dot(h) / u2, 0, T) : 0; d.copy(h).multiplyScalar(t).sub(e); const pass = d.length(); if (pass >= need) return;
    if (pass < 1) d.set(0, 1, 0); else d.multiplyScalar(1 / pass);
    this.dir.addScaledVector(d, ((1 - pass / need) * 2.6 + .35) * (1.25 - .75 * t / T));
    if (l < need * 1.1) this.dir.addScaledVector(e, -1.2 / (l || 1)); if (t > 0 && l < need * 1.5 && e.dot(g) > 0) { this.throttle = Math.min(this.throttle, .3); this.boost = false; } return true;
  }
}
