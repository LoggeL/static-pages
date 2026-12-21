import * as THREE from 'three';
import { rng } from '../../math.js';
import { frame, Ring, GLSL_COMMON, syncViewport } from './shared.js';

export const DEBRIS = { HULL: 0, STEEL: 1, ROCK: 2, ICE: 3 };

/** Triangle soup with flat normals. aSkin: x = painted outer face, y = how close to a torn, glowing edge. */
class Soup {
  constructor() { this.p = []; this.n = []; this.s = []; }
  tri(a, b, c, paint, ea, eb, ec) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const l = Math.hypot(...n) || 1;
    for (const [q, e] of [[a, ea], [b, eb], [c, ec]]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.s.push(paint, e); }
  }
  quad(a, b, c, d, paint, ea, eb, ec, ed) { this.tri(a, b, c, paint, ea, eb, ec); this.tri(a, c, d, paint, ea, ec, ed); }
  box(c, h, f, edge = () => .25) {
    const v = (i) => f([c[0] + (i & 1 ? h[0] : -h[0]), c[1] + (i & 2 ? h[1] : -h[1]), c[2] + (i & 4 ? h[2] : -h[2])]);
    const p = Array.from({ length: 8 }, (_, i) => v(i)), e = p.map(edge);
    for (const [a, b, d, g] of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) this.quad(p[a], p[b], p[d], p[g], 0, e[a], e[b], e[d], e[g]);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('aSkin', new THREE.Float32BufferAttribute(this.s, 2));
    return g;
  }
}

/** Torn sheet: jagged outline, buckled, with thickness. Optional stiffeners on the inside. */
function plate(r, teeth, aspect, bend, ribs) {
  const s = new Soup(), T = .019;
  const outer = [], inner = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i + r.range(-.42, .42)) / teeth * Math.PI * 2, q = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));
    const rad = .5 / q ** .7 * (r.chance(.35) ? r.range(.42, .72) : r.range(.78, 1.05));      // roughly a rectangle, badly torn
    outer.push([Math.cos(a) * rad * aspect, 0, Math.sin(a) * rad]);
    inner.push([Math.cos(a) * rad * aspect * .72, 0, Math.sin(a) * rad * .72]);
  }
  const twist = r.range(-.5, .5), ph = r.range(0, 6);
  const shape = ([x, y, z]) => [x, y + bend * x * x * 1.1 + twist * x * z + .05 * Math.sin(z * 7 + ph) + .035 * Math.sin(x * 11 + ph * 2), z];
  const curl = outer.map(() => r.range(-.10, .16));
  const at = (q, up, c = 0) => { const p = shape([q[0], up, q[2]]); p[1] += c; return p; };
  const mid = [r.range(-.06, .06), 0, r.range(-.06, .06)];
  for (let i = 0; i < teeth; i++) {
    const j = (i + 1) % teeth;
    for (const side of [1, -1]) {
      const A = at(outer[i], T * side, curl[i]), B = at(outer[j], T * side, curl[j]), a = at(inner[i], T * side), b = at(inner[j], T * side), m = at(mid, T * side);
      const paint = side > 0 ? 1 : 0;
      if (side > 0) { s.quad(A, a, b, B, paint, 1, .5, .5, 1); s.tri(a, m, b, paint, .5, 0, .5); } else { s.quad(A, B, b, a, paint, 1, 1, .5, .5); s.tri(a, b, m, paint, .5, .5, 0); }
    }
    s.quad(at(outer[i], T, curl[i]), at(outer[j], T, curl[j]), at(outer[j], -T, curl[j]), at(outer[i], -T, curl[i]), 0, 1, 1, 1, 1);
  }
  for (let k = 0; k < ribs; k++) {
    const x = (k - (ribs - 1) / 2) * .34 * aspect;
    s.box([x, -.075, 0], [.02, .055, r.range(.24, .40)], shape, (p) => Math.min(1, Math.abs(p[2]) * 2.2));
  }
  return s;
}

/** Rolled section torn off at both ends. profile: list of boxes in the cross-section. */
function beam(r, profile, segs, twist, sag) {
  const s = new Soup(), a0 = r.range(0, 6);
  const shape = ([x, y, z]) => {
    const a = twist * z, c = Math.cos(a), t = Math.sin(a);
    return [c * x - t * y + sag * z * z, t * x + c * y + .03 * Math.sin(z * 9 + a0), z];
  };
  for (let i = 0; i < segs; i++) for (const [x, y, hx, hy] of profile) {
    const z0 = -.5 + i / segs, z1 = z0 + 1 / segs, j0 = i === 0 ? r.range(-.09, .05) : 0, j1 = i === segs - 1 ? r.range(-.05, .09) : 0;
    s.box([x, y, (z0 + j0 + z1 + j1) / 2], [hx, hy, (z1 + j1 - z0 - j0) / 2], shape, (p) => Math.max(.05, Math.min(1, (Math.abs(p[2]) - .28) * 4.5)));
  }
  return s;
}

function ladder(r) {
  const s = beam(r, [[-.13, 0, .022, .045], [.13, 0, .022, .045]], 2, r.range(-.5, .5), r.range(-.12, .12));
  for (let k = 0; k < 4; k++) s.box([0, 0, -.36 + k * .24], [.13, .018, .045], (p) => p, () => .15);
  return s;
}

function chunk(r, squash) {
  const s = new Soup(), g = new THREE.IcosahedronGeometry(.5, 0), p = g.getAttribute('position'), seen = new Map();
  const v = (i) => {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => x.toFixed(3)).join();
    if (!seen.has(key)) { const k = r.range(.55, 1.15); seen.set(key, [p.getX(i) * k, p.getY(i) * k * squash, p.getZ(i) * k * r.range(.7, 1.1)]); }
    return seen.get(key);
  };
  for (let i = 0; i < p.count; i += 3) s.tri(v(i), v(i + 1), v(i + 2), r.chance(.3) ? 1 : 0, r.range(.2, 1), r.range(.2, 1), r.range(.2, 1));
  return s;
}

function sliver(r) {
  const s = new Soup(), w = [.05, .16, .13, .02], y = [0, .05, .02, .16];
  for (let i = 0; i < 3; i++) {
    const z0 = -.5 + i / 3, z1 = z0 + 1 / 3, o0 = .1 * Math.sin(i * 2), o1 = .1 * Math.sin(i * 2 + 2);
    const a = [o0 - w[i], y[i], z0], b = [o0 + w[i], y[i], z0], c = [o1 + w[i + 1], y[i + 1], z1], d = [o1 - w[i + 1], y[i + 1], z1];
    const T = -.022, dn = (q) => [q[0], q[1] + T, q[2]];
    s.quad(b, a, d, c, 1, .8, .8, .7, .7); s.quad(dn(a), dn(b), dn(c), dn(d), 0, .8, .8, .7, .7);
    s.quad(a, dn(a), dn(d), d, 0, 1, 1, 1, 1); s.quad(dn(b), b, c, dn(c), 0, 1, 1, 1, 1);
  }
  return s;
}

const VERT_HEAD = /* glsl */`
in vec4 iA, iB, iC, iD;   // pos birth | vel life | axis spin | size heat seed kind
in vec2 aSkin;
uniform vec2 uViewport;
uniform float uTime;
out vec4 vShard;          // paint, edge heat, seed, kind
out vec3 vLocalPos;
out vec2 vEdge;           // distance to the torn edge, how evenly a small piece glows
vec3 turn(vec3 v, vec3 a, float s, float c) { return v * c + cross(a, v) * s + a * dot(a, v) * (1. - c); }
`;

const FRAG_HEAD = GLSL_COMMON.replace(/precision[^\n]*\n/g, '') + /* glsl */`
in vec4 vShard;
in vec3 vLocalPos;
in vec2 vEdge;
`;

/** Lit, tumbling debris. Everything after the spawn happens in the vertex shader. */
export class Shards {
  constructor(scene, capacity, quality) {
    const r = rng(4711);
    const I = [[0, .13, .10, .014], [0, -.13, .10, .014], [0, 0, .012, .12]];
    const shapes = [plate(r, 13, 1, .35, 0), plate(r, 11, 1.5, -.22, 3), beam(r, I, 3, .7, .22), ladder(r), chunk(r, .7), sliver(r)];
    const share = [.17, .11, .10, .07, .22, .33];
    this.weights = [.17, .11, .10, .07, .22, 1];
    this.sizes = [1, 1.25, 1.7, 1.8, .5, .62];
    const material = this.material = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: .7, roughness: .55 });
    material.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = frame.time; sh.uniforms.uSunDir = frame.sunDir; sh.uniforms.uSunRad = frame.sunRad; sh.uniforms.uViewport = frame.viewport;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT_HEAD}`)
        .replace('#include <beginnormal_vertex>', /* glsl */`
          float sT = uTime - iA.w, sK = sT / iB.w;
          vec3 sRel = iA.xyz + iB.xyz * sT;
          float sDist = length(sRel - cameraPosition);
          float sPx = iD.x / max(sDist, .1) * projectionMatrix[1][1] * uViewport.y * .5;
          bool sDead = sT < 0. || sK >= 1. || sPx < .35;
          float sA = iC.w * sT + iD.z * 40., sS = sin(sA), sC = cos(sA);
          float sB = iD.z * 17., sBs = sin(sB), sBc = cos(sB);
          vec3 sAx = iC.xyz, sAy = normalize(cross(sAx, vec3(.31, .77, .55)));
          vec3 objectNormal = turn(turn(normal, sAy, sBs, sBc), sAx, sS, sC);
        `)
        .replace('#include <begin_vertex>', /* glsl */`
          float sSize = iD.x * min(1., (1. - sK) * 40.);
          vec3 transformed = turn(turn(position * sSize, sAy, sBs, sBc), sAx, sS, sC) + sRel;
          float cool = exp(-sT * (iD.x > 2. ? .32 : .55));
          vShard = vec4(aSkin.x, iD.y * cool, iD.z, iD.w);
          vEdge = vec2(aSkin.y, smoothstep(.55, .08, iD.x) * .8);
          vLocalPos = position * 3. + iD.z * 50.;
        `)
        .replace('#include <project_vertex>', `#include <project_vertex>\nif (sDead) gl_Position = vec4(2., 2., 2., 1.);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG_HEAD}`)
        .replace('#include <color_fragment>', /* glsl */`
          float kind = floor(vShard.w + .5);
          vec3 lp = floor(vLocalPos * 2.6); float cellNoise = fract(sin(dot(lp, vec3(12.99, 78.23, 37.72))) * 43758.5);
          float rim = clamp(vEdge.x + (cellNoise - .5) * .16, 0., 1.); float rim4 = rim * rim; rim4 *= rim4;
          float soot = clamp(rim * rim * 1.1 + fract(vShard.z * 7.7) * .5 - .1, 0., 1.);
          vec3 paint = mix(vec3(.60, .61, .60), vec3(.30, .32, .34), step(.62, fract(vShard.z * 31.)));
          vec3 steel = vec3(.21, .205, .20) * (.75 + .5 * cellNoise);
          float isPaint = kind < .5 ? vShard.x : 0.;
          vec3 base = mix(steel, paint * (1. - .75 * soot), isPaint);
          float rough = mix(.48, .62, isPaint), metal = mix(.82, .05, isPaint);
          if (kind > 1.5) { base = vec3(.17, .155, .14) * (.7 + .6 * cellNoise); rough = .95; metal = 0.; }
          if (kind > 2.5) { base = vec3(.80, .88, .95); rough = .16; metal = 0.; }
          diffuseColor.rgb = base;
        `)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rough;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = metal;')
        .replace('#include <emissivemap_fragment>', /* glsl */`
          float hot = vShard.y * max(rim4 * rim * rim, vEdge.y);
          if (hot > .02) totalEmissiveRadiance += bodyColor(.9 + 1.7 * hot) * hot * hot * 7.5;
          if (kind > 2.5) totalEmissiveRadiance += uSunRad * .10;
        `);
    };
    this.sets = shapes.map((shape, i) => {
      const ring = new Ring(Math.max(64, Math.round(capacity * share[i])), 16, 1024);
      return { ring, mesh: ring.mount(scene, shape.build(), ['iA', 'iB', 'iC', 'iD'], material, { before: syncViewport }) };
    });
  }

  /** type -1 picks one by weight; small pieces are mostly slivers, large ones plates and beams. */
  add(px, py, pz, vx, vy, vz, time, life, size, heat, spin, kind, type = -1) {
    if (type < 0) {
      if (kind >= DEBRIS.ROCK) type = 4;
      else { let x = Math.random(); if (size < .35) x = .45 + x * .55; type = 0; while (x > this.weights[type]) x -= this.weights[type++]; }
    }
    const { ring } = this.sets[type], o = ring.next(time + life), d = ring.data;
    const z = Math.random() * 2 - 1, a = Math.random() * 6.2832, q = Math.sqrt(1 - z * z);
    d[o] = px; d[o + 1] = py; d[o + 2] = pz; d[o + 3] = time;
    d[o + 4] = vx; d[o + 5] = vy; d[o + 6] = vz; d[o + 7] = life;
    d[o + 8] = q * Math.cos(a); d[o + 9] = q * Math.sin(a); d[o + 10] = z; d[o + 11] = spin;
    d[o + 12] = size * (kind >= DEBRIS.ROCK ? 1 : this.sizes[type]); d[o + 13] = heat; d[o + 14] = Math.random(); d[o + 15] = kind;
  }

  update(time) { for (const s of this.sets) s.ring.flush(time); }
  clear() { for (const s of this.sets) s.ring.clear(); }
  dispose() { for (const s of this.sets) s.ring.dispose(); this.material.dispose(); }
}
