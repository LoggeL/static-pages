import * as THREE from 'three';
import { rng, clamp, smooth, norm } from '../../math.js';
import { across, boulders } from './hazards.js';

/** Rock shapes, collidable bodies with level of detail, small analytic rocks and break-up fragments. */

// ---- shape generation (CPU) ----
export function cubeSphere(n) {
  const pos = [], idx = [], map = new Map();
  const vert = (x, y, z) => {
    const k = `${Math.round(x * n)},${Math.round(y * n)},${Math.round(z * n)}`; let i = map.get(k);
    if (i === undefined) { i = pos.length / 3; map.set(k, i); const a = [Math.tan(x * 0.7854), Math.tan(y * 0.7854), Math.tan(z * 0.7854)]; const d = norm(a); pos.push(d[0], d[1], d[2]); }
    return i;
  };
  const F = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
  for (const [w, u, v] of F) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const p = (a, b) => { const s = 2 * a / n - 1, t = 2 * b / n - 1; return vert(w[0] + u[0] * s + v[0] * t, w[1] + u[1] * s + v[1] * t, w[2] + u[2] * s + v[2] * t); };
    const a = p(i, j), b = p(i + 1, j), c = p(i + 1, j + 1), d = p(i, j + 1);
    if ((i + j) & 1) idx.push(a, b, c, a, c, d); else idx.push(a, b, d, b, c, d);
  }
  return { dirs: new Float32Array(pos), idx: new Uint32Array(idx) };
}

export function makeNoise(seed) {
  const r = rng(seed), P = new Uint8Array(512), G = new Float32Array(256 * 3);
  for (let i = 0; i < 256; i++) { P[i] = i; const z = r.range(-1, 1), a = r.range(0, 6.2832), s = Math.sqrt(1 - z * z); G.set([s * Math.cos(a), s * Math.sin(a), z], i * 3); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = P[i]; P[i] = P[j]; P[j] = t; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const g = (h, x, y, z) => { const i = P[h] * 3; return G[i] * x + G[i + 1] * y + G[i + 2] * z; };
  return (x, y, z) => {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); x -= X; y -= Y; z -= Z;
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
    const xi = X & 255, yi = Y & 255, zi = Z & 255, A = P[xi] + yi, B = P[xi + 1] + yi, AA = P[A] + zi, AB = P[A + 1] + zi, BA = P[B] + zi, BB = P[B + 1] + zi;
    const l = (a, b, t) => a + (b - a) * t;
    return 1.5 * l(l(l(g(AA, x, y, z), g(BA, x - 1, y, z), u), l(g(AB, x, y - 1, z), g(BB, x - 1, y - 1, z), u), v),
      l(l(g(AA + 1, x, y, z - 1), g(BA + 1, x - 1, y, z - 1), u), l(g(AB + 1, x, y - 1, z - 1), g(BB + 1, x - 1, y - 1, z - 1), u), v), w);
  };
}

/** Returns height(dir) => radius for one body. Planar cuts give broken faces, craters are laid over them oldest first. */
function shapeFunction(seed, { cuts = 7, craters = 34, rough = 1, stretch = 0.35, sharp = 0, edge = 0, near = 0.62 }) {
  const r = rng(seed), n = makeNoise(seed * 31 + 7);
  const ax = [1, 1 - stretch * r.range(0.3, 1), 1 - stretch * r.range(0.5, 1.15)];
  const planes = [], pits = [];
  const dir = () => { const z = r.range(-1, 1), a = r.range(0, 6.2832), s = Math.sqrt(1 - z * z); return [s * Math.cos(a), z, s * Math.sin(a)]; };
  for (let i = 0; i < cuts; i++) planes.push([dir(), r.range(near, near + 0.30)]);
  for (let i = 0; i < craters; i++) { const s = 0.05 + 0.40 * r() ** 3.2; pits.push([dir(), s, r.range(0.55, 1)]); }
  pits.sort((a, b) => b[1] - a[1]);
  const k = edge || 26 - 14 * (1 - sharp);
  return (d) => {
    let [x, y, z] = d;
    const wx = n(x * 1.3 + 5, y * 1.3, z * 1.3), wy = n(x * 1.3, y * 1.3 + 9, z * 1.3), wz = n(x * 1.3, y * 1.3, z * 1.3 + 13);
    // smooth minimum over the ellipsoid and the cutting planes
    const e = 1 / Math.sqrt((x / ax[0]) ** 2 + (y / ax[1]) ** 2 + (z / ax[2]) ** 2);
    let sum = Math.exp(-k * e);
    for (const [p, h] of planes) { const c = x * p[0] + y * p[1] + z * p[2] + 0.10 * (wx * p[1] + wy * p[2] + wz * p[0]); if (c > 0.25) sum += Math.exp(-k * (h / c)); }
    let h = -Math.log(sum) / k;
    h += (edge ? 0.03 : 0.115) * n(x * 1.7 + wx * 0.4, y * 1.7 + wy * 0.4, z * 1.7 + wz * 0.4) * rough;
    let a = (edge ? 0.030 : 0.052) * rough, f = 3.7;
    for (let o = 0; o < 4; o++) { const q = n(x * f + wy, y * f + wz, z * f + wx + o * 7); h += a * (o === 1 || sharp ? (0.42 - Math.abs(q)) * 1.25 : q); a *= 0.5; f *= 2.13; }
    let floor = 0;
    for (const [c, s, depth] of pits) {
      const cd = x * c[0] + y * c[1] + z * c[2]; if (cd < 0.4) continue;
      const t = Math.sqrt(Math.max(0, 2 - 2 * cd)) / s * (1 + 0.16 * wx + 0.10 * wy); if (t > 1.9) continue;
      const D = 0.24 * s * depth;
      if (t < 1) { const bowl = -D * (1 - t * t) + D * 0.26 * smooth(0.6, 1, t); h = h * 1 + bowl; floor = Math.max(floor, (1 - t) * 0.9); } else h += D * 0.26 * Math.exp(-(t - 1) * 4.2);
    }
    return [Math.max(0.25, h), floor];
  };
}

const LEVELS = [44, 18, 7];
let spheres = null;
/** One shape as geometries of falling detail. The normals of every level come from the full height function, so shading survives the reduction. */
function buildShape(seed, options, levels = LEVELS) {
  spheres ||= new Map();
  const f = shapeFunction(seed, options); let max = 0, scale = 1;
  return levels.map((n, li) => {
    if (!spheres.has(n)) spheres.set(n, cubeSphere(n));
    const { dirs, idx } = spheres.get(n), N = dirs.length / 3, pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), cav = new Float32Array(N), rad = new Float32Array(N);
    for (let i = 0; i < N; i++) { const d = [dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2]], [h, c] = f(d); rad[i] = h; cav[i] = c; if (li === 0) max = Math.max(max, h); }
    if (li === 0) scale = 1.12 / max;   // the collision radius r sits a little inside the highest peaks
    for (let i = 0; i < N * 3; i++) pos[i] = dirs[i] * rad[(i / 3) | 0] * scale;
    if (li === 0) {
      for (let t = 0; t < idx.length; t += 3) {
        const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
        const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
        for (const k of [a, b, c]) { nor[k] += x; nor[k + 1] += y; nor[k + 2] += z; }
      }
    } else {
      const e = 0.035;
      for (let i = 0; i < N; i++) {
        const d = [dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2]], u = norm(Math.abs(d[1]) < 0.9 ? [d[2], 0, -d[0]] : [0, d[2], -d[1]]), w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]];
        const h = rad[i], hu = (f(norm([d[0] + u[0] * e, d[1] + u[1] * e, d[2] + u[2] * e]))[0] - h) / e, hw = (f(norm([d[0] + w[0] * e, d[1] + w[1] * e, d[2] + w[2] * e]))[0] - h) / e;
        for (let c = 0; c < 3; c++) nor[i * 3 + c] = d[c] * h - u[c] * hu - w[c] * hw;
      }
    }
    for (let i = 0; i < N; i++) { const l = Math.hypot(nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]) || 1; nor[i * 3] /= l; nor[i * 3 + 1] /= l; nor[i * 3 + 2] /= l; }
    // cavity: how far a vertex lies below its neighbours' mean
    if (li === 0) {
      const sum = new Float32Array(N), cnt = new Uint8Array(N);
      for (let t = 0; t < idx.length; t += 3) for (let e = 0; e < 3; e++) { const a = idx[t + e], b = idx[t + (e + 1) % 3]; sum[a] += rad[b]; cnt[a]++; }
      for (let i = 0; i < N; i++) cav[i] = clamp(cav[i] * 0.6 + (sum[i] / cnt[i] - rad[i]) * 26, -0.6, 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('cavity', new THREE.BufferAttribute(cav, 1));
    g.setIndex(new THREE.BufferAttribute(N < 65536 ? new Uint16Array(idx) : idx, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.2);
    return g;
  });
}

// ---- look ----
/** Colours are linear albedo; mix is driven by the height of the relief texture and slow mottling. */
export const KINDS = {
  rock: { a: [0.205, 0.180, 0.155], b: [0.085, 0.074, 0.066], c: [0.30, 0.255, 0.205], rough: 0.96, ice: 0 },
  ice: { a: [0.60, 0.64, 0.67], b: [0.25, 0.27, 0.29], c: [0.80, 0.83, 0.85], rough: 0.55, ice: 1 },
  dark: { a: [0.135, 0.118, 0.108], b: [0.050, 0.044, 0.043], c: [0.225, 0.185, 0.150], rough: 0.93, ice: 0 },
  frost: { a: [0.58, 0.67, 0.74], b: [0.17, 0.21, 0.25], c: [0.84, 0.91, 0.95], rough: 0.40, ice: 1 },
  slag: { a: [0.118, 0.100, 0.096], b: [0.036, 0.031, 0.032], c: [0.20, 0.155, 0.13], rough: 0.88, ice: 0 },
  crust: { a: [0.150, 0.105, 0.085], b: [0.050, 0.038, 0.036], c: [0.24, 0.17, 0.125], rough: 0.95, ice: 0 },
};

export const RELIEF = /* glsl */`
uniform sampler3D uRock; uniform sampler3D uNoise;
/* perturbs an object-space normal with three octave groups; p in metres, r the body radius */
vec3 rockRelief(vec3 p, vec3 n, float r, float seed, out float height, out float mottle){
  float t0 = r*1.35, t1 = clamp(r*0.42, 1.2, 46.0), t2 = clamp(r*0.09, 0.5, 7.5);
  vec4 a = texture(uRock, p/t0 + seed), b = texture(uRock, p.zxy/t1 + seed*1.7), c = texture(uRock, p.yzx/t2 + seed*2.3);
  vec3 g = a.xyz*0.16 + b.yzx*0.15 + c.zxy*0.13;
  height = a.w*0.55 + b.w*0.35 + c.w*0.22;
  mottle = texture(uNoise, p/(r*2.6) + seed*0.7).g + 0.5*texture(uNoise, p/(r*0.5) + seed).a;
  g -= n*dot(g,n);
  return normalize(n - g*0.62);
}`;

/**
 * Turns a MeshStandardMaterial into the rock material. `head` declares and `body` fills objectNormal/transformed for custom vertex motion;
 * without it the usual instance matrix applies. Needs per-instance: vec4 iLook (seed, tint, heat, radius).
 */
function rockMaterial(shared, look, { head = '', normal = '', position = '', glow = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: look.rough, metalness: 0 });
  const U = { ...shared, uA: { value: new THREE.Vector3(...look.a) }, uB: { value: new THREE.Vector3(...look.b) }, uC: { value: new THREE.Vector3(...look.c) }, uIce: { value: look.ice } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute float cavity; attribute vec4 iLook; varying vec3 vObj, vObjN; varying float vCav; flat varying vec4 vLook; flat varying mat3 vO2V;\n${head}`)
      .replace('#include <beginnormal_vertex>', normal ? `#include <beginnormal_vertex>\n${normal}` : `#include <beginnormal_vertex>
vLook = iLook; vCav = cavity; vObj = position*iLook.w; vObjN = normal; vO2V = mat3(modelViewMatrix)*mat3(instanceMatrix)/iLook.w;`)
      .replace('#include <begin_vertex>', position || '#include <begin_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uA, uB, uC; uniform float uIce; varying vec3 vObj, vObjN; varying float vCav; flat varying vec4 vLook; flat varying mat3 vO2V;\n${RELIEF}
float gHeight, gMottle; vec3 gN;`)
      .replace('#include <map_fragment>', `gN = rockRelief(vObj, normalize(vObjN), vLook.w, vLook.x, gHeight, gMottle);
  { float k = smoothstep(-0.32,0.42,gHeight+gMottle*0.5-vCav*0.22); vec3 al = mix(uB,uA,k); al = mix(al,uC,smoothstep(0.10,0.55,gMottle+gHeight*0.35-vCav*0.3)*0.65);
    al *= vLook.y*(1.0+0.35*gHeight)*clamp(1.0-0.30*vCav,0.55,1.25);
    al = mix(al, al*vec3(0.72,0.90,1.06), uIce*smoothstep(0.05,-0.45,gHeight)*0.7);
    diffuseColor.rgb = max(al,0.004); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness + 0.35*uIce*gMottle + uIce*0.4*gHeight, 0.25, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(vO2V*gN);')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = mix(0.25, 1.0, uIce);')
      .replace('#include <aomap_fragment>', `{ float ao = clamp(1.0 - 0.55*max(vCav,0.0) + 0.5*min(gHeight,0.0), 0.25, 1.0); reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao*0.7; }
  if (uIce > 0.5) { /* light bleeding through thin ice on the shaded side */ vec3 V = normalize(vViewPosition); float rim = pow(1.0-abs(dot(normal,V)),2.5);
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.directDiffuse += diffuseColor.rgb*vec3(0.55,0.80,1.0)*directionalLights[0].color*(0.012+0.05*rim*pow(max(dot(-V,directionalLights[0].direction),0.0),3.0));
  #endif
  }`)
      .replace('#include <emissivemap_fragment>', glow ? `{ float hot = vLook.z; if (hot > 0.0) { float crackle = smoothstep(0.02,-0.34,gHeight)*hot; totalEmissiveRadiance += mix(vec3(1.0,0.14,0.02),vec3(1.0,0.55,0.18),crackle)*crackle*crackle*7.0; } }` : '');
  };
  const key = `hb-rock-${glow}-${head}-${normal}-${position}`; m.customProgramCacheKey = () => key;
  return m;
}

/** Shape of variant k of a kind. */
const shapeOf = (kind, k) => kind === 'frost' ? { cuts: 11 + k * 2, craters: 0, rough: 0.75, stretch: 0.55, sharp: 1, edge: 120, near: 0.36 } : kind === 'ice' ? { cuts: 13, craters: 12, rough: 0.8, stretch: 0.5, sharp: 1 }
  : k === 3 ? { cuts: 15, craters: 9, rough: 1.15, stretch: 0.55, sharp: 1 } : { cuts: 5 + k * 2, craters: 44 - k * 9, rough: 0.85 + k * 0.12, stretch: 0.32 + k * 0.1 };

const MAX = 640;
const _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** Collidable bodies. The array is plain data for the simulation; meshes only mirror it. */
export class AsteroidField {
  constructor({ shared, quality, kinds, seed, glow = false }) {
    this.list = []; this.rand = rng(seed); this.eye = new THREE.Vector3(); this.group = new THREE.Group(); this.kinds = kinds; this.quality = quality;
    const levels = quality === 0 ? [30, 14, 6] : LEVELS; this.sets = {}; this.geos = [];
    for (const kind of kinds) {
      const mat = rockMaterial(shared, KINDS[kind], { glow });
      const variants = [];
      for (let k = 0; k < 4; k++) {
        const geos = buildShape(seed * 13 + k * 101 + kind.length * 7, shapeOf(kind, k), levels);
        variants.push(geos.map((g) => {
          this.geos.push(g); const look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); look.setUsage(THREE.DynamicDrawUsage);
          g.setAttribute('iLook', look);
          const mesh = new THREE.InstancedMesh(g, mat, MAX); mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.matrixAutoUpdate = false;
          this.group.add(mesh); return mesh;
        }));
      }
      this.sets[kind] = { mat, variants };
    }
  }

  add(pos, r, kind, { vel, spin, heat = 0 } = {}) {
    const f = this.rand, a = {
      pos: pos.clone(), vel: vel ? vel.clone() : new THREE.Vector3(), r, hp: r * r * 0.9, alive: true, quat: new THREE.Quaternion(f.range(-1, 1), f.range(-1, 1), f.range(-1, 1), f.range(-1, 1)).normalize(),
      heat, spin: spin ? spin.clone() : new THREE.Vector3(f.range(-1, 1), f.range(-1, 1), f.range(-1, 1)).multiplyScalar(0.05 * Math.min(1.6, 60 / (r + 20))), kind,
      shape: f.int(0, 3), look: [f.range(0, 1), f.range(0.78, 1.2), heat],
    };
    this.list.push(a); return this.list.length - 1;
  }

  /** Volume is shared among the pieces and 25 % of it goes to dust. */
  break(i) {
    const a = this.list[i], f = this.rand; if (!a || !a.alive) return [];
    a.alive = false; a.hp = 0;
    if (a.r < 19 || this.list.length > MAX - 8) return [];
    const n = a.r > 60 ? f.int(4, 6) : f.int(3, 4), w = []; let sum = 0;
    for (let k = 0; k < n; k++) { const x = f.range(0.55, 1.3); w.push(x); sum += x; }
    const out = [], off = f.range(0, 6.28);
    for (let k = 0; k < n; k++) {
      const r = Math.max(12, a.r * Math.cbrt(0.75 * w[k] / sum));
      const z = 1 - 2 * (k + 0.5) / n, t = off + k * 2.39996, s = Math.sqrt(1 - z * z);
      _v.set(Math.cos(t) * s, z, Math.sin(t) * s); _w.crossVectors(a.spin, _v).multiplyScalar(a.r * 0.6).add(a.vel).addScaledVector(_v, f.range(2, 6) + 60 / (r + 6));
      out.push(this.add(_v.clone().multiplyScalar(a.r * 0.62).add(a.pos), r, a.kind, { vel: _w, heat: a.look[2], spin: new THREE.Vector3(f.range(-1, 1), f.range(-1, 1), f.range(-1, 1)).multiplyScalar(0.3 * Math.min(1.5, 30 / r)) }));
    }
    return out;
  }

  sync() {
    for (const k of this.kinds) for (const v of this.sets[k].variants) for (const m of v) m.count = 0;
    const e = this.eye, near = this.quality === 0 ? 7 : 11, far = this.quality === 0 ? 26 : 42;
    for (const a of this.list) {
      if (!a.alive) continue;
      const d = a.pos.distanceTo(e) / a.r, m = this.sets[a.kind].variants[a.shape][d < near ? 0 : d < far ? 1 : 2];
      m.instanceMatrix.array.set(_m.compose(a.pos, a.quat, _s.setScalar(a.r)).elements, m.count * 16);
      const L = m.geometry.attributes.iLook.array, o = m.count * 4; L[o] = a.look[0]; L[o + 1] = a.look[1]; L[o + 2] = a.look[2]; L[o + 3] = a.r;
      m.count++;
    }
    for (const k of this.kinds) for (const v of this.sets[k].variants) for (const m of v) {
      m.visible = m.count > 0; if (!m.count) continue;
      const L = m.geometry.attributes.iLook;
      m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, m.count * 16); m.instanceMatrix.needsUpdate = true;
      L.clearUpdateRanges(); L.addUpdateRange(0, m.count * 4); L.needsUpdate = true;
    }
  }

  dispose() { for (const k of this.kinds) { this.sets[k].mat.dispose(); for (const v of this.sets[k].variants) for (const m of v) m.dispose(); } for (const g of this.geos) g.dispose(); }
}

export const AVOID = 8;
/** Small bodies step aside for ships: capsules given as centre + half axis, radius in w. */
export const AVOID_GLSL = /* glsl */`
uniform vec4 uAvoidA[${AVOID}]; uniform vec4 uAvoidB[${AVOID}]; uniform int uAvoidN;
vec3 avoid(vec3 p, float r){
  for (int i=0;i<uAvoidN;i++){ vec3 a = uAvoidA[i].xyz, h = uAvoidB[i].xyz; float R = uAvoidA[i].w+r; vec3 d = p-a; float t = clamp(dot(d,h)/max(dot(h,h),1e-3),-1.0,1.0); vec3 c = d-h*t; float l = length(c);
    if (l < R*2.0) p += c/max(l,1e-3)*(R*2.0-l)*0.5; }
  return p;
}`;

const ROT_GLSL = /* glsl */`
mat3 axisRot(vec3 a, float t){ float c=cos(t), s=sin(t), k=1.0-c; return mat3(k*a.x*a.x+c,k*a.x*a.y+s*a.z,k*a.x*a.z-s*a.y, k*a.x*a.y-s*a.z,k*a.y*a.y+c,k*a.y*a.z+s*a.x, k*a.x*a.z+s*a.y,k*a.y*a.z-s*a.x,k*a.z*a.z+c); }`;

/** Vertex code for bodies that tumble inside a box which wraps around the camera; level pins them to a flat layer instead. */
export function wrapMotion(level) {
  return {
    head: `attribute vec4 iPos; attribute vec4 iSpin; uniform vec3 uEye, uBox, uFlow; uniform float uTime; uniform vec2 uLevel; ${ROT_GLSL}${AVOID_GLSL} mat3 gR; vec3 gP; float gS;`,
    normal: `{ vec3 q = iPos.xyz*uBox + uFlow*uTime*(0.6+0.8*iLook.x); vec3 e = uEye; vec3 c = mod(q-e+uBox*0.5,uBox)-uBox*0.5+e; ${level ? 'c.y = iPos.y*uLevel.x + uLevel.y;' : ''}
  vec3 ed = abs(c-e)/(uBox*0.5); float fade = smoothstep(1.0,0.86,max(ed.x,${level ? 'ed.z' : 'max(ed.y,ed.z)'}));
  gS = iPos.w*fade; gP = avoid(c, iPos.w); gR = axisRot(iSpin.xyz, iLook.x*40.0 + uTime*iSpin.w); objectNormal = gR*normal; }`,
    position: 'vec3 transformed = gR*position*gS + gP;',
  };
}

/** The boulders of a stream hazard, placed by the same formula as boulder() in hazards.js. on(n) picks the lane, at(age) moves them, kill(i) removes one. */
export function createConvoy({ shared, h, kind, quality, seed = 71 }) {
  const t = boulders(h), r = rng(seed), U = { uPos: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3(1, 0, 0) }, uU: { value: new THREE.Vector3() }, uW: { value: new THREE.Vector3() }, uHead: { value: -1e6 }, uReach: { value: h.reach } }, group = new THREE.Group(), geos = [], live = [];
  const mat = rockMaterial(shared, KINDS[kind], { head: `attribute vec4 iPos, iSpin; attribute float iLive; uniform vec3 uPos, uDir, uU, uW; uniform float uHead, uReach, uTime; ${ROT_GLSL} mat3 gR; vec3 gP; float gS;`,
    normal: `{ float s = uHead-iPos.z; gS = iPos.w*iLive*smoothstep(-uReach-2100.0,-uReach-1500.0,s)*smoothstep(uReach+1500.0,uReach+700.0,s); gP = uPos+uDir*s+uU*iPos.x+uW*iPos.y; gR = axisRot(iSpin.xyz,iLook.x*40.0+uTime*iSpin.w); objectNormal = gR*normal; }
vLook = iLook; vCav = cavity; vObj = position*iPos.w; vObjN = normal; vO2V = mat3(modelViewMatrix)*gR;`, position: 'vec3 transformed = gR*position*gS + gP;' });
  const base = mat.onBeforeCompile; mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); base(s); };
  for (let k = 0; k < 4; k++) {
    const geo = buildShape(seed * 5 + k * 31, shapeOf(kind, k), [[14, 20, 26][quality]])[0], ids = []; for (let i = k; i < h.count; i += 4) ids.push(i);
    const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const a of ['position', 'normal', 'cavity']) g.setAttribute(a, geo.attributes[a]); const p = [], s = [], l = [], on = new THREE.InstancedBufferAttribute(new Float32Array(ids.length).fill(1), 1);
    ids.forEach((i, j) => { p.push(...t.subarray(i * 4, i * 4 + 4)); const z = r.range(-1, 1), a = r.range(0, 6.2832), q = Math.sqrt(1 - z * z); s.push(q * Math.cos(a), z, q * Math.sin(a), r.range(0.3, 1.4)); l.push(r(), r.range(0.8, 1.2), 0, t[i * 4 + 3]); live[i] = [on, j]; });
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(p), 4)); g.setAttribute('iSpin', new THREE.InstancedBufferAttribute(new Float32Array(s), 4)); g.setAttribute('iLook', new THREE.InstancedBufferAttribute(new Float32Array(l), 4)); g.setAttribute('iLive', on); g.instanceCount = ids.length; geos.push(g);
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  group.visible = false; const u = {}, w = {};
  return { group, uniforms: U,
    on(n) { const l = h.lanes[n % h.lanes.length]; U.uPos.value.copy(l.pos); U.uDir.value.copy(l.dir); across(l.dir, u, w); U.uU.value.copy(u); U.uW.value.copy(w); for (const [a, j] of live) { a.setX(j, 1); a.needsUpdate = true; } },
    at(age) { group.visible = age > -h.warn - 1 && age < h.lasts; U.uHead.value = h.speed * age - h.reach; }, kill(i) { const x = live[i]; if (x) { x[0].setX(x[1], 0); x[0].needsUpdate = true; } },
    dispose() { mat.dispose(); for (const g of geos) g.dispose(); } };
}

/** Thousands of small rocks in a box that follows the camera. Position and tumbling are computed in the vertex shader. */
export function createSmallRocks({ shared, kind, count, box, sizes, seed, glow = 0, detail = [5, 3], level = null, power = 2.4, flow = [0, 0, 0] }) {
  const r = rng(seed), group = new THREE.Group(), geos = [];
  const w = wrapMotion(level), mat = rockMaterial(shared, KINDS[kind], { ...w, glow: glow > 0, normal: `${w.normal}
vLook = iLook; vCav = cavity; vObj = position*iPos.w; vObjN = normal; vO2V = mat3(modelViewMatrix)*gR;` });
  const base = mat.onBeforeCompile, U = { uBox: { value: new THREE.Vector3(...box) }, uLevel: { value: new THREE.Vector2(...(level || [0, 0])) }, uFlow: { value: new THREE.Vector3(...flow) } };
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); base(s); };
  const parts = [[0, 1, 0.03, detail[0]], [1, 2, 0.17, detail[1]], [2, 3, 0.80, Math.max(2, detail[1] - 1)]];   // few large ones carry the finer mesh
  parts.forEach(([shape, , share, n], pi) => {
    for (let v = 0; v < 2; v++) {
      const geo = buildShape(seed * 7 + shape * 3 + v, kind === 'frost' ? { cuts: 11, craters: 0, rough: 0.5, stretch: 0.7, sharp: 1, edge: 60, near: 0.38 } : { cuts: 13, craters: kind === 'ice' ? 0 : 5, rough: 1.2, stretch: 0.6, sharp: 1 }, [n])[0], N = Math.max(1, Math.round(count * share / 2));
      const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k of ['position', 'normal', 'cavity']) g.setAttribute(k, geo.attributes[k]);
      const p = new Float32Array(N * 4), s = new Float32Array(N * 4), l = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) {
        const u = pi === 0 ? 1 - 0.03 * r() : pi === 1 ? 0.97 - 0.17 * r() : 0.80 * r(), size = sizes[0] * (1 - u * (1 - (sizes[0] / sizes[1]) ** power)) ** (-1 / power);
        p.set([r(), level ? r.range(-1, 1) * r.range(0.2, 1) : r(), r(), size], i * 4);
        const z = r.range(-1, 1), a = r.range(0, 6.2832), q = Math.sqrt(1 - z * z); s.set([q * Math.cos(a), z, q * Math.sin(a), r.range(0.05, 0.9) / (0.6 + size * 0.25)], i * 4);
        l.set([r(), r.range(0.7, 1.25), r() < glow ? r.range(0.5, 1) : 0, size], i * 4);
      }
      g.setAttribute('iPos', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('iSpin', new THREE.InstancedBufferAttribute(s, 4)); g.setAttribute('iLook', new THREE.InstancedBufferAttribute(l, 4));
      g.instanceCount = N; geos.push(g);
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
    }
  });
  return { group, dispose() { mat.dispose(); for (const g of geos) g.dispose(); } };
}

/** Rubble thrown out when a large body breaks: ring buffer, straight-line motion from the birth time. */
export function createRubble({ shared, kind, seed, count = 360 }) {
  const r = rng(seed), geo = buildShape(seed + 5, { cuts: 14, craters: 0, rough: 1.2, stretch: 0.6, sharp: 1 }, [4])[0];
  const g = new THREE.InstancedBufferGeometry(); g.index = geo.index; for (const k of ['position', 'normal', 'cavity']) g.setAttribute(k, geo.attributes[k]);
  const attr = (n, name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
  const P = attr(4, 'iPos'), V = attr(4, 'iVel'), S = attr(4, 'iSpin'), L = attr(4, 'iLook');
  for (let i = 0; i < count; i++) V.array[i * 4 + 3] = -1e9;
  g.instanceCount = 0;
  const mat = rockMaterial(shared, KINDS[kind], {
    head: `attribute vec4 iPos; attribute vec4 iVel; attribute vec4 iSpin; uniform float uTime; ${ROT_GLSL} mat3 gR; vec3 gP; float gS;`,
    normal: `{ float age = uTime-iVel.w; gS = iPos.w*step(0.0,age)*smoothstep(90.0,60.0,age); gP = iPos.xyz+iVel.xyz*age; gR = axisRot(iSpin.xyz, iLook.x*40.0+age*iSpin.w); objectNormal = gR*normal; }
vLook = iLook; vCav = cavity; vObj = position*iPos.w; vObjN = normal; vO2V = mat3(modelViewMatrix)*gR;`,
    position: 'vec3 transformed = gR*position*gS + gP;',
  });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.visible = false; mesh.matrixAutoUpdate = false;
  let next = 0;
  return {
    mesh,
    burst(a, time) {
      const n = Math.min(70, Math.round(20 + a.r * 0.6)); mesh.visible = true;
      for (let k = 0; k < n; k++) {
        const z = r.range(-1, 1), t = r.range(0, 6.2832), q = Math.sqrt(1 - z * z), d = [q * Math.cos(t), z, q * Math.sin(t)], rr = a.r * r.range(0.2, 0.9), size = a.r * 0.022 * (1 - 0.93 * r()) ** -0.55, sp = r.range(3, 14) + 30 * r() ** 4;
        const i = next; next = (next + 1) % count; g.instanceCount = Math.max(g.instanceCount, i + 1);
        P.array.set([a.pos.x + d[0] * rr, a.pos.y + d[1] * rr, a.pos.z + d[2] * rr, size], i * 4);
        V.array.set([a.vel.x + d[0] * sp, a.vel.y + d[1] * sp, a.vel.z + d[2] * sp, time], i * 4);
        S.array.set([d[1], d[2], d[0], r.range(0.3, 3)], i * 4); L.array.set([r(), r.range(0.8, 1.2), 0, size], i * 4);
      }
      P.needsUpdate = V.needsUpdate = S.needsUpdate = L.needsUpdate = true;
    },
    dispose() { mat.dispose(); g.dispose(); },
  };
}
