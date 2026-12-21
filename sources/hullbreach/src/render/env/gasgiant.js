import * as THREE from 'three';
import { rng, clamp, smooth } from '../../math.js';
import { FULL_VERT, NOISE } from './glsl.js';
import { fullscreen } from './bake.js';

/** Banded gas giant and its ring sheet in one analytic pass. Unit: planet radius. */

/** Colour map: bands sheared by zonal jets, torn by curl-like noise and rolled up by storms. rgb albedo, a height for relief. */
function bakeBands(baker, noise, size) {
  const r = rng(909), storms = [];
  const add = (lat, lon, s, k) => storms.push(new THREE.Vector4(Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon), s * k));
  add(-0.36, 2.35, 0.17, 1); add(0.27, 1.2, 0.085, -1); add(-0.62, 3.3, 0.07, 1);
  for (let i = 0; i < 19; i++) { const lat = r.pick([-0.62, 0.52, -0.80, 0.27, 0.72]) + r.range(-0.02, 0.02); add(lat, r.range(0, 6.283), r.range(0.022, 0.05), lat > 0 ? -1 : 1); }
  return baker.cube(size, `${NOISE}
uniform vec4 uStorm[22];
vec3 spin(vec3 p, vec3 k, float a){ float c=cos(a), s=sin(a); return p*c + cross(k,p)*s + k*dot(k,p)*(1.0-c); }
float jet(float y){ return sin(y*21.0)*0.55 + sin(y*37.0+1.3)*0.30 + sin(y*11.0+0.4)*0.35; }
vec3 band(float y){
  float t = y*1.0; float a = 0.5+0.5*sin(t*15.0+0.7+0.9*sin(t*6.0)), b = 0.5+0.5*sin(t*41.0+2.1), c = 0.5+0.5*sin(t*97.0+0.3);
  vec3 cream = vec3(0.74,0.655,0.52), ochre = vec3(0.50,0.315,0.170), umber = vec3(0.245,0.135,0.080), slate = vec3(0.30,0.355,0.41);
  vec3 k = mix(cream, ochre, smoothstep(0.34,0.88,a)); k = mix(k, umber, smoothstep(0.80,1.0,a)*0.75*(0.5+0.5*b)); k = mix(k, k*vec3(0.80,0.78,0.76), b*0.45); k *= 0.90+0.18*c;
  return mix(k, slate*(0.75+0.45*a), smoothstep(0.58,0.93,abs(y)));
}
void main(){
  vec3 n = cubeDir(vUv), q = n; float spot = 0.0, ringd = 0.0, white = 0.0;
  for (int i=0;i<22;i++){
    vec4 s = uStorm[i]; float R = abs(s.w); vec3 e = q-s.xyz; vec3 east = normalize(cross(vec3(0,1,0),s.xyz)); float dx = dot(e,east)*0.62, dy = e.y/max(0.4,sqrt(1.0-s.y*s.y)); float d = length(vec2(dx,dy))/R;
    if (d < 3.0 && dot(q,s.xyz) > 0.0){ float g = exp(-d*d*0.8); q = spin(q, s.xyz, sign(s.w)*g*(i<3?5.5:3.0)); if (i==0) spot = smoothstep(1.05,0.55,d+0.25*fbm8(q*3.0)); else white = max(white, smoothstep(1.0,0.4,d+0.2*fbm8(q*4.0))); ringd = max(ringd, exp(-pow((d-1.25)/0.25,2.0))*(i==0?1.0:0.35)); }
  }
  /* backward advection: jets shear, eddies stir; small eddies live on the band edges */
  float edge = 0.0;
  for (int k=0;k<14;k++){
    float y = q.y; float u = jet(y); float sh = abs(cos(y*21.0)); edge += sh;
    q = spin(q, vec3(0,1,0), u*0.012);
    vec3 z = vec3(q.x,q.y*2.2,q.z); vec3 v = cross(vnoise(z*0.75+0.31)+vec3(0.0,0.001,0.0), q)*0.021 + cross(vnoise(z*2.4+0.77), q)*0.0085*(0.35+sh);
    v.y *= 0.62; q = normalize(q+v);
  }
  edge /= 14.0;
  float fine = fbm12(vec3(q.x,q.y*7.0,q.z)*1.4), str = fbm12(vec3(q.x,q.y*16.0,q.z)*0.9+0.4), curl = 1.0-abs(fbm12(q*vec3(3.4,8.0,3.4)+0.6))*3.0;
  float y = q.y + fine*0.020 + str*0.009;
  vec3 c = band(y); float lum = 1.0 + 0.36*fine + 0.42*str + 0.20*sat(curl)*edge; c *= lum;
  c = mix(c, vec3(0.80,0.75,0.66)*(0.92+0.4*fine), sat(curl-0.25)*edge*0.42*smoothstep(0.75,0.4,abs(n.y)));
  c = mix(c, vec3(0.52,0.175,0.085)*(0.85+0.7*str+0.5*fine), spot*0.86); c = mix(c, vec3(0.82,0.78,0.70)*(0.9+0.4*fine), sat(white*0.8+ringd*0.42)*(1.0-spot));
  gl_FragColor = vec4(max(c,0.02), 0.5+0.9*fine+0.5*str);
}`, { uNoise: { value: noise }, uStorm: { value: storms } }, { type: THREE.UnsignedByteType });
}

/** Radial ring profile: rgb colour, a normal optical depth. x runs from inner to outer edge. */
function ringTexture(inner, outer, home) {
  const N = 4096, r = rng(31), data = new Uint8Array(N * 4), oct = [];
  for (let o = 0; o < 9; o++) { const n = 6 << o, a = new Float32Array(n + 2); for (let i = 0; i < n + 2; i++) a[i] = r() * 2 - 1; oct.push(a); }
  const noise = (x, from, to) => { let s = 0; for (let o = from; o < to; o++) { const a = oct[o], p = x * (a.length - 2), i = Math.min(a.length - 2, Math.floor(p)), f = p - i, u = f * f * (3 - 2 * f); s += (a[i] + (a[i + 1] - a[i]) * u) * 0.62 ** (o - from); } return s; };
  const gaps = [[0.555, 0.030, 1], [0.742, 0.006, 1], [0.215, 0.007, 0.9], [0.868, 0.013, 1], [0.905, 0.003, 0.9], [0.36, 0.003, 0.8]];
  for (let i = 0; i < N; i++) {
    const x = i / (N - 1); let tau = x < 0.2 ? 0.12 + 0.5 * x : x < 0.55 ? 1.6 : x < 0.87 ? 0.85 : 0.35;
    tau *= Math.exp(0.95 * noise(x, 1, 5) + 0.75 * noise(x, 5, 9)); tau *= smooth(0, 0.03, x) * smooth(1, 0.985, x);
    tau *= 0.07 + 0.93 * smooth(0.050, 0.072, Math.abs(x - home));   // the battle takes place in a thin division
    for (const [c, w, d] of gaps) tau *= 1 - d * smooth(w, w * 0.8, Math.abs(x - c));
    const warm = clamp(0.5 + 0.5 * noise(x, 0, 4)), l = 0.72 + 0.30 * noise(x, 2, 8);
    data[i * 4] = 255 * clamp((0.62 + 0.14 * warm) * l); data[i * 4 + 1] = 255 * clamp((0.65 + 0.03 * warm) * l); data[i * 4 + 2] = 255 * clamp((0.69 - 0.13 * warm) * l); data[i * 4 + 3] = 255 * clamp(tau / 4);
  }
  const t = new THREE.DataTexture(data, N, 1, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.userData = { inner, outer };
  return t;
}

/** centre: planet position seen from the camera; pole: ring normal; height: camera height over the ring plane. */
export function createGasGiant({ baker, noise, quality, centre, pole, sunDir, sunColor, gain, inner = 1.28, outer = 2.55 }) {
  const map = bakeBands(baker, noise, [512, 1024, 1536][quality]), ring = ringTexture(inner, outer, (centre.length() - inner) / (outer - inner)); map.texture.anisotropy = 4;
  const toPole = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(pole, new THREE.Vector3(0, 1, 0))));
  const mat = new THREE.ShaderMaterial({
    vertexShader: FULL_VERT, transparent: true, depthTest: false, depthWrite: false, defines: { HQ: quality > 0 ? 1 : 0 },
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    uniforms: { uNoise: { value: noise }, uMap: { value: map.texture }, uRing: { value: ring }, uC: { value: centre }, uPole: { value: pole }, uToPole: { value: toPole }, uSun: { value: sunDir }, uSpan: { value: new THREE.Vector2(inner, outer) }, uTime: { value: 0 },
      uSunCol: { value: new THREE.Vector3(sunColor.r, sunColor.g, sunColor.b).multiplyScalar(gain) } },
    fragmentShader: `${NOISE}
uniform samplerCube uMap; uniform sampler2D uRing; uniform vec3 uC, uPole, uSun, uSunCol; uniform vec2 uSpan; uniform mat3 uToPole; uniform float uTime; varying vec3 vDir;
vec4 ringAt(float r, float w){ float x = (r-uSpan.x)/(uSpan.y-uSpan.x); if (x<=0.0||x>=1.0) return vec4(0.0); vec4 t = textureLod(uRing, vec2(x,0.5), max(0.0,log2(w/(uSpan.y-uSpan.x)*4096.0))); t.a *= 4.0*clamp((uSpan.y-r)/w,0.0,1.0)*clamp((r-uSpan.x)/w,0.0,1.0); return t; }
/* sunlight reaching a point relative to the planet centre */
vec3 planetShade(vec3 p, float w){ float b = dot(p,uSun); if (b > 0.0) return vec3(1.0); return smoothstep(vec3(0.972,0.975,0.980)-w, vec3(1.022,1.016,1.010)+w, vec3(length(p-uSun*b))); }
void main(){
  vec3 rd = normalize(vDir); vec3 ro = -uC; float b = dot(ro,rd); vec3 pc = ro-b*rd; float dc = length(pc); float px = fwidth(dc);
  float cover = b < 0.0 ? 1.0-smoothstep(1.0-px,1.0+px,dc) : 0.0; float tp = -b-sqrt(max(0.0,(1.0-dc)*(1.0+dc)));
  vec3 q = normalize(pc-rd*sqrt(max(0.0,(1.0-dc)*(1.0+dc)))); vec3 qx = dFdx(q), qy = dFdy(q);
  float h = dot(ro,uPole), dn = dot(rd,uPole); float tr = -h/(abs(dn)<1e-6?-1e-6:dn); vec3 rp = ro+rd*tr; float rr = length(rp); float rw = fwidth(rr); float shw = min(0.25, fwidth(length(rp-uSun*dot(rp,uSun))));
  vec3 col = vec3(0.0); float alpha = 0.0;
  if (cover > 0.0){
    vec3 n = q; vec3 m = uToPole*n; float a = uTime*0.0004; m = vec3(m.x*cos(a)+m.z*sin(a), m.y, m.z*cos(a)-m.x*sin(a));
    vec4 t = textureGrad(uMap, m, uToPole*qx, uToPole*qy); float mu = dot(n,-rd), cz = dot(n,uSun); float L = log2(max(length(qx),length(qy))+1e-7);
    #if HQ
    vec3 s = vec3(m.x,m.y*5.0,m.z); vec3 w = textureLod(uNoise,s*2.3+0.4,L+8.2).rga*0.05; float f = textureLod(uNoise,(s+w)*5.1,L+9.35+1.5).r+0.55*textureLod(uNoise,(s+w).zxy*17.0,L+11.0+1.5).g; t.rgb *= 1.0+0.42*f;
    #endif
    /* ring shadow on the cloud tops */
    float ts = -dot(n,uPole)/dot(uSun,uPole); float sh = 1.0; if (ts > 0.0){ vec3 sp = n+uSun*ts; float r0 = length(sp); sh = exp(-ringAt(r0, max(fwidth(r0),0.004)).a*1.15/abs(dot(uSun,uPole))); }
    float lit = smoothstep(-0.10,0.22,cz)*max(cz+0.05,0.0)/(1.05); lit = mix(lit, lit*2.0/(max(cz,0.0)+max(mu,0.0)+0.25), 0.35);
    vec3 term = mix(vec3(1.0,0.52,0.30), vec3(1.0), smoothstep(-0.02,0.28,cz));
    vec3 c = t.rgb*uSunCol*lit*term*(sh*0.94+0.06);
    c += t.rgb*uSunCol*(0.020*smoothstep(-0.5,0.4,cz)+0.007*smoothstep(-0.25,0.7,dot(n,uPole))); /* light from the rings, also on the night side */
    float haze = pow(1.0-max(mu,0.0),3.2); c = mix(c, uSunCol*vec3(0.36,0.45,0.58)*smoothstep(-0.16,0.35,cz)*(0.4+0.6*sh), haze*0.62);
    c *= mix(0.42,1.0,pow(max(mu,0.0),0.42));
    col = c*cover; alpha = cover;
  }
  /* thin upper haze outside the limb */
  if (b < 0.0){ float o = dc-1.0; vec3 lp = normalize(pc); float g = exp(-max(o,0.0)/0.0035)*step(0.0,o); col += uSunCol*vec3(0.22,0.32,0.50)*g*0.5*smoothstep(-0.2,0.3,dot(lp,uSun)); alpha = max(alpha, g*0.5); }
  /* the ring sheet */
  if (tr > 0.0){
    vec4 t = ringAt(rr, rw); float mu = max(abs(dn),1e-4), ms = abs(dot(uSun,uPole));
    if (t.a > 0.0){
      float x = rr*62.0; float det = 0.0, amp = 1.0, k = 1.0;
      for (int i=0;i<3;i++){ float fw = rw*62.0*k*0.9; det += amp*texture(uNoise, vec3(x*k*0.19,0.37+k*0.1,0.61)).r*exp(-fw*fw*9.0); k *= 5.3; amp *= 0.75; }
      t.a *= exp(det*1.5);
      /* close by, the sheet dissolves into drifts of single grains */
      float near = exp(-tr*7.0); float L = log2(tr*0.0011/mu*60.0*128.0+1e-6)+0.6; vec3 cp = rp*60.0; float cl = textureLod(uNoise, cp, max(L,0.0)).r + 0.6*textureLod(uNoise, ROT*cp*0.23, max(L-2.1,0.0)).g; float gr = textureLod(uNoise, cp*9.0, max(L+3.2,0.0)).b-0.42;
      t.a *= exp(near*(2.6*cl+3.0*gr-0.35));
      t.a = max(t.a,0.0);
      float op = 1.0-exp(-t.a/mu); 
      float c0 = dot(rd,uSun); bool same = h*dot(uSun,uPole) > 0.0;
      /* single scattering in a slab of large grains, seen from the lit or from the dark side */
      float k0 = 1.0/mu, k1 = 1.0/ms; float s = same ? k0/(k0+k1)*(1.0-exp(-t.a*(k0+k1))) : k0*(exp(-t.a*k1)-exp(-t.a*k0))/max(abs(k0-k1),1e-3)*sign(k0-k1);
      float ph = 0.62 + 0.55*pow(max(-c0,0.0),3.0) + 2.6*pow(max(c0,0.0),22.0) + 0.5*pow(max(c0,0.0),4.0);
      vec3 sd = planetShade(rp, shw);
      /* behind the unlit limb the far lit sliver would end in mid-air, so it fades out towards the planet */
      if (b < 0.0 && tr > -b) sd *= mix(1.0, smoothstep(0.14,0.62,dc-1.0), smoothstep(0.05,-0.25,dot(normalize(pc),uSun))); vec3 c = t.rgb*uSunCol*s*ph*sd*1.0; 
      c += t.rgb*op*uSunCol*vec3(0.030,0.025,0.020)*smoothstep(0.3,-0.9,dot(normalize(rp),uSun)*-1.0); /* planetshine */
      bool front = cover <= 0.0 || tr < tp; if (front){ col = col*(1.0-op)+c; alpha = alpha*(1.0-op)+op; } else { float v = 1.0-cover; col += c*v; alpha = max(alpha, op*v); }
    }
  }
  gl_FragColor = vec4(col, alpha);
}` });
  const mesh = fullscreen(mat, 5);
  return { mesh, update(t) { mat.uniforms.uTime.value = t; }, dispose() { map.dispose(); ring.dispose(); } };
}
