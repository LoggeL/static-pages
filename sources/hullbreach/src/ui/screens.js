import { h, text, show, num, pct, clock, choice, slider, fitCanvas } from './dom.js';
import { DeckPlan, drawElevation } from './deckplan.js';
import { PLANS, TIPS, rich } from './tips.js';

const KEYS = [
  ['Steuern', [[['Maus'], 'Zielen'], [['W', 'S'], 'Schub vor, zurück'], [['A', 'D'], 'Nach links, rechts drehen'], [['R', 'F'], 'Nase hoch, runter'], [['Q', 'E'], 'Rollen'], [['Umschalt'], 'Nachbrenner'], [['X'], 'Flughilfe an, aus']]],
  ['Kämpfen', [[['Linksklick'], 'Feuern'], [['Rechtsklick'], 'Heranzoomen'], [['1', '2', '3', '4'], 'Waffengruppe'], [['T'], 'Ziel im Fadenkreuz wählen'], [['G'], 'Raketensalve auf das Ziel'], [['H'], 'Torpedo auf das Ziel'], [['N'], 'Täuschkörper'], [['P'], 'Minen legen']]],
  ['Schilde und Energie', [[['←'], 'Energie auf die Schilde'], [['↑'], 'Energie auf den Antrieb'], [['→'], 'Energie auf die Waffen'], [['↓'], 'Energie gleichmäßig'], [['5', '6'], 'Schild Bug, Heck verstärken'], [['7', '8'], 'Schild Backbord, Steuerbord']]],
  ['Jäger und Entern', [[['J'], 'Staffel starten'], [['K'], 'Befehl an die Staffel'], [['V'], 'Selbst einen Jäger fliegen'], [['L'], 'Enterkommando auf das Ziel']]],
  ['Schiff', [[['Tab'], 'Schadensabwehr'], [['B'], 'Durchs Schiff gehen'], [['Enter'], 'Heimsprung nach dem Sieg'], [['U'], 'Übungsleiste (in der Übung)'], [['Esc'], 'Pause']]],
  ['Ansicht', [[['C'], 'Kamera wechseln'], [['Mausrad'], 'Abstand der Kamera'], [['I'], 'Kommandosicht von oben'], [['M'], 'Taktikkarte und Befehle'], [['O'], 'Fotomodus']]],
];

export function settingsPanel(settings, onChange, onBack) {
  const set = (k) => (v) => onChange(k, v);
  const quality = choice('Grafik', [['auto', 'Automatisch'], [0, 'Niedrig'], [1, 'Mittel'], [2, 'Hoch']], settings.auto ? 'auto' : settings.quality, (v) => { onChange('auto', v === 'auto' ? 1 : 0); if (v !== 'auto') onChange('quality', v); });
  const dynamic = choice('Auflösung', [[1, 'Dynamisch'], [0, 'Fest']], settings.dynamic, set('dynamic'));
  const volume = slider('Lautstärke', settings.volume, { onInput: set('volume') });
  const sens = slider('Mausempfindlichkeit', settings.sensitivity, { min: 0.2, max: 3, step: 0.05, onInput: set('sensitivity'), format: (v) => `${Math.round(v * 100)}\u00a0%` });
  const shake = slider('Kamerawackeln', settings.shake, { onInput: set('shake') });
  return h('section', { class: 'hb-panel hb-settings', role: 'dialog', 'aria-label': 'Einstellungen' }, h('h2', null, 'Einstellungen'), quality.node, dynamic.node, volume.node, sens.node, shake.node,
    h('button', { type: 'button', class: 'hb-btn', onclick: onBack }, 'Zurück'));
}

export function controlsPanel(onBack) {
  return h('section', { class: 'hb-panel hb-controls', role: 'dialog', 'aria-label': 'Steuerung' }, h('h2', null, 'Steuerung'),
    h('div', { class: 'hb-keys' }, KEYS.map(([title, rows]) => h('div', null, h('h3', null, title), h('dl', null, rows.map(([keys, what]) => h('div', null, h('dt', null, keys.map((k) => h('kbd', null, k))), h('dd', null, what))))))),
    h('button', { type: 'button', class: 'hb-btn', onclick: onBack }, 'Zurück'));
}

/** Loading and briefing: the side elevation of the chosen ship is drawn from stern to bow, below it how to fight with it. */
export class Loading {
  constructor(classes, on) {
    this.classes = classes; this.canvas = h('canvas', { 'aria-hidden': 'true' }); this.ctx = this.canvas.getContext('2d');
    this.what = h('p'); this.value = h('b'); this.title = h('h2');
    this.bar = h('div', { class: 'hb-load-line', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'Laden' });
    this.stage = h('div', { class: 'hb-load-stage' }, this.canvas);
    this.planTitle = h('h3'); this.planList = h('ol');
    this.tipGroup = h('span'); this.tipTitle = h('strong'); this.tipText = h('p');
    this.tip = Math.floor(Math.random() * TIPS.length);
    const step = (d) => () => this.showTip(this.tip + d);
    this.start = h('button', { type: 'button', class: 'hb-start', onclick: () => on.begin?.() }, 'Gefecht beginnen');
    this.back = h('button', { type: 'button', class: 'hb-btn', onclick: () => on.quit?.() }, 'Zum Menü');
    this.text = h('div', { class: 'hb-load-text' }, this.what, this.value);
    this.ready = h('div', { class: 'hb-actions hb-load-go' }, this.start, this.back);
    this.taskTitle = h('h3'); this.taskText = h('div'); this.task = h('section', { class: 'hb-brief-task', 'aria-label': 'Auftrag' }, this.taskTitle, this.taskText);
    this.node = h('div', { class: 'hb-loading' }, this.title, this.stage,
      h('div', { class: 'hb-load-foot' }, this.text, this.bar, this.ready),
      this.briefBox = h('div', { class: 'hb-brief' }, this.task, h('section', { class: 'hb-plan-card', 'aria-label': 'Vorgehen' }, this.planTitle, this.planList),
        h('section', { class: 'hb-tip', 'aria-label': 'Tipp', 'aria-live': 'polite' }, h('h3', null, this.tipGroup, h('span', { class: 'hb-tip-nav' }, h('button', { type: 'button', class: 'hb-step-btn', 'aria-label': 'Voriger Tipp', onclick: step(-1) }, '‹'), h('button', { type: 'button', class: 'hb-step-btn', 'aria-label': 'Nächster Tipp', onclick: step(1) }, '›'))), this.tipTitle, this.tipText)));
    this.progress = 0; this.setReady(false);
  }

  showTip(i) {
    const n = TIPS.length; this.tip = ((i % n) + n) % n; const [g, t, d] = TIPS[this.tip];
    text(this.tipGroup, `Tipp ${this.tip + 1} von ${n}: ${g}`); text(this.tipTitle, t); this.tipText.replaceChildren(...rich(d));
  }

  setReady(on) { this.isReady = on; if (on) this.progress = 1; show(this.ready, on); show(this.text, !on); show(this.bar, !on); }

  set(progress, what, ship, title, brief = {}) {
    this.progress = Math.min(1, Math.max(0, progress || 0));
    if (brief !== this.brief) { this.brief = brief; show(this.task, !!brief.text); this.briefBox.classList.toggle('has-task', !!brief.text); text(this.taskTitle, brief.title || ''); this.taskText.replaceChildren(...(brief.text || []).map((x) => h('p', null, x))); text(this.start, brief.start || 'Gefecht beginnen'); }
    if (this.isReady || this.ship !== ship || !this.planList.firstChild) {
      this.setReady(false); this.showTip(this.tip + 1); const p = PLANS[ship];
      text(this.planTitle, `${this.classes[ship].kind}: ${p[0]}`); this.planList.replaceChildren(...p[1].map((x) => h('li', null, h('span', null, ...rich(x)))));
    }
    this.ship = ship;
    text(this.what, what || ''); text(this.value, pct(this.progress)); text(this.title, title);
    this.bar.setAttribute('aria-valuenow', Math.round(this.progress * 100));
    this.bar.style.setProperty('--v', this.progress);
    this.draw();
  }

  draw() {
    if (this.node.hidden || !this.ship) return;
    const w = this.stage.clientWidth, hgt = this.stage.clientHeight;
    if (!w || !hgt) return;
    const dpr = fitCanvas(this.canvas, w, hgt), { ctx } = this;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, hgt);
    drawElevation(ctx, this.classes[this.ship], 4, 4, w - 8, hgt - 8, this.progress);
  }
}

export class Pause {
  constructor(on, openSettings, openControls, openTactics) {
    this.first = h('button', { type: 'button', class: 'hb-start', onclick: () => on.resume?.() }, 'Weiter');
    this.node = h('div', { class: 'hb-veil hb-pause' }, h('section', { class: 'hb-panel', role: 'dialog', 'aria-label': 'Pause' }, h('h2', null, 'Pause'), this.first,
      h('button', { type: 'button', class: 'hb-btn', onclick: openSettings }, 'Einstellungen'), h('button', { type: 'button', class: 'hb-btn', onclick: openControls }, 'Steuerung'), h('button', { type: 'button', class: 'hb-btn', onclick: openTactics }, 'Taktik'),
      this.leave = h('button', { type: 'button', class: 'hb-btn', onclick: () => on.leave?.() }, 'Gefecht verlassen')));
  }
}

export class End {
  constructor(on, classes) {
    this.classes = classes;
    this.title = h('h2'); this.sub = h('p'); this.rows = h('dl');
    this.canvas = h('canvas', { role: 'img', 'aria-label': 'Zustand des Schiffs am Ende' }); this.plan = new DeckPlan(this.canvas, { compact: true });
    this.planTitle = h('h3');
    this.first = h('button', { type: 'button', class: 'hb-start', onclick: () => (this.next ? this.next.run() : on.again?.()) }, 'Noch einmal');
    this.stage = h('div', { class: 'hb-end-plan' }, this.planTitle, this.canvas); this.goals = h('ul', { class: 'hb-goals', 'aria-label': 'Ziele' }); this.right = h('div', { class: 'hb-end-right' }, this.goals, this.stage); this.on = on;
    this.node = h('div', { class: 'hb-veil hb-end' }, h('section', { class: 'hb-panel', role: 'dialog', 'aria-label': 'Ergebnis' }, h('header', null, this.title, this.sub), h('div', { class: 'hb-end-body' }, this.rows, this.right),
      h('div', { class: 'hb-actions' }, this.first, this.stay = h('button', { type: 'button', class: 'hb-btn', onclick: () => on.stay?.() }, 'Weiterfliegen'), h('button', { type: 'button', class: 'hb-btn', onclick: () => on.quit?.() }, 'Zum Menü'))));
  }

  set(st, ship) {
    show(this.stay, !!st.stay);
    text(this.title, st.won ? 'Sieg' : 'Niederlage'); this.node.classList.toggle('is-lost', !st.won);
    const name = st.ship?.name || this.classes[st.ship]?.name || st.ship || ship?.name || '';
    text(this.sub, st.won ? `Der Gegner ist geschlagen. Das Gefecht dauerte ${clock(st.time)}\u00a0Minuten.` : `Dein Verband ist verloren. Das Gefecht dauerte ${clock(st.time)}\u00a0Minuten.`);
    // a mission brings its own words, its objectives and perhaps another way to go on: { title, headline, note, objectives: [{ text, state, optional }], next: { text, run } }
    const m = st.mission; this.next = m?.next || null; text(this.first, this.next?.text || 'Noch einmal'); show(this.goals, !!m); this.node.classList.toggle('has-goals', !!m);
    if (m) { text(this.title, m.headline || (st.won ? 'Auftrag erfüllt' : 'Auftrag gescheitert')); text(this.sub, `${m.title}, ${clock(st.time)}\u00a0Minuten. ${m.note ? m.note.replace(/[^.]$/, '$&.') : ''}`); this.goals.replaceChildren(...m.objectives.map((o) => h('li', { class: `is-${o.state}${o.optional ? ' is-extra' : ''}` }, h('i'), h('span', null, o.text), h('b', null, { done: 'erfüllt', failed: 'verfehlt', open: 'offen' }[o.state])))); if (m.endless) this.node.classList.remove('is-lost'); }
    const rate = st.shots > 0 ? ` (${pct(st.hits / st.shots)})` : '', rows = [];
    const add = (label, v) => { if (v != null && v !== '') rows.push(h('div', null, h('dt', null, label), h('dd', null, v))); };
    const n = (v) => (Number.isFinite(v) ? num(v) : null);
    add('Abschüsse', n(st.kills)); add('Eigene Verluste', n(st.losses));
    if (Number.isFinite(st.hits)) add('Treffer', st.hits <= st.shots ? `${num(st.hits)} von ${num(st.shots)}${rate}` : num(st.hits));
    add('Gefallene Besatzung', n(st.crewLost)); add('Lecks', n(st.breaches));
    add('Verlorene Teile', typeof st.damage === 'string' ? st.damage : n(st.damage));
    this.rows.replaceChildren(...rows);
    show(this.stage, !!ship?.plan);
    text(this.planTitle, ship?.plan ? `${name || ship.name} am Ende des Gefechts` : '');
    this.ship = ship?.plan ? ship : null;
    this.resize();
  }

  resize() {
    if (this.node.hidden || !this.ship) return;
    const fs = parseFloat(getComputedStyle(this.stage).fontSize);
    this.plan.setSize(this.stage.clientWidth - 2, Math.min(fs * 17, window.innerHeight * 0.42), fs);
    this.plan.invalidate(); this.plan.update(this.ship, performance.now());
  }
}
