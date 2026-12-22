import * as THREE from 'three';
import { h, text, flag, show, pct, metres, clock, fitCanvas, FONT, INK, AMBER, RED } from './dom.js';
import { CSS as SHARED, OrderBar, Plot, shieldIcon } from './fleet.js';
import { WEAPONS } from '../sim/weapons.js';
import { Strokes } from '../render/strokes.js';
import { Outlines } from './zones.js';

const CSS = `
.hb-rts { position: absolute; inset: 0; animation: hb-rts-in .35s ease-out; touch-action: none; }
@keyframes hb-rts-in { from { opacity: 0; } }
.hb-rts::before { content: ""; position: absolute; inset: 0 0 auto; height: 11em; background: linear-gradient(to bottom, rgba(4,6,9,.66), transparent); pointer-events: none; }
.hb-rts canvas { position: absolute; inset: 0; cursor: default; } .hb-rts.is-armed canvas { cursor: crosshair; } .hb-rts.is-turning canvas { cursor: grabbing; }
.hb-rts-head { position: absolute; left: var(--edge); top: 1.1em; width: 27em; pointer-events: none; text-shadow: 0 0 .5em rgba(3,5,8,.9); }
.hb-rts-head h2 { font-size: 1.9em; line-height: 1.1; } .hb-rts-time { display: flex; gap: 1em; margin: .15em 0 .5em; color: var(--soft); white-space: nowrap; } .hb-rts-time .is-slow { color: var(--amber); } .hb-rts-time .is-foe { color: var(--red); }
.hb-rts-log li { line-height: 1.4; color: var(--soft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .hb-rts-log li:last-child { color: var(--ink); } .hb-rts-log li.is-crit { color: var(--red); } .hb-rts-log li.is-warn { color: var(--amber); }
.hb-rts-help { position: absolute; right: var(--edge); top: 1.3em; display: grid; grid-template-columns: auto auto; gap: .12em .9em; color: var(--soft); pointer-events: none; text-shadow: 0 0 .5em rgba(3,5,8,.9); } .hb-rts-help b { color: var(--ink); text-align: right; font-weight: inherit; }
.hb-rts-foot { position: absolute; inset: auto 0 0; padding: 2.6em var(--edge) 1.1em; background: linear-gradient(to top, rgba(4,6,9,.9) 40%, transparent); pointer-events: none; }
.hb-rts-foot .hb-btn, .hb-rts-card { pointer-events: auto; }
.hb-rts-cards { display: flex; gap: .5em; margin-bottom: .75em; overflow-x: auto; scrollbar-width: none; } .hb-rts-cards::-webkit-scrollbar { display: none; }
.hb-rts-card { flex: 0 1 15.5em; min-width: min-content; display: grid; grid-template-columns: auto minmax(min-content, 1fr) auto auto; column-gap: .5em; align-items: center; padding: .34em .6em .38em; border-top: 2px solid rgba(236,231,220,.3); background: rgba(8,11,14,.78); text-align: left; }
.hb-rts-card:hover, .hb-rts-card.is-hot { background: rgba(40,43,45,.88); } .hb-rts-card span { white-space: nowrap; }
/* the second line never makes a card wider; the class gives way before the order, the name never */
.hb-rts-line { grid-column: 1 / -1; display: flex; justify-content: space-between; gap: .6em; width: 0; min-width: 100%; line-height: 1.3; color: var(--soft); } .hb-rts-line > * { font-size: .92em; font-style: normal; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .hb-rts-line em { flex: 0 1 auto; } .hb-rts-line small { flex: 0 9 auto; }
 .hb-rts-card .is-low { color: var(--red); }
.hb-rts-card[aria-pressed=true] { border-color: var(--amber); color: var(--amber); } .hb-rts-card[aria-pressed=true] .hb-rts-line { color: inherit; } .hb-rts-card[aria-pressed=true] kbd { border-color: var(--amber); }
.hb-rts-card.is-foe { border-color: var(--red); margin-left: 1em; } .hb-rts-card.is-foe b { color: var(--red); }
@media (max-width: 1100px) { .hb-rts-help { display: none; } .hb-rts-card small { display: none; } }
@media (max-height: 470px) { .hb-rts-head h2 { font-size: 1.4em; } .hb-rts-head { top: .5em; } .hb-rts-foot { padding: 1.6em var(--edge) .6em; } .hb-rts-cards { margin-bottom: .45em; } .hb-rts-log li:nth-last-child(n+3) { display: none; } .hb-rts-card { padding: .2em .45em; min-width: 6.6em; grid-template-columns: minmax(min-content, 1fr) auto auto; column-gap: .35em; } .hb-rts-card > :first-child, .hb-rts-cards.is-full .hb-rts-hull:not(.is-low) { display: none; } .hb-rts-card.is-foe { margin-left: .3em; } }`;

const col = (s) => new THREE.Color(s), CI = col(INK), CA = col(AMBER), CR = col(RED), GUNS = ['heavy', 'cannon', 'rail', 'beam'], NAMES = 16, HALF = Math.PI / 2, near = (x, y) => x.rank - y.rank;
const V = () => new THREE.Vector3(), a = V(), b = V(), foot = V(), low = V(), vp = new THREE.Matrix4(), clampN = (v, x, y) => (v < x ? x : v > y ? y : v);

/** Interface of the command view: rings and order lines in the scene, bars and names on a canvas above it, the ships and buttons at the bottom. src/features/rts.js decides what a click means. */
export class RtsView extends Plot {
  constructor(rts) {
    super(); this.rts = rts; const { game } = rts, { ui } = game, { cmd } = rts; ui.addStyle('fleet', SHARED); ui.addStyle('rts', CSS); this.canvas = h('canvas', { 'aria-label': 'Schlachtfeld' }); this.ctx = this.canvas.getContext('2d');
    this.time = h('span'); this.slow = h('span', { class: 'is-slow' }); this.foes = h('span', { class: 'is-foe' }); this.log = h('ul', { class: 'hb-rts-log', role: 'status' }); this.cards = h('div', { class: 'hb-rts-cards' }); this.foeCard = this.card(true);
    this.orderBar = new OrderBar(cmd, { keys: { all: 'C', free: 'T' }, other: ['M', 'Taktikkarte', () => cmd.swap('map')], back: ['I', 'Zurück', () => rts.close()] });
    const help = [['Rechtsklick', 'Befehl'], ['mit Umschalt', 'danach'], ['Rechts ziehen', 'drehen'], ['W A S D, Rand', 'bewegen'], ['Mausrad', 'Abstand'], ['Leertaste', 'hinfliegen']];
    this.foot = h('div', { class: 'hb-rts-foot' }, this.cards, this.orderBar.node); this.node = h('div', { class: 'hb-rts', role: 'dialog', 'aria-label': 'Kommandosicht' }, this.canvas, h('div', { class: 'hb-rts-head' }, h('h2', null, 'Kommandosicht'), h('p', { class: 'hb-rts-time' }, this.time, this.foes, this.slow), this.log), h('div', { class: 'hb-rts-help' }, help.flatMap(([k, t]) => [h('b', null, k), h('span', null, t)])), this.foot);
    ui.stage.append(this.node); show(this.node, false); this.node.addEventListener('mousedown', (e) => e.preventDefault()); this.node.addEventListener('contextmenu', (e) => e.preventDefault());
    this.w = this.hh = 1; this.pool = []; this.hits = []; this.hitN = 0; this.mouse = { x: 0, y: 0, on: false, over: false, shift: false }; this.drag = null; this.hover = this.listed = this.shownFoe = null; this.edgeV = { x: 0, y: 0 }; this.o = { x: 0, y: 0, z: 0 }; this.listT = 0;
    this.strokes = game.strokes = new Strokes(game.scene); this.zones = new Outlines(); this.pointer(); if (typeof ResizeObserver === 'function') new ResizeObserver(() => { this.dirty = true; }).observe(this.node);
  }

  open() { show(this.node, true); this.layout(); this.listT = 0; this.drag = this.hover = this.listed = this.shownFoe = null; this.mouse.on = false; this.lists(); }
  close() { show(this.node, false); this.drag = null; }
  warm(on) { if (!on) { this.strokes.hide(); return; } const p = this.rts.game.player.pos; this.strokes.begin(); this.strokes.circle(p, 200, CI, .1); this.strokes.line(p, a.copy(p).setY(p.y + 100), CI, .1); this.strokes.end(800, 450, 40, 1); }

  layout() {
    const r = this.node.getBoundingClientRect(); if (!r.width) return; this.dirty = false; this.left = r.left; this.top = r.top; this.w = Math.round(r.width); this.hh = Math.round(r.height); this.dpr = fitCanvas(this.canvas, this.w, this.hh); this.fonts(parseFloat(getComputedStyle(this.node).fontSize), FONT); this.floor = this.hh;
  }

  // --- pointer --------------------------------------------------------------------------------------------------
  pointer() {
    const el = this.canvas, m = this.mouse, { rts } = this, at = (e) => { m.x = e.clientX - this.left; m.y = e.clientY - this.top; m.shift = e.shiftKey; };
    const inside = () => { const d = this.drag, x0 = Math.min(d.x, m.x), x1 = Math.max(d.x, m.x), y0 = Math.min(d.y, m.y), y1 = Math.max(d.y, m.y), l = []; for (let i = 0; i < this.hitN; i++) { const q = this.hits[i]; if (q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1) l.push(q.s); } return l; };
    this.node.addEventListener('pointermove', (e) => { at(e); m.on = true; m.over = e.target === el; }); this.node.addEventListener('pointerleave', () => { if (!this.drag) m.on = m.over = false; });
    el.addEventListener('pointerdown', (e) => {
      at(e); m.on = m.over = true; if (this.drag) return; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
      const touch = e.pointerType === 'touch', d = this.drag = { x: m.x, y: m.y, px: m.x, py: m.y, b: touch && rts.cmd.sel.size ? 2 : e.button, touch, moved: false, lift: false }, o = rts.pick(m.x, m.y), G = rts.ghost;
      if (d.b === 2 && e.shiftKey && !o && !rts.cmd.armed) { const p = rts.spot(m.x, m.y); if (p) { d.lift = true; G.base.copy(p); G.lift = 0; } }   // up and down from here
    });
    el.addEventListener('pointermove', (e) => {
      at(e); const d = this.drag, G = rts.ghost; if (!d) return; if (!d.moved && Math.hypot(m.x - d.x, m.y - d.y) < 5) return; d.moved = true; const dx = m.x - d.px, dy = m.y - d.py; d.px = m.x; d.py = m.y;
      if (d.lift) { G.lift = clampN((d.y - m.y) * rts.eye.distanceTo(G.base) * .85 / this.hh, -4000, 4000); if (Math.abs(G.lift) < 8) G.lift = 0; } else if (d.b === 1 || d.b === 2) rts.turn(-dx * .0055, dy * .0045);
    });
    const up = (e) => {
      at(e); const d = this.drag, G = rts.ghost; if (!d || e.type === 'pointercancel') { this.drag = null; G.lift = 0; return; }
      if (d.lift) { b.copy(G.base); b.y += G.lift; this.drag = null; G.lift = 0; rts.order(null, b, true); return; }
      if (d.moved) { if (d.b === 0) rts.cmd.box(inside(), e.shiftKey); this.drag = null; return; } this.drag = null; const o = rts.pick(m.x, m.y);
      if (d.b === 0 || (d.touch && rts.cmd.fleet.includes(o))) { const now = performance.now(), two = !!o && now - (this.clickT || 0) < 340 && this.clickO === o; this.clickT = two ? 0 : now; this.clickO = o; rts.select(o, e.shiftKey, two); } else if (d.b === 2) rts.order(o, o ? null : rts.spot(m.x, m.y), e.shiftKey);
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('wheel', (e) => { e.preventDefault(); at(e); rts.zoom(Math.exp(clampN(e.deltaY, -120, 120) * .0021), m.x, m.y); }, { passive: false });
  }
  /** Pushing the pointer against the rim moves the camera. */
  edge() { const e = this.edgeV, m = this.mouse, z = 7; e.x = e.y = 0; if (!m.on || this.drag || !this.rts.isOpen) return e; if (m.x < z) e.x = -1; else if (m.x > this.w - z) e.x = 1; if (m.y < z) e.y = -1; else if (m.y > this.hh - 3) e.y = 1; return e; }

  // --- ships and buttons ----------------------------------------------------------------------------------------
  card(foe) {
    const { cmd } = this.rts, icon = shieldIcon(), n = h('kbd'), name = h('b'), kind = h('small'), hull = h('span', { class: 'hb-rts-hull' }), order = h('em'), r = { n, name, kind, hull, order, icon, s: null };
    r.node = h('button', { class: `hb-rts-card${foe ? ' is-foe' : ''}`, type: 'button', onclick: (e) => { if (foe) this.rts.order(r.s, null, e.shiftKey); else if (e.detail > 1) { cmd.sel.clear(); cmd.sel.add(r.s); this.rts.jump(); } else cmd.pick(r.s, e.shiftKey); }, onpointerenter: () => { this.listed = r.s; }, onpointerleave: () => { if (this.listed === r.s) this.listed = null; } }, foe ? h('span') : n, h('span', null, name), icon.el, hull, h('span', { class: 'hb-rts-line' }, order, kind)); return r;
  }
  fill(r, s, line) { r.s = s; text(r.name, s.name); text(r.kind, s.cls.kind); r.icon.set(s.shield); const u = s.health(); text(r.hull, pct(u)); flag(r.hull, 'is-low', u < .4); text(r.order, line); flag(r.node, 'is-hot', this.hover === s); show(r.node, true); }
  /** An enemy to keep an eye on: ring and card. */
  note(o) { this.shownFoe = o; this.listT = 0; }

  lists() {
    const { cmd, game } = this.rts, { world: W } = game; let i = 0, f = 0; if (!this.foeCard.node.isConnected) this.cards.append(this.foeCard.node);
    for (const s of cmd.fleet) { const r = this.pool[i] ||= this.card(false); i++; if (!r.node.isConnected) this.cards.insertBefore(r.node, this.foeCard.node); const q = s.captain.orders.length; text(r.n, String(cmd.number(s))); this.fill(r, s, cmd.orderText(s) + (q ? ` (+${q})` : '')); const on = cmd.sel.has(s); if (r.on !== on) { r.on = on; r.node.setAttribute('aria-pressed', String(on)); } }
    for (; i < this.pool.length; i++) show(this.pool[i].node, false); for (const s of W.ships) if (s.side && !s.dead && !s.away && !s.noncombat) f++;
    const x = this.shownFoe; if (x && !x.dead && x.side) { let D = 1e9; for (const s of cmd.fleet) D = Math.min(D, s.pos.distanceTo(x.pos)); this.fill(this.foeCard, x, `${metres(D)}${x.target?.name && !x.target.dead ? `, greift ${x.target.name} an` : ''}`); } else { this.shownFoe = null; show(this.foeCard.node, false); }
    flag(this.cards, 'is-full', cmd.fleet.length + (this.shownFoe ? 1 : 0) > 6); text(this.time, clock(W.time)); text(this.foes, `${f} Gegner`); show(this.slow, cmd.speed < 1); text(this.slow, cmd.speed ? 'Zeitlupe' : 'Pause'); this.orderBar.update(); flag(this.node, 'is-armed', !!cmd.armed); this.floor = this.hh - this.foot.offsetHeight + this.fs * 2;
  }
  say(t, level) { const l = this.log; l.append(h('li', { class: level === 'crit' ? 'is-crit' : level === 'warn' ? 'is-warn' : null }, t)); while (l.children.length > 4) l.firstChild.remove(); }
  forget() { this.log.replaceChildren(); }

  // --- in the scene ---------------------------------------------------------------------------------------------
  /** Middle of the ring: just under the keel. */
  under(s, out) { return out.set(s.pos.x, s.pos.y - s.body.half.y * .9 - 3, s.pos.z); }

  field(W) {
    const { rts, strokes: S, drag: D, mouse: m } = this, { cmd, game, cam, ghost: G } = rts, t = W.time; S.begin();
    for (const s of cmd.sel) {
      if (s.dead) continue; this.under(s, foot); S.circle(foot, s.radius * 1.06, CA, .95); this.way(s, S, t);
      if (cmd.sel.size <= 4) { let R = 0; for (const g of GUNS) if (s.groups.includes(g)) R = Math.max(R, WEAPONS[g].range); if (R) S.circle(this.under(s, foot), R, CI, .2, .5); }
    }
    const o = this.hover || this.listed, f = this.shownFoe; if (o && !o.dead && !cmd.sel.has(o)) S.circle(this.under(o, foot), o.radius * 1.06, o.side ? CR : CI, .6); if (f && f !== o && !f.dead) S.circle(this.under(f, foot), f.radius * 1.06, CR, .45);
    this.zones.draw(S, W, cmd.fleet, cam);
    const M = cmd.mark; if (M?.t > 0) { if (M.target) S.circle(this.under(M.target, foot), M.target.radius * (1.1 + M.t * .5), M.hostile ? CR : CA, M.t); else if (M.pos) S.circle(M.pos, 34 + 120 * M.t, CA, M.t); }
    // where the ships would go: always a faint ring, with shift the way there, with the button held the height
    G.on = false; const lift = !!D?.lift; if (cmd.sel.size && !cmd.armed && (lift || (m.over && !this.hover && !D?.moved && D?.b !== 0))) {
      const p = lift ? G.base : rts.spot(m.x, m.y); if (p) {
        G.on = true; G.pos.copy(p); if (lift) G.pos.y += G.lift; const r = Math.max(34, cam.d * .018), strong = lift || m.shift; S.circle(G.pos, r, CA, strong ? .9 : .38); if (G.lift) { S.circle(G.base, r * .6, CA, .35); S.line(G.base, G.pos, CA, .8); } if (strong) S.line(cmd.middle(a), G.pos, CA, .4, .5);
      }
    }
    S.end(this.w, this.hh, Math.max(12, cam.d * .026), game.env.exposure, 1.5);
  }

  /** The order of a ship and what comes after it. */
  way(s, S, t) {
    const k = s.captain; a.copy(this.under(s, foot)); for (let i = -1; i < k.orders.length; i++) {
      const o = i < 0 ? k.order : k.orders[i], T = o.target, to = T && !T.dead ? this.under(T, b) : o.pos; if (!to || (i < 0 && (o.type === 'hold' || (o.type === 'move' && k.arrived)))) continue; const c = T?.side ? CR : o.type === 'move' ? CA : CI, now = i < 0;
      S.line(a, to, c, now ? .75 : .45, .62, now ? -t * 1.6 : 0); if (T) S.circle(to, T.radius * 1.12, c, .7, .7, t * .4); else { S.circle(to, 34, CA, .7); if (Math.abs(to.y - a.y) > 60) S.line(to, low.copy(to).setY(a.y), CA, .3); } a.copy(to);
    }
  }

  // --- on the canvas --------------------------------------------------------------------------------------------
  proj(p, o) { const e = vp.elements, { x, y, z } = p, w = e[3] * x + e[7] * y + e[11] * z + e[15], k = 1 / (Math.abs(w) || 1e-6); o.x = ((e[0] * x + e[4] * y + e[8] * z + e[12]) * k * .5 + .5) * this.w; o.y = (.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) * k * .5) * this.hh; o.z = w; return o; }

  draw(dt) {
    if (this.dirty) this.layout(); const { rts, ctx: c, mouse: m } = this, { cmd, game } = rts, { world: W, camera: C } = game; if ((this.listT -= dt) <= 0) { this.listT = .2; this.lists(); } if (cmd.mark?.t > 0) cmd.mark.t -= dt * 1.5; flag(this.node, 'is-turning', !!this.drag?.moved && this.drag.b !== 0 && !this.drag.lift);
    vp.multiplyMatrices(C.projectionMatrix, C.matrixWorldInverse); this.hover = m.over && !this.drag?.moved ? rts.pick(m.x, m.y) : null; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.hh); c.textBaseline = 'middle'; c.textAlign = 'left'; this.fontNow = ''; this.boxN = 0;
    this.minor(c, game.H); this.ships(c, W, C); this.forces(c); this.frame(c); this.hint(c);
  }

  /** Craft and missiles are dots, mission points small open squares. */
  minor(c, H) {
    const s = Math.max(2, this.fs * .15); for (let side = 0; side < 2; side++) { c.fillStyle = side ? RED : 'rgba(236,231,220,.75)'; for (const q of H.contacts) if (!!q.side === !!side && q.onScreen && (q.kind === 'fighter' || q.kind === 'torpedo' || q.kind === 'missile' || q.kind === 'mine')) { const r = q.kind === 'fighter' ? s : s * .8; c.fillRect(q.x - r / 2, q.y - r / 2, r, r); } }
    c.strokeStyle = AMBER; c.lineWidth = 1.5; for (const q of H.contacts) if (q.kind === 'point' && q.onScreen) { const r = this.fs * .42; c.strokeRect(q.x - r, q.y - r, r * 2, r * 2); this.text(c, q.name, q.x + r + 6, q.y, this.Fs, AMBER); }
  }

  ships(c, W, C) {
    const f = this.hh / (2 * Math.tan(C.fov * Math.PI / 360)), { fs, hits } = this, { cmd } = this.rts; let n = 0, named = 0;
    for (const s of W.ships) { if (s.dead || s.away) continue; this.proj(s.pos, this.o); const q = hits[n] ||= { s: null, x: 0, y: 0, z: 0, r: 0, rank: 0 }; n++; q.s = s; q.x = this.o.x; q.y = this.o.y; q.z = this.o.z; q.r = s.radius * f / Math.max(1, Math.abs(q.z)); q.rank = (cmd.sel.has(s) ? 0 : s === this.hover ? 1 : 2) * 1e6 + Math.abs(q.z); }
    hits.length = this.hitN = n; hits.sort(near);
    for (const q of hits) {
      const { s } = q, foe = !!s.side, on = cmd.sel.has(s), hot = s === this.hover || s === this.listed, ink = foe ? RED : on ? AMBER : INK; if (q.z <= 0 || q.x < 0 || q.x > this.w || q.y < 0 || q.y > this.floor) { this.rim(c, q, ink, on); q.x = -1e5; continue; }
      if (q.r < fs * 1.5) this.symbol(c, s, q.x, q.y, fs * .36, ink); const w = clampN(q.r * .9, fs * 2, fs * 4.4), top = q.y - clampN(q.r * (s.fixed ? .8 : .42), fs * .8, this.hh * .3) - fs * .75; if (top < 4) continue;
      // hull bar with the shield sides in front of it
      const x0 = q.x - w / 2, u = s.health(); this.sides(c, s.shield, x0 - fs * .62, top, fs * .3, ink); c.fillStyle = 'rgba(3,5,8,.62)'; c.fillRect(x0 - 1, top - 2.5, w + 2, 5); c.fillStyle = u < .4 && !foe ? RED : ink; c.fillRect(x0, top - 1.5, w * u, 3);
      if (!on && !hot && named >= NAMES) continue; const t = foe || s.fixed ? s.name : `${cmd.number(s)}  ${s.name}`, wide = this.width(c, this.Fs, t), y = top - fs * .72, x = q.x - wide / 2; if (!on && !hot && !this.freeAt(x - 4, y - fs * .5, x + wide + 4, top + 4)) continue; this.block(x - 4, y - fs * .5, x + wide + 4, top + 4); this.text(c, t, x, y, this.Fs, ink); named++;
    }
  }

  /** Far away a ship is only a sign: own round, enemies pointed, stations square. */
  symbol(c, s, x, y, r, ink) { const k = r * 1.25; c.beginPath(); if (s.fixed) c.rect(x - r, y - r, r * 2, r * 2); else if (s.side) { c.moveTo(x, y - k); c.lineTo(x + k, y); c.lineTo(x, y + k); c.lineTo(x - k, y); c.closePath(); } else c.arc(x, y, r, 0, 6.2832); c.lineWidth = 3.4; c.strokeStyle = 'rgba(3,5,8,.6)'; c.stroke(); c.lineWidth = 1.6; c.strokeStyle = ink; c.stroke(); }

  /** Bow up, stern down, port left, starboard right; a side that is gone is missing. */
  sides(c, S, x, y, r, ink) {
    if (!S?.cap) return; c.strokeStyle = ink; c.lineWidth = 1.7;
    for (let i = 0; i < 4; i++) { if (S.down[i] > 0) continue; c.globalAlpha = .25 + .75 * Math.min(1, S.q[i]); const k = i === 0 ? -HALF : i === 1 ? HALF : i === 2 ? Math.PI : 0; c.beginPath(); c.arc(x, y, r, k - .55, k + .55); c.stroke(); } c.globalAlpha = 1;
  }

  /** Names of the forces of nature, where there is room. */
  forces(c) { const { fs, o } = this; for (const q of this.zones.names) { this.proj(q.pos, o); if (o.z <= 0 || o.y > this.floor || o.y < fs * 2) continue; const w = this.width(c, this.Fs, q.text), x = o.x - w / 2, y = o.y - fs * .2; if (x < 4 || x + w > this.w - 4 || !this.freeAt(x - 4, y - fs * .6, x + w + 4, y + fs * .6)) continue; this.block(x - 4, y - fs * .6, x + w + 4, y + fs * .6); this.text(c, q.text, x, y, this.Fs, q.hot ? AMBER : 'rgba(236,231,220,.72)'); } }

  /** Ships outside the picture: an arrow on the rim. */
  rim(c, q, ink, on) {
    const { fs } = this, pad = fs * 1.1, cx = this.w / 2, cy = this.floor / 2; let x = q.x - cx, y = q.y - cy; if (q.z <= 0) { x = -x; y = -y; } const k = Math.min((cx - pad) / Math.max(1e-3, Math.abs(x)), (cy - pad) / Math.max(1e-3, Math.abs(y))), l = Math.hypot(x, y) || 1, X = cx + x * k, Y = cy + y * k, u = x / l * fs * .5, v = y / l * fs * .5;
    c.globalAlpha = on ? 1 : .7; c.fillStyle = ink; c.beginPath(); c.moveTo(X + u, Y + v); c.lineTo(X - u * .5 - v * .75, Y - v * .5 + u * .75); c.lineTo(X - u * .5 + v * .75, Y - v * .5 - u * .75); c.closePath(); c.fill(); c.globalAlpha = 1;
  }

  frame(c) { const d = this.drag, m = this.mouse; if (!d?.moved || d.b !== 0) return; const x = Math.min(d.x, m.x), y = Math.min(d.y, m.y), w = Math.abs(d.x - m.x), k = Math.abs(d.y - m.y); c.fillStyle = 'rgba(240,166,60,.08)'; c.fillRect(x, y, w, k); c.strokeStyle = AMBER; c.lineWidth = 1; c.strokeRect(x + .5, y + .5, w, k); }

  /** What a click would do, next to the pointer. */
  hint(c) {
    const m = this.mouse, d = this.drag, { fs } = this; if (!m.over || (d?.moved && !d.lift)) return; const t = this.rts.tip(this.hover, m.x, m.y, m.shift || !!d?.lift); if (!t[0] && !t[1]) return; const w = Math.max(this.width(c, this.F, t[0]), this.width(c, this.Fs, t[1])), x = Math.min(m.x + 18, this.w - w - 8); let y = Math.min(m.y + 20, this.hh - fs * 3);
    if (t[0]) { this.text(c, t[0], x, y, this.F, t[2] || this.hover?.side ? RED : this.rts.cmd.armed ? AMBER : INK); y += fs * 1.2; } if (t[1]) this.text(c, t[1], x, y, this.Fs, 'rgba(236,231,220,.78)');
  }
}
