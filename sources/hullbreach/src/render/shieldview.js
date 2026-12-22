import * as THREE from 'three';

const HITS = 8, TINT = [new THREE.Vector3(.28, .66, 1), new THREE.Vector3(1, .46, .2)];
let spheres = null;          // near and far

const VERT = /* glsl */`
uniform vec3 uAxes;
uniform vec4 uHit[${HITS}], uBreak, uBack;
uniform float uPow[${HITS}], uTime;
varying vec3 vP;
varying vec3 vN;
varying vec3 vView;
varying float vNear;                     // 0 where nothing can glow: most of the surface, most of the time
void main() {
  vP = position * uAxes;
  vNear = any(lessThan(uTime - uBreak, vec4(1.1))) || any(lessThan(uTime - uBack, vec4(1.4))) ? 1. : 0.;
  float edge = max(uAxes.x, max(uAxes.y, uAxes.z)) * .13;      // longest edge of the far sphere
  for (int i = 0; i < ${HITS}; i++) {
    float age = uTime - uHit[i].w; if (age < 0. || age > 1.6) continue;
    float p = uPow[i]; if (distance(vP, uHit[i].xyz * uAxes) < max(13. + 45. * p, age * (46. + 40. * p) + 7. + 31. * age) + edge) vNear = 1.;
  }
  vN = normalize(mat3(modelMatrix) * (position / uAxes));
  vec4 w = modelMatrix * vec4(vP, 1.);   // the matrix only moves and turns, the size comes from uAxes
  vView = cameraPosition - w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FRAG = /* glsl */`
precision highp float;
uniform vec3 uAxes, uTint;
uniform vec4 uHit[${HITS}];     // point on the unit sphere, time of the hit
uniform float uPow[${HITS}];
uniform vec4 uBreak, uBack;     // time at which each side broke or came back: bow, stern, port, starboard
uniform float uTime;
varying vec3 vP;
varying vec3 vN;
varying vec3 vView;
varying float vNear;

float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  if (vNear <= 0.) discard;
  vec3 v = normalize(vView);
  float rim = pow(1. - abs(dot(normalize(vN), v)), 2.5);
  // charge runs along thin threads instead of filling the surface evenly
  float n = noise(vP * .21 + uTime * .5) * .62 + noise(vP * .5 - uTime * .8) * .38;
  float thread = pow(1. - abs(n * 2. - 1.), 7.);
  float glow = 0., core = 0.;
  for (int i = 0; i < ${HITS}; i++) {
    float age = uTime - uHit[i].w; if (age < 0. || age > 1.6) continue;
    float p = uPow[i], d = distance(vP, uHit[i].xyz * uAxes), r = 5. + 17. * p;
    float ring = (d - age * (46. + 40. * p)) / (2.5 + age * 11.);
    core += exp(-d * d / (r * r * .22)) * exp(-age * 9.) * (.5 + 1.6 * p);
    glow += exp(-d * d / (r * r * 1.2)) * exp(-age * 3.8) * (.12 + .5 * p) * (.25 + 1.9 * thread) + exp(-ring * ring) * exp(-age * 4.6) * (.04 + .2 * p) * (.35 + 1.1 * thread);
  }
  // sides meet along the diagonals; the charge frays the edge
  float lat = smoothstep(-6., 6., abs(vP.x) - abs(vP.z) + (n - .5) * 40.);
  vec4 side = vec4((1. - lat) * step(vP.z, 0.), (1. - lat) * step(0., vP.z), lat * step(vP.x, 0.), lat * step(0., vP.x));
  for (int i = 0; i < 4; i++) {
    if (side[i] < .01) continue;
    float t = (uTime - uBreak[i]) / 1.1, u = (uTime - uBack[i]) / 1.4;
    // breaking: a flash, then the threads burn away from many spots at once
    if (t < 1.) { float e = n - .15 - t * .75, f = 1. - t; glow += side[i] * (exp(-t * 14.) * (.12 + .3 * rim) + smoothstep(.02, 0., abs(e)) * .75 * f + step(0., e) * thread * .3 * f + rim * .12 * f); }
    if (u < 1.) { float e = n - .85 + u * .7; glow += side[i] * smoothstep(.02, 0., abs(e)) * .3 * (1. - u); }
  }
  float a = glow * (.75 + rim * 1.1);
  vec3 c = uTint * a * 1.7 + mix(uTint, vec3(1.), .7) * core * 2.4;
  // fade out right in front of the lens
  c *= smoothstep(4., 22., length(vView));
  if (max(c.r, max(c.g, c.b)) < .003) discard;
  gl_FragColor = vec4(c, 1.);
}`;

/** Invisible until something hits it: ripples around impacts, a crackling collapse of one side, a faint return. */
export class ShieldView {
  constructor(scene, ship) {
    spheres ||= [new THREE.IcosahedronGeometry(1, 24), new THREE.IcosahedronGeometry(1, 9)];
    this.ship = ship; this.scene = scene; this.next = 0; this.until = -1;
    const S = ship.shield, no = -1e3;
    this.u = { uAxes: { value: S.axes }, uTint: { value: TINT[ship.side ? 1 : 0] }, uTime: { value: 0 }, uHit: { value: Array.from({ length: HITS }, () => new THREE.Vector4(0, 0, 1, no)) }, uPow: { value: new Float32Array(HITS) }, uBreak: { value: new THREE.Vector4(no, no, no, no) }, uBack: { value: new THREE.Vector4(no, no, no, no) } };
    this.mesh = new THREE.Mesh(spheres[0], new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    this.size = Math.max(S.axes.x, S.axes.y, S.axes.z); this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(), this.size); this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
    this.m = new THREE.Matrix4(); this.p = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1);
  }

  hit(h, power, time) {
    const k = this.next; let slot = k;
    // rapid fire on one spot feeds the same ripple
    if (power < .1) for (let i = 0; i < HITS; i++) { const o = this.u.uHit.value[i]; if (time - o.w < .12 && (o.x - h.x) ** 2 + (o.y - h.y) ** 2 + (o.z - h.z) ** 2 < .02) return; }
    this.next = (k + 1) % HITS; this.u.uHit.value[slot].set(h.x, h.y, h.z, time); this.u.uPow.value[slot] = power; this.until = Math.max(this.until, time + 1.7);
  }
  collapse(side, time) { this.u.uBreak.value.setComponent(side, time); this.until = Math.max(this.until, time + 1.2); }
  restore(side, time) { this.u.uBack.value.setComponent(side, time); this.until = Math.max(this.until, time + 1.5); }

  update(time, force = false, eye = null) {
    const on = force || (time < this.until && !this.ship.body.dead); this.mesh.visible = on; if (!on) return;
    this.u.uTime.value = time; const B = this.ship.body; B.toWorld(this.ship.shield.mid, this.p); this.mesh.geometry = spheres[!force && eye && this.p.distanceTo(eye) > this.size * 9 ? 1 : 0]; this.mesh.matrix.compose(this.p, B.quat, this.one); this.mesh.matrixWorldNeedsUpdate = true;
  }

  dispose() { this.scene.remove(this.mesh); this.mesh.material.dispose(); }
}
