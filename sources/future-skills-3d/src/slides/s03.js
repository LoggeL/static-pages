/**
 * Folie S03 — Wiedererkennung bei geändertem Licht & überraschende Auflösung
 * Thema: BA3000 Future Skills & Tools („Welches Grau war’s?“)
 * Epistemik: Fiktiver Übungsfall auf Basis realer RENOLIT EXOFOL PX Varianten
 * Fokus: Profil 10 (Design-Thinking-Kompetenz) — Beobachtung ≠ Annahme
 */

import * as THREE from 'three';
import { getSampleByKey } from '../data/verified-sources.js';

const VARIANT_KEYS = ['a', 'b', 'c', 'd'];
const PEDESTAL_Y = -0.82;
const CARD_WIDTH = 0.94;
const CARD_HEIGHT = 1.46;
const CARD_THICKNESS = 0.062;
const CARD_BEND = 0.075;
const CARD_BASE_Y = PEDESTAL_Y + 0.85; // ~+0.03: clear shadow gap above basalt & cradle

// Gentle studio arc across the 5.8-unit dark basalt pedestal
const SLOT_LAYOUT = [
  { x: -1.83, z: 0.04, yaw: 0.16, plinthZ: 0.64 },
  { x: -0.61, z: -0.18, yaw: 0.055, plinthZ: 0.48 },
  { x: 0.61, z: -0.18, yaw: -0.055, plinthZ: 0.48 },
  { x: 1.83, z: 0.04, yaw: -0.16, plinthZ: 0.64 }
];

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    node.setAttribute(k, String(v));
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

function ensureScopedStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('s03-scoped-style')) return;

  const style = document.createElement('style');
  style.id = 's03-scoped-style';
  style.textContent = `
    .slide-overlay[data-slide="s03"] .s03-head-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .slide-overlay[data-slide="s03"] .s03-target-badge {
      color: var(--studio-ink);
      border-color: var(--studio-line-strong);
      background: rgba(34, 40, 48, 0.78);
    }

    .slide-overlay[data-slide="s03"] .s03-slot-btn {
      min-width: 42px;
      padding: 6px 14px;
      font-family: var(--font-mono);
      font-weight: 700;
      font-variant-numeric: tabular-nums;
    }

    .slide-overlay[data-slide="s03"] .s03-leitmotiv {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 15px;
      border-radius: var(--radius-pill);
      font-family: var(--font-mono);
      font-size: clamp(0.76rem, 0.96vw, 0.88rem);
      font-weight: 700;
      letter-spacing: 0.02em;
      color: #faf7f2;
      background: linear-gradient(135deg, rgba(214, 69, 39, 0.28) 0%, rgba(28, 33, 40, 0.92) 100%);
      border: 1px solid rgba(240, 106, 77, 0.58);
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.28);
      white-space: nowrap;
    }

    .slide-overlay[data-slide="s03"] .s03-reveal-strip {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }

    .slide-overlay[data-slide="s03"] .is-hidden {
      display: none !important;
    }

    .s03-fallback {
      position: relative;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px 0 8px;
    }

    .s03-fallback svg {
      width: min(920px, 100%);
      max-height: min(62vh, 460px);
      height: auto;
      overflow: visible;
      user-select: none;
    }

    .s03-fallback .s03-svg-card {
      cursor: pointer;
      transition: transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease;
    }

    .s03-fallback .s03-svg-card.is-locked {
      cursor: default;
    }

    .s03-fallback .s03-svg-card:focus-visible {
      outline: none;
    }

    .s03-fallback .s03-svg-card:focus-visible .s03-card-focus {
      opacity: 1;
    }

    @media (max-width: 560px) {
      .slide-overlay[data-slide="s03"] .slide-dock {
        gap: 6px;
      }

      .slide-overlay[data-slide="s03"] .choice-strip {
        padding: 4px;
        gap: 5px;
      }

      .slide-overlay[data-slide="s03"] .s03-slot-btn {
        min-width: 36px;
        min-height: 36px;
        padding: 5px 10px;
      }

      .slide-overlay[data-slide="s03"] .s03-leitmotiv,
      .slide-overlay[data-slide="s03"] .feedback-pill {
        padding: 6px 12px;
        font-size: 0.78rem;
      }
    }
  `;
  document.head.appendChild(style);
}

function getSafeOrder(state) {
  const order = Array.isArray(state?.s03Order) ? state.s03Order : ['c', 'a', 'd', 'b'];
  return order.length === 4 ? order : ['c', 'a', 'd', 'b'];
}

function getTargetKey(state) {
  const key = state?.selectedSampleId;
  return VARIANT_KEYS.includes(key) ? key : 'b';
}

function buildRevealCopy(state) {
  const order = getSafeOrder(state);
  const targetKey = getTargetKey(state);
  const targetSlotNum = Math.max(1, order.indexOf(targetKey) + 1);
  const guessKey = state.s03GuessId;

  if (guessKey && guessKey === targetKey) {
    return {
      isHit: true,
      text: 'Treffer – und knapp.'
    };
  }
  if (guessKey === 'd') {
    return {
      isHit: false,
      text: `Nr. ${targetSlotNum} war’s · 7012 statt 7016`
    };
  }
  if (guessKey) {
    return {
      isHit: false,
      text: `Verwechselt · Nr. ${targetSlotNum} war’s`
    };
  }
  return {
    isHit: false,
    text: `Nr. ${targetSlotNum} war’s`
  };
}

export default {
  id: 's03',
  navLabel: 'Anderes Licht, neues Bild',
  theme: 'dark',
  layout: 'top-stage-bottom-bar',
  epistemic: 'fall',
  skills: ['dt'],
  lightDrag: true,
  defaultLightPreset: 'warm-indoor',
  camera: {
    pos: [0, 1.12, 6.35],
    target: [0, -0.06, 0.04],
    fov: 36
  },

  mount3D(stage, ctx) {
    const { materials, store } = ctx;

    // Root container scaled gently only on ultra-narrow portrait screens so all 4 cards stay framed
    const displayGroup = new THREE.Group();
    displayGroup.name = 's03-display-group';
    stage.root.add(displayGroup);

    // 1. Dark Basalt Studio Pedestal (exact spec: width 5.8, depth 2.3)
    const pedestal = stage.track(
      materials.createStudioPedestal({
        theme: 'dark',
        width: 5.8,
        depth: 2.3,
        thickness: 0.24,
        inlayLine: true
      })
    );
    pedestal.group.position.set(0, PEDESTAL_Y, 0);
    displayGroup.add(pedestal.group);

    const initial = store.get();
    const initialOrder = getSafeOrder(initial);
    const specimens = new Map();
    const animState = new Map();

    let hoveredKey = null;
    let hoveredSlotIndex = -1;
    let revealClock = initial.s03Revealed ? 99 : 0;
    const peekFrontKeys = new Set();

    // 2. Machined dark-anodized cradles + dual-state plinth labels (1..4)
    const cradleGeom = stage.track(new THREE.BoxGeometry(0.76, 0.046, 0.19));
    const cradleMat = stage.track(
      new THREE.MeshStandardMaterial({
        color: 0x15191f,
        roughness: 0.48,
        metalness: 0.34
      })
    );
    const haloGeom = stage.track(new THREE.BoxGeometry(0.72, 0.012, 0.032));

    const slotMeta = SLOT_LAYOUT.map((slot, idx) => {
      const cradle = new THREE.Mesh(cradleGeom, cradleMat);
      cradle.position.set(slot.x, PEDESTAL_Y + 0.023, slot.z);
      cradle.rotation.y = slot.yaw;
      cradle.castShadow = true;
      cradle.receiveShadow = true;
      displayGroup.add(cradle);

      const haloMat = stage.track(
        new THREE.MeshStandardMaterial({
          color: materials.STUDIO_COLORS.copper,
          emissive: materials.STUDIO_COLORS.copper,
          emissiveIntensity: 0.45,
          roughness: 0.3,
          metalness: 0.2,
          transparent: true,
          opacity: 0
        })
      );
      const halo = new THREE.Mesh(haloGeom, haloMat);
      halo.position.set(slot.x, PEDESTAL_Y + 0.052, slot.z + 0.075);
      halo.rotation.y = slot.yaw;
      displayGroup.add(halo);

      const labelNum = String(idx + 1);
      const plinthNormal = stage.track(
        materials.createStudioPlinthLabel(labelNum, '', { theme: 'dark', accent: false })
      );
      const plinthAccent = stage.track(
        materials.createStudioPlinthLabel(labelNum, '', { theme: 'dark', accent: true })
      );

      for (const pl of [plinthNormal, plinthAccent]) {
        pl.mesh.position.set(slot.x, PEDESTAL_Y + 0.036, slot.plinthZ);
        pl.mesh.rotation.set(0.22, slot.yaw * 0.75, 0);
        displayGroup.add(pl.mesh);
      }
      plinthAccent.mesh.visible = false;

      const selectSlot = () => {
        const s = store.get();
        const order = getSafeOrder(s);
        const variantAtSlot = order[idx];
        if (!variantAtSlot) return;
        if (s.s03Revealed) {
          if (peekFrontKeys.has(variantAtSlot)) peekFrontKeys.delete(variantAtSlot);
          else peekFrontKeys.add(variantAtSlot);
          return;
        }
        store.set({ s03GuessId: variantAtSlot });
      };

      stage.addInteractive(plinthNormal.mesh, {
        id: `s03-slot-${idx + 1}`,
        cursor: 'pointer',
        onClick: selectSlot,
        onHover: (isHovered) => {
          hoveredSlotIndex = isHovered ? idx : hoveredSlotIndex === idx ? -1 : hoveredSlotIndex;
          syncHighlights();
        }
      });

      stage.addInteractive(plinthAccent.mesh, {
        id: `s03-slot-accent-${idx + 1}`,
        cursor: 'pointer',
        onClick: selectSlot,
        onHover: (isHovered) => {
          hoveredSlotIndex = isHovered ? idx : hoveredSlotIndex === idx ? -1 : hoveredSlotIndex;
          syncHighlights();
        }
      });

      return {
        idx,
        slot,
        haloMat,
        plinthNormal,
        plinthAccent
      };
    });

    // 3. Create the 4 curved EXOFOL PX foil specimens (one per verified variant key)

    VARIANT_KEYS.forEach((key, vIdx) => {
      const spec = stage.track(
        materials.createFoilSpecimen({
          variant: key,
          width: CARD_WIDTH,
          height: CARD_HEIGHT,
          thickness: CARD_THICKNESS,
          bend: CARD_BEND,
          prototypeBadge: null,
          labelOnBack: true,
          foilRepeat: [1.3, 1.9]
        })
      );

      const slotIdx = Math.max(0, initialOrder.indexOf(key));
      const slot = SLOT_LAYOUT[slotIdx];
      const startYaw = initial.s03Revealed ? slot.yaw + Math.PI : slot.yaw;

      spec.group.position.set(slot.x, CARD_BASE_Y, slot.z);
      spec.group.rotation.set(0, startYaw, 0);
      displayGroup.add(spec.group);

      specimens.set(key, spec);
      animState.set(key, {
        variantIdx: vIdx,
        backSynced: Boolean(initial.s03Revealed),
        curX: slot.x,
        curY: CARD_BASE_Y,
        curZ: slot.z,
        curRotX: 0,
        curRotY: startYaw
      });

      stage.addInteractive(spec.group, {
        id: `s03-sample-${key}`,
        cursor: 'pointer',
        onClick: () => {
          const s = store.get();
          if (s.s03Revealed) {
            if (peekFrontKeys.has(key)) peekFrontKeys.delete(key);
            else peekFrontKeys.add(key);
            return;
          }
          store.set({ s03GuessId: key });
        },
        onHover: (isHovered) => {
          hoveredKey = isHovered ? key : hoveredKey === key ? null : hoveredKey;
          syncHighlights();
        }
      });
    });

    function syncHighlights() {
      const s = store.get();
      const order = getSafeOrder(s);
      const targetKey = getTargetKey(s);
      const guessKey = s.s03GuessId;
      const revealed = Boolean(s.s03Revealed);
      const effectiveHoverKey =
        hoveredKey || (hoveredSlotIndex >= 0 ? order[hoveredSlotIndex] || null : null);

      VARIANT_KEYS.forEach((key) => {
        const spec = specimens.get(key);
        if (!spec) return;

        if (revealed) {
          if (key === targetKey) {
            spec.setHighlight('correct');
          } else if (guessKey && key === guessKey) {
            spec.setHighlight('wrong');
          } else {
            spec.setHighlight('idle');
          }
        } else {
          if (key === guessKey) {
            spec.setHighlight('selected');
          } else if (key === effectiveHoverKey) {
            spec.setHighlight('hover');
          } else {
            spec.setHighlight('idle');
          }
        }
      });

      slotMeta.forEach((meta, idx) => {
        const keyAtSlot = order[idx];
        const isTarget = keyAtSlot === targetKey;
        const isGuess = Boolean(guessKey && keyAtSlot === guessKey);
        const isHover = !revealed && keyAtSlot === effectiveHoverKey;

        const showAccentPlinth = revealed ? isTarget : isGuess;
        meta.plinthNormal.mesh.visible = !showAccentPlinth;
        meta.plinthAccent.mesh.visible = showAccentPlinth;

        if (revealed && isTarget) {
          meta.haloMat.color.setHex(materials.STUDIO_COLORS.success);
          meta.haloMat.emissive.setHex(materials.STUDIO_COLORS.success);
          meta.haloMat.opacity = 0.95;
        } else if (revealed && isGuess && !isTarget) {
          meta.haloMat.color.setHex(0xc93b21);
          meta.haloMat.emissive.setHex(0xc93b21);
          meta.haloMat.opacity = 0.85;
        } else if (!revealed && isGuess) {
          meta.haloMat.color.setHex(materials.STUDIO_COLORS.copper);
          meta.haloMat.emissive.setHex(materials.STUDIO_COLORS.copper);
          meta.haloMat.opacity = 0.9;
        } else if (!revealed && isHover) {
          meta.haloMat.color.setHex(materials.STUDIO_COLORS.copperSoft);
          meta.haloMat.emissive.setHex(materials.STUDIO_COLORS.copperSoft);
          meta.haloMat.opacity = 0.45;
        } else {
          meta.haloMat.opacity = 0;
        }
      });
    }

    function onStateChanged(state, changedKeys, prevState) {
      if (changedKeys.includes('s03Order')) {
        peekFrontKeys.clear();
      }
      if (changedKeys.includes('s03Revealed')) {
        peekFrontKeys.clear();
        if (state.s03Revealed && !prevState?.s03Revealed) {
          revealClock = 0;
          // Ensure archival back stamps with verified codes are explicitly revealed
          VARIANT_KEYS.forEach((key) => {
            const spec = specimens.get(key);
            const st = animState.get(key);
            if (spec && st && !st.backSynced) {
              spec.setBackRevealed(true);
              st.backSynced = true;
            }
          });
        } else if (!state.s03Revealed && prevState?.s03Revealed) {
          revealClock = 0;
        }
      }
      if (
        changedKeys.includes('s03Order') ||
        changedKeys.includes('s03GuessId') ||
        changedKeys.includes('s03Revealed') ||
        changedKeys.includes('selectedSampleId')
      ) {
        syncHighlights();
      }
    }

    syncHighlights();
    const unsub = store.subscribe(onStateChanged);

    // 4. Smooth per-frame choreography (180° flip, reshuffle glide, subtle hover/select lift, reducedMotion-safe)
    stage.onFrame((elapsed, dt, { reducedMotion, state }) => {
      // Keep all 4 cards cleanly framed on narrow portrait mobile (390px) while 100% full-scale on desktop/beamer
      const cw = stage.canvas ? stage.canvas.clientWidth : 1280;
      const ch = stage.canvas ? stage.canvas.clientHeight : 720;
      const aspect = cw / Math.max(1, ch);
      const mobileScale = aspect < 0.85 ? Math.max(0.70, Math.min(1, aspect / 0.85)) : 1;
      displayGroup.scale.setScalar(mobileScale);

      const order = getSafeOrder(state);
      const targetKey = getTargetKey(state);
      const guessKey = state.s03GuessId;
      const revealed = Boolean(state.s03Revealed);
      const effectiveHoverKey =
        hoveredKey || (hoveredSlotIndex >= 0 ? order[hoveredSlotIndex] || null : null);

      if (revealed) {
        revealClock += reducedMotion ? 10 : dt;
      } else {
        revealClock = 0;
      }

      const moveK = reducedMotion ? 1 : 1 - Math.exp(-dt * 8.5);
      const rotK = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.2);

      VARIANT_KEYS.forEach((key) => {
        const spec = specimens.get(key);
        const st = animState.get(key);
        if (!spec || !st) return;

        const slotIdx = Math.max(0, order.indexOf(key));
        const slot = SLOT_LAYOUT[slotIdx];
        const isTarget = key === targetKey;
        const isGuess = Boolean(guessKey && key === guessKey);
        const isHover = !revealed && key === effectiveHoverKey;

        // Target spatial position
        let targetY = CARD_BASE_Y;
        let targetZ = slot.z;
        let targetRotX = 0;

        if (revealed) {
          if (isTarget) {
            targetY = CARD_BASE_Y + 0.21;
            targetZ = slot.z + 0.16;
            targetRotX = -0.04;
          } else if (isGuess) {
            targetY = CARD_BASE_Y + 0.05;
            targetZ = slot.z + 0.04;
            targetRotX = 0.02;
          } else {
            targetY = CARD_BASE_Y - 0.02;
            targetZ = slot.z - 0.08;
            targetRotX = 0;
          }
        } else {
          if (isGuess) {
            targetY = CARD_BASE_Y + 0.10;
            targetZ = slot.z + 0.12;
            targetRotX = -0.055;
          } else if (isHover) {
            targetY = CARD_BASE_Y + 0.06;
            targetZ = slot.z + 0.06;
            targetRotX = -0.035;
          }
        }

        // Subtle idle living studio breath (strictly disabled in reducedMotion!)
        const idleBreath =
          !reducedMotion && !revealed
            ? Math.sin(elapsed * 1.15 + slotIdx * 1.35) * 0.008
            : 0;

        // Non-intersecting depth clearance while gliding between slots after reshuffle
        const horizDist = Math.abs(slot.x - st.curX);
        const glideArcZ =
          !reducedMotion && horizDist > 0.05
            ? (st.variantIdx % 2 === 0 ? 0.24 : -0.22) * Math.min(1, horizDist * 0.65)
            : 0;
        const glideLiftY =
          !reducedMotion && horizDist > 0.05 ? 0.11 * Math.min(1, horizDist * 0.65) : 0;

        // Staggered 180° flip on reveal (instant under reducedMotion); tap after reveal toggles front inspection
        const staggerDelay = reducedMotion ? 0 : slotIdx * 0.065;
        const showBack = revealed && revealClock >= staggerDelay && !peekFrontKeys.has(key);
        const targetRotY = showBack ? slot.yaw + Math.PI : slot.yaw;

        st.curX += (slot.x - st.curX) * moveK;
        st.curY += (targetY + idleBreath + glideLiftY - st.curY) * moveK;
        st.curZ += (targetZ + glideArcZ - st.curZ) * moveK;
        st.curRotX += (targetRotX - st.curRotX) * rotK;
        st.curRotY += (targetRotY - st.curRotY) * rotK;

        spec.group.position.set(st.curX, st.curY, st.curZ);
        spec.group.rotation.set(st.curRotX, st.curRotY, 0);
      });
    });

    return () => {
      unsub();
    };
  },

  mountUI(overlay, ctx) {
    ensureScopedStyles();
    const { el, store, createSkillChip, createLightPresetBar } = ctx;

    // 1. Top-Left Editorial Header (minimal visible word discipline!)
    const targetBadge = el('span', { class: 'case-badge s03-target-badge' }, '');
    const skillRow = el(
      'div',
      { class: 'skill-row s03-head-row' },
      createSkillChip('dt', true),
      targetBadge
    );
    const kicker = el('p', { class: 'slide-kicker' }, '2 · Anderes Licht');
    const question = el('h1', { class: 'slide-title' }, 'Welches war Ihr Grau?');

    const head = el('div', { class: 'slide-head' }, skillRow, kicker, question);
    overlay.appendChild(head);

    // 2. Bottom Floating Action Dock
    const slotButtons = [0, 1, 2, 3].map((slotIdx) =>
      el(
        'button',
        {
          type: 'button',
          class: 'pill-control pill-control--sm s03-slot-btn',
          dataset: { slot: String(slotIdx + 1) },
          'aria-label': `Muster Nummer ${slotIdx + 1} tippen`,
          onClick: () => {
            const s = store.get();
            if (s.s03Revealed) return;
            const order = getSafeOrder(s);
            const variantKey = order[slotIdx];
            if (variantKey) store.set({ s03GuessId: variantKey });
          }
        },
        String(slotIdx + 1)
      )
    );

    const choiceStrip = el(
      'div',
      {
        class: 'choice-strip',
        role: 'group',
        'aria-label': 'Musterposition 1 bis 4 wählen'
      },
      slotButtons
    );

    const revealBtn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control',
        id: 's03-btn-reveal',
        onClick: () => {
          const s = store.get();
          if (s.s03Revealed) return;
          store.set({ s03Revealed: true });
          // Switch to clear grazing light so embossed surface & flipped archival backs pop
          store.applyLightPreset('raking');
        }
      },
      'Auflösen'
    );

    // Resolution readout strip (shown only after reveal to keep word count 19–22 words!)
    const resultPill = el('span', { class: 'feedback-pill', role: 'status' }, '');
    const leitmotivBadge = el('span', { class: 's03-leitmotiv' }, 'Beobachtung ≠ Annahme');
    const revealStrip = el('div', { class: 's03-reveal-strip is-hidden' }, resultPill, leitmotivBadge);

    const reshuffleBtn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--sm',
        id: 's03-btn-reshuffle',
        onClick: () => {
          store.reshuffleOrder('s03Order');
          store.applyLightPreset('warm-indoor');
        }
      },
      'Neu mischen'
    );

    const lightBar = createLightPresetBar(store, {
      presets: ['warm-indoor', 'raking'],
      compact: true
    });

    const dock = el(
      'div',
      { class: 'slide-dock' },
      choiceStrip,
      revealBtn,
      revealStrip,
      reshuffleBtn,
      lightBar.element
    );
    overlay.appendChild(dock);

    function syncUI(state) {
      const order = getSafeOrder(state);
      const targetKey = getTargetKey(state);
      const targetInfo = getSampleByKey(targetKey);
      const revealed = Boolean(state.s03Revealed);
      const guessKey = state.s03GuessId;

      // Target reminder pill: visible before reveal so direct-jump & S02 A/B handoff work cleanly
      targetBadge.classList.toggle('is-hidden', revealed);
      if (!revealed) {
        if (state.userMadeS02Choice) {
          const s02Letter = targetKey === 'b' ? 'A' : targetKey === 'c' ? 'B' : null;
          targetBadge.textContent = s02Letter ? `Gesucht: Wahl ${s02Letter}` : 'Gesucht: Ihre Wahl';
        } else {
          targetBadge.textContent = `Gesucht: ${targetInfo.compactLabel}`;
        }
      }

      // Guessing controls vs. crisp reveal punchline
      choiceStrip.classList.toggle('is-hidden', revealed);
      revealBtn.classList.toggle('is-hidden', revealed);
      revealStrip.classList.toggle('is-hidden', !revealed);

      slotButtons.forEach((btn, idx) => {
        const keyAtSlot = order[idx];
        const isActive = Boolean(guessKey && keyAtSlot === guessKey);
        btn.classList.toggle('is-active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });

      // Highlight Auflösen as primary once a guess is selected
      revealBtn.classList.toggle('pill-control--primary', Boolean(guessKey));

      // After reveal, promote Neu mischen for instant live replay
      reshuffleBtn.classList.toggle('pill-control--primary', revealed);

      if (revealed) {
        const copy = buildRevealCopy(state);
        resultPill.textContent = copy.text;
        resultPill.classList.toggle('feedback-pill--success', copy.isHit);
        resultPill.classList.toggle('feedback-pill--warn', !copy.isHit);
      }
    }

    syncUI(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('s03Order') ||
        keys.includes('s03GuessId') ||
        keys.includes('s03Revealed') ||
        keys.includes('selectedSampleId') ||
        keys.includes('userMadeS02Choice')
      ) {
        syncUI(state);
      }
    });

    return () => {
      unsub();
      lightBar.cleanup();
    };
  },

  renderFallback2D(container, ctx) {
    ensureScopedStyles();
    const { el, store } = ctx;

    const sceneWrap = el('div', { class: 'fallback-scene s03-fallback' });
    container.appendChild(sceneWrap);
    const peekFrontKeys = new Set();

    function draw(state) {
      sceneWrap.innerHTML = '';

      const order = getSafeOrder(state);
      const targetKey = getTargetKey(state);
      const guessKey = state.s03GuessId;
      const revealed = Boolean(state.s03Revealed);
      const isRaking = state.lightPreset === 'raking';
      const isWarm = state.lightPreset === 'warm-indoor';

      const svg = svgEl('svg', {
        viewBox: '0 0 920 430',
        role: 'img',
        'aria-label': revealed
          ? 'Aufgelöste EXOFOL-PX-Musterkarten mit Rückseiten-Codes 1 bis 4'
          : 'Vier unbeschriftete EXOFOL-PX-Dunkelgrau-Muster 1 bis 4 auf dunklem Sockel'
      });

      // Defs: studio light gradients + realistic surface patterns for a/b/c/d
      const defs = svgEl('defs');

      const ambientGlow = svgEl(
        'radialGradient',
        { id: 's03-ambient', cx: isRaking ? '18%' : '62%', cy: '14%', r: '78%' },
        svgEl('stop', {
          offset: '0%',
          'stop-color': isWarm ? '#ffd7a8' : isRaking ? '#fff3de' : '#dce7f5',
          'stop-opacity': isRaking ? '0.26' : '0.18'
        }),
        svgEl('stop', { offset: '100%', 'stop-color': '#12161b', 'stop-opacity': '0' })
      );
      defs.appendChild(ambientGlow);

      const basaltGrad = svgEl(
        'linearGradient',
        { id: 's03-basalt', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#232932' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#14181e' })
      );
      defs.appendChild(basaltGrad);

      const sheenAngleX1 = isRaking ? '0%' : '18%';
      const sheenAngleX2 = isRaking ? '92%' : '82%';

      // Pattern A: 7016 Narbe (fine directional woodgrain lines)
      const patA = svgEl(
        'pattern',
        { id: 's03-pat-a', width: '10', height: '24', patternUnits: 'userSpaceOnUse' },
        svgEl('rect', { width: '10', height: '24', fill: '#2a3037' }),
        svgEl('path', {
          d: 'M2 0 Q3.2 12 2 24 M6.5 0 Q5.3 12 6.5 24',
          stroke: isRaking ? '#4b545f' : '#353c44',
          'stroke-width': isRaking ? '1.25' : '0.85',
          fill: 'none',
          opacity: isRaking ? '0.78' : '0.45'
        })
      );
      defs.appendChild(patA);

      // Gradient B: 7016 Glatt (smooth satin reflection band)
      const gradB = svgEl(
        'linearGradient',
        { id: 's03-grad-b', x1: sheenAngleX1, y1: '0%', x2: sheenAngleX2, y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#2c3239' }),
        svgEl('stop', {
          offset: isRaking ? '38%' : '48%',
          'stop-color': isRaking ? '#535e69' : '#3d444d'
        }),
        svgEl('stop', { offset: '100%', 'stop-color': '#262b31' })
      );
      defs.appendChild(gradB);

      // Pattern C: 7016 Glatt 2 (velvety matte micro-grain)
      const patC = svgEl(
        'pattern',
        { id: 's03-pat-c', width: '8', height: '8', patternUnits: 'userSpaceOnUse' },
        svgEl('rect', { width: '8', height: '8', fill: '#272d33' }),
        svgEl('circle', { cx: '2', cy: '2', r: '0.85', fill: '#353c43', opacity: '0.75' }),
        svgEl('circle', { cx: '6', cy: '5.5', r: '0.75', fill: '#1f2429', opacity: '0.8' })
      );
      defs.appendChild(patC);

      // Pattern D: Basaltgrau 7012 Nachbarton (slightly lighter cool grey + directional grain)
      const patD = svgEl(
        'pattern',
        { id: 's03-pat-d', width: '10', height: '24', patternUnits: 'userSpaceOnUse' },
        svgEl('rect', { width: '10', height: '24', fill: isWarm ? '#343a40' : '#3a4148' }),
        svgEl('path', {
          d: 'M2.2 0 Q3.4 12 2.2 24 M7 0 Q5.8 12 7 24',
          stroke: isRaking ? '#5a636d' : '#444c54',
          'stroke-width': isRaking ? '1.15' : '0.8',
          fill: 'none',
          opacity: isRaking ? '0.72' : '0.42'
        })
      );
      defs.appendChild(patD);

      const frontFillByKey = {
        a: 'url(#s03-pat-a)',
        b: 'url(#s03-grad-b)',
        c: 'url(#s03-pat-c)',
        d: 'url(#s03-pat-d)'
      };

      svg.appendChild(defs);

      // Soft studio atmosphere wash
      svg.appendChild(svgEl('rect', { x: '0', y: '0', width: '920', height: '430', fill: 'url(#s03-ambient)' }));

      // Dark Basalt Studio Pedestal (perspective slab)
      svg.appendChild(
        svgEl('polygon', {
          points: '88,318 832,318 892,396 28,396',
          fill: 'url(#s03-basalt)',
          stroke: 'rgba(244,241,235,0.12)',
          'stroke-width': '1.2'
        })
      );
      svg.appendChild(
        svgEl('rect', {
          x: '28',
          y: '396',
          width: '864',
          height: '16',
          rx: '3',
          fill: '#0f1217'
        })
      );
      // Copper architectural inlay line
      svg.appendChild(
        svgEl('line', {
          x1: '96',
          y1: '382',
          x2: '824',
          y2: '382',
          stroke: '#d64527',
          'stroke-width': '2',
          opacity: '0.82'
        })
      );

      // Render 4 specimen cards on arc positions 1..4
      const cardCentersX = [166, 362, 558, 754];
      const cardArcY = [78, 66, 66, 78];
      const cardW = 152;
      const cardH = 224;

      order.forEach((key, idx) => {
        const info = getSampleByKey(key);
        const cx = cardCentersX[idx];
        const baseY = cardArcY[idx];
        const isTarget = key === targetKey;
        const isGuess = Boolean(guessKey && key === guessKey);

        let liftY = 0;
        if (revealed && isTarget) liftY = -20;
        else if (revealed && isGuess) liftY = -5;
        else if (!revealed && isGuess) liftY = -12;

        const x = cx - cardW / 2;
        const y = baseY + liftY;

        // Soft grounding shadow on basalt pedestal
        svg.appendChild(
          svgEl('ellipse', {
            cx: String(cx),
            cy: String(baseY + cardH + 22),
            rx: String(cardW * 0.44),
            ry: '10',
            fill: '#07090c',
            opacity: revealed && isTarget ? '0.42' : '0.62'
          })
        );

        const cardGroup = svgEl('g', {
          class: 's03-svg-card',
          role: 'button',
          tabindex: '0',
          'aria-label': revealed
            ? `Position ${idx + 1}: ${info.officialNameDe}, Prägung ${info.embossingCode} — klicken zum Wenden`
            : `Muster Position ${idx + 1} wählen`
        });

        const pickCard = () => {
          if (store.get().s03Revealed) {
            if (peekFrontKeys.has(key)) peekFrontKeys.delete(key);
            else peekFrontKeys.add(key);
            draw(store.get());
            return;
          }
          store.set({ s03GuessId: key });
        };
        cardGroup.addEventListener('click', pickCard);
        cardGroup.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            pickCard();
          }
        });

        // Focus outline helper
        cardGroup.appendChild(
          svgEl('rect', {
            class: 's03-card-focus',
            x: String(x - 6),
            y: String(y - 6),
            width: String(cardW + 12),
            height: String(cardH + 12),
            rx: '14',
            fill: 'none',
            stroke: '#d64527',
            'stroke-width': '2.5',
            opacity: '0'
          })
        );

        // Polymer carrier bezel
        cardGroup.appendChild(
          svgEl('rect', {
            x: String(x),
            y: String(y),
            width: String(cardW),
            height: String(cardH),
            rx: '10',
            fill: '#4c525a',
            stroke: revealed
              ? isTarget
                ? '#3ec49a'
                : isGuess
                  ? '#f0765a'
                  : 'rgba(244,241,235,0.16)'
              : isGuess
                ? '#d64527'
                : 'rgba(244,241,235,0.2)',
            'stroke-width': (revealed && (isTarget || isGuess)) || (!revealed && isGuess) ? '3' : '1.4'
          })
        );

        const showFront = !revealed || peekFrontKeys.has(key);
        if (showFront) {
          // Unlabelled front EXOFOL PX foil face (zero spoiling!)
          cardGroup.appendChild(
            svgEl('rect', {
              x: String(x + 5),
              y: String(y + 5),
              width: String(cardW - 10),
              height: String(cardH - 10),
              rx: '6',
              fill: frontFillByKey[key] || '#2c3238'
            })
          );

          // Subtle curved specular highlight stripe responding to light preset
          cardGroup.appendChild(
            svgEl('rect', {
              x: String(x + (isRaking ? 14 : 38)),
              y: String(y + 6),
              width: String(isRaking ? 28 : 42),
              height: String(cardH - 12),
              rx: '4',
              fill: isWarm ? '#ffdcb4' : '#ffffff',
              opacity: key === 'b' ? (isRaking ? '0.18' : '0.09') : key === 'c' ? '0.03' : isRaking ? '0.10' : '0.05'
            })
          );
        } else {
          // Flipped ivory archival back stamp with verified RENOLIT EXOFOL PX codes
          const accentColor = info.isAnthrazit7016 ? '#d64527' : '#145c6b';
          cardGroup.appendChild(
            svgEl('rect', {
              x: String(x + 5),
              y: String(y + 5),
              width: String(cardW - 10),
              height: String(cardH - 10),
              rx: '6',
              fill: '#ece7de'
            })
          );
          cardGroup.appendChild(
            svgEl('rect', {
              x: String(x + 15),
              y: String(y + 18),
              width: '34',
              height: '4',
              rx: '2',
              fill: accentColor
            })
          );
          cardGroup.appendChild(
            svgEl(
              'text',
              {
                x: String(x + 15),
                y: String(y + 42),
                fill: '#525861',
                'font-family': 'SF Mono, Menlo, Consolas, monospace',
                'font-size': '10',
                'font-weight': '700'
              },
              info.isAnthrazit7016 ? 'EXOFOL PX · 7016' : 'NACHBARTON · 7012'
            )
          );
          cardGroup.appendChild(
            svgEl(
              'text',
              {
                x: String(x + 15),
                y: String(y + 84),
                fill: accentColor,
                'font-family': 'SF Mono, Menlo, Consolas, monospace',
                'font-size': '22',
                'font-weight': '700'
              },
              info.caseCode
            )
          );
          cardGroup.appendChild(
            svgEl(
              'text',
              {
                x: String(x + 15),
                y: String(y + 112),
                fill: '#1c2026',
                'font-family': 'Helvetica Neue, Arial, sans-serif',
                'font-size': '13',
                'font-weight': '700'
              },
              info.compactLabel
            )
          );
          cardGroup.appendChild(
            svgEl(
              'text',
              {
                x: String(x + 15),
                y: String(y + 134),
                fill: '#525861',
                'font-family': 'SF Mono, Menlo, Consolas, monospace',
                'font-size': '11',
                'font-weight': '600'
              },
              info.embossingCode
            )
          );
          cardGroup.appendChild(
            svgEl(
              'text',
              {
                x: String(x + 15),
                y: String(y + 154),
                fill: '#6c737d',
                'font-family': 'SF Mono, Menlo, Consolas, monospace',
                'font-size': '9.5'
              },
              info.decorNumber
            )
          );

          // Clear visual outcome tag at bottom of flipped archival back
          if (isTarget || isGuess) {
            const tagBg = isTarget ? '#156e54' : '#b63b1f';
            const tagLabel = isTarget ? 'GESUCHT' : info.isCatalogNeighbor ? 'TIPP · 7012' : 'IHR TIPP';
            cardGroup.appendChild(
              svgEl('rect', {
                x: String(x + 15),
                y: String(y + cardH - 42),
                width: String(cardW - 30),
                height: '24',
                rx: '12',
                fill: tagBg
              })
            );
            cardGroup.appendChild(
              svgEl(
                'text',
                {
                  x: String(cx),
                  y: String(y + cardH - 26),
                  fill: '#faf8f4',
                  'text-anchor': 'middle',
                  'font-family': 'SF Mono, Menlo, Consolas, monospace',
                  'font-size': '10.5',
                  'font-weight': '700'
                },
                tagLabel
              )
            );
          }
        }

        // Architectural selection / outcome bar underneath card
        const barColor = revealed
          ? isTarget
            ? '#3ec49a'
            : isGuess
              ? '#f0765a'
              : 'transparent'
          : isGuess
            ? '#d64527'
            : 'transparent';

        if (barColor !== 'transparent') {
          cardGroup.appendChild(
            svgEl('rect', {
              x: String(cx - 50),
              y: String(y + cardH + 7),
              width: '100',
              height: '6',
              rx: '3',
              fill: barColor
            })
          );
        }

        svg.appendChild(cardGroup);

        // Numbered studio plinth plate (1..4) in front of card
        const plinthAccent = revealed ? isTarget : isGuess;
        const plinthY = 334;
        const plinthGroup = svgEl('g', {
          class: 's03-svg-card'
        });
        plinthGroup.addEventListener('click', pickCard);
        plinthGroup.appendChild(
          svgEl('rect', {
            x: String(cx - 32),
            y: String(plinthY),
            width: '64',
            height: '32',
            rx: '6',
            fill: plinthAccent ? (revealed && isTarget ? '#156e54' : '#d64527') : '#242a33',
            stroke: plinthAccent ? 'rgba(255,255,255,0.45)' : 'rgba(244,241,235,0.24)',
            'stroke-width': '1.2'
          })
        );
        plinthGroup.appendChild(
          svgEl(
            'text',
            {
              x: String(cx),
              y: String(plinthY + 21),
              fill: '#f4f1eb',
              'text-anchor': 'middle',
              'font-family': 'SF Mono, Menlo, Consolas, monospace',
              'font-size': '16',
              'font-weight': '700'
            },
            String(idx + 1)
          )
        );
        svg.appendChild(plinthGroup);
      });

      sceneWrap.appendChild(svg);
    }

    draw(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('s03Order') || keys.includes('s03Revealed')) {
        peekFrontKeys.clear();
      }
      if (
        keys.includes('s03Order') ||
        keys.includes('s03GuessId') ||
        keys.includes('s03Revealed') ||
        keys.includes('selectedSampleId') ||
        keys.includes('lightPreset') ||
        keys.includes('lightAzimuth')
      ) {
        draw(state);
      }
    });

    return () => {
      unsub();
    };
  },

  notes: {
    epistemicNote:
      'Fiktiver Übungsfall mit schematischem 3D-Materialmodell auf Basis vier realer EXOFOL-PX-Mustervarianten (keine Behauptung realer Probleme bei RENOLIT).',
    keyMessage:
      'Unter geändertem Licht und ohne Beschriftung verschwimmen dunkle Graunuancen — Design Thinking startet dort, wo wir Beobachtung sauber von Annahme trennen.',
    spokenPrompt: [
      'Jetzt wechseln wir die Situation: warmes Innenraumlicht statt Studio-Tageslicht, neue Reihenfolge, keine Etiketten — und alle vier dunklen EXOFOL-PX-Muster liegen nebeneinander.',
      'Per kurzem Handzeichen im Raum: Welche Nummer 1, 2, 3 oder 4 war eben Ihr gewähltes Grau?',
      'Lösen wir gemeinsam auf und drehen die Karten physisch um — achten Sie darauf, wie eng die vier Varianten gerade beieinanderlagen.'
    ],
    interactionCue:
      'Zuerst im voreingestellten warmen Innenraumlicht das Handzeichen der Jury abfragen (bei Bedarf kurz auf der freien 3D-Bühne das Licht ziehen). Mehrheitstipp per Klick auf 3D-Karte oder Pill 1–4 markieren, kurz Spannung halten, dann „Auflösen“ klicken: Alle vier Karten drehen sich um 180° auf ihren Archiv-Stempel und das Licht wechselt auf klares Streiflicht. Für eine zweite Schnellrunde „Neu mischen“ klicken.',
    resolution:
      'Aha-Moment „Beobachtung ≠ Annahme“: Die Beobachtung zeigt, dass warmes Raumlicht und fehlende Kennzeichnung die realen EXOFOL-PX-Varianten — 7016 Narbe (1 167 00), 7016 Glatt (8 083 00), 7016 Glatt 2 (8 097 00) und sogar den dunklen Nachbarton Basaltgrau 7012 (02.20.71.000010 – 1 167 00) — optisch eng zusammenrücken lassen. Die voreilige Annahme „Die Kundin merkt sich die gewählte Fläche schon“ hält dem realen Nutzungskontext nicht stand. Genau hier greift Profil 10 (Design-Thinking-Kompetenz: ergebnisoffen beobachten statt vermuten) als Teil von Future Skills — Handlungsfähigkeit in offenen, unvorhersehbaren Situationen (BA3000, S. 39).',
    timingAndHandoff:
      'Flexibler Richtwert: ca. 1,5–2 Min. (im Kompakt-Pitch 1 Min. mit einem Durchlauf, vertieft bis 2,5 Min. mit zweiter Mischrunde). Natürlicher Übergabepunkt von Block 1 (Einstieg & Experiment, S01–S03) an Block 2 (Perspektivwechsel & Methode, S04–S05): „Genau dort, wo unsere Annahme bricht, beginnt Design Thinking — schauen wir im nächsten Schritt bewusst durch beide Perspektiven.“',
    factVsCase:
      'Belegte Fakten: Alle vier Musterkarten entsprechen realen Artikeln der offiziellen RENOLIT-EXOFOL-PX-Musterseite — drei Anthrazitgrau-7016-Ausführungen unter identischer Dekornummer 02.20.71.000001 (Prägungen 1 167 00, 8 083 00, 8 097 00) sowie der reale Nachbarton Basaltgrau 7012 (02.20.71.000010 – 1 167 00, kein 7016!); zudem der offizielle Hinweis, dass digitale Darstellungen vom Original abweichen können. Profil #10 nach NextSkills; Future-Skills-Verständnis nach BA3000, S. 39. Fiktiver Übungsfall: Beratungssituation, Wiedererkennungsszenario und schematisches 3D-Materialmodell dienen ausschließlich der Didaktik und behaupten kein reales Problem bei RENOLIT.',
    sourceIds: ['renolit-exofol-px', 'nextskills-10', 'ba3000-s39']
  }
};
