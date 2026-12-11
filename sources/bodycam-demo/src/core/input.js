// Tastatur, Maus (Pointer Lock) und Touch auf ein gemeinsames Eingabemodell.
const KEYMAP = {
  KeyW: "forward", ArrowUp: "forward", KeyS: "back", ArrowDown: "back",
  KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  ShiftLeft: "sprint", ShiftRight: "sprint", KeyC: "crouch",
  KeyQ: "leanLeft", KeyE: "leanRight", KeyR: "reload", KeyT: "magCheck", KeyB: "fireMode",
  KeyG: "capture", KeyF: "interact", KeyL: "light", Digit1: "rifle", Digit2: "pistol", Space: "breath", KeyV: "swap",
};

export class Input {
  constructor(element) {
    this.element = element;
    this.held = new Set();
    this.pressed = new Set();
    this.released = new Set();
    this.lookX = 0; this.lookY = 0;
    this.moveX = 0; this.moveY = 0; // Analogstick (Touch)
    this.wheel = 0;
    this.locked = false;
    this.touch = matchMedia("(pointer: coarse)").matches;
    this.enabled = false;
    this.onLockChange = null;
    this.dragLook = false; // Ersatz, wenn Pointer Lock nicht verfügbar ist

    addEventListener("keydown", (e) => {
      const a = KEYMAP[e.code];
      if (!a || !this.enabled) return;
      e.preventDefault();
      if (!e.repeat) this.press(a);
    });
    addEventListener("keyup", (e) => {
      const a = KEYMAP[e.code];
      if (a) this.release(a);
    });
    addEventListener("blur", () => this.releaseAll());
    element.addEventListener("mousedown", (e) => {
      if (!this.enabled || this.touch) return;
      e.preventDefault();
      if (!this.locked && !this.dragLook) { this.requestLock(); return; }
      if (e.button === 0) this.press("fire");
      if (e.button === 2) this.press("ads");
      if (e.button === 1) this.press("light");
    });
    addEventListener("mouseup", (e) => {
      if (e.button === 0) this.release("fire");
      if (e.button === 2) this.release("ads");
      if (e.button === 1) this.release("light");
    });
    addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("mousemove", (e) => {
      if (!this.enabled) return;
      if (this.locked || (this.dragLook && e.buttons)) {
        // Ausreißer (Chrome-Sprünge beim Pointer Lock) verwerfen
        if (Math.abs(e.movementX) > 400 || Math.abs(e.movementY) > 400) return;
        this.lookX += e.movementX; this.lookY += e.movementY;
      }
    });
    addEventListener("wheel", (e) => { if (this.enabled) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    document.addEventListener("pointerlockchange", () => {
      this.locked = document.pointerLockElement === element;
      if (!this.locked) this.releaseAll();
      this.onLockChange?.(this.locked);
    });
  }

  async requestLock() {
    if (this.touch || !this.element.requestPointerLock) { this.dragLook = !this.touch; return; }
    try {
      await this.element.requestPointerLock({ unadjustedMovement: true });
    } catch {
      try { await this.element.requestPointerLock(); }
      catch { this.dragLook = true; }
    }
  }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock(); }

  press(a) { if (!this.held.has(a)) this.pressed.add(a); this.held.add(a); }
  release(a) { if (this.held.delete(a)) this.released.add(a); }
  releaseAll() {
    this.held.clear();
    this.endFrame();
    this.lookX = this.lookY = this.moveX = this.moveY = 0;
    this.resetTouch?.();
  }
  isDown(a) { return this.held.has(a); }
  wasPressed(a) { return this.pressed.has(a); }
  consumeLook() {
    const l = [this.lookX, this.lookY];
    this.lookX = this.lookY = 0;
    return l;
  }
  endFrame() { this.pressed.clear(); this.released.clear(); this.wheel = 0; }

  /** Bildschirmsteuerung für Touchgeräte. */
  bindTouch(root) {
    const stick = root.querySelector("[data-stick]");
    const knob = stick?.querySelector("i");
    let stickId = null, lookId = null, ox = 0, oy = 0, lx = 0, ly = 0;
    const contacts = new Map();
    const R = 56;
    const resetStick = () => {
      stickId = null;
      this.moveX = this.moveY = 0;
      this.release("sprint");
      knob.style.transform = "";
      stick.classList.remove("on");
    };
    this.resetTouch = () => {
      lookId = null;
      resetStick();
      stick.style.left = stick.style.top = "";
      for (const btn of root.querySelectorAll("[data-toggle]")) btn.classList.remove("on");
      // Touchgeräte fangen auch Pointer ohne explizites setPointerCapture ein.
      for (const [id, target] of contacts) {
        if (target.hasPointerCapture(id)) target.releasePointerCapture(id);
      }
      contacts.clear();
    };
    root.addEventListener("pointerdown", (e) => {
      if (!this.enabled) return;
      const btn = e.target.closest("button");
      if (btn && !btn.dataset.act) return; // Pause bleibt ein normaler Klick
      contacts.set(e.pointerId, btn ?? e.target);
      if (btn) {
        e.preventDefault();
        const act = btn.dataset.act;
        if (btn.dataset.toggle !== undefined) {
          if (this.held.has(act)) this.release(act); else this.press(act);
          btn.classList.toggle("on", this.held.has(act));
        } else {
          this.press(act);
          btn.setPointerCapture(e.pointerId);
        }
        return;
      }
      if (e.clientX < innerWidth * 0.4 && stickId === null) {
        stickId = e.pointerId; ox = e.clientX; oy = e.clientY;
        stick.style.left = `${ox}px`; stick.style.top = `${oy}px`; stick.classList.add("on");
      } else if (lookId === null) {
        lookId = e.pointerId; lx = e.clientX; ly = e.clientY;
      }
    });
    addEventListener("pointermove", (e) => {
      if (!this.enabled) return;
      if (e.pointerId === stickId) {
        let dx = e.clientX - ox, dy = e.clientY - oy;
        const d = Math.hypot(dx, dy);
        if (d > R) { dx *= R / d; dy *= R / d; }
        this.moveX = dx / R; this.moveY = -dy / R;
        knob.style.transform = `translate(${dx}px,${dy}px)`;
        if (d > R * 1.6) this.press("sprint"); else this.release("sprint");
      } else if (e.pointerId === lookId) {
        this.lookX += (e.clientX - lx) * 2.2; this.lookY += (e.clientY - ly) * 2.2;
        lx = e.clientX; ly = e.clientY;
      }
    });
    const end = (e) => {
      const target = contacts.get(e.pointerId);
      if (!target || (e.type === "lostpointercapture" && e.target !== target)) return;
      contacts.delete(e.pointerId);
      const { act, toggle } = target.dataset;
      if (act && toggle === undefined && ![...contacts.values()].includes(target)) this.release(act);
      if (e.pointerId === stickId) resetStick();
      if (e.pointerId === lookId) lookId = null;
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    addEventListener("lostpointercapture", end);
  }
}
