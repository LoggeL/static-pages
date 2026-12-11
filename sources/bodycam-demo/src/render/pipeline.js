// Bildkette: Welt (HDR) + Waffe -> Bewegungsunschärfe -> Belichtung/Bloom -> Linse/Sensor.
import * as THREE from "three";
import { LensBlood } from "./lensblood.js";
import { VERT, COMPOSITE, DOWN, UP, BRIGHT, LUMA, ADAPT, FINAL } from "./shaders.js";

export const QUALITY = {
  low: { scale: 0.62, samples: 0, blur: 5, bloom: 4, probes: 64 },
  medium: { scale: 0.8, samples: 2, blur: 9, bloom: 5, probes: 128 },
  high: { scale: 1.0, samples: 4, blur: 13, bloom: 6, probes: 128 },
};

const tri = new THREE.BufferGeometry();
tri.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
tri.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));

function material(fragmentShader, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader, uniforms,
    depthTest: false, depthWrite: false, ...extra,
  });
}

function target(w, h, opts = {}) {
  return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...opts,
  });
}

function dirtTexture() {
  // Fingerabdrücke und Staub auf der Linse
  const c = document.createElement("canvas");
  c.width = 512; c.height = 288;
  const g = c.getContext("2d");
  g.fillStyle = "#000"; g.fillRect(0, 0, 512, 288);
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 90; i++) {
    const x = r() * 512, y = r() * 288, s = 3 + r() * r() * 46, a = 0.03 + r() * 0.13;
    const grad = g.createRadialGradient(x, y, 0, x, y, s);
    grad.addColorStop(0, `rgba(255,255,255,${a})`); grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

export class Pipeline {
  constructor(renderer, osd) {
    this.renderer = renderer;
    this.osd = osd;
    this.lens = new LensBlood();
    this.quality = QUALITY.high;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(tri, null);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);

    this.matComposite = material(COMPOSITE, {
      tWorld: { value: null }, tViewmodel: { value: null }, uForeground: { value: 1 }, uDeltaRot: { value: new THREE.Matrix3() },
      uTan: { value: new THREE.Vector2(1, 1) }, uShutter: { value: 1 }, uMaxBlur: { value: 0.08 }, uSamples: { value: 12 },
    });
    this.matDown = material(DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.matUp = material(UP, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uGain: { value: 1 } },
      { blending: THREE.AdditiveBlending, transparent: true });
    this.matBright = material(BRIGHT, { tSrc: { value: null }, tExposure: { value: null }, uThreshold: { value: 1.25 } });
    this.matLuma = material(LUMA, { tSrc: { value: null }, uCell: { value: new THREE.Vector2(1 / 32, 1 / 18) } });
    this.matAdapt = material(ADAPT, {
      tLuma: { value: null }, tPrev: { value: null }, uDt: { value: 0.016 }, uKey: { value: 0.17 },
      uMin: { value: -2.2 }, uMax: { value: 3.6 }, uReset: { value: 1 }, uBias: { value: 0 },
    });
    this.matFinal = material(FINAL, {
      tScene: { value: null }, tBloom: { value: null }, tBlur: { value: null }, tExposure: { value: null },
      tOsd: { value: osd.texture }, tDirt: { value: dirtTexture() }, tLens: { value: this.lens.texture },
      uRes: { value: new THREE.Vector2() }, uSrcRes: { value: new THREE.Vector2() },
      uTime: { value: 0 }, uBloom: { value: 0.055 }, uK1: { value: 0.07 }, uK2: { value: 0.018 }, uCA: { value: 1 },
      uMask: { value: 1 }, uSharpen: { value: 0.75 }, uNoise: { value: 1 }, uBlocks: { value: 0.65 },
      uAngVel: { value: 0 }, uYawVel: { value: 0 }, uDamage: { value: 0 }, uStress: { value: 0 }, uDeath: { value: 0 },
      uFade: { value: 1 }, uFlash: { value: 0 }, uSat: { value: 0.82 }, uWarm: { value: 1 },
      uExposureBoost: { value: 1 }, uDamageDir: { value: new THREE.Vector2(0, 1) },
    });
    this.rtLuma = target(32, 18);
    this.rtExposure = [target(1, 1, { type: THREE.HalfFloatType }), target(1, 1, { type: THREE.HalfFloatType })];
    this.exposureIndex = 0;
    this.needsExposureReset = true;
    this.width = 1; this.height = 1;
    this.prevQuat = new THREE.Quaternion();
    this.havePrev = false;
    this.bloom = [];
  }

  setQuality(name) {
    this.quality = QUALITY[name] ?? QUALITY.high;
    this.matFinal.uniforms.uBlocks.value = 0.65;
    this.resize(this.width, this.height, true);
  }

  resize(width, height, force = false) {
    if (!force && width === this.width && height === this.height && this.rtWorld) return;
    this.width = width; this.height = height;
    const q = this.quality;
    const w = Math.round(width * q.scale), h = Math.round(height * q.scale);
    this.dispose();
    this.rtWorld = target(w, h, { samples: q.samples, depthBuffer: true });
    this.rtViewmodel = target(w, h, { samples: q.samples, depthBuffer: true });
    this.rtComposite = target(w, h);
    this.bloom = [];
    for (let i = 0, bw = w >> 1, bh = h >> 1; i < q.bloom; i++, bw >>= 1, bh >>= 1) this.bloom.push(target(bw, bh));
    this.rtBlur = this.bloomRaw = null;
    this.rtBlurSrc = target(w >> 3, h >> 3);
    this.rtBlur = target(w >> 4, h >> 4);
    this.matFinal.uniforms.uRes.value.set(width, height);
    this.matFinal.uniforms.uSrcRes.value.set(w, h);
    this.needsExposureReset = true;
  }

  pass(mat, rt) {
    this.quad.material = mat;
    this.renderer.setRenderTarget(rt);
    this.renderer.render(this.scene, this.camera);
  }

  /** Bewegungsunschärfe nach Sprüngen (Neustart, Teleport) nicht auslösen. */
  cut() { this.havePrev = false; this.needsExposureReset = true; }

  render({ scene, camera, vmScene, vmCamera, dt, time }) {
    const r = this.renderer;
    const prevAuto = r.autoClear;
    r.autoClear = true;
    r.setClearColor(0x000000, 1);
    r.setRenderTarget(this.rtWorld);
    r.render(scene, camera);

    if (vmScene) {
      r.setClearColor(0x000000, 0);
      r.setRenderTarget(this.rtViewmodel);
      r.clear();
      r.render(vmScene, vmCamera);
      r.setClearColor(0x000000, 1);
    }

    // Composite mit Bewegungsunschärfe aus der Kameradrehung
    const cu = this.matComposite.uniforms;
    const q = camera.quaternion;
    if (!this.havePrev) { this.prevQuat.copy(q); this.havePrev = true; }
    const delta = this.prevQuat.clone().invert().multiply(q);
    const m4 = new THREE.Matrix4().makeRotationFromQuaternion(delta);
    cu.uDeltaRot.value.setFromMatrix4(m4);
    const tanY = Math.tan((camera.fov * Math.PI) / 360);
    cu.uTan.value.set(tanY * camera.aspect, tanY);
    cu.uShutter.value = this.blurEnabled === false ? 0 : Math.min(2.2, 0.024 / Math.max(dt, 0.004));
    cu.uSamples.value = Math.max(1, this.quality.blur);
    cu.uMaxBlur.value = 0.085;
    cu.tWorld.value = this.rtWorld.texture;
    cu.tViewmodel.value = this.rtViewmodel.texture;
    cu.uForeground.value = vmScene ? 1 : 0;
    const angVel = (2 * Math.acos(Math.min(1, Math.abs(delta.w)))) / Math.max(dt, 0.004);
    this.matFinal.uniforms.uAngVel.value = angVel;
    this.prevQuat.copy(q);
    this.pass(this.matComposite, this.rtComposite);

    // Belichtung
    this.matLuma.uniforms.tSrc.value = this.rtComposite.texture;
    this.pass(this.matLuma, this.rtLuma);
    const au = this.matAdapt.uniforms;
    const prevExp = this.rtExposure[this.exposureIndex];
    this.exposureIndex ^= 1;
    const nextExp = this.rtExposure[this.exposureIndex];
    au.tLuma.value = this.rtLuma.texture;
    au.tPrev.value = prevExp.texture;
    au.uDt.value = Math.min(dt, 0.05);
    au.uReset.value = this.needsExposureReset ? 1 : 0;
    this.needsExposureReset = false;
    this.pass(this.matAdapt, nextExp);

    // Bloom-Kette
    this.matBright.uniforms.tSrc.value = this.rtComposite.texture;
    this.matBright.uniforms.tExposure.value = nextExp.texture;
    this.pass(this.matBright, this.bloom[0]);
    for (let i = 1; i < this.bloom.length; i++) {
      const src = this.bloom[i - 1];
      this.matDown.uniforms.tSrc.value = src.texture;
      this.matDown.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this.pass(this.matDown, this.bloom[i]);
    }
    r.autoClear = false;
    for (let i = this.bloom.length - 1; i > 0; i--) {
      const src = this.bloom[i];
      this.matUp.uniforms.tSrc.value = src.texture;
      this.matUp.uniforms.uTexel.value.set(1 / src.width, 1 / src.height);
      this.matUp.uniforms.uGain.value = 0.85;
      this.pass(this.matUp, this.bloom[i - 1]);
    }
    r.autoClear = true;

    // Weichgezeichnetes Bild für den Bereich außerhalb der Linse
    this.matDown.uniforms.tSrc.value = this.rtComposite.texture;
    this.matDown.uniforms.uTexel.value.set(2 / this.rtComposite.width, 2 / this.rtComposite.height);
    this.pass(this.matDown, this.rtBlurSrc);
    this.matDown.uniforms.tSrc.value = this.rtBlurSrc.texture;
    this.matDown.uniforms.uTexel.value.set(1.5 / this.rtBlurSrc.width, 1.5 / this.rtBlurSrc.height);
    this.pass(this.matDown, this.rtBlur);

    const fu = this.matFinal.uniforms;
    fu.tScene.value = this.rtComposite.texture;
    fu.tBloom.value = this.bloom[0].texture;
    fu.tBlur.value = this.rtBlur.texture;
    fu.tExposure.value = nextExp.texture;
    fu.uTime.value = time;
    this.lens.update(dt);
    this.pass(this.matFinal, null);
    r.autoClear = prevAuto;
  }

  dispose() {
    for (const rt of [this.rtWorld, this.rtViewmodel, this.rtComposite, this.rtBlurSrc, this.rtBlur, ...this.bloom]) rt?.dispose();
    this.rtWorld = null;
    this.bloom = [];
  }
}
