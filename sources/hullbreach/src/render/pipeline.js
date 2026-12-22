import * as THREE from 'three';
import { AO, AO_BLUR, BRIGHT, DOWN, FINAL, FINAL_VERT, HALF_DEPTH, UP, pass } from './post/passes.js';
import { frame, gasOf } from './fx/shared.js';
import { ensureTextures } from './fx/textures.js';
import { MIN_SCALE, QUALITY } from './quality.js';
import { adoptShadows, ShadowPass } from './shadow.js';

const v4 = () => ({ value: new THREE.Vector4(1, 1, 1, 1) }), v2 = () => ({ value: new THREE.Vector2(1, 1) });

/**
 * Scene to screen: float target, gas at half resolution, occlusion, bloom, sun glare, film curve.
 *
 * All targets have the size for full resolution and stay. setScale() only narrows the part of them that is used, so the resolution can change with every
 * picture; the last pass scales up to the canvas. In the shaders vUv is 0..1 over the picture, and `use` (share in use xy, last valid position zw) turns it into a texture position.
 */
export class Pipeline {
  constructor(renderer, { quality = 2 } = {}) {
    this.renderer = renderer;
    renderer.toneMapping = THREE.NoToneMapping;
    this.width = this.height = 0;             // canvas in pixels
    this.w = this.h = 1;                      // scene in pixels
    this.scale = 1;                           // share of the resolution of this quality level, set by the frame rate
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.camera = new THREE.Camera();
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.cam = { value: new THREE.Vector4(1, 60000, 1, 1) };
    this.full = v2(); this.halfSize = v2(); this.useFull = v4(); this.useHalf = v4();
    this.depth = { value: null };
    this.half = { value: null }; this.fog = { value: null }; this.hasGas = { value: 0 };
    const src = () => ({ tMap: { value: null }, uTexel: v2(), uUse: v4() });
    this.mHalf = pass(HALF_DEPTH, { tDepth: this.depth, uCam: this.cam });
    this.mBlur = pass(AO_BLUR, { tAo: { value: null }, tHalf: this.half, uDir: v2(), uHalf: this.halfSize });
    this.mBright = pass(BRIGHT, { ...src(), tGas: this.fog, uGas: this.hasGas, uUseHalf: this.useHalf, uExposure: { value: 1 } });
    this.mDown = pass(DOWN, src());
    this.mUp = pass(UP, { ...src(), uGain: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.uniforms = {
      tDepth: this.depth, uCam: this.cam, tScene: { value: null }, tBloom: { value: null }, tAo: { value: null }, tGas: this.fog, tHalf: this.half, uGas: this.hasGas,
      uFull: this.full, uHalf: this.halfSize, uUse: this.useFull, uUseHalf: this.useHalf, uSharp: { value: 1 },
      uSun: { value: new THREE.Vector4() }, uSunColor: { value: new THREE.Vector3(1, 1, 1) }, uMix: { value: new THREE.Vector4() }, uHurt: { value: 0 },
    };
    this.occlusion = .85;                     // strength of the ambient occlusion, 0..1
    this.v = new THREE.Vector3(); this.size = new THREE.Vector2(); this.color = new THREE.Color();
    this.shadows = new ShadowPass();
    const gl = renderer.getContext(), can = gl.getInternalformatParameter(gl.RENDERBUFFER, gl.R11F_G11F_B10F, gl.SAMPLES);
    this.packed = can && can.length && can[0] >= 4;                      // 11 bits per channel are enough for light, and half the memory traffic
    this.mask = gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT; this.spent = [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT];
    ensureTextures(renderer, quality);
    this.setQuality(quality);
  }

  setQuality(q) {
    q = Math.max(0, Math.min(2, q | 0));
    if (q === this.quality) return;
    this.quality = q; this.level = QUALITY[q];
    this.mAo?.dispose(); this.mFinal?.dispose(); this.mAo = null;
    if (this.level.slices) this.mAo = pass(AO, { tDepth: this.depth, tHalf: this.half, uCam: this.cam, uFull: this.full, uHalf: this.halfSize, uAo: { value: new THREE.Vector3(2.6, 56, 900) } }, { defines: { SLICES: this.level.slices, STEPS: this.level.steps } });
    this.mFinal = pass(FINAL, this.uniforms, { vertexShader: FINAL_VERT, defines: { ...(this.level.slices ? { USE_AO: 1 } : {}), ...(this.level.samples ? {} : { SMOOTH: 1 }) } });
    if (this.width) this.allocate();
  }

  /** CSS size and pixel ratio. Does nothing when the pixel size stays the same; buffers are created on first use. */
  setSize(width, height, pixelRatio = 1) {
    const r = this.renderer, w = Math.max(1, Math.floor(width * pixelRatio)), h = Math.max(1, Math.floor(height * pixelRatio));
    r.getDrawingBufferSize(this.size);
    if (this.size.x !== w || this.size.y !== h) { r.setPixelRatio(pixelRatio); r.setSize(width, height, false); }
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    this.allocate();
  }

  release() {
    for (const t of [this.target, this.near, this.gas, this.aoA, this.aoB, ...(this.mips || [])]) t?.dispose();
    this.target?.depthTexture?.dispose();
    this.aoA = this.aoB = null;
  }

  allocate() {
    this.release();
    const { level } = this, w = Math.max(2, Math.round(this.width * level.scale)), h = Math.max(2, Math.round(this.height * level.scale));
    const soft = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false }, alpha = { ...soft, type: THREE.HalfFloatType, format: THREE.RGBAFormat };
    const light = this.packed ? { ...soft, type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : alpha;
    const depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
    depthTexture.format = THREE.DepthFormat; depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    this.target = new THREE.WebGLRenderTarget(w, h, { ...light, depthBuffer: true, samples: level.samples, depthTexture });
    const hw = (w + 1) >> 1, hh = (h + 1) >> 1;
    const exact = { ...soft, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.near = new THREE.WebGLRenderTarget(hw, hh, { ...exact, type: THREE.FloatType });
    this.gas = new THREE.WebGLRenderTarget(hw, hh, alpha);
    this.half.value = this.near.texture; this.fog.value = this.gas.texture;
    if (level.slices) {
      const ao = { ...exact, type: THREE.UnsignedByteType };
      this.aoA = new THREE.WebGLRenderTarget(hw, hh, ao); this.aoB = new THREE.WebGLRenderTarget(hw, hh, ao);
    }
    this.mips = [];
    for (let i = 0, x = hw, y = hh; i < level.bloom && x > 4 && y > 4; i++, x >>= 1, y >>= 1) this.mips.push(new THREE.WebGLRenderTarget(x, y, light));
    this.depth.value = depthTexture; this.used = 0;
  }

  /** Resolution between about half and all of this quality level's; free to change with every picture. */
  setScale(s) { this.scale = Math.min(1, Math.max(MIN_SCALE / this.level.scale, s)); }

  /** Narrow every target to the current scale. */
  fit() {
    if (this.used === this.scale) return; this.used = this.scale;
    const T = this.target, use = (t, x, y, u) => { t.viewport.set(0, 0, x, y); u?.value.set(x / t.width, y / t.height, (x - .5) / t.width, (y - .5) / t.height); };
    const w = this.w = Math.min(T.width, Math.round(T.width * this.scale / 2) * 2 || 2), h = this.h = Math.min(T.height, Math.round(T.height * this.scale / 2) * 2 || 2), hw = (w + 1) >> 1, hh = (h + 1) >> 1;
    use(T, w, h, this.useFull); use(this.gas, hw, hh, this.useHalf); use(this.near, hw, hh); if (this.aoA) { use(this.aoA, hw, hh); use(this.aoB, hw, hh); }
    this.full.value.set(w, h); this.halfSize.value.set(hw, hh); this.uniforms.uSharp.value = w === this.width && h === this.height ? 0 : 1;
    let x = hw, y = hh; for (const m of this.mips) { m.uv ||= v4(); use(m, Math.max(1, x), Math.max(1, y), m.uv); x >>= 1; y >>= 1; }
  }

  draw(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  /** Reads from t in the passes that take one picture. */
  source(m, t, use) { const u = m.uniforms; u.tMap.value = t.texture; u.uTexel.value.set(1 / t.width, 1 / t.height); u.uUse.value.copy(use.value); return u; }

  /** Is there any gas in the gas scene? */
  gasSeen(gas) {
    for (const o of gas.children) {
      if (!o.visible) continue; if (o.isMesh) { if (o.geometry.instanceCount !== 0) return true; continue; }
      if (!o.children.length) continue; for (const c of o.children) if (c.visible) return true;
    }
    return false;
  }

  render({ farScene, farCamera, scene, camera, sunDir, sunColor, sunVisible = 1, exposure = 1, time = 0, hurt = 0 }) {
    const r = this.renderer, gl = r.getContext(), auto = r.autoClear, post = r.shadowMap.autoUpdate;
    if (!this.target) { r.getDrawingBufferSize(this.size); this.setSize(this.size.x, this.size.y, 1); }
    this.fit(); r.autoClear = false;
    if (r.shadowMap.enabled) { const sun = adoptShadows(r, scene); if (post && sun && (sun.shadow.autoUpdate || sun.shadow.needsUpdate)) this.shadows.draw(r, scene, camera, sun); }
    r.shadowMap.autoUpdate = false;

    // Sky and scene share one pass; three.js would resolve the samples after each of them.
    const T = this.target, samples = T.samples;
    r.setRenderTarget(T); T.samples = 0;
    try {
      r.clear(true, true, false);
      if (farScene) { r.render(farScene, farCamera || camera); r.clear(false, true, false); }
      r.render(scene, camera);
    } finally { T.samples = samples; }
    if (samples) {
      const p = r.properties.get(T), s = r.state, { w, h } = this;
      s.bindFramebuffer(gl.READ_FRAMEBUFFER, p.__webglMultisampledFramebuffer); s.bindFramebuffer(gl.DRAW_FRAMEBUFFER, p.__webglFramebuffer);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, this.mask, gl.NEAREST); gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, this.spent);
      s.bindFramebuffer(gl.READ_FRAMEBUFFER, null); s.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
    }

    const e = camera.projectionMatrix.elements;
    this.cam.value.set(camera.near, camera.far, 1 / e[0], 1 / e[5]);
    this.draw(this.mHalf, this.near);
    // Gas in front of the scene, lit and cut off by its depth.
    const gas = gasOf.get(scene), some = !!gas && this.gasSeen(gas); this.hasGas.value = some ? 1 : 0;
    if (some) {
      r.setRenderTarget(this.gas); r.getClearColor(this.color); const alpha = r.getClearAlpha();
      r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(this.color, alpha);
      frame.depth.value = this.near.texture; r.render(gas, camera);
    }
    if (this.mAo) {
      this.draw(this.mAo, this.aoA);
      const b = this.mBlur.uniforms;
      b.tAo.value = this.aoA.texture; b.uDir.value.set(1, 0); this.draw(this.mBlur, this.aoB);
      b.tAo.value = this.aoB.texture; b.uDir.value.set(0, 1); this.draw(this.mBlur, this.aoA);
    }

    const m = this.mips, n = m.length;
    this.source(this.mBright, T, this.useFull).uExposure.value = exposure; this.draw(this.mBright, m[0]);
    for (let i = 1; i < n; i++) { this.source(this.mDown, m[i - 1], m[i - 1].uv); this.draw(this.mDown, m[i]); }
    for (let i = n - 1; i > 0; i--) { this.source(this.mUp, m[i], m[i].uv).uGain.value = .82; this.draw(this.mUp, m[i - 1]); }

    const u = this.uniforms, v = this.v, aspect = this.width / this.height;
    let see = 0;
    if (sunDir && sunVisible > 0) {
      v.copy(sunDir).transformDirection(camera.matrixWorldInverse);
      if (v.z < -.02) {
        const x = v.x / -v.z * e[0] * .5 + .5, y = v.y / -v.z * e[5] * .5 + .5;
        const past = Math.max(-x, x - 1, -y, y - 1, 0);
        see = sunVisible * Math.max(0, 1 - past / .22) ** 2;
        u.uSun.value.set(x, y, see, aspect);
      }
    }
    if (!see) u.uSun.value.set(-1, -1, 0, aspect);
    if (sunColor) { const p = Math.max(sunColor.r, sunColor.g, sunColor.b, 1e-3); u.uSunColor.value.set(sunColor.r / p, sunColor.g / p, sunColor.b / p); }
    u.tScene.value = T.texture; u.tBloom.value = m[0].texture; u.tAo.value = this.aoA?.texture || null;
    u.uMix.value.set(exposure, 0.45 / n, this.occlusion, time % 97); u.uHurt.value = hurt;
    this.draw(this.mFinal, null);

    r.shadowMap.autoUpdate = post; r.autoClear = auto;
  }

  dispose() { this.release(); this.target = null; for (const x of [this.mAo, this.mHalf, this.mBlur, this.mBright, this.mDown, this.mUp, this.mFinal]) x?.dispose(); this.quad.geometry.dispose(); }
}
