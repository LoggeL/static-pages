# BA3000 · Design-Thinking-Kompetenz und Innovationskompetenz

Drei Vorträge mit je zehn Folien. Die Fälle sind erfunden. Die Notizen geben an, welche Quellen und welche eigenen Überlegungen jeweils eingeflossen sind.

- [Lichtkegel](https://loggel.github.io/static-pages/future-skills-3d-opus/) zeigt eine Schulklasse im Stadtmuseum.
- [Welches Grau war’s?](https://loggel.github.io/static-pages/future-skills-3d/) behandelt die Wahl einer Prägung im Musterstudio.
- [Warum steht Lea im Regen?](https://loggel.github.io/static-pages/im-regen/) spielt nach der Spätschicht an einer Bushaltestelle.

## Vortragen

Eine der Dateien `index.html` im jeweiligen Zielordner lässt sich direkt im Browser öffnen, auch ohne Internet. Mit der Leertaste, den Pfeiltasten oder dem Präsentationsklicker blättern. Auf dem Handy wischen. Alle wesentlichen Informationen sind sofort sichtbar. Auf Folien mit einer 3D-Szene lässt sich der Blickwinkel durch Ziehen ändern.

- S öffnet ein zweites Fenster mit Sprechtext, Vorschau und Steuerung. Bei erweitertem Desktop dieses Fenster auf den eigenen Bildschirm und die Folien auf den Beamer ziehen.
- F schaltet die Folien ins Vollbild. P hält die Bewegung an.
- N zeigt auf dem aktuellen Bildschirm die Notizen und die Quellen. Unter Zusatzmaterial steht der Link zur separaten Übung.
- 1 bis 9 und 0 springen zur jeweiligen Folie, 0 steht für Folie 10.

Die Druckansicht zeigt alle zehn Folien mit Standbildern. Auch bei fehlendem WebGL oder mit `?nogl` erscheinen die vorbereiteten Bilder.

## Erstellen

Im Ordner `sources/vortrag` ausführen. Für die Bushaltestelle wird zusätzlich der Szenencode der Übung verwendet.

```sh
npm ci --prefix ../im-regen
npm ci
npm run build
```

Der Build erzeugt die HTML-Dateien in `public` und `docs` unter `future-skills-3d-opus`, `future-skills-3d` und `im-regen`. Die Gruppenübungen haben in jedem Ordner den eigenen Dateinamen `uebung.html`.

Die Texte für die Leinwand stehen in `content.mjs` und `slides.mjs`, die Sprechtexte pro Folie in `text/`. Die 3D-Szenen liegen in `models/`, die Standbilder in `stills/`. Die HTML-Dateien enthalten Schriften, Modelle, Ersatzbilder und die jeweiligen Lizenztexte.
