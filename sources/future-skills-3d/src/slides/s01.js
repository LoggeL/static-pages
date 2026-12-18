/**
 * Folie S01 — „Welches Grau war’s?“ (Titelmotiv & Verortung Profil 10 / Profil 11)
 * BA3000 Future Skills & Tools (Hochschule Worms, Team-Pitch für die RENOLIT-Jury).
 *
 * 3D-Bühne: Gestaffelte fächerartige Makro-Inszenierung der drei realen RENOLIT EXOFOL PX
 * Anthrazitgrau-7016-Ausführungen (a: 1 167 00 Narbe, b: 8 083 00 Glatt, c: 8 097 00 Glatt 2)
 * auf dunklem Basalt-Mustertisch mit schräg angeschnittenem Fensterprofil-Querschnitt im
 * Hintergrund, ziehbarem Streiflicht und kupferrotem Kanten-Lichtfaden bei Klick-Fokus.
 */

import * as THREE from 'three';
import { RENOLIT_EXOFOL_FACTS, getSampleByKey } from '../data/verified-sources.js';
import { LIGHT_PRESETS, clamp } from '../state.js';

const HERO_KEYS = Object.freeze(['a', 'b', 'c']);
const STYLE_TAG_ID = 's01-scoped-styles';
const SVG_NS = 'http://www.w3.org/2000/svg';

// Slide-lokaler Fokus-Kanal zwischen 3D-Bühne, 2D-Fallback und UI (bleibt beim 3D↔2D-Wechsel synchron)
const s01FocusBus = {
  key: null,
  listeners: new Set(),
  set(nextKey) {
    const normalized = HERO_KEYS.includes(nextKey) ? nextKey : null;
    if (this.key === normalized) return;
    this.key = normalized;
    for (const fn of this.listeners) {
      try {
        fn(this.key);
      } catch (err) {
        console.error('[s01] focus listener error:', err);
      }
    }
  },
  toggle(key) {
    this.set(this.key === key ? null : key);
  },
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
};

function ensureScopedStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_TAG_ID)) return;

  const style = document.createElement('style');
  style.id = STYLE_TAG_ID;
  style.textContent = `
    .slide-overlay[data-slide="s01"] {
      grid-template-rows: auto 1fr auto;
      grid-template-columns: minmax(0, 1fr);
      align-items: start;
    }

    .slide-overlay[data-slide="s01"] .s01-focus-bar {
      grid-row: 1;
      justify-self: end;
      align-self: start;
      max-width: min(360px, 100%);
    }

    .slide-overlay[data-slide="s01"] .s01-focus-bar[hidden] {
      display: none;
    }

    .slide-overlay[data-slide="s01"] .s01-focus-hud {
      gap: 9px;
      padding: 7px 10px 7px 13px;
      border-color: rgba(214, 69, 39, 0.45);
      background: rgba(20, 24, 30, 0.86);
      font-family: var(--font-mono);
      font-size: clamp(0.72rem, 0.86vw, 0.8rem);
      font-weight: 600;
      letter-spacing: 0.03em;
      color: var(--studio-ink);
    }

    .slide-overlay[data-slide="s01"] .s01-focus-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--accent);
      box-shadow: 0 0 10px rgba(214, 69, 39, 0.7);
      flex-shrink: 0;
    }

    .slide-overlay[data-slide="s01"] .s01-focus-close {
      appearance: none;
      width: 24px;
      height: 24px;
      border-radius: 50%;
      border: 1px solid var(--studio-line);
      background: rgba(244, 241, 235, 0.06);
      color: var(--studio-ink-muted);
      font-size: 0.85rem;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: border-color 0.2s ease, color 0.2s ease;
    }

    .slide-overlay[data-slide="s01"] .s01-focus-close:hover {
      border-color: var(--accent);
      color: var(--studio-ink);
    }

    .slide-overlay[data-slide="s01"] .s01-hero {
      grid-row: 3;
      align-self: end;
      justify-self: start;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: clamp(10px, 1.7vh, 18px);
      max-width: min(560px, 92vw);
      text-shadow: 0 2px 24px rgba(8, 10, 14, 0.72);
    }

    .slide-overlay[data-slide="s01"] .s01-title {
      max-width: 11ch;
    }

    .slide-overlay[data-slide="s01"] .s01-skills {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 8px;
    }

    .slide-overlay[data-slide="s01"] .s01-skill-item {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 9px;
    }

    .slide-overlay[data-slide="s01"] .s01-skill-cue {
      font-size: clamp(0.84rem, 1.05vw, 0.98rem);
      font-weight: 500;
      letter-spacing: -0.005em;
      color: var(--studio-ink-muted);
    }

    .slide-overlay[data-slide="s01"] .s01-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin-top: 2px;
    }

    .slide-overlay[data-slide="s01"] .s01-transparency {
      margin: 0;
    }

    .slide-overlay[data-slide="s01"] .s01-badge {
      font-size: clamp(0.64rem, 0.76vw, 0.71rem);
      letter-spacing: 0.055em;
      color: var(--studio-ink-faint);
      background: rgba(18, 22, 28, 0.62);
      border-color: rgba(244, 241, 235, 0.12);
    }

    .s01-fallback {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      touch-action: none;
      cursor: grab;
      user-select: none;
    }

    .s01-fallback.is-dragging {
      cursor: grabbing;
    }

    .s01-fallback svg {
      width: 100%;
      height: 100%;
      max-width: min(1040px, 100%);
      max-height: 100%;
      display: block;
    }

    .s01-fallback .s01-svg-card {
      cursor: pointer;
      transition: transform 0.35s var(--ease-studio), filter 0.3s ease;
    }

    .s01-fallback .s01-svg-card:focus-visible {
      outline: none;
    }

    .s01-fallback .s01-svg-card:focus-visible .s01-svg-edge {
      opacity: 1 !important;
    }

    @media (max-width: 820px) {
      .slide-overlay[data-slide="s01"] .s01-hero {
        max-width: 100%;
        gap: 9px;
      }

      .slide-overlay[data-slide="s01"] .s01-title {
        max-width: 14ch;
      }

      .slide-overlay[data-slide="s01"] .s01-skills {
        gap: 6px;
      }

      .slide-overlay[data-slide="s01"] .s01-skill-cue {
        font-size: 0.82rem;
      }

      .s01-fallback {
        align-items: flex-start;
      }

      .s01-fallback svg {
        max-height: 54%;
      }
    }

    @media (max-width: 480px) {
      .slide-overlay[data-slide="s01"] .s01-badge {
        font-size: 0.61rem;
        padding: 3px 8px;
      }

      .slide-overlay[data-slide="s01"] .s01-focus-hud {
        font-size: 0.69rem;
        padding: 5px 8px 5px 10px;
      }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Erzeugt einen feinen kupferroten Lichtfaden entlang der oberen gewölbten Kante
 * und der Seitenkanten einer Musterkarte (exakt passend zur Parabel-Wölbung).
 */
function createCopperEdgeFilament(width, height, thickness, bend, copperHex) {
  const group = new THREE.Group();
  group.name = 'copper-edge-filament';
  const disposables = [];

  const mat = new THREE.MeshStandardMaterial({
    color: copperHex,
    emissive: copperHex,
    emissiveIntensity: 0.15,
    roughness: 0.24,
    metalness: 0.52,
    transparent: true,
    opacity: 0.12
  });
  disposables.push(mat);

  // Obere gebogene Kante (exakt auf Parabel-Scheitel der Musterkarte)
  const topPts = [];
  const segs = 24;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = (t - 0.5) * width;
    const normX = x / (width * 0.5);
    const zCurve = (1 - normX * normX) * bend + thickness * 0.5 + 0.008;
    topPts.push(new THREE.Vector3(x, height * 0.5 + 0.007, zCurve));
  }
  const topCurve = new THREE.CatmullRomCurve3(topPts);
  const topGeom = new THREE.TubeGeometry(topCurve, 28, 0.0085, 8, false);
  disposables.push(topGeom);
  group.add(new THREE.Mesh(topGeom, mat));

  // Untere dezente Gegenlinie
  const botPts = topPts.map((p) => new THREE.Vector3(p.x, -height * 0.5 - 0.007, p.z));
  const botCurve = new THREE.CatmullRomCurve3(botPts);
  const botGeom = new THREE.TubeGeometry(botCurve, 28, 0.0065, 8, false);
  disposables.push(botGeom);
  group.add(new THREE.Mesh(botGeom, mat));

  // Zwei vertikale Kanten-Lichtfäden links & rechts
  const sideGeom = new THREE.CylinderGeometry(0.0075, 0.0075, height + 0.012, 8);
  disposables.push(sideGeom);

  const leftEdge = new THREE.Mesh(sideGeom, mat);
  leftEdge.position.set(-width * 0.5 - 0.006, 0, thickness * 0.5 + 0.006);
  const rightEdge = new THREE.Mesh(sideGeom, mat);
  rightEdge.position.set(width * 0.5 + 0.006, 0, thickness * 0.5 + 0.006);
  group.add(leftEdge, rightEdge);

  return {
    group,
    material: mat,
    dispose() {
      for (const d of disposables) d.dispose();
    }
  };
}

function getResponsiveAssemblyPose(aspect) {
  const a = Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9;
  if (a >= 1.25) {
    return { x: 0.72, y: 0.06, scale: 1.0 };
  }
  if (a <= 0.85) {
    return { x: -0.18, y: 0.62, scale: 0.76 };
  }
  const t = (a - 0.85) / (1.25 - 0.85);
  return {
    x: -0.18 + (0.72 - -0.18) * t,
    y: 0.62 + (0.06 - 0.62) * t,
    scale: 0.76 + (1.0 - 0.76) * t
  };
}

function formatFocusLabel(key) {
  const sample = getSampleByKey(key);
  if (!sample) return '';
  if (key === 'a') return `7016 · ${sample.embossingCode} · Narbe`;
  if (key === 'b') return `7016 Glatt · ${sample.embossingCode}`;
  return `7016 Glatt 2 · ${sample.embossingCode}`;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  return node;
}

export default {
  id: 's01',
  navLabel: 'Welches Grau war’s?',
  theme: 'dark',
  layout: 'hero',
  epistemic: 'fall',
  skills: ['dt', 'inno'],
  lightDrag: true,
  defaultLightPreset: 'raking',
  camera: {
    pos: [-0.35, 0.82, 5.25],
    target: [-0.15, -0.02, 0],
    fov: 34
  },

  mount3D(stage, ctx) {
    const { materials } = ctx;
    const copperHex = materials.STUDIO_COLORS.copper;

    const heroAssembly = new THREE.Group();
    heroAssembly.name = 's01-hero-assembly';
    const initialPose = getResponsiveAssemblyPose(stage.camera?.aspect || 16 / 9);
    heroAssembly.position.set(initialPose.x, initialPose.y, 0);
    heroAssembly.scale.setScalar(initialPose.scale);
    stage.root.add(heroAssembly);

    // 1. Dunkler Basalt-Mustertisch mit kupferfarbener Einlegefuge
    const pedestal = stage.track(
      materials.createStudioPedestal({
        theme: 'dark',
        width: 11.4,
        depth: 6.2,
        thickness: 0.28,
        inlayLine: true
      })
    );
    pedestal.group.position.set(0, -1.06, -0.2);
    heroAssembly.add(pedestal.group);

    // 2. Architektonischer Fensterprofil-Querschnitt schräg angeschnitten im Hintergrund
    const windowProfile = stage.track(
      materials.createWindowProfileSection({
        variant: s01FocusBus.key || 'b',
        length: 2.08,
        scale: 1.08
      })
    );
    windowProfile.group.position.set(1.88, -0.62, -1.92);
    windowProfile.group.rotation.set(0.06, -0.64, 0.03);
    heroAssembly.add(windowProfile.group);

    // 3. Drei großformatige, sanft gewölbte EXOFOL-PX-7016-Musterkarten im Fächer
    const CARD_W = 1.22;
    const CARD_H = 1.78;
    const CARD_T = 0.068;
    const CARD_BEND = 0.16;

    const fanSpecs = [
      {
        key: 'a',
        plinthCode: '1 167 00',
        plinthSub: 'Narbe',
        plinthPos: [-0.86, -1.044, 0.56],
        plinthRotY: 0.16,
        phase: 0.0,
        rest: { pos: [-0.88, -0.02, -0.24], rot: [-0.04, 0.26, 0.065] },
        focus: { pos: [-0.84, 0.09, 0.44], rot: [-0.08, 0.11, 0.014] },
        recede: { pos: [-0.94, -0.06, -0.35], rot: [-0.04, 0.29, 0.075] }
      },
      {
        key: 'b',
        plinthCode: '8 083 00',
        plinthSub: 'Glatt',
        plinthPos: [0.05, -1.044, 0.78],
        plinthRotY: 0.02,
        phase: 1.9,
        rest: { pos: [0.05, 0.08, 0.12], rot: [-0.03, 0.03, -0.01] },
        focus: { pos: [0.05, 0.17, 0.54], rot: [-0.08, -0.03, 0.0] },
        recede: { pos: [0.05, 0.02, -0.1], rot: [-0.03, 0.03, -0.01] }
      },
      {
        key: 'c',
        plinthCode: '8 097 00',
        plinthSub: 'Glatt 2',
        plinthPos: [0.96, -1.044, 0.58],
        plinthRotY: -0.14,
        phase: 3.7,
        rest: { pos: [0.96, -0.04, -0.18], rot: [-0.04, -0.25, -0.06] },
        focus: { pos: [0.9, 0.08, 0.44], rot: [-0.08, -0.11, -0.014] },
        recede: { pos: [1.02, -0.08, -0.31], rot: [-0.04, -0.28, -0.07] }
      }
    ];

    const entries = [];
    let hoveredKey = null;

    // Dezentes kupferrotes Kanten-Streiflicht für die fokussierte Karte
    const edgeGlowLight = stage.track(new THREE.PointLight(copperHex, 0, 2.3, 2.0));
    edgeGlowLight.position.set(0.05, 0.2, 0.9);
    heroAssembly.add(edgeGlowLight);

    for (const cfg of fanSpecs) {
      const specimen = stage.track(
        materials.createFoilSpecimen({
          variant: cfg.key,
          width: CARD_W,
          height: CARD_H,
          thickness: CARD_T,
          bend: CARD_BEND,
          labelOnBack: true,
          foilRepeat: [1.45, 2.15]
        })
      );

      specimen.group.position.set(...cfg.rest.pos);
      specimen.group.rotation.set(...cfg.rest.rot);

      const filament = stage.track(
        createCopperEdgeFilament(CARD_W, CARD_H, CARD_T, CARD_BEND, copperHex)
      );
      specimen.group.add(filament.group);

      heroAssembly.add(specimen.group);

      const plinth = stage.track(
        materials.createStudioPlinthLabel(cfg.plinthCode, cfg.plinthSub, { theme: 'dark' })
      );
      plinth.mesh.position.set(...cfg.plinthPos);
      plinth.mesh.rotation.y = cfg.plinthRotY;
      heroAssembly.add(plinth.mesh);

      const entry = {
        cfg,
        specimen,
        filament,
        curPos: new THREE.Vector3(...cfg.rest.pos),
        curRot: new THREE.Euler(...cfg.rest.rot),
        curEdgeOpacity: 0.1,
        curEdgeEmissive: 0.14
      };
      entries.push(entry);

      stage.addInteractive(specimen.group, {
        id: `s01-sample-${cfg.key}`,
        cursor: 'pointer',
        onHover: (isHovered) => {
          hoveredKey = isHovered ? cfg.key : hoveredKey === cfg.key ? null : hoveredKey;
          syncHighlights();
        },
        onClick: () => {
          s01FocusBus.toggle(cfg.key);
        }
      });
    }

    function syncHighlights() {
      const focused = s01FocusBus.key;
      for (const entry of entries) {
        const key = entry.cfg.key;
        if (focused === key) {
          entry.specimen.setHighlight('selected');
        } else if (hoveredKey === key) {
          entry.specimen.setHighlight('hover');
        } else {
          entry.specimen.setHighlight('idle');
        }
      }
      windowProfile.setVariant(focused || 'b');
    }

    syncHighlights();
    const unsubFocus = s01FocusBus.subscribe(() => {
      syncHighlights();
    });

    const targetVec = new THREE.Vector3();
    const glowTargetPos = new THREE.Vector3();

    stage.onFrame((elapsed, dt, { reducedMotion, state }) => {
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 8.2);
      const focused = s01FocusBus.key;

      // Responsive Framing (16:9 Beamer rechts-versetzt ↔ 390px Mobil zentriert)
      const pose = getResponsiveAssemblyPose(stage.camera?.aspect || 16 / 9);
      heroAssembly.position.x += (pose.x - heroAssembly.position.x) * k;
      heroAssembly.position.y += (pose.y - heroAssembly.position.y) * k;
      const nextScale = heroAssembly.scale.x + (pose.scale - heroAssembly.scale.x) * k;
      heroAssembly.scale.setScalar(nextScale);

      // Sanftes Atmen des Fensterprofils nur bei !reducedMotion
      const profileSway = reducedMotion ? 0 : Math.sin(elapsed * 0.45) * 0.014;
      windowProfile.group.rotation.y = -0.64 + profileSway;

      let activeGlowIntensity = 0;

      for (const entry of entries) {
        const { cfg, specimen, filament } = entry;
        const isFocused = focused === cfg.key;
        const isHovered = hoveredKey === cfg.key;
        const hasOtherFocus = focused !== null && !isFocused;

        const base = isFocused ? cfg.focus : hasOtherFocus ? cfg.recede : cfg.rest;

        // Sanftes Schweben/Atmen strikt nur bei !reducedMotion
        const breathY = reducedMotion ? 0 : Math.sin(elapsed * 0.85 + cfg.phase) * (isFocused ? 0.018 : 0.026);
        const breathRotY = reducedMotion ? 0 : Math.cos(elapsed * 0.62 + cfg.phase) * 0.012;

        // Bei Fokus sanft ins aktive Streiflicht kippen
        const lightTiltY = isFocused ? clamp(-state.lightAzimuth * 0.11, -0.15, 0.15) : 0;
        const hoverZ = !isFocused && isHovered ? 0.1 : 0;
        const hoverY = !isFocused && isHovered ? 0.045 : 0;

        targetVec.set(base.pos[0], base.pos[1] + hoverY + breathY, base.pos[2] + hoverZ);
        entry.curPos.lerp(targetVec, k);

        const tRotX = base.rot[0] + (isHovered && !isFocused ? -0.025 : 0);
        const tRotY = base.rot[1] + lightTiltY + breathRotY;
        const tRotZ = base.rot[2];

        entry.curRot.x += (tRotX - entry.curRot.x) * k;
        entry.curRot.y += (tRotY - entry.curRot.y) * k;
        entry.curRot.z += (tRotZ - entry.curRot.z) * k;

        specimen.group.position.copy(entry.curPos);
        specimen.group.rotation.copy(entry.curRot);

        // Kupferroter Kanten-Lichtfaden
        const targetOpacity = isFocused ? 0.96 : isHovered ? 0.56 : 0.09;
        const targetEmissive = isFocused ? 1.65 : isHovered ? 0.78 : 0.12;
        entry.curEdgeOpacity += (targetOpacity - entry.curEdgeOpacity) * k;
        entry.curEdgeEmissive += (targetEmissive - entry.curEdgeEmissive) * k;
        filament.material.opacity = entry.curEdgeOpacity;
        filament.material.emissiveIntensity = entry.curEdgeEmissive;

        if (isFocused) {
          activeGlowIntensity = 0.68;
          glowTargetPos.set(entry.curPos.x + 0.55, entry.curPos.y + 0.35, entry.curPos.z + 0.55);
        }
      }

      edgeGlowLight.intensity += (activeGlowIntensity - edgeGlowLight.intensity) * k;
      if (activeGlowIntensity > 0) {
        edgeGlowLight.position.lerp(glowTargetPos, k);
      }
    });

    return () => {
      unsubFocus();
    };
  },

  mountUI(overlay, ctx) {
    ensureScopedStyles();
    const { el, createSkillChip, store } = ctx;

    // Beim Folienstart mit ausgewogenem Fächer beginnen
    s01FocusBus.set(null);

    // 1. Ultra-knapper Licht-Fokus (erscheint nur nach Klick auf eine der 3 Musterkarten)
    const focusLabelEl = el('span', { class: 's01-focus-text' }, '');
    const focusCloseBtn = el(
      'button',
      {
        type: 'button',
        class: 's01-focus-close',
        'aria-label': 'Muster-Fokus schließen',
        title: 'Alle drei Muster zeigen',
        onClick: () => s01FocusBus.set(null)
      },
      '×'
    );
    const focusBarEl = el(
      'div',
      { class: 's01-focus-bar', 'aria-live': 'polite', hidden: true },
      el(
        'div',
        { class: 'stage-hud s01-focus-hud is-interactive' },
        el('span', { class: 's01-focus-dot', 'aria-hidden': 'true' }),
        focusLabelEl,
        focusCloseBtn
      )
    );

    function syncFocusHud(key) {
      if (key) {
        focusLabelEl.textContent = formatFocusLabel(key);
        focusBarEl.hidden = false;
      } else {
        focusLabelEl.textContent = '';
        focusBarEl.hidden = true;
      }
    }

    const unsubFocus = s01FocusBus.subscribe(syncFocusHud);

    // 2. Klare Hero-Typografie links-unten (exakt 20 sichtbare Wörter!)
    const startBtn = el(
      'button',
      {
        type: 'button',
        id: 's01-start-btn',
        class: 'pill-control pill-control--primary',
        onClick: () => store.goTo(1)
      },
      'Muster prüfen →'
    );

    const heroBlock = el(
      'section',
      { class: 's01-hero', 'aria-label': 'Titel und Kompetenz-Verortung' },
      el('p', { class: 'slide-kicker' }, 'BA3000 · Übungsfall'),
      el('span', { class: 'accent-rule', 'aria-hidden': 'true' }),
      el('h1', { class: 'slide-title slide-title--hero s01-title' }, 'Welches Grau war’s?'),
      el(
        'div',
        { class: 's01-skills' },
        el(
          'div',
          { class: 's01-skill-item' },
          createSkillChip('dt', true),
          el('span', { class: 's01-skill-cue' }, 'Problem verstehen')
        ),
        el(
          'div',
          { class: 's01-skill-item' },
          createSkillChip('inno', true),
          el('span', { class: 's01-skill-cue' }, 'Experiment verankern')
        )
      ),
      el('div', { class: 's01-actions' }, startBtn),
      el(
        'p',
        { class: 's01-transparency' },
        el('span', { class: 'case-badge s01-badge' }, 'Fiktiver Übungsfall · Schematisches 3D-Modell')
      )
    );

    overlay.appendChild(focusBarEl);
    overlay.appendChild(heroBlock);

    return () => {
      unsubFocus();
      s01FocusBus.set(null);
    };
  },

  renderFallback2D(container, ctx) {
    ensureScopedStyles();
    const { store } = ctx;

    const wrap = document.createElement('div');
    wrap.className = 'fallback-scene s01-fallback';

    const svg = svgEl('svg', {
      viewBox: '0 0 960 560',
      role: 'img',
      'aria-label':
        'Schematische 2D-Makrostudie der drei RENOLIT EXOFOL PX Anthrazitgrau-7016-Varianten im Streiflicht'
    });

    const defs = svgEl('defs');

    // Dynamische Streiflicht-Verläufe je Oberfläche (a: Narbe, b: Glatt, c: Glatt 2)
    function createSheenGradient(id, stops) {
      const g = svgEl('linearGradient', { id, x1: '0%', y1: '18%', x2: '100%', y2: '82%' });
      for (const s of stops) {
        g.appendChild(svgEl('stop', { offset: s.offset, 'stop-color': s.color, 'stop-opacity': s.opacity }));
      }
      return g;
    }

    const gradA = createSheenGradient('s01-sheen-a', [
      { offset: '0%', color: '#21262c', opacity: 1 },
      { offset: '36%', color: '#39414a', opacity: 1 },
      { offset: '58%', color: '#2a3037', opacity: 1 },
      { offset: '100%', color: '#1b1f25', opacity: 1 }
    ]);
    const gradB = createSheenGradient('s01-sheen-b', [
      { offset: '0%', color: '#22272d', opacity: 1 },
      { offset: '38%', color: '#58626e', opacity: 1 },
      { offset: '52%', color: '#2d333b', opacity: 1 },
      { offset: '100%', color: '#1b2026', opacity: 1 }
    ]);
    const gradC = createSheenGradient('s01-sheen-c', [
      { offset: '0%', color: '#22272c', opacity: 1 },
      { offset: '42%', color: '#353c43', opacity: 1 },
      { offset: '70%', color: '#282d33', opacity: 1 },
      { offset: '100%', color: '#1e2228', opacity: 1 }
    ]);

    const beamGrad = svgEl('radialGradient', { id: 's01-raking-beam', cx: '22%', cy: '28%', r: '72%' });
    beamGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#ffe8c6', 'stop-opacity': '0.26' }));
    beamGrad.appendChild(svgEl('stop', { offset: '55%', 'stop-color': '#d64527', 'stop-opacity': '0.06' }));
    beamGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#0c0e12', 'stop-opacity': '0' }));

    const basaltGrad = svgEl('linearGradient', { id: 's01-basalt-slab', x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
    basaltGrad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': '#252a32', 'stop-opacity': '0.92' }));
    basaltGrad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': '#12151a', 'stop-opacity': '0.98' }));

    // Prägemuster für Narbe (1 167 00)
    const patGrain = svgEl('pattern', {
      id: 's01-pat-grain',
      width: '12',
      height: '36',
      patternUnits: 'userSpaceOnUse'
    });
    patGrain.appendChild(
      svgEl('path', {
        d: 'M2 0 Q3 18 2 36 M6 0 Q5 18 6 36 M10 0 Q11 18 10 36',
        stroke: '#f4f1eb',
        'stroke-opacity': '0.13',
        'stroke-width': '1',
        fill: 'none'
      })
    );

    // Feinkörnig-mattes Muster für Glatt 2 (8 097 00)
    const patSand = svgEl('pattern', {
      id: 's01-pat-sand',
      width: '10',
      height: '10',
      patternUnits: 'userSpaceOnUse'
    });
    for (const [cx, cy, op] of [
      [2, 2, 0.14],
      [7, 3, 0.1],
      [4, 7, 0.13],
      [8, 8, 0.09]
    ]) {
      patSand.appendChild(svgEl('circle', { cx, cy, r: '0.85', fill: '#f4f1eb', 'fill-opacity': op }));
    }

    const dropFilter = svgEl('filter', { id: 's01-card-shadow', x: '-16%', y: '-12%', width: '132%', height: '134%' });
    dropFilter.appendChild(
      svgEl('feDropShadow', { dx: '0', dy: '18', stdDeviation: '14', 'flood-color': '#06080b', 'flood-opacity': '0.68' })
    );

    defs.append(gradA, gradB, gradC, beamGrad, basaltGrad, patGrain, patSand, dropFilter);
    svg.appendChild(defs);

    // Atmosphärischer Streiflicht-Kegel
    const beamRect = svgEl('rect', { x: '0', y: '0', width: '960', height: '560', fill: 'url(#s01-raking-beam)' });
    svg.appendChild(beamRect);

    // Basalt-Mustertisch (Perspektive) + kupferrote Einlegefuge
    const tableGroup = svgEl('g', { 'aria-hidden': 'true' });
    tableGroup.appendChild(
      svgEl('polygon', {
        points: '60,442 920,442 960,552 0,552',
        fill: 'url(#s01-basalt-slab)',
        stroke: 'rgba(244,241,235,0.08)',
        'stroke-width': '1'
      })
    );
    tableGroup.appendChild(
      svgEl('line', {
        x1: '95',
        y1: '506',
        x2: '885',
        y2: '506',
        stroke: '#d64527',
        'stroke-width': '2',
        'stroke-opacity': '0.62'
      })
    );
    svg.appendChild(tableGroup);

    // Angeschnittener Fensterprofil-Querschnitt im rechten Hintergrund
    const profileGroup = svgEl('g', {
      transform: 'translate(748, 224) rotate(-8)',
      opacity: '0.78',
      'aria-hidden': 'true'
    });
    // Doppelverglasung
    profileGroup.appendChild(
      svgEl('rect', {
        x: '24',
        y: '-124',
        width: '12',
        height: '154',
        rx: '2',
        fill: '#89b7bf',
        'fill-opacity': '0.26',
        stroke: '#cbe0dd',
        'stroke-opacity': '0.42'
      })
    );
    profileGroup.appendChild(
      svgEl('rect', {
        x: '44',
        y: '-124',
        width: '12',
        height: '154',
        rx: '2',
        fill: '#89b7bf',
        'fill-opacity': '0.18',
        stroke: '#cbe0dd',
        'stroke-opacity': '0.32'
      })
    );
    // Mehrkammer-Profilkörper
    profileGroup.appendChild(
      svgEl('path', {
        d: 'M-18,22 L122,22 L122,126 L-18,126 L-18,62 L18,62 L18,22 Z',
        fill: '#3c424b',
        stroke: '#b8b2a7',
        'stroke-opacity': '0.35',
        'stroke-width': '1.5'
      })
    );
    for (const [x, y, w, h] of [
      [-6, 74, 34, 38],
      [38, 74, 42, 38],
      [88, 36, 22, 76]
    ]) {
      profileGroup.appendChild(
        svgEl('rect', { x, y, width: w, height: h, rx: '2', fill: '#171b20', stroke: 'rgba(244,241,235,0.12)' })
      );
    }
    // EXOFOL-Außenkaschierung am Profil
    const profileClad = svgEl('rect', {
      x: '-20',
      y: '122',
      width: '146',
      height: '12',
      rx: '3',
      fill: '#2f353b',
      stroke: '#d64527',
      'stroke-opacity': '0.35'
    });
    profileGroup.appendChild(profileClad);
    svg.appendChild(profileGroup);

    // Drei gefächerte gewölbte 7016-Musterkarten (interaktiv)
    const cardConfigs = [
      {
        key: 'a',
        code: '1 167 00',
        gradId: 's01-sheen-a',
        patternId: 's01-pat-grain',
        baseTransform: 'translate(412, 108) rotate(-7)',
        focusTransform: 'translate(402, 72) rotate(-2) scale(1.06)',
        recedeTransform: 'translate(406, 120) rotate(-9) scale(0.96)'
      },
      {
        key: 'c',
        code: '8 097 00',
        gradId: 's01-sheen-c',
        patternId: 's01-pat-sand',
        baseTransform: 'translate(648, 114) rotate(7)',
        focusTransform: 'translate(638, 74) rotate(2) scale(1.06)',
        recedeTransform: 'translate(658, 126) rotate(9) scale(0.96)'
      },
      {
        key: 'b',
        code: '8 083 00',
        gradId: 's01-sheen-b',
        patternId: null,
        baseTransform: 'translate(530, 88) rotate(0.8)',
        focusTransform: 'translate(530, 56) rotate(0) scale(1.07)',
        recedeTransform: 'translate(530, 106) rotate(0.8) scale(0.96)'
      }
    ];

    const cardNodes = new Map();

    for (const cfg of cardConfigs) {
      const sample = getSampleByKey(cfg.key);
      const g = svgEl('g', {
        class: 's01-svg-card',
        role: 'button',
        tabindex: '0',
        'aria-label': `${sample.officialNameDe}, Prägung ${sample.embossingCode} im Streiflicht fokussieren`,
        transform: cfg.baseTransform,
        filter: 'url(#s01-card-shadow)'
      });

      // Gewölbte Trägerkante + Vorderfläche (leicht parabolisch geformt)
      const cardPath = 'M 10,8 Q 84,-8 158,8 L 158,284 Q 84,268 10,284 Z';
      const carrier = svgEl('path', {
        d: 'M 4,10 Q 84,-10 164,10 L 164,288 Q 84,269 4,288 Z',
        fill: '#464d56'
      });
      const face = svgEl('path', { d: cardPath, fill: `url(#${cfg.gradId})` });
      g.append(carrier, face);

      if (cfg.patternId) {
        g.appendChild(svgEl('path', { d: cardPath, fill: `url(#${cfg.patternId})` }));
      }

      // Feiner kupferroter Kanten-Lichtfaden
      const edgeHighlight = svgEl('path', {
        class: 's01-svg-edge',
        d: 'M 6,10 Q 84,-10 162,10 L 162,286 Q 84,268 6,286 Z',
        fill: 'none',
        stroke: '#d64527',
        'stroke-width': '2.4',
        opacity: '0.16'
      });
      g.appendChild(edgeHighlight);

      // Dezente Prägungscode-Markierung auf dem Tisch-Sockel unterhalb der Karte
      const tagBg = svgEl('rect', {
        x: '40',
        y: '296',
        width: '88',
        height: '22',
        rx: '4',
        fill: '#1f242c',
        stroke: 'rgba(244,241,235,0.16)'
      });
      const tagTxt = svgEl('text', {
        x: '84',
        y: '311',
        'text-anchor': 'middle',
        fill: '#b8bec7',
        'font-family': 'SF Mono, Menlo, Consolas, monospace',
        'font-size': '10.5',
        'font-weight': '600'
      });
      tagTxt.textContent = cfg.code;
      g.append(tagBg, tagTxt);

      g.addEventListener('click', (e) => {
        e.stopPropagation();
        s01FocusBus.toggle(cfg.key);
      });
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          s01FocusBus.toggle(cfg.key);
        }
      });

      svg.appendChild(g);
      cardNodes.set(cfg.key, { g, cfg, edgeHighlight, tagBg, tagTxt });
    }

    wrap.appendChild(svg);
    container.appendChild(wrap);

    function syncSvgLight(state) {
      const preset = LIGHT_PRESETS[state.lightPreset] || LIGHT_PRESETS.raking;
      const azNorm = (clamp(state.lightAzimuth, -1.3, 1.3) + 1.3) / 2.6; // 0..1
      const elNorm = (clamp(state.lightElevation, 0.2, 1.3) - 0.2) / 1.1; // 0 (raking)..1 (steep)
      const rakingBoost = 1 - elNorm;

      const lightColorMap = {
        raking: '#ffe7c2',
        daylight: '#edf4ff',
        'warm-indoor': '#ffd09c',
        'north-diffuse': '#c8dbf5'
      };
      const beamHex = lightColorMap[preset.id] || '#ffe7c2';
      beamGrad.setAttribute('cx', `${Math.round(18 + azNorm * 68)}%`);
      beamGrad.setAttribute('cy', `${Math.round(16 + elNorm * 32)}%`);
      const beamStop0 = beamGrad.children[0];
      if (beamStop0) {
        beamStop0.setAttribute('stop-color', beamHex);
        beamStop0.setAttribute('stop-opacity', (0.16 + rakingBoost * 0.16).toFixed(2));
      }

      const hiPos = Math.round(18 + azNorm * 64);
      const updateGrad = (grad, peakColor, spread) => {
        const s = grad.children;
        if (s.length < 4) return;
        s[1].setAttribute('offset', `${clamp(hiPos, 14, 82)}%`);
        s[1].setAttribute('stop-color', peakColor);
        s[2].setAttribute('offset', `${clamp(hiPos + spread, 28, 94)}%`);
      };

      // Glatt (b) zeigt engsten, hellsten Seidenglanz-Verlauf; Glatt 2 (c) streut diffuser
      const peakA = rakingBoost > 0.5 ? '#48515c' : '#3a414a';
      const peakB = preset.id === 'warm-indoor' ? '#6b635a' : rakingBoost > 0.5 ? '#6c7785' : '#505964';
      const peakC = rakingBoost > 0.5 ? '#3d454d' : '#343b42';

      updateGrad(gradA, peakA, 22);
      updateGrad(gradB, peakB, 14);
      updateGrad(gradC, peakC, 30);
    }

    function syncSvgFocus(focusedKey) {
      for (const [key, item] of cardNodes.entries()) {
        const isFocused = focusedKey === key;
        const hasOther = focusedKey !== null && !isFocused;
        item.g.setAttribute(
          'transform',
          isFocused ? item.cfg.focusTransform : hasOther ? item.cfg.recedeTransform : item.cfg.baseTransform
        );
        item.edgeHighlight.setAttribute('opacity', isFocused ? '0.98' : '0.16');
        item.edgeHighlight.setAttribute('stroke-width', isFocused ? '3.4' : '2.2');
        item.tagBg.setAttribute('stroke', isFocused ? '#d64527' : 'rgba(244,241,235,0.16)');
        item.tagTxt.setAttribute('fill', isFocused ? '#f4f1eb' : '#b8bec7');
        item.g.setAttribute('aria-pressed', isFocused ? 'true' : 'false');
        if (isFocused) {
          // Fokussierte Karte im SVG nach vorn bringen
          svg.appendChild(item.g);
        }
      }
      profileClad.setAttribute('stroke-opacity', focusedKey ? '0.78' : '0.35');
    }

    // Responsives SVG-Framing für 390px Mobil vs. 16:9 Beamer
    function syncSvgViewBox() {
      const rect = container.getBoundingClientRect();
      const narrow = rect.width > 0 && rect.width / Math.max(1, rect.height) < 0.95;
      svg.setAttribute('viewBox', narrow ? '330 24 550 480' : '0 0 960 560');
    }

    let resizeObs = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObs = new ResizeObserver(syncSvgViewBox);
      resizeObs.observe(container);
    }
    syncSvgViewBox();

    // Pointer-Drag im 2D-Fallback bewegt dasselbe Streiflicht wie in 3D
    let drag = null;
    const onPointerDown = (e) => {
      if (e.target.closest('.s01-svg-card')) return;
      const st = store.get();
      drag = { x: e.clientX, y: e.clientY, az: st.lightAzimuth, el: st.lightElevation };
      wrap.classList.add('is-dragging');
    };
    const onPointerMove = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      const w = Math.max(320, wrap.clientWidth);
      const h = Math.max(240, wrap.clientHeight);
      store.setLight(clamp(drag.az + (dx / w) * 3.0, -1.3, 1.3), clamp(drag.el - (dy / h) * 1.4, 0.2, 1.3), 'custom');
    };
    const onPointerUp = () => {
      drag = null;
      wrap.classList.remove('is-dragging');
    };

    wrap.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    syncSvgLight(store.get());
    syncSvgFocus(s01FocusBus.key);

    const unsubStore = store.subscribe((state, keys) => {
      if (keys.includes('lightAzimuth') || keys.includes('lightElevation') || keys.includes('lightPreset')) {
        syncSvgLight(state);
      }
    });
    const unsubFocus = s01FocusBus.subscribe(syncSvgFocus);

    return () => {
      unsubStore();
      unsubFocus();
      if (resizeObs) resizeObs.disconnect();
      wrap.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  },

  notes: {
    epistemicNote:
      'Fiktiver Übungsfall „Welches Grau war’s?“ mit schematischem digitalem 3D-Modell auf Basis realer RENOLIT-EXOFOL-PX-Oberflächen.',
    keyMessage:
      'Schon bei drei realen Anthrazitgrau-7016-Ausführungen entscheidet das Licht über den Eindruck – daran erleben wir heute Design Thinking (Profil 10: Problem verstehen) und Innovation (Profil 11: Experiment verankern) als greifbare Future Skills.',
    spokenPrompt: [
      '„Drei Musterkarten auf diesem Tisch tragen exakt denselben Farbton: Anthrazitgrau 7016 – und sogar dieselbe Dekornummer. Und trotzdem reagieren sie im Streiflicht spürbar unterschiedlich.“',
      '„Daran spielen wir heute einen kurzen, fiktiven Übungsfall durch: Design Thinking – Profil 10 – hilft uns, das echte Problem aus Kundensicht zu verstehen und testreif zu bauen; Innovationskompetenz – Profil 11 – hilft uns, das Experiment mutig im Betrieb zu verankern.“',
      '„Schauen wir uns das Licht kurz gemeinsam an – und testen direkt im Musterstudio, wie leicht man sich täuschen lässt.“'
    ],
    interactionCue:
      'Auf der freien 3D-Bühne langsam quer ziehen, damit das Streiflicht über die drei gewölbten 7016-Flächen wandert. Optional eine Karte anklicken, um sie ins Licht zu kippen. Danach über „Muster prüfen →“ (oder Taste →) zu Folie 02 wechseln.',
    resolution:
      'Alle drei gezeigten Karten gehören zu RENOLIT EXOFOL PX Anthrazitgrau 7016 (Dekor 02.20.71.000001), unterscheiden sich jedoch in ihrer Prägung: 1 167 00 (gerichtete Narbe), 8 083 00 (Glatt, seidenmatt) und 8 097 00 (Glatt 2, feinkörnig-matt). Die eigentliche Verwechslungsprobe folgt erst live auf S02/S03.',
    timingAndHandoff:
      'Flexibler Richtwert: ca. 45–60 Sek. (im vertieften Format bis ca. 90 Sek. mit kurzem Licht-Experiment). Direkte Übergabe an das nächste Teammitglied oder nahtlos weiter: „Testen wir das sofort gemeinsam im Musterstudio.“',
    factVsCase:
      `Belegte Basis: Reale RENOLIT EXOFOL PX Musterseite (${RENOLIT_EXOFOL_FACTS.verifiedAnthrazit7016Count} Anthrazitgrau-7016-Varianten unter Dekor ${RENOLIT_EXOFOL_FACTS.decorNumber7016}), BA3000-Rahmen als flexibler Student-Pitch für und mit der RENOLIT-Jury ohne starre Minuten- oder Gruppengrößenvorgabe (Kursfolien S. 18 & S. 20) sowie Future-Skills-Verständnis (Kompetenzen + Haltung + Handlungsfähigkeit in emergenten Kontexten, S. 39) und NextSkills Profile #10 und #11. Fiktiver Übungsfall & schematisches Modell: „Welches Grau war’s?“ ist ein ausgedachter Beratungsfall – ausdrücklich keine Behauptung realer Probleme bei RENOLIT. Offizieller RENOLIT-Hinweis zur digitalen Ansicht: „${RENOLIT_EXOFOL_FACTS.officialDigitalDisclaimer}“`,
    sourceIds: ['ba3000-s18', 'ba3000-s20', 'ba3000-s39', 'renolit-exofol-px', 'nextskills-10', 'nextskills-11']
  }
};
