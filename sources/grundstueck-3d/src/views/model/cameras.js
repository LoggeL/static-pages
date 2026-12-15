// Kameras und Gesten der Modellansichten: orthografisch (2,5D) und perspektivisch (3D).
// Beide Kameras führen eine Ist- und eine Soll-Lage { x, y, z, az, el, s }: Drehpunkt, Azimut,
// Höhenwinkel und Maßstab (2,5D: Meter je CSS-Pixel, 3D: Abstand in m). Eingaben ändern die Soll-Lage,
// die Ist-Lage läuft exponentiell nach – weich wie Dämpfung, aber gezeichnet wird nur, solange sich
// etwas bewegt. az: 0 = Blick aus +Z (Dautengasse), 90° = aus +X (Hof), 180° = aus −Z (Garten).
import * as THREE from 'three';

export const DEG = Math.PI / 180;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const LINEAR = ['x', 'y', 'z', 'az', 'el'];
const ISO_DIST = 80;          // Abstand der Parallelkamera (ändert das Bild nicht, nur die Tiefenebenen)
const FOV_WIDE = 38;          // senkrechter Bildwinkel im Querformat
const FOV_MIN_H = 36;         // im Hochformat nicht schmaler als so viel waagerecht
const FOV_MAX = 55;

// Bildachsen zu Azimut/Höhenwinkel: d = Ziel → Kamera, r = Bild rechts, u = Bild oben
export function viewBasis(az, el, d, r, u) {
  const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
  d.set(sa * ce, se, ca * ce);
  r.set(ca, 0, -sa);
  u.set(-sa * se, ce, -ca * se);
}

class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.pose = { x: 0, y: 0, z: 0, az: 145 * DEG, el: 35 * DEG, s: 1 };
    this.goal = { ...this.pose };
    this.limits = { elMin: 0, elMax: 90 * DEG, sMin: 1e-3, sMax: 1e3, x0: -1e3, x1: 1e3, y0: -1e3, y1: 1e3, z0: -1e3, z1: 1e3 };
    this.tween = null;
    this.tau = 0.05;
    this.w = 1;
    this.h = 1;
    this.d = new THREE.Vector3();
    this.r = new THREE.Vector3();
    this.u = new THREE.Vector3();
    this.m = new THREE.Matrix4();
  }

  setSize(w, h) { this.w = w; this.h = h; }

  limit(p) {
    const L = this.limits;
    p.el = clamp(p.el, L.elMin, L.elMax);
    p.s = clamp(p.s, L.sMin, L.sMax);
    p.x = clamp(p.x, L.x0, L.x1);
    p.y = clamp(p.y, L.y0, L.y1);
    p.z = clamp(p.z, L.z0, L.z1);
    return p;
  }

  jump(p) {
    this.pose = this.limit({ ...this.pose, ...p });
    this.goal = { ...this.pose };
    this.tween = null;
  }

  // Weiche Kamerafahrt; der Azimut nimmt den kürzeren Weg
  // shortest = false: Azimut wörtlich nehmen, sonst drehten mehrere schnelle 45°-Schritte rückwärts
  animate(p, ms = 560, shortest = true) {
    const to = this.limit({ ...this.goal, ...p });
    if (shortest) to.az = this.pose.az + wrapAngle(to.az - this.pose.az);
    this.goal = { ...to };
    this.tween = { from: { ...this.pose }, to, t0: null, ms };
  }

  // Eingabe beginnt: laufende Fahrt an der Ist-Lage anhalten
  grab(tau) {
    if (this.tween) { this.tween = null; this.goal = { ...this.pose }; }
    this.tau = tau;
  }
  stop() { this.tween = null; this.goal = { ...this.pose }; }

  get moving() { return !!this.tween || LINEAR.some((k) => this.pose[k] !== this.goal[k]) || this.pose.s !== this.goal.s; }

  // Einen Zeitschritt weiter; true, wenn sich die Ist-Lage geändert hat
  update(now, dt) {
    const p = this.pose, g = this.goal;
    if (this.tween) {
      const tw = this.tween;
      tw.t0 ??= now - 16; // schon das erste Bild bewegt sich
      const t = clamp((now - tw.t0) / tw.ms, 0, 1);
      const e = t * t * (3 - 2 * t);
      for (const k of LINEAR) p[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
      p.s = tw.from.s * (tw.to.s / tw.from.s) ** e;
      if (t >= 1) { this.tween = null; Object.assign(p, tw.to); }
      return true;
    }
    if (!this.moving) return false;
    const a = 1 - Math.exp(-dt / this.tau);
    let far = false;
    for (const k of LINEAR) {
      p[k] += (g[k] - p[k]) * a;
      if (Math.abs(g[k] - p[k]) > (k === 'az' || k === 'el' ? 3e-4 : 2e-3)) far = true;
    }
    p.s += (g.s - p.s) * a; // linear, damit ein Zoompunkt auch während des Nachlaufs stehen bleibt
    if (Math.abs(g.s - p.s) > g.s * 1e-3) far = true;
    if (!far) Object.assign(p, g);
    return true;
  }

  rotate(dAz, dEl) {
    this.goal.az += dAz;
    this.goal.el = clamp(this.goal.el + dEl, this.limits.elMin, this.limits.elMax);
  }

  move(dx, dy, dz) {
    this.goal.x += dx;
    this.goal.y += dy;
    this.goal.z += dz;
    this.limit(this.goal);
  }

  // Inhalt folgt dem Zeiger um (dx, dy) Pixel: Drehpunkt in der Waagerechten gegenläufig verschieben
  pan(dx, dy) {
    const g = this.goal;
    const k = this.metersPerPixel(g.s);
    const right = dx * k;
    const forward = (dy * k) / Math.max(Math.sin(g.el), this.panFloor);
    this.move(-Math.cos(g.az) * right - Math.sin(g.az) * forward, 0, Math.sin(g.az) * right - Math.cos(g.az) * forward);
  }

  // Kameraposition einer Lage (ohne die Kamera zu ändern)
  eye(p, out = new THREE.Vector3()) {
    viewBasis(p.az, p.el, this.d, this.r, this.u);
    return out.set(p.x, p.y, p.z).addScaledVector(this.d, this.distance(p));
  }

  place() {
    const p = this.pose, c = this.camera;
    this.eye(p, c.position);
    c.quaternion.setFromRotationMatrix(this.m.makeBasis(this.r, this.u, this.d));
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
  }

  // Neuer Drehpunkt auf Höhe y entlang der Blickrichtung: das Bild bleibt stehen
  repivot(y) {
    this.stop();
    const p = this.pose;
    const sin = Math.sin(p.el);
    if (sin < 0.2) return;
    const t = (p.y - y) / sin; // Weg vom alten Drehpunkt in Blickrichtung
    const cos = Math.cos(p.el);
    const next = { ...p, x: p.x - Math.sin(p.az) * cos * t, y, z: p.z - Math.cos(p.az) * cos * t };
    if (!this.keepsDistance) next.s = p.s + t;
    this.jump(next);
  }
}

// 2,5D: Parallelprojektion, s = Meter je CSS-Pixel
export class IsoCamera extends CameraRig {
  constructor() {
    super(new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 300));
    this.panFloor = 0.3;
    this.keepsDistance = true;
  }

  distance() { return ISO_DIST; }
  metersPerPixel(s = this.pose.s) { return s; }
  scaleFor(mpp) { return mpp; }

  apply() {
    const c = this.camera, s = this.pose.s;
    c.left = (-this.w / 2) * s;
    c.right = (this.w / 2) * s;
    c.top = (this.h / 2) * s;
    c.bottom = (-this.h / 2) * s;
    this.place();
  }

  // k < 1 vergrößert; der Punkt der Drehpunkt-Ebene unter (sx, sy) bleibt stehen
  zoomAt(k, sx, sy) {
    const g = this.goal;
    const s = clamp(g.s * k, this.limits.sMin, this.limits.sMax);
    const delta = g.s - s;
    const right = (sx - this.w / 2) * delta;
    const forward = ((this.h / 2 - sy) * delta) / Math.sin(g.el);
    g.s = s;
    this.move(Math.cos(g.az) * right - Math.sin(g.az) * forward, 0, -Math.sin(g.az) * right - Math.cos(g.az) * forward);
  }

  // Lage, in der alle Weltpunkte in die freie Fläche area {x, y, w, h} (Pixel) passen
  fit(points, { az, el, area, y }) {
    const d = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3();
    viewBasis(az, el, d, r, u);
    const ref = points.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(points.length);
    ref.y = y;
    const q = new THREE.Vector3();
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of points) {
      q.subVectors(p, ref);
      const sx = q.dot(r), sy = q.dot(u);
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    const s = clamp(Math.max((x1 - x0) / area.w, (y1 - y0) / area.h), this.limits.sMin, this.limits.sMax);
    const right = (x0 + x1) / 2 - (area.x + area.w / 2 - this.w / 2) * s;
    const forward = ((y0 + y1) / 2 - (this.h / 2 - area.y - area.h / 2) * s) / Math.sin(el);
    return {
      x: ref.x + Math.cos(az) * right - Math.sin(az) * forward,
      y,
      z: ref.z - Math.sin(az) * right - Math.cos(az) * forward,
      az, el, s,
    };
  }
}

// 3D: Perspektive mit Drehpunkt, s = Abstand Kamera–Drehpunkt
export class OrbitCamera extends CameraRig {
  constructor() {
    super(new THREE.PerspectiveCamera(FOV_WIDE, 1, 0.2, 600));
    this.panFloor = 0.5;
    this.keepsDistance = false;
  }

  setSize(w, h) {
    super.setSize(w, h);
    const aspect = w / h;
    const vertical = (2 * Math.atan(Math.tan((FOV_MIN_H * DEG) / 2) / aspect)) / DEG;
    this.camera.fov = clamp(vertical, FOV_WIDE, FOV_MAX);
    this.camera.aspect = aspect;
  }

  get tanHalf() { return Math.tan((this.camera.fov * DEG) / 2); }
  distance(p) { return p.s; }
  metersPerPixel(s = this.pose.s) { return (2 * s * this.tanHalf) / this.h; }
  scaleFor(mpp) { return (mpp * this.h) / (2 * this.tanHalf); }

  apply() {
    this.camera.near = clamp(this.pose.s * 0.02, 0.15, 0.8);
    this.place();
  }

  // Zoom auf den Weltpunkt anchor (sonst auf die Stelle der Drehpunkt-Ebene unter dem Zeiger)
  zoomAt(k, sx, sy, anchor = null) {
    const g = this.goal;
    const eye = this.eye(g);
    const t = new THREE.Vector3(g.x, g.y, g.z);
    let a = anchor;
    if (!a) {
      const mpp = this.metersPerPixel(g.s);
      a = t.clone().addScaledVector(this.r, (sx - this.w / 2) * mpp).addScaledVector(this.u, (this.h / 2 - sy) * mpp);
    }
    // nie durch die angezielte Fläche hindurch
    let f = k;
    if (f < 1) f = Math.max(f, Math.min(1, 1.2 / eye.distanceTo(a)));
    const s = clamp(g.s * f, this.limits.sMin, this.limits.sMax);
    f = s / g.s;
    g.s = s;
    g.x = a.x + (g.x - a.x) * f;
    g.y = a.y + (g.y - a.y) * f;
    g.z = a.z + (g.z - a.z) * f;
    this.limit(g);
  }

  fit(points, { az, el, area }) {
    const d = new THREE.Vector3(), r = new THREE.Vector3(), u = new THREE.Vector3();
    viewBasis(az, el, d, r, u);
    const box = new THREE.Box3().setFromPoints(points);
    const t = box.getCenter(new THREE.Vector3());
    let s = Math.max(4, box.getSize(new THREE.Vector3()).length() * 2);
    const fpx = this.h / 2 / this.tanHalf;
    const eye = new THREE.Vector3(), q = new THREE.Vector3();
    const ox = area.x + area.w / 2 - this.w / 2;
    const oy = this.h / 2 - area.y - area.h / 2;
    // Zentralprojektion: Ausschnitt schrittweise annähern (konvergiert nach wenigen Runden)
    for (let i = 0; i < 16; i++) {
      eye.copy(t).addScaledVector(d, s);
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of points) {
        q.subVectors(p, eye);
        const z = Math.max(0.5, -q.dot(d));
        const sx = (q.dot(r) / z) * fpx, sy = (q.dot(u) / z) * fpx;
        x0 = Math.min(x0, sx); x1 = Math.max(x1, sx);
        y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
      }
      t.addScaledVector(r, (((x0 + x1) / 2 - ox) * s) / fpx).addScaledVector(u, (((y0 + y1) / 2 - oy) * s) / fpx);
      s *= Math.max((x1 - x0) / area.w, (y1 - y0) / area.h);
    }
    return { x: t.x, y: t.y, z: t.z, az, el, s };
  }
}

// ---------------------------------------------------------------- Gesten
// Übersetzt Zeiger- und Radereignisse in Absichten; Koordinaten sind clientX/clientY.
//   h = { down(), rotate(dx, dy), pan(dx, dy), zoom(k, x, y), release(mode, vx, vy),
//         tap(x, y, touch, alt), double(x, y), hover(x, y, alt), leave() }
export function attachGestures(el, h, signal) {
  const pointers = new Map();
  let mode = null;       // 'rotate' | 'pan' | 'pinch' | null
  let dragging = false;  // Tipp-Toleranz überschritten
  let multi = false;     // irgendwann zwei Finger: kein Tipp mehr
  let pinch = null;
  let trail = [];
  let lastTap = null;
  const opt = { signal };

  const two = () => {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  };
  const reset = () => { pointers.clear(); mode = null; dragging = false; multi = false; pinch = null; el.style.cursor = 'grab'; };

  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button > 2) return;
    // Zeiger festhalten, damit Ziehen auch außerhalb der Fläche ankommt (bei künstlichen Ereignissen nicht möglich)
    try { el.setPointerCapture(e.pointerId); } catch { /* ohne Fang weiter */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), button: e.button });
    h.down();
    if (pointers.size === 1) {
      mode = e.button === 1 || e.button === 2 || e.shiftKey || e.ctrlKey || e.metaKey ? 'pan' : 'rotate';
      dragging = false;
      multi = false;
      trail = [];
    } else if (pointers.size === 2) {
      mode = 'pinch';
      multi = true;
      pinch = two();
    }
  }, opt);

  el.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === 'mouse' && !e.buttons) h.hover(e.clientX, e.clientY, e.altKey);
      return;
    }
    if (e.pointerType === 'mouse' && !e.buttons) { reset(); return; } // Loslassen außerhalb verpasst
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (mode === 'pinch' && pointers.size === 2) {
      const now = two();
      h.pan(now.x - pinch.x, now.y - pinch.y);
      h.zoom(pinch.d / now.d, now.x, now.y);
      pinch = now;
      return;
    }
    if (pointers.size !== 1 || (mode !== 'rotate' && mode !== 'pan')) return;
    if (!dragging) {
      // Finger zittern stärker als eine Maus
      if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) <= (e.pointerType === 'mouse' ? 5 : 10)) return;
      dragging = true;
      el.style.cursor = 'grabbing';
      h[mode](e.clientX - p.x0, e.clientY - p.y0);
    } else h[mode](dx, dy);
    const t = performance.now();
    trail.push({ t, x: e.clientX, y: e.clientY });
    while (trail.length > 2 && t - trail[0].t > 90) trail.shift();
  }, opt);

  const end = (e, cancelled) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (pointers.size) { mode = null; pinch = null; return; } // übrig gebliebener Finger bewegt nichts mehr
    const now = performance.now();
    const was = mode;
    mode = null;
    el.style.cursor = 'grab';
    if (cancelled || multi) return;
    if (dragging) {
      // Schwung mitgeben, wenn die Bewegung beim Loslassen noch lief
      const a = trail[0], b = trail[trail.length - 1];
      if (a && b && now - b.t < 60 && b.t - a.t > 8) {
        const dt = (b.t - a.t) / 1000;
        h.release(was, (b.x - a.x) / dt, (b.y - a.y) / dt);
      }
      return;
    }
    const touch = e.pointerType !== 'mouse';
    if (p.button !== 0 || now - p.t0 > (touch ? 1500 : 700)) return;
    // Der zweite Tipp eines Doppeltipps setzt keinen weiteren Punkt
    if (lastTap && now - lastTap.t < 380 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < (touch ? 30 : 8)) {
      lastTap = null;
      h.double(e.clientX, e.clientY);
      return;
    }
    lastTap = { t: now, x: e.clientX, y: e.clientY };
    h.tap(e.clientX, e.clientY, touch, e.altKey);
  };
  el.addEventListener('pointerup', (e) => end(e, false), opt);
  el.addEventListener('pointercancel', (e) => end(e, true), opt);
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size) h.leave(); }, opt);
  el.addEventListener('contextmenu', (e) => e.preventDefault(), opt);

  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const delta = clamp(e.deltaY * unit, -240, 240);
    // ctrlKey: Zweifinger-Zoom auf dem Trackpad liefert kleine Werte
    h.zoom(Math.exp(delta * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX, e.clientY);
  }, { signal, passive: false });

  // Safari meldet den Trackpad-Zoom als Gesten-Ereignis; bei Fingern kommen dort schon Zeigerereignisse
  let scale = 1;
  el.addEventListener('gesturestart', (e) => { e.preventDefault(); scale = 1; }, opt);
  el.addEventListener('gesturechange', (e) => {
    e.preventDefault();
    if (pointers.size || !(e.scale > 0)) return;
    h.zoom(scale / e.scale, e.clientX, e.clientY);
    scale = e.scale;
  }, opt);
  window.addEventListener('blur', reset, opt);
}
