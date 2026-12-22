import * as C from '../campaign.js';
import { MAPS } from '../maps.js';
import { STORY } from '../missions/story.js';
import { CLASSES } from '../ship/classes.js';
import { choice, flag, h, pct, show, text } from './dom.js';

const CSS = `
.hb-camp { position: absolute; inset: 0; display: grid; grid-template-rows: auto minmax(0, 1fr); padding: 1.1em var(--edge) 1.3em; gap: 1.2em; text-shadow: 0 0 3px rgba(0,0,0,.9); }
.hb-stage > .hb-camp { pointer-events: none; }
.hb-camp.is-map { background: var(--ground); }
.hb-camp.is-yard { background: linear-gradient(to right, rgba(5,7,10,.93), rgba(5,7,10,.8) 24em, transparent 38em), linear-gradient(to left, rgba(5,7,10,.93), rgba(5,7,10,.8) 24em, transparent 38em); }
.hb-camp-head { display: flex; align-items: baseline; gap: 1.8em; pointer-events: auto; }
.hb-camp-head h1 { font-size: 1.9em; line-height: 1.1; }
.hb-camp-head .hb-link { color: var(--soft); } .hb-camp-head .hb-link[aria-pressed=true] { color: var(--amber); border-bottom-color: var(--amber); }
.hb-camp-stock { margin-left: auto; color: var(--soft); } .hb-camp-stock b { color: var(--ink); font-size: 1.35em; margin-left: .35em; }
.hb-camp-map { min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 27em; gap: 3em; }
.hb-chart { position: relative; min-height: 0; border: 1px solid var(--line); }
.hb-chart svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.hb-chart line { stroke: rgba(236,231,220,.4); stroke-width: 1; } .hb-chart line.is-ahead { stroke-dasharray: 2 5; } .hb-chart line.is-border { stroke: rgba(236,231,220,.3); stroke-dasharray: 9 7; }
.hb-chart circle { fill: rgba(236,231,220,.42); }
.hb-camp-land { position: absolute; bottom: .7em; color: var(--soft); white-space: nowrap; }
.hb-node { position: absolute; width: 0; height: 0; pointer-events: auto; }
.hb-node > i { position: absolute; left: -.5em; top: -.5em; width: 1em; height: 1em; border-radius: 50%; border: 1px solid var(--ink); background: var(--ground); }
.hb-node > span { position: absolute; left: 0; top: .75em; transform: translateX(-50%); white-space: nowrap; text-align: center; line-height: 1.25; padding: .1em .3em; background: var(--ground); } .hb-node small { display: block; }
.hb-node::after { content: ""; position: absolute; left: -2.4em; right: -2.4em; top: -1.1em; bottom: -3.2em; }
.hb-node.is-ahead { color: var(--soft); } .hb-node.is-ahead > i { border-color: rgba(236,231,220,.5); }
.hb-node.is-won > i { background: var(--ink); } .hb-node.is-lost > i { border-color: var(--red); background: linear-gradient(45deg, var(--ground) 42%, var(--red) 42% 58%, var(--ground) 58%); }
.hb-node.is-now > i { border: 2px solid var(--amber); box-shadow: 0 0 0 .32em var(--ground), 0 0 0 calc(.32em + 1px) var(--amber); } .hb-node.is-now > span { color: var(--amber); top: 1.05em; }
.hb-node[aria-pressed=true] > span { text-decoration: underline; text-underline-offset: .25em; text-decoration-thickness: 1px; }
.hb-node:not([disabled]):hover > i { background: rgba(236,231,220,.5); }
.hb-lage { min-height: 0; display: flex; flex-direction: column; pointer-events: auto; }
.hb-lage-text { min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: rgba(236,231,220,.4) transparent; flex: 0 1 auto; padding-right: .4em; }
.hb-lage h2 { font-size: 1.9em; line-height: 1.15; } .hb-lage h2 + p { color: var(--soft); margin-bottom: .9em; }
.hb-lage-text > div p { line-height: 1.5; text-wrap: pretty; } .hb-lage-text > div p + p { margin-top: .6em; }
.hb-lage-text > section { margin-top: 1.2em; padding-top: .7em; border-top: 1px solid var(--line); } .hb-lage section h3 { color: var(--soft); margin-bottom: .2em; } .hb-lage section p { line-height: 1.45; } .hb-lage .is-red { color: var(--red); }
.hb-lage-do { display: flex; flex-wrap: wrap; align-items: center; gap: .9em; padding-top: 1.3em; }
.hb-camp-yard { min-height: 0; display: grid; grid-template-columns: 25em 25em; justify-content: space-between; gap: 2em; }
.hb-camp-yard > div { min-height: 0; overflow-y: auto; scrollbar-width: thin; scrollbar-color: rgba(236,231,220,.4) transparent; pointer-events: auto; padding-right: .4em; }
.hb-camp-yard h2 { display: flex; align-items: baseline; justify-content: space-between; gap: 1em; border-bottom: 1px solid var(--line); padding-bottom: .25em; } .hb-camp-yard h2 strong { font-size: 1.45em; } .hb-camp-yard h2 span { color: var(--soft); }
.hb-camp-yard h2:not(:first-child) { margin-top: 1.4em; }
.hb-camp-row { display: flex; align-items: baseline; gap: .8em; width: 100%; padding: .34em 0; border-bottom: 1px solid rgba(236,231,220,.16); }
.hb-camp-row > b:last-child { margin-left: auto; white-space: nowrap; min-width: 5.6em; text-align: right; }
.hb-camp-row small { white-space: nowrap; } .hb-camp-row.is-ship { gap: .6em; } .hb-camp-row.is-ship > span:first-child { min-width: 5.4em; } .hb-camp-row.is-ship > small { min-width: 5.2em; }
.hb-camp-row .is-worn { color: var(--amber); } .hb-camp-row .is-bad { color: var(--red); }
button.hb-camp-row:hover:not([disabled]) { background: rgba(236,231,220,.1); } button.hb-camp-row[disabled] { cursor: default; } button.hb-camp-row[disabled] > b:last-child { color: var(--soft); opacity: .75; } button.hb-camp-row:not([disabled]) > b:last-child { color: var(--amber); }
.hb-steps { display: inline-flex; gap: .22em; } .hb-steps i { width: .95em; height: .5em; border: 1px solid rgba(236,231,220,.75); } .hb-steps i.is-on { background: var(--ink); }
.hb-camp-row > span:first-child { min-width: 9.6em; }
.hb-camp-new { align-self: center; justify-self: center; max-width: 42em; display: grid; gap: 1.5em; justify-items: start; pointer-events: auto; } .hb-camp-new h2 { font-size: 2.6em; line-height: 1.1; } .hb-camp-new p { line-height: 1.5; text-wrap: pretty; } .hb-camp-new div p + p { margin-top: .6em; }
@media (max-width: 1100px) { .hb-camp-map { grid-template-columns: minmax(0, 1fr) 23em; gap: 1.8em; } .hb-camp-yard { grid-template-columns: 23.5em 23.5em; } .hb-camp-row > span:first-child { min-width: 8.6em; } .hb-camp-head { gap: 1.3em; } .hb-node small { display: none; } }
@media (max-width: 900px), (max-height: 470px) {
  .hb-camp { padding-block: .6em .7em; gap: .6em; } .hb-camp-head h1 { font-size: 1.5em; } .hb-camp-map { grid-template-columns: minmax(0, 1fr) 25em; gap: 1.4em; } .hb-lage h2 { font-size: 1.4em; } .hb-lage h2 + p { margin-bottom: .4em; }
  .hb-lage-text > div p, .hb-camp-new p, .hb-lage section p { line-height: 1.34; } .hb-lage-text > div p + p { margin-top: .3em; } .hb-lage-text > section { margin-top: .6em; padding-top: .4em; } .hb-lage-do { padding-top: .6em; } .hb-lage-do .hb-start { font-size: 1.2em; }
  .hb-camp-row { padding: .14em 0; } .hb-camp-yard h2 strong { font-size: 1.2em; } .hb-camp-yard h2:not(:first-child) { margin-top: .6em; } .hb-camp-new { gap: .8em; } .hb-camp-new h2 { font-size: 1.7em; }
}
`;
const LEVELS = [['easy', 'Leicht'], ['normal', 'Normal'], ['hard', 'Schwer']];
const INTRO = ['Hinter dem Ereignishorizont steht ein Sprungtor. Wer es hält, erreicht die Kolonien in Stunden statt in Jahren. Zwanzig Jahre lang haben es die Randflotte und das Direktorat gemeinsam betrieben.', 'Du beginnst mit einer Korvette und einem Begleitschiff. Was einen Auftrag übersteht, kommt mit seinen Schäden in den nächsten. Was verloren geht, bleibt verloren.', 'Zwischen den Aufträgen gibst du Material in der Werft aus: für Reparaturen, Ausbauten, weitere Schiffe und eine größere Klasse.'];
const svg = (tag, a) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in a) n.setAttribute(k, a[k]); return n; };
const p = (x, c) => h('p', c ? { class: c } : null, x), btn = (cls, label, f) => h('button', { type: 'button', class: cls, onclick: f }, label);
const wear = (x) => h('span', { class: x.hull < .7 ? 'is-bad' : x.hull < .9 ? 'is-worn' : '' }, `Rumpf ${pct(x.hull)}`);
const COUNT = ['', '', 'Zwei', 'Drei', 'Vier', 'Fünf', 'Sechs'];

/** Full screen of the campaign over the menu: star chart with briefing, yard with the own ship behind it. go = { launch(options), menu() } */
export class CampaignScreen {
  constructor(ui, go) {
    this.ui = ui; this.go = go; this.open = false; this.tab = 'map'; this.s = null; this.sure = false; this.level = 'normal'; ui.addStyle('campaign', CSS);
    this.tabs = { map: btn('hb-link', 'Sternkarte', () => this.show('map')), yard: btn('hb-link', 'Werft', () => this.show('yard')) }; this.again = btn('hb-link', 'Neu beginnen', () => this.restart()); this.stock = h('b'); this.stockBox = h('span', { class: 'hb-camp-stock', role: 'status' }, 'Material', this.stock);
    this.head = h('header', { class: 'hb-camp-head' }, h('h1', null, 'Feldzug'), this.tabs.map, this.tabs.yard, this.again, btn('hb-link', 'Zum Menü', () => this.close()), this.stockBox); this.body = h('div');
    this.node = h('div', { class: 'hb-camp', role: 'region', 'aria-label': 'Feldzug' }, this.head, this.body); show(this.node, false); ui.stage.append(this.node);
    addEventListener('keydown', (e) => { if (this.open && e.code === 'Escape' && ui.sub.hidden) { e.preventDefault(); e.stopImmediatePropagation(); this.close(); } }, true);
  }

  enter(tab = 'map') { this.s = C.load(); this.open = true; this.picked = null; this.shown = null; show(this.ui.menu.node, false); this.ui.menu.labels.clear(); show(this.node, true); this.show(tab); }
  hide() { this.open = false; show(this.node, false); show(this.ui.menu.node, true); }
  close() { this.hide(); this.go.menu(); }
  restart() { if (!this.sure) { this.sure = true; text(this.again, 'Wirklich neu beginnen?'); return; } C.wipe(); this.s = null; this.show('map'); }

  show(tab) {
    this.tab = tab; this.sure = false; text(this.again, 'Neu beginnen'); const s = this.s, yard = tab === 'yard' && !!s; flag(this.node, 'is-yard', yard); flag(this.node, 'is-map', !yard);
    for (const k in this.tabs) { show(this.tabs[k], !!s && !(k === 'yard' && (s.done || !!s.lost))); this.tabs[k].setAttribute('aria-pressed', String(k === tab)); } show(this.again, !!s); show(this.stockBox, !!s && !s.done); if (s) text(this.stock, String(s.material));
    this.body.className = !s ? 'hb-camp-new' : yard ? 'hb-camp-yard' : 'hb-camp-map'; this.body.replaceChildren(...(!s ? this.newGame() : yard ? this.yard() : this.map()));
    if (yard && this.shown !== s.ship.cls) { this.shown = s.ship.cls; this.ui.on.selectShip?.(s.ship.cls); this.ui.on.cutaway?.(0); } this.ui.focus(this.body.querySelector('.hb-start'));
  }

  newGame() {
    const level = choice('Schwierigkeit', LEVELS, this.level, (v) => { this.level = v; });
    return [h('h2', null, 'Das Tor am Ereignishorizont'), h('div', null, INTRO.map((x) => p(x))), level.node, btn('hb-start', 'Feldzug beginnen', () => { this.s = C.save(C.fresh(this.level)); this.show('map'); })];
  }

  // --- star chart ----------------------------------------------------------------------------------------
  map() {
    const s = this.s, now = C.current(s), done = new Map(s.log.map((l) => [l.id, l])), chart = h('div', { class: 'hb-chart' }), g = svg('svg', { 'aria-hidden': 'true' });
    for (let i = 0, a = 7; i < 90; i++) { a = (a * 16807) % 2147483647; const x = a % 1000 / 10; a = (a * 16807) % 2147483647; g.append(svg('circle', { cx: `${x}%`, cy: `${a % 1000 / 10}%`, r: i % 11 ? .6 : 1.1 })); }
    g.append(svg('line', { class: 'is-border', x1: '64%', y1: '0%', x2: '78%', y2: '100%' }));
    // both possible endings stay on the chart until the story has decided
    const list = STORY.filter((m) => !m.final || done.has(m.id) || (!s.done && (s.flags.gate === undefined || m === now))), known = list.filter((m) => !m.final || done.has(m.id) || m === now), ends = list.filter((m) => !known.includes(m));
    const link = (m, n) => g.append(svg('line', { class: done.has(m.id) && (done.has(n.id) || n === now) ? '' : 'is-ahead', x1: `${m.at[0]}%`, y1: `${m.at[1]}%`, x2: `${n.at[0]}%`, y2: `${n.at[1]}%` }));
    known.forEach((m, i) => { if (i) link(known[i - 1], m); }); for (const m of ends) link(known.at(-1), m); chart.append(g, h('span', { class: 'hb-camp-land', style: 'left:1em' }, 'Randkolonien'), h('span', { class: 'hb-camp-land', style: 'right:1em' }, 'Direktorat'));
    const shown = this.picked && done.has(this.picked) ? this.picked : now?.id;
    for (const m of list) {
      const l = done.get(m.id), hidden = ends.includes(m), b = h('button', { type: 'button', class: `hb-node ${l ? (l.won ? 'is-won' : 'is-lost') : m === now ? 'is-now' : 'is-ahead'}`, style: `left:${m.at[0]}%;top:${m.at[1]}%`, 'aria-pressed': String(m.id === shown), onclick: () => { this.picked = m.id; this.show('map'); } }, h('i'), h('span', null, hidden ? 'offen' : m.name, hidden ? null : h('small', null, m.place)));
      if (!l && m !== now) b.disabled = true; chart.append(b);
    }
    return [chart, this.lage(shown === now?.id ? null : done.get(shown))];
  }

  lage(old) {
    const s = this.s, now = C.current(s), last = s.log.at(-1), report = (l) => [p(l.text, l.won ? '' : 'is-red'), l.lost.length ? p(`Verloren: ${l.lost.join(', ')}.`) : null, l.note ? p(l.note) : null, l.gain ? p(`${l.gain} Material erhalten.`) : null];
    const box = h('div', { class: 'hb-lage-text' }), act = h('div', { class: 'hb-lage-do' }), node = h('div', { class: 'hb-lage' }, box, act);
    if (old) { const m = C.storyOf(old.id); box.append(h('h2', null, m.name), p(m.place), h('div', null, report(old))); act.append(btn('hb-btn', now ? 'Zum nächsten Auftrag' : 'Zum Ende', () => { this.picked = null; this.show('map'); })); return node; }
    if (s.done) { const e = C.epilogue(s); box.append(h('h2', null, e.title), p(`${s.log.filter((l) => l.won).length} von ${s.log.length} Aufträgen erfüllt`), h('div', null, e.text.map((x) => p(x)))); act.append(btn('hb-start', 'Zum Menü', () => this.close())); return node; }
    if (s.lost) {
      const m = C.storyOf(s.lost.id), a = s.lost.after, l = a?.log.at(-1);
      box.append(h('h2', null, m.name), p('Auftrag gescheitert'), h('div', null, p(m.log[1], 'is-red'), p(a ? 'Du kannst den Auftrag mit dem Verband wiederholen, mit dem du hineingegangen bist. Der Gegner ist dann etwas schwächer, deine Schiffe sind etwas besser instand. Oder du nimmst die Niederlage hin, dann geht der Feldzug mit ihren Folgen weiter.' : 'Dieser Auftrag entscheidet den Feldzug. Du kannst ihn mit dem Verband wiederholen, mit dem du hineingegangen bist. Der Gegner ist dann etwas schwächer, deine Schiffe sind etwas besser instand.')));
      if (a) box.append(h('section', null, h('h3', null, 'Folgen der Niederlage'), p(`${l.lost.length ? `Verloren: ${l.lost.join(', ')}.` : 'Kein Schiff verloren.'} ${l.note ? `${l.note} ` : ''}${l.gain} Material.`)));
      act.append(btn('hb-start', 'Wiederholen', () => { this.s = C.save(C.repeat(s)); this.launch(); })); if (a) act.append(btn('hb-btn', 'Niederlage hinnehmen', () => { this.s = C.save(C.accept(s)); this.show('map'); })); return node;
    }
    const fleet = [s.ship, ...s.fleet], worn = fleet.filter((x) => C.wearOf(x)).length, effect = MAPS[now.map]?.effect;
    box.append(h('h2', null, now.name), p(`Auftrag ${s.log.length + 1}, ${now.place}`), h('div', null, now.brief(s).map((x) => p(x)))); if (effect) box.append(h('section', null, h('h3', null, 'Umgebung'), p(effect)));
    box.append(h('section', null, h('h3', null, 'Dein Verband'), p(`${fleet.map((x) => `${x.name} (${CLASSES[x.cls].kind})`).join(', ')}.${worn ? (worn === 1 ? ' Ein Schiff ist beschädigt.' : ` ${COUNT[worn]} Schiffe sind beschädigt.`) : ''}`)));
    if (last) box.append(h('section', null, h('h3', null, 'Letzter Auftrag'), report(last))); act.append(btn('hb-start', 'Auftrag starten', () => this.launch()), btn('hb-btn', `Zur Werft, ${s.material}\u00a0Material`, () => this.show('yard'))); return node;
  }
  launch() { const o = C.optionsOf(this.s); this.hide(); this.go.launch(o); }

  // --- yard ------------------------------------------------------------------------------------------------
  buy(f) {
    const top = [...this.body.children].map((n) => n.scrollTop), at = document.activeElement?.dataset?.id; if (f() === null) return; C.save(this.s); this.show('yard'); top.forEach((y, i) => { this.body.children[i].scrollTop = y; });
    if (at) this.ui.focus([...this.body.querySelectorAll('[data-id]')].find((b) => b.dataset.id === at));
  }
  /** One line that can be bought. */
  row(id, price, f, ...cells) { const b = h('button', { type: 'button', class: 'hb-camp-row', 'data-id': id, onclick: () => this.buy(f) }, ...cells, h('b', null, price === null ? 'fertig' : `${price}\u00a0Material`)); b.disabled = price === null || price > this.s.material; return b; }

  yard() {
    const s = this.s, me = s.ship, c = CLASSES[me.cls], fix = (x, id) => this.row(`fix${id}`, C.repair(s, x), () => C.repair(s, x, true), h('span', null, id ? x.name : 'Instandsetzen'), id ? h('small', null, CLASSES[x.cls].kind) : null, wear(x)), ship = (x) => { const b = fix(x, x.id); b.classList.add('is-ship'); return b; };
    const steps = (n) => h('span', { class: 'hb-steps', role: 'img', 'aria-label': `Stufe ${n} von 3` }, [0, 1, 2].map((i) => h('i', { class: i < n ? 'is-on' : '' })));
    const ups = Object.entries(C.UPGRADES).map(([k, u]) => { const n = me.up[k] || 0; return this.row(k, C.upgrade(s, k), () => C.upgrade(s, k, true), h('span', null, u.name), steps(n), n < 3 ? h('small', null, `+${Math.round((u.f[n + 1] - 1) * 100)}\u00a0%`) : null); });
    const bigger = C.offers(s).filter((id) => C.refit(s, id) !== null), can = s.fleet.length < C.MAX_ESCORTS, title = (x, y) => h('h2', null, h('strong', null, x), y ? h('span', null, y) : null);
    return [
      h('div', null, title(me.name, `${c.kind} ${c.name}`), fix(me, 0), ...ups),
      h('div', null, title('Verband', `${s.fleet.length} von ${C.MAX_ESCORTS} Begleitschiffen`), ...s.fleet.map(ship), s.fleet.length ? null : h('p', { class: 'hb-camp-row' }, 'Du fliegst allein.'),
        ...(can ? [title('Begleitschiff anfordern'), ...C.offers(s).map((id) => this.row(`hire-${id}`, C.hire(s, id), () => C.hire(s, id, true), h('span', null, CLASSES[id].kind), h('small', null, CLASSES[id].name)))] : []),
        ...(bigger.length ? [title('Auf ein größeres Schiff wechseln'), ...bigger.map((id) => this.row(`refit-${id}`, C.refit(s, id), () => C.refit(s, id, true), h('span', null, CLASSES[id].kind), h('small', null, CLASSES[id].name))), h('p', { class: 'hb-camp-row' }, h('small', null, 'Besatzung und Ausbauten ziehen mit um.'))] : [])),
    ];
  }
}
