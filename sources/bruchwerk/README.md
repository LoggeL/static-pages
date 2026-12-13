# Bruchwerk

Ein deutschsprachiges 3D-Abrissspiel für Maus, Tastatur und Touch. In der Kampagne und der Meisterklasse gibt es je 18 Aufträge. Pro Auftrag sind maximal drei Sterne möglich. Im freien Spiel kannst du alle Schauplätze direkt öffnen und beliebig viele Züge ausprobieren.

## Spielen

[Bruchwerk starten](https://loggel.github.io/static-pages/bruchwerk/) oder nach dem Build `out/Bruchwerk.html` lokal im Browser öffnen. Das Spiel benötigt WebGL 2 und WebAssembly. Der Ton ist beim Start aus. Bestwerte, Sterne und Einstellungen liegen unter `bruchwerk-v1` im lokalen Browserspeicher. Wenn der Browser diesen Speicher sperrt, gelten sie für die laufende Sitzung. Verschiedene Domains und die lokale Datei haben getrennte Spielstände.

| Taste oder Geste | Aktion |
| --- | --- |
| Klick oder Tippen | Gewähltes Werkzeug einsetzen oder einen Schieber, einen Kessel, eine Kupplung oder einen Kahn betätigen |
| 1 bis 5 | Abrissbirne, Druckwelle, Fallgewicht, Magnet oder Trennsäge wählen |
| Ziehen | Mit der Säge schneiden, mit dem Magneten ziehen, sonst die Ansicht drehen |
| Rechts ziehen | Kamera drehen, auch mit Säge oder Magnet |
| Mausrad oder zwei Finger auseinander | Zoomen |
| Umschalt und Ziehen | Kamera verschieben |
| WASD, Q und E | In der Stadt fliegen und die Höhe ändern |
| G, L und I | Stadtplan, Auftragswahl und Hilfe öffnen |
| B und Eingabe | Bis zu fünf Eingriffe planen und den Ablauf starten |
| Leertaste, P und V | Zeitlupe, Pause und Wiederholung |
| T, C und R | Auslastung einblenden, Kamera zurücksetzen und neu aufbauen |
| H, K und F | Bedienoberfläche ausblenden, Foto speichern und Vollbild |
| M | Ton ein- oder ausschalten |

Mit zwei Fingern verschiebst du die Ansicht. Bei Säge und Magnet drehen zwei Finger die Kamera. Im Replay kannst du den Blickwinkel ändern und die Aufnahme vorwärts oder rückwärts durchgehen. Die Zeitachse verändert den laufenden Spielstand nicht.

### Direktlinks

- [Nordstadt](https://loggel.github.io/static-pages/bruchwerk/#nordstadt) umfasst 684 × 540 Spielmeter. Auf 285 Feldern stehen 247 bebaute Blöcke. Der Stadtplan springt zu einem gewählten Feld und aktualisiert die URL. Das Teilen der URL überträgt den Startort. Schäden und Wiederholungen bleiben in der laufenden Sitzung.
- [Wasserturm B14](https://loggel.github.io/static-pages/bruchwerk/#nordstadt/frei/B14) und [Anleger B4](https://loggel.github.io/static-pages/bruchwerk/#nordstadt/frei/B4) sind zwei Orte im freien Spiel. Ein Turm enthält anfangs knapp 965 m³. Vier beladene Kähne liegen auf dem Kanal.
- [Westhafen](https://loggel.github.io/static-pages/bruchwerk/#westhafen) spielt auf derselben Stadtkarte. Ein höher beladener Kahn legt beim ersten Eingriff ab. Die Container werden einzeln gewertet, sobald sie an Bord die Ziellinie passieren.
- [Staudamm](https://loggel.github.io/static-pages/bruchwerk/#staudamm), [Doppeldamm](https://loggel.github.io/static-pages/bruchwerk/#kaskade) und [Steinbruch](https://loggel.github.io/static-pages/bruchwerk/#steinbruch/profi) haben unterschiedliche Ziele für den Abfluss, die Speicherung und die Schwallwelle.
- [Hochbahn](https://loggel.github.io/static-pages/bruchwerk/#hochbahn), [Schüttwerk](https://loggel.github.io/static-pages/bruchwerk/#schuettwerk), [Gießerei](https://loggel.github.io/static-pages/bruchwerk/#giesserei) und [Fallwerk](https://loggel.github.io/static-pages/bruchwerk/#fallwerk) nutzen gekoppelte Wagen, rollende Kugeln, abkühlendes Metall und 102 kippende Platten.

Ein Link mit `#<ort>` öffnet die Kampagne. Mit `/profi` wählst du die Meisterklasse, mit `/frei` das freie Spiel. Die Bezeichnungen stehen in `src/sites.js` und in den dazugehörigen Bausteinen. Die Reihenfolge und Ziele legt `src/campaign.js` fest.

## Lokale Entwicklung

Getestet mit Node.js 24. Das vorgebaute WebAssembly-Modul liegt in `engine/bruchkern.wasm`. Zum Entwickeln im Ordner `sources/bruchwerk/` starten.

```sh
npm ci
npm run dev
```

Der lokale Server antwortet auf [Port 4287](http://127.0.0.1:4287/). Mit `PORT` lässt er sich ändern. Der Entwicklungsbuild stellt `window.app` für reproduzierbare Kamerabilder bereit.

Bei Änderungen am C++-Kern zuerst `npm run engine` ausführen. Dafür werden Clang mit wasm32-Unterstützung und wasm-ld benötigt. Der Build sucht ersatzweise den Linker einer lokalen Rust-Toolchain. `CXX` und `WASM_LD` überschreiben die Programmpfade.

### Export

```sh
npm run build
```

- `out/site/` enthält die statische Website. Alle Pfade sind relativ, das WebAssembly-Modul steckt im JavaScript. Dateien mit geänderten Inhalten erhalten eine neue Versionskennung.
- `out/Bruchwerk.html` enthält dieselben Bilder, Schriften, Quellenhinweise, Skripte und den Physikkern in einer einzigen Datei. Die Datei funktioniert mit deaktiviertem Netzwerk.

Für dieses Repository den Webexport nach `public/bruchwerk/` kopieren. Der Vite-Build im Wurzelverzeichnis erzeugt `docs/`. Vor dem Commit die Galerie und den Ordner `docs/bruchwerk/` prüfen.

```sh
mkdir -p ../../public/bruchwerk
cp -R out/site/. ../../public/bruchwerk/
cd ../..
npm ci
npm run build
```

### Prüfungen

```sh
npm test
npm run solve
npm run stress
```

Die Tests prüfen unter anderem Erhaltung von Volumen und Schwerpunkt beim Bruch, Impulsübertragung, Kontaktstabilität, Auftrieb, Abfluss, Gussmenge, Niederlagen und das Zurückspulen. Der Lösungstest führt für jeden Auftrag eine Folge von Kamerastrahlen und zulässigen Werkzeugen im Simulationskern aus. Er erwartet 36 Siege mit jeweils drei Sternen. Der Belastungstest schneidet nacheinander durch alle bebauten Blöcke. Er prüft Wertebereiche und Kapazitätsgrenzen, ohne die Bildrate des Browsers zu messen.

Für die folgenden Tests müssen die Playwright-Browser installiert sein. Bei Bedarf `npx playwright install chromium webkit` ausführen. Die Tests starten stumm und deaktivieren Audio-APIs. Für die Standardeinstellung bleibt der lokale Entwicklungsserver in einem zweiten Terminal offen.

```sh
ALL=1 npm run smoke
WK=1 npm run smoke
npm run chain
npm run touch
WK=1 npm run touch
npm run benchmark
```

`URL` wählt einen anderen Webexport oder eine lokale Datei, etwa `URL="file://$PWD/out/Bruchwerk.html" npm run smoke`. `SHOTS` benennt ein optionales Verzeichnis für Bildschirmaufnahmen. `ALL=1` prüft zusätzlich jeden Schauplatz im freien Spiel. Der Test `chain` spielt Westhafen, Steinbruch, Gießerei und Fallwerk mit normalen Eingaben durch und prüft das Leck in B14. Die Touch-Tests simulieren Fenstergrößen und Eingabegeräte im Desktop-Browser. Der Benchmark benötigt den Entwicklungsbuild. Er vergleicht sechs Stadtansichten mit und ohne Sichtbarkeitsprüfung und meldet die Zeit pro Bild. Diese Werte hängen vom Gerät und Browser ab.

### Aufbau und Grenzen des Modells

- `engine/` enthält den in C++17 geschriebenen Physikkern. Er verwendet feste Speicherbereiche, räumliche Hash-Tabellen, konvexe Kollisionskörper und einen iterativen Kontaktlöser mit Reibung. Der feste Zeitschritt beträgt 1/90 s.
- `src/structure.js` berechnet die Lastverteilung auf einem Netz von Verbindungen. Bei einem Bruch können sich ganze Gruppen lösen. `src/fracture.js` unterteilt konvexe Teile mit Schnittebenen und Voronoi-Zellen. Der Detailgrad der Bruchstücke sinkt bei hoher Last.
- `engine/water.h`, `engine/immersion.h`, `engine/canal.h`, `engine/runoff.h` und `engine/foundry.h` berechnen Becken, Verdrängung, Kanalwellen, Straßenabfluss und Metallschmelze. Für die Becken und den Straßenabfluss dienen Tiefenfelder als Näherung. Wasser und Metall im freien Fall werden bis zum Auftreffen getrennt bilanziert. Die Stadt berechnet den Abfluss lokal auf einem 88 × 88 m großen Bereich je Turm.
- `src/render.js` zeichnet mit WebGL 2. Die eigene Grafikschicht hält die Geometrie auf der GPU und aktualisiert die Transformationen in einer Textur. `src/visibility.js` fasst sichtbare Bereiche zusammen. Die Grafikeinstellung Automatisch passt die interne Auflösung und bei längerer Überlastung die Schatten und Effekte an.
- `src/replay.js` begrenzt die gespeicherten Zustände auf ein Datenbudget von rund 32 MiB. Bei vielen gleichzeitig bewegten Teilen verkürzt sich die verfügbare Aufnahme. Je nach Szene umfasst die Aufnahme höchstens 11,5, 17, 22 oder 26 Sekunden.
- Die Parameter sind für ein Echtzeitspiel ausgelegt. Lasten, Werkstoffe, Flüssigkeiten und Bruchgrenzen sind vereinfacht. Die Simulation eignet sich nicht für bautechnische Berechnungen.

### Grafik und Lizenzen

Die Szenen werden im Spiel erzeugt. Die Werkzeugmodelle entstehen mit `blender -b --factory-startup --python scripts/icons.py`. `npm run views` rendert die Vorschaubilder im laufenden Entwicklungsbuild neu.

Die Materialtexturen und Panoramen stammen von [Poly Haven](https://polyhaven.com/license). `node scripts/textures.mjs` lädt sie bei Bedarf neu und erstellt die WebP-Dateien. Die vorbereiteten Dateien sind im Repository enthalten. Die Schriften Barlow, Barlow Condensed und IBM Plex Mono werden über Fontsource eingebunden. Die genauen Materialseiten und Schriftlizenzen stehen im Export in `credits.txt` und im Spiel unter Einstellungen.
