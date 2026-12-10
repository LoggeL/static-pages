// Testseite: Bildfolgen als Kontaktbogen (?scene=walk|combatwalk|run|strafe|aim|crouch|reload|hit|ragdoll|turn|poses),
// freies Spiel (?scene=play, WASD/Maus/Klick) und Dauertest (?scene=sim).
// Server: python3 -m http.server 8953 --bind 127.0.0.1 (im Repo-Wurzelverzeichnis)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { EnemyManager } from '../../src/enemy/manager.js';
import { createPlaceholderEnemy } from './placeholder.js';
import { createTestWorld, createEvents } from './testworld.js';
import { runSim } from './simcore.js';

const params = new URLSearchParams(location.search);
const scene3 = params.get('scene') || 'play';
const view = params.get('view') || 'side';
const MODEL_URL = '/public/bodycam-demo/assets/models/enemy.glb';

async function loadEnemy() {
  if (params.get('model') !== 'placeholder') {
    const head = await fetch(MODEL_URL, { method: 'HEAD', cache: 'no-store' }).catch(() => null);
    if (head?.ok) {
      const loader = new GLTFLoader();
      loader.setDRACOLoader(new DRACOLoader().setDecoderPath('/sources/bodycam-demo/node_modules/three/examples/jsm/libs/draco/gltf/'));
      const gltf = await loader.loadAsync(MODEL_URL);
      gltf.isReal = true;
      return gltf;
    }
  }
  return createPlaceholderEnemy();
}

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9aa1a8);
scene.add(new THREE.HemisphereLight(0xe4ecff, 0x5a5044, 1.6));
const sun = new THREE.DirectionalLight(0xfff1da, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.5, far: 30 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 0.02;
scene.add(sun, sun.target);

const events = createEvents();
const world = createTestWorld(events);

function checker() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#7d776c'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#6a655c'; g.fillRect(0, 0, 64, 64); g.fillRect(64, 64, 64, 64);
  g.strokeStyle = '#4d4942'; g.lineWidth = 2; g.strokeRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

const colors = { plaster: 0x9d988c, wood: 0x77593a, concrete: 0x8a8a86, fabric: 0x55606b, dirt: 0x6b6455 };
const doorMeshes = [];
function buildWorldMeshes(hideWalls) {
  const tex = checker();
  for (const b of world.boxes) {
    const w = b.max.x - b.min.x, h = b.max.y - b.min.y, d = b.max.z - b.min.z;
    const floor = b.tag === 'ground' || b.tag === 'floor';
    if (hideWalls && b.tag === 'wall') continue;
    const mat = new THREE.MeshStandardMaterial({ color: floor ? 0xffffff : colors[b.surface] || 0x888888, roughness: 0.95 });
    if (floor) { mat.map = tex.clone(); mat.map.repeat.set(w, d); mat.map.needsUpdate = true; if (b.tag === 'floor') mat.color.set(0xc9a57c); }
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(b.min.x + w / 2, b.min.y + h / 2, b.min.z + d / 2);
    m.receiveShadow = true;
    m.castShadow = !floor;
    scene.add(m);
  }
  for (const door of world.doors) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(door.width, door.height, door.thickness), new THREE.MeshStandardMaterial({ color: 0x5d4228 }));
    m.geometry.translate(door.width / 2, door.height / 2, 0);
    m.position.copy(door.hinge);
    m.castShadow = true;
    scene.add(m);
    doorMeshes.push([m, door]);
  }
}
function syncDoors() { for (const [m, d] of doorMeshes) m.rotation.y = d.yaw; }

const label = (x, y, text) => {
  const d = document.createElement('div');
  d.className = 'tag';
  d.style.left = x + 'px';
  d.style.top = y + 'px';
  d.textContent = text;
  document.body.appendChild(d);
};

const gltf = await loadEnemy();
if (scene3 === 'sim') {
  const result = runSim({ gltf, ...Object.fromEntries([...params].map(([k, v]) => [k, +v || v])) });
  window.__result = result;
  document.getElementById('info').textContent = JSON.stringify(result, null, 1);
  window.__ready = true;
} else {
  start(gltf);
}

function start(gltf) {
  const sheet = scene3 !== 'play';
  buildWorldMeshes(params.get('walls') === '0');
  const manager = new EnemyManager({ scene, world, events, assets: { enemyGltf: gltf }, difficulty: params.get('difficulty') || 'normal', seed: +(params.get('seed') || 3) });
  const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 120);
  const player = { position: new THREE.Vector3(14, 0, 40), eye: new THREE.Vector3(14, 1.7, 40), velocity: new THREE.Vector3(), crouched: false, alive: true, lightOn: false };

  const hitLines = new THREE.Group();
  scene.add(hitLines);
  function drawBoxes() {
    hitLines.clear();
    if (!params.get('boxes')) return;
    for (const a of manager.enemies) {
      const hb = a.updateHitboxes(++manager.stamp);
      for (const c of hb.caps) {
        const len = c.a.distanceTo(c.b);
        const m = new THREE.Mesh(new THREE.CapsuleGeometry(c.radius, len, 4, 10), new THREE.MeshBasicMaterial({ color: { head: 0xff3030, torso: 0x30ff60, arm: 0x3090ff, leg: 0xffd030 }[c.zone], wireframe: true, transparent: true, opacity: 0.35 }));
        m.position.copy(c.a).add(c.b).multiplyScalar(0.5);
        if (len > 1e-4) m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), c.b.clone().sub(c.a).normalize());
        hitLines.add(m);
      }
    }
  }

  let time = 0;
  const DT = 1 / 60;
  const tick = (n = 1) => {
    for (let i = 0; i < n; i++) {
      time += DT;
      world.update(DT);
      manager.update(DT, player);
      script?.(time);
    }
  };
  const runTo = t => { while (time < t - 1e-6) tick(); syncDoors(); };
  let script = null;

  const W = innerWidth, H = innerHeight;
  let cols = 4, rows = 2;
  const grid = (c, r) => { cols = c; rows = r; };
  function shotTile(k, camPos, target, text, fov = 32) {
    const tw = Math.floor(W / cols), th = Math.floor(H / rows);
    const x = (k % cols) * tw, row = Math.floor(k / cols);
    camera.fov = fov;
    camera.aspect = tw / th;
    camera.position.copy(camPos);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    renderer.setViewport(x, H - (row + 1) * th, tw - 2, th - 2);
    renderer.setScissor(x, H - (row + 1) * th, tw - 2, th - 2);
    sun.target.position.copy(target);
    sun.position.copy(camPos).sub(target).setY(0).normalize().multiplyScalar(5).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.6).add(target);
    sun.position.y += 6;
    syncDoors();
    drawBoxes();
    renderer.render(scene, camera);
    label(x + 6, row * th + 4, text);
  }
  const clearAll = () => {
    renderer.setScissorTest(false);
    renderer.setClearColor(0x202020);
    renderer.clear();
    renderer.setScissorTest(true);
  };

  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  function follow(agent, dir, dist = 4.2, h = 1.15, ty = 0.95, from = null) {
    const p = from || (agent.alive ? agent.pos : agent.ragdoll.x[0].clone().setY(0));
    const hd = agent.spawnYaw;
    const f = V(Math.sin(hd), 0, Math.cos(hd)), r = V(-Math.cos(hd), 0, Math.sin(hd));
    const off = { side: r, front: f, back: f.clone().negate(), quarter: f.clone().add(r).normalize(), left: r.clone().negate(), top: f.clone().multiplyScalar(0.01) }[dir];
    const cam = p.clone().addScaledVector(off, dist);
    cam.y = p.y + (dir === 'top' ? dist : h);
    return [cam, V(p.x, p.y + ty, p.z)];
  }

  // Ein einzelner Gegner auf freier Fläche, Gehirn abgeschaltet: Absicht wird direkt gesetzt.
  function solo(pos = [13, 0, 4], yaw = Math.PI, brain = false) {
    manager.spawn([{ pos, yaw }], { patrols: [] });
    const a = manager.enemies[manager.enemies.length - 1];
    if (!brain) a.brain.update = () => {};
    return a;
  }
  const set = (a, o) => {
    const I = a.brain.intent;
    for (const [k, v] of Object.entries(o)) {
      if (k === 'look' || k === 'aim') I[k].set(...v);
      else if (k === 'goal') I[k] = v ? V(...v) : null;
      else I[k] = v;
    }
  };
  const damageFrom = (a, zone, amount, dir = [0, 0, -1], side = 1) => {
    const d = V(...dir).normalize();
    const y = { head: 1.72, torso: 1.3, arm: 1.3, leg: 0.6 }[zone];
    manager.damage({ enemy: a, zone, side, point: a.pos.clone().add(V(0, y, 0)), normal: d.clone().negate(), distance: 3 }, amount, d);
  };

  const scenes = {
    walk(speed = 1.15, weapon = 'carry', crouch = 0, t0 = 2.0, step = 0.14) {
      const a = solo();
      set(a, { goal: [13, 0, 17], speed, weapon, face: 'move', look: [13, 1.55, 60], aim: [13, 1.4, 60], crouch });
      clearAll();
      for (let k = 0; k < 8; k++) {
        runTo(t0 + k * step);
        shotTile(k, ...follow(a, view), `t=${time.toFixed(2)} v=${a.anim.speed.toFixed(2)} m/s  z=${a.pos.z.toFixed(2)}`);
      }
    },
    combatwalk() { scenes.walk(1.0, 'aim', 0.12); },
    crouchwalk() { scenes.walk(0.95, 'aim', 1); },
    run() { scenes.walk(3.9, 'ready', 0, 2.0, 0.09); },
    strafe() {
      const a = solo([9.5, 0, 8], Math.PI);
      set(a, { goal: [16, 0, 8], speed: 1.6, weapon: 'aim', face: 'aim', look: [11, 1.5, 40], aim: [11, 1.3, 40] });
      a.spawnYaw = 0;
      clearAll();
      for (let k = 0; k < 8; k++) {
        const t = 1.2 + k * 0.13;
        runTo(t);
        set(a, { look: [a.pos.x, 1.5, a.pos.z + 20], aim: [a.pos.x, 1.35, a.pos.z + 20] });
        shotTile(k, ...follow(a, view === 'side' ? 'front' : view), `strafe t=${t.toFixed(2)} v=${a.anim.speed.toFixed(2)}`);
      }
    },
    aim() {
      const a = solo([13, 0, 8]);
      const targets = [
        ['vorn', [13, 1.3, 20]], ['links 60°', [23.4, 1.3, 14]], ['rechts 90°', [1, 1.3, 8]], ['hinten', [13, 1.3, -4]],
        ['hoch', [13, 6, 14]], ['tief', [13, 0.1, 11]], ['geduckt vorn', [13, 1.1, 20]], ['lehnen rechts', [13, 1.3, 20]],
      ];
      clearAll();
      targets.forEach(([name, t], k) => {
        set(a, { goal: null, weapon: 'aim', face: 'aim', aim: t, look: t, crouch: name.startsWith('geduckt') ? 1 : 0, lean: name.startsWith('lehnen') ? 1 : 0 });
        tick(130);
        shotTile(k, ...follow(a, view === 'side' ? 'quarter' : view, 3.9), name);
      });
    },
    poses() {
      const a = solo([13, 0, 8]);
      const list = [
        ['carry', { weapon: 'carry' }], ['ready', { weapon: 'ready' }], ['aim', { weapon: 'aim' }], ['crouch aim', { weapon: 'aim', crouch: 1 }],
      ];
      grid(4, 2);
      clearAll();
      list.forEach(([name, o], k) => {
        set(a, { goal: null, face: 'aim', aim: [13, 1.35, 30], look: [13, 1.45, 30], crouch: 0, ...o });
        tick(120);
        shotTile(k, ...follow(a, 'front', 3.6), name + ' (vorn)');
        shotTile(k + 4, ...follow(a, 'side', 3.6), name + ' (Seite)');
      });
    },
    closeup() {
      const a = solo([13, 0, 8]);
      set(a, { goal: null, weapon: 'aim', face: 'aim', aim: [13, 1.35, 30], look: [13, 1.45, 30] });
      tick(150);
      grid(3, 2);
      clearAll();
      ['front', 'side', 'left', 'quarter', 'back', 'top'].forEach((d, k) => shotTile(k, ...follow(a, d, d === 'top' ? 2.2 : 2.0, 1.55, 1.35), d, 36));
    },
    crouch() {
      const a = solo([13, 0, 8]);
      set(a, { goal: null, weapon: 'aim', face: 'aim', aim: [13, 1.2, 30], look: [13, 1.4, 30] });
      tick(120);
      clearAll();
      [0, 0.12, 0.25, 0.4, 0.55, 0.8, 1.2, 2.0].forEach((t, k) => {
        if (k === 1) set(a, { crouch: 1 });
        runTo(2 + t);
        shotTile(k, ...follow(a, view, 3.8, 1.0, 0.8), `ducken +${t.toFixed(2)} s`);
      });
    },
    turn() {
      const a = solo([13, 0, 8]);
      set(a, { goal: null, weapon: 'aim', face: 'aim', aim: [13, 1.3, 30], look: [13, 1.45, 30] });
      tick(120);
      clearAll();
      set(a, { aim: [13, 1.3, -20], look: [13, 1.45, -20] });
      [0.06, 0.16, 0.28, 0.42, 0.58, 0.76, 1.0, 1.6].forEach((t, k) => {
        runTo(2 + t);
        shotTile(k, ...follow(a, view === 'side' ? 'top' : view, 3.6), `drehen +${t.toFixed(2)} s`);
      });
    },
    reload() {
      const a = solo([13, 0, 8]);
      set(a, { goal: null, weapon: 'aim', face: 'aim', aim: [13, 1.3, 30], look: [13, 1.45, 30] });
      tick(120);
      a.gun.mag = 3;
      a.gun.startReload();
      clearAll();
      [0.15, 0.45, 0.75, 1.15, 1.45, 1.85, 2.3, 2.75].forEach((t, k) => {
        runTo(2 + t);
        shotTile(k, ...follow(a, view === 'side' ? 'front' : view, 3.1, 1.45, 1.05), `nachladen +${t.toFixed(2)} s`);
      });
    },
    wall() {
      // Dicht vor einer Wand: Gewehr muss nach oben, darf nicht hindurchragen.
      const a = solo([13, 0, 8]);
      const b = solo([4.6, 0, 0.55], 0);
      set(a, { goal: null, weapon: 'aim', face: 'aim', aim: [13, 1.3, 30], look: [13, 1.45, 30] });
      set(b, { goal: null, weapon: 'aim', face: 'aim', aim: [4.6, 1.4, -9], look: [4.6, 1.45, -9] });
      tick(90);
      grid(2, 1);
      clearAll();
      const cam = V(7.2, 1.7, 1.9), look = V(4.4, 1.15, 0.35);
      shotTile(0, cam, look, 'vor der Wand, Anschlag', 45);
      b.gun.reloading = true;
      b.gun.reloadClock = 0.9;
      b.gun.update = () => {};
      tick(40);
      shotTile(1, cam, look, 'vor der Wand, Nachladen', 45);
    },
    shoot() {
      const a = solo([13, 0, 8]);
      set(a, { goal: null, weapon: 'aim', face: 'aim', aim: [13, 1.3, 30], look: [13, 1.45, 30] });
      tick(150);
      clearAll();
      let k = 0;
      const t0 = time;
      script = t => { const n = Math.round((t - t0) * 60); if (n % 6 === 1 && n < 20) a.anim.recoil(1); };
      for (const t of [0.0, 0.035, 0.07, 0.105, 0.17, 0.25, 0.34, 0.5]) {
        runTo(t0 + t);
        shotTile(k++, ...follow(a, view, 2.4, 1.5, 1.3), `Feuerstoß +${(t * 1000).toFixed(0)} ms`);
      }
    },
    hit() {
      const zone = params.get('zone') || 'torso';
      const a = solo([13, 0, 8]);
      set(a, { goal: null, weapon: 'aim', face: 'aim', aim: [13, 1.3, 30], look: [13, 1.45, 30] });
      tick(150);
      clearAll();
      const t0 = time;
      [0, 0.05, 0.1, 0.17, 0.26, 0.4, 0.62, 1.0].forEach((t, k) => {
        if (k === 1) damageFrom(a, zone, 36);
        runTo(t0 + t);
        shotTile(k, ...follow(a, view, 3.4, 1.2, 1.0), `Treffer ${zone} +${t.toFixed(2)} s`);
      });
    },
    ragdoll() {
      const zone = params.get('zone') || 'torso';
      const walk = params.get('moving');
      const a = solo([13, 0, 8]);
      if (walk) set(a, { goal: [13, 0, 16.5], speed: 3.9, weapon: 'ready', face: 'move', aim: [13, 1.3, 30], look: [13, 1.45, 30] });
      else set(a, { goal: null, weapon: 'aim', face: 'aim', aim: [13, 1.3, 30], look: [13, 1.45, 30] });
      tick(90);
      const dir = (params.get('dir') || '0,0,-1').split(',').map(Number);
      const from = a.pos.clone();
      if (walk) from.z += 1.5;
      clearAll();
      const t0 = time;
      damageFrom(a, zone, 200, dir);
      [0.05, 0.2, 0.35, 0.5, 0.68, 0.9, 1.4, 5].forEach((t, k) => {
        runTo(t0 + t);
        shotTile(k, ...follow(a, view, 4.0, 1.3, 0.6, from), `Tod (${zone}) +${t.toFixed(2)} s${a.ragdoll.asleep ? ' (schläft)' : ''}`);
      });
    },
    corpses() {
      const dirs = [[0, 0, -1], [0, 0, 1], [1, 0, 0], [-1, 0, 0], [0.5, 0, -1], [0, 0, -1], [-0.6, 0, 0.8], [0, 0, -1]];
      const zones = ['torso', 'torso', 'torso', 'head', 'head', 'leg', 'arm', 'torso'];
      const agents = dirs.map((d, k) => {
        const a = solo([9 + (k % 4) * 3, 0, 5 + Math.floor(k / 4) * 4]);
        set(a, { goal: null, weapon: k % 2 ? 'aim' : 'carry', face: 'aim', aim: [a.pos.x, 1.3, 30], look: [a.pos.x, 1.45, 30], crouch: k === 5 ? 1 : 0 });
        return a;
      });
      tick(90);
      agents.forEach((a, k) => damageFrom(a, zones[k], 200, dirs[k]));
      tick(60 * 6);
      clearAll();
      agents.forEach((a, k) => {
        const p = a.ragdoll.x[0].clone().setY(0);
        shotTile(k, p.clone().add(V(1.7, 2.2, 1.7)), p.clone().add(V(0, 0.1, 0)), `${zones[k]} ${dirs[k].join('/')}`, 40);
      });
    },
    // Volle KI im Testhaus, Sicht aus Spielerhöhe.
    combat() {
      manager.spawn(world.level.spawnEnemies.slice(0, 6), { patrols: world.level.patrols });
      player.position.set(3.2, 0, 4.9);
      player.eye.set(3.2, 1.6, 4.9);
      grid(3, 3);
      clearAll();
      const times = [1.0, 2.2, 3.0, 4.0, 5.0, 6.5, 8, 10, 12];
      times.forEach((t, k) => {
        runTo(t);
        const info = manager.enemies.map(a => `${a.id}:${(a.brain.tactic || a.mode).slice(0, 4)}`).join(' ');
        shotTile(k, V(player.eye.x, 1.7, player.eye.z), V(0.2, 0.9, -1.5), `t=${t}s ${info}`, 75);
      });
    },
    overview() {
      manager.spawn(world.level.spawnEnemies.slice(0, 8), { patrols: world.level.patrols });
      player.position.set(-0.5, 0, 10);
      player.eye.set(-0.5, 1.7, 10);
      grid(2, 2);
      clearAll();
      [1, 5, 9, 14].forEach((t, k) => {
        runTo(t);
        const info = manager.enemies.map(a => `${a.id}:${(a.brain.tactic || a.mode).slice(0, 5)}`).join(' ');
        shotTile(k, V(0.01, 24, 3), V(0, 0, 0), `t=${t}s ${info}`, 42);
      });
    },
  };

  if (sheet) {
    renderer.autoClear = true;
    (scenes[scene3] || scenes.walk)();
    window.__ready = true;
    window.__manager = manager;
    return;
  }

  // ---------- Freies Spiel ----------
  manager.spawn(world.level.spawnEnemies.slice(0, +(params.get('n') || 6)), { patrols: world.level.patrols });
  player.position.set(-0.5, 0, 13);
  let yaw = 0, pitch = 0;
  const keys = {};
  addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'KeyB') params.set('boxes', params.get('boxes') ? '' : '1'); });
  addEventListener('keyup', e => { keys[e.code] = false; });
  renderer.domElement.addEventListener('click', () => {
    if (!document.pointerLockElement) { renderer.domElement.requestPointerLock(); return; }
    const dir = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
    events.emit('player:shot', { origin: camera.position.clone(), dir });
    const wall = world.raycast(camera.position, dir, 100);
    const hit = manager.hitscan(camera.position, dir, wall?.distance ?? 100);
    if (hit) manager.damage(hit, 36, dir);
    else if (wall) events.emit('bullet:impact', { point: wall.point, normal: wall.normal });
  });
  addEventListener('mousemove', e => {
    if (!document.pointerLockElement) return;
    yaw -= e.movementX * 0.0022;
    pitch = Math.max(-1.4, Math.min(1.4, pitch - e.movementY * 0.0022));
  });
  const flashes = [];
  events.on('enemy:shot', ({ origin, dir }) => {
    const hit = world.raycast(origin, dir, 60);
    const end = hit ? hit.point : origin.clone().addScaledVector(dir, 60);
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([origin, end]), new THREE.LineBasicMaterial({ color: 0xffe08a }));
    scene.add(line);
    flashes.push([line, 0.06]);
  });
  let last = performance.now(), cpu = 0;
  camera.fov = 78;
  renderer.setAnimationLoop(now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const f = (keys.KeyW ? 1 : 0) - (keys.KeyS ? 1 : 0), s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const speed = keys.ShiftLeft ? 4 : keys.KeyC ? 1 : 2;
    player.crouched = !!keys.KeyC;
    player.velocity.set(-Math.sin(yaw) * f + Math.cos(yaw) * s, 0, -Math.cos(yaw) * f - Math.sin(yaw) * s).setLength(f || s ? speed : 0);
    player.position.addScaledVector(player.velocity, dt);
    world.collideCapsule(player.position, 0.28, 1.7);
    player.position.y = 0;
    for (const door of world.doors) if (keys.KeyE && door.center.distanceTo(player.position) < 2) door.open(player.position);
    player.eye.set(player.position.x, player.crouched ? 1.05 : 1.65, player.position.z);
    world.update(dt);
    syncDoors();
    const t = performance.now();
    manager.update(dt, player);
    cpu = cpu * 0.95 + (performance.now() - t) * 0.05;
    for (let i = flashes.length - 1; i >= 0; i--) if ((flashes[i][1] -= dt) < 0) { scene.remove(flashes[i][0]); flashes.splice(i, 1); }
    camera.position.copy(player.eye);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    sun.target.position.copy(player.position);
    sun.position.copy(player.position).add(new THREE.Vector3(3, 8, 4));
    drawBoxes();
    renderer.render(scene, camera);
    document.getElementById('info').textContent = `KI ${cpu.toFixed(2)} ms · lebend ${manager.aliveCount}/${manager.total} · Klick: Maus fangen/schießen · WASD, Shift, C, E (Tür), B (Trefferzonen)`;
  });
  window.__ready = true;
  window.__manager = manager;
}
