# Dein erster Lernpodcast

Klickanleitung für die Praxisanleitung in der Pflege. Die Webansicht von NotebookLM leitete beim Test am 9. Dezember 2026 zu Gemini Notebook weiter. Die Bildschirmfotos zeigen die deutschsprachige Weboberfläche und den fiktiven Fall in `site/Fruehdienst.txt`.

## Entwicklung

Bearbeite die Dateien unter `site/`. Der Kurs nutzt ES-Module und benötigt zum Testen einen lokalen Webserver. Führe im Wurzelverzeichnis des Repos diese Befehle aus.

```sh
node --test sources/notebooklm-praxisanleitung/check.test.mjs
node sources/notebooklm-praxisanleitung/build.mjs
npm run build
```

Der erste Build kopiert die Kursdateien nach `public/notebooklm-praxisanleitung/`. Der Vite-Build der Galerie schreibt nach `docs/`. Wenn eine Datei entfällt, entferne auch die Kopie in `public/`.

## Inhalte

- `inhalt.js` enthält die Klickfolge. Nach dem Upload verzweigt die Anleitung wahlweise nach `#recherche` für die Quellensuche mit Deep Research. `#uebungsfall` öffnet im dritten Schritt den Fall zum Lesen, Kopieren und Herunterladen.
- `aufnahmen.js` enthält für jede vollständige Aufnahme das Klickziel und den Ausschnitt in Originalpixeln. Die vier Werte stehen für die linke und obere Position, die Breite und die Höhe. Die Handyansicht hat eigene Aufnahmen. `ansicht.js` berechnet die Position für den Wechsel zwischen Gesamtbild und Ausschnitt. Kontoinformationen sind bereits in den Bilddateien abgedeckt.
- `material.js` enthält die vier Gruppenfälle mit Primärquellen und die Lesetexte der Erzählstimme. `ton.js` steuert die Wiedergabe. Die zehn Sprachaufnahmen wurden vorab mit Gemini 3.8 Flash TTS erzeugt. Die gesprochene Hörprobe stammt aus der Beispielausgabe von Gemini Notebook. Das vollständige Notebook ist privat.
- Die vier Folienbilder zeigen die originale KI-Ausgabe. Die unverständliche Beschriftung auf der vierten Folie ist Gegenstand der Suchaufgabe.
- Schriften und zugehörige Lizenzen liegen in `site/fonts/`. Der Kurs lädt nur lokale Assets. Eingaben aus dem freien Thema werden weder übermittelt noch dauerhaft gespeichert.
- Bei einer Änderung der Veröffentlichungsadresse müssen die Konstante `live` und die QR-Codes in `site/bilder/kurs.svg` und `site/bilder/uebungsfall.svg` gemeinsam aktualisiert werden. Der dritte QR-Code `notebooklm.svg` verweist auf die in `studio` angegebene Google-Adresse.
