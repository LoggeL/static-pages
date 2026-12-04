/** Press and hold: draining fluids and similar jobs that just take time. progress: 0..1. */
import { clamp, h, svg } from '../dom';
import { holdControl } from './controls';
import type { Minigame } from './host';

export function holdGame(seconds: number, label: string): Minigame {
  return (ctx) => {
    const radius = 66;
    const length = 2 * Math.PI * radius;
    const ring = svg('svg', { viewBox: '0 0 150 150', class: 'g7-hold-ring', 'aria-hidden': 'true' });
    const value = svg('circle', {
      cx: 75,
      cy: 75,
      r: radius,
      class: 'g7-dial-value',
      'stroke-dasharray': `0 ${length}`,
      transform: 'rotate(-90 75 75)',
      visibility: 'hidden',
    });
    ring.append(svg('circle', { cx: 75, cy: 75, r: radius, class: 'g7-dial-track' }), value);

    const percent = h('strong', {}, '0 %');
    const button = h(
      'button',
      { class: 'g7-hold-btn', 'data-autofocus': true, 'aria-label': `${label}: gedrückt halten` },
      percent,
      h('span', {}, 'Halten'),
    );
    const bar = h('div', { class: 'g7-hold', role: 'group' }, ring, button);
    ctx.body.append(bar, h('p', { class: 'g7-mg-readout-label' }, label));
    ctx.goal('Halte den Knopf gedrückt, bis der Ring voll ist.');
    ctx.help('Maus, Finger oder Leertaste gedrückt halten.');

    let progress = 0;
    ctx.hooks.progress(0);
    const held = holdControl(ctx, button, (down) => {
      if (down) ctx.status('Läuft …');
      else if (progress < 1) {
        ctx.status('Angehalten – wieder drücken zum Fortsetzen.');
        // Reporting the unchanged value tells the engine that the flow has stopped.
        ctx.hooks.progress(progress);
      }
    });
    ctx.onFrame((dt) => {
      if (!held() || progress >= 1) return;
      progress = clamp(progress + dt / Math.max(0.2, seconds), 0, 1);
      value.setAttribute('visibility', 'visible');
      value.setAttribute('stroke-dasharray', `${length * progress} ${length}`);
      percent.textContent = `${Math.round(progress * 100)} %`;
      ctx.hooks.progress(progress);
      if (progress >= 1) {
        ctx.status('Fertig.', 'good');
        ctx.finish(1, 'Fertig!');
      }
    });
  };
}
