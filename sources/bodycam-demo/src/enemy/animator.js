// Prozedurale Animation direkt auf dem Skelett: Fußaufsetzen mit Schrittplanung (aufgesetzte Füße bleiben
// in Weltkoordinaten stehen, also kein Rutschen), Hüfte/Wirbelsäule/Kopf, Gewehrhaltung mit Arm-IK,
// Atmen, Rückstoß, Trefferfedern. Gerechnet wird im Modellraum (Gesicht +Z, +X = links vom Gegner).
import * as THREE from 'three';
import { B, Pose } from './rig.js';
import { Spring, clamp, damp, smooth01, wrapAngle, approachAngle, quatYPR, frameQuat, aimQuat, dirFromYawPitch, UP } from './math.js';

const V = () => new THREE.Vector3();
const Qn = () => new THREE.Quaternion();
const SIDE = [1, -1]; // 0 = links (+X), 1 = rechts (-X)
const FOOT = [B.footL, B.footR], THIGH = [B.thighL, B.thighR], SHIN = [B.shinL, B.shinR], TOE = [B.toeL, B.toeR];
const FWD_Z = new THREE.Vector3(0, 0, 1), BACK_Z = new THREE.Vector3(0, 0, -1);
const POSTURES = ['aim', 'ready', 'carry', 'run', 'reload'];

const t1 = V(), t2 = V(), t3 = V(), t4 = V(), t5 = V(), q1 = Qn(), q2 = Qn(), q3 = Qn(), q4 = Qn();

// Zwei-Knochen-IK. Schreibt mid/end/bend; pole zeigt dorthin, wohin das Gelenk knicken soll.
function solveIK(A, T, a, b, pole, mid, end, bend) {
  const dir = t5.copy(T).sub(A);
  let len = dir.length();
  if (len < 1e-5) { dir.set(0, -1, 0); len = 1e-5; } else dir.divideScalar(len);
  len = clamp(len, Math.abs(a - b) + 0.02, (a + b) * 0.9995);
  const cosA = clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  bend.copy(pole).addScaledVector(dir, -pole.dot(dir));
  if (bend.lengthSq() < 1e-7) bend.set(0, 0, 1).addScaledVector(dir, -dir.z);
  bend.normalize();
  mid.copy(A).addScaledVector(dir, a * cosA).addScaledVector(bend, a * sinA);
  end.copy(A).addScaledVector(dir, len);
}

export class Animator {
  constructor(rig, rifle, rng) {
    this.rig = rig;
    this.rifle = rifle; // { anchorR:{p,q}, anchorL:{p,q}, muzzle, butt, sightY }
    this.rng = rng;
    this.pose = new Pose();
    this.groupPos = V();
    this.bodyYaw = 0;
    this.turning = false;
    this.time = rng.range(0, 100);
    this.breathPhase = rng.range(0, 6.28);
    this.riflePos = V();
    this.rifleQ = Qn();
    this.muzzle = V(); // Welt
    this.muzzleDir = V(); // Welt
    this.eye = V(); // Welt
    this.feet = [0, 1].map(i => ({
      side: SIDE[i], planted: true, pos: V(), yaw: 0, from: V(), to: V(), fromYaw: 0, toYaw: 0,
      t: 0, dur: 0.3, lift: 0.08, runLift: 0, pitch: 0, fromPitch: 0, ankle: V(), curPos: V(), curYaw: 0,
    }));
    this.lastSwung = 1;
    this.sinceLand = 1;
    this.hipH = rig.hipY - 0.04;
    this.w = { aim: 0, ready: 0, carry: 1, run: 0, reload: 0 };
    this.tight = 0; // dicht vor einer Wand: Gewehr hochgenommen
    this.headY = new Spring(95, 17); this.headP = new Spring(95, 17);
    this.chestY = new Spring(52, 13); this.chestP = new Spring(52, 13);
    this.gunY = new Spring(150, 23); this.gunP = new Spring(150, 23);
    this.crouch = new Spring(55, 13); this.lean = new Spring(60, 14);
    this.recP = new Spring(420, 28); this.recZ = new Spring(520, 36); this.recClimb = new Spring(45, 11);
    this.fcP = new Spring(120, 11); this.fcR = new Spring(120, 11); this.fcY = new Spring(110, 11);
    this.fhP = new Spring(150, 12); this.fhR = new Spring(150, 12);
    this.fsL = new Spring(130, 13); this.fsR = new Spring(130, 13);
    this.fHip = new Spring(80, 11); this.fAim = new Spring(60, 9); this.fAimP = new Spring(60, 9);
    this.accelLean = new THREE.Vector2();
    this.prevVel = V();
    this.speed = 0;

    // Ruhe-Basen für die IK
    const R = rig.restPos;
    const inv = (dirA, dirB, bendDir) => frameQuat(t1.copy(R[dirB]).sub(R[dirA]), bendDir, Qn()).invert();
    this.invThigh = [inv(B.thighL, B.shinL, FWD_Z), inv(B.thighR, B.shinR, FWD_Z)];
    this.invShin = [inv(B.shinL, B.footL, FWD_Z), inv(B.shinR, B.footR, FWD_Z)];
    this.invUpper = [inv(B.upperarmL, B.forearmL, BACK_Z), inv(B.upperarmR, B.forearmR, BACK_Z)];
    this.restElev = [[B.upperarmL, B.forearmL], [B.upperarmR, B.forearmR]].map(([a, b]) => Math.asin(clamp(t1.copy(rig.restPos[b]).sub(rig.restPos[a]).normalize().y, -1, 1)));
    this.invFore = [inv(B.forearmL, B.handL, BACK_Z), inv(B.forearmR, B.handR, BACK_Z)];
    this.restHandInv = [rig.restQ[B.handL].clone().invert(), rig.restQ[B.handR].clone().invert()];
    this.mid = V(); this.end = V(); this.bend = V();
    this.postureData = POSTURES.map(() => ({ o: V(), q: Qn() }));
  }

  reset(pos, heading, world) {
    this.groupPos.copy(pos);
    this.bodyYaw = heading;
    for (const s of [this.headY, this.chestY, this.gunY]) { s.x = heading; s.v = 0; }
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i];
      this.stanceTarget(i, pos, heading, null, 0, 0, 0, f.pos);
      f.pos.y = world?.groundHeight(f.pos.x, f.pos.z, pos.y + 0.6) ?? pos.y;
      f.yaw = f.curYaw = heading + f.side * 0.15;
      f.pitch = f.fromPitch = 0;
      f.planted = true;
      f.curPos.copy(f.pos);
    }
    this.speed = 0;
    this.prevVel.set(0, 0, 0);
  }

  recoil(strength = 1) {
    this.recP.v += 3.8 * strength * (0.75 + this.rng() * 0.5);
    this.recZ.v += 1.9 * strength;
    this.recClimb.v += 0.3 * strength; // Mündung klettert im Feuerstoß
    this.fcP.v -= 0.8 * strength;
    this.fsR.v += 1.1 * strength;
    this.fAim.v += (this.rng() - 0.5) * 0.5 * strength;
  }

  // dirModel: Flugrichtung des Geschosses im Modellraum.
  flinch(zone, dirModel, strength = 1, side = 0) {
    const d = dirModel, r = this.rng;
    const push = -d.z; // >0: Treffer von vorn
    if (zone === 'head') {
      this.fhP.v -= 7 * push * strength; this.fhR.v += (r() - 0.5) * 8 * strength; this.fcP.v -= 2 * push * strength;
    } else if (zone === 'torso') {
      this.fcP.v -= 4.2 * push * strength;
      this.fcR.v += -d.x * 2.8 * strength + (r() - 0.5) * 1.2;
      this.fcY.v += (side || (r() < 0.5 ? 1 : -1)) * 3 * strength;
      this.fhP.v += 3 * push * strength;
      this.fHip.v -= 0.55 * strength;
    } else if (zone === 'arm') {
      const s = side >= 0 ? this.fsL : this.fsR;
      s.v += 7 * strength;
      this.fcY.v += (side >= 0 ? -1 : 1) * 3.2 * strength * (push >= 0 ? 1 : -1);
      this.fAim.v += (r() - 0.5) * 6 * strength; this.fAimP.v -= 3 * strength;
    } else {
      this.fHip.v -= 1.5 * strength;
      this.fcR.v += side * 2.2 * strength;
      this.fcP.v += 2.4 * strength;
    }
    this.fAim.v += (r() - 0.5) * 3 * strength;
  }

  // Sollplatz eines Fußes (Weltkoordinaten, ohne Höhe).
  stanceTarget(i, pos, yaw, vel, lead, combat, crouch, out) {
    const side = SIDE[i];
    const moving = vel ? clamp(Math.hypot(vel.x, vel.z) / 0.9, 0, 1) : 0;
    const lateral = vel ? Math.abs(vel.x * Math.cos(yaw) - vel.z * Math.sin(yaw)) : 0;
    const half = this.rig.stanceHalf + 0.012 + 0.05 * combat * (1 - 0.6 * moving) + 0.06 * crouch + clamp(lateral * 0.025, 0, 0.035);
    const stagger = (i === 0 ? 0.17 : -0.14) * combat * (1 - 0.85 * moving) + (i === 0 ? 0.14 : -0.2) * crouch * (1 - 0.7 * moving);
    const x = side * half, z = stagger + 0.02;
    const c = Math.cos(yaw), s = Math.sin(yaw);
    out.set(pos.x + x * c + z * s, pos.y, pos.z - x * s + z * c);
    if (vel) { out.x += vel.x * lead; out.z += vel.z * lead; }
    return out;
  }

  footYawTarget(i, yaw, combat) {
    return yaw + (i === 0 ? 0.14 - 0.1 * combat : -(0.16 + 0.34 * combat));
  }

  startSwing(i, dur, lift) {
    const f = this.feet[i];
    f.planted = false;
    f.from.copy(f.pos);
    f.to.copy(f.pos);
    f.fromYaw = f.yaw;
    f.fromPitch = f.pitch;
    f.toYaw = f.yaw;
    f.t = 0;
    f.dur = dur;
    f.lift = lift;
    // Ein Wechsel zwischen Gehen und Laufen darf die Flugbahn nicht mitten im Schritt wechseln.
    f.runLift = this.speed > 2.4 ? Math.min((this.speed - 2) * 0.13, 0.24) : 0;
    this.lastSwung = i;
  }

  updateFeet(dt, ctx, combat) {
    const { pos, vel, world } = ctx;
    const speed = this.speed;
    const moving = speed > 0.14;
    const running = speed > 2.4;
    const crouch = clamp(this.crouch.x, 0, 1);
    // Anteil seitwärts: dann kürzere, schnellere Schritte (Nachstellschritt)
    const side = speed > 0.1 ? Math.abs(vel.x * Math.cos(this.bodyYaw) - vel.z * Math.sin(this.bodyYaw)) / speed : 0;
    // Gehen: ein Fuß steht immer. Rennen: kurzer Bodenkontakt (~0,2 s), dazwischen Flugphase.
    const swingDur = running
      ? clamp(0.47 - (speed - 2.4) * 0.03, 0.4, 0.47)
      : clamp((0.47 - speed * 0.07 + crouch * 0.05) * (1 - 0.42 * side), 0.19, 0.46);
    const ds = running ? 0 : clamp((0.1 - speed * 0.03) * (1 - 0.7 * side), 0.012, 0.1);
    const feet = this.feet;
    this.sinceLand += dt;

    const err = i => {
      const f = feet[i];
      this.stanceTarget(i, pos, this.bodyYaw, null, 0, combat, crouch, t1);
      return { d: Math.hypot(t1.x - f.pos.x, t1.z - f.pos.z), y: Math.abs(wrapAngle(this.footYawTarget(i, this.bodyYaw, combat) - f.yaw)) };
    };

    if (moving) {
      const vx = vel.x / speed, vz = vel.z / speed;
      const behind = i => {
        this.stanceTarget(i, pos, this.bodyYaw, null, 0, combat * 0.2, crouch * 0.3, t1);
        return (t1.x - feet[i].pos.x) * vx + (t1.z - feet[i].pos.z) * vz;
      };
      if (feet[0].planted && feet[1].planted) {
        if (this.sinceLand >= ds) {
          let i = 1 - this.lastSwung;
          if (behind(1 - i) > behind(i) + 0.22) i = 1 - i;
          const b = behind(i);
          if (b > 0.04 || (speed > 0.5 && b > -0.12) || err(i).d > 0.3) this.startSwing(i, swingDur, running ? 0.1 : 0.042 + speed * 0.016);
        }
      } else if (running) {
        const sw = feet[0].planted ? 1 : 0;
        if (feet[1 - sw].planted && feet[sw].t > 0.7) this.startSwing(1 - sw, swingDur, 0.1);
      }
    } else if (feet[0].planted && feet[1].planted && this.sinceLand > 0.07) {
      const e0 = err(0), e1 = err(1);
      const s0 = e0.d + e0.y * 0.28, s1 = e1.d + e1.y * 0.28;
      const i = s0 >= s1 ? 0 : 1;
      if (Math.max(s0, s1) > 0.17) this.startSwing(i, 0.3 + Math.max(s0, s1) * 0.12, 0.055);
    }

    // Notschritt: Standbein ist außer Reichweite (Stoß, plötzlicher Start).
    for (let i = 0; i < 2; i++) {
      const f = feet[i], o = feet[1 - i];
      if (!f.planted || !o.planted) continue;
      if (Math.hypot(f.pos.x - pos.x, f.pos.z - pos.z) > (running ? 0.8 : moving ? 0.62 : 0.55)) this.startSwing(i, running ? swingDur : 0.24, 0.09);
    }

    for (let i = 0; i < 2; i++) {
      const f = feet[i];
      if (f.planted) {
        f.curPos.copy(f.pos);
        f.curYaw = f.yaw;
        continue;
      }
      f.t += dt / f.dur;
      if (f.t < 0.78) {
        const half = f.runLift ? 0.08 : (f.dur + 2 * ds) * 0.5 * (1 - 0.25 * side);
        const lead = moving ? (1 - f.t) * f.dur + half : 0;
        this.stanceTarget(i, pos, this.bodyYaw, vel, lead, combat, crouch, t1);
        // Füße kreuzen sich nicht: Zielpunkt bleibt auf der eigenen Seite des anderen Fußes.
        const o = feet[1 - i];
        const lx = Math.cos(this.bodyYaw), lz = -Math.sin(this.bodyYaw);
        const lat = ((t1.x - o.pos.x) * lx + (t1.z - o.pos.z) * lz) * f.side;
        if (lat < 0.13) { t1.x += lx * f.side * (0.13 - lat); t1.z += lz * f.side * (0.13 - lat); }
        const gy = world?.groundHeight(t1.x, t1.z, pos.y + 0.55);
        t1.y = gy != null && Math.abs(gy - pos.y) < 0.45 ? gy : pos.y;
        const k = f.t < 0.25 ? 1 : 1 - Math.exp(-14 * dt);
        f.to.lerp(t1, k);
        f.toYaw = this.footYawTarget(i, this.bodyYaw, combat * (moving ? 0.4 : 1));
      }
      const t = Math.min(1, f.t);
      const s = smooth01(f.runLift ? Math.pow(t, 1.3) : t);
      f.curPos.lerpVectors(f.from, f.to, s);
      f.curPos.y += f.lift * Math.sin(Math.PI * t) + Math.max(0, f.to.y - f.from.y) * 0.4 * Math.sin(Math.PI * t);
      // Beim Rennen schlägt die Ferse nach dem Abdruck hoch
      if (f.runLift) f.curPos.y += f.runLift * Math.sin(Math.PI * clamp(t / 0.72, 0, 1));
      f.curYaw = f.fromYaw + wrapAngle(f.toYaw - f.fromYaw) * s;
      if (f.t >= 1) {
        f.planted = true;
        f.pos.copy(f.to);
        f.yaw = f.toYaw;
        f.curPos.copy(f.pos);
        this.sinceLand = 0;
        if (ctx.onFootstep && (speed > 0.25 || f.from.distanceToSquared(f.to) > 0.04)) ctx.onFootstep(f.pos, speed > 2.2);
      }
    }
  }

  update(dt, ctx) {
    const rig = this.rig, pose = this.pose, D = pose.D, P = pose.P;
    const { pos, vel, world } = ctx;
    this.time += dt;
    this.speed = Math.hypot(vel.x, vel.z);
    const speed = this.speed;

    // --- Haltungsgewichte ---
    const posture = ctx.weapon;
    const rate = { aim: 9, ready: 7, carry: 5, run: 6, reload: 8 };
    let sum = 0;
    for (const k of POSTURES) {
      this.w[k] = damp(this.w[k], posture === k ? 1 : 0, rate[posture] ?? 7, dt);
      sum += this.w[k];
    }
    const w = this.w;
    for (const k of POSTURES) w[k] /= sum || 1;
    const combat = clamp(w.aim + w.ready * 0.8 + w.reload * 0.6, 0, 1);
    const weaponUp = clamp(w.aim + w.ready * 0.3, 0, 1);
    this.crouch.step(ctx.crouch, dt);
    this.lean.step(ctx.lean, dt);
    const crouch = clamp(this.crouch.x, 0, 1.05);
    const lean = clamp(this.lean.x, -1.1, 1.1);

    // --- Körperausrichtung: Kopf zuerst, dann Brust, dann Hüfte/Füße ---
    this.headY.stepAngle(ctx.lookYaw, dt);
    this.headP.step(ctx.lookPitch, dt);
    const raised = w.aim + w.ready + w.reload;
    const chestTarget = raised > 0.5 ? ctx.aimYaw : this.bodyYaw + clamp(wrapAngle(ctx.lookYaw - this.bodyYaw), -0.7, 0.7) * 0.45;
    this.chestY.stepAngle(chestTarget, dt);
    this.chestP.step(raised > 0.5 ? ctx.aimPitch : ctx.lookPitch * 0.3, dt);
    this.gunY.stepAngle(ctx.aimYaw, dt);
    this.gunP.step(ctx.aimPitch, dt);

    if (speed > 0.25) {
      this.bodyYaw = approachAngle(this.bodyYaw, ctx.faceYaw, (3.5 + speed) * dt);
      this.turning = false;
    } else {
      const diff = Math.abs(wrapAngle(ctx.faceYaw - this.bodyYaw));
      if (diff > 0.6) this.turning = true;
      if (this.turning) {
        this.bodyYaw = approachAngle(this.bodyYaw, ctx.faceYaw, (raised > 0.5 ? 4.2 : 2.6) * dt);
        if (diff < 0.12) this.turning = false;
      }
    }
    this.bodyYaw = wrapAngle(this.bodyYaw);
    this.groupPos.copy(pos);
    const bodyYaw = this.bodyYaw;
    const qBody = q4.setFromAxisAngle(UP, bodyYaw);
    const qBodyInv = q3.copy(qBody).invert();
    const toModel = v => v.sub(this.groupPos).applyQuaternion(qBodyInv);

    this.updateFeet(dt, ctx, combat);

    // --- Beschleunigungsneigung ---
    const ax = (vel.x - this.prevVel.x) / Math.max(dt, 1e-3), az = (vel.z - this.prevVel.z) / Math.max(dt, 1e-3);
    this.prevVel.copy(vel);
    const cs = Math.cos(bodyYaw), sn = Math.sin(bodyYaw);
    const aFwd = ax * sn + az * cs, aLeft = ax * cs - az * sn;
    this.accelLean.x = damp(this.accelLean.x, clamp(aFwd * 0.018, -0.12, 0.16), 6, dt);
    this.accelLean.y = damp(this.accelLean.y, clamp(aLeft * 0.016, -0.12, 0.12), 6, dt);
    const vFwd = vel.x * sn + vel.z * cs;

    // --- Federn ---
    for (const s of [this.recP, this.recZ, this.recClimb, this.fcP, this.fcR, this.fcY, this.fhP, this.fhR, this.fsL, this.fsR, this.fHip, this.fAim, this.fAimP]) s.step(0, dt);
    const exertion = ctx.exertion ?? 0;
    this.breathPhase += dt * (1.6 + 2.6 * exertion);
    const breath = Math.sin(this.breathPhase);

    // --- Hüfte ---
    const swing = !this.feet[0].planted ? this.feet[0] : !this.feet[1].planted ? this.feet[1] : null;
    const st = swing ? clamp(swing.t, 0, 1) : 0;
    const gait = clamp(speed / 1.1, 0, 1);
    let bob = 0, sway = 0, twist = 0, roll = 0;
    if (speed > 2.4) {
      // Rennen: im Stand tief, im Flug hoch
      const c = this.sinceLand;
      bob = c < 0.2 ? -0.045 * Math.sin(Math.PI * c / 0.2) : 0.025 * Math.sin(Math.PI * clamp((c - 0.2) / 0.14, 0, 1));
    }
    if (swing) {
      const sp = Math.sin(Math.PI * st);
      if (speed <= 2.4) bob = (sp - 0.62) * 0.032 * gait;
      sway = -swing.side * 0.03 * sp * (0.35 + 0.65 * gait);
      twist = swing.side * 0.11 * Math.cos(Math.PI * st) * gait;
      roll = -swing.side * 0.045 * sp * gait;
    }
    const idle = 1 - gait;
    const shift = (Math.sin(this.time * 0.53) + 0.5 * Math.sin(this.time * 0.21 + 2)) * 0.016 * idle * (1 - crouch);
    const targetH = rig.hipY - 0.014 - 0.045 * combat - 0.41 * crouch - clamp(speed - 2, 0, 2) * 0.035 + bob + breath * 0.003;
    const hx = sway + shift - lean * 0.07 + this.fcR.x * -0.12;
    const hz = -0.06 * crouch + 0.012 * combat + clamp(vFwd * 0.012, -0.03, 0.05) + this.fcP.x * 0.12;
    const hipsPitch = 0.04 + 0.16 * crouch + clamp(vFwd * 0.025, -0.05, 0.12) + this.accelLean.x;
    quatYPR(twist - 0.17 * w.aim - 0.1 * w.ready + this.fcY.x * 0.25, hipsPitch + this.fcP.x * 0.2, roll - this.accelLean.y - this.fcR.x * 0.25, D[B.hips]);

    // Fußgelenke im Modellraum
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i];
      const fy = f.curYaw;
      let pitch = 0;
      const dirx = Math.sin(fy), dirz = Math.cos(fy);
      const L = rig.footLen, H = rig.ankleH;
      let pivot = 1;
      if (!f.planted) {
        const t = clamp(f.t, 0, 1);
        const k = clamp(0.35 + speed * 0.4, 0.3, 1.2);
        // Beim Abheben die Fersenhöhe und Drehung des Standbeins übernehmen.
        // Erst wenn der Fuß vorschwingt, löst sich der Drehpunkt vom Ballen.
        if (t < 0.275) pitch = f.fromPitch + (0.55 * k - f.fromPitch) * smooth01(t / 0.275);
        else if (t < 0.55) pitch = 0.55 * Math.sin(Math.PI * t / 0.55) * k;
        else pitch = -0.24 * Math.sin(Math.PI * (t - 0.55) / 0.45) * k;
        pivot = f.fromPitch > 0 ? 1 - smooth01(t / 0.4) : 0;
      } else {
        // Abrollen: Ferse hebt, wenn der Körper über den Fuß hinweg ist; der Ballen bleibt liegen.
        const behind = (pos.x - f.pos.x) * (speed > 0.2 ? vel.x / speed : dirx) + (pos.z - f.pos.z) * (speed > 0.2 ? vel.z / speed : dirz);
        const roll01 = speed > 0.2 ? clamp((behind - 0.16) * 2.6, 0, 0.75) : 0;
        const crouchHeel = i === 1 ? 0.38 * crouch * idle : 0;
        pitch = Math.max(roll01 * Math.max(0, dirx * vel.x + dirz * vel.z) / Math.max(speed, 0.2), crouchHeel);
      }
      const sin = Math.sin(pitch), cos = Math.cos(pitch);
      const travel = pivot * (L * (1 - cos) + H * sin);
      const height = pivot * (L * sin + H * cos) + (1 - pivot) * (H + Math.max(0, pitch) * L * 0.5);
      f.ankle.set(f.curPos.x + dirx * travel, f.curPos.y + height, f.curPos.z + dirz * travel);
      f.pitch = pitch;
      toModel(f.ankle);
    }

    // Hüfthöhe so begrenzen, dass die Füße erreichbar bleiben.
    const legL = (rig.thighLen + rig.shinLen) * 0.992;
    let maxH = Infinity;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i];
      t1.copy(rig.off[THIGH[i]]).applyQuaternion(D[B.hips]);
      const dx = f.ankle.x - (hx + t1.x), dz = f.ankle.z - (hz + t1.z);
      const d2 = dx * dx + dz * dz;
      const reach = d2 < legL * legL ? Math.sqrt(legL * legL - d2) : 0.35;
      const lim = f.ankle.y + reach - t1.y;
      // Die Reichweitenreserve des Schwungbeins vor dem Aufsetzen abbauen.
      const slack = f.planted ? 0 : 0.06 * smooth01((1 - f.t) / 0.4);
      maxH = Math.min(maxH, lim + slack);
    }
    let h = Math.min(targetH, maxH);
    h = h < this.hipH ? damp(this.hipH, h, 28, dt) : damp(this.hipH, h, 9, dt);
    h = Math.min(h, maxH + 0.015);
    this.hipH = h;
    P[B.hips].set(hx, Math.max(0.32, h + this.fHip.x * 1.5), hz);
    P[B.root].copy(rig.rootRestPos);

    // --- Oberkörper ---
    const chestRel = clamp(wrapAngle(this.chestY.x - bodyYaw), -1.15, 1.15);
    const blade = -0.46 * w.aim - 0.28 * w.ready - 0.18 * w.reload - 0.12 * w.carry;
    const chestPitch = 0.05 + 0.1 * combat + 0.16 * crouch + clamp(speed * 0.06, 0, 0.23) * (1 - 0.6 * w.aim)
      - this.chestP.x * 0.65 * raised + this.accelLean.x * 0.7 + breath * 0.014 + this.fcP.x * 0.75 + this.recP.x * -0.14;
    const chestRoll = lean * 0.34 - roll * 0.6 + this.fcR.x * 0.65 + Math.sin(this.time * 0.37) * 0.012 * idle;
    quatYPR(chestRel + blade + this.fcY.x * 0.75 - twist * 0.35, chestPitch, chestRoll, D[B.chest]);
    D[B.spine].copy(D[B.hips]).slerp(D[B.chest], 0.5);

    const chestAbs = chestRel + blade;
    const headRel = clamp(wrapAngle(this.headY.x - bodyYaw), chestAbs - 1.3, chestAbs + 1.3);
    quatYPR(headRel, -this.headP.x + 0.22 * w.aim + 0.04 * combat + this.fhP.x * 0.6 + this.fcP.x * 0.3,
      0.2 * w.aim + this.fhR.x * 0.55 - lean * 0.12, D[B.head]);
    D[B.neck].copy(D[B.chest]).slerp(D[B.head], 0.5);

    const shrug = breath * 0.018 * (1 + exertion);
    D[B.shoulderR].copy(D[B.chest]).multiply(quatYPR(0.24 * w.aim + 0.12 * w.ready - this.fsR.x * 0.8, 0, -0.1 * w.aim - shrug, q1));
    D[B.shoulderL].copy(D[B.chest]).multiply(quatYPR(-0.34 * w.aim - 0.24 * w.ready - 0.2 * w.reload + this.fsL.x * 0.8, 0, 0.08 * w.aim + shrug, q1));

    for (const i of [B.spine, B.chest, B.neck, B.head, B.shoulderL, B.shoulderR, B.upperarmL, B.upperarmR, B.thighL, B.thighR]) pose.fkBone(rig, i);

    // --- Beine ---
    const hipsFwdYaw = twist * 0.5;
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i];
      const footRel = wrapAngle(f.curYaw - bodyYaw);
      const poleYaw = footRel * 0.75 + SIDE[i] * (0.1 + 0.18 * crouch) + hipsFwdYaw * 0.3;
      t2.set(Math.sin(poleYaw), 0.1, Math.cos(poleYaw));
      solveIK(P[THIGH[i]], f.ankle, rig.thighLen, rig.shinLen, t2, this.mid, this.end, this.bend);
      frameQuat(t3.copy(this.mid).sub(P[THIGH[i]]), this.bend, D[THIGH[i]]).multiply(this.invThigh[i]);
      frameQuat(t3.copy(this.end).sub(this.mid), this.bend, D[SHIN[i]]).multiply(this.invShin[i]);
      quatYPR(footRel, f.pitch, 0, D[FOOT[i]]);
      quatYPR(footRel, f.pitch - Math.max(0, f.pitch) * (f.planted ? 1 : 0.6), 0, D[TOE[i]]);
      P[SHIN[i]].copy(this.mid);
      P[FOOT[i]].copy(this.end);
      pose.fkBone(rig, TOE[i]);
    }

    this.solveWeapon(dt, ctx, chestAbs, breath, exertion);
    pose.fk(rig, B.spine);

    // Weltgrößen
    this.rifleQ.normalize();
    this.muzzle.copy(this.rifle.muzzle).applyQuaternion(this.rifleQ).add(this.riflePos).applyQuaternion(qBody).add(this.groupPos);
    this.muzzleDir.set(0, 0, -1).applyQuaternion(this.rifleQ).applyQuaternion(qBody);
    this.eye.set(-0.03, 0.08, 0.09).applyQuaternion(D[B.head]).add(P[B.head]).applyQuaternion(qBody).add(this.groupPos);
  }

  solveWeapon(dt, ctx, chestAbs, breath, exertion) {
    const rig = this.rig, pose = this.pose, D = pose.D, P = pose.P, rifle = this.rifle, w = this.w;
    const R = rig.restPos;
    const bodyYaw = this.bodyYaw;
    const pocket = t4.set(0.06, -0.02, 0.07).applyQuaternion(D[B.chest]).add(P[B.upperarmR]);
    const t = this.time;
    const swayK = 0.006 * (1 + 2.5 * exertion);
    const swayY = Math.sin(t * 1.7) * swayK + Math.sin(t * 4.1) * swayK * 0.35;
    const swayP = Math.sin(t * 2.3 + 1) * swayK * 0.7 + breath * swayK;

    POSTURES.forEach((name, k) => {
      const data = this.postureData[k];
      if (w[name] < 0.002) return;
      let yaw, pitch, cant;
      const butt = t1;
      switch (name) {
        case 'aim': {
          yaw = clamp(wrapAngle(this.gunY.x - bodyYaw), chestAbs + 0.1 - 0.5, chestAbs + 0.6 + 0.35) + swayY + this.fAim.x * 0.65 + this.fcY.x * 0.5;
          pitch = clamp(this.gunP.x, -1.1, 1.1) + swayP + this.fAimP.x * 0.65 + this.fcP.x * 0.35;
          cant = 0.04;
          break;
        }
        case 'ready':
          yaw = chestAbs + 0.55 + this.fAim.x * 0.1; pitch = -0.52 + this.chestP.x * 0.3 + swayP * 2; cant = 0.1;
          butt.set(0.0, -0.03, 0.01);
          break;
        case 'carry':
          yaw = chestAbs + 0.82; pitch = -0.5 + breath * 0.012 + Math.sin(t * 0.8) * 0.02; cant = 0.28;
          butt.set(0.015, -0.17, 0.035);
          break;
        case 'run': {
          const bounce = Math.sin(t * 11) * 0.06;
          yaw = chestAbs + 1.3; pitch = 0.32 + bounce; cant = 0.3;
          butt.set(0.04, -0.28, 0.12 + bounce * 0.2);
          break;
        }
        default:
          yaw = chestAbs + 0.62; pitch = 0.12 + Math.sin((ctx.reloadT ?? 0) * 18) * 0.03; cant = -0.65;
          butt.set(0.07, -0.13, 0.12);
      }
      const dir = dirFromYawPitch(yaw, pitch, t2);
      t3.set(Math.sin(yaw + Math.PI / 2) * Math.sin(cant), Math.cos(cant), Math.cos(yaw + Math.PI / 2) * Math.sin(cant));
      aimQuat(dir, t3, data.q);
      if (name === 'aim') {
        // Visierlinie ins rechte Auge legen.
        quatYPR(yaw, -pitch + 0.13, 0.2, q1);
        const eye = t3.copy(R[B.head]).sub(R[B.neck]).add(t5.set(-0.03, 0.075, 0.09)).applyQuaternion(q1).add(P[B.neck]);
        const up = t5.set(0, 1, 0).applyQuaternion(data.q);
        data.o.copy(eye).addScaledVector(dir, 0.2).addScaledVector(up, -rifle.sightY - 0.04);
      } else {
        butt.applyQuaternion(D[B.chest]).add(pocket);
        data.o.copy(rifle.butt).applyQuaternion(data.q).negate().add(butt);
      }
    });

    // Überblenden
    let acc = 0;
    this.riflePos.set(0, 0, 0);
    POSTURES.forEach((name, k) => {
      const wk = w[name];
      if (wk < 0.002) return;
      const data = this.postureData[k];
      this.riflePos.addScaledVector(data.o, wk);
      acc += wk;
      if (acc === wk) this.rifleQ.copy(data.q);
      else this.rifleQ.slerp(data.q, wk / acc);
    });
    this.riflePos.divideScalar(acc || 1);

    // Dicht vor einer Wand: Lauf steil nach oben, Gewehr an den Körper (sonst ragt es durch die Wand).
    this.tight = damp(this.tight, ctx.tight ? 1 : 0, 10, dt);
    if (this.tight > 0.01) {
      const yaw = chestAbs + 0.35, dir = dirFromYawPitch(yaw, 1.2, t2);
      t3.set(Math.sin(yaw + Math.PI / 2) * 0.2, 1, Math.cos(yaw + Math.PI / 2) * 0.2);
      this.rifleQ.slerp(aimQuat(dir, t3, q2), this.tight);
      this.riflePos.lerp(t1.set(0.1, -0.2, 0.1).applyQuaternion(D[B.chest]).add(pocket), this.tight);
    }

    // Rückstoß
    const back = t1.set(0, 0, 1).applyQuaternion(this.rifleQ);
    this.riflePos.addScaledVector(back, this.recZ.x);
    this.rifleQ.multiply(q1.setFromAxisAngle(t2.set(1, 0, 0), this.recP.x + this.recClimb.x));

    // Handziele
    const hands = this.hands || (this.hands = [{ p: V(), q: Qn() }, { p: V(), q: Qn() }]);
    const place = () => {
      hands[0].p.copy(rifle.anchorL.p).applyQuaternion(this.rifleQ).add(this.riflePos);
      hands[0].q.copy(this.rifleQ).multiply(rifle.anchorL.q);
      hands[1].p.copy(rifle.anchorR.p).applyQuaternion(this.rifleQ).add(this.riflePos);
      hands[1].q.copy(this.rifleQ).multiply(rifle.anchorR.q);
    };
    place();

    // Rechte Hand muss erreichbar sein, sonst wandert das Gewehr mit.
    const reach = (rig.upperLen + rig.foreLen) * 0.985;
    const pullIn = (sh, target, maxPull) => {
      const d = t1.copy(target).sub(sh);
      const len = d.length();
      if (len > reach) {
        d.multiplyScalar((Math.min(len - reach, maxPull)) / len);
        this.riflePos.sub(d);
        place();
      }
    };
    pullIn(P[B.upperarmR], hands[1].p, 0.2);

    // Linke Hand: am Handschutz zurückrutschen, wenn zu weit vorn.
    {
      const sh = P[B.upperarmL];
      const d = t1.copy(hands[0].p).sub(sh);
      if (d.length() > reach) {
        const axis = t2.set(0, 0, 1).applyQuaternion(this.rifleQ);
        const bq = d.dot(axis), c = d.lengthSq() - reach * reach;
        const disc = bq * bq - c;
        const s = disc > 0 ? clamp(-bq - Math.sqrt(disc), 0, 0.17) : clamp(-bq, 0, 0.17);
        hands[0].p.addScaledVector(axis, s);
        const rest = t1.copy(hands[0].p).sub(sh);
        if (rest.length() > reach) {
          rest.multiplyScalar(1 - reach / rest.length());
          this.riflePos.addScaledVector(rest, -0.8);
          hands[1].p.addScaledVector(rest, -0.8);
          hands[0].p.addScaledVector(rest, -0.8);
          pullIn(P[B.upperarmR], hands[1].p, 0.05);
        }
      }
    }

    if (w.reload > 0.01 && ctx.reloadT >= 0) this.reloadHand(ctx.reloadT, hands[0], clamp(w.reload * 1.6, 0, 1));

    // Arm-IK
    const aimish = w.aim + w.ready * 0.6;
    for (let i = 0; i < 2; i++) {
      const side = SIDE[i];
      const upper = i === 0 ? B.upperarmL : B.upperarmR;
      const fore = i === 0 ? B.forearmL : B.forearmR;
      const hand = i === 0 ? B.handL : B.handR;
      const pole = t2;
      if (i === 1) pole.set(-0.62 - 0.18 * w.aim, -1 + 0.25 * w.aim, -0.3 + 0.15 * aimish);
      else pole.set(0.45 + 0.15 * w.reload, -1, 0.05 - 0.2 * w.carry);
      pole.applyQuaternion(D[B.chest]).normalize();
      const sh = i === 0 ? B.shoulderL : B.shoulderR;
      // Schlüsselbein etwas zum Ziel mitnehmen
      const d = t1.copy(hands[i].p).sub(P[upper]);
      const over = clamp((d.length() - reach * 0.9) * 2.2, 0, 1);
      if (over > 0) {
        t3.copy(P[upper]).sub(P[sh]);
        t4.copy(t3).addScaledVector(d.normalize(), 0.07 * over);
        q1.setFromUnitVectors(t3.normalize(), t4.normalize());
        D[sh].premultiply(q1);
        pose.fkBone(rig, upper);
      }
      solveIK(P[upper], hands[i].p, rig.upperLen, rig.foreLen, pole, this.mid, this.end, this.bend);
      // Beim Armheben dreht das Schlüsselbein zu etwa 30 % mit, dann die Arm-IK neu lösen.
      t3.copy(this.mid).sub(P[upper]).normalize().applyQuaternion(q1.copy(D[B.chest]).invert());
      const lift = clamp(Math.asin(clamp(t3.y, -1, 1)) - this.restElev[i], 0, 1.4) * 0.3;
      if (lift > 0.01) {
        t4.set(0, 0, 1).applyQuaternion(D[B.chest]);
        D[sh].premultiply(q1.setFromAxisAngle(t4, side * lift * 0.7));
        pose.fkBone(rig, upper);
        solveIK(P[upper], hands[i].p, rig.upperLen, rig.foreLen, pole, this.mid, this.end, this.bend);
      }
      frameQuat(t3.copy(this.mid).sub(P[upper]), this.bend, D[upper]).multiply(this.invUpper[i]);
      frameQuat(t3.copy(this.end).sub(this.mid), this.bend, D[fore]).multiply(this.invFore[i]);
      D[hand].copy(hands[i].q).multiply(this.restHandInv[i]);
      // Unterarm übernimmt einen Teil der Handdrehung (sonst knickt das Handgelenk wie ein Bonbonpapier).
      q1.copy(D[fore]).invert().premultiply(D[hand]);
      const axis = t3.copy(this.end).sub(this.mid).normalize();
      const dot = q1.x * axis.x + q1.y * axis.y + q1.z * axis.z;
      q2.set(axis.x * dot, axis.y * dot, axis.z * dot, q1.w);
      if (q2.lengthSq() > 1e-8) {
        q2.normalize();
        if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w);
        D[fore].premultiply(q1.identity().slerp(q2, 0.6));
      }
      P[fore].copy(this.mid);
      P[hand].copy(this.end);
      void side;
    }
  }

  // Nachladegeste: linke Hand Magazin raus, neues aus der Tasche, rein, Ladehebel, zurück.
  reloadHand(t, hand, blend) {
    const P = this.pose.P, D = this.pose.D;
    const onGun = (x, y, z) => V().set(x, y, z).applyQuaternion(this.rifleQ).add(this.riflePos);
    const onBody = (x, y, z) => V().set(x, y, z).applyQuaternion(D[B.chest]).add(P[B.chest]);
    const keys = [
      [0, hand.p.clone()],
      [0.14, onGun(0, -0.14, -0.11)],
      [0.27, onGun(-0.01, -0.13, -0.1).add(t3.set(0, -0.17, 0))],
      [0.42, onBody(0.13, -0.24, 0.2)],
      [0.52, onBody(0.1, -0.2, 0.21)],
      [0.67, onGun(-0.01, -0.14, -0.12).add(t3.set(0, -0.13, 0))],
      [0.74, onGun(0, -0.13, -0.11)],
      [0.84, onGun(-0.02, 0.08, -0.12)],
      [0.9, onGun(-0.01, 0.08, 0.03)],
      [1, hand.p.clone()],
    ];
    let k = 1;
    while (k < keys.length - 1 && t > keys[k][0]) k++;
    const [ta, a] = keys[k - 1], [tb, b] = keys[k];
    const u = smooth01((t - ta) / (tb - ta));
    t1.lerpVectors(a, b, u);
    hand.p.lerp(t1, blend);
    const roll = Math.sin(Math.PI * clamp((t - 0.05) / 0.9, 0, 1)) * blend;
    hand.q.premultiply(q1.setFromAxisAngle(t2.set(0, 0, 1).applyQuaternion(this.rifleQ), -0.7 * roll));
  }
}
