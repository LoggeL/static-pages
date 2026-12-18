/**
 * Folie S02 — Wahl im Musterstudio ("Welches Grau war's?")
 * Jury-Entscheidung zwischen zwei realen RENOLIT EXOFOL PX Anthrazitgrau-7016-Ausführungen
 * (identische Dekornummer 02.20.71.000001, Prägungen 8 083 00 vs. 8 097 00).
 */

import * as THREE from 'three';
import { getSampleByKey, RENOLIT_EXOFOL_FACTS } from '../data/verified-sources.js';

const SAMPLE_B = getSampleByKey('b'); // Anthrazitgrau 7016 Glatt   (8 083 00)
const SAMPLE_C = getSampleByKey('c'); // Anthrazitgrau 7016 Glatt 2 (8 097 00)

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

function getActiveSelection(state) {
  if (!state?.userMadeS02Choice) return null;
  if (state.selectedSampleId === 'b' || state.selectedSampleId === 'c') {
    return state.selectedSampleId;
  }
  return null;
}

export default {
  id: 's02',
  navLabel: 'Wahl im Musterstudio',
  theme: 'light',
  layout: 'top-stage-bottom-bar',
  epistemic: 'fall',
  skills: ['dt'],
  lightDrag: true,
  defaultLightPreset: 'daylight',
  camera: {
    pos: [0, 1.06, 5.55],
    target: [0, 0.04, 0],
    fov: 36
  },

  mount3D(stage, ctx) {
    const { materials, store } = ctx;
    const PEDESTAL_Y = -0.9;

    // 1. Heller Kalkstein-Mustertisch
    const pedestal = stage.track(
      materials.createStudioPedestal({
        theme: 'light',
        width: 6.6,
        depth: 3.8,
        thickness: 0.24,
        inlayLine: true
      })
    );
    pedestal.group.position.set(0, PEDESTAL_Y, 0);
    stage.root.add(pedestal.group);

    // 2. Feine architektonische Führungsschienen & Mittel-Trennlinie auf dem Kalkstein
    const trackGeom = new THREE.BoxGeometry(1.26, 0.032, 0.76);
    const trackMat = new THREE.MeshStandardMaterial({
      color: materials.STUDIO_COLORS.warmStoneMid,
      roughness: 0.84,
      metalness: 0.04
    });
    const grooveGeom = new THREE.BoxGeometry(1.18, 0.008, 0.14);
    const grooveMat = new THREE.MeshStandardMaterial({
      color: 0xbcb3a4,
      roughness: 0.9,
      metalness: 0.02
    });
    const dividerGeom = new THREE.BoxGeometry(0.01, 0.004, 1.56);
    const dividerMat = new THREE.MeshStandardMaterial({
      color: materials.STUDIO_COLORS.brass,
      roughness: 0.38,
      metalness: 0.62
    });
    stage.track(trackGeom);
    stage.track(trackMat);
    stage.track(grooveGeom);
    stage.track(grooveMat);
    stage.track(dividerGeom);
    stage.track(dividerMat);

    const divider = new THREE.Mesh(dividerGeom, dividerMat);
    divider.position.set(0, PEDESTAL_Y + 0.0025, 0.18);
    divider.receiveShadow = true;
    stage.root.add(divider);

    const buildTrackBase = (x) => {
      const g = new THREE.Group();
      const base = new THREE.Mesh(trackGeom, trackMat);
      base.position.set(x, PEDESTAL_Y + 0.016, 0.04);
      base.receiveShadow = true;
      base.castShadow = false;
      const groove = new THREE.Mesh(grooveGeom, grooveMat);
      groove.position.set(x, PEDESTAL_Y + 0.032, 0.04);
      groove.receiveShadow = true;
      g.add(base, groove);
      stage.root.add(g);
    };
    buildTrackBase(-0.84);
    buildTrackBase(0.84);

    // 3. Zwei leicht gewölbte (bend: 0.14) EXOFOL-PX-7016-Musterkarten (links 'b', rechts 'c')
    const specB = stage.track(
      materials.createFoilSpecimen({
        variant: 'b',
        width: 1.16,
        height: 1.62,
        thickness: 0.068,
        bend: 0.14,
        labelOnBack: true,
        foilRepeat: [1.35, 1.95]
      })
    );
    const specC = stage.track(
      materials.createFoilSpecimen({
        variant: 'c',
        width: 1.16,
        height: 1.62,
        thickness: 0.068,
        bend: 0.14,
        labelOnBack: true,
        foilRepeat: [1.35, 1.95]
      })
    );

    stage.root.add(specB.group, specC.group);

    // 4. Zwei flache Architektur-Tischplaketten (neutral + Signal-Kupfer bei aktiver Wahl)
    const createPlinthPair = (code, sublabel, x, rotY) => {
      const idle = stage.track(
        materials.createStudioPlinthLabel(code, sublabel, { theme: 'light', accent: false })
      );
      const active = stage.track(
        materials.createStudioPlinthLabel(code, sublabel, { theme: 'light', accent: true })
      );
      active.mesh.visible = false;

      const group = new THREE.Group();
      group.position.set(x, PEDESTAL_Y + 0.024, 0.78);
      group.rotation.set(0.1, rotY, 0);
      group.add(idle.mesh, active.mesh);
      stage.root.add(group);
      return { group, idle, active };
    };

    const plinthB = createPlinthPair('A', SAMPLE_B.embossingCode, -0.84, 0.08);
    const plinthC = createPlinthPair('B', SAMPLE_C.embossingCode, 0.84, -0.08);

    const cards = [
      {
        key: 'b',
        spec: specB,
        plinth: plinthB,
        baseX: -0.84,
        baseRotY: 0.15,
        phaseOffset: 0
      },
      {
        key: 'c',
        spec: specC,
        plinth: plinthC,
        baseX: 0.84,
        baseRotY: -0.15,
        phaseOffset: Math.PI * 0.72
      }
    ];

    const hoverSources = new Set();
    const isKeyHovered = (key) =>
      hoverSources.has(`sample-${key}`) || hoverSources.has(`plinth-${key}`);

    function syncHighlights(state = store.get()) {
      const selected = getActiveSelection(state);
      for (const card of cards) {
        const isSelected = selected === card.key;
        const hovered = isKeyHovered(card.key);
        card.spec.setHighlight(isSelected ? 'selected' : hovered ? 'hover' : 'idle');
        card.plinth.idle.mesh.visible = !isSelected;
        card.plinth.active.mesh.visible = isSelected;
      }
    }

    // 5. Direkte Raycast-Interaktion (Karten + Plaketten)
    for (const card of cards) {
      const selectThis = () => {
        store.selectSample(card.key);
      };

      const makeHover = (sourceId) => (entered) => {
        if (entered) hoverSources.add(sourceId);
        else hoverSources.delete(sourceId);
        syncHighlights(store.get());
      };

      stage.addInteractive(card.spec.group, {
        id: `sample-${card.key}`,
        cursor: 'pointer',
        onClick: selectThis,
        onHover: makeHover(`sample-${card.key}`)
      });

      stage.addInteractive(card.plinth.group, {
        id: `plinth-${card.key}`,
        cursor: 'pointer',
        onClick: selectThis,
        onHover: makeHover(`plinth-${card.key}`)
      });
    }

    function computeTargets(card, state, elapsed, reducedMotion) {
      const selected = getActiveSelection(state);
      const isSelected = selected === card.key;
      const otherSelected = selected !== null && !isSelected;
      const hovered = isKeyHovered(card.key);

      const breatheY = reducedMotion ? 0 : Math.sin(elapsed * 0.95 + card.phaseOffset) * 0.01;
      const breatheRotY = reducedMotion ? 0 : Math.cos(elapsed * 0.7 + card.phaseOffset) * 0.012;
      const lightTilt = (state.lightAzimuth || 0) * (isSelected ? 0.045 : 0.015);

      let y = 0.05 + breatheY;
      let z = 0.0;
      let rotX = -0.085;
      let rotY = card.baseRotY + breatheRotY + lightTilt;
      let scale = 1.0;
      let plinthZ = 0.78;

      if (isSelected) {
        y = 0.095 + breatheY * 0.8;
        z = 0.25;
        rotX = -0.125;
        rotY = card.baseRotY * 0.48 + breatheRotY + lightTilt;
        scale = 1.035;
        plinthZ = 0.9;
      } else if (otherSelected) {
        y = 0.025 + breatheY * 0.5;
        z = -0.16;
        rotX = -0.065;
        rotY = card.baseRotY * 1.25 + breatheRotY * 0.6;
        scale = 0.955;
        plinthZ = 0.74;
      }

      if (hovered && !isSelected) {
        y += 0.048;
        z += 0.08;
        rotX -= 0.025;
        scale += 0.016;
        plinthZ += 0.04;
      }

      return { x: card.baseX, y, z, rotX, rotY, scale, plinthZ };
    }

    // Initialzustand direkt setzen (wichtig beim Zurücknavigieren auf S02)
    const initialState = store.get();
    for (const card of cards) {
      const t = computeTargets(card, initialState, 0, true);
      card.spec.group.position.set(t.x, t.y, t.z);
      card.spec.group.rotation.set(t.rotX, t.rotY, 0);
      card.spec.group.scale.setScalar(t.scale);
      card.plinth.group.position.z = t.plinthZ;
    }
    syncHighlights(initialState);

    stage.onFrame((elapsed, dt, { reducedMotion, state }) => {
      const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 8.5);
      for (const card of cards) {
        const t = computeTargets(card, state, elapsed, reducedMotion);
        const g = card.spec.group;
        g.position.x += (t.x - g.position.x) * k;
        g.position.y += (t.y - g.position.y) * k;
        g.position.z += (t.z - g.position.z) * k;
        g.rotation.x += (t.rotX - g.rotation.x) * k;
        g.rotation.y += (t.rotY - g.rotation.y) * k;
        const nextScale = g.scale.x + (t.scale - g.scale.x) * k;
        g.scale.setScalar(nextScale);
        card.plinth.group.position.z += (t.plinthZ - card.plinth.group.position.z) * k;
      }
    });

    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('selectedSampleId') || keys.includes('userMadeS02Choice')) {
        syncHighlights(state);
      }
    });

    return () => {
      unsub();
    };
  },

  mountUI(overlay, ctx) {
    const { el, store, createLightPresetBar } = ctx;

    // Slide-spezifische Feinanpassungen streng auf data-slide="s02" gescoped
    const styleEl = el(
      'style',
      { 'aria-hidden': 'true' },
      `
      .slide-overlay[data-slide="s02"] .slide-question {
        font-size: clamp(1.38rem, 2.55vw, 2.32rem);
        font-weight: 700;
        line-height: 1.1;
        letter-spacing: -0.028em;
        color: var(--studio-ink);
      }
      .slide-overlay[data-slide="s02"] .s02-swatch {
        width: 11px;
        height: 11px;
        border-radius: 50%;
        flex-shrink: 0;
        border: 1px solid rgba(255, 255, 255, 0.35);
        box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.25);
      }
      .slide-overlay[data-slide="s02"] .s02-swatch--b {
        background: linear-gradient(125deg, #2b3137 0%, #59626c 44%, #292f35 100%);
      }
      .slide-overlay[data-slide="s02"] .s02-swatch--c {
        background: radial-gradient(circle at 38% 34%, #3c4249 0%, #2b3036 72%);
      }
      .slide-overlay[data-slide="s02"] .s02-confirm {
        display: inline-flex;
        align-items: center;
        gap: 8px;
      }
      .slide-overlay[data-slide="s02"] .s02-confirm[hidden] {
        display: none;
      }
      @media (max-width: 560px) {
        .slide-overlay[data-slide="s02"] .choice-strip {
          border-radius: 20px;
          padding: 5px;
          gap: 6px;
        }
        .slide-overlay[data-slide="s02"] .slide-dock {
          gap: 7px;
        }
      }
      `
    );
    overlay.appendChild(styleEl);

    // Oben links: Kicker + Jury-Frage (maximal klar, null Ablenkung)
    const head = el(
      'div',
      { class: 'slide-head' },
      el('p', { class: 'slide-kicker' }, '1 · Wahl im Musterstudio'),
      el('h1', { class: 'slide-question' }, 'Welche 7016-Fläche wählen Sie?')
    );

    // Unten: Auswahl-Buttons (synchron mit 3D-Klick), Bestätigung + Weiter, kompakte Licht-Leiste
    const btnB = el(
      'button',
      {
        type: 'button',
        class: 'pill-control',
        dataset: { sample: 'b' },
        'aria-pressed': 'false',
        onClick: () => store.selectSample('b')
      },
      el('span', { class: 's02-swatch s02-swatch--b', 'aria-hidden': 'true' }),
      `A · Glatt (${SAMPLE_B.embossingCode})`
    );

    const btnC = el(
      'button',
      {
        type: 'button',
        class: 'pill-control',
        dataset: { sample: 'c' },
        'aria-pressed': 'false',
        onClick: () => store.selectSample('c')
      },
      el('span', { class: 's02-swatch s02-swatch--c', 'aria-hidden': 'true' }),
      `B · Glatt 2 (${SAMPLE_C.embossingCode})`
    );

    const choiceStrip = el(
      'div',
      {
        class: 'choice-strip',
        role: 'group',
        'aria-label': '7016-Oberfläche auswählen'
      },
      btnB,
      btnC
    );

    const statusPill = el(
      'span',
      { class: 'feedback-pill feedback-pill--success', role: 'status' },
      'Gemerkt'
    );

    const nextBtn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--primary',
        onClick: () => store.goTo(2)
      },
      'Weiter →'
    );

    const confirmGroup = el('div', { class: 's02-confirm', hidden: true }, statusPill, nextBtn);

    const lightBar = createLightPresetBar(store, {
      presets: ['daylight', 'raking'],
      compact: true
    });

    const dock = el('div', { class: 'slide-dock' }, choiceStrip, confirmGroup, lightBar.element);

    overlay.appendChild(head);
    overlay.appendChild(dock);

    function syncUI(state) {
      const selected = getActiveSelection(state);
      const isB = selected === 'b';
      const isC = selected === 'c';

      btnB.classList.toggle('is-active', isB);
      btnB.setAttribute('aria-pressed', isB ? 'true' : 'false');

      btnC.classList.toggle('is-active', isC);
      btnC.setAttribute('aria-pressed', isC ? 'true' : 'false');

      confirmGroup.hidden = !selected;
    }

    syncUI(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (keys.includes('selectedSampleId') || keys.includes('userMadeS02Choice')) {
        syncUI(state);
      }
    });

    return () => {
      unsub();
      lightBar.cleanup();
    };
  },

  renderFallback2D(container, ctx) {
    const { el, store } = ctx;

    const svgStyle = svgEl(
      'style',
      null,
      `
      .s02-card-btn { cursor: pointer; outline: none; transition: transform 240ms cubic-bezier(0.22, 1, 0.36, 1), opacity 220ms ease; transform-box: fill-box; transform-origin: center; }
      .s02-card-btn:hover .s02-card-ring { stroke: #d64527; stroke-opacity: 0.72; }
      .s02-card-btn:focus-visible .s02-card-ring { stroke: #d64527; stroke-width: 3.5; stroke-opacity: 1; }
      .s02-card-btn.is-selected { transform: translateY(-10px) scale(1.03); }
      .s02-card-btn.is-receded { transform: translateY(5px) scale(0.965); opacity: 0.9; }
      `
    );

    const defs = svgEl(
      'defs',
      null,
      // Kalkstein-Tischverlauf
      svgEl(
        'linearGradient',
        { id: 's02-stone-top', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#ece6dc' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#d8d0c3' })
      ),
      svgEl(
        'linearGradient',
        { id: 's02-stone-front', x1: '0%', y1: '0%', x2: '0%', y2: '100%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#cfc6b8' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#bfb6a7' })
      ),
      // Lichtkegel im Studio
      svgEl(
        'linearGradient',
        { id: 's02-light-beam', x1: '0%', y1: '0%', x2: '100%', y2: '65%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#fff6e6', 'stop-opacity': '0.52' }),
        svgEl('stop', { offset: '55%', 'stop-color': '#fff6e6', 'stop-opacity': '0.12' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#fff6e6', 'stop-opacity': '0' })
      ),
      // Variante A ('b'): 7016 Glatt — seidenmatter Verlauf entlang leichter Wölbung
      svgEl(
        'linearGradient',
        { id: 's02-foil-b', x1: '0%', y1: '10%', x2: '100%', y2: '22%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#23282e' }),
        svgEl('stop', { offset: '34%', 'stop-color': '#353d46' }),
        svgEl('stop', { offset: '52%', 'stop-color': '#55606b' }),
        svgEl('stop', { offset: '68%', 'stop-color': '#323941' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#21262c' })
      ),
      // Variante B ('c'): 7016 Glatt 2 — feinkörnig-matt, deutlich diffuser
      svgEl(
        'linearGradient',
        { id: 's02-foil-c', x1: '0%', y1: '10%', x2: '100%', y2: '20%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#252a30' }),
        svgEl('stop', { offset: '42%', 'stop-color': '#323840' }),
        svgEl('stop', { offset: '60%', 'stop-color': '#363d45' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#23282e' })
      ),
      // Feines Mikro-Korn-Muster für Glatt 2 (8 097 00)
      svgEl(
        'pattern',
        { id: 's02-micrograin', width: '10', height: '10', patternUnits: 'userSpaceOnUse' },
        svgEl('circle', { cx: '2', cy: '2.5', r: '0.7', fill: '#ffffff', 'fill-opacity': '0.075' }),
        svgEl('circle', { cx: '7', cy: '3.5', r: '0.6', fill: '#000000', 'fill-opacity': '0.12' }),
        svgEl('circle', { cx: '4.5', cy: '7.5', r: '0.65', fill: '#ffffff', 'fill-opacity': '0.06' }),
        svgEl('circle', { cx: '8.5', cy: '8.2', r: '0.6', fill: '#000000', 'fill-opacity': '0.1' })
      ),
      // Weicher Bodenschatten
      svgEl(
        'radialGradient',
        { id: 's02-shadow', cx: '50%', cy: '50%', r: '50%' },
        svgEl('stop', { offset: '0%', 'stop-color': '#1a1e24', 'stop-opacity': '0.26' }),
        svgEl('stop', { offset: '100%', 'stop-color': '#1a1e24', 'stop-opacity': '0' })
      )
    );

    const beamPoly = svgEl('polygon', {
      points: '0,0 560,0 760,360 110,360',
      fill: 'url(#s02-light-beam)'
    });

    // Kalkstein-Podest
    const tableGroup = svgEl(
      'g',
      { class: 's02-table' },
      svgEl('polygon', {
        points: '68,356 832,356 878,434 22,434',
        fill: 'url(#s02-stone-top)',
        stroke: 'rgba(26,30,36,0.12)',
        'stroke-width': '1.2'
      }),
      svgEl('rect', {
        x: '22',
        y: '434',
        width: '856',
        height: '20',
        rx: '4',
        fill: 'url(#s02-stone-front)'
      }),
      // Messing-Einlegefuge & Mittellinie
      svgEl('line', {
        x1: '78',
        y1: '416',
        x2: '822',
        y2: '416',
        stroke: '#b89b72',
        'stroke-width': '2',
        'stroke-opacity': '0.78'
      }),
      svgEl('line', {
        x1: '450',
        y1: '362',
        x2: '450',
        y2: '412',
        stroke: '#b89b72',
        'stroke-width': '1.5',
        'stroke-opacity': '0.55'
      })
    );

    const buildCard = ({ key, letter, code, shortName, x, isSmooth }) => {
      const w = 186;
      const h = 256;
      const y = 76;

      const sheenBand = svgEl('rect', {
        x: String(x + 28),
        y: String(y + 10),
        width: isSmooth ? '54' : '96',
        height: String(h - 20),
        rx: '18',
        fill: '#ffffff',
        'fill-opacity': isSmooth ? '0.13' : '0.035'
      });

      const bar = svgEl('rect', {
        x: String(x + 28),
        y: String(y + h + 8),
        width: String(w - 56),
        height: '6',
        rx: '3',
        fill: '#d64527',
        opacity: '0'
      });

      const plinthBg = svgEl('rect', {
        x: String(x + 31),
        y: '368',
        width: '124',
        height: '38',
        rx: '6',
        fill: '#faf8f4',
        stroke: 'rgba(26,30,36,0.2)',
        'stroke-width': '1.2'
      });

      const plinthLetter = svgEl(
        'text',
        {
          x: String(x + 93),
          y: '384',
          'text-anchor': 'middle',
          fill: '#1a1e24',
          'font-family': 'SF Mono, Menlo, Consolas, monospace',
          'font-size': '14',
          'font-weight': '700'
        },
        letter
      );

      const plinthCode = svgEl(
        'text',
        {
          x: String(x + 93),
          y: '399',
          'text-anchor': 'middle',
          fill: '#505760',
          'font-family': 'SF Mono, Menlo, Consolas, monospace',
          'font-size': '11',
          'font-weight': '600'
        },
        code
      );

      const handleActivate = () => store.selectSample(key);
      const handleKeyDown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleActivate();
        }
      };

      const g = svgEl(
        'g',
        {
          class: 's02-card-btn',
          role: 'button',
          tabindex: '0',
          'aria-label': `Variante ${letter}: ${shortName}, Prägung ${code}`,
          'aria-pressed': 'false',
          onClick: handleActivate,
          onKeydown: handleKeyDown
        },
        // Kontaktschatten auf dem Sockel
        svgEl('ellipse', {
          cx: String(x + w * 0.5),
          cy: '354',
          rx: '92',
          ry: '13',
          fill: 'url(#s02-shadow)'
        }),
        // Trägerkante (leichter 3D-Versatz)
        svgEl('rect', {
          x: String(x - 4),
          y: String(y + 3),
          width: String(w + 8),
          height: String(h),
          rx: '10',
          fill: '#565c64'
        }),
        // Folienfläche
        svgEl('rect', {
          x: String(x),
          y: String(y),
          width: String(w),
          height: String(h),
          rx: '8',
          fill: isSmooth ? 'url(#s02-foil-b)' : 'url(#s02-foil-c)'
        }),
        // Mikro-Struktur bei Glatt 2
        !isSmooth
          ? svgEl('rect', {
              x: String(x),
              y: String(y),
              width: String(w),
              height: String(h),
              rx: '8',
              fill: 'url(#s02-micrograin)'
            })
          : null,
        // Dynamisches Glanzband (reagiert auf lightPreset)
        sheenBand,
        // Subtiler Fokus-/Hover-Rahmen
        svgEl('rect', {
          class: 's02-card-ring',
          x: String(x - 5),
          y: String(y - 2),
          width: String(w + 10),
          height: String(h + 6),
          rx: '11',
          fill: 'none',
          stroke: 'transparent',
          'stroke-width': '2.5',
          'stroke-opacity': '0'
        }),
        // Auswahl-Indikatorbalken (wie im 3D-Muster)
        bar,
        // Tischplakette vor dem Muster
        plinthBg,
        plinthLetter,
        plinthCode
      );

      return { key, g, sheenBand, bar, plinthBg, plinthLetter, plinthCode, baseX: x, isSmooth };
    };

    const cardB = buildCard({
      key: 'b',
      letter: 'A',
      code: SAMPLE_B.embossingCode,
      shortName: SAMPLE_B.officialNameDe,
      x: 204,
      isSmooth: true
    });

    const cardC = buildCard({
      key: 'c',
      letter: 'B',
      code: SAMPLE_C.embossingCode,
      shortName: SAMPLE_C.officialNameDe,
      x: 510,
      isSmooth: false
    });

    const svg = svgEl(
      'svg',
      {
        viewBox: '0 0 900 470',
        role: 'img',
        'aria-label': `2D-Vergleich: Variante A ${SAMPLE_B.officialNameDe} (${SAMPLE_B.embossingCode}) und Variante B ${SAMPLE_C.officialNameDe} (${SAMPLE_C.embossingCode})`
      },
      svgStyle,
      defs,
      beamPoly,
      tableGroup,
      cardB.g,
      cardC.g
    );

    const wrap = el('div', { class: 'fallback-scene' }, svg);
    container.appendChild(wrap);

    function sync2D(state) {
      const selected = getActiveSelection(state);
      const isRaking = state.lightPreset === 'raking' || (state.lightElevation ?? 0.78) < 0.42;
      const isWarm = state.lightPreset === 'warm-indoor';

      // Lichtkegel & Glanzband live an Lichtpreset koppeln
      if (isRaking) {
        beamPoly.setAttribute('points', '0,100 320,40 860,340 40,360');
        beamPoly.setAttribute('opacity', '1');
      } else if (isWarm) {
        beamPoly.setAttribute('points', '160,0 780,0 820,360 120,360');
        beamPoly.setAttribute('opacity', '0.72');
      } else {
        beamPoly.setAttribute('points', '110,0 640,0 780,360 120,360');
        beamPoly.setAttribute('opacity', '0.55');
      }

      for (const card of [cardB, cardC]) {
        const isSelected = selected === card.key;
        const isReceded = selected !== null && !isSelected;

        card.g.classList.toggle('is-selected', isSelected);
        card.g.classList.toggle('is-receded', isReceded);
        card.g.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        card.bar.setAttribute('opacity', isSelected ? '1' : '0');

        card.plinthBg.setAttribute('fill', isSelected ? '#d64527' : '#faf8f4');
        card.plinthBg.setAttribute('stroke', isSelected ? '#d64527' : 'rgba(26,30,36,0.2)');
        card.plinthLetter.setAttribute('fill', isSelected ? '#faf8f4' : '#1a1e24');
        card.plinthCode.setAttribute('fill', isSelected ? 'rgba(250,248,244,0.9)' : '#505760');

        // Glanzkontrast im Streiflicht: Glatt (8 083 00) deutlicher Seidenglanz, Glatt 2 (8 097 00) ruhig-diffus
        const sheenShift = isRaking ? 18 : 42;
        card.sheenBand.setAttribute('x', String(card.baseX + sheenShift));
        if (card.isSmooth) {
          card.sheenBand.setAttribute('fill-opacity', isRaking ? '0.24' : '0.11');
          card.sheenBand.setAttribute('width', isRaking ? '44' : '58');
        } else {
          card.sheenBand.setAttribute('fill-opacity', isRaking ? '0.065' : '0.035');
          card.sheenBand.setAttribute('width', isRaking ? '86' : '98');
        }
      }
    }

    sync2D(store.get());
    const unsub = store.subscribe((state, keys) => {
      if (
        keys.includes('selectedSampleId') ||
        keys.includes('userMadeS02Choice') ||
        keys.includes('lightPreset') ||
        keys.includes('lightAzimuth') ||
        keys.includes('lightElevation')
      ) {
        sync2D(state);
      }
    });

    return () => {
      unsub();
    };
  },

  notes: {
    epistemicNote:
      'Fiktiver Übungsfall „Welches Grau war’s?“ mit schematischem 3D-Materialmodell auf Basis realer RENOLIT-EXOFOL-PX-Musterdaten.',
    keyMessage:
      'Beide Karten tragen dieselbe 7016-Dekornummer (02.20.71.000001) und unterscheiden sich nur in der Prägung — im hellen Studio fühlt sich die Wahl noch völlig eindeutig an.',
    spokenPrompt: [
      '„Vor uns liegen zwei reale Ausführungen von RENOLIT EXOFOL PX Anthrazitgrau 7016 — identische Dekornummer 02.20.71.000001, nur unterschiedliche Prägungen: links A, 7016 Glatt (8 083 00) mit ruhigem Seidenglanz; rechts B, 7016 Glatt 2 (8 097 00), feinkörnig-matt.“',
      '„Kurzes Handzeichen im Raum: Wer nimmt für sein Projekt Variante A Glatt — und wer wählt Variante B Glatt 2?“',
      '„Wir merken uns genau Ihre Mehrheitswahl. Prägen Sie sich diesen Eindruck bitte kurz ein.“'
    ],
    interactionCue:
      '1) Einmal quer über die Bühne ziehen (oder kurz auf „Streiflicht“ und zurück auf „Tag“ klicken), damit der Seidenglanz-Verlauf von 8 083 00 gegenüber dem diffuseren 8 097 00 sichtbar wird. 2) Handzeichen der Jury abfragen („A vs. B“). 3) Mehrheitswahl direkt auf der 3D-Musterkarte oder im Dock anklicken („Gemerkt“ speichert die Wahl für S03, S06 und S07). Wichtig: Den Lichtwechsel auf S03 noch NICHT ankündigen!',
    resolution:
      'Im direkten Nebeneinander bei neutralem Tageslicht scheint die Unterscheidung mühelos — genau diese Selbstsicherheit bereitet den Aha-Moment auf Folie S03 vor und öffnet den Einstieg in Design Thinking (Profil 10: Beobachten statt annehmen).',
    timingAndHandoff:
      'Flexibler Richtwert: ca. 1–1,5 Min. (bei kurzem Gespräch im Raum ca. 2 Min.). Nahtlose Weiterführung in Block 1 oder Übergabe an S03: „Merken Sie sich genau dieses Grau — wir verlassen jetzt das helle Musterstudio.“',
    factVsCase: `Belegte Fakten: Beide Varianten stammen von der offiziellen Musterseite ${RENOLIT_EXOFOL_FACTS.productLine} (${RENOLIT_EXOFOL_FACTS.businessUnit}, ${RENOLIT_EXOFOL_FACTS.category}, kostenfreie DIN-A4-Muster) unter identischer Dekornummer ${RENOLIT_EXOFOL_FACTS.decorNumber7016}: „${SAMPLE_B.officialNameDe}“ (${SAMPLE_B.articleNumber}, Prägung ${SAMPLE_B.embossingCode}) und „${SAMPLE_C.officialNameDe}“ (${SAMPLE_C.articleNumber}, Prägung ${SAMPLE_C.embossingCode}). Offizieller RENOLIT-Hinweis: „${RENOLIT_EXOFOL_FACTS.officialDigitalDisclaimer}“ — Übungsfall & Modell: Das Beratungsszenario ist ein fiktiver Übungsfall im Modul BA3000 (keine Behauptung realer Probleme bei RENOLIT) mit schematischem 3D-Materialmodell.`,
    sourceIds: ['renolit-exofol-px', 'ba3000-s16']
  }
};
