import * as THREE from 'three';
import { frame } from './shared.js';

/**
 * Two textures, rendered once on the GPU at start-up:
 *  - a tileable 64^3 noise volume (r: smooth fbm, g: ridged filaments, b: second fbm, a: fine billows)
 *  - a 4x4 atlas of ray-marched gas puffs (r: optical depth, gb: surface normal, a: hot filaments)
 *    rows 0 and 1 dense turbulent puffs, row 2 jets stretched along +y, row 3 torn wisps.
 */
const VERT = `out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;

const NOISE = /* glsl */`
precision highp float; precision highp int;
in vec2 vUv; layout(location = 0) out vec4 o;
uvec3 pcg(uvec3 v){ v = v * 1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return v; }
vec3 grad(ivec3 p){ return vec3(pcg(uvec3(p + 4096))) / 4294967295. * 2. - 1.; }
float gnoise(vec3 x, int period){
  ivec3 i = ivec3(floor(x)); vec3 f = fract(x); vec3 u = f*f*f*(f*(f*6.-15.)+10.);
  float r[8];
  for (int k = 0; k < 8; k++) { ivec3 c = ivec3(k & 1, (k >> 1) & 1, k >> 2); ivec3 q = i + c; if (period > 0) q = ((q % period) + period) % period; r[k] = dot(grad(q), f - vec3(c)); }
  return mix(mix(mix(r[0], r[1], u.x), mix(r[2], r[3], u.x), u.y), mix(mix(r[4], r[5], u.x), mix(r[6], r[7], u.x), u.y), u.z);
}
`;

const VOLUME = NOISE + /* glsl */`
uniform float uZ;
void main(){
  vec3 p = vec3(vUv, uZ);
  float a = 0., r = 0., b = 0., w = 0.;
  float amp = .5; int per = 4;
  for (int i = 0; i < 4; i++) {
    a += amp * gnoise(p * float(per), per);
    b += amp * gnoise(p * float(per) + float(per) * .5 + .37, per);
    r += amp * (1. - abs(gnoise(p.zxy * float(per * 2), per * 2)) * 2.6);
    w += amp * abs(gnoise(p.yzx * float(per * 2), per * 2)) * 2.4;
    amp *= .5; per *= 2;
  }
  o = clamp(vec4(a * .95 + .5, r * r * 1.15, b * .95 + .5, w), 0., 1.);
}`;

const MARCH = NOISE + /* glsl */`
uniform float uSeed; uniform int uKind;
float fbm(vec3 p, int oct){ float s = 0., a = .5; for (int i = 0; i < 7; i++) { if (i >= oct) break; s += a * gnoise(p, 0); p = p * 2.03 + 11.7; a *= .52; } return s; }
float bill(vec3 p, int oct){ float s = 0., a = .5; for (int i = 0; i < 7; i++) { if (i >= oct) break; s += a * (abs(gnoise(p, 0)) * 2. - .42); p = p * 2.07 + 7.1; a *= .54; } return s; }
float dens(vec3 p, out float hot){
  vec3 q = p + uSeed * 17.31;
  float rim = length(p);
  hot = 0.;
  if (rim > 1.) return 0.;
  if (uKind == 0) {
    vec3 w = vec3(fbm(q * 1.1, 3), fbm(q * 1.1 + 31., 3), fbm(q * 1.1 + 57., 3));
    float d = .76 - rim + 1.0 * bill(q * 1.55 + w * 1.5, 6) + .30 * w.x;
    float ridge = 1. - abs(gnoise(q * 3.1 + w * 3., 0)) * 3.;
    hot = pow(clamp(ridge, 0., 1.), 3.);
    return smoothstep(0., .42, d) * smoothstep(1., .72, rim);
  }
  if (uKind == 1) {
    vec3 s = vec3(2.6, .55, 2.6);
    vec3 w = vec3(fbm(q * vec3(1.6, .7, 1.6), 3), 0., fbm(q * vec3(1.6, .7, 1.6) + 31., 3));
    float f = fbm(q * s + w * 1.6, 6);
    float rx = length(p.xz) / (.46 + .30 * (p.y * .5 + .5));
    float d = .72 - rx + f * 2.0;
    hot = pow(clamp(1. - abs(f) * 5., 0., 1.), 2.);
    float ends = 1. - p.y * p.y; ends = max(ends + f * .9 * abs(p.y), 0.);
    return smoothstep(0., .9, d) * ends * ends * ends * smoothstep(1., .75, abs(p.y)) * smoothstep(1., .7, length(p.xz));
  }
  vec3 w = vec3(fbm(q * 1.3, 4), fbm(q * 1.3 + 31., 4), fbm(q * 1.3 + 57., 4));
  float ridge = 1. - abs(gnoise(q * 1.25 + w * 2.6, 0)) * 3.4;
  float fine = 1. - abs(gnoise(q * 3.3 + w * 4.2, 0)) * 2.4;
  float d = ridge * .75 + fine * .38 - .30 - rim * rim * .60 + 1.5 * fbm(q * 1.05 + 71., 2);
  hot = pow(clamp(fine, 0., 1.), 2.);
  return smoothstep(0., .6, d) * smoothstep(1., .6, rim);
}
void main(){
  vec2 uv = (vUv * 2. - 1.) * 1.04;
  float tau = 0., z = 0., zw = 0., heat = 0., trans = 1.;
  const int N = 44;
  float dt = 2. / float(N);
  for (int i = 0; i < N; i++) {
    float t = 1. - (float(i) + .5) * dt, h;
    float d = dens(vec3(uv, t), h) * dt;
    float a = d * 5.5 * trans;
    z += t * a; zw += a; heat += h * a; trans *= exp(-d * 5.5); tau += d;
  }
  o = vec4(1. - exp(-tau * 2.1), zw > 1e-4 ? z / zw * .5 + .5 : .5, zw, heat);
}`;

const RELIEF = /* glsl */`
precision highp float; in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D tRaw; uniform float uTexel;
vec4 T(float x, float y){ return texture(tRaw, vUv + vec2(x, y) * uTexel); }
float H(vec4 a){ return a.r * .9 + (a.g - .5) * min(a.b * 1.5, 1.) * 1.1; }
void main(){
  vec4 c = T(0., 0.);
  vec2 g = vec2(0.);
  g += vec2(H(T(1.,0.)) - H(T(-1.,0.)), H(T(0.,1.)) - H(T(0.,-1.))) * .10;
  g += vec2(H(T(4.,0.)) - H(T(-4.,0.)), H(T(0.,4.)) - H(T(0.,-4.))) * .07;
  g += vec2(H(T(12.,0.)) - H(T(-12.,0.)), H(T(0.,12.)) - H(T(0.,-12.))) * .055;
  g += vec2(H(T(30.,0.)) - H(T(-30.,0.)), H(T(0.,30.)) - H(T(0.,-30.))) * .030;
  vec2 n = -g / uTexel * (1. / 4.) * .30;
  n /= max(1., length(n) * 1.02);
  o = vec4(c.r, n * .5 + .5, clamp(c.a, 0., 1.));
}`;

let made = null;

export function ensureTextures(renderer, quality = 2) {
  if (made) return made;
  const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), mip = renderer.getActiveMipmapLevel(), auto = renderer.autoClear;
  renderer.autoClear = false;
  const scene = new THREE.Scene(), camera = new THREE.Camera();
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(tri); mesh.frustumCulled = false; scene.add(mesh);
  const make = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending });

  const N = 64;
  const vol = new THREE.WebGL3DRenderTarget(N, N, N, { depthBuffer: false, format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
  vol.texture.wrapS = vol.texture.wrapT = vol.texture.wrapR = THREE.RepeatWrapping;
  mesh.material = make(VOLUME, { uZ: { value: 0 } });
  for (let z = 0; z < N; z++) { mesh.material.uniforms.uZ.value = (z + 0.5) / N; renderer.setRenderTarget(vol, z); renderer.render(scene, camera); }
  mesh.material.dispose();

  const S = quality >= 2 ? 2048 : 1024, tile = S / 4;
  const opts = { depthBuffer: false, format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const raw = new THREE.WebGLRenderTarget(S, S, opts);
  mesh.material = make(MARCH, { uSeed: { value: 0 }, uKind: { value: 0 } });
  for (let i = 0; i < 16; i++) {
    const row = i >> 2;
    raw.viewport.set((i & 3) * tile, row * tile, tile, tile);
    mesh.material.uniforms.uSeed.value = i + 1; mesh.material.uniforms.uKind.value = row < 2 ? 0 : row === 2 ? 1 : 2;
    renderer.setRenderTarget(raw); renderer.render(scene, camera);
  }
  mesh.material.dispose();
  const atlas = new THREE.WebGLRenderTarget(S, S, { ...opts, type: THREE.UnsignedByteType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true });
  atlas.texture.anisotropy = 2;
  mesh.material = make(RELIEF, { tRaw: { value: raw.texture }, uTexel: { value: 1 / S } });
  renderer.setRenderTarget(atlas); renderer.render(scene, camera);
  mesh.material.dispose(); raw.dispose(); tri.dispose();

  renderer.setRenderTarget(target, face, mip); renderer.autoClear = auto;
  made = { atlas: atlas.texture, noise: vol.texture };
  frame.atlas.value = made.atlas; frame.noise.value = made.noise;
  return made;
}
