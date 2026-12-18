/**
 * Folie S09 — Transfer auf das RENOLIT Competency Model (BA3000 Kursfolien S. 49 & 51).
 * Interaktive 3D-Kompetenz-Konstellation im exakten 4–2–4-Schema mit zentralem EXOFOL-Kern,
 * abgesetzter Führungskompetenz, schimmernden DT-10- und Inno-11-Verbindungsbögen,
 * Filterung (Beide / DT · 10 / Inno · 11), Direktklick auf alle 10 Steine und 2D-SVG-Fallback.
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RENOLIT_COMPETENCY_MODEL, getCompetencyById } from '../data/verified-sources.js';

const COLOR_DT = 0xd64527;
const COLOR_DT_SOFT = 0xe48974;
const COLOR_INNO = 0x145c6b;
const COLOR_INNO_SOFT = 0x5ca1af;
const COLOR_BRASS = 0xb89b72;
const COLOR_LEAD_DARK = 0x1c343d;
const COLOR_STONE_BODY = 0xe9e4da;
const COLOR_DIM_TINT = 0xbdb7ac;
const COLOR_BRIGHT = 0xffffff;

const TABLE_Y = -0.34;

/**
 * Exakte 4–2–4-Raumanordnung analog Kursfolie 49/51 + knappe Bühnen-Handlungszeilen
 * (strikte Wortdisziplin: Fokus-Zeile bleibt stets bei 4–5 Wörtern für 19–21 sichtbare Wörter gesamt).
 */
const FIELD_LAYOUT = Object.freeze({
  kundenorientierung: {
    x: -1.86,
    z: -1.24,
    w: 1.40,
    d: 0.50,
    lines: ['Interne & Externe', 'Kundenorientierung'],
    svgX: 202,
    svgY: 78,
    shortAction: 'Kundensicht im Licht real testen.'
  },
  'digitale-faehigkeiten': {
    x: -2.04,
    z: -0.42,
    w: 1.40,
    d: 0.49,
    lines: ['Digitale', 'Fähigkeiten'],
    svgX: 186,
    svgY: 178,
    shortAction: '3D-Test nutzen, Grenzen benennen.'
  },
  fachwissen: {
    x: -2.04,
    z: 0.42,
    w: 1.40,
    d: 0.49,
    lines: ['Fachwissen'],
    svgX: 186,
    svgY: 290,
    shortAction: 'Prägungscodes verständlich übersetzen.'
  },
  veraenderungsbereitschaft: {
    x: -1.86,
    z: 1.24,
    w: 1.40,
    d: 0.50,
    lines: ['Veränderungs-', 'bereitschaft'],
    svgX: 202,
    svgY: 390,
    shortAction: 'Pilot wagen, bei Fehlschlag lernen.'
  },
  verantwortungsbewusstsein: {
    x: 0.0,
    z: -1.26,
    w: 1.54,
    d: 0.50,
    lines: ['Verantwortungs-', 'bewusstsein'],
    svgX: 480,
    svgY: 74,
    shortAction: 'Verantwortung für Pilot & Kriterium.'
  },
  fuehrungskompetenz: {
    x: 0.0,
    z: 1.26,
    w: 1.54,
    d: 0.52,
    lines: ['Führungs-', 'kompetenz'],
    svgX: 480,
    svgY: 394,
    shortAction: 'Experimentierraum und Fehlertoleranz sichern.'
  },
  'kommunikatives-verhalten': {
    x: 1.86,
    z: -1.24,
    w: 1.40,
    d: 0.50,
    lines: ['Kommunikatives', 'Verhalten'],
    svgX: 758,
    svgY: 78,
    shortAction: 'Beobachtung von Annahme trennen.'
  },
  'motivation-entwicklung': {
    x: 2.04,
    z: -0.42,
    w: 1.40,
    d: 0.49,
    lines: ['Motivation &', 'Entwicklung'],
    svgX: 774,
    svgY: 178,
    shortAction: 'Fehlgriffe als Lernschritt nutzen.'
  },
  ergebnisorientierung: {
    x: 2.04,
    z: 0.42,
    w: 1.40,
    d: 0.49,
    lines: ['Ergebnis-', 'orientierung'],
    svgX: 774,
    svgY: 290,
    shortAction: 'Klares Prüfkriterium vor Rollout.'
  },
  selbstmanagement: {
    x: 1.86,
    z: 1.24,
    w: 1.40,
    d: 0.50,
    lines: ['Selbst-', 'management'],
    svgX: 758,
    svgY: 390,
    shortAction: 'Iterationsschleifen bewusst zeitlich steuern.'
  }
});

const FIELD_ORDER = Object.freeze(RENOLIT_COMPETENCY_MODEL.fields.map((f) => f.id));

const QUICK_ANCHORS = Object.freeze([
  { id: 'kundenorientierung', label: 'Kundenorientierung' },
  { id: 'veraenderungsbereitschaft', label: 'Veränderungsbereitschaft' },
  { id: 'ergebnisorientierung', label: 'Ergebnisorientierung' }
]);

// ---------------------------------------------------------------------------
// Scoped Slide CSS (strictly isolated to s09 overlay & 2D fallback)
// ---------------------------------------------------------------------------

const S09_SCOPED_CSS = `
.slide-overlay[data-slide="s09"] .s09-header {
  grid-row: 1;
  width: 100%;
  max-width: 100%;
  display: flex;
  flex-direction: row;
  align-items: flex-end;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.slide-overlay[data-slide="s09"] .s09-title-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.slide-overlay[data-slide="s09"] .s09-filter-strip {
  padding: 5px;
  gap: 6px;
}

.slide-overlay[data-slide="s09"] .s09-filter-btn[data-filter="both"].is-active {
  background: var(--studio-ink);
  border-color: var(--studio-ink);
  color: var(--studio-bg);
}

.slide-overlay[data-slide="s09"] .s09-filter-btn[data-filter="dt"].is-active {
  background: var(--skill-dt);
  border-color: var(--skill-dt);
  color: #ffffff;
}

.slide-overlay[data-slide="s09"] .s09-filter-btn[data-filter="inno"].is-active {
  background: var(--skill-inno);
  border-color: var(--skill-inno);
  color: #ffffff;
}

.slide-overlay[data-slide="s09"] .s09-dock {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.slide-overlay[data-slide="s09"] .s09-focus-bar {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px 10px;
  max-width: min(860px, 100%);
  padding: 8px 16px;
  border-radius: var(--radius-pill);
  background: var(--studio-surface-strong);
  border: 1px solid var(--studio-line);
  box-shadow: 0 8px 26px rgba(26, 30, 36, 0.08);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  font-size: clamp(0.84rem, 1.05vw, 0.98rem);
  line-height: 1.25;
}

.slide-overlay[data-slide="s09"] .s09-focus-bar[data-lead="true"] {
  border-color: rgba(20, 92, 107, 0.45);
  box-shadow: 0 8px 28px rgba(20, 92, 107, 0.14);
}

.slide-overlay[data-slide="s09"] .s09-focus-name {
  font-family: var(--font-display);
  font-weight: 700;
  color: var(--studio-ink);
  letter-spacing: -0.015em;
}

.slide-overlay[data-slide="s09"] .s09-focus-skill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: var(--radius-pill);
  font-family: var(--font-mono);
  font-size: 0.74rem;
  font-weight: 700;
  letter-spacing: 0.04em;
  white-space: nowrap;
}

.slide-overlay[data-slide="s09"] .s09-focus-skill--dt {
  color: var(--skill-dt);
  background: var(--skill-dt-bg);
  border: 1px solid var(--skill-dt-border);
}

.slide-overlay[data-slide="s09"] .s09-focus-skill--inno {
  color: var(--skill-inno);
  background: var(--skill-inno-bg);
  border: 1px solid var(--skill-inno-border);
}

.slide-overlay[data-slide="s09"] .s09-dual-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  flex-shrink: 0;
}

.slide-overlay[data-slide="s09"] .s09-focus-sep {
  color: var(--studio-ink-faint);
  font-weight: 600;
}

.slide-overlay[data-slide="s09"] .s09-focus-action {
  color: var(--studio-ink-muted);
  font-weight: 500;
}

.slide-overlay[data-slide="s09"] .s09-nav-row {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.slide-overlay[data-slide="s09"] .s09-step-btn {
  min-width: 36px;
  padding: 6px 11px;
  font-family: var(--font-mono);
}

.slide-overlay[data-slide="s09"] .s09-anchor-btn.is-active[data-primary="inno"] {
  background: var(--skill-inno);
  border-color: var(--skill-inno);
  color: #ffffff;
}

.fallback-scene[data-slide="s09"] {
  padding: 68px 8px 98px;
}

.fallback-scene[data-slide="s09"] svg {
  max-width: min(940px, 100%);
  max-height: 100%;
  width: 100%;
  height: auto;
  overflow: visible;
}

.fallback-scene[data-slide="s09"] .s09-svg-node {
  cursor: pointer;
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.fallback-scene[data-slide="s09"] .s09-svg-node:focus-visible {
  outline: none;
}

.fallback-scene[data-slide="s09"] .s09-svg-node:focus-visible rect,
.fallback-scene[data-slide="s09"] .s09-svg-node:focus-visible circle {
  stroke: #d64527;
  stroke-width: 3;
}

@media (max-width: 720px) {
  .slide-overlay[data-slide="s09"] .s09-header {
    align-items: flex-start;
    gap: 8px;
  }

  .slide-overlay[data-slide="s09"] .s09-focus-bar {
    border-radius: var(--radius-md);
    padding: 7px 12px;
    font-size: 0.8rem;
    gap: 5px 8px;
  }

  .slide-overlay[data-slide="s09"] .s09-nav-row {
    gap: 4px;
  }

  .slide-overlay[data-slide="s09"] .s09-anchor-btn {
    padding: 5px 9px;
    font-size: 0.72rem;
    min-height: 32px;
  }

  .slide-overlay[data-slide="s09"] .s09-step-btn {
    min-height: 32px;
    min-width: 32px;
    padding: 4px 8px;
  }

  .fallback-scene[data-slide="s09"] {
    padding: 96px 2px 118px;
  }
}
`;

function ensureScopedStyles() {
  if (typeof document === 'undefined') return () => {};
  let styleEl = document.head.querySelector('style[data-slide-style="s09"]');
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.dataset.slideStyle = 's09';
    styleEl.textContent = S09_SCOPED_CSS;
    document.head.appendChild(styleEl);
  }
  return () => {
    const existing = document.head.querySelector('style[data-slide-style="s09"]');
    if (existing) existing.remove();
  };
}

// ---------------------------------------------------------------------------
// Shared Skill Matching & Helper Functions
// ---------------------------------------------------------------------------

function getFieldMatchStrength(field, filter) {
  if (filter === 'both') return 'primary';
  if (field.primarySkill === filter) return 'primary';
  if (field.didacticSkillLink === 'both') return 'secondary';
  return 'dim';
}

function getFieldActiveColorHex(field, filter) {
  if (filter === 'dt') return field.primarySkill === 'dt' ? COLOR_DT : COLOR_DT_SOFT;
  if (filter === 'inno') return field.primarySkill === 'inno' ? COLOR_INNO : COLOR_INNO_SOFT;
  return field.primarySkill === 'dt' ? COLOR_DT : COLOR_INNO;
}

function getFieldActiveCssColor(field, filter) {
  if (filter === 'dt') return field.primarySkill === 'dt' ? '#d64527' : '#d98a78';
  if (filter === 'inno') return field.primarySkill === 'inno' ? '#145c6b' : '#659ba6';
  return field.primarySkill === 'dt' ? '#d64527' : '#145c6b';
}

function applyFilterToStore(store, nextFilter) {
  const cur = store.get();
  const patch = { s09Filter: nextFilter };
  if (nextFilter === 'dt') {
    const currentField = getCompetencyById(cur.s09SelectedComp);
    if (currentField.primarySkill !== 'dt') {
      patch.s09SelectedComp = 'kundenorientierung';
    }
  } else if (nextFilter === 'inno') {
    const currentField = getCompetencyById(cur.s09SelectedComp);
    if (currentField.primarySkill !== 'inno') {
      patch.s09SelectedComp = 'veraenderungsbereitschaft';
    }
  }
  store.set(patch);
}

// ---------------------------------------------------------------------------
// High-DPI Architectural Canvas Textures for 3D Stones & Central Oval Core
// ---------------------------------------------------------------------------

function drawFittedLines(ctx, lines, centerX, centerY, maxWidth, startSize, lineHeightRatio) {
  let fontSize = startSize;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  while (fontSize > 24) {
    ctx.font = `700 ${fontSize}px "Helvetica Neue", "SF Pro Display", Arial, sans-serif`;
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    if (widest <= maxWidth) break;
    fontSize -= 2;
  }

  const lh = fontSize * lineHeightRatio;
  const totalH = (lines.length - 1) * lh;
  lines.forEach((line, idx) => {
    ctx.fillText(line, centerX, centerY - totalH * 0.5 + idx * lh);
  });
}

function createCompetencyTopTexture(field, layout) {
  const w = 512;
  const h = 224;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  const isLead = Boolean(field.highlightedInSource);
  const isDtPrimary = field.primarySkill === 'dt';
  const isDual = field.didacticSkillLink === 'both';

  // Background ceramic / slate plate
  ctx.fillStyle = isLead ? '#1d3640' : '#faf8f3';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural inner frame
  ctx.strokeStyle = isLead ? 'rgba(244, 241, 235, 0.24)' : 'rgba(26, 30, 36, 0.14)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  // Top edge skill indicator bar (split dual bar if both skills contribute!)
  const barH = 16;
  if (isDual) {
    ctx.fillStyle = isDtPrimary ? '#d64527' : '#145c6b';
    ctx.fillRect(0, 0, w * 0.68, barH);
    ctx.fillStyle = isDtPrimary ? '#145c6b' : '#d64527';
    ctx.fillRect(w * 0.68, 0, w * 0.32, barH);
  } else {
    ctx.fillStyle = isDtPrimary ? '#d64527' : '#145c6b';
    ctx.fillRect(0, 0, w, barH);
  }

  // Brass corner ticks on Führungskompetenz to echo its distinct visual role on Slide 49/51
  if (isLead) {
    ctx.fillStyle = '#c8aa7e';
    ctx.fillRect(10, h - 18, w - 20, 8);
  }

  // Micro badge top-left
  ctx.font = '700 22px "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const skillTag = isLead
    ? '11 · FÜHRUNG'
    : isDual
      ? isDtPrimary
        ? 'DT 10 · +11'
        : 'INNO 11 · +10'
      : isDtPrimary
        ? 'DT 10'
        : 'INNO 11';
  ctx.fillStyle = isLead ? '#c8aa7e' : isDtPrimary ? '#d64527' : '#145c6b';
  ctx.fillText(skillTag, 26, 46);

  // Micro dots top-right showing skill mapping cleanly
  const dotY = 46;
  if (isDual) {
    ctx.fillStyle = '#d64527';
    ctx.beginPath();
    ctx.arc(w - 54, dotY, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#145c6b';
    ctx.beginPath();
    ctx.arc(w - 30, dotY, 8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = isDtPrimary ? '#d64527' : '#145c6b';
    ctx.beginPath();
    ctx.arc(w - 32, dotY, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Main German competency title (exact from BA3000 Slide 49/51)
  ctx.fillStyle = isLead ? '#f6f3ec' : '#1a1e24';
  const startFont = layout.lines.length === 1 ? 52 : 46;
  drawFittedLines(ctx, layout.lines, w * 0.5, 134, w - 52, startFont, 1.14);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function createCoreOvalTexture() {
  const w = 512;
  const h = 320;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Deep architectural anthracite-petrol oval surface
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 24, w * 0.5, h * 0.5, w * 0.54);
  grad.addColorStop(0, '#273a42');
  grad.addColorStop(1, '#19262d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine concentric brass oval hairline
  ctx.strokeStyle = 'rgba(200, 170, 126, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.5, w * 0.45, h * 0.43, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Front crisp plaque caption (clearly visible in front of miniature EXOFOL swatch)
  ctx.fillStyle = '#c8aa7e';
  ctx.font = '700 21px "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('RENOLIT', w * 0.5, 204);

  ctx.fillStyle = '#f4f1eb';
  ctx.font = '700 28px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText('Competency Model', w * 0.5, 236);

  ctx.fillStyle = 'rgba(200, 170, 126, 0.92)';
  ctx.font = '600 17px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText('10 FELDER · FOLIE 49 / 51', w * 0.5, 268);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

// ---------------------------------------------------------------------------
// 3D Tube Builders
// ---------------------------------------------------------------------------

function createArcTube(stage, points, radius, colorHex, initialOpacity = 0.72) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geom = stage.track(new THREE.TubeGeometry(curve, 32, radius, 8, false));
  const mat = stage.track(
    new THREE.MeshStandardMaterial({
      color: colorHex,
      emissive: colorHex,
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.38,
      transparent: true,
      opacity: initialOpacity
    })
  );
  const mesh = new THREE.Mesh(geom, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return { mesh, mat, curve };
}

// ---------------------------------------------------------------------------
// Slide S09 Export
// ---------------------------------------------------------------------------

export default {
  id: 's09',
  navLabel: 'RENOLIT-Modell',
  theme: 'light',
  layout: 'editorial-band',
  epistemic: 'modell',
  skills: ['dt', 'inno'],
  lightDrag: true,
  defaultLightPreset: 'daylight',
  camera: {
    pos: [0, 5.18, 6.08],
    target: [0, -0.24, 0.14],
    fov: 35
  },

  mount3D(stage, ctx) {
    const { store, materials } = ctx;
    const root = new THREE.Group();
    root.position.y = TABLE_Y;
    stage.root.add(root);

    // 1. Wide Honed Limestone Architectural Tray (6.8 x 3.6)
    const pedestal = stage.track(
      materials.createStudioPedestal({
        theme: 'light',
        width: 6.8,
        depth: 3.6,
        thickness: 0.24,
        inlayLine: false
      })
    );
    root.add(pedestal.group);

    // Custom recessed brass oval wreath inlay on the limestone table echoing Slide 49/51
    const wreathGeom = stage.track(new THREE.TorusGeometry(1.02, 0.008, 10, 64));
    const wreathMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: COLOR_BRASS,
        roughness: 0.34,
        metalness: 0.68
      })
    );
    const wreath = new THREE.Mesh(wreathGeom, wreathMat);
    wreath.rotation.x = Math.PI * 0.5;
    wreath.scale.set(1.12, 0.72, 1.0);
    wreath.position.set(0, 0.006, 0);
    root.add(wreath);

    // Outer subtle brass framing hairline on limestone table
    const outerRingGeom = stage.track(new THREE.TorusGeometry(1.0, 0.006, 8, 72));
    const outerRingMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: COLOR_BRASS,
        roughness: 0.45,
        metalness: 0.55,
        transparent: true,
        opacity: 0.45
      })
    );
    const outerRing = new THREE.Mesh(outerRingGeom, outerRingMat);
    outerRing.rotation.x = Math.PI * 0.5;
    outerRing.scale.set(2.96, 1.56, 1.0);
    outerRing.position.set(0, 0.004, 0);
    root.add(outerRing);

    // 2. Central Sculptural Core Platform ("RENOLIT Competency Model") + Miniature EXOFOL Swatch
    const coreGroup = new THREE.Group();
    coreGroup.name = 'renolit-core';
    root.add(coreGroup);

    const coreBodyGeom = stage.track(new THREE.CylinderGeometry(0.76, 0.84, 0.16, 48));
    const coreBodyMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0x1e2e36,
        roughness: 0.44,
        metalness: 0.24
      })
    );
    const coreBody = new THREE.Mesh(coreBodyGeom, coreBodyMat);
    coreBody.scale.set(1.05, 1, 0.68);
    coreBody.position.y = 0.08;
    coreBody.castShadow = true;
    coreBody.receiveShadow = true;
    coreGroup.add(coreBody);

    const coreCapTex = stage.track(createCoreOvalTexture());
    const coreCapGeom = stage.track(new THREE.CircleGeometry(0.75, 48));
    const coreCapMat = stage.track(
      new THREE.MeshStandardMaterial({
        map: coreCapTex,
        roughness: 0.62,
        metalness: 0.08
      })
    );
    const coreCap = new THREE.Mesh(coreCapGeom, coreCapMat);
    coreCap.rotation.x = -Math.PI * 0.5;
    coreCap.scale.set(1.05, 0.68, 1);
    coreCap.position.y = 0.163;
    coreCap.receiveShadow = true;
    coreGroup.add(coreCap);

    const coreRimGeom = stage.track(new THREE.TorusGeometry(0.76, 0.014, 12, 56));
    const coreRimMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: COLOR_BRASS,
        roughness: 0.28,
        metalness: 0.74
      })
    );
    const coreRim = new THREE.Mesh(coreRimGeom, coreRimMat);
    coreRim.rotation.x = Math.PI * 0.5;
    coreRim.scale.set(1.05, 0.68, 1);
    coreRim.position.y = 0.16;
    coreGroup.add(coreRim);

    // Brass miniature cradle & live EXOFOL PX sample (carries S02 + S06 choices directly into S09!)
    const easelGeom = stage.track(new RoundedBoxGeometry(0.42, 0.04, 0.16, 2, 0.008));
    const easelMesh = new THREE.Mesh(easelGeom, coreRimMat);
    easelMesh.position.set(0, 0.18, -0.14);
    easelMesh.castShadow = true;
    coreGroup.add(easelMesh);

    const sampleMount = new THREE.Group();
    sampleMount.position.set(0, 0.34, -0.15);
    coreGroup.add(sampleMount);

    let miniSpecimen = null;
    function rebuildMiniSpecimen(variantKey, protoId) {
      if (miniSpecimen) {
        sampleMount.remove(miniSpecimen.group);
        miniSpecimen.dispose();
        miniSpecimen = null;
      }
      miniSpecimen = materials.createFoilSpecimen({
        variant: variantKey || 'b',
        width: 1.16,
        height: 1.54,
        thickness: 0.07,
        bend: 0.11,
        prototypeBadge: protoId || null,
        labelOnBack: false,
        foilRepeat: [1.3, 1.7]
      });
      miniSpecimen.group.scale.setScalar(0.25);
      miniSpecimen.group.rotation.x = -0.34;
      sampleMount.add(miniSpecimen.group);
    }

    const initState = store.get();
    rebuildMiniSpecimen(initState.selectedSampleId, initState.selectedPrototypeId);

    stage.track(() => {
      if (miniSpecimen) {
        sampleMount.remove(miniSpecimen.group);
        miniSpecimen.dispose();
        miniSpecimen = null;
      }
    });

    stage.addInteractive(coreGroup, {
      id: 'renolit-core',
      cursor: 'pointer',
      onClick: () => {
        applyFilterToStore(store, 'both');
      }
    });

    // 3. Flanking Sculptural Skill Anchors: Left = DT · 10 (Copper), Right = Inno · 11 (Petrol)
    const dtTower = stage.track(
      materials.createSculpturalNode({
        radius: 0.24,
        height: 0.24,
        tone: 'dt',
        label: '10'
      })
    );
    dtTower.group.position.set(-3.12, 0.12, 0);
    root.add(dtTower.group);

    const innoTower = stage.track(
      materials.createSculpturalNode({
        radius: 0.24,
        height: 0.24,
        tone: 'inno',
        label: '11'
      })
    );
    innoTower.group.position.set(3.12, 0.12, 0);
    root.add(innoTower.group);

    let hoveredTower = null;
    stage.addInteractive(dtTower.group, {
      id: 'filter-dt',
      cursor: 'pointer',
      onHover: (isHov) => {
        hoveredTower = isHov ? 'dt' : hoveredTower === 'dt' ? null : hoveredTower;
      },
      onClick: () => {
        const cur = store.get().s09Filter;
        applyFilterToStore(store, cur === 'dt' ? 'both' : 'dt');
      }
    });

    stage.addInteractive(innoTower.group, {
      id: 'filter-inno',
      cursor: 'pointer',
      onHover: (isHov) => {
        hoveredTower = isHov ? 'inno' : hoveredTower === 'inno' ? null : hoveredTower;
      },
      onClick: () => {
        const cur = store.get().s09Filter;
        applyFilterToStore(store, cur === 'inno' ? 'both' : 'inno');
      }
    });

    // 4. Two Master Shimmering Skill Collector Bridges + Perimeter Bridges (THREE.TubeGeometry)
    // Routed low & flush through the open central corridor and outer rim so ZERO labels are crossed
    const dtCoreBridge = createArcTube(
      stage,
      [
        new THREE.Vector3(-3.04, 0.06, 0),
        new THREE.Vector3(-2.35, 0.03, 0),
        new THREE.Vector3(-1.42, 0.03, 0),
        new THREE.Vector3(-0.80, 0.06, 0)
      ],
      0.019,
      COLOR_DT,
      0.85
    );
    root.add(dtCoreBridge.mesh);

    const dtPerimeterArc = createArcTube(
      stage,
      [
        new THREE.Vector3(-3.12, 0.07, -0.14),
        new THREE.Vector3(-2.98, 0.04, -0.94),
        new THREE.Vector3(-2.62, 0.035, -1.58),
        new THREE.Vector3(-1.86, 0.035, -1.66),
        new THREE.Vector3(0.0, 0.04, -1.68),
        new THREE.Vector3(1.86, 0.035, -1.66),
        new THREE.Vector3(2.38, 0.035, -1.54)
      ],
      0.014,
      COLOR_DT,
      0.66
    );
    root.add(dtPerimeterArc.mesh);

    const innoCoreBridge = createArcTube(
      stage,
      [
        new THREE.Vector3(3.04, 0.06, 0),
        new THREE.Vector3(2.35, 0.03, 0),
        new THREE.Vector3(1.42, 0.03, 0),
        new THREE.Vector3(0.80, 0.06, 0)
      ],
      0.019,
      COLOR_INNO,
      0.85
    );
    root.add(innoCoreBridge.mesh);

    const innoPerimeterArc = createArcTube(
      stage,
      [
        new THREE.Vector3(3.12, 0.07, 0.14),
        new THREE.Vector3(2.98, 0.04, 0.94),
        new THREE.Vector3(2.62, 0.035, 1.58),
        new THREE.Vector3(1.70, 0.035, 1.66),
        new THREE.Vector3(0.0, 0.035, 1.68),
        new THREE.Vector3(-1.70, 0.035, 1.66),
        new THREE.Vector3(-1.92, 0.035, 1.56)
      ],
      0.014,
      COLOR_INNO,
      0.66
    );
    root.add(innoPerimeterArc.mesh);

    // 5. All 10 Precision Architectural Competency Stones + Individual Radial Spokes
    const stoneEntries = new Map();
    let hoveredFieldId = null;

    for (const field of RENOLIT_COMPETENCY_MODEL.fields) {
      const cfg = FIELD_LAYOUT[field.id];
      const isLead = Boolean(field.highlightedInSource);
      const stoneGroup = new THREE.Group();
      stoneGroup.name = `stone-${field.id}`;
      stoneGroup.position.set(cfg.x, 0.10, cfg.z);
      root.add(stoneGroup);

      // Stone plinth shadow-pad / luminous focus halo on table underneath the stone
      const haloGeom = stage.track(new RoundedBoxGeometry(cfg.w + 0.08, 0.018, cfg.d + 0.08, 2, 0.008));
      const haloColor = field.primarySkill === 'dt' ? COLOR_DT : COLOR_INNO;
      const haloMat = stage.track(
        new THREE.MeshStandardMaterial({
          color: haloColor,
          emissive: haloColor,
          emissiveIntensity: 0.45,
          roughness: 0.38,
          metalness: 0.2,
          transparent: true,
          opacity: 0
        })
      );
      const haloMesh = new THREE.Mesh(haloGeom, haloMat);
      haloMesh.position.set(cfg.x, 0.01, cfg.z);
      root.add(haloMesh);

      // Tilted inner reading slab so all 10 top labels face the camera cleanly
      const slabPivot = new THREE.Group();
      slabPivot.rotation.x = 0.26;
      stoneGroup.add(slabPivot);

      const stoneH = isLead ? 0.17 : 0.14;
      const bodyGeom = stage.track(new RoundedBoxGeometry(cfg.w, stoneH, cfg.d, 3, 0.022));
      const bodyMat = stage.track(
        new THREE.MeshStandardMaterial({
          color: isLead ? COLOR_LEAD_DARK : COLOR_STONE_BODY,
          roughness: isLead ? 0.44 : 0.72,
          metalness: isLead ? 0.18 : 0.05
        })
      );
      const bodyMesh = new THREE.Mesh(bodyGeom, bodyMat);
      bodyMesh.castShadow = true;
      bodyMesh.receiveShadow = true;
      slabPivot.add(bodyMesh);

      // Crisp high-DPI engraved Canvas top face
      const topTex = stage.track(createCompetencyTopTexture(field, cfg));
      const topGeom = stage.track(new THREE.PlaneGeometry(cfg.w - 0.045, cfg.d - 0.045));
      const topMat = stage.track(
        new THREE.MeshStandardMaterial({
          map: topTex,
          color: COLOR_BRIGHT,
          emissive: isLead ? COLOR_INNO : 0x000000,
          emissiveIntensity: 0,
          roughness: 0.76,
          metalness: 0.03
        })
      );
      const topMesh = new THREE.Mesh(topGeom, topMat);
      topMesh.rotation.x = -Math.PI * 0.5;
      topMesh.position.y = stoneH * 0.5 + 0.002;
      topMesh.receiveShadow = true;
      slabPivot.add(topMesh);

      // Fine colored front accent trim bar along lower edge of the stone
      const trimGeom = stage.track(new RoundedBoxGeometry(cfg.w * 0.88, 0.024, 0.024, 2, 0.006));
      const trimMat = stage.track(
        new THREE.MeshStandardMaterial({
          color: isLead ? COLOR_BRASS : haloColor,
          emissive: isLead ? COLOR_INNO : haloColor,
          emissiveIntensity: 0.12,
          roughness: 0.34,
          metalness: 0.42
        })
      );
      const trimMesh = new THREE.Mesh(trimGeom, trimMat);
      trimMesh.position.set(0, -stoneH * 0.25, cfg.d * 0.5 + 0.004);
      slabPivot.add(trimMesh);

      // Radial architectural connecting conduit terminating cleanly at each stone's INNER edge
      // (stays flush along limestone surface so ZERO tubes cross any stone's reading deck!)
      const isCenterCol = Math.abs(cfg.x) < 0.2;
      let endX = cfg.x;
      let endZ = cfg.z;
      if (isCenterCol) {
        endZ = cfg.z - Math.sign(cfg.z) * (cfg.d * 0.52);
      } else {
        endX = cfg.x - Math.sign(cfg.x) * (cfg.w * 0.51);
      }

      const angle = Math.atan2(endZ, endX);
      const startX = Math.cos(angle) * 0.78;
      const startZ = Math.sin(angle) * 0.52;
      const midX = (startX + endX) * 0.5;
      const midZ = (startZ + endZ) * 0.5;

      const spoke = createArcTube(
        stage,
        [
          new THREE.Vector3(startX, 0.055, startZ),
          new THREE.Vector3(midX, 0.032, midZ),
          new THREE.Vector3(endX, 0.045, endZ)
        ],
        0.013,
        haloColor,
        0.58
      );
      root.add(spoke.mesh);

      const entry = {
        field,
        cfg,
        isLead,
        group: stoneGroup,
        slabPivot,
        bodyMat,
        topMat,
        trimMat,
        haloMat,
        spoke,
        curY: 0.10,
        curScale: 1.0,
        curTilt: 0.26,
        curHaloOpacity: 0,
        curSpokeOpacity: 0.58,
        curTint: new THREE.Color(COLOR_BRIGHT),
        targetTint: new THREE.Color(COLOR_BRIGHT),
        targetSpokeColor: new THREE.Color(haloColor)
      };

      stoneEntries.set(field.id, entry);

      stage.addInteractive(stoneGroup, {
        id: `comp-${field.id}`,
        cursor: 'pointer',
        onHover: (isHov) => {
          hoveredFieldId = isHov ? field.id : hoveredFieldId === field.id ? null : hoveredFieldId;
        },
        onClick: () => {
          store.set({ s09SelectedComp: field.id });
        }
      });
    }

    // 6. Luminous Traveling Pulse Bead (glides along the currently selected stone's spoke)
    const pulseGeom = stage.track(new THREE.SphereGeometry(0.036, 16, 16));
    const pulseMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0xfff8ee,
        emissive: COLOR_DT,
        emissiveIntensity: 1.15,
        roughness: 0.2,
        metalness: 0.1
      })
    );
    const pulseMesh = new THREE.Mesh(pulseGeom, pulseMat);
    root.add(pulseMesh);

    const unsubStore = store.subscribe((nextState, keys) => {
      if (keys.includes('selectedSampleId') || keys.includes('selectedPrototypeId')) {
        rebuildMiniSpecimen(nextState.selectedSampleId, nextState.selectedPrototypeId);
      }
    });

    // Reusable temp colors to avoid per-frame allocations
    const tmpLeadBodyActive = new THREE.Color(COLOR_LEAD_DARK);
    const tmpLeadBodyDim = new THREE.Color(0x28353b);
    const tmpStoneBodyActive = new THREE.Color(COLOR_STONE_BODY);
    const tmpStoneBodyDim = new THREE.Color(0xd2ccc2);
    const tmpBright = new THREE.Color(COLOR_BRIGHT);
    const tmpDim = new THREE.Color(COLOR_DIM_TINT);
    const tmpLeadDim = new THREE.Color(0xa6afb4);
    const tmpColorDt = new THREE.Color(COLOR_DT);
    const tmpColorInno = new THREE.Color(COLOR_INNO);

    let dtTowerY = 0.12;
    let innoTowerY = 0.12;

    stage.onFrame((elapsed, dt, { reducedMotion, state }) => {
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.5);
      const filter = state.s09Filter || 'both';
      const selectedId = state.s09SelectedComp || 'kundenorientierung';

      // Subtle breathing of the central miniature EXOFOL swatch
      if (miniSpecimen) {
        const idleY = reducedMotion ? 0 : Math.sin(elapsed * 1.45) * 0.012;
        const idleRotY = reducedMotion ? 0.06 : Math.sin(elapsed * 0.65) * 0.15;
        sampleMount.position.y = 0.34 + idleY;
        miniSpecimen.group.rotation.y = idleRotY;
      }

      // Flanking DT & Inno tower elevation + bridge emphasis
      const dtActive = filter === 'both' || filter === 'dt';
      const innoActive = filter === 'both' || filter === 'inno';

      const targetDtY = (filter === 'dt' ? 0.28 : dtActive ? 0.16 : 0.07) + (hoveredTower === 'dt' ? 0.05 : 0);
      const targetInnoY =
        (filter === 'inno' ? 0.28 : innoActive ? 0.16 : 0.07) + (hoveredTower === 'inno' ? 0.05 : 0);

      dtTowerY += (targetDtY - dtTowerY) * k;
      innoTowerY += (targetInnoY - innoTowerY) * k;
      dtTower.group.position.y = dtTowerY;
      innoTower.group.position.y = innoTowerY;

      const targetDtBridgeOp = filter === 'dt' ? 0.96 : filter === 'both' ? 0.72 : 0.14;
      const targetInnoBridgeOp = filter === 'inno' ? 0.96 : filter === 'both' ? 0.72 : 0.14;

      dtCoreBridge.mat.opacity += (targetDtBridgeOp - dtCoreBridge.mat.opacity) * k;
      dtPerimeterArc.mat.opacity += (targetDtBridgeOp * 0.88 - dtPerimeterArc.mat.opacity) * k;
      dtCoreBridge.mat.emissiveIntensity = filter === 'dt' ? 0.65 : dtActive ? 0.26 : 0.04;
      dtPerimeterArc.mat.emissiveIntensity = filter === 'dt' ? 0.58 : dtActive ? 0.22 : 0.04;

      innoCoreBridge.mat.opacity += (targetInnoBridgeOp - innoCoreBridge.mat.opacity) * k;
      innoPerimeterArc.mat.opacity += (targetInnoBridgeOp * 0.88 - innoPerimeterArc.mat.opacity) * k;
      innoCoreBridge.mat.emissiveIntensity = filter === 'inno' ? 0.65 : innoActive ? 0.26 : 0.04;
      innoPerimeterArc.mat.emissiveIntensity = filter === 'inno' ? 0.58 : innoActive ? 0.22 : 0.04;

      // Animate all 10 competency stones & radial spokes
      let activePulseEntry = null;
      let idx = 0;

      for (const entry of stoneEntries.values()) {
        idx += 1;
        const isSelected = entry.field.id === selectedId;
        const isHovered = entry.field.id === hoveredFieldId;
        const match = getFieldMatchStrength(entry.field, filter);

        let targetY = 0.10;
        if (filter === 'both') {
          targetY = entry.isLead ? 0.14 : 0.10;
        } else if (match === 'primary') {
          targetY = 0.22;
        } else if (match === 'secondary') {
          targetY = 0.12;
        } else {
          targetY = 0.06;
        }

        if (isSelected) {
          targetY = Math.max(targetY + 0.06, 0.27);
        } else if (isHovered) {
          targetY += 0.04;
        }

        const floatOffset =
          !reducedMotion && (isSelected || match === 'primary')
            ? Math.sin(elapsed * 1.9 + idx * 0.7) * (isSelected ? 0.012 : 0.006)
            : 0;

        entry.curY += (targetY + floatOffset - entry.curY) * k;
        entry.group.position.y = entry.curY;

        const targetScale = isSelected ? 1.055 : isHovered ? 1.025 : match === 'dim' ? 0.965 : 1.0;
        entry.curScale += (targetScale - entry.curScale) * k;
        entry.group.scale.setScalar(entry.curScale);

        const targetTilt = isSelected ? 0.31 : isHovered ? 0.28 : 0.23;
        entry.curTilt += (targetTilt - entry.curTilt) * k;
        entry.slabPivot.rotation.x = entry.curTilt;

        // Top texture crisp brightness vs subtle dimmed stone tone
        const isLit = isSelected || isHovered || match === 'primary' || filter === 'both';
        entry.targetTint.copy(
          isLit ? tmpBright : entry.isLead ? tmpLeadDim : match === 'secondary' ? tmpBright : tmpDim
        );
        entry.curTint.lerp(entry.targetTint, k);
        entry.topMat.color.copy(entry.curTint);
        entry.topMat.emissiveIntensity = isSelected ? 0.08 : 0;

        entry.bodyMat.color.lerp(
          entry.isLead
            ? isLit
              ? tmpLeadBodyActive
              : tmpLeadBodyDim
            : isLit
              ? tmpStoneBodyActive
              : tmpStoneBodyDim,
          k
        );

        // Under-stone focus halo
        const targetHalo = isSelected ? 0.78 : isHovered ? 0.48 : match === 'primary' && filter !== 'both' ? 0.30 : 0;
        entry.curHaloOpacity += (targetHalo - entry.curHaloOpacity) * k;
        entry.haloMat.opacity = entry.curHaloOpacity;

        const activeHex = getFieldActiveColorHex(entry.field, filter);
        entry.targetSpokeColor.setHex(activeHex);
        entry.haloMat.color.lerp(entry.targetSpokeColor, k);
        entry.haloMat.emissive.lerp(entry.targetSpokeColor, k);
        entry.spoke.mat.color.lerp(entry.targetSpokeColor, k);
        entry.spoke.mat.emissive.lerp(entry.targetSpokeColor, k);

        const targetSpokeOp = isSelected
          ? 0.96
          : match === 'primary'
            ? filter === 'both'
              ? 0.56
              : 0.86
            : match === 'secondary'
              ? 0.32
              : 0.09;
        entry.curSpokeOpacity += (targetSpokeOp - entry.curSpokeOpacity) * k;
        entry.spoke.mat.opacity = entry.curSpokeOpacity;
        entry.spoke.mat.emissiveIntensity = isSelected ? 0.72 : match === 'primary' && filter !== 'both' ? 0.45 : 0.14;

        entry.trimMat.emissiveIntensity = isSelected ? 0.55 : isHovered ? 0.3 : 0.08;

        if (isSelected) {
          activePulseEntry = entry;
        }
      }

      // Glide luminous pulse bead along selected competency spoke
      if (activePulseEntry) {
        pulseMesh.visible = true;
        const u = reducedMotion ? 0.65 : (elapsed * 0.58) % 1;
        const pt = activePulseEntry.spoke.curve.getPointAt(u);
        pulseMesh.position.copy(pt);
        const beadColor = activePulseEntry.field.primarySkill === 'dt' ? tmpColorDt : tmpColorInno;
        pulseMat.emissive.copy(beadColor);
      } else {
        pulseMesh.visible = false;
      }
    });

    return () => {
      unsubStore();
    };
  },

  mountUI(overlay, ctx) {
    const { el, store } = ctx;
    const removeStyles = ensureScopedStyles();

    // Top Header Band: Kicker + Title left, Filter Pills right (~10 visible words total)
    const filterDefs = [
      { id: 'both', label: 'Beide' },
      { id: 'dt', label: 'DT · 10' },
      { id: 'inno', label: 'Inno · 11' }
    ];

    const filterBtns = new Map();
    const filterStrip = el(
      'div',
      {
        class: 'choice-strip s09-filter-strip',
        role: 'group',
        'aria-label': 'Kompetenz-Filter wählen'
      },
      filterDefs.map((f) => {
        const btn = el(
          'button',
          {
            type: 'button',
            class: 'pill-control pill-control--sm s09-filter-btn',
            dataset: { filter: f.id },
            onClick: () => applyFilterToStore(store, f.id)
          },
          f.label
        );
        filterBtns.set(f.id, btn);
        return btn;
      })
    );

    const header = el(
      'header',
      { class: 'slide-head s09-header' },
      el(
        'div',
        { class: 's09-title-group' },
        el('p', { class: 'slide-kicker' }, 'Transfer · Eigene Zuordnung'),
        el('h1', { class: 'slide-title' }, 'Im RENOLIT-Modell.')
      ),
      filterStrip
    );

    // Bottom Dock: Single crisp focus readout + ← / → stepper + 3 core quick-anchors
    const focusNameEl = el('span', { class: 's09-focus-name' });
    const focusSkillEl = el('span', { class: 's09-focus-skill' });
    const focusActionEl = el('span', { class: 's09-focus-action' });

    const focusBar = el(
      'div',
      {
        class: 's09-focus-bar',
        role: 'status',
        'aria-live': 'polite'
      },
      focusNameEl,
      focusSkillEl,
      el('span', { class: 's09-focus-sep', 'aria-hidden': 'true' }, '·'),
      focusActionEl
    );

    const stepField = (dir) => {
      const curId = store.get().s09SelectedComp || FIELD_ORDER[0];
      const curIdx = Math.max(0, FIELD_ORDER.indexOf(curId));
      const nextIdx = (curIdx + dir + FIELD_ORDER.length) % FIELD_ORDER.length;
      store.set({ s09SelectedComp: FIELD_ORDER[nextIdx] });
    };

    const prevBtn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--sm s09-step-btn',
        'aria-label': 'Vorheriges der 10 Kompetenzfelder',
        title: 'Vorheriges Kompetenzfeld (10 Felder)',
        onClick: () => stepField(-1)
      },
      '←'
    );

    const nextBtn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--sm s09-step-btn',
        'aria-label': 'Nächstes der 10 Kompetenzfelder',
        title: 'Nächstes Kompetenzfeld (10 Felder)',
        onClick: () => stepField(1)
      },
      '→'
    );

    const anchorBtns = new Map();
    const anchorEls = QUICK_ANCHORS.map((item) => {
      const f = getCompetencyById(item.id);
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'pill-control pill-control--sm s09-anchor-btn',
          dataset: { comp: item.id, primary: f.primarySkill },
          title: f.name,
          onClick: () => store.set({ s09SelectedComp: item.id })
        },
        item.label
      );
      anchorBtns.set(item.id, btn);
      return btn;
    });

    const navRow = el(
      'div',
      { class: 's09-nav-row', role: 'group', 'aria-label': 'Kompetenzfeld auswählen' },
      prevBtn,
      ...anchorEls,
      nextBtn
    );

    const dock = el('div', { class: 'slide-dock s09-dock' }, focusBar, navRow);

    overlay.appendChild(header);
    overlay.appendChild(dock);

    function sync(state) {
      const filter = state.s09Filter || 'both';
      const field = getCompetencyById(state.s09SelectedComp);
      const cfg = FIELD_LAYOUT[field.id] || FIELD_LAYOUT.kundenorientierung;

      // Sync filter buttons
      for (const [fid, btn] of filterBtns.entries()) {
        const active = fid === filter;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }

      // Sync quick-anchor buttons
      for (const [cid, btn] of anchorBtns.entries()) {
        const active = cid === field.id;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }

      // Sync crisp 1-line focus readout (full official name in title/aria-label, concise on stage)
      const displayName = field.id === 'kundenorientierung' ? 'Kundenorientierung' : field.name;
      focusNameEl.textContent = displayName;
      focusNameEl.title = field.name;

      const isDt = field.primarySkill === 'dt';
      focusSkillEl.className = `s09-focus-skill s09-focus-skill--${isDt ? 'dt' : 'inno'}`;
      focusSkillEl.innerHTML = '';
      focusSkillEl.appendChild(document.createTextNode(isDt ? 'DT 10' : 'Inno 11'));
      if (field.didacticSkillLink === 'both') {
        focusSkillEl.appendChild(
          el('span', {
            class: 's09-dual-dot',
            'aria-hidden': 'true',
            style: { background: isDt ? 'var(--skill-inno)' : 'var(--skill-dt)' }
          })
        );
      }

      focusActionEl.textContent = cfg.shortAction;
      focusBar.dataset.lead = field.highlightedInSource ? 'true' : 'false';
      focusBar.setAttribute(
        'aria-label',
        `${field.name} (${isDt ? 'Design Thinking Profil 10' : 'Innovation Profil 11'}): ${field.caseAction}`
      );
    }

    sync(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('s09Filter') || keys.includes('s09SelectedComp')) {
        sync(state);
      }
    });

    return () => {
      unsub();
      removeStyles();
    };
  },

  renderFallback2D(container, ctx) {
    const { store } = ctx;
    const SVG_NS = 'http://www.w3.org/2000/svg';

    function svgEl(tag, attrs = {}, ...children) {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
      for (const c of children.flat()) {
        if (c === undefined || c === null) continue;
        if (typeof c === 'string' || typeof c === 'number') {
          node.appendChild(document.createTextNode(String(c)));
        } else {
          node.appendChild(c);
        }
      }
      return node;
    }

    const wrap = document.createElement('div');
    wrap.className = 'fallback-scene';
    wrap.dataset.slide = 's09';

    const svg = svgEl('svg', {
      viewBox: '0 0 960 468',
      role: 'img',
      'aria-label': 'RENOLIT Competency Model mit 10 Kompetenzfeldern und eigener didaktischer Zuordnung zu Profil 10 und 11'
    });

    // Architectural limestone tray backdrop
    svg.appendChild(
      svgEl('rect', {
        x: 12,
        y: 12,
        width: 936,
        height: 444,
        rx: 22,
        fill: '#eae4d8',
        stroke: 'rgba(26,30,36,0.14)',
        'stroke-width': 1.5
      })
    );

    // Subtle oval wreath inlay matching 3D pedestal
    svg.appendChild(
      svgEl('ellipse', {
        cx: 480,
        cy: 234,
        rx: 392,
        ry: 196,
        fill: 'none',
        stroke: 'rgba(184,155,114,0.42)',
        'stroke-width': 1.4,
        'stroke-dasharray': '5 6'
      })
    );

    const linksLayer = svgEl('g', { class: 's09-svg-links' });
    const nodesLayer = svgEl('g', { class: 's09-svg-nodes' });
    svg.appendChild(linksLayer);
    svg.appendChild(nodesLayer);

    // Master collector bridges from DT-10 left & Inno-11 right cleanly through middle corridor
    const dtMasterPath = svgEl('path', {
      d: 'M 72 234 L 370 234',
      fill: 'none',
      stroke: '#d64527',
      'stroke-width': 4,
      'stroke-linecap': 'round'
    });
    const innoMasterPath = svgEl('path', {
      d: 'M 888 234 L 590 234',
      fill: 'none',
      stroke: '#145c6b',
      'stroke-width': 4,
      'stroke-linecap': 'round'
    });
    linksLayer.appendChild(dtMasterPath);
    linksLayer.appendChild(innoMasterPath);

    // Outer DT & Inno perimeter bridges hugging top & bottom tray rims
    const dtOuterArc = svgEl('path', {
      d: 'M 46 208 C 46 28, 175 22, 480 22 C 700 22, 745 30, 758 49',
      fill: 'none',
      stroke: '#d64527',
      'stroke-width': 2.2,
      'stroke-dasharray': '6 5'
    });
    const innoOuterArc = svgEl('path', {
      d: 'M 914 260 C 914 440, 785 446, 480 446 C 260 446, 215 438, 202 419',
      fill: 'none',
      stroke: '#145c6b',
      'stroke-width': 2.2,
      'stroke-dasharray': '6 5'
    });
    linksLayer.appendChild(dtOuterArc);
    linksLayer.appendChild(innoOuterArc);

    // Spoke paths & node refs
    const spokePaths = new Map();
    const nodeRefs = new Map();

    for (const field of RENOLIT_COMPETENCY_MODEL.fields) {
      const cfg = FIELD_LAYOUT[field.id];
      const cx = cfg.svgX;
      const cy = cfg.svgY;
      const midX = (480 + cx) * 0.5;
      const midY = (234 + cy) * 0.5;
      const path = svgEl('path', {
        d: `M 480 234 Q ${midX.toFixed(1)} ${(midY - 10).toFixed(1)} ${cx} ${cy}`,
        fill: 'none',
        stroke: field.primarySkill === 'dt' ? '#d64527' : '#145c6b',
        'stroke-width': 2.2,
        'stroke-linecap': 'round'
      });
      linksLayer.appendChild(path);
      spokePaths.set(field.id, path);
    }

    // Central Oval Core ("RENOLIT Competency Model" + mini RAL 7016 swatch)
    const coreG = svgEl('g', {
      class: 's09-svg-node',
      tabindex: '0',
      role: 'button',
      'aria-label': 'RENOLIT Competency Model — Filter zurücksetzen auf Beide'
    });
    coreG.appendChild(
      svgEl('ellipse', {
        cx: 480,
        cy: 234,
        rx: 110,
        ry: 66,
        fill: '#1e2e36',
        stroke: '#c8aa7e',
        'stroke-width': 2.5
      })
    );
    // Tiny RAL 7016 foil card icon at center top
    coreG.appendChild(
      svgEl('rect', {
        x: 465,
        y: 181,
        width: 30,
        height: 38,
        rx: 4,
        fill: '#2f353b',
        stroke: '#c8aa7e',
        'stroke-width': 1.4
      })
    );
    coreG.appendChild(
      svgEl(
        'text',
        {
          x: 480,
          y: 243,
          'text-anchor': 'middle',
          fill: '#f4f1eb',
          'font-family': 'Helvetica Neue, Arial, sans-serif',
          'font-size': 15,
          'font-weight': 700
        },
        'RENOLIT'
      )
    );
    coreG.appendChild(
      svgEl(
        'text',
        {
          x: 480,
          y: 262,
          'text-anchor': 'middle',
          fill: '#f4f1eb',
          'font-family': 'Helvetica Neue, Arial, sans-serif',
          'font-size': 13.5,
          'font-weight': 600
        },
        'Competency Model'
      )
    );
    coreG.appendChild(
      svgEl(
        'text',
        {
          x: 480,
          y: 280,
          'text-anchor': 'middle',
          fill: '#c8aa7e',
          'font-family': 'SF Mono, Menlo, monospace',
          'font-size': 9.2,
          'font-weight': 600
        },
        '10 FELDER · S. 49/51'
      )
    );
    coreG.addEventListener('click', () => applyFilterToStore(store, 'both'));
    coreG.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        applyFilterToStore(store, 'both');
      }
    });
    nodesLayer.appendChild(coreG);

    // Left DT · 10 & Right Inno · 11 Interactive Anchor Tokens
    function buildSkillAnchor(cx, labelTop, labelNum, fill, filterId) {
      const g = svgEl('g', {
        class: 's09-svg-node',
        tabindex: '0',
        role: 'button',
        'aria-label': `Filter umschalten: ${labelTop} Profil ${labelNum}`
      });
      const ring = svgEl('circle', {
        cx,
        cy: 234,
        r: 26,
        fill,
        stroke: '#f4f1eb',
        'stroke-width': 2.5
      });
      g.appendChild(ring);
      g.appendChild(
        svgEl(
          'text',
          {
            x: cx,
            y: 229,
            'text-anchor': 'middle',
            fill: '#faf8f3',
            'font-family': 'SF Mono, Menlo, monospace',
            'font-size': 9.5,
            'font-weight': 700
          },
          labelTop
        )
      );
      g.appendChild(
        svgEl(
          'text',
          {
            x: cx,
            y: 246,
            'text-anchor': 'middle',
            fill: '#faf8f3',
            'font-family': 'SF Mono, Menlo, monospace',
            'font-size': 15,
            'font-weight': 700
          },
          labelNum
        )
      );
      const toggle = () => {
        const cur = store.get().s09Filter;
        applyFilterToStore(store, cur === filterId ? 'both' : filterId);
      };
      g.addEventListener('click', toggle);
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          toggle();
        }
      });
      nodesLayer.appendChild(g);
      return { g, ring };
    }

    const dtAnchor = buildSkillAnchor(46, 'DT', '10', '#d64527', 'dt');
    const innoAnchor = buildSkillAnchor(914, 'INNO', '11', '#145c6b', 'inno');

    // All 10 Competency Cards in Exact 4-2-4 Constellation
    for (const field of RENOLIT_COMPETENCY_MODEL.fields) {
      const cfg = FIELD_LAYOUT[field.id];
      const isLead = Boolean(field.highlightedInSource);
      const isDtPrimary = field.primarySkill === 'dt';
      const isDual = field.didacticSkillLink === 'both';

      const cardW = Math.abs(cfg.x) < 0.2 ? 212 : 194;
      const cardH = Math.abs(cfg.x) < 0.2 ? 60 : 58;
      const rx = cfg.svgX - cardW * 0.5;
      const ry = cfg.svgY - cardH * 0.5;

      const g = svgEl('g', {
        class: 's09-svg-node',
        tabindex: '0',
        role: 'button',
        'aria-label': `${field.name} auswählen`
      });

      const rect = svgEl('rect', {
        x: rx,
        y: ry,
        width: cardW,
        height: cardH,
        rx: 10,
        fill: isLead ? '#1d3640' : '#faf8f3',
        stroke: isLead ? '#c8aa7e' : 'rgba(26,30,36,0.18)',
        'stroke-width': isLead ? 2 : 1.4
      });
      g.appendChild(rect);

      // Top accent strip
      if (isDual) {
        g.appendChild(
          svgEl('rect', {
            x: rx + 2,
            y: ry + 1.5,
            width: (cardW - 4) * 0.66,
            height: 5,
            rx: 2,
            fill: isDtPrimary ? '#d64527' : '#145c6b'
          })
        );
        g.appendChild(
          svgEl('rect', {
            x: rx + 2 + (cardW - 4) * 0.66,
            y: ry + 1.5,
            width: (cardW - 4) * 0.34,
            height: 5,
            rx: 2,
            fill: isDtPrimary ? '#145c6b' : '#d64527'
          })
        );
      } else {
        g.appendChild(
          svgEl('rect', {
            x: rx + 2,
            y: ry + 1.5,
            width: cardW - 4,
            height: 5,
            rx: 2,
            fill: isDtPrimary ? '#d64527' : '#145c6b'
          })
        );
      }

      // Exact German label lines
      const lines = cfg.lines;
      const baseTextY = lines.length === 1 ? cfg.svgY + 5 : cfg.svgY - 3;
      lines.forEach((line, idx) => {
        g.appendChild(
          svgEl(
            'text',
            {
              x: cfg.svgX,
              y: baseTextY + idx * 17,
              'text-anchor': 'middle',
              fill: isLead ? '#f6f3ec' : '#1a1e24',
              'font-family': 'Helvetica Neue, Arial, sans-serif',
              'font-size': lines.length === 1 ? 14.5 : 13.2,
              'font-weight': 700
            },
            line
          )
        );
      });

      const selectThis = () => store.set({ s09SelectedComp: field.id });
      g.addEventListener('click', selectThis);
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectThis();
        }
      });

      nodesLayer.appendChild(g);
      nodeRefs.set(field.id, { g, rect, field, isLead });
    }

    wrap.appendChild(svg);
    container.appendChild(wrap);

    function sync2D(state) {
      const filter = state.s09Filter || 'both';
      const selectedId = state.s09SelectedComp || 'kundenorientierung';

      dtAnchor.g.style.opacity = filter === 'inno' ? '0.4' : '1';
      innoAnchor.g.style.opacity = filter === 'dt' ? '0.4' : '1';
      dtMasterPath.setAttribute('opacity', filter === 'inno' ? '0.18' : filter === 'dt' ? '1' : '0.78');
      dtOuterArc.setAttribute('opacity', filter === 'inno' ? '0.12' : filter === 'dt' ? '0.88' : '0.52');
      innoMasterPath.setAttribute('opacity', filter === 'dt' ? '0.18' : filter === 'inno' ? '1' : '0.78');
      innoOuterArc.setAttribute('opacity', filter === 'dt' ? '0.12' : filter === 'inno' ? '0.88' : '0.52');

      for (const [id, ref] of nodeRefs.entries()) {
        const isSelected = id === selectedId;
        const match = getFieldMatchStrength(ref.field, filter);
        const cssCol = getFieldActiveCssColor(ref.field, filter);

        ref.g.style.opacity = isSelected ? '1' : match === 'primary' ? '1' : match === 'secondary' ? '0.78' : '0.38';
        ref.rect.setAttribute(
          'stroke',
          isSelected ? cssCol : ref.isLead ? '#c8aa7e' : 'rgba(26,30,36,0.2)'
        );
        ref.rect.setAttribute('stroke-width', isSelected ? '3.4' : ref.isLead ? '2' : '1.4');

        const spoke = spokePaths.get(id);
        if (spoke) {
          spoke.setAttribute('stroke', cssCol);
          spoke.setAttribute(
            'stroke-width',
            isSelected ? '3.6' : match === 'primary' && filter !== 'both' ? '2.8' : '1.8'
          );
          spoke.setAttribute(
            'opacity',
            isSelected ? '1' : match === 'primary' ? '0.82' : match === 'secondary' ? '0.42' : '0.15'
          );
        }
      }
    }

    sync2D(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('s09Filter') || keys.includes('s09SelectedComp')) {
        sync2D(state);
      }
    });

    return () => {
      unsub();
    };
  },

  notes: {
    epistemicNote:
      'Didaktisches Modell & eigene Zuordnung: Alle 10 Kompetenzfelder stammen exakt aus den BA3000-Kursfolien (S. 49 & 51). Die Verknüpfung zu Profil 10 (Design Thinking), Profil 11 (Innovation) und zum Übungsfall ist ausdrücklich unsere eigene didaktische Zuordnung als Diskussionsangebot — keine offizielle RENOLIT-Zuordnung.',
    keyMessage:
      'Design Thinking (Profil 10) und Innovationskompetenz (Profil 11) sind keine abstrakten Buzzwords, sondern übersetzen sich als konkretes Verhalten direkt in alle 10 Felder des RENOLIT Competency Models.',
    spokenPrompt: [
      'Jetzt schlagen wir die direkte Brücke in Ihre Welt: Hier sehen Sie alle zehn Felder des RENOLIT Competency Models aus unseren Kursfolien — im exakten Aufbau von Folie 49 und 51, mit unserem EXOFOL-Muster direkt im Zentrum.',
      'Wichtig vorab: Unsere Verknüpfung von Design Thinking (Profil 10 in Kupfer) und Innovation (Profil 11 in Petrol) ist ausdrücklich unsere eigene didaktische Zuordnung — also ein Diskussionsangebot an Sie als Praxis-Jury.',
      'Schauen wir zuerst durch die Brille Design Thinking (Filter DT · 10): Hier heben sich vor allem Interne & Externe Kundenorientierung, Kommunikatives Verhalten, Fachwissen und Selbstmanagement ab — im Fall heißt das: Kundensicht im echten Licht testen, Beobachtung von Annahme trennen und Prägungscodes ohne Fachjargon übersetzen.',
      'Schalten wir auf Innovation (Filter Inno · 11): Jetzt steigen Veränderungsbereitschaft, Ergebnisorientierung, Verantwortungsbewusstsein und — wie im Original bewusst hervorgehoben — die Führungskompetenz nach oben. Denn ein Pilot mit klarem Prüfkriterium gelingt nur, wenn Führung geschützten Experimentierraum und Fehlertoleranz im Sinne von „Fail Forward“ absichert.',
      'Kurzer Blick in die Runde: Würden Sie aus Ihrer RENOLIT-Praxis ein Feld ganz anders gewichten?'
    ],
    interactionCue:
      'Zuerst Gesamtansicht („Beide“) kurz wirken lassen, dann oben rechts gezielt „DT · 10“ und „Inno · 11“ umschalten — die zugeordneten 3D-Steine steigen sichtbar an und ihre Bögen leuchten auf. Danach 2–3 Kernsteine direkt in 3D anklicken (Kundenorientierung, Veränderungsbereitschaft, Ergebnisorientierung sowie das abgesetzte Feld Führungskompetenz) oder per ← / → durch alle 10 Felder schalten. Optional kurz das Streiflicht über das EXOFOL-Muster im Kern ziehen.',
    resolution:
      'Alle 10 exakten Felder von Kursfolie 49/51 im Überblick (4–2–4-Struktur): Links — (1) Interne & Externe Kundenorientierung [DT 10 + 11: Kundensicht bei wechselndem Licht testen], (2) Digitale Fähigkeiten [10 + 11: 3D-Studie gezielt nutzen & Grenzen gegenüber Originalmustern offen benennen], (3) Fachwissen [DT 10: Prägungscodes 1 167 00 / 8 083 00 / 8 097 00 verständlich übersetzen], (4) Veränderungsbereitschaft [Inno 11 + 10: Pilot wagen, bei Fehlschlag lernen]. Mitte — (5) Verantwortungsbewusstsein [Inno 11: klare Verantwortung für Pilot & Prüfkriterium], Kern „RENOLIT Competency Model“, (6) Führungskompetenz [im Original farblich abgesetzt; Inno 11: Ermöglicher für geschützten Experimentierraum, Fehlertoleranz & Innovationsökosystem]. Rechts — (7) Kommunikatives Verhalten [DT 10: Beobachtung sauber von Annahme trennen, offene HMW-Fragen], (8) Motivation & Entwicklung [10 + 11: Fehlgriffe im Retest als Lernschritt begreifen], (9) Ergebnisorientierung [Inno 11 + 10: vorab vereinbartes Prüfkriterium statt Bauchgefühl], (10) Selbstmanagement [DT 10: Iterationsschleifen und Zeitfenster strukturiert steuern].',
    timingAndHandoff:
      'Flexibler Richtwert: ca. 1–2 Min. (bei kurzem Nachfragen der Jury zur Zuordnung bis ca. 2,5 Min.). Sanfte Übergabe an Folie S10: „Nachdem wir beide Skills auf unser Übungsszenario und das RENOLIT-Modell bezogen haben, geben wir den letzten Impuls direkt an Sie in den Raum.“',
    factVsCase:
      'Belegte Basis: Exakte 10 Feldnamen und 4–2–4-Anordnung (inkl. abgesetzter Führungskompetenz) laut BA3000-Kursfolien S. 49 & 51; Definitionen der NextSkills-Profile #10 (Design-Thinking-Kompetenz, ohne Delphi-Wert laut Fußnote 4) und #11 (Innovationskompetenz, Delphi 4,3/5, SD 0,75). Eigene didaktische Zuordnung: Verknüpfung zwischen Profil 10/11 und den 10 Feldern. Fiktiver Übungsfall: Konkrete Handlungsbeispiele rund um das Muster-Szenario — keinerlei Behauptung realer interner Abläufe oder Probleme bei RENOLIT.',
    sourceIds: ['ba3000-s49', 'ba3000-s51', 'nextskills-10', 'nextskills-11']
  }
};
