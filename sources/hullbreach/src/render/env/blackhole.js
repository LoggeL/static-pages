import * as THREE from 'three';
import { FULL_VERT, NOISE } from './glsl.js';
import { fullscreen } from './bake.js';
import { bakeMilkyWay, createStars, createSun } from './sky.js';
import { AsteroidField, createRubble, createSmallRocks } from './rocks.js';
import { scatter } from './placement.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
/** Observer distance in Schwarzschild radii. */
const D = 34, PHI = 9.6, UMAX = 1.2;

/**
 * Light paths around a Schwarzschild hole for one observer distance. Every ray stays in a plane, so its path is u(phi) = rs/r and depends only
 * on the angle alpha between the view ray and the hole. Integrated once on the CPU; the shader then finds every disc crossing by lookup,
 * including the images above, below and around the shadow, without marching.
 *   path: x = alpha (dense around the shadow edge), y = phi, r = u, g = du/dphi
 *   bend: x = alpha, r = total deflection of rays that escape
 */
function integrate() {
  const W = 768, H = 320, path = new Uint16Array(W * H * 2), bend = new Float32Array(W), half = THREE.DataUtils.toHalfFloat;
  const run = (alpha, out) => {
    let u = 1 / D, w = u / Math.tan(alpha), phi = 0; const h = PHI / (H - 1) / 4, f = (x) => 1.5 * x * x - x; let end = NaN, dead = 0; const s0 = Math.sqrt(1 - 1 / D); w *= s0;
    for (let j = 0; j < H; j++) {
      if (out) { out[(j * W + out.x) * 2] = half(dead ? (dead > 0 ? UMAX : -0.05) : Math.min(UMAX, Math.max(-0.05, u))); out[(j * W + out.x) * 2 + 1] = half(dead ? 0 : Math.max(-4, Math.min(4, w))); }
      for (let k = 0; k < 4 && !dead; k++) {
        const k1 = f(u), k2 = f(u + h / 2 * w), k3 = f(u + h / 2 * (w + h / 2 * k1)), k4 = f(u + h * (w + h / 2 * k2)), pu = u; u += h * (w + h / 6 * (k1 + k2 + k3)); w += h / 6 * (k1 + 2 * k2 + 2 * k3 + k4); phi += h;
        if (u <= 0) { end = phi - h * u / (u - pu); dead = -1; } else if (u > UMAX) dead = 1;
      }
    }
    return dead < 0 ? end : dead > 0 ? -1 : NaN;
  };
  let lo = 0.03, hi = 0.3; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (run(m) === -1) lo = m; else hi = m; } const crit = hi;
  // the texture coordinate uses a cube root around the critical angle
  for (let i = 0; i < W; i++) {
    const s = (i + 0.5) / W * 2 - 1, alpha = s < 0 ? crit + crit * s * s * s : crit + (Math.PI - crit) * s * s * s; path.x = i; const e = run(Math.min(Math.PI - 1e-4, Math.max(1e-4, alpha)), path);
    bend[i] = e > 0 ? e - (Math.PI - Math.min(Math.PI - 1e-4, alpha)) : 0; // an undeflected ray would turn through pi - alpha
  }
  const pt = new THREE.DataTexture(path, W, H, THREE.RGFormat, THREE.HalfFloatType), bh = new Uint16Array(W); for (let i = 0; i < W; i++) bh[i] = half(Math.min(30, bend[i]));
  const bt = new THREE.DataTexture(bh, W, 1, THREE.RedFormat, THREE.HalfFloatType); for (const t of [pt, bt]) { t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; }
  return { path: pt, bend: bt, crit };
}

const LENS = /* glsl */`
uniform sampler2D uBend; uniform vec3 uHole; uniform float uCrit;
float lensX(float a){ float d = a-uCrit; return 0.5+0.5*(d < 0.0 ? -pow(-d/uCrit,1.0/3.0) : pow(d/(3.14159265-uCrit),1.0/3.0)); }
/* direction a view ray comes from after passing the hole */
vec3 unbend(vec3 d, out float a, out float defl){ float c = clamp(dot(d,uHole),-1.0,1.0); vec3 p = d-uHole*c; float s = length(p); p /= max(s,1e-6); a = atan(s,c); defl = texture(uBend, vec2(lensX(a),0.5)).r; float t = a-defl; return uHole*cos(t)+p*sin(t); }
`;

function createHole({ noise, sky, lens, hole, axis, quality }) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: FULL_VERT, depthTest: false, depthWrite: false, defines: { LAYERS: [1, 2, 3][quality], ORDERS: quality ? 3 : 2 },
    uniforms: { uNoise: { value: noise }, uSky: { value: sky }, uPath: { value: lens.path }, uBend: { value: lens.bend }, uCrit: { value: lens.crit }, uHole: { value: hole }, uAxis: { value: axis }, uTime: { value: 0 } },
    fragmentShader: `${NOISE}${LENS}
uniform samplerCube uSky; uniform sampler2D uPath; uniform vec3 uAxis; uniform float uTime; varying vec3 vDir;
const float D = ${D.toFixed(1)}, PHI = ${PHI.toFixed(3)}, RIN = 2.7, ROUT = 13.5;
vec3 heat(float t){ /* black body colour, t = T / 6000 K, brightest channel near 1 */
  vec3 c = mix(vec3(1.0,0.20,0.03), vec3(1.0,0.46,0.16), smoothstep(0.25,0.55,t)); c = mix(c, vec3(1.0,0.72,0.46), smoothstep(0.55,0.85,t)); c = mix(c, vec3(1.0,0.90,0.82), smoothstep(0.85,1.25,t)); return mix(c, vec3(0.74,0.85,1.0), smoothstep(1.25,2.2,t)); }
void main(){
  vec3 rd = normalize(vDir); float a, defl; vec3 src = unbend(rd, a, defl); float px = max(length(fwidth(rd)),1e-5);
  float shadow = smoothstep(-0.6*px, 0.6*px, a-uCrit);
  vec3 bg = textureLod(uSky, src, clamp(log2(1.0+abs(defl)*1.2), 0.0, 5.0)).rgb*shadow*mix(1.0,0.35,smoothstep(0.9,3.0,defl));
  vec3 col = vec3(0.0); float T = 1.0;
  vec3 o = -uHole, p = normalize(rd-uHole*dot(rd,uHole)+1e-7); float oN = dot(o,uAxis), pN = dot(p,uAxis); float x = lensX(a);
  /* conserved angular momentum of the ray about the disc axis, for the Doppler factor */
  float lz = dot(cross(o*D, rd),uAxis)/sqrt(1.0-1.0/D);
  vec3 e1 = normalize(o-uAxis*oN), e2 = cross(uAxis,e1);
  float ph0 = atan(-oN, pN); if (ph0 < 0.0) ph0 += 3.14159265;
  for (int k=0;k<ORDERS;k++){
    float phi = ph0+float(k)*3.14159265; if (phi > PHI) break;
    vec4 L = texture(uPath, vec2(x, phi/PHI*(319.0/320.0)+0.5/320.0)); float u = L.r; if (k > 0 && a < uCrit*0.995) break;
    if (u <= 0.058 || u > 0.5) continue; float r0 = 1.0/u;
    float cs = cos(phi), sn = sin(phi); vec3 P0 = (o*cs+p*sn)*r0; vec3 Pd = (p*cs-o*sn)*r0 - (o*cs+p*sn)*L.g*r0*r0; float climb = dot(Pd,uAxis);
    /* footprint of a pixel on the disc along the radius, relative to r: picks the mip level of the streaks */
    float foot = abs(texture(uPath, vec2(lensX(a+px), phi/PHI*(319.0/320.0)+0.5/320.0)).r-u)*r0 + px*D/r0*0.7; float lod = log2(foot*128.0+1e-5);
    /* a few sheets above and below the mid-plane give the disc thickness and parallax */
    vec3 em = vec3(0.0); float op = 0.0;
    for (int j=0;j<LAYERS;j++){
      float h = LAYERS==1 ? 0.0 : (float(j)/float(LAYERS-1)*2.0-1.0)*0.030*r0; float dp = clamp(h/(abs(climb)<1e-3?1e-3:climb),-0.12,0.12); vec3 P = P0+Pd*dp; P -= uAxis*(dot(P,uAxis)-h); float r = length(P);
      if (r < RIN*0.8 || r > ROUT*1.1) continue;
      float ang = atan(dot(P,e2),dot(P,e1)), w = 0.707/(r*sqrt(r));
      /* gas orbits at Kepler speed; two phases are cross-faded so the shear never winds up the texture */
      float dens = 0.0; float per = 46.0;
      for (int m=0;m<2;m++){ float cyc = uTime/per+float(m)*0.5; float ft = fract(cyc); float th = ang - w*(ft-0.5)*per*0.55; float lane = floor(cyc)*0.37+float(m)*0.19;
        vec2 c = vec2(cos(th),sin(th)); float lr = log(r); vec3 q = vec3(c*(0.16+0.02*r), lr*1.25+lane), q2 = vec3(c*0.55, lr*4.6+lane);
        float n = textureLod(uNoise,q,max(lod+0.4,0.0)).r*1.25 + textureLod(uNoise,q2,max(lod+2.3,0.0)).g*0.95 + 0.42*textureLod(uNoise,vec3(c*1.5,lr*17.0+lane),max(lod+4.1,0.0)).a; dens += (1.0-abs(2.0*ft-1.0))*n; }
      float prof = smoothstep(RIN*0.93,RIN*1.22,r)*(1.0-smoothstep(ROUT*0.42,ROUT,r+dens*3.4));
      float d = max(0.0, prof*(0.62+1.75*dens)); d *= d*1.1+0.25;
      float beta = sqrt(0.5/max(r-1.0,0.6)); float g = sqrt(max(0.02,1.0-1.5/r))/(1.0+w*lz*0.97); g = clamp(g,0.35,1.9);
      float temp = 1.28*pow(RIN/r,0.72)*pow(max(1.0-sqrt(RIN*0.86/max(r,RIN*0.87)),0.0)*3.6,0.25)*(0.90+0.35*dens);
      float shine = pow(temp,2.6)*g*g*g; em += heat(temp*g)*shine*d*4.4; op += d*1.3;
    }
    em /= float(LAYERS); op = 1.0-exp(-op/float(LAYERS)*1.7); float thin = k==0 ? 1.0 : k==1 ? 0.95 : 0.8;
    col += T*em*thin; T *= 1.0-op*(k==0?0.93:0.8);
  }
  /* rays that circle the hole pile up in a hairline ring at the edge of the shadow */
  float ringW = max(0.00035, px*0.6); float ring = exp(-pow((a-uCrit*1.004)/ringW,2.0))*0.00035/ringW; float side = 1.0/pow(clamp(1.0+0.20*lz/2.6*1.6,0.45,2.0),3.0); col += T*vec3(1.0,0.82,0.62)*ring*7.0*side;
  /* hot corona hugging the inner disc */
  col += vec3(1.0,0.62,0.34)*0.035*exp(-max(a-uCrit,0.0)*13.0)*shadow;
  col += bg*T*shadow;
  gl_FragColor = vec4(col, 1.0);
}` });
  return fullscreen(mat, 0);
}

/** Gas torn off the companion star: a ribbon that leaves the star, swings round and feeds the rim of the disc. */
function createStream({ noise, from, hole, axis, starRadius }) {
  const N = 160, P0 = from.clone().multiplyScalar(26), H = hole.clone().multiplyScalar(D);
  const rim = new THREE.Vector3().crossVectors(axis, hole).normalize(), near = P0.clone().sub(H), c = new THREE.CubicBezierCurve3(P0, P0.clone().addScaledVector(near, -0.36).addScaledVector(axis, 1.6), H.clone().addScaledVector(near, 0.42).addScaledVector(axis, 1.0).addScaledVector(hole, -9), H.clone().addScaledVector(rim, near.dot(rim) > 0 ? 9.5 : -9.5).addScaledVector(hole, -7.5));
  const pos = [], tan = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) { const t = i / N, p = c.getPoint(t), d = c.getTangent(t), w = THREE.MathUtils.lerp(starRadius * 26 * 1.6, 0.85, t ** 0.6); for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); tan.push(d.x, d.y, d.z, w); uv.push(t, s); } if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('tangent4', new THREE.Float32BufferAttribute(tan, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const mat = new THREE.ShaderMaterial({ transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uNoise: { value: noise }, uTime: { value: 0 } },
    vertexShader: 'attribute vec4 tangent4; varying vec2 vU; varying vec3 vP; void main(){ vec3 s = normalize(cross(tangent4.xyz, normalize(position)))*tangent4.w; vU = uv; vP = position+s*uv.y; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*vP,1.0); gl_Position.z = 0.0; }',
    fragmentShader: `${NOISE}uniform float uTime; varying vec2 vU; varying vec3 vP;
void main(){
  /* long filaments: the noise is stretched along the flow and frayed towards the edges */
  float t = vU.x, s = vU.y, flow = t*2.1-uTime*0.0045; float bend = texture(uNoise,vec3(flow*0.55,0.3,t*0.4)).r*0.9; s += bend*(0.25+0.4*t); vec3 w = vnoise(vec3(flow*0.5,s*0.16,0.3))*0.28;
  float a = texture(uNoise,vec3(flow*0.30+w.x,s*0.42+w.y,t*0.3)).r, b = texture(uNoise,vec3(flow*0.75+w.y,s*1.5+w.z,0.4)).g, c = texture(uNoise,vec3(flow*1.7,s*3.9+w.x*2.0,0.8)).a;
  float body = exp(-pow(s/0.26,2.0)), veil = exp(-pow(s/0.62,2.0))*0.30; float str = pow(sat(1.0-abs(b+0.45*c)*2.3),2.0);
  float d = (body*(0.62+0.9*a+0.9*str) + veil*(0.35+1.2*str+1.1*a))*smoothstep(1.0,0.7,abs(vU.y)); d = max(0.0,d)*smoothstep(0.0,0.03,t)*smoothstep(1.0,0.82,t)*mix(1.25,0.75,smoothstep(0.0,0.6,t));
  vec3 col = mix(vec3(0.95,0.22,0.05),vec3(1.0,0.60,0.30),sat(d*0.95))*d*1.55; gl_FragColor = vec4(col, (1.0-exp(-d*0.9))*0.75); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 3; m.matrixAutoUpdate = false; return m;
}

export function blackhole(ctx) {
  const { baker, noise, quality, far, shared, group } = ctx;
  const hole = V(-0.37, 0.125, -0.92), galaxy = new THREE.Vector3().crossVectors(hole, V(0.55, 0.80, 0.1)).normalize().toArray();
  // the disc is seen nearly edge-on, 9 degrees above its plane, and leans a little
  const axis = new THREE.Vector3(0, 1, 0).addScaledVector(hole, -hole.y).normalize(); axis.multiplyScalar(Math.cos(0.17)).addScaledVector(hole, -Math.sin(0.17)).applyAxisAngle(hole, 0.30).normalize();
  const sunDir = V(0.86, 0.30, -0.42), sunColor = new THREE.Color(1, 0.80, 0.60), lens = integrate();
  const sky = bakeMilkyWay(baker, noise, [512, 768, 1024][quality], { pole: galaxy, centre: [-0.72, 0.42, -0.55], gain: 0.6 });
  const disc = createHole({ noise, sky: sky.texture, lens, hole, axis, quality }), lensU = { uBend: { value: lens.bend }, uHole: { value: hole }, uCrit: { value: lens.crit } };
  // Stars are displaced by the inverse lens: image 0 outside the Einstein ring, image 1 squeezed against the shadow on the other side
  const stars = createStars({ count: [2500, 6000, 9000][quality], seed: 61, pole: galaxy, gain: 1.35, copies: quality ? 2 : 1, uniforms: lensU, vertex: `${LENS.replace(/vec3 unbend[\s\S]*$/, '')}
vec4 bend(vec3 d){ float c = clamp(dot(d,uHole),-1.0,1.0); vec3 p = d-uHole*c; float s = length(p); p /= max(s,1e-6); float b = atan(s,c); float lo = uCrit*1.0005, hi = 3.1415; if (image > 0.5) b = -b;
  for (int i=0;i<22;i++){ float m = 0.5*(lo+hi); if (m-textureLod(uBend,vec2(lensX(m),0.5),0.0).r < b) lo = m; else hi = m; }
  float a = 0.5*(lo+hi), e = 0.002; float g1 = a+e-textureLod(uBend,vec2(lensX(a+e),0.5),0.0).r, g0 = max(a-e,uCrit*1.0004); float slope = (g1-(g0-textureLod(uBend,vec2(lensX(g0),0.5),0.0).r))/(a+e-g0);
  float mag = clamp(abs(sin(a)/max(abs(sin(b)),1e-3))/max(slope,0.05), 0.0, 14.0); if (image > 0.5 && a < uCrit*1.02) mag = 0.0; return vec4(uHole*cos(a)+p*sign(b)*sin(a), mag); }` });
  const companion = createSun({ dir: sunDir, color: sunColor, noise, radius: 0.0135, gain: 42, granules: 0.8, halo: 1.3, order: 4 });
  const stream = createStream({ noise, from: sunDir, hole, axis, starRadius: 0.0135 });
  far.add(disc, stars, stream, companion);

  const field = new AsteroidField({ shared, quality, kinds: ['dark'], seed: 88, glow: true });
  scatter(field, { count: 30, seed: 5, sizes: [14, 190, 1.1], spawn: ctx.spawn, kind: 'dark', speed: 4, heat: (r) => (r() < 0.45 ? r.range(0.4, 1) : 0), place: (r, p) => { const a = r.range(0, 6.2832), d = Math.sqrt(r.range(0.01, 1)) * 5600; p.set(Math.cos(a) * d, r.range(-900, 700), Math.sin(a) * d); } });
  const k = [0.25, 0.6, 1][quality];
  const small = [createSmallRocks({ shared, kind: 'dark', count: 1500 * k, box: [3400, 1500, 3400], sizes: [0.7, 12], seed: 25, detail: [8, 4], power: 1.5, glow: 0.35 })];
  for (const s of small) group.add(s.group);
  const rubble = createRubble({ shared, kind: 'dark', seed: 9 }); group.add(rubble.mesh);
  return {
    sunDir, sunColor, sunIntensity: 4.2, exposure: 1, envIntensity: 1.6, field, rubble,
    dust: { gain: 1.1, density: 1.8, color: [1, 0.86, 0.74], ember: 0.05 },
    update(time) { disc.material.uniforms.uTime.value = time; stream.material.uniforms.uTime.value = time; companion.material.uniforms.uTime.value = time * 3; },
    dispose() { sky.dispose(); lens.path.dispose(); lens.bend.dispose(); for (const s of small) s.dispose(); },
  };
}
