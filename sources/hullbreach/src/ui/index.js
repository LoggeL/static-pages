import css from './style.css';
import { h, show, text, reducedMotion } from './dom.js';
import { Menu } from './menu.js';
import { Hud } from './hud.js';
import { Damage } from './damage.js';
import { Markers } from './markers.js';
import { Loading, Pause, End, settingsPanel, controlsPanel } from './screens.js';
import { tacticsPanel } from './tips.js';

const STORE = 'hullbreach.settings';
const LIMITS = { quality: [0, 2], auto: [0, 2], dynamic: [0, 1], volume: [0, 1], sensitivity: [0.2, 3], shake: [0, 1] };

function loadSettings() {
  const s = { quality: 2, auto: 1, dynamic: 1,        // auto: 0 the player chose the quality, 1 still to be measured, 2 measured
    volume: 0.7, sensitivity: 1, shake: reducedMotion() ? 0 : 1 };
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
    if ('quality' in saved && !('auto' in saved)) s.auto = 0;
    for (const k in LIMITS) { const v = saved[k]; if (typeof v === 'number' && v >= LIMITS[k][0] && v <= LIMITS[k][1]) s[k] = v; }
  } catch { /* storage may be blocked in a sandboxed frame */ }
  s.quality = Math.round(s.quality);
  return s;
}

/**
 * Complete interface. Beyond the contract it offers `choice` (current menu selection), `toggleDamage(open)` and `damageOpen`,
 * and calls `on.damageView(open)` when the damage control view opens or closes, so the game can release or grab the pointer.
 */
export class UI {
  constructor(root, { classes, order, roomNames, maps, mapOrder, on }) {
    if (!document.getElementById('hb-style')) document.head.append(h('style', { id: 'hb-style' }, css));
    this.on = on || {}; this.classes = classes; this.roomNames = roomNames; this.maps = maps;
    this.settings = loadSettings(); this.screen = ''; this.damageOpen = false; this.fresh = true; this.lastShip = null;
    this.choice = { ship: order.includes('cruiser') ? 'cruiser' : order[0], map: mapOrder[0], size: 'squadron', difficulty: 'normal', cutaway: 0.5 };

    const settings = () => this.panel('settings'), controls = () => this.panel('controls'), tactics = () => this.panel('tactics');
    this.menu = new Menu({ classes, order, maps, mapOrder, on: this.on, pick: this.choice, openSettings: settings, openControls: controls, openTactics: tactics });
    this.hud = new Hud(classes); this.damage = new Damage(this.on, () => this.setDamage(false));
    this.markerCanvas = h('canvas', { class: 'hb-markers', 'aria-hidden': 'true' }); this.markers = new Markers(this.markerCanvas);
    this.hud.node.prepend(this.markerCanvas); this.hud.node.insertBefore(this.hud.node.querySelector('.hb-scrim'), this.markerCanvas);
    this.loading = new Loading(classes, this.on); this.pause = new Pause(this.on, settings, controls, tactics); this.end = new End(this.on, classes);
    this.sub = h('div', { class: 'hb-veil hb-sub' });
    /** Features append their own HUD parts to `layer` (hidden with the HUD) and full screens to `stage`. Parts listed in `panels` keep marker labels away. */
    this.panels = []; this.layer = h('div', { class: 'hb-layer' }); this.hud.node.append(this.layer); this.stage = h('div', { class: 'hb-stage' });
    this.node = h('div', { class: 'hb' }, this.menu.node, this.hud.node, this.damage.node, this.loading.node, this.stage, this.end.node, this.pause.node, this.sub);
    for (const n of [this.menu.node, this.hud.node, this.loading.node, this.end.node, this.pause.node, this.sub]) show(n, false);
    root.append(this.node); this.root = root;

    this.dirty = true;
    this.hud.onLayout = this.menu.onLayout = this.hud.plan.onSize = () => { this.dirty = true; };
    if (typeof ResizeObserver === 'function') new ResizeObserver(() => { this.dirty = true; this.layout(); }).observe(this.node); else addEventListener('resize', () => { this.dirty = true; this.layout(); });
    document.fonts?.ready?.then(() => { this.dirty = true; this.layout(); });
    addEventListener('keydown', (e) => this.key(e), true);
  }

  /** Styles of a feature, added once. */
  addStyle(id, text) { if (!document.getElementById(`hb-style-${id}`)) document.head.append(h('style', { id: `hb-style-${id}` }, text)); }
  /** A feature shows a full screen of its own; the markers of the battle step back. */
  setOverlay(name) { this.overlay = name; this.node.classList.toggle('has-overlay', !!name); if (name) this.markers.clear(); }

  // --- screens ---------------------------------------------------------------

  go(screen) {
    const battle = screen === 'battle' || screen === 'pause' || screen === 'end';
    this.closePanel(false);
    if (screen !== 'battle' && this.damageOpen) this.setDamage(false);
    this.screen = screen;
    show(this.menu.node, screen === 'menu'); show(this.hud.node, battle && screen !== 'end'); show(this.loading.node, screen === 'loading');
    show(this.pause.node, screen === 'pause'); show(this.end.node, screen === 'end');
    if (screen === 'end' || !battle) this.markers.clear();
    this.dirty = true; this.layout();
  }

  showMenu() {
    this.fresh = true; this.brief = null; this.menu.labels.clear(); this.go('menu');
    this.on.selectShip?.(this.choice.ship); this.on.cutaway?.(this.choice.cutaway);
  }

  showLoading(progress, what) {
    this.fresh = true;
    if (this.screen !== 'loading') this.go('loading');
    const b = this.brief || {}, ship = b.ship || this.choice.ship; this.loading.set(progress, what, ship, b.head || `${this.classes[ship].name}, ${this.maps[this.choice.map]?.name || ''}`, b);
  }

  /** Loading is done; the player reads as long as they like and starts the battle themselves. */
  showReady() { this.loading.setReady(true); this.dirty = true; this.layout(); this.focus(this.loading.start); }

  showBattle() {
    if (this.fresh) { this.hud.reset(); this.markers.clear(); this.fresh = false; this.lastShip = null; }
    this.go('battle'); document.activeElement?.blur?.();
  }

  /** free: the battle is decided and the player flies on. */
  showPause(free) { text(this.pause.leave, free ? 'Zum Ergebnis' : 'Gefecht verlassen'); this.go('pause'); this.focus(this.pause.first); }

  showEnd(stats) { this.fresh = true; this.go('end'); this.end.set(stats || {}, this.lastShip); this.focus(this.end.first); }

  focus(node) { node?.focus?.({ preventScroll: true }); }

  panel(kind) {
    this.returnTo = document.activeElement;
    const back = () => this.closePanel();
    this.sub.replaceChildren(kind === 'settings' ? settingsPanel(this.settings, (k, v) => this.setting(k, v), back) : kind === 'tactics' ? tacticsPanel(this.classes[this.brief?.ship || this.choice.ship].kind, this.brief?.ship || this.choice.ship, back) : controlsPanel(back));
    show(this.sub, true); this.node.classList.add('has-sub');
    this.focus(this.sub.querySelector('.hb-panel > button:last-child'));
  }

  closePanel(refocus = true) {
    if (this.sub.hidden) return;
    show(this.sub, false); this.node.classList.remove('has-sub'); this.sub.replaceChildren();
    if (refocus) this.focus(this.returnTo);
  }

  setting(k, v) {
    this.settings[k] = v;
    try { localStorage.setItem(STORE, JSON.stringify(this.settings)); } catch { /* keep them for this session only */ }
    this.on.setting?.(k, v);
  }

  key(e) {
    if (e.code === 'Escape' && !this.sub.hidden) { e.preventDefault(); e.stopImmediatePropagation(); this.closePanel(); return; }
    if (this.screen === 'loading' && (e.code === 'ArrowLeft' || e.code === 'ArrowRight')) { e.preventDefault(); this.loading.showTip(this.loading.tip + (e.code === 'ArrowLeft' ? -1 : 1)); return; }
    if (this.screen !== 'battle') return;
    if (e.code === 'Escape' && this.damageOpen) { e.preventDefault(); e.stopImmediatePropagation(); this.setDamage(false); return; }
    // While damage control is open Tab closes it again; the buttons inside stay reachable with Shift+Tab and the arrow keys.
    if (e.code === 'Tab' && !this.overlay && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); if (!e.repeat) { this.setDamage(!this.damageOpen); this.tabAt = performance.now(); } }
    else if (this.damageOpen && (e.code === 'ArrowDown' || e.code === 'ArrowUp')) {
      const list = [...this.damage.node.querySelectorAll('button')].filter((b) => b.offsetParent), i = list.indexOf(document.activeElement);
      if (list.length) { e.preventDefault(); this.focus(list[(i + (e.code === 'ArrowDown' ? 1 : -1) + list.length) % list.length]); }
    }
  }

  /** For the game. Without an argument it does nothing right after the UI itself has handled the Tab key. */
  toggleDamage(open) {
    if (open === undefined && performance.now() - (this.tabAt ?? -1e9) < 60) return;
    this.setDamage(open === undefined ? !this.damageOpen : !!open);
  }

  setDamage(open) {
    if (open === this.damageOpen || (open && (this.screen !== 'battle' || this.hud.mode === 'spectate'))) return;
    this.damageOpen = open;
    this.node.classList.toggle('has-damage', open);
    this.damage.open(open);
    if (open) this.markers.clear(); else if (this.damage.node.contains(document.activeElement)) document.activeElement.blur();
    this.on.damageView?.(open);
    if (open && document.pointerLockElement) { try { document.exitPointerLock(); } catch { /* nothing locked */ } }
  }

  // --- data ------------------------------------------------------------------

  setShipInfo(info) { this.menu.setInfo(info); }
  setLabels(list) { if (this.screen === 'menu' && this.sub.hidden) { if (this.dirty) this.layout(); this.menu.labels.set(list); } else this.menu.labels.clear(); }
  message(msg, level) { this.hud.message(msg, level); }
  damageFrom(angle, strength) { this.markers.damage(angle, strength); }

  update(view, dt) {
    if (this.screen !== 'battle' && this.screen !== 'pause') return;
    if (view.ship?.plan) this.lastShip = view.ship;
    this.hud.update(view, dt);
    if (this.dirty) this.layout();
    if (view.mode === 'spectate' && this.damageOpen) this.setDamage(false);
    if (this.damageOpen) this.damage.update(view, dt); else if (!this.overlay) this.markers.draw(view, dt);
  }

  // --- layout ----------------------------------------------------------------

  /** Measures the panels once per layout change; the canvases then work with plain numbers. */
  layout() {
    const base = this.node.getBoundingClientRect(), w = Math.round(base.width), hgt = Math.round(base.height);
    if (!w || !hgt) return;
    this.dirty = false;
    const fs = parseFloat(getComputedStyle(this.node).fontSize);
    if (this.screen === 'menu') this.menu.resize(w, hgt, fs, base);
    else if (this.screen === 'loading') this.loading.draw();
    else if (this.screen === 'end') this.end.resize();
    if (this.screen !== 'battle' && this.screen !== 'pause') return;
    const box = (n) => { const r = n.getBoundingClientRect(); return [r.left - base.left, r.top - base.top, r.right - base.left, r.bottom - base.top]; };
    const u = this.hud, css2 = getComputedStyle(u.planBox);
    u.plan.setSize(parseFloat(css2.getPropertyValue('--pw')) * fs, parseFloat(css2.getPropertyValue('--ph')) * fs, fs);
    const zones = [], pad = fs * 0.4;
    let floor = hgt;
    for (const n of [u.planBox, u.shieldBox, u.own, u.walk, u.weapons]) if (!n.hidden) { const b = box(n); floor = Math.min(floor, b[1]); }
    for (const n of [u.planBox, u.shieldBox, u.own, u.walk, u.weapons, u.target, u.fleet, u.alerts, u.hintAge < u.hintTime ? u.hints : u.weapons]) if (!n.hidden) { const b = box(n); zones.push([b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]); }
    for (const n of this.panels || []) if (!n.hidden) { const b = box(n); if (b[2] > b[0]) zones.push([b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad]); }   // parts that features added to the layer
    const s = box(u.sphere), r = Math.min(s[2] - s[0], s[3] - s[1]) / 2 - 2;
    const cw = Math.min(fs * 38, w - 2 * Math.max(box(u.target)[2], w - box(u.fleet)[0]) - fs * 2, w * 0.42);
    zones.push([w / 2 - cw / 2, 0, w / 2 + cw / 2, fs * 3.6]);
    this.markers.resize(w, hgt, fs, { zones, floor, sphere: u.fleet.hidden ? null : { x: (s[0] + s[2]) / 2, y: (s[1] + s[3]) / 2, r }, compass: { x: w / 2, y: fs * 2.7, w: Math.max(fs * 14, cw) } });
    if (this.damageOpen) this.damage.resize();
  }
}

export default UI;
