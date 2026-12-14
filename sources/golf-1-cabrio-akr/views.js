function renderBoard(){
 function b(k){
   const enabled=boxPins(k).length>0;
   return `<button class="plug" data-plug="${k}" aria-label="Steckplatz ${k}${enabled?'':' ohne zugeordnete Kontakte'}" aria-pressed="${k===plug}" ${enabled?'':'disabled'}><b>${k}</b>${boxes[k]?socket(k,'',true):''}</button>`;
 }
 const part=(s,caption)=>'<span class="cap">'+caption+'</span>'+s.split(' ').map(b).join('');
 return `<div class="board"><div class="boardgrid">
 ${part('A1 A2 B C D E F','Obere Reihe · links')+part('G1 G2 H1 H2 J 30','Obere Reihe · rechts')}<div class="plugsmall">${b('Z1')+b('30B')}</div>
 ${part('K L M N P Q R','Untere Reihe · links')+part('S T U1 U2 V W X','Untere Reihe · rechts')}
 </div><div class="spaced" style="margin-top:11px"><div class="row"><button class="btn" aria-pressed="${plug==='Z2'}" data-plug="Z2">Z2 · Masse</button><button class="btn" aria-pressed="${plug==='Y'}" data-plug="Y">Y · Klemme 30</button></div><small>Einzelkontakte separat · blass = ohne Planinhalt</small></div></div>`;
}
function showPlugs(to=''){
 if(!boxPins(plug).includes(sel))sel=boxPins(plug)[0];
 const [n,cols,name,color]=boxes[plug];
 $('plugs').innerHTML=frontView()+`<div class="card"><div class="sectiontitle"><h2>CE2 · Rückseite</h2><p>Blick auf die Anschlüsse der ausgebauten ZE. Die Lage ist schematisch. Direkt am Gehäuse die eingeprägten Zeichen prüfen. Die Kabelseite des Gegensteckers kann spiegelverkehrt erscheinen.</p></div>
 ${renderBoard()}
 <div style="padding:12px 16px" class="small">Farben helfen beim Suchen. Maßgeblich sind Steckerkennung und Kammernummer. Ein hier fehlender Kontakt kann im Fahrzeug belegt sein.</div></div>
 <div class="split" id="plugdata"><div class="card"><div class="subheader"><h3>${plug} · ${name}</h3><span class="small">${color?color+' · '+n+'-fach · ':''}${boxPins(plug).length} Kontakte im Plan</span></div>${table(boxPins(plug),'plug')}</div>
 <div class="card inspector" aria-live="polite" id="plugdetail">${inspector(sel,'plug')}</div></div>
 <div class="card tabcard" id="ki"><h2>Golf 1 · T14</h2><p>Hauptstecker des Originalinstruments. Die Kontakte sind numerisch sortiert, die Darstellung zeigt keine Steckrichtung. Wähle eine Funktion für den zugehörigen Stromlauf.</p>
 <div class="ki">${tacho.map(([name,id,key],i)=>`<button ${key?'data-jump="'+key+'" data-pin="'+id+'"':'disabled'}><b>${i+1}</b><span>${name}</span><code>${id||'offen'}</code></button>`).join('')}</div>
 <p class="safety"><b>T14/5</b> &nbsp; Drehzahlsignal des AKR erst nach Prüfung der Signalform und der Öldruckwarnung zuordnen. T14/8 und T14/10 hängen von der Instrumentenausstattung ab.</p>
 </div>`;
 if(to){const el=$(to);if(el.getBoundingClientRect().top<0||el.getBoundingClientRect().bottom>innerHeight)el.scrollIntoView({block:'nearest'});}
}
const ref=[
 ['Volkswagen Classic Parts · 357 937 039','https://www.volkswagen-classic-parts.com/catalog/de_de/part/357937039','Referenzteil für Golf 4 Cabrio, Modelljahre 1999 bis 2002. Die eingeprägte Teilenummer des vorhandenen Kastens steht noch aus.'],
 ['Volkswagen Classic Parts · Blink-Warnlicht-Relais','https://www.volkswagen-classic-parts.com/catalog/de_de/part/1E0953227','Das spätere 1E0 953 227 ist ab 1E-X-024 000 gelistet. Der Spender liegt davor. Daraus folgt noch keine vollständige Schalterbelegung.'],
 ['VW-Stromlaufpläne · Verzeichnis Golf 4 Cabrio 1V','https://dms.kfz-verlag.de/pub/more_downloads/vw-golfcabrio-1v-0039.pdf','Themen und Blattnummern der AKR- und Karosseriepläne. Das frei einsehbare Verzeichnis enthält keine vollständigen Einzelschaltbilder.'],
 ['Stromlaufpläne · Register als Webseite','https://www.originalanleitungen.de/vw-golf-cabrio-95-02-stromlaufplaene-schaltplaene-komplett','Im Inhaltsverzeichnis stehen für AKR die Nummern 028 und 044. Die Datumsgrenzen des konkreten Plans sind separat zu prüfen.'],
 ['VW · Einbauorte, Sicherungen und Relais','https://www.originalanleitungen.de/mwdownloads/download/link/id/5837#page=4','Auszug Golf/Vento, Ausgabe 06.99, Einbauorte Nr. 1/2. CE2-Sicherungsplätze mit Ausnahme für den Cabrio-Blinkkreis ab 10/98.'],
 ['Golf 1 Wiki · Fahrgestellnummer','https://golf1wiki.de/index.php/Fahrgestellnummer','Modelljahrcodes K und X. Beide Nummern wurden nur zur Einordnung der Fahrzeugunterlagen herangezogen.'],
 ['Golf 1 Wiki · RE-Motor','https://golf1wiki.de/index.php/Technische_Daten_1.6er_Motoren','Der 1,6-l-RE hat 53 kW und einen 2E2-Vergaser.'],
 ['Golf 1 Wiki · Stecker des Kombiinstruments','https://golf1wiki.de/index.php/Steckerbelegung_Golf_1_Kombiinstrument','Vergleich für den 14-poligen Hauptstecker. Instrumentenausführung und Ausstattung am 1989er prüfen.'],
 ['Golf 1 Wiki · Sicherungen ab 08/82','https://golf1wiki.de/index.php/Sicherungstabelle','CE1-Funktionsgruppen und Sicherungsplätze für das Golf 1 Cabrio.'],
 ['Golf 1 Wiki · Vergleichsplan ab 08/89','https://golf1wiki.de/index.php/Stromlaufplan_Golf_1_Cabrio,_Motorkennbuchstabe_2H','Zum Abgleich der Karosserieleitungen eines späteren Golf 1 Cabrios. Es handelt sich um den 2H, der Motorstromlauf ist hier nicht auf den RE übertragen.'],
 ['Cabby Info · Stecker der späten ZE','https://cabby-info.com/files/electrical/ElectricalSystem.pdf#page=10','Seiten 10 bis 14 als Gegenprüfung für CE1. Marktbedingte Unterschiede, etwa beim Standlicht, sind möglich.'],
 ['A2Resource · CE1','https://a2resource.com/electrical/CE1.html','Funktionsvergleich der alten Stecker am Golf 1 Cabrio, ergänzt um die europäischen Lichtzweige.'],
 ['A2Resource · CE2','https://a2resource.com/electrical/CE2.html','Allgemeine Kontaktfunktionen, Relais- und Sicherungszuordnung. Die Tabelle deckt mehrere VW-Modelle ab.'],
 ['Cabrio 1V7 · Ansicht Mehrfachstecker','https://charm.li/Volkswagen/2000/Cabrio%20%281V7%29%20L4-2.0L%20%28ABA%29/Repair%20and%20Diagnosis/Locations/Fuse%20and%20Fusible%20Link%20Locations/Fuse%2FRelay%20Panel/Multi-Pin%20Connector%20Wiring/','Anordnung und Nummerierung der CE2-Stecker, Zeichnung 97-3001. US-Vergleichsfahrzeug mit ABA, keine Quelle für AKR-Pins.'],
 ['Cabrio 1V7 · Lichtzweige, Blatt 08/12','https://charm.li/Volkswagen/2000/Cabrio%20%281V7%29%20L4-2.0L%20%28ABA%29/Repair%20and%20Diagnosis/Diagrams/Electrical%20Diagrams/Power%20and%20Ground%20Distribution/Diagram%2008%2F12%20%28Track%20141-154%29/','Abgleich der CE2-Pfade für das Fahrlicht an einer anderen Marktversion. Abweichende Sicherungswerte anderer Verbraucher sind keine Umbauvorgabe.'],
 ['AKR · Komponenten und Steckverbindungen 1998','https://portal-diagnostov.com/en/2021/01/24/6625755-vw-golf-1998-2-0-l-85-kw-simos-engine-code-akr-wiring-diagrams-pin-con/','Simos, Pumpenrelais, Wegfahrsicherung und Motorstecker laut Bauteilverzeichnis. Die Bildervorschau erlaubt keine vollständige Pinprüfung.'],
 ['AKR · Komponenten und Steckverbindungen 1999','https://portal-diagnostov.com/en/2021/01/24/6625767-vw-golf-1999-2-0-ltr-85-kw-simos-engine-code-akr-wiring-diagrams-pin-c/','Weitere AKR-Ausführung mit J361, J362, J363, J17, T28a und T68. Der Kabelbaum entscheidet über die konkrete Belegung.'],
 ['ADAC · Batterie abklemmen','https://www.adac.de/rund-ums-fahrzeug/reparatur-pflege-wartung/wartung-inspektion/autobatterie-wechseln/','Vorgehen und Vorsichtsmaßnahmen bei Arbeiten an der Fahrzeugbatterie.'],
 ['Fluke · Durchgangsprüfung','https://www.fluke.com/de-de/mehr-erfahren/blog/digitalmultimeter/anleitung-zum-pruefen-auf-durchgang','Spannungsfreier Leitungsabgleich mit dem Multimeter.']
];
function notes(){
 $('notes').innerHTML=`<div class="card tabcard prose"><h2>Fahrzeugstand und Umbau</h2>
 <p>Der Golf 1 behält sein Kombiinstrument, die Schalter und die Karosserieleitungen. Der Spender liefert den AKR, seinen Motorkabelbaum und die Zentralelektrik. Die CE2 ersetzt die CE1.</p>
 <div class="intro"><div><h3>Golf 1 Cabrio · Typ 155</h3><p>Modelljahr 1989, vorher RE, 1,6 l mit 53 kW (72 PS). Das Typenschild bestätigt Typ und Modelljahr. CE1 mit 22 Flachsicherungen und das 14-polige Instrument sind Annahmen für den Serienstand.</p></div>
 <div><h3>Golf 4 Cabrio · Typ 1E</h3><p>Erstzulassung Juli 1998, Modelljahr 1999, 1.984 cm³ und 85 kW (115 PS). Der Motorkennbuchstabe AKR stammt aus der Fahrzeugangabe. Im Fahrzeugschein ist er nicht separat ausgewiesen. Die frühe Blinkervariante ist zugrunde gelegt.</p></div></div>
 <div class="safety"><b>Arbeitsentwurf für den Leitungsvergleich.</b> Die Pläne zeigen ausgewählte Strompfade, keine vollständige Einbau- oder Einschaltfreigabe. Querschnitte, Sicherungswerte, Leitungsverbindungen im Fahrzeug und der konkrete AKR-Ausführungsstand sind nicht geprüft.</div></div>
 <div class="intro"><div class="card tabcard prose"><h3>So liest du den Plan</h3>
 <p>Von oben nach unten lesen. Ein Punkt kennzeichnet die Verzweigung. Die Kontaktbezeichnung im Rahmen gehört zur neuen ZE. Darunter steht die alte Position derselben Funktion. Die blaue Markierung verfolgt den gewählten Zweig und zeigt keinen gemessenen Stromfluss.</p>
 <p>Im 3D-Modell kannst du das Bauteil durch Ziehen drehen. Mit zwei Fingern oder dem Mausrad zoomst du. Die räumliche Aufteilung zeigt Funktionsgruppen. Leitungswege, Steckerformen und Einbauorte sind vereinfacht. Die 3D-Ansicht und der 2D-Plan nutzen dieselbe Kontakttabelle.</p>
 <p><b>A1/1</b> bedeutet Stecker A1, Kammer 1. <b>S1</b> bezeichnet Sicherung 1. <b>S/1</b> ist Kammer 1 am Stecker S. Ein Fragezeichen unterbricht einen noch zu prüfenden Pfad.</p>
 <p>Die Klemmen 30, 15, 50 und 31 stehen für Dauerplus, Zündplus, Startsignal und Masse. X bezeichnet die Entlastung beim Starten. Die Farbmuster sind Suchhilfen aus Vergleichsplänen. Ein fehlender CE1-Eintrag lässt die alte Position offen.</p>
 <p>${flag('Vergleich')} Dieselbe Funktion ist in den Referenzunterlagen auffindbar. Die Eignung am Auto bleibt zu prüfen.</p>
 <p>${flag('Spender')} Diesen Abschnitt möglichst im AKR-Leitungssatz belassen. Die alte Position erklärt nur die bisherige Funktion.</p>
 <p>${flag('prüfen')} Die Ausführung, das Signal oder der Strompfad muss geklärt werden. Auch nach dem Abhaken bleibt das ein Prüfpunkt.</p></div>
 <div class="card tabcard prose"><h3>Vor dem ersten Einschalten</h3>
 <ol><li>Zündung aus, Batterie nach Herstellervorgabe abklemmen, Minus zuerst. Durchgang nur an spannungsfreien, beidseitig getrennten Leitungen messen. Airbag- und Gurtstrafferkreise sind ausgenommen.</li>
 <li>Nummern der beiden ZE, Kontaktseite, Getriebe, Teilenummern von Simos und Kombiinstrument sowie tatsächliche Leitungsenden dokumentieren. Jede Leitung über ihre Funktion identifizieren.</li>
 <li>Den richtigen AKR-Plan anhand der Gültigkeitsangaben auswählen. Pumpenabschaltung, Simos-Versorgung, Diagnose und Wegfahrsicherung als System erhalten. Keine Relais oder Sicherungen überbrücken.</li>
 <li>Querschnitte, zulässige Lasten, Sicherungen, Massebänder, fachgerechte Crimpungen und Scheuerschutz durch eine Kfz-Elektrofachkraft prüfen lassen. Eine Sicherungsnummer bestimmt keinen Amperewert.</li>
 <li>Nach kontrollierter Inbetriebnahme die Bremswarnleuchte, Ölwarnung mit Drehzahlsignal, Ladekontrolle, Kühlung, Pumpenabschaltung, Beleuchtung, Warnblinkanlage, Hupe und Wischerfunktion prüfen lassen. Verdeck, Zusatzausstattung und mechanischer Umbau sind separat zu planen.</li></ol></div></div>
 <div class="card tabcard prose"><h3>Welche VW-Unterlagen dazugehören</h3><p>Die Blattverweise dienen zum Nachschlagen. Im Verzeichnis für das Golf 4 Cabrio stehen zwei AKR-Pläne. Nr. 028 umfasst die Seiten 185 bis 193, Nr. 044 die Seiten 291 bis 299. Der Gültigkeitskopf des vollständigen Plans und der tatsächliche Kabelbaum entscheiden. Eine feste T68-Pinliste wäre mit den verfügbaren Angaben nicht belastbar.</p>
 <p>Für die Karosserie sind Nr. 031 und je nach Verkaufstyp Nr. 057 (1V7) relevant. Nr. 051 beziehungsweise 062 betreffen die Wegfahrsicherung, Nr. 024 die zweistufige Lüftung des Kühlers und Nr. 201 bis 203 die Einbauorte. Die spätere Warnblinkausführung ab 10/98 ist beim originalen Spender nicht angesetzt.</p></div>
 <div class="card tabcard"><h2>Quellen und Beleggrenzen</h2><p>Die Schaltbilder sind eine eigene Zusammenstellung. Die Hauptfunktionen lassen sich ohne Internet ansehen. Für externe Quellen ist eine Verbindung erforderlich.</p>
 <div class="sourcegrid">${ref.map(([t,url,d])=>`<div class="source"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(t)} ↗</a><p>${esc(d)}</p></div>`).join('')}</div></div>`;
}
function step(n){
 const i=(sheets.indexOf(active())+n+sheets.length)%sheets.length;
 $('search').value='';choosePage(sheets[i].key);
}
$('mobile').innerHTML=groups.map(g=>`<optgroup label="${g}">${sheets.filter(s=>s.group===g).map(s=>`<option value="${s.key}">${no(sheets.indexOf(s)+1)} · ${s.title}</option>`).join('')}</optgroup>`).join('');
$('mobile').onchange=e=>choosePage(e.target.value);
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('filter').oninput=renderRows;$('kind').onchange=renderRows;$('search').oninput=menu;
$('search').addEventListener('keydown',e=>{if(e.key==='Enter')$('menulist').querySelector('.item')?.click()});
$('print').onclick=()=>window.print();$('export').onclick=exportCsv;
document.addEventListener('change',e=>{
 const id=e.target.dataset.mark;if(!id)return;
 if(e.target.checked)checked.add(id);else checked.delete(id);save();
 if($('kind').value==='open')renderRows();else $('count').innerHTML=`<small>${$('rows').querySelectorAll('tbody tr').length} von ${Object.keys(wires).length} Kontakten · ${checked.size} abgehakt</small>`;
});
document.addEventListener('keydown',e=>{
 const n=e.target.closest('[data-node]');
 if(n&&(e.key==='Enter'||e.key===' ')){
  e.preventDefault();const id=n.dataset.node;showPin(id,false);
  $('diagram').querySelector('[data-node="'+id+'"]')?.focus({preventScroll:true});
 }
});
document.addEventListener('click',ev=>{
 const el=ev.target.closest('button,[data-node]');if(!el||el.disabled)return;
 const d=el.dataset;
 if(d.view){if(d.view==='plan'){in3=false;write3Hash()}if(d.view==='plugs'&&sel)plug=pos(sel);setView(d.view)}
 else if(d.jump){if(el.closest('#selected3')){model.part='loom';model.detail=false}if(!el.classList.contains('item'))$('search').value='';choosePage(d.jump,d.pin||'',!el.classList.contains('item'))}
 else if(d.node)showPin(d.node,true);
 else if(d.socket){plug=pos(d.socket);sel=d.socket;setView('plugs');if(innerWidth<=760)$('plugdata').scrollIntoView({block:'start'})}
 else if(d.plug){plug=d.plug;sel=boxPins(plug)[0];showPlugs('plugdata')}
 else if(d.choose){
   const id=d.choose;
   if(view==='list'){$('search').value='';choosePage(forPin(id)[0].key,id)}
   else if(view==='plugs'){sel=id;showPlugs('plugdetail')}
   else showPin(id,true);
 }
});
let lastWidth=0;
new ResizeObserver(()=>{const w=$('diagram').clientWidth;if(w&&w!==lastWidth){lastWidth=w;renderDiagram()}}).observe($('diagram'));
window.addEventListener('beforeprint',()=>{
 if(view!=='plan')return;
 if(in3)$('plan').classList.remove('show3');
 renderDiagram();
});
window.addEventListener('afterprint',()=>{if(view==='plan'){sync3();requestAnimationFrame(renderDiagram)}});
setView('plan',false);
open3Link();
