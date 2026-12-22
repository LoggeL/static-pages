import * as THREE from 'three';
import { rng, smooth } from '../../math.js';
import { FULL_VERT, NOISE } from './glsl.js';
import { fullscreen } from './bake.js';
import { cubeSphere, makeNoise } from './rocks.js';

/**
 * A planet blown open: a crust of cracked plates (real geometry, far scene), a molten core, a dust plume and a field of fragments.
 * Local unit is the planet radius; burst is the direction of the hole.
 */
export function createShattered({ baker, noise, rock, quality, centre, radius, burst, sunDir, sunColor, gain }) {
  const n = [36, 52, 64][quality], { dirs, idx } = cubeSphere(n), N = dirs.length / 3, r = rng(88), nz = makeNoise(12), B = burst.clone().normalize();
  // Voronoi plates with a warped metric give ragged fracture lines; plates get smaller towards the hole
  const seeds = []; const v = new THREE.Vector3();
  for (let i = 0; i < 210; i++) { const z = r.range(-1, 1), a = r.range(0, 6.2832), s = Math.sqrt(1 - z * z); v.set(Math.cos(a) * s, z, Math.sin(a) * s); if (v.dot(B) < 0.2 && r() < 0.62) continue; seeds.push(v.clone()); }
  const plate = new Int16Array(N), high = new Float32Array(N), warp = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const x = dirs[i * 3], y = dirs[i * 3 + 1], z = dirs[i * 3 + 2], wx = x + 0.13 * nz(x * 4, y * 4, z * 4) + 0.05 * nz(x * 13, y * 13, z * 13), wy = y + 0.13 * nz(x * 4 + 7, y * 4, z * 4) + 0.05 * nz(x * 13, y * 13 + 5, z * 13), wz = z + 0.13 * nz(x * 4, y * 4, z * 4 + 5) + 0.05 * nz(x * 13 + 3, y * 13, z * 13);
    let best = -9, k = 0; for (let s = 0; s < seeds.length; s++) { const d = wx * seeds[s].x + wy * seeds[s].y + wz * seeds[s].z; if (d > best) { best = d; k = s; } } plate[i] = k; warp[i * 3] = wx; warp[i * 3 + 1] = wy; warp[i * 3 + 2] = wz;
    high[i] = 0.011 * nz(x * 5 + 3, y * 5, z * 5) + 0.006 * nz(x * 14, y * 14 + 2, z * 14) + 0.003 * nz(x * 33, y * 33, z * 33 + 1);
  }
  const move = seeds.map((s) => {
    const c = s.dot(B), near = smooth(0.42, 0.93, c), gone = c > 0.86 ? 1 : 0, out = 0.004 + 0.02 * smooth(-0.2, 0.6, c) * r() + near ** 1.7 * r.range(0.14, 0.85);
    const ax = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
    return { gone: gone && r() < 0.75, t: s.clone().multiplyScalar(out).addScaledVector(B, near * near * r.range(0.1, 0.9)), q: new THREE.Quaternion().setFromAxisAngle(ax, near * r.range(0.15, 1.1)), c: s.clone().multiplyScalar(0.92), near };
  });
  const pos = [], nor = [], info = [], ind = [], P = new THREE.Vector3(), Q = new THREE.Vector3();
  const push = (d, rad, k, nx, ny, nz_, depth) => { const m = move[k]; P.set(d[0] * rad, d[1] * rad, d[2] * rad).sub(m.c).applyQuaternion(m.q).add(m.c).add(m.t); Q.set(nx, ny, nz_).applyQuaternion(m.q); pos.push(P.x, P.y, P.z); nor.push(Q.x, Q.y, Q.z); info.push(depth, m.near); return pos.length / 3 - 1; };
  // Triangles that span two or three plates are cut along the exact fracture line, so the edges come out clean.
  const inner = 0.84, D = Array.from({ length: N }, (_, i) => [dirs[i * 3], dirs[i * 3 + 1], dirs[i * 3 + 2], high[i]]), shared = new Map(), cuts = new Map();
  const cut = (i, j) => {
    const key = i < j ? i * 65536 + j : j * 65536 + i; let c = cuts.get(key); if (c) return c; if (i > j) [i, j] = [j, i];
    const A = seeds[plate[i]], C = seeds[plate[j]], f = (q) => warp[q * 3] * (A.x - C.x) + warp[q * 3 + 1] * (A.y - C.y) + warp[q * 3 + 2] * (A.z - C.z), a = f(i), b = f(j), t = Math.min(0.94, Math.max(0.06, a / (a - b || 1)));
    c = D[i].map((q, k) => q + (D[j][k] - q) * t); cuts.set(key, c); return c;
  };
  const vert = (d, k, top) => { let m = shared.get(d); if (!m) shared.set(d, m = new Map()); const key = k * 2 + top; let q = m.get(key); if (q === undefined) { const s = top ? 1 : -1; q = push(d, top ? 1 + d[3] : inner + d[3] * 2, k, d[0] * s, d[1] * s, d[2] * s, top ? 0 : 1); m.set(key, q); } return q; };
  const face = (k, ...ds) => { if (move[k].gone) return; for (let i = 1; i + 1 < ds.length; i++) { ind.push(vert(ds[0], k, 1), vert(ds[i], k, 1), vert(ds[i + 1], k, 1)); ind.push(vert(ds[0], k, 0), vert(ds[i + 1], k, 0), vert(ds[i], k, 0)); } };
  const wall = (k, a, b) => { // cut face of plate k below the edge a to b, its outside to the right of the edge
    if (move[k].gone) return; let nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nw = a[0] * b[1] - a[1] * b[0]; const l = -(Math.hypot(nx, ny, nw) || 1); nx /= l; ny /= l; nw /= l;
    const row = (s) => [a, b].map((d) => { const j = s > 0 && s < 4 ? 0.018 * nz(d[0] * 17, d[1] * 17, d[2] * 17 + s * 3) : 0; return push([d[0] + nx * j, d[1] + ny * j, d[2] + nw * j], 1 + d[3] - (1 - inner - d[3]) * s / 4, k, nx, ny, nw, 0.02 + 0.98 * s / 4); });
    let up = row(0); for (let s = 1; s <= 4; s++) { const lo = row(s); ind.push(up[0], lo[0], up[1], up[1], lo[0], lo[1]); up = lo; }
  };
  for (let t = 0; t < idx.length; t += 3) {
    let [a, b, c] = [idx[t], idx[t + 1], idx[t + 2]]; const [pa, pb, pc] = [plate[a], plate[b], plate[c]];
    if (pa === pb && pb === pc) { face(pa, D[a], D[b], D[c]); continue; }
    if (pa !== pb && pb !== pc && pa !== pc) {
      const ab = cut(a, b), bc = cut(b, c), ca = cut(c, a), m = ab.map((q, k) => (q + bc[k] + ca[k]) / 3);
      face(pa, D[a], ab, m, ca); face(pb, D[b], bc, m, ab); face(pc, D[c], ca, m, bc); wall(pa, ab, m); wall(pa, m, ca); wall(pb, bc, m); wall(pb, m, ab); wall(pc, ca, m); wall(pc, m, bc); continue;
    }
    if (pa === pb) [a, b, c] = [c, a, b]; else if (pa === pc) [a, b, c] = [b, c, a]; // now a stands alone
    const x = cut(a, b), y = cut(c, a), k = plate[a], o = plate[b]; face(k, D[a], x, y); face(o, x, D[b], D[c], y); wall(k, x, y); wall(o, y, x);
  }
  // The eye never moves relative to the planet, so faces that look away are dropped for good: half the triangles.
  const seen = [], cx = centre.x / radius, cy = centre.y / radius, cz = centre.z / radius;
  for (let t = 0; t < ind.length; t += 3) {
    const a = ind[t] * 3, b = ind[t + 1] * 3, c = ind[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    if ((uy * vz - uz * vy) * (pos[a] + cx) + (uz * vx - ux * vz) * (pos[a + 1] + cy) + (ux * vy - uy * vx) * (pos[a + 2] + cz) < 0) seen.push(ind[t], ind[t + 1], ind[t + 2]);
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('info', new THREE.Float32BufferAttribute(info, 2)); geo.setIndex(new THREE.Uint32BufferAttribute(seen, 1));

  const U = { uNoise: { value: noise }, uRock: { value: rock }, uSun: { value: sunDir }, uSunCol: { value: new THREE.Vector3(sunColor.r, sunColor.g, sunColor.b).multiplyScalar(gain) }, uTime: { value: 0 }, uB: { value: B }, uC: { value: centre.clone().divideScalar(radius) }, uCore: { value: 0.66 } };
  const model = new THREE.Matrix4().makeTranslation(centre.x, centre.y, centre.z).scale(new THREE.Vector3(radius, radius, radius));
  const place = (o, order) => { o.matrixAutoUpdate = false; o.matrix.copy(model); o.frustumCulled = false; o.renderOrder = order; return o; };
  const FIRE = 'vec3 fire(float x){ return mix(mix(vec3(0.0),vec3(0.85,0.07,0.008),smoothstep(0.0,0.45,x)), mix(vec3(2.6,0.62,0.07),vec3(5.5,2.7,0.75),smoothstep(0.75,1.15,x)), smoothstep(0.35,0.85,x)); }';
  const VERT = 'attribute vec2 info; varying vec3 vP, vN, vL; varying vec2 vI; void main(){ vP = position; vN = normal; vI = info; vL = (modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  const crust = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: `${NOISE}${FIRE}
uniform sampler3D uRock; uniform vec3 uSun, uSunCol, uB; uniform float uTime; varying vec3 vP, vN, vL; varying vec2 vI;
void main(){
  vec3 n = normalize(vN); float depth = vI.x; vec4 a = texture(uRock, vP*1.7), b = texture(uRock, vP.zxy*6.1), c = texture(uRock, vP.yzx*19.0); vec3 g = a.xyz*0.13+b.yzx*0.13+c.zxy*0.11; g -= n*dot(g,n); vec3 m = normalize(n-g*0.62);
  float h = a.w*0.6+b.w*0.35+c.w*0.2; float rP = length(vP); float inside = smoothstep(0.0,0.05,depth);
  float cz = dot(m,uSun); float body = smoothstep(-0.03,0.06,dot(n,uSun)); /* the globe hides the sun from the far side */
  float shade = 1.0; { vec3 q = vP; float bq = dot(q,uSun); if (bq < 0.0){ float d = length(q-uSun*bq); shade = smoothstep(0.93,1.01,d); } }
  float big = fbm12(vP*0.42+0.2); vec3 al = mix(vec3(0.115,0.080,0.064), vec3(0.235,0.165,0.125), smoothstep(-0.25,0.3,big+h*0.4)); al = mix(al, vec3(0.30,0.27,0.25), smoothstep(0.20,0.42,big-h*0.3)*0.6);
  al = mix(al, vec3(0.060,0.040,0.034)*(1.0+0.9*sin(depth*34.0+big*9.0+a.w*5.0)*0.5+0.4), inside);
  vec3 col = al*uSunCol*max(cz,0.0)*body*shade*1.05;
  /* glow of the core on everything that faces it, and heat soaked into the fracture faces */
  vec3 toC = -vP; float d2 = dot(toC,toC); float hl = max(0.0,dot(m,toC)/sqrt(d2)); float open = smoothstep(-0.2,0.8,dot(normalize(vP),uB)); 
  col += al*vec3(3.0,0.78,0.15)*(hl*1.2+0.10*inside)*mix(0.35,1.0,open)*1.1/(0.35+d2*d2);
  float hot = inside*smoothstep(0.22,1.0,depth)*mix(1.0,0.50,vI.y); float crack = smoothstep(0.05,-0.40,a.w*0.8+b.w*0.5);
  col += fire(hot*(0.34+0.70*crack))*mix(0.45,1.0,open)*0.8;
  /* lava welling up through the surface around the wound */
  float reach = smoothstep(0.25,0.95,dot(normalize(vP),uB)+0.45*big); float vein = pow(sat(1.0-abs(texture(uNoise,vP*0.95+0.3).r+0.35*texture(uNoise,vP*3.7).g)*12.0),2.0);
  col += fire(vein*reach*(0.55+0.5*sat(0.5-h)))*(1.0-inside)*0.75;
  gl_FragColor = vec4(col,1.0);
}` });
  const coreMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: VERT, fragmentShader: `${NOISE}${FIRE}
uniform float uTime; varying vec3 vP, vN, vL; varying vec2 vI;
void main(){ vec3 p = normalize(vP); vec3 V = normalize(vL); float mu = abs(dot(normalize(vN),V)); vec3 w = vnoise(p*0.7+uTime*0.0011)*0.30; float cell = texture(uNoise,p*1.05+w+vec3(0.0,uTime*0.0016,0.0)).b; float f = fbm12(p*0.9+w*1.6); float crustn = smoothstep(0.26,0.62,cell+f*0.55);
  gl_FragColor = vec4(fire(mix(1.05,0.24,crustn)+0.25*f)*(0.40+0.70*mu)*0.9, 1.0); }` });
  const shell = place(new THREE.Mesh(geo, crust), 6), sphere = new THREE.SphereGeometry(0.66, 96, 64); sphere.setAttribute('info', new THREE.BufferAttribute(new Float32Array(sphere.attributes.position.count * 2), 2));
  const core = place(new THREE.Mesh(sphere, coreMat), 6);

  // fragments: a cone streaming out of the hole that shears into a trailing arc
  const count = [700, 1800, 3200][quality], fg = new THREE.InstancedBufferGeometry(), cs = cubeSphere(2), fp = new Float32Array(cs.dirs.length); for (let i = 0; i < fp.length; i += 3) { const [x, y, z] = [cs.dirs[i], cs.dirs[i + 1], cs.dirs[i + 2]], s = 0.8 + 0.42 * nz(x * 1.9, y * 1.9, z * 1.9) - 0.2 * Math.abs(nz(x * 4, y * 4, z * 4)); fp[i] = x * s; fp[i + 1] = y * s * 0.72; fp[i + 2] = z * s; }
  fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); fg.setIndex(Array.from(cs.idx)); const tmp = new THREE.BufferGeometry(); tmp.setAttribute('position', fg.attributes.position); tmp.setIndex(fg.index); tmp.computeVertexNormals(); fg.setAttribute('normal', tmp.attributes.normal);
  const ip = new Float32Array(count * 4), is = new Float32Array(count * 4), drift = new THREE.Vector3(0, 1, 0).cross(B).normalize();
  for (let i = 0; i < count; i++) {
    const u = r() ** 1.5, dist = 0.75 + u * 2.6, sp = 0.30 + 0.30 * u; v.set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)); if (v.length() > 1) v.normalize(); v.multiplyScalar(sp * dist).addScaledVector(B, dist).addScaledVector(drift, dist * dist * 0.26); if (i % 3 === 0) { const a = r.range(0, 6.28), q = r.range(1.35, 2.7); v.copy(drift).multiplyScalar(Math.cos(a) * q).addScaledVector(B, Math.sin(a) * q * 0.75); v.x += r.range(-0.1, 0.1); v.y += r.range(-0.09, 0.09) + 0.1 * v.z; v.z += r.range(-0.1, 0.1); }
    if (v.length() < 1.06 && v.dot(B) < 0.75) v.setLength(1.1 + r() * 0.4);
    ip.set([v.x, v.y, v.z, 0.0034 * (1 - 0.9985 * r()) ** -0.42], i * 4); const z = r.range(-1, 1), a = r.range(0, 6.28), q = Math.sqrt(1 - z * z); is.set([Math.cos(a) * q, z, Math.sin(a) * q, r()], i * 4);
  }
  fg.setAttribute('iPos', new THREE.InstancedBufferAttribute(ip, 4)); fg.setAttribute('iSpin', new THREE.InstancedBufferAttribute(is, 4)); fg.instanceCount = count;
  const fragMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: `attribute vec4 iPos, iSpin; uniform float uTime; varying vec3 vP, vN, vO; varying float vH;
vec3 rot(vec3 p, vec3 k, float a){ return p*cos(a)+cross(k,p)*sin(a)+k*dot(k,p)*(1.0-cos(a)); }
void main(){ float a = iSpin.w*40.0+uTime*0.02*(0.3+iSpin.w); vec3 p = rot(position,iSpin.xyz,a)*iPos.w; vN = rot(normal,iSpin.xyz,a); vP = iPos.xyz+p; vO = position+iSpin.w*7.0; vH = iSpin.w; gl_Position = projectionMatrix*modelViewMatrix*vec4(vP,1.0); }`,
  fragmentShader: `${NOISE}uniform vec3 uSun, uSunCol, uB; uniform sampler3D uRock; varying vec3 vP, vN, vO; varying float vH;
void main(){ vec3 n = normalize(vN); vec4 a = texture(uRock, vO*0.4); vec3 g = a.xyz*0.2; g -= n*dot(g,n); n = normalize(n-g*0.6); float b = dot(vP,uSun); float sh = b < 0.0 ? smoothstep(0.95,1.02,length(vP-uSun*b)) : 1.0; float d2 = dot(vP,vP); vec3 al = vec3(0.17,0.125,0.10)*(0.9+0.7*a.w);
  float see = smoothstep(0.35,0.8,dot(vP,uB)/sqrt(d2)); gl_FragColor = vec4(al*uSunCol*max(dot(n,uSun),0.0)*sh + al*vec3(3.0,0.78,0.15)*max(dot(n,-vP)/sqrt(d2),0.0)*2.4*see/(0.3+d2*d2), 1.0); }` });
  const frags = place(new THREE.Mesh(fg, fragMat), 6);

  // Glowing gas and dust, integrated along the ray against an analytic globe. The planet is so far away that the view of it never shifts,
  // so the integral is taken once into a tangent-plane picture around the planet; at run time it only shimmers.
  const cd = centre.clone().normalize(), e1 = new THREE.Vector3(0, 1, 0).cross(cd).normalize(), e2 = cd.clone().cross(e1), frame = { uD: { value: cd }, uE1: { value: e1 }, uE2: { value: e2 }, uSpan: { value: Math.tan(Math.asin(Math.min(0.95, 2.9 * radius / centre.length()))) * 1.02 } };
  const plume = baker.target2D([640, 1024, 1536][quality], [640, 1024, 1536][quality], `${NOISE}
uniform vec3 uC, uB, uSun, uSunCol, uD, uE1, uE2; uniform float uCore, uSpan; const int STEPS = 44;
void main(){
  vec2 k = (vUv*2.0-1.0)*uSpan; vec3 rd = normalize(uD+uE1*k.x+uE2*k.y), ro = -uC; float b = dot(ro,rd); vec3 pc = ro-b*rd; float d = length(pc); const float RO = 2.9; if (d > RO || b > 0.0){ gl_FragColor = vec4(0.0); return; }
  float t0 = -b-sqrt(RO*RO-d*d), t1 = -b+sqrt(RO*RO-d*d);
  if (d < 0.985){ float th = -b-sqrt(0.97-d*d); vec3 h = normalize(ro+rd*th); float open = dot(h,uB)+0.10*texture(uNoise,h*0.6).r; if (open < 0.80) t1 = mix(th, t1, smoothstep(0.93,0.985,d)); else if (d < uCore) t1 = -b-sqrt(uCore*uCore-d*d); }
  float j = 0.5; float dt = (t1-t0)/float(STEPS); vec3 L = vec3(0.0); float T = 1.0;
  vec3 e = normalize(cross(vec3(0.0,1.0,0.0),uB));
  for (int i=0;i<STEPS;i++){
    vec3 p = ro+rd*(t0+(float(i)+j)*dt); float r = length(p); vec3 u = p/r; float ax = dot(p,uB); 
    vec3 s = p-e*ax*ax*0.26*step(0.0,ax); float cone = dot(normalize(s),uB); float pl = smoothstep(0.58,0.97,cone)*smoothstep(0.55,0.9,r)*exp(-max(r-0.8,0.0)*1.15);
    float f = 0.0; if (pl > 0.004){ vec3 q = s*0.55; f = textureLod(uNoise,q+0.2,0.0).r+0.5*textureLod(uNoise,ROT*q*2.7,0.0).g; } else if (r > 2.4) continue; float n = (pl*max(0.0,0.04+1.9*f)*1.7 + 0.022*exp(-max(r-1.0,0.0)*3.2)*step(0.98,r))*smoothstep(2.9,2.0,r);
    float bs = dot(p,uSun); float sh = bs < 0.0 ? smoothstep(0.94,1.04,length(p-uSun*bs)) : 1.0; float see = smoothstep(0.35,0.85,dot(u,uB));
    vec3 em = uSunCol*vec3(0.30,0.24,0.20)*sh*0.55 + vec3(3.2,0.72,0.12)*see*0.30/(0.25+r*r*r*r); float a = 1.0-exp(-n*dt*2.1); L += T*a*em; T *= 1.0-a;
  }
  /* halo of the core shining through the hole */
  vec3 np = ro+rd*max(-b,0.0); float w = smoothstep(0.1,0.9,dot(normalize(np+uB*0.75),uB)); L += vec3(1.5,0.33,0.055)*exp(-length(np-uB*0.6)*3.4)*0.34*w*step(-0.5,-b);
  gl_FragColor = vec4(L, 1.0-T);
}`, { ...U, ...frame });
  const dust = fullscreen(new THREE.ShaderMaterial({ uniforms: { uNoise: U.uNoise, uTime: U.uTime, uPlume: { value: plume.texture }, ...frame }, vertexShader: FULL_VERT, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    fragmentShader: `${NOISE}uniform sampler2D uPlume; uniform vec3 uD, uE1, uE2; uniform float uSpan, uTime; varying vec3 vDir;
void main(){ float c = dot(vDir,uD); vec2 k = vec2(dot(vDir,uE1),dot(vDir,uE2))/(max(c,1e-4)*uSpan); if (c <= 0.0 || max(abs(k.x),abs(k.y)) >= 1.0) discard;
  float f = textureLod(uNoise, vec3(k*0.55-uTime*0.0016,0.3+uTime*0.0011),0.0).r; gl_FragColor = textureLod(uPlume,k*0.5+0.5,0.0)*(1.0+0.45*f); }` }), 7);
  return { objects: [core, shell, frags, dust], update(t) { U.uTime.value = t; }, dispose() { tmp.dispose(); plume.dispose(); } };
}
