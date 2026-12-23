# Laptop-Turm

Parametrisches Modell (build123d), Blender-Szene und Webseite für einen stapelbaren Turm. Noch nichts davon ist gedruckt erprobt.

1. `uv run --no-project --python 3.12 --with build123d,shapely,trimesh,manifold3d python model/turm.py` erzeugt `model/teile/`, `model/szene/`, `model/step/`, `model/manifest.json` und die 3MF-Datei. Eine weitere Etage ist eine Zeile in `ETAGEN`.
2. `python model/pruefen.py model` prüft Überschneidungen, Auszug, Stapeln, Kippen und Druckbarkeit.
3. In `render/`: `blender -b --factory-startup -P szene.py -- --preset hero --breite 1920 --samples 64 --out hero.png`
4. `statik/` enthält die Tragfähigkeitsrechnung, der Bericht steht in `statik/statik.md`. Nach jeder Änderung am Modell neu rechnen (Aufrufe am Ende des Berichts), sonst bricht `web/bauen.py` ab.
5. `python3 web/bauen.py` erzeugt `web/daten.js` und `web/modell.js`. Dafür müssen die three.js-Dateien aus `public/laptop-rack/lib/` in `web/lib/` liegen.

Die fertigen Druckdateien liegen in `public/laptop-rack/model/`. In der Git-Historie stehen die erste Fassung mit Geräten nebeneinander (Commit 6b64779) und der Turm mit 6 mm dicken Böden (Commit e78a659).
