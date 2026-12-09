# Dein erster Lernpodcast

Klickanleitung für die Praxisanleitung in der Pflege. Die Webansicht von NotebookLM leitete beim Test am 9. Dezember 2026 zu Gemini Notebook weiter. Die Bildschirmfotos zeigen die deutschsprachige Weboberfläche und Ausschnitte aus dem fiktiven Fall in `site/Fruehdienst.txt`.

## Entwicklung

Bearbeite die Dateien unter `site/`. Der Kurs nutzt ES-Module und benötigt zum Testen einen lokalen Webserver. Führe im Wurzelverzeichnis des Repos diese Befehle aus.

```sh
node --test sources/notebooklm-praxisanleitung/check.test.mjs
node sources/notebooklm-praxisanleitung/build.mjs
npm run build
```

Der erste Build kopiert die Kursdateien nach `public/notebooklm-praxisanleitung/`. Der Vite-Build der Galerie schreibt nach `docs/`. Wenn eine Datei entfällt, entferne auch die Kopie in `public/`.

## Inhalte

- `inhalt.js` enthält die Klickfolge. Die vier Werte für jedes Ziel sind linke und obere Position, Breite und Höhe in Prozent des jeweiligen Ausschnitts. Bei abweichenden Handyansichten gibt es eigene Koordinaten.
- `material.js` enthält die vier Gruppenfälle mit Primärquellen und die Lesetexte der Erzählstimme. `ton.js` steuert die Wiedergabe. Die neun MP3s wurden vorab mit Gemini 3.8 Flash TTS erzeugt. Die gesprochene Hörprobe stammt aus der Beispielausgabe von Gemini Notebook. Das vollständige Notebook ist privat.
- Die vier Folienbilder zeigen die originale KI-Ausgabe. Die unverständliche Beschriftung auf der vierten Folie ist Gegenstand der Suchaufgabe.
- Schriften und zugehörige Lizenzen liegen in `site/fonts/`. Der Kurs lädt nur lokale Assets. Eingaben aus dem freien Thema werden weder übermittelt noch dauerhaft gespeichert.
- Bei einer Änderung der Veröffentlichungsadresse müssen die Konstante `live` und der QR-Code in `site/bilder/kurs.svg` gemeinsam aktualisiert werden.
