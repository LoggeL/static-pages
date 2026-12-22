import * as THREE from 'three';
import { buildClass } from '../src/ship/generate.js';
import { Hull } from '../src/ship/hull.js';
import { HullView } from '../src/render/hullview.js';
import { shared } from '../src/render/material.js';
import { Props } from '../src/render/props.js';

/** Stations with turrets, parked fighters and a ship in dock: window.load(id), look, at, cut, hit, ship. */
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; document.getElementById('app').append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05070a);
const env = new THREE.Scene(); env.background = new THREE.Color(0x0a0d12);
env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 16, 12, 0, 7, Math.PI * .55, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(.10, .18, .32), side: THREE.BackSide })));
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(env, .03).texture;
const sun = new THREE.DirectionalLight(0xfff2e0, 4.4); sun.castShadow = true; sun.shadow.mapSize.set(8192, 8192); sun.shadow.normalBias = .15; sun.shadow.bias = -.0004; scene.add(sun, sun.target);
const cam = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, .5, 9000), props = new Props(scene), I = new THREE.Quaternion(), FLIP = new THREE.Matrix4().makeRotationZ(Math.PI);
let hull, view, guests = [];
const place = (id, pos, quat, side) => { const h = new Hull(buildClass(id), side), v = new HullView(renderer, scene, h); v.build(0); v.setPose(0, pos.x, pos.y, pos.z, quat); return { hull: h, view: v, pos, quat, side }; };
window.load = (id, side = 0) => {
  for (const g of guests) g.view.dispose(); guests = [place(id, new THREE.Vector3(), I, side)]; ({ hull, view } = guests[0]);
  const r = hull.cls.radius; window.sun(-.55, .62, -.5); const c = sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = r * 4; c.updateProjectionMatrix(); window.look(.7, .35, 2.2);
};
window.sun = (x, y, z) => { sun.position.set(x, y, z).normalize().multiplyScalar(hull.cls.radius * 2); };
/** Put a ship into berth i. */
window.dock = (id, i = 0, side = 0) => { const d = hull.cls.docks[i], q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), new THREE.Vector3(...d.dir)); guests.push(place(id, new THREE.Vector3(...d.pos), q, side)); draw(); };
window.look = (yaw, pitch, dist, t = [0, 0, 0]) => { const r = hull.cls.radius * dist; cam.position.set(Math.sin(yaw) * Math.cos(pitch) * r + t[0], Math.sin(pitch) * r + t[1], -Math.cos(yaw) * Math.cos(pitch) * r + t[2]); cam.lookAt(...t); draw(); };
window.at = (p, t, fov = 40) => { cam.fov = fov; cam.updateProjectionMatrix(); cam.position.set(...p); cam.lookAt(...t); draw(); };
window.cut = (x, w = 0, axis = [1, 0, 0]) => { view.allInterior = x; view.build(0); view.uniforms.uCutMode.value = x ? 1 : 0; view.uniforms.uCut.value.set(...axis, w); draw(); };
window.hit = (p, r, pow) => { hull.carve(...p, r, pow); const f = hull.cls.cells.filter((c) => hull.failed(c)); for (const c of f) hull.detach(c, shared.uTime.value, 60, { x: 0, y: 0, z: 0, q: I }, new THREE.Vector3(...hull.localCentre(c, [])).sub(new THREE.Vector3(...p)).normalize().multiplyScalar(5), 4, 1.5); view.timer = 1; draw(); return f.length; };
window.time = (t) => { shared.uTime.value = t; draw(); }; window.cls = () => hull.cls;
const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), S = new THREE.Vector3(1, 1, 1);
function draw() {
  props.begin(); for (const g of guests) {
    g.view.sync(1); const base = new THREE.Matrix4().compose(g.pos, g.quat, S), cut = g.view.uniforms.uCut.value, on = g.view.uniforms.uCutMode.value > .5;
    for (const m of g.hull.cls.mounts) { if (g.hull.owner[m.cell] < 0 || (on && m.pos[0] * cut.x + m.pos[1] * cut.y + m.pos[2] * cut.z > cut.w)) continue; M.copy(base).multiply(M2.makeTranslation(...m.pos)); if (m.up < 0) M.multiply(FLIP); const yaw = Math.atan2(-m.pos[0] * m.up, -m.pos[2]); props.turretAt(m.type, M, g.hull.cls.spec.station ? yaw : m.pos[2] > 20 ? Math.PI : 0, .12, 0, 1, g.side); }
    for (const h of g.hull.cls.hangars) (h.park || []).forEach((p, i) => props.parked({ origin: g.pos, quat: g.quat }, i % 3 === 2 ? 'bomber' : 'interceptor', [p.pos[0], p.pos[1] + (i % 3 === 2 ? 2.5 : 2), p.pos[2]], p.yaw, g.side));
  }
  props.end(); renderer.render(scene, cam); window.INFO = { tris: renderer.info.render.triangles, calls: renderer.info.render.calls };
}
window.load(location.hash.slice(1) || 'bastion'); window.READY = true;
