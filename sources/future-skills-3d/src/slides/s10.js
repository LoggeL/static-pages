/**
 * Folie S10 — Jury-Transfer & Schlussbild mit visuellem Rückbezug auf S01
 * BA3000 Future Skills & Tools (Hochschule Worms) — „Welches Grau war’s?“
 *
 * Verwandelt das anonyme 7016-Trio aus S01 in ein klares, ruhiges Schlussbild:
 * Gewählte Musterkarte mit angestecktem Prototyp im Mittelpunkt, flankiert vom
 * laminierten Fensterprofil und den beiden weiteren realen 7016-Varianten,
 * gerahmt von zwei feinen Architektur-Ringen (DT · 10 Signal-Kupfer & Inno · 11 Petrol).
 */

import * as THREE from 'three';
import { getSampleByKey } from '../data/verified-sources.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const STYLE_ELEMENT_ID = 'ba3000-s10-scoped-styles';

const TRANSFER_PROMPTS = Object.freeze([
  {
    index: 0,
    num: '1',
    id: 'beobachtung',
    tag: 'Beobachtung',
    pillLabel: 'Annahme prüfen',
    question: 'Wo nehmen wir etwas an statt zu testen?',
    skill: 'dt',
    accentColor: '#f06a4d'
  },
  {
    index: 1,
    num: '2',
    id: 'prototyp',
    tag: 'Prototyp',
    pillLabel: 'Klein testen',
    question: 'Was testen wir morgen in 15 Minuten?',
    skill: 'both',
    accentColor: '#e28b5a'
  },
  {
    index: 2,
    num: '3',
    id: 'pilot',
    tag: 'Pilot',
    pillLabel: 'Pilot wagen',
    question: 'Wo darf ein Versuch scheitern und lehren?',
    skill: 'inno',
    accentColor: '#4bb5c8'
  }
]);

const S10_SCOPED_CSS = `
.slide-overlay[data-slide='s10'] .slide-head {
  grid-row: 1;
  max-width: min(760px, 100%);
  gap: clamp(6px, 1.1vh, 11px);
}

.slide-overlay[data-slide='s10'] .slide-title--hero {
  font-size: clamp(1.75rem, 4.15vw, 3.85rem);
  line-height: 1.03;
  letter-spacing: -0.036em;
  text-shadow: 0 10px 34px rgba(8, 10, 14, 0.55);
}

.slide-overlay[data-slide='s10'] .s10-synthesis {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 2px;
}

.slide-overlay[data-slide='s10'] .s10-skill-verb {
  font-family: var(--font-sans);
  font-style: italic;
  font-weight: 500;
  opacity: 0.9;
  letter-spacing: 0.01em;
}

.slide-overlay[data-slide='s10'] .s10-skill-sep {
  opacity: 0.5;
  margin: 0 1px;
}

.slide-overlay[data-slide='s10'] .slide-dock {
  grid-row: 3;
  align-self: end;
  justify-self: center;
  flex-direction: column;
  gap: clamp(8px, 1.2vh, 12px);
  width: 100%;
  max-width: min(860px, 100%);
}

.slide-overlay[data-slide='s10'] .s10-statement {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 9px 18px;
  border-radius: var(--radius-pill);
  background: rgba(20, 24, 30, 0.88);
  border: 1px solid rgba(244, 241, 235, 0.24);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: #f4f1eb;
  font-family: var(--font-display);
  font-size: clamp(0.94rem, 1.28vw, 1.14rem);
  font-weight: 600;
  letter-spacing: -0.01em;
  text-align: center;
  max-width: min(680px, 100%);
  box-shadow: 0 12px 30px rgba(0, 0, 0, 0.32);
  transition: border-color 0.24s ease, transform 0.24s var(--ease-studio), opacity 0.24s ease;
}

.slide-overlay[data-slide='s10'] .s10-statement[hidden] {
  display: none;
}

.slide-overlay[data-slide='s10'] .s10-statement[data-skill='dt'] {
  border-color: rgba(240, 106, 77, 0.56);
}

.slide-overlay[data-slide='s10'] .s10-statement[data-skill='both'] {
  border-color: rgba(232, 146, 100, 0.54);
}

.slide-overlay[data-slide='s10'] .s10-statement[data-skill='inno'] {
  border-color: rgba(75, 181, 200, 0.58);
}

.slide-overlay[data-slide='s10'] .s10-statement__dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  background: var(--skill-dt);
}

.slide-overlay[data-slide='s10'] .s10-statement[data-skill='both'] .s10-statement__dot {
  background: linear-gradient(135deg, var(--skill-dt) 0%, var(--skill-inno) 100%);
}

.slide-overlay[data-slide='s10'] .s10-statement[data-skill='inno'] .s10-statement__dot {
  background: var(--skill-inno);
}

.slide-overlay[data-slide='s10'] .s10-statement__mark {
  font-family: var(--font-mono);
  font-size: 0.78em;
  opacity: 0.8;
  color: var(--ok);
}

.slide-overlay[data-slide='s10'] .s10-action-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px 10px;
  width: 100%;
}

.slide-overlay[data-slide='s10'] .s10-prompt-btn::before {
  content: attr(data-num);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  font-family: var(--font-mono);
  font-size: 0.72rem;
  font-weight: 700;
  background: rgba(244, 241, 235, 0.11);
  color: var(--studio-ink-muted);
  flex-shrink: 0;
  transition: background 0.2s ease, color 0.2s ease;
}

.slide-overlay[data-slide='s10'] .s10-prompt-btn.is-active::before {
  background: rgba(255, 255, 255, 0.24);
  color: #ffffff;
}

.slide-overlay[data-slide='s10'] .s10-prompt-btn--both.is-active {
  background: linear-gradient(135deg, #c94426 0%, #145c6b 100%);
  border-color: rgba(244, 241, 235, 0.42);
  color: #ffffff;
}

.slide-overlay[data-slide='s10'] .s10-reset-btn {
  color: var(--studio-ink-muted);
  background: rgba(24, 28, 34, 0.64);
  border-color: rgba(244, 241, 235, 0.16);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}

.slide-overlay[data-slide='s10'] .s10-reset-btn:hover {
  color: #f4f1eb;
  border-color: rgba(244, 241, 235, 0.42);
}

.deck-root[data-slide='s10'] .s10-svg-hit {
  cursor: pointer;
}

.deck-root[data-slide='s10'] .s10-svg-hit:focus-visible {
  outline: none;
  filter: drop-shadow(0 0 8px rgba(240, 106, 77, 0.75));
}

@media (max-width: 640px) {
  .slide-overlay[data-slide='s10'] .slide-title--hero {
    font-size: clamp(1.52rem, 7.2vw, 2.2rem);
  }

  .slide-overlay[data-slide='s10'] .choice-strip {
    border-radius: 18px;
    padding: 5px;
    gap: 6px;
  }

  .slide-overlay[data-slide='s10'] .s10-statement {
    border-radius: 14px;
    padding: 8px 13px;
    font-size: 0.9rem;
  }
}
`;

function ensureScopedStyles() {
  if (typeof document === 'undefined') return () => {};
  let styleEl = document.getElementById(STYLE_ELEMENT_ID);
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = STYLE_ELEMENT_ID;
    styleEl.textContent = S10_SCOPED_CSS;
    document.head.appendChild(styleEl);
  }
  return () => {
    const existing = document.getElementById(STYLE_ELEMENT_ID);
    if (existing && existing.parentNode) {
      existing.parentNode.removeChild(existing);
    }
  };
}

function getCompanion7016Keys(heroKey) {
  const all7016 = ['a', 'b', 'c'];
  return all7016.filter((k) => k !== heroKey).slice(0, 2);
}

function createSvgNode(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) node.setAttribute(k, String(v));
  }
  return node;
}

function makeSvgInteractive(node, label, onActivate) {
  node.classList.add('s10-svg-hit');
  node.setAttribute('role', 'button');
  node.setAttribute('tabindex', '0');
  node.setAttribute('aria-label', label);
  node.addEventListener('click', onActivate);
  node.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onActivate();
    }
  });
}

function getPromptRingTargets(promptIndex, vote) {
  const isVoted = vote !== null && vote !== undefined;
  const focus = isVoted ? vote : promptIndex;

  // Base calm wide framing before any jury mark; contracts tightly around the hero specimen on selection
  // rotX > PI/2 tilts the front arc gently downward across the lower waist so the upper Musterlasche stays 100% unobstructed
  if (!isVoted) {
    return {
      dtScale: 1.07,
      innoScale: 1.11,
      dtRotX: 1.62,
      dtRotY: -0.15,
      dtRotZ: 0.22,
      innoRotX: 1.66,
      innoRotY: 0.17,
      innoRotZ: -0.19,
      dtEmissive: 0.34,
      innoEmissive: 0.36,
      heroLift: 0.0,
      accentHex: 0xe6845e,
      accentIntensity: 0.65,
      camPos: [0.0, 1.12, 5.45],
      camTarget: [0.0, 0.02, 0.0]
    };
  }

  if (focus === 0) {
    // Beobachtung — Profil 10 (Design Thinking / Signal-Kupfer führt, enger Fokus auf Oberfläche)
    return {
      dtScale: 0.87,
      innoScale: 0.99,
      dtRotX: 1.6,
      dtRotY: -0.06,
      dtRotZ: 0.18,
      innoRotX: 1.65,
      innoRotY: 0.12,
      innoRotZ: -0.14,
      dtEmissive: 0.92,
      innoEmissive: 0.24,
      heroLift: 0.045,
      accentHex: 0xd64527,
      accentIntensity: 1.25,
      camPos: [-0.28, 1.06, 5.08],
      camTarget: [-0.08, 0.04, 0.08]
    };
  }

  if (focus === 1) {
    // Prototyp — Profil 10 → 11 (beide Ringe schließen synchron & eng um den Prototyp)
    return {
      dtScale: 0.88,
      innoScale: 0.91,
      dtRotX: 1.62,
      dtRotY: -0.1,
      dtRotZ: 0.19,
      innoRotX: 1.62,
      innoRotY: 0.1,
      innoRotZ: -0.19,
      dtEmissive: 0.82,
      innoEmissive: 0.82,
      heroLift: 0.06,
      accentHex: 0xe38a5a,
      accentIntensity: 1.15,
      camPos: [0.06, 1.08, 4.98],
      camTarget: [0.04, 0.05, 0.12]
    };
  }

  // Pilot — Profil 11 (Innovation / Architektur-Petrol führt, öffnet Blick zum Fensterprofil)
  return {
    dtScale: 0.95,
    innoScale: 0.87,
    dtRotX: 1.66,
    dtRotY: -0.14,
    dtRotZ: 0.14,
    innoRotX: 1.6,
    innoRotY: 0.2,
    innoRotZ: -0.18,
    dtEmissive: 0.3,
    innoEmissive: 0.96,
    heroLift: 0.05,
    accentHex: 0x3fa2b5,
    accentIntensity: 1.28,
    camPos: [0.36, 1.08, 5.12],
    camTarget: [0.22, -0.02, 0.04]
  };
}

export default {
  id: 's10',
  navLabel: 'Ihr nächstes Experiment',
  theme: 'dark',
  layout: 'hero',
  epistemic: 'transfer',
  skills: ['dt', 'inno'],
  lightDrag: true,
  defaultLightPreset: 'raking',
  camera: {
    pos: [0.0, 1.12, 5.45],
    target: [0.0, 0.02, 0.0],
    fov: 35
  },

  mount3D(stage, ctx) {
    const { materials, store, prototypes } = ctx;
    const initialState = store.get();

    // 1. Dark Basalt Studio Pedestal (direct visual echo of S01 dark studio)
    const PEDESTAL_Y = -0.82;
    const pedestal = stage.track(
      materials.createStudioPedestal({
        theme: 'dark',
        width: 9.2,
        depth: 5.0,
        thickness: 0.24,
        inlayLine: true
      })
    );
    pedestal.group.position.y = PEDESTAL_Y;
    stage.root.add(pedestal.group);

    // Subtle stepped circular basalt showcase dais for the transformed centerpiece
    const daisGeom = stage.track(new THREE.CylinderGeometry(0.92, 0.98, 0.055, 56));
    const daisMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0x171b21,
        roughness: 0.72,
        metalness: 0.08
      })
    );
    const daisMesh = new THREE.Mesh(daisGeom, daisMat);
    daisMesh.position.set(0.0, PEDESTAL_Y + 0.0275, 0.16);
    daisMesh.receiveShadow = true;
    daisMesh.castShadow = true;
    stage.root.add(daisMesh);

    const daisTrimGeom = stage.track(new THREE.TorusGeometry(0.92, 0.007, 10, 64));
    const daisTrimMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: materials.STUDIO_COLORS.brass,
        roughness: 0.34,
        metalness: 0.72
      })
    );
    const daisTrim = new THREE.Mesh(daisTrimGeom, daisTrimMat);
    daisTrim.rotation.x = Math.PI * 0.5;
    daisTrim.position.set(0.0, PEDESTAL_Y + 0.056, 0.16);
    stage.root.add(daisTrim);

    // Subtle dark-anodized architectural recess ring on top of the dais (zero overlap with specimen indicator bar)
    const innerRingGeom = stage.track(new THREE.TorusGeometry(0.56, 0.008, 10, 48));
    const innerRingMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0x303640,
        roughness: 0.38,
        metalness: 0.62
      })
    );
    const innerRingMesh = new THREE.Mesh(innerRingGeom, innerRingMat);
    innerRingMesh.rotation.x = Math.PI * 0.5;
    innerRingMesh.position.set(0.0, PEDESTAL_Y + 0.058, 0.16);
    stage.root.add(innerRingMesh);

    // 2. Dynamic Exhibit Group (rebuilt cleanly if selectedSampleId changes)
    const exhibitGroup = new THREE.Group();
    exhibitGroup.name = 's10-exhibit-group';
    stage.root.add(exhibitGroup);

    let exhibitDisposables = [];
    let heroSpecimen = null;
    let windowProfile = null;
    let leftCompanion = null;
    let rightCompanion = null;
    let heroHovered = false;
    let currentSampleId = null;
    let currentProtoId = null;

    const HERO_BASE_Y = PEDESTAL_Y + 0.055 + 0.785; // indicator bar clears dais cleanly at -0.751 > -0.765

    function markPrompt(promptIdx) {
      store.set({ s10PromptIndex: promptIdx, s10Vote: promptIdx });
    }

    function onHeroClick() {
      const st = store.get();
      if (st.s10Vote === null || st.s10Vote !== st.s10PromptIndex) {
        store.set({ s10PromptIndex: st.s10PromptIndex, s10Vote: st.s10PromptIndex });
      } else {
        const nextIdx = (st.s10PromptIndex + 1) % TRANSFER_PROMPTS.length;
        store.set({ s10PromptIndex: nextIdx, s10Vote: nextIdx });
      }
    }

    function disposeExhibit() {
      heroHovered = false;
      if (stage.hoveredInteractive && String(stage.hoveredInteractive.id || '').startsWith('s10-')) {
        stage.hoveredInteractive = null;
      }
      stage.interactives = stage.interactives.filter(
        (entry) => !String(entry.id || '').startsWith('s10-')
      );
      while (exhibitGroup.children.length > 0) {
        exhibitGroup.remove(exhibitGroup.children[0]);
      }
      for (const item of exhibitDisposables) {
        if (item && typeof item.dispose === 'function') item.dispose();
      }
      exhibitDisposables = [];
      heroSpecimen = null;
      windowProfile = null;
      leftCompanion = null;
      rightCompanion = null;
    }

    function buildExhibit(sampleId, protoId) {
      disposeExhibit();
      currentSampleId = sampleId || 'b';
      currentProtoId = protoId || 'tactile-tab';

      const heroVariant = materials.getSampleVariant(currentSampleId);
      const protoMeta = prototypes?.[currentProtoId] || { shortLabel: 'Prototyp' };
      const companions = getCompanion7016Keys(currentSampleId);

      // Centerpiece Hero Specimen WITH attached Prototype Badge!
      heroSpecimen = materials.createFoilSpecimen({
        variant: currentSampleId,
        width: 1.04,
        height: 1.44,
        thickness: 0.068,
        bend: 0.13,
        prototypeBadge: currentProtoId,
        labelOnBack: true,
        foilRepeat: [1.45, 2.05]
      });
      heroSpecimen.group.position.set(0.0, HERO_BASE_Y, 0.16);
      heroSpecimen.group.rotation.y = -0.12;
      exhibitGroup.add(heroSpecimen.group);
      exhibitDisposables.push(heroSpecimen);

      // Hero Plinth Index Plate seated cleanly on top of the circular basalt dais (outside inner recess, inside brass trim)
      const heroLabel = materials.createStudioPlinthLabel(
        heroVariant.code,
        protoMeta.shortLabel,
        { theme: 'dark', accent: true }
      );
      heroLabel.mesh.position.set(0.0, PEDESTAL_Y + 0.055 + 0.013, 0.85);
      heroLabel.mesh.rotation.y = -0.04;
      exhibitGroup.add(heroLabel.mesh);
      exhibitDisposables.push(heroLabel);

      // Window Profile Cross-Section clad in the chosen EXOFOL PX foil
      windowProfile = materials.createWindowProfileSection({
        variant: currentSampleId,
        length: 1.42,
        scale: 0.66
      });
      windowProfile.group.position.set(1.42, PEDESTAL_Y + 0.2525, -0.02);
      windowProfile.group.rotation.set(0.0, -0.52, 0.0);
      exhibitGroup.add(windowProfile.group);
      exhibitDisposables.push(windowProfile);

      // Left Companion 7016 Specimen (S01 trio callback, calm in raking light)
      const leftKey = companions[0] || 'a';
      const leftInfo = materials.getSampleVariant(leftKey);
      leftCompanion = materials.createFoilSpecimen({
        variant: leftKey,
        width: 0.86,
        height: 1.2,
        thickness: 0.062,
        bend: 0.1,
        prototypeBadge: null,
        labelOnBack: true,
        foilRepeat: [1.3, 1.85]
      });
      leftCompanion.group.position.set(-1.54, PEDESTAL_Y + 0.6, -0.52);
      leftCompanion.group.rotation.y = 0.34;
      exhibitGroup.add(leftCompanion.group);
      exhibitDisposables.push(leftCompanion);

      const leftLabel = materials.createStudioPlinthLabel(leftInfo.code, '', {
        theme: 'dark',
        accent: false
      });
      leftLabel.mesh.position.set(-1.42, PEDESTAL_Y + 0.013, 0.08);
      leftLabel.mesh.rotation.y = 0.26;
      exhibitGroup.add(leftLabel.mesh);
      exhibitDisposables.push(leftLabel);

      // Back-Right Companion 7016 Specimen (completes the 3 real 7016 finishes)
      const rightKey = companions[1] || 'c';
      const rightInfo = materials.getSampleVariant(rightKey);
      rightCompanion = materials.createFoilSpecimen({
        variant: rightKey,
        width: 0.82,
        height: 1.14,
        thickness: 0.06,
        bend: 0.1,
        prototypeBadge: null,
        labelOnBack: true,
        foilRepeat: [1.3, 1.8]
      });
      rightCompanion.group.position.set(1.94, PEDESTAL_Y + 0.57, -0.96);
      rightCompanion.group.rotation.y = -0.44;
      exhibitGroup.add(rightCompanion.group);
      exhibitDisposables.push(rightCompanion);

      const rightLabel = materials.createStudioPlinthLabel(rightInfo.code, '', {
        theme: 'dark',
        accent: false
      });
      rightLabel.mesh.position.set(1.74, PEDESTAL_Y + 0.013, -0.46);
      rightLabel.mesh.rotation.y = -0.34;
      exhibitGroup.add(rightLabel.mesh);
      exhibitDisposables.push(rightLabel);

      // Register Interactive 3D Targets
      stage.addInteractive(heroSpecimen.group, {
        id: 's10-hero-specimen',
        cursor: 'pointer',
        onHover(hovered) {
          heroHovered = hovered;
          syncHeroHighlight(store.get());
        },
        onClick: onHeroClick
      });

      stage.addInteractive(leftCompanion.group, {
        id: 's10-companion-left',
        cursor: 'pointer',
        onHover(hovered) {
          leftCompanion.setHighlight(hovered ? 'hover' : 'idle');
        },
        onClick: () => markPrompt(0)
      });

      stage.addInteractive(rightCompanion.group, {
        id: 's10-companion-right',
        cursor: 'pointer',
        onHover(hovered) {
          rightCompanion.setHighlight(hovered ? 'hover' : 'idle');
        },
        onClick: () => markPrompt(1)
      });

      stage.addInteractive(windowProfile.group, {
        id: 's10-window-profile',
        cursor: 'pointer',
        onClick: () => markPrompt(2)
      });

      syncHeroHighlight(store.get());
    }

    function syncHeroHighlight(state) {
      if (!heroSpecimen) return;
      if (state.s10Vote !== null && state.s10Vote !== undefined) {
        heroSpecimen.setHighlight(state.s10Vote === 2 ? 'correct' : 'selected');
      } else if (heroHovered) {
        heroSpecimen.setHighlight('hover');
      } else {
        heroSpecimen.setHighlight('idle');
      }
    }

    buildExhibit(initialState.selectedSampleId, initialState.selectedPrototypeId);

    // 3. Two Floating Architectural Skill Rings / Light Arcs (DT · 10 Copper & Inno · 11 Petrol)
    const ringsAnchor = new THREE.Group();
    ringsAnchor.position.set(0.0, 0.04, 0.16);
    stage.root.add(ringsAnchor);

    // DT · 10 Ring (Signal-Kupfer)
    const dtRingGroup = new THREE.Group();
    const dtBaseGeom = stage.track(new THREE.TorusGeometry(1.22, 0.013, 14, 96));
    const dtBaseMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: materials.STUDIO_COLORS.copper,
        emissive: 0x7a210f,
        emissiveIntensity: 0.34,
        roughness: 0.28,
        metalness: 0.72,
        transparent: true,
        opacity: 0.86
      })
    );
    const dtBaseMesh = new THREE.Mesh(dtBaseGeom, dtBaseMat);
    dtRingGroup.add(dtBaseMesh);

    const dtArcGeom = stage.track(new THREE.TorusGeometry(1.22, 0.023, 14, 48, Math.PI * 0.64));
    const dtArcMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0xf47a5c,
        emissive: 0xd64527,
        emissiveIntensity: 0.65,
        roughness: 0.22,
        metalness: 0.55
      })
    );
    const dtArcMesh = new THREE.Mesh(dtArcGeom, dtArcMat);
    dtRingGroup.add(dtArcMesh);

    const dtBeadGeom = stage.track(new THREE.SphereGeometry(0.042, 18, 18));
    const dtBead = new THREE.Mesh(dtBeadGeom, dtArcMat);
    dtBead.position.set(1.22, 0, 0);
    dtRingGroup.add(dtBead);
    ringsAnchor.add(dtRingGroup);

    // Inno · 11 Ring (Architektur-Petrol)
    const innoRingGroup = new THREE.Group();
    const innoBaseGeom = stage.track(new THREE.TorusGeometry(1.42, 0.012, 14, 96));
    const innoBaseMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: materials.STUDIO_COLORS.petrolBright,
        emissive: 0x0d4552,
        emissiveIntensity: 0.36,
        roughness: 0.3,
        metalness: 0.68,
        transparent: true,
        opacity: 0.84
      })
    );
    const innoBaseMesh = new THREE.Mesh(innoBaseGeom, innoBaseMat);
    innoRingGroup.add(innoBaseMesh);

    const innoArcGeom = stage.track(new THREE.TorusGeometry(1.42, 0.021, 14, 48, Math.PI * 0.58));
    const innoArcMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0x5ec6d8,
        emissive: 0x145c6b,
        emissiveIntensity: 0.68,
        roughness: 0.24,
        metalness: 0.52
      })
    );
    const innoArcMesh = new THREE.Mesh(innoArcGeom, innoArcMat);
    innoArcMesh.rotation.z = Math.PI * 0.82;
    innoRingGroup.add(innoArcMesh);

    const innoBeadGeom = stage.track(new THREE.SphereGeometry(0.04, 18, 18));
    const innoBead = new THREE.Mesh(innoBeadGeom, innoArcMat);
    innoBead.position.set(-1.42, 0, 0);
    innoRingGroup.add(innoBead);
    ringsAnchor.add(innoRingGroup);

    // Subtle interior rim accent light synced with selected impulse
    const accentLight = new THREE.PointLight(0xe6845e, 0.65, 5.5, 2.0);
    accentLight.position.set(0.0, 0.55, 0.92);
    stage.root.add(accentLight);

    // Animated choreography state
    let targets = getPromptRingTargets(initialState.s10PromptIndex, initialState.s10Vote);
    let curDtScale = targets.dtScale;
    let curInnoScale = targets.innoScale;
    let curDtRotX = targets.dtRotX;
    let curDtRotY = targets.dtRotY;
    let curDtRotZ = targets.dtRotZ;
    let curInnoRotX = targets.innoRotX;
    let curInnoRotY = targets.innoRotY;
    let curInnoRotZ = targets.innoRotZ;
    let curDtEmissive = targets.dtEmissive;
    let curInnoEmissive = targets.innoEmissive;
    let curHeroLift = targets.heroLift;
    const curAccentColor = new THREE.Color(targets.accentHex);
    const targetAccentColor = new THREE.Color(targets.accentHex);
    let curAccentIntensity = targets.accentIntensity;

    function applyStateTo3D(state, immediateCam = false) {
      if (state.selectedSampleId !== currentSampleId) {
        buildExhibit(state.selectedSampleId, state.selectedPrototypeId);
      } else if (state.selectedPrototypeId !== currentProtoId && heroSpecimen) {
        buildExhibit(state.selectedSampleId, state.selectedPrototypeId);
      }
      targets = getPromptRingTargets(state.s10PromptIndex, state.s10Vote);
      targetAccentColor.setHex(targets.accentHex);
      syncHeroHighlight(state);
      stage.setCamera({
        pos: targets.camPos,
        target: targets.camTarget,
        fov: 35,
        immediate: immediateCam
      });
    }

    applyStateTo3D(initialState, true);

    const unsubStore = store.subscribe((state, keys) => {
      if (
        keys.includes('s10PromptIndex') ||
        keys.includes('s10Vote') ||
        keys.includes('selectedSampleId') ||
        keys.includes('selectedPrototypeId')
      ) {
        applyStateTo3D(state, false);
      }
    });

    stage.onFrame((elapsed, dt, { reducedMotion }) => {
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 6.2);

      curDtScale += (targets.dtScale - curDtScale) * k;
      curInnoScale += (targets.innoScale - curInnoScale) * k;
      curDtRotX += (targets.dtRotX - curDtRotX) * k;
      curDtRotY += (targets.dtRotY - curDtRotY) * k;
      curDtRotZ += (targets.dtRotZ - curDtRotZ) * k;
      curInnoRotX += (targets.innoRotX - curInnoRotX) * k;
      curInnoRotY += (targets.innoRotY - curInnoRotY) * k;
      curInnoRotZ += (targets.innoRotZ - curInnoRotZ) * k;
      curDtEmissive += (targets.dtEmissive - curDtEmissive) * k;
      curInnoEmissive += (targets.innoEmissive - curInnoEmissive) * k;
      curHeroLift += (targets.heroLift - curHeroLift) * k;
      curAccentIntensity += (targets.accentIntensity - curAccentIntensity) * k;
      curAccentColor.lerp(targetAccentColor, k);

      const driftA = reducedMotion ? 0 : Math.sin(elapsed * 0.52) * 0.035;
      const driftB = reducedMotion ? 0 : Math.cos(elapsed * 0.44) * 0.032;
      const orbitA = reducedMotion ? 0.35 : elapsed * 0.24;
      const orbitB = reducedMotion ? -0.45 : -elapsed * 0.19;

      dtRingGroup.scale.setScalar(curDtScale);
      dtRingGroup.rotation.set(curDtRotX + driftA, curDtRotY, curDtRotZ);
      dtArcMesh.rotation.z = orbitA;
      dtBead.position.set(Math.cos(orbitA) * 1.22, Math.sin(orbitA) * 1.22, 0);

      innoRingGroup.scale.setScalar(curInnoScale);
      innoRingGroup.rotation.set(curInnoRotX + driftB, curInnoRotY, curInnoRotZ);
      innoArcMesh.rotation.z = Math.PI * 0.82 + orbitB;
      innoBead.position.set(Math.cos(orbitB + Math.PI) * 1.42, Math.sin(orbitB + Math.PI) * 1.42, 0);

      dtBaseMat.emissiveIntensity = curDtEmissive * 0.62;
      dtArcMat.emissiveIntensity = curDtEmissive;
      innoBaseMat.emissiveIntensity = curInnoEmissive * 0.62;
      innoArcMat.emissiveIntensity = curInnoEmissive;

      accentLight.color.copy(curAccentColor);
      accentLight.intensity = curAccentIntensity;

      if (heroSpecimen) {
        const hoverBoost = heroHovered ? 0.025 : 0;
        const breathe = reducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.012;
        heroSpecimen.group.position.y = HERO_BASE_Y + curHeroLift + hoverBoost + breathe;
      }
    });

    return () => {
      unsubStore();
      disposeExhibit();
    };
  },

  mountUI(overlay, ctx) {
    const { el, store, showToast } = ctx;
    const removeScopedStyles = ensureScopedStyles();

    // Top Hero Header (calm, dignified, strict word-count discipline: 22 words on initial stage)
    const dtChip = el(
      'span',
      {
        class: 'skill-chip skill-chip--dt',
        title: 'NextSkills Profil 10: Design-Thinking-Kompetenz'
      },
      el('span', { class: 'skill-chip__dot', 'aria-hidden': 'true' }),
      'Design Thinking · 10',
      el('span', { class: 's10-skill-sep', 'aria-hidden': 'true' }, '·'),
      el('span', { class: 's10-skill-verb' }, 'Verstehen')
    );

    const innoChip = el(
      'span',
      {
        class: 'skill-chip skill-chip--inno',
        title: 'NextSkills Profil 11: Innovationskompetenz'
      },
      el('span', { class: 'skill-chip__dot', 'aria-hidden': 'true' }),
      'Innovation · 11',
      el('span', { class: 's10-skill-sep', 'aria-hidden': 'true' }, '·'),
      el('span', { class: 's10-skill-verb' }, 'Wagen')
    );

    const headEl = el(
      'div',
      { class: 'slide-head' },
      el('p', { class: 'slide-kicker' }, 'Transfer · Ihre Runde'),
      el('h1', { class: 'slide-title slide-title--hero' }, 'Wo startet Ihr nächstes Experiment?'),
      el('div', { class: 'skill-row s10-synthesis' }, dtChip, innoChip)
    );

    // Single Quiet Transfer Statement Pill (appears on impulse click / 3D mark)
    const statementDot = el('span', { class: 's10-statement__dot', 'aria-hidden': 'true' });
    const statementText = el('span', { class: 's10-statement__text' }, '');
    const statementMark = el('span', { class: 's10-statement__mark', 'aria-hidden': 'true' }, '✓');
    const statementPill = el(
      'div',
      {
        class: 's10-statement',
        role: 'status',
        'aria-live': 'polite',
        hidden: true,
        'aria-hidden': 'true'
      },
      statementDot,
      statementText,
      statementMark
    );

    // 3 Short Impulse Pills (1 Annahme prüfen · 2 Klein testen · 3 Pilot wagen)
    const promptButtons = TRANSFER_PROMPTS.map((item) => {
      const extraClass =
        item.skill === 'inno'
          ? 'pill-control--inno'
          : item.skill === 'both'
            ? 's10-prompt-btn--both'
            : '';

      return el(
        'button',
        {
          type: 'button',
          class: ['pill-control', 'pill-control--sm', 's10-prompt-btn', extraClass],
          dataset: { num: item.num, prompt: String(item.index) },
          'aria-pressed': 'false',
          title: `${item.tag}: ${item.question}`,
          onClick: () => {
            const st = store.get();
            if (st.s10Vote === item.index) {
              store.set({ s10Vote: null });
            } else {
              store.set({ s10PromptIndex: item.index, s10Vote: item.index });
            }
          }
        },
        item.pillLabel
      );
    });

    const choiceStrip = el(
      'div',
      {
        class: 'choice-strip',
        role: 'group',
        'aria-label': 'Transfer-Impuls für die Jury wählen'
      },
      promptButtons
    );

    // Discreet Restart Button for next Jury Round / Live Demo
    const restartBtn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--sm pill-control--ghost s10-reset-btn',
        title: 'Präsentation neu starten und Auswahl zurücksetzen',
        'aria-label': 'Neu starten',
        onClick: () => {
          store.resetAll({ goToFirst: true });
          store.goTo(0);
          showToast('Präsentation neu gestartet');
        }
      },
      el('span', { 'aria-hidden': 'true' }, '↺'),
      'Neustart'
    );

    const dockEl = el(
      'div',
      { class: 'slide-dock' },
      statementPill,
      el('div', { class: 's10-action-row' }, choiceStrip, restartBtn)
    );

    overlay.appendChild(headEl);
    overlay.appendChild(dockEl);

    function syncUI(state) {
      const voted = state.s10Vote;
      const hasVote = voted !== null && voted !== undefined && TRANSFER_PROMPTS[voted];

      promptButtons.forEach((btn, idx) => {
        const active = hasVote && voted === idx;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      if (hasVote) {
        const prompt = TRANSFER_PROMPTS[voted];
        statementPill.hidden = false;
        statementPill.setAttribute('aria-hidden', 'false');
        statementPill.dataset.skill = prompt.skill;
        statementText.textContent = prompt.question;
      } else {
        statementPill.hidden = true;
        statementPill.setAttribute('aria-hidden', 'true');
        statementText.textContent = '';
      }
    }

    syncUI(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('s10PromptIndex') || keys.includes('s10Vote')) {
        syncUI(state);
      }
    });

    return () => {
      unsub();
      removeScopedStyles();
    };
  },

  renderFallback2D(container, ctx) {
    const { el, store, prototypes } = ctx;

    const sceneWrap = el('div', { class: 'fallback-scene' });
    const svg = createSvgNode('svg', {
      viewBox: '0 0 880 460',
      role: 'img',
      'aria-label': 'Schlussmotiv: Gewählte EXOFOL-PX-7016-Musterkarte mit Prototyp, Fensterprofil und Kompetenzringen Profil 10 und 11'
    });
    sceneWrap.appendChild(svg);
    container.appendChild(sceneWrap);

    function render(state) {
      while (svg.firstChild) svg.removeChild(svg.firstChild);

      const heroKey = state.selectedSampleId || 'b';
      const protoId = state.selectedPrototypeId || 'tactile-tab';
      const heroSample = getSampleByKey(heroKey);
      const companions = getCompanion7016Keys(heroKey).map((k) => getSampleByKey(k));
      const protoMeta = prototypes?.[protoId] || { shortLabel: 'Prototyp' };
      const voted = state.s10Vote;
      const hasVote = voted !== null && voted !== undefined;
      const focusIdx = hasVote ? voted : state.s10PromptIndex;

      const lightShiftX = Math.max(-120, Math.min(120, (state.lightAzimuth || -1.12) * 90));

      // Definitions
      const defs = createSvgNode('defs');

      // Warm raking studio radial glow
      const bgGlow = createSvgNode('radialGradient', {
        id: 's10-bg-glow',
        cx: `${50 + lightShiftX * 0.14}%`,
        cy: '42%',
        r: '56%'
      });
      bgGlow.appendChild(createSvgNode('stop', { offset: '0%', 'stop-color': '#353c45', 'stop-opacity': '0.52' }));
      bgGlow.appendChild(createSvgNode('stop', { offset: '62%', 'stop-color': '#181c22', 'stop-opacity': '0.18' }));
      bgGlow.appendChild(createSvgNode('stop', { offset: '100%', 'stop-color': '#0c0e12', 'stop-opacity': '0' }));
      defs.appendChild(bgGlow);

      // Raking foil sheen gradient
      const foilGrad = createSvgNode('linearGradient', {
        id: 's10-hero-foil',
        x1: `${Math.max(0, 18 - lightShiftX * 0.15)}%`,
        y1: '8%',
        x2: `${Math.min(100, 88 - lightShiftX * 0.12)}%`,
        y2: '94%'
      });
      foilGrad.appendChild(createSvgNode('stop', { offset: '0%', 'stop-color': '#3a4149' }));
      foilGrad.appendChild(createSvgNode('stop', { offset: '44%', 'stop-color': heroSample.pbrHints?.baseHex || '#2f353b' }));
      foilGrad.appendChild(createSvgNode('stop', { offset: '100%', 'stop-color': '#1d2228' }));
      defs.appendChild(foilGrad);

      // Basalt plinth gradient
      const plinthGrad = createSvgNode('linearGradient', { id: 's10-plinth', x1: '0%', y1: '0%', x2: '0%', y2: '100%' });
      plinthGrad.appendChild(createSvgNode('stop', { offset: '0%', 'stop-color': '#232830' }));
      plinthGrad.appendChild(createSvgNode('stop', { offset: '100%', 'stop-color': '#12151a' }));
      defs.appendChild(plinthGrad);

      // Copper & Petrol arc gradients
      const dtGrad = createSvgNode('linearGradient', { id: 's10-dt-arc', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
      dtGrad.appendChild(createSvgNode('stop', { offset: '0%', 'stop-color': '#f47d5e' }));
      dtGrad.appendChild(createSvgNode('stop', { offset: '100%', 'stop-color': '#d64527' }));
      defs.appendChild(dtGrad);

      const innoGrad = createSvgNode('linearGradient', { id: 's10-inno-arc', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
      innoGrad.appendChild(createSvgNode('stop', { offset: '0%', 'stop-color': '#5bc2d4' }));
      innoGrad.appendChild(createSvgNode('stop', { offset: '100%', 'stop-color': '#145c6b' }));
      defs.appendChild(innoGrad);

      // Subtle glass gradient for window profile
      const glassGrad = createSvgNode('linearGradient', { id: 's10-glass', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
      glassGrad.appendChild(createSvgNode('stop', { offset: '0%', 'stop-color': '#cfe6e3', 'stop-opacity': '0.45' }));
      glassGrad.appendChild(createSvgNode('stop', { offset: '100%', 'stop-color': '#7ba9b2', 'stop-opacity': '0.16' }));
      defs.appendChild(glassGrad);

      svg.appendChild(defs);

      // Ambient Studio Glow
      svg.appendChild(createSvgNode('ellipse', { cx: 440, cy: 224, rx: 390, ry: 185, fill: 'url(#s10-bg-glow)' }));

      // Dark Basalt Studio Pedestal
      const plinth = createSvgNode('g');
      plinth.appendChild(
        createSvgNode('polygon', {
          points: '76,348 804,348 846,412 34,412',
          fill: 'url(#s10-plinth)',
          stroke: 'rgba(244,241,235,0.12)',
          'stroke-width': '1.2'
        })
      );
      plinth.appendChild(
        createSvgNode('line', {
          x1: 112,
          y1: 392,
          x2: 768,
          y2: 392,
          stroke: '#d64527',
          'stroke-width': '1.8',
          'stroke-opacity': '0.72'
        })
      );
      // Central elevated dais ellipse
      plinth.appendChild(
        createSvgNode('ellipse', {
          cx: 440,
          cy: 358,
          rx: 122,
          ry: 20,
          fill: '#161a20',
          stroke: 'rgba(184,155,114,0.45)',
          'stroke-width': '1.2'
        })
      );
      svg.appendChild(plinth);

      // Concentric Architectural Rings (DT · 10 Copper & Inno · 11 Petrol) — exact SVG center-origin transform
      const dtScale = hasVote ? (focusIdx === 0 ? 0.87 : focusIdx === 1 ? 0.88 : 0.95) : 1.04;
      const innoScale = hasVote ? (focusIdx === 2 ? 0.87 : focusIdx === 1 ? 0.91 : 0.99) : 1.07;
      const dtOpacity = hasVote ? (focusIdx === 2 ? 0.45 : 0.96) : 0.76;
      const innoOpacity = hasVote ? (focusIdx === 0 ? 0.45 : 0.96) : 0.76;

      const innoRing = createSvgNode('g', {
        transform: `translate(440 232) scale(${innoScale}) translate(-440 -232)`,
        opacity: innoOpacity
      });
      innoRing.appendChild(
        createSvgNode('ellipse', {
          cx: 440,
          cy: 232,
          rx: 248,
          ry: 96,
          fill: 'none',
          stroke: 'url(#s10-inno-arc)',
          'stroke-width': hasVote && focusIdx !== 0 ? '2.8' : '1.7',
          'stroke-dasharray': '12 7',
          transform: 'rotate(-10 440 232)'
        })
      );
      innoRing.appendChild(
        createSvgNode('circle', {
          cx: 676,
          cy: 196,
          r: hasVote && focusIdx === 2 ? 7 : 5,
          fill: '#4bb5c8'
        })
      );
      const innoRingLabel = createSvgNode('text', {
        x: 690,
        y: 199,
        fill: '#4bb5c8',
        'font-family': 'SF Mono, Menlo, Consolas, monospace',
        'font-size': '10.5',
        'font-weight': '700'
      });
      innoRingLabel.textContent = 'Inno · 11';
      innoRing.appendChild(innoRingLabel);
      svg.appendChild(innoRing);

      const dtRing = createSvgNode('g', {
        transform: `translate(440 232) scale(${dtScale}) translate(-440 -232)`,
        opacity: dtOpacity
      });
      dtRing.appendChild(
        createSvgNode('ellipse', {
          cx: 440,
          cy: 232,
          rx: 204,
          ry: 82,
          fill: 'none',
          stroke: 'url(#s10-dt-arc)',
          'stroke-width': hasVote && focusIdx !== 2 ? '3.0' : '1.8',
          transform: 'rotate(11 440 232)'
        })
      );
      dtRing.appendChild(
        createSvgNode('circle', {
          cx: 240,
          cy: 196,
          r: hasVote && focusIdx === 0 ? 7 : 5,
          fill: '#f06a4d'
        })
      );
      const dtRingLabel = createSvgNode('text', {
        x: 226,
        y: 199,
        'text-anchor': 'end',
        fill: '#f06a4d',
        'font-family': 'SF Mono, Menlo, Consolas, monospace',
        'font-size': '10.5',
        'font-weight': '700'
      });
      dtRingLabel.textContent = 'DT · 10';
      dtRing.appendChild(dtRingLabel);
      svg.appendChild(dtRing);

      // Left Companion 7016 Specimen (click -> Impulse 0 Beobachtung)
      const leftSample = companions[0] || getSampleByKey('a');
      const leftG = createSvgNode('g');
      leftG.appendChild(
        createSvgNode('rect', {
          x: 146,
          y: 162,
          width: 112,
          height: 176,
          rx: 9,
          fill: leftSample.pbrHints?.baseHex || '#2f353b',
          stroke: 'rgba(244,241,235,0.2)',
          'stroke-width': '1.2'
        })
      );
      // Fine grain lines for embossed texture cue
      for (let gx = 158; gx <= 246; gx += 11) {
        leftG.appendChild(
          createSvgNode('line', {
            x1: gx,
            y1: 170,
            x2: gx,
            y2: 330,
            stroke: 'rgba(255,255,255,0.055)',
            'stroke-width': '1'
          })
        );
      }
      leftG.appendChild(
        createSvgNode('rect', {
          x: 168,
          y: 344,
          width: 68,
          height: 22,
          rx: 4,
          fill: '#232831',
          stroke: 'rgba(244,241,235,0.22)'
        })
      );
      const leftTxt = createSvgNode('text', {
        x: 202,
        y: 359,
        'text-anchor': 'middle',
        fill: '#d5dae0',
        'font-family': 'SF Mono, Menlo, Consolas, monospace',
        'font-size': '10.5',
        'font-weight': '700'
      });
      leftTxt.textContent = leftSample.caseCode;
      leftG.appendChild(leftTxt);
      makeSvgInteractive(leftG, `${leftSample.officialNameDe}: Impuls 1 Annahme prüfen`, () => {
        store.set({ s10PromptIndex: 0, s10Vote: 0 });
      });
      svg.appendChild(leftG);

      // Back-Right Companion 7016 Specimen (click -> Impulse 1 Prototyp)
      const rightSample = companions[1] || getSampleByKey('c');
      const rightG = createSvgNode('g');
      rightG.appendChild(
        createSvgNode('rect', {
          x: 696,
          y: 174,
          width: 98,
          height: 158,
          rx: 9,
          fill: rightSample.pbrHints?.baseHex || '#2c3238',
          stroke: 'rgba(244,241,235,0.18)',
          'stroke-width': '1.2'
        })
      );
      rightG.appendChild(
        createSvgNode('rect', {
          x: 712,
          y: 338,
          width: 66,
          height: 21,
          rx: 4,
          fill: '#232831',
          stroke: 'rgba(244,241,235,0.2)'
        })
      );
      const rightTxt = createSvgNode('text', {
        x: 745,
        y: 352,
        'text-anchor': 'middle',
        fill: '#d5dae0',
        'font-family': 'SF Mono, Menlo, Consolas, monospace',
        'font-size': '10',
        'font-weight': '700'
      });
      rightTxt.textContent = rightSample.caseCode;
      rightG.appendChild(rightTxt);
      makeSvgInteractive(rightG, `${rightSample.officialNameDe}: Impuls 2 Klein testen`, () => {
        store.set({ s10PromptIndex: 1, s10Vote: 1 });
      });
      svg.appendChild(rightG);

      // Window Profile Cross-Section (click -> Impulse 2 Pilot)
      const winG = createSvgNode('g', { transform: 'translate(556, 206)' });
      // Double Glazing Panes
      winG.appendChild(
        createSvgNode('rect', {
          x: 18,
          y: 4,
          width: 11,
          height: 82,
          rx: 2,
          fill: 'url(#s10-glass)',
          stroke: 'rgba(207,230,227,0.55)',
          'stroke-width': '1'
        })
      );
      winG.appendChild(
        createSvgNode('rect', {
          x: 34,
          y: 4,
          width: 11,
          height: 82,
          rx: 2,
          fill: 'url(#s10-glass)',
          stroke: 'rgba(207,230,227,0.55)',
          'stroke-width': '1'
        })
      );
      // Multi-chamber uPVC core
      winG.appendChild(
        createSvgNode('path', {
          d: 'M6,82 L54,82 L54,56 L92,56 L92,82 L114,82 L114,142 L6,142 Z',
          fill: '#d8d3ca',
          stroke: '#8a9199',
          'stroke-width': '1.2'
        })
      );
      // Interior insulation chambers
      winG.appendChild(createSvgNode('rect', { x: 16, y: 94, width: 34, height: 34, rx: 3, fill: '#2a3038' }));
      winG.appendChild(createSvgNode('rect', { x: 58, y: 94, width: 42, height: 34, rx: 3, fill: '#2a3038' }));
      winG.appendChild(createSvgNode('rect', { x: 60, y: 64, width: 24, height: 22, rx: 2, fill: '#2a3038' }));
      // Laminated EXOFOL PX 7016 exterior foil cladding
      winG.appendChild(
        createSvgNode('rect', {
          x: 4,
          y: 138,
          width: 114,
          height: 11,
          rx: 3,
          fill: heroSample.pbrHints?.baseHex || '#2f353b',
          stroke: '#f06a4d',
          'stroke-opacity': hasVote && focusIdx === 2 ? '0.85' : '0.3',
          'stroke-width': '1.2'
        })
      );
      winG.appendChild(
        createSvgNode('rect', {
          x: 108,
          y: 82,
          width: 10,
          height: 67,
          rx: 3,
          fill: heroSample.pbrHints?.baseHex || '#2f353b'
        })
      );
      makeSvgInteractive(winG, 'Fensterprofil: Impuls 3 Pilot wagen', () => {
        store.set({ s10PromptIndex: 2, s10Vote: 2 });
      });
      svg.appendChild(winG);

      // Centerpiece Hero 7016 Specimen WITH Active Prototype Attachment
      const heroY = hasVote ? 104 : 112;
      const heroG = createSvgNode('g');
      // Soft drop shadow
      heroG.appendChild(
        createSvgNode('ellipse', {
          cx: 440,
          cy: 356,
          rx: 78,
          ry: 11,
          fill: 'rgba(0,0,0,0.52)'
        })
      );
      // Carrier edge + foil face
      heroG.appendChild(
        createSvgNode('rect', {
          x: 364,
          y: heroY,
          width: 152,
          height: 228,
          rx: 12,
          fill: 'url(#s10-hero-foil)',
          stroke: hasVote
            ? focusIdx === 2
              ? '#4bb5c8'
              : '#f06a4d'
            : 'rgba(244,241,235,0.28)',
          'stroke-width': hasVote ? '2.2' : '1.4'
        })
      );
      // Diagonal architectural raking highlight streak
      heroG.appendChild(
        createSvgNode('polygon', {
          points: `374,${heroY + 12} 418,${heroY + 12} 394,${heroY + 216} 374,${heroY + 216}`,
          fill: 'rgba(255,244,226,0.08)'
        })
      );

      // Prototype Attachment Anchor matching state.selectedPrototypeId
      const notches = heroSample.pbrHints?.notchCount || 2;
      if (protoId === 'tactile-tab') {
        heroG.appendChild(
          createSvgNode('rect', {
            x: 454,
            y: heroY + 18,
            width: 82,
            height: 54,
            rx: 5,
            fill: '#faf7f2',
            stroke: '#d64527',
            'stroke-width': '1.2'
          })
        );
        heroG.appendChild(
          createSvgNode('rect', {
            x: 454,
            y: heroY + 18,
            width: 82,
            height: 15,
            rx: 4,
            fill: '#d64527'
          })
        );
        const tabCode = createSvgNode('text', {
          x: 462,
          y: heroY + 50,
          fill: '#1a1e24',
          'font-family': 'SF Mono, Menlo, Consolas, monospace',
          'font-size': '12',
          'font-weight': '700'
        });
        tabCode.textContent = heroSample.caseCode;
        heroG.appendChild(tabCode);
        for (let i = 0; i < notches; i++) {
          heroG.appendChild(
            createSvgNode('rect', {
              x: 525 - i * 8,
              y: heroY + 56,
              width: 4,
              height: 11,
              rx: 1.5,
              fill: '#d64527'
            })
          );
        }
      } else if (protoId === 'edge-code') {
        heroG.appendChild(
          createSvgNode('rect', {
            x: 512,
            y: heroY + 22,
            width: 14,
            height: 182,
            rx: 4,
            fill: '#d64527'
          })
        );
        for (let i = 0; i < notches; i++) {
          heroG.appendChild(
            createSvgNode('rect', {
              x: 522,
              y: heroY + 40 + i * 24,
              width: 9,
              height: 11,
              rx: 2,
              fill: '#f4f1eb'
            })
          );
        }
      } else if (protoId === 'compare-card') {
        heroG.appendChild(
          createSvgNode('rect', {
            x: 360,
            y: heroY + 152,
            width: 160,
            height: 62,
            rx: 5,
            fill: '#f4f1eb'
          })
        );
        heroG.appendChild(
          createSvgNode('rect', {
            x: 368,
            y: heroY + 160,
            width: 66,
            height: 36,
            rx: 3,
            fill: '#2c3238'
          })
        );
        heroG.appendChild(
          createSvgNode('rect', {
            x: 439,
            y: heroY + 158,
            width: 3,
            height: 44,
            fill: '#d64527'
          })
        );
        const cmpTxt = createSvgNode('text', {
          x: 450,
          y: heroY + 178,
          fill: '#d64527',
          'font-family': 'SF Mono, Menlo, Consolas, monospace',
          'font-size': '11.5',
          'font-weight': '700'
        });
        cmpTxt.textContent = heroSample.caseCode;
        heroG.appendChild(cmpTxt);
        for (let i = 0; i < 4; i++) {
          heroG.appendChild(
            createSvgNode('rect', {
              x: 450 + i * 15,
              y: heroY + 190,
              width: 10,
              height: 7,
              rx: 1.5,
              fill: i < notches ? '#d64527' : 'rgba(26,30,36,0.2)'
            })
          );
        }
      }

      // Hero Plinth Index Plate
      heroG.appendChild(
        createSvgNode('rect', {
          x: 382,
          y: 356,
          width: 116,
          height: 32,
          rx: 5,
          fill: '#d64527'
        })
      );
      const heroPlinthCode = createSvgNode('text', {
        x: 440,
        y: 371,
        'text-anchor': 'middle',
        fill: '#faf8f4',
        'font-family': 'SF Mono, Menlo, Consolas, monospace',
        'font-size': '11.5',
        'font-weight': '700'
      });
      heroPlinthCode.textContent = heroSample.caseCode;
      heroG.appendChild(heroPlinthCode);

      const heroPlinthSub = createSvgNode('text', {
        x: 440,
        y: 383,
        'text-anchor': 'middle',
        fill: 'rgba(250,248,244,0.88)',
        'font-family': 'Helvetica Neue, Arial, sans-serif',
        'font-size': '8.5',
        'font-weight': '600'
      });
      heroPlinthSub.textContent = protoMeta.shortLabel;
      heroG.appendChild(heroPlinthSub);

      makeSvgInteractive(
        heroG,
        `${heroSample.officialNameDe} mit ${protoMeta.shortLabel}: Jury-Markierung setzen oder wechseln`,
        () => {
          const st = store.get();
          if (st.s10Vote === null || st.s10Vote !== st.s10PromptIndex) {
            store.set({ s10PromptIndex: st.s10PromptIndex, s10Vote: st.s10PromptIndex });
          } else {
            const nextIdx = (st.s10PromptIndex + 1) % TRANSFER_PROMPTS.length;
            store.set({ s10PromptIndex: nextIdx, s10Vote: nextIdx });
          }
        }
      );
      svg.appendChild(heroG);
    }

    render(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('selectedSampleId') ||
        keys.includes('selectedPrototypeId') ||
        keys.includes('s10PromptIndex') ||
        keys.includes('s10Vote') ||
        keys.includes('lightAzimuth') ||
        keys.includes('lightElevation')
      ) {
        render(state);
      }
    });

    return () => {
      unsub();
    };
  },

  notes: {
    epistemicNote:
      'Transferübung — offene Reflexion für den eigenen Arbeitsalltag der Jury mit visuellem Rückbezug auf den fiktiven Übungsfall (S01).',
    keyMessage:
      'Design Thinking (Profil 10) öffnet Perspektiven und prüft Prototypen; Innovationskompetenz (Profil 11) verankert Experimentierbereitschaft und Lernen im Betrieb.',
    spokenPrompt: [
      '„Zu Beginn lagen drei dunkle 7016-Muster anonym und verwechselbar im Streiflicht. Jetzt steht unsere gewählte Musterkarte mit Prototyp klar erkennbar vor uns — und genau damit geben wir die letzte Runde an Sie.“',
      '„Ganz ohne Handy, einfach per kurzem Handzeichen: Welcher dieser drei Einstiege ist in Ihrem eigenen Arbeitsbereich gerade am spannendsten — eine Annahme prüfen, morgen klein testen oder einen lernenden Pilot wagen?“',
      '„Darf ich ein bis zwei kurze Stimmen aus Ihrer Runde einholen: Wo könnte so ein kleines, risikoarmes Experiment bei Ihnen konkret beginnen?“',
      '„Genau in diesem Zusammenspiel aus Verstehen (Profil 10) und verantwortetem Wagen (Profil 11) werden Future Skills als Handlungsfähigkeit greifbar. Wir freuen uns auf Ihre Fragen und Ihre Rückmeldung.“'
    ],
    interactionCue:
      '2-Minuten-Transferübung im Raum: 1) Die drei kurzen Einstiege (1 Annahme prüfen · 2 Klein testen · 3 Pilot wagen) per Handzeichen in der RENOLIT-Jury abfragen. 2) Den meistgewählten Impuls am Pult anklicken (oder direkt auf die 3D-Musterkarte bzw. das Fensterprofil klicken): Beide Kompetenz-Ringe ziehen sich zusammen und öffnen genau die passende Leitfrage als ruhiges Statement. 3) Ein bis zwei kurze Stimmen aus der Runde einholen, wertschätzend spiegeln und ruhig ins Q&A überleiten. Über „Neustart“ (oder Taste R) startet die Demo jederzeit sauber wieder auf S01.',
    resolution:
      'Synthese beider Future-Skills-Profile im Cluster „Individuell objektbezogen“: Profil 10 (Design-Thinking-Kompetenz) steht für offene Perspektivwechsel, Stakeholder-Einbindung und testreife Prototypen (laut Fußnote 4 im NextSkills-Originalprofil nicht in der Delphi-Befragung miterhoben). Profil 11 (Innovationskompetenz; NextSkills-Delphi Mittelwert 4,3 von 5, SD 0,75) steht für ein „experimental mindset“, Fehlertoleranz („Fail Forward“) und das Mitgestalten der Organisation als Innovationsökosystem. Zusammen bilden Kompetenzen, Haltung und Handlungsfähigkeit (BA3000, S. 39) den Kern praxistauglicher Future Skills.',
    timingAndHandoff:
      'Flexibler Richtwert: ca. 1,5–2 Min. für Handzeichen und 1–2 Jury-Stimmen, danach nahtlose Öffnung für das gemeinsame Q&A mit dem gesamten Präsentationsteam.',
    factVsCase:
      'Transferübung: Offene, respektvolle Impulsfragen ohne Belehrung, ohne vorweggenommene Bewertung und ohne Behauptung realer Abläufe oder Probleme bei RENOLIT. Belegte Basis: Unterscheidung von Profil 10 & 11 (NextSkills), Future-Skills-Verständnis (BA3000, S. 39), Applied-Transferformat mit Unternehmensvertretenden als Lernende & Jury (BA3000, S. 18) sowie Prüfungsleistung aus Teampräsentation und individuellem Beitrag ohne erfundene Bewertungsregeln (BA3000, S. 22). Übungsfall-Klammer: Das 3D-Schlussbild zitiert das schematische Materialmodell aus S01.',
    sourceIds: ['ba3000-s18', 'ba3000-s22', 'ba3000-s39', 'nextskills-10', 'nextskills-11']
  }
};
