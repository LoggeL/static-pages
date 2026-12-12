# SV Horchheim 1:2 SV Obersülzen

Spielbericht zum 15. Spieltag der Bezirksliga Rheinhessen am 8. November 2026 in Worms-Horchheim. Die Quellen sind auf der Seite und im PDF verlinkt.

## Erzeugen

Aus diesem Ordner mit Python 3 und Jinja2 ausführen. Für die kompakte Druckfassung kann zusätzlich FFmpeg verwendet werden.

```sh
python3 -B build.py /tmp/spielbericht-druck.html
```

Der Aufruf erzeugt die eigenständige Webseite in `public/spielbericht-obersuelzen/index.html`. Das optionale Argument ist der Pfad für die Druckvorlage. Diese in Chromium mit CSS-Papiergröße, Hintergrundgrafik, ohne Ränder und ohne Browser-Kopfzeilen nach `public/spielbericht-obersuelzen/spielbericht.pdf` drucken. Der QR-Code verweist auf die öffentliche Adresse dieses Berichts. Im Repository-Stamm übernimmt `npm run build` den Stand nach `docs/`.

## Bearbeiten

- `match.py` enthält Spielbogen, Quellen, Artikel, Toranalysen und Beobachtungen.
- `ratings.py` enthält den Bewertungsmaßstab und die redaktionellen Einzelkritiken nach Mannschaft und Rückennummer. Die Noten in den Spielerporträts und im PDF stammen aus dieser Liste. Für jede Note prüft der Build mindestens zwei verschiedene Szenenverweise.
- Jede Zeile in `scenes.txt` enthält Startzeit, Szenenzeit und Endzeit in vollen Videosekunden sowie Mannschaft, Kategorie, Titel und Beobachtung. Die Szenenzeit ist auch der Schlüssel in `refs` und in Verweisen wie `#szene-1724`. Die Zeitfenster können sich überschneiden.
- `stills/` enthält Einzelbilder aus dem verlinkten Veo-Video. Die Dateinamen geben den Zeitpunkt in Sekunden an. Die Markierungen liegen separat als SVG in der Vorlage. Zur Videowiedergabe ist eine Verbindung zu Veo erforderlich.
- In `fonts/` liegen Barlow Condensed und Inter Tight mit ihren OFL-Lizenzen. Die Webseite enthält beide Schriften und die Lizenztexte.
