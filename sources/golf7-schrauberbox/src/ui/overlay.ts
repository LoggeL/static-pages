/** Things that float over the 3D view: target marker, hover tooltip and toasts. */
import type { GameView, Ui } from '../core/types';
import { clamp, fill, h, icon, setText } from './dom';
import { ICONS } from './icons';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export class Marker {
  readonly ring = h('div', { class: 'g7-marker', 'aria-hidden': 'true', hidden: true }, h('i', {}), h('b', {}));
  readonly arrow: HTMLButtonElement;
  private readonly arrowIcon = icon(ICONS.arrow);

  constructor(onArrow: () => void) {
    this.arrow = h(
      'button',
      { class: 'g7-arrow', 'aria-label': 'Zum nächsten Teil schwenken', title: 'Zum nächsten Teil', hidden: true, onclick: onArrow },
      this.arrowIcon,
    );
  }

  set(marker: { x: number; y: number; onScreen: boolean } | null, width: number, height: number, insets: Insets): void {
    if (!marker) {
      this.ring.hidden = this.arrow.hidden = true;
      return;
    }
    const left = insets.left;
    const right = Math.max(left + 1, width - insets.right);
    const top = insets.top;
    const bottom = Math.max(top + 1, height - insets.bottom);
    const visible = marker.onScreen && marker.x >= left && marker.x <= right && marker.y >= top && marker.y <= bottom;

    this.ring.hidden = !visible;
    this.arrow.hidden = visible;
    if (visible) {
      this.ring.style.transform = `translate3d(${marker.x}px, ${marker.y}px, 0)`;
      return;
    }
    // Point from the middle of the free area toward the target, pinned to its edge.
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const dx = marker.x - cx || 0.001;
    const dy = marker.y - cy;
    const pad = 34;
    const halfW = Math.max(10, (right - left) / 2 - pad);
    const halfH = Math.max(10, (bottom - top) / 2 - pad);
    const scale = Math.min(halfW / Math.abs(dx), halfH / Math.abs(dy || 0.001));
    const x = clamp(cx + dx * scale, left, right);
    const y = clamp(cy + dy * scale, top, bottom);
    this.arrow.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    this.arrowIcon.style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
  }
}

export class Tooltip {
  readonly el = h('div', { class: 'g7-hover', 'aria-hidden': 'true', hidden: true });
  private readonly label = h('strong', {});
  private readonly detail = h('span', {});
  private key = '';

  constructor() {
    this.el.append(this.label, this.detail);
  }

  set(hover: GameView['hover'], width: number, height: number): void {
    if (!hover) {
      this.el.hidden = true;
      this.key = '';
      return;
    }
    const key = `${hover.label}|${hover.detail ?? ''}`;
    if (key !== this.key) {
      this.key = key;
      setText(this.label, hover.label);
      setText(this.detail, hover.detail ?? '');
      this.detail.hidden = !hover.detail;
    }
    this.el.hidden = false;
    const w = this.el.offsetWidth;
    const hgt = this.el.offsetHeight;
    const x = hover.x + 16 + w > width - 8 ? hover.x - w - 12 : hover.x + 16;
    const y = hover.y + 18 + hgt > height - 8 ? hover.y - hgt - 12 : hover.y + 18;
    this.el.style.transform = `translate3d(${Math.max(8, x)}px, ${Math.max(8, y)}px, 0)`;
  }
}

type ToastKind = Parameters<Ui['toast']>[1];

const TOAST_ICON: Record<ToastKind, string> = {
  info: ICONS.info,
  success: ICONS.check,
  warn: ICONS.warn,
  error: ICONS.close,
};

export class Toasts {
  readonly el = h('div', { class: 'g7-toasts' });
  private readonly polite = h('div', { class: 'g7-sr', 'aria-live': 'polite' });
  private readonly assertive = h('div', { class: 'g7-sr', 'aria-live': 'assertive' });
  private readonly items = new Map<string, { el: HTMLElement; timer: number }>();

  constructor() {
    this.el.append(this.polite, this.assertive);
  }

  show(text: string, kind: ToastKind): void {
    const key = `${kind}|${text}`;
    const lifetime = clamp(1800 + text.length * 45, 2600, kind === 'error' || kind === 'warn' ? 7000 : 5000);
    const existing = this.items.get(key);
    if (existing) {
      window.clearTimeout(existing.timer);
      existing.timer = window.setTimeout(() => this.remove(key), lifetime);
      existing.el.classList.remove('bump');
      void existing.el.offsetWidth;
      existing.el.classList.add('bump');
      return;
    }
    const el = h('div', { class: `g7-toast is-${kind}`, onclick: () => this.remove(key) });
    fill(el, icon(TOAST_ICON[kind]), h('span', {}, text));
    this.el.append(el);
    this.items.set(key, { el, timer: window.setTimeout(() => this.remove(key), lifetime) });
    setText(kind === 'error' || kind === 'warn' ? this.assertive : this.polite, text);
    while (this.items.size > 3) this.remove(this.items.keys().next().value as string);
  }

  private remove(key: string): void {
    const item = this.items.get(key);
    if (!item) return;
    window.clearTimeout(item.timer);
    this.items.delete(key);
    item.el.classList.add('is-leaving');
    window.setTimeout(() => item.el.remove(), 200);
  }

  /** A message from the last job must not cover the home screen or a new job. */
  clear(): void {
    for (const { timer } of this.items.values()) window.clearTimeout(timer);
    this.items.clear();
    this.el.replaceChildren();
    setText(this.polite, '');
    setText(this.assertive, '');
  }

  destroy(): void {
    this.clear();
    this.el.remove();
  }
}
