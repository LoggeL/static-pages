# Blaue Ecke, Filmstudie 02

[Der linke Haken](https://loggel.github.io/static-pages/grunwald-schlaghand/) zeigt zwei Varianten des linken Hakens beim Schattenboxen. Alex Grunwald beschreibt die erste als Schwung aus dem seitlichen Ausholen des Arms. Bei der zweiten beginnt der Arm gerader nach vorn. Die Drehung von Schulter und Rumpf führt die Hand anschließend in den Bogen.

Die Seite ist über ihren Direktlink öffentlich erreichbar. Sie erscheint nicht in der Galerie. Das Meta-Tag `noindex` ist kein Zugriffsschutz.

## Was in der Aufnahme zu sehen ist

Die Aufnahme bleibt gespiegelt. Die Linke beginnt links im Bild, vor dem Haken steht meist die rechte Gerade. In `marken.js` stehen die Zeitstempel des Originals, dessen Bildabstände leicht variieren. Die Bildzählung beginnt bei 0. Die drei Abschnitte beziehen sich auf das vollständige Original mit 52,58 Sekunden. Für die zeitliche Zuordnung zählt die rechte Gerade, bei den beiden Einzelhaken der Haken selbst. Die Onlinefassung enthält die ersten 1.458 Bilder (48,60 Sekunden) ohne Ton. Die letzten Sekunden nach dem Training bleiben lokal.

`studie.js` enthält 18 Aktionen, vier Vergleiche, fünf Traineransichten und die Übungen. Jede der vier stummen Montagen spielt beide Versuche mit gleichem Bildschritt ab. Die eingeblendeten Zeiten gehören zu den Bildern des Originals. Die manuell geschätzten Handpositionen in `TRACES` sind als Bildversatz, x und y im Originalbild mit 576 × 1024 Pixeln gespeichert. Fehlende Punkte unterbrechen die Spur.

## Wie die Vergleiche funktionieren

* Der [Ansatz](https://loggel.github.io/static-pages/grunwald-schlaghand/#ansatz) zeigt die Bilder 468 bis 483 und 1188 bis 1203. Das Hauptpaar beginnt seinen Zeitvergleich bei 15,60 und 39,60 Sekunden. `JACKET` enthält die Marken an Schulterstreifen, Brustabzeichen, Jackensaum und Bein sowie Kontrollwerte. Verdeckungen ergeben leere Felder. Die weißen Schulterstreifen sind Anhaltspunkte am Stoff.
* Die [Draufsicht](https://loggel.github.io/static-pages/grunwald-schlaghand/#modell) ist eine konstruierte Bewegung in einer Ebene. `modell.js` kombiniert zwei unterschiedliche Armwege mit derselben zuschaltbaren Drehung. Die gestrichelte Spur entspricht der jeweils anderen Einstellung. Weder Winkel noch Zeitanteile wurden aus dem Film rekonstruiert.
* Die [vier Gegenproben](https://loggel.github.io/static-pages/grunwald-schlaghand/#gegenprobe) richten die Bilder am tiefsten sichtbaren Punkt des linken Handschuhs aus. Bei gleicher Höhe zählt das spätere Bild. `DIP` enthält diese Bildnummern. Der [Vergleich an der Jacke](https://loggel.github.io/static-pages/grunwald-schlaghand/#jacke-250) verwendet alternativ das Überschreiten einer von elf Bildspalten. `ZIP_X` enthält den Median der horizontalen Positionen des hellen Streifens in fünf Bildzeilen. Verglichen wird die Veränderung der Handposition vom Bild davor bis zum Bild danach.
* Die [sechs Einzelbilder](https://loggel.github.io/static-pages/grunwald-schlaghand/#schlagbahn) vergleichen die Bilder 480 bis 482 mit 1202 bis 1204. Jede Reihe beginnt bei ähnlicher Handschuhposition. Die Ellenbogenpositionen in `PASSAGES` sind aus der Ärmelkontur geschätzt. Die Ansicht [Faustbahn](https://loggel.github.io/static-pages/grunwald-schlaghand/#schlagbahn-path) zeigt zusätzlich die Verschiebung der Faust bei vier Paaren beim Überschreiten der Bildspalte 475. Der spätere Durchzug allein lässt keinen sicheren Schluss auf die Einleitung zu.
* Die [Messreihe](https://loggel.github.io/static-pages/grunwald-schlaghand/#messreihe) nutzt eine zweite Markierung der Handschuhe. `RUNS` enthält je Folge ein Kontrollbild vor dem gewählten Standbild der Geraden und dann den Verlauf bis unmittelbar vor der Passage am Kopf. Das sind 16 Kontrollbilder und 238 weitere Bilder. Die Geraden von 04 und 14 sind hier mit Bild 467 und 1187 jeweils ein Bild früher angesetzt als in der Montage. Gemessen wird x des Reißverschlusses in Zeile 600 minus x der Faust. Verglichen wird die Zunahme bis zum größten sichtbaren Abstand der jeweiligen Folge. Bei 02 und 05 wird die Hand zeitweise verdeckt oder angeschnitten. Die Messwerte sind dort Untergrenzen.
* 01 bis 05 sowie 11 und 12 zeigen in dieser Aufnahme größere Zunahmen (191 bis 300 Pixel), die übrigen neun Zweierfolgen kleinere (61 bis 116 Pixel). 08 und 09 sind Einzelhaken. Die Farbgrenze von 150 Pixeln in `labor.js` liegt im freien Zwischenraum dieser Serie. Sie ist kein allgemeines Kriterium für eine Schlagtechnik. Die Sensitivitätsprüfung variiert das Startbild um einen Schritt in beide Richtungen und verwendet zusätzlich den zweitgrößten Abstand. 11 und 12 zeigen, warum sich die Varianten nicht pauschal nach Zeitblock oder Rückweg einteilen lassen.
* Der [bewegte Bezugspunkt](https://loggel.github.io/static-pages/grunwald-schlaghand/#bezug) zeigt drei Paare mit wahlweise horizontal stabilisierter Jacke. Dazu wird jedes Bild um 324 minus x des Reißverschlusses verschoben. Frühere Punkte der Spur erhalten den Versatz ihres eigenen Bilds. Die Vertikale bleibt erhalten. Die zwei Zeitmodi zeigen entweder die jeweilige größte Öffnung oder gleich viele Bildschritte nach der Geraden.
* Die CSV-Exporte für die 32 Markierungen des Hauptpaares, die 88 Zeitfenster und die 254 Einträge der Messreihe entstehen direkt im Browser. Dezimalzeichen ist das Komma. Die Übungshäkchen speichert nur der lokale Browser.

Die Beobachtungen beziehen sich auf die Bildebene. Die Beschreibung des Bewegungsprinzips stammt von Alex. Besonders der Weg nach vorn, räumliche Drehwinkel, Druck am Boden und Kraftanteile lassen sich mit der einzelnen Frontaufnahme nicht beziffern.

## Bauen und prüfen

Im Ordner `sources/grunwald-schlaghand` kopiert `python3 build.py` die aktualisierte Website in die beiden zugehörigen Unterordner von `public` und `docs`. Vorhandene Medien und lokal lizenzierte Schriften unter `public/grunwald-schlaghand` werden wiederverwendet. Der reguläre Website-Build kann die Seite dadurch ebenfalls übernehmen.

Mit `python3 build.py --offline /pfad/zur/Analyse.html` entsteht zusätzlich eine einzelne HTML-Datei mit den lokalen Schriften, Bildern und Videos. Die Videodaten werden beim ersten Abruf als Blob im Browser geöffnet.

Für die Browserprüfung den fertigen Ordner über einen HTTP-Server mit Byte-Range-Unterstützung bereitstellen. `node test.cjs URL` verwendet Playwright mit Chromium und WebKit, je in Desktop- und Handybreite. Eine absolute `file:///`-URL startet die Prüfung im Offline-Modus. `node vorschau.cjs URL ZIEL.jpg` erzeugt die Linkvorschau aus dem ersten Vergleich.

## Medien aus dem Original neu erzeugen

Die Website benötigt für den normalen Build keine privaten Quelldateien. Wer das unveränderte Video vorliegen hat, kann die Medien mit FFmpeg, Python, OpenCV, NumPy und Node in einem gesonderten leeren Ordner erzeugen.

```sh
python3 media.py QUELLE.mp4 ZIELORDNER
python3 stills.py ZIELORDNER
python3 serie.py ZIELORDNER
```

`serie.py` liest die Phasen direkt aus `studie.js`. Jede der fünf Bildtafeln hat sechs Spalten und drei Zeilen. Die beiden Leerstellen bei der Geraden gehören zu den Einzelhaken 08 und 09. Die Zeitstempel und Handpositionen gelten allein für die hier untersuchte Aufnahme.
