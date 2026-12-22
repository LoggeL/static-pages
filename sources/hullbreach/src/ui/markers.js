import { FONT, INK, AMBER, RED, fitCanvas, metres, speed, reducedMotion } from './dom.js';

/**
 * Everything that moves with the picture: reticle, lead, contacts, compass, tactical sphere, hit direction.
 * Own side: round shapes in off-white. Enemy: angular shapes in red. Every line gets a dark twin underneath,
 * so it stays readable over fire and sunlit armour.
 */
const DARK = 'rgba(0,0,0,.62)';
const RANGE = 10000;           // metres at the rim of the tactical sphere, square root scale
const TILT = 0.52, CT = Math.cos(TILT), ST = Math.sin(TILT);
const DEG = Math.PI / 180;
const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;

export class Markers {
  constructor(canvas) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.w = this.h = 0; this.fs = 15; this.s = 1; this.dpr = 1;
    this.zones = []; this.floor = 0; this.sphere = null; this.compass = { x: 0, y: 0, w: 0 };
    this.used = new Float32Array(4 * 80); this.usedN = 0;
    this.hits = Array.from({ length: 6 }, () => ({ a: 0, s: 0, t: 0 }));
    this.path = []; this.still = reducedMotion();
  }

  resize(w, h, fs, { zones, floor, sphere, compass }) {
    this.w = w; this.h = h; this.fs = fs; this.s = fs / 15;
    this.zones = zones; this.floor = floor; this.sphere = sphere; this.compass = compass;
    this.dpr = fitCanvas(this.canvas, w, h);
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

  text(str, x, y, color, size = 0.87, align = 'center') {
    const { ctx } = this;
    ctx.font = `500 ${this.fs * size}px ${FONT}`; ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(3,5,8,.82)'; ctx.lineWidth = 4 * this.s; ctx.strokeText(str, x, y); ctx.lineJoin = 'miter';
    ctx.fillStyle = color; ctx.fillText(str, x, y);
  }

  /** Reserves a label box; false when it would cover another one or a panel. */
  claim(x0, y0, x1, y1) {
    const u = this.used;
    for (let i = 0; i < this.usedN * 4; i += 4) if (x0 < u[i + 2] && x1 > u[i] && y0 < u[i + 3] && y1 > u[i + 1]) return false;
    for (const z of this.zones) if (x0 < z[2] && x1 > z[0] && y0 < z[3] && y1 > z[1]) return false;
    if (this.usedN < 80) { const i = this.usedN++ * 4; u[i] = x0; u[i + 1] = y0; u[i + 2] = x1; u[i + 3] = y1; }
    return true;
  }

  inZone(x, y) { for (const z of this.zones) if (x > z[0] && x < z[2] && y > z[1] && y < z[3]) return true; return false; }

  draw(view, dt) {
    const { ctx } = this;
    if (!this.w) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    // The view may be measured in another size than the overlay, for example while the window is being resized.
    this.kx = view.width ? this.w / view.width : 1; this.ky = view.height ? this.h / view.height : 1;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt';
    this.usedN = 0; this.time = view.time || 0;
    const ship = view.ship, fight = view.mode === 'ship' || view.mode === 'fighter';
    if (view.mode !== 'walk') {
      if (view.reticle && fight) this.claim(view.reticle.x * this.kx - this.fs * 2.4, view.reticle.y * this.ky - this.fs * 2.4, view.reticle.x * this.kx + this.fs * 2.4, view.reticle.y * this.ky + this.fs * 2.4);
      if (view.mode === 'fighter' && view.reticle) {
        const x = view.reticle.x * this.kx, d = Math.min(this.w * 0.17, 190 * this.s), f = this.fs, y = this.h / 2;
        this.claim(x - d - f * 5.5, y - f, x - d + f * 1.5, y + f * 2); this.claim(x + d - 4, y - f, x + d + f * 10, y + f * 2);
      }
      if (view.target) this.target(view.target, fight);
      this.contacts(view.contacts || [], view);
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
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { ctx.moveTo(x + dx * (R + 5 * s), y + dy * (R + 5 * s)); ctx.lineTo(x + dx * (R + 5 * s + tick), y + dy * (R + 5 * s + tick)); }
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
    if (!hot) ctx.setLineDash([3 * s, 4 * s]);
    this.line(hot ? AMBER : 'rgba(236,231,220,.8)', hot ? 1.8 : 1.3);
    ctx.setLineDash([]);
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
    const r = Math.min(Math.max(15 * s, (t.r || 0) * this.ky * 1.12 + 4), this.h * 0.36), q = Math.min(r * 0.42, 26 * s);
    ctx.beginPath();
    if (foe) {
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { ctx.moveTo(x + a * r, y + b * (r - q)); ctx.lineTo(x + a * r, y + b * r); ctx.lineTo(x + a * (r - q), y + b * r); }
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
        ctx.setLineDash([2 * s, 5 * s]); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(lx - ((lx - x) / d) * g, ly - ((ly - y) / d) * g); this.line('rgba(240,166,60,.75)', 1); ctx.setLineDash([]);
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

  contacts(list, view) {
    const { ctx, s, w, h, fs } = this, cx = w / 2, cy = h / 2;
    const rx = w * 0.3, ry = Math.min(h * 0.27, this.floor - cy - 22 * s);
    // Three passes over the same list: capital ships claim their label space first, then small craft, then missiles.
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < list.length; i++) {
      const c = list[i], foe = c.side !== 0, ship = c.kind === 'capital', fighter = c.kind === 'fighter';
      if ((ship ? 0 : fighter ? 1 : 2) !== pass) continue;
      const x = c.x * this.kx, y = c.y * this.ky;
      if (!c.onScreen) {
        if (foe ? (fighter && c.dist > 2500 && !c.targeted) || (pass === 2 && c.dist > 6000) : !ship) continue;
        this.arrow(c, foe, cx, cy, rx, ry, x, y);
        continue;
      }
      if (c.targeted) continue;
      if (this.inZone(x, y)) continue;
      if (pass === 2) {
        if (!foe) {
          const big = c.kind === 'torpedo'; ctx.beginPath(); ctx.arc(x, y, (big ? 6 : 3) * s, 0, 7); this.line(big ? AMBER : 'rgba(236,231,220,.8)', big ? 1.8 : 1.1);
          if (big && c.eta != null) { ctx.beginPath(); ctx.arc(x, y, 1.6 * s, 0, 7); ctx.fillStyle = AMBER; ctx.fill(); const label = `Torpedo ${Math.max(1, Math.round(c.eta))}\u00a0s`; if (this.claim(x + 8 * s, y - fs * 0.5, x + 8 * s + fs * 6, y + fs * 0.5)) this.text(label, x + 11 * s, y, AMBER, 0.87, 'left'); }
          continue;
        }
        const r = (c.kind === 'torpedo' ? 8 : 6) * s;
        ctx.beginPath(); ctx.moveTo(x, y + r); ctx.lineTo(x - r * 0.9, y - r * 0.7); ctx.lineTo(x + r * 0.9, y - r * 0.7); ctx.closePath();
        ctx.strokeStyle = DARK; ctx.lineWidth = 2.5; ctx.stroke(); ctx.fillStyle = RED; ctx.fill();
        if (c.kind === 'torpedo') { ctx.beginPath(); ctx.moveTo(x - r, y - r * 1.15); ctx.lineTo(x + r, y - r * 1.15); this.line(RED, 1.8); }
        if (c.dist < 5000 && this.claim(x + r, y - fs * 0.5, x + r + fs * 3.6, y + fs * 0.5)) this.text(metres(c.dist), x + r + 5 * s, y, RED, 0.82, 'left');
        continue;
      }
      const r = (ship ? 8.5 : foe ? 5.4 : 4) * s;
      ctx.beginPath(); this.glyph(x, y, r, foe); this.line(foe ? RED : ship ? INK : 'rgba(236,231,220,.8)', ship ? 1.6 : 1.4);
      if (!ship) { this.claim(x - r, y - r, x + r, y + r); continue; }
      const label = `${c.name || ''} ${metres(c.dist)}`.trim();
      ctx.font = `500 ${fs * 0.87}px ${FONT}`;
      const half = ctx.measureText(label).width / 2 + 3;
      for (const oy of [r + fs * 0.75, -r - fs * 0.75]) if (this.claim(x - half, y + oy - fs * 0.5, x + half, y + oy + fs * 0.5)) { this.text(label, x, y + oy, foe ? RED : INK); break; }
    }
  }

  /** Edge marker for a contact outside the picture. x and y only have to lie in the right direction from the centre. */
  arrow(c, foe, cx, cy, rx, ry, x, y) {
    const { ctx, s, fs } = this;
    let dx = x - cx, dy = y - cy; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const k = 1 / Math.hypot(dx / rx, dy / ry), ax = cx + dx * k, ay = cy + dy * k, big = c.kind === 'capital' || c.targeted, r = (big ? 10 : 7) * s;
    const missile = c.kind === 'missile' || c.kind === 'torpedo';
    if (!this.claim(ax - r, ay - r, ax + r, ay + r) && !c.targeted) return;
    ctx.beginPath();
    ctx.moveTo(ax + dx * r * 1.25, ay + dy * r * 1.25);
    ctx.lineTo(ax - dx * r * 0.6 - dy * r * 0.85, ay - dy * r * 0.6 + dx * r * 0.85);
    if (foe) ctx.lineTo(ax - dx * r * 0.1, ay - dy * r * 0.1); else ctx.quadraticCurveTo(ax - dx * r * 1.5, ay - dy * r * 1.5, ax - dx * r * 0.6 + dy * r * 0.85, ay - dy * r * 0.6 - dx * r * 0.85);
    if (foe) ctx.lineTo(ax - dx * r * 0.6 + dy * r * 0.85, ay - dy * r * 0.6 - dx * r * 0.85);
    ctx.closePath();
    if (foe && (missile || c.targeted)) { ctx.strokeStyle = DARK; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = RED; ctx.fill(); } else this.line(foe ? RED : INK, 1.5);
    if (!big && !missile) return;
    const label = big && c.name ? `${c.name} ${metres(c.dist)}` : metres(c.dist);
    ctx.font = `500 ${fs * 0.82}px ${FONT}`;
    const tw = ctx.measureText(label).width, tx = ax - dx * (r + 8 * s + (tw / 2) * Math.abs(dx)), ty = ay - dy * (r + fs * 0.8);
    if (this.claim(tx - tw / 2 - 2, ty - fs * 0.5, tx + tw / 2 + 2, ty + fs * 0.5)) this.text(label, tx, ty, foe ? RED : INK, 0.82);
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
      if (c.kind !== 'capital') continue;
      const b = wrap(Math.atan2(c.rel[0], -c.rel[2]) / DEG), px = x + Math.max(-half, Math.min(half, b * k)), foe = c.side !== 0;
      if (Math.abs(b) > span / 2 && !c.targeted) continue;
      ctx.beginPath();
      if (c.targeted) { ctx.moveTo(px, y + 4 * s); ctx.lineTo(px + 6 * s, y + 13 * s); ctx.lineTo(px - 6 * s, y + 13 * s); ctx.closePath(); ctx.strokeStyle = DARK; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = foe ? RED : INK; ctx.fill(); continue; }
      this.glyph(px, y + 7 * s, 3.6 * s, foe); this.line(foe ? RED : INK, 1.2);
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
    for (let pass = 0; pass < 2; pass++) for (const c of contacts) {
      const m = c.rel, d = Math.hypot(m[0], m[1], m[2]);
      if (d < 1) continue;
      const k = (r * Math.min(1, Math.sqrt(d / RANGE))) / d, X = m[0] * k, Y = m[1] * k, F = -m[2] * k;
      const px = x + X, py = y - (Y * CT + F * ST), fy = y - F * ST, foe = c.side !== 0, big = c.kind === 'capital';
      if (pass === 0) { if (big || c.kind === 'fighter') { ctx.beginPath(); ctx.moveTo(px, fy); ctx.lineTo(px, py); ctx.strokeStyle = foe ? 'rgba(255,106,85,.55)' : 'rgba(236,231,220,.42)'; ctx.lineWidth = 1; ctx.stroke(); } continue; }
      if (big) {
        ctx.beginPath(); this.glyph(px, py, 4.4 * s, foe); ctx.fillStyle = foe ? RED : INK;
        if (foe) ctx.fill(); else { ctx.fillStyle = '#0a0d11'; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 1.5; ctx.stroke(); }
        if (c.targeted) { ctx.beginPath(); ctx.arc(px, py, 8 * s, 0, 7); ctx.strokeStyle = foe ? RED : INK; ctx.lineWidth = 1.2; ctx.stroke(); }
      } else if (c.kind === 'fighter') {
        ctx.beginPath(); this.glyph(px, py, 2.3 * s, foe); ctx.fillStyle = foe ? RED : 'rgba(236,231,220,.85)'; ctx.fill();
      } else if (foe) { ctx.beginPath(); ctx.moveTo(px - 2.6 * s, py - 2.6 * s); ctx.lineTo(px + 2.6 * s, py + 2.6 * s); ctx.moveTo(px + 2.6 * s, py - 2.6 * s); ctx.lineTo(px - 2.6 * s, py + 2.6 * s); ctx.strokeStyle = RED; ctx.lineWidth = 1.5; ctx.stroke(); }
    }
    ctx.beginPath(); ctx.moveTo(x, y - 6 * s); ctx.lineTo(x + 3.4 * s, y + 4 * s); ctx.lineTo(x - 3.4 * s, y + 4 * s); ctx.closePath(); ctx.fillStyle = AMBER; ctx.fill();
    ctx.strokeStyle = DARK; ctx.lineWidth = 1; ctx.stroke();
    this.text('10 km', x + r * 0.72, y + r * 0.96, 'rgba(236,231,220,.8)', 0.76, 'left');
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
