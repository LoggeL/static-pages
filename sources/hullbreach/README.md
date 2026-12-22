# Hullbreach

Weltraumschlacht-Simulator im Browser. Jedes Schiff ist komplett modelliert, mit begehbaren Räumen, und besteht aus Hunderten bis Tausenden einzelner Bauteile, die wirklich kaputtgehen.

## Starten

```bash
npm install
npm start
```

Danach http://localhost:5188 öffnen. `npm run build` schreibt das ganze Spiel in eine einzige Datei, `dist/index.html`, die auch ohne Server läuft.

## Was es gibt

- **Sieben Schiffe:** Korvette, Fregatte, Zerstörer, Lanzenkreuzer, Kreuzer, Träger und Schlachtschiff.
- **Vier Stationen:** die Kampfstation Bastion, eine Werft, ein Habitat und eine Raffinerie. Sie kämpfen mit, versorgen eigene Schiffe und lassen sich zerstören oder entern.
- **Sieben Karten**, auf denen die Umgebung mitwirkt: Lufthülle, Ringstaub und Felsenstrom, Gewitterwolken, Wracks und Lavabrocken, ein Schwarzes Loch, Kometenböen, Strahlungsausbrüche.
- **Aufträge:** Gefecht, Stationsverteidigung, Stationssturm, Geleitzug und Letzter Stand, dazu ein Feldzug mit neun Missionen, Werft und zwei Enden.
- **Übung:** Ziele, Lektionen und Gegner auf Abruf, ohne Uhr und ohne Niederlage.
- **Führung:** Taktikkarte und Kommandosicht von oben, mit Befehlen an jedes eigene Schiff.
- Verbände springen aus dem Hyperraum ins Gefecht. Nach einem Sieg kann man weiterfliegen und mit der Flotte wieder hinausspringen.

## Was simuliert wird

- **Struktur:** Rumpf aus Zellen (4 x 3,2 x 4 m) mit feinem Schadensfeld. Verliert ein Teil die Verbindung, wird es zum eigenen Körper mit Masse, Drehimpuls und Kollision.
- **Luft:** Druck je Raum, Ausströmen durch echte Löcher, Schotten, Rückstoß des Lecks, Brände, die Sauerstoff brauchen, Besatzung, die erstickt.
- **Waffen:** Geschosse mit Durchschlag gegen Panzerung, Zünder im Inneren, Railguns quer durchs Schiff, Lenkwaffen, Torpedos, Lanzen, Minen, Täuschkörper, Nahbereichsabwehr, explodierende Magazine und Reaktoren.
- **Schilde:** vier Seiten mit eigener Ladung. Sechs Energiepunkte verteilen sich auf Schilde, Antrieb und Waffen. Railguns kommen geschwächt durch, Torpedos wirken erst an einer offenen Seite.
- **Entern:** Fähren setzen Marines ab, die sich Raum für Raum zur Brücke und zum Reaktor vorkämpfen. Man kann selbst mitgehen.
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
| N, P | Täuschkörper werfen, vier Minen hinter das Heck legen |
| ←, ↑, →, ↓ | Energie auf Schilde, Antrieb, Waffen, gleichmäßig |
| 5 bis 8 | Schild an Bug, Heck, Backbord, Steuerbord verstärken |
| J, K, V | Jäger starten, Staffelbefehl, selbst fliegen |
| L | Enterfähren zum Ziel schicken, wenn eine Schildseite offen ist |
| B | durchs eigene Schiff gehen, in der Enterfähre mitfliegen, mit den Marines an Bord gehen |
| Tab | Schadensabwehr, Räume entlüften |
| I, M | Kommandosicht, Taktikkarte |
| O | Fotomodus |
| U | Übungsleiste (nur in der Übung) |
| Enter | nach dem Sieg mit der Flotte hinausspringen |
| X, C, Esc | Flughilfe, Kamera, Pause |

## Prüfen

```bash
npm test
```

| Werkzeug | Zweck |
|---|---|
| `tools/test.mjs` | alle Tests ohne Browser, vier gleichzeitig |
| `tools/keys.mjs` | drückt jede Taste im echten Spiel, stumm und ohne Fenster |
| `tools/smoke.mjs` | startet ein echtes Gefecht und meldet Seitenfehler |
| `tools/bench.mjs` | misst Bildzeit, Dreiecke und Speicher |
| `tools/survive.mjs`, `tools/duel.mjs` | wie lange Schiffe durchhalten und wer gewinnt |
| `tools/shield-test.mjs --tactics` | welche Angriffe durch Schild und Abwehr kommen |
| `tools/shot.mjs` | stumme Screenshots ohne Fenster |

Aufbau und Schnittstellen stehen in `docs/ARCHITECTURE.md`.
