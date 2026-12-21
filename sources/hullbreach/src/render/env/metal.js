import * as THREE from 'three';

/** Merged hard-surface geometry for scenery: positions, normals, albedo in `color`, and `glow` (0 none, 1 window rows, 2 plain lamp). */
export class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.g = []; this.i = []; this.m = new THREE.Matrix4(); }

  quad(a, b, c, d, col, glow = 0) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const k = this.p.length / 3; for (const q of [a, b, c, d]) { this.p.push(q[0], q[1], q[2]); this.n.push(nx, ny, nz); this.c.push(col[0], col[1], col[2]); this.g.push(glow); }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); return k;
  }

  /** Darkens the four corners of quad k (as returned by quad) by individual factors. */
  shade(k, f) { for (let i = 0; i < 4; i++) for (let c = 0; c < 3; c++) this.c[(k + i) * 3 + c] *= f[i]; }

  /** Box with half sizes h in the frame of matrix m; taper scales the +Y face. */
  box(m, h, col, glow = 0, taper = 1) {
    const v = []; for (let k = 0; k < 8; k++) { const t = k & 2 ? taper : 1; v.push(new THREE.Vector3((k & 1 ? 1 : -1) * h[0] * t, (k & 2 ? 1 : -1) * h[1], (k & 4 ? 1 : -1) * h[2] * t).applyMatrix4(m).toArray()); }
    for (const f of [[4, 5, 7, 6], [1, 0, 2, 3], [5, 1, 3, 7], [0, 4, 6, 2], [6, 7, 3, 2], [0, 1, 5, 4]]) this.quad(v[f[0]], v[f[1]], v[f[2]], v[f[3]], col, glow);
  }

  at(x, y, z, h, col, glow, taper) { this.box(this.m.makeTranslation(x, y, z), h, col, glow, taper); }

  /** Square strut between two points. */
  strut(a, b, w, col, glow = 0) {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), l = d.length(); d.divideScalar(l);
    const m = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d)).setPosition(A.add(B).multiplyScalar(0.5));
    this.box(m, [w / 2, w / 2, l / 2], col, glow);
  }

  /** Smooth body of revolution around the axis a to b; profile is [[t, radius], ...]. */
  lathe(a, b, profile, seg, col, glow = 0) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(); d.divideScalar(L);
    const u = new THREE.Vector3(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize(), w = new THREE.Vector3().crossVectors(d, u);
    for (let k = 0; k + 1 < profile.length; k++) {
      const [t0, r0] = profile[k], [t1, r1] = profile[k + 1], base = this.p.length / 3, sl = Math.hypot((t1 - t0) * L, r1 - r0) || 1, na = -(r1 - r0) / sl, nr = (t1 - t0) * L / sl;
      for (let s = 0; s <= seg; s++) {
        const an = s / seg * Math.PI * 2, c = Math.cos(an), q = Math.sin(an), rx = u.x * c + w.x * q, ry = u.y * c + w.y * q, rz = u.z * c + w.z * q;
        for (const [t, r] of [[t0, r0], [t1, r1]]) { this.p.push(A.x + d.x * t * L + rx * r, A.y + d.y * t * L + ry * r, A.z + d.z * t * L + rz * r); this.n.push(d.x * na + rx * nr, d.y * na + ry * nr, d.z * na + rz * nr); this.c.push(col[0], col[1], col[2]); this.g.push(glow); }
        if (s < seg) { const i = base + s * 2; this.i.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); }
      }
    }
  }

  cyl(a, b, r, seg, col, glow = 0) { this.lathe(a, b, [[0, 0], [0, r], [1, r], [1, 0]], seg, col, glow); }

  /** Box girder with diagonals, side s, between two points. */
  truss(a, b, s, bays, w, col) {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(); d.divideScalar(L);
    const u = new THREE.Vector3(Math.abs(d.y) < 0.9 ? 0 : 1, Math.abs(d.y) < 0.9 ? 1 : 0, 0).cross(d).normalize(), v = new THREE.Vector3().crossVectors(d, u);
    const P = (t, k) => { const x = k === 0 || k === 3 ? -s / 2 : s / 2, y = k < 2 ? -s / 2 : s / 2; return [A.x + d.x * t * L + u.x * x + v.x * y, A.y + d.y * t * L + u.y * x + v.y * y, A.z + d.z * t * L + u.z * x + v.z * y]; };
    for (let k = 0; k < 4; k++) this.strut(P(0, k), P(1, k), w * 1.5, col);
    for (let i = 0; i <= bays; i++) for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; this.strut(P(i / bays, k), P(i / bays, n), w, col); if (i < bays) this.strut(P(i / bays, i & 1 ? k : n), P((i + 1) / bays, i & 1 ? n : k), w * 0.8, col); }
  }

  geometry() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.g, 1));
    g.setIndex(this.p.length / 3 < 65536 ? new THREE.Uint16BufferAttribute(this.i, 1) : new THREE.Uint32BufferAttribute(this.i, 1)); g.computeBoundingSphere(); return g;
  }
}

/** Plate seams, grime and window rows from object-space coordinates in metres. */
export const PLATING = /* glsl */`
float hash2(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec3 plating(vec3 p, vec3 n, float cell, out float seam, out vec2 uv, out float px){
  vec3 a = abs(n); uv = a.x>a.y&&a.x>a.z ? p.zy : a.y>a.z ? p.xz : p.xy; vec2 q = uv/cell; q.x += 0.5*mod(floor(q.y),2.0); vec2 id = floor(q), f = fract(q); vec2 w = fwidth(uv/cell)+1e-4; px = max(w.x,w.y);
  vec2 e = min(f,1.0-f); seam = (1.0-smoothstep(0.0,0.035+px,min(e.x,e.y)))*smoothstep(0.7,0.12,px);
  return vec3(hash2(id), hash2(id+17.3), hash2(id+41.9));
}`;

/** Static scenery with its own sun shadow, rendered once. */
export function sceneryMaterial(shared, { cell = 14, window = [1.0, 0.78, 0.48], windowGain = 5, shadow = null, metalness = 0.35, roughness = 0.55 } = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness, roughness }), U = { uNoise: shared.uNoise, uCell: { value: cell }, uWindow: { value: new THREE.Vector3(...window).multiplyScalar(windowGain) } };
  if (shadow) Object.assign(U, { uShade: { value: shadow.texture }, uShadeM: { value: shadow.matrix } });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute float glow; varying float vGlow; varying vec3 vObj, vObjN; ${shadow ? 'uniform mat4 uShadeM; varying vec3 vShade;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow = glow; vObj = position; vObjN = normal; ${shadow ? 'vShade = (uShadeM*vec4(position + normal*2.5,1.0)).xyz;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vGlow; varying vec3 vObj, vObjN; uniform float uCell; uniform vec3 uWindow; uniform sampler3D uNoise; ${shadow ? 'uniform highp sampler2D uShade; varying vec3 vShade;' : ''}\n${PLATING}\nfloat gSeam; float gWin; vec3 gPl;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { vec2 uv; float px; gPl = plating(vObj, vObjN, uCell, gSeam, uv, px); float g = texture(uNoise, vObj*0.004).r, g2 = texture(uNoise, vObj*0.031).g;
    diffuseColor.rgb *= (0.80+0.34*gPl.x)*(1.0+0.5*g+0.3*g2)*(1.0-0.45*gSeam); gWin = 0.0;
    if (vGlow > 0.5 && vGlow < 1.5){ vec2 q = uv/vec2(3.2,5.0); vec2 id = floor(q), f = fract(q); vec2 w = fwidth(q); float far = smoothstep(0.35,1.0,max(w.x,w.y)); float on = step(0.52,hash2(id+3.0))*step(0.35,hash2(floor(id/vec2(9.0,2.0))));
      float r = smoothstep(0.18,0.26,f.x)*smoothstep(0.86,0.78,f.x)*smoothstep(0.38,0.46,f.y)*smoothstep(0.80,0.72,f.y); gWin = mix(on*r*(0.4+hash2(id+9.0)), 0.016, far); } else if (vGlow > 1.5) gWin = vGlow-1.0; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(roughness+(gPl.y-0.5)*0.35+gSeam*0.2, 0.15, 1.0);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += uWindow*gWin;')
      .replace('#include <aomap_fragment>', shadow ? `{ float lit = 0.0; vec2 t = 1.0/vec2(textureSize(uShade,0)); for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++) lit += step(vShade.z-0.0012, texture(uShade, vShade.xy+vec2(x,y)*t).r); lit /= 9.0; reflectedLight.directDiffuse *= lit; reflectedLight.directSpecular *= lit; }` : '');
  };
  m.customProgramCacheKey = () => `hb-scenery-${!!shadow}`;
  return m;
}

/** One orthographic depth pass along the sun direction for geometry that never moves. */
export function bakeStaticShadow(renderer, geometry, matrixWorld, sunDir, size = 2048) {
  const rt = new THREE.WebGLRenderTarget(size, size, { type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.NearestFilter;
  const scene = new THREE.Scene(), mat = new THREE.MeshBasicMaterial({ colorWrite: false }), mesh = new THREE.Mesh(geometry, mat); mesh.matrixAutoUpdate = false; mesh.matrix.copy(matrixWorld); scene.add(mesh);
  const c = geometry.boundingSphere.center.clone().applyMatrix4(matrixWorld), r = geometry.boundingSphere.radius, cam = new THREE.OrthographicCamera(-r, r, r, -r, 1, r * 2 + 2);
  cam.position.copy(c).addScaledVector(sunDir, r + 1); cam.lookAt(c); cam.updateMatrixWorld();
  const prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = auto; mat.dispose();
  const matrix = new THREE.Matrix4().makeTranslation(0.5, 0.5, 0.5).multiply(new THREE.Matrix4().makeScale(0.5, 0.5, 0.5)).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse).multiply(matrixWorld);
  return { texture: rt.depthTexture, matrix, dispose() { rt.dispose(); rt.depthTexture.dispose(); } };
}

/** Navigation lamps: additive points with a blink pattern. items: [x, y, z, r, g, b, size m, period s (0 = steady), phase] */
export function createLamps(items, shared) {
  const g = new THREE.BufferGeometry(), n = items.length, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n * 3);
  items.forEach((a, i) => { p.set(a.slice(0, 3), i * 3); c.set(a.slice(3, 6), i * 3); s.set(a.slice(6, 9), i * 3); });
  g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('tint', new THREE.BufferAttribute(c, 3)); g.setAttribute('lamp', new THREE.BufferAttribute(s, 3));
  const mat = new THREE.ShaderMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, uniforms: { uTime: shared.uTime, uPixel: shared.uPixel },
    vertexShader: `attribute vec3 tint, lamp; uniform float uTime, uPixel; varying vec3 vC; void main(){ vec4 v = modelViewMatrix*vec4(position,1.0); float d = -v.z, px = lamp.x/(d*uPixel); float on = lamp.y > 0.0 ? smoothstep(0.86,0.9,fract(uTime/lamp.y+lamp.z)) : 1.0; float s = clamp(px,2.6,90.0); vC = tint*on*min(1.0,px*px/(s*s)*3.0+0.12); gl_PointSize = s*2.0; v.xyz *= 1.0-min(0.01, 8.0/d); gl_Position = projectionMatrix*v; }`,
    fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord*2.0-1.0); float k = max(0.0,1.0-r); gl_FragColor = vec4(vC*(k*k*k*0.35+smoothstep(0.42,0.18,r)),1.0); }' });
  const m = new THREE.Points(g, mat); m.frustumCulled = false; m.renderOrder = 15; return m;
}
