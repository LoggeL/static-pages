import * as THREE from 'three';
import { FULL_VERT, NOISE } from './glsl.js';
import { fullscreen } from './bake.js';

/** A close pair of stars that pull matter from each other: a swollen red giant, a small hot star with a disc of stolen gas, and the bridge between them. */
const OVER = { transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation };
/** x 0..1.4 from dull red over orange to white-yellow, HDR. */
export const GLOW = 'vec3 glow(float x){ x = max(x,0.0); return mix(mix(vec3(0.0),vec3(0.62,0.045,0.008),smoothstep(0.0,0.40,x)), mix(vec3(2.3,0.50,0.055),vec3(6.0,3.1,1.05),smoothstep(0.70,1.25,x)), smoothstep(0.32,0.85,x)); }';

/** Quad facing the eye around a direction, u axis towards another direction. Local unit: radius of the star. */
const patch = (reach) => `uniform vec3 uDir, uTo; uniform float uR; varying vec2 vP; void main(){ vec3 u = normalize(uTo-uDir*dot(uTo,uDir)), w = cross(uDir,u); vP = position.xy*${reach.toFixed(2)}; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*(uDir+(u*vP.x+w*vP.y)*uR),1.0); gl_Position.z = 0.0; }`;
const place = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; m.matrixAutoUpdate = false; return m; };

export function createGiant({ noise, dir, to, radius, order = 2 }) {
  const U = { uNoise: { value: noise }, uDir: { value: dir }, uTo: { value: to }, uR: { value: radius }, uTime: { value: 0 }, uGain: { value: 1 }, uFlare: { value: 0 } };
  const mesh = place(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...OVER, uniforms: U, vertexShader: patch(2.6), fragmentShader: `${NOISE}${GLOW}
uniform float uTime, uGain, uFlare; varying vec2 vP;
void main(){
  float l = length(vP); vec2 a = vP/max(l,1e-4); float tip = pow(max(a.x,0.0),14.0); float shape = 1.0+0.22*tip+0.10*pow(max(a.x,0.0),4.0); /* it fills its Roche lobe, so it is drawn out towards the partner */
  float r = l/shape, w = max(fwidth(r),1e-4), disc = 1.0-smoothstep(1.0-w,1.0+w,r); vec3 col = vec3(0.0); float cover = disc;
  if (disc > 0.0){
    float mu = sqrt(max(0.0,1.0-r*r)); vec3 n = vec3(vP/shape,mu); vec3 q = n*0.40+vec3(uTime*0.0004,0.0,0.0); vec3 warp = vnoise(q*0.8+uTime*0.0006)*0.16;
    /* a few huge convection cells, each covered with boiling grain, cooler lanes between them */
    float cell = texture(uNoise,q*0.95+warp).b, small = texture(uNoise,q*3.1+warp*1.6+uTime*0.0009).b, grain = texture(uNoise,q*8.3+warp*3.0-uTime*0.0016).b, slow = fbm8(q*0.60+warp), wisp = texture(uNoise,q*vec3(2.2,5.0,3.0)+warp*4.0).g;
    float hot = 0.50+0.55*(cell-0.42)+0.46*(small-0.45)+0.30*(grain-0.45)+0.42*slow+0.22*wisp; hot -= 0.34*smoothstep(0.14,0.36,fbm8(q*0.85+0.61)+0.25*wisp); hot += 0.26*smoothstep(0.0,1.0,n.x)*mu; /* the partner heats the near side */
    hot *= mix(0.36,1.0,pow(mu,0.62)); col = glow(hot)*mix(vec3(1.0),vec3(0.80,0.66,0.60),1.0-mu)*0.78;
  }
  float d = max(r-1.0,0.0); /* gas lifts off along the limb: short flames below, long soft streamers above */
  vec3 k = vec3(a*1.15,d*0.16-uTime*0.0006); float f = texture(uNoise,k).r+0.5*texture(uNoise,k*vec3(2.7,2.7,1.6)+0.4).g; vec2 bend = a+vec2(-a.y,a.x)*d*1.5*texture(uNoise,vec3(a*0.8,0.2)).g; float fl = texture(uNoise,vec3(bend*2.4,d*0.9-uTime*0.0022)).r+0.6*texture(uNoise,vec3(bend*7.0,d*2.3-uTime*0.004)).g; float reachF = 0.030+0.085*pow(max(0.0,0.35+1.7*texture(uNoise,vec3(a*0.7,0.7+uTime*0.0004)).a),2.0); float arc = pow(max(0.0,0.42+1.5*fl),2.0)*exp(-d/(reachF*(1.0+3.2*uFlare)))*(1.0+1.8*uFlare);
  float edge = smoothstep(2.6,1.7,l); col += (1.0-disc)*edge*(glow(0.62)*arc*0.60 + vec3(0.62,0.105,0.034)*(0.34*exp(-d*4.2)+0.07*exp(-d*1.3))*max(0.15,1.0+2.6*f));
  gl_FragColor = vec4(col*uGain*(1.0+0.7*uFlare), cover);
}` }), order);
  return { mesh, U };
}

/** Disc of captured gas around the hot star, seen at a low angle, with a bright spot where the bridge strikes it. */
export function createCapture({ noise, dir, to, radius, tilt = 0.30, lean = 0.35, order = 3 }) {
  const U = { uNoise: { value: noise }, uDir: { value: dir }, uTo: { value: to }, uR: { value: radius }, uTime: { value: 0 }, uFlare: { value: 0 } };
  const mesh = place(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...OVER, uniforms: U, vertexShader: patch(1.5), fragmentShader: `${NOISE}
uniform float uTime, uFlare; varying vec2 vP;
void main(){
  vec2 p = mat2(${Math.cos(lean).toFixed(4)},${(-Math.sin(lean)).toFixed(4)},${Math.sin(lean).toFixed(4)},${Math.cos(lean).toFixed(4)})*vP; p.y /= ${tilt.toFixed(3)}; float r = length(p), ang = atan(p.y,p.x), W = 0.34/(r*sqrt(r)+0.03);
  float dens = 0.0; for (int m=0;m<2;m++){ float cyc = uTime/38.0+float(m)*0.5, ft = fract(cyc), th = ang-W*(ft-0.5)*20.0; vec2 c = vec2(cos(th),sin(th)); float lane = floor(cyc)*0.37+float(m)*0.19; dens += (1.0-abs(2.0*ft-1.0))*(texture(uNoise,vec3(c*0.20,log(r+0.02)*0.95+lane)).r*1.3+texture(uNoise,vec3(c*0.5,log(r+0.02)*3.1+lane)).g); }
  float body = smoothstep(0.10,0.17,r)*smoothstep(1.22,0.55,r+dens*0.55), d = max(0.0,body*(0.55+1.5*dens)); float heat = pow(max(r,0.1),-0.9);
  vec3 col = mix(vec3(1.0,0.30,0.08),vec3(0.80,0.88,1.0),smoothstep(1.3,3.4,heat))*d*heat*heat*0.52; vec2 s = p-vec2(0.90,-0.18); float spot = exp(-dot(s,s)*18.0)+0.16*exp(-dot(s,s)*5.0); col += vec3(1.0,0.72,0.48)*spot*2.8*(0.75+1.2*dens);
  float r2 = dot(vP,vP); col += vec3(0.45,0.62,1.0)*0.040/(r2*5.0+0.10)*smoothstep(1.9,0.0,r2); col *= 1.0+2.2*uFlare; col += vec3(0.5,0.7,1.2)*uFlare*0.55*exp(-r2*2.6); gl_FragColor = vec4(col,(1.0-exp(-d*2.0))*0.7);
}` }), order);
  return { mesh, U };
}

/** Gas on its way from one star to the other. The curve is given in far-scene units around the eye; width(t) in the same units. */
export function createBridge({ noise, curve, width, order = 4, gain = 1 }) {
  const N = 200, pos = [], tan = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) { const t = i / N, p = curve.getPoint(t), d = curve.getTangent(t), w = width(t); for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); tan.push(d.x, d.y, d.z, w); uv.push(t, s); } if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('along', new THREE.Float32BufferAttribute(tan, 4)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const U = { uNoise: { value: noise }, uTime: { value: 0 }, uGain: { value: gain } };
  const mesh = place(g, new THREE.ShaderMaterial({ ...OVER, uniforms: U, vertexShader: 'attribute vec4 along; varying vec2 vU; void main(){ vec3 s = normalize(cross(along.xyz,normalize(position)))*along.w; vU = uv; gl_Position = projectionMatrix*vec4(mat3(viewMatrix)*(position+s*uv.y),1.0); gl_Position.z = 0.0; }',
    fragmentShader: `${NOISE}${GLOW}uniform float uTime, uGain; varying vec2 vU;
void main(){
  /* strands braid around each other and are pulled finer on the way down */
  float t = vU.x, flow = t*2.6-uTime*0.010, s = vU.y+(texture(uNoise,vec3(flow*0.42,0.2,0.6)).r*0.85)*(0.3+0.5*t); vec3 w = vnoise(vec3(flow*0.45,s*0.18,0.3))*0.26; float d = 0.0;
  for (int k=0;k<3;k++){ float c = (0.30-0.12*t)*sin(t*9.0-uTime*0.05+float(k)*2.1)+0.10*w.x*8.0*float(k-1); float x = (s-c)/(0.13+0.09*(1.0-t)); d += exp(-x*x)*(0.42+1.5*texture(uNoise,vec3(flow*(0.6+0.13*float(k)),s*0.8+float(k)*0.3,0.2+w.y)).r); }
  float fine = texture(uNoise,vec3(flow*0.95+w.y,s*1.9+w.z,0.4)).g, hair = texture(uNoise,vec3(flow*1.9,s*5.2+w.x*2.0,0.8)).a; float str = pow(sat(1.0-abs(fine+0.5*hair)*2.4),2.0); float veil = exp(-s*s*3.0)*(0.07+0.22*str*str+0.45*max(fine,0.0));
  d = (max(d,0.0)*(0.62+0.60*str)+veil+0.10*exp(-s*s*7.0))*smoothstep(1.0,0.6,abs(vU.y))*smoothstep(0.0,0.05,t)*smoothstep(1.0,0.93,t);
  float hot = d*(0.60+0.38*t); vec3 col = glow(hot)*mix(vec3(1.0),vec3(0.95,1.10,1.7),smoothstep(0.55,1.0,t)); gl_FragColor = vec4(col*uGain,(1.0-exp(-d*0.8))*0.7);
}` }), order);
  return { mesh, U };
}

/** Gas that the pair has lost: a torn band around the whole sky in the plane of the orbit, glowing red, with soot in front of the starlight. */
export function bakeShroud({ baker, noise, back, quality, pole, hot, cold }) {
  return baker.cube([512, 768, 1024][quality], `${NOISE}
uniform vec3 uPole, uHot, uCold; uniform samplerCube uBack;
void main(){
  vec3 d = cubeDir(vUv); vec3 w = vnoise(d*0.30+0.2)*0.16+vnoise(d*0.95+0.6)*0.05; vec3 q = normalize(d+w); float b = dot(q,uPole), nh = 0.5+0.5*dot(d,uHot), nc = 0.5+0.5*dot(d,uCold);
  /* sheets thrown off orbit by orbit: wavy layers at growing height */
  float f = fbm12(q*vec3(0.62)+uPole*b*2.6), g = fbm12(q*1.7+uPole*b*7.0+0.4), sheet = pow(sat(1.0-abs(texture(uNoise,vec3(b*1.9+0.10*f,q.x*0.10,q.z*0.10)).r+0.25*g)*4.2),2.5);
  float env = exp(-pow(abs(b)/0.24,1.4)), close = pow(nh,5.0)+0.55*pow(nc,8.0); float gas = env*max(0.0,0.10+1.2*f+0.75*sheet*(0.6+g)+0.3*g)*(0.27+0.81*close);
  float soot = smoothstep(0.02,0.36,fbm12(q*0.85+0.63)+0.5*exp(-pow(b/0.12,2.0))-0.22+0.35*g)*exp(-pow(abs(b)/0.30,2.0)); vec3 T = exp(-soot*vec3(1.7,2.3,3.0));
  vec3 col = gas*mix(vec3(0.62,0.105,0.050),vec3(0.36,0.17,0.34),smoothstep(0.55,0.95,nc)*0.8)*0.62 + env*sheet*close*vec3(0.75,0.25,0.12)*0.16; col = col*mix(vec3(1.0),T,0.75) + texture(uBack,d).rgb*T; gl_FragColor = vec4(max(col,0.0),1.0);
}`, { uNoise: { value: noise }, uBack: { value: back }, uPole: { value: pole }, uHot: { value: hot }, uCold: { value: cold } });
}

/**
 * Lava world, torn by the tides. The view of it never shifts, so ground, ash clouds, air and volcanic plumes are computed once into a picture on a
 * tangent plane; at run time the heat only flickers and fine grain keeps it sharp under zoom. centre: far-scene position, radius 1.
 */
export function createLava({ baker, noise, rock, quality, centre, white, whiteCol, red, redCol }) {
  const D = centre.length(), dir = centre.clone().normalize(), e1 = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), e2 = dir.clone().cross(e1), span = Math.tan(Math.min(1.1, Math.asin(1.16 / D))), size = [1024, 1536, 2048][quality];
  const frame = { uD: { value: dir }, uE1: { value: e1 }, uE2: { value: e2 }, uSpan: { value: span } }, vec = (c, k) => ({ value: new THREE.Vector3(...c).multiplyScalar(k) });
  const pic = baker.target2D(size, size, `${NOISE}${GLOW}
uniform sampler3D uRock; uniform vec3 uD, uE1, uE2, uC, uWhite, uWhiteCol, uRed, uRedCol; uniform float uSpan;
float line(float x, float w){ float k = max(w,fwidth(x)*0.9); return exp(-pow(abs(x)/k,1.5))*sqrt(w/k); } /* never thinner than a texel, or it breaks into beads near the limb */
float smoke(vec3 n){ vec3 k = n+0.10*vnoise(n*0.9+0.3); return fbm12(k*vec3(0.95,1.35,0.95)+0.27)+0.45*texture(uNoise,k*3.3+0.6).g; }
vec4 ground(vec3 n){
  vec3 w = n+0.085*vnoise(n*1.05+0.1)+0.022*vnoise(n*4.1+0.6), tide = normalize(uWhite+uRed); float pull = smoothstep(-0.35,0.95,dot(n,tide)), big = texture(uNoise,w*0.42+0.20).r+0.5*texture(uNoise,w*1.3+0.7).g;
  float H = clamp(0.15+0.62*pull+1.25*big,0.0,1.2);
  /* cracks lie where a noise changes sign, so they join into a net: rifts as wide as seas, then faults, then fissures */
  float c1 = texture(uNoise,w*0.50+0.13).r+0.30*texture(uNoise,w*1.7+0.4).g, c2 = texture(uNoise,w*1.45+0.52).a+0.33*texture(uNoise,w*4.9+0.1).r, c3 = texture(uNoise,w*4.3+0.33).g+0.35*texture(uNoise,w*13.0).a, c4 = texture(uNoise,w*12.0+0.7).r;
  float rift = line(c1,0.007+0.018*H*H), fault = line(c2,0.005+0.010*H), fis = line(c3,0.020)*smoothstep(0.16,0.75,H), hair = line(c4,0.030)*smoothstep(0.55,1.15,H);
  float sea = smoothstep(0.25,0.32,big+0.16*pull), raft = smoothstep(0.34,0.52,texture(uNoise,w*3.4+0.2).b+0.10*texture(uNoise,w*11.0).g)*smoothstep(0.30,0.50,texture(uNoise,w*9.0+0.6).b+0.12*texture(uNoise,w*27.0).r); /* cooled rafts drift on the lava seas */
  vec4 r1 = texture(uRock,w*3.1), r2 = texture(uRock,w.zxy*9.7), r3 = texture(uRock,w.yzx*27.0); float h = r1.a*0.6+r2.a*0.35+r3.a*0.2;
  float hot = max(max(rift*1.10,fault*0.84*smoothstep(0.02,0.5,H)),max(fis*0.60,hair*0.42)); float shore = sea*(1.0-smoothstep(0.32,0.46,big+0.16*pull)); hot = max(hot,sea*mix(0.80+0.20*shore,0.27+0.45*max(fis,hair),raft)); hot *= 0.86+0.5*texture(uNoise,w*6.1+0.8).r-0.25*h; 
  vec3 g = r1.xyz*0.16+r2.yzx*0.13+r3.zxy*0.10; g -= n*dot(g,n); vec3 m = normalize(n-g*0.55*(1.0-sea)); vec3 al = mix(vec3(0.060,0.050,0.047),vec3(0.17,0.115,0.085),smoothstep(-0.2,0.4,big+0.5*h))*(1.0+0.6*h); al = mix(al,vec3(0.24,0.20,0.13),smoothstep(0.18,0.4,texture(uNoise,w*0.9+0.9).a)*0.5);
  float lw = max(dot(m,uWhite),0.0)*smoothstep(-0.04,0.10,dot(n,uWhite)), lr = max(dot(m,uRed)+0.10,0.0)*smoothstep(-0.16,0.16,dot(n,uRed)); vec3 col = al*(uWhiteCol*lw+uRedCol*lr);
  col += glow(hot)*0.80; col += vec3(0.50,0.085,0.016)*(H*H*(0.020+0.10*sea)+0.10*line(c1,0.050)*(0.3+H)+0.045*line(c2,0.040)*H); /* glare on the slopes nearby */
  float ash = smoothstep(0.02,0.42,smoke(n)+0.10*pull); float thick = 1.0-exp(-ash*2.4); vec3 up = normalize(n), sm = vec3(smoke(n+uWhite*0.02)); float relief = clamp(0.6+3.2*(smoke(n)-sm.x),0.15,1.5);
  vec3 cl = vec3(0.115,0.100,0.094)*(uWhiteCol*max(dot(up,uWhite)+0.03,0.0)*relief+uRedCol*max(dot(up,uRed)+0.12,0.0)*0.8)+vec3(0.60,0.105,0.020)*(0.05+0.20*max(rift,sea*0.6)+0.05*fault)*H; col = mix(col,cl,thick*0.90);
  return vec4(col,1.0);
}
void main(){
  vec2 k = (vUv*2.0-1.0)*uSpan; vec3 rd = normalize(uD+uE1*k.x+uE2*k.y); float b = dot(rd,uC), dd = dot(uC,uC)-b*b, d = sqrt(dd), px = uSpan*2.0/${size}.0*b; vec4 col = vec4(0.0); vec3 pc = rd*b-uC, n = pc/max(d,1e-4);
  float cover = 1.0-smoothstep(1.0-px*0.7,1.0+px*0.7,d); float mu = sqrt(max(0.0,1.0-dd)); vec3 hit = normalize(pc-rd*mu); if (d < 1.04) col = ground(hit)*cover; if (cover > 0.0) n = hit; /* a little beyond the limb, so that derivatives stay sound at the edge */
  /* air: soot and sulphur, thickest at the limb, glowing where a star stands behind it */
  float sw = dot(n,uWhite), sr = dot(n,uRed), hgt = max(d-1.0,0.0), path = cover > 0.5 ? 0.030/(mu+0.045) : exp(-hgt/0.010)*0.72+exp(-hgt/0.034)*0.10;
  float fw = pow(max(dot(rd,uWhite),0.0),5.0), fr = pow(max(dot(rd,uRed),0.0),3.0); vec3 air = vec3(0.90,0.62,0.50)*uWhiteCol*smoothstep(-0.28,0.25,sw)*(0.10+0.55*fw) + vec3(1.0,0.42,0.20)*uRedCol*smoothstep(-0.38,0.30,sr)*(0.12+0.40*fr) + vec3(0.34,0.050,0.012)*0.55;
  float a = 1.0-exp(-path*1.5); col.rgb = col.rgb*(1.0-a*0.8)+air*a*0.34; 
  /* umbrella plumes of the largest volcanoes stand above the limb */
  float th = atan(dot(pc,uE1),dot(pc,uE2)); float pl = 0.0; for (int i=0;i<5;i++){ vec3 V = i==0 ? vec3(-0.40,0.058,0.050) : i==1 ? vec3(0.17,0.036,0.034) : i==2 ? vec3(-0.93,0.045,0.040) : i==3 ? vec3(0.52,0.066,0.060) : vec3(-0.12,0.018,0.016);
    float x = (th-V.x)*d, y = (d-1.0+0.004)/V.y; vec2 u = vec2(x/V.z,y); float n1 = texture(uNoise,vec3(u*vec2(0.22,0.30),float(i)*0.21)).r, n2 = texture(uNoise,vec3(u*vec2(0.8,0.8),float(i)*0.31)).g; float dome = length(vec2(u.x*0.62,u.y)); float shell = exp(-pow((dome-0.92+0.35*n1)/0.10,2.0))*step(0.0,y), fill = smoothstep(1.05,0.30,dome+0.45*n1)*0.70, stem = exp(-pow(u.x/(0.13+0.40*y*y),2.0))*smoothstep(1.0,0.1,y)*0.9; pl += (shell*0.10+fill+stem)*max(0.0,0.6+1.2*n1+0.8*n2)*step(-0.05,y); }
  pl *= 1.0-cover; float pa = 1.0-exp(-pl*0.75); vec3 pcol = vec3(0.60,0.50,0.46)*(uWhiteCol*smoothstep(-0.25,0.2,sw)*(0.10+0.5*fw)+uRedCol*smoothstep(-0.3,0.2,sr)*(0.12+0.35*fr))+vec3(0.9,0.20,0.04)*exp(-hgt/0.012)*0.8; col.rgb = col.rgb*(1.0-pa)+pcol*pa;
  float A = max(cover,1.0-(1.0-a*0.65)*(1.0-pa*0.7)); gl_FragColor = vec4(col.rgb,A);
}`, { uNoise: { value: noise }, uRock: { value: rock }, uC: { value: centre }, uWhite: { value: white }, uWhiteCol: vec(whiteCol, 3.2), uRed: { value: red }, uRedCol: vec(redCol, 1.5), ...frame }, { mips: true });
  const U = { uNoise: { value: noise }, uPic: { value: pic.texture }, uTime: { value: 0 }, uGain: { value: 1 }, ...frame };
  const mesh = fullscreen(new THREE.ShaderMaterial({ ...OVER, uniforms: U, vertexShader: FULL_VERT, fragmentShader: `${NOISE}uniform sampler2D uPic; uniform vec3 uD, uE1, uE2; uniform float uSpan, uTime, uGain; varying vec3 vDir;
void main(){
  float c = dot(vDir,uD); vec2 k = vec2(dot(vDir,uE1),dot(vDir,uE2))/(max(c,1e-4)*uSpan); vec4 p = texture(uPic,k*0.5+0.5); if (c <= 0.0 || max(abs(k.x),abs(k.y)) >= 1.0 || p.a+p.r < 0.002) discard;
  float heat = sat((p.r-p.b*2.2)*1.6); float f = textureLod(uNoise,vec3(k*1.3,uTime*0.0035),0.0).r+0.6*textureLod(uNoise,vec3(k*4.7+uTime*0.0016,uTime*0.009),0.0).g; float grain = texture(uNoise,vec3(k*9.0,0.3)).g+0.7*texture(uNoise,vec3(k*27.0,0.6)).a;
  p.rgb *= (1.0+0.75*f*heat)*(1.0+0.42*grain)*uGain; gl_FragColor = p;
}` }), 6);
  return { mesh, U, dispose() { pic.dispose(); } };
}
