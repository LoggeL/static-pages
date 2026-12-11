// Türen mit Scharnierphysik: anschieben, aufstoßen, eintreten, zufallen.
import * as THREE from "three";
import { angleDelta, clamp } from "../core/math.js";

const MAX = 1.85;
const _o = new THREE.Vector3();
const _before = new THREE.Vector3();
const _d = new THREE.Vector3();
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
    const start = e.startAngle ?? object.rotation.y;
    // Beim alten Haus liegen alle Zargen auf einem 90°-Raster. Nur der Startwinkel wurde exportiert.
    const quarter = Math.PI / 2;
    this.closedAngle = e.closedAngle ?? (e.startAngle == null ? start : Math.round(start / quarter) * quarter);
    const offset = angleDelta(this.closedAngle, start);
    this.initialAngle = Math.abs(offset) < 0.0001 ? 0 : offset; // Rundung der GLB-Winkel
    this.pivot = new THREE.Group();
    object.getWorldPosition(this.pivot.position);
    object.position.set(0, 0, 0);
    object.quaternion.identity();
    object.scale.set(1, 1, 1);
    this.pivot.add(object);
    this.reset();
    // Interaktion und Navigation beziehen sich auf den Durchgang, auch bei offener Tür.
    this.center = new THREE.Vector3(this.width / 2, 1, 0).applyAxisAngle(UP, this.closedAngle).add(this.pivot.position);
    this.normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(UP, this.closedAngle);
  }

  reset() {
    this.angle = this.initialAngle;
    this.velocity = 0;
    this.latched = this.angle === 0;
    this.opening = false;
    this.closeSpeed = 0;
    this.creak = 0;
    this.apply();
  }

  apply() {
    this.pivot.rotation.y = this.closedAngle + this.angle;
    this.pivot.updateMatrixWorld(true);
  }
  localToWorld(v) { return this.pivot.localToWorld(v); }
  toLocal(world, out = new THREE.Vector3()) {
    return out.copy(world).sub(this.pivot.position).applyAxisAngle(UP, -this.pivot.rotation.y);
  }
  isOpen() { return Math.abs(this.angle) > 0.9; }
  shouldClose() { return !this.closeSpeed && (this.opening || Math.abs(this.angle) > 0.55); }

  /** Seite, auf der ein Weltpunkt liegt (+1/-1 entlang der Blattnormalen). */
  sideOf(pos) { return Math.sign(this.toLocal(pos, _o).z) || 1; }

  open(fromPos, speed = 2.6, loud = 0.45) {
    const dir = this.sideOf(fromPos); // von dort weg
    if (this.latched || speed > 5) {
      this.events.emit("door:sound", { name: speed > 5 ? "door_kick" : "door_open", pos: this.center });
    }
    this.latched = false;
    this.opening = true;
    this.closeSpeed = 0;
    this.velocity = dir * speed;
    this.events.emit("door:moved", { pos: this.center, loudness: speed > 5 ? 1 : loud, door: this });
  }
  close(speed = 2.2) {
    this.opening = false;
    this.latched = this.angle === 0;
    this.closeSpeed = this.latched ? 0 : Math.abs(speed);
    this.velocity = -Math.sign(this.angle) * this.closeSpeed;
  }
  /** Treffer oder Anschieben: Winkelimpuls. */
  impulse(amount) {
    if (this.latched && Math.abs(amount) < 0.8) return;
    this.latched = false;
    this.opening = false;
    this.closeSpeed = 0;
    this.velocity = clamp(this.velocity + amount, -9, 9);
  }

  // Winkel bis zum ersten Kontakt einer rotierenden Tür mit einem Körper.
  // Im Grundriss ist das Blatt eine Strecke mit abgerundeten Enden. Am
  // freien Ende gilt der Kosinussatz, davor liegt der Kontakt auf der Fläche.
  sweep(turn, point, radius) {
    const hinge = this.pivot.position;
    const dx = point.x - hinge.x, dz = point.z - hinge.z;
    const r = radius + this.thickness / 2;
    const d2 = dx * dx + dz * dz, w = this.width;
    if (d2 >= (w + r) ** 2 || d2 < 1e-10) return turn;
    const dir = Math.sign(turn);
    const delta = dir * angleDelta(this.closedAngle + this.angle, Math.atan2(-dz, dx));
    if (delta < 0) return turn; // dreht sich vom Körper weg
    const d = Math.sqrt(d2);
    const half = d2 <= w * w + r * r ? Math.asin(Math.min(1, r / d))
      : Math.acos(clamp((d2 + w * w - r * r) / (2 * d * w), -1, 1));
    return dir * Math.min(Math.abs(turn), Math.max(0, delta - half));
  }

  // Wie weit muss ein Gelenk in Richtung der lokalen Kontaktnormalen
  // zurück, um am Türblatt samt seiner beiden Enden vorbeizukommen?
  clearance(point, radius, normal) {
    const p = this.toLocal(point, _o);
    const r = radius + this.thickness / 2;
    let depth = 0;
    if (Math.abs(normal.z) > 1e-5) {
      const t = (Math.sign(normal.z) * r - p.z) / normal.z;
      const x = p.x + t * normal.x;
      if (x >= 0 && x <= this.width) depth = Math.max(depth, t);
    }
    for (let i = 0; i < 2; i++) {
      const dx = i * this.width - p.x;
      const dist = dx * normal.z + p.z * normal.x;
      if (Math.abs(dist) >= r) continue;
      const along = dx * normal.x - p.z * normal.z;
      depth = Math.max(depth, along + Math.sqrt(r * r - dist * dist));
    }
    return depth;
  }

  update(dt, actors = [], player = null) {
    if (this.latched) return;
    const prev = this.angle;
    // Beim Zuziehen bis zur Zarge führen, auf den letzten Zentimetern abbremsen.
    if (this.closeSpeed) this.velocity = -Math.sign(prev) * Math.min(this.closeSpeed, 0.7 + 4 * Math.abs(prev));
    if (!this.velocity) return;
    const target = clamp(prev + this.velocity * dt, -MAX, MAX);
    const latch = !this.opening && prev !== 0 && prev * target <= 0;
    const wanted = (latch ? 0 : target) - prev;
    let turn = wanted;
    for (const actor of actors) {
      if (!actor.alive || Math.abs(actor.pos.y - this.pivot.position.y) > 1.8) continue;
      turn = this.sweep(turn, actor.pos, actor.radius ?? 0.28);
      if (actor.hasJoints && actor.pos.distanceToSquared(this.pivot.position) < (this.width + 1.1) ** 2) {
        turn = actor.limitDoorTurn(this, turn);
      }
    }
    if (player?.alive && Math.abs(player.position.y - this.pivot.position.y) < 1.8) {
      turn = this.sweep(turn, player.position, 0.28);
    }
    if (Math.abs(turn - wanted) > 1e-8) {
      // Abbremsen statt jemanden im Türrahmen auf die andere Seite zu drücken.
      this.angle += turn;
      this.velocity = this.closeSpeed = 0;
      this.opening = false;
      this.apply();
      return;
    }
    this.angle += this.velocity * dt;
    if (!this.opening && prev !== 0 && prev * this.angle <= 0) {
      const slam = Math.abs(this.velocity) > 0.5;
      this.angle = this.velocity = this.closeSpeed = 0;
      this.latched = true;
      this.apply();
      if (slam) this.events.emit("door:sound", { name: "door_slam", pos: this.center });
      return;
    }
    // Von der Gegenseite darf ein angelehntes Blatt zunächst durch die Zarge schwingen.
    if (!this.closeSpeed && !(this.opening && this.angle * this.velocity < 0)) {
      this.velocity *= Math.exp(-1.7 * dt);
      this.velocity -= Math.sign(this.velocity) * Math.min(Math.abs(this.velocity), 0.35 * dt);
      if (!this.velocity) this.opening = false;
    }
    if (Math.abs(this.angle) > MAX) {
      this.angle = Math.sign(this.angle) * MAX;
      if (Math.abs(this.velocity) > 1.2) this.events.emit("door:sound", { name: "door_hit", pos: this.center });
      this.velocity *= -0.28;
      this.opening = false;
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
  collide(feet, radius, pushVel, previous = null) {
    if (feet.y > this.pivot.position.y + this.height || feet.y + 1.6 < this.pivot.position.y) return false;
    const p = this.toLocal(feet, _o);
    const half = this.thickness / 2;
    // Bei großen Schritten die Seite am Beginn der Bewegung wahren. Auch
    // ein durch die Wandkorrektur verlängerter Schritt darf nicht tunneln.
    if (previous) {
      const old = this.toLocal(previous, _before);
      if (old.z * p.z <= 0 && Math.abs(old.z) > half) {
        const t = old.z / (old.z - p.z);
        const x = old.x + (p.x - old.x) * t;
        if (x > -radius && x < this.width + radius) {
          // Nur bei einem Seitenwechsel suchen. Auch ein schräger Schritt
          // knapp an der Kante vorbei kann den Körper ins Blatt ziehen.
          let lo = 0, hi = t;
          for (let i = 0; i < 12; i++) {
            const f = (lo + hi) / 2;
            const u = old.x + (p.x - old.x) * f;
            const v = old.z + (p.z - old.z) * f;
            const dx = u - clamp(u, 0, this.width), dz = v - clamp(v, -half, half);
            if (dx * dx + dz * dz >= radius * radius) lo = f;
            else hi = f;
          }
          p.lerpVectors(old, p, hi);
          feet.copy(p).applyAxisAngle(UP, this.pivot.rotation.y).add(this.pivot.position);
        }
      }
    }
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
        const want = side * (into / (this.width * lever)) * 1.35;
        if (this.latched) this.events.emit("door:sound", { name: "door_open", pos: this.center });
        this.latched = false;
        if (Math.abs(want) > Math.abs(this.velocity) || Math.sign(want) !== Math.sign(this.velocity)) {
          this.velocity = want;
          this.opening = false;
          this.closeSpeed = 0;
        }
        this.events.emit("door:moved", { pos: this.center, loudness: clamp(into / 4, 0.15, 0.8), door: this });
      }
    }
    const depth = d < 1e-4 ? radius + half - Math.abs(p.z) : radius - d;
    const push = _d.set(dx, 0, dz).multiplyScalar(depth).applyAxisAngle(UP, this.pivot.rotation.y);
    feet.add(push);
    return true;
  }
}
