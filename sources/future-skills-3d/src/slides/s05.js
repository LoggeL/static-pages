/**
 * S05 — HPI 6-Phasen-Prozess (Spielbare 3D-Iterationsschleife mit Rücksprüngen)
 * BA3000 Future Skills & Tools — „Welches Grau war’s?“ (Hochschule Worms / RENOLIT-Jury)
 *
 * Didaktisches Modell: Verknüpft den 6-phasigen iterativen HPI-Design-Thinking-Prozess
 * (Profil 10) direkt mit einem sich live verwandelnden EXOFOL-PX-Fallartefakt im Zentrum
 * und schlägt in Phase 6 („Testen“) die Brücke zur Experimentierbereitschaft von Profil 11.
 */

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { HPI_PHASES, HPI_PROCESS_META } from '../data/verified-sources.js';

const PHASE_META = Object.freeze([
  {
    index: 0,
    pillLabel: 'Verstehen',
    caseCue: 'Drei 7016-Prägungen vergleichen.',
    jumpTarget: 1,
    jumpLabel: '↩ Neu iterieren',
    isDemoJump: true
  },
  {
    index: 1,
    pillLabel: 'Beobachten',
    caseCue: 'Lichtwechsel live beobachten.',
    jumpTarget: 0,
    jumpLabel: '↩ Zurück: Verstehen',
    isDemoJump: false
  },
  {
    index: 2,
    pillLabel: 'Sichtweise',
    caseCue: 'Brücke ohne Fachjargon.',
    jumpTarget: 1,
    jumpLabel: '↩ Zurück: Beobachten',
    isDemoJump: false
  },
  {
    index: 3,
    pillLabel: 'Ideen',
    caseCue: 'Drei Kennzeichnungen skizzieren.',
    jumpTarget: 2,
    jumpLabel: '↩ Zurück: Sichtweise',
    isDemoJump: false
  },
  {
    index: 4,
    pillLabel: 'Prototyp',
    caseCue: 'Musterlasche testreif anbringen.',
    jumpTarget: 2,
    jumpLabel: '↩ Zurück: Sichtweise',
    isDemoJump: false
  },
  {
    index: 5,
    pillLabel: 'Testen',
    caseCue: 'Im Streiflicht prüfen.',
    jumpTarget: 1,
    jumpLabel: '↩ Zurück: Beobachten',
    isDemoJump: false
  }
]);

const PEDESTAL_Y = -0.34;
const PEDESTAL_Z = 0.08;
const NODE_RADIUS = 0.33;
const NODE_HEIGHT = 0.15;
const NODE_REST_Y = PEDESTAL_Y + NODE_HEIGHT * 0.5;

const STATION_COORDS = Object.freeze([
  [-2.38, NODE_REST_Y, 0.8], // 0: 1 Verstehen
  [-1.96, NODE_REST_Y, -0.34], // 1: 2 Beobachten
  [-0.94, NODE_REST_Y, -1.02], // 2: 3 Sichtweise definieren
  [0.94, NODE_REST_Y, -1.02], // 3: 4 Ideen finden
  [1.96, NODE_REST_Y, -0.34], // 4: 5 Prototypen entwickeln
  [2.38, NODE_REST_Y, 0.8] // 5: 6 Testen
]);

// Drei skulpturale 3D-Rücksprung-Bögen (entsprechend HPI_PROCESS_META.typicalBackJumps)
const BACK_JUMP_SPECS = Object.freeze([
  {
    id: 'test-beobachten',
    from: 5,
    to: 1,
    peakY: PEDESTAL_Y + 1.56,
    midZShift: -0.44,
    label: 'Testen → Beobachten'
  },
  {
    id: 'test-ideen',
    from: 5,
    to: 3,
    peakY: PEDESTAL_Y + 1.12,
    midZShift: -0.24,
    label: 'Testen → Ideen finden'
  },
  {
    id: 'proto-sichtweise',
    from: 4,
    to: 2,
    peakY: PEDESTAL_Y + 1.28,
    midZShift: -0.38,
    label: 'Prototypen → Sichtweise'
  }
]);

function getBackJumpAction(state) {
  const active = state.s05ActivePhase ?? 0;
  if (active === 5) {
    // Wechselt am Endpunkt „Testen“ sinnvoll zwischen beiden kanonischen Rücksprung-Bögen
    if ((state.s05BackJumps || 0) % 2 === 0) {
      return {
        label: '↩ Zurück: Beobachten',
        title: 'Rücksprung Testen → Beobachten auslösen',
        run: (store) => store.setHpiPhase(1)
      };
    }
    return {
      label: '↩ Zurück: Ideen',
      title: 'Rücksprung Testen → Ideen finden auslösen',
      run: (store) => store.setHpiPhase(3)
    };
  }
  const meta = PHASE_META[active] || PHASE_META[0];
  if (meta.isDemoJump) {
    return {
      label: meta.jumpLabel,
      title: 'Iterationsschleife testen: Sprung von Testen zurück zu Beobachten',
      run: (store) => {
        store.setHpiPhase(5);
        store.setHpiPhase(1);
      }
    };
  }
  const targetName = HPI_PHASES[meta.jumpTarget]?.name || '';
  return {
    label: meta.jumpLabel,
    title: `Bewusster Rücksprung zu Phase ${meta.jumpTarget + 1}: ${targetName}`,
    run: (store) => store.setHpiPhase(meta.jumpTarget)
  };
}

function getPartnerVariant(primaryKey) {
  return primaryKey === 'c' ? 'b' : 'c';
}

function buildArchCurve(fromVec, toVec, peakY, midZShift = -0.3) {
  // Anker auf dem oberen hinteren Metallring statt mittig über der Ziffer 1–6
  const rimOffset = NODE_RADIUS * 0.78;
  const midXZ = new THREE.Vector2((fromVec.x + toVec.x) * 0.5, (fromVec.z + toVec.z) * 0.5 + midZShift);
  const dirFrom = midXZ.clone().sub(new THREE.Vector2(fromVec.x, fromVec.z)).normalize();
  const dirTo = midXZ.clone().sub(new THREE.Vector2(toVec.x, toVec.z)).normalize();

  const p0 = new THREE.Vector3(
    fromVec.x + dirFrom.x * rimOffset,
    fromVec.y + NODE_HEIGHT * 0.52,
    fromVec.z + dirFrom.y * rimOffset
  );
  const p4 = new THREE.Vector3(
    toVec.x + dirTo.x * rimOffset,
    toVec.y + NODE_HEIGHT * 0.52,
    toVec.z + dirTo.y * rimOffset
  );
  const mid = p0.clone().lerp(p4, 0.5);
  const p1 = p0.clone().lerp(mid, 0.45);
  const p3 = mid.clone().lerp(p4, 0.55);

  p1.y = THREE.MathUtils.lerp(p0.y, peakY, 0.72);
  p1.z += midZShift * 0.55;
  mid.y = peakY;
  mid.z += midZShift;
  p3.y = THREE.MathUtils.lerp(p4.y, peakY, 0.72);
  p3.z += midZShift * 0.55;

  return new THREE.CatmullRomCurve3([p0, p1, mid, p3, p4], false, 'centripetal', 0.45);
}

function alignConeToTangent(cone, curve, t) {
  const pt = curve.getPointAt(t);
  const tangent = curve.getTangentAt(t).normalize();
  cone.position.copy(pt);
  cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tangent);
}

function injectScopedStyle(parentEl, cssText) {
  const style = document.createElement('style');
  style.textContent = cssText;
  parentEl.appendChild(style);
}

const S05_OVERLAY_CSS = `
.slide-overlay[data-slide="s05"] .s05-skill-arrow {
  font-family: var(--font-mono);
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--studio-ink-faint);
  user-select: none;
}
.slide-overlay[data-slide="s05"] .skill-chip {
  transition: transform 0.24s var(--ease-studio), box-shadow 0.24s ease, opacity 0.24s ease;
}
.slide-overlay[data-slide="s05"] .skill-chip.is-emphasized {
  box-shadow: 0 0 0 1.5px currentColor;
  transform: translateY(-1px);
  opacity: 1;
}
.slide-overlay[data-slide="s05"] .skill-chip.is-secondary {
  opacity: 0.72;
}
.slide-overlay[data-slide="s05"] .slide-dock {
  flex-direction: column;
  align-items: center;
  gap: 8px;
}
.slide-overlay[data-slide="s05"] .s05-meta-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px 12px;
  max-width: 100%;
  pointer-events: auto;
}
.slide-overlay[data-slide="s05"] .s05-case-cue {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: clamp(0.84rem, 1.05vw, 0.98rem);
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--studio-ink);
  white-space: nowrap;
}
.slide-overlay[data-slide="s05"] .s05-case-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--skill-dt);
  flex-shrink: 0;
  transition: background 0.25s ease;
}
.slide-overlay[data-slide="s05"] .s05-case-dot[data-tone="inno"] {
  background: var(--skill-inno);
}
.slide-overlay[data-slide="s05"] .s05-jump-btn {
  border-color: var(--accent-border);
  color: var(--accent);
  background: var(--studio-surface-strong);
}
.slide-overlay[data-slide="s05"] .s05-jump-btn:hover:not(:disabled) {
  background: var(--accent);
  border-color: var(--accent);
  color: var(--accent-ink);
}
.slide-overlay[data-slide="s05"] .s05-jump-counter {
  font-family: var(--font-mono);
  font-size: clamp(0.7rem, 0.84vw, 0.78rem);
  font-weight: 600;
  letter-spacing: 0.04em;
  padding: 5px 11px;
  border-radius: var(--radius-pill);
  border: 1px solid var(--studio-line);
  background: var(--studio-surface);
  color: var(--studio-ink-muted);
  font-variant-numeric: tabular-nums;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  transition: color 0.25s ease, border-color 0.25s ease, background 0.25s ease;
}
.slide-overlay[data-slide="s05"] .s05-jump-counter.has-jumps {
  color: var(--accent);
  border-color: var(--accent-border);
  background: var(--accent-soft);
}
.slide-overlay[data-slide="s05"] .s05-phase-strip {
  gap: 6px;
  padding: 5px;
  max-width: 100%;
}
.slide-overlay[data-slide="s05"] .s05-phase-pill {
  position: relative;
  gap: 6px;
  padding: 6px 12px;
}
.slide-overlay[data-slide="s05"] .s05-step-num {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  font-family: var(--font-mono);
  font-size: 0.7rem;
  font-weight: 700;
  background: rgba(26, 30, 36, 0.08);
  color: var(--studio-ink-muted);
  flex-shrink: 0;
  transition: background 0.2s ease, color 0.2s ease;
}
.slide-overlay[data-slide="s05"] .s05-phase-pill.is-visited:not(.is-active) {
  border-color: rgba(214, 69, 39, 0.34);
}
.slide-overlay[data-slide="s05"] .s05-phase-pill.pill-control--inno.is-visited:not(.is-active) {
  border-color: rgba(20, 92, 107, 0.38);
}
.slide-overlay[data-slide="s05"] .s05-phase-pill.is-visited:not(.is-active) .s05-step-num {
  background: var(--skill-dt-bg);
  color: var(--skill-dt);
}
.slide-overlay[data-slide="s05"] .s05-phase-pill.pill-control--inno.is-visited:not(.is-active) .s05-step-num {
  background: var(--skill-inno-bg);
  color: var(--skill-inno);
}
.slide-overlay[data-slide="s05"] .s05-phase-pill.is-active .s05-step-num {
  background: rgba(255, 255, 255, 0.24);
  color: #ffffff;
}
@media (max-width: 720px) {
  .slide-overlay[data-slide="s05"] .s05-phase-strip {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border-radius: var(--radius-md);
    width: 100%;
    gap: 5px;
    padding: 5px;
  }
  .slide-overlay[data-slide="s05"] .s05-phase-pill {
    padding: 5px 8px;
    min-height: 33px;
    font-size: 0.74rem;
    justify-content: flex-start;
  }
  .slide-overlay[data-slide="s05"] .s05-case-cue {
    font-size: 0.8rem;
    white-space: normal;
    text-align: center;
  }
  .slide-overlay[data-slide="s05"] .s05-meta-row {
    gap: 6px 8px;
  }
}
`;

const S05_FALLBACK_CSS = `
.s05-fallback {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 58px 4px 108px;
}
.s05-fallback svg {
  width: min(860px, 100%);
  max-height: 100%;
  height: auto;
  overflow: visible;
}
.s05-svg-node {
  cursor: pointer;
  outline: none;
}
.s05-svg-node:focus-visible .s05-svg-ring {
  stroke: #d64527;
  stroke-width: 3;
}
.s05-svg-node circle,
.s05-svg-arch,
.s05-svg-fwd {
  transition: opacity 0.28s ease, stroke 0.28s ease, fill 0.28s ease, stroke-width 0.28s ease;
}
@media (max-width: 720px) {
  .s05-fallback {
    padding: 68px 0 132px;
  }
}
`;

export default {
  id: 's05',
  navLabel: 'HPI-Prozess',
  theme: 'light',
  layout: 'editorial-band',
  epistemic: 'modell',
  skills: ['dt', 'inno'],
  lightDrag: true,
  defaultLightPreset: 'daylight',
  camera: {
    pos: [0, 3.04, 6.02],
    target: [0, -0.22, 0.1],
    fov: 35
  },

  /**
   * 3D-Bühne: Kalkstein-Sockel, 6 gedrechselte HPI-Stationen im Bogen,
   * Vorwärts-Bahn + 3 echte 3D-Rücksprung-Bögen mit gleitendem Signal-Kupfer-Lichtimpuls,
   * sowie ein live-transformierendes EXOFOL-PX-Fallartefakt in der Mitte.
   */
  mount3D(stage, ctx) {
    const { materials, store } = ctx;
    const COLORS = materials.STUDIO_COLORS;
    const initialState = store.get();
    const primaryKey = initialState.selectedSampleId || 'b';
    const partnerKey = getPartnerVariant(primaryKey);

    const track = (item) => stage.track(item);

    // 1. Weites Kalkstein-Studiopodest
    const pedestal = track(
      materials.createStudioPedestal({
        theme: 'light',
        width: 6.4,
        depth: 3.0,
        thickness: 0.22,
        inlayLine: true
      })
    );
    pedestal.group.position.set(0, PEDESTAL_Y, PEDESTAL_Z);
    stage.root.add(pedestal.group);

    // Subtile Messing-Einlegefuge: Trennmarke Problemraum (1–3) | Lösungsraum (4–6)
    const dividerGeom = track(new THREE.BoxGeometry(0.012, 0.004, 1.85));
    const dividerMat = track(
      new THREE.MeshStandardMaterial({
        color: COLORS.brass,
        roughness: 0.36,
        metalness: 0.62,
        transparent: true,
        opacity: 0.55
      })
    );
    const dividerLine = new THREE.Mesh(dividerGeom, dividerMat);
    dividerLine.position.set(0, PEDESTAL_Y + 0.003, -0.32);
    stage.root.add(dividerLine);

    // 2. 6 gedrechselte 3D-Phasen-Stationen (klick- & hoverbar)
    const stationVecs = STATION_COORDS.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const stations = [];
    let hoveredPhase = -1;

    const haloGeom = track(new THREE.RingGeometry(NODE_RADIUS * 1.04, NODE_RADIUS * 1.24, 36));
    const rippleGeom = track(new THREE.RingGeometry(NODE_RADIUS * 1.0, NODE_RADIUS * 1.14, 36));

    const COLOR_ACTIVE_DT = new THREE.Color(0xc93b1e);
    const COLOR_VISITED_DT = new THREE.Color(0x9a5443);
    const COLOR_IDLE_DT = new THREE.Color(0x4a5159);
    const COLOR_ACTIVE_INNO = new THREE.Color(0x115361);
    const COLOR_VISITED_INNO = new THREE.Color(0x32626e);
    const COLOR_IDLE_INNO = new THREE.Color(0x415058);
    const COLOR_EMISSIVE_OFF = new THREE.Color(0x000000);
    const COLOR_EMISSIVE_DT = new THREE.Color(0x52170a);
    const COLOR_EMISSIVE_INNO = new THREE.Color(0x092c34);

    for (let i = 0; i < 6; i++) {
      const isInno = i === 5;
      const node = track(
        materials.createSculpturalNode({
          radius: NODE_RADIUS,
          height: NODE_HEIGHT,
          tone: isInno ? 'inno' : 'dt',
          label: String(i + 1)
        })
      );
      const basePos = stationVecs[i];
      node.group.position.copy(basePos);
      node.group.name = `s05-phase-node-${i}`;

      // Basis-Halo direkt auf dem Sockel
      const haloMat = track(
        new THREE.MeshBasicMaterial({
          color: isInno ? COLORS.petrol : COLORS.copper,
          transparent: true,
          opacity: 0.0,
          side: THREE.DoubleSide
        })
      );
      const halo = new THREE.Mesh(haloGeom, haloMat);
      halo.rotation.x = -Math.PI * 0.5;
      halo.position.set(basePos.x, PEDESTAL_Y + 0.008, basePos.z);
      stage.root.add(halo);

      // Ankunfts-Wellenring bei Rücksprung
      const rippleMat = track(
        new THREE.MeshBasicMaterial({
          color: COLORS.copper,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide
        })
      );
      const ripple = new THREE.Mesh(rippleGeom, rippleMat);
      ripple.rotation.x = -Math.PI * 0.5;
      ripple.position.set(basePos.x, PEDESTAL_Y + 0.012, basePos.z);
      stage.root.add(ripple);

      stage.root.add(node.group);

      const stationEntry = {
        index: i,
        isInno,
        node,
        basePos,
        halo,
        haloMat,
        ripple,
        rippleMat,
        rippleAge: 10,
        targetColor: new THREE.Color(),
        targetEmissive: new THREE.Color(),
        currentY: basePos.y,
        currentScale: 1
      };
      stations.push(stationEntry);

      stage.addInteractive(node.group, {
        id: `s05-phase-${i}`,
        cursor: 'pointer',
        onClick: () => store.setHpiPhase(i),
        onHover: (isHover) => {
          hoveredPhase = isHover ? i : hoveredPhase === i ? -1 : hoveredPhase;
        }
      });
    }

    // 3. Dezente 3D-Vorwärts-Bahn (5 Segmente: 1→2→3→4→5→6)
    const forwardSegments = [];
    const fwdConeGeom = track(new THREE.ConeGeometry(0.036, 0.1, 12));

    for (let i = 0; i < 5; i++) {
      const a = stationVecs[i];
      const b = stationVecs[i + 1];
      const mid = a.clone().lerp(b, 0.5);
      // Sanft nach außen gewölbt, knapp über dem Kalkstein schwebend
      const outward = mid.clone().setY(0).normalize().multiplyScalar(0.14);
      const p0 = new THREE.Vector3(a.x, PEDESTAL_Y + 0.09, a.z);
      const p1 = new THREE.Vector3(mid.x + outward.x, PEDESTAL_Y + 0.145, mid.z + outward.z);
      const p2 = new THREE.Vector3(b.x, PEDESTAL_Y + 0.09, b.z);

      const curve = new THREE.CatmullRomCurve3([p0, p1, p2]);
      const geom = track(new THREE.TubeGeometry(curve, 24, 0.016, 8, false));
      const isBridgeToInno = i === 4;
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: isBridgeToInno ? COLORS.petrol : COLORS.brass,
          emissive: 0x000000,
          emissiveIntensity: 0.4,
          roughness: 0.36,
          metalness: 0.55,
          transparent: true,
          opacity: 0.52
        })
      );
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = true;
      stage.root.add(mesh);

      const coneMat = track(
        new THREE.MeshStandardMaterial({
          color: isBridgeToInno ? COLORS.petrol : COLORS.brass,
          roughness: 0.32,
          metalness: 0.55,
          transparent: true,
          opacity: 0.72
        })
      );
      const cone = new THREE.Mesh(fwdConeGeom, coneMat);
      alignConeToTangent(cone, curve, 0.54);
      stage.root.add(cone);

      forwardSegments.push({ index: i, curve, mat, coneMat, isBridgeToInno });
    }

    // 4. Drei echte skulpturale 3D-Rücksprung-Bögen (CatmullRomCurve3 + TubeGeometry)
    const backArches = [];
    const archConeGeom = track(new THREE.ConeGeometry(0.044, 0.125, 14));

    for (const spec of BACK_JUMP_SPECS) {
      const curve = buildArchCurve(
        stationVecs[spec.from],
        stationVecs[spec.to],
        spec.peakY,
        spec.midZShift
      );
      const geom = track(new THREE.TubeGeometry(curve, 52, 0.017, 10, false));
      const mat = track(
        new THREE.MeshStandardMaterial({
          color: 0xc86b52,
          emissive: new THREE.Color(COLORS.copper),
          emissiveIntensity: 0.06,
          roughness: 0.32,
          metalness: 0.42,
          transparent: true,
          opacity: 0.4
        })
      );
      const mesh = new THREE.Mesh(geom, mat);
      mesh.castShadow = false;
      stage.root.add(mesh);

      const coneMat = track(
        new THREE.MeshStandardMaterial({
          color: COLORS.copper,
          emissive: new THREE.Color(COLORS.copper),
          emissiveIntensity: 0.12,
          roughness: 0.32,
          metalness: 0.35,
          transparent: true,
          opacity: 0.55
        })
      );
      const cone = new THREE.Mesh(archConeGeom, coneMat);
      alignConeToTangent(cone, curve, 0.85);
      stage.root.add(cone);

      backArches.push({
        ...spec,
        curve,
        mesh,
        mat,
        coneMat,
        glow: 0,
        used: false
      });
    }

    // Dynamischer temporärer Rücksprung-Bogen für beliebige andere Rücksprünge (z.B. 3→1, 2→0, 5→4)
    const customArchGroup = new THREE.Group();
    stage.root.add(customArchGroup);
    let customArchMesh = null;
    let customArchGeom = null;
    const customArchMat = track(
      new THREE.MeshStandardMaterial({
        color: COLORS.copper,
        emissive: new THREE.Color(COLORS.copper),
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.25,
        transparent: true,
        opacity: 0
      })
    );
    let customArchGlow = 0;

    function rebuildCustomArch(fromIdx, toIdx) {
      if (customArchMesh) {
        customArchGroup.remove(customArchMesh);
        customArchMesh = null;
      }
      if (customArchGeom) {
        customArchGeom.dispose();
        customArchGeom = null;
      }
      const span = Math.abs(fromIdx - toIdx);
      const peakY = PEDESTAL_Y + 0.88 + span * 0.16;
      const curve = buildArchCurve(stationVecs[fromIdx], stationVecs[toIdx], peakY, -0.22);
      customArchGeom = new THREE.TubeGeometry(curve, 40, 0.019, 10, false);
      customArchMesh = new THREE.Mesh(customArchGeom, customArchMat);
      customArchGroup.add(customArchMesh);
      customArchGlow = 1.0;
      return curve;
    }

    // 5. Gleitender Signal-Kupfer-Lichtimpuls entlang des aktiven Rücksprung-Bogens
    const pulseGroup = new THREE.Group();
    pulseGroup.visible = false;
    stage.root.add(pulseGroup);

    const pulseCoreGeom = track(new THREE.SphereGeometry(0.064, 18, 18));
    const pulseCoreMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xfff0e6,
        transparent: true,
        opacity: 0.98
      })
    );
    const pulseCore = new THREE.Mesh(pulseCoreGeom, pulseCoreMat);
    pulseGroup.add(pulseCore);

    const pulseHaloGeom = track(new THREE.SphereGeometry(0.135, 18, 18));
    const pulseHaloMat = track(
      new THREE.MeshBasicMaterial({
        color: COLORS.copper,
        transparent: true,
        opacity: 0.42
      })
    );
    const pulseHalo = new THREE.Mesh(pulseHaloGeom, pulseHaloMat);
    pulseGroup.add(pulseHalo);

    const pulseTrailGeom = track(new THREE.SphereGeometry(0.046, 12, 12));
    const pulseTrailMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xff8a65,
        transparent: true,
        opacity: 0.55
      })
    );
    const pulseTrail = new THREE.Mesh(pulseTrailGeom, pulseTrailMat);
    pulseTrail.visible = false;
    stage.root.add(pulseTrail);

    const activePulse = {
      running: false,
      curve: null,
      t: 0,
      duration: 0.92,
      toIndex: 0,
      isBack: true
    };

    function launchPulse(curve, toIndex, isBack = true) {
      const reduced = store.get().reducedMotion;
      if (reduced) {
        activePulse.running = false;
        pulseGroup.visible = false;
        pulseTrail.visible = false;
        if (stations[toIndex]) stations[toIndex].rippleAge = 0.01;
        return;
      }
      activePulse.running = true;
      activePulse.curve = curve;
      activePulse.t = 0;
      activePulse.duration = isBack ? 0.92 : 0.48;
      activePulse.toIndex = toIndex;
      activePulse.isBack = isBack;
      pulseHaloMat.color.setHex(isBack ? COLORS.copper : toIndex === 5 ? COLORS.petrol : COLORS.brass);
      pulseTrailMat.color.setHex(isBack ? 0xff8a65 : toIndex === 5 ? COLORS.petrolBright : COLORS.brass);
      pulseGroup.visible = true;
      pulseTrail.visible = isBack;
    }

    // 6. Zentrales 3D-Fall-Artefakt (EXOFOL-PX-Muster auf Architektur-Drehteller)
    // Bewusst kompakt & leicht nach vorn gerückt, sodass alle 6 Stationen (inkl. 3 & 4) stets frei sichtbar bleiben!
    const centerRoot = new THREE.Group();
    centerRoot.position.set(0, PEDESTAL_Y + 0.024, 0.42);
    stage.root.add(centerRoot);

    // Flacher dunkler Drehteller im Zentrum
    const turntableGeom = track(new THREE.CylinderGeometry(0.55, 0.58, 0.04, 48));
    const turntableMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x333940,
        roughness: 0.58,
        metalness: 0.14
      })
    );
    const turntable = new THREE.Mesh(turntableGeom, turntableMat);
    turntable.receiveShadow = true;
    turntable.castShadow = true;
    centerRoot.add(turntable);

    const turntableRingGeom = track(new THREE.TorusGeometry(0.562, 0.011, 12, 56));
    const turntableRingMat = track(
      new THREE.MeshStandardMaterial({
        color: COLORS.copper,
        roughness: 0.32,
        metalness: 0.58
      })
    );
    const turntableRing = new THREE.Mesh(turntableRingGeom, turntableRingMat);
    turntableRing.rotation.x = Math.PI * 0.5;
    turntableRing.position.y = 0.02;
    centerRoot.add(turntableRing);

    // Haupt-EXOFOL-Musterkarte (kompakt in Phase 0 nebeneinander, leicht größer in Phasen 1–5)
    const specMain = track(
      materials.createFoilSpecimen({
        variant: primaryKey,
        width: 0.45,
        height: 0.64,
        thickness: 0.036,
        bend: 0.055,
        labelOnBack: false,
        foilRepeat: [1.15, 1.55]
      })
    );
    specMain.group.position.set(-0.25, 0.35, 0);
    centerRoot.add(specMain.group);

    // Zweite rohe Musterkarte für Phase 0 („Verstehen“: 2 rohe Musterkarten nebeneinander)
    const specPair = track(
      materials.createFoilSpecimen({
        variant: partnerKey,
        width: 0.44,
        height: 0.62,
        thickness: 0.035,
        bend: 0.052,
        labelOnBack: false,
        foilRepeat: [1.15, 1.55]
      })
    );
    specPair.group.position.set(0.25, 0.34, 0);
    centerRoot.add(specPair.group);

    // Klick auf zentrales Muster schaltet zur nächsten Phase weiter
    stage.addInteractive(specMain.group, {
      id: 's05-center-specimen',
      cursor: 'pointer',
      onClick: () => {
        const cur = store.get().s05ActivePhase;
        store.setHpiPhase((cur + 1) % 6);
      },
      onHover: (isHover) => {
        specMain.setHighlight(isHover ? 'hover' : 'idle');
      }
    });

    // Phase 1 („Beobachten“): Schräglicht-Strahlen & Einfallswinkel-Indikator
    const observeRig = new THREE.Group();
    observeRig.position.set(0, 0.44, 0);
    observeRig.visible = (initialState.s05ActivePhase ?? 0) === 1;
    centerRoot.add(observeRig);

    const rayMat = track(
      new THREE.MeshBasicMaterial({
        color: 0xffd59e,
        transparent: true,
        opacity: (initialState.s05ActivePhase ?? 0) === 1 ? 0.34 : 0,
        depthWrite: false
      })
    );
    const rayGeom = track(new THREE.CylinderGeometry(0.007, 0.018, 0.74, 10));
    for (let r = -1; r <= 1; r++) {
      const ray = new THREE.Mesh(rayGeom, rayMat);
      ray.position.set(-0.44, 0.2 + r * 0.11, 0.18);
      ray.rotation.z = 1.05;
      ray.rotation.y = -0.32;
      observeRig.add(ray);
    }

    // Phase 2 („Sichtweise definieren“): Skulpturaler Signal-Kupfer-Fokusrahmen & Fokuskegel
    const focusRig = new THREE.Group();
    focusRig.position.set(0, 0.44, 0.04);
    focusRig.visible = (initialState.s05ActivePhase ?? 0) === 2;
    centerRoot.add(focusRig);

    const bracketMat = track(
      new THREE.MeshStandardMaterial({
        color: COLORS.copper,
        roughness: 0.32,
        metalness: 0.38,
        transparent: true,
        opacity: (initialState.s05ActivePhase ?? 0) === 2 ? 0.94 : 0
      })
    );
    const armHGeom = track(new RoundedBoxGeometry(0.17, 0.026, 0.026, 2, 0.005));
    const armVGeom = track(new RoundedBoxGeometry(0.026, 0.17, 0.026, 2, 0.005));
    const halfW = 0.37;
    const halfH = 0.49;
    const corners = [
      [-1, 1],
      [1, 1],
      [-1, -1],
      [1, -1]
    ];
    for (const [sx, sy] of corners) {
      const hBar = new THREE.Mesh(armHGeom, bracketMat);
      hBar.position.set(sx * (halfW - 0.075), sy * halfH, 0.09);
      const vBar = new THREE.Mesh(armVGeom, bracketMat);
      vBar.position.set(sx * halfW, sy * (halfH - 0.075), 0.09);
      focusRig.add(hBar, vBar);
    }
    const focusRingGeom = track(new THREE.TorusGeometry(0.21, 0.008, 10, 36));
    const focusRing = new THREE.Mesh(focusRingGeom, bracketMat);
    focusRing.position.z = 0.1;
    focusRig.add(focusRing);

    const focusConeGeom = track(new THREE.ConeGeometry(0.42, 0.56, 24, 1, true));
    const focusConeMat = track(
      new THREE.MeshBasicMaterial({
        color: COLORS.copper,
        transparent: true,
        opacity: (initialState.s05ActivePhase ?? 0) === 2 ? 0.14 : 0,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    const focusCone = new THREE.Mesh(focusConeGeom, focusConeMat);
    focusCone.rotation.x = Math.PI * 0.5;
    focusCone.position.z = 0.36;
    focusRig.add(focusCone);

    // Phase 3 („Ideen finden“): 3 schwebende Prototyp-Marker (Musterlasche, Kanten-Code, Vergleichskarte)
    const ideaRig = new THREE.Group();
    ideaRig.position.set(0, 0.48, 0);
    const startIsIdea = (initialState.s05ActivePhase ?? 0) === 3;
    ideaRig.scale.setScalar(startIsIdea ? 1 : 0.001);
    ideaRig.visible = startIsIdea;
    centerRoot.add(ideaRig);

    const orbitRingGeom = track(new THREE.TorusGeometry(0.58, 0.006, 10, 48));
    const orbitRingMat = track(
      new THREE.MeshStandardMaterial({
        color: COLORS.brass,
        roughness: 0.35,
        metalness: 0.6,
        transparent: true,
        opacity: 0
      })
    );
    const orbitRing = new THREE.Mesh(orbitRingGeom, orbitRingMat);
    orbitRing.rotation.x = Math.PI * 0.5 - 0.24;
    ideaRig.add(orbitRing);

    const markerCopperMat = track(
      new THREE.MeshStandardMaterial({ color: COLORS.copper, roughness: 0.34, metalness: 0.25 })
    );
    const markerIvoryMat = track(
      new THREE.MeshStandardMaterial({ color: COLORS.ivoryCard, roughness: 0.55, metalness: 0.05 })
    );
    const markerPetrolMat = track(
      new THREE.MeshStandardMaterial({ color: COLORS.petrol, roughness: 0.38, metalness: 0.22 })
    );
    const markerDarkMat = track(
      new THREE.MeshStandardMaterial({ color: 0x2f353b, roughness: 0.65, metalness: 0.08 })
    );

    const ideaMarkers = [];
    const markerOrbit = new THREE.Group();
    ideaRig.add(markerOrbit);

    // Marker 1: Mini-Musterlasche
    const mTab = new THREE.Group();
    const mTabBody = new THREE.Mesh(track(new RoundedBoxGeometry(0.19, 0.13, 0.03, 2, 0.005)), markerIvoryMat);
    const mTabCap = new THREE.Mesh(track(new RoundedBoxGeometry(0.19, 0.04, 0.034, 2, 0.005)), markerCopperMat);
    mTabCap.position.y = 0.046;
    mTab.add(mTabBody, mTabCap);
    markerOrbit.add(mTab);
    ideaMarkers.push(mTab);

    // Marker 2: Mini-Kanten-Code
    const mEdge = new THREE.Group();
    const mEdgeBar = new THREE.Mesh(track(new RoundedBoxGeometry(0.056, 0.22, 0.044, 2, 0.007)), markerCopperMat);
    mEdge.add(mEdgeBar);
    const notchG = track(new RoundedBoxGeometry(0.036, 0.03, 0.05, 2, 0.004));
    for (let k = 0; k < 3; k++) {
      const n = new THREE.Mesh(notchG, markerIvoryMat);
      n.position.set(0.03, 0.06 - k * 0.06, 0);
      mEdge.add(n);
    }
    markerOrbit.add(mEdge);
    ideaMarkers.push(mEdge);

    // Marker 3: Mini-Vergleichskarte
    const mComp = new THREE.Group();
    const mCompBase = new THREE.Mesh(track(new RoundedBoxGeometry(0.21, 0.125, 0.03, 2, 0.005)), markerIvoryMat);
    const mCompSwatch = new THREE.Mesh(track(new RoundedBoxGeometry(0.09, 0.09, 0.036, 2, 0.004)), markerDarkMat);
    mCompSwatch.position.x = -0.045;
    const mCompRule = new THREE.Mesh(track(new THREE.BoxGeometry(0.014, 0.105, 0.038)), markerPetrolMat);
    mComp.add(mCompBase, mCompSwatch, mCompRule);
    markerOrbit.add(mComp);
    ideaMarkers.push(mComp);

    // Phase 5 („Testen“): Petrol-Prüfring (Brücke zu S06/S07 & Profil 11)
    const testRig = new THREE.Group();
    testRig.position.set(0, 0.036, 0);
    testRig.visible = (initialState.s05ActivePhase ?? 0) === 5;
    centerRoot.add(testRig);

    const testRingGeom = track(new THREE.RingGeometry(0.61, 0.68, 48));
    const testRingMat = track(
      new THREE.MeshBasicMaterial({
        color: COLORS.petrol,
        transparent: true,
        opacity: (initialState.s05ActivePhase ?? 0) === 5 ? 0.76 : 0,
        side: THREE.DoubleSide
      })
    );
    const testRing = new THREE.Mesh(testRingGeom, testRingMat);
    testRing.rotation.x = -Math.PI * 0.5;
    testRig.add(testRing);

    // Startzustand von specPair/specMain ohne Frame-0-Pop initialisieren
    const startPhase = initialState.s05ActivePhase ?? 0;
    specPair.group.scale.setScalar(startPhase === 0 ? 1 : 0.001);
    specPair.group.visible = startPhase === 0;
    specMain.group.position.set(startPhase === 0 ? -0.25 : 0, startPhase === 0 ? 0.35 : 0.44, 0);
    specMain.group.scale.setScalar(startPhase === 0 ? 1 : 1.18);

    // Zustandsvariablen für fließende Transformationen
    let currentBadgeActive = false;
    let currentBackRevealed = false;
    let badgeDockProgress = 1;
    let pendingDockAnim = false;
    let prevPhaseSeen = startPhase;

    function syncBadgeForPhase(phase) {
      const shouldShowBadge = phase >= 4;
      if (shouldShowBadge !== currentBadgeActive) {
        specMain.setPrototypeBadge(shouldShowBadge ? 'tactile-tab' : null);
        currentBadgeActive = shouldShowBadge;
        if (shouldShowBadge && pendingDockAnim) {
          badgeDockProgress = store.get().reducedMotion ? 1 : 0;
        } else {
          badgeDockProgress = 1;
        }
        pendingDockAnim = false;
      }
      const shouldRevealBack = phase === 5;
      if (shouldRevealBack !== currentBackRevealed) {
        specMain.setBackRevealed(shouldRevealBack);
        currentBackRevealed = shouldRevealBack;
      }
    }

    syncBadgeForPhase(prevPhaseSeen);

    // Reagiere auf Phasenwechsel & Rücksprünge aus dem zentralen Store
    const unsubStore = store.subscribe((state, keys) => {
      if (!keys.includes('s05ActivePhase')) return;
      const nextPhase = state.s05ActivePhase;
      const fromPhase = prevPhaseSeen;
      prevPhaseSeen = nextPhase;

      if (fromPhase !== 4 && nextPhase === 4) {
        pendingDockAnim = true;
      }

      if (nextPhase < fromPhase) {
        // Echter Rücksprung: passenden 3D-Bogen aufleuchten lassen + Lichtimpuls starten!
        const matchedArch = backArches.find((a) => a.from === fromPhase && a.to === nextPhase);
        if (matchedArch) {
          matchedArch.glow = 1.0;
          matchedArch.used = true;
          launchPulse(matchedArch.curve, nextPhase, true);
        } else {
          const dynCurve = rebuildCustomArch(fromPhase, nextPhase);
          launchPulse(dynCurve, nextPhase, true);
        }
      } else if (nextPhase > fromPhase) {
        // Vorwärts-Impuls entlang des direkten Segments
        const seg = forwardSegments[nextPhase - 1];
        if (seg && nextPhase - fromPhase === 1) {
          launchPulse(seg.curve, nextPhase, false);
        }
      }
    });

    // Per-Frame-Animation (respektiert reducedMotion!)
    const targetTurntableColor = new THREE.Color();
    const tmpPos = new THREE.Vector3();

    stage.onFrame((elapsed, dt, { reducedMotion, state }) => {
      const activePhase = state.s05ActivePhase ?? 0;
      const visited = state.s05Visited || [0];
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.5);
      const kSlow = reducedMotion ? 1 : 1 - Math.exp(-dt * 4.5);

      syncBadgeForPhase(activePhase);

      // A) 6 Stationen aktualisieren
      for (const st of stations) {
        const isActive = st.index === activePhase;
        const isVisited = visited.includes(st.index);
        const isHovered = st.index === hoveredPhase;

        if (st.isInno) {
          st.targetColor.copy(isActive ? COLOR_ACTIVE_INNO : isVisited ? COLOR_VISITED_INNO : COLOR_IDLE_INNO);
          st.targetEmissive.copy(isActive ? COLOR_EMISSIVE_INNO : COLOR_EMISSIVE_OFF);
        } else {
          st.targetColor.copy(isActive ? COLOR_ACTIVE_DT : isVisited ? COLOR_VISITED_DT : COLOR_IDLE_DT);
          st.targetEmissive.copy(isActive ? COLOR_EMISSIVE_DT : COLOR_EMISSIVE_OFF);
        }

        st.node.bodyMat.color.lerp(st.targetColor, k);
        st.node.bodyMat.emissive.lerp(st.targetEmissive, k);

        const bob = isActive && !reducedMotion ? Math.sin(elapsed * 2.4) * 0.016 : 0;
        const targetY = st.basePos.y + (isActive ? 0.11 : isHovered ? 0.045 : 0) + bob;
        const targetScale = isActive ? 1.09 : isHovered ? 1.04 : 1.0;

        st.currentY += (targetY - st.currentY) * k;
        st.currentScale += (targetScale - st.currentScale) * k;
        st.node.group.position.y = st.currentY;
        st.node.group.scale.setScalar(st.currentScale);

        const targetHaloOpacity = isActive ? 0.78 : isHovered ? 0.42 : isVisited ? 0.18 : 0.0;
        st.haloMat.opacity += (targetHaloOpacity - st.haloMat.opacity) * k;
        const haloPulse = isActive && !reducedMotion ? 1 + Math.sin(elapsed * 3.0) * 0.05 : 1;
        st.halo.scale.setScalar(haloPulse);

        // Ankunfts-Welle nach Rücksprung
        if (st.rippleAge < 1.0) {
          st.rippleAge = reducedMotion ? 1.0 : st.rippleAge + dt * 1.45;
          const p = Math.min(1, st.rippleAge);
          st.ripple.scale.setScalar(1 + p * 0.95);
          st.rippleMat.opacity = (1 - p) * 0.75;
        } else {
          st.rippleMat.opacity = 0;
        }
      }

      // B) Vorwärts-Segmente
      for (const seg of forwardSegments) {
        const traversed = seg.index < activePhase;
        const targetOp = traversed ? 0.88 : 0.34;
        seg.mat.opacity += (targetOp - seg.mat.opacity) * k;
        seg.coneMat.opacity += ((traversed ? 0.92 : 0.45) - seg.coneMat.opacity) * k;
      }

      // C) 3 Rücksprung-Bögen (leuchten bei Auslösung in Signal-Kupfer auf)
      for (const arch of backArches) {
        const isContextual =
          (activePhase === 5 && (arch.from === 5 && (arch.to === 1 || arch.to === 3))) ||
          (activePhase === 4 && arch.from === 4 && arch.to === 2);
        const floorGlow = arch.used ? 0.24 : isContextual ? 0.18 : 0;
        if (arch.glow > floorGlow) {
          arch.glow = Math.max(floorGlow, arch.glow - dt * 0.45);
        } else {
          arch.glow += (floorGlow - arch.glow) * kSlow;
        }
        arch.mat.opacity = 0.34 + arch.glow * 0.66;
        arch.mat.emissiveIntensity = 0.05 + arch.glow * 1.1;
        arch.coneMat.opacity = 0.48 + arch.glow * 0.52;
        arch.coneMat.emissiveIntensity = 0.1 + arch.glow * 1.0;
      }

      if (customArchGlow > 0.005) {
        customArchGlow = Math.max(0, customArchGlow - dt * 0.52);
        customArchMat.opacity = customArchGlow * 0.92;
      } else {
        customArchMat.opacity = 0;
      }

      // D) Gleitender Lichtimpuls entlang der Kurve
      if (activePulse.running && activePulse.curve) {
        activePulse.t += dt / activePulse.duration;
        if (activePulse.t >= 1) {
          activePulse.running = false;
          pulseGroup.visible = false;
          pulseTrail.visible = false;
          if (stations[activePulse.toIndex] && activePulse.isBack) {
            stations[activePulse.toIndex].rippleAge = 0;
          }
        } else {
          const eased = 1 - Math.pow(1 - activePulse.t, 2.2);
          activePulse.curve.getPointAt(eased, tmpPos);
          pulseGroup.position.copy(tmpPos);
          const s = 0.85 + Math.sin(activePulse.t * Math.PI) * 0.45;
          pulseGroup.scale.setScalar(s);

          if (activePulse.isBack) {
            const trailT = Math.max(0, eased - 0.07);
            activePulse.curve.getPointAt(trailT, tmpPos);
            pulseTrail.position.copy(tmpPos);
          }
        }
      }

      // E) Zentraler Drehteller & EXOFOL-Musterstück (6 Phasen-Transformationen!)
      targetTurntableColor.setHex(activePhase === 5 ? COLORS.petrol : COLORS.copper);
      turntableRingMat.color.lerp(targetTurntableColor, k);

      // Zielwerte für specMain je nach aktiver HPI-Phase (alle 6 Podeste stets frei sichtbar!)
      let mainX = 0;
      let mainY = 0.44;
      let mainZ = 0;
      let mainRotX = -0.05;
      let mainRotY = 0.06;
      let mainRotZ = 0;
      let mainScaleTarget = 1.18;
      let pairScaleTarget = 0.001;

      if (activePhase === 0) {
        // Phase 0 (Verstehen): 2 kompakte rohe Musterkarten nebeneinander — Podeste 3 & 4 komplett frei!
        mainX = -0.25;
        mainY = 0.35;
        mainRotY = 0.14;
        mainRotX = -0.06;
        mainScaleTarget = 1.0;
        pairScaleTarget = 1.0;
      } else if (activePhase === 1) {
        // Phase 1 (Beobachten): Musterkarte dreht sich ins schräge Licht
        mainX = 0.04;
        mainY = 0.44;
        mainRotY = -0.66 + (reducedMotion ? 0 : Math.sin(elapsed * 1.15) * 0.1);
        mainRotX = -0.2;
        mainRotZ = 0.08;
      } else if (activePhase === 2) {
        // Phase 2 (Sichtweise): Fokuskegel/Rahmen markiert das Muster
        mainX = 0;
        mainY = 0.45;
        mainRotY = 0.04;
        mainRotX = -0.04;
      } else if (activePhase === 3) {
        // Phase 3 (Ideen finden): 3 kleine Prototyp-Marker schweben um das Muster
        mainX = 0;
        mainY = 0.47 + (reducedMotion ? 0 : Math.sin(elapsed * 1.9) * 0.02);
        mainRotY = -0.1 + (reducedMotion ? 0 : Math.sin(elapsed * 0.9) * 0.08);
        mainRotX = -0.05;
      } else if (activePhase === 4) {
        // Phase 4 (Prototypen entwickeln): ablösbare Musterlasche dockt an
        mainX = -0.05;
        mainY = 0.45;
        mainZ = 0.04;
        mainRotY = -0.22;
        mainRotX = -0.06;
      } else if (activePhase === 5) {
        // Phase 5 (Testen): Prüfposition (Brücke zu S06/S07 & Profil 11)
        mainX = 0;
        mainY = 0.47 + (reducedMotion ? 0 : Math.sin(elapsed * 1.6) * 0.016);
        mainZ = 0.06;
        mainRotY = 0.44 + (reducedMotion ? 0 : Math.sin(elapsed * 1.1) * 0.14);
        mainRotX = -0.14;
      }

      const nextMainScale = specMain.group.scale.x + (mainScaleTarget - specMain.group.scale.x) * k;
      specMain.group.scale.setScalar(nextMainScale);
      specMain.group.position.x += (mainX - specMain.group.position.x) * k;
      specMain.group.position.y += (mainY - specMain.group.position.y) * k;
      specMain.group.position.z += (mainZ - specMain.group.position.z) * k;
      specMain.group.rotation.x += (mainRotX - specMain.group.rotation.x) * k;
      specMain.group.rotation.y += (mainRotY - specMain.group.rotation.y) * k;
      specMain.group.rotation.z += (mainRotZ - specMain.group.rotation.z) * k;

      // Zweite Musterkarte (nur in Phase 0 sichtbar)
      const nextPairScale = specPair.group.scale.x + (pairScaleTarget - specPair.group.scale.x) * k;
      specPair.group.scale.setScalar(Math.max(0.001, nextPairScale));
      specPair.group.visible = nextPairScale > 0.03;
      specPair.group.position.x += (0.25 - specPair.group.position.x) * k;
      specPair.group.position.y += (0.34 - specPair.group.position.y) * k;
      specPair.group.rotation.y += (-0.14 - specPair.group.rotation.y) * k;
      specPair.group.rotation.x += (-0.06 - specPair.group.rotation.x) * k;

      // Phase 1: Schräglicht-Strahlen
      const obsTarget = activePhase === 1 ? 0.34 : 0;
      rayMat.opacity += (obsTarget - rayMat.opacity) * k;
      observeRig.visible = rayMat.opacity > 0.01;

      // Phase 2: Fokusrahmen & Kegel
      const focusTarget = activePhase === 2 ? 1 : 0;
      bracketMat.opacity += (focusTarget * 0.94 - bracketMat.opacity) * k;
      focusConeMat.opacity += (focusTarget * 0.14 - focusConeMat.opacity) * k;
      const focusScale = 0.86 + (bracketMat.opacity / 0.94) * 0.14;
      focusRig.scale.setScalar(focusScale);
      focusRig.visible = bracketMat.opacity > 0.015;

      // Phase 3: 3 schwebende Prototyp-Marker
      const ideaTarget = activePhase === 3 ? 1 : 0.001;
      const nextIdeaScale = ideaRig.scale.x + (ideaTarget - ideaRig.scale.x) * k;
      ideaRig.scale.setScalar(Math.max(0.001, nextIdeaScale));
      orbitRingMat.opacity += ((activePhase === 3 ? 0.48 : 0) - orbitRingMat.opacity) * k;
      ideaRig.visible = nextIdeaScale > 0.03;
      if (ideaRig.visible) {
        const baseAngle = reducedMotion ? 0.35 : elapsed * 0.72;
        for (let m = 0; m < ideaMarkers.length; m++) {
          const ang = baseAngle + (m * Math.PI * 2) / 3;
          ideaMarkers[m].position.set(
            Math.cos(ang) * 0.58,
            Math.sin(ang * 1.5) * 0.11 + (m === 1 ? 0.05 : -0.02),
            Math.sin(ang) * 0.4
          );
          ideaMarkers[m].rotation.y = -ang + Math.PI * 0.5;
        }
      }

      // Phase 4: Andock-Animation der ablösbaren Musterlasche
      if (currentBadgeActive) {
        const badgeObj = specMain.group.getObjectByName('prototype-badge');
        if (badgeObj) {
          if (badgeDockProgress < 1) {
            badgeDockProgress = Math.min(1, badgeDockProgress + dt * 2.1);
          }
          const easeOut = 1 - Math.pow(1 - badgeDockProgress, 3);
          const inv = 1 - easeOut;
          badgeObj.position.set(inv * 0.42, inv * 0.24, inv * 0.24);
          badgeObj.rotation.z = inv * -0.26;
        }
      }

      // Phase 5: Petrol-Prüfring
      const testTarget = activePhase === 5 ? 0.76 : 0;
      testRingMat.opacity += (testTarget - testRingMat.opacity) * k;
      testRig.visible = testRingMat.opacity > 0.01;
      if (testRig.visible) {
        const s = 1 + (reducedMotion ? 0 : Math.sin(elapsed * 2.6) * 0.035);
        testRing.scale.setScalar(s);
      }
    });

    return () => {
      unsubStore();
      if (customArchGeom) {
        customArchGeom.dispose();
        customArchGeom = null;
      }
    };
  },

  /**
   * Minimalistische Bühnen-UI: Kicker, Titel, kompakte Skill-Chips (10 → 11),
   * sowie unten die 6 Phasen-Pills, kontextabhängiger Rücksprung-Button,
   * Rücksprung-Zähler und einzeilige Fall-Übersetzung.
   */
  mountUI(overlay, ctx) {
    const { el, store, createSkillChip } = ctx;
    injectScopedStyle(overlay, S05_OVERLAY_CSS);

    // Kopfbereich (oben links)
    const chipDt = createSkillChip('dt', true);
    const chipInno = createSkillChip('inno', true);
    const head = el(
      'header',
      { class: 'slide-head' },
      el('p', { class: 'slide-kicker' }, 'HPI d-school · Iterativ'),
      el('h1', { class: 'slide-title' }, 'Sechs Phasen – und zurück.'),
      el(
        'div',
        { class: 'skill-row' },
        chipDt,
        el('span', { class: 's05-skill-arrow', 'aria-hidden': 'true' }, '→'),
        chipInno
      )
    );

    // Unteres Dock: einzeilige Fall-Übersetzung + Rücksprung-Button + Zähler + 6 Phasen-Pills
    const caseDotEl = el('span', { class: 's05-case-dot', 'aria-hidden': 'true' });
    const caseTextEl = el('span', { class: 's05-case-text' }, PHASE_META[0].caseCue);
    const caseCueEl = el('div', { class: 's05-case-cue', 'aria-live': 'polite' }, caseDotEl, caseTextEl);

    const jumpBtn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--sm s05-jump-btn',
        id: 's05-backjump-btn',
        onClick: () => {
          const action = getBackJumpAction(store.get());
          action.run(store);
        }
      },
      '↩ Neu iterieren'
    );

    const jumpCounterEl = el(
      'span',
      { class: 's05-jump-counter', id: 's05-jump-counter', 'aria-live': 'polite' },
      'Iteration testen'
    );

    const metaRow = el('div', { class: 's05-meta-row' }, caseCueEl, jumpBtn, jumpCounterEl);

    // 6 anklickbare Phasen-Pills (exakt an HPI_PHASES gebunden)
    const phaseButtons = HPI_PHASES.map((phase, idx) => {
      const meta = PHASE_META[idx];
      return el(
        'button',
        {
          type: 'button',
          class: ['pill-control', 'pill-control--sm', 's05-phase-pill', idx === 5 ? 'pill-control--inno' : ''],
          dataset: { phase: String(idx) },
          title: `Phase ${idx + 1}: ${phase.name} — ${phase.shortCue}`,
          'aria-label': `Phase ${idx + 1}: ${phase.name}`,
          onClick: () => store.setHpiPhase(idx)
        },
        el('span', { class: 's05-step-num', 'aria-hidden': 'true' }, String(idx + 1)),
        meta.pillLabel
      );
    });

    const phaseStrip = el(
      'div',
      {
        class: 'choice-strip s05-phase-strip',
        role: 'group',
        'aria-label': 'Sechs HPI Design-Thinking-Phasen'
      },
      phaseButtons
    );

    const dock = el('div', { class: 'slide-dock' }, metaRow, phaseStrip);
    overlay.appendChild(head);
    overlay.appendChild(dock);

    function syncUI(state) {
      const active = state.s05ActivePhase ?? 0;
      const visited = state.s05Visited || [0];
      const jumps = state.s05BackJumps || 0;
      const meta = PHASE_META[active] || PHASE_META[0];
      const isTestPhase = active === 5;

      // Skill-Chip Fokus (Profil 10 in Phasen 1–5, Brücke zu Profil 11 in Phase 6 „Testen“)
      chipDt.classList.toggle('is-emphasized', !isTestPhase);
      chipDt.classList.toggle('is-secondary', isTestPhase);
      chipInno.classList.toggle('is-emphasized', isTestPhase);
      chipInno.classList.toggle('is-secondary', !isTestPhase);

      // Phasen-Pills
      phaseButtons.forEach((btn, idx) => {
        const isActive = idx === active;
        const isVisited = visited.includes(idx);
        btn.classList.toggle('is-active', isActive);
        btn.classList.toggle('is-visited', isVisited);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });

      // Einzeilige Fall-Übersetzung
      caseDotEl.dataset.tone = isTestPhase ? 'inno' : 'dt';
      caseTextEl.textContent = meta.caseCue;

      // Kontextabhängiger Rücksprung-Button & Zähler
      const action = getBackJumpAction(state);
      jumpBtn.textContent = action.label;
      jumpBtn.title = action.title;

      jumpCounterEl.textContent = jumps > 0 ? `Rücksprünge: ${jumps}` : 'Iteration testen';
      jumpCounterEl.classList.toggle('has-jumps', jumps > 0);
    }

    syncUI(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('s05ActivePhase') ||
        keys.includes('s05Visited') ||
        keys.includes('s05BackJumps')
      ) {
        syncUI(state);
      }
    });

    return () => unsub();
  },

  /**
   * Hochwertiges interaktives 2D-SVG-Fallback (?fallback=2d / ohne WebGL):
   * Zeigt dieselbe 6-Phasen-Schleife mit 3 gebogenen Rücksprung-Pfeilen,
   * klickbaren Stationen und dem sich live wandelnden EXOFOL-Muster in der Mitte.
   */
  renderFallback2D(container, ctx) {
    const { store } = ctx;
    const SVG_NS = 'http://www.w3.org/2000/svg';

    injectScopedStyle(container, S05_FALLBACK_CSS);

    const svgEl = (tag, attrs = {}, ...children) => {
      const node = document.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) {
        if (v !== undefined && v !== null) node.setAttribute(k, String(v));
      }
      for (const child of children.flat()) {
        if (child === undefined || child === null) continue;
        if (typeof child === 'string' || typeof child === 'number') {
          node.appendChild(document.createTextNode(String(child)));
        } else {
          node.appendChild(child);
        }
      }
      return node;
    };

    const pts = [
      { x: 118, y: 318, labelY: 368 }, // 1 Verstehen
      { x: 202, y: 192, labelY: 242 }, // 2 Beobachten
      { x: 368, y: 128, labelY: 178 }, // 3 Sichtweise definieren
      { x: 552, y: 128, labelY: 178 }, // 4 Ideen finden
      { x: 718, y: 192, labelY: 242 }, // 5 Prototypen entwickeln
      { x: 802, y: 318, labelY: 368 } // 6 Testen
    ];

    const defs = svgEl(
      'defs',
      {},
      svgEl(
        'marker',
        { id: 's05-arrow-copper', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '7', markerHeight: '7', orient: 'auto-start-reverse' },
        svgEl('path', { d: 'M 0 1.2 L 9 5 L 0 8.8 z', fill: '#d64527' })
      ),
      svgEl(
        'marker',
        { id: 's05-arrow-soft', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6.5', markerHeight: '6.5', orient: 'auto-start-reverse' },
        svgEl('path', { d: 'M 0 1.4 L 8.5 5 L 0 8.6 z', fill: '#b87662' })
      ),
      svgEl(
        'marker',
        { id: 's05-arrow-fwd', viewBox: '0 0 10 10', refX: '8', refY: '5', markerWidth: '6', markerHeight: '6', orient: 'auto' },
        svgEl('path', { d: 'M 1 1.8 L 8.5 5 L 1 8.2 z', fill: '#9f8a68' })
      ),
      svgEl(
        'linearGradient',
        { id: 's05-foil-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#3e464e' }),
        svgEl('stop', { offset: '50%', 'stop-color': '#2c3238' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#1f2429' })
      )
    );

    // Kalkstein-Podest im Hintergrund
    const plinth = svgEl('rect', {
      x: 42,
      y: 88,
      width: 836,
      height: 306,
      rx: 26,
      fill: '#eae4d9',
      stroke: 'rgba(26, 30, 36, 0.12)',
      'stroke-width': 1.5
    });

    const divider = svgEl('line', {
      x1: 460,
      y1: 104,
      x2: 460,
      y2: 378,
      stroke: 'rgba(184, 155, 114, 0.45)',
      'stroke-width': 1.5,
      'stroke-dasharray': '4 5'
    });

    // Vorwärts-Pfade (1→6), sauber am Kreisrand ankommend
    const fwdPaths = [];
    for (let i = 0; i < 5; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5 - 12;
      const dx1 = mx - a.x;
      const dy1 = my - a.y;
      const len1 = Math.hypot(dx1, dy1) || 1;
      const sx = a.x + (dx1 / len1) * 28;
      const sy = a.y + (dy1 / len1) * 28;
      const dx2 = b.x - mx;
      const dy2 = b.y - my;
      const len2 = Math.hypot(dx2, dy2) || 1;
      const ex = b.x - (dx2 / len2) * 30;
      const ey = b.y - (dy2 / len2) * 30;
      const p = svgEl('path', {
        class: 's05-svg-fwd',
        d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
        fill: 'none',
        stroke: i === 4 ? '#145c6b' : '#b59d78',
        'stroke-width': 2.4,
        'marker-end': 'url(#s05-arrow-fwd)'
      });
      fwdPaths.push(p);
    }

    // 3 Rücksprung-Bögen (6→2, 6→4, 5→3)
    const archDefs = [
      { from: 5, to: 1, d: 'M 790 292 C 740 16, 286 16, 214 166' },
      { from: 5, to: 3, d: 'M 794 292 C 760 122, 650 86, 574 114' },
      { from: 4, to: 2, d: 'M 698 172 C 620 56, 466 56, 388 108' }
    ];
    const archEls = archDefs.map((item) => {
      const path = svgEl('path', {
        class: 's05-svg-arch',
        d: item.d,
        fill: 'none',
        stroke: '#c47a66',
        'stroke-width': 2.2,
        'stroke-dasharray': '7 5',
        'marker-end': 'url(#s05-arrow-soft)',
        opacity: '0.58'
      });
      return { ...item, path };
    });

    // Zentrales EXOFOL-Artefakt (spiegelt alle 6 Phasen in 2D)
    const centerTurntable = svgEl('ellipse', {
      cx: 460,
      cy: 306,
      rx: 92,
      ry: 28,
      fill: '#30363d',
      stroke: '#d64527',
      'stroke-width': 2.5
    });

    const centerArtifactGroup = svgEl('g', { id: 's05-svg-artifact' });

    // 6 interaktive Stationen
    const nodeEls = HPI_PHASES.map((phase, idx) => {
      const p = pts[idx];
      const isInno = idx === 5;
      const ring = svgEl('circle', {
        class: 's05-svg-ring',
        cx: p.x,
        cy: p.y,
        r: 31,
        fill: 'none',
        stroke: isInno ? '#145c6b' : '#d64527',
        'stroke-width': 2,
        opacity: '0'
      });
      const disc = svgEl('circle', {
        cx: p.x,
        cy: p.y,
        r: 24,
        fill: isInno ? '#145c6b' : '#4a5159',
        stroke: '#f4f1eb',
        'stroke-width': 2.5
      });
      const num = svgEl(
        'text',
        {
          x: p.x,
          y: p.y + 5,
          'text-anchor': 'middle',
          fill: '#f4f1eb',
          'font-family': 'var(--font-mono)',
          'font-size': '16',
          'font-weight': '700'
        },
        String(idx + 1)
      );
      const label = svgEl(
        'text',
        {
          x: p.x,
          y: p.labelY,
          'text-anchor': 'middle',
          fill: '#1a1e24',
          'font-family': 'var(--font-sans)',
          'font-size': '13.5',
          'font-weight': '600'
        },
        PHASE_META[idx].pillLabel
      );

      const group = svgEl(
        'g',
        {
          class: 's05-svg-node',
          role: 'button',
          tabindex: '0',
          'aria-label': `Phase ${idx + 1}: ${phase.name}`
        },
        ring,
        disc,
        num,
        label
      );

      const activate = () => store.setHpiPhase(idx);
      group.addEventListener('click', activate);
      group.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          activate();
        }
      });
      return { idx, isInno, group, ring, disc, label };
    });

    const svg = svgEl(
      'svg',
      {
        viewBox: '0 0 920 420',
        role: 'img',
        'aria-label': 'Interaktive 6-Phasen-Schleife nach HPI d-school mit Rücksprung-Bögen und zentralem EXOFOL-Muster'
      },
      defs,
      plinth,
      divider,
      ...fwdPaths,
      ...archEls.map((a) => a.path),
      centerTurntable,
      centerArtifactGroup,
      ...nodeEls.map((n) => n.group)
    );

    const wrap = document.createElement('div');
    wrap.className = 'fallback-scene s05-fallback';
    wrap.appendChild(svg);
    container.appendChild(wrap);

    function renderCenterArtifact(activePhase) {
      centerArtifactGroup.innerHTML = '';
      centerTurntable.setAttribute('stroke', activePhase === 5 ? '#145c6b' : '#d64527');

      if (activePhase === 0) {
        // 2 rohe Musterkarten nebeneinander
        centerArtifactGroup.appendChild(
          svgEl('rect', { x: 400, y: 212, width: 54, height: 84, rx: 5, fill: 'url(#s05-foil-grad)', stroke: '#626a73', 'stroke-width': 1.5 })
        );
        centerArtifactGroup.appendChild(
          svgEl('rect', { x: 466, y: 212, width: 54, height: 84, rx: 5, fill: '#262b30', stroke: '#626a73', 'stroke-width': 1.5 })
        );
      } else if (activePhase === 1) {
        // Ins schräge Licht gedreht + Lichtstrahlen
        centerArtifactGroup.appendChild(
          svgEl('polygon', { points: '426,214 486,204 494,292 434,302', fill: 'url(#s05-foil-grad)', stroke: '#6d757e', 'stroke-width': 1.5 })
        );
        for (let r = 0; r < 3; r++) {
          centerArtifactGroup.appendChild(
            svgEl('line', {
              x1: 374,
              y1: 218 + r * 20,
              x2: 430,
              y2: 242 + r * 16,
              stroke: '#e0a96d',
              'stroke-width': 2.2,
              'stroke-linecap': 'round',
              opacity: '0.85'
            })
          );
        }
      } else if (activePhase === 2) {
        // Signal-Kupfer-Fokusrahmen um das Muster
        centerArtifactGroup.appendChild(
          svgEl('rect', { x: 432, y: 212, width: 56, height: 86, rx: 5, fill: 'url(#s05-foil-grad)', stroke: '#626a73', 'stroke-width': 1.5 })
        );
        centerArtifactGroup.appendChild(
          svgEl('rect', { x: 420, y: 200, width: 80, height: 110, rx: 8, fill: 'none', stroke: '#d64527', 'stroke-width': 3, 'stroke-dasharray': '18 10' })
        );
      } else if (activePhase === 3) {
        // 3 kleine Prototyp-Marker schweben um das Muster
        centerArtifactGroup.appendChild(
          svgEl('rect', { x: 432, y: 212, width: 56, height: 86, rx: 5, fill: 'url(#s05-foil-grad)', stroke: '#626a73', 'stroke-width': 1.5 })
        );
        centerArtifactGroup.appendChild(
          svgEl('ellipse', { cx: 460, cy: 254, rx: 78, ry: 36, fill: 'none', stroke: '#b89b72', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' })
        );
        const tokens = [
          { x: 382, y: 246, c: '#d64527' },
          { x: 460, y: 210, c: '#145c6b' },
          { x: 538, y: 258, c: '#d64527' }
        ];
        for (const t of tokens) {
          centerArtifactGroup.appendChild(svgEl('circle', { cx: t.x, cy: t.y, r: 10, fill: t.c, stroke: '#f4f1eb', 'stroke-width': 2 }));
        }
      } else if (activePhase === 4) {
        // Ablösbare Musterlasche dockt an
        centerArtifactGroup.appendChild(
          svgEl('rect', { x: 428, y: 212, width: 58, height: 86, rx: 5, fill: 'url(#s05-foil-grad)', stroke: '#626a73', 'stroke-width': 1.5 })
        );
        centerArtifactGroup.appendChild(
          svgEl('rect', { x: 468, y: 222, width: 38, height: 24, rx: 4, fill: '#faf7f2', stroke: '#d64527', 'stroke-width': 2.2 })
        );
        centerArtifactGroup.appendChild(
          svgEl('rect', { x: 468, y: 222, width: 38, height: 8, rx: 2, fill: '#d64527' })
        );
      } else {
        // Phase 5 (Testen): Prüfposition im Petrol-Ring
        centerArtifactGroup.appendChild(
          svgEl('ellipse', { cx: 460, cy: 306, rx: 108, ry: 34, fill: 'none', stroke: '#145c6b', 'stroke-width': 2.5, 'stroke-dasharray': '6 4' })
        );
        centerArtifactGroup.appendChild(
          svgEl('polygon', { points: '430,208 492,216 486,298 424,290', fill: 'url(#s05-foil-grad)', stroke: '#145c6b', 'stroke-width': 2 })
        );
        centerArtifactGroup.appendChild(
          svgEl('rect', { x: 468, y: 222, width: 36, height: 22, rx: 4, fill: '#faf7f2', stroke: '#145c6b', 'stroke-width': 2 })
        );
      }
    }

    function sync2D(state) {
      const active = state.s05ActivePhase ?? 0;
      const visited = state.s05Visited || [0];
      const lastFrom = state.s05LastFrom;
      const wasBackJump = typeof lastFrom === 'number' && active < lastFrom;

      nodeEls.forEach((n) => {
        const isActive = n.idx === active;
        const isVisited = visited.includes(n.idx);
        n.ring.setAttribute('opacity', isActive ? '1' : '0');
        const fill = n.isInno
          ? isActive
            ? '#145c6b'
            : isVisited
              ? '#346874'
              : '#4a5860'
          : isActive
            ? '#d64527'
            : isVisited
              ? '#9a5443'
              : '#4a5159';
        n.disc.setAttribute('fill', fill);
        n.label.setAttribute('font-weight', isActive ? '700' : '600');
        n.label.setAttribute('fill', isActive ? (n.isInno ? '#145c6b' : '#d64527') : '#1a1e24');
      });

      fwdPaths.forEach((p, idx) => {
        p.setAttribute('opacity', idx < active ? '0.92' : '0.35');
      });

      archEls.forEach((a) => {
        const isHit = wasBackJump && a.from === lastFrom && a.to === active;
        a.path.setAttribute('stroke', isHit ? '#d64527' : '#b87662');
        a.path.setAttribute('stroke-width', isHit ? '3.6' : '2.1');
        a.path.setAttribute('stroke-dasharray', isHit ? 'none' : '7 5');
        a.path.setAttribute('opacity', isHit ? '1' : '0.52');
        a.path.setAttribute('marker-end', isHit ? 'url(#s05-arrow-copper)' : 'url(#s05-arrow-soft)');
      });

      renderCenterArtifact(active);
    }

    sync2D(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('s05ActivePhase') ||
        keys.includes('s05Visited') ||
        keys.includes('s05LastFrom')
      ) {
        sync2D(state);
      }
    });

    return () => unsub();
  },

  /**
   * Vollständige Moderationsnotizen (per Taste N einblendbar — niemals auf der Bühne sichtbar).
   */
  notes: {
    epistemicNote:
      'Didaktisches Modell: Offizieller 6-Phasen-Prozess der HPI d-school, exemplarisch auf unseren fiktiven Übungsfall „Welches Grau war’s?“ übertragen.',
    keyMessage:
      'Design Thinking ist keine Einbahnstraße: Bewusste Rücksprünge zwischen Problem- und Lösungsraum schärfen Lösung und Problemverständnis – und Phase 6 („Testen“) schlägt die Brücke zur Experimentierbereitschaft von Profil 11.',
    spokenPrompt: [
      '„Nach der HPI d-school arbeiten interdisziplinäre Teams in sechs iterativen Phasen: Verstehen, Beobachten, Sichtweise definieren, Ideen finden, Prototypen entwickeln und Testen.“',
      '„Entscheidend ist der HPI-Dreiklang aus Mindset (Denkhaltung), Prozess und Raum – und die drei sichtbaren Rücksprung-Bögen über unserem Tisch: Wer im Test merkt, dass Licht oder Beratungssituation anders laufen als gedacht, scheitert nicht, sondern springt gezielt zurück.“',
      '„Schauen Sie auf Station 6 in Petrol: Genau beim Testen entsteht die Brücke von Profil 10 (Design-Thinking-Kompetenz: Problem verstehen, Prototyp testen) zu Profil 11 (Innovationskompetenz: Experimentierbereitschaft und Fail Forward).“'
    ],
    interactionCue:
      'Entweder direkt auf einzelne 3D-Stationen (1–6) oder die Phasen-Pills klicken, damit das EXOFOL-Muster in der Mitte live die sechs Schritte durchläuft (2 rohe Karten → Schräglicht → Fokusrahmen → 3 Ideen-Marker → Musterlasche dockt an → Prüfposition). Anschließend in Phase 6 oder 5 den Rücksprung-Button auslösen, damit der kupferfarbene 3D-Bogen sichtbar aufleuchtet und der Lichtimpuls zurückwandert.',
    resolution:
      'Rücksprünge sind kein Umweg und kein Fehler, sondern der Kern lernender Produkt- und Serviceentwicklung: Erst durch frühe, günstige Korrekturen im Test wird aus einer Annahme ein belastbarer Prototyp.',
    timingAndHandoff:
      'Flexibler Richtwert: ca. 1–2 Min. (im Kompakt-Pitch 3 Stationen + 1 Rücksprung live zeigen). Natürlicher Übergabepunkt von Block 2 (Verstehen) zu Block 3 (Anwenden) an das nächste Teammitglied: „Gehen wir genau jetzt in Phase 4 und 5 – welche konkrete Kennzeichnung wollen wir am 3D-Muster bauen und testen?“',
    factVsCase:
      `Belegte Basis: Die 6 Phasen (${HPI_PHASES.map((p) => p.name).join(', ')}), der HPI-Dreiklang (${HPI_PROCESS_META.threeElements.join(' · ')}) sowie NextSkills Profil 10 und Profil 11 sind Primärquellen. Didaktisches Modell / Übungsfall: Die konkrete Übersetzung jeder Phase auf die 7016-Musterkarte und das schematische 3D-Modell sind unsere studentische Ausarbeitung – keine Beschreibung realer RENOLIT-Prozesse.`,
    sourceIds: ['hpi-dt', 'nextskills-10', 'nextskills-11']
  }
};
