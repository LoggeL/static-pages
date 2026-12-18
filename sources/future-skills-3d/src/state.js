/**
 * Central reactive Pub/Sub state store for BA3000 "Welches Grau war's?" (future-skills-3d).
 * All 10 slides (s01..s10) and the 3D/2D stage share this single source of truth so
 * audience choices carry seamlessly across slides and direct jumps always start sensibly.
 */

export const TOTAL_SLIDES = 10;

export const LIGHT_PRESETS = Object.freeze({
  daylight: {
    id: 'daylight',
    label: 'Tageslicht',
    shortLabel: 'Tag',
    azimuth: 0.56,
    elevation: 0.78,
    keyColor: 0xfff8ee,
    keyIntensity: 2.85,
    fillColor: 0xdce7f5,
    groundColor: 0x6e6961,
    fillIntensity: 1.05,
    rimColor: 0xc9dbf0,
    rimIntensity: 0.95,
    description: 'Neutrales Architektur-Tageslicht (ca. 5600 K)'
  },
  raking: {
    id: 'raking',
    label: 'Streiflicht',
    shortLabel: 'Streiflicht',
    azimuth: -1.12,
    elevation: 0.24,
    keyColor: 0xfff3de,
    keyIntensity: 3.65,
    fillColor: 0xc2d4eb,
    groundColor: 0x3b3d42,
    fillIntensity: 0.55,
    rimColor: 0xffd2b3,
    rimIntensity: 1.35,
    description: 'Flaches Seitenlicht — macht Prägung und Glanz sofort sichtbar'
  },
  'warm-indoor': {
    id: 'warm-indoor',
    label: 'Innenraum warm',
    shortLabel: 'Warm',
    azimuth: 0.84,
    elevation: 0.54,
    keyColor: 0xffd7a8,
    keyIntensity: 2.55,
    fillColor: 0xf4dec4,
    groundColor: 0x5c4f43,
    fillIntensity: 0.9,
    rimColor: 0xffc694,
    rimIntensity: 0.85,
    description: 'Warmes Beratungs- & Wohnraumlicht (ca. 3200 K)'
  },
  'north-diffuse': {
    id: 'north-diffuse',
    label: 'Nordlicht diffus',
    shortLabel: 'Diffus',
    azimuth: -0.32,
    elevation: 1.14,
    keyColor: 0xe3eeff,
    keyIntensity: 2.05,
    fillColor: 0xd9e5f7,
    groundColor: 0x686e75,
    fillIntensity: 1.45,
    rimColor: 0xd0e2ff,
    rimIntensity: 0.7,
    description: 'Weiches, steiles Nordlicht — minimaler Glanzkontrast'
  }
});

export const PROTOTYPE_CATALOG = Object.freeze({
  'tactile-tab': {
    id: 'tactile-tab',
    name: 'Ablösbare Musterlasche',
    shortLabel: 'Musterlasche',
    tagline: 'Abziehbarer Relief-Code + Kurzname',
    mechanism: '3D-Tastbalken & eindeutiger Kurzcode bleiben nach der Beratung bei der Kundin.',
    recognitionBonus: 'hoch',
    strengths: 'Funktioniert auch ohne Handy, im Halbdunkel und haptisch mit geschlossenen Augen.',
    tradeoff: 'Benötigt konsequente Konfektionierung pro Musterkarte.'
  },
  'edge-code': {
    id: 'edge-code',
    name: 'Kanten-Prägecode',
    shortLabel: 'Kanten-Code',
    tagline: 'Fühlbare Kerben + gelaserte Kante',
    mechanism: 'Geprägte Kerbenzahl + 2-stelliger Oberflächen-Code dauerhaft in der Trägerkante.',
    recognitionBonus: 'mittel-hoch',
    strengths: 'Nicht ablösbar, robust auf der Baustelle und spürbar beim Anfassen.',
    tradeoff: 'Erfordert kurzes Kennen der Kerben-Logik oder Blick auf die Kante.'
  },
  'compare-card': {
    id: 'compare-card',
    name: 'Licht-Vergleichskarte',
    shortLabel: 'Vergleichskarte',
    tagline: 'Referenzfeld direkt neben der Folie',
    mechanism: 'Fixiertes Tiefmatt-Referenzfeld zeigt Glanz- und Strukturdifferenz im selben Licht.',
    recognitionBonus: 'mittel',
    strengths: 'Entlarvt selbst bei diffusem Raumlicht den relativen Unterschied sofort.',
    tradeoff: 'Bei reinem Gedächtnisvergleich ohne Referenzkarte schwächer.'
  }
});

export function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function detectInitialReducedMotion() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const q = params.get('motion');
  if (q === 'reduced' || q === '1' || q === 'true') return true;
  if (q === 'full' || q === '0' || q === 'false') return false;
  try {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function detectInitialFallback2D() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const q = params.get('fallback');
  if (q === '2d' || q === '1' || q === 'true') return true;
  return false;
}

function detectInitialSlideIndex() {
  if (typeof window === 'undefined') return 0;
  const params = new URLSearchParams(window.location.search);
  const qSlide = params.get('slide');
  if (qSlide) {
    const parsed = parseSlideToken(qSlide);
    if (parsed !== null) return parsed;
  }
  const hash = (window.location.hash || '').replace(/^#/, '');
  if (hash) {
    const parsed = parseSlideToken(hash);
    if (parsed !== null) return parsed;
  }
  return 0;
}

function detectInitialNotesOpen() {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  const q = params.get('notes');
  return q === '1' || q === 'true' || q === 'open';
}

export function parseSlideToken(token) {
  if (typeof token === 'number' && Number.isFinite(token)) {
    return clamp(Math.round(token), 0, TOTAL_SLIDES - 1);
  }
  if (typeof token !== 'string') return null;
  const clean = token.trim().toLowerCase();
  const matchS = clean.match(/^s0?(\d{1,2})$/);
  if (matchS) {
    const oneBased = parseInt(matchS[1], 10);
    if (oneBased >= 1 && oneBased <= TOTAL_SLIDES) return oneBased - 1;
  }
  if (/^\d{1,2}$/.test(clean)) {
    const num = parseInt(clean, 10);
    if (num >= 1 && num <= TOTAL_SLIDES) return num - 1;
    if (num === 0) return 0;
  }
  return null;
}

export function createDefaultState(overrides = {}) {
  return {
    slideIndex: 0,
    totalSlides: TOTAL_SLIDES,

    // Studio lighting rig
    lightAzimuth: LIGHT_PRESETS.daylight.azimuth,
    lightElevation: LIGHT_PRESETS.daylight.elevation,
    lightPreset: 'daylight',

    // S02 -> S03 -> S07 sample selection & recognition
    selectedSampleId: 'b',
    userMadeS02Choice: false,

    // S03 shuffled recognition test (before prototype)
    s03Order: ['c', 'a', 'd', 'b'],
    s03GuessId: null,
    s03Revealed: false,

    // S04 Design Thinking perspective & HMW framing
    s04Perspective: 'kundin',
    s04HmwIndex: 0,

    // S05 playable iterative HPI 6-phase loop
    s05ActivePhase: 0,
    s05Visited: [0],
    s05BackJumps: 0,
    s05LastFrom: null,

    // S06 -> S07 prototype selection & live re-test
    selectedPrototypeId: 'tactile-tab',
    userMadeS06Choice: false,
    s07Order: ['d', 'b', 'a', 'c'],
    s07GuessId: null,
    s07Revealed: false,
    s07Attempts: 0,
    s07History: [],

    // S08 Innovation pilot canvas
    s08Pilot: {
      owner: 'musterteam',
      metric: 'verwechslungsrate',
      failRule: 'nachschaerfen',
      horizon: '4-wochen',
      stage: 0
    },

    // S09 RENOLIT competency transfer
    s09SelectedComp: 'kundenorientierung',
    s09Filter: 'both',

    // S10 Jury transfer prompt & closing reflection
    s10PromptIndex: 0,
    s10Vote: null,

    // Presentation shell flags
    notesOpen: false,
    reducedMotion: false,
    fallback2d: false,

    ...overrides
  };
}

export function createStore() {
  let state = createDefaultState({
    slideIndex: detectInitialSlideIndex(),
    notesOpen: detectInitialNotesOpen(),
    reducedMotion: detectInitialReducedMotion(),
    fallback2d: detectInitialFallback2D()
  });

  const listeners = new Set();

  function syncUrlHash(slideIndex) {
    if (typeof window === 'undefined' || !window.history) return;
    const tag = `#s${String(slideIndex + 1).padStart(2, '0')}`;
    if (window.location.hash !== tag) {
      try {
        window.history.replaceState(null, '', tag);
      } catch {
        // Ignore security errors on restricted file:// environments
      }
    }
  }

  function notify(changedKeys, prevState) {
    if (changedKeys.length === 0) return;
    for (const fn of listeners) {
      try {
        fn(state, changedKeys, prevState);
      } catch (err) {
        console.error('[store] listener error:', err);
      }
    }
  }

  function get() {
    return state;
  }

  function set(patch) {
    if (!patch || typeof patch !== 'object') return state;
    const prevState = state;
    const nextState = { ...state };
    const changedKeys = [];

    for (const [key, value] of Object.entries(patch)) {
      if (nextState[key] !== value) {
        nextState[key] = value;
        changedKeys.push(key);
      }
    }

    if (changedKeys.length > 0) {
      state = nextState;
      if (changedKeys.includes('slideIndex')) {
        syncUrlHash(state.slideIndex);
      }
      notify(changedKeys, prevState);
    }
    return state;
  }

  function update(updater) {
    const patch = updater(state);
    return set(patch);
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function goTo(target) {
    const idx =
      typeof target === 'number'
        ? clamp(Math.round(target), 0, state.totalSlides - 1)
        : parseSlideToken(target);
    if (idx === null) return state;
    return set({ slideIndex: idx });
  }

  function next() {
    return goTo(state.slideIndex + 1);
  }

  function prev() {
    return goTo(state.slideIndex - 1);
  }

  function setLight(azimuth, elevation, preset = 'custom') {
    const az = clamp(Number(azimuth), -1.3, 1.3);
    const el = clamp(Number(elevation), 0.2, 1.3);
    return set({
      lightAzimuth: Number.isFinite(az) ? az : state.lightAzimuth,
      lightElevation: Number.isFinite(el) ? el : state.lightElevation,
      lightPreset: preset
    });
  }

  function applyLightPreset(presetId) {
    const preset = LIGHT_PRESETS[presetId];
    if (!preset) return state;
    return set({
      lightAzimuth: preset.azimuth,
      lightElevation: preset.elevation,
      lightPreset: preset.id
    });
  }

  function selectSample(sampleId) {
    return set({
      selectedSampleId: sampleId,
      userMadeS02Choice: true,
      // Reset downstream unrevealed guess cleanly if sample changed
      s03GuessId: null,
      s03Revealed: false,
      s07GuessId: null,
      s07Revealed: false
    });
  }

  function selectPrototype(prototypeId) {
    if (!PROTOTYPE_CATALOG[prototypeId]) return state;
    return set({
      selectedPrototypeId: prototypeId,
      userMadeS06Choice: true,
      s07GuessId: null,
      s07Revealed: false
    });
  }

  function setHpiPhase(phaseIndex) {
    const nextIdx = clamp(Math.round(phaseIndex), 0, 5);
    const prevIdx = state.s05ActivePhase;
    const isBackJump = nextIdx < prevIdx;
    const visited = state.s05Visited.includes(nextIdx)
      ? state.s05Visited
      : [...state.s05Visited, nextIdx];
    return set({
      s05ActivePhase: nextIdx,
      s05Visited: visited,
      s05BackJumps: isBackJump ? state.s05BackJumps + 1 : state.s05BackJumps,
      s05LastFrom: prevIdx !== nextIdx ? prevIdx : state.s05LastFrom
    });
  }

  function recordS07Attempt(guessId) {
    const correct = guessId === state.selectedSampleId;
    const entry = {
      attempt: state.s07Attempts + 1,
      prototypeId: state.selectedPrototypeId,
      targetId: state.selectedSampleId,
      guessId,
      correct,
      lightPreset: state.lightPreset
    };
    return set({
      s07GuessId: guessId,
      s07Revealed: true,
      s07Attempts: state.s07Attempts + 1,
      s07History: [...state.s07History, entry]
    });
  }

  function reshuffleOrder(key = 's03Order') {
    const base = [...(state[key] || ['a', 'b', 'c', 'd'])];
    // Deterministic rotation + swap so every click produces a noticeably new order
    const rotated = [base[2], base[0], base[3], base[1]];
    if (key === 's03Order') {
      return set({ s03Order: rotated, s03GuessId: null, s03Revealed: false });
    }
    if (key === 's07Order') {
      return set({ s07Order: rotated, s07GuessId: null, s07Revealed: false });
    }
    return state;
  }

  function updatePilot(patch) {
    return set({
      s08Pilot: { ...state.s08Pilot, ...patch }
    });
  }

  function resetAll({ goToFirst = true } = {}) {
    const preserved = {
      reducedMotion: state.reducedMotion,
      fallback2d: state.fallback2d,
      slideIndex: goToFirst ? 0 : state.slideIndex
    };
    const nextState = createDefaultState(preserved);
    const prevState = state;
    const changedKeys = Object.keys(nextState).filter((k) => nextState[k] !== prevState[k]);
    state = nextState;
    if (changedKeys.includes('slideIndex')) {
      syncUrlHash(state.slideIndex);
    }
    notify(changedKeys, prevState);
    return state;
  }

  // Listen to browser hash navigation (e.g. Back/Forward buttons)
  if (typeof window !== 'undefined') {
    window.addEventListener('hashchange', () => {
      const parsed = parseSlideToken((window.location.hash || '').replace(/^#/, ''));
      if (parsed !== null && parsed !== state.slideIndex) {
        set({ slideIndex: parsed });
      }
    });
  }

  return {
    get,
    set,
    update,
    subscribe,
    goTo,
    next,
    prev,
    setLight,
    applyLightPreset,
    selectSample,
    selectPrototype,
    setHpiPhase,
    recordS07Attempt,
    reshuffleOrder,
    updatePilot,
    resetAll
  };
}
