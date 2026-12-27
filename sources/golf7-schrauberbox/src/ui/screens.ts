/** Loading, title and finished screens. */
import type { GameMode, GameView, UiCallbacks } from '../core/types';
import { append, clock, fill, h, icon, num, svg } from './dom';
import { ICONS } from './icons';
import type { Model } from './model';

/** The negative space in this socket is an open-ended wrench. */
export function garageMark(): SVGSVGElement {
  return svg(
    'svg',
    { viewBox: '0 0 32 32', 'aria-hidden': 'true', fill: 'currentColor', focusable: 'false' },
    svg('path', {
      'fill-rule': 'evenodd',
      d: 'M16 1 29.2 8.5v15L16 31 2.8 23.5v-15ZM20 7.25a5.8 5.8 0 0 0-7 7L7.7 19.6a2.7 2.7 0 0 0 3.8 3.8l5.35-5.35a5.8 5.8 0 0 0 7-7l-3.6 3.6-3.1-.7-.75-3.1Z',
    }),
    svg('circle', { cx: 9.6, cy: 21.5, r: 1 }),
  );
}

const GARAGE = 'M2.5 20V7l9.5-4 9.5 4v13M5.5 18v-3.5l1-1 1.5-4h8l1.5 4 1 1V18zM6.5 13.5h11M8.25 15.8h.1m7.3 0h.1M6.5 18v1.8m11-1.8v1.8';

export interface ScreenHooks {
  openSteps(): void;
  openHelp(): void;
  openSources(): void;
  toggleMute(): void;
  start(mode: GameMode): void;
}

const GRADES: [number, string, string][] = [
  [95, 'Meisterhaft', 'Der Zahnriemen sitzt.'],
  [85, 'Sehr gut', 'Fast alle Handgriffe sitzen.'],
  [70, 'Gut', 'Wiederhole die kniffligen Schritte einzeln.'],
  [50, 'Ausbaufähig', 'Geh die kniffligen Schritte noch einmal einzeln durch.'],
  [0, 'Noch mal üben', 'Probier den Ablauf mit Hinweisen.'],
];

export class Screens {
  readonly el = h('div', { class: 'g7-screens' });
  /** The visible card, used to report insets. */
  card: HTMLElement | null = null;
  private key = '';
  private view: GameView | null = null;

  constructor(
    private readonly model: Model,
    private readonly callbacks: UiCallbacks,
    private readonly hooks: ScreenHooks,
  ) {}

  render(view: GameView): void {
    this.view = view;
    const key =
      view.screen === 'play' || view.screen === 'sandbox'
        ? view.screen
        : view.screen === 'title'
          ? `title|${view.canResume}|${view.muted}|${view.sandboxSaved}`
          : view.screen === 'finished'
            ? `finished|${view.mistakes}|${Math.round(view.accuracy)}|${view.mode}`
            : 'loading';
    if (key === this.key) return;
    const sameScreen = this.key.split('|')[0] === view.screen;
    this.key = key;

    // A re-render of the same screen (for example the mute toggle) keeps focus where it was.
    // A newly shown screen takes no focus, so no focus ring appears out of nowhere.
    const focused = sameScreen ? document.activeElement?.getAttribute('data-id') : null;

    this.card = null;
    if (view.screen === 'play' || view.screen === 'sandbox') {
      this.el.replaceChildren();
      return;
    }
    if (view.screen === 'loading') {
      fill(
        this.el,
        h(
          'div',
          { class: 'g7-loading', role: 'status' },
          h('div', { class: 'g7-spinner' }),
          h('p', {}, 'Die Werkstatt wird eingerichtet …'),
        ),
      );
      return;
    }
    const screen = view.screen === 'title' ? this.title(view) : this.finished(view);
    screen.classList.toggle('no-anim', sameScreen);
    fill(this.el, screen);
    if (focused) screen.querySelector<HTMLElement>(`[data-id="${focused}"]`)?.focus({ preventScroll: true });
  }

  private title(view: GameView): HTMLElement {
    const { procedure } = this.model;
    const mode = (id: GameMode, path: string, name: string, text: string): HTMLButtonElement =>
      h(
        'button',
        { class: 'g7-course', 'data-id': id, onclick: () => this.hooks.start(id) },
        icon(path),
        h('span', {}, h('strong', {}, name), h('span', {}, text)),
      );

    const soundLabel = view.muted ? 'Ton aus' : 'Ton an';
    const panel = h(
      'section',
      { class: 'g7-home-panel', 'aria-label': 'Hauptmenü' },
      h(
        'header',
        { class: 'g7-home-brand' },
        h(
          'div',
          { class: 'g7-home-car', title: `${procedure.vehicle.name} · ${procedure.vehicle.engine}` },
          garageMark(),
          h('strong', {}, 'Golf VII'),
          h('span', {}, '1.6 TDI'),
          h('span', {}, '77 kW'),
        ),
        h('h1', { 'aria-label': 'Golf VII Schrauberbox' }, 'Schrauber', h('span', {}, 'box')),
      ),
      this.callbacks.sandbox
        ? h(
            'button',
            { class: 'g7-free', 'data-id': 'sandbox', onclick: () => this.callbacks.sandbox?.() },
            icon(GARAGE),
            h(
              'span',
              {},
              h('strong', {}, 'Freie Werkstatt'),
              h('span', {}, view.sandboxSaved ? 'Deinen letzten Umbau fortsetzen' : 'Den Golf zerlegen und umlackieren'),
            ),
            icon(ICONS.arrow),
          )
        : null,
      h(
        'section',
        { class: view.canResume ? 'g7-course-box has-save' : 'g7-course-box', 'aria-label': 'Zahnriemenwechsel' },
        h(
          'div',
          { class: 'g7-course-heading' },
          this.logo(),
          h('h2', {}, 'Zahnriemenwechsel'),
          h('span', {}, `${procedure.steps.length} Schritte`),
        ),
        view.canResume
          ? h(
              'button',
              { class: 'g7-course-resume', 'data-id': 'resume', onclick: () => this.callbacks.resume() },
              icon(ICONS.play),
              h('span', {}, 'Weiterspielen'),
              icon(ICONS.arrow),
            )
          : null,
        h(
          'div',
          { class: 'g7-course-modes' },
          mode('guide', ICONS.guide, 'Geführt', 'Mit Hinweisen'),
          mode('exam', ICONS.exam, 'Prüfung', 'Ohne Hilfen'),
        ),
        h(
          'button',
          { class: 'g7-course-jump', 'data-id': 'steps', onclick: () => this.hooks.openSteps() },
          icon(ICONS.steps),
          h('span', {}, h('span', {}, 'Einzelne '), 'Schritte üben'),
          icon(ICONS.chevronRight),
        ),
      ),
      h(
        'nav',
        { class: 'g7-home-links', 'aria-label': 'Optionen' },
        h('button', { 'data-id': 'help', onclick: () => this.hooks.openHelp() }, icon(ICONS.help), 'Steuerung'),
        h('button', { 'data-id': 'sources', onclick: () => this.hooks.openSources() }, icon(ICONS.info), 'Quellen'),
        h(
          'button',
          {
            'data-id': 'sound',
            'aria-pressed': String(!view.muted),
            'aria-label': view.muted ? 'Ton einschalten' : 'Ton ausschalten',
            onclick: () => this.hooks.toggleMute(),
          },
          icon(view.muted ? ICONS.soundOff : ICONS.soundOn),
          soundLabel,
        ),
      ),
    );
    this.card = h('div', { class: 'g7-home-anchor' }, panel);
    return h('div', { class: 'g7-home' }, this.card);
  }

  private finished(view: GameView): HTMLElement {
    const exam = view.mode === 'exam';
    const score = Math.round(Math.max(0, Math.min(100, view.accuracy)));
    const [, grade, comment] = GRADES.find(([min]) => score >= min)!;

    const radius = 52;
    const circumference = 2 * Math.PI * radius;
    const ring = svg('svg', { viewBox: '0 0 120 120', class: 'g7-ring', role: 'img', 'aria-label': `Genauigkeit ${score} Prozent` });
    ring.append(
      svg('circle', { cx: 60, cy: 60, r: radius, class: 'g7-ring-track' }),
      svg('circle', {
        cx: 60,
        cy: 60,
        r: radius,
        class: `g7-ring-value ${score >= 70 ? 'is-good' : 'is-meh'}`,
        'stroke-dasharray': `${(circumference * score) / 100} ${circumference}`,
        transform: 'rotate(-90 60 60)',
      }),
      svg('text', { x: 60, y: 62, class: 'g7-ring-text' }, `${score} %`),
      svg('text', { x: 60, y: 82, class: 'g7-ring-sub' }, 'Genauigkeit'),
    );

    const stat = (path: string, label: string, value: string): HTMLElement =>
      h('div', { class: 'g7-stat-card' }, icon(path), h('strong', {}, value), h('span', {}, label));

    const card = h('div', { class: 'g7-card g7-glass' });
    append(
      card,
      h(
        'div',
        { class: 'g7-badge-row' },
        this.logo(),
        h('span', {}, exam ? 'Prüfung beendet' : 'Geführter Durchgang'),
        h(
          'button',
          {
            class: 'g7-btn g7-result-home',
            'data-id': 'home',
            'aria-label': 'Zum Hauptmenü',
            title: 'Zum Hauptmenü',
            onclick: () => this.callbacks.home ? this.callbacks.home() : this.callbacks.restart(),
          },
          icon('M3 11 12 3l9 8v10h-6v-7H9v7H3z'),
          h('span', {}, 'Hauptmenü'),
        ),
      ),
      h('h1', {}, 'Geschafft!'),
      h('p', { class: 'g7-pitch' }, 'Zahnriemen gewechselt, alles wieder zusammengebaut.'),
      h('div', { class: 'g7-result' }, ring, h('div', {}, h('strong', {}, grade), h('p', {}, comment))),
      h(
        'div',
        { class: 'g7-stat-row' },
        stat(ICONS.clock, 'Zeit', clock(view.elapsed)),
        stat(ICONS.warn, 'Fehler', num(view.mistakes)),
        stat(ICONS.list, 'Schritte', String(this.model.procedure.steps.length)),
      ),
      h(
        'div',
        { class: 'g7-result-actions' },
        h(
          'button',
          { class: 'g7-btn g7-primary g7-big', 'data-id': 'restart', onclick: () => this.callbacks.start(view.mode) },
          icon(ICONS.restart),
          h('span', {}, 'Noch einmal'),
        ),
        h(
          'button',
          { class: 'g7-btn g7-big', 'data-id': 'practise', onclick: () => this.hooks.openSteps() },
          icon(ICONS.steps),
          h('span', {}, 'Schritte üben'),
        ),
      ),
      h(
        'p',
        { class: 'g7-note' },
        icon(ICONS.info),
        h('span', {}, 'Einige Drehmomente im Spiel sind Beispiele. Am Fahrzeug gelten die Herstellervorgaben.'),
      ),
    );
    this.card = card;
    return h('div', { class: 'g7-screen g7-finished-screen' }, card);
  }

  /** Called when the mode cards are used while a saved game exists. */
  get canResume(): boolean {
    return Boolean(this.view?.canResume);
  }

  private logo(): SVGSVGElement {
    // Simple stylised timing drive: three pulleys and a belt.
    const el = svg('svg', { viewBox: '0 0 32 32', class: 'g7-logo', 'aria-hidden': 'true' });
    el.append(
      svg('path', { d: 'M9 5.500h14a4.500 4.500 0 013.900 6.700L19.5 26a4 4 0 01-7 0L5.100 12.200A4.500 4.500 0 019 5.500z', class: 'g7-logo-belt' }),
      svg('circle', { cx: 9.5, cy: 10, r: 2.6 }),
      svg('circle', { cx: 22.5, cy: 10, r: 2.6 }),
      svg('circle', { cx: 16, cy: 23.5, r: 2.6 }),
    );
    return el;
  }
}
