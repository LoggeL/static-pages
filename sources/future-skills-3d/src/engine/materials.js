/**
 * Procedural PBR Material Studio & 3D Workpiece Factories for "Welches Grau war's?"
 * Directly bound to verified RENOLIT EXOFOL PX variants in src/data/verified-sources.js.
 * Generates deterministic, offline-only Canvas Normal/Roughness/Albedo maps for:
 *   a: Anthrazitgrau 7016         (Prägung 1 167 00 — woodgrain-fine)
 *   b: Anthrazitgrau 7016 Glatt   (Prägung 8 083 00 — smooth-satin)
 *   c: Anthrazitgrau 7016 Glatt 2 (Prägung 8 097 00 — micro-sand)
 *   d: Basaltgrau 7012            (Nachbarton, Prägung 1 167 00 — woodgrain-fine)
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RENOLIT_EXOFOL_FACTS } from '../data/verified-sources.js';

export const RAL_7016_HEX = 0x2f353b;

export const STUDIO_COLORS = Object.freeze({
  copper: 0xd64527,
  copperSoft: 0xe88b76,
  petrol: 0x145c6b,
  petrolBright: 0x3fa2b5,
  success: 0x1b7a5e,
  warmStoneLight: 0xeae5dc,
  warmStoneMid: 0xd8d1c5,
  basaltDark: 0x1c2026,
  polymerCarrier: 0x565c64,
  brass: 0xb89b72,
  ivoryCard: 0xf4f1eb,
  gasketRubber: 0x17191d
});

function hexToRgbTuple(hex) {
  const clean = String(hex || '#2f353b').replace('#', '');
  const n = parseInt(clean, 16);
  if (!Number.isFinite(n)) return [47, 53, 59];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function buildVariantEntry(src) {
  const hints = src.pbrHints || {};
  const pattern = hints.pattern || 'smooth-satin';
  // Calibrate deeper architectural sRGB base so ACESFilmic + RoomEnvironment reads as true rich RAL 7016 / 7012
  const rgbMap = {
    a: [34, 39, 44], // Anthrazitgrau 7016 (1 167 00)
    b: [36, 41, 47], // Anthrazitgrau 7016 Glatt (8 083 00)
    c: [33, 38, 43], // Anthrazitgrau 7016 Glatt 2 (8 097 00)
    d: [50, 56, 61]  // Basaltgrau 7012 Nachbarton (1 167 00)
  };
  const normalScaleMap = {
    'woodgrain-fine': 0.78,
    'smooth-satin': 0.14,
    'micro-sand': 0.44
  };
  return {
    id: src.key,
    key: src.key,
    officialId: src.id,
    code: src.caseCode,
    notches: hints.notchCount || 1,
    slotLabel: `Variante ${src.key.toUpperCase()}`,
    name: src.officialNameDe,
    shortName: src.compactLabel,
    shortLabel: src.shortLabel,
    embossingCode: src.embossingCode,
    decorNumber: src.decorNumber,
    articleNumber: src.articleNumber,
    isAnthrazit7016: Boolean(src.isAnthrazit7016),
    isCatalogNeighbor: Boolean(src.isCatalogNeighbor),
    ral: src.isAnthrazit7016 ? 'RAL 7016' : 'RAL 7012 · Nachbarton',
    surfaceType: src.surfaceType,
    tactileCue: src.tactileSummary,
    glossNote: src.opticalBehavior,
    surfaceProfile: pattern,
    pbr: {
      baseHex: hints.baseHex || '#2f353b',
      baseRgb: rgbMap[src.key] || hexToRgbTuple(hints.baseHex),
      roughness: pattern === 'micro-sand' ? 0.80 : pattern === 'smooth-satin' ? 0.30 : 0.56,
      metalness: pattern === 'smooth-satin' ? 0.08 : 0.04,
      clearcoat: pattern === 'smooth-satin' ? 0.36 : pattern === 'micro-sand' ? 0.02 : 0.12,
      clearcoatRoughness: pattern === 'smooth-satin' ? 0.26 : pattern === 'micro-sand' ? 0.86 : 0.48,
      sheen: pattern === 'micro-sand' ? 0.22 : pattern === 'smooth-satin' ? 0.06 : 0.12,
      sheenRoughness: pattern === 'micro-sand' ? 0.84 : 0.52,
      sheenColor: src.isAnthrazit7016 ? 0x454e58 : 0x5c646b,
      envMapIntensity: pattern === 'smooth-satin' ? 1.15 : pattern === 'micro-sand' ? 0.42 : 0.72,
      normalScale: normalScaleMap[pattern] ?? 0.5
    }
  };
}

export const SAMPLE_VARIANTS = Object.freeze(
  Object.fromEntries(RENOLIT_EXOFOL_FACTS.variants.map((v) => [v.key, buildVariantEntry(v)]))
);

export const VARIANT_IDS = Object.freeze(RENOLIT_EXOFOL_FACTS.variants.map((v) => v.key));

// Keep backward-compatible hook (already synced directly from RENOLIT_EXOFOL_FACTS)
export function bindVerifiedFacts() {
  return SAMPLE_VARIANTS;
}

export function getSampleVariant(id) {
  return SAMPLE_VARIANTS[id] || SAMPLE_VARIANTS.b;
}

export function getAllSampleVariants() {
  return VARIANT_IDS.map((id) => SAMPLE_VARIANTS[id]);
}

// ---------------------------------------------------------------------------
// Deterministic Noise & Procedural PBR Map Synthesis (Cached)
// ---------------------------------------------------------------------------

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createPeriodicNoise2D(seed, periodX, periodY) {
  const px = Math.max(2, Math.round(periodX));
  const py = Math.max(2, Math.round(periodY));
  const rand = mulberry32(seed);
  const grid = new Float32Array(px * py);
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  return function sample(nx, ny) {
    // nx, ny in [0, 1) -> seamlessly wraps at edges with zero seams!
    const gx = (((nx % 1) + 1) % 1) * px;
    const gy = (((ny % 1) + 1) % 1) * py;
    const x0 = Math.floor(gx) % px;
    const y0 = Math.floor(gy) % py;
    const x1 = (x0 + 1) % px;
    const y1 = (y0 + 1) % py;
    const fx = gx - Math.floor(gx);
    const fy = gy - Math.floor(gy);
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const v00 = grid[y0 * px + x0];
    const v10 = grid[y0 * px + x1];
    const v01 = grid[y1 * px + x0];
    const v11 = grid[y1 * px + x1];
    return (v00 * (1 - ux) + v10 * ux) * (1 - uy) + (v01 * (1 - ux) + v11 * ux) * uy;
  };
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const foilMaterialCache = new Map();
let stoneTextureCache = null;

/**
 * Generates seamlessly tileable procedural Albedo, Normal (Sobel), and Roughness maps
 * calibrated to the three real EXOFOL PX surface families:
 *   - 'woodgrain-fine' (1 167 00): refined fine directional exterior foil grain/embossing
 *   - 'smooth-satin'   (8 083 00): smooth closed satin sheen
 *   - 'micro-sand'     (8 097 00): refined velvety-matte fine micro-grain ("Glatt 2")
 */
function buildFoilMaps(pattern, baseRgb, seed) {
  const size = 384;
  const height = new Float32Array(size * size);

  // Seamless periodic noise layers (exact integer wrap on [0..1] -> zero UV tile seams!)
  const nWarpLo = createPeriodicNoise2D(seed + 11, 4, 2);
  const nWarpHi = createPeriodicNoise2D(seed + 23, 10, 4);
  const nFiber = createPeriodicNoise2D(seed + 37, 84, 10);
  const nPore = createPeriodicNoise2D(seed + 53, 52, 8);
  const nSandHi = createPeriodicNoise2D(seed + 67, 112, 112);
  const nSandMid = createPeriodicNoise2D(seed + 83, 54, 54);
  const nSilk = createPeriodicNoise2D(seed + 97, 8, 8);
  const rand = mulberry32(seed + 173);

  for (let y = 0; y < size; y++) {
    const ny = y / size;
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      let h = 0.5;

      if (pattern === 'woodgrain-fine') {
        // Prägung 1 167 00: subtle, refined longitudinal architectural foil embossing (seamless!)
        const warp = (nWarpLo(nx, ny) - 0.5) * 2.2 + (nWarpHi(nx, ny) - 0.5) * 0.65;
        const rings = 0.5 + 0.5 * Math.sin((nx * 18 + warp) * Math.PI * 2);
        const ridge = Math.pow(rings, 0.8);
        const fiber = nFiber(nx, ny);
        const poreVal = nPore(nx, ny);
        const pore = poreVal < 0.14 ? 0.52 + (poreVal / 0.14) * 0.48 : 1.0;
        h = (ridge * 0.48 + fiber * 0.36 + 0.16) * pore;
      } else if (pattern === 'smooth-satin') {
        // Prägung 8 083 00 ("Glatt"): refined closed smooth polymer surface with delicate satin roll
        const roll = nSilk(nx, ny) * 0.5 + nSandMid(nx, ny) * 0.18;
        const silk = 0.5 + 0.5 * Math.sin((ny * 3 + nx * 1) * Math.PI * 2);
        h = 0.42 + roll * 0.14 + silk * 0.06;
      } else if (pattern === 'micro-sand') {
        // Prägung 8 097 00 ("Glatt 2"): refined, dense velvety-matte micro-grain (NOT coarse gravel!)
        const g1 = nSandHi(nx, ny);
        const g2 = nSandMid(nx, ny);
        const micro = rand();
        h = 0.25 + g1 * 0.42 + g2 * 0.18 + micro * 0.15;
      } else {
        h = 0.48 + nSandMid(nx, ny) * 0.12;
      }

      height[y * size + x] = h;
    }
  }

  const albedoCanvas = makeCanvas(size, size);
  const roughCanvas = makeCanvas(size, size);
  const normalCanvas = makeCanvas(size, size);

  const aCtx = albedoCanvas.getContext('2d');
  const rCtx = roughCanvas.getContext('2d');
  const nCtx = normalCanvas.getContext('2d');

  const aImg = aCtx.createImageData(size, size);
  const rImg = rCtx.createImageData(size, size);
  const nImg = nCtx.createImageData(size, size);

  const strength =
    pattern === 'woodgrain-fine' ? 2.15 : pattern === 'micro-sand' ? 1.25 : 0.45;

  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;

      const idx = y * size + x;
      const p = idx * 4;
      const h = height[idx];

      const shadeShift =
        pattern === 'woodgrain-fine'
          ? (h - 0.5) * 11
          : pattern === 'micro-sand'
            ? (h - 0.5) * 6
            : (h - 0.5) * 4;

      aImg.data[p] = Math.min(255, Math.max(0, Math.round(baseRgb[0] + shadeShift)));
      aImg.data[p + 1] = Math.min(255, Math.max(0, Math.round(baseRgb[1] + shadeShift)));
      aImg.data[p + 2] = Math.min(255, Math.max(0, Math.round(baseRgb[2] + shadeShift * 1.04)));
      aImg.data[p + 3] = 255;

      let rVal = 180;
      if (pattern === 'woodgrain-fine') {
        rVal = Math.round(166 + (0.55 - h) * 84);
      } else if (pattern === 'smooth-satin') {
        rVal = Math.round(98 + (0.5 - h) * 24);
      } else if (pattern === 'micro-sand') {
        rVal = Math.round(218 + (0.5 - h) * 38);
      }
      rVal = Math.min(252, Math.max(54, rVal));
      rImg.data[p] = rVal;
      rImg.data[p + 1] = rVal;
      rImg.data[p + 2] = rVal;
      rImg.data[p + 3] = 255;

      const tl = height[ym * size + xm];
      const t = height[ym * size + x];
      const tr = height[ym * size + xp];
      const l = height[y * size + xm];
      const r = height[y * size + xp];
      const bl = height[yp * size + xm];
      const b = height[yp * size + x];
      const br = height[yp * size + xp];

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz);

      nImg.data[p] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      nImg.data[p + 3] = 255;
    }
  }

  aCtx.putImageData(aImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  nCtx.putImageData(nImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(normalCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = 8;

  return { map, roughnessMap, normalMap };
}

/**
 * Returns a shared, cached MeshPhysicalMaterial for the given verified EXOFOL PX key ('a'..'d').
 */
export function getFoilMaterial(variantId, { repeat = [1.4, 2.0] } = {}) {
  const variant = getSampleVariant(variantId);
  const key = `${variant.id}:${repeat[0]}x${repeat[1]}`;
  if (foilMaterialCache.has(key)) return foilMaterialCache.get(key);

  const baseKey = `${variant.id}:maps`;
  let maps = foilMaterialCache.get(baseKey);
  if (!maps) {
    const seedMap = { a: 101, b: 207, c: 313, d: 419 };
    maps = buildFoilMaps(variant.surfaceProfile, variant.pbr.baseRgb, seedMap[variant.id] || 101);
    foilMaterialCache.set(baseKey, maps);
  }

  const cloneWithRepeat = (tex) => {
    const t = tex.clone();
    t.needsUpdate = true;
    t.repeat.set(repeat[0], repeat[1]);
    return t;
  };

  const mat = new THREE.MeshPhysicalMaterial({
    map: cloneWithRepeat(maps.map),
    normalMap: cloneWithRepeat(maps.normalMap),
    normalScale: new THREE.Vector2(variant.pbr.normalScale, variant.pbr.normalScale),
    roughnessMap: cloneWithRepeat(maps.roughnessMap),
    roughness: variant.pbr.roughness,
    metalness: variant.pbr.metalness,
    clearcoat: variant.pbr.clearcoat,
    clearcoatRoughness: variant.pbr.clearcoatRoughness,
    sheen: variant.pbr.sheen,
    sheenRoughness: variant.pbr.sheenRoughness,
    sheenColor: new THREE.Color(variant.pbr.sheenColor),
    envMapIntensity: variant.pbr.envMapIntensity
  });

  mat.userData.sharedStudioMaterial = true;
  foilMaterialCache.set(key, mat);
  return mat;
}

/**
 * Procedural honed limestone / basalt surface texture for studio pedestals & tables.
 */
function getStoneTextures(theme = 'light') {
  if (!stoneTextureCache) stoneTextureCache = {};
  if (stoneTextureCache[theme]) return stoneTextureCache[theme];

  const size = 256;
  const n1 = createPeriodicNoise2D(theme === 'light' ? 501 : 709, 6, 3);
  const n2 = createPeriodicNoise2D(theme === 'light' ? 607 : 811, 24, 24);

  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);

  // Richer warm travertine stone on light studio so soft shadows read crisply
  const base = theme === 'light' ? [208, 200, 189] : [26, 31, 38];
  const amp = theme === 'light' ? 18 : 12;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = x / size;
      const ny = y / size;
      const vein = n1(nx, ny) * 0.65 + n2(nx, ny) * 0.35;
      const delta = (vein - 0.5) * amp;
      const p = (y * size + x) * 4;
      img.data[p] = Math.min(255, Math.max(0, Math.round(base[0] + delta)));
      img.data[p + 1] = Math.min(255, Math.max(0, Math.round(base[1] + delta)));
      img.data[p + 2] = Math.min(255, Math.max(0, Math.round(base[2] + delta)));
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3, 3);
  stoneTextureCache[theme] = { map };
  return stoneTextureCache[theme];
}

// ---------------------------------------------------------------------------
// High-DPI Architectural Label Canvas Textures
// ---------------------------------------------------------------------------

function createBackCardTexture(variant, revealed) {
  const c = makeCanvas(512, 720);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#ece7de';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = 'rgba(28, 32, 38, 0.16)';
  ctx.lineWidth = 4;
  ctx.strokeRect(26, 26, c.width - 52, c.height - 52);

  ctx.fillStyle = variant.isAnthrazit7016 ? '#d64527' : '#145c6b';
  ctx.fillRect(54, 62, 72, 8);

  ctx.fillStyle = '#525861';
  ctx.font = '600 21px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(revealed ? `EXOFOL PX · ${variant.ral}` : 'EXOFOL PX · DUNKELGRAU', 54, 114);

  ctx.fillStyle = '#1c2026';
  ctx.font = '700 36px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('Musterkarte', 54, 166);

  if (revealed) {
    ctx.fillStyle = variant.isAnthrazit7016 ? '#d64527' : '#145c6b';
    ctx.font = '700 66px "SF Mono", Menlo, Consolas, monospace';
    ctx.fillText(variant.code, 54, 294);

    ctx.fillStyle = '#1c2026';
    ctx.font = '700 32px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(variant.name, 54, 356);

    ctx.fillStyle = '#525861';
    ctx.font = '600 23px "SF Mono", Menlo, Consolas, monospace';
    ctx.fillText(`Prägung ${variant.embossingCode}`, 54, 404);

    ctx.fillStyle = '#6c737d';
    ctx.font = '500 20px "SF Mono", Menlo, Consolas, monospace';
    ctx.fillText(`Dekor ${variant.decorNumber}`, 54, 444);
  } else {
    ctx.fillStyle = 'rgba(28, 32, 38, 0.25)';
    ctx.font = '600 58px "SF Mono", Menlo, Consolas, monospace';
    ctx.fillText('OHNE CODE', 54, 304);

    ctx.fillStyle = '#6c737d';
    ctx.font = '400 24px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText('Unbeschriftetes Vergleichsmuster', 54, 364);
  }

  ctx.fillStyle = 'rgba(28, 32, 38, 0.45)';
  ctx.font = '500 17px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText('ÜBUNGSFALL · SCHEMATISCHES 3D-MODELL', 54, 650);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createTabLabelTexture(variant) {
  const c = makeCanvas(340, 190);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#faf7f2';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = variant.isAnthrazit7016 ? '#d64527' : '#145c6b';
  ctx.fillRect(0, 0, c.width, 48);

  ctx.fillStyle = '#faf7f2';
  ctx.font = '700 21px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText('MUSTERLASCHE', 18, 32);

  ctx.fillStyle = '#1c2026';
  ctx.font = '700 44px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(variant.code, 18, 108);

  ctx.fillStyle = '#474e57';
  ctx.font = '600 21px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(variant.embossingCode, 18, 146);

  ctx.fillStyle = '#68707a';
  ctx.font = '600 18px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(variant.shortName, 18, 174);

  // Dashed perforation line on left
  ctx.strokeStyle = 'rgba(28, 32, 38, 0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(6, 52);
  ctx.lineTo(6, 182);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createEdgeLabelTexture(variant) {
  const c = makeCanvas(68, 384);
  const ctx = c.getContext('2d');
  ctx.fillStyle = variant.isAnthrazit7016 ? '#d64527' : '#145c6b';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.save();
  ctx.translate(34, 192);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#faf7f2';
  ctx.font = '700 25px "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${variant.code} · ${variant.embossingCode}`, 0, 0);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCompareCollarTexture(variant) {
  const c = makeCanvas(512, 184);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f4f1eb';
  ctx.fillRect(0, 0, c.width, c.height);

  // Left half backing behind matte reference tile (7016 Glatt 2 reference)
  ctx.fillStyle = '#2c3238';
  ctx.fillRect(16, 18, 224, 108);

  // Copper hairline divider
  ctx.fillStyle = '#d64527';
  ctx.fillRect(252, 14, 8, 116);

  ctx.fillStyle = '#1c2026';
  ctx.font = '700 19px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText('REF: 7016 GLATT 2', 18, 160);

  ctx.fillStyle = variant.isAnthrazit7016 ? '#d64527' : '#145c6b';
  ctx.font = '700 30px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(variant.code, 276, 58);

  ctx.fillStyle = '#4f565f';
  ctx.font = '600 20px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(`Prägung ${variant.embossingCode}`, 276, 94);

  // 4-step calibration pips matching variant notches
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < variant.notches ? '#d64527' : 'rgba(28,32,38,0.18)';
    ctx.fillRect(276 + i * 44, 134, 34, 16);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------
// 3D Workpiece Factories
// ---------------------------------------------------------------------------

function createFoilFaceGeometry(width, height, bend = 0) {
  const segX = bend ? 28 : 2;
  const segY = bend ? 12 : 2;
  const geom = new THREE.PlaneGeometry(width, height, segX, segY);
  if (bend) {
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const normX = x / (width * 0.5);
      const zCurve = (1 - normX * normX) * bend;
      pos.setZ(i, zCurve);
    }
    geom.computeVertexNormals();
  }
  return geom;
}

/**
 * Factory 1: Realistically constructed laminated EXOFOL PX foil specimen card.
 * Includes beveled polymer carrier profile, PBR embossed foil front face, studio back stamp,
 * optional bend/arch, highlight framing, and switchable 3D prototype attachments.
 */
export function createFoilSpecimen({
  variant = 'b',
  width = 1.18,
  height = 1.66,
  thickness = 0.068,
  bend = 0,
  prototypeBadge = null,
  labelOnBack = false,
  foilRepeat = [1.4, 2.0]
} = {}) {
  const info = getSampleVariant(variant);
  const group = new THREE.Group();
  group.name = `specimen-${info.id}`;
  group.userData.specimenId = info.id;

  const disposables = [];

  // 1. Polymer Carrier Core
  let carrierGeom;
  if (bend > 0) {
    carrierGeom = new THREE.BoxGeometry(width, height, thickness, 28, 8, 1);
    const pos = carrierGeom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const normX = x / (width * 0.5);
      pos.setZ(i, pos.getZ(i) + (1 - normX * normX) * bend);
    }
    carrierGeom.computeVertexNormals();
  } else {
    carrierGeom = new RoundedBoxGeometry(width, height, thickness, 4, Math.min(0.024, thickness * 0.35));
  }
  disposables.push(carrierGeom);

  const carrierMat = new THREE.MeshStandardMaterial({
    color: STUDIO_COLORS.polymerCarrier,
    roughness: 0.52,
    metalness: 0.08
  });
  disposables.push(carrierMat);

  const carrierMesh = new THREE.Mesh(carrierGeom, carrierMat);
  carrierMesh.castShadow = true;
  carrierMesh.receiveShadow = true;
  group.add(carrierMesh);

  // 2. Front Laminated PBR Foil Face
  const inset = bend > 0 ? 0.006 : 0.022;
  const foilGeom = createFoilFaceGeometry(width - inset, height - inset, bend);
  disposables.push(foilGeom);

  const foilMat = getFoilMaterial(info.id, { repeat: foilRepeat });
  const foilMesh = new THREE.Mesh(foilGeom, foilMat);
  foilMesh.position.z = thickness * 0.5 + 0.0025;
  foilMesh.castShadow = false;
  foilMesh.receiveShadow = true;
  group.add(foilMesh);

  // 3. Back Archival Card Face
  const backGeom = createFoilFaceGeometry(width - inset * 1.4, height - inset * 1.4, bend);
  disposables.push(backGeom);
  let backTex = createBackCardTexture(info, labelOnBack);
  disposables.push(backTex);

  const backMat = new THREE.MeshStandardMaterial({
    map: backTex,
    roughness: 0.84,
    metalness: 0.02
  });
  disposables.push(backMat);

  const backMesh = new THREE.Mesh(backGeom, backMat);
  backMesh.rotation.y = Math.PI;
  backMesh.position.z = -(thickness * 0.5 + 0.0025);
  group.add(backMesh);

  // 4. Architectural Selection Indicator Bar
  const barGeom = new RoundedBoxGeometry(width * 0.72, 0.038, thickness + 0.018, 2, 0.008);
  disposables.push(barGeom);
  const barMat = new THREE.MeshStandardMaterial({
    color: STUDIO_COLORS.copper,
    roughness: 0.36,
    metalness: 0.25,
    transparent: true,
    opacity: 0
  });
  disposables.push(barMat);
  const indicatorBar = new THREE.Mesh(barGeom, barMat);
  indicatorBar.position.set(0, -height * 0.5 - 0.032, bend * 0.5);
  group.add(indicatorBar);

  // 5. Switchable 3D Prototype Attachment Container
  const badgeRoot = new THREE.Group();
  badgeRoot.name = 'prototype-badge';
  group.add(badgeRoot);

  let badgeDisposables = [];

  function clearBadge() {
    while (badgeRoot.children.length > 0) {
      badgeRoot.remove(badgeRoot.children[0]);
    }
    for (const d of badgeDisposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
    badgeDisposables = [];
  }

  function setPrototypeBadge(type) {
    clearBadge();
    if (!type) return;

    const badgeAccent = info.isAnthrazit7016 ? STUDIO_COLORS.copper : STUDIO_COLORS.petrol;

    if (type === 'tactile-tab') {
      // Ablösbare Musterlasche mit Relief-Code & Perforation — cleared proud of any specimen bend!
      const tabW = width * 0.54;
      const tabH = height * 0.25;
      const tabT = 0.024;
      const tabGroup = new THREE.Group();
      tabGroup.position.set(width * 0.35, height * 0.33, thickness * 0.5 + bend + 0.022);
      tabGroup.rotation.z = -0.035;
      if (bend > 0) tabGroup.rotation.y = Math.min(0.18, bend * 0.9);

      const tabGeom = new RoundedBoxGeometry(tabW, tabH, tabT, 3, 0.006);
      const tabTex = createTabLabelTexture(info);
      const tabSideMat = new THREE.MeshStandardMaterial({ color: badgeAccent, roughness: 0.42, metalness: 0.12 });
      const tabFrontMat = new THREE.MeshStandardMaterial({ map: tabTex, roughness: 0.52, metalness: 0.04 });
      const tabMesh = new THREE.Mesh(tabGeom, [
        tabSideMat, tabSideMat, tabSideMat, tabSideMat, tabFrontMat, tabSideMat
      ]);
      tabMesh.castShadow = true;
      tabGroup.add(tabMesh);

      // Raised 3D tactile ribs (1..4 embossed bars matching the variant!)
      const ribMat = new THREE.MeshStandardMaterial({
        color: badgeAccent,
        roughness: 0.32,
        metalness: 0.28
      });
      const ribGeom = new RoundedBoxGeometry(0.025, tabH * 0.36, 0.022, 2, 0.005);
      for (let i = 0; i < info.notches; i++) {
        const rib = new THREE.Mesh(ribGeom, ribMat);
        rib.position.set(tabW * 0.41 - i * 0.046, -tabH * 0.18, tabT * 0.5 + 0.008);
        rib.castShadow = true;
        tabGroup.add(rib);
      }

      badgeDisposables.push(tabGeom, tabTex, tabSideMat, tabFrontMat, ribMat, ribGeom);
      badgeRoot.add(tabGroup);
    } else if (type === 'edge-code') {
      // Geprägte Kanten-Codierung + Kurzname entlang der rechten Profilkante
      const railH = height * 0.78;
      const railW = 0.075;
      const railT = thickness + 0.026;
      const railGroup = new THREE.Group();
      railGroup.position.set(width * 0.5 + railW * 0.35, 0, bend * 0.15);

      const railGeom = new RoundedBoxGeometry(railW, railH, railT, 3, 0.009);
      const edgeTex = createEdgeLabelTexture(info);
      const railMetal = new THREE.MeshStandardMaterial({
        color: badgeAccent,
        roughness: 0.34,
        metalness: 0.42
      });
      const railFaceMat = new THREE.MeshStandardMaterial({
        map: edgeTex,
        roughness: 0.42,
        metalness: 0.18
      });
      const railMesh = new THREE.Mesh(railGeom, [
        railFaceMat, railMetal, railMetal, railMetal, railFaceMat, railMetal
      ]);
      railMesh.castShadow = true;
      railGroup.add(railMesh);

      // Tactile 3D index notches protruding cleanly on the right edge
      const notchGeom = new RoundedBoxGeometry(0.055, 0.055, railT + 0.012, 2, 0.008);
      const notchMat = new THREE.MeshStandardMaterial({
        color: STUDIO_COLORS.ivoryCard,
        roughness: 0.4,
        metalness: 0.12
      });
      for (let i = 0; i < info.notches; i++) {
        const notch = new THREE.Mesh(notchGeom, notchMat);
        notch.position.set(railW * 0.46, railH * 0.34 - i * 0.115, 0);
        notch.castShadow = true;
        railGroup.add(notch);
      }

      badgeDisposables.push(railGeom, edgeTex, railMetal, railFaceMat, notchGeom, notchMat);
      badgeRoot.add(railGroup);
    } else if (type === 'compare-card') {
      // Licht-Vergleichskarte mit Glatt-2-Referenzfeld direkt im unteren Bereich
      const collarW = width + 0.04;
      const collarH = height * 0.28;
      const collarT = thickness + 0.032 + bend;
      const collarGroup = new THREE.Group();
      collarGroup.position.set(0, -height * 0.31, bend * 0.52);

      const collarGeom = new RoundedBoxGeometry(collarW, collarH, collarT, 3, 0.008);
      const collarTex = createCompareCollarTexture(info);
      const collarSide = new THREE.MeshStandardMaterial({
        color: STUDIO_COLORS.ivoryCard,
        roughness: 0.65,
        metalness: 0.04
      });
      const collarFront = new THREE.MeshStandardMaterial({
        map: collarTex,
        roughness: 0.58,
        metalness: 0.02
      });
      const collarMesh = new THREE.Mesh(collarGeom, [
        collarSide, collarSide, collarSide, collarSide, collarFront, collarSide
      ]);
      collarMesh.castShadow = true;
      collarGroup.add(collarMesh);

      // Embedded physical matte reference swatch (variant 'c': 7016 Glatt 2) directly next to foil
      const refGeom = new THREE.PlaneGeometry(collarW * 0.41, collarH * 0.54);
      const refMat = getFoilMaterial('c', { repeat: [0.8, 0.5] });
      const refTile = new THREE.Mesh(refGeom, refMat);
      refTile.position.set(-collarW * 0.24, collarH * 0.11, collarT * 0.5 + 0.003);
      collarGroup.add(refTile);

      badgeDisposables.push(collarGeom, collarTex, collarSide, collarFront, refGeom);
      badgeRoot.add(collarGroup);
    }
  }

  if (prototypeBadge) setPrototypeBadge(prototypeBadge);

  function setHighlight(mode = 'idle') {
    if (mode === 'idle') {
      barMat.opacity = 0;
    } else if (mode === 'hover') {
      barMat.color.setHex(STUDIO_COLORS.copperSoft);
      barMat.opacity = 0.85;
    } else if (mode === 'selected') {
      barMat.color.setHex(STUDIO_COLORS.copper);
      barMat.opacity = 1.0;
    } else if (mode === 'correct') {
      barMat.color.setHex(STUDIO_COLORS.success);
      barMat.opacity = 1.0;
    } else if (mode === 'wrong') {
      barMat.color.setHex(0xb8331e);
      barMat.opacity = 0.95;
    }
  }

  function setBackRevealed(revealed) {
    const nextTex = createBackCardTexture(info, revealed);
    if (backTex) backTex.dispose();
    backTex = nextTex;
    backMat.map = backTex;
    backMat.needsUpdate = true;
  }

  function dispose() {
    clearBadge();
    for (const d of disposables) {
      if (d && typeof d.dispose === 'function') d.dispose();
    }
  }

  return {
    group,
    hitMesh: carrierMesh,
    foilMesh,
    variant: info,
    setHighlight,
    setBackRevealed,
    setPrototypeBadge,
    dispose
  };
}

/**
 * Factory 2: Stylized architectural multi-chamber uPVC/aluminum window profile cross-section
 * with insulated double glazing and laminated EXOFOL PX exterior foil cladding.
 */
export function createWindowProfileSection({
  variant = 'b',
  length = 2.1,
  scale = 1.0
} = {}) {
  const group = new THREE.Group();
  group.name = 'window-profile-section';
  const disposables = [];

  const shape = new THREE.Shape();
  shape.moveTo(-0.46, -0.34);
  shape.lineTo(0.46, -0.34);
  shape.lineTo(0.46, 0.16);
  shape.lineTo(0.18, 0.16);
  shape.lineTo(0.18, 0.36);
  shape.lineTo(-0.22, 0.36);
  shape.lineTo(-0.22, 0.08);
  shape.lineTo(-0.46, 0.08);
  shape.closePath();

  const hole1 = new THREE.Path();
  hole1.moveTo(-0.36, -0.25);
  hole1.lineTo(-0.08, -0.25);
  hole1.lineTo(-0.08, -0.02);
  hole1.lineTo(-0.36, -0.02);
  hole1.closePath();
  shape.holes.push(hole1);

  const hole2 = new THREE.Path();
  hole2.moveTo(0.02, -0.25);
  hole2.lineTo(0.36, -0.25);
  hole2.lineTo(0.36, 0.06);
  hole2.lineTo(0.02, 0.06);
  hole2.closePath();
  shape.holes.push(hole2);

  const hole3 = new THREE.Path();
  hole3.moveTo(-0.14, 0.10);
  hole3.lineTo(0.10, 0.10);
  hole3.lineTo(0.10, 0.28);
  hole3.lineTo(-0.14, 0.28);
  hole3.closePath();
  shape.holes.push(hole3);

  const extrudeGeom = new THREE.ExtrudeGeometry(shape, {
    depth: length,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2
  });
  extrudeGeom.translate(0, 0, -length * 0.5);
  disposables.push(extrudeGeom);

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xd9d4cb,
    roughness: 0.45,
    metalness: 0.06
  });
  disposables.push(coreMat);

  const profileMesh = new THREE.Mesh(extrudeGeom, coreMat);
  profileMesh.castShadow = true;
  profileMesh.receiveShadow = true;
  group.add(profileMesh);

  const foilMat = getFoilMaterial(variant, { repeat: [1.6, 2.2] });
  const frontCladGeom = new RoundedBoxGeometry(0.94, 0.055, length + 0.024, 2, 0.012);
  const sideCladGeom = new RoundedBoxGeometry(0.055, 0.44, length + 0.024, 2, 0.012);
  disposables.push(frontCladGeom, sideCladGeom);

  const frontClad = new THREE.Mesh(frontCladGeom, foilMat);
  frontClad.position.set(0, -0.355, 0);
  frontClad.castShadow = true;
  frontClad.receiveShadow = true;
  group.add(frontClad);

  const sideClad = new THREE.Mesh(sideCladGeom, foilMat);
  sideClad.position.set(0.475, -0.14, 0);
  sideClad.castShadow = true;
  sideClad.receiveShadow = true;
  group.add(sideClad);

  const gasketGeom = new RoundedBoxGeometry(0.05, 0.06, length + 0.01, 2, 0.01);
  const gasketMat = new THREE.MeshStandardMaterial({
    color: STUDIO_COLORS.gasketRubber,
    roughness: 0.82,
    metalness: 0.04
  });
  disposables.push(gasketGeom, gasketMat);
  const gasket1 = new THREE.Mesh(gasketGeom, gasketMat);
  gasket1.position.set(-0.24, 0.24, 0);
  const gasket2 = new THREE.Mesh(gasketGeom, gasketMat);
  gasket2.position.set(0.21, 0.24, 0);
  group.add(gasket1, gasket2);

  const glassGeom = new THREE.BoxGeometry(0.045, 0.92, length * 0.92);
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe0dd,
    roughness: 0.06,
    metalness: 0.08,
    transmission: 0.62,
    transparent: true,
    opacity: 0.46,
    ior: 1.5,
    reflectivity: 0.85
  });
  disposables.push(glassGeom, glassMat);

  const paneA = new THREE.Mesh(glassGeom, glassMat);
  paneA.position.set(-0.34, 0.56, 0);
  const paneB = new THREE.Mesh(glassGeom, glassMat);
  paneB.position.set(-0.46, 0.56, 0);
  group.add(paneA, paneB);

  const spacerGeom = new THREE.BoxGeometry(0.08, 0.05, length * 0.91);
  const spacerMat = new THREE.MeshStandardMaterial({ color: 0x9aa2ab, roughness: 0.3, metalness: 0.8 });
  disposables.push(spacerGeom, spacerMat);
  const spacer = new THREE.Mesh(spacerGeom, spacerMat);
  spacer.position.set(-0.40, 0.14, 0);
  group.add(spacer);

  group.scale.setScalar(scale);

  return {
    group,
    setVariant(nextVariantId) {
      const nextMat = getFoilMaterial(nextVariantId, { repeat: [1.6, 2.2] });
      frontClad.material = nextMat;
      sideClad.material = nextMat;
    },
    dispose() {
      for (const d of disposables) {
        if (d && typeof d.dispose === 'function') d.dispose();
      }
    }
  };
}

/**
 * Factory 3: Architectural honed stone studio table / display plinth.
 */
export function createStudioPedestal({
  theme = 'light',
  width = 8.4,
  depth = 4.6,
  thickness = 0.24,
  inlayLine = true
} = {}) {
  const group = new THREE.Group();
  group.name = 'studio-pedestal';
  const disposables = [];

  const stone = getStoneTextures(theme);
  const slabGeom = new RoundedBoxGeometry(width, thickness, depth, 3, 0.026);
  const slabMat = new THREE.MeshStandardMaterial({
    map: stone.map,
    roughness: theme === 'light' ? 0.86 : 0.78,
    metalness: 0.03
  });
  disposables.push(slabGeom, slabMat);

  const slab = new THREE.Mesh(slabGeom, slabMat);
  slab.position.y = -thickness * 0.5;
  slab.receiveShadow = true;
  slab.castShadow = false;
  group.add(slab);

  if (inlayLine) {
    const lineGeom = new THREE.BoxGeometry(width * 0.86, 0.004, 0.014);
    const lineMat = new THREE.MeshStandardMaterial({
      color: theme === 'light' ? STUDIO_COLORS.brass : STUDIO_COLORS.copper,
      roughness: 0.35,
      metalness: 0.65
    });
    disposables.push(lineGeom, lineMat);
    const line = new THREE.Mesh(lineGeom, lineMat);
    line.position.set(0, 0.002, depth * 0.36);
    group.add(line);
  }

  return {
    group,
    dispose() {
      for (const d of disposables) d.dispose();
    }
  };
}

/**
 * Factory 4: Subtle architectural light-arc indicator shown when dragging the studio key light.
 */
export function createLightRigVisual() {
  const group = new THREE.Group();
  group.name = 'studio-light-rig-visual';

  const arcPoints = [];
  const r = 3.55;
  for (let i = 0; i <= 36; i++) {
    const a = -1.3 + (i / 36) * 2.6;
    arcPoints.push(new THREE.Vector3(Math.sin(a) * r, 1.35 + Math.cos(a) * 0.55, Math.cos(a) * 1.15));
  }
  const curve = new THREE.CatmullRomCurve3(arcPoints);
  const arcGeom = new THREE.TubeGeometry(curve, 40, 0.009, 8, false);
  const arcMat = new THREE.MeshBasicMaterial({
    color: STUDIO_COLORS.copper,
    transparent: true,
    opacity: 0
  });
  const arcMesh = new THREE.Mesh(arcGeom, arcMat);
  group.add(arcMesh);

  const puckGeom = new THREE.CylinderGeometry(0.11, 0.13, 0.06, 20);
  const puckMat = new THREE.MeshStandardMaterial({
    color: 0xfff5e4,
    emissive: 0xffc38a,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    transparent: true,
    opacity: 0
  });
  const puck = new THREE.Mesh(puckGeom, puckMat);
  group.add(puck);

  let targetAlpha = 0;
  let currentAlpha = 0;

  return {
    group,
    setActive(active) {
      targetAlpha = active ? 1 : 0;
    },
    updatePosition(azimuth, elevation, dt) {
      currentAlpha += (targetAlpha - currentAlpha) * Math.min(1, dt * 8);
      arcMat.opacity = currentAlpha * 0.45;
      puckMat.opacity = currentAlpha * 0.92;
      group.visible = currentAlpha > 0.015;

      const rad = 3.5;
      const x = Math.sin(azimuth) * Math.cos(elevation) * rad;
      const y = Math.sin(elevation) * rad + 0.4;
      const z = Math.cos(azimuth) * Math.cos(elevation) * rad;
      puck.position.set(x, y, z);
      puck.lookAt(0, 0.4, 0);
      puck.rotateX(Math.PI * 0.5);
    },
    dispose() {
      arcGeom.dispose();
      arcMat.dispose();
      puckGeom.dispose();
      puckMat.dispose();
    }
  };
}

/**
 * Factory 5: Crisp matte studio index plate placed directly in front of specimens on the plinth.
 */
export function createStudioPlinthLabel(code, sublabel = '', { theme = 'light', accent = false } = {}) {
  const c = makeCanvas(256, 96);
  const ctx = c.getContext('2d');

  ctx.fillStyle = accent ? '#d64527' : theme === 'light' ? '#faf8f4' : '#242a33';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = accent ? '#d64527' : theme === 'light' ? 'rgba(28,32,38,0.18)' : 'rgba(244,241,235,0.2)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);

  ctx.fillStyle = accent ? '#faf8f4' : theme === 'light' ? '#1c2026' : '#f4f1eb';
  ctx.font = '700 38px "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, c.width * 0.5, sublabel ? 36 : 48);

  if (sublabel) {
    ctx.fillStyle = accent ? 'rgba(250,248,244,0.88)' : theme === 'light' ? '#525861' : '#b2b7bf';
    ctx.font = '600 20px "Helvetica Neue", Arial, sans-serif';
    ctx.fillText(sublabel, c.width * 0.5, 72);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;

  const geom = new RoundedBoxGeometry(0.56, 0.026, 0.22, 2, 0.005);
  const sideMat = new THREE.MeshStandardMaterial({
    color: accent ? STUDIO_COLORS.copper : theme === 'light' ? 0xd8d1c5 : 0x1a1e24,
    roughness: 0.65
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.72,
    metalness: 0.04
  });

  const mesh = new THREE.Mesh(geom, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  return {
    mesh,
    dispose() {
      geom.dispose();
      sideMat.dispose();
      topMat.dispose();
      tex.dispose();
    }
  };
}

/**
 * Factory 6: Sculptural ceramic/anodized studio token for process loops (S05),
 * pilot architecture (S08), and competency constellations (S09).
 */
export function createSculpturalNode({
  radius = 0.34,
  height = 0.14,
  tone = 'stone',
  label = ''
} = {}) {
  const group = new THREE.Group();
  const disposables = [];

  const colorMap = {
    stone: 0xe6e0d5,
    dt: STUDIO_COLORS.copper,
    inno: STUDIO_COLORS.petrol,
    anthracite: RAL_7016_HEX
  };

  const bodyGeom = new THREE.CylinderGeometry(radius * 0.94, radius, height, 32);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: colorMap[tone] ?? colorMap.stone,
    roughness: tone === 'stone' ? 0.68 : 0.38,
    metalness: tone === 'stone' ? 0.05 : 0.18
  });
  const body = new THREE.Mesh(bodyGeom, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);
  disposables.push(bodyGeom, bodyMat);

  const ringGeom = new THREE.TorusGeometry(radius * 0.94, 0.012, 12, 40);
  const ringMat = new THREE.MeshStandardMaterial({
    color: tone === 'dt' ? STUDIO_COLORS.ivoryCard : STUDIO_COLORS.brass,
    roughness: 0.32,
    metalness: 0.65
  });
  const ring = new THREE.Mesh(ringGeom, ringMat);
  ring.rotation.x = Math.PI * 0.5;
  ring.position.y = height * 0.5;
  group.add(ring);
  disposables.push(ringGeom, ringMat);

  if (label) {
    const c = makeCanvas(192, 192);
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 192, 192);
    ctx.fillStyle = tone === 'stone' ? '#1c2026' : '#f4f1eb';
    ctx.font = '700 64px "SF Mono", Menlo, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 96, 96);

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const capGeom = new THREE.CircleGeometry(radius * 0.86, 32);
    const capMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true });
    const cap = new THREE.Mesh(capGeom, capMat);
    cap.rotation.x = -Math.PI * 0.5;
    cap.position.y = height * 0.5 + 0.004;
    group.add(cap);
    disposables.push(tex, capGeom, capMat);
  }

  return {
    group,
    bodyMat,
    setTone(nextTone) {
      bodyMat.color.setHex(colorMap[nextTone] ?? colorMap.stone);
    },
    dispose() {
      for (const d of disposables) d.dispose();
    }
  };
}
