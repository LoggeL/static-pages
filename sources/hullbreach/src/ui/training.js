import { CLASSES, ORDER } from '../ship/classes.js';
import { OPTIONS } from '../missions/training.js';
import { h, text, flag, show } from './dom.js';

const LEVELS = [['easy', 'Leicht'], ['normal', 'Normal'], ['hard', 'Schwer']], COUNTS = [1, 2, 3, 4].map((n) => [n, String(n)]), SHIPS = ORDER.map((id) => [id, CLASSES[id].kind]);
const CSS = `
.hb.has-overlay.has-training .hb-hud { opacity: 1; } .has-training :is(.hb-right, .hb-fleet, .hb-board) { visibility: hidden; }
.hb-tr { position: absolute; right: 0; top: 0; bottom: 0; width: 22em; overflow-y: auto; scrollbar-width: thin; padding: 1em var(--edge) 1.1em 1.4em; background: rgba(6,9,13,.86); border-left: 1px solid rgba(236,231,220,.4); }
.hb-tr header { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: .5em; }
.hb-tr header h2 { font-size: 1.5em; line-height: 1.15; } .hb-tr header kbd { margin-right: .5em; }
.hb-tr h3 { margin: .85em 0 .2em; padding-bottom: .15em; font-size: 1em; color: var(--soft); border-bottom: 1px solid rgba(236,231,220,.35); }
.hb-tr-row { position: relative; display: flex; align-items: baseline; gap: .65em; width: 100%; padding: .14em 0; line-height: 1.42; text-align: left; }
button.hb-tr-row:hover::before { content: ""; position: absolute; inset: 0 -.6em; background: rgba(236,231,220,.12); }
.hb-tr-row > * { position: relative; }
.hb-tr-row > i { flex: 0 0 .72em; height: .72em; top: .04em; border: 1px solid rgba(236,231,220,.85); }
.hb-tr-row[aria-pressed=true] > i { background: var(--amber); border-color: var(--amber); } .hb-tr-row[aria-pressed=true] { color: var(--amber); }
.hb-tr-less > i { border: 0; } .hb-tr-less.is-done > i::after { content: ""; position: absolute; left: .2em; top: -.08em; width: .28em; height: .6em; border: solid var(--ink); border-width: 0 2px 2px 0; transform: rotate(40deg); }
.hb-tr-less.is-on { color: var(--amber); } .hb-tr-less > b { margin-left: auto; color: var(--soft); } .hb-tr-less.is-on > b { color: var(--amber); }
.hb-tr-act > span { border-bottom: 1px solid rgba(236,231,220,.55); }
.hb-tr-step { display: flex; align-items: center; padding: .12em 0; line-height: 1.42; } .hb-tr-step > span:first-child { color: var(--soft); margin-right: auto; }
.hb-tr-step button { width: 1.7em; line-height: 1.42; text-align: center; } .hb-tr-step button:hover { background: rgba(236,231,220,.14); } .hb-tr-step b { min-width: 6.4em; text-align: center; }
.hb-tr-go { display: flex; gap: .6em; margin-top: .35em; } .hb-tr-go .hb-btn { flex: 1 1 auto; min-height: 0; padding: .18em .5em; white-space: nowrap; text-align: center; }
.hb-tr .is-off { opacity: .5; }
.hb-tr-hint { padding: .1em 0; line-height: 1.4; } .hb-tr-hint kbd { margin-right: .5em; }
.hb-tr-strip { padding: .5em .8em .6em; background: rgba(4,6,9,.72); border: 1px solid rgba(240,166,60,.65); line-height: 1.4; text-wrap: pretty; }
.hb-tr-strip strong { display: block; color: var(--amber); }
@media (max-height: 640px), (max-width: 900px) {
  .hb-tr { width: 40em; padding-block: .6em; } .hb-tr-cols { display: grid; grid-template-columns: 1fr 1.25fr; gap: 0 1.8em; } .hb-tr header { margin-bottom: .2em; } .hb-tr header h2 { font-size: 1.25em; } .hb-tr h3 { margin-top: .4em; } .hb-tr-half > h3:first-child { margin-top: 0; } .has-training :is(.hb-comms, .hb-own) { visibility: hidden; } .hb-tr-hint.is-lesson { display: none; }
  .hb-tr-row, .hb-tr-step { padding-block: .02em; } .hb-tr-strip { padding: .25em .6em .35em; line-height: 1.3; } .hb-tr-go { margin-top: .2em; }
}
`;

/** ‹ value ›, for lists that are too long to stand side by side. */
function stepper(label, items, value) {
  const out = h('b'), api = { value, node: null, set(v) { api.value = v; text(out, items.find((x) => x[0] === v)[1]); } }, go = (d) => () => { const i = items.findIndex((x) => x[0] === api.value); api.set(items[(i + d + items.length) % items.length][0]); };
  api.node = h('div', { class: 'hb-tr-step', role: 'group', 'aria-label': label }, h('span', null, label), h('button', { type: 'button', 'aria-label': `${label}: zurück`, onclick: go(-1) }, '‹'), out, h('button', { type: 'button', 'aria-label': `${label}: weiter`, onclick: go(1) }, '›')); api.set(value); return api;
}
const act = (label, onclick) => h('button', { type: 'button', class: 'hb-tr-row hb-tr-act', onclick }, h('span', null, label));

/** The bar of the training ground, the hint in the objective block and the instruction beside the plan of damage control. on: { lesson(id), repair, reset, option(key, on), swap(id), call(id, n, level), dismiss, close }. */
export class TrainingBar {
  constructor(ui, on) {
    this.ui = ui; ui.addStyle('training', CSS); this.shown = -1; this.t = 0; this.lessons = h('div'); this.rows = new Map();
    this.toggles = OPTIONS.map(([k, name]) => { const b = h('button', { type: 'button', class: 'hb-tr-row', 'aria-pressed': 'false', onclick: () => on.option(k, b.getAttribute('aria-pressed') !== 'true') }, h('i'), h('span', null, name)); return [k, b]; }); const [ammo, safe, fire, nature] = this.toggles.map((x) => x[1]);
    this.ship = stepper('Klasse', SHIPS, ORDER[0]); this.foe = stepper('Klasse', SHIPS, ORDER[1]); this.count = stepper('Anzahl', COUNTS, 1); this.level = stepper('Können', LEVELS, 'normal'); this.on = on;
    this.away = h('button', { type: 'button', class: 'hb-btn', onclick: on.dismiss }, 'Entfernen');
    this.node = h('section', { class: 'hb-tr', role: 'dialog', 'aria-label': 'Übungsleiste' }, h('header', null, h('h2', null, 'Übung'), h('button', { type: 'button', class: 'hb-link', onclick: on.close }, h('kbd', null, 'U'), 'schließen')), h('div', { class: 'hb-tr-cols' },
      h('div', { class: 'hb-tr-half' }, h('h3', null, 'Lektionen'), this.lessons, h('h3', null, 'Ziele'), act('Ziele zurücksetzen', on.reset), fire, nature),
      h('div', { class: 'hb-tr-half' }, h('h3', null, 'Eigenes Schiff'), act('Reparieren und aufmunitionieren', on.repair), ammo, safe, h('h3', null, 'Schiff wechseln'), this.ship.node, h('div', { class: 'hb-tr-go' }, h('button', { type: 'button', class: 'hb-btn', onclick: () => on.swap(this.ship.value) }, 'Übernehmen')),
        h('h3', null, 'Gegner rufen'), this.foe.node, this.count.node, this.level.node, h('div', { class: 'hb-tr-go' }, h('button', { type: 'button', class: 'hb-btn', onclick: () => on.call(this.foe.value, this.count.value, this.level.value) }, 'Rufen'), this.away))));
    this.node.addEventListener('click', (e) => e.target.closest('button')?.blur());                    // Space and Enter belong to the ship again
    this.hintText = h('span'); this.hint = h('p', { class: 'hb-tr-hint' }, h('kbd', null, 'U'), this.hintText); this.stripHead = h('strong'); this.stripText = h('span'); this.strip = h('p', { class: 'hb-tr-strip', role: 'status' }, this.stripHead, this.stripText);
    for (const n of [this.node, this.hint, this.strip]) show(n, false); ui.stage.append(this.node); ui.damage.node.querySelector('aside').lastElementChild.before(this.strip);
  }

  /** The hint stands below the objectives of the mission block. */
  attach(list, ground, classId) { this.shown = -1; show(this.hint, !!ground); if (ground) { list.after(this.hint); this.ship.set(classId); this.level.set(ground.level); } else { show(this.strip, false); this.open(false); } this.ui.dirty = true; }
  open(on) { show(this.node, on); this.ui.node.classList.toggle('has-training', on); }

  update(ground, dt) {
    if ((this.t -= dt) > 0) return; this.t = .2; const L = ground.lesson, m = ground.m, strip = !!L && this.ui.damageOpen, say = m.radio[0]; show(this.strip, strip); if (strip) { text(this.stripHead, m.title); text(this.stripText, L.wait && say ? say.text : m.objectives[0]?.text || ''); }
    flag(this.hint, 'is-lesson', !!L); text(this.hintText, L ? 'Lektion abbrechen, wechseln' : 'Lektionen, Ziele, Reparatur'); if (this.node.hidden) return; flag(this.away, 'is-off', !ground.guests()); if (this.shown === ground.version) return; this.shown = ground.version;
    const list = ground.list(); this.lessons.replaceChildren(...list.map((l) => {
      let r = this.rows.get(l.id); if (!r) { const state = h('b'); r = { state, node: h('button', { type: 'button', class: 'hb-tr-row hb-tr-less', onclick: () => this.on.lesson(l.id) }, h('i'), h('span', null, l.name), state) }; this.rows.set(l.id, r); }
      const on = L?.def === l, done = ground.done.has(l.id); flag(r.node, 'is-on', on); flag(r.node, 'is-done', done); text(r.state, on ? 'abbrechen' : ''); r.node.setAttribute('aria-label', `${l.name}${done ? ', geschafft' : ''}${on ? ', abbrechen' : ''}`); return r.node;
    })); for (const [k, b] of this.toggles) b.setAttribute('aria-pressed', String(ground.opts[k]));
  }
}
