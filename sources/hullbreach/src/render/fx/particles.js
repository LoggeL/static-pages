import * as THREE from 'three';
import { frame, common, GLSL_COMMON, GLSL_DEPTH, PREMULTIPLIED, Ring, quadGeometry, syncViewport } from './shared.js';
import { ensureTextures } from './textures.js';

export const KIND = { GLOW: 0, SPARK: 1, PUFF: 2, ICE: 3, JET: 4, WISP: 5, FLARE: 6 };

/** Colour as one float with 8 bits per channel. */
export const pack = (r, g, b) => Math.round(Math.min(1, r) * 255) + Math.round(Math.min(1, g) * 255) * 256 + Math.round(Math.min(1, b) * 255) * 65536;

export const GLSL_CAPSULE = /* glsl */`
/**
 * Screen-space quad around the segment a-b (view space) with radius r in metres and a floor in pixels.
 * vCap: position along and across in pixels, segment length, radius. Returns the brightness left after widening.
 */
float capsule(vec3 a, vec3 b, float r, float floorPx, vec2 corner, out vec4 cap, out vec4 clip) {
  float near = -.3;
  if (a.z > near && b.z > near) { clip = vec4(2., 2., 2., 1.); cap = vec4(0.); return 0.; }
  if (a.z > near) a = mix(b, a, (near - b.z) / (a.z - b.z));
  if (b.z > near) b = mix(a, b, (near - a.z) / (b.z - a.z));
  vec2 half_ = uViewport * .5;
  vec4 ca = projectionMatrix * vec4(a, 1.), cb = projectionMatrix * vec4(b, 1.);
  vec2 pa = ca.xy / ca.w * half_, pb = cb.xy / cb.w * half_;
  float len = length(pa - pb);
  vec2 dir = len > .001 ? (pa - pb) / len : vec2(1., 0.);
  vec2 nrm = vec2(-dir.y, dir.x);
  float scale = projectionMatrix[1][1] * half_.y;
  float want = r * scale / -a.z;
  float rad = max(want, floorPx);
  float ext = rad * 2.6 + 1.;
  float side = corner.x * .5 + .5;
  vec2 p = mix(pb - dir * ext, pa + dir * ext, side) + nrm * corner.y * ext;
  cap = vec4(mix(-ext, len + ext, side), corner.y * ext, len, rad);
  clip = vec4(p / half_, mix(cb.z / cb.w, ca.z / ca.w, side), 1.);
  return want / rad;
}
`;

const VERT = GLSL_COMMON + GLSL_CAPSULE + /* glsl */`
in vec4 iA, iB, iC, iD;
uniform vec3 uCamVel;
uniform vec3 uLightPos[8], uLightCol[8];
out vec2 vUv;
out vec4 vCap;
flat out float vDepth;   // view distance of the sprite, pulled a little towards the camera
flat out vec4 vState;   // kind, optical depth or fade, temperature, intensity
flat out vec4 vTint;    // colour, occlusion
flat out vec4 vSun;     // sun in sprite space, softness
flat out vec3 vLocal;
flat out vec2 vTile;

void main() {
  float t = uTime - iA.w, life = iB.w, k = t / life;
  gl_Position = vec4(2., 2., 2., 1.);
  vUv = position.xy; vCap = vec4(0.); vDepth = 0.; vState = vec4(0.); vTint = vec4(0.); vSun = vec4(0.); vLocal = vec3(0.); vTile = vec2(0.);
  if (t < 0. || k >= 1.) return;
  float kind = floor(iC.w), occ = fract(iC.w) * 1.01;
  float seed = iC.z;
  vec3 rel = (iA.xyz - cameraPosition) + iB.xyz * t;
  mat3 V = mat3(viewMatrix);
  vec3 v = V * rel;
  float size = iC.x + iC.y * t;
  vec3 tint = vec3(mod(iD.w, 256.), mod(floor(iD.w / 256.), 256.), floor(iD.w / 65536.)) / 255.;
  float scale = projectionMatrix[1][1] * uViewport.y * .5;

  #ifdef POINTS
  if (kind == 1.) {
    vec3 tail = v - V * ((iB.xyz - uCamVel) * min(.03, t));
    vec4 clip;
    float flick = .75 + .5 * hash11(seed * 91.7 + floor(t * 30.));
    float keep = capsule(v, tail, size, .62, position.xy, vCap, clip);
    float cool = 1. - k;
    gl_Position = clip;
    vState = vec4(kind, 1., iD.x * (.38 + .62 * cool), iD.y * cool * sqrt(cool) * flick * keep);
    if (vState.w < .004) gl_Position = vec4(2., 2., 2., 1.);
    vTint = vec4(tint, 0.);
    return;
  }

  if (v.z > -.05) return;
  if (kind == 3.) {
    float px = size * scale / -v.z, r = max(px, .85), keep = px / r;
    float spin = t * (3. + 9. * fract(seed * 13.7)) + seed * 40.;
    float glint = pow(abs(sin(spin)), 24.) + .5 * pow(abs(sin(spin * 1.7 + 1.)), 60.);
    float fade = min(1., t * 14.) * min(1., (1. - k) * 3.);
    vec4 c = projectionMatrix * vec4(v, 1.);
    c.xy += position.xy * (r * 1.5 + .5) / (uViewport * .5) * c.w;
    gl_Position = c;
    vCap = vec4(position.xy * (r * 1.5 + .5), seed, r);
    vState = vec4(kind, keep * sqrt(keep) * fade, 0., .55 + glint * mix(14., 3., smoothstep(1., 6., px)));
    vTint = vec4(tint, .85);
    return;
  }
  #else
  if (v.z > -.05) return;
  float dist = -v.z;
  float close = smoothstep(.25, 1.1, dist / size);
  vec2 q = position.xy;
  vec3 L = V * uSunDir;
  float od, bias = .3 * size, ang = seed * 43.98 + (fract(seed * 7.13) - .5) * .8 * t;
  if (kind == 0. || kind == 6.) {
    float fall = 1. - k;
    od = fall * fall * close; ang = 0.;
  } else {
    float shrink = iC.x / size;
    od = iD.z * shrink * sqrt(shrink) * smoothstep(0., .06, k + .02) * (1. - k * k) * close;
    if (od < .004) return;
  }
  vec2 off;
  if (kind == 6.) {
    off = q * vec2(size, size * .06);
  } else if (kind == 4.) {
    vec3 a = V * iB.xyz;
    float sp = length(a), flat_ = length(a.xy) / max(sp, 1e-3);
    vec2 d = flat_ > .02 ? normalize(a.xy) : vec2(0., 1.);
    vec2 n = vec2(d.y, -d.x);
    off = (n * q.x + d * q.y * mix(1., 2.3, flat_)) * size;
    vSun.xyz = vec3(dot(L.xy, n), dot(L.xy, d), L.z);
    vTile = vec2(floor(fract(seed * 5.77) * 4.), 2.);
  } else {
    float c = cos(ang), s = sin(ang);
    off = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * size;
    vSun.xyz = vec3(c * L.x + s * L.y, -s * L.x + c * L.y, L.z);
    vTile = kind == 5. ? vec2(floor(fract(seed * 5.77) * 4.), 3.) : vec2(floor(fract(seed * 5.77) * 4.), floor(fract(seed * 9.31) * 2.));
  }
  vec3 corner = v + vec3(off, 0.);
  gl_Position = projectionMatrix * vec4(corner, 1.);
  vDepth = dist - bias;
  vSun.w = size * .55;
  vState = vec4(kind, od, iD.x, iD.y);
  vTint = vec4(tint, occ);
  // Cooling: hot gas in vacuum radiates and expands, both fast.
  if (kind != 0. && kind != 6.) { float c = 1. - k; vState.z *= .30 + .70 * c * c; vState.w *= c * c; }
  if (kind != 0. && occ > .02) {
    vec3 sum = vec3(0.);
    for (int i = 0; i < 8; i++) {
      vec3 d = uLightPos[i] - iA.xyz - iB.xyz * t;
      sum += uLightCol[i] / (dot(d, d) + size * size + 1.);
    }
    vLocal = sum * .32 / (1. + .45 * max(sum.r, max(sum.g, sum.b)));     // inside a fireball the point light would diverge
  }
  #endif
}
`;

const FRAG = GLSL_COMMON + GLSL_DEPTH + /* glsl */`
uniform sampler2D tAtlas;
in vec2 vUv;
in vec4 vCap;
flat in float vDepth;
flat in vec4 vState, vTint, vSun;
flat in vec3 vLocal;
flat in vec2 vTile;
out vec4 outColor;

void main() {
  float kind = vState.x;
  #ifdef POINTS
  if (kind == 1.) {
    // Streak of a moving point: bright at the head, thin tail.
    float along = clamp(vCap.x, 0., vCap.z);
    float d = length(vec2(vCap.x - along, vCap.y)) / vCap.w;
    float body = exp(-d * d * 1.6);
    float head = vCap.z > 0. ? along / vCap.z : 1.;
    outColor = vec4(bodyColor(vState.z) * vState.w * body * (.08 + .92 * head * head), 0.);
    return;
  }
  if (kind == 3.) {
    // Splinter with four to six corners; far away just a glint.
    vec2 q = vCap.xy; q.x *= 1. + fract(vCap.z * 57.) * step(3., vCap.w);
    float n = 4. + floor(fract(vCap.z * 77.) * 3.), sector = 6.28319 / n, a = atan(q.y, q.x) + vCap.z * 50.;
    float corner = cos(sector * .5) / cos(mod(a, sector) - sector * .5);
    float cover = clamp(vCap.w * mix(1., corner, step(3., vCap.w)) - length(q) + .5, 0., 1.);
    float facet = mix(1., .45 + .55 * fract(floor(a / sector) * .37 + vCap.z * 31.), step(3., vCap.w));
    float al = cover * vState.y;
    outColor = vec4(vTint.rgb * uSunRad * vState.w * facet * al, al * .8);
    return;
  }
  #else
  float r2 = dot(vUv, vUv);
  if (kind == 0.) {
    if (r2 > 1.) discard;
    float edge = 1. - r2; edge *= edge * edge;
    float f = 1. / (1. + r2 * 420.);
    float g = edge * (f * sqrt(f) + .002 * exp(-r2 * 7.));   // like an over-exposed point, no visible disc
    float soft = clamp((sceneW() - vDepth) / vSun.w, 0., 1.);
    outColor = vec4(bodyColor(vState.z) * vTint.rgb * vState.w * vState.y * g * soft, 0.);
    return;
  }
  if (kind == 6.) {
    // Light smeared by the lens along the horizontal, for the very brightest flashes only.
    float x = abs(vUv.x), e = (1. - x) * (1. - x);
    float g = exp(-vUv.y * vUv.y * (14. + 260. * x)) * e / (1. + x * 9.) * (1. - vUv.y * vUv.y);
    outColor = vec4(bodyColor(vState.z) * vTint.rgb * vState.w * vState.y * g, 0.);
    return;
  }
  vec2 uv = (clamp(vUv, -.985, .985) * .5 + .5 + vTile) * .25;
  vec4 tex = texture(tAtlas, uv);
  float dens = min(tex.r, .985);
  if (dens < .004) discard;
  float soft = clamp((sceneW() - vDepth) / vSun.w, 0., 1.);
  float od = vState.y * soft;
  float a = 1. - pow(1. - dens, od);
  vec3 n = vec3(tex.gb * 2. - 1., 0.);
  n.z = sqrt(max(0., 1. - dot(n.xy, n.xy)));
  float nl = dot(n, vSun.xyz);
  // Thin gas scatters nearly evenly; only dense, dusty puffs show a lit and a shaded side.
  float lit = mix(.62, .16 + .84 * clamp(nl * .55 + .42, 0., 1.), .35 + .5 * a);
  float through = pow(max(-vSun.z, 0.), 3.) * (1. - a) * 1.2;
  vec3 col = vTint.rgb * (uSunRad * (lit + through) + vLocal);
  float cover = a * vTint.a;
  vec3 light = col * cover;
  if (vState.w > .003) {
    float core = smoothstep(.12, .95, dens);
    float heat = vState.z * (.50 + .22 * core + .42 * tex.a);
    float glow = heat * heat * .17;
    light += bodyColor(heat * .84) * vState.w * glow * glow * a * (.10 + .45 * core * core + 1.3 * tex.a * core);
  }
  outColor = vec4(light, cover);
  #endif
}
`;

/**
 * Ring of analytic billboards: position, velocity and birth time go to the GPU once.
 * points: sparks and ice at full resolution in the main scene; otherwise gas and flashes for the gas pass.
 */
export class Particles {
  constructor(scene, capacity, quality, order, points) {
    this.ring = new Ring(capacity, 16);
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, ...PREMULTIPLIED, depthTest: points, defines: points ? { POINTS: 1 } : {},
      uniforms: { ...common(), tAtlas: frame.atlas, uLightPos: frame.lightPos, uLightCol: frame.lightCol },
    });
    this.mesh = this.ring.mount(scene, quadGeometry(), ['iA', 'iB', 'iC', 'iD'], this.material, { order, before: (renderer) => { ensureTextures(renderer, quality); syncViewport(renderer); } });
  }

  /** px..pz, birth, vx..vz, life, size, growth m/s, kind, temperature kK, intensity, optical depth, tint, occlusion 0..0.98 */
  add(px, py, pz, birth, vx, vy, vz, life, size, growth, kind, temp, power, od, tint, occ) {
    const o = this.ring.next(birth + life), d = this.ring.data;
    d[o] = px; d[o + 1] = py; d[o + 2] = pz; d[o + 3] = birth;
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life;
    d[o + 8] = size; d[o + 9] = growth; d[o + 10] = Math.random(); d[o + 11] = kind + occ;
    d[o + 12] = temp; d[o + 13] = power; d[o + 14] = od; d[o + 15] = tint;
  }

  update(time) { this.ring.flush(time); }
  clear() { this.ring.clear(); }
  dispose() { this.ring.dispose(); this.material.dispose(); }
}
