import * as THREE from 'three';
import { frame, common, GLSL_COMMON, GLSL_DEPTH, PREMULTIPLIED, Ring, syncViewport } from './shared.js';
import { ensureTextures } from './textures.js';

export const VOLUME = { FIREBALL: 0, PLASMA: 1, SHELL: 2 };

/** Distance along a view ray to the scene behind this pixel. */
export const GLSL_RAY = /* glsl */`
uniform sampler3D tNoise;
float sceneAlong(vec3 dir) { return sceneW() / max(-(viewMatrix[0][2] * dir.x + viewMatrix[1][2] * dir.y + viewMatrix[2][2] * dir.z), .05); }
`;

const VERT = GLSL_COMMON + /* glsl */`
in vec4 iA, iB, iC, iD;
out vec3 vRel;
flat out vec4 vBall;    // centre relative to the camera, radius
flat out vec4 vState;   // age 0..1, seed, type, thinning
flat out vec4 vHeat;    // temperature, intensity, soot, age in seconds
void main() {
  float t = uTime - iA.w, k = t / iB.w;
  gl_Position = vec4(2., 2., 2., 1.);
  vRel = vec3(0.); vBall = vec4(0.); vState = vec4(0.); vHeat = vec4(0.);
  if (t < 0. || k >= 1.) return;
  float R = iC.x + iC.y * t;
  vec3 c = (iA.xyz - cameraPosition) + iB.xyz * t;
  vRel = c + position * R * 1.01;
  vBall = vec4(c, R);
  vState = vec4(k, iC.z, iC.w, iC.x / R);
  vHeat = vec4(iD.xyz, t);
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * vRel, 1.);
  gl_Position.z = min(gl_Position.z, gl_Position.w * .9999);
}
`;

const FRAG = GLSL_COMMON + GLSL_DEPTH + GLSL_RAY + /* glsl */`
in vec3 vRel;
flat in vec4 vBall, vState, vHeat;
out vec4 outColor;

vec4 N3(vec3 p) { return textureLod(tNoise, p, 0.); }

/**
 * Gas density and heat at a point of the self-similar cloud, q in units of its radius. Free expansion keeps every
 * parcel on its own straight line, so all structure is stretched along the radius and simply grows with the cloud.
 */
vec2 gas(vec3 q, float k, vec3 off, float plasma) {
  float r = length(q);
  vec3 nd = q / (r + .22);
  vec4 lobe = N3(nd * .30 + off);
  vec4 finger = N3(nd * .62 + r * .10 + off.yzx);
  float edge = .53 + .95 * (lobe.r - .5) + .85 * (finger.b - .5) + .30 * (finger.g - .45);
  edge = clamp(edge, .14, .98);
  if (r > edge) return vec2(0.);
  vec4 streak = N3(nd * .55 + q * .20 + off.zxy);
  vec4 curl = N3(q * .62 + nd * .22 + (streak.rgb - .5) * .30 + off);
  float web = .52 * streak.g + .46 * curl.g;
  #ifdef FINE
    web += (.15 - .09 * k) * N3(q * 1.5 + (curl.rgb - .5) * .24 - off).g;
  #else
    web += .07;
  #endif
  float body = smoothstep(edge, edge * .45, r);
  float hollow = mix(1., smoothstep(.0, .8, r / edge), smoothstep(.0, .5, k) * mix(.92, .6, plasma));
  float cut = .10 + .62 * k;
  float d = body * hollow * smoothstep(cut, cut + .50, web + .20 * body);
  float vein = smoothstep(.22, .92, web);
  return vec2(d, .27 + 1.05 * vein * (.40 + .75 * body) + (.20 + .55 * (1. - k) * (1. - k)) * (1. - r) * (1. - r));
}

void main() {
  float type = vState.z, k = vState.x;
  vec3 dir = normalize(vRel), c = vBall.xyz;
  float R = vBall.w;
  float b = dot(dir, c), h = b * b - dot(c, c) + R * R;
  if (h <= 0.) discard;
  h = sqrt(h);
  float s0 = max(b - h, .05), s1 = b + h;
  float wall = sceneAlong(dir);
  if (wall <= s0) discard;
  vec3 off = hash31(vState.y * 971.3);

  if (type > 1.5) {
    // Shock: two crossings of a thin shell. Path length brightens the limb.
    float inner = b * b - dot(c, c) + R * R * .94;
    float path = h - sqrt(max(inner, 0.));
    path /= R * .245;
    vec3 qa = (dir * (b - h) - c) / R, qb = (dir * (b + h) - c) / R;
    vec4 wa = N3(qa * .5 + off), wb = N3(qb * .5 + off);
    float na = wa.r * pow(N3(qa * .9 + wa.rgb * .35 + off.yzx).g, 2.) * 2.4, nb = wb.r * pow(N3(qb * .9 + wb.rgb * .35 + off.yzx).g, 2.) * 2.4;
    float front = na * step(b - h, wall) * step(0., b - h), back = nb * clamp((wall - b - h) / (R * .1), 0., 1.);
    float fall = (1. - k) * (1. - k);
    float patchy = smoothstep(.44, .78, N3((dir * b - c) / R * .42 + off.zxy).r + .10 * (na - .5));
    float e = (front + back) * path * path * (.35 + .65 * path) * vHeat.y * fall * (1. - k) * mix(.05, .8, patchy);
    outColor = vec4(bodyColor(vHeat.x * (1. - .45 * k)) * e, 0.);
    return;
  }

  s1 = min(s1, wall);
  if (s1 <= s0) discard;
  float plasma = type;
  float thin = vState.w * vState.w;                      // column density falls with the square of the radius
  float T = vHeat.x * mix(1., .42, pow(k, .55));
  float power = vHeat.y * pow(1. - k, 2.2) * (.12 + .88 * vState.w);
  float ds = (s1 - s0) / float(STEPS);
  float jitter = dither();
  float s = s0 + ds * jitter, trans = 1.;
  vec3 light = vec3(0.);
  float sigma = (13. * thin + 1.1) * vHeat.z, unit = ds / R;
  vec3 toSun = uSunDir * .13;
  for (int i = 0; i < STEPS; i++) {
    vec3 q = (dir * s - c) / R;
    s += ds;
    vec2 g = gas(q, k, off, plasma);
    if (g.x < .002) continue;
    float heat = T * g.y;
    float h2 = heat * heat * .17;                         // steep, so cores blaze and rims only glow
    vec3 e = bodyColor(heat * .84) * power * min(h2 * h2, 12.) * g.x * 7.;
    float a = 1. - exp(-g.x * sigma * unit * 9.);
    if (vHeat.z > .05 && k > .12) {
      float shade = exp(-gas(q + toSun, k, off, plasma).x * sigma * 1.5);
      e += uSunRad * .13 * shade * a / max(unit, .001) * .8;
    }
    light += trans * e * unit;
    trans *= 1. - a;
    if (trans < .015) break;
  }
  float out_ = smoothstep(1., .8, k);
  outColor = vec4(light * out_, (1. - trans) * out_);
}
`;

/** Self-similar expanding gas clouds, ray-marched inside a cube per explosion. */
export class Volumes {
  constructor(scene, capacity, quality, order) {
    this.ring = new Ring(capacity, 16);
    this.material = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, ...PREMULTIPLIED, depthTest: false, side: THREE.BackSide,
      defines: { STEPS: [10, 16, 22][quality], ...(quality ? { FINE: 1 } : {}) }, uniforms: { ...common(), tNoise: frame.noise },
    });
    const box = new THREE.BoxGeometry(2, 2, 2).deleteAttribute('normal').deleteAttribute('uv');
    this.mesh = this.ring.mount(scene, box, ['iA', 'iB', 'iC', 'iD'], this.material, { order, before: (renderer) => { ensureTextures(renderer, quality); syncViewport(renderer); } });
  }

  add(pos, vel, birth, life, radius, speed, type, temp, power, soot) {
    const o = this.ring.next(birth + life), d = this.ring.data;
    d[o] = pos.x; d[o + 1] = pos.y; d[o + 2] = pos.z; d[o + 3] = birth;
    d[o + 4] = vel.x; d[o + 5] = vel.y; d[o + 6] = vel.z; d[o + 7] = life;
    d[o + 8] = radius; d[o + 9] = speed; d[o + 10] = Math.random(); d[o + 11] = type;
    d[o + 12] = temp; d[o + 13] = power; d[o + 14] = soot; d[o + 15] = 0;
  }

  update(time) { this.ring.flush(time); }
  clear() { this.ring.clear(); }
  dispose() { this.ring.dispose(); this.material.dispose(); }
}
