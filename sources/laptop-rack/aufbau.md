# Laptop-Rack drucken, aufbauen, benutzen

Stand 23.12.2026, passend zum Modell in `model/`. Noch ist nichts gedruckt. Alle Druckwerte sind Startwerte, alle Abläufe sind geplant und nicht erprobt.
Kabel, Netzteile und Einkauf stehen in `kabel.json`.

**Einen einzelnen Träger nie ohne Schiene benutzen.** Mit dem Latitude E6510 kippt er rechnerisch schon bei rund 2 N, das entspricht dem Gewicht von 200 g.

## 1. Erst messen

Miss mit dem Messschieber, bevor du Adapter druckst. Gemeint ist immer die dickste Stelle samt Gummifüßen.

| Gerät | Messen | Eingeplant |
|---|---|---|
| ThinkPad X230 | Tiefe und Dicke mit 9-Zellen-Akku | 230 mm tief, 31 mm dick mit 3 mm Filz. Höchstens 32,4 mm, mit 2 mm Filz höchstens 34,4 mm |
| Latitude E6510 | Dicke über den Füßen, Akku bündig oder überstehend | 35,3 mm (33,3 mm plus 2 mm Fuß) mit 1 mm Filz. Über 36,4 mm passt es nicht |
| ThinkPad E15 Gen 3 | Dicke über den hinteren Füßen | 20,9 mm (18,9 mm plus 2 mm Fuß). Der Fuß könnte 4 bis 6 mm hoch sein |
| Surface Pro 7 | Dicke so, wie es im Fach stehen soll | 13,5 mm, also mit Type Cover |
| iPad Pro 12,9 | Dicke, mit Hülle falls es sie anbehält | 5,9 mm, also ohne Hülle |
| ProBook | Dicke über den Füßen, dazu die Generation | 21,9 mm |
| ThinkPad E16 Gen 3 | Dicke über den Füßen | 23,95 mm |

**ProBook-Generation:** Hat es eine runde Netzbuchse, ist es ein G8 bis G10 und die USB-C-Ports liegen rechts. Ohne Rundbuchse ist es ein G11, USB-C liegt links.

Miss auch deine **vorhandene Schiene**: Breite, Höhe, Profil. Nur der Schienenfuß hängt davon ab.

## 2. Passprobe, bevor die großen Teile laufen

Alle Dateien liegen in `model/teile/`.

**Schritt A: Fuß und Schiene.** Drucke 1x `fuss.stl` und 1x `schiene.stl`.

**Schritt B: Träger, Adapter, Mast, Reiter.** Schneide `traeger.stl` im Slicer quer durch und behalte nur die vorderen 55 mm. Vorn ist die Seite mit dem Pfosten und der senkrechten Nut. Dazu 1x `adapter_e16.stl`, 1x `mast_kurz.stl` und 1x `reiter.stl`.

| Prüfen | So soll es sein | Zu fest | Zu locker |
|---|---|---|---|
| Fuß in Schiene | gleitet vom Ende her auf, lässt sich nicht abheben | in `fuss()`: `l = 0.35` auf 0.45 | auf 0.25 |
| Fuß in Träger | rastet von unten hörbar ein | in `fuss()`: Rastnase `11.6` auf 11.4 (beide Stellen) | Arm `10.7` auf 10.85 (beide Stellen) |
| Adapter in Träger | von oben einschieben, rastet am Ende ein | `PASS = 0.3` auf 0.4 | auf 0.2 |
| E16 im Adapter, mit Filz | geht ohne Druck hinein, wackelt kaum | `SPIEL = 0.75` auf 1.0 | auf 0.5 |
| Mast in Träger | von oben in die Nut bis zum Anschlag | in `mast()`: `mast_zapfen(0, …)` auf -0.1 | auf 0.1 |
| Reiter auf Mast | läuft von oben auf, rastet alle 6 mm | in `reiter()`: `0.3` in der ersten Zeile auf 0.4 | auf 0.2 |
| Ladekabel in der inneren Öse | rastet ein, gleitet frei, Stecker bleibt hängen | `MAUL_LADE = 3.4` und `OESE_LADE = 6.0` um 0.3 größer | um 0.3 kleiner |

- Alle Werte stehen in `model/rack.py`. Immer nur einen Wert ändern, dann neu exportieren und nur das kleine Teil neu drucken. Fuß, Adapter, Mast und Reiter sind so ausgelegt, dass der Träger unverändert bleibt.
- Neu exportieren, im Ordner `laptop-rack`: `uv run --no-project --python 3.12 --with build123d python model/rack.py`. Das überschreibt die Dateien in `model/`.
- **E15 zuerst messen, dann drucken:** Eingeplant sind 2 mm für den Gummifuß. Ist er höher, in `rack.py` in der Zeile `'e15'` das Wort `FUSSZUSCHLAG` durch die gemessene Fußhöhe ersetzen, zum Beispiel `zuschlag=6.0`, und neu exportieren. Den Wert `FUSSZUSCHLAG` selbst nicht ändern, sonst werden auch die Adapter für ProBook und E16 weiter.

Erst wenn alles passt, den Rest drucken.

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

Die STL-Dateien liegen schon in Drucklage, also nicht drehen.

| Teil | Stück | Wände | Lage |
|---|---|---|---|
| Träger | 6 | 4 | stehend, wie im Rack |
| Schienensegment | 4 | 3 | flach |
| Schienenverbinder | 2 | 4 | flach |
| Endkappe | 4 | 4 | stehend |
| Schienenfuß | 12 | 4 | hochkant, damit die Rastarme nicht zwischen den Schichten brechen |
| Adapter E15, ProBook, E16, Duo | je 2 | 3 | stehend, Öffnung nach oben |
| Mast lang | 2 | 4 | flach auf der Seite |
| Mast kurz | 4 | 4 | flach auf der Seite |
| Kabelreiter | 7 | 4 | flach |
| Kabelwanne | 2 | 3 | auf dem Boden |

- X230 und E6510 brauchen keinen Adapter, sie stehen direkt im Träger.
- Zusammen sind es geschätzt 1,7 kg PETG ohne Verschnitt. Die Druckzeit zeigt dir der Slicer, eine belastbare Schätzung habe ich nicht.
- Der Träger ist 233 mm lang und passt gerade auf die Platte. Mittig legen. Heben sich Ecken, einen Rand (Brim) von 5 mm einschalten.
- Drucke die Träger einzeln statt mehrere auf einmal. Geht einer schief, ist nur einer verloren.

## 4. Zusammenbau

1. Je zwei Schienensegmente mit einem Schienenverbinder von oben zusammenstecken. Vier Gummifüße in die Mulden unter jedem Segment kleben.
2. In jeden Träger von unten zwei Schienenfüße einrasten.
3. Beide Schienen parallel hinlegen: die hintere mit den Aussparungen am Rand nach hinten (dort kommt die Kabelwanne hin), die vordere mit den Aussparungen nach vorn. Träger vom Ende her auf beide Schienen gleichzeitig aufschieben, alle sechs. Dann die vier Endkappen einstecken.
4. Kabelwannen hinten von oben in die Schiene stecken.
5. Filz kleben, auf jede Fläche, die ein Gerät berührt:
   - Adapter innen und unten: 1,5 mm
   - X230: 3 mm auf die vier Führungsrippen, 1,5 mm auf die Auflagen
   - E6510: 1 mm auf die vier Führungsrippen, 1,5 mm auf die Auflagen
6. Adapter von oben einschieben, bis sie einrasten, je einen vorn und hinten.
7. Masten einstecken: lang in Fach 1 und 2, kurz in Fach 3 bis 6.
8. Kabelreiter von oben aufschieben, die Ösen zeigen nach vorn. Mast 2 bekommt zwei: zuerst den für das E15, dann den für den E6510. Beim iPad sitzt der Reiter am Mast 4, beim Surface am Mast 3.
9. Leer rütteln: Es darf sich nichts lösen. Dann zuerst den E6510 in Fach 2 stellen und prüfen, ob das Rack fest steht.

Rack nie an einem Laptop anheben oder verschieben. Die Trägerwände sind für Anlehnen gerechnet, nicht für kräftiges seitliches Drücken.

## 5. Kabel legen

1. Netzteile neben das Rack stellen, frei an der Luft. Nicht in die Kabelwanne: Netzteile werden heiß, PETG wird ab ungefähr 80 °C weich.
2. **Netzteil A** (Dauerbetrieb): E15, Surface, iPad. **Netzteil B** (Wechselgeräte): E16, ProBook, X230. Der E6510 behält sein Original-Netzteil.
3. Jedes Kabel an beiden Enden beschriften.
4. Kabel von hinten durch die Kerbe der Wanne und die Rinne im Träger nach vorn führen, solange das Fach leer ist. Das E15 nutzt die Rinne von Fach 2, zusammen mit dem E6510.
5. Vorn in die **innere Öse** des Kabelreiters klipsen. Reiter so hoch stellen, dass die Öse etwa 25 mm unter dem Port liegt. Bei X230 und E6510 ganz nach oben.
6. Hinten in der Wanne rund **300 mm lose Schlaufe** lassen. Festbinden nur das Stück zum Netzteil.
7. Am Stecker ziehen und prüfen, ob das Kabel frei nachläuft.
8. Das Dock-Kabel kommt vorn herum und wird in die **äußere Öse** des Fachs geklipst, das gerade am Dock hängt.

**Ein vergessenes Kabel:** Bei den Geräten mit USB-C vorn soll die Schlaufe reichen, um das Gerät ganz herauszuziehen. Bei X230 und E6510 steckt der Stecker von oben. Diese beiden **immer zuerst abstecken**.

## 6. Täglicher Wechsel zwischen ProBook und E16

Einmalig einstellen: In Windows beim Zuklappen „Nichts unternehmen“ wählen, für Netzbetrieb. Sonst schläft der Laptop im Rack ein.

**Beide bleiben im Rack, Monitore umschalten vom E16 auf das ProBook**
1. Dock-Kabel am E16 abziehen. Sein Ladekabel bleibt stecken, der Laptop läuft weiter.
2. Dock-Kabel aus der äußeren Öse am E16 nehmen und in die äußere Öse am ProBook klipsen.
3. Nur bei einem ProBook mit einem einzigen USB-C-Port (G8, G9): Ladekabel abziehen, es bleibt in der inneren Öse hängen.
4. Dock-Kabel am ProBook von Hand einstecken.

Zurück geht es in umgekehrter Reihenfolge.

**Einen Laptop mitnehmen**
1. Dock-Kabel abziehen, dann das Ladekabel. Beide bleiben in den Ösen hängen.
2. Laptop nach vorn herausziehen.

**Einen Laptop zurückstellen**
1. Portseite zu dir drehen, in das Fach schieben.
2. Ladekabel einstecken und kurz prüfen, ob die Ladeanzeige leuchtet.

E15, Surface und iPad haben nur einen USB-C-Port. Dort gilt immer: Ladekabel ab, Dock-Kabel an. Das Dock muss dann mitladen.

## 7. Temperaturcheck für die Server

Surface und später das E15 laufen zugeklappt durch. Wo das E15 seine Abluft ausbläst, ist nicht belegt, vermutlich am Scharnier, das im Rack unten steht. Deshalb messen:

1. **Vergleichswert:** Gerät zugeklappt frei auf den Tisch, 30 Minuten übliche Serverlast, höchste CPU-Temperatur notieren. Unter Linux mit `sensors`, unter Windows mit einem Sensorprogramm wie HWiNFO.
2. **Im Rack:** gleiche Last, 60 Minuten, Nachbarfächer belegt.
3. **Bewerten** (eigene Richtwerte): bis 5 °C mehr ist unauffällig. Ab 10 °C mehr oder bei Drosselung das Gerät mit dem Scharnier nach oben stellen oder ein Fach daneben frei lassen.
4. **Kunststoff anfassen:** Wo Adapter oder Träger anliegen, sollte es höchstens handwarm sein. Ist es zu heiß zum Anfassen, das Gerät herausnehmen.
5. Nach einem Tag noch einmal ablesen, im Sommer wiederholen.

**Akkus im Dauerbetrieb**
- Ladegrenze auf etwa 80 % stellen, wenn das Gerät es anbietet. ThinkPads können das über Lenovo Vantage oder unter Linux, beim Surface im UEFI nach einer Akkubegrenzung suchen.
- Einmal im Monat prüfen, ob ein Gerät strammer sitzt als sonst. Ein aufgeblähter Akku macht es dicker. Dann ausschalten, vom Strom nehmen und nicht weiter benutzen.
