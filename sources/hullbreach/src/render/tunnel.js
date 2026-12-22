import * as THREE from 'three';
import { rng } from '../math.js';

/**
 * The inside of a jump, seen along the flight line of the own ship. One mesh, one shader, one draw call:
 * a triangle behind everything that shows the walls of the tunnel, and streaks of light in real space that pass between the ships.
 *
 *   place(pos, quat, size)   where the ship is and how wide its formation is in metres
 *   set(t, open, burst)      seconds in the tunnel; 0..1 how far the mouth has opened, the map shows through it; seconds since the exit or -1
 *   band[i]                  (angle, z in radii ahead, strength, -) patches of light on the wall, the lights on the hull follow them
 * The walls are computed on nested cylinders, so everything in them moves with true perspective. Nothing here takes part in the simulation.
 */
const RIBBONS = 220;
export const BANDS = 3;

function build() {
  const pos = [-1, -1, 0, 3, -1, 0, -1, 3, 0], aux = [-1, 0, 0, 0, -1, 0, 0, 0, -1, 0, 0, 0], idx = [0, 1, 2], r = rng(4711);
  for (let i = 0; i < RIBBONS; i++) {
    const b = pos.length / 3, q = r(), a = r.range(0, 6.283185), ph = r(), len = r(), hot = r();
    for (const [x, y] of [[0, -1], [1, -1], [1, 1], [0, 1]]) { pos.push(a, .45 + 2.6 * q ** 1.4, ph); aux.push(x, y, len, hot); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aux', new THREE.Float32BufferAttribute(aux, 4)); g.setIndex(idx); return g;
}

const VERT = /* glsl */`
attribute vec4 aux; uniform mat3 uAxis; uniform vec3 uPos; uniform vec4 uRun; uniform float uSize, uPix;
varying vec3 vRay; varying vec4 vS; varying float vSky;
void main(){
  if (aux.x < -.5) {
    vSky = 1.; vS = vec4(0.); vec3 e = vec3((position.x+projectionMatrix[2][0])/projectionMatrix[0][0], (position.y+projectionMatrix[2][1])/projectionMatrix[1][1], -1.);
    vRay = (e*mat3(viewMatrix))*uAxis; gl_Position = vec4(position.xy, 1., 1.); return;
  }
  vSky = 0.; vRay = vec3(0.);
  /* a streak runs from far ahead to behind the camera; after the exit it stands still and shrinks */
  float span = 26., speed = 15.*(.7+.6*aux.w), z = 20.-mod(position.z*span+uRun.x*speed, span), len = (1.1+3.4*aux.z*aux.z)*(uRun.z < 0. ? 1. : exp(-uRun.z*9.));
  vec2 c = vec2(cos(position.x), sin(position.x))*position.y; vec3 p = uPos+uAxis*(vec3(c, z+aux.x*len)*uSize), v = cameraPosition-p; float l = length(v); vec3 f = uAxis[2], side = normalize(cross(f, v)+1e-6);
  float w = uSize*(.0022+.0030*aux.w), wide = max(w, uPix*l*1.1); p += side*aux.y*wide*1.6;
  float near = smoothstep(.12, .7, l/uSize), far = 1.-smoothstep(9., 19., z);
  vS = vec4(aux.x, aux.y, near*far*min(1., w/wide)*(.35+2.6*pow(aux.w, 4.)), aux.w); gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.);
}`;

const FRAG = /* glsl */`
precision highp float;
uniform vec4 uRun, uBand[${BANDS}]; uniform vec3 uEye; uniform vec2 uBend; uniform float uPix, uFade;
varying vec3 vRay; varying vec4 vS; varying float vSky;
const vec3 COLD = vec3(.50,.74,1.0), DEEP = vec3(.13,.26,.80), WARM = vec3(1.,.86,.70);
float h1(float x){ return fract(sin(x*12.9898)*43758.5453); }
float h2(vec2 p){ vec3 q = fract(p.xyx*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float hash(vec3 p){ p = fract(p*.3183099+.1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float noise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
/* Where the ray meets a cylinder of radius R: distance k along the ray, point p on the wall. */
float wall(vec3 d, vec2 e, float R, out vec2 p){ float a = max(dot(d.xy,d.xy),1e-7), b = dot(e,d.xy), c = dot(e,e)-R*R, k = (-b+sqrt(max(b*b-a*c,0.)))/a; p = (e+d.xy*k)/R; return k; }
/* Streaks in n lanes along a cylinder. Whatever gets finer than a pixel turns into its mean, so nothing flickers towards the vanishing point. */
vec3 lanes(vec3 d, vec2 e, float R, float n, float fill, float speed, float len, float seed){
  vec2 p; float k = wall(d, e, R, p), z = d.z*k+uEye.z, th = atan(p.y,p.x)*.15915494+.5, x = th*n, id = floor(x), f = x-id-.5, a = h2(vec2(id,seed)), b = h2(vec2(id,seed+3.7));
  float P = len*(1.6+3.*b), s = z/P+uRun.x*speed*(.8+.4*a)/P+b*17., cell = floor(s), g = s-cell, q = h2(vec2(id+cell*57.,seed+9.1)), on = step(1.-fill,q), L = .22+.5*fract(q*13.7);
  float foot = uPix*k*n*.15915494/R, fz = uPix*k*k/(R*P), w0 = .035+.06*a, w = max(w0, foot*.75), y = (f-(b-.5)*.5)/w, line = exp(-y*y)*min(1.,w0/w);
  float seg = smoothstep(-fz-.004, fz+.004, g)*(1.-smoothstep(L*.35, L, g))*on, mean = fill*.32; seg = mix(seg, mean, smoothstep(.12,.6,fz)); line = mix(line, w0*1.7, smoothstep(.35,.9,foot));
  float hot = pow(fract(q*7.13),5.); return (mix(mix(DEEP,COLD,.55), vec3(1.), .15+.6*hot)+(WARM-COLD)*step(.965,a)*.7)*seg*line*(.5+4.5*hot);
}
void main(){
  float burst = uRun.z, still = burst < 0. ? 1. : exp(-burst*13.); vec3 col = vec3(0.); float cover = 0.;
  if (vSky < .5) { float y = vS.y*1.6; col = mix(COLD, vec3(1.), .3+.5*vS.w)*exp(-y*y*2.2)*smoothstep(0.,.06,vS.x)*(1.-smoothstep(.3,1.,vS.x))*vS.z*2.6*still*uFade; gl_FragColor = vec4(col, 0.); return; }
  vec3 d = normalize(vRay); vec2 e = uEye.xy; float ahead = max(d.z, 1e-3), rho = length(d.xy)/ahead; d.xy -= uBend*ahead*exp(-rho*2.6); d = normalize(d); rho = d.z > 0. ? length(d.xy)/d.z : 1e3;
  if (still > .01) {
    vec3 s = lanes(d,e,1.6,96.,.30,17.,3.2,1.)*1.0 + lanes(d,e,2.9,170.,.34,22.,5.,5.)*.9 + lanes(d,e,5.2,260.,.40,26.,8.,11.)*.7;
    /* veils: gas drawn out along the walls, dark in between */
    vec2 p; float k = wall(d, e, 3.6, p), z = d.z*k+uEye.z, far = exp(-max(z,0.)*.030); float n1 = noise(vec3(p*1.7, z*.075+uRun.x*1.15)), n2 = noise(vec3(p*6.5+7., z*.045+uRun.x*1.5)), n3 = noise(vec3(p*21., z*.035+uRun.x*1.9));
    float veil = pow(max(n1*1.5-.42,0.),1.6)*(.25+1.3*n2*n2)*(.45+.9*n3); veil = mix(.10, veil, far);
    float lit = 0.; float th = atan(p.y,p.x); for (int i = 0; i < ${BANDS}; i++) { float a = abs(mod(th-uBand[i].x+3.14159265,6.2831853)-3.14159265), dz = (z-uBand[i].y)*.55; lit += uBand[i].z*exp(-a*a*2.6-dz*dz); }
    col = s*(1.+1.6*lit) + mix(DEEP,COLD,clamp(n2*n1*1.6,0.,1.))*veil*(.75+3.2*lit) + DEEP*.012;
    /* the pull: light crowds into the vanishing point */
    float flick = .85+.3*noise(vec3(uRun.x*7.,1.,2.)); vec2 q = normalize(d.xy+1e-6); float ray = .55+.9*noise(vec3(q*5.,uRun.x*1.3))*noise(vec3(q*13.,uRun.x*2.1));
    if (d.z > 0.) col += (mix(DEEP,COLD,.5)*exp(-rho*7.)*.55*ray + COLD*exp(-rho*22.)*1.6*ray + vec3(.86,.94,1.)*exp(-rho*rho*5000.)*8.)*flick;
    cover = burst < 0. ? 1. : 0.; col *= uFade*still;
  }
  if (uRun.y > 0. && burst < 0.) {   /* the mouth: a bright, frayed edge that comes towards the camera, the map behind it */
    vec2 q = normalize(d.xy+1e-6); float R = .012*exp(uRun.y*uRun.y*5.1), r = d.z > 0. ? rho : 1e3, fray = 1.+.16*(noise(vec3(q*3.,uRun.x*5.))-.5)+.05*(noise(vec3(q*14.,uRun.x*9.))-.5), x = r/(R*fray);
    float in_ = 1.-smoothstep(.93,1.,x), edge = exp(-pow((x-1.)*(x < 1. ? 13. : 5.),2.)), halo = x > 1. ? exp(-(x-1.)*1.6) : 0.;
    col = col*(1.-in_)*(1.+2.*halo)+mix(COLD,vec3(1.),.55)*edge*(7.+9.*uRun.y)*(.5+1.1*noise(vec3(q*9.,uRun.x*11.)))+COLD*halo*1.1; cover *= 1.-in_;
  }
  if (burst >= 0.) col += mix(COLD,vec3(1.),exp(-burst*18.))*(2.6*exp(-burst*burst*900.)+.5*exp(-burst*20.)+.10*exp(-burst*6.)*min(1.,rho*.7));
  if (cover+col.r+col.g+col.b < .0008) discard;
  gl_FragColor = vec4(col, cover);
}`;

const m = new THREE.Matrix4(), v = new THREE.Vector3();

export class Tunnel {
  constructor(scene) {
    this.scene = scene; this.pos = new THREE.Vector3(); this.size = 100; this.band = Array.from({ length: BANDS }, () => new THREE.Vector4(0, 0, 0, 0));
    this.u = { uAxis: { value: new THREE.Matrix3() }, uPos: { value: this.pos }, uRun: { value: new THREE.Vector4(0, 0, -1, 0) }, uSize: { value: 100 }, uPix: { value: .001 }, uEye: { value: new THREE.Vector3() }, uBend: { value: new THREE.Vector2() }, uFade: { value: 1 }, uBand: { value: this.band } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const x = this.mesh = new THREE.Mesh(build(), this.mat); x.frustumCulled = false; x.matrixAutoUpdate = false; x.visible = false; x.renderOrder = -5; const size = new THREE.Vector2();
    x.onBeforeRender = (r, s, cam) => {
      const t = r.getRenderTarget(), high = t ? t.viewport.w : r.getDrawingBufferSize(size).y; this.u.uPix.value = 2 / (cam.projectionMatrix.elements[5] * high);
      v.setFromMatrixPosition(cam.matrixWorld).sub(this.pos).divideScalar(this.size); const e = this.u.uAxis.value.elements; this.u.uEye.value.set(v.x * e[0] + v.y * e[1] + v.z * e[2], v.x * e[3] + v.y * e[4] + v.z * e[5], v.x * e[6] + v.y * e[7] + v.z * e[8]);
    };
    scene.add(x);
  }

  /** Right, up and forward of the ship are the axes of the tunnel. */
  place(pos, quat, size) { this.pos.copy(pos); this.size = this.u.uSize.value = size; const e = m.makeRotationFromQuaternion(quat).elements; this.u.uAxis.value.set(e[0], e[4], -e[8], e[1], e[5], -e[9], e[2], e[6], -e[10]); }

  set(t, open = 0, burst = -1, fade = 1) { this.u.uRun.value.set(t, open, burst, 0); this.u.uFade.value = fade; this.u.uBend.value.set(Math.sin(t * .9 + .6) * .045 + Math.sin(t * 2.3) * .012, Math.sin(t * .7 + 2) * .03 + .012).multiplyScalar(1 - open); this.mesh.visible = burst < .7; }

  /** Reflections and ambient light of the tunnel in the form every material understands. Same size as those of the maps, so no shader changes. */
  bake(renderer) {
    const s = new THREE.Scene(), p = new THREE.PMREMGenerator(renderer), home = this.mesh.parent, was = this.mesh.visible; s.add(this.mesh); this.mesh.visible = true; this.mesh.geometry.setDrawRange(0, 3); const eye = this.pos.clone(); this.pos.set(0, 0, 0);
    const rt = p.fromScene(s, .03, 1, 1e4); p.dispose(); this.pos.copy(eye); this.mesh.geometry.setDrawRange(0, Infinity); this.mesh.visible = was; if (home) home.add(this.mesh); return rt;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mat.dispose(); }
}
