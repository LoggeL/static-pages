// Prüfansicht für das Level: lädt es mit dem Welt-Lader der Engine (Lightmaps, Probes, Türen, Scheiben, Himmel)
// und bildet deren Belichtung und Tonwert nach. Ohne Linsen- und Kamera-Effekte.
// URL: ?mood=day|night  &lm=1 (nur Lightmap)  &col=1 (Kollision als Drahtgitter)  &nodecal=1
import * as THREE from 'three';
import { World } from '../../../src/world/world.js';
import { Assets } from '../../../src/core/assets.js';

const Q = new URLSearchParams(location.search);
const MOOD = Q.get('mood') || 'day';

// Tonwert wie im Endbild der Engine (ACES-Näherung, abgesoffenes Schwarz, etwas entsättigt, warm)
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace(
  'vec3 CustomToneMapping( vec3 color ) { return color; }',
  `vec3 CustomToneMapping( vec3 color ) {
    vec3 x = color * toneMappingExposure * 0.9;
    vec3 y = clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    y = clamp((y - 0.006) / (0.965 - 0.006), 0.0, 1.0);
    float l = dot(y, vec3(0.2126, 0.7152, 0.0722));
    y = mix(vec3(l), y, 0.82);
    return y * mix(vec3(1.0), vec3(1.045, 1.0, 0.92), 1.0 - smoothstep(0.5, 1.0, l));
  }`);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.CustomToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(82, innerWidth / innerHeight, 0.05, 300);
camera.rotation.order = 'YXZ';

const assets = new Assets('assets/', String(Date.now()));
assets.gltfLoader.dracoLoader.setDecoderPath('draco/');
const world = new World(scene, { emit() {} }, renderer);
await world.load(assets, MOOD);

world.root.traverse((o) => {
  if (!o.isMesh) return;
  if (Q.get('nodecal') === '1' && o.name.startsWith('decal_')) o.visible = false;
  if (Q.get('lm') === '1' && o.material.lightMap) {
    o.material.map = null;
    o.material.normalMap = null;
    o.material.color.set(0xbbbbbb);
    o.material.needsUpdate = true;
  }
});
if (Q.get('col') === '1') {
  const g = await assets.gltf('level/level.glb');
  const wire = new THREE.MeshBasicMaterial({ color: 0x00ff44, wireframe: true });
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    let n = o;
    while (n.parent && n.parent !== g.scene) n = n.parent;
    o.visible = n.name.startsWith('col_');
    o.material = wire;
  });
  scene.add(g.scene);
}

// Belichtung wie LUMA/ADAPT der Engine
const W = 64, Hh = 36;
const rt = new THREE.WebGLRenderTarget(W, Hh, { type: THREE.HalfFloatType });
const buf = new Uint16Array(W * Hh * 4);
function expose(bias = 0) {
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.readRenderTargetPixels(rt, 0, 0, W, Hh, buf);
  renderer.setRenderTarget(null);
  let sum = 0, n = 0;
  const f = THREE.DataUtils.fromHalfFloat;
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    const L = 0.2126 * f(buf[i]) + 0.7152 * f(buf[i + 1]) + 0.0722 * f(buf[i + 2]);
    const dx = ((x + 0.5) / W - 0.5) * 1.6, dy = ((y + 0.5) / Hh - 0.5) * 1.9;
    const w = 0.25 + Math.exp(-(dx * dx + dy * dy) * 1.6);
    sum += Math.log2(Math.min(32, Math.max(0.001, L))) * w; n += w;
  }
  const avg = sum / n;
  const [key, min, max] = MOOD === 'night' ? [0.085, -1.5, 2.6] : [0.17, -2.4, 2.6];
  const ev = Math.min(max, Math.max(min, (Math.log2(key) - avg) * 0.82)) + bias;
  return { exposure: 2 ** ev, ev: +ev.toFixed(2), avg: +avg.toFixed(2) };
}

window.view = (v) => {
  camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
  camera.rotation.set(((v.pitch ?? -4) * Math.PI) / 180, v.yaw ?? 0, 0);
  camera.fov = v.fov ?? 82;
  camera.updateProjectionMatrix();
  const ex = v.exposure ? { exposure: v.exposure } : expose(v.bias ?? 0);
  renderer.toneMappingExposure = ex.exposure;
  renderer.info.reset();
  renderer.render(scene, camera);
  return { ...ex, calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
};
const sp = world.level.spawnPlayer;
window.view({ pos: [sp.pos[0], sp.pos[1] + 1.4, sp.pos[2]], yaw: sp.yaw });
window.stats = { doors: world.doors.length, panes: world.panes.length, probes: world.probes.length };
window.level = world.level;
window.world = world;
window.__ready = true;
