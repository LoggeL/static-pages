// Ein Gegner: Modellklon, Bewegung entlang der Pfade (Türen, Ausweichen, Hängenbleiben), Ankopplung von
// Gehirn, Waffe und Animation, Tod mit Ragdoll und fallender Waffe.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { B, findBones, applyPose } from './rig.js';
import { Animator } from './animator.js';
import { Ragdoll, DroppedWeapon, J } from './ragdoll.js';
import { Hitboxes } from './hitboxes.js';
import { Brain } from './brain.js';
import { Gunner } from './gunner.js';
import { createSenses } from './perception.js';
import { ENEMY, SKINS } from './config.js';
import { clamp, damp, UP, distXZPointSegment } from './math.js';

const V = () => new THREE.Vector3();
const hdist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const _a = V(), _b = V(), _prev = V(), _des = V(), _down = new THREE.Vector3(0, -1, 0), _q = new THREE.Quaternion();
const _push = new THREE.Vector3();
const N_JOINTS = Object.keys(J).length;

export class Agent {
  constructor(id, template, env, spawn) {
    const rng = env.rng;
    this.id = id;
    this.env = env;
    this.alive = true;
    this.health = ENEMY.health;
    this.mode = 'patrol';
    this.room = spawn.room;
    this.rig = template.rig;

    this.object = SkeletonUtils.clone(template.container);
    this.object.name = `enemy_${id}`;
    this.bones = findBones(this.object);
    this.materials = [];
    const matMap = new Map();
    const cloneMat = m => {
      if (!matMap.has(m)) { const c = m.clone(); matMap.set(m, c); this.materials.push(c); }
      return matMap.get(m);
    };
    this.skinned = [];
    this.rifle = template.rifle.clone(true);
    for (const root of [this.object, this.rifle]) {
      root.traverse(o => {
        if (!o.isMesh) return;
        o.material = Array.isArray(o.material) ? o.material.map(cloneMat) : cloneMat(o.material);
        o.castShadow = true;
        o.receiveShadow = true;
      });
    }
    let k = 0;
    this.object.traverse(o => {
      if (!o.isSkinnedMesh) return;
      const info = template.skinInfo[k++];
      o.boundingSphere = new THREE.Sphere(info.center.clone(), info.radius);
      this.skinned.push({ mesh: o, inv: info.inverse });
    });
    this.object.add(this.rifle);

    // Farbvariante: zufällig, aber reihum aus allen vier, damit nicht alle gleich aussehen.
    if (!env.skinBag?.length) {
      env.skinBag = SKINS.map((_, i) => i);
      for (let i = env.skinBag.length - 1; i > 0; i--) { const j = rng.int(i + 1); [env.skinBag[i], env.skinBag[j]] = [env.skinBag[j], env.skinBag[i]]; }
    }
    this.skin = env.skinBag.pop();
    for (const m of this.materials) {
      const c = SKINS[this.skin][m.name];
      if (c) m.color.setRGB(c[0], c[1], c[2]);
    }

    this.perk = {
      eyes: rng.range(0.85, 1.2), ears: rng.range(0.85, 1.2), aggression: rng.range(0.25, 1),
      reflex: rng.range(0.85, 1.2), aim: rng.range(0.85, 1.2), pace: rng.range(0.9, 1.1),
      flankSide: rng() < 0.5 ? 1 : -1,
    };
    this.pos = V().fromArray(spawn.pos);
    const gy = env.world.groundHeight(this.pos.x, this.pos.z, this.pos.y + 0.6);
    if (gy != null && Math.abs(gy - this.pos.y) < 0.6) this.pos.y = gy;
    this.bound = env.indoor(this.pos); // wer im Haus anfängt, bleibt im Haus
    this.held = false; // steht an der Schwelle, das Ziel liegt draußen
    this.spawnYaw = (spawn.yaw || 0) + Math.PI; // intern: Vorwärts = (sin h, cos h)
    this.vel = V();
    this.exertion = 0;
    this.senses = createSenses();
    this.nextLook = rng() * 0.1;
    this.anim = new Animator(this.rig, template.rifleInfo, rng);
    this.anim.reset(this.pos, this.spawnYaw, env.world);
    this.hitboxes = new Hitboxes(this.rig);
    this.brain = new Brain(this, env);
    this.gun = new Gunner(this, env);
    this.ragdoll = null;
    this.weaponBody = null;
    this.rifleLocalPoints = template.rifleInfo.points;

    this.path = null;
    this.pathIdx = 0;
    this.pathGoal = V();
    this.repathT = 0;
    this.stuckT = 0;
    this.stuckCount = 0;
    this.stuckRef = this.pos.clone();
    this.stuckGiveUp = false;
    this.nudge = V();
    this.nudgeT = 0;
    this.doorWait = 0;
    this.doorCool = 0;
    this.nearAjar = false;
    this.knock = V();
    this.flinchT = 0;
    this.wallT = 0;
    this.wallBlocked = 0;

    this.joints = Array.from({ length: N_JOINTS }, V);
    this.prevJoints = Array.from({ length: N_JOINTS }, V);
    this.jointDt = 1 / 60;
    this.hasJoints = false;

    this.ctx = {
      pos: this.pos, vel: this.vel, faceYaw: this.spawnYaw, lookYaw: this.spawnYaw, lookPitch: 0,
      aimYaw: this.spawnYaw, aimPitch: 0, weapon: 'carry', crouch: 0, lean: 0, reloadT: -1, exertion: 0,
      world: env.world, onFootstep: (p, running) => this.footstep(p, running),
    };
    this.update(1 / 60, null);
    this.update(1 / 60, null);
  }

  get position() { return this.pos; }

  surfaceUnder(p) {
    const hit = this.env.world.raycast(_a.set(p.x, p.y + 0.35, p.z), _down, 0.8);
    return hit?.surface || 'concrete';
  }

  footstep(p, running) {
    if (!this.alive) return;
    this.env.emit('enemy:footstep', { pos: p.clone(), surface: this.surfaceUnder(p), running });
  }

  repath() { this.repathT = 0; this.path = null; }

  // Taumeln nach einem Treffer: kurzer Stoß in Schussrichtung, die Waffe kommt kurz aus dem Anschlag.
  stagger(dir, zone) {
    const k = zone === 'torso' ? 1.5 : zone === 'leg' ? 0.9 : 0.8;
    this.knock.set(dir.x, 0, dir.z).setLength(k);
    this.flinchT = zone === 'head' ? 0.5 : 0.28;
  }

  // Punkt dist Meter voraus entlang des Pfads (für den Blick um Ecken).
  pathAhead(dist, out) {
    if (!this.path || this.pathIdx >= this.path.length) {
      const h = this.anim.bodyYaw;
      return out.set(this.pos.x + Math.sin(h) * dist, this.pos.y, this.pos.z + Math.cos(h) * dist);
    }
    let x = this.pos.x, z = this.pos.z, rest = dist;
    for (let i = this.pathIdx; i < this.path.length; i++) {
      const p = this.path[i];
      const d = Math.hypot(p.x - x, p.z - z);
      if (d >= rest) return out.set(x + ((p.x - x) / d) * rest, this.pos.y, z + ((p.z - z) / d) * rest);
      rest -= d;
      x = p.x; z = p.z;
    }
    // Pfad zu Ende: in der letzten Richtung weiterschauen
    const n = this.path.length, a = n > 1 ? this.path[n - 2] : this.pos, b = this.path[n - 1];
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return out.set(x + ((b.x - a.x) / d) * rest, this.pos.y, z + ((b.z - a.z) / d) * rest);
  }

  steer(dt, player) {
    const env = this.env, I = this.brain.intent, world = env.world, pos = this.pos;
    const des = _des.set(0, 0, 0);
    const goal = I.goal;
    this.repathT -= dt;
    let finalDist = 0;
    if (goal) {
      const changed = !this.path || hdist(goal, this.pathGoal) > 0.6;
      if ((changed || this.repathT < -4) && this.repathT <= 0 && env.pathBudget > 0) {
        env.pathBudget--;
        const path = env.nav.findPath(pos, goal, { extra: I.extra, indoorOnly: this.bound });
        this.pathGoal.copy(goal);
        this.repathT = 0.35;
        if (path && path.length) {
          // Ziel exakt übernehmen, wenn es in Reichweite des letzten Knotens liegt
          const last = path[path.length - 1];
          if (hdist(last, goal) < 0.3) last.set(goal.x, last.y, goal.z);
          this.path = path;
          this.pathIdx = Math.min(1, path.length - 1);
        } else {
          this.path = null;
          this.stuckGiveUp = true;
          this.repathT = 1;
        }
      }
    } else if (this.path) this.path = null;

    this.held = false;
    let speed = 0;
    if (goal && this.path) {
      const path = this.path;
      const last = path[path.length - 1];
      while (this.pathIdx < path.length - 1) {
        const p = path[this.pathIdx], q = path[this.pathIdx - 1] || pos;
        const passed = (pos.x - p.x) * (p.x - q.x) + (pos.z - p.z) * (p.z - q.z) > 0;
        if (hdist(pos, p) < 0.22 || (passed && hdist(pos, p) < 0.7)) this.pathIdx++;
        else break;
      }
      finalDist = hdist(pos, last);
      this.held = this.bound && finalDist < 0.3 && !env.indoor(goal);
      if (finalDist > 0.14) {
        const p = path[this.pathIdx];
        let tx = p.x - pos.x, tz = p.z - pos.z;
        const d = Math.hypot(tx, tz) || 1;
        tx /= d; tz /= d;
        // Ecken weich schneiden, wenn die Strecke dahinter frei ist
        if (d < 0.55 && this.pathIdx < path.length - 1) {
          const n = path[this.pathIdx + 1];
          const nx = n.x - pos.x, nz = n.z - pos.z, nd = Math.hypot(nx, nz) || 1;
          const k = (1 - d / 0.55) * 0.5;
          tx = tx * (1 - k) + (nx / nd) * k;
          tz = tz * (1 - k) + (nz / nd) * k;
          const l = Math.hypot(tx, tz) || 1;
          tx /= l; tz /= l;
        }
        speed = Math.min(I.speed, finalDist * 2.6 + 0.25);
        if (I.crouch > 0.55) speed = Math.min(speed, ENEMY.crouch * 1.35);
        // Rückwärts und seitwärts geht man langsamer
        if (speed > 0.3) {
          const h = this.anim.bodyYaw, f = tx * Math.sin(h) + tz * Math.cos(h);
          // Mit Waffe im Anschlag: Nachstellschritte seitwärts und rückwärts höchstens im zügigen Gehtempo
          if (I.face === 'aim') speed = f > 0.7 ? speed : Math.min(speed * (f > -0.4 ? 0.85 : 0.72), f > -0.4 ? 1.45 : 1.3);
          else if (f < 0.2) speed *= 0.55; // erst umdrehen, dann rennen
        }
        des.set(tx * speed, 0, tz * speed);
      }
    }
    if (this.anim.fHip.x < -0.03) des.multiplyScalar(0.45); // getroffen: Schritt stockt

    // Abstand zu Kameraden und Spieler
    for (const o of env.agents) {
      if (o === this || !o.alive) continue;
      const dx = pos.x - o.pos.x, dz = pos.z - o.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.7 || Math.abs(pos.y - o.pos.y) > 1) continue;
      if (d < 0.8) {
        const f = ((0.8 - d) / 0.8) * 3.2 * (speed > 0.1 ? 1 : 0.5);
        if (d > 1e-3) { des.x += (dx / d) * f; des.z += (dz / d) * f; } else des.x += (this.id % 2 ? 1 : -1) * f;
      }
      // Entgegenkommende: rechts vorbei
      if (speed > 0.2 && d > 1e-3 && -(dx * des.x + dz * des.z) / (d * speed) > 0.6) {
        const k = (1.7 - d) * 0.55 * speed;
        des.x += (-des.z / speed) * k;
        des.z += (des.x / speed) * k;
        if (this.id > o.id && d < 1.0 && o.vel.lengthSq() > 0.1) des.multiplyScalar(0.55);
      }
    }
    if (player?.alive) {
      const dx = pos.x - player.position.x, dz = pos.z - player.position.z, d = Math.hypot(dx, dz);
      if (d < 0.75 && d > 1e-3) { des.x += (dx / d) * (0.75 - d) * 5; des.z += (dz / d) * (0.75 - d) * 5; }
    }

    if (this.nudgeT > 0) { this.nudgeT -= dt; des.add(this.nudge); }
    this.doors(dt, speed);
    if (this.doorWait > 0) { this.doorWait -= dt; des.multiplyScalar(0.12); }

    // Beschleunigung begrenzen
    const dvx = des.x - this.vel.x, dvz = des.z - this.vel.z, dv = Math.hypot(dvx, dvz);
    const accel = des.lengthSq() > this.vel.lengthSq() ? 6.5 : 10;
    const step = Math.min(dv, accel * dt);
    if (dv > 1e-6) { this.vel.x += (dvx / dv) * step; this.vel.z += (dvz / dv) * step; }
    this.vel.y = 0;

    const knocked = this.knock.lengthSq() > 0.004;
    const moving = this.vel.lengthSq() > 1e-4;
    _prev.copy(pos);
    if (moving) { pos.x += this.vel.x * dt; pos.z += this.vel.z * dt; }
    if (knocked) {
      pos.addScaledVector(this.knock, dt);
      this.knock.multiplyScalar(Math.exp(-6.5 * dt));
    }
    if (moving || knocked || this.settle !== 0) {
      // Halb offene Türen schiebt man beim Gehen mit dem Körper weg.
      // Sachte, sonst knallt das Blatt bei jeder Berührung an den Anschlag.
      const push = moving && this.nearAjar ? _push.copy(this.vel).multiplyScalar(0.45) : null;
      world.collideCapsule(pos, ENEMY.radius, this.anim.crouch.x > 0.5 ? 1.2 : 1.7, push);
      const gy = world.groundHeight(pos.x, pos.z, _prev.y + 0.5);
      if (gy != null && Math.abs(gy - _prev.y) < 0.6) pos.y = damp(_prev.y, gy, 16, dt);
      else pos.y = _prev.y;
      this.settle = moving ? 5 : Math.max(0, (this.settle ?? 5) - 1);
    }
    if (moving) {
      // Was die Wand verschluckt, darf die Beine nicht antreiben.
      const ax = (pos.x - _prev.x) / dt, az = (pos.z - _prev.z) / dt;
      if (ax * ax + az * az < this.vel.lengthSq() * 0.7) { this.vel.x = ax; this.vel.z = az; }
    }

    // Hängenbleiben erkennen
    if (goal && speed > 0.35 && finalDist > 0.5 && this.doorWait <= 0) {
      this.stuckT += dt;
      if (this.stuckT > 0.9) {
        if (hdist(pos, this.stuckRef) < Math.min(0.25, speed * 0.3)) {
          this.stuckCount++;
          const h = Math.atan2(des.x, des.z);
          env.nav.addPenalty(_a.set(pos.x + Math.sin(h) * 0.45, pos.y, pos.z + Math.cos(h) * 0.45), 0.4, 2.5);
          const side = env.rng() < 0.5 ? 1 : -1;
          this.nudge.set(Math.cos(h) * side * 0.8, 0, -Math.sin(h) * side * 0.8);
          this.nudgeT = 0.35;
          this.shoveDoor();
          this.repath();
          if (this.stuckCount >= 4) { this.stuckGiveUp = true; this.stuckCount = 0; }
        } else this.stuckCount = 0;
        this.stuckT = 0;
        this.stuckRef.copy(pos);
      }
    } else { this.stuckT = 0; this.stuckRef.copy(pos); }
  }

  // Beim Hängen an einer offenen Tür: Blatt mit Schwung wegstoßen.
  shoveDoor() {
    for (const door of this.env.world.doors || []) {
      if (door.latched !== false || hdist(door.center, this.pos) > 1.1) continue;
      this.env.doorOpened(this.pos);
      door.open(this.pos.clone(), 1.8);
    }
  }

  doors(dt, speed) {
    const env = this.env, doors = env.world.doors;
    this.doorCool -= dt;
    // Anschieben nur, solange das Blatt langsam ist und noch Platz zum Ausschwingen hat.
    this.nearAjar = !!doors?.some(d => d.latched === false && Math.abs(d.angle) < 1.55 && Math.abs(d.velocity) < 0.9 && hdist(d.center, this.pos) < 1.4);
    if (!doors?.length || !this.path || speed <= 0) return;
    const next = this.path[this.pathIdx];
    if (!next) return;
    const dx = next.x - this.pos.x, dz = next.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
    const reach = Math.min(d, 1.1);
    const ex = this.pos.x + (dx / d) * reach, ez = this.pos.z + (dz / d) * reach;
    for (const door of doors) {
      const c = door.center;
      if (Math.abs(c.x - this.pos.x) > 1.8 || Math.abs(c.z - this.pos.z) > 1.8 || door.isOpen()) continue;
      let blocking = distXZPointSegment(c.x, c.z, this.pos.x, this.pos.z, ex, ez) < 0.6;
      if (!blocking) {
        const hit = env.world.raycast(_a.set(this.pos.x, this.pos.y + 1.1, this.pos.z), _b.set(dx / d, 0, dz / d), reach);
        blocking = hit?.doorId != null || hit?.door != null;
      }
      if (blocking && this.doorCool <= 0) {
        const rush = this.brain.state === 'combat' && speed > 2;
        env.doorOpened(this.pos);
        door.open(this.pos.clone(), rush ? 2.4 : 1);
        this.doorCool = 1.6;
        this.doorWait = rush ? 0.22 : 0.65;
      }
    }
  }

  update(dt, player) {
    const env = this.env, I = this.brain.intent, anim = this.anim, ctx = this.ctx;
    if (!this.alive) return this.updateDead(dt);
    this.brain.update(dt, player);
    this.steer(dt, player);
    this.gun.update(dt, player);

    const speed = Math.hypot(this.vel.x, this.vel.z);
    this.exertion = clamp(this.exertion + (speed > 2.5 ? 0.22 : this.mode === 'combat' ? -0.025 : -0.07) * dt, 0, 1);

    // Blick- und Zielwinkel
    const eyeY = anim.eye.y;
    const lx = I.look.x - this.pos.x, lz = I.look.z - this.pos.z, lh = Math.hypot(lx, lz);
    if (lh > 0.25) { ctx.lookYaw = Math.atan2(lx, lz); ctx.lookPitch = clamp(Math.atan2(I.look.y - eyeY, lh), -0.85, 0.75); }
    const ax = I.aim.x - this.pos.x, az = I.aim.z - this.pos.z, ah = Math.hypot(ax, az);
    if (ah > 0.25) {
      // Zielwinkel von der Mündung aus, damit der Lauf wirklich aufs Ziel zeigt
      const oy = anim.w.aim > 0.5 ? anim.muzzle.y : eyeY - 0.1;
      let yaw = Math.atan2(ax, az), pitch = Math.atan2(I.aim.y - oy, ah);
      if (anim.w.aim > 0.5 && ah > 1.2) yaw = Math.atan2(I.aim.x - anim.muzzle.x, I.aim.z - anim.muzzle.z);
      ctx.aimYaw = yaw;
      ctx.aimPitch = clamp(pitch, -0.95, 0.85);
    }
    if (I.face === 'move') ctx.faceYaw = speed > 0.25 ? Math.atan2(this.vel.x, this.vel.z) : Math.abs(Math.atan2(Math.sin(ctx.lookYaw - anim.bodyYaw), Math.cos(ctx.lookYaw - anim.bodyYaw))) > 1.35 ? ctx.lookYaw : anim.bodyYaw;
    else ctx.faceYaw = ctx.aimYaw;

    this.flinchT -= dt;
    let weapon = this.gun.reloading ? 'reload' : this.flinchT > 0 ? 'ready' : I.fire ? 'aim' : I.weapon;
    if (!this.gun.reloading && speed > 2.9 && !I.fire) weapon = 'run';
    // Steht eine Wand dicht vor der Blickrichtung? Dann nimmt die Animation das Gewehr hoch.
    this.wallT -= dt;
    this.wallBlocked -= dt;
    if (this.wallT <= 0) {
      this.wallT = 0.1;
      const yaw = ctx.aimYaw ?? anim.bodyYaw;
      _a.set(this.pos.x, this.pos.y + (I.crouch > 0.5 ? 0.95 : 1.38), this.pos.z);
      if (this.env.world.raycast(_a, _b.set(Math.sin(yaw), 0, Math.cos(yaw)), 0.72, { ignoreGlass: true })) this.wallBlocked = 0.2;
    }
    ctx.tight = this.wallBlocked > 0 && weapon !== 'run';
    if (weapon === 'carry' || weapon === 'ready') ctx.aimPitch = Math.min(ctx.aimPitch, 0.5);
    ctx.weapon = weapon;
    ctx.crouch = I.crouch;
    ctx.lean = I.lean;
    ctx.reloadT = this.gun.reloadT;
    ctx.exertion = this.exertion;
    anim.update(dt, ctx);
    this.syncModel();

    // Gelenkpositionen merken (Anfangsgeschwindigkeit des Ragdolls)
    const swap = this.prevJoints;
    this.prevJoints = this.joints;
    this.joints = swap;
    _q.setFromAxisAngle(UP, anim.bodyYaw);
    Ragdoll.joints(this.rig, anim.pose, anim.groupPos, _q, this.joints);
    this.jointDt = dt;
    this.hasJoints = true;
  }

  syncModel() {
    const anim = this.anim;
    applyPose(this.rig, anim.pose, this.bones);
    this.object.position.copy(anim.groupPos);
    this.object.rotation.set(0, anim.bodyYaw, 0);
    this.rifle.position.copy(anim.riflePos);
    this.rifle.quaternion.copy(anim.rifleQ);
    this.updateBounds(anim.pose);
  }

  updateBounds(pose) {
    for (const s of this.skinned) s.mesh.boundingSphere.center.copy(pose.P[B.hips]).applyMatrix4(s.inv);
  }

  die(hit, dir) {
    const env = this.env, rng = env.rng, anim = this.anim;
    this.alive = false;
    this.mode = 'dead';
    this.health = 0;
    const yawQ = new THREE.Quaternion().setFromAxisAngle(UP, anim.bodyYaw);
    const fwd = V().set(0, 0, 1).applyQuaternion(yawQ), right = V().set(-1, 0, 0).applyQuaternion(yawQ);
    const vel = this.joints.map((p, i) => {
      const v = V().copy(p).sub(this.prevJoints[i]).divideScalar(this.jointDt || 1 / 60);
      if (v.length() > 3) v.setLength(3);
      return v;
    });
    // Beine geben nach: Knie nach vorn, Becken sackt, dazu etwas Zufall.
    const buckle = rng.range(0.4, 0.9), lean = rng.range(-0.5, 0.5);
    const add = (names, v, k) => { for (const n of names) vel[J[n]].addScaledVector(v, k); };
    add(['knL'], fwd, buckle * rng.range(0.5, 1.4));
    add(['knR'], fwd, buckle * rng.range(0.5, 1.4));
    add(['pelvis', 'hipL', 'hipR'], UP, -0.7);
    add(['pelvis', 'hipL', 'hipR', 'spine'], right, lean * 0.5);
    add(['chest', 'shL', 'shR', 'neck', 'headBase', 'headTop'], right, lean);
    const d = V().copy(dir).normalize();
    d.y = clamp(d.y, -0.35, 0.35);
    const all = Object.keys(J);
    // Aus dem Lauf heraus: die Beine bleiben hängen, der Oberkörper fliegt weiter (Sturz nach vorn).
    // Der Treffer selbst ändert am Schwung wenig.
    const pace = Math.hypot(this.vel.x, this.vel.z);
    const run = clamp((pace - 1.6) / 2.2, 0, 1);
    if (run > 0) {
      const travel = V().set(this.vel.x / pace, 0, this.vel.z / pace);
      for (const n of ['knL', 'knR', 'anL', 'anR', 'toL', 'toR']) { vel[J[n]].x *= 1 - 0.55 * run; vel[J[n]].z *= 1 - 0.55 * run; }
      add(['spine', 'chest', 'shL', 'shR', 'neck', 'headBase', 'headTop'], travel, 0.9 * run);
      d.multiplyScalar(1 - 0.55 * run);
    }
    add(all.filter(n => !/^(an|to)/.test(n)), d, 0.3);
    switch (hit?.zone) {
      case 'head':
        add(['headTop', 'headBase'], d, 2.6); add(['neck'], d, 1.4); add(['chest', 'shL', 'shR'], d, 0.5);
        break;
      case 'arm': {
        const s = hit.side > 0 ? 'L' : 'R';
        add(['el' + s, 'wr' + s], d, 2.4); add(['sh' + s], d, 1.5); add(['chest', 'neck'], d, 0.7);
        break;
      }
      case 'leg': {
        const s = hit.side > 0 ? 'L' : 'R';
        add(['kn' + s, 'an' + s], d, 2.2); add(['hip' + s, 'pelvis'], d, 0.8);
        break;
      }
      default:
        add(['chest', 'shL', 'shR'], d, 1.7); add(['spine', 'neck', 'headBase'], d, 1.0); add(['pelvis'], d, 0.4);
    }
    this.ragdoll = new Ragdoll(this.rig, env.world);
    this.ragdoll.onLand = p => env.emit('enemy:bodyfall', { pos: p.clone(), surface: this.surfaceUnder(p) });
    this.ragdoll.start(anim.pose, anim.groupPos, anim.bodyYaw, vel);

    // Waffe löst sich aus den Händen
    this.object.updateMatrixWorld(true);
    const wp = V(), wq = new THREE.Quaternion(), ws = V();
    this.rifle.matrixWorld.decompose(wp, wq, ws);
    env.root.attach(this.rifle);
    this.weaponBody = new DroppedWeapon(env.world, this.rifleLocalPoints);
    this.weaponBody.onHit = p => env.emit('enemy:weapondrop', { pos: p.clone(), surface: this.surfaceUnder(p) });
    const wv = V().copy(vel[J.wrR]).multiplyScalar(0.6).addScaledVector(d, rng.range(0.4, 1.2)).addScaledVector(right, rng.range(-0.6, 0.6));
    wv.y += rng.range(-0.5, 0.2);
    this.weaponBody.start(wp, wq, wv, V().set(rng.range(-2, 2), rng.range(-2, 2), rng.range(-2, 2)));
    this.path = null;
    this.vel.set(0, 0, 0);
  }

  updateDead(dt) {
    if (this.ragdoll.update(dt)) {
      applyPose(this.rig, this.ragdoll.pose, this.bones);
      this.updateBounds(this.ragdoll.pose);
    }
    const w = this.weaponBody;
    if (!w.asleep) {
      w.update(dt);
      this.rifle.position.copy(w.pos);
      this.rifle.quaternion.copy(w.q);
    }
  }

  get pose() { return this.alive ? this.anim.pose : this.ragdoll.pose; }

  updateHitboxes(stamp) {
    const anim = this.anim;
    _q.setFromAxisAngle(UP, anim.bodyYaw);
    return this.hitboxes.update(this.pose, anim.groupPos, _q, stamp);
  }

  dispose() {
    this.object.removeFromParent();
    this.rifle.removeFromParent();
    for (const m of this.materials) m.dispose();
    for (const s of this.skinned) s.mesh.skeleton.dispose(); // Knochentexturen gehören jedem Gegner selbst
  }
}
