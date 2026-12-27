/** The free workshop is a sibling of the guided interface. It never writes game state directly. */
import type { Insets, ScreenRect } from '../game/camera';
import type { FreeCamera, FreeRow, SandboxCommand, SandboxPreset, SandboxView } from '../sandbox/ui';
import { coarsePointer, fill, h, setAttr, setText } from './dom';
import { createFinishPanel, type FinishPanel } from './finish';
import { symbol, type GarageIcon } from './sandboxIcons';
import { actionIcon, actionLabel, inTray, PartBrowser, partIcon, ZONES } from './sandboxParts';
import { garageMark } from './screens';
import './sandbox.css';

const PANELS = {
  parts: ['Bauteile', 'Teile', 'parts'],
  tray: ['Ablage', 'Ablage', 'tray'],
  finish: ['Lack & Licht', 'Lack', 'design'],
  views: ['Ansichten', 'Ansicht', 'views'],
  scenes: ['Szenen', 'Szenen', 'scenes'],
} as const;
type Panel = keyof typeof PANELS;
type Popup = 'menu' | 'lift' | 'help' | 'reset' | 'replace' | 'delete';

const VIEWS: [FreeCamera, string, GarageIcon][] = [
  ['overview', 'Gesamtansicht', 'front'],
  ['bay', 'Motorraum', 'engine'],
  ['wheelArch', 'Radhaus', 'wheel'],
  ['underside', 'Unterboden', 'lift'],
  ['timing', 'Zahnriemen', 'timing'],
  ['rear', 'Heck', 'tail'],
  ['side', 'Seite', 'doors'],
  ['interior', 'Innenraum', 'cabin'],
];
const LIFT = { down: 'Unten', mid: 'Mitte', up: 'Oben' } as const;
const SCENES: Record<SandboxPreset, GarageIcon> = {
  stock: 'front', engine: 'engine', brakes: 'wheel', timing: 'timing', strip: 'parts',
};

function button(id: string, label: string, glyph: GarageIcon, click: () => void, text?: string): HTMLButtonElement {
  return h('button', { class: 'sb-btn', 'data-sb': id, title: label, 'aria-label': label, onclick: click },
    symbol(glyph), text ? h('span', {}, text) : null);
}

function label(button: HTMLButtonElement, title: string): void {
  if (button.title !== title) {
    button.title = title;
    button.setAttribute('aria-label', title);
  }
}

function pressed(button: HTMLButtonElement, on: boolean): void {
  setAttr(button, 'aria-pressed', String(on));
}

function divider(): HTMLElement {
  return h('i', { class: 'sb-divider', 'aria-hidden': 'true' });
}

export class SandboxHud {
  readonly el = h('div', { class: 'sb', lang: 'de', hidden: true });
  private view: SandboxView | null = null;
  private panel: Panel | null = null;
  private readonly spots = h('div', { class: 'sb-spots' });
  private readonly templates = h('div', { class: 'sb-scenes' });
  private popup: Popup | null = null;
  private readonly top = h('header', { class: 'sb-top' });
  private readonly rail = h('div', { class: 'sb-rail sb-glass', role: 'group', 'aria-label': 'Schnellzugriff' });
  private readonly dock = h('nav', { class: 'sb-dock sb-glass', 'aria-label': 'Werkstatt' });
  private readonly side = h('aside', { class: 'sb-side sb-glass', 'aria-labelledby': 'sb-heading', id: 'sb-side', hidden: true });
  private readonly pane = h('div', { class: 'sb-paneBody' });
  private readonly heading = h('h2', { id: 'sb-heading' });
  private readonly detail = h('section', { class: 'sb-context sb-glass', 'aria-label': 'Auswahl', hidden: true });
  private readonly hint = h('div', { class: 'sb-hint', hidden: true });
  private readonly modal = h('dialog', { class: 'sb-dialog sb-glass', 'aria-labelledby': 'sb-dialog-title' });
  private readonly photo = h('div', { class: 'sb-photo sb-glass', role: 'group', 'aria-label': 'Fotomodus', hidden: true });

  private readonly home = button('home', 'Zum Startmenü', 'back', () => this.send({ type: 'home' }));
  private readonly undo = button('undo', 'Rückgängig (Z)', 'undo', () => this.send({ type: 'undo' }));
  private readonly redo = button('redo', 'Wiederholen (Y)', 'redo', () => this.send({ type: 'redo' }));
  private readonly sound = button('mute', 'Ton', 'soundOff', () => this.send({ type: 'mute' }));
  private readonly engine = button('engine', 'Motor starten', 'engine', () => this.send({ type: 'engine' }), 'Motor');
  private readonly engineStatus = h('span', { class: 'sb-status' });
  private readonly rev = button('rev', 'Gas geben', 'rev', () => {
    this.send({ type: 'rev' });
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.rev.querySelector('.sb-needle')?.animate?.([
        { transform: 'rotate(0deg)' },
        { transform: 'rotate(129deg)', offset: 0.21 },
        { transform: 'rotate(58deg)', offset: 0.5 },
        { transform: 'rotate(0deg)' },
      ], 1150);
    }
  }, 'Gas');
  private readonly lift = button('lift', 'Hebebühne', 'lift', () => this.openPopup('lift'));
  private readonly levels = new Map<SandboxView['lift'], HTMLButtonElement>();
  private readonly hood = button('hood', 'Motorhaube öffnen (H)', 'hood', () => this.act('car.hood'), 'Haube');
  private readonly doors = button('doors', 'Türen öffnen', 'doors', () => this.send({ type: 'doors' }), 'Türen');
  private readonly crank = button('crank', 'Kurbelwelle drehen', 'timing', () => this.send({ type: 'crank' }), 'Drehen');
  private readonly xray = button('xray', 'Röntgenansicht (X)', 'xray', () => this.send({ type: 'xray' }), 'Röntgen');
  private readonly photoButton = button('photo', 'Fotomodus (P)', 'camera', () => this.send({ type: 'photo' }), 'Foto');
  private readonly spin = button('spin', 'Kamera kreisen lassen', 'restart', () => this.send({ type: 'spin' }), 'Kreisen');
  private readonly tabButtons = new Map<Panel, HTMLButtonElement>();
  private readonly partCount = h('span', { class: 'sb-badge' });
  private readonly trayCount = h('span', { class: 'sb-badge' });
  private readonly lists = new Map<Panel, PartBrowser>();
  private readonly cameraButtons = new Map<FreeCamera, HTMLButtonElement>();
  private finish?: FinishPanel;
  private finishKey = '';
  private detailKey = '';
  private hintTimer = 0;
  private hinted = false;

  constructor(root: HTMLElement, private readonly send: (command: SandboxCommand) => void) {
    this.buildHeader();
    this.rail.append(this.hood, this.doors, this.crank, divider(), this.xray, this.photoButton);
    for (const id of Object.keys(PANELS) as Panel[]) {
      const [name, short, glyph] = PANELS[id];
      const tab = button(id, name, glyph, () => this.showPanel(this.panel === id ? null : id));
      tab.append(h('span', { class: 'sb-full' }, name), h('span', { class: 'sb-short' }, short));
      if (id === 'parts') tab.append(this.partCount);
      if (id === 'tray') tab.append(this.trayCount);
      tab.setAttribute('aria-controls', this.side.id);
      tab.setAttribute('aria-expanded', 'false');
      this.tabButtons.set(id, tab);
      this.dock.append(tab);
    }
    this.side.append(h('div', { class: 'sb-sideHead' }, this.heading,
      button('close', 'Seitenleiste schließen', 'close', () => this.showPanel(null))), this.pane);
    const snap = button('capture', 'Foto speichern', 'camera', () => this.send({ type: 'capture' }), 'Foto speichern');
    snap.classList.add('sb-primary');
    this.photo.append(this.spin, snap, button('exit-photo', 'Fotomodus beenden', 'close', () => this.send({ type: 'photo' })));
    this.modal.addEventListener('keydown', (event) => event.stopPropagation());
    this.modal.addEventListener('cancel', (event) => { event.preventDefault(); this.dismiss(); });
    this.modal.addEventListener('click', (event) => {
      if (event.target !== this.modal) return;
      const r = this.modal.getBoundingClientRect();
      if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) this.dismiss();
    });
    this.el.addEventListener('pointerdown', () => this.hideHint(), { passive: true });
    this.el.append(this.top, this.rail, this.side, this.hint, this.detail, this.dock, this.photo, this.modal);
    root.append(this.el);
    this.el.addEventListener('focusin', this.placeInputs);
    this.el.addEventListener('focusout', this.placeInputs);
    window.visualViewport?.addEventListener('resize', this.placeInputs);
    window.visualViewport?.addEventListener('scroll', this.placeInputs);
  }

  private readonly placeInputs = (): void => {
    if (!this.view) return;
    const viewport = window.visualViewport;
    const active = document.activeElement;
    const editing = active?.matches('.sb input[type=search], .sb input[type=text]');
    const covered = viewport && editing ? window.innerHeight - viewport.height - viewport.offsetTop : 0;
    this.el.classList.toggle('typing', covered > 100);
    if (covered > 100) {
      this.el.style.setProperty('--sb-keyboard', Math.round(covered) + 'px');
      if (active?.closest('.sf-plate')) this.pane.scrollTop = this.pane.scrollHeight;
    }
  };

  private buildHeader(): void {
    this.home.classList.add('sb-brand', 'sb-glass');
    this.home.append(garageMark(), h('span', {}, h('small', {}, 'Golf VII'), h('b', {}, 'Schrauberbox')));
    this.engine.append(this.engineStatus);
    const levels = h('div', { class: 'sb-levels', role: 'group', 'aria-label': 'Hebebühne' }, symbol('lift'));
    for (const to of Object.keys(LIFT) as SandboxView['lift'][]) {
      const level = h('button', { class: 'sb-btn', 'data-sb': 'lift-' + to, 'aria-label': 'Hebebühne ' + LIFT[to],
        onclick: () => this.send({ type: 'lift', to }) }, LIFT[to]);
      levels.append(level);
      this.levels.set(to, level);
    }
    this.top.append(this.home, h('div', { class: 'sb-controls sb-glass' }, this.engine, this.rev, divider(), levels, this.lift),
      h('div', { class: 'sb-history sb-glass' }, this.undo, this.redo, divider(), this.sound,
        button('menu', 'Menü', 'options', () => this.openPopup('menu'))));
  }

  /** Render only on state changes. Opening a drawer and typing in a filter need no game command. */
  render(view: SandboxView | null): void {
    const previous = this.view;
    this.view = view;
    this.el.hidden = !view;
    if (!view) {
      if (previous) {
        this.hideHint();
        this.dismiss();
        this.showPanel(null);
      }
      return;
    }
    if (view.photo !== previous?.photo) {
      this.el.classList.toggle('is-photo', view.photo);
      this.photo.hidden = !view.photo;
      if (view.photo) this.showPanel(null);
    }
    if (view.photo) {
      this.hideHint();
      pressed(this.spin, view.spin);
      label(this.spin, view.spin ? 'Kamera anhalten' : 'Kamera kreisen lassen');
      setText(this.spin.lastElementChild!, view.spin ? 'Anhalten' : 'Kreisen');
      return;
    }
    const selected = view.rows.find((row) => row.id === view.selected);
    if (!previous && !this.hinted && !selected) this.showHint();
    if (selected || view.progress) this.hideHint();
    const hood = view.rows.find((row) => row.id === 'car.hood');
    const doorRows = view.rows.filter((row) => /^car\.door[FR][LR]$/.test(row.id)
      && !view.rows.some((carrier) => carrier.id === 'car.doorCarrier' + row.id.slice(-2) && carrier.removed));
    const doorsOpen = doorRows.length > 0 && doorRows.every((row) => row.removed);
    this.hood.disabled = !hood || view.busy;
    this.doors.disabled = !doorRows.length || view.busy;
    this.crank.disabled = view.busy || view.engine;
    this.undo.disabled = !view.canUndo || view.busy;
    this.redo.disabled = !view.canRedo || view.busy;
    this.engine.disabled = view.busy;
    this.rev.hidden = !view.engine;
    this.rev.disabled = view.busy;
    this.lift.disabled = view.busy;
    this.photoButton.disabled = view.busy;

    if (view.muted !== previous?.muted) fill(this.sound, symbol(view.muted ? 'soundOff' : 'soundOn'));
    label(this.sound, view.muted ? 'Ton einschalten (M)' : 'Ton ausschalten (M)');
    label(this.engine, view.engine ? 'Motor abstellen' : view.engineBlock ? 'Motor starten · ' + view.engineBlock : 'Motor starten');
    label(this.hood, hood?.removed ? 'Motorhaube schließen (H)' : 'Motorhaube öffnen (H)');
    label(this.doors, doorsOpen ? 'Türen schließen' : 'Türen öffnen');
    label(this.lift, 'Hebebühne · ' + LIFT[view.lift]);
    pressed(this.hood, !!hood?.removed);
    pressed(this.doors, doorsOpen);
    pressed(this.xray, view.xray);
    pressed(this.engine, view.engine);
    this.engine.classList.toggle('is-blocked', !view.engine && !!view.engineBlock);
    setText(this.engineStatus, view.engine ? 'An' : 'Aus');
    for (const [to, btn] of this.levels) {
      pressed(btn, view.lift === to);
      btn.disabled = view.busy;
    }
    setText(this.partCount, String(view.rows.length));
    const stored = view.rows.filter(inTray).length;
    setText(this.trayCount, String(stored));
    this.trayCount.classList.toggle('is-full', !!stored);
    if (this.panel && this.isCompact() && (view.progress || (selected && previous?.selected !== selected.id))) {
      this.showPanel(null);
    }
    this.refreshPanel(view);
    this.refreshSelection(view, selected);
  }

  private showHint(): void {
    this.hinted = true;
    const touch = coarsePointer();
    fill(this.hint, h('span', {}, symbol('target'), touch ? 'Antippen zum Auswählen' : 'Klick zum Auswählen'),
      h('span', {}, symbol('tools'), touch ? 'Nochmal tippen zum Schrauben' : 'Zweiter Klick zum Schrauben'),
      h('span', {}, symbol('drag'), 'Ziehen zum Drehen'));
    this.hint.hidden = false;
    this.hintTimer = window.setTimeout(() => this.hideHint(), 7800);
  }

  private hideHint(): void {
    this.hint.hidden = true;
    window.clearTimeout(this.hintTimer);
  }

  private act(id: string): void {
    const row = this.view?.rows.find((item) => item.id === id);
    if (!row || this.view?.busy) return;
    this.send({ type: row.before.length ? 'assembly' : 'toggle', id });
  }

  private showPanel(id: Panel | null): void {
    this.hideHint();
    this.panel = id;
    this.el.dataset.panel = id ?? '';
    this.side.hidden = !id;
    for (const [key, tab] of this.tabButtons) setAttr(tab, 'aria-expanded', String(key === id));
    this.cameraButtons.clear();
    if (!id || !this.view) {
      if (this.side.contains(document.activeElement)) (document.activeElement as HTMLElement)?.blur();
      this.el.classList.remove('typing');
      return;
    }
    const [name, , glyph] = PANELS[id];
    fill(this.heading, symbol(glyph), name);
    switch (id) {
      case 'parts':
      case 'tray': {
        if (!this.lists.has(id)) this.lists.set(id, new PartBrowser(id === 'tray', {
          find: (part) => {
            if (this.isCompact()) this.showPanel(null);
            this.send({ type: 'select', id: part, focus: true });
          },
          act: (part) => {
            if (this.isCompact()) this.showPanel(null);
            this.act(part);
          },
          parts: () => this.showPanel('parts'),
        }));
        fill(this.pane, this.lists.get(id)!.el);
        break;
      }
      case 'finish':
        this.finish ??= createFinishPanel(this.view.finish, (finish) => this.send({ type: 'finish', finish }));
        fill(this.pane, this.finish);
        break;
      case 'views':
        fill(this.pane, h('div', { class: 'sb-views' }, ...VIEWS.map(([to, name, icon], index) => {
          const btn = button('camera-' + to, name, icon, () => this.camera(to), name);
          btn.append(h('kbd', {}, index + 1));
          this.cameraButtons.set(to, btn);
          return btn;
        })));
        break;
      case 'scenes': {
        const switchTo = (garage: boolean) => {
          pressed(list, !garage);
          pressed(mine, garage);
          this.spots.hidden = !garage;
          this.templates.hidden = garage;
          this.pane.scrollTop = 0;
        };
        const list = button('templates', 'Vorlagen', 'scenes', () => switchTo(false), 'Vorlagen');
        const mine = button('garage', 'Meine Garage', 'front', () => switchTo(true), 'Meine Garage');
        fill(this.pane, h('div', { class: 'sb-scene-tabs' }, list, mine), this.templates, this.spots);
        switchTo(false);
        fill(this.templates, ...this.view.presets.map(({ id, title, detail }) => {
          const preset = button('preset-' + id, title, SCENES[id], () => {
            this.showPanel(null);
            this.send({ type: 'preset', id });
          });
          preset.append(h('span', {}, h('strong', {}, title), h('small', {}, detail)), symbol('chevronRight'));
          return preset;
        }));
        break;
      }
    }
    this.pane.scrollTop = 0;
    this.refreshPanel(this.view);
  }

  private refreshPanel(view: SandboxView): void {
    if (!this.panel) return;
    if (this.panel === 'finish' && this.finish) {
      this.finish.inert = view.busy;
      const key = JSON.stringify(view.finish);
      if (key !== this.finishKey) {
        this.finish.refresh(view.finish);
        this.finishKey = key;
      }
    }
    if (this.panel === 'views') for (const [to, btn] of this.cameraButtons) pressed(btn, view.camera === to);
    if (this.panel === 'scenes') {
      this.refreshParking(view);
      this.pane.querySelectorAll('button').forEach((btn) => btn.disabled = view.busy);
    }
    this.lists.get(this.panel)?.render(view);
  }

  private refreshParking(view: SandboxView): void {
    fill(this.spots, ...view.slots.map((slot, index) => {
      const title = 'Platz ' + (index + 1);
      const save = button('park-' + index, 'Aktuellen Golf auf ' + title + ' speichern', slot ? 'save' : 'plus', () => {
        if (slot) this.openPopup('replace', index);
        else this.send({ type: 'park', index });
      });
      if (!slot) {
        save.classList.add('sb-spot-empty');
        save.append(h('span', {}, h('strong', {}, title), h('small', {}, 'Aktuellen Golf speichern')));
        return save;
      }
      const load = button('retrieve-' + index, title + ' laden', 'front', () => {
        this.showPanel(null);
        this.send({ type: 'retrieve', index });
      });
      if (slot.thumbnail) fill(load, h('img', { alt: '', src: slot.thumbnail }));
      const color = h('i', { 'aria-hidden': 'true' });
      color.style.background = slot.paint;
      const info = slot.altered === 0 ? 'Komplett' : slot.altered === 1 ? '1 Änderung' : slot.altered + ' Änderungen';
      load.append(h('span', {}, h('small', {}, title + ' · ' + info), h('strong', {}, color, slot.plate), h('b', {}, 'Laden')));
      const clear = button('vacate-' + index, title + ' freigeben', 'trash', () => this.openPopup('delete', index));
      return h('section', { class: 'sb-spot' }, load, h('div', {}, save, clear));
    }), h('p', {}, 'Die Stellplätze bleiben in diesem Browser gespeichert. Beim Laden kannst du mit „Rückgängig“ zu deinem letzten Umbau zurück.'));
  }

  private refreshSelection(view: SandboxView, row?: FreeRow): void {
    const key = [view.progress, row?.id, row?.action, row?.before.join(), view.busy].join('|');
    if (key === this.detailKey) return;
    this.detailKey = key;
    this.detail.hidden = !row && !view.progress;
    this.el.classList.toggle('has-selection', !!row);
    this.el.classList.toggle('has-progress', !!view.progress);
    if (view.progress) {
      fill(this.detail, h('span', { class: 'sb-progress', role: 'status' }, symbol('tools'), view.progress),
        button('cancel', 'Aktion abbrechen', 'close', () => this.send({ type: 'cancel' }), 'Abbrechen'),
        button('complete', 'Sofort abschließen', 'restAll', () => this.send({ type: 'complete' }), 'Fertigstellen'));
      return;
    }
    if (!row) return;
    const id = row.id;
    const first = view.rows.find((item) => item.id === row.before[0]);
    const heading = h('div', { class: 'sb-meta' },
      h('div', { class: 'sb-zone' }, symbol(partIcon(row)), inTray(row) ? 'Ablage' : ZONES[row.zone][0]),
      h('strong', { title: row.label }, row.label),
    );
    if (first) {
      const next = h('button', {
        class: 'sb-next', 'data-sb': 'first', title: first.label + ' anzeigen',
        onclick: () => this.send({ type: 'select', id: first.id, focus: true }),
      }, symbol('arrow'), h('span', {}, 'Zuerst ' + first.label));
      heading.append(next);
    } else if (row.detail) heading.append(h('small', { title: row.detail }, row.detail));

    const toggle = button(row.before.length ? 'assembly' : 'toggle', actionLabel(row), actionIcon(row),
      () => this.act(id), row.action);
    toggle.classList.add('sb-primary');
    if (row.before.length) toggle.append(h('b', {}, '+' + row.before.length));
    toggle.disabled = view.busy;
    const inspect = button('inspect', 'Einzeln ansehen', 'inspect', () => this.send({ type: 'inspect', id }), '3D');
    inspect.disabled = view.busy;
    const focus = button('focus', 'Teil fokussieren (F)', 'target', () => this.send({ type: 'focus', id }));
    fill(this.detail, heading, button('clear', 'Auswahl aufheben', 'close', () => this.send({ type: 'select', id: null })),
      h('div', { class: 'sb-actions' }, focus, inspect, toggle));
  }

  private camera(to: FreeCamera): void {
    this.showPanel(null);
    this.send({ type: 'camera', to });
  }

  private openPopup(type: Popup, index = 0): void {
    const view = this.view;
    if (!view) return;
    this.hideHint();
    this.popup = type;
    const title = {
      menu: 'Werkstatt', lift: 'Hebebühne', help: 'Steuerung', reset: 'Golf zurücksetzen?',
      replace: 'Platz ' + (index + 1) + ' überschreiben?', delete: 'Platz ' + (index + 1) + ' freigeben?',
    }[type];
    const head = h('div', { class: 'sb-sideHead' }, h('h2', { id: 'sb-dialog-title' }, title),
      button('close-popup', 'Schließen', 'close', () => this.dismiss()));
    const content = h('div', { class: 'sb-popupBody' });
    const run = (command: SandboxCommand) => () => { this.dismiss(); this.send(command); };
    if (type === 'menu') {
      const menu = (id: string, name: string, icon: GarageIcon, onClick: () => void) => {
        const btn = button(id, name, icon, onClick, name);
        content.append(btn);
        return btn;
      };
      menu('help', 'Steuerung', 'help', () => this.openPopup('help'));
      menu('menu-sound', view.muted ? 'Ton einschalten' : 'Ton ausschalten', view.muted ? 'soundOff' : 'soundOn', run({ type: 'mute' }));
      menu('menu-crank', 'Kurbelwelle drehen', 'timing', run({ type: 'crank' })).disabled = view.engine || view.busy;
      menu('menu-photo', 'Fotomodus', 'camera', run({ type: 'photo' })).disabled = view.busy;
      menu('reset', 'Zurücksetzen', 'restart', () => this.openPopup('reset')).disabled = view.busy;
      menu('menu-home', 'Zum Startmenü', 'home', run({ type: 'home' }));
    } else if (type === 'lift') {
      for (const [to, btn] of this.levels) {
        const level = button('level-' + to, btn.ariaLabel ?? LIFT[to], view.lift === to ? 'check' : 'lift',
          run({ type: 'lift', to }), LIFT[to]);
        pressed(level, view.lift === to);
        content.append(level);
      }
    } else if (type === 'help') {
      const touch = coarsePointer();
      content.append(
        h('p', {}, touch
          ? 'Tippe ein Teil an, um es auszuwählen. Tippe noch einmal, um es zu lösen oder einzubauen.'
          : 'Klicke ein Teil an, um es auszuwählen. Klicke noch einmal, um es zu lösen oder einzubauen.'),
        h('p', {}, 'Die Zahl mit Pluszeichen zeigt, wie viele andere Teile die Werkstatt dafür zuerst bewegt. Über „Zuerst“ wählst du das nächste Teil selbst aus.'),
        h('p', {}, touch
          ? 'Ziehe mit einem Finger, um die Ansicht zu drehen. Mit zwei Fingern kannst du zoomen und verschieben.'
          : 'Ziehe zum Drehen, nutze das Mausrad zum Zoomen und die rechte Maustaste zum Verschieben.'),
      );
      if (!touch) {
        content.append(h('dl', {}, ...[
          ['1 bis 8', 'Ansicht wechseln'], ['/', 'Teile suchen'], ['F', 'Auswahl fokussieren'], ['H', 'Motorhaube'],
          ['X', 'Röntgenansicht'], ['P', 'Fotomodus'], ['M', 'Ton'], ['Z / Y', 'Rückgängig oder wiederholen'],
        ].flatMap(([key, action]) => [h('dt', {}, key), h('dd', {}, action)])));
      }
    } else if (type === 'replace' || type === 'delete') {
      const save = type === 'replace';
      const action = save ? 'Ersetzen' : 'Löschen';
      const confirm = button('parking-confirm', action, save ? 'save' : 'trash',
        run({ type: save ? 'park' : 'vacate', index }), action);
      confirm.classList.add('sb-primary');
      content.append(h('p', {}, save
        ? 'Der aktuelle Golf ersetzt den gespeicherten Umbau auf diesem Platz.'
        : 'Du löschst nur die gespeicherte Kopie. Dein Golf in der Werkstatt bleibt unverändert.'),
        h('div', { class: 'sb-actions' }, button('parking-cancel', 'Abbrechen', 'close', () => this.dismiss(), 'Abbrechen'), confirm));
    } else {
      const confirm = button('reset-confirm', 'Zurücksetzen', 'restart', run({ type: 'reset' }), 'Zurücksetzen');
      confirm.classList.add('sb-primary');
      content.append(h('p', {}, 'Der Golf wird wieder zusammengebaut und erhält seine ursprünglichen Farben. Deine Stellplätze und der Zahnriemen-Spielstand bleiben erhalten.'),
        h('div', { class: 'sb-actions' }, button('reset-cancel', 'Abbrechen', 'close', () => this.dismiss(), 'Abbrechen'), confirm));
    }
    this.modal.dataset.popup = type;
    fill(this.modal, head, content);
    if (!this.modal.open) this.modal.showModal();
    else head.querySelector('button')!.focus({ preventScroll: true });
  }

  private dismiss(): void {
    this.popup = null;
    if (this.modal.open) this.modal.close();
  }

  private isCompact(): boolean {
    return window.matchMedia('(max-width: 760px), (max-width: 980px) and (orientation: portrait), (max-height: 480px)').matches;
  }

  insets(ignoreDetail = false): Insets {
    const result = { top: 0, right: 0, bottom: 0, left: 0 };
    if (!this.view || this.view.photo) return result;
    result.top = this.top.getBoundingClientRect().bottom;
    const rail = this.rail.getBoundingClientRect();
    if (rail.width) result.right = window.innerWidth - rail.left;
    for (const item of [this.dock, this.side, this.detail]) {
      // A direct selection must leave the same canvas point clickable a second time.
      if (ignoreDetail && item === this.detail) continue;
      const rect = item.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      if (item === this.side && getComputedStyle(this.side).getPropertyValue('--sb-sheet').trim() !== '1') {
        result.left = rect.right;
      } else result.bottom = Math.max(result.bottom, window.innerHeight - rect.top);
    }
    for (const side of Object.keys(result) as (keyof Insets)[]) result[side] = Math.round(result[side]);
    return result;
  }

  keepOut(): ScreenRect[] {
    if (!this.view || this.view.photo) return [];
    const rects: ScreenRect[] = [];
    for (const item of [this.rail, this.detail]) {
      const { left, top, right, bottom } = item.getBoundingClientRect();
      if (right > left && bottom > top) rects.push({ left, top, right, bottom });
    }
    return rects;
  }

  key(key: string): boolean {
    const view = this.view;
    if (!view) return false;
    this.hideHint();
    if (this.popup) {
      if (key === 'Escape') this.dismiss();
      return true;
    }
    if (key === 'Escape') {
      if (view.photo) this.send({ type: 'photo' });
      else if (this.panel) this.showPanel(null);
      else if (view.progress) this.send({ type: 'cancel' });
      else if (view.selected) this.send({ type: 'select', id: null });
      else this.openPopup('menu');
      return true;
    }
    const shortcut = key.toLowerCase();
    const camera = VIEWS[Number(key) - 1];
    if (camera) { this.camera(camera[0]); return true; }
    if (shortcut === 'p' && !view.busy) { this.send({ type: 'photo' }); return true; }
    if (view.photo) {
      if (key !== 'Enter') return false;
      this.send({ type: 'capture' });
      return true;
    }
    switch (shortcut) {
      case '/':
        this.showPanel('parts');
        this.lists.get('parts')!.focusSearch();
        break;
      case 'enter': if (view.selected) this.act(view.selected); else return false; break;
      case 'f': if (view.selected) this.send({ type: 'focus', id: view.selected }); else return false; break;
      case 'x': this.send({ type: 'xray' }); break;
      case 'm': this.send({ type: 'mute' }); break;
      case 'h': this.act('car.hood'); break;
      case 'z': if (!this.undo.disabled) this.send({ type: 'undo' }); break;
      case 'y': if (!this.redo.disabled) this.send({ type: 'redo' }); break;
      default: return false;
    }
    return true;
  }

  destroy(): void {
    window.visualViewport?.removeEventListener('resize', this.placeInputs);
    window.visualViewport?.removeEventListener('scroll', this.placeInputs);
    this.dismiss();
    this.hideHint();
    this.el.remove();
  }
}
