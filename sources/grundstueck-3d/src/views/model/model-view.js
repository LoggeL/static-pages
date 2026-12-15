// 2,5D- und 3D-Ansicht: dasselbe Haus- und Geländemodell, orthografisch bzw. perspektivisch.
// Gezeichnet wird nur bei Bedarf (Kamerabewegung, Zustandswechsel); das SVG-Overlay der App
// (Beschriftungen, Messungen) bekommt die Projektion über `proj`. Schnittstelle: ARCHITECTURE.md.
import * as THREE from 'three';
import { HOUSE_SPEC as SPEC } from '../../house/spec.js';
import { designServices } from '../../house/services.js';
import { computeSitePlacement, ptInPoly } from '../../core/site.js';
import { loadGround } from '../../core/ground.js';
import { createRenderRig } from './render-rig.js';
import { createMaterials } from './materials.js';
import { createHouseModel } from './house/index.js';
import { SIDES, SIDE_NORMAL, CUT_HEIGHT } from './house/constants.js';
import { createSiteModel } from './site/index.js';
import { IsoCamera, OrbitCamera, attachGestures, viewBasis, clamp, wrapAngle, DEG } from './cameras.js';

const PAD = { top: 64, bottom: 96, side: 12 }; // Ränder für Kopfzeile und Werkzeugleiste (wie in der Plan-Ansicht)
const HOME_AZ = 145 * DEG;   // Blick auf Garten- und Hofseite
const CUT_EL = 52 * DEG;     // Geschossansichten: steiler, damit man in die Räume sieht
const ROTATE_PER_PX = 0.35 * DEG;
const TILT_PER_PX = 0.25 * DEG;
const GLIDE = 0.12;          // Nachlauf nach dem Loslassen in s
const GLIDE_MAX = 900;       // px/s: schnellere Wischer schleudern nicht weiter
const EYE_CLEAR = 0.8;       // Mindesthöhe der 3D-Kamera über dem Gelände

// Blickwinkel je Ansicht in Grad; presets = [Azimut, Höhenwinkel]
const STEEP_EL = 72 * DEG; // ab hier gilt der Blick als Draufsicht
const ANGLES = {
  iso: { home: 35, min: 25, max: 90, top: 90, presets: { street: [28, 28], hof: [108, 34], garden: [165, 30], air: [140, 55] } },
  '3d': { home: 24, min: 2, max: 89, top: 89, presets: { street: [28, 11], hof: [104, 27], garden: [163, 17], air: [138, 48] } },
};
// Ausweichstellungen, falls ein Standpunkt verdeckt ist: [Azimut, Höhenwinkel] als Zuschlag
const DODGE = [[0, 0], [0, 6], [-10, 0], [10, 0], [0, 13], [-12, 9], [12, 9], [0, 22], [-22, 4], [22, 4]];
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown',
  'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
// Messpunkte knapp außerhalb der Hauswände: ändert sich dort das Gelände, baut das Haus Sockel und Treppen neu
const GROUND_PROBES = [[-6, -4], [0, -4], [6, -4], [6, 0], [6, 4.6], [0, 4.6], [-6, 4.6], [-6, 0]];

const isCut = (level) => level === 'eg' || level === 'og';

export async function createModelView(opts) {
  const view = new ModelView(opts);
  try {
    await view.init();
  } catch (err) {
    view.dispose();
    throw err;
  }
  return view;
}

// Dem Browser zwischen den Aufbauschritten Luft lassen (Ladeanzeige) und Abbruch prüfen
const breathe = (signal) => new Promise((resolve, reject) => setTimeout(() => {
  if (signal?.aborted) reject(new DOMException('Laden abgebrochen', 'AbortError'));
  else resolve();
}, 0));

// Sichtbares, deckendes Material an der Trefferstelle (durchsichtig geschaltete Nachbarn zählen nicht)
function isOpaque(hit) {
  const m = hit.object.material;
  const mat = Array.isArray(m) ? m[hit.face?.materialIndex ?? 0] : m;
  return !!mat && mat.visible && mat.colorWrite !== false && !(mat.transparent && mat.opacity < 0.6);
}
const isShown = (hit) => {
  const m = hit.object.material;
  return Array.isArray(m) ? m[hit.face?.materialIndex ?? 0]?.visible : m.visible;
};
function visibleMeshes(root) {
  const list = [];
  root.traverseVisible((o) => { if (o.isMesh && !o.userData.noPick) list.push(o); });
  return list;
}

class ModelView {
  constructor(opts) {
    this.opts = opts;
    this.kind = opts.kind === '3d' ? '3d' : 'iso';
    this.iso = this.kind === 'iso';
    this.angles = ANGLES[this.kind];
    this.hooks = opts.hooks || {};
    this.stats = opts.stats || { renders: 0 };
    this.level = opts.state?.level || 'full';
    this.scope = opts.state?.scope || 'site';
    this.layers = { house: true, buildings: true, vegetation: true, furniture: true, ...opts.state?.layers };
    this.corridor = opts.cfg.sewer.corridor_m;
    this.overlayLines = false; // Grenzen und Kanal zeichnet das Geländemodell selbst
    this.ac = new AbortController();
    this.keys = new Set();
    this.raf = 0;
    this.lastT = 0;
    this.zero = true;          // noch keine echte Größe
    this.w = 1;
    this.h = 1;
    this.userMoved = false;    // solange false, folgt der Ausschnitt jeder Größenänderung
    this.needs = true;
    this.overlayNeeds = true;
    this.viewAngle = null;
    this.elBeforeCut = null;
  }

  async init() {
    const { host, cfg, base, signal, tier, onProgress } = this.opts;
    if (signal?.aborted) throw new DOMException('Laden abgebrochen', 'AbortError');
    this.cfg = cfg;
    this.ground = (await this.opts.ground) || (await loadGround(cfg, base));
    this.setPlacement(this.opts.placement || computeSitePlacement(cfg, this.ground, SPEC, this.corridor));
    onProgress?.('build');
    this.buildDom(host);

    const coarse = matchMedia('(pointer: coarse)').matches;
    this.quality = tier?.id === 'niedrig' || (coarse && tier?.id === 'mittel') ? 'low' : 'high';
    this.maxPixelRatio = this.quality === 'low' ? 1.5 : 2;
    try {
      this.rig = createRenderRig({ canvas: this.canvas, quality: this.quality });
    } catch (err) {
      throw new Error(`Die ${this.iso ? '2,5D' : '3D'}-Ansicht konnte nicht gestartet werden (WebGL 2 nicht verfügbar): ${err.message}`, { cause: err });
    }
    this.rig.setStyle(this.kind);
    await breathe(signal);
    const anisotropy = Math.min(8, this.rig.renderer.capabilities.getMaxAnisotropy());
    this.materials = createMaterials({ anisotropy, quality: this.quality });
    this.house = createHouseModel({ spec: SPEC, materials: this.materials, quality: this.quality, serviceDesign: this.serviceDesign() });
    this.houseRoot = new THREE.Group();
    this.houseRoot.name = 'haus-platzierung';
    this.houseRoot.add(this.house.group);
    this.placeHouse();
    this.rig.scene.add(this.houseRoot);
    await breathe(signal);
    this.makeSite();
    await breathe(signal);

    this.cam = this.iso ? new IsoCamera() : new OrbitCamera();
    this.raycaster = new THREE.Raycaster();
    this.matrix = new THREE.Matrix4();
    this.buildProjection();
    this.applyModel();
    this.framing = () => this.homePose();
    this.pendingPose = () => this.applyInitial();
    this.listen();
    this.resize(); // bei Größe 0 (verdeckt) folgt alles beim ersten echten Layout
    // Shader jetzt übersetzen, solange noch die Ladeanzeige steht
    if (!this.zero) { this.cam.apply(); this.updateViewDirection(); this.rig.render(this.cam.camera); }
    this.ro = new ResizeObserver(() => {
      if (!this.resize() || this.suspended) return;
      // sofort zeichnen, sonst blitzt nach der Größenänderung ein leeres Bild auf
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.frame(performance.now());
    });
    this.ro.observe(this.el);
    this.requestFrame(); // erste Meldungen an die App erst, nachdem sie die Ansicht in der Hand hat
  }

  buildDom(host) {
    this.el = document.createElement('div');
    this.el.className = 'model-view';
    this.el.dataset.kind = this.kind;
    this.el.style.cssText = 'position:absolute;inset:0;overflow:hidden';
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', `${this.iso ? '2,5D' : '3D'}-Ansicht von Haus und Grundstück`);
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;cursor:grab;outline:none;'
      + 'user-select:none;-webkit-user-select:none;-webkit-touch-callout:none';
    this.canvas = canvas;
    this.el.append(canvas);
    host.prepend(this.el); // unter das Overlay und unter die bisherige Ansicht
  }

  serviceDesign() {
    try {
      const parcel = this.cfg.boundaries.find((b) => b.name === 'Flurstück 214');
      const { length, width } = SPEC.footprint;
      return designServices(SPEC, parcel.points.map(([x, , z]) => {
        const [u, v] = this.tf.toLocalXZ(x, z);
        return [u + length / 2, v + width / 2];
      }));
    } catch (err) {
      console.error('Leitungsentwurf nicht verfügbar:', err);
      return null;
    }
  }

  // ---------------------------------------------------------------- Modell und Zustand
  setPlacement(placement) {
    this.placement = placement;
    this.tf = placement.transform;
    this.okff = placement.center[1];
  }
  placeHouse() {
    this.houseRoot.position.fromArray(this.placement.center);
    this.houseRoot.rotation.y = this.placement.rotationY;
    this.houseRoot.updateMatrixWorld(true);
  }
  makeSite() {
    this.site = createSiteModel({ cfg: this.cfg, ground: this.ground, placement: this.placement, spec: SPEC, materials: this.materials, quality: this.quality });
    this.rig.scene.add(this.site.group);
    this.groundSig = null;
  }

  applyModel() {
    const L = this.layers;
    this.house.setLevel(this.level);
    this.house.setFurniture(!!L.furniture);
    this.house.setServices({ water: !!L.water, power: !!L.power });
    this.houseRoot.visible = L.house !== false;
    this.site.apply({
      level: this.level, scope: this.scope, neighbors: !!L.buildings, vegetation: !!L.vegetation,
      bounds: !!L.bounds, sewer: !!L.sewer, baugrenze: !!L.baugrenze, water: !!L.water, power: !!L.power,
      house: L.house !== false, corridor: this.corridor, aerial: !!L.aerial,
    });
    this.rig.setScope(this.scope);
    this.updateGround();
    this.updateShadows();
    this.viewAngle = null; // Blickrichtung neu melden
    this.needs = true;
    this.overlayNeeds = true;
  }

  updateGround() {
    const height = (lx, lz) => {
      const [x, z] = this.tf.toWorldXZ(lx, lz);
      return this.site.groundHeight(x, z) - this.okff;
    };
    const sig = GROUND_PROBES.map(([x, z]) => height(x, z).toFixed(3)).join();
    if (sig === this.groundSig) return;
    this.groundSig = sig;
    this.house.setGround(height);
  }

  updateShadows() {
    const box = this.scope === 'house'
      ? this.house.getBounds(this.level).clone().applyMatrix4(this.houseRoot.matrixWorld).expandByScalar(3)
      : this.site.getBounds();
    this.rig.fitShadows(box);
  }

  setState({ level, layers, scope, corridor, placement } = {}) {
    if (this.disposed) return;
    const before = { level: this.level, scope: this.scope };
    if (layers) this.layers = { ...this.layers, ...layers };
    if (level) this.level = level;
    if (scope) this.scope = scope;
    if (corridor !== undefined) this.corridor = corridor;
    if (placement) {
      const moved = Math.hypot(...placement.center.map((v, i) => v - this.placement.center[i])) > 1e-3
        || Math.abs(placement.rotationY - this.placement.rotationY) > 1e-4;
      this.setPlacement(placement);
      if (moved) {
        this.site.dispose();
        this.placeHouse();
        this.makeSite();
      }
    }
    this.applyModel();
    if (this.level !== before.level || this.scope !== before.scope) this.reframe(before.level);
    if (this.scope !== before.scope) this.status();
    this.requestFrame();
  }

  // Nach Geschoss- oder Umgebungswechsel: Ausschnitt anpassen, ohne eine eigene Kameraführung zu verwerfen
  reframe(previous) {
    if (this.zero) return;
    let el = this.cam.goal.el;
    if (isCut(this.level) && !isCut(previous) && el < CUT_EL - 0.02) {
      this.elBeforeCut = el;
      el = CUT_EL;
    } else if (!isCut(this.level) && isCut(previous) && this.elBeforeCut !== null) {
      if (Math.abs(el - CUT_EL) < 0.02) el = this.elBeforeCut;
      this.elBeforeCut = null;
    }
    if (!this.userMoved) {
      const az = this.cam.goal.az;
      this.framing = () => this.fitPose(az, el);
      this.cam.animate(this.framing());
    } else {
      this.cam.repivot(this.focusY()); // Bild bleibt stehen, Drehpunkt wandert aufs Geschoss
      if (el !== this.cam.goal.el) this.cam.animate({ el });
    }
  }

  setViewDirection(dx, dz, el = this.cam.pose.el) {
    const { cos, sin } = this.tf;
    this.house.setViewDirection(dx * cos - dz * sin, dx * sin + dz * cos); // Haus-lokal
    const steep = el > STEEP_EL; // von oben verdeckt kein Nachbar das Haus
    this.site.setViewDirection(steep ? 0 : dx, steep ? 0 : dz);
  }
  // Vom Haus zur Kamera (waagerecht); gemeldet wird erst ab gut einem halben Grad Änderung
  updateViewDirection() {
    const p = this.cam.pose;
    const angle = this.iso ? p.az
      : Math.atan2(this.cam.camera.position.x - this.placement.center[0], this.cam.camera.position.z - this.placement.center[2]);
    const steep = p.el > STEEP_EL;
    if (this.viewAngle !== null && steep === this.viewSteep && Math.abs(wrapAngle(angle - this.viewAngle)) < 0.01) return;
    this.viewAngle = angle;
    this.viewSteep = steep;
    this.setViewDirection(Math.sin(angle), Math.cos(angle));
  }

  // ---------------------------------------------------------------- Ausschnitt
  focusY() {
    const rel = { full: 3.0, og: 3.4, eg: 0.6, cutaway: 2.6 }[this.level] ?? 3.0;
    return this.okff + rel;
  }
  margin() {
    if (this.scope === 'house' || Math.min(this.w, this.h) < 600) return 0.3; // schmale Bildschirme: das Haus groß
    return this.level === 'full' ? 2.2 : 1; // bei Grundrissen zählt das Innere
  }
  // Freie Fläche zwischen den Bedienelementen
  area() {
    let pad = PAD;
    try {
      pad = { ...PAD, ...this.hooks.fitPad?.() };
    } catch (err) {
      console.warn('fitPad:', err.message);
    }
    const left = pad.left ?? pad.side, right = pad.right ?? pad.side;
    return { x: left, y: pad.top, w: Math.max(80, this.w - left - right), h: Math.max(80, this.h - pad.top - pad.bottom) };
  }
  // Punkte, die im Ausschnitt liegen sollen: Hauskörper und ein Streifen Garten ringsum
  framePoints(margin) {
    const { length: L, width: W, envelope3DLocal: env } = SPEC.footprint;
    const H = SPEC.heights;
    const at = (lx, y, lz) => {
      const [x, z] = this.tf.toWorldXZ(lx, lz);
      return new THREE.Vector3(x, this.okff + y, z);
    };
    const points = [];
    if (this.level === 'full') {
      const hof = env?.maxZ ?? W / 2;
      for (const x of [-L / 2, L / 2]) points.push(at(x, H.eaveBoundaryTopY, -W / 2), at(x, H.eaveHofTopY, hof), at(x, H.ridgeCapTopY, 0));
    } else {
      const top = this.house.getBounds(this.level).max.y;
      for (const x of [-L / 2, L / 2]) points.push(at(x, top, -W / 2), at(x, top, W / 2));
    }
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const p = at(sx * (L / 2 + margin), 0, sz * (W / 2 + margin));
      p.y = this.scope === 'house' ? this.okff - 1.5 : this.site.groundHeight(p.x, p.z);
      points.push(p);
    }
    return points;
  }
  fitPose(az, el, margin = this.margin()) {
    return this.cam.fit(this.framePoints(margin), { az, el: clamp(el, this.cam.limits.elMin, this.cam.limits.elMax), area: this.area(), y: this.focusY() });
  }
  homePose() {
    return this.fitPose(HOME_AZ, isCut(this.level) ? CUT_EL : this.angles.home * DEG);
  }

  // Erster Ausschnitt: Blickrichtung der vorigen Ansicht übernehmen; Mitte und Maßstab nur, wenn
  // dort näher herangegangen war – eine weit herausgezoomte Karte zeigt sonst ein winziges Haus
  applyInitial() {
    const s = this.opts.initial;
    const az = Number.isFinite(s?.azimuth) ? s.azimuth : HOME_AZ;
    const el = isCut(this.level) ? CUT_EL : this.angles.home * DEG;
    this.framing = () => this.fitPose(az, el);
    const home = this.framing();
    this.cam.jump(home);
    if (!(s?.mpp > 0) || !Number.isFinite(s.cx) || !Number.isFinite(s.cz)) return;
    const want = this.cam.scaleFor(s.mpp);
    if (want < home.s * 1.25) {
      this.cam.jump({ x: s.cx, y: this.focusY(), z: s.cz, s: want });
      this.userMoved = true;
    }
  }

  setLimits() {
    const b = this.site.getBounds();
    const L = this.cam.limits;
    const span = Math.max(b.max.x - b.min.x, b.max.z - b.min.z);
    Object.assign(L, {
      elMin: this.angles.min * DEG, elMax: this.angles.max * DEG,
      x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z, y0: this.okff - 4, y1: this.okff + 14,
    });
    if (this.iso) Object.assign(L, { sMin: 0.004, sMax: (span * 1.3) / Math.max(200, Math.min(this.w, this.h)) });
    else Object.assign(L, { sMin: 2.5, sMax: Math.max(60, span * 1.5) });
    this.center = b.getCenter(new THREE.Vector3());
  }

  // ---------------------------------------------------------------- Kamerabefehle
  move(framing, ms) {
    this.userMoved = false;
    this.framing = framing;
    if (this.zero) return;
    this.cam.animate(framing(), ms);
    this.requestFrame();
  }
  home() {
    this.elBeforeCut = null;
    this.move(() => this.homePose());
  }
  topView() {
    // Ausgerichtet wie die Plan-Ansicht: Lageplan nach der Welt, Grundrisse mit der Dautengasse links
    const az = this.level === 'full' ? 0 : this.placement.rotationY;
    // Lageplan mit Umfeld (nur Dach wäre nichtssagend), Grundrisse groß
    const margin = () => {
      if (this.level !== 'full' || this.scope === 'house') return this.margin();
      return Math.min(this.w, this.h) < 600 ? 2.5 : 5;
    };
    this.move(() => this.fitPose(az, this.angles.top * DEG, margin()));
  }
  // Luftbild: ringsum mehr Grundstück, auf schmalen Bildschirmen weniger, sonst wird das Haus winzig
  presetMargin(name) {
    if (name !== 'air') return this.margin();
    return Math.min(this.w, this.h) < 600 ? 4 : 9;
  }
  setViewpoint(name) {
    if (!this.angles.presets[name] || this.zero) return;
    const pose = this.viewpointPose(name);
    this.userMoved = false;
    this.framing = () => this.fitPose(pose.az, pose.el, this.presetMargin(name));
    this.cam.animate(pose, 800);
    this.requestFrame();
  }
  // Vorgabe-Standpunkt prüfen und bei Verdeckung etwas höher oder seitlich versetzen
  viewpointPose(name) {
    const [az, el] = this.angles.presets[name];
    const margin = this.presetMargin(name);
    let best = null;
    for (const [da, de] of DODGE) {
      const pose = this.fitPose((az + da) * DEG, (el + de) * DEG, margin);
      const score = this.obstruction(pose);
      if (!best || score < best.score - 0.02) best = { pose, score };
      if (score <= 0.06) break;
    }
    this.viewAngle = null; // Nachbarn wieder nach der tatsächlichen Blickrichtung schalten
    this.needs = true;
    return best.pose;
  }
  // Anteil der Fassadenpunkte, die von der Umgebung verdeckt werden (0 = freie Sicht)
  obstruction(pose) {
    if (this.scope === 'house') return 0;
    const eye = this.cam.eye(pose);
    const { length: L, width: W } = SPEC.footprint;
    if (!this.iso) {
      // Kamera nicht in ein Nachbarhaus stellen
      const inside = this.cfg.buildings.some((b) => ptInPoly([eye.x, eye.z], b.points.map((p) => [p[0], p[2]]))
        && eye.y < Math.min(...b.points.map((p) => p[1])) + 9);
      if (inside) return 1;
    }
    const angle = this.iso ? pose.az : Math.atan2(eye.x - this.placement.center[0], eye.z - this.placement.center[2]);
    this.setViewDirection(Math.sin(angle), Math.cos(angle), pose.el);
    this.site.group.updateMatrixWorld(true);
    const meshes = visibleMeshes(this.site.group);
    const { cos, sin } = this.tf;
    const dir = [Math.sin(angle) * cos - Math.cos(angle) * sin, Math.sin(angle) * sin + Math.cos(angle) * cos]; // lokal
    const heights = isCut(this.level) ? [0.4, 1.0] : [0.6, 2.2, 4.4];
    const samples = [];
    for (const side of SIDES) {
      const [nx, nz] = SIDE_NORMAL[side];
      if (nx * dir[0] + nz * dir[1] < 0.3) continue;
      for (const f of [-0.38, 0, 0.38]) {
        for (const y of heights) {
          const [x, z] = this.tf.toWorldXZ(nx ? nx * (L / 2 + 0.05) : f * L, nz ? nz * (W / 2 + 0.05) : f * W);
          samples.push(new THREE.Vector3(x, this.okff + y + (this.level === 'og' ? 3 : 0), z));
        }
      }
    }
    const back = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
    viewBasis(pose.az, pose.el, back, right, up);
    const origin = new THREE.Vector3(), ray = new THREE.Vector3();
    let blocked = 0;
    for (const s of samples) {
      if (this.iso) origin.copy(s).addScaledVector(back, 60); // Parallelstrahlen
      else origin.copy(eye);
      const reach = ray.subVectors(s, origin).length();
      this.raycaster.set(origin, ray.normalize());
      this.raycaster.camera = this.cam.camera;
      this.raycaster.far = reach - 0.4;
      if (this.raycaster.intersectObjects(meshes, false).some(isOpaque)) blocked++;
    }
    this.raycaster.far = Infinity;
    return samples.length ? blocked / samples.length : 0;
  }

  focusHouse() {
    const az = this.cam.goal.az, el = Math.max(this.cam.goal.el, 25 * DEG);
    this.move(() => this.fitPose(az, el));
  }
  focusOn(points) {
    if (!points?.length || this.zero) return;
    const box = new THREE.Box3();
    for (const p of points) box.expandByPoint(new THREE.Vector3(p[0], p[1], p[2]));
    const size = box.getSize(new THREE.Vector3());
    box.expandByScalar(Math.max(1.2, 0.2 * Math.max(size.x, size.y, size.z)));
    const corners = [];
    for (let i = 0; i < 8; i++) {
      corners.push(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
    }
    this.userMoved = true;
    this.cam.animate(this.cam.fit(corners, {
      az: this.cam.goal.az, el: Math.max(this.cam.goal.el, 35 * DEG), area: this.area(), y: (box.min.y + box.max.y) / 2,
    }));
    this.requestFrame();
  }
  zoomBy(factor) { this.zoomAt(1 / factor, this.w / 2, this.h / 2, 0.09); } // > 1 vergrößert
  panBy(fx, fy) {
    this.userMoved = true;
    this.cam.grab(0.09);
    this.cam.pan(-fx * this.w, -fy * this.w); // Blick wandert, Inhalt also entgegengesetzt
    this.requestFrame();
  }
  rotateBy(step) {
    this.userMoved = true;
    this.cam.animate({ az: this.cam.goal.az + Math.sign(step) * 45 * DEG }, 520, false);
    this.requestFrame();
  }
  zoomAt(k, sx, sy, tau = 0.06) {
    if (this.zero || !(k > 0)) return;
    this.userMoved = true;
    this.cam.grab(tau);
    const g = this.cam.goal, before = g.s;
    if (this.iso) this.cam.zoomAt(k, sx, sy);
    else this.cam.zoomAt(k, sx, sy, this.anchorAt(sx, sy));
    // Beim Herauszoomen wandert das Grundstück in die Mitte, sonst bliebe es am Bildrand hängen
    const rest = this.cam.limits.sMax - before;
    if (g.s > before && rest > 0) {
      const t = ((g.s - before) / rest) ** 1.5;
      this.cam.move((this.center.x - g.x) * t, 0, (this.center.z - g.z) * t);
    }
    this.requestFrame();
  }
  // Weltpunkt unter dem Zeiger; während eines Zoomschwungs wird derselbe wiederverwendet
  anchorAt(sx, sy) {
    const now = performance.now(), a = this.anchor;
    if (a && now - a.t < 450 && Math.hypot(sx - a.sx, sy - a.sy) < 30) { a.t = now; return a.point; }
    const r = this.canvas.getBoundingClientRect();
    const point = this.hitAt(r.left + sx, r.top + sy)?.point ?? null;
    this.anchor = { t: now, sx, sy, point };
    return point;
  }

  getViewState() {
    if (this.zero && !this.sized) return { ...this.opts.initial };
    const g = this.cam.goal;
    return { cx: g.x, cz: g.z, mpp: this.cam.metersPerPixel(g.s), azimuth: wrapAngle(g.az) };
  }
  setViewState(s) {
    if (!s) return;
    const apply = () => {
      const next = {};
      if (Number.isFinite(s.azimuth)) next.az = s.azimuth;
      if (Number.isFinite(s.cx) && Number.isFinite(s.cz)) Object.assign(next, { x: s.cx, y: this.focusY(), z: s.cz });
      if (s.mpp > 0) next.s = this.cam.scaleFor(s.mpp);
      this.cam.jump(next);
      this.userMoved = true;
    };
    if (this.zero) this.pendingPose = apply;
    else { apply(); this.requestFrame(); }
  }
  metersPerPixel() { return this.cam.metersPerPixel(); }

  // ---------------------------------------------------------------- Tasten
  keyDown(code) {
    if (!MOVE_KEYS.has(code)) return false;
    if (!this.keys.has(code)) {
      this.keys.add(code);
      this.requestFrame();
    }
    return !code.startsWith('Shift');
  }
  keyUp(code) { this.keys.delete(code); }
  clearKeys() { this.keys.clear(); }
  // WASD/Pfeile schieben, Q/E: in 3D senken/heben, in 2,5D drehen; Umschalt schneller
  moveByKeys(dt) {
    const down = (...codes) => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    const forward = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown');
    const side = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
    const lift = down('KeyE') - down('KeyQ');
    if (!forward && !side && !lift) return false;
    const fast = down('ShiftLeft', 'ShiftRight') ? 3 : 1;
    const g = this.cam.goal;
    const speed = Math.max(3, this.iso ? g.s * this.w * 0.4 : g.s * 0.55) * fast * dt;
    this.userMoved = true;
    this.cam.grab(0.07);
    this.cam.move(
      (-Math.sin(g.az) * forward + Math.cos(g.az) * side) * speed,
      this.iso ? 0 : lift * speed * 0.6,
      (-Math.cos(g.az) * forward - Math.sin(g.az) * side) * speed,
    );
    if (this.iso && lift) this.cam.rotate(lift * 70 * DEG * fast * dt, 0);
    return true;
  }

  // ---------------------------------------------------------------- Messen
  buildProjection() {
    const self = this, M = this.matrix;
    this.proj = {
      get w() { return self.w; },
      get h() { return self.h; },
      get near() { return self.iso ? 0.01 : self.cam.camera.near * 1.01; },
      margin: 48,
      topDown: false,
      // Namen und Längen vom Haus fernhalten (ui/overlay.js)
      occluder: () => self.houseFaces(),
      obstacles: () => self.houseObstacles(),
      toClip(p, out = [0, 0, 0, 1]) {
        const e = M.elements, x = p[0], y = p[1], z = p[2];
        out[0] = e[0] * x + e[4] * y + e[8] * z + e[12];
        out[1] = e[1] * x + e[5] * y + e[9] * z + e[13];
        out[2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        out[3] = e[3] * x + e[7] * y + e[11] * z + e[15];
        return out;
      },
      // Parallelbild ohne Kameraabstand: gleichwertiger Abstand aus dem Maßstab (wie in der Plan-Ansicht)
      labelDist(p) {
        if (self.iso) return self.cam.pose.s * self.h * 0.866;
        const c = self.cam.camera.position;
        return Math.hypot(p[0] - c.x, p[1] - c.y, p[2] - c.z);
      },
    };
    this.sampler = {
      kind: 'surface',
      title: 'Höhenprofil (Haus und Gelände von oben)',
      sampleMany: async (points, topY) => this.sampleHeights(points, topY),
    };
  }

  // Sichtbare Außenflächen des Hauses je Stand (Welt); ihre Vereinigung ist der Umriss im Bild.
  // Schnitt: Die weggelassenen Vorderwände ändern den Umriss nicht – Boden und Rückwände füllen ihn.
  houseFaces() {
    if (this.disposed || !this.houseRoot.visible) return [];
    const { footprint: { length: L, width: W, envelope3DLocal: env }, heights: h, entrances: { side } } = SPEC;
    const x = L / 2, z = W / 2;
    this.houseRoot.updateMatrixWorld();
    const v = new THREE.Vector3();
    const at = (lx, y, lz) => v.set(lx, y, lz).applyMatrix4(this.houseRoot.matrixWorld).toArray();
    const foot = (lx, lz) => { // Sockel unten: an der Geländehöhe
      const [wx, wz] = this.tf.toWorldXZ(lx, lz), g = this.ground.sample(wx, wz);
      return [wx, g.error ? this.placement.center[1] - 0.4 : g.y, wz];
    };
    const corners = [[-x, -z], [x, -z], [x, z], [-x, z]];
    const walls = (tops) => corners.map((c, i) => {
      const d = corners[(i + 1) % 4];
      return [foot(...c), foot(...d), at(d[0], tops[(i + 1) % 4], d[1]), at(c[0], tops[i], c[1])];
    });
    // Außentreppe am Hof (in jedem Stand sichtbar): Geländerebene und Lauffläche
    const u = (p) => p - x, deep = side.landing.v1 - z, low = -side.stair.risers * side.stair.riseM;
    const { box } = side.stair, { landing } = side;
    const stair = [
      [at(u(landing.u1), low, deep), at(u(box.u0), low, deep), at(u(box.u0), low + 1, deep), at(u(landing.u0), 1, deep), at(u(landing.u1), 1, deep)],
      [at(u(box.u0), low, z), at(u(landing.u0), 0, z), at(u(landing.u1), 0, z), at(u(landing.u1), 0, deep), at(u(landing.u0), 0, deep), at(u(box.u0), low, deep)],
    ];
    if (this.level !== 'full') {
      const top = this.level === 'cutaway' ? h.eaveWallY : SPEC.levels[this.level].yFloor + CUT_HEIGHT;
      return [...walls([top, top, top, top]), corners.map(([a, b]) => at(a, top, b)), ...stair];
    }
    const yb = h.eaveBoundaryTopY, yh = h.eaveHofTopY, yr = h.ridgeCapTopY;
    const gable = (lx) => [foot(lx, -z), foot(lx, z), at(lx, yh, z), at(lx, yr, 0), at(lx, yb, -z)];
    return [
      ...walls([yb, yb, yh, yh]), gable(-x), gable(x),
      [at(-x, yb, -z), at(x, yb, -z), at(x, yr, 0), at(-x, yr, 0)],
      [at(-x, yr, 0), at(x, yr, 0), at(x, yh, env.maxZ), at(-x, yh, env.maxZ)],
      ...stair,
    ];
  }

  // Derselbe Umriss als weiche Kästen in waagerechten Streifen: Flurstücksnamen weichen dem Haus aus,
  // nicht den leeren Ecken eines großen Umrisskastens
  houseObstacles() {
    const { w, h, near } = this.proj, c = [0, 0, 0, 1];
    const polys = [];
    let y0 = Infinity, y1 = -Infinity;
    for (const face of this.houseFaces()) {
      const poly = face.map((p) => {
        this.proj.toClip(p, c);
        return c[3] < near ? null : [(c[0] / c[3] + 1) * w / 2, (1 - c[1] / c[3]) * h / 2];
      });
      if (poly.includes(null)) continue;
      for (const [, y] of poly) { y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      polys.push(poly);
    }
    const rows = 8, dy = (y1 - y0) / rows, out = [];
    let area = 0;
    for (let i = 0; polys.length && i < rows; i++) {
      const y = y0 + (i + 0.5) * dy;
      let a = Infinity, b = -Infinity;
      for (const poly of polys) {
        for (let k = 0, j = poly.length - 1; k < poly.length; j = k++) {
          const [ax, ay] = poly[j], [bx, by] = poly[k];
          if ((ay > y) === (by > y)) continue;
          const x = ax + ((bx - ax) * (y - ay)) / (by - ay);
          a = Math.min(a, x); b = Math.max(b, x);
        }
      }
      if (!(b > a)) continue;
      out.push([a, y0 + i * dy, b - a, dy, true]);
      area += Math.max(0, Math.min(b, w) - Math.max(a, 0)) * Math.max(0, Math.min(y0 + (i + 1) * dy, h) - Math.max(y0 + i * dy, 0));
    }
    // ganz nah am Haus würde sonst jede Beschriftung verschwinden
    return area > 0.5 * w * h ? [] : out;
  }

  underHouse(x, z, extra = 0) {
    const [lx, lz] = this.tf.toLocalXZ(x, z);
    const { length: L, width: W } = SPEC.footprint;
    return this.houseRoot.visible && Math.abs(lx) <= L / 2 + extra && lz >= -W / 2 - extra && lz <= W / 2 + extra;
  }

  sampleHeights(points, topY) {
    if (this.disposed) throw new Error('Ansicht wurde geschlossen');
    this.houseRoot.updateMatrixWorld(true);
    const meshes = visibleMeshes(this.houseRoot);
    const bounds = this.site.getBounds();
    const origin = new THREE.Vector3(), down = new THREE.Vector3(0, -1, 0);
    return points.map(([x, z]) => {
      const g = this.ground.sample(x, z);
      if (g.error && (x < bounds.min.x || x > bounds.max.x || z < bounds.min.z || z > bounds.max.z)) return null;
      const inside = this.underHouse(x, z, 0.55); // mit Dachüberstand
      // Unter dem Haus ist das dargestellte Gelände abgesenkt: dort gilt das Bodenraster
      let y = !g.error && this.underHouse(x, z) ? g.y : this.site.groundHeight(x, z);
      let q = g.error ? 1 : g.q;
      if (inside) {
        this.raycaster.set(origin.set(x, topY, z), down);
        this.raycaster.camera = this.cam.camera;
        const hit = this.raycaster.intersectObjects(meshes, false).find(isShown);
        if (hit && hit.point.y > y) { y = hit.point.y; q = 2; }
      }
      return { y, q };
    });
  }

  // Nächster Treffer unter dem Bildschirmpunkt: 'house', 'ground' oder 'object' (Umgebung über dem Boden)
  hitAt(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, 1 - ((clientY - r.top) / r.height) * 2);
    this.cam.camera.updateMatrixWorld();
    this.houseRoot.updateMatrixWorld(true);
    this.site.group.updateMatrixWorld(true);
    this.raycaster.setFromCamera(ndc, this.cam.camera);
    const house = this.raycaster.intersectObjects(visibleMeshes(this.houseRoot), false).find(isShown);
    const site = this.raycaster.intersectObjects(visibleMeshes(this.site.group), false).find(isOpaque);
    if (house && (!site || house.distance <= site.distance + 0.02)) return { point: house.point, distance: house.distance, kind: 'house' };
    if (!site) return null;
    const above = site.point.y - this.site.groundHeight(site.point.x, site.point.z);
    return { point: site.point, distance: site.distance, kind: above > 0.35 ? 'object' : 'ground' };
  }

  async pickAt(clientX, clientY) {
    if (this.disposed) throw new Error('Messen abgebrochen (Ansicht geschlossen)');
    if (this.lost) return { error: 'Die Ansicht wurde vom Gerät beendet – bitte neu öffnen.' };
    const hit = this.hitAt(clientX, clientY);
    if (!hit) return { error: 'Hier ist nichts zu treffen – bitte auf das Haus oder das Gelände tippen.' };
    if (hit.kind === 'object') {
      return { error: 'Nachbarhäuser, Bewuchs und Zäune sind nur schematisch dargestellt – bitte auf das Haus oder das Gelände tippen.' };
    }
    const { x, y, z } = hit.point;
    if (hit.kind === 'house') return { point: [x, y, z], src: 'h', dist: hit.distance };
    const g = this.ground.sample(x, z);
    return { point: [x, !g.error && this.underHouse(x, z) ? g.y : y, z], src: !g.error && g.q === 2 ? 'g' : 'e', dist: hit.distance };
  }

  // Doppeltipp im Werkzeug „Bewegen“: Stelle in die Mitte holen und näher heran
  doubleAt(clientX, clientY) {
    const hit = this.disposed || this.lost ? null : this.hitAt(clientX, clientY);
    if (!hit) return;
    const { x, y, z } = hit.point;
    this.userMoved = true;
    this.cam.animate({ x, y, z, s: (this.iso ? this.cam.goal.s : hit.distance) * 0.6 }, 480);
    this.requestFrame();
  }

  // ---------------------------------------------------------------- Zeichnen
  resize() {
    if (this.disposed) return false;
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (!w || !h) {
      this.zero = true;
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.keys.clear();
      return false;
    }
    const ratio = Math.min(devicePixelRatio || 1, this.maxPixelRatio);
    if (!this.zero && w === this.w && h === this.h && ratio === this.ratio) return false;
    this.zero = false;
    this.sized = true;
    Object.assign(this, { w, h, ratio });
    this.cam.setSize(w, h);
    this.setLimits();
    this.rig.setSize(w, h, ratio);
    if (this.pendingPose) { this.pendingPose(); this.pendingPose = null; }
    else if (!this.userMoved) this.cam.jump(this.framing());
    this.poseKey = null;
    this.announce = true;
    this.needs = true;
    return true;
  }

  requestOverlay() { this.overlayNeeds = true; this.requestFrame(); }
  requestRender() { this.needs = true; this.requestFrame(); }
  requestFrame() {
    if (!this.raf) this.lastT = performance.now() - 16;
    this.schedule();
  }
  schedule() {
    if (this.raf || this.disposed || this.lost || this.zero || this.suspended || document.hidden) return;
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }

  frame(now) {
    this.raf = 0;
    if (this.disposed || this.lost || this.zero || this.suspended) return;
    const dt = clamp((now - this.lastT) / 1000, 0.001, 0.05);
    this.lastT = now;
    const byKeys = this.moveByKeys(dt);
    this.cam.update(now, dt);
    if (!this.iso) this.keepAboveGround();
    const p = this.cam.pose;
    const key = `${p.x},${p.y},${p.z},${p.az},${p.el},${p.s}`;
    const moved = key !== this.poseKey;
    if (moved) {
      this.poseKey = key;
      this.cam.apply();
      const camera = this.cam.camera;
      this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    }
    if (this.announce) {
      this.announce = false;
      this.hooks.onResize?.(this.w, this.h);
      this.status();
      this.overlayNeeds = true;
    }
    if (moved || this.needs) {
      this.needs = false;
      this.updateViewDirection();
      this.rig.render(this.cam.camera);
      this.stats.renders++;
    }
    if (moved || this.overlayNeeds) {
      this.overlayNeeds = false;
      this.hooks.onFrame?.();
    }
    if (this.disposed) return; // ein Hook darf die Ansicht schließen
    if (byKeys || this.cam.moving) {
      this.inMotion = true;
      this.schedule();
    } else if (this.inMotion) {
      this.inMotion = false;
      this.hooks.onViewChange?.();
    }
  }

  // Die 3D-Kamera taucht nie ins Gelände: Höhenwinkel (notfalls Drehpunkt) anheben
  keepAboveGround() {
    const cam = this.cam;
    for (const p of [cam.pose, cam.goal]) {
      for (let i = 0; i < 2; i++) {
        const eye = cam.eye(p);
        const min = this.site.groundHeight(eye.x, eye.z) + EYE_CLEAR;
        if (!(eye.y < min - 1e-4)) break;
        const sin = (min - p.y) / p.s;
        if (sin <= Math.sin(cam.limits.elMax)) p.el = Math.asin(Math.max(-1, sin));
        else { p.el = cam.limits.elMax; p.y = min - p.s * Math.sin(p.el); }
      }
    }
  }

  status() {
    const name = this.iso ? '2,5D-Ansicht' : '3D-Ansicht';
    this.hooks.onStatus?.(this.scope === 'house' ? `${name} · nur Haus` : name);
  }

  // ---------------------------------------------------------------- Eingaben
  listen() {
    const signal = this.ac.signal;
    const canvas = this.canvas;
    const local = (x, y) => { const r = canvas.getBoundingClientRect(); return [x - r.left, y - r.top]; };
    const user = (tau) => { this.userMoved = true; this.cam.grab(tau); this.requestFrame(); };
    attachGestures(canvas, {
      down: () => { this.cam.stop(); this.requestFrame(); },
      rotate: (dx, dy) => { user(0.035); this.cam.rotate(-dx * ROTATE_PER_PX, dy * TILT_PER_PX); },
      pan: (dx, dy) => { user(0.03); this.cam.pan(dx, dy); },
      zoom: (k, x, y) => this.zoomAt(k, ...local(x, y)),
      release: (mode, vx, vy) => {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const cap = Math.min(1, GLIDE_MAX / Math.hypot(vx, vy));
        vx *= cap;
        vy *= cap;
        user(GLIDE);
        if (mode === 'rotate') this.cam.rotate(-vx * ROTATE_PER_PX * GLIDE, vy * TILT_PER_PX * GLIDE);
        else this.cam.pan(vx * GLIDE, vy * GLIDE);
      },
      tap: (x, y, touch, alt) => this.hooks.onTap?.(x, y, touch, alt),
      double: (x, y) => this.hooks.onDouble?.(x, y),
      hover: (x, y, alt) => this.hooks.onHover?.(x, y, alt),
      leave: () => this.hooks.onLeave?.(),
    }, signal);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.disposed) return; // eigenes forceContextLoss() beim Schließen
      this.lost = true;
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.hooks.toast?.('Die Grafik der Ansicht wurde vom Gerät beendet (vermutlich zu wenig Grafikspeicher). Bitte die Ansicht neu öffnen.', 8000, true);
      this.hooks.onContextLost?.(this);
    }, { signal });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.requestRender(); }, { signal });
    document.addEventListener('visibilitychange', () => {
      this.keys.clear();
      if (document.hidden) { cancelAnimationFrame(this.raf); this.raf = 0; }
      else this.requestRender();
    }, { signal });
  }

  // ---------------------------------------------------------------- Lebenszyklus
  suspend() {
    this.suspended = true;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.keys.clear();
    this.cam.stop();
    this.el.style.display = 'none';
  }
  resume() {
    if (this.disposed) return;
    this.suspended = false;
    this.el.style.display = '';
    this.zero = true; // Größe neu lesen und melden
    this.resize();
    this.requestRender();
  }

  dispose() {
    if (this.disposed) return [];
    this.disposed = true;
    const errors = [];
    const step = (name, fn) => {
      try { fn(); } catch (err) {
        console.error(`Freigabe der ${this.iso ? '2,5D' : '3D'}-Ansicht, Schritt „${name}“:`, err);
        errors.push(`${name}: ${err.message}`);
      }
    };
    step('Bildschleife', () => { cancelAnimationFrame(this.raf); this.raf = 0; });
    step('Eingaben', () => { this.ac.abort(); this.ro?.disconnect(); this.keys.clear(); });
    step('Haus', () => this.house?.dispose());
    step('Gelände', () => this.site?.dispose());
    step('Materialien', () => this.materials?.dispose());
    step('Renderer', () => this.rig?.dispose());
    step('Fläche', () => this.el?.remove());
    step('Verweise', () => {
      for (const key of ['house', 'houseRoot', 'site', 'materials', 'rig', 'canvas', 'el', 'sampler', 'raycaster', 'anchor', 'framing', 'pendingPose']) this[key] = null;
    });
    return errors;
  }
}
