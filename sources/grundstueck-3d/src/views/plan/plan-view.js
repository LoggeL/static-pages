// 2D-Planansicht (SVG, ohne three.js): Lageplan und Grundrisse, Kamera und Gesten.
// Plankoordinaten (a rechts, b unten, Meter): im Lageplan die Welt (x, z), im Grundriss das Hauslokal
// (X, Z) – so liegt die Dautengasse dort wie in den Plänen links. Im Hochformat (Telefon) steht der
// Grundriss um 90° gedreht: die 11 m laufen nach oben, die Dautengasse liegt unten.
// Während einer Geste wird nur das fertige SVG per CSS verschoben; neu gerastert wird danach.
import './plan.css';
import { siteMarkup, siteTop, siteAnno, northArrow } from './site-art.js';

const TAN30 = Math.tan(Math.PI / 6);
const LAYERS = { bounds: true, buildings: true, sewer: true, baugrenze: true, house: true, water: false, power: false,
  vegetation: true, furniture: true, labels: true, dimensions: true, aerial: false };
const floorOf = (level) => (level === 'cutaway' ? 'eg' : level);

export async function createPlanView({ host, cfg, base, ground, hooks = {}, stats, state = {}, placement = null, initial = null }) {
  const el = document.createElement('div');
  el.className = 'pl-view';
  el.innerHTML = '<svg class="pl-svg" role="img" aria-label="Lageplan und Grundrisse"><g class="pl-world"></g><g class="pl-anno"></g></svg><div class="pl-north"></div>';
  host.prepend(el);
  const [svg, north] = el.children;
  const [world, anno] = svg.children;

  let level = floorOf(state.level || 'full');
  let layers = { ...LAYERS, ...state.layers };
  let scope = state.scope || 'site';
  let corridor = state.corridor ?? cfg.sewer.corridor_m;
  let floorMod = null, roofMod = null, groundModel = null, obstacles = [];
  let w = 0, h = 0, raf = 0, dirty = true, overlayDirty = true, suspended = false, moved = false;
  let cam = { a: 2, b: -4, mpp: 0.06 }, drawn = null, drawnAt = 0, pending = null, gesture = false, tween = null, inertia = null;

  const isFloor = () => level !== 'full';
  // Plan ↔ Welt: im Grundriss die Drehung des Hauses (placement.transform), hochkant noch um 90°
  const frame = () => (isFloor() ? placement?.transform : null);
  let rot = false;
  const turn = (X, Z) => (rot ? [Z, -X] : [X, Z]);
  const toPlan = (x, z) => (frame() ? turn(...frame().toLocalXZ(x, z)) : [x, z]);
  const toWorld = (a, b) => (frame() ? frame().toWorldXZ(rot ? -b : a, rot ? a : b) : [a, b]);
  // Das Fenster entscheidet, nicht die Zeichenfläche: eine aufgeklappte Seitenleiste dreht nichts um
  function orient() {
    const next = isFloor() && window.innerHeight > window.innerWidth * 1.15;
    if (next === rot) return;
    const mid = drawn && frame() ? toWorld(cam.a, cam.b) : null;
    rot = next;
    if (mid) [cam.a, cam.b] = toPlan(...mid);
    drawn = null;
    dirty = true; overlayDirty = true;
  }
  const screen = (a, b) => [w / 2 + (a - cam.a) / cam.mpp, h / 2 + (b - cam.b) / cam.mpp];
  const planAt = (clientX, clientY) => {
    const r = el.getBoundingClientRect();
    return [cam.a + (clientX - r.left - w / 2) * cam.mpp, cam.b + (clientY - r.top - h / 2) * cam.mpp];
  };

  const groundP = Promise.resolve(ground).then((g) => { groundModel = g; invalidate(); return g; });
  groundP.catch(() => {}); // Fehler zeigt die App; pickAt und Profil reichen ihn weiter

  // Grundriss- und Hauszeichnung erst bei Bedarf laden (Start-Chunk klein halten)
  async function load() {
    if (isFloor()) floorMod ??= await import('./floor-art.js');
    else if (placement) roofMod ??= await import('./roof-art.js');
  }
  function reload() {
    load().then(invalidate, (err) => { console.error(err); hooks.toast?.(`Plan konnte nicht geladen werden: ${err.message}`, 5000, true); });
  }

  // ---------------------------------------------------------------- Zeichnen
  function ctx() {
    return { cfg, base, layers, scope, corridor, placement, ground: groundModel, level, cam, w, h, toPlan, rot,
      // Grundriss-Beschriftungen rechnen im Hauslokal, gedreht wie die Zeichnung
      screen: rot ? (X, Z) => screen(Z, -X) : screen,
      dpr: Math.min(window.devicePixelRatio || 1, 2) };
  }
  function draw() {
    const c = ctx();
    const m = Math.round(0.2 * Math.max(w, h));
    svg.setAttribute('viewBox', `${-m} ${-m} ${w + 2 * m} ${h + 2 * m}`);
    svg.style.cssText = `left:${-m}px;top:${-m}px;width:${w + 2 * m}px;height:${h + 2 * m}px`;
    const floor = isFloor();
    const key = `${level}|${rot}|${scope}|${corridor}|${!!placement}|${!!groundModel}|${!!floorMod}|${!!roofMod}|${JSON.stringify(layers)}|${layers.aerial ? `${cam.a},${cam.b},${cam.mpp}` : ''}`;
    if (key !== world.dataset.key) {
      world.dataset.key = key;
      if (floor) world.innerHTML = floorMod && placement ? `${siteMarkup(c, true)}<g transform="${rot ? 'rotate(-90)' : ''}">${floorMod.floorMarkup(c)}</g>` : '';
      else world.innerHTML = siteMarkup(c, false) + (roofMod && placement && layers.house ? roofMod.roofMarkup(c) : '') + siteTop(c);
    }
    const f = frame();
    // Gelände und Umgebung liegen in Weltkoordinaten; im Grundriss dreht dieselbe Matrix sie ins Hauslokal
    const site = world.querySelector('.pl-site');
    if (site) site.setAttribute('transform', f ? `${rot ? 'rotate(-90) ' : ''}matrix(${f.cos} ${f.sin} ${-f.sin} ${f.cos} ${-(f.cos * f.cx - f.sin * f.cz)} ${-(f.sin * f.cx + f.cos * f.cz)})` : '');
    world.setAttribute('transform', `matrix(${1 / cam.mpp} 0 0 ${1 / cam.mpp} ${w / 2 - cam.a / cam.mpp} ${h / 2 - cam.b / cam.mpp})`);
    el.classList.toggle('far', cam.mpp > (floor ? 0.035 : 0.09));
    el.classList.toggle('floor', floor);
    el.classList.toggle('aerial', !floor && layers.aerial);
    const a = !floor ? siteAnno(c, roofMod) : floorMod && placement ? floorMod.floorAnno(c) : { svg: '', boxes: [] };
    anno.innerHTML = a.svg;
    const pad = fitPad();
    north.style.cssText = `top:${pad.top}px;right:${pad.right}px`;
    north.innerHTML = northArrow(rot && f ? { sin: -f.cos, cos: f.sin } : f);
    obstacles = [...a.boxes, [w - pad.right - 40, pad.top, 40, 52]];
    drawn = { ...cam };
    drawnAt = performance.now();
    dirty = false;
    svg.style.transform = '';
  }
  // Fertiges SVG auf den aktuellen Ausschnitt schieben (nur Compositor)
  function shift() {
    const m = -parseFloat(svg.style.left);
    const s = drawn.mpp / cam.mpp;
    const tx = (w / 2 + m) * (1 - s) + (drawn.a - cam.a) / cam.mpp;
    const ty = (h / 2 + m) * (1 - s) + (drawn.b - cam.b) / cam.mpp;
    svg.style.transform = `matrix(${s},0,0,${s},${tx},${ty})`;
    return s < 0.6 || s > 1.7 || Math.abs(tx - (w / 2 + m) * (1 - s)) > m || Math.abs(ty - (h / 2 + m) * (1 - s)) > m;
  }
  function schedule() {
    if (!raf && !suspended && w && h) raf = requestAnimationFrame(tick);
  }
  function invalidate() { dirty = true; overlayDirty = true; applyFit(); schedule(); }
  function tick(now) {
    raf = 0;
    if (stats) stats.frames2d = (stats.frames2d || 0) + 1;
    if (tween) {
      const u = Math.min(1, (now - tween.t0) / tween.ms), s = u * u * (3 - 2 * u), { a, b } = tween;
      cam = { a: a.a + (b.a - a.a) * s, b: a.b + (b.b - a.b) * s, mpp: a.mpp * (b.mpp / a.mpp) ** s };
      if (u >= 1) tween = null;
      overlayDirty = true;
    }
    if (inertia) {
      const dt = Math.min(50, Math.max(0, now - inertia.t));
      inertia.t = now;
      cam = clamp({ ...cam, a: cam.a - inertia.vx * dt * cam.mpp, b: cam.b - inertia.vy * dt * cam.mpp });
      const k = Math.exp(-dt / 190);
      inertia.vx *= k; inertia.vy *= k;
      if (Math.hypot(inertia.vx, inertia.vy) < 0.02) inertia = null;
      overlayDirty = true;
    }
    const moving = gesture || tween || inertia;
    const changed = !drawn || drawn.a !== cam.a || drawn.b !== cam.b || drawn.mpp !== cam.mpp;
    if (moving && drawn && !dirty) {
      if (changed && shift() && now - drawnAt > 250) draw();
    } else if (dirty || changed) {
      draw();
      hooks.onViewChange?.();
    }
    svg.style.willChange = moving ? 'transform' : '';
    if (overlayDirty) { overlayDirty = false; hooks.onFrame?.(); }
    if (tween || inertia) schedule();
  }

  // ---------------------------------------------------------------- Kamera
  function fitPad() {
    return { top: 16, bottom: 16, left: 16, right: 16, ...hooks.fitPad?.() };
  }
  function bounds() {
    if (isFloor()) return rot ? [-8, 8, -10, 10] : [-10, 10, -8, 8];
    return cfg.map.extent;
  }
  function limits() {
    const [x0, x1, z0, z1] = bounds();
    return [cfg.map.min_mpp, Math.max(x1 - x0, z1 - z0) * (isFloor() ? 2.5 : 1.2) / Math.max(1, Math.min(w, h))];
  }
  function clamp(c) {
    const [lo, hi] = limits(), [x0, x1, z0, z1] = bounds();
    return { a: Math.min(x1, Math.max(x0, c.a)), b: Math.min(z1, Math.max(z0, c.b)), mpp: Math.min(hi, Math.max(lo, c.mpp)) };
  }
  // Rechteck [a0, a1, b0, b1] (Meter) plus px-Ränder in den freien Bereich einpassen
  function fit([a0, a1, b0, b1], px = [0, 0, 0, 0]) {
    const p = fitPad();
    const left = p.left + px[0], right = p.right + px[1], top = p.top + px[2], bottom = p.bottom + px[3];
    const mpp = Math.max((a1 - a0) / Math.max(60, w - left - right), (b1 - b0) / Math.max(60, h - top - bottom));
    return clamp({ a: (a0 + a1) / 2 - ((left - right) / 2) * mpp, b: (b0 + b1) / 2 - ((top - bottom) / 2) * mpp, mpp });
  }
  function homeCam() {
    if (isFloor()) {
      if (!floorMod) return null;
      if (!rot) return fit(floorMod.extent(level), floorMod.margins(w));
      // gedreht; am Telefon darf die Hoftreppe unter die Zoomknöpfe ragen
      const [x0, x1, z0, z1] = floorMod.extent(level, w < 600);
      return fit([z0, z1, -x1, -x0], floorMod.margins(w, true));
    }
    if (scope === 'house' && placement) return fit(boxOf(placement.cornersXZ.map(([x, z]) => toPlan(x, z)), 4));
    const find = (n) => cfg.boundaries.find((b) => b.name === `Flurstück ${n}`);
    const p214 = find(214)?.corners, p213 = find(213)?.corners, c215 = find(215)?.center;
    if (!p214 || !p213 || !c215) { const [x0, x1, z0, z1] = cfg.map.start; return fit([x0, x1, z0, z1]); }
    const xs = [...p214, ...p213].map((p) => p[0]), zs = p214.map((p) => p[2]);
    return fit([Math.min(...xs) - 3, Math.max(...xs) + 2, c215[2] + 2, Math.max(...zs) + 5]);
  }
  function boxOf(points, pad) {
    const a = points.map((p) => p[0]), b = points.map((p) => p[1]);
    const r = pad ?? Math.max(1.5, 0.3 * Math.max(Math.max(...a) - Math.min(...a), Math.max(...b) - Math.min(...b)));
    return [Math.min(...a) - r, Math.max(...a) + r, Math.min(...b) - r, Math.max(...b) + r];
  }
  // Wunsch-Ausschnitt anwenden, sobald Größe und Zeichnung da sind
  function applyFit() {
    if (!w || !h) return;
    orient();
    if (pending) {
      const c = pending();
      if (c) { cam = c; pending = null; overlayDirty = true; dirty = true; }
    } else if (!moved) {
      const c = homeCam();
      if (c) cam = c;
    }
  }
  function go(target, ms = 320) {
    inertia = null;
    if (!w || !h || !drawn) { pending = () => target(); schedule(); return; }
    const c = target();
    if (!c) { pending = () => target(); return; }
    tween = { t0: performance.now(), ms, a: { ...cam }, b: c };
    schedule();
  }
  function zoomed(c, f, sx, sy) {
    const a = c.a + (sx - w / 2) * c.mpp, b = c.b + (sy - h / 2) * c.mpp;
    const [lo, hi] = limits();
    const mpp = Math.min(hi, Math.max(lo, c.mpp / f));
    return clamp({ a: a - (sx - w / 2) * mpp, b: b - (sy - h / 2) * mpp, mpp });
  }
  function zoomBy(f) { moved = true; go(() => zoomed(tween?.b || cam, f, w / 2, h / 2), 200); }
  function panBy(fx, fy) {
    moved = true;
    go(() => clamp({ ...cam, a: cam.a + fx * w * cam.mpp, b: cam.b + fy * w * cam.mpp }), 200);
  }
  function home() { moved = false; go(homeCam); }

  // ---------------------------------------------------------------- Gesten
  const pointers = new Map();
  let ac = null, vel = [], pinch = null, multi = false, lastTap = { t: 0, x: 0, y: 0 }, idle = 0, wheelTimer = 0;
  function startGesture() {
    if (!gesture) { gesture = true; moved = true; tween = null; inertia = null; }
  }
  function endGesture() { gesture = false; clearTimeout(idle); schedule(); }
  function onMove(e) {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse' && !e.buttons) hooks.onHover?.(e.clientX, e.clientY, e.altKey);
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    p.moved = Math.max(p.moved, Math.hypot(e.clientX - p.x0, e.clientY - p.y0));
    if (!gesture && pointers.size === 1 && p.moved < (p.type === 'mouse' ? 3 : 6)) return;
    startGesture();
    if (pointers.size >= 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const r = el.getBoundingClientRect();
      const c = zoomed(pinch.cam, Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(1, pinch.d), pinch.x - r.left, pinch.y - r.top);
      cam = clamp({ a: c.a - ((a.x + b.x) / 2 - pinch.x) * c.mpp, b: c.b - ((a.y + b.y) / 2 - pinch.y) * c.mpp, mpp: c.mpp });
    } else if (!multi) {
      cam = clamp({ ...cam, a: cam.a - dx * cam.mpp, b: cam.b - dy * cam.mpp });
      const now = performance.now();
      vel.push([now, dx, dy]);
      while (vel.length && now - vel[0][0] > 80) vel.shift();
    }
    overlayDirty = true;
    // Finger ruht: scharf nachzeichnen
    clearTimeout(idle);
    idle = setTimeout(() => { if (gesture) { dirty = true; schedule(); } }, 260);
    schedule();
  }
  function onDown(e) {
    if (e.button > 1) return;
    el.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), button: e.button, type: e.pointerType, moved: 0 });
    tween = null; inertia = null; vel = [];
    if (pointers.size === 2) {
      multi = true;
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, cam: { ...cam } };
    }
  }
  function onUp(e) {
    const p = pointers.get(e.pointerId);
    pointers.delete(e.pointerId);
    if (!p) return;
    const wasMulti = multi, cancelled = e.type === 'pointercancel', now = performance.now();
    if (!pointers.size) multi = false;
    if (pointers.size < 2) pinch = null;
    if (gesture) {
      if (pointers.size) return;
      const v = vel.filter((s) => now - s[0] < 80);
      if (!wasMulti && !cancelled && v.length >= 2) {
        const dt = Math.max(16, now - v[0][0]);
        const vx = v.reduce((s, x) => s + x[1], 0) / dt, vy = v.reduce((s, x) => s + x[2], 0) / dt;
        if (Math.hypot(vx, vy) > 0.3) inertia = { vx, vy, t: now };
      }
      endGesture();
      return;
    }
    const touch = p.type !== 'mouse';
    if (cancelled || wasMulti || p.button !== 0 || p.moved > (touch ? 12 : 6) || now - p.t > (touch ? 1500 : 700)) return;
    const dbl = now - lastTap.t < 400 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < (touch ? 30 : 8);
    lastTap = { t: dbl ? 0 : now, x: e.clientX, y: e.clientY };
    if (dbl) hooks.onDouble?.(e.clientX, e.clientY);
    else hooks.onTap?.(e.clientX, e.clientY, touch, e.altKey);
  }
  function onWheel(e) {
    e.preventDefault();
    const k = (e.ctrlKey ? 0.01 : 0.0015) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? h : 1);
    const r = el.getBoundingClientRect();
    startGesture();
    cam = zoomed(cam, Math.exp(-e.deltaY * k), e.clientX - r.left, e.clientY - r.top);
    overlayDirty = true;
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(() => { if (!pointers.size) endGesture(); }, 160);
    schedule();
  }
  function attach() {
    ac?.abort();
    ac = new AbortController();
    const o = { signal: ac.signal };
    el.addEventListener('pointerdown', onDown, o);
    el.addEventListener('pointermove', onMove, o);
    el.addEventListener('pointerup', onUp, o);
    el.addEventListener('pointercancel', onUp, o);
    el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size) hooks.onLeave?.(); }, o);
    el.addEventListener('wheel', onWheel, { ...o, passive: false });
    el.addEventListener('contextmenu', (e) => e.preventDefault(), o);
  }
  function detach() {
    ac?.abort();
    cancelAnimationFrame(raf); raf = 0;
    clearTimeout(idle); clearTimeout(wheelTimer);
    pointers.clear(); gesture = false; multi = false; pinch = null; tween = null; inertia = null;
  }

  function resize() {
    const nw = el.clientWidth, nh = el.clientHeight;
    if (!nw || !nh || (nw === w && nh === h)) return;
    w = nw; h = nh;
    Object.assign(proj, { w, h, margin: 0.5 * Math.max(w, h) });
    hooks.onResize?.(w, h);
    applyFit();
    cam = clamp(cam);
    dirty = true; overlayDirty = true;
    schedule();
  }

  const proj = {
    w: 1, h: 1, near: 0, margin: 0, topDown: true,
    // Kennzeichen für das Overlay: das Haus beschriftet der Plan selbst; im Grundriss keine Lageplan-Labels
    houseDrawn: true,
    get floorPlan() { return isFloor(); },
    obstacles: () => obstacles,
    toClip(p, out = [0, 0, 0, 1]) {
      const [a, b] = toPlan(p[0], p[2]);
      out[0] = (a - cam.a) / (cam.mpp * w / 2);
      out[1] = -(b - cam.b) / (cam.mpp * h / 2);
      out[2] = 0; out[3] = 1;
      return out;
    },
    // entspricht dem Kameraabstand einer 60°-Perspektive (Schwellen der Labels)
    labelDist: () => (cam.mpp * h) / (2 * TAN30),
  };
  const sampler = {
    kind: 'ground',
    title: 'Geländeprofil (Bodenmodell, 0,5-m-Raster)',
    sampleMany: async (pts) => {
      const g = await groundP;
      return pts.map(([x, z]) => { const r = g.sample(x, z); return r.error ? null : r; });
    },
  };

  const ro = new ResizeObserver(resize);

  const view = {
    kind: 'plan', el, overlayLines: false, proj,
    get sampler() { return isFloor() ? null : sampler; },
    async pickAt(clientX, clientY) {
      const [a, b] = planAt(clientX, clientY);
      const [x, z] = toWorld(a, b);
      if (isFloor() && placement && floorMod) return { point: [x, placement.terrain.okffEgY + floorMod.yFloor(level), z], src: 'h' };
      // „Nur Haus“ kennt kein Gelände: waagerecht auf Höhe des Erdgeschosses messen, als Maß am Haus
      if (scope === 'house' && placement) return { point: [x, placement.terrain.okffEgY, z], src: 'h' };
      const g = await groundP;
      const r = g.sample(x, z);
      if (r.error) return { error: 'Hier gibt es keine Bodenhöhe – auf einen Planpunkt einrasten oder innerhalb der Karte messen.', hint: true };
      return { point: [x, r.y, z], src: r.q === 2 ? 'g' : 'e', q: r.q };
    },
    doubleAt(clientX, clientY) {
      const r = el.getBoundingClientRect();
      moved = true;
      go(() => zoomed(cam, 2, clientX - r.left, clientY - r.top), 220);
    },
    metersPerPixel: () => cam.mpp,
    home, topView: home,
    zoomBy, panBy,
    rotateBy() {},
    setViewpoint(name) { if (name === 'air') home(); else view.focusHouse(); },
    focusOn(points) {
      moved = true;
      go(() => fit(boxOf(points.map((p) => toPlan(p[0], p[2])))));
    },
    focusHouse() {
      if (isFloor() || !placement) return home();
      moved = true;
      go(() => fit(boxOf(placement.cornersXZ.map(([x, z]) => toPlan(x, z)), 2.5)));
    },
    getViewState() {
      const [cx, cz] = toWorld(cam.a, cam.b);
      return { cx, cz, mpp: cam.mpp };
    },
    setViewState(s) {
      if (!Number.isFinite(s?.cx) || !Number.isFinite(s?.cz) || !(s.mpp > 0)) return;
      moved = true;
      tween = null; inertia = null;
      pending = () => { const [a, b] = toPlan(s.cx, s.cz); return clamp({ a, b, mpp: s.mpp }); };
      applyFit();
      dirty = true; overlayDirty = true;
      schedule();
    },
    setState(s = {}) {
      const was = level, wasScope = scope;
      if (s.level) level = floorOf(s.level);
      if (s.layers) layers = { ...layers, ...s.layers };
      if (s.scope) scope = s.scope;
      if (s.corridor != null) corridor = s.corridor;
      if (s.placement) { placement = s.placement; world.dataset.key = ''; }
      // Lageplan ↔ Grundriss ist ein anderes Koordinatensystem: neu einpassen; EG ↔ OG behält den Ausschnitt
      if ((was === 'full') !== (level === 'full')) {
        moved = false; pending = null; tween = null; inertia = null; drawn = null;
        // altes Bild nicht im neuen Koordinatensystem weiterzeigen
        world.innerHTML = ''; anno.innerHTML = ''; world.dataset.key = '';
      } else if (scope !== wasScope) { moved = false; }
      dirty = true; overlayDirty = true;
      reload();
      applyFit();
      schedule();
    },
    keyDown(code) {
      const pan = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] }[code];
      if (pan) { panBy(pan[0] * 0.15, pan[1] * 0.15); return true; }
      if (['Equal', 'NumpadAdd', 'BracketRight'].includes(code)) { zoomBy(1.5); return true; }
      if (['Minus', 'NumpadSubtract', 'Slash'].includes(code)) { zoomBy(1 / 1.5); return true; }
      if (code === 'Home') { home(); return true; }
      return false;
    },
    keyUp() {},
    clearKeys() {},
    requestOverlay() { overlayDirty = true; schedule(); },
    suspend() { suspended = true; detach(); ro.disconnect(); el.hidden = true; },
    resume() {
      suspended = false; el.hidden = false; attach(); ro.observe(el);
      dirty = true; overlayDirty = true; resize(); schedule();
    },
    dispose() { detach(); ro.disconnect(); el.remove(); return []; },
  };

  await load();
  if (initial) view.setViewState(initial);
  attach();
  ro.observe(el);
  resize();
  return view;
}
