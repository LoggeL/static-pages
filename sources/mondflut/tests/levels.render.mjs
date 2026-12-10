// Gemeinsame Hilfen für Test und Testseite: Level mit echtem Gelände und echtem Wasser (aber einer Attrappe
// für die Wesen) aufbauen und als Pixelbild zeichnen. Läuft in Node und im Browser. Ohne Audio.
import { WORLD, CX, CY, PARTICLE_SPACING, DEFAULT_THEME } from '../src/config.js';
import { Terrain, MAT, polar, radiusOf } from '../src/sim/terrain.js';
import { FluidSim } from '../src/sim/fluid.js';

// Gleicher Zufallsgenerator wie in session.js, damit die Rauheit übereinstimmt.
export function seeded(text) {
  let a = 2166136261;
  for (let i = 0; i < text.length; i++) a = Math.imul(a ^ text.charCodeAt(i), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const GRID = Math.round(WORLD / PARTICLE_SPACING);
export const indexOf = (x, y) => {
  const gx = Math.floor(x / PARTICLE_SPACING);
  const gy = Math.floor(y / PARTICLE_SPACING);
  return gx < 0 || gy < 0 || gx >= GRID || gy >= GRID ? -1 : gy * GRID + gx;
};

export function buildLevel(level) {
  const terrain = new Terrain();
  const sim = new FluidSim(terrain);
  const fills = [];
  const specs = [];
  const fill = sim.fill.bind(sim);
  sim.fill = (predicate, spacing) => {
    const start = sim.count;
    const added = fill(predicate, spacing);
    let maxR = 0;
    for (let p = start; p < sim.count; p++) maxR = Math.max(maxR, radiusOf(sim.x[p], sim.y[p]));
    fills.push({ start, end: sim.count, level: maxR });
    return added;
  };
  const world = {
    add(spec) {
      specs.push(spec);
      return spec;
    },
  };
  level.build({ terrain, sim, world, rng: seeded(level.id) });
  sim.fill = fill;
  return { level, terrain, sim, fills, specs, count: sim.count };
}

// Raster der aktuell vorhandenen Wasserpartikel (1 = Wasser, 2 = Eis).
export function waterGrid(sim) {
  const grid = new Uint8Array(GRID * GRID);
  for (let p = 0; p < sim.count; p++) {
    const i = indexOf(sim.x[p], sim.y[p]);
    if (i >= 0) grid[i] = sim.state[p] ? 2 : 1;
  }
  return grid;
}

// Ungefähre Abmessungen der Wesen aus entities.js (nur für das Bild).
export const SIZES = {
  house: { w: 4.4, h: 6 },
  fire: { w: 4.4, h: 6 },
  garden: { w: 5, h: 1.8 },
  vent: { w: 6, h: 3.2 },
  lighthouse: { w: 3.2, h: 11 },
  wheel: { radius: 4.5 },
  boat: { radius: 2.6 },
  whale: { radius: 4.6 },
  duck: { radius: 1.15 },
  drinker: { radius: 1.7 },
  shard: { radius: 1.8 },
};

// Bezugspunkt eines Wesens: Radius (Fußpunkt bzw. Mitte).
export function specR(built, spec) {
  return spec.r ?? built.terrain.surfaceR(spec.angle);
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function rasterize(built, { scale = 5, from = 26, to = 174 } = {}) {
  const theme = { ...DEFAULT_THEME, ...built.level.theme };
  const size = Math.round((to - from) * scale);
  const data = new Uint8ClampedArray(size * size * 4);
  const sky = theme.sky.map(hex);
  const materials = {
    [MAT.SOIL]: hex(theme.soil),
    [MAT.ROCK]: hex(theme.rock),
    [MAT.SAND]: [226, 196, 138],
    [MAT.SNOW]: [236, 242, 255],
    [MAT.BASALT]: mix(hex(theme.soilDeep), [90, 80, 100], 0.5),
    [MAT.BRASS]: [214, 168, 74],
  };
  const shallow = hex(theme.waterShallow);
  const deep = hex(theme.waterDeep);
  const rim = hex(theme.rim);
  const soilDeep = hex(theme.soilDeep);
  const { terrain } = built;
  const water = waterGrid(built.sim);
  // Lücken zwischen bewegten Partikeln schließen.
  const wetAt = (x, y) => {
    for (const [ox, oy] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const i = indexOf(x + ox, y + oy);
      if (i >= 0 && water[i]) return water[i];
    }
    return 0;
  };

  const set = (px, py, c) => {
    if (px < 0 || py < 0 || px >= size || py >= size) return;
    const o = (py * size + px) * 4;
    data[o] = c[0];
    data[o + 1] = c[1];
    data[o + 2] = c[2];
    data[o + 3] = 255;
  };

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = from + (px + 0.5) / scale;
      const y = from + (py + 0.5) / scale;
      const d = terrain.dist(x, y);
      const r = radiusOf(x, y);
      let c;
      if (d < 0) {
        c = materials[terrain.material(x, y)];
        if (d < -4) c = mix(c, soilDeep, Math.min(0.75, (-d - 4) / 14));
        if (d > -0.9) c = mix(c, rim, 0.8);
      } else {
        c = mix(sky[1], sky[0], Math.min(1, Math.max(0, (r - 40) / 55)));
        const w = wetAt(x, y);
        if (w === 2) c = [210, 236, 255];
        else if (w) c = mix(shallow, deep, Math.min(1, d / 12));
      }
      set(px, py, c);
    }
  }

  const toPx = (v) => (v - from) * scale;
  // Pixel innerhalb einer Form einfärben; inside(x, y) in Weltkoordinaten.
  const shape = (x, y, reach, inside, color) => {
    for (let py = Math.floor(toPx(y - reach)); py <= toPx(y + reach); py++) {
      for (let px = Math.floor(toPx(x - reach)); px <= toPx(x + reach); px++) {
        if (inside(from + (px + 0.5) / scale - x, from + (py + 0.5) / scale - y)) set(px, py, color);
      }
    }
  };
  const disc = (x, y, radius, color) => shape(x, y, radius, (dx, dy) => Math.hypot(dx, dy) <= radius, color);
  const ring = (x, y, radius, color, width = 0.5) =>
    shape(x, y, radius + width, (dx, dy) => Math.abs(Math.hypot(dx, dy) - radius) <= width / 2, color);
  const block = (angle, r, w, h, color) => {
    const mid = polar(angle, r + h / 2);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    shape(mid.x, mid.y, Math.hypot(w, h), (dx, dy) => Math.abs(dx * c + dy * s) <= h / 2 && Math.abs(dy * c - dx * s) <= w / 2, color);
  };

  for (const spec of built.specs) {
    const r = specR(built, spec);
    const p = polar(spec.angle ?? 0, r);
    const s = SIZES[spec.type];
    switch (spec.type) {
      case 'house':
        block(spec.angle, r, s.w, s.h * 0.65, [255, 214, 120]);
        block(spec.angle, r + s.h * 0.65, s.w * 0.7, s.h * 0.35, [190, 80, 70]);
        break;
      case 'fire':
        block(spec.angle, r, s.w, s.h * 0.6, [140, 70, 50]);
        disc(polar(spec.angle, r + 3.4).x, polar(spec.angle, r + 3.4).y, 1.8, [255, 90, 30]);
        break;
      case 'garden':
        block(spec.angle, r, s.w, s.h, [80, 220, 70]);
        disc(polar(spec.angle, r + 2.4).x, polar(spec.angle, r + 2.4).y, 0.9, [255, 110, 170]);
        break;
      case 'vent':
        block(spec.angle, r, s.w, s.h, [255, 120, 20]);
        break;
      case 'lighthouse':
        block(spec.angle, r, s.w, s.h, [250, 250, 250]);
        block(spec.angle, r + s.h * 0.75, s.w, s.h * 0.25, [255, 220, 80]);
        break;
      case 'wheel': {
        const m = spec.r === undefined ? polar(spec.angle, r + s.radius * 0.92) : p;
        ring(m.x, m.y, s.radius, [200, 140, 80], 1.1);
        disc(m.x, m.y, 0.9, [200, 140, 80]);
        break;
      }
      case 'boat':
        disc(p.x, p.y, s.radius, [150, 90, 55]);
        break;
      case 'whale':
        disc(p.x, p.y, s.radius, [90, 110, 190]);
        break;
      case 'duck':
        disc(p.x, p.y, s.radius, [255, 235, 60]);
        break;
      case 'drinker':
        disc(polar(spec.angle, r + s.radius).x, polar(spec.angle, r + s.radius).y, s.radius, [200, 80, 255]);
        break;
      case 'shard':
        shape(p.x, p.y, s.radius, (dx, dy) => Math.abs(dx) + Math.abs(dy) <= s.radius, [255, 255, 255]);
        break;
      case 'harbor': {
        // Verankerter Hafen: Steg schwimmt auf dem Wasser über dem Grund.
        let top = r;
        for (let h = r; h < 70; h += 0.5) {
          const q = polar(spec.angle, h);
          if (wetAt(q.x, q.y)) top = h;
        }
        const m = polar(spec.angle, top + 1.5);
        ring(m.x, m.y, spec.radius, [255, 255, 255], 0.5);
        break;
      }
      case 'cistern':
        ring(p.x, p.y, spec.radius, [255, 255, 255], 0.5);
        break;
      case 'wyrm':
        ring(CX, CY, spec.orbit, [255, 80, 160], 0.25);
        disc(polar(spec.angle, spec.orbit).x, polar(spec.angle, spec.orbit).y, 4, [255, 80, 160]);
        break;
      default:
        break;
    }
  }

  // Hilfskreis: auf Hochformat-Bildschirmen sichtbarer Halbmesser.
  ring(CX, CY, 64, [90, 90, 130], 0.15);
  return { width: size, height: size, data };
}
