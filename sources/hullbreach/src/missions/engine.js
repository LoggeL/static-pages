import * as THREE from 'three';
import { rng } from '../math.js';
import { BLINK } from '../render/jump.js';
import { CLASSES } from '../ship/classes.js';
import { ConvoyCaptain, EscortCaptain, RaidCaptain, setCaptain } from './captains.js';
import { cap, nameOf, shipList } from './forces.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const b = V(), UP = V(0, 1, 0), O = V(), M = new THREE.Matrix4();
const TICK = .2;

/**
 * Runs one mission. The definition is plain data with small functions where data would only get in the way:
 * {
 *   title, voice, seed, skill, foeNames: first index into the list of enemy names,
 *   objectives: [{ id, text, optional?, hidden?, and one of
 *       kill: tag | keep: tag, need: n | waves: true | timer: id | through: tag, need: n | manual: true }],
 *   marks: [{ id, label, pos | tag }],            places drawn into the picture
 *   timers: { id: { s, label } },
 *   waves: { count, first, gap, patience, max, eta, due?(m, n) instead of the clock, make(n, m) => arrival, onStart?(m, n), onClear?(m, n) },
 *   triggers: [{ id?, when, wait?, repeat?, do: [actions] }],
 *   start?(m), tick?(m, dt) five times a second, event?(m, name, data), headline?(m), note?(m)
 * }
 * when: seconds since the start, a function (m) => bool or one of { timer: id }, { since: triggerId, s }, { alive: tag, max }, { hp: tag, below }, { near: tag, to: markId, within },
 *   { event: name, tag? }, { done: objective }, { failed: objective }, { wave: n } (has started), { cleared: n }, { all: [...] }, { any: [...] }.
 * Tags `foes` and `friends` always exist: living warships of a side without stations. `player` is the ship under the player's command.
 * do: { say: [who, text] }, { arrive: arrival }, { done | fail | show: objective }, { timer: id, s, label }, { stop: timer }, { mark: {...} }, { unmark: id }, { win: text }, { lose: text }, { run: (m) => {} }.
 * arrival: { ids: [classId | entry], side, at, toward, tag, order, eta, who, line, spread, names, skill, silent }.
 */
export class Mission {
  constructor(def) {
    this.def = def; this.title = def.title; this.r = rng(def.seed || 1); this.time = 0; this.t = 0; this.result = null; this.tags = new Map(); this.timers = new Map(); this.marks = []; this.queue = []; this.leaving = []; this.alerts = [];
    this.objectives = def.objectives.map((o) => ({ ...o, state: o.hidden ? 'hidden' : 'new', value: null, max: null }));
    this.triggers = (def.triggers || []).map((t) => ({ ...t, fired: false, at: -1, due: -1 })); this.seen = new Set();
    this.waveN = 0; this.cleared = 0; this.waveAt = 0; this.clearAt = 0; this.nextIn = null; this.names = [0, def.foeNames || 0]; this.radio = []; this.through = 0; this.total = 0;
  }

  /** list: [[plan entry, ship]] in the order they were spawned. */
  start(game, list) {
    this.game = game; this.world = game.world; for (const [, s] of list) this.names[s.side]++; this.fleet = [];
    for (const [x, s] of list) { if (x.tag) this.tag(x.tag, s); if (x.hull < 1 || x.crew < 1) wear(this.world, s, x.hull ?? 1, x.crew ?? 1, this.r); if (x.cid !== undefined) this.fleet.push([x.cid, s]); }
    for (const [x, s] of list) this.command(s, x.order);
    for (const id in this.def.timers || {}) { const t = this.def.timers[id]; this.timer(id, t.s, t.label); }
    for (const m of this.def.marks || []) this.mark(m);
    this.def.start?.(this); this.measure(); this.world.systems?.push(this);
  }

  // --- ships -----------------------------------------------------------------------------------------
  tag(t, s) { let l = this.tags.get(t); if (!l) this.tags.set(t, l = []); l.push(s); }
  all(t) { return this.tags.get(t) || NONE; }
  /** Living ships of a tag. */
  alive(t) {
    const P = this.game.player; if (t === 'player') return P && !P.dead ? [P] : NONE;
    if (t === 'foes' || t === 'friends') { const side = t === 'foes' ? 1 : 0; return this.world.ships.filter((s) => s.side === side && !s.dead && !s.fixed && !s.noncombat); }
    return this.all(t).filter((s) => !s.dead && !s.left);
  }
  coming(side) { let n = 0; for (const q of this.queue) if (q.side === side) n++; return n; }

  command(s, order) {
    const W = this.world; if (!order || s.fixed) return;
    if (order.raid) setCaptain(W, s, new RaidCaptain(s, this.all(order.raid)));
    else if (order.escort) setCaptain(W, s, new EscortCaptain(s, this.all(order.escort), order.n));
    else if (order.convoy) setCaptain(W, s, new ConvoyCaptain(s, { goal: order.convoy, group: this.all(order.group), pace: order.pace }));
  }

  /** Ships jump in: announced, then the flash, then the ship itself. */
  arrive(o) {
    const { side = 1, eta = 7, ids } = o, dir = V().copy(o.toward).sub(o.at).normalize(), right = V().crossVectors(dir, UP); if (right.lengthSq() < .02) right.set(1, 0, 0); right.normalize();
    M.lookAt(O, dir, UP); const quat = new THREE.Quaternion().setFromRotationMatrix(M);
    ids.forEach((x, i) => {
      const e = typeof x === 'string' ? { classId: x } : x, L = lengthOf(CLASSES[e.classId]), off = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (o.spread || 400);
      const pos = this.clear(V().copy(o.at).addScaledVector(right, off).addScaledVector(UP, i ? (this.r() - .5) * 240 : 0).addScaledVector(dir, i ? -this.r() * 300 : 0), L * .6);
      this.queue.push({ t: this.time + eta - BLINK + i * .6, stage: 0, side, pos, quat, dir, L, vel: V().copy(dir).multiplyScalar(Math.min(110, (CLASSES[e.classId].vmax || 80) * .9)), e, order: typeof o.order === 'function' ? o.order(i, e.classId) : o.order || e.order, tag: o.tag || e.tag, name: e.name || o.names?.[i] || nameOf(side, this.names[side]++), skill: e.skill ?? o.skill ?? (side ? this.def.skill : .6) ?? .58 });
    });
    this.queue.sort((p, q) => p.t - q.t); if (o.silent) return;
    const P = this.game.player, deg = String(P ? bearing(P.pos, o.at) : 0).padStart(3, '0'), list = shipList(ids.map((x) => x.classId || x));
    this.alerts.push({ side, at: this.time + eta, pos: o.at.clone(), deg, text: `${side ? 'Sprungsignaturen' : 'Eigene Schiffe'} in ${deg}°` });
    if (o.line !== null) this.say(o.who, (o.line || (side ? LINES[Math.floor(this.r() * LINES.length)] : 'Eigene Sprungsignaturen in {p}. {L}.')).replace('{p}', deg).replace('{L}', cap(list)).replace('{l}', list));
  }

  /** Shift a point upwards or downwards until no rock and no hull is in the way. */
  clear(p, r) {
    safe(this.game.env, p); const W = this.world, blocked = () => W.asteroids.some((x) => x.alive && x.pos.distanceToSquared(p) < (x.r + r + 60) ** 2) || W.bodies.some((B) => !B.dead && B.pos.distanceToSquared(p) < (B.radius + r + 60) ** 2);
    for (let k = 0; k < 9 && blocked(); k++) p.y += (k % 2 ? -1 : 1) * (k + 1) * 170; return p;
  }

  /** Never more than one ship per step, so no single frame has to pay for all of them. */
  arrivals() {
    const G = this.game;
    for (const q of this.queue) if (q.t <= this.time && !q.stage) { q.stage = 1; G.jump?.arrive({ pos: q.pos, dir: q.dir, length: q.L, vel: q.vel }); G.audio?.play('jump_in', { pos: q.pos }); }
    const i = this.queue.findIndex((q) => q.stage && this.time >= q.t + BLINK);
    if (i >= 0) {
      const q = this.queue.splice(i, 1)[0], s = G.spawnShip({ skill: q.skill, ...q.e, side: q.side, name: q.name, pos: q.pos, quat: q.quat, vel: q.vel });
      s.input.throttle = .8; if (q.tag) this.tag(q.tag, s); this.command(s, q.order); this.world.emit('jumpIn', { ship: s });
    }
    for (let k = this.leaving.length - 1; k >= 0; k--) {
      const q = this.leaving[k], s = q.ship; if (s.dead) { this.leaving.splice(k, 1); continue; } if (this.time < q.t) continue;
      if (!q.stage) { q.stage = 1; q.t = this.time + BLINK; G.jump?.depart({ pos: V().copy(s.pos).addScaledVector(s.vel, BLINK), dir: s.forward(V()), length: s.cls.length, vel: s.vel }); G.audio?.play('jump_out', { pos: s.pos }); }
      else { this.leaving.splice(k, 1); s.jumped = true; this.world.emit('jumpOut', { ship: s }); G.removeShip(s); q.then?.(s); break; }
    }
  }
  depart(ship, wait = 0, then = null) { if (!this.leaving.some((q) => q.ship === ship)) this.leaving.push({ ship, t: this.time + wait, stage: 0, then }); }
  /** The rest of a side breaks off. */
  withdraw(side) {
    this.queue = this.queue.filter((q) => q.side !== side || q.stage); this.alerts = this.alerts.filter((x) => x.side !== side); let k = 0;
    for (const s of this.world.ships) if (s.side === side && !s.dead && !s.fixed && s !== this.game.player) this.depart(s, 1.4 + k++ * .8); return k;
  }

  // --- things a script can do -------------------------------------------------------------------------
  say(who, text) { if (!text) return; this.radio.push({ who: who || this.def.voice, text, left: 2.4 + text.length * .062 }); if (this.radio.length > 5) this.radio.splice(1, 1); }
  timer(id, s, label = '') { this.timers.set(id, { left: s, s, label, done: false }); }
  mark(m) { this.unmark(m.id); this.marks.push({ ...m, side: 0, pos: m.pos ? V().copy(m.pos) : null }); }
  unmark(id) { const i = this.marks.findIndex((m) => m.id === id); if (i >= 0) this.marks.splice(i, 1); }
  markAt(id) { const m = this.marks.find((x) => x.id === id); return m ? m.pos || this.alive(m.tag)[0]?.pos || null : null; }
  objective(id) { return this.objectives.find((o) => o.id === id); }
  set(id, state) {
    const o = this.objective(id); if (!o || o.state === state || o.state === 'done' || o.state === 'failed') return; const bare = state === 'new'; o.state = state;
    this.world.emit('objective', { id, state, text: o.text }); if (this.time > 1 && !bare) this.game.audio?.play(state === 'failed' ? 'objective_fail' : 'objective', { own: true });
  }
  act(x) {
    if (x.say) this.say(...x.say); if (x.arrive) this.arrive(typeof x.arrive === 'function' ? x.arrive(this) : x.arrive);
    if (x.done) this.set(x.done, 'done'); if (x.fail) this.set(x.fail, 'failed'); if (x.show) this.set(x.show, 'new');
    if (x.timer) this.timer(x.timer, x.s, x.label); if (x.stop) this.timers.delete(x.stop); if (x.mark) this.mark(x.mark); if (x.unmark) this.unmark(x.unmark); x.run?.(this);
    if (x.win) this.end(true, x.win); if (x.lose) this.end(false, x.lose);
  }
  end(won, text) {
    if (this.result) return; this.measure();
    for (const o of this.objectives) if (o.state === 'new') { if (o.keep && (won || o.optional)) this.set(o.id, 'done'); else o.state = o.keep ? 'failed' : 'open'; }
    // what counts is this moment: whoever flies on afterwards cannot change the result any more, and nobody new arrives
    this.books = this.fleet.map(([cid, s]) => ({ cid, gone: s.dead || s.side === 1, hull: s.dead ? 0 : s.health(), crew: s.comp.crew() / (s.crewMax || 1) })); this.prizes = this.world.ships.filter((s) => s.captured && s.side === 0 && !s.dead && !s.fixed).map((s) => s.classId);
    this.result = { won, text }; this.timers.clear(); this.nextIn = null; this.queue = this.queue.filter((q) => q.stage); this.alerts.length = 0; if (won && this.def.withdraw !== false) this.withdraw(1);
  }
  check() { return this.result; }

  // --- conditions ----------------------------------------------------------------------------------------
  holds(c) {
    if (typeof c === 'number') return this.time >= c; if (typeof c === 'function') return !!c(this);
    if (c.all) return c.all.every((x) => this.holds(x)); if (c.any) return c.any.some((x) => this.holds(x));
    if (c.timer) return !!this.timers.get(c.timer)?.done; if (c.since) { const t = this.triggers.find((x) => x.id === c.since); return !!t?.fired && this.time >= t.at + (c.s || 0); }
    if (c.alive) return this.known(c.alive) && this.alive(c.alive).length <= (c.max ?? 0) && !(c.alive === 'foes' && this.coming(1));
    if (c.hp) { const l = this.all(c.hp); return l.length > 0 && l.some((s) => s.dead || s.health() < c.below); }
    if (c.near) { const p = this.markAt(c.to); return !!p && this.alive(c.near).some((s) => s.pos.distanceTo(p) < c.within); }
    if (c.event) return this.seen.has(c.tag ? `${c.event}:${c.tag}` : c.event);
    if (c.done) return this.objective(c.done)?.state === 'done'; if (c.failed) return this.objective(c.failed)?.state === 'failed';
    if (c.wave) return this.waveN >= c.wave; if (c.cleared) return this.cleared >= c.cleared; return false;
  }
  /** A tag that never had a ship cannot be wiped out. */
  known(t) { return t === 'friends' || t === 'player' || (t === 'foes' ? this.names[1] > (this.def.foeNames || 0) : this.all(t).length > 0); }

  event(n, x) {
    if (this.result || LOUD.has(n)) return; const s = x?.ship; this.seen.add(n); if (s) for (const [t, l] of this.tags) if (l.includes(s)) this.seen.add(`${n}:${t}`); this.def.event?.(this, n, x);
  }

  // --- waves -----------------------------------------------------------------------------------------------
  waves() {
    const w = this.def.waves; if (!w) return; const eta = w.eta ?? 7, left = this.waveN > 0 ? this.alive('foes').length + this.coming(1) : 0;
    if (this.waveN > this.cleared && !left) { this.cleared = this.waveN; this.clearAt = this.time; w.onClear?.(this, this.cleared); }
    this.nextIn = null; if (this.waveN >= w.count) return;
    if (w.due) { if (!w.due(this, this.waveN) || left > (w.max ?? 5)) return; }
    else if (this.waveN === 0) this.nextIn = w.first - this.time; else if (this.cleared === this.waveN) this.nextIn = this.clearAt + w.gap - this.time;
    if (!w.due && (this.nextIn !== null ? this.nextIn > eta : this.time - this.waveAt < w.patience || left > (w.max ?? 5))) return;
    const o = w.make(this.waveN, this); this.waveN++; this.waveAt = this.time; this.nextIn = null; this.arrive({ side: 1, eta, tag: 'wave', ...o }); w.onStart?.(this, this.waveN);
  }

  /** Numbers of the objectives and what follows from them. */
  measure() {
    for (const o of this.objectives) {
      if (o.state !== 'new') continue;
      if (o.waves) { o.value = this.cleared; o.max = Number.isFinite(this.def.waves.count) ? this.def.waves.count : null; if (o.max && o.value >= o.max) this.set(o.id, 'done'); }
      else if (o.timer) { if (this.timers.get(o.timer)?.done) this.set(o.id, 'done'); }
      else if (o.kill) { const l = this.all(o.kill); let k = 0; for (const s of l) if (s.dead || s.left || !s.side) k++; o.value = k; o.max = l.length; if (l.length && k === l.length && !this.queue.some((q) => q.tag === o.kill)) this.set(o.id, 'done'); }
      else if (o.keep) { const l = this.all(o.keep); let k = 0; for (const s of l) if (s.jumped || (!s.dead && !s.left && !s.side)) k++;   // jumped to safety is kept
         o.value = k; o.max = l.length; if (l.length && k < (o.need ?? 1)) this.set(o.id, 'failed'); }
      else if (o.through) { o.value = this.through; o.max = this.total; if (this.through >= o.need) this.set(o.id, 'done'); else if (this.through + this.alive(o.through).length < o.need) this.set(o.id, 'failed'); }
    }
  }

  // --- main loop -------------------------------------------------------------------------------------------
  step(dt) {
    this.time += dt; if (this.queue.length || this.leaving.length) this.arrivals();
    if ((this.t += dt) < TICK) return; const d = this.t; this.t = 0;
    while (this.alerts.length && this.alerts[0].at + 1 < this.time) this.alerts.shift();
    if (this.radio.length && (this.radio[0].left -= d) <= 0) this.radio.shift();
    if (this.result) return;
    for (const t of this.timers.values()) if (!t.done && (t.left -= d) <= 0) { t.left = 0; t.done = true; }
    this.waves(); this.def.tick?.(this, d); this.measure();
    for (const t of this.triggers) {
      if (this.result) return; if (t.fired && !t.repeat) continue;
      if (t.due < 0) { if (!this.holds(t.when)) continue; t.due = this.time + (t.wait || 0); } if (this.time < t.due) continue;
      t.fired = true; t.at = this.time; t.due = -1; for (const x of typeof t.do === 'function' ? t.do(this) || NONE : t.do) this.act(x);
    }
  }

  summary() {
    return { title: this.title, headline: this.def.headline?.(this) || null, note: this.def.note?.(this) || this.result?.text || null, won: !!this.result?.won,
      objectives: this.objectives.filter((o) => o.state !== 'hidden').map((o) => ({ text: o.text + (o.max > 1 && o.value !== null ? ` (${o.value} von ${o.max})` : ''), state: o.state === 'new' ? 'open' : o.state, optional: !!o.optional })) };
  }
}

/** Old wounds: shell holes until the hull is down to `hull` (never below 0.64, or the ship breaks at the first hit), empty posts until the crew is down to `crew`. */
export function wear(world, s, hull, crew, r) {
  const B = s.body, { room, rooms, nb } = s.cls, vital = (c) => c >= 0 && room[c] >= 0 && VITAL.has(rooms[room[c]].type), want = Math.max(.64, hull), part = Math.max(1, Math.round(B.cells.length * (1 - want) * .05)); let lost = 0;
  for (let k = 0; k < 900 && s.health() > want && !B.dead; k++) {
    const l = B.surface, i = l[Math.floor(r() * l.length)]; if (i === undefined) break; if (s.hull.owner[i] !== B.slot || vital(i)) continue; let near = false; for (let o = i * 6; o < i * 6 + 6; o++) near ||= vital(nb[o]); if (near) continue;
    s.hull.localCentre(i, P0); lost += world.wound(B, B.toWorld(b.set(P0[0], P0[1], P0[2]), b), 2.6 + r() * 2.4, 520, .1, 0); if (lost >= part || k % 40 === 39) { lost = 0; B.structTimer = 0; world.structure(B); }
  }
  for (const q of s.comp.rooms) if (q.crew > 0) q.crew = Math.max(q.type === 'bridge' ? 1 : 0, Math.round(q.crew * (crew + (r() - .5) * .1)));
}
/** Moves a point out of zones that kill: up out of the air, away from the black hole. */
export function safe(env, p) {
  for (const h of env?.hazards || NONE) {
    if (h.type === 'air') { const k = h.top + 420 - (p.x * h.up.x + p.y * h.up.y + p.z * h.up.z); if (k > 0) { p.x += h.up.x * k; p.y += h.up.y * k; p.z += h.up.z * k; } }
    else if (h.type === 'hole') { const x = p.x - h.pos.x, y = p.y - h.pos.y, z = p.z - h.pos.z, d = Math.hypot(x, y, z) || 1; if (d < FAR) { const k = FAR / d; p.set(h.pos.x + x * k, h.pos.y + y * k, h.pos.z + z * k); } }
  }
  return p;
}
/** Turns a course over `len` metres until it keeps clear of the black hole. */
export function openWay(env, from, dir, len) {
  const h = (env?.hazards || NONE).find((x) => x.type === 'hole'); if (!h) return dir; const d = V();
  for (const a of [0, .3, -.3, .6, -.6, .9, -.9, 1.3, -1.3, 1.8, -1.8]) { d.copy(dir).applyAxisAngle(UP, a); b.set(h.pos.x, h.pos.y, h.pos.z).sub(from); const t = Math.min(len, Math.max(0, b.dot(d))); if (b.addScaledVector(d, -t).length() > FAR) return dir.copy(d); }
  return dir;
}
const FAR = 8600, P0 = [0, 0, 0], VITAL = new Set(['bridge', 'cic', 'reactor', 'magazine', 'engine', 'tank']);

const NONE = Object.freeze([]), LOUD = new Set(['shot', 'shield', 'tick', 'hit', 'explosion', 'beam']);
const LINES = ['Sprungsignaturen in {p}. {L}.', 'Neuer Kontakt, Peilung {p}: {l}.', 'Sie kommen. Peilung {p}, {l}.', 'Kontakt in {p}. Wir zählen {l}.'];
/** Compass bearing in degrees as the HUD shows it: 0 is -Z. */
export const bearing = (from, to) => (Math.round(Math.atan2(to.x - from.x, -(to.z - from.z)) * 180 / Math.PI) + 360) % 360;
export function lengthOf(cls) { let lo = 1e9, hi = -1e9; for (const v of cls.volumes || NONE) for (const s of v.stations || NONE) { lo = Math.min(lo, s.z); hi = Math.max(hi, s.z); } return hi > lo ? hi - lo : 150; }
/** Point at a distance from c, turned clockwise by deg against the direction towards axis. */
export function ring(c, axis, deg, dist, up = 0) { b.copy(axis).sub(c).setY(0); if (b.lengthSq() < 1) b.set(0, 0, -1); b.normalize().applyAxisAngle(UP, -deg * Math.PI / 180); return V().copy(c).addScaledVector(b, dist).addScaledVector(UP, up); }
