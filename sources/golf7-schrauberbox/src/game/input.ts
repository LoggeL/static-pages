/**
 * Pointer, wheel and keyboard input on the 3D canvas. Tells taps apart from camera drags:
 * one finger / left button orbits, two fingers pinch and pan, right or middle button pans.
 * All coordinates are CSS pixels relative to the canvas.
 */

export interface InputHandlers {
  orbit(dx: number, dy: number): void;
  pan(dx: number, dy: number): void;
  /** factor < 1 = closer. */
  zoom(factor: number, x?: number, y?: number): void;
  tap(x: number, y: number, touch: boolean): void;
  /** Mouse moved without a button, or left the canvas (null). */
  hover(point: { x: number; y: number } | null): void;
  /** Finger held still: identify without doing anything. */
  longPress(x: number, y: number): void;
  /** A camera drag began or ended. */
  dragging(active: boolean): void;
  /** Return true when the key was used. */
  key(event: KeyboardEvent): boolean;
}

interface Pointer {
  x: number;
  y: number;
}

const SLOP_MOUSE = 5;
const SLOP_TOUCH = 10;
const LONG_PRESS_MS = 500;
/** Elements that handle their own keys. */
const KEY_OWNERS = 'button, input, textarea, select, a, summary, [role="dialog"], [role="toolbar"], [contenteditable="true"]';

export function attachInput(element: HTMLElement, handlers: InputHandlers): () => void {
  const pointers = new Map<number, Pointer>();
  let startX = 0;
  let startY = 0;
  let dragging = false;
  /** The current gesture may no longer end in a tap. */
  let spoiled = false;
  let button = 0;
  let shift = false;
  let longTimer: ReturnType<typeof setTimeout> | null = null;

  element.style.touchAction = 'none';
  element.style.userSelect = 'none';
  element.style.setProperty('-webkit-user-select', 'none');
  element.style.setProperty('-webkit-touch-callout', 'none');
  element.style.setProperty('-webkit-tap-highlight-color', 'transparent');

  const at = (event: { clientX: number; clientY: number }): Pointer => {
    const rect = element.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const stopLongPress = (): void => {
    if (longTimer !== null) clearTimeout(longTimer);
    longTimer = null;
  };
  const setDragging = (value: boolean): void => {
    if (dragging === value) return;
    dragging = value;
    handlers.dragging(value);
  };

  const down = (event: PointerEvent): void => {
    const p = at(event);
    // a lost pointerup must not leave a ghost finger behind
    if (event.isPrimary) pointers.clear();
    pointers.set(event.pointerId, p);
    try {
      element.setPointerCapture(event.pointerId);
    } catch {
      /* synthetic events have no active pointer */
    }
    if (pointers.size === 1) {
      startX = p.x;
      startY = p.y;
      spoiled = false;
      button = event.button;
      shift = event.shiftKey;
      setDragging(false);
      stopLongPress();
      if (event.pointerType !== 'mouse') {
        longTimer = setTimeout(() => {
          longTimer = null;
          if (spoiled || dragging || pointers.size !== 1) return;
          spoiled = true;
          handlers.longPress(startX, startY);
        }, LONG_PRESS_MS);
      }
    } else {
      spoiled = true;
      stopLongPress();
      setDragging(true);
    }
  };

  const move = (event: PointerEvent): void => {
    const p = at(event);
    const known = pointers.get(event.pointerId);
    if (!known) {
      if (event.pointerType === 'mouse') handlers.hover(p);
      return;
    }
    // the button went up outside the window
    if (event.pointerType === 'mouse' && event.buttons === 0) {
      cancel(event);
      return;
    }
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const beforeX = (a.x + b.x) / 2;
      const beforeY = (a.y + b.y) / 2;
      const beforeSpan = Math.hypot(a.x - b.x, a.y - b.y);
      pointers.set(event.pointerId, p);
      const [c, d] = [...pointers.values()];
      const x = (c.x + d.x) / 2;
      const y = (c.y + d.y) / 2;
      const span = Math.hypot(c.x - d.x, c.y - d.y);
      handlers.pan(x - beforeX, y - beforeY);
      if (beforeSpan > 10 && span > 10) handlers.zoom(beforeSpan / span, x, y);
      return;
    }
    const dx = p.x - known.x;
    const dy = p.y - known.y;
    if (!dragging) {
      const slop = event.pointerType === 'mouse' ? SLOP_MOUSE : SLOP_TOUCH;
      if (Math.hypot(p.x - startX, p.y - startY) <= slop) return;
      spoiled = true;
      stopLongPress();
      setDragging(true);
    }
    pointers.set(event.pointerId, p);
    if (button === 1 || button === 2 || shift) handlers.pan(dx, dy);
    else handlers.orbit(dx, dy);
  };

  const release = (event: PointerEvent): boolean => {
    if (!pointers.delete(event.pointerId)) return false;
    stopLongPress();
    if (pointers.size === 0) setDragging(false);
    return true;
  };

  const up = (event: PointerEvent): void => {
    const p = at(event);
    const wasSpoiled = spoiled || dragging;
    if (!release(event)) return;
    if (pointers.size === 0 && !wasSpoiled && button === 0) handlers.tap(p.x, p.y, event.pointerType !== 'mouse');
  };

  const cancel = (event: PointerEvent): void => {
    spoiled = true;
    release(event);
  };

  const leave = (event: PointerEvent): void => {
    if (event.pointerType === 'mouse' && !pointers.size) handlers.hover(null);
  };

  const wheel = (event: WheelEvent): void => {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? 200 : 1;
    // ctrlKey = trackpad pinch, which reports small deltas
    const factor = Math.exp(event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.0012));
    const p = at(event);
    handlers.zoom(Math.min(1.6, Math.max(0.62, factor)), p.x, p.y);
  };

  const menu = (event: Event): void => event.preventDefault();

  const key = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.altKey) return;
    if ((event.ctrlKey || event.metaKey) && !/^[zy]$/i.test(event.key)) return;
    const target = event.target as Element | null;
    // arrows, enter and space belong to a focused control
    const owned = Boolean(target?.closest?.(KEY_OWNERS));
    if (owned && /^(Arrow|Enter| |Spacebar|Tab|Home|End|Page)/.test(event.key)) return;
    if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (handlers.key(event)) event.preventDefault();
  };

  element.addEventListener('pointerdown', down);
  element.addEventListener('pointermove', move);
  element.addEventListener('pointerup', up);
  element.addEventListener('pointercancel', cancel);
  element.addEventListener('pointerleave', leave);
  element.addEventListener('wheel', wheel, { passive: false });
  element.addEventListener('contextmenu', menu);
  window.addEventListener('keydown', key);

  return () => {
    stopLongPress();
    element.removeEventListener('pointerdown', down);
    element.removeEventListener('pointermove', move);
    element.removeEventListener('pointerup', up);
    element.removeEventListener('pointercancel', cancel);
    element.removeEventListener('pointerleave', leave);
    element.removeEventListener('wheel', wheel);
    element.removeEventListener('contextmenu', menu);
    window.removeEventListener('keydown', key);
  };
}
