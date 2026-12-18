/**
 * Folie S08 — Innovationskompetenz (NextSkills Profil 11):
 * Vom Prototyp zum Pilot · Experimentierbereitschaft, 4 Pilot-Säulen & Fail-Forward-Weiche.
 *
 * Epistemik: Fiktiver Pilotvorschlag im Übungsfall „Welches Grau war’s?“
 * (keine erfundenen Erfolgszahlen, keine Behauptung über reale interne RENOLIT-Abläufe).
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FUTURE_SKILLS_PROFILES, getSampleByKey } from '../data/verified-sources.js';

const STYLE_ID = 's08-scoped-styles';

/**
 * 4 interaktive Stellhebel eines verantworteten Piloten (Profil 11).
 * Die ersten IDs entsprechen exakt den Default-Werten in src/state.js (s08Pilot).
 */
const PILOT_PILLARS = Object.freeze([
  {
    key: 'owner',
    indexLabel: '01',
    shortTitle: 'WER',
    uiLabel: 'Wer:',
    ariaName: 'Verantwortung',
    options: Object.freeze([
      { id: 'musterteam', label: 'Musterteam + Vertrieb', plateText: 'Muster + Vertrieb', heightStep: 0.46 },
      { id: 'showroom', label: 'Showroom-Tandem', plateText: 'Showroom-Tandem', heightStep: 0.56 },
      { id: 'produkt-vertrieb', label: 'Produkt + Beratung', plateText: 'Produkt + Beratung', heightStep: 0.64 }
    ])
  },
  {
    key: 'metric',
    indexLabel: '02',
    shortTitle: 'KRITERIUM',
    uiLabel: 'Messgröße:',
    ariaName: 'Prüfkriterium',
    options: Object.freeze([
      { id: 'verwechslungsrate', label: 'Verwechslungen', plateText: 'Verwechslungen', heightStep: 0.52 },
      { id: 'trefferquote', label: 'Erst-Trefferquote', plateText: 'Erst-Trefferquote', heightStep: 0.62 },
      { id: 'rueckfragen', label: 'Rückfragen', plateText: 'Rückfragen', heightStep: 0.44 }
    ])
  },
  {
    key: 'horizon',
    indexLabel: '03',
    shortTitle: 'FENSTER',
    uiLabel: 'Fenster:',
    ariaName: 'Zeitfenster',
    options: Object.freeze([
      { id: '4-wochen', label: '4 Wochen', plateText: '4 Wo. · 1 Ort', heightStep: 0.56 },
      { id: '2-wochen', label: '2 Wochen', plateText: '2 Wo. · Fokus', heightStep: 0.46 },
      { id: '20-gespraeche', label: '20 Gespräche', plateText: '20 Gespräche', heightStep: 0.66 }
    ])
  },
  {
    key: 'failRule',
    indexLabel: '04',
    shortTitle: 'FAIL FORWARD',
    uiLabel: 'Fehlschlag:',
    ariaName: 'Lernen bei Fehlschlag',
    options: Object.freeze([
      { id: 'nachschaerfen', label: 'Anpassen → testen', plateText: 'Lernen → anpassen', heightStep: 0.60 },
      { id: 'stoppen', label: 'Stoppen → teilen', plateText: 'Stoppen & teilen', heightStep: 0.50 },
      { id: 'variante', label: 'Prototyp wechseln', plateText: 'Prototyp wechseln', heightStep: 0.68 }
    ])
  }
]);

function getPilotState(state) {
  const raw = state?.s08Pilot || {};
  return {
    owner: raw.owner || 'musterteam',
    metric: raw.metric || 'verwechslungsrate',
    horizon: raw.horizon || '4-wochen',
    failRule: raw.failRule || 'nachschaerfen',
    stage: raw.stage === 1 ? 1 : 0
  };
}

function getOptionMeta(pillar, value) {
  const idx = pillar.options.findIndex((o) => o.id === value);
  const safeIdx = idx >= 0 ? idx : 0;
  return { index: safeIdx, option: pillar.options[safeIdx] };
}

function cyclePillarOption(store, pillarKey) {
  const pillar = PILOT_PILLARS.find((p) => p.key === pillarKey);
  if (!pillar) return null;
  const pilot = getPilotState(store.get());
  const { index } = getOptionMeta(pillar, pilot[pillarKey]);
  const nextOption = pillar.options[(index + 1) % pillar.options.length];
  store.updatePilot({ [pillarKey]: nextOption.id });
  return { pillar, nextOption };
}

function getResponsiveCamera() {
  if (typeof window === 'undefined') {
    return { pos: [-1.25, 2.08, 6.45], target: [-0.95, 0.14, 0.0], fov: 35 };
  }
  const w = window.innerWidth || 1280;
  const h = Math.max(1, window.innerHeight || 720);
  const aspect = w / h;

  if (w <= 820) {
    return { pos: [0.0, 2.15, 6.9], target: [0.0, 0.44, 0.0], fov: 38 };
  }
  if (aspect < 1.52) {
    return { pos: [-0.92, 2.16, 7.05], target: [-0.72, 0.14, 0.0], fov: 36 };
  }
  return { pos: [-1.25, 2.08, 6.45], target: [-0.95, 0.14, 0.0], fov: 35 };
}

function ensureScopedStyles() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .slide-overlay[data-slide="s08"] .slide-col {
      max-width: 440px;
      gap: clamp(10px, 1.5vh, 16px);
    }

    .slide-overlay[data-slide="s08"] .s08-levers {
      display: flex;
      flex-direction: column;
      gap: 7px;
      width: 100%;
    }

    .slide-overlay[data-slide="s08"] .s08-lever {
      appearance: none;
      display: grid;
      grid-template-columns: auto auto 1fr auto;
      align-items: center;
      gap: 8px;
      width: 100%;
      min-height: 42px;
      padding: 8px 13px;
      border-radius: 12px;
      border: 1px solid var(--studio-line-strong);
      background: var(--studio-surface-strong);
      color: var(--studio-ink);
      text-align: left;
      cursor: pointer;
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      transition:
        border-color 0.2s ease,
        background 0.2s ease,
        transform 0.18s var(--ease-studio),
        box-shadow 0.2s ease;
    }

    .slide-overlay[data-slide="s08"] .s08-lever:hover {
      border-color: var(--skill-inno);
      transform: translateX(2px);
      box-shadow: 0 4px 14px rgba(20, 92, 107, 0.10);
    }

    .slide-overlay[data-slide="s08"] .s08-lever:active {
      transform: translateX(0);
    }

    .slide-overlay[data-slide="s08"] .s08-lever.is-fail-emphasis {
      border-color: var(--accent-border);
      background: linear-gradient(90deg, rgba(214, 69, 39, 0.08) 0%, var(--studio-surface-strong) 75%);
    }

    .slide-overlay[data-slide="s08"] .s08-lever__idx {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: 7px;
      background: var(--skill-inno-bg);
      color: var(--skill-inno);
      font-family: var(--font-mono);
      font-size: 0.72rem;
      font-weight: 700;
      letter-spacing: 0.02em;
      flex-shrink: 0;
    }

    .slide-overlay[data-slide="s08"] .s08-lever.is-fail-emphasis .s08-lever__idx {
      background: var(--skill-dt-bg);
      color: var(--accent);
    }

    .slide-overlay[data-slide="s08"] .s08-lever__key {
      font-family: var(--font-mono);
      font-size: clamp(0.72rem, 0.86vw, 0.8rem);
      font-weight: 600;
      color: var(--studio-ink-muted);
      white-space: nowrap;
    }

    .slide-overlay[data-slide="s08"] .s08-lever__val {
      font-size: clamp(0.84rem, 1vw, 0.95rem);
      font-weight: 700;
      letter-spacing: -0.01em;
      color: var(--studio-ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .slide-overlay[data-slide="s08"] .s08-lever__pips {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .slide-overlay[data-slide="s08"] .s08-pip {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--studio-line-strong);
      transition: background 0.18s ease, transform 0.18s ease;
    }

    .slide-overlay[data-slide="s08"] .s08-pip.is-on {
      background: var(--skill-inno);
      transform: scale(1.25);
    }

    .slide-overlay[data-slide="s08"] .s08-lever.is-fail-emphasis .s08-pip.is-on {
      background: var(--accent);
    }

    .slide-overlay[data-slide="s08"] .s08-outcome {
      align-self: flex-start;
      max-width: 100%;
    }

    .slide-overlay[data-slide="s08"] .s08-outcome .pill-control--inno:hover:not(:disabled) {
      border-color: var(--skill-inno);
    }

    /* 2D Fallback alignment so SVG sits cleanly right of split-left UI on desktop */
    .deck-root[data-slide="s08"] .s08-fallback-wrap {
      width: 100%;
      height: 100%;
      padding-left: clamp(275px, 40%, 510px);
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .deck-root[data-slide="s08"] .s08-fallback-svg {
      width: 100%;
      height: auto;
      max-width: 780px;
      max-height: 100%;
      display: block;
      user-select: none;
    }

    .deck-root[data-slide="s08"] .s08-svg-hit {
      cursor: pointer;
    }

    .deck-root[data-slide="s08"] .s08-svg-hit:hover .s08-svg-hover-ring {
      stroke-opacity: 0.95;
    }

    @media (max-width: 820px) {
      .slide-overlay[data-slide="s08"] .slide-col {
        max-width: 100%;
        gap: 8px;
      }

      .slide-overlay[data-slide="s08"] .s08-levers {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 6px;
      }

      .slide-overlay[data-slide="s08"] .s08-lever {
        grid-template-columns: auto 1fr;
        grid-template-rows: auto auto;
        row-gap: 1px;
        column-gap: 6px;
        min-height: 44px;
        padding: 6px 9px;
      }

      .slide-overlay[data-slide="s08"] .s08-lever__idx {
        grid-row: 1 / 3;
        width: 22px;
        height: 22px;
        font-size: 0.66rem;
      }

      .slide-overlay[data-slide="s08"] .s08-lever__key {
        font-size: 0.66rem;
        line-height: 1.1;
      }

      .slide-overlay[data-slide="s08"] .s08-lever__val {
        font-size: 0.78rem;
        line-height: 1.15;
      }

      .slide-overlay[data-slide="s08"] .s08-lever__pips {
        display: none;
      }

      .deck-root[data-slide="s08"] .s08-fallback-wrap {
        padding-left: 0;
        padding-top: clamp(210px, 34vh, 270px);
      }
    }

    @media (max-width: 480px) {
      .slide-overlay[data-slide="s08"] .s08-lever {
        padding: 5px 8px;
      }

      .slide-overlay[data-slide="s08"] .s08-lever__val {
        font-size: 0.74rem;
      }
    }
  `;
  document.head.appendChild(style);
}

/**
 * Generates a crisp front-face architectural CanvasTexture for each 3D Pilot Pillar.
 */
function createPillarPlateTexture(pillar, optionIndex, isFailHighlighted) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 176;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = isFailHighlighted ? '#f7ece7' : '#f4f1eb';
  ctx.fillRect(0, 0, 256, 176);

  ctx.strokeStyle = isFailHighlighted ? '#d64527' : 'rgba(20, 92, 107, 0.38)';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 250, 170);

  // Header band
  ctx.fillStyle = isFailHighlighted ? '#d64527' : '#145c6b';
  ctx.fillRect(0, 0, 256, 48);

  ctx.fillStyle = '#faf8f4';
  ctx.font = '700 22px "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${pillar.indexLabel} · ${pillar.shortTitle}`, 16, 25);

  // Active option text
  const opt = pillar.options[optionIndex] || pillar.options[0];
  ctx.fillStyle = '#1a1e24';
  ctx.font = '700 24px "Helvetica Neue", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(opt.plateText, 128, 98);

  // 3 stepped option indicator bars at bottom
  const barW = 54;
  const gap = 14;
  const startX = (256 - (barW * 3 + gap * 2)) * 0.5;
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle =
      i === optionIndex
        ? isFailHighlighted
          ? '#d64527'
          : '#145c6b'
        : 'rgba(26, 30, 36, 0.16)';
    ctx.fillRect(startX + i * (barW + gap), 138, barW, 14);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates a matte petrol-or-copper studio dock sign plate.
 */
function createDockPlateTexture(title, subtitle, tone = 'inno') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  const accentHex = tone === 'copper' ? '#d64527' : '#145c6b';
  ctx.fillStyle = tone === 'copper' ? '#d64527' : '#145c6b';
  ctx.fillRect(0, 0, 256, 96);

  ctx.strokeStyle = 'rgba(250, 248, 244, 0.35)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 88);

  ctx.fillStyle = '#faf8f4';
  ctx.font = '700 30px "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 36);

  ctx.fillStyle = 'rgba(250, 248, 244, 0.88)';
  ctx.font = '600 18px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(subtitle, 128, 70);

  // Tiny corner brass pip
  ctx.fillStyle = accentHex === '#d64527' ? '#f4f1eb' : '#d8c39e';
  ctx.fillRect(14, 14, 10, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createDockSignMesh(title, subtitle, tone) {
  const tex = createDockPlateTexture(title, subtitle, tone);
  const geom = new RoundedBoxGeometry(0.56, 0.026, 0.22, 2, 0.005);
  const sideMat = new THREE.MeshStandardMaterial({
    color: tone === 'copper' ? 0xd64527 : 0x145c6b,
    roughness: 0.48,
    metalness: 0.16
  });
  const topMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.62,
    metalness: 0.05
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

export default {
  id: 's08',
  navLabel: 'Vom Prototyp zum Pilot',
  theme: 'light',
  layout: 'split-left',
  epistemic: 'pilot',
  skills: ['inno'],
  lightDrag: true,
  defaultLightPreset: 'daylight',
  camera: { pos: [-1.25, 2.08, 6.45], target: [-0.95, 0.14, 0.0], fov: 35 },

  /**
   * Skulpturale 3D-Pilot-Brücke & Fail-Forward-Weiche auf Kalkstein-Sockel.
   */
  mount3D(stage, ctx) {
    const { materials, store, showToast } = ctx;
    const COLORS = materials.STUDIO_COLORS;
    const petrolHex = COLORS.petrol ?? 0x145c6b;
    const petrolBrightHex = COLORS.petrolBright ?? 0x3fa2b5;
    const copperHex = COLORS.copper ?? 0xd64527;
    const brassHex = COLORS.brass ?? 0xb89b72;

    // Responsive camera framing for desktop 16:9 / 4:3 vs mobile portrait
    const applyResponsiveCamera = (immediate = false) => {
      stage.setCamera({ ...getResponsiveCamera(), immediate });
    };
    applyResponsiveCamera(true);
    const onResize = () => applyResponsiveCamera(false);
    window.addEventListener('resize', onResize);

    const floorY = -0.82;
    const initialState = store.get();
    const initialPilot = getPilotState(initialState);

    // 1. Honed Limestone Studio Pedestal
    const pedestal = stage.track(
      materials.createStudioPedestal({
        theme: 'light',
        width: 4.1,
        depth: 2.65,
        thickness: 0.22,
        inlayLine: true
      })
    );
    pedestal.group.position.set(0.06, floorY, 0.08);
    stage.root.add(pedestal.group);

    // Subtle petrol inlaid architectural guide rail on the stone surface
    const railGeom = stage.track(new THREE.BoxGeometry(2.85, 0.004, 0.018));
    const railMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: petrolHex,
        roughness: 0.36,
        metalness: 0.45
      })
    );
    const railMesh = new THREE.Mesh(railGeom, railMat);
    railMesh.position.set(-0.08, floorY + 0.003, -0.1);
    stage.root.add(railMesh);

    // 2. Left Start Dock (Origin: Design Thinking Prototyp)
    const launchPos = new THREE.Vector3(-1.34, floorY, -0.08);
    const launchGroup = new THREE.Group();
    launchGroup.position.copy(launchPos);

    const launchBaseGeom = stage.track(new RoundedBoxGeometry(0.72, 0.09, 0.66, 3, 0.014));
    const launchBaseMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: COLORS.warmStoneMid ?? 0xd8d1c5,
        roughness: 0.72,
        metalness: 0.04
      })
    );
    const launchBase = new THREE.Mesh(launchBaseGeom, launchBaseMat);
    launchBase.position.y = 0.045;
    launchBase.castShadow = true;
    launchBase.receiveShadow = true;
    launchGroup.add(launchBase);

    const launchAccentGeom = stage.track(new RoundedBoxGeometry(0.56, 0.014, 0.022, 2, 0.004));
    const launchAccentMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: copperHex,
        roughness: 0.36,
        metalness: 0.28
      })
    );
    const launchAccent = new THREE.Mesh(launchAccentGeom, launchAccentMat);
    launchAccent.position.set(0, 0.092, 0.27);
    launchGroup.add(launchAccent);

    const launchLabel = stage.track(
      materials.createStudioPlinthLabel('DT 10', 'Prototyp', { theme: 'light', accent: false })
    );
    launchLabel.mesh.scale.setScalar(0.78);
    launchLabel.mesh.position.set(0, 0.012, 0.48);
    launchGroup.add(launchLabel.mesh);
    stage.root.add(launchGroup);

    // 3. Four Interlocking Architectural Pilot Pillars (01..04)
    const pillarXs = [-0.62, -0.18, 0.26, 0.70];
    const pillarZ = -0.1;
    const pillarControllers = [];

    // Shared horizontal brass tie-beam threading through all 4 piers
    const tieBeamGeom = stage.track(new THREE.CylinderGeometry(0.022, 0.022, 1.72, 18));
    const tieBeamMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: brassHex,
        roughness: 0.28,
        metalness: 0.74
      })
    );
    const tieBeam = new THREE.Mesh(tieBeamGeom, tieBeamMat);
    tieBeam.rotation.z = Math.PI * 0.5;
    tieBeam.position.set(0.04, floorY + 0.34, pillarZ);
    tieBeam.castShadow = true;
    stage.root.add(tieBeam);

    // Architectural rear bridge girder connecting all 4 interlocking piers cleanly behind the rising tokens
    const deckGeom = stage.track(new RoundedBoxGeometry(1.88, 0.09, 0.12, 3, 0.012));
    const deckMat = stage.track(
      new THREE.MeshPhysicalMaterial({
        color: 0xf4f1eb,
        roughness: 0.24,
        metalness: 0.08,
        transmission: 0.28,
        transparent: true,
        opacity: 0.90
      })
    );
    const bridgeDeck = new THREE.Mesh(deckGeom, deckMat);
    bridgeDeck.position.set(0.04, floorY + 0.50, pillarZ - 0.25);
    bridgeDeck.castShadow = true;
    bridgeDeck.receiveShadow = true;
    stage.root.add(bridgeDeck);

    // Shared geometries for pillar masonry
    const stoneFootGeom = stage.track(new RoundedBoxGeometry(0.37, 0.12, 0.54, 3, 0.015));
    const stoneFootMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: COLORS.warmStoneMid ?? 0xd8d1c5,
        roughness: 0.78,
        metalness: 0.04
      })
    );
    const interlockKeyGeom = stage.track(new RoundedBoxGeometry(0.11, 0.16, 0.22, 2, 0.01));
    const interlockKeyMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0xe7e1d6,
        roughness: 0.65,
        metalness: 0.08
      })
    );
    const plateGeom = stage.track(new THREE.PlaneGeometry(0.28, 0.192));

    PILOT_PILLARS.forEach((pillar, i) => {
      const pGroup = new THREE.Group();
      pGroup.name = `pilot-pillar-${pillar.key}`;
      pGroup.position.set(pillarXs[i], floorY, pillarZ);

      // Honed limestone footing
      const foot = new THREE.Mesh(stoneFootGeom, stoneFootMat);
      foot.position.y = 0.06;
      foot.castShadow = true;
      foot.receiveShadow = true;
      pGroup.add(foot);

      // Interlocking masonry key connecting to next pillar
      if (i < PILOT_PILLARS.length - 1) {
        const keyMesh = new THREE.Mesh(interlockKeyGeom, interlockKeyMat);
        keyMesh.position.set(0.22, 0.24, 0);
        keyMesh.castShadow = true;
        keyMesh.receiveShadow = true;
        pGroup.add(keyMesh);
      }

      // Movable Petrol Pillar Core + Sculptural Token Capital (clears rear girder & upper arc at all heights)
      const liftGroup = new THREE.Group();
      const coreGeom = stage.track(new RoundedBoxGeometry(0.31, 0.48, 0.40, 3, 0.018));
      const coreMat = stage.track(
        new THREE.MeshStandardMaterial({
          color: petrolHex,
          roughness: 0.38,
          metalness: 0.18,
          emissive: new THREE.Color(petrolHex),
          emissiveIntensity: 0.04
        })
      );
      const coreMesh = new THREE.Mesh(coreGeom, coreMat);
      coreMesh.position.y = 0.32;
      coreMesh.castShadow = true;
      coreMesh.receiveShadow = true;
      liftGroup.add(coreMesh);

      // Brass precision collar around pillar shoulder
      const collarGeom = stage.track(new RoundedBoxGeometry(0.335, 0.026, 0.425, 2, 0.006));
      const collarMat = stage.track(
        new THREE.MeshStandardMaterial({
          color: brassHex,
          roughness: 0.30,
          metalness: 0.72
        })
      );
      const collarMesh = new THREE.Mesh(collarGeom, collarMat);
      collarMesh.position.y = 0.555;
      liftGroup.add(collarMesh);

      // Sculptural ceramic/anodized token capital on top of each pillar
      const token = stage.track(
        materials.createSculpturalNode({
          radius: 0.142,
          height: 0.075,
          tone: 'inno',
          label: pillar.indexLabel
        })
      );
      token.group.position.set(0, 0.612, 0);
      liftGroup.add(token.group);

      // Crisp engraved front readout plate
      const { index: initIdx } = getOptionMeta(pillar, initialPilot[pillar.key]);
      const initFailGlow = pillar.key === 'failRule' && initialPilot.stage === 1;
      let plateTex = createPillarPlateTexture(pillar, initIdx, initFailGlow);
      const plateMat = stage.track(
        new THREE.MeshStandardMaterial({
          map: plateTex,
          roughness: 0.58,
          metalness: 0.04
        })
      );
      const plateMesh = new THREE.Mesh(plateGeom, plateMat);
      plateMesh.position.set(0, 0.32, 0.204);
      liftGroup.add(plateMesh);

      pGroup.add(liftGroup);
      stage.root.add(pGroup);

      const ctrl = {
        pillar,
        group: pGroup,
        liftGroup,
        coreMat,
        collarMat,
        token,
        plateMat,
        plateTex,
        currentLift: 0,
        targetLift: 0,
        currentRot: 0,
        targetRot: 0,
        hovered: false,
        pulse: 0,
        lastOptIdx: initIdx,
        lastFailGlow: initFailGlow,
        updatePlate(optIdx, failGlow) {
          if (optIdx === this.lastOptIdx && failGlow === this.lastFailGlow) return;
          this.lastOptIdx = optIdx;
          this.lastFailGlow = failGlow;
          const nextTex = createPillarPlateTexture(pillar, optIdx, failGlow);
          if (this.plateTex) this.plateTex.dispose();
          this.plateTex = nextTex;
          this.plateMat.map = nextTex;
          this.plateMat.needsUpdate = true;
        },
        disposePlate() {
          if (this.plateTex) {
            this.plateTex.dispose();
            this.plateTex = null;
          }
        }
      };
      stage.track(() => ctrl.disposePlate());

      stage.addInteractive(pGroup, {
        id: `pilot-pillar-${pillar.key}`,
        cursor: 'pointer',
        onHover: (isHover) => {
          ctrl.hovered = isHover;
        },
        onClick: () => {
          const result = cyclePillarOption(store, pillar.key);
          ctrl.pulse = 1.0;
          if (result) {
            showToast(`${result.pillar.ariaName}: ${result.nextOption.label}`);
          }
        }
      });

      pillarControllers.push(ctrl);
    });

    // 4. 3D Decision Gate & Rotating Architectural Switch Pointer
    const gatePos = new THREE.Vector3(1.12, floorY, -0.1);
    const gateGroup = new THREE.Group();
    gateGroup.name = 'pilot-gate';
    gateGroup.position.copy(gatePos);

    const gateColGeom = stage.track(new THREE.CylinderGeometry(0.11, 0.14, 0.72, 24));
    const gateColMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: COLORS.basaltDark ?? 0x1c2026,
        roughness: 0.42,
        metalness: 0.35
      })
    );
    const gateCol = new THREE.Mesh(gateColGeom, gateColMat);
    gateCol.position.y = 0.36;
    gateCol.castShadow = true;
    gateCol.receiveShadow = true;
    gateGroup.add(gateCol);

    const gateHub = stage.track(
      materials.createSculpturalNode({
        radius: 0.21,
        height: 0.10,
        tone: 'anthracite',
        label: ''
      })
    );
    gateHub.group.position.y = 0.76;
    gateGroup.add(gateHub.group);

    // Pivoting Switch Pointer Arm (swings unmistakably between Petrol Rollout & Copper Fail-Forward!)
    const switchPivot = new THREE.Group();
    switchPivot.position.y = 0.84;

    const pointerArmGeom = stage.track(new RoundedBoxGeometry(0.42, 0.036, 0.075, 2, 0.01));
    const pointerArmMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: brassHex,
        roughness: 0.24,
        metalness: 0.78
      })
    );
    const pointerArm = new THREE.Mesh(pointerArmGeom, pointerArmMat);
    pointerArm.position.x = 0.16;
    pointerArm.castShadow = true;
    switchPivot.add(pointerArm);

    const pointerTipGeom = stage.track(new THREE.ConeGeometry(0.068, 0.15, 16));
    const pointerTipMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: petrolBrightHex,
        emissive: new THREE.Color(petrolHex),
        emissiveIntensity: 0.55,
        roughness: 0.28,
        metalness: 0.25
      })
    );
    const pointerTip = new THREE.Mesh(pointerTipGeom, pointerTipMat);
    pointerTip.rotation.z = -Math.PI * 0.5;
    pointerTip.position.x = 0.41;
    pointerTip.castShadow = true;
    switchPivot.add(pointerTip);

    const capPinGeom = stage.track(new THREE.CylinderGeometry(0.065, 0.075, 0.06, 20));
    const capPin = new THREE.Mesh(capPinGeom, pointerArmMat);
    switchPivot.add(capPin);

    gateGroup.add(switchPivot);
    stage.root.add(gateGroup);

    let gateHovered = false;
    stage.addInteractive(gateGroup, {
      id: 'pilot-gate',
      cursor: 'pointer',
      onHover: (h) => {
        gateHovered = h;
      },
      onClick: () => {
        const cur = getPilotState(store.get());
        const nextStage = cur.stage === 0 ? 1 : 0;
        store.updatePilot({ stage: nextStage });
        showToast(nextStage === 0 ? 'Pilot trägt → Ausrollen' : 'Fehlschlag → Fail Forward');
      }
    });

    // 5. Two Luminous 3D Decision Arcs (THREE.TubeGeometry)
    // Arc A: Petrol Rollout Path (Prototype -> 4 Pillars -> Gate -> Rollout Terrace)
    const rolloutDockPos = new THREE.Vector3(1.56, floorY, -0.68);
    const petrolCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.34, floorY + 0.42, -0.08),
      new THREE.Vector3(-0.72, floorY + 0.86, -0.10),
      new THREE.Vector3(0.04, floorY + 0.94, -0.10),
      new THREE.Vector3(0.76, floorY + 0.88, -0.10),
      new THREE.Vector3(1.12, floorY + 0.83, -0.10),
      new THREE.Vector3(1.38, floorY + 0.68, -0.38),
      new THREE.Vector3(1.56, floorY + 0.36, -0.68)
    ]);
    const petrolArcGeom = stage.track(new THREE.TubeGeometry(petrolCurve, 64, 0.023, 12, false));
    const petrolArcMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: petrolBrightHex,
        emissive: new THREE.Color(petrolHex),
        emissiveIntensity: 0.72,
        roughness: 0.28,
        metalness: 0.24,
        transparent: true,
        opacity: 0.96
      })
    );
    const petrolArcMesh = new THREE.Mesh(petrolArcGeom, petrolArcMat);
    petrolArcMesh.castShadow = true;
    stage.root.add(petrolArcMesh);

    // Arc B: Warm Copper Fail-Forward Return Arc (Gate -> Foreground Sweep -> Iteration Sockel)
    const iterationDockPos = new THREE.Vector3(-0.56, floorY, 0.84);
    const copperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.12, floorY + 0.83, -0.10),
      new THREE.Vector3(1.30, floorY + 0.84, 0.44),
      new THREE.Vector3(0.74, floorY + 0.76, 0.94),
      new THREE.Vector3(0.06, floorY + 0.56, 0.96),
      new THREE.Vector3(-0.56, floorY + 0.22, 0.84)
    ]);
    const copperArcGeom = stage.track(new THREE.TubeGeometry(copperCurve, 64, 0.024, 12, false));
    const copperArcMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: copperHex,
        emissive: new THREE.Color(copperHex),
        emissiveIntensity: 0.14,
        roughness: 0.32,
        metalness: 0.24,
        transparent: true,
        opacity: 0.34
      })
    );
    const copperArcMesh = new THREE.Mesh(copperArcGeom, copperArcMat);
    copperArcMesh.castShadow = true;
    stage.root.add(copperArcMesh);

    // Subtle return hairline closing the learning loop from Iteration Dock back to Launch Dock
    const loopCloseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.68, floorY + 0.10, 0.76),
      new THREE.Vector3(-1.14, floorY + 0.14, 0.54),
      new THREE.Vector3(-1.34, floorY + 0.14, 0.16)
    ]);
    const loopCloseGeom = stage.track(new THREE.TubeGeometry(loopCloseCurve, 28, 0.011, 8, false));
    const loopCloseMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: copperHex,
        emissive: new THREE.Color(copperHex),
        emissiveIntensity: 0.1,
        roughness: 0.42,
        transparent: true,
        opacity: 0.32
      })
    );
    const loopCloseMesh = new THREE.Mesh(loopCloseGeom, loopCloseMat);
    stage.root.add(loopCloseMesh);

    // Traveling light pulse beads along active arc
    const pulseGeom = stage.track(new THREE.SphereGeometry(0.052, 18, 18));
    const petrolPulseMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0xe6fbff,
        emissive: new THREE.Color(petrolBrightHex),
        emissiveIntensity: 1.5,
        roughness: 0.15
      })
    );
    const petrolPulse = new THREE.Mesh(pulseGeom, petrolPulseMat);
    stage.root.add(petrolPulse);

    const copperPulseMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0xfff0e8,
        emissive: new THREE.Color(copperHex),
        emissiveIntensity: 1.5,
        roughness: 0.15
      })
    );
    const copperPulse = new THREE.Mesh(pulseGeom, copperPulseMat);
    stage.root.add(copperPulse);

    // 6. Right-Back Rollout Terrace ("Ausrollen / Skalieren") with 3 scaled EXOFOL PX cards
    const rolloutGroup = new THREE.Group();
    rolloutGroup.name = 'pilot-rollout';
    rolloutGroup.position.copy(rolloutDockPos);

    const rolloutToken = stage.track(
      materials.createSculpturalNode({
        radius: 0.36,
        height: 0.11,
        tone: 'inno',
        label: ''
      })
    );
    rolloutToken.group.position.y = 0.055;
    rolloutGroup.add(rolloutToken.group);

    const rolloutSign = stage.track(createDockSignMesh('AUSROLLEN', 'Skalieren', 'inno'));
    rolloutSign.mesh.scale.setScalar(0.82);
    rolloutSign.mesh.position.set(0.02, 0.014, 0.42);
    rolloutGroup.add(rolloutSign.mesh);

    // 3 architectural scaled sample monoliths using the REAL chosen EXOFOL PX material
    const rolloutCardsGroup = new THREE.Group();
    const miniCardGeom = stage.track(new RoundedBoxGeometry(0.22, 0.34, 0.024, 2, 0.006));
    const initialFoilMat = materials.getFoilMaterial(initialState.selectedSampleId, { repeat: [0.8, 1.1] });
    const rolloutCardMeshes = [];
    for (let k = 0; k < 3; k++) {
      const m = new THREE.Mesh(miniCardGeom, initialFoilMat);
      m.position.set((k - 1) * 0.17, 0.28, (k - 1) * -0.045);
      m.rotation.y = -0.34 + (k - 1) * 0.12;
      m.castShadow = true;
      m.receiveShadow = true;
      rolloutCardsGroup.add(m);
      rolloutCardMeshes.push(m);
    }
    rolloutGroup.add(rolloutCardsGroup);
    stage.root.add(rolloutGroup);

    stage.addInteractive(rolloutGroup, {
      id: 'pilot-rollout',
      cursor: 'pointer',
      onClick: () => {
        store.updatePilot({ stage: 0 });
        showToast('Pilot trägt → Ausrollen');
      }
    });

    // 7. Foreground Iteration Sockel ("Fail Forward · Lernen")
    const iterGroup = new THREE.Group();
    iterGroup.name = 'pilot-iteration';
    iterGroup.position.copy(iterationDockPos);

    const iterToken = stage.track(
      materials.createSculpturalNode({
        radius: 0.36,
        height: 0.10,
        tone: 'stone',
        label: ''
      })
    );
    iterToken.group.position.y = 0.05;
    iterGroup.add(iterToken.group);

    // Glowing copper halo ring around the Iteration Sockel
    const iterHaloGeom = stage.track(new THREE.TorusGeometry(0.39, 0.017, 12, 48));
    const iterHaloMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: copperHex,
        emissive: new THREE.Color(copperHex),
        emissiveIntensity: 0.15,
        roughness: 0.30,
        metalness: 0.32,
        transparent: true,
        opacity: 0.35
      })
    );
    const iterHalo = new THREE.Mesh(iterHaloGeom, iterHaloMat);
    iterHalo.rotation.x = Math.PI * 0.5;
    iterHalo.position.y = 0.105;
    iterGroup.add(iterHalo);

    const iterSign = stage.track(createDockSignMesh('FAIL FORWARD', 'Iteration +1', 'copper'));
    iterSign.mesh.scale.setScalar(0.84);
    iterSign.mesh.position.set(0.58, 0.014, 0.22);
    iterGroup.add(iterSign.mesh);
    stage.root.add(iterGroup);

    stage.addInteractive(iterGroup, {
      id: 'pilot-iteration',
      cursor: 'pointer',
      onClick: () => {
        store.updatePilot({ stage: 1 });
        showToast('Fehlschlag → Fail Forward');
      }
    });

    // 8. Hero Prototype Specimen on Controlled Studio Cradle (glides cleanly to Iteration Sockel on Fail Forward!)
    const specimenRig = new THREE.Group();
    specimenRig.name = 'pilot-specimen';

    const cradleGeom = stage.track(new RoundedBoxGeometry(0.48, 0.05, 0.26, 3, 0.01));
    const cradleMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: COLORS.basaltDark ?? 0x1c2026,
        roughness: 0.42,
        metalness: 0.36
      })
    );
    const cradle = new THREE.Mesh(cradleGeom, cradleMat);
    cradle.position.y = 0.025;
    cradle.castShadow = true;
    cradle.receiveShadow = true;
    specimenRig.add(cradle);

    const specimen = stage.track(
      materials.createFoilSpecimen({
        variant: initialState.selectedSampleId,
        width: 0.62,
        height: 0.88,
        thickness: 0.044,
        bend: 0.065,
        prototypeBadge: initialState.selectedPrototypeId,
        labelOnBack: true,
        foilRepeat: [1.1, 1.5]
      })
    );
    specimen.group.position.set(0, 0.49, 0);
    specimen.group.rotation.x = -0.08;
    specimenRig.add(specimen.group);
    stage.root.add(specimenRig);

    stage.addInteractive(specimenRig, {
      id: 'pilot-specimen',
      cursor: 'pointer',
      onHover: (h) => specimen.setHighlight(h ? 'hover' : 'idle'),
      onClick: () => {
        const cur = getPilotState(store.get());
        const nextStage = cur.stage === 0 ? 1 : 0;
        store.updatePilot({ stage: nextStage });
        showToast(nextStage === 0 ? 'Pilot trägt → Ausrollen' : 'Fehlschlag → kontrollierte Iteration');
      }
    });

    // Smooth controlled spline from Start Launch Dock to Iteration Sockel (gentle lift, never falls!)
    const specimenGlideCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(launchPos.x, floorY + 0.095, launchPos.z),
      new THREE.Vector3(-1.12, floorY + 0.34, 0.36),
      new THREE.Vector3(-0.84, floorY + 0.28, 0.72),
      new THREE.Vector3(iterationDockPos.x, floorY + 0.105, iterationDockPos.z)
    ]);

    // Animation state variables
    let currentFailT = initialPilot.stage; // 0 = Pilot trägt, 1 = Fail Forward
    let targetFailT = initialPilot.stage;
    let currentSwitchAngle = initialPilot.stage === 0 ? 0.82 : -1.25;

    function syncVisualTargets(state) {
      const pilot = getPilotState(state);
      targetFailT = pilot.stage;

      pillarControllers.forEach((ctrl) => {
        const { index, option } = getOptionMeta(ctrl.pillar, pilot[ctrl.pillar.key]);
        const isFailPillarActive = ctrl.pillar.key === 'failRule' && pilot.stage === 1;
        ctrl.targetLift = (option.heightStep - 0.54) * 0.45 + (isFailPillarActive ? 0.055 : 0);
        ctrl.targetRot = index * 0.42;
        ctrl.updatePlate(index, isFailPillarActive);
      });
    }

    syncVisualTargets(initialState);

    const unsubStore = store.subscribe((state, keys) => {
      if (keys.includes('s08Pilot')) {
        syncVisualTargets(state);
      }
      if (keys.includes('selectedPrototypeId')) {
        specimen.setPrototypeBadge(state.selectedPrototypeId);
      }
      if (keys.includes('selectedSampleId')) {
        const nextMat = materials.getFoilMaterial(state.selectedSampleId, { repeat: [1.1, 1.5] });
        specimen.foilMesh.material = nextMat;
        const miniMat = materials.getFoilMaterial(state.selectedSampleId, { repeat: [0.8, 1.1] });
        rolloutCardMeshes.forEach((m) => {
          m.material = miniMat;
        });
      }
    });

    // Per-frame studio animation loop (respecting reducedMotion!)
    const tempVec = new THREE.Vector3();
    stage.onFrame((elapsed, dt, { reducedMotion }) => {
      const kFast = reducedMotion ? 1 : 1 - Math.exp(-dt * 8.0);
      const kGlide = reducedMotion ? 1 : 1 - Math.exp(-dt * 4.4);

      currentFailT += (targetFailT - currentFailT) * kGlide;
      const carryWeight = 1 - currentFailT;
      const failWeight = currentFailT;

      // 1. Specimen glides smoothly onto Iteration Sockel (or rests proudly on Start Dock)
      specimenGlideCurve.getPoint(THREE.MathUtils.clamp(currentFailT, 0, 1), tempVec);
      const idleFloat = reducedMotion ? 0 : Math.sin(elapsed * 1.5) * 0.012;
      specimenRig.position.set(tempVec.x, tempVec.y + idleFloat, tempVec.z);
      specimenRig.rotation.y = THREE.MathUtils.lerp(0.28, 0.14, currentFailT);
      specimenRig.rotation.z = reducedMotion ? 0 : Math.sin(currentFailT * Math.PI) * -0.05;

      // 2. Decision Switch Pointer swings decisively between Petrol Rollout (+0.82 rad) & Copper Return (-1.25 rad)
      const desiredAngle = THREE.MathUtils.lerp(0.82, -1.25, targetFailT);
      currentSwitchAngle += (desiredAngle - currentSwitchAngle) * kFast;
      switchPivot.rotation.y = currentSwitchAngle;
      switchPivot.position.y = 0.84 + (gateHovered ? 0.025 : 0);

      pointerTipMat.color.setHex(failWeight > 0.5 ? copperHex : petrolBrightHex);
      pointerTipMat.emissive.setHex(failWeight > 0.5 ? copperHex : petrolHex);
      pointerTipMat.emissiveIntensity = 0.55 + Math.abs(failWeight - 0.5) * 0.65;

      // 3. Arc luminosity & pulse beads
      petrolArcMat.opacity = 0.28 + carryWeight * 0.70;
      petrolArcMat.emissiveIntensity = 0.08 + carryWeight * 0.78;
      copperArcMat.opacity = 0.24 + failWeight * 0.74;
      copperArcMat.emissiveIntensity = 0.06 + failWeight * 0.84;
      loopCloseMat.opacity = 0.16 + failWeight * 0.68;
      loopCloseMat.emissiveIntensity = 0.05 + failWeight * 0.52;

      const petrolPhase = reducedMotion ? 0.62 : (elapsed * 0.28) % 1;
      petrolCurve.getPoint(petrolPhase, petrolPulse.position);
      petrolPulse.visible = carryWeight > 0.08;
      petrolPulse.scale.setScalar(0.55 + carryWeight * 0.55);

      const copperPhase = reducedMotion ? 0.56 : (elapsed * 0.34) % 1;
      copperCurve.getPoint(copperPhase, copperPulse.position);
      copperPulse.visible = failWeight > 0.08;
      copperPulse.scale.setScalar(0.55 + failWeight * 0.55);

      // 4. Rollout Terrace (rises proudly when Pilot trägt, settles calmly in standby on Fail Forward)
      rolloutCardsGroup.position.y = THREE.MathUtils.lerp(-0.10, 0.06, carryWeight);
      rolloutCardMeshes.forEach((mesh, idx) => {
        const spread = THREE.MathUtils.lerp(0.08, 0.18, carryWeight);
        mesh.position.x = (idx - 1) * spread;
        mesh.position.y = 0.28 + (idx === 1 ? 0.03 * carryWeight : 0);
        mesh.scale.setScalar(0.86 + carryWeight * 0.16);
      });

      // 5. Iteration Sockel copper halo glows warmly when Fail Forward is active
      iterHaloMat.opacity = 0.26 + failWeight * 0.72;
      iterHaloMat.emissiveIntensity = 0.08 + failWeight * 0.85;
      const haloScale = 1 + (reducedMotion ? 0 : Math.sin(elapsed * 2.6) * 0.025 * failWeight);
      iterHalo.scale.setScalar(haloScale);

      // 6. Four interactive Pilot Pillars smooth lift, pulse & hover emphasis
      pillarControllers.forEach((ctrl) => {
        if (ctrl.pulse > 0.001) {
          ctrl.pulse = Math.max(0, ctrl.pulse - dt * 3.2);
        }
        const hoverBoost = ctrl.hovered ? 0.055 : 0;
        const clickBounce = Math.sin(ctrl.pulse * Math.PI) * 0.055;
        const desiredY = ctrl.targetLift + hoverBoost + clickBounce;
        ctrl.currentLift += (desiredY - ctrl.currentLift) * kFast;
        ctrl.liftGroup.position.y = ctrl.currentLift;

        ctrl.currentRot += (ctrl.targetRot - ctrl.currentRot) * kFast;
        ctrl.token.group.rotation.y = ctrl.currentRot;

        const isFailEmph = ctrl.pillar.key === 'failRule' && failWeight > 0.45;
        ctrl.coreMat.color.setHex(isFailEmph ? 0x204d59 : petrolHex);
        ctrl.coreMat.emissive.setHex(isFailEmph ? copperHex : petrolBrightHex);
        ctrl.coreMat.emissiveIntensity =
          (ctrl.hovered ? 0.24 : 0.05) + ctrl.pulse * 0.35 + (isFailEmph ? 0.18 : 0);
        ctrl.collarMat.color.setHex(isFailEmph ? copperHex : brassHex);
      });
    });

    return () => {
      window.removeEventListener('resize', onResize);
      unsubStore();
    };
  },

  /**
   * Minimalistische Bühnen-UI (Ziel: 16–22 sichtbare Wörter!).
   * 4 interaktive Pilot-Stellhebel + Live-Fail-Forward-Schalter.
   */
  mountUI(overlay, ctx) {
    ensureScopedStyles();
    const { el, store, createSkillChip } = ctx;

    const leverRefs = new Map();

    const leversWrap = el('div', {
      class: 's08-levers',
      role: 'group',
      'aria-label': 'Vier Pilot-Stellhebel durchschalten'
    });

    for (const pillar of PILOT_PILLARS) {
      const valEl = el('span', { class: 's08-lever__val' });
      const pipEls = pillar.options.map(() => el('span', { class: 's08-pip' }));
      const btn = el(
        'button',
        {
          type: 'button',
          class: 's08-lever',
          dataset: { pillar: pillar.key },
          title: `${pillar.ariaName} wechseln`,
          onClick: () => {
            cyclePillarOption(store, pillar.key);
          }
        },
        el('span', { class: 's08-lever__idx', 'aria-hidden': 'true' }, pillar.indexLabel),
        el('span', { class: 's08-lever__key' }, pillar.uiLabel),
        valEl,
        el('span', { class: 's08-lever__pips', 'aria-hidden': 'true' }, pipEls)
      );
      leverRefs.set(pillar.key, { btn, valEl, pipEls, pillar });
      leversWrap.appendChild(btn);
    }

    const btnCarry = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--sm pill-control--inno',
        dataset: { stage: '0' },
        onClick: () => store.updatePilot({ stage: 0 })
      },
      'Pilot trägt'
    );

    const btnFail = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--sm',
        dataset: { stage: '1' },
        onClick: () => store.updatePilot({ stage: 1 })
      },
      'Fehlschlag → Lernen'
    );

    const outcomeStrip = el(
      'div',
      {
        class: 'choice-strip s08-outcome',
        role: 'group',
        'aria-label': 'Pilot-Ausgang simulieren'
      },
      btnCarry,
      btnFail
    );

    const col = el(
      'div',
      { class: 'slide-col' },
      el(
        'div',
        { class: 'slide-head' },
        el(
          'div',
          { class: 'skill-row' },
          createSkillChip('inno', true),
          el('span', { class: 'case-badge' }, 'Pilotvorschlag')
        ),
        el('h1', { class: 'slide-title' }, 'Vom Prototyp zum Pilot.')
      ),
      leversWrap,
      outcomeStrip
    );

    overlay.appendChild(col);

    function syncUI(state) {
      const pilot = getPilotState(state);
      for (const [key, ref] of leverRefs.entries()) {
        const { index, option } = getOptionMeta(ref.pillar, pilot[key]);
        ref.valEl.textContent = option.label;
        ref.pipEls.forEach((pip, i) => pip.classList.toggle('is-on', i === index));
        ref.btn.classList.toggle('is-fail-emphasis', key === 'failRule' && pilot.stage === 1);
        ref.btn.setAttribute(
          'aria-label',
          `${ref.pillar.ariaName}: ${option.label}. Klicken zum Wechseln.`
        );
      }

      const isCarry = pilot.stage === 0;
      btnCarry.classList.toggle('is-active', isCarry);
      btnCarry.setAttribute('aria-pressed', isCarry ? 'true' : 'false');
      btnFail.classList.toggle('is-active', !isCarry);
      btnFail.setAttribute('aria-pressed', !isCarry ? 'true' : 'false');
    }

    syncUI(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('s08Pilot')) syncUI(state);
    });

    return () => unsub();
  },

  /**
   * Interaktives architektonisches 2D-SVG-Fallback (?fallback=2d / ohne WebGL).
   * Alle 4 Säulen und die Pilot-Weiche sind direkt im SVG klickbar!
   */
  renderFallback2D(container, ctx) {
    ensureScopedStyles();
    const { store, prototypes } = ctx;
    const SVG_NS = 'http://www.w3.org/2000/svg';

    function svgEl(tag, attrs = {}, text = null) {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
      if (text !== null) node.textContent = text;
      return node;
    }

    const wrap = document.createElement('div');
    wrap.className = 'fallback-scene s08-fallback-wrap';

    const svg = svgEl('svg', {
      viewBox: '0 0 760 460',
      class: 's08-fallback-svg',
      role: 'img',
      'aria-label': 'Architektonische Pilot-Brücke vom Prototyp über vier Säulen zur Weiche Skalieren oder Fail Forward'
    });

    // Studio limestone platform backdrop
    svg.appendChild(
      svgEl('polygon', {
        points: '48,324 686,288 732,396 86,436',
        fill: '#e4ded3',
        stroke: '#cfc7b8',
        'stroke-width': '2'
      })
    );
    svg.appendChild(
      svgEl('line', {
        x1: '98',
        y1: '398',
        x2: '684',
        y2: '362',
        stroke: '#b89b72',
        'stroke-width': '2',
        'stroke-opacity': '0.65'
      })
    );

    // Decision arcs (Petrol Rollout & Copper Fail-Forward Return)
    const petrolPath = svgEl('path', {
      d: 'M 122 206 C 218 148, 430 144, 548 192 C 594 210, 624 176, 658 156',
      fill: 'none',
      stroke: '#145c6b',
      'stroke-width': '7',
      'stroke-linecap': 'round'
    });
    svg.appendChild(petrolPath);

    const copperPath = svgEl('path', {
      d: 'M 548 192 C 626 244, 594 374, 412 384 C 314 390, 260 368, 226 346',
      fill: 'none',
      stroke: '#d64527',
      'stroke-width': '7',
      'stroke-linecap': 'round'
    });
    svg.appendChild(copperPath);

    const returnHairline = svgEl('path', {
      d: 'M 192 332 C 138 318, 108 290, 114 252',
      fill: 'none',
      stroke: '#d64527',
      'stroke-width': '2.5',
      'stroke-dasharray': '6 6'
    });
    svg.appendChild(returnHairline);

    // Bridge tie-bar behind pillars
    svg.appendChild(
      svgEl('rect', {
        x: '198',
        y: '240',
        width: '324',
        height: '8',
        rx: '4',
        fill: '#b89b72'
      })
    );

    // Four interactive architectural pillars
    const pillarXs = [212, 294, 376, 458];
    const svgPillars = new Map();

    PILOT_PILLARS.forEach((pillar, idx) => {
      const x = pillarXs[idx];
      const g = svgEl('g', {
        class: 's08-svg-hit',
        tabindex: '0',
        role: 'button',
        'aria-label': `${pillar.ariaName} wechseln`
      });

      const baseRect = svgEl('rect', {
        x: x - 34,
        y: 288,
        width: 68,
        height: 22,
        rx: 5,
        fill: '#d8d1c5',
        stroke: '#bfb7a8',
        'stroke-width': '1.5'
      });
      const bodyRect = svgEl('rect', {
        x: x - 28,
        y: 186,
        width: 56,
        height: 106,
        rx: 7,
        fill: '#145c6b'
      });
      const hoverRing = svgEl('rect', {
        class: 's08-svg-hover-ring',
        x: x - 31,
        y: 183,
        width: 62,
        height: 112,
        rx: 9,
        fill: 'none',
        stroke: '#b89b72',
        'stroke-width': '2',
        'stroke-opacity': '0'
      });
      const cap = svgEl('ellipse', {
        cx: x,
        cy: 184,
        rx: 24,
        ry: 8,
        fill: '#3fa2b5',
        stroke: '#b89b72',
        'stroke-width': '2'
      });
      const numText = svgEl(
        'text',
        {
          x,
          y: 214,
          'text-anchor': 'middle',
          fill: '#f4f1eb',
          'font-family': 'SF Mono, Menlo, monospace',
          'font-size': '13',
          'font-weight': '700'
        },
        pillar.indexLabel
      );
      const shortText = svgEl(
        'text',
        {
          x,
          y: 234,
          'text-anchor': 'middle',
          fill: 'rgba(244,241,235,0.82)',
          'font-family': 'SF Mono, Menlo, monospace',
          'font-size': '8.5',
          'font-weight': '600'
        },
        pillar.shortTitle
      );
      const optText = svgEl('text', {
        x,
        y: 328,
        'text-anchor': 'middle',
        fill: '#1a1e24',
        'font-family': 'Helvetica Neue, Arial, sans-serif',
        'font-size': '10.5',
        'font-weight': '600'
      });

      const pips = [0, 1, 2].map((pi) =>
        svgEl('circle', {
          cx: x - 12 + pi * 12,
          cy: 266,
          r: 3.5,
          fill: '#f4f1eb',
          'fill-opacity': '0.35'
        })
      );

      g.append(baseRect, hoverRing, bodyRect, cap, numText, shortText, optText, ...pips);
      const trigger = () => cyclePillarOption(store, pillar.key);
      g.addEventListener('click', trigger);
      g.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          trigger();
        }
      });

      svg.appendChild(g);
      svgPillars.set(pillar.key, { bodyRect, hoverRing, cap, numText, shortText, optText, pips, pillar, x });
    });

    // Rollout Terrace (Right-Top)
    const rolloutG = svgEl('g', {
      class: 's08-svg-hit',
      tabindex: '0',
      role: 'button',
      'aria-label': 'Pilot trägt: Ausrollen simulieren'
    });
    rolloutG.append(
      svgEl('ellipse', { cx: 662, cy: 176, rx: 58, ry: 20, fill: '#145c6b', stroke: '#b89b72', 'stroke-width': '2' })
    );
    const rolloutCardsG = svgEl('g', {});
    [-20, 0, 20].forEach((dx, k) => {
      rolloutCardsG.appendChild(
        svgEl('rect', {
          x: 648 + dx,
          y: 112 - (k === 1 ? 6 : 0),
          width: 28,
          height: 46,
          rx: 4,
          fill: '#2f353b',
          stroke: '#f4f1eb',
          'stroke-width': '1.2'
        })
      );
    });
    rolloutG.append(
      rolloutCardsG,
      svgEl(
        'text',
        {
          x: 662,
          y: 214,
          'text-anchor': 'middle',
          fill: '#145c6b',
          'font-family': 'SF Mono, Menlo, monospace',
          'font-size': '12',
          'font-weight': '700'
        },
        'AUSROLLEN'
      )
    );
    rolloutG.addEventListener('click', () => store.updatePilot({ stage: 0 }));
    svg.appendChild(rolloutG);

    // Decision Switch Hub
    const gateG = svgEl('g', {
      class: 's08-svg-hit',
      tabindex: '0',
      role: 'button',
      'aria-label': 'Pilot-Weiche umschalten'
    });
    gateG.append(
      svgEl('circle', {
        cx: 548,
        cy: 192,
        r: 22,
        fill: '#2f353b',
        stroke: '#b89b72',
        'stroke-width': '3'
      })
    );
    const switchNeedle = svgEl('line', {
      x1: 548,
      y1: 192,
      x2: 584,
      y2: 172,
      stroke: '#3fa2b5',
      'stroke-width': '5',
      'stroke-linecap': 'round'
    });
    gateG.append(
      switchNeedle,
      svgEl('circle', { cx: 548, cy: 192, r: 6, fill: '#f4f1eb' })
    );
    gateG.addEventListener('click', () => {
      const cur = getPilotState(store.get());
      store.updatePilot({ stage: cur.stage === 0 ? 1 : 0 });
    });
    svg.appendChild(gateG);

    // Foreground Iteration Sockel
    const iterG = svgEl('g', {
      class: 's08-svg-hit',
      tabindex: '0',
      role: 'button',
      'aria-label': 'Fehlschlag simulieren: Fail Forward'
    });
    const iterRing = svgEl('ellipse', {
      cx: 214,
      cy: 356,
      rx: 60,
      ry: 21,
      fill: '#f4f1eb',
      stroke: '#d64527',
      'stroke-width': '3'
    });
    iterG.append(
      iterRing,
      svgEl(
        'text',
        {
          x: 214,
          y: 396,
          'text-anchor': 'middle',
          fill: '#d64527',
          'font-family': 'SF Mono, Menlo, monospace',
          'font-size': '11.5',
          'font-weight': '700'
        },
        'FAIL FORWARD · ITERATION +1'
      )
    );
    iterG.addEventListener('click', () => store.updatePilot({ stage: 1 }));
    svg.appendChild(iterG);

    // Start Dock Left
    svg.append(
      svgEl('ellipse', {
        cx: 112,
        cy: 268,
        rx: 52,
        ry: 17,
        fill: '#d8d1c5',
        stroke: '#d64527',
        'stroke-width': '2'
      }),
      svgEl(
        'text',
        {
          x: 112,
          y: 302,
          'text-anchor': 'middle',
          fill: '#505760',
          'font-family': 'SF Mono, Menlo, monospace',
          'font-size': '11',
          'font-weight': '700'
        },
        'DT 10 · PROTOTYP'
      )
    );

    // Moving EXOFOL PX Prototype Card in SVG
    const cardG = svgEl('g', {
      style: 'transition: transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);'
    });
    cardG.append(
      svgEl('rect', {
        x: -36,
        y: -102,
        width: 72,
        height: 100,
        rx: 7,
        fill: '#2f353b',
        stroke: '#565c64',
        'stroke-width': '3'
      }),
      svgEl('rect', {
        x: -24,
        y: -88,
        width: 48,
        height: 10,
        rx: 3,
        fill: '#d64527'
      })
    );
    const cardCodeText = svgEl(
      'text',
      {
        x: 0,
        y: -50,
        'text-anchor': 'middle',
        fill: '#f4f1eb',
        'font-family': 'SF Mono, Menlo, monospace',
        'font-size': '12',
        'font-weight': '700'
      },
      '7016-G1'
    );
    const cardProtoText = svgEl(
      'text',
      {
        x: 0,
        y: -26,
        'text-anchor': 'middle',
        fill: '#d8d1c5',
        'font-family': 'Helvetica Neue, Arial, sans-serif',
        'font-size': '9.5',
        'font-weight': '600'
      },
      'Musterlasche'
    );
    cardG.append(cardCodeText, cardProtoText);
    svg.appendChild(cardG);

    wrap.appendChild(svg);
    container.appendChild(wrap);

    function syncSVG(state) {
      const pilot = getPilotState(state);
      const isFail = pilot.stage === 1;
      const sample = getSampleByKey(state.selectedSampleId);
      const proto = prototypes?.[state.selectedPrototypeId];

      cardCodeText.textContent = sample.caseCode;
      cardProtoText.textContent = proto?.shortLabel || 'Prototyp';
      cardG.setAttribute('transform', isFail ? 'translate(214, 350)' : 'translate(112, 262)');

      petrolPath.setAttribute('stroke-opacity', isFail ? '0.26' : '0.96');
      copperPath.setAttribute('stroke-opacity', isFail ? '0.96' : '0.28');
      returnHairline.setAttribute('stroke-opacity', isFail ? '0.88' : '0.25');

      rolloutCardsG.setAttribute('opacity', isFail ? '0.42' : '1');
      rolloutCardsG.setAttribute('transform', isFail ? 'translate(0, 10)' : 'translate(0, 0)');
      iterRing.setAttribute('stroke-width', isFail ? '4.5' : '2');
      iterRing.setAttribute('fill', isFail ? '#f9ece7' : '#f4f1eb');

      switchNeedle.setAttribute('x2', isFail ? '574' : '586');
      switchNeedle.setAttribute('y2', isFail ? '224' : '170');
      switchNeedle.setAttribute('stroke', isFail ? '#d64527' : '#3fa2b5');

      for (const [key, ref] of svgPillars.entries()) {
        const { index, option } = getOptionMeta(ref.pillar, pilot[key]);
        const liftPx = Math.round((option.heightStep - 0.44) * 95) + (key === 'failRule' && isFail ? 12 : 0);
        const topY = 198 - liftPx;
        const h = 292 - topY;
        const isFailEmph = key === 'failRule' && isFail;

        ref.bodyRect.setAttribute('y', String(topY));
        ref.bodyRect.setAttribute('height', String(h));
        ref.bodyRect.setAttribute('fill', isFailEmph ? '#204d59' : '#145c6b');
        ref.hoverRing.setAttribute('y', String(topY - 3));
        ref.hoverRing.setAttribute('height', String(h + 6));
        ref.cap.setAttribute('cy', String(topY - 2));
        ref.cap.setAttribute('fill', isFailEmph ? '#d64527' : '#3fa2b5');
        ref.numText.setAttribute('y', String(topY + 26));
        ref.shortText.setAttribute('y', String(topY + 44));
        ref.optText.textContent = option.plateText;
        ref.pips.forEach((pip, pi) => {
          pip.setAttribute('fill', pi === index ? (isFailEmph ? '#f2a38f' : '#faf8f4') : '#f4f1eb');
          pip.setAttribute('fill-opacity', pi === index ? '1' : '0.3');
        });
      }
    }

    syncSVG(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('s08Pilot') ||
        keys.includes('selectedSampleId') ||
        keys.includes('selectedPrototypeId')
      ) {
        syncSVG(state);
      }
    });

    return () => unsub();
  },

  /**
   * Vollständige Moderationsnotizen & belegte Primärquellen (Taste N).
   */
  notes: {
    epistemicNote:
      'Fiktiver Pilotvorschlag im Übungsfall „Welches Grau war’s?“ — kombiniert mit belegten NextSkills-Fakten zu Profil #11 und BA3000 S. 39. Keine erfundenen Erfolgszahlen und keine Behauptung realer interner RENOLIT-Abläufe.',
    keyMessage: `${FUTURE_SKILLS_PROFILES.innovation.title} (Profil 11) macht aus einem geprüften Prototyp ein zeitlich begrenztes, verantwortetes Lern-Experiment in der Organisation — inklusive bewusster Fail-Forward-Regel.`,
    spokenPrompt: [
      '„Bis Folie 07 waren wir im Design Thinking (Profil 10): Problem verstehen, Perspektive wechseln und den Prototyp im Kleinen prüfen. Jetzt wechseln wir bewusst zu Profil 11 — Innovationskompetenz.“',
      '„NextSkills beschreibt Innovationskompetenz im Cluster ‚Individuell objektbezogen‘ mit einem Delphi-Mittelwert von 4,3 von 5 (SD 0,75): Entscheidend sind ein experimental mindset, Fehlertoleranz und das Verständnis der Organisation als Innovationsökosystem — mit den Bezugskompetenzen Kreativität, Innovatives Denken und Experimentierbereitschaft.“',
      '„Damit eine gute Muster-Idee im Alltag nicht versandet, braucht sie einen kleinen, sauberen Pilot: Wer trägt Verantwortung? Woran messen wir Wirkung? Welches Zeitfenster gilt? Und was passiert vorab vereinbart bei Fehlschlag?“',
      '„Schalten wir die Weiche einmal live um: Wenn der Pilot nicht trägt, stürzt das Muster nicht ab — es fährt über den Fail-Forward-Bogen kontrolliert in die nächste Lernschleife.“'
    ],
    interactionCue:
      'Zuerst 1–2 der vier Pilot-Säulen (links als Pill oder direkt als 3D-Säule auf der Brücke) auf Zuruf der Jury durchschalten (z. B. Wer, Messgröße, Fenster, Fehlschlag). Danach bewusst den Schalter „Fehlschlag → Lernen“ klicken und beobachten, wie die 3D-Weiche umschwenkt und das Musterstück kontrolliert auf den Iterations-Sockel gleitet.',
    resolution:
      'Klare Abgrenzung im Tandem: Design Thinking (Profil 10) liefert die nutzergeprüfte Idee; Innovationskompetenz (Profil 11) schafft die organisatorische Handlungsfähigkeit (BA3000 S. 39: Kompetenzen + Haltung + Handlungsfähigkeit), diese Idee als verantwortetes Experiment mit Fail Forward zu erproben.',
    timingAndHandoff:
      'Flexibler Richtwert: ca. 1–1,5 Min. (im Kompakt-Pitch 1 Stellhebel + Fail-Forward-Weiche zeigen; in der vertieften Runde gemeinsam mit der Jury alle 4 Stellhebel justieren). Übergabe an S09: „Damit haben wir beide Future Skills im Fall durchgespielt — Design Thinking bis zum Prototyp, Innovation bis zum verantworteten Pilot. Und wo docken beide Future Skills im RENOLIT-Kompetenzmodell an?“',
    factVsCase:
      'Belegte Basis: NextSkills Profil #11 (Cluster „Individuell objektbezogen“, Delphi-Mittelwert 4,3 / 5, SD 0,75; Kernbegriffe experimental mindset, Fail Forward, Fehlertoleranz, Organisation als Innovationsökosystem; Bezugskompetenzen Kreativität, Innovatives Denken, Experimentierbereitschaft) sowie Kursfolie BA3000 S. 39. Fiktiver Pilotvorschlag: Die vier Stellhebel und ihre Optionen sind reine Anschauungsbeispiele für den Übungsfall — ausdrücklich keine Behauptung bestehender interner RENOLIT-Prozesse und keine erfundenen Erfolgsdaten.',
    sourceIds: ['nextskills-11', 'ba3000-s39']
  }
};
