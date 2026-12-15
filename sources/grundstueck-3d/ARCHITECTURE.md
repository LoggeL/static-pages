# Grundstück-Viewer – Aufbau und Schnittstellen

Vier Ansichten auf dieselben Plandaten:

| Ansicht | id | Technik | lädt |
|---|---|---|---|
| Plan (2D) | `plan` | SVG, ohne three.js | sofort (Start) |
| 2,5D | `iso` | three.js, orthografisch | auf Wunsch |
| 3D | `3d` | three.js, perspektivisch, dasselbe Modell | auf Wunsch |
| Scan | `scan` | Gaussian Splat (Spark) mit Hausmodell | auf Wunsch |

## Verbindliche Quellen

`src/house/spec.js` ist die einzige Quelle für alle Hausmaße. `public/scene/scene.json` ist die
Quelle für Grundstück, Grenzen, Gebäude und Kanal. `src/core/site.js`
(`computeSitePlacement`) legt fest, wo das Haus steht. Keine Ansicht trägt eigene Maße ein,
wenn sie aus diesen Quellen ableitbar sind. (`public/Hausentwurf-Wattenheim.pdf` ist vom
22.11. und damit älter als `spec.js`; bei Abweichungen gilt `spec.js`.)

## Verzeichnisse und Zuständigkeiten

```
src/core/          reine Logik, kein DOM, kein three.js
src/house/         Plandaten und abgeleitete 2D-Zeichnungen, kein three.js
src/app/           Zustand, Routing, Tasten, Ansichtswechsel, Messablauf
src/ui/            Oberfläche: CSS, Panel, Dialoge, Overlay (Linien/Labels), Profil, Tour
src/views/plan/    Plan-Ansicht (2D)
src/views/model/   2,5D und 3D: Kameras, Licht, Materialien, house/, site/
src/views/scan/    Splat-Ansicht
dev/               Export-Seite (für tools/export_house.mjs) und Modell-Testseite (nicht Teil des Builds)
```

Einstieg ist `src/main.js`; `haus.html` leitet nur noch in die App weiter.

## Gestaltung

Helle „Architektur-Atlas“-Anmutung: warmes Papierweiß, dunkle grünlich-graue Tinte, Petrol als
Akzent, Terrakotta für Dächer, Sandstein für Fenstergewände. Die Grundfarben stehen in
`src/ui/tokens.css` (CSS) bzw. `src/ui/palette.js` (SVG/three.js); Materialien, Texturen, Licht
und die Zeichnungsstile bringen daneben eigene Töne mit. Systemschrift, keine externen Schriften
oder Bilder für die Oberfläche.

## Koordinaten

- **Welt**: Meter, Y oben. +Z Dautengasse, −Z Garten (Flst. 215), +X Hof/Kanal, −X Grenze 215/3.
  Sonne (Nachmittag): Richtung zur Sonne ≈ (0,45 · cos h, sin h, −0,89 · cos h), Höhe h ≈ 38°.
- **Haus lokal**: Ursprung Grundrissmitte auf OKFF EG. X ∈ [−5,5; 5,5] (−X Dautengasse,
  +X Garten), Z ∈ [−3,575; 3,575] (−Z Grenze 215/3, +Z Hof), Y Höhe über OKFF EG.
  Seiten-Schlüssel wie in spec.js: `south` = Dautengasse (−X), `north` = Garten (+X),
  `east` = Hof (+Z), `west` = Grenze (−Z). Es sind keine Himmelsrichtungen.
- **Platzierung**: `placement = computeSitePlacement(cfg, ground, HOUSE_SPEC, corridor)`;
  `group.position.fromArray(placement.center)` (Array [x, okffEgY, z]),
  `group.rotation.y = placement.rotationY`. Gelände-Höhe OKFF EG: `placement.terrain.okffEgY`;
  `placement.cornersXZ` sind die Hausecken in der Welt.

## Geschosse (`level`), in allen Ansichten gleich

| level | Plan (2D) | 2,5D / 3D / Scan |
|---|---|---|
| `full` | Lageplan, Haus als Dachaufsicht | ganzes Haus mit Dach |
| `og` | Grundriss OG | Dach, Dachraum, OG-Decke weg; OG-Wände auf `CUT_HEIGHT` geschnitten |
| `eg` | Grundriss EG | zusätzlich OG weg; EG-Wände auf `CUT_HEIGHT` geschnitten |
| `cutaway` | wie `eg` | Puppenhaus: kein Dach, die zur Kamera zeigenden Außenwände fehlen, Geschosse in voller Höhe |

## Materialien – `views/model/materials.js`

```js
createMaterials({ anisotropy, quality }) → { get(name): THREE.Material, dispose() }
```
`get` liefert eine gemeinsam genutzte Instanz (nicht verändern, sonst `.clone()`).
**UV-Konvention: UVs aller Geometrien sind in Metern** (Wände: u waagerecht, v = Höhe;
Böden/Gelände: u = x, v = z). Das Material setzt `repeat` passend zur Kachelgröße.
Namen: `plaster plasterInner stonePlinth sandstone roofTile roofRidge roofWood windowFrame glass
doorWood zinc steel concrete wallCut floorWood floorTile floorScreed stairWood fabric fabricAccent
kitchenFront kitchenTop ceramic appliance wood water power grass soil paving gravel asphalt
neighbor neighborRoof foliage bark fence sewer manhole`.
Muss ohne DOM (Node-Tests) ein einfarbiges Ersatzmaterial liefern statt zu werfen.
`roofTile` wird auch für instanzierte Einzelziegel genutzt (instanceColor für Farbstreuung).

## Haus – `views/model/house/`

`index.js` setzt zwei unabhängige Teile zusammen (beide in Haus-lokalen Koordinaten):

```js
// exterior/index.js – Außenwände mit Öffnungen, Fenster, Türen, Gewände, Sockel, Dach,
//                     Rinnen, Außentreppen, Gartenstufe, Geländer
createExterior({ spec, materials, quality }) → {
  group, apply({ level, hiddenSides }), setGround(fn|null), dispose() }
// interior/index.js – Böden, Decken, Innenwände und -türen, Treppen innen (U-Treppe,
//                     Eingangslauf), Möbel, Leitungen
createInterior({ spec, materials, quality, serviceDesign }) → {
  group, apply({ level, hiddenSides, furniture, services: { water, power } }), dispose() }
```
`hiddenSides` ist ein `Set` aus Seiten-Schlüsseln (nur bei `cutaway` nicht leer).
`setGround(fn)`: `fn(localX, localZ) → lokale Geländehöhe` (Sockel und Treppenfüße reichen bis
dahin; ohne Funktion bis y = −1,95). Schnitthöhe `CUT_HEIGHT` steht in `house/constants.js`;
Schnittflächen bekommen das Material `wallCut`. Bei `quality: 'low'` weniger Einzelteile
(z. B. Dachziegel als Textur). Jedes Mesh, das beim Messen angetippt werden darf, bleibt ein
normales Mesh oder InstancedMesh in der Gruppe.

`createHouseModel({ spec, materials, quality, serviceDesign }) → { group, setLevel, setViewDirection(dx, dz),
setFurniture, setServices, setGround, getBounds(level), dispose }`

## Gelände und Umgebung – `views/model/site/`

```js
createSiteModel({ cfg, ground, placement, spec, materials, quality }) → {
  group,                      // Weltkoordinaten
  apply({ scope, neighbors, vegetation, bounds, sewer, baugrenze, house, corridor }),
  setCorridor(m),             // Schutzstreifen je Seite
  setViewDirection(dx, dz),   // Welt, vom Haus zur Kamera: störende Nachbarn bis auf den Sockel gekappt (dx = dz = 0: Draufsicht)
  groundHeight(x, z),         // dargestellte Geländehöhe
  getBounds(),                // THREE.Box3 des Geländeausschnitts
  dispose() }
```
`scope: 'house'` blendet Umgebung aus (ruhiger Studioboden unter dem Haus). Unter der
Hausfläche liegt das Gelände tief genug, dass nichts in Räume ragt. Grenzen, Kanal mit
Schutzstreifen und Baugrenze sind hier als auf das Gelände gelegte 3D-Linien/-Flächen
gezeichnet (mit Tiefentest), nicht über das SVG-Overlay. Nachbarhöhen und -dächer, Oberflächen,
Bepflanzung und Mauermaße sind angenommen und stammen nicht aus Plänen.

## Licht und Renderer – `views/model/render-rig.js`

```js
createRenderRig({ canvas, quality }) → {
  renderer, scene, setStyle('iso'|'3d'), setScope('site'|'house'),
  fitShadows(box3), setSize(w, h, pixelRatio), render(camera), dispose() }
```

## Ansichten (von `src/app/` benutzt)

Jede Ansicht: `await createPlanView(opts)`, `createModelView(opts)` (mit `opts.kind` = `iso`
oder `3d`) bzw. `createScanView(opts)`.

```js
opts = { host, cfg, base, ground, hooks, stats, state: { level, layers, scope, corridor },
         placement, initial /* getViewState() der vorigen Ansicht */, kind, tier, signal, onProgress }
view = {
  kind, el,
  overlayLines,     // true: SVG-Overlay zeichnet Grenzen/Gebäude/Kanal (nur scan); sonst nur Labels + Messungen
  proj: { w, h, near, margin, topDown, toClip([x,y,z], out) → [x,y,z,w], labelDist(p) },
  sampler: { kind, title, sampleMany(points, topY) } | null,     // für das Höhenprofil
  pickAt(clientX, clientY, { multi, touch }) → Promise<{ point, src, … } | { error }>,
  doubleAt(clientX, clientY), metersPerPixel(),
  home(), topView(), zoomBy(f), panBy(fx, fy), rotateBy(±1), setViewpoint('street'|'hof'|'garden'|'air'),
  focusOn(points), focusHouse(),
  getViewState() → { cx, cz, mpp, azimuth? }, setViewState(s),
  setState({ level, layers, scope, corridor, placement }),  // Teilobjekte erlaubt
  keyDown(code) → boolean, keyUp(code), clearKeys(),
  requestOverlay(), suspend(), resume(), dispose() → string[] }
hooks = { onFrame(), onTap(x, y, touch, alt), onDouble(x, y), onHover(x, y, alt), onLeave(),
          onResize(w, h), toast(text, ms, warn), onStatus(text), onViewChange(),
          fitPad() → { top, right, bottom, left } /* von der Oberfläche verdeckte Ränder */ }
```
`state.layers = { bounds, buildings, sewer, baugrenze, house, water, power, vegetation,
furniture, labels, dimensions, aerial }`, `state.scope = 'site' | 'house'`.

Zusätzlich nur `scan`: `setTier(tier, { signal, onProgress })`, `warmPicker()`, `updateSceneStatus()`,
`houseSampler` (Höhenprofil am Haus bei „Nur Haus“), der Hook
`onPickState('idle'|'preparing'|'ready'|'failed', err)` und beim Laden ein Fehler mit
`name === 'ContextLostError'` (aus `contextLostError()`). Den Verlust des Kontexts in der
sichtbaren Ansicht melden `iso`, `3d` und `scan` über den Hook `onContextLost(view)`.

Overlay (`ui/overlay.js`, Stile in `ui/overlay.css`): `setSize(w, h)`, `setStatic({ boundaries,
buildings, sewer, wallH })`, `setBaugrenze(bg)`, `setHouse(data|null)`, `setCorridor(m)`,
`render(scene, proj)`; `scene.lines === false` zeichnet keine Plan-Linien, nur Labels und
Messungen. Labels werden nach Wichtigkeit ausgedünnt, damit sie sich nicht überdecken. Eine Ansicht kann mit
`proj.obstacles()` Bildschirmflächen (z. B. das Haus) angeben, die Labels freihalten.

Die Ansicht behandelt ihre Gesten selbst (Ziehen, Zoom, Drehen) und meldet nur echte
Antipper über `onTap`/`onDouble`/`onHover`. Sie zeichnet selbst nur bei Bedarf und ruft
`hooks.onFrame()` nach jedem Bild, das `requestOverlay()` verlangt oder die Kamera ändert.

`src` je Messpunkt (core/measure.js): `g` Boden gemessen, `e` geschätzt, `s` Splat-Oberfläche,
`h` Hausmodell, `p` Planpunkt.

## Grenzen, die bleiben

- Start-Chunk ≤ 45 KB gzip ohne three.js/Spark, CSS des Starts ≤ 8 KB gzip
  (`tools/check_bundle.mjs`). Alles andere per dynamischem `import()`.
- Speicherformate (localStorage) und alte Deep-Links (`#haus…`, `#innen…`, `#blender`,
  `#leitungen…`, `#planabgleich…`, `#eg`, `#og`, `#schnitt`, `#grundriss`, `#aussen`,
  `?tier=`) bleiben gültig.
- Neue Links: `#plan`, `#iso`, `#3d`, `#scan`, jeweils mit `-eg`, `-og`, `-schnitt` und
  zusätzlich `-haus` (nur Haus).
- Rendern nur bei Bedarf; `dispose()` gibt WebGL-Kontext und Speicher frei.
