/** Input helpers shared by the minigames. */
import { svg } from '../dom';
import type { MinigameContext } from './host';

/**
 * Circular dragging around the centre of an element. `delta` is in degrees, positive = clockwise
 * on screen.
 */
export function circularDrag(
  el: Element,
  delta: (degrees: number) => void,
  edges: { start?(): void; end?(): void } = {},
): () => void {
  let pointer: number | null = null;
  let last: number | null = null;

  const angle = (e: PointerEvent): number | null => {
    const rect = el.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    // Too close to the centre the angle jumps around.
    if (Math.hypot(dx, dy) < rect.width * 0.08) return null;
    return (Math.atan2(dy, dx) * 180) / Math.PI;
  };
  const end = (): void => {
    if (pointer === null) return;
    pointer = null;
    last = null;
    el.classList.remove('is-dragging');
    edges.end?.();
  };

  el.addEventListener('pointerdown', ((e: PointerEvent) => {
    if (pointer !== null || e.button > 0) return;
    e.preventDefault();
    pointer = e.pointerId;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointers used by tests cannot be captured.
    }
    last = angle(e);
    el.classList.add('is-dragging');
    edges.start?.();
  }) as EventListener);
  el.addEventListener('pointermove', ((e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    const now = angle(e);
    if (now !== null && last !== null) {
      let d = now - last;
      if (d > 180) d -= 360;
      if (d < -180) d += 360;
      delta(d);
    }
    last = now;
  }) as EventListener);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  return end;
}

/** Press-and-hold on a button by pointer, Space or Enter. */
export function holdControl(ctx: MinigameContext, button: HTMLElement, change: (held: boolean) => void): () => boolean {
  let held = false;
  const set = (value: boolean): void => {
    if (held === value) return;
    held = value;
    button.classList.toggle('is-held', value);
    button.setAttribute('aria-pressed', String(value));
    change(value);
  };
  button.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    button.focus({ preventScroll: true });
    try {
      button.setPointerCapture(e.pointerId);
    } catch {
      // see circularDrag
    }
    set(true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    button.addEventListener(type, () => set(false));
  }
  button.addEventListener('contextmenu', (e) => e.preventDefault());
  ctx.onKey((e, down) => {
    if (e.key !== ' ' && e.key !== 'Enter') return false;
    set(down);
    return true;
  });
  ctx.onRelease(() => set(false));
  return () => held;
}

/** Point on a circle; 0 degrees is at 12 o'clock, angles run clockwise. */
export function polar(cx: number, cy: number, r: number, degrees: number): [number, number] {
  const a = ((degrees - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

export function arcPath(cx: number, cy: number, r: number, from: number, to: number): string {
  const sweep = Math.max(0.01, Math.min(359.99, to - from));
  const [x1, y1] = polar(cx, cy, r, from);
  const [x2, y2] = polar(cx, cy, r, from + sweep);
  return `M${x1} ${y1}A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}

export function line(cx: number, cy: number, r1: number, r2: number, degrees: number, className: string): SVGLineElement {
  const [x1, y1] = polar(cx, cy, r1, degrees);
  const [x2, y2] = polar(cx, cy, r2, degrees);
  return svg('line', { x1, y1, x2, y2, class: className });
}
