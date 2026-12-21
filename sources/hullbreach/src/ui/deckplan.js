import { FONT, INK, AMBER, RED } from './dom.js';

/**
 * Deck plan drawn from the lattice of a ship. Bow points right, as in a shipyard profile: the side view is seen from
 * starboard, the decks from above. All coordinates below are device pixels, so every line stays sharp.
 */
export const PRESSURE = [
  { min: 95, color: '#62abd1', dim: '#4e8bab', name: 'über 95 kPa' },
  { min: 80, color: '#36749c', dim: '#2d617f', name: '80 bis 95 kPa' },
  { min: 20, color: '#dfa143', dim: '#b98538', name: '20 bis 80 kPa' },
  { min: 1, color: '#cf6a2c', dim: '#ab5826', name: '1 bis 20 kPa' },
  { min: -1, color: '#b9322c', dim: '#982a26', name: 'Vakuum' },
];
export const pressureClass = (p) => (p >= 95 ? 0 : p >= 80 ? 1 : p >= 20 ? 2 : p >= 1 ? 3 : 4);

/** Hangars are open to space by design, so an airless one is no damage. */
export const openBay = (r) => r.type === 'hangar' && r.p < 1;
export const BAY = '#56636f';

const NONE = 0, GONE = 1, FRAME = 2, ROOM = 3;     // ROOM + class, + 5 for corridors, + 10 for open hangars
const STATES = ROOM + 11, OPEN = ROOM + 10;
const RISE = 0.8;                                   // a cell is 4 m long and 3.2 m high
const cache = new WeakMap();

/** Which cells ever existed, which decks they form. Deck 1 is the highest one. */
export function analyse(plan) {
  let m = cache.get(plan);
  if (m) return m;
  const [nx, ny, nz] = plan.n, { room, type } = plan;
  const exists = new Uint8Array(nx * ny * nz), decks = [], deckOf = new Array(ny).fill(0);
  let z0 = nz, z1 = -1, y0 = ny, y1 = -1, maxId = 0;
  for (let y = ny - 1; y >= 0; y--) {
    const d = { y, no: 0, x0: nx, x1: -1, z0: nz, z1: -1, cells: 0 };
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const i = x + nx * (y + ny * z);
      if (!type[i] && !(room[i] >= 0)) continue;
      exists[i] = 1; d.cells++;
      if (room[i] > maxId) maxId = room[i];
      if (x < d.x0) d.x0 = x; if (x > d.x1) d.x1 = x;
      if (z < d.z0) d.z0 = z; if (z > d.z1) d.z1 = z;
    }
    if (!d.cells) continue;
    d.no = decks.length + 1; deckOf[y] = d.no; decks.push(d);
    z0 = Math.min(z0, d.z0); z1 = Math.max(z1, d.z1); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const roomDeck = new Int16Array(maxId + 1).fill(0);
  for (const d of decks) for (let z = d.z0; z <= d.z1; z++) for (let x = d.x0; x <= d.x1; x++) {
    const r = room[x + nx * (d.y + ny * z)];
    if (r >= 0 && !roomDeck[r]) roomDeck[r] = d.no;
  }
  m = { nx, ny, nz, exists, decks, deckOf, z0, z1, y0, y1, maxId, roomDeck };
  cache.set(plan, m);
  return m;
}

export class DeckPlan {
  constructor(canvas, { compact = false } = {}) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.compact = compact;
    this.maxW = this.maxH = 0; this.fs = 15; this.views = []; this.plan = null; this.stamp = ''; this.last = -1e9;
    this.hover = -1; this.here = -1; this.focusDeck = null; this.focusAt = -1e9; this.dpr = 1;
    this.batch = Array.from({ length: STATES }, () => []);
    this.lines = { wall: [], hull: [], tear: [], ghost: [] };
    this.lookup = new Int16Array(0);
    this.onSize = null;
  }

  /** Largest area the drawing may take; the canvas shrinks to what the ship needs. */
  setSize(maxW, maxH, fs) {
    if (maxW === this.maxW && maxH === this.maxH && fs === this.fs) return;
    this.maxW = maxW; this.maxH = maxH; this.fs = fs; this.stamp = ''; this.views = [];
  }

  invalidate() { this.stamp = ''; this.last = -1e9; }

  /** now in milliseconds. Returns true when it drew. */
  update(ship, now, here = -1) {
    if (!ship || !ship.plan || !this.maxW) return false;
    const fresh = ship.plan !== this.plan || !this.views.length;
    if (!fresh && now - this.last < 200) return false;
    this.here = here;
    if (fresh) { this.plan = ship.plan; this.model = analyse(ship.plan); this.focusDeck = null; this.stamp = ''; this.views = []; }
    const m = this.model;
    if (this.lookup.length < m.maxId + 1) this.lookup = new Int16Array(m.maxId + 1);
    this.lookup.fill(-1, 0, m.maxId + 1);
    let sum = 0;
    const rooms = ship.rooms;
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i];
      if (r.id >= 0 && r.id <= m.maxId) this.lookup[r.id] = i;
      sum = (sum * 31 + (openBay(r) ? 6 : pressureClass(r.p)) + (r.fire > 0.01 ? 8 : 0) + (r.vent ? 16 : 0) + (r.breach > 0 ? 32 : 0)) | 0;
    }
    if (this.compact) this.pickDeck(ship, now);
    const stamp = `${ship.planVersion}|${sum}|${this.hover}|${here}|${this.focusDeck ? this.focusDeck.no : 0}`;
    if (stamp === this.stamp) return false;
    if (!this.views.length || (this.compact && this.shown !== this.focusDeck)) this.layout();
    this.stamp = stamp; this.last = now; this.ship = ship;
    this.draw(ship);
    return true;
  }

  /** Compact version: the main deck, or the deck that is hit worst, or the one the player walks on. */
  pickDeck(ship, now) {
    const m = this.model;
    let main = m.decks[0];
    for (const d of m.decks) if (d.cells > main.cells) main = d;
    if (this.here >= 0) { this.focusDeck = m.decks.find((d) => d.no === m.roomDeck[this.here]) || main; return; }
    if (this.focusDeck && now - this.focusAt < 4000) return;
    const { nx, ny } = m; const { room } = ship.plan;
    let best = main, bestScore = 0;
    for (const d of m.decks) {
      let score = 0;
      for (let z = d.z0; z <= d.z1; z++) for (let x = d.x0; x <= d.x1; x++) {
        const i = x + nx * (d.y + ny * z);
        if (!m.exists[i]) continue;
        if (!ship.alive[i]) { score += 1.5; continue; }
        const r = room[i] >= 0 ? ship.rooms[this.lookup[room[i]]] : null;
        if (r) score += (r.p < 80 && !openBay(r) ? 1 : 0) + (r.fire > 0.01 ? 2 : 0);
      }
      if (d === this.focusDeck) score *= 1.3;
      if (score > bestScore) { bestScore = score; best = d; }
    }
    if (best !== this.focusDeck) { this.focusDeck = best; this.focusAt = now; }
  }

  layout() {
    const m = this.model, dpr = this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const W = this.maxW * dpr, H = this.maxH * dpr, fs = this.fs * dpr;
    const side = { side: true, u1: m.z1, nu: m.z1 - m.z0 + 1, nv: m.y1 - m.y0 + 1, label: 'Seite' };
    const deckView = (d) => ({ side: false, deck: d, u1: d.z1, nu: d.z1 - d.z0 + 1, nv: d.x1 - d.x0 + 1, label: `Deck ${d.no}` });
    this.views = [];
    if (this.compact) {
      this.shown = this.focusDeck;
      // The width of the widest deck is reserved, so the drawing keeps its scale when another deck comes up.
      const wide = Math.max(...m.decks.map((d) => d.x1 - d.x0 + 1)), gap = Math.round(fs * 0.55);
      const c = Math.min(W / side.nu, (H - gap) / (side.nv * RISE + wide), 16 * dpr);
      const d = deckView(this.focusDeck);
      this.place(side, 0, 0, c);
      const top = Math.round(side.nv * RISE * c) + gap;
      this.place(d, Math.round((m.z1 - d.u1) * c), top + Math.round(((wide - d.nv) * c) / 2), c);
      this.views.push(side, d);
      this.setCanvas(Math.ceil(side.nu * c) + 2, Math.ceil(top + wide * c) + 2);
      this.cell = c;
      return;
    }
    const items = [side, ...m.decks.map(deckView)], label = Math.round(fs * 1.35), gx = Math.round(fs * 2), gy = Math.round(fs * 0.7);
    const pack = (c, put) => {
      let x = 0, y = 0, row = 0, right = 0;
      for (const v of items) {
        const w = Math.max(v.nu * c, fs * 4), hgt = v.nv * (v.side ? RISE : 1) * c + label;
        if (x > 0 && x + w > W) { x = 0; y += row + gy; row = 0; }
        if (put) this.place(v, Math.round(x), Math.round(y + label), c);
        x += w + gx; row = Math.max(row, hgt); right = Math.max(right, x - gx);
      }
      return right <= W && y + row <= H ? [right, y + row] : null;
    };
    let lo = 1, hi = 30 * dpr;
    for (let i = 0; i < 18; i++) { const c = (lo + hi) / 2; if (pack(c)) lo = c; else hi = c; }
    const size = pack(lo, true) || [W, H];
    this.views = items; this.cell = lo;
    this.setCanvas(Math.ceil(size[0]) + 2, Math.ceil(size[1]) + 2);
  }

  setCanvas(w, hgt) {
    this.canvas.width = w; this.canvas.height = hgt;
    this.canvas.style.width = `${w / this.dpr}px`; this.canvas.style.height = `${hgt / this.dpr}px`;
    this.onSize?.(w / this.dpr, hgt / this.dpr);
  }

  place(v, x, y, c) {
    const cv = v.side ? c * RISE : c;
    v.x = x; v.y = y;
    v.px = Array.from({ length: v.nu + 1 }, (_, i) => x + Math.round(i * c));
    v.py = Array.from({ length: v.nv + 1 }, (_, i) => y + Math.round(i * cv));
    v.S = new Uint8Array(v.nu * v.nv); v.R = new Int16Array(v.nu * v.nv);
  }

  /** State and room of every cell of one view. */
  read(v, ship) {
    const m = this.model, { nx, ny } = m, { room } = ship.plan, { alive, rooms } = ship, { S, R, nu, nv } = v, look = this.lookup;
    const stateOf = (i) => {
      const r = room[i] >= 0 ? rooms[look[room[i]]] : null;
      return !r ? FRAME : openBay(r) ? OPEN : ROOM + pressureClass(r.p) + (r.type === 'corridor' ? 5 : 0);
    };
    if (!v.side) {
      const { y, x0 } = v.deck;
      for (let b = 0; b < nv; b++) for (let u = 0; u < nu; u++) {
        const i = x0 + b + nx * (y + ny * (v.u1 - u)), k = b * nu + u;
        S[k] = !m.exists[i] ? NONE : alive[i] ? stateOf(i) : GONE;
        R[k] = S[k] > GONE ? room[i] : -1;
      }
      return;
    }
    const mid = (nx - 1) / 2;
    for (let b = 0; b < nv; b++) for (let u = 0; u < nu; u++) {
      const base = nx * (m.y1 - b + ny * (v.u1 - u)), k = b * nu + u;
      let any = false, best = -1, worst = -1, near = 1e9;
      for (let x = 0; x < nx; x++) {
        const i = x + base;
        if (!m.exists[i]) continue;
        any = true;
        if (!alive[i]) continue;
        const s = stateOf(i), rank = s === FRAME ? 0 : s === OPEN ? 0.5 : 1 + ((s - ROOM) % 5) + (s < ROOM + 5 ? 0.5 : 0);
        if (rank > worst) { worst = rank; S[k] = s; }
        const off = Math.abs(x - mid) + (s === FRAME ? 100 : 0);
        if (off < near) { near = off; best = i; }
      }
      if (best < 0) { S[k] = any ? GONE : NONE; R[k] = -1; } else R[k] = room[best];
    }
  }

  draw(ship) {
    const { ctx, batch, lines, dpr } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const b of batch) b.length = 0;
    for (const k in lines) lines[k].length = 0;
    for (const v of this.views) {
      this.read(v, ship);
      const { S, R, nu, nv, px, py } = v;
      for (let b = 0; b < nv; b++) for (let u = 0; u < nu;) {
        const s = S[b * nu + u]; let e = u + 1;
        while (e < nu && S[b * nu + e] === s) e++;
        if (s > GONE) batch[s].push(px[u], py[b], px[e] - px[u], py[b + 1] - py[b]);
        u = e;
      }
      for (let b = 0; b <= nv; b++) for (let u = 0; u <= nu; u++) {
        const k = b * nu + u, inU = u < nu, inV = b < nv;
        const here = inU && inV ? S[k] : NONE, hr = inU && inV ? R[k] : -1;
        if (inV) this.edge(here, hr, u > 0 ? S[k - 1] : NONE, u > 0 ? R[k - 1] : -1, px[u], py[b], px[u], py[b + 1]);
        if (inU) this.edge(here, hr, b > 0 ? S[k - nu] : NONE, b > 0 ? R[k - nu] : -1, px[u], py[b], px[u + 1], py[b]);
      }
    }
    for (let s = FRAME; s < STATES; s++) {
      if (!batch[s].length) continue;
      const c = PRESSURE[(s - ROOM) % 5];
      ctx.fillStyle = s === FRAME ? 'rgba(190,188,180,.2)' : s === OPEN ? BAY : s < ROOM + 5 ? c.color : c.dim;
      ctx.beginPath();
      for (let i = 0, a = batch[s]; i < a.length; i += 4) ctx.rect(a[i], a[i + 1], a[i + 2], a[i + 3]);
      ctx.fill();
    }
    const px1 = Math.max(1, Math.round(dpr));
    this.stroke(lines.wall, 'rgba(7,10,14,.78)', px1);
    this.stroke(lines.ghost, 'rgba(236,231,220,.34)', px1, [2 * dpr, 3 * dpr]);
    this.stroke(lines.hull, 'rgba(236,231,220,.95)', px1);
    this.stroke(lines.tear, RED, Math.max(px1, Math.round(1.6 * dpr)));
    for (const v of this.views) this.marks(v, ship);
    if (this.compact) {
      const d = this.views[1];
      this.caption(d.label, this.canvas.width - 2, (this.views[0].py.at(-1) + d.y) / 2 + this.fs * dpr * 0.45, 'right');
    } else for (const v of this.views) this.caption(v.label, v.x, v.y - this.fs * dpr * 0.45, 'left');
  }

  caption(label, x, y, align) {
    const { ctx } = this;
    ctx.font = `500 ${this.fs * 0.82 * this.dpr}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3 * this.dpr; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(label, x, y);
    ctx.fillStyle = 'rgba(236,231,220,.86)'; ctx.fillText(label, x, y);
  }

  edge(a, ar, b, br, x0, y0, x1, y1) {
    if (a === b && ar === br) return;
    const { lines } = this;
    const list = a > GONE && b > GONE ? (ar !== br ? lines.wall : null)
      : a > GONE || b > GONE ? (a === GONE || b === GONE ? lines.tear : lines.hull)
        : a !== b ? lines.ghost : null;
    if (list) list.push(x0, y0, x1, y1);
  }

  stroke(list, color, width, dash) {
    if (!list.length) return;
    const { ctx } = this, o = (width % 2) / 2;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash || []);
    ctx.beginPath();
    for (let i = 0; i < list.length; i += 4) { ctx.moveTo(list[i] + o, list[i + 1] + o); ctx.lineTo(list[i + 2] + o, list[i + 3] + o); }
    ctx.stroke(); ctx.setLineDash([]);
  }

  /** Fire, venting, leaks and the highlighted room. */
  marks(v, ship) {
    const { ctx, dpr, compact } = this, { S, R, nu, nv, px, py } = v, look = this.lookup, rooms = ship.rooms;
    const sums = new Map(), c = this.cell;
    const hatch = [], embers = [];
    for (let b = 0; b < nv; b++) for (let u = 0; u < nu; u++) {
      const k = b * nu + u, rid = R[k];
      if (S[k] <= GONE || rid < 0) continue;
      const r = rooms[look[rid]];
      if (!r) continue;
      if (r.vent) hatch.push(px[u], py[b + 1], px[u + 1], py[b]);
      if (r.fire > 0.01) embers.push(px[u] + (px[u + 1] - px[u]) / 2, py[b] + (py[b + 1] - py[b]) / 2);
      if (r.fire > 0.01 || (r.breach > 0 && !openBay(r))) {
        const q = sums.get(rid) || { x: 0, y: 0, n: 0, r }; q.x += (px[u] + px[u + 1]) / 2; q.y += (py[b] + py[b + 1]) / 2; q.n++; sums.set(rid, q);
      }
    }
    this.stroke(hatch, 'rgba(255,250,238,.85)', Math.max(1, Math.round(dpr)));
    const small = compact || c < 7 * dpr, g = Math.max(this.fs * 0.42 * dpr, Math.min(c * 0.8, this.fs * 0.72 * dpr));
    if (embers.length) {
      const e = Math.max(2, Math.round(c * 0.3));
      ctx.fillStyle = small ? '#ffe9b8' : 'rgba(255,233,184,.55)'; ctx.beginPath();
      for (let i = 0; i < embers.length; i += 2) ctx.rect(Math.round(embers[i] - e / 2), Math.round(embers[i + 1] - e / 2), e, e);
      ctx.fill();
    }
    for (const q of sums.values()) {
      const x = q.x / q.n, y = q.y / q.n;
      if (q.r.fire > 0.01) { if (!compact) flame(ctx, x, y, g); } else if (!compact && c > 5 * dpr) cross(ctx, x, y, g * 0.42, dpr);
    }
    if (this.here >= 0) this.outline(v, this.here, AMBER);
    if (this.hover >= 0 && this.hover !== this.here) this.outline(v, this.hover, INK);
  }

  outline(v, rid, color) {
    const { R, nu, nv, px, py } = v, list = [];
    for (let b = 0; b < nv; b++) for (let u = 0; u < nu; u++) {
      if (R[b * nu + u] !== rid) continue;
      const k = b * nu + u;
      if (u === 0 || R[k - 1] !== rid) list.push(px[u], py[b], px[u], py[b + 1]);
      if (u === nu - 1 || R[k + 1] !== rid) list.push(px[u + 1], py[b], px[u + 1], py[b + 1]);
      if (b === 0 || R[k - nu] !== rid) list.push(px[u], py[b], px[u + 1], py[b]);
      if (b === nv - 1 || R[k + nu] !== rid) list.push(px[u], py[b + 1], px[u + 1], py[b + 1]);
    }
    this.ctx.lineCap = 'square';
    this.stroke(list, 'rgba(0,0,0,.8)', Math.round(4 * this.dpr));
    this.stroke(list, color, Math.round(2 * this.dpr));
    this.ctx.lineCap = 'butt';
  }

  /** Room id under a point in CSS pixels, or -1. Small rooms get a few pixels of tolerance. */
  hit(x, y) {
    x *= this.dpr; y *= this.dpr;
    const find = (dx, dy) => {
      for (const v of this.views) {
        const { px, py, nu, nv } = v, X = x + dx, Y = y + dy;
        if (X < px[0] || Y < py[0] || X >= px[nu] || Y >= py[nv]) continue;
        const u = Math.min(nu - 1, Math.floor(((X - px[0]) / (px[nu] - px[0])) * nu)), b = Math.min(nv - 1, Math.floor(((Y - py[0]) / (py[nv] - py[0])) * nv));
        const r = v.R[b * nu + u];
        if (r >= 0) return r;
      }
      return -1;
    };
    const t = 4 * this.dpr;
    for (const [dx, dy] of [[0, 0], [t, 0], [-t, 0], [0, t], [0, -t]]) { const r = find(dx, dy); if (r >= 0) return r; }
    return -1;
  }
}

export function flame(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y - s);
  ctx.bezierCurveTo(x + s * 0.25, y - s * 0.4, x + s * 0.8, y - s * 0.1, x + s * 0.62, y + s * 0.5);
  ctx.bezierCurveTo(x + s * 0.5, y + s * 0.95, x - s * 0.5, y + s * 0.95, x - s * 0.62, y + s * 0.5);
  ctx.bezierCurveTo(x - s * 0.72, y + s * 0.1, x - s * 0.3, y, x - s * 0.28, y - s * 0.35);
  ctx.bezierCurveTo(x - s * 0.1, y - s * 0.3, x, y - s * 0.6, x, y - s);
  ctx.closePath();
  ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, s * 0.4); ctx.strokeStyle = 'rgba(20,6,2,.85)'; ctx.stroke();
  ctx.fillStyle = '#ffdf9a'; ctx.fill();
}

export function cross(ctx, x, y, s, dpr = 1) {
  ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y + s); ctx.moveTo(x + s, y - s); ctx.lineTo(x - s, y + s);
  ctx.strokeStyle = 'rgba(10,4,2,.7)'; ctx.lineWidth = 3.4 * dpr; ctx.stroke();
  ctx.strokeStyle = INK; ctx.lineWidth = 1.5 * dpr; ctx.stroke();
}

/** Side elevation of a class from its hull stations; used while loading. Bow right, progress fills from the stern. */
export function drawElevation(ctx, cls, x, y, w, hgt, progress) {
  let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const v of cls.volumes) for (const s of v.stations) { z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); y0 = Math.min(y0, s.yB); y1 = Math.max(y1, s.yT); }
  for (const e of cls.engines) z1 = Math.max(z1, e.z + e.r * 1.5);
  const k = Math.min(w / (z1 - z0), hgt / (y1 - y0 + 6)), ox = x + (w - (z1 - z0) * k) / 2, oy = y + hgt / 2 + ((y0 + y1) / 2) * k;
  const X = (z) => ox + (z1 - z) * k, Y = (v) => oy - v * k;
  const order = [...cls.volumes.filter((v, i) => i && !v.mirror), cls.volumes[0], ...cls.volumes.filter((v) => v.mirror)];
  const main = cls.volumes[0].stations;
  const at = (z, key) => { for (let i = 1; i < main.length; i++) if (z <= main[i].z) { const a = main[i - 1], b = main[i], t = (z - a.z) / (b.z - a.z || 1); return a[key] + (b[key] - a[key]) * t; } return main.at(-1)[key]; };
  const paint = (line, thin) => {
    ctx.lineJoin = 'round'; ctx.lineWidth = 1.25;
    ctx.strokeStyle = line; ctx.fillStyle = '#07090c';
    for (const e of cls.engines) { ctx.beginPath(); ctx.moveTo(X(e.z), Y(e.y + e.r * 0.72)); ctx.lineTo(X(e.z + e.r * 1.4), Y(e.y + e.r)); ctx.lineTo(X(e.z + e.r * 1.4), Y(e.y - e.r)); ctx.lineTo(X(e.z), Y(e.y - e.r * 0.72)); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    for (const t of cls.turrets) {
      if (t.x > 8 && t.m) continue;
      const s = { pdc: 1.2, cannon: 2, rail: 2.6, heavy: 4 }[t.t] || 2, d = t.side === 'top' ? 1 : -1, b = at(t.z, d > 0 ? 'yT' : 'yB');
      ctx.beginPath(); ctx.moveTo(X(t.z + s * 1.2), Y(b)); ctx.lineTo(X(t.z + s), Y(b + d * s)); ctx.lineTo(X(t.z - s * 0.8), Y(b + d * s)); ctx.lineTo(X(t.z - s * 1.2), Y(b)); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(X(t.z - s), Y(b + d * s * 0.6)); ctx.lineTo(X(t.z - s * 3.4), Y(b + d * s * 0.7)); ctx.stroke();
    }
    for (const v of order) {
      const s = v.stations;
      ctx.beginPath();
      s.forEach((p, i) => (i ? ctx.lineTo(X(p.z), Y(p.yT)) : ctx.moveTo(X(p.z), Y(p.yT))));
      for (let i = s.length - 1; i >= 0; i--) ctx.lineTo(X(s[i].z), Y(s[i].yB));
      ctx.closePath(); ctx.fill(); ctx.strokeStyle = line; ctx.stroke();
      ctx.beginPath(); ctx.strokeStyle = thin;
      for (const key of ['s1', 's2']) s.forEach((p, i) => (i ? ctx.lineTo(X(p.z), Y(p[key])) : ctx.moveTo(X(p.z), Y(p[key]))));
      for (const p of s) { ctx.moveTo(X(p.z), Y(p.yT)); ctx.lineTo(X(p.z), Y(p.yB)); }
      ctx.stroke(); ctx.strokeStyle = line;
    }
  };
  paint('rgba(236,231,220,.26)', 'rgba(236,231,220,.12)');
  const edge = ox + (z1 - z0) * k * progress;
  ctx.save(); ctx.beginPath(); ctx.rect(ox - 20, y - 60, edge - ox + 20, hgt + 120); ctx.clip();
  paint('rgba(236,231,220,.95)', 'rgba(236,231,220,.4)');
  ctx.restore();
  if (progress > 0 && progress < 1) { ctx.fillStyle = AMBER; ctx.fillRect(Math.round(edge), y, 1.5, hgt); }
}
