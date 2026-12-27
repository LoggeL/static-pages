/**
 * The play HUD. The DOM is built once and patched in place so focus, scroll position and open
 * details survive the frequent render() calls.
 */
import type { CameraPreset, GameView, Step, ToolDef, UiCallbacks } from '../core/types';
import { append, clock, fill, h, icon, num, setAttr, setText } from './dom';
import { ICONS } from './icons';
import { CAMERA_PRESETS, instruction, taskCounter, type Model } from './model';

export type Layout = 'desk' | 'sheet' | 'side';
type Sheet = 'peek' | 'normal' | 'full';

export interface HudHooks {
  openSteps(): void;
  openMenu(): void;
  toggleMute(): void;
}

export class Hud {
  readonly el = h('div', { class: 'g7-hud' });
  private layout: Layout = 'desk';
  private sheet: Sheet = 'normal';
  private collapsed = false;
  private view: GameView | null = null;
  private stepShown = -1;
  private keys = { head: '', now: '', list: '', dock: '', fold: '' };
  /** Which detail sections the player likes open. */
  private readonly openFolds = new Set<string>();
  private warnFold: HTMLDetailsElement | null = null;

  // header
  private readonly top = h('header', { class: 'g7-top' });
  private readonly progressText = h('span', { class: 'g7-progress-step' });
  private readonly progressPhase = h('span', { class: 'g7-progress-phase' });
  private readonly segments = h('span', { class: 'g7-segments', 'aria-hidden': 'true' });
  private readonly progress: HTMLButtonElement;
  private readonly time = h('span', {});
  private readonly errors = h('span', {});
  private readonly stats: HTMLDivElement;
  private readonly soundBtn: HTMLButtonElement;

  // panel
  private readonly panel = h('aside', { class: 'g7-panel g7-glass', 'aria-label': 'Aktueller Arbeitsschritt' });
  private readonly handle: HTMLButtonElement;
  private readonly minBtn: HTMLButtonElement;
  private readonly eyebrow = h('div', { class: 'g7-eyebrow' });
  private readonly title = h('h2', { class: 'g7-title' });
  private readonly collapseBtn: HTMLButtonElement;
  private readonly kicker = h('span', { class: 'g7-kicker' }, 'Jetzt');
  private readonly count = h('span', { class: 'g7-count' });
  private readonly warnChip: HTMLButtonElement;
  private readonly warnCount = h('span', {});
  private readonly task = h('p', { class: 'g7-task' });
  private readonly how = h('p', { class: 'g7-how' });
  private readonly route = h('div', { class: 'g7-route', hidden: true, 'aria-hidden': 'true' });
  private readonly targetName = h('p', { class: 'g7-target-name' });
  private readonly toolLine = h('div', { class: 'g7-tool-line' });
  private readonly toolOk = h('span', { class: 'g7-tool-ok' });
  private readonly pickBtn: HTMLButtonElement;
  /** After a couple of identical bolts by hand, the others may be done in one go. */
  private readonly restBtn: HTMLButtonElement;
  private readonly restLabel = h('span', {});
  /** For points without a part on the car: a check, a waiting time, a question. */
  private readonly goBtn: HTMLButtonElement;
  private readonly now = h('section', { class: 'g7-now' });
  private readonly dockSlot = h('div', { class: 'g7-dock-slot' });
  private readonly showBtn: HTMLButtonElement;
  private readonly showLabel = h('span', {});
  private readonly skipBtn: HTMLButtonElement;
  private readonly skipLabel = h('span', {});
  private readonly detailsBtn: HTMLButtonElement;
  private readonly detailsLabel = h('span', {}, 'Details');
  private readonly checklist = h('ul', { class: 'g7-checklist' });
  private readonly folds = h('div', { class: 'g7-folds' });
  private readonly body = h('div', { class: 'g7-body' });

  // dock
  private readonly dock = h('nav', { class: 'g7-dock g7-glass', 'aria-label': 'Werkzeuge' });
  private readonly dockCaption = h('div', { class: 'g7-dock-caption' });
  private readonly toolRow = h('div', { class: 'g7-tools', role: 'toolbar', 'aria-label': 'Werkzeug wählen' });
  private readonly toolButtons = new Map<string, HTMLButtonElement>();
  private readonly toolTip = h('div', { class: 'g7-tool-tip g7-glass', role: 'tooltip' });

  // views
  private readonly views = h('div', { class: 'g7-views' });
  private readonly viewList = h('div', { class: 'g7-view-list g7-glass', role: 'group', 'aria-label': 'Kameraansicht' });
  private readonly viewToggle: HTMLButtonElement;
  private readonly xrayBtn: HTMLButtonElement;
  private readonly viewButtons = new Map<CameraPreset, HTMLButtonElement>();

  private readonly onDocPointer = (e: Event): void => {
    if (!this.views.contains(e.target as Node)) this.closeViews();
  };

  constructor(
    private readonly model: Model,
    private readonly callbacks: UiCallbacks,
    hooks: HudHooks,
  ) {
    // ------------------------------------------------------------ header
    const stepsBtn = this.iconButton(ICONS.steps, 'Alle Schritte', () => hooks.openSteps());
    stepsBtn.classList.add('g7-steps-btn');
    this.progress = h(
      'button',
      { class: 'g7-progress g7-glass', onclick: () => hooks.openSteps() },
      h(
        'span',
        { class: 'g7-progress-text' },
        this.progressText,
        this.progressPhase,
        // Says that the bar opens the step list; phones have a button of its own for that.
        h('span', { class: 'g7-progress-open', 'aria-hidden': 'true' }, 'Alle Schritte', icon(ICONS.chevronRight)),
      ),
      this.segments,
    );
    this.stats = h(
      'div',
      { class: 'g7-stats g7-glass' },
      h('span', { class: 'g7-stat', title: 'Zeit' }, icon(ICONS.clock), this.time),
      h('span', { class: 'g7-stat g7-stat-err', title: 'Fehler' }, icon(ICONS.warn), this.errors),
    );
    this.soundBtn = this.iconButton(ICONS.soundOn, 'Ton', () => hooks.toggleMute());
    const menuBtn = this.iconButton(ICONS.more, 'Menü', () => hooks.openMenu());
    append(
      this.top,
      stepsBtn,
      h('div', { class: 'g7-top-mid' }, this.progress, this.stats),
      h('div', { class: 'g7-top-actions' }, this.soundBtn, menuBtn),
    );

    // ------------------------------------------------------------ panel
    this.handle = h(
      'button',
      { class: 'g7-handle', 'aria-label': 'Details ein- oder ausblenden', onclick: () => this.cycleSheet() },
      h('span', { class: 'g7-grip' }),
    );
    this.minBtn = h('button', { class: 'g7-min', onclick: () => this.setSheet(this.sheet === 'peek' ? 'normal' : 'peek') });
    this.collapseBtn = h('button', {
      class: 'g7-icon-btn g7-flat g7-collapse',
      onclick: () => {
        this.collapsed = !this.collapsed;
        this.applyPanelState();
      },
    });
    this.warnChip = h(
      'button',
      { class: 'g7-warn-chip', onclick: () => this.showWarnings() },
      icon(ICONS.warn),
      this.warnCount,
    );
    this.pickBtn = h('button', {
      class: 'g7-btn g7-primary g7-pick',
      onclick: () => {
        const tool = this.view?.recommendedTool;
        if (tool) callbacks.selectTool(tool);
      },
    });
    // The engine treats "focus the target" as the confirmation when a task has no target.
    this.goBtn = h('button', { class: 'g7-btn g7-primary g7-pick g7-go', onclick: () => callbacks.focusTarget() });
    append(this.toolLine, this.toolOk, this.pickBtn, this.goBtn);
    this.restBtn = h(
      'button',
      { class: 'g7-btn g7-rest', hidden: true, onclick: () => callbacks.finishRest?.() },
      icon(ICONS.restAll),
      this.restLabel,
    );
    append(
      this.now,
      h('div', { class: 'g7-now-head' }, this.kicker, this.count, this.warnChip),
      h('div', { class: 'g7-now-live', 'aria-live': 'polite' }, this.task, this.how),
      this.route,
      this.targetName,
      this.toolLine,
      this.restBtn,
    );
    this.showBtn = h(
      'button',
      { class: 'g7-btn', onclick: () => callbacks.focusTarget() },
      icon(ICONS.target),
      this.showLabel,
    );
    this.skipBtn = h('button', { class: 'g7-btn g7-quiet', onclick: () => callbacks.skip() }, icon(ICONS.wand), this.skipLabel);
    this.detailsBtn = h(
      'button',
      { class: 'g7-btn g7-quiet g7-details-btn', onclick: () => this.setSheet(this.sheet === 'full' ? 'normal' : 'full') },
      icon(ICONS.list),
      this.detailsLabel,
    );
    append(this.body, this.checklist, this.folds);
    append(
      this.panel,
      this.handle,
      this.minBtn,
      h(
        'div',
        { class: 'g7-panel-head' },
        h('div', { class: 'g7-panel-titles' }, this.eyebrow, this.title),
        this.collapseBtn,
      ),
      this.now,
      this.dockSlot,
      h('div', { class: 'g7-actions' }, this.showBtn, this.skipBtn, this.detailsBtn),
      this.body,
    );
    this.bindSwipe();

    // ------------------------------------------------------------ dock
    for (const tool of model.procedure.tools) this.toolRow.append(this.toolButton(tool));
    this.toolRow.addEventListener('keydown', (e) => this.rove(e));
    this.toolRow.addEventListener(
      'wheel',
      (e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) this.toolRow.scrollLeft += e.deltaY;
      },
      { passive: true },
    );
    this.toolRow.addEventListener('scroll', () => this.updateFades(), { passive: true });
    append(this.dock, this.dockCaption, this.toolRow);

    // ------------------------------------------------------------ views
    this.xrayBtn = h(
      'button',
      { class: 'g7-view-btn g7-xray g7-glass', 'aria-label': 'Röntgenblick', onclick: () => callbacks.toggleXray() },
      icon(ICONS.xray),
      h('span', {}, 'Röntgen'),
    );
    this.viewToggle = h(
      'button',
      {
        class: 'g7-view-btn g7-view-toggle g7-glass',
        'aria-label': 'Kameraansicht wählen',
        'aria-expanded': 'false',
        onclick: () => this.toggleViews(),
      },
      icon(ICONS.camera),
      h('span', {}, 'Ansicht'),
    );
    for (const preset of CAMERA_PRESETS) {
      const button = h(
        'button',
        {
          class: 'g7-view-btn',
          onclick: () => {
            callbacks.camera(preset.id);
            this.closeViews();
          },
        },
        icon(preset.icon),
        h('span', {}, preset.label),
      );
      this.viewButtons.set(preset.id, button);
      this.viewList.append(button);
    }
    append(this.views, this.xrayBtn, this.viewToggle, this.viewList);
    document.addEventListener('pointerdown', this.onDocPointer, true);

    append(this.el, this.top, this.panel, this.dock, this.views, this.toolTip);
  }

  destroy(): void {
    document.removeEventListener('pointerdown', this.onDocPointer, true);
    this.el.remove();
  }

  /** Buttons that float on the 3D view. On the desk they sit inside the strip the view list takes. */
  floating(): HTMLElement[] {
    return this.layout === 'desk' ? [] : [this.xrayBtn, this.viewToggle];
  }

  /** Panels that cover the 3D view, with the side they eat into. */
  panels(): { el: HTMLElement; side: 'top' | 'right' | 'bottom' | 'left' }[] {
    const list: { el: HTMLElement; side: 'top' | 'right' | 'bottom' | 'left' }[] = [
      { el: this.top, side: 'top' },
    ];
    if (this.layout === 'sheet') list.push({ el: this.panel, side: 'bottom' });
    else {
      list.push({ el: this.panel, side: 'left' }, { el: this.dock, side: 'bottom' });
      if (this.layout === 'desk') list.push({ el: this.viewList, side: 'right' });
    }
    return list;
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
    if (layout === 'sheet') this.dockSlot.append(this.dock);
    else this.el.insertBefore(this.dock, this.views);
    this.dock.classList.toggle('g7-glass', layout !== 'sheet');
    this.closeViews();
    this.hideToolTip();
    this.applyPanelState();
    this.keys.dock = '';
    if (this.view) this.render(this.view);
    requestAnimationFrame(() => this.updateFades());
  }

  setSheet(state: Sheet): void {
    this.sheet = state;
    this.applyPanelState();
    if (state !== 'full') this.panel.scrollTop = 0;
  }

  render(view: GameView): void {
    this.view = view;
    const step = this.model.step(view);
    if (!step) return;
    if (this.stepShown !== view.stepIndex) {
      this.stepShown = view.stepIndex;
      this.keys.now = this.keys.list = this.keys.fold = '';
      this.panel.scrollTop = 0;
      this.body.scrollTop = 0;
      if (this.sheet === 'full') this.setSheet('normal');
    }
    this.renderHeader(view, step);
    this.renderNow(view, step);
    this.renderList(view, step);
    this.renderFolds(view, step);
    this.renderDock(view);
    this.renderViews(view);
  }

  // ---------------------------------------------------------------- pieces

  private iconButton(path: string, label: string, onclick: () => void): HTMLButtonElement {
    return h('button', { class: 'g7-icon-btn g7-glass', 'aria-label': label, title: label, onclick }, icon(path));
  }

  private renderHeader(view: GameView, step: Step): void {
    setText(this.time, clock(view.elapsed));
    setText(this.errors, String(view.mistakes));
    const total = this.model.procedure.steps.length;
    const key = [view.stepIndex, view.done.size, view.mode, view.muted, view.mistakes > 0].join('|');
    if (key === this.keys.head) return;
    this.keys.head = key;
    const phase = this.model.phaseTitle(step.phase);
    setText(this.progressText, `Schritt ${view.stepIndex + 1}/${total}`);
    setText(this.progressPhase, phase);
    this.progress.setAttribute('aria-label', `Schritt ${view.stepIndex + 1} von ${total}, ${phase}. Alle Schritte anzeigen`);
    fill(
      this.segments,
      ...this.model.phaseProgress(view).map((p) =>
        h(
          'span',
          { class: `g7-seg${p.current ? ' is-current' : ''}`, style: `flex-grow:${Math.max(1, p.size)}`, title: p.title },
          h('i', { style: `width:${Math.round(p.fraction * 100)}%` }),
        ),
      ),
    );
    this.stats.classList.toggle('is-exam', view.mode === 'exam');
    this.stats.classList.toggle('has-errors', view.mistakes > 0);
    fill(this.soundBtn, icon(view.muted ? ICONS.soundOff : ICONS.soundOn));
    // The label names the action, so the button needs no pressed state on top.
    const soundLabel = view.muted ? 'Ton einschalten' : 'Ton ausschalten';
    this.soundBtn.setAttribute('aria-label', soundLabel);
    this.soundBtn.title = soundLabel;
  }

  private renderNow(view: GameView, step: Step): void {
    const task = this.model.activeTask(view);
    const counter = task ? taskCounter(task, view) : null;
    const key = [
      view.stepIndex,
      view.activeTaskId,
      [...view.handled].join(','),
      view.tool,
      view.recommendedTool,
      view.mode,
      view.restCount ?? 0,
      view.moving,
      this.layout,
    ].join('|');
    if (key === this.keys.now) return;
    this.keys.now = key;

    setText(this.eyebrow, `${this.model.phaseTitle(step.phase)} · Schritt ${view.stepIndex + 1}`);
    setText(this.title, step.title);

    const warnings = step.warnings?.length ?? 0;
    this.warnChip.hidden = !warnings;
    setText(this.warnCount, warnings === 1 ? 'Hinweis' : `${warnings} Hinweise`);
    this.warnChip.setAttribute('aria-label', `${warnings} Hinweis${warnings === 1 ? '' : 'e'} anzeigen`);

    this.route.hidden = task?.interaction.type !== 'route' || view.mode !== 'guide';
    if (!this.route.hidden && task) {
      const current = task.targets.find(id => !view.handled.has(id));
      fill(this.route, ...task.targets.map((id, i) => {
        const name = this.model.partLabel(id) ?? '';
        const status = view.handled.has(id) ? 'is-done' : id === current ? 'is-next' : '';
        return h('span', { class: status, title: name }, String(i + 1));
      }));
    }
    const exam = view.mode === 'exam';
    const narrow = this.layout !== 'desk';
    const free = Boolean(task && !task.targets.length);
    this.showBtn.hidden = exam || free;
    setText(this.showLabel, narrow ? 'Zeig mir' : 'Zeig es mir');
    this.showBtn.setAttribute('aria-label', 'Zeig es mir: Kamera zum nächsten Teil');
    setText(this.skipLabel, exam ? 'Überspringen' : narrow ? 'Für mich' : 'Mach es für mich');
    const skipText = exam ? 'Überspringen (zählt als Fehler)' : 'Mach es für mich: nächsten Handgriff übernehmen lassen';
    this.skipBtn.title = skipText;
    this.skipBtn.setAttribute('aria-label', skipText);
    this.showBtn.disabled = this.skipBtn.disabled = this.goBtn.disabled = !task || !!view.moving;
    setText(this.kicker, view.moving ? 'Gleich danach' : 'Jetzt');

    if (!task) {
      setText(this.task, 'Einen Moment …');
      setText(this.how, 'Gleich geht es weiter.');
      this.count.hidden = true;
      this.targetName.hidden = true;
      this.toolLine.hidden = true;
      this.restBtn.hidden = true;
      this.now.classList.remove('needs-tool', 'is-free', 'has-rest');
      return;
    }

    const tool = this.model.tool(view.recommendedTool);
    const needsTool = !free && Boolean(tool && view.tool !== view.recommendedTool);
    const info = instruction(this.model, task, view);
    setText(this.task, task.label);
    setText(this.how, needsTool ? 'Nimm zuerst das passende Werkzeug:' : info.text);
    this.now.classList.toggle('needs-tool', needsTool);
    this.now.classList.toggle('is-free', free);

    const rest = view.restCount ?? 0;
    this.restBtn.hidden = !rest || needsTool;
    this.now.classList.toggle('has-rest', !this.restBtn.hidden);
    setText(this.restLabel, `Rest erledigen (noch ${rest})`);
    this.restBtn.title = 'Die übrigen gleichen Teile in einem Zug erledigen (Taste R)';

    this.count.hidden = !counter || counter.total < 2;
    if (counter) {
      setText(this.count, `${counter.done}/${counter.total}`);
      this.count.setAttribute('aria-label', `${counter.done} von ${counter.total} erledigt`);
    }

    this.targetName.hidden = needsTool || !info.target;
    if (info.target) fill(this.targetName, icon(ICONS.target), h('span', {}, info.target));

    this.toolLine.hidden = !tool && !free;
    this.pickBtn.hidden = !needsTool;
    this.toolOk.hidden = needsTool || free || !tool;
    this.goBtn.hidden = !free;
    if (free) {
      const type = task.interaction.type;
      const label = type === 'click' ? 'Bestätigen' : type === 'choice' ? 'Frage öffnen' : 'Starten';
      fill(this.goBtn, icon(type === 'click' ? ICONS.check : ICONS.play), h('span', {}, label));
    }
    if (tool && !free) {
      // On small screens the button itself carries the instruction.
      fill(this.pickBtn, icon(tool.icon), h('span', {}, narrow ? `Nimm: ${tool.short || tool.name}` : tool.name));
      this.pickBtn.title = `${tool.name} in die Hand nehmen`;
      this.pickBtn.setAttribute('aria-label', `${tool.name} in die Hand nehmen`);
      fill(this.toolOk, icon(tool.icon), h('span', {}, tool.name), icon(ICONS.check, 'g7-icon g7-ok'));
    }
  }

  private renderList(view: GameView, step: Step): void {
    const key = [view.stepIndex, view.activeTaskId, view.done.size, [...view.handled].join(',')].join('|');
    if (key === this.keys.list) return;
    this.keys.list = key;
    fill(
      this.checklist,
      ...step.tasks.map((task) => {
        const done = view.done.has(task.id);
        const active = task.id === view.activeTaskId;
        const counter = taskCounter(task, view);
        return h(
          'li',
          { class: done ? 'is-done' : active ? 'is-active' : '', 'aria-current': active ? 'step' : null },
          h('span', { class: 'g7-check' }, done ? icon(ICONS.check) : null),
          h('span', { class: 'g7-check-label' }, task.label),
          h('span', { class: 'g7-check-count' }, counter ? `${counter.done}/${counter.total}` : ''),
          h('span', { class: 'g7-sr' }, done ? ' erledigt' : active ? ' aktuell' : ' offen'),
        );
      }),
    );
    // Long steps scroll: bring the next task into view once, then leave the scrolling to the player.
    if (view.activeTaskId !== this.listTask) {
      this.listTask = view.activeTaskId;
      requestAnimationFrame(() => this.revealActiveTask());
    }
  }

  private listTask: string | null = null;

  private revealActiveTask(): void {
    const row = this.checklist.querySelector<HTMLElement>('.is-active');
    if (!row || !this.body.clientHeight) return;
    const top = row.getBoundingClientRect().top - this.body.getBoundingClientRect().top;
    const bottom = top + row.offsetHeight;
    // Keep one finished task above for context.
    if (bottom > this.body.clientHeight || top < 0) this.body.scrollTop += top - row.offsetHeight;
  }

  private renderFolds(view: GameView, step: Step): void {
    const task = this.model.activeTask(view);
    const hint = view.mode === 'guide' ? task?.hint : undefined;
    const key = [view.stepIndex, hint ?? ''].join('|');
    if (key === this.keys.fold) return;
    this.keys.fold = key;

    const fold = (id: string, iconPath: string, title: string, ...content: (Node | string)[]): HTMLDetailsElement => {
      const details = h(
        'details',
        { class: `g7-fold g7-fold-${id}` },
        h('summary', {}, icon(iconPath), h('span', {}, title), icon(ICONS.chevronDown, 'g7-icon g7-chevron')),
        h('div', { class: 'g7-fold-body' }, ...content),
      );
      details.open = this.openFolds.has(id);
      details.addEventListener('toggle', () => {
        if (details.open) this.openFolds.add(id);
        else this.openFolds.delete(id);
      });
      return details;
    };

    const parts: HTMLDetailsElement[] = [];
    if (hint) parts.push(fold('hint', ICONS.bulb, 'Tipp', h('p', {}, hint)));
    parts.push(fold('why', ICONS.info, 'Was und warum?', h('p', {}, step.summary), h('p', {}, step.why)));
    this.warnFold = null;
    if (step.warnings?.length) {
      this.warnFold = fold(
        'warn',
        ICONS.warn,
        'Darauf kommt es an',
        h('ul', {}, ...step.warnings.map((w) => h('li', {}, w))),
      );
      parts.push(this.warnFold);
    }
    if (step.specs?.length) {
      parts.push(
        fold(
          'spec',
          ICONS.gauge,
          'Drehmomente und Werte',
          h(
            'dl',
            {},
            // Short figures sit next to their label, whole sentences go underneath it.
            ...step.specs.map((s) =>
              h('div', { class: s.value.length > 18 ? 'g7-spec is-long' : 'g7-spec' }, h('dt', {}, s.label), h('dd', {}, s.value)),
            ),
          ),
        ),
      );
    }
    if (step.sources?.length) {
      const sources = step.sources.map((id) => this.model.procedure.sources.find((s) => s.id === id) ?? { id, title: id });
      parts.push(
        fold(
          'src',
          ICONS.book,
          'Quellen',
          h(
            'ul',
            {},
            ...sources.map((s) =>
              h(
                'li',
                {},
                s.url ? h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title) : s.title,
              ),
            ),
          ),
        ),
      );
    }
    fill(this.folds, ...parts);
  }

  private showWarnings(): void {
    if (!this.warnFold) return;
    this.warnFold.open = true;
    if (this.layout === 'sheet') this.setSheet('full');
    else if (this.collapsed) {
      this.collapsed = false;
      this.applyPanelState();
    }
    const fold = this.warnFold;
    requestAnimationFrame(() => {
      const scroller = this.layout === 'sheet' ? this.panel : this.body;
      const offset = fold.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      scroller.scrollTop += offset - 24;
      fold.querySelector('summary')?.focus({ preventScroll: true });
    });
  }

  private applyPanelState(): void {
    const sheet = this.layout === 'sheet';
    this.panel.dataset.sheet = sheet ? this.sheet : '';
    this.panel.classList.toggle('is-collapsed', !sheet && this.collapsed);
    fill(this.collapseBtn, icon(this.collapsed ? ICONS.chevronDown : ICONS.chevronUp));
    this.collapseBtn.setAttribute('aria-label', this.collapsed ? 'Checkliste einblenden' : 'Checkliste ausblenden');
    this.collapseBtn.setAttribute('aria-expanded', String(!this.collapsed));
    fill(this.minBtn, icon(this.sheet === 'peek' ? ICONS.chevronUp : ICONS.chevronDown));
    this.minBtn.setAttribute('aria-label', this.sheet === 'peek' ? 'Anleitung ausklappen' : 'Anleitung einklappen');
    this.detailsBtn.setAttribute('aria-expanded', String(this.sheet === 'full'));
    setText(this.detailsLabel, this.sheet === 'full' ? 'Weniger' : 'Details');
    this.handle.setAttribute('aria-expanded', String(this.sheet === 'full'));
  }

  private cycleSheet(): void {
    if (this.swiped) return;
    this.setSheet(this.sheet === 'normal' ? 'full' : 'normal');
  }

  private swiped = false;

  /** Swiping the sheet header up or down changes its height. */
  private bindSwipe(): void {
    let startY: number | null = null;
    const start = (e: PointerEvent): void => {
      if (this.layout !== 'sheet') return;
      this.swiped = false;
      startY = e.clientY;
    };
    const end = (e: PointerEvent): void => {
      if (startY === null) return;
      const dy = e.clientY - startY;
      startY = null;
      if (Math.abs(dy) < 36) return;
      this.swiped = true;
      const order: Sheet[] = ['peek', 'normal', 'full'];
      const next = order.indexOf(this.sheet) + (dy < 0 ? 1 : -1);
      this.setSheet(order[Math.max(0, Math.min(order.length - 1, next))]);
      window.setTimeout(() => (this.swiped = false), 0);
    };
    for (const el of [this.handle, this.now]) {
      el.addEventListener('pointerdown', start);
      el.addEventListener('pointerup', end);
      el.addEventListener('pointercancel', () => (startY = null));
    }
  }

  // ---------------------------------------------------------------- dock

  private toolButton(tool: ToolDef): HTMLButtonElement {
    const button = h(
      'button',
      {
        class: 'g7-tool',
        'data-tool': tool.id,
        tabindex: '-1',
        onclick: () => {
          this.callbacks.selectTool(tool.id);
          this.hideToolTip();
        },
        onpointerenter: (e: Event) => {
          if ((e as PointerEvent).pointerType === 'mouse') this.showToolTip(tool, button);
        },
        onpointerleave: () => this.hideToolTip(),
        onfocus: () => {
          if (button.matches(':focus-visible')) this.showToolTip(tool, button);
        },
        onblur: () => this.hideToolTip(),
      },
      icon(tool.icon),
      h('span', { class: 'g7-tool-name' }, tool.short || tool.name),
      h('span', { class: 'g7-tool-badge', 'aria-hidden': 'true' }, 'Nötig'),
    );
    this.toolButtons.set(tool.id, button);
    return button;
  }

  private renderDock(view: GameView): void {
    const key = `${view.tool}|${view.recommendedTool}|${this.layout}`;
    if (key === this.keys.dock) return;
    this.keys.dock = key;
    const buttons = [...this.toolButtons.entries()];
    const focusable = this.toolButtons.has(view.tool) ? view.tool : buttons[0]?.[0];
    for (const [id, button] of buttons) {
      const tool = this.model.tool(id)!;
      const recommended = id === view.recommendedTool;
      button.setAttribute('aria-pressed', String(id === view.tool));
      button.classList.toggle('is-recommended', recommended);
      button.tabIndex = id === focusable ? 0 : -1;
      button.setAttribute(
        'aria-label',
        `${tool.name}${tool.code ? ` (${tool.code})` : ''}${recommended ? ', empfohlen' : ''}`,
      );
    }
    const selected = this.model.tool(view.tool);
    fill(
      this.dockCaption,
      h('span', { class: 'g7-cap-label' }, 'In der Hand:'),
      h('strong', {}, selected?.name ?? '–'),
      selected?.code ? h('span', { class: 'g7-code' }, selected.code) : null,
    );
    this.scrollToTool(view.recommendedTool ?? view.tool);
  }

  private scrollToTool(id: string): void {
    requestAnimationFrame(() => {
      const button = this.toolButtons.get(id);
      const row = this.toolRow;
      if (!button || row.scrollWidth <= row.clientWidth) return this.updateFades();
      const left = button.offsetLeft - row.offsetLeft;
      if (left < row.scrollLeft + 24 || left + button.offsetWidth > row.scrollLeft + row.clientWidth - 24) {
        row.scrollLeft = left - row.clientWidth / 2 + button.offsetWidth / 2;
      }
      this.updateFades();
    });
  }

  private updateFades(): void {
    const row = this.toolRow;
    row.classList.toggle('fade-left', row.scrollLeft > 4);
    row.classList.toggle('fade-right', row.scrollLeft + row.clientWidth < row.scrollWidth - 4);
  }

  private rove(e: KeyboardEvent): void {
    const buttons = [...this.toolButtons.values()];
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    let next = index;
    if (e.key === 'ArrowRight') next = (index + 1) % buttons.length;
    else if (e.key === 'ArrowLeft') next = (index - 1 + buttons.length) % buttons.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = buttons.length - 1;
    else return;
    e.preventDefault();
    e.stopPropagation();
    buttons[index].tabIndex = -1;
    buttons[next].tabIndex = 0;
    buttons[next].focus();
  }

  private showToolTip(tool: ToolDef, button: HTMLElement): void {
    fill(
      this.toolTip,
      h('strong', {}, tool.name),
      tool.code ? h('span', { class: 'g7-code' }, tool.code) : null,
      h('p', {}, tool.description),
    );
    this.toolTip.classList.add('is-open');
    const rect = button.getBoundingClientRect();
    const host = this.el.getBoundingClientRect();
    const width = this.toolTip.offsetWidth;
    const left = Math.max(8, Math.min(host.width - width - 8, rect.left - host.left + rect.width / 2 - width / 2));
    this.toolTip.style.left = `${left}px`;
    this.toolTip.style.bottom = `${host.bottom - rect.top + 12}px`;
  }

  private hideToolTip(): void {
    this.toolTip.classList.remove('is-open');
  }

  // ---------------------------------------------------------------- views

  private renderViews(view: GameView): void {
    setAttr(this.xrayBtn, 'aria-pressed', String(view.xray));
    for (const [id, button] of this.viewButtons) setAttr(button, 'aria-pressed', String(id === view.camera));
  }

  private toggleViews(): void {
    const open = !this.views.classList.contains('is-open');
    this.views.classList.toggle('is-open', open);
    this.viewToggle.setAttribute('aria-expanded', String(open));
  }

  closeViews(): void {
    this.views.classList.remove('is-open');
    this.viewToggle.setAttribute('aria-expanded', 'false');
  }

  /** Short text for screen readers and the menu. */
  summary(view: GameView): string {
    return `Zeit ${clock(view.elapsed)} · Fehler ${view.mistakes} · Genauigkeit ${num(view.accuracy)} %`;
  }
}
