// Texte zu Grundstück, Nachbargebäuden, Kanal und Höhenquelle in der Seitenleiste.
import { NF1, NF2 } from '../core/format.js';
import { $ } from './toast.js';

export const WALL_H = 2.5; // Höhe der Hilfswände an Gebäudeumrissen (nicht aus dem Plan)

export function renderSiteFacts(cfg) {
  const own = cfg.boundaries.filter((b) => b.style !== 'secondary');
  $('bounds-box').hidden = !cfg.boundaries.length;
  if (cfg.boundaries.length) {
    const parts = own.map((b) => `${b.name}${b.area_m2 ? ` (${NF1.format(b.area_m2)} m²)` : ''}`);
    const total = own.reduce((s, b) => s + (b.area_m2 || 0), 0);
    const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} und ${parts[parts.length - 1]}` : parts[0];
    $('bounds-text').textContent = `${list}${own.length > 1 && total ? `, zusammen ${NF1.format(total)} m²` : ''} laut Katasterplan.`
      + ` Lage auf etwa ±${NF1.format(cfg.plan.accuracy_m)} m eingepasst und nur an Flurstück 214 geprüft.`
      + ' Hinweis Flurstück 214: Viewer-Polygon 206,5 m² (digitalisiert); amtliches ALKIS-Attribut 200 m², amtliches Polygon geometrisch 205,9 m². Flurstück 215 (447,7 m²): laut B-Plan private Grünfläche. Kein amtlicher Grenznachweis.';
  }
  const nb = cfg.buildings.length;
  $('buildings-box').hidden = !nb;
  if (nb) {
    const named = cfg.buildings.filter((b) => b.name).map((b) => b.name.replace('Haus ', ''))
      .sort((x, y) => x.localeCompare(y, 'de', { numeric: true })).join(', ');
    $('buildings-text').textContent = `${nb} ${nb === 1 ? 'Gebäudeumriss' : 'Gebäudeumrisse'} laut Katasterplan${named ? ` (${named})` : ''}.`
      + ' Die wahre Gebäudehöhe steht nicht im Plan; außerhalb der Aufnahme ist auch die Geländehöhe nur geschätzt.'
      + ' Bei Strecke und Fläche rastet der Punkt auf Gebäudeecken, Grenzpunkte und Schächte der eingeblendeten Ebenen ein.';
  }
  const sw = cfg.sewer;
  const n = sw.pipes.length;
  const onOwn = sw.pipes.filter((p) => p.own_m > 0);
  $('sewer-text').textContent = `${n} Haltung${n === 1 ? '' : 'en'} laut Kanalplan (${[...new Set(sw.pipes.map((p) => p.dn))].join(', ')})`
    + (onOwn.length ? `, davon ${NF1.format(onOwn.reduce((s, p) => s + p.own_m, 0))} m auf dem Grundstück.` : '.')
    + ' Die Lage erbt die Unsicherheit der Einpassung; vor Erdarbeiten orten lassen. Schächte außerhalb der Aufnahme sind nur der Lage nach eingetragen.'
    + ' Die Breite des Schutzstreifens ist eine Annahme: Verbindlich ist die Vorgabe des Kanalbetreibers (Satzung oder Grunddienstbarkeit).';

  const a = cfg.map.ground.accuracy_m;
  $('ground-text').textContent = `Punkte im Plan bekommen ihre Höhe aus dem Bodenmodell (${NF1.format(cfg.map.ground.cell)}-m-Raster):`
    + ` Boden gemessen ±${NF2.format(a.measured)} m, außerhalb der Aufnahme aus Planhöhen geschätzt ±${NF2.format(a.estimated)} m (90 % der Prüfpunkte).`
    + ' Geschätzte Höhen sind in Liste, Profil und CSV gekennzeichnet. Für Höhen von Mauern, Bäumen und Dächern im Scan messen.';
}

export function renderCorridor(width) {
  $('corr-minus').disabled = width <= 0;
  $('corr-plus').disabled = width >= 6;
  $('corr-value').textContent = `${NF1.format(width)} m`;
}
