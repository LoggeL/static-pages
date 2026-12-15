// Boden unter dem Scan: füllt die Lücken, die das Ausblenden am Haus reißt, trägt den Schatten
// und bildet den Traufstreifen. Folgt dem Geländemodell; unter dem Haus bleibt er offen.
import * as THREE from 'three';
import { PALETTE } from '../../ui/palette.js';
import { groundAt } from './volumes.js';

// Stützstellen einer Achse: fein am Haus, nach außen gröber; die Hauskanten sind enthalten
function lines(half) {
  const out = [];
  for (let d = half; d < half + 22; d += d < half + 2.4 ? 0.35 : d < half + 8 ? 0.7 : 2) out.push(d);
  out.push(half + 22);
  const inner = [];
  for (let v = -half + 0.7; v < half - 0.3; v += 0.7) inner.push(v);
  return [...out.map((v) => -v).reverse(), ...inner, ...out];
}

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// kleine, wiederholbare Farbstreuung (Kies und Boden wirken sonst wie Plastik)
const noise = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s) - 0.5; };

// Körnung für Boden und Kies: kachelbares Rauschen in Graustufen (Mittel nahe Weiß)
function grainTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const lattice = (n) => {
    const v = Float32Array.from({ length: n * n }, (_, i) => noise(i % n, Math.floor(i / n)) + 0.5);
    return (x, y) => {
      const fx = (x / size) * n, fy = (y / size) * n;
      const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const at = (a, b) => v[((b % n) * n) + (a % n)];
      return (at(ix, iy) * (1 - tx) + at(ix + 1, iy) * tx) * (1 - ty) + (at(ix, iy + 1) * (1 - tx) + at(ix + 1, iy + 1) * tx) * ty;
    };
  };
  const coarse = lattice(8), mid = lattice(32), fine = lattice(128);
  for (let y = 0, k = 0; y < size; y++) {
    for (let x = 0; x < size; x++, k += 4) {
      const v = 0.3 * coarse(x, y) + 0.3 * mid(x, y) + 0.4 * fine(x, y);
      const g = Math.round(255 * Math.min(1, Math.max(0, 0.94 + (v - 0.5) * 0.52)));
      img.data[k] = img.data[k + 1] = img.data[k + 2] = g;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createGroundLayer({ spec, placement, grid }) {
  const hl = spec.footprint.length / 2, hw = spec.footprint.width / 2;
  const xs = lines(hl), zs = lines(hw);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(xs.length * zs.length * 3);
  const nrm = new Float32Array(xs.length * zs.length * 3);
  const col = new Float32Array(xs.length * zs.length * 4);
  const uv = new Float32Array(xs.length * zs.length * 2);
  const index = [];
  for (let j = 0; j < zs.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cz = (zs[j] + zs[j + 1]) / 2;
      if (Math.abs(cx) < hl && Math.abs(cz) < hw) continue;
      const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1;
      index.push(a, c, b, b, c, d);
    }
  }
  for (let k = 1; k < nrm.length; k += 3) nrm[k] = 1;
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 4));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  const grain = grainTexture();
  // unbeleuchtet und ohne Tonwertkurve: die Farben sollen genau an die Splats anschließen
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, map: grain, transparent: true, toneMapped: false });
  const shade = new THREE.ShadowMaterial({ color: '#202838', opacity: 0.3, depthWrite: false });
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = 'scan-boden';
  mesh.renderOrder = -10; // vor den Splats: sie zeichnen darüber, was über dem Boden liegt
  const shadow = new THREE.Mesh(geo, shade);
  shadow.receiveShadow = true;
  shadow.renderOrder = -9;
  mesh.add(shadow);

  const gravel = new THREE.Color(PALETTE.gravel);
  const c = new THREE.Color(), scan = new THREE.Color();
  let colors = null;

  // Bodenfarbe des Scans an (x, z), bilinear: [Farbe in scan, Gewicht]
  function scanColor(x, z) {
    if (!colors) return 0;
    const u = (x - colors.x0) / colors.cell - 0.5, v = (z - colors.z0) / colors.cell - 0.5;
    const iu = Math.floor(u), iv = Math.floor(v);
    let r = 0, g = 0, b = 0, w = 0;
    for (let dv = -1; dv <= 2; dv++) {
      for (let du = -1; du <= 2; du++) {
        const a = iu + du, bb = iv + dv;
        if (a < 0 || bb < 0 || a >= colors.nx || bb >= colors.nz) continue;
        const k = (bb * colors.nx + a) * 4;
        const weight = colors.data[k + 3] * Math.max(0, 1 - Math.hypot(a - u, bb - v) / 2.2);
        r += colors.data[k] * weight; g += colors.data[k + 1] * weight; b += colors.data[k + 2] * weight; w += weight;
      }
    }
    if (w <= 0) return 0;
    scan.setRGB(r / w, g / w, b / w, THREE.SRGBColorSpace);
    return Math.min(1, w);
  }

  function build(style, pl) {
    const studio = style === 'studio';
    const map = studio ? null : grain; // ohne Umgebung glatt, sonst wirkt der Boden wie Stein
    if (material.map !== map) { material.map = map; material.needsUpdate = true; }
    const near = new THREE.Color(studio ? '#d9d3c4' : '#8c8a72');
    const far = new THREE.Color(studio ? '#e9e5da' : '#a3a38a');
    const cos = Math.cos(pl.rotationY), sin = Math.sin(pl.rotationY);
    for (let j = 0, k = 0; j < zs.length; j++) {
      for (let i = 0; i < xs.length; i++, k++) {
        const lx = xs[i], lz = zs[j];
        const wx = pl.center[0] + lx * cos + lz * sin, wz = pl.center[2] - lx * sin + lz * cos;
        const d = Math.hypot(Math.max(0, Math.abs(lx) - hl), Math.max(0, Math.abs(lz) - hw));
        // leicht geglättet, das 0,5-m-Raster ist sonst stufig
        let y = 0;
        for (const [ox, oz] of [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) y += groundAt(grid, wx + ox, wz + oz) / 5;
        // weit draußen kennt das Geländemodell nichts: zur Ebene auslaufen lassen
        y += (groundAt(grid, pl.center[0], pl.center[2]) - y) * smooth(7, 17, d);
        pos.set([wx, y - (d < 1 ? 0.05 : 0.05 + 0.25 * smooth(1, 5, d)), wz], k * 3);
        uv.set([wx / 3.2, wz / 3.2], k * 2);
        c.copy(near).lerp(far, smooth(2, 14, d));
        const w = studio ? 0 : scanColor(wx, wz);
        if (w > 0) c.lerp(scan, w * 0.85);
        const strip = 1 - smooth(0.55, 0.9, d);
        c.lerp(gravel, strip * 0.85);
        c.multiplyScalar(1 - 0.32 * (1 - smooth(0, 1.1, d))); // Kontaktschatten am Sockel
        c.offsetHSL(0, 0, noise(wx, wz) * (strip > 0.5 ? 0.06 : 0.02));
        col.set([c.r, c.g, c.b, 1 - smooth(studio ? 5 : 10, studio ? 17 : 26, d)], k * 4);
      }
    }
    for (const name of ['position', 'color', 'uv']) geo.attributes[name].needsUpdate = true;
    geo.computeBoundingSphere();
  }

  let style = null, current = placement;
  return {
    mesh,
    set(nextStyle, pl = current) {
      if (nextStyle === style && pl === current) return;
      style = nextStyle; current = pl;
      build(style, current);
    },
    // mittlere Bodenfarbe der geladenen Stufe (scan-analysis.js)
    setColors(next) {
      colors = next;
      if (style) build(style, current);
    },
    dispose() { geo.dispose(); material.dispose(); shade.dispose(); grain.dispose(); mesh.removeFromParent(); },
  };
}
