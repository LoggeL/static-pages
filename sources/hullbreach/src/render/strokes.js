import * as THREE from 'three';

/**
 * Thin lines in the scene with a constant width on screen: circles that lie flat and straight strokes. Hulls hide them, what is hidden still shines through
 * faintly. Two instanced meshes, drawn twice, so four draw calls however many lines there are; nothing is allocated after the constructor.
 * Use: begin(), circle() and line() as often as you like, end().
 */
const CIRCLES = 96, LINES = 160, SEGMENTS = 128;

const VERT = /* glsl */`
uniform vec2 uView; uniform float uWidth, uPeriod;
in vec4 aCol; in vec3 aA; in vec3 aB; in vec2 aDash;   // circle: aA centre, aB.x radius; dash: share that is drawn, offset
out vec4 vCol; out vec3 vLine;
const float TAU = 6.2831853;
void main() {
  vec3 a, b; float s0, s1;
#ifdef CIRCLE
  float t0 = position.x * TAU, t1 = position.y * TAU, r = aB.x; a = aA + vec3(cos(t0), 0., sin(t0)) * r; b = aA + vec3(cos(t1), 0., sin(t1)) * r; float n = max(8., floor(TAU * r / uPeriod)); s0 = position.x * n; s1 = position.y * n;
#else
  a = aA; b = aB; s0 = 0.; s1 = distance(a, b) / uPeriod;
#endif
  vec4 p = viewMatrix * vec4(a, 1.), q = viewMatrix * vec4(b, 1.); float near = projectionMatrix[3][2] / (projectionMatrix[2][2] - 1.) * 1.02;
  vCol = aCol; if (p.z > -near && q.z > -near) { gl_Position = vec4(2., 2., 2., 1.); vLine = vec3(0.); return; }
  if (p.z > -near) { float k = (-near - p.z) / (q.z - p.z); p = mix(p, q, k); s0 = mix(s0, s1, k); } else if (q.z > -near) { float k = (-near - q.z) / (p.z - q.z); q = mix(q, p, k); s1 = mix(s1, s0, k); }
  vec4 P = projectionMatrix * p, Q = projectionMatrix * q; vec2 d = (Q.xy / Q.w - P.xy / P.w) * uView; float l = length(d); d = l > 1e-4 ? d / l : vec2(1., 0.);
  float side = position.z, w = uWidth * .5 + 1.; vec4 o = uv.x < .5 ? P : Q; o.xy += vec2(-d.y, d.x) * side * w * 2. / uView * o.w;
  gl_Position = o; vLine = vec3(side * w, mix(s0, s1, uv.x) + aDash.y, aDash.x);
}`;
const FRAG = /* glsl */`
uniform float uGain, uWidth, uSoft; in vec4 vCol; in vec3 vLine; out vec4 outColor;
void main() {
  float a = vCol.a * uSoft * clamp(uWidth * .5 + .5 - abs(vLine.x), 0., 1.);
  if (vLine.z < 1.) { float f = fract(vLine.y), e = fwidth(vLine.y); a *= smoothstep(0., e, f) * (1. - smoothstep(vLine.z, vLine.z + e, f)); }
  if (a < .004) discard; outColor = vec4(vCol.rgb * uGain, a);
}`;

/** Independent quads, so that every piece can be cut at the camera on its own. position: start, end, side; uv.x: which end. */
function quads(n) {
  const g = new THREE.InstancedBufferGeometry(), p = new Float32Array(n * 12), u = new Float32Array(n * 8), ix = new Uint16Array(n * 6);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 4; k++) { p.set([i / n, (i + 1) / n, k & 1 ? 1 : -1], i * 12 + k * 3); u[i * 8 + k * 2] = k >> 1; } ix.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}

class Set1 {
  constructor(n, segments, defines, uniforms) {
    this.max = n; this.n = 0; const g = this.geo = quads(segments), at = (name, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.col = at('aCol', 4); this.a = at('aA', 3); this.b = at('aB', 3); this.dash = at('aDash', 2); g.instanceCount = 0;
    const mat = (soft, depthFunc) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, defines, uniforms: { ...uniforms, uSoft: { value: soft } }, transparent: true, depthWrite: false, depthFunc, side: THREE.DoubleSide, toneMapped: false });
    this.meshes = [mat(1, THREE.LessEqualDepth), mat(.2, THREE.GreaterDepth)].map((m) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.renderOrder = 40; x.matrixAutoUpdate = false; return x; });
  }
  add(ax, ay, az, bx, by, bz, c, alpha, dash, shift) {
    const i = this.n; if (i === this.max) return; this.n++; const { a, b, col, dash: d } = this; a.array[i * 3] = ax; a.array[i * 3 + 1] = ay; a.array[i * 3 + 2] = az; b.array[i * 3] = bx; b.array[i * 3 + 1] = by; b.array[i * 3 + 2] = bz;
    col.array[i * 4] = c.r; col.array[i * 4 + 1] = c.g; col.array[i * 4 + 2] = c.b; col.array[i * 4 + 3] = alpha; d.array[i * 2] = dash; d.array[i * 2 + 1] = shift;
  }
  flush() { this.geo.instanceCount = this.n; for (const x of this.meshes) x.visible = this.n > 0; if (this.n) for (const x of [this.a, this.b, this.col, this.dash]) { x.clearUpdateRanges(); x.addUpdateRange(0, this.n * x.itemSize); x.needsUpdate = true; } }
}

export class Strokes {
  constructor(scene) {
    this.u = { uView: { value: new THREE.Vector2(1, 1) }, uWidth: { value: 1.5 }, uPeriod: { value: 40 }, uGain: { value: 1 } };
    this.circles = new Set1(CIRCLES, SEGMENTS, { CIRCLE: 1 }, this.u); this.lines = new Set1(LINES, 1, {}, this.u); this.group = new THREE.Group(); this.group.add(...this.circles.meshes, ...this.lines.meshes); this.group.visible = false; scene.add(this.group);
  }
  begin() { this.circles.n = this.lines.n = 0; this.group.visible = true; }
  /** dash: share of a period that is drawn, 1 for a full line; shift moves the pattern. */
  circle(p, r, c, alpha = 1, dash = 1, shift = 0) { this.circles.add(p.x, p.y, p.z, r, 0, 0, c, alpha, dash, shift); }
  line(p, q, c, alpha = 1, dash = 1, shift = 0) { this.lines.add(p.x, p.y, p.z, q.x, q.y, q.z, c, alpha, dash, shift); }
  /** w, h: size of the picture in pixels of the drawing, period: metres of one dash and gap, exposure: so that lines keep their brightness on every map. */
  end(w, h, period, exposure, width = 1.5) { this.u.uView.value.set(w, h); this.u.uPeriod.value = period; this.u.uGain.value = 1 / exposure; this.u.uWidth.value = width; this.circles.flush(); this.lines.flush(); }
  hide() { this.group.visible = false; }
}
