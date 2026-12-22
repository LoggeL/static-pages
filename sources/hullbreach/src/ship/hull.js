import { CELL, SUB, TYPE } from './generate.js';

export const TEXELS = 5;
const DETACH_AT = 0.34;

/** Lookup tables of a class, made once: neighbours of a cell in the order of DIRS, its place in the lattice and its centre. */
function tables(cls) {
  if (cls.nb) return; const { n: [nx, ny, nz], count, org } = cls, nxy = nx * ny, nb = new Int32Array(count * 6), iz = new Uint16Array(count), px = new Float64Array(count), py = new Float64Array(count), pz = new Float64Array(count);
  for (let c = 0; c < count; c++) {
    const x = c % nx, y = Math.floor(c / nx) % ny, z = Math.floor(c / nxy), o = c * 6; iz[c] = z; px[c] = org[0] + (x + .5) * CELL[0]; py[c] = org[1] + (y + .5) * CELL[1]; pz[c] = org[2] + (z + .5) * CELL[2];
    nb[o] = x + 1 < nx ? c + 1 : -1; nb[o + 1] = x ? c - 1 : -1; nb[o + 2] = y + 1 < ny ? c + nx : -1; nb[o + 3] = y ? c - nx : -1; nb[o + 4] = z + 1 < nz ? c + nxy : -1; nb[o + 5] = z ? c - nxy : -1;
  }
  Object.assign(cls, { nb, iz, px, py, pz });
}
const EDGE = SUB + 6, wobA = new Float64Array(EDGE * EDGE), wobB = new Float64Array(EDGE * EDGE), wobC = new Float64Array(EDGE * EDGE);
let queue = new Int32Array(4096);

/**
 * Damage state of one built ship: a fine damage field that eats real holes into
 * the plating, and a coarse lattice of structural cells that can tear loose.
 * A hull can end up in several pieces; owner[] says which one a cell belongs to.
 */
export class Hull {
  constructor(cls, side, seed = 1) {
    tables(cls); this.cls = cls; this.side = side; this.seed = seed; this.armor = 1;   // armor above 1 weakens every hit
    const n = cls.count, v = cls.hard.length;
    this.dmg = new Uint8Array(v * 2);
    this.owner = new Int16Array(n).fill(-1);
    this.drawOwner = new Int16Array(n).fill(-1);
    this.lost = new Float32Array(n);
    this.gone = new Uint8Array(n);
    this.due = new Uint8Array(n);        // 1: waits in world.torn
    this.hurt = new Uint8Array(n);       // 1: some material of this cell is so thin that it may leak
    this.exposed = new Uint8Array(n);
    this.state = new Float32Array(1024 * Math.ceil(n * TEXELS / 1024) * 4);
    this.alive = 0;
    for (const c of cls.cells) { this.owner[c] = 0; this.drawOwner[c] = 0; this.alive++; this.state[c * TEXELS * 4] = -1; this.state[(c * TEXELS + 4) * 4] = 1; }
    this.total = this.alive;
    for (const r of cls.rooms) if (r.type === 'hangar') for (const c of r.cells) this.exposed[c] = 1;
    this.stateDirty = true;
    this.box = null;              // voxel range that needs an upload
    this.hot = []; this.hotAt = 0; this.clock = 0;                // regions that still glow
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
   * from and to (0 to 1) restrict it to a shell, for blasts that spread over several steps.
   * Fills this.touched with the cells that lost material.
   */
  carve(px, py, pz, r, power, heat = 1, slot = -1, from = 0, to = 1) {
    const { org, vs, vdim, hard, n } = this.cls, VX = vdim[0], VY = vdim[1], VZ = vdim[2], n0 = n[0], n1 = n[1], sx = vs[0], sy = vs[1], sz = vs[2], R = r * to;
    const x0 = Math.max(0, Math.floor((px - R - org[0]) / sx)), x1 = Math.min(VX - 1, Math.floor((px + R - org[0]) / sx));
    const y0 = Math.max(0, Math.floor((py - R - org[1]) / sy)), y1 = Math.min(VY - 1, Math.floor((py + R - org[1]) / sy));
    const z0 = Math.max(0, Math.floor((pz - R - org[2]) / sz)), z1 = Math.min(VZ - 1, Math.floor((pz + R - org[2]) / sz));
    const touched = this.touched; touched.length = 0;
    if (x1 < x0 || y1 < y0 || z1 < z0) return touched;
    const { dmg, owner, lost, hurt } = this, r2 = r * r, out2 = R * R, in2 = from > 0 ? (r * from) ** 2 : -1, bx = org[0] + .5 * sx - px, by = org[1] + .5 * sy - py, bz = org[2] + .5 * sz - pz, K = power * 255, H = 330 * heat;
    for (let cz = z0 >> 2; cz <= z1 >> 2; cz++) for (let cy = y0 >> 2; cy <= y1 >> 2; cy++) for (let cx = x0 >> 2; cx <= x1 >> 2; cx++) {
      const c = cx + n0 * (cy + n1 * cz), o = owner[c]; if (o < 0 || (slot >= 0 && o !== slot)) continue; let hit = false;
      for (let z = Math.max(z0, cz * 4), ze = Math.min(z1, cz * 4 + 3); z <= ze; z++) {
        const dz = z * sz + bz, dzz = dz * dz; if (dzz > out2) continue;
        for (let y = Math.max(y0, cy * 4), ye = Math.min(y1, cy * 4 + 3); y <= ye; y++) {
          const dy = y * sy + by, dyz = dy * dy + dzz; if (dyz > out2) continue;
          for (let x = Math.max(x0, cx * 4), xe = Math.min(x1, cx * 4 + 3), i = x + VX * (y + VY * z); x <= xe; x++, i++) {
            const dx = x * sx + bx, d2 = dyz + dx * dx; if (d2 > out2 || d2 <= in2) continue;
            const k = 1 - d2 / r2, h = hard[i], old = dmg[i * 2]; let add = K * k * (.7 + .6 * (((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 255) / 255) / (h + 6); if (add > 255 - old) add = 255 - old;
            if (add >= 1) { dmg[i * 2] = old + add; if (old + add >= 164) hurt[c] = 1; if (h) { lost[c] += h * add / 255; hit = true; } }
            const g = k * H; if (g > dmg[i * 2 + 1]) dmg[i * 2 + 1] = g > 255 ? 255 : g;
          }
        }
      }
      if (hit) touched.push(c);
    }
    this.grow(x0, y0, z0, x1, y1, z1);
    if (heat > 0) this.addHot(x0, y0, z0, x1, y1, z1, heat);
    for (let i = 0; i < touched.length; i++) if (!this.exposed[touched[i]]) this.expose(touched[i]);
    this.version++;
    return touched;
  }

  /** A box of voxels that glows: range, heat, slice to cool next, time of the last pass and of this one. */
  addHot(x0, y0, z0, x1, y1, z1, heat) {
    const { hot } = this; for (let i = 0; i < hot.length; i++) { const h = hot[i]; if (x0 >= h[0] - 2 && y0 >= h[1] - 2 && z0 >= h[2] - 2 && x1 <= h[3] + 2 && y1 <= h[4] + 2 && z1 <= h[5] + 2) { if (heat > h[6]) h[6] = heat; return; } }
    if (hot.length > 48) { const h = hot.shift(); h[0] = x0; h[1] = y0; h[2] = z0; h[3] = x1; h[4] = y1; h[5] = z1; h[6] = heat; h[7] = z0; h[8] = h[9] = this.clock; hot.push(h); this.hotAt = Math.max(0, this.hotAt - 1); return; }
    hot.push([x0, y0, z0, x1, y1, z1, heat, z0, this.clock, this.clock]);
  }

  /** Cool glowing metal, about `voxels` per call. Boxes take turns, slice by slice; each one cools by the time since its last turn. */
  cool(dt, voxels = 5000) {
    this.clock += dt; const { hot, clock, dmg } = this, VX = this.cls.vdim[0], VY = this.cls.vdim[1]; let left = voxels, seen = 0;
    while (left > 0 && hot.length && seen <= hot.length) {
      if (this.hotAt >= hot.length) this.hotAt = 0; const h = hot[this.hotAt]; seen++;
      if (h[7] === h[2]) { if (clock - h[8] < .22) { this.hotAt++; left -= 20; continue; } h[9] = clock; h[6] *= Math.exp((h[8] - clock) * .3); }     // starts a pass
      const kill = h[6] < .03, f = kill ? 0 : Math.exp((h[8] - h[9]) * .3), row = h[3] - h[0] + 1, z0 = h[7]; let z = z0;
      for (; z <= h[5] && left > 0; z++) { for (let y = h[1]; y <= h[4]; y++) for (let o = (h[0] + VX * (y + VY * z)) * 2 + 1, e = o + row * 2; o < e; o += 2) if (dmg[o]) dmg[o] = dmg[o] * f; left -= row * (h[4] - h[1] + 1); }
      this.grow(h[0], h[1], z0, h[3], h[4], z - 1); if (z <= h[5]) { h[7] = z; break; }
      h[7] = h[2]; h[8] = h[9]; if (kill) hot.splice(this.hotAt, 1); else this.hotAt++;
    }
  }

  /** Cells within reach of an opening need their interior drawn. */
  expose(c, reach = 3) {
    const { n, type } = this.cls, x = c % n[0], y = Math.floor(c / n[0]) % n[1], z = this.cls.iz[c];
    for (let k = Math.max(0, z - reach); k <= Math.min(n[2] - 1, z + reach); k++) for (let j = Math.max(0, y - 2); j <= Math.min(n[1] - 1, y + 2); j++) for (let i = Math.max(0, x - reach); i <= Math.min(n[0] - 1, x + reach); i++) {
      const o = i + n[0] * (j + n[1] * k); if (type[o] && !this.exposed[o]) { this.exposed[o] = 1; this.exposeDirty = true; }
    }
  }

  /**
   * Give damaged cells of one piece their material back, a few per call: `cells` damaged ones get up to `step` of 255.
   * Edges next to torn-off cells stay ragged. Returns the cells that changed; the cursor runs through the lattice so that
   * the voxel range for the upload stays small.
   */
  mend(body, cells, step) {
    const { n, vdim, hard, cellHard } = this.cls, [VX, VY] = vdim, nx = n[0], nxy = n[0] * n[1], list = body.cells, out = this.mended ||= [], { dmg, owner, gone } = this; out.length = 0;
    for (let k = 0; k < list.length && k < 1600 && out.length < cells; k++) {
      const c = list[this.mendAt = ((this.mendAt ?? -1) + 1) % list.length]; if (this.lost[c] <= 0 || owner[c] !== body.slot) continue;
      const x = c % nx, y = Math.floor(c / nx) % n[1], z = Math.floor(c / nxy), X = x * SUB, Y = y * SUB, Z = z * SUB; let back = 0, left = 0;
      const x0 = x > 0 && gone[c - 1] ? 2 : 0, x1 = x + 1 < nx && gone[c + 1] ? 2 : 4, y0 = y > 0 && gone[c - nx] ? 2 : 0, y1 = y + 1 < n[1] && gone[c + nx] ? 2 : 4, z0 = z > 0 && gone[c - nxy] ? 2 : 0, z1 = z + 1 < n[2] && gone[c + nxy] ? 2 : 4;
      for (let k2 = z0; k2 < z1; k2++) for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const v = X + i + VX * (Y + j + VY * (Z + k2)), d = dmg[v * 2]; if (!d) continue; const m = d < step ? d : step; dmg[v * 2] = d - m; back += hard[v] * m / 255; left += hard[v] * (d - m); }
      if (!back) continue; this.lost[c] = left ? Math.max(0, this.lost[c] - back) : Math.min(this.lost[c] - back, cellHard[c] * .3); if (this.lost[c] < .5) this.lost[c] = 0;
      out.push(c); this.grow(X, Y, Z, X + SUB - 1, Y + SUB - 1, Z + SUB - 1);
    }
    if (out.length) this.version++; return out;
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
    const { n, vdim, hard } = this.cls, x = c % n[0], y = Math.floor(c / n[0]) % n[1], z = this.cls.iz[c], VX = vdim[0], VY = vdim[1], VZ = vdim[2], { dmg, owner, lost } = this;
    const x0 = x * SUB, y0 = y * SUB, z0 = z * SUB, X0 = x0 - 3, Y0 = y0 - 3, Z0 = z0 - 3;
    // the edge wanders by three crossed waves of about 6 m; each depends on two axes only, so they come from small tables
    for (let p = 0; p < EDGE; p++) for (let q = 0; q < EDGE; q++) { wobA[p + EDGE * q] = Math.sin((X0 + p) * .9 + (Z0 + q) * .53 + this.seed); wobB[p + EDGE * q] = Math.sin((Y0 + q) * 1.1 - (X0 + p) * .47 + c); wobC[p + EDGE * q] = Math.sin((Z0 + q) * .8 + (Y0 + p) * .6); }
    const ax = Math.max(0, X0), ay = Math.max(0, Y0), az = Math.max(0, Z0), bx = Math.min(VX - 1, x0 + SUB + 2), by = Math.min(VY - 1, y0 + SUB + 2), bz = Math.min(VZ - 1, z0 + SUB + 2);
    const { gone, hurt } = this;
    for (let k = az; k <= bz; k++) {
      const oz = Math.max(z0 - k, k - z0 - SUB + 1), kz = k - Z0;
      for (let j = ay; j <= by; j++) {
        const oy = Math.max(oz, y0 - j, j - y0 - SUB + 1), jy = j - Y0, rc = wobC[jy + EDGE * kz], row = VX * (j + VY * k), cy = n[0] * ((j >> 2) + n[1] * (k >> 2));
        for (let i = ax; i <= bx;) {
          const oc = (i >> 2) + cy, e = Math.min(bx, i | 3); if (oc === c) { for (; i <= e; i++) dmg[(row + i) * 2] = 255; continue; } if (gone[oc]) { i = e + 1; continue; }     // nothing left there to fray
          const own = owner[oc] >= 0; let sum = 0;
          for (; i <= e; i++) {
            const v = row + i, out = Math.max(oy, x0 - i, i - x0 - SUB + 1), old = dmg[v * 2], heat = out === 1 ? 120 : 50; if (dmg[v * 2 + 1] < heat) dmg[v * 2 + 1] = heat; if (old === 255) continue;
            const rnd = ((i * 73856093) ^ (j * 19349663) ^ (k * 83492791)) & 255, ix = i - X0, a = 175 - out * 62 + (wobA[ix + EDGE * kz] + wobB[ix + EDGE * jy] + rc) * 55 + (rnd - 128) * .5; if (a <= old) continue;
            const nd = a > 255 ? 255 : a; dmg[v * 2] = nd; if (nd >= 164) hurt[oc] = 1; sum += hard[v] * (nd - old);
          }
          if (own && sum) lost[oc] += sum / 255 * .3;
        }
      }
    }
    this.grow(ax, ay, az, bx, by, bz); this.addHot(ax, ay, az, bx, by, bz, .8);
    return true;
  }

  light(c, power, red, fire) {
    const o = (c * TEXELS + 4) * 4, s = this.state;
    if (s[o] === power && s[o + 1] === red && s[o + 2] === fire) return;
    s[o] = power; s[o + 1] = red; s[o + 2] = fire; this.stateDirty = true;
  }

  /** Connected groups of cells owned by one body, largest first. */
  islands(slot, cells) {
    const { nb } = this.cls, id = ++this.markId, mark = this.mark, owner = this.owner, out = []; if (queue.length < cells.length + 1) queue = new Int32Array(cells.length * 2);
    let left = 0; for (let i = 0; i < cells.length; i++) if (owner[cells[i]] === slot) left++;
    for (let i = 0; i < cells.length && left > 0; i++) {
      const s = cells[i]; if (owner[s] !== slot || mark[s] === id) continue; let n = 1; queue[0] = s; mark[s] = id;
      for (let k = 0; k < n; k++) for (let o = queue[k] * 6, e = o + 6; o < e; o++) { const c = nb[o]; if (c >= 0 && mark[c] !== id && owner[c] === slot) { mark[c] = id; queue[n++] = c; } }
      out.push(!out.length && n === left ? cells : Array.from(queue.subarray(0, n))); left -= n;     // the common case: nothing came apart, the list is only counted
    }
    return out.length > 1 ? out.sort((a, b) => b.length - a.length) : out;
  }

  localCentre(c, out) {
    const { org, n } = this.cls;
    out[0] = org[0] + (c % n[0] + .5) * CELL[0]; out[1] = org[1] + (Math.floor(c / n[0]) % n[1] + .5) * CELL[1]; out[2] = org[2] + (Math.floor(c / (n[0] * n[1])) + .5) * CELL[2];
    return out;
  }
}
export { TYPE };
