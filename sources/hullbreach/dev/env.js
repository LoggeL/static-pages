import * as THREE from 'three';
import { createEnvironment } from '../src/render/environment.js';
import { MAP_ORDER } from '../src/maps.js';

/** Test page for the environments: far scene, then main scene, then a plain ACES curve. */
const app = document.getElementById('app'), renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
app.appendChild(renderer.domElement); renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
const gl = renderer.getContext(), camera = new THREE.PerspectiveCamera(55, 1, 1, 60000), scene = new THREE.Scene(), sun = new THREE.DirectionalLight(0xffffff, 1);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -420, right: 420, top: 420, bottom: -420, near: 10, far: 3000 }); sun.shadow.normalBias = 0.6; scene.add(sun, sun.target);
const boxes = new THREE.Group(), white = new THREE.MeshStandardMaterial({ color: 0xc8c8c8, roughness: 0.55, metalness: 0.35 });
for (const [x, y, z, w, h, d] of [[0, -14, -150, 24, 16, 180], [0, 0, -120, 10, 14, 40], [26, -12, -90, 10, 8, 60], [-60, 30, -420, 30, 20, 170]]) {
  const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), white); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; boxes.add(b);
}
scene.add(boxes);
const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
const post = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, uniforms: { t: { value: target.texture }, e: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
  fragmentShader: `varying vec2 u; uniform sampler2D t; uniform float e;
void main(){ vec3 x=min(texture(t,u).rgb*e,64.); x=x*mat3(.59719,.35458,.04823,.076,.90834,.01566,.0284,.13383,.83777)*.9; x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.432951)+.238081);
x=clamp(x*mat3(1.60475,-.53108,-.07367,-.10208,1.10813,-.00605,-.00327,-.07276,1.07602),0.,1.); gl_FragColor=vec4(pow(x,vec3(1./2.2)),1.); }` }));
const postScene = new THREE.Scene(), postCam = new THREE.Camera(); post.frustumCulled = false; postScene.add(post);

let env = null, yaw = 0, pitch = 0, time = 0, moving = true, lastT = performance.now();
const pos = new THREE.Vector3(0, 6, 1900), euler = new THREE.Euler(0, 0, 0, 'YXZ'), pixel = new Uint8Array(4), dq = new THREE.Quaternion(), dv = new THREE.Vector3();
function frame(dt) {
  camera.position.copy(pos); camera.quaternion.setFromEuler(euler.set(pitch, yaw, 0)); camera.updateMatrixWorld();
  if (dt > 0) for (const a of env.asteroids) { a.pos.addScaledVector(a.vel, dt); const w = a.spin.length(); if (w > 0) a.quat.premultiply(dq.setFromAxisAngle(dv.copy(a.spin).divideScalar(w), w * dt)); }
  time += dt; env.update(time, dt, camera); env.syncAsteroids();
  sun.target.position.copy(boxes.position); sun.position.copy(boxes.position).addScaledVector(env.sunDir, 1500);
  renderer.info.reset();
  renderer.setRenderTarget(target); renderer.clear(); renderer.render(env.farScene, env.farCamera); renderer.clearDepth(); renderer.render(scene, camera);
  post.material.uniforms.e.value = env.exposure; renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}
const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
Object.assign(window, {
  THREE, frameMs: 0, createMs: 0, READY: false, env: null,
  setMap(id, quality = 2) {
    if (env) { scene.remove(env.group); env.dispose(); }
    const t = performance.now(); env = window.env = createEnvironment(renderer, id, { quality }); sync(); window.createMs = performance.now() - t;
    scene.add(env.group); scene.environment = env.envMap; scene.environmentIntensity = env.envIntensity; sun.color.copy(env.sunColor); sun.intensity = env.sunIntensity;
    pos.copy(env.spawn.friend.pos).add(new THREE.Vector3(0, 6, 0)); boxes.position.copy(env.spawn.friend.pos); time = 0;
    const t1 = performance.now(); frame(0.016); sync(); window.firstMs = performance.now() - t1; return Math.round(window.createMs);
  },
  look(y, p, fov = 55) { yaw = y * Math.PI / 180; pitch = p * Math.PI / 180; camera.fov = fov; camera.updateProjectionMatrix(); },
  at(x, y, z) { pos.set(x, y, z); }, boxes(v) { boxes.visible = v; }, hold(v) { moving = !v; }, warp(t) { time += t; },
  /** Average cost of n frames, forced through the GPU with a read-back; `parts` hides groups to isolate them. */
  bench(n = 40) { frame(0.016); sync(); const t = performance.now(); for (let i = 0; i < n; i++) { frame(0.016); sync(); } return +((performance.now() - t) / n).toFixed(2); },
  stats() { return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles, tex: renderer.info.memory.textures, geo: renderer.info.memory.geometries, prog: renderer.info.programs.length }; },
  step(dt = 0.016) { frame(dt); },
});
const resize = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(1); renderer.setSize(w, h); target.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
window.setMap(new URLSearchParams(location.search).get('map') || MAP_ORDER[0]);
let avg = 0;
renderer.setAnimationLoop(() => { const t = performance.now(), dt = Math.min(0.05, (t - lastT) / 1000); lastT = t; if (!moving) return; frame(dt); sync(); const c = performance.now() - t; avg = avg ? avg * 0.95 + c * 0.05 : c; window.frameMs = avg; });
window.READY = true;
