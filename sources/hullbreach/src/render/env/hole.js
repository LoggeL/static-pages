import * as THREE from 'three';
import { FULL_VERT, NOISE } from './glsl.js';
import { fullscreen } from './bake.js';
import { HOLE } from './hazards.js';

/**
 * Light paths around a Schwarzschild hole for an observer at any distance. A ray stays in a plane, and its path u(phi) = rs/r depends only on its impact
 * parameter b. All paths are integrated once from infinity, an observer at distance D (in rs) joins the path of his ray at the phase where u = 1/D. The shader
 * then finds every disc crossing by lookup, including the images above, below and around the shadow, without marching.
 *   path:  x = b (dense around the shadow edge), y = phi, r = u, g = du/dphi
 *   bend:  x = b, total deflection of rays that escape
 *   phase: x = angle to the hole folded into 0..90 degrees, y = sqrt(u0/UTOP), phase of the observer minus that angle
 */
const PHI = 11.4, UMAX = 1.2, BC = 1.5 * Math.sqrt(3), BM = 60, UTOP = 0.64;
const RK = 4, f = (x) => 1.5 * x * x - x;
function integrate() {
  const W = 768, H = 384, path = new Uint16Array(W * H * 2), bend = new Uint16Array(W), half = THREE.DataUtils.toHalfFloat, h = PHI / (H - 1) / RK;
  for (let i = 0; i < W; i++) {
    const s = (i + 0.5) / W * 2 - 1, b = Math.max(0.02, s < 0 ? BC + BC * s * s * s : BC + (BM - BC) * s * s * s); let u = 0, w = 1 / b, phi = 0, dead = 0, end = 0;
    for (let j = 0; j < H; j++) {
      const o = (j * W + i) * 2; path[o] = half(dead ? (dead > 0 ? UMAX : -0.05) : Math.min(UMAX, Math.max(-0.05, u))); path[o + 1] = half(dead ? 0 : Math.max(-4, Math.min(4, w)));
      for (let k = 0; k < RK && !dead; k++) {
        const k1 = f(u), k2 = f(u + h / 2 * w), k3 = f(u + h / 2 * (w + h / 2 * k1)), k4 = f(u + h * (w + h / 2 * k2)), pu = u; u += h * (w + h / 6 * (k1 + k2 + k3)); w += h / 6 * (k1 + 2 * k2 + 2 * k3 + k4); phi += h;
        if (u <= 0) { end = phi - h * u / (u - pu); dead = -1; } else if (u > UMAX) dead = 1;
      }
    }
    bend[i] = half(dead < 0 ? Math.min(30, end - Math.PI) : 0);
  }
  const PW = 64, PH = 48, phase = new Uint16Array(PW * PH), g = 0.02;
  for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) {
    const v = (j + 0.5) / PH, u0 = v * v * UTOP, a = Math.max(1e-3, (i + 0.5) / PW * Math.PI / 2); let u = u0, w = -u0 * Math.sqrt(1 - u0) / Math.tan(a), phi = 0, pu = u;
    for (let k = 0; k < 900 && u > 0; k++) { pu = u; const k1 = f(u), k2 = f(u + g / 2 * w), k3 = f(u + g / 2 * (w + g / 2 * k1)), k4 = f(u + g * (w + g / 2 * k2)); u += g * (w + g / 6 * (k1 + k2 + k3)); w += g / 6 * (k1 + 2 * k2 + 2 * k3 + k4); phi += g; }
    phase[j * PW + i] = half(Math.max(-1, Math.min(8, phi - g * u / (u - pu) - a)));
  }
  const tex = (data, w, hh, format) => { const t = new THREE.DataTexture(data, w, hh, format, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  return { path: tex(path, W, H, THREE.RGFormat), bend: tex(bend, W, 1, THREE.RedFormat), phase: tex(phase, PW, PH, THREE.RedFormat) };
}

const LENS = /* glsl */`
uniform sampler2D uBend, uPhase; uniform vec3 uHole; uniform float uCrit, uD, uG; /* uG = sqrt(1-1/D) */
float bX(float b){ return b < ${BC.toFixed(5)} ? 0.5-0.5*pow(1.0-b/${BC.toFixed(5)},1.0/3.0) : 0.5+0.5*pow(min(1.0,(b-${BC.toFixed(5)})/${(BM - BC).toFixed(5)}),1.0/3.0); }
float phase(float a){ float q = min(a,3.14159265-a); return textureLod(uPhase, vec2(q*0.63661977,sqrt(1.0/(uD*${UTOP.toFixed(2)}))),0.0).r; }
float deflect(float a){ if (a >= 1.5707963) return phase(a); if (a < uCrit) return 0.0; float b = uD*sin(a)/uG; return textureLod(uBend,vec2(bX(b),0.5),0.0).r*min(1.0,${BM.toFixed(1)}/b)-phase(a); }
/* direction a view ray comes from after passing the hole */
vec3 unbend(vec3 d, out float a, out float defl){ float c = clamp(dot(d,uHole),-1.0,1.0); vec3 p = d-uHole*c; float s = length(p); p /= max(s,1e-6); a = atan(s,c); defl = deflect(a); float t = a-defl; return uHole*cos(t)+p*sin(t); }
`;

/** Shared uniforms of everything that light bends around. set(pos of the hole relative to the eye in metres) */
export function createLens() {
  const t = integrate(), U = { uPath: { value: t.path }, uBend: { value: t.bend }, uPhase: { value: t.phase }, uHole: { value: new THREE.Vector3(0, 0, -1) }, uCrit: { value: 0.07 }, uD: { value: 34 }, uG: { value: 1 } };
  return { U, set(rel) {
    const D = Math.max(1.6, rel.length() / HOLE.rs); U.uHole.value.copy(rel).normalize(); U.uD.value = D; U.uG.value = Math.sqrt(1 - 1 / D); U.uCrit.value = Math.asin(Math.min(1, BC * U.uG.value / D));
  }, dispose() { t.path.dispose(); t.bend.dispose(); t.phase.dispose(); } };
}

/** Vertex code for createStars: the inverse lens. Image 0 lies outside the Einstein ring, image 1 is squeezed against the shadow on the other side. */
export const STAR_LENS = `${LENS.replace(/\/\* direction a view ray[\s\S]*$/, '')}
vec4 bend(vec3 d){ float c = clamp(dot(d,uHole),-1.0,1.0); vec3 p = d-uHole*c; float s = length(p); p /= max(s,1e-6); float b = atan(s,c); float lo = uCrit*1.0005, hi = 3.1415; if (image > 0.5) b = -b;
  for (int i=0;i<20;i++){ float m = 0.5*(lo+hi); if (m-deflect(m) < b) lo = m; else hi = m; }
  float a = 0.5*(lo+hi), e = 0.002; float g0 = max(a-e,uCrit*1.0004); float slope = (a+e-deflect(a+e)-(g0-deflect(g0)))/(a+e-g0);
  float mag = clamp(abs(sin(a)/max(abs(sin(b)),1e-3))/max(slope,0.05), 0.0, 14.0); if (image > 0.5 && a < uCrit*1.02) mag = 0.0; return vec4(uHole*cos(a)+p*sign(b)*sin(a), mag); }`;

export function createHole({ noise, sky, lens, axis, quality }) {
  const mat = new THREE.ShaderMaterial({
    vertexShader: FULL_VERT, depthTest: false, depthWrite: false, defines: { LAYERS: [1, 2, 3][quality], ORDERS: quality ? 3 : 2 },
    uniforms: { ...lens.U, uNoise: { value: noise }, uSky: { value: sky }, uAxis: { value: axis }, uTime: { value: 0 } },
    fragmentShader: `${NOISE}${LENS}
uniform samplerCube uSky; uniform sampler2D uPath; uniform vec3 uAxis; uniform float uTime; varying vec3 vDir;
const float PHI = ${PHI.toFixed(3)}, RIN = ${HOLE.inner.toFixed(2)}, ROUT = ${HOLE.outer.toFixed(2)};
float look(float b, float phi){ return texture(uPath, vec2(bX(b), phi/PHI*(383.0/384.0)+0.5/384.0)).r; }
vec3 heat(float t){ /* black body colour, t = T / 6000 K, brightest channel near 1 */
  vec3 c = mix(vec3(1.0,0.20,0.03), vec3(1.0,0.46,0.16), smoothstep(0.25,0.55,t)); c = mix(c, vec3(1.0,0.72,0.46), smoothstep(0.55,0.85,t)); c = mix(c, vec3(1.0,0.90,0.82), smoothstep(0.85,1.25,t)); return mix(c, vec3(0.74,0.85,1.0), smoothstep(1.25,2.2,t)); }
void main(){
  vec3 rd = normalize(vDir); float a, defl; vec3 src = unbend(rd, a, defl); float px = max(length(fwidth(rd)),1e-5);
  float shadow = smoothstep(-0.6*px, 0.6*px, a-uCrit);
  vec3 bg = textureLod(uSky, src, clamp(log2(1.0+abs(defl)*1.2), 0.0, 5.0)).rgb*shadow*mix(1.0,0.35,smoothstep(0.9,3.0,defl));
  vec3 col = vec3(0.0); float T = 1.0, wide = uCrit/0.0754, dim = pow(wide,-0.4); /* the eye closes a little when the disc fills the view */
  vec3 o = -uHole, p = normalize(rd-uHole*dot(rd,uHole)+1e-7); float oN = dot(o,uAxis), pN = dot(p,uAxis); float b = uD*sin(a)/uG, run = a < 1.5707963 ? 1.0 : -1.0, start = min(a,3.14159265-a)+phase(a); /* a ray that leads away follows the same path backwards */
  /* conserved angular momentum of the ray about the disc axis, for the Doppler factor */
  float lz = dot(cross(o*uD, rd),uAxis)/uG;
  vec3 e1 = normalize(o-uAxis*oN), e2 = cross(uAxis,e1);
  float ph0 = atan(-oN, pN); if (ph0 < 0.0) ph0 += 3.14159265;
  for (int k=0;k<ORDERS;k++){
    float phi = ph0+float(k)*3.14159265, at = start+run*phi; if (at > PHI || at < 0.0) break;
    vec2 L = texture(uPath, vec2(bX(b), at/PHI*(383.0/384.0)+0.5/384.0)).rg*vec2(1.0,run); float u = L.r; if (k > 0 && a < uCrit*0.995) break;
    if (u <= 0.058 || u > 0.5) continue; float r0 = 1.0/u;
    float cs = cos(phi), sn = sin(phi); vec3 P0 = (o*cs+p*sn)*r0; vec3 Pd = (p*cs-o*sn)*r0 - (o*cs+p*sn)*L.g*r0*r0; float climb = dot(Pd,uAxis);
    /* footprint of a pixel on the disc along the radius, relative to r: picks the mip level of the streaks */
    float foot = abs(look(uD*sin(a+px)/uG, at+run*px)-u)*r0 + px*length(P0-o*uD)/r0*0.7; float lod = log2(foot*128.0+1e-5);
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
    col += T*em*thin*dim; T *= 1.0-op*(k==0?0.93:0.8);
  }
  /* rays that circle the hole pile up in a hairline ring at the edge of the shadow */
  float ringW = max(0.00035*wide, px*0.6); float ring = exp(-pow((a-uCrit*1.004)/ringW,2.0))*0.00035*wide/ringW; float side = 1.0/pow(clamp(1.0+0.20*lz/2.6*1.6,0.45,2.0),3.0); col += T*vec3(1.0,0.82,0.62)*ring*7.0*side/sqrt(wide);
  /* hot corona hugging the inner disc */
  col += vec3(1.0,0.62,0.34)*0.035*exp(-max(a-uCrit,0.0)*13.0/wide)*shadow;
  col += bg*T*shadow;
  gl_FragColor = vec4(col, 1.0);
}` });
  return fullscreen(mat, 0);
}
