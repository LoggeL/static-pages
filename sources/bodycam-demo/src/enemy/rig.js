// Skelett ohne Annahmen über lokale Knochenachsen: Alles wird aus den Welttransformationen der Ruhepose
// berechnet. Eine Pose ist je Knochen eine Weltdrehung D relativ zur Ruhelage (im Modellraum, Y oben,
// Gesicht +Z) plus die Position der Hüfte. Daraus folgen Gelenkpositionen (FK) und lokale Quaternionen.
import * as THREE from 'three';

export const BONE_NAMES = [
  'root', 'hips', 'spine', 'chest', 'neck', 'head',
  'shoulder_L', 'upperarm_L', 'forearm_L', 'hand_L',
  'shoulder_R', 'upperarm_R', 'forearm_R', 'hand_R',
  'thigh_L', 'shin_L', 'foot_L', 'toe_L',
  'thigh_R', 'shin_R', 'foot_R', 'toe_R',
];
export const B = {
  root: 0, hips: 1, spine: 2, chest: 3, neck: 4, head: 5,
  shoulderL: 6, upperarmL: 7, forearmL: 8, handL: 9,
  shoulderR: 10, upperarmR: 11, forearmR: 12, handR: 13,
  thighL: 14, shinL: 15, footL: 16, toeL: 17,
  thighR: 18, shinR: 19, footR: 20, toeR: 21,
};
export const PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 3, 10, 11, 12, 1, 14, 15, 16, 1, 18, 19, 20];
export const BONE_COUNT = BONE_NAMES.length;

export function findBones(root) {
  const map = new Map();
  root.traverse(o => { if (o.isSkinnedMesh) for (const b of o.skeleton.bones) if (!map.has(b.name)) map.set(b.name, b); });
  return BONE_NAMES.map(name => {
    const bone = map.get(name) || root.getObjectByName(name);
    if (!bone) throw new Error(`Enemy model: bone "${name}" is missing`);
    return bone;
  });
}

export class Rig {
  // container: Object3D im Ursprung ohne Drehung, das den Modellklon enthält.
  constructor(container) {
    container.position.set(0, 0, 0);
    container.quaternion.identity();
    container.updateMatrixWorld(true);
    let bones = findBones(container);

    // Blickrichtung der Ruhepose aus den Füßen ableiten und auf +Z drehen, falls nötig.
    const w = i => bones[i].getWorldPosition(new THREE.Vector3());
    const fwd = w(B.toeL).sub(w(B.footL)).add(w(B.toeR).sub(w(B.footR)));
    fwd.y = 0;
    this.modelYawFix = 0;
    if (fwd.lengthSq() > 1e-6) {
      const h = Math.atan2(fwd.x, fwd.z);
      if (Math.abs(h) > 0.3) this.modelYawFix = -Math.round(h / (Math.PI / 2)) * (Math.PI / 2);
    }
    if (this.modelYawFix) {
      for (const child of container.children) {
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.modelYawFix);
        child.position.applyQuaternion(q);
        child.quaternion.premultiply(q);
      }
      container.updateMatrixWorld(true);
      bones = findBones(container);
    }

    this.restPos = [];
    this.restQ = [];
    this.parentQ = [];
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (let i = 0; i < BONE_COUNT; i++) {
      bones[i].matrixWorld.decompose(p, q, s);
      this.restPos.push(p.clone());
      this.restQ.push(q.clone());
      const pq = new THREE.Quaternion();
      if (bones[i].parent) bones[i].parent.matrixWorld.decompose(p, pq, s);
      this.parentQ.push(pq);
    }
    this.hipsParentInv = bones[B.hips].parent.matrixWorld.clone().invert();
    this.off = this.restPos.map((v, i) => (PARENT[i] < 0 ? v.clone() : v.clone().sub(this.restPos[PARENT[i]])));
    this.rootRestPos = this.restPos[0].clone();

    const d = (a, b) => this.restPos[a].distanceTo(this.restPos[b]);
    this.thighLen = (d(B.thighL, B.shinL) + d(B.thighR, B.shinR)) / 2;
    this.shinLen = (d(B.shinL, B.footL) + d(B.shinR, B.footR)) / 2;
    this.upperLen = (d(B.upperarmL, B.forearmL) + d(B.upperarmR, B.forearmR)) / 2;
    this.foreLen = (d(B.forearmL, B.handL) + d(B.forearmR, B.handR)) / 2;
    this.ankleH = (this.restPos[B.footL].y + this.restPos[B.footR].y) / 2;
    this.hipY = this.restPos[B.hips].y;
    this.stanceHalf = Math.max(0.08, Math.abs(this.restPos[B.footL].x - this.restPos[B.footR].x) / 2);
    const toe = this.restPos[B.toeL].clone().sub(this.restPos[B.footL]);
    this.footLen = Math.max(0.08, Math.hypot(toe.x, toe.z));
    this.height = Math.max(1.6, this.restPos[B.head].y + 0.2);
    this.headTop = new THREE.Vector3(0, this.height - this.restPos[B.head].y, 0.02);
  }
}

export class Pose {
  constructor() {
    this.D = Array.from({ length: BONE_COUNT }, () => new THREE.Quaternion());
    this.P = Array.from({ length: BONE_COUNT }, () => new THREE.Vector3());
  }
  // Positionen ab Knochen "from" neu berechnen; P[hips] muss gesetzt sein.
  fk(rig, from = 2, to = BONE_COUNT) {
    this.P[0].copy(rig.rootRestPos);
    for (let i = from; i < to; i++) this.fkBone(rig, i);
  }
  fkBone(rig, i) {
    const par = PARENT[i];
    return this.P[i].copy(rig.off[i]).applyQuaternion(this.D[par]).add(this.P[par]);
  }
  copy(o) {
    for (let i = 0; i < BONE_COUNT; i++) { this.D[i].copy(o.D[i]); this.P[i].copy(o.P[i]); }
    return this;
  }
}

const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
export function applyPose(rig, pose, bones) {
  bones[B.hips].position.copy(pose.P[B.hips]).applyMatrix4(rig.hipsParentInv);
  for (let i = 1; i < BONE_COUNT; i++) {
    _qa.copy(pose.D[PARENT[i]]).multiply(rig.parentQ[i]).invert();
    _qb.copy(pose.D[i]).multiply(rig.restQ[i]);
    bones[i].quaternion.copy(_qa.multiply(_qb)).normalize();
  }
}
