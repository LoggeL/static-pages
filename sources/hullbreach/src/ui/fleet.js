import { h, flag, style, show } from './dom.js';

/** Parts shared by the tactical map (src/ui/command.js) and the command view on the real battlefield (src/ui/rts.js). */
export const CSS = `
.hb-orders { display: flex; align-items: center; gap: .55em; pointer-events: none; }
.hb-orders .hb-btn, .hb-cmd-view .hb-btn { display: flex; align-items: center; justify-content: center; gap: .5em; white-space: nowrap; background: rgba(8,11,14,.86); }
.hb-orders .hb-btn:hover:not(:disabled), .hb-cmd-view .hb-btn:hover { background: rgba(60,62,62,.9); }
.hb-orders .hb-btn:disabled { opacity: .38; cursor: default; border-color: rgba(236,231,220,.6); }
.hb-orders-gap { flex: 1; min-width: .3em; }
.hb-pace { display: flex; } .hb-pace .hb-btn { min-width: 2.3em; padding-inline: .6em; } .hb-pace .hb-btn + .hb-btn { margin-left: -1px; } .hb-pace .is-on { position: relative; z-index: 1; }
@media (max-width: 1500px) { .hb-orders kbd { display: none; } .hb-orders .hb-btn { padding-inline: .7em; } }
@media (max-width: 1100px) { .hb-orders { flex-wrap: wrap; row-gap: .4em; } }
@media (max-height: 470px) { .hb-orders { flex-wrap: nowrap; gap: .32em; } .hb-orders .hb-btn { min-height: 1.95em; padding: .1em .46em; } .hb-pace .hb-btn { min-width: 1.9em; } }
.hb-shield-icon { width: 1.05em; height: 1.5em; } .hb-shield-icon path { fill: none; stroke: currentColor; stroke-width: 2.1; } .hb-shield-icon path.is-down { stroke: var(--red); stroke-dasharray: 1.6 1.8; }`;

const SVG = 'http://www.w3.org/2000/svg';

/** Four strokes around a small hull: bow, stern, port, starboard. */
export function shieldIcon() {
  const el = document.createElementNS(SVG, 'svg'); el.setAttribute('viewBox', '0 0 14 20'); el.setAttribute('class', 'hb-shield-icon'); el.setAttribute('aria-hidden', 'true');
  const sides = ['M3 4.4Q7-1 11 4.4', 'M3 15.6Q7 21 11 15.6', 'M1.4 6.6Q.2 10 1.4 13.4', 'M12.6 6.6Q13.8 10 12.6 13.4'].map((d) => { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); el.append(p); return p; });
  return { el, set(S) { for (let i = 0; i < 4; i++) { const off = !S || !S.cap || S.down[i] > 0; flag(sides[i], 'is-down', off); style(sides[i], 'opacity', off ? '.9' : (.22 + .78 * Math.min(1, S.q[i])).toFixed(2)); } } };
}

/** The row of order buttons. keys: which letters the view understands, back: [key, label, action], other: the same for the sister view. */
export class OrderBar {
  constructor(cmd, { keys = {}, other, back }) {
    this.cmd = cmd; const btn = (k, label, fn, title) => h('button', { class: 'hb-btn', type: 'button', title, onclick: fn }, k && h('kbd', null, k), label), gap = () => h('span', { class: 'hb-orders-gap' });
    const b = this.btn = {
      all: btn(keys.all, 'Alle', () => cmd.selectAll()), free: btn(keys.free, 'Freie Jagd', () => cmd.command('free')), hold: btn('H', 'Halten', () => cmd.command('hold')), guard: btn('G', 'Geleit', () => cmd.arm('guard')), retreat: btn(keys.retreat, 'Rückzug', () => cmd.command('retreat')),
      dock: btn(keys.dock, 'Andocken', () => cmd.dockNearest()), board: btn('L', 'Entern', () => cmd.arm('board')), wing: btn('J', 'Jäger', () => cmd.wings()), take: btn('V', 'Übernehmen', () => cmd.takeOver()), manual: btn('X', 'Selbst steuern', () => cmd.manual()),
    };
    this.speed = [[0, 'Ⅱ', 'Pause'], [.25, '¼', 'Zeitlupe'], [1, '1', 'Normale Zeit']].map(([v, t, title]) => { const x = btn(null, t, () => cmd.setSpeed(v), title); x.setAttribute('aria-label', title); return { v, x }; });
    this.node = h('div', { class: 'hb-orders' }, Object.values(b), gap(), h('span', { class: 'hb-pace', role: 'group', 'aria-label': 'Zeit' }, this.speed.map((s) => s.x)), btn(...other), btn(...back));
  }

  update() {
    const { cmd, btn: b } = this, none = !cmd.sel.size, set = (k, off) => { if (b[k].disabled !== off) b[k].disabled = off; }; for (const k of ['free', 'hold', 'guard', 'retreat']) set(k, none);
    set('dock', none || !cmd.can.dock); set('board', none || !cmd.can.board); show(b.wing, cmd.can.wing); show(b.take, cmd.can.take); show(b.manual, cmd.piloting && !!cmd.game.player?.player);
    flag(b.guard, 'is-on', cmd.armed === 'guard'); flag(b.board, 'is-on', cmd.armed === 'board'); flag(b.all, 'is-on', cmd.sel.size > 0 && cmd.sel.size === cmd.others()); for (const s of this.speed) flag(s.x, 'is-on', cmd.speed === s.v);
  }
}

/** Text and label placement on a 2D canvas: measured widths are kept, boxes remember what is taken, fonts change only when they have to. */
export class Plot {
  constructor() { this.widths = new Map(); this.boxes = new Float32Array(4 * 160); this.boxN = 0; this.fontNow = ''; }
  fonts(fs, face) { this.fs = fs; this.F = `500 ${(fs * .95).toFixed(1)}px ${face}`; this.Fs = `500 ${(fs * .82).toFixed(1)}px ${face}`; this.widths.clear(); this.fontNow = ''; }
  block(x0, y0, x1, y1) { const b = this.boxes, i = this.boxN * 4; if (i >= b.length) return; b[i] = x0; b[i + 1] = y0; b[i + 2] = x1; b[i + 3] = y1; this.boxN++; }
  freeAt(x0, y0, x1, y1) { const b = this.boxes; for (let i = 0, e = this.boxN * 4; i < e; i += 4) if (x0 < b[i + 2] && x1 > b[i] && y0 < b[i + 3] && y1 > b[i + 1]) return false; return true; }
  width(c, font, t) { const m = this.widths, k = font === this.F ? t : `${t}\u0001`; let v = m.get(k); if (v === undefined) { if (m.size > 400) m.clear(); if (this.fontNow !== font) c.font = this.fontNow = font; v = c.measureText(t).width; m.set(k, v); } return v; }
  text(c, t, x, y, font, col) { if (this.fontNow !== font) c.font = this.fontNow = font; c.lineWidth = 3; c.strokeStyle = 'rgba(5,7,10,.85)'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); }
}
