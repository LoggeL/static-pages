import { FONT, INK, fitCanvas } from './dom.js';

/** Room names around the cutaway view: anchor dot, thin slanted leader, short level run, text. */
const overlap = (a, b, pad) => a[0] < b[2] + pad && a[2] > b[0] - pad && a[1] < b[3] + pad && a[3] > b[1] - pad;

function segHits(x0, y0, x1, y1, r) {
  let t0 = 0, t1 = 1; const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q] of [[-dx, x0 - r[0]], [dx, r[2] - x0], [-dy, y0 - r[1]], [dy, r[3] - y0]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}

function segsCross(a, b) {
  const d = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  return d(a[0], a[1], a[2], a[3], b[0], b[1]) * d(a[0], a[1], a[2], a[3], b[2], b[3]) < 0
    && d(b[0], b[1], b[2], b[3], a[0], a[1]) * d(b[0], b[1], b[2], b[3], a[2], a[3]) < 0;
}

export class LabelLayer {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.zones = []; this.memo = new Map(); this.w = this.h = 0; this.fs = 15; this.list = []; this.dirty = false;
  }

  resize(w, h, fs, zones) {
    this.w = w; this.h = h; this.fs = fs; this.zones = zones;
    this.dpr = fitCanvas(this.canvas, w, h);
    this.draw();
  }

  set(list) { this.list = list || []; this.draw(); }

  clear() { this.list = []; this.memo.clear(); this.ctx.setTransform(1, 0, 0, 1, 0, 0); this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); }

  draw() {
    const { ctx, w, h, fs, memo } = this;
    if (!w) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const list = this.list.filter((l) => l.visible && l.x > 0 && l.y > 0 && l.x < w && l.y < h && !this.zones.some((z) => l.x > z[0] - 6 && l.x < z[2] + 6 && l.y > z[1] - 6 && l.y < z[3] + 6));
    if (!list.length) { return; }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.font = `500 ${fs * 0.95}px ${FONT}`;
    ctx.textBaseline = 'middle';

    let xa = 1e9, xb = -1e9, ya = 1e9, yb = -1e9;
    for (const l of list) { xa = Math.min(xa, l.x); xb = Math.max(xb, l.x); ya = Math.min(ya, l.y); yb = Math.max(yb, l.y); }
    const cx = (xa + xb) / 2, cy = (ya + yb) / 2, lh = fs * 1.5, run = fs * 0.75;
    // The outermost rooms choose first, inner ones then find the remaining free rows.
    list.sort((a, b) => Math.abs(b.y - cy) - Math.abs(a.y - cy));
    const rects = [], segs = [], placed = [];

    for (const l of list) {
      let m = memo.get(l.id);
      if (!m) { m = { up: l.y < cy, key: -1, ox: NaN, oy: 0, tw: 0, text: '' }; memo.set(l.id, m); }
      if (m.up ? l.y > cy + fs * 2 : l.y < cy - fs * 2) m.up = !m.up;
      if (m.text !== l.text || m.fs !== fs) { m.text = l.text; m.fs = fs; m.tw = ctx.measureText(l.text).width; }
      let best = null, bestCost = 1e9;
      for (let k = 0; k < 17; k++) {
        for (let v = 0; v < 4; v++) {
          const up = v < 2 ? m.up : !m.up, right = (l.x >= cx) === (v % 2 === 0);
          const key = k * 4 + (up ? 2 : 0) + (right ? 1 : 0);
          const dy = (up ? -1 : 1) * (fs * 2.2 + k * lh), dx = (right ? 1 : -1) * (fs * 0.8 + Math.abs(dy) * 0.34);
          const ex = l.x + dx, ey = l.y + dy, tx = ex + (right ? run + 4 : -run - 4 - m.tw);
          const r = [tx - 2, ey - fs * 0.62, tx + m.tw + 2, ey + fs * 0.62];
          let cost = k + (v % 2) * 2.5 + (v > 1 ? 9 : 0) - (key === m.key ? 3 : 0);
          if (cost >= bestCost) continue;
          if (r[0] < fs || r[2] > w - fs || r[1] < fs * 0.5 || r[3] > h - fs * 0.5) continue;
          if (this.zones.some((z) => overlap(r, z, fs * 0.5)) || rects.some((z) => overlap(r, z, fs * 0.35))) continue;
          const s = [l.x, l.y, ex, ey];
          if (this.zones.some((z) => segHits(l.x, l.y, ex, ey, z)) || rects.some((z) => segHits(l.x, l.y, ex, ey, z)) || segs.some((q) => segHits(q[0], q[1], q[2], q[3], r))) continue;
          for (const q of segs) if (segsCross(s, q)) cost += 4;
          for (const o of list) if (o !== l && o.x > r[0] - 5 && o.x < r[2] + 5 && o.y > r[1] - 5 && o.y < r[3] + 5) cost += 3;
          if (cost < bestCost) { bestCost = cost; best = { l, m, key, dx, dy, right, r, s }; }
        }
      }
      if (!best) { m.key = -1; m.ox = NaN; continue; }
      m.key = best.key; rects.push(best.r); segs.push(best.s); placed.push(best);
    }

    for (const p of placed) {
      const m = p.m;
      if (Number.isNaN(m.ox)) { m.ox = p.dx; m.oy = p.dy; } else { m.ox += (p.dx - m.ox) * 0.22; m.oy += (p.dy - m.oy) * 0.22; }
    }
    const lines = () => {
      ctx.beginPath();
      for (const p of placed) { const { l, m } = p; ctx.moveTo(l.x, l.y); ctx.lineTo(l.x + m.ox, l.y + m.oy); ctx.lineTo(l.x + m.ox + (p.right ? run : -run), l.y + m.oy); }
      ctx.stroke();
    };
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,.5)'; ctx.lineWidth = 3; lines();
    ctx.strokeStyle = 'rgba(236,231,220,.8)'; ctx.lineWidth = 1; lines();
    ctx.fillStyle = INK;
    ctx.beginPath();
    for (const p of placed) { ctx.moveTo(p.l.x + 2.4, p.l.y); ctx.arc(p.l.x, p.l.y, 2.4, 0, 7); }
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.72)'; ctx.lineWidth = 3;
    for (const p of placed) {
      const { l, m } = p, x = l.x + m.ox + (p.right ? run + 4 : -run - 4 - m.tw), y = l.y + m.oy + 0.5;
      ctx.strokeText(l.text, x, y); ctx.fillText(l.text, x, y);
    }
  }
}
