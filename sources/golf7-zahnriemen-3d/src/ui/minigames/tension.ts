/**
 * Setting the belt tensioner: turn the eccentric until the pointer sits in the notch, then lock it.
 * progress: -1..1, 0 = pointer exactly in the notch.
 */
import { cue } from '../../audio';
import { clamp, h, icon, svg } from '../dom';
import { ICONS } from '../icons';
import { circularDrag, polar } from './controls';
import type { Minigame } from './host';

const TOLERANCE = 0.06;
/** Eccentric degrees from fully relaxed to the notch. */
const DEG_TO_NOTCH = 100;

export function tensionGame(): Minigame {
  return (ctx) => {
    // -------------------------------------------------- magnified view of pointer and notch
    const window_ = svg('svg', { viewBox: '0 0 300 108', class: 'g7-notch', 'aria-hidden': 'true' });
    const pointer = svg(
      'g',
      { class: 'g7-notch-pointer' },
      svg('path', { d: 'M-9 8H9V46L0 68L-9 46Z' }),
      svg('text', { x: 0, y: 30 }, '▼'),
    );
    window_.append(
      svg('path', { d: 'M8 60H136L150 82L164 60H292V100H8Z', class: 'g7-notch-plate' }),
      svg('path', { d: 'M136 60L150 82L164 60', class: 'g7-notch-v' }),
      svg('line', { x1: 150, y1: 84, x2: 150, y2: 100, class: 'g7-notch-centre' }),
      svg('text', { x: 190, y: 90, class: 'g7-notch-label' }, '◀ Kerbe'),
      pointer,
    );

    // -------------------------------------------------- the eccentric
    const rotor = svg('g', {});
    const knob = svg('svg', { viewBox: '0 0 160 160', class: 'g7-eccentric', 'aria-hidden': 'true' });
    knob.append(svg('circle', { cx: 80, cy: 80, r: 74, class: 'g7-dial-face' }));
    for (let i = 0; i < 24; i++) {
      const [x, y] = polar(80, 80, 67, i * 15);
      knob.append(svg('circle', { cx: x, cy: y, r: 2, class: 'g7-knurl' }));
    }
    rotor.append(
      svg('circle', { cx: 80, cy: 80, r: 56, class: 'g7-pulley-face' }),
      svg('circle', { cx: 80, cy: 68, r: 31, class: 'g7-pulley-hub' }),
      svg('path', { d: 'M95 68l-7.500 13h-15L65 68l7.500-13h15z', class: 'g7-hex' }),
      svg('rect', { x: 74, y: 104, width: 12, height: 26, rx: 6, class: 'g7-grip-mark' }),
    );
    knob.append(rotor);
    const surface = h(
      'div',
      {
        class: 'g7-dial-surface',
        tabindex: '0',
        role: 'slider',
        'aria-label': 'Exzenter der Spannrolle',
        'aria-valuemin': '-100',
        'aria-valuemax': '100',
        'data-autofocus': true,
      },
      knob,
    );

    let knobAngle = (1 + clamp(ctx.hooks.initialPointer ?? -0.55, -1, 1)) * DEG_TO_NOTCH;
    const wanted = (): number => clamp(-1 + knobAngle / DEG_TO_NOTCH, -1, 1);
    let shown = wanted();
    let inside = false;
    let wrong = 0;
    let done = false;
    let used = false;

    const draw = (): void => {
      pointer.setAttribute('transform', `translate(${150 + shown * 130} 0)`);
      rotor.setAttribute('transform', `rotate(${knobAngle} 80 80)`);
      const now = Math.abs(shown) <= TOLERANCE;
      if (now !== inside) {
        inside = now;
        if (now) {
          cue('notch');
          navigator.vibrate?.(15);
        }
        window_.classList.toggle('is-inside', now);
        confirm.classList.toggle('is-ready', now);
      }
      const text = now ? 'Zeiger sitzt in der Kerbe' : shown < 0 ? 'Zeiger noch links der Kerbe' : 'Zeiger rechts der Kerbe – zurückdrehen';
      surface.setAttribute('aria-valuenow', String(Math.round(shown * 100)));
      surface.setAttribute('aria-valuetext', text);
      if (used && !done) ctx.status(text, now ? 'good' : 'info');
    };
    const turn = (delta: number): void => {
      if (done) return;
      used = true;
      knobAngle = clamp(knobAngle + delta, 0, DEG_TO_NOTCH * 2);
    };

    const step = (direction: number): HTMLButtonElement => {
      const button = h(
        'button',
        {
          class: 'g7-step-btn',
          'aria-label': direction < 0 ? 'Exzenter ein Stück zurückdrehen' : 'Exzenter ein Stück weiterdrehen',
        },
        direction < 0 ? '↺' : '↻',
        h('span', {}, 'fein'),
      );
      let repeat = 0;
      let delay = 0;
      const stop = (): void => {
        window.clearTimeout(delay);
        window.clearInterval(repeat);
      };
      button.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        turn(direction * 2);
        stop();
        delay = window.setTimeout(() => (repeat = window.setInterval(() => turn(direction * 2), 70)), 320);
      });
      for (const type of ['pointerup', 'pointerleave', 'pointercancel'] as const) button.addEventListener(type, stop);
      // Keyboard activation arrives as a click without a pointer.
      button.addEventListener('click', (e) => {
        if (e.detail === 0) turn(direction * 2);
      });
      ctx.onDispose(stop);
      return button;
    };

    const confirm = h(
      'button',
      {
        class: 'g7-btn g7-primary g7-big g7-confirm-btn',
        onclick: () => {
          if (done) return;
          if (Math.abs(shown) <= TOLERANCE) {
            done = true;
            ctx.status('Spannrolle steht richtig.', 'good');
            const accuracy = clamp(1 - (Math.abs(shown) / TOLERANCE) * 0.1 - wrong * 0.25, 0.25, 1);
            ctx.finish(accuracy, 'Zeiger in der Kerbe');
          } else {
            wrong++;
            used = false;
            cue('error');
            window_.classList.remove('shake');
            window_.getBoundingClientRect();
            window_.classList.add('shake');
            ctx.status(
              `So nicht: Der Zeiger steht ${shown < 0 ? 'links' : 'rechts'} neben der Kerbe. Erst ausrichten.`,
              'bad',
            );
          }
        },
      },
      icon(ICONS.check),
      h('span', {}, 'So festsetzen'),
    );

    ctx.body.append(
      h(
        'div',
        { class: 'g7-tension' },
        h('div', { class: 'g7-notch-wrap' }, window_),
        h('div', { class: 'g7-knob-row' }, step(-1), surface, step(1)),
        confirm,
      ),
    );
    ctx.goal('Drehe den Exzenter, bis der Zeiger genau in der Kerbe steht. Dann festsetzen.');
    ctx.help('Rad im Kreis ziehen, ← → oder Mausrad (Umschalt = grob). Enter setzt fest.');

    circularDrag(surface, turn);
    surface.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        turn(clamp((e.deltaY || e.deltaX) / 16, -6, 6));
      },
      { passive: false },
    );
    ctx.onKey((e, down) => {
      const direction = ['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 0;
      if (direction) {
        if (down) turn(direction * (e.shiftKey ? 10 : 2));
        return true;
      }
      if (e.key === 'Enter') {
        // A focused button handles Enter itself.
        if (document.activeElement instanceof HTMLButtonElement) return false;
        if (down) confirm.click();
        return true;
      }
      return false;
    });

    ctx.hooks.progress(shown);
    draw();
    ctx.onFrame((dt) => {
      if (done) return;
      const goal = wanted();
      if (Math.abs(goal - shown) < 0.0005 && !used) return;
      const before = shown;
      // The tensioner follows with a little delay, like a sprung part.
      shown += (goal - shown) * Math.min(1, dt * 12);
      if (Math.abs(goal - shown) < 0.002) shown = goal;
      draw();
      if (shown !== before) ctx.hooks.progress(shown);
    });
  };
}
