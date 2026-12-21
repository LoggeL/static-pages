import { h, text, show, num, pct, clock, choice, slider, fitCanvas } from './dom.js';
import { DeckPlan, drawElevation } from './deckplan.js';

const KEYS = [
  ['Steuern', [[['Maus'], 'Zielen'], [['W', 'S'], 'Schub vor, zurück'], [['A', 'D'], 'Nach links, rechts drehen'], [['R', 'F'], 'Nase hoch, runter'], [['Q', 'E'], 'Rollen'], [['Umschalt'], 'Nachbrenner'], [['X'], 'Flughilfe an, aus']]],
  ['Kämpfen', [[['Linksklick'], 'Feuern'], [['Rechtsklick'], 'Heranzoomen'], [['1', '2', '3', '4'], 'Waffengruppe'], [['T'], 'Ziel im Fadenkreuz wählen'], [['G'], 'Raketen starten'], [['H'], 'Torpedos starten']]],
  ['Jäger', [[['J'], 'Staffel starten'], [['K'], 'Befehl an die Staffel'], [['V'], 'Selbst einen Jäger fliegen']]],
  ['Schiff und Ansicht', [[['Tab'], 'Schadensabwehr'], [['B'], 'Durchs Schiff gehen'], [['C'], 'Kamera wechseln'], [['Mausrad'], 'Abstand der Kamera'], [['Esc'], 'Pause']]],
];

export function settingsPanel(settings, onChange, onBack) {
  const set = (k) => (v) => onChange(k, v);
  const quality = choice('Grafik', [[0, 'Niedrig'], [1, 'Mittel'], [2, 'Hoch']], settings.quality, set('quality'));
  const volume = slider('Lautstärke', settings.volume, { onInput: set('volume') });
  const sens = slider('Mausempfindlichkeit', settings.sensitivity, { min: 0.2, max: 3, step: 0.05, onInput: set('sensitivity'), format: (v) => `${Math.round(v * 100)}\u00a0%` });
  const shake = slider('Kamerawackeln', settings.shake, { onInput: set('shake') });
  return h('section', { class: 'hb-panel hb-settings', role: 'dialog', 'aria-label': 'Einstellungen' }, h('h2', null, 'Einstellungen'), quality.node, volume.node, sens.node, shake.node,
    h('button', { type: 'button', class: 'hb-btn', onclick: onBack }, 'Zurück'));
}

export function controlsPanel(onBack) {
  return h('section', { class: 'hb-panel hb-controls', role: 'dialog', 'aria-label': 'Steuerung' }, h('h2', null, 'Steuerung'),
    h('div', { class: 'hb-keys' }, KEYS.map(([title, rows]) => h('div', null, h('h3', null, title), h('dl', null, rows.map(([keys, what]) => h('div', null, h('dt', null, keys.map((k) => h('kbd', null, k))), h('dd', null, what))))))),
    h('button', { type: 'button', class: 'hb-btn', onclick: onBack }, 'Zurück'));
}

/** Loading: the side elevation of the chosen ship is drawn from stern to bow. */
export class Loading {
  constructor(classes) {
    this.classes = classes; this.canvas = h('canvas', { 'aria-hidden': 'true' }); this.ctx = this.canvas.getContext('2d');
    this.what = h('p'); this.value = h('b'); this.title = h('h2');
    this.bar = h('div', { class: 'hb-load-line', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-label': 'Laden' });
    this.stage = h('div', { class: 'hb-load-stage' }, this.canvas);
    this.node = h('div', { class: 'hb-loading' }, this.title, this.stage, h('div', { class: 'hb-load-text' }, this.what, this.value), this.bar);
    this.progress = 0;
  }

  set(progress, what, ship, title) {
    this.progress = Math.min(1, Math.max(0, progress || 0)); this.ship = ship;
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
  constructor(on, openSettings, openControls) {
    this.first = h('button', { type: 'button', class: 'hb-start', onclick: () => on.resume?.() }, 'Weiter');
    this.node = h('div', { class: 'hb-veil hb-pause' }, h('section', { class: 'hb-panel', role: 'dialog', 'aria-label': 'Pause' }, h('h2', null, 'Pause'), this.first,
      h('button', { type: 'button', class: 'hb-btn', onclick: openSettings }, 'Einstellungen'), h('button', { type: 'button', class: 'hb-btn', onclick: openControls }, 'Steuerung'),
      h('button', { type: 'button', class: 'hb-btn', onclick: () => on.quit?.() }, 'Gefecht verlassen')));
  }
}

export class End {
  constructor(on, classes) {
    this.classes = classes;
    this.title = h('h2'); this.sub = h('p'); this.rows = h('dl');
    this.canvas = h('canvas', { role: 'img', 'aria-label': 'Zustand des Schiffs am Ende' }); this.plan = new DeckPlan(this.canvas, { compact: true });
    this.planTitle = h('h3');
    this.first = h('button', { type: 'button', class: 'hb-start', onclick: () => on.again?.() }, 'Noch einmal');
    this.stage = h('div', { class: 'hb-end-plan' }, this.planTitle, this.canvas);
    this.node = h('div', { class: 'hb-veil hb-end' }, h('section', { class: 'hb-panel', role: 'dialog', 'aria-label': 'Ergebnis' }, h('header', null, this.title, this.sub), h('div', { class: 'hb-end-body' }, this.rows, this.stage),
      h('div', { class: 'hb-actions' }, this.first, h('button', { type: 'button', class: 'hb-btn', onclick: () => on.quit?.() }, 'Zum Menü'))));
  }

  set(st, ship) {
    text(this.title, st.won ? 'Sieg' : 'Niederlage'); this.node.classList.toggle('is-lost', !st.won);
    const name = st.ship?.name || this.classes[st.ship]?.name || st.ship || ship?.name || '';
    text(this.sub, st.won ? `Der Gegner ist geschlagen. Das Gefecht dauerte ${clock(st.time)}\u00a0Minuten.` : `Dein Verband ist verloren. Das Gefecht dauerte ${clock(st.time)}\u00a0Minuten.`);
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
