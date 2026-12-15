// Kachelbare Texturen als reine Pixeldaten: Albedo (sRGB), Normalen aus einem Höhenfeld in Metern
// und Rauheit. Ohne DOM und three.js, fester Zufall – gleiche Eingabe ergibt gleiches Bild.
// Jede Textur wird erst beim ersten Gebrauch erzeugt.

const N = 512;
const MASK = N - 1;

// ---------------------------------------------------------------------------
// Zufall und periodisches Rauschen
// ---------------------------------------------------------------------------
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Wertrauschen mit `freq` Zellen je Kachel; wird in `out` mit Gewicht addiert.
function addValueNoise(out, freq, weight, seed) {
  const r = rng(seed);
  const lat = new Float32Array(freq * freq);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const i0 = new Int32Array(N);
  const i1 = new Int32Array(N);
  const t = new Float32Array(N);
  for (let x = 0; x < N; x++) {
    const p = (x * freq) / N;
    const c = Math.floor(p);
    const f = p - c;
    i0[x] = c % freq;
    i1[x] = (c + 1) % freq;
    t[x] = f * f * (3 - 2 * f);
  }
  for (let y = 0; y < N; y++) {
    const r0 = i0[y] * freq;
    const r1 = i1[y] * freq;
    const ty = t[y];
    const row = y * N;
    for (let x = 0; x < N; x++) {
      const a = lat[r0 + i0[x]];
      const b = lat[r0 + i1[x]];
      const c = lat[r1 + i0[x]];
      const d = lat[r1 + i1[x]];
      const top = a + (b - a) * t[x];
      out[row + x] += (top + (c + (d - c) * t[x] - top) * ty) * weight;
    }
  }
}

// Fraktales Rauschen, auf [-1, 1] gespreizt (Mittelwert 0).
function fbm(octaves, seed) {
  const f = new Float32Array(N * N);
  octaves.forEach(([freq, w], k) => addValueNoise(f, freq, w, seed * 97 + k));
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < f.length; i++) {
    if (f[i] < min) min = f[i];
    if (f[i] > max) max = f[i];
  }
  const mid = (min + max) / 2;
  const k = 2 / (max - min || 1);
  for (let i = 0; i < f.length; i++) f[i] = (f[i] - mid) * k;
  return f;
}

let fields = null;
function noise() {
  if (fields) return fields;
  const white = new Float32Array(N * N);
  const r = rng(4242);
  for (let i = 0; i < white.length; i++) white[i] = r() * 2 - 1;
  fields = {
    lo: fbm([[4, 0.55], [8, 0.3], [16, 0.15]], 1),
    mid: fbm([[16, 0.5], [32, 0.3], [64, 0.2]], 2),
    fine: fbm([[128, 0.62], [256, 0.38]], 3),
    white,
  };
  return fields;
}

// Ganzzahlige Koordinaten, periodisch in N
const at = (f, x, y) => f[((y & MASK) << 9) | (x & MASK)];

// ---------------------------------------------------------------------------
// Zeichenfläche
// ---------------------------------------------------------------------------
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Maße w/h müssen Zweierpotenzen sein (Umbruch per Bitmaske).
function surface(w, h, tileU, tileV, roughness) {
  const s = {
    w, h, tile: [tileU, tileV],
    albedo: new Uint8ClampedArray(w * h * 4),
    height: new Float32Array(w * h),
    rough: new Float32Array(w * h).fill(roughness),
  };
  for (let i = 3; i < s.albedo.length; i += 4) s.albedo[i] = 255;
  return s;
}

// Farbe mit Helligkeitsfaktor schreiben
function paint(s, i, c, k = 1) {
  const j = i * 4;
  s.albedo[j] = c[0] * k;
  s.albedo[j + 1] = c[1] * k;
  s.albedo[j + 2] = c[2] * k;
}

function blend(s, i, c, t) {
  const j = i * 4;
  s.albedo[j] += (c[0] - s.albedo[j]) * t;
  s.albedo[j + 1] += (c[1] - s.albedo[j + 1]) * t;
  s.albedo[j + 2] += (c[2] - s.albedo[j + 2]) * t;
}

// Gedrehte Ellipse mit Umbruch; fn(pixelIndex, abstand 0..1)
function stamp(s, cx, cy, rx, ry, angle, fn) {
  const R = Math.ceil(Math.max(rx, ry));
  const co = Math.cos(angle);
  const si = Math.sin(angle);
  const mx = s.w - 1;
  const my = s.h - 1;
  const x0 = Math.round(cx);
  const y0 = Math.round(cy);
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const u = (dx * co + dy * si) / rx;
      const v = (dy * co - dx * si) / ry;
      const d = u * u + v * v;
      if (d < 1) fn(((y0 + dy) & my) * s.w + ((x0 + dx) & mx), d);
    }
  }
}

// Normalen aus dem Höhenfeld (Meter), Rauheit auf halbe Auflösung
function finish(s) {
  const { w, h, height } = s;
  const normal = new Uint8ClampedArray(w * h * 4);
  const kx = w / (2 * s.tile[0]);
  const ky = h / (2 * s.tile[1]);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const up = ((y + 1) & (h - 1)) * w;
    const down = ((y - 1) & (h - 1)) * w;
    for (let x = 0; x < w; x++) {
      const nx = -(height[row + ((x + 1) & (w - 1))] - height[row + ((x - 1) & (w - 1))]) * kx;
      const ny = -(height[up + x] - height[down + x]) * ky;
      const l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
      const j = (row + x) * 4;
      normal[j] = nx * l + 127.5;
      normal[j + 1] = ny * l + 127.5;
      normal[j + 2] = l + 127.5;
      normal[j + 3] = 255;
    }
  }
  const rw = w >> 1;
  const rh = h >> 1;
  const roughness = new Uint8ClampedArray(rw * rh * 4);
  for (let y = 0; y < rh; y++) {
    for (let x = 0; x < rw; x++) {
      const i = y * 2 * w + x * 2;
      const v = (s.rough[i] + s.rough[i + 1] + s.rough[i + w] + s.rough[i + w + 1]) * 63.75;
      const j = (y * rw + x) * 4;
      roughness[j] = roughness[j + 1] = roughness[j + 2] = v;
      roughness[j + 3] = 255;
    }
  }
  const bytes = (a) => new Uint8Array(a.buffer);
  return {
    tile: s.tile,
    albedo: { data: bytes(s.albedo), width: w, height: h },
    normal: { data: bytes(normal), width: w, height: h },
    roughness: { data: bytes(roughness), width: rw, height: rh },
  };
}

// Vertauscht u und v (Maserung senkrecht statt waagerecht)
function transpose(s) {
  const t = surface(s.h, s.w, s.tile[1], s.tile[0], 1);
  const src = new Uint32Array(s.albedo.buffer);
  const dst = new Uint32Array(t.albedo.buffer);
  for (let y = 0; y < t.h; y++) {
    for (let x = 0; x < t.w; x++) {
      const a = x * s.w + y;
      const b = y * t.w + x;
      dst[b] = src[a];
      t.height[b] = s.height[a];
      t.rough[b] = s.rough[a];
    }
  }
  return t;
}

// ---------------------------------------------------------------------------
// Einzelne Oberflächen
// ---------------------------------------------------------------------------

// Mineralischer Kalkputz, fast neutral – den Farbton setzt das Material.
function plaster() {
  const s = surface(512, 512, 2.4, 2.4, 0.94);
  const n = noise();
  const base = hex('#ecebe7');
  const warm = hex('#e8e4db');
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      const cloud = at(n.lo, x, y);
      const trowel = at(n.mid, x + 37, y * 2 + 11);
      const grain = at(n.fine, x, y);
      const pore = at(n.white, x, y);
      paint(s, i, mix3(base, warm, smooth(-0.2, 0.75, at(n.lo, x + 211, y + 89))), 1 + cloud * 0.018 + trowel * 0.016 + grain * 0.03 + pore * 0.018);
      s.height[i] = trowel * 0.0007 + grain * 0.0006 + at(n.mid, x * 3, y * 3) * 0.00045 - (pore < -0.985 ? 0.0012 : 0);
      if (pore < -0.985) paint(s, i, base, 0.9);
    }
  }
  return s;
}

// Roter Pfälzer Buntsandstein: Schichtung, Körnung, dunkle und helle Einschlüsse
const SAND = ['#93655a', '#9e6f60', '#8a5c55', '#a37866', '#946763', '#9f7f6d'].map(hex);

function sandTexel(n, x, y, base) {
  // Schichtung nur angedeutet und unruhig, sonst liest sie sich wie Holzmaserung
  const warp = at(n.lo, x, y) * 14 + at(n.mid, x + 64, y) * 7;
  const bed = at(n.mid, (x * 0.5) | 0, (y + warp) | 0);
  const thin = at(n.fine, (x * 0.25) | 0, ((y + warp * 1.4) * 0.5) | 0);
  const grain = at(n.white, x + 17, y + 401);
  let k = 1 + bed * 0.03 + thin * 0.022 + grain * 0.08 + at(n.fine, x, y) * 0.07 + at(n.mid, x * 2 + 9, y * 2) * 0.05
    + at(n.lo, x * 2 + 300, y * 2) * 0.055;
  if (grain > 0.975) k *= 1.22;
  if (grain < -0.975) k *= 0.72;
  return [base[0] * k, base[1] * k * (1 + bed * 0.02), base[2] * k];
}

function sandstone() {
  const s = surface(512, 512, 1.2, 1.2, 0.86);
  const n = noise();
  const base = hex('#9a6c5e');
  const pale = hex('#ab8775');
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      const c = mix3(base, pale, smooth(0.15, 0.8, at(n.lo, x + 99, y * 3 + 40)));
      paint(s, i, sandTexel(n, x, y, c));
      s.height[i] = at(n.mid, x, y * 2) * 0.0011 + at(n.fine, x, y) * 0.0005 + at(n.white, x, y) * 0.00018;
    }
  }
  return s;
}

// Sockel: Schichtenmauerwerk aus Sandsteinquadern mit hellen Kalkfugen
function ashlar() {
  const W = 1024;
  const H = 512;
  const s = surface(W, H, 3.2, 1.6, 0.9);
  const n = noise();
  const r = rng(77);
  const px = 3.2 / W;
  const mortar = hex('#c3b5a0');
  const courses = [0.32, 0.27, 0.34, 0.29, 0.38];
  const half = 0.0075; // halbe Fugenbreite in m
  let v0 = 0;
  courses.forEach((ch, row) => {
    // Steinlängen so wählen, dass die Reihe genau eine Kachel füllt
    const lens = [];
    let sum = 0;
    while (sum < 3.2 - 0.01) {
      const l = 0.42 + r() * 0.5;
      lens.push(l);
      sum += l;
    }
    const scale = 3.2 / sum;
    let u0 = r() * 0.6 + (row % 2) * 0.25;
    for (let b = 0; b < lens.length; b++) {
      const len = lens[b] * scale;
      const base = SAND[Math.floor(r() * SAND.length)];
      const tone = 0.93 + r() * 0.14;
      const ox = Math.floor(r() * 512);
      const oy = Math.floor(r() * 512);
      const tiltU = (r() - 0.5) * 0.006;
      const tiltV = (r() - 0.5) * 0.008;
      const xa = Math.round(u0 / px);
      const xb = Math.round((u0 + len) / px);
      const ya = Math.round(v0 / px);
      const yb = Math.round((v0 + ch) / px);
      for (let y = ya; y < yb; y++) {
        for (let x = xa; x < xb; x++) {
          const i = y * W + (x & (W - 1));
          const du = Math.min((x + 0.5) * px - u0, u0 + len - (x + 0.5) * px);
          const dv = Math.min((y + 0.5) * px - v0, v0 + ch - (y + 0.5) * px);
          // unregelmäßige Steinkanten
          const d = Math.min(du, dv) + at(n.mid, x, y) * 0.004 - half;
          if (d < 0) {
            paint(s, i, mortar, 1 + at(n.white, x, y) * 0.07 + at(n.mid, x * 2, y * 2) * 0.05);
            s.height[i] = -0.004 + at(n.fine, x, y) * 0.0008;
            s.rough[i] = 0.96;
          } else {
            const edge = 1 - smooth(0, 0.014, d);
            paint(s, i, sandTexel(n, x + ox, y + oy, base), tone * (1 - edge * 0.13));
            // bossierte Sichtfläche: gewölbt, rau, leicht schief versetzt
            s.height[i] = smooth(0, 0.045, d) * (0.007 + at(n.lo, x * 2 + ox, y * 2 + oy) * 0.006)
              + at(n.mid, x + ox, y + oy) * 0.0028 + at(n.fine, x, y) * 0.0009
              + tiltU * ((x * px - u0) / len - 0.5) + tiltV * ((y * px - v0) / ch - 0.5);
          }
        }
      }
      u0 += len;
    }
    v0 += ch;
  });
  return s;
}

// Unglasierter Ton für Einzelziegel: Brandfarbe, Flammungen, etwas Flechte
const CLAY = hex('#8e5142');
const CLAY_DARK = hex('#724136');
const CLAY_LIGHT = hex('#9e6650');

function clayTexel(n, x, y) {
  let c = mix3(CLAY, CLAY_DARK, smooth(0.1, 0.85, at(n.lo, x, y)) * 0.7);
  c = mix3(c, CLAY_LIGHT, smooth(0.15, 0.85, at(n.lo, x + 190, y + 320)) * 0.6);
  const speck = at(n.white, x + 9, y + 77);
  let k = 1 + at(n.mid, x, y) * 0.06 + speck * 0.05;
  if (speck < -0.98) k *= 0.68;
  return [c[0] * k, c[1] * k, c[2] * k];
}

function clay() {
  const s = surface(512, 512, 1.0, 1.0, 0.8);
  const n = noise();
  const lichen = hex('#9a9a7c');
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      paint(s, i, clayTexel(n, x, y));
      const l = smooth(0.35, 0.75, at(n.mid, x * 2 + 31, y * 2)) * smooth(0.2, 0.8, at(n.lo, x + 40, y + 250));
      if (l > 0 && at(n.white, x, y + 5) > 0.2) blend(s, i, lichen, l * 0.45);
      s.height[i] = at(n.mid, x, y) * 0.0009 + at(n.fine, x, y) * 0.0004;
      s.rough[i] = 0.76 + at(n.lo, x, y) * 0.08;
    }
  }
  return s;
}

// Ziegeldeckung als Fläche (geringe Qualität, Nachbardächer): 6 Ziegel × 4 Reihen
function roofPattern() {
  const s = surface(512, 512, 1.2, 1.32, 0.8);
  const n = noise();
  const r = rng(31);
  const cols = 6;
  const rows = 4;
  const tones = Array.from({ length: cols * rows }, () => 0.86 + r() * 0.26);
  for (let y = 0; y < 512; y++) {
    const rowF = (y / 512) * rows;
    const row = Math.floor(rowF);
    const p = rowF - row; // 0 = Unterkante des Ziegels
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      const colF = (x / 512) * cols + (row % 2) * 0.5;
      const col = Math.floor(colF) % cols;
      const q = colF - Math.floor(colF);
      const joint = smooth(0.035, 0.0, Math.min(q, 1 - q));
      const shade = smooth(0.82, 1.0, p); // Schlagschatten unter der nächsten Reihe
      const lip = 1 - smooth(0.0, 0.07, p);
      paint(s, i, clayTexel(n, x + row * 101, y + col * 57),
        tones[row * cols + col] * (1 - shade * 0.38) * (1 - joint * 0.3) * (1 + lip * 0.1));
      // zwei Mulden je Ziegel, Unterkante aufliegend
      s.height[i] = 0.017 * (1 - p) + 0.006 * Math.cos(q * Math.PI * 4) - joint * 0.005 + at(n.mid, x, y) * 0.0008;
    }
  }
  return s;
}

// Geölte Eiche, Maserung entlang u
const OAK = hex('#a57e5a');
const OAK_DARK = hex('#82603f');
const OAK_LIGHT = hex('#bd9a73');

function oakTexel(n, x, y, sy) {
  const warp = at(n.lo, x, y * 2) * 9 + at(n.mid, x, y) * 1.6;
  const ring = at(n.mid, (x * 0.25) | 0, ((y + warp) * sy) | 0);
  const fiber = at(n.fine, (x * 0.2) | 0, ((y + warp * 0.5) * sy * 1.6) | 0);
  let c = mix3(OAK, OAK_DARK, smooth(0.0, 0.6, ring));
  c = mix3(c, OAK_LIGHT, smooth(0.05, 0.7, -ring));
  const pore = at(n.white, x >> 2, y + 3);
  const k = 1 + fiber * 0.09 + at(n.lo, x + 77, y * 3) * 0.06 - (pore > 0.9 ? 0.09 : 0);
  return { c: [c[0] * k, c[1] * k, c[2] * k], ring, fiber };
}

// Schalung/Bretter: Fugen alle `board` Meter
function wood(board = 0.25) {
  const s = surface(512, 256, 2.0, 1.0, 0.56);
  const n = noise();
  const r = rng(5);
  const count = Math.round(1.0 / board);
  const boards = Array.from({ length: count }, () => ({ tone: 0.9 + r() * 0.18, ox: Math.floor(r() * 512), oy: Math.floor(r() * 512) }));
  for (let y = 0; y < 256; y++) {
    const f = (y / 256) * count;
    const b = boards[Math.floor(f)];
    const gap = Math.min(f - Math.floor(f), Math.ceil(f) - f) * (256 / count); // px zur Fuge
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      const t = oakTexel(n, x + b.ox, y + b.oy, 2.2);
      const g = clamp01(1.4 - gap);
      paint(s, i, t.c, b.tone * (1 - g * 0.32));
      s.height[i] = t.fiber * 0.00035 - smooth(3, 0, gap) * 0.0014;
      s.rough[i] = 0.54 + t.ring * 0.08 + g * 0.3;
    }
  }
  return s;
}

// Dielenboden: 0,20 m breite Dielen mit versetzten Stößen
function planks() {
  const s = surface(512, 512, 2.0, 2.0, 0.5);
  const n = noise();
  const r = rng(19);
  const rows = 10;
  const rowPx = 512 / rows;
  const layout = Array.from({ length: rows }, () => {
    const joints = [];
    let u = r() * 200;
    const first = u;
    while (u < first + 512 - 150) {
      joints.push({ x: u, tone: 0.93 + r() * 0.13, ox: Math.floor(r() * 512), oy: Math.floor(r() * 512) });
      u += 150 + r() * 200;
    }
    return joints;
  });
  for (let y = 0; y < 512; y++) {
    const row = Math.floor(y / rowPx);
    const list = layout[row];
    const dy = Math.min(y - row * rowPx, (row + 1) * rowPx - y);
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      let k = list.length - 1;
      for (let j = 0; j < list.length; j++) if (x >= list[j].x) k = j;
      const p = list[k];
      const dx = Math.min(...[0, -512, 512].map((o) => Math.abs(x - p.x + o)));
      const t = oakTexel(n, x + p.ox, y + p.oy, 2.0);
      const g = clamp01(1.3 - Math.min(dy, dx));
      paint(s, i, mix3(t.c, OAK_LIGHT, 0.22), p.tone * (1 - g * 0.3));
      s.height[i] = t.fiber * 0.0002 - smooth(2.5, 0, Math.min(dy, dx)) * 0.0008;
      s.rough[i] = 0.46 + t.ring * 0.08 + g * 0.3;
    }
  }
  return s;
}

// Feinsteinzeug 60 × 60 cm mit 4 mm Fuge
function floorTile() {
  const s = surface(512, 512, 2.4, 2.4, 0.38);
  const n = noise();
  const r = rng(23);
  const tones = Array.from({ length: 16 }, () => ({ k: 0.95 + r() * 0.09, ox: Math.floor(r() * 512), oy: Math.floor(r() * 512) }));
  const base = hex('#cbc6ba');
  const vein = hex('#aaa59b');
  const grout = hex('#9d988e');
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      const tx = x >> 7;
      const ty = y >> 7;
      const t = tones[ty * 4 + tx];
      const d = Math.min(x & 127, 127 - (x & 127), y & 127, 127 - (y & 127));
      const c = mix3(base, vein, smooth(0.1, 0.8, at(n.lo, x * 2 + t.ox, y + t.oy)) * 0.6);
      paint(s, i, c, t.k + at(n.mid, x + t.ox, y + t.oy) * 0.025 + at(n.white, x, y) * 0.02);
      s.height[i] = at(n.mid, x, y) * 0.0002;
      s.rough[i] = 0.36 + at(n.lo, x, y) * 0.07;
      if (d < 1) {
        paint(s, i, grout);
        s.height[i] = -0.0012;
        s.rough[i] = 0.9;
      }
    }
  }
  return s;
}

// Estrich/Beton, neutral
function screed() {
  const s = surface(256, 256, 2.0, 2.0, 0.88);
  const n = noise();
  const base = hex('#dedcd7');
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const sp = at(n.white, x + 50, y + 90);
      paint(s, i, base, 1 + at(n.lo, x * 2, y * 2) * 0.06 + at(n.mid, x * 2, y * 2) * 0.035 + sp * 0.035 - (sp < -0.97 ? 0.14 : 0));
      s.height[i] = at(n.mid, x * 2, y * 2) * 0.0005 + at(n.white, x, y) * 0.0002;
    }
  }
  return s;
}

// Betonpflaster 24 × 16 cm im Läuferverband
function paving() {
  const s = surface(512, 512, 1.92, 1.92, 0.9);
  const n = noise();
  const r = rng(41);
  const cols = 8;
  const rows = 12;
  const palette = ['#aca497', '#a59d91', '#b1a99b', '#a09990', '#a9a092', '#a5a299'].map(hex);
  const stones = Array.from({ length: cols * rows }, () => ({
    c: palette[Math.floor(r() * palette.length)], k: 0.96 + r() * 0.08, lift: (r() - 0.5) * 0.002, ox: Math.floor(r() * 512),
  }));
  const joint = hex('#8a8172');
  const sw = 512 / cols;
  const sh = 512 / rows;
  for (let y = 0; y < 512; y++) {
    const row = Math.floor(y / sh);
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      const xx = x + (row % 2) * (sw / 2);
      const col = Math.floor(xx / sw) % cols;
      const st = stones[row * cols + col];
      const fx = xx % sw;
      const fy = y - row * sh;
      const d = Math.min(fx, sw - fx, fy, sh - fy) + at(n.mid, x, y) * 0.8 - 1.1;
      const sp = at(n.white, x + st.ox, y);
      if (d < 0) {
        paint(s, i, joint, 1 + sp * 0.12);
        s.height[i] = -0.005;
      } else {
        paint(s, i, st.c, st.k * (1 + sp * 0.07 + at(n.mid, x + st.ox, y) * 0.04 - (1 - smooth(0, 3, d)) * 0.08));
        s.height[i] = smooth(0, 3.5, d) * 0.004 + st.lift + at(n.fine, x, y) * 0.0006;
      }
    }
  }
  return s;
}

// Kies 8/16: einzelne Körner übereinander gestreut
function gravel() {
  const s = surface(512, 512, 1.5, 1.5, 0.92);
  const n = noise();
  const r = rng(59);
  const bed = hex('#948b7c');
  for (let i = 0; i < 512 * 512; i++) {
    paint(s, i, bed, 1 + n.white[i] * 0.12);
    s.height[i] = -0.004 + n.white[i] * 0.001;
  }
  const tones = ['#bdb6a8', '#b0a794', '#a09a8d', '#c5bfb2', '#a89d89', '#999489', '#b4a894'].map(hex);
  for (let k = 0; k < 5200; k++) {
    // gleichmäßig über ein Raster streuen, sonst klumpt es
    const cx = ((k % 72) + r() * 1.4) * (512 / 72);
    const cy = (Math.floor(k / 72) + r() * 1.4) * (512 / 72);
    const rx = 2.8 + r() * 3.6;
    const ry = rx * (0.55 + r() * 0.4);
    const c = tones[Math.floor(r() * tones.length)];
    const k0 = 0.94 + r() * 0.12;
    const top = r() * 0.004;
    stamp(s, cx, cy, rx, ry, r() * Math.PI, (i, d) => {
      const h = top + Math.sqrt(1 - d) * 0.005;
      if (h <= s.height[i]) return;
      s.height[i] = h;
      paint(s, i, c, k0 * (1 - d * 0.22) + n.white[i] * 0.05);
    });
  }
  return s;
}

function asphalt() {
  const s = surface(512, 512, 2.5, 2.5, 0.9);
  const n = noise();
  const base = hex('#6d6e6c');
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      const w = at(n.white, x, y);
      const chip = at(n.fine, x + 200, y + 100);
      paint(s, i, base, 1 + at(n.lo, x, y) * 0.07 + at(n.mid, x * 2, y * 2) * 0.05 + w * 0.09 + chip * 0.12);
      s.height[i] = chip * 0.0012 + w * 0.0005;
      s.rough[i] = 0.9 - (chip > 0.5 ? 0.12 : 0);
    }
  }
  return s;
}

// Rasen: Farbflecken plus kurze Halme
function grass() {
  const s = surface(512, 512, 3.2, 3.2, 0.95);
  const n = noise();
  const r = rng(67);
  const green = hex('#738848');
  const deep = hex('#5c733a');
  const dry = hex('#9a9a5c');
  for (let y = 0; y < 512; y++) {
    for (let x = 0; x < 512; x++) {
      const i = y * 512 + x;
      let c = mix3(green, deep, smooth(-0.1, 0.7, at(n.mid, x, y)));
      c = mix3(c, dry, smooth(0.15, 0.85, at(n.lo, x + 123, y + 45)) * 0.45);
      paint(s, i, c, 1 + at(n.fine, x, y) * 0.1 + at(n.white, x, y) * 0.08);
      s.height[i] = at(n.mid, x * 2, y * 2) * 0.004 + at(n.fine, x, y) * 0.002;
    }
  }
  const tips = ['#8fa257', '#a7b06a', '#677f3e', '#829649', '#4f6632'].map(hex);
  for (let k = 0; k < 9000; k++) {
    const c = tips[Math.floor(r() * tips.length)];
    stamp(s, r() * 512, r() * 512, 2.5 + r() * 3.5, 0.9, r() * Math.PI, (i, d) => {
      blend(s, i, c, (1 - d) * 0.75);
      s.height[i] += (1 - d) * 0.002;
    });
  }
  return s;
}

function soil() {
  const s = surface(256, 256, 1.2, 1.2, 0.97);
  const n = noise();
  const r = rng(71);
  const base = hex('#7b634c');
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      paint(s, i, base, 1 + at(n.lo, x * 2, y * 2) * 0.12 + at(n.mid, x * 2, y * 2) * 0.12 + at(n.white, x, y) * 0.1);
      s.height[i] = at(n.mid, x * 2, y * 2) * 0.008 + at(n.fine, x, y) * 0.002;
    }
  }
  const crumbs = ['#937a5f', '#66513e', '#a08a70', '#5a4636'].map(hex);
  for (let k = 0; k < 900; k++) {
    const c = crumbs[Math.floor(r() * crumbs.length)];
    const rad = 1.2 + r() * r() * 4;
    stamp(s, r() * 256, r() * 256, rad, rad * 0.8, r() * 3, (i, d) => {
      paint(s, i, c, 1.08 - d * 0.3);
      s.height[i] = Math.sqrt(1 - d) * rad * 0.002;
    });
  }
  return s;
}

// Laubwerk: viele Blätter in Grüntönen, dazwischen dunkle Lücken
function foliage() {
  const s = surface(256, 256, 0.9, 0.9, 0.85);
  const n = noise();
  const r = rng(83);
  const gap = hex('#3f5130');
  for (let i = 0; i < 256 * 256; i++) paint(s, i, gap, 1 + n.white[i] * 0.15);
  const leaves = ['#6d8a46', '#7f9a50', '#5b7a3c', '#8fa65c', '#4d6a35', '#76924b'].map(hex);
  for (let k = 0; k < 1100; k++) {
    const c = leaves[Math.floor(r() * leaves.length)];
    const rx = 5 + r() * 6;
    stamp(s, r() * 256, r() * 256, rx, rx * 0.52, r() * Math.PI, (i, d) => {
      paint(s, i, c, 1.12 - d * 0.28);
      s.height[i] = k * 0.00001 + (1 - d) * 0.006;
    });
  }
  return s;
}

function bark() {
  const s = surface(256, 256, 0.6, 0.9, 0.97);
  const n = noise();
  const base = hex('#77614d');
  const furrow = hex('#4e3f32');
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const f = at(n.mid, x * 4 + ((at(n.lo, x, y * 2) * 20) | 0), y);
      const c = mix3(base, furrow, smooth(0.0, 0.55, f));
      paint(s, i, c, 1 + at(n.fine, x * 2, y) * 0.12 + at(n.lo, x * 2, y * 2) * 0.1);
      s.height[i] = -smooth(0.0, 0.6, f) * 0.012 + at(n.fine, x, y) * 0.002;
    }
  }
  return s;
}

// Zaunlatten: 9 cm breit mit Fuge
function fence() {
  return transpose(wood(0.1));
}

// Gewebe, neutral – Farbton über das Material
function fabric() {
  const s = surface(128, 128, 0.32, 0.32, 0.96);
  const n = noise();
  for (let y = 0; y < 128; y++) {
    for (let x = 0; x < 128; x++) {
      const i = y * 128 + x;
      const over = ((x >> 2) + (y >> 2)) & 1;
      const t = over ? (x & 3) : (y & 3);
      const bulge = t === 1 || t === 2 ? 1 : 0.4;
      const slub = over ? at(n.mid, x * 4, y >> 2) : at(n.mid, x >> 2, y * 4);
      paint(s, i, [228, 228, 228], 0.93 + bulge * 0.07 + slub * 0.08 + at(n.white, x, y) * 0.04);
      s.height[i] = bulge * 0.0009 + slub * 0.0003;
    }
  }
  return s;
}

// Titanzink: matte Patina mit weichen Wolken
function zinc() {
  const s = surface(256, 256, 1.0, 1.0, 0.46);
  const n = noise();
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const c = at(n.lo, x * 2, y * 2);
      paint(s, i, [226, 229, 230], 1 + c * 0.06 + at(n.mid, x, y * 4) * 0.035 + at(n.white, x, y) * 0.015);
      s.height[i] = at(n.mid, x * 2, y * 2) * 0.00015;
      s.rough[i] = 0.46 + c * 0.09;
    }
  }
  return s;
}

// Feines Sprenkelmuster (Arbeitsplatte, Guss)
function speckle() {
  const s = surface(256, 256, 0.8, 0.8, 0.34);
  const n = noise();
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      const i = y * 256 + x;
      const w = at(n.white, x + 3, y + 8);
      paint(s, i, [215, 215, 212], 1 + at(n.mid, x * 2, y * 2) * 0.05 + w * 0.08 + (w > 0.95 ? 0.14 : 0));
      s.height[i] = w * 0.00006;
    }
  }
  return s;
}

// Nachbardächer: gleiche Deckung ohne Buntheit, den gedämpften Ton setzt das Material
function roofNeutral() {
  const s = roofPattern();
  const a = s.albedo;
  for (let j = 0; j < a.length; j += 4) a[j] = a[j + 1] = a[j + 2] = (a[j] * 0.3 + a[j + 1] * 0.59 + a[j + 2] * 0.11) * 2.1;
  return s;
}

const GENERATORS = {
  plaster, sandstone, ashlar, clay, roofPattern, roofNeutral,
  wood: () => wood(0.25),
  woodV: () => transpose(wood(0.14)),
  planks, floorTile, screed, paving, gravel, asphalt, grass, soil, foliage, bark, fence, fabric, zinc, speckle,
};

export const TEXTURE_KINDS = Object.keys(GENERATORS);

// → { tile: [u, v] in Metern, albedo, normal, roughness: { data, width, height } }
export function generateTexture(kind) {
  const make = GENERATORS[kind];
  if (!make) throw new Error(`Unbekannte Textur: ${kind}`);
  return finish(make());
}
