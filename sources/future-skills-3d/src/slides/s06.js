/**
 * Folie S06 — Prototyp wählen: Kennzeichnungs-Prototyp in 3D wählen & direkt am Muster sehen.
 * BA3000 Future Skills & Tools (Hochschule Worms) — Übungsfall „Welches Grau war’s?“
 *
 * 3D-Makro-Werkbank (links gewichtet für `split-right`):
 *  - Heller Kalkstein-Sockel mit Messing-Einlegefuge & Studio-Musterhalter
 *  - Großformatige, sanft gewölbte EXOFOL-PX-Musterkarte (`state.selectedSampleId`, Default `'b'`)
 *    mit live wechselndem 3D-Prototyp (`spec.setPrototypeBadge`) und präziser Präsentationsdrehung
 *  - Klickbarer 3D-Ablage-Tray neben dem Hauptmuster mit den beiden nicht gewählten Prototyp-Optionen
 *  - Interaktives 2D-Makro-SVG-Fallback im selben Farbsystem & synchronem Store-State
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getSampleByKey } from '../data/verified-sources.js';

const PROTOTYPE_IDS = Object.freeze(['tactile-tab', 'edge-code', 'compare-card']);

const PROTOTYPE_COPY = Object.freeze({
  'tactile-tab': Object.freeze({
    label: 'Musterlasche',
    trayTitle: 'MUSTERLASCHE',
    focus: 'Relief-Lasche — im Halbdunkel spürbar.'
  }),
  'edge-code': Object.freeze({
    label: 'Kanten-Code',
    trayTitle: 'KANTEN-CODE',
    focus: 'Randkerben — unauffällig im Stapel.'
  }),
  'compare-card': Object.freeze({
    label: 'Vergleichskarte',
    trayTitle: 'VERGLEICHSKARTE',
    focus: 'Referenzfeld — neutralisiert warmes Raumlicht.'
  })
});

// Prototyp-spezifische Präsentationswinkel für die 3D-Makro-Musterkarte
const HERO_POSES = Object.freeze({
  'tactile-tab': Object.freeze({ y: 0.03, rx: -0.08, ry: -0.14, rz: 0.025 }),
  'edge-code': Object.freeze({ y: 0.0, rx: -0.04, ry: -0.56, rz: -0.015 }),
  'compare-card': Object.freeze({ y: -0.01, rx: -0.20, ry: 0.14, rz: 0.0 })
});

// Kamera-Vorgaben: Desktop asymmetrisch links-gewichtet (split-right), Mobil sauber zentriert
const DESKTOP_CAMERA = Object.freeze({
  pos: [0.44, 0.96, 4.95],
  target: [0.28, -0.02, 0.0],
  fov: 35
});

const PORTRAIT_CAMERA = Object.freeze({
  pos: [-0.42, 1.18, 5.25],
  target: [-0.42, 0.28, 0.0],
  fov: 37
});

const S06_STYLE_ID = 's06-slide-styles';
const S06_SCOPED_CSS = `
.slide-overlay[data-slide="s06"] .slide-col {
  max-width: 410px;
  justify-self: end;
  width: 100%;
  gap: clamp(12px, 1.8vh, 18px);
}

.slide-overlay[data-slide="s06"] .s06-question {
  font-family: var(--font-display);
  font-size: clamp(1.42rem, 2.35vw, 2.22rem);
  font-weight: 700;
  line-height: 1.09;
  letter-spacing: -0.03em;
  color: var(--studio-ink);
  margin: 0;
  text-wrap: balance;
}

.slide-overlay[data-slide="s06"] .s06-choices {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 8px;
  padding: 8px;
  border-radius: var(--radius-md);
  width: 100%;
}

.slide-overlay[data-slide="s06"] .s06-choice-btn {
  width: 100%;
  justify-content: flex-start;
  padding: 11px 16px;
  min-height: 46px;
  border-radius: 10px;
  font-size: clamp(0.9rem, 1.06vw, 1rem);
  gap: 11px;
  text-align: left;
}

.slide-overlay[data-slide="s06"] .s06-choice-icon {
  width: 18px;
  height: 18px;
  flex-shrink: 0;
  opacity: 0.84;
}

.slide-overlay[data-slide="s06"] .s06-choice-btn.is-active .s06-choice-icon {
  opacity: 1;
}

.slide-overlay[data-slide="s06"] .s06-focus-box {
  padding: 11px 14px;
  border-radius: var(--radius-md);
  background: var(--studio-surface);
  border: 1px solid var(--studio-line);
  border-left: 3px solid var(--accent);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.slide-overlay[data-slide="s06"] .s06-focus-text {
  margin: 0;
  font-size: clamp(0.88rem, 1.04vw, 0.98rem);
  font-weight: 600;
  line-height: 1.35;
  color: var(--studio-ink);
}

.slide-overlay[data-slide="s06"] .s06-cta-row {
  display: flex;
  align-items: center;
  justify-content: flex-start;
}

.slide-overlay[data-slide="s06"] .s06-cta-btn {
  min-height: 46px;
  padding: 10px 22px;
  font-size: clamp(0.9rem, 1.05vw, 0.98rem);
}

/* 2D-Fallback sauber links gewichtet, damit rechte Spalte nichts verdeckt */
.deck-root[data-slide="s06"] .fallback-scene {
  justify-content: flex-start;
  padding-right: clamp(240px, 37vw, 430px);
}

.deck-root[data-slide="s06"] .s06-svg-tray-hit {
  cursor: pointer;
  transition: transform 0.2s var(--ease-studio), opacity 0.2s ease;
}

.deck-root[data-slide="s06"] .s06-svg-tray-hit:hover {
  opacity: 0.94;
}

.deck-root[data-slide="s06"] .s06-svg-tray-hit:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 4px;
}

@media (max-width: 820px) {
  .slide-overlay[data-slide="s06"] .slide-col {
    max-width: 100%;
    justify-self: stretch;
    gap: 10px;
  }

  .slide-overlay[data-slide="s06"] .s06-question {
    font-size: clamp(1.24rem, 5.2vw, 1.65rem);
  }

  .slide-overlay[data-slide="s06"] .s06-choices {
    flex-direction: row;
    flex-wrap: wrap;
    padding: 5px;
    gap: 6px;
  }

  .slide-overlay[data-slide="s06"] .s06-choice-btn {
    width: auto;
    flex: 1 1 auto;
    justify-content: center;
    min-height: 38px;
    padding: 7px 11px;
    font-size: 0.82rem;
    gap: 6px;
  }

  .slide-overlay[data-slide="s06"] .s06-choice-icon {
    width: 15px;
    height: 15px;
  }

  .slide-overlay[data-slide="s06"] .s06-focus-box {
    padding: 8px 12px;
  }

  .slide-overlay[data-slide="s06"] .s06-focus-text {
    font-size: 0.84rem;
  }

  .slide-overlay[data-slide="s06"] .s06-cta-btn {
    min-height: 40px;
    padding: 8px 16px;
    font-size: 0.84rem;
  }

  .deck-root[data-slide="s06"] .fallback-scene {
    justify-content: center;
    align-items: flex-end;
    padding-right: 0;
    padding-top: 215px;
  }
}
`;

// ---------------------------------------------------------------------------
// SVG & Canvas-Hilfsfunktionen (100% lokal, XSS-sicher)
// ---------------------------------------------------------------------------

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), v);
      } else {
        node.setAttribute(k, String(v));
      }
    }
  }
  for (const child of children.flat()) {
    if (child === undefined || child === null || child === false) continue;
    if (typeof child === 'string' || typeof child === 'number') {
      node.appendChild(document.createTextNode(String(child)));
    } else if (child instanceof Node) {
      node.appendChild(child);
    }
  }
  return node;
}

function createPrototypeMicroIcon(id) {
  const svg = svgEl('svg', {
    class: 's06-choice-icon',
    viewBox: '0 0 20 20',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '1.7',
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true'
  });

  if (id === 'tactile-tab') {
    svg.appendChild(svgEl('rect', { x: '3', y: '3', width: '9', height: '14', rx: '1.8' }));
    svg.appendChild(svgEl('path', { d: 'M12 5h4.5a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5H12' }));
    svg.appendChild(svgEl('line', { x1: '14.5', y1: '7.5', x2: '14.5', y2: '9.6' }));
    svg.appendChild(svgEl('line', { x1: '16.4', y1: '7.5', x2: '16.4', y2: '9.6' }));
  } else if (id === 'edge-code') {
    svg.appendChild(svgEl('rect', { x: '3', y: '3', width: '10.5', height: '14', rx: '1.8' }));
    svg.appendChild(svgEl('line', { x1: '13.5', y1: '6.5', x2: '17', y2: '6.5' }));
    svg.appendChild(svgEl('line', { x1: '13.5', y1: '10', x2: '17', y2: '10' }));
    svg.appendChild(svgEl('line', { x1: '13.5', y1: '13.5', x2: '17', y2: '13.5' }));
  } else {
    svg.appendChild(svgEl('rect', { x: '3', y: '3', width: '14', height: '14', rx: '1.8' }));
    svg.appendChild(svgEl('line', { x1: '3', y1: '11.5', x2: '17', y2: '11.5' }));
    svg.appendChild(svgEl('line', { x1: '10', y1: '11.5', x2: '10', y2: '17' }));
    svg.appendChild(svgEl('rect', { x: '4.8', y: '13.1', width: '3.6', height: '2.3', fill: 'currentColor', stroke: 'none', rx: '0.5' }));
  }
  return svg;
}

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function createTrayLabelTexture(text) {
  const c = makeCanvas(320, 64);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f5f1e9';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = 'rgba(26, 30, 36, 0.16)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);

  ctx.fillStyle = '#d64527';
  ctx.fillRect(14, 18, 6, 28);

  ctx.fillStyle = '#1c2026';
  ctx.font = '700 22px "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 30, 33);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMiniTabTexture(variant) {
  const c = makeCanvas(256, 144);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#faf7f2';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = variant.isAnthrazit7016 ? '#d64527' : '#145c6b';
  ctx.fillRect(0, 0, c.width, 36);

  ctx.fillStyle = '#faf7f2';
  ctx.font = '700 16px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText('MUSTERLASCHE', 14, 24);

  ctx.fillStyle = '#1c2026';
  ctx.font = '700 34px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(variant.code, 14, 84);

  ctx.fillStyle = '#505760';
  ctx.font = '600 17px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(variant.embossingCode, 14, 118);

  ctx.strokeStyle = 'rgba(26, 30, 36, 0.34)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(6, 40);
  ctx.lineTo(6, 136);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMiniEdgeTexture(variant) {
  const c = makeCanvas(320, 64);
  const ctx = c.getContext('2d');

  ctx.fillStyle = variant.isAnthrazit7016 ? '#d64527' : '#145c6b';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.fillStyle = '#faf7f2';
  ctx.font = '700 22px "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${variant.code} · ${variant.embossingCode}`, c.width * 0.5, c.height * 0.52);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createMiniCompareTexture(variant) {
  const c = makeCanvas(320, 148);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f4f1eb';
  ctx.fillRect(0, 0, c.width, c.height);

  // Weiß-graue Neutral-Referenzstufen rechts + Matte Folien-Kachel links
  ctx.fillStyle = '#2c3238';
  ctx.fillRect(14, 16, 118, 76);

  ctx.fillStyle = '#d64527';
  ctx.fillRect(140, 14, 6, 80);

  // Weiß-graues neutrales Licht-Referenzfeld (3 Stufen)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(156, 16, 46, 46);
  ctx.fillStyle = '#c8c6c1';
  ctx.fillRect(206, 16, 46, 46);
  ctx.fillStyle = '#7c8086';
  ctx.fillRect(256, 16, 48, 46);

  ctx.strokeStyle = 'rgba(26, 30, 36, 0.18)';
  ctx.lineWidth = 2;
  ctx.strokeRect(156, 16, 148, 46);

  ctx.fillStyle = '#1c2026';
  ctx.font = '700 18px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(variant.code, 156, 88);

  ctx.fillStyle = '#505760';
  ctx.font = '600 14px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText('LICHT-REFERENZ', 14, 124);

  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < variant.notches ? '#d64527' : 'rgba(26, 30, 36, 0.16)';
    ctx.fillRect(156 + i * 36, 108, 28, 16);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------
// 3D-Ablage-Tray mit den beiden nicht gewählten Prototyp-Optionen
// ---------------------------------------------------------------------------

function buildTrayPrototypePieces(variant, materials, stage) {
  const accentHex = variant.isAnthrazit7016 ? materials.STUDIO_COLORS.copper : materials.STUDIO_COLORS.petrol;
  const pieces = {};

  // 1. Mini-Musterlasche (ablösbare Lasche + 3D-Reliefrippen)
  {
    const g = new THREE.Group();
    g.name = 'tray-piece-tactile-tab';
    const w = 0.56;
    const h = 0.03;
    const d = 0.30;

    const geom = stage.track(new RoundedBoxGeometry(w, h, d, 3, 0.006));
    const tex = stage.track(createMiniTabTexture(variant));
    const sideMat = stage.track(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.42, metalness: 0.14 }));
    const topMat = stage.track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.54, metalness: 0.04 }));
    const mesh = new THREE.Mesh(geom, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);

    const ribGeom = stage.track(new RoundedBoxGeometry(0.022, 0.018, d * 0.36, 2, 0.004));
    const ribMat = stage.track(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.32, metalness: 0.28 }));
    for (let i = 0; i < variant.notches; i++) {
      const rib = new THREE.Mesh(ribGeom, ribMat);
      rib.position.set(w * 0.37 - i * 0.042, h * 0.5 + 0.008, d * 0.18);
      rib.castShadow = true;
      g.add(rib);
    }
    pieces['tactile-tab'] = g;
  }

  // 2. Mini-Kanten-Code (eloxierte Profilschiene + fühlbare Elfenbein-Kerben)
  {
    const g = new THREE.Group();
    g.name = 'tray-piece-edge-code';
    const w = 0.60;
    const h = 0.064;
    const d = 0.125;

    const railGeom = stage.track(new RoundedBoxGeometry(w, h, d, 3, 0.01));
    const edgeTex = stage.track(createMiniEdgeTexture(variant));
    const metalMat = stage.track(new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.34, metalness: 0.40 }));
    const topMat = stage.track(new THREE.MeshStandardMaterial({ map: edgeTex, roughness: 0.42, metalness: 0.16 }));
    const rail = new THREE.Mesh(railGeom, [metalMat, metalMat, topMat, metalMat, metalMat, metalMat]);
    rail.castShadow = true;
    rail.receiveShadow = true;
    g.add(rail);

    const notchGeom = stage.track(new RoundedBoxGeometry(0.048, h + 0.012, 0.052, 2, 0.007));
    const notchMat = stage.track(new THREE.MeshStandardMaterial({
      color: materials.STUDIO_COLORS.ivoryCard,
      roughness: 0.42,
      metalness: 0.1
    }));
    const startX = -((variant.notches - 1) * 0.10) * 0.5;
    for (let i = 0; i < variant.notches; i++) {
      const notch = new THREE.Mesh(notchGeom, notchMat);
      notch.position.set(startX + i * 0.10, 0.004, d * 0.5 + 0.014);
      notch.castShadow = true;
      g.add(notch);
    }
    pieces['edge-code'] = g;
  }

  // 3. Mini-Vergleichskarte (weiß-graues Referenzfeld + matte Vergleichsfolie)
  {
    const g = new THREE.Group();
    g.name = 'tray-piece-compare-card';
    const w = 0.60;
    const h = 0.036;
    const d = 0.28;

    const cardGeom = stage.track(new RoundedBoxGeometry(w, h, d, 3, 0.007));
    const cmpTex = stage.track(createMiniCompareTexture(variant));
    const sideMat = stage.track(new THREE.MeshStandardMaterial({
      color: materials.STUDIO_COLORS.ivoryCard,
      roughness: 0.64,
      metalness: 0.04
    }));
    const topMat = stage.track(new THREE.MeshStandardMaterial({ map: cmpTex, roughness: 0.56, metalness: 0.02 }));
    const card = new THREE.Mesh(cardGeom, [sideMat, sideMat, topMat, sideMat, sideMat, sideMat]);
    card.castShadow = true;
    card.receiveShadow = true;
    g.add(card);

    // Echte matte EXOFOL-Referenzkachel ('c': 7016 Glatt 2) direkt auf der Karte
    const refGeom = stage.track(new THREE.PlaneGeometry(w * 0.35, d * 0.50));
    const refMat = materials.getFoilMaterial('c', { repeat: [0.8, 0.5] });
    const refMesh = new THREE.Mesh(refGeom, refMat);
    refMesh.rotation.x = -Math.PI * 0.5;
    refMesh.position.set(-w * 0.27, h * 0.5 + 0.0025, -d * 0.09);
    g.add(refMesh);

    pieces['compare-card'] = g;
  }

  return pieces;
}

// ---------------------------------------------------------------------------
// Slide-Export S06
// ---------------------------------------------------------------------------

export default {
  id: 's06',
  navLabel: 'Prototyp wählen',
  theme: 'light',
  layout: 'split-right',
  epistemic: 'fall',
  skills: ['dt', 'inno'],
  lightDrag: true,
  defaultLightPreset: 'raking',
  camera: {
    pos: [...DESKTOP_CAMERA.pos],
    target: [...DESKTOP_CAMERA.target],
    fov: DESKTOP_CAMERA.fov
  },

  mount3D(stage, ctx) {
    const { materials, store } = ctx;
    const initState = store.get();

    // 1. Heller Kalkstein-Sockel (Studio-Werkbank)
    const pedestal = stage.track(
      materials.createStudioPedestal({
        theme: 'light',
        width: 9.6,
        depth: 5.2,
        thickness: 0.26,
        inlayLine: true
      })
    );
    pedestal.group.position.set(-0.24, -1.04, 0.0);
    stage.root.add(pedestal.group);

    // 2. Präzisions-Aufsteller unter dem Hauptmuster (Anthrazit-Träger + Messing-Führung)
    const heroX = -0.92;
    const heroZ = -0.10;
    const cradleGroup = new THREE.Group();
    cradleGroup.position.set(heroX, -1.04, heroZ);

    const cradleBaseGeom = stage.track(new RoundedBoxGeometry(1.48, 0.095, 0.42, 3, 0.014));
    const cradleBaseMat = stage.track(new THREE.MeshStandardMaterial({
      color: 0x262b31,
      roughness: 0.62,
      metalness: 0.14
    }));
    const cradleBase = new THREE.Mesh(cradleBaseGeom, cradleBaseMat);
    cradleBase.position.y = 0.048;
    cradleBase.castShadow = true;
    cradleBase.receiveShadow = true;
    cradleGroup.add(cradleBase);

    const brassRailGeom = stage.track(new THREE.BoxGeometry(1.40, 0.016, 0.014));
    const brassMat = stage.track(new THREE.MeshStandardMaterial({
      color: materials.STUDIO_COLORS.brass,
      roughness: 0.34,
      metalness: 0.68
    }));
    const frontRail = new THREE.Mesh(brassRailGeom, brassMat);
    frontRail.position.set(0, 0.10, 0.155);
    const backRail = new THREE.Mesh(brassRailGeom, brassMat);
    backRail.position.set(0, 0.10, -0.155);
    cradleGroup.add(frontRail, backRail);
    stage.root.add(cradleGroup);

    // 3. Hauptmuster-Container (großformatige, sanft gewölbte EXOFOL-PX-Musterkarte)
    const heroPivot = new THREE.Group();
    heroPivot.name = 's06-hero-pivot';
    heroPivot.position.set(heroX, HERO_POSES[initState.selectedPrototypeId]?.y ?? 0.06, heroZ);
    stage.root.add(heroPivot);

    let activeSampleId = initState.selectedSampleId || 'b';
    let activeProtoId = PROTOTYPE_IDS.includes(initState.selectedPrototypeId)
      ? initState.selectedPrototypeId
      : 'tactile-tab';

    let heroSpec = null;
    let plinthLabel = null;

    function mountHeroSpecimen(sampleId, protoId) {
      if (heroSpec) {
        heroPivot.remove(heroSpec.group);
        heroSpec.dispose();
        heroSpec = null;
      }
      if (plinthLabel) {
        stage.root.remove(plinthLabel.mesh);
        plinthLabel.dispose();
        plinthLabel = null;
      }

      const variant = materials.getSampleVariant(sampleId);
      heroSpec = materials.createFoilSpecimen({
        variant: sampleId,
        width: 1.30,
        height: 1.82,
        thickness: 0.072,
        bend: 0.09,
        prototypeBadge: protoId,
        labelOnBack: true,
        foilRepeat: [1.5, 2.1]
      });
      heroPivot.add(heroSpec.group);

      plinthLabel = materials.createStudioPlinthLabel(variant.code, variant.shortName, {
        theme: 'light',
        accent: false
      });
      plinthLabel.mesh.position.set(heroX, -1.027, 0.44);
      stage.root.add(plinthLabel.mesh);
    }

    mountHeroSpecimen(activeSampleId, activeProtoId);

    // Cleanup für dynamisch austauschbare Hero-Instanzen registrieren
    stage.track(() => {
      if (heroSpec) {
        heroSpec.dispose();
        heroSpec = null;
      }
      if (plinthLabel) {
        plinthLabel.dispose();
        plinthLabel = null;
      }
    });

    // 4. Klickbarer 3D-Ablage-Tray rechts-vorne neben dem Hauptmuster (zeigt die 2 nicht gewählten Optionen!)
    const trayAnchor = new THREE.Group();
    trayAnchor.name = 's06-prototype-tray';
    trayAnchor.position.set(0.24, -1.04, 0.16);
    trayAnchor.rotation.y = -0.22;
    stage.root.add(trayAnchor);

    // Rückwärtige Stützleiste, damit der geneigte Tray bündig auf dem Kalkstein ruht
    const riserGeom = stage.track(new RoundedBoxGeometry(0.76, 0.265, 0.22, 2, 0.012));
    const riserMat = stage.track(new THREE.MeshStandardMaterial({
      color: 0x2a2f35,
      roughness: 0.66,
      metalness: 0.12
    }));
    const riser = new THREE.Mesh(riserGeom, riserMat);
    riser.position.set(0, 0.1325, -0.46);
    riser.castShadow = true;
    riser.receiveShadow = true;
    trayAnchor.add(riser);

    const trayTilt = new THREE.Group();
    trayTilt.position.set(0, 0.186, 0.0);
    trayTilt.rotation.x = 0.24;
    trayAnchor.add(trayTilt);

    const traySlabGeom = stage.track(new RoundedBoxGeometry(0.88, 0.062, 1.30, 3, 0.014));
    const traySlabMat = stage.track(new THREE.MeshStandardMaterial({
      color: 0xebe6dd,
      roughness: 0.78,
      metalness: 0.04
    }));
    const traySlab = new THREE.Mesh(traySlabGeom, traySlabMat);
    traySlab.castShadow = true;
    traySlab.receiveShadow = true;
    trayTilt.add(traySlab);

    // Feiner Messing-Mittelsteg zwischen den beiden Ablage-Mulden
    const dividerGeom = stage.track(new THREE.BoxGeometry(0.76, 0.008, 0.012));
    const divider = new THREE.Mesh(dividerGeom, brassMat);
    divider.position.set(0, 0.033, 0);
    trayTilt.add(divider);

    // Zwei vertiefte Ablage-Mulden (0 = oben, 1 = unten) mit Hover-Rahmen & Beschriftungsplakette
    const bayPadZ = [-0.39, 0.25];
    const bayLabelZ = [-0.10, 0.54];
    const bayRimMats = [];
    const bayLabelMats = [];
    const bayLabelTexes = [null, null];

    const bayPadGeom = stage.track(new RoundedBoxGeometry(0.74, 0.012, 0.38, 2, 0.004));
    const bayPadMat = stage.track(new THREE.MeshStandardMaterial({
      color: 0x262b31,
      roughness: 0.86,
      metalness: 0.05
    }));
    const bayRimGeom = stage.track(new RoundedBoxGeometry(0.77, 0.008, 0.41, 2, 0.003));
    const bayLabelGeom = stage.track(new THREE.PlaneGeometry(0.58, 0.10));

    for (let i = 0; i < 2; i++) {
      const rimMat = stage.track(new THREE.MeshStandardMaterial({
        color: materials.STUDIO_COLORS.brass,
        roughness: 0.38,
        metalness: 0.48
      }));
      bayRimMats.push(rimMat);

      const rim = new THREE.Mesh(bayRimGeom, rimMat);
      rim.position.set(0, 0.030, bayPadZ[i]);
      trayTilt.add(rim);

      const pad = new THREE.Mesh(bayPadGeom, bayPadMat);
      pad.position.set(0, 0.032, bayPadZ[i]);
      pad.receiveShadow = true;
      trayTilt.add(pad);

      const labelMat = stage.track(new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.7,
        metalness: 0.02
      }));
      bayLabelMats.push(labelMat);

      const labelMesh = new THREE.Mesh(bayLabelGeom, labelMat);
      labelMesh.rotation.x = -Math.PI * 0.5;
      labelMesh.position.set(0, 0.034, bayLabelZ[i]);
      trayTilt.add(labelMesh);
    }

    stage.track(() => {
      for (let i = 0; i < bayLabelTexes.length; i++) {
        if (bayLabelTexes[i]) {
          bayLabelTexes[i].dispose();
          bayLabelTexes[i] = null;
        }
      }
    });

    const trayPieces = buildTrayPrototypePieces(
      materials.getSampleVariant(activeSampleId),
      materials,
      stage
    );

    const pieceBaseYMap = {
      'tactile-tab': 0.054,
      'edge-code': 0.076,
      'compare-card': 0.057
    };
    const pieceState = {};
    for (const id of PROTOTYPE_IDS) {
      const piece = trayPieces[id];
      trayTilt.add(piece);
      pieceState[id] = {
        bayIndex: -1,
        hovered: false,
        lift: 0
      };
    }

    let inspectToggle = false;
    let heroHovered = false;
    let switchPulse = 0;

    // Aktuelle Orientierungs-Zustände für gedämpfte Animation
    const initPose = HERO_POSES[activeProtoId] || HERO_POSES['tactile-tab'];
    const curPose = { ...initPose };
    heroPivot.position.y = curPose.y;
    heroPivot.rotation.set(curPose.rx, curPose.ry, curPose.rz);

    function syncTrayLayout(protoId) {
      const restIds = PROTOTYPE_IDS.filter((id) => id !== protoId);

      for (const id of PROTOTYPE_IDS) {
        const piece = trayPieces[id];
        const slotIdx = restIds.indexOf(id);
        pieceState[id].bayIndex = slotIdx;
        pieceState[id].hovered = false;

        if (slotIdx === -1) {
          // Aktuell am Hauptmuster montiert — außerhalb des Raycast-Bereichs parken
          piece.visible = false;
          piece.position.set(0, -100, 0);
        } else {
          piece.visible = true;
          piece.position.set(0, pieceBaseYMap[id] ?? 0.06, bayPadZ[slotIdx]);
          piece.rotation.set(0, 0, 0);
        }
      }

      // Mulden-Beschriftungen synchronisieren
      for (let i = 0; i < 2; i++) {
        const optId = restIds[i];
        const nextTex = createTrayLabelTexture(PROTOTYPE_COPY[optId]?.trayTitle || optId);
        if (bayLabelTexes[i]) bayLabelTexes[i].dispose();
        bayLabelTexes[i] = nextTex;
        bayLabelMats[i].map = nextTex;
        bayLabelMats[i].needsUpdate = true;
      }
    }

    syncTrayLayout(activeProtoId);

    // 3D-Interaktionen registrieren: Hauptmuster + alle 3 Prototyp-Module im Tray
    stage.addInteractive(heroPivot, {
      id: 'hero-specimen',
      cursor: 'pointer',
      onHover: (isHover) => {
        heroHovered = isHover;
        if (heroSpec) heroSpec.setHighlight(isHover ? 'hover' : 'idle');
      },
      onClick: () => {
        inspectToggle = !inspectToggle;
        if (!store.get().reducedMotion) switchPulse = Math.max(switchPulse, 0.55);
      }
    });

    for (const id of PROTOTYPE_IDS) {
      stage.addInteractive(trayPieces[id], {
        id: `proto-${id}`,
        cursor: 'pointer',
        onHover: (isHover) => {
          if (pieceState[id].bayIndex !== -1) {
            pieceState[id].hovered = isHover;
          }
        },
        onClick: () => {
          store.selectPrototype(id);
        }
      });
    }

    // Responsives Kamera-Framing (Desktop links-gewichtet vs. Mobil zentriert)
    let lastPortraitMode = null;
    function syncResponsiveCamera(immediate = false) {
      const w = stage.canvas?.clientWidth || window.innerWidth || 1280;
      const h = stage.canvas?.clientHeight || window.innerHeight || 720;
      const isPortrait = w / Math.max(1, h) < 1.02;
      if (isPortrait === lastPortraitMode && !immediate) return;
      lastPortraitMode = isPortrait;
      const preset = isPortrait ? PORTRAIT_CAMERA : DESKTOP_CAMERA;
      stage.setCamera({
        pos: preset.pos,
        target: preset.target,
        fov: preset.fov,
        immediate: immediate || store.get().reducedMotion
      });
    }
    syncResponsiveCamera(true);

    // Store-Abo für Live-Wechsel von Prototyp oder Folienvariante
    const unsubStore = store.subscribe((nextState, keys) => {
      if (keys.includes('selectedSampleId') && nextState.selectedSampleId !== activeSampleId) {
        activeSampleId = nextState.selectedSampleId;
        mountHeroSpecimen(activeSampleId, activeProtoId);
      }

      if (keys.includes('selectedPrototypeId')) {
        const nextProto = PROTOTYPE_IDS.includes(nextState.selectedPrototypeId)
          ? nextState.selectedPrototypeId
          : 'tactile-tab';
        if (nextProto !== activeProtoId) {
          activeProtoId = nextProto;
          inspectToggle = false;
          if (heroSpec) heroSpec.setPrototypeBadge(activeProtoId);
          syncTrayLayout(activeProtoId);
          if (!nextState.reducedMotion) {
            switchPulse = 1.0;
          } else {
            switchPulse = 0;
          }
        }
      }
    });

    // Per-Frame-Animation (strikte Rücksicht auf reducedMotion!)
    stage.onFrame((elapsed, dt, { reducedMotion }) => {
      syncResponsiveCamera(false);

      const targetBase = HERO_POSES[activeProtoId] || HERO_POSES['tactile-tab'];
      const inspectYOffset = inspectToggle
        ? activeProtoId === 'edge-code'
          ? -0.22
          : activeProtoId === 'compare-card'
            ? -0.18
            : 0.22
        : 0;
      const inspectXOffset = inspectToggle && activeProtoId === 'compare-card' ? -0.12 : 0;

      const idleFloat = reducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.016;
      const idleSway = reducedMotion ? 0 : Math.sin(elapsed * 0.72) * 0.022;

      if (reducedMotion) {
        switchPulse = 0;
      } else if (switchPulse > 0.001) {
        switchPulse = Math.max(0, switchPulse - dt * 2.15);
      }
      const pulseCurve = reducedMotion ? 0 : Math.sin(switchPulse * Math.PI);

      const goalY = targetBase.y + idleFloat + (heroHovered ? 0.022 : 0) + pulseCurve * 0.065;
      const goalRx = targetBase.rx + inspectXOffset;
      const goalRy = targetBase.ry + idleSway + inspectYOffset + pulseCurve * 0.18;
      const goalRz = targetBase.rz;

      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 8.5);
      curPose.y += (goalY - curPose.y) * k;
      curPose.rx += (goalRx - curPose.rx) * k;
      curPose.ry += (goalRy - curPose.ry) * k;
      curPose.rz += (goalRz - curPose.rz) * k;

      heroPivot.position.y = curPose.y;
      heroPivot.rotation.set(curPose.rx, curPose.ry, curPose.rz);

      // Tray-Module sanft anheben & Mulden-Rand auf Hover in Signal-Kupfer färben
      const bayHoverFlags = [false, false];
      for (const id of PROTOTYPE_IDS) {
        const st = pieceState[id];
        if (st.bayIndex === -1) continue;
        if (st.hovered) bayHoverFlags[st.bayIndex] = true;

        const targetLift = st.hovered ? 0.046 : 0;
        st.lift += (targetLift - st.lift) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 12));

        const piece = trayPieces[id];
        piece.position.y = (pieceBaseYMap[id] ?? 0.06) + st.lift;
        piece.rotation.x = st.hovered ? -0.10 : 0;
      }

      for (let i = 0; i < 2; i++) {
        bayRimMats[i].color.setHex(
          bayHoverFlags[i] ? materials.STUDIO_COLORS.copper : materials.STUDIO_COLORS.brass
        );
      }
    });

    return () => {
      unsubStore();
    };
  },

  mountUI(overlay, ctx) {
    const { el, createSkillChip, store } = ctx;

    // Gescopte Folien-Styles sauber im Head registrieren & bei Unmount entfernen
    let styleEl = document.getElementById(S06_STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = S06_STYLE_ID;
      styleEl.textContent = S06_SCOPED_CSS;
      document.head.appendChild(styleEl);
    }

    const focusTextEl = el('p', { class: 's06-focus-text', 'aria-live': 'polite' });
    const choiceButtons = new Map();

    const choiceStripEl = el(
      'div',
      {
        class: 'choice-strip s06-choices',
        role: 'radiogroup',
        'aria-label': 'Kennzeichnungs-Prototyp wählen'
      },
      PROTOTYPE_IDS.map((id) => {
        const meta = PROTOTYPE_COPY[id];
        const btn = el(
          'button',
          {
            type: 'button',
            role: 'radio',
            class: 'pill-control s06-choice-btn',
            dataset: { prototype: id },
            'aria-checked': 'false',
            onClick: () => store.selectPrototype(id)
          },
          createPrototypeMicroIcon(id),
          el('span', null, meta.label)
        );
        choiceButtons.set(id, btn);
        return btn;
      })
    );

    const ctaBtn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--primary s06-cta-btn',
        onClick: () => store.goTo(6)
      },
      'Im Test prüfen →'
    );

    const colEl = el(
      'div',
      { class: 'slide-col' },
      el(
        'div',
        { class: 'slide-head' },
        el('p', { class: 'slide-kicker' }, 'Prototyp bauen'),
        el('div', { class: 'skill-row' }, createSkillChip('dt', true), createSkillChip('inno', true)),
        el('h1', { class: 'slide-question s06-question' }, 'Welche Kennzeichnung testen wir?')
      ),
      choiceStripEl,
      el('div', { class: 's06-focus-box' }, focusTextEl),
      el('div', { class: 's06-cta-row' }, ctaBtn)
    );

    overlay.appendChild(colEl);

    function syncUI(state) {
      const activeId = PROTOTYPE_IDS.includes(state.selectedPrototypeId)
        ? state.selectedPrototypeId
        : 'tactile-tab';

      for (const [id, btn] of choiceButtons.entries()) {
        const isActive = id === activeId;
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-checked', isActive ? 'true' : 'false');
      }

      focusTextEl.textContent = PROTOTYPE_COPY[activeId]?.focus || '';
    }

    syncUI(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('selectedPrototypeId')) {
        syncUI(state);
      }
    });

    return () => {
      unsub();
      const s = document.getElementById(S06_STYLE_ID);
      if (s && s.parentNode) s.parentNode.removeChild(s);
    };
  },

  renderFallback2D(container, ctx) {
    const { store, el } = ctx;
    const wrap = el('div', { class: 'fallback-scene' });
    container.appendChild(wrap);

    function render(state) {
      wrap.innerHTML = '';

      const sample = getSampleByKey(state.selectedSampleId || 'b');
      const activeId = PROTOTYPE_IDS.includes(state.selectedPrototypeId)
        ? state.selectedPrototypeId
        : 'tactile-tab';
      const restIds = PROTOTYPE_IDS.filter((id) => id !== activeId);
      const notches = sample.pbrHints?.notchCount || 2;
      const accent = sample.isAnthrazit7016 ? '#d64527' : '#145c6b';
      const isWarm = state.lightPreset === 'warm-indoor';
      const isRaking = state.lightPreset === 'raking';

      const foilBase = sample.key === 'd' ? '#3d4449' : sample.key === 'c' ? '#2c3238' : '#2f353b';
      const sheenHighlight = isWarm ? '#625648' : isRaking ? '#5d6772' : '#4a535d';

      const defs = svgEl(
        'defs',
        null,
        svgEl(
          'linearGradient',
          { id: 's06-foil-grad', x1: isRaking ? '0%' : '15%', y1: '0%', x2: '100%', y2: '88%' },
          svgEl('stop', { offset: '0%', 'stop-color': foilBase }),
          svgEl('stop', { offset: isRaking ? '34%' : '46%', 'stop-color': sheenHighlight, 'stop-opacity': sample.key === 'c' ? '0.52' : '0.88' }),
          svgEl('stop', { offset: '66%', 'stop-color': foilBase }),
          svgEl('stop', { offset: '100%', 'stop-color': '#20252b' })
        ),
        svgEl(
          'linearGradient',
          { id: 's06-stone-grad', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
          svgEl('stop', { offset: '0%', 'stop-color': '#ece6dc' }),
          svgEl('stop', { offset: '100%', 'stop-color': '#d7cfc2' })
        ),
        svgEl(
          'pattern',
          { id: 's06-grain', width: '10', height: '48', patternUnits: 'userSpaceOnUse' },
          svgEl('line', { x1: '2', y1: '0', x2: '2', y2: '48', stroke: '#ffffff', 'stroke-opacity': '0.07', 'stroke-width': '1.1' }),
          svgEl('line', { x1: '6.5', y1: '0', x2: '6.5', y2: '48', stroke: '#000000', 'stroke-opacity': '0.16', 'stroke-width': '1.2' })
        ),
        svgEl(
          'filter',
          { id: 's06-shadow', x: '-16%', y: '-12%', width: '136%', height: '132%' },
          svgEl('feDropShadow', { dx: '8', dy: '14', stdDeviation: '11', 'flood-color': '#1a1e24', 'flood-opacity': '0.20' })
        )
      );

      const svg = svgEl('svg', {
        viewBox: '0 0 680 500',
        role: 'img',
        'aria-label': `2D-Makroansicht Musterkarte ${sample.caseCode} mit Prototyp ${PROTOTYPE_COPY[activeId].label}`
      }, defs);

      // Heller Kalkstein-Sockel & Messing-Einlegefuge
      svg.appendChild(
        svgEl('path', {
          d: 'M24 398 L656 398 L636 458 L44 458 Z',
          fill: 'url(#s06-stone-grad)',
          stroke: 'rgba(26,30,36,0.14)',
          'stroke-width': '1.5'
        })
      );
      svg.appendChild(
        svgEl('line', {
          x1: '68',
          y1: '434',
          x2: '612',
          y2: '434',
          stroke: '#b89b72',
          'stroke-width': '2.4'
        })
      );

      // Studio-Aufsteller unter der Musterkarte
      svg.appendChild(
        svgEl('rect', {
          x: '76',
          y: '392',
          width: '264',
          height: '20',
          rx: '5',
          fill: '#262b31'
        })
      );
      svg.appendChild(
        svgEl('line', {
          x1: '86',
          y1: '396',
          x2: '330',
          y2: '396',
          stroke: '#b89b72',
          'stroke-width': '2'
        })
      );

      // Große Makro-Musterkarte (EXOFOL PX)
      const cardGroup = svgEl('g', { filter: 'url(#s06-shadow)' });

      // Trägerkante (3D-Tiefenillusion)
      cardGroup.appendChild(
        svgEl('rect', {
          x: '98',
          y: '50',
          width: '228',
          height: '344',
          rx: '14',
          fill: '#565c64'
        })
      );

      // Folien-Vorderseite
      cardGroup.appendChild(
        svgEl('rect', {
          x: '90',
          y: '46',
          width: '226',
          height: '344',
          rx: '13',
          fill: 'url(#s06-foil-grad)',
          stroke: 'rgba(255,255,255,0.10)',
          'stroke-width': '1.2'
        })
      );

      // Oberflächen-Struktur-Hinweis (Narbe vs. Glatt 2)
      if (sample.key === 'a' || sample.key === 'd') {
        cardGroup.appendChild(
          svgEl('rect', { x: '94', y: '50', width: '218', height: '336', rx: '10', fill: 'url(#s06-grain)' })
        );
      }

      // Dezenter Streiflicht-Verlauf auf gewölbter Fläche
      cardGroup.appendChild(
        svgEl('path', {
          d: 'M112 52 C142 162 142 276 114 384 L166 384 C192 274 192 162 166 52 Z',
          fill: '#ffffff',
          opacity: sample.key === 'c' ? '0.035' : '0.085'
        })
      );

      // Aktiver Prototyp direkt an der Makro-Musterkarte
      if (activeId === 'tactile-tab') {
        const tabG = svgEl('g', { transform: 'translate(238, 78) rotate(-2)' });
        tabG.appendChild(
          svgEl('rect', {
            x: '0',
            y: '0',
            width: '136',
            height: '82',
            rx: '8',
            fill: '#faf7f2',
            stroke: accent,
            'stroke-width': '2'
          })
        );
        tabG.appendChild(svgEl('rect', { x: '0', y: '0', width: '136', height: '24', rx: '7', fill: accent }));
        tabG.appendChild(
          svgEl('text', {
            x: '12',
            y: '16',
            fill: '#faf7f2',
            'font-family': 'SF Mono, Menlo, monospace',
            'font-size': '10',
            'font-weight': '700'
          }, 'MUSTERLASCHE')
        );
        tabG.appendChild(
          svgEl('line', {
            x1: '7',
            y1: '27',
            x2: '7',
            y2: '76',
            stroke: 'rgba(26,30,36,0.35)',
            'stroke-width': '1.6',
            'stroke-dasharray': '4 3'
          })
        );
        tabG.appendChild(
          svgEl('text', {
            x: '16',
            y: '50',
            fill: '#1c2026',
            'font-family': 'SF Mono, Menlo, monospace',
            'font-size': '18',
            'font-weight': '700'
          }, sample.caseCode)
        );
        tabG.appendChild(
          svgEl('text', {
            x: '16',
            y: '68',
            fill: '#505760',
            'font-family': 'SF Mono, Menlo, monospace',
            'font-size': '10.5',
            'font-weight': '600'
          }, sample.embossingCode)
        );
        // 3D-Reliefrippen
        for (let i = 0; i < notches; i++) {
          tabG.appendChild(
            svgEl('rect', {
              x: String(118 - i * 10),
              y: '40',
              width: '5.5',
              height: '28',
              rx: '2.5',
              fill: accent
            })
          );
        }
        cardGroup.appendChild(tabG);
      } else if (activeId === 'edge-code') {
        const railG = svgEl('g');
        railG.appendChild(
          svgEl('rect', {
            x: '316',
            y: '78',
            width: '26',
            height: '280',
            rx: '6',
            fill: accent,
            stroke: 'rgba(26,30,36,0.2)',
            'stroke-width': '1.2'
          })
        );
        railG.appendChild(
          svgEl('text', {
            x: '333',
            y: '220',
            fill: '#faf7f2',
            'font-family': 'SF Mono, Menlo, monospace',
            'font-size': '11.5',
            'font-weight': '700',
            'text-anchor': 'middle',
            transform: 'rotate(-90 333 220)'
          }, `${sample.caseCode} · ${sample.embossingCode}`)
        );
        // Fühlbare Randkerben an der Längskante
        for (let i = 0; i < notches; i++) {
          railG.appendChild(
            svgEl('rect', {
              x: '338',
              y: String(104 + i * 32),
              width: '14',
              height: '15',
              rx: '3',
              fill: '#f4f1eb',
              stroke: accent,
              'stroke-width': '1.8'
            })
          );
        }
        cardGroup.appendChild(railG);
      } else if (activeId === 'compare-card') {
        const cmpG = svgEl('g');
        cmpG.appendChild(
          svgEl('rect', {
            x: '82',
            y: '272',
            width: '246',
            height: '92',
            rx: '10',
            fill: '#f4f1eb',
            stroke: 'rgba(26,30,36,0.22)',
            'stroke-width': '1.6'
          })
        );
        // Matte Referenz-Kachel links
        cmpG.appendChild(svgEl('rect', { x: '94', y: '284', width: '98', height: '48', rx: '4', fill: '#2c3238' }));
        cmpG.appendChild(
          svgEl('text', {
            x: '94',
            y: '350',
            fill: '#1c2026',
            'font-family': 'SF Mono, Menlo, monospace',
            'font-size': '9.5',
            'font-weight': '700'
          }, 'REF: 7016 GLATT 2')
        );
        // Kupfer-Trennlinie
        cmpG.appendChild(svgEl('rect', { x: '200', y: '282', width: '4', height: '68', rx: '2', fill: '#d64527' }));
        // Weiß-graues neutrales Licht-Referenzfeld rechts
        cmpG.appendChild(svgEl('rect', { x: '214', y: '284', width: '32', height: '24', fill: '#ffffff', stroke: 'rgba(26,30,36,0.16)' }));
        cmpG.appendChild(svgEl('rect', { x: '248', y: '284', width: '32', height: '24', fill: '#c8c6c1' }));
        cmpG.appendChild(svgEl('rect', { x: '282', y: '284', width: '32', height: '24', fill: '#7c8086' }));
        cmpG.appendChild(
          svgEl('text', {
            x: '214',
            y: '328',
            fill: accent,
            'font-family': 'SF Mono, Menlo, monospace',
            'font-size': '14',
            'font-weight': '700'
          }, sample.caseCode)
        );
        for (let i = 0; i < 4; i++) {
          cmpG.appendChild(
            svgEl('rect', {
              x: String(214 + i * 26),
              y: '338',
              width: '20',
              height: '10',
              rx: '2',
              fill: i < notches ? accent : 'rgba(26,30,36,0.16)'
            })
          );
        }
        cardGroup.appendChild(cmpG);
      }

      svg.appendChild(cardGroup);

      // Tischplakette unter dem Hauptmuster
      svg.appendChild(
        svgEl('rect', {
          x: '128',
          y: '418',
          width: '154',
          height: '32',
          rx: '5',
          fill: '#faf8f4',
          stroke: 'rgba(26,30,36,0.18)',
          'stroke-width': '1.2'
        })
      );
      svg.appendChild(
        svgEl('text', {
          x: '205',
          y: '438',
          fill: '#1c2026',
          'font-family': 'SF Mono, Menlo, monospace',
          'font-size': '12.5',
          'font-weight': '700',
          'text-anchor': 'middle'
        }, `${sample.caseCode} · ${sample.embossingCode}`)
      );

      // Klickbarer Ablage-Tray rechts neben dem Hauptmuster (zeigt die 2 nicht gewählten Prototypen!)
      const trayG = svgEl('g', { transform: 'translate(418, 128)' });
      trayG.appendChild(
        svgEl('rect', {
          x: '0',
          y: '0',
          width: '212',
          height: '266',
          rx: '14',
          fill: '#ebe6dd',
          stroke: 'rgba(26,30,36,0.18)',
          'stroke-width': '1.5'
        })
      );
      trayG.appendChild(
        svgEl('line', {
          x1: '18',
          y1: '133',
          x2: '194',
          y2: '133',
          stroke: '#b89b72',
          'stroke-width': '1.6'
        })
      );

      restIds.forEach((optId, idx) => {
        const yOff = idx === 0 ? 16 : 148;
        const optBtn = svgEl('g', {
          class: 's06-svg-tray-hit',
          role: 'button',
          tabindex: '0',
          'aria-label': `Prototyp ${PROTOTYPE_COPY[optId].label} wählen`,
          transform: `translate(16, ${yOff})`,
          onClick: () => store.selectPrototype(optId),
          onKeydown: (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              store.selectPrototype(optId);
            }
          }
        });

        optBtn.appendChild(
          svgEl('rect', {
            x: '0',
            y: '0',
            width: '180',
            height: '102',
            rx: '9',
            fill: '#262b31',
            stroke: '#b89b72',
            'stroke-width': '1.4'
          })
        );

        // Miniatur-Skizze des jeweiligen Prototyps
        if (optId === 'tactile-tab') {
          optBtn.appendChild(svgEl('rect', { x: '34', y: '14', width: '112', height: '48', rx: '5', fill: '#faf7f2' }));
          optBtn.appendChild(svgEl('rect', { x: '34', y: '14', width: '112', height: '14', rx: '4', fill: accent }));
          for (let n = 0; n < notches; n++) {
            optBtn.appendChild(svgEl('rect', { x: String(128 - n * 9), y: '34', width: '4.5', height: '20', rx: '2', fill: accent }));
          }
        } else if (optId === 'edge-code') {
          optBtn.appendChild(svgEl('rect', { x: '28', y: '26', width: '124', height: '22', rx: '4', fill: accent }));
          for (let n = 0; n < notches; n++) {
            optBtn.appendChild(svgEl('rect', { x: String(52 + n * 24), y: '48', width: '11', height: '11', rx: '2', fill: '#f4f1eb' }));
          }
        } else {
          optBtn.appendChild(svgEl('rect', { x: '26', y: '15', width: '128', height: '48', rx: '5', fill: '#f4f1eb' }));
          optBtn.appendChild(svgEl('rect', { x: '34', y: '23', width: '42', height: '32', rx: '3', fill: '#2c3238' }));
          optBtn.appendChild(svgEl('rect', { x: '82', y: '21', width: '3', height: '36', fill: '#d64527' }));
          optBtn.appendChild(svgEl('rect', { x: '92', y: '25', width: '18', height: '18', fill: '#ffffff', stroke: 'rgba(26,30,36,0.16)' }));
          optBtn.appendChild(svgEl('rect', { x: '112', y: '25', width: '18', height: '18', fill: '#c8c6c1' }));
          optBtn.appendChild(svgEl('rect', { x: '132', y: '25', width: '16', height: '18', fill: '#7c8086' }));
        }

        optBtn.appendChild(
          svgEl('text', {
            x: '90',
            y: '87',
            fill: '#f4f1eb',
            'font-family': 'SF Mono, Menlo, monospace',
            'font-size': '11.5',
            'font-weight': '700',
            'text-anchor': 'middle'
          }, PROTOTYPE_COPY[optId].trayTitle)
        );

        trayG.appendChild(optBtn);
      });

      svg.appendChild(trayG);
      wrap.appendChild(svg);
    }

    render(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('selectedPrototypeId') ||
        keys.includes('selectedSampleId') ||
        keys.includes('lightPreset')
      ) {
        render(state);
      }
    });

    return () => unsub();
  },

  notes: {
    epistemicNote:
      'Fiktiver Übungsfall mit schematischem 3D-Modell — keine Produktankündigung und keine Behauptung realer Abläufe bei RENOLIT.',
    keyMessage:
      'Im Design Thinking entscheidet kein perfektes Endprodukt, sondern ein schneller, greifbarer Prototyp, der eine klare Hypothese prüfbar macht.',
    spokenPrompt: [
      'Aus dem HPI-Prozess kommen drei einfache, sofort testbare Kennzeichnungs-Ideen: Musterlasche (Haptik und Mitnahme), Kanten-Code (unauffällige Randkerben im Stapel) oder Vergleichskarte (weiß-graues Referenzfeld gegen warmes Raumlicht).',
      'Kurzes Handzeichen im Raum: Welche dieser drei Ideen schicken wir jetzt direkt in den Live-Test — und welche Annahme prüfen wir damit zuerst?',
      'Hier greifen beide Future Skills ineinander: Profil 10 macht die Nutzerhypothese physisch erfahrbar, Profil 11 wagt bewusst ein kleines, schnelles Experiment statt auf Perfektion zu warten.'
    ],
    interactionCue:
      'Jury per Handzeichen oder Zuruf abstimmen lassen (kein Smartphone nötig). Wahl per Klick rechts oder direkt auf die zwei ruhenden Prototyp-Optionen im 3D-Ablage-Tray umschalten. Auf der freien linken Bühne ziehen, um das Streiflicht live über Reliefrippen, Kantenkerben oder Referenzfeld zu führen. Danach mit „Im Test prüfen →“ direkt zu S07 springen.',
    resolution:
      'Keine der drei Optionen ist vorab perfekt: Jede testet eine andere Hypothese (Haptik/Mitnahme vs. unauffällige Randcodierung vs. relative Licht-Referenz) mit eigenem Trade-off — genau deshalb wird sie auf S07 sofort im veränderten Licht geprüft.',
    timingAndHandoff:
      'Flexibler Richtwert: ca. 1–1,5 Min. (Teil von Block 3: S06–S07, je nach Diskussionstiefe mit der Jury). Sanfte Übergabe an S07: „Probieren wir Ihren Prototyp sofort unter erschwertem Licht aus!“',
    factVsCase:
      'Belegte Basis: HPI-Phase „Prototypen entwickeln“ (einfach, schnell, erfahrbar machen), NextSkills Profil #10 (methodisches, stakeholderzentriertes Entwickeln) und Profil #11 (Experimentierbereitschaft / „experimental mindset“). Fiktiver Übungsfall: Die drei Kennzeichnungs-Prototypen sind rein didaktische Lernideen — ausdrücklich keine Produktankündigung und keine Aussage über reale Produkte oder Probleme bei RENOLIT.',
    sourceIds: ['hpi-dt', 'nextskills-10', 'nextskills-11']
  }
};
