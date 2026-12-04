/**
 * Tightening: a click-type torque wrench (progress: Nm) and turning by a set angle (progress:
 * degrees). "Torque + angle" runs both, one after the other, and reports Nm throughout.
 */
import { cue } from '../../audio';
import { clamp, h, icon, num, svg, usingKeyboard } from '../dom';
import { arcPath, circularDrag, holdControl, line, polar } from './controls';
import type { Minigame, MinigameContext } from './host';

const WRENCH = 'M3.500 20.500l10-10M12 9a4.500 4.500 0 106.500-4.500l-3 3 .500 2 2 .500 3-3';
/** Turning past the click by up to this factor still counts as clean. */
const CLEAN = 1.08;
const LIMIT = 1.35;
const SWEEP = 110;

export function torqueGame(nm: number, degrees?: number): Minigame {
  return (ctx) => {
    const digits = nm < 15 ? 1 : 0;
    const shown = num(nm, nm % 1 ? 1 : 0);
    const max = nm * 1.4;
    const toAngle = (v: number): number => -SWEEP + (2 * SWEEP * clamp(v, 0, max)) / max;

    const gauge = svg('svg', { viewBox: '0 0 260 168', class: 'g7-gauge', 'aria-hidden': 'true' });
    const arc = (from: number, to: number, className: string): SVGPathElement =>
      svg('path', { d: arcPath(130, 132, 108, toAngle(from), toAngle(to)), class: className });
    gauge.append(
      arc(0, max, 'g7-dial-track'),
      arc(nm, nm * CLEAN, 'g7-gauge-zone'),
      arc(nm * 1.18, max, 'g7-gauge-over'),
    );
    for (let i = 0; i <= 14; i++) gauge.append(line(130, 132, 90, i % 5 === 0 ? 81 : 85, -SWEEP + (i * SWEEP) / 7, 'g7-tick'));
    const [tx, ty] = polar(130, 132, 70, toAngle(nm));
    gauge.append(svg('text', { x: tx, y: ty + 4, class: 'g7-gauge-label' }, shown), line(130, 132, 96, 121, toAngle(nm), 'g7-target-tick'));
    const needle = svg(
      'g',
      { class: 'g7-needle' },
      svg('path', { d: 'M126 132L130 34L134 132Z' }),
      svg('circle', { cx: 130, cy: 132, r: 9 }),
    );
    needle.setAttribute('transform', `rotate(${toAngle(0)} 130 132)`);
    gauge.append(needle);

    const readout = h('strong', {}, num(0, digits));
    const burst = h('div', { class: 'g7-click-burst', 'aria-hidden': 'true' }, 'KLICK!');
    const pull = h(
      'button',
      { class: 'g7-pull', 'data-autofocus': true },
      icon(WRENCH),
      h('span', {}, 'Halten zum Ziehen'),
    );
    const stage = h(
      'div',
      { class: 'g7-torque' },
      h('div', { class: 'g7-gauge-wrap' }, gauge, burst),
      h('p', { class: 'g7-readout' }, readout, h('span', {}, ' Nm')),
      pull,
    );
    ctx.body.append(stage);
    ctx.goal(
      degrees
        ? `Erst bis zum Klick bei ${shown} Nm ziehen – danach folgt der Drehwinkel (${degrees}°).`
        : `Ziehe bis zum Klick bei ${shown} Nm – dann sofort loslassen.`,
    );
    ctx.help('Maus, Finger oder Leertaste: halten zieht, loslassen stoppt.');

    let value = 0;
    let clicked = false;
    let done = false;
    ctx.hooks.progress(0);

    const complete = (accuracy: number): void => {
      done = true;
      const clean = accuracy > 0.99;
      ctx.status(
        clean ? 'Sauber – beim Klick gestoppt.' : 'Zu weit gezogen. Beim Klick sofort loslassen.',
        clean ? 'good' : 'bad',
      );
      if (!degrees) {
        ctx.finish(accuracy, `${shown} Nm angezogen`);
        return;
      }
      // Second stage: replace the wrench with the angle dial.
      // During the angle stage the torque keeps rising, so progress stays in Nm (nm .. 1.4 * nm).
      const clickedAt = value;
      const hooks = {
        progress: (turned: number) =>
          ctx.hooks.progress(Math.max(clickedAt, nm * (1 + 0.4 * clamp(turned / degrees, 0, 1)))),
      };
      const timer = window.setTimeout(() => {
        ctx.body.replaceChildren();
        angleStage(
          { ...ctx, hooks },
          degrees,
          (angleAccuracy) => ctx.finish((accuracy + angleAccuracy) / 2, 'Angezogen!'),
          true,
        );
      }, 900);
      ctx.onDispose(() => window.clearTimeout(timer));
    };

    const held = holdControl(ctx, pull, (down) => {
      if (done) return;
      if (down) {
        ctx.status(clicked ? '' : 'Ziehen … auf den Klick achten.');
        return;
      }
      if (clicked) {
        complete(1 - clamp((value - nm * CLEAN) / (nm * (LIMIT - CLEAN)), 0, 1) * 0.7);
      } else if (value > 0) {
        ctx.status('Noch kein Klick – weiterziehen.', 'bad');
        ctx.hooks.progress(value);
      }
    });

    ctx.onFrame((dt) => {
      if (done || !held()) return;
      // Fast at first, noticeably tougher close to the target so there is time to react.
      const rate = value < nm * 0.7 ? 0.55 : value < nm ? 0.28 : 0.22;
      value = Math.min(nm * LIMIT, value + nm * rate * dt);
      if (!clicked && value >= nm) {
        clicked = true;
        cue('torqueClick');
        navigator.vibrate?.(30);
        stage.classList.add('is-clicked');
        ctx.status('Klick! Jetzt loslassen.', 'good');
      }
      needle.setAttribute('transform', `rotate(${toAngle(value)} 130 132)`);
      readout.textContent = num(value, digits);
      ctx.hooks.progress(value);
      if (value >= nm * LIMIT) complete(0.3);
    });
  };
}

export function angleGame(degrees: number): Minigame {
  return (ctx) => angleStage(ctx, degrees, (accuracy) => ctx.finish(accuracy, `${degrees}° weitergedreht`), false);
}

function angleStage(ctx: MinigameContext, degrees: number, done: (accuracy: number) => void, second: boolean): void {
  const dial = svg('svg', { viewBox: '0 0 240 240', class: 'g7-dial', 'aria-hidden': 'true' });
  const span = Math.min(degrees, 360);
  const progress = svg('path', { d: '', class: 'g7-dial-value' });
  dial.append(
    svg('circle', { cx: 120, cy: 120, r: 112, class: 'g7-dial-face' }),
    svg('circle', { cx: 120, cy: 120, r: 98, class: 'g7-dial-track' }),
    svg('path', { d: arcPath(120, 120, 98, 0, span), class: 'g7-dial-goal' }),
    progress,
  );
  for (let a = 0; a < 360; a += 15) dial.append(line(120, 120, 84, a % 90 === 0 ? 75 : 79, a, 'g7-tick'));
  dial.append(line(120, 120, 86, 112, 0, 'g7-start-tick'));
  const [lx, ly] = polar(120, 120, 62, span);
  dial.append(line(120, 120, 86, 112, span, 'g7-target-tick'), svg('text', { x: lx, y: ly + 5, class: 'g7-gauge-label' }, `${degrees}°`));
  const wrench = svg(
    'g',
    { class: 'g7-wrench' },
    svg('rect', { x: 111, y: 26, width: 18, height: 96, rx: 9 }),
    svg('circle', { cx: 120, cy: 34, r: 17, class: 'g7-knob' }),
    svg('circle', { cx: 120, cy: 120, r: 24 }),
    svg('path', { d: 'M133 120l-6.500 11.260h-13L107 120l6.500-11.260h13z', class: 'g7-hex' }),
  );
  dial.append(wrench);

  const readout = h('strong', {}, '0°');
  const surface = h(
    'div',
    {
      class: 'g7-dial-surface',
      tabindex: '0',
      role: 'slider',
      'aria-label': 'Drehwinkel',
      'aria-valuemin': '0',
      'aria-valuemax': String(degrees),
      'aria-valuenow': '0',
      'data-autofocus': true,
    },
    dial,
  );
  ctx.body.append(
    h('div', { class: 'g7-angle' }, surface, h('p', { class: 'g7-readout' }, readout, h('span', {}, ` von ${degrees}°`))),
  );
  const what = second ? `Jetzt ${degrees}° weiterdrehen` : `Drehe genau ${degrees}° weiter`;
  ctx.goal(`${what} – im Uhrzeigersinn, am Ziel loslassen.`);
  ctx.help('Im Kreis ziehen (zurück wirkt wie eine Ratsche), Mausrad oder Leertaste halten.');
  if (second) ctx.status('Griff im Kreis nach rechts ziehen.');
  if (second && usingKeyboard()) surface.focus({ preventScroll: true });

  let value = 0;
  let handle = 0;
  let pending = 0;
  let reached = false;
  let over = false;
  // As a second stage the previous value stands until the player starts turning.
  if (!second) ctx.hooks.progress(0);

  const evaluate = (): void => {
    over = true;
    const excess = Math.max(0, value - degrees - 5);
    const accuracy = 1 - clamp(excess / 40, 0, 1) * 0.7;
    ctx.status(accuracy > 0.99 ? 'Winkel getroffen.' : `${Math.round(value - degrees)}° zu weit gedreht.`, accuracy > 0.99 ? 'good' : 'bad');
    done(accuracy);
  };
  const release = (): void => {
    if (over || value === 0) return;
    if (value >= degrees - 3) evaluate();
    else ctx.status(`Noch ${Math.ceil(degrees - value)}° – nachfassen und weiterdrehen.`);
  };
  const show = (): void => {
    wrench.setAttribute('transform', `rotate(${handle} 120 120)`);
    progress.setAttribute('d', value > 0.5 ? arcPath(120, 120, 98, 0, Math.min(360, value)) : '');
    readout.textContent = `${Math.round(value)}°`;
    surface.setAttribute('aria-valuenow', String(Math.round(value)));
  };
  const turn = (delta: number): void => {
    if (over) return;
    handle += delta;
    // A small dead band keeps a trembling finger from "ratcheting" the bolt by itself.
    pending += delta;
    if (pending > 1.5) {
      value = Math.min(degrees + 45, value + pending);
      pending = 0;
      if (!reached && value >= degrees - 1) {
        reached = true;
        cue('notch');
        navigator.vibrate?.(25);
        surface.classList.add('is-reached');
        ctx.status('Ziel erreicht – loslassen!', 'good');
      }
      ctx.hooks.progress(value);
      if (value >= degrees + 45) {
        show();
        evaluate();
        return;
      }
    } else if (pending < -1.5) {
      pending = 0;
    }
    show();
  };

  circularDrag(surface, turn, { end: release });

  let holding = false;
  ctx.onKey((e, down) => {
    if (e.key === 'Enter') {
      if (down) release();
      return true;
    }
    if (![' ', 'ArrowRight', 'ArrowDown'].includes(e.key)) return false;
    if (!down && holding) {
      holding = false;
      release();
    } else if (down) holding = true;
    return true;
  });
  ctx.onRelease(() => (holding = false));
  let keyTravel = 0;
  ctx.onFrame((dt) => {
    if (!holding) return;
    // Slower close to the target, so that releasing the key in time is realistic.
    keyTravel += (degrees - value > 18 ? 55 : 22) * dt;
    // Step in chunks that pass the dead band, independent of the frame rate.
    if (keyTravel >= 1.6) {
      turn(keyTravel);
      keyTravel = 0;
    }
  });
  let wheelTimer = 0;
  surface.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      turn(clamp(e.deltaY / 12, -6, 6));
      window.clearTimeout(wheelTimer);
      if (value >= degrees - 3) wheelTimer = window.setTimeout(release, 600);
    },
    { passive: false },
  );
  ctx.onDispose(() => window.clearTimeout(wheelTimer));
}
