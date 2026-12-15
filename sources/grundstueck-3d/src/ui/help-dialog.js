// Dialog „Bedienung“.
import './dialogs.css';
import { $ } from './toast.js';

const k = (...keys) => keys.map((x) => `<kbd>${x}</kbd>`).join(' ');

function create() {
  const dlg = document.createElement('dialog');
  dlg.id = 'help-dialog';
  dlg.setAttribute('aria-labelledby', 'help-title');
  dlg.innerHTML = `
    <form method="dialog">
      <h2 id="help-title">Bedienung</h2>
      <div class="help-grid">
        <section>
          <h3>Ansichten</h3>
          <ul>
            <li><b>Plan:</b> Lageplan und Grundrisse, startet sofort und ist auf jedem Gerät flüssig</li>
            <li><b>2,5D:</b> gebautes Modell von schräg oben, in Vierteln drehbar</li>
            <li><b>3D:</b> dasselbe Modell frei begehbar, mit Blickpunkten</li>
            <li><b>Scan:</b> die echte Aufnahme des Grundstücks mit dem Hausentwurf; lädt auf Wunsch herunter</li>
            <li>${k('V')} wechselt zwischen Plan und der zuletzt genutzten räumlichen Ansicht</li>
          </ul>
        </section>
        <section>
          <h3>Geschosse und Ebenen</h3>
          <ul>
            <li>Dach bzw. Lageplan, OG, EG, Schnitt: ${k('Umschalt')} + ${k('1')}–${k('4')}</li>
            <li><b>Nur Haus</b> blendet das Grundstück aus</li>
            <li>${k('G')} Grenzen, ${k('B')} Gebäude, ${k('K')} Kanal, ${k('P')} Haus, ${k('R')} Baugrenze</li>
            <li>${k('F')} Haus fokussieren, ${k('L')} Grundriss &amp; Schnitt, ${k('M')} Seitenleiste</li>
          </ul>
        </section>
        <section>
          <h3>Bewegen</h3>
          <ul>
            <li>Plan: ziehen verschiebt, Mausrad oder zwei Finger zoomen, ${k('+')} ${k('−')} zoomen, Pfeile oder ${k('W', 'A', 'S', 'D')} verschieben</li>
            <li>3D und Scan: ziehen dreht, rechte Maustaste oder ${k('Umschalt')} + ziehen verschiebt, Doppelklick setzt den Drehpunkt</li>
            <li>${k('W', 'A', 'S', 'D')} laufen, ${k('Q')}/${k('E')} runter/hoch, ${k('T')} Draufsicht, ${k('H')} Startausschnitt</li>
          </ul>
        </section>
        <section>
          <h3>Messen</h3>
          <ul>
            <li>Werkzeuge ${k('1')}–${k('5')}: Bewegen, Strecke, Fläche, Höhe, Maßstab</li>
            <li>Fläche schließen: Knopf, ${k('Enter')} oder Doppelklick</li>
            <li>${k('⌫')} letzter Punkt, ${k('Esc')} Messung verwerfen</li>
            <li>Strecke und Fläche rasten auf Gebäudeecken, Grenzpunkte und Schächte ein (mit ${k('Alt')} ohne Einrasten)</li>
            <li>Zu jeder Strecke und Höhe gibt es ein Höhenprofil: in der Liste anwählen, mit dem Zeiger darüber fahren</li>
          </ul>
        </section>
      </div>
      <p class="note">Für genaue Maße im Scan möglichst steil von oben und aus der Nähe tippen; bei Bewuchs gibt es keine harte Oberfläche. Messungen bleiben beim Ansichtswechsel und nach dem Neuladen erhalten. Bei Ruckeln im Scan die Qualität „Niedrig“ wählen.</p>
      <menu><button value="ok" class="btn primary">Verstanden</button></menu>
    </form>`;
  $('app').append(dlg);
  return dlg;
}

export function openHelp() {
  const dlg = $('help-dialog') ?? create();
  if (!dlg.open) dlg.showModal();
}
