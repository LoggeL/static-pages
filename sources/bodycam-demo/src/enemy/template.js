// Aus dem geladenen enemy.glb eine Vorlage machen: Skelettmaße, Gewehr mit Anker-Transformationen,
// Hüllkugeln für das Frustum-Culling.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { Rig } from './rig.js';

const V = () => new THREE.Vector3();

function fallbackRifle() {
  const g = new THREE.Group();
  g.name = 'enemy_rifle';
  const mat = new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: 0.6, metalness: 0.4 });
  const box = (w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    g.add(m);
  };
  box(0.045, 0.075, 0.34, 0, 0.055, -0.06);
  box(0.025, 0.025, 0.34, 0, 0.07, -0.4);
  box(0.05, 0.05, 0.17, 0, 0.055, -0.3);
  box(0.04, 0.09, 0.23, 0, 0.025, 0.23);
  box(0.03, 0.17, 0.065, 0, -0.07, -0.13);
  box(0.032, 0.09, 0.04, 0, -0.025, 0.015);
  return g;
}

function buildRifle(source) {
  const holder = new THREE.Group();
  holder.name = 'enemy_rifle_holder';
  const rifle = source;
  rifle.removeFromParent();
  rifle.position.set(0, 0, 0);
  rifle.quaternion.identity();
  holder.add(rifle);
  holder.updateMatrixWorld(true);

  const find = n => rifle.getObjectByName(n);
  const at = o => {
    const p = V(), q = new THREE.Quaternion(), s = V();
    o.matrixWorld.decompose(p, q, s);
    return { p, q };
  };
  // Mündung muss nach -Z zeigen (Vertrag). Falls das Modell anders herum liegt, nachdrehen.
  const muzzleNode = find('enemy_rifle_muzzle');
  if (muzzleNode) {
    const m = at(muzzleNode).p;
    const ax = Math.abs(m.x), ay = Math.abs(m.y), az = Math.abs(m.z);
    if (!(m.z < 0 && az >= ax && az >= ay)) {
      if (az >= ax && az >= ay) rifle.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
      else if (ax >= ay) rifle.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), m.x > 0 ? Math.PI / 2 : -Math.PI / 2);
      else rifle.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), m.y > 0 ? -Math.PI / 2 : Math.PI / 2);
      holder.updateMatrixWorld(true);
    }
  }

  const verts = [];
  const v = V();
  holder.traverse(o => {
    if (!o.isMesh) return;
    const pos = o.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) verts.push(v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).clone());
  });
  const box = new THREE.Box3().setFromPoints(verts);
  const back = verts.filter(p => p.z > box.max.z - 0.03);
  const butt = V().set(0, back.reduce((s, p) => s + p.y, 0) / (back.length || 1), box.max.z);
  let sightY = -Infinity;
  for (const p of verts) if (p.z < 0.02) sightY = Math.max(sightY, p.y);
  if (!Number.isFinite(sightY)) sightY = 0.1;
  sightY = Math.min(Math.max(sightY, 0.05), 0.16);

  const defaults = {
    // Falls Anker fehlen: Handgelenke hinter dem Griff bzw. unter dem Handschutz.
    enemy_rifle_hand_R: { p: new THREE.Vector3(0.03, 0.0, 0.07), q: new THREE.Quaternion() },
    enemy_rifle_hand_L: { p: new THREE.Vector3(-0.045, -0.01, -0.25), q: new THREE.Quaternion() },
    enemy_rifle_muzzle: { p: new THREE.Vector3(0, 0.07, box.min.z), q: new THREE.Quaternion() },
  };
  const anchor = n => (find(n) ? at(find(n)) : defaults[n]);
  const muzzle = anchor('enemy_rifle_muzzle').p;
  const info = {
    anchorR: anchor('enemy_rifle_hand_R'),
    anchorL: anchor('enemy_rifle_hand_L'),
    hasAnchors: !!(find('enemy_rifle_hand_R') && find('enemy_rifle_hand_L')),
    muzzle,
    butt,
    sightY,
    // Griff, Mündung, Schaft, Magazinboden, Visier (für die fallende Waffe)
    points: [
      V(), muzzle.clone(), butt.clone(),
      V().set(0, Math.max(box.min.y, -0.2) + 0.02, -0.13),
      V().set(0.015, sightY, -0.12),
    ],
  };
  return { holder, info };
}

export function createTemplate(gltf) {
  const container = new THREE.Group();
  container.add(SkeletonUtils.clone(gltf.scene));
  container.updateMatrixWorld(true);
  const source = container.getObjectByName('enemy_rifle') || gltf.rifle?.clone(true) || fallbackRifle();
  const { holder: rifle, info: rifleInfo } = buildRifle(source);
  const rig = new Rig(container);

  // Ruhehaltung der Hände: ohne Anker (Ersatzgewehr) Orientierung aus der Ruhepose ableiten.
  if (!rifleInfo.hasAnchors) {
    for (const [anchor, hand, fore, palm] of [
      [rifleInfo.anchorR, 13, 12, new THREE.Vector3(-0.1, -0.2, -1)],
      [rifleInfo.anchorL, 9, 8, new THREE.Vector3(0.35, 0.15, -1)],
    ]) {
      const dir = rig.restPos[hand].clone().sub(rig.restPos[fore]).normalize();
      anchor.q.setFromUnitVectors(dir, palm.normalize()).multiply(rig.restQ[hand]);
    }
  }

  const skinInfo = [];
  container.updateMatrixWorld(true);
  container.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const inverse = o.matrixWorld.clone().invert();
    const scale = new THREE.Vector3().setFromMatrixScale(o.matrixWorld).x || 1;
    skinInfo.push({ inverse, center: new THREE.Vector3(0, 0.9, 0).applyMatrix4(inverse), radius: 1.35 / scale });
  });
  return { container, rig, rifle, rifleInfo, skinInfo };
}
