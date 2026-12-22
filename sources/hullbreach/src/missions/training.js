import * as THREE from 'three';
import { clamp } from '../math.js';
import { buildClass } from '../ship/generate.js';
import { steer } from '../sim/ai.js';
import { BOARD, layout } from '../sim/boarding.js';
import { Craft, CRAFT } from '../sim/craft.js';
import { MINE } from '../sim/gadgets.js';
import { Hazards } from '../sim/hazards.js';
import { GAIN, SIDES } from '../sim/shield.js';
import { WEAPONS } from '../sim/weapons.js';
import { setCaptain } from './captains.js';
import { Mission, ring } from './engine.js';
import { SKILL, nameOf } from './forces.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const a = V(), b = V(), c = V();
const COACH = 'Ausbilder', GUESTS = 6, BACK = 3, FRESH = 12;      // enemies at once, seconds until a lost ship stands at the start again and until destroyed targets are replaced

/** Places in the frame of the start: x to the right, z backwards. */
const PLACES = { bare: V(-300, 0, -1250), shield: V(420, -20, -1700), circle: V(-60, 260, -2150), drones: V(-900, 180, -2000) };
const TARGETS = {
  bare: { classId: 'destroyer', name: 'Anton', mods: { shield: 0 } },
  shield: { classId: 'cruiser', name: 'Berta' },
  circle: { classId: 'corvette', name: 'Cäsar', mods: { shield: 0 } },
};
const LAP = { r: 500, v: 30 }, DRONES = 5;
export const OPTIONS = [['ammo', 'Munition unbegrenzt'], ['safe', 'Unverwundbar'], ['fire', 'Ziele schießen zurück'], ['nature', 'Umgebung wirkt']];

/** Start pose with the fewest rocks and wrecks between the ship and its targets. */
function field(env) {
  const S = env.spawn.friend, yaw = Math.atan2(-S.dir.x, -S.dir.z), solid = [...(env.asteroids || []).map((x) => [x.pos, x.r]), ...(env.wrecks || []).map((x) => [x.pos, 160])]; let best = null;
  for (const turn of [0, .35, -.35, .7, -.7, 1.05, -1.05, 1.5, -1.5, 2.1, -2.1, 3.1]) for (const up of [0, 260, -260]) {
    const quat = new THREE.Quaternion().setFromAxisAngle(UP, yaw + turn), pos = V().copy(S.pos).addScaledVector(UP, up); let bad = Math.abs(turn) * .2 + Math.abs(up) * .001;
    for (const k in PLACES) { const T = V().copy(PLACES[k]).applyQuaternion(quat), l = T.length(), room = k === 'circle' ? LAP.r + 120 : k === 'drones' ? 520 : 260; T.normalize(); for (const [p, r] of solid) { a.copy(p).sub(pos); const t = clamp(a.dot(T), 0, l), d = a.addScaledVector(T, -t).length(); if (d < r + (t >= l ? room : t < 1 ? 300 : 50)) bad++; } }
    if (!best || bad < best.bad) best = { bad, pos, quat }; if (bad < .1) return best;
  }
  return best;
}

/** The training ground: battle.js calls this for o.mode === 'training'. It has no end; leaving is up to the player. */
export function planTraining(o, env, r) {
  const place = field(env), at = (k) => V().copy(PLACES[k]).applyQuaternion(place.quat).add(place.pos), side = new THREE.Quaternion().setFromAxisAngle(UP, Math.PI / 2).premultiply(place.quat);
  const posts = {}; for (const k in PLACES) posts[k] = { ...TARGETS[k], tag: k, skill: .35, pos: at(k), quat: side, vel: V() }; posts.circle.pos.addScaledVector(V(1, 0, 0).applyQuaternion(place.quat), -LAP.r); posts.circle.quat = place.quat; const centre = at('circle');
  const mission = new Mission({ title: 'Übung', voice: COACH, seed: r.int(1, 1e6), skill: SKILL[o.difficulty] ?? .58, objectives: [], start: (m) => m.ground.start(), tick: (m, dt) => m.ground.tick(dt) }); mission.ground = new Ground(mission, o, { ...place, posts, centre });
  return { friends: [{ classId: o.ship, name: nameOf(0, 0), skill: .6, pos: place.pos, quat: place.quat, vel: V() }], foes: ['bare', 'shield', 'circle'].map((k) => ({ ...posts[k] })), stations: [], reserve: [], rules: { check: () => null }, mission };
}

/** Holds a target in its place or on its lap. It shoots only when the ground says so. */
class Dummy {
  constructor(ship, ground, tag) { this.ship = ship; this.ground = ground; this.tag = tag; this.t = 0; this.mt = 6; this.hot = null; this.dir = ship.forward(V()).clone(); this.throttle = 0; ship.captain = null; if (tag === 'bare' || tag === 'shield') { ship.fixed = true; ship.moor(); } }
  step(dt) {
    const s = this.ship; if (s.dead) return; if ((this.t -= dt) <= 0) { this.t = .4; this.think(); }
    if (!s.fixed) { steer(s, this.dir); s.input.throttle = this.throttle; } if (this.hot && s.target && (this.mt -= dt) <= 0) { this.mt = 18 + s.rand() * 8; if (!this.ground.lesson) s.salvo(s.target, 2); }
  }
  think() {
    const s = this.ship, G = this.ground, P = G.game.player, hot = s.side === 1 && G.hot(this.tag); if (hot !== this.hot) { this.hot = hot; for (const k in s.ammoMax) s.ammo[k] = hot ? s.ammoMax[k] : 0; }
    s.target = hot && !P.dead ? P : null; if (!hot) s.ammo.decoy = s.ammo.mine = 0; if (this.tag === 'circle') this.lap(); else if (this.tag === 'hunter') this.hunt();
  }
  lap() { const s = this.ship, C = this.ground.place.centre; a.copy(s.pos).sub(C); const up = a.y; a.y = 0; const l = a.length() || 1; a.multiplyScalar(1 / l); this.dir.set(a.z, 0, -a.x).addScaledVector(a, clamp((LAP.r - l) / LAP.r * 2, -.8, .8)); this.dir.y -= clamp(up / 260, -.4, .4); this.dir.normalize(); this.throttle = LAP.v / s.vmax; }
  /** Follows the wake and with it the mines that lie in it. */
  hunt() { const s = this.ship, G = this.ground, P = G.game.player; let at = P.pos, best = 1e9; for (const m of G.world.gadgets?.mines || []) { const d = m.pos.distanceTo(s.pos); if (!m.side && d < best) { best = d; at = m.pos; } } this.dir.copy(at).sub(s.pos).normalize(); this.throttle = at === P.pos && s.pos.distanceTo(P.pos) < 700 ? .3 : .8; }
}

const TAME = { ...CRAFT.interceptor, top: 130, hp: 40, missiles: 0 };
/** Fighter without a crew: buzzes around its post, and attacks when the targets may shoot. */
class Drone extends Craft {
  constructor(ground, post, i) { const u = i / DRONES * Math.PI * 2; super(ground.world, post, 'interceptor', a.set(Math.sin(u) * 380, i * 22, Math.cos(u) * 380).add(post.pos), b.set(Math.cos(u), 0, -Math.sin(u)), c.set(Math.cos(u), 0, -Math.sin(u)).multiplyScalar(90)); this.ground = ground; this.s = TAME; this.name = 'Drohne'; this.hp = TAME.hp; this.missiles = 0; this.mode = 'free'; }
  decide() { if (this.ground.hot('drones')) super.decide(); else this.target = null; }
}

/** Targets, switches, called enemies and the running lesson. Needs of the game only spawnShip, removeShip, take and player; everything else is optional. */
export class Ground {
  constructor(m, o, place) { this.m = m; this.o = o; this.place = place; this.opts = { ammo: false, safe: false, fire: false, nature: false }; this.level = o.difficulty || 'normal'; this.lesson = null; this.todo = []; this.drones = []; this.lost = 0; this.bareT = 0; this.version = 0; this.guard = null; this.done = new Set(); this.seed = 1; }
  get game() { return this.m.game; }
  get world() { return this.m.world; }
  tell(text, level = 'info') { this.game.ui?.message(text, level); }
  tally(side, n) { const S = this.game.score; if (S) S[side ? 'foesMax' : 'friendsMax'] += n; }

  start() {
    const W = this.world, tear = W.tear; W.tear = (body, ...x) => { if (body.hull !== this.guard) tear.call(W, body, ...x); };     // collisions and blasts tear cells without asking for the armour
    for (const k in TARGETS) for (const s of this.m.all(k)) setCaptain(W, s, new Dummy(s, this, k)); this.swarm(); this.nature(false); const P = this.game.player; P.target = null; P.input.throttle = 0;
  }

  // --- targets -------------------------------------------------------------------------------------------------
  hot(tag) { return tag !== 'hunter' && (this.lesson ? this.lesson.step?.hot === tag : this.opts.fire); }
  target(tag) { return this.m.alive(tag).find((s) => s.side === 1) || null; }
  swarm(at = this.place.posts.drones.pos) { for (const x of this.drones) x.gone = true; const post = { id: -1, side: 1, name: 'Übungsleitung', dead: false, gone: false, pos: V().copy(at), vel: V(), target: null, wing: null, body: null }; this.drones = Array.from({ length: DRONES }, (_, i) => new Drone(this, post, i)); this.world.craft.push(...this.drones); }
  place1(tag) {
    if (tag === 'drones') { this.swarm(); return; } const x = this.place.posts[tag], s = this.game.spawnShip({ ...x, side: 1, seed: 40 + this.seed++, pos: this.m.clear(V().copy(x.pos), 90) }); this.m.tags.set(tag, [s]); setCaptain(this.world, s, new Dummy(s, this, tag));
  }
  /** Charges still ticking in the old hull would go off inside its successor. */
  remove(s) { const W = this.world, side = s.captured ? s.captured.from : s.side; W.blasts = W.blasts.filter((k) => k.body?.hull !== s.hull); this.game.removeShip(s); if (!s.noncombat) this.tally(side, -1); }
  /** Everything back to where it stood. The new hulls come one by one, so no frame has to pay for all of them. */
  /** Takes what still flies out of the air, so that no old torpedo hits a new target. */
  sweep(all = false) { const W = this.world; for (const m of W.missiles) if (all || !m.side) m.gone = true; for (const x of W.shots) if (all || !x.side) x.age = x.life + 1; }
  tidy(tag) { for (const s of [...this.m.all(tag)]) if (s === this.game.player) this.renew({ home: true }); else if (!s.left) this.remove(s); this.m.tags.delete(tag); }
  resetTargets() { this.sweep(); for (const k in TARGETS) this.tidy(k); for (const x of this.drones) x.gone = true; const P = this.game.player; if (P.target?.gone) P.target = null; this.todo = ['bare', 'shield', 'circle', 'drones']; }

  // --- own ship --------------------------------------------------------------------------------------------------
  /** A fresh ship takes over from the present one: repaired, or of another class. home: at the start instead of where the old one is; pose: at a given place. */
  renew({ classId = this.game.player.classId, home = false, pose = null } = {}) {
    const G = this.game, W = this.world, old = G.player, at = pose || (home || old.dead || old.side ? this.place : null), stay = !at; let free = true; if (at) this.remove(old);
    if (stay && classId !== old.classId) { const R = buildClass(classId).length * .6 + 40; for (const B of W.bodies) if (B !== old.body && !B.dead && B.pos.distanceTo(old.pos) < B.radius + R) free = false; for (const x of W.asteroids) if (x.alive && x.pos.distanceTo(old.pos) < x.r + R) free = false; }
    const keep = stay && free, from = keep ? old.body : null, s = G.spawnShip({ classId, side: 0, name: old.name, skill: .6, seed: 7 + this.seed++, pos: from ? from.pos : this.m.clear(V().copy((at || this.place).pos), 60), quat: from ? V4.copy(from.quat) : (at || this.place).quat, vel: from ? old.vel : V() });
    if (from) { s.body.pos.copy(s.body.com).applyQuaternion(s.body.quat).add(from.origin); s.body.sync(); s.vel.copy(old.vel); s.body.omega.copy(from.omega); }
    const { throttle } = old.input, { target, assist } = old, near = keep || classId === old.classId;
    G.take(s); s.input.throttle = keep ? throttle : 0; s.assist = keep ? assist : true; s.target = near && target && !target.gone && target !== old && !home && !pose ? target : null;
    for (const x of W.craft) if (x.home === old && !x.gone && !x.pod) { if (s.wing && keep && s.wing.stock[x.type] > 0) { s.wing.stock[x.type]--; x.home = s; } else if (x !== G.craft || !keep) x.gone = true; else x.home = s; }
    if (G.craft?.gone) G.craft = null; G.walk = null; G.mode = G.craft ? 'fighter' : 'ship'; if (!old.left) this.remove(old); this.lost = 0; this.shield();
    if (!keep && G.camera) { a.set(0, 0, -1).applyQuaternion(s.body.quat); G.yaw = Math.atan2(-a.x, -a.z); G.pitch = -.08; } this.version++; return s;
  }
  /** Shots do nothing to the own hull as long as somebody asks for it; shields work as ever. */
  shield() { const P = this.game.player, on = this.opts.safe || !!this.lesson; this.guard = on ? P.hull : null; P.hull.armor = on ? 1e7 : P.mods.armor; }

  set(key, on) { this.opts[key] = on; if (key === 'nature') this.nature(on); if (key === 'safe') this.shield(); this.version++; }
  /** Forces of the map: taken out of the world while they are switched off. */
  nature(on) {
    const W = this.world, l = W.systems; this.forces = W.hazards || this.forces; if (this.forces) { const i = l.indexOf(this.forces); if (i >= 0) l.splice(i, 1); W.hazards = null; }
    if (!on) return; if (this.forces) { W.hazards = this.forces; l.push(this.forces); } else this.forces = new Hazards(W, this.game.env?.hazards || [], { strength: this.level === 'easy' ? 2 / 3 : 1 });
  }

  // --- real enemies -----------------------------------------------------------------------------------------------
  guests() { return this.m.alive('guest').filter((s) => s.side === 1).length + this.m.queue.filter((x) => x.tag === 'guest').length; }
  call(classId, n = 1, level = this.level) {
    const k = Math.min(n, GUESTS - this.guests()); if (k < 1) { this.tell(`Mehr als ${GUESTS} Gegner auf einmal gibt es hier nicht`, 'warn'); return 0; } buildClass(classId); const P = this.game.player, f = P.forward(V()).setY(0);
    this.m.arrive({ ids: Array(k).fill(classId), side: 1, at: ring(P.pos, f.add(P.pos), (this.m.r() - .5) * 90, 3300, 80), toward: P.pos, tag: 'guest', eta: 6, who: 'OPZ', skill: SKILL[level], spread: 380 }); return k;
  }
  dismiss() {
    const M = this.m; let k = 0; M.queue = M.queue.filter((x) => x.tag !== 'guest' || x.stage); M.alerts = M.alerts.filter((x) => !x.side);
    for (const s of [...M.all('guest')]) { if (s.left) continue; for (const x of this.world.craft) if (x.home === s) x.gone = true; if (s.dead || s.side !== 1) this.remove(s); else M.depart(s, .3 + k++ * .5); } return k;
  }

  // --- lessons -----------------------------------------------------------------------------------------------------
  list() { const P = this.game.player; return LESSONS.filter((l) => !l.when || l.when(P)); }
  begin(id) {
    const def = LESSONS.find((l) => l.id === id); if (!def) return; if (this.lesson) this.leave(true); this.dismiss(); this.sweep(true); this.resetTargets(); const F = a.set(0, 0, -1).applyQuaternion(this.place.quat), T = def.at && this.place.posts[def.at[0]].pos;
    this.lesson = new Lesson(this, def); this.renew({ pose: T ? { pos: V().copy(T).addScaledVector(F, -def.at[1]), quat: this.place.quat } : this.place }); this.m.radio.length = 0; this.tell('Dein Rumpf ist geschützt');
  }
  leave(quiet = false) {
    const L = this.lesson, P = this.game.player; if (!L) return; this.lesson = null; L.def.clear?.(L); P.release = 0; P.holdFire = false; this.shield(); this.tidy('hunter'); this.m.marks.length = 0; this.m.title = 'Übung'; this.m.objectives = []; this.version++;
    if (!quiet && !L.over) { this.m.radio.length = 0; this.tell(`Lektion ${L.def.name} abgebrochen`); }
  }
  finish(id) { this.done.add(id); this.onDone?.(id); this.leave(true); }

  // --- running -------------------------------------------------------------------------------------------------------
  event(n, x) {
    const L = this.lesson; if (n === 'jumpOut' && x.ship.side === 1) this.tally(1, -1);
    if (n === 'death' && !L && x.ship.side === 1 && this.m.all('bare').concat(this.m.all('shield'), this.m.all('circle')).includes(x.ship)) this.tell('U: Ziele zurücksetzen'); if (L && L.i >= 0 && !L.wait) L.step.on?.[n]?.(L, x);
  }

  tick(dt) {
    const G = this.game, P = G.player, W = this.world, O = this.opts;
    if (P.dead || P.side) { if ((this.lost += dt) >= BACK) { const n = P.name; this.renew({ home: true }); this.tell(`${n} steht wieder am Start`); } return; }
    if (this.todo.length) { this.place1(this.todo.shift()); if (!this.todo.length) this.version++; }
    else if (!this.lesson && !this.drones.some((x) => !x.gone) && !['bare', 'shield', 'circle'].some((k) => this.target(k))) { if ((this.bareT += dt) > FRESH) this.resetTargets(); } else this.bareT = 0;
    if (O.ammo || this.lesson) {
      for (const k in P.ammoMax) P.ammo[k] = P.ammoMax[k]; const w = P.wing; if (w) { let n = w.stock.interceptor + w.stock.bomber; for (const x of W.craft) if (x.home === P && !x.gone && !x.pod) n++; if (n < w.max) w.stock[w.stock.bomber * 2 < w.stock.interceptor ? 'bomber' : 'interceptor']++; }
      if (W.boarding && !W.boarding.on(P)) P.marines = W.boarding.most(P);
    }
    if (O.safe && !this.lesson) for (const r of P.comp.rooms) if (r.fire) r.fire = 0;
    this.lesson?.tick(dt);
  }
}
const V4 = new THREE.Quaternion();

/** One running lesson: shows a step, waits until it has really happened, says why it worked, goes on. */
class Lesson {
  constructor(ground, def) { this.ground = ground; this.def = def; this.m = ground.m; this.i = -1; this.wait = .1; this.t = 0; this.s = {}; this.over = false; this.noT = -99; this.steps = null; }
  get G() { return this.ground.game; }
  get W() { return this.ground.world; }
  get P() { return this.ground.game.player; }
  get step() { return this.steps?.[this.i] || null; }
  T(tag) { return this.ground.target(tag); }
  say(text) { this.m.radio.length = 0; this.m.say(COACH, text); }
  /** Why it did not work. Not every second, and the same words only after a while. */
  no(text) { const t = this.m.time - this.noT; if (t < 6 || (t < 16 && text === this.noText)) return; this.noT = this.m.time; this.noText = text; this.say(text); }
  count(n) { const o = this.m.objectives[0]; if (o) o.value = Math.min(o.max, Math.max(0, Math.round(n))); this.s.n = n; }

  tick(dt) {
    if (this.ground.todo.length) return; this.steps ||= this.def.steps.filter((x) => !x.when || x.when(this.P)); this.hush();
    if (this.wait > 0) { if ((this.wait -= dt) <= 0) { this.wait = 0; this.next(); } return; }
    const S = this.step; this.t += dt; if (!this.s.gone) for (const k in TARGETS) if (!this.T(k) && !S.done(this)) { this.s.gone = true; this.ground.tidy(k); this.ground.todo.push(k); this.no('Das Ziel ist zerstört, hier kommt ein neues.'); return; }
    this.s.gone = false; S.tick?.(this, dt);
    if (S.done(this)) this.pass(); else if (S.hint && this.t > (S.after || 25) && !this.s.hint) { this.s.hint = true; this.say(text(S.hint, this)); }
  }
  /** Everything but the chosen guns keeps silent; written again each time, others let go of it after a while. */
  hush() { const P = this.P, on = !!this.step?.quiet; if (on || this.muted) { P.release = on ? this.W.time + .5 : 0; P.holdFire = on; } this.muted = on; }
  next() {
    this.i++; this.s = {}; this.t = 0; this.hush(); if (this.i >= this.steps.length) { this.over = true; this.ground.finish(this.def.id); return; }
    const S = this.step; S.enter?.(this); this.m.title = `${this.def.name}, ${this.i + 1} von ${this.steps.length}`; this.m.objectives = [{ id: 'step', text: text(S.text, this), state: 'new', value: S.max ? 0 : null, max: S.max ? text(S.max, this) : null, manual: true }]; this.ground.version++;
  }
  pass() {
    const S = this.step, last = this.i === this.steps.length - 1; if (S.max) this.count(this.m.objectives[0].max); this.m.set('step', 'done'); S.leave?.(this); this.say(text(S.why, this) + (last ? ' Lektion geschafft.' : '')); this.wait = last ? 4 : 2.6; this.ground.version++;
  }
}
const text = (x, L) => (typeof x === 'function' ? x(L) : x);
const pc = (v) => `${Math.round(v * 100)}\u00a0%`, m1 = (v) => (v < 1000 ? `${Math.round(v / 10) * 10}\u00a0m` : `${(v / 1000).toFixed(1).replace('.', ',')}\u00a0km`), sec = (v) => (v < .95 ? 'weniger als eine Sekunde' : v < 9.5 ? `${v.toFixed(1).replace('.', ',')}\u00a0s` : `${Math.round(v)}\u00a0s`);
const angle = (P, to) => P.forward(a).angleTo(b.copy(to).sub(P.pos)), dist = (L, tag) => { const t = L.T(tag); return t ? t.pos.distanceTo(L.P.pos) : 1e9; };
/** The first touch of a shell or a beam; the blast that follows reports itself as well. */
const contact = (x) => x.r === 2 || x.r === 2.5;
const aimAt = (L, tag, name, what) => { const t = L.P.target; if (t && t !== L.T(tag)) L.no(`Das ist ${t.name}. ${name} ist ${what}. Halte ihn genau in die Bildmitte und drück T.`); return !!t && t === L.T(tag); };
const own = (L, x) => x.m.owner === L.P;
const tubes = (P) => P.cls.tubes.length > 0;
const again = { shieldUp: (L, x) => { if (x.ship === L.T('shield') && !L.s.hitT) L.no('Die Seite steht wieder. Brich sie mit G noch einmal, dann sofort hinterher.'); } };

/** Seals a hole would open: a room at the hull and the way from it to the outside. */
function leak(P, not) {
  const { hull, comp, cls } = P, ok = ['corridor', 'crew', 'mess', 'cargo', 'medbay', 'life', 'workshop'], l = layout(cls).entries.filter((e) => e.room !== not && !comp.rooms[e.room].lost && comp.rooms[e.room].p > 60), e = l.filter((x) => ok.includes(comp.rooms[x.room].type)).sort((x, y) => x.len - y.len || x.room - y.room)[0] || l[0]; if (!e) return null;
  for (let s = 1.2; s < e.len + .6; s += .7) for (const k of hull.carve(e.from[0] + e.n[0] * s, e.from[1] + e.n[1] * s, e.from[2] + e.n[2] * s, 1.5, 1800, .8, P.body.slot)) comp.touchCell(k); for (const k of e.through) comp.touchCell(k); comp.touch(e.room); return comp.rooms[e.room];
}
const burning = (P) => { const l = P.comp.rooms.filter((r) => !r.lost && r.p > 60 && ['crew', 'mess', 'cargo', 'medbay', 'workshop', 'corridor', 'life'].includes(r.type)); return l.filter((r) => r.air > 60 && r.air < 400).sort((x, y) => x.crew - y.crew || x.id - y.id)[0] || l.sort((x, y) => x.air - y.air)[0]; };

/**
 * { id, name, when?(ship), at?: [target, metres] to stand in front of (above 1050 the point defence leaves a ship alone), clear?(L), steps: [{ text, why, hint?, after?, max?, when?(ship), quiet?: only the chosen guns fire, hot?: tag that shoots back,
 *   enter?(L), tick?(L, dt), on?: { event: (L, data) }, done(L), leave?(L) }] }. L.s is empty at the start of every step, L.t its time.
 */
export const LESSONS = [
  { id: 'fly', name: 'Steuern', steps: [
    { id: 'thrust', max: ({ P }) => Math.round(Math.min(45, P.vmax * .55)), text: (L) => `Halte W gedrückt, bis das Schiff ${Math.round(Math.min(45, L.P.vmax * .55))} m/s macht.`, tick: (L) => L.count(L.P.vel.length()), done: (L) => L.s.n >= L.m.objectives[0].max,
      why: ({ P }) => `${P.name} wiegt ${Math.round(P.cls.totalMass / 1000).toLocaleString('de-DE')} Tonnen, Schub wirkt deshalb langsam. Der Regler bleibt stehen, auch wenn du W loslässt.` },
    { id: 'turn', text: 'Dreh den Bug mit A und D auf die Boje.', enter: (L) => { L.s.at = L.P.forward(V()).setY(0).normalize().applyAxisAngle(UP, -1.4).multiplyScalar(2600).add(L.P.pos); L.m.mark({ id: 'buoy', label: 'Boje', pos: L.s.at }); }, done: (L) => angle(L.P, L.s.at) < .14, leave: (L) => L.m.unmark('buoy'), hint: 'Die Boje liegt rechts von dir. Halte D gedrückt.',
      why: 'Die Maus schwenkt nur deinen Blick. Das Schiff drehen A und D, R und F heben und senken den Bug, Q und E rollen.' },
    { id: 'drift', text: 'Schalte mit X die Flughilfe aus und dreh den Bug weg.', tick: (L) => { if (!L.P.assist && L.P.vel.length() < 12) L.no('Du bist fast zum Stehen gekommen. Nimm erst Fahrt auf, dann drück X.'); }, done: ({ P }) => !P.assist && P.vel.length() > 12 && P.forward(a).angleTo(P.vel) > .6,
      why: 'Ohne Flughilfe treibt das Schiff in die alte Richtung weiter. So zeigst du im Vorbeiflug jede Breitseite, die du willst.' },
    { id: 'stop', text: 'Schalte die Flughilfe mit X wieder ein und lass das Schiff ausbremsen.', done: ({ P }) => P.assist && P.vel.length() < 6, hint: 'Der Schubregler muss auf null stehen. S nimmt Schub weg.',
      why: 'Die Flughilfe bremst rückwärts nur mit halber Kraft und quer noch schwächer. Am schnellsten stehst du, wenn der Bug gegen die Fahrt zeigt.' },
    { id: 'camera', max: 3, text: 'Schalte mit C durch alle drei Kameras.', enter: (L) => { L.s.seen = new Set(); L.s.last = L.G.camMode; }, tick: (L) => { const k = L.G.camMode; if (k !== L.s.last) { L.s.last = k; L.s.seen.add(k); } L.count(L.s.seen.size); }, done: (L) => L.s.seen.size >= 3,
      why: 'Die eine sitzt vorn auf dem Rumpf, die andere hält Schiff und Ziel zugleich im Bild. Das Mausrad ändert den Abstand.' },
  ] },

  { id: 'aim', name: 'Zielen', steps: [
    { id: 'pick', text: 'Nimm Anton ins Fadenkreuz und drück T.', quiet: true, enter: (L) => { L.P.target = null; }, done: (L) => aimAt(L, 'bare', 'Anton', 'der Zerstörer links davon'), hint: 'Anton ist der Zerstörer links vor dir. Halte ihn genau in die Bildmitte und drück T.',
      why: 'Erst mit einem Ziel kennen die Türme Entfernung und Vorhalt. Raketen und Torpedos brauchen es auch.' },
    { id: 'group', quiet: true, when: (P) => P.groups.filter((g) => g !== 'pdc').length > 1, text: ({ P }) => `Wähl mit ${P.groups.filter((g) => g !== 'pdc').map((_, i) => i + 1).join(', ').replace(/, (\d)$/, ' oder $1')} eine andere Waffengruppe.`, enter: (L) => { L.s.was = L.P.manual; }, tick: (L) => { if (L.P.manual === 'pdc') L.no('Der Nahbereich schießt immer von selbst. Nimm eine andere Gruppe.'); }, done: (L) => L.P.manual !== L.s.was && L.P.manual !== 'pdc',
      why: 'Die orange Gruppe hört auf deine Maustaste. Die anderen schießen sonst von allein auf dein Ziel, hier schweigen sie.' },
    { id: 'hit', max: 5, quiet: true, text: 'Halte das Fadenkreuz auf Anton und feuere mit der linken Maustaste. 5 Treffer.', enter: (L) => { L.count(0); }, on: { hit: (L, x) => { if (x.ship === L.T('bare') && contact(x)) L.count(L.s.n + 1); } }, tick: (L) => miss(L, 'bare'), done: (L) => L.s.n >= 5, hint: 'Warte, bis das Fadenkreuz geschlossen ist: Dann zeigen die Türme auf denselben Punkt wie du.',
      why: (L) => `Anton steht still und ist ${m1(dist(L, 'bare'))} weit weg. ${L.P.manual === 'beam' ? 'Die Lanze trifft sofort.' : `Ein Geschoss braucht dorthin ${sec(dist(L, 'bare') / WEAPONS[L.P.manual].speed)}.`}` },
    { id: 'lead', max: 3, quiet: true, text: 'Nimm Cäsar als Ziel (T) und triff ihn 3-mal. Halte auf den orangen Kreis vor ihm.', enter: (L) => { L.count(0); }, on: { hit: (L, x) => { if (x.ship === L.T('circle') && contact(x)) L.count(L.s.n + 1); } }, tick: (L) => { if (L.P.target !== L.T('circle')) { if (L.t > 14) L.no('Cäsar ist die kleine Korvette weiter oben. Fadenkreuz darauf und T drücken.'); } else miss(L, 'circle'); }, done: (L) => L.s.n >= 3,
      why: (L) => { const D = dist(L, 'circle'), w = WEAPONS[L.P.manual], t = L.T('circle'); if (!t) return 'Cäsar ist hin. Der Kreis zeigt immer dahin, wo das Ziel sein wird, wenn das Geschoss ankommt.'; return L.P.manual === 'beam' ? 'Die Lanze trifft sofort und braucht keinen Vorhalt. Für alle anderen Waffen gilt der Kreis.' : `Das Geschoss fliegt ${sec(D / w.speed)}, in der Zeit rückt Cäsar ${m1(Math.max(10, t.vel.length() * D / w.speed))} weiter. Genau da stand der Kreis.`; } },
  ] },

  { id: 'shield', name: 'Schilde', steps: [
    { id: 'break', text: 'Nimm Berta als Ziel (T) und beschieß sie, bis eine Schildseite bricht. G schickt Raketen dazu.', enter: (L) => { L.P.target = null; }, on: { shieldDown: (L, x) => { if (x.ship === L.T('shield')) L.s.side = x.side; } }, tick: (L) => { if (L.t > 14 && L.P.target !== L.T('shield')) L.no('Berta ist der Kreuzer rechts vor dir. Fadenkreuz darauf und T drücken.'); else far(L, 'shield'); }, done: (L) => L.s.side !== undefined, hint: 'Bleib an einer Seite. Wer um das Ziel kreist, trifft vier halbvolle Schilde statt eines leeren.', after: 32,
      why: (L) => { const S = L.T('shield')?.shield; return `${SIDES[L.s.side]} ist offen, etwa 9 Sekunden lang. ${S ? `Die drei anderen Seiten stehen noch bei ${pc(Math.min(...S.q.filter((_, i) => i !== L.s.side)))}.` : ''} Also bleib an dieser Seite.`; } },
    { id: 'open', max: 4, text: 'Schieß weiter auf dieselbe Seite: 4 Treffer in den Rumpf, solange sie offen ist.', enter: (L) => { L.count(0); }, on: { hit: (L, x) => { if (x.ship === L.T('shield') && contact(x)) L.count(L.s.n + 1); }, shieldUp: (L, x) => { if (x.ship === L.T('shield')) L.no('Die Seite steht wieder, aber nur mit einem Achtel der Ladung. Noch einmal, jetzt bricht sie schneller.'); } }, done: (L) => L.s.n >= 4 || !L.T('shield'),
      why: 'Nur durch eine offene Seite kommt Schaden in den Rumpf. Steht sie wieder, fängt die Arbeit von vorn an.' },
    { id: 'pips', quiet: true, text: 'Jetzt dein eigener Schild: Leg mit der Pfeiltaste links mehr Energie darauf.', enter: (L) => { L.P.target = null; L.s.p = L.P.shield.pips.shield; if (L.s.p > 2) { L.P.shield.even(); L.s.p = 2; } }, done: (L) => L.P.shield.pips.shield > L.s.p, hint: 'Die drei Balken unter dem Schild zeigen die Verteilung. Pfeil links Schilde, hoch Antrieb, rechts Waffen, runter alles gleich.',
      why: (L) => { const p = L.P.shield.pips; return `Deine Schilde laden jetzt ${String(GAIN.shield[p.shield]).replace('.', ',')}-mal so schnell. Bezahlt haben ${p.weapon < 2 && p.engine < 2 ? 'Waffen und Antrieb' : p.weapon < 2 ? 'die Waffen' : 'der Antrieb'}.`; } },
    { id: 'focus', quiet: true, max: 125, text: 'Verstärke mit 7 den Schild Backbord, bis er bei 125 % steht.', enter: (L) => { L.P.shield.focus = -1; }, tick: (L) => { const S = L.P.shield; L.count(S.focus === 2 ? S.q[2] * 100 : 0); if (S.focus >= 0 && S.focus !== 2) L.no(`Das ist ${SIDES[S.focus]}. Backbord ist die linke Seite, Taste 7.`); }, done: (L) => L.P.shield.focus === 2 && L.P.shield.q[2] >= 1.25,
      why: ({ P: { shield: { q: Q } } }) => `Backbord steht bei ${pc(Q[2])}. Die Ladung kommt von den anderen drei: Bug ${pc(Q[0])}, Heck ${pc(Q[1])}, Steuerbord ${pc(Q[3])}.` },
    { id: 'show', quiet: true, hot: 'shield', max: 4, text: 'Berta schießt jetzt. Zeig ihr Backbord: Dreh das Schiff mit D, bis sie links von dir liegt.', enter: (L) => { L.count(0); }, tick: (L) => { const t = L.T('shield'); if (t) for (const x of t.turrets) if (x.type !== 'cannon') x.cool = Math.max(x.cool, 1); else if (x.cool > .1) x.cool += .1; },
      on: { shield: (L, x) => { if (x.ship !== L.P || x.kind === 'pdc') return; if (x.side === 2) L.count(L.s.n + 1); else if (L.t > 9) L.no(`Das ging auf ${SIDES[x.side]}. Dreh weiter, bis Berta links von dir liegt.`); } }, done: (L) => L.s.n >= 4,
      why: 'So hältst du lange durch: die volle Seite zum Gegner, die leere weg von ihm. Dahinter lädt sie in Ruhe nach.' },
  ] },

  { id: 'torpedo', name: 'Raketen und Torpedos', at: ['shield', 1150], when: (P) => P.cls.missiles.length > 0, steps: [
    { id: 'waste', when: tubes, quiet: true, text: 'Nimm Berta als Ziel (T) und schick mit H einen Torpedo auf ihren stehenden Schild.', enter: (L) => { L.P.target = null; }, on: strikes('torpedo', (L, x) => { L.s.cost = 1; }), tick: (L) => { const S = L.T('shield')?.shield; if (S && !L.s.cost) L.s.q = S.q.slice(); }, done: (L) => !!L.s.cost,
      why: (L) => { const S = L.T('shield')?.shield, k = S && L.s.q ? Math.max(...S.q.map((v, i) => L.s.q[i] - v)) : .25; return `Verpufft. Der Schild hat ${pc(k)} verloren, am Rumpf ist kein Kratzer. Dafür ist ein Torpedo zu schade.`; } },
    { id: 'wasteM', when: (P) => !tubes(P), quiet: true, text: 'Nimm Berta als Ziel (T) und schick mit G eine Salve auf ihren stehenden Schild.', enter: (L) => { L.P.target = null; L.s.k = 0; }, on: strikes('missile', (L) => { L.s.k++; }), done: (L) => L.s.k >= 3, why: (L) => `Alles am Schild hängen geblieben, am Rumpf ist kein Kratzer. Aber die getroffene Seite steht nur noch bei ${pc(Math.min(1, ...(L.T('shield')?.shield.q || [])))}.` },
    { id: 'volley', text: 'Jetzt Raketen: Drück G, bis eine Schildseite bricht.', on: { shieldDown: (L, x) => { if (x.ship === L.T('shield')) L.s.side = x.side; } }, tick: (L) => { if (L.P.target !== L.T('shield') && L.t > 8) L.no('Berta ist nicht mehr dein Ziel. Fadenkreuz darauf und T drücken.'); }, done: (L) => L.s.side !== undefined, hint: 'Drück G gleich noch einmal, bevor der Schild nachlädt. Die Geschütze helfen mit.', after: 14,
      why: (L) => `Eine Salve kommt auf einen Schlag, da hält das Nachladen nicht mit. ${SIDES[L.s.side]} ist jetzt für etwa 9 Sekunden offen.` },
    { id: 'through', when: tubes, text: 'Sofort H: Der Torpedo muss durch die offene Seite.', enter: open, on: { ...strikes('torpedo', null, (L) => L.no('Zu spät, die Seite stand schon wieder. Brich sie mit G und schick den Torpedo gleich hinterher.')), ...again }, done: (L) => pierced(L, 'torpedo'), hint: 'Erst G, und sobald eine Seite offen ist, sofort H. Der Torpedo braucht von hier etwa fünf Sekunden.', after: 16,
      why: (L) => `Durch. ${L.s.lost > 1 ? `${L.s.lost} Bauteile sind weg. ` : ''}Erst die Salve, dann der Torpedo durch dieselbe Seite: So stirbt ein Schiff.` },
    { id: 'throughM', when: (P) => !tubes(P), text: 'Gleich noch einmal G: Diese Salve geht durch die offene Seite.', enter: open, on: { ...strikes('missile', null, (L) => L.no('Zu spät, die Seite stand schon wieder. Noch eine Salve, bis sie bricht, dann sofort die nächste.')), ...again }, done: (L) => pierced(L, 'missile'), hint: 'Erst G bis zum Bruch, dann sofort wieder G.', after: 16,
      why: 'Durch. Dieses Schiff hat keine Torpedorohre, aber seine Bomber tragen welche: Schick sie los, wenn eine Seite offen ist.' },
  ] },

  { id: 'defence', name: 'Abwehr', at: ['shield', 2700], steps: [
    { id: 'decoy', quiet: true, text: 'Berta schickt dir Raketen. Drück N, wenn sie noch 4 bis 2 Sekunden entfernt sind.', enter: (L) => { L.s.t = 3; L.s.hits = 0; },
      tick: (L, dt) => { const t = L.T('shield'), P = L.P; for (const x of P.turrets) if (x.type === 'pdc') x.cool = 1; if (t && (L.s.t -= dt) <= 0) { L.s.t = 14; L.s.thrown = false; P.decoyT = 0; t.ammo.missile = 4; t.salvo(P, 4); if (!L.s.told) { L.s.told = true; L.say('Vier Raketen im Anflug. Deine Nahbereichsgeschütze schweigen für diese Übung, es kommt auf dich an.'); } } },
      on: { decoy: (L, x) => { if (x.owner === L.P) L.s.thrown = true; }, decoyed: (L, x) => { if (x.ship === L.P) L.s.fooled = (L.s.fooled || 0) + 1; }, decoyEnd: (L, x) => { if (x.owner === L.P && !x.fooled) L.no(x.looks ? 'Knapp: Sie waren schon zu nah. Wirf beim nächsten Mal etwas früher.' : 'Zu früh. Täuschkörper brennen nur 3,6 Sekunden und waren verglüht, bevor eine Rakete nah genug war.'); }, strike: (L, x) => { if (x.ship === L.P && !L.s.thrown) L.no('Zu spät, sie sind schon da. Achte auf die Zahl am Raketenzeichen: Bei 4 Sekunden drückst du N.'); } },
      done: (L) => L.s.fooled > 0 && !L.W.gadgets.salvos.length, why: (L) => `${L.s.fooled === 1 ? 'Eine Rakete ist' : `${['', '', 'Zwei', 'Drei', 'Alle vier'][L.s.fooled] || L.s.fooled} Raketen sind`} den Leuchtkörpern nachgeflogen. Danach laden die Werfer 20 Sekunden nach, spar sie dir also für Torpedos und große Salven.` },
    { id: 'pdc', max: 2, text: 'Drohnen voraus. Flieg auf 1,2 km heran und lass den Nahbereich zwei davon abschießen.', enter: (L) => { L.count(0); L.ground.swarm(L.P.forward(V()).setY(0).normalize().multiplyScalar(2150).add(L.P.pos)); }, on: { craftLost: (L, x) => { if (x.craft.side) L.count(L.s.n + 1); } }, done: (L) => L.s.n >= 2, hint: 'Halte W gedrückt und den Bug auf die Drohnen. Umschalt gibt den Nachbrenner dazu.',
      why: 'Der Nahbereich schießt von selbst: auf Raketen und Torpedos ab 1,5 km, auf Jäger ab 1,25 km. Am meisten Rohre siehst du an den Breitseiten.' },
  ] },

  { id: 'damage', name: 'Schadensabwehr', steps: [
    { id: 'fire', text: (L) => `Tab öffnet die Schadensabwehr. Es brennt: ${L.s.r.name}. Lass dort die Luft ab, bis das Feuer aus ist.`, enter: (L) => { const r = L.s.r = burning(L.P); L.def.room = r.id; r.fire = .5; }, tick: (L) => { const r = L.P.comp.rooms[L.def.room]; if (r.vent) L.s.vent = true; else if (!L.s.vent || r.p > 40) r.fire = Math.max(r.fire, .4); }, done: (L) => { const r = L.P.comp.rooms[L.def.room]; return !!L.s.vent && r.fire === 0; }, hint: 'Rechts unter „Brände“ steht der Knopf „Luft ablassen“.',
      why: 'Ohne Luft kein Feuer. Die Leute im Raum halten nur wenige Sekunden durch, also nicht länger als nötig.' },
    { id: 'close', text: 'Schließ die Klappen wieder, damit Luft nachströmt.', done: (L) => !L.P.comp.rooms[L.def.room].vent, why: 'Die Lebenserhaltung füllt den Raum wieder auf. Vergiss das im Gefecht nicht, sonst erstickt deine Besatzung.' },
    { id: 'leak', text: (L) => `Ein Leck: ${L.s.r?.name || 'an der Außenhaut'}. Klick den Raum mit dem Kreuz im Plan an (Tab) und verriegle ihn.`, enter: (L) => { const r = L.s.r = leak(L.P, L.def.room); if (r) L.def.hole = r.id; }, tick: (L) => { const B = L.P.bolts; if (B?.size && !B.has(L.def.hole)) L.no(`Das war der falsche Raum. Das Leck ist hier: ${L.P.comp.rooms[L.def.hole].name}, im Plan mit einem Kreuz.`); }, done: (L) => !!L.P.bolts?.has(L.def.hole), hint: 'Der Raum mit dem Kreuz im Plan verliert Luft. Klick ihn an, dann rechts auf „Verriegeln“.',
      why: 'Jetzt bleiben die Schotten zu, und der Rest des Schiffs behält seine Luft. Das Loch selbst flickt nur eine Werft.' },
  ] },

  { id: 'wing', name: 'Staffel', when: (P) => !!P.wing, steps: [
    { id: 'launch', max: 3, text: 'Drück J: Eine Staffel startet.', tick: (L) => { let n = 0; for (const x of L.W.craft) if (x.home === L.P && !x.gone && !x.pod) n++; L.count(n); }, done: (L) => L.s.n >= 3, why: 'Abfangjäger jagen Jäger und Raketenträger, Bomber tragen zwei Torpedos. J schickt jedes Mal sechs Maschinen.' },
    { id: 'order', text: 'Drück K, bis die Staffel auf Geleit steht.', enter: (L) => { L.P.wing.order = 'attack'; }, done: ({ P }) => P.wing.order === 'defend', why: 'Im Geleit bleiben die Abfangjäger bei dir und stellen, was dir zu nahe kommt. Bei Angriff fliegen alle auf dein Ziel.' },
    { id: 'board', text: 'Drück V und übernimm selbst einen Jäger.', done: (L) => L.G.mode === 'fighter' && !!L.G.craft, hint: 'V sucht dir einen Jäger, der schon draußen ist. Ist keiner da, startet J neue.', why: 'Die Maus lenkt, W und S geben Schub, Umschalt den Nachbrenner. Dein Schiff fliegt der erste Offizier weiter.' },
    { id: 'hunt', text: 'Schieß eine Drohne ab. T wählt sie, die linke Maustaste feuert.', enter: (L) => { const x = L.G.craft; L.ground.swarm((x ? x.forward(V()).multiplyScalar(1500).add(x.pos) : L.P.forward(V()).multiplyScalar(1800).add(L.P.pos))); }, tick: (L) => { if (!L.ground.drones.some((x) => !x.gone)) L.ground.swarm(); if (L.G.mode !== 'fighter' && L.t > 3) L.no('Du sitzt nicht mehr im Jäger. V bringt dich in den nächsten.'); }, on: { craftLost: (L, x) => { const me = L.G.craft; if (x.craft.side && L.G.mode === 'fighter' && me && me.pos.distanceTo(x.craft.pos) < 1400) L.s.kill = true; } }, done: (L) => !!L.s.kill, hint: 'Fadenkreuz auf den orangen Kreis vor der Drohne, und erst unter einem Kilometer schießen.',
      why: 'Die Bordkanone reicht 1,2 km. Gegen Schiffe kratzt sie nur, da helfen G und bei Bombern H.' },
    { id: 'home', text: 'Drück V: zurück auf die Brücke.', done: (L) => L.G.mode === 'ship', why: 'Der Jäger fliegt mit der Staffel weiter. Mit K auf Rückkehr landen alle und tanken Raketen nach.' },
  ] },

  { id: 'board', name: 'Entern', at: ['bare', 2300], when: (P) => (P.cls.spec.marines ?? (P.cls.spec.crew || 0) / 12) >= BOARD.least, steps: [
    { id: 'near', quiet: true, text: 'Nimm Anton als Ziel (T) und geh auf 1,4 km heran. Er hat keinen Schild.', enter: (L) => { L.P.target = null; const t = L.T('bare'); if (t) { let n = 0; for (const r of t.comp.rooms) { r.crew = r.type === 'bridge' || r.type === 'cic' ? 2 : n < 8 && r.crew ? 1 : 0; n += r.crew; } t.crewMax = n; t.marines = 0; t.skill = .3; } }, done: (L) => aimAt(L, 'bare', 'Anton', 'der Zerstörer vor dir') && dist(L, 'bare') < 1400, hint: 'Halte W gedrückt. Die Entfernung steht oben links beim Ziel.', after: 40,
      why: 'Enterfähren fliegen höchstens 1,5 km und kommen nur an einer offenen Schildseite an den Rumpf.' },
    { id: 'send', quiet: true, text: 'Drück L: Die Marines setzen über.', on: { board: (L, x) => { if (x.from === L.P) L.s.out = true; } }, done: (L) => !!L.s.out, why: 'Deine Leute sind unterwegs. Solange sie drüben sind, schweigen deine Geschütze von selbst.' },
    { id: 'take', quiet: true, text: 'Bleib in der Nähe, bis die Marines Brücke und Gefechtszentrale haben.', on: { captured: (L, x) => { if (x.to === 0) L.s.got = true; }, boardBreach: (L) => { if (!L.s.in) { L.s.in = true; L.say('Sie sind drin. Links siehst du ihren Weg zur Brücke, mit B springst du zu ihnen an Bord.'); } } }, tick: (L) => { const t = L.T('bare'), B = L.W.boarding; if (!L.s.got && t && L.t > 12 && !B.on(t) && !B.queue.length && !L.W.craft.some((x) => x.pod && !x.side && x.state !== 'home')) { L.P.boardT = -99; L.no('Der Trupp ist aufgerieben. Schick mit L den nächsten.'); } }, done: (L) => !!L.s.got,
      why: 'Anton gehört dir. Im Gefecht lohnt sich das bei Schiffen, deren Besatzung schon Verluste hat.' },
  ] },

  { id: 'lance', name: 'Strahlenlanze', when: (P) => P.groups.includes('beam'), steps: [
    { id: 'nose', quiet: true, text: 'Nimm Anton als Ziel (T) und dreh den Bug auf ihn, bis der Ring orange wird.', enter: (L) => { L.P.target = null; L.P.manual = 'beam'; }, done: (L) => aimAt(L, 'bare', 'Anton', 'der Zerstörer links vor dir') && angle(L.P, L.T('bare').pos) < .16, hint: 'Die Lanze sitzt fest im Bug. A und D drehen das Schiff, nicht die Maus.',
      why: 'Die Lanze sitzt fest im Bug und schwenkt nur wenige Grad. Zuerst zielt also das Schiff, dann erst du.' },
    { id: 'burn', quiet: true, text: 'Halte die linke Maustaste, bis die Lanze brennt, und zieh den Strahl über Antons Rumpf.', tick: ready, on: { beamStart: (L, x) => { if (x.owner === L.P) L.s.lit = true; }, beamEnd: (L, x) => { if (x.owner !== L.P || !x.burnt) return; if (x.t.done.cells) L.s.cut = x.t.done.cells; else L.no('Vorbei oder zu weit weg. Die Lanze reicht 3,5 km, halte das Fadenkreuz auf den Rumpf.'); } }, done: (L) => !!L.s.cut,
      why: (L) => `${L.s.cut} Bauteile weggeschnitten. Laden dauert 1,5 Sekunden, brennen 2,5, danach kühlt sie 26 Sekunden. Im Gefecht zählt also jeder Schuss.` },
    { id: 'wall', quiet: true, text: 'Zum Vergleich: Dreh auf Berta (T) und brenn auf ihren stehenden Schild.', tick: ready, on: { beamEnd: (L, x) => { if (x.owner !== L.P || !x.burnt) return; if (x.t.done.ship === L.T('shield') && x.t.done.shield > .2) L.s.wall = x.t.done; else L.no('Das war nicht Bertas Schild. Berta ist der Kreuzer rechts, Fadenkreuz darauf und T.'); } }, done: (L) => !!L.s.wall,
      why: 'Der Schild hat fast alles geschluckt. Lass erst Raketen eine Seite brechen, die Lanze gehört in die Lücke.' },
  ] },

  { id: 'mines', name: 'Minen', when: (P) => P.ammoMax.mine > 0, steps: [
    { id: 'lay', text: 'Nimm Fahrt auf und leg mit P eine Minenkette hinter dich.', on: { mine: (L, x) => { if (x.owner === L.P) { L.s.k = (L.s.k || 0) + 1; if (L.P.vel.length() < 25) L.no('Im Stand liegen alle vier auf einem Haufen. Gib erst Schub, dann P.'); else L.s.good = (L.s.good || 0) + 1; } } }, tick: (L) => { L.P.mineT = Math.min(L.P.mineT, 3); }, done: (L) => L.s.good >= 3, why: `Vier Minen im Kielwasser. Nach ${MINE.arm} Sekunden sind sie scharf, und dann springt jede alles an, was näher als ${MINE.sense}\u00a0m kommt.` },
    { id: 'lure', text: 'Ein Verfolger kommt von hinten. Zieh ihn durch dein Kielwasser.', enter: hunter, tick: (L) => { const l = L.W.gadgets.mines, h = L.T('hunter'); if (h && L.s.led !== h) { L.s.led = h; setCaptain(L.W, h, new Dummy(h, L.ground, 'hunter')); } if (!h) { if (!L.m.queue.length) hunter(L); } else if (!l.some((m) => !m.side) && L.t > 8) L.no('Dein Feld ist leer. Leg mit P eine neue Kette zwischen euch.'); L.P.mineT = Math.min(L.P.mineT, 3); }, on: { strike: (L, x) => { if (x.m.kind === 'mine' && x.ship && x.ship.side === 1) L.s.boom = true; } }, done: (L) => !!L.s.boom,
      why: 'Erwischt. Verfolger sehen Minen erst auf 260 m, dann ist es meist zu spät. Leg sie, wenn dir jemand im Nacken sitzt.' },
  ], clear: (L) => { for (const m of L.W.gadgets.mines) if (!m.side) m.gone = true; } },
];

function strikes(kind, onShield, late) { return { strike: (L, x) => { if (!own(L, x) || x.m.kind !== kind || x.ship !== L.T('shield')) return; if (x.shield) { onShield?.(L, x); late?.(L); } else L.s.hitT ??= L.t; } }; }
function open(L) { L.s.before = L.T('shield')?.body.cells.length || 0; }
function pierced(L) { const t = L.T('shield'); if (!t) return true; if (L.s.hitT === undefined || L.t < L.s.hitT + 1) return false; L.s.lost = L.s.before - t.body.cells.length; return true; }
function ready(L) { for (const t of L.P.turrets) if (t.type === 'beam' && !t.phase) t.cool = Math.min(t.cool, 2.5); }
function hunter(L) { const P = L.P, f = P.forward(V()).setY(0).normalize(); L.m.arrive({ ids: [{ classId: 'corvette', mods: { shield: .3 } }], side: 1, at: V().copy(P.pos).addScaledVector(f, -1900), toward: P.pos, tag: 'hunter', eta: 3, names: ['Dora'], who: 'OPZ', line: 'Sprungsignatur achteraus, eine Korvette.' }); }
/** Somebody who fires for a while without a hit gets told why. */
function miss(L, tag) {
  const { P } = L, t = L.T(tag); if (!t) return; if (P.trigger && P.manual !== 'pdc') { L.s.fire = (L.s.fire || 0) + .2; if (L.s.seen !== L.s.n) { L.s.seen = L.s.n; L.s.fire = 0; } } const D = dist(L, tag), R = WEAPONS[P.manual].range; if ((L.s.fire || 0) < 9 + WEAPONS[P.manual].reload) return; L.s.fire = 0;
  const blind = P.turrets.every((x) => x.type !== P.manual || !x.alive || x.blocked || !x.aligned); L.no(blind && D < R ? 'Die Rohre dieser Gruppe kommen dort nicht hin, dein eigener Rumpf ist im Weg. Zeig ihm die Breitseite.' : D > R ? `Zu weit weg: ${t.name} ist ${m1(D)} entfernt, diese Gruppe reicht ${m1(R)}. Flieg näher heran.` : tag === 'circle' ? 'Daneben. Halte nicht auf das Schiff, sondern auf den orangen Kreis in seiner Flugrichtung.' : 'Daneben. Warte, bis die Türme nachgedreht haben, und halte das Fadenkreuz ruhig auf den Rumpf.');
}
function far(L, tag) { const D = dist(L, tag); if (D > 3100 && L.t > 5) L.no(`Du bist ${m1(D)} weg, die Geschütze reichen gut 3 km. Flieg näher heran.`); }
