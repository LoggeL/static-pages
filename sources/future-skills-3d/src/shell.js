/**
 * Presentation Shell for BA3000 "Welches Grau war's?" (future-skills-3d).
 * Manages 16:9 stage lifecycle, keyboard/touch/button navigation, discreet progress rail,
 * slide-over moderator notes drawer with verified primary source resolution, WebGL<->2D
 * fallback orchestration, and the window.__BA3000_DEBUG__ QA hook.
 */

import {
  normalizeSlideDefinition,
  EPISTEMIC_BADGE_MAP,
  el,
  createSkillChip,
  createLightPresetBar
} from './contract.js';
import { LIGHT_PRESETS, PROTOTYPE_CATALOG } from './state.js';
import * as materials from './engine/materials.js';

function resolveSourceEntry(sourceId, sourcesData) {
  if (!sourcesData) return null;
  if (Array.isArray(sourcesData)) {
    return sourcesData.find((s) => s.id === sourceId) || null;
  }
  if (typeof sourcesData === 'object') {
    if (sourcesData[sourceId]) return sourcesData[sourceId];
    const values = Object.values(sourcesData);
    return values.find((s) => s && s.id === sourceId) || null;
  }
  return null;
}

function countWordsInElement(rootEl) {
  if (!rootEl) return 0;
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const style = window.getComputedStyle(parent);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return NodeFilter.FILTER_REJECT;
      }
      if (parent.closest('[aria-hidden="true"], .sr-only, .notes-drawer')) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  let text = '';
  let cur;
  while ((cur = walker.nextNode())) {
    text += ' ' + cur.nodeValue;
  }
  const tokens = text
    .trim()
    .split(/\s+/)
    .filter((w) => /[A-Za-zÄÖÜäöüß0-9]/.test(w));
  return tokens.length;
}

export function createPresentationShell({ rootEl, store, createStage, stage: providedStage, rawSlides, verifiedData }) {
  const slides = rawSlides.map((s, idx) => normalizeSlideDefinition(s, idx));

  // Sync official RENOLIT EXOFOL PX surface names into the 3D material library if present
  if (verifiedData?.RENOLIT_EXOFOL_FACTS) {
    materials.bindVerifiedFacts(verifiedData.RENOLIT_EXOFOL_FACTS);
  }

  // Build Shell DOM structure
  rootEl.innerHTML = '';
  rootEl.className = 'deck-root';
  rootEl.dataset.theme = 'light';
  rootEl.dataset.mode = store.get().fallback2d ? '2d' : '3d';

  const canvasEl = el('canvas', {
    id: 'stage-webgl',
    class: 'stage-webgl',
    'aria-label': 'Interaktive 3D-Materialstudie RAL 7016 Anthrazitgrau'
  });

  const fallbackEl = el('div', {
    id: 'stage-fallback2d',
    class: 'stage-fallback2d',
    'aria-live': 'polite'
  });

  const overlayEl = el('main', {
    id: 'stage-overlay',
    class: 'slide-overlay',
    role: 'region',
    'aria-live': 'polite'
  });

  const lightHintEl = el(
    'div',
    { class: 'light-drag-hint', 'aria-hidden': 'true' },
    el('span', { class: 'light-drag-hint__icon' }, '☀'),
    el('span', { class: 'light-drag-hint__text' }, 'Streiflicht ziehen')
  );

  const toastEl = el('div', {
    class: 'deck-toast',
    role: 'status',
    'aria-live': 'polite'
  });

  // Top discreet chrome
  const topEpistemicEl = el('span', { class: 'chrome-epistemic' });
  const topCounterEl = el('span', { class: 'chrome-counter' }, '01 / 10');
  const topLeftEl = el('div', { class: 'chrome-top__left' }, topCounterEl, topEpistemicEl);

  const btnModeEl = el(
    'button',
    {
      type: 'button',
      class: 'chrome-btn chrome-btn--quiet',
      id: 'btn-toggle-mode',
      title: 'Zwischen 3D-Ansicht und 2D-Fallback wechseln',
      'aria-label': 'Ansichtsmodus 3D oder 2D wechseln',
      onClick: () => {
        const s = store.get();
        if (!stage.webglAvailable && s.fallback2d) {
          showToast('WebGL nicht verfügbar — 2D-Ansicht aktiv');
          return;
        }
        store.set({ fallback2d: !s.fallback2d });
      }
    },
    '3D'
  );

  const btnNotesEl = el(
    'button',
    {
      type: 'button',
      class: 'chrome-btn',
      id: 'btn-toggle-notes',
      title: 'Moderationsnotizen & Quellen (Taste N)',
      'aria-expanded': 'false',
      'aria-controls': 'notes-drawer',
      onClick: () => store.set({ notesOpen: !store.get().notesOpen })
    },
    el('span', { class: 'chrome-btn__label' }, 'Notizen'),
    el('kbd', { class: 'chrome-btn__kbd' }, 'N')
  );

  const btnFullscreenEl = el(
    'button',
    {
      type: 'button',
      class: 'chrome-btn chrome-btn--icon',
      id: 'btn-fullscreen',
      title: 'Vollbild umschalten (Taste F)',
      'aria-label': 'Vollbild umschalten',
      onClick: () => toggleFullscreen()
    },
    '⛶'
  );

  const btnResetEl = el(
    'button',
    {
      type: 'button',
      class: 'chrome-btn chrome-btn--icon',
      id: 'btn-reset',
      title: 'Präsentation neu starten (Taste R)',
      'aria-label': 'Neustart und Auswahl zurücksetzen',
      onClick: () => {
        store.resetAll({ goToFirst: true });
        showToast('Auswahl zurückgesetzt');
      }
    },
    '↺'
  );

  const topRightEl = el(
    'div',
    { class: 'chrome-top__right' },
    btnModeEl,
    btnNotesEl,
    btnFullscreenEl,
    btnResetEl
  );

  const topBarEl = el('header', { class: 'chrome-top' }, topLeftEl, topRightEl);

  // Bottom navigation rail & progress bar
  const btnPrevEl = el(
    'button',
    {
      type: 'button',
      class: 'nav-arrow',
      id: 'btn-prev-slide',
      'aria-label': 'Vorherige Folie',
      title: 'Zurück (←)',
      onClick: () => store.prev()
    },
    '←'
  );

  const btnNextEl = el(
    'button',
    {
      type: 'button',
      class: 'nav-arrow',
      id: 'btn-next-slide',
      'aria-label': 'Nächste Folie',
      title: 'Weiter (→ oder Leertaste)',
      onClick: () => store.next()
    },
    '→'
  );

  const dotsWrapEl = el('nav', { class: 'nav-dots', 'aria-label': 'Folienauswahl' });
  const dotButtons = slides.map((s) => {
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'nav-dot',
        dataset: { slide: String(s.index) },
        title: `${s.numberLabel} · ${s.navLabel}`,
        'aria-label': `Folie ${s.numberLabel}: ${s.navLabel}`,
        onClick: () => store.goTo(s.index)
      },
      el('span', { class: 'nav-dot__pip', 'aria-hidden': 'true' }),
      el('span', { class: 'nav-dot__num' }, s.numberLabel)
    );
    dotsWrapEl.appendChild(btn);
    return btn;
  });

  const progressFillEl = el('div', { class: 'progress-bar__fill' });
  const progressBarEl = el('div', { class: 'progress-bar', 'aria-hidden': 'true' }, progressFillEl);

  const bottomRailEl = el(
    'footer',
    { class: 'chrome-bottom' },
    el('div', { class: 'chrome-bottom__inner' }, btnPrevEl, dotsWrapEl, btnNextEl),
    progressBarEl
  );

  // Slide-over Moderator Notes Drawer
  const notesBackdropEl = el('div', {
    class: 'notes-backdrop',
    'aria-hidden': 'true',
    onClick: () => store.set({ notesOpen: false })
  });
  const notesContentEl = el('div', { class: 'notes-drawer__body' });
  const notesCloseBtn = el(
    'button',
    {
      type: 'button',
      class: 'notes-drawer__close',
      'aria-label': 'Notizen schließen',
      onClick: () => store.set({ notesOpen: false })
    },
    '✕'
  );
  const notesHeaderTitle = el('h2', { class: 'notes-drawer__title' }, 'Moderationsnotizen');
  const notesDrawerEl = el(
    'aside',
    {
      id: 'notes-drawer',
      class: 'notes-drawer',
      role: 'dialog',
      'aria-modal': 'false',
      'aria-label': 'Moderationsnotizen und Quellen',
      'aria-hidden': 'true'
    },
    el('div', { class: 'notes-drawer__header' }, notesHeaderTitle, notesCloseBtn),
    notesContentEl
  );

  const stageWrapEl = el(
    'div',
    { class: 'stage-shell' },
    canvasEl,
    fallbackEl,
    overlayEl,
    lightHintEl,
    toastEl,
    topBarEl,
    bottomRailEl,
    notesBackdropEl,
    notesDrawerEl
  );

  rootEl.appendChild(stageWrapEl);

  // Create or bind Stage3D now that canvasEl is in the DOM with real dimensions
  const stage = typeof createStage === 'function' ? createStage(canvasEl) : providedStage;

  // Toast helper
  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2200);
  }

  function toggleFullscreen() {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.();
      } else {
        document.exitFullscreen?.();
      }
    } catch {
      showToast('Vollbild in diesem Browser nicht verfügbar');
    }
  }

  // Slide mounting lifecycle
  let activeSlide = null;
  let cleanup3D = null;
  let cleanupUI = null;
  let cleanup2D = null;
  let userDraggedLight = false;

  function unmountActiveSlide() {
    if (typeof cleanup3D === 'function') {
      try {
        cleanup3D();
      } catch (e) {
        console.error('[shell] cleanup3D error:', e);
      }
    }
    if (typeof cleanupUI === 'function') {
      try {
        cleanupUI();
      } catch (e) {
        console.error('[shell] cleanupUI error:', e);
      }
    }
    if (typeof cleanup2D === 'function') {
      try {
        cleanup2D();
      } catch (e) {
        console.error('[shell] cleanup2D error:', e);
      }
    }
    cleanup3D = null;
    cleanupUI = null;
    cleanup2D = null;
    stage.clearSlide();
    overlayEl.innerHTML = '';
    fallbackEl.innerHTML = '';
  }

  function buildSlideContext(slide) {
    return {
      slide,
      store,
      state: store.get(),
      stage,
      materials,
      sources: verifiedData || {},
      prototypes: PROTOTYPE_CATALOG,
      lightPresets: LIGHT_PRESETS,
      el,
      createSkillChip,
      createLightPresetBar,
      showToast
    };
  }

  function renderNotesDrawer(slide) {
    const notes = slide.notes;
    const badge = EPISTEMIC_BADGE_MAP[slide.epistemic] || EPISTEMIC_BADGE_MAP.fall;
    notesHeaderTitle.textContent = `Folie ${slide.numberLabel} · ${slide.navLabel}`;
    notesContentEl.innerHTML = '';

    notesContentEl.appendChild(
      el(
        'div',
        { class: 'notes-meta' },
        el('span', { class: `epistemic-pill epistemic-pill--${badge.tone}` }, badge.label),
        el('span', { class: 'notes-meta__sub' }, notes.epistemicNote)
      )
    );

    if (notes.keyMessage) {
      notesContentEl.appendChild(
        el(
          'section',
          { class: 'notes-block' },
          el('h3', { class: 'notes-block__title' }, 'Kernaussage'),
          el('p', { class: 'notes-block__lead' }, notes.keyMessage)
        )
      );
    }

    const prompts = Array.isArray(notes.spokenPrompt)
      ? notes.spokenPrompt
      : notes.spokenPrompt
        ? [notes.spokenPrompt]
        : [];
    if (prompts.length > 0) {
      notesContentEl.appendChild(
        el(
          'section',
          { class: 'notes-block' },
          el('h3', { class: 'notes-block__title' }, 'Sprechimpuls'),
          el(
            'ul',
            { class: 'notes-list' },
            prompts.map((line) => el('li', null, line))
          )
        )
      );
    }

    if (notes.interactionCue) {
      notesContentEl.appendChild(
        el(
          'section',
          { class: 'notes-block' },
          el('h3', { class: 'notes-block__title' }, 'Handgriff & Publikums-Interaktion'),
          el('p', null, notes.interactionCue)
        )
      );
    }

    if (notes.resolution) {
      notesContentEl.appendChild(
        el(
          'section',
          { class: 'notes-block notes-block--highlight' },
          el('h3', { class: 'notes-block__title' }, 'Auflösung & Pointe'),
          el('p', null, notes.resolution)
        )
      );
    }

    if (notes.timingAndHandoff) {
      notesContentEl.appendChild(
        el(
          'section',
          { class: 'notes-block' },
          el('h3', { class: 'notes-block__title' }, 'Zeit- & Übergabeidee (Team)'),
          el('p', null, notes.timingAndHandoff)
        )
      );
    }

    if (notes.factVsCase) {
      notesContentEl.appendChild(
        el(
          'section',
          { class: 'notes-block' },
          el('h3', { class: 'notes-block__title' }, 'Einordnung: Fakt · Fall · Modell · Pilot'),
          el('p', null, notes.factVsCase)
        )
      );
    }

    // Verified primary sources
    const sourceNodes = [];
    for (const sid of notes.sourceIds) {
      const src = resolveSourceEntry(sid, verifiedData?.SOURCES);
      if (!src) {
        sourceNodes.push(el('li', { class: 'notes-source-item' }, sid));
        continue;
      }
      const label = src.title || src.shortLabel || sid;
      const meta = src.slideRef || src.publisher || src.accessNote || '';
      if (src.url) {
        sourceNodes.push(
          el(
            'li',
            { class: 'notes-source-item' },
            el(
              'a',
              {
                href: src.url,
                target: '_blank',
                rel: 'noopener noreferrer',
                class: 'notes-source-link'
              },
              label
            ),
            meta ? el('span', { class: 'notes-source-meta' }, ` — ${meta}`) : null
          )
        );
      } else {
        sourceNodes.push(
          el(
            'li',
            { class: 'notes-source-item' },
            el('strong', null, label),
            meta ? el('span', { class: 'notes-source-meta' }, ` — ${meta}`) : null
          )
        );
      }
    }

    if (sourceNodes.length > 0) {
      notesContentEl.appendChild(
        el(
          'section',
          { class: 'notes-block notes-block--sources' },
          el('h3', { class: 'notes-block__title' }, 'Primärquellen'),
          el('ul', { class: 'notes-source-list' }, sourceNodes)
        )
      );
    }
  }

  function mountSlide(index) {
    const slide = slides[index] || slides[0];
    unmountActiveSlide();
    activeSlide = slide;

    const state = store.get();
    rootEl.dataset.theme = slide.theme;
    rootEl.dataset.slide = slide.id;
    overlayEl.dataset.layout = slide.layout;
    overlayEl.dataset.slide = slide.id;
    overlayEl.setAttribute('aria-label', `Folie ${slide.numberLabel}: ${slide.navLabel}`);

    // Top chrome metadata
    const badge = EPISTEMIC_BADGE_MAP[slide.epistemic] || EPISTEMIC_BADGE_MAP.fall;
    topCounterEl.textContent = `${slide.numberLabel} / ${String(slides.length).padStart(2, '0')}`;
    topEpistemicEl.textContent = badge.label;
    topEpistemicEl.dataset.tone = badge.tone;

    // Bottom navigation state
    btnPrevEl.disabled = index <= 0;
    btnNextEl.disabled = index >= slides.length - 1;
    progressFillEl.style.width = `${((index + 1) / slides.length) * 100}%`;
    dotButtons.forEach((btn, i) => {
      const isCurrent = i === index;
      btn.classList.toggle('is-active', isCurrent);
      btn.classList.toggle('is-visited', i < index);
      btn.setAttribute('aria-current', isCurrent ? 'step' : 'false');
    });

    // Optional slide default light preset (applied gently if specified)
    if (slide.defaultLightPreset && LIGHT_PRESETS[slide.defaultLightPreset]) {
      store.applyLightPreset(slide.defaultLightPreset);
    }

    stage.setTheme(slide.theme);
    stage.setLightDragEnabled(slide.lightDrag);
    if (slide.camera) {
      stage.setCamera(slide.camera);
    }

    const ctx = buildSlideContext(slide);

    // Mount 3D or 2D scene depending on current fallback mode
    const is2D = store.get().fallback2d || !stage.webglAvailable;
    syncModeDisplay(is2D, slide);

    if (is2D) {
      cleanup2D = slide.renderFallback2D(fallbackEl, ctx);
    } else {
      cleanup3D = slide.mount3D(stage, ctx);
    }

    cleanupUI = slide.mountUI(overlayEl, ctx);
    renderNotesDrawer(slide);
  }

  function syncModeDisplay(is2D, slide = activeSlide) {
    rootEl.dataset.mode = is2D ? '2d' : '3d';
    btnModeEl.textContent = is2D ? '2D' : '3D';
    btnModeEl.classList.toggle('is-active', is2D);
    const showHint = !is2D && Boolean(slide?.lightDrag) && !userDraggedLight;
    lightHintEl.classList.toggle('is-visible', showHint);
  }

  function syncNotesVisibility(open) {
    notesDrawerEl.classList.toggle('is-open', open);
    notesDrawerEl.setAttribute('aria-hidden', open ? 'false' : 'true');
    notesBackdropEl.classList.toggle('is-open', open);
    btnNotesEl.classList.toggle('is-active', open);
    btnNotesEl.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function syncReducedMotion(reduced) {
    rootEl.dataset.motion = reduced ? 'reduced' : 'full';
  }

  // Subscribe to central store
  const unsubStore = store.subscribe((state, keys) => {
    if (keys.includes('slideIndex')) {
      mountSlide(state.slideIndex);
    }
    if (keys.includes('fallback2d') && activeSlide) {
      const is2D = state.fallback2d || !stage.webglAvailable;
      syncModeDisplay(is2D, activeSlide);
      // Remount visual layer cleanly when toggling 3D <-> 2D
      if (typeof cleanup3D === 'function') {
        cleanup3D();
        cleanup3D = null;
      }
      if (typeof cleanup2D === 'function') {
        cleanup2D();
        cleanup2D = null;
      }
      stage.clearSlide();
      fallbackEl.innerHTML = '';
      const ctx = buildSlideContext(activeSlide);
      if (is2D) {
        cleanup2D = activeSlide.renderFallback2D(fallbackEl, ctx);
      } else {
        if (activeSlide.camera) stage.setCamera({ ...activeSlide.camera, immediate: true });
        cleanup3D = activeSlide.mount3D(stage, ctx);
      }
    }
    if (keys.includes('notesOpen')) {
      syncNotesVisibility(state.notesOpen);
    }
    if (keys.includes('reducedMotion')) {
      syncReducedMotion(state.reducedMotion);
    }
    if (keys.includes('lightPreset') && state.lightPreset === 'custom') {
      userDraggedLight = true;
      lightHintEl.classList.remove('is-visible');
    }
  });

  // Keyboard Navigation
  function onKeyDown(e) {
    const target = e.target;
    const isEditable =
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable);
    if (isEditable) return;

    // Never intercept browser shortcuts (Cmd/Ctrl/Alt)
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const key = e.key;
    if (key === 'Escape') {
      if (store.get().notesOpen) {
        e.preventDefault();
        store.set({ notesOpen: false });
      }
      return;
    }

    if (key === 'n' || key === 'N') {
      e.preventDefault();
      store.set({ notesOpen: !store.get().notesOpen });
      return;
    }

    if (key === 'f' || key === 'F') {
      e.preventDefault();
      toggleFullscreen();
      return;
    }

    if (key === 'r' || key === 'R') {
      e.preventDefault();
      store.resetAll({ goToFirst: true });
      showToast('Auswahl zurückgesetzt');
      return;
    }

    // Do not change slide while reading/scrolling inside open notes drawer via Space
    const inNotes = target && target.closest && target.closest('#notes-drawer');
    if (key === 'ArrowRight' || key === 'PageDown') {
      e.preventDefault();
      store.next();
      return;
    }
    if (key === 'ArrowLeft' || key === 'PageUp') {
      e.preventDefault();
      store.prev();
      return;
    }
    if (key === ' ') {
      const interactiveFocused =
        target && (target.tagName === 'BUTTON' || target.tagName === 'A' || inNotes);
      if (!interactiveFocused) {
        e.preventDefault();
        store.next();
      }
      return;
    }
    if (key === 'Home') {
      e.preventDefault();
      store.goTo(0);
      return;
    }
    if (key === 'End') {
      e.preventDefault();
      store.goTo(slides.length - 1);
      return;
    }
    if (/^[1-9]$/.test(key)) {
      e.preventDefault();
      store.goTo(parseInt(key, 10) - 1);
      return;
    }
    if (key === '0') {
      e.preventDefault();
      store.goTo(9);
    }
  }
  window.addEventListener('keydown', onKeyDown);

  // Subtle horizontal swipe navigation ONLY on bottom rail or when lightDrag is disabled
  let touchStartX = null;
  let touchStartY = null;
  let touchAllowed = false;

  stageWrapEl.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      const inRail = e.target.closest('.chrome-bottom');
      const allowSwipe = Boolean(inRail) || !activeSlide?.lightDrag || store.get().fallback2d;
      touchAllowed = allowSwipe && !store.get().notesOpen;
      if (touchAllowed) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    },
    { passive: true }
  );

  stageWrapEl.addEventListener(
    'touchend',
    (e) => {
      if (!touchAllowed || touchStartX === null) return;
      const touch = e.changedTouches[0];
      const dx = touch.clientX - touchStartX;
      const dy = touch.clientY - touchStartY;
      touchStartX = null;
      touchStartY = null;
      touchAllowed = false;
      if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        if (dx < 0) store.next();
        else store.prev();
      }
    },
    { passive: true }
  );

  // Mount initial slide
  syncNotesVisibility(store.get().notesOpen);
  syncReducedMotion(store.get().reducedMotion);
  mountSlide(store.get().slideIndex);

  // Global QA & Debugging Hook
  window.__BA3000_DEBUG__ = {
    getState: () => store.get(),
    getSlideIndex: () => store.get().slideIndex,
    getSlideId: () => activeSlide?.id || null,
    getSlideCount: () => slides.length,
    goTo: (n) => store.goTo(n),
    next: () => store.next(),
    prev: () => store.prev(),
    setLight: (az, elAngle, preset = 'custom') => store.setLight(az, elAngle, preset),
    applyLightPreset: (presetId) => store.applyLightPreset(presetId),
    resetAll: (opts) => store.resetAll(opts),
    toggleNotes: (open) =>
      store.set({ notesOpen: typeof open === 'boolean' ? open : !store.get().notesOpen }),
    setFallback2D: (val) => store.set({ fallback2d: Boolean(val) }),
    setReducedMotion: (val) => store.set({ reducedMotion: Boolean(val) }),
    clickInteractive: (id) => stage.triggerInteractive(id),
    getVisibleWordCount: () => countWordsInElement(overlayEl),
    getStats: () => ({
      ...stage.getStats(),
      activeSlideId: activeSlide?.id || null,
      activeTheme: activeSlide?.theme || null,
      activeLayout: activeSlide?.layout || null,
      fallback2d: store.get().fallback2d,
      reducedMotion: store.get().reducedMotion,
      notesOpen: store.get().notesOpen,
      visibleWords: countWordsInElement(overlayEl),
      viewport: { width: window.innerWidth, height: window.innerHeight }
    })
  };

  return {
    canvasEl,
    destroy() {
      unsubStore();
      window.removeEventListener('keydown', onKeyDown);
      unmountActiveSlide();
    }
  };
}
