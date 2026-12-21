import * as THREE from 'three';
import { common, GLSL_COMMON, PREMULTIPLIED, Ring, quadGeometry, syncViewport } from './shared.js';
import { GLSL_CAPSULE } from './particles.js';

const STRIDE = 12;

const VERT = GLSL_COMMON + GLSL_CAPSULE + /* glsl */`
in vec4 iA, iB, iC;   // head and radius, tail and pixel floor, colour and halo
out vec4 vCap;
flat out vec4 vCol;
void main() {
  mat3 V = mat3(viewMatrix);
  vec4 clip;
  float keep = capsule(V * (iA.xyz - cameraPosition), V * (iB.xyz - cameraPosition), iA.w, iB.w, position.xy, vCap, clip);
  gl_Position = clip;
  vCol = vec4(iC.xyz * mix(keep, 1., .25), iC.w);
}
`;

const FRAG = GLSL_COMMON + /* glsl */`
in vec4 vCap;
flat in vec4 vCol;
out vec4 outColor;
void main() {
  float len = max(vCap.z, .001), r = vCap.w;
  float along = clamp(vCap.x, 0., vCap.z), head = vCap.z > .5 ? along / len : 1.;
  float taper = vCol.w < 0. ? mix(1.15, .5, head) : mix(.45, 1., sqrt(head));     // flames flare backwards, tracers thin out
  float d = length(vec2(vCap.x - along, vCap.y)) / (r * taper);
  float core = exp(-d * d * 2.4), halo = exp(-d * 1.9) * .20 * abs(vCol.w);
  float body = vCol.w < 0. ? head * head * head : .10 + .90 * head * head;
  vec3 c = vCol.rgb;
  float peak = max(c.r, max(c.g, c.b));
  vec3 hot = mix(c, vec3(peak), .55);
  outColor = vec4((hot * core + c * halo) * body, 0.);
}
`;

/** Streaks rewritten every frame: tracers, slugs, shells and missile flames. */
export class Streaks {
  constructor(scene, capacity, order) {
    this.capacity = capacity; this.count = 0; this.drawn = false;
    this.ring = new Ring(capacity, STRIDE, 512);
    this.material = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, ...PREMULTIPLIED, uniforms: common() });
    this.mesh = this.ring.mount(scene, quadGeometry(), ['iA', 'iB', 'iC'], this.material, { order, before: syncViewport, after: () => { this.drawn = true; } });
  }

  begin() { this.count = 0; this.drawn = false; this.ring.clear(); }

  /** Head, unit direction of travel, length, radius, pixel floor, colour, halo (negative: flame profile). */
  add(p, dx, dy, dz, len, radius, floor, r, g, b, halo) {
    if (this.count >= this.capacity) return;
    const o = this.ring.next(Infinity), d = this.ring.data; this.count++;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = radius;
    d[o + 4] = p.x - dx * len; d[o + 5] = p.y - dy * len; d[o + 6] = p.z - dz * len; d[o + 7] = floor;
    d[o + 8] = r; d[o + 9] = g; d[o + 10] = b; d[o + 11] = halo;
  }

  commit() { this.ring.flush(0); }

  dispose() { this.ring.dispose(); this.material.dispose(); }
}
