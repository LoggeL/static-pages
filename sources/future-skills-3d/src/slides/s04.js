/**
 * Folie S04 — Design-Thinking-Kompetenz (Profil 10) & Echter 3D-Perspektivwechsel
 * BA3000 Future Skills & Tools (Hochschule Worms) — „Welches Grau war’s?“
 *
 * Derselbe Beratungstisch aus zwei realen Blickwinkeln (~125° Kamera-Orbit):
 *   - 'kundin'   (Zuhause am Fenster): Fensterprofil + lose Karte + dunkle Vorderseiten — ohne Code-Anker
 *   - 'beratung' (Am Musterpult):      geordneter 3er-Musterständer mit sichtbaren Rückseiten-Prägecodes
 */

import * as THREE from 'three';
import {
  FUTURE_SKILLS_PROFILES,
  RENOLIT_EXOFOL_FACTS,
  getSampleByKey
} from '../data/verified-sources.js';

const HMW_QUESTIONS = Object.freeze([
  {
    index: 0,
    focus: 'Kundin',
    ariaLabel: 'Frage 1: Fokus Kundin',
    text: '„Wie erkennen Laien ihre Fläche sicher im Alltag?“'
  },
  {
    index: 1,
    focus: 'Haptik & Licht',
    ariaLabel: 'Frage 2: Fokus Haptik und Licht',
    text: '„Wie bleibt die Prägung auch ohne Fachcode merkbar?“'
  },
  {
    index: 2,
    focus: 'Übergabe',
    ariaLabel: 'Frage 3: Fokus Übergabe',
    text: '„Wie übersteht die Wahl den Wechsel vom Studio nach Hause?“'
  }
]);

// ~125° real architectural orbit around the consultation table center (2.18 rad = 124.9°)
const THETA_KUNDIN = -0.82;
const THETA_BERATUNG = 1.36;
const TABLE_CENTER = Object.freeze({ x: 0, y: -0.22, z: 0 });
const RACK_KEYS = Object.freeze(['a', 'b', 'c']);

function isCompactViewport() {
  return typeof window !== 'undefined' && window.innerWidth <= 820;
}

/**
 * Computes a clean orbital camera pose at azimuth `theta` around TABLE_CENTER.
 * On desktop (`split-left`), shifts both camera and look-target left along the camera's
 * right axis so the 3D table stays unobstructed in the right 62% open studio space.
 */
function computeCameraPose(theta, compact = false) {
  const t = THREE.MathUtils.clamp(
    (theta - THETA_KUNDIN) / (THETA_BERATUNG - THETA_KUNDIN),
    0,
    1
  );
  const baseDist = THREE.MathUtils.lerp(5.75, 5.65, t);
  const dist = compact ? baseDist * 1.12 : baseDist;
  const height = THREE.MathUtils.lerp(1.52, 1.44, t);
  const targetY = compact ? TABLE_CENTER.y + 0.30 : TABLE_CENTER.y;
  const shift = compact ? 0 : THREE.MathUtils.lerp(0.94, 0.90, t);

  // Horizontal right vector for camera looking toward origin from (sin(theta), cos(theta))
  const rightX = Math.cos(theta);
  const rightZ = -Math.sin(theta);

  const tx = TABLE_CENTER.x - rightX * shift;
  const tz = TABLE_CENTER.z - rightZ * shift;

  const px = tx + Math.sin(theta) * dist;
  const pz = tz + Math.cos(theta) * dist;

  return {
    pos: [px, height, pz],
    target: [tx, targetY, tz],
    fov: 35
  };
}

function getLooseVariantKey(selectedSampleId) {
  return selectedSampleId === 'c' ? 'b' : 'c';
}

function getHighlightRackKey(selectedSampleId) {
  return RACK_KEYS.includes(selectedSampleId) ? selectedSampleId : 'b';
}

const INITIAL_CAMERA = computeCameraPose(THETA_KUNDIN, false);

export default {
  id: 's04',
  navLabel: 'Perspektivwechsel',
  theme: 'light',
  layout: 'split-left',
  epistemic: 'modell',
  skills: ['dt'],
  lightDrag: true,
  defaultLightPreset: 'daylight',
  camera: INITIAL_CAMERA,

  mount3D(stage, ctx) {
    const { materials, store } = ctx;
    const initialState = store.get();
    const copperHex = materials.STUDIO_COLORS.copper;
    const brassHex = materials.STUDIO_COLORS.brass;

    const TABLE_TOP_Y = -0.76;

    // 1. Honed Limestone Consultation Table
    const pedestal = stage.track(
      materials.createStudioPedestal({
        theme: 'light',
        width: 4.3,
        depth: 3.3,
        thickness: 0.22,
        inlayLine: false
      })
    );
    pedestal.group.position.set(0, TABLE_TOP_Y, 0);
    stage.root.add(pedestal.group);

    // 2. Subtle Copper Sightline Division & Handover Bridge on the Table
    const dividerGeom = stage.track(new THREE.BoxGeometry(0.022, 0.006, 2.94));
    const dividerMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: copperHex,
        roughness: 0.34,
        metalness: 0.45,
        emissive: copperHex,
        emissiveIntensity: 0.08
      })
    );
    const dividerLine = new THREE.Mesh(dividerGeom, dividerMat);
    dividerLine.position.set(-0.02, TABLE_TOP_Y + 0.003, 0);
    dividerLine.rotation.y = -0.07;
    stage.root.add(dividerLine);

    // Subtle handover bridge bar connecting Beratung rack -> Kundin window (highlights on HMW 2)
    const bridgeGeom = stage.track(new THREE.BoxGeometry(1.52, 0.008, 0.026));
    const bridgeMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: copperHex,
        roughness: 0.3,
        metalness: 0.38,
        emissive: copperHex,
        emissiveIntensity: 0.05,
        transparent: true,
        opacity: 0.28
      })
    );
    const bridgeBar = new THREE.Mesh(bridgeGeom, bridgeMat);
    bridgeBar.position.set(0.04, TABLE_TOP_Y + 0.004, 0.32);
    bridgeBar.rotation.y = -0.34;
    stage.root.add(bridgeBar);

    // Subtle architectural viewpoint corner markers on table rim
    const markerGeom = stage.track(new THREE.CylinderGeometry(0.055, 0.062, 0.014, 24));
    const kundinMarkerMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: copperHex,
        roughness: 0.35,
        metalness: 0.3,
        emissive: copperHex,
        emissiveIntensity: 0.12
      })
    );
    const beratungMarkerMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: brassHex,
        roughness: 0.42,
        metalness: 0.45,
        emissive: copperHex,
        emissiveIntensity: 0
      })
    );
    const kundinMarker = new THREE.Mesh(markerGeom, kundinMarkerMat);
    kundinMarker.position.set(-1.76, TABLE_TOP_Y + 0.008, 1.32);
    stage.root.add(kundinMarker);

    const beratungMarker = new THREE.Mesh(markerGeom, beratungMarkerMat);
    beratungMarker.position.set(1.82, TABLE_TOP_Y + 0.008, 0.24);
    stage.root.add(beratungMarker);

    // 3. Kundenseite (-X): Angled Window Profile Section + Loose Comparison Card
    const windowAnchor = new THREE.Group();
    windowAnchor.name = 's04-window-anchor';
    const WINDOW_BASE_POS = new THREE.Vector3(-1.02, TABLE_TOP_Y + 0.342, -0.10);
    windowAnchor.position.copy(WINDOW_BASE_POS);
    windowAnchor.rotation.y = -2.22;
    stage.root.add(windowAnchor);

    const windowProfile = stage.track(
      materials.createWindowProfileSection({
        variant: initialState.selectedSampleId,
        length: 1.48,
        scale: 0.86
      })
    );
    windowAnchor.add(windowProfile.group);

    // Subtle copper focus bar directly below the window profile (lights up on hover / HMW 0)
    const winFocusGeom = stage.track(new THREE.BoxGeometry(0.92, 0.012, 1.42));
    const winFocusMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: copperHex,
        roughness: 0.35,
        metalness: 0.3,
        transparent: true,
        opacity: 0.22
      })
    );
    const winFocusBar = new THREE.Mesh(winFocusGeom, winFocusMat);
    winFocusBar.position.set(-1.02, TABLE_TOP_Y + 0.006, -0.10);
    winFocusBar.rotation.y = -2.22;
    stage.root.add(winFocusBar);

    // Loose uncoded sample card propped beside the window on a minimal brass rest
    const looseAnchor = new THREE.Group();
    looseAnchor.name = 's04-loose-card-anchor';
    const LOOSE_BASE_POS = new THREE.Vector3(-0.50, TABLE_TOP_Y + 0.35, 0.96);
    looseAnchor.position.copy(LOOSE_BASE_POS);
    looseAnchor.rotation.set(0, -0.64, 0);
    stage.root.add(looseAnchor);

    const looseCard = stage.track(
      materials.createFoilSpecimen({
        variant: getLooseVariantKey(initialState.selectedSampleId),
        width: 0.76,
        height: 1.0,
        thickness: 0.054,
        bend: 0.085,
        labelOnBack: false,
        foilRepeat: [1.2, 1.6]
      })
    );
    looseCard.group.rotation.x = -0.82;
    looseAnchor.add(looseCard.group);

    // Slim brass easel block beneath loose card so it sits credibly on the limestone
    const easelGeom = stage.track(new THREE.BoxGeometry(0.56, 0.045, 0.14));
    const easelMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: brassHex,
        roughness: 0.36,
        metalness: 0.62
      })
    );
    const easelBlock = new THREE.Mesh(easelGeom, easelMat);
    easelBlock.position.set(-0.42, TABLE_TOP_Y + 0.023, 0.84);
    easelBlock.rotation.y = -0.64;
    easelBlock.castShadow = true;
    easelBlock.receiveShadow = true;
    stage.root.add(easelBlock);

    // 4. Beratungsseite (+X): Ordered 3-Card Sample Rack (a, b, c) with Back Embossing Codes
    // Oriented so dark foil fronts (+Z local) face Kundin and coded archival backs (-Z local) face Beratung!
    const rackGroup = new THREE.Group();
    rackGroup.name = 's04-sample-rack';
    rackGroup.position.set(0.88, TABLE_TOP_Y, -0.12);
    rackGroup.rotation.y = -1.62;
    stage.root.add(rackGroup);

    // Precision anodized desk rail holding the 3 cards
    const railGeom = stage.track(new THREE.BoxGeometry(2.64, 0.12, 0.34));
    const railMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0x262b31,
        roughness: 0.44,
        metalness: 0.32
      })
    );
    const railBase = new THREE.Mesh(railGeom, railMat);
    railBase.position.set(0, 0.06, 0);
    railBase.castShadow = true;
    railBase.receiveShadow = true;
    rackGroup.add(railBase);

    // Crisp copper index edge strip on the Beratung side (-Z local) of the rail
    const railTrimGeom = stage.track(new THREE.BoxGeometry(2.58, 0.018, 0.018));
    const railTrimMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: copperHex,
        roughness: 0.34,
        metalness: 0.48
      })
    );
    const railTrim = new THREE.Mesh(railTrimGeom, railTrimMat);
    railTrim.position.set(0, 0.118, -0.168);
    rackGroup.add(railTrim);

    // Left-to-right order when seen from Beratung (-Z local): a (1 167 00), b (8 083 00), c (8 097 00)
    const rackSlots = [
      { key: 'a', localX: 0.86, code: '1 167 00', sub: '7016 Narbe' },
      { key: 'b', localX: 0.0, code: '8 083 00', sub: '7016 Glatt' },
      { key: 'c', localX: -0.86, code: '8 097 00', sub: '7016 Glatt 2' }
    ];

    const rackCards = new Map();
    const rackCardBaseY = 0.60;

    for (const slot of rackSlots) {
      const specimen = stage.track(
        materials.createFoilSpecimen({
          variant: slot.key,
          width: 0.72,
          height: 1.04,
          thickness: 0.056,
          bend: 0,
          labelOnBack: true,
          foilRepeat: [1.1, 1.6]
        })
      );
      specimen.group.position.set(slot.localX, rackCardBaseY, 0);
      specimen.group.rotation.x = 0.05; // upright, catches studio overhead key on back labels
      rackGroup.add(specimen.group);

      // Matte studio plinth plate on Beratung side (-Z local) — hidden behind cards from Kundin side!
      const plinth = stage.track(
        materials.createStudioPlinthLabel(slot.code, slot.sub, {
          theme: 'light',
          accent: slot.key === getHighlightRackKey(initialState.selectedSampleId)
        })
      );
      plinth.mesh.position.set(slot.localX, 0.014, -0.34);
      plinth.mesh.rotation.y = Math.PI; // readable right-side up from Beratung camera
      rackGroup.add(plinth.mesh);

      rackCards.set(slot.key, {
        specimen,
        baseX: slot.localX,
        baseY: rackCardBaseY,
        currentY: rackCardBaseY,
        currentRotY: 0
      });
    }

    // 5. Interactive Raycast Targets (3D direct clicks mirror UI pills!)
    let hoveredZone = null;

    stage.addInteractive(windowAnchor, {
      id: 's04-window-profile',
      cursor: 'pointer',
      onClick: () => store.set({ s04Perspective: 'kundin' }),
      onHover: (isOver) => {
        hoveredZone = isOver ? 'kundin' : hoveredZone === 'kundin' ? null : hoveredZone;
        syncHighlights();
      }
    });

    stage.addInteractive(looseAnchor, {
      id: 's04-loose-card',
      cursor: 'pointer',
      onClick: () => store.set({ s04Perspective: 'kundin' }),
      onHover: (isOver) => {
        hoveredZone = isOver ? 'kundin' : hoveredZone === 'kundin' ? null : hoveredZone;
        syncHighlights();
      }
    });

    stage.addInteractive(rackGroup, {
      id: 's04-sample-rack',
      cursor: 'pointer',
      onClick: () => store.set({ s04Perspective: 'beratung' }),
      onHover: (isOver) => {
        hoveredZone = isOver ? 'beratung' : hoveredZone === 'beratung' ? null : hoveredZone;
        syncHighlights();
      }
    });

    // 6. Camera Orbit State & Reactive Highlight Sync
    let targetTheta = initialState.s04Perspective === 'beratung' ? THETA_BERATUNG : THETA_KUNDIN;
    let currentTheta = targetTheta;
    let cameraDirty = true;

    function applyCameraImmediateOrSmooth(immediate = false) {
      const pose = computeCameraPose(currentTheta, isCompactViewport());
      stage.setCamera({ ...pose, immediate });
    }

    function syncHighlights() {
      const s = store.get();
      const hmw = s.s04HmwIndex;
      const focusKey = getHighlightRackKey(s.selectedSampleId);
      const isKundin = s.s04Perspective === 'kundin';

      // Perspective corner markers
      kundinMarkerMat.color.setHex(isKundin ? copperHex : brassHex);
      kundinMarkerMat.emissiveIntensity = isKundin ? 0.22 : 0.0;
      beratungMarkerMat.color.setHex(!isKundin ? copperHex : brassHex);
      beratungMarkerMat.emissiveIntensity = !isKundin ? 0.22 : 0.0;

      // Window profile focus glow
      const winActive = hmw === 0 || hoveredZone === 'kundin';
      winFocusMat.opacity = hoveredZone === 'kundin' ? 0.55 : hmw === 0 ? 0.42 : 0.14;

      // Handover bridge bar
      bridgeMat.opacity = hmw === 2 ? 0.85 : 0.22;
      bridgeMat.emissiveIntensity = hmw === 2 ? 0.26 : 0.04;

      // Loose comparison card highlight
      if (hmw === 2) {
        looseCard.setHighlight('selected');
      } else if (hoveredZone === 'kundin' || hmw === 1) {
        looseCard.setHighlight('hover');
      } else {
        looseCard.setHighlight('idle');
      }

      // Rack specimen highlights
      for (const [key, entry] of rackCards.entries()) {
        if (key === focusKey && (hmw === 1 || hmw === 2)) {
          entry.specimen.setHighlight('selected');
        } else if (hoveredZone === 'beratung') {
          entry.specimen.setHighlight('hover');
        } else {
          entry.specimen.setHighlight('idle');
        }
      }

      // Subtle copper line pulse cue when window focus active
      dividerMat.emissiveIntensity = winActive || hmw === 2 ? 0.18 : 0.06;
    }

    // Set initial camera framing (respects stored s04Perspective on revisit)
    applyCameraImmediateOrSmooth(initialState.reducedMotion);
    syncHighlights();

    const onResize = () => {
      applyCameraImmediateOrSmooth(true);
    };
    window.addEventListener('resize', onResize);

    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('s04Perspective')) {
        targetTheta = state.s04Perspective === 'beratung' ? THETA_BERATUNG : THETA_KUNDIN;
        cameraDirty = true;
        syncHighlights();
      }
      if (keys.includes('s04HmwIndex')) {
        syncHighlights();
      }
      if (keys.includes('selectedSampleId')) {
        windowProfile.setVariant(state.selectedSampleId);
        syncHighlights();
      }
    });

    // 7. Frame Loop: True 125° Circular Camera Orbit + Subtle HMW Micro-Choreography
    let currentWinY = WINDOW_BASE_POS.y;
    let currentLooseY = LOOSE_BASE_POS.y;
    let currentLooseRotX = -0.82;
    let currentLooseZ = LOOSE_BASE_POS.z;

    stage.onFrame((elapsed, dt, { reducedMotion, state }) => {
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 6.4);

      // Smooth orbital camera swing along circular arc (zero table clipping!)
      if (cameraDirty || Math.abs(targetTheta - currentTheta) > 0.0008) {
        if (reducedMotion) {
          currentTheta = targetTheta;
          cameraDirty = false;
          applyCameraImmediateOrSmooth(true);
        } else {
          const orbitK = 1 - Math.exp(-dt * 4.2);
          currentTheta += (targetTheta - currentTheta) * orbitK;
          if (Math.abs(targetTheta - currentTheta) <= 0.0012) {
            currentTheta = targetTheta;
            cameraDirty = false;
          }
          applyCameraImmediateOrSmooth(false);
        }
      }

      const hmw = state.s04HmwIndex;
      const focusKey = getHighlightRackKey(state.selectedSampleId);
      const breathe = reducedMotion ? 0 : Math.sin(elapsed * 1.45) * 0.012;

      // Subtle window profile focus elevation on HMW 0
      const targetWinY = WINDOW_BASE_POS.y + (hmw === 0 ? 0.055 + breathe : 0);
      currentWinY += (targetWinY - currentWinY) * k;
      windowAnchor.position.y = currentWinY;

      // Subtle loose card focus response (slides closer on HMW 0, tilts into grazing light on HMW 1, lifts on HMW 2)
      const targetLooseY = LOOSE_BASE_POS.y + (hmw === 2 ? 0.055 + breathe : hmw === 1 ? 0.025 : 0);
      const targetLooseRotX = hmw === 1 ? -0.66 : hmw === 2 ? -0.76 : -0.82;
      const targetLooseZ = hmw === 0 ? LOOSE_BASE_POS.z - 0.08 : LOOSE_BASE_POS.z;

      currentLooseY += (targetLooseY - currentLooseY) * k;
      currentLooseRotX += (targetLooseRotX - currentLooseRotX) * k;
      currentLooseZ += (targetLooseZ - currentLooseZ) * k;
      looseAnchor.position.y = currentLooseY;
      looseAnchor.position.z = currentLooseZ;
      looseCard.group.rotation.x = currentLooseRotX;

      // Subtle rack card response (lifts selected 7016 card on HMW 1 & 2)
      for (const [key, entry] of rackCards.entries()) {
        const isFocus = key === focusKey;
        const lift = isFocus ? (hmw === 1 ? 0.19 + breathe : hmw === 2 ? 0.11 + breathe : 0) : 0;
        const yaw = isFocus && hmw === 1 ? 0.14 : 0;
        entry.currentY += (entry.baseY + lift - entry.currentY) * k;
        entry.currentRotY += (yaw - entry.currentRotY) * k;
        entry.specimen.group.position.y = entry.currentY;
        entry.specimen.group.rotation.y = entry.currentRotY;
      }
    });

    return () => {
      unsub();
      window.removeEventListener('resize', onResize);
    };
  },

  mountUI(overlay, ctx) {
    const { el, store, createSkillChip } = ctx;

    // Scoped S04 micro-styles (automatically removed on slide unmount)
    const styleEl = el(
      'style',
      null,
      `
      .slide-overlay[data-slide="s04"] .s04-toggle-strip {
        align-self: flex-start;
      }
      .slide-overlay[data-slide="s04"] .s04-hmw-panel {
        gap: 10px;
        max-width: 390px;
      }
      .slide-overlay[data-slide="s04"] .s04-hmw-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
      }
      .slide-overlay[data-slide="s04"] .s04-hmw-dots {
        display: inline-flex;
        align-items: center;
        gap: 6px;
      }
      .slide-overlay[data-slide="s04"] .s04-hmw-num {
        min-width: 34px;
        min-height: 34px;
        padding: 0 10px;
        font-family: var(--font-mono);
        font-variant-numeric: tabular-nums;
      }
      .slide-overlay[data-slide="s04"] .s04-hmw-text {
        margin: 0;
        font-family: var(--font-display);
        font-size: clamp(1.02rem, 1.48vw, 1.32rem);
        font-weight: 600;
        line-height: 1.32;
        letter-spacing: -0.015em;
        color: var(--studio-ink);
        text-wrap: balance;
      }
      .slide-overlay[data-slide="s04"] .s04-anchor {
        margin: 0;
        font-family: var(--font-mono);
        font-size: clamp(0.74rem, 0.88vw, 0.82rem);
        font-weight: 600;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--studio-ink-muted);
      }
      @media (max-width: 820px) {
        .slide-overlay[data-slide="s04"] .slide-col {
          gap: 10px;
        }
        .slide-overlay[data-slide="s04"] .s04-hmw-panel {
          padding: 12px 14px;
          max-width: 100%;
        }
        .slide-overlay[data-slide="s04"] .s04-hmw-text {
          font-size: 0.96rem;
        }
      }
      `
    );

    const btnKundin = el(
      'button',
      {
        type: 'button',
        class: 'pill-control',
        dataset: { perspective: 'kundin' },
        onClick: () => store.set({ s04Perspective: 'kundin' })
      },
      'Kundin'
    );

    const btnBeratung = el(
      'button',
      {
        type: 'button',
        class: 'pill-control',
        dataset: { perspective: 'beratung' },
        onClick: () => store.set({ s04Perspective: 'beratung' })
      },
      'Beratung'
    );

    const perspectiveStrip = el(
      'div',
      {
        class: 'choice-strip s04-toggle-strip',
        role: 'group',
        'aria-label': 'Blickwinkel auf den Beratungstisch wechseln'
      },
      btnKundin,
      btnBeratung
    );

    const hmwTextEl = el('p', { class: 's04-hmw-text' });

    const hmwButtons = HMW_QUESTIONS.map((item) =>
      el(
        'button',
        {
          type: 'button',
          class: 'pill-control pill-control--sm s04-hmw-num',
          dataset: { hmw: String(item.index) },
          title: item.ariaLabel,
          'aria-label': item.ariaLabel,
          onClick: () => store.set({ s04HmwIndex: item.index })
        },
        String(item.index + 1)
      )
    );

    const hmwPanel = el(
      'div',
      { class: 'slide-panel s04-hmw-panel' },
      el(
        'div',
        { class: 's04-hmw-bar' },
        el('span', { class: 'accent-rule', 'aria-hidden': 'true' }),
        el(
          'div',
          { class: 's04-hmw-dots', role: 'group', 'aria-label': 'Offene Frage wechseln' },
          ...hmwButtons
        )
      ),
      hmwTextEl
    );

    const col = el(
      'div',
      { class: 'slide-col' },
      el(
        'div',
        { class: 'slide-head' },
        el('div', { class: 'skill-row' }, createSkillChip('dt', true)),
        el('h1', { class: 'slide-title' }, 'Perspektive wechseln.')
      ),
      perspectiveStrip,
      hmwPanel,
      el('p', { class: 's04-anchor' }, 'Erst verstehen · dann lösen')
    );

    overlay.append(styleEl, col);

    function sync(state) {
      const isKundin = state.s04Perspective !== 'beratung';
      btnKundin.classList.toggle('is-active', isKundin);
      btnKundin.setAttribute('aria-pressed', isKundin ? 'true' : 'false');

      btnBeratung.classList.toggle('is-active', !isKundin);
      btnBeratung.setAttribute('aria-pressed', !isKundin ? 'true' : 'false');

      const activeIdx =
        Number.isInteger(state.s04HmwIndex) && HMW_QUESTIONS[state.s04HmwIndex]
          ? state.s04HmwIndex
          : 0;
      const activeQ = HMW_QUESTIONS[activeIdx];
      hmwTextEl.textContent = activeQ.text;

      hmwButtons.forEach((btn, idx) => {
        const active = idx === activeIdx;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    sync(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('s04Perspective') || keys.includes('s04HmwIndex')) {
        sync(state);
      }
    });

    return () => unsub();
  },

  renderFallback2D(container, ctx) {
    const { el, store } = ctx;
    const SVG_NS = 'http://www.w3.org/2000/svg';

    const styleEl = el(
      'style',
      null,
      `
      .s04-fallback {
        padding-left: clamp(270px, 40%, 560px);
        box-sizing: border-box;
      }
      .s04-fallback svg {
        max-width: min(720px, 100%);
        max-height: 100%;
      }
      .s04-svg-hit {
        cursor: pointer;
        outline: none;
      }
      .s04-svg-hit:focus-visible rect,
      .s04-svg-hit:focus-visible circle {
        stroke: #d64527;
        stroke-width: 3;
      }
      .s04-cone {
        transition: opacity 0.35s ease;
      }
      @media (max-width: 820px) {
        .s04-fallback {
          padding-left: 0;
          padding-top: 230px;
          align-items: center;
        }
      }
      `
    );

    function svgEl(tag, attrs = {}, ...children) {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
      for (const ch of children.flat()) {
        if (ch === undefined || ch === null) continue;
        if (typeof ch === 'string' || typeof ch === 'number') {
          node.appendChild(document.createTextNode(String(ch)));
        } else {
          node.appendChild(ch);
        }
      }
      return node;
    }

    // Dynamic SVG refs
    const coneKundin = svgEl('polygon', {
      class: 's04-cone',
      points: '108,392 225,115 445,255',
      fill: 'url(#s04ConeKundin)'
    });

    const coneBeratung = svgEl('polygon', {
      class: 's04-cone',
      points: '598,215 385,98 355,346',
      fill: 'url(#s04ConeBeratung)'
    });

    const focusWinRing = svgEl('rect', {
      x: 158,
      y: 162,
      width: 112,
      height: 128,
      rx: 10,
      fill: 'none',
      stroke: '#d64527',
      'stroke-width': 2.5,
      'stroke-dasharray': '6 4',
      opacity: 0.9
    });

    const focusRackRing = svgEl('rect', {
      x: 374,
      y: 186,
      width: 78,
      height: 54,
      rx: 8,
      fill: 'none',
      stroke: '#d64527',
      'stroke-width': 2.5,
      opacity: 0
    });

    const bridgeGroup = svgEl(
      'g',
      { opacity: 0.25 },
      svgEl('line', {
        x1: 274,
        y1: 298,
        x2: 392,
        y2: 224,
        stroke: '#d64527',
        'stroke-width': 3,
        'stroke-dasharray': '6 4'
      }),
      svgEl('circle', { cx: 274, cy: 298, r: 5, fill: '#d64527' }),
      svgEl('circle', { cx: 392, cy: 224, r: 5, fill: '#d64527' })
    );

    const camKundinDot = svgEl('circle', {
      cx: 108,
      cy: 392,
      r: 18,
      fill: '#d64527',
      stroke: '#f4f1eb',
      'stroke-width': 3
    });

    const camBeratungDot = svgEl('circle', {
      cx: 598,
      cy: 215,
      r: 18,
      fill: '#2f353b',
      stroke: '#f4f1eb',
      'stroke-width': 3
    });

    const codeBadgesGroup = svgEl(
      'g',
      { opacity: 0.45 },
      // Code plates on Beratung side (+X)
      svgEl('rect', { x: 462, y: 124, width: 76, height: 26, rx: 5, fill: '#faf7f2', stroke: '#2f353b', 'stroke-opacity': 0.28 }),
      svgEl('text', { x: 500, y: 141, 'text-anchor': 'middle', fill: '#1c2026', 'font-family': 'SF Mono, Menlo, monospace', 'font-size': 11, 'font-weight': 700 }, '1 167 00'),

      svgEl('rect', { x: 462, y: 198, width: 76, height: 26, rx: 5, fill: '#d64527', stroke: '#d64527' }),
      svgEl('text', { x: 500, y: 215, 'text-anchor': 'middle', fill: '#faf7f2', 'font-family': 'SF Mono, Menlo, monospace', 'font-size': 11, 'font-weight': 700 }, '8 083 00'),

      svgEl('rect', { x: 462, y: 272, width: 76, height: 26, rx: 5, fill: '#faf7f2', stroke: '#2f353b', 'stroke-opacity': 0.28 }),
      svgEl('text', { x: 500, y: 289, 'text-anchor': 'middle', fill: '#1c2026', 'font-family': 'SF Mono, Menlo, monospace', 'font-size': 11, 'font-weight': 700 }, '8 097 00')
    );

    // Interactive hotspot: Kundin side (Window profile + loose card + camera button)
    const kundinZone = svgEl(
      'g',
      {
        class: 's04-svg-hit',
        role: 'button',
        tabindex: '0',
        'aria-label': 'Perspektive Kundin wählen: Fensterprofil und lose Musterkarte'
      },
      // Window profile cross-section schematic
      svgEl('rect', {
        x: 174,
        y: 174,
        width: 80,
        height: 104,
        rx: 6,
        fill: '#d9d4cb',
        stroke: '#2f353b',
        'stroke-width': 2
      }),
      // Exterior RAL 7016 EXOFOL cladding bar
      svgEl('rect', {
        x: 168,
        y: 174,
        width: 14,
        height: 104,
        rx: 3,
        fill: '#2f353b'
      }),
      // Double glazing lines
      svgEl('line', { x1: 218, y1: 184, x2: 218, y2: 268, stroke: '#5d9aa6', 'stroke-width': 4, 'stroke-linecap': 'round' }),
      svgEl('line', { x1: 230, y1: 184, x2: 230, y2: 268, stroke: '#5d9aa6', 'stroke-width': 4, 'stroke-linecap': 'round' }),
      svgEl('text', {
        x: 214,
        y: 162,
        'text-anchor': 'middle',
        fill: '#505760',
        'font-family': 'SF Mono, Menlo, monospace',
        'font-size': 10.5,
        'font-weight': 600
      }, 'FENSTERPROFIL'),
      // Loose dark foil card
      svgEl('rect', {
        x: 224,
        y: 294,
        width: 58,
        height: 44,
        rx: 5,
        fill: '#2f353b',
        transform: 'rotate(-16 253 316)'
      }),
      svgEl('text', {
        x: 253,
        y: 356,
        'text-anchor': 'middle',
        fill: '#757c85',
        'font-family': 'SF Mono, Menlo, monospace',
        'font-size': 10,
        'font-weight': 600
      }, 'OHNE CODE'),
      // Kundin Camera Node
      camKundinDot,
      svgEl('text', {
        x: 108,
        y: 396,
        'text-anchor': 'middle',
        fill: '#faf7f2',
        'font-family': 'SF Mono, Menlo, monospace',
        'font-size': 11,
        'font-weight': 700
      }, 'K'),
      svgEl('text', {
        x: 108,
        y: 428,
        'text-anchor': 'middle',
        fill: '#1c2026',
        'font-family': 'Helvetica Neue, Arial, sans-serif',
        'font-size': 13,
        'font-weight': 700
      }, 'Kundin')
    );

    // Interactive hotspot: Beratung side (3-card rack + code plates + camera button)
    const beratungZone = svgEl(
      'g',
      {
        class: 's04-svg-hit',
        role: 'button',
        tabindex: '0',
        'aria-label': 'Perspektive Beratung wählen: Musterständer mit Rückseiten-Codes'
      },
      // Anodized sample rail
      svgEl('rect', {
        x: 396,
        y: 106,
        width: 34,
        height: 212,
        rx: 6,
        fill: '#262b31'
      }),
      // Three vertical EXOFOL cards (dark front on left, ivory coded back on right)
      svgEl('rect', { x: 386, y: 120, width: 22, height: 34, rx: 3, fill: '#2f353b' }),
      svgEl('rect', { x: 408, y: 120, width: 28, height: 34, rx: 3, fill: '#ece7de', stroke: '#2f353b', 'stroke-opacity': 0.2 }),

      svgEl('rect', { x: 386, y: 194, width: 22, height: 34, rx: 3, fill: '#2f353b' }),
      svgEl('rect', { x: 408, y: 194, width: 28, height: 34, rx: 3, fill: '#ece7de', stroke: '#d64527', 'stroke-width': 1.5 }),

      svgEl('rect', { x: 386, y: 268, width: 22, height: 34, rx: 3, fill: '#2f353b' }),
      svgEl('rect', { x: 408, y: 268, width: 28, height: 34, rx: 3, fill: '#ece7de', stroke: '#2f353b', 'stroke-opacity': 0.2 }),

      codeBadgesGroup,

      // Beratung Camera Node
      camBeratungDot,
      svgEl('text', {
        x: 598,
        y: 219,
        'text-anchor': 'middle',
        fill: '#faf7f2',
        'font-family': 'SF Mono, Menlo, monospace',
        'font-size': 11,
        'font-weight': 700
      }, 'B'),
      svgEl('text', {
        x: 598,
        y: 251,
        'text-anchor': 'middle',
        fill: '#1c2026',
        'font-family': 'Helvetica Neue, Arial, sans-serif',
        'font-size': 13,
        'font-weight': 700
      }, 'Beratung')
    );

    function bindActivation(node, perspective) {
      const activate = () => store.set({ s04Perspective: perspective });
      node.addEventListener('click', activate);
      node.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activate();
        }
      });
    }
    bindActivation(kundinZone, 'kundin');
    bindActivation(beratungZone, 'beratung');

    const svg = svgEl(
      'svg',
      {
        viewBox: '0 0 680 460',
        role: 'img',
        'aria-label': 'Architektur-Aufsicht auf den Beratungstisch mit umschaltbarem 125-Grad-Blickwinkel zwischen Kundin und Beratung'
      },
      svgEl(
        'defs',
        null,
        svgEl(
          'linearGradient',
          { id: 's04ConeKundin', x1: '0%', y1: '100%', x2: '100%', y2: '0%' },
          svgEl('stop', { offset: '0%', 'stop-color': '#d64527', 'stop-opacity': '0.32' }),
          svgEl('stop', { offset: '100%', 'stop-color': '#d64527', 'stop-opacity': '0.03' })
        ),
        svgEl(
          'linearGradient',
          { id: 's04ConeBeratung', x1: '100%', y1: '50%', x2: '0%', y2: '50%' },
          svgEl('stop', { offset: '0%', 'stop-color': '#d64527', 'stop-opacity': '0.32' }),
          svgEl('stop', { offset: '100%', 'stop-color': '#d64527', 'stop-opacity': '0.03' })
        )
      ),

      // 125° camera orbit arc around the front of the table
      svgEl('path', {
        d: 'M 108 392 A 275 245 0 0 0 598 215',
        fill: 'none',
        stroke: '#2f353b',
        'stroke-opacity': 0.24,
        'stroke-width': 2,
        'stroke-dasharray': '7 6'
      }),
      svgEl('text', {
        x: 392,
        y: 416,
        'text-anchor': 'middle',
        fill: '#757c85',
        'font-family': 'SF Mono, Menlo, monospace',
        'font-size': 11,
        'font-weight': 700
      }, '125° SCHWENK'),

      // Honed Limestone Table Slab
      svgEl('rect', {
        x: 132,
        y: 78,
        width: 422,
        height: 294,
        rx: 18,
        fill: '#e3ddd2',
        stroke: '#2f353b',
        'stroke-opacity': 0.2,
        'stroke-width': 2
      }),

      // View cones (below objects for crisp layering)
      coneKundin,
      coneBeratung,

      // Copper dividing sightline across the table
      svgEl('line', {
        x1: 344,
        y1: 96,
        x2: 326,
        y2: 354,
        stroke: '#d64527',
        'stroke-width': 2.5,
        'stroke-opacity': 0.85
      }),

      // HMW focus highlights
      focusWinRing,
      focusRackRing,
      bridgeGroup,

      // Interactive table halves
      kundinZone,
      beratungZone
    );

    const wrap = el('div', { class: 'fallback-scene s04-fallback' }, svg);
    container.append(styleEl, wrap);

    function sync(state) {
      const isKundin = state.s04Perspective !== 'beratung';
      const hmw = state.s04HmwIndex;
      const sampleKey = getHighlightRackKey(state.selectedSampleId);

      coneKundin.setAttribute('opacity', isKundin ? '1' : '0.10');
      coneBeratung.setAttribute('opacity', !isKundin ? '1' : '0.10');

      camKundinDot.setAttribute('fill', isKundin ? '#d64527' : '#2f353b');
      camBeratungDot.setAttribute('fill', !isKundin ? '#d64527' : '#2f353b');
      codeBadgesGroup.setAttribute('opacity', !isKundin ? '1' : '0.32');

      focusWinRing.setAttribute('opacity', hmw === 0 ? '0.95' : '0');
      const rackYMap = { a: 112, b: 186, c: 260 };
      focusRackRing.setAttribute('y', String(rackYMap[sampleKey] ?? 186));
      focusRackRing.setAttribute('opacity', hmw === 1 ? '0.95' : '0');
      bridgeGroup.setAttribute('opacity', hmw === 2 ? '0.95' : '0.18');
    }

    sync(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('s04Perspective') ||
        keys.includes('s04HmwIndex') ||
        keys.includes('selectedSampleId')
      ) {
        sync(state);
      }
    });

    return () => unsub();
  },

  notes: {
    epistemicNote:
      'Didaktisches Modell: NextSkills Profil #10 (Design-Thinking-Kompetenz) und HPI-Fragestellung, veranschaulicht am fiktiven Beratungstisch.',
    keyMessage:
      'Design-Thinking-Kompetenz (Profil 10) beginnt nicht mit einer fertigen Lösung, sondern mit Perspektivwechsel, Stakeholder-Einbindung und einer offenen „Wie könnten wir…?“-Frage.',
    spokenPrompt: [
      '„Schauen wir genau auf denselben Tisch — aber zuerst durch die Augen der Kundin zu Hause am Fenster: Man sieht dunkle Anthrazitgrau-Flächen, keinen Code, keinen Anker.“',
      '„Und jetzt schwenken wir einmal um 125 Grad auf die Beratungsseite: derselbe Tisch, dieselben Muster — plötzlich liegen alle Prägecodes 1 167 00, 8 083 00 und 8 097 00 sauber geordnet vor uns.“',
      '„Genau hier setzt Design-Thinking-Kompetenz an: Statt voreilig eine Lösung zu bauen, beziehen wir alle Beteiligten ein und öffnen den Raum mit einer guten ‚Wie könnten wir…?‘-Frage. Welche dieser drei Fragen wäre für Sie im Alltag am hilfreichsten?“'
    ],
    interactionCue:
      'Zuerst in der Perspektive „Kundin“ kurz am Streiflicht ziehen, dann auf „Beratung“ (oder direkt auf den 3D-Musterständer) klicken und den 125°-Kameraschwenk wirken lassen. Danach die 3 Fragen (1–3) durchschalten, auf die subtile Fokusbewegung im 3D-Modell hinweisen und per kurzem Handzeichen erfragen, welche Frage die Jury am stärksten findet.',
    resolution:
      `Identischer Tisch, identische ${RENOLIT_EXOFOL_FACTS.productLine}-Muster — aber völlig unterschiedliche Wahrnehmung. ${FUTURE_SKILLS_PROFILES.designThinking.coreDefinition} Bezugskompetenzen laut Profil #10: ${FUTURE_SKILLS_PROFILES.designThinking.referenceCompetencies.join(', ')}. (Delphi-Fußnote 4: Profil #10 wurde in der NextSkills-Delphi-Befragung nicht miterhoben.) Abgrenzung zu Profil #11 (folgt vertieft ab S08): Design Thinking öffnet den Problemraum und prüft Hypothesen nutzerzentriert; Innovationskompetenz verankert getestete Lösungen als Experiment im Betrieb.`,
    timingAndHandoff:
      'Flexibler Richtwert: ca. 1–1,5 Min. im Kompakt-Pitch (bis ca. 2 Min. mit kurzer Jury-Abstimmung zur HMW-Frage). Natürlicher Start von Block 2 (S04–S05). Übergabe an S05: „Wenn die offene Frage steht — wie arbeitet sich ein Team methodisch von dieser Perspektive bis zum getesteten Prototyp vor? Schauen wir in die sechs Phasen nach HPI.“',
    factVsCase:
      `Belegte Basis: Definition, Cluster („${FUTURE_SKILLS_PROFILES.designThinking.cluster}“), Bezugskompetenzen und Delphi-Fußnote stammen direkt aus NextSkills Profil #10; die offene „How-Might-We“-Fragestellung aus der HPI d-school; die drei 7016-Prägecodes (1 167 00, 8 083 00, 8 097 00) von der offiziellen EXOFOL-PX-Musterseite. Didaktisches Modell & Übungsfall: Der 3D-Beratungstisch (Standardwahl ${getSampleByKey('b').shortLabel}) ist eine schematische Lernstudie — keine Behauptung über reale Beratungsprobleme bei RENOLIT.`,
    sourceIds: ['nextskills-10', 'hpi-dt']
  }
};
