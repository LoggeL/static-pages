import * as THREE from 'three';
import { rng } from '../../math.js';
import { FULL_VERT, NOISE, blackbody } from './glsl.js';
import { fullscreen } from './bake.js';

const v = (a) => new THREE.Vector3(...a).normalize();

/** Unresolved starlight of the galactic disc with dust lanes, baked into a cube. */
export function bakeMilkyWay(baker, noise, size, { pole = [0.35, 0.8, 0.48], centre = [0.7, -0.1, -0.7], gain = 1, warm = [1, 0.8, 0.6], cool = [0.62, 0.74, 1] } = {}) {
  const P = v(pole), C = v(centre); C.addScaledVector(P, -C.dot(P)).normalize();
  return baker.cube(size, `${NOISE}
uniform vec3 uPole, uCentre, uWarm, uCool; uniform float uGain;
void main(){
  vec3 d = cubeDir(vUv);
  vec3 w = vnoise(d*0.27+0.2)*0.10 + vnoise(d*0.9+0.6)*0.035;
  vec3 q = normalize(d + w);
  float b = dot(q, uPole), l = dot(q, uCentre), lon = 0.5+0.5*l;
  float bulge = exp(-dot(vec2(b*2.7,1.0-l),vec2(b*2.7,1.0-l))*7.0);
  float disc = exp(-abs(b)/mix(0.085,0.13,lon))*mix(0.20,0.75,lon*lon) + 0.95*bulge + 0.05*exp(-abs(b)/0.35);
  /* star clouds: knots of unresolved light at several scales */
  float grainy = texture(uNoise,d*2.9+0.1).b-0.45, knots = texture(uNoise,ROT*d*8.0).b-0.45;
  float cloud = max(0.12, 0.85 + 0.9*fbm8(d*0.8+0.4) + 0.75*grainy + 0.35*knots);
  /* the dust layer is thinner than the stars and breaks up into filaments that point away from the plane */
  float f = fbm12(vec3(d*0.62)+w*2.2+0.13), fil = 1.0-abs(fbm12(d*1.15+w*2.4+0.55))*3.0;
  float lane = exp(-pow(abs(b+0.010+0.03*fbm8(d*0.5+0.9))/0.050,1.3));
  float tau = 3.0*lane*smoothstep(-0.30,0.30,f+0.12) + 1.5*exp(-abs(b)/0.15)*sat(fil)*smoothstep(-0.15,0.35,f+0.05);
  vec3 ext = exp(-tau*vec3(0.80,1.0,1.26)*mix(0.55,1.0,lon));
  vec3 col = mix(uCool, uWarm, sat(bulge*0.9+0.35*lon))*disc*cloud*ext;
  float ha = smoothstep(0.36,0.62,fbm8(d*2.2+0.8)+0.25+0.2*knots)*exp(-abs(b)/0.05);
  col += vec3(1.0,0.32,0.38)*ha*0.14*ext;
  gl_FragColor = vec4(max(col*uGain*0.17, 0.0), 0.0);
}`, { uNoise: { value: noise }, uPole: { value: P }, uCentre: { value: C }, uWarm: { value: new THREE.Vector3(...warm) }, uCool: { value: new THREE.Vector3(...cool) }, uGain: { value: gain } });
}

/** Draws a baked cube. Fine noise is added in screen space so zooming in stays sharp. */
export function skyMesh(cube, noise, { grain = 0.25, extra = '', uniforms = {} } = {}) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: FULL_VERT, depthTest: false, depthWrite: false,
    uniforms: { uSky: { value: cube }, uNoise: { value: noise }, uTime: { value: 0 }, uGrain: { value: grain }, ...uniforms },
    fragmentShader: `${NOISE}
uniform samplerCube uSky; uniform float uTime, uGrain; varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir); vec4 s = texture(uSky, d); vec3 col = s.rgb;
  ${grain > 0 ? 'col *= 1.0 + uGrain*(texture(uNoise, d*9.0).r + 0.5*texture(uNoise, d.zxy*31.0).g);' : ''}
  ${extra}
  gl_FragColor = vec4(max(col,0.0), 1.0);
}` });
  return fullscreen(mat, 0);
}

/**
 * Stars as points. Magnitudes follow the real counts (about 3.2 times more stars per magnitude), colours come from black body
 * temperatures, and the disc of a bright star grows only because its Gaussian profile is cut later.
 */
export function createStars({ count, seed, pole = [0.35, 0.8, 0.48], gain = 1, band = 0.5, vertex = '', uniforms = {}, copies = 1 }) {
  const r = rng(seed), P = v(pole), pos = new Float32Array(count * 3 * copies), col = new Float32Array(count * 4 * copies), image = new Float32Array(count * copies);
  const d = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    do {
      const z = r.range(-1, 1), a = r.range(0, Math.PI * 2), s = Math.sqrt(1 - z * z); d.set(Math.cos(a) * s, z, Math.sin(a) * s);
    } while (r() > 1 - band + band * Math.exp(-Math.abs(d.dot(P)) / 0.17));
    const m = Math.max(-1.2, 6.9 + Math.log10(1 - r()) / 0.51), flux = 10 ** (-0.4 * m);
    const hot = r(); const t = m < 2.4 ? (hot < 0.62 ? r.range(8500, 21000) : hot < 0.8 ? r.range(5200, 7400) : r.range(3300, 4300)) : (hot < 0.3 ? r.range(7500, 14000) : hot < 0.72 ? r.range(5000, 7200) : r.range(3400, 4900));
    const c = blackbody(t), l = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;
    for (let k = 0; k < copies; k++) {
      const j = i + k * count; pos.set([d.x, d.y, d.z], j * 3); col.set([c[0] / l, c[1] / l, c[2] / l, flux * 7 * gain], j * 4); image[j] = k;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('star', new THREE.BufferAttribute(col, 4)); g.setAttribute('image', new THREE.BufferAttribute(image, 1));
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, uniforms: { uPx: { value: 1 }, ...uniforms },
    vertexShader: `attribute vec4 star; attribute float image; uniform float uPx; varying vec3 vCol; varying vec2 vS; varying float vF;
${vertex || 'vec4 bend(vec3 d){ return vec4(d, 1.0); }'}
void main(){
  vec4 b = bend(position); float f = star.a*b.w;
  vCol = star.rgb; vF = f;
  gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*b.xyz, 1.0); gl_Position.z = 0.0;
  float sig = 0.62*uPx, rad = sig*sqrt(2.0*log(max(f,0.0021)/0.002)) + 0.8;
  gl_PointSize = 2.0*rad; vS = vec2(rad, 0.5/(sig*sig));
  if (f < 0.0025) gl_Position = vec4(2.0,2.0,2.0,1.0);
}`,
    fragmentShader: 'varying vec3 vCol; varying vec2 vS; varying float vF; void main(){ vec2 p=(gl_PointCoord*2.0-1.0)*vS.x; float i=min(vF*exp(-dot(p,p)*vS.y),24.0); gl_FragColor=vec4(mix(vCol,vec3(1.0),min(i*0.05,0.5))*i,1.0); }',
  });
  const p = new THREE.Points(g, mat); p.frustumCulled = false; p.renderOrder = 1; p.matrixAutoUpdate = false;
  return p;
}

/** Sun disc with limb darkening. The pipeline adds glare; this only paints the disc and a tight aureole. */
export function createSun({ dir, color, radius = 0.0047, gain = 90, granules = 0, noise, halo = 1, order = 2 }) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false,
    uniforms: { uDir: { value: dir }, uColor: { value: new THREE.Vector3(color.r, color.g, color.b) }, uR: { value: radius }, uGain: { value: gain }, uGran: { value: granules }, uHalo: { value: halo }, uNoise: { value: noise }, uTime: { value: 0 } },
    vertexShader: `uniform vec3 uDir; uniform float uR; varying vec2 vP;
void main(){ vec3 c = mat3(viewMatrix)*uDir; vec3 u = normalize(cross(c, abs(c.y)<0.9?vec3(0,1,0):vec3(1,0,0))), w = cross(u,c); vP = position.xy*16.0;
  gl_Position = projectionMatrix*vec4(c + (u*vP.x + w*vP.y)*uR, 1.0); gl_Position.z = 0.0; }`,
    fragmentShader: `${NOISE}
uniform vec3 uColor; uniform float uGain, uGran, uTime, uHalo, uR; varying vec2 vP;
void main(){
  float r = length(vP), w = max(fwidth(r), 1e-4); float disc = 1.0-smoothstep(1.0-w,1.0+w,r); float mu = sqrt(max(0.0,1.0-r*r));
  vec3 limb = pow(vec3(max(mu,0.02)), vec3(0.32,0.5,0.75)); vec3 c = uColor*uGain*limb;
  if (uGran > 0.0){
    vec3 n = vec3(vP, mu); vec3 q = n*0.42 + vec3(uTime*0.0011,0.0,0.0);
    float g = texture(uNoise,q*2.3+uTime*0.0016).b, big = fbm8(q*0.9), fil = 1.0-abs(fbm8(q*1.3+0.3+uTime*0.0006))*4.0;
    float spot = smoothstep(0.17,0.34,big);
    c *= mix(1.0, (0.62+0.75*g)*(1.0+0.7*sat(fil))*(1.0-0.72*spot), uGran);
  }
  float edge = smoothstep(16.0,6.0,r);
  float h = uHalo*edge*(0.020/(pow(max(r-0.96,0.05),1.6)+0.08));
  if (uGran > 0.0){ vec2 a = vP/max(r,1e-3); h *= 0.55+1.5*sat(0.5+1.6*fbm8(vec3(a*0.35, r*0.03-uTime*0.0008))); }
  gl_FragColor = vec4(c*disc + uColor*uGain*0.10*h*(1.0-disc), disc);
}` });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false;
  return m;
}
