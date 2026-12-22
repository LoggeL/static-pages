import { h, text, show, num, num1, choice, slider } from './dom.js';
import { LabelLayer } from './labels.js';

export const SIZES = [['duel', 'Duell'], ['squadron', 'Geschwader'], ['fleet', 'Flotte']];
export const LEVELS = [['easy', 'Leicht'], ['normal', 'Normal'], ['hard', 'Schwer']];

/** Length over all from the hull stations, for example 66 m for the corvette. */
export function lengthOf(cls) {
  let a = 1e9, b = -1e9;
  for (const v of cls.volumes) for (const s of v.stations) { a = Math.min(a, s.z); b = Math.max(b, s.z); }
  return Math.round(b - a);
}

/** Ship selection, laid straight onto the live picture. Everything except the controls lets the pointer through. */
export class Menu {
  constructor({ classes, order, maps, mapOrder, on, pick, openSettings, openControls, openTactics }) {
    this.classes = classes; this.on = on; this.pick = pick;
    this.canvas = h('canvas', { class: 'hb-labels', 'aria-hidden': 'true' });
    this.labels = new LabelLayer(this.canvas);
    this.ships = new Map();
    this.list = h('nav', { class: 'hb-ships', 'aria-label': 'Schiffsklasse' }, order.map((id) => {
      const c = classes[id], b = h('button', { type: 'button', onclick: () => this.select(id) }, h('span', null, c.kind), h('small', null, `${lengthOf(c)}\u00a0m`));
      this.ships.set(id, b); return b;
    }));
    this.head = h('header', { class: 'hb-menu-head' }, h('h1', null, 'Hullbreach'),
      h('div', null, h('button', { type: 'button', class: 'hb-link', onclick: openSettings }, 'Einstellungen'), h('button', { type: 'button', class: 'hb-link', onclick: openControls }, 'Steuerung'), h('button', { type: 'button', class: 'hb-link', onclick: openTactics }, 'Taktik')));

    this.name = h('strong'); this.kind = h('span'); this.about = h('p');
    this.fig = {};
    const row = (id, label) => { const b = h('dd'), node = h('div', null, h('dt', null, label), b); this.fig[id] = { b, node }; return node; };
    this.weapons = h('ul');
    this.info = h('aside', { class: 'hb-info', 'aria-live': 'polite' }, h('h2', null, this.name, this.kind), this.about,
      h('dl', null, row('mass', 'Masse'), row('crew', 'Besatzung'), row('accel', 'Beschleunigung'), row('rooms', 'Räume'), row('cells', 'Zerstörbare Teile'), row('fighters', 'Jäger und Bomber')),
      h('div', { class: 'hb-arms' }, h('h3', null, 'Waffen'), this.weapons));

    this.cut = slider('Schnitt durchs Schiff', pick.cutaway, { ends: ['0\u00a0%', '100\u00a0%'], onInput: (v) => { pick.cutaway = v; on.cutaway?.(v); } });
    this.cut.node.classList.add('hb-cut');
    this.map = choice('Karte', mapOrder.map((id) => [id, maps[id].name]), pick.map, (v) => { pick.map = v; text(this.mapText, maps[v].text || ''); });
    this.mapText = h('p', { class: 'hb-map-text' }, maps[pick.map]?.text || '');
    this.size = choice('Größe', SIZES, pick.size, (v) => { pick.size = v; });
    this.level = choice('Schwierigkeit', LEVELS, pick.difficulty, (v) => { pick.difficulty = v; });
    this.start = h('button', { type: 'button', class: 'hb-start', onclick: () => on.start?.({ ship: pick.ship, map: pick.map, size: pick.size, difficulty: pick.difficulty }) }, 'Gefecht starten');
    this.foot = h('footer', { class: 'hb-menu-foot' }, this.cut.node, h('div', { class: 'hb-setup' }, h('div', { class: 'hb-map' }, this.map.node, this.mapText), this.size.node, this.level.node, this.start));
    this.node = h('div', { class: 'hb-menu' }, h('div', { class: 'hb-menu-scrim' }), this.canvas, this.head, this.list, this.info, this.foot);
    this.info0 = null;
    this.paint();
  }

  select(id) {
    if (id === this.pick.ship) return;
    this.pick.ship = id; this.info0 = null; this.labels.clear(); this.paint();
    this.on.selectShip?.(id);
  }

  paint() {
    const c = this.classes[this.pick.ship], i = this.info0 || {}, f = this.fig;
    for (const [id, b] of this.ships) b.setAttribute('aria-pressed', String(id === this.pick.ship));
    text(this.name, c.name); text(this.kind, `${c.kind}, ${lengthOf(c)}\u00a0m`); text(this.about, c.text);
    const put = (id, v) => text(f[id].b, v);
    put('mass', i.mass == null ? '–' : `${num(i.mass)}\u00a0t`); put('crew', num(i.crew ?? c.crew));
    put('accel', `${num1(i.accel ?? c.accel)}\u00a0m/s²`); put('rooms', i.rooms == null ? '–' : num(i.rooms)); put('cells', i.cells == null ? '–' : num(i.cells));
    const n = i.fighters ?? c.fighters ?? 0;
    show(f.fighters.node, n > 0); put('fighters', num(n));
    this.weapons.replaceChildren(...(i.weapons || []).map(([count, name]) => h('li', null, h('b', null, String(count)), name)));
  }

  setInfo(info) { this.info0 = info; this.paint(); this.onLayout?.(); }

  resize(w, hgt, fs, root) {
    const zones = [this.head, this.list, this.info, this.foot].map((n) => { const r = n.getBoundingClientRect(); return [r.left - root.left, r.top - root.top, r.right - root.left, r.bottom - root.top]; });
    this.labels.resize(w, hgt, fs, zones);
  }
}

