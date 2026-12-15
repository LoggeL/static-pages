// Zeigergesten: Drehen/Zoomen macht OrbitControls, hier werden nur echte Antipper gemeldet.
export function attachInput(canvas, { hooks, onDown }, signal) {
  const opts = { signal };
  const pointers = new Map();
  let multi = false;
  let lastClick = { t: 0, x: 0, y: 0 };
  canvas.addEventListener('pointerdown', (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now(), button: e.button });
    if (pointers.size > 1) multi = true;
    onDown();
  }, opts);
  const end = (e, cancelled) => {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    const wasMulti = multi;
    if (pointers.size === 0) multi = false;
    if (!p || cancelled || wasMulti || p.button !== 0) return;
    const now = performance.now();
    const moved = Math.hypot(e.clientX - p.x, e.clientY - p.y);
    const touch = e.pointerType !== 'mouse';
    // Finger zittern stärker und tippen langsamer als eine Maus
    if (moved > (touch ? 12 : 6) || now - p.t > (touch ? 1500 : 700)) return;
    // Der zweite Klick eines Doppelklicks setzt keinen weiteren Punkt
    const dbl = now - lastClick.t < 400 && Math.hypot(e.clientX - lastClick.x, e.clientY - lastClick.y) < 8;
    lastClick = { t: now, x: e.clientX, y: e.clientY };
    if (!dbl) hooks.onTap?.(e.clientX, e.clientY, touch, e.altKey);
  };
  canvas.addEventListener('pointerup', (e) => end(e, false), opts);
  canvas.addEventListener('pointercancel', (e) => end(e, true), opts);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault(), opts);
  canvas.addEventListener('dblclick', (e) => hooks.onDouble?.(e.clientX, e.clientY), opts);
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || e.buttons) return;
    hooks.onHover?.(e.clientX, e.clientY, e.altKey);
  }, opts);
  canvas.addEventListener('pointerleave', () => hooks.onLeave?.(), opts);
}
