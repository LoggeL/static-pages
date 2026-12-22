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
const FIRE = 16, VENT = 32, LEAK = 64, NOROOM = 255; // code of a room: state - ROOM in the low four bits, then these flags
const RISE = 0.8;                                   // a cell is 4 m long and 3.2 m high
const WIDE = 28;                                    // from this many cells across, all decks no longer fit side by side
const RANK = Float32Array.from({ length: STATES }, (_, s) => (s < ROOM ? 0 : s === OPEN ? 0.5 : 1 + ((s - ROOM) % 5) + (s < ROOM + 5 ? 0.5 : 0)));
const SOLID = [];
const cache = new WeakMap();

/** Lines or boxes, four integers each. Grows, never shrinks, so a redraw allocates nothing. */
class Quads {
  constructor(n = 256) { this.a = new Int16Array(n * 4); this.n = 0; }
  add(x0, y0, x1, y1) {
    let { a, n } = this;
    // continue the line before if this one starts where it ended
    if (n && a[n - 2] === x0 && a[n - 1] === y0 && ((y0 === y1 && a[n - 3] === y0) || (x0 === x1 && a[n - 4] === x0))) { a[n - 2] = x1; a[n - 1] = y1; return; }
    if (n === a.length) { a = new Int16Array(n * 2); a.set(this.a); this.a = a; }
    a[n] = x0; a[n + 1] = y0; a[n + 2] = x1; a[n + 3] = y1; this.n = n + 4;
  }
}

/** Everything about a plan that never changes: which cells ever existed, which decks and rooms they form. Deck 1 is the highest one. */
export function analyse(plan) {
  let m = cache.get(plan);
  if (m) return m;
  const [nx, ny, nz] = plan.n, { room, type } = plan;
  const exists = new Uint8Array(nx * ny * nz), decks = [], deckOf = new Array(ny).fill(0);
  let z0 = nz, z1 = -1, y0 = ny, y1 = -1, x0 = nx, x1 = -1, maxId = 0;
  for (let y = ny - 1; y >= 0; y--) {
    const d = { y, no: 0, bit: 0, x0: nx, x1: -1, z0: nz, z1: -1, cells: 0, list: null, rooms: null, share: null };
    for (let z = 0; z < nz; z++) for (let i = nx * (y + ny * z), x = 0; x < nx; x++, i++) {
      if (!type[i] && !(room[i] >= 0)) continue;
      exists[i] = 1; d.cells++;
      if (room[i] > maxId) maxId = room[i];
      if (x < d.x0) d.x0 = x; if (x > d.x1) d.x1 = x;
      if (z < d.z0) d.z0 = z; if (z > d.z1) d.z1 = z;
    }
    if (!d.cells) continue;
    d.no = decks.length + 1; d.bit = 1 << Math.min(30, decks.length); deckOf[y] = d.no; decks.push(d);
    z0 = Math.min(z0, d.z0); z1 = Math.max(z1, d.z1); y0 = Math.min(y0, y); y1 = Math.max(y1, y); x0 = Math.min(x0, d.x0); x1 = Math.max(x1, d.x1);
  }
  const roomDeck = new Int16Array(maxId + 1), roomBits = new Int32Array(maxId + 1), cx = new Float32Array(maxId + 1), cz = new Float32Array(maxId + 1), size = new Uint16Array(maxId + 1);
  const count = new Uint16Array(maxId + 1);
  for (const d of decks) {
    const cells = new Int32Array(d.cells), pairs = []; let n = 0;
    for (let z = d.z0; z <= d.z1; z++) for (let x = d.x0; x <= d.x1; x++) {
      const i = x + nx * (d.y + ny * z), r = room[i];
      if (!exists[i]) continue;
      cells[n++] = i;
      if (r < 0) continue;
      if (!count[r]++) pairs.push(r);
      if (!roomDeck[r]) roomDeck[r] = d.no;
      roomBits[r] |= d.bit;
      if (roomDeck[r] === d.no) { cx[r] += x; cz[r] += z; size[r]++; }
    }
    d.list = cells; d.rooms = Int16Array.from(pairs); d.share = Uint16Array.from(pairs, (r) => count[r]);
    for (const r of pairs) count[r] = 0;
  }
  for (let r = 0; r <= maxId; r++) if (size[r]) { cx[r] /= size[r]; cz[r] /= size[r]; }
  let main = decks[0]; for (const d of decks) if (d.cells > main.cells) main = d;
  m = { nx, ny, nz, exists, decks, deckOf, x0, x1, z0, z1, y0, y1, maxId, roomDeck, roomBits, cx, cz, main, wide: x1 - x0 >= WIDE };
  cache.set(plan, m);
  return m;
}

/**
 * update() may be called every frame: it looks at the ship five times a second, compares one code per room and one checksum
 * per deck, and redraws only the views that changed. Ships show every deck. Wide plans (stations) show one deck large and the
 * others as thumbnails to click, or in the compact version the surroundings of the player.
 */
export class DeckPlan {
  constructor(canvas, { compact = false } = {}) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.compact = compact;
    this.maxW = this.maxH = 0; this.fs = 15; this.views = []; this.plan = null; this.last = -1e9;
    this.hover = -1; this.here = -1; this.focusDeck = null; this.focusAt = -1e9; this.locked = false; this.dpr = 1;
    this.all = true; this.version = -1; this.alive = null; this.hovered = -1; this.stale = true; this.shown = null; this.at = -1;
    this.batch = Array.from({ length: STATES }, () => new Quads(64));
    this.wall = new Quads(1024); this.hull = new Quads(); this.tear = new Quads(); this.ghost = new Quads(); this.hatch = new Quads(); this.ember = new Quads(); this.out = new Quads(64);
    this.code = new Uint8Array(0); this.sx = this.sy = this.sn = this.hot = null;
    this.dash = SOLID; this.font = '';
    this.onSize = null;
    if (!compact) {
      canvas.addEventListener?.('pointermove', (e) => { const on = !!this.thumbAt(e); if (on !== this.over) { this.over = on; canvas.style.cursor = on ? 'pointer' : 'default'; } });
      canvas.addEventListener?.('click', (e) => { const d = this.thumbAt(e); if (d && this.ship) { this.focusDeck = d; this.locked = true; this.last = -1e9; this.update(this.ship, performance.now(), this.here); } });
    }
  }

  /** Largest area the drawing may take; the canvas shrinks to what the ship needs. */
  setSize(maxW, maxH, fs) {
    if (maxW === this.maxW && maxH === this.maxH && fs === this.fs) return;
    this.maxW = maxW; this.maxH = maxH; this.fs = fs; this.views = []; this.invalidate();
  }

  invalidate() { this.all = true; this.last = -1e9; }

  /** now in milliseconds, here: room of the player. Returns true when it drew. */
  update(ship, now, here = -1) {
    if (!ship || !ship.plan || !this.maxW) return false;
    const fresh = ship.plan !== this.plan;
    if (!fresh && here === this.here && now - this.last < 190) return false;
    this.last = now; this.ship = ship;
    if (fresh) {
      const m = this.model = analyse(ship.plan), n = m.maxId + 1; this.plan = ship.plan; this.focusDeck = null; this.locked = false; this.views = []; this.all = true; this.focusAt = -1e9;
      if (this.code.length < n) { this.code = new Uint8Array(n); this.sx = new Float32Array(n); this.sy = new Float32Array(n); this.sn = new Uint16Array(n); this.hot = new Int16Array(n); }
      this.code.fill(NOROOM); this.alive = null; this.dead = new Uint16Array(m.decks.length); this.sums = new Int32Array(m.decks.length);
    }
    const m = this.model, { code } = this, { rooms, alive } = ship;
    let dirty = 0;
    for (let i = 0; i < rooms.length; i++) {
      const r = rooms[i], id = r.id;
      if (!(id >= 0 && id <= m.maxId)) continue;
      const c = (openBay(r) ? OPEN - ROOM : pressureClass(r.p) + (r.type === 'corridor' ? 5 : 0)) | (r.fire > 0.01 ? FIRE : 0) | (r.vent ? VENT : 0) | (r.breach > 0 ? LEAK : 0);
      if (code[id] !== c) { code[id] = c; dirty |= m.roomBits[id]; }
    }
    if (ship.planVersion !== this.version || alive !== this.alive) {
      this.version = ship.planVersion; this.alive = alive;
      for (let k = 0; k < m.decks.length; k++) {
        const { list, bit } = m.decks[k]; let dead = 0, hash = 0;
        for (let i = 0; i < list.length; i++) if (!alive[list[i]]) { dead++; hash = (hash * 31 + i + 1) | 0; }
        this.dead[k] = dead; if (hash !== this.sums[k]) { this.sums[k] = hash; dirty |= bit; }
      }
    }
    if (dirty) this.stale = true;
    if (here !== this.here) { if (this.here >= 0) dirty |= m.roomBits[this.here]; if (here >= 0) dirty |= m.roomBits[here]; this.here = here; this.stale = true; }
    if (this.hover !== this.hovered) { if (this.hovered >= 0) dirty |= m.roomBits[this.hovered]; if (this.hover >= 0) dirty |= m.roomBits[this.hover]; this.hovered = this.hover; }
    if (this.compact || m.wide) this.pickDeck(now);
    if (!this.views.length || (this.shown && this.shown !== this.focusDeck) || (this.compact && m.wide && this.at !== here)) this.layout();
    if (!dirty && !this.all) return false;
    this.draw(ship, dirty);
    this.all = false;
    return true;
  }

  /** The deck to show large: the one the player walks on or points at, the one that is hit worst, else the main deck. */
  pickDeck(now) {
    const m = this.model, { code } = this, want = this.here >= 0 ? this.here : this.compact ? -1 : this.hover;
    if (want >= 0 && want <= m.maxId) { if (!this.focusDeck || this.here >= 0 || !(m.roomBits[want] & this.focusDeck.bit)) { this.focusDeck = m.decks[m.roomDeck[want] - 1] || m.main; this.focusAt = now; } return; }
    if (this.locked || !this.stale || (this.focusDeck && now - this.focusAt < 4000)) return;
    this.stale = false;
    let best = m.main, bestScore = 0;
    for (const d of m.decks) {
      let score = this.dead[d.no - 1] * 1.5;
      for (let i = 0; i < d.rooms.length; i++) { const c = code[d.rooms[i]], s = c & 15; if (c !== NOROOM) score += d.share[i] * ((s < 10 && s % 5 > 1 ? 1 : 0) + (c & FIRE ? 2 : 0)); }
      if (d === this.focusDeck) score *= 1.3;
      if (score > bestScore) { bestScore = score; best = d; }
    }
    if (best !== this.focusDeck) { this.focusDeck = best; this.focusAt = now; }
  }

  layout() {
    const m = this.model, dpr = this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const W = this.maxW * dpr, H = this.maxH * dpr, fs = this.fs * dpr, focus = this.focusDeck;
    const side = { side: true, deck: null, u1: m.z1, nu: m.z1 - m.z0 + 1, nv: m.y1 - m.y0 + 1, label: 'Seite' };
    const deckView = (d) => ({ side: false, deck: d, u1: d.z1, x0: d.x0, nu: d.z1 - d.z0 + 1, nv: d.x1 - d.x0 + 1, label: `Deck ${d.no}` });
    this.dash = [2 * dpr, 3 * dpr]; this.font = `500 ${this.fs * 0.82 * dpr}px ${FONT}`; this.all = true; this.shown = null; this.at = this.here;
    const wide = m.x1 - m.x0 + 1, long = side.nu;
    if (this.compact && m.wide) {
      // side view on the left, right of it the deck: whole, or the part around the player
      const gap = Math.round(fs), cs = Math.min((W * 0.3) / long, H / (side.nv * RISE)), left = Math.round(cs * long) + gap, d = deckView(focus);
      const fit = Math.min((W - left) / long, H / wide), c = this.here >= 0 ? Math.max(fit, 5 * dpr) : fit;
      if (this.here >= 0) {
        const nu = Math.min(d.nu, Math.floor((W - left) / c)), nv = Math.min(d.nv, Math.floor(H / c)), clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
        d.u1 = clamp(m.cz[this.here] + nu / 2, d.deck.z0 + nu - 1, d.deck.z1); d.x0 = clamp(m.cx[this.here] - nv / 2, d.deck.x0, d.deck.x1 - nv + 1); d.nu = nu; d.nv = nv;
      }
      const h1 = Math.ceil(this.here >= 0 ? H : wide * c), w1 = this.here >= 0 ? W - left : long * c;
      this.place(side, 0, h1 - Math.round(side.nv * RISE * cs), cs); this.place(d, left + Math.round((w1 - d.nu * c) / 2), Math.round((h1 - d.nv * c) / 2), c);
      this.views = [side, d]; this.shown = focus; this.cell = c; this.setCanvas(Math.ceil(left + w1) + 2, h1 + 2);
      return;
    }
    if (this.compact) {
      // The width of the widest deck is reserved, so the drawing keeps its scale when another deck comes up.
      const across = Math.max(...m.decks.map((d) => d.x1 - d.x0 + 1)), gap = Math.round(fs * 0.55);
      const c = Math.min(W / side.nu, (H - gap) / (side.nv * RISE + across), 16 * dpr), d = deckView(focus);
      this.place(side, 0, 0, c);
      const top = Math.round(side.nv * RISE * c) + gap;
      this.place(d, Math.round((m.z1 - d.u1) * c), top + Math.round(((across - d.nv) * c) / 2), c);
      this.views = [side, d]; this.shown = focus; this.cell = c; this.setCanvas(Math.ceil(side.nu * c) + 2, Math.ceil(top + across * c) + 2);
      return;
    }
    const label = Math.round(fs * 1.35), items = [side, ...m.decks.map(deckView)];
    /** Rows of views from x0 on; the largest cell that fits. */
    const pack = (x0, gx, gy) => {
      const run = (c, put) => {
        let x = x0, y = 0, row = 0, right = x0;
        for (const v of items) {
          const w = Math.max(v.nu * c, fs * 3.4), hgt = v.nv * (v.side ? RISE : 1) * c + label;
          if (x > x0 && x + w > W) { x = x0; y += row + gy; row = 0; }
          if (put) this.place(v, Math.round(x), Math.round(y + label), c);
          x += w + gx; row = Math.max(row, hgt); right = Math.max(right, x - gx);
        }
        return right <= W && y + row <= H ? [right, y + row] : null;
      };
      let lo = 0.5, hi = 30 * dpr;
      for (let i = 0; i < 18; i++) { const c = (lo + hi) / 2; if (run(c)) lo = c; else hi = c; }
      return [lo, run(lo, true) || [W, H]];
    };
    if (m.wide) {
      const big = deckView(focus), c = Math.min((W * 0.58) / long, (H - label) / wide), x = Math.round(long * c + fs * 1.6);
      this.place(big, Math.round((m.z1 - big.u1) * c), label + Math.round((big.x0 - m.x0) * c), c); big.top = label; big.left = 0;
      const [, size] = pack(x, Math.round(fs * 0.9), Math.round(fs * 0.5));
      for (const v of items) v.thumb = true;
      this.views = [big, ...items]; this.shown = focus; this.cell = c;
      this.setCanvas(Math.ceil(size[0]) + 2, Math.ceil(Math.max(size[1], label + wide * c)) + 2);
      return;
    }
    const [c, size] = pack(0, Math.round(fs * 2), Math.round(fs * 0.7));
    this.views = items; this.cell = c; this.setCanvas(Math.ceil(size[0]) + 2, Math.ceil(size[1]) + 2);
  }

  setCanvas(w, hgt) {
    if (this.canvas.width === w && this.canvas.height === hgt) return;
    this.canvas.width = w; this.canvas.height = hgt;
    this.canvas.style.width = `${w / this.dpr}px`; this.canvas.style.height = `${hgt / this.dpr}px`;
    this.onSize?.(w / this.dpr, hgt / this.dpr);
  }

  /** Pixel edges of a view and the cells behind each square: one for a deck, for the side view all across the ship, middle first. */
  place(v, x, y, c) {
    const m = this.model, { nx, ny, exists } = m, { nu, nv } = v, cv = v.side ? c * RISE : c;
    v.x = x; v.y = y; v.c = c; v.top = y;
    v.px = Int16Array.from({ length: nu + 1 }, (_, i) => x + Math.round(i * c));
    v.py = Int16Array.from({ length: nv + 1 }, (_, i) => y + Math.round(i * cv));
    if (v.S?.length === nu * nv) return;
    v.S = new Uint8Array(nu * nv); v.R = new Int16Array(nu * nv);
    const start = v.start = new Int32Array(nu * nv + 1), cells = [], mid = (nx - 1) / 2;
    const across = v.side ? Array.from({ length: nx }, (_, i) => i).sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid)) : null;
    for (let b = 0, k = 0; b < nv; b++) for (let u = 0; u < nu; u++, k++) {
      start[k] = cells.length; const z = nx * ny * (v.u1 - u);
      if (!v.side) { const i = v.x0 + b + nx * v.deck.y + z; if (exists[i]) cells.push(i); } else for (const q of across) { const i = q + nx * (m.y1 - b) + z; if (exists[i]) cells.push(i); }
    }
    start[nu * nv] = cells.length; v.cells = Int32Array.from(cells);
  }

  /** State and room of every square of one view: the worst room behind it gives the colour, the one closest to the middle the name. */
  read(v, ship) {
    const { room } = ship.plan, { alive } = ship, { code } = this, { S, R, start, cells } = v;
    for (let k = 0; k < S.length; k++) {
      const e = start[k + 1]; let i = start[k], s = i < e ? GONE : NONE, id = -1, worst = -1;
      for (; i < e; i++) {
        const c = cells[i];
        if (!alive[c]) continue;
        const r = room[c], q = r >= 0 && code[r] !== NOROOM ? ROOM + (code[r] & 15) : FRAME;
        if (RANK[q] > worst) { worst = RANK[q]; s = q; }
        if (id < 0 && r >= 0) id = r;
      }
      S[k] = s; R[k] = id;
    }
  }

  draw(ship, dirty) {
    const { ctx, dpr, views } = this, fs = this.fs * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const all = this.all || this.compact;
    if (all) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const v of views) {
      if (!all && !v.side && !(v.deck.bit & dirty)) continue;
      const { nu, nv, px, py } = v, pad = fs * (v.thumb ? 0.35 : 0.65);
      if (!all) ctx.clearRect(px[0] - pad, v.top - fs * 1.35, Math.max(px[nu] - px[0], fs * 3) + pad * 2, py[nv] - v.top + fs * 1.35 + pad);
      this.read(v, ship); this.paint(v); this.marks(v);
      if (!this.compact) this.caption(v.label, v.left ?? v.x, v.top - fs * 0.45, 'left', v.thumb && v.deck === this.focusDeck);
    }
    if (!this.compact) return;
    const [side, d] = views;
    if (this.model.wide) this.caption(d.label, 0, side.y - fs * 0.6, 'left');
    else this.caption(d.label, this.canvas.width - 2, (side.py[side.nv] + d.y) / 2 + fs * 0.45, 'right');
  }

  /** Squares as boxes in the colour of their state, then the lines between unequal neighbours. */
  paint(v) {
    const { ctx, batch, dpr } = this, { S, R, nu, nv, px, py } = v, lines = v.c >= 3.4 * dpr;
    for (const b of batch) b.n = 0;
    this.wall.n = this.hull.n = this.tear.n = this.ghost.n = 0;
    for (let b = 0; b < nv; b++) for (let u = 0, k = b * nu; u < nu;) {
      const s = S[k + u]; let e = u + 1;
      while (e < nu && S[k + e] === s) e++;
      if (s > GONE) batch[s].add(px[u], py[b], px[e], py[b + 1]);
      u = e;
    }
    for (let s = FRAME; s < STATES; s++) {
      const { a, n } = batch[s];
      if (!n) continue;
      const c = PRESSURE[(s - ROOM) % 5];
      ctx.fillStyle = s === FRAME ? 'rgba(190,188,180,.2)' : s === OPEN ? BAY : s < ROOM + 5 ? c.color : c.dim;
      ctx.beginPath();
      for (let i = 0; i < n; i += 4) ctx.rect(a[i], a[i + 1], a[i + 2] - a[i], a[i + 3] - a[i + 1]);
      ctx.fill();
    }
    for (let b = 0; b <= nv; b++) for (let u = 0, k = b * nu; u < nu; u++, k++) this.edge(b < nv ? S[k] : NONE, b < nv ? R[k] : -1, b > 0 ? S[k - nu] : NONE, b > 0 ? R[k - nu] : -1, px[u], py[b], px[u + 1], py[b], lines);
    for (let u = 0; u <= nu; u++) for (let b = 0, k = u; b < nv; b++, k += nu) this.edge(u < nu ? S[k] : NONE, u < nu ? R[k] : -1, u > 0 ? S[k - 1] : NONE, u > 0 ? R[k - 1] : -1, px[u], py[b], px[u], py[b + 1], lines);
    const px1 = Math.max(1, Math.round(dpr)), thin = lines ? px1 : 1;
    this.stroke(this.wall, 'rgba(7,10,14,.78)', px1);
    this.stroke(this.ghost, 'rgba(236,231,220,.34)', thin, this.dash);
    this.stroke(this.hull, lines ? 'rgba(236,231,220,.95)' : 'rgba(236,231,220,.6)', thin);
    this.stroke(this.tear, RED, lines ? Math.max(px1, Math.round(1.6 * dpr)) : px1);
  }

  caption(label, x, y, align, on = false) {
    const { ctx } = this;
    ctx.font = this.font; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
    ctx.lineWidth = 3 * this.dpr; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(label, x, y);
    ctx.fillStyle = on ? AMBER : 'rgba(236,231,220,.86)'; ctx.fillText(label, x, y);
  }

  edge(a, ar, b, br, x0, y0, x1, y1, walls) {
    if (a === b && ar === br) return;
    if (a > GONE && b > GONE) { if (walls && ar !== br) this.wall.add(x0, y0, x1, y1); } else if (a > GONE || b > GONE) (a === GONE || b === GONE ? this.tear : this.hull).add(x0, y0, x1, y1); else if (a !== b) this.ghost.add(x0, y0, x1, y1);
  }

  stroke(list, color, width, dash = SOLID) {
    const { a, n } = list;
    if (!n) return;
    const { ctx } = this, o = (width % 2) / 2;
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.setLineDash(dash);
    ctx.beginPath();
    for (let i = 0; i < n; i += 4) { ctx.moveTo(a[i] + o, a[i + 1] + o); ctx.lineTo(a[i + 2] + o, a[i + 3] + o); }
    ctx.stroke(); if (dash !== SOLID) ctx.setLineDash(SOLID);
  }

  /** Fire, venting, leaks, the highlighted room and, next to a wide plan, the deck that is shown large. */
  marks(v) {
    const { ctx, dpr, compact, code, hatch, ember, sx, sy, sn, hot } = this, { S, R, nu, nv, px, py, c } = v;
    let n = 0; hatch.n = ember.n = 0;
    for (let b = 0, k = 0; b < nv; b++) for (let u = 0; u < nu; u++, k++) {
      const id = R[k];
      if (S[k] <= GONE || id < 0) continue;
      const q = code[id];
      if (q === NOROOM || q < FIRE) continue;
      const x = (px[u] + px[u + 1]) >> 1, y = (py[b] + py[b + 1]) >> 1;
      if (q & VENT && !v.thumb) hatch.add(px[u], py[b + 1], px[u + 1], py[b]);
      if (q & FIRE) ember.add(x, y, x, y);
      if (q & FIRE || (q & LEAK && (q & 15) !== OPEN - ROOM)) { if (!sn[id]) { hot[n++] = id; sx[id] = sy[id] = 0; } sx[id] += x; sy[id] += y; sn[id]++; }
    }
    this.stroke(hatch, 'rgba(255,250,238,.85)', Math.max(1, Math.round(dpr)));
    const small = compact || c < 7 * dpr, g = Math.max(this.fs * 0.42 * dpr, Math.min(c * 0.8, this.fs * 0.72 * dpr));
    if (ember.n) {
      const e = Math.max(2, Math.round(c * 0.3)), o = e >> 1, { a } = ember;
      ctx.fillStyle = small ? '#ffe9b8' : 'rgba(255,233,184,.55)'; ctx.beginPath();
      for (let i = 0; i < ember.n; i += 4) ctx.rect(a[i] - o, a[i + 1] - o, e, e);
      ctx.fill();
    }
    for (let i = 0; i < n; i++) {
      const id = hot[i], x = sx[id] / sn[id], y = sy[id] / sn[id]; sn[id] = 0;
      if (compact || v.thumb) continue;
      if (code[id] & FIRE) flame(ctx, x, y, g); else if (c > 5 * dpr) cross(ctx, x, y, g * 0.42, dpr);
    }
    if (v.side && this.model.wide && this.focusDeck) { const b = this.model.y1 - this.focusDeck.y; this.box(px[0] - 1, py[b], px[nu] + 1, py[b + 1]); }
    if (this.here >= 0) this.outline(v, this.here, AMBER);
    if (this.hover >= 0 && this.hover !== this.here && !v.thumb) this.outline(v, this.hover, INK);
  }

  box(x0, y0, x1, y1) {
    const { out } = this; out.n = 0;
    out.add(x0, y0, x1, y0); out.add(x0, y1, x1, y1); out.add(x0, y0, x0, y1); out.add(x1, y0, x1, y1);
    this.stroke(out, AMBER, Math.max(1, Math.round(this.dpr)));
  }

  outline(v, id, color) {
    const { R, nu, nv, px, py } = v, { out, ctx } = this; out.n = 0;
    for (let b = 0, k = 0; b < nv; b++) for (let u = 0; u < nu; u++, k++) {
      if (R[k] !== id) continue;
      if (u === 0 || R[k - 1] !== id) out.add(px[u], py[b], px[u], py[b + 1]);
      if (u === nu - 1 || R[k + 1] !== id) out.add(px[u + 1], py[b], px[u + 1], py[b + 1]);
      if (b === 0 || R[k - nu] !== id) out.add(px[u], py[b], px[u + 1], py[b]);
      if (b === nv - 1 || R[k + nu] !== id) out.add(px[u], py[b + 1], px[u + 1], py[b + 1]);
    }
    ctx.lineCap = 'square';
    this.stroke(out, 'rgba(0,0,0,.8)', Math.round(4 * this.dpr));
    this.stroke(out, color, Math.round(2 * this.dpr));
    ctx.lineCap = 'butt';
  }

  /** Room id under a point in CSS pixels, or -1. Small rooms get a few pixels of tolerance; thumbnails have no rooms to point at. */
  hit(x, y) {
    x *= this.dpr; y *= this.dpr;
    const t = 4 * this.dpr;
    for (let i = 0; i < 5; i++) { const r = this.find(x + (i === 1 ? t : i === 2 ? -t : 0), y + (i === 3 ? t : i === 4 ? -t : 0)); if (r >= 0) return r; }
    return -1;
  }

  find(x, y) {
    for (const v of this.views) {
      const { px, py, nu, nv } = v;
      if (v.thumb || x < px[0] || y < py[0] || x >= px[nu] || y >= py[nv]) continue;
      const u = Math.min(nu - 1, Math.floor(((x - px[0]) / (px[nu] - px[0])) * nu)), b = Math.min(nv - 1, Math.floor(((y - py[0]) / (py[nv] - py[0])) * nv));
      if (v.R[b * nu + u] >= 0) return v.R[b * nu + u];
    }
    return -1;
  }

  /** Deck of the thumbnail under the pointer; on the side view the row counts. */
  thumbAt(e) {
    if (!this.model?.wide) return null;
    const q = this.canvas.getBoundingClientRect(), x = (e.clientX - q.left) * this.dpr, y = (e.clientY - q.top) * this.dpr, m = this.model;
    for (const v of this.views) {
      const { px, py, nu, nv } = v;
      if (!v.thumb || x < px[0] || x >= px[nu] || y >= py[nv] || y < py[0] - (v.side ? 0 : this.fs * this.dpr)) continue;
      if (!v.side) return v.deck;
      let b = 0; while (y >= py[b + 1]) b++;
      return m.decks[m.deckOf[m.y1 - b] - 1] || null;
    }
    return null;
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
  if (!cls.volumes?.length) return;
  let z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const v of cls.volumes) for (const s of v.stations) { z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); y0 = Math.min(y0, s.yB); y1 = Math.max(y1, s.yT); }
  for (const e of cls.engines) z1 = Math.max(z1, e.z + e.r * 1.5);
  for (const t of cls.turrets) if (t.t === 'beam') z0 = Math.min(z0, t.z - 22);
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
      const s = { pdc: 1.2, cannon: 2, rail: 2.6, heavy: 4, beam: 6.4 }[t.t] || 2, d = t.side === 'top' ? 1 : -1, b = at(t.z, d > 0 ? 'yT' : 'yB');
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
