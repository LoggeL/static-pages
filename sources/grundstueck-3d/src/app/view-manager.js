// Hält die sichtbare Ansicht, baut neue auf (jede in einer eigenen Ebene), übergibt den Ausschnitt
// und gibt alte wieder frei. Die Plan-Ansicht bleibt am Leben, damit der Rückweg sofort da ist.
// Laden mit Fortschritt, Qualität und Fehlerkarten liegt in loading.js (erst bei Bedarf geholt).
import { createPlanView } from '../views/plan/plan-view.js';

const FACTORY = {
  plan: async () => createPlanView,
  iso: async () => (await import('../views/model/model-view.js')).createModelView,
  '3d': async () => (await import('../views/model/model-view.js')).createModelView,
  scan: async () => (await import('../views/scan/scan-view.js')).createScanView,
};

export function createViewManager({ store, viewsEl, baseOpts, events }) {
  const { state } = store;
  let active = null;   // Eintrag der sichtbaren Ansicht: { kind, layer, view, movedAt, status, … }
  let plan = null;
  let job = null;      // laufender Ladeauftrag { kind, ac, done, finish }
  let tick = 0;        // zählt Kamerabewegungen des Nutzers (`movedAt` je Ansicht)
  const memory = new Map(); // Ausschnitt verlassener Ansichten: kind → { state, at }

  function makeHooks(entry) {
    const on = () => entry === active;
    const only = (fn) => (...args) => { if (on()) fn(...args); };
    return {
      onFrame: only(events.draw),
      onTap: only(events.tap),
      onDouble: only(events.double),
      onHover: only(events.hover),
      onLeave: only(events.leave),
      onResize: only(events.resize),
      toast: events.toast,
      onStatus: (text) => { entry.status = text; if (on()) events.status(text); },
      onViewChange: only(events.viewChange),
      fitPad: events.fitPad,
      onPickState: (s, err) => {
        entry.pickState = s;
        entry.pickError = err ? err.message : null;
        if (on()) events.pickState(entry);
      },
      onContextLost: () => events.contextLost(entry),
    };
  }

  // Als Bewegung zählen Ziehen, Zoomen und zwei Finger – ein Antippen (Messen) verschiebt nichts.
  function watchCamera(entry) {
    const moved = () => { entry.movedAt = ++tick; };
    const opts = { capture: true, passive: true };
    let down = null;
    entry.layer.addEventListener('pointerdown', (e) => { if (down && down.id !== e.pointerId) moved(); down = { id: e.pointerId, x: e.clientX, y: e.clientY }; }, opts);
    entry.layer.addEventListener('pointermove', (e) => { if (down && e.buttons && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) moved(); }, opts);
    for (const type of ['pointerup', 'pointercancel']) entry.layer.addEventListener(type, () => { down = null; }, opts);
    entry.layer.addEventListener('wheel', moved, opts);
  }

  // Jede Ansicht behält ihren eigenen Ausschnitt. Hat der Nutzer seither anderswo geschaut, zählt das.
  function initialFor(kind) {
    if (!active) return null;
    const own = memory.get(kind);
    if (own && active.movedAt <= own.at) return own.state;
    return active.movedAt || active.kind !== 'plan' ? active.view.getViewState() : null;
  }

  // Ansicht in einer noch unsichtbaren Ebene anlegen. Bis zum activate() bleibt die alte bedienbar.
  async function build(kind, { signal, ...extra } = {}) {
    const layer = document.createElement('div');
    layer.className = 'view-layer pending';
    layer.dataset.kind = kind;
    viewsEl.append(layer);
    const entry = { kind, layer, view: null, movedAt: 0, status: '', pickState: 'idle', pickError: null };
    watchCamera(entry);
    try {
      const create = await FACTORY[kind]();
      signal?.throwIfAborted();
      const initial = initialFor(kind);
      entry.view = await create({
        ...baseOpts(),
        host: layer,
        hooks: makeHooks(entry),
        state: { level: state.level, layers: { ...state.layers }, scope: state.scope, corridor: state.corridor },
        initial,
        kind,
        signal,
        ...extra,
      });
      signal?.throwIfAborted();
      return entry;
    } catch (err) {
      destroy(entry);
      throw err;
    }
  }

  function destroy(entry) {
    let errors = [];
    try { errors = entry.view?.dispose() || []; } catch (err) {
      console.error(err);
      errors = [err.message];
    }
    entry.layer.remove();
    if (entry === plan) plan = null;
    return errors;
  }

  function wake(entry) {
    entry.suspended = false;
    entry.view.resume?.();
  }

  // Neue Ansicht sichtbar machen; liefert Fehler beim Freigeben der alten.
  function activate(entry) {
    const old = active;
    active = entry;
    entry.layer.classList.remove('pending');
    let errors = [];
    if (old && old !== entry) {
      if (old === plan) { old.layer.classList.add('pending'); old.view.suspend(); old.suspended = true; }
      else {
        memory.set(old.kind, { state: old.view.getViewState(), at: tick });
        errors = destroy(old);
      }
    }
    if (entry.kind === 'plan') plan = entry;
    // Ein nicht schlafender Plan darf nicht geweckt werden, sonst hängen seine Listener doppelt.
    // Neue Modell- und Scan-Ansichten brauchen den Anstoß, damit sie ihre Größe melden.
    if (entry !== plan || entry.suspended) wake(entry);
    sync();
    events.activated(entry, old);
    return errors;
  }

  // Zustand, der sich während des Ladens oder im Hintergrund geändert haben kann, nachreichen
  function sync(patch = null) {
    if (!active) return;
    active.view.setState(patch ?? {
      level: state.level, layers: { ...state.layers }, scope: state.scope,
      corridor: state.corridor, placement: baseOpts().placement,
    });
  }

  function showPlan() {
    if (active === plan && plan) return [];
    const from = active;
    if (!plan) throw new Error('Plan-Ansicht fehlt');
    plan.layer.classList.remove('pending');
    wake(plan); // vor dem Ausschnitt: er braucht die aktuelle Größe
    // Der Plan bleibt, wie man ihn verlassen hat. Nur wenn man inzwischen woanders war (außerhalb der
    // Bildmitte), rückt er bei gleichem Maßstab dorthin.
    if (from?.movedAt) {
      const there = from.view.getViewState(), here = plan.view.getViewState();
      const reach = 0.4 * Math.min(plan.view.proj.w, plan.view.proj.h) * here.mpp;
      if (Math.hypot(there.cx - here.cx, there.cz - here.cz) > reach) plan.view.setViewState({ ...here, cx: there.cx, cz: there.cz });
    }
    return activate(plan);
  }

  // Genau ein Ladeauftrag zur Zeit: Wer einen neuen will, bricht den alten ab und wartet auf ihn.
  function startJob(kind) {
    if (job) throw new Error(`Ladeauftrag „${kind}“ während „${job.kind}“ lädt`);
    let finish;
    const done = new Promise((r) => { finish = r; });
    const self = {
      kind, ac: new AbortController(), done,
      finish(ok) { if (job === self) { job = null; store.set({ pending: null }); } finish(ok); },
    };
    job = self;
    store.set({ pending: kind });
    return self;
  }
  // `leaving`: nicht „Abbrechen“ in der Ladekarte, sondern ein Wechsel woandershin
  async function cancelJob() {
    while (job) { job.leaving = true; job.ac.abort(); await job.done; }
  }

  return {
    build,
    activate,
    destroy,
    sync,
    showPlan,
    startJob,
    cancelJob,
    async start() { activate(await build('plan')); },
    get job() { return job; },
    get active() { return active; },
    get view() { return active?.view ?? null; },
    get kind() { return active?.kind ?? null; },
    markMoved() { if (active) active.movedAt = ++tick; },
    markHome() { if (active) active.movedAt = 0; },
  };
}
