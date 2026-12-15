// Qualitätswahl für den Scan: Knopf in der Kopfzeile, Menü mit Stufen, Größe und Splat-Zahl.
import { INT, MB, NF1 } from '../core/format.js';
import { $, escapeHtml } from './toast.js';
import { popover } from './popover.js';

export const NO_WEBGL = '3D ist auf diesem Gerät nicht verfügbar (kein WebGL 2)';

export function createQualityMenu({ cfg, quality, store, onChoose }) {
  const button = $('btn-quality');
  const menu = document.createElement('div');
  menu.id = 'quality-menu';
  menu.className = 'menu quality-menu';
  menu.hidden = true;
  $('app').append(menu);
  button.setAttribute('aria-controls', 'quality-menu');

  function render() {
    const auto = quality.choice === 'auto' && !quality.forced;
    // Vor der Geräteprobe (läuft nach dem ersten Kartenbild) ist die Auto-Stufe noch offen.
    const t = auto && !quality.detected ? null : quality.tier;
    $('quality-label').textContent = `Scan: ${t ? t.label : 'Auto'}`;
    button.title = t ? `Qualität des Scans: ${t.label}${auto ? ` (automatisch: ${quality.autoReason})` : ''}`
      : 'Qualität des Scans: automatisch (Gerät wird noch geprüft)';
    const item = (choice, label, sub, checked) => `<button type="button" role="menuitemradio" aria-checked="${checked}" data-choice="${choice}" tabindex="-1">`
      + `<span class="q-check" aria-hidden="true">${checked ? '✓' : ''}</span><span class="q-main">${label}</span><small>${sub}</small></button>`;
    const rows = [quality.detected ? item('auto', `Automatisch – ${quality.autoTier.label}`, escapeHtml(quality.autoReason), auto)
      : item('auto', 'Automatisch', 'Gerät wird geprüft …', auto)];
    for (const x of cfg.splats.tiers) {
      rows.push(item(x.id, x.label, `${escapeHtml(x.hint)}<br>${MB(x.bytes)} MB · ${INT.format(x.count)} Splats`, !auto && x.id === t.id));
    }
    // Rundung der 16-Bit-Positionen kommt aus scene.json (build_splat_tiers.py: pos_round_mm)
    const packed = cfg.splats.tiers.filter((x) => !x.ext);
    let note = '';
    if (packed.length) {
      const mm = Math.max(...packed.map((x) => x.pos_round_mm));
      const amount = mm >= 10 ? `${NF1.format(mm / 10)} cm` : `${NF1.format(mm)} mm`;
      note = `<p class="q-note">${packed.map((x) => x.label).join('/')}: Positionen mit 16 Bit gespeichert (zusätzliche Rundung bis etwa ±${amount} am Rand der Aufnahme, zur Mitte hin weniger).</p>`;
    }
    menu.innerHTML = `<p class="menu-title">Qualität des Scans</p><div role="menu" aria-label="Qualität des Scans" id="quality-items">${rows.join('')}</div>${note}`;
    scanLabel();
  }

  // Größe am Knopf „Scan“, solange der Splat nicht geladen ist: Der Download soll nicht überraschen
  function scanLabel() {
    const known = quality.detected || quality.forced || quality.choice !== 'auto';
    const small = $('scan-size');
    const btn = document.querySelector('.views [data-view="scan"]');
    const tier = known ? quality.tier : null;
    small.textContent = tier && !store.state.tier3d ? `${Math.round(tier.bytes / 1e6)} MB` : '';
    const noGl = quality.detected && !quality.device.webgl2;
    let title = tier ? `Scan (Aufnahme als 3D-Punktwolke): Stufe „${tier.label}“, ${MB(tier.bytes)} MB` : 'Scan (Aufnahme als 3D-Punktwolke)';
    let blocked = false;
    if (noGl) { title = NO_WEBGL; blocked = true; }
    else if (store.state.tierError) { title = store.state.tierError; blocked = true; }
    btn.title = title;
    btn.setAttribute('aria-disabled', String(blocked));
    for (const b of document.querySelectorAll('.views [data-view="iso"], .views [data-view="3d"]')) {
      b.dataset.title ??= b.title;
      b.title = noGl ? NO_WEBGL : b.dataset.title; // der Klick zeigt den Titel als Meldung
      b.setAttribute('aria-disabled', String(noGl));
    }
  }

  const pop = popover({
    button, menu,
    onOpen: () => { if (!quality.detected) { quality.detect(); render(); } },
  });
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-choice]');
    if (!b) return;
    pop.close(true);
    onChoose(b.dataset.choice);
  });
  menu.addEventListener('keydown', (e) => {
    const items = [...menu.querySelectorAll('[role="menuitemradio"]')];
    const i = items.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    else if (e.key === 'Tab') { pop.close(); return; } // Fokus wandert normal weiter
    e.stopPropagation();
  });
  store.subscribe((changed) => { if (changed.has('tier3d') || changed.has('tierError')) scanLabel(); });

  return { render };
}
