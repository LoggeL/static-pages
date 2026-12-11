// Körper, Brustkamera und Zustand des Spielers.
// Freies Zielen: Die Maus bewegt zuerst die Waffe, der Oberkörper (Kamera) folgt träge.
import * as THREE from "three";
import { clamp, clamp01, damp, lerp, rand, fbm1, DEG, Spring, smooth } from "../core/math.js";

const STAND = 1.46, CROUCH = 0.98;
const RADIUS = 0.28;
const _v = new THREE.Vector3();
const _w = new THREE.Vector3();
const _e = new THREE.Euler(0, 0, 0, "YXZ");

export class Player {
  constructor(camera, events) {
    this.camera = camera;
    this.events = events;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.eye = new THREE.Vector3(0, STAND, 0);
    this.settings = { sensitivity: 1, adsSensitivity: 0.7, invertY: false, difficulty: "normal", fovH: 115 };
    this.flinchPitch = new Spring(15, 0.45);
    this.flinchYaw = new Spring(13, 0.5);
    this.flinchRoll = new Spring(10, 0.4);
    this.drop = new Spring(14, 0.55);
    this.reset([0, 0, 0], 0);
  }

  reset(pos, yaw) {
    this.position.fromArray(pos);
    this.velocity.set(0, 0, 0);
    this.yaw = this.viewYaw = yaw;
    this.pitch = this.viewPitch = -2 * DEG;
    this.aimX = this.aimY = 0;
    this.vy = 0;
    this.height = STAND;
    this.crouched = false;
    this.lean = 0;
    this.leanTarget = 0;
    this.phase = 0;
    this.breathPhase = 0;
    this.moveBlend = 0;
    this.speed = 0;
    this.sprinting = false;
    this.stamina = 1;
    this.stress = 0.15;
    this.health = 100;
    this.alive = true;
    this.damageFlash = 0;
    this.damageDir = new THREE.Vector2(0, 1);
    this.sinceDamage = 99;
    this.ads = 0;
    this.holdBreath = 0;
    this.time = 0;
    this.death = null;
    this.deathBlend = 0;
    this.turnRate = new THREE.Vector2();
    for (const s of [this.flinchPitch, this.flinchYaw, this.flinchRoll, this.drop]) s.reset();
  }

  /** Eingaben der Maus (Pixel) verarbeiten. */
  look(dx, dy, dt) {
    if (!this.alive) return;
    const k = 0.00165 * this.settings.sensitivity * lerp(1, this.settings.adsSensitivity, this.ads);
    const inv = this.settings.invertY ? -1 : 1;
    this.aimX -= dx * k;
    this.aimY -= dy * k * inv;
    this.turnRate.set((-dx * k) / Math.max(dt, 0.004), (-dy * k * inv) / Math.max(dt, 0.004));

    // Totzone: darüber hinaus dreht der Körper mit
    const limX = lerp(13 * DEG, 1.4 * DEG, this.ads), limY = lerp(8.5 * DEG, 1.1 * DEG, this.ads);
    const ox = Math.abs(this.aimX) - limX;
    if (ox > 0) { this.yaw += Math.sign(this.aimX) * ox; this.aimX = Math.sign(this.aimX) * limX; }
    const oy = Math.abs(this.aimY) - limY;
    if (oy > 0) { this.pitch += Math.sign(this.aimY) * oy; this.aimY = Math.sign(this.aimY) * limY; }
    // Oberkörper dreht der Waffe nach
    const follow = 1 - Math.exp(-lerp(lerp(0.55, 2.2, this.moveBlend), 9, this.ads) * dt);
    this.yaw += this.aimX * follow;
    this.aimX -= this.aimX * follow;
    this.pitch += this.aimY * follow * 0.85;
    this.aimY -= this.aimY * follow * 0.85;
    this.pitch = clamp(this.pitch, -1.32, 1.25);
  }

  get aimYawWorld() { return this.yaw + this.aimX; }
  get aimPitchWorld() { return this.pitch + this.aimY; }

  update(dt, input, world, blockers = []) {
    this.time += dt;
    this.sinceDamage += dt;
    if (!this.alive) { this.updateDeath(dt, world); return; }

    if (input.wasPressed("crouch")) this.crouched = !this.crouched;
    this.leanTarget = (input.isDown("leanRight") ? 1 : 0) - (input.isDown("leanLeft") ? 1 : 0);

    let ix = (input.isDown("right") ? 1 : 0) - (input.isDown("left") ? 1 : 0) + input.moveX;
    let iz = (input.isDown("forward") ? 1 : 0) - (input.isDown("back") ? 1 : 0) + input.moveY;
    const il = Math.hypot(ix, iz);
    if (il > 1) { ix /= il; iz /= il; }
    this.sprinting = input.isDown("sprint") && iz > 0.3 && this.stamina > 0.04 && this.ads < 0.5;
    if (this.sprinting && this.crouched) this.crouched = false;
    let speed = this.crouched ? 0.95 : this.sprinting ? 4.3 : lerp(1.95, 1.05, this.ads);
    if (iz < -0.2) speed *= 0.78;
    if (this.stamina < 0.2) speed *= 0.9;

    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wishX = (cos * ix - sin * iz) * speed;
    const wishZ = (-sin * ix - cos * iz) * speed;
    const lambda = il > 0.05 ? 8 : 11;
    this.velocity.x = damp(this.velocity.x, wishX, lambda, dt);
    this.velocity.z = damp(this.velocity.z, wishZ, lambda, dt);

    this.height = damp(this.height, this.crouched ? CROUCH : STAND, 9, dt);

    const before = _v.copy(this.position);
    this.position.x += this.velocity.x * dt;
    this.position.z += this.velocity.z * dt;
    for (const b of blockers) {
      const dx = this.position.x - b.x, dz = this.position.z - b.z;
      const d = Math.hypot(dx, dz), min = RADIUS + b.radius;
      if (d < min && d > 1e-4) { this.position.x += (dx / d) * (min - d); this.position.z += (dz / d) * (min - d); }
    }
    this.vy -= 9.81 * dt;
    this.position.y += this.vy * dt;
    const res = world.collideCapsule(this.position, RADIUS, this.height + 0.25, this.velocity);
    if (res.onGround) {
      if (this.vy < -3) { this.drop.impulse(this.vy * 0.12); this.events.emit("player:land", { speed: -this.vy }); }
      this.position.y = damp(this.position.y, res.ground, res.ground > this.position.y ? 18 : 30, dt);
      this.vy = 0;
    } else if (this.position.y < -20) this.position.y = 2;

    const moved = Math.hypot(this.position.x - before.x, this.position.z - before.z) / Math.max(dt, 1e-4);
    this.speed = moved;
    this.moveBlend = damp(this.moveBlend, clamp01(moved / 1.4), 8, dt);

    // Ausdauer und Adrenalin
    this.stamina = clamp01(this.stamina + (this.sprinting && moved > 2 ? -0.1 : moved < 0.4 ? 0.14 : 0.07) * dt);
    this.stress = clamp01(this.stress - dt * 0.045 + (this.health < 45 ? dt * 0.06 : 0));
    this.damageFlash = Math.max(0, this.damageFlash - dt * 1.9);
    if (this.settings.difficulty !== "hard" && this.sinceDamage > 7 && this.health < 70) this.health = Math.min(70, this.health + dt * 5);

    // Schrittzyklus
    const stride = lerp(0.72, 1.0, clamp01((moved - 0.8) / 1.2)) + clamp01((moved - 2) / 2.3) * 0.62;
    if (moved > 0.25) {
      const prev = this.phase;
      this.phase += (moved * dt) / stride;
      if (Math.floor(prev + 0.5) !== Math.floor(this.phase + 0.5)) {
        const gait = this.sprinting ? "sprint" : this.crouched ? "sneak" : "walk";
        const loud = this.sprinting ? 1 : this.crouched ? 0.18 : 0.5;
        this.drop.impulse(-(this.sprinting ? 0.22 : 0.09));
        this.events.emit("player:footstep", { position: this.position, loudness: loud, gait });
      }
    }

    // Lehnen (an Wänden begrenzt)
    let leanT = this.leanTarget;
    if (leanT) {
      const side = _w.set(cos * leanT, 0, -sin * leanT);
      _v.copy(this.position).y += this.height - 0.05;
      const hit = world.raycast(_v, side, 0.55);
      if (hit) leanT *= clamp01((hit.distance - 0.2) / 0.38);
    }
    this.lean = damp(this.lean, leanT, 9, dt);

    this.updateCamera(dt);
  }

  updateCamera(dt) {
    const t = this.time;
    const prevYaw = this.viewYaw, prevPitch = this.viewPitch;
    this.viewYaw = damp(this.viewYaw, this.yaw, lerp(22, 40, this.ads), dt);
    this.viewPitch = damp(this.viewPitch, this.pitch, lerp(22, 40, this.ads), dt);
    this.viewRate = { yaw: (this.viewYaw - prevYaw) / Math.max(dt, 1e-4), pitch: (this.viewPitch - prevPitch) / Math.max(dt, 1e-4) };

    const sprint = clamp01((this.speed - 2) / 2);
    const motion = this.settings.stabilized ? 0.2 : 1;
    const amp = motion * this.moveBlend * lerp(1, 0.45, this.ads) * (this.crouched ? 0.75 : 1);
    const p = this.phase * Math.PI * 2;
    const half = this.phase * Math.PI;
    const bobPitch = Math.sin(p + 0.6) * lerp(1.05, 2.1, sprint) * DEG * amp;
    const bobYaw = Math.sin(half) * lerp(1.15, 2.6, sprint) * DEG * amp;
    const bobRoll = Math.sin(half + 0.5) * lerp(0.9, 2.0, sprint) * DEG * amp;
    const bobY = -Math.abs(Math.cos(half)) * lerp(0.03, 0.07, sprint) * amp + 0.015 * amp;
    const bobX = Math.sin(half) * 0.018 * amp;

    // Atmen, Handkamera-Unruhe, Zittern unter Stress
    const exert = 1 - this.stamina;
    const breathRate = 0.24 + exert * 0.45 + this.stress * 0.2;
    this.breathPhase = (this.breathPhase ?? 0) + dt * breathRate;
    const hold = this.holdBreath;
    const breath = motion * Math.sin(this.breathPhase * Math.PI * 2) * (0.22 + exert * 0.75 + this.stress * 0.25) * DEG * (1 - hold * 0.9);
    const tremor = (0.05 + this.stress * 0.22 + (this.health < 50 ? 0.12 : 0)) * DEG * (1 - hold * 0.6);
    const shakeX = fbm1(t * 9.3, 3) * tremor + fbm1(t * 1.1, 8) * 0.28 * DEG;
    const shakeY = fbm1(t * 8.7, 5) * tremor + fbm1(t * 0.9, 11) * 0.22 * DEG;
    const run = motion * sprint * this.moveBlend;

    this.flinchPitch.update(dt); this.flinchYaw.update(dt); this.flinchRoll.update(dt); this.drop.update(dt);

    const strafe = this.velocity.x * Math.cos(this.yaw) - this.velocity.z * Math.sin(this.yaw);
    _e.set(
      this.viewPitch + bobPitch + breath * 0.6 + motion * shakeY + this.flinchPitch.x + fbm1(t * 6, 21) * run * 0.8 * DEG,
      this.viewYaw + bobYaw + motion * shakeX + this.flinchYaw.x + fbm1(t * 5, 31) * run * 0.8 * DEG,
      bobRoll - this.lean * 11 * DEG + this.flinchRoll.x + motion * (-strafe * 0.006 + fbm1(t * 0.7, 41) * 0.5 * DEG - this.viewRate.yaw * 0.006),
    );
    this.camera.quaternion.setFromEuler(_e);

    const sin = Math.sin(this.viewYaw), cos = Math.cos(this.viewYaw);
    const side = this.lean * 0.34 + bobX;
    // Die Brustkamera sitzt vor der Körperachse
    const fwd = 0.1;
    this.camera.position.set(
      this.position.x + cos * side - sin * fwd,
      this.position.y + this.height + bobY + breath * 0.08 + motion * this.drop.x * 0.35 - Math.abs(this.lean) * 0.05,
      this.position.z - sin * side - cos * fwd,
    );
    this.eye.copy(this.camera.position);
  }

  /** Näherschuss oder Einschlag: Zusammenzucken und Adrenalin. */
  suppress(amount) {
    this.stress = clamp01(this.stress + amount * 0.3);
    this.flinchPitch.impulse(rand(-0.5, 0.9) * amount);
    this.flinchYaw.impulse(rand(-0.8, 0.8) * amount);
    this.flinchRoll.impulse(rand(-0.7, 0.7) * amount);
  }

  damage(amount, fromPos) {
    if (!this.alive) return;
    this.health -= amount;
    this.sinceDamage = 0;
    this.damageFlash = clamp01(0.45 + amount / 70);
    this.stress = clamp01(this.stress + 0.55);
    _v.subVectors(fromPos, this.camera.position);
    const right = _w.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    const x = _v.dot(right), z = _v.dot(fwd);
    const len = Math.hypot(x, z) || 1;
    this.damageDir.set(x / len, z / len);
    this.flinchPitch.impulse(2.2);
    this.flinchYaw.impulse((x / len) * 2.4);
    this.flinchRoll.impulse(-(x / len) * 3 + rand(-1, 1));
    if (this.health <= 0) this.die(x / len);
  }

  die(side) {
    this.alive = false;
    this.health = 0;
    this.deathBlend = 0;
    const dir = side > 0 ? 1 : -1;
    this.death = {
      t: 0, pos: this.camera.position.clone(),
      vel: new THREE.Vector3(this.velocity.x * 0.5 + rand(-0.3, 0.3), 0.2, this.velocity.z * 0.5 + rand(-0.3, 0.3)),
      euler: new THREE.Euler().setFromQuaternion(this.camera.quaternion, "YXZ"),
      rollTo: dir * rand(1.15, 1.45), pitchTo: rand(-0.15, 0.35), yawTo: rand(-0.5, 0.5),
      landed: false,
    };
    this.events.emit("player:death", { position: this.position });
  }

  updateDeath(dt, world) {
    const d = this.death;
    d.t += dt;
    this.deathBlend = smooth((d.t - 1.2) / 1.6);
    this.damageFlash = Math.max(0.16 * (1 - this.deathBlend), this.damageFlash - dt * 2.4);
    if (!d.landed) {
      // Knie geben erst nach, dann kippt der Körper
      d.vel.y -= 9.81 * dt * clamp01(d.t * 2.2);
      d.pos.addScaledVector(d.vel, dt);
      const floor = (world.groundHeight(d.pos.x, d.pos.z, d.pos.y + 0.1) ?? this.position.y) + 0.17;
      if (d.pos.y <= floor) {
        d.pos.y = floor;
        if (Math.abs(d.vel.y) > 1.6) {
          this.events.emit("player:bodyfall", { position: d.pos });
          this.flinchPitch.impulse(1.5); this.flinchRoll.impulse(rand(-1.5, 1.5));
          d.vel.y *= -0.18; d.vel.x *= 0.4; d.vel.z *= 0.4;
        } else d.landed = true;
      }
      world.collideSphere(d.pos, 0.16);
    }
    const k = clamp01((d.t - 0.15) / 0.75);
    const e = this.camera.quaternion;
    this.flinchPitch.update(dt); this.flinchRoll.update(dt);
    _e.set(
      lerp(d.euler.x, d.pitchTo, k * k) + this.flinchPitch.x,
      d.euler.y + d.yawTo * smooth(k),
      lerp(d.euler.z, d.rollTo, k * k) + this.flinchRoll.x,
    );
    e.setFromEuler(_e);
    this.camera.position.copy(d.pos);
    this.eye.copy(d.pos);
  }
}
