# Blaue Ecke, Filmstudie 02

[Der linke Haken](https://loggel.github.io/static-pages/grunwald-schlaghand/) zeigt zwei Varianten des linken Hakens beim Schattenboxen. Die ersten fünf Zweierfolgen zeigen A, die späteren elf B. Zwei Einzelhaken sind gesondert markiert. Die Website ist unter ihrem Direktlink öffentlich erreichbar. Sie erscheint nicht in der Galerie. Das Meta-Tag `noindex` ist kein Zugriffsschutz.

## Was die Seite verwendet

Die Kameraansicht bleibt gespiegelt. Alle Bildnummern beginnen bei 0. Die Zeitwerte in `marken.js` gehören zum ursprünglichen Video mit leicht variablen Bildabständen. Die vollständige Aufnahme dauert 52,58 Sekunden. Für die Videodrittel zählt die Zeit der vorgestreckten Geraden oder beim Einzelhaken der Haken selbst. Der Film auf der Seite enthält die ersten 1.458 Bilder (48,60 Sekunden) ohne Ton. Die letzten Sekunden nach dem Training bleiben lokal.

`studie.js` enthält die Phasen und Beobachtungen zu 18 Aktionen, vier Vergleichen, fünf Traineransichten und den Übungen. Für jedes Vergleichspaar gibt es eine stumme Videodatei, in der beide Seiten mit demselben Bildschritt laufen. Der Bezugspunkt 0 bezeichnet die gewählte Bewegungsphase. Die Zeitstempel im Player zeigen weiterhin die Zeit beider Quellbilder. Die manuell gesetzten Handpositionen stehen in `TRACES` als Versatz, x und y im 576 × 1024 Pixel großen Bild. Ein leerer Bildpunkt unterbricht die Spur.

[Sechs Einzelbilder](https://loggel.github.io/static-pages/grunwald-schlaghand/#schlagbahn) vergleichen die Bilder 480 bis 482 mit 1202 bis 1204. Jede Reihe beginnt bei ähnlicher Handschuhposition. Die Ellenbogenpositionen in `PASSAGES` sind aus der Ärmelkontur geschätzt. Die Ansicht [Faustbahn](https://loggel.github.io/static-pages/grunwald-schlaghand/#schlagbahn-path) vergleicht zusätzlich vier Paare beim Überschreiten der Bildspalte 475. Maßgeblich sind die x- und y-Differenz über die beiden angrenzenden Bilder. Die Verschiebungen sind Bildkoordinaten der von Hand gesetzten Marken, keine Maße im Raum. Die Ansicht [Handschuh](https://loggel.github.io/static-pages/grunwald-schlaghand/#schlagbahn-glove) vergrößert die gleiche Bildregion ohne Hilfslinien.

Weitere Direktlinks sind [der Technikwechsel](https://loggel.github.io/static-pages/grunwald-schlaghand/#vergleich-4-41), [die sechste Folge](https://loggel.github.io/static-pages/grunwald-schlaghand/#aktion-6-658) und [die Bildübersicht](https://loggel.github.io/static-pages/grunwald-schlaghand/#serie-drive). Eine erledigte Übung wird nur im lokalen Browserspeicher vermerkt.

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
