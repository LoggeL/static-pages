/* Pointer-based drag and drop plus resize handles. Works with mouse and touch;
   everything here also has a button or keyboard path in editor.js. */
import { S } from '../js/core.js';
import * as M from './model.js';

export function initDnd(app) {
  let pend = null, drag = null, size = null, swallow = false;

  const clearPend = () => { if (pend?.timer) clearTimeout(pend.timer); pend = null; };

  /** spec: { kind: 'move', id } or { kind: 'new', type }; hold: touch needs a long press */
  function down(e, spec, { hold = false } = {}) {
    if (e.button > 0 || drag || size) return;
    clearPend();
    const touch = e.pointerType === 'touch';
    pend = { spec, x: e.clientX, y: e.clientY, pid: e.pointerId, hold: touch && hold, timer: null };
    if (pend.hold) pend.timer = setTimeout(() => { if (pend) start(pend.x, pend.y); }, 380);
  }

  function start(x, y) {
    const { spec } = pend;
    clearPend();
    const info = app.dragStart(spec);
    if (!info) return;
    const ghost = document.createElement('div');
    ghost.className = 'ed-ghost sboard';
    ghost.dataset.theme = app.theme();
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.style.width = info.width + 'px';
    ghost.append(info.node);
    document.body.append(ghost);
    const gx = Math.min(info.width - 12, Math.max(12, x - info.rect.left)), gy = Math.min(info.rect.height - 8, Math.max(8, y - info.rect.top));
    drag = { ...info, ghost, x, y, ox: gx, oy: gy, cx: info.rect.left, cy: info.rect.top, rot: 0, key: '', target: null };
    ghost.style.transformOrigin = `${gx}px ${gy}px`;
    place(0);
    document.body.classList.add('is-dragging');
    getSelection()?.removeAllRanges();
    if (spec.kind === 'move') app.dragPreview(drag, { keep: true });
    update();
  }

  function place(dt) {
    const tx = drag.x - drag.ox, ty = drag.y - drag.oy, vx = tx - drag.cx;
    if (S.reduce || !dt) { drag.cx = tx; drag.cy = ty; drag.rot = 0; } else {
      drag.cx = S.damp(drag.cx, tx, 26, dt); drag.cy = S.damp(drag.cy, ty, 26, dt);
      drag.rot = S.damp(drag.rot, S.clamp(vx * .09, -7, 7), 12, dt);
    }
    /* shrinks toward the grab point: a little on phones, a lot over the trash or a tab */
    const small = drag.target?.trash || drag.target?.tab !== undefined;
    const size = small ? .4 : innerWidth < 700 ? .8 : 1.03;
    drag.size = S.reduce || !dt || !drag.size ? size : S.damp(drag.size, size, 18, dt);
    drag.ghost.style.transformOrigin = `${drag.ox}px ${drag.oy}px`;
    drag.ghost.style.opacity = small ? '.72' : '';
    drag.ghost.style.transform = `translate3d(${drag.cx}px,${drag.cy}px,0) rotate(${drag.rot.toFixed(2)}deg) scale(${drag.size.toFixed(3)})`;
  }

  /* where would the block land? Rows that only hold the dragged block do not count. */
  function hit(x, y) {
    const el = document.elementFromPoint(x, y);
    const tab = el?.closest('[data-tabdrop]');
    if (tab) return { tab: +tab.dataset.tabdrop };
    if (el?.closest('[data-trash]')) return { trash: true };
    const area = app.dropArea();
    if (!el || el.closest('.ed-dock, .ed-bar, .ed-sheet') || x < area.left || x > area.right || y < area.top || y > area.bottom) return { none: true };
    const rowsEl = app.rowsEl, base = rowsEl.getBoundingClientRect();
    const id = drag.block.id;
    const ph = rowsEl.querySelector('.ed-slot.ph');
    if (ph) {
      /* over the placeholder itself nothing changes; in a stacked layout that is
         the block's own box, not the whole row (layout offsets ignore FLIP) */
      const row = ph.parentElement, r = row.getBoundingClientRect(), stack = app.isStack();
      const l = base.left + ph.offsetLeft, t = stack ? r.top + ph.offsetTop - row.offsetTop : r.top;
      if (x >= l && x <= l + ph.offsetWidth && y >= t && y <= t + (stack ? ph.offsetHeight : r.height)) return null;
    }
    let k = 0;
    for (const row of rowsEl.querySelectorAll(':scope > .ed-row')) {
      const slots = [...row.children].filter(s => s.dataset.id !== id);
      if (!slots.length) continue;
      const r = row.getBoundingClientRect();
      const stack = app.isStack();
      const edge = S.clamp(r.height * .22, 14, 38);
      if (y < r.top + edge) return { row: k };
      if (y <= r.bottom - edge) {
        /* stacked: join a shared row, or go back into the row the block came from */
        const home = drag.original.some(o => o.some(b => b.id === id) && o.some(b => b.id === slots[0].dataset.id));
        if (M.canJoin(drag.base[k], drag.block) && (!stack || slots.length > 1 || home)) {
          const col = slots.filter(s => {
            const b = s.getBoundingClientRect();
            return stack ? b.top + b.height / 2 < y : base.left + s.offsetLeft + s.offsetWidth / 2 < x;
          }).length;
          return { join: k, col };
        }
        return { row: y < r.top + r.height / 2 ? k : k + 1 };
      }
      if (y <= r.bottom) return { row: k + 1 };
      k++;
    }
    return { row: k };
  }

  function update() {
    if (!drag) return;
    const t = hit(drag.x, drag.y);
    if (!t) return;
    const key = JSON.stringify(t);
    if (key === drag.key) return;
    const now = performance.now();
    if (now - (drag.changed || 0) < 90) return;       // let a reflow settle
    drag.key = key; drag.target = t; drag.changed = now;
    app.dragPreview(drag);
  }

  function finish(commit) {
    const d = drag; drag = null;
    document.body.classList.remove('is-dragging');
    const t = commit ? d.target : { none: true };
    const landing = app.dragEnd(d, t || { none: true });
    const g = d.ghost;
    if (S.reduce || !landing) {
      if (S.reduce) return g.remove();
      g.animate([{ opacity: 1 }, { opacity: 0, transform: g.style.transform + ' scale(.5)' }], { duration: 220, easing: 'ease-in' }).onfinish = () => g.remove();
      return;
    }
    const r = landing.getBoundingClientRect();
    landing.style.visibility = 'hidden';
    const a = g.animate([{ transform: g.style.transform, width: g.style.width }, { transform: `translate3d(${r.left}px,${r.top}px,0) rotate(0deg) scale(1)`, width: r.width + 'px' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1.15)', fill: 'forwards' });
    const done = () => { landing.style.visibility = ''; g.remove(); app.landed(landing); };
    a.onfinish = done; a.oncancel = done;
  }

  /* ---------- resize ---------- */
  function resizeDown(e, id, axis, side) {
    if (e.button > 0) return;
    e.preventDefault(); e.stopPropagation();
    const info = app.resizeStart(id);
    if (!info) return;
    size = { ...info, id, axis, side, pid: e.pointerId, last: null };
    document.body.classList.add('is-resizing', 'is-resizing-' + axis);
  }
  function resizeMove(e) {
    if (axisW()) {
      const r = app.rowsEl.getBoundingClientRect(), col = (size.row.width + 10) / 12;
      const slot = app.slot(size.id);
      const left = r.left + slot.offsetLeft;
      const raw = size.side === 'right' ? (e.clientX - left) / col : (left + slot.offsetWidth - e.clientX) / col;
      const best = size.spans.reduce((a, b) => (Math.abs(b - raw) < Math.abs(a - raw) ? b : a));
      if (best !== size.last) { size.last = best; app.resizePreview(size.id, 'w', best); }
    } else {
      const top = app.slot(size.id).getBoundingClientRect().top;
      const h = e.clientY - top;
      const v = h < 205 ? 'short' : h < 305 ? 'medium' : h < 440 ? 'tall' : 'none';
      if (v !== size.last) { size.last = v; app.resizePreview(size.id, 'h', v); }
    }
  }
  const axisW = () => size.axis === 'w';
  function resizeEnd(commit) {
    size = null;
    document.body.classList.remove('is-resizing', 'is-resizing-w', 'is-resizing-h');
    app.resizeEnd(commit);
  }

  /* ---------- window listeners ---------- */
  addEventListener('pointermove', e => {
    if (pend && e.pointerId === pend.pid) {
      const d = Math.hypot(e.clientX - pend.x, e.clientY - pend.y);
      if (pend.hold) { if (d > 10) clearPend(); } else if (d > 6) start(e.clientX, e.clientY);
    }
    if (drag) { drag.x = e.clientX; drag.y = e.clientY; update(); }
    if (size) resizeMove(e);
  }, { passive: true });
  addEventListener('pointerup', () => {
    clearPend();
    if (drag) { swallow = true; drag.changed = 0; update(); finish(true); setTimeout(() => swallow = false, 60); }
    /* the handle stays in the page while held, so its release would count as a click beside it */
    if (size) { swallow = true; resizeEnd(true); setTimeout(() => swallow = false, 60); }
  });
  addEventListener('pointercancel', () => { clearPend(); if (drag) finish(false); if (size) resizeEnd(false); });
  addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
  addEventListener('contextmenu', e => { if (drag || pend?.hold) e.preventDefault(); });
  /* block touch scrolling only while something is actually being dragged */
  document.addEventListener('touchmove', e => { if (drag || size) e.preventDefault(); }, { passive: false });

  S.onFrame((t, dt) => {
    if (!drag) return;
    place(dt);
    const sc = app.scroller(), area = app.dropArea(), m = 64;
    const up = area.top + m - drag.y, down = drag.y - (area.bottom - m);
    /* holding over the trash or a tab must not scroll the board underneath it */
    const aiming = document.elementFromPoint(drag.x, drag.y)?.closest('[data-trash], [data-tabdrop]');
    const v = aiming ? 0 : up > 0 ? -Math.min(1, up / m) : down > 0 ? Math.min(1, down / m) : 0;
    if (v && drag.x > area.left && drag.x < area.right) { const before = sc.scrollTop; sc.scrollBy({ top: v * 900 * dt, behavior: 'instant' }); if (sc.scrollTop !== before) update(); }
    else if (drag.target === null || performance.now() - (drag.changed || 0) > 90) update();
  });

  return {
    down, resizeDown,
    get active() { return !!drag || !!size; },
    cancel() {
      clearPend();
      if (!drag && !size) return;
      /* the button is still down: its release must not count as a click */
      swallow = true;
      addEventListener('pointerup', () => setTimeout(() => { swallow = false; }, 60), { once: true });
      if (drag) finish(false);
      if (size) resizeEnd(false);
    },
  };
}
