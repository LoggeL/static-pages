# Laptop-Turm drucken, aufbauen, erweitern

Stand 23.12.2026, passend zum Modell in `model/`. Noch ist nichts gedruckt. Alle Kräfte, Längen und Gewichte sind gerechnet, alle Abläufe geplant und nicht erprobt.
Kabel, Netzteile und Einkauf stehen in `kabel.json`.

**Den Turm nie nur oben beladen und nie beladen tragen.** Liegt nur oben ein Gerät, kann der Turm schon beim Herausziehen kippen. Immer von unten füllen und die untersten zwei Etagen belegt lassen. Geht das nicht, den Turm beim Herausziehen mit der anderen Hand festhalten.

**Halbschalen aus dem ersten Entwurf nicht mitverwenden.** Der Boden ist jetzt 10 statt 6 mm dick, weil der erste Entwurf laut Statik zu weich war. Halbschalen und Seitenführungen passen deshalb nicht mit den alten zusammen. Füße, Riegel, Kabelhalter, Kappen und Anschläge sind gleich geblieben. Die Rechnung steht auf der Webseite im Abschnitt „Die Statik“ und in `statik/statik.md`.

## 1. Erst messen

Miss mit dem Messschieber, bevor du druckst. Gemeint ist immer die dickste Stelle samt Gummifüßen.

| Etage | Gerät | Modul | Messen | Eingeplant |
|---|---|---|---|---|
| 7 | ThinkPad E16 Gen 3 | flach | Dicke | 23,95 mm mit 2 mm Fuß |
| 6 | ProBook | flach | Dicke, dazu die Generation | 21,9 mm mit 2 mm Fuß |
| 5 | iPad Pro 12,9 | flach | Dicke, mit Hülle falls es sie anbehält | 5,9 mm, ohne Hülle |
| 4 | Surface Pro 7 | flach | Dicke so, wie es liegen soll | 13,5 mm, mit Type Cover |
| 3 | ThinkPad E15 Gen 3 | flach | Dicke über den hinteren Füßen | 20,9 mm mit 2 mm Fuß |
| 2 | ThinkPad X230 | hoch | Dicke, Abstand der Netzbuchse zur Vorderkante | 31 mm, Buchse bei 64 mm (±8 mm sind möglich) |
| 1 | Latitude E6510 | hoch | Dicke, Tiefe mit eingesetztem Akku | 35,3 mm mit 2 mm Fuß, 253,3 oder 275 mm tief |

**Welches Modul?** Im flachen Modul sind 30 mm Platz, im hohen 42 mm. Davon 5 mm abziehen, weil der Boden darüber unter Last etwas durchhängt und Luft bleiben soll. Also: bis 25 mm Gerätedicke flach, bis 37 mm hoch.

**ProBook-Generation:** Hat es eine runde Netzbuchse, ist es ein G8 bis G10 und die USB-C-Ports liegen rechts. Ohne Rundbuchse ist es ein G11, USB-C liegt links.

Der Turm steht frei auf vier Füßen. Soll er später auf eine vorhandene Schiene, muss nur der Fuß neu gezeichnet werden. Dafür Breite, Höhe und Profil der Schiene messen.

## 2. Probedruck: eine flache Etage

Drucke zuerst nur diese Teile: **2x Halbschale flach, 2x Fuß, 2x Riegel, 2x Kappe.** Passen sie, gehören sie später zum fertigen Turm.

| Prüfen | So soll es sein | Zu fest | Zu locker |
|---|---|---|---|
| Mittelstoß | Halbschalen von Hand waagerecht zusammenschieben, beide Haken rasten, der Boden bleibt eben | `GLEIT = 0.4` auf 0.5 | auf 0.3 |
| Zapfen am Fuß in der Tasche des Moduls | geht ohne Werkzeug bis zum Anschlag, wackelt seitlich kaum. An den kleinen Rippen sind nur 0,1 mm Spiel je Seite | Rippen leicht abfeilen oder `RIPPCHEN = 0.2` auf 0.1 | auf 0.25 |
| Riegel im Querschlitz | geht mit dem Daumen hinein, der Fuß lässt sich nicht mehr abziehen | in `_riegelprofil()`: `0.25` auf 0.35 (beide Stellen) | auf 0.15 |
| Kappe auf dem oberen Zapfen | rastet ein und geht von Hand wieder ab | in `kappe()`: `hx-0.8` auf `hx-0.6` (beide Stellen) | auf `hx-1.0` |

Die Werte stehen in `model/turm.py`. Immer nur einen ändern, neu exportieren und die betroffenen Teile neu drucken.

**Belastungsprobe über Nacht**
1. Beide Füße vorn einstecken und verriegeln. Hinten unter den Pfosten gleich hoch unterlegen, die Mitte bleibt frei.
2. Abstand vom Tisch zur Mitte des Bodens messen.
3. Den Latitude E6510 mittig auflegen und sofort noch einmal messen.
4. Über Nacht liegen lassen, morgens wieder messen.

Am einzelnen Modul sind sofort **2 bis 4 mm** zu erwarten, je nachdem, ob das Gerät nur an seinen Rändern oder auf ganzer Fläche aufliegt. Im fertigen Turm ist es weniger, weil die Etage darüber die Pfosten festhält. Das ist zugleich die beste Probe für die Statik: Liegt der Wert in diesem Bereich, stimmt die Rechnung. Hängt der Boden weiter durch oder ist er bis zum Morgen um mehr als 1 mm gesunken, nicht weiterdrucken: Dann ist dein PETG weicher als angenommen, oder Wände und Infill sind anders gedruckt als in Abschnitt 3.

## 3. Drucken auf dem P1S mit generischem PETG

| Einstellung | Startwert |
|---|---|
| Profil | „Generic PETG“ in Bambu Studio, 0,4er Düse, 0,20 mm Schicht |
| Düse | Profilwert, sonst 250 °C. Bambu nennt für PETG 240 bis 270 °C |
| Platte | Texturierte PEI-Platte, 70 bis 80 °C |
| Trennmittel | Auf der texturierten Platte meist unnötig. Auf glattem PEI immer Klebestift, sonst kann PETG die Beschichtung abreißen |
| Trocknen | 65 °C, 6 bis 8 Stunden. Fäden oder Knistern sind ein Zeichen für feuchtes Filament |
| Gehäuse | Tür zu, damit die Schichten gut haften. Bei Problemen mit der Filamentzufuhr Tür einen Spalt öffnen |
| Infill | 15 % Gyroid für alle Teile |
| Stützen | Aus. Das Modell ist dafür ausgelegt |
| Ablösen | Platte erst auf Raumtemperatur abkühlen lassen |

Die Dateien in `model/teile/` liegen schon in Drucklage, also nicht drehen.

| Teil | Stück | Wände | Lage |
|---|---|---|---|
| Halbschale hoch | 4 | 3 | Boden auf der Platte, Wand senkrecht |
| Halbschale flach | 10 | 3 | Boden auf der Platte, Wand senkrecht |
| Fuß | 4 | 4 | stehend, Mulden unten |
| Riegel, orange | 12 | 4 | auf der Seite |
| Kabelhalter, orange | 16 | 4 | auf der Seite |
| Kappe, orange | 4 | 4 | auf dem Kopf |
| Anschlag, je Gerät ein eigener | 7 | 4 | flach |
| Seitenführung, überall gleich | 11 | 4 | auf der Seite |

- Zusammen sind es geschätzt 2478 g PETG ohne Brim und Fehldrucke, also drei Rollen mit je 1 kg. Die Druckzeit zeigt dir der Slicer.
- Die Halbschalen sind 236 mm lang. Mittig auflegen und einzeln drucken. Heben sich Ecken, einen Rand (Brim) von 5 mm einschalten und prüfen, ob der Slicer die Platte noch annimmt.
- Linke und rechte Halbschale sind dasselbe Teil. Nichts spiegeln.
- Zuerst einen einzelnen Kabelhalter drucken. Das Ladekabel muss in der unteren Öse frei gleiten, der Stecker muss hängen bleiben. Sonst `OESE_LADE` und `MAUL_LADE` in `turm.py` anpassen.

## 4. Zusammenbau

1. **Halbschalen:** Zwei gleiche Halbschalen auf den Tisch legen, eine um 180 Grad gedreht. Waagerecht zusammenschieben, bis beide Haken einrasten. Das ergibt 2 hohe und 5 flache Module.
2. **Seitenführungen:** Von oben auf die Querbalken im vorderen Teil des Bodens klipsen. Das geht nur, solange kein Modul darüber sitzt. Abstände stehen in der Tabelle unten.
3. **Füße:** In jeden Fuß zwei Gummifüße kleben. Füße von unten in das erste hohe Modul stecken. Das lange Ende zeigt nach vorn und nach hinten und ragt dort 35 mm über den Rahmen hinaus.
4. **Stapeln:** Das nächste Modul gerade von oben aufsetzen, bis es auf allen vier Pfosten aufliegt. Von unten: hoch, hoch, dann fünfmal flach.
5. **Sichern:** Nach jedem Modul die vier Querschlitze außen füllen, auch die über den Füßen. Riegel und Kabelhalter sichern beide gegen Abheben. Welche Ecke was bekommt, steht in der zweiten Tabelle.
6. **Anschläge:** Den Anschlag des Geräts von hinten in den Boden seiner Etage schieben, bis er einrastet. Zum Lösen an beiden Armen die zwei Zungen von oben im Schlitz zusammendrücken und nach hinten ziehen.
7. **Kappen:** Vier Kappen auf die obersten Zapfen stecken.
8. **Leer rütteln:** Nichts darf sich lösen, der Turm darf nicht kippeln.

**Seitenführungen: Abstand von der Außenseite des Turms bis zu der Seite der Führung, die am Gerät liegt**

| Etage | Gerät | links | rechts |
|---|---|---|---|
| 7 | E16 | 18 mm | 28 mm |
| 6 | ProBook | 33 mm | 38 mm |
| 5 | iPad | 38 mm | 43 mm |
| 4 | Surface | 43 mm | 49 mm |
| 3 | E15 | 28 mm | 28 mm |
| 2 | X230 | keine, dort führt der Pfosten | 54 mm |
| 1 | E6510 | keine | keine |

Die Führungen lassen sich in Schritten von rund 5 mm versetzen: in den nächsten Schlitz stecken oder um 180 Grad drehen. iPad und Surface haben keine Gummifüße. Wer Kratzer vermeiden will, klebt 1 mm Filz auf die Rippen.

**Kabelhalter und Riegel je Ecke**

| Etage | Gerät | vorn links | hinten links | vorn rechts | hinten rechts |
|---|---|---|---|---|---|
| 7 | E16 | Kabelhalter | Kabelhalter | Kabelhalter | Riegel |
| 6 | ProBook | Riegel | Riegel | Kabelhalter | Kabelhalter |
| 5 | iPad | Riegel | Riegel | Kabelhalter | Kabelhalter |
| 4 | Surface | Riegel | Riegel | Kabelhalter | Kabelhalter |
| 3 | E15 | Kabelhalter | Kabelhalter | Kabelhalter | Riegel |
| 2 | X230 | Kabelhalter | Kabelhalter | Riegel | Riegel |
| 1 | E6510 | Kabelhalter | Kabelhalter | Riegel | Riegel |

E15 und E16 haben drei Kabelhalter: zwei links für das Ladekabel, einen vorn rechts für das Dock-Kabel. Das gilt auch für ein ProBook G11, weil dort die Ports links liegen.

Den Turm nur leer und mit allen Riegeln und Kabelhaltern tragen, unten am ersten Modul gefasst.

## 5. Kabel legen

Am einfachsten geht es, solange der Turm leer ist. **Untere Öse: Ladekabel. Obere Öse: Dock-Kabel.**

1. Steckdosenleiste und Netzteile hinter den Turm stellen, frei an der Luft. Nicht in eine Etage legen: Netzteile werden heiß, PETG wird ab ungefähr 80 °C weich.
2. **Netzteil A** (Dauerbetrieb): E15, Surface, iPad. **Netzteil B** (Wechselgeräte): E16, ProBook, X230. Der E6510 behält sein Original-Netzteil.
3. Jedes Kabel an beiden Enden beschriften.
4. Die Reserve als **losen Ring** hinter dem Turm auf den Tisch legen: 300 mm, das ist ein Ring von rund 10 cm Durchmesser. Bei E15 und E16 350 mm. Ringe nicht festbinden.
5. Vom Ring hinten hoch zur Etage und in die untere Öse des hinteren Kabelhalters klipsen. Er führt das Kabel nur, er hält keine Reserve.
6. Außen an der Wand nach vorn und in die untere Öse des vorderen Kabelhalters klipsen. Der Stecker bleibt dort hängen.
7. X230: Das Kabel geht vom hinteren Kabelhalter außen an der Wand entlang und durch die Wandöffnung in die Buchse. In den vorderen Kabelhalter kommt es nur zum Parken. Mit dem großen Akku sitzt die Buchse etwa 23 mm weiter innen. Der Weg dorthin ist rechnerisch 18 bis 24 mm weit: genug für den Stecker, zu eng für die Finger. Den Stecker deshalb am hinteren Ende fassen.
8. Mit Klettband nur das Stück zwischen Netzteil und Ring bündeln.
9. Am Stecker ziehen und prüfen, ob das Kabel frei nachläuft.
10. **Dock-Kabel:** Das Dock steht rechts neben dem Turm. Das Kabel läuft vorn rechts außen hoch, klipst nur im vorderen rechten Kabelhalter der Etage in die obere Öse und geht von dort in den Port.

## 6. Geräte einschieben

**Kippgefahr.** Liegt nur oben ein Gerät, hält der Turm beim Herausziehen rechnerisch nur rund 13 N aus, die Reibung des Geräts kann aber ebenfalls rund 13 N erreichen. Er kann also kippen. Sind die untersten zwei Etagen belegt, sind es rund 39 N, das ist fast das Dreifache der Reibung.

1. **Von unten füllen**, beim Ausräumen oben anfangen. E6510 und X230 bleiben unten liegen: Sie sind schwer, werden selten bewegt und halten den Turm.
2. Fehlt eines der beiden, den Turm bei jedem Herausziehen mit der anderen Hand festhalten.
3. Gerät zuklappen, Deckel nach oben, Portseite zu dir. Gerade bis zum Anschlag schieben. Es steht dann vorn 30 mm über, das X230 nur 15 mm.
4. Ladekabel von Hand einstecken und prüfen, ob die Ladeanzeige leuchtet.
5. Nie zwei Geräte gleichzeitig halb herausgezogen lassen. Das verlagert das Gewicht nach vorn.

| Waagerechte Kraft an der Oberkante, ab der er kippt | 7 Etagen | 8 Etagen |
|---|---|---|
| voll beladen | 51,4 N | 52,1 N |
| nur oben ein Gerät | 13,4 N | 13,2 N |
| leer | 10,6 N | 10,7 N |

Zum Vergleich: 10 N entsprechen dem Gewicht von rund 1 kg. Voll beladen wiegt der Turm mit sieben Etagen rund 13,3 kg.

**Ein vergessenes Kabel:** Bei den Geräten mit USB-C vorn ist die Reserve so gerechnet, dass das Gerät ganz herauskommt. Bei X230 und E6510 steckt der Stecker seitlich. Diese beiden **vor dem Herausziehen immer abstecken**.

## 7. Täglicher Wechsel zwischen ProBook und E16

Einmalig einstellen: In Windows beim Zuklappen „Nichts unternehmen“ wählen, für Netzbetrieb. Sonst schläft der Laptop im Turm ein.

**Beide bleiben im Turm, Monitore umschalten vom E16 auf das ProBook**
1. Dock-Kabel am E16 abziehen. Sein Ladekabel bleibt stecken, der Laptop läuft weiter.
2. Dock-Kabel vorn rechts aus der oberen Öse von Etage 7 nehmen und direkt darunter in die obere Öse von Etage 6 klipsen. Mehr wird nicht umgelegt.
3. Nur bei einem ProBook mit einem einzigen USB-C-Port (G8, G9): Ladekabel abziehen, es bleibt in der unteren Öse hängen.
4. Dock-Kabel am ProBook von Hand einstecken.

Zurück geht es in umgekehrter Reihenfolge.

**Einen Laptop mitnehmen**
1. Dock-Kabel abziehen und in der oberen Öse hängen lassen, dann das Ladekabel abziehen.
2. Laptop vorn greifen und gerade herausziehen.

**Einen Laptop zurücklegen**
1. Portseite zu dir, bis zum Anschlag einschieben.
2. Ladekabel einstecken und die Ladeanzeige prüfen.

E15, Surface und iPad haben nur einen USB-C-Port. Dort gilt immer: Ladekabel ab, Dock-Kabel an. Das Dock muss dann mitladen.

## 8. Weitere Etage aufsetzen

**Frei stehend sind höchstens 12 Etagen gerechnet, also fünf mehr als jetzt.** Mit 12 Etagen gibt der Turm oben bei 10 N von der Seite rund 2,4 mm nach (Grenze 4 mm) und kippt voll beladen ab 53,7 N. Stößt jemand mit 30 N dagegen, bleibt rund vierfache Reserve gegen Bruch. Höher ist nicht gerechnet, dann muss der Turm oben an die Wand. Ein Teil dafür gibt es nicht. Erprobt ist noch keine dieser Höhen.

**Modulhöhe wählen**

| Dicke des neuen Geräts samt Füßen | Modul | Turm wächst um |
|---|---|---|
| bis 25 mm | flach | 40 mm |
| bis 37 mm | hoch | 52 mm |
| mehr | passt in keines der beiden Module | – |

Zwischen den Pfosten sind 278 mm Platz. Die kurze Seite des Geräts muss etwas schmaler sein.

**Drucken**
- 2 Halbschalen in der gewählten Höhe: flach zusammen rund 325 g, hoch rund 331 g
- 4 Riegel, und je nach Kabel 2 oder 3 Kabelhalter, die einen Riegel ersetzen: zwei auf der Seite des Ladekabels, vorn rechts einer für das Dock-Kabel
- 2 Seitenführungen
- 1 Anschlag für das neue Gerät. Dafür Maße in `geraete.json` und in `model/turm.py` (`VORGABE` und `ETAGEN`) eintragen und `python model/turm.py` ausführen. Das braucht build123d, shapely und trimesh und überschreibt die Dateien in `model/`.

**Aufsetzen**
1. Gerät aus der obersten Etage nehmen, damit du an die Pfosten kommst. Die unteren bleiben liegen.
2. Die vier Kappen abziehen und aufheben.
3. Neues Modul zusammenschieben, Seitenführungen einklipsen, gerade auf die vier Zapfen setzen.
4. Riegel und Kabelhalter in die vier Querschlitze stecken. Erst dann ist die Etage gegen Abheben gesichert.
5. Kappen auf die neuen Zapfen stecken, Anschlag von hinten einschieben.
6. Kabel legen, Geräte wieder einschieben.

**Kabel dazu:** Für jede weitere Etage ein Ladekabel mit 2 m nehmen, 1,5 m wären zu knapp. Das 1,5-m-Dock-Kabel reicht rechnerisch bis Etage 12. Netzteil A und B haben keinen Port mehr frei, das neue Gerät braucht also ein eigenes Netzteil.

**Schweres Gerät dazu?** Nicht nach oben legen. Riegel ziehen, Module neu sortieren, das schwere Gerät nach unten. Hohe und flache Module lassen sich beliebig mischen.

## 9. Temperaturcheck für Geräte, die zugeklappt laufen

E15 und Surface laufen zugeklappt durch. Im Turm steigt warme Luft nach oben: E6510 und X230 wärmen das E15, das E15 wärmt das Surface, beide wärmen die Etagen darüber. Wie stark, ist nicht gerechnet. Deshalb messen:

1. **Vergleichswert:** Gerät zugeklappt frei auf den Tisch, 30 Minuten übliche Dauerlast, höchste CPU-Temperatur notieren. Unter Linux mit `sensors`, unter Windows mit einem Sensorprogramm wie HWiNFO.
2. **Im Turm:** gleiche Last, 60 Minuten, alle Etagen belegt, E15 und Surface gleichzeitig.
3. **Ungünstigster Fall:** noch einmal, während E6510 oder X230 darunter laufen.
4. **Bewerten** (eigene Richtwerte): bis 5 °C mehr ist unauffällig. Ab 10 °C mehr oder bei Drosselung etwas ändern:
   - die Etage über dem warmen Gerät leer lassen
   - dem Gerät ein hohes Modul geben, das sind 12 mm mehr Luft
   - E6510 und X230 ausschalten, aber liegen lassen
   - das warme Gerät ganz nach oben legen, dort staut sich am wenigsten
5. **Kunststoff anfassen:** Boden und Pfosten sollten höchstens handwarm sein. Ist es zu heiß zum Anfassen, das Gerät herausnehmen.
6. **Böden ansehen:** Nach einer Woche und dann monatlich prüfen, ob ein Boden weiter durchhängt als am Anfang. Nach Monaten bleiben rechnerisch im ungünstigsten Fall über dem ProBook noch 4,0 mm Luft bis zum Boden darüber, über dem E6510 4,3 mm. Wird es deutlich weniger, den Boden im Modell weiter verstärken oder die Etage entlasten.
7. Nach einem Tag noch einmal ablesen, im Sommer und nach jeder neuen Etage wiederholen.

**Akkus im Dauerbetrieb**
- Ladegrenze auf etwa 80 % stellen, wenn das Gerät es anbietet. ThinkPads können das über Lenovo Vantage oder unter Linux, beim Surface im UEFI nach einer Akkubegrenzung suchen.
- Einmal im Monat prüfen, ob ein Gerät dicker geworden ist oder wackelt. Ein aufgeblähter Akku drückt das Gehäuse auf. Dann ausschalten, vom Strom nehmen und nicht weiter benutzen.
