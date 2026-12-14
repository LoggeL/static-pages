# Golf 1 Cabrio mit AKR und CE2

Der 2D-Plan und die 3D-Ansichten verwenden denselben Kontaktsatz in `wires.js` und die Stromkreise in `circuits.js`. Die 3D-Geometrie in `view3/` dient der räumlichen Orientierung. Sie enthält keine Maße für die Kabelkonfektion. Die Quellen, Annahmen und offenen Punkte stehen im Reiter Hinweise.

## Lokaler Build

In diesem Ordner erzeugen `npm ci` und `npm run build` die eigenständige Datei unter `public/golf-1-cabrio-akr/index.html` im Hauptprojekt. Three.js und der Lizenztext sind eingebettet. Für die Galerie und den Export nach `docs/` folgt der reguläre Vite-Build im Hauptprojekt.

## Direktaufrufe

* `#3d` öffnet den Kabelbaum.
* `#3d/low/car/A1-1` zeigt das Abblendlicht im Cabrio.
* `#3d/rpm/dash/U1-6` öffnet den Drehzahlzweig am T14.
* `#3d/pump/front/G1-3/R12` zeigt den Prüfpunkt für das Pumpenrelais.

Zum Drucken wird der jeweils gewählte 2D-Stromlauf verwendet. Die 3D-Ansicht setzt WebGL 2 voraus.
