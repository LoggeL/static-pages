import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { HAZARDS, HOLE } from './hazards.js';
import { STAR_LENS, createHole, createLens } from './hole.js';
import { bakeMilkyWay, createStars, createSun } from './sky.js';
import { AsteroidField, createRubble, createSmallRocks } from './rocks.js';
import { createGale } from './gale.js';
import { LAYOUT, populate } from './placement.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
/** Distance of the hole from the middle of the battle in Schwarzschild radii. */
const D0 = 34;

/** Gas torn off the companion star: a ribbon that leaves the star, swings round and feeds the rim of the disc. In units of rs; the star itself is far away, so its end follows the eye. */
function createStream({ noise, from, hole, axis, starRadius, eye }) {
  const N = 160, P0 = from.clone().multiplyScalar(26), H = hole.clone().multiplyScalar(D0);
  const rim = new THREE.Vector3().crossVectors(axis, hole).normalize(), near = P0.clone().sub(H), c = new THREE.CubicBezierCurve3(P0, P0.clone().addScaledVector(near, -0.36).addScaledVector(axis, 1.6), H.clone().addScaledVector(near, 0.42).addScaledVector(axis, 1.0).addScaledVector(hole, -9), H.clone().addScaledVector(rim, near.dot(rim) > 0 ? 9.5 : -9.5).addScaledVector(hole, -7.5));
  const pos = [], tan = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) { const t = i / N, p = c.getPoint(t), d = c.getTangent(t), w = THREE.MathUtils.lerp(starRadius * 26 * 1.6, 0.85, t ** 0.6); for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); tan.push(d.x, d.y, d.z, w); uv.push(t, s); } if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tangent4', new THREE.Float32BufferAttribute(tan, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uNoise: { value: noise }, uTime: { value: 0 }, uAt: { value: eye } },
    vertexShader: 'attribute vec4 tangent4; uniform vec3 uAt; varying vec2 vU; varying vec3 vP; void main(){ vec3 p = position-uAt*smoothstep(0.0,0.75,uv.x); vec3 s = normalize(cross(tangent4.xyz, normalize(p)))*tangent4.w; vU = uv; vP = p+s*uv.y; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*vP,1.0); gl_Position.z = 0.0; }',
    fragmentShader: `${NOISE}uniform float uTime; varying vec2 vU; varying vec3 vP;
void main(){
  /* long filaments: the noise is stretched along the flow and frayed towards the edges */
  float t = vU.x, s = vU.y, flow = t*2.1-uTime*0.0045; float bend = texture(uNoise,vec3(flow*0.55,0.3,t*0.4)).r*0.9; s += bend*(0.25+0.4*t); vec3 w = vnoise(vec3(flow*0.5,s*0.16,0.3))*0.28;
  float a = texture(uNoise,vec3(flow*0.30+w.x,s*0.42+w.y,t*0.3)).r, b = texture(uNoise,vec3(flow*0.75+w.y,s*1.5+w.z,0.4)).g, c = texture(uNoise,vec3(flow*1.7,s*3.9+w.x*2.0,0.8)).a;
  float body = exp(-pow(s/0.26,2.0)), veil = exp(-pow(s/0.62,2.0))*0.30; float str = pow(sat(1.0-abs(b+0.45*c)*2.3),2.0);
  float d = (body*(0.62+0.9*a+0.9*str) + veil*(0.35+1.2*str+1.1*a))*smoothstep(1.0,0.7,abs(vU.y)); d = max(0.0,d)*smoothstep(0.0,0.03,t)*smoothstep(1.0,0.92,t)*mix(1.25,0.75,smoothstep(0.0,0.6,t));
  vec3 col = mix(vec3(0.95,0.22,0.05),vec3(1.0,0.60,0.30),sat(d*0.95))*d*1.55; gl_FragColor = vec4(col, (1.0-exp(-d*0.9))*0.75); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 3; m.matrixAutoUpdate = false; return m;
}

export function blackhole(ctx) {
  const { baker, noise, quality, far, shared, group } = ctx;
  const H = HAZARDS.blackhole[0], hole = new THREE.Vector3().copy(H.pos).normalize(), galaxy = new THREE.Vector3().crossVectors(hole, V(0.55, 0.80, 0.1)).normalize().toArray();
  const axis = new THREE.Vector3().copy(H.disc.axis), rel = new THREE.Vector3(), at = new THREE.Vector3(), eye = shared.uEye.value;
  const sunDir = V(0.86, 0.30, -0.42), sunColor = new THREE.Color(1, 0.80, 0.60), lens = createLens(); lens.set(rel.copy(H.pos));
  const sky = bakeMilkyWay(baker, noise, [512, 768, 1024][quality], { pole: galaxy, centre: [-0.72, 0.42, -0.55], gain: 0.6 });
  const disc = createHole({ noise, sky: sky.texture, lens, axis, quality });
  const stars = createStars({ count: [2500, 6000, 9000][quality], seed: 61, pole: galaxy, gain: 1.35, copies: quality ? 2 : 1, uniforms: lens.U, vertex: STAR_LENS });
  const companion = createSun({ dir: sunDir, color: sunColor, noise, radius: 0.0135, gain: 42, granules: 0.8, halo: 1.3, order: 4 });
  const stream = createStream({ noise, from: sunDir, hole, axis, starRadius: 0.0135, eye: at });
  far.add(disc, stars, stream, companion);

  const field = populate('blackhole', new AsteroidField({ shared, quality, ...LAYOUT.blackhole.rocks }));
  const k = [0.25, 0.6, 1][quality];
  const small = [createSmallRocks({ shared, kind: 'dark', count: 1500 * k, box: [3400, 1500, 3400], sizes: [0.7, 12], seed: 25, detail: [8, 4], power: 1.5, glow: 0.35, flow: hole.clone().multiplyScalar(16).toArray() })];
  // gas and grit on their way down; the closer to the hole, the faster and denser
  const gale = createGale({ shared, quality, flow: hole, color: [1, 0.66, 0.42], gain: 0.5, veils: 1.5 }), fall = new THREE.Vector3();
  for (const s of small) group.add(s.group);
  const rubble = createRubble({ shared, kind: 'dark', seed: 9 }); group.add(rubble.mesh, gale.group);
  return {
    sunDir, sunColor, sunIntensity: 4.2, exposure: 1, envIntensity: 1.6, field, rubble,
    dust: { gain: 1.1, density: 1.8, color: [1, 0.86, 0.74], ember: 0.05 },
    update(time, dt) {
      lens.set(rel.copy(H.pos).sub(eye)); at.copy(eye).divideScalar(HOLE.rs); const near = Math.min(3, 12000 / Math.max(2500, rel.length()));
      gale.drive(dt, fall.copy(rel).normalize(), 38 * near * near, 0.22 + 0.30 * near);
      disc.material.uniforms.uTime.value = time; stream.material.uniforms.uTime.value = time; companion.material.uniforms.uTime.value = time * 3;
    },
    dispose() { sky.dispose(); lens.dispose(); gale.dispose(); for (const s of small) s.dispose(); },
  };
}
