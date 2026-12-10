// Pruefseite: laedt die fertige viewmodel.glb wie die Engine (GLTFLoader + DRACOLoader, RoomEnvironment),
// setzt die Handposen aus den Clips, loest die 2-Knochen-IK auf die Anker und misst die Abweichungen.
// ?view=hip_rifle|ads_rifle|hip_pistol|ads_pistol|reload_rifle|reload_pistol|rest
// ?view=pose&p=<name>&cam=0|1|2
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { armBones, solveArm } from './armik.js';
import PRE from './presets.json';

const q = new URLSearchParams(location.search);
const view = q.get('view') || 'hip_rifle';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = q.get('shadow') !== '0';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x77736d);
const pm = new THREE.PMREMGenerator(renderer);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const sun = new THREE.DirectionalLight(0xfff0dd, 2.2);
sun.position.set(-0.5, 0.9, 0.35);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -0.8, right: 0.8, top: 0.8, bottom: -0.8, near: 0.01, far: 3 });
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.002;
scene.add(sun);

const camera = new THREE.PerspectiveCamera(82, innerWidth / innerHeight, 0.012, 20);
scene.add(camera);

const draco = new DRACOLoader().setDecoderPath('draco/');
const loader = new GLTFLoader().setDRACOLoader(draco);

const RIFLE_R = ['rifle_hand_R', 'grip_trigger_R'], RIFLE_L = ['rifle_hand_L', 'grip_handguard_L'];
const PIST_R = ['pistol_hand_R', 'grip_pistol_R'], PIST_L = ['pistol_hand_L', 'grip_pistol_support_L'];
const FP = {
  hip_rifle: ['rifle', 'rifle_hip', RIFLE_L, RIFLE_R], ads_rifle: ['rifle', 'rifle_ads', RIFLE_L, RIFLE_R],
  hip_pistol: ['pistol', 'pistol_hip', PIST_L, PIST_R], ads_pistol: ['pistol', 'pistol_ads', PIST_L, PIST_R],
  reload_rifle: ['rifle', 'rifle_reload', ['rifle_mag_grab', 'grip_mag_L'], RIFLE_R],
  reload_pistol: ['pistol', 'pistol_reload', ['pistol_mag_grab', 'grip_mag_L'], PIST_R],
};
const CLOSE = {
  trigger_R: ['rifle', null, RIFLE_R, [0, 0.01, -0.035], [[0.42, 0.05, -0.12], [-0.40, 0.04, -0.10], [0.05, 0.30, 0.30]]],
  handguard_L: ['rifle', RIFLE_L, null, [0, 0.045, -0.27], [[-0.42, 0.18, -0.10], [0.32, -0.14, -0.30], [-0.10, 0.30, 0.30]]],
  mag_L: ['rifle', ['rifle_mag_grab', 'grip_mag_L'], null, [0, -0.085, -0.11], [[-0.44, 0.06, -0.12], [0.36, -0.02, -0.30], [-0.15, -0.10, -0.40]]],
  charge_L: ['rifle', ['rifle_charge_grab', 'grip_charge_L'], null, [-0.02, 0.07, 0.04], [[-0.30, 0.30, 0.22], [0.05, 0.25, 0.35], [-0.40, 0.12, -0.05]]],
  pistol_both: ['pistol', PIST_L, PIST_R, [0, -0.015, -0.02], [[-0.40, 0.08, -0.14], [0.34, 0.02, -0.20], [0.0, 0.22, 0.32]]],
};

function vec(a) { return new THREE.Vector3().fromArray(a); }

loader.load('viewmodel.glb', (gltf) => {
  const root = gltf.scene;
  scene.add(root);
  const get = (n) => {
    const o = root.getObjectByName(n);
    if (!o) throw new Error('Knoten fehlt: ' + n);
    return o;
  };
  const report = { nodes: 0, clips: gltf.animations.map((a) => a.name), missing: [], err: {}, reach: {} };
  const need = [];
  for (const w of ['rifle', 'pistol']) {
    for (const n of ['root', 'muzzle', 'sight', 'mag', 'ejection', 'light', 'hand_R', 'hand_L', 'mag_grab', 'dot', 'charging']) need.push(`${w}_${n}`);
  }
  need.push('pistol_slide', 'casing_rifle', 'casing_pistol', 'arms_rig', 'rifle_bolt');
  for (const s of ['R', 'L']) {
    for (const b of ['upperarm', 'forearm', 'hand']) need.push(`${b}_${s}`);
    for (const f of ['thumb', 'index', 'middle', 'ring', 'pinky']) for (const k of [1, 2, 3]) need.push(`${f}_0${k}_${s}`);
  }
  report.missing = need.filter((n) => !root.getObjectByName(n));
  root.traverse((o) => {
    report.nodes++;
    if (o.isMesh) {
      o.frustumCulled = false;
      o.castShadow = o.receiveShadow = !/glass|lens|dot/.test(o.name);
    }
  });

  if (q.get('nonormal')) root.traverse((o) => { if (o.isMesh) o.material.normalMap = null; });
  if (q.get('flat')) root.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color: 0x888888 }); });
  const arms = { R: armBones(root, 'R'), L: armBones(root, 'L') };
  report.lengths = { upper: +arms.R.l1.toFixed(4), fore: +arms.R.l2.toFixed(4) };
  const clips = Object.fromEntries(gltf.animations.map((a) => [a.name, a]));
  const applyPose = (name) => {
    for (const t of clips[name].tracks) {
      const [bone, prop] = t.name.split('.');
      get(bone)[prop].fromArray(t.values, 0);
    }
  };

  const meshOf = { R: get('arm_R'), L: get('arm_L') };
  const weapons = { rifle: get('rifle_root'), pistol: get('pistol_root') };
  get('casing_rifle').visible = get('casing_pistol').visible = false;

  const place = (weapon, cfg) => {
    for (const [k, o] of Object.entries(weapons)) o.visible = k === weapon;
    const w = weapons[weapon];
    w.position.set(0, 0, 0);
    w.rotation.set(0, 0, 0);
    if (cfg) {
      w.position.fromArray(cfg.pos);
      w.rotation.set(...cfg.rot.map(THREE.MathUtils.degToRad), 'YXZ');
    }
    root.updateMatrixWorld(true);
  };

  const hand = (side, spec, shoulder, pole) => {
    meshOf[side].visible = !!spec;
    if (!spec) return;
    const [anchorName, pose] = spec;
    applyPose(pose);
    const a = get(anchorName);
    const arm = arms[side];
    const wrist = new THREE.Vector3().setFromMatrixPosition(a.matrixWorld);
    report.reach[side] = +wrist.distanceTo(shoulder).toFixed(3);
    solveArm(arm, shoulder, a.matrixWorld, pole);
    root.updateMatrixWorld(true);
    // groesste Abweichung der 16 Matrixelemente Knochen <-> Anker
    let m = 0;
    for (let i = 0; i < 16; i++) m = Math.max(m, Math.abs(arm.hand.matrixWorld.elements[i] - a.matrixWorld.elements[i]));
    report.err[anchorName] = +m.toFixed(6);
  };

  if (FP[view]) {
    const [weapon, cfg, left, right] = FP[view];
    place(weapon, PRE[cfg]);
    hand('R', right, vec(PRE.shoulderR), vec(PRE.poleR));
    hand('L', left, vec(PRE.shoulderL), vec(PRE.poleL));
    // Zielpruefung: wo liegen sight, muzzle, dot auf dem Bildschirm (0..1)?
    for (const n of ['muzzle', 'sight', 'dot']) {
      const p = get(`${weapon}_${n}`).getWorldPosition(new THREE.Vector3());
      const s = p.clone().project(camera);
      report[n] = { world: p.toArray().map((v) => +v.toFixed(4)), screen: [+(s.x * 0.5 + 0.5).toFixed(3), +(0.5 - s.y * 0.5).toFixed(3)] };
    }
  } else if (view === 'pose') {
    const [weapon, left, right, tgt, cams] = CLOSE[q.get('p') || 'trigger_R'];
    place(weapon, null);
    const t = vec(tgt);
    const sh = (s) => new THREE.Vector3(s * 0.2, -0.18, 0.42).add(t);
    hand('R', right, sh(1), new THREE.Vector3(0.6, -1, 0.2));
    hand('L', left, sh(-1), new THREE.Vector3(-0.6, -1, 0.2));
    camera.fov = 25;
    camera.updateProjectionMatrix();
    camera.position.copy(t).add(vec(cams[+(q.get('cam') || 0)]));
    camera.lookAt(t);
  } else {
    // Ruhelage: Arme unverformt, schraeg von oben
    for (const o of Object.values(weapons)) o.visible = false;
    camera.fov = 40;
    camera.updateProjectionMatrix();
    camera.position.set(0.55, 0.45, 0.25);
    camera.lookAt(0, -0.05, -0.3);
  }
  window.__report = report;
  renderer.render(scene, camera);
  requestAnimationFrame(() => {
    renderer.render(scene, camera);
    report.tris = renderer.info.render.triangles;
    report.calls = renderer.info.render.calls;
    window.__ready = true;
  });
}, undefined, (e) => {
  window.__report = { error: String(e) };
  window.__ready = true;
});
