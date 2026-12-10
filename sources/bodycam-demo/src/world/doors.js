// Türen mit Scharnierphysik: anschieben, aufstoßen, eintreten, zufallen.
import * as THREE from "three";
import { clamp } from "../core/math.js";

const MAX = 1.85;
const _o = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _box = new THREE.Box3();
const _ray = new THREE.Ray();
const UP = new THREE.Vector3(0, 1, 0);

export class Door {
  constructor(object, id, events) {
    const e = object.userData ?? {};
    this.id = id;
    this.events = events;
    this.width = e.width ?? 0.92;
    this.height = e.height ?? 2.08;
    this.thickness = e.thickness ?? 0.045;
    this.swing = e.swing ?? 1;
    this.surface = e.surface ?? "wood";
    this.start = e.startAngle ?? object.rotation.y;
    this.pivot = new THREE.Group();
    object.getWorldPosition(this.pivot.position);
    object.position.set(0, 0, 0);
    object.quaternion.identity();
    object.scale.set(1, 1, 1);
    this.pivot.add(object);
    this.angle = 0;
    this.velocity = 0;
    this.latched = true;
    this.creak = 0;
    this.apply();
    this.center = this.localToWorld(new THREE.Vector3(this.width / 2, 1, 0));
    this.normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(UP, this.start);
  }

  apply() {
    this.pivot.rotation.y = this.start + this.angle;
    this.pivot.updateMatrixWorld(true);
  }
  localToWorld(v) { return this.pivot.localToWorld(v); }
  toLocal(world, out = new THREE.Vector3()) {
    return out.copy(world).sub(this.pivot.position).applyAxisAngle(UP, -this.pivot.rotation.y);
  }
  isOpen() { return Math.abs(this.angle) > 0.9; }

  /** Seite, auf der ein Weltpunkt liegt (+1/-1 entlang der Blattnormalen). */
  sideOf(pos) { return Math.sign(this.toLocal(pos, _o).z) || 1; }

  open(fromPos, speed = 2.6, loud = 0.45) {
    const dir = this.sideOf(fromPos); // von dort weg
    if (this.latched) {
      this.latched = false;
      this.events.emit("door:sound", { name: speed > 5 ? "door_kick" : "door_open", pos: this.center });
    }
    this.velocity = dir * speed;
    this.events.emit("door:moved", { pos: this.center, loudness: speed > 5 ? 1 : loud, door: this });
  }
  close(speed = 2.2) {
    this.velocity = -Math.sign(this.angle) * speed;
    this.latched = false;
  }
  /** Treffer oder Anschieben: Winkelimpuls. */
  impulse(amount) {
    if (this.latched && Math.abs(amount) < 0.8) return;
    this.latched = false;
    this.velocity = clamp(this.velocity + amount, -9, 9);
  }

  update(dt) {
    if (this.latched) return;
    const prev = this.angle;
    this.angle += this.velocity * dt;
    this.velocity *= Math.exp(-1.7 * dt);
    this.velocity -= Math.sign(this.velocity) * Math.min(Math.abs(this.velocity), 0.35 * dt);
    if (Math.abs(this.angle) > MAX) {
      this.angle = Math.sign(this.angle) * MAX;
      if (Math.abs(this.velocity) > 1.2) this.events.emit("door:sound", { name: "door_hit", pos: this.center });
      this.velocity *= -0.28;
    }
    if (prev !== 0 && Math.sign(prev) !== Math.sign(this.angle) && Math.abs(this.angle) < 0.2) {
      // schlägt in die Zarge
      if (Math.abs(this.velocity) > 0.5) this.events.emit("door:sound", { name: "door_slam", pos: this.center });
      this.angle = 0;
      this.velocity = 0;
      this.latched = true;
    }
    this.creak -= dt;
    if (!this.latched && this.creak <= 0 && Math.abs(this.velocity) > 0.25 && Math.abs(this.velocity) < 2.2) {
      this.events.emit("door:sound", { name: "door_creak", pos: this.center });
      this.creak = 1.6;
    }
    if (this.angle !== prev) this.apply();
  }

  raycast(origin, dir, maxDist) {
    const o = this.toLocal(origin, _o);
    const d = _d.copy(dir).applyAxisAngle(UP, -this.pivot.rotation.y);
    _ray.origin.copy(o);
    _ray.direction.copy(d);
    _box.min.set(0, 0, -this.thickness / 2);
    _box.max.set(this.width, this.height, this.thickness / 2);
    const hit = _ray.intersectBox(_box, new THREE.Vector3());
    if (!hit) return null;
    const dist = hit.distanceTo(o);
    if (dist > maxDist) return null;
    const normal = new THREE.Vector3(0, 0, d.z > 0 ? -1 : 1).applyAxisAngle(UP, this.pivot.rotation.y);
    const point = origin.clone().addScaledVector(dir, dist);
    return { point, normal, distance: dist, surface: this.surface, door: this };
  }

  /** Hält eine senkrechte Kapsel außerhalb des Blatts. pushVel: Weltgeschwindigkeit des Schiebenden. */
  collide(feet, radius, pushVel) {
    if (feet.y > this.pivot.position.y + this.height || feet.y + 1.6 < this.pivot.position.y) return false;
    const p = this.toLocal(feet, _o);
    const half = this.thickness / 2;
    const cx = clamp(p.x, 0, this.width), cz = clamp(p.z, -half, half);
    let dx = p.x - cx, dz = p.z - cz;
    const d = Math.hypot(dx, dz);
    if (d >= radius) return false;
    if (d < 1e-4) { dx = 0; dz = Math.sign(p.z) || 1; } else { dx /= d; dz /= d; }
    const side = Math.sign(dz) || Math.sign(p.z) || 1;
    if (pushVel) {
      const into = -_d.copy(pushVel).applyAxisAngle(UP, -this.pivot.rotation.y).z * side;
      if (into > 0.15) {
        const lever = clamp(cx / this.width, 0.25, 1);
        this.latched = false;
        const want = side * (into / (this.width * lever)) * 1.35;
        if (Math.abs(want) > Math.abs(this.velocity) || Math.sign(want) !== Math.sign(this.velocity)) this.velocity = want;
        if (Math.abs(this.angle) < 0.03) this.events.emit("door:sound", { name: "door_open", pos: this.center });
        this.events.emit("door:moved", { pos: this.center, loudness: clamp(into / 4, 0.15, 0.8), door: this });
      }
    }
    const push = _d.set(dx, 0, dz).multiplyScalar(radius - d).applyAxisAngle(UP, this.pivot.rotation.y);
    feet.add(push);
    return true;
  }
}
