import { h, text, style, flag, show, num, pct, metres, speed, clock } from './dom.js';
import { DeckPlan, PRESSURE } from './deckplan.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const key = (k) => h('kbd', null, k);
const SYMBOL = {
  friend: '<svg viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  foe: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M6 1 11 6 6 11 1 6Z" fill="currentColor"/></svg>',
};
const symbol = (name) => { const n = h('i', { class: `hb-sym hb-sym-${name}` }); n.innerHTML = SYMBOL[name]; return n; };

/** Label, bar, value. */
function gauge(label, cls = '') {
  const fill = h('i'), value = h('b'), node = h('div', { class: `hb-gauge ${cls}` }, h('span', null, label), h('span', { class: 'hb-bar' }, fill), value);
  return {
    node,
    set(v, danger = 0.3, warn = 0.6) {
      const ok = Number.isFinite(v), q = ok ? clamp(v, 0, 1) : 0;
      style(fill, 'transform', `scaleX(${q.toFixed(3)})`); text(value, pct(v));
      flag(node, 'is-red', ok && q < danger); flag(node, 'is-warn', ok && q >= danger && q < warn);
    },
  };
}

function figure(label) {
  const value = h('b'), node = h('div', { class: 'hb-fig' }, h('span', null, label), value);
  return { node, value, set(v, red) { text(value, v); flag(node, 'is-red', red); } };
}

export function legend() {
  return h('ul', { class: 'hb-legend' }, PRESSURE.map((p) => h('li', null, h('i', { style: `background:${p.color}` }), p.name)));
}

const HINTS = [
  [['W', 'S'], 'Schub'], [['A', 'D'], 'Drehen'], [['R', 'F'], 'Nase hoch, runter'], [['1', '4'], 'Waffen', 'bis'], [['T'], 'Ziel im Fadenkreuz'], [['G'], 'Raketensalve'],
  [['H'], 'Torpedo'], [['L'], 'Entern'], [['←', '↑', '→'], 'Energie verteilen'], [['5', '8'], 'Schild verstärken', 'bis'], [['Tab'], 'Schadensabwehr'], [['V'], 'Jäger fliegen'], [['B'], 'Durchs Schiff gehen'],
];
const HINTS_FIGHTER = [[['W', 'S'], 'Schub'], [['Umschalt'], 'Nachbrenner'], [['A', 'D'], 'Drehen'], [['Q', 'E'], 'Rollen'], [['T'], 'Ziel im Fadenkreuz'], [['G'], 'Raketen'], [['V'], 'Zurück zum Schiff']];
const HINTS_WALK = [[['W', 'A', 'S', 'D'], 'Gehen'], [['Umschalt'], 'Laufen'], [['Tab'], 'Schadensabwehr'], [['B'], 'Zurück zum Steuer']];
const HINTS_SPECTATE = [[['Leertaste'], 'Schiff übernehmen'], [['Esc'], 'Menü']];
const HINT_SETS = { ship: HINTS, fighter: HINTS_FIGHTER, walk: HINTS_WALK, spectate: HINTS_SPECTATE };

export class Hud {
  constructor(classes) {
    this.classes = classes;
    // target
    const t = this.t = {};
    t.side = h('i', { class: 'hb-side' }); t.name = h('strong'); t.kind = h('span');
    t.status = figure('Zustand'); t.dist = figure('Entfernung'); t.closing = figure('Annäherung'); t.shield = gauge('Schild'); t.hull = gauge('Rumpf'); t.air = gauge('Luft');
    t.head = h('h2', null, t.side, t.name, t.kind);
    t.box = h('div', { class: 'hb-target-rows' }, t.status.node, t.dist.node, t.closing.node, t.shield.node, t.hull.node, t.air.node);
    t.none = h('p', { class: 'hb-none' }, 'Kein Ziel. ', key('T'), ' wählt das Schiff im Fadenkreuz.');
    this.target = h('section', { class: 'hb-target', 'aria-label': 'Ziel' }, t.head, t.box, t.none);

    // alerts below the compass
    this.count = h('p', { class: 'hb-count' }); this.countNum = h('b'); this.count.append('Reaktor explodiert in ', this.countNum);
    this.missiles = h('p', { class: 'hb-missiles' });
    this.note = h('p', { class: 'hb-note' });
    this.alerts = h('div', { class: 'hb-alerts', role: 'status' }, this.count, this.missiles, this.note);

    // fleet tally; the sphere itself is drawn on the marker canvas
    const f = this.f = { friends: h('b'), foes: h('b'), kills: h('b') };
    this.sphere = h('div', { class: 'hb-sphere' });
    this.fleet = h('section', { class: 'hb-fleet', 'aria-label': 'Flotten' }, h('div', { class: 'hb-tally' },
      h('p', { class: 'hb-friend' }, symbol('friend'), 'Eigene', f.friends), h('p', { class: 'hb-foe' }, symbol('foe'), 'Gegner', f.foes), h('p', { class: 'hb-kills' }, h('i', { class: 'hb-sym' }), 'Abschüsse', f.kills)), this.sphere);

    // log
    this.log = h('ol', { class: 'hb-log', 'aria-live': 'polite' }); this.entries = [];

    // deck plan
    this.planCanvas = h('canvas', { role: 'img', 'aria-label': 'Deckplan mit Luftdruck' });
    this.plan = new DeckPlan(this.planCanvas, { compact: true });
    this.planName = h('strong'); this.planKind = h('span');
    this.planBox = h('section', { class: 'hb-plan', 'aria-label': 'Deckplan' }, h('h2', null, this.planName, this.planKind, h('span', { class: 'hb-plan-key' }, key('Tab'), 'Schadensabwehr')),
      h('div', { class: 'hb-plan-body' }, this.planCanvas));
    this.buildShield();

    // own ship
    const o = this.o = { hull: gauge('Rumpf'), air: gauge('Luft'), power: gauge('Energie'), crew: figure('Besatzung'), breaches: figure('Lecks'), fires: figure('Brände'), repair: figure('Reparatur'), speed: h('b'), assist: h('span'), thrust: h('i'), thrustText: h('b') };
    o.title = h('strong'); o.head = h('h2', null, o.title);
    this.own = h('section', { class: 'hb-own', 'aria-label': 'Eigenes Schiff' }, o.head,
      h('div', { class: 'hb-speed' }, o.speed, o.assist),
      h('div', { class: 'hb-gauge hb-thrust' }, h('span', null, 'Schub'), h('span', { class: 'hb-bar' }, o.thrust), o.thrustText),
      o.hull.node, o.air.node, o.power.node,
      h('div', { class: 'hb-figs' }, o.crew.node, o.breaches.node, o.fires.node, o.repair.node));

    // walk
    const w = this.w = { room: h('strong'), deck: h('span'), pressure: figure('Luftdruck'), oxygen: gauge('Sauerstoff') };
    this.walk = h('section', { class: 'hb-walk', 'aria-label': 'Standort' }, h('h2', null, w.room, w.deck), w.pressure.node, w.oxygen.node);
    this.prompt = h('p', { class: 'hb-prompt', role: 'status' });

    // weapons
    this.rows = []; this.rowBox = h('div', { class: 'hb-rows' });
    const g = this.g = { out: h('b'), stock: h('b'), order: h('b') };
    this.wing = h('div', { class: 'hb-wing' }, h('p', null, key('J'), 'Jäger im Hangar', g.stock), h('p', null, h('kbd', { class: 'is-blank' }), 'Jäger draußen', g.out), h('p', null, key('K'), 'Befehl', g.order));
    this.weaponHead = h('h2', null, h('strong', null, 'Waffen'), h('span', null, 'Munition'));
    this.weapons = h('section', { class: 'hb-weapons', 'aria-label': 'Waffen' }, this.weaponHead, this.rowBox, this.wing);

    this.hints = h('ul', { class: 'hb-hints' });
    this.node = h('div', { class: 'hb-hud' }, h('div', { class: 'hb-scrim' }), this.target, this.alerts, this.fleet, this.prompt,
      h('div', { class: 'hb-bottom' }, h('div', { class: 'hb-left' }, this.log, this.planBox), this.shieldBox, this.own, this.walk, h('div', { class: 'hb-right' }, this.hints, this.weapons)));
    this.mode = ''; this.slow = 1; this.hintAge = 0; this.hintTime = 45; this.now = 0;
  }

  /** Four sides around the ship, seen from above with the bow up, and the energy points next to them. */
  buildShield() {
    const u = this.sh = { side: [], pips: {} }, NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), el = (n, a, p = svg) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); p.append(e); return e; };
    svg.setAttribute('viewBox', '0 0 120 120'); svg.setAttribute('class', 'hb-shield-ring'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Schilde der vier Seiten');
    el('path', { d: 'M60 32 66 44 68 72 73 82 66 88H54L47 82 52 72 54 44Z', class: 'hb-shield-ship' });
    // centre angle of every side, drawn clockwise from the top: bow, stern, port, starboard
    [0, 180, 270, 90].forEach((mid, i) => {
      const at = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return `${(60 + Math.cos(a) * r).toFixed(2)} ${(60 + Math.sin(a) * r).toFixed(2)}`; }, d = `M${at(mid - 38, 42)}A42 42 0 0 1 ${at(mid + 38, 42)}`;
      const g = el('g', { class: 'hb-shield-side' }); el('path', { d, class: 'is-track', pathLength: 100 }, g); const fill = el('path', { d, class: 'is-fill', pathLength: 100 }, g); u.side.push({ g, fill });
    });
    u.val = ['Bug', 'Heck', 'Backbord', 'Steuerbord'].map((n, i) => { const v = h('b'), node = h('p', { class: `hb-shield-val is-${i}`, title: n }, key(String(5 + i)), v); return { node, v }; });
    const pips = [['shield', '←', 'Schilde'], ['engine', '↑', 'Antrieb'], ['weapon', '→', 'Waffen']].map(([k, arrow, name]) => { const dots = Array.from({ length: 4 }, () => h('i')); u.pips[k] = dots; return h('p', null, key(arrow), h('span', null, name), h('span', { class: 'hb-pips' }, ...dots)); });
    this.shieldBox = h('section', { class: 'hb-shield', 'aria-label': 'Schilde und Energie' }, h('h2', null, h('strong', null, 'Schilde')), h('div', { class: 'hb-shield-body' }, h('div', { class: 'hb-shield-dial' }, svg, ...u.val.map((x) => x.node))), h('div', { class: 'hb-energy' }, ...pips));
  }

  updateShield(s) {
    if (!s) return; const u = this.sh;
    for (let i = 0; i < 4; i++) {
      const q = s.q[i], down = s.down[i] > 0 || q <= 0, k = u.side[i], v = u.val[i];
      style(k.fill, 'stroke-dasharray', `${Math.min(100, q / (s.focus === i ? 1.4 : 1) * 100).toFixed(1)} 200`); flag(k.g, 'is-down', down); flag(k.g, 'is-low', !down && q < .35); flag(k.g, 'is-focus', s.focus === i);
      text(v.v, down ? 'offen' : `${Math.round(q * 100)}`); flag(v.node, 'is-red', down); flag(v.node, 'is-focus', s.focus === i);
    }
    for (const k in u.pips) u.pips[k].forEach((d, i) => flag(d, 'is-on', i < s.pips[k]));
  }

  reset() {
    for (const e of this.entries) e.node.remove();
    this.entries.length = 0; this.hintAge = 0; this.mode = ''; this.plan.invalidate(); this.slow = 1;
  }

  setMode(mode) {
    if (mode === this.mode) return;
    this.mode = mode; this.node.dataset.mode = mode;
    show(this.walk, mode === 'walk'); show(this.own, mode === 'ship' || mode === 'fighter'); show(this.shieldBox, mode === 'ship' || mode === 'walk'); show(this.weapons, mode === 'ship' || mode === 'fighter');
    show(this.target, mode !== 'walk'); show(this.fleet, mode !== 'walk'); show(this.planBox, mode !== 'spectate');
    this.hints.replaceChildren(...HINT_SETS[mode].map(([keys, label, join]) => h('li', null, h('span', null, keys.flatMap((k, i) => (i && join ? [join, key(k)] : [key(k)]))), label)));
    this.hintAge = 0;
    this.onLayout?.();
  }

  message(msg, level = 'info') {
    const last = this.entries.at(-1);
    if (last && last.msg === msg && this.now - last.t < 6) { last.n++; last.t = this.now; text(last.count, ` ${last.n}×`); return; }
    const count = h('small'), node = h('li', { class: `is-${level}` }, msg, count);
    this.log.append(node);
    this.entries.push({ node, msg, count, n: 1, t: this.now, life: level === 'crit' ? 14 : 9 });
    if (this.entries.length > 6) this.entries.shift().node.remove();
  }

  /** Text and bars run at 10 Hz; the canvas layer above draws every frame. */
  update(view, dt) {
    this.now += dt;
    this.setMode(view.mode || 'ship');
    this.hintAge += dt;
    if (this.hintAge > this.hintTime && this.hintAge - dt <= this.hintTime) this.onLayout?.();
    flag(this.hints, 'is-gone', this.hintAge > this.hintTime);
    for (let i = this.entries.length - 1; i >= 0; i--) {
      const e = this.entries[i], age = this.now - e.t;
      if (age > e.life) { e.node.remove(); this.entries.splice(i, 1); } else flag(e.node, 'is-old', age > e.life - 1.2);
    }
    this.slow += dt;
    if (this.slow < 0.1) return;
    this.slow = 0;
    const s = view.ship;
    if (view.mode !== 'walk') { this.updateTarget(view.target); this.updateFleet(view.fleet); }
    if (s) {
      if (view.mode !== 'spectate') {
        text(this.planName, s.name || ''); text(this.planKind, s.kind || '');
        this.plan.update(s, performance.now(), view.mode === 'walk' ? this.roomId(view) : s.board?.focus ?? -1);
      }
      if (view.mode === 'ship' || view.mode === 'walk') this.updateShield(s.shield);
      if (view.mode === 'ship' || view.mode === 'fighter') { this.updateOwn(s, view); this.updateWeapons(view.weapons || []); this.updateWing(view.wing); }
    }
    if (view.mode === 'walk' && view.walk) this.updateWalk(view);
    this.updateAlerts(view);
  }

  updateTarget(t) {
    const u = this.t;
    show(u.head, !!t); show(u.box, !!t); show(u.none, !t && this.mode !== 'spectate');
    if (!t) return;
    const foe = t.side !== 0;
    if (u.sideWas !== foe) { u.sideWas = foe; u.side.innerHTML = foe ? SYMBOL.foe : SYMBOL.friend; }
    flag(this.target, 'is-foe', foe);
    text(u.name, t.name || '–'); text(u.kind, `${t.kind || ''}, ${foe ? 'Gegner' : 'eigene Flotte'}`.replace(/^, /, ''));
    const bad = t.hull < 0.35;
    show(u.status.node, !!t.status); u.status.set(String(t.status ?? ''), bad);
    u.dist.set(metres(t.dist));
    text(u.closing.node.firstChild, t.closing >= 0 ? 'Nähert sich' : 'Entfernt sich'); u.closing.set(speed(Math.abs(t.closing)));
    show(u.hull.node, Number.isFinite(t.hull)); show(u.air.node, Number.isFinite(t.air));
    show(u.shield.node, Number.isFinite(t.shield)); u.shield.set(t.open ? 0 : t.shield, 0, 0); text(u.shield.node.lastChild, t.open ? 'offen' : pct(t.shield)); flag(u.shield.node, 'is-open', !!t.open);
    u.hull.set(t.hull, 0, 0); u.air.set(t.air, 0, 0);
  }

  updateFleet(f) {
    show(this.fleet, !!f || this.mode !== 'walk');
    if (!f) return;
    text(this.f.friends, `${f.friends} von ${f.friendsMax}`); text(this.f.foes, `${f.foes} von ${f.foesMax}`); text(this.f.kills, String(f.kills));
  }

  updateOwn(s, view) {
    const o = this.o, craft = view.mode === 'fighter' ? view.craft : null, c = craft || s;
    text(o.title, view.mode === 'fighter' ? (craft?.name || 'Jäger') : 'Zustand');
    text(o.speed, speed(c.speed)); text(o.assist, s.assist ? 'Flughilfe an' : 'Flughilfe aus'); flag(o.assist, 'is-warn', !s.assist);
    const th = clamp(Number(c.throttle) || 0, -1, 1);
    style(o.thrust, 'transform', `scaleX(${th.toFixed(3)})`); text(o.thrustText, `${Math.round(th * 100)}\u00a0%`.replace('-', '−'));
    o.hull.set(c.hull);
    show(o.air.node, !craft); show(o.power.node, !craft); show(o.crew.node, !craft); show(o.breaches.node, !craft); show(o.fires.node, !craft);
    show(o.repair.node, !craft);
    if (craft) return;
    o.air.set(s.air); o.power.set(s.power);
    o.crew.set(`${num(s.crew)} / ${num(s.crewMax)}`, s.crew < s.crewMax * 0.4);
    o.breaches.set(num(s.breaches), s.breaches > 0); o.fires.set(num(s.fires), s.fires > 0);
    const r = s.repairing;
    o.repair.set(!r ? 'keine' : r === true ? 'läuft' : typeof r === 'number' ? `${r} ${r === 1 ? 'Raum' : 'Räume'}` : String(r.name || r));
  }

  updateWeapons(list) {
    while (this.rows.length < list.length) {
      const r = { key: key(''), name: h('span', { class: 'hb-w-name' }), count: h('small'), auto: h('small', { class: 'hb-w-auto' }, 'auto'), ammo: h('b'), bar: h('i') };
      r.node = h('div', { class: 'hb-row' }, r.key, h('span', { class: 'hb-w-main' }, r.name, r.count, r.auto), r.ammo, h('span', { class: 'hb-w-ready' }, r.bar));
      this.rows.push(r); this.rowBox.append(r.node); this.onLayout?.();
    }
    for (let i = 0; i < this.rows.length; i++) {
      const r = this.rows[i], w = list[i];
      show(r.node, !!w); if (!w) continue;
      text(r.key, String(w.key)); text(r.name, w.name);
      const dead = w.count > 0 && w.alive === 0, empty = w.ammoMax != null && w.ammo <= 0;
      const fly = w.eta != null; text(r.auto, fly ? `Einschlag in ${Math.max(1, Math.round(w.eta))}\u00a0s` : 'auto'); flag(r.auto, 'is-fly', fly);
      text(r.count, dead ? 'zerstört' : w.count > 1 ? `${w.alive}/${w.count}` : '');
      flag(r.count, 'is-red', w.alive < w.count);
      text(r.ammo, w.ammoMax == null ? '∞' : `${num(w.ammo)} / ${num(w.ammoMax)}`);
      flag(r.ammo, 'is-red', empty || (w.ammoMax != null && w.ammo < w.ammoMax * 0.15));
      show(r.auto, !!w.auto || fly);
      flag(r.node, 'is-on', !!w.selected); flag(r.node, 'is-dead', dead || empty);
      style(r.bar, 'transform', `scaleX(${dead || empty ? 0 : clamp(w.ready ?? 1, 0, 1).toFixed(2)})`); flag(r.node, 'is-ready', w.ready >= 0.995 && !dead && !empty);
    }
  }

  updateWing(w) {
    if (this.hasWing !== !!w) { this.hasWing = !!w; this.onLayout?.(); }
    show(this.wing, !!w); if (!w) return;
    text(this.g.stock, num(w.stock)); text(this.g.out, num(w.out)); text(this.g.order, w.orderName || String(w.order ?? '–'));
  }

  roomId(view) {
    const w = view.walk;
    if (!w) return -1;
    return Number.isInteger(w.roomId) ? w.roomId : Number.isInteger(w.room) ? w.room : -1;
  }

  updateWalk(view) {
    const w = view.walk, id = this.roomId(view), r = id >= 0 ? view.ship?.rooms.find((q) => q.id === id) : null, u = this.w;
    text(u.room, typeof w.room === 'string' ? w.room : r?.name || 'Gang');
    const no = id >= 0 && this.plan.model ? this.plan.model.roomDeck[id] : 0;
    text(u.deck, no ? `Deck ${no}` : w.deck == null ? '' : /^\d+$/.test(String(w.deck)) ? `Deck ${w.deck}` : String(w.deck));
    const p = w.pressure;
    u.pressure.set(p < 1 ? 'Vakuum' : `${num(p)}\u00a0kPa`, p < 50);
    u.oxygen.set(w.oxygen, 0.3, 0.6);
    text(this.prompt, w.prompt || ''); show(this.prompt, !!w.prompt);
  }

  updateAlerts(view) {
    const s = view.ship, cd = s ? s.countdown : null;
    const on = cd != null && view.mode !== 'spectate';
    show(this.count, on); if (on) text(this.countNum, clock(cd));
    let n = 0, near = 1e9, torps = 0;
    for (const c of view.contacts || []) if (c.side !== 0 && (c.kind === 'missile' || c.kind === 'torpedo') && c.dist < 6000) { n++; if (c.kind === 'torpedo') torps++; near = Math.min(near, c.dist); }
    const warn = n > 0 && (view.mode === 'ship' || view.mode === 'fighter');
    show(this.missiles, warn);
    if (warn) {
      const m = n - torps, parts = [];
      if (torps) parts.push(torps === 1 ? '1 Torpedo' : `${torps} Torpedos`);
      if (m) parts.push(m === 1 ? '1 Rakete' : `${m} Raketen`);
      text(this.missiles, `${parts.join(' und ')} im Anflug, noch ${metres(near)}${view.cue || ''}`);
      flag(this.missiles, 'is-close', near < 1500);
    }
    show(this.note, view.mode === 'spectate');
    if (view.mode === 'spectate') text(this.note, view.note || 'Dein Schiff ist zerstört. Du schaust zu.');
    if (view.mode !== 'walk') show(this.prompt, false);
  }
}
