// Arme: Zwei-Knochen-IK vom (unsichtbaren) Schulterpunkt zum Handziel, Fingerposen aus den GLB-Clips.
// Rechnet nur mit Welttransformationen der Ruhepose, nie mit angenommenen Knochenachsen.
import * as THREE from "three";
import { clamp } from "../core/math.js";

const _s = new THREE.Vector3(), _e = new THREE.Vector3(), _h = new THREE.Vector3(), _t = new THREE.Vector3();
const _dir = new THREE.Vector3(), _perp = new THREE.Vector3(), _cur = new THREE.Vector3(), _des = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qw = new THREE.Quaternion(), _qp = new THREE.Quaternion();

function setWorldQuaternion(bone, worldQuat) {
  bone.parent.getWorldQuaternion(_qp).invert();
  bone.quaternion.copy(_qp.multiply(worldQuat));
  bone.updateMatrixWorld(true);
}

/** Dreht bone so, dass child in Richtung target liegt. */
function aimBone(bone, child, target) {
  bone.getWorldPosition(_s);
  child.getWorldPosition(_e);
  _cur.subVectors(_e, _s).normalize();
  _des.subVectors(target, _s).normalize();
  _q.setFromUnitVectors(_cur, _des);
  bone.getWorldQuaternion(_qw);
  setWorldQuaternion(bone, _q.multiply(_qw));
}

export class Arm {
  constructor(root, side) {
    this.side = side;
    this.upper = root.getObjectByName(`upperarm_${side}`);
    this.fore = root.getObjectByName(`forearm_${side}`);
    this.hand = root.getObjectByName(`hand_${side}`);
    this.valid = !!(this.upper && this.fore && this.hand);
    if (!this.valid) return;
    root.updateMatrixWorld(true);
    this.rest = [this.upper, this.fore, this.hand].map((b) => ({ q: b.quaternion.clone(), p: b.position.clone() }));
    const a = this.upper.getWorldPosition(new THREE.Vector3());
    const b = this.fore.getWorldPosition(new THREE.Vector3());
    const c = this.hand.getWorldPosition(new THREE.Vector3());
    this.l1 = a.distanceTo(b);
    this.l2 = b.distanceTo(c);
    this.side = side;
    this.shoulder = new THREE.Vector3();
    this.pole = new THREE.Vector3();
    this.setStance("rifle");
  }

  /** Schulterpunkt und Ellbogenrichtung je Waffe. Bei der Pistole stehen die Ellbogen weiter außen, sonst verdecken die Ärmel den Griff. */
  setStance(weapon) {
    const right = this.side === "R";
    if (weapon === "pistol") {
      this.shoulder.set(right ? 0.26 : -0.26, -0.24, 0.06);
      this.pole.set(right ? 1 : -1, -0.6, 0.1).normalize();
    } else {
      this.shoulder.set(right ? 0.2 : -0.17, right ? -0.17 : -0.19, right ? 0.12 : 0.02);
      this.pole.set(right ? 0.55 : -0.35, -1, right ? 0.2 : 0.1).normalize();
    }
  }

  /** target: {position, quaternion} im Welt- (= Kamera-) Raum. */
  solve(target) {
    if (!this.valid) return;
    [this.upper, this.fore, this.hand].forEach((b, i) => { b.quaternion.copy(this.rest[i].q); b.position.copy(this.rest[i].p); });
    _t.copy(target.position);
    const shoulder = _h.copy(this.shoulder);
    const reach = this.l1 + this.l2 - 0.004;
    _dir.subVectors(_t, shoulder);
    let d = _dir.length();
    if (d > reach) { shoulder.addScaledVector(_dir.normalize(), d - reach); d = reach; _dir.subVectors(_t, shoulder); }
    _dir.normalize();
    this.upper.parent.updateMatrixWorld(true);
    this.upper.position.copy(this.upper.parent.worldToLocal(shoulder.clone()));
    this.upper.updateMatrixWorld(true);

    const cos = clamp((this.l1 * this.l1 + d * d - this.l2 * this.l2) / (2 * this.l1 * Math.max(d, 0.01)), -1, 1);
    const sin = Math.sqrt(1 - cos * cos);
    _perp.copy(this.pole).addScaledVector(_dir, -this.pole.dot(_dir)).normalize();
    const elbow = shoulder.clone().addScaledVector(_dir, this.l1 * cos).addScaledVector(_perp, this.l1 * sin);
    const wrist = _t.clone();
    aimBone(this.upper, this.fore, elbow);
    aimBone(this.fore, this.hand, wrist);
    setWorldQuaternion(this.hand, target.quaternion);
  }
}

export class HandPoses {
  constructor(root, clips) {
    this.poses = new Map();
    this.bones = new Map();
    for (const clip of clips ?? []) {
      const pose = new Map();
      for (const track of clip.tracks) {
        const m = /^(.*)\.quaternion$/.exec(track.name);
        if (!m) continue;
        const bone = root.getObjectByName(m[1]);
        if (!bone || /^(upperarm|forearm|hand)_[LR]$/.test(bone.name)) continue;
        pose.set(bone, new THREE.Quaternion().fromArray(track.values, 0));
      }
      this.poses.set(clip.name, pose);
    }
  }
  apply(name, blend = 1) {
    const pose = this.poses.get(name);
    if (!pose) return;
    for (const [bone, q] of pose) {
      if (blend >= 1) bone.quaternion.copy(q);
      else bone.quaternion.slerp(q, blend);
    }
  }
}
