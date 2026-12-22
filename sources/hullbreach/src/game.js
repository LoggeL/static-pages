import * as THREE from 'three';
import { clamp, rng, TAU } from './math.js';
import { AudioSystem } from './audio.js';
import { Input } from './input.js';
import { MAPS, MAP_ORDER } from './maps.js';
import { briefOf, planBattle } from './battle.js';
import { FEATURES } from './features/index.js';
import { createEnvironment } from './render/environment.js';
import { FX } from './render/fx.js';
import { HullView, LOD, prepareClass } from './render/hullview.js';
import { shared } from './render/material.js';
import { JumpFX } from './render/jump.js';
import { Pipeline } from './render/pipeline.js';
import { Props } from './render/props.js';
import { MIN_SCALE, QUALITY } from './render/quality.js';
import { levelAfter, levelFor, ScaleControl } from './render/scale.js';
import { SunShadow } from './render/shadow.js';
import { ShieldView } from './render/shieldview.js';
import { CLASSES, ORDER, ROOM_NAMES } from './ship/classes.js';
import { buildClass, DIRS, SPECIAL } from './ship/generate.js';
import { Hull } from './ship/hull.js';
import { Captain, steer } from './sim/ai.js';
import { LANCE } from './ship/turrets.js';
import { CRAFT } from './sim/craft.js';
import { SIDES } from './sim/shield.js';
import { StationCaptain } from './sim/station.js';
import { Gadgets } from './sim/gadgets.js';
import { lead, WEAPONS } from './sim/weapons.js';
import { World } from './sim/world.js';
import { UI } from './ui/index.js';
import { Walk } from './walk.js';

const V = () => new THREE.Vector3();
const a = V(), b = V(), c = V(), d = V(), e = V(), v2 = V(), q = new THREE.Quaternion(), O = V(), UP = new THREE.Vector3(0, 1, 0), m4 = new THREE.Matrix4(), S1 = new THREE.Vector3(1, 1, 1);
const ORDERS = { attack: 'Angriff', defend: 'Geleit', return: 'Rückkehr' };
const GROUP_NAMES = { beam: 'Strahlenlanze', heavy: 'Hauptbatterie', rail: 'Railguns', cannon: 'Geschütze', pdc: 'Nahbereich' };
const tick = () => new Promise((r) => setTimeout(r, 0));

export class Game {
  constructor(root) {
    this.root = root; const R = this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false }); R.outputColorSpace = THREE.LinearSRGBColorSpace; R.toneMapping = THREE.NoToneMapping;
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; R.info.autoReset = false; root.append(R.domElement);
    // Per-piece values are the same at all three corners. With the usual convention Metal rewrites the indices of every range it has not drawn before, which stops the picture for 20 to several 100 ms whenever a hull comes into view.
    { const e = R.getContext().getExtension('WEBGL_provoking_vertex'); e?.provokingVertexWEBGL(e.FIRST_VERTEX_CONVENTION_WEBGL); }
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(55, 1, 1, 60000);
    this.sun = new THREE.DirectionalLight(0xffffff, 4); this.sun.castShadow = true; this.sun.shadow.bias = -.00035; this.scene.add(this.sun, this.sun.target); this.shadow = new SunShadow(this.sun);
    this.audio = new AudioSystem(); this.input = new Input(R.domElement); this.input.onUnlock = () => { if (this.state === 'battle' && !this.ui.damageOpen && !this.overlay && !this.unlocking) this.pause(); this.unlocking = false; };
    this.views = new Map(); this.state = 'boot'; this.pace = new ScaleControl(); this.fps = 60; this.shake = 0; this.hurt = 0; this.shakeV = V();
    this.ui = new UI(root, { classes: CLASSES, order: ORDER, roomNames: ROOM_NAMES, maps: MAPS, mapOrder: MAP_ORDER, on: {
      selectShip: (id) => this.showcase(id), cutaway: (t) => { this.cut = t; }, start: (o) => this.start(o), resume: () => this.resume(), quit: () => this.quit(), again: () => this.start(this.last), stay: () => this.stay(), leave: () => (this.free ? this.conclude() : this.quit()), begin: () => this.begin(),
      setting: (k, v) => this.setting(k, v), room: (id, act) => { const r = this.player?.comp.rooms[id]; if (r && act === 'vent' && !r.lost && r.type !== 'hangar') { r.vent = !r.vent; this.ui.message(r.vent ? `${r.name} wird entlüftet` : `${r.name} wieder verschlossen`, 'info'); } },
      damageView: (open) => { if (open) { this.unlocking = this.input.locked; this.input.fire = false; } else if (this.state === 'battle') this.input.lock(); },
    } });
    this.audio.setVolume(this.ui.settings.volume); this.overlay = null; this.features = FEATURES.map((F) => new F(this));
    for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => this.audio.unlock(), { once: false, passive: true });
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'battle') this.pause(); });
  }

  get quality() { return this.ui.settings.quality; }
  setting(k, v) { if (k === 'volume') this.audio.setVolume(v); if (k === 'quality') this.applyQuality(); if (k === 'dynamic') { this.pace.reset(); this.pipeline?.setScale(1); } if (k === 'auto' && v === 1 && this.state === 'menu') this.guess(); }
  applyQuality() { const q = this.quality; this.pipeline?.setQuality(q); this.shadow.setLevel(QUALITY[q].shadow); this.pace.min = MIN_SCALE / QUALITY[q].scale; this.pace.reset(); this.pipeline?.setScale(1); this.resize(); }
  resize() { const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, QUALITY[this.quality].ratio); this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false); this.pipeline?.setSize(w, h, pr); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.w = w; this.h = h; }

  async boot() {
    this.ui.showLoading(.1, 'Werft wird hochgefahren'); await tick();
    this.pipeline = new Pipeline(this.renderer, { quality: this.quality }); this.fx = new FX(this.scene, { quality: this.quality }); this.fxQ = this.quality; this.applyQuality(); this.ui.showLoading(.35, 'Geschütze und Jäger'); await tick();
    this.props = new Props(this.scene); this.jump = new JumpFX(this.scene); this.ui.showLoading(.6, 'Sternenkarte'); await tick();
    this.setEnv('orbit'); this.ui.showLoading(.85, 'Schiff'); await tick();
    this.enterMenu(); if (this.ui.settings.auto === 1) this.guess(); this.lastT = performance.now(); this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
  }

  /** Automatic quality: time a few pictures of the menu at the highest level and pick from that. auto is 1 before and 2 after, so it happens once. */
  guess() {
    const S = this.ui.settings, gl = this.renderer.getContext(), px = new Uint8Array(4), t = []; if (S.quality !== 2) this.ui.setting('quality', 2);
    for (let i = 0; i < 9; i++) { const t0 = performance.now(); this.menuFrame(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i < 3) continue; t.push(performance.now() - t0); if (t.at(-1) > 120) break; }      // the first ones compile shaders
    this.guessed = Math.min(...t); const q = levelFor(this.guessed); if (q !== S.quality) this.ui.setting('quality', q); this.ui.setting('auto', 2);
  }

  /** After a battle: one level down if even the smallest picture was too slow. Only while the player leaves the choice to the game. */
  judge() { const S = this.ui.settings; if (!S.auto || !this.world) return; const q = levelAfter(S.quality, this.pace.starved, this.time); if (q !== S.quality) this.ui.setting('quality', q); }

  setEnv(id) {
    if (this.envId === id && !this.envUsed && this.envQ === this.quality) return; if (this.env) { this.scene.remove(this.env.group); this.env.dispose(); }
    this.env = createEnvironment(this.renderer, id, { quality: this.quality }); this.envId = id; this.envQ = this.quality; this.envUsed = false; this.scene.add(this.env.group); this.scene.environment = this.env.envMap; this.scene.environmentIntensity = this.env.envIntensity * 1.6;
    this.sun.color.copy(this.env.sunColor); this.sun.intensity = this.env.sunIntensity; this.fx.setSun(this.env.sunDir, this.env.sunColor, this.env.sunIntensity);
  }

  // --- ship selection ----------------------------------------------------------------------------
  enterMenu() { this.state = 'menu'; this.input.setActive(false); this.cut ??= .6; this.yaw = 2.25; this.pitch = .16; this.dist = 1; this.menuT = 0; this.ui.showMenu(); this.audio.setLoop('music', .8); for (const l of ['engine', 'reactor', 'vent', 'fire', 'alarm', 'wind', 'music_tension']) this.audio.setLoop(l, 0); }

  showcase(id) {
    if (this.state !== 'menu') return; this.clearViews(); const cls = buildClass(id), hull = new Hull(cls, 0, 1), view = new HullView(this.renderer, this.scene, hull); view.build(0); view.setPose(0, 0, 0, 0, q.identity());
    view.uniforms.uThrottle.value = .35; this.views.set(hull, view); const over = Math.max(0, ...cls.mounts.map((m) => (m.type === 'beam' ? cls.zMin - m.pos[2] + LANCE : 0))); this.show = { cls, hull, view, over, open: false };
    const cnt = {}; for (const m of cls.mounts) cnt[m.type] = (cnt[m.type] || 0) + 1; const weapons = ['beam', 'heavy', 'rail', 'cannon', 'pdc'].filter((t) => cnt[t]).map((t) => [cnt[t], WEAPONS[t].name]);
    if (cls.missiles.length) weapons.push([cls.missiles.length, 'Lenkwaffenschächte']); if (cls.tubes.length) weapons.push([cls.tubes.length, 'Torpedorohre']);
    this.ui.setShipInfo({ mass: Math.round(cls.totalMass / 1000), crew: cls.spec.crew, accel: cls.spec.accel, rooms: cls.rooms.length, cells: cls.cells.length, tris: cls.geo.tris + cls.geoIn.tris, weapons, fighters: cls.spec.fighters || 0 });
    const seen = {}; this.show.labels = cls.rooms.filter((r) => { const main = SPECIAL.has(r.type) || ['mess', 'medbay', 'crew', 'cargo', 'life'].includes(r.type) && r.centre[0] > 0 && r.centre[0] < 9; if (!main || seen[r.type]) return false; seen[r.type] = 1; return true; });
  }

  menuFrame(dt) {
    const i = this.input.take(dt), s = this.show; if (!s) return; this.menuT += dt; if (this.input.drag) { this.yaw -= i.dx * .005; this.pitch = clamp(this.pitch + i.dy * .004, -.7, 1.1); this.idle = 0; } else if ((this.idle = (this.idle || 0) + dt) > 4) this.yaw += Math.sin(this.menuT * .11) * dt * .045;
    this.dist = clamp(this.dist * (1 + i.wheel * .06), .28, 1.8);
    const { cls, view } = s, half = cls.n[0] * 2, open = this.cut > .02; if (open && !s.open) { s.open = true; view.allInterior = true; view.build(0); }
    view.uniforms.uCutMode.value = open ? 1 : 0; view.uniforms.uCut.value.set(1, 0, 0, half + .5 - this.cut * (half + .5) * 1.02 + .3);
    const asp = Math.min(1.5, this.w / this.h), R = (cls.length + s.over) * (1.42 - .22 * asp + Math.max(0, 1.5 - asp) * .75) * this.dist; this.camera.near = 1; this.camera.fov = 38; this.camera.updateProjectionMatrix();
    this.camera.position.set(Math.sin(this.yaw) * Math.cos(this.pitch) * R, Math.sin(this.pitch) * R, Math.cos(this.yaw) * Math.cos(this.pitch) * R); const sh = cls.length * .055 * clamp((this.w - 900) / 700); this.camera.position.z -= s.over / 2; this.camera.lookAt(Math.cos(this.yaw) * sh, -cls.length * .015, -Math.sin(this.yaw) * sh - s.over / 2); this.camera.updateMatrixWorld();
    const P = this.props; this.shadow.aim(this.env.sunDir, ZERO, cls.length * .58); P.begin(this.sight());
    for (const m of cls.mounts) if (!open || m.pos[0] < view.uniforms.uCut.value.w + 1) P.turretAt(m.type, m4.makeTranslation(m.pos[0], m.pos[1], m.pos[2]).multiply(m.up < 0 ? FLIP : ID), m.pos[2] > cls.zMin + cls.length * .55 && m.type !== 'pdc' ? Math.PI : 0, .05, 0, 1, 0);
    this.parked({ cls, body: { origin: O.set(0, 0, 0), quat: q.identity() }, side: 0, stock: cls.spec.fighters || 0 }); P.end();
    this.time = this.menuT; shared.uTime.value = this.menuT;
    if (this.cut > .3 && this.idleLabels !== this.w) { const list = []; for (const r of s.labels) { a.set(...r.centre); if (r.type === 'hangar') a.x = r.centre[0]; b.copy(a).project(this.camera); list.push({ id: r.id, text: ROOM_NAMES[r.type], x: (b.x * .5 + .5) * this.w, y: (-b.y * .5 + .5) * this.h, visible: b.z < 1 && a.x < view.uniforms.uCut.value.w + 6 }); } this.ui.setLabels(list); } else this.ui.setLabels([]);
    this.renderFrame(dt);
  }

  // --- battle --------------------------------------------------------------------------------------
  clearViews() { this.closeOverlay(false); for (const f of this.features) f.clear?.(); this.jump?.clear(); for (const v of this.views.values()) v.dispose(); this.views.clear(); for (const v of this.shells?.values() || []) v.dispose(); this.shells = new Map(); this.props?.clear(); this.fx?.clear(); for (const p of this.plumes?.values() || []) for (const x of p) x.dispose(); this.plumes = new Map(); this.show = null; }

  async start(o) {
    if (this.state === 'loading') return; this.judge(); this.state = 'loading'; this.last = o; this.free = false; this.res = null; this.ui.brief = briefOf(o); this.ui.showLoading(.05, 'Karte wird berechnet'); await tick(); await tick(); this.clearViews(); if (this.fxQ !== this.quality) { this.fx.dispose(); this.fx = new FX(this.scene, { quality: this.quality }); this.fxQ = this.quality; } this.setEnv(o.map); this.envUsed = true;
    const seed = o.seed || (Date.now() & 0xffff) + 1, r = rng(seed), env = this.env, plan = this.plan = planBattle(o, env, r);
    const W = this.world = new World({ seed, fx: this.fx, onEvent: (n, x) => this.event(n, x), onPieces: (hull, slots) => { const v = this.views.get(hull); for (const s of slots) v.build(s); } }); W.asteroids = env.asteroids; W.env = env; new Gadgets(W);
    const { friends, foes, stations } = plan, total = friends.length + foes.length + stations.length; let k = 0; this.score = null;
    for (const id of plan.reserve) { this.ui.showLoading(.1, 'Verstärkung'); await tick(); prepareClass(this.renderer, buildClass(id)); }
    for (const [side, list] of [[0, friends], [1, foes]]) {
      const sp = side ? env.spawn.foe : env.spawn.friend; a.copy(sp.dir).cross(UP).normalize(); m4.lookAt(O.set(0, 0, 0), sp.dir, UP); q.setFromRotationMatrix(m4);
      for (let i = 0; i < list.length; i++) {
        const x = list[i]; this.ui.showLoading(.15 + .7 * k++ / total, `${CLASSES[x.classId].kind} ${x.name}`); await tick();
        const off = i === 0 ? 0 : (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 430, line = b.copy(sp.pos).addScaledVector(a, off).addScaledVector(UP, i ? (r() - .5) * 260 : 0).addScaledVector(sp.dir, i ? -r() * 260 : 60);
        this.spawnShip({ side, quat: q, vel: c.copy(sp.dir).multiplyScalar(40), seed: seed + i * 7 + side * 31, ...x, pos: x.pos || line });
      }
    }
    for (const x of stations) { this.ui.showLoading(.15 + .7 * k++ / total, `Station ${x.name}`); await tick(); this.spawnShip({ seed: seed + 400 + k, ...x }); }
    for (const w of env.wrecks) { this.ui.showLoading(.88, 'Wracks'); await tick(); this.wreck(w); }
    this.ui.showLoading(.95, 'Gefechtsstationen besetzt'); await tick();
    this.player = W.ships[0]; this.take(this.player); this.score = { foesMax: 0, friendsMax: 0, kills: 0 }; for (const s of W.ships) this.count(s); this.ruleT = 0; this.craft = null; this.walk = null; this.mode = 'ship'; this.camMode = 0; this.yaw = Math.atan2(-env.spawn.friend.dir.x, -env.spawn.friend.dir.z); this.pitch = -.08; this.dist = 1.15; this.endT = null; this.acc = 0; this.hurt = 0; this.shake = 0; this.roomView = null; this.planT = 0; this.alarmT = 0; this.msg = {};
    this.player.target = W.nearestFoe(this.player, 1e6); this.simTime = 0; this.time = 0; for (const f of this.features) f.start?.(o, plan);
    // draw a few frames behind the loading screen so that no shader or texture is prepared in the middle of the action
    this.warm(true); for (let i = 0; i < 4; i++) { if (i === 2) this.warm(false); W.step(1 / 60); this.cameraFrame(1 / 60); this.present(1 / 60); this.renderFrame(1 / 60); await tick(); }
    this.renderer.getContext().finish?.(); this.volley = null; this.state = 'ready'; if (o.now) this.begin(); else this.ui.showReady();
  }

  /** Leave the briefing. The click that ends it also lets the browser capture the mouse. */
  begin() {
    if (this.state !== 'ready') return; this.pace.reset(); this.lastT = performance.now(); this.state = 'battle'; this.ui.showBattle(); this.input.setActive(true); this.input.lock(); this.audio.setPaused(false); this.ui.message('Gefechtsalarm. Alle Schotten geschlossen.', 'info'); for (const f of this.features) f.begin?.();
  }

  /** Show everything once that normally appears only later: opened interiors, every prop, every effect. */
  warm(on) {
    const { fx, props: P } = this, p = a.copy(this.player.pos).addScaledVector(this.env.spawn.friend.dir, 700).clone(), z = new THREE.Vector3(), n = new THREE.Vector3(0, 1, 0), seen = new Set();
    for (const [h, v] of this.views) if (!seen.has(h.cls)) { seen.add(h.cls); v.allInterior = on; v.build(0); }
    this.warming = on; if (on) this.jump.arrive({ pos: p, dir: n, length: 80 }); else this.jump.clear(); for (const f of this.features) f.warm?.(on); if (!on) { fx.clear(); return; }
    for (const k of ['he', 'internal', 'missile', 'torpedo', 'reactor']) fx.explosion(p, z, 6, k); for (const k of ['kinetic', 'rail', 'pdc']) fx.impact(p, n, z, 1, k); for (const k of ['cannon', 'heavy', 'rail', 'pdc']) fx.muzzle(p, n, z, 1, k);
    fx.vent(p, n, z, 1, .05); fx.fire(p, z, 2, .05); fx.rcs(p, n, z, 1, .05); fx.trail(p, z, 'missile', .05); fx.trail(p, z, 'torpedo', .05); fx.shards(p, z, 20, 5, 4); fx.dust(p, z, 4); void P;
  }

  addView(hull) { const v = new HullView(this.renderer, this.scene, hull); v.build(0); this.views.set(hull, v); return v; }

  count(s) { if (!s.noncombat) this.score[s.side ? 'foesMax' : 'friendsMax']++; }

  /** Put a ship or station into the world, at the start or in the middle of a battle. { classId, side, pos, quat, name, skill, vel, seed } */
  spawnShip(o) {
    const W = this.world, s = W.addShip({ skill: .6, seed: W.nextId * 13 + 5, ...o }); if (o.vel) s.vel.copy(o.vel); this.addView(s.hull); this.shells.set(s, new ShieldView(this.scene, s)); W.captains.push(new (s.fixed ? StationCaptain : Captain)(s));
    if (this.score && this.state !== 'loading') this.count(s); return s;
  }

  /** Take a ship out of the world without a trace, for example when it jumps away. */
  removeShip(s) {
    const W = this.world, drop = (l, x) => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); }; s.dead = s.gone = s.left = true; drop(W.ships, s); for (const B of s.hull.bodies) drop(W.bodies, B); W.captains = W.captains.filter((c) => c.ship !== s); W.blasts = W.blasts.filter((k) => k.body?.hull !== s.hull);   // charges still ticking would go off inside whatever comes to this place next
    this.views.get(s.hull)?.dispose(); this.views.delete(s.hull); this.shells.get(s)?.dispose(); this.shells.delete(s); for (const p of this.plumes.get(s) || []) p.dispose(); this.plumes.delete(s);
  }

  /** An own screen on top of the battle that needs the mouse, for example the tactical map. The battle goes on. */
  openOverlay(name) { if (this.state !== 'battle' || this.overlay) return false; if (this.ui.damageOpen) this.ui.toggleDamage(false); this.overlay = name; this.unlocking = this.input.locked; this.input.fire = false; this.input.unlock(); this.ui.setOverlay(name); return true; }
  closeOverlay(lock = true) { if (!this.overlay) return; this.overlay = null; this.timeScale = 1; this.covered = false; this.ui.setOverlay(null); if (lock && this.state === 'battle') this.input.lock(); }

  /** A dead hulk that drifts across the map from the start. */
  wreck(w) {
    const W = this.world, s = W.addShip({ classId: w.classId, side: 1, pos: w.pos, quat: w.quat, name: 'Wrack', seed: w.seed }); s.dead = s.gone = s.hulk = true; s.deadAt = -999; s.power = 0; this.addView(s.hull); const r = rng(w.seed), fx = W.fx; W.fx = new Proxy({}, { get: () => () => {} }); const ev = W.onEvent; W.onEvent = null;
    for (let i = 0; i < 9; i++) { const l = s.body.surface, k = l[Math.floor(r() * l.length)]; s.hull.localCentre(k, LC); a.set(LC[0], LC[1], LC[2]); W.wound(s.body, s.body.toWorld(a, b).clone(), 7 + r() * 9, 520, 0, 20); } s.body.structDirty = true; W.structure(s.body);
    for (const c of s.cls.cells) if (s.hull.gone[c]) s.hull.state[c * 20 + 1] = .01; for (const p of s.comp.rooms) { p.p = 0; p.crew = 0; } s.hull.hot.length = 0; for (let i = 1; i < s.hull.dmg.length; i += 2) s.hull.dmg[i] = 0; s.body.omega.set((r() - .5) * .03, (r() - .5) * .03, (r() - .5) * .03); W.fx = fx; W.onEvent = ev; W.ships.pop(); (W.hulks ||= []).push(s);
  }

  take(ship) { if (this.player) this.player.player = this.player.mine = false; this.player = ship; ship.player = ship.mine = true;   // `player`: steered by hand right now, `mine`: the flagship, also while its captain steers
    ship.shield.even(); ship.shield.focus = -1; ship.manual = ship.groups[0]; ship.input.throttle = Math.max(.4, ship.input.throttle); this.roomView = null; ship.input.boost = false; ship.input.strafe = 0; }

  pause() { if (this.state !== 'battle') return; this.state = 'pause'; this.input.setActive(false); this.audio.setPaused(true); this.ui.showPause(this.free); }
  resume() { if (this.state !== 'pause') return; this.state = 'battle'; this.ui.showBattle(); this.input.setActive(true); this.input.lock(); this.audio.setPaused(false); }
  /** Fly on after the result: nothing is decided any more. The way back to the result is the pause menu, or the loss of the ship. */
  stay() {
    if (this.state !== 'end' || !this.res?.stay) return; this.free = true; this.endT = null; this.state = 'battle'; this.lastT = performance.now(); this.ui.showBattle(); this.input.setActive(true); this.input.lock();
    this.ui.message('Freier Flug. Mit Esc kommst du zurück zum Ergebnis.', 'info'); this.ui.message('Mit der Eingabetaste springt dein Verband ab.', 'info');
  }
  conclude(fr = 0) {
    const P = this.player, st = P.stats; this.closeOverlay(false); this.state = 'end'; this.audio.setPaused(false); this.input.setActive(false); for (const l of ['alarm', 'vent', 'wind']) this.audio.setLoop(l, 0);
    if (!this.res) { this.res = { won: this.won, time: this.world.time, kills: this.score.kills, losses: this.score.friendsMax - fr, hits: st.hits, shots: st.shots, crewLost: P.crewMax - P.comp.crew(), breaches: st.breaches, damage: st.damage, ship: P.classId }; for (const f of this.features) f.end?.(this.res); }
    this.res.stay = !P.dead && !P.side; this.ui.showEnd(this.res);
  }
  quit() { this.judge(); this.world = null; if (this.env.dust) this.env.dust.visible = true; this.audio.setPaused(false); this.clearViews(); this.setEnv(this.envId); this.enterMenu(); }

  event(n, x) {
    if (this.state !== 'loading' && this.state !== 'ready') for (const f of this.features) f.event?.(n, x);
    const P = this.player, au = this.audio, own = (s) => s && s === P; if (this.state === 'loading' || this.state === 'ready') return; const shell = x.ship && this.shells.get(x.ship), T = this.world.time;
    const say = (k, text, lvl, gap = 4) => { if ((this.msg[k] ?? -99) + gap > this.world.time) return; this.msg[k] = this.world.time; this.ui.message(text, lvl); };
    switch (n) {
      case 'shot': { const t = x.type === 'gun' ? 'pdc' : x.type; if (t === 'pdc') { if ((this.pdcT || 0) > this.world.time) return; this.pdcT = this.world.time + .045; } au.play(t, { pos: x.pos, own: own(x.owner) || x.owner === this.craft }); if (own(x.owner) && (t === 'heavy' || t === 'rail')) this.shake = Math.min(1, this.shake + (t === 'heavy' ? .16 : .1)); break; }
      case 'launch': au.play(x.kind, { pos: x.pos, own: own(x.owner) }); if (own(x.owner) || x.owner === this.craft) this.track(x.m); break;
      case 'shield': shell?.hit(x.hit, clamp(x.power / 420, .02, 1.2), this.time); if (x.kind !== 'pdc' && x.kind !== 'gun') { au.play('shield', { pos: x.ship.pos, own: own(x.ship), gain: clamp(x.power / 200, .4, 1) }); if (own(x.ship)) { this.shake = Math.min(1, this.shake + x.power / 2600); const h = x.hit, e = x.ship.shield.axes; this.damageDir(x.ship.body.toWorld(V(h.x * e.x, h.y * e.y, h.z * e.z), V()), clamp(x.power / 700, .1, .6)); } } break;
      case 'shieldDown': shell?.collapse(x.side, this.time); au.play('shield_down', { pos: x.ship.pos, own: own(x.ship) }); if (own(x.ship)) this.ui.message(`Schild ${SIDES[x.side]} gebrochen`, 'crit'); else if (x.ship === P.target) say(`sd${x.side}`, `${x.ship.name}: Schild ${SIDES[x.side]} offen`, 'good'); break;
      case 'shieldUp': shell?.restore(x.side, this.time); if (own(x.ship)) this.ui.message(`Schild ${SIDES[x.side]} steht wieder`, 'info'); break;
      case 'strike': this.outcome(x.m, x.shield ? 'shield' : x.ship ? 'hit' : 'miss', x.ship); break;
      case 'intercept': this.outcome(x.m, 'shot', null); break;
      case 'craft': au.play('launch', { pos: x.craft.pos, own: own(x.craft.home) }); if (this.wantCraft && own(x.craft.home)) { this.wantCraft = false; this.fly(x.craft); } break;
      case 'hit': if (own(x.ship)) { au.play(x.power > 130 ? 'impact_big' : 'impact_small', { own: true, pos: x.pos, gain: clamp(x.power / 250, .3, 1) }); if (x.inside) au.play('internal', { own: true }); this.shake = Math.min(1.4, this.shake + x.power / 700); this.hurt = Math.min(1, this.hurt + x.power / 900); this.damageDir(x.pos, clamp(x.power / 300, .2, 1)); } break;
      case 'tick': if (own(x.ship)) { au.play('impact_small', { own: true, pos: x.pos, gain: .25 }); this.damageDir(x.pos, .12); } break;
      case 'explosion': if (x.r > 3.5) au.play(x.r > 11 ? 'explosion_big' : 'explosion', { pos: x.pos }); { const D = x.pos.distanceTo(this.camera.position); this.shake = Math.min(1.6, this.shake + x.r * 3 / (D + 60)); } break;
      case 'breach': if (own(x.ship)) { say('br', `Hüllenbruch: ${x.room.name}`, 'crit', 2.2); au.play('decompress', { own: true }); } break;
      case 'magazine': if (own(x.ship)) { this.ui.message('Magazin brennt', 'crit'); au.play('klaxon', { own: true }); } break;
      case 'reactor': if (own(x.ship)) { this.ui.message('Reaktorhülle versagt', 'crit'); au.play('reactor_alarm', { own: true }); } else if (x.ship.side) this.ui.message(`${x.ship.name}: Reaktor kritisch, Abstand halten`, 'warn'); break;
      case 'headless': if (own(x.ship)) { this.ui.message('Brücke und Gefechtszentrale zerstört. Das Notruder hält, solange der Rumpf über 35 % steht!', 'crit'); au.play('klaxon', { own: true }); } else if (x.ship.side) this.ui.message(`${x.ship.name}: Brücke und Gefechtszentrale zerstört`, 'good'); break;
      case 'dark': if (own(x.ship)) { this.ui.message(`Kein Strom. Läuft der Reaktor in ${x.t} s nicht wieder, ist das Schiff verloren!`, 'crit'); au.play('klaxon', { own: true }); } break;
      case 'turretLost': if (own(x.ship) && x.t.type !== 'pdc') say(`t${x.t.i}`, `${GROUP_NAMES[x.t.type]}: Turm verloren`, 'warn'); break;
      case 'snap': au.play('hull_break', { pos: x.ship.pos, own: own(x.ship) }); if (own(x.ship)) { this.ui.message('Rumpf bricht', 'crit'); this.shake = 1.6; } else if (!x.ship.hulk) this.ui.message(`${x.ship.name} bricht auseinander`, x.ship.side ? 'good' : 'warn'); break;
      case 'split': if (x.cells > 60) au.play('groan', { pos: x.pos, own: own(x.ship) }); break;
      case 'crash': if (own(x.a) || own(x.b)) { au.play('impact_big', { own: true, pos: x.pos }); this.shake = Math.min(1.6, this.shake + x.speed / 40); say('cr', 'Kollision', 'warn'); } break;
      case 'death': {
        const s = x.ship; if (s.side) { this.score.kills++; this.ui.message(`${s.kindName || s.cls.kind} ${s.name} ausgeschaltet`, 'good'); au.play('kill', { own: true }); } else this.ui.message(own(s) ? `${s.name} ist verloren` : `Verlust: ${s.cls.kind} ${s.name}`, 'crit');
        if (own(s) && this.mode !== 'fighter') this.toSpectate(); break;
      }
      case 'craftLost': if (x.craft === this.craft) { this.ui.message('Jäger verloren', 'crit'); this.leaveCraft(); } this.props.breakCraft(x.craft); au.play('explosion', { pos: x.craft.pos, gain: .6 }); if (x.craft.side) this.craftKills = (this.craftKills || 0) + 1; break;
      default:
    }
  }

  /** Follow own missiles so that the player learns what became of them. */
  track(m) {
    const T = this.world.time, name = m.target?.name || 'offenes Ziel';
    if (m.kind === 'torpedo') { m.mine = { name }; const t = m.target ? this.flightTime(m) : 0; this.ui.message(t ? `Torpedo auf ${name}, noch etwa ${Math.round(t)} s` : 'Torpedo ohne Ziel gestartet', 'info'); return; }
    let v = this.volley; if (!v || T - v.last > 1.5) v = this.volley = { name, n: 0, end: 0, hit: 0, shield: 0, shot: 0, miss: 0 }; v.n++; v.last = T; m.mine = v;
  }
  outcome(m, how, ship) {
    const v = m.mine; if (!v || !this.world) return; m.mine = null; const who = ship?.name || v.name;
    if (m.kind === 'torpedo') { this.ui.message({ hit: `Torpedo trifft ${who}`, shield: `Torpedo am Schild von ${who} verpufft`, shot: `Torpedo auf ${v.name} abgeschossen`, miss: 'Torpedo hat sein Ziel verfehlt' }[how], how === 'hit' ? 'good' : 'warn'); return; }
    v[how]++; if (++v.end < v.n) return; const l = [[v.hit, 'im Rumpf'], [v.shield, 'am Schild'], [v.shot, 'abgeschossen'], [v.miss, 'vorbei']].filter((k) => k[0]).map(([k, t]) => `${k} ${t}`); this.ui.message(`Raketen auf ${v.name}: ${l.join(', ')}`, v.hit || v.shield ? 'good' : 'warn');
  }
  /** Seconds until a missile arrives, from its distance, speed and acceleration. */
  flightTime(m) { const D = Math.max(0, m.pos.distanceTo(m.target.pos) - m.target.radius * .5), w = m.w; const v = Math.max(20, -a.copy(m.vel).sub(m.target.vel).dot(b.copy(m.pos).sub(m.target.pos).normalize())), t = Math.max(0, (w.top - v) / w.accel), s = v * t + w.accel * t * t / 2; return s >= D ? (Math.sqrt(v * v + 2 * w.accel * D) - v) / w.accel : t + (D - s) / w.top; }

  damageDir(p, s) { if (this.mode === 'spectate' || this.mode === 'fighter') return; a.copy(p).sub(this.camera.position).applyQuaternion(q.copy(this.camera.quaternion).conjugate()); this.ui.damageFrom(Math.atan2(a.x, a.y - a.z * .001), s); }

  toSpectate() { this.walk = null; this.mode = 'spectate'; this.specT = 0; this.specAt = this.player; if (this.ui.damageOpen) this.ui.toggleDamage(false); }
  leaveCraft() { this.craft = null; if (this.player.dead || this.player.side) this.toSpectate(); else this.mode = 'ship'; }
  fly(x) { x.mcool = Math.min(x.mcool, .3); if (!x.tough) { x.tough = 3; x.hp *= 3; } x.player = true; x.input = { pitch: 0, yaw: 0, roll: 0, throttle: .8, fire: false, boost: false }; this.craft = x; this.mode = 'fighter'; this.stick = [0, 0]; this.camQ = x.quat.clone(); this.craftTarget = this.player.target && !this.player.target.gone ? this.player.target : this.world.nearestFoe(x, 1e6); this.ui.message(`${x.name} übernommen`, 'info'); }

  // --- player input -----------------------------------------------------------------------------------
  control(dt) {
    const I = this.input, i = I.take(dt), P = this.player, W = this.world, sens = this.ui.settings.sensitivity * .0021 * (I.zoom ? .35 : 1), free = this.ui.damageOpen || !!this.overlay; if (free) { i.dx = i.dy = 0; }
    this.freeT = I.locked || I.noLock || free ? 0 : (this.freeT || 0) + dt; if (this.freeT > 1.5 && !this.lockHint) { this.lockHint = true; this.ui.message('Klick ins Bild fängt die Maus ein', 'info'); }
    for (const k of i.pressed) this.press(k);
    if (this.state !== 'battle') return; for (const f of this.features) if (f.input?.(dt, i)) { P.trigger = false; return; }
    if (this.mode === 'walk') { this.walk.step(dt, { lookX: i.dx * sens, lookY: i.dy * sens, fwd: I.axis('KeyS', 'KeyW'), side: I.axis('KeyA', 'KeyD'), boost: I.has('ShiftLeft'), up: I.has('Space'), down: I.has('KeyC') }, this.audio); if (this.walk.done) { this.ui.message(this.walk.done === 'space' ? 'Du wurdest ins All gerissen. Zurück am Steuer.' : 'Der Sauerstoff ist aus. Zurück am Steuer.', 'crit'); this.walk = null; this.mode = 'ship'; } steer(P, this.hold ||= P.forward(V()).clone()); P.trigger = false; return; }
    this.hold = null;
    if (this.mode === 'fighter') {
      const x = this.craft, n = x.input; this.stick[0] = clamp(this.stick[0] + i.dx * sens * 1.5, -1, 1); this.stick[1] = clamp(this.stick[1] + i.dy * sens * 1.5, -1, 1); const f = Math.exp(-dt * 1.6); this.stick[0] *= f; this.stick[1] *= f;
      n.yaw = clamp(this.stick[0] * 1.5 + I.axis('KeyA', 'KeyD'), -1, 1); n.pitch = clamp(-this.stick[1] * 1.5 + I.axis('KeyF', 'KeyR'), -1, 1); n.roll = I.axis('KeyQ', 'KeyE'); n.throttle = clamp(n.throttle + I.axis('KeyS', 'KeyW') * dt * .8, .1, 1); n.boost = I.has('ShiftLeft'); n.fire = I.fire && !free; if (P && !P.dead && !P.side) this.autopilot(P); return;
    }
    if (this.mode === 'spectate') { this.yaw -= i.dx * sens; this.pitch = clamp(this.pitch - i.dy * sens, -1.4, 1.4); this.dist = clamp(this.dist * (1 + i.wheel * .05), .4, 4); return; }
    this.yaw -= i.dx * sens; this.pitch = clamp(this.pitch - i.dy * sens, -1.45, 1.45); this.dist = clamp(this.dist * (1 + i.wheel * .05), .3, 3.2);
    const n = P.input, th = I.axis('KeyS', 'KeyW'); if (P.assist) n.throttle = clamp(n.throttle + th * dt * .7, -.4, 1); else n.throttle = th;
    n.yaw = I.axis('KeyA', 'KeyD'); n.pitch = I.axis('KeyF', 'KeyR'); n.roll = I.axis('KeyQ', 'KeyE'); n.boost = I.has('ShiftLeft'); P.trigger = I.fire && !free;
  }
  autopilot(P) { const cap = this.world.captains.find((k) => k.ship === P); const S = P.shield, { shield, engine, weapon } = S.pips, f = S.focus; P.player = false; cap?.step(1 / 60); P.player = true; S.set(shield, engine, weapon); S.focus = f; /* the energy stays as the player left it */ P.trigger = false; }

  press(k) {
    for (const f of this.features) if (f.press?.(k)) return; if (this.overlay) return;
    const P = this.player, W = this.world, ui = this.ui; if (k === 'Escape') { if (!ui.damageOpen) this.pause(); return; }
    if (k === 'KeyC' && this.mode !== 'walk') { this.camMode = (this.camMode + 1) % 3; this.audio.play('ui_click', { own: true }); return; }
    if (this.mode === 'spectate') { if (k === 'Space' || k === 'KeyV') { const s = W.ships.find((x) => !x.side && !x.dead && !x.fixed && x.groups.length); if (s) { this.take(s); this.mode = 'ship'; ui.message(`Kommando auf ${s.name}`, 'info'); } } return; }
    if (k === 'KeyB') { if (this.mode === 'walk') { this.walk = null; this.mode = 'ship'; } else if (this.mode === 'ship') { this.walk = new Walk(P); this.mode = 'walk'; const v = this.views.get(P.hull); if (!v.allInterior) { v.allInterior = true; v.build(P.body.slot); } } return; }
    if (k === 'KeyV') { if (this.mode === 'fighter') { this.craft.player = false; this.leaveCraft(); if (this.mode === 'ship') ui.message(`Zurück auf ${P.name}`, 'info'); } else if (this.mode === 'ship') { const x = W.craft.filter((y) => !y.side && !y.gone && !y.pod).sort((y, z) => y.pos.distanceTo(P.pos) - z.pos.distanceTo(P.pos))[0]; if (x) this.fly(x); else if (P.launchWing(1)) { this.wantCraft = true; ui.message('Jäger wird startklar gemacht', 'info'); } else ui.message('Kein Jäger verfügbar', 'warn'); } return; }
    if (k === 'KeyT') { const t = this.pick(); if (t) { this.setTarget(t); this.audio.play('lock', { own: true }); } return; }
    if (this.mode === 'fighter') {
      if (k !== 'KeyG' && k !== 'KeyH') return; const x = this.craft, tor = k === 'KeyH', kind = tor ? 'torpedo' : 'missile', left = tor ? x.torpedoes : x.missiles, t = this.craftTarget || this.pick();
      if (left <= 0) ui.message(tor ? (x.s.torpedoes ? 'Torpedos verschossen' : 'Abfangjäger tragen keine Torpedos') : 'Raketen verschossen', 'warn');
      else if (!t) ui.message('Kein Ziel. T wählt das Schiff im Fadenkreuz.', 'warn');
      else if (x.mcool <= 0) { if (tor) x.torpedoes--; else x.missiles--; x.mcool = 1.2; const f = x.forward(V()); W.missile(x, kind, x.pos.clone().addScaledVector(f, 4), f, x.vel.clone().addScaledVector(f, 25), t); }
      return;
    }
    const E = { ArrowLeft: 'shield', ArrowUp: 'engine', ArrowRight: 'weapon' }[k], S = P.shield, F = { Digit5: 0, Digit6: 1, Digit7: 2, Digit8: 3 }[k];
    if (E || k === 'ArrowDown') { if (ui.damageOpen) return; if (E) S.boost(E); else S.even(); this.audio.play('ui_click', { own: true }); return; }
    if (F !== undefined) { S.focus = S.focus === F ? -1 : F; this.audio.play('ui_click', { own: true }); ui.message(S.focus < 0 ? 'Schilde gleichmäßig verteilt' : `Schild ${SIDES[F]} wird verstärkt`, 'info'); return; }
    if (this.mode === 'walk') return;
    const g = { Digit1: 0, Digit2: 1, Digit3: 2, Digit4: 3 }[k]; if (g !== undefined && P.groups[g]) { P.manual = P.groups[g]; this.audio.play('ui_click', { own: true }); }
    else if (k === 'KeyX') { P.assist = !P.assist; P.input.throttle = 0; ui.message(P.assist ? 'Flughilfe an' : 'Flughilfe aus: Das Schiff behält seine Fahrt bei', 'info'); }
    else if ((k === 'KeyG' || k === 'KeyH') && (!P.target || P.target.gone)) ui.message('Kein Ziel. T wählt das Schiff im Fadenkreuz.', 'warn');
    else if (k === 'KeyG') { const n = P.salvo(P.target && !P.target.gone ? P.target : null, P.cls.spec.salvo ?? 2); if (!n) ui.message('Keine Lenkwaffen bereit', 'warn'); }
    else if (k === 'KeyH') { if (!P.torpedo(P.target && !P.target.gone ? P.target : null)) ui.message(P.ammo.torpedo > 0 ? 'Torpedorohre laden nach' : 'Keine Torpedos', 'warn'); }
    else if (k === 'KeyJ') { const n = P.launchWing(6); ui.message(n ? `${n} Maschinen starten` : P.wing ? 'Hangar ist leer' : 'Dieses Schiff hat keinen Hangar', n ? 'info' : 'warn'); }
    else if (k === 'KeyK' && P.wing) { const l = Object.keys(ORDERS); P.wing.order = l[(l.indexOf(P.wing.order) + 1) % 3]; ui.message(`Staffel: ${ORDERS[P.wing.order]}`, 'info'); }
  }

  setTarget(t) { if (this.mode === 'fighter') this.craftTarget = t; else { this.player.target = t; this.player.aimCell = -1; } }
  pick() { this.camera.getWorldDirection(a); const o = this.camera.position; let best = null, bs = .5; const test = (x, k) => { b.copy(x.pos).sub(o); const l = b.length(), an = Math.max(0, a.angleTo(b) - Math.atan((x.radius || 5) * .5 / l)) * k + l * 1e-6; if (an < bs) { bs = an; best = x; } }; for (const s of this.world.ships) if (s.side && !s.dead) test(s, 1); for (const x of this.world.craft) if (x.side && !x.gone) test(x, this.mode === 'fighter' ? .8 : 1.5); return best || this.world.nearestFoe(this.craft || this.player, 1e6); }

  // --- camera -------------------------------------------------------------------------------------------
  cameraFrame(dt) {
    for (const f of this.features) if (f.camera?.(this.camera, dt)) { this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld(); return; }
    const C = this.camera, P = this.player, k = CALM ? 0 : this.ui.settings.shake; this.shake *= Math.exp(-dt * 3.4); const s = this.shake * this.shake * k, t = performance.now() * .001; this.shakeV.set(Math.sin(t * 47) + Math.sin(t * 29.3), Math.sin(t * 41 + 2) + Math.sin(t * 33.7), Math.sin(t * 37 + 4)).multiplyScalar(s * .006);
    let near = 1, fov = this.input.zoom && this.mode === 'ship' ? 18 : 55;
    if (this.mode === 'walk') { this.walk.camera(C, this.shakeV); near = .06; fov = 74; }
    else if (this.mode === 'fighter') { const x = this.craft; this.camQ.slerp(x.quat, 1 - Math.exp(-dt * 7)); if (this.camMode === 1) { C.position.set(0, 1.05, -4.4).applyQuaternion(x.quat).add(x.pos); C.quaternion.copy(x.quat); near = .15; fov = 66; } else { C.position.set(0, 5.2, 21 + x.throttle * 3).applyQuaternion(this.camQ).add(x.pos); C.quaternion.copy(this.camQ); near = .4; fov = 62; } }
    else {
      const T = this.mode === 'spectate' ? (this.specAt?.body.dead ? this.world.ships.find((y) => !y.dead) || this.specAt : this.specAt) : P, L = T.cls.length; e.set(0, 0, -1).applyEuler(E.set(this.pitch, this.yaw, 0, 'YXZ')); v2.copy(T.body.pos); (this.follow ||= v2.clone()).copy(v2);
      const D = L * .92 * this.dist + 22;
      if (this.camMode === 1 && this.mode === 'ship') { T.body.toWorld(a.set(0, T.cls.spec.volumes[0].stations[2].yT + L * .1, T.cls.zMin + L * .42), C.position); }
      else if (this.camMode === 2 && T.target && !T.target.gone) { b.copy(T.target.pos).sub(v2).normalize(); C.position.copy(v2).addScaledVector(b, -D * 1.1).addScaledVector(UP, D * .34); e.copy(T.target.pos).sub(C.position).normalize(); this.yaw = Math.atan2(-e.x, -e.z); this.pitch = Math.asin(e.y); }
      else C.position.copy(v2).addScaledVector(e, -D).addScaledVector(UP, D * .15 + L * .03);
      C.up.copy(UP); C.lookAt(a.copy(C.position).add(e)); near = clamp(D * .02, .8, 4);
    }
    if (this.mode !== 'walk') { E.set(this.shakeV.x, this.shakeV.y, this.shakeV.z); C.quaternion.multiply(q.setFromEuler(E)); }
    C.fov += (fov - C.fov) * (1 - Math.exp(-dt * 12)); if (this.mode === 'walk') C.fov = fov; C.near = near; C.updateProjectionMatrix(); C.updateMatrixWorld();
  }

  /** Where the guns should converge: the crosshair ray at target range, snapped to the lead point when close to it. */
  aimFrame() {
    const P = this.player, C = this.camera; C.getWorldDirection(a); const t = P.target && !P.target.gone ? P.target : null; let R = 3000; this.leadP = null; this.locked = 0;
    if (this.mode !== 'ship') return; const w = WEAPONS[P.manual];
    if (t) { R = t.pos.distanceTo(C.position); if (t.cls) R = Math.max(60, R - t.radius * .15); P.leadOn(t, w, b); this.leadP = (this.leadV ||= V()).copy(b); d.copy(b).sub(C.position); const R2 = d.length(); d.multiplyScalar(1 / R2); const off = a.angleTo(d), size = Math.atan((t.radius || 6) * .35 / R2); this.locked = clamp(1 - (off - size) / .06); if (off < size + .012) { P.aim.copy(C.position).addScaledVector(a, R2); return; } R = R2; }
    for (const s of this.world.bodies) if (s !== P.body && !s.dead) { b.copy(s.pos).sub(C.position); const l = b.dot(a); if (l > 0 && l < R && b.addScaledVector(a, -l).length() < s.radius * .5) R = l; }
    P.aim.copy(C.position).addScaledVector(a, R);
  }

  // --- presentation -----------------------------------------------------------------------------------------
  /** Who looks at the props: they leave out what would not show. Hulls get coarser with the level and with the resolution, for most machines choke on their triangles. */
  sight() { const S = this.view ||= { camera: this.camera, sun: this.shadow }, L = QUALITY[this.quality]; S.height = this.pipeline.h; S.least = L.props; S.leastCast = L.shadow.props; LOD.bias = L.hull * this.pipeline.scale; return S; }

  /** What the shadow map has to cover, and the hull it sticks to. */
  shadowFrame(dt) {
    const W = this.world, L = this.shadow; let p, r, ref;
    if (this.mode === 'fighter') { p = this.craft.pos; r = 260; ref = this.craft; let best = 260; for (const s of W.ships) { const D = s.body.pos.distanceTo(p) - s.body.radius; if (D < best && !s.body.dead) { best = D; ref = s.body; } } if (ref !== this.craft && this.quality === 2) L.renew(); }
    else if (this.overlay === 'rts') { ({ pos: p, r } = this.rts.gaze); ref = this.rts.gaze.body || this.player.body; }
    else { const T = this.mode === 'spectate' ? (this.specAt.body.dead ? W.ships.find((y) => !y.dead) || this.specAt : this.specAt) : this.player; ref = T.body; p = this.mode === 'walk' ? this.camera.position : T.pos; r = this.mode === 'walk' ? 70 : clamp(this.player.cls.length * 1.25 * Math.max(1, this.dist * .8), 160, 620); }
    L.aim(this.env.sunDir, p, r, ref, W.bodies, dt);
  }

  parked({ cls, body, side, stock }) {
    let left = stock; for (const h of cls.hangars) { if (h.park) { for (let i = 0; i < h.park.length && left > 0; i++, left--) { const p = h.park[i], t = i % 3 === 2 ? 'bomber' : 'interceptor'; SPOT[0] = p.pos[0]; SPOT[1] = p.pos[1] + (t === 'bomber' ? 2.5 : 2); SPOT[2] = p.pos[2]; this.props.parked(body, t, SPOT, p.yaw, side); } continue; } const [x0, y0, z0] = h.lo, [x1, , z1] = h.hi, mid = (x0 + x1) / 2, front = h.dir[2] < 0; for (let z = z0 + (front ? 46 : 8), i = 0; z < z1 - 8 && left > 0; z += 15.5, i++) { const t = i % 3 === 2 ? 'bomber' : 'interceptor'; SPOT[0] = mid; SPOT[1] = y0 + (t === 'bomber' ? 2.5 : 2); SPOT[2] = z; this.props.parked(body, t, SPOT, 0, side); left--; } }
  }

  present(dt) {
    const W = this.world, C = this.camera, fx = this.fx, cam = C.position, P = this.props; shared.uTime.value = W.time; this.shadowFrame(dt); P.begin(this.sight());
    for (let k = 0, n = W.ships.length, all = n + (W.hulks?.length || 0); k < all; k++) {
      const s = k < n ? W.ships[k] : W.hulks[k - n];
      const v = this.views.get(s.hull); for (const B of s.hull.bodies) if (B.cells.length || B === s.body) v.setPose(B.slot, B.origin.x, B.origin.y, B.origin.z, B.quat);
      v.uniforms.uThrottle.value = s.dead ? 0 : clamp(s.thrust * 1.1 + .06, 0, 1.4) * s.power; v.sync(dt); const D = s.pos.distanceTo(cam); let lit = false; for (const B of s.hull.bodies) if (!B.dead && this.shadow.covers(B.pos, B.radius)) { lit = true; break; } v.setShadow(lit); P.ship(s);
      if (s.hulk) continue;
      if (s.wing && D < 1800 && !s.dead) this.parked({ cls: s.cls, body: s.body, side: s.side, stock: Math.min(18, s.wing.stock.interceptor + s.wing.stock.bomber) });
      let pl = this.plumes.get(s); if (!pl) this.plumes.set(s, pl = [...s.cls.engines.map((g) => fx.createPlume(g.r * .86, s.side ? PLUME1 : PLUME0)), ...s.cls.flares.map((g) => fx.createPlume(g.r, FLAME))]);
      for (let i = 0; i < s.cls.engines.length; i++) { const g = s.cls.engines[i], on = !s.dead && s.hull.owner[g.cell] === s.body.slot; pl[i].visible = on; if (!on) { pl[i].throttle = 0; continue; } pl[i].throttle = clamp(s.thrust * (.35 + .65 * s.fn.engine) + .05, 0, 1.6) * s.power; s.body.toWorld(a.set(g.pos[0], g.pos[1], g.pos[2]), b); pl[i].matrix.compose(b, s.body.quat, S1); }
      for (let i = 0; i < s.cls.flares.length; i++) { const g = s.cls.flares[i], f = pl[s.cls.engines.length + i]; f.throttle = !s.dead && s.hull.owner[g.cell] === s.body.slot ? .75 * s.power : 0; f.visible = f.throttle > 0; if (f.visible) f.matrix.compose(s.body.toWorld(a.set(g.pos[0], g.pos[1], g.pos[2]), b), q.setFromUnitVectors(c.set(0, 0, 1), d.set(g.dir[0], g.dir[1], g.dir[2])).premultiply(s.body.quat), S1); }
      if (D < 2600 && dt > 0) {
        let n = 0; for (const r of s.comp.rooms) { if (r.breach <= 0 || r.lost || n > 12) continue; if (r.ventT > .03) { n++; s.body.toWorld(r.out, a); s.body.dirWorld(r.dir, b); fx.vent(a, b, s.body.velAt(a, c), r.ventT, dt); } if (r.fire > .12 && r.p > 8) { s.body.toWorld(r.out, a); fx.fire(a, s.body.velAt(a, c), 1.5 + r.fire * 3, dt); } }
        if (!s.dead) { const x = s.rcs.x, y = s.rcs.y; for (const g of s.cls.rcs) { if (s.hull.owner[g.cell] !== s.body.slot) continue; const f = g.fore ? 1 : -1, ky = clamp(-y * f * -g.side * 1, 0, 1), kp = clamp(Math.abs(x) - .15, 0, 1) * .6; if (ky <= .2 && kp <= .1) continue; s.body.toWorld(a.set(g.pos[0], g.pos[1], g.pos[2]), b); if (ky > .2) fx.rcs(b, s.body.dirWorld(c.set(g.side, 0, 0), c), s.body.velAt(b, d), ky, dt); if (kp > .1) fx.rcs(b, s.body.dirWorld(c.set(g.side * .3, -Math.sign(x) * f, 0), c), s.body.velAt(b, d), kp, dt); } }
      }
    }
    for (const x of W.craft) {
      if (x.gone) continue; if (x !== this.craft || this.camMode !== 1) P.craftAt(x); let pl = this.plumes.get(x); if (!pl) this.plumes.set(x, pl = P.craft[x.type].engines.map((g) => fx.createPlume(g.r * .9, x.side ? PLUME1 : PLUME0)));
      const eng = P.craft[x.type].engines; for (let i = 0; i < pl.length; i++) { const g = eng[i]; b.set(g.pos[0], g.pos[1], g.pos[2]).applyQuaternion(x.quat).add(x.pos); pl[i].matrix.compose(b, x.quat, S1); pl[i].throttle = clamp(x.throttle * .8, .1, 1.5); pl[i].visible = true; } if (x.smoke > .4 && dt > 0) fx.fire(x.pos, x.vel, .8 + x.smoke, dt);
    }
    for (const [x, pl] of this.plumes) if (x.gone && !x.cls) { for (const p of pl) p.dispose(); this.plumes.delete(x); }
    for (const m of W.missiles) if (!m.gone) { P.missileAt(m); if (m.age > m.delay && dt > 0) { const z = P[m.kind].nozzle; a.set(z[0], z[1], z[2]).applyQuaternion(m.quat).add(m.pos); fx.trail(a, m.vel, m.kind, dt); } }
    if (this.walk) { const s = this.walk.ship; for (const x of s.comp.doors) { if (x.kind !== 'door' || s.hull.owner[x.c] !== s.body.slot) continue; const p = s.cls.centre(x.c); if (Math.abs(p[2] - this.walk.pos.z) > 40 || Math.abs(p[1] - this.walk.pos.y) > 9) continue; const D = DIRS[x.d]; SPOT[0] = p[0] + D[0] * 2; SPOT[1] = p[1] - 1.5; SPOT[2] = p[2] + D[2] * 2; P.door(s.body, SPOT, D[0] ? Math.PI / 2 : 0, this.walk.open[x.id] * 1.42, 0); } }
    if (this.warming) { m4.makeTranslation(a.copy(this.player.pos).addScaledVector(this.env.spawn.friend.dir, 700)); P.warm(m4); }
    for (const v of this.shells.values()) v.update(this.time, this.warming, cam);
    for (const f of this.features) f.present?.(dt); this.jump.update(this.time, this.fx.light);
    P.drift(dt); P.end(); fx.setProjectiles(W.shots, W.shots.length); this.env.syncAsteroids();
    // the nearest hulls push small rocks and scrap aside
    const near = this.near ||= Array.from({ length: 8 }, () => ({ pos: null, axis: V(), half: 0, r: 0, d: 0 })), use = this.nearUse ||= []; let n = 0;
    for (const B of W.bodies) {
      if (B.dead || B.cells.length <= 60) continue; const D = B.pos.distanceToSquared(cam); if (n === 8 && D >= near[7].d) continue; let i = n < 8 ? n++ : 7; const x = near[i]; for (; i > 0 && near[i - 1].d > D; i--) near[i] = near[i - 1]; near[i] = x;
      x.d = D; x.pos = B.pos; x.axis.set(0, 0, -1).applyQuaternion(B.quat); x.r = Math.max(B.half.x, B.half.y) + 4; x.half = Math.max(0, B.half.z + 4 - x.r);
    }
    use.length = n; for (let i = 0; i < n; i++) use[i] = near[i]; this.env.avoid?.(use);
    if (this.env.dust) this.env.dust.visible = !this.walk;
  }

  sound(dt) {
    const P = this.player, au = this.audio, inside = this.mode === 'walk'; au.setListener(this.camera.position, this.camera.quaternion, inside); if (this.state !== 'battle') return; const alive = !P.dead && this.overlay !== 'rts', rm = inside ? this.walk.room() : null; let vent = 0, fire = 0; for (const r of P.comp.rooms) { if (r.ventT > vent) vent = r.ventT; if (r.fire > fire) fire = r.fire; }
    au.setLoop('engine', this.mode === 'fighter' ? this.craft.throttle * .7 : alive ? clamp(P.thrust * .7 + .12) : 0); au.setLoop('reactor', alive ? P.power * (inside ? .8 : .35) : 0); au.setLoop('vent', alive ? vent * .7 : 0); au.setLoop('fire', inside ? (rm?.fire || 0) : fire * .25); au.setLoop('wind', inside ? this.walk.wind || 0 : 0);
    au.setLoop('alarm', alive && (P.countdown !== null || P.health() < .3) ? .55 : 0); let heat = 0; for (const s of this.world.ships) if (s.side && !s.dead) heat = Math.max(heat, 1 - s.pos.distanceTo(P.pos) / 5000); au.setLoop('music', .75); au.setLoop('music_tension', clamp(heat * .8 + this.hurt * .5)); void dt;
  }

  renderFrame(dt) {
    const C = this.camera, env = this.env; env.update(this.time, dt, C, this.pipeline.h); this.fx.update(this.time, dt, C); this.scene.updateMatrixWorld(); this.renderer.info.reset(); if (this.covered) return;   // the tactical map hides everything
    this.pipeline.render({ farScene: env.farScene, farCamera: env.farCamera, scene: this.scene, camera: C, sunDir: env.sunDir, sunColor: env.sunColor, sunVisible: this.noSun ? 0 : this.sunSeen(dt), exposure: env.exposure, time: this.time, hurt: this.hurt });
  }

  /** Is the sun disc hidden by the planet or a hull? Smoothed for the glare. */
  sunSeen(dt) {
    const o = this.camera.position, D = this.env.sunDir; let s = this.env.sunOcclusion(o);
    if (s > 0 && this.world && this.state !== 'menu') outer: for (const B of this.world.bodies) { a.copy(B.pos).sub(o); const t = a.dot(D); if (t < -B.radius || a.lengthSq() - t * t > B.radius * B.radius) continue; B.toLocal(o, b); B.dirLocal(D, c); for (let k = Math.max(0, t - B.radius); k < t + B.radius; k += 3) { const x = B.hull.cls.cellAt([b.x + c.x * k, b.y + c.y * k, b.z + c.z * k]); if (x >= 0 && B.hull.owner[x] === B.slot) { s = 0; break outer; } } }
    this.seen = (this.seen ?? 1) + (s - (this.seen ?? 1)) * Math.min(1, dt * 12 + (dt ? 0 : 1)); return this.seen;
  }

  // --- HUD data ------------------------------------------------------------------------------------------------
  hud(dt) {
    const W = this.world, P = this.player, C = this.camera, w = this.w, h = this.h, x = this.craft, me = x || P, H = this.H ||= { ship: {}, contacts: [], weapons: [], reticle: {}, fleet: {} };
    const proj = (p, o) => { a.copy(p).applyMatrix4(C.matrixWorldInverse); const back = a.z > 0; a.applyMatrix4(C.projectionMatrix); let X = a.x, Y = a.y; if (back) { X = -X; Y = -Y; const m = Math.max(Math.abs(X), Math.abs(Y), .01); X /= m; Y /= m; X *= 2; Y *= 2; } o.x = (X * .5 + .5) * w; o.y = (-Y * .5 + .5) * h; o.onScreen = !back && Math.abs(X) < 1 && Math.abs(Y) < 1; return o; };
    const status = (s) => (s.dead ? 'Wrack' : s.countdown !== null && s.countdown !== undefined ? 'Reaktor kritisch' : s.health() < .35 ? 'Schwer beschädigt' : s.comp.air < .5 ? 'Verliert Luft' : s.health() < .8 ? 'Beschädigt' : 'Einsatzbereit');
    H.mode = this.mode; H.time = W.time; H.width = w; H.height = h; H.fps = this.fps;
    if (!this.roomView || this.roomView.ship !== P) this.roomView = { ship: P, plan: { n: P.cls.n, room: P.cls.room, type: P.cls.type }, alive: new Uint8Array(P.cls.count), rooms: P.comp.rooms.map((r) => ({ id: r.id, type: r.type, name: r.name })), v: 0, seen: -1 };
    const R = this.roomView, s = H.ship; if ((this.planT -= dt) <= 0) { this.planT = .2; for (const r of R.rooms) { const o = P.comp.rooms[r.id]; r.p = o.p; r.fire = o.fire; r.hp = o.hp * (1 - o.shock * .6); r.breach = o.breach; r.lost = o.lost; r.crew = o.crew; r.vent = o.vent; } const ver = P.hull.version + P.comp.version * 1e4; if (ver !== R.seen) { R.seen = ver; R.v++; for (let i = 0; i < R.alive.length; i++) R.alive[i] = P.hull.owner[i] === P.body.slot ? 1 : 0; } this.nb = 0; this.nf = 0; for (const o of P.comp.rooms) { if (o.breach > 0 && o.type !== 'hangar' && !o.lost) this.nb++; if (o.fire > 0) this.nf++; } }
    P.forward(b); Object.assign(s, { name: P.name, kind: P.cls.kind, classId: P.classId, hull: P.health(), air: P.comp.air, crew: P.crewNow ?? P.crewMax, crewMax: P.crewMax, power: P.power, speed: x ? x.vel.length() : P.vel.length(), throttle: x ? x.input.throttle : P.input.throttle, assist: P.assist, heading: ((Math.atan2(b.x, -b.z) * 180 / Math.PI) + 360) % 360, engines: P.engineLeft * P.fn.engine, reactor: P.fn.reactor, countdown: P.dead ? null : P.countdown, breaches: this.nb, fires: this.nf, repairing: P.comp.rooms.some((r) => r.shock > .05), plan: R.plan, alive: R.alive, planVersion: R.v, rooms: R.rooms });
    if (x) { x.forward(b); s.heading = ((Math.atan2(b.x, -b.z) * 180 / Math.PI) + 360) % 360; const c = H.craft ||= {}; c.name = x.name; c.hull = x.hp / (x.s.hp * (x.tough || 1)); c.speed = s.speed; c.throttle = s.throttle; s.assist = true; H.weapons = [{ key: '', name: 'Bordkanone', selected: true, ammo: null, ammoMax: null, ready: 1, count: 2, alive: 2, auto: false }, { key: 'G', name: 'Raketen', selected: false, ammo: x.missiles, ammoMax: x.s.missiles, ready: clamp(1 - x.mcool / 1.2), count: 1, alive: 1, auto: false }]; if (x.s.torpedoes) H.weapons.push({ key: 'H', name: 'Torpedos', selected: false, ammo: x.torpedoes, ammoMax: x.s.torpedoes, ready: clamp(1 - x.mcool / 1.2), count: 1, alive: 1, auto: false }); }
    else {
      H.weapons = P.groups.map((g, i) => { const l = P.turrets.filter((t) => t.type === g), al = l.filter((t) => t.alive); return { key: String(i + 1), name: GROUP_NAMES[g], selected: P.manual === g, ammo: Math.round(P.ammo[g]), ammoMax: P.ammoMax[g], ready: al.length ? al.reduce((k, t) => k + clamp(1 - t.cool / t.w.reload), 0) / al.length : 0, count: l.length, alive: al.length, auto: P.manual !== g }; });
      if (P.cls.missiles.length) H.weapons.push({ key: 'G', name: 'Lenkwaffen', selected: false, ammo: P.ammo.missile, ammoMax: P.ammoMax.missile, ready: P.launchQ.length ? .4 : 1, count: P.cls.missiles.length, alive: P.cls.missiles.filter((m) => P.hull.owner[m.cell] === P.body.slot).length, auto: false });
      if (P.cls.tubes.length) H.weapons.push({ key: 'H', name: 'Torpedos', selected: false, ammo: P.ammo.torpedo, ammoMax: P.ammoMax.torpedo, ready: clamp(1 - P.torpT / WEAPONS.torpedo.reload), eta: H.torpedoEta, count: P.cls.tubes.length, alive: P.cls.tubes.filter((m) => P.hull.owner[m.cell] === P.body.slot).length, auto: false });
    }
    H.wing = P.wing ? { stock: P.wing.stock.interceptor + P.wing.stock.bomber, out: W.craft.reduce((n, y) => n + (y.home === P && !y.gone ? 1 : 0), 0), order: P.wing.order, orderName: ORDERS[P.wing.order] } : null;
    const t = (x ? this.craftTarget : P.target); H.target = null; const pr = (o, k) => (o.radius || 6) / Math.max(1, k) * h / (2 * Math.tan(C.fov * Math.PI / 360));
    if (t && !t.gone) {
      const D = t.pos.distanceTo(me.pos), T = this.T ||= { lead: {} }; proj(t.pos, T); a.copy(t.pos).sub(me.pos).normalize(); T.closing = -a.dot(b.copy(t.vel).sub(me.vel)); T.name = t.name; T.kind = t.cls ? t.cls.kind : 'Bordstaffel'; T.side = t.side; T.dist = D; T.hull = t.cls ? t.health() : t.hp / t.s.hp; T.air = t.cls ? t.comp.air : null; T.status = t.cls ? status(t) : 'Im Flug'; T.r = clamp(pr(t, t.pos.distanceTo(C.position)) * (t.cls ? .8 : 1.6), 12, h * .45); T.lock = this.mode === 'ship' ? this.locked : 0; if (t.cls) { const S = t.shield, i = S.facing(me.pos); T.shield = S.q[i]; T.shieldSide = SIDES[i]; T.open = !S.up(i); } else { T.shield = null; T.open = false; }
      const L = x ? lead(x.pos, x.vel, t.pos, t.vel, WEAPONS.gun.speed, this.leadV ||= V()) : this.leadP; if (L) { proj(L, T.lead); T.lead.visible = T.lead.onScreen; } else T.lead.visible = false; H.target = T;
    }
    const n = H.contacts, pool = H.pool ||= []; let k = 0; const push = H.add = (o, kind, name) => { const y = n[k] = pool[k] ||= { rel: [0, 0, 0] }; k++; y.eta = null; y.station = !!o.fixed; y.captured = !!o.captured; y.cargo = !!o.noncombat && !o.fixed; y.id = o.id; y.pos = o.pos; y.kind = kind; y.side = o.side; y.name = name; y.dist = o.pos.distanceTo(me.pos); proj(o.pos, y); y.targeted = o === t; a.copy(o.pos).sub(me.pos).applyQuaternion(q.copy(x ? x.quat : P.body.quat).conjugate()); y.rel[0] = a.x; y.rel[1] = a.y; y.rel[2] = a.z; };
    for (const o of W.ships) if (o !== P || x) if (!o.dead) push(o, 'capital', o.name); for (const o of W.craft) if (o !== x && !o.gone) push(o, 'fighter', o.name); for (const o of W.missiles) if (!o.gone && (o.side || o.mine) && k < 90) { push(o, o.kind, WEAPONS[o.kind].name); n[k - 1].eta = o.mine && o.target && !o.target.gone ? this.flightTime(o) : null; } n.length = k;
    H.torpedoEta = null; for (const y of n) if (y.kind === 'torpedo' && y.side === 0 && y.eta != null) H.torpedoEta = Math.min(H.torpedoEta ?? 1e9, y.eta);
    if (!x) { const S = P.shield, V4 = s.shield ||= { q: [], down: [], pips: {} }; for (let i = 0; i < 4; i++) { V4.q[i] = S.q[i]; V4.down[i] = S.down[i]; } V4.focus = S.focus; Object.assign(V4.pips, S.pips); }
    const r = H.reticle; r.x = w / 2; r.y = h / 2; r.spread = 0; if (x) { proj(a.copy(x.forward(b)).multiplyScalar(900).add(x.pos).clone(), r); r.blocked = false; r.inRange = !!t && !t.gone && t.pos.distanceTo(x.pos) < WEAPONS.gun.range; } else if (this.mode === 'ship') { const l = P.turrets.filter((y) => y.type === P.manual && y.alive); r.blocked = l.length > 0 && l.every((y) => y.blocked || !y.aligned); r.inRange = !!t && !t.gone && t.pos.distanceTo(P.pos) < WEAPONS[P.manual].range; r.spread = l.length ? l.filter((y) => y.aligned && !y.blocked).length / l.length : 0; }
    let fr = 0, fo = 0; for (const o of W.ships) if (!o.dead && !o.noncombat) { if (o.side) fo++; else fr++; } H.fleet.friends = fr; H.fleet.foes = fo; H.fleet.friendsMax = this.score.friendsMax; H.fleet.foesMax = this.score.foesMax; H.fleet.kills = this.score.kills; H.walk = this.walk ? this.walk.view() : null;
    for (const f of this.features) f.hud?.(H, dt); this.ui.update(H, dt);
    if (this.timeScale === 0) return;   // photo mode: nothing is decided while the battle stands
    if (this.free) { if (P.dead && this.endT === null) this.endT = 7; }
    else if (this.endT === null && (this.ruleT -= dt) <= 0) { this.ruleT = .1; const end = this.plan.rules.check(this); if (end) { this.endT = 9; this.won = end.won; this.ui.message(end.text, end.won ? 'good' : 'crit'); } }
    if (this.endT !== null && (this.endT -= dt) <= 0) this.conclude(fr);
  }

  // --- main loop ---------------------------------------------------------------------------------------------------
  loop(now) {
    if (!this.manualLoop) requestAnimationFrame(this.loop); const raw = (now - this.lastT) / 1000; this.lastT = now; if (this.state === 'loading' || this.state === 'ready' || this.state === 'boot') return; this.frame(clamp(raw, 0, .1), raw);
  }

  frame(dt, raw = dt) {
    const t0 = performance.now();
    if (this.state === 'menu') { this.menuFrame(dt); this.audio.setListener(this.camera.position, this.camera.quaternion, false); this.audio.update(dt); this.meter(raw); return; }
    const W = this.world; if (!W) return; let step = 0;
    if (this.state === 'battle' || this.state === 'end') {
      if (this.state === 'battle') this.control(dt); if (!this.world || this.state === 'pause') return; step = dt * (this.timeScale ?? 1); this.acc += step; this.simulate(W, raw);
    }
    this.hurt *= Math.exp(-dt * 1.8); this.time = W.time; if (this.craft?.gone) this.leaveCraft(); this.cameraFrame(step); if (this.state === 'battle') this.aimFrame(); this.present(step); const t1 = performance.now(); this.renderFrame(step); if (this.state === 'battle') this.hud(dt); this.sound(dt); this.audio.update(dt); this.cpu = [t1 - t0, performance.now() - t1]; this.meter(raw, t1 - t0);
  }

  /**
   * Fixed steps for the time that has passed. When steps and drawing together would push a frame beyond 45 ms the battle runs a little slower
   * instead of making the next frame longer still. What is left over is dropped, except for the part of one step.
   */
  simulate(W, raw) {
    const t = performance.now(), rest = clamp(raw * 1000 - (this.simMs || 0), 4, 40); this.restMs = (this.restMs ?? rest) + (rest - (this.restMs ?? rest)) * .1;
    const max = clamp(Math.floor((45 - this.restMs) / Math.max(.2, this.stepMs ?? 1)), 1, 6); let n = 0;
    while (this.acc >= 1 / 60 && n < max) { W.step(1 / 60); for (const f of this.features) f.step?.(1 / 60); this.acc -= 1 / 60; n++; } if (this.acc >= 1 / 60) this.acc %= 1 / 60;
    this.simMs = performance.now() - t; if (n) this.stepMs = (this.stepMs ?? this.simMs / n) + (this.simMs / n - (this.stepMs ?? this.simMs / n)) * .08;
  }

  /** Track frame rate and lower the internal resolution before the game starts to stutter. */
  /** Frame rate for the display, and the resolution that keeps it up. raw: seconds since the last picture, work: milliseconds of simulation and scene update; drawing calls may wait for the GPU and do not count. */
  meter(raw, work = 0) { if (raw <= 0 || raw > .5 || document.hidden) return; this.fps += (1 / raw - this.fps) * .05; if (this.ui.settings.dynamic && !this.overlay) this.pipeline.setScale(this.pace.sample(raw, work / 1000)); }
}
const SPOT = [0, 0, 0], ZERO = new THREE.Vector3(), CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const E = new THREE.Euler(), LC = [0, 0, 0], ID = new THREE.Matrix4(), FLIP = new THREE.Matrix4().makeRotationZ(Math.PI), PLUME0 = new THREE.Color(.55, .75, 1), FLAME = new THREE.Color(1, .5, .16), PLUME1 = new THREE.Color(1, .62, .34);
void TAU; void CRAFT;
