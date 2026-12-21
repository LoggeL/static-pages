/**
 * Test page for effects and post-processing.
 *   fxTest(name, age, view)  builds a scene, runs it to the given age in seconds and freezes it
 *   fxPlay()                 lets it run on
 *   fxBench(name, age)       GPU and CPU cost per frame in milliseconds
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FX } from '../src/render/fx.js';
import { Pipeline } from '../src/render/pipeline.js';
import { KIND, pack } from '../src/render/fx/particles.js';
import { rng } from '../src/math.js';

const quality = window.FX_QUALITY ?? 2;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
document.getElementById('app').append(renderer.domElement);
renderer.info.autoReset = false;
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, .5, 60000), farCamera = camera.clone();
const scene = new THREE.Scene(), farScene = new THREE.Scene();
const pipeline = new Pipeline(renderer, { quality });
let fx = new FX(scene, { quality });
const sunDir = new THREE.Vector3(.34, .56, -.62).normalize(), sunColor = new THREE.Color(1, .965, .91), sunIntensity = 4;
fx.setSun(sunDir, sunColor, sunIntensity);

// ---------------------------------------------------------------- stage
const sun = new THREE.DirectionalLight(sunColor, sunIntensity); sun.position.copy(sunDir); scene.add(sun);
sun.castShadow = true; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .3;
Object.assign(sun.shadow.camera, { left: -130, right: 130, top: 130, bottom: -130, near: 1, far: 800 });
sun.position.copy(sunDir).multiplyScalar(400); scene.add(sun.target);

const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: { uSun: { value: sunDir } }, toneMapped: false,
  vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); }',
  fragmentShader: `varying vec3 d; uniform vec3 uSun;
    float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    void main(){ vec3 v = normalize(d); vec3 g = v * 190., c = floor(g); vec3 f = fract(g) - .5; float s = h(c);
      float st = step(.9935, s) * smoothstep(.32, .0, length(f)) * (.2 + 3. * pow(fract(s * 917.), 6.));
      vec3 col = vec3(st) * mix(vec3(1., .85, .7), vec3(.75, .85, 1.), fract(s * 313.));
      float up = dot(v, normalize(vec3(-.25, -.93, -.45)));
      float limb = smoothstep(.80, .806, up), lit = smoothstep(-.5, .9, dot(normalize(v - up * vec3(-.25, -.93, -.45)), uSun));
      float air = smoothstep(.778, .803, up) * (1. - limb);
      col = mix(col, vec3(.012, .035, .085) * (.25 + 1.3 * lit), limb) + vec3(.05, .20, .55) * air * air * (.4 + lit);
      float m = dot(v, uSun); col += vec3(1., .96, .9) * (smoothstep(.99996, .99998, m) * 900.);
      gl_FragColor = vec4(col, 1.); }`,
}));
farScene.add(sky);
{
  const pm = new THREE.PMREMGenerator(renderer), env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec3 d; void main(){ vec3 v = normalize(d); gl_FragColor = vec4(mix(vec3(.006), vec3(.05, .09, .17), smoothstep(.2, .9, -v.y)), 1.); }' })));
  scene.environment = pm.fromScene(env, 0, .1, 100).texture; pm.dispose();
}

const plate = new THREE.MeshStandardMaterial({ color: 0xa9acab, metalness: .1, roughness: .6, vertexColors: true });
plate.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
    varying vec3 vO; float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
    float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
    .replace('#include <color_fragment>', '#include <color_fragment>\nfloat gr = vn(vO * vec3(1.6, .35, 1.6)) * .5 + vn(vO * 4.) * .3 + vn(vO * 13.) * .2; diffuseColor.rgb *= .52 + .72 * gr;');
};
function hull(seed, len, w, h) {
  const r = rng(seed), parts = [];
  const box = (x, y, z, a, b, c, tone) => {
    const g = new THREE.BoxGeometry(a, b, c); g.translate(x, y, z);
    const n = g.getAttribute('position').count, col = new Float32Array(n * 3).fill(tone); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); parts.push(g);
  };
  box(0, 0, 0, w, h, len, .55);
  for (let z = -len / 2 + 2; z < len / 2 - 2; z += 4) for (const s of [-1, 1]) for (let y = -h / 2 + 2; y < h / 2 - 1; y += 3.6) box(s * (w / 2 + .12), y, z, .3, 3.4 - r() * .3, 3.8 - r() * .4, .72 + r() * .35);
  for (let z = -len / 2 + 2; z < len / 2 - 2; z += 4) for (let x = -w / 2 + 2; x < w / 2 - 1; x += 4) for (const s of [-1, 1]) box(x, s * (h / 2 + .12), z, 3.8 - r() * .4, .3, 3.8 - r() * .4, .72 + r() * .35);
  for (let i = 0; i < len * 3; i++) {
    const s = r.chance(.5) ? 1 : -1, top = r.chance(.45), a = r.range(.3, 1.6), b = r.range(.2, 1.1), c = r.range(.3, 3.4), z = r.range(-len / 2 + 2, len / 2 - 2);
    if (top) box(r.range(-w / 2 + 1, w / 2 - 1), h / 2 + .25 + b / 2, z, a, b, c, r.range(.4, .95)); else box(s * (w / 2 + .25 + b / 2), r.range(-h / 2 + 1, h / 2 - 1), z, b, a, c, r.range(.4, .95));
  }
  for (let i = 0; i < 5; i++) box(r.range(-w / 4, w / 4), h / 2 + 1.5 + i * .4, -len / 4 + i * len / 9, w * .34, 3 + i * .8, len * .07, .85);
  const m = new THREE.Mesh(mergeGeometries(parts), plate); m.castShadow = m.receiveShadow = true; scene.add(m); return m;
}
const A = hull(5, 170, 26, 20); A.position.set(0, 0, 0);
const B = hull(8, 130, 20, 16); B.position.set(-260, 40, -520); B.rotation.y = .7;
const C = hull(13, 90, 14, 12); C.position.set(330, -60, -700); C.rotation.y = -.9;

// ---------------------------------------------------------------- scripted scenes
const V = (x, y, z) => new THREE.Vector3(x, y, z), zero = V(0, 0, 0), up = V(0, 1, 0), right = V(1, 0, 0);
let step = null, plumes = [], shots = [], time = 0, running = false, look = V(0, 0, 0);
const cam = (p, l, fov = 55) => { camera.position.copy(p); look.copy(l); camera.fov = fov; camera.updateProjectionMatrix(); };
const every = (dt, fn) => { let n = 0; return (t) => { while (n * dt <= t) { fn(n * dt); n++; } }; };
function plumeAt(pos, dir, r, color, throttle) {
  const p = fx.createPlume(r, color); p.throttle = throttle;
  const z = dir.clone().normalize(), x = V(0, 1, 0).cross(z); if (x.lengthSq() < .01) x.set(1, 0, 0); x.normalize();
  p.matrix.makeBasis(x, z.clone().cross(x), z).setPosition(pos); plumes.push(p); return p;
}
const missile = (p0, v, kind) => { const pos = V(); return (t, dt) => { pos.copy(p0).addScaledVector(v, t); fx.trail(pos, v, kind, dt); }; };
const chain = (...f) => (t, dt) => { for (const g of f) g(t, dt); };

const TESTS = {
  explosion() { cam(V(62, 24, 58), V(20, 6, 0)); fx.explosion(V(24, 8, 0), zero, 15, 'missile'); },
  he() { cam(V(40, 14, 28), V(16, 4, 0)); fx.explosion(V(17, 5, 0), zero, 5, 'he'); },
  space() { cam(V(6, 72, 84), V(30, 90, 0)); fx.explosion(V(30, 90, 0), V(8, 0, 0), 26, 'torpedo'); },
  internal() { cam(V(46, 18, 34), V(13, 2, 0)); fx.explosion(V(13, 3, 0), zero, 10, 'internal'); },
  fighter() { cam(V(40, 34, 60), V(10, 30, 0)); fx.explosion(V(10, 30, 0), V(-20, 5, -30), 8, 'fighter'); },
  reactor() { cam(V(60, 90, 420), V(-120, 40, -300)); A.visible = false; fx.explosion(V(-240, 45, -480), zero, 75, 'reactor'); },
  reactorNear() { cam(V(120, 50, 190), V(-10, 0, 0)); fx.explosion(V(0, 0, -20), zero, 60, 'reactor'); },
  vent() { cam(V(44, 14, 40), V(24, 4, 4)); const p = V(13.4, 3, 2), d = V(1, .16, .28).normalize(), v = V(0, 0, 0); step = (t, dt) => fx.vent(p, d, v, 1, dt); },
  ventBack() { cam(V(30, -6, -46), V(24, 4, 4)); const p = V(13.4, 3, 2), d = V(1, .16, .28).normalize(); step = (t, dt) => fx.vent(p, d, zero, .7, dt); },
  ventFar() { cam(V(190, 90, 300), V(20, 0, 0)); const p = V(13.4, 3, 2), q = V(4, 10.4, -40); step = (t, dt) => { fx.vent(p, right, zero, 1, dt); fx.vent(q, up, zero, .5, dt); }; },
  fire() { cam(V(34, 10, 22), V(13, 3, 0)); const p = V(13.6, 3, 2), q = V(13.6, 0, -9); step = (t, dt) => { fx.fire(p, zero, 3, dt); fx.fire(q, zero, 1.6, dt); }; },
  impacts() {
    cam(V(38, 10, 24), V(13, 2, 0));
    step = chain(every(.9, (t) => { fx.impact(V(13.5, 4, -8), right, zero, 2, 'he'); fx.impact(V(13.5, 3, 2), right, zero, 1.5, 'kinetic'); }), every(.06, () => fx.impact(V(13.5, -3 + Math.random() * 5, 8 + Math.random() * 6), right, zero, .3, 'pdc')), every(.3, () => fx.impact(V(13.5, 7, 8), right, zero, .8, 'ricochet')));
  },
  muzzle() {
    cam(V(34, 26, 30), V(4, 12, -4)); const d = V(.25, .12, -1).normalize();
    step = every(1.2, () => { fx.muzzle(V(-6, 14, -10), d, zero, 1.4, 'cannon'); fx.muzzle(V(4, 14, -10), d, zero, 1.5, 'rail'); fx.muzzle(V(13, 14, -10), d, zero, 2.4, 'heavy'); fx.muzzle(V(8, 11, 8), up, zero, 1.6, 'missile'); });
  },
  tracers() {
    cam(V(90, 34, 60), V(-60, 40, -120)); shots = [];
    const r = rng(3); for (let i = 0; i < 70; i++) { const s = V(6, 14, -20), a = r() * 6.28, q = r() * .03, d = V(-.92 + q * Math.cos(a), .245 + q * Math.sin(a), -.7).normalize(); shots.push({ p0: s, v: d.multiplyScalar(1100), kind: 'pdc', side: 0, t0: -i * .012 - r() * .004 }); }
    for (let i = 0; i < 30; i++) { const a = r() * 6.28, q = r() * .03, d = V(.53 + q * Math.cos(a), .125 + q * Math.sin(a), 1).normalize(); shots.push({ p0: V(-300, 20, -520), v: d.multiplyScalar(1000), kind: 'pdc', side: 1, t0: -i * .015 }); }
    for (let i = 0; i < 5; i++) shots.push({ p0: V(-4 + i, 14, 10), v: V(-.35, .06 + i * .01, -1).normalize().multiplyScalar(900), kind: 'cannon', side: 0, t0: -.1 - i * .05 });
    shots.push({ p0: V(0, 14, 0), v: V(-.30, .02, -1).normalize().multiplyScalar(6000), kind: 'rail', side: 0, t0: -.03 }, { p0: V(8, 13, -30), v: V(-.2, .12, -1).normalize().multiplyScalar(620), kind: 'heavy', side: 0, t0: -.12 }, { p0: V(11, 13, -30), v: V(-.2, .12, -1).normalize().multiplyScalar(620), kind: 'heavy', side: 0, t0: -.15 });
  },
  plumes() {
    cam(V(70, 26, 150), V(0, 0, 90)); const back = V(0, 0, 1);
    plumeAt(V(-7, 3, 86), back, 3.2, 0xffc890, 1); plumeAt(V(7, 3, 86), back, 3.2, 0xffc890, .55); plumeAt(V(-7, -5, 86), back, 2.2, 0x9cc4ff, 1.5); plumeAt(V(7, -5, 86), back, 2.2, 0x9cc4ff, .15);
  },
  plumesBehind() { cam(V(6, 14, 190), V(0, 2, 60)); const back = V(0, 0, 1); for (const x of [-7, 7]) for (const y of [-5, 4]) plumeAt(V(x, y, 86), back, 3, 0xffc890, 1); },
  missiles() {
    cam(V(30, 34, 40), V(-20, 34, -60));
    step = chain(missile(V(120, 24, 40), V(-160, 12, -120), 'missile'), missile(V(26, 16, 70), V(-40, 26, -140), 'missile'), missile(V(150, 40, 10), V(-150, 6, -50), 'torpedo'), missile(V(-90, 14, 30), V(90, 32, -210), 'missile'));
  },
  rcs() { cam(V(34, 8, -60), V(13, 2, -76)); step = (t, dt) => { fx.rcs(V(13.4, 4, -78), right, zero, 1, dt); fx.rcs(V(13.4, -3, -78), right, zero, .4, dt); fx.rcs(V(9, 10.3, -76), up, zero, 1, dt); }; },
  shards() { cam(V(40, 16, 30), V(24, 6, 0)); fx.shards(V(18, 6, 0), V(5, 0, 0), 260, 9, 1.4, 1); fx.shards(V(18, 6, 0), V(4, 1, 0), 40, 5, 3.2, .8); },
  shardsNear() { cam(V(30, 8, 13), V(20, 6, 0)); fx.shards(V(18, 6, 0), V(4, 0, 2), 160, 4, 1.8, 1); },
  dust() { cam(V(40, 34, 60), V(10, 30, 0)); fx.dust(V(10, 30, 0), V(2, 0, 0), 6); },
  sun() { cam(V(10, 16, 70), V(20, 40, 10)); camera.position.set(-10, 14, 66); look.copy(camera.position).add(V(.62, .42, -.80)); },
  sunEdge() { camera.position.set(-10, 10, 66); look.copy(camera.position).add(V(-.12, .42, -.80)); },
  hurt() { cam(V(70, 40, 110), V(0, 0, 0)); window.fxHurt = 1; },
  hull() { cam(V(42, 24, 40), V(6, 4, 0)); },
  everything() {
    cam(V(62, 34, 132), V(-60, 14, -140)); TESTS.tracers(); cam(V(62, 34, 132), V(-60, 14, -140));
    const back = V(0, 0, 1); for (const x of [-7, 7]) for (const y of [-5, 4]) plumeAt(V(x, y, 86), back, 3, 0xffc890, .9);
    const p = V(13.4, 3, 24), d = V(1, .2, .25).normalize(), h = V(13.6, 2, 34);
    const m = [missile(V(20, 12, 60), V(-60, 20, -200), 'missile'), missile(V(-90, 34, -20), V(-90, 16, -170), 'missile'), missile(V(-60, 24, 10), V(-120, 4, -130), 'torpedo')];
    step = chain((t, dt) => { fx.vent(p, d, zero, 1, dt); fx.fire(h, zero, 2.2, dt); }, ...m, every(1.7, (t) => t > 0 && fx.explosion(V(-262, 48, -505), zero, 24, 'torpedo')), every(1.1, () => fx.explosion(V(-110, 60, -230), V(20, 0, 10), 7, 'fighter')), every(1.3, () => { fx.impact(V(13.5, 4, 10), right, zero, 2, 'he'); }), every(2, () => fx.shards(V(20, 6, 24), V(9, 1, 2), 90, 6, 1.3, .9)));
  },
  /** The load the budget is written for: 30000 live particles, 200 projectiles, 30 plumes. */
  heavy() {
    TESTS.everything(); const base = step, r = rng(9), back = V(0, 0, 1);
    for (let i = 0; i < 26; i++) plumeAt(V(-400 + i * 30, 60 + r() * 60, -500 - r() * 300), back, 2 + r() * 2, 0xffc890, 1);
    const vents = Array.from({ length: 14 }, (_, i) => [V(13.5, -6 + i % 4 * 4, -70 + i * 11), V(1, r() - .5, r() - .5).normalize()]);
    for (let i = 0; i < 120; i++) shots.push({ p0: V(-300 + i * 4, 20, -520), v: V(r() - .5, r() * .3, 1).normalize().multiplyScalar(300), kind: 'pdc', side: 1, t0: -r() });
    step = chain(base, (t, dt) => { for (const [p, d] of vents) fx.vent(p, d, zero, 1, dt); }, every(.12, () => { const p = V(r.range(-300, 60), r.range(10, 90), r.range(-600, -20)); fx.explosion(p, zero, r.range(6, 22), r.pick(['he', 'missile', 'fighter', 'torpedo'])); }));
  },
};

function reset() {
  let s = 77; const f = rng(s); Math.random = f;      // reproducible pictures
  fx.clear(); for (const p of plumes) p.dispose(); plumes = []; shots = []; step = null; time = 0; window.fxHurt = 0; A.visible = true;
}
const list = [];
function advance(dt) {
  time += dt;
  camera.lookAt(look); camera.updateMatrixWorld();
  const t0 = performance.now();
  fx.update(time, dt, camera);
  step?.(time, dt);
  let n = 0;
  for (const s of shots) {
    const age = time - s.t0; if (age < 0) continue;
    const o = list[n] ||= { pos: V(), vel: V(), kind: '', side: 0, age: 0 };
    o.pos.copy(s.p0).addScaledVector(s.v, age); o.vel.copy(s.v); o.kind = s.kind; o.side = s.side; o.age = age; n++;
  }
  fx.setProjectiles(list, n);
  return performance.now() - t0;
}
function draw() {
  farCamera.fov = camera.fov; farCamera.aspect = camera.aspect; farCamera.updateProjectionMatrix(); farCamera.quaternion.copy(camera.quaternion);
  renderer.info.reset();
  pipeline.render({ farScene, farCamera, scene, camera, sunDir, sunColor, sunVisible: 1, exposure: 1, time, hurt: window.fxHurt || 0 });
}
window.fxTest = (name, age = .5) => { reset(); running = false; TESTS[name](); const dt = 1 / 60; do { advance(Math.min(dt, Math.max(1e-6, age - time))); draw(); } while (time < age - 1e-6); draw(); };
window.fxGoto = (age) => { while (time < age - 1e-6) { advance(Math.min(1 / 60, age - time)); draw(); } draw(); };
window.fxPlay = () => { running = true; };
window.fxView = (p, l, fov) => { cam(V(...p), V(...l), fov); camera.lookAt(look); camera.updateMatrixWorld(); draw(); draw(); };
window.fxOnly = (...n) => { for (const k of ['vapour', 'hot', 'volume', 'plume']) fx[k].mesh.visible = !n.length || n.includes(k); draw(); };
window.fxNames = Object.keys(TESTS);
window.fxDraw = draw; window.fxAdvance = advance;
window.fxQuality = (q) => { for (const p of plumes) p.dispose(); plumes = []; fx.dispose(); fx = window.fx = new FX(scene, { quality: q }); fx.setSun(sunDir, sunColor, sunIntensity); pipeline.setQuality(q); };
Object.assign(window, { fx, pipeline, renderer, THREE, scene, camera });

/** Contract checks that need a GPU: a paused game stands still, call order does not matter, nothing recompiles. */
window.fxCheck = () => {
  const out = {}, w = innerWidth, h = innerHeight, a = new Uint8Array(w * h * 4), b = new Uint8Array(w * h * 4);
  const grab = (t) => { gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, t); };
  const differ = () => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) n++; return n; };
  // The first update after an emission hands the new particles over, so the picture must stand still from there on.
  window.fxTest('everything', 1.3); grab(a);
  fx.update(time, 0, camera); draw(); grab(b); out.handoverPixels = differ(); a.set(b);
  for (let i = 0; i < 5; i++) { fx.update(time, 0, camera); draw(); } grab(b); out.pausedPixelsChanged = differ();
  window.fxTest('everything', 1.25); fx.update(time, 0, camera); draw(); grab(a); draw(); grab(b); out.redrawPixelsChanged = differ();
  const p = V(0, 30, 0), v = V(40, 0, 0);
  for (const order of ['before', 'after']) {
    fx.clear(); time = 0;
    for (let i = 0; i < 20; i++) { time += 1 / 60; if (order === 'before') { fx.trail(p, v, 'missile', 1 / 60); fx.vent(p, v, v, 1, 1 / 60); } fx.update(time, 1 / 60, camera); if (order === 'after') { fx.trail(p, v, 'missile', 1 / 60); fx.vent(p, v, v, 1, 1 / 60); } draw(); }
    out[order] = [fx.flames.count, fx.plume.jetCount];
    time += 1 / 60; fx.update(time, 1 / 60, camera); draw(); time += 1 / 60; fx.update(time, 1 / 60, camera); draw();
    out[order + 'Gone'] = [fx.flames.count, fx.plume.jetCount];
  }
  window.fxTest('heavy', .3); const n0 = renderer.info.programs.length; window.fxGoto(3); out.programs = [n0, renderer.info.programs.length];
  fx.vent(p, V(0, 1, 0), v, 1, 1 / 60); fx.vent(p, V(0, -1, 0), v, 1, 1 / 60); fx.impact(p, V(0, 1, 0), v, 2, 'he'); fx.explosion(p, v, 1); fx.explosion(p, v, 80, 'reactor'); fx.muzzle(p, V(0, 1, 0), v, 1, 'rail'); fx.rcs(p, V(0, 1, 0), v, 1, 1 / 60); fx.dust(p, v, 3); fx.shards(p, v, 40, 5, 1, 1);
  const bad = (r) => { let k = 0; for (const x of r.data) if (!Number.isFinite(x)) k++; return k; };
  out.notFinite = [fx.vapour, fx.hot, fx.points, fx.volume, ...fx.shard.sets].reduce((s, x) => s + bad(x.ring), 0);
  out.lights = scene.children.filter((x) => x.isPointLight).length; out.glError = gl.getError();
  fx.clear(); draw(); out.afterClear = [fx.vapour, fx.hot, fx.points, fx.volume].map((x) => x.ring.drawn);
  // Exhaust trails stay closed when the simulation ticks at 60 Hz and the picture runs at 60, 120 or uneven rates.
  const holes = (rate) => {
    fx.clear(); time = 0; const speed = 420, q = V(0, 30, 0), w = V(speed, 0, 0); let acc = 0;
    for (let i = 0; i < 90; i++) { const dt = rate(i); time += dt; acc += dt; while (acc >= 1 / 60) { acc -= 1 / 60; q.x += speed / 60; } fx.update(time, dt, camera); fx.trail(q, w, 'missile', dt); }
    // Widest hole at the moment of drawing, in radii of the clouds beside it.
    const g = fx.vapour.ring, d = g.data, list = [];
    for (let i = 0; i < g.used; i++) { const o = i * 16, t = time - d[o + 3]; if (d[o + 7] > 1) list.push([d[o] + d[o + 4] * t, d[o + 8] + d[o + 9] * t]); }
    list.sort((m, n) => m[0] - n[0]); let gap = 0; for (let i = 1; i < list.length; i++) gap = Math.max(gap, (list[i][0] - list[i - 1][0]) / (list[i][1] + list[i - 1][1]) * 2); return +gap.toFixed(2);
  };
  out.trailHoles = { hz60: holes(() => 1 / 60), hz120: holes(() => 1 / 120), uneven: holes((i) => [1 / 90, 1 / 40, 1 / 144][i % 3]) };
  fx.clear(); const t0 = performance.now(); for (let i = 0; i < 40; i++) pipeline.setSize(1600 - i, 900, 1); out.resizeMs = +((performance.now() - t0) / 40).toFixed(3); pipeline.setSize(w, h, 1);
  return out;
};

/**
 * GPU cost of moving frames, uploads included, from timer queries. All variants take turns, so that a changing clock hits them alike;
 * a share is the median of the differences within one round.
 */
const gl = renderer.getContext(), ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
const one = new Uint8Array(4), fence = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
async function gpu(fn) {
  fn(); fence();                                           // settles uploads the previous variant has held back, then waits for an idle GPU
  const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); fn(); gl.endQuery(ext.TIME_ELAPSED_EXT); gl.flush();
  while (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) await new Promise((r) => setTimeout(r, 0));
  const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); return ms;
}
const middle = (a) => +a.slice().sort((x, y) => x - y)[a.length >> 1].toFixed(2);
window.fxBench = async (name = 'heavy', age = 4, particles = 0, rounds = 15) => {
  window.fxTest(name, age);
  const live = (p) => { const d = p.ring.data; let n = 0; for (let i = 0; i < p.ring.used; i++) { const o = i * 16; if (time >= d[o + 3] - 1e-3 && time < d[o + 3] + d[o + 7]) n++; } return n; };
  const alive = () => live(fx.vapour) + live(fx.hot) + live(fx.points);
  // Top up with sparks and sunlit vapour across the view until the asked number is alive.
  const r = rng(4), room = fx.points.ring.capacity - live(fx.points);
  for (let i = 0, need = particles - alive(), dots = Math.min(room, need * .7); i < need; i++) {
    const x = r.range(-260, 60), y = r.range(-20, 110), z = r.range(-420, 20);
    if (i < dots) fx.points.add(x, y, z, time, r() * 9, r() * 9, r() * 9, 30, .06, 0, KIND.SPARK, 2.6, 12, 0, pack(1, 1, 1), 0);
    else fx.vapour.add(x, y, z, time, r() * 4, r() * 4, r() * 4, 30, r.range(1, 2.5), .1, KIND.PUFF, 0, 0, .5, pack(.6, .6, .62), .9);
  }
  for (let i = particles - alive(); i > 0; i--) fx.vapour.add(r.range(-260, 60), r.range(-20, 110), r.range(-420, 20), time, 0, 0, 0, 30, 1.5, .1, KIND.PUFF, 0, 0, .5, pack(.6, .6, .62), .9);   // in place of records the ring has overwritten
  fx.update(time, 0, camera); draw();
  const count = { vapour: live(fx.vapour), hot: live(fx.hot), points: live(fx.points), volumes: live(fx.volume), shards: fx.shard.sets.reduce((s, x) => s + live(x), 0), plumes: plumes.length, shots: shots.length };
  const parts = { points: [fx.points.mesh], volumes: [fx.volume.mesh], gas: [fx.vapour.mesh, fx.hot.mesh], plumes: [fx.plume.mesh], streaks: [fx.shots.mesh, fx.flames.mesh], shards: fx.shard.sets.map((x) => x.mesh) };
  const every = Object.values(parts).flat(), without = (list, fn) => async () => { for (const m of list) m.visible = false; const t = await gpu(fn); for (const m of list) m.visible = true; return t; };
  const bare = () => { renderer.autoClear = false; renderer.setRenderTarget(pipeline.target); renderer.clear(); renderer.render(farScene, farCamera); renderer.clear(false, true, false); renderer.render(scene, camera); renderer.setRenderTarget(null); renderer.autoClear = true; };
  const cpu = [], play = () => { cpu.push(advance(1 / 60)); draw(); };
  const runs = { all: () => gpu(play), stage: without(every, play), bare: without(every, bare) };
  for (const k in parts) runs[k] = without(parts[k], play);
  runs.engines = async () => { const l = plumes.map((p) => p.visible); for (const p of plumes) p.visible = false; const ms = await gpu(play); plumes.forEach((p, i) => { p.visible = l[i]; }); return ms; };
  runs.vents = async () => { const own = fx.plume.jet; fx.plume.jet = () => {}; const ms = await gpu(play); fx.plume.jet = own; return ms; };
  const t = Object.fromEntries(Object.keys(runs).map((k) => [k, []]));
  const order = Object.keys(runs);
  for (let i = -3; i < rounds; i++) for (const k of order.sort(() => r() - .5)) { const ms = await runs[k](); if (i >= 0) t[k].push(ms); }
  const less = (a, b) => middle(t[a].map((x, i) => x - t[b][i])), cost = {};
  for (const k of [...Object.keys(parts), 'engines', 'vents']) cost[k] = less('all', k);
  const least = Object.fromEntries(['all', 'stage', 'bare'].map((k) => [k, +Math.min(...t[k]).toFixed(2)]));
  cpu.sort((a, b) => a - b);
  return { count, alive: alive(), frame: middle(t.all), effects: less('all', 'stage'), post: less('stage', 'bare'), scene: middle(t.bare), least, cost, cpu: [cpu.length >> 1, cpu.length * .98 | 0].map((i) => +cpu[i].toFixed(2)), draws: renderer.info.render.calls };
};

window.frameMs = 0;
function size() { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); pipeline.setSize(innerWidth, innerHeight, Math.min(2, devicePixelRatio)); }
addEventListener('resize', size); size();
let last = performance.now();
(function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, Math.max(0, (now - last) / 1000)) || 0; last = now;
  if (!running) return;
  const t0 = performance.now(); advance(dt); draw(); window.frameMs += (performance.now() - t0 - window.frameMs) * .05;
})(last);
const hash = location.hash.slice(1);
window.fxTest(TESTS[hash] ? hash : 'everything', 1.2);
if (hash) running = true;
window.READY = true;
