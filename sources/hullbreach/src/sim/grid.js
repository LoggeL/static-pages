export const SIZE = 384, MASK = 4095;
export const BODY = 0, MISSILE = 1, CRAFT = 2, ROCK = 3;

/**
 * Coarse hash grid over everything a shot can meet, rebuilt every step from flat arrays. A query looks at one bucket: every sphere is entered in all cubes
 * it touches, widened by `margin`, the longest way anything flies in one step. Entries of a bucket come back in the reverse order of add(), and never twice.
 */
export class Grid {
  constructor(margin = 64) {
    this.margin = margin; this.head = new Int32Array(MASK + 1).fill(-1); this.next = new Int32Array(8192); this.item = new Int32Array(8192); this.entries = 0;
    this.n = 0; this.kind = new Uint8Array(1024); this.X = new Float64Array(1024); this.Y = new Float64Array(1024); this.Z = new Float64Array(1024); this.R = new Float64Array(1024); this.ref = []; this.index = new Int32Array(1024);
  }

  clear() { this.head.fill(-1); this.entries = 0; this.n = 0; }

  /** p: centre, r: object with a radius, extra: metres on top of it, index: place in the list the object comes from. */
  add(kind, ref, index, p, r, extra) {
    if (this.n === this.X.length) this.widen(); const o = this.n++, { x, y, z } = p, R = r.radius + extra; this.kind[o] = kind; this.ref[o] = ref; this.index[o] = index; this.X[o] = x; this.Y[o] = y; this.Z[o] = z; this.R[o] = R;
    const { head } = this, m = R + this.margin, x0 = Math.floor((x - m) / SIZE), x1 = Math.floor((x + m) / SIZE), y0 = Math.floor((y - m) / SIZE), y1 = Math.floor((y + m) / SIZE), z0 = Math.floor((z - m) / SIZE), z1 = Math.floor((z + m) / SIZE);
    for (let k = z0; k <= z1; k++) for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const h = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) & MASK, e = head[h]; if (e >= 0 && this.item[e] === o) continue;
      if (this.entries === this.next.length) { const a = new Int32Array(this.entries * 2), b = new Int32Array(this.entries * 2); a.set(this.next); b.set(this.item); this.next = a; this.item = b; }
      const f = this.entries++; this.next[f] = e; this.item[f] = o; head[h] = f;
    }
  }

  widen() { for (const k of ['kind', 'X', 'Y', 'Z', 'R', 'index']) { const a = new this[k].constructor(this.n * 2); a.set(this[k]); this[k] = a; } }

  /** First entry of the bucket at a point; follow with next[], item[] says which object. */
  at(x, y, z) { return this.head[(Math.imul(Math.floor(x / SIZE), 73856093) ^ Math.imul(Math.floor(y / SIZE), 19349663) ^ Math.imul(Math.floor(z / SIZE), 83492791)) & MASK]; }
}
