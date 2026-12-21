import * as THREE from 'three';
import { rng } from '../../math.js';
import { FULL_VERT, NOISE } from './glsl.js';
import { fullscreen } from './bake.js';

/** Ocean world seen from orbit. Far-scene unit is one kilometre. */
export const R = 6371, TOP = 6371 + 95;

const ATMO = /* glsl */`
const float R=${R.toFixed(1)}, RT=${TOP.toFixed(1)};
const vec3 BR=vec3(5.8e-3,13.0e-3,31.0e-3); const float BM=3.6e-3; const vec3 BO=vec3(0.65e-3,1.88e-3,0.085e-3);
vec3 dens(float h){ h=max(h,0.0); return vec3(exp(-h/8.2), exp(-h/1.4), max(0.0,1.0-abs(h-25.0)/15.0)); }
vec3 tau(vec3 o){ return BR*o.x + BM*1.1*o.y + BO*o.z; }
`;

function bakeTransmittance(baker) {
  return baker.target2D(256, 64, `${ATMO}
void main(){
  float s = vUv.x*2.0-1.0, mu = sign(s)*s*s; float h = vUv.y*vUv.y*(RT-R); float r = R+max(h,0.01);
  float sn = sqrt(max(0.0,1.0-mu*mu)); float dmin = mu<0.0 ? r*sn : r;
  float block = smoothstep(R-14.0, R+4.0, dmin);
  float b = r*mu, t1 = -b + sqrt(max(0.0, b*b - r*r + RT*RT)); vec3 o = vec3(0.0);
  for (int i=0;i<64;i++){ float t=(float(i)+0.5)/64.0*t1; float hh=sqrt(r*r+t*t+2.0*t*b)-R; o += dens(hh); }
  gl_FragColor = vec4(exp(-tau(o*t1/64.0))*block, 1.0);
}`, {});
}

/** r height, g cloud cover, b moisture, a high cirrus. */
function bakePlanet(baker, noise, size) {
  const r = rng(77), storms = [];
  for (let i = 0; i < 26; i++) {
    const lat = (r.chance(0.5) ? 1 : -1) * r.range(0.28, 0.98), lon = r.range(0, 6.283), s = i < 5 ? r.range(0.15, 0.2) : r.range(0.05, 0.14);
    storms.push(new THREE.Vector4(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon), s));
  }
  return baker.cube(size, `${NOISE}
uniform vec4 uStorm[26];
vec3 spin(vec3 p, vec3 k, float a){ float c=cos(a), s=sin(a); return p*c + cross(k,p)*s + k*dot(k,p)*(1.0-c); }
void main(){
  vec3 n = cubeDir(vUv);
  /* land */
  vec3 w = vnoise(n*0.35+0.11)*0.30 + vnoise(n*1.1+0.7)*0.07;
  float cont = texture(uNoise, n*0.17+w*0.5+0.62).r*1.35 + 0.42*texture(uNoise, n*0.5+w+0.21).g;
  float ridge = 1.0-abs(fbm8(n*0.8+w*0.6+0.45))*3.0;
  float isl = smoothstep(0.24,0.6,texture(uNoise,n*1.9+w).a+0.12)*0.16;
  float h = cont-0.165 + isl*0.8 + 0.10*sat(ridge)*smoothstep(-0.05,0.25,cont) + 0.07*fbm12(n*2.2+0.3);
  float moist = 0.80 + 1.5*fbm8(n*0.6+0.9) - 0.42*exp(-pow((abs(n.y)-0.42)/0.11,2.0)) + 0.30*exp(-pow(n.y/0.16,2.0));
  /* clouds: cyclones wind up a sheared flow, trade winds stretch it, warped noise tears it */
  vec3 q = n; float eye = 0.0, arm = 0.0;
  for (int i=0;i<26;i++){
    vec4 s = uStorm[i]; float d = length(n-s.xyz)/s.w; if (d > 3.2) continue;
    float e = exp(-d*d*0.62); q = spin(q, s.xyz, (s.y>0.0?1.0:-1.0)*e*(4.6+3.4*exp(-d*d*4.0)));
    arm = max(arm, e*(1.0-0.92*exp(-d*d*150.0*s.w/0.15))); 
  }
  float shear = sin(n.y*9.0)*0.09; q = spin(q, vec3(0,1,0), shear);
  vec3 z = q*vec3(1.0,1.85,1.0);
  vec3 cw = vnoise(z*0.42+0.33)*0.36 + vnoise(z*1.25+0.8)*0.13 + vnoise(z*4.1+0.2)*0.035;
  float a = fbm12(z*0.55+cw+0.05), b = fbm12(z*1.7+cw*1.8+0.6);
  float fil = 1.0-abs(fbm12(z*0.95+cw*1.5+0.27))*3.6;
  float belt = 0.20*exp(-pow(n.y/0.13,2.0)) + 0.17*smoothstep(0.42,0.70,abs(n.y)) - 0.20*exp(-pow((abs(n.y)-0.33)/0.12,2.0));
  float cov = 0.31 + 1.15*a + 0.62*b + 0.24*fil*smoothstep(-0.25,0.15,a) + belt + arm*0.40;
  float ci = 0.30 + 0.9*fbm12(vec3(q.x,q.y*3.4,q.z)*0.8+cw*2.2+0.51) + 0.22*arm + 0.4*belt;
  gl_FragColor = vec4(h*0.5+0.5, cov*0.6, moist, ci);
}`, { uNoise: { value: noise }, uStorm: { value: storms } }, { type: THREE.UnsignedByteType });
}

export function createOcean({ baker, noise, quality, up, sunDir, sunColor, sunGain, altitude = 900, spin }) {
  const map = bakePlanet(baker, noise, [512, 1024, 1536][quality]), lut = bakeTransmittance(baker);
  map.texture.anisotropy = 4;
  const mat = new THREE.ShaderMaterial({
    vertexShader: FULL_VERT, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    defines: { STEPS: [8, 12, 16][quality], HQ: quality > 0 ? 1 : 0 },
    uniforms: {
      uNoise: { value: noise }, uMap: { value: map.texture }, uLut: { value: lut.texture }, uPos: { value: new THREE.Vector3() }, uSun: { value: sunDir }, uTime: { value: 0 },
      uSunCol: { value: new THREE.Vector3(sunColor.r, sunColor.g, sunColor.b).multiplyScalar(sunGain) }, uRot: { value: new THREE.Matrix3() }, uCloudRot: { value: new THREE.Matrix3() },
    },
    fragmentShader: `${NOISE}${ATMO}
uniform samplerCube uMap; uniform sampler2D uLut; uniform vec3 uPos, uSun, uSunCol; uniform mat3 uRot, uCloudRot; uniform float uTime; varying vec3 vDir;
vec3 sunT(float r, float mu){ return texture(uLut, vec2(0.5+0.5*sign(mu)*sqrt(abs(mu)), sqrt(clamp((r-R)/(RT-R),0.0,1.0)))).rgb; }
float LOD;
vec4 N(vec3 n, float km, vec3 o){ float s = R/km; return textureLod(uNoise, n*s+o, LOD+log2(s*128.0)); }
vec4 M(vec3 n, float bias){ return textureLod(uMap, n, max(0.0, LOD+log2(float(textureSize(uMap,0).x)*0.64)+bias)); }
/* cloud opacity 0..1 and raw density at a unit direction in the cloud frame */
vec2 cloud(vec3 n, bool fine){
  vec4 m = M(n,-0.6); float cov = m.g/0.6;
  vec4 a = N(n, 760.0, vec3(0.13)); 
  float d = cov + a.r*0.42 + (a.b-0.45)*0.20;
  #if HQ
  if (fine){ vec4 b = N(ROT*n, 84.0, vec3(0.41)); d += b.r*0.19 + (b.b-0.45)*0.17; vec4 c = N(n.zxy, 13.0, vec3(0.77)); d += c.r*0.075+(c.b-0.45)*0.06; }
  #endif
  float body = sat((d-0.60)*1.9);
  /* open and closed convection cells in the thin decks */
  float deck = smoothstep(0.42,0.60,d)*(1.0-body); body = max(body, deck*0.34*smoothstep(0.38,0.75,a.b*0.5+0.5*N(n,190.0,vec3(0.2)).b));
  return vec2(body*(2.0-body), d);
}
vec3 inscatter(vec3 rd, float t0, float t1, bool ground, out vec3 trans){
  float mu = dot(rd,uSun); float pr = 0.0597*(1.0+mu*mu); const float g=0.78; float pm = 0.0796*(1.0-g*g)/pow(1.0+g*g-2.0*g*mu,1.5);
  vec3 o = vec3(0.0), L = vec3(0.0); float prev = 0.0; float len = t1-t0; trans = vec3(1.0);
  for (int i=0;i<STEPS;i++){
    float x = float(i+1)/float(STEPS);
    /* dense samples at the ground, or around the tangent point of a limb ray */
    float s = ground ? 1.0-(1.0-x)*(1.0-x) : 0.5+0.5*sign(x-0.5)*pow(abs(2.0*x-1.0),1.7);
    float tm = t0+len*0.5*(prev+s), dt = len*(s-prev); prev = s;
    vec3 p = uPos + rd*tm; float r = length(p); vec3 d = dens(r-R)*dt;
    vec3 seg = tau(d)*0.78; vec3 tr = trans*exp(-seg*0.5); trans *= exp(-seg);
    vec3 st = sunT(r, dot(p,uSun)/r);
    vec3 ms = (st*0.6+0.4*st.g)*0.085 + 0.0008; /* light bounced more than once, close to isotropic */
    L += tr*(d.x*BR*(st*pr+ms) + d.y*BM*(st*pm+ms*0.8));
  }
  return L*uSunCol*4.2;
}
void main(){
  vec3 rd = normalize(vDir); float b = dot(uPos,rd); vec3 pc = uPos-b*rd; float dc = length(pc);
  vec3 q = normalize(pc - rd*sqrt(max(0.0,(R-dc)*(R+dc)))); LOD = log2(max(length(dFdx(q)),length(dFdy(q)))+1e-7);
  if (b > 0.0 || dc > RT) discard;
  bool hit = dc < R; float half_ = sqrt((RT-dc)*(RT+dc)); float t0 = max(0.0,-b-half_), t1 = hit ? -b-sqrt((R-dc)*(R+dc)) : -b+half_;
  vec3 trans; vec3 L = inscatter(rd, t0, t1, hit, trans);
  vec3 col = vec3(0.0); float alpha = 1.0-dot(trans,vec3(0.33));
  if (hit){
    vec3 n = normalize(uPos+rd*t1); float cz = dot(n,uSun); vec3 st = sunT(R+0.5, cz); vec3 vd = -rd;
    vec3 m = uRot*n, sm = uRot*uSun, k = uCloudRot*n, sk = uCloudRot*uSun;
    vec4 g = M(m,-0.5); vec4 d1 = N(m, 620.0, vec3(0.3)), d2 = N(ROT*m, 58.0, vec3(0.6));
    float h = (g.r-0.5)*2.0 + d1.r*0.075 + d2.r*0.020 + N(m.zxy, 9.0, vec3(0.1)).r*0.006;
    float land = smoothstep(-0.0015,0.0015,h);
    float lat = abs(m.y), wet = g.b + d1.g*0.30;
    vec3 soil = mix(vec3(0.33,0.235,0.140), vec3(0.150,0.125,0.065), smoothstep(0.22,0.46,wet)); soil = mix(soil, vec3(0.050,0.072,0.026), smoothstep(0.42,0.64,wet)); soil = mix(soil, vec3(0.020,0.040,0.017), smoothstep(0.64,0.95,wet));
    float high = smoothstep(0.10,0.34,h+d2.r*0.05+d1.r*0.08); soil = mix(soil, vec3(0.19,0.155,0.125), high*0.8); soil *= 0.80+0.55*d1.a+0.42*d2.r+0.25;
    float river = smoothstep(0.030,0.004,abs(N(m,1500.0,vec3(0.45)).a+0.16*d2.g))*(1.0-high); soil = mix(soil, soil*vec3(0.30,0.45,0.42)+vec3(0.004,0.014,0.010), river*0.75);
    float snow = smoothstep(0.86,0.95,lat+max(h,0.0)*0.45+d1.r*0.10+d2.r*0.05); soil = mix(soil, vec3(0.62,0.66,0.70), snow);
    /* terrain relief lights up under a low sun */
    vec3 ts = normalize(sm - m*cz); float rel = (N(m+ts*0.0011,620.0,vec3(0.3)).r-d1.r)*0.9 + (N(ROT*(m+ts*0.00022),58.0,vec3(0.6)).r-d2.r)*0.35;
    float relief = clamp(1.0-rel*2.6/max(cz+0.15,0.15)*(0.25+0.95*high),0.25,1.9);
    vec3 shelf = mix(vec3(0.0016,0.0072,0.0195), vec3(0.010,0.050,0.056), smoothstep(-0.045,0.0,h+d2.r*0.012));
    vec3 alb = mix(shelf, soil*relief, land);
    /* cloud shadows: look up the layer where the sun ray leaves it */
    float shift = 9.0/R/max(cz,0.09); vec3 tk = normalize(sk-k*dot(k,sk)+1e-5);
    vec2 cl = cloud(k, true); float c = cl.x; float cs = cloud(normalize(k+tk*min(shift,0.010)), false).x; float sh = exp(-2.6*cs);
    vec3 sun = uSunCol*st; vec3 sky = uSunCol*vec3(0.030,0.052,0.085)*smoothstep(-0.12,0.35,cz)*mix(vec3(1.0,0.72,0.5),vec3(1.0),smoothstep(0.0,0.3,cz));
    col = alb*(sun*max(cz,0.0)*sh + sky);
    /* water glint: wind patches change the slope variance */
    float wind = 0.5+0.9*N(m,1500.0,vec3(0.8)).r+0.5*d1.a; float a2 = mix(0.012,0.060,sat(wind)); vec3 hv = normalize(vd+uSun); float nh = dot(n,hv);
    float t2 = (1.0-nh*nh)/(nh*nh); float D = exp(-t2/a2)/(3.14159*a2*pow(nh,4.0)); float F = 0.02+0.98*pow(1.0-sat(dot(vd,hv)),5.0);
    col += (1.0-land)*sun*sh*min(D*F*0.25/max(dot(n,vd),0.12),7.0)*step(0.0,cz)*0.85;
    col += (1.0-land)*(0.02+0.6*pow(1.0-sat(dot(n,vd)),5.0))*sky*1.5;
    /* night side: towns along coasts and rivers */
    float night = smoothstep(0.03,-0.07,cz);
    if (night > 0.0){
      vec4 e = N(m, 46.0, vec3(0.9)); float dens_ = smoothstep(-0.02,0.34,d1.g+0.24*exp(-abs(h-0.02)*30.0)+0.10*N(m,2600.0,vec3(0.5)).r)*(1.0-snow)*smoothstep(0.30,0.6,wet);
      float town = pow(sat(e.b*1.25-0.12),9.0)*2.6 + pow(sat(1.0-abs(e.r)*7.0),7.0)*0.22*smoothstep(0.35,0.75,e.b);
      col += vec3(1.0,0.60,0.27)*town*dens_*land*night*2.8*(1.0-0.75*c);
    }
    /* clouds */
    float mu = dot(rd,uSun); float zc = dot(n,uSun); vec3 stc = sunT(R+11.0, zc+0.012);
    /* tops facing the sun light up, the lee side falls into its own shade */
    float s1 = cl.y-cloud(normalize(k+tk*0.0010), true).y, s2 = cl.y-cloud(normalize(k+tk*0.0060), false).y;
    float self = clamp(0.62+s1*1.5+s2*0.75+0.10*(cl.y-0.8), 0.10, 1.25);
    float lit = pow(max(zc+0.03,0.0),0.62)*(0.22+0.92*self);
    vec3 cc = uSunCol*(stc*lit*(0.86+0.28*pow(max(mu,0.0),6.0)) + vec3(0.040,0.055,0.080)*smoothstep(-0.10,0.3,zc));
    float op = c*mix(0.97,1.0,sat(1.0-dot(n,vd)));
    float bolt = 0.0;
    #if HQ
    if (night > 0.2){ vec3 cell = floor(k*34.0); float hs = fract(sin(dot(cell,vec3(12.7,78.2,37.7)))*4375.5); float ph = fract(uTime*0.11+hs*17.0); 
      bolt = step(0.93,hs)*exp(-ph*46.0)*(0.6+0.4*sin(ph*900.0))*exp(-dot(fract(k*34.0)-0.5,fract(k*34.0)-0.5)*70.0)*(0.3+1.2*cl.y); }
    #endif
    cc += vec3(0.7,0.8,1.0)*bolt*3.0;
    col = mix(col, cc, op);
    float ci = sat((M(k,0.5).a-0.42)*1.7+0.45*N(vec3(k.x,k.y*3.0,k.z),420.0,vec3(0.7)).r)*0.42; col = mix(col, uSunCol*(stc*max(zc+0.03,0.0)*0.8+vec3(0.012,0.016,0.024)*smoothstep(-0.1,0.3,zc)), ci*(1.0-op*0.7));
    col *= trans; alpha = 1.0;
  }
  /* airglow: a thin green shell that only shows against the night limb */
  float dg = dc-(R+88.0); float glow = exp(-dg*dg/18.0)*0.012;
  L += vec3(0.35,1.0,0.45)*glow*(1.0-smoothstep(-0.15,0.05,dot(normalize(uPos+rd*max(-b,0.0)),uSun)));
  gl_FragColor = vec4(col+L, alpha);
}` });
  const mesh = fullscreen(mat, 5), U = mat.uniforms;
  const P0 = up.clone().multiplyScalar(R + altitude), axis = spin.axis.clone(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), base = spin.base.clone();
  return {
    mesh, centre: P0.clone().negate(),
    update(time, cam) {
      U.uTime.value = time; U.uPos.value.copy(P0).add(cam);
      q.setFromAxisAngle(axis, -time * spin.rate).premultiply(base); U.uRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
      q.setFromAxisAngle(axis, -time * spin.rate * 1.12).premultiply(base); U.uCloudRot.value.setFromMatrix4(m4.makeRotationFromQuaternion(q));
    },
    dispose() { map.dispose(); lut.dispose(); },
  };
}
