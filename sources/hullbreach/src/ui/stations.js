import { flag, h, show, text } from './dom.js';

const CSS = `
.hb-dock { position: absolute; left: 50%; top: 9.4em; transform: translateX(-50%); width: max-content; max-width: 46%; padding: .1em .65em; background: rgba(4,6,9,.58); font-size: 1.08em; text-align: center; transition: opacity .4s; }
.hb-dock.is-off { opacity: 0; }
.hb-dock.is-fast { color: var(--amber); }
[data-mode=walk] .hb-dock, [data-mode=fighter] .hb-dock, .has-damage .hb-dock { display: none; }
@media (max-height: 560px), (max-width: 900px) { .hb-dock { top: 7.4em; max-width: 60%; } }`;

/** One calm line below the compass: what a station does for the ship right now, or what keeps it from helping. */
export class ServiceLine {
  constructor(ui) { ui.addStyle('stations', CSS); this.node = h('p', { class: 'hb-dock is-off', role: 'status' }); ui.layer.append(this.node); show(this.node, false); this.left = 0; }
  /** Empty text fades the line out. */
  set(t, fast = false) { if (t) { text(this.node, t); flag(this.node, 'is-fast', fast); show(this.node, true); } flag(this.node, 'is-off', !t); this.on = !!t; }
  reset() { this.set(''); show(this.node, false); }
}
