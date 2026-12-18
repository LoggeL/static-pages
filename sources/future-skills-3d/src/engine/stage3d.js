/**
 * Persistent Three.js Architectural Material Studio Stage (WebGL) for future-skills-3d.
 * Features ACESFilmic tone mapping, soft shadows, RoomEnvironment studio IBL,
 * interactive pointer/touch raking-light drag, raycasting object picking, responsive
 * projector-to-mobile framing, reduced-motion respect, and seamless 2D fallback handoff.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { LIGHT_PRESETS, clamp } from '../state.js';
import { createLightRigVisual } from './materials.js';

export function detectWebGLSupport() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('experimental-webgl');
    return Boolean(gl);
  } catch {
    return false;
  }
}

export class Stage3D {
  constructor(canvas, store) {
    this.canvas = canvas;
    this.store = store;
    this.THREE = THREE;

    this.webglAvailable = false;
    this.active = false;
    this.disposed = false;
    this.frameCount = 0;

    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.pmremGenerator = null;
    this.envRT = null;

    // Active slide mount state
    this.root = null;
    this.interactives = [];
    this.frameCallbacks = [];
    this.trackedDisposables = [];
    this.hoveredInteractive = null;
    this.lightDragEnabled = true;
    this.activeTheme = 'light';

    // Camera interpolation targets
    this.camPosCurrent = new THREE.Vector3(0, 1.35, 5.2);
    this.camPosTarget = new THREE.Vector3(0, 1.35, 5.2);
    this.camLookCurrent = new THREE.Vector3(0, 0.25, 0);
    this.camLookTarget = new THREE.Vector3(0, 0.25, 0);
    this.camFovTarget = 35;

    // Pointer / Drag / Raycasting state
    this.raycaster = new THREE.Raycaster();
    this.pointerNdc = new THREE.Vector2(99, 99);
    this.parallaxTarget = { x: 0, y: 0 };
    this.parallaxCurrent = { x: 0, y: 0 };
    this.dragState = {
      down: false,
      moved: false,
      startX: 0,
      startY: 0,
      startAz: 0,
      startEl: 0,
      pointerId: null
    };

    // Lights
    this.keyLight = null;
    this.rakingBoost = null;
    this.fillLight = null;
    this.rimLight = null;
    this.lightRigVisual = null;

    this._rafId = null;
    this._lastTime = 0;
    this._elapsed = 0;
    this._resizeObserver = null;
    this._unsubStore = null;
    this._boundHandlers = {};

    this._init();
  }

  _init() {
    if (!detectWebGLSupport()) {
      this.webglAvailable = false;
      this.store.set({ fallback2d: true });
      return;
    }

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false
      });
    } catch (err) {
      console.warn('[Stage3D] WebGL initialization failed, switching to 2D fallback:', err);
      this.webglAvailable = false;
      this.store.set({ fallback2d: true });
      return;
    }

    this.webglAvailable = true;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();

    // Subtle studio environment reflections for crisp metallic/satin/clearcoat highlights
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();

    this.camera = new THREE.PerspectiveCamera(35, 16 / 9, 0.1, 45);
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camLookCurrent);

    // Persistent Studio Lighting Rig
    this.keyLight = new THREE.DirectionalLight(0xfff8ee, 2.85);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 16;
    const d = 4.6;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.00045;
    this.keyLight.shadow.normalBias = 0.018;
    this.scene.add(this.keyLight);

    // Grazing micro-highlight companion light that intensifies when key light is low (raking!)
    this.rakingBoost = new THREE.DirectionalLight(0xfff2dc, 0.4);
    this.scene.add(this.rakingBoost);

    this.fillLight = new THREE.HemisphereLight(0xdce7f5, 0x6e6961, 1.05);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xc9dbf0, 0.95);
    this.rimLight.position.set(-2.6, 2.4, -3.4);
    this.scene.add(this.rimLight);

    // Subtle studio light arc indicator (fades in when dragging)
    this.lightRigVisual = createLightRigVisual();
    this.scene.add(this.lightRigVisual.group);

    // Active slide mount group
    this.root = new THREE.Group();
    this.root.name = 'active-slide-root';
    this.scene.add(this.root);

    this._syncLightFromState(this.store.get());
    this._bindEvents();
    this.resize();

    this._unsubStore = this.store.subscribe((state, keys) => {
      if (
        keys.includes('lightAzimuth') ||
        keys.includes('lightElevation') ||
        keys.includes('lightPreset')
      ) {
        this._syncLightFromState(state);
      }
      if (keys.includes('fallback2d')) {
        this.setActive(!state.fallback2d);
      }
    });

    this.setActive(!this.store.get().fallback2d);
  }

  _bindEvents() {
    const onPointerDown = (e) => {
      if (!this.active) return;
      // Only primary mouse button or touch
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this._updatePointerNdc(e);
      const state = this.store.get();
      this.dragState = {
        down: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        startAz: state.lightAzimuth,
        startEl: state.lightElevation,
        pointerId: e.pointerId
      };
      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture unsupported
      }
    };

    const onPointerMove = (e) => {
      if (!this.active) return;
      this._updatePointerNdc(e);

      // Gentle cursor parallax when not dragging
      if (!this.dragState.down) {
        this.parallaxTarget.x = clamp(this.pointerNdc.x, -1, 1) * 0.14;
        this.parallaxTarget.y = clamp(this.pointerNdc.y, -1, 1) * 0.08;
        this._performHoverRaycast();
        return;
      }

      const dx = e.clientX - this.dragState.startX;
      const dy = e.clientY - this.dragState.startY;
      if (!this.dragState.moved && Math.hypot(dx, dy) >= 6) {
        this.dragState.moved = true;
      }

      if (this.dragState.moved && this.lightDragEnabled) {
        const w = Math.max(320, this.canvas.clientWidth);
        const h = Math.max(240, this.canvas.clientHeight);
        const nextAz = clamp(this.dragState.startAz + (dx / w) * 3.1, -1.3, 1.3);
        const nextEl = clamp(this.dragState.startEl - (dy / h) * 1.45, 0.2, 1.3);
        this.store.setLight(nextAz, nextEl, 'custom');
        if (this.lightRigVisual) this.lightRigVisual.setActive(true);
        this.canvas.style.cursor = 'grabbing';
      }
    };

    const onPointerUp = (e) => {
      if (!this.dragState.down) return;
      const wasClick = !this.dragState.moved;
      this.dragState.down = false;
      this.dragState.moved = false;
      if (this.lightRigVisual) this.lightRigVisual.setActive(false);

      try {
        if (this.dragState.pointerId !== null) {
          this.canvas.releasePointerCapture(this.dragState.pointerId);
        }
      } catch {
        // Ignore
      }
      this.dragState.pointerId = null;

      if (wasClick && this.active) {
        this._updatePointerNdc(e);
        this._performClickRaycast();
      }
      this._performHoverRaycast();
    };

    const onPointerLeave = () => {
      this.parallaxTarget.x = 0;
      this.parallaxTarget.y = 0;
      if (this.hoveredInteractive) {
        if (this.hoveredInteractive.onHover) this.hoveredInteractive.onHover(false);
        this.hoveredInteractive = null;
      }
      this.canvas.style.cursor = this.lightDragEnabled ? 'grab' : 'default';
    };

    const onContextLost = (e) => {
      e.preventDefault();
      console.warn('[Stage3D] WebGL context lost — activating 2D fallback.');
      this.webglAvailable = false;
      this.setActive(false);
      this.store.set({ fallback2d: true });
    };

    this._boundHandlers = {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerLeave,
      onContextLost
    };

    this.canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    this.canvas.addEventListener('pointerleave', onPointerLeave);
    this.canvas.addEventListener('webglcontextlost', onContextLost);

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => this.resize());
      this._resizeObserver.observe(this.canvas.parentElement || this.canvas);
    } else {
      window.addEventListener('resize', () => this.resize());
    }
  }

  _updatePointerNdc(e) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _pickInteractive() {
    if (!this.camera || this.interactives.length === 0) return null;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const objects = this.interactives.map((entry) => entry.object);
    const hits = this.raycaster.intersectObjects(objects, true);
    if (hits.length === 0) return null;

    const firstHit = hits[0].object;
    // Walk up hierarchy to match registered interactive entry
    let cur = firstHit;
    while (cur) {
      const match = this.interactives.find((entry) => entry.object === cur);
      if (match) return match;
      cur = cur.parent;
    }
    return null;
  }

  _performHoverRaycast() {
    const hit = this._pickInteractive();
    if (hit !== this.hoveredInteractive) {
      if (this.hoveredInteractive && this.hoveredInteractive.onHover) {
        this.hoveredInteractive.onHover(false);
      }
      this.hoveredInteractive = hit;
      if (hit && hit.onHover) {
        hit.onHover(true);
      }
    }
    if (!this.dragState.down) {
      this.canvas.style.cursor = hit
        ? hit.cursor || 'pointer'
        : this.lightDragEnabled
          ? 'grab'
          : 'default';
    }
  }

  _performClickRaycast() {
    const hit = this._pickInteractive();
    if (hit && hit.onClick) {
      hit.onClick(hit);
    }
  }

  triggerInteractive(id) {
    const entry = this.interactives.find((item) => item.id === id);
    if (entry && entry.onClick) {
      entry.onClick(entry);
      return true;
    }
    return false;
  }

  _syncLightFromState(state) {
    if (!this.keyLight) return;
    const preset = LIGHT_PRESETS[state.lightPreset] || LIGHT_PRESETS.daylight;
    const az = state.lightAzimuth;
    const el = state.lightElevation;

    const radius = 6.4;
    const x = Math.sin(az) * Math.cos(el) * radius;
    const y = Math.sin(el) * radius + 0.35;
    const z = Math.cos(az) * Math.cos(el) * radius;
    this.keyLight.position.set(x, y, z);

    // Theme-aware exposure & fill balance
    const isDark = this.activeTheme === 'dark';
    const rakingFactor = clamp((0.65 - el) / 0.45, 0, 1);

    this.keyLight.color.setHex(preset.keyColor);
    this.keyLight.intensity = preset.keyIntensity * (isDark ? 1.15 : 1.0) + rakingFactor * 0.75;

    // Grazing micro-highlight positioned lower on the same azimuth
    const gx = Math.sin(az) * 5.2;
    const gy = 0.55 + el * 0.8;
    const gz = Math.cos(az) * 4.2;
    this.rakingBoost.position.set(gx, gy, gz);
    this.rakingBoost.intensity = 0.25 + rakingFactor * 1.15;

    this.fillLight.color.setHex(preset.fillColor);
    this.fillLight.groundColor.setHex(isDark ? 0x1a1e24 : preset.groundColor);
    this.fillLight.intensity = preset.fillIntensity * (isDark ? 0.52 : 1.08);

    this.rimLight.color.setHex(preset.rimColor);
    this.rimLight.intensity = preset.rimIntensity * (isDark ? 1.28 : 0.72);
    this.rimLight.position.set(-Math.sin(az) * 3.8, 2.3, -3.5);

    if (this.renderer) {
      this.renderer.toneMappingExposure = isDark ? 1.12 : 1.06;
    }
  }

  setTheme(theme = 'light') {
    this.activeTheme = theme === 'dark' ? 'dark' : 'light';
    if (this.webglAvailable) {
      this._syncLightFromState(this.store.get());
    }
  }

  setLightDragEnabled(enabled) {
    this.lightDragEnabled = Boolean(enabled);
    if (this.canvas && !this.dragState.down) {
      this.canvas.style.cursor = this.lightDragEnabled ? 'grab' : 'default';
    }
  }

  setCamera({ pos, target, fov = 35, immediate = false } = {}) {
    if (Array.isArray(pos) && pos.length === 3) {
      this.camPosTarget.set(pos[0], pos[1], pos[2]);
    }
    if (Array.isArray(target) && target.length === 3) {
      this.camLookTarget.set(target[0], target[1], target[2]);
    }
    this.camFovTarget = fov;

    if (immediate || this.store.get().reducedMotion) {
      this.camPosCurrent.copy(this.camPosTarget);
      this.camLookCurrent.copy(this.camLookTarget);
      this._applyCameraFraming();
    }
  }

  addInteractive(object, { id, onClick, onHover, cursor = 'pointer' } = {}) {
    if (!object) return null;
    const entry = { id: id || object.name || `item-${this.interactives.length}`, object, onClick, onHover, cursor };
    this.interactives.push(entry);
    return entry;
  }

  onFrame(fn) {
    if (typeof fn === 'function') this.frameCallbacks.push(fn);
  }

  track(item) {
    if (item) this.trackedDisposables.push(item);
    return item;
  }

  clearSlide() {
    this.interactives = [];
    this.frameCallbacks = [];
    this.hoveredInteractive = null;

    for (const item of this.trackedDisposables) {
      try {
        if (typeof item === 'function') item();
        else if (item && typeof item.dispose === 'function') item.dispose();
      } catch (err) {
        console.warn('[Stage3D] dispose error:', err);
      }
    }
    this.trackedDisposables = [];

    if (this.root) {
      // Dispose any slide-local geometries/materials left in root (skipping shared cached materials!)
      this.root.traverse((obj) => {
        if (obj.geometry && typeof obj.geometry.dispose === 'function') {
          obj.geometry.dispose();
        }
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (m && !m.userData?.sharedStudioMaterial && typeof m.dispose === 'function') {
              if (m.map && m.map.isCanvasTexture) m.map.dispose();
              m.dispose();
            }
          }
        }
      });
      while (this.root.children.length > 0) {
        this.root.remove(this.root.children[0]);
      }
    }
  }

  _applyCameraFraming() {
    if (!this.camera || !this.renderer) return;
    const width = Math.max(1, this.canvas.clientWidth || window.innerWidth);
    const height = Math.max(1, this.canvas.clientHeight || window.innerHeight);
    const aspect = width / height;

    // Responsive projection adjustment so wide horizontal 3D ensembles fit cleanly on 390px mobile
    // without touching landscape/desktop framing (aspect >= 1.0).
    const portraitBoost = aspect < 1.0 ? (1.0 - aspect) * 32 : 0;
    const desiredFov = this.camFovTarget + portraitBoost;
    if (Math.abs(this.camera.fov - desiredFov) > 0.05) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }

    const reduced = this.store.get().reducedMotion;
    const px = reduced ? 0 : this.parallaxCurrent.x;
    const py = reduced ? 0 : this.parallaxCurrent.y;

    const distScale = aspect < 0.90 ? 1 + (0.90 - aspect) * 2.08 : 1;
    const offset = this.camPosCurrent.clone().sub(this.camLookCurrent).multiplyScalar(distScale);
    this.camera.position.copy(this.camLookCurrent).add(offset);
    this.camera.position.x += px;
    this.camera.position.y += py;
    this.camera.lookAt(this.camLookCurrent);
  }

  resize() {
    if (!this.renderer || !this.camera) return;
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const height = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this._applyCameraFraming();
  }

  setActive(active) {
    const shouldRun = Boolean(active) && this.webglAvailable && !this.disposed;
    if (this.active === shouldRun) return;
    this.active = shouldRun;

    if (this.active) {
      this.resize();
      this._lastTime = performance.now();
      this._loop(this._lastTime);
    } else if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  _loop(now) {
    if (!this.active || this.disposed) return;
    this._rafId = requestAnimationFrame((t) => this._loop(t));

    const dt = Math.min(0.05, Math.max(0.001, (now - this._lastTime) / 1000));
    this._lastTime = now;
    const state = this.store.get();
    const reduced = state.reducedMotion;
    if (!reduced) this._elapsed += dt;

    // Smooth camera damping (instant snap under reduced motion)
    const camLerp = reduced ? 1 : 1 - Math.exp(-dt * 5.8);
    this.camPosCurrent.lerp(this.camPosTarget, camLerp);
    this.camLookCurrent.lerp(this.camLookTarget, camLerp);

    const pLerp = 1 - Math.exp(-dt * 4.5);
    this.parallaxCurrent.x += (this.parallaxTarget.x - this.parallaxCurrent.x) * pLerp;
    this.parallaxCurrent.y += (this.parallaxTarget.y - this.parallaxCurrent.y) * pLerp;

    this._applyCameraFraming();

    if (this.lightRigVisual) {
      this.lightRigVisual.updatePosition(state.lightAzimuth, state.lightElevation, dt);
    }

    // Per-slide frame animations
    for (const cb of this.frameCallbacks) {
      try {
        cb(this._elapsed, dt, { reducedMotion: reduced, state });
      } catch (err) {
        console.error('[Stage3D] slide frame error:', err);
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.frameCount += 1;
  }

  getStats() {
    return {
      webglAvailable: this.webglAvailable,
      webglActive: this.active,
      frameCount: this.frameCount,
      interactiveCount: this.interactives.length,
      interactiveIds: this.interactives.map((i) => i.id),
      rendererInfo: this.renderer
        ? {
            geometries: this.renderer.info.memory.geometries,
            textures: this.renderer.info.memory.textures,
            calls: this.renderer.info.render.calls,
            triangles: this.renderer.info.render.triangles
          }
        : null
    };
  }

  dispose() {
    this.disposed = true;
    this.setActive(false);
    this.clearSlide();
    if (this._unsubStore) this._unsubStore();
    if (this._resizeObserver) this._resizeObserver.disconnect();
    if (this.lightRigVisual) this.lightRigVisual.dispose();
    if (this.envRT) this.envRT.dispose();
    if (this.pmremGenerator) this.pmremGenerator.dispose();
    if (this.renderer) this.renderer.dispose();
  }
}
