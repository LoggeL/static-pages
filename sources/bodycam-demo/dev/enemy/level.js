// Prüfung gegen das echte Level (World-Klasse, level.glb): Navigationsraster, Erreichbarkeit, Dauertest, Bilder.
// level.html            Bilder aus mehreren Räumen
// level.html?sim=1      zusätzlich Dauertest (rounds, seconds, deaths, difficulty)
import * as THREE from 'three';
import { Assets } from '../../src/core/assets.js';
import { World } from '../../src/world/world.js';
import { EnemyManager } from '../../src/enemy/manager.js';
import { createEvents } from './testworld.js';
import { runSim } from './simcore.js';

const params = new URLSearchParams(location.search);
const W = window.innerWidth, H = window.innerHeight;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = +(params.get('exp') ?? 4);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(70, 1, 0.05, 200);

const assets = new Assets('/public/bodycam-demo/assets/');
assets.gltfLoader.dracoLoader.setDecoderPath('/sources/bodycam-demo/node_modules/three/examples/jsm/libs/draco/');
const events = createEvents();
const world = new World(scene, events, renderer);
await world.load(assets, params.get('mode') || 'day', 128);
const gltf = await assets.gltf('models/enemy.glb');
const level = world.level;

function resetWorld(ev) {
  world.events = ev;
  for (const d of world.doors) { d.events = ev; d.angle = 0; d.velocity = 0; d.latched = true; d.apply(); }
  return world;
}

const places = [...level.patrols.flat(), ...level.spawnEnemies.map(s => s.pos), level.spawnPlayer.pos];
const pickGoal = (nav, rng) => nav.randomNear(V(...rng.pick(places)), 0, 2, rng);

// Raster und Erreichbarkeit
const result = {};
{
  const m = new EnemyManager({ scene, world: resetWorld(events), events, assets: { enemyGltf: gltf }, seed: 1 });
  const t0 = performance.now();
  m.buildNav(level.spawnEnemies, level.patrols);
  result.navBuildMs = Math.round(performance.now() - t0);
  result.navNodes = m.env.nav.count;
  const start = V(...level.spawnPlayer.pos);
  const unreachable = [];
  places.forEach((p, i) => {
    const goal = V(...p);
    const path = m.env.nav.findPath(start, goal, { maxExpand: 200000 });
    const end = path?.[path.length - 1];
    if (!end || Math.hypot(end.x - goal.x, end.z - goal.z) > 0.6 || Math.abs(end.y - goal.y) > 0.5) unreachable.push({ i, p });
  });
  result.places = places.length;
  result.unreachable = unreachable;
  m.dispose();
}

if (params.get('sim')) {
  const num = (k, d) => +(params.get(k) ?? d);
  result.sim = runSim({
    gltf, rounds: num('rounds', 3), seconds: num('seconds', 60), deaths: num('deaths', 100),
    difficulty: params.get('difficulty') || 'normal', seed: num('seed', 1), makeWorld: resetWorld, pickGoal,
  });
}

// Bilder: Gegner im Level, Kamera auf Augenhöhe in ihrer Nähe
{
  resetWorld(events);
  const m = new EnemyManager({ scene, world, events, assets: { enemyGltf: gltf }, seed: 2 });
  m.spawn(level.spawnEnemies, { patrols: level.patrols });
  m.updateProbes(p => world.probeFor(p));
  const player = { position: V(...level.spawnPlayer.pos), eye: V(), velocity: V(), crouched: false, alive: false, lightOn: false };
  player.eye.copy(player.position).setY(player.position.y + 1.6);
  for (let f = 0; f < 60 * 4; f++) { world.update(1 / 60); m.update(1 / 60, player); }
  m.updateProbes(p => world.probeFor(p)); // die Engine ruft das alle 0,25 s auf
  window.__dump = m.enemies.map(a => ({
    id: a.id, pos: a.pos.toArray().map(v => +v.toFixed(1)), room: world.roomAt(a.pos.clone().setY(a.pos.y + 1.2))?.name ?? 'out',
    env: world.probes.findIndex(pr => pr.env === a.materials[0].envMap), allEnv: a.materials.every(mm => !!mm.envMap), n: a.materials.length,
  }));
  const cols = 3, rows = 3, tw = Math.floor(W / cols), th = Math.floor(H / rows);
  renderer.setScissorTest(true);
  const used = [];
  let k = 0;
  for (const a of m.enemies) {
    if (k >= cols * rows) break;
    if (used.some(p => p.distanceTo(a.pos) < 2.5)) continue;
    const chest = a.pos.clone().setY(a.pos.y + 1.15);
    // freien Kameraplatz suchen, möglichst schräg von vorn
    let cam = null;
    for (const [dist, off] of [[2.6, 0.5], [2.6, -0.5], [2.4, 1.4], [2.4, -1.4], [2.2, 2.4], [1.6, 0.3], [1.6, -2.4], [1.4, 3.14]]) {
      const yaw = a.anim.bodyYaw + off;
      const c = chest.clone().add(V(Math.sin(yaw) * dist, 0.4, Math.cos(yaw) * dist));
      if (world.lineOfSight(chest, c)) { cam = c; break; }
    }
    if (!cam) continue;
    used.push(a.pos.clone());
    camera.aspect = tw / th;
    camera.updateProjectionMatrix();
    camera.position.copy(cam);
    camera.lookAt(chest.x, a.pos.y + 0.95, chest.z);
    const x = (k % cols) * tw, y = H - (Math.floor(k / cols) + 1) * th;
    renderer.setViewport(x, y, tw, th);
    renderer.setScissor(x, y, tw, th);
    renderer.render(scene, camera);
    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.style.left = `${x + 6}px`;
    tag.style.top = `${Math.floor(k / cols) * th + 4}px`;
    tag.textContent = `${level.spawnEnemies[a.id]?.room ?? ''} #${a.id} ${a.brain.state}`;
    document.body.appendChild(tag);
    k++;
  }
}

result.lighting = {
  sunLightsInScene: scene.children.filter(o => o.isLight).map(o => o.type),
  probes: world.probes.map(p => p.room),
};
window.__world = world;
window.__result = result;
window.__ready = true;
