/* empty css                */import{v as e}from"./main-K6YUL-9f.js";var t=(...e)=>e.map(e=>`<kbd>${e}</kbd>`).join(` `);function n(){let n=document.createElement(`dialog`);return n.id=`help-dialog`,n.setAttribute(`aria-labelledby`,`help-title`),n.innerHTML=`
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
            <li>${t(`V`)} wechselt zwischen Plan und der zuletzt genutzten räumlichen Ansicht</li>
          </ul>
        </section>
        <section>
          <h3>Geschosse und Ebenen</h3>
          <ul>
            <li>Dach bzw. Lageplan, OG, EG, Schnitt: ${t(`Umschalt`)} + ${t(`1`)}–${t(`4`)}</li>
            <li><b>Nur Haus</b> blendet das Grundstück aus</li>
            <li>${t(`G`)} Grenzen, ${t(`B`)} Gebäude, ${t(`K`)} Kanal, ${t(`P`)} Haus, ${t(`R`)} Baugrenze</li>
            <li>${t(`F`)} Haus fokussieren, ${t(`L`)} Grundriss &amp; Schnitt, ${t(`M`)} Seitenleiste</li>
          </ul>
        </section>
        <section>
          <h3>Bewegen</h3>
          <ul>
            <li>Plan: ziehen verschiebt, Mausrad oder zwei Finger zoomen, ${t(`+`)} ${t(`−`)} zoomen, Pfeile oder ${t(`W`,`A`,`S`,`D`)} verschieben</li>
            <li>3D und Scan: ziehen dreht, rechte Maustaste oder ${t(`Umschalt`)} + ziehen verschiebt, Doppelklick setzt den Drehpunkt</li>
            <li>${t(`W`,`A`,`S`,`D`)} laufen, ${t(`Q`)}/${t(`E`)} runter/hoch, ${t(`T`)} Draufsicht, ${t(`H`)} Startausschnitt</li>
          </ul>
        </section>
        <section>
          <h3>Messen</h3>
          <ul>
            <li>Werkzeuge ${t(`1`)}–${t(`5`)}: Bewegen, Strecke, Fläche, Höhe, Maßstab</li>
            <li>Fläche schließen: Knopf, ${t(`Enter`)} oder Doppelklick</li>
            <li>${t(`⌫`)} letzter Punkt, ${t(`Esc`)} Messung verwerfen</li>
            <li>Strecke und Fläche rasten auf Gebäudeecken, Grenzpunkte und Schächte ein (mit ${t(`Alt`)} ohne Einrasten)</li>
            <li>Zu jeder Strecke und Höhe gibt es ein Höhenprofil: in der Liste anwählen, mit dem Zeiger darüber fahren</li>
          </ul>
        </section>
      </div>
      <p class="note">Für genaue Maße im Scan möglichst steil von oben und aus der Nähe tippen; bei Bewuchs gibt es keine harte Oberfläche. Messungen bleiben beim Ansichtswechsel und nach dem Neuladen erhalten. Bei Ruckeln im Scan die Qualität „Niedrig“ wählen.</p>
      <menu><button value="ok" class="btn primary">Verstanden</button></menu>
    </form>`,e(`app`).append(n),n}function r(){let t=e(`help-dialog`)??n();t.open||t.showModal()}export{r as openHelp};