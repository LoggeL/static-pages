/** Loading, title and finished screens. */
import type { GameMode, GameView, UiCallbacks } from '../core/types';
import { append, clock, fill, h, icon, num, svg } from './dom';
import { ICONS } from './icons';
import type { Model } from './model';

export interface ScreenHooks {
  openSteps(): void;
  openHelp(): void;
  openSources(): void;
  toggleMute(): void;
  start(mode: GameMode): void;
}

const GRADES: [number, string, string][] = [
  [95, 'Meisterhaft', 'Saubere Arbeit – so soll es sein.'],
  [85, 'Sehr gut', 'Nur Kleinigkeiten. Der Motor wird es dir danken.'],
  [70, 'Gut', 'Solide. An ein paar Handgriffen lohnt sich noch Übung.'],
  [50, 'Ausbaufähig', 'Geh die kniffligen Schritte noch einmal einzeln durch.'],
  [0, 'Noch mal üben', 'Kein Problem – im geführten Modus sitzt es bald.'],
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
      view.screen === 'play'
        ? 'play'
        : view.screen === 'title'
          ? `title|${view.canResume}|${view.muted}`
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
    if (view.screen === 'play') {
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
        {
          class: `g7-mode g7-mode-${id}${id === 'guide' && !view.canResume ? ' is-primary' : ''}`,
          'data-id': id,
          onclick: () => this.hooks.start(id),
        },
        h('span', { class: 'g7-mode-icon' }, icon(path)),
        h('span', { class: 'g7-mode-text' }, h('strong', {}, name), h('span', {}, text)),
        icon(ICONS.chevronRight, 'g7-icon g7-chevron'),
      );

    const soundLabel = view.muted ? 'Ton: aus' : 'Ton: an';
    const card = h(
      'div',
      { class: 'g7-card g7-glass' },
      h('div', { class: 'g7-badge-row' }, this.logo(), h('span', {}, 'Lern-Werkstatt')),
      h('h1', {}, 'Zahnriemen wechseln'),
      h('p', { class: 'g7-vehicle' }, `${procedure.vehicle.name} · ${procedure.vehicle.engine}`),
      h(
        'p',
        { class: 'g7-pitch' },
        `In ${procedure.steps.length} Schritten den Steuertrieb freilegen, den Zahnriemen auflegen und die Steuerzeiten prüfen.`,
      ),
      view.canResume
        ? h(
            'button',
            {
              class: 'g7-btn g7-primary g7-big',
              'data-id': 'resume',
              onclick: () => this.callbacks.resume(),
            },
            icon(ICONS.play),
            h('span', {}, 'Weiterspielen'),
          )
        : null,
      h(
        'div',
        { class: 'g7-modes', role: 'group', 'aria-label': view.canResume ? 'Neu beginnen' : 'Modus wählen' },
        view.canResume ? h('p', { class: 'g7-modes-label' }, 'Oder neu beginnen') : null,
        mode('guide', ICONS.guide, 'Geführt', 'Das Spiel markiert das Bauteil und zeigt das passende Werkzeug.'),
        mode('exam', ICONS.exam, 'Prüfung', 'Ohne Hinweise. Fehler und Zeit zählen.'),
      ),
      h(
        'p',
        { class: 'g7-note' },
        icon(ICONS.info),
        h(
          'span',
          {},
          'Für Arbeiten am Fahrzeug gelten die Herstellervorgaben zur Fahrgestellnummer.',
        ),
      ),
      h(
        'div',
        { class: 'g7-links' },
        h('button', { class: 'g7-link', 'data-id': 'steps', onclick: () => this.hooks.openSteps() }, 'Schritte üben'),
        h('button', { class: 'g7-link', 'data-id': 'help', onclick: () => this.hooks.openHelp() }, 'Steuerung'),
        h('button', { class: 'g7-link', 'data-id': 'sources', onclick: () => this.hooks.openSources() }, 'Quellen'),
        h('button', { class: 'g7-link', 'data-id': 'sound', onclick: () => this.hooks.toggleMute() }, soundLabel),
      ),
    );
    this.card = card;
    return h('div', { class: 'g7-screen g7-title-screen' }, card);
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
      h('div', { class: 'g7-badge-row' }, this.logo(), h('span', {}, exam ? 'Prüfung beendet' : 'Geführter Durchgang')),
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
          { class: 'g7-btn g7-primary g7-big', 'data-id': 'restart', onclick: () => this.callbacks.restart() },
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
        h('span', {}, 'Das war ein Spiel. Am echten Auto gelten die Herstellerunterlagen – im Zweifel in die Werkstatt.'),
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
