import * as THREE from 'three';
import { attributesOf, hullMaterials } from './material.js';

const EXT = ['position', 'normal', 'uv', 'aPiece', 'aAux', 'aCell'];

let lastFill = 0;      // rebuilding an interior index list costs a few ms, so ships take turns

/** GPU side of a Hull: textures, materials and one mesh pair per floating piece. */
export class HullView {
  constructor(renderer, scene, hull) {
    this.renderer = renderer; this.scene = scene; this.hull = hull;
    const { cls } = hull, [vx, vy, vz] = cls.vdim;
    this.dmgTex = new THREE.Data3DTexture(hull.dmg, vx, vy, vz);
    Object.assign(this.dmgTex, { format: THREE.RGFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
    this.cellTex = new THREE.DataTexture(hull.state, 1024, hull.state.length / 4096, THREE.RGBAFormat, THREE.FloatType);
    this.cellTex.needsUpdate = true;
    this.uniforms = {
      uCell: { value: this.cellTex }, uDmg: { value: this.dmgTex }, uOrg: { value: new THREE.Vector3(...cls.org) }, uDim: { value: new THREE.Vector3(...cls.n) },
      uCut: { value: new THREE.Vector4(1, 0, 0, 1e4) }, uCutMode: { value: 0 }, uFaction: { value: hull.side }, uThrottle: { value: 0 },
      uBand: { value: new THREE.Vector4(...cls.band) }, uMark: { value: new THREE.Vector4(...cls.mark) }, uMarkTex: { value: markTexture(hull) },
    };
    this.mats = hullMaterials(this.uniforms);
    this.pieces = new Map();     // slot -> { ext, int }
    this.allInterior = false; this.interiorOn = true;
    this.timer = 0;
  }

  /** Create or refresh the meshes of a piece. */
  build(slot) {
    let p = this.pieces.get(slot);
    if (!p) {
      p = { group: new THREE.Group(), ext: this.mesh(this.hull.cls.geo), int: this.mesh(this.hull.cls.geoIn) };
      p.group.add(p.ext, p.int); p.group.matrixAutoUpdate = false; this.scene.add(p.group); this.pieces.set(slot, p);
    }
    this.fill(p.ext, this.hull.cls.geo, slot, [0, 1], null);
    this.interior(p, slot, true);
    return p;
  }

  mesh(data) {
    const g = new THREE.BufferGeometry(), a = attributesOf(data);
    for (const k of EXT) g.setAttribute(k, a[k]);
    const m = new THREE.Mesh(g, this.mats.main);
    m.customDepthMaterial = this.mats.depth; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.matrixAutoUpdate = false;
    m.visible = false;
    return m;
  }

  fill(mesh, data, slot, layers, filter) {
    const { drawOwner, cls } = this.hull, R = data.range; let n = 0;
    for (const c of cls.cells) if (drawOwner[c] === slot && (!filter || filter[c])) for (const l of layers) n += R[(c * 3 + l) * 2 + 1];
    mesh.visible = n > 0; if (!n) return;
    const idx = new Uint32Array(n); let o = 0;
    for (const c of cls.cells) if (drawOwner[c] === slot && (!filter || filter[c])) for (const l of layers) { const k = (c * 3 + l) * 2, s = R[k], e = R[k + 1]; if (e) { idx.set(data.index.subarray(s, s + e), o); o += e; } }
    const old = mesh.geometry, g = new THREE.BufferGeometry(), a = attributesOf(data);
    for (const k of EXT) g.setAttribute(k, a[k]);
    g.setIndex(new THREE.BufferAttribute(idx, 1)); mesh.geometry = g;
    for (const k of EXT) old.deleteAttribute(k);        // the attributes are shared, only the index may be freed
    old.dispose();
  }

  /** Interiors only ever become more visible, so newly opened cells are appended to one index buffer of full size. */
  interior(p, slot, fresh) {
    const { drawOwner, cls, exposed } = this.hull, data = cls.geoIn, R = data.range, all = this.allInterior, mesh = p.int;
    if (fresh) {
      let cap = 0; for (const c of cls.cells) if (drawOwner[c] === slot) cap += R[(c * 3 + 2) * 2 + 1];
      if (!p.idx || p.idx.count < cap || p.idx.count > cap * 2 + 3e5) {
        const old = mesh.geometry, g = new THREE.BufferGeometry(), a = attributesOf(data); for (const k of EXT) { g.setAttribute(k, a[k]); old.deleteAttribute(k); } old.dispose();
        p.idx = new THREE.BufferAttribute(new Uint32Array(Math.max(3, cap)), 1); p.idx.setUsage(THREE.DynamicDrawUsage); g.setIndex(p.idx); mesh.geometry = g;
      }
      p.drawn ||= new Uint8Array(cls.count); p.drawn.fill(0); p.n = 0; p.idx.clearUpdateRanges();
    }
    const { drawn, idx } = p, from = p.n; let o = from;
    for (const c of cls.cells) if (!drawn[c] && (all || exposed[c]) && drawOwner[c] === slot) { drawn[c] = 1; const k = (c * 3 + 2) * 2, s = R[k], e = R[k + 1]; if (e) { idx.array.set(data.index.subarray(s, s + e), o); o += e; } }
    if (o > from) { idx.addUpdateRange(from, o - from); idx.needsUpdate = true; p.n = o; }
    mesh.geometry.setDrawRange(0, p.n); mesh.visible = p.n > 0;
  }

  setPose(slot, x, y, z, q) {
    const p = this.pieces.get(slot); if (!p) return;
    p.group.matrix.makeRotationFromQuaternion(q).setPosition(x, y, z); p.group.matrixWorldNeedsUpdate = true;
  }

  setVisible(slot, on) { const p = this.pieces.get(slot); if (p) p.group.visible = on; }
  setShadow(on) { for (const p of this.pieces.values()) { p.ext.castShadow = on; p.int.castShadow = on; } }

  /** Push changed damage and cell state to the GPU. */
  sync(dt) {
    const h = this.hull; this.timer += dt;
    if (h.box) this.uploadBox();
    if (h.stateDirty) { this.cellTex.needsUpdate = true; h.stateDirty = false; }
    if (h.exposeDirty && this.timer > .25 && performance.now() - lastFill > 45) { this.timer = 0; lastFill = performance.now(); h.exposeDirty = false; if (!this.allInterior) for (const [slot, p] of this.pieces) this.interior(p, slot, false); }
  }

  uploadBox() {
    const h = this.hull, [VX, VY] = h.cls.vdim, r = this.renderer, gl = r.getContext();
    const tex = r.properties.get(this.dmgTex).__webglTexture;
    const [x0, y0, z0, x1, y1, z1] = h.box; h.box = null;
    if (!tex) { this.dmgTex.needsUpdate = true; return; }
    const w = x1 - x0 + 1, ht = y1 - y0 + 1, d = z1 - z0 + 1, buf = new Uint8Array(w * ht * d * 2);
    let o = 0;
    for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) { const s = (x0 + VX * (y + VY * z)) * 2; buf.set(h.dmg.subarray(s, s + w * 2), o); o += w * 2; }
    r.state.activeTexture(gl.TEXTURE0); r.state.bindTexture(gl.TEXTURE_3D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0); gl.pixelStorei(gl.UNPACK_IMAGE_HEIGHT, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_IMAGES, 0);
    gl.texSubImage3D(gl.TEXTURE_3D, 0, x0, y0, z0, w, ht, d, gl.RG, gl.UNSIGNED_BYTE, buf);
    r.state.unbindTexture();
  }

  dispose() {
    for (const p of this.pieces.values()) { this.scene.remove(p.group); for (const m of [p.ext, p.int]) { for (const k of EXT) m.geometry.deleteAttribute(k); m.geometry.dispose(); } }
    this.pieces.clear(); this.mats.main.dispose(); this.mats.depth.dispose(); this.dmgTex.dispose(); this.cellTex.dispose(); this.uniforms.uMarkTex.value.dispose();
  }
}

/** Hull number, painted on the forward flanks. */
function markTexture(hull) {
  const text = hull.number || `${{ corvette: 'KV', destroyer: 'ZR', cruiser: 'KR', carrier: 'TR', battleship: 'SL' }[hull.cls.id]}-${String(10 + (hull.seed * 37) % 89)}`;
  const c = document.createElement('canvas'); c.width = 1024; c.height = 244; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 244); g.fillStyle = '#fff'; g.font = '700 250px "DIN Condensed","DIN Alternate","Bahnschrift","Arial Narrow",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 136, 1000);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t;
}
