import * as THREE from 'three';

export const VERT = /* glsl */`out vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

const HEAD = /* glsl */`
precision highp float;
precision highp sampler2D;
in vec2 vUv;
layout(location = 0) out vec4 o;
`;

export function pass(fragmentShader, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: extra.vertexShader || VERT, fragmentShader: HEAD + fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false, ...extra });
}

/** Position in a texture of which only a part is in use: share in use, last position that still belongs to the picture. */
const USE = /* glsl */`
vec2 inside(vec2 p, vec4 use) { return min(p * use.xy, use.zw); }
`;

const LINEAR = /* glsl */`
uniform sampler2D tDepth;
uniform vec4 uCam;    // near, far, tan half fov x, tan half fov y
float lin(float d) { return 2. * uCam.x * uCam.y / (uCam.y + uCam.x - (2. * d - 1.) * (uCam.y - uCam.x)); }
`;

/** Linear depth in metres of one full-resolution pixel out of four. The gas pass and the upsampling both use it. */
export const HALF_DEPTH = LINEAR + /* glsl */`
void main() {
  float d = texelFetch(tDepth, ivec2(gl_FragCoord.xy) * 2, 0).r;
  o = vec4(d >= 1. ? 1e8 : lin(d), 0., 0., 1.);
}`;

/**
 * Horizon-based occlusion at half resolution. Normals come from the depth buffer, always from the smoother side of
 * each axis. Radius in metres, clamped in pixels; it fades out where the radius shrinks below a few pixels.
 * Output: r visibility.
 */
export const AO = LINEAR + /* glsl */`
uniform sampler2D tHalf;
uniform vec2 uFull, uHalf;   // resolution of the picture in pixels, and half of it
uniform vec3 uAo;     // radius in metres, largest radius in half-resolution pixels, reach in metres
vec3 at(ivec2 p) { p = clamp(p, ivec2(0), ivec2(uFull) - 1); float z = lin(texelFetch(tDepth, p, 0).r); return vec3(((vec2(p) + .5) / uFull * 2. - 1.) * uCam.zw * z, -z); }
vec3 coarse(ivec2 p) { ivec2 m = ivec2(uHalf) - 1; p = clamp(p, ivec2(0), m); float z = texelFetch(tHalf, p, 0).r; return vec3(((vec2(p * 2) + .5) / uFull * 2. - 1.) * uCam.zw * z, -z); }
vec3 closer(vec3 a, vec3 b) { return abs(a.z) < abs(b.z) ? a : b; }
void main() {
  ivec2 hp = ivec2(gl_FragCoord.xy), px = hp * 2;
  float z = texelFetch(tHalf, hp, 0).r;
  float rad = uAo.x / (z * uCam.w * 2.) * uFull.y;     // full-resolution pixels
  float weight = smoothstep(4., 12., rad) * (1. - smoothstep(uAo.z * .6, uAo.z, z));
  if (weight <= 0.) { o = vec4(1.); return; }
  vec3 P = at(px);
  vec3 dx = closer(at(px + ivec2(1, 0)) - P, P - at(px - ivec2(1, 0)));
  vec3 dy = closer(at(px + ivec2(0, 1)) - P, P - at(px - ivec2(0, 1)));
  vec3 N = normalize(cross(dx, dy));
  vec3 V = normalize(-P);
  float reach = min(rad * .5, uAo.y);
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float step_ = fract(noise * 7.13 + .5 * fract(gl_FragCoord.y * .5));
  float sum = 0.;
  float r2 = uAo.x * uAo.x;
  for (int s = 0; s < SLICES; s++) {
    float phi = (float(s) + noise) * 3.14159265 / float(SLICES);
    vec2 dir = vec2(cos(phi), sin(phi));
    vec3 D = vec3(dir, 0.);
    vec3 ortho = D - dot(D, V) * V;
    vec3 axis = normalize(cross(ortho, V));
    vec3 proj = N - axis * dot(N, axis);
    float pl = length(proj), cn = clamp(dot(proj, V) / max(pl, 1e-4), 0., 1.);
    float n = sign(dot(ortho, proj)) * acos(cn);
    float h0 = -1., h1 = -1.;
    for (int k = 0; k < STEPS; k++) {
      float u = (float(k) + step_) / float(STEPS); u = u * u + .015;
      ivec2 off = ivec2(round(dir * max(u * reach, 1. + float(k))));
      vec3 a = coarse(hp + off) - P, b = coarse(hp - off) - P;
      float la = dot(a, a), lb = dot(b, b);
      float fa = clamp(1. - la / r2, 0., 1.), fb = clamp(1. - lb / r2, 0., 1.);
      h1 = max(h1, mix(-1., dot(a, V) * inversesqrt(la + 1e-6), fa));
      h0 = max(h0, mix(-1., dot(b, V) * inversesqrt(lb + 1e-6), fb));
    }
    float a0 = -acos(clamp(h0, -1., 1.)), a1 = acos(clamp(h1, -1., 1.));
    a0 = n + max(a0 - n, -1.5707963); a1 = n + min(a1 - n, 1.5707963);
    float sn = sin(n);
    sum += pl * .25 * ((cn + 2. * a0 * sn - cos(2. * a0 - n)) + (cn + 2. * a1 * sn - cos(2. * a1 - n)));
  }
  float vis = clamp(sum / float(SLICES), 0., 1.);
  o = vec4(mix(1., vis, weight));
}`;

/** One direction of a depth-aware blur. */
export const AO_BLUR = /* glsl */`
uniform sampler2D tAo, tHalf; uniform vec2 uDir, uHalf;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), m = ivec2(uHalf) - 1, along = ivec2(uDir);
  float z = texelFetch(tHalf, p, 0).r, sum = texelFetch(tAo, p, 0).r, w = 1., band = 1. / (.012 * z + .05);
  if (z > 900.) { o = vec4(1.); return; }
  for (int i = -3; i <= 3; i++) {
    if (i == 0) continue;
    ivec2 q = clamp(p + along * i, ivec2(0), m);
    float k = exp(-float(i * i) * .12) * max(0., 1. - abs(texelFetch(tHalf, q, 0).r - z) * band);
    sum += texelFetch(tAo, q, 0).r * k; w += k;
  }
  o = vec4(sum / w);
}`;

/** First bloom step: keep what is brighter than sunlit paint, tame single hot pixels. */
export const BRIGHT = USE + /* glsl */`
uniform sampler2D tMap, tGas; uniform vec2 uTexel; uniform vec4 uUse, uUseHalf; uniform float uExposure, uGas;
vec4 gas;
vec3 take(vec2 d) {
  vec3 c = min(texture(tMap, min(vUv * uUse.xy + d * uTexel, uUse.zw)).rgb * (1. - gas.a) + gas.rgb, vec3(400.)) * uExposure;
  c = max(c, 0.);                                        // also turns NaN into 0
  float l = max(c.r, max(c.g, c.b));
  return c * (l * l / (l * l + 5.));
}
float w(vec3 c) { return 1. / (1. + max(c.r, max(c.g, c.b)) * .25); }
void main() {
  gas = uGas > 0. ? texture(tGas, inside(vUv, uUseHalf)) : vec4(0.);
  vec3 a = take(vec2(-1., -1.)), b = take(vec2(1., -1.)), c = take(vec2(-1., 1.)), d = take(vec2(1., 1.)), e = take(vec2(0.));
  float wa = w(a), wb = w(b), wc = w(c), wd = w(d), we = w(e) * 2.;
  o = vec4((a * wa + b * wb + c * wc + d * wd + e * we) / (wa + wb + wc + wd + we), 1.);
}`;

export const DOWN = /* glsl */`
uniform sampler2D tMap; uniform vec2 uTexel; uniform vec4 uUse;
vec3 T(float x, float y) { return texture(tMap, min(vUv * uUse.xy + vec2(x, y) * uTexel, uUse.zw)).rgb; }
void main() {
  vec3 c = T(0., 0.) * .125 + (T(-1., -1.) + T(1., -1.) + T(-1., 1.) + T(1., 1.)) * .125;
  c += (T(-2., 0.) + T(2., 0.) + T(0., -2.) + T(0., 2.)) * .0625 + (T(-2., -2.) + T(2., -2.) + T(-2., 2.) + T(2., 2.)) * .03125;
  o = vec4(c, 1.);
}`;

export const UP = /* glsl */`
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uGain; uniform vec4 uUse;
vec3 T(float x, float y) { return texture(tMap, min(vUv * uUse.xy + vec2(x, y) * uTexel, uUse.zw)).rgb; }
void main() {
  vec3 c = T(0., 0.) * 4. + (T(-1., 0.) + T(1., 0.) + T(0., -1.) + T(0., 1.)) * 2. + T(-1., -1.) + T(1., -1.) + T(-1., 1.) + T(1., 1.);
  o = vec4(c * uGain / 16., 1.);
}`;

/** Runs three times per frame: counts how much of the sun disc the scene leaves free. */
export const FINAL_VERT = /* glsl */`
uniform sampler2D tDepth;
uniform vec4 uSun;      // screen position 0..1, visibility, aspect
uniform vec4 uUse;
out vec2 vUv;
flat out float vSun;
void main() {
  vUv = position.xy * .5 + .5;
  gl_Position = vec4(position.xy, 0., 1.);
  float open = 0.;
  if (uSun.z > .001) {
    for (int i = 0; i < 24; i++) {
      float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 24.) * .0085;
      vec2 uv = clamp(uSun.xy + vec2(cos(a) / uSun.w, sin(a)) * r, .001, .999);
      open += step(.9999999, textureLod(tDepth, uv * uUse.xy, 0.).r);
    }
  }
  vSun = open / 24. * uSun.z;
}`;

export const FINAL = LINEAR + USE + /* glsl */`
uniform sampler2D tScene, tBloom, tAo, tGas, tHalf;
uniform vec4 uSun;
uniform vec3 uSunColor;
uniform vec4 uMix;      // exposure, bloom strength, ambient occlusion strength, time
uniform float uHurt;
uniform vec2 uFull, uHalf;       // the scene in pixels, and half of it
uniform vec4 uUse, uUseHalf;
uniform float uSharp, uGas;      // 1: the scene is smaller than the screen; 1: there is gas
flat in float vSun;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }

/** Weights for the four half-resolution texels around this pixel, by distance and by likeness of depth. Order 01, 11, 10, 00. */
vec4 four(sampler2D t, ivec2 q) { return vec4(texelFetch(t, q + ivec2(0, 1), 0).r, texelFetch(t, q + 1, 0).r, texelFetch(t, q + ivec2(1, 0), 0).r, texelFetch(t, q, 0).r); }
vec4 likeness(out ivec2 at, out float torn) {
  vec2 s = vUv * uFull;
  float z = min(lin(texelFetch(tDepth, ivec2(s), 0).r), 5e4);
  vec2 p = s * .5 - .25 + .001, f = fract(p);                                        // half texel i holds full pixel 2i
  at = min(ivec2(p), ivec2(uHalf) - 2);
  vec4 near = min(four(tHalf, at), 5e4);
  vec4 dz = abs(near - z) / (.012 * z + .04);
  vec4 w = vec4((1. - f.x) * f.y, f.x * f.y, f.x * (1. - f.y), (1. - f.x) * (1. - f.y)) + .003;
  torn = max(max(dz.x, dz.y), max(dz.z, dz.w));
  w /= 1. + dz * dz * 6.;
  return w / dot(w, vec4(1.));
}

float top(vec3 c) { return max(c.r, max(c.g, c.b)); }
/** Light squeezed into 0..1, so that one glaring pixel does not outweigh its whole neighbourhood when pixels are blended. */
vec3 squeezed(vec2 p) { vec3 c = clamp(texture(tScene, min(p / uFull * uUse.xy, uUse.zw)).rgb * uMix.x, 0., 2000.); return c / (1. + top(c)); }
vec3 released(vec3 c) { return c / max(1. - top(c), 4e-4); }

#ifdef SMOOTH
/** Blends along edges: stands in for multisampling and hides the steps of the smaller picture at the same time. */
vec3 picture() {
  vec2 s = vUv * uFull;
  const vec3 Y = vec3(.35, .5, .15);
  vec3 m = squeezed(s);
  float a = sqrt(dot(squeezed(s + vec2(-.75, -.75)), Y)), b = sqrt(dot(squeezed(s + vec2(.75, -.75)), Y)), c = sqrt(dot(squeezed(s + vec2(-.75, .75)), Y)), d = sqrt(dot(squeezed(s + vec2(.75, .75)), Y)), e = sqrt(dot(m, Y));
  float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
  if (hi - lo < max(.03, hi * .10)) return released(m);
  vec2 dir = vec2(c + d - a - b, a + c - b - d);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + max((a + b + c + d) * .03, .008)), -7., 7.);
  vec3 near = .5 * (squeezed(s - dir * .1667) + squeezed(s + dir * .1667)), wide = near * .5 + .25 * (squeezed(s - dir * .5) + squeezed(s + dir * .5));
  float l = sqrt(dot(wide, Y));
  return released(l < lo || l > hi ? near : wide);
}
#else
/** The scene at this pixel of the screen; a smaller picture is scaled up with a Catmull-Rom filter that may not overshoot. */
vec3 picture() {
  if (uSharp < .5) return clamp(texelFetch(tScene, ivec2(gl_FragCoord.xy), 0).rgb, 0., 2000.) * uMix.x;
  vec2 s = vUv * uFull, c = floor(s - .5) + .5, f = s - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), wm = w1 + w2, m = c + w2 / wm;
  vec3 a = squeezed(m), b = squeezed(vec2(m.x, c.y - 1.)), d = squeezed(vec2(c.x - 1., m.y)), e = squeezed(vec2(c.x + 2., m.y)), g = squeezed(vec2(m.x, c.y + 2.));
  float wa = wm.x * wm.y, wb = wm.x * w0.y, wd = w0.x * wm.y, we = w3.x * wm.y, wg = wm.x * w3.y;
  vec3 r = (a * wa + b * wb + d * wd + e * we + g * wg) / (wa + wb + wd + we + wg);
  return released(clamp(r, min(a, min(min(b, d), min(e, g))), max(a, max(max(b, d), max(e, g)))));
}
#endif

/** Film-like curve: firm toe, straight middle, long shoulder. */
vec3 curve(vec3 x) { x *= .74; return clamp(x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14), 0., 1.); }

/**
 * Tone mapping on the brightest channel keeps the hue, so orange stays orange. Only far above white does it bleach,
 * the way film and eyes do. A share of the per-channel result keeps the highlights lively.
 */
vec3 film(vec3 c) {
  float p = max(c.r, max(c.g, c.b));
  if (p < 1e-5) return vec3(0.);
  vec3 ratio = c / p;
  float m = curve(vec3(p)).r;
  float bleach = 1. - 1. / (1. + max(p - 1.5, 0.) * .075);
  vec3 kept = m * pow(max(ratio, 1e-4), vec3(1. - bleach * .94));       // orange, gold, white: never pastel
  vec3 split = curve(c);
  return mix(kept, split, .16);
}

vec3 glare(vec2 uv) {
  if (vSun <= .001) return vec3(0.);
  vec2 d = (uv - uSun.xy) * vec2(uSun.w, 1.);
  float r = length(d);
  float halo = .0011 / (r * r + .0011) * .55 + .020 / (r + .055) * .17;
  halo *= smoothstep(1.6, .0, r);
  float a = atan(d.y, d.x);
  float rays = pow(abs(cos(a * 3. + .35)), 90.) * .8 + pow(abs(cos(a * 7. + 1.1)), 40.) * .22 + pow(.5 + .5 * sin(a * 23. + 2. * sin(a * 5.)), 6.) * .10;
  rays *= .017 / (r + .03) * smoothstep(.55, .02, r);
  float streak = exp(-abs(d.y) * 190.) * exp(-abs(d.x) * 4.6) * .20 + exp(-abs(d.y) * 38.) * exp(-abs(d.x) * 4.2) * .035;
  vec3 c = uSunColor * (halo + rays) + vec3(.42, .62, 1.) * streak;
  // Faint reflections between lens elements, on the line through the centre.
  vec2 axis = (vec2(.5) - uSun.xy) * vec2(uSun.w, 1.);
  vec2 q = (uv - .5) * vec2(uSun.w, 1.);
  float edge = smoothstep(1.2, .3, length(axis));
  vec3 g = vec3(0.);
  float g1 = length(q - axis * .42), g2 = length(q - axis * .86), g3 = length(q + axis * .38), g4 = length(q - axis * 1.55);
  g += vec3(.45, .75, 1.) * smoothstep(.050, .044, g1) * (.35 + g1 * 9.) * .010;
  g += vec3(1., .72, .40) * smoothstep(.022, .018, g2) * .016;
  g += vec3(.5, 1., .8) * smoothstep(.016, .012, g3) * .012;
  g += vec3(.75, .60, 1.) * smoothstep(.13, .12, g4) * (.15 + g4 * 5.) * .006;
  return (c + g * edge) * vSun;
}

void main() {
  vec3 c = picture();
  #ifndef USE_AO
  if (uGas > 0.)
  #endif
  {
    ivec2 at; float torn;
    vec4 w = likeness(at, torn);
    #ifdef USE_AO
      float ao = dot(w, four(tAo, at));
      c *= mix(1., ao, uMix.z * mix(1., .30, smoothstep(.12, .85, top(c))));
    #endif
    if (uGas > 0.) {
      vec4 gas;
      if (torn < 3.) {
        vec2 h = .5 / vec2(textureSize(tGas, 0)), g = vUv * uUseHalf.xy, last = uUseHalf.zw;
        gas = .25 * (texture(tGas, min(g - h, last)) + texture(tGas, min(g + h, last)) + texture(tGas, min(g + vec2(h.x, -h.y), last)) + texture(tGas, min(g + vec2(-h.x, h.y), last)));
      }
      else gas = texelFetch(tGas, at + ivec2(0, 1), 0) * w.x + texelFetch(tGas, at + 1, 0) * w.y + texelFetch(tGas, at + ivec2(1, 0), 0) * w.z + texelFetch(tGas, at, 0) * w.w;
      c = c * (1. - min(gas.a, 1.)) + max(gas.rgb, 0.) * uMix.x;
    }
  }
  c += texture(tBloom, inside(vUv, uUseHalf)).rgb * uMix.y;
  c += glare(vUv);
  vec2 v = (vUv - .5) * vec2(uSun.w * .62, 1.);
  float vig = dot(v, v);
  c *= 1. - .42 * smoothstep(.10, .75, vig);
  c = film(c);
  if (uHurt > .001) {
    float e = smoothstep(.13, .62, vig) * uHurt;
    float beat = .72 + .28 * sin(uMix.w * 7.5);
    c = mix(c, c * vec3(1., .45, .40) + vec3(.075, .003, .002) * e, e * beat * .7);
  }
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c));
  float n = hash(gl_FragCoord.xy + fract(uMix.w * 7.31) * 913.) + hash(gl_FragCoord.yx + fract(uMix.w * 3.17) * 517.) - 1.;
  float lum = dot(c, vec3(.3, .6, .1));
  c += n * (.006 + .016 * lum * (1. - lum) * 2.);
  o = vec4(c, 1.);
}`;
