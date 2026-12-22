import { FONT, INK, AMBER, RED, fitCanvas, metres, speed, reducedMotion } from './dom.js';

/**
 * Everything that moves with the picture: reticle, lead, contacts, compass, tactical sphere, hit direction.
 * Own side: round shapes in off-white. Enemy: angular shapes in red. Stations carry a second outline, captured ships the
 * shape of their former owner inside, freighters a bar. Amber marks places the mission is about. Every line gets a dark twin
 * underneath, so it stays readable over fire and sunlit armour.
 *
 * Contacts: { id, kind: 'capital' | 'fighter' | 'missile' | 'torpedo' | 'mine' | 'point', side, name, dist, x, y, onScreen, targeted, rel,
 *   eta, station, captured, cargo }
 */
const DARK = 'rgba(0,0,0,.62)';
const RANGE = 10000;           // metres at the rim of the tactical sphere, square root scale
const TILT = 0.52, CT = Math.cos(TILT), ST = Math.sin(TILT);
const DEG = Math.PI / 180;
const DIRS4 = [1, 0, -1, 0, 0, 1, 0, -1], CORNERS = [-1, -1, 1, -1, 1, 1, -1, 1];
const LABEL_AGE = 0.2;         // seconds a distance stays on screen before it is written anew
const BOXES = 190, SLIDE = [0, 0.16, -0.16, 0.32, -0.32];
const SOFT = 'rgba(236,231,220,.8)';
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export class Markers {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.w = this.h = 0; this.fs = 15; this.s = 1; this.dpr = 1;
    this.zones = []; this.floor = 0; this.sphere = null; this.compass = { x: 0, y: 0, w: 0 };
    this.used = new Float32Array(4 * BOXES); this.usedN = 0; this.order = []; this.rank = []; this.recs = new Map(); this.fonts = new Map(); this.fontNow = ''; this.dash = [3, 4]; this.none = [];
    this.hits = Array.from({ length: 6 }, () => ({ a: 0, s: 0, t: 0 }));
    this.path = []; this.still = reducedMotion();
  }

  resize(w, h, fs, { zones, floor, sphere, compass }) {
    const same = this.w === w && this.h === h && this.fs === fs; this.w = w; this.h = h; this.fs = fs; this.s = fs / 15;
    this.zones = zones; this.floor = floor; this.sphere = sphere; this.compass = compass;
    this.dpr = fitCanvas(this.canvas, w, h); if (same) return;   // only a panel grew or went, the labels stay as they are
    this.fonts.clear(); this.recs.clear(); this.dash = [3 * this.s, 4 * this.s];
  }

  damage(angle, strength) {
    let slot = this.hits[0];
    for (const q of this.hits) { if (q.t > 0 && Math.abs(Math.atan2(Math.sin(q.a - angle), Math.cos(q.a - angle))) < 0.3) { slot = q; break; } if (q.t < slot.t) slot = q; }
    slot.a = angle; slot.s = Math.min(1, Math.max(slot.t > 0 ? slot.s : 0, strength ?? 0.5)); slot.t = 1.5;
  }

  clear() {
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    for (const q of this.hits) q.t = 0;
  }

  /** Strokes the current path twice: dark below, colour above. */
  line(color, width) {
    const { ctx } = this;
    ctx.strokeStyle = DARK; ctx.lineWidth = width + 2.2; ctx.stroke();
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
  }

  font(size) {
    let f = this.fonts.get(size); if (!f) this.fonts.set(size, f = `500 ${this.fs * size}px ${FONT}`);
    if (f !== this.fontNow) this.ctx.font = this.fontNow = f;
  }

  text(str, x, y, color, size = 0.87, align = 'center') {
    const { ctx } = this;
    this.font(size); ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(3,5,8,.82)'; ctx.lineWidth = 4 * this.s; ctx.strokeText(str, x, y); ctx.lineJoin = 'miter';
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }

  /** Reserves a label box; false when it would cover another one or a panel. */
  claim(x0, y0, x1, y1) {
    const u = this.used;
    for (let i = 0; i < this.usedN * 4; i += 4) if (x0 < u[i + 2] && x1 > u[i] && y0 < u[i + 3] && y1 > u[i + 1]) return false;
    for (const z of this.zones) if (x0 < z[2] && x1 > z[0] && y0 < z[3] && y1 > z[1]) return false;
    this.block(x0, y0, x1, y1); return true;
  }

  /** Marks a box as taken without asking. */
  block(x0, y0, x1, y1) { if (this.usedN < BOXES) { const u = this.used, i = this.usedN++ * 4; u[i] = x0; u[i + 1] = y0; u[i + 2] = x1; u[i + 3] = y1; } }

  inZone(x, y) { for (const z of this.zones) if (x > z[0] && x < z[2] && y > z[1] && y < z[3]) return true; return false; }

  draw(view, dt) {
    const { ctx } = this;
    if (!this.w) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // The view may be measured in another size than the overlay, for example while the window is being resized.
    this.kx = view.width ? this.w / view.width : 1; this.ky = view.height ? this.h / view.height : 1;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt'; this.fontNow = '';
    this.usedN = 0; this.time = view.time || 0;
    const ship = view.ship, fight = view.mode === 'ship' || view.mode === 'fighter';
    if (view.mode !== 'walk') {
      if (view.reticle && fight) this.claim(view.reticle.x * this.kx - this.fs * 2.4, view.reticle.y * this.ky - this.fs * 2.4, view.reticle.x * this.kx + this.fs * 2.4, view.reticle.y * this.ky + this.fs * 2.4);
      if (view.mode === 'fighter' && view.reticle) {
        const x = view.reticle.x * this.kx, d = Math.min(this.w * 0.17, 190 * this.s), f = this.fs, y = this.h / 2;
        this.claim(x - d - f * 5.5, y - f, x - d + f * 1.5, y + f * 2); this.claim(x + d - 4, y - f, x + d + f * 10, y + f * 2);
      }
      if (view.target) this.target(view.target, fight);
      this.contacts(view.contacts || [], dt);
      if (ship && view.mode !== 'spectate') this.heading(ship.heading || 0, view.contacts || []);
      if (this.sphere) this.tactical(view.contacts || []);
    }
    if (fight && view.reticle) {
      if (view.mode === 'fighter') this.flight(view);
      this.reticle(view.reticle, view);
    } else if (view.mode === 'walk') {
      ctx.beginPath(); ctx.arc(this.w / 2, this.h / 2, 2 * this.s, 0, 7); ctx.fillStyle = INK; ctx.fill(); ctx.strokeStyle = DARK; ctx.lineWidth = 1; ctx.stroke();
    }
    this.hurt(dt);
  }

  reticle(r, view) {
    const { ctx, s } = this, x = r.x * this.kx, y = r.y * this.ky;
    let sel = null;
    for (const w of view.weapons || []) if (w.selected) sel = w;
    // spread: below 1 it is an angle in radians, otherwise pixels
    const sp = r.spread > 0 ? (r.spread < 1 ? r.spread * this.h * 0.96 : r.spread * this.ky) : 0;
    const R = Math.min(70 * s, Math.max(12 * s, sp)), tick = 13 * s;
    ctx.beginPath();
    for (let i = 0; i < 8; i += 2) { const dx = DIRS4[i], dy = DIRS4[i + 1]; ctx.moveTo(x + dx * (R + 5 * s), y + dy * (R + 5 * s)); ctx.lineTo(x + dx * (R + 5 * s + tick), y + dy * (R + 5 * s + tick)); }
    if (r.blocked) {
      this.line('rgba(236,231,220,.6)', 1.4);
      const q = R * 0.7071;
      ctx.beginPath(); ctx.arc(x, y, R, 0, 7); ctx.moveTo(x - q, y - q); ctx.lineTo(x + q, y + q); ctx.moveTo(x + q, y - q); ctx.lineTo(x - q, y + q);
      this.line('rgba(236,231,220,.75)', 1.4);
      this.text('Schussfeld verdeckt', x, y + R + 34 * s, INK, 0.82);
      return;
    }
    const hot = r.inRange;
    this.line(hot ? AMBER : 'rgba(236,231,220,.85)', hot ? 1.8 : 1.4);
    ctx.beginPath(); ctx.arc(x, y, R, 0, 7);
    if (!hot) ctx.setLineDash(this.dash);
    this.line(hot ? AMBER : 'rgba(236,231,220,.8)', hot ? 1.8 : 1.3);
    ctx.setLineDash(this.none);
    if (hot) { ctx.beginPath(); ctx.arc(x, y, 2.2 * s, 0, 7); ctx.fillStyle = AMBER; ctx.fill(); ctx.strokeStyle = DARK; ctx.lineWidth = 1; ctx.stroke(); }
    if (sel && sel.ready < 0.995) {
      const a0 = Math.PI * 0.8, a1 = Math.PI * 1.2;
      ctx.beginPath(); ctx.arc(x, y, R + 24 * s, a0, a1); this.line('rgba(236,231,220,.35)', 2);
      ctx.beginPath(); ctx.arc(x, y, R + 24 * s, a0, a0 + (a1 - a0) * Math.max(0, sel.ready)); this.line(INK, 2);
    }
  }

  /** Speed left, range right of the reticle, as in a cockpit. */
  flight(view) {
    const { s, h } = this, c = view.craft || view.ship, x = view.reticle.x * this.kx, y = h / 2, dx = Math.min(this.w * 0.17, 190 * s), t = view.target;
    if (!c) return;
    const { ctx } = this;
    this.text(speed(c.speed), x - dx, y, INK, 1.35, 'right');
    this.text('Fahrt', x - dx, y + this.fs * 1.25, 'rgba(236,231,220,.8)', 0.82, 'right');
    const th = Math.max(-1, Math.min(1, c.throttle || 0)), bx = x - dx + 12 * s, bh = 46 * s;
    ctx.beginPath(); ctx.moveTo(bx, y - bh); ctx.lineTo(bx, y + bh); ctx.moveTo(bx, y); ctx.lineTo(bx + 6 * s, y); this.line('rgba(236,231,220,.6)', 1);
    ctx.fillStyle = AMBER; ctx.fillRect(bx + 1, th > 0 ? y - bh * th : y, 4 * s, bh * Math.abs(th));
    if (t) {
      this.text(metres(t.dist), x + dx, y, INK, 1.35, 'left');
      this.text(`${t.closing >= 0 ? 'nähert sich' : 'entfernt sich'} ${speed(Math.abs(t.closing))}`, x + dx, y + this.fs * 1.25, 'rgba(236,231,220,.8)', 0.82, 'left');
    }
  }

  target(t, fight) {
    const { ctx, s } = this;
    if (!t.onScreen) return;
    const x = t.x * this.kx, y = t.y * this.ky, foe = t.side !== 0, color = foe ? RED : INK;
    const r = Math.min(Math.max(15 * s, (t.r || 0) * this.ky * 1.12 + 4), this.h * 0.36), q = Math.min(r * 0.42, 26 * s); if (this.inZone(x, y)) return;   // behind a panel
    ctx.beginPath();
    if (foe) {
      for (let i = 0; i < 8; i += 2) { const a = CORNERS[i], b = CORNERS[i + 1]; if (this.inZone(x + a * r, y + b * r)) continue; ctx.moveTo(x + a * r, y + b * (r - q)); ctx.lineTo(x + a * r, y + b * r); ctx.lineTo(x + a * (r - q), y + b * r); }
    } else for (let i = 0; i < 4; i++) { const m = Math.PI / 4 + (i * Math.PI) / 2; ctx.moveTo(x + Math.cos(m - 0.42) * r, y + Math.sin(m - 0.42) * r); ctx.arc(x, y, r, m - 0.42, m + 0.42); }
    this.line(color, 1.8);
    const ty = y - r - this.fs * 0.75, up = ty > this.fs * 5;
    this.claim(x - r, y - r, x + r, y + r);
    this.text(metres(t.dist), x, up ? ty : y + r + this.fs * 0.8, color, 1);
    if (fight && t.lock > 0.01) {
      const ly = y + r + (up ? 7 * s : this.fs * 1.7), lw = r * 2;
      if (t.lock < 1) {
        ctx.beginPath(); ctx.moveTo(x - r, ly); ctx.lineTo(x + r, ly); this.line('rgba(236,231,220,.4)', 2);
        ctx.beginPath(); ctx.moveTo(x - r, ly); ctx.lineTo(x - r + lw * t.lock, ly); this.line(AMBER, 2);
      } else { this.text('Aufgeschaltet', x, ly + this.fs * 0.55, AMBER, 0.87); this.claim(x - this.fs * 3, ly, x + this.fs * 3, ly + this.fs * 1.2); }
    }
    if (fight && t.open) { const oy = y + r + this.fs * (up ? 0.95 : 2.1) + (t.lock > 0.01 ? this.fs * 1.2 : 0); this.text('Schild offen', x, oy, AMBER, 1); this.claim(x - this.fs * 3, oy - this.fs * 0.5, x + this.fs * 3, oy + this.fs * 0.5); }
    const l = t.lead;
    if (fight && l && l.visible) {
      const lx = l.x * this.kx, ly = l.y * this.ky, d = Math.hypot(lx - x, ly - y), g = 9 * s;
      if (d > g + 4) {
        ctx.setLineDash(this.dash); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(lx - ((lx - x) / d) * g, ly - ((ly - y) / d) * g); this.line('rgba(240,166,60,.75)', 1); ctx.setLineDash(this.none);
      }
      ctx.beginPath(); ctx.arc(lx, ly, g, 0, 7);
      ctx.moveTo(lx - g - 5 * s, ly); ctx.lineTo(lx - g, ly); ctx.moveTo(lx + g, ly); ctx.lineTo(lx + g + 5 * s, ly);
      ctx.moveTo(lx, ly - g - 5 * s); ctx.lineTo(lx, ly - g); ctx.moveTo(lx, ly + g); ctx.lineTo(lx, ly + g + 5 * s);
      this.line(AMBER, 1.7);
      ctx.beginPath(); ctx.arc(lx, ly, 1.7 * s, 0, 7); ctx.fillStyle = AMBER; ctx.fill();
    }
  }

  glyph(x, y, r, foe) {
    const { ctx } = this;
    if (foe) { ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); } else { ctx.moveTo(x + r * 0.86, y); ctx.arc(x, y, r * 0.86, 0, 7); }
  }

  /** Symbol of a capital ship or station around a point, as a path. */
  symbol(c, x, y, r, foe) {
    const { ctx } = this;
    if (c.station) { this.glyph(x, y, r * 1.45, foe); this.glyph(x, y, r * 0.72, foe); return; }
    this.glyph(x, y, r, foe);
    if (c.captured) this.glyph(x, y, r * 0.46, !foe);
    if (c.cargo) { const k = foe ? 0.5 : 0.62; ctx.moveTo(x - r * k, y); ctx.lineTo(x + r * k, y); }
  }

  /** Two open brackets: a place, not a body. */
  bracket(x, y, r) {
    const { ctx } = this, k = r * 0.5;
    ctx.moveTo(x - k, y - r); ctx.lineTo(x - r, y); ctx.lineTo(x - k, y + r); ctx.moveTo(x + k, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x + k, y + r);
  }

  /** What is remembered about a contact between frames: its text, where the label sat, how visible it is. */
  rec(c) {
    let q = this.recs.get(c.id);
    if (!q) { if (this.recs.size > 260) this.recs.clear(); this.recs.set(c.id, q = { slot: 0, a: 0, t: -9, long: '', short: '', wl: 0, ws: 0, name: null }); }
    const t = this.now;
    if (t - q.t > LABEL_AGE || t < q.t || q.name !== c.name) {
      q.t = t + (c.id % 7) * 0.012; q.name = c.name; const d = metres(c.dist), long = c.name ? `${c.name} ${d}` : d; this.font(0.87);
      if (long.length !== q.long.length || !q.wl) q.wl = this.ctx.measureText(long).width / 2 + 3; q.long = long;
      const short = c.name || d; if (short !== q.short) { q.short = short; q.ws = this.ctx.measureText(short).width / 2 + 3; }
    }
    return q;
  }

  /** Free place for a label next to a symbol: below, above, right, left. The place it had last is asked first. */
  place(q, half, x, y, r) {
    const { fs, s } = this, hh = fs * 0.5;
    for (let k = -1; k < 4; k++) {
      const i = k < 0 ? q.slot : k; if (k === q.slot) continue;
      const lx = i < 2 ? x : i === 2 ? x + r + 5 * s + half : x - r - 5 * s - half, ly = i === 0 ? y + r + fs * 0.75 : i === 1 ? y - r - fs * 0.75 : y;
      if (this.claim(lx - half, ly - hh, lx + half, ly + hh)) { q.slot = i; this.lx = lx; this.ly = ly; return true; }
    }
    return false;
  }

  contacts(list, dt) {
    const { ctx, s, w, h, fs, order, rank } = this, cx = w / 2, cy = h / 2, n = list.length;
    const rx = w * 0.3, ry = Math.min(h * 0.27, this.floor - cy - 22 * s), fade = Math.min(1, dt * 7);
    this.now = (this.now || 0) + dt;
    // Who may speak first: target, places, enemy ships by distance, own ships, then mines, small craft and missiles.
    let big = 0, m1 = 1e9, m2 = 1e9, m3 = 1e9; order.length = n;
    for (let i = 0; i < n; i++) {
      const c = list[i], k = c.kind, foe = c.side !== 0;
      rank[i] = k === 'capital' ? (c.targeted ? 0 : foe ? c.dist : c.dist + (c.station ? 2e3 : c.cargo ? 5e3 : 9e3)) : k === 'point' ? 1 : c.dist + (k === 'mine' ? 1e5 : k === 'fighter' ? 2e5 : 3e5);
      if ((k === 'capital' || k === 'point') && c.onScreen) { big++; const x = c.x * this.kx, y = c.y * this.ky, r = (c.station ? 12 : 8) * s; this.block(x - r, y - r, x + r, y + r); }
      // only the three nearest hostile missiles carry a distance
      if (k === 'missile' && foe && c.onScreen) { const d = c.dist; if (d < m1) { m3 = m2; m2 = m1; m1 = d; } else if (d < m2) { m3 = m2; m2 = d; } else if (d < m3) m3 = d; }
      let j = i; while (j > 0 && rank[order[j - 1]] > rank[i]) { order[j] = order[j - 1]; j--; } order[j] = i;
    }
    for (let o = 0; o < n; o++) {
      const c = list[order[o]], foe = c.side !== 0, { kind } = c, ship = kind === 'capital', fighter = kind === 'fighter', spot = kind === 'point', mine = kind === 'mine', x = c.x * this.kx, y = c.y * this.ky;
      if (!c.onScreen) {
        if (mine || (foe && !spot ? (fighter && c.dist > 2500 && !c.targeted) || (!ship && !fighter && c.dist > 6000) : !ship && !spot)) continue;
        this.arrow(c, foe, cx, cy, rx, ry, x, y);
        continue;
      }
      if (c.targeted || this.inZone(x, y)) continue;
      if (ship || spot) {
        const r = (spot ? 11 : 8.5) * s, color = spot ? AMBER : foe ? RED : INK, q = this.rec(c);
        ctx.beginPath(); if (spot) this.bracket(x, y, r); else this.symbol(c, x, y, r, foe); this.line(color, 1.6);
        const R = c.station ? r * 1.5 : r, brief = !foe && !spot && big > 8;
        let str = null; if (!brief && this.place(q, q.wl, x, y, R)) str = q.long; else if (this.place(q, q.ws, x, y, R)) str = q.short;
        if (!str) { q.a = 0; continue; }
        if ((q.a += (1 - q.a) * fade) > 0.97) q.a = 1; ctx.globalAlpha = q.a; this.text(str, this.lx, this.ly, color); ctx.globalAlpha = 1;
        continue;
      }
      if (mine) {
        if (c.dist > 5000) continue; const r = 3 * s, k = r * 2.1;
        ctx.beginPath(); ctx.moveTo(x - k, y); ctx.lineTo(x + k, y); ctx.moveTo(x, y - k); ctx.lineTo(x, y + k); ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 7); this.line(foe ? RED : SOFT, 1.3);
        if (foe && c.dist < 1500) { const q = this.rec(c); if (this.place(q, q.wl, x, y, k)) this.text(q.long, this.lx, this.ly, RED); }
        continue;
      }
      if (fighter) { const r = (foe ? 5.4 : 4) * s; ctx.beginPath(); this.glyph(x, y, r, foe); this.line(foe ? RED : SOFT, 1.4); this.block(x - r, y - r, x + r, y + r); continue; }
      const tor = kind === 'torpedo';
      if (!foe) {
        ctx.beginPath(); ctx.arc(x, y, (tor ? 6 : 3) * s, 0, 7); this.line(tor ? AMBER : SOFT, tor ? 1.8 : 1.1);
        if (tor && c.eta != null) { ctx.beginPath(); ctx.arc(x, y, 1.6 * s, 0, 7); ctx.fillStyle = AMBER; ctx.fill(); if (this.claim(x + 8 * s, y - fs * 0.5, x + 8 * s + fs * 6, y + fs * 0.5)) this.text(`Torpedo ${Math.max(1, Math.round(c.eta))}\u00a0s`, x + 11 * s, y, AMBER, 0.87, 'left'); }
        continue;
      }
      const r = (tor ? 8 : 6) * s;
      ctx.beginPath(); ctx.moveTo(x, y + r); ctx.lineTo(x - r * 0.9, y - r * 0.7); ctx.lineTo(x + r * 0.9, y - r * 0.7); ctx.closePath();
      ctx.strokeStyle = DARK; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = RED; ctx.fill();
      if (tor) { ctx.beginPath(); ctx.moveTo(x - r, y - r * 1.15); ctx.lineTo(x + r, y - r * 1.15); this.line(RED, 1.8); }
      if (c.dist < 5000 && (tor || c.dist <= m3) && this.claim(x + r, y - fs * 0.5, x + r + fs * 3.6, y + fs * 0.5)) this.text(metres(c.dist), x + r + 5 * s, y, RED, 0.82, 'left');
    }
  }

  /** Edge marker for a contact outside the picture. x and y only have to lie in the right direction from the centre. */
  arrow(c, foe, cx, cy, rx, ry, x, y) {
    const { ctx, s, fs } = this, spot = c.kind === 'point', missile = c.kind === 'missile' || c.kind === 'torpedo', big = c.kind === 'capital' || spot || c.targeted, r = (big ? 10 : 7) * s, at = Math.atan2(y - cy, x - cx);
    // big ones slide a little along the rim before they give up their place
    let dx = 0, dy = 0, ax = 0, ay = 0, free = false;
    for (let i = 0; i < (big ? 5 : 1) && !free; i++) { const g = at + SLIDE[i]; dx = Math.cos(g); dy = Math.sin(g); const k = 1 / Math.hypot(dx / rx, dy / ry); ax = cx + dx * k; ay = cy + dy * k; free = this.claim(ax - r, ay - r, ax + r, ay + r); }
    if (!free && !c.targeted) return;
    const color = spot ? AMBER : foe ? RED : INK, edge = foe || spot;
    ctx.beginPath();
    ctx.moveTo(ax + dx * r * 1.25, ay + dy * r * 1.25);
    ctx.lineTo(ax - dx * r * 0.6 - dy * r * 0.85, ay - dy * r * 0.6 + dx * r * 0.85);
    if (edge) { ctx.lineTo(ax - dx * r * 0.1, ay - dy * r * 0.1); ctx.lineTo(ax - dx * r * 0.6 + dy * r * 0.85, ay - dy * r * 0.6 - dx * r * 0.85); } else ctx.quadraticCurveTo(ax - dx * r * 1.5, ay - dy * r * 1.5, ax - dx * r * 0.6 + dy * r * 0.85, ay - dy * r * 0.6 - dx * r * 0.85);
    ctx.closePath();
    if (foe && !spot && (missile || c.targeted)) { ctx.strokeStyle = DARK; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = RED; ctx.fill(); } else this.line(color, 1.5);
    if (!big && !missile) return;
    const q = this.rec(c), label = missile || (big && (foe || spot || c.targeted)) ? q.long : q.short, tw = label === q.long ? q.wl * 2 : q.ws * 2;
    const tx = ax - dx * (r + 8 * s + (tw / 2) * Math.abs(dx)), ty = ay - dy * (r + fs * 0.8);
    if (this.claim(tx - tw / 2, ty - fs * 0.5, tx + tw / 2, ty + fs * 0.5)) this.text(label, tx, ty, color, 0.82);
  }

  heading(deg, contacts) {
    const { ctx, fs, s } = this, { x, y, w } = this.compass, span = 100, k = w / span, half = w / 2;
    ctx.beginPath();
    ctx.moveTo(x - half, y); ctx.lineTo(x + half, y);
    const first = Math.ceil((deg - span / 2) / 5) * 5;
    for (let a = first; a <= deg + span / 2; a += 5) { const px = x + (a - deg) * k; ctx.moveTo(px, y); ctx.lineTo(px, y - (a % 15 === 0 ? 8 : 4) * s); }
    this.line('rgba(236,231,220,.85)', 1);
    for (let a = Math.ceil((deg - span / 2) / 15) * 15; a <= deg + span / 2; a += 15) {
      const px = x + (a - deg) * k;
      if (Math.abs(px - x) > half - fs) continue;
      this.text(`${String(((a % 360) + 360) % 360).padStart(3, '0')}°`, px, y - 8 * s - fs * 0.62, INK, 0.87);
    }
    for (const c of contacts) {
      const spot = c.kind === 'point';
      if (c.kind !== 'capital' && !spot) continue;
      const b = wrap(Math.atan2(c.rel[0], -c.rel[2]) / DEG), px = x + Math.max(-half, Math.min(half, b * k)), foe = c.side !== 0;
      if (Math.abs(b) > span / 2 && !c.targeted && !spot) continue;
      ctx.beginPath();
      if (c.targeted) { ctx.moveTo(px, y + 4 * s); ctx.lineTo(px + 6 * s, y + 13 * s); ctx.lineTo(px - 6 * s, y + 13 * s); ctx.closePath(); ctx.strokeStyle = DARK; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = foe ? RED : INK; ctx.fill(); continue; }
      if (spot) this.bracket(px, y + 8 * s, 4.4 * s); else this.glyph(px, y + 7 * s, 3.6 * s, foe);
      this.line(spot ? AMBER : foe ? RED : INK, spot ? 1.6 : 1.2);
    }
    ctx.beginPath(); ctx.moveTo(x, y - 5 * s); ctx.lineTo(x, y + 13 * s); this.line(AMBER, 2);
  }

  /** Three-dimensional surroundings in the ship frame, seen from behind and above. Stems show height over the ship's own plane. */
  tactical(contacts) {
    const { ctx, s, fs } = this, { x, y, r } = this.sphere;
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fillStyle = 'rgba(4,6,9,.42)'; ctx.fill();
    this.line('rgba(236,231,220,.6)', 1);
    ctx.beginPath(); ctx.ellipse(x, y, r, r * ST, 0, 0, 7);
    ctx.moveTo(x + r / 2, y); ctx.ellipse(x, y, r / 2, (r / 2) * ST, 0, 0, 7);
    ctx.moveTo(x, y); ctx.lineTo(x, y - r * ST);
    ctx.moveTo(x - r, y); ctx.lineTo(x + r, y);
    ctx.strokeStyle = 'rgba(236,231,220,.34)'; ctx.lineWidth = 1; ctx.stroke();
    // stems first, one path per side
    for (let side = 0; side < 2; side++) {
      ctx.beginPath();
      for (let i = 0; i < contacts.length; i++) { const c = contacts[i]; if ((c.side !== 0) !== !!side || (c.kind !== 'capital' && c.kind !== 'fighter') || !this.onSphere(c, x, y, r)) continue; ctx.moveTo(this.px, this.fy); ctx.lineTo(this.px, this.py); }
      ctx.strokeStyle = side ? 'rgba(255,106,85,.55)' : 'rgba(236,231,220,.42)'; ctx.lineWidth = 1; ctx.stroke();
    }
    for (let side = 0; side < 2; side++) {
      const foe = !!side, color = foe ? RED : INK;
      ctx.beginPath(); for (let i = 0; i < contacts.length; i++) { const c = contacts[i]; if ((c.side !== 0) === foe && c.kind === 'fighter' && this.onSphere(c, x, y, r)) this.glyph(this.px, this.py, 2.3 * s, foe); }
      ctx.fillStyle = foe ? RED : 'rgba(236,231,220,.85)'; ctx.fill();
      ctx.beginPath(); for (let i = 0; i < contacts.length; i++) {
        const c = contacts[i], q = 2.6 * s, X = c.kind === 'missile' || c.kind === 'torpedo'; if ((c.side !== 0) !== foe || !(X ? foe : c.kind === 'mine') || !this.onSphere(c, x, y, r)) continue; const { px, py } = this;
        if (X) { ctx.moveTo(px - q, py - q); ctx.lineTo(px + q, py + q); ctx.moveTo(px + q, py - q); ctx.lineTo(px - q, py + q); } else { ctx.moveTo(px - q, py); ctx.lineTo(px + q, py); ctx.moveTo(px, py - q); ctx.lineTo(px, py + q); }
      }
      ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.beginPath(); for (let i = 0; i < contacts.length; i++) { const c = contacts[i]; if ((c.side !== 0) === foe && c.kind === 'capital' && this.onSphere(c, x, y, r)) this.glyph(this.px, this.py, (c.station ? 6 : 4.4) * s, foe); }
      ctx.fillStyle = foe ? RED : '#0a0d11'; ctx.fill(); if (!foe) { ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    for (let i = 0; i < contacts.length; i++) {
      const c = contacts[i], spot = c.kind === 'point'; if (!(spot || c.targeted || c.station) || !this.onSphere(c, x, y, r)) continue; const { px, py } = this, foe = c.side !== 0;
      if (c.station && !spot) { ctx.beginPath(); this.glyph(px, py, 2.4 * s, foe); ctx.fillStyle = foe ? '#0a0d11' : INK; ctx.fill(); }
      if (spot) { ctx.beginPath(); this.bracket(px, py, 5.5 * s); ctx.strokeStyle = AMBER; ctx.lineWidth = 1.5; ctx.stroke(); }
      if (c.targeted) { ctx.beginPath(); ctx.arc(px, py, (c.station ? 10 : 8) * s, 0, 7); ctx.strokeStyle = foe ? RED : INK; ctx.lineWidth = 1.2; ctx.stroke(); }
    }
    ctx.beginPath(); ctx.moveTo(x, y - 6 * s); ctx.lineTo(x + 3.4 * s, y + 4 * s); ctx.lineTo(x - 3.4 * s, y + 4 * s); ctx.closePath(); ctx.fillStyle = AMBER; ctx.fill();
    ctx.strokeStyle = DARK; ctx.lineWidth = 1; ctx.stroke();
    this.text('10 km', x + r * 0.72, y + r * 0.96, 'rgba(236,231,220,.8)', 0.76, 'left');
  }

  /** Place of a contact on the sphere: px, py and the foot of its stem fy. Distances on a square root scale. */
  onSphere(c, x, y, r) {
    const m = c.rel, d = Math.hypot(m[0], m[1], m[2]); if (d < 1) return false;
    const k = (r * Math.min(1, Math.sqrt(d / RANGE))) / d, F = -m[2] * k; this.px = x + m[0] * k; this.py = y - (m[1] * k * CT + F * ST); this.fy = y - F * ST; return true;
  }

  hurt(dt) {
    const { ctx, s, w, h } = this, r = Math.min(w, h) * 0.2;
    for (const q of this.hits) {
      if (q.t <= 0) continue;
      q.t -= dt;
      const a = Math.min(1, Math.max(0, q.t / 0.9)), m = q.a - Math.PI / 2, half = 0.2 + q.s * 0.22;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      const thick = (5 + 9 * q.s) * s;
      ctx.beginPath(); ctx.arc(w / 2, h / 2, r, m - half, m + half); ctx.arc(w / 2, h / 2, r + thick, m + half * 0.86, m - half * 0.86, true); ctx.closePath();
      ctx.strokeStyle = DARK; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = RED; ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}
