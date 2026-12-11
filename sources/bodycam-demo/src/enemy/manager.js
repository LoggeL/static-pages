// EnemyManager: öffentliche Schnittstelle zur Engine (CONTRACT.md Abschnitt 8).
import * as THREE from 'three';
import { DIFFICULTY, ENEMY, ZONE_DAMAGE } from './config.js';
import { createTemplate } from './template.js';
import { Agent } from './agent.js';
import { NavGrid } from './nav.js';
import { assignHiding } from './hiding.js';
import { Squad } from './squad.js';
import { look, hear } from './perception.js';
import { loadCover } from './tactics.js';
import { J } from './ragdoll.js';
import { B } from './rig.js';
import { makeRng, toVec3 } from './math.js';

const V = () => new THREE.Vector3();
const _a = V(), _b = V();

export class EnemyManager {
  // Zusätzlich zum Vertrag: seed (deterministisch), night (sonst per setLighting).
  constructor({ scene, world, events, assets, difficulty = 'normal', seed, night = false }) {
    if (!assets?.enemyGltf?.scene) throw new Error('EnemyManager: assets.enemyGltf is missing (load enemy.glb)');
    this.scene = scene;
    this.world = world;
    this.events = events;
    this.template = createTemplate(assets.enemyGltf);
    this.root = new THREE.Group();
    this.root.name = 'enemies';
    scene.add(this.root);
    this.enemies = [];
    this.stamp = 0;
    this._capsules = [];
    this._capsulePool = [];
    this.envMaps = new WeakMap();

    const runSeed = seed ?? (Math.random() * 0xffffffff) >>> 0;
    const rng = makeRng(runSeed);
    this.hideRng = makeRng(runSeed ^ 0x48494445);
    const env = this.env = {
      world, rng, time: 0, agents: this.enemies, root: this.root, nav: null, cover: [], pathBudget: 2,
      diff: DIFFICULTY[difficulty] || DIFFICULTY.normal,
      night: !!(night || world.isNight || world.mode === 'night'),
      emit: (name, payload) => events?.emit(name, payload),
      voice: (agent, type) => this.voice(agent, type),
      doorOpened: pos => { this.doorBy.push({ x: pos.x, z: pos.z, t: env.time }); },
      indoor: p => this.isIndoor(p),
      illumination: p => this.illumination(p),
    };
    this.squad = env.squad = new Squad(env);
    this.voiceGate = new Map();
    this.doorBy = [];
    this.doorRefresh = [];
    this.player = null;
    this.unsubscribe = [];
    this.listen('player:shot', e => this.onPlayerShot(e));
    this.listen('player:footstep', e => this.onPlayerStep(e));
    this.listen('bullet:impact', e => this.onImpact(e));
    this.listen('door:moved', e => this.onDoor(e));
    this.listen('player:reload', () => { this.squad.reloadUntil = env.time + 2.5; });
  }

  listen(name, fn) {
    if (!this.events) return;
    const guarded = payload => { if (!this.disposed) fn(payload || {}); };
    const off = this.events.on(name, guarded);
    this.unsubscribe.push(typeof off === 'function' ? off : () => this.events.off?.(name, guarded));
  }

  setLighting(mode) { this.env.night = mode === 'night'; }

  isIndoor(p) {
    for (const r of this.world.level?.rooms || []) {
      if (r.indoor && p.x >= r.min[0] && p.x <= r.max[0] && p.z >= r.min[2] && p.z <= r.max[2]) return true;
    }
    return false;
  }

  // Wie gut jemand an dieser Stelle nachts zu sehen ist: 0 stockdunkel, 1 hell beleuchtet.
  illumination(p) {
    const indoor = this.isIndoor(p);
    let lit = indoor ? 0.03 : 0.14; // draußen hilft der Mond
    _b.set(p.x, p.y + 1.2, p.z);
    for (const lamp of this.world.level?.lamps || []) {
      if (!lamp.night) continue;
      _a.fromArray(lamp.pos);
      const d2 = _a.distanceToSquared(_b);
      if (d2 < 40 && this.world.lineOfSight(_a, _b)) lit += (lamp.intensity * 0.45) / (1 + d2);
    }
    if (this.env.time - this.squad.lastPlayerShot < 0.5) lit = Math.max(lit, 0.8); // Mündungsfeuer verrät
    return Math.min(1, lit);
  }

  buildNav(spawns, patrols) {
    const level = this.world.level || {};
    const seeds = [];
    const add = p => seeds.push(toVec3(p));
    for (const s of spawns) add(s.pos);
    for (const s of level.spawnEnemies || []) add(s.pos);
    for (const p of patrols || []) for (const q of p) add(q);
    if (level.spawnPlayer) add(level.spawnPlayer.pos);
    this.env.nav = new NavGrid(this.world).build(seeds, level.bounds);
    this.env.nav.markZones(p => this.isIndoor(p));
    this.env.cover = loadCover(level);
  }

  spawn(list, { patrols } = {}) {
    const routes = (patrols || this.world.level?.patrols || []).map(r => r.map(p => toVec3(p))).filter(r => r.length > 1);
    if (!this.env.nav) this.buildNav(list, patrols || this.world.level?.patrols);
    const first = this.enemies.length;
    for (const s of list) {
      const agent = new Agent(this.enemies.length, this.template, this.env, s);
      this.root.add(agent.object);
      this.enemies.push(agent);
    }
    // Jede Patrouille bekommt den nächstgelegenen freien Gegner.
    const free = new Set(this.enemies.slice(first));
    for (const route of routes) {
      let best = null, bd = 14, bi = 0;
      const inside = route.every(p => this.isIndoor(p));
      for (const a of free) {
        if (a.bound !== inside) continue;
        route.forEach((p, i) => {
          const d = Math.hypot(p.x - a.pos.x, p.z - a.pos.z);
          if (d < bd) { bd = d; best = a; bi = i; }
        });
      }
      if (!best) continue;
      free.delete(best);
      best.brain.route = route;
      best.brain.routeIdx = bi;
      best.brain.wait = this.env.rng.range(0, 2);
    }
    assignHiding(this.env, this.enemies.slice(first), this.hideRng, this.env.diff === DIFFICULTY.hard);
    this.syncProbes();
  }

  get aliveCount() { let n = 0; for (const a of this.enemies) if (a.alive) n++; return n; }
  get total() { return this.enemies.length; }
  get materials() {
    const out = [];
    for (const a of this.enemies) out.push(...a.materials);
    return out;
  }

  voice(agent, type) {
    const t = this.env.time;
    const own = agent.voiceAt ?? -9;
    const group = this.voiceGate.get(type) ?? -9;
    const urgent = type === 'death' || type === 'pain' || type === 'contact';
    const gap = { alert: 3, contact: 5, combat: 4.5, reload: 3, search: 6, pain: 0.5, death: 0 }[type] ?? 3;
    if (t - group < gap || (!urgent && t - own < 2.5)) return false;
    this.voiceGate.set(type, t);
    agent.voiceAt = t;
    this.env.emit('enemy:voice', { pos: agent.pos.clone().setY(agent.pos.y + 1.6), type, id: agent.id });
    return true;
  }

  onPlayerShot({ origin, dir }) {
    if (!origin) return;
    const o = toVec3(origin), d = dir ? toVec3(dir).normalize() : null;
    this.squad.playerShot(o);
    const feet = _b.copy(o);
    feet.y = this.player?.position?.y ?? o.y - 1.4;
    for (const a of this.enemies) {
      if (!a.alive) continue;
      let near = false;
      if (d) {
        const p = _a.set(a.pos.x, a.pos.y + 1.2, a.pos.z).sub(o);
        const along = p.dot(d);
        if (along > 0 && along < 60 && p.lengthSq() - along * along < 2.2) {
          near = this.world.lineOfSight(o, _a.set(a.pos.x, a.pos.y + 1.4, a.pos.z));
        }
      }
      const heard = hear(a, feet, 55, this.env, 'shot');
      if (near) {
        a.senses.suppression = Math.min(1, a.senses.suppression + 0.35);
        a.senses.awareness = Math.max(a.senses.awareness, 0.8);
        if (a.brain.state !== 'combat') { a.senses.lkp.copy(feet); a.senses.lkpTime = this.env.time; a.brain.enterCombat('hit'); }
      } else if (heard && a.brain.state === 'combat' && !a.senses.visible) {
        // Im Gefecht verrät jeder Schuss die Position.
        a.senses.lkp.copy(a.senses.heard.pos);
        a.senses.lkpTime = this.env.time;
      }
    }
  }

  onPlayerStep({ pos, loudness = 0.5 }) {
    if (!pos) return;
    const p = toVec3(pos, _b);
    for (const a of this.enemies) {
      if (!a.alive) continue;
      if (!hear(a, p, loudness * 15, this.env, 'step')) continue;
      a.senses.awareness = Math.min(0.95, a.senses.awareness + 0.18 * loudness);
      if (a.brain.state === 'combat' && !a.senses.visible && a.pos.distanceTo(p) < 10) {
        a.senses.lkp.copy(a.senses.heard.pos);
        a.senses.lkpTime = this.env.time;
      }
    }
  }

  onImpact({ point }) {
    if (!point) return;
    const p = toVec3(point, _b);
    for (const a of this.enemies) {
      if (!a.alive) continue;
      const d = Math.hypot(a.pos.x - p.x, a.pos.y + 1.1 - p.y, a.pos.z - p.z);
      if (d > 2.4) continue;
      a.senses.suppression = Math.min(1, a.senses.suppression + 0.2 + 0.35 * (1 - d / 2.4));
      a.senses.awareness = Math.max(a.senses.awareness, 0.6);
    }
  }

  onDoor({ pos, loudness = 0.5 }) {
    if (!pos) return;
    const p = toVec3(pos);
    // Wege um das Türblatt neu bewerten: während des Schwungs und wenn die Tür zur Ruhe gekommen ist.
    for (const delay of [0.9, 2.4]) {
      const at = this.env.time + delay;
      if (!this.doorRefresh.some(r => Math.abs(r.at - at) < 0.5 && r.pos.distanceToSquared(p) < 0.04)) this.doorRefresh.push({ at, pos: p });
    }
    // Eigene Leute, die eine Tür öffnen oder anschieben, sind kein Alarm.
    if (this.doorBy.some(d => this.env.time - d.t < 2.5 && Math.hypot(d.x - p.x, d.z - p.z) < 2)) return;
    const near = q => Math.hypot(q.x - p.x, q.z - p.z);
    const playerFar = !this.player?.position || near(this.player.position) > 1.8;
    if (playerFar && this.enemies.some(a => a.alive && near(a.pos) < 1.3)) return;
    for (const a of this.enemies) if (a.alive) hear(a, p, loudness * 18, this.env, 'door');
  }

  update(dt, player) {
    if (this.disposed || !(dt > 0)) return;
    this.player = player;
    dt = Math.min(dt, 0.1);
    const steps = Math.ceil(dt / 0.034);
    for (let i = 0; i < steps; i++) this.step(dt / steps, player);
  }

  // Harte Grenze: zwei lebende Gegner stehen nie ineinander (das weiche Ausweichen allein reicht in Türen nicht).
  separate() {
    const list = this.enemies;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive) continue;
      for (let k = i + 1; k < list.length; k++) {
        const b = list[k];
        if (!b.alive || Math.abs(a.pos.y - b.pos.y) > 1.2) continue;
        let dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        let d = Math.hypot(dx, dz);
        if (d >= 0.5) continue;
        if (d < 1e-3) { dx = 1; dz = 0; d = 1; }
        const push = Math.min(0.03, (0.5 - d) * 0.5) / d;
        a.pos.x -= dx * push; a.pos.z -= dz * push;
        b.pos.x += dx * push; b.pos.z += dz * push;
        this.env.world.collideCapsule(a.pos, ENEMY.radius, 1.7);
        this.env.world.collideCapsule(b.pos, ENEMY.radius, 1.7);
      }
    }
  }

  step(dt, player) {
    const env = this.env;
    env.time += dt;
    env.pathBudget = 2;
    this.stamp++;
    env.nav?.decay(dt);
    this.squad.update(dt, player);
    for (let i = this.doorRefresh.length - 1; i >= 0; i--) {
      if (env.time < this.doorRefresh[i].at) continue;
      env.nav?.refreshDoors(this.doorRefresh[i].pos);
      this.doorRefresh.splice(i, 1);
    }
    while (this.doorBy.length && env.time - this.doorBy[0].t > 3) this.doorBy.shift();
    this.separate();
    // Pfadbudget reihum vergeben, damit keiner verhungert.
    const n = this.enemies.length;
    this.turn = ((this.turn ?? 0) + 1) % Math.max(1, n);
    for (let k = 0; k < n; k++) {
      const a = this.enemies[(k + this.turn) % n];
      if (a.alive) {
        a.nextLook -= dt;
        if (a.nextLook <= 0) {
          const iv = a.brain.state === 'combat' ? 0.09 : 0.12;
          look(a, player, env, iv - a.nextLook);
          a.nextLook = iv;
        }
      }
      a.update(dt, player);
    }
  }

  // Erster Treffer entlang des Strahls (Lebende und Leichen). Wände prüft die Engine selbst.
  hitscan(origin, dir, maxDist = 100) {
    const d = _a.copy(dir).normalize();
    let best = null, enemy = null, dist = maxDist;
    for (const a of this.enemies) {
      const hit = a.updateHitboxes(this.stamp).raycast(origin, d, dist);
      if (hit) { best = hit; enemy = a; dist = hit.distance; }
    }
    return best ? { enemy, zone: best.zone, point: best.point, normal: best.normal, distance: best.distance, side: best.side } : null;
  }

  damage(hit, amount, dir) {
    const a = hit?.enemy;
    if (!a) return null;
    const d = toVec3(dir || _b.set(0, 0, 1), V()).normalize();
    if (!a.alive) { this.shootCorpse(a, hit, d); return { killed: false, dead: true }; }
    const zone = hit.zone || 'torso';
    a.health -= amount * (ZONE_DAMAGE[zone] ?? 1);
    // Der Getroffene weiß, woher es kam.
    const from = this.player?.position ? V().copy(this.player.position) : V().copy(a.pos).addScaledVector(d, -6);
    if (a.health <= 0) {
      a.die(hit, d);
      this.squad.pending = this.squad.pending.filter(p => p.agent !== a);
      this.env.emit('enemy:death', { enemy: a, pos: a.pos.clone() });
      if (zone !== 'head') this.voice(a, 'death');
      this.onFriendDown(a, from);
      return { killed: true, health: 0, zone };
    }
    const yaw = a.anim.bodyYaw;
    const local = V().set(d.x * Math.cos(yaw) - d.z * Math.sin(yaw), d.y, d.x * Math.sin(yaw) + d.z * Math.cos(yaw));
    a.anim.flinch(zone, local, Math.min(1.3, amount / 40), hit.side || 0);
    a.gun.flinch();
    a.senses.awareness = Math.max(a.senses.awareness, 1);
    a.brain.onHit(from);
    a.stagger(d, zone);
    this.voice(a, 'pain');
    this.squad.report(a, from);
    return { killed: false, health: a.health, zone };
  }

  onFriendDown(dead, from) {
    for (const o of this.enemies) {
      if (!o.alive) continue;
      const d = o.pos.distanceTo(dead.pos);
      const sees = d < 14 && this.world.lineOfSight(o.anim.eye, _a.set(dead.pos.x, dead.pos.y + 1, dead.pos.z));
      if (!sees && d > 7) continue;
      o.senses.suppression = Math.min(1, o.senses.suppression + (sees ? 0.3 : 0.1));
      if (o.brain.state !== 'combat') o.brain.squadContact(from, sees);
    }
  }

  shootCorpse(a, hit, d) {
    const r = a.ragdoll;
    let best = J.chest, bd = Infinity;
    for (let i = 0; i < r.x.length; i++) {
      const dd = r.x[i].distanceToSquared(hit.point);
      if (dd < bd) { bd = dd; best = i; }
    }
    r.impulse(best, V().copy(d).multiplyScalar(1.1));
  }

  // Kapseln für Kontaktschatten (gültig bis zum nächsten Aufruf).
  capsules() {
    const out = this._capsules;
    out.length = 0;
    let n = 0;
    const add = (a, pose, q, i, j, radius) => {
      const c = this._capsulePool[n] || (this._capsulePool[n] = { a: V(), b: V(), radius: 0 });
      n++;
      c.a.copy(pose.P[i]).applyQuaternion(q).add(a.anim.groupPos);
      c.b.copy(pose.P[j]).applyQuaternion(q).add(a.anim.groupPos);
      c.radius = radius;
      out.push(c);
    };
    const q = this._q || (this._q = new THREE.Quaternion());
    for (const a of this.enemies) {
      const pose = a.pose;
      q.setFromAxisAngle(_a.set(0, 1, 0), a.anim.bodyYaw);
      add(a, pose, q, B.hips, B.neck, 0.21);
      add(a, pose, q, B.thighL, B.footL, 0.12);
      add(a, pose, q, B.thighR, B.footR, 0.12);
      add(a, pose, q, B.neck, B.head, 0.13);
    }
    return out;
  }

  blockers() {
    const out = [];
    for (const a of this.enemies) if (a.alive) out.push({ x: a.pos.x, z: a.pos.z, radius: ENEMY.radius });
    return out;
  }

  // fn(position) -> envMap
  updateProbes(fn) {
    this.probeFn = fn;
    this.syncProbes();
  }

  syncProbes() {
    if (!this.probeFn) return;
    for (const a of this.enemies) {
      const p = a.alive ? _a.copy(a.pos).setY(a.pos.y + 1.2) : _a.copy(a.ragdoll.x[J.chest]);
      const map = this.probeFn(p) || null;
      if (this.envMaps.get(a) === map) continue;
      this.envMaps.set(a, map);
      for (const m of a.materials) {
        if (!m.envMap !== !map) m.needsUpdate = true;
        m.envMap = map;
        // Für bewegliche Figuren dieselbe indirekte Beleuchtung wie für die eigenen Arme.
        if (map && this.world.level?.lightmaps?.[this.world.mode]) {
          m.envMapIntensity = this.world.mode === 'night' ? 1.2 : 2.1;
        }
      }
    }
  }

  dispose() {
    this.disposed = true;
    for (const off of this.unsubscribe) off();
    for (const a of this.enemies) a.dispose();
    this.enemies.length = 0;
    this.root.removeFromParent();
  }
}
