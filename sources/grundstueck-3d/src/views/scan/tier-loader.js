// Laden einer Qualitätsstufe: Download mit Byte-Prüfung, Entpacken, Anzahl-Prüfung.
import { SplatMesh } from '@sparkjsdev/spark';
import { MB } from '../../core/format.js';
import { contextLostError } from './context-loss.js';

// Signal, das abbricht, sobald eines der beiden abbricht (AbortSignal.any fehlt in Safari < 17.4)
export function eitherSignal(a, b) {
  if (!a) return b;
  const ac = new AbortController();
  for (const s of [a, b]) {
    if (s.aborted) { ac.abort(s.reason); break; }
    s.addEventListener('abort', () => ac.abort(s.reason), { once: true, signal: ac.signal });
  }
  return ac.signal;
}

async function download(base, tier, signal, onProgress) {
  const url = `${base}scene/${tier.file}?v=${tier.hash}`;
  const r = await fetch(url, { signal });
  if (!r.ok) throw new Error(`${tier.file}: HTTP ${r.status}`);
  // Server mit SPA-Rückfall liefern für fehlende Dateien index.html mit 200
  if (/text\/html/i.test(r.headers.get('content-type') ?? '')) {
    r.body?.cancel();
    throw new Error(`${tier.file}: Der Server lieferte eine HTML-Seite statt der Modelldatei (Datei fehlt?)`);
  }
  const bytes = new Uint8Array(tier.bytes);
  let got = 0;
  const reader = r.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (got + value.length > tier.bytes) {
      reader.cancel();
      throw new Error(`Datei ${tier.file} unvollständig oder abweichend: mehr als ${MB(tier.bytes)} MB`);
    }
    bytes.set(value, got);
    got += value.length;
    onProgress?.('download', got, tier.bytes);
  }
  if (got !== tier.bytes) throw new Error(`Datei ${tier.file} unvollständig oder abweichend: ${MB(got)} statt ${MB(tier.bytes)} MB`);
  return bytes;
}

// Liefert ein geprüftes, ausgerichtetes SplatMesh (noch nicht in der Szene). lost: Promise, das bei
// Kontextverlust verworfen wird – Spark würde sonst nie fertig.
export async function loadSplatMesh({ base, tier, transform, signal, onProgress, lost }) {
  let bytes = await download(base, tier, signal, onProgress);
  onProgress?.('decode');
  // Spark behält das Options-Objekt (Closure des Generators): die Dateibytes danach dort lösen,
  // sonst bleiben sie für die ganze Sitzung im Speicher.
  const meshOpts = { fileBytes: bytes, fileType: 'pcsogszip', extSplats: tier.ext, editable: false, raycastable: false };
  bytes = null;
  const mesh = new SplatMesh(meshOpts);
  mesh.maxSh = tier.render.maxSh; // vor dem ersten Rendern
  mesh.quaternion.fromArray(transform.quaternion);
  mesh.position.fromArray(transform.position);
  mesh.scale.setScalar(transform.scale);
  mesh.updateMatrixWorld(true);
  try {
    try {
      await Promise.race([mesh.initialized, lost.promise]);
    } finally {
      meshOpts.fileBytes = null;
    }
    if (lost.is()) throw contextLostError();
    if (signal?.aborted) throw new DOMException('3D-Laden abgebrochen', 'AbortError');
    const n = (mesh.extSplats ?? mesh.packedSplats)?.numSplats;
    // Ein abgebrochenes oder falsches Modell darf nie unter der Bezeichnung der Stufe stehen
    if (n !== tier.count) throw new Error(`${tier.file}: ${n} Splats geladen, scene.json erwartet ${tier.count}`);
  } catch (err) {
    mesh.dispose();
    throw err;
  }
  return mesh;
}
