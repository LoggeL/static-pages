/**
 * The whole 2D interface: screens, HUD, dialogs, floating helpers and minigames, drawn in one
 * overlay above the 3D canvas. The overlay itself never takes pointer events; only panels do.
 */
import { readMute } from '../audio';
import type {
  CreateUi,
  GameMode,
  GameView,
  MinigameHooks,
  MinigameSpec,
  Procedure,
  Ui,
  UiCallbacks,
} from '../core/types';
import { h } from './dom';
import { Dialogs } from './dialogs';
import { Hud, type Layout } from './hud';
import { choiceGame } from './minigames/choice';
import { crankGame } from './minigames/crank';
import { holdGame } from './minigames/hold';
import { MinigameHost, type Minigame } from './minigames/host';
import { tensionGame } from './minigames/tension';
import { angleGame, torqueGame } from './minigames/torque';
import { Model, type UiOptions } from './model';
import { Marker, Toasts, Tooltip, type Insets } from './overlay';
import { Screens } from './screens';
import './ui.css';
import './title.css';

function layoutFor(width: number, height: number, title: boolean): Layout {
  if (title) {
    // Tall tablets fit the whole car above the menu. A wide phone needs the space alongside it.
    if (width < 450 || height > width) return 'sheet';
    if (width < 720) return 'side';
  }
  if (height < 560 && width > height) return 'side';
  if (width < 720 || (width < 1000 && height > width)) return 'sheet';
  return 'desk';
}

function gameFor(spec: MinigameSpec): Minigame {
  switch (spec.type) {
    case 'hold':
      return holdGame(spec.seconds, spec.label);
    case 'torque':
      return torqueGame(spec.nm, spec.degrees);
    case 'angle':
      return angleGame(spec.degrees);
    case 'crank':
      return crankGame(spec.turns);
    case 'tension':
      return tensionGame();
    case 'choice':
      return choiceGame(spec.question, spec.options, spec.correct, spec.explain);
  }
}

export function createUiWith(
  root: HTMLElement,
  procedure: Procedure,
  callbacks: UiCallbacks,
  options: UiOptions = {},
): Ui {
  const model = new Model(procedure, options);
  const el = h('div', { class: 'g7', lang: 'de', 'data-screen': 'loading', 'data-layout': 'desk' });
  let view: GameView | null = null;
  let layout: Layout = 'desk';
  let muteSynced = false;
  let mouseOverUi = false;
  let width = 0;
  let height = 0;

  const dialogs = new Dialogs();
  const toasts = new Toasts();
  const tooltip = new Tooltip();
  const marker = new Marker(() => callbacks.focusTarget());

  const minigames = new MinigameHost((active) => {
    el.classList.toggle('has-minigame', active);
    if (active) {
      hud.closeViews();
      dialogs.close(false);
      marker.set(null, width, height, insets());
      tooltip.set(null, width, height);
    }
  });

  /** Anything that changes the game's position first ends a running minigame. */
  const jump = (index: number): void => {
    const from = view?.screen;
    const go = (): void => {
      minigames.cancel();
      // From the title screen the game has to be started before it can jump.
      if (from === 'title') callbacks.start('guide');
      callbacks.jumpToStep(index);
    };
    if (from === 'title' && view?.canResume) {
      dialogs.confirm(
        'Spielstand überschreiben?',
        'Wenn du hier einsteigst, ersetzt du deinen bisherigen Fortschritt beim Zahnriemenwechsel.',
        'Üben',
        go,
      );
    } else go();
  };

  const openSteps = (): void => {
    if (view) dialogs.steps(model, view, jump);
  };

  const openMenu = (): void => {
    if (!view) return;
    // Toggles keep the menu open; redraw it once the game has applied the change.
    const toggle = (change: () => void) => (): void => {
      change();
      requestAnimationFrame(() => requestAnimationFrame(() => dialogs.isOpen && openMenu()));
    };
    dialogs.menu(view, {
      home: callbacks.home,
      steps: openSteps,
      sound: toggle(() => callbacks.toggleMute()),
      xray: toggle(() => callbacks.toggleXray()),
      help: () => dialogs.help(),
      sources: () => dialogs.sources(procedure),
      restart: () =>
        dialogs.confirm('Neu beginnen?', 'Dein Fortschritt in diesem Durchgang geht verloren.', 'Neu beginnen', () => {
          minigames.cancel();
          if (view) callbacks.start(view.mode);
        }),
    });
  };

  const hud = new Hud(model, callbacks, {
    openSteps,
    openMenu,
    toggleMute: () => callbacks.toggleMute(),
  });

  const screens = new Screens(model, callbacks, {
    openSteps,
    openHelp: () => dialogs.help(true),
    openSources: () => dialogs.sources(procedure),
    toggleMute: () => callbacks.toggleMute(),
    start: (mode: GameMode) => {
      if (!screens.canResume) return callbacks.start(mode);
      dialogs.confirm(
        'Neues Spiel starten?',
        'Du beginnst den Zahnriemenwechsel von vorn. Dein Umbau in der freien Werkstatt bleibt erhalten.',
        'Neu starten',
        () => callbacks.start(mode),
      );
    },
  });

  el.append(marker.ring, hud.el, marker.arrow, screens.el, minigames.el, tooltip.el, toasts.el, dialogs.el);
  root.append(el);

  // Presses on the interface must not also act as presses on the 3D scene behind it.
  for (const type of ['pointerdown', 'pointerup', 'click', 'dblclick', 'wheel', 'contextmenu'] as const) {
    el.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
  }
  el.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    mouseOverUi = true;
    tooltip.set(null, width, height);
  });
  el.addEventListener('pointerout', (e) => {
    if (!el.contains(e.relatedTarget as Node | null)) mouseOverUi = false;
  });

  const resize = (): void => {
    width = el.clientWidth || window.innerWidth;
    height = el.clientHeight || window.innerHeight;
    const next = layoutFor(width, height, view?.screen === 'title');
    el.style.setProperty('--g7-vh', `${height / 100}px`);
    if (next === layout && el.dataset.ready) return;
    layout = next;
    el.dataset.layout = next;
    el.dataset.ready = '1';
    hud.setLayout(next);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(el);
  resize();

  // Toasts sit right below the header, wherever it currently ends (it is hidden outside of play).
  const header = hud.panels().find((p) => p.side === 'top')!.el;
  const headerObserver = new ResizeObserver(() => {
    const bottom = header.offsetHeight ? header.getBoundingClientRect().bottom - el.getBoundingClientRect().top : 0;
    el.style.setProperty('--g7-toast-top', `${Math.round(bottom)}px`);
  });
  headerObserver.observe(header);

  const onKey = (e: KeyboardEvent): void => {
    if (view?.screen !== 'play' || e.key !== 'Escape' || dialogs.isOpen || minigames.active) return;
    hud.closeViews();
    if (layout === 'sheet') hud.setSheet('normal');
  };
  window.addEventListener('keydown', onKey);

  function insets(): Insets {
    const result: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
    if (!view) return result;
    const panels: { el: HTMLElement; side: keyof Insets }[] = [];
    if (view.screen === 'play') {
      if (minigames.panel) {
        panels.push(...hud.panels().filter((p) => p.side === 'top'));
        const centred = layout === 'desk' && minigames.el.classList.contains('is-choice');
        if (!centred) panels.push({ el: minigames.panel, side: layout === 'sheet' ? 'bottom' : 'right' });
      } else panels.push(...hud.panels());
    } else if (screens.card) {
      panels.push({ el: screens.card, side: layout === 'sheet' ? 'bottom' : 'left' });
    }

    const host = el.getBoundingClientRect();
    for (const panel of panels) {
      if (panel.el.checkVisibility && !panel.el.checkVisibility({ visibilityProperty: true })) continue;
      const rect = panel.el.getBoundingClientRect();
      if (!rect.width || !rect.height) continue;
      const covered =
        panel.side === 'top'
          ? rect.bottom - host.top
          : panel.side === 'bottom'
            ? host.bottom - rect.top
            : panel.side === 'left'
              ? rect.right - host.left
              : host.right - rect.left;
      const limit = panel.side === 'top' || panel.side === 'bottom' ? host.height : host.width;
      result[panel.side] = Math.max(result[panel.side], Math.round(Math.max(0, Math.min(limit, covered))));
    }
    return result;
  }

  function keepOut(): { left: number; top: number; right: number; bottom: number }[] {
    if (view?.screen !== 'play' || minigames.panel) return [];
    const host = el.getBoundingClientRect();
    return hud.floating().flatMap((button) => {
      const r = button.getBoundingClientRect();
      if (!r.width || !r.height) return [];
      return [{ left: r.left - host.left, top: r.top - host.top, right: r.right - host.left, bottom: r.bottom - host.top }];
    });
  }

  return {
    render(next) {
      const previous = view;
      view = next;
      if (previous?.screen !== next.screen) {
        el.dataset.screen = next.screen;
        resize();
        if (next.screen !== 'play') {
          toasts.clear();
          minigames.cancel();
          marker.set(null, width, height, { top: 0, right: 0, bottom: 0, left: 0 });
        }
        dialogs.close(false);
        hud.closeViews();
        if (next.screen === 'play') hud.setSheet('normal');
      }
      el.dataset.mode = next.mode;
      if (next.screen === 'play') hud.render(next);
      screens.render(next);
      tooltip.set(next.screen === 'play' && !mouseOverUi && !minigames.active ? next.hover : null, width, height);
      if (!muteSynced && next.screen !== 'loading') {
        muteSynced = true;
        // The mute choice is remembered across visits; bring the game in line with it once.
        if (readMute() === true && !next.muted) queueMicrotask(() => callbacks.toggleMute());
      }
    },
    setMarker(position) {
      const show = view?.screen === 'play' && !minigames.active;
      marker.set(show ? position : null, width, height, show && position ? insets() : { top: 0, right: 0, bottom: 0, left: 0 });
    },
    toast(text, kind) {
      toasts.show(text, kind);
    },
    minigame(spec: MinigameSpec, hooks: MinigameHooks) {
      return minigames.open(spec, hooks, gameFor(spec));
    },
    insets,
    keepOut,
    closeMinigame() {
      minigames.cancel();
    },
    modalOpen: () => dialogs.isOpen,
    destroy() {
      minigames.cancel();
      observer.disconnect();
      headerObserver.disconnect();
      window.removeEventListener('keydown', onKey);
      dialogs.destroy();
      toasts.destroy();
      hud.destroy();
      el.remove();
    },
  };
}

export const createUi: CreateUi = (root, procedure, callbacks) => createUiWith(root, procedure, callbacks);
