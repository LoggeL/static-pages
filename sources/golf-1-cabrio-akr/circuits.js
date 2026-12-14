const sheets=[];
let group='Motor und Versorgung';
function page(key,title,ref,info,sections,flag=false){
 const tracks=sections.map(([caption,stem,...legs])=>{
   const parse=s=>s?s.split(';').map(txt=>{
    if(wires[txt])return {id:txt,k:'@',t:txt,sub:wires[txt].old?'bisher '+wires[txt].old:'CE2'};
    if(!'+~_!o*>:=^%'.includes(txt[0]))throw Error('Knoten '+txt);
    const [t,sub='']=txt.slice(1).split('|');return {k:txt[0],t,sub};
   }):[];
   return {caption,stem:parse(stem),legs:legs.map(parse)}
 });
 const pins=[...new Set(tracks.flatMap(t=>[...t.stem,...t.legs.flat()].map(p=>p.id)).filter(Boolean))];
 sheets.push({key,group,title,ref,info,tracks,pins,flag});
}
page('feed','Batterie und Masse','031/2 · 057/2 · 201','Die CE2 ersetzt die bisherige ZE. Die beiden P-Leitungen des Golf 1 nach ihrem Ziel unterscheiden. B+ von Anlasser und Generator sowie die Massebänder sind eigene Hochstrompfade. Die Zeichnung zeigt nur den ZE-Zweig.',[
 ['Einspeisung und Rückleitung','','+Batterie +|Klemme 30;!Hauptleitung|Schutz prüfen;Y/3;:Verteilung 30|in der CE2',':ZE-Masse|Klemme 31;Z2;!Massepunkt|prüfen;_Batterie −|Karosserie'],
 ['Massebänder','',':Motor / Getriebe;!Masseband|Zustand prüfen;_Karosserie 31',':Licht und Heck;!Massepunkte|lokal prüfen;_Karosserie 31']
],true);
page('ign','Zündschloss und X-Kontakt','031/2 · 057/2','Am Zündschloss bleiben 15, X und 50 getrennt. Klemme 15 versorgt die Zündung auch beim Anlassen. X entlastet den geschalteten Verbraucherkreis während des Starts. Der Relaiskontakt hat seine eigene Einspeisung.',[
 ['Zündanlassschalter im Golf 1','+Verteilung 30;H1/2','>Zündung 15;H1/4;:Klemme 15|zur CE2','>Entlastung X;H1/3;:X-Steuerzweig|unten'],
 ['Entlastungsrelais J59, Platz 4','',':X-Steuerzweig;=J59 Spule|86 und 85;_Masse 31','+Verteilung 30;>J59 Kontakt|30 und 87;:X-Schiene|zu S5, S6, S9']
]);
page('start','Anlasser','028/2 · 044/2 · 031/2','Die Strecke gilt als Vergleich für ein Schaltgetriebe. Die Getriebeausführung ist offen. Bei Automatik oder vorhandener Startsperre gilt der entsprechende Spenderplan. Alle Sperrfunktionen erhalten. Die Starter-Hauptleitung ist hier nicht dargestellt.',[
 ['Steuerleitung zum Anlasser','','+Klemme 30;H1/2;>Startstellung|Klemme 50;H1/1;:Weiter zu F/1',':Von H1/1;F/1;!Sperrkreis|Getriebe klären;=Magnetschalter|Anlasser B;_Motormasse']
],true);
page('ecu','AKR und Wegfahrsicherung','028/3 bis 6 · 044/3 bis 6 · 051 / 062','Den AKR-Strang mit dem 28-poligen Motorstecker T28a und den zugehörigen Verteilern erhalten. Der Motorcode allein legt die Kontaktbelegung des T68 nicht fest. Für die Wegfahrsicherung das zum Motorsteuergerät passende System mit Lesespule und Transponder einplanen und bei Bedarf fachgerecht anlernen lassen.',[
 ['Versorgung und Startfreigabe, funktional','', '+Klemme 15;G1/4;!AKR-Plan|Versorgung;^J361 Simos|T68', '^Transponder|Schlüssel;!Lesespule|Zuordnung;^J362|Wegfahrsicherung;!Freigabe|zu J361'],
 ['Stromversorgung und Diagnose','', '+Klemme 30;!Schutzpfad|Spenderplan;=J363|Simos-Versorgung;!AKR-Strang|zu J361','^J361|Diagnose;!Diagnoseleitung|Verteiler prüfen;^Diagnosebuchse|Versorgung prüfen']
],true);
page('pump','Kraftstoffpumpe','028/2, 4 · 044/2, 4 · 201','Der RE ist ein Vergasermotor. Die elektrische Einspritzpumpe des AKR braucht einen passenden Pumpenstrang und eine vom Motorsteuergerät gesteuerte Abschaltung. S18, M/2 und die Versorgung über 30B sind Prüfpunkte. Je nach Ausführung kommen Türkontakt oder Unfallsignal hinzu. Diese Zweige nur nach dem gültigen AKR-Plan bewerten. Keine Dauerstrombrücke.',[
 ['J17, Steuer- und Lastkreis getrennt','', '^J361 Simos|AKR;!Steuerausgang|Variante offen;G1/3;=J17 Steuerung|Relaisplatz prüfen','+Klemme 30;!Einspeisung|Spender prüfen;>J17 Kontakt|Pumpenrelais;~S18|CE2-Referenz;M/2;!Pumpenstrang|neu prüfen;*Pumpe G6;M/1;_Masse 31'],
 ['Nur bei passender Ausführung, Eingänge getrennt prüfen','', '>F2|Fahrertür;!TV17|Leitung offen;G2/7;!J17|Variante prüfen','^Unfallsignal|A125;!Spenderplan|044/4 prüfen;:Abschaltung|nicht überbrücken']
],true);
page('cool','Kühlerlüfter','024 · 028/6 · 044/7 · 201','Den Lüfterkreis passend zu Motor, Kühler, Klimaausstattung und Nachlauf auslegen. Der AKR-Plan führt einen zweistufigen Lüfter als eigenes Thema. Den alten RE-Lüfterkreis und dessen Sicherung nicht ungeprüft weiterverwenden.',[
 ['Funktionsübersicht, keine Pinzuordnung','','+Klemme 30;!Sicherungen|Lüfterzweig;^Schaltstufen|nach Ausstattung;*Kühlerlüfter;_Masse 31','%Temperatur|Thermoschalter;!Steuerpfad|Variante prüfen;^Nachlauf / Klima|falls vorhanden']
],true);
group='Golf-1-Instrument';
page('cluster','Tacho und Kontrolllampen','031/3 bis 6 · 057/4 bis 6 · T14','T14 bezeichnet hier ausschließlich den 14-poligen Hauptstecker des Golf-1-Instruments. Die Nummern U1 und U2 gehören zur CE2. Bei der Zündversorgung E/2, die belegten Brücken im Spenderstrang und die Absicherung überprüfen.',[
 ['Versorgung des 14-poligen Golf-1-Instruments','','+Klemme 15;!Schutz prüfen|Einspeisung;E/2;U2/1;:T14/14|Zündung','+Klemme 30;~S21;U2/11;:T14/6|Uhr, falls verbaut'],
 ['Masse und geregelte Beleuchtung','', ':T14/2|Masse;!Masseverlauf|prüfen;U1/10;_Masse 31',':Vom Dimmer|58b;R/4;U1/14;:T14/1|Beleuchtung']
],true);
page('rpm','Drehzahl und Tachowelle','028/3, 7 bis 9 · 044/7 bis 9 · T14','Drehzahl und Geschwindigkeit sind zwei verschiedene Signale. T14/5 erwartet beim Golf-1-Benziner ein Klemme-1-Signal. Die Verträglichkeit mit dem AKR-Signal ist offen. Pegel, Impulse und dynamische Öldruckwarnung prüfen, gegebenenfalls einen passenden Wandler vorsehen. Der Tachoantrieb bleibt mechanisch.',[
 ['Zwei getrennte Signalwege','', '^AKR|Drehzahlsignal;G1/12;U1/6;!Pegel prüfen|ggf. Wandler;:T14/5|Drehzahl','%G22|Getriebegeber;G1/11;U1/11;!Elektrisches|Spendersignal']
],true);
page('oil','Öldruckwarnung','028/7, 8 · 044/7, 8 · T14','Die dynamische Warnung wertet Öldruck und Drehzahl zusammen aus. Beide Schalter nach Kennzeichnung, Schaltdruck und Öffner- oder Schließerfunktion identifizieren. Die Sollschwellen des Golf-1-Instruments am konkreten Teil abgleichen. Warnfunktion vor der Fahrt prüfen lassen.',[
 ['Signale zur dynamischen Öldruckkontrolle','','%F22|untere Schwelle;G2/11;U1/5;!Schalter prüfen;:T14/11|untere Schwelle','%F1|obere Schwelle;G2/10;U1/3;!Schalter prüfen;:T14/9|obere Schwelle']
],true);
page('gauges','Tank und Temperatur','028/2, 4, 8 · 044/3, 9 · T14','Die Geberkennlinien bestimmen die Anzeige. Den Öl- oder Kühlmittelwarnkreis nicht stilllegen. Das Kühlmittelsignal G62 für das Motorsteuergerät bleibt vom Anzeigezweig G2 getrennt. Die Tankanzeige ist unabhängig von der Pumpe.',[
 ['Analoge Gebersignale','','%Tankgeber|Golf 1;M/3;U1/12;!Kennlinie|und Masse;:T14/3|Tankanzeige','%G2|Anzeigegeber;G2/3;U2/9;!Kennlinie|prüfen;:T14/4|Temperatur'],
 ['Tankgeber und Pumpenmasse getrennt prüfen','',':Tankgeber|Rückleiter;!Massebezug|am Golf 1;M/6;:Gebermasse|CE2-Referenz',':Kraftstoffpumpe|Rückleiter;M/1;_Masse 31|Pumpenkreis']
],true);
page('charge','Lade- und Fernlichtkontrolle','028/2 · 044/9 · 031/4 · 057/4 · T14','D+ führt das Signal der Ladekontrolle. B+ am Generator gehört zur separaten Ladeleitung. Die blaue Fernlichtkontrolle wechselt bei CE2 auf die linke Sicherungsseite.',[
 ['Kontrollleuchten im Originalinstrument','',':Generator D+|Klemme 61;F/3;U2/12;:T14/12;oLadekontrolle',':Fernlicht 56a;~S11|links;U2/7;:T14/7;oFernlicht']
]);
page('brakewarn','Bremswarnleuchte','031/5, 7 · 057/5, 7 · CE1 A/15, C/12','Diese Warnung ist vom Bremslicht getrennt. Beim Golf 1 die originale Warnleuchte mit dem Handbremskontakt und der Füllstandswarnung erhalten. E/1 und U2/10 zeigen mögliche Varianten. Die Anschlüsse dürfen nicht allein nach dieser Übersicht verbunden werden. Beide Warnfunktionen einzeln prüfen lassen.',[
 ['Schalter am Behälter und am Handbremshebel','', '>Füllstand|Bremsflüssigkeit;C/1;!Warnkreis|Variante offen','>Handbremse|Schalter;L/6;!Warnkreis|Variante offen'],
 ['Vergleich der Anzeigevarianten','', 'E/1;!Golf 1|Zuordnung offen;oWarnleuchte|Schalttafel','U2/10;!Nur Vergleich|kein T14-Pin;^Instrument|Spender']
],true);
group='Licht und Signale';
page('switch','Lichtschalter','031/13, 16 · 057/16, 18','Erst die Abzweige am Golf-1-Schalter bestimmen. Die Leitungen zwischen Licht- und Lenkstockschalter können bereits im alten Strang verbunden sein. Die Schalterkontakte 56a und 56b führen zu den getrennten Fern- und Abblendlichtzweigen.',[
 ['Originalschalter mit Lichthupe','',':X-Steuerzweig;R/10;>Lichtschalter|E1;R/9;J/2;:Umschalter 56|E4','+Klemme 30;J/4;>Lichthupe|E4;:Fernlicht 56a;J/1;:Zu S11 und S12'],
 ['Standlichtversorgung','+Klemme 30;R/5;>Lichtschalter|E1','R/2;:58L|zu S8','R/6;:58R|zu S7']
]);
page('low','Abblendlicht','031/12, 13 · 057/14, 16 · 201','Die Leitung 56b vom Golf-1-Lenkstockschalter erreicht die CE2 an J/3. Dahinter versorgt S1 die linke und S2 die rechte Lampe. Die alten Kontakte C/5 und C/6 bezeichnen die beiden Leitungen im vorhandenen Frontkabelbaum.',[
 ['Abblendlicht ab Lenkstockschalter','>E4 · Abblendschalter|Ausgang 56b;J/3','~S1|links;A1/1;oLinks · 56b|Scheinwerfer;_Masse 31','~S2|rechts;A2/3;oRechts · 56b|Scheinwerfer;_Masse 31']
]);
page('high','Fernlicht','031/12, 13 · 057/14, 16 · 201','Die Kontrolllampe am Golf-1-Tacho wird im CE2-Vergleich vom linken Zweig versorgt. Den alten Abgriff über die rechte Seite beachten. Zusätzliche Fernscheinwerfer sind im Lastvergleich gesondert zu erfassen.',[
 ['Fernlicht ab Lenkstockschalter','>E4 · Umschalter|Ausgang 56a;J/1','~S11|auch U2/7;A1/6;oLinks · 56a;_Masse 31','~S12|rechts;A2/7;oRechts · 56a;_Masse 31']
]);
page('tail','Stand- und Schlusslicht','031/12, 14 bis 16 · 057/14, 16 bis 18','Bei der CE2 liegt links auf S8 und rechts auf S7. Die Sicherungsnummern sind gegenüber CE1 vertauscht. Stand- und Schlusslicht einer Seite hängen jeweils am selben abgesicherten Zweig.',[
 ['Links','>Lichtschalter 58L;R/2;~S8','A1/4;oVorn links;_Masse 31','K/3;oHinten links;_Masse 31'],
 ['Rechts','>Lichtschalter 58R;R/6;~S7','A2/2;oVorn rechts;_Masse 31','K/2;oHinten rechts;_Masse 31']
]);
page('plate','Kennzeichen und Dimmer','031/8, 16 · 057/17, 18','Der Lichtschalter gibt Klemme 58 an R/7 aus. S3 speist den Zweig zur Kennzeichenleuchte und den Eingang des Dimmers. Die regelbare Beleuchtung 58b separat von 58 und dem Standlicht links und rechts halten.',[
 ['Lichtschalter und Helligkeitsregler','>Lichtschalter 58;R/7;~S3','K/5;oKennzeichen;_Masse 31','R/3;%Dimmer;R/4;:58b|zu U1/14']
]);
page('brake','Bremslicht','031/19 · 057/21','Die CE2 führt Dauerplus über S20 zum Bremslichtschalter und den geschalteten Rückweg über E/3 an K/4. Die konkrete Schalterausführung und eventuelle weitere Anschlüsse des Spenders prüfen.',[
 ['Versorgung und Rückweg über den Schalter','','+Klemme 30;~S20;E/4;>Bremsschalter|F;:Weiter zu E/3',':Vom Schalter F;E/3;K/4;oBremslichter|links und rechts;_Masse 31']
]);
page('reverse','Rückfahrlicht','031/17 · 057/21','Vergleich für Schaltgetriebe mit F4. Bei Automatik ist die Schaltung vom Wählhebel und Sperrkreis abhängig. Am Motorstrang F/6 und F/7 belassen und den Heckzweig separat identifizieren.',[
 ['Rückfahrlicht bei Schaltgetriebe','','+Klemme 15;~S14;F/6;>F4|Getriebe;:Weiter zu F/7',':Von F4;F/7;K/8;oRückfahrlicht;_Masse 31']
],true);
page('turn','Blinker links und rechts','031/12 bis 15 · 057/14 bis 17','Die frühe Variante passt zum Zulassungsdatum und zur Fahrgestellnummer des Spenders. Die linke und rechte Blinkerseite bleiben getrennt. Für die gemeinsame Anzeige des Golf 1 gilt der eigene 49a-Zweig im Blatt Warnblinker.',[
 ['Ausgang links','>Blinkerschalter L;H2/6','A1/2;oVorn links;_Masse 31','K/1;oHinten links;_Masse 31'],
 ['Ausgang rechts','>Blinkerschalter R;H2/4','A2/4;oVorn rechts;_Masse 31','K/7;oHinten rechts;_Masse 31']
]);
page('haz','Warnblinker und 49a','031/13 · 042 · 057/12, 15, 16 · 201','Die frühe Ausführung ist angesetzt. J/4 ist laut allgemeiner CE2-Tabelle ein Prüfpunkt für Dauerplus. Der Golf-1-Warnblinkschalter benötigt auch abgesichertes Dauerplus für den Betrieb bei ausgeschalteter Zündung. Den tatsächlichen 30-Zweig, die Kontakte 49 und 49a sowie die Kontrolllampe gesondert prüfen. B/28 ist die alte Position für 30.',[
 ['Versorgung des Golf-1-Warnblinkschalters','','+Klemme 15;~S17|frühe Referenz;H1/5;:Schalter 15','+Klemme 30;!Sicherung und Pin|am Spender klären;:Bisher B/28;:Schalter 30'],
 ['Blinkgeber und gemeinsames Kontrollsignal', '>Warnblinkschalter|Ausgang 49;J/8;=J2 · Blinkgeber|Platz 6, 49a','H2/8;:Schalter 49a|Blinkerhebel','U2/6;!Signal prüfen;:T14/13|Blinkkontrolle']
],true);
page('fog','Nebelschlussleuchte','031/15, 16 · 057/17, 18','Nur für vorhandene Nebelschlussleuchte. Die Zulässigkeit des Einschaltens, die Kontrolllampe und die Abschaltung mit Anhängersteckdose hängen vom Schalter und von der Ausstattung ab.',[
 ['Schalter und Heckleitung','','!Freigabe und S10|prüfen;>Nebelschalter;P/6;:Zu K/10',':Von P/6;K/10;oNebelschluss;_Masse 31']
],true);
group='Bedienung und Innenraum';
page('wiper','Frontwischer','031/18 · 057/20 · 201','Die beiden Stufen des Golf-1-Wischermotors laufen auf getrennten Leitungen. Der Parkkontakt 53e und seine Versorgung 53a sorgen für das Rückstellen. Die Nummer der Sicherung S5 sagt nichts über den passenden Nennstrom des umgebauten Strangs aus.',[
 ['Versorgung des Hebels und des Endschalters','+X-Schiene;~S5','J/7;:Hebel 53a','S/1;:Motor 53a'],
 ['Langsame und schnelle Stufe','', '>Hebel 53;J/5;=J31|Platz 8;S/2;*Motor 53|langsam','>Hebel 53b;J/10;S/5;*Motor 53b|schnell'],
 ['Rückstellung und Intervall','',':Motor 53e;S/4;J/9;:Hebel 53e','>Intervall;J/6;=J31|Steuereingang'],
 ['Gemeinsamer Massepfad','',':Motor 31;S/3;_Masse 31']
]);
page('wash','Scheibenwaschanlage','031/18 · 057/20, 21','Hier zählt die Ausführung der originalen Frontpumpe. Die Rückleitung am Fahrzeug verfolgen. Die Funktion der Wischautomatik über J31 bei der Prüfung einbeziehen.',[
 ['Frontpumpe','>Waschkontakt|am Lenkstock;H1/8','C/2;*Waschpumpe;!Rückleiter|prüfen','=J31|Waschsignal;:Wischautomatik']
],true);
page('horn','Hupe','031/17 · 057/19','Dargestellt ist die Schaltung mit Relais für das Doppeltonhorn. Der Hupentaster schaltet die Masse des Steuerkreises. Bei anderer Hupenausstattung den Relaisplatz und die vorhandene Rückleitung prüfen.',[
 ['Doppeltonhorn, Steuer- und Lastkreis','', '+Klemme 15;=J4 Spule|Platz 11;H2/1;>Hupentaster;_Masse 31','+Klemme 15;~S13;A1/7;*Signalhorn;A1/8;>J4 Kontakt;_Masse 31']
],true);
page('heat','Gebläse und Heckscheibe','031/3, 7 · 057/3, 7','Die originalen Schalter und Leitungen bleiben für ihre tatsächliche Last ausgelegt. Vor Übernahme Querschnitt und Schutz je Stromkreis prüfen. Bei der Heckscheibe auch den beweglichen Abschnitt im Verdeck kontrollieren.',[
 ['X-Verbraucher','+X-Schiene','~S6;Q/2;>Gebläseschalter;%Vorwiderstand|je nach Stufe;*Gebläse;_Masse 31','~S9;P/2;>Heizschalter;P/3;K/12;%Heizscheibe;_Masse 31']
],true);
page('inside','Innenlicht und Radio','031/8 bis 10 · 057/8, 11, 12','Die CE1 vereinte mehrere Verbraucher hinter S3. Bei der CE2 sind Innenlicht und Radio auf unterschiedliche Sicherungen verteilt. Vorhandene Verzweigungen am Golf 1 identifizieren, damit sich getrennt abgesicherte Kreise nicht gegenseitig speisen.',[
 ['Getrennte Dauerpluszweige','+Klemme 30','~S21;L/7;oInnenlicht;>Türkontakt;_Masse 31','~S22;Q/3;!Abzweige|prüfen;^Radio / Anzünder;_Masse 31']
],true);
const findSheet=key=>sheets.find(p=>p.key===key);
const forPin=id=>sheets.filter(s=>s.pins.includes(id));
const tacho=[
 ['Beleuchtung 58b','U1/14','cluster'],['Masse 31','U1/10','cluster'],['Tankgeber','U1/12','gauges'],['Kühlmittel','U2/9','gauges'],['Drehzahl · Kl. 1','U1/6','rpm'],['Uhr · Kl. 30','U2/11','cluster'],['Fernlicht','U2/7','charge'],['MFA, sofern vorhanden','',''],['Öldruck oben','U1/3','oil'],['Ausstattungsabhängig','',''],['Öldruck unten','U1/5','oil'],['Generator D+','U2/12','charge'],['Blinkkontrolle','U2/6','haz'],['Zündplus 15','U2/1','cluster']
];
