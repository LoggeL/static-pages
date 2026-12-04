/**
 * Frame shared by all minigames: panel, keyboard capture, animation loop, success flash and the
 * promise the engine waits on. Only one minigame can be open at a time.
 */
import { cue } from '../../audio';
import type { MinigameHooks, MinigameResult, MinigameSpec } from '../../core/types';
import { fill, h, icon, setText, usingKeyboard } from '../dom';
import { ICONS } from '../icons';

export type Tone = 'info' | 'good' | 'bad';

export interface MinigameContext {
  hooks: MinigameHooks;
  /** The graphic and controls go here. */
  body: HTMLElement;
  /** One sentence that says what success means. */
  goal(text: string): void;
  status(text: string, tone?: Tone): void;
  /** Small print about input methods. */
  help(text: string): void;
  /** Show the success flash, then resolve. */
  finish(accuracy: number, message?: string): void;
  /** Return true when the key was used. */
  onKey(handler: (event: KeyboardEvent, down: boolean) => boolean): void;
  /** Called when the window loses focus: stop anything that is being held. */
  onRelease(handler: () => void): void;
  onFrame(handler: (dt: number) => void): void;
  onDispose(handler: () => void): void;
}

export type Minigame = (context: MinigameContext) => void;

export class MinigameHost {
  readonly el = h('div', { class: 'g7-mg-layer' });
  /** The visible panel, used to report insets. */
  panel: HTMLElement | null = null;
  private abort: (() => void) | null = null;

  constructor(private readonly onChange: (active: boolean) => void) {}

  get active(): boolean {
    return Boolean(this.abort);
  }

  cancel(): void {
    this.abort?.();
  }

  open(spec: MinigameSpec, hooks: MinigameHooks, game: Minigame): Promise<MinigameResult> {
    this.cancel();
    return new Promise<MinigameResult>((resolve) => {
      const restore = document.activeElement as HTMLElement | null;
      const keyHandlers: ((e: KeyboardEvent, down: boolean) => boolean)[] = [];
      const releaseHandlers: (() => void)[] = [];
      const frameHandlers: ((dt: number) => void)[] = [];
      const disposers: (() => void)[] = [];
      let finished: number | null = null;
      let closed = false;
      let raf = 0;
      let doneTimer = 0;

      const goalEl = h('p', { class: 'g7-mg-goal' });
      const body = h('div', { class: 'g7-mg-body' });
      const statusEl = h('p', { class: 'g7-mg-status', 'aria-live': 'polite' });
      const helpEl = h('p', { class: 'g7-mg-help' });
      const closeBtn = h(
        'button',
        { class: 'g7-icon-btn g7-flat g7-mg-close', 'aria-label': 'Abbrechen', title: 'Abbrechen (Esc)' },
        icon(ICONS.close),
      );
      const panel = h(
        'div',
        { class: 'g7-mg-panel g7-glass', role: 'dialog', 'aria-label': spec.title },
        h('div', { class: 'g7-mg-head' }, h('h2', {}, spec.title), closeBtn),
        goalEl,
        body,
        statusEl,
        helpEl,
      );
      this.el.className = `g7-mg-layer is-open is-${spec.type}`;
      fill(this.el, panel);
      this.panel = panel;

      const close = (result: MinigameResult): void => {
        if (closed) return;
        closed = true;
        window.removeEventListener('keydown', keydown, true);
        window.removeEventListener('keyup', keyup, true);
        window.removeEventListener('blur', release);
        document.removeEventListener('visibilitychange', release);
        cancelAnimationFrame(raf);
        window.clearTimeout(doneTimer);
        for (const dispose of disposers) dispose();
        this.abort = null;
        this.panel = null;
        this.el.className = 'g7-mg-layer';
        panel.remove();
        this.onChange(false);
        if (restore?.isConnected) restore.focus({ preventScroll: true });
        resolve(result);
      };
      // Closing after success must not throw the success away.
      const abort = (): void =>
        close(finished === null ? { completed: false, accuracy: 0 } : { completed: true, accuracy: finished });
      this.abort = abort;
      closeBtn.addEventListener('click', abort);

      const release = (): void => {
        for (const handler of releaseHandlers) handler();
      };
      const key = (e: KeyboardEvent, down: boolean): void => {
        if (e.key === 'Escape') {
          if (down) abort();
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        // The close button keeps its normal keyboard behaviour.
        if (document.activeElement === closeBtn && (e.key === 'Enter' || e.key === ' ')) return;
        if (e.key === 'Tab') return;
        let used = false;
        if (finished === null) for (const handler of keyHandlers) used = handler(e, down) || used;
        if (used) {
          e.preventDefault();
          e.stopPropagation();
        }
      };
      const keydown = (e: KeyboardEvent): void => key(e, true);
      const keyup = (e: KeyboardEvent): void => key(e, false);
      window.addEventListener('keydown', keydown, true);
      window.addEventListener('keyup', keyup, true);
      window.addEventListener('blur', release);
      document.addEventListener('visibilitychange', release);

      const context: MinigameContext = {
        hooks,
        body,
        goal: (text) => setText(goalEl, text),
        status: (text, tone = 'info') => {
          setText(statusEl, text);
          statusEl.dataset.tone = tone;
        },
        help: (text) => setText(helpEl, text),
        finish: (accuracy, message = 'Passt!') => {
          if (finished !== null || closed) return;
          finished = Math.max(0, Math.min(1, accuracy));
          cue('confirm');
          body.classList.add('is-done');
          panel.append(
            h(
              'div',
              { class: 'g7-mg-done', role: 'status' },
              h('span', {}, icon(ICONS.check)),
              h('strong', {}, message),
            ),
          );
          doneTimer = window.setTimeout(() => close({ completed: true, accuracy: finished! }), 850);
        },
        onKey: (handler) => keyHandlers.push(handler),
        onRelease: (handler) => releaseHandlers.push(handler),
        onFrame: (handler) => frameHandlers.push(handler),
        onDispose: (handler) => disposers.push(handler),
      };

      this.onChange(true);
      game(context);

      let last = performance.now();
      const frame = (now: number): void => {
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        if (finished === null) for (const handler of frameHandlers) handler(dt);
        if (!closed) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);

      // Keyboard players land on the main control; after a tap or click no focus ring should appear.
      // (The keys work either way, they are captured on the window.)
      if (usingKeyboard()) {
        (body.querySelector<HTMLElement>('[data-autofocus]') ?? closeBtn).focus({ preventScroll: true });
      } else if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    });
  }
}
