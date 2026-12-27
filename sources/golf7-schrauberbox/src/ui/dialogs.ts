/** Modal sheets: confirm, menu, help, sources and the step overview drawer. */
import type { GameView, Procedure } from '../core/types';
import { append, clock, fill, h, icon, num, usingKeyboard } from './dom';
import { ICONS } from './icons';
import type { Model } from './model';

interface DialogOptions {
  title: string;
  className?: string;
  content: (Node | null)[];
  actions?: HTMLButtonElement[];
}

export class Dialogs {
  readonly el = h('div', { class: 'g7-dialogs' });
  private restore: HTMLElement | null = null;
  private box: HTMLElement | null = null;
  private onClosed: (() => void) | null = null;

  private readonly onKey = (e: KeyboardEvent): void => {
    if (!this.box) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.close();
    } else if (e.key === 'Tab') {
      const items = [...this.box.querySelectorAll<HTMLElement>('button, a[href], summary, [tabindex="0"]')].filter(
        (el) => el.offsetParent !== null && !(el as HTMLButtonElement).disabled,
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      const inside = this.box.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
        e.preventDefault();
        first.focus();
      }
    } else {
      // Keep game shortcuts from firing behind an open dialog.
      e.stopPropagation();
    }
  };

  constructor() {
    window.addEventListener('keydown', this.onKey, true);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.onKey, true);
    this.el.remove();
  }

  get isOpen(): boolean {
    return Boolean(this.box);
  }

  open(options: DialogOptions, onClosed?: () => void): HTMLElement {
    const previous = this.box ? this.restore : (document.activeElement as HTMLElement | null);
    this.close(false);
    this.restore = previous;
    this.onClosed = onClosed ?? null;
    const titleId = 'g7-dialog-title';
    const closeBtn = h(
      'button',
      { class: 'g7-icon-btn g7-flat', 'aria-label': 'Schließen', onclick: () => this.close() },
      icon(ICONS.close),
    );
    const box = h(
      'div',
      {
        class: `g7-dialog ${options.className ?? ''}`,
        role: 'dialog',
        'aria-modal': 'true',
        'aria-labelledby': titleId,
        tabindex: '-1',
      },
      h('div', { class: 'g7-dialog-head' }, h('h2', { id: titleId }, options.title), closeBtn),
      h('div', { class: 'g7-dialog-body' }, ...options.content),
      options.actions?.length ? h('div', { class: 'g7-dialog-actions' }, ...options.actions) : null,
    );
    const scrim = h('div', {
      class: 'g7-scrim',
      onclick: () => this.close(),
    });
    fill(this.el, scrim, box);
    this.el.className = `g7-dialogs is-open ${options.className ? `has-${options.className}` : ''}`;
    this.box = box;
    // Focus moves into the dialog; only keyboard players need it on a control (with a visible ring).
    (usingKeyboard() ? (options.actions?.[0] ?? closeBtn) : box).focus({ preventScroll: true });
    return box;
  }

  close(restoreFocus = true): void {
    if (!this.box) return;
    this.box = null;
    this.el.replaceChildren();
    this.el.className = 'g7-dialogs';
    const done = this.onClosed;
    this.onClosed = null;
    if (restoreFocus && this.restore?.isConnected) this.restore.focus({ preventScroll: true });
    done?.();
  }

  confirm(title: string, text: string, okLabel: string, onOk: () => void): void {
    const cancel = h('button', { class: 'g7-btn', onclick: () => this.close() }, 'Abbrechen');
    const ok = h(
      'button',
      {
        class: 'g7-btn g7-primary',
        onclick: () => {
          this.close(false);
          onOk();
        },
      },
      okLabel,
    );
    this.open({ title, className: 'g7-confirm', content: [h('p', {}, text)], actions: [cancel, ok] });
  }

  help(home = false): void {
    const row = (what: string, how: string, className?: string): HTMLElement[] => [
      h('dt', { class: className }, what),
      h('dd', { class: className }, how),
    ];
    this.open({
      title: 'Steuerung',
      content: [
        h(
          'dl',
          { class: 'g7-help' },
          ...row('Umsehen', 'Mit einem Finger oder gedrückter Maustaste ziehen.'),
          ...row('Zoomen', 'Zwei Finger spreizen oder Mausrad drehen.'),
        ),
        home ? h('h3', {}, 'Freie Werkstatt') : null,
        home
          ? h(
              'p',
              {},
              'Tippe ein Teil am Golf an. Tippe noch einmal, um es auszubauen. Ausgebaute Teile findest du in der Ablage.',
            )
          : null,
        home
          ? h('p', {}, 'Unter "Szenen" kannst du direkt an der freigelegten Bremse loslegen. Der Zahnriemenwechsel hat einen eigenen Spielstand.')
          : null,
        home ? h('h3', {}, 'Zahnriemenwechsel') : null,
        h(
          'dl',
          { class: 'g7-help' },
          ...row('Arbeiten', 'Werkzeug wählen und das Teil am Auto antippen.'),
          ...row('Zeig es mir', 'Die Kamera fliegt zum nächsten Teil.'),
          ...row('Röntgen', 'Verdeckende Teile werden durchsichtig.'),
          ...row('Rest erledigen', 'Löse die ersten Schrauben selbst. Dann kannst du den Rest gemeinsam lösen.'),
          ...row(
            'Tastatur',
            'Tab wechselt Bedienelemente, F zeigt das nächste Teil, R erledigt den Rest, X Röntgen, M Ton, 1–5 Ansichten, Esc schließt oder bricht ab.',
            'g7-keys',
          ),
        ),
      ],
    });
  }

  sources(procedure: Procedure): void {
    this.open({
      title: 'Quellen und Hinweise',
      content: [
        h('p', { class: 'g7-muted' }, 'Unabhängige Simulation ohne Beteiligung der Volkswagen AG.'),
        procedure.vehicle.note ? h('p', { class: 'g7-muted' }, procedure.vehicle.note) : null,
        h('h3', {}, 'Quellen'),
        h(
          'ul',
          { class: 'g7-source-list' },
          ...procedure.sources.map((s) =>
            h(
              'li',
              {},
              s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title) : s.title,
            ),
          ),
        ),
      ],
    });
  }

  menu(
    view: GameView,
    actions: {
      home?(): void;
      steps(): void;
      sound(): void;
      xray(): void;
      help(): void;
      sources(): void;
      restart(): void;
    },
  ): void {
    const item = (path: string, label: string, onclick: () => void, extra?: string): HTMLButtonElement =>
      h(
        'button',
        { class: 'g7-menu-item', onclick },
        icon(path),
        h('span', {}, label),
        extra ? h('em', {}, extra) : null,
      );
    const stat = (label: string, value: string): HTMLElement =>
      h('div', { class: 'g7-stat-card' }, h('strong', {}, value), h('span', {}, label));
    this.open({
      title: view.mode === 'exam' ? 'Menü · Prüfung' : 'Menü · Geführt',
      className: 'g7-menu',
      content: [
        h(
          'div',
          { class: 'g7-stat-row' },
          stat('Zeit', clock(view.elapsed)),
          stat('Fehler', String(view.mistakes)),
          stat('Genauigkeit', `${num(view.accuracy)} %`),
        ),
        item(ICONS.steps, 'Alle Schritte', actions.steps),
        item(view.muted ? ICONS.soundOff : ICONS.soundOn, 'Ton', actions.sound, view.muted ? 'aus' : 'an'),
        item(ICONS.xray, 'Röntgenblick', actions.xray, view.xray ? 'an' : 'aus'),
        item(ICONS.help, 'So funktioniert’s', actions.help),
        item(ICONS.book, 'Quellen und Hinweise', actions.sources),
        item(ICONS.restart, 'Neu beginnen', actions.restart),
        actions.home
          ? h(
              'button',
              {
                class: 'g7-menu-item',
                'data-id': 'home',
                onclick: () => {
                  this.close(false);
                  actions.home?.();
                },
              },
              icon('M3 11 12 3l9 8v10h-6v-7H9v7H3z'),
              h('span', {}, 'Zum Hauptmenü'),
            )
          : null,
      ],
    });
  }

  /** Phases with all steps; picking one offers to jump there for practice. */
  steps(model: Model, view: GameView, jump: (index: number) => void): void {
    const { procedure } = model;
    const playing = view.screen === 'play';
    let openRow: HTMLElement | null = null;
    let currentRow: HTMLElement | null = null;

    const row = (index: number): HTMLElement => {
      const step = procedure.steps[index];
      const done = view.screen !== 'title' && model.stepDone(index, view);
      const current = playing && index === view.stepIndex;
      const count = view.screen === 'title' ? 0 : model.doneCount(step, view);
      const shown = done ? step.tasks.length : count;
      const detail = h(
        'div',
        { class: 'g7-step-detail', hidden: true },
        h('p', {}, step.summary),
        h(
          'button',
          {
            class: 'g7-btn g7-primary',
            onclick: () => {
              this.close(false);
              jump(index);
            },
          },
          icon(ICONS.arrow),
          h('span', {}, current ? 'Schritt neu beginnen' : 'Hierhin springen'),
        ),
      );
      const button = h(
        'button',
        {
          class: 'g7-step-row',
          'aria-expanded': 'false',
          'aria-current': current ? 'step' : null,
          onclick: () => {
            const open = detail.hidden;
            if (openRow && openRow !== li) {
              openRow.querySelector<HTMLElement>('.g7-step-detail')!.hidden = true;
              openRow.querySelector('.g7-step-row')!.setAttribute('aria-expanded', 'false');
            }
            detail.hidden = !open;
            button.setAttribute('aria-expanded', String(open));
            openRow = open ? li : null;
            if (open) detail.scrollIntoView({ block: 'nearest' });
          },
        },
        h('span', { class: 'g7-step-num' }, done && !current ? icon(ICONS.check) : String(index + 1)),
        h('span', { class: 'g7-step-title' }, step.title),
        h('span', { class: 'g7-step-count' }, `${shown}/${step.tasks.length}`),
        h('span', { class: 'g7-sr' }, done ? ' erledigt' : current ? ' aktuell' : ' offen'),
      );
      const li = h('li', { class: `${done ? 'is-done' : ''} ${current ? 'is-current' : ''}` }, button, detail);
      if (current) currentRow = li;
      return li;
    };

    const sections = procedure.phases.map((phase, p) => {
      const indices = procedure.steps.map((s, i) => (s.phase === phase.id ? i : -1)).filter((i) => i >= 0);
      const finished = view.screen === 'title' ? 0 : indices.filter((i) => model.stepDone(i, view)).length;
      return h(
        'section',
        { class: 'g7-phase' },
        h(
          'h3',
          {},
          h('span', {}, `${p + 1}. ${phase.title}`),
          h('span', { class: 'g7-phase-count' }, `${finished}/${indices.length}`),
        ),
        h('ol', {}, ...indices.map(row)),
      );
    });

    const intro = h(
      'p',
      { class: 'g7-muted' },
      'Tippe einen Schritt an, um dorthin zu springen und ihn zu üben. Der Spielstand wird auf den Anfang dieses Schritts gesetzt.',
    );
    const box = this.open({
      title: `Alle Schritte (${procedure.steps.length})`,
      className: 'g7-drawer',
      content: [intro],
    });
    append(box.querySelector('.g7-dialog-body')!, ...sections);
    const target = currentRow as HTMLElement | null;
    if (target) {
      const scroller = box.querySelector<HTMLElement>('.g7-dialog-body')!;
      scroller.scrollTop = target.getBoundingClientRect().top - scroller.getBoundingClientRect().top - 90;
    }
  }
}
