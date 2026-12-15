// Testseite für Haus, Gelände, Materialien und Licht. Jeder Teil wird einzeln geladen, damit ein
// halbfertiger Teil die anderen nicht blockiert.
//   /dev/model.html?view=iso|3d&level=full|og|eg|cutaway&scope=site|house&az=35&el=35&zoom=1
//                   &parts=exterior,interior,site&materials=real|stub&services=1&furniture=0&quality=high
// az: Grad um Y, 0 = Blick aus +Z (Dautengasse), 90 = aus +X (Hof). window.__ready wird true.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { loadScene } from '../src/core/scene.js';
import { loadGround } from '../src/core/ground.js';
import { computeSitePlacement } from '../src/core/site.js';
import { HOUSE_SPEC } from '../src/house/spec.js';
import { designServices } from '../src/house/services.js';
import { SIDES, SIDE_NORMAL } from '../src/views/model/house/constants.js';

const q = new URLSearchParams(location.search);
const view = q.get('view') || 'iso';
const level = q.get('level') || 'full';
const scope = q.get('scope') || 'site';
const az = THREE.MathUtils.degToRad(Number(q.get('az') ?? 145));
const el = THREE.MathUtils.degToRad(Number(q.get('el') ?? 35));
const zoom = Number(q.get('zoom') ?? 1);
const quality = q.get('quality') || 'high';
const parts = new Set((q.get('parts') || 'exterior,interior,site').split(','));
const services = { water: q.get('services') === '1', power: q.get('services') === '1' };
const furniture = q.get('furniture') !== '0';

const log = document.getElementById('log');
const report = (what, err) => { log.textContent += `${what}: ${err?.message || err}\n`; console.error(what, err); };
const attempt = async (what, fn) => { try { return await fn(); } catch (err) { report(what, err); return null; } };

const base = '/';
const cfg = await loadScene(base);
const ground = await loadGround(cfg, base);
const placement = computeSitePlacement(cfg, ground, HOUSE_SPEC, cfg.sewer.corridor_m);

const parcel = cfg.boundaries.find((b) => b.name === 'Flurstück 214');
const serviceDesign = designServices(HOUSE_SPEC, parcel.points.map(([x, , z]) => {
  const [u, v] = placement.transform.toLocalXZ(x, z);
  return [u + HOUSE_SPEC.footprint.length / 2, v + HOUSE_SPEC.footprint.width / 2];
}));

const stub = {
  cache: new Map(),
  get(name) {
    if (!this.cache.has(name)) this.cache.set(name, new THREE.MeshStandardMaterial({ name, color: '#c9c4b8' }));
    return this.cache.get(name);
  },
};
const materials = (q.get('materials') !== 'stub'
  && await attempt('materials', async () => (await import('../src/views/model/materials.js')).createMaterials({ quality }))) || stub;

const canvas = document.getElementById('c');
let rig = await attempt('render-rig', async () => (await import('../src/views/model/render-rig.js')).createRenderRig({ canvas, quality }));
if (!rig) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#e9e6de');
  const sun = new THREE.DirectionalLight('#fff', 2.2);
  sun.position.set(12, 22, -25);
  scene.add(sun, new THREE.HemisphereLight('#dce9f5', '#9a8c78', 1.4));
  rig = {
    renderer, scene, setStyle() {}, setScope() {}, fitShadows() {},
    setSize(w, h, pr) { renderer.setPixelRatio(pr); renderer.setSize(w, h, false); },
    render(camera) { renderer.render(scene, camera); },
  };
}

const house = new THREE.Group();
house.position.fromArray(placement.center);
house.rotation.y = placement.rotationY;
rig.scene.add(house);

// Blickrichtung Haus → Kamera in Haus-lokalen Koordinaten (für das Puppenhaus)
const dirWorld = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
const localDir = dirWorld.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), -placement.rotationY);
const len = Math.hypot(localDir.x, localDir.z) || 1;
const hiddenSides = new Set(level === 'cutaway'
  ? SIDES.filter((s) => (SIDE_NORMAL[s][0] * localDir.x + SIDE_NORMAL[s][1] * localDir.z) / len > 0.25) : []);
window.__hiddenSides = [...hiddenSides];

let siteModel = null;
if (parts.has('site')) {
  siteModel = await attempt('site', async () => {
    const { createSiteModel } = await import('../src/views/model/site/index.js');
    const s = createSiteModel({ cfg, ground, placement, spec: HOUSE_SPEC, materials, quality });
    s.apply({ level, scope, neighbors: true, vegetation: true, bounds: true, sewer: true, baugrenze: true, ...services });
    s.setViewDirection(dirWorld.x, dirWorld.z);
    rig.scene.add(s.group);
    return s;
  });
}
if (parts.has('exterior')) {
  await attempt('exterior', async () => {
    const { createExterior } = await import('../src/views/model/house/exterior/index.js');
    const e = createExterior({ spec: HOUSE_SPEC, materials, quality });
    // Wie in der App: Sockel und Treppenfüße folgen dem dargestellten Gelände, ersatzweise dem Raster.
    const tmp = new THREE.Vector3();
    e.setGround((lx, lz) => {
      tmp.set(lx, 0, lz).applyAxisAngle(new THREE.Vector3(0, 1, 0), placement.rotationY);
      const wx = placement.center[0] + tmp.x;
      const wz = placement.center[2] + tmp.z;
      if (siteModel) return siteModel.groundHeight(wx, wz) - placement.center[1];
      const r = ground.sample(wx, wz);
      return (r && !r.error ? r.y : placement.terrain.minY) - placement.center[1];
    });
    e.apply({ level, hiddenSides });
    house.add(e.group);
  });
}
if (parts.has('interior')) {
  await attempt('interior', async () => {
    const { createInterior } = await import('../src/views/model/house/interior/index.js');
    const i = createInterior({ spec: HOUSE_SPEC, materials, quality, serviceDesign });
    i.apply({ level, hiddenSides, furniture, services });
    house.add(i.group);
  });
}

const w = innerWidth;
const h = innerHeight;
const focusY = placement.center[1] + (level === 'full' ? 2.8 : level === 'eg' ? 0.5 : 2.6);
const target = new THREE.Vector3(placement.center[0], focusY, placement.center[2]);
let camera;
if (view === 'iso') {
  const half = 11 / zoom;
  camera = new THREE.OrthographicCamera(-half * (w / h), half * (w / h), half, -half, 0.1, 400);
  camera.position.copy(target).addScaledVector(dirWorld, 80);
} else {
  camera = new THREE.PerspectiveCamera(38, w / h, 0.2, 500);
  camera.position.copy(target).addScaledVector(dirWorld, 32 / zoom);
}
camera.lookAt(target);
rig.setStyle(view);
rig.setScope(scope);
rig.setSize(w, h, Math.min(devicePixelRatio, 2));
rig.fitShadows(siteModel?.getBounds?.() ?? new THREE.Box3().setFromCenterAndSize(target, new THREE.Vector3(30, 14, 30)));

const controls = new OrbitControls(camera, canvas);
controls.target.copy(target);
controls.update(); // richtet die Kamera sofort auf das Haus
const draw = () => rig.render(camera);
controls.addEventListener('change', draw);
for (let i = 0; i < 4; i++) { draw(); await new Promise((r) => requestAnimationFrame(r)); }
const info = rig.renderer.info;
document.getElementById('info').textContent = `${view} · ${level} · ${scope} · az ${q.get('az') ?? 145} el ${q.get('el') ?? 35} · ${info.render.calls} Aufrufe · ${info.render.triangles} Dreiecke`;
window.__model = { rig, camera, house, site: siteModel, placement, draw, THREE };
window.__ready = true;
