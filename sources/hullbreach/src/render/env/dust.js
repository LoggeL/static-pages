import * as THREE from 'three';
import { rng } from '../../math.js';
import { AVOID_GLSL } from './rocks.js';

/**
 * Fine dust around the camera. Every mote lives in a box that wraps around the eye and is drawn as a quad stretched along the camera's
 * motion, like a short exposure, so speed can be read. Sunlight scatters mostly forward: motes flare up towards the sun.
 */
export function createDust({ shared, quality, seed = 5, color = [1, 0.97, 0.92], gain = 1, density = 1, ember = 0 }) {
  const layers = [[70, 0.010, 900], [420, 0.05, 1300], [1500, 0.16, 900]], group = new THREE.Group(), items = [], r = rng(seed);
  const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]);
  for (const [box, size, n] of layers) {
    const count = Math.round(n * density * [0.35, 0.7, 1][quality]), g = new THREE.InstancedBufferGeometry(), p = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) p.set([r(), r(), r(), (0.5 + 1.6 * r() ** 5) * (r() < ember ? -1 : 1)], i * 4);
    g.setAttribute('position', new THREE.BufferAttribute(quad, 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('mote', new THREE.InstancedBufferAttribute(p, 4)); g.instanceCount = count;
    const mat = new THREE.ShaderMaterial({
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...shared, uBox: { value: box }, uSize: { value: size }, uCol: { value: new THREE.Vector3(...color).multiplyScalar(gain) } },
      vertexShader: `attribute vec4 mote; uniform vec3 uEye, uMotion, uSunW, uSunE; uniform vec3 uCol; uniform float uBox, uSize, uTime, uPixel; varying vec2 vQ; varying vec3 vC; varying float vL; ${AVOID_GLSL}
void main(){
  vec3 drift = (mote.zxy-0.5)*0.6*uTime;
  vec3 c = mod(mote.xyz*uBox + drift - uEye + uBox*0.5, uBox) - uBox*0.5 + uEye;
  vec3 a = avoid(c, 0.5); float moved = length(a-c);
  vec3 v = (viewMatrix*vec4(a,1.0)).xyz, m = mat3(viewMatrix)*uMotion; float dist = length(v);
  float s = uSize*abs(mote.w), px = dist*uPixel; float w = max(s, px*0.75); float dim = min(1.0, s*s/(w*w)); /* sub-pixel motes keep their energy */
  vec2 dir = m.xy + v.xy*(-m.z/max(-v.z,0.1)); float len = min(length(dir), dist*0.12); vec2 u = len > 1e-5 ? normalize(dir) : vec2(1.0,0.0);
  float l = max(w, len*0.5+w); vQ = position.xy; vL = w/l;
  v.xy += u*position.x*l + vec2(-u.y,u.x)*position.y*w;
  float mu = dot(normalize(a-uEye), uSunW); float ph = 0.35 + 0.35*mu*mu + 2.6*pow(max(mu,0.0),14.0);
  float fade = smoothstep(uBox*0.5, uBox*0.32, dist)*smoothstep(uBox*0.012, uBox*0.05, dist)*(1.0-smoothstep(0.0,3.0,moved));
  vC = (mote.w < 0.0 ? vec3(6.0,1.7,0.35)*(0.6+0.4*sin(uTime*3.0+mote.x*50.0)) : uCol*uSunE*ph)*fade*mix(dim,sqrt(dim),0.55)*mix(1.0, vL, 0.75);
  gl_Position = fade > 0.002 ? projectionMatrix*vec4(v,1.0) : vec4(2.0,2.0,2.0,1.0);
}`,
      fragmentShader: 'varying vec2 vQ; varying vec3 vC; varying float vL; void main(){ vec2 q = vQ; q.x = sign(q.x)*max(0.0, abs(q.x)-(1.0-vL))/max(vL,1e-3); float d = dot(q,q); gl_FragColor = vec4(vC*max(0.0,1.0-d)*(1.0-0.4*d), 1.0); }',
    });
    const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 20; m.matrixAutoUpdate = false; group.add(m); items.push(g, mat);
  }
  return { group, dispose() { for (const x of items) x.dispose(); } };
}
