/**
 * Slide S07 — Prototyp im Licht-Test & Iteration (BA3000 „Welches Grau war’s?“)
 *
 * Kernfunktion:
 * - Alle 4 realen EXOFOL-PX-Dunkelgrau-Muster (a, b, c, Nachbarton d Basaltgrau 7012)
 *   stehen gemischt (state.s07Order) unter warmem Innenraumlicht — bestückt mit dem
 *   auf S06 gewählten (oder hier direkt umschaltbaren) Prototyp (state.selectedPrototypeId).
 * - Jeder Prototyp verändert das reale Erkennen physisch & visuell anders:
 *   1. 'tactile-tab'  (Musterlasche): Farb-/Relief-Laschen an den Karten + abgetrennte
 *      Gegen-Lasche der Zielvariante vorne auf dem Tisch (sehr hohe Sicherheit im warmen Licht).
 *   2. 'edge-code'    (Kanten-Code): Präzise Randkerben an der rechten Kante — von frontal
 *      bewusst dezent/leicht weggedreht; erst per Hover, Prüflehre-Klick oder seitliches
 *      Streiflicht werden Kerben & Kantencode klar lesbar (Stärke + Grenze erlebbar!).
 *   3. 'compare-card' (Vergleichskarte): Angesteckte Grau-Referenzkarte zeigt sofort den
 *      Kontrast zu 7012 Basalt & 7016 Narbe — zwischen Glatt (b) und Glatt 2 (c) bleibt
 *      genaues Hinsehen im Streiflicht nötig.
 * - Direkte Lernschleife (Fail Forward · Profil 10 -> Profil 11):
 *   Tippen (3D oder 1–4) -> 180°-Auflösungs-Flip -> Prototyp direkt wechseln & neu mischen.
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { getSampleByKey } from '../data/verified-sources.js';

const SLOT_X = Object.freeze([-2.16, -0.72, 0.72, 2.16]);
const SPEC_WIDTH = 0.98;
const SPEC_HEIGHT = 1.4;
const SPEC_THICKNESS = 0.068;
const PEDESTAL_Y = -0.82;
const CARD_BASE_Y = -0.04;

const PROTOTYPE_QUICK_LIST = Object.freeze([
  { id: 'tactile-tab', short: 'Lasche', title: 'Ablösbare Musterlasche mit Relief-Code' },
  { id: 'edge-code', short: 'Kante', title: 'Kanten-Prägecode mit fühlbaren Randkerben' },
  { id: 'compare-card', short: 'Karte', title: 'Licht-Vergleichskarte mit Referenzfeld' }
]);

// Ephemeral hover sync between 3D cards and 1–4 dock pills (reset cleanly on unmount)
let sharedUiHoverSlot = -1;
let shared3dHoverVariant = null;
let sharedHoverListener = null;

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function shortEmbossing(code) {
  return String(code || '').replace(/\s+00$/, '').trim();
}

function formatTargetChipText(variantKey) {
  const sample = getSampleByKey(variantKey);
  return `Gesucht: ${sample.compactLabel} · ${shortEmbossing(sample.embossingCode)}`;
}

function ensureScopedStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('s07-scoped-styles')) return;

  const style = document.createElement('style');
  style.id = 's07-scoped-styles';
  style.textContent = `
    .slide-overlay[data-slide="s07"] .slide-head {
      gap: 7px;
      max-width: min(680px, 100%);
    }

    .slide-overlay[data-slide="s07"] .s07-head-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .slide-overlay[data-slide="s07"] .s07-skill-mini {
      padding: 3px 9px;
      font-size: 0.68rem;
      letter-spacing: 0.04em;
    }

    .slide-overlay[data-slide="s07"] .s07-question {
      font-size: clamp(1.38rem, 2.55vw, 2.22rem);
      font-weight: 700;
      line-height: 1.09;
      letter-spacing: -0.028em;
      color: var(--studio-ink);
    }

    .slide-overlay[data-slide="s07"] .s07-target-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .slide-overlay[data-slide="s07"] .s07-target-chip {
      border-color: var(--accent-border);
      color: var(--studio-ink);
      background: rgba(24, 28, 34, 0.86);
      font-size: 0.74rem;
      letter-spacing: 0.04em;
      text-transform: none;
    }

    .slide-overlay[data-slide="s07"] .s07-target-chip__dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--accent);
      flex-shrink: 0;
    }

    .slide-overlay[data-slide="s07"] .slide-dock {
      gap: 8px;
    }

    .slide-overlay[data-slide="s07"] .s07-num-btn {
      min-width: 38px;
      padding: 6px 12px;
      font-family: var(--font-mono);
      font-variant-numeric: tabular-nums;
    }

    .slide-overlay[data-slide="s07"] .s07-num-btn.is-hovered {
      border-color: var(--accent);
      transform: translateY(-1px);
    }

    .slide-overlay[data-slide="s07"] .s07-num-btn.is-correct {
      background: var(--ok);
      border-color: var(--ok);
      color: #0b1613;
    }

    .slide-overlay[data-slide="s07"] .s07-num-btn.is-wrong {
      background: var(--warn-bg);
      border-color: var(--warn);
      color: var(--warn);
    }

    .slide-overlay[data-slide="s07"] .s07-shuffle-btn.is-suggested {
      border-color: var(--skill-inno);
      color: var(--skill-inno);
    }

    .slide-overlay[data-slide="s07"] .s07-feedback {
      padding: 6px 14px;
      font-size: clamp(0.78rem, 0.92vw, 0.88rem);
    }

    .slide-overlay[data-slide="s07"] .s07-feedback[hidden] {
      display: none;
    }

    /* 2D Fallback interactive SVG polish */
    #stage-fallback2d .s07-fallback {
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    #stage-fallback2d .s07-fallback svg {
      width: min(920px, 100%);
      max-height: 100%;
      height: auto;
      display: block;
      user-select: none;
    }

    #stage-fallback2d .s07-svg-card {
      cursor: pointer;
      outline: none;
    }

    #stage-fallback2d .s07-svg-card .s07-card-lift {
      transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
    }

    #stage-fallback2d .s07-svg-card:hover .s07-card-lift,
    #stage-fallback2d .s07-svg-card:focus-visible .s07-card-lift {
      transform: translateY(-7px);
    }

    #stage-fallback2d .s07-svg-card .s07-edge-peek {
      opacity: 0.28;
      transform: translateX(-6px);
      transition: opacity 0.22s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
    }

    #stage-fallback2d .s07-svg-card:hover .s07-edge-peek,
    #stage-fallback2d .s07-svg-card:focus-visible .s07-edge-peek,
    #stage-fallback2d .s07-fallback.is-edge-open .s07-svg-card .s07-edge-peek {
      opacity: 1;
      transform: translateX(0);
    }

    #stage-fallback2d .s07-svg-tool {
      cursor: pointer;
      outline: none;
    }

    @media (max-width: 820px) {
      .slide-overlay[data-slide="s07"] .slide-dock {
        gap: 6px;
      }

      .slide-overlay[data-slide="s07"] .choice-strip {
        padding: 4px;
        gap: 5px;
      }
    }

    @media (max-width: 480px) {
      .slide-overlay[data-slide="s07"] .s07-question {
        font-size: clamp(1.16rem, 5.2vw, 1.48rem);
      }

      .slide-overlay[data-slide="s07"] .s07-num-btn {
        min-width: 32px;
        padding: 5px 9px;
      }

      .slide-overlay[data-slide="s07"] .s07-target-chip {
        font-size: 0.68rem;
      }
    }
  `;
  document.head.appendChild(style);
}

// ---------------------------------------------------------------------------
// High-DPI Canvas Textures for S07 Front-Table Physical Companion Tools
// ---------------------------------------------------------------------------

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Detached target Gegen-Lasche texture (matching materials.js tactile-tab design).
 */
function createCounterTabTexture(variant) {
  const c = makeCanvas(560, 260);
  const ctx = c.getContext('2d');
  const accent = variant.isAnthrazit7016 ? '#d64527' : '#145c6b';

  ctx.fillStyle = '#faf7f2';
  ctx.fillRect(0, 0, c.width, c.height);

  // Header band
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, c.width, 58);

  ctx.fillStyle = '#faf7f2';
  ctx.font = '700 23px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText('GEGEN-LASCHE · ZIELMUSTER', 24, 38);

  // Bold case code
  ctx.fillStyle = '#1c2026';
  ctx.font = '700 56px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(variant.code, 24, 126, 360);

  // Official embossing code
  ctx.fillStyle = '#2f3640';
  ctx.font = '700 26px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(`Prägung ${variant.embossingCode}`, 24, 170, 360);

  // Official compact name
  ctx.fillStyle = '#3d4550';
  ctx.font = '600 22px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(variant.shortName, 24, 208, 340);

  // Perforation line along left edge (matching tear-off side)
  ctx.strokeStyle = 'rgba(28, 32, 38, 0.35)';
  ctx.lineWidth = 4;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(9, 66);
  ctx.lineTo(9, 248);
  ctx.stroke();

  // Tactile rib label on right
  ctx.setLineDash([]);
  ctx.fillStyle = '#3d4550';
  ctx.font = '700 17px "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = 'right';
  ctx.fillText(`${variant.notches}× RELIEF`, c.width - 24, 212);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Edge-Code inspection gauge texture (shows target notch count + click-to-pivot cue).
 */
function createEdgeGaugeTexture(variant, inspected) {
  const c = makeCanvas(580, 200);
  const ctx = c.getContext('2d');
  const accent = variant.isAnthrazit7016 ? '#d64527' : '#145c6b';

  ctx.fillStyle = '#1f242c';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = inspected ? '#3ec49a' : 'rgba(244, 241, 235, 0.24)';
  ctx.lineWidth = 5;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);

  // Left copper/petrol accent rail strip
  ctx.fillStyle = accent;
  ctx.fillRect(14, 18, 12, c.height - 36);

  ctx.fillStyle = inspected ? '#3ec49a' : '#f06a4d';
  ctx.font = '700 18px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(
    inspected ? 'KANTEN EINGEDREHT · KLICK ZURÜCK' : 'KANTEN-PRÜFLEHRE · KANTEN DREHEN',
    42,
    48,
    516
  );

  ctx.fillStyle = '#f4f1eb';
  ctx.font = '700 40px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(`${variant.code} · ${variant.notches} ${variant.notches === 1 ? 'Kerbe' : 'Kerben'}`, 42, 112, 516);

  ctx.fillStyle = '#c4cad3';
  ctx.font = '600 19px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(`Prägung ${variant.embossingCode} · Hover / Streiflicht`, 42, 160, 516);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Compare-Card studio calibration bar texture (shows neutral grey vs target luster cue).
 */
function createCompareRefBarTexture(variant, isRaking) {
  const c = makeCanvas(600, 200);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f4f1eb';
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = 'rgba(26, 30, 36, 0.2)';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, c.width - 8, c.height - 8);

  // Neutral grey reference blocks on left
  ctx.fillStyle = '#73787f';
  ctx.fillRect(20, 22, 86, 112);
  ctx.fillStyle = '#2c3238';
  ctx.fillRect(114, 22, 92, 112);

  ctx.fillStyle = '#505760';
  ctx.font = '700 16px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText('NEUTRAL', 22, 164);
  ctx.fillText('REF GLATT 2', 114, 164);

  // Divider
  ctx.fillStyle = '#d64527';
  ctx.fillRect(224, 20, 6, 156);

  ctx.fillStyle = '#145c6b';
  ctx.font = '700 17px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(
    isRaking ? 'STREIFLICHT · KLICK WARM' : 'GLANZ-ABGLEICH · STREIFLICHT',
    244,
    48,
    336
  );

  ctx.fillStyle = '#1c2026';
  ctx.font = '700 32px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(variant.shortName, 244, 98, 336);

  const lusterCue =
    variant.id === 'b'
      ? 'Seidenmatt (Glanz gegen Matt)'
      : variant.id === 'c'
        ? 'Feinkörnig-matt (wie Referenz)'
        : variant.id === 'a'
          ? 'Gerichtete Narbenprägung'
          : 'Nachbarton 7012 (heller/kühler)';

  ctx.fillStyle = '#323942';
  ctx.font = '600 20px "Helvetica Neue", Arial, sans-serif';
  ctx.fillText(lusterCue, 244, 138, 336);

  ctx.fillStyle = '#474f5a';
  ctx.font = '600 17px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText(`Prägung ${variant.embossingCode}`, 244, 172, 336);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Neutral-grey calibration swatch overlay for the right half of each compare-card collar,
 * ensuring compare-card genuinely tests visual contrast & raking-light gloss (no spoiler text on front).
 */
function createNeutralGreyPatchTexture() {
  const c = makeCanvas(256, 196);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#f4f1eb';
  ctx.fillRect(0, 0, c.width, c.height);

  // Neutral 50% grey studio calibration swatch
  ctx.fillStyle = '#73787f';
  ctx.fillRect(10, 12, 236, 98);

  // Subtle 3-step greyscale value bar (light / mid / dark neutral)
  ctx.fillStyle = '#9aa0a8';
  ctx.fillRect(10, 118, 76, 20);
  ctx.fillStyle = '#626870';
  ctx.fillRect(90, 118, 76, 20);
  ctx.fillStyle = '#3c4148';
  ctx.fillRect(170, 118, 76, 20);

  ctx.fillStyle = '#252a30';
  ctx.font = '700 20px "SF Mono", Menlo, Consolas, monospace';
  ctx.fillText('REF: NEUTRALGRAU', 12, 174);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ---------------------------------------------------------------------------
// Slide Definition
// ---------------------------------------------------------------------------

export default {
  id: 's07',
  navLabel: 'Prototyp im Test',
  theme: 'dark',
  layout: 'top-stage-bottom-bar',
  epistemic: 'fall',
  skills: ['dt', 'inno'],
  lightDrag: true,
  defaultLightPreset: 'warm-indoor',
  camera: {
    pos: [0, 1.56, 6.75],
    target: [0, -0.14, 0.14],
    fov: 35
  },

  mount3D(stage, { materials, store, showToast }) {
    const initialState = store.get();
    sharedUiHoverSlot = -1;
    shared3dHoverVariant = null;

    // 1. Dark Basalt Studio Pedestal
    const pedestal = stage.track(
      materials.createStudioPedestal({
        theme: 'dark',
        width: 9.6,
        depth: 4.9,
        thickness: 0.24,
        inlayLine: true
      })
    );
    pedestal.group.position.y = PEDESTAL_Y;
    stage.root.add(pedestal.group);

    // 2. Machined dark-aluminum specimen rail + 4 recessed status strips
    const railGeom = stage.track(new RoundedBoxGeometry(6.1, 0.045, 0.24, 3, 0.009));
    const railMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0x252b34,
        roughness: 0.44,
        metalness: 0.55
      })
    );
    const railMesh = new THREE.Mesh(railGeom, railMat);
    railMesh.position.set(0, PEDESTAL_Y + 0.022, 0);
    railMesh.castShadow = true;
    railMesh.receiveShadow = true;
    stage.root.add(railMesh);

    const slotStrips = [];
    const stripGeom = stage.track(new RoundedBoxGeometry(0.92, 0.014, 0.055, 2, 0.004));
    for (let i = 0; i < 4; i++) {
      const stripMat = stage.track(
        new THREE.MeshStandardMaterial({
          color: 0x3a414c,
          emissive: 0x000000,
          emissiveIntensity: 0,
          roughness: 0.35,
          metalness: 0.3
        })
      );
      const strip = new THREE.Mesh(stripGeom, stripMat);
      strip.position.set(SLOT_X[i], PEDESTAL_Y + 0.008, 0.26);
      stage.root.add(strip);
      slotStrips.push({ mesh: strip, mat: stripMat });
    }

    // 3. Matte studio plinth index labels (1, 2, 3, 4)
    for (let i = 0; i < 4; i++) {
      const label = stage.track(
        materials.createStudioPlinthLabel(String(i + 1), '', { theme: 'dark', accent: false })
      );
      label.mesh.position.set(SLOT_X[i], PEDESTAL_Y + 0.013, 0.5);
      stage.root.add(label.mesh);
    }

    // 4. Four real EXOFOL-PX Foil Specimens ('a', 'b', 'c', 'd'), mapped by variant key
    const specimenEntries = new Map();
    const allVariants = ['a', 'b', 'c', 'd'];

    // Shared neutral-grey calibration patch for compare-card mode (prevents spoiler code on front)
    const neutralPatchTex = stage.track(createNeutralGreyPatchTexture());
    const neutralPatchGeom = stage.track(new RoundedBoxGeometry(0.455, 0.345, 0.01, 2, 0.002));
    const neutralPatchSideMat = stage.track(
      new THREE.MeshStandardMaterial({ color: 0xf4f1eb, roughness: 0.65, metalness: 0.02 })
    );
    const neutralPatchFrontMat = stage.track(
      new THREE.MeshStandardMaterial({ map: neutralPatchTex, roughness: 0.88, metalness: 0.02 })
    );
    const neutralPatchMats = [
      neutralPatchSideMat,
      neutralPatchSideMat,
      neutralPatchSideMat,
      neutralPatchSideMat,
      neutralPatchFrontMat,
      neutralPatchSideMat
    ];

    for (const key of allVariants) {
      const spec = stage.track(
        materials.createFoilSpecimen({
          variant: key,
          width: SPEC_WIDTH,
          height: SPEC_HEIGHT,
          thickness: SPEC_THICKNESS,
          bend: 0,
          prototypeBadge: initialState.selectedPrototypeId,
          labelOnBack: Boolean(initialState.s07Revealed)
        })
      );

      // Attach neutral-grey reference plate over compare-card right side (only visible in compare-card mode)
      const compareNeutralPatch = new THREE.Mesh(neutralPatchGeom, neutralPatchMats);
      compareNeutralPatch.position.set(0.26, -SPEC_HEIGHT * 0.31, (SPEC_THICKNESS + 0.032) * 0.5 + 0.006);
      compareNeutralPatch.visible = initialState.selectedPrototypeId === 'compare-card';
      spec.group.add(compareNeutralPatch);

      const initialSlot = Math.max(0, initialState.s07Order.indexOf(key));
      spec.group.position.set(SLOT_X[initialSlot], CARD_BASE_Y, 0);
      stage.root.add(spec.group);

      const entry = {
        key,
        spec,
        compareNeutralPatch,
        slotIndex: initialSlot,
        targetX: SLOT_X[initialSlot],
        startX: SLOT_X[initialSlot],
        shuffleArcDir: initialSlot % 2 === 0 ? 1 : -1,
        currentX: SLOT_X[initialSlot],
        currentY: CARD_BASE_Y,
        currentZ: 0,
        currentRotY: initialState.s07Revealed
          ? Math.PI
          : initialState.selectedPrototypeId === 'edge-code'
            ? 0.24
            : 0,
        currentRotX: initialState.selectedPrototypeId === 'compare-card' ? -0.09 : -0.03
      };
      specimenEntries.set(key, entry);

      stage.addInteractive(spec.group, {
        id: `s07-card-${key}`,
        cursor: 'pointer',
        onHover(over) {
          shared3dHoverVariant = over ? key : shared3dHoverVariant === key ? null : shared3dHoverVariant;
          if (typeof sharedHoverListener === 'function') {
            sharedHoverListener(shared3dHoverVariant);
          }
        },
        onClick() {
          const s = store.get();
          if (s.s07Revealed) {
            showToast('Mischen oder Prototyp wechseln für den nächsten Test');
            return;
          }
          store.recordS07Attempt(key);
        }
      });
    }

    // 5. Prototype-Specific Front-Table Companion Instrument (Counter-Tab / Edge Gauge / Compare Bar)
    const companionRoot = new THREE.Group();
    companionRoot.name = 's07-companion-tool';
    companionRoot.position.set(0, PEDESTAL_Y + 0.14, 1.44);
    stage.root.add(companionRoot);

    let companionDisposables = [];
    let edgeInspectAll = false;
    let companionPulse = 0;

    function disposeCompanion() {
      while (companionRoot.children.length > 0) {
        companionRoot.remove(companionRoot.children[0]);
      }
      for (const d of companionDisposables) {
        if (d && typeof d.dispose === 'function') d.dispose();
      }
      companionDisposables = [];
    }
    stage.track(disposeCompanion);

    function rebuildCompanion(state) {
      disposeCompanion();
      const targetInfo = materials.getSampleVariant(state.selectedSampleId);
      const protoId = state.selectedPrototypeId;
      const accentHex = targetInfo.isAnthrazit7016
        ? materials.STUDIO_COLORS.copper
        : materials.STUDIO_COLORS.petrol;

      // Subtle machined cradle base under every table companion
      const cradleGeom = new RoundedBoxGeometry(1.32, 0.03, 0.34, 2, 0.008);
      const cradleMat = new THREE.MeshStandardMaterial({
        color: 0x262c35,
        roughness: 0.45,
        metalness: 0.55
      });
      const cradle = new THREE.Mesh(cradleGeom, cradleMat);
      cradle.position.set(0, -0.125, 0.04);
      cradle.castShadow = true;
      cradle.receiveShadow = true;
      companionRoot.add(cradle);
      companionDisposables.push(cradleGeom, cradleMat);

      if (protoId === 'tactile-tab') {
        // Detached Target Gegen-Lasche with physical 3D embossed ribs matching the target specimen!
        const holder = new THREE.Group();
        holder.position.set(0, 0.02, 0);
        holder.rotation.x = -0.76;

        const tabW = 1.12;
        const tabH = 0.52;
        const tabT = 0.03;
        const tabGeom = new RoundedBoxGeometry(tabW, tabH, tabT, 3, 0.007);
        const tabTex = createCounterTabTexture(targetInfo);
        const sideMat = new THREE.MeshStandardMaterial({
          color: accentHex,
          roughness: 0.4,
          metalness: 0.16
        });
        const frontMat = new THREE.MeshStandardMaterial({
          map: tabTex,
          roughness: 0.48,
          metalness: 0.04
        });
        const tabMesh = new THREE.Mesh(tabGeom, [
          sideMat, sideMat, sideMat, sideMat, frontMat, sideMat
        ]);
        tabMesh.castShadow = true;
        tabMesh.receiveShadow = true;
        holder.add(tabMesh);

        // Matching 3D raised tactile ribs (1..4) protruding off the detached tab
        const ribGeom = new RoundedBoxGeometry(0.038, tabH * 0.34, 0.028, 2, 0.006);
        const ribMat = new THREE.MeshStandardMaterial({
          color: accentHex,
          roughness: 0.3,
          metalness: 0.32
        });
        for (let i = 0; i < targetInfo.notches; i++) {
          const rib = new THREE.Mesh(ribGeom, ribMat);
          rib.position.set(tabW * 0.41 - i * 0.068, -tabH * 0.02, tabT * 0.5 + 0.011);
          rib.castShadow = true;
          holder.add(rib);
        }

        // Thin brass index foot bar
        const footGeom = new RoundedBoxGeometry(tabW * 0.9, 0.018, 0.046, 2, 0.004);
        const footMat = new THREE.MeshStandardMaterial({
          color: materials.STUDIO_COLORS.brass,
          roughness: 0.32,
          metalness: 0.7
        });
        const foot = new THREE.Mesh(footGeom, footMat);
        foot.position.set(0, -tabH * 0.5 - 0.008, 0.012);
        holder.add(foot);

        companionRoot.add(holder);
        companionDisposables.push(tabGeom, tabTex, sideMat, frontMat, ribGeom, ribMat, footGeom, footMat);
      } else if (protoId === 'edge-code') {
        // Clickable Kanten-Prüflehre with physical ivory index notches matching target
        const holder = new THREE.Group();
        holder.position.set(0, -0.005, 0);
        holder.rotation.x = -0.82;

        const barW = 1.24;
        const barH = 0.43;
        const barT = 0.036;
        const barGeom = new RoundedBoxGeometry(barW, barH, barT, 3, 0.008);
        const barTex = createEdgeGaugeTexture(targetInfo, edgeInspectAll);
        const bodyMat = new THREE.MeshStandardMaterial({
          color: 0x1d222a,
          roughness: 0.46,
          metalness: 0.4
        });
        const faceMat = new THREE.MeshStandardMaterial({
          map: barTex,
          roughness: 0.5,
          metalness: 0.1
        });
        const barMesh = new THREE.Mesh(barGeom, [
          bodyMat, bodyMat, bodyMat, bodyMat, faceMat, bodyMat
        ]);
        barMesh.castShadow = true;
        barMesh.receiveShadow = true;
        holder.add(barMesh);

        // Physical ivory reference notches along the top edge of the gauge
        const notchGeom = new RoundedBoxGeometry(0.055, 0.052, barT + 0.014, 2, 0.008);
        const notchMat = new THREE.MeshStandardMaterial({
          color: materials.STUDIO_COLORS.ivoryCard,
          roughness: 0.36,
          metalness: 0.12
        });
        for (let i = 0; i < targetInfo.notches; i++) {
          const notch = new THREE.Mesh(notchGeom, notchMat);
          notch.position.set(barW * 0.4 - i * 0.095, barH * 0.5 + 0.014, 0);
          notch.castShadow = true;
          holder.add(notch);
        }

        companionRoot.add(holder);
        companionDisposables.push(barGeom, barTex, bodyMat, faceMat, notchGeom, notchMat);
      } else if (protoId === 'compare-card') {
        // Studio Gloss & Neutral-Grey Comparison Bar (with real shared matte 7016 Glatt 2 swatch)
        const holder = new THREE.Group();
        holder.position.set(0, -0.005, 0);
        holder.rotation.x = -0.82;

        const barW = 1.26;
        const barH = 0.42;
        const barT = 0.032;
        const barGeom = new RoundedBoxGeometry(barW, barH, barT, 3, 0.007);
        const isRaking = state.lightPreset === 'raking' || state.lightElevation < 0.36;
        const barTex = createCompareRefBarTexture(targetInfo, isRaking);
        const sideMat = new THREE.MeshStandardMaterial({
          color: materials.STUDIO_COLORS.ivoryCard,
          roughness: 0.62,
          metalness: 0.04
        });
        const frontMat = new THREE.MeshStandardMaterial({
          map: barTex,
          roughness: 0.54,
          metalness: 0.04
        });
        const barMesh = new THREE.Mesh(barGeom, [
          sideMat, sideMat, sideMat, sideMat, frontMat, sideMat
        ]);
        barMesh.castShadow = true;
        barMesh.receiveShadow = true;
        holder.add(barMesh);

        // Live PBR matte reference tile (shared cached material — DO NOT dispose!)
        const refPatchGeom = new THREE.PlaneGeometry(barW * 0.145, barH * 0.52);
        const refPatchMat = materials.getFoilMaterial('c', { repeat: [0.6, 0.5] });
        const refPatch = new THREE.Mesh(refPatchGeom, refPatchMat);
        refPatch.position.set(-barW * 0.23, barH * 0.1, barT * 0.5 + 0.003);
        holder.add(refPatch);

        companionRoot.add(holder);
        companionDisposables.push(barGeom, barTex, sideMat, frontMat, refPatchGeom);
      }
    }

    stage.addInteractive(companionRoot, {
      id: 's07-reference-tool',
      cursor: 'pointer',
      onClick() {
        const s = store.get();
        companionPulse = 1;
        if (s.selectedPrototypeId === 'edge-code') {
          edgeInspectAll = !edgeInspectAll;
          rebuildCompanion(s);
          showToast(edgeInspectAll ? 'Kanten eingedreht' : 'Frontalansicht');
        } else if (s.selectedPrototypeId === 'compare-card') {
          const nextPreset = s.lightPreset === 'raking' ? 'warm-indoor' : 'raking';
          store.applyLightPreset(nextPreset);
          showToast(nextPreset === 'raking' ? 'Streiflicht für Glanzvergleich' : 'Warmes Innenraumlicht');
        } else {
          const sample = getSampleByKey(s.selectedSampleId);
          showToast(`Gegen-Lasche: ${sample.caseCode} · ${shortEmbossing(sample.embossingCode)}`);
        }
      }
    });

    function syncSpecimensFromState(state, changedKeys = []) {
      const orderChanged = changedKeys.includes('s07Order');
      const protoChanged = changedKeys.includes('selectedPrototypeId');
      const revealChanged =
        changedKeys.includes('s07Revealed') ||
        changedKeys.includes('s07GuessId') ||
        changedKeys.includes('selectedSampleId');

      if (protoChanged) {
        edgeInspectAll = false;
      }

      state.s07Order.forEach((key, slotIdx) => {
        const entry = specimenEntries.get(key);
        if (!entry) return;
        const prevSlot = entry.slotIndex;
        entry.slotIndex = slotIdx;
        entry.targetX = SLOT_X[slotIdx];
        if (orderChanged && prevSlot !== slotIdx) {
          entry.startX = entry.currentX;
          entry.shuffleArcDir = slotIdx > prevSlot ? 1 : -1;
        }

        if (protoChanged) {
          entry.spec.setPrototypeBadge(state.selectedPrototypeId);
        }
        entry.compareNeutralPatch.visible = state.selectedPrototypeId === 'compare-card';

        if (revealChanged || orderChanged || protoChanged || changedKeys.length === 0) {
          entry.spec.setBackRevealed(Boolean(state.s07Revealed));
          if (state.s07Revealed) {
            if (key === state.selectedSampleId) {
              entry.spec.setHighlight('correct');
            } else if (key === state.s07GuessId) {
              entry.spec.setHighlight('wrong');
            } else {
              entry.spec.setHighlight('idle');
            }
          } else {
            entry.spec.setHighlight('idle');
          }
        }
      });

      if (
        protoChanged ||
        changedKeys.includes('selectedSampleId') ||
        changedKeys.includes('lightPreset') ||
        changedKeys.length === 0
      ) {
        rebuildCompanion(state);
      }
    }

    syncSpecimensFromState(initialState, []);

    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('s07Order') ||
        keys.includes('selectedPrototypeId') ||
        keys.includes('s07Revealed') ||
        keys.includes('s07GuessId') ||
        keys.includes('selectedSampleId') ||
        keys.includes('lightPreset')
      ) {
        syncSpecimensFromState(state, keys);
      }
    });

    // 6. Smooth per-frame choreography (shuffle arc, 180° flip, edge-code hover/light pivot)
    stage.onFrame((elapsed, dt, { reducedMotion, state }) => {
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 8.5);
      const rotK = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.2);

      // Compute side/grazing light reveal factor for edge-code (0 at warm-indoor default az=0.84, el=0.54!)
      const lowElevFactor = clamp((0.4 - state.lightElevation) / 0.18, 0, 1);
      const farRightFactor = clamp((state.lightAzimuth - 1.02) / 0.24, 0, 1);
      const leftRakeFactor = clamp((-0.42 - state.lightAzimuth) / 0.55, 0, 1);
      const edgeLightReveal = Math.max(lowElevFactor, farRightFactor, leftRakeFactor);

      state.s07Order.forEach((key, slotIdx) => {
        const entry = specimenEntries.get(key);
        if (!entry) return;

        const isHovered = shared3dHoverVariant === key || sharedUiHoverSlot === slotIdx;
        const isTarget = key === state.selectedSampleId;
        const isWrongGuess = state.s07Revealed && key === state.s07GuessId && !isTarget;

        // Horizontal slot transition + gentle arc in Z while shuffling so cards glide past each other
        entry.currentX += (entry.targetX - entry.currentX) * k;
        const distToTarget = Math.abs(entry.targetX - entry.currentX);
        const shuffleArcZ =
          !reducedMotion && distToTarget > 0.02
            ? Math.sin(clamp(distToTarget / 1.5, 0, 1) * Math.PI) * 0.34 * entry.shuffleArcDir
            : 0;

        // Target Y, Z, RotY, RotX depending on reveal & active prototype
        let desiredY = CARD_BASE_Y;
        let desiredZ = shuffleArcZ;
        let desiredRotY = 0;
        let desiredRotX = -0.03;

        if (state.s07Revealed) {
          desiredRotY = Math.PI;
          desiredRotX = -0.02;
          if (isTarget) {
            desiredY = CARD_BASE_Y + 0.13;
            desiredZ = 0.2 + shuffleArcZ;
          } else if (isWrongGuess) {
            desiredY = CARD_BASE_Y + 0.03;
            desiredZ = 0.04 + shuffleArcZ;
            desiredRotY = Math.PI + 0.08;
          } else {
            desiredZ = -0.12 + shuffleArcZ;
          }
        } else {
          // Unrevealed: physical prototype-dependent posture!
          const idleBob = reducedMotion ? 0 : Math.sin(elapsed * 1.45 + slotIdx * 1.2) * 0.012;
          desiredY = CARD_BASE_Y + idleBob + (isHovered ? 0.075 : 0);
          desiredZ = (isHovered ? 0.14 : 0) + shuffleArcZ;

          if (state.selectedPrototypeId === 'edge-code') {
            // Tucked slightly (+14°) so right edge & notches stay discreet from frontal view
            // Hover, table-gauge click, or side/grazing light rotates the right edge into clear view!
            if (isHovered) {
              desiredRotY = -0.66;
            } else if (edgeInspectAll) {
              desiredRotY = -0.58;
            } else {
              desiredRotY = 0.24 - edgeLightReveal * 0.76;
            }
            desiredRotX = -0.03;
          } else if (state.selectedPrototypeId === 'compare-card') {
            // Slight upward tilt catches studio lighting cleanly across foil + matte reference tile
            desiredRotY = isHovered ? 0.06 * (slotIdx < 2 ? 1 : -1) : 0;
            desiredRotX = -0.09;
          } else {
            // tactile-tab: upright proud display matching the detached counter-tab on the bench
            desiredRotY = isHovered ? -0.06 : 0;
            desiredRotX = -0.04;
          }

          entry.spec.setHighlight(isHovered ? 'hover' : 'idle');
        }

        entry.currentY += (desiredY - entry.currentY) * k;
        entry.currentZ += (desiredZ - entry.currentZ) * k;
        entry.currentRotY += (desiredRotY - entry.currentRotY) * rotK;
        entry.currentRotX += (desiredRotX - entry.currentRotX) * rotK;

        entry.spec.group.position.set(entry.currentX, entry.currentY, entry.currentZ);
        entry.spec.group.rotation.set(entry.currentRotX, entry.currentRotY, 0);

        // Update recessed slot floor indicator strip
        const strip = slotStrips[slotIdx];
        if (strip) {
          if (state.s07Revealed && isTarget) {
            strip.mat.color.setHex(0x1b7a5e);
            strip.mat.emissive.setHex(0x1b7a5e);
            strip.mat.emissiveIntensity = 1.1;
          } else if (isWrongGuess) {
            strip.mat.color.setHex(0xb8331e);
            strip.mat.emissive.setHex(0xb8331e);
            strip.mat.emissiveIntensity = 0.85;
          } else if (!state.s07Revealed && isHovered) {
            strip.mat.color.setHex(0xd64527);
            strip.mat.emissive.setHex(0xd64527);
            strip.mat.emissiveIntensity = 0.65;
          } else {
            strip.mat.color.setHex(0x3a414c);
            strip.mat.emissive.setHex(0x000000);
            strip.mat.emissiveIntensity = 0;
          }
        }
      });

      // Subtle tactile pulse when clicking the front-table companion instrument
      if (companionPulse > 0.005) {
        companionPulse = reducedMotion ? 0 : companionPulse * Math.exp(-dt * 7);
      } else {
        companionPulse = 0;
      }
      companionRoot.position.y = PEDESTAL_Y + 0.14 + companionPulse * 0.045;
    });

    return () => {
      unsub();
      sharedUiHoverSlot = -1;
      shared3dHoverVariant = null;
    };
  },

  mountUI(overlay, { store, el, showToast }) {
    ensureScopedStyles();

    // Top-left minimal header (.slide-head)
    const targetDot = el('span', { class: 's07-target-chip__dot', 'aria-hidden': 'true' });
    const targetTextNode = document.createTextNode(formatTargetChipText(store.get().selectedSampleId));
    const targetChip = el(
      'span',
      { class: 'case-badge s07-target-chip' },
      targetDot,
      targetTextNode
    );

    const headEl = el(
      'div',
      { class: 'slide-head' },
      el(
        'div',
        { class: 's07-head-meta' },
        el('span', { class: 'slide-kicker' }, 'Prototyp-Test'),
        el(
          'span',
          {
            class: 'skill-chip skill-chip--dt s07-skill-mini',
            title: 'NextSkills Profil 10: Design-Thinking-Kompetenz – Prototyp im Licht testen'
          },
          el('span', { class: 'skill-chip__dot', 'aria-hidden': 'true' }),
          'DT·10'
        ),
        el(
          'span',
          {
            class: 'skill-chip skill-chip--inno s07-skill-mini',
            title: 'NextSkills Profil 11: Innovationskompetenz – Fail Forward & Iteration'
          },
          el('span', { class: 'skill-chip__dot', 'aria-hidden': 'true' }),
          'Inno·11'
        )
      ),
      el('h1', { class: 'slide-title slide-question s07-question' }, 'Trägt die Idee im neuen Licht?'),
      el('div', { class: 's07-target-row' }, targetChip)
    );

    // Bottom Dock (.slide-dock): 1–4 pills + prototype quick-switcher + Mischen + result pill
    const numButtons = [];
    const numStrip = el('div', {
      class: 'choice-strip s07-guess-strip',
      role: 'group',
      'aria-label': 'Musterkarte 1 bis 4 wählen'
    });

    for (let i = 0; i < 4; i++) {
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'pill-control pill-control--sm s07-num-btn',
          'aria-label': `Musterkarte ${i + 1} prüfen`,
          onMouseenter: () => {
            sharedUiHoverSlot = i;
          },
          onMouseleave: () => {
            if (sharedUiHoverSlot === i) sharedUiHoverSlot = -1;
          },
          onFocus: () => {
            sharedUiHoverSlot = i;
          },
          onBlur: () => {
            if (sharedUiHoverSlot === i) sharedUiHoverSlot = -1;
          },
          onClick: () => {
            const s = store.get();
            if (s.s07Revealed) {
              showToast('Mischen oder Prototyp wechseln für den nächsten Test');
              return;
            }
            const variantKey = s.s07Order[i];
            if (variantKey) store.recordS07Attempt(variantKey);
          }
        },
        String(i + 1)
      );
      numButtons.push(btn);
      numStrip.appendChild(btn);
    }

    const protoButtons = new Map();
    const protoStrip = el('div', {
      class: 'choice-strip s07-proto-strip',
      role: 'group',
      'aria-label': 'Prototyp direkt wechseln'
    });

    for (const item of PROTOTYPE_QUICK_LIST) {
      const btn = el(
        'button',
        {
          type: 'button',
          class: 'pill-control pill-control--sm pill-control--inno',
          title: item.title,
          onClick: () => {
            const s = store.get();
            const wasRevealed = s.s07Revealed;
            const changed = s.selectedPrototypeId !== item.id;
            store.selectPrototype(item.id);
            if (wasRevealed) {
              store.reshuffleOrder('s07Order');
            }
            if (changed) {
              showToast(`Prototyp: ${item.short} · neuer Versuch`);
            }
          }
        },
        item.short
      );
      protoButtons.set(item.id, btn);
      protoStrip.appendChild(btn);
    }

    const shuffleBtn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--sm s07-shuffle-btn',
        'aria-label': 'Karten neu mischen',
        title: 'Karten neu mischen und erneut testen',
        onClick: () => {
          store.reshuffleOrder('s07Order');
        }
      },
      el('span', { 'aria-hidden': 'true' }, '↻'),
      'Mischen'
    );

    const feedbackPill = el('div', {
      class: 'feedback-pill s07-feedback',
      role: 'status',
      'aria-live': 'polite',
      hidden: true
    });

    const dockEl = el(
      'div',
      { class: 'slide-dock' },
      numStrip,
      protoStrip,
      shuffleBtn,
      feedbackPill
    );

    overlay.appendChild(headEl);
    overlay.appendChild(dockEl);

    function syncHoverRing(hoveredKey) {
      const s = store.get();
      numButtons.forEach((btn, idx) => {
        const key = s.s07Order[idx];
        btn.classList.toggle('is-hovered', !s.s07Revealed && Boolean(hoveredKey) && key === hoveredKey);
      });
    }
    sharedHoverListener = syncHoverRing;

    function syncUI(state) {
      const targetSample = getSampleByKey(state.selectedSampleId);
      targetTextNode.nodeValue = formatTargetChipText(state.selectedSampleId);
      targetDot.style.background = targetSample.isAnthrazit7016 ? 'var(--accent)' : 'var(--skill-inno)';

      numButtons.forEach((btn, idx) => {
        const key = state.s07Order[idx];
        const isTarget = key === state.selectedSampleId;
        const isGuessed = key === state.s07GuessId;
        btn.classList.toggle('is-correct', Boolean(state.s07Revealed && isTarget));
        btn.classList.toggle('is-wrong', Boolean(state.s07Revealed && isGuessed && !isTarget));
        btn.classList.toggle('is-active', Boolean(state.s07Revealed && isGuessed && isTarget));
        btn.setAttribute('aria-pressed', isGuessed ? 'true' : 'false');
      });

      for (const [id, btn] of protoButtons.entries()) {
        const active = state.selectedPrototypeId === id;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      }

      if (state.s07Revealed) {
        const isHit = state.s07GuessId === state.selectedSampleId;
        feedbackPill.hidden = false;
        feedbackPill.className = `feedback-pill s07-feedback ${
          isHit ? 'feedback-pill--success' : 'feedback-pill--warn'
        }`;
        feedbackPill.textContent = isHit
          ? `Erkannt · Versuch ${state.s07Attempts}`
          : 'Fehltipp · Prototyp wechseln!';
        shuffleBtn.classList.toggle('is-suggested', !isHit);
      } else {
        feedbackPill.hidden = true;
        feedbackPill.textContent = '';
        shuffleBtn.classList.remove('is-suggested');
      }
    }

    syncUI(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('selectedSampleId') ||
        keys.includes('selectedPrototypeId') ||
        keys.includes('s07Order') ||
        keys.includes('s07GuessId') ||
        keys.includes('s07Revealed') ||
        keys.includes('s07Attempts')
      ) {
        syncUI(state);
      }
    });

    return () => {
      unsub();
      if (sharedHoverListener === syncHoverRing) sharedHoverListener = null;
      sharedUiHoverSlot = -1;
    };
  },

  renderFallback2D(container, { store, materials, showToast }) {
    ensureScopedStyles();

    const NS = 'http://www.w3.org/2000/svg';
    let edgeOpen2D = false;

    function svgEl(tag, attrs = {}, ...children) {
      const node = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
      for (const child of children.flat()) {
        if (child === undefined || child === null || child === false) continue;
        if (typeof child === 'string' || typeof child === 'number') {
          node.appendChild(document.createTextNode(String(child)));
        } else {
          node.appendChild(child);
        }
      }
      return node;
    }

    const wrap = document.createElement('div');
    wrap.className = 'fallback-scene s07-fallback';
    container.appendChild(wrap);

    function render(state) {
      wrap.innerHTML = '';
      wrap.classList.toggle('is-edge-open', edgeOpen2D && state.selectedPrototypeId === 'edge-code');

      const targetInfo = materials.getSampleVariant(state.selectedSampleId);
      const protoId = state.selectedPrototypeId;
      const isRaking = state.lightPreset === 'raking' || state.lightElevation < 0.36;
      const lightGlowX = clamp(460 + state.lightAzimuth * 260, 140, 780);
      const lightGlowColor =
        state.lightPreset === 'warm-indoor'
          ? '#ffd7a8'
          : state.lightPreset === 'raking'
            ? '#ffe7c2'
            : '#d9e8ff';

      const svg = svgEl('svg', {
        viewBox: '0 0 920 430',
        role: 'img',
        'aria-label': 'Interaktiver 2D-Wiedererkennungstest mit vier EXOFOL-PX-Musterkarten'
      });

      // Defs: warm studio glow, foil textures, sheen gradients
      const defs = svgEl(
        'defs',
        {},
        svgEl(
          'radialGradient',
          { id: 's07-light-glow', cx: `${(lightGlowX / 920) * 100}%`, cy: '14%', r: '72%' },
          svgEl('stop', { offset: '0%', 'stop-color': lightGlowColor, 'stop-opacity': isRaking ? '0.28' : '0.18' }),
          svgEl('stop', { offset: '100%', 'stop-color': '#14181e', 'stop-opacity': '0' })
        ),
        svgEl(
          'linearGradient',
          { id: 's07-satin-b', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
          svgEl('stop', { offset: '0%', 'stop-color': '#2a2f36' }),
          svgEl('stop', { offset: isRaking ? '44%' : '52%', 'stop-color': isRaking ? '#4e5762' : '#3a4149' }),
          svgEl('stop', { offset: '100%', 'stop-color': '#252a30' })
        ),
        svgEl(
          'pattern',
          { id: 's07-grain-a', width: '8', height: '24', patternUnits: 'userSpaceOnUse' },
          svgEl('rect', { width: '8', height: '24', fill: '#2c3137' }),
          svgEl('line', { x1: '2', y1: '0', x2: '2', y2: '24', stroke: '#3a4048', 'stroke-width': '1.2' }),
          svgEl('line', { x1: '6', y1: '0', x2: '6', y2: '24', stroke: '#23282e', 'stroke-width': '1' })
        ),
        svgEl(
          'pattern',
          { id: 's07-grain-d', width: '8', height: '24', patternUnits: 'userSpaceOnUse' },
          svgEl('rect', { width: '8', height: '24', fill: '#3c4349' }),
          svgEl('line', { x1: '2', y1: '0', x2: '2', y2: '24', stroke: '#4a5259', 'stroke-width': '1.2' }),
          svgEl('line', { x1: '6', y1: '0', x2: '6', y2: '24', stroke: '#32383e', 'stroke-width': '1' })
        ),
        svgEl(
          'pattern',
          { id: 's07-matte-c', width: '10', height: '10', patternUnits: 'userSpaceOnUse' },
          svgEl('rect', { width: '10', height: '10', fill: '#2a2f35' }),
          svgEl('circle', { cx: '3', cy: '3', r: '0.8', fill: '#363c44', opacity: '0.7' }),
          svgEl('circle', { cx: '8', cy: '7', r: '0.7', fill: '#20242a', opacity: '0.7' })
        )
      );
      svg.appendChild(defs);

      // Basalt studio table surface + overhead light glow
      svg.appendChild(svgEl('rect', { x: 18, y: 12, width: 884, height: 406, rx: 18, fill: '#181c22', stroke: 'rgba(244,241,235,0.12)' }));
      svg.appendChild(svgEl('rect', { x: 18, y: 12, width: 884, height: 406, rx: 18, fill: 'url(#s07-light-glow)' }));
      svg.appendChild(svgEl('line', { x1: 66, y1: 318, x2: 854, y2: 318, stroke: '#d64527', 'stroke-opacity': '0.35', 'stroke-width': '1.5' }));

      const fillMap = {
        a: 'url(#s07-grain-a)',
        b: 'url(#s07-satin-b)',
        c: 'url(#s07-matte-c)',
        d: 'url(#s07-grain-d)'
      };

      const cardW = 152;
      const cardH = 212;
      const startX = 94;
      const gapX = 194;
      const cardY = 48;

      state.s07Order.forEach((key, idx) => {
        const info = materials.getSampleVariant(key);
        const x = startX + idx * gapX;
        const isTarget = key === state.selectedSampleId;
        const isWrong = state.s07Revealed && key === state.s07GuessId && !isTarget;
        const accent = info.isAnthrazit7016 ? '#d64527' : '#145c6b';

        const cardG = svgEl('g', {
          class: 's07-svg-card',
          tabindex: '0',
          role: 'button',
          'aria-label': `Musterkarte ${idx + 1} wählen`
        });

        const triggerPick = () => {
          const cur = store.get();
          if (cur.s07Revealed) {
            showToast('Mischen oder Prototyp wechseln für den nächsten Test');
            return;
          }
          store.recordS07Attempt(key);
        };
        cardG.addEventListener('click', triggerPick);
        cardG.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerPick();
          }
        });

        const liftG = svgEl('g', { class: 's07-card-lift' });

        // Drop shadow
        liftG.appendChild(
          svgEl('rect', { x: x + 6, y: cardY + 10, width: cardW, height: cardH, rx: 10, fill: 'rgba(0,0,0,0.42)' })
        );

        if (state.s07Revealed) {
          // Archival back face (revealed!)
          const ringColor = isTarget ? '#3ec49a' : isWrong ? '#f0765a' : 'rgba(244,241,235,0.22)';
          liftG.appendChild(
            svgEl('rect', {
              x,
              y: cardY,
              width: cardW,
              height: cardH,
              rx: 10,
              fill: '#ece7de',
              stroke: ringColor,
              'stroke-width': isTarget || isWrong ? '3.5' : '1.5'
            })
          );
          liftG.appendChild(svgEl('rect', { x: x + 14, y: cardY + 16, width: 38, height: 5, rx: 2, fill: accent }));
          liftG.appendChild(
            svgEl(
              'text',
              { x: x + 14, y: cardY + 42, fill: '#525861', 'font-size': '10', 'font-family': 'monospace', 'font-weight': '700' },
              info.isAnthrazit7016 ? 'EXOFOL PX · 7016' : 'NACHBARTON · 7012'
            )
          );
          liftG.appendChild(
            svgEl(
              'text',
              { x: x + 14, y: cardY + 94, fill: accent, 'font-size': '25', 'font-family': 'monospace', 'font-weight': '700' },
              info.code
            )
          );
          liftG.appendChild(
            svgEl(
              'text',
              { x: x + 14, y: cardY + 124, fill: '#1c2026', 'font-size': '13.5', 'font-weight': '700' },
              info.shortName
            )
          );
          liftG.appendChild(
            svgEl(
              'text',
              { x: x + 14, y: cardY + 148, fill: '#505760', 'font-size': '11.5', 'font-family': 'monospace', 'font-weight': '600' },
              `Prägung ${info.embossingCode}`
            )
          );
          liftG.appendChild(
            svgEl(
              'text',
              { x: x + 14, y: cardY + 190, fill: isTarget ? '#156e54' : isWrong ? '#b63b1f' : '#757c85', 'font-size': '11', 'font-family': 'monospace', 'font-weight': '700' },
              isTarget ? '✓ ZIELMUSTER' : isWrong ? '✕ FEHLTIPP' : `DEKOR ${info.decorNumber.slice(-6)}`
            )
          );
        } else {
          // Front foil face + active 2D prototype attachment
          liftG.appendChild(
            svgEl('rect', {
              x,
              y: cardY,
              width: cardW,
              height: cardH,
              rx: 10,
              fill: '#4c525b',
              stroke: 'rgba(244,241,235,0.2)',
              'stroke-width': '1.2'
            })
          );
          liftG.appendChild(
            svgEl('rect', {
              x: x + 5,
              y: cardY + 5,
              width: cardW - 10,
              height: cardH - 10,
              rx: 7,
              fill: fillMap[key] || '#2f353b'
            })
          );

          if (protoId === 'tactile-tab') {
            // Top-right Musterlasche with bold code + 1..4 raised tactile ribs
            const tx = x + cardW - 76;
            const ty = cardY + 14;
            liftG.appendChild(
              svgEl('rect', { x: tx, y: ty, width: 90, height: 56, rx: 5, fill: '#faf7f2', stroke: accent, 'stroke-width': '1.4' })
            );
            liftG.appendChild(svgEl('rect', { x: tx, y: ty, width: 90, height: 15, rx: 4, fill: accent }));
            liftG.appendChild(
              svgEl('text', { x: tx + 6, y: ty + 11, fill: '#faf7f2', 'font-size': '8', 'font-family': 'monospace', 'font-weight': '700' }, 'LASCHE')
            );
            liftG.appendChild(
              svgEl('text', { x: tx + 6, y: ty + 33, fill: '#1c2026', 'font-size': '13', 'font-family': 'monospace', 'font-weight': '700' }, info.code)
            );
            liftG.appendChild(
              svgEl('text', { x: tx + 6, y: ty + 48, fill: '#505760', 'font-size': '9.5', 'font-family': 'monospace', 'font-weight': '600' }, shortEmbossing(info.embossingCode))
            );
            for (let r = 0; r < info.notches; r++) {
              liftG.appendChild(
                svgEl('rect', { x: tx + 81 - r * 7, y: ty + 20, width: 4, height: 28, rx: 1.5, fill: accent })
              );
            }
          } else if (protoId === 'edge-code') {
            // Discreet right-edge rail that reveals cleanly on hover / focus / gauge toggle
            const edgeG = svgEl('g', { class: 's07-edge-peek' });
            const ex = x + cardW - 2;
            edgeG.appendChild(svgEl('rect', { x: ex, y: cardY + 24, width: 16, height: cardH - 48, rx: 4, fill: accent }));
            for (let n = 0; n < info.notches; n++) {
              edgeG.appendChild(
                svgEl('rect', { x: ex + 12, y: cardY + 40 + n * 24, width: 9, height: 11, rx: 2, fill: '#f4f1eb' })
              );
            }
            edgeG.appendChild(
              svgEl(
                'text',
                {
                  x: ex + 8,
                  y: cardY + cardH - 36,
                  fill: '#faf7f2',
                  'font-size': '8.5',
                  'font-family': 'monospace',
                  'font-weight': '700',
                  transform: `rotate(-90 ${ex + 8} ${cardY + cardH - 36})`
                },
                info.code
              )
            );
            liftG.appendChild(edgeG);
          } else if (protoId === 'compare-card') {
            // Lower comparison collar: matte 7016 Glatt 2 swatch + neutral grey swatch (no spoiler code!)
            const cy = cardY + cardH - 64;
            liftG.appendChild(
              svgEl('rect', { x: x - 4, y: cy, width: cardW + 8, height: 52, rx: 6, fill: '#f4f1eb', stroke: 'rgba(26,30,36,0.2)' })
            );
            liftG.appendChild(svgEl('rect', { x: x + 4, y: cy + 7, width: 62, height: 30, rx: 3, fill: 'url(#s07-matte-c)' }));
            liftG.appendChild(svgEl('rect', { x: x + 71, y: cy + 6, width: 3, height: 40, fill: '#d64527' }));
            liftG.appendChild(svgEl('rect', { x: x + 79, y: cy + 7, width: 68, height: 22, rx: 3, fill: '#73787f' }));
            liftG.appendChild(svgEl('rect', { x: x + 79, y: cy + 31, width: 21, height: 6, rx: 1, fill: '#9aa0a8' }));
            liftG.appendChild(svgEl('rect', { x: x + 102, y: cy + 31, width: 22, height: 6, rx: 1, fill: '#626870' }));
            liftG.appendChild(svgEl('rect', { x: x + 126, y: cy + 31, width: 21, height: 6, rx: 1, fill: '#3c4148' }));
            liftG.appendChild(
              svgEl('text', { x: x + 4, y: cy + 46, fill: '#1c2026', 'font-size': '7.2', 'font-family': 'monospace', 'font-weight': '700' }, 'REF GLATT 2')
            );
            liftG.appendChild(
              svgEl('text', { x: x + 79, y: cy + 46, fill: '#505760', 'font-size': '7.2', 'font-family': 'monospace', 'font-weight': '700' }, 'NEUTRALGRAU')
            );
          }
        }

        cardG.appendChild(liftG);

        // Plinth index badge 1..4 beneath card
        const px = x + cardW * 0.5 - 22;
        const py = cardY + cardH + 14;
        const plinthFill = state.s07Revealed && isTarget ? '#1b7a5e' : isWrong ? '#b8331e' : '#242a33';
        cardG.appendChild(
          svgEl('rect', { x: px, y: py, width: 44, height: 26, rx: 6, fill: plinthFill, stroke: 'rgba(244,241,235,0.22)' })
        );
        cardG.appendChild(
          svgEl(
            'text',
            { x: px + 22, y: py + 17.5, fill: '#f4f1eb', 'font-size': '13', 'font-family': 'monospace', 'font-weight': '700', 'text-anchor': 'middle' },
            String(idx + 1)
          )
        );

        svg.appendChild(cardG);
      });

      // Front-table companion instrument (centered below the 4 cards)
      const toolG = svgEl('g', {
        class: 's07-svg-tool',
        tabindex: '0',
        role: 'button',
        'aria-label': 'Prototyp-Referenz auf dem Tisch aktivieren'
      });
      const triggerTool = () => {
        if (protoId === 'edge-code') {
          edgeOpen2D = !edgeOpen2D;
          render(store.get());
        } else if (protoId === 'compare-card') {
          const nextPreset = store.get().lightPreset === 'raking' ? 'warm-indoor' : 'raking';
          store.applyLightPreset(nextPreset);
        } else {
          showToast(`Gegen-Lasche: ${targetInfo.code} · ${shortEmbossing(targetInfo.embossingCode)}`);
        }
      };
      toolG.addEventListener('click', triggerTool);
      toolG.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          triggerTool();
        }
      });

      const accentTarget = targetInfo.isAnthrazit7016 ? '#d64527' : '#145c6b';
      if (protoId === 'tactile-tab') {
        toolG.appendChild(
          svgEl('rect', { x: 314, y: 332, width: 292, height: 72, rx: 9, fill: '#faf7f2', stroke: accentTarget, 'stroke-width': '2' })
        );
        toolG.appendChild(svgEl('rect', { x: 314, y: 332, width: 292, height: 20, rx: 7, fill: accentTarget }));
        toolG.appendChild(
          svgEl('text', { x: 328, y: 346, fill: '#faf7f2', 'font-size': '10.5', 'font-family': 'monospace', 'font-weight': '700' }, 'GEGEN-LASCHE · ZIELMUSTER')
        );
        toolG.appendChild(
          svgEl('text', { x: 328, y: 377, fill: '#1c2026', 'font-size': '21', 'font-family': 'monospace', 'font-weight': '700' }, `${targetInfo.code} · ${shortEmbossing(targetInfo.embossingCode)}`)
        );
        toolG.appendChild(
          svgEl('text', { x: 328, y: 395, fill: '#505760', 'font-size': '11.5', 'font-weight': '600' }, targetInfo.shortName)
        );
        for (let r = 0; r < targetInfo.notches; r++) {
          toolG.appendChild(
            svgEl('rect', { x: 586 - r * 12, y: 360, width: 7, height: 34, rx: 2, fill: accentTarget })
          );
        }
      } else if (protoId === 'edge-code') {
        toolG.appendChild(
          svgEl('rect', {
            x: 290,
            y: 334,
            width: 340,
            height: 68,
            rx: 9,
            fill: '#20262f',
            stroke: edgeOpen2D ? '#3ec49a' : 'rgba(244,241,235,0.28)',
            'stroke-width': '2'
          })
        );
        toolG.appendChild(svgEl('rect', { x: 298, y: 342, width: 6, height: 52, rx: 2, fill: accentTarget }));
        toolG.appendChild(
          svgEl('text', { x: 314, y: 356, fill: edgeOpen2D ? '#3ec49a' : '#f06a4d', 'font-size': '10', 'font-family': 'monospace', 'font-weight': '700' },
            edgeOpen2D ? 'KANTEN SICHTBAR · KLICK ZURÜCK' : 'KANTEN-PRÜFLEHRE · KLICK ZUM DREHEN')
        );
        toolG.appendChild(
          svgEl('text', { x: 314, y: 384, fill: '#f4f1eb', 'font-size': '18', 'font-family': 'monospace', 'font-weight': '700' },
            `${targetInfo.code} · ${targetInfo.notches} ${targetInfo.notches === 1 ? 'Kerbe' : 'Kerben'}`)
        );
        for (let n = 0; n < targetInfo.notches; n++) {
          toolG.appendChild(
            svgEl('rect', { x: 604 - n * 16, y: 326, width: 10, height: 10, rx: 2, fill: '#f4f1eb' })
          );
        }
      } else {
        toolG.appendChild(
          svgEl('rect', { x: 288, y: 334, width: 344, height: 68, rx: 9, fill: '#f4f1eb', stroke: 'rgba(26,30,36,0.22)', 'stroke-width': '1.5' })
        );
        toolG.appendChild(svgEl('rect', { x: 298, y: 344, width: 46, height: 48, rx: 4, fill: '#73787f' }));
        toolG.appendChild(svgEl('rect', { x: 350, y: 344, width: 46, height: 48, rx: 4, fill: 'url(#s07-matte-c)' }));
        toolG.appendChild(svgEl('rect', { x: 404, y: 344, width: 3, height: 48, fill: '#d64527' }));
        toolG.appendChild(
          svgEl('text', { x: 416, y: 359, fill: '#145c6b', 'font-size': '10', 'font-family': 'monospace', 'font-weight': '700' },
            isRaking ? 'STREIFLICHT AKTIV · KLICK WARM' : 'GLANZ-REFERENZ · KLICK STREIFLICHT')
        );
        toolG.appendChild(
          svgEl('text', { x: 416, y: 383, fill: '#1c2026', 'font-size': '15.5', 'font-weight': '700' },
            `${targetInfo.shortName} · ${shortEmbossing(targetInfo.embossingCode)}`)
        );
      }

      svg.appendChild(toolG);
      wrap.appendChild(svg);
    }

    render(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('selectedPrototypeId') ||
        keys.includes('selectedSampleId') ||
        keys.includes('s07Order') ||
        keys.includes('s07GuessId') ||
        keys.includes('s07Revealed') ||
        keys.includes('lightPreset') ||
        keys.includes('lightAzimuth') ||
        keys.includes('lightElevation')
      ) {
        if (keys.includes('selectedPrototypeId')) edgeOpen2D = false;
        render(state);
      }
    });

    return () => {
      unsub();
    };
  },

  notes: {
    epistemicNote:
      'Übungsfall „Welches Grau war’s?“ mit schematischem 3D-Materialmodell (kein Ersatz für Originalmuster, keine Behauptung realer Probleme bei RENOLIT).',
    keyMessage:
      'Erst der reale Test zeigt, wo ein Prototyp trägt und wo er nachgeschärft werden muss – genau dieses bewusste Ändern („Fail Forward“) schlägt die Brücke von Design Thinking (10) zu Innovationskompetenz (11).',
    spokenPrompt: [
      'Gleiche Ausgangslage wie zu Beginn: alle vier realen EXOFOL-PX-Dunkelgrau-Muster gemischt im warmen Innenraumlicht – diesmal aber mit dem eben gewählten Prototyp.',
      'Welches Muster ist Ihr gewähltes Grau? Ein kurzes Handzeichen oder Zuruf für 1 bis 4 – wir prüfen sofort!',
      'Und jetzt wechseln wir den Prototyp direkt hier auf der Bühne einmal um und mischen neu: So erleben wir unmittelbar, welche Stärken und Grenzen jede Lösung im neuen Licht zeigt.',
      'Wichtig für die Einordnung: Wir nennen hier bewusst keine erfundenen Trefferquoten oder Erfolgszahlen – wir beobachten ausschließlich unser eigenes kleines Experiment hier im Raum.'
    ],
    interactionCue:
      'Zuerst mit dem auf S06 gewählten Prototyp testen und eine Karte (3D-Klick oder 1–4 im Dock) antippen -> alle 4 Karten drehen sich um 180° zur Auflösung. Danach gezielt im Dock auf einen anderen Prototyp wechseln („Lasche“ / „Kante“ / „Karte“) und „Mischen“ klicken: Bei „Lasche“ liegt vorne die abgetrennte Gegen-Lasche für den schnellen Abgleich; bei „Kante“ sind die Randkerben von frontal bewusst dezent und werden erst per Hover, Klick auf die Prüflehre oder seitliches Streiflicht klar sichtbar; bei „Karte“ trennt das Referenzfeld sofort Basaltgrau 7012 und 7016 Narbe ab, während Glatt (8 083 00) vs. Glatt 2 (8 097 00) weiterhin genaues Streiflicht verlangt.',
    resolution:
      'Ein Fehltipp oder ein umständliches Prüfen ist kein Scheitern, sondern das wertvollste Ergebnis eines Prototypentests: Im HPI-Prozess führt der Befund direkt zum Rücksprung („Testen → Prototypen entwickeln“ oder „Ideen finden“, Profil 10), und genau die Bereitschaft, offen nachzubessern statt an der ersten Idee festzuhalten („experimental mindset“ & „Fail Forward“), macht Innovationskompetenz (Profil 11) aus.',
    timingAndHandoff:
      'Richtwert: ca. 1,5–2,5 Min. (je nachdem, ob ein oder zwei Prototypen live gegeneinander getestet werden). Übergabe an S08 (Block 4): „Ein guter Prototyp reicht noch nicht – wie wird daraus ein verantworteter Pilot im Betrieb?“',
    factVsCase:
      'Belegte Basis: Die 4 Musterkarten entsprechen realen Artikeln der offiziellen RENOLIT-EXOFOL-PX-Seite (drei Anthrazitgrau-7016-Prägungen 1 167 00, 8 083 00, 8 097 00 sowie der Nachbarton Basaltgrau 7012); Test- und Iterationslogik stammen aus der HPI d-school sowie den NextSkills-Profilen #10 und #11. Fiktiver Übungsfall & schematisches Modell: Der Wiedererkennungstest und die drei Prototypen sind ein ausgedachtes Lernexperiment; laut offiziellem RENOLIT-Hinweis kann die digitale Darstellung vom Originalprodukt abweichen. Keine erfundenen Erfolgsdaten.',
    sourceIds: ['hpi-dt', 'nextskills-10', 'nextskills-11', 'renolit-exofol-px']
  }
};
