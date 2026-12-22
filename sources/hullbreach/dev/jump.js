import * as THREE from 'three';
import { createEnvironment } from '../src/render/environment.js';
import { Pipeline } from '../src/render/pipeline.js';
import { FX } from '../src/render/fx.js';
import { JumpFX, BLINK, DURATION } from '../src/render/jump.js';
import { buildClass } from '../src/ship/generate.js';
import { Hull } from '../src/ship/hull.js';
import { HullView } from '../src/render/hullview.js';
import { shared } from '../src/render/material.js';

/**
 * Jump drive on real hulls in front of a real map.
 *   show(kind, age, view)   'arrive' | 'depart', seconds since the start, 'side' | 'bow' | 'stern' | 'far' | 'under' | [x, y, z] camera offset in ship lengths
 *   jumpBench(n)            GPU and CPU cost per frame of n jumps at once, in milliseconds
 */
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); document.getElementById('app').append(renderer.domElement);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 1, 60000), pipeline = new Pipeline(renderer, { quality: 2 }), fx = new FX(scene, { quality: 2 }), jump = new JumpFX(scene);
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); pipeline.setSize(innerWidth, innerHeight, 1);
const sun = new THREE.DirectionalLight(0xffffff, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .15; scene.add(sun, sun.target);
const q = new THREE.Quaternion(), dir = new THREE.Vector3(0, 0, -1), at = new THREE.Vector3(0, 0, 600), v = new THREE.Vector3(), px = new Uint8Array(4), gl = renderer.getContext(); let env, hull, view, time = 100;
const VIEWS = { side: [1.15, .28, -.25], bow: [.35, .12, -1.5], stern: [.30, .25, 1.35], far: [9, 1.5, 6], under: [-.8, -.7, -.6], three: [.9, .45, -1.0] };
const draw = (dt = 0) => { shared.uTime.value = time; env.update(time, dt, camera); jump.update(time, fx.light); fx.update(time, dt, camera); view.sync(1); scene.updateMatrixWorld(); renderer.info.reset(); pipeline.render({ farScene: env.farScene, farCamera: env.farCamera, scene, camera, sunDir: env.sunDir, sunColor: env.sunColor, sunVisible: 1, exposure: env.exposure, time, hurt: 0 }); };
Object.assign(window, {
  setMap(id) { if (env) { scene.remove(env.group); env.dispose(); } env = createEnvironment(renderer, id, { quality: 2 }); scene.add(env.group); scene.environment = env.envMap; scene.environmentIntensity = env.envIntensity * 1.6; sun.color.copy(env.sunColor); sun.intensity = env.sunIntensity; fx.setSun(env.sunDir, env.sunColor, env.sunIntensity); },
  ship(id) { view?.dispose(); const cls = buildClass(id); hull = new Hull(cls, 0); view = new HullView(renderer, scene, hull); view.build(0); view.setPose(0, at.x, at.y, at.z, q); const r = cls.radius, c = sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = 1; c.far = r * 5; c.updateProjectionMatrix(); sun.target.position.copy(at); sun.position.copy(at).addScaledVector(env.sunDir, r * 2.5); },
  show(kind, age, cam = 'side', from = kind) {
    const L = hull.cls.radius * 2, o = VIEWS[cam] || cam; camera.position.set(o[0] * L, o[1] * L, o[2] * L).add(at); camera.lookAt(at); camera.updateMatrixWorld(); jump.clear(); fx.clear(); time += 10; jump.update(time);
    jump[from]({ pos: at, dir, length: L }); const t0 = time; const here = (t) => kind === 'arrive' ? t >= BLINK : t < BLINK;
    for (const g of view.pieces.values()) g.group.visible = here(age); for (let t = 0; t < age; t += .02) { time = t0 + t; jump.update(time, fx.light); fx.update(time, .02, camera); } time = t0 + age; draw(); return [L, renderer.info.render.calls, renderer.info.render.triangles];
  },
  jumpBench(n) { const run = () => { let cpu = 0, all = 0; for (let i = 0; i < 40; i++) { const a = performance.now(); draw(); const b = performance.now(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (i >= 10) { cpu += b - a; all += performance.now() - a; } } return [cpu / 30, all / 30].map((x) => +x.toFixed(2)); };
    jump.clear(); time += 10; const off = run(); const L = hull.cls.radius * 2; for (let i = 0; i < n; i++) jump.arrive({ pos: v.copy(at).add({ x: (i - n / 2) * L * .5, y: 0, z: 0 }), dir, length: L }); time += BLINK + .06; const on = run(); return { off, on }; },
  DURATION, BLINK, camera, jump, renderer,
});
setMap('orbit'); ship('destroyer'); show('arrive', 1); window.READY = true;
