// Eingabe von MONDFLUT: Maus, Tastatur und Touch werden zu Mondposition, Aktion und Kommandos.

// Tastenbelegung der Werkzeuge in der Reihenfolge, in der das Spiel sie einführt.
const TOOL_KEYS = {
  Digit1: 'tool:tide', Numpad1: 'tool:tide',
  Digit2: 'tool:cloud', Numpad2: 'tool:cloud',
  Digit3: 'tool:frost', Numpad3: 'tool:frost',
};
const ONCE_KEYS = { Escape: 'pause', KeyP: 'pause', KeyR: 'restart', KeyM: 'mute' };
const SECONDARY_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyX'];
const CONTROLS = 'button, a[href], input, select, textarea, summary, [role="button"], [role="switch"]';

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// Auf Touch schwebt der Mond über dem Finger. Zum unteren Rand hin schrumpft der Versatz,
// damit auch dort jeder Punkt erreichbar bleibt.
function touchLift(y, height) {
  const lift = clamp(height * 0.08, 48, 72);
  return lift * clamp((height - y) / (lift * 2.5), 0, 1);
}

export function createInput(target) {
  const doc = target.ownerDocument;
  const win = doc.defaultView;
  const listeners = [];
  const keys = new Set();
  const touches = new Set(); // aktive Finger, die auf der Spielfläche begonnen haben
  let leader = null; // erster Finger: führt den Mond
  const mouse = { held: false, left: false, right: false, ctrl: false };
  const wheel = { sum: 0, last: -Infinity, fired: -Infinity, armed: true };

  const emit = (command) => listeners.forEach((fn) => fn(command));

  // Spielfläche: beide Canvas (egal welches oben liegt) und der nackte Seitenhintergrund.
  const isSurface = (el) => el === target || el === doc.body || el === doc.documentElement ||
    (el instanceof win.HTMLCanvasElement && !el.closest('#ui'));

  // 0 = nichts, 1 = erster Finger allein, 2 = zweiter Finger liegt zusätzlich auf.
  const fingers = () => (leader === null || !touches.size ? 0 : touches.size > 1 ? 2 : 1);

  const input = {
    px: 0,
    py: 0,
    seen: false,
    invert: false,
    get primary() {
      return mouse.left || keys.has('Space') || fingers() === (input.invert ? 2 : 1);
    },
    get secondary() {
      return mouse.right || SECONDARY_KEYS.some((k) => keys.has(k)) || fingers() === (input.invert ? 1 : 2);
    },
    onCommand(fn) {
      listeners.push(fn);
    },
    reset() {
      keys.clear();
      touches.clear();
      leader = null;
      mouse.held = mouse.left = mouse.right = mouse.ctrl = false;
    },
  };

  function place(e, lifted) {
    const rect = target.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    input.px = x;
    input.py = lifted ? y - touchLift(y, rect.height) : y;
    input.seen = true;
  }

  function readButtons(e) {
    const left = (e.buttons & 1) !== 0;
    mouse.left = left && !mouse.ctrl;
    mouse.right = (e.buttons & 2) !== 0 || (left && mouse.ctrl);
    if (!e.buttons) mouse.held = mouse.ctrl = false;
  }

  function capture(e) {
    try {
      e.target.setPointerCapture(e.pointerId);
    } catch {
      // ohne aktiven Zeiger (z. B. künstliche Ereignisse) nicht möglich
    }
  }

  function onPointerDown(e) {
    if (!isSurface(e.target)) return;
    e.preventDefault();
    // Fokus von HUD-Knöpfen nehmen, damit die Leertaste wieder dem Mond gehört.
    const focused = doc.activeElement;
    if (focused && focused !== doc.body && !focused.closest('[role="dialog"]')) focused.blur();
    capture(e);
    if (e.pointerType === 'mouse') {
      mouse.held = true;
      mouse.ctrl = e.ctrlKey; // Strg-Klick wirkt wie Rechtsklick
      readButtons(e);
      place(e, false);
    } else {
      // Auch wenn noch ein zweiter Finger liegt: ohne Anführer führt der neue den Mond.
      if (leader === null || !touches.size) {
        leader = e.pointerId;
        place(e, true);
      }
      touches.add(e.pointerId);
    }
  }

  function onPointerMove(e) {
    if (e.pointerType === 'mouse') {
      if (mouse.held) readButtons(e); // auch zweite Taste während des Haltens
      if (mouse.held || isSurface(e.target)) place(e, false);
    } else if (e.pointerId === leader) {
      place(e, true);
    }
  }

  function onPointerEnd(e) {
    if (e.pointerType === 'mouse') {
      if (e.type === 'pointercancel') mouse.held = mouse.left = mouse.right = mouse.ctrl = false;
      else if (mouse.held) readButtons(e);
    } else if (touches.delete(e.pointerId) && e.pointerId === leader) {
      leader = null;
    }
  }

  function onKeyDown(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return; // Browserkürzel nicht kapern
    const el = e.target instanceof win.Element ? e.target : null;
    if (el?.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (e.code === 'Space') {
      if (el?.closest(CONTROLS)) return; // Leertaste bedient den fokussierten Knopf
      e.preventDefault();
      keys.add('Space');
    } else if (SECONDARY_KEYS.includes(e.code)) {
      keys.add(e.code);
    } else if (!e.repeat) {
      const command = TOOL_KEYS[e.code] ?? ONCE_KEYS[e.code];
      if (command) emit(command);
    }
  }

  function onKeyUp(e) {
    keys.delete(e.code);
    if (e.key === 'Meta') keys.clear(); // macOS verschluckt keyup bei gehaltener Befehlstaste
  }

  // Ein Dreh am Rad (oder eine Wischgeste am Trackpad) wechselt genau einmal.
  function onWheel(e) {
    if (!isSurface(e.target)) return;
    e.preventDefault();
    if (e.ctrlKey) return; // Zoomgeste
    const now = e.timeStamp;
    if (now - wheel.last > 140) {
      wheel.sum = 0;
      wheel.armed = true;
    }
    wheel.last = now;
    const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    wheel.sum += delta * (e.deltaMode === 1 ? 40 : 1);
    if (Math.abs(wheel.sum) >= 12 && (wheel.armed || now - wheel.fired > 600)) {
      wheel.armed = false;
      wheel.fired = now;
      wheel.sum = 0;
      emit('next-tool');
    }
  }

  function onContextMenu(e) {
    if (isSurface(e.target) || e.target.closest?.('#ui')) e.preventDefault();
  }

  win.addEventListener('pointerdown', onPointerDown, { passive: false });
  win.addEventListener('pointermove', onPointerMove);
  win.addEventListener('pointerup', onPointerEnd);
  win.addEventListener('pointercancel', onPointerEnd);
  win.addEventListener('keydown', onKeyDown);
  win.addEventListener('keyup', onKeyUp);
  win.addEventListener('wheel', onWheel, { passive: false });
  win.addEventListener('contextmenu', onContextMenu);
  win.addEventListener('blur', () => input.reset());
  doc.addEventListener('visibilitychange', () => {
    if (doc.hidden) input.reset();
  });

  return input;
}
