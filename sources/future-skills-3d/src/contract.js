/**
 * Formal Slide Contract & runtime validator for BA3000 "Welches Grau war's?" (future-skills-3d).
 * Every slide module src/slides/s01.js .. s10.js exports a default object conforming to this spec.
 */

export const VALID_THEMES = Object.freeze(['light', 'dark']);

export const VALID_LAYOUTS = Object.freeze([
  'hero',
  'split-left',
  'split-right',
  'top-stage-bottom-bar',
  'center-stage',
  'editorial-band'
]);

export const VALID_EPISTEMIC = Object.freeze([
  'fakten',
  'fall',
  'modell',
  'pilot',
  'transfer'
]);

export const EPISTEMIC_BADGE_MAP = Object.freeze({
  fakten: { label: 'Belegte Basis', tone: 'neutral' },
  fall: { label: 'Übungsfall', tone: 'accent' },
  modell: { label: 'Didaktisches Modell', tone: 'dt' },
  pilot: { label: 'Pilotvorschlag', tone: 'inno' },
  transfer: { label: 'Transferübung', tone: 'both' }
});

/**
 * Validates a slide definition object and returns normalized defaults so the shell
 * never crashes even if an optional field is omitted.
 */
export function normalizeSlideDefinition(slide, index) {
  const num = String(index + 1).padStart(2, '0');
  const id = slide?.id || `s${num}`;
  const theme = VALID_THEMES.includes(slide?.theme) ? slide.theme : 'light';
  const layout = VALID_LAYOUTS.includes(slide?.layout) ? slide.layout : 'top-stage-bottom-bar';
  const epistemic = VALID_EPISTEMIC.includes(slide?.epistemic) ? slide.epistemic : 'fall';

  const notes = {
    epistemicNote: slide?.notes?.epistemicNote || 'Übungsfall „Welches Grau war’s?“ (schematisches 3D-Modell).',
    keyMessage: slide?.notes?.keyMessage || '',
    spokenPrompt: slide?.notes?.spokenPrompt || [],
    interactionCue: slide?.notes?.interactionCue || '',
    resolution: slide?.notes?.resolution || '',
    timingAndHandoff: slide?.notes?.timingAndHandoff || 'Flexibel: ca. 1–2 Min., nahtlose Übergabe an das nächste Teammitglied.',
    factVsCase: slide?.notes?.factVsCase || '',
    sourceIds: Array.isArray(slide?.notes?.sourceIds) ? slide.notes.sourceIds : []
  };

  return {
    id,
    index,
    numberLabel: num,
    navLabel: slide?.navLabel || `Folie ${num}`,
    theme,
    layout,
    epistemic,
    skills: Array.isArray(slide?.skills) ? slide.skills : [],
    lightDrag: slide?.lightDrag !== false,
    defaultLightPreset: slide?.defaultLightPreset || null,
    camera: slide?.camera || null,
    mount3D: typeof slide?.mount3D === 'function' ? slide.mount3D : () => () => {},
    mountUI: typeof slide?.mountUI === 'function' ? slide.mountUI : () => () => {},
    renderFallback2D:
      typeof slide?.renderFallback2D === 'function'
        ? slide.renderFallback2D
        : (container) => {
            container.innerHTML = `<div class="fallback-placeholder"><p>${slide?.navLabel || id}</p></div>`;
            return () => {};
          },
    notes
  };
}

/**
 * Lightweight DOM element helper provided to every slide inside `ctx.el` so slides
 * can build crisp, XSS-safe semantic DOM without boilerplate.
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, val] of Object.entries(attrs)) {
      if (val === undefined || val === null || val === false) continue;
      if (key === 'class' || key === 'className') {
        node.className = Array.isArray(val) ? val.filter(Boolean).join(' ') : String(val);
      } else if (key === 'style' && typeof val === 'object') {
        Object.assign(node.style, val);
      } else if (key === 'dataset' && typeof val === 'object') {
        for (const [dk, dv] of Object.entries(val)) {
          if (dv !== undefined && dv !== null) node.dataset[dk] = String(dv);
        }
      } else if (key.startsWith('on') && typeof val === 'function') {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (val === true) {
        node.setAttribute(key, '');
      } else {
        node.setAttribute(key, String(val));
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

/**
 * Helper to create a clean competency pill (Design Thinking [10] vs. Innovation [11]).
 */
export function createSkillChip(skillId, compact = false) {
  if (skillId === 'dt') {
    return el(
      'span',
      { class: 'skill-chip skill-chip--dt', title: 'NextSkills Profil 10: Design-Thinking-Kompetenz' },
      el('span', { class: 'skill-chip__dot', 'aria-hidden': 'true' }),
      compact ? 'Design Thinking · 10' : 'Design-Thinking-Kompetenz · 10'
    );
  }
  if (skillId === 'inno') {
    return el(
      'span',
      { class: 'skill-chip skill-chip--inno', title: 'NextSkills Profil 11: Innovationskompetenz' },
      el('span', { class: 'skill-chip__dot', 'aria-hidden': 'true' }),
      compact ? 'Innovation · 11' : 'Innovationskompetenz · 11'
    );
  }
  return null;
}

/**
 * Helper to create a compact reusable light-preset control bar for slides with light studies.
 */
export function createLightPresetBar(store, { presets = ['daylight', 'raking', 'warm-indoor', 'north-diffuse'], compact = false } = {}) {
  const labels = {
    daylight: compact ? 'Tag' : 'Tageslicht',
    raking: 'Streiflicht',
    'warm-indoor': compact ? 'Warm' : 'Innenraum',
    'north-diffuse': compact ? 'Diffus' : 'Nordlicht'
  };
  const buttons = new Map();
  const wrap = el(
    'div',
    { class: 'light-preset-bar', role: 'group', 'aria-label': 'Lichtsituation wählen' },
    el('span', { class: 'light-preset-bar__label', 'aria-hidden': 'true' }, 'Licht')
  );

  for (const id of presets) {
    const btn = el(
      'button',
      {
        type: 'button',
        class: 'pill-control pill-control--sm',
        dataset: { preset: id },
        onClick: () => store.applyLightPreset(id)
      },
      labels[id] || id
    );
    buttons.set(id, btn);
    wrap.appendChild(btn);
  }

  function sync(state) {
    for (const [id, btn] of buttons.entries()) {
      const active = state.lightPreset === id;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    }
  }

  sync(store.get());
  const unsub = store.subscribe((state, keys) => {
    if (keys.includes('lightPreset')) sync(state);
  });

  return { element: wrap, cleanup: unsub };
}
