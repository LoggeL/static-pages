import { h, text, flag, show, num, style, metres, INK, AMBER, RED } from './dom.js';
import { DeckPlan, analyse } from './deckplan.js';

const key = (k) => h('kbd', null, k), NB = '\u00a0';
export const css = `
.hb-board { position: absolute; right: var(--edge); top: 12.6em; width: 21em; isolation: isolate; }
.hb-board::before { content: ""; position: absolute; inset: -1.2em -2em -1.4em -3em; z-index: -1; background: radial-gradient(ellipse 74% 72% at 62% 48%, rgba(4,6,9,.7), rgba(4,6,9,.54) 55%, transparent); }
.hb-board h2 > span { overflow: hidden; text-overflow: ellipsis; }
.hb-board.is-own h2 strong { color: var(--red); }
.hb-board-plan { position: relative; margin: .5em 0 .45em; }
.hb-board-plan canvas { display: block; }
.hb-squads { position: absolute; left: 0; top: 0; pointer-events: none; }
.hb-board-figs { display: flex; justify-content: space-between; gap: 1em; line-height: 1.5; white-space: nowrap; }
.hb-board-figs span { color: var(--soft); margin-right: .5em; }
.hb-board .hb-gauge > span:first-child { flex-basis: auto; white-space: nowrap; }
.hb-board-say { margin-top: .2em; line-height: 1.38; text-wrap: pretty; }
.hb-board-say kbd { margin-right: .45em; }
.hb-dc-acts { display: flex; flex-wrap: wrap; gap: .45em; margin-top: .5em; }
.hb-dc-acts .hb-btn { white-space: nowrap; font-size: .92em; }
.hb-dc-acts .hb-btn[disabled] { opacity: .45; pointer-events: none; }
.hb-dc-in li { display: flex; align-items: center; justify-content: space-between; gap: .8em; padding: .25em 0; border-bottom: 1px solid var(--line); }
.hb-dc-in li div { display: flex; flex-direction: column; min-width: 0; line-height: 1.3; }
.hb-dc-in li div span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hb-dc-in .hb-btn { white-space: nowrap; font-size: .92em; }
.hb-dc-in h3 strong { color: var(--red); }
.hb-reticle-walk { position: absolute; left: 50%; top: 50%; width: 1.5em; height: 1.5em; margin: -.75em 0 0 -.75em; }
.hb-reticle-walk i { position: absolute; background: var(--ink); box-shadow: 0 0 2px rgba(0,0,0,.9); }
.hb-reticle-walk i:nth-child(1), .hb-reticle-walk i:nth-child(2) { width: 1px; height: .4em; left: 50%; } .hb-reticle-walk i:nth-child(1) { top: 0; } .hb-reticle-walk i:nth-child(2) { bottom: 0; }
.hb-reticle-walk i:nth-child(3), .hb-reticle-walk i:nth-child(4) { height: 1px; width: .4em; top: 50%; } .hb-reticle-walk i:nth-child(3) { left: 0; } .hb-reticle-walk i:nth-child(4) { right: 0; }
.hb-reticle-walk b { position: absolute; left: 2.2em; top: 1.5em; white-space: nowrap; font-weight: 400; }
.hb-reticle-walk.is-hit i { background: var(--amber); }
.hb-hud.has-panel .hb-hints { visibility: hidden; }
[data-mode=walk] .hb-board { top: 1.1em; }
@media (max-width: 1100px) { [data-mode=walk] .hb-bottom { gap: 1.4em; } [data-mode=walk] .hb-right { min-width: 0; flex: 0 0 auto; } [data-mode=walk] .hb-hints { width: auto; padding-left: 0; } [data-mode=walk] .hb-hints li > span { flex-basis: auto; min-width: 5em; } }
@media (max-width: 1100px), (max-height: 640px) { .hb-board { width: 19em; } }
@media (max-width: 900px), (max-height: 470px) { .hb-board { width: 17em; top: 8.7em; } .hb-board-plan { display: none; } .hb-board-say { line-height: 1.3; margin-top: 0; } .hb-board-figs { line-height: 1.35; font-size: .88em; gap: .6em; } .hb-board .hb-gauge, .hb-board-more { display: none; } .hb-hud.has-panel .hb-weapons h2 { visibility: hidden; } .hb-dc-in li small { display: none; } .hb-dc-acts { flex-wrap: nowrap; gap: .35em; } .hb-dc-acts .hb-btn { padding-inline: .55em; } }
`;

/** Cell of every room that lies closest to its middle: that is where symbols go. */
const spots = new WeakMap();
function anchors(cls) {
  let m = spots.get(cls); if (m) return m; m = cls.rooms.map((r) => { let best = r.cells[0], bd = 1e9; for (const c of r.cells) { const p = cls.centre(c), k = Math.hypot(p[0] - r.centre[0], (p[1] - r.centre[1]) * 2, p[2] - r.centre[2]); if (k < bd) { bd = k; best = c; } } return cls.xyz(best); }); spots.set(cls, m); return m;
}

/** Squads and taken rooms, drawn on a canvas of their own above a DeckPlan. The player's side is round and white, the other one square and red. */
export class SquadLayer {
  constructor(plan) { this.plan = plan; this.canvas = h('canvas', { class: 'hb-squads', 'aria-hidden': 'true' }); this.ctx = this.canvas.getContext('2d'); this.t = 0; this.blank = true; plan.canvas.after(this.canvas); }

  /** Outline of a bolted room. */
  frame(v, id, dpr) {
    const { ctx } = this, { R, nu, nv, px, py } = v; ctx.beginPath(); for (let b = 0, k = 0; b < nv; b++) for (let u = 0; u < nu; u++, k++) {
      if (R[k] !== id) continue; const x = px[u], X = px[u + 1], y = py[b], Y = py[b + 1]; if (u === 0 || R[k - 1] !== id) { ctx.moveTo(x, y); ctx.lineTo(x, Y); } if (u === nu - 1 || R[k + 1] !== id) { ctx.moveTo(X, y); ctx.lineTo(X, Y); } if (b === 0 || R[k - nu] !== id) { ctx.moveTo(x, y); ctx.lineTo(X, y); } if (b === nv - 1 || R[k + nu] !== id) { ctx.moveTo(x, Y); ctx.lineTo(X, Y); }
    }
    ctx.lineCap = 'square'; ctx.lineWidth = Math.round(4 * dpr); ctx.strokeStyle = 'rgba(0,0,0,.8)'; ctx.stroke(); ctx.lineWidth = Math.round(2 * dpr); ctx.strokeStyle = INK; ctx.stroke(); ctx.lineCap = 'butt';
  }

  update(ship, A, me, now) {
    const bolts = ship?.bolts?.size, on = !!ship && (!!A || bolts); if (!on) { if (!this.blank) { this.blank = true; this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height); } return; }
    if (now - this.t < 110) return; this.t = now; const { plan, canvas, ctx } = this, src = plan.canvas, { model: m, dpr } = plan; if (!m || !plan.views.length || !src.width) return; this.blank = false;
    if (canvas.width !== src.width || canvas.height !== src.height) { canvas.width = src.width; canvas.height = src.height; canvas.style.width = src.style.width; canvas.style.height = src.style.height; } else ctx.clearRect(0, 0, canvas.width, canvas.height);
    const left = src.offsetLeft, top = src.offsetTop; if (left !== this.left || top !== this.top) { this.left = left; this.top = top; canvas.style.left = `${left}px`; canvas.style.top = `${top}px`; }
    const held = [], ours = A && A.side === me;
    for (const v of plan.views) {
      const { R, S, nu, nv, px, py } = v; if (A?.taken) for (let b = 0; b < nv; b++) for (let u = 0; u < nu; u++) { const k = b * nu + u; if (R[k] >= 0 && S[k] > 1 && A.hold[R[k]]) held.push(px[u], py[b], px[u + 1], py[b + 1]); }
      if (bolts && ship.side === me) for (const id of ship.bolts) this.frame(v, id, dpr);
    }
    if (held.length) { ctx.fillStyle = ours ? 'rgba(240,166,60,.42)' : 'rgba(20,4,2,.5)'; ctx.beginPath(); for (let i = 0; i < held.length; i += 4) ctx.rect(held[i], held[i + 1], held[i + 2] - held[i], held[i + 3] - held[i + 1]); ctx.fill(); ctx.strokeStyle = ours ? AMBER : RED; ctx.lineWidth = Math.max(1, Math.round(dpr)); ctx.beginPath(); for (let i = 0; i < held.length; i += 4) { ctx.moveTo(held[i], held[i + 1]); ctx.lineTo(held[i + 2], held[i + 3]); } ctx.stroke(); }
    if (!A) return; const at = anchors(ship.cls), used = this.used ||= new Map(); used.clear(); const c = plan.cell, fs = plan.fs * dpr, r = Math.max(fs * .3, Math.min(c * .55, fs * .55)); ctx.font = `600 ${Math.round(fs * .72)}px "DIN Alternate","Bahnschrift","Roboto Condensed","Arial Narrow",sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.lineJoin = 'round';
    for (const s of A.squads) {
      if (s.n <= 0) continue; const p = at[s.room], q = s.to >= 0 && s.cut <= 0 ? at[s.to] : p, f = s.to >= 0 && s.cut <= 0 ? Math.min(1, Math.max(0, 1 - s.t / s.T)) : 0, X = p[0] + (q[0] - p[0]) * f, Y = p[1] + (q[1] - p[1]) * f, Z = p[2] + (q[2] - p[2]) * f, mine = s.side === me;
      for (const v of plan.views) {
        if (!v.side && v.deck.y !== Math.round(Y)) continue; const cell = (v.px[v.nu] - v.px[0]) / v.nu, row = (v.py[v.nv] - v.py[0]) / v.nv; let x = v.px[0] + (v.u1 - Z + .5) * cell; const y = v.py[0] + ((v.side ? m.y1 - Y : X - v.deck.x0) + .5) * row;
        const slot = `${v.side ? 's' : v.deck.no}|${Math.round(x / r / 2)}|${Math.round(y / r / 2)}`, k = used.get(slot) || 0; used.set(slot, k + 1); x += k * r * 1.7;
        ctx.beginPath(); if (mine) ctx.arc(x, y, r, 0, 7); else { ctx.moveTo(x, y - r * 1.2); ctx.lineTo(x + r * 1.2, y); ctx.lineTo(x, y + r * 1.2); ctx.lineTo(x - r * 1.2, y); ctx.closePath(); }
        ctx.lineWidth = 2.6 * dpr; ctx.strokeStyle = 'rgba(4,6,9,.92)'; ctx.stroke(); ctx.fillStyle = mine ? INK : RED; ctx.fill(); if (s.fighting && now % 600 < 300) { ctx.lineWidth = 1.4 * dpr; ctx.strokeStyle = AMBER; ctx.stroke(); }
        if (!plan.compact && !v.side) { const n = String(s.n); ctx.lineWidth = 3 * dpr; ctx.strokeStyle = 'rgba(4,6,9,.9)'; ctx.strokeText(n, x + r * 1.5, y); ctx.fillStyle = mine ? INK : '#ffb3a6'; ctx.fillText(n, x + r * 1.5, y); }
      }
    }
  }
}

/** Small panel: the invitation to board, the progress over there, or the intruders over here. */
export class BoardingPanel {
  constructor(layer) {
    this.canvas = h('canvas', { role: 'img', 'aria-label': 'Deckplan des geenterten Schiffs' }); this.plan = new DeckPlan(this.canvas, { compact: true }); this.stage = h('div', { class: 'hb-board-plan' }, this.canvas); this.squads = new SquadLayer(this.plan);
    this.title = h('strong'); this.who = h('span'); const fig = (label) => { const l = h('span', null, label), b = h('b'); return { node: h('div', null, l, b), l, b }; }; this.a = fig('Marines'); this.d = fig('Verteidiger'); this.r = fig('Räume');
    this.figs = h('div', { class: 'hb-board-figs' }, this.a.node, this.d.node, this.r.node); this.fill = h('i'); this.pct = h('b'); this.barName = h('span', null, 'Zur Brücke'); this.bar = h('div', { class: 'hb-gauge' }, this.barName, h('span', { class: 'hb-bar' }, this.fill), this.pct); this.kbd = key('L'); this.words = h('span'); this.say = h('p', { class: 'hb-board-say' }, this.kbd, this.words); this.goWords = h('span'); this.go = h('p', { class: 'hb-board-say' }, key('B'), this.goWords); this.more = h('p', { class: 'hb-board-say hb-board-more' }, key('L'), 'Verstärkung schicken');
    this.node = h('section', { class: 'hb-board', 'aria-label': 'Entern' }, h('h2', null, this.title, this.who), this.stage, this.figs, this.bar, this.say, this.more, this.go); this.node.hidden = true; this.node._shown = false; layer.append(this.node); this.w = 0;
  }

  /** v = null | { title, who, own, view, ship, A, here, a, d, r, progress, say, key, go, more } */
  set(v, me) {
    show(this.node, !!v); flag(this.hud ||= this.node.closest('.hb-hud'), 'has-panel', !!v); if (!v) { this.w = 0; return; } text(this.title, v.title); text(this.who, v.who || ''); flag(this.node, 'is-own', !!v.own); show(this.kbd, !!v.key); text(this.words, v.say || ''); show(this.go, !!v.go); if (v.go) text(this.goWords, v.go); show(this.more, !!v.more);
    show(this.figs, v.a !== undefined); if (v.a !== undefined) { text(this.a.l, v.own ? 'Gegner' : 'Marines'); text(this.d.l, v.own ? 'Unsere' : 'Verteidiger'); text(this.r.l, v.own ? 'Räume verloren' : 'Räume'); text(this.a.b, num(v.a)); text(this.d.b, num(v.d)); text(this.r.b, num(v.r)); }
    show(this.bar, v.progress !== undefined); if (v.progress !== undefined) { style(this.fill, 'transform', `scaleX(${v.progress.toFixed(3)})`); text(this.pct, `${Math.round(v.progress * 100)}${NB}%`); flag(this.bar, 'is-red', !!v.own && v.progress > .6); }
    show(this.stage, !!v.view); if (!v.view) return; if (!this.w || this.dirty) { this.dirty = false; const w = this.stage.clientWidth, fs = parseFloat(getComputedStyle(this.node).fontSize); this.w = w; if (w) this.plan.setSize(w, fs * 9.5, fs); } if (!this.w) return;
    const now = performance.now(); if (this.plan.plan !== v.view.plan) this.plan.invalidate(); this.plan.update(v.view, now, v.here ?? -1); this.squads.update(v.ship, v.A, me, now);
  }
}

/** Crosshair on foot with the rounds left. */
export class WalkSight {
  constructor(layer) { this.ammo = h('b'); this.node = h('div', { class: 'hb-reticle-walk', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'), this.ammo); this.node.hidden = true; this.node._shown = false; layer.append(this.node); }
  set(d) { show(this.node, !!d); if (!d) return; flag(this.node, 'is-hit', d.hitT > 0); text(this.ammo, d.reload > 0 ? 'lädt nach' : String(d.ammo)); }
}

export const deckNo = (plan, id) => analyse(plan).roomDeck[id] || 0;
export { metres };
