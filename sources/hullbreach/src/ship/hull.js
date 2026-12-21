import { CELL, SUB, TYPE } from './generate.js';

export const TEXELS = 5;
const DETACH_AT = 0.34;

/**
 * Damage state of one built ship: a fine damage field that eats real holes into
 * the plating, and a coarse lattice of structural cells that can tear loose.
 * A hull can end up in several pieces; owner[] says which one a cell belongs to.
 */
export class Hull {
  constructor(cls, side, seed = 1) {
    this.cls = cls; this.side = side; this.seed = seed;
    const n = cls.count, v = cls.hard.length;
    this.dmg = new Uint8Array(v * 2);
    this.owner = new Int16Array(n).fill(-1);
    this.drawOwner = new Int16Array(n).fill(-1);
    this.lost = new Float32Array(n);
    this.gone = new Uint8Array(n);
    this.exposed = new Uint8Array(n);
    this.state = new Float32Array(1024 * Math.ceil(n * TEXELS / 1024) * 4);
    this.alive = 0;
    for (const c of cls.cells) { this.owner[c] = 0; this.drawOwner[c] = 0; this.alive++; this.state[c * TEXELS * 4] = -1; this.state[(c * TEXELS + 4) * 4] = 1; }
    this.total = this.alive;
    for (const r of cls.rooms) if (r.type === 'hangar') for (const c of r.cells) this.exposed[c] = 1;
    this.stateDirty = true;
    this.box = null;              // voxel range that needs an upload
    this.hot = [];                // regions that still glow
    this.version = 0;
    this.exposeDirty = true;
    this.mark = new Int32Array(n); this.markId = 0;
    this.touched = [];
    this.lamp = new Uint8Array(n);
  }

  voxel(x, y, z) {
    const { org, vs, vdim } = this.cls;
    const i = Math.floor((x - org[0]) / vs[0]), j = Math.floor((y - org[1]) / vs[1]), k = Math.floor((z - org[2]) / vs[2]);
    return i < 0 || j < 0 || k < 0 || i >= vdim[0] || j >= vdim[1] || k >= vdim[2] ? -1 : i + vdim[0] * (j + vdim[1] * k);
  }

  grow(x0, y0, z0, x1, y1, z1) {
    const b = this.box;
    if (!b) this.box = [x0, y0, z0, x1, y1, z1];
    else { if (x0 < b[0]) b[0] = x0; if (y0 < b[1]) b[1] = y0; if (z0 < b[2]) b[2] = z0; if (x1 > b[3]) b[3] = x1; if (y1 > b[4]) b[4] = y1; if (z1 > b[5]) b[5] = z1; }
  }

  /**
   * Remove material in a sphere around a local point. power is in hardness
   * units: a voxel of hardness h is gone when power reaches h at its place.
   * Fills this.touched with the cells that lost material.
   */
  carve(px, py, pz, r, power, heat = 1, slot = -1) {
    const { org, vs, vdim, hard, n } = this.cls, [VX, VY, VZ] = vdim;
    const x0 = Math.max(0, Math.floor((px - r - org[0]) / vs[0])), x1 = Math.min(VX - 1, Math.floor((px + r - org[0]) / vs[0]));
    const y0 = Math.max(0, Math.floor((py - r - org[1]) / vs[1])), y1 = Math.min(VY - 1, Math.floor((py + r - org[1]) / vs[1]));
    const z0 = Math.max(0, Math.floor((pz - r - org[2]) / vs[2])), z1 = Math.min(VZ - 1, Math.floor((pz + r - org[2]) / vs[2]));
    this.touched.length = 0;
    if (x1 < x0 || y1 < y0 || z1 < z0) return this.touched;
    const id = ++this.markId, dmg = this.dmg, r2 = r * r;
    for (let z = z0; z <= z1; z++) {
      const dz = org[2] + (z + .5) * vs[2] - pz;
      for (let y = y0; y <= y1; y++) {
        const dy = org[1] + (y + .5) * vs[1] - py, dyz = dy * dy + dz * dz; if (dyz > r2) continue;
        for (let x = x0; x <= x1; x++) {
          const dx = org[0] + (x + .5) * vs[0] - px, d2 = dyz + dx * dx; if (d2 > r2) continue;
          const c = (x >> 2) + n[0] * ((y >> 2) + n[1] * (z >> 2));
          if (this.owner[c] < 0 || (slot >= 0 && this.owner[c] !== slot)) continue;
          const i = x + VX * (y + VY * z), k = 1 - d2 / r2, h = hard[i];
          const jag = .7 + .6 * (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 255) / 255;
          let add = power * k * jag / (h + 6) * 255;
          const old = dmg[i * 2]; if (add > 255 - old) add = 255 - old;
          if (add >= 1) {
            dmg[i * 2] = old + add;
            if (h) { this.lost[c] += h * add / 255; if (this.mark[c] !== id) { this.mark[c] = id; this.touched.push(c); } }
          }
          const g = Math.min(255, k * 330 * heat); if (g > dmg[i * 2 + 1]) dmg[i * 2 + 1] = g;
        }
      }
    }
    this.grow(x0, y0, z0, x1, y1, z1);
    if (heat > 0) this.addHot(x0, y0, z0, x1, y1, z1, heat);
    for (const c of this.touched) if (!this.exposed[c]) this.expose(c);
    this.version++;
    return this.touched;
  }

  addHot(x0, y0, z0, x1, y1, z1, heat) {
    for (const h of this.hot) if (x0 >= h[0] - 2 && y0 >= h[1] - 2 && z0 >= h[2] - 2 && x1 <= h[3] + 2 && y1 <= h[4] + 2 && z1 <= h[5] + 2) { h[6] = Math.max(h[6], heat); return; }
    if (this.hot.length > 48) this.hot.shift();
    this.hot.push([x0, y0, z0, x1, y1, z1, heat]);
  }

  /** Cool glowing metal. Called a few times per second. */
  cool(dt) {
    const f = Math.exp(-dt * .3), [VX, VY] = this.cls.vdim, dmg = this.dmg;
    for (let i = this.hot.length - 1; i >= 0; i--) {
      const h = this.hot[i]; h[6] *= f;
      const kill = h[6] < .03;
      for (let z = h[2]; z <= h[5]; z++) for (let y = h[1]; y <= h[4]; y++) for (let x = h[0], o = (h[0] + VX * (y + VY * z)) * 2 + 1; x <= h[3]; x++, o += 2) dmg[o] = kill ? 0 : dmg[o] * f;
      this.grow(h[0], h[1], h[2], h[3], h[4], h[5]);
      if (kill) this.hot.splice(i, 1);
    }
  }

  /** Cells within reach of an opening need their interior drawn. */
  expose(c, reach = 3) {
    const { n, xyz, type } = this.cls, [x, y, z] = xyz(c);
    for (let k = Math.max(0, z - reach); k <= Math.min(n[2] - 1, z + reach); k++) for (let j = Math.max(0, y - 2); j <= Math.min(n[1] - 1, y + 2); j++) for (let i = Math.max(0, x - reach); i <= Math.min(n[0] - 1, x + reach); i++) {
      const o = i + n[0] * (j + n[1] * k); if (type[o] && !this.exposed[o]) { this.exposed[o] = 1; this.exposeDirty = true; }
    }
  }

  integrity(c) { return Math.max(0, 1 - this.lost[c] / this.cls.cellHard[c]); }
  failed(c) { return this.owner[c] >= 0 && this.integrity(c) < DETACH_AT; }

  /** Tear a cell loose. pose is the pose of the lattice frame at that moment. */
  detach(c, time, life, pose, vel, spread, spin) {
    if (this.owner[c] < 0) return false;
    this.drawOwner[c] = this.owner[c];
    this.owner[c] = -1; this.gone[c] = 1; this.alive--;
    const o = c * TEXELS * 4, s = this.state;
    s[o] = time; s[o + 1] = life; s[o + 2] = spread; s[o + 3] = 0;
    s[o + 4] = pose.x; s[o + 5] = pose.y; s[o + 6] = pose.z; s[o + 7] = 0;
    s[o + 8] = pose.q.x; s[o + 9] = pose.q.y; s[o + 10] = pose.q.z; s[o + 11] = pose.q.w;
    s[o + 12] = vel.x; s[o + 13] = vel.y; s[o + 14] = vel.z; s[o + 15] = spin;
    this.stateDirty = true; this.version++;
    this.expose(c);
    // the neighbours keep a ragged edge instead of a clean cell boundary
    const { n, xyz, vdim, hard } = this.cls, [x, y, z] = xyz(c), [VX, VY, VZ] = vdim, dmg = this.dmg;
    const x0 = x * SUB, y0 = y * SUB, z0 = z * SUB;
    const wob = (i, j, k) => Math.sin(i * .9 + k * .53 + this.seed) + Math.sin(j * 1.1 - i * .47 + c) + Math.sin(k * .8 + j * .6);   // -3..3, about 6 m waves
    for (let k = z0 - 3; k < z0 + SUB + 3; k++) for (let j = y0 - 3; j < y0 + SUB + 3; j++) for (let i = x0 - 3; i < x0 + SUB + 3; i++) {
      if (i < 0 || j < 0 || k < 0 || i >= VX || j >= VY || k >= VZ) continue;
      const v = i + VX * (j + VY * k);
      const out = Math.max(x0 - i, i - x0 - SUB + 1, y0 - j, j - y0 - SUB + 1, z0 - k, k - z0 - SUB + 1);
      if (out <= 0) { dmg[v * 2] = 255; continue; }
      const rnd = ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) & 255, a = Math.max(0, 175 - out * 62 + wob(i, j, k) * 55 + (rnd - 128) * .5), old = dmg[v * 2];
      const nd = Math.min(255, Math.max(old, a)); dmg[v * 2] = nd;
      dmg[v * 2 + 1] = Math.max(dmg[v * 2 + 1], out === 1 ? 120 : 50);
      const oc = (i >> 2) + n[0] * ((j >> 2) + n[1] * (k >> 2)); if (this.owner[oc] >= 0) this.lost[oc] += hard[v] * (nd - old) / 255 * .3;
    }
    const b = [Math.max(0, x0 - 3), Math.max(0, y0 - 3), Math.max(0, z0 - 3), Math.min(VX - 1, x0 + SUB + 2), Math.min(VY - 1, y0 + SUB + 2), Math.min(VZ - 1, z0 + SUB + 2)];
    this.grow(...b); this.addHot(...b, .8);
    return true;
  }

  light(c, power, red, fire) {
    const o = (c * TEXELS + 4) * 4, s = this.state;
    if (s[o] === power && s[o + 1] === red && s[o + 2] === fire) return;
    s[o] = power; s[o + 1] = red; s[o + 2] = fire; this.stateDirty = true;
  }

  /** Connected groups of cells owned by one body, largest first. */
  islands(slot, cells) {
    const { n } = this.cls, nx = n[0], nxy = n[0] * n[1], id = ++this.markId, mark = this.mark, owner = this.owner, out = [];
    for (const s of cells) {
      if (owner[s] !== slot || mark[s] === id) continue;
      const q = [s]; mark[s] = id;
      for (let i = 0; i < q.length; i++) {
        const c = q[i], x = c % nx, y = Math.floor(c / nx) % n[1];
        const go = (k) => { if (mark[k] !== id && owner[k] === slot) { mark[k] = id; q.push(k); } };
        if (x + 1 < nx) go(c + 1); if (x > 0) go(c - 1);
        if (y + 1 < n[1]) go(c + nx); if (y > 0) go(c - nx);
        if (c + nxy < owner.length) go(c + nxy); if (c - nxy >= 0) go(c - nxy);
      }
      out.push(q);
    }
    return out.sort((a, b) => b.length - a.length);
  }

  localCentre(c, out) {
    const { org, n } = this.cls;
    out[0] = org[0] + (c % n[0] + .5) * CELL[0]; out[1] = org[1] + (Math.floor(c / n[0]) % n[1] + .5) * CELL[1]; out[2] = org[2] + (Math.floor(c / (n[0] * n[1])) + .5) * CELL[2];
    return out;
  }
}
export { TYPE };
