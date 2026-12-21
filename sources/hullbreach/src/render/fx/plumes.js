import * as THREE from 'three';
import { frame, common, GLSL_COMMON, GLSL_DEPTH, PREMULTIPLIED, syncViewport } from './shared.js';
import { GLSL_RAY } from './volumes.js';
import { ensureTextures } from './textures.js';

const STRIDE = 20;

const VERT = GLSL_COMMON + /* glsl */`
in vec4 iX, iY, iZ, iP, iQ;   // unit axes with the origin in w, radius, throttle, seed, colour
out vec3 vRel;
flat out vec3 vO, vAx, vAy, vAz;
flat out vec4 vP;
flat out vec4 vCol;
void main() {
  float r = iP.x, th = iP.y;
  gl_Position = vec4(2., 2., 2., 1.);
  vRel = vO = vAx = vAy = vAz = vec3(0.); vP = vCol = vec4(0.);
  if (th <= .004) return;
  float len = iP.w > .5 ? 36. : 5. + 17. * th;      // in nozzle radii
  float z = position.z * .5 + .5, w = mix(1.25, 1.25 + len * (iP.w > .5 ? .46 : .34), z);
  vAx = iX.xyz; vAy = iY.xyz; vAz = iZ.xyz;
  vO = vec3(iX.w, iY.w, iZ.w) - cameraPosition;
  vRel = vO + (vAx * position.x * w + vAy * position.y * w + vAz * z * len) * r;
  vP = vec4(r, th, len, iP.z);
  vCol = vec4(iQ.xyz, iP.w);
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vRel, 1.);
}
`;

const FRAG = GLSL_COMMON + GLSL_DEPTH + GLSL_RAY + /* glsl */`
in vec3 vRel;
flat in vec3 vO, vAx, vAy, vAz;
flat in vec4 vP;
flat in vec4 vCol;
out vec4 outColor;

void main() {
  float r0 = vP.x, th = vP.y, len = vP.z, seed = vP.w;
  vec3 dir = normalize(vRel);
  // Everything below in nozzle space, lengths in nozzle radii.
  vec3 o = -vec3(dot(vO, vAx), dot(vO, vAy), dot(vO, vAz)) / r0;
  vec3 d = vec3(dot(dir, vAx), dot(dir, vAy), dot(dir, vAz));
  // Clip the ray to the slab of the plume and to its cone of vision.
  float ta = (0. - o.z) / d.z, tb = (len - o.z) / d.z;
  float s0 = max(min(ta, tb), .02), s1 = max(ta, tb);
  if (abs(d.z) < 1e-4) { s0 = .02; s1 = 1e6; }
  float dd = max(dot(d.xy, d.xy), 1e-5);
  float near = -dot(o.xy, d.xy) / dd;                                // closest approach to the axis
  float miss = length(o.xy + d.xy * near);
  bool vent = vCol.w > .5;
  float wide = 1.25 + len * (vent ? .46 : .34), halfw = wide * 1.06 / sqrt(dd);
  s0 = max(s0, near - halfw); s1 = min(s1, near + halfw);
  if (s1 <= s0) discard;
  s1 = min(s1, sceneAlong(dir) / r0);
  if (s1 <= s0) discard;

  // Equi-angular steps gather around the axis, where the light is, for any viewing angle.
  float D = max(miss, .45) / sqrt(dd);
  float a0 = atan((s0 - near) / D), a1 = atan((s1 - near) / D);
  float jit = dither();
  if (vent) {
    // Air leaving a breach: a cone that opens at a fixed angle, so its density falls with the square of the distance.
    // Slower and faster parcels draw it out into streaks.
    float tau = 0., glow = 0.;
    for (int i = 0; i < JET_STEPS; i++) {
      float an = mix(a0, a1, (float(i) + jit) / float(JET_STEPS)), tn = tan(an), s = near + D * tn;
      float ds = D * (1. + tn * tn) * (a1 - a0) / float(JET_STEPS);
      vec3 p = o + d * s;
      float z = clamp(p.z, 0., len), wz = .80 + z * .27, hr = length(p.xy) / wz;
      vec2 c = p.xy / wz;
      vec4 n = textureLod(tNoise, vec3(c * .21, z * .016 - uTime * .85) + seed, 0.);
      vec4 m = textureLod(tNoise, vec3(c * .55 + n.rb * .12, z * .045 - uTime * 1.7) + seed * 3., 0.);
      float edge = hr + (n.r - .5) * 1.1;
      float body = exp(-edge * edge * 2.6) * (.25 + 1.5 * m.g * (.4 + n.g)) + .8 * exp(-hr * hr * 9.) * exp(-z * .16);
      float dens = body / (wz * wz) * (1. - smoothstep(.35, 1., z / len));
      tau += dens * ds;
    }
    float a = 1. - exp(-tau * 1.7 * th);
    float fwd = pow(max(dot(dir, uSunDir), 0.), 4.);
    vec3 lit = vCol.rgb * uSunRad * (.72 + fwd * 1.1 * (1. - a));
    outColor = vec4(lit * a, a * .96);
    return;
  }
  float flick = .90 + .16 * (hash11(floor(uTime * 47.) + seed * 99.) - .5) + .10 * sin(uTime * 83. + seed * 40.);
  float core = 0., flame = 0., halo = 0.;
  float cl = 1.3 + 3.3 * th;                                         // decay length of the core
  float cell = 1.5 + .9 * th;                                        // spacing of the shock cells
  for (int i = 0; i < STEPS; i++) {
    float an = mix(a0, a1, (float(i) + jit) / float(STEPS));
    float tn = tan(an), s = near + D * tn;
    float ds = D * (1. + tn * tn) * (a1 - a0) / float(STEPS);
    vec3 p = o + d * s;
    float z = clamp(p.z, 0., len), rr = length(p.xy);
    float fade = 1. - smoothstep(.45, 1., z / len);
    vec4 n = textureLod(tNoise, vec3(p.xy * .16, z * .030 - uTime * 2.3) + seed, 0.);
    float x = fract(z / cell + .1), damp = exp(-z / (cell * 1.7));
    float thread = rr / (.13 + .06 * sin(6.2832 * x) * damp + .013 * z), sleeve = rr / (.62 - .20 * smoothstep(0., cl, z) + .045 * z);
    float diamond = max(1. - rr * 2.2 - abs(x - .6) * 1.8, 0.) * damp * step(.4, z);       // two cones tip to tip
    core += (exp(-thread * thread) * exp(-z / cl) * (.45 + 1.1 * n.r) + diamond * diamond * 4.5) * fade * ds;
    flame += exp(-sleeve * sleeve * 1.8) * exp(-z / (cl * .75)) * (.25 + 1.9 * n.g * n.r) * fade * ds;
    float wh = .95 + .30 * z, hr = rr / wh, rim = (hr - .82) * 5.;                          // expansion fan and its edge
    halo += (exp(-hr * hr * 2.6) * (.55 + .9 * n.g) + .16 * exp(-rim * rim)) / (wh * wh) * fade * ds;
  }
  float gain = pow(th, .65) * flick;                               // an idling engine still shows
  vec3 c = vCol.rgb;
  vec3 light = (mix(c, vec3(1.), .35) * core * 7.5 + c * c * flame * 1.15 + c * c * halo * .15) * gain;
  outColor = vec4(light, 0.);
}
`;

/** Engine exhausts: one instanced draw, a short ray-march per pixel. */
export class Plumes {
  constructor(scene, capacity, quality, order) {
    this.capacity = capacity; this.items = []; this.jets = []; this.jetCount = 0; this.drawn = false;
    this.data = new Float32Array(capacity * STRIDE);
    this.buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1); this.buffer.setUsage(THREE.DynamicDrawUsage);
    const box = new THREE.CylinderGeometry(1.06, 1.06, 2, 10).rotateX(Math.PI / 2), g = this.geometry = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', box.getAttribute('position')); g.setIndex(box.getIndex()); g.instanceCount = 0;
    ['iX', 'iY', 'iZ', 'iP', 'iQ'].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)));
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, ...PREMULTIPLIED, depthTest: false, side: THREE.BackSide,
      defines: { STEPS: [5, 7, 8][quality], JET_STEPS: [4, 5, 6][quality] }, uniforms: { ...common(), tNoise: frame.noise },
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; this.mesh.matrixAutoUpdate = false;
    this.mesh.onBeforeRender = (renderer) => { ensureTextures(renderer, quality); syncViewport(renderer); };
    this.mesh.onAfterRender = () => { this.drawn = true; };
    this.mesh.updateMatrixWorld = () => this.update();   // three calls this right before drawing, after everybody has moved
    scene.add(this.mesh);
  }

  create(radius, color) {
    const items = this.items, c = new THREE.Color(color ?? 0xffd2a0);
    const p = {
      matrix: new THREE.Matrix4(), throttle: 0, visible: true, radius, color: c, seed: Math.random(),
      dispose() { const i = items.indexOf(p); if (i >= 0) items.splice(i, 1); },
    };
    items.push(p);
    return p;
  }

  /** A breach that blows this frame; the list starts over after each drawn frame. */
  jet(pos, dir, radius, rate) {
    if (this.drawn) { this.jetCount = 0; this.drawn = false; }
    const j = this.jets[this.jetCount] ||= { pos: new THREE.Vector3(), dir: new THREE.Vector3(), radius: 1, rate: 1 };
    j.pos.copy(pos); j.dir.copy(dir).normalize(); j.radius = radius; j.rate = rate; this.jetCount++;
  }

  /** Time has moved on and nobody blew: the jets are over. */
  settle() { if (this.drawn) { this.jetCount = 0; this.drawn = false; } }

  /** Collect the visible plumes and jets. */
  update() {
    const d = this.data; let n = 0;
    for (let i = 0; i < this.items.length && n < this.capacity; i++) {
      const p = this.items[i];
      if (!p.visible || p.throttle <= 0.004) continue;
      const e = p.matrix.elements, o = n * STRIDE;
      const sx = 1 / (Math.hypot(e[0], e[1], e[2]) || 1), sy = 1 / (Math.hypot(e[4], e[5], e[6]) || 1), sz = 1 / (Math.hypot(e[8], e[9], e[10]) || 1);
      d[o] = e[0] * sx; d[o + 1] = e[1] * sx; d[o + 2] = e[2] * sx; d[o + 3] = e[12];
      d[o + 4] = e[4] * sy; d[o + 5] = e[5] * sy; d[o + 6] = e[6] * sy; d[o + 7] = e[13];
      d[o + 8] = e[8] * sz; d[o + 9] = e[9] * sz; d[o + 10] = e[10] * sz; d[o + 11] = e[14];
      d[o + 12] = p.radius; d[o + 13] = Math.min(1.8, p.throttle); d[o + 14] = p.seed; d[o + 15] = 0;
      d[o + 16] = p.color.r; d[o + 17] = p.color.g; d[o + 18] = p.color.b; d[o + 19] = 0;
      n++;
    }
    for (let i = 0; i < this.jetCount && n < this.capacity; i++) {
      const { pos, dir, radius, rate } = this.jets[i], o = n++ * STRIDE;
      const s = Math.abs(dir.y) < .9 ? 1 / Math.hypot(dir.x, dir.z) : 1 / Math.hypot(dir.y, dir.z);
      let ax, ay, az;                                              // any axis across the jet
      if (Math.abs(dir.y) < .9) { ax = dir.z * s; ay = 0; az = -dir.x * s; } else { ax = 0; ay = -dir.z * s; az = dir.y * s; }
      d[o] = ax; d[o + 1] = ay; d[o + 2] = az; d[o + 3] = pos.x;
      d[o + 4] = dir.y * az - dir.z * ay; d[o + 5] = dir.z * ax - dir.x * az; d[o + 6] = dir.x * ay - dir.y * ax; d[o + 7] = pos.y;
      d[o + 8] = dir.x; d[o + 9] = dir.y; d[o + 10] = dir.z; d[o + 11] = pos.z;
      d[o + 12] = radius; d[o + 13] = rate; d[o + 14] = (i * .618) % 1; d[o + 15] = 1;
      d[o + 16] = .90; d[o + 17] = .95; d[o + 18] = 1; d[o + 19] = 0;
    }
    if (n) this.buffer.needsUpdate = true;          // as a whole, see Ring
    this.geometry.instanceCount = n;
  }

  dispose() { this.mesh.removeFromParent(); this.geometry.dispose(); this.material.dispose(); }
}
