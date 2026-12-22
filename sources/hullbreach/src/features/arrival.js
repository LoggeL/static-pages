import * as THREE from 'three';
import { clamp, rng } from '../math.js';
import { MAPS } from '../maps.js';
import { BLINK } from '../render/jump.js';
import { BANDS, Tunnel } from '../render/tunnel.js';
import { WEAPONS } from '../sim/weapons.js';

/** Seconds in the tunnel, seconds the own ship needs to brake, latest arrival after the exit. */
export const TUNNEL = 3, BRAKE = 1.7, LAST = 3.9;
const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), f = V(), r = V(), u = V(), eye = V(), aim = V(), eye2 = V(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, mix = (x, y, k) => x + (y - x) * k;
const CALM = () => !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Places beside a ship for its escorts, [right, up, ahead] in metres: right, left, above, then further out. They stand far enough ahead to be in the
 * picture behind the own ship; gap: how far apart, 1 for the battle, less in the tunnel.
 */
export function formation(P, list, gap = 1) {
  const L = P.length, half = (c) => c.n[0] * 2, side = [half(P), half(P)]; let up = 0;
  return list.map((c, i) => {
    const room = (70 + (L + c.length) * .22) * gap;
    if (i === 2) { up = P.n[1] * 1.6 + c.n[1] * 1.6 + room * .72; return [-half(c) - room * .30, up, L * .55 + 60 * gap]; }
    const k = i % 2 ^ (i > 2 ? 1 : 0), x = side[k] + room + half(c); side[k] = x + half(c); return [k ? -x : x, (k ? .19 : .07) * x, Math.max(L * .35, x / (i > 2 ? .80 : .56) - L - 22) + L * .1];
  });
}

/** The same for the battle: as wide as it takes to leave `free` metres between any two hulls, or the captains spend the first exchange with getting out of each other's way instead of turning the good side. */
export function spread(P, list, free = 60) {
  for (let gap = 1; ; gap += .2) {
    const at = [[0, 0, 0], ...formation(P, list, gap)], c = [P, ...list]; let min = 1e9;
    for (let i = 1; i < at.length; i++) for (let j = 0; j < i; j++) min = Math.min(min, Math.hypot(at[i][0] - at[j][0], at[i][1] - at[j][1], at[i][2] - at[j][2]) - (c[i].length + c[j].length) / 2);
    if (min >= free || gap > 2.8) return at.slice(1);
  }
}

/**
 * Who is already there and who still comes: the part of the arrival that touches the simulation. Ships that are away are taken out of the lists
 * of the world, so nothing in it can see, hit, count or steer them, and no other code has to ask. They return to their old places in the lists.
 */
export class Muster {
  /** foes: the enemy jumps in as well. hold: a system of the world that waits until the enemy is there, for a mission would take an empty field for its victory. hooks: { hide(ship), show(ship), tear(ship, pos, dir) } for the picture. */
  constructor(world, player, { foes = false, seed = 1, hooks = {}, hold = null } = {}) {
    this.world = world; this.player = player; this.hooks = hooks; this.x = 0; this.staff = new Map(); this.sliding = []; this.queue = []; const W = world, k = rng(seed * 7 + 3);
    this.rank = new Map(); for (const l of [W.ships, W.bodies, W.captains]) l.forEach((o, i) => this.rank.set(o, i));
    this.all = W.ships.slice(); this.homes = new Map(this.all.map((s) => [s, { pos: s.pos.clone(), vel: s.vel.clone(), quat: s.body.quat.clone(), thrust: s.thrust }])); this.target = player.target;
    const come = (list, from, to, gap) => { list.sort((x, y) => x.cls.length - y.cls.length || this.rank.get(x) - this.rank.get(y)); const step = list.length > 1 ? Math.min(gap, (to - from) / (list.length - 1)) : 0; list.forEach((s, i) => this.queue.push({ s, at: from + i * step, torn: false })); };
    come(this.all.filter((s) => !s.side && !s.fixed && s !== player), BLINK + .15, 3, .72); const first = 2 + k() * .9; if (foes) come(this.all.filter((s) => s.side && !s.fixed), first, LAST, .4);
    this.hold = foes && W.systems.includes(hold) ? hold : null; if (this.hold) W.systems.splice(W.systems.indexOf(hold), 1);
    // end of the film, afterwards the ship is under command. Nobody waits for escorts that arrive out of sight, for example the freighters behind the flagship.
    const H = this.homes.get(player), L = player.cls.length, seen = (s) => { a.copy(this.homes.get(s).pos).sub(H.pos).applyQuaternion(q.copy(H.quat).conjugate()); return Math.abs(a.x) < 1.1 * (L * 2.3 + 112 - a.z); };
    this.until = this.queue.reduce((m, k) => (k.s.side || !seen(k.s) ? m : Math.max(m, k.at + .95)), BRAKE);
    this.fleet = [player, ...this.all.filter((s) => !s.side && !s.fixed && s !== player)];
  }

  get done() { return !this.queue.length && !this.sliding.length; }
  get away() { return this.queue.length; }

  hide(s) {
    if (s.away) return; const W = this.world, drop = (l, x) => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); }; s.away = true; drop(W.ships, s); for (const B of s.hull.bodies) drop(W.bodies, B);
    const l = W.captains.filter((k) => k.ship === s); this.staff.set(s, l); for (const k of l) drop(W.captains, k); if (this.player.target === s) this.player.target = null; this.hooks.hide?.(s);
  }
  show(s) {
    if (!s.away) return; const W = this.world, P = this.player; s.away = false; this.insert(W.ships, s); for (const B of s.hull.bodies) this.insert(W.bodies, B); for (const k of this.staff.get(s)) this.insert(W.captains, k);
    if (s === this.target && !P.target) P.target = s; this.hooks.show?.(s);
  }
  insert(l, x) { const k = this.rank.get(x) ?? 1e9; let i = 0; while (i < l.length && (this.rank.get(l[i]) ?? 1e9) < k) i++; l.splice(i, 0, x); }

  /** The own ship leaves the tunnel: everybody is there who does not jump. */
  exit() { this.truce(this.world.time + this.until); const late = new Set(this.queue.map((x) => x.s)); for (const s of this.all) { this.settle(s); if (late.has(s)) this.hide(s); else this.show(s); } this.slide(this.player, 1500, .34, BRAKE); }

  /** Nobody fires while the player only watches. Captains and guns already know a time until which they hold their fire, boarding uses it. */
  truce(end) { for (const s of this.all) if (!(s.release > end)) { s.release = end; s.holdFire = true; } this.peace = end; }
  lift() { for (const s of this.all) if (this.peace && s.release === this.peace) { s.release = 0; s.holdFire = false; } this.peace = 0; }

  settle(s) { const h = this.homes.get(s); s.body.pos.copy(h.pos); s.body.quat.copy(h.quat); s.body.vel.copy(h.vel); s.body.omega.set(0, 0, 0); s.body.sync(); s.thrust = h.thrust; }

  /** How far back along its course a ship may start without anything in the way. */
  runway(s, D, T) {
    const h = this.homes.get(s), R = s.radius + 12, own = h.vel.length() * T; f.set(0, 0, -1).applyQuaternion(h.quat); const test = (p, k) => { a.copy(h.pos).sub(p); const l = a.dot(f); if (l < 0 || l - k > D + own + R) return; if (a.addScaledVector(f, -l).length() < k + R) D = Math.max(0, Math.min(D, l - k - R - own)); };
    for (const x of this.world.asteroids) if (x.alive) test(x.pos, x.r); for (const B of this.world.bodies) if (B.hull !== s.hull && !B.dead && (!B.ship || B.ship.fixed || B.ship.hulk)) test(B.pos, B.radius); return D;
  }

  /** Comes in at v m/s on top of its normal speed and is at its place after T seconds. */
  slide(s, v, tau, T) { const D = this.runway(s, v * tau, T); this.sliding.push({ s, D, tau, T, t: 0, k: 1 / (1 - Math.exp(-T / tau)), dir: V().set(0, 0, -1).applyQuaternion(this.homes.get(s).quat) }); this.glide(this.sliding.at(-1)); }
  glide(x) {
    const h = this.homes.get(x.s), B = x.s.body, end = x.t >= x.T, e = Math.exp(-x.t / x.tau); if (end) { this.settle(x.s); return true; }
    const back = x.D * (e - 1 + 1 / x.k) * x.k, late = x.T - x.t; B.pos.copy(h.pos).addScaledVector(x.dir, -back).addScaledVector(h.vel, -late); B.vel.copy(h.vel).addScaledVector(x.dir, x.D / x.tau * e * x.k); B.quat.copy(h.quat); B.omega.set(0, 0, 0); B.sync(); return false;
  }

  arrive(s) { this.settle(s); const v = clamp(s.cls.length * 3.2, 260, 900); this.show(s); this.slide(s, v, .30, 1.4); }

  /** After every step of the world. */
  step(dt) {
    this.x += dt; for (const l of this.sliding) l.t += dt; this.sliding = this.sliding.length ? this.sliding.filter((l) => !this.glide(l)) : this.sliding;
    for (const k of this.queue) if (!k.torn && this.x >= k.at - BLINK) { k.torn = true; const h = this.homes.get(k.s), v = clamp(k.s.cls.length * 3.2, 260, 900), D = this.runway(k.s, v * .30, 1.4); f.set(0, 0, -1).applyQuaternion(h.quat); this.hooks.tear?.(k.s, b.copy(h.pos).addScaledVector(f, -D).addScaledVector(h.vel, -1.4), f); }
    while (this.queue.length && this.next().at <= this.x) { const k = this.next(); this.queue.splice(this.queue.indexOf(k), 1); this.arrive(k.s); this.hooks.arrived?.(k.s); }
    this.release();
  }
  release() { if (this.hold && !this.queue.some((k) => k.s.side)) { this.world.systems.push(this.hold); this.hold = null; } }
  next() { let n = this.queue[0]; for (const k of this.queue) if (k.at < n.at) n = k; return n; }

  /** Everybody is there at once, at the same places as after the full sequence. */
  finish() {
    this.lift(); for (const s of this.all) if (s.away) { this.settle(s); this.show(s); } for (const l of this.sliding) this.settle(l.s); this.sliding.length = this.queue.length = 0; this.release(); const P = this.player; if (!P.target && this.target && !this.target.dead) P.target = this.target;
  }
}

/**
 * Every battle starts in the jump tunnel. Three seconds in which the simulation stands (game.timeScale 0) and the own fleet flies in close formation, then the
 * exit at the place where the battle begins, then the escorts one by one. Any key or click ends it with everybody at the place where they belong.
 */
export class Arrival {
  constructor(game) { this.game = game; this.on = false; this.muster = null; this.tunnel = null; this.env = null; this.seen = new Set(); this.line = null; this.keep = {}; this.out = this.left = null; }

  start(o, plan) {
    this.end(); const { game: G } = this; this.formUp(plan); const how = o.arrival === true ? 'jump' : o.now ? 'none' : plan.arrival || 'jump', drill = o.mode === 'training' && this.seen.has('training'); this.seen.add(o.mode || 'battle'); this.go = how !== 'none' && !(drill && o.arrival !== true); if (!this.go) return;
    this.foes = plan.arrival?.foes ?? (!plan.mission && rng((G.player.opt.seed || 1) * 31 + 5)() < 1 / 3); if (o.foes !== undefined) this.foes = o.foes; this.tunnel ||= new Tunnel(G.scene);
  }

  /** The own ships without a place of their own gather around the flagship, with or without a jump. */
  formUp(plan) {
    const { world: W, player: P, env } = this.game, list = plan.friends.map((x, i) => (i && !x.pos ? W.ships[i] : null)).filter((s) => s && !s.fixed), old = V(); if (!list.length) return; q.copy(P.body.quat);
    spread(P.cls, list.map((s) => s.cls)).forEach((o, i) => { const s = list[i], B = s.body; old.copy(B.pos); B.pos.set(o[0], o[1], -o[2]).applyQuaternion(q).add(P.pos); env.makeRoom?.(B.pos, s.radius + 60); if (W.ships.some((y) => y !== s && y !== P && !list.includes(y) && y.pos.distanceTo(B.pos) < y.radius + s.radius * .6 + 60)) B.pos.copy(old); B.sync(); });
  }

  /** Behind the loading screen: the walls once at full size, and their light as an environment map. */
  warm(on) {
    const { game: G, tunnel: T } = this, P = G.player, W = G.world;      // and one tracer, or the first shot of the battle compiles its shader
    if (on) { const s = this.shot = W.free.pop(); s.pos.copy(P.pos).addScaledVector(P.forward(f), 700); s.prev.copy(s.pos); s.vel.set(0, 60, 0); Object.assign(s, { type: 'pdc', kind: 'pdc', side: 0, age: .1, life: 99, w: WEAPONS.pdc, owner: P, inside: null, depth: 0, carved: -9 }); W.shots.push(s); }
    else if (this.shot) { const i = W.shots.indexOf(this.shot); if (i >= 0) { W.shots.splice(i, 1); this.shot.owner = null; W.free.push(this.shot); } this.shot = null; }
    if (!this.go) return; if (on) { T.place(P.pos, P.body.quat, 200); T.set(1, .5, -1); this.rt?.dispose(); this.rt = T.bake(G.renderer); T.set(1, .5, -1); } else T.mesh.visible = false;
  }

  begin() {
    if (!this.go) return; this.go = false; const { game: G } = this, W = G.world, P = G.player, M = this.muster = new Muster(W, P, { foes: this.foes, seed: P.opt.seed || 1, hooks: this, hold: G.mission });
    this.t = this.calm = this.clock = 0; this.told = false; this.film = true; this.on = true; G.ui.node.classList.add('is-arriving'); G.ui.node.classList.toggle('is-waiting', this.foes && !CALM()); this.write(''); if (CALM()) { this.calm = .001; this.keep = { exposure: G.env.exposure }; G.env.exposure = 0; return; }
    const { sun, scene, env } = G; this.keep = { exposure: env.exposure, dir: env.sunDir.clone(), color: sun.color.clone(), power: sun.intensity, environment: scene.environment, ambient: scene.environmentIntensity, hulks: W.hulks };
    W.hulks = []; for (const s of W.hulks.concat(this.keep.hulks || [])) this.hide(s); for (const s of M.all) if (!M.fleet.includes(s)) M.hide(s);
    env.group.visible = env.farScene.visible = false; env.exposure = 1; G.noSun = true; scene.environment = this.rt.texture; scene.environmentIntensity = .42; sun.color.setRGB(.62, .80, 1);
    f.set(0, 0, -1).applyQuaternion(P.body.quat); u.set(0, 1, 0).applyQuaternion(P.body.quat); env.sunDir.copy(f).multiplyScalar(.72).addScaledVector(u, .62).normalize(); G.shadow.renew(); G.timeScale = 0;
    // close formation: beside the own ship, alternating sides, a little ahead so that they stay in the picture
    const L = P.cls.length; this.slots = [[0, 0, 0], ...formation(P.cls, M.fleet.slice(1).map((s) => s.cls), .42)];
    this.size = Math.max(60, L * .55 + 40); this.lamp = Array.from({ length: BANDS }, (_, i) => ({ k: i / BANDS, a: 1 + i * 2.1 })); G.audio.play('jump_out', { own: true }); this.pose();
  }

  // --- the clock: real seconds in the tunnel, steps of the simulation afterwards -----------------------
  input(dt) {
    this.dt = dt; this.clock += dt; if (this.out) return true; if (!this.on) return false; const { game: G } = this, I = G.input; if (!this.film) return false; if (I.fire || I.zoom) { I.fire = I.zoom = false; this.skip(); return true; }
    if (this.calm) { this.calm += dt; G.env.exposure = this.keep.exposure * ease(this.calm / .8); if (this.calm > .25) this.reveal(); if (this.calm > .8) this.end(); return true; }
    G.ruleT = .5; G.freeT = 0; if (G.timeScale === 0) { this.t += dt; if (this.t >= TUNNEL) this.exit(); else this.pose(); } return true;
  }

  step(dt) {
    if (this.out) this.leaving(dt); if (!this.on || this.calm) return; const { muster: M, game: G } = this; M.step(dt); G.ruleT = M.away ? .5 : G.ruleT; const x = M.x; this.t = TUNNEL + x; if (x > .12) this.reveal();
    if (x >= M.until) this.film = false; if (!this.film && M.done) this.end();
  }

  press(k) {
    const { game: G } = this; if (this.out) { this.gone(); return true; } if (this.on && this.film) { this.skip(); return true; }
    if (k !== 'Enter' || !G.free || G.overlay || G.mode !== 'ship' || G.ui.damageOpen || G.player.dead) return false; this.depart(); return true;
  }
  skip() { this.muster.finish(); this.game.jump.clear(); this.end(); }

  /** The own ship and its escorts in the tunnel. */
  pose() {
    const { game: G, muster: M, t } = this, P = G.player, h = M.homes.get(P); f.set(0, 0, -1).applyQuaternion(h.quat); u.set(0, 1, 0).applyQuaternion(h.quat); r.set(1, 0, 0).applyQuaternion(h.quat);
    M.fleet.forEach((s, i) => { const [x, y, z] = this.slots[i], w = 1.2 + s.cls.length * .006, B = s.body; B.pos.copy(h.pos).addScaledVector(r, x + Math.sin(t * 1.3 + i * 2.1) * w).addScaledVector(u, y + Math.sin(t * 1.7 + i * 1.3) * w).addScaledVector(f, z + Math.sin(t * .8 + i) * w * 2); B.quat.copy(h.quat).multiply(q2.setFromAxisAngle(c.set(0, 0, 1), Math.sin(t * 1.1 + i * 1.9) * .022)); B.sync(); s.thrust = 1.15; });
    const T = this.tunnel, open = clamp((t - TUNNEL + .62) / .62); T.place(h.pos, h.quat, this.size); T.set(t, open, -1, ease(t / .45)); G.env.farScene.visible = open > .3; G.env.exposure = mix(1, this.keep.exposure, open);
    const left = Math.ceil(TUNNEL - t); this.write(left > 0 ? `Austritt in ${left}` : ''); G.audio.setLoop('hyperspace', ease(t / .3));
  }

  /** Patches of light run along the walls, and as lamps over the hull. */
  lights(dt) {
    const { game: G, tunnel: T, t } = this, P = G.player, L = P.cls.length, h = this.muster.homes.get(P), pool = G.fx.light, R = L * .20 + 26;
    for (let i = 0; i < BANDS; i++) {
      const l = this.lamp[i]; l.k += dt / (.62 + .13 * i); if (l.k >= 1) { l.k -= 1; l.a = (l.a * 7.13 + i) % 3.7 - .28; } const z = mix(1.5, -1.3, l.k) * L, on = Math.sin(l.k * Math.PI), x = Math.cos(l.a), y = Math.sin(l.a); T.band[i].set(l.a, z / T.size, on * 1.5, 0);
      a.copy(h.pos).addScaledVector(r, x * (R + P.cls.n[0] * 1.6)).addScaledVector(u, y * R + 8).addScaledVector(f, z); if (pool.slots[i]) pool.set(pool.slots[i], a, c.set(0, 0, 0), G.time, 1, on * R * R * 17, .55, .78, 1, 2, false);
    }
    G.sun.intensity = 1.5 + .4 * Math.sin(t * 13) * Math.sin(t * 7.7);
  }

  exit() {
    const { game: G, muster: M } = this, P = G.player; this.restore(); f.set(0, 0, -1).applyQuaternion(P.body.quat); G.timeScale = 1; M.exit(); this.t = TUNNEL;
    G.audio.setLoop('hyperspace', 0); G.audio.play('jump_in', { own: true }); this.shake = 1; this.write(''); G.jump.time = G.world.time - BLINK - .015; G.jump.arrive({ pos: P.pos, dir: P.forward(f), length: P.cls.length, ride: P }); G.jump.time = G.world.time;
  }

  /** Light and map as they were. */
  restore() {
    const { game: G, keep: K } = this, { env, sun, scene } = G; if (!K.dir) return; env.sunDir.copy(K.dir); sun.color.copy(K.color); sun.intensity = K.power; scene.environment = K.environment; scene.environmentIntensity = K.ambient; env.exposure = K.exposure; env.group.visible = env.farScene.visible = true; G.noSun = false; G.fx.light.clear(); G.shadow.renew();
    if (G.world) { G.world.hulks = K.hulks; for (const s of K.hulks || []) this.show(s); } this.keep = {};
  }

  reveal() { this.game.ui.node.classList.remove('is-arriving'); }

  end() {
    if (!this.on) return; const { game: G } = this; this.on = this.film = false; if (this.calm && this.keep.exposure !== undefined) { G.env.exposure = this.keep.exposure; this.keep = {}; } this.calm = 0; this.restore(); if (G.timeScale === 0) G.timeScale = 1; this.reveal(); G.ui.node.classList.remove('is-waiting'); this.write(''); if (this.tunnel) this.tunnel.mesh.visible = false; G.audio.setLoop('hyperspace', 0); this.muster = null;
  }
  clear() { if (this.on) { this.muster.finish(); this.end(); } this.go = false; if (this.out) { this.out = null; this.reveal(); } }

  // --- the way out: from free flight after a victory the fleet jumps away, then the menu or the chart of the campaign follows -----------
  depart() {
    const { game: G } = this, P = G.player, C = G.camera; if (CALM()) { this.gone(); return; } const l = G.world.ships.filter((s) => !s.side && !s.fixed && s !== P).sort((x, y) => x.cls.length - y.cls.length), gap = Math.min(.42, 2.1 / (l.length + 1));
    this.out = { t: 0, list: [...l, P].map((s, i) => ({ s, at: s === P ? Math.max(1, .65 + i * gap) : .3 + i * gap, stage: 0 })), pos: C.position.clone().sub(P.pos), quat: C.quaternion.clone(), fov: C.fov, at: P.pos.clone(), dir: V().copy(P.forward(f)), up: V().copy(UP).applyQuaternion(P.body.quat), vel: P.vel.clone(), side: this.vantage(P, P.cls.length) };
    G.timeScale = 1; G.input.fire = G.input.zoom = false; G.ui.node.classList.add('is-arriving'); this.clock = this.shake = 0; for (const s of G.world.ships) s.holdFire = true;
  }
  /** A place beside the ship and a little above, on the side of the sun, with nothing in between. */
  vantage(P, L) {
    const { game: G } = this, W = G.world, D = L * 1.5 + 45, best = V(); let top = -1e9; P.forward(f); u.set(0, 1, 0).applyQuaternion(P.body.quat); r.crossVectors(f, u); const lit = G.env.sunDir ? Math.sign(G.env.sunDir.dot(r)) || 1 : 1;
    for (const [deg, up, plus] of [[62, .30, 1], [-62, .30, .55], [40, .36, .5], [-40, .36, .3], [62, .75, .3], [-62, .75, .1], [100, .3, 0], [-100, .3, 0]]) {
      const w = deg * Math.PI / 180 * lit; a.copy(f).multiplyScalar(-Math.cos(w)).addScaledVector(r, Math.sin(w)).addScaledVector(u, up).setLength(D); let room = 60;
      const near = (pos, R) => { c.copy(pos).sub(P.pos); const s = clamp(c.dot(a) / (D * D)); room = Math.min(room, c.addScaledVector(a, -s).length() - R); };
      for (const s of W.ships) if (s !== P) near(s.pos, s.radius); for (const x of W.asteroids) if (x.alive) near(x.pos, x.r); const v = Math.min(room, 60) / 60 + plus * .5; if (v > top) { top = v; best.copy(a); }
    }
    return best;
  }
  leaving(dt) {
    const { game: G, out: O } = this, P = G.player; O.t += dt; O.at.addScaledVector(O.vel, dt); if (O.list.at(-1).stage < 2) O.vel.copy(P.vel).multiplyScalar(.9); else O.vel.multiplyScalar(Math.exp(-dt * 1.4)); P.trigger = false; P.input.throttle = 1;
    for (const k of O.list) {
      const { s } = k; if (k.stage > 1 || O.t < k.at || (s.dead && s !== P)) continue;
      if (!k.stage) { k.stage = 1; G.jump.depart({ pos: V().copy(s.pos).addScaledVector(s.vel, BLINK), dir: s.forward(V()), length: s.cls.length, vel: s.vel }); if (s !== P) G.audio.play('jump_out', { pos: s.pos }); }
      else if (O.t >= k.at + BLINK) { k.stage = 2; for (const x of G.world.craft) if (x.home === s) x.gone = true; if (s !== P) { G.removeShip(s); this.shake = Math.max(this.shake, .3); } else { G.audio.play('jump_out', { own: true }); this.shake = 1; const W = G.world, i = W.ships.indexOf(P); if (i >= 0) W.ships.splice(i, 1); this.hide(P); } }
    }
    const last = O.list.at(-1); if (O.t > last.at + BLINK + 1.3) this.gone();
  }
  /** After the frame: the menu throws the world away, and the rest of the frame still needs it. */
  gone() { const { game: G } = this, W = G.world, n = G.res?.won && G.res.mission?.next; if (this.left === W) return; this.left = W; queueMicrotask(() => { this.left = null; if (G.world !== W) return; if (n) n.run(); else G.quit(); }); }

  // --- picture --------------------------------------------------------------------------------------------
  hide(s) { this.seenBy(s, false); }
  show(s) { this.seenBy(s, true); }
  seenBy(s, on) { const { game: G } = this, v = G.views.get(s.hull); if (v) { for (const p of v.pieces.values()) p.group.visible = on; if (!on) v.debris.visible = false; else v.debris.visible = v.loose.length > 0; } if (!on) for (const p of G.plumes.get(s) || []) p.visible = false; }
  tear(s, pos, dir) { const { game: G } = this; G.jump.arrive({ pos, dir, length: s.cls.length, ride: s }); G.audio.play('jump_in', { pos: V().copy(pos) }); }
  arrived(s) { const { game: G } = this; if (!s.side) { this.shake = Math.max(this.shake || 0, .35); return; } if (!this.told) { this.told = true; G.ui.node.classList.remove('is-waiting'); G.ui.message('Feindverband springt ein', 'warn'); } }

  write(count) {
    const { game: G } = this; if (!this.line) { const d = document; this.line = d.createElement('div'); this.line.className = 'hb-arrival'; this.name = d.createElement('b'); this.count = d.createElement('span'); this.line.append(this.name, this.count); G.ui.node.append(this.line); }
    if (this.wrote === count) return; this.wrote = count; if (count) { this.name.textContent = MAPS[G.envId].name; this.count.textContent = count; } this.line.classList.toggle('is-on', !!count);
  }

  /** The spindle of a departure closes over the engines, but their light is drawn on top of it. */
  dim(s, t) { const k = 1 - ease((t - .25) / .5), v = this.game.views.get(s.hull); if (v) v.uniforms.uThrottle.value *= k; for (const p of this.game.plumes.get(s) || []) { p.throttle *= k; if (k <= 0) p.visible = false; } }

  present(dt) {
    if (this.out) for (const k of this.out.list) if (k.stage === 1) this.dim(k.s, this.out.t - k.at);
    const M = this.game.mission; if (M?.leaving?.length) for (const k of M.leaving) if (k.stage) this.dim(k.ship, M.time - k.t + BLINK);
    if (!this.on || this.calm) return; const { game: G } = this, { tunnel: T } = this; if (G.timeScale === 0) { this.lights(G.state === 'battle' ? this.dt : 0); return; } const b1 = this.muster.x; if (T.mesh.visible) { T.place(G.player.pos, G.player.body.quat, this.size); T.set(TUNNEL + b1, 1, b1, 1); }
  }

  /** The tunnel has a clock of its own that ends where the battle goes on, so that engines and lamps flicker while the simulation stands. */
  camera(C) {
    if (this.out) return this.watch(C);
    if (!this.on || this.calm || !this.film || this.asking) return false; const { game: G } = this, P = G.player, L = P.cls.length, M = this.muster;
    this.asking = true; G.cameraFrame(0); this.asking = false; eye2.copy(C.position); q2.copy(C.quaternion); const fov2 = 55;      // where the battle wants it
    q.copy(M.homes.get(P).quat); f.set(0, 0, -1).applyQuaternion(q); u.set(0, 1, 0).applyQuaternion(q); r.set(1, 0, 0).applyQuaternion(q); const p = P.pos, D = L * 1.06 + 22; let fov, blend = 0, sh;
    if (G.timeScale === 0) {
      const t = this.t, k = ease(t / TUNNEL), rush = clamp((t - TUNNEL + .5) / .5) ** 2, n = clamp(C.aspect, .4, 1); G.time = G.world.time - (TUNNEL - t);
      eye.copy(M.homes.get(P).pos).addScaledVector(f, -D * mix(1.18 + (1 - n) * .7, .92, k)).addScaledVector(u, D * mix(.40, .24, k)).addScaledVector(r, D * mix(.42 * n * n, .06, k)); aim.copy(M.homes.get(P).pos).addScaledVector(f, L * 1.6).addScaledVector(u, L * .02); fov = mix(mix(52, 60, k), 82, rush); sh = .10 + .5 * rush;
    } else {
      const x = M.x, lag = Math.exp(-x / .16) - Math.exp(-x / .5), wide = ease((x - .5) / 1.3) * this.wide(), back = D * (.92 - .75 * lag) + wide; blend = ease((x - M.until + 1.0) / 1.0);
      eye.copy(p).addScaledVector(f, -back).addScaledVector(u, D * .24 + wide * .20).addScaledVector(r, D * .06 * (1 - blend)); aim.copy(p).addScaledVector(f, L * 1.6 + wide * .6).addScaledVector(u, L * .02 - wide * .02); fov = mix(58, 82, Math.exp(-x / .28)); sh = (this.shake || 0) ** 2 * 1.6; this.shake = (this.shake || 0) * Math.exp(-this.dt * 2.6);
    }
    C.up.copy(UP); C.position.copy(eye); m4.lookAt(eye, aim, u); C.quaternion.setFromRotationMatrix(m4); this.tremble(C, sh);
    if (blend > 0) { C.position.lerp(eye2, blend); C.quaternion.slerp(q2, blend); fov = mix(fov, fov2, blend); } C.fov = fov; C.near = clamp(D * .02, .8, 4); return true;
  }

  /** The camera stays behind and looks after the fleet. */
  watch(C) {
    const { game: G, out: O } = this, L = G.player.cls.length, k = ease(O.t / 1.2), x = O.t - O.list.at(-1).at - BLINK; u.copy(O.up); f.copy(O.dir); r.crossVectors(f, u);
    b.copy(O.side); const d = mix(O.pos.length(), b.length(), k); eye.copy(O.pos).lerp(b, k).setLength(d).add(O.at); aim.copy(O.at).addScaledVector(f, L * mix(.25, .8, ease((x + .3) / .5))); m4.lookAt(eye, aim, u);
    C.position.copy(eye); C.quaternion.copy(O.quat).slerp(q2.setFromRotationMatrix(m4), k); C.fov = mix(O.fov, 52, k) + (x > 0 ? 5 * Math.exp(-x * 4) : 0); C.near = 1; this.tremble(C, this.shake ** 2 * 1.6); this.shake *= Math.exp(-this.dt * 2.6); return true;
  }
  tremble(C, sh) { const s = this.game.ui.settings.shake * sh, t = this.clock; C.quaternion.multiply(q.setFromEuler(E.set((Math.sin(t * 47) + Math.sin(t * 29.3)) * s * .0045, (Math.sin(t * 41 + 2) + Math.sin(t * 33.7)) * s * .0045, Math.sin(t * 37 + 4) * s * .006))); }

  /** How far to fall back until the escorts to the left and right fit in. */
  wide() {
    if (this.widthOf === this.muster) return this.width; const { muster: M, game: G } = this, P = M.homes.get(G.player), t = .55 * Math.max(1, G.camera.aspect) * .62, L = G.player.cls.length; let w = 0;
    for (const s of M.fleet.slice(1)) { a.copy(M.homes.get(s).pos).sub(P.pos); if (Math.abs(a.dot(r)) > 1.1 * (L * 2.3 + 112 + a.dot(f))) continue; w = Math.max(w, Math.abs(a.dot(r)) / t - a.dot(f) - L - 22); } this.widthOf = M; return this.width = clamp(w, L * .25, L * 1.2 + 90);
  }
}
const E = new THREE.Euler();
