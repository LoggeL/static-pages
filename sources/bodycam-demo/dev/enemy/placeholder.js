// Platzhalter für enemy.glb: Skinned Mesh mit den Vertragsnamen (Knochen, Materialien, Gewehr, Anker).
// Die Knochen haben absichtlich Blender-artige lokale Achsen (+Y zum Kind, mit Verdrehung), damit die KI
// nichts über lokale Achsen annehmen kann.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const JOINTS = {
  root: [0, 0, 0], hips: [0, 0.98, 0], spine: [0, 1.11, -0.01], chest: [0, 1.28, -0.015], neck: [0, 1.53, -0.02], head: [0, 1.63, -0.005],
  shoulder_L: [0.045, 1.47, -0.02], upperarm_L: [0.185, 1.46, -0.02], forearm_L: [0.378, 1.23, -0.028], hand_L: [0.551, 1.023, -0.005],
  thigh_L: [0.097, 0.95, 0], shin_L: [0.102, 0.52, 0.008], foot_L: [0.107, 0.092, -0.025], toe_L: [0.115, 0.028, 0.115],
};
const CHAIN = {
  root: null, hips: 'root', spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck',
  shoulder_L: 'chest', upperarm_L: 'shoulder_L', forearm_L: 'upperarm_L', hand_L: 'forearm_L',
  thigh_L: 'hips', shin_L: 'thigh_L', foot_L: 'shin_L', toe_L: 'foot_L',
};
for (const k of Object.keys(JOINTS)) {
  if (!k.endsWith('_L')) continue;
  const r = k.replace('_L', '_R'), p = JOINTS[k];
  JOINTS[r] = [-p[0], p[1], p[2]];
  CHAIN[r] = CHAIN[k].replace('_L', '_R');
}
const TIP = { root: 'hips', hips: 'spine', spine: 'chest', chest: 'neck', neck: 'head' };

function rest(name) { return V(...JOINTS[name]); }
function boneDir(name) {
  if (TIP[name]) return rest(TIP[name]).sub(rest(name));
  if (name === 'head') return V(0, 1, 0);
  const child = Object.keys(CHAIN).find(k => CHAIN[k] === name);
  if (child) return rest(child).sub(rest(name));
  if (name.startsWith('hand')) return rest(name).sub(rest(CHAIN[name]));
  return V(0, 0, 1);
}

export function createPlaceholderEnemy() {
  const bones = {}, worldQ = {};
  const order = Object.keys(CHAIN).sort((a, b) => depth(a) - depth(b));
  function depth(n) { return CHAIN[n] ? 1 + depth(CHAIN[n]) : 0; }
  let k = 0;
  for (const name of order) {
    const bone = new THREE.Bone();
    bone.name = name;
    const dir = boneDir(name).normalize();
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
    q.multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), 0.7 * ((k++ % 5) - 2)));
    worldQ[name] = q;
    const par = CHAIN[name];
    if (par) {
      const inv = worldQ[par].clone().invert();
      bone.position.copy(rest(name).sub(rest(par)).applyQuaternion(inv));
      bone.quaternion.copy(inv.multiply(q));
      bones[par].add(bone);
    } else bone.quaternion.copy(q);
    bones[name] = bone;
  }
  const list = order.map(n => bones[n]);
  const index = Object.fromEntries(order.map((n, i) => [n, i]));

  const mats = {
    mat_outfit: new THREE.MeshStandardMaterial({ name: 'mat_outfit', color: 0x4d5340, roughness: 0.92 }),
    mat_gear: new THREE.MeshStandardMaterial({ name: 'mat_gear', color: 0x2a2b27, roughness: 0.8 }),
    mat_skin: new THREE.MeshStandardMaterial({ name: 'mat_skin', color: 0xb98a6a, roughness: 0.7 }),
    mat_boots: new THREE.MeshStandardMaterial({ name: 'mat_boots', color: 0x2b221b, roughness: 0.75 }),
  };
  const parts = { mat_outfit: [], mat_gear: [], mat_skin: [], mat_boots: [] };

  // Geometrie an Knochen binden; nahe am Elternende weich überblenden.
  function skin(mat, geo, bone, blendFrom = null, from = null, to = null) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.getAttribute('position');
    const si = new Uint16Array(pos.count * 4), sw = new Float32Array(pos.count * 4);
    const p = V(), ab = from ? to.clone().sub(from) : null;
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i);
      let w = 1;
      if (blendFrom) {
        const t = p.clone().sub(from).dot(ab) / ab.lengthSq();
        w = THREE.MathUtils.clamp(0.5 + t / 0.34, 0.5, 1);
      }
      si.set([index[bone], blendFrom ? index[blendFrom] : 0, 0, 0], i * 4);
      sw.set([w, 1 - w, 0, 0], i * 4);
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.deleteAttribute('uv');
    parts[mat].push(g);
  }
  function tube(mat, bone, from, to, r0, r1, blend = null) {
    const a = Array.isArray(from) ? V(...from) : from, b = Array.isArray(to) ? V(...to) : to;
    const dir = b.clone().sub(a), len = dir.length();
    dir.normalize();
    const g = new THREE.CylinderGeometry(r1, r0, len, 12, 6, true);
    g.translate(0, len / 2, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir);
    g.applyQuaternion(q);
    g.translate(a.x, a.y, a.z);
    skin(mat, g, bone, blend, a, b);
    for (const [p, r, bl] of [[a, r0, blend], [b, r1, null]]) {
      const s = new THREE.SphereGeometry(r * 0.995, 12, 8);
      s.translate(p.x, p.y, p.z);
      skin(mat, s, bone, bl, a, b);
    }
  }
  function box(mat, bone, w, h, d, x, y, z, rx = 0, ry = 0) {
    const g = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
    g.rotateX(rx);
    g.rotateY(ry);
    g.translate(x, y, z);
    skin(mat, g, bone);
  }
  function ball(mat, bone, r, x, y, z, sx = 1, sy = 1, sz = 1, half = false) {
    const g = new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, half ? Math.PI * 0.55 : Math.PI);
    g.scale(sx, sy, sz);
    g.translate(x, y, z);
    skin(mat, g, bone);
  }

  tube('mat_outfit', 'hips', [-0.075, 0.96, -0.005], [0.075, 0.96, -0.005], 0.115, 0.115);
  tube('mat_outfit', 'spine', [0, 1.04, -0.005], [0, 1.22, -0.01], 0.128, 0.138, 'hips');
  tube('mat_outfit', 'chest', [0, 1.26, -0.01], [0, 1.42, -0.02], 0.142, 0.15, 'spine');
  tube('mat_outfit', 'chest', [-0.12, 1.42, -0.02], [0.12, 1.42, -0.02], 0.082, 0.082);
  box('mat_gear', 'chest', 0.3, 0.3, 0.075, 0, 1.31, 0.125);
  box('mat_gear', 'chest', 0.3, 0.32, 0.06, 0, 1.31, -0.15);
  for (const x of [-0.095, 0, 0.095]) box('mat_gear', 'chest', 0.082, 0.13, 0.055, x, 1.23, 0.18);
  box('mat_gear', 'chest', 0.09, 0.06, 0.2, 0.14, 1.475, -0.02);
  box('mat_gear', 'chest', 0.09, 0.06, 0.2, -0.14, 1.475, -0.02);
  box('mat_gear', 'hips', 0.31, 0.06, 0.25, 0, 1.01, -0.005);
  box('mat_gear', 'hips', 0.1, 0.16, 0.08, -0.17, 0.92, 0.01);
  tube('mat_skin', 'neck', [0, 1.5, -0.015], [0, 1.63, -0.005], 0.056, 0.05);
  tube('mat_gear', 'neck', [0, 1.54, -0.012], [0, 1.61, -0.006], 0.064, 0.062);
  ball('mat_gear', 'head', 0.1, 0, 1.695, 0.01, 0.98, 1.1, 1.02);
  box('mat_skin', 'head', 0.1, 0.035, 0.03, 0, 1.71, 0.1);
  box('mat_gear', 'head', 0.018, 0.012, 0.012, 0.028, 1.711, 0.119);
  box('mat_gear', 'head', 0.018, 0.012, 0.012, -0.028, 1.711, 0.119);
  box('mat_gear', 'head', 0.03, 0.045, 0.035, 0, 1.675, 0.112);
  ball('mat_gear', 'head', 0.135, 0, 1.722, 0.002, 1, 0.9, 1.08, true);
  for (const [s, sx] of [['_L', 1], ['_R', -1]]) {
    tube('mat_outfit', 'shoulder' + s, [0.07 * sx, 1.46, -0.02], rest('upperarm' + s), 0.07, 0.072);
    tube('mat_outfit', 'upperarm' + s, rest('upperarm' + s), rest('forearm' + s), 0.066, 0.052, 'shoulder' + s);
    tube('mat_outfit', 'forearm' + s, rest('forearm' + s), rest('hand' + s), 0.052, 0.034, 'upperarm' + s);
    const dir = rest('hand' + s).sub(rest('forearm' + s)).normalize();
    const w = rest('hand' + s);
    tube('mat_gear', 'hand' + s, w, w.clone().addScaledVector(dir, 0.085), 0.034, 0.03);
    tube('mat_gear', 'hand' + s, w.clone().addScaledVector(dir, 0.085), w.clone().addScaledVector(dir, 0.1).add(V(-0.04 * sx, -0.02, 0.02)), 0.024, 0.018);
    tube('mat_outfit', 'thigh' + s, rest('thigh' + s), rest('shin' + s), 0.092, 0.062, 'hips');
    tube('mat_outfit', 'shin' + s, rest('shin' + s), rest('foot' + s).add(V(0, 0.06, 0)), 0.066, 0.052, 'thigh' + s);
    box('mat_gear', 'shin' + s, 0.095, 0.13, 0.05, 0.102 * sx, 0.5, 0.075);
    box('mat_gear', 'thigh' + s, 0.07, 0.16, 0.1, 0.19 * sx, 0.72, 0);
    box('mat_boots', 'foot' + s, 0.115, 0.1, 0.17, 0.108 * sx, 0.055, 0.0);
    tube('mat_boots', 'foot' + s, rest('foot' + s).add(V(0, 0.12, 0)), rest('foot' + s), 0.058, 0.062);
    box('mat_boots', 'toe' + s, 0.11, 0.065, 0.1, 0.115 * sx, 0.034, 0.133);
  }

  const scene = new THREE.Group();
  scene.name = 'placeholder';
  const armature = new THREE.Group();
  armature.name = 'enemy_rig';
  scene.add(armature);
  armature.add(bones.root);
  scene.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(list);
  for (const [name, geos] of Object.entries(parts)) {
    const mesh = new THREE.SkinnedMesh(mergeGeometries(geos), mats[name]);
    mesh.name = 'body_' + name.slice(4);
    armature.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(skeleton);
  }

  // ---------- Gewehr ----------
  const rifle = new THREE.Group();
  rifle.name = 'enemy_rifle';
  const steel = new THREE.MeshStandardMaterial({ name: 'mat_rifle_steel', color: 0x22211f, roughness: 0.45, metalness: 0.7 });
  const wood = new THREE.MeshStandardMaterial({ name: 'mat_rifle_wood', color: 0x5a3317, roughness: 0.6 });
  const part = (mat, w, h, d, x, y, z, rx = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.rotation.x = rx;
    rifle.add(m);
  };
  part(steel, 0.044, 0.062, 0.3, 0, 0.056, -0.06);
  part(steel, 0.038, 0.02, 0.2, 0, 0.095, -0.03);
  part(wood, 0.052, 0.052, 0.18, 0, 0.055, -0.3);
  part(steel, 0.02, 0.02, 0.2, 0, 0.09, -0.31);
  part(steel, 0.022, 0.022, 0.25, 0, 0.062, -0.5);
  part(steel, 0.03, 0.03, 0.05, 0, 0.062, -0.615);
  part(steel, 0.012, 0.06, 0.018, 0, 0.098, -0.53);
  part(steel, 0.02, 0.022, 0.02, 0, 0.112, -0.13);
  part(wood, 0.036, 0.085, 0.24, 0, 0.026, 0.21, 0.14);
  part(steel, 0.038, 0.12, 0.018, 0, 0.012, 0.335, 0.14);
  part(wood, 0.03, 0.095, 0.042, 0, -0.022, 0.02, 0.35);
  part(steel, 0.03, 0.09, 0.07, 0, -0.01, -0.12, -0.15);
  part(steel, 0.03, 0.09, 0.066, 0, -0.09, -0.142, -0.42);

  const frame = (dir, palm) => {
    const y = dir.clone().normalize();
    const z = palm.clone().addScaledVector(y, -palm.dot(y)).normalize();
    const x = y.clone().cross(z);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  };
  const anchor = (name, p, q) => {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.copy(p);
    if (q) o.quaternion.copy(q);
    rifle.add(o);
  };
  anchor('enemy_rifle_muzzle', V(0, 0.062, -0.645));
  for (const [side, hand, wrist, dirGrip, palmGrip, sx] of [
    ['R', 'hand_R', V(0.03, -0.014, 0.068), V(-0.18, -0.3, -0.93), V(-1, 0.1, 0), -1],
    ['L', 'hand_L', V(-0.052, 0.0, -0.245), V(0.5, 0.05, -0.86), V(0.4, 0.9, 0.1), 1],
  ]) {
    const restDir = rest(hand).sub(rest('forearm_' + side)).normalize();
    const restPalm = V(-0.766 * sx, -0.643, 0);
    const D = frame(dirGrip, palmGrip).multiply(frame(restDir, restPalm).invert());
    anchor('enemy_rifle_hand_' + side, wrist, D.multiply(worldQ[hand]));
  }
  scene.add(rifle);
  rifle.position.set(0.6, 0, 0); // liegt in der Datei neben der Figur
  return { scene, animations: [] };
}
