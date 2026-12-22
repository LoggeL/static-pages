import { h, text, style, flag, show, slider, choice, num } from './dom.js';

export const FORMATS = { full: { name: 'Voll', ratio: 0 }, wide: { name: '16:9', ratio: 16 / 9 }, scope: { name: '2,39:1', ratio: 2.39 }, square: { name: '1:1', ratio: 1 } };
const CSS = `
.hb-photo { position: absolute; inset: 0; cursor: grab; touch-action: none; } .hb-photo:active { cursor: grabbing; }
.hb-photo > i { position: absolute; background: #000; pointer-events: none; }
.hb-photo-flash { position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none; } .hb-photo-flash.is-on { animation: hb-flash .32s ease-out; } @keyframes hb-flash { from { opacity: .7; } to { opacity: 0; } }
.hb-photo-panel { position: absolute; right: var(--edge); bottom: 1.1em; width: 24em; padding: .9em 1.1em 1em; background: rgba(5,7,10,.8); border-top: 1px solid var(--line); cursor: default; display: flex; flex-direction: column; gap: .5em; }
.hb-photo-panel h2 { display: flex; justify-content: space-between; align-items: baseline; font-size: 1.35em; line-height: 1.2; } .hb-photo-panel h2 span { font-size: .72em; color: var(--soft); }
.hb-photo-panel .hb-slider-label { flex: 0 0 5.6em; } .hb-photo-panel .hb-slider { gap: .8em; } .hb-photo-panel .hb-slider-out { min-width: 4.4em; }
.hb-photo-panel .hb-choice { display: flex; align-items: baseline; gap: .8em; } .hb-photo-panel .hb-choice-label { flex: 0 0 5.6em; } .hb-photo-panel .hb-choice-row { gap: 1em; margin: 0; } .hb-photo-panel .hb-step { display: none; } .hb-photo-panel .hb-opt { display: block !important; min-width: 0; }
.hb-photo-go { display: flex; gap: .5em; margin-top: .25em; } .hb-photo-go .hb-btn { white-space: nowrap; } .hb-photo-go .hb-btn:first-child { flex: 1; color: #120c03; background: var(--amber); border-color: var(--amber); } .hb-photo-go .hb-btn:first-child:hover { background: #ffbd5a; } .hb-photo-go .hb-btn:first-child kbd { border-color: rgba(18,12,3,.6); background: none; }
.hb-photo-keys { position: absolute; left: var(--edge); bottom: 1.1em; display: flex; gap: .3em 1.1em; flex-wrap: wrap; max-width: 46%; padding: .35em .6em; background: rgba(5,7,10,.62); pointer-events: none; } .hb-photo-keys span { white-space: nowrap; }
.hb-photo-note { position: absolute; left: 50%; top: 1.4em; transform: translateX(-50%); padding: .2em .7em; background: rgba(5,7,10,.72); pointer-events: none; transition: opacity .5s; } .hb-photo-note.is-off { opacity: 0; }
.hb-photo.is-bare .hb-photo-panel, .hb-photo.is-bare .hb-photo-keys { display: none; }
@media (max-height: 470px), (max-width: 900px) { .hb-photo-panel { width: 19em; padding: .5em .8em .6em; gap: .15em; bottom: .6em; } .hb-photo-keys { max-width: 52%; bottom: .6em; } }`;

/** Panel of the photo mode, black bars of the format, dragging to look around. */
export class PhotoView {
  constructor(ph) {
    this.ph = ph; const { ui } = ph.game; ui.addStyle('photo', CSS); const key = (k, t) => h('span', null, h('kbd', null, k), ` ${t}`), btn = (k, t, fn) => h('button', { class: 'hb-btn', type: 'button', onclick: fn }, h('kbd', null, k), ` ${t}`);
    this.bars = [h('i'), h('i')]; this.light = h('div', { class: 'hb-photo-flash' }); this.toast = h('p', { class: 'hb-photo-note is-off', role: 'status' }); this.pace = h('span');
    this.mm = slider('Brennweite', 35, { min: Math.log(12), max: Math.log(300), step: .005, format: (x) => `${num(Math.exp(x))}\u00a0mm`, onInput: (x) => { ph.mm = Math.exp(x); } });
    this.roll = slider('Neigung', 0, { min: -90, max: 90, step: 1, format: (x) => `${num(x)}°`, onInput: (x) => { ph.roll = x * Math.PI / 180; } });
    this.ev = slider('Belichtung', 0, { min: -3, max: 3, step: .1, format: (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(1).replace('.', ',')}\u00a0EV`, onInput: (x) => { ph.ev = x; } });
    this.format = choice('Format', Object.entries(FORMATS).map(([k, f]) => [k, f.name]), 'full', (k) => { ph.format = k; this.crop(); });
    this.panel = h('section', { class: 'hb-photo-panel' }, h('h2', null, 'Fotomodus', this.pace), this.mm.node, this.roll.node, this.ev.node, this.format.node, h('div', { class: 'hb-photo-go' }, btn('Enter', 'Bild speichern', () => ph.save()), btn('O', 'Zurück', () => ph.close())));
    this.keys = h('p', { class: 'hb-photo-keys' }, key('Maus', 'ziehen und umsehen'), key('W A S D', 'fliegen'), key('R F', 'hoch und runter'), key('Q E', 'neigen'), key('Mausrad', 'Tempo'), key('X', 'zurücksetzen'), key('H', 'Bedienung ausblenden'));
    this.node = h('div', { class: 'hb-photo', role: 'dialog', 'aria-label': 'Fotomodus' }, this.bars, this.light, this.keys, this.panel, this.toast); ui.stage.append(this.node); show(this.node, false);
    // letters keep flying the camera after a slider was touched: nothing in the panel keeps the focus
    this.panel.addEventListener('pointerdown', (e) => e.stopPropagation()); this.panel.addEventListener('change', (e) => e.target.blur?.()); this.panel.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
    const n = this.node; let d = null; n.addEventListener('contextmenu', (e) => e.preventDefault()); n.addEventListener('pointerdown', (e) => { d = [e.clientX, e.clientY]; try { n.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } });
    n.addEventListener('pointermove', (e) => { if (!d) return; ph.look(e.clientX - d[0], e.clientY - d[1]); d[0] = e.clientX; d[1] = e.clientY; }); const up = () => { d = null; }; n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
    n.addEventListener('wheel', (e) => { e.preventDefault(); ph.pace(Math.sign(e.deltaY) * Math.min(3, Math.abs(e.deltaY) / 40)); }, { passive: false }); if (typeof ResizeObserver === 'function') new ResizeObserver(() => this.crop()).observe(n);
  }

  open() { flag(this.node, 'is-bare', false); show(this.node, true); this.format.set(this.ph.format); this.crop(); this.sync(); }
  close() { show(this.node, false); flag(this.toast, 'is-off', true); }
  toggle() { flag(this.node, 'is-bare', !this.node.classList.contains('is-bare')); }
  sync() { const p = this.ph; this.mm.set(Math.log(p.mm)); this.roll.set(p.roll * 180 / Math.PI); this.ev.set(p.ev); text(this.pace, `Tempo ${num(p.speed)} m/s`); }

  /** Black bars around the part that will be saved. */
  crop() {
    const w = this.node.clientWidth, hgt = this.node.clientHeight, r = FORMATS[this.ph.format]?.ratio, [a, b] = this.bars; if (!w) return; const x = r ? Math.max(0, (w - hgt * r) / 2) : 0, y = r ? Math.max(0, (hgt - w / r) / 2) : 0;
    for (const i of this.bars) { style(i, 'width', x ? `${x}px` : '100%'); style(i, 'height', x ? '100%' : `${y}px`); } style(a, 'left', '0'); style(a, 'top', '0'); style(b, 'right', '0'); style(b, 'bottom', '0');
  }

  flash() { flag(this.light, 'is-on', false); void this.light.offsetWidth; flag(this.light, 'is-on', true); }
  note(t) { text(this.toast, t); flag(this.toast, 'is-off', false); clearTimeout(this.noteT); this.noteT = setTimeout(() => flag(this.toast, 'is-off', true), 3200); }
}
