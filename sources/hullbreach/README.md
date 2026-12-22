# Hullbreach

Weltraumschlacht-Simulator im Browser. Jedes Schiff ist komplett modelliert, mit begehbaren Räumen, und besteht aus Hunderten bis Tausenden einzelner Bauteile, die wirklich kaputtgehen.

## Starten

```bash
npm install
npm start
```

Danach http://localhost:5188 öffnen. `npm run build` schreibt das ganze Spiel in eine einzige Datei, `dist/index.html`, die auch ohne Server läuft.

## Was simuliert wird

- **Struktur:** Rumpf aus Zellen (4 x 3,2 x 4 m) mit feinem Schadensfeld. Verliert ein Teil die Verbindung, wird es zum eigenen Körper mit Masse, Drehimpuls und Kollision.
- **Luft:** Druck je Raum, Ausströmen durch echte Löcher, Schotten, Rückstoß des Lecks, Brände, die Sauerstoff brauchen, Besatzung, die erstickt.
- **Waffen:** Geschosse mit Durchschlag gegen Panzerung, Zünder im Inneren, Railguns quer durchs Schiff, Lenkwaffen, Torpedos, Nahbereichsabwehr, explodierende Magazine und Reaktoren.
- **Schilde:** vier Seiten mit eigener Ladung. Sechs Energiepunkte verteilen sich auf Schilde, Antrieb und Waffen. Railguns kommen geschwächt durch, Torpedos wirken erst an einer offenen Seite.
- **Flug:** Newtonsche Bewegung mit abschaltbarer Flughilfe.
- **Träger:** starten Abfangjäger und Bomber, die man selbst fliegen kann.

## Steuerung

| Taste | Wirkung |
|---|---|
| W/S, A/D, R/F, Q/E | Schub, Drehen, Nase hoch/runter, Rollen |
| Umschalt | Nachbrenner |
| Maus, linke/rechte Taste, Rad | Zielen, Feuern, Zoom, Abstand |
| 1 bis 4 | Waffengruppe von Hand führen (die anderen schießen selbst) |
| T, G, H | Ziel wählen, Raketensalve, Torpedo (beide lenken selbst) |
| ←, ↑, →, ↓ | Energie auf Schilde, Antrieb, Waffen, gleichmäßig |
| 5 bis 8 | Schild an Bug, Heck, Backbord, Steuerbord verstärken |
| J, K, V | Jäger starten, Staffelbefehl, selbst fliegen |
| B | durchs eigene Schiff gehen |
| Tab | Schadensabwehr, Räume entlüften |
| X, C, Esc | Flughilfe, Kamera, Pause |

## Prüfen

```bash
npm test
```

`tools/walk-test.mjs` prüft, ob jeder Raum zu Fuß erreichbar ist, `tools/shield-test.mjs` prüft die Schilde (mit `--tactics` misst es, welche Angriffe durchkommen), `tools/duel.mjs` gibt eine Balance-Tabelle aus, `tools/shot.mjs` macht stumme Screenshots ohne Fenster. Aufbau und Schnittstellen stehen in `docs/ARCHITECTURE.md`.
