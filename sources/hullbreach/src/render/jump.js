import * as THREE from 'three';
import { cubeSphere } from './env/rocks.js';
import { rng } from '../math.js';

/**
 * Arrival and departure by jump drive. Purely visual; the caller spawns or removes the ship.
 * arrive({ pos, dir, length }) and depart({ pos, dir, length }) start one effect each, both take about DURATION seconds and
 * are brightest at BLINK, which is the moment to show or hide the ship. Optional: vel, when the ship moves already.
 *
 * Arrival: space tears along the flight line, the tear opens into a black, lens-edged spindle around the hull, at BLINK it bursts, a bright front
 * runs from bow to stern and a shock ring lights the dust. Departure is the same event backwards: the spindle closes over the ship and collapses into its bow.
 * All jumps together are one instanced draw call; every motion is computed in the vertex shader from the start time.
 */
export const DURATION = 2.4, BLINK = .9;
const MAX = 12, FAR = 3.1;

const SHELL = 0, SEAM = 1, FLARE = 2, RING = 3, SHEET = 4, MOTE = 5;

function build() {
  const pos = [], aux = [], idx = [], r = rng(77);
  const v = (x, y, z, part, cx = 0, cy = 0, s = 0) => { pos.push(x, y, z); aux.push(part, cx, cy, s); return pos.length / 3 - 1; };
  const quad = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  const strip = (n, make) => { let last = null; for (let i = 0; i <= n; i++) { const e = make(i / n); if (last) quad(last[0], e[0], e[1], last[1]); last = e; } };
  const S = cubeSphere(12), base = pos.length / 3; for (let i = 0; i < S.dirs.length; i += 3) v(S.dirs[i], S.dirs[i + 1], S.dirs[i + 2], SHELL); for (const i of S.idx) idx.push(base + i);
  strip(40, (t) => [-1, 1].map((s) => v(0, 0, t * 2 - 1, SEAM, 0, s)));
  quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => v(0, 0, 0, FLARE, x, y)));
  strip(120, (t) => [-1, 1].map((s) => v(Math.cos(t * 6.283185), Math.sin(t * 6.283185), 0, RING, t, s)));
  strip(96, (t) => [0, 1].map((s) => v(Math.cos(t * 6.283185), Math.sin(t * 6.283185), 0, SHEET, t, s)));
  for (let i = 0; i < 300; i++) {
    const z = r.range(-1, 1), a = r.range(0, 6.283185), q = Math.sqrt(1 - z * z), d = .16 + .84 * r() ** .6, s = r();
    quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => v(q * Math.cos(a) * d, q * Math.sin(a) * d, z * d, MOTE, x, y, s)));
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 4)); g.setIndex(idx); return g;
}

const HEAD = /* glsl */`
#define BLINK ${BLINK.toFixed(3)}
#define LIFE ${DURATION.toFixed(3)}
#define FAR ${FAR.toFixed(2)}
flat varying float vPart; flat varying vec4 vT;   /* age, seconds since the blink, 1 = departure, seed */
varying vec4 vA; varying vec3 vN, vV, vD; varying float vG;
float ease(float a, float b, float x){ return smoothstep(a, b, x); }
float hash(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }`;

const VERT = /* glsl */`
attribute vec4 aux; attribute vec4 iPos, iDir, iVel; uniform float uNow, uHigh;
${HEAD}
const vec4 GONE = vec4(2.,2.,2.,1.);
void main(){
  float t = uNow-iPos.w, b = t-BLINK, leave = iVel.w > 1. ? 1. : 0., L = iDir.w; vPart = aux.x; vT = vec4(t, b, leave, fract(iVel.w)*40.); vA = vec4(0.); vN = vec3(0.,0.,1.); vV = vN; vD = vN; vG = 0.; gl_Position = GONE;
  if (t < 0. || t > LIFE) return;
  vec3 d = iDir.xyz, u = normalize(cross(abs(d.y) < .9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.), d)), w = cross(d, u), o = iPos.xyz+iVel.xyz*b, p; mat3 M = mat3(u, w, d); float past = max(b, 0.);
  float px = 2./(projectionMatrix[1][1]*uHigh);   /* metres per pixel at one metre */
  if (aux.x < .5) {        /* spindle around the hull */
    float open = leave < .5 ? ease(.22,.86,t)*(1.+.16*past) : 1.-.985*ease(-.03,.15,b), slim = leave < .5 ? ease(.10,.55,t) : 1.-.80*ease(.02,.20,b);
    if (open < .01) return; vec3 r = vec3(vec2(.165*L+5.)*open, .60*L*slim); float bow = leave < .5 ? .60*L*(1.-slim) : .60*L*(1.-slim);
    p = o+M*(position*r)+d*bow; vA = vec4(position, L); vN = normalize(M*(position/r)); vV = normalize(cameraPosition-p); vD = d;
  } else if (aux.x < 1.5) {   /* the tear itself, a ribbon that always faces the camera */
    float reach = leave < .5 ? ease(.02,.42,t) : ease(0.,.10,b); if (leave > .5 && b < 0.) return;
    float s = leave < .5 ? mix(1., position.z, reach)*.78 : mix(.45, .45+(position.z*.5+.5)*3.2, reach);
    float j = L*.016*(1.-.8*ease(.5,.9,t)); vec3 off = u*(noise(vec3(s*9.,vT.w,1.))-.5)+w*(noise(vec3(s*9.,vT.w,7.))-.5)+.45*(u*(noise(vec3(s*31.,vT.w,3.))-.5)+w*(noise(vec3(s*31.,vT.w,5.))-.5));
    p = o+d*s*L+off*j*(leave < .5 ? 1. : .3); vec3 v = cameraPosition-p; float l = length(v); vec3 side = cross(d, v/l); float sl = length(side); if (sl < .02) return;
    float wide = max(L*.030, px*l*5.); p += side/sl*aux.z*wide; vA = vec4(position.z, aux.z, wide/(px*l), sl); vG = min(1., L*.030/(px*l*5.));
  } else if (aux.x < 2.5) {   /* flash, pulled in front of the hull */
    o += d*L*.45*leave*ease(-.2,0.,b); vec3 v = cameraPosition-o; float l = length(v); vec3 f = v/l, x = d-f*dot(d,f); float lie = length(x); x = lie > .02 ? x/lie : normalize(cross(u,f)); vec3 y = cross(f, x);
    float pull = min(L*.66, l*.7); p = o+f*pull+(x*aux.y+y*aux.z)*L*1.5*(1.-pull/l); vA = vec4(aux.yz, 1.-.72*lie, 0.);
  } else if (aux.x < 3.5) {   /* shock front as a thin line */
    if (b < 0.) return; o += d*L*.45*leave; float R = L*(.10+2.5*b); vec3 c = u*position.x+w*position.y; p = o+c*R; vec3 v = cameraPosition-p; float l = length(v); vec3 side = normalize(cross(cross(d, c), v/l)+1e-5);
    float thick = max(L*.012, px*l*2.2); p += side*aux.z*thick; vA = vec4(aux.y, aux.z, position.xy); vG = min(1., .25+L*.012/(px*l*2.2)); vN.x = b;
  } else if (aux.x < 4.5) {   /* dust in the plane of the ring, lit from behind the front */
    if (b < 0.) return; o += d*L*.45*leave; float R = L*(.10+2.5*b); p = o+(u*position.x+w*position.y)*R*mix(.25,1.,aux.z); vA = vec4(position.xy, aux.z, R/L); vV = normalize(cameraPosition-p); vD = d;
  } else {                    /* motes flare up while the front passes */
    float far = length(position)*FAR, hit = b-far/3.0; if (hit < -.02) return; vec3 c = M*normalize(position); p = o+c*(far*L+hit*L*.10); vec3 v = cameraPosition-p; float l = length(v); vec3 a = c-v/l*dot(c,v/l); float al = length(a); a = al > .01 ? a/al : u; vec3 e = cross(a, v/l);
    float s = .07+.20*aux.w*aux.w, wide = max(s, px*l*.8), len = wide+L*.022*al*exp(-hit*7.); p += a*aux.y*len+e*aux.z*wide; vA = vec4(aux.yz, wide/len, aux.w); vG = exp(-max(hit,0.)*(3.+5.*aux.w))*ease(-.02,.0,hit)*min(1., s*s/(wide*wide)*9.)*(1.-ease(LIFE-.5,LIFE,t))*ease(.12,.40,l/L);
    if (vG < .004) return;
  }
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
}`;

const FRAG = /* glsl */`
precision highp float;
${HEAD}
const vec3 COLD = vec3(.50,.74,1.0), DEEP = vec3(.13,.26,.80);
void main(){
  float t = vT.x, b = vT.y, leave = vT.z, past = max(b,0.); vec3 col = vec3(0.); float a = 0.;
  if (vPart < .5) {
    vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) discard; float mu = clamp(dot(n,v),0.,1.), r = sqrt(1.-mu*mu), z = vA.z;
    float dark = leave < .5 ? .97*ease(.30,.62,t)*(1.-ease(0.,.07,b)) : .97*ease(.40,.86,t)*(1.-ease(.13,.19,b));
    float lens = leave < .5 ? ease(.26,.70,t)*(1.-ease(0.,.10,b)) : ease(.18,.80,t)*(1.-ease(.10,.19,b));
    /* starlight from behind is drawn out into arcs that crowd towards the edge, as around any strong lens */
    /* angles are counted from the right hand of the camera: from the axis of the ship they would all be the same when it is seen from behind, and the arcs close to rings */
    vec3 right = vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]), e1 = normalize(right-v*dot(right,v)), e2 = cross(v,e1); vec2 q = normalize(vec2(dot(n,e1),dot(n,e2))+1e-5); float k = 1./(1.045-r);
    float arc = noise(vec3(q*2.6, k*1.3+vT.w)); arc = pow(max(arc*1.55-.62,0.),2.)*3.2; float thin = noise(vec3(q*5.5, k*4.1-t*1.4+vT.w)); arc += pow(max(thin*1.6-.75,0.),2.)*3.*(1.-ease(.2,.7,fwidth(k)*4.1)); arc *= 1.-ease(.3,1.,fwidth(k)*1.3);
    float w = max(fwidth(r)*1.4, .010), edge = exp(-pow((r-.945)/w,2.))*min(1.,.016/w+.35), fade = 1.-ease(.955,1.,r);
    float body = fade; a = dark*body;
    float knots = .35+1.1*noise(vec3(q*3.4, t*5.+vT.w));
    col += lens*(mix(vec3(1.,.86,.70),COLD,noise(vec3(q*1.7,k*.7)))*arc*ease(.40,.93,r)*1.7 + mix(COLD,vec3(1.),.45)*edge*knots*(3.+9.*ease(.55,.9,t)))*body;
    /* the front: a narrow band along the hull, with charge left on the skin behind it */
    float s = leave < .5 ? mix(1.12,-1.25,(b+.02)/.30) : mix(-1.15,1.25,(t-.30)/.58), dz = (z-s)*(leave < .5 ? 1. : -1.), bw = max(.018, fwidth(z)*1.2);
    float on = leave < .5 ? ease(-.02,.0,b)*(1.-ease(.30,.34,b)) : ease(.28,.34,t)*(1.-ease(.86,.90,t)); float face = .30+.70*r*r;
    col += mix(COLD,vec3(1.),.6)*exp(-pow(dz/bw,2.))*on*22.*face*fade;
    float wake = step(0.,dz)*exp(-dz*(leave < .5 ? 2.2 : 3.))*on; float glow = leave < .5 ? exp(-past*3.8)*step(0.,b)*(1.-on*.6)*ease(0.,.12,b) : 0.;
    /* threads of charge stretched along the hull */
    vec3 pq = vec3(normalize(vA.xy+1e-4)*6.5, z*1.5); float f1 = noise(pq-vec3(0.,0.,t*1.6)+vT.w), f2 = noise(pq*vec3(3.1,3.1,1.7)-vec3(0.,0.,t*2.6)+vT.w); float fil = pow(max(f1*1.25-.2,0.),2.)*(.25+1.9*pow(f2,3.));
    col += (mix(DEEP,COLD,sat_(wake+glow))*fil*(wake*3.2+glow*1.5)*(.08+.92*r*r*r))*fade;
  } else if (vPart < 1.5) {
    float x = abs(vA.y), core = exp(-pow(x*vA.z/1.1,2.)), halo = exp(-x*x*7.)*.10; float tip = ease(1.,.86,abs(vA.x));
    float on = leave < .5 ? (ease(.02,.20,t)*.35+3.2*pow(clamp(t/BLINK,0.,1.),5.))*(1.-ease(0.,.16,b)) : 2.6*exp(-past*7.);
    float run = .45+.9*noise(vec3(vA.x*14.+t*(leave < .5 ? 9. : -30.),vT.w,t*3.)); col += mix(COLD,vec3(1.),core*.7)*(core*9.+halo*6.)*on*run*tip*vG*clamp(vA.w*2.5,0.,1.);
  } else if (vPart < 2.5) {
    float r2 = dot(vA.xy,vA.xy); if (r2 > 1.) discard; float pre = pow(clamp(t/BLINK,0.,1.),20.), peak = b < 0. ? pre*.012 : exp(-b*17.);
    /* the burst follows the tear, so it is long and flat when seen from the side */
    float x = 2.25*(vA.x*vA.x*vA.z+vA.y*vA.y*2.6)*(1.+past*26.), rest = 1.-r2; col += (mix(vec3(1.),COLD,ease(0.,.18,x))*(exp(-x*24.)+exp(-x*9.)*.045)*36. + mix(COLD,DEEP,.35)*exp(-x*3.4)*.45)*peak*rest*rest;
  } else if (vPart < 3.5) {
    float x = vA.y; float torn = .10+2.2*pow(noise(vec3(vA.zw*4.,vT.w+b*.5)),2.)*(.3+noise(vec3(vA.zw*19.,vT.w))); col += mix(vec3(1.),COLD,ease(0.,.4,b))*exp(-x*x*5.)*torn*vG*8.*exp(-b*3.6)*(1.-ease(LIFE-BLINK-.35,LIFE-BLINK,b));
  } else if (vPart < 4.5) {
    float u = vA.z, R = vA.w; vec2 q = vA.xy; float r = mix(.25,1.,u); vec2 pl = q*r*R; float cl = noise(vec3(pl*2.3,vT.w))*.65+noise(vec3(pl*6.1,vT.w+3.))*.35; float ray = .35+.9*pow(noise(vec3(q*26.,vT.w)),2.);
    float lit = pow(r,9.)*1.0+pow(r,2.5)*.07; float slant = .35+.65*(1.-abs(dot(normalize(vV),vD))); col += mix(DEEP,COLD,lit)*lit*pow(cl,2.4)*ray*11.*slant*exp(-b*2.9)*ease(0.,.05,b)*ease(0.,.2,u)*(1.-ease(.97,1.,u));
  } else {
    vec2 q = vA.xy; q.x = sign(q.x)*max(0.,abs(q.x)-(1.-vA.z))/max(vA.z,1e-3); float d = dot(q,q); col += mix(COLD,vec3(1.),vA.w)*max(0.,1.-d)*vG*5.;
  }
  if (a+col.r+col.g+col.b < .0008) discard;
  gl_FragColor = vec4(col, a);
}`.replace('sat_(wake+glow)', 'clamp(wake+glow,0.,1.)');

const still = new THREE.Vector3();

export class JumpFX {
  constructor(scene) {
    this.scene = scene; this.time = 0; this.next = 0; this.until = -1; this.seed = 1; this.size = new THREE.Vector2(); this.flashes = [];
    const g = this.geo = build(), at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.pos = at('iPos'); this.dir = at('iDir'); this.vel = at('iVel'); for (let i = 0; i < MAX; i++) this.pos.array[i * 4 + 3] = -1e6; g.instanceCount = MAX;
    this.slots = Array.from({ length: MAX }, () => ({ pos: new THREE.Vector3(), vel: new THREE.Vector3(), length: 0, at: -1e6, lit: true }));
    this.mat = new THREE.ShaderMaterial({ uniforms: { uNow: { value: 0 }, uHigh: { value: 900 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 25;
    m.onBeforeRender = (r) => { const t = r.getRenderTarget(); this.mat.uniforms.uHigh.value = t ? t.viewport.w : r.getDrawingBufferSize(this.size).y; };
    scene.add(m);
  }

  start({ pos, dir, length, vel = still, ride = null }, leave) {
    const i = this.next, s = this.slots[i], o = i * 4, k = 1 / (Math.hypot(dir.x, dir.y, dir.z) || 1); this.next = (i + 1) % MAX; this.seed = (this.seed * 1.618034) % 1;
    this.pos.array[o] = pos.x; this.pos.array[o + 1] = pos.y; this.pos.array[o + 2] = pos.z; this.pos.array[o + 3] = this.time;
    this.dir.array[o] = dir.x * k; this.dir.array[o + 1] = dir.y * k; this.dir.array[o + 2] = dir.z * k; this.dir.array[o + 3] = length;
    this.vel.array[o] = vel.x; this.vel.array[o + 1] = vel.y; this.vel.array[o + 2] = vel.z; this.vel.array[o + 3] = this.seed * .98 + (leave ? 1.001 : 0);
    this.pos.needsUpdate = this.dir.needsUpdate = this.vel.needsUpdate = true;
    s.pos.copy(pos); s.vel.copy(vel); s.length = length; s.at = this.time; s.lit = false; s.ride = ride; this.until = Math.max(this.until, this.time + DURATION); this.mesh.visible = true;
  }

  /** pos is the centre of the ship at BLINK, dir its heading, length in metres. ride: an object with pos that the effect sticks to after BLINK, for ships that brake. */
  arrive(o) { this.start(o, false); }
  depart(o) { this.start(o, true); }

  /** time: battle time in seconds. lights: the light pool of the effects, so that the flash falls on hulls nearby. */
  update(time, lights = null) {
    this.time = time; this.mat.uniforms.uNow.value = time; if (!this.mesh.visible) return;
    if (lights) for (const s of this.slots) if (!s.lit && time >= s.at + BLINK) { s.lit = true; lights.flash(s.pos, s.vel, time, .9, 90 * s.length * s.length, .72, .86, 1, 4); }
    for (let i = 0; i < MAX; i++) { const s = this.slots[i], p = s.ride?.pos; if (!p) continue; if (time > s.at + DURATION) { s.ride = null; continue; } if (time >= s.at + BLINK) { const o = i * 4, b = time - s.at - BLINK, l = this.pos.array; l[o] = p.x - s.vel.x * b; l[o + 1] = p.y - s.vel.y * b; l[o + 2] = p.z - s.vel.z * b; this.pos.needsUpdate = true; } }
    if (time > this.until) this.mesh.visible = false;
  }

  clear() { for (let i = 0; i < MAX; i++) { this.pos.array[i * 4 + 3] = -1e6; this.slots[i].lit = true; this.slots[i].ride = null; } this.pos.needsUpdate = true; this.until = -1; this.mesh.visible = false; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}
