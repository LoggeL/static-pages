import { h, text, flag, show, num, num1, pct, state } from './dom.js';
import { DeckPlan, analyse, openBay, BAY } from './deckplan.js';
import { legend } from './hud.js';

const NB = '\u00a0';
const pressure = (p) => (p < 1 ? 'Vakuum' : `${num(p)}${NB}kPa`);

/** Damage control: every deck, room figures, fires with a vent button each. */
export class Damage {
  constructor(on, onClose) {
    this.on = on;
    this.canvas = h('canvas', { role: 'img', 'aria-label': 'Alle Decks mit Luftdruck' });
    this.plan = new DeckPlan(this.canvas);
    this.stage = h('div', { class: 'hb-dc-stage' }, this.canvas);
    this.figs = {};
    const fig = (id, label) => { const b = h('b'); this.figs[id] = b; return h('div', { class: 'hb-dc-fig' }, h('span', null, label), b); };
    this.title = h('strong');
    this.close = h('button', { type: 'button', class: 'hb-link', onclick: onClose }, h('kbd', null, 'Tab'), 'Schließen');
    this.head = h('header', { class: 'hb-dc-head' }, h('h2', null, h('strong', null, 'Schadensabwehr'), this.title),
      h('div', { class: 'hb-dc-figs' }, fig('hull', 'Rumpf'), fig('air', 'Luft'), fig('power', 'Energie'), fig('reactor', 'Reaktor'), fig('engines', 'Antrieb'), fig('crew', 'Besatzung')), this.close);
    this.rName = h('strong'); this.rDeck = h('span'); this.rRows = {};
    const row = (id, label) => { const b = h('dd'), d = h('div', null, h('dt', null, label), b); this.rRows[id] = { node: d, b }; return d; };
    this.info = h('section', { class: 'hb-dc-room' }, h('h3', null, this.rName, this.rDeck), h('dl', null, row('p', 'Luftdruck'), row('fire', 'Brand'), row('breach', 'Leck'), row('hp', 'Zustand'), row('crew', 'Besatzung')));
    this.rHint = h('p'); this.info.append(this.rHint);
    this.fireList = h('ul'); this.fireNone = h('p', null, 'Kein Raum brennt.');
    this.fires = h('section', { class: 'hb-dc-fires' }, h('h3', null, h('strong', null, 'Brände')), this.fireNone, this.fireList);
    this.key = h('section', { class: 'hb-dc-key' }, h('h3', null, h('strong', null, 'Luftdruck')), legend(),
      h('ul', { class: 'hb-legend' }, h('li', null, h('i', { class: 'is-fire' }), 'Brand'), h('li', null, h('i', { class: 'is-vent' }), 'Luft wird abgelassen'), h('li', { class: 'is-leak' }, h('i', { class: 'is-cross' }), 'Leck'), h('li', null, h('i', { class: 'is-gone' }), 'Weggerissen'), h('li', null, h('i', { style: `background:${BAY}` }), 'Hangar, offen')));
    this.node = h('div', { class: 'hb-dc', role: 'dialog', 'aria-label': 'Schadensabwehr' }, this.head, this.stage, h('aside', null, this.info, this.fires, this.key));
    this.node.hidden = true; this.node._shown = false;
    this.items = []; this.pick = -1; this.stamp = ''; this.slow = 0;
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'wheel', 'contextmenu']) this.node.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
    this.canvas.addEventListener('pointermove', (e) => { const b = this.canvas.getBoundingClientRect(); this.setHover(this.plan.hit(e.clientX - b.left, e.clientY - b.top)); });
    this.canvas.addEventListener('pointerleave', () => this.setHover(-1));
    this.canvas.addEventListener('click', (e) => { const b = this.canvas.getBoundingClientRect(), id = this.plan.hit(e.clientX - b.left, e.clientY - b.top); if (id >= 0) { this.setHover(id); this.vent(id); } });
  }

  room(id) { return this.ship?.rooms.find((r) => r.id === id) || null; }

  vent(id) {
    const r = this.room(id);
    if (!r || !(r.fire > 0.01 || r.vent)) return;
    this.on.room?.(id, 'vent');
    this.plan.invalidate(); this.slow = 1;
  }

  setHover(id) {
    if (id === this.pick) return;
    this.pick = id; this.plan.hover = id; this.slow = 1;
    const r = this.room(id);
    this.canvas.style.cursor = r && (r.fire > 0.01 || r.vent) ? 'pointer' : 'default';
    if (this.ship) { this.plan.last = -1e9; this.plan.update(this.ship, performance.now()); this.fill(); }
  }

  open(on) { show(this.node, on); if (on) { this.plan.invalidate(); this.slow = 1; this.resize(); } else this.setHover(-1); }

  resize() {
    if (this.node.hidden) return;
    const b = this.stage.getBoundingClientRect(), fs = parseFloat(getComputedStyle(this.node).fontSize);
    this.plan.setSize(Math.floor(b.width) - 2, Math.floor(b.height) - 2, fs);
    this.plan.last = -1e9;
  }

  update(view, dt) {
    this.ship = view.ship;
    if (!this.ship) return;
    this.plan.update(this.ship, performance.now());
    this.slow += dt;
    if (this.slow < 0.2) return;
    this.slow = 0;
    this.fill();
  }

  fill() {
    const s = this.ship, f = this.figs;
    text(this.title, `${s.name || ''}, ${s.kind || ''}`);
    const put = (id, v, red) => { text(f[id], v); flag(f[id], 'is-red', red); };
    put('hull', pct(s.hull), s.hull < 0.3); put('air', pct(s.air), s.air < 0.3); put('power', state(s.power), s.power < 0.3);
    put('reactor', s.countdown != null ? `kritisch, ${Math.max(0, Math.ceil(s.countdown))}${NB}s` : state(s.reactor), s.countdown != null || s.reactor < 0.3);
    put('engines', state(s.engines), s.engines < 0.3); put('crew', `${num(s.crew)} / ${num(s.crewMax)}`, s.crew < s.crewMax * 0.4);
    const decks = s.plan ? analyse(s.plan).roomDeck : [];

    const r = this.room(this.pick), q = this.rRows;
    flag(this.info, 'is-empty', !r);
    text(this.rName, r ? r.name : 'Raum'); text(this.rDeck, r && decks[r.id] ? `Deck ${decks[r.id]}` : '');
    const set = (id, v, red) => { text(q[id].b, v); flag(q[id].b, 'is-red', red); };
    set('p', !r ? '–' : openBay(r) ? 'offen zum All' : pressure(r.p), r && r.p < 20 && !openBay(r));
    set('fire', r ? (r.fire > 0.01 ? pct(r.fire) : 'nein') : '–', r && r.fire > 0.01);
    set('breach', r && !openBay(r) ? (r.breach > 0 ? `${num1(r.breach)}${NB}m²` : 'dicht') : '–', r && r.breach > 0 && !openBay(r));
    set('hp', r ? (r.lost === true ? 'zerstört' : pct(r.hp)) : '–', r && (r.lost === true || r.hp < 0.4));
    set('crew', r ? (typeof r.lost === 'number' && r.lost > 0 ? `${num(r.crew)}, ${num(r.lost)} gefallen` : num(r.crew)) : '–', r && typeof r.lost === 'number' && r.lost > 0);
    text(this.rHint, !r ? 'Zeig auf einen Raum im Plan.' : r.vent ? 'Die Luft entweicht. Ein Klick schließt die Klappen.' : r.fire > 0.01 ? 'Ein Klick lässt die Luft ab. Ohne Luft geht das Feuer aus.' : '');

    let n = 0;
    for (const room of s.rooms) {
      if (!(room.fire > 0.01 || room.vent) || n >= 7) continue;
      let it = this.items[n];
      if (!it) {
        it = { id: -1, name: h('span'), fig: h('small'), btn: h('button', { type: 'button', class: 'hb-btn' }) };
        const item = it; it.btn.addEventListener('click', () => this.vent(item.id));
        it.node = h('li', null, h('div', null, it.name, it.fig), it.btn);
        it.node.addEventListener('pointerenter', () => this.setHover(item.id));
        this.items.push(it); this.fireList.append(it.node);
      }
      it.id = room.id; show(it.node, true); n++;
      text(it.name, `${room.name}, Deck ${decks[room.id] || '–'}`);
      text(it.fig, room.fire > 0.01 ? `Brand ${pct(room.fire)}, ${pressure(room.p)}` : `Feuer aus, ${pressure(room.p)}`);
      text(it.btn, room.vent ? 'Klappen schließen' : 'Luft ablassen'); flag(it.btn, 'is-on', !!room.vent);
    }
    for (let i = n; i < this.items.length; i++) show(this.items[i].node, false);
    show(this.fireNone, n === 0);
  }
}
