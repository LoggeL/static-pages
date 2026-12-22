import * as THREE from 'three';

/**
 * State shared by the effects and the pipeline. Gas (vapour, fireballs, exhaust) does not hang in the main scene:
 * the effects keep it in a scene of its own, and the pipeline draws that one at half resolution against the depth of the
 * frame, then lays it over the picture. Soft shapes lose nothing, overdraw costs a quarter and hulls cut the gas softly.
 */
const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
blank.needsUpdate = true;
const nothing = new THREE.DataTexture(new Float32Array([1e9]), 1, 1, THREE.RedFormat, THREE.FloatType);
nothing.needsUpdate = true;

/** main scene -> scene with its gas */
export const gasOf = new WeakMap();

export const frame = {
  time: { value: 0 },
  sunDir: { value: new THREE.Vector3(0.5, 0.6, 0.6).normalize() },
  sunRad: { value: new THREE.Vector3(1, 1, 1) },   // radiance of a white diffuse surface facing the sun
  viewport: { value: new THREE.Vector2(1600, 900) },
  camVel: { value: new THREE.Vector3() },
  depth: { value: nothing },                        // linear depth in metres, same size as the gas target
  lightPos: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 0)) },
  lightCol: { value: Array.from({ length: 8 }, () => new THREE.Vector3(0, 0, 0)) },
  atlas: { value: blank },
  noise: { value: null },
};

const size = new THREE.Vector2();
/** Size in pixels of whatever is being rendered into. Called from onBeforeRender. */
export function syncViewport(renderer) {
  const rt = renderer.getRenderTarget();
  if (rt) frame.viewport.value.set(rt.viewport.z, rt.viewport.w);          // only a part of a target may be in use
  else frame.viewport.value.copy(renderer.getDrawingBufferSize(size));
}

/** The uniforms every effect material refers to by reference. */
export const common = () => ({
  uTime: frame.time, uSunDir: frame.sunDir, uSunRad: frame.sunRad, uViewport: frame.viewport, uCamVel: frame.camVel,
  tSceneDepth: frame.depth,
});

export const GLSL_COMMON = /* glsl */`
precision highp float;
precision highp int;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uSunRad;
uniform vec2 uViewport;

float hash11(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
vec3 hash31(float p) { vec3 q = fract(vec3(p) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
/** Chromaticity of a black body, kelvin in thousands, brightest channel = 1. Planck's law at three wavelengths. */
vec3 bodyColor(float kk) {
  vec3 x = vec3(23.587, 26.160, 30.942) / max(kk, .35);
  vec3 c = vec3(1., 1.55, 2.95) * exp(-(x - x.r)) * (1. - exp(-x.r)) / (1. - exp(-x));
  c = max(c * vec3(1., .92, 1.), 0.);
  return c / max(c.r, max(c.g, c.b));
}
`;

/** Distance along the view axis of the scene behind this pixel. Only valid inside the gas pass. */
export const GLSL_DEPTH = /* glsl */`
uniform sampler2D tSceneDepth;
/** 2x2 pattern of ray offsets. The upsampling filter averages exactly these four, so the pattern cancels and every ray counts fourfold. */
float dither() { ivec2 p = ivec2(gl_FragCoord.xy) & 1; return (float((p.x ^ p.y) * 2 + p.y) + .5) * .25; }
float sceneW() { return texelFetch(tSceneDepth, ivec2(gl_FragCoord.xy), 0).r; }
`;

/** Premultiplied output: colour adds, alpha occludes. Fire uses alpha near 0, vapour alpha near its opacity. */
export const PREMULTIPLIED = {
  transparent: true, depthWrite: false, depthTest: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

/**
 * Interleaved instance records in a ring, split into pages with a buffer and a mesh each. A frame replaces the pages it has
 * written, always as a whole: on Metal a partial update of a buffer the GPU still reads costs more than drawing it. Pages
 * without a living record are not drawn.
 */
export class Ring {
  constructor(capacity, stride, page = 2048) {
    this.capacity = capacity; this.stride = stride; this.page = page;
    this.data = new Float32Array(capacity * stride);
    this.pages = [];
    for (let at = 0; at < capacity; at += page) {
      const buffer = new THREE.InstancedInterleavedBuffer(this.data.subarray(at * stride, Math.min(capacity, at + page) * stride), stride, 1);
      buffer.setUsage(THREE.DynamicDrawUsage);
      this.pages.push({ buffer, at, used: 0, until: -1, dirty: false, mesh: null });
    }
    this.head = 0; this.used = 0; this.until = -1;
  }

  /** One mesh per page under a common root. shape: indexed or plain geometry; names: the vec4 attributes of a record. */
  mount(parent, shape, names, material, { order = 0, before, after } = {}) {
    const root = this.root = new THREE.Object3D(); root.matrixAutoUpdate = false;
    for (const p of this.pages) {
      const g = new THREE.InstancedBufferGeometry();
      g.setIndex(shape.getIndex()); for (const k in shape.attributes) g.setAttribute(k, shape.attributes[k]);
      names.forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(p.buffer, 4, i * 4)));
      const m = p.mesh = new THREE.Mesh(g, material);
      g.instanceCount = 0; m.visible = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order;
      if (before) m.onBeforeRender = before;
      if (after) m.onAfterRender = after;
      root.add(m);
    }
    parent.add(root);
    return root;
  }

  /** Offset of the next record in data; the caller fills it. */
  next(expires) {
    const h = this.head, p = this.pages[(h / this.page) | 0];
    p.dirty = true; p.used = Math.max(p.used, h - p.at + 1);
    if (expires > p.until) p.until = expires;
    if (expires > this.until) this.until = expires;
    this.head = (h + 1) % this.capacity; this.used = Math.max(this.used, h + 1);
    return h * this.stride;
  }

  /** Mark the written pages for upload and hide the ones that have burnt out. */
  flush(time) {
    for (const p of this.pages) {
      if (p.dirty) { p.buffer.needsUpdate = true; p.dirty = false; }
      if (time > p.until) p.used = 0;
      p.mesh.geometry.instanceCount = p.used; p.mesh.visible = p.used > 0;
    }
    if (time > this.until) { this.head = 0; this.used = 0; }
  }

  clear() {
    this.head = 0; this.used = 0; this.until = -1;
    for (const p of this.pages) { p.used = 0; p.until = -1; p.dirty = false; p.mesh.geometry.instanceCount = 0; p.mesh.visible = false; }
  }

  /** Records handed to the GPU right now. */
  get drawn() { let n = 0; for (const p of this.pages) if (p.mesh.visible) n += p.used; return n; }

  dispose() { this.root.removeFromParent(); for (const p of this.pages) p.mesh.geometry.dispose(); }
}

/** Unit quad drawn once per instance. */
export function quadGeometry() {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = 0;
  return g;
}
