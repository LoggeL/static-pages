/**
 * Turning the engine by hand at the crankshaft: circular dragging in the direction of engine
 * rotation only, `turns` revolutions, snapping to TDC at the end. progress: total degrees turned.
 */
import { cue } from '../../audio';
import { clamp, h, num, svg } from '../dom';
import { arcPath, circularDrag, line, polar } from './controls';
import type { Minigame } from './host';

/** The engine cannot be spun faster than this (degrees per second). */
const SPEED = 330;
const SNAP = 10;

export function crankGame(turns: number): Minigame {
  return (ctx) => {
    const target = turns * 360;
    const turnText = num(turns, turns % 1 ? 1 : 0);
    // Where the TDC mark has to start so that it ends exactly at the top.
    const offset = (360 - (target % 360)) % 360;

    const dial = svg('svg', { viewBox: '0 0 240 240', class: 'g7-dial g7-crank-dial', 'aria-hidden': 'true' });
    const progress = svg('path', { d: '', class: 'g7-dial-value' });
    const pulley = svg('g', { class: 'g7-crank-pulley' });
    pulley.append(
      svg('circle', { cx: 120, cy: 120, r: 82, class: 'g7-pulley-rim' }),
      svg('circle', { cx: 120, cy: 120, r: 75, class: 'g7-pulley-groove' }),
      svg('circle', { cx: 120, cy: 120, r: 68, class: 'g7-pulley-face' }),
    );
    for (let i = 0; i < 4; i++) {
      const [x, y] = polar(120, 120, 45, 45 + i * 90);
      pulley.append(svg('circle', { cx: x, cy: y, r: 9, class: 'g7-pulley-hole' }));
    }
    pulley.append(
      svg('circle', { cx: 120, cy: 120, r: 24, class: 'g7-pulley-hub' }),
      svg('path', { d: 'M134 120l-7 12.100h-14L106 120l7-12.100h14z', class: 'g7-hex' }),
      line(120, 120, 56, 81, 0, 'g7-pulley-mark'),
      svg('circle', { cx: 120, cy: 55, r: 5.5, class: 'g7-pulley-dot' }),
    );
    // Direction arrow outside the pulley.
    const [ax, ay] = polar(120, 120, 101, 118);
    dial.append(
      svg('circle', { cx: 120, cy: 120, r: 101, class: 'g7-dial-track' }),
      progress,
      pulley,
      svg('path', { d: arcPath(120, 120, 101, 62, 114), class: 'g7-dir' }),
      svg('path', { d: 'M-7 -7L5 0L-7 7Z', class: 'g7-dir-head', transform: `translate(${ax} ${ay}) rotate(118)` }),
      svg('path', { d: 'M112 4h16l-8 15z', class: 'g7-tdc-pointer' }),
      svg('text', { x: 146, y: 15, class: 'g7-tdc-label' }, 'OT'),
    );

    const count = h('strong', {}, `0,00`);
    const surface = h(
      'div',
      {
        class: 'g7-dial-surface',
        tabindex: '0',
        role: 'slider',
        'aria-label': 'Kurbelwelle drehen',
        'aria-valuemin': '0',
        'aria-valuemax': String(target),
        'aria-valuenow': '0',
        'data-autofocus': true,
      },
      dial,
    );
    const pips = h('div', { class: 'g7-pips', 'aria-hidden': 'true' });
    const pipCount = Math.ceil(turns);
    if (pipCount <= 8) for (let i = 0; i < pipCount; i++) pips.append(h('i', {}));
    const warning = h('div', { class: 'g7-crank-warning', role: 'alert', hidden: true }, 'Nicht rückwärts drehen!');
    ctx.body.append(
      h(
        'div',
        { class: 'g7-crank' },
        h('div', { class: 'g7-crank-wrap' }, surface, warning),
        h(
          'div',
          { class: 'g7-crank-info' },
          h('p', { class: 'g7-readout' }, count, h('span', {}, ` / ${turnText} Umdr.`)),
          pips,
        ),
      ),
    );
    ctx.goal(`Drehe ${turns === 1 ? '1 Umdrehung' : `${turnText} Umdrehungen`} rechts herum, bis die Marke auf OT steht.`);
    ctx.help('Im Kreis ziehen, Mausrad oder → / Leertaste halten.');

    let value = 0;
    let pending = 0;
    let backwards = 0;
    let mistakes = 0;
    let complained = false;
    let done = false;
    let warnTimer = 0;
    ctx.hooks.progress(0);
    ctx.onDispose(() => window.clearTimeout(warnTimer));

    const show = (): void => {
      pulley.setAttribute('transform', `rotate(${(offset + value) % 360} 120 120)`);
      const part = value >= target ? 360 : value % 360;
      progress.setAttribute('d', part > 0.5 ? arcPath(120, 120, 101, 0, part) : '');
      count.textContent = num(value / 360, 2);
      surface.setAttribute('aria-valuenow', String(Math.round(value)));
      pips.childNodes.forEach((pip, i) => (pip as HTMLElement).classList.toggle('is-on', value >= Math.min(target, (i + 1) * 360) - 0.5));
    };
    show();

    const backward = (degrees: number): void => {
      pending = 0;
      backwards += degrees;
      if (backwards < 18 || complained) return;
      complained = true;
      mistakes++;
      cue('error');
      warning.hidden = false;
      ctx.status('Nur in Motordrehrichtung drehen – sonst kann der Riemen überspringen.', 'bad');
      window.clearTimeout(warnTimer);
      warnTimer = window.setTimeout(() => (warning.hidden = true), 1400);
    };
    const input = (delta: number): void => {
      if (done) return;
      if (delta > 0) {
        if (backwards) {
          backwards = 0;
          complained = false;
          ctx.status('');
        }
        pending = Math.min(110, pending + delta);
      } else if (delta < 0) backward(-delta);
    };

    const stopDrag = (): void => {
      // The engine stops as soon as the hand leaves the wrench.
      pending = Math.min(pending, 12);
      backwards = 0;
      complained = false;
    };
    circularDrag(surface, input, { end: stopDrag });

    let holding = false;
    ctx.onKey((e, down) => {
      if (['ArrowRight', 'ArrowDown', ' '].includes(e.key)) {
        holding = down;
        if (!down) stopDrag();
        return true;
      }
      if (['ArrowLeft', 'ArrowUp'].includes(e.key)) {
        if (down) backward(12);
        else stopDrag();
        return true;
      }
      return false;
    });
    ctx.onRelease(() => (holding = false));
    surface.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        input(clamp(e.deltaY / 4, -30, 30));
      },
      { passive: false },
    );

    ctx.onFrame((dt) => {
      if (done) return;
      if (holding) input(SPEED * 0.8 * dt);
      if (pending <= 0) return;
      // Compression: the wrench gets heavier twice per revolution.
      const resistance = 0.6 + 0.4 * Math.abs(Math.cos((value * Math.PI) / 180));
      const step = Math.min(pending, SPEED * resistance * dt);
      pending -= step;
      const before = value;
      value += step;
      if (value >= target - SNAP) value = target;
      if (Math.floor(value / 360) > Math.floor(before / 360) && value < target) {
        cue('notch');
        ctx.status(`${Math.floor(value / 360)} × durchgedreht.`);
      }
      show();
      ctx.hooks.progress(value);
      if (value >= target) {
        done = true;
        cue('torqueClick');
        navigator.vibrate?.(35);
        surface.classList.add('is-reached');
        warning.hidden = true;
        ctx.status('OT erreicht.', 'good');
        ctx.finish(clamp(1 - mistakes * 0.2, 0.3, 1), 'Steht auf OT');
      }
    });
  };
}
