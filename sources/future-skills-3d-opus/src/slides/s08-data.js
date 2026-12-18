// S08 · Daten: vier Pilot-Fragen, Optionen, Prototyp-Lesehilfe.
// `rec` = Vorschlag des Teams (Pilotvorschlag). Andere Optionen sind erlaubt,
// ihr Stein sitzt dann leicht schief – Gesprächsanlass, keine Bewertung.

export const QUESTIONS = [
  {
    key: 'wer',
    q: 'Wer verantwortet?',
    qHtml: 'Wer <i>verantwortet?</i>',
    options: [
      { key: 'tandem', label: 'Aufsicht + Lehrkraft', short: 'Aufsicht + Lehrkraft', rec: true },
      { key: 'direktorin', label: 'die Direktorin', short: 'die Direktorin' },
      { key: 'alle', label: 'alle ein bisschen', short: 'alle ein bisschen' },
    ],
  },
  {
    key: 'erfolg',
    q: 'Woran erkennen wir Erfolg?',
    qHtml: 'Woran sehen wir <i>Erfolg?</i>',
    options: [
      { key: 'fragen', label: 'Klassen bleiben stehen und fragen', short: 'Klassen bleiben stehen und fragen', rec: true },
      { key: 'besuch', label: 'mehr Besuch', short: 'mehr Besuch' },
      { key: 'gefuehl', label: 'gutes Gefühl', short: 'gutes Gefühl' },
    ],
  },
  {
    key: 'umfang',
    q: 'Wie klein, wie lange?',
    qHtml: 'Wie <i>klein</i> starten?',
    options: [
      { key: 'klein', label: 'wenige Klassen, kurze Zeit', short: 'wenige Klassen, kurze Zeit', rec: true },
      { key: 'jahr', label: 'ein ganzes Schuljahr', short: 'ein ganzes Schuljahr' },
      { key: 'sofort', label: 'sofort alle', short: 'sofort alle' },
    ],
  },
  {
    key: 'scheitern',
    q: 'Was, wenn es scheitert?',
    qHtml: 'Und wenn es <i>scheitert?</i>',
    options: [
      { key: 'rueckschau', label: 'Rückschau: anpassen oder stoppen', short: 'Rückschau: anpassen oder stoppen', rec: true },
      { key: 'weiter', label: 'einfach weitermachen', short: 'einfach weitermachen' },
      { key: 'leise', label: 'leise beenden', short: 'leise beenden' },
    ],
  },
];

export const isRecommended = (qKey, optKey) => !!QUESTIONS.find((q) => q.key === qKey)?.options.find((o) => o.key === optKey)?.rec;

export const optionLabel = (qKey, optKey) => QUESTIONS.find((q) => q.key === qKey)?.options.find((o) => o.key === optKey)?.short || '';

/** Pilot aus dem Store lesen (robust gegen fehlende/alte Werte). */
export function readPilot(raw) {
  const answers = {};
  const order = [];
  if (raw && typeof raw === 'object') {
    QUESTIONS.forEach((q) => {
      const v = raw[q.key];
      if (v && q.options.some((o) => o.key === v)) answers[q.key] = v;
    });
    const ord = Array.isArray(raw.order) ? raw.order : [];
    ord.forEach((k) => {
      if (answers[k] && !order.includes(k)) order.push(k);
    });
    Object.keys(answers).forEach((k) => {
      if (!order.includes(k)) order.push(k);
    });
  }
  return { answers, order };
}

export const PROTOS = {
  lampe: { key: 'lampe', label: 'Taschenlampen-Tour' },
  raetsel: { key: 'raetsel', label: 'Rätselkiste' },
  kurator: { key: 'kurator', label: 'Klasse schreibt Schilder' },
};

const keyOf = (v) => {
  if (!v) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'object') return v.key || v.id || v.choice || v.value || null;
  return null;
};

/** Prototyp + Nachbesserung lesen; fehlende Werte als Annahme markieren. */
export function protoInfo(store) {
  const raw = store.get('prototype', null);
  const k = keyOf(raw);
  const known = k && PROTOS[k];
  const tr = store.get('testResult', null);
  let fix = null;
  if (tr && typeof tr === 'object') {
    const f = tr.fix;
    fix = typeof f === 'string' ? f : f && typeof f === 'object' ? f.label || f.key || 'fix' : null;
  }
  return {
    key: known ? k : 'lampe',
    label: (known ? PROTOS[k] : PROTOS.lampe).label,
    fix: fix || null,
    assumed: !known || !fix,
    protoAssumed: !known,
    fixAssumed: !fix,
  };
}
