import * as THREE from 'three';
import { FULL_VERT, NOISE } from './glsl.js';
import { fullscreen } from './bake.js';

/**
 * The nucleus of a comet with its jets and coma, and the streaming tail that fills the sky. The nucleus is so far away that the view of it never
 * shifts, so everything is marched once into pictures on a tangent plane (nucleus sharp, coma wide and soft) and only shimmers at run time.
 * Unit: radius of the nucleus. The eye sits in the origin, the nucleus at `at`, the star in direction `sun`.
 */
const BODY = /* glsl */`
uniform sampler3D uRock; uniform vec3 uAt, uSun, uKey; uniform mat3 uTurn;
const vec4 LOBE[2] = vec4[2](vec4(-0.40,0.10,0.05,0.74), vec4(0.60,-0.20,-0.02,0.50));
float smin(float a, float b, float k){ float h = max(k-abs(a-b),0.0)/k; return min(a,b)-h*h*k*0.25; }
/* two lobes that once touched gently, a smooth neck, cut by old cliffs; p relative to the centre in body axes */
float coarse(vec3 p){
  float a = length((p-LOBE[0].xyz)*vec3(1.0,1.16,1.06))-LOBE[0].w, b = length((p-LOBE[1].xyz)*vec3(1.10,1.0,0.94))-LOBE[1].w; float d = smin(a,b,0.16);
  float c1 = dot(p,normalize(vec3(-0.75,0.62,0.22)))-0.74, c2 = dot(p,normalize(vec3(0.2,-0.9,0.4)))-0.50, c3 = dot(p,normalize(vec3(0.94,0.25,0.25)))-0.92, c4 = dot(p,normalize(vec3(-0.25,0.35,0.90)))-0.66;
  d = max(d,max(max(c1,c2),max(c3,c4))); vec4 n = texture(uNoise,p*0.21+0.31); return d+0.30*n.r*(0.4+0.6*step(-0.2,p.x))+0.10*n.g;
}
float body(vec3 p){
  float d = coarse(p); if (d > 0.16) return d-0.07;
  vec4 a = texture(uNoise,p*0.62+0.1); float ter = a.r*3.2; ter = (floor(ter*3.0)+smoothstep(0.55,1.0,fract(ter*3.0)))/3.0; /* terraces and scarps */
  d += 0.055*ter + 0.060*a.a; d -= 0.055*texture(uRock,p*0.52+0.2).a; d -= 0.022*texture(uRock,p.yzx*1.55).a; return d-0.012*texture(uRock,p.zxy*4.7).a;
}`;

const JETS = [ // foot on the unit body, direction, strength, width
  [[-0.52, 0.55, 0.30], [-0.30, 0.86, 0.10], 1.25, 0.050], [[0.10, 0.36, 0.25], [0.28, 0.95, 0.12], 0.95, 0.040], [[0.72, 0.18, 0.15], [0.72, 0.62, 0.25], 1.15, 0.045],
  [[-0.95, 0.15, 0.25], [-0.93, 0.30, 0.20], 0.70, 0.055], [[0.98, -0.20, 0.05], [0.96, -0.05, 0.26], 0.75, 0.040], [[-0.15, 0.62, -0.10], [0.02, 0.96, -0.28], 0.60, 0.030], [[0.40, 0.12, 0.40], [0.45, 0.62, 0.64], 0.55, 0.035],
];

const frameOf = (dir) => { const e1 = new THREE.Vector3(0, 1, 0).cross(dir).normalize(); return { uD: { value: dir }, uE1: { value: e1 }, uE2: { value: dir.clone().cross(e1) } }; };
const PLANE = 'uniform vec3 uD, uE1, uE2; uniform float uSpan; vec3 ray(){ vec2 k = (vUv*2.0-1.0)*uSpan; return normalize(uD+uE1*k.x+uE2*k.y); }';

export function createNucleus({ baker, noise, rock, quality, at, sun, turn, tint = [0.86, 0.93, 1.0] }) {
  const D = at.length(), dir = at.clone().normalize(), frame = frameOf(dir), U = { uNoise: { value: noise }, uRock: { value: rock }, uAt: { value: at }, uSun: { value: sun }, uKey: { value: sun.clone().addScaledVector(dir, -0.72).normalize() }, uTurn: { value: turn }, uTint: { value: new THREE.Vector3(...tint) }, ...frame };
  const near = Math.tan(Math.asin(1.42 / D)), wide = Math.tan(Math.min(1.02, Math.asin(Math.min(0.99, 3.6 / D)))), size = [768, 1280, 1792][quality];
  const solid = baker.target2D(size, size, `${NOISE}${PLANE}${BODY}
uniform vec3 uTint;
void main(){
  vec3 rd = ray()*uTurn, ro = -uAt*uTurn, S = uKey*uTurn; float b = dot(ro,rd), c = dot(ro,ro)-1.42*1.42, h = b*b-c; if (h < 0.0){ gl_FragColor = vec4(0.0); return; }
  float t = -b-sqrt(h), end = -b+sqrt(h), near = 1e3, px = uSpan*2.0/${size}.0*${D.toFixed(3)}; bool hit = false;
  float best = t; for (int i=0;i<190;i++){ float d = body(ro+rd*t); if (d < near){ near = d; best = t; } if (d < px*0.4){ hit = true; break; } t += max(d*0.74,px*0.45); if (t > end) break; }
  if (!hit && near < px*1.6){ hit = true; t = best; } float cover = 1.0; if (!hit){ gl_FragColor = vec4(0.0); return; }
  vec3 p = ro+rd*t; vec2 e = vec2(max(px*0.8,0.0016),0.0); vec3 n = normalize(vec3(body(p+e.xyy)-body(p-e.xyy),body(p+e.yxy)-body(p-e.yxy),body(p+e.yyx)-body(p-e.yyx)));
  vec4 r1 = texture(uRock,p*3.1), r2 = texture(uRock,p.zxy*9.3); vec3 g = r1.xyz*0.10+r2.yzx*0.09; g -= n*dot(g,n); vec3 m = normalize(n-g*0.6);
  float sh = 1.0, s = 0.012; for (int i=0;i<44;i++){ float d = body(p+n*0.006+S*s); sh = min(sh,0.5+0.5*d/(0.030*s+0.004)); if (sh < 0.0) break; s += clamp(d*0.8,0.008,0.12); if (s > 1.9) break; } sh = smoothstep(0.0,1.0,max(sh,0.0));
  float ao = 1.0; for (int i=1;i<5;i++){ float q = 0.035*float(i*i); ao -= max(0.0,q-body(p+n*q))*1.35/float(i); } ao = clamp(ao,0.12,1.0);
  /* coal-dark crust, fresh ice where cliffs broke off */
  float big = texture(uNoise,p*0.55+0.7).g, fine = texture(uNoise,p*2.6).r; float ice = smoothstep(0.16,0.34,big+0.45*fine+0.20*(r1.a)+0.18*(1.0-abs(n.y)));
  vec3 al = mix(vec3(0.075,0.068,0.062)*(1.0+1.1*r1.a+0.8*fine), vec3(0.50,0.60,0.66)*(0.9+0.5*r1.a), ice*0.85);
  vec3 V = -rd; float ndl = max(dot(m,S),0.0); vec3 col = al*uTint*ndl*sh*5.5;
  float graze = pow(1.0-max(dot(m,V),0.0),4.0); col += uTint*graze*sh*smoothstep(-0.1,0.3,dot(n,S))*0.55*(0.3+ice);
  /* the glowing coma around it is the only other light */
  float up = 0.5+0.5*dot(m,S), side = 0.5+0.5*dot(m,normalize(cross(S,rd))); col += al*ao*(vec3(0.16,0.30,0.32)*up*up*2.2 + vec3(0.16,0.27,0.42)*(0.35+0.65*side));
  col += vec3(0.20,0.62,0.66)*ice*ao*0.035*(0.5+up);
  gl_FragColor = vec4(col*cover, cover);
}`, { ...U, uSpan: { value: near } }, { mips: true });

  const cSize = [512, 896, 1152][quality], q = JETS.map(([foot, d, k, w]) => ({ foot: new THREE.Vector4(...foot, k), dir: new THREE.Vector4(...new THREE.Vector3(...d).normalize().toArray(), w) }));
  const raw = baker.target2D(cSize, cSize, `${NOISE}${PLANE}${BODY}
uniform vec3 uTint; uniform vec4 uFoot[7], uJet[7]; const int STEPS = ${[48, 80, 120][quality]};
float shade(vec3 p, vec3 S){ float s = 1.0; for (int i=0;i<2;i++){ vec3 q = p-LOBE[i].xyz; float b = dot(q,S); if (b < 0.0){ float d = length(q-S*b), r = LOBE[i].w; s *= smoothstep(r*0.93,r*1.10-b*0.05,d); } } return s; }
void main(){
  vec3 wd = ray(), rd = wd*uTurn, ro = -uAt*uTurn, S = uSun*uTurn; const float RO = 3.55; float b = dot(ro,rd), h = b*b-dot(ro,ro)+RO*RO; if (h < 0.0){ gl_FragColor = vec4(0.0); return; }
  float t0 = max(-b-sqrt(h),0.05), t1 = -b+sqrt(h); vec3 pc = ro-rd*b;
  if (dot(pc,pc) < 2.1){ float t = -b-1.45; for (int i=0;i<60;i++){ float d = body(ro+rd*t); if (d < 0.004){ t1 = t; break; } t += max(d*0.75,0.004); if (t > -b+1.45) break; } }
  float dt = (t1-t0)/float(STEPS), T = 1.0; vec3 L = vec3(0.0); float mu = dot(rd,S), ph = 0.10+0.16*mu*mu+0.55*pow(max(mu,0.0),6.0)+1.8*pow(max(mu,0.0),40.0);
  ivec2 px = ivec2(gl_FragCoord.xy)&1; float jit = (float((px.x^px.y)*2+px.y)+0.5)*0.25; /* 2x2 pattern, averaged away below */
  for (int i=0;i<STEPS;i++){
    vec3 p = ro+rd*(t0+(float(i)+jit)*dt); float r = length(p); float edge = smoothstep(RO,2.0,r);
    /* everything that leaves the ground is pushed back by the starlight; the flow pattern is stretched along that motion */
    vec3 q = p+S*0.10*r*r; float par = dot(p,S); vec3 w = p-S*par; vec4 f = textureLod(uNoise,w*0.62+S*par*0.10+0.2,0.0), f2 = textureLod(uNoise,w*1.9+S*par*0.24,0.0);
    float halo = 0.012/(0.35+r*r), tail = exp(-dot(w,w)*0.75)*smoothstep(0.35,-1.2,par)*0.022*max(0.0,0.45+2.0*f.r+1.0*f2.g); float dust = halo*(0.75+1.2*f.r)+tail;
    for (int k=0;k<7;k++){
      vec3 o = q-uFoot[k].xyz; float s = dot(o,uJet[k].xyz); if (s < -0.02) continue; float wd2 = uJet[k].w+0.17*s; vec3 e = o-uJet[k].xyz*s; float x = dot(e,e)/(wd2*wd2); if (x > 5.0) continue;
      float n = textureLod(uNoise,e/wd2*0.17+uJet[k].xyz*(s*0.22)+float(k)*0.21,0.0).r, n2 = textureLod(uNoise,e/wd2*0.55+uJet[k].xyz*(s*0.75)+float(k)*0.37,0.0).g;
      dust += uFoot[k].w*exp(-x*1.5)*smoothstep(-0.02,0.05,s)*max(0.0,0.34+2.3*n+1.6*n2)*0.62/(0.10+s*0.8+s*s*0.30);
    }
    dust *= edge; float a = 1.0-exp(-dust*dt*4.2); float lit = shade(p,S);
    vec3 em = uTint*lit*(ph*2.0+0.85) + vec3(0.055,0.075,0.085)*0.5; em += vec3(0.07,0.42,0.30)*exp(-r*1.25)*(0.35+0.65*lit)*1.5; /* carbon glows green close to the ground */
    L += T*a*em; T *= 1.0-a;
  }
  float fade = 1.0-smoothstep(0.80,1.0,length(vUv*2.0-1.0)); gl_FragColor = vec4(L*fade,(1.0-T)*fade);
}`, { ...U, uSpan: { value: wide }, uFoot: { value: q.map((j) => j.foot) }, uJet: { value: q.map((j) => j.dir) } });
  const coma = baker.target2D(cSize, cSize, `uniform sampler2D uRaw; void main(){ vec2 h = vec2(0.5/${cSize}.0,-0.5/${cSize}.0); gl_FragColor = 0.25*(texture(uRaw,vUv+h.xx)+texture(uRaw,vUv+h.xy)+texture(uRaw,vUv+h.yx)+texture(uRaw,vUv+h.yy)); }`, { uRaw: { value: raw.texture } }); raw.dispose();

  const uTime = { value: 0 };
  const mesh = fullscreen(new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, vertexShader: FULL_VERT,
    uniforms: { uNoise: { value: noise }, uRock: { value: rock }, uSolid: { value: solid.texture }, uComa: { value: coma.texture }, uSpans: { value: new THREE.Vector2(near, wide) }, uTime, uSunP: { value: new THREE.Vector2(sun.dot(frame.uE1.value), sun.dot(frame.uE2.value)).divideScalar(sun.dot(dir)) }, ...frame },
    fragmentShader: `${NOISE}uniform sampler2D uSolid, uComa; uniform vec3 uD, uE1, uE2; uniform vec2 uSpans, uSunP; uniform float uTime; varying vec3 vDir;
void main(){
  float c = dot(vDir,uD); if (c <= 0.0) discard; vec2 k = vec2(dot(vDir,uE1),dot(vDir,uE2))/c, w = k/uSpans.y; if (max(abs(w.x),abs(w.y)) >= 1.0) discard;
  vec2 s = k/uSpans.x; vec4 col = texture(uSolid,s*0.5+0.5); /* the border of the picture is empty */
  /* gas streams outward from the ground and then away from the star */
  float r = length(k)+1e-4; vec2 away = normalize(k-uSunP); float f = textureLod(uNoise,vec3(k/r*0.35+away*0.1,r*1.6-uTime*0.012),0.0).r+0.6*textureLod(uNoise,vec3(k*2.6-away*uTime*0.010,0.4),0.0).g;
  vec4 g = textureLod(uComa,w*0.5+0.5,0.0)*(1.0+0.75*f*smoothstep(0.05,0.35,r)); gl_FragColor = col*(1.0-g.a)+g;
}` }), 5);
  return { mesh, update(t) { uTime.value = t; }, dispose() { solid.dispose(); coma.dispose(); } };
}

/** The tail as seen from inside: parallel streamers of ice dust and ionised gas, marched into a cube. Perspective makes them fan out of the star and close behind the eye. */
export function bakeTail({ baker, noise, back, quality, at, sun, tint }) {
  const axis = at.clone().addScaledVector(sun, -at.dot(sun)), side = axis.clone().normalize();
  return baker.cube([512, 768, 1024][quality], `${NOISE}
uniform vec3 uSun, uAxis, uSide, uTint; uniform samplerCube uBack;
void main(){
  vec3 rd = cubeDir(vUv); float mu = dot(rd,uSun), T = 1.0; vec3 L = vec3(0.0), up = cross(uSun,uSide);
  float ph = 0.10+0.10*mu*mu+0.42*pow(max(mu,0.0),4.0)+0.8*pow(max(mu,0.0),22.0)+0.05*pow(max(-mu,0.0),6.0);
  float t = 0.22+0.03*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))));
  for (int i=0;i<STEPS;i++){
    float dt = 0.045+t*0.052; vec3 p = rd*(t+dt*0.5); t += dt; float par = dot(p,uSun); vec3 w = p-uSun*par; vec2 c = vec2(dot(w,uSide),dot(w,up));
    float down = -par; /* distance downstream */ float R = 1.9+0.22*max(down,0.0); vec2 a = c-vec2(length(uAxis),0.0); float env = exp(-dot(a,a)/(R*R))*smoothstep(-9.0,-3.0,-par)*smoothstep(9.5,4.0,abs(par));
    /* dust lags behind and curves off to one side, gas goes straight */
    vec3 qd = vec3(c+vec2(0.0,0.030*down*down),par*0.085), qi = vec3(c,par*0.028);
    vec4 d1 = texture(uNoise,qd*0.30+0.13), d2 = texture(uNoise,qd*vec3(1.05,1.05,0.8)+0.41), d3 = texture(uNoise,qd*vec3(3.4,3.4,1.4)+0.77); float dust = max(0.0,0.035+1.65*d1.r+0.85*d2.r+0.40*d3.g+0.35*(d2.b-0.45)); dust *= dust*1.7;
    vec4 g1 = texture(uNoise,qi*0.62+0.57), g2 = texture(uNoise,qi*2.3+0.21); float ray = pow(max(0.0,1.0-abs(g1.r+0.42*g2.g)*4.6),3.0)*(0.35+1.6*max(0.0,g1.g+0.25)); float gas = 0.020+ray*0.95;
    float clear = smoothstep(0.25,1.3,t); float k = env*clear; float s = dust*k*0.62; float al = 1.0-exp(-s*dt);
    L += T*(al*uTint*ph*1.25 + env*clear*gas*dt*vec3(0.024,0.105,0.310)*0.74 + env*gas*dt*vec3(0.02,0.10,0.09)*0.30); T *= 1.0-al*0.85;
  }
  gl_FragColor = vec4(max(L+texture(uBack,rd).rgb*T,0.0),T);
}`, { uNoise: { value: noise }, uBack: { value: back }, uSun: { value: sun }, uAxis: { value: axis }, uSide: { value: side }, uTint: { value: new THREE.Vector3(...tint) } }, { defines: { STEPS: [40, 56, 72][quality] } });
}
