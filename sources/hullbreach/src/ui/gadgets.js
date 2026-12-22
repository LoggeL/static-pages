import { h, show, style, text, flag } from './dom.js';

const CSS = `
.hb-lance { position: absolute; left: 0; top: 0; width: 2px; height: 2px; pointer-events: none; }
.hb-lance i { position: absolute; width: 14px; height: 14px; border: solid rgba(236,231,220,.72); border-width: 0; filter: drop-shadow(0 0 1.5px #000); }
.hb-lance i:nth-child(1) { border-width: 1.6px 0 0 1.6px; } .hb-lance i:nth-child(2) { border-width: 1.6px 1.6px 0 0; } .hb-lance i:nth-child(3) { border-width: 0 1.6px 1.6px 0; } .hb-lance i:nth-child(4) { border-width: 0 0 1.6px 1.6px; }
.hb-lance.is-in i { border-color: #f0a63c; }
.hb-lance-note { position: absolute; left: 50%; top: calc(50% - 10.6em); transform: translateX(-50%); padding: .1em .6em; white-space: nowrap; background: rgba(4,6,9,.5); }
.hb-lance-note.is-hot { color: #f0a63c; }
`;

/** Field that the spinal lance can reach, drawn around the bow, and one line that says what it is waiting for. */
export class LanceView {
  constructor(ui) {
    ui.addStyle('gadgets', CSS); this.c = [0, 1, 2, 3].map(() => h('i')); this.box = h('div', { class: 'hb-lance', 'aria-hidden': 'true' }, ...this.c); this.note = h('p', { class: 'hb-lance-note' });
    ui.layer.append(this.box, this.note); this.t = 0; this.hide();
  }
  hide() { show(this.box, false); show(this.note, false); }
  /** x, y in pixels, r half the edge of the field; inside: the crosshair lies in it. */
  update(x, y, r, inside, on, line, hot, dt) {
    show(this.box, on); if (on) { style(this.box, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`); flag(this.box, 'is-in', inside); const k = Math.round(r), m = k - 14; if (k !== this.r) { this.r = k; this.c.forEach((n, i) => style(n, 'transform', `translate(${i === 0 || i === 3 ? -k : m}px,${i < 2 ? -k : m}px)`)); } }
    if ((this.t -= dt) > 0) return; this.t = .1; show(this.note, !!line); if (line) { text(this.note, line); flag(this.note, 'is-hot', hot); }
  }
}
