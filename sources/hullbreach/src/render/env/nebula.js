import * as THREE from 'three';
import { NOISE, blackbody } from './glsl.js';
import { bakeMilkyWay, createStars, createSun, skyMesh } from './sky.js';
import { AsteroidField, createRubble, createSmallRocks } from './rocks.js';
import { LAYOUT, populate } from './placement.js';
import { createBolts, createClouds } from './forces.js';
import { HAZARDS } from './hazards.js';

/** Hot young stars inside the cloud: position (nebula units, camera at 0), w = luminosity. */
const STARS = [[-0.62, 0.30, -1.20, 1.0], [0.98, 0.16, -0.74, 0.42], [0.42, 0.10, 1.30, 0.55], [-1.40, -0.30, 0.60, 0.30]];

const SPAN = 5.4;
/** The whole cloud is turned so that the main cluster lights the battle from the side. */
const YAW = 0.60;
const toWorld = (s) => new THREE.Vector3(s[0], s[1], s[2]).applyAxisAngle(new THREE.Vector3(0, 1, 0), YAW);

/** Coarse cloud field in a box around the camera: r signed dust level, gba the coordinate for finer noise. */
function bakeField(baker, noise, stars, size) {
  return baker.volume(size, `${NOISE}
uniform vec4 uStar[4];
void main(){
  vec3 p = (cell()-0.5)*${SPAN.toFixed(2)}; float cav = 0.0, shell = 0.0; vec3 q = p;
  /* every star clears a bubble; noise is compressed along the radiation there, so the walls grow pillars pointing at the star */
  for (int i=0;i<4;i++){
    vec3 d = p-uStar[i].xyz; float l = length(d)+1e-3, r = 0.36+0.50*sqrt(uStar[i].w); vec4 h = texture(uNoise,p*0.23+float(i)*0.3); float x = l/r + (i==0?0.6:1.15)*h.g + (i==0?0.1:0.5)*texture(uNoise,p*0.12+h.r*0.2+float(i)*0.17).a;
    cav = max(cav, 1.0-smoothstep(0.55,1.05,x)); shell = max(shell, exp(-pow((x-1.22)/0.30,2.0))*(0.45+0.55*uStar[i].w)); q -= d/l*(l-r)*0.72*exp(-pow((l-r)/(r*0.62),2.0));
  }
  vec3 w = vnoise(q*0.19+0.31)*0.50; vec4 a = texture(uNoise, q*0.115+w*0.30+0.17), b = texture(uNoise, ROT*q*0.47+w*0.6+0.6);
  float f = -0.26 + a.r*1.70 + b.r*0.62 + 0.15*(1.0-abs(b.g)*3.6) + 0.46*shell - 1.0*cav;
  f -= 1.2*(1.0-smoothstep(0.35,1.05,length(p))); /* clear space around the battle */
  gl_FragColor = vec4(f, q);
}`, { uNoise: { value: noise }, uStar: { value: stars } }, { wrap: THREE.ClampToEdgeWrapping, mips: false });
}

/** How much radiation of each star reaches a cell. One lookup replaces a shadow march during the sky bake. */
function bakeLight(baker, field, stars, size) {
  return baker.volume(size, `precision highp sampler3D; uniform sampler3D uField; uniform vec4 uStar[4];
void main(){
  vec3 p = (cell()-0.5)*${SPAN.toFixed(2)}; vec4 T;
  for (int i=0;i<4;i++){ vec3 d = uStar[i].xyz-p; float o = 0.0; for (int k=0;k<20;k++) o += clamp(texture(uField, (p+d*(float(k)+0.5)/20.6)/${SPAN.toFixed(2)}+0.5).r*4.2,0.0,1.6); T[i] = exp(-o*length(d)/20.0*5.0); }
  gl_FragColor = T;
}`, { uField: { value: field }, uStar: { value: stars } }, { type: THREE.UnsignedByteType, wrap: THREE.ClampToEdgeWrapping, mips: false });
}

function bakeNebula(baker, noise, back, quality) {
  const stars = STARS.map((s) => new THREE.Vector4(...s)), field = bakeField(baker, noise, stars, [80, 112, 144][quality]), light = bakeLight(baker, field.texture, stars, [32, 48, 64][quality]);
  const sky = baker.cube([512, 768, 1024][quality], `${NOISE}
uniform vec4 uStar[4]; uniform sampler3D uField, uLight; uniform samplerCube uBack;
float dustAt(vec4 F){
  if (F.r < -0.42) return 0.0; vec3 q = F.gba;
  vec4 c = texture(uNoise, q*1.25+0.4), e = texture(uNoise, ROT*q*4.9+c.rga*0.25+0.2);
  return clamp((F.r + c.r*0.36 + (c.b-0.45)*0.26 + e.r*0.13 + (e.b-0.45)*0.13)*4.6,0.0,1.6);
}
void main(){
  vec3 wd = cubeDir(vUv), rd = vec3(wd.x*CY-wd.z*SY, wd.y, wd.x*SY+wd.z*CY); vec3 T = vec3(1.0), L = vec3(0.0); float storm = 0.0;
  float t = 0.26+0.004*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  for (int i=0;i<STEPS;i++){
    float dt = (1.45/float(STEPS))*(0.55+t*0.95); vec3 p = rd*(t+dt*0.5); t += dt; if (t > 2.62 || T.g < 0.015) break;
    vec4 F = texture(uField, p/${SPAN.toFixed(2)}+0.5); vec3 q = F.gba; float n = dustAt(F); vec4 l = texture(uLight, p/${SPAN.toFixed(2)}+0.5);
    float hot = 0.0, flux = 0.0; vec3 to = vec3(1e-5);
    for (int k=0;k<4;k++){ vec3 d = uStar[k].xyz-p; float r2 = dot(d,d); float f = uStar[k].w*l[k]/(r2+0.06); flux += f; hot += f*exp(-r2*2.4/uStar[k].w); to += d*f*f/sqrt(r2); } to = normalize(to);
    /* thin ionised gas: oxygen near the star, hydrogen further out; shock sheets show as filaments where they are seen edge-on */
    vec4 v = texture(uNoise, ROT*q*0.44+0.23), v2 = texture(uNoise, q*1.7+v.rga*0.35+0.7);
    float gas = max(0.0, 0.06+1.9*v.r+0.85*v2.g+0.6*(v2.b-0.45)); gas = gas*(0.45+0.9*gas)*smoothstep(0.26,0.7,t)*smoothstep(2.62,1.9,t);
    float sh = v.a+0.30*v2.r+0.05*v2.g, s1 = exp(-pow(sh/0.012,2.0)), s2 = exp(-pow((sh-0.030)/0.016,2.0));
    vec3 em = gas*(vec3(0.040,0.175,0.225)*hot*1.15 + vec3(0.250,0.066,0.052)*max(flux-hot*1.1,0.0)*0.66 + vec3(0.012,0.009,0.012));
    em += (vec3(0.10,0.46,0.52)*s1 + vec3(0.75,0.16,0.10)*s2)*(0.10+gas)*(0.10+0.70*flux);
    if (n > 0.003){
      /* ionisation front: the lit skin of a dust cloud, brightest where the density climbs away from the star */
      float n2 = dustAt(texture(uField, (p+to*0.030)/${SPAN.toFixed(2)}+0.5)); float face = clamp((n-n2)*1.4+0.06,0.0,1.0), skin = exp(-n2*2.4);
      em += n*flux*(vec3(1.00,0.58,0.31)*face*skin*3.1 + vec3(0.70,0.21,0.09)*skin*0.26 + vec3(0.19,0.115,0.080)*0.09);
      em += n*vec3(0.008,0.0055,0.0055);
    }
    vec3 k3 = vec3(0.74,1.0,1.30)*(n*15.0+gas*0.10); vec3 tr = exp(-k3*dt);
    L += T*em*(1.0-tr)/max(k3,1e-4); storm += T.g*(n+gas*0.3)*dt*smoothstep(0.5,1.2,t); T *= tr;
  }
  float lum = dot(L,vec3(0.3,0.5,0.2)); L *= GAIN*lum/(lum+0.050); /* keeps the dark lanes black */
  gl_FragColor = vec4(max(L + texture(uBack, wd).rgb*T,0.0), storm*2.2);
}`, { uNoise: { value: noise }, uStar: { value: stars }, uField: { value: field.texture }, uLight: { value: light.texture }, uBack: { value: back } }, { defines: { STEPS: [70, 100, 130][quality], GAIN: '1.55', CY: Math.cos(YAW).toFixed(5), SY: Math.sin(YAW).toFixed(5) } });
  light.dispose(); field.dispose();
  return sky;
}

export function nebula(ctx) {
  const { baker, noise, quality, far, shared, group } = ctx;
  const galaxy = [0.3, 0.55, 0.78], back = bakeMilkyWay(baker, noise, 256, { pole: galaxy, centre: [0.8, -0.5, 0.0], gain: 0.5 });
  const sky = bakeNebula(baker, noise, back.texture, quality); back.dispose();
  const sunDir = toWorld(STARS[0]).normalize(), sunColor = new THREE.Color(0.80, 0.89, 1);
  // Discharges deep inside the clouds: three independent sites, each a short burst of strokes
  const flash = Array.from({ length: 3 }, () => ({ value: new THREE.Vector4(0, 1, 0, 0) }));
  far.add(skyMesh(sky.texture, noise, { grain: 0.10, uniforms: { uF0: flash[0], uF1: flash[1], uF2: flash[2] }, extra: `
  vec4 F[3]; F[0]=uF0; F[1]=uF1; F[2]=uF2;
  for (int i=0;i<3;i++) if (F[i].w > 0.001){ float a = 1.0-dot(d,F[i].xyz); if (a < 0.06){ vec3 q = d+0.03*vnoise(d*2.3+F[i].xyz); float g = exp(-(1.0-dot(normalize(q),F[i].xyz))*150.0) + 0.35*exp(-a*900.0); float c = 1.0-abs(texture(uNoise,q*2.1+F[i].xyz*3.0).r)*7.0; col += vec3(0.60,0.72,1.0)*F[i].w*g*(0.25+1.2*s.a)*(0.6+0.8*sat(c)); } }` }));
  far.children[0].material.fragmentShader = far.children[0].material.fragmentShader.replace('uniform samplerCube uSky;', 'uniform vec4 uF0, uF1, uF2; uniform samplerCube uSky;');

  // Embedded cluster stars and a thinned field in front of the clouds
  far.add(createStars({ count: [1200, 2600, 4200][quality], seed: 12, pole: galaxy, gain: 0.85, band: 0.1 }));
  far.add(clusterStars(quality));
  far.add(createSun({ dir: sunDir, color: sunColor, noise, radius: 0.0021, gain: 120, halo: 1.6 }));

  const field = populate('nebula', new AsteroidField({ shared, quality, ...LAYOUT.nebula.rocks }));
  const k = [0.25, 0.6, 1][quality], small = [createSmallRocks({ shared, kind: 'dark', count: 1300 * k, box: [4200, 2600, 4200], sizes: [0.8, 16], seed: 15, detail: [8, 4], power: 1.6 })];
  for (const s of small) group.add(s.group);
  const rubble = createRubble({ shared, kind: 'dark', seed: 4 }); group.add(rubble.mesh);
  const clouds = createClouds({ shared, clouds: HAZARDS.nebula[0].clouds, quality, lit: [0.50, 0.30, 0.24], shade: [0.040, 0.046, 0.062] }), bolts = createBolts({ shared }); group.add(clouds.mesh, bolts.mesh);
  const site = (n) => { let h = Math.sin(n * 127.1 + 3.7) * 43758.5453; return h - Math.floor(h); };
  return {
    sunDir, sunColor, sunIntensity: 3.6, exposure: 1, envIntensity: 1.25, field, rubble,
    dust: { gain: 0.9, density: 1.3, color: [1, 0.90, 0.82] },
    react(name, e) { if (name === 'lightning') { bolts.strike(e.from, e.to); clouds.strike(e.from); } },
    update(time, dt) {
      clouds.update(time, dt); bolts.update(time);
      flash.forEach((f, i) => {
        const T = 5.3 + i * 2.9, n = Math.floor(time / T), t = time - n * T, s = n * 7 + i * 131, on = site(s) < 0.75;
        const y = site(s + 1) * 1.5 - 0.75, a = site(s + 2) * 6.2832, q = Math.sqrt(1 - y * y); f.value.set(Math.cos(a) * q, y, Math.sin(a) * q, 0);
        if (!on) return; const t0 = site(s + 3) * (T - 1.2); let e = 0;
        for (let k = 0; k < 4; k++) { const d = t - t0 - k * (0.07 + 0.16 * site(s + 4 + k)); if (d > 0) e += Math.exp(-d * 13) * (0.4 + 0.6 * site(s + 9 + k)); }
        f.value.w = e * (0.5 + 0.8 * site(s + 20));
      });
    },
    dispose() { sky.dispose(); clouds.dispose(); bolts.dispose(); for (const s of small) s.dispose(); },
  };
}

/** Bright members around each ionising star, so the cavities read as star nurseries. */
function clusterStars(quality) {
  const s = createStars({ count: [60, 90, 130][quality], seed: 91, gain: 2.2, band: 0 }), p = s.geometry.attributes.position, c = s.geometry.attributes.star, v = new THREE.Vector3(), b = blackbody(17000);
  for (let i = 0; i < p.count; i++) {
    const k = i % 10 < 6 ? 0 : i % 10 < 8 ? 1 : i % 10 < 9 ? 2 : 3; v.fromBufferAttribute(p, i).multiplyScalar(0.03 + 0.20 * ((i * 0.618) % 1) ** 1.8).add(toWorld(STARS[k])).normalize(); p.setXYZ(i, v.x, v.y, v.z);
    c.setXYZW(i, b[0] * 1.1, b[1] * 1.1, b[2] * 1.15, c.getW(i) * (i < 14 ? 26 : 4) + 0.05);
  }
  return s;
}
