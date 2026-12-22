import { h, text, flag, show, pct, metres, clock, fitCanvas, reducedMotion, FONT, INK, AMBER, RED } from './dom.js';
import { CSS as SHARED, OrderBar, Plot, shieldIcon } from './fleet.js';
import { WEAPONS } from '../sim/weapons.js';
import { Zones } from './zones.js';

const CSS = `
.hb-cmd { position: absolute; inset: 0; background: radial-gradient(ellipse 75% 70% at 52% 44%, #11161b, #06080b); animation: hb-cmd-in .16s ease-out; touch-action: none; }
@keyframes hb-cmd-in { from { opacity: 0; } }
.hb-cmd canvas { position: absolute; inset: 0; cursor: crosshair; }
.hb-cmd-side { position: absolute; top: 1.1em; bottom: 5.4em; display: flex; flex-direction: column; pointer-events: none; isolation: isolate; }
.hb-cmd-side::before { content: ""; position: absolute; z-index: -1; top: -2em; bottom: -6em; }
.hb-cmd-own::before { left: calc(var(--edge) * -1); right: -3.5em; background: linear-gradient(to right, rgba(8,11,14,.94) 80%, transparent); } .hb-cmd-foe::before { right: calc(var(--edge) * -1); left: -3.5em; bottom: 30%; background: linear-gradient(to left, rgba(8,11,14,.9) 78%, transparent); -webkit-mask: linear-gradient(to top, transparent, #000 5em); mask: linear-gradient(to top, transparent, #000 5em); }
.hb-cmd-own { left: var(--edge); width: 20em; } .hb-cmd-foe { right: var(--edge); width: 20em; }
.hb-cmd h2 { font-size: 1.9em; line-height: 1.1; white-space: nowrap; }
.hb-cmd-time { display: flex; gap: 1em; margin: .15em 0 .9em; color: var(--soft); white-space: nowrap; }
.hb-cmd-time .is-slow { color: var(--amber); }
.hb-cmd h3 { display: flex; justify-content: space-between; gap: 1em; padding-bottom: .22em; border-bottom: 1px solid var(--line); color: var(--soft); }
.hb-cmd-foe h3 { margin-top: .45em; }
.hb-cmd-rows { min-height: 0; overflow-y: auto; scrollbar-width: none; pointer-events: auto; flex: 0 1 auto; }
.hb-cmd-rows::-webkit-scrollbar { display: none; }
.hb-cmd-row { position: relative; display: grid; grid-template-columns: 1.7em 1fr 1.15em 3.1em; column-gap: .55em; align-items: center; width: 100%; padding: .3em 0 .34em; border-bottom: 1px solid rgba(236,231,220,.13); }
.hb-cmd-row:hover, .hb-cmd-row.is-hot { background: linear-gradient(to right, rgba(236,231,220,.1), rgba(236,231,220,.03)); }
.hb-cmd-row > span { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 1.3; }
.hb-cmd-row b { font-size: 1.08em; } .hb-cmd-row small { margin-left: .5em; }
.hb-cmd-row em { grid-column: 2 / 5; font-style: normal; color: var(--soft); font-size: .92em; line-height: 1.25; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hb-cmd-row .hb-cmd-hull { text-align: right; } .hb-cmd-row .is-low { color: var(--red); }
.hb-cmd-row[aria-pressed=true] { color: var(--amber); } .hb-cmd-row[aria-pressed=true] em, .hb-cmd-row[aria-pressed=true] small { color: inherit; }
.hb-cmd-row[aria-pressed=true]::before { content: ""; position: absolute; left: calc(var(--edge) / -2.1); width: calc(var(--edge) / 5.6); top: .3em; bottom: .3em; background: var(--amber); }
.hb-cmd-row[aria-pressed=true] kbd { border-color: var(--amber); }
.hb-cmd-foe .hb-cmd-row { grid-template-columns: 1fr 1.15em 3.1em 4.3em; } .hb-cmd-foe .hb-cmd-row b { color: var(--red); } .hb-cmd-foe .hb-cmd-row.is-target b::after { content: "Ziel"; margin-left: .5em; padding: 0 .3em; font-size: .78em; color: #14100a; background: var(--red); } .hb-cmd-foe .is-target small { display: none; }
.hb-cmd-foe .hb-cmd-row > :last-child { text-align: right; color: var(--soft); }
.hb-cmd-log { margin-top: auto; padding-top: .8em; } .hb-cmd-log li { line-height: 1.38; color: var(--soft); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.hb-cmd-log li:last-child { color: var(--ink); } .hb-cmd-log li.is-crit { color: var(--red); } .hb-cmd-log li.is-warn { color: var(--amber); } .hb-cmd-log time { margin-right: .6em; }
.hb-cmd > .hb-orders { position: absolute; left: var(--edge); right: var(--edge); bottom: 1.1em; }
.hb-cmd-view { position: absolute; right: var(--edge); bottom: 5em; display: flex; gap: .5em; } .hb-cmd-view .hb-btn { min-width: 2.1em; padding: .15em .6em; min-height: 1.9em; text-align: center; }
.hb-auto { position: absolute; left: 50%; bottom: 20em; transform: translateX(-50%); padding: .1em .65em; background: rgba(4,6,9,.58); color: var(--amber); white-space: nowrap; }
[data-mode=walk] .hb-auto, .has-damage .hb-auto { display: none; }
@media (max-width: 1100px) { .hb-cmd-own { width: 16.5em; } .hb-cmd-foe { width: 14.5em; } .hb-cmd-row small { display: none; } .hb-cmd-foe .hb-cmd-row { grid-template-columns: 1fr 1.15em 3.1em; } .hb-cmd-foe .hb-cmd-row > :last-child { display: none; }
  .hb-cmd-side { bottom: 7.6em; } .hb-cmd-view { bottom: 7.4em; } }
@media (max-height: 470px) { .hb-cmd-own { width: 14.5em; } .hb-cmd-foe { display: none; } .hb-cmd h2 { font-size: 1.4em; } .hb-cmd-time { margin-bottom: .3em; } .hb-cmd-side { top: .5em; bottom: 3.6em; } .hb-cmd-row { padding: .1em 0 .12em; } .hb-cmd-row em { line-height: 1.15; }
  .hb-cmd > .hb-orders { bottom: .6em; } .hb-cmd-view { top: .6em; bottom: auto; } .hb-cmd-log li:nth-last-child(n+2) { display: none; } .hb-cmd-log { padding-top: .3em; } }`;

const STEP = [100, 200, 500, 1000, 2000, 5000, 10000, 20000], GUNS = { heavy: 'Hauptbatterie', cannon: 'Geschütze', rail: 'Railguns', beam: 'Strahlenlanze', missile: 'Lenkwaffen' }, HALF = Math.PI / 2;
const clampN = (v, a, b) => (v < a ? a : v > b ? b : v), rgba = (a) => `rgba(236,231,220,${a})`, red = (a) => `rgba(255,106,85,${a})`, amber = (a) => `rgba(240,166,60,${a})`, grey = (a) => `rgba(150,154,158,${a})`;

/** Outline of what is left of a hull piece seen from above, as closed loops in metres. Broken ships show their real shape. */
function outline(B) {
  const { hull, slot } = B, { cls } = hull, [nx, ny, nz] = cls.n, nxy = nx * ny, W = nx + 2, m = new Uint8Array(W * (nz + 2)); for (const c of B.cells) if (hull.owner[c] === slot) m[c % nx + 1 + W * (Math.floor(c / nxy) + 1)] = 1;
  // every edge between full and empty, directed so that the hull lies on its right; joined to loops, straight runs merged
  const next = new Map(), key = (x, z) => x + (W + 1) * z, put = (a, b) => { const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); };
  for (let z = 1; z <= nz; z++) for (let x = 1; x <= nx; x++) if (m[x + W * z]) { if (!m[x + W * (z - 1)]) put(key(x, z), key(x + 1, z)); if (!m[x + 1 + W * z]) put(key(x + 1, z), key(x + 1, z + 1)); if (!m[x + W * (z + 1)]) put(key(x + 1, z + 1), key(x, z + 1)); if (!m[x - 1 + W * z]) put(key(x, z + 1), key(x, z)); }
  const loops = []; for (const [from] of next) while (next.get(from)?.length) {
    const p = []; let at = from, dir = 0; do { const l = next.get(at), to = l.pop(), d = to - at; if (d !== dir) { p.push(at); dir = d; } at = to; } while (at !== from && next.get(at)?.length);
    if (p.length > 3) { const o = new Float32Array(p.length * 2); p.forEach((k, i) => { o[i * 2] = cls.org[0] + (k % (W + 1) - 1) * 4; o[i * 2 + 1] = cls.org[2] + (Math.floor(k / (W + 1)) - 1) * 4; }); loops.push(o); }
  }
  return loops;
}

/**
 * The tactical map: a rotatable plot of the battle on a canvas, fleet lists, order buttons and the radio.
 * It knows how to draw and how to point; what a click means is decided by src/features/command.js (`cmd`).
 */
export class MapView extends Plot {
  constructor(cmd) {
    super(); this.cmd = cmd; const { ui } = cmd.game; ui.addStyle('fleet', SHARED); ui.addStyle('command', CSS); const btn = (label, fn) => h('button', { class: 'hb-btn', type: 'button', onclick: fn }, label);
    this.canvas = h('canvas', { 'aria-label': 'Karte des Gefechts' }); this.ctx = this.canvas.getContext('2d');
    this.time = h('span'); this.slow = h('span', { class: 'is-slow' }, 'Zeitlupe'); this.count = h('span'); this.foes = h('span'); this.rows = h('div', { class: 'hb-cmd-rows' }); this.foeRows = h('div', { class: 'hb-cmd-rows' }); this.log = h('ul', { class: 'hb-cmd-log', role: 'status' });
    this.orderBar = new OrderBar(cmd, { keys: { all: 'A', free: 'F', retreat: 'R', dock: 'D' }, other: ['I', 'Kommandosicht', () => cmd.swap('rts')], back: ['M', 'Zurück', () => cmd.close()] }); this.bar = this.orderBar.node; this.tiltBtn = btn('Draufsicht', () => this.toggleTop());
    this.view = h('div', { class: 'hb-cmd-view' }, this.tiltBtn, btn('Alles zeigen', () => this.fit()), h('button', { class: 'hb-btn', type: 'button', 'aria-label': 'Herauszoomen', onclick: () => this.zoom(1 / 1.35) }, '−'), h('button', { class: 'hb-btn', type: 'button', 'aria-label': 'Heranzoomen', onclick: () => this.zoom(1.35) }, '+'));
    this.own = h('section', { class: 'hb-cmd-side hb-cmd-own' }, h('h2', null, 'Taktikkarte'), h('p', { class: 'hb-cmd-time' }, this.time, this.slow), h('h3', null, 'Eigener Verband', this.count), this.rows, this.log);
    this.foe = h('section', { class: 'hb-cmd-side hb-cmd-foe' }, h('h3', null, 'Gegner', this.foes), this.foeRows);
    this.node = h('div', { class: 'hb-cmd', role: 'dialog', 'aria-label': 'Taktikkarte' }, this.canvas, this.own, this.foe, this.view, this.bar); ui.stage.append(this.node); show(this.node, false);
    this.node.addEventListener('mousedown', (e) => e.preventDefault()); this.node.addEventListener('contextmenu', (e) => e.preventDefault());   // no focus on click: the space bar stays ours
    this.auto = h('p', { class: 'hb-auto', role: 'status' }); ui.layer.append(this.auto); show(this.auto, false);
    this.cam = { x: 0, z: 0, k: .15, yaw: 0, tilt: .95 }; this.goal = { ...this.cam }; this.pool = []; this.foePool = []; this.lines = [];
    this.hits = []; this.hitN = 0; this.shapes = new WeakMap(); this.mouse = { x: -1, y: -1, on: false }; this.drag = null; this.hover = null; this.p = { x: 0, y: 0 }; this.o = { x: 0, y: 0 }; this.q = { x: 0, y: 0 }; this.dash = [5, 5]; this.dots = [1.5, 4]; this.none = []; this.spots = new WeakMap(); this.listT = 0; this.tip = ['', '']; this.tipT = 0;
    this.zones = new Zones(this); this.pointer(); if (typeof ResizeObserver === 'function') new ResizeObserver(() => { this.dirty = true; }).observe(this.node);
  }

  open() { show(this.node, true); this.layout(); this.listT = 0; this.hover = this.drag = null; this.mouse.on = false; this.fit(true); }
  close() { show(this.node, false); this.drag = null; this.hover = null; }

  layout() {
    const r = this.node.getBoundingClientRect(); if (!r.width) return; this.dirty = false; this.left = r.left; this.top = r.top; this.w = Math.round(r.width); this.hh = Math.round(r.height); this.dpr = fitCanvas(this.canvas, this.w, this.hh); this.fonts(parseFloat(getComputedStyle(this.node).fontSize), FONT);
    const l = this.own.getBoundingClientRect(), f = this.foe.getBoundingClientRect(), b = this.bar.getBoundingClientRect(), x0 = l.right - r.left, x1 = f.width ? f.left - r.left : this.w, y1 = b.top - r.top; this.room = { x: x0, y: 0, w: x1 - x0, h: y1 }; this.cx = (x0 + x1) / 2; this.cy = y1 / 2; this.small = this.hh < 470;
  }

  // --- camera --------------------------------------------------------------------------------------------
  /** Orthographic: world to screen. yaw turns the plot, tilt goes from flat (.35) to straight down (90 degrees). */
  frame() {
    const c = this.cam; this.rx = Math.cos(c.yaw); this.rz = Math.sin(c.yaw); this.fx = Math.sin(c.yaw); this.fz = -Math.cos(c.yaw); this.st = Math.sin(c.tilt); this.ct = Math.cos(c.tilt);
  }
  proj(x, y, z, o) { const { k } = this.cam, dx = x - this.cam.x, dz = z - this.cam.z; o.x = this.cx + k * (dx * this.rx + dz * this.rz); o.y = this.cy - k * (this.st * (dx * this.fx + dz * this.fz) + this.ct * y); return o; }
  /** Point on the plane of height y under a screen position. */
  ground(sx, sy, y, o) { const { k } = this.cam, u = (sx - this.cx) / k, v = ((this.cy - sy) / k - this.ct * y) / this.st; o.x = this.cam.x + u * this.rx + v * this.fx; o.y = y; o.z = this.cam.z + u * this.rz + v * this.fz; return o; }

  /** Show every ship, station and mission point between the panels. */
  fit(now = false) {
    const W = this.cmd.game.world, g = this.goal; if (!W) return; const rx = Math.cos(g.yaw), rz = Math.sin(g.yaw), fx = Math.sin(g.yaw), fz = -Math.cos(g.yaw), st = Math.sin(g.tilt), ct = Math.cos(g.tilt); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
    const add = (p, r) => { const u = p.x * rx + p.z * rz, v = st * (p.x * fx + p.z * fz) + ct * p.y; u0 = Math.min(u0, u - r); u1 = Math.max(u1, u + r); v0 = Math.min(v0, v - r * st); v1 = Math.max(v1, v + r * st); };
    for (const s of W.ships) if (!s.dead) add(s.pos, s.radius + 120); for (const c of this.cmd.game.H?.contacts || []) if (c.kind === 'point') add(c.pos, 200); if (u0 > u1) return;
    const { room: R } = this, k = Math.min(R.w * (this.small ? .8 : .86) / (u1 - u0), R.h * .8 / (v1 - v0)); g.k = clampN(k, .012, 1.2); const u = (u0 + u1) / 2, v = (v0 + v1) / 2 / st; g.x = rx * u + fx * v; g.z = rz * u + fz * v; if (now || reducedMotion()) Object.assign(this.cam, g);
  }
  zoom(f, sx = this.cx, sy = this.cy) {
    const g = this.goal, k = clampN(g.k * f, .008, 4), st = Math.sin(g.tilt), u = (sx - this.cx) * (1 / g.k - 1 / k), v = (this.cy - sy) / st * (1 / g.k - 1 / k), c = Math.cos(g.yaw), s = Math.sin(g.yaw); g.x += u * c + v * s; g.z += u * s - v * c; g.k = k;
  }
  pan(dx, dy) { const g = this.goal, u = -dx / g.k, v = dy / g.k / Math.sin(g.tilt), c = Math.cos(g.yaw), s = Math.sin(g.yaw); g.x += u * c + v * s; g.z += u * s - v * c; }
  turn(yaw, tilt) { const g = this.goal; g.yaw += yaw; g.tilt = clampN(g.tilt + tilt, .35, HALF); }
  toggleTop() { this.goal.tilt = this.goal.tilt > 1.4 ? .95 : HALF; }
  centre(p) { this.goal.x = p.x; this.goal.z = p.z; if (this.goal.k < .25) this.goal.k = .25; }

  // --- pointer ---------------------------------------------------------------------------------------------
  pointer() {
    const el = this.canvas, m = this.mouse, at = (e) => { m.x = e.clientX - this.left; m.y = e.clientY - this.top; m.on = true; };
    el.addEventListener('pointerdown', (e) => { at(e); if (this.drag) return; try { el.setPointerCapture(e.pointerId); } catch { /* synthetic event */ } this.drag = { x: m.x, y: m.y, px: m.x, py: m.y, b: e.button, shift: e.shiftKey, moved: false }; });
    el.addEventListener('pointermove', (e) => {
      at(e); const d = this.drag; if (!d) return; if (!d.moved && Math.hypot(m.x - d.x, m.y - d.y) < 6) return; d.moved = true; const dx = m.x - d.px, dy = m.y - d.py; d.px = m.x; d.py = m.y;
      if (d.b === 1 || (d.b === 2 && d.shift)) { this.pan(dx, dy); this.cam.x = this.goal.x; this.cam.z = this.goal.z; } else if (d.b === 2) this.turn(dx * .006, dy * .005);
    });
    const up = (e) => {
      at(e); const d = this.drag; this.drag = null; if (!d || e.type === 'pointercancel') return;
      if (!d.moved) { this.cmd.click(this.find(m.x, m.y), d.b === 2, e.shiftKey, this.cmd.spot(m.x, m.y)); return; }
      if (d.b === 0) { const x0 = Math.min(d.x, m.x), x1 = Math.max(d.x, m.x), y0 = Math.min(d.y, m.y), y1 = Math.max(d.y, m.y), l = []; for (let i = 0; i < this.hitN; i++) { const q = this.hits[i]; if (q.x > x0 && q.x < x1 && q.y > y0 && q.y < y1) l.push(q.o); } this.cmd.box(l, e.shiftKey); }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', () => { if (!this.drag) m.on = false; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); at(e); this.zoom(Math.exp(-clampN(e.deltaY, -120, 120) * .0022), m.x, m.y); }, { passive: false });
  }

  /** Ship or station under a screen position. */
  find(x, y) { let best = null, bs = 1; for (let i = 0; i < this.hitN; i++) { const q = this.hits[i], d = Math.hypot(q.x - x, q.y - y) / q.r; if (d < bs) { bs = d; best = q.o; } } return best; }

  // --- lists -----------------------------------------------------------------------------------------------
  row(foe) {
    const icon = shieldIcon(), n = h('kbd'), name = h('b'), kind = h('small'), hull = h('span', { class: 'hb-cmd-hull' }), order = h('em'), dist = h('span'), r = { n, name, kind, hull, order, dist, icon, s: null };
    r.node = h('button', { class: 'hb-cmd-row', type: 'button', onclick: (e) => (foe ? this.cmd.click(r.s, false, false, null) : this.cmd.pick(r.s, e.shiftKey)), ondblclick: () => this.centre(r.s.pos), onpointerenter: () => { this.listed = r.s; }, onpointerleave: () => { if (this.listed === r.s) this.listed = null; } }, !foe && h('span', null, n), h('span', null, name, kind), icon.el, hull, foe ? dist : order); return r;
  }

  lists() {
    const { cmd } = this, { world: W, player: P } = cmd.game; let i = 0, j = 0, f = 0;
    for (const s of cmd.fleet) {
      const r = this.pool[i] ||= this.row(false); if (!r.node.isConnected) this.rows.append(r.node); i++; r.s = s; show(r.node, true); text(r.n, String(cmd.number(s))); text(r.name, s.name); text(r.kind, s.cls.kind); r.icon.set(s.shield); const u = s.health(); text(r.hull, pct(u)); flag(r.hull, 'is-low', u < .4); text(r.order, cmd.orderText(s)); const on = cmd.sel.has(s); if (r.on !== on) { r.on = on; r.node.setAttribute('aria-pressed', String(on)); } flag(r.node, 'is-hot', this.hover === s);
    }
    for (; i < this.pool.length; i++) show(this.pool[i].node, false);
    for (const s of W.ships) {
      if (!s.side || s.dead) continue; if (!s.noncombat) f++; const r = this.foePool[j] ||= this.row(true); if (!r.node.isConnected) this.foeRows.append(r.node); j++; r.s = s; show(r.node, true); text(r.name, s.name); text(r.kind, s.cls.kind); r.icon.set(s.shield); const u = s.health(); text(r.hull, pct(u)); text(r.dist, metres(s.pos.distanceTo(P.pos))); flag(r.node, 'is-hot', this.hover === s); flag(r.node, 'is-target', P.target === s);
    }
    for (; j < this.foePool.length; j++) show(this.foePool[j].node, false);
    text(this.count, `${cmd.fleet.length}`); text(this.foes, `${f}`); text(this.time, clock(W.time)); show(this.slow, cmd.speed < 1); text(this.slow, cmd.speed ? 'Zeitlupe' : 'Pause');
    this.orderBar.update(); text(this.tiltBtn, this.goal.tilt > 1.4 ? 'Schrägsicht' : 'Draufsicht');
  }

  /** One line of radio traffic; the last few stay. */
  say(t, level, time) { const li = h('li', { class: level === 'crit' ? 'is-crit' : level === 'warn' ? 'is-warn' : null }, h('time', null, clock(time)), t); this.log.append(li); while (this.log.children.length > 5) this.log.firstChild.remove(); }
  forget() { this.log.replaceChildren(); this.goal.yaw = this.cam.yaw = 0; this.goal.tilt = .95; }

  // --- drawing ----------------------------------------------------------------------------------------------
  draw(dt) {
    if (this.dirty) this.layout(); const { cmd, ctx: c, cam, goal } = this, { world: W, player: P, H } = cmd.game; if (!this.w) return;
    const t = reducedMotion() ? 1 : 1 - Math.exp(-dt * 13); for (const k in cam) cam[k] += (goal[k] - cam[k]) * t; this.frame(); if ((this.listT -= dt) <= 0) { this.listT = .2; this.lists(); }
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, this.w, this.hh); c.lineJoin = 'round'; c.lineCap = 'butt'; c.textBaseline = 'middle'; this.boxN = 0;
    this.block(0, 0, this.room.x, this.hh); if (this.room.x + this.room.w < this.w) this.block(this.room.x + this.room.w, 0, this.w, this.hh * .62);
    this.hover = this.mouse.on && !(this.drag?.moved) ? this.find(this.mouse.x, this.mouse.y) : this.listed || null; this.hitN = 0;
    this.grid(c); this.zones.draw(c, W, cmd.game.env); this.rocks(c, W); this.ranges(c); this.tracks(c, W); this.orders(c, W); this.minor(c, W, H); this.ships(c, W, P); this.names(c, P); this.scale(c); this.prompt(c, dt);
  }

  grid(c) {
    const { k } = this.cam, a = this.ground(0, 0, 0, this.g1 ||= {}), b = this.ground(this.w, 0, 0, this.g2 ||= {}), d = this.ground(0, this.hh, 0, this.g3 ||= {}), e = this.ground(this.w, this.hh, 0, this.g4 ||= {}); let s = STEP[STEP.length - 1]; for (const x of STEP) if (x * k * this.st > 46) { s = x; break; } this.gridStep = s;
    const x0 = Math.min(a.x, b.x, d.x, e.x), x1 = Math.max(a.x, b.x, d.x, e.x), z0 = Math.min(a.z, b.z, d.z, e.z), z1 = Math.max(a.z, b.z, d.z, e.z), { p, q } = this;
    for (let major = 0; major < 2; major++) {
      c.beginPath(); for (let x = Math.ceil(x0 / s); x * s < x1; x++) if ((x % 5 === 0) === !!major) { this.proj(x * s, 0, z0, p); c.moveTo(p.x, p.y); this.proj(x * s, 0, z1, q); c.lineTo(q.x, q.y); }
      for (let z = Math.ceil(z0 / s); z * s < z1; z++) if ((z % 5 === 0) === !!major) { this.proj(x0, 0, z * s, p); c.moveTo(p.x, p.y); this.proj(x1, 0, z * s, q); c.lineTo(q.x, q.y); }
      c.strokeStyle = rgba(major ? .13 : .06); c.lineWidth = 1; c.stroke();
    }
  }

  rocks(c, W) {
    const { k } = this.cam, { p } = this; c.beginPath(); for (const r of W.asteroids) { if (!r.alive || r.r < 14) continue; this.proj(r.pos.x, r.pos.y, r.pos.z, p); const q = Math.max(1, r.r * k); if (p.x < -q || p.y < -q || p.x > this.w + q || p.y > this.hh + q) continue; c.moveTo(p.x + q, p.y); c.arc(p.x, p.y, q, 0, 6.2832); }
    c.fillStyle = grey(.13); c.fill(); c.strokeStyle = grey(.42); c.lineWidth = 1; c.stroke();
  }

  /** How far the guns of one ship reach: the selected one, or the one under the pointer, enemies included. */
  ranges(c) {
    const { cmd } = this, s = this.hover?.groups ? this.hover : cmd.sel.size === 1 ? cmd.sel.values().next().value : null; if (!s || s.dead || !s.pos) return; const col = s.side ? red : amber, { k } = this.cam, { p } = this; this.proj(s.pos.x, s.pos.y, s.pos.z, p); let i = 0;
    for (const g in GUNS) {
      if (g === 'missile' ? !s.cls.missiles.length || !s.ammo.missile : !s.groups.includes(g)) continue; const r = WEAPONS[g].range * k; c.beginPath(); c.ellipse(p.x, p.y, r, r * this.st, 0, 0, 6.2832); c.setLineDash(g === 'missile' ? this.dash : this.none); c.strokeStyle = col(.42); c.lineWidth = 1; c.stroke(); c.setLineDash(this.none);
      const w = this.width(c, this.Fs, GUNS[g]) + 10, R = this.room, e = this.fs * .6;
      for (let t = 0; t < 14; t++) { const an = -.8 - .32 * i - t * .3, x = p.x + Math.cos(an) * r, y = p.y + Math.sin(an) * r * this.st - e - 2; if (x < R.x + 8 || x + w > R.x + R.w || y < e || y > R.h - 20 || !this.freeAt(x, y - e, x + w, y + e)) continue; this.text(c, GUNS[g], x + 5, y, this.Fs, col(.95)); this.block(x, y - e, x + w, y + e); break; } i++;
    }
  }

  /** Where everybody comes from and where the present speed leads in 15 seconds. */
  tracks(c, W) {
    const { p, q } = this; for (let side = 0; side < 2; side++) {
      const col = side ? red : rgba; c.beginPath(); for (const s of W.ships) { const l = s.track; if (!l || s.dead || s.fixed || s.side !== side) continue; const N = l.length / 3, n = Math.min(N, s.trackN); for (let i = 0; i < n; i++) { const o = (s.trackN - n + i) % N * 3; this.proj(l[o], l[o + 1], l[o + 2], p); if (i) c.lineTo(p.x, p.y); else c.moveTo(p.x, p.y); } this.proj(s.pos.x, s.pos.y, s.pos.z, p); c.lineTo(p.x, p.y); }
      c.strokeStyle = col(.26); c.lineWidth = 1; c.stroke();
      c.beginPath(); for (const s of W.ships) { if (s.dead || s.fixed || s.side !== side || s.vel.lengthSq() < 100) continue; this.proj(s.pos.x, s.pos.y, s.pos.z, p); this.proj(s.pos.x + s.vel.x * 15, s.pos.y + s.vel.y * 15, s.pos.z + s.vel.z * 15, q); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); const l = Math.hypot(q.x - p.x, q.y - p.y); if (l > 12) { const x = (q.y - p.y) / l * 3, y = -(q.x - p.x) / l * 3; c.moveTo(q.x - x, q.y - y); c.lineTo(q.x + x, q.y + y); } }
      c.strokeStyle = col(.6); c.lineWidth = 1.2; c.stroke();
    }
  }

  orders(c, W) {
    const { cmd, p, q } = this; for (const s of cmd.fleet) {
      const O = cmd.orderOf(s); if (!O) continue; const T = O.target || (O.pos && (O.type === 'move' || O.type === 'hold') ? null : O.type === 'free' && cmd.sel.has(s) ? s.target : undefined), at = T ? T.pos : T === null ? O.pos : null; if (!at || T?.gone) continue;
      const on = cmd.sel.has(s), hot = this.hover === s; if (O.type === 'hold' && at.distanceTo(s.pos) < 60) continue; this.proj(s.pos.x, s.pos.y, s.pos.z, p); this.proj(at.x, at.y, at.z, q); const l = Math.hypot(q.x - p.x, q.y - p.y); if (l < 8) continue; const ux = (q.x - p.x) / l, uy = (q.y - p.y) / l, stop = T ? Math.min(l * .6, Math.max(14, T.radius * this.cam.k)) : 0, x = q.x - ux * stop, y = q.y - uy * stop, free = O.type === 'free';
      c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(x, y); c.strokeStyle = on ? amber(free ? .5 : .95) : rgba(hot ? .8 : .34); c.lineWidth = on ? 1.5 : 1; c.setLineDash(O.type === 'attack' ? this.none : free ? this.dots : this.dash); c.stroke(); c.setLineDash(this.none);
      c.beginPath(); if (!T) { c.moveTo(x - 6, y); c.lineTo(x, y - 6 * this.st); c.lineTo(x + 6, y); c.lineTo(x, y + 6 * this.st); c.closePath(); this.stem(c, at, q); } else if (!free) { c.moveTo(x - ux * 9 - uy * 4, y - uy * 9 + ux * 4); c.lineTo(x, y); c.lineTo(x - ux * 9 + uy * 4, y - uy * 9 - ux * 4); } c.stroke();
    }
    void W;
  }

  /** Height line down to the reference plane, with a foot. */
  stem(c, at, p) { const l = this.ct * at.y * this.cam.k; if (Math.abs(l) < 3) return; c.moveTo(p.x, p.y); c.lineTo(p.x, p.y + l); c.moveTo(p.x - 4, p.y + l); c.lineTo(p.x + 4, p.y + l); }

  /** Fighters, missiles, mines, wrecks and mission points. */
  minor(c, W, H) {
    const { p, q } = this; c.beginPath(); for (const s of W.ships) if (!s.dead) { this.proj(s.pos.x, s.pos.y, s.pos.z, p); this.stem(c, s.pos, p); } c.strokeStyle = rgba(.3); c.lineWidth = 1; c.stroke();
    for (const B of W.bodies) if (!B.dead && B.cells.length > 40 && B.ship?.dead !== false) { this.proj(B.pos.x, B.pos.y, B.pos.z, p); this.shape(c, B, p, 1); c.fillStyle = grey(.24); c.fill(); }
    for (let side = 0; side < 2; side++) {
      const col = side ? RED : INK; c.beginPath(); for (const x of W.craft) { if (x.gone || x.side !== side) continue; this.proj(x.pos.x, x.pos.y, x.pos.z, p); const l = Math.hypot(x.vel.x, x.vel.y, x.vel.z) || 1, k = 20 / l / this.cam.k; this.proj(x.pos.x + x.vel.x * k, x.pos.y + x.vel.y * k, x.pos.z + x.vel.z * k, q); let ux = (q.x - p.x) / 20, uy = (q.y - p.y) / 20; const m = Math.hypot(ux, uy); if (m < .2) { ux = 0; uy = -1; } else { ux /= m; uy /= m; } c.moveTo(p.x + ux * 4.5, p.y + uy * 4.5); c.lineTo(p.x - ux * 2.6 - uy * 2.7, p.y - uy * 2.6 + ux * 2.7); c.lineTo(p.x - ux * 2.6 + uy * 2.7, p.y - uy * 2.6 - ux * 2.7); c.closePath(); } c.fillStyle = col; c.fill();
      for (let big = 0; big < 2; big++) { c.beginPath(); for (const x of W.missiles) { if (x.gone || x.side !== side || (x.kind === 'torpedo') !== !!big) continue; this.proj(x.pos.x, x.pos.y, x.pos.z, p); const v = big ? .75 : .4; this.proj(x.pos.x - x.vel.x * v, x.pos.y - x.vel.y * v, x.pos.z - x.vel.z * v, q); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); } c.strokeStyle = side ? RED : INK; c.globalAlpha = .9; c.lineWidth = big ? 2.6 : 1.3; c.stroke(); c.globalAlpha = 1; }
    }
    for (const y of H.contacts) if (y.kind === 'mine') { this.proj(y.pos.x, y.pos.y, y.pos.z, p); c.beginPath(); c.moveTo(p.x - 4, p.y); c.lineTo(p.x, p.y - 4); c.lineTo(p.x + 4, p.y); c.lineTo(p.x, p.y + 4); c.closePath(); c.strokeStyle = y.side ? RED : INK; c.lineWidth = 1.3; c.stroke(); }
      else if (y.kind === 'point') { this.proj(y.pos.x, y.pos.y, y.pos.z, p); const r = 11; c.beginPath(); for (let i = 0; i < 4; i++) { const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1; c.moveTo(p.x + sx * r, p.y + sy * (r - 5)); c.lineTo(p.x + sx * r, p.y + sy * r); c.lineTo(p.x + sx * (r - 5), p.y + sy * r); } this.stem(c, y.pos, p); c.strokeStyle = AMBER; c.lineWidth = 1.5; c.stroke(); this.text(c, y.name, p.x + r + 6, p.y, this.F, AMBER); this.block(p.x - r, p.y - r, p.x + r + 10 + this.width(c, this.F, y.name), p.y + r); }
  }

  /** Path of a hull piece from above, at least `min` pixels long. Leaves the transform as it was; returns the magnification. */
  shape(c, B, p, min) {
    let e = this.shapes.get(B); if (!e) this.shapes.set(B, e = { v: -1, loops: null, n: 0 }); if (e.v !== B.hull.version && (e.n !== B.cells.length || !e.loops)) { e.loops = outline(B); e.n = B.cells.length; } e.v = B.hull.version;
    const f = this.pose(B, p, min); c.beginPath(); for (const l of e.loops) { c.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) c.lineTo(l[i], l[i + 1]); c.closePath(); } c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); return f;
  }
  /** Set the canvas so that metres in the deck plane of a body land on the screen. */
  pose(B, p, min) {
    const { k } = this.cam, q = B.quat, { x, y, z, w } = q, ax = 1 - 2 * (y * y + z * z), ay = 2 * (x * y + w * z), az = 2 * (x * z - w * y), bx = 2 * (x * z + w * y), by = 2 * (y * z - w * x), bz = 1 - 2 * (x * x + y * y), len = B.half.z * 2 * k, f = Math.max(1, min / Math.max(.001, len)), K = k * f, d = this.dpr, { o } = this;
    const { rx, rz, fx, fz, st, ct } = this, D = d * K; this.proj(B.origin.x, B.origin.y, B.origin.z, o);
    this.ctx.setTransform(D * (ax * rx + az * rz), -D * (st * (ax * fx + az * fz) + ct * ay), D * (bx * rx + bz * rz), -D * (st * (bx * fx + bz * fz) + ct * by), d * (p.x + (o.x - p.x) * f), d * (p.y + (o.y - p.y) * f)); return f;
  }

  ships(c, W, P) {
    const { cmd, p } = this; for (const s of W.ships) {
      if (s.dead) continue; const B = s.body, own = !s.side; this.proj(s.pos.x, s.pos.y, s.pos.z, p); const min = s.fixed ? 40 : 21 + s.cls.length * .07, len = Math.max(min, B.half.z * 2 * this.cam.k), y = this.hits[this.hitN] ||= { o: null, x: 0, y: 0, r: 0 }; this.hitN++; y.o = s; y.x = p.x; y.y = p.y; y.r = Math.max(15, len * .62); y.len = len;
      if (p.x < -len || p.y < -len || p.x > this.w + len || p.y > this.hh + len) continue; const on = cmd.sel.has(s), hot = this.hover === s, col = s.noncombat ? grey : own ? rgba : red;
      this.shape(c, B, p, min); c.fillStyle = on ? AMBER : s === P ? INK : col(own ? .62 : .72); c.fill(); if (hot || s === P) { c.strokeStyle = on ? AMBER : own ? INK : RED; c.lineWidth = hot ? 1.6 : 1; c.stroke(); }
      const S = s.shield; if (S?.cap) { const { axes: A, mid: M } = S, t0 = Math.atan2(A.x, A.z), g = .12; for (let i = 0; i < 4; i++) {
        const down = S.down[i] > 0, q = down ? 0 : Math.min(1, S.q[i]); if (down && !own) continue; const a0 = i === 3 ? -t0 : i === 1 ? t0 : i === 2 ? Math.PI - t0 : Math.PI + t0, a1 = i === 3 ? t0 : i === 1 ? Math.PI - t0 : i === 2 ? Math.PI + t0 : Math.PI * 2 - t0;
        this.pose(B, p, min); c.beginPath(); c.ellipse(M.x, M.z, A.x * 1.22, A.z * 1.12, 0, a0 + g, a1 - g); c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.strokeStyle = down ? red(.85) : on ? amber(.25 + .7 * q) : col(.2 + .7 * q); c.lineWidth = down ? 1 : .8 + 1.5 * q; if (down) c.setLineDash(this.dots); c.stroke(); if (down) c.setLineDash(this.none);
      } }
      if (s === P.target) { const r = len * .5 + 11; c.beginPath(); for (let i = 0; i < 4; i++) { const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1; c.moveTo(p.x + sx * r, p.y + sy * (r - 6)); c.lineTo(p.x + sx * r, p.y + sy * r); c.lineTo(p.x + sx * (r - 6), p.y + sy * r); } c.strokeStyle = RED; c.lineWidth = 1.5; c.stroke(); }
      this.block(p.x - len * .3, p.y - len * .3, p.x + len * .3, p.y + len * .3);
    }
  }

  /** Names next to the hulls: hovered and selected first, then the flagship, stations, big ships. A name without room stays away. */
  names(c, P) {
    const { cmd, hits } = this, l = this.sorted ||= []; l.length = 0; for (let i = 0; i < this.hitN; i++) { const y = hits[i], s = y.o; if (y.x < 0 || y.y < 0 || y.x > this.w || y.y > this.hh) continue; y.rank = s === this.hover ? 0 : cmd.sel.has(s) ? 1 : s === P ? 2 : s === P.target ? 3 : s.fixed ? 4 : s.noncombat ? 9 : 8 - s.cls.length / 200; l.push(y); }
    for (let i = 1; i < l.length; i++) { const y = l[i]; let j = i; while (j && l[j - 1].rank > y.rank) { l[j] = l[j - 1]; j--; } l[j] = y; }
    const fh = this.fs * .62; for (const y of l) {
      const s = y.o, t = s.name, w = this.width(c, this.F, t) / 2, r = y.len * .5 + 9, last = this.spots.get(s) ?? 0; let at = -1, x = 0, z = 0;
      for (let i = -1; i < 4; i++) { const k = i < 0 ? last : i; if (i >= 0 && k === last) continue; x = k === 2 ? y.x + r + w : k === 3 ? y.x - r - w : y.x; z = k === 0 ? y.y + r + fh : k === 1 ? y.y - r - fh : y.y; if (this.freeAt(x - w - 2, z - fh, x + w + 2, z + fh)) { at = k; break; } }
      if (at < 0) { if (y.rank > 1) continue; at = last; x = y.x; z = y.y + r + fh; } if (at !== last) this.spots.set(s, at); this.block(x - w - 2, z - fh, x + w + 2, z + fh); this.text(c, t, x - w, z, this.F, y.rank === 1 || cmd.sel.has(s) ? AMBER : s.side ? RED : s.noncombat ? grey(1) : s === P ? INK : rgba(.86));
    }
  }

  /** Scale and north, bottom centre. */
  scale(c) {
    const s = this.gridStep, w = s * this.cam.k, x = this.room.x + Math.max(24, this.fs * 2), y = this.room.h - this.fs * (this.small ? .9 : 1.5); c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y); c.lineTo(x + w, y); c.lineTo(x + w, y - 4); c.strokeStyle = rgba(.75); c.lineWidth = 1.2; c.stroke(); this.scaleT = this.scaleS === s ? this.scaleT : metres(s).replace(/,00/, ''); this.scaleS = s; this.text(c, this.scaleT, x + w + 7, y - 3, this.Fs, rgba(.9));
  }

  /** At the pointer: what a click would do. While dragging: the frame. */
  prompt(c, dt) {
    const m = this.mouse, d = this.drag; if (d?.moved && d.b === 0) { c.beginPath(); c.rect(d.x, d.y, m.x - d.x, m.y - d.y); c.fillStyle = amber(.07); c.fill(); c.strokeStyle = AMBER; c.lineWidth = 1; c.stroke(); return; }
    if (!m.on || d) return; if ((this.tipT -= dt) <= 0 || this.tipOn !== this.hover) { this.tipT = .12; this.tipOn = this.hover; this.cmd.tip(this.hover, m.x, m.y, this.tip); } const [a, b] = this.tip; if (!a && !b) return;
    if (!this.hover && a) { const s = this.cmd.spot(m.x, m.y); if (s) { const { p } = this; this.proj(s.x, s.y, s.z, p); c.beginPath(); c.ellipse(p.x, p.y, 9, 9 * this.st, 0, 0, 6.2832); this.stem(c, s, p); c.strokeStyle = AMBER; c.lineWidth = 1.3; c.stroke(); } }
    const lh = this.fs * 1.25, w = Math.max(this.width(c, this.F, a), this.width(c, this.F, b)) + 14, hgt = lh * (a && b ? 2 : 1) + 8; let x = m.x + 18, y = m.y + 16; if (x + w > this.w - 6) x = m.x - w - 14; if (y + hgt > this.hh - 6) y = m.y - hgt - 12;
    c.fillStyle = 'rgba(5,7,10,.86)'; c.fillRect(x, y, w, hgt); c.fillStyle = AMBER; c.fillRect(x, y, 2, hgt); let z = y + 4 + lh / 2; if (a) { this.text(c, a, x + 9, z, this.F, AMBER); z += lh; } if (b) this.text(c, b, x + 9, z, this.F, rgba(.9));
  }

  /** The line in the normal view while the autopilot flies. */
  autopilot(t) { if (t) text(this.auto, t); show(this.auto, !!t); }
}
