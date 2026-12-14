const wires={};
function leads(block) {
 for (const line of block.trim().split('\n')) {
  const [id,old,name,col,how,tip]=line.trim().split('|');
  if(wires[id]||!tip) throw new Error('Datenfehler '+id);
  wires[id]={id,old,name,col,how,tip};
 }
}
leads(`
Y/3|P|Batterieplus zur ZE|ro|prüfen|Die CE1 hat mehrere rote Einzelkontakte P. Y/3 nur nach Gehäuseprägung und Leitungsziel bestimmen. Die Einspeisung der CE2 am Spender verfolgen. Querschnitt und Hauptabsicherung mit dem gesamten Bordnetz abgleichen.
Z2||Masse der ZE|br|prüfen|Eigener Masseanschluss der CE2. Masseband zur Karosserie und zum Getriebe separat prüfen. Der Anlasserstrom darf nicht über die ZE zurückfließen.
H1/2|P|Zündschloss 30|ro|prüfen|Dauerplus vom Verteiler zum Golf-1-Zündanlassschalter. Die bisherige Leitung an P nach ihrem Ziel unterscheiden.
H1/4|A/8|Zündschloss 15|sw|Vergleich|Geschaltetes Plus für Zündung und Start. Abzweige am Zündschloss und zum Kombiinstrument im Golf-1-Strang erfassen.
H1/3|B/10|Zündschloss X|sw/ge|prüfen|Der X-Kontakt steuert das Entlastungsrelais. Am Golf 1 kann der Lichtschalter im selben Zweig liegen. Die Leitungen einzeln verfolgen.
R/10|B/10|Lichtschalter X|sw/ge|prüfen|Eingang am Lichtschalter. Den vorhandenen Abzweig am X-Kontakt prüfen. H1/3 und R/10 sind zwei Enden desselben Steuerzweigs.
H1/1|B/8|Startsignal 50|ro/sw|prüfen|Vom originalen Zündanlassschalter. Einen vorhandenen Sperrkreis nach Getriebeplan erhalten.
F/1|D/24|Startsignal zum Motor|ro/sw|Spender|Im AKR-Strang belassen. Verlauf zum Magnetschalter oder zur Anlasssperre am Spender prüfen. Die dicke Starterleitung läuft separat.
F/3|C/2|Generator D+|bl|Spender|Den Erregeranschluss am AKR-Generator bis zum Stecker F prüfen. B+ ist die separate Ladeleitung.
U2/12|A/16|Ladekontrolle|bl|Vergleich|Zum Golf-1-Instrument T14/12. Auch die Funktion der Erregerschaltung und das Erlöschen der Kontrolllampe prüfen lassen.
G1/4||Motorversorgung 15|sw|Spender|CE2-Referenz für Klemme 15 im Motorstrang. Abzweige und Sicherungen nach dem passenden AKR-Plan prüfen.
G1/3||Pumpenrelais, Steuerung|ro/ge|prüfen|Allgemeiner CE2-Prüfpunkt für das Steuersignal des Benziners. Die AKR-Ausführung muss am passenden J17-Stromlaufplan bestätigt werden. Keine Spannung einspeisen.
M/2||Plus zur Kraftstoffpumpe|ro/ge|prüfen|CE2-Referenz für den abgesicherten Pumpenausgang. Beim bisherigen Vergaser ist ein passender Pumpenstrang nicht vorausgesetzt. Last, Sicherung und Leitung zusammen auslegen lassen.
M/1||Masse der Pumpe|br|prüfen|Pumpenrückleitung nach Spenderplan prüfen. Nicht mit dem Messkreis der Tankanzeige zusammenlegen.
G1/12|D/26|Drehzahlsignal vom Motor|var.|Spender|Nur Vergleich der Funktionen. D/26 führte das alte Zündsignal. Signalquelle des AKR im Motorstrang identifizieren. Nicht mit Klemme 1 zusammenschalten.
U1/6|B/19|Drehzahl zum Instrument|var.|prüfen|T14/5 am Golf 1 erwartet bei entsprechender Ausstattung Klemme 1. Pegel und Impulszahl des AKR prüfen, gegebenenfalls geeigneten Signalwandler verwenden. Dynamische Öldruckwarnung mitprüfen.
G1/11||Geschwindigkeitsgeber|ws/bl|Spender|G22 gehört zur elektronischen Geschwindigkeitserfassung. Impulsweg und Bedarf des Steuergeräts separat prüfen.
U1/11||Elektronischer Tacho|var.|prüfen|Vergleichspunkt für das Spenderinstrument. Die mechanische Tachowelle des Golf 1 hat keinen elektrischen Anschluss dafür.
G2/10|D/21|Öldruck, obere Schwelle|ge|Spender|F1 und Schaltschwelle am AKR bestimmen. Den Schaltertyp und die Zuordnung zum alten Instrument separat abgleichen.
G2/11|D/1|Öldruck, untere Schwelle|bl/sw|Spender|F22 und seine Schaltlogik am Motor prüfen. Die Kabelfarbe allein genügt nicht zur Unterscheidung.
U1/3|B/15|Öldruckwarnung, oben|ge|prüfen|Golf 1 T14/9. Schwelle und Schaltverhalten mit der dynamischen Öldruckkontrolle des Golf 1 abgleichen.
U1/5|A/4|Öldruckwarnung, unten|bl/sw|prüfen|Golf 1 T14/11. Schaltverhalten und Zuordnung am Motor sowie am Instrument kontrollieren.
G2/3|D/29|Temperaturgeber G2|ge/ro|Spender|Nur der Anzeigezweig des Gebers. Den separaten Eingang G62 der Simos im AKR-Leitungssatz belassen.
U2/9|B/7|Temperaturanzeige|ge/ro|prüfen|Golf 1 T14/4. Kennlinie und Massebezug des Anzeigegebers G2 gegen das Golf-1-Instrument prüfen.
M/3|E/5|Tankgeber|li/sw|prüfen|Golf-1-Tankgeber und dessen Masse identifizieren. Falls der Geber wechselt, Widerstandsbereich mit der Tankanzeige vergleichen.
U1/12|B/3|Tankanzeige|li/sw|Vergleich|Golf 1 T14/3. Das Gebersignal bleibt vom Motor der Kraftstoffpumpe getrennt.
U1/10||Instrumentenmasse|br|prüfen|Golf 1 T14/2. Vorhandenen Massepunkt des Golf 1 mitprüfen. Sensorbezug, Karosseriemasse und Pumpenmasse getrennt betrachten.
U2/11|B/12|Uhr, Dauerplus|ro|Vergleich|Golf 1 T14/6, sofern Uhr oder MFA vorhanden. CE2-Versorgung über S21 prüfen.
U2/1||Instrument, Zündplus|sw|prüfen|Golf 1 T14/14 benötigt Klemme 15. CE2-Einspeisung von U2/1 über E/2 ist ausstattungsabhängig. Nur mit nachgewiesener Absicherung übernehmen.
U1/14|A/1|Skalenbeleuchtung|gr/bl|Vergleich|Zum Instrument T14/1. Die regelbare Beleuchtung und den Dimmerzweig des Golf 1 zusammen prüfen.
U2/7|A/28|Fernlichtkontrolle|bl/ws|Vergleich|Zum Golf-1-Instrument T14/7. Bei CE2 hängt die Anzeige am linken Fernlicht, bei CE1 am rechten.
U2/6|A/17|Blinkkontrolle|bl/ro|prüfen|Golf 1 T14/13 hat eine gemeinsame Kontrolle. Das gemeinsame 49a-Signal nur nach Prüfung des Blinkgebers verwenden. Links und rechts getrennt halten.
R/5|B/23|Lichtschalter 30|ro|Vergleich|Versorgung für Stand- und Schlusslicht am Golf-1-Lichtschalter. Vom X-Eingang unterscheiden.
R/9|A/9|Lichtschalter 56|ws/sw|prüfen|Hauptlicht zum Abblendschalter. Beim Golf 1 den vorhandenen Abzweig zum Lenkstockschalter verfolgen.
J/2||Abblendschalter 56|ws/sw|prüfen|Zuleitung zum Umschalter. Falls Licht- und Lenkstockschalter im Golf-1-Strang direkt verbunden sind, diesen Verlauf berücksichtigen.
J/4|B/13|Lichthupe 30|ro/ge|prüfen|Dauerplus am Umschalter. Die CE2-Vergleichstabelle nennt hier auch den Warnblinkschalter. Die tatsächliche Absicherung beider Zweige am Spender ist offen. Keine Brücke herstellen.
J/3|A/21|Abblendschalter 56b|ge|Vergleich|Eingang von Klemme 56b des Lenkstockschalters. Im CE2-Stromlauf speist er die beiden getrennten Abblendsicherungen S1 und S2.
A1/1|C/5|Abblendlicht links|ge/sw|Vergleich|Leitung zur linken Lampe, Anschluss 56b. Alter Stromkreis über S21. Je nach Kabelbaum ist die Nebenfarbe abweichend.
A2/3|C/6|Abblendlicht rechts|ge|Vergleich|Leitung zur rechten Lampe, Anschluss 56b. Alter Stromkreis über S22.
J/1|B/22|Abblendschalter 56a|ws|Vergleich|Geschaltetes Fernlicht vom Lenkstockschalter. Vorhandene Zusatzscheinwerfer und Leistungsbedarf separat prüfen.
A1/6|C/17|Fernlicht links|ws/sw|Vergleich|Zur linken Lampe 56a. Bisher S10. Bei CE2 liegt die Fernlichtkontrolle auf diesem Zweig hinter S11.
A2/7|C/16|Fernlicht rechts|ws|Vergleich|Zur rechten Lampe 56a. Bisher S9 mit Kontrolllampe. Den alten Abzweig der Kontrolle beachten.
R/2|B/27|Standlichtschalter 58L|gr/sw|Vergleich|Linker Lichtzweig des Golf 1. Die separate Parklichtfunktion am Blinkerhebel prüfen.
R/6|B/26|Standlichtschalter 58R|gr/ro|Vergleich|Rechter Lichtzweig des Golf 1. Die separate Parklichtfunktion am Blinkerhebel prüfen.
A1/4|C/4|Standlicht links|gr/sw|Vergleich|Linke vordere Standlichtlampe. Gemeinsame Absicherung mit dem Schlusslicht links.
A2/2|C/14|Standlicht rechts|gr/ro|Vergleich|Rechte vordere Standlichtlampe. Gemeinsame Absicherung mit dem Schlusslicht rechts.
K/3|E/9|Schlusslicht links|gr/sw|Vergleich|Heckstrang zur linken Schlussleuchte. Vorher S7, CE2 S8.
K/2|E/18|Schlusslicht rechts|gr/ro|Vergleich|Heckstrang zur rechten Schlussleuchte. Vorher S8, CE2 S7.
R/7|A/24|Lichtschalter 58|gr/gn|Vergleich|Eingang von Klemme 58 für Kennzeichen und Dimmer. Links und rechts laufen separat.
K/5|E/1|Kennzeichenleuchte|gr/gn|Vergleich|Zur Kennzeichenbeleuchtung. Den vorhandenen Abzweig für die Kofferraumleuchte am Cabrio prüfen.
R/3|A/26|Versorgung Dimmer|gr|prüfen|Ausgang hinter S3. Lage des Reglers und der Verzweigung im vorhandenen Golf-1-Lichtschalter prüfen.
R/4|A/1|Dimmerausgang 58b|gr/bl|prüfen|Helligkeitsgeregelter Ausgang. A/1 ist im Golf-1-Strang ein gemeinsamer Zweig. Vorhandene Abzweige erhalten und getrennt dokumentieren.
E/4|C/3|Bremslichtschalter, Plus|ro/ge|Vergleich|Vom abgesicherten Ausgang S20 zum Bremslichtschalter. Die zweite Seite des Schalters ist der Rückweg E/3.
E/3|C/1|Bremslichtschalter, Ausgang|ro/sw|Vergleich|Rückweg vom Schalter zum Heckstrang. Zusätzliche Signalleitungen des Spenders nach Ausführung prüfen.
K/4|E/16|Bremslichter|sw/ro|Vergleich|Zum Heckstrang. Beide Bremslichter und gegebenenfalls dritte Bremsleuchte einzeln kontrollieren.
F/6|C/20|Rückfahrschalter, Plus|sw|Spender|Bei Schaltgetriebe Schalter F4 am Getriebe verfolgen. Die CE1 hat zusätzlich D/16 als Abzweig. Spenderstecker F im Motorstrang lassen.
F/7|C/21|Rückfahrschalter, Ausgang|sw/bl|Spender|Schaltgetriebe als Vergleich. Bei Automatik den Wählhebel- und Sperrkreis nach Schaltplan prüfen.
K/8|E/12|Rückfahrleuchten|sw|Vergleich|Leitung zu den Rückfahrleuchten. Vom Bremslichtzweig unterscheiden.
H2/6|A/20|Blinkerschalter links|sw/ws|prüfen|Linker Ausgang des Originalschalters. Parklichtkontakte und Warnblinkfunktion getrennt verfolgen.
H2/4|A/7|Blinkerschalter rechts|sw/gn|prüfen|Rechter Ausgang des Originalschalters. Andere Seite nicht mitverbinden.
A1/2|C/19|Blinker vorn links|sw/ws|Vergleich|Vom linken Blinkzweig zum vorderen Blinker.
A2/4|C/8|Blinker vorn rechts|sw/gn|Vergleich|Vom rechten Blinkzweig zum vorderen Blinker.
K/1|E/6|Blinker hinten links|sw/ws|Vergleich|Linker Blinkzweig zum Heck.
K/7|E/11|Blinker hinten rechts|sw/gn|Vergleich|Rechter Blinkzweig zum Heck.
H1/5|A/13|Blinker, Klemme 15|sw/bl|prüfen|S17 ist nur eine CE2-Referenz für frühe Schaltungen. VW nimmt das Cabrio ab 10/98 ausdrücklich aus. Belegung der Schalter und Sicherung nachweisen.
J/8|A/18|Blinkgeber 49|ws|prüfen|Eingang am Blinkgeber. Warnblinkschalter, mögliche Zusatzrelais und anliegende Klemmen nach Spenderstand vergleichen.
H2/8|A/10|Blinkgeber 49a|sw/ws/gn|prüfen|Gemeinsamer Taktausgang. Das Blinksystem als Einheit mit Warnblinkschalter und Kontrolllampe prüfen lassen.
J/7|B/9|Wischerschalter 53a|sw/gr|Vergleich|Einspeisung des Wischerhebels über S5. Parkstellung und Relaistyp prüfen.
J/5|A/2|Wischerschalter 53|gn|Vergleich|Langsamlauf über die Intervallsteuerung J31. Nicht mit Parkkontakt 53e verwechseln.
J/6|A/12|Intervallkontakt|br/sw|prüfen|Ansteuerung der Intervallfunktion am Golf-1-Hebel, sofern vorhanden. Relaisvariante beachten.
J/10|A/5|Wischerschalter 53b|gn/ge|Vergleich|Schnelle Wischerstufe. Leitung vom Hebel getrennt von der langsamen Stufe prüfen.
J/9|A/6|Parkkontakt zum Hebel|gn/sw|Vergleich|Rückmeldung 53e vom Wischermotor. Ruhestellung vor Inbetriebnahme prüfen.
S/1|D/20|Wischermotor 53a|sw/gr|Vergleich|Versorgung des Endschalters. S/1 bedeutet Stecker S, Kontakt 1. S1 ohne Schrägstrich ist eine Sicherung.
S/2|D/12|Wischermotor 53|gn|Vergleich|Stufe 1, Relaisausgang 53M. Endstellung mitprüfen.
S/3|D/22|Wischermotor 31|br|Vergleich|Masse des Wischermotors. Den Massepfad und die Verzweigung im vorhandenen Strang identifizieren.
S/4|D/17|Wischermotor 53e|gn/sw|Vergleich|Parkkontakt. Die Rückspeisung wechselt mit der Stellung des Wischers.
S/5|D/9|Wischermotor 53b|gn/ge|Vergleich|Schnelle Stufe über den Hebelkontakt, nicht über den Langsamlaufausgang des Relais.
H1/8|A/19|Waschkontakt|gn/ro|prüfen|Waschkontakt am Hebel, mit Ansteuerung der Wischautomatik. Cabrio-Pumpe und Rückleiter prüfen.
C/2|C/9|Waschpumpe vorn|gn/ro|prüfen|Golf 1 Cabrio mit Frontpumpe. Je nach Leitungssatz gibt es unterschiedliche Rückleiter oder eine umpolbare Pumpe. Schaltung vor Anschluss klären.
H2/1|L/4|Hupentaster|br/bl|prüfen|Masseschaltung über den Golf-1-Taster prüfen. Einzel- und Doppelhorn unterscheiden sich.
A1/7|C/13|Hupe, Plus|sw/ge|Vergleich|Abgesicherte Versorgung des Horns. Beim Doppelhorn wird die Masse über J4 geschaltet.
A1/8|C/15|Hupe, geschaltete Masse|br/sw|prüfen|Rückweg des Horns zum Relaiskontakt. CE1-Verbindung über L und B/25 berücksichtigen. Keine pauschale Massebrücke.
Q/2|A/23|Frischluftgebläse|sw/ro|prüfen|Zum originalen Gebläseschalter mit Vorwiderstand. Motorstrom, Leitungsquerschnitt und tatsächliche Absicherung an beiden Fahrzeugen vergleichen.
P/2|A/22|Heckscheibe, Schalterplus|sw/ge|prüfen|Nur bei vorhandener Heckscheibenheizung. Schalterbelastbarkeit und Leitung im beweglichen Verdeck prüfen.
P/3|B/21|Heckscheibe, Rückweg|ws/gn|prüfen|Geschalteter Pluszweig zur ZE. Kontrolllampe und Schaltermasse separat prüfen.
K/12|E/15|Heizscheibe hinten|var.|prüfen|Versorgung der Heizscheibe. Abzweige des Spenders zu beheizten Spiegeln nicht voraussetzen.
L/7|E/3|Innenleuchte|ro|Vergleich|Dauerplus für die Innenleuchte. Türkontakte schalten separat. Zusätzliche Funktionen des Cabrio-Spenders abgrenzen.
Q/3|B/11|Radio und Anzünder|var.|prüfen|Dauerpluszweig. Radioanschlüsse, Strombedarf und Absicherung separat prüfen. Schaltplus nicht mit Dauerplus verbinden.
P/6|B/2|Nebelschlusslicht, Schalter|var.|prüfen|Geschaltetes Signal der Nebelschlussleuchte, sofern vorhanden. Einschaltbedingungen und Kontrollleuchte gesondert prüfen.
K/10|E/10|Nebelschlussleuchte|var.|prüfen|Leitung zur hinteren Nebelleuchte, sofern vorhanden. Anhängersteckdose und Abschaltung berücksichtigen.
`);

leads(`
E/2||Einspeisung zum Instrument|sw|prüfen|Allgemeiner CE2-Pfad zu U2/1. Die Einspeisung und den vorgeschalteten Schutz im Spenderstrang identifizieren. Eine vorhandene Verbindung nicht blind nachbilden.
M/6||Tankgeber, Bezugspotenzial|br/bl|prüfen|Referenz für den Geberrückleiter bei CE2. Den Massebezug des Golf-1-Gebers separat verfolgen. M/1 ist für die Pumpe vorgesehen.
G2/7||Fahrertürkontakt, Variante|br/ws|prüfen|In der CE2-Übersicht für das Cabrio A3.5 als Eingang am Pumpenrelais aufgeführt. F2 und TV17 sind Prüfstellen bei passender Ausstattung. A125 ist ein separates Unfallsignal. Keine Signale nachbilden oder überbrücken.
C/1|C/12|Bremsflüssigkeitsstand|bl/br|prüfen|Warnkontakt am Behälter. CE1 C/12 ist die Vergleichsposition aus dem Golf-1-Cabrio-Plan. Den tatsächlichen Rückweg und eine vorhandene ABS-Ausführung prüfen.
L/6||Handbremsschalter|br/ge|prüfen|Den Schalter am Handbremshebel und die Warnleuchte am Golf 1 als funktionierende Einheit erfassen. Der Kontakt ist ein Suchpunkt am Spender.
E/1|A/15|Bremswarnleuchte, Schalttafel|var.|prüfen|Die alte CE1-Referenz A/15 führt zum Warnkreis. Einbauort und Ansteuerung der Golf-1-Leuchte prüfen. E/1 ist eine mögliche Ausführung der CE2.
U2/10||Bremswarnleuchte, Spenderinstrument|br|prüfen|Referenz für die im Spenderinstrument integrierte Warnung. U2/10 ist kein gleichnamiger Pin am Golf-1-Tacho. Den Verlauf über die tatsächlich verbauten Schalter ermitteln.
`);
