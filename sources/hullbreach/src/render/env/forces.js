import * as THREE from 'three';
import { rng } from '../../math.js';
import { NOISE } from './glsl.js';
import { AVOID } from './rocks.js';
import { across, airDepth, boulders } from './hazards.js';

/**
 * What one sees of the forces in hazards.js, near the ships: haze, gas banks, clouds, bolts, eruptions, wave fronts. Every effect is one instanced draw call that
 * moves in the vertex shader, takes its geometry from the hazard data and is invisible while nothing happens.
 */
const SOFT = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
const LIGHT = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending };
const v3 = (a) => new THREE.Vector3(...(Array.isArray(a) ? a : [a.x, a.y, a.z])), NONE = 'gl_Position = vec4(2.0,2.0,2.0,1.0);';
const mesh = (g, m, order) => { const x = new THREE.Mesh(g, m); x.frustumCulled = false; x.matrixAutoUpdate = false; x.renderOrder = order; return x; };
const inst = (g, name, list, n) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list), n));
const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
/** Strip along x = 0..1 with y = -1..1. */
const strip = (seg) => { const g = new THREE.InstancedBufferGeometry(), pos = [], idx = []; for (let i = 0; i <= seg; i++) { pos.push(i / seg, -1, 0, i / seg, 1, 0); if (i < seg) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
const pack = (m) => ({ mesh: m, dispose() { m.geometry.dispose(); m.material.dispose(); } });

/** Thin sheets of haze on parallel planes: the edge of an atmosphere, the dust of a ring. levels: heights along up. Dense where they are seen at a low angle. */
export function createHaze({ shared, up, levels, color, thick = 0.05, reach = 14000, size = 2600, streak = 1, back = 0.35 }) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [], A = 40, B = 7, u = {}, w = {}; across(up, u, w);
  for (let i = 0; i <= B; i++) for (let k = 0; k <= A; k++) { const q = (i / B) ** 2, a = k / A * Math.PI * 2; pos.push(Math.cos(a) * q, Math.sin(a) * q, 0); if (i < B && k < A) { const o = i * (A + 1) + k; idx.push(o, o + 1, o + A + 1, o + 1, o + A + 2, o + A + 1); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); inst(g, 'level', levels.map((l, i) => [l, i]).flat(), 2); g.instanceCount = levels.length;
  return pack(mesh(g, new THREE.ShaderMaterial({ ...SOFT, uniforms: { ...shared, uUp: { value: v3(up) }, uU: { value: v3(u) }, uW: { value: v3(w) }, uCol: { value: v3(color) }, uThick: { value: thick }, uReach: { value: reach } },
    vertexShader: `attribute vec2 level; uniform vec3 uEye, uUp, uU, uW; uniform float uReach; varying vec4 vP; varying vec3 vR; varying float vN;
void main(){ float off = dot(uEye,uUp)-level.x; vec3 p = uEye-uUp*off+(uU*position.x+uW*position.y)*uReach; vR = p-uEye; vP = vec4(dot(p,uU),dot(p,uW),level.y,length(position.xy)); vN = smoothstep(20.0,260.0,abs(off)); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `${NOISE}uniform vec3 uUp, uSunW, uSunE, uCol; uniform float uThick, uTime; varying vec4 vP; varying vec3 vR; varying float vN;
void main(){ float fade = smoothstep(1.0,0.35,vP.w)*vN; if (fade < 0.004) discard; vec3 d = normalize(vR); vec2 q = vP.xy/${size.toFixed(1)}; float z = vP.z*0.37;
  float n = texture(uNoise,vec3(q.x*0.5,q.y*${(0.5 * streak).toFixed(3)},z+uTime*0.0012)).r, m = texture(uNoise,vec3(q.x*1.9+n*0.3,q.y*${(1.9 * streak).toFixed(3)},z+0.5)).g; float t = max(0.0,0.42+1.7*n+0.8*m); t *= t;
  float a = (1.0-exp(-t*uThick/(abs(dot(d,uUp))+0.045)))*fade, mu = dot(d,uSunW); gl_FragColor = vec4(uCol*uSunE*(${back.toFixed(2)}+0.25*mu*mu+1.3*pow(max(mu,0.0),6.0))*a, a*0.55); }` }), 17));
}

/** Glowing air around ships that sink into the atmosphere: a bow shock on the side they fall towards and a torn wake behind. Reads the hulls given to env.avoid. */
export function createSheath({ shared, h }) {
  const g = new THREE.InstancedBufferGeometry(), s = new THREE.SphereGeometry(1, 30, 20); g.index = s.index; g.setAttribute('position', s.attributes.position); inst(g, 'slot', Array.from({ length: AVOID }, (_, i) => i), 1); g.instanceCount = 0;
  const flow = Array.from({ length: AVOID }, () => new THREE.Vector4()), m = mesh(g, new THREE.ShaderMaterial({ ...LIGHT, uniforms: { ...shared, uFlow: { value: flow } },
    vertexShader: `attribute float slot; uniform vec4 uAvoidA[${AVOID}], uAvoidB[${AVOID}], uFlow[${AVOID}]; uniform vec3 uEye; varying vec3 vN, vR, vQ; varying vec2 vK;
void main(){ int i = int(slot+0.5); vec4 A = uAvoidA[i], F = uFlow[i]; vec3 B = uAvoidB[i].xyz, n = position; if (F.w < 0.004) { ${NONE} return; }
  float L = length(B); vec3 b = L > 1.0 ? B/L : vec3(0.0); float f = dot(n,F.xyz), tail = max(0.0,-f); vec3 p = A.xyz+B*clamp(dot(n,b)*2.5,-1.0,1.0)+(n*(1.0-0.55*tail)+F.xyz*tail*0.55)*A.w*(1.10+0.12*max(f,0.0)); float D = (A.w*5.0+L)*(0.5+0.8*F.w), R = A.w*1.1, s = sqrt(max(1.0-f*f,1e-3)); p -= F.xyz*tail*tail*D; /* the wake closes behind the hull */
  float dx = f < 0.0 ? R*(0.45-1.1*tail)+2.0*D*tail : R, dr = f < 0.0 ? R*(tail/s*(1.0-0.55*tail)+0.55*s) : -R*f/s; vN = normalize((n-F.xyz*f)/s*dx-F.xyz*dr); /* true normal of that shape, or its outline shows as a hard line */ vR = p-uEye; vK = vec2(f,F.w); vQ = n*(A.w+L*0.4)+F.xyz*tail*A.w*3.0; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `${NOISE}uniform float uTime; varying vec3 vN, vR, vQ; varying vec2 vK;
void main(){ float k = vK.y, open = abs(dot(normalize(vN),normalize(vR))), rim = 1.0-open; float n = texture(uNoise,vQ*0.0042+vec3(0.0,uTime*0.35,0.0)).r+0.6*texture(uNoise,vQ*0.013+vec3(uTime*0.6,0.0,0.3)).g;
  float front = smoothstep(-0.05,0.95,vK.x), wake = smoothstep(0.25,-0.25,vK.x)*pow(max(0.0,1.0-2.1*vK.x*vK.x*step(vK.x,0.0)+0.5*n),1.6)*step(-0.72,vK.x)*max(0.0,0.30+2.2*n); float e = (front*front*(0.45+0.9*rim)*(0.9+1.0*n)+wake*0.55*smoothstep(0.02,0.55,open))*k*smoothstep(0.0,0.12,open);
  gl_FragColor = vec4(mix(vec3(1.0,0.24,0.07),vec3(1.0,0.72,0.46),sat(e*0.9))*e*4.2,1.0); }` }), 22);
  const table = () => Array.from({ length: AVOID }, () => ({ ref: null, x: 0, y: 0, z: 0 })); let a = table(), b = table(), time = 0; m.visible = false;
  return { mesh: m,
    track(list) {
      const dt = Math.max(0.004, shared.uTime.value - time), n = Math.min(AVOID, list.length); time = shared.uTime.value; let any = false;
      for (let i = 0; i < n; i++) {
        const p = list[i].pos, F = flow[i], k = airDepth(h, p); b[i].ref = p; b[i].x = p.x; b[i].y = p.y; b[i].z = p.z; if (k <= 0) { F.w = 0; continue; } any = true; let o = null; for (let j = 0; j < AVOID; j++) if (a[j].ref === p) { o = a[j]; break; }
        const x = o ? (p.x - o.x) / dt : 0, y = o ? (p.y - o.y) / dt : 0, z = o ? (p.z - o.z) / dt : 0, v = Math.hypot(x, y, z), g0 = 18; // even a ship at rest falls through the thin wind of its orbit
        F.x = x - h.up.x * g0; F.y = y - h.up.y * g0; F.z = z - h.up.z * g0; const l = Math.hypot(F.x, F.y, F.z) || 1; F.x /= l; F.y /= l; F.z /= l; F.w = Math.min(1, Math.sqrt(k) * (0.35 + Math.min(1.2, v / 120)));
      }
      for (let i = n; i < AVOID; i++) { b[i].ref = null; flow[i].w = 0; } const t = a; a = b; b = t; g.instanceCount = n; m.visible = any;
    }, dispose() { s.dispose(); g.dispose(); m.material.dispose(); } };
}

/**
 * Long ribbons of gas along a direction. fixed: [{ pos, half, r }] dense streaks that stand in the wind. Without it a bank that runs through a lane of the
 * hazard: on(n) picks the lane, at(age) moves it.
 */
export function createBanks({ shared, h, quality, color, fixed = null, seed = 4, gain = 1 }) {
  const r = rng(seed), k = [0.4, 0.7, 1][quality], g = strip(10), at = [], look = [], u = {}, w = {}; across(h.wind, u, w);
  if (fixed) for (const f of fixed) for (let i = 0, n = Math.round(9 * k); i < n; i++) { const a = r.range(0, 6.2832), d = Math.sqrt(r()) * f.r * 0.62, s = r.range(-0.35, 0.35) * f.half, c = Math.cos(a) * d, e = Math.sin(a) * d;
    at.push(f.pos.x + h.wind.x * s + u.x * c + w.x * e, f.pos.y + h.wind.y * s + u.y * c + w.y * e, f.pos.z + h.wind.z * s + u.z * c + w.z * e, r.range(0.45, 0.8) * f.r); look.push(r(), f.half * r.range(0.6, 0.95), 0, r.range(0.7, 1.1)); }
  else for (let i = 0, n = Math.round(30 * k); i < n; i++) { const a = r.range(0, 6.2832), d = Math.sqrt(r()) * h.r * 0.7, t = i / n; at.push(Math.cos(a) * d, Math.sin(a) * d, 650 + t * t * h.length, h.r * r.range(0.32, 0.62) * (0.75 + 0.5 * t)); look.push(r(), r.range(620, 1100), 1, 1.25 - 0.8 * t); }
  inst(g, 'at', at, 4); inst(g, 'look', look, 4); g.instanceCount = at.length / 4;
  const U = { ...shared, uPos: { value: new THREE.Vector3() }, uDir: { value: v3(h.wind) }, uU: { value: new THREE.Vector3() }, uW: { value: new THREE.Vector3() }, uHead: { value: 0 }, uSpeed: { value: fixed ? 70 : h.speed * 0.35 }, uReach: { value: h.reach }, uCol: { value: v3(color).multiplyScalar(gain) } };
  const m = mesh(g, new THREE.ShaderMaterial({ ...SOFT, uniforms: U,
    vertexShader: `attribute vec4 at, look; uniform vec3 uEye, uPos, uDir, uU, uW, uSunW, uSunE, uCol; uniform float uHead, uReach; varying vec3 vQ, vC; varying vec2 vF;
void main(){ vec3 c = at.xyz; float ends = 1.0; if (look.z > 0.5) { float s = uHead-at.z; c = uPos+uDir*s+uU*at.x+uW*at.y; ends = smoothstep(-uReach-900.0,-uReach+500.0,s)*smoothstep(uReach+900.0,uReach-500.0,s); } if (ends < 0.01) { ${NONE} return; }
  float t = position.x*2.0-1.0; vec3 p = c+uDir*t*look.y, v = uEye-p, s = cross(uDir,v); float off = length(s); s /= max(off,1.0); p += s*position.y*at.w; float mu = dot(normalize(p-uEye),uSunW);
  vQ = vec3(t*look.y,position.y*at.w,look.x*7.0); vC = uCol*uSunE*(0.24+0.18*mu*mu+0.9*pow(max(mu,0.0),4.0)); float lead = look.z > 0.5 ? smoothstep(1.0,0.72,t)*smoothstep(-1.0,0.1,t)*1.5 : (1.0-t*t); vF = vec2(lead*ends*look.w*smoothstep(at.w*0.35,at.w*1.7,off), at.w); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `${NOISE}uniform float uTime, uSpeed; varying vec3 vQ, vC; varying vec2 vF;
void main(){ if (vF.x < 0.004) discard; float x = (vQ.x-uTime*uSpeed)/900.0, y = vQ.y/300.0, e = vQ.y/vF.y; float n = texture(uNoise,vec3(x*0.45,y*0.5,vQ.z)).r, m = texture(uNoise,vec3(x*1.1,y*1.9+n*0.5,vQ.z+0.4)).g, s = 1.0-e*e; float d = s*s*max(0.0,0.30+1.7*n+1.0*m)*vF.x; float a = 1.0-exp(-d*1.15); gl_FragColor = vec4(vC*a,a*0.62); }` }), 19);
  m.visible = !!fixed;
  return { mesh: m,
    on(n) { const l = h.lanes[n % h.lanes.length]; U.uPos.value.copy(l.pos); U.uDir.value.copy(l.dir); across(l.dir, u, w); U.uU.value.copy(u); U.uW.value.copy(w); },
    at(age) { m.visible = age > -2 && age < h.lasts + 3; U.uHead.value = h.speed * age - h.reach; }, dispose() { g.dispose(); m.material.dispose(); } };
}

/** Dust that the boulders of a stream drag along; uniforms: those of createConvoy in rocks.js. */
export function createWake({ shared, h, uniforms, color }) {
  const g = strip(8), t = boulders(h), at = [], look = [], r = rng(8); for (let i = 0; i < h.count; i++) if (t[i * 4 + 3] > h.sizes[0] * 1.5) { at.push(t[i * 4], t[i * 4 + 1], t[i * 4 + 2], t[i * 4 + 3]); look.push(r()); } inst(g, 'at', at, 4); inst(g, 'look', look, 1); g.instanceCount = at.length / 4;
  return pack(mesh(g, new THREE.ShaderMaterial({ ...SOFT, uniforms: { ...shared, ...uniforms, uCol: { value: v3(color) } },
    vertexShader: `attribute vec4 at; attribute float look; uniform vec3 uEye, uPos, uDir, uU, uW, uSunW, uSunE, uCol; uniform float uHead, uReach; varying vec4 vQ; varying vec3 vC; varying float vF;
void main(){ float s = uHead-at.z, ends = smoothstep(-uReach-1500.0,-uReach-500.0,s)*smoothstep(uReach+1500.0,uReach+500.0,s); if (ends < 0.01) { ${NONE} return; } float r = at.w, t = position.x; vec3 p = uPos+uDir*(s-r*(t*26.0-0.6))+uU*at.x+uW*at.y, v = uEye-p, q = cross(uDir,v); float off = length(q); q /= max(off,1.0); p += q*position.y*r*(1.1+t*2.4);
  float mu = dot(normalize(p-uEye),uSunW); vQ = vec4(t,position.y,r,look); vC = uCol*uSunE*(0.22+0.2*mu*mu+0.9*pow(max(mu,0.0),4.0)); vF = ends*smoothstep(0.0,0.06,t)*(1.0-t)*(1.0-t)*smoothstep(r*0.4,r*1.8,off); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `${NOISE}uniform float uTime; varying vec4 vQ; varying vec3 vC; varying float vF;
void main(){ if (vF < 0.004) discard; float x = vQ.x*3.0-uTime*0.05, y = vQ.y*(1.1+vQ.x*2.4)*0.35; float n = texture(uNoise,vec3(x*0.5,y,vQ.w)).r, m = texture(uNoise,vec3(x*1.6,y*3.0+n*0.4,vQ.w+0.5)).g, s = 1.0-vQ.y*vQ.y; float a = 1.0-exp(-s*s*max(0.0,0.34+1.6*n+1.0*m)*vF*1.5); gl_FragColor = vec4(vC*a,a*0.7); }` }), 18));
}

/** Banks of charged gas that stand in the battlefield, made of soft puffs. strike(p) lights the cloud next to p from inside. */
export function createClouds({ shared, clouds, quality, lit, shade, seed = 6 }) {
  const r = rng(seed), g = quad(), at = [], look = [], n = [7, 13, 18][quality], glow = new Float32Array(8);
  clouds.forEach((c, i) => { for (let k = 0; k < n; k++) { const z = r.range(-1, 1), a = r.range(0, 6.2832), q = Math.sqrt(1 - z * z), d = c.r * 0.62 * Math.cbrt(r()); at.push(c.pos.x + Math.cos(a) * q * d, c.pos.y + z * d * 0.75, c.pos.z + Math.sin(a) * q * d, c.r * r.range(0.42, 0.72)); look.push(r(), i, r.range(0.7, 1.15), 0); } });
  inst(g, 'at', at, 4); inst(g, 'look', look, 4); g.instanceCount = at.length / 4;
  const m = mesh(g, new THREE.ShaderMaterial({ ...SOFT, uniforms: { ...shared, uGlow: { value: glow }, uLit: { value: v3(lit) }, uShade: { value: v3(shade) } },
    vertexShader: `attribute vec4 at, look; uniform vec3 uEye; uniform float uGlow[8]; varying vec3 vP; varying vec4 vK; varying vec2 vQ;
void main(){ vec3 v = uEye-at.xyz; float d = length(v); v /= d; vec3 u = normalize(cross(vec3(0.0,1.0,0.02),v)), w = cross(v,u); vP = at.xyz+(u*position.x+w*position.y)*at.w; vQ = position.xy; vK = vec4(look.x,uGlow[int(look.y+0.5)],look.z*smoothstep(at.w*0.35,at.w*1.15,d)*smoothstep(12000.0,7000.0,d),at.w); if (vK.z < 0.004) { ${NONE} return; } gl_Position = projectionMatrix*viewMatrix*vec4(vP,1.0); }`,
    fragmentShader: `${NOISE}uniform vec3 uEye, uSunW, uLit, uShade; uniform float uTime; varying vec3 vP; varying vec4 vK; varying vec2 vQ;
void main(){ float r2 = dot(vQ,vQ); if (r2 > 1.0) discard; float e = (1.0-r2)*(1.0-r2); vec3 q = vP/1500.0+vec3(0.0,uTime*0.0011,vK.x*0.2); vec3 w = vnoise(q*0.9)*0.16; float n = texture(uNoise,q+w).r, m = texture(uNoise,q*3.3+w*2.0+0.4).g; float d = max(0.0,e*(0.55+1.9*n+0.8*m)-0.10);
  float s = texture(uNoise,q+w+uSunW*0.045).r, face = clamp(0.45+(n-s)*3.4+0.25*m,0.05,1.3), mu = dot(normalize(vP-uEye),uSunW); vec3 c = mix(uShade,uLit,face)*(0.55+0.9*pow(max(mu,0.0),3.0)); float vein = pow(sat(1.0-abs(texture(uNoise,q*1.7+w+0.7).a)*6.0),3.0);
  c += vec3(0.42,0.58,1.0)*vK.y*e*(0.45+1.4*vein+0.9*n); float a = 1.0-exp(-d*1.15*vK.z); gl_FragColor = vec4(c*a,a*0.86); }` }), 16);
  return { mesh: m,
    /** Flicker inside every cloud shows that it is charged; a strike decays on top of it. */
    update(time, dt) { for (let i = 0; i < clouds.length && i < 8; i++) { const T = 3.1 + i * 0.83, c = Math.floor(time / T), t = time - c * T, s = Math.sin(c * 91.7 + i * 47.3) * 43758.5; if (s - Math.floor(s) < 0.45 && t < dt * 1.5) glow[i] = Math.max(glow[i], 0.35 + 0.4 * Math.abs(Math.sin(c * 7.1 + i))); glow[i] *= Math.exp(-dt * 7); } },
    strike(p) { let best = 0, d = 1e9; for (let i = 0; i < clouds.length; i++) { const c = clouds[i], x = Math.hypot(p.x - c.pos.x, p.y - c.pos.y, p.z - c.pos.z) - c.r; if (x < d) { d = x; best = i; } } glow[best] = 2.1; },
    dispose() { g.dispose(); m.material.dispose(); } };
}

/** Discharges between two points: a jagged channel with side arms that strikes several times within half a second. */
export function createBolts({ shared, color = [0.62, 0.76, 1] }) {
  const SEG = 34, ARMS = 6, MAX = 4, g = new THREE.InstancedBufferGeometry(), pos = [], idx = [];
  for (let k = 0; k < ARMS; k++) for (let i = 0; i <= SEG; i++) { const o = pos.length / 3; pos.push(i / SEG, -1, k, i / SEG, 1, k); if (i < SEG) idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); inst(g, 'slot', [0, 1, 2, 3], 1); g.instanceCount = MAX;
  const A = Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 0, -99)), B = Array.from({ length: MAX }, () => new THREE.Vector4()); let next = 0, until = -1;
  const m = mesh(g, new THREE.ShaderMaterial({ ...LIGHT, uniforms: { ...shared, uFrom: { value: A }, uTo: { value: B }, uCol: { value: v3(color) } },
    vertexShader: `attribute float slot; uniform vec4 uFrom[${MAX}], uTo[${MAX}]; uniform vec3 uEye; uniform float uTime, uPixel; varying vec3 vK;
float h1(float x){ return fract(sin(x*127.1)*43758.5453)*2.0-1.0; } float n1(float x){ float i = floor(x), f = x-i; return mix(h1(i),h1(i+1.0),f); }
float jag(float t, float s){ return n1(t*4.0+s)*0.55+n1(t*11.0+s*3.1)*0.27+n1(t*31.0+s*7.7)*0.12; }
vec3 U, W, D; float L; vec3 path(vec3 a, float t, float s){ float e = pow(max(sin(3.14159*t),0.0),0.6); return a+D*L*t+(U*jag(t,s)+W*jag(t,s+57.0))*L*0.13*e; }
vec3 arm(vec3 a, float t, float s, float k){ if (k < 0.5) return path(a,t,s); float t0 = 0.12+0.72*fract(k*0.618+s*0.13), l = 0.10+0.16*fract(k*0.377+s*0.7); vec3 p = path(a,t0,s), d = normalize(D*0.7+U*h1(k+s)+W*h1(k*3.0+s)); return p+(d*t+(U*jag(t,s+k*9.0)+W*jag(t,s-k*5.0))*0.30*t)*L*l; }
void main(){ int i = int(slot+0.5); vec3 a = uFrom[i].xyz, b = uTo[i].xyz; float age = uTime-uFrom[i].w; if (age < 0.0 || age > 0.6) { ${NONE} return; } D = b-a; L = max(length(D),1.0); D /= L; U = normalize(cross(D,abs(D.y) < 0.9 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0))); W = cross(D,U);
  float hit = age < 0.10 ? 0.0 : age < 0.24 ? 1.0 : 2.0, since = age-(hit < 0.5 ? 0.0 : hit < 1.5 ? 0.10 : 0.24), s = uTo[i].w+floor(hit*0.5)*3.7, k = position.z, t = position.x; float I = exp(-since*(hit < 1.5 ? 16.0 : 9.0))*(1.0-0.25*hit)*(k < 0.5 ? 1.0 : 0.5*(1.0-t));
  vec3 p = arm(a,t,s,k), q = arm(a,t+0.02,s,k)-arm(a,t-0.02,s,k), v = uEye-p; float near = length(v), w = max(k < 0.5 ? 0.75 : 0.4, near*uPixel*1.1), reach = 13.0; vec3 n = cross(q,v); float side = length(n)/max(length(q)*near,1e-4); n /= max(length(n),1e-4); I *= smoothstep(0.0,0.10,side)*smoothstep(4.0,30.0,near); /* a piece that points at the eye has no side to show */ vK = vec3(position.y*reach, I, k < 0.5 ? 1.0 : 0.6); gl_Position = projectionMatrix*viewMatrix*vec4(p+n*position.y*w*reach,1.0); }`,
    fragmentShader: 'uniform vec3 uCol; varying vec3 vK; void main(){ float x = vK.x, g = exp(-abs(x)*0.42)*smoothstep(13.0,7.0,abs(x)); gl_FragColor = vec4((vec3(1.0)*exp(-x*x*1.1)*34.0+uCol*g*3.4)*vK.y*vK.z,1.0); }' }), 24); m.visible = false;
  return { mesh: m, strike(from, to) { const i = next++ % MAX, t = shared.uTime.value; A[i].set(from.x, from.y, from.z, t); B[i].set(to.x, to.y, to.z, (next * 13.37) % 89); until = t + 0.7; m.visible = true; }, update(time) { if (m.visible && time > until) m.visible = false; }, dispose() { g.dispose(); m.material.dispose(); } };
}

/** Molten rock thrown out of a glowing body, and the heat around such bodies. sync(list) follows the rocks, erupt(body) starts a fountain that lasts about 5 s. */
export function createLavaWorks({ shared, h, quality, hot }) {
  const n = [90, 160, 240][quality], r = rng(12), g = quad(), at = [], look = [], MAX = 2;
  for (let s = 0; s < MAX; s++) for (let i = 0; i < n; i++) {
    const v = Math.floor(r() * 4) * 1.9 + s, z = Math.sin(v * 2.4) * 0.8, q = Math.sqrt(1 - z * z), spread = 0.16 + 0.34 * r() ** 2, d = v3([Math.cos(v * 5.1) * q + r.range(-1, 1) * spread, z + r.range(-1, 1) * spread, Math.sin(v * 5.1) * q + r.range(-1, 1) * spread]).normalize();
    at.push(d.x, d.y, d.z, s); look.push(r() ** 1.6 * 2.6, r.range(0.35, 1), 0.35 + 1.5 * r() ** 4, r());
  }
  inst(g, 'at', at, 4); inst(g, 'look', look, 4); g.instanceCount = at.length / 4; const P = Array.from({ length: MAX }, () => new THREE.Vector4()), T = Array.from({ length: MAX }, () => new THREE.Vector4(-99, 0, 0, 0)), body = [null, null]; let next = 0;
  const chunks = mesh(g, new THREE.ShaderMaterial({ ...LIGHT, uniforms: { ...shared, uAt: { value: P }, uOn: { value: T } },
    vertexShader: `attribute vec4 at, look; uniform vec4 uAt[${MAX}], uOn[${MAX}]; uniform float uTime, uPixel; varying vec2 vQ; varying vec4 vC;
void main(){ int i = int(at.w+0.5); float age = uTime-uOn[i].x-look.x, R = uAt[i].w, life = 1.4+2.2*look.w; if (age < 0.0 || age > life) { ${NONE} return; } float v0 = uOn[i].y*(0.45+0.75*look.y)*1.1, k = 0.85; vec3 p = uAt[i].xyz+at.xyz*(R*0.88+v0/k*(1.0-exp(-k*age))), vel = at.xyz*v0*exp(-k*age);
  vec3 v = (viewMatrix*vec4(p,1.0)).xyz, m = mat3(viewMatrix)*vel*0.05; float s = max(R*0.028*look.z+1.0, -v.z*uPixel*0.9); vec2 d = m.xy; float len = length(d); vec2 u = len > 1e-3 ? d/len : vec2(1.0,0.0); v.xy += u*position.x*(s+len)+vec2(-u.y,u.x)*position.y*s; vQ = position.xy; float c = age/life;
  vC = vec4(mix(mix(vec3(1.0,0.72,0.34),vec3(1.0,0.26,0.05),smoothstep(0.0,0.4,c)),vec3(0.5,0.05,0.01),smoothstep(0.4,1.0,c)),(1.0-c)*(1.0-c)*9.0); gl_Position = projectionMatrix*vec4(v,1.0); }`,
    fragmentShader: 'varying vec2 vQ; varying vec4 vC; void main(){ float d = dot(vQ,vQ); if (d > 1.0) discard; float a = 1.0-d; gl_FragColor = vec4(vC.rgb*vC.w*a*a,1.0); }' }), 23); chunks.visible = false;
  const G = quad(), MAXH = 24, H = new THREE.InstancedBufferAttribute(new Float32Array(MAXH * 4), 4), K = new THREE.InstancedBufferAttribute(new Float32Array(MAXH), 1); for (const x of [H, K]) x.setUsage(THREE.DynamicDrawUsage); G.setAttribute('at', H); G.setAttribute('k', K); G.instanceCount = 0;
  const halo = mesh(G, new THREE.ShaderMaterial({ ...LIGHT, uniforms: shared,
    vertexShader: `attribute vec4 at; attribute float k; uniform vec3 uEye; varying vec3 vQ; varying float vK;
void main(){ vec3 v = uEye-at.xyz; float d = length(v); v /= d; vec3 u = normalize(cross(vec3(0.0,1.0,0.01),v)), w = cross(v,u); vQ = vec3(position.xy,at.x*0.01); vK = k*smoothstep(at.w*0.8,at.w*1.8,d); gl_Position = projectionMatrix*viewMatrix*vec4(at.xyz+(u*position.x+w*position.y)*at.w,1.0); }`,
    fragmentShader: `${NOISE}uniform float uTime; varying vec3 vQ; varying float vK; void main(){ float r = length(vQ.xy); if (r > 1.0) discard; vec2 a = vQ.xy/max(r,0.01); float n = texture(uNoise,vec3(a*0.55,r*0.7-uTime*0.035+vQ.z)).r+0.5*texture(uNoise,vec3(a*1.6,r*1.8-uTime*0.09+vQ.z)).g; float e = 1.0-r; gl_FragColor = vec4(vec3(1.0,0.25,0.06)*e*e*max(0.0,0.35+1.5*n)*vK*0.42,1.0); }` }), 18);
  return { meshes: [chunks, halo],
    warn(a) { body[next % MAX] = a; T[next % MAX].z = shared.uTime.value; },
    erupt(a) { const i = next++ % MAX; body[i] = a; T[i].set(shared.uTime.value, a.r * h.burst[0] + h.burst[1] - a.r, 0, 0); P[i].set(a.pos.x, a.pos.y, a.pos.z, a.r); chunks.visible = true; },
    sync(list) {
      const t = shared.uTime.value; let k = 0; chunks.visible = false; for (let i = 0; i < MAX; i++) if (body[i] && t - T[i].x < 7) { chunks.visible = true; if (body[i].alive) P[i].set(body[i].pos.x, body[i].pos.y, body[i].pos.z, body[i].r); }
      for (const a of list) if (a.alive && a.heat >= hot && k < MAXH) {
        let e = a.heat; for (let i = 0; i < MAX; i++) if (body[i] === a) { const w = T[i].z ? Math.min(8, t - T[i].z) : 0, o = t - T[i].x; e += w * w * 0.05 * (0.75 + 0.25 * Math.sin(t * (3 + w * 2))); if (o >= 0 && o < 7) e += 4 * Math.exp(-o * 0.7); }
        H.setXYZW(k, a.pos.x, a.pos.y, a.pos.z, a.r * h.near[0] + h.near[1]); K.setX(k++, e);
      }
      G.instanceCount = k; halo.visible = k > 0; H.needsUpdate = K.needsUpdate = true;
    }, dispose() { for (const m of [chunks, halo]) { m.geometry.dispose(); m.material.dispose(); } } };
}

/** The front of a flare that runs through the battlefield: torn curtains of light, dark behind large rocks, so that shelter can be seen. */
export function createFront({ shared, h }) {
  const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(2, 2, 18, 18), shade = Array.from({ length: 8 }, () => new THREE.Vector4()), near = new Float32Array(8), u = {}, w = {};
  g.index = p.index; g.setAttribute('position', p.attributes.position); inst(g, 'layer', [0, 1, 0, 0.07, 0.42, 1, 0.2, 0.2, 2], 3); g.instanceCount = 3; // way behind the front, brightness, seed
  const U = { ...shared, uRun: { value: new THREE.Vector3() }, uU: { value: new THREE.Vector3() }, uW: { value: new THREE.Vector3() }, uS: { value: 0 }, uFar: { value: h.speed * h.burn }, uCol: { value: new THREE.Vector3() }, uShade: { value: shade } }, eye = shared.uEye.value;
  const sheet = mesh(g, new THREE.ShaderMaterial({ ...LIGHT, uniforms: U,
    vertexShader: `attribute vec3 layer; uniform vec3 uEye, uRun, uU, uW; uniform float uS, uFar; varying vec3 vP; varying vec4 vK; varying float vI;
void main(){ vec2 q = position.xy*abs(position.xy)*11000.0; float s = uS-layer.x*uFar-dot(q,q)/42000.0, e = dot(uEye,uRun); vec3 p = uEye+uRun*(s-e)+uU*q.x+uW*q.y; vP = p; vK = vec4(dot(p,uU),dot(p,uW),layer.z,smoothstep(60.0,700.0,abs(s-e))*smoothstep(1.0,0.45,length(position.xy))); vI = layer.y; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `${NOISE}uniform vec3 uCol, uRun; uniform vec4 uShade[8]; uniform float uTime; varying vec3 vP; varying vec4 vK; varying float vI;
void main(){ float dark = 1.0; for (int i=0;i<8;i++){ vec3 d = vP-uShade[i].xyz; float a = dot(d,uRun); if (a > 0.0) dark = min(dark,smoothstep(uShade[i].w*0.92,uShade[i].w*1.06,length(d-uRun*a))); }
  vec2 q = vK.xy/3000.0; vec3 o = vec3(uTime*0.02,0.0,vK.z*0.31); vec3 w = vnoise(vec3(q*0.35,0.1)+o)*0.35; float n = texture(uNoise,vec3(q*0.6,0.0)+w+o).r, r = pow(sat(1.0-abs(n+0.35*texture(uNoise,vec3(q*2.6,0.4)+w*2.0+o).g)*3.6),2.0), c = texture(uNoise,vec3(q.x*3.4,q.y*0.5,0.7)+w+o).a;
  float wide = smoothstep(-0.16,0.26,texture(uNoise,vec3(q*0.17,0.3)+o).r); float e = (0.10+0.75*r*r+0.6*max(0.0,c+0.12)*(0.3+r))*(0.25+0.9*wide)*vI*vK.w*dark; gl_FragColor = vec4(uCol*e*0.85,1.0); }` }), 25);
  // the moment it passes the eye
  const f = quad(); f.instanceCount = 1; const flash = mesh(f, new THREE.ShaderMaterial({ ...LIGHT, depthTest: false, uniforms: { uCol: U.uCol, uE: { value: 0 } }, vertexShader: 'varying vec2 q; void main(){ q = position.xy; gl_Position = vec4(position.xy,0.0,1.0); }', fragmentShader: 'uniform vec3 uCol; uniform float uE; varying vec2 q; void main(){ gl_FragColor = vec4(uCol*uE*(0.55+0.45*dot(q,q)),1.0); }' }), 60);
  sheet.visible = flash.visible = false;
  return { meshes: [sheet, flash],
    on(n) { const s = h.from[n % h.from.length]; U.uRun.value.copy(s.dir).negate(); across(U.uRun.value, u, w); U.uU.value.copy(u); U.uW.value.copy(w); if (s.hot) U.uCol.value.set(0.42, 0.66, 1.25); else U.uCol.value.set(1.25, 0.36, 0.12); },
    /** Runs every frame; rocks: collidable bodies. */
    at(age, rocks) {
      sheet.visible = age >= 0 && age < h.lasts; flash.visible = false; if (!sheet.visible) return; const s = h.speed * age - h.reach, back = s - eye.dot(U.uRun.value); U.uS.value = s;
      if (back > 0 && back < h.speed * h.burn) { const e = 0.30 * Math.exp(-back / 500) + 0.035 * (1 - back / (h.speed * h.burn)); flash.material.uniforms.uE.value = e; flash.visible = e > 0.004; }
      near.fill(1e9); for (const q of shade) q.w = 0;
      for (const a of rocks) { if (!a.alive || a.r < 70) continue; const d = a.pos.distanceTo(eye) / a.r; let i = 7; if (d >= near[i]) continue; for (; i > 0 && near[i - 1] > d; i--) { near[i] = near[i - 1]; shade[i].copy(shade[i - 1]); } near[i] = d; shade[i].set(a.pos.x, a.pos.y, a.pos.z, a.r); }
    }, dispose() { p.dispose(); g.dispose(); sheet.material.dispose(); f.dispose(); flash.material.dispose(); } };
}
