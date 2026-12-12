# Blaue Ecke

Die Kampfanalyse zeigt 30 Szenen des K-1-Kampfs Grunwald gegen Nasrati, jeweils aus zwei Perspektiven. Die Webseite kommt ohne externe Dienste aus. Sie hat einen direkten Link und keinen Eintrag in der Galerie. Der Link ist öffentlich zugänglich.

## Inhalt und Veröffentlichung

Die HTML-, CSS- und JS-Dateien in diesem Ordner sind die bearbeitbare Vorlage. In `fight.js` stehen die Runden, Szenen, Trainerbewertungen, Stichproben, Vergleiche und Übungen. Die erste Ziffer einer Szenennummer bezeichnet die Runde, die zweite die Position in der Auswahl. Die Koordinaten der gelben Markierungen sind relativ zur vollen Hauptaufnahme, gemessen von links oben.

`python3 build.py` prüft die Medien in `public/grunwald-nasrati/media/` und kopiert die Seite nach `public/` und `docs/`. Die Medien und die lokal lizenzierten Schriften bleiben in `public/` erhalten. Auch der reguläre Vite-Build des Repositorys übernimmt diese Dateien.

Für lokale Tests muss der Webserver HTTP Range Requests unterstützen. Mit installiertem Playwright und den Browsern Chromium und WebKit lässt sich die Seite per `node test.cjs <Seiten-URL>` testen. Der Test prüft auch den Kamerawechsel und Szenenlinks.

## Filmmaterial

Die Originalaufnahmen bleiben lokal. Für eine optionale Neuberechnung der Ausschnitte dient `python3 media.py QUELLORDNER ZIELORDNER` mit FFmpeg. Im Quellordner liegen die Hauptaufnahme `Fight 17.mp4` und die fünf Aufnahmen der Runden in chronologischer Reihenfolge als `tribune-1.mp4` bis `tribune-5.mp4`. Ein leeres Zielverzeichnis verwenden, vorhandene Dateien werden übersprungen. Die Linkvorschau `preview.jpg` stammt aus der fertigen Seite.

Die Ausschnitte beginnen 3,60 Sekunden vor dem markierten Einzelbild und enden 4 Sekunden danach. Die Tribünenkamera ist über sichtbare Bewegungen zeitlich zugeordnet. Ihre Bildfrequenz ist niedriger. In der Urteilsverkündung wird der linke Tonkanal verwendet, da sich die Ansage in der Stereosumme weitgehend auslöscht.
