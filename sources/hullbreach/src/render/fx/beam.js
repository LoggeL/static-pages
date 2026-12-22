import * as THREE from 'three';
import { common, GLSL_COMMON, PREMULTIPLIED, quadGeometry, syncViewport } from './shared.js';

const CAP = 256, STRIDE = 12;
/** RAY: the burning beam. TRACE: gas along its path before and after, no core. GLOW: round light at a point. CHARGE: glow with rings that fall into the aperture. */
export const LIGHT = { RAY: 0, TRACE: 1, GLOW: 2, CHARGE: 3 };

const VERT = GLSL_COMMON + /* glsl */`
in vec4 iA, iB, iC;      // start and radius, end and kind, colour and brightness
out vec2 vPos;           // metres along and across, or -1..1 for points of light
flat out vec4 vCol;
flat out vec2 vKind;     // kind, radius
out float vPx;           // size of a pixel in metres
void main() {
  mat3 V = mat3(viewMatrix); vec3 a = V * (iA.xyz - cameraPosition); float kind = iB.w, scale = projectionMatrix[1][1] * uViewport.y * .5;
  vCol = iC; vKind = vec2(kind, iA.w);
  if (kind > 1.5) {
    float px = -a.z / scale, r = max(iA.w, px * 2.); if (a.z > -.3) { gl_Position = vec4(2., 2., 2., 1.); return; }
    vPos = position.xy; vPx = px / r; vCol.w *= (iA.w * iA.w) / (r * r);
    vec4 c = projectionMatrix * vec4(a + vec3(position.xy * r, 0.), 1.);
    vec4 n = projectionMatrix * vec4(a.xy, min(a.z + iA.w * .8, -.31), 1.); c.z = n.z / n.w * c.w;      // in front of the metal it sits on
    gl_Position = c; return;
  }
  vec3 b = V * (iB.xyz - cameraPosition), d = b - a; float len = length(d), t0 = 0., t1 = 1.; const float near = -.5;
  if (a.z > near && b.z > near) { gl_Position = vec4(2., 2., 2., 1.); return; }
  if (a.z > near) t0 = (near - a.z) / d.z; else if (b.z > near) t1 = (near - a.z) / d.z;
  float t = mix(t0, t1, position.x * .5 + .5); vec3 p = a + d * t, side = normalize(cross(d, a));
  vPx = -p.z / scale; float w = iA.w * 8. + vPx * 2.5;
  vPos = vec2(len * t, position.y * w);
  gl_Position = projectionMatrix * vec4(p + side * position.y * w, 1.);
}
`;

const FRAG = GLSL_COMMON + /* glsl */`
in vec2 vPos;
flat in vec4 vCol;
flat in vec2 vKind;
in float vPx;
out vec4 outColor;
float n1(float x) { float i = floor(x), f = x - i; return mix(hash11(i), hash11(i + 1.), f * f * (3. - 2. * f)); }
void main() {
  vec3 col = vCol.rgb; float I = vCol.w;
  if (vKind.x > 1.5) {
    float r = length(vPos); if (r > 1.) discard; float edge = 1. - r, g = exp(-r * r * 26.) * 9. + edge * edge * edge * .55;
    if (vKind.x > 2.5) { float k = fract(uTime * 1.6), q = (r - (1. - k)) * 9.; g += exp(-q * q) * k * .5 * edge; }
    outColor = vec4(mix(col, vec3(1.), exp(-r * r * 30.) * .8) * g * I, 0.); return;
  }
  float core = vKind.y, rc = max(core, vPx * .75), d = abs(vPos.y), s = vPos.x;
  // residual gas: clumps that stand in space, brightness that runs with the pulses of the accelerator
  float gas = vKind.x > .5 ? .55 + .6 * n1(s * .043 + 3.) : .45 + .55 * n1(s * .043 + 3.) + .5 * n1(s * .31 - uTime * 2.) * n1(s * .011 + 9.), pulse = .82 + .18 * sin(uTime * 190.) * sin(s * .02 - uTime * 61.);
  float x = d / rc, y = d / (core * 2.4 + vPx * .8), heat = vKind.x < .5 ? exp(-x * x * 1.6) * core / rc : 0.;
  float sheath = exp(-y * 1.5) * gas * (vKind.x > .5 ? 1. : .5 + .5 * n1(s * .9 + sign(vPos.y) * 40. - uTime * 11.)), fade = smoothstep(1., .72, d / (core * 8. + vPx * 2.5));
  outColor = vec4((mix(col, vec3(1.), .72) * heat * 38. * pulse + col * sheath * (vKind.x < .5 ? 3.4 : 1.6)) * I * fade, 0.);
}
`;

/** Particle beams and the points of light that go with them: aperture, cut, flares, the lamps of mines. All in one draw call. */
export class BeamLight {
  constructor(scene) {
    const g = quadGeometry(); this.data = new Float32Array(CAP * STRIDE); this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1); this.buffer.setUsage(THREE.DynamicDrawUsage);
    ['iA', 'iB', 'iC'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, ...PREMULTIPLIED, side: THREE.DoubleSide, uniforms: common() });
    this.mesh = new THREE.Mesh(g, this.material); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 14; this.mesh.visible = false; this.mesh.onBeforeRender = syncViewport; this.n = 0; scene.add(this.mesh);
  }

  begin() { this.n = 0; }
  put(kind, a, b, radius, r, g, c, power) {
    if (this.n >= CAP || power <= 0) return; const d = this.data, o = this.n++ * STRIDE;
    d[o] = a.x; d[o + 1] = a.y; d[o + 2] = a.z; d[o + 3] = radius; d[o + 4] = b.x; d[o + 5] = b.y; d[o + 6] = b.z; d[o + 7] = kind; d[o + 8] = r; d[o + 9] = g; d[o + 10] = c; d[o + 11] = power;
  }
  ray(from, to, radius, col, power) { this.put(LIGHT.RAY, from, to, radius, col[0], col[1], col[2], power); }
  trace(from, to, radius, col, power) { this.put(LIGHT.TRACE, from, to, radius, col[0], col[1], col[2], power); }
  glow(at, radius, col, power, kind = LIGHT.GLOW) { this.put(kind, at, at, radius, col[0], col[1], col[2], power); }
  end() { const { buffer, mesh, n } = this; mesh.visible = n > 0; mesh.geometry.instanceCount = n; if (!n) return; buffer.clearUpdateRanges(); buffer.addUpdateRange(0, n * STRIDE); buffer.needsUpdate = true; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.material.dispose(); }
}
