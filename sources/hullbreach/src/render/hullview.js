import * as THREE from 'three';
import { WIDTH } from '../ship/builder.js';
import { EXT, packHull, PIECE_W, TIERS } from '../ship/pack.js';
import { hullMaterials, shared } from './material.js';

/**
 * How much of a hull is drawn. px: a tier goes once its widest parts are thinner than this many pixels, outside and inside; hyst: how much further out it goes than it came.
 * shadow: the same in texels of the shadow map; loose: factor for cells that fly around; low, high: picture heights between which finer pictures show finer detail.
 */
export const LOD = { out: .75, in: 1.1, hyst: 1.1, shadow: 1.6, shadowIn: 3, loose: 1.5, low: 700, high: 1300, bias: 1, gap: 6000 };

const STRIDE = 20, BRIDGE = 2, VOXELS = 90000, BOXES = 8;     // floats per cell in hull.state; budget for damage uploads per hull and frame
const M = new THREE.Matrix4(), S = new THREE.Sphere(), F = new THREE.Frustum(), planes = new Float32Array(24), far2 = new Float32Array(TIERS), local = new Float32Array(3), ids = [], CUT = 128;
let lastRuns = 0;                                      // opened rooms may wait a moment, so ships take turns

/** Growing list of index ranges for one draw call; neighbouring ranges melt into one. */
class Ranges {
  constructor() { this.first = new Int32Array(64); this.count = new Int32Array(64); this.n = 0; this.total = 0; this.last = -1; }
  clear() { this.n = 0; this.total = 0; this.last = -1; }
  add(a, b) {
    if (a === this.last) this.count[this.n - 1] += b - a;
    else {
      if (this.n === this.first.length) { const f = new Int32Array(this.n * 2), c = new Int32Array(this.n * 2); f.set(this.first); c.set(this.count); this.first = f; this.count = c; }
      this.first[this.n] = a * 4; this.count[this.n++] = b - a;
    }
    this.last = b; this.total += b - a;
  }
  bridge(a, b) { this.add(this.n && a > this.last && a - this.last <= LOD.gap ? this.last : a, b); }
}

const NONE = new Ranges();

/** Buffers of a class, made once and shared by all its hulls. The arrays leave the JavaScript heap as soon as the graphics card has them. */
export function prepareClass(renderer, cls) {
  if (cls.gpu) return cls.gpu;
  const P = packHull(cls), gl = renderer.getContext(), vao = gl.getParameter(gl.VERTEX_ARRAY_BINDING); gl.bindVertexArray(null);
  const buffer = (target, data) => { const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, data, gl.STATIC_DRAW); gl.bindBuffer(target, null); return b; };
  const g = new THREE.BufferGeometry(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), cls.radius + 40);
  g.setAttribute('aV', new THREE.GLBufferAttribute(buffer(gl.ARRAY_BUFFER, P.vert), gl.UNSIGNED_INT, 4, 4, P.verts));
  g.setIndex(new THREE.GLBufferAttribute(buffer(gl.ELEMENT_ARRAY_BUFFER, P.index), gl.UNSIGNED_INT, 1, 4, P.tris * 3)); gl.bindVertexArray(vao);
  const tex = new THREE.DataTexture(P.piece, PIECE_W, P.rows, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); tex.internalFormat = 'RGBA32UI'; tex.needsUpdate = true; tex.onUpdate = () => { tex.image = { data: null, width: PIECE_W, height: P.rows }; tex.onUpdate = null; };
  renderer.initTexture(tex);
  P.vert = P.index = P.piece = null;
  for (const x of [cls.geo, cls.geoIn]) for (const k in x) if (ArrayBuffer.isView(x[k])) x[k] = null;
  return cls.gpu = { ...P, geometry: g, pieces: tex };
}

/** One connected part of a hull: two meshes over the shared buffers, intact and damaged blocks, and the runs of cells that belong to it. */
class Piece {
  constructor(view, slot) {
    this.view = view; this.slot = slot; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; this.sphere = new THREE.Sphere();
    this.block = new Int32Array(8); this.at = new Int32Array(17); this.level = new Uint8Array(16); this.show = new Uint8Array(16); this.a = new Int32Array(16); this.b = new Int32Array(16); this.n = this.runs = 0;
    this.main = { solid: new Ranges(), torn: new Ranges() }; this.dark = { solid: new Ranges(), torn: new Ranges() }; this.mainAt = this.darkAt = -1;
    this.solid = view.mesh('solid', this); this.torn = view.mesh('torn', this); this.group.add(this.solid, this.torn);
  }
  reset() { this.n = this.runs = 0; this.open = -1; this.end = -9; this.gap = -9; this.seen = -9; }
  room(key, n) { const old = this[key]; if (n <= old.length) return; const x = new old.constructor(Math.max(n, old.length * 2)); x.set(old); this[key] = x; }
}

/** GPU side of a Hull: damage and lamp textures, materials, and what to draw of it from where the camera stands. */
export class HullView {
  static LOD = LOD;                       // for measurements in the page
  constructor(renderer, scene, hull) {
    this.renderer = renderer; this.scene = scene; this.hull = hull; const { cls } = hull, gpu = this.gpu = prepareClass(renderer, cls), [vx, vy, vz] = cls.vdim, gl = renderer.getContext();
    this.gl = gl; this.multi = renderer.extensions.get('WEBGL_multi_draw');
    const nearest = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, needsUpdate: true };
    this.dmgTex = new THREE.Data3DTexture(hull.dmg, vx, vy, vz); Object.assign(this.dmgTex, { format: THREE.RGFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
    this.lit = new Uint8Array(1024 * Math.ceil(cls.count / 1024) * 4); this.litTex = Object.assign(new THREE.DataTexture(this.lit, 1024, this.lit.length / 4096), nearest);
    this.looseTex = null; this.free = []; this.slots = 1; this.loose = []; this.expired = []; this.looseLevel = new Uint8Array(64); this.looseAt = -9; this.grain = .1; this.looseEye = new THREE.Vector3(); this.looseList = new Ranges(); this.looseDark = new Ranges();
    this.torn = new Uint8Array(gpu.blocks);
    this.uniforms = {
      uPiece: { value: gpu.pieces }, uLit: { value: this.litTex }, uLoose: { value: null }, uDmg: { value: this.dmgTex }, uOrg: { value: new THREE.Vector3(...cls.org) }, uDim: { value: new THREE.Vector3(...cls.n) },
      uCut: { value: new THREE.Vector4(1, 0, 0, 1e4) }, uCutMode: { value: 0 }, uFaction: { value: hull.side }, uThrottle: { value: 0 },
      uBand: { value: new THREE.Vector4(...cls.band) }, uMark: { value: new THREE.Vector4(...cls.mark) }, uMarkTex: { value: markTexture(hull) },
    };
    this.mats = hullMaterials(this.uniforms); this.pieces = new Map(); this.allInterior = false; this.shadow = true; this.stale = true; this.later = false; this.timer = 0; this.warm = 3;
    this.boxes = []; this.pool = []; if (hull.box) { this.grow(...hull.box); hull.box = null; }
    hull.grow = (...b) => this.grow(...b);            // small boxes instead of one that soon spans the whole ship
    this.debris = this.mesh('loose', null); this.debris.frustumCulled = false; this.debris.visible = true; this.debris.boundingSphere = new THREE.Sphere(); scene.add(this.debris);
    this.lamps();
  }

  mesh(kind, piece) {
    const m = new THREE.Mesh(this.gpu.geometry, this.mats[kind].main); m.customDepthMaterial = this.mats[kind].depth; m.receiveShadow = true; m.castShadow = this.shadow !== false; m.matrixAutoUpdate = false; m.visible = false;
    if (piece) {
      m.boundingSphere = piece.sphere;
      m.onBeforeRender = (r, s, camera) => this.first(piece.mainAt === r.info.render.frame ? piece.main[kind] : this.collect(piece, camera)[kind]);
      m.onBeforeShadow = (r, o, camera, light) => this.first(piece.darkAt === r.info.render.frame ? piece.dark[kind] : this.collectShadow(piece, camera, light)[kind]);
    } else {
      m.onBeforeRender = (r, s, camera) => this.first(this.scatter(camera, camera) ? this.looseList : NONE);
      m.onBeforeShadow = (r, o, camera, light) => { const x = this.texel(light); if (Math.abs(x / this.grain - 1) > .1) { this.grain = x; this.looseAt = -9; } this.first(this.scatter(camera, light) ? this.looseDark : NONE); };
    }
    m.onAfterRender = m.onAfterShadow = () => this.rest(); return m;
  }

  // --- drawing: three.js sets up the state and draws the first range, the others follow in one call -------------------------
  first(l) { this.now = l; const g = this.gpu.geometry.drawRange; if (l.n) { g.start = l.first[0] / 4; g.count = l.count[0]; } else g.start = g.count = 0; if (this.warm && !l.n) g.count = 3; }
  rest() {
    const l = this.now, n = l.n - 1, { gl } = this; if (n < 1) return;
    if (this.multi) this.multi.multiDrawElementsWEBGL(gl.TRIANGLES, l.count, 1, gl.UNSIGNED_INT, l.first, 1, n);
    else for (let i = 1; i <= n; i++) gl.drawElements(gl.TRIANGLES, l.count[i], gl.UNSIGNED_INT, l.first[i]);
    this.renderer.info.update(l.total - l.count[0], gl.TRIANGLES, 1);
  }

  /** Distances up to which the tiers show, for a picture of the given height. */
  reach(camera, height, k = 1) {
    const f = Math.min(LOD.high, Math.max(LOD.low, height)) / 2 * camera.projectionMatrix.elements[5] * LOD.bias * k;
    for (let t = 0; t < TIERS; t++) { const d = t === 0 ? 1e9 : f * WIDTH[t % EXT] / (t < EXT ? LOD.out : LOD.in); far2[t] = d; }
  }

  collect(p, camera) {
    const { gpu, renderer } = this, { sphere } = gpu; p.mainAt = renderer.info.render.frame; if (this.stale) this.runs();
    this.reach(camera, renderer.getRenderTarget()?.height || renderer.domElement.height, this.uniforms.uCutMode.value > .5 ? 2 : 1); this.frame(p, camera);
    const [x, y, z] = local, { block, level, show, n } = p;
    for (let i = 0; i < n; i++) {
      const k = block[i] * 4, X = sphere[k], Y = sphere[k + 1], Z = sphere[k + 2], r = sphere[k + 3], in3 = this.inside(X, Y, Z, r); if (in3 < 0) { show[i] = 0; continue; }
      const d = Math.max(0, Math.hypot(X - x, Y - y, Z - z) - r), was = level[i]; let e = 0, a = 0;
      while (e < EXT && d < far2[e] * (e < (was & 7) ? LOD.hyst : 1)) e++; while (a < EXT && d < far2[EXT + a] * (a < (was >> 4 & 7) ? LOD.hyst : 1)) a++;
      level[i] = e | a << 4; show[i] = level[i] | in3;
    }
    this.emit(p, p.main); return p.main;
  }

  /** -1: outside the picture or cut away, CUT: the cut runs through, 0: whole */
  inside(x, y, z, r) {
    const { uCut: { value: c }, uCutMode } = this.uniforms; let out = 0; if (uCutMode.value > .5) { const d = x * c.x + y * c.y + z * c.z - c.w; if (d > r) return -1; if (d > -r) out = CUT; }
    for (let q = 0; q < 20; q += 4) if (planes[q] * x + planes[q + 1] * y + planes[q + 2] * z + planes[q + 3] < -r) return -1;
    return out;
  }

  /** Width of a texel of the shadow map in metres. */
  texel(light) { return (light.right - light.left) / light.zoom / (this.renderer.getRenderTarget()?.width || 4096); }

  /** Shadows need no detail below a texel, and only blocks in reach of the shadow map. */
  collectShadow(p, camera, light) {
    const { gpu, renderer } = this, { sphere } = gpu; p.darkAt = renderer.info.render.frame; void camera; if (this.stale) this.runs();
    const texel = this.texel(light); let e = 1, a = 1;
    while (e < EXT && WIDTH[e] > texel * LOD.shadow) e++; while (a < 3 && WIDTH[a] > texel * LOD.shadowIn) a++;
    this.frame(p, light); const { block, show, n } = p, lod = e | a << 4;
    for (let i = 0; i < n; i++) {
      const k = block[i] * 4, v = this.inside(sphere[k], sphere[k + 1], sphere[k + 2], sphere[k + 3]); show[i] = v < 0 ? 0 : lod | v;
    }
    this.emit(p, p.dark); return p.dark;
  }

  /** Planes and position of a camera in the frame of a piece. */
  frame(p, camera) {
    const e = p.group.matrixWorld.elements, c = camera.matrixWorld.elements, x = c[12] - e[12], y = c[13] - e[13], z = c[14] - e[14];
    for (let i = 0; i < 3; i++) local[i] = e[i * 4] * x + e[i * 4 + 1] * y + e[i * 4 + 2] * z;
    F.setFromProjectionMatrix(M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (let q = 0; q < 6; q++) { const { normal: n, constant } = F.planes[q]; for (let i = 0; i < 3; i++) planes[q * 4 + i] = e[i * 4] * n.x + e[i * 4 + 1] * n.y + e[i * 4 + 2] * n.z; planes[q * 4 + 3] = constant + n.x * e[12] + n.y * e[13] + n.z * e[14]; }
  }

  /**
   * Ranges to draw. The browser turns every range into a draw call of its own, and one of those costs as much as some thousand triangles. So a gap
   * is drawn along if it is short and holds nothing that would be wrong there: cells of the same piece only, and for the intact program no damaged block.
   */
  emit(p, out) {
    const { offsets } = this.gpu, { block, at, show, a, b, n } = p, { solid, torn } = out, { torn: T, same } = this, cut = this.uniforms.uCutMode.value > .5, G = LOD.gap; solid.clear(); torn.clear(); let top = 0; for (let i = 0; i < n; i++) if (show[i]) top = Math.max(top, show[i] & 7, show[i] >> 4 & 7);
    for (let t = 0; t < TIERS; t++) {
      const off = offsets[t], tier = t % EXT, inside = t >= EXT; if (tier >= top) continue; let ls = -1, lt = -1;      // last cell in either list, -1: start anew
      for (let i = 0; i < n; i++) {
        const s = show[i], bad = T[block[i]] || s & CUT || cut && !s; if (bad) ls = -1; if ((inside ? s >> 4 & 7 : s & 7) <= tier) continue; const l = bad ? torn : solid, m = at[i * 2 + 1];
        for (let r = inside ? m : at[i * 2], e = inside ? at[i * 2 + 2] : m; r < e; r++) {
          const f = off[a[r]], g = off[b[r]], last = bad ? lt : ls; if (g <= f) continue;
          l.add(last >= 0 && same[last] === same[a[r]] && f - off[last + 1] <= G ? off[last + 1] : f, g); if (bad) lt = b[r] - 1; else ls = b[r] - 1;
        }
      }
    }
  }

  // --- which cells belong to which piece ------------------------------------------------------------------------------------
  build(slot) { let p = this.pieces.get(slot); if (!p) { this.pieces.set(slot, p = new Piece(this, slot)); this.scene.add(p.group); } this.stale = true; p.solid.visible = p.torn.visible = true; p.sphere.set(S.center.set(0, 0, 0), this.hull.cls.radius + 40); return p; }

  /** Cells of each piece as runs of neighbours: first the outside, then the opened inside of every block. */
  runs() {
    const { hull, gpu, lit, allInterior: all } = this, { drawOwner, exposed } = hull, { order, start, blocks, sphere } = gpu; this.stale = false; const by = this.by ||= []; by.length = 0; this.hadAll = all;
    // cells in a row that belong together carry the same number; torn-off ones do not separate them, the shader drops those
    const same = this.same ||= new Uint16Array(order.length); for (let r = 0, k = 0, was = -2; r < order.length; r++) { const c = order[r], o = lit[c * 4 + 3] === 255 ? was : drawOwner[c]; if (o !== was) { was = o; k++; } same[r] = k; }
    for (const [s, p] of this.pieces) { by[s] = p; p.reset(); }
    for (let k = 0; k < blocks; k++) {
      const r0 = start[k], r1 = start[k + 1]; ids.length = 0;
      for (let r = r0; r < r1; r++) {
        const c = order[r], p = lit[c * 4 + 3] === 255 ? undefined : by[drawOwner[c]]; if (!p) continue;
        if (p.open !== k) { p.open = k; ids.push(p); p.room('block', p.n + 1); p.room('level', p.n + 1); p.room('show', p.n + 1); p.room('at', p.n * 2 + 3); p.block[p.n] = k; p.at[p.n * 2] = p.runs; p.n++; p.end = -9; }
        if (p.end === r) p.b[p.runs - 1] = ++p.end; else { p.room('a', p.runs + 1); p.room('b', p.runs + 1); p.a[p.runs] = r; p.b[p.runs++] = p.end = r + 1; }
      }
      for (const p of ids) { p.at[p.n * 2 - 1] = p.runs; p.end = p.gap = p.seen = -9; }
      if (ids.length) for (let r = r0; r < r1; r++) {
        const c = order[r], p = lit[c * 4 + 3] === 255 ? undefined : by[drawOwner[c]]; if (!p) continue; if (p.seen !== r - 1) p.gap = r; p.seen = r; if (!all && !exposed[c]) continue;
        // closed cells in between cost less than one more range
        if (p.end >= p.gap && r - p.end <= BRIDGE) { p.b[p.runs - 1] = p.end = r + 1; } else { p.room('a', p.runs + 1); p.room('b', p.runs + 1); p.a[p.runs] = r; p.b[p.runs++] = p.end = r + 1; }
      }
      for (const p of ids) p.at[p.n * 2] = p.runs;
    }
    for (const p of this.pieces.values()) {
      p.solid.visible = p.torn.visible = p.n > 0; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
      for (let i = 0; i < p.n; i++) { const k = p.block[i] * 4, r = sphere[k + 3]; x0 = Math.min(x0, sphere[k] - r); x1 = Math.max(x1, sphere[k] + r); y0 = Math.min(y0, sphere[k + 1] - r); y1 = Math.max(y1, sphere[k + 1] + r); z0 = Math.min(z0, sphere[k + 2] - r); z1 = Math.max(z1, sphere[k + 2] + r); }
      if (p.n) { p.sphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); p.sphere.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2; }
    }
  }

  setPose(slot, x, y, z, q) { const p = this.pieces.get(slot); if (!p) return; p.group.matrix.makeRotationFromQuaternion(q).setPosition(x, y, z); p.group.matrixWorldNeedsUpdate = true; }
  setVisible(slot, on) { const p = this.pieces.get(slot); if (p) p.group.visible = on; }
  setShadow(on) { if (on === this.shadow) return; this.shadow = on; for (const p of this.pieces.values()) p.solid.castShadow = p.torn.castShadow = on; this.debris.castShadow = on; }

  // --- cells that came loose --------------------------------------------------------------------------------------------------
  /** Give a torn-off cell a row in the texture that describes its flight. Slot 0 is for cells that are gone: its life is over from the start. */
  tear(c) {
    const { lit } = this, from = c * STRIDE; let slot = this.free.pop() ?? this.slots++, rows = this.looseTex?.image.height || 0;
    if (slot >= rows * 64) {
      const data = new Float32Array(Math.max(4, rows * 2) * 1024), old = this.looseTex; if (old) { data.set(old.image.data); old.dispose(); } else data[1] = -1e9;
      this.looseTex = new THREE.DataTexture(data, 256, data.length / 1024, THREE.RGBAFormat, THREE.FloatType); this.uniforms.uLoose.value = this.looseTex;
    }
    const data = this.looseTex.image.data, o = slot * 16, s = this.hull.state; for (let i = 0; i < 16; i++) data[o + i] = s[from + i]; this.looseTex.needsUpdate = true;
    const i = c * 4; lit[i] = slot & 255; lit[i + 1] = slot >> 8 & 255; lit[i + 2] = slot >> 16; lit[i + 3] = 255; this.loose.push(c); this.looseAt = -9; this.stale = true;
  }

  /** What to draw of the loose cells. They fly slowly, so four times a second is enough. Returns false when none is in view. */
  scatter(camera, view) {
    const { loose, gpu, lit, hull, looseEye: eye } = this, t = shared.uTime.value, sphere = this.debris.boundingSphere; if (!loose.length) return false;
    const e = camera.matrixWorld.elements; if (Math.abs(t - this.looseAt) > .25 || eye.distanceToSquared(S.center.set(e[12], e[13], e[14])) > 2500) {
      this.looseAt = t; eye.set(e[12], e[13], e[14]); const { cls } = hull, { n, org } = cls, data = this.looseTex.image.data, { rank, offsets } = gpu; if (this.looseLevel.length < loose.length) this.looseLevel = new Uint8Array(loose.length * 2);
      loose.sort((a, b) => rank[a] - rank[b]); this.reach(camera, this.renderer.domElement.height, LOD.loose); let m = 0, x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, top = 0;
      for (const c of loose) {
        const slot = lit[c * 4] | lit[c * 4 + 1] << 8 | lit[c * 4 + 2] << 16, o = slot * 16, age = t - data[o]; if (age > data[o + 1]) { this.expired.push(c); continue; }
        const x = org[0] + (c % n[0] + .5) * 4, y = org[1] + ((c / n[0] | 0) % n[1] + .5) * 3.2, z = org[2] + ((c / (n[0] * n[1]) | 0) + .5) * 4, a = data[o + 8], b = data[o + 9], d = data[o + 10], w = data[o + 11];
        const u = 2 * (b * z - d * y), v = 2 * (d * x - a * z), q = 2 * (a * y - b * x), X = data[o + 4] + x + w * u + b * q - d * v + data[o + 12] * age, Y = data[o + 5] + y + w * v + d * u - a * q + data[o + 13] * age, Z = data[o + 6] + z + w * q + a * v - b * u + data[o + 14] * age, r = 9 + data[o + 2] * age * 1.75;
        const D = Math.max(0, Math.hypot(X - eye.x, Y - eye.y, Z - eye.z) - Math.min(r, 40)); let f = 0, g = 0; while (f < EXT && D < far2[f]) f++; while (g < EXT && D < far2[EXT + g]) g++;
        this.looseLevel[m] = f | g << 4; loose[m++] = c; top = Math.max(top, f, g); x0 = Math.min(x0, X - r); x1 = Math.max(x1, X + r); y0 = Math.min(y0, Y - r); y1 = Math.max(y1, Y + r); z0 = Math.min(z0, Z - r); z1 = Math.max(z1, Z + r);
      }
      loose.length = m; this.debris.visible = m > 0; sphere.center.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); sphere.radius = Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 12; const { looseList: L, looseDark: K, looseLevel: V, grain } = this; L.clear(); K.clear();
      for (let k = 0; k < TIERS; k++) { const tier = k % EXT, sh = k < EXT ? 0 : 4, dark = !tier || WIDTH[tier] > grain * LOD.shadow; if (tier >= top) continue; for (let i = 0; i < m; i++) if ((V[i] >> sh & 7) > tier) { const r = rank[loose[i]], f = offsets[k][r], g = offsets[k][r + 1]; if (g > f) { L.bridge(f, g); if (dark) K.bridge(f, g); }      // whatever is not loose vanishes in the shader
        } }
    }
    return loose.length > 0 && F.setFromProjectionMatrix(M.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse)).intersectsSphere(sphere);
  }

  // --- changes ----------------------------------------------------------------------------------------------------------------
  /** Push changed damage and cell state to the GPU. */
  sync(dt) {
    const h = this.hull, now = performance.now(); this.timer += dt; if (this.warm && !--this.warm) this.debris.visible = this.loose.length > 0;
    if (h.box) { this.grow(...h.box); h.box = null; } if (this.boxes.length) this.upload();
    if (this.expired.length) this.bury(); if (h.stateDirty) { h.stateDirty = false; this.lamps(); }
    if (h.exposeDirty) { h.exposeDirty = false; if (!this.allInterior) this.later = true; }
    if (this.stale || this.hadAll !== this.allInterior || this.later && this.timer > .15 && now - lastRuns > 12) { this.timer = 0; this.later = false; lastRuns = now; this.runs(); }
  }

  /** Cells whose flight is over move to slot 0 before their own slot is used again: ranges that are bridged still pass over them. */
  bury() {
    const { lit, expired } = this; let lo = 1e9, hi = -1;
    for (const c of expired) { const i = c * 4, y = c >> 10; this.free.push(lit[i] | lit[i + 1] << 8 | lit[i + 2] << 16); lit[i] = lit[i + 1] = lit[i + 2] = 0; if (y < lo) lo = y; if (y > hi) hi = y; }
    expired.length = 0; this.rows(lo, hi);
  }

  /** Lamps of all cells, and which cells came loose since the last time. Only rows with changes are sent. */
  lamps() {
    const { lit, hull } = this, s = hull.state; let lo = 1e9, hi = -1;
    for (const c of hull.cls.cells) {
      const o = c * STRIDE, i = c * 4;
      if (s[o] >= 0) { if (lit[i + 3] === 255) continue; this.tear(c); this.debris.visible = true; }
      else {
        const a = Math.min(255, s[o + 16] * 127.5 + .5) | 0, b = Math.min(255, s[o + 17] * 255 + .5) | 0, f = Math.min(255, s[o + 18] * 127.5 + .5) | 0; if (lit[i] === a && lit[i + 1] === b && lit[i + 2] === f && lit[i + 3] !== 255) continue;
        lit[i] = a; lit[i + 1] = b; lit[i + 2] = f; if (lit[i + 3] === 255) { lit[i + 3] = 128; this.stale = true; }
      }
      const y = c >> 10; if (y < lo) lo = y; if (y > hi) hi = y;
    }
    if (hi >= 0) this.rows(lo, hi);
  }

  rows(lo, hi) {
    const r = this.renderer, { gl } = this, tex = r.properties.get(this.litTex).__webglTexture; if (!tex) { this.litTex.needsUpdate = true; return; }
    r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_2D, tex); this.plain(4); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, lo, 1024, hi - lo + 1, gl.RGBA, gl.UNSIGNED_BYTE, this.lit, lo * 4096); r.state.unbindTexture();
  }
  plain(align) { const { gl } = this; gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, align); }

  /** Voxels changed: remember the box, join it with one that lies next to it. */
  grow(x0, y0, z0, x1, y1, z1) {
    const B = this.boxes, vol = (x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1); let best = null, least = B.length > 60 ? 1e12 : 1.35;
    for (const b of B) {
      const u = (Math.max(x1, b[3]) - Math.min(x0, b[0]) + 1) * (Math.max(y1, b[4]) - Math.min(y0, b[1]) + 1) * (Math.max(z1, b[5]) - Math.min(z0, b[2]) + 1), k = u / (vol + (b[3] - b[0] + 1) * (b[4] - b[1] + 1) * (b[5] - b[2] + 1)); if (k < least) { least = k; best = b; }
    }
    if (!best) { best = this.pool.pop() || [0, 0, 0, 0, 0, 0]; best[0] = x0; best[1] = y0; best[2] = z0; best[3] = x1; best[4] = y1; best[5] = z1; B.push(best); return; }
    if (x0 < best[0]) best[0] = x0; if (y0 < best[1]) best[1] = y0; if (z0 < best[2]) best[2] = z0; if (x1 > best[3]) best[3] = x1; if (y1 > best[4]) best[4] = y1; if (z1 > best[5]) best[5] = z1;
  }

  /** Send changed voxels straight from the damage field, a limited number per frame. */
  upload() {
    const { hull, renderer: r, gl, boxes } = this, [VX, VY] = hull.cls.vdim, tex = r.properties.get(this.dmgTex).__webglTexture; let left = VOXELS, calls = BOXES;
    for (let i = 0; i < (tex ? Math.min(calls, boxes.length) : boxes.length); i++) this.wear(boxes[i]);
    if (!tex) { this.pool.push(...boxes); boxes.length = 0; return; }      // three.js sends the whole field with the first picture
    r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_3D, tex); this.plain(1); gl.pixelStorei(gl.UNPACK_ROW_LENGTH, VX); gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, VY);
    while (boxes.length && calls-- > 0 && left > 0) {
      const b = boxes.shift(), [x, y, z] = b, w = b[3] - x + 1, h = b[4] - y + 1, d = b[5] - z + 1; left -= w * h * d;
      gl.texSubImage3D(gl.TEXTURE_3D, 0, x, y, z, w, h, d, gl.RG, gl.UNSIGNED_BYTE, hull.dmg, (x + VX * (y + VY * z)) * 2); this.pool.push(b);
    }
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0); r.state.unbindTexture();
  }

  /** Mark the cells whose geometry reaches into a box of changed voxels. Only they look up the damage field. */
  wear(b) {
    const { gpu, lit, hull } = this, { rank, order, voxels, wide, blockAt } = gpu, [nx, ny, nz] = hull.cls.n; let lo = 1e9, hi = -1;
    const test = (r) => {
      const c = order[r], i = c * 4 + 3, v = r * 6; if (lit[i] || voxels[v] > b[3] || voxels[v + 3] < b[0] || voxels[v + 1] > b[4] || voxels[v + 4] < b[1] || voxels[v + 2] > b[5] || voxels[v + 5] < b[2]) return;
      lit[i] = 128; this.torn[blockAt[r]] = 1; const y = c >> 10; if (y < lo) lo = y; if (y > hi) hi = y;
    };
    for (let z = Math.max(0, (b[2] >> 2) - 2), z1 = Math.min(nz - 1, (b[5] >> 2) + 2); z <= z1; z++) for (let y = Math.max(0, (b[1] >> 2) - 2), y1 = Math.min(ny - 1, (b[4] >> 2) + 2); y <= y1; y++) for (let x = Math.max(0, (b[0] >> 2) - 2), x1 = Math.min(nx - 1, (b[3] >> 2) + 2); x <= x1; x++) { const r = rank[x + nx * (y + ny * z)]; if (r >= 0) test(r); }
    for (let i = 0; i < wide.length; i++) test(wide[i]);
    if (hi >= 0) this.rows(lo, hi);
  }

  dispose() {
    for (const p of this.pieces.values()) this.scene.remove(p.group); this.scene.remove(this.debris); this.pieces.clear(); delete this.hull.grow;
    for (const k in this.mats) { this.mats[k].main.dispose(); this.mats[k].depth.dispose(); } this.dmgTex.dispose(); this.litTex.dispose(); this.looseTex?.dispose(); this.uniforms.uMarkTex.value.dispose();
  }
}

/** Hull number, painted on the forward flanks. */
function markTexture(hull) {
  const text = hull.number || `${hull.cls.spec.prefix || 'XX'}-${String(10 + (hull.seed * 37) % 89)}`;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 244; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 244); g.fillStyle = '#fff'; g.font = '700 250px "DIN Condensed","DIN Alternate","Bahnschrift","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 136, 1000);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
