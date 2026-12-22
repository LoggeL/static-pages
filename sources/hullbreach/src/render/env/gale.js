import * as THREE from 'three';
import { rng } from '../../math.js';
import { NOISE } from './glsl.js';
import { AVOID_GLSL } from './rocks.js';

/**
 * A steady stream of ice grains and gas through the battlefield. Everything is wrapped around the eye and moved in the vertex shader.
 * flow: unit direction, speed in m/s. drive() changes both while it blows; the way travelled so far is summed up on the CPU, so nothing jumps.
 */
export function createGale({ shared, quality, flow, speed = 85, color = [0.8, 0.9, 1], gain = 1, seed = 9, veils = 1 }) {
  const group = new THREE.Group(), items = [], r = rng(seed), U = { ...shared, uFlow: { value: flow.clone() }, uSpeed: { value: speed }, uRun: { value: new THREE.Vector4() }, uThick: { value: veils }, uCol: { value: new THREE.Vector3(...color).multiplyScalar(gain) } }, k = [0.3, 0.65, 1][quality];
  const quad = new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3);
  const add = (g, mat, order) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.renderOrder = order; group.add(m); items.push(g, mat); return m; };
  // grains: streaks as long as the way they travel during a short exposure, relative to the camera
  for (const [box, size, n, lag] of [[150, 0.018, 900, 0.030], [620, 0.075, 1500, 0.040], [2200, 0.26, 1500, 0.055]]) {
    const count = Math.round(n * k), g = new THREE.InstancedBufferGeometry(), p = new Float32Array(count * 4); for (let i = 0; i < count; i++) p.set([r(), r(), r(), 0.4 + 1.7 * r() ** 4], i * 4);
    g.setAttribute('position', quad); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('mote', new THREE.InstancedBufferAttribute(p, 4)); g.instanceCount = count;
    add(g, new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...U, uBox: { value: box }, uSize: { value: size }, uLag: { value: lag } },
      vertexShader: `attribute vec4 mote; uniform vec3 uEye, uMotion, uSunW, uSunE, uFlow, uCol; uniform vec4 uRun; uniform float uBox, uSize, uPixel, uSpeed, uLag; varying vec2 vQ; varying vec3 vC; varying float vL; ${AVOID_GLSL}
void main(){
  float own = 0.65+0.7*fract(mote.w*7.3), pace = uSpeed*own; vec3 c = mod(mote.xyz*uBox + uRun.xyz*own - uEye + uBox*0.5, uBox) - uBox*0.5 + uEye; vec3 a = avoid(c, 0.5); float moved = length(a-c);
  vec3 v = (viewMatrix*vec4(a,1.0)).xyz, m = mat3(viewMatrix)*(uMotion*0.6-uFlow*pace*uLag); float dist = length(v), s = uSize*mote.w, px = dist*uPixel, w = max(s, px*0.7), dim = min(1.0, s*s/(w*w));
  vec2 dir = m.xy + v.xy*(-m.z/max(-v.z,0.1)); float len = min(length(dir), dist*0.16); vec2 u = len > 1e-5 ? normalize(dir) : vec2(1.0,0.0); float l = max(w, len*0.5+w); vQ = position.xy; vL = w/l;
  v.xy += u*position.x*l + vec2(-u.y,u.x)*position.y*w; float mu = dot(normalize(a-uEye), uSunW), ph = 0.30+0.25*mu*mu+1.7*pow(max(mu,0.0),8.0);
  float fade = smoothstep(uBox*0.5, uBox*0.30, dist)*smoothstep(uBox*0.02, uBox*0.07, dist)*(1.0-smoothstep(0.0,3.0,moved)); vC = uCol*uSunE*ph*fade*mix(dim,sqrt(dim),0.6)*mix(1.0,vL,0.55);
  gl_Position = fade > 0.002 ? projectionMatrix*vec4(v,1.0) : vec4(2.0,2.0,2.0,1.0);
}`,
      fragmentShader: 'varying vec2 vQ; varying vec3 vC; varying float vL; void main(){ vec2 q = vQ; q.x = sign(q.x)*max(0.0, abs(q.x)-(1.0-vL))/max(vL,1e-3); float d = dot(q,q); gl_FragColor = vec4(vC*max(0.0,1.0-d)*(0.55+0.45*vQ.x), 1.0); }' }), 21);
  }
  // veils: long ribbons along the flow at fixed places in the world, turned to the eye, so they slide past each other when the camera moves
  const N = Math.round([5, 12, 20][quality]), SEG = 10, g = new THREE.InstancedBufferGeometry(), pos = [], idx = []; for (let i = 0; i <= SEG; i++) { pos.push(i / SEG * 2 - 1, -1, 0, i / SEG * 2 - 1, 1, 0); if (i < SEG) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const at = new Float32Array(N * 4), look = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) { at.set([r(), r(), r(), r.range(130, 420)], i * 4); look.set([r(), r.range(0.5, 1), r.range(2600, 5200), r()], i * 4); }
  g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute('look', new THREE.InstancedBufferAttribute(look, 4)); g.instanceCount = N;
  add(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, uniforms: { ...U, uSpan: { value: new THREE.Vector3(7000, 3600, 7000) } },
    vertexShader: `attribute vec4 at, look; uniform vec3 uEye, uFlow, uSunW, uSunE, uCol, uSpan; varying vec4 vQ; varying vec3 vC; varying float vF;
void main(){
  vec3 c = mod(at.xyz*uSpan-uEye+uSpan*0.5,uSpan)-uSpan*0.5+uEye; vec3 e = abs(c-uEye)/(uSpan*0.5); float edge = smoothstep(1.0,0.7,max(e.x,max(e.y,e.z)));
  vec3 p = c+uFlow*position.x*look.z, v = uEye-p; vec3 s = cross(uFlow,v); float off = length(s); s /= max(off,1.0); p += s*position.y*at.w; vec3 d = normalize(p-uEye); float mu = dot(d,uSunW), ph = 0.16+0.12*mu*mu+0.75*pow(max(mu,0.0),5.0);
  vQ = vec4(position.x*look.z*0.5, position.y, look.x, at.w); vC = uCol*uSunE*ph*look.y; vF = edge*smoothstep(at.w*0.9,at.w*2.6,off)*(1.0-position.x*position.x); /* a veil the eye flies through is gone before it turns edge-on */
  gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0);
}`,
    fragmentShader: `${NOISE}uniform vec4 uRun; uniform float uThick; varying vec4 vQ; varying vec3 vC; varying float vF;
void main(){ if (vF < 0.004) discard; float x = (vQ.x-uRun.w)/1900.0, y = vQ.y*vQ.w/420.0; float n = texture(uNoise,vec3(x*0.42,y*0.36,vQ.z)).r, m = texture(uNoise,vec3(x*0.95,y*1.5+n*0.4,vQ.z+0.4)).g, s = 1.0-vQ.y*vQ.y; float d = s*s*max(0.0,0.16+1.5*n+0.95*m)*vF; float a = 1.0-exp(-d*0.42*uThick); gl_FragColor = vec4(vC*a*0.9,a*0.55); }` }), 19);
  const base = new THREE.Vector3(...color);
  return { group,
    drive(dt, dir, v, bright = gain) { const R = U.uRun.value; U.uFlow.value.copy(dir); U.uSpeed.value = v; U.uCol.value.copy(base).multiplyScalar(bright); R.x += dir.x * v * dt; R.y += dir.y * v * dt; R.z += dir.z * v * dt; R.w += v * dt; },
    dispose() { for (const x of items) x.dispose(); } };
}

/** Vapour that the starlight boils off large blocks: one ribbon per block, drawn down the stream. Call sync with the list of bodies after they moved. */
export function createTails({ shared, flow, speed, color = [0.8, 0.9, 1], max = 72, least = 34 }) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [], SEG = 8; for (let i = 0; i <= SEG; i++) { const t = (i / SEG) ** 1.4; pos.push(t, -1, 0, t, 1, 0); if (i < SEG) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const at = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('at', at); g.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, uniforms: { ...shared, uFlow: { value: flow.clone() }, uSpeed: { value: speed }, uCol: { value: new THREE.Vector3(...color) } },
    vertexShader: `attribute vec4 at; uniform vec3 uEye, uFlow, uSunW, uSunE, uCol; varying vec3 vQ, vC; varying float vF, vS;
void main(){ float r = at.w, t = position.x; vec3 p = at.xyz+uFlow*r*(-0.75+t*9.5), v = uEye-p, s = cross(uFlow,v); float off = length(s); s /= max(off,1.0); p += s*position.y*r*(1.02+t*1.5); float mu = dot(normalize(p-uEye),uSunW), ph = 0.22+0.2*mu*mu+1.0*pow(max(mu,0.0),5.0);
  vQ = vec3(t,position.y,r); vC = uCol*uSunE*ph; vS = fract(r*0.317); vF = smoothstep(0.0,0.05,t)*(1.0-t)*(1.0-t)*smoothstep(r*0.4,r*1.6,off); gl_Position = projectionMatrix*viewMatrix*vec4(p,1.0); }`,
    fragmentShader: `${NOISE}uniform float uTime; varying vec3 vQ, vC; varying float vF, vS;
void main(){ if (vF < 0.004) discard; float x = vQ.x*2.4-uTime*0.22*60.0/vQ.z, w = 1.02+vQ.x*1.5; float n = texture(uNoise,vec3(x*0.30,vQ.y*w*0.30,vS)).r, m = texture(uNoise,vec3(x*0.62,vQ.y*w*1.1+n*0.3,vS+0.5)).g; float s = 1.0-vQ.y*vQ.y; float d = s*s*max(0.0,0.30+1.6*n+1.1*m)*vF; float a = 1.0-exp(-d*1.25); gl_FragColor = vec4(vC*a,a*0.7); }` });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 18; mesh.visible = false;
  return { mesh,
    sync(list) { let n = 0; for (const a of list) if (a.alive && a.r >= least && n < max) { const o = n++ * 4; at.array[o] = a.pos.x; at.array[o + 1] = a.pos.y; at.array[o + 2] = a.pos.z; at.array[o + 3] = a.r; } g.instanceCount = n; mesh.visible = n > 0; at.needsUpdate = true; },
    dispose() { g.dispose(); mat.dispose(); } };
}
