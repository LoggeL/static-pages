// Kontextverlust und Freigabe der Renderer-Listener.
import * as THREE from 'three';

// Kontextverlust: eigener Fehlertyp, damit die App ihn von einem Abbruch durch den Nutzer unterscheidet
export function contextLostError() {
  const e = new Error('Die 3D-Ansicht wurde vom Gerät beendet (WebGL-Kontext verloren, vermutlich zu wenig Grafikspeicher).');
  e.name = 'ContextLostError';
  return e;
}

// three.js verwirft das Auslesen bei verlorenem Kontext ohne Grund (probeAsync: reject()), und Spark reicht
// das aus seiner Sortierung unbehandelt weiter („Uncaught (in promise) undefined“). Dann bleibt die Zusage
// offen: Die Ansicht wird ohnehin verworfen und neu aufgebaut.
export function guardReadback(renderer) {
  const read = renderer.readRenderTargetPixelsAsync.bind(renderer);
  renderer.readRenderTargetPixelsAsync = (...args) => read(...args).catch((err) => {
    if (renderer.getContext().isContextLost()) return new Promise(() => {});
    throw err ?? new Error('Auslesen der Grafikdaten fehlgeschlagen');
  });
}

// three hängt je Renderer beim ersten Gebrauch einen 'dispose'-Listener an jede Textur, Geometrie
// und jedes Material. Spark hält modulweite Objekte (leere Texturen, FullScreenQuad-Geometrie), die
// nie freigegeben werden: Deren Listener hielten jeden alten Renderer samt Canvas und WebGL-Kontext
// am Leben. Deshalb merkt sich jede Ansicht alle während ihrer Lebenszeit angehängten Listener und
// hängt in dispose() die wieder ab, deren Funktion nachweislich zum eigenen Renderer gehört – also
// in einem eigenen Renderaufruf (run) gesehen wurde. So bleiben Listener anderer, gleichzeitig
// lebender Ansichten (2,5D, 3D) unberührt.
const trackers = new Set();
let current = null;
const original = THREE.EventDispatcher.prototype.addEventListener;
THREE.EventDispatcher.prototype.addEventListener = function addEventListener(type, listener) {
  if (type === 'dispose' && trackers.size) {
    current?.own.add(listener);
    for (const t of trackers) t.seen.push([this, listener]);
  }
  return original.call(this, type, listener);
};

export function createDisposeTracker() {
  const t = { seen: [], own: new Set() };
  trackers.add(t);
  return {
    // Eigene Renderaufrufe hier einschließen: Daran erkennt release() die eigenen Listener.
    run(fn) {
      const prev = current;
      current = t;
      try { return fn(); } finally { current = prev; }
    },
    release() {
      trackers.delete(t);
      for (const [target, listener] of t.seen) if (t.own.has(listener)) target.removeEventListener('dispose', listener);
      t.seen.length = 0;
      t.own.clear();
    },
  };
}
