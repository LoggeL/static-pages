/**
 * Model viewer for turrets, craft, missiles and doors.
 *   window.show(name, yaw, pitch, dist, elevation?)   one view, angles in degrees
 *   window.sheet([[name, yaw, pitch, dist, elevation?], ...], columns)   several views in one picture
 * Names: everything in TURRET_TYPES, CRAFT_TYPES (also with -parts, e.g. bomber-parts) and MISSILE_TYPES, and door.
 * Add "@part" to a craft name for a single wreck piece, e.g. bomber@2.
 *     a leading "!" paints back faces red
 *   window.holes(name, elevation?)   over 26 views, worst first: [pixels that show the back of a surface, of these with nothing behind, yaw, pitch]
 */
import * as THREE from 'three';
import { createPropMaterial, geometryOf, shared } from '../src/render/material.js';
import { TURRET_TYPES, buildTurret } from '../src/ship/turrets.js';
import { CRAFT_TYPES, buildCraft, buildDoor, buildMissile } from '../src/ship/craft.js';

const material = createPropMaterial({ instanced: false });
const glassMaterial = new THREE.MeshPhysicalMaterial({ color: '#8fa3a8', transparent: true, opacity: 0.22, metalness: 0, roughness: 0.05, depthWrite: false });

function mesh(data, mat = material) {
  const m = new THREE.Mesh(geometryOf(data), mat); m.castShadow = m.receiveShadow = mat === material;
  return m;
}

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.getElementById('app').appendChild(renderer.domElement);
const scene = new THREE.Scene();
const sun = new THREE.DirectionalLight('#fff4e6', 4.2);
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
const fill = new THREE.DirectionalLight('#7f9cc4', 0.6);
scene.add(sun, sun.target, fill, new THREE.HemisphereLight('#8fa3bd', '#3b3630', 0.35));
{
  // Dim studio: a pale band and a warm floor, so metal has something to reflect.
  const room = new THREE.Scene();
  room.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec3 p; void main(){ vec3 d = normalize(p); float b = exp(-pow((d.y - .25) * 5., 2.)); gl_FragColor = vec4(vec3(.05, .06, .08) + b * vec3(.5, .52, .56) + smoothstep(0., -1., d.y) * vec3(.10, .08, .06), 1.); }' })));
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(room, 0.03).texture; scene.environmentIntensity = 0.8;
}

const cache = new Map();
function model(name) {
  if (cache.has(name)) return cache.get(name);
  const root = new THREE.Group(); let gun = null, tris = 0;
  const put = (d, parent = root, mat = material) => { tris += d.tris; const m = mesh(d, mat); parent.add(m); return m; };
  const [base, piece] = name.split('@');
  if (TURRET_TYPES.includes(base)) {
    const t = buildTurret(base); put(t.yaw);
    gun = new THREE.Group(); gun.position.fromArray(t.pivot); root.add(gun); put(t.gun, gun);
  } else if (CRAFT_TYPES.includes(base.replace('-parts', ''))) {
    const c = buildCraft(base.replace('-parts', ''));
    if (piece !== undefined) put(c.parts[Number(piece)]);
    else if (base.endsWith('-parts')) {
      for (const p of c.parts) {
        const m = put(p); m.geometry.computeBoundingSphere();
        m.position.copy(m.geometry.boundingSphere.center).multiplyScalar(0.55);
      }
    } else { put(c.body); if (c.glass) put(c.glass, root, glassMaterial); }
  } else if (base === 'door') put(buildDoor().leaf);
  else put(buildMissile(base).body);
  const box = new THREE.Box3().setFromObject(root);
  const out = { root, gun, tris, center: box.getCenter(new THREE.Vector3()), size: box.getSize(new THREE.Vector3()) };
  cache.set(name, out);
  return out;
}

const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 500);
const SUN = new THREE.Vector3(-0.55, 0.62, -0.5).normalize();
function draw([label, yaw = 30, pitch = 20, dist = 20, elevation = 0, tx = null, ty = null, tz = null], x, y, w, h) {
  const inside = label[0] === '!', m = model(inside ? label.slice(1) : label);
  scene.add(m.root);
  if (m.gun) m.gun.rotation.x = THREE.MathUtils.degToRad(elevation);
  const c = m.center.clone(); if (tx !== null) c.set(tx, ty, tz);
  const a = THREE.MathUtils.degToRad(yaw), p = THREE.MathUtils.degToRad(pitch);
  // yaw 0 looks at the nose from the front, positive yaw moves to the model's right side
  camera.position.set(Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p)).multiplyScalar(dist).add(c);
  camera.lookAt(c); camera.aspect = w / h; camera.updateProjectionMatrix();
  const r = m.size.length() * 0.6;
  sun.position.copy(SUN).multiplyScalar(r * 3).add(m.center); sun.target.position.copy(m.center);
  Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: r, far: r * 5 }); sun.shadow.camera.updateProjectionMatrix();
  fill.position.copy(m.center).add(new THREE.Vector3(6, -2, 8));
  renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h);
  scene.overrideMaterial = inside ? backs : null;
  renderer.render(scene, camera);
  scene.overrideMaterial = null; scene.remove(m.root);
  return m.tris;
}
window.sheet = (views, cols = 2) => {
  const W = innerWidth, H = innerHeight, rows = Math.ceil(views.length / cols), w = Math.floor(W / cols), h = Math.floor(H / rows);
  renderer.setSize(W, H); renderer.setScissorTest(false); renderer.clear(); renderer.setScissorTest(true);
  shared.uTime.value = 0.5;
  scene.background = new THREE.Color('#0b0d11');
  return views.map((v, i) => draw(v, (i % cols) * w, H - (Math.floor(i / cols) + 1) * h, w - 2, h - 2));
};
/** Paints front faces blue and back faces red, to find open or flipped surfaces. */
const backs = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
  vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'void main(){ gl_FragColor = gl_FrontFacing ? vec4(0., 0., 1., 1.) : vec4(1., 0., 0., 1.); }' });
window.holes = (name, elevation = 0) => {
  const m = model(name), S = 700, rt = new THREE.WebGLRenderTarget(S, S), px = new Uint8Array(S * S * 4), out = [];
  const front = new Uint8Array(S * S * 4), list = []; m.root.traverse((o) => { if (o.isMesh) list.push([o, o.material, o.visible]); });
  for (const [o] of list) { if (o.material === glassMaterial) o.visible = false; else o.material = backs; }
  if (m.gun) m.gun.rotation.x = THREE.MathUtils.degToRad(elevation);
  scene.background = null; scene.add(m.root); camera.aspect = 1; camera.updateProjectionMatrix(); renderer.setScissorTest(false);
  for (const p of [-89, -45, -10, 25, 60, 89]) for (let a = 0; a < 360; a += Math.abs(p) > 80 ? 360 : 60) {
    const y = THREE.MathUtils.degToRad(a + 11), q = THREE.MathUtils.degToRad(p);
    camera.position.set(Math.sin(y) * Math.cos(q), Math.sin(q), -Math.cos(y) * Math.cos(q)).multiplyScalar(m.size.length() * 1.7).add(m.center); camera.lookAt(m.center);
    renderer.setRenderTarget(rt);
    for (const [side, to] of [[THREE.DoubleSide, px], [THREE.FrontSide, front]]) { backs.side = side; renderer.clear(); renderer.render(scene, camera); renderer.readRenderTargetPixels(rt, 0, 0, S, S, to); }
    let n = 0, open = 0; for (let i = 0; i < px.length; i += 4) if (px[i] > 128) { n++; if (front[i + 2] < 128) open++; }
    out.push([n, open, a, p]);
  }
  backs.side = THREE.DoubleSide; renderer.setRenderTarget(null); scene.remove(m.root); rt.dispose();
  for (const [o, mat, v] of list) { o.material = mat; o.visible = v; }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 2);
};
window.show = (name, yaw, pitch, dist, elevation) => window.sheet([[name, yaw, pitch, dist, elevation]], 1)[0];
window.show('heavy', 35, 20, 30);
window.READY = true;
