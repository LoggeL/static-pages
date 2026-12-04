/** Knowledge check. Wrong answers can be retried; the first try counts for accuracy. */
import { cue } from '../../audio';
import { clamp, h, icon } from '../dom';
import { ICONS } from '../icons';
import type { Minigame } from './host';

export function choiceGame(question: string, options: string[], correct: number, explain: string): Minigame {
  return (ctx) => {
    // Shuffled, so the position of the right answer carries no information.
    const order = options.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }

    let wrong = 0;
    let solved = false;
    const accuracy = (): number => clamp(1 - wrong / Math.max(1, options.length - 1), 0, 1);

    const feedback = h('div', { class: 'g7-explain', hidden: true });
    const buttons = order.map((index, position) => {
      const button = h(
        'button',
        { class: 'g7-option', 'data-option': index, 'data-autofocus': position === 0 },
        h('span', { class: 'g7-option-key', 'aria-hidden': 'true' }, String(position + 1)),
        h('span', {}, options[index]),
      );
      button.addEventListener('click', () => pick(index, button));
      return button;
    });

    const pick = (index: number, button: HTMLButtonElement): void => {
      if (solved || button.disabled) return;
      if (index !== correct) {
        wrong++;
        cue('error');
        button.disabled = true;
        button.classList.add('is-wrong');
        ctx.status('Nicht ganz – versuch es noch einmal.', 'bad');
        buttons.find((b) => !b.disabled)?.focus();
        return;
      }
      solved = true;
      cue('confirm');
      for (const other of buttons) other.disabled = true;
      button.classList.add('is-right');
      ctx.status(wrong ? 'Jetzt stimmt’s.' : 'Richtig!', 'good');
      const next = h(
        'button',
        { class: 'g7-btn g7-primary g7-big', onclick: () => ctx.finish(accuracy(), 'Weiter geht’s') },
        h('span', {}, 'Weiter'),
        icon(ICONS.arrow),
      );
      feedback.append(h('p', {}, explain), next);
      feedback.hidden = false;
      next.focus({ preventScroll: true });
      feedback.scrollIntoView({ block: 'nearest' });
    };

    ctx.body.append(
      h('div', { class: 'g7-choice' }, h('p', { class: 'g7-question' }, question), h('div', { class: 'g7-options' }, ...buttons), feedback),
    );
    ctx.help('Antippen oder Zifferntaste drücken.');
    ctx.onKey((e, down) => {
      const position = Number(e.key) - 1;
      if (position >= 0 && position < buttons.length) {
        if (down) pick(order[position], buttons[position]);
        return true;
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (down && !solved) {
          const open = buttons.filter((b) => !b.disabled);
          const at = open.indexOf(document.activeElement as HTMLButtonElement);
          const step = e.key === 'ArrowDown' ? 1 : -1;
          open[(Math.max(-1, at) + step + open.length) % open.length]?.focus();
        }
        return true;
      }
      return false;
    });
  };
}
