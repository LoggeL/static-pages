// MONDFLUT – 2D-Partikelflüssigkeit auf einem winzigen Planeten.
// Verfahren: MLS-MPM (quadratische B-Splines, APIC), schwach kompressibel. Der Druck kommt aus der
// Dichte auf dem Gitter (nicht aus einem mitgeführten J), dadurch driftet das Volumen nie weg.
// Das Gitter liegt exakt auf den SDF-Knoten des Geländes (dx = 1 Zelle).
import {
  WORLD, CX, CY, SKY_R, PLANET_R, GRAVITY, MAX_PARTICLES, PARTICLE_SPACING, ICE_SECONDS, MOON_RADIUS,
} from '../config.js';

const N = WORLD + 1;
const NN = N * N;
const RHO0 = 1 / (PARTICLE_SPACING * PARTICLE_SPACING); // Partikel je Zelle in Ruhe
const HN = (WORLD >> 1) + 1; // Suchraster mit 2×2 Zellen
const FAR = 1000;

// Stellschrauben (Tests dürfen sie verändern).
export const TUNING = {
  substeps: 5,
  sound: 130, // Schallgeschwindigkeit in Zellen/s: höher = weniger Kompression, braucht mehr Substeps
  tension: 0, // erlaubter Unterdruck (Anteil); > 0 reißt die ruhende Oberfläche in Fäden
  maxSpeed: 85,
  margin: 0.2, // Mindestabstand der Partikel zum Gelände
  friction: 0.08, // Coulomb-Reibung am Gelände
  drag: 0.02, // sehr schwache globale Dämpfung je Sekunde
  calm: 0.5, // zusätzliche Dämpfung nur für fast ruhendes Wasser
  calmSpeed: 1.2,
  // Mond
  pull: 78, // Anziehung in Zellen/s²
  push: 105, // Abstoßung
  plateau: 0.42, // Anteil des Radius mit voller Stärke
  lift: 0.93, // Anteil der Schwerkraft, den der Mond im Kern aufhebt
  followMean: 7, // Mitführen des Wasserschwerpunkts (1/s), lässt das Schwappen im Inneren frei
  followLocal: 0.9, // lokale Dämpfung relativ zum Mond (1/s)
  capacity: 1300, // ab so vielen Partikeln im Kern greift der Mond außen kaum noch nach
  // Sog: Hängt noch kaum Wasser am Mond, greift er in einem schmalen Kegel weit nach unten.
  // So wächst der Flutberg auch dann, wenn man (wie fast jeder) etwas zu hoch hält.
  reach: 34, // Länge des Sogs in Zellen (Wirkradius des Mondes: 20)
  reachPull: 58, // Anziehung im Sog in Zellen/s²
  reachHalf: 6, // halbe Breite am Mond …
  reachSpread: 0.16, // … und Zuwachs je Zelle nach unten
  reachFill: 520, // ab so vielen Partikeln im Kern ist der Sog ganz aus
  // Höhenwind: nimmt freiem Wasser hoch oben Seitwärtsschwung, sonst kreist Geschleudertes ewig als Mond
  airDrag: 0.55, // je Sekunde
  airStart: PLANET_R + 9,
};

const ICE_RADIUS = 0.62;

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// Anteil eines quadratischen B-Splines, der hinter einer ebenen Wand im Abstand d (positiv = frei) liegt.
function solidFraction(d) {
  const u = -d;
  if (u <= -1.5) return 0;
  if (u >= 1.5) return 1;
  if (u < -0.5) return ((u + 1.5) ** 3) / 6;
  if (u > 0.5) return 1 - ((1.5 - u) ** 3) / 6;
  return 0.5 + u * (0.75 - (u * u) / 3);
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class FluidSim {
  constructor(terrain) {
    this.terrain = terrain;
    this.count = 0;
    const f = () => new Float32Array(MAX_PARTICLES);
    this.x = f();
    this.y = f();
    this.vx = f();
    this.vy = f();
    this.state = new Uint8Array(MAX_PARTICLES);
    this.stats = { energy: 0, fast: 0, splashes: [] };

    // Affine Geschwindigkeitsmatrix (APIC), Dichteverhältnis, Resteiszeit
    this._c00 = f();
    this._c01 = f();
    this._c10 = f();
    this._c11 = f();
    this._rho = f().fill(1);
    this._ice = f();
    this._iceCount = 0;
    this._v0x = f();
    this._v0y = f();
    this._tmpF = f();
    this._tmpB = new Uint8Array(MAX_PARTICLES);

    // Gitter: je Knoten [Masse, u, v, Dichtemasse]
    this._grid = new Float32Array(NN * 4);
    this._sdf = new Float32Array(NN).fill(FAR); // Gelände ∪ Eis
    this._iceSdf = new Float32Array(NN).fill(FAR);
    this._solid = new Float32Array(NN);
    this._nx = new Float32Array(NN);
    this._ny = new Float32Array(NN);
    this._upx = new Float32Array(NN);
    this._upy = new Float32Array(NN);
    this._alt = new Float32Array(NN);
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        const i = gy * N + gx;
        const r = Math.hypot(gx - CX, gy - CY);
        this._upx[i] = r > 0 ? (gx - CX) / r : 0;
        this._upy[i] = r > 0 ? (gy - CY) / r : 0;
        this._alt[i] = r;
      }
    }
    this._terrainVersion = -1;
    this._iceDirty = false;

    this._cellStart = new Int32Array(HN * HN + 1);
    this._cellItems = new Int32Array(MAX_PARTICLES);
    this._cellOf = new Int32Array(MAX_PARTICLES);
    this._hashDirty = true;
    this._hits = new Int32Array(MAX_PARTICLES);

    this._moon = { x: 0, y: 0, vx: 0, vy: 0, force: 0, radius: MOON_RADIUS };
    this._bodies = [];
    this._bodyAge = 0;
    this._bodyId = new Uint8Array(NN);
    this._bodyFill = new Float32Array(NN);
    this._bodyNodes = [];

    this._tick = 0;
    this._rng = mulberry32(0x6d6f6e64);
  }

  // ───────────────────────── Gelände und Eis ─────────────────────────

  _sync() {
    const terrainChanged = this._terrainVersion !== this.terrain.version;
    if (!terrainChanged && !this._iceDirty) return;
    if (this._iceDirty) this._rebuildIce();
    const src = this.terrain.sdf;
    const ice = this._iceSdf;
    const sdf = this._sdf;
    for (let i = 0; i < NN; i++) {
      sdf[i] = ice[i] < src[i] ? ice[i] : src[i];
      this._solid[i] = solidFraction(sdf[i]);
    }
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        const i = gy * N + gx;
        let dx = sdf[gx < WORLD ? i + 1 : i] - sdf[gx > 0 ? i - 1 : i];
        let dy = sdf[gy < WORLD ? i + N : i] - sdf[gy > 0 ? i - N : i];
        let len = Math.sqrt(dx * dx + dy * dy); // schneller als hypot, läuft bei jedem Frost
        if (len < 1e-5 || len > 50) {
          dx = this._upx[i];
          dy = this._upy[i];
          len = 1;
        }
        this._nx[i] = dx / len;
        this._ny[i] = dy / len;
      }
    }
    this._terrainVersion = this.terrain.version;
    this._iceDirty = false;
    if (terrainChanged) this._evict();
  }

  _rebuildIce() {
    const ice = this._iceSdf;
    ice.fill(FAR);
    let n = 0;
    for (let p = 0; p < this.count; p++) {
      if (!this.state[p]) continue;
      n++;
      const px = this.x[p];
      const py = this.y[p];
      const x0 = Math.max(0, Math.ceil(px - 2.5));
      const x1 = Math.min(WORLD, Math.floor(px + 2.5));
      const y0 = Math.max(0, Math.ceil(py - 2.5));
      const y1 = Math.min(WORLD, Math.floor(py + 2.5));
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          const dx = gx - px;
          const dy = gy - py;
          const d = Math.sqrt(dx * dx + dy * dy) - ICE_RADIUS;
          const i = gy * N + gx;
          if (d < ice[i]) ice[i] = d;
        }
      }
    }
    this._iceCount = n;
  }

  // Bilinearer Abstand zu Gelände ∪ Eis.
  _dist(x, y, s = this._sdf) {
    const ix = x | 0;
    const iy = y | 0;
    const fx = x - ix;
    const fy = y - iy;
    const i = iy * N + ix;
    const a = s[i] + (s[i + 1] - s[i]) * fx;
    const b = s[i + N] + (s[i + N + 1] - s[i + N]) * fx;
    return a + (b - a) * fy;
  }

  // Schiebt Wasser aus neu entstandenem festem Grund (z. B. versiegelter Lavaschlot).
  _evict() {
    for (let p = 0; p < this.count; p++) if (!this.state[p]) this._pushOut(p, this._sdf);
    this._hashDirty = true;
  }

  // Ein Partikel aus festem Grund befreien: erst entlang der Normalen, notfalls radial nach außen.
  _pushOut(p, field) {
    const m = TUNING.margin;
    let px = this.x[p];
    let py = this.y[p];
    let d = this._dist(px, py, field);
    if (d >= m) return;
    for (let k = 0; k < 8 && d < m; k++) {
      const i = Math.round(py) * N + Math.round(px);
      const step = Math.min(1, m - d + 0.02);
      px += this._nx[i] * step;
      py += this._ny[i] * step;
      d = this._dist(px, py, field);
    }
    let r = Math.hypot(px - CX, py - CY);
    const ux = r > 0 ? (px - CX) / r : 0;
    const uy = r > 0 ? (py - CY) / r : -1;
    while (d < m && r < SKY_R) {
      r += 0.4;
      px = CX + ux * r;
      py = CY + uy * r;
      d = this._dist(px, py, field);
    }
    this.x[p] = px;
    this.y[p] = py;
    this.vx[p] = 0;
    this.vy[p] = 0;
  }

  _thaw(dt) {
    if (!this._iceCount) return;
    for (let p = 0; p < this.count; p++) {
      if (this.state[p] !== 1) continue;
      this._ice[p] -= dt;
      if (this._ice[p] <= 0) {
        this._unfreeze(p);
        this._iceDirty = true;
      }
    }
  }

  _unfreeze(p) {
    this.state[p] = 0;
    this._rho[p] = 1;
    this.vx[p] = this.vy[p] = 0;
    // Gelände kann sich geändert haben, während das Eis stand
    this._pushOut(p, this.terrain.sdf);
  }

  // ───────────────────────── Suchraster ─────────────────────────

  _hash() {
    if (!this._hashDirty) return;
    const start = this._cellStart;
    const cellOf = this._cellOf;
    const n = this.count;
    start.fill(0);
    for (let p = 0; p < n; p++) {
      const c = (this.y[p] * 0.5 | 0) * HN + (this.x[p] * 0.5 | 0);
      cellOf[p] = c;
      start[c]++;
    }
    let sum = 0;
    for (let c = 0; c <= HN * HN; c++) {
      sum += start[c];
      start[c] = sum;
    }
    for (let p = n - 1; p >= 0; p--) this._cellItems[--start[cellOf[p]]] = p;
    this._hashDirty = false;
  }

  // Sortiert die Partikel räumlich um (nur für den Cache; Indizes sind ohnehin nicht stabil).
  _reorder() {
    this._hash();
    const n = this.count;
    const order = this._cellItems;
    const tmp = this._tmpF;
    const permute = (a) => {
      for (let i = 0; i < n; i++) tmp[i] = a[order[i]];
      for (let i = 0; i < n; i++) a[i] = tmp[i];
    };
    permute(this.x);
    permute(this.y);
    permute(this.vx);
    permute(this.vy);
    permute(this._c00);
    permute(this._c01);
    permute(this._c10);
    permute(this._c11);
    permute(this._rho);
    permute(this._ice);
    const b = this._tmpB;
    for (let i = 0; i < n; i++) b[i] = this.state[order[i]];
    for (let i = 0; i < n; i++) this.state[i] = b[i];
    for (let i = 0; i < n; i++) order[i] = i;
  }

  // Schreibt die Indizes aller Partikel mit gewünschtem Zustand im Kreis nach out, gibt die Anzahl zurück.
  _query(x, y, r, state, out) {
    this._hash();
    r = Math.min(r, 400); // Infinity | 0 wäre 0
    const cx0 = Math.max(0, (x - r) * 0.5 | 0);
    const cx1 = Math.min(HN - 1, (x + r) * 0.5 | 0);
    const cy0 = Math.max(0, (y - r) * 0.5 | 0);
    const cy1 = Math.min(HN - 1, (y + r) * 0.5 | 0);
    const r2 = r * r;
    let n = 0;
    for (let cy = cy0; cy <= cy1; cy++) {
      const end = this._cellStart[cy * HN + cx1 + 1];
      for (let k = this._cellStart[cy * HN + cx0]; k < end; k++) {
        const p = this._cellItems[k];
        if (p >= this.count || this.state[p] !== state) continue;
        const dx = this.x[p] - x;
        const dy = this.y[p] - y;
        if (dx * dx + dy * dy <= r2) out[n++] = p;
      }
    }
    return n;
  }

  // ───────────────────────── Öffentliche Wasserverwaltung ─────────────────────────

  _spawn(x, y, vx, vy) {
    const p = this.count++;
    this.x[p] = x;
    this.y[p] = y;
    this.vx[p] = vx;
    this.vy[p] = vy;
    this._c00[p] = this._c01[p] = this._c10[p] = this._c11[p] = 0;
    this._rho[p] = 1;
    this._ice[p] = 0;
    this.state[p] = 0;
    this._hashDirty = true;
  }

  _free(x, y) {
    return Math.hypot(x - CX, y - CY) <= SKY_R - 0.3 && this._dist(x, y) >= TUNING.margin;
  }

  fill(predicate, spacing = PARTICLE_SPACING) {
    this._sync();
    let added = 0;
    const lo = CX - SKY_R;
    const hi = CX + SKY_R;
    for (let y = lo + spacing / 2; y < hi; y += spacing) {
      for (let x = lo + spacing / 2; x < hi; x += spacing) {
        if (this.count >= MAX_PARTICLES) return added;
        if (!this._free(x, y) || !predicate(x, y)) continue;
        this._spawn(x, y, 0, 0);
        added++;
      }
    }
    return added;
  }

  addWater(x, y, vx, vy, n, spread = 1.5) {
    this._sync();
    n = Math.min(Math.floor(n), MAX_PARTICLES - this.count);
    if (!(n > 0) || !Number.isFinite(x + y + vx + vy)) return 0;
    // Scheibe mindestens so groß, dass die Partikel nicht überdicht starten (sonst knallt es).
    const radius = Math.max(spread, Math.sqrt(n / (Math.PI * RHO0)));
    // Belegungsraster: schon vorhandenes Wasser wird nicht überlappt, sondern außen herum aufgefüllt.
    const cell = 0.44;
    const reach = Math.min(48, radius * 1.5 + 3);
    const side = Math.ceil((reach * 2) / cell) + 2;
    const x0 = x - reach - cell;
    const y0 = y - reach - cell;
    const used = new Uint8Array(side * side);
    const slot = (px, py) => (((py - y0) / cell) | 0) * side + (((px - x0) / cell) | 0);
    const near = this._query(x, y, reach, 0, this._hits);
    for (let i = 0; i < near; i++) used[slot(this.x[this._hits[i]], this.y[this._hits[i]])] = 1;

    const turn = this._rng() * Math.PI * 2;
    let added = 0;
    for (let k = 0; added < n; k++) {
      const rr = k < n
        ? radius * Math.sqrt((k + 0.5) / n)
        : Math.sqrt(radius * radius + (k - n + 0.5) / (Math.PI * RHO0));
      if (rr > reach) break;
      const a = turn + k * 2.399963229728653;
      const px = x + Math.cos(a) * rr + (this._rng() - 0.5) * 0.08;
      const py = y + Math.sin(a) * rr + (this._rng() - 0.5) * 0.08;
      if (!this._free(px, py)) continue;
      const c = slot(px, py);
      if (used[c]) continue;
      used[c] = 1;
      this._spawn(px, py, vx, vy);
      added++;
    }
    return added;
  }

  removeInCircle(x, y, r, max = Infinity) {
    const hits = this._hits;
    let n = this._query(x, y, r, 0, hits);
    if (!n || !(max > 0)) return 0;
    let list = hits.subarray(0, n);
    if (n > max) {
      // die dem Mittelpunkt nächsten zuerst
      const d2 = (p) => (this.x[p] - x) ** 2 + (this.y[p] - y) ** 2;
      list.sort((a, b) => d2(a) - d2(b));
      n = Math.floor(max);
      list = list.subarray(0, n);
    }
    list.sort(); // aufsteigend; rückwärts löschen, damit das Nachrücken stimmt
    for (let i = n - 1; i >= 0; i--) this._delete(list[i]);
    if (n) this._hashDirty = true;
    return n;
  }

  _delete(p) {
    const last = --this.count;
    if (p === last) return;
    this.x[p] = this.x[last];
    this.y[p] = this.y[last];
    this.vx[p] = this.vx[last];
    this.vy[p] = this.vy[last];
    this._c00[p] = this._c00[last];
    this._c01[p] = this._c01[last];
    this._c10[p] = this._c10[last];
    this._c11[p] = this._c11[last];
    this._rho[p] = this._rho[last];
    this._ice[p] = this._ice[last];
    this.state[p] = this.state[last];
  }

  countInCircle(x, y, r) {
    return this._query(x, y, r, 0, this._hits);
  }

  iceInCircle(x, y, r) {
    return this._iceCount ? this._query(x, y, r, 1, this._hits) : 0;
  }

  sample(x, y) {
    this._hash();
    const h = 1.5;
    const h2 = h * h;
    const cx0 = Math.max(0, (x - h) * 0.5 | 0);
    const cx1 = Math.min(HN - 1, (x + h) * 0.5 | 0);
    const cy0 = Math.max(0, (y - h) * 0.5 | 0);
    const cy1 = Math.min(HN - 1, (y + h) * 0.5 | 0);
    let sum = 0;
    let vx = 0;
    let vy = 0;
    for (let cy = cy0; cy <= cy1; cy++) {
      const end = this._cellStart[cy * HN + cx1 + 1];
      for (let k = this._cellStart[cy * HN + cx0]; k < end; k++) {
        const p = this._cellItems[k];
        if (p >= this.count || this.state[p]) continue;
        const dx = this.x[p] - x;
        const dy = this.y[p] - y;
        const q = 1 - (dx * dx + dy * dy) / h2;
        if (q <= 0) continue;
        const w = q * q;
        sum += w;
        vx += w * this.vx[p];
        vy += w * this.vy[p];
      }
    }
    if (sum > 0) {
      vx /= sum;
      vy /= sum;
    }
    return { density: sum / ((RHO0 * Math.PI * h2) / 3), vx, vy };
  }

  totalWater() {
    return this.count;
  }

  setMoon({ x, y, vx = 0, vy = 0, force = 0, radius = MOON_RADIUS }) {
    const m = this._moon;
    if (!(Number.isFinite(x) && Number.isFinite(y))) {
      m.force = 0;
      return;
    }
    const speed = Math.hypot(vx, vy);
    const k = speed > 60 ? 60 / speed : 1;
    m.x = x;
    m.y = y;
    m.vx = Number.isFinite(speed) ? vx * k : 0;
    m.vy = Number.isFinite(speed) ? vy * k : 0;
    m.force = Math.max(-1, Math.min(1, force || 0));
    m.radius = radius > 1 ? radius : MOON_RADIUS;
  }

  freeze(x, y, r) {
    const n = this._query(x, y, r, 0, this._hits);
    for (let i = 0; i < n; i++) {
      const p = this._hits[i];
      this.state[p] = 1;
      this.vx[p] = this.vy[p] = 0;
      this._c00[p] = this._c01[p] = this._c10[p] = this._c11[p] = 0;
      this._ice[p] = ICE_SECONDS + (this._rng() - 0.5) * 0.8; // bröckelt nicht auf einen Schlag
    }
    if (n) {
      this._iceCount += n;
      this._iceDirty = true;
    }
    return n;
  }

  melt(x, y, r) {
    const n = this._query(x, y, r, 1, this._hits);
    for (let i = 0; i < n; i++) this._unfreeze(this._hits[i]);
    if (n) this._iceDirty = true;
    return n;
  }

  // ───────────────────────── Simulationsschritt ─────────────────────────

  step(dt) {
    this._sync();
    this._thaw(dt);
    this._sync();
    if (this._tick++ % 4 === 0) this._reorder();
    const n = this.count;
    for (let p = 0; p < n; p++) {
      this._v0x[p] = this.vx[p];
      this._v0y[p] = this.vy[p];
    }
    if (this._bodies.length && ++this._bodyAge > 4) this._bodies = [];
    this._maskBodies();
    const sub = Math.max(1, TUNING.substeps | 0);
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      this._p2g(h);
      this._gridUpdate(h);
      this._g2p(h);
    }
    this._hashDirty = true;
    this._updateStats();
  }

  _maskBodies() {
    const id = this._bodyId;
    const fill = this._bodyFill;
    const nodes = this._bodyNodes;
    for (const i of nodes) {
      id[i] = 0;
      fill[i] = 0;
    }
    nodes.length = 0;
    const count = Math.min(255, this._bodies.length);
    for (let b = 0; b < count; b++) {
      const { x, y, r } = this._bodies[b];
      const reach = r + 1.5;
      const x0 = Math.max(0, Math.ceil(x - reach));
      const x1 = Math.min(WORLD, Math.floor(x + reach));
      const y0 = Math.max(0, Math.ceil(y - reach));
      const y1 = Math.min(WORLD, Math.floor(y + reach));
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          const d = Math.hypot(gx - x, gy - y) - r;
          if (d > 1.5) continue;
          const i = gy * N + gx;
          const s = solidFraction(d);
          if (!id[i]) nodes.push(i);
          else if (s <= fill[i]) continue;
          id[i] = b + 1;
          fill[i] = s;
        }
      }
    }
  }

  // Partikel → Gitter (Masse, Impuls inkl. Druckspannung)
  _p2g(h) {
    const g = this._grid;
    g.fill(0);
    const { x, y, vx, vy, state } = this;
    const c00 = this._c00;
    const c01 = this._c01;
    const c10 = this._c10;
    const c11 = this._c11;
    const rho = this._rho;
    const stiff = 4 * h * TUNING.sound * TUNING.sound;
    const tension = -TUNING.tension;
    const n = this.count;
    const row = N * 4;
    for (let p = 0; p < n; p++) {
      if (state[p]) continue;
      const px = x[p];
      const py = y[p];
      const bx = (px - 0.5) | 0;
      const by = (py - 0.5) | 0;
      const fx = px - bx;
      const fy = py - by;
      const wx0 = 0.5 * (1.5 - fx) * (1.5 - fx);
      const wx1 = 0.75 - (fx - 1) * (fx - 1);
      const wx2 = 0.5 * (fx - 0.5) * (fx - 0.5);
      const wy0 = 0.5 * (1.5 - fy) * (1.5 - fy);
      const wy1 = 0.75 - (fy - 1) * (fy - 1);
      const wy2 = 0.5 * (fy - 0.5) * (fy - 0.5);
      // p = c²ρ0(ρ/ρ0 − 1), Volumen = 1/ρ
      let e = 1 - 1 / rho[p];
      if (!(e > tension)) e = tension;
      else if (e > 0.22) e = 0.22; // Deckel gegen Explosionen bei Überlappung
      const q = stiff * e;
      const a00 = c00[p] + q;
      const a01 = c01[p];
      const a10 = c10[p];
      const a11 = c11[p] + q;
      let mu = vx[p] - a00 * fx - a01 * fy;
      let mv = vy[p] - a10 * fx - a11 * fy;
      let i = by * row + bx * 4;
      for (let j = 0; j < 3; j++) {
        const wy = j === 0 ? wy0 : j === 1 ? wy1 : wy2;
        let w = wx0 * wy;
        g[i] += w;
        g[i + 1] += w * mu;
        g[i + 2] += w * mv;
        w = wx1 * wy;
        g[i + 4] += w;
        g[i + 5] += w * (mu + a00);
        g[i + 6] += w * (mv + a10);
        w = wx2 * wy;
        g[i + 8] += w;
        g[i + 9] += w * (mu + 2 * a00);
        g[i + 10] += w * (mv + 2 * a10);
        mu += a01;
        mv += a11;
        i += row;
      }
    }
  }

  // Kräfte, Mond und Randbedingungen auf den Gitterknoten
  _gridUpdate(h) {
    const g = this._grid;
    const T = TUNING;
    const { _sdf: sdf, _nx: nx, _ny: ny, _upx: upx, _upy: upy, _solid: solid, _bodyId: bodyId, _bodyFill: bodyFill } = this;
    const alt = this._alt;
    const airStart = T.airStart;
    const airK = T.airDrag * h;
    const moon = this._moon;
    const force = moon.force;
    const R = moon.radius;
    const R2 = R * R;
    const mx = moon.x;
    const my = moon.y;

    // Schwerpunktsgeschwindigkeit und Füllung im Kern des Mondes
    let meanU = 0;
    let meanV = 0;
    let grip = 1;
    let sog = 0;
    const down = Math.hypot(CX - mx, CY - my) || 1;
    const downX = (CX - mx) / down;
    const downY = (CY - my) / down;
    const reach = T.reach;
    if (force > 0) {
      const rc = R * 0.55;
      let sm = 0;
      let su = 0;
      let sv = 0;
      const x0 = Math.max(0, Math.ceil(mx - rc));
      const x1 = Math.min(WORLD, Math.floor(mx + rc));
      const y0 = Math.max(0, Math.ceil(my - rc));
      const y1 = Math.min(WORLD, Math.floor(my + rc));
      for (let gy = y0; gy <= y1; gy++) {
        for (let gx = x0; gx <= x1; gx++) {
          if ((gx - mx) ** 2 + (gy - my) ** 2 > rc * rc) continue;
          const k = (gy * N + gx) * 4;
          sm += g[k];
          su += g[k + 1];
          sv += g[k + 2];
        }
      }
      if (sm > 0) {
        meanU = su / sm;
        meanV = sv / sm;
      }
      // volle Kugel: außen nur noch schwach nachgreifen
      grip = 1 - 0.85 * smooth((sm - T.capacity * 0.75) / (T.capacity * 0.5));
      sog = force * (1 - smooth((sm - T.reachFill * 0.4) / (T.reachFill * 0.6)));
    }

    const maxV = T.maxSpeed;
    const maxV2 = maxV * maxV;
    const calm2 = T.calmSpeed * T.calmSpeed;
    const calmK = T.calm * h;
    const keep = 1 - T.drag * h;
    const gh = GRAVITY * h;
    const bodies = this._bodies;

    for (let i = 0, k = 0; i < NN; i++, k += 4) {
      const m = g[k];
      if (!(m > 0)) continue;
      let u = g[k + 1] / m;
      let v = g[k + 2] / m;
      let grav = gh;
      let free = true; // nicht vom Mond gehalten

      if (force !== 0) {
        const dx = (i % N) - mx;
        const dy = ((i / N) | 0) - my;
        const d2 = dx * dx + dy * dy;
        if (sog > 0) {
          const along = dx * downX + dy * downY;
          if (along > R * T.plateau && along < reach) {
            const half = T.reachHalf + T.reachSpread * along;
            const across = Math.abs(dx * downY - dy * downX);
            if (across < half) {
              // nur ergänzend: wo der Mond ohnehin stark zieht, bleibt alles wie gehabt
              const t = Math.sqrt(d2) / R;
              const near = t < T.plateau ? 1 : t < 1 ? 1 - smooth((t - T.plateau) / (1 - T.plateau)) : 0;
              const fs = sog * (1 - near) * (1 - smooth((across / half - 0.5) * 2)) * (1 - smooth((along / reach - 0.65) / 0.35));
              if (fs > 0) {
                grav *= 1 - T.lift * fs;
                const a = (T.reachPull * fs * h) / Math.sqrt(d2);
                u -= dx * a;
                v -= dy * a;
              }
            }
          }
        }
        if (d2 < R2) {
          const d = Math.sqrt(d2);
          const t = d / R;
          const w = t < T.plateau ? 1 : 1 - smooth((t - T.plateau) / (1 - T.plateau));
          const inv = d > 1e-4 ? 1 / d : 0;
          if (force > 0) {
            free = false;
            const fw = force * w;
            const hold = t < 0.5 ? 1 : grip + (1 - grip) * (1 - smooth((t - 0.5) * 5));
            grav *= 1 - T.lift * fw * hold;
            const a = T.pull * fw * hold * (d < 3 ? d / 3 : 1) * h * inv;
            u -= dx * a;
            v -= dy * a;
            const fm = T.followMean * fw * hold * h;
            const fl = T.followLocal * fw * hold * h;
            u += (moon.vx - meanU) * fm + (moon.vx - u) * fl;
            v += (moon.vy - meanV) * fm + (moon.vy - v) * fl;
          } else {
            const a = T.push * -force * w * (1 - 0.45 * t) * h * inv;
            u += dx * a;
            v += dy * a;
          }
        }
      }

      u -= grav * upx[i];
      v -= grav * upy[i];
      u *= keep;
      v *= keep;
      if (free && alt[i] > airStart) {
        // nur die Seitwärtskomponente bremsen, Fallen und Aufschlag bleiben kräftig
        const vr = u * upx[i] + v * upy[i];
        const k = airK * Math.min(1, (alt[i] - airStart) / 6);
        u -= (u - vr * upx[i]) * k;
        v -= (v - vr * upy[i]) * k;
      }

      const s2 = u * u + v * v;
      if (s2 < calm2) {
        const damp = 1 - calmK * (1 - s2 / calm2);
        u *= damp;
        v *= damp;
      } else if (s2 > maxV2) {
        const c = maxV / Math.sqrt(s2);
        u *= c;
        v *= c;
      }

      // Gelände: Einwärtsanteil entfernen, Ablösen bleibt frei (nichts klebt)
      if (sdf[i] < 0.25) {
        const vn = u * nx[i] + v * ny[i];
        if (vn < 0) {
          u -= vn * nx[i];
          v -= vn * ny[i];
          const tl = Math.sqrt(u * u + v * v);
          if (tl > 1e-6) {
            const c = Math.max(0, 1 + (T.friction * vn) / tl);
            u *= c;
            v *= c;
          }
        }
      }

      let fill = solid[i];
      const b = bodyId[i];
      if (b) {
        const body = bodies[b - 1];
        const dx = (i % N) - body.x;
        const dy = ((i / N) | 0) - body.y;
        const d = Math.hypot(dx, dy);
        if (d < body.r + 0.5 && d > 1e-4) {
          const ox = dx / d;
          const oy = dy / d;
          const rel = (u - (body.vx || 0)) * ox + (v - (body.vy || 0)) * oy;
          if (rel < 0) {
            u -= rel * ox;
            v -= rel * oy;
          }
        }
        if (bodyFill[i] > fill) fill = bodyFill[i];
      }

      g[k + 1] = u;
      g[k + 2] = v;
      g[k + 3] = m + RHO0 * fill;
    }
  }

  // Gitter → Partikel, Bewegung und Kollision
  _g2p(h) {
    const g = this._grid;
    const { x, y, vx, vy, state } = this;
    const c00 = this._c00;
    const c01 = this._c01;
    const c10 = this._c10;
    const c11 = this._c11;
    const rho = this._rho;
    const sdf = this._sdf;
    const bodyId = this._bodyId;
    const bodies = this._bodies;
    const margin = TUNING.margin;
    const friction = TUNING.friction;
    const n = this.count;
    const row = N * 4;
    const invRho = 1 / RHO0;
    const sky2 = SKY_R * SKY_R;

    for (let p = 0; p < n; p++) {
      if (state[p]) continue;
      const ox = x[p];
      const oy = y[p];
      const bx = (ox - 0.5) | 0;
      const by = (oy - 0.5) | 0;
      const fx = ox - bx;
      const fy = oy - by;
      const wx0 = 0.5 * (1.5 - fx) * (1.5 - fx);
      const wx1 = 0.75 - (fx - 1) * (fx - 1);
      const wx2 = 0.5 * (fx - 0.5) * (fx - 0.5);
      const wy0 = 0.5 * (1.5 - fy) * (1.5 - fy);
      const wy1 = 0.75 - (fy - 1) * (fy - 1);
      const wy2 = 0.5 * (fy - 0.5) * (fy - 0.5);
      let U = 0;
      let V = 0;
      let Ux = 0;
      let Uy = 0;
      let Vx = 0;
      let Vy = 0;
      let M = 0;
      let i = by * row + bx * 4;
      for (let j = 0; j < 3; j++) {
        const wy = j === 0 ? wy0 : j === 1 ? wy1 : wy2;
        const u1 = wx1 * g[i + 5];
        const u2 = wx2 * g[i + 9];
        const ru = wy * (wx0 * g[i + 1] + u1 + u2);
        const v1 = wx1 * g[i + 6];
        const v2 = wx2 * g[i + 10];
        const rv = wy * (wx0 * g[i + 2] + v1 + v2);
        M += wy * (wx0 * g[i + 3] + wx1 * g[i + 7] + wx2 * g[i + 11]);
        U += ru;
        V += rv;
        Ux += wy * (u1 + 2 * u2);
        Vx += wy * (v1 + 2 * v2);
        Uy += j * ru;
        Vy += j * rv;
        i += row;
      }
      const a = 4 * (Ux - fx * U);
      const b = 4 * (Uy - fy * U);
      const c = 4 * (Vx - fx * V);
      const d = 4 * (Vy - fy * V);
      c00[p] = a;
      c01[p] = b;
      c10[p] = c;
      c11[p] = d;
      // Dichte am neuen Ort vorhersagen (Kontinuitätsgleichung), das dämpft Drucksprünge
      let r = M * invRho * (1 - h * (a + d));
      r = r > 2.5 ? 2.5 : r > 0.2 ? r : 0.2;
      rho[p] = r;

      let nxp = ox + U * h;
      let nyp = oy + V * h;
      let nu = U;
      let nv = V;

      if (bodyId[Math.round(nyp) * N + Math.round(nxp)]) {
        const body = bodies[bodyId[Math.round(nyp) * N + Math.round(nxp)] - 1];
        const dx = nxp - body.x;
        const dy = nyp - body.y;
        const dist = Math.hypot(dx, dy);
        if (dist < body.r && dist > 1e-4) {
          const ex = dx / dist;
          const ey = dy / dist;
          const push = Math.min(body.r - dist, 0.4);
          nxp += ex * push;
          nyp += ey * push;
          const rel = (nu - (body.vx || 0)) * ex + (nv - (body.vy || 0)) * ey;
          if (rel < 0) {
            nu -= rel * ex;
            nv -= rel * ey;
          }
        }
      }

      // Außenhülle
      const ex = nxp - CX;
      const ey = nyp - CY;
      const e2 = ex * ex + ey * ey;
      if (e2 > sky2) {
        const e = Math.sqrt(e2);
        nxp = CX + (ex / e) * SKY_R;
        nyp = CY + (ey / e) * SKY_R;
        const out = (nu * ex + nv * ey) / e;
        if (out > 0) {
          nu -= (out * ex) / e;
          nv -= (out * ey) / e;
        }
      }

      // Gelände und Eis (Abstandsfeld ist 1-Lipschitz: weit weg genügt ein Knotenwert)
      if (sdf[(nyp | 0) * N + (nxp | 0)] < 1.7) {
        for (let it = 0; it < 2; it++) {
          const ix = nxp | 0;
          const iy = nyp | 0;
          const tx = nxp - ix;
          const ty = nyp - iy;
          const k = iy * N + ix;
          const s00 = sdf[k];
          const s10 = sdf[k + 1];
          const s01 = sdf[k + N];
          const s11 = sdf[k + N + 1];
          const top = s00 + (s10 - s00) * tx;
          const dist = top + (s01 + (s11 - s01) * tx - top) * ty;
          if (dist >= margin) break;
          let gx = (s10 - s00) * (1 - ty) + (s11 - s01) * ty;
          let gy = (s01 - s00) * (1 - tx) + (s11 - s10) * tx;
          let len = Math.sqrt(gx * gx + gy * gy);
          if (len < 1e-4) {
            gx = this._upx[k];
            gy = this._upy[k];
            len = Math.sqrt(gx * gx + gy * gy) || 1;
          }
          gx /= len;
          gy /= len;
          const push = Math.min(margin - dist, 0.7);
          nxp += gx * push;
          nyp += gy * push;
          const vn = nu * gx + nv * gy;
          if (vn < 0) {
            nu -= vn * gx;
            nv -= vn * gy;
            const tl = Math.sqrt(nu * nu + nv * nv);
            if (tl > 1e-6) {
              const f = Math.max(0, 1 + (friction * 0.5 * vn) / tl);
              nu *= f;
              nv *= f;
            }
          }
        }
        // enge Winkel: lieber stehen bleiben als eindringen (Gelände geht immer vor Eis)
        if (this._dist(nxp, nyp) < 0
          && (this._dist(ox, oy) >= 0 || this._dist(nxp, nyp, this.terrain.sdf) < 0)) {
          nxp = ox;
          nyp = oy;
          nu *= 0.5;
          nv *= 0.5;
        }
      }

      if (!(nxp === nxp && nyp === nyp && nu === nu && nv === nv)) {
        // Notbremse gegen NaN
        nxp = ox;
        nyp = oy;
        nu = nv = 0;
        c00[p] = c01[p] = c10[p] = c11[p] = 0;
        rho[p] = 1;
      }
      x[p] = nxp;
      y[p] = nyp;
      vx[p] = nu;
      vy[p] = nv;
    }
  }

  _updateStats() {
    const { x, y, vx, vy, state } = this;
    const splashes = [];
    let sum = 0;
    let fast = 0;
    let water = 0;
    for (let p = 0; p < this.count; p++) {
      if (state[p]) continue;
      water++;
      const s2 = vx[p] * vx[p] + vy[p] * vy[p];
      sum += s2;
      if (s2 > 400) fast++;
      const ux = this._v0x[p];
      const uy = this._v0y[p];
      const before2 = ux * ux + uy * uy;
      if (before2 < 256) continue; // < 16 Zellen/s
      const dx = vx[p] - ux;
      const dy = vy[p] - uy;
      if (dx * dx + dy * dy < 49) continue;
      const speed = Math.sqrt(before2);
      // Aufschläge räumlich zusammenfassen
      let merged = false;
      for (const s of splashes) {
        if (Math.abs(s.x - x[p]) < 4 && Math.abs(s.y - y[p]) < 4) {
          if (speed > s.speed) s.speed = speed;
          merged = true;
          break;
        }
      }
      if (merged) continue;
      if (splashes.length < 16) splashes.push({ x: x[p], y: y[p], speed });
      else {
        let low = 0;
        for (let i = 1; i < 16; i++) if (splashes[i].speed < splashes[low].speed) low = i;
        if (speed > splashes[low].speed) splashes[low] = { x: x[p], y: y[p], speed };
      }
    }
    this.stats.energy = water ? sum / water : 0;
    this.stats.fast = fast;
    this.stats.splashes = splashes;
  }

  // ───────────────────────── Körper (Zweiwege-Kopplung) ─────────────────────────

  coupleBodies(bodies, dt) {
    this._sync();
    this._bodies = bodies;
    this._bodyAge = 0;
    if (!bodies.length) return;
    for (const b of bodies) {
      b.hit = 0;
      if (!Number.isFinite(b.x + b.y)) {
        b.x = CX;
        b.y = CY - SKY_R + b.r;
        b.vx = b.vy = 0;
      }
      this._senseBody(b);
      if (!b.fixed) this._moveBody(b, dt);
    }
    this._separateBodies(bodies);
    for (const b of bodies) {
      if (!b.fixed) this._collideBody(b);
      this._displace(b);
    }
    this._hashDirty = true;
  }

  // Eintauchtiefe und Strömung bestimmen
  _senseBody(b) {
    let upx = b.x - CX;
    let upy = b.y - CY;
    const len = Math.hypot(upx, upy) || 1;
    upx /= len;
    upy /= len;
    const r = b.r;
    // Waagerechte Scheiben: Wasser links/rechts knapp neben dem Körper auf dieser Höhe?
    let wet = 0;
    let total = 0;
    for (let k = -3; k <= 3; k++) {
      const h = (k / 3.5) * r;
      const half = Math.sqrt(r * r - h * h);
      let sum = 0;
      let sides = 0;
      for (let side = -1; side <= 1; side += 2) {
        const off = side * (half + 0.9);
        const px = b.x + upx * h - upy * off;
        const py = b.y + upy * h + upx * off;
        if (this._dist(px, py) < 0) continue;
        sum += smooth((this.sample(px, py).density - 0.15) / 0.45);
        sides++;
      }
      if (!sides) continue;
      wet += (sum / sides) * half;
      total += half;
    }
    b.wet = total > 0 ? wet / total : 0;

    const n = this._query(b.x, b.y, r + 2.2, 0, this._hits);
    let fx = 0;
    let fy = 0;
    for (let i = 0; i < n; i++) {
      fx += this.vx[this._hits[i]];
      fy += this.vy[this._hits[i]];
    }
    b.flowX = n ? fx / n : 0;
    b.flowY = n ? fy / n : 0;
  }

  _moveBody(b, dt) {
    const T = TUNING;
    let vx = b.vx || 0;
    let vy = b.vy || 0;
    let upx = b.x - CX;
    let upy = b.y - CY;
    const len = Math.hypot(upx, upy) || 1;
    upx /= len;
    upy /= len;
    const density = Math.max(0.05, b.density ?? 0.5);
    const wet = b.wet;

    let grav = GRAVITY;
    const moon = this._moon;
    const pull = b.moonPull || 0;
    if (pull > 0 && moon.force !== 0) {
      const dx = b.x - moon.x;
      const dy = b.y - moon.y;
      const d = Math.hypot(dx, dy);
      const t = d / moon.radius;
      if (t < 1 && d > 1e-4) {
        const w = t < T.plateau ? 1 : 1 - smooth((t - T.plateau) / (1 - T.plateau));
        if (moon.force > 0) {
          const fw = moon.force * w * pull;
          grav *= 1 - T.lift * fw;
          const a = T.pull * fw * Math.min(1, d / 3) * dt;
          vx -= (dx / d) * a + (vx - moon.vx) * Math.min(1, 2.5 * fw * dt);
          vy -= (dy / d) * a + (vy - moon.vy) * Math.min(1, 2.5 * fw * dt);
        } else {
          const a = T.push * -moon.force * w * pull * dt;
          vx += (dx / d) * a;
          vy += (dy / d) * a;
        }
      }
    }

    // Schwerkraft und Auftrieb (Archimedes)
    const net = grav * (wet / density - 1) * dt;
    vx += upx * net;
    vy += upy * net;

    // Strömung nimmt den Körper mit; gedämpftes Wippen
    if (wet > 0) {
      const k = 1 - Math.exp((-3 * wet * dt) / Math.sqrt(density));
      vx += (b.flowX - vx) * k;
      vy += (b.flowY - vy) * k;
      const radial = (vx - b.flowX) * upx + (vy - b.flowY) * upy;
      const kr = Math.min(1, (2.2 * wet * dt) / density);
      vx -= upx * radial * kr;
      vy -= upy * radial * kr;
    }
    const air = 1 - 0.05 * dt;
    vx *= air;
    vy *= air;
    const speed = Math.hypot(vx, vy);
    if (speed > 60) {
      vx *= 60 / speed;
      vy *= 60 / speed;
    }
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) vx = vy = 0;
    b.vx = vx;
    b.vy = vy;
    b.x += vx * dt;
    b.y += vy * dt;
  }

  _bounce(b, nx, ny, depth) {
    b.x += nx * depth;
    b.y += ny * depth;
    const vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) return;
    const bounce = vn < -8 ? 1.25 : 1;
    b.vx -= vn * bounce * nx;
    b.vy -= vn * bounce * ny;
    const tl = Math.hypot(b.vx, b.vy);
    if (tl > 1e-6) {
      const f = Math.max(0, 1 + (0.25 * vn) / tl);
      b.vx *= f;
      b.vy *= f;
    }
  }

  _collideBody(b) {
    b.grounded = false;
    const t = this.terrain;
    const r = b.r;
    for (let it = 0; it < 3; it++) {
      const d = t.dist(b.x, b.y);
      if (d >= r) {
        if (d < r + 0.12) b.grounded = true;
        break;
      }
      const n = t.normal(b.x, b.y);
      this._bounce(b, n.x, n.y, r - d);
      b.grounded = true;
    }
    if (this._iceCount) {
      const reach = r + ICE_RADIUS * 0.8;
      for (let it = 0; it < 4; it++) {
        const n = this._query(b.x, b.y, reach, 1, this._hits);
        if (!n) break;
        // gemittelte Richtung, tiefste Eindringung
        let ex = 0;
        let ey = 0;
        let deep = 0;
        for (let i = 0; i < n; i++) {
          const p = this._hits[i];
          const dx = b.x - this.x[p];
          const dy = b.y - this.y[p];
          const d = Math.hypot(dx, dy) || 1e-3;
          const pen = reach - d;
          ex += (dx / d) * pen;
          ey += (dy / d) * pen;
          if (pen > deep) deep = pen;
        }
        let len = Math.hypot(ex, ey);
        if (len < 1e-4) {
          ex = b.x - CX;
          ey = b.y - CY;
          len = Math.hypot(ex, ey) || 1;
        }
        if (deep < 0.02) {
          b.grounded = true;
          break;
        }
        this._bounce(b, ex / len, ey / len, deep);
        b.grounded = true;
      }
    }
    const dx = b.x - CX;
    const dy = b.y - CY;
    const d = Math.hypot(dx, dy);
    if (d > SKY_R - r) this._bounce(b, -dx / d, -dy / d, d - (SKY_R - r));
  }

  _separateBodies(bodies) {
    for (let i = 0; i < bodies.length; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < bodies.length; j++) {
        const b = bodies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || (a.fixed && b.fixed)) continue;
        const d = Math.sqrt(d2) || 1e-3;
        const nx = dx / d;
        const ny = dy / d;
        const ma = a.fixed ? 0 : 1 / ((a.density ?? 0.5) * a.r * a.r);
        const mb = b.fixed ? 0 : 1 / ((b.density ?? 0.5) * b.r * b.r);
        const sum = ma + mb;
        const depth = min - d;
        a.x -= nx * depth * (ma / sum);
        a.y -= ny * depth * (ma / sum);
        b.x += nx * depth * (mb / sum);
        b.y += ny * depth * (mb / sum);
        const rel = ((b.vx || 0) - (a.vx || 0)) * nx + ((b.vy || 0) - (a.vy || 0)) * ny;
        if (rel >= 0) continue;
        const imp = (-1.2 * rel) / sum;
        if (!a.fixed) {
          a.vx -= nx * imp * ma;
          a.vy -= ny * imp * ma;
        }
        if (!b.fixed) {
          b.vx += nx * imp * mb;
          b.vy += ny * imp * mb;
        }
      }
    }
  }

  // Wasser aus dem Körper schieben; harte Treffer stoßen ihn an.
  _displace(b) {
    const reach = b.r + 0.2;
    const n = this._query(b.x, b.y, reach, 0, this._hits);
    const bvx = b.vx || 0;
    const bvy = b.vy || 0;
    const mass = Math.max(8, (b.density ?? 0.5) * Math.PI * b.r * b.r * RHO0);
    let ix = 0;
    let iy = 0;
    let hit = 0;
    for (let i = 0; i < n; i++) {
      const p = this._hits[i];
      const dx = this.x[p] - b.x;
      const dy = this.y[p] - b.y;
      const d = Math.hypot(dx, dy) || 1e-3;
      const ex = dx / d;
      const ey = dy / d;
      const rel = (this.vx[p] - bvx) * ex + (this.vy[p] - bvy) * ey;
      if (rel < 0) {
        const speed = -rel;
        if (speed > hit) hit = speed;
        if (speed > 7) {
          ix -= ex * (speed - 7);
          iy -= ey * (speed - 7);
        }
        this.vx[p] -= rel * ex;
        this.vy[p] -= rel * ey;
      }
      const nx = b.x + ex * reach;
      const ny = b.y + ey * reach;
      if (this._dist(nx, ny) >= TUNING.margin && (nx - CX) ** 2 + (ny - CY) ** 2 <= SKY_R * SKY_R) {
        this.x[p] = nx;
        this.y[p] = ny;
      }
    }
    b.hit = hit;
    if (!b.fixed && (ix || iy)) {
      let dvx = ix / mass;
      let dvy = iy / mass;
      const len = Math.hypot(dvx, dvy);
      if (len > 8) {
        dvx *= 8 / len;
        dvy *= 8 / len;
      }
      b.vx += dvx;
      b.vy += dvy;
    }
  }
}
