# MONDFLUT · Du bist der Mond

Ein Wasserphysik-Spiel auf winzigen Planeten. Der Spieler ist der Mond: Seine Schwerkraft zieht das Meer an,
er sammelt Wasserkugeln, schleudert sie, trägt Regen als Wolke und friert Dämme. Acht Welten und eine Sandbox.

Live: <https://loggel.github.io/static-pages/mondflut/>

## Aufbau
Vanilla JavaScript mit ES-Modulen, ohne Build-Schritt und ohne Abhängigkeiten. Die Module und ihre
Schnittstellen beschreibt [CONTRACT.md](CONTRACT.md).

- `src/sim/` – 2D-Partikelflüssigkeit (MLS-MPM) und Gelände als Signed-Distance-Feld
- `src/render/` – WebGL2-Wasser, Planet, Himmel, Mond und Effekte
- `src/game/` – Mondsteuerung, Wesen, Ziele und Level
- `src/ui/`, `src/audio.js` – Oberfläche, Eingabe und synthetisierter Klang

## Entwickeln
```bash
python3 -m http.server 8765 --directory sources/mondflut
node --test sources/mondflut/tests/*.test.mjs
node sources/mondflut/tools/publish.mjs   # kopiert nach public/ und docs/
```

Auf `localhost` bleibt das Spiel stumm, damit Tests nicht zu hören sind; `?ton` schaltet den Klang ein.
