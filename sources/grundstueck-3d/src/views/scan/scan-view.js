// Scan-Ansicht: Gaussian Splat des Grundstücks (Spark) mit dem neuen Haus darin.
// Gerendert wird nur bei Bedarf (Kamerabewegung, Spark meldet fertige Sortierung, Zustandswechsel).
// Aufgeteilt in: tier-loader (Laden), splat-fx (Haus im Scan freistellen), house-layer, ground-layer,
// camera, input, pick-service, sky, context-loss.
import * as THREE from 'three';
import { SparkRenderer } from '@sparkjsdev/spark';
import { HOUSE_SPEC } from '../../house/spec.js';
import { computeSitePlacement } from '../../core/site.js';
import { loadGround } from '../../core/ground.js';
import { INT } from '../../core/format.js';
import { contextLostError, createDisposeTracker, guardReadback } from './context-loss.js';
import { loadSplatMesh, eitherSignal } from './tier-loader.js';
import { createSplatFx } from './splat-fx.js';
import { createHouseLayer, SUN } from './house-layer.js';
import { createGroundLayer } from './ground-layer.js';
import { createCameraRig } from './camera.js';
import { attachInput } from './input.js';
import { createPickService } from './pick-service.js';
import { createSkies, createEnvironment } from './sky.js';
import { analyzeScan } from './scan-analysis.js';

export { contextLostError } from './context-loss.js';

const DOWN = new THREE.Vector3(0, -1, 0);
const sameFile = (a, b) => a.file === b.file && a.ext === b.ext;

function sparkParams(r) {
  const { maxStdDev, minAlpha, minPixelRadius, maxPixelRadius, clipXY, minSortIntervalMs } = r;
  return { maxStdDev, minAlpha, minPixelRadius, maxPixelRadius, clipXY, minSortIntervalMs };
}

/*
 * opts wie in ARCHITECTURE.md. Bei state.scope === 'house' wird kein Splat heruntergeladen.
 * Die Ansicht wird erst sichtbar, wenn das Laden fertig ist; bis dahin bleibt darunter alles bedienbar.
 */
export async function createScanView(opts) {
  const ground = (await opts.ground) ?? await loadGround(opts.cfg, opts.base);
  const view = new ScanView(opts, ground);
  try {
    view.init();
    if (view.state.scope !== 'house') await view.load(view.tier, opts.signal, opts.onProgress);
    if (opts.signal?.aborted) throw new DOMException('3D-Laden abgebrochen', 'AbortError');
    if (view.lost) throw contextLostError();
    view.show();
  } catch (err) {
    view.dispose();
    throw err;
  }
  return view;
}

class ScanView {
  constructor(opts, ground) {
    this.kind = 'scan';
    this.overlayLines = true; // Grenzen, Gebäude und Kanal zeichnet das SVG-Overlay
    this.opts = opts;
    this.cfg = opts.cfg;
    this.base = opts.base;
    this.hooks = opts.hooks;
    this.stats = opts.stats ?? { renders: 0 };
    this.ground = ground;
    this.tier = opts.tier;
    const s = opts.state ?? {};
    this.state = { level: s.level ?? 'full', scope: s.scope ?? 'site', layers: { house: true, vegetation: true, furniture: true, ...s.layers } };
    this.placement = opts.placement
      ?? computeSitePlacement(this.cfg, ground, HOUSE_SPEC, this.cfg.sewer.corridor_m);
    this.tracker = createDisposeTracker();
    // Kontextverlust bricht jedes laufende Laden ab (Download, Entpacken)
    this.lossAc = new AbortController();
    this.lossP = new Promise((_, reject) => { this.lossAc.signal.addEventListener('abort', () => reject(contextLostError()), { once: true }); });
    this.lossP.catch(() => {}); // wird nur über Promise.race beim Laden ausgewertet
    this.ac = new AbortController();
    this.live = false;       // erst nach dem Laden sichtbar
    this.suspended = false;
    this.zero = true;        // Größe 0 (Tab ausgeblendet): nicht rendern, beim nächsten Layout weiter
    this.raf = 0;
    this.needs = true;
    this.overlayNeeds = true;
    this.inMotion = false;
    this.lastT = performance.now();
    this.mesh = null;        // die App erkennt am Feld `mesh`, ob der Splat geladen ist
    this.lost = false;
    this.lastCam = new Float64Array(32);
    this.centerDepth = null;
    this.depthGen = 0;
  }

  init() {
    const { host } = this.opts;
    const sig = { signal: this.ac.signal };
    const el = document.createElement('div');
    el.className = 'view-scan';
    el.style.cssText = 'position:absolute;inset:0;overflow:hidden;visibility:hidden';
    const canvas = document.createElement('canvas');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', 'Scan des Grundstücks mit dem geplanten Haus');
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
    this.el = el;
    this.canvas = canvas;
    // Kontext zuerst am noch nicht eingehängten Canvas anlegen: Schlägt das fehl, bleibt nichts im DOM.
    const tier = this.tier;
    const renderer = this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: tier.id !== 'niedrig', // die Hauskanten brauchen Glättung, Splats nicht
      powerPreference: tier.id === 'max' || tier.id === 'hoch' ? 'high-performance' : 'default',
    });
    guardReadback(renderer);
    renderer.toneMapping = THREE.ACESFilmicToneMapping; // wie im Modell; Spark bleibt unverändert
    renderer.toneMappingExposure = 0.9;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false; // Schatten nur neu rechnen, wenn sich das Haus ändert
    el.append(canvas);
    host.prepend(el); // unter Overlay und Bedienelementen

    this.scene = new THREE.Scene();
    this.skies = createSkies(this.cfg.background);
    this.tracker.run(() => { this.environment = createEnvironment(renderer, SUN); });
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = 0.92;

    const spec = HOUSE_SPEC;
    this.fx = createSplatFx({ spec, placement: this.placement, ground: this.ground, sunWorld: SUN });
    this.house = createHouseLayer({
      scene: this.scene, renderer, cfg: this.cfg, spec, placement: this.placement, ground: this.ground,
      quality: tier.id === 'niedrig' ? 'low' : 'high',
    });
    this.groundLayer = createGroundLayer({ spec, placement: this.placement, grid: this.fx.grid });
    this.scene.add(this.groundLayer.mesh);
    this.spark = this.makeSpark(tier);
    this.picks = createPickService({ cfg: this.cfg, hooks: this.hooks, onReady: () => this.scheduleCenterDepth() });

    this.cam = createCameraRig({
      canvas, cfg: this.cfg, ground: this.ground, spec, placement: this.placement,
      pad: () => this.hooks.fitPad?.(),
      onChange: () => this.requestRender(),
      onStart: () => { this.setMotion(true); this.requestRender(); },
    });
    this.camera = this.cam.camera;
    this.controls = this.cam.controls;
    this.makeProj();
    this.makeSamplers();
    this.applyState();

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.disposed) return; // eigener forceContextLoss() in dispose()
      console.error(`webglcontextlost (Stufe ${this.tier.id}, ${this.live ? 'aktiv' : 'beim Laden'})`);
      cancelAnimationFrame(this.raf); this.raf = 0;
      this.lost = true;
      this.lossAc.abort(); // laufendes Laden scheitert mit ContextLostError
      // noch nicht sichtbar: createScanView wirft. Sichtbar: die App meldet es.
      if (this.live) this.hooks.onContextLost?.(this);
    }, sig);
    attachInput(canvas, { hooks: this.hooks, onDown: () => this.cam.stop() }, this.ac.signal);
    document.addEventListener('visibilitychange', () => {
      this.cam.clearKeys();
      if (document.hidden) { cancelAnimationFrame(this.raf); this.raf = 0; this.cam.stop(); } else this.requestRender();
    }, sig);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(host);
    this.resize(); // bei Größe 0: wartet auf den ResizeObserver

    const self = this;
    window.__viewer = {
      THREE, view: this, scene: this.scene, camera: this.camera, controls: this.controls, renderer,
      get spark() { return self.spark; }, get mesh() { return self.mesh; }, get picker() { return self.picks?.picker; },
      get house() { return self.house; },
      requestRender: () => this.requestRender(), pickAt: (x, y, multi) => this.pickAt(x, y, { multi }),
    };
  }

  show() {
    this.live = true;
    this.el.style.visibility = '';
    this.resize();
    this.updateSceneStatus();
    this.requestRender();
    this.requestOverlay();
  }

  suspend() {
    this.suspended = true;
    this.el.style.visibility = 'hidden';
    this.cam.clearKeys();
    this.cam.stop();
    cancelAnimationFrame(this.raf); this.raf = 0;
    clearTimeout(this.idleTimer);
    this.setMotion(false);
  }
  resume() {
    this.suspended = false;
    this.el.style.visibility = this.live ? '' : 'hidden';
    this.resize();
    this.updateSceneStatus();
    this.requestRender();
    this.requestOverlay();
  }

  // ---------------------------------------------------------------- Zustand
  get houseIsolated() { return this.state.scope === 'house'; }
  get houseShown() { return this.houseIsolated || this.state.layers.house !== false; }
  get splatsShown() { return !!this.mesh && !this.houseIsolated; }

  setState(next = {}) {
    const prev = { level: this.state.level, scope: this.state.scope, house: this.houseShown };
    if (next.level) this.state.level = next.level;
    if (next.scope) this.state.scope = next.scope;
    if (next.layers) Object.assign(this.state.layers, next.layers);
    if (next.placement && next.placement !== this.placement) {
      this.placement = next.placement;
      this.house.setPlacement(next.placement);
      this.fx.setPlacement(next.placement);
      this.cam.setPlacement(next.placement);
      this.groundLayer.set(this.houseIsolated ? 'studio' : 'site', next.placement);
    }
    this.applyState();
    const levelChanged = prev.level !== this.state.level;
    if (this.cam.aimed && (levelChanged || (prev.scope !== this.state.scope && this.houseIsolated) || (!prev.house && this.houseShown))) {
      this.cam.focusHouse(this.house.bounds(this.state.level), this.state.level);
    }
    // Wechsel aufs Grundstück ohne geladenen Scan: nachladen (ein setTier der App hat Vorrang)
    if (prev.scope === 'house' && !this.houseIsolated && !this.mesh && !this.loadAc) {
      this.setTier(this.tier, { onProgress: this.opts.onProgress }).catch((err) => {
        if (this.disposed || err.name === 'AbortError') return;
        console.error(err);
        this.hooks.toast?.(`Der Scan konnte nicht geladen werden: ${err.message}`, 6000, true);
      });
    }
  }

  applyState() {
    const { layers, level } = this.state;
    const studio = this.houseIsolated, house = this.houseShown;
    const vegetationOff = layers.vegetation === false;
    this.scene.background = studio ? this.skies.studio : this.skies.site;
    this.house.visible = house;
    this.house.apply({ level, furniture: layers.furniture !== false, services: { water: !!layers.water, power: !!layers.power } });
    this.groundLayer.set(studio ? 'studio' : 'site');
    this.groundLayer.mesh.visible = house;
    this.fx.setMode({ house, vegetationOff, seeThrough: house && !vegetationOff ? 0.9 : 0, tone: house ? 1 : 0 });
    this.spark.visible = !studio;
    if (this.mesh) {
      this.mesh.visible = !studio;
      this.mesh.updateVersion();
      this.picks.setExclusion((mesh) => this.fx.maskSpec(mesh, { house, vegetationOff }), this.mesh);
    } else {
      this.picks.setExclusion((mesh) => this.fx.maskSpec(mesh, { house, vegetationOff }), null);
    }
    this.lastCam.fill(0); // Puppenhaus und Durchsicht hängen von der Blickrichtung ab
    this.centerDepth = null;
    this.depthGen++;
    this.updateSceneStatus();
    this.requestRender();
    this.requestOverlay();
  }

  updateSceneStatus() {
    if (!this.live || this.suspended) return;
    const text = this.houseIsolated ? 'Scan · nur das Haus'
      : this.mesh ? `Scan · ${this.tier.label} · ${INT.format(this.tier.count)} Splats` : 'Scan · kein Modell geladen';
    this.hooks.onStatus?.(text);
  }

  // ---------------------------------------------------------------- Laden
  makeSpark(tier) {
    const spark = new SparkRenderer({ renderer: this.renderer, onDirty: () => this.requestRender(), enableLod: false, ...sparkParams(tier.render) });
    spark.visible = !this.houseIsolated;
    this.scene.add(spark);
    return spark;
  }

  async load(tier, signal, onProgress) {
    if (this.lost) throw contextLostError();
    const ac = new AbortController();
    this.loadAc = ac;
    try {
      const mesh = await loadSplatMesh({
        base: this.base, tier, transform: this.cfg.transform, onProgress,
        signal: eitherSignal(eitherSignal(signal, ac.signal), this.lossAc.signal),
        lost: { promise: this.lossP, is: () => !!this.lost },
      });
      if (this.disposed || this.loadAc !== ac) {
        mesh.dispose();
        throw new DOMException('3D-Laden abgebrochen', 'AbortError');
      }
      // Dichte und Bodenfarbe einmal je Stufe auswerten
      const analysis = await analyzeScan(mesh, { grid: this.fx.grid, center: this.placement.center });
      if (this.disposed || this.loadAc !== ac || ac.signal.aborted || signal?.aborted || this.lost) {
        mesh.dispose();
        throw this.lost ? contextLostError() : new DOMException('3D-Laden abgebrochen', 'AbortError');
      }
      this.fx.setDensity(analysis.density);
      this.groundLayer.setColors(analysis.colors);
      mesh.worldModifiers = [this.fx.modifier];
      mesh.updateGenerator();
      this.scene.add(mesh);
      this.mesh = mesh;
      this.tier = tier;
      this.applyTier(tier);
      this.applyState();
    } catch (err) {
      // Abbruch durch den Kontextverlust ist kein Nutzerabbruch
      if (this.lost && err.name !== 'ContextLostError') throw contextLostError();
      throw err;
    } finally {
      if (this.loadAc === ac) this.loadAc = null;
    }
  }

  applyTier(tier) {
    const r = tier.render;
    this.tier = tier;
    this.inMotion = false;
    this.setRatio(r.pixelRatio);
    Object.assign(this.spark, sparkParams(r));
    if (this.mesh) {
      this.mesh.maxSh = r.maxSh;
      this.mesh.updateGenerator(); // nach Änderung von maxSh nötig
    }
    this.requestRender();
  }

  // Stufenwechsel. Andere Datei: Speicher zuerst freigeben, dann laden (Spitzenspeicher).
  async setTier(tier, { signal, onProgress } = {}) {
    if (this.lost) throw contextLostError();
    if (this.mesh && sameFile(this.tier, tier)) { this.applyTier(tier); this.updateSceneStatus(); return false; }
    this.loadAc?.abort();
    this.releaseMesh();
    this.scene.remove(this.spark);
    this.spark.dispose(); // Akkumulatoren, orderingTexture und Readback-Puffer wachsen nur
    this.spark = this.makeSpark(tier);
    this.tier = tier;
    await this.load(tier, signal, onProgress);
    return true;
  }

  releaseMesh() {
    if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); this.mesh = null; }
    this.depthGen++; // laufende Tiefenmessung der Bildmitte verwerfen
    this.picks.reset();
    this.centerDepth = null;
  }

  // ---------------------------------------------------------------- Antippen und Messen
  warmPicker() {
    // Fehler meldet der Picker selbst über onPickState('failed')
    if (this.splatsShown) this.picks.prepare(this.mesh, this.tier.count).then(null, () => {});
  }

  raysAt(clientX, clientY, multi) {
    const r = this.canvas.getBoundingClientRect();
    const offsets = multi ? [[0, 0], [1.5, 1.5], [-1.5, 1.5], [1.5, -1.5], [-1.5, -1.5]] : [[0, 0]];
    this.camera.updateMatrixWorld();
    const ray = new THREE.Raycaster();
    return offsets.map(([ox, oy]) => {
      const ndc = new THREE.Vector2(((clientX + ox - r.left) / r.width) * 2 - 1, -((clientY + oy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, this.camera);
      return ray.ray.clone();
    });
  }

  async pickAt(clientX, clientY, { multi = true } = {}) {
    const rays = this.raysAt(clientX, clientY, multi);
    let hit = null;
    if (this.splatsShown) {
      await this.picks.prepare(this.mesh, this.tier.count);
      const picker = this.picks.picker;
      if (this.disposed || !picker) throw new Error('Messen abgebrochen (3D geschlossen oder Qualität gewechselt)');
      hit = await picker.pick(rays);
      if (!this.splatsShown) return this.pickAt(clientX, clientY, { multi });
    }
    const house = this.house.hit(rays[0]);
    const splatDist = hit ? hit.point.distanceTo(this.camera.position) : Infinity;
    if (house && house.distance < splatDist + 0.03) {
      return { point: house.point.toArray(), src: 'h', spread: 0, scatter: 0, opacity: 1, dist: house.distance };
    }
    if (hit) return { point: hit.point.toArray(), src: 's', spread: hit.spread, scatter: hit.scatter, opacity: hit.opacity, dist: splatDist };
    // neben dem Haus, wo der Scan ausgeblendet ist: Höhe aus dem Bodenmodell
    const floor = this.groundHit(rays[0]);
    if (floor) return floor;
    return { error: 'An dieser Stelle ist keine Oberfläche erkennbar.' };
  }

  groundHit(ray) {
    const mesh = this.groundLayer.mesh;
    if (!mesh.visible) return null;
    const rc = new THREE.Raycaster();
    rc.ray.copy(ray);
    const h = rc.intersectObject(mesh, false)[0];
    if (!h) return null;
    const c = this.placement.center;
    if (Math.hypot(h.point.x - c[0], h.point.z - c[2]) > 12) return null;
    const g = this.ground.sample(h.point.x, h.point.z);
    if (g.error) return null;
    return { point: [h.point.x, g.y, h.point.z], src: g.q === 2 ? 'g' : 'e', spread: null, scatter: 0, opacity: 1, dist: h.distance };
  }

  // Doppelklick: Drehpunkt auf die Stelle
  async doubleAt(clientX, clientY) {
    const hit = await this.pickAt(clientX, clientY);
    if (hit.error) return;
    const t = new THREE.Vector3().fromArray(hit.point);
    const cam = this.camera.position;
    // Drehpunkt nicht höher legen, als es die Neigungsgrenze der Kamera zulässt
    const maxY = cam.y + Math.hypot(cam.x - t.x, cam.z - t.z) * Math.tan(this.controls.maxPolarAngle - Math.PI / 2);
    if (t.y > maxY) t.y = maxY;
    this.cam.goTo(cam.clone(), t, 350);
  }

  makeSamplers() {
    const houseY = (x, z, top) => (this.houseShown ? this.house.topAt(x, z, top) : null);
    this.houseSampler = {
      kind: 'house',
      title: 'Höhenprofil am sichtbaren Hausmodell',
      sampleMany: async (points, topY) => points.map(([x, z]) => {
        const y = houseY(x, z, topY);
        return y === null ? null : { y, q: 2 };
      }),
    };
    this.surfaceSampler = {
      kind: 'surface',
      title: 'Höhenprofil (Oberfläche von oben)',
      sampleMany: async (points, topY) => {
        await this.picks.prepare(this.mesh, this.tier.count);
        const res = await this.picks.picker.pickMany(points.map(([x, z]) => [new THREE.Ray(new THREE.Vector3(x, topY, z), DOWN)]));
        return res.map((h, i) => {
          const s = h ? h.point.y : null;
          const m = houseY(points[i][0], points[i][1], topY);
          const y = s === null ? m : m === null ? s : Math.max(s, m);
          return y === null ? this.clearedGround(points[i][0], points[i][1]) : { y, q: 2 };
        });
      },
    };
  }
  // Wo der Scan für das Haus ausgeblendet ist, liefert das Geländemodell die Höhe (sonst Lücke im Profil)
  clearedGround(x, z) {
    const c = this.placement.center;
    if (!this.houseShown || Math.hypot(x - c[0], z - c[2]) > 8) return null;
    const g = this.ground.sample(x, z);
    return g.error || !g.q ? null : { y: g.y, q: g.q };
  }
  get sampler() { return this.splatsShown ? this.surfaceSampler : this.houseSampler; }

  // Maßstabsleiste: Abstand der Oberfläche in der Bildmitte, sobald die Kamera kurz stillsteht
  metersPerPixel() { return this.cam.metersPerPixel(this.centerDepth ?? undefined); }
  scheduleCenterDepth() {
    if (this.raf || this.disposed || this.zero || this.lost || !this.live || this.suspended) return;
    const gen = ++this.depthGen;
    const r = this.canvas.getBoundingClientRect();
    const rays = this.raysAt(r.left + r.width / 2, r.top + r.height / 2, false);
    const set = (point) => {
      this.centerDepth = point ? -point.clone().applyMatrix4(this.camera.matrixWorldInverse).z : null;
      this.hooks.onViewChange?.();
    };
    const house = this.house.hit(rays[0]);
    if (!this.splatsShown || !this.picks.ready) { set(house?.point ?? null); return; }
    this.picks.picker.pick(rays).then((hit) => {
      if (gen !== this.depthGen || this.disposed) return;
      const splat = hit && (!house || hit.point.distanceTo(this.camera.position) < house.distance) ? hit.point : null;
      set(splat ?? house?.point ?? null);
    }, (err) => { if (gen === this.depthGen && !this.disposed) { console.error(err); this.hooks.onPickState?.('failed', err); } });
  }

  // ---------------------------------------------------------------- Kamera
  getViewState() {
    if (!this.cam.aimed && this.opts.initial) return { ...this.opts.initial }; // nie sichtbar gewesen
    return { ...this.cam.getViewState(), mpp: this.metersPerPixel() };
  }
  setViewState(s) { this.cam.setViewState(s); }
  home() { this.cam.home(this.house.bounds(this.state.level), 700); }
  setViewpoint(name) { this.cam.viewpoint(name, this.house.bounds(this.state.level), 800); }
  focusHouse() { this.cam.focusHouse(this.house.bounds(this.state.level), this.state.level); }
  focusOn(points) { this.cam.focusOn(points); }
  topView() { this.cam.topView(); }
  zoomBy(f) { this.cam.zoomBy(f); }
  panBy(fx, fy) { this.cam.panBy(fx, fy); }
  rotateBy(step) { this.cam.rotateBy(step); }
  keyDown(code) { return this.cam.keyDown(code); }
  keyUp(code) { this.cam.keyUp(code); }
  clearKeys() { this.cam.clearKeys(); }

  // ---------------------------------------------------------------- Rendern
  requestRender() { this.needs = true; this.schedule(); }
  requestOverlay() { this.overlayNeeds = true; this.schedule(); }
  schedule() {
    if (this.raf || document.hidden || this.disposed || this.lost || this.zero || this.suspended) return;
    this.lastT = performance.now();
    this.raf = requestAnimationFrame((t) => this.frame(t));
  }
  frame(now) {
    this.raf = 0;
    const dt = Math.min(0.1, Math.max(0, (now - this.lastT) / 1000));
    this.lastT = now;
    const cam = this.camera, controls = this.controls;
    let active = this.cam.step(now, dt);
    // Die Dämpfung verschiebt die Kamera noch sekundenlang um winzige Beträge, ohne dass update()
    // true liefert. Spark erzeugt dann bei SH-Stufen jedes Mal neu und meldet onDirty – Endlosschleife.
    // Unterhalb der Toleranz von cameraChanged() wird die Kamera deshalb zurückgesetzt.
    const pos = cam.position.clone(), quat = cam.quaternion.clone();
    if (controls.update()) active = true;
    const moved = this.cameraChanged();
    if (!moved) { cam.position.copy(pos); cam.quaternion.copy(quat); cam.updateMatrixWorld(); }
    if (moved) {
      this.centerDepth = null;
      this.depthGen++;
      if (this.fx.setCamera(cam.position) && this.mesh) this.mesh.updateVersion(); // Durchsicht neu
      this.house.setViewDirection(cam);
    }
    if (this.needs || active || moved) {
      this.needs = false;
      cam.updateMatrixWorld();
      this.updateProj();
      this.tracker.run(() => this.renderer.render(this.scene, cam));
      this.stats.renders++;
    }
    if (this.live) {
      if (moved || this.overlayNeeds) { this.overlayNeeds = false; this.hooks.onFrame?.(moved); }
      if (moved) this.hooks.onViewChange?.();
    }
    if (active || this.cam.keys.size || this.cam.tweening) {
      if (!this.raf) this.raf = requestAnimationFrame((t) => this.frame(t));
    } else this.scheduleIdle();
  }
  // 200 ms nach dem letzten aktiven Bild: volle Auflösung, Tiefe der Bildmitte
  scheduleIdle() {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (this.raf || this.disposed) return;
      this.setMotion(false);
      this.scheduleCenterDepth();
    }, 200);
  }
  setRatio(ratio) {
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, ratio));
    if (this.width) this.renderer.setSize(this.width, this.height, false);
  }
  // Während Bewegung geringere Auflösung (nur wenn die Stufe das vorsieht)
  setMotion(on) {
    const r = this.tier.render;
    if (on === this.inMotion || !(r.motionPixelRatio < r.pixelRatio) || !this.splatsShown) return;
    this.inMotion = on;
    this.setRatio(on ? r.motionPixelRatio : r.pixelRatio);
    if (!on) this.requestRender();
  }
  // Vergleich mit kleiner Toleranz gegen das Ausschwingen der Dämpfung
  cameraChanged() {
    this.camera.updateMatrixWorld();
    const a = this.camera.matrixWorld.elements, b = this.camera.projectionMatrix.elements, L = this.lastCam;
    let changed = false;
    for (let i = 0; i < 16 && !changed; i++) {
      changed = Math.abs(L[i] - a[i]) > 1e-6 * Math.max(1, Math.abs(a[i])) || L[16 + i] !== b[i];
    }
    if (changed) { L.set(a, 0); L.set(b, 16); }
    return changed;
  }

  makeProj() {
    const M = new Float64Array(16);
    const camera = this.camera;
    this.proj = {
      w: 1, h: 1, near: camera.near * 1.01, margin: 48, topDown: false, M,
      toClip(p, out = [0, 0, 0, 1]) {
        const x = p[0], y = p[1], z = p[2];
        out[0] = M[0] * x + M[4] * y + M[8] * z + M[12];
        out[1] = M[1] * x + M[5] * y + M[9] * z + M[13];
        out[2] = M[2] * x + M[6] * y + M[10] * z + M[14];
        out[3] = M[3] * x + M[7] * y + M[11] * z + M[15];
        return out;
      },
      labelDist(p) { const q = camera.position; return Math.hypot(p[0] - q.x, p[1] - q.y, p[2] - q.z); },
      obstacles: () => this.houseObstacle(),
      occluder: () => this.houseOccluder(),
    };
  }

  // Außenflächen des Hauses (Welt): Das Overlay deutet Planlinien, die dahinter liegen, nur noch an.
  // Die Vereinigung der Flächen ist die Silhouette; Sockel unten an der Geländehöhe, nicht darunter.
  houseOccluder() {
    if (!this.houseShown) return [];
    const { footprint: { length: L, width: W }, heights: h, roof, entrances: { side } } = HOUSE_SPEC;
    const { transform: tf, terrain } = this.placement;
    const y0 = terrain.okffEgY, x = L / 2, z = W / 2, ze = z + roof.overhangEast;
    const at = (lx, y, lz) => { const [wx, wz] = tf.toWorldXZ(lx, lz); return [wx, y0 + y, wz]; };
    const foot = (lx, lz) => {
      const [wx, wz] = tf.toWorldXZ(lx, lz), g = this.ground.sample(wx, wz);
      return [wx, g.error ? y0 - 0.4 : g.y, wz];
    };
    const corners = [[-x, -z], [x, -z], [x, z], [-x, z]];
    const walls = (tops) => corners.map((c, i) => {
      const d = corners[(i + 1) % 4];
      return [foot(...c), foot(...d), at(d[0], tops[(i + 1) % 4], d[1]), at(c[0], tops[i], c[1])];
    });
    if (this.state.level !== 'full') {
      const top = this.house.bounds(this.state.level).max.y - y0;
      return [...walls([top, top, top, top]), corners.map(([a, b]) => at(a, top, b))];
    }
    const yb = h.eaveBoundaryTopY, yh = h.eaveHofTopY, yr = h.ridgeCapTopY;
    const gable = (lx) => [foot(lx, -z), foot(lx, z), at(lx, yh, z), at(lx, yr, 0), at(lx, yb, -z)];
    // Außentreppe am Hof: Geländerebene und Lauffläche
    const u = (v) => v - x, deep = side.landing.v1 - z, low = -side.stair.risers * side.stair.riseM;
    const rail = [at(u(side.landing.u1), low, deep), at(u(side.stair.box.u0), low, deep), at(u(side.stair.box.u0), low + 1, deep),
      at(u(side.landing.u0), 1, deep), at(u(side.landing.u1), 1, deep)];
    const flight = [at(u(side.stair.box.u0), low, z), at(u(side.landing.u0), 0, z), at(u(side.landing.u1), 0, z),
      at(u(side.landing.u1), 0, deep), at(u(side.landing.u0), 0, deep), at(u(side.stair.box.u0), low, deep)];
    return [
      ...walls([yb, yb, yh, yh]), gable(-x), gable(x),
      [at(-x, yb, -z), at(x, yb, -z), at(x, yr, 0), at(-x, yr, 0)],
      [at(-x, yr, 0), at(x, yr, 0), at(x, yh, ze), at(-x, yh, ze)],
      rail, flight,
    ];
  }

  // Beschriftungen sollen das Haus nicht zudecken (Messmaße dürfen trotzdem darauf liegen)
  houseObstacle() {
    if (!this.houseShown) return [];
    const box = this.house.bounds(this.state.level);
    const { w, h, near } = this.proj;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const c = [0, 0, 0, 1];
    for (let i = 0; i < 8; i++) {
      this.proj.toClip([i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z], c);
      if (c[3] < near) return [];
      const x = (c[0] / c[3] + 1) * w / 2, y = (1 - c[1] / c[3]) * h / 2;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
    // Die Ecken des Kastens stehen über die Hausform hinaus; unten bleibt Platz für Leitungen und Grenzen
    const dx = (x1 - x0) * 0.12, dy = y1 - y0;
    x0 += dx; x1 -= dx; y0 += dy * 0.08; y1 -= dy * 0.2;
    // ganz nah am Haus würde sonst jede Beschriftung verschwinden
    return (x1 - x0) * (y1 - y0) > 0.5 * w * h ? [] : [[x0, y0, x1 - x0, y1 - y0, true]];
  }
  updateProj() {
    const a = this.camera.projectionMatrix.elements, b = this.camera.matrixWorldInverse.elements, M = this.proj.M;
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) M[j * 4 + i] = a[i] * b[j * 4] + a[4 + i] * b[j * 4 + 1] + a[8 + i] * b[j * 4 + 2] + a[12 + i] * b[j * 4 + 3];
    }
    this.proj.near = this.camera.near * 1.01;
  }

  resize() {
    if (this.disposed) return;
    const w = this.opts.host.clientWidth, h = this.opts.host.clientHeight;
    if (!w || !h) {
      if (!this.zero) { this.zero = true; cancelAnimationFrame(this.raf); this.raf = 0; this.cam.clearKeys(); }
      return;
    }
    const same = !this.zero && w === this.width && h === this.height;
    this.zero = false;
    if (same) return;
    this.width = w; this.height = h;
    this.setRatio(this.inMotion ? this.tier.render.motionPixelRatio : this.tier.render.pixelRatio);
    this.cam.setSize(w, h);
    if (!this.cam.aimed) {
      const box = this.house.bounds(this.state.level);
      this.cam.aim(this.opts.initial, box);
      // aufgeschnitten gestartet: von oben in die Räume schauen
      if (this.state.level !== 'full') this.cam.focusHouse(box, this.state.level, 0);
    }
    this.proj.w = w; this.proj.h = h;
    this.updateProj();
    if (this.live) this.hooks.onResize?.(w, h);
    this.requestRender();
    this.requestOverlay();
  }

  // ---------------------------------------------------------------- Freigabe
  // Jeder Fehler wird gemeldet, die übrigen Schritte laufen weiter.
  dispose() {
    if (this.disposed) return [];
    this.disposed = true;
    this.loadAc?.abort();
    const errors = [];
    const step = (name, fn) => { try { fn(); } catch (err) { console.error(`Scan-Freigabe, Schritt „${name}“:`, err); errors.push(`${name}: ${err.message}`); } };
    step('Bildschleife', () => { cancelAnimationFrame(this.raf); this.raf = 0; clearTimeout(this.idleTimer); });
    step('Steuerung', () => this.cam?.dispose());
    step('Listener', () => { this.ac.abort(); this.ro?.disconnect(); });
    step('Haus', () => this.house?.dispose());
    step('Boden', () => this.groundLayer?.dispose());
    step('Modell', () => { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.dispose(); this.mesh = null; } });
    step('Spark', () => { if (this.spark) { this.scene.remove(this.spark); this.spark.dispose(); } });
    step('Haus-Ausblendung', () => this.fx?.dispose());
    step('Szene', () => { this.skies?.dispose(); this.environment?.dispose(); this.scene?.clear(); });
    step('Picker', () => this.picks?.dispose());
    step('Renderer', () => this.renderer?.dispose());
    step('Kontext', () => { if (this.renderer && !this.lost) this.renderer.forceContextLoss(); });
    // nach renderer.dispose(): Listener dieses Renderers an modulweiten Objekten abhängen
    step('Renderer-Listener', () => this.tracker.release());
    step('Canvas', () => this.el?.remove());
    step('Referenzen', () => {
      if (window.__viewer?.view === this) delete window.__viewer;
      this.spark = null; this.renderer = null; this.scene = null; this.canvas = null;
    });
    return errors;
  }
}
