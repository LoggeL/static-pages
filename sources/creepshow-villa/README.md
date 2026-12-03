# Creepshow · Die Villa Falkenstein

Ein begehbares Papiertheater zum Sommerstück 2026 „Creepshow“ des Kolpingtheaters Ramsen: Titelbild, Haus-Querschnitt, neun spielbare Schlüsselszenen, Pause und Schlussvorhang. Alles ist mit HTML, CSS und SVG gezeichnet; die Geräusche erzeugt die Web-Audio-API. Es gibt keine Bilddateien.

Die veröffentlichte Seite ist eine einzelne Datei: `public/creepshow-villa/index.html` (identisch unter `docs/creepshow-villa/`). Sie ist in der Galerie verlinkt, trägt aber `noindex`, damit Suchmaschinen sie nicht aufnehmen.

## Bauen

```bash
node sources/creepshow-villa/build.mjs
```

Das schreibt direkt nach `public/` und `docs/`, ohne den Vite-Build der Galerie anzustoßen.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/core/figuren.js` | Figurenfundus: alle Rollen und Kostüme als SVG |
| `src/core/engine.js` | Bühnentechnik: Figurenführung, Sprechblasen, Effekte, Licht, Ton |
| `src/core/base.css` | Bühne, Vorhang, Programmzettel, Navigation |
| `src/shell/` | Prolog, Hausplan, Pause, Schlussvorhang |
| `src/stations/s1…s9/` | je eine Szene (Texte, Bühnenbild, Knöpfe, Stil, Ablauf) |

Wie eine Station funktioniert, steht in [STATION-GUIDE.md](STATION-GUIDE.md). Die Seite enthält bewusst nur Rollennamen, keine Namen der Darstellerinnen und Darsteller.
