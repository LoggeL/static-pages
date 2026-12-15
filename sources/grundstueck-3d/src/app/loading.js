// Alles, was erst für 2,5D, 3D und Scan gebraucht wird: WebGL-Prüfung, Ladeaufträge mit Abbruch,
// Qualitätsstufen und Stufenwechsel im Scan, Kontextverlust und die Meldungen dazu.
import { Quality } from '../views/scan/quality.js';
import { MB } from '../core/format.js';
import { toast, storageProblem } from '../ui/toast.js';
import { createLoadCard } from '../ui/load-card.js';
import { createQualityMenu, NO_WEBGL } from '../ui/quality-menu.js';

const MODEL_NAME = { iso: '2,5D', '3d': '3D' };
const sameFile = (a, b) => a.file === b.file && a.ext === b.ext;
// Scan-Ansichten ohne `mesh`-Eigenschaft gelten als geladen, sobald sie nicht im Nur-Haus-Modus sind
const hasSplat = (view, scope) => ('mesh' in view ? !!view.mesh : scope !== 'house');

export function createLoading(app) {
  const { store, cfg, manager } = app;
  const { state } = store;
  const card = createLoadCard();
  const quality = new Quality(cfg, app.path);
  const messages = [];
  let scanJob = null; // laufender Scan-Auftrag: { job, tier, next, retarget }

  quality.restore();
  if (quality.storageError) storageProblem('qualitaet', quality.storageError, `Die Qualitätswahl wird nicht gespeichert: ${quality.storageError.name} – es gilt „Automatisch“.`);
  if (quality.warning) messages.push(quality.warning);
  const forced = new URLSearchParams(location.search).get('tier');
  if (forced !== null) {
    const tier = cfg.splats.tiers.find((x) => x.id === forced);
    if (tier) quality.forced = tier;
    else {
      const e = new Error(`Unbekannte Qualitätsstufe „${forced}“ in ?tier= (vorhanden: ${cfg.splats.tiers.map((x) => x.id).join(', ')})`);
      console.error(e);
      store.set({ tierError: e.message });
      messages.push(e.message);
    }
  }

  const menu = createQualityMenu({ cfg, quality, store, onChoose: (c) => chooseQuality(c) });
  const render = () => menu.render();
  render();

  // Frühe Geräteprobe im Worker, damit die Karte auch bei Software-Rendering nicht hängt
  (window.requestIdleCallback ?? ((fn) => setTimeout(fn, 300)))(() => {
    if (quality.detected) return;
    quality.detectEarly().then(() => { if (quality.detected) render(); }, (err) => {
      console.error(err);
      toast(`Geräteprüfung fehlgeschlagen: ${err.message}. Sie wird beim Laden von 3D wiederholt.`, 6000, true);
    });
  }, { timeout: 1500 });

  function ensureDevice() {
    if (!quality.detected) { quality.detect(); render(); }
    if (quality.device.webgl2) return true;
    toast(NO_WEBGL, 4000, true);
    return false;
  }

  // ---------------------------------------------------------------- Ansicht öffnen
  // current: false, sobald der Nutzer inzwischen etwas anderes gewählt hat
  async function open(kind, options = {}, current = () => true) {
    if (manager.job) {
      if (manager.job.kind === kind && !manager.job.ac.signal.aborted) {
        toast(`${kind === 'scan' ? 'Der Scan' : MODEL_NAME[kind]} wird gerade geladen – „Abbrechen“ in der Ladekarte beendet das.`, 3000);
        return manager.job.done;
      }
      await manager.cancelJob();
      if (!current()) return false;
    }
    if (manager.kind === kind) return true;
    if (!ensureDevice()) return false;
    return kind === 'scan' ? openScan(options.tierId) : openModel(kind);
  }

  async function openModel(kind) {
    const job = manager.startJob(kind);
    const { ac } = job;
    let ok = false;
    // Das Modell ist meist in Sekundenbruchteilen da: Karte erst zeigen, wenn es länger dauert
    const slow = setTimeout(() => card.show(`${MODEL_NAME[kind]}-Modell wird aufgebaut …`, { cancel: () => ac.abort() }), 300);
    try {
      await app.house.ready;
      const entry = await manager.build(kind, { signal: ac.signal, onProgress: (p) => typeof p === 'string' && card.text(p) });
      released(manager.activate(entry));
      card.hide();
      ok = true;
    } catch (err) {
      if (err.name === 'AbortError') card.hide();
      else {
        console.error(err);
        card.error(err.message, {
          title: `Die ${MODEL_NAME[kind]}-Ansicht konnte nicht geladen werden.`,
          retry: () => open(kind),
          stay: ['Schließen', () => {}],
        });
      }
    } finally {
      clearTimeout(slow);
      job.finish(ok);
    }
    return ok;
  }

  async function openScan(tierId) {
    if (state.tierError && !tierId) { toast(state.tierError, 6000, true); return false; }
    const tier = tierId ? quality.byId(tierId) : quality.tier;
    const isolated = state.scope === 'house';
    const conn = navigator.connection;
    if ((conn?.saveData || /^(slow-2g|2g|3g)$/.test(conn?.effectiveType ?? ''))
      && !confirm(isolated ? 'Das isolierte Hausmodell herunterladen?' : `Der Scan lädt ${MB(tier.bytes)} MB herunter. Fortfahren?`)) return false;
    if (quality.cls === 'software') toast('Kein Grafikprozessor erkannt (Software-Rendering) – 3D wird sehr langsam sein.', 6000, true);

    const job = manager.startJob('scan');
    const { ac } = job;
    const run = scanJob = { job, tier, next: null, retarget: false };
    card.show('Scan-Programm wird geladen …', { cancel: () => ac.abort() });
    let ok = false, restart = null, after = null;
    try {
      await app.house.ready;
      ac.signal.throwIfAborted();
      if (!isolated) card.phase2(tier);
      const entry = await manager.build('scan', {
        tier, signal: ac.signal,
        onProgress: (phase, got, total) => card.progress(phase, got, total, tier),
      });
      store.set({ tier3d: hasSplat(entry.view, state.scope) ? tier : null });
      released(manager.activate(entry));
      card.hide();
      const view = entry.view;
      if (state.scope === 'house') view.focusHouse();
      app.measure.warmPicker();
      after = run.next;
      ok = true;
    } catch (err) {
      if (err.name === 'AbortError') {
        card.hide();
        if (run.retarget && run.next && !job.leaving) restart = run.next;
        else toast('Laden des Scans abgebrochen.');
      } else {
        console.error(err);
        // Kontextverlust während des Ladens: die Ansicht hat alles freigegeben, die alte bleibt aktiv
        const low = cfg.splats.tiers[0];
        const lost = err.name === 'ContextLostError';
        card.error(err.message, {
          title: lost ? 'Die 3D-Ansicht wurde beim Laden vom Gerät beendet.' : 'Der Scan konnte nicht geladen werden.',
          retry: () => open('scan', { tierId }),
          low: lost && tier.id !== low.id ? () => reopenLow(low) : null,
          lowLabel: `Mit Stufe „${low.label}“ laden`,
          stay: ['Schließen', () => {}],
        });
      }
    } finally {
      scanJob = null;
      job.finish(ok);
    }
    if (restart) return open('scan', { tierId: restart.id });
    if (after && after !== state.tier3d && manager.kind === 'scan') await switchTier(after, state.tier3d);
    return ok;
  }

  // Beim Verlassen des Scans: sagen, ob der Speicher frei wurde
  function released(errors, from = null) {
    if (errors.length) { toast(`3D-Speicher nicht vollständig freigegeben: ${errors.join('; ')}`, 8000, true); return; }
    if (from !== 'scan') return;
    store.set({ tier3d: null, pickState: 'idle', pickError: null });
    // Das Scan-Programm (Spark-Worker, WASM-Speicher) bleibt bis zum Neuladen geladen – auf Handys spürbar
    if (app.coarse) toast('Scan geschlossen. Ein Teil des Speichers bleibt bis zum Neuladen belegt.', 7000, false, { label: 'Seite neu laden', fn: () => location.reload() });
    else toast('3D-Speicher freigegeben.', 2000);
  }

  // ---------------------------------------------------------------- Qualität
  // Eine Wahl während des Ladens wird nie still verworfen: andere Datei → Laden abbrechen und mit der
  // neuen Stufe neu starten; gleiche Datei → nach dem Laden anwenden.
  async function chooseQuality(choice) {
    const before = { choice: quality.choice, forced: quality.forced };
    quality.forced = null;
    const err = quality.set(choice);
    if (err) storageProblem('qualitaet', err, `Die Qualitätswahl wird nicht gespeichert: ${err.name} – nach dem Neuladen gilt wieder „Automatisch“.`);
    render();
    const tier = quality.tier;
    if (scanJob) { retarget(tier); return; }
    // Lädt gerade 2,5D oder 3D, erst abwarten: Bleibt es beim Scan, wird dort gewechselt
    while (manager.job) await manager.job.done;
    const view = manager.view;
    if (manager.kind !== 'scan' || (state.scope === 'house' && !hasSplat(view, state.scope))) return;
    if (tier === state.tier3d && hasSplat(view, state.scope)) return;
    await switchTier(tier, state.tier3d, before);
  }

  function retarget(tier) {
    const run = scanJob;
    if (tier === run.tier) { run.next = null; toast(`Qualität „${tier.label}“ wird bereits geladen.`, 2200); return; }
    run.next = tier;
    if (sameFile(tier, run.tier)) { toast(`Qualität „${tier.label}“ wird nach dem Laden angewendet (gleiche Datei).`, 2600); return; }
    toast(`Qualität „${tier.label}“: Laden wird mit dieser Stufe neu gestartet.`, 3000);
    run.retarget = true;
    run.job.ac.abort();
  }

  // Gemerkte Wahl auf die tatsächlich geladene Stufe zurücksetzen („Vorherige Stufe laden“)
  function restoreChoice(before) {
    quality.forced = before.forced;
    const err = quality.set(before.choice);
    if (err) storageProblem('qualitaet', err, `Die Qualitätswahl wird nicht gespeichert: ${err.name} – nach dem Neuladen gilt wieder „Automatisch“.`);
    render();
  }

  // tier: Ziel; prev: zuletzt geladene Stufe; before: Qualitätswahl vor dem Wechsel;
  // restore: nach Erfolg die gemerkte Wahl auf `restore` zurücksetzen; toSite: danach Grundstück zeigen
  async function switchTier(tier, prev, before = null, restore = null, toSite = false) {
    if (manager.kind !== 'scan') throw new Error(`switchTier(${tier.id}) außerhalb des Scans`);
    if (manager.job) throw new Error(`switchTier(${tier.id}) während eines laufenden Ladevorgangs`);
    const view = manager.view;
    if (view.lost) { contextLostCard(); return; }
    // Abkürzung nur, wenn das geladene Modell wirklich die zuletzt erfolgreich geladene Stufe ist
    if (!toSite && hasSplat(view, state.scope) && view.tier === state.tier3d && state.tier3d && sameFile(state.tier3d, tier)) {
      card.hide();
      await view.setTier(tier);
      store.set({ tier3d: tier });
      if (restore) restoreChoice(restore);
      toast(`Qualität „${tier.label}“.`, 1800);
      return;
    }
    const job = manager.startJob('scan');
    const { ac } = job;
    const run = scanJob = { job, tier, next: null, retarget: false };
    card.show(toSite ? 'Grundstück wird geladen …' : 'Qualität wird gewechselt …', { cancel: () => ac.abort() });
    card.phase2(tier);
    let restart = null, after = null, ok = false;
    try {
      await view.setTier(tier, { signal: ac.signal, onProgress: (ph, got, total) => card.progress(ph, got, total, tier) });
      if (manager.view !== view) throw new Error('Scan wurde während des Wechsels geschlossen');
      store.set({ tier3d: tier });
      if (restore) restoreChoice(restore);
      card.hide();
      if (toSite) app.actions.applyScope('site');
      app.profileSync(true);
      app.drawing.dirty();
      app.measure.updateHint();
      if (app.coarse && prev && tier.count < prev.count) {
        toast(`Qualität „${tier.label}“ geladen.`, 9000, false, { label: 'Für vollständige Speicherfreigabe Seite neu laden', fn: () => location.reload() });
      }
      after = run.next;
      ok = true;
    } catch (err) {
      if (manager.view !== view || job.leaving) {
        // Scan wird verlassen: keine Fehlerkarte über der neuen Ansicht
        if (err.name === 'AbortError') console.info(`Qualitätswechsel auf „${tier.id}“ abgebrochen, weil der Scan verlassen wird.`);
        else console.error(err);
        card.hide();
      } else if (err.name === 'ContextLostError') {
        console.error(err);
        contextLost();
      } else if (err.name === 'AbortError' && run.retarget && run.next) {
        restart = run.next;
      } else if (state.scope === 'house' && !prev) {
        if (err.name === 'AbortError') card.hide();
        else card.error(err.message, { title: 'Das Grundstück konnte nicht geladen werden.', retry: returnToSite, stay: ['Beim Haus bleiben', () => {}] });
        view.updateSceneStatus?.();
      } else {
        console.error(err);
        app.status('Scan · kein Modell geladen');
        const msg = err.name === 'AbortError' ? 'Qualitätswechsel abgebrochen – die vorherige Stufe ist bereits freigegeben.' : err.message;
        card.error(msg, {
          title: 'Der Scan konnte nicht geladen werden.',
          retry: () => switchTier(tier, prev, before, restore, toSite),
          prev: prev && prev !== tier ? () => switchTier(prev, prev, null, before ?? { choice: prev.id, forced: null }) : null,
          stay: ['Zum Plan', app.actions.toPlan],
        });
      }
    } finally {
      scanJob = null;
      job.finish(ok);
    }
    if (restart) { card.hide(); return switchTier(restart, prev, before, restore, toSite); }
    if (after && after !== state.tier3d) return switchTier(after, state.tier3d);
  }

  // Zurück vom isolierten Haus zum Grundstück, wenn der Splat noch nie geladen wurde
  async function returnToSite() {
    if (manager.kind !== 'scan') return;
    if (hasSplat(manager.view, 'house') || manager.view.mesh) { app.actions.applyScope('site'); return; }
    if (manager.job) return;
    await switchTier(quality.tier, null, null, null, true);
  }
  const needsSplat = () => manager.kind === 'scan' && 'mesh' in manager.view && !manager.view.mesh;

  // ---------------------------------------------------------------- Kontextverlust
  function contextLostCard() {
    const low = cfg.splats.tiers[0];
    card.error('Die 3D-Ansicht wurde vom Gerät beendet (WebGL-Kontext verloren, vermutlich zu wenig Grafikspeicher).', {
      title: 'Die 3D-Ansicht wurde beendet.',
      stay: ['Zum Plan', app.actions.toPlan],
      // Die Wahl „Niedrig“ wird gemerkt, damit Knopf und nächstes Laden dazu passen
      low: () => reopenLow(low),
      lowLabel: `Mit Stufe „${low.label}“ neu laden`,
    });
  }
  // 2,5D und 3D haben keine Qualitätsstufen: neu aufbauen oder zurück zum Plan
  function modelLostCard(kind) {
    card.error('Die Grafik wurde vom Gerät beendet (WebGL-Kontext verloren, vermutlich zu wenig Grafikspeicher). Der Plan funktioniert auch ohne 3D-Grafik.', {
      title: `Die ${MODEL_NAME[kind]}-Ansicht wurde beendet.`,
      retry: async () => { await app.actions.toPlan(); await open(kind); },
      stay: ['Zum Plan', app.actions.toPlan],
    });
  }
  function contextLost(entry = manager.active) {
    // Während des Ladens scheitert create() selbst (Fehlerkarte oben)
    if (entry !== manager.active) return;
    manager.job?.ac.abort();
    if (entry.kind !== 'scan') { modelLostCard(entry.kind); return; }
    app.status('3D · vom Gerät beendet');
    contextLostCard();
  }
  async function reopenLow(low) {
    await app.actions.toPlan();
    quality.forced = null;
    restoreChoice({ choice: low.id, forced: null });
    await open('scan');
  }

  return {
    quality, open, released, chooseQuality, returnToSite, needsSplat, contextLost,
    messages,
    hideCard: () => card.hide(),
  };
}
