# Grundstück · Plan, 2,5D, 3D und Scan

Quelltext des Viewers unter `public/grundstueck-3d/`. Die Seite ist als Karte in der Galerie
verlinkt und trägt weiterhin `noindex`.

Der Viewer zeigt das Gartengrundstück mit dem geplanten Haus in vier Ansichten auf dieselben
Plandaten:

| Ansicht | Inhalt | lädt |
|---|---|---|
| Plan | Lageplan und Grundrisse als SVG, ohne three.js | sofort (Start) |
| 2,5D | prozedurales three.js-Modell von Haus und Grundstück, orthografisch, drehbar | auf Wunsch |
| 3D | dasselbe Modell, perspektivisch | auf Wunsch |
| Scan | Gaussian Splat des Gartens (Spark, aus den Aufnahmen vom 14. und 21.11.2026) mit dem Hausmodell darin; je nach Qualitätsstufe 5,3 bis 35,8 MB | auf Wunsch |

- **Geschosse:** Dach (im Plan „Lageplan“), OG, EG und Schnitt (Puppenhaus; nicht im Plan).
  Umfang „Grundstück“ oder „Nur Haus“; ein mit „Nur Haus“ geöffneter Scan lädt keinen Splat.
- **Messen:** Strecke, Fläche, Höhe, Höhenprofil entlang einer Strecke und Nachkalibrierung des
  Maßstabs. Bei Strecke und Fläche rasten Messpunkte auf Gebäudeecken, Grenzpunkte und Schächte
  der eingeblendeten Ebenen ein.
- **Pläne und 360°:** Grundrisse, Dachaufsicht und Schnitte (mit Skizzen- und
  Leitungsüberlagerung) sowie in Blender gerenderte Innenräume und eine Außenansicht.
- **Ebenen:** die Flurstücke 213, 214 und 215 (aus dem Katasterplan 1:500 eingepasst) mit den
  angrenzenden Grenzen, die Gebäudeumrisse der Umgebung, Kanal mit Schächten und einstellbarem
  Schutzstreifen, Baugrenze (aus dem Bebauungsplan), Leitungsentwurf für Trinkwasser und Strom
  und im Plan ein Luftbild aus der Rekonstruktion.

**Was nur Anschauung ist:** Im Gelände von 2,5D und 3D sind die Höhen und Dächer der
Nachbargebäude, die Oberflächen (Rasen, Kies, Pflaster, Terrasse), die Bepflanzung und die Maße
der Mauern nicht aus Plänen, sondern angenommen. Auch die Hilfswände an den Gebäudeumrissen im
Scan (2,5 m) sind keine Planhöhen.

**Hausmaße:** Verbindlich ist `src/house/spec.js`. Das Planheft
`public/Hausentwurf-Wattenheim.pdf` (22.11.2026) ist älter; bei Abweichungen gilt `spec.js`.

## Bauen

```bash
npm install
# nur für den Scan nötig (der Splat liegt nur einmal im Repo, siehe unten):
cp ../../public/grundstueck-3d/scene/garden.sog public/scene/
python3 tools/build_splat_tiers.py --scene public/scene/scene.json --scene-dir public/scene \
  --work-dir /tmp/splat-tiers               # erzeugt garden-400k.sog, garden-1m.sog, garden-1600k.sog
npm run dev      # lokal ansehen
npm run build    # erzeugt dist/ und prüft den Start-Chunk (tools/check_bundle.mjs)
```

Die Quelle muss genau die in `scene.json` eingetragene sein (Stufe `max`: 35.779.355 B, Hash
`18a860cfc995`, 2.536.542 Splats). `build_splat_tiers.py` prüft das vor dem Bauen und bricht bei
einer anderen Datei mit den abweichenden Werten ab; eine absichtlich neue Quelle (neue Begehung)
wird mit `--new-source` eingetragen.

Veröffentlichen (nach `npm run build`, weiter in diesem Ordner):

```bash
rm -r ../../public/grundstueck-3d/assets      # alte Chunks, sonst bleiben sie neben den neuen liegen
cp -R dist/. ../../public/grundstueck-3d/     # die .sog-Dateien dort bleiben erhalten
cd ../.. && npm run build                     # im Repo-Wurzelverzeichnis: public/ nach docs/
```

Alle `.sog`-Dateien liegen im Repo nur im veröffentlichten Ordner `public/grundstueck-3d/scene/`
(und dessen Kopie in `docs/`); hier sind `public/scene/*.sog` per `.gitignore` ausgeschlossen. Die
Karte (`public/scene/map/`, rund 1,2 MB: 30 WebP-Kacheln mit 1,07 MB und das Bodenmodell mit
0,15 MB) wird mit `tools/build_map.py` erzeugt; danach hat `tools/trim_scan.py ortho` die Doppelung der
Nachbarmauer aus den Kacheln genommen (siehe Datengrundlage).

## Datengrundlage

- Zwei Begehungen im selben Koordinatensystem: 14.11.2026 und 21.11.2026 (die zweite ergänzt die
  erste). Registriert sind 1.058 Bilder aus drei Videos, davon 600 neue aus der zweiten Begehung.
  Rund 630 weitere neue Bilder mit dichtem Bewuchs ließen sich nicht verorten; dort bleibt das
  Modell lückenhaft bzw. unscharf.
- Quelle `public/scene/garden.sog`: 2.536.542 Splats, SH 3, 35,8 MB (SOG v2).
- Getrimmt (`tools/trim_scan.py`): In der zusammengeführten Aufnahme (2.599.763 Splats, 40,1 MB, Hash
  `078567d79a66`, im Git-Verlauf bei c71725f) stand hinter der Mauer an der Grenze 213/214 (Haus Nr. 4) eine
  zweite, gekippte Kopie von Mauer und Fenstern, aus schlecht registrierten Bildern der zweiten Begehung.
  Sie lag 0,6 m (bei z = −10 m) bis 1,7 m (z = +5 m) neben der Grenze und bis 1,4 m zu hoch; die erste Begehung
  allein liegt dort auf der Linie. Überall sonst decken sich beide Aufnahmen (bester Versatz je 6 × 6 m
  Block 0,0 m), eine neue Ausrichtung war also nicht nötig. Entfernt wurden 63.221 Splats mit z von −11,5
  bis 6,4 m und x hinter einer Linie bei 5,5 … 5,95 m (`CUT_KNOTS` im Werkzeug); der Streifen jenseits der
  Mauer ist damit im Scan und im Orthofoto leer. Wer die Aufnahme neu zusammenführt, muss den Schnitt
  wiederholen oder prüfen, ob die Doppelung noch auftritt.
- Qualitätsstufen (`tools/build_splat_tiers.py`, `--decimate-adaptive`):

  | Stufe | Datei | Splats | SH | Positionen | Größe |
  |---|---|---|---|---|---|
  | Niedrig | `garden-400k.sog` | 400.000 | 0 | 16 Bit (bis ±1,9 cm gerundet) | 5,3 MB |
  | Mittel | `garden-1m.sog` | 1.000.000 | 0 | 16 Bit (bis ±1,9 cm gerundet) | 13,0 MB |
  | Hoch | `garden-1600k.sog` | 1.600.000 | 1 | 32 Bit (ExtSplats) | 21,7 MB |
  | Maximal | `garden.sog` (Quelle) | 2.536.542 | 3 | 32 Bit (ExtSplats) | 35,8 MB |

  „Hoch“ ist eine eigene Datei mit nur dem ersten SH-Band, passend zu `render.maxSh` 1; ein Wechsel
  zwischen „Hoch“ und „Maximal“ lädt deshalb die andere Datei.
- Karte: Orthofoto und Bodenmodell aus der Rekonstruktion (`tools/build_map.py`), Kartenbild über
  x −16 … 16 m und z −40 … 16 m, Karte insgesamt x −54 … 51 m und z −48,5 … 38,5 m.

## Aufbau

`index.html` lädt nur `src/main.js`. `src/app/boot.js` prüft `scene.json`, lädt das Bodenmodell
`map/ground.json` und den Hausentwurf und zeigt den Plan. 2,5D, 3D, Scan, Dialoge und Tour kommen
per dynamischem `import()` erst bei Bedarf; `tools/check_bundle.mjs` hält den Start-Chunk bei
höchstens 45 KB gzip ohne three.js und Spark, das Start-CSS bei höchstens 8 KB.

| Ort | Zuständig für |
|---|---|
| `src/core/` | Logik ohne three.js: Szene prüfen (`scene.js`), Bodenmodell, Lage und Abstände des Hauses (`site.js`), Baugrenze, Einrasten, Messdaten und CSV |
| `src/house/` | Hausentwurf ohne three.js: `spec.js` (alle Hausmaße), Bemaßung, Leitungen, Grundriss- und Schnittzeichnungen, Prüfpanel (`controller.js`) |
| `src/app/` | Zustand, Deep-Links (`router.js`), Ansichtswechsel (`view-manager.js`), Laden, Qualität und Fehlerkarten (`loading.js`), Messablauf, Tasten |
| `src/ui/` | CSS, Seitenleiste, Menüs, Dialoge, SVG-Overlay für Linien und Maßzahlen, Höhenprofil, 360°-Tour |
| `src/views/plan/` | Plan |
| `src/views/model/` | 2,5D und 3D: Kameras, Licht, im Code erzeugte Materialien, `house/` (Außenhülle, Innenausbau), `site/` (Gelände, Nachbarn, Bewuchs, Linien) |
| `src/views/scan/` | Scan: Splat laden, Qualitätsstufen, Haus im Scan, Punktbestimmung |
| `dev/` | nur die Export-Seite (für `export_house.mjs`) und die Modell-Testseite; nicht Teil des Builds |
| `haus.html` | nur noch Weiterleitung der früheren Haus-Seite in die App |
| `public/scene/scene.json` | Titel, Transformation, Startansicht, Grenzen, Kanal, Gebäude, Qualitätsstufen (`splats`) und Karte (`map`) |

Schnittstellen und Koordinaten stehen in [ARCHITECTURE.md](ARCHITECTURE.md). three.js 0.180.0 und
Spark 2.4.0 sind exakt gepinnt; Spark 2.4.0 liest nur SOG Version 2.

- **Links:** `#plan`, `#iso`, `#3d`, `#scan`, ergänzt um `-eg`, `-og` oder `-schnitt` und `-haus`
  (nur Haus). Die alten Links (`#haus…`, `#innen…`, `#grundriss` usw.) gelten weiter.
- **Speicher:** Gezeichnet wird nur bei Bedarf. Der Plan bleibt im Hintergrund erhalten, die
  anderen Ansichten werden beim Verlassen freigegeben. Sparks Worker-Pool bleibt nach dem Scan
  bis zum Neuladen am Leben (Messung vor dem Umbau, Handy-Emulation auf dem Mac, 21.11.2026: rund
  100 bis 900 MB Mehrbedarf); auf Touch-Geräten bietet die App deshalb nach dem Verlassen des
  Scans und nach dem Herunterschalten der Stufe „Seite neu laden“ an.
- **Punkte im Scan:** Ein Web Worker (`pick-worker.js`) summiert die Gaußglocken entlang des
  Klickstrahls von vorn nach hinten auf und nimmt die Tiefe, bei der die Deckkraft 35 % erreicht;
  beschleunigt über mehrstufige Gitter (identisch zur linearen Suche).
- **Höhenprofil:** im Plan aus dem Bodenmodell (geschätzte Abschnitte gestrichelt), in 2,5D, 3D
  und Scan über lotrechte Strahlen auf die sichtbare Oberfläche.
- **Messungen** bleiben im Browser (Schlüssel `grundstueck-viewer:v2:<Pfad>|<frame>`, einmalige
  Übernahme aus v1).

## Werkzeuge (`tools/`)

```bash
# Splat-Stufen bauen und splats.tiers in scene.json füllen (count, bytes, hash, sh, pos_round_mm)
python3 tools/build_splat_tiers.py --scene public/scene/scene.json --scene-dir public/scene \
  --work-dir <tmp> [--only niedrig,mittel] [--gpu cpu] [--skip-build] [--new-source]
  # --skip-build: nur prüfen und eintragen; --new-source: abweichende Quelle absichtlich neu eintragen
# Karte: Orthofoto-Kacheln (WebP, 4 Stufen) und Bodenmodell, füllt den Block map
python3 tools/build_map.py --ortho <work/ortho/ortho_top_plain.png> --npz <work/ortho/ortho.npz> \
  --scene public/scene/scene.json --out-dir public/scene
# Doppelung der Nachbarmauer aus Scan (PLY) und Orthofoto-Kacheln schneiden, Ablauf im Kopf des Werkzeugs
python3 tools/trim_scan.py ply <garden.ply> <garden-getrimmt.ply> --scene public/scene/scene.json
python3 tools/trim_scan.py ortho --scene public/scene/scene.json --scene-dir public/scene
# Hausdateien neu erzeugen (nach Änderungen an spec.js oder am Modell), in dieser Reihenfolge
node tools/export_house.mjs
blender --background --factory-startup --python tools/blender_render.py
# nach vite build (läuft in npm run build): Start-Chunk ≤ 45 KB gzip ohne three/Spark, CSS ≤ 8 KB
node tools/check_bundle.mjs
# Messharness (headless Chromium, stumm); Szenarien 2d (Plan), 3d und orbit (Scan), switch, tiers,
# check-tiers (orbit: echte Maus-Ziehgeste ab der Startansicht mit GPU-Zeit je Render und Long Tasks)
node tools/perf.mjs --url http://127.0.0.1:<port>/ --playwright <pfad>/node_modules/playwright \
  --profile desktop|mobile|mobile-cpu4|mobile-cpu6 --gpu metal|swiftshader --scenario 3d --tier max --out <json>
```

`export_house.mjs` (braucht Chrome oder Chromium, sonst `CHROME=<Pfad>`) schreibt
`public/Hausentwurf-214.glb`, `public/blender/haus.glb` und den Zwischenstand für Blender.
`blender_render.py` erzeugt daraus in `public/blender/` die 360°-Bilder, die Standbilder, die
Außenansicht und `Wohnhaus-214.blend`. Optionen stehen in den Kopfzeilen beider Skripte.

`build_splat_tiers.py` nutzt `@playcanvas/splat-transform@3.12.0` (`--decimate-adaptive`; die
Alternative `importance` über `tools/prune_importance.py` war im Bildvergleich deutlich
schlechter). Die Orthofoto-Eingaben stammen aus der Rekonstruktion und liegen nicht im Repo.

## scene.json – Kurzreferenz `map` und `splats`

`map` (von `build_map.py` geschrieben):

- `extent` [x0, x1, z0, z1] – Grenzen der Karte in Weltmetern; `start` – Ausweich-Ausschnitt des
  Plans, falls die Flurstücke 213 bis 215 fehlen; `grid_m` – Rasterweite; `min_mpp` – stärkster
  Zoom (Meter je Bildschirmpixel)
- `image` (Luftbild-Ebene): `dir`, `format`, `version` (Hash, Cache-Schlüssel), `bounds`, `res`
  (m/px der Stufe 1), `size`, `tile`, `overlap`, `levels` [{`f`, `size`, `tiles` [[tx, ty] …]}] –
  nicht gelistete Kacheln sind absichtlich leer; `bytes`
- `ground`: `file`, `version`, `bounds`, `cell`, `cols`, `rows`, `bytes`,
  `accuracy_m` {`measured`, `estimated`} (p90 der Gegenprobe)

`splats`:

- `source` – Quelldatei; `auto` – Geräteklasse → Stufen-id (`software`, `phone_weak`, `phone`,
  `laptop_weak`, `laptop`, `desktop_strong`)
- `tiers` [{`id`, `label`, `hint`, `file`, `count`, `bytes`, `hash`, `sh`, `ext`, `build`
  ({`method`, `target`, `sh`} oder `null` = Quelldatei), `render` {`pixelRatio`,
  `motionPixelRatio`, `maxStdDev`, `minAlpha`, `minPixelRadius`, `maxPixelRadius`, `clipXY`,
  `minSortIntervalMs`, `maxSh`}}]. `count`, `bytes`, `hash` und `sh` schreibt
  `build_splat_tiers.py`; der Client prüft die heruntergeladene Datei gegen `bytes` und `count`.
- Stufen mit `ext: false` speichern Positionen mit 16 Bit. `pos_round_mm` (Pflicht bei diesen
  Stufen, von `build_splat_tiers.py` aus `meta.json` berechnet) ist die größte Rundung in mm
  Weltmaß; das Qualitätsmenü zeigt sie an (heute ±19 mm am Rand der Aufnahme).
- `auto`: Laptops und starke Rechner bekommen „hoch“. „max“ ist nur von Hand wählbar: Bei einer echten
  Drehgeste ab der Startansicht stockt es auch auf einem M5 Pro (Sparks synchrones Zurücklesen
  der Tiefen, `getBufferSubData`), siehe `perf.mjs --scenario orbit`. In Bewegung rendert „max“
  mit `motionPixelRatio` 1,0 (Ruhebild 2,0): Bei 2,6 Mio. Splats halbiert das die GPU-Zeit je Bild.
  Die Speicherziele der Spezifikation (6.2 Nr. 11, gesetzt für 1,79 Mio. Splats) verfehlt „max“
  mit der neuen Szene: JS-Heap 283 MB, weil Spark die Splat-Daten auch im Hauptthread hält
  (≈ 96 B je Splat); siehe Hinweis unter SPEC 6.2.

Die Qualitätswahl wird je Gerät unter `grundstueck-viewer:quality:v1:<Pfad>` gemerkt; `?tier=<id>`
erzwingt eine Stufe für einen Aufruf.

## Maßstab, Grenzen und Kanal

Maßstab und Lage stammen aus der Einpassung des Katasterplans: Bruchsteinmauer, Mauer und
Hauswand zu 213 und das Tor liegen auf den Grenzen von Flurstück 214 (Tor auf 5 cm, Mauern
mit etwa 20 cm Streuung). Der Maßstab (2,434 m pro Modelleinheit) ist auf etwa ±4 % sicher:
Je nachdem, ob auch der Lattenzaun als Grenze gilt, ergibt die Einpassung 2,43 bis 2,52;
Wegbreite und andere Gegenproben sprechen eher für etwas weniger. Eine nachgemessene Strecke
entscheidet das und lässt sich über „Maßstab“ eintragen.

Die Grenzlinien sind auf etwa ±0,5 m eingepasst und kein amtlicher Grenznachweis; geprüft ist
die Lage nur an Flurstück 214. Die Höhen sind an den Schachtdeckelhöhen des Kanalplans
ausgerichtet (längs des Wegs etwa ±1°). Die Breite des Schutzstreifens am Kanal ist eine
Annahme – verbindlich ist die Vorgabe des Kanalbetreibers.

Planpunkthöhen beim Einrasten (eine Quelle der Wahrheit für alle Ansichten): In `scene.json` steht
dieselbe Ecke teils mehrfach (je Flurstück bzw. Gebäude) mit unterschiedlich geschätzter Höhe
(heute bis 0,35 m Unterschied). `unifyPlanHeights()` in `src/core/snap.js` fasst beim Laden alle
Einrastpunkte (Flurstücksecken, Gebäudeecken, Schächte) zusammen, deren Lage auf unter 1 cm
übereinstimmt: Alle bekommen die Lage des Schachts bzw. des ersten Vorkommens und eine gemeinsame
Höhe – die Deckelhöhe des Schachts, wenn einer dabei ist, sonst den Mittelwert. Die Stützpunkte der
Grenzlinien an diesen Ecken bekommen dieselbe Höhe. Eingerastete Messpunkte haben deshalb in allen
Ansichten dieselben Koordinaten, egal welches Duplikat die Ansicht trifft.
