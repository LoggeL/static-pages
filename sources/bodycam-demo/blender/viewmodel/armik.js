// Referenz-IK fuer viewmodel.glb: Schulter -> Hand-Anker, Hand liegt exakt auf dem Anker.
// Das Handgelenk ist im Modell ein Kugelgelenk (Handschuh starr zur Hand, Buendchen starr zum Unterarm):
// jede Zwei-Knochen-IK passt, die die Hand-Weltdrehung exakt auf den Anker setzt.
// Verwendung:
//   const arm = armBones(gltf.scene, 'R');
//   solveArm(arm, shoulderWorld, anchor.matrixWorld, poleWorld);   // je Frame, nach Waffen-Transform
import * as THREE from 'three';

const _t = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _x = new THREE.Vector3();

export function armBones(root, side) {
  const get = (n) => {
    const o = root.getObjectByName(`${n}_${side}`);
    if (!o) throw new Error(`Knochen fehlt: ${n}_${side}`);
    return o;
  };
  const upper = get('upperarm'), fore = get('forearm'), hand = get('hand');
  return { upper, fore, hand, l1: fore.position.length(), l2: hand.position.length() };
}

function basis(y, z, out) {
  const zz = z.clone().addScaledVector(y, -z.dot(y)).normalize();
  _x.crossVectors(y, zz);
  return out.setFromRotationMatrix(_m.makeBasis(_x, y, zz));
}

export function solveArm(arm, shoulder, target, pole) {
  const { upper, fore, hand, l1, l2 } = arm;
  const W = new THREE.Vector3(), Qh = new THREE.Quaternion();
  target.decompose(W, Qh, _s);
  const S = shoulder.clone();
  const u = W.clone().sub(S);
  let d = u.length();
  u.divideScalar(d);
  const max = l1 + l2 - 0.0005, min = Math.abs(l1 - l2) + 0.001;
  if (d > max) { S.addScaledVector(u, d - max); d = max; }          // Schulter schiebt mit (Reichweite)
  if (d < min) { S.addScaledVector(u, d - min); d = min; }
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(l1 * l1 - a * a, 0));
  const p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize();
  const E = S.clone().addScaledVector(u, a).addScaledVector(p, h);

  const yu = E.clone().sub(S).normalize();
  const zu = p.clone().addScaledVector(yu, -p.dot(yu)).normalize().negate();
  const Qu = basis(yu, zu, new THREE.Quaternion());

  const yf = W.clone().sub(E).normalize();
  const zf = zu.clone().applyQuaternion(_q.setFromUnitVectors(yu, yf));
  const Qf = basis(yf, zf, new THREE.Quaternion());

  const parent = upper.parent;
  parent.updateWorldMatrix(true, false);
  upper.position.copy(parent.worldToLocal(_t.copy(S)));
  parent.getWorldQuaternion(_q);
  upper.quaternion.copy(_q.invert()).multiply(Qu);
  fore.quaternion.copy(Qu).invert().multiply(Qf);
  hand.quaternion.copy(Qf).invert().multiply(Qh);
  upper.updateWorldMatrix(false, true);
  return { elbow: E, shoulder: S };
}
