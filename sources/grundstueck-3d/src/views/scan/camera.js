// Kamera der Scan-Ansicht: Umkreisen, WASD, Blickpunkte, Ausschnitt-Übergabe an die anderen Ansichten.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export const FOV = 45;
const RAD = THREE.MathUtils.DEG2RAD;
const UP = new THREE.Vector3(0, 1, 0);

// Blickpunkte in Haus-lokalen Richtungen: +X Garten, +Z Hof, -X Dautengasse. el in Grad.
const VIEWPOINTS = {
  home: { dir: [0.84, 0.55], el: 21 },
  garden: { dir: [1, 0.12], el: 17 },
  hof: { dir: [0.22, 1], el: 30 },
  street: { dir: [-1, 0.42], el: 27 },
  air: { dir: [0.72, 0.7], el: 62 },
};
const MOVE = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ShiftLeft', 'ShiftRight',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function createCameraRig({ canvas, cfg, ground, spec, placement, pad, onChange, onStart }) {
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 500);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.zoomToCursor = true;
  controls.minDistance = 0.6;
  const ext = cfg.map.extent;
  controls.maxDistance = Math.max(60, 1.5 * Math.hypot(ext[1] - ext[0], ext[3] - ext[2]));
  controls.maxPolarAngle = Math.PI * 0.52;
  controls.rotateSpeed = 0.7;
  const size = { w: 1, h: 1 };
  const keys = new Set();
  let tween = null;
  let pl = placement;
  let aimed = false; // Startblick erst setzen, wenn die Größe feststeht

  const worldDir = (lx, lz) => new THREE.Vector3(lx, 0, lz).applyAxisAngle(UP, pl.rotationY).normalize();
  const center = (y = 3.2) => new THREE.Vector3(pl.center[0], pl.center[1] + y, pl.center[2]);
  const dirFrom = (flat, el) => flat.clone().setY(0).normalize().multiplyScalar(Math.cos(el * RAD)).setY(Math.sin(el * RAD));
  const offset = () => camera.position.clone().sub(controls.target);
  const azimuth = () => { const o = offset(); return Math.atan2(o.x, o.z); };
  const elevation = () => Math.atan2(offset().y, Math.hypot(offset().x, offset().z)) / RAD;

  // Freie Fläche zwischen den Bedienelementen der App
  function freeArea() {
    const p = { top: 0, bottom: 0, left: 0, right: 0, ...pad?.() };
    return { w: Math.max(size.w * 0.4, size.w - p.left - p.right), h: Math.max(size.h * 0.4, size.h - p.top - p.bottom), dx: (p.left - p.right) / 2, dy: (p.top - p.bottom) / 2 };
  }

  // Abstand, bei dem alle Ecken des Kastens aus Richtung dir in die freie Fläche passen
  function fitDistance(box, target, dir, area, margin = 0.86) {
    const f = dir.clone().negate();
    const right = new THREE.Vector3().crossVectors(f, UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, f);
    const tanFull = Math.tan((FOV / 2) * RAD) * margin;
    const tanV = tanFull * (area.h / size.h);
    const tanH = tanFull * (area.w / size.h);
    let d = 4;
    const p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(target);
      const near = p.dot(dir);
      d = Math.max(d, near + Math.abs(p.dot(right)) / tanH, near + Math.abs(p.dot(up)) / tanV);
    }
    return d;
  }

  const rig = {
    camera,
    controls,
    keys,
    size,
    get tweening() { return !!tween; },
    get aimed() { return aimed; },
    azimuth,
    elevation,
    setPlacement(next) { pl = next; },
    setSize(w, h) {
      size.w = w; size.h = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
    stop() { tween = null; },
    goTo(position, target, ms = 700) {
      if (!ms) {
        tween = null;
        camera.position.copy(position);
        controls.target.copy(target);
        controls.update();
        onChange();
        return;
      }
      // Um das Ziel herum schwenken (Winkel und Abstand), nicht auf gerader Linie durchs Haus
      const s0 = new THREE.Spherical().setFromVector3(offset());
      const s1 = new THREE.Spherical().setFromVector3(position.clone().sub(target));
      s1.theta = s0.theta + THREE.MathUtils.euclideanModulo(s1.theta - s0.theta + Math.PI, 2 * Math.PI) - Math.PI;
      tween = { t0: performance.now(), ms, s0, s1, q0: controls.target.clone(), q1: target.clone() };
      onStart();
    },
    // Ganzes Haus aus Richtung (flach, Welt) und Höhenwinkel
    frame(box, flat, el, ms, margin) {
      aimed = true;
      const target = box.getCenter(new THREE.Vector3());
      const dir = dirFrom(flat, el);
      const area = freeArea();
      const d = fitDistance(box, target, dir, area, margin);
      // Drehpunkt so verschieben, dass das Haus in der Mitte der freien Fläche steht
      const mpp = (2 * d * Math.tan((FOV / 2) * RAD)) / size.h;
      const right = new THREE.Vector3().crossVectors(dir.clone().negate(), UP).normalize();
      const up = new THREE.Vector3().crossVectors(right, dir.clone().negate());
      target.addScaledVector(up, area.dy * mpp).addScaledVector(right, -area.dx * mpp);
      rig.goTo(target.clone().addScaledVector(dir, d), target, ms);
    },
    viewpoint(name, box, ms) {
      const v = VIEWPOINTS[name] ?? VIEWPOINTS.home;
      // Straße: näher am Boden zielen, das Sockelgeschoss gehört ins Bild
      rig.frame(box, worldDir(...v.dir), v.el, ms, name === 'air' ? 0.8 : 0.9);
    },
    // Startblick: Ausschnitt der vorigen Ansicht nur übernehmen, wenn dort nicht das Haus im Blick war
    aim(initial, box) {
      const far = initial && Number.isFinite(initial.cx) && Math.hypot(initial.cx - pl.center[0], initial.cz - pl.center[2]) > 14;
      const a = initial?.azimuth;
      const local = Number.isFinite(a) ? new THREE.Vector3(Math.sin(a), 0, Math.cos(a)).applyAxisAngle(UP, -pl.rotationY) : null;
      // nur Richtungen der Garten-/Hofseite übernehmen, sonst steht man vor der Grenzwand
      const flat = local && local.x + local.z > 0.6 && local.z > -0.2 ? new THREE.Vector3(Math.sin(a), 0, Math.cos(a)) : null;
      if (flat) rig.frame(box, flat, VIEWPOINTS.home.el, 0, 0.9);
      else rig.viewpoint('home', box, 0);
      if (far) rig.setViewState(initial, 0);
    },
    home(box, ms) { rig.viewpoint('home', box, ms); },
    // Haus neu einpassen, Blickrichtung möglichst beibehalten
    focusHouse(box, level, ms = 700) {
      const local = offset().setY(0).normalize().applyAxisAngle(UP, -pl.rotationY);
      const flat = local.z > -0.35 ? offset() : worldDir(...VIEWPOINTS.home.dir);
      const [lo, hi] = level === 'full' ? [12, 45] : [42, 68];
      rig.frame(box, flat, THREE.MathUtils.clamp(elevation(), lo, hi), ms, 0.9);
    },
    focusOn(points) {
      const box = new THREE.Box3().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
      const c = box.getCenter(new THREE.Vector3());
      const r = Math.max(0.6, box.getSize(new THREE.Vector3()).length());
      const dir = offset().normalize();
      if (dir.y < 0.45) { dir.y = 0.45; dir.normalize(); }
      rig.goTo(c.clone().addScaledVector(dir, r * 2 + 1), c);
    },
    topView() {
      const t = controls.target.clone();
      const d = Math.max(offset().length(), 30);
      const back = offset().setY(0);
      if (back.lengthSq() < 1e-6) back.set(0, 0, 1);
      back.normalize().multiplyScalar(d * 0.002); // minimaler Versatz hält die Blickrichtung stabil
      rig.goTo(t.clone().add(new THREE.Vector3(0, d, 0)).add(back), t);
    },
    zoomBy(f) {
      const o = offset().divideScalar(f); // wie in Plan und Modell: f > 1 vergrößert
      o.setLength(THREE.MathUtils.clamp(o.length(), 2, controls.maxDistance));
      rig.goTo(controls.target.clone().add(o), controls.target, 220);
    },
    // wie in der Karte: Bruchteile der Bildbreite
    panBy(fx, fy) {
      const mpp = (2 * offset().length() * Math.tan((FOV / 2) * RAD)) / size.h;
      const fwd = offset().setY(0).normalize().negate();
      const right = new THREE.Vector3().crossVectors(fwd, UP);
      const delta = right.multiplyScalar(fx * size.w * mpp).addScaledVector(fwd, -fy * size.w * mpp);
      rig.goTo(camera.position.clone().add(delta), controls.target.clone().add(delta), 220);
    },
    rotateBy(step) {
      const o = offset().applyAxisAngle(UP, step * Math.PI / 4);
      rig.goTo(controls.target.clone().add(o), controls.target, 450);
    },
    metersPerPixel(depth) {
      return (2 * (depth ?? offset().length()) * Math.tan((FOV / 2) * RAD)) / size.h;
    },
    getViewState() {
      return { cx: controls.target.x, cz: controls.target.z, mpp: rig.metersPerPixel(), azimuth: azimuth() };
    },
    setViewState(s, ms = 500) {
      if (!s) return;
      const g = ground.sample(s.cx, s.cz);
      const nearHouse = Math.hypot(s.cx - pl.center[0], s.cz - pl.center[2]) < 8;
      const y = nearHouse ? pl.center[1] + 3 : g.error ? pl.terrain.minY : g.y;
      const target = new THREE.Vector3(s.cx, y, s.cz);
      const dist = THREE.MathUtils.clamp(s.mpp ? (s.mpp * size.h) / (2 * Math.tan((FOV / 2) * RAD)) : offset().length(), 6, controls.maxDistance);
      const o = aimed ? offset() : dirFrom(worldDir(...VIEWPOINTS.home.dir), VIEWPOINTS.home.el);
      if (Number.isFinite(s.azimuth)) {
        const flat = Math.hypot(o.x, o.z);
        o.x = Math.sin(s.azimuth) * flat; o.z = Math.cos(s.azimuth) * flat;
      }
      aimed = true;
      rig.goTo(target.clone().addScaledVector(o.normalize(), dist), target, ms);
    },

    // -------------------------------------------------------------- Tasten
    keyDown(code) {
      if (!MOVE.has(code)) return false;
      if (!keys.has(code)) { keys.add(code); onStart(); }
      return true;
    },
    keyUp(code) { keys.delete(code); },
    clearKeys() { keys.clear(); },
    moveByKeys(dt) {
      const k = keys;
      if (!k.size) return false;
      const f = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0);
      const s = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
      const u = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
      if (!f && !s && !u) return false;
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd);
      fwd.y = 0;
      if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
      fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
      const fast = k.has('ShiftLeft') || k.has('ShiftRight');
      // Startblick steht weit weg: langsamer als der Abstand, sonst schießt man am Haus vorbei
      const speed = Math.max(1.2, offset().length() * 0.35) * (fast ? 3 : 1);
      const delta = fwd.multiplyScalar(f).add(right.multiplyScalar(s)).add(new THREE.Vector3(0, u, 0)).multiplyScalar(speed * dt);
      camera.position.add(delta);
      controls.target.add(delta);
      tween = null;
      return true;
    },
    // Bewegung eines Bildes (Tasten, Fahrt); true, solange weiter animiert werden muss
    step(now, dt) {
      let active = rig.moveByKeys(dt);
      if (tween) {
        const u = Math.min(1, (now - tween.t0) / tween.ms);
        const s = u * u * (3 - 2 * u);
        const sph = new THREE.Spherical(
          THREE.MathUtils.lerp(tween.s0.radius, tween.s1.radius, s),
          THREE.MathUtils.lerp(tween.s0.phi, tween.s1.phi, s),
          THREE.MathUtils.lerp(tween.s0.theta, tween.s1.theta, s),
        );
        controls.target.lerpVectors(tween.q0, tween.q1, s);
        camera.position.setFromSpherical(sph).add(controls.target);
        if (u >= 1) tween = null;
        active = true;
      }
      return active;
    },
    dispose() { controls.dispose(); },
  };

  camera.position.copy(center()).add(new THREE.Vector3(14, 8, -14));
  controls.target.copy(center());
  controls.addEventListener('change', onChange);
  controls.addEventListener('start', () => { tween = null; onStart(); });
  return rig;
}
