/**
 * The renderer of the game.
 *
 * Pipeline per frame: (contact shadow capture) -> scene into a multisampled HDR buffer with depth
 * -> half resolution ambient occlusion -> highlight mask and glow -> composite to the canvas with
 * tone mapping. Quality steps down on phones and when the frame rate stays low.
 *
 * Objects with `userData.cutaway = (camera) => boolean` are shown only while it returns true; the
 * workshop uses this to open up walls and ceiling when the camera leaves the room.
 *
 * `?q=0|1|2` in the page URL pins a quality level (for testing).
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { CreateStage, Stage } from '../core/types';
import { ContactShadow } from './contact';
import { createEnvironment } from './environment';
import { Ghoster } from './ghost';
import { AmbientOcclusion, createCompositeMaterial, Highlighter } from './passes';

interface Quality {
  /** Upper limit of the device pixel ratio. */
  dpr: number;
  /** Upper limit of rendered pixels. */
  pixels: number;
  samples: number;
  ao: boolean;
  shadowSize: number;
  shadowEvery: number;
  contactEvery: number;
}

const QUALITY: readonly Quality[] = [
  { dpr: 1.1, pixels: 1.3e6, samples: 2, ao: false, shadowSize: 1024, shadowEvery: 3, contactEvery: 30 },
  { dpr: 1.5, pixels: 2.4e6, samples: 4, ao: false, shadowSize: 1536, shadowEvery: 1, contactEvery: 10 },
  { dpr: 2, pixels: 4.4e6, samples: 4, ao: true, shadowSize: 2048, shadowEvery: 1, contactEvery: 6 },
];

/** Median frame time above this (milliseconds) lowers the quality. */
const SLOW_FRAME = 24;
const LAMP_INTENSITY = 2.4;

export const createStage: CreateStage = (container) => {
  const renderer = new THREE.WebGLRenderer({
    antialias: false,
    stencil: false,
    depth: false,
    powerPreference: 'high-performance',
  });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.domElement.style.display = 'block';
  container.append(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1a1f29);
  let environment = createEnvironment(renderer);
  scene.environment = environment.texture;
  scene.environmentIntensity = 1.05;

  const camera = new THREE.PerspectiveCamera(42, 1, 0.02, 60);
  camera.position.set(-3.1, 1.9, 3.6);
  camera.lookAt(0, 0.7, 0.4);

  // ---- lights --------------------------------------------------------------
  const rig = new THREE.Group();
  rig.name = 'stage.lights';
  const hemisphere = new THREE.HemisphereLight(0xdfe9ff, 0x8d8072, 0.32);

  const key = new THREE.DirectionalLight(0xfff1df, 1.55);
  key.position.set(-2.2, 5.0, 2.4);
  key.target.position.set(0, 0.4, 0.2);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -3.3, right: 3.3, top: 3.5, bottom: -3.5, near: 1.5, far: 9.5 });
  key.shadow.bias = -0.00025;
  key.shadow.normalBias = 0.012;
  key.shadow.radius = 4;

  // Light bounced off the floor: keeps the underside and wheel arches readable.
  const bounce = new THREE.DirectionalLight(0xe8dccb, 0.9);
  bounce.position.set(-1.4, -3, 0.9);

  // Weak light travelling with the viewer, so whatever is looked at never turns into a black blob.
  const viewLight = new THREE.DirectionalLight(0xe9f0ff, 0.74);

  const lamp = new THREE.SpotLight(0xfff1da, 0, 3.2, 0.6, 0.7, 2);

  rig.add(hemisphere, key, key.target, bounce, bounce.target, viewLight, viewLight.target, lamp, lamp.target);
  scene.add(rig);

  // ---- passes --------------------------------------------------------------
  const contact = new ContactShadow();
  scene.add(contact.plane);
  const ghoster = new Ghoster();
  const highlighter = new Highlighter();
  const occlusion = new AmbientOcclusion();
  const composite = createCompositeMaterial();
  const quad = new FullScreenQuad(composite);
  const sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
    stencilBuffer: false,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.UnsignedIntType),
  });

  // ---- quality -------------------------------------------------------------
  const pinned = new URLSearchParams(location.search).get('q');
  const touch = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  let level = pinned !== null ? THREE.MathUtils.clamp(Number(pinned) | 0, 0, 2) : touch ? 1 : 2;
  let quality = QUALITY[level];

  const size = new THREE.Vector2(container.clientWidth || innerWidth, container.clientHeight || innerHeight);
  const buffer = new THREE.Vector2();

  const applySize = (): void => {
    const width = Math.max(1, size.x);
    const height = Math.max(1, size.y);
    let ratio = Math.min(window.devicePixelRatio || 1, quality.dpr);
    const pixels = width * height * ratio * ratio;
    if (pixels > quality.pixels) ratio *= Math.sqrt(quality.pixels / pixels);
    ratio = Math.max(ratio, 0.75);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height);
    renderer.getDrawingBufferSize(buffer);
    sceneTarget.setSize(buffer.x, buffer.y);
    highlighter.setSize(buffer.x, buffer.y);
    occlusion.setSize(buffer.x, buffer.y);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  const applyQuality = (): void => {
    quality = QUALITY[level];
    if (sceneTarget.samples !== quality.samples) {
      sceneTarget.samples = quality.samples;
      sceneTarget.dispose();
      highlighter.mask.samples = quality.samples;
      highlighter.mask.dispose();
    }
    if (key.shadow.mapSize.x !== quality.shadowSize) {
      key.shadow.mapSize.setScalar(quality.shadowSize);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
    renderer.domElement.dataset.quality = String(level);
    applySize();
  };
  applyQuality();

  // ---- frame time watch ----------------------------------------------------
  let frame = 0;
  let time = 0;
  let last = 0;
  let settle = 90;
  const samples: number[] = [];

  const watchFrameTime = (): void => {
    const now = performance.now();
    const elapsed = now - last;
    last = now;
    if (pinned !== null || level === 0) return;
    // Hidden tabs and one-off hitches (shader compilation) do not count.
    if (elapsed > 250 || document.hidden) return;
    if (settle > 0) {
      settle--;
      return;
    }
    samples.push(elapsed);
    if (samples.length < 90) return;
    samples.sort((a, b) => a - b);
    const median = samples[samples.length >> 1];
    samples.length = 0;
    if (median > SLOW_FRAME) {
      level--;
      settle = 60;
      applyQuality();
    }
  };

  // ---- inspection lamp and view light ---------------------------------------
  let lampTarget: THREE.Vector3 | null = null;
  const lampAim = new THREE.Vector3();
  const lampHome = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const tmp = new THREE.Vector3();

  const placeLights = (dt: number): void => {
    camera.updateMatrixWorld();
    camera.getWorldDirection(forward);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);

    viewLight.target.position.copy(camera.position).addScaledVector(forward, 1.5);
    tmp.copy(forward).negate().addScaledVector(up, 0.5).addScaledVector(right, -0.55).normalize();
    viewLight.position.copy(viewLight.target.position).addScaledVector(tmp, 3);

    const blend = 1 - Math.exp(-dt * 9);
    if (lampTarget) {
      tmp.copy(camera.position).sub(lampTarget).normalize();
      tmp.multiplyScalar(0.5).add(lampTarget).addScaledVector(up, 0.17).addScaledVector(right, 0.2);
      if (lamp.intensity < 0.01) {
        lampAim.copy(lampTarget);
        lampHome.copy(tmp);
      } else {
        lampAim.lerp(lampTarget, blend);
        lampHome.lerp(tmp, blend);
      }
      lamp.position.copy(lampHome);
      lamp.target.position.copy(lampAim);
    }
    lamp.intensity += ((lampTarget ? LAMP_INTENSITY : 0) - lamp.intensity) * blend;
    if (!lampTarget && lamp.intensity < 0.001) lamp.intensity = 0;
  };

  // ---- cutaways ------------------------------------------------------------
  const cutaways: THREE.Object3D[] = [];
  const applyCutaways = (): void => {
    if (frame % 90 === 1) {
      cutaways.length = 0;
      scene.traverse((o) => {
        if (typeof o.userData.cutaway === 'function') cutaways.push(o);
      });
    }
    for (const o of cutaways) o.visible = (o.userData.cutaway as (c: THREE.Camera) => boolean)(camera);
  };

  // ---- context loss --------------------------------------------------------
  const onLost = (event: Event): void => event.preventDefault();
  const onRestored = (): void => {
    environment.dispose();
    environment = createEnvironment(renderer);
    scene.environment = environment.texture;
    frame = 0;
  };
  renderer.domElement.addEventListener('webglcontextlost', onLost);
  renderer.domElement.addEventListener('webglcontextrestored', onRestored);

  // ---- stage ---------------------------------------------------------------
  const render = (dt: number): void => {
    watchFrameTime();
    frame++;
    time += Math.min(dt, 0.1);
    ghoster.sync();
    applyCutaways();
    placeLights(Math.min(dt, 0.1));
    const warmup = frame <= 4;

    renderer.shadowMap.needsUpdate = false;
    if (warmup || frame % quality.contactEvery === 0) contact.update(renderer, scene);

    renderer.shadowMap.needsUpdate = warmup || frame % quality.shadowEvery === 0;
    renderer.setRenderTarget(sceneTarget);
    renderer.clear();
    renderer.render(scene, camera);
    renderer.shadowMap.needsUpdate = false;

    const depth = sceneTarget.depthTexture!;
    const u = composite.uniforms;
    u.tScene.value = sceneTarget.texture;
    if (quality.ao) {
      u.tAO.value = occlusion.render(renderer, depth, camera);
      u.aoStrength.value = 0.85;
    } else {
      u.aoStrength.value = 0;
    }
    if (highlighter.active) {
      highlighter.render(renderer, scene, camera, depth, renderer.getPixelRatio());
      u.tMask.value = highlighter.mask.texture;
      u.tGlow.value = highlighter.glow;
      u.highlight.value = 1;
    } else {
      u.highlight.value = 0;
    }
    const outline = Math.max(2, 2.6 * renderer.getPixelRatio());
    (u.outline.value as THREE.Vector2).set(outline / buffer.x, outline / buffer.y);
    u.pixelRatio.value = renderer.getPixelRatio();
    u.time.value = time;

    renderer.setRenderTarget(null);
    quad.render(renderer);
  };

  const stage: Stage = {
    renderer,
    scene,
    camera,
    render,
    resize(width, height) {
      size.set(width, height);
      applySize();
      settle = Math.max(settle, 20);
    },
    highlight(kind, objects) {
      highlighter.set(kind, objects);
    },
    ghost(objects) {
      ghoster.set(objects);
    },
    setWorkLight(target) {
      lampTarget = target ? (lampTarget ?? new THREE.Vector3()).copy(target) : null;
    },
    dispose() {
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      ghoster.dispose();
      highlighter.dispose();
      occlusion.dispose();
      contact.dispose();
      composite.dispose();
      quad.dispose();
      sceneTarget.depthTexture?.dispose();
      sceneTarget.dispose();
      key.shadow.map?.dispose();
      environment.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
  return stage;
};
