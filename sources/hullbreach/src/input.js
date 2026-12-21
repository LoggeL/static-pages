/** Keyboard and mouse. Works with pointer lock and, where a frame forbids it, with a free cursor. */
export class Input {
  constructor(el) {
    this.el = el; this.keys = new Set(); this.pressed = []; this.dx = 0; this.dy = 0; this.wheel = 0; this.fire = false; this.zoom = false; this.active = false; this.locked = false; this.edge = [0, 0]; this.noLock = false; this.drag = false;
    addEventListener('keydown', (e) => { if (e.target?.matches?.('input,textarea,select')) return; if (this.active && ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyS', 'KeyW', 'KeyD', 'KeyF'].includes(e.code) && !e.metaKey && !e.ctrlKey) e.preventDefault(); if (!e.repeat) this.pressed.push(e.code); this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.fire = this.zoom = this.drag = false; });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => { if (this.active && !this.locked && !this.noLock) { this.lock(); } if (e.button === 0) { this.fire = true; this.drag = true; } if (e.button === 2) this.zoom = true; });
    addEventListener('pointerup', (e) => { if (e.button === 0) { this.fire = false; this.drag = false; } if (e.button === 2) this.zoom = false; });
    addEventListener('mousemove', (e) => {
      if (this.active || this.drag) { this.dx += Math.max(-150, Math.min(150, e.movementX || 0)); this.dy += Math.max(-150, Math.min(150, e.movementY || 0)); }
      if (this.noLock && this.active) { const x = e.clientX / innerWidth * 2 - 1, y = e.clientY / innerHeight * 2 - 1, k = (v) => Math.sign(v) * Math.max(0, Math.abs(v) - .72) / .28; this.edge = [k(x), k(y)]; }
    });
    el.addEventListener('wheel', (e) => { this.wheel += Math.sign(e.deltaY) * Math.min(3, Math.abs(e.deltaY) / 40); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked && this.active) this.onUnlock?.(); });
    
  }
  /** Browsers refuse for about a second after Esc, so only repeated refusals count as "not allowed here". */
  lock() {
    if (this.noLock || this.locked) return; if (!this.el.requestPointerLock) { this.noLock = true; return; }
    const no = () => { if (this.locked) return; const t = performance.now(); if (t - (this.failT || -1e9) > 700) { this.failT = t; this.fails = (this.fails || 0) + 1; } if (this.fails >= 4) this.noLock = true; };
    try { this.el.requestPointerLock()?.then?.(() => { this.fails = 0; }, no); } catch { no(); }
  }
  unlock() { if (this.locked) document.exitPointerLock?.(); }
  setActive(on) { this.active = on; this.fire = this.zoom = false; this.dx = this.dy = 0; this.pressed.length = 0; this.edge = [0, 0]; if (!on) { this.keys.clear(); this.unlock(); } }
  axis(neg, pos) { return (this.keys.has(pos) ? 1 : 0) - (this.keys.has(neg) ? 1 : 0); }
  has(k) { return this.keys.has(k); }
  take(dt) { const o = { dx: this.dx + this.edge[0] * dt * 900, dy: this.dy + this.edge[1] * dt * 700, wheel: this.wheel, pressed: this.pressed.splice(0) }; this.dx = this.dy = this.wheel = 0; return o; }
}
