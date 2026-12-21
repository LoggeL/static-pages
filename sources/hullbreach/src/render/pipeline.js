import * as THREE from 'three';
import { AO, AO_BLUR, BRIGHT, DOWN, FINAL, FINAL_VERT, HALF_DEPTH, UP, pass } from './post/passes.js';
import { frame, gasOf } from './fx/shared.js';
import { ensureTextures } from './fx/textures.js';

const LEVELS = [   // samples, bloom levels, occlusion slices and steps (0 = off)
  { samples: 2, bloom: 5, slices: 0, steps: 0 },
  { samples: 4, bloom: 6, slices: 1, steps: 5 },
  { samples: 4, bloom: 7, slices: 2, steps: 6 },
];

/** Scene to screen: multisampled half-float target, gas at half resolution, occlusion, bloom, sun glare, film curve. */
export class Pipeline {
  constructor(renderer, { quality = 2 } = {}) {
    this.renderer = renderer;
    renderer.toneMapping = THREE.NoToneMapping;
    this.width = this.height = 0;
    this.scene = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = false;
    this.camera = new THREE.Camera();
    const tri = new THREE.BufferGeometry();
    tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(tri); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.cam = { value: new THREE.Vector4(1, 60000, 1, 1) };
    this.full = { value: new THREE.Vector2(1, 1) };
    this.depth = { value: null };
    this.half = { value: null }; this.fog = { value: null };
    this.mHalf = pass(HALF_DEPTH, { tDepth: this.depth, uCam: this.cam });
    this.mBlur = pass(AO_BLUR, { tAo: { value: null }, tHalf: this.half, uDir: { value: new THREE.Vector2() } });
    this.mBright = pass(BRIGHT, { tMap: { value: null }, tGas: this.fog, uTexel: { value: new THREE.Vector2() }, uExposure: { value: 1 } });
    this.mDown = pass(DOWN, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.mUp = pass(UP, { tMap: { value: null }, uTexel: { value: new THREE.Vector2() }, uGain: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.uniforms = {
      tDepth: this.depth, uCam: this.cam, tScene: { value: null }, tBloom: { value: null }, tAo: { value: null }, tGas: this.fog, tHalf: this.half,
      uSun: { value: new THREE.Vector4() }, uSunColor: { value: new THREE.Vector3(1, 1, 1) }, uMix: { value: new THREE.Vector4() }, uHurt: { value: 0 },
    };
    this.occlusion = .85;                     // strength of the ambient occlusion, 0..1
    this.v = new THREE.Vector3(); this.size = new THREE.Vector2(); this.color = new THREE.Color();
    ensureTextures(renderer, quality);
    this.setQuality(quality);
  }

  setQuality(q) {
    q = Math.max(0, Math.min(2, q | 0));
    if (q === this.quality) return;
    this.quality = q; this.level = LEVELS[q];
    this.mAo?.dispose(); this.mFinal?.dispose(); this.mAo = null;
    if (this.level.slices) this.mAo = pass(AO, { tDepth: this.depth, tHalf: this.half, uCam: this.cam, uFull: this.full, uAo: { value: new THREE.Vector3(2.6, 56, 900) } }, { defines: { SLICES: this.level.slices, STEPS: this.level.steps } });
    this.mFinal = pass(FINAL, this.uniforms, { vertexShader: FINAL_VERT, defines: this.level.slices ? { USE_AO: 1 } : {} });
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
    const { width: w, height: h, level } = this;
    const color = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    const depthTexture = new THREE.DepthTexture(w, h, THREE.FloatType);
    depthTexture.format = THREE.DepthFormat; depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    this.target = new THREE.WebGLRenderTarget(w, h, { ...color, depthBuffer: true, samples: level.samples, depthTexture });
    const hw = Math.max(1, (w + 1) >> 1), hh = Math.max(1, (h + 1) >> 1);
    const exact = { ...color, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.near = new THREE.WebGLRenderTarget(hw, hh, { ...exact, type: THREE.FloatType });
    this.gas = new THREE.WebGLRenderTarget(hw, hh, color);
    this.half.value = this.near.texture; this.fog.value = this.gas.texture;
    if (level.slices) {
      const ao = { ...exact, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
      this.aoA = new THREE.WebGLRenderTarget(hw, hh, ao); this.aoB = new THREE.WebGLRenderTarget(hw, hh, ao);
    }
    this.mips = [];
    for (let i = 0, x = hw, y = hh; i < level.bloom && x > 4 && y > 4; i++, x >>= 1, y >>= 1) this.mips.push(new THREE.WebGLRenderTarget(x, y, color));
    this.full.value.set(w, h); this.depth.value = depthTexture;
  }

  draw(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.camera);
  }

  render({ farScene, farCamera, scene, camera, sunDir, sunColor, sunVisible = 1, exposure = 1, time = 0, hurt = 0 }) {
    const r = this.renderer, auto = r.autoClear;
    if (!this.target) { r.getDrawingBufferSize(this.size); this.setSize(this.size.x, this.size.y, 1); }
    r.autoClear = false;
    r.setRenderTarget(this.target);
    r.clear(true, true, false);
    if (farScene) { r.render(farScene, farCamera || camera); r.clear(false, true, false); }
    r.render(scene, camera);

    const e = camera.projectionMatrix.elements;
    this.cam.value.set(camera.near, camera.far, 1 / e[0], 1 / e[5]);
    const post = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.draw(this.mHalf, this.near);
    // Gas in front of the scene, lit and cut off by its depth.
    r.setRenderTarget(this.gas); r.getClearColor(this.color); const alpha = r.getClearAlpha();
    r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(this.color, alpha);
    const gas = gasOf.get(scene);
    if (gas) { frame.depth.value = this.near.texture; r.render(gas, camera); }
    if (this.mAo) {
      this.draw(this.mAo, this.aoA);
      const b = this.mBlur.uniforms;
      b.tAo.value = this.aoA.texture; b.uDir.value.set(1, 0); this.draw(this.mBlur, this.aoB);
      b.tAo.value = this.aoB.texture; b.uDir.value.set(0, 1); this.draw(this.mBlur, this.aoA);
    }

    const m = this.mips, n = m.length;
    const br = this.mBright.uniforms; br.tMap.value = this.target.texture; br.uTexel.value.set(1 / this.width, 1 / this.height); br.uExposure.value = exposure;
    this.draw(this.mBright, m[0]);
    const dn = this.mDown.uniforms, up = this.mUp.uniforms;
    for (let i = 1; i < n; i++) { dn.tMap.value = m[i - 1].texture; dn.uTexel.value.set(1 / m[i - 1].width, 1 / m[i - 1].height); this.draw(this.mDown, m[i]); }
    for (let i = n - 1; i > 0; i--) { up.tMap.value = m[i].texture; up.uTexel.value.set(1 / m[i].width, 1 / m[i].height); up.uGain.value = .82; this.draw(this.mUp, m[i - 1]); }

    const u = this.uniforms, v = this.v;
    let see = 0;
    if (sunDir && sunVisible > 0) {
      v.copy(sunDir).transformDirection(camera.matrixWorldInverse);
      if (v.z < -.02) {
        const x = v.x / -v.z * e[0] * .5 + .5, y = v.y / -v.z * e[5] * .5 + .5;
        const past = Math.max(-x, x - 1, -y, y - 1, 0);
        see = sunVisible * Math.max(0, 1 - past / .22) ** 2;
        u.uSun.value.set(x, y, see, this.width / this.height);
      }
    }
    if (!see) u.uSun.value.set(-1, -1, 0, this.width / this.height);
    if (sunColor) { const p = Math.max(sunColor.r, sunColor.g, sunColor.b, 1e-3); u.uSunColor.value.set(sunColor.r / p, sunColor.g / p, sunColor.b / p); }
    u.tScene.value = this.target.texture; u.tBloom.value = m[0].texture; u.tAo.value = this.aoA?.texture || null;
    u.uMix.value.set(exposure, 0.45 / n, this.occlusion, time % 97); u.uHurt.value = hurt;
    this.draw(this.mFinal, null);

    r.shadowMap.autoUpdate = post; r.autoClear = auto;
  }

  dispose() { this.release(); this.target = null; for (const x of [this.mAo, this.mHalf, this.mBlur, this.mBright, this.mDown, this.mUp, this.mFinal]) x?.dispose(); this.quad.geometry.dispose(); }
}
