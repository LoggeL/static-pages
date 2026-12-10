# MONDFLUT – Modulvertrag

**„Du bist der Mond.“** Winzige runde Planeten im All mit Meeren, Bergen und Dörfern. Man steuert den Mond:
Seine Schwerkraft zieht das Meer an. Man hebt Flutberge, sammelt eine schwebende Wasserkugel, schleudert sie,
friert Dämme, trägt Wasser als Wolke und lässt es regnen. Das Wasser ist eine echte 2D-Partikelflüssigkeit
und der Kern von allem. Jede Mechanik muss durch das Wasser funktionieren.

## Art Direction
Nachtblaues All, leuchtend türkisfarbenes Wasser, winzige Häuser mit warmen Laternenfenstern, ein cremefarbener
Mond mit schläfrigem Gesicht. Stil: luminöses Bilderbuch, weiche Formen, Glow, liebevolle Kleinanimationen.
Keine Emojis, keine externen Assets, Fonts oder Netzwerkzugriffe. Alles wird per Code gezeichnet und synthetisiert.
Alle Spieltexte auf Deutsch mit korrekten Umlauten.

## Regeln
- Vanilla JavaScript, ES-Module, **kein Build-Schritt, keine Abhängigkeiten**. Läuft als statische Seite in einem Unterordner (nur relative Pfade).
- Nur die eigenen Dateien anlegen/ändern (siehe Tabelle). `src/config.js` und `src/sim/terrain.js` sind fertig und tabu.
- Code-Kommentare auf Deutsch, Bezeichner auf Englisch.
- Kein git, keine Änderungen außerhalb von `sources/mondflut/`.
- Eigene Tests unter `tests/` mit eigenem Dateinamen (`node --test tests/<name>.test.mjs`) oder Testseite `tests/<name>.html`.
- Browsertests: Server läuft unter `http://localhost:8765/` (Wurzel = `sources/mondflut/`). Im Browser-Pane einen **eigenen Tab** öffnen (`tabs_create`) und immer dessen `tabId` übergeben; andere Tabs nicht anfassen.

## Dateien und Zuständigkeit
| Datei | Wer |
|---|---|
| `src/config.js`, `src/sim/terrain.js`, `src/game/moon.js`, `src/game/session.js`, `src/main.js`, `index.html` | Integrator |
| `src/sim/fluid.js` | Fluid |
| `src/render/water.js` | Wasser-Renderer |
| `src/render/scene.js`, `src/render/fx.js` | Szene & Effekte |
| `src/game/entities.js` | Wesen & Ziele |
| `src/game/levels.js` | Level-Design |
| `src/audio.js` | Audio |
| `src/ui/ui.js`, `src/ui/input.js`, `styles.css` | UI & Eingabe |

## Koordinaten
Weltkoordinaten = Zellen, Welt 200×200, Planetenmitte (100,100), y nach unten. Winkel in Radiant:
0 = rechts, −π/2 = oben. `polar(angle, r)`, `angleOf(x,y)`, `radiusOf(x,y)`, `MAT` und `Terrain` kommen aus `src/sim/terrain.js`.
„Oben“ ist überall die Richtung vom Mittelpunkt weg.

Kamera (liefert main.js): `{ scale, ox, oy, width, height, dpr }`; `screenX = x*scale + ox` in CSS-Pixeln.
Beide Canvas (`canvas#gl` WebGL2, `canvas#fx` 2D) füllen den Viewport, Pufferbreite = `width*dpr`.

## Fluid – `src/sim/fluid.js`
`export class FluidSim { constructor(terrain) }` — läuft auch in Node (kein DOM).

Felder: `count`; `x, y, vx, vy` (Float32Array, Länge MAX_PARTICLES, Geschwindigkeit in Zellen/s); `state` (Uint8Array, 0 = Wasser, 1 = Eis);
`stats = { energy, fast, splashes: [{x,y,speed}] }` (mittleres |v|² des Wassers, Anzahl Partikel > 20 Zellen/s, höchstens 16 harte Aufschläge je Schritt).

Methoden:
- `step(dt)` – dt ist immer `DT`; Substeps intern. Radiale Schwerkraft `GRAVITY` zum Mittelpunkt. Nie in festes Gelände eindringen. Außenhülle `SKY_R`.
- `fill(predicate(x,y), spacing = PARTICLE_SPACING)` – setzt ruhendes Wasser an alle Gitterpunkte, für die predicate wahr ist und die nicht im Gelände liegen; gibt Anzahl zurück.
- `addWater(x, y, vx, vy, n, spread = 1.5)` → hinzugefügte Anzahl.
- `removeInCircle(x, y, r, max = Infinity)` → entfernte Anzahl (nur Wasser).
- `countInCircle(x, y, r)` → Wasserpartikel im Kreis (schnell; wird oft aufgerufen).
- `sample(x, y)` → `{ density, vx, vy }`; density 1 ≈ ruhendes Wasser.
- `totalWater()` → Wasser + Eis.
- `setMoon({ x, y, vx, vy, force, radius })` – gilt, bis neu gesetzt. force in [−1, 1]: positiv zieht an, negativ stößt ab, 0 = aus.
  **Spielgefühl (wichtig):** Mit force = 1 ca. 8 Zellen über dem Meer entsteht innerhalb 1 s ein deutlicher Flutberg; nach etwa 2 s
  hängt eine Wasserkugel (≥ 300 Partikel) am Mond, die ihm bei bis zu 40 Zellen/s folgt, ohne zu zerreißen, und beim Loslassen
  (force = 0) mit Schwung weiterfliegt und spritzend einschlägt. Abstoßung gräbt eine Mulde und schiebt Wellen.
- `freeze(x, y, r)` → neu gefrorene Anzahl. Eis ist ein starres, ruhendes Hindernis für Wasser und Körper (taugt als Damm und Brücke) und taut nach `ICE_SECONDS`.
- `melt(x, y, r)` → aufgetaute Anzahl.
- `coupleBodies(bodies, dt)` – bewegt runde Körper mit Zweiwege-Kopplung. Körper: `{ x, y, vx, vy, r, density, moonPull, fixed? }`
  (density relativ zu Wasser: < 1 schwimmt, > 1 sinkt; moonPull 0..1 = wie stark der Mond sie mitnimmt; fixed = unbeweglich, verdrängt aber Wasser).
  Schwerkraft, Auftrieb und Strömung aus dem Wasser, Wasser wird aus dem Kreis verdrängt, Kollision mit Gelände und Eis.
  Ausgabefelder je Körper: `wet` (0..1 Anteil unter Wasser), `flowX, flowY` (Strömung am Körper), `grounded`, `hit` (stärkster Wasseraufprall in diesem Schritt, Zellen/s).

Leistungsziel: `step` mit 10 000 Partikeln im Mittel < 8 ms auf einem Apple-Silicon-Mac, niemals Explosionen/NaN, ruhendes Meer bleibt ruhig und behält sein Volumen.

## Wasser-Renderer – `src/render/water.js`
`export function createWaterRenderer(gl)` → `{ resize(pxW, pxH), setTheme(theme), setTerrain(terrain), render({ sim, camera, time, background, moon }) }`.
`render` schreibt **deckend** in den Default-Framebuffer: `background` (WebGLTexture in Canvas-Pixelgröße, y wie in GL üblich) plus Wasser und Eis darüber.
Gewünscht: geschlossene, glatte Flüssigkeitsoberfläche (Screen-Space-Splatting, keine sichtbaren Einzelpunkte im Meer, einzelne Tropfen als Tropfen),
Brechung des Hintergrunds, tiefenabhängige Farbe, heller Oberflächensaum, Glanzlicht in Richtung Mond, Schaum/Gischt bei hoher Geschwindigkeit,
animierte Kaustiken, sanftes Leuchten; Eis klar unterscheidbar (kristallin). ≤ 5 ms GPU bei 1440×900. Jeder Renderer setzt den GL-State, den er braucht, selbst.

## Szene & Effekte – `src/render/scene.js`, `src/render/fx.js`
`createSceneRenderer(gl)` → `{ resize(pxW, pxH), setLevel(terrain, theme), render({ camera, time, framebuffer, moon }) }`.
Füllt `framebuffer` deckend mit All (Sterne, Nebel, Parallaxe) und Planet (aus `terrain.sdf`/`terrain.mat` als Textur, Schichten, Rand mit Gras/Schnee/Sand je Material,
Atmosphärenschein, kleine Deko wie Grashalme/Kristalle). Bei geändertem `terrain.version` neu hochladen. Das Bild muss exakt zur SDF passen.
`createFx()` → `{ reset(), event(name, data), update(dt, { sim, moon }), draw(ctx, camera, time), drawMoon(ctx, camera, moon, time) }`.
`ctx` ist der 2D-Kontext von `#fx`, bereits auf CSS-Pixel skaliert und geleert. `drawMoon` zeichnet den Mond (Gesicht mit Stimmung je Aktion), seine Aura
und eine klare Wirkradius-Anzeige je Werkzeug/Aktion, inklusive Wolkenfüllstand.

Mondobjekt: `{ x, y, vx, vy, tool: 'tide'|'frost'|'cloud', action: 1|-1|0, power: 0..1, radius, cloud, cloudMax, frost: 0..1 }`
(action 1 = Primäraktion, −1 = Gegenaktion; tide: anziehen/abstoßen, frost: gefrieren/tauen, cloud: aufsaugen/regnen).

## Ereignisse
`emit(name, data)` mit `data = { x, y, ... }` in Weltkoordinaten:
`splash{speed}`, `douse`, `ignite`, `extinguished`, `bloom`, `shard`, `power` (Wasserrad geladen), `light`, `arrive`, `steam`, `rock`,
`burst`, `meteor`, `hit` (Boss), `defeated`, `drown` (Haus geflutet), `freeze`, `melt`, `rain`, `absorb`, `goal{label}`, `win`, `lose`.

## Wesen & Ziele – `src/game/entities.js`
`export class World { constructor({ sim, terrain, emit }) }`, läuft ohne DOM (nur `draw` braucht ein ctx).
- `add(spec)` → Entity; `entities` (Array); `update(dt, moon)` (ruft u. a. `sim.coupleBodies` einmal für alle Körper auf); `draw(ctx, camera, time)`.
- `goals()` → `[{ key, label, done, progress: 0..1, detail }]`; `isWon()`; `failReason()` → deutscher Text oder null; `shards()` → `{ found, total }`.

Specs: `{ type, angle, r?, ... }` — ohne `r` steht das Objekt auf der Oberfläche (`terrain.surfaceR(angle)`).
| type | Optionen | Verhalten / Ziel |
|---|---|---|
| `garden` | need | Blüht, wenn genug Wasser es benetzt hat (Wasser wird langsam aufgesogen). Ziel. |
| `fire` | kind: 'house'\|'tree', need | Brennt; Wasser löscht (Partikel verdampfen). Ohne Wasser erholt sich das Feuer langsam. Ziel. |
| `house` | | Bonus-Dorfhaus; längeres Überfluten = `drown`. Kein Ziel. |
| `cistern` | radius, need, r (Mittelpunkt) | Kreisbereich; Ziel: ≥ need Wasserpartikel für 3 s halten. Becken baut das Level. |
| `boat`, `whale` | | Schwimmkörper (Wal groß und schwer). Brauchen Wasser, um zu reisen. |
| `harbor` | accepts: 'boat'\|'whale', radius | Zielzone. Ziel: passendes Wesen dort 1,5 s halten. |
| `duck` | | Deko-Schwimmer. |
| `shard` | r | Sternsplitter (Bonus). Wird eingesammelt, wenn Wasser ihn berührt. |
| `wheel` | id | Wasserrad; Strömung dreht es und lädt es auf. |
| `lighthouse` | wheel: id | Leuchtet, wenn das Rad geladen ist. Ziel. |
| `vent` | need | Lavaschlot, spuckt Glut; genug Wasser versiegelt ihn (Basalt via `terrain.addCircle`). Ziel. |
| `drinker` | speed | „Durstling“, krabbelt über die Oberfläche und trinkt Wasser; zerplatzt, wenn ihn schnelles Wasser trifft oder er überfressen ist. Ziel. |
| `meteors` | every | Regelmäßig fallende Glutbrocken; Wasser in der Luft kühlt sie ab, sonst entzünden sie Neues/schaden. Kein Ziel. |
| `wyrm` | hp, orbit | Boss „Sonnenwurm“: kreist um den Planeten, verdunstet Meer, speit Glut; geschleudertes/geregnetes Wasser schadet ihm. Ziel. |

## Level-Design – `src/game/levels.js`
`export const LEVELS = [...]` (8 Stück) und `export const SANDBOX` (freies Spiel „Schöpfung“, alle Werkzeuge, keine Ziele).
```js
{ id, name, tagline, intro: ['…', '…'], hint, tools: ['tide','cloud','frost'], par: Sekunden, theme /* wie DEFAULT_THEME in config.js */,
  build({ terrain, sim, world, rng }) { terrain.setPlanet(...); sim.fill(...); world.add(...); } }
```
`rng()` liefert deterministische Zufallszahlen in [0,1). Je Level 5 000–11 000 Wasserpartikel, in der Regel 3 Sternsplitter.
Reihenfolge mit je einer neuen Idee: Flut → Wasserrad/Leuchtturm → Brände (Wolke) → Arche über einen Pass → Frostdamm/Zisterne →
Wal heimbringen → Lavaschlote & Durstlinge → Sonnenwurm. Jedes Level muss mit den erlaubten Werkzeugen sicher lösbar sein.
Merke: Berge/Becken so bauen, dass Meere in Mulden liegen (radiale Schwerkraft verteilt Wasser sonst gleichmäßig).

## Audio – `src/audio.js`
`createAudio()` → `{ unlock(), setMuted(bool), muted, update(state, dt), event(name, data), music(mode) }`,
`state = { energy, fast, tool, action, power, playing }`, `mode = 'menu'|'level'|'boss'|'off'`. Reines Web Audio: Wasserrauschen/Plätschern
folgt den Werten, Mondklang beim Ziehen, Knistern bei Frost, Regen, Effekte je Ereignis, ruhige generative Musik. Ohne `unlock()` still und fehlerfrei.

## UI & Eingabe – `src/ui/ui.js`, `src/ui/input.js`, `styles.css`
`createUI(rootElement /* #ui */, handlers)` → `{ showTitle(), showLevels(levels, progress), showIntro(level, onGo), showHUD(level), updateHUD(state),
showPause(), showWin(result), showLose(reason), hide() /* nur Overlays, HUD bleibt */, toast(text), setMuted(bool) }`.
`handlers = { onPlay(), onLevel(index), onSandbox(), onTool(tool), onInvert(bool), onPause(), onResume(), onRestart(), onMenu(), onLevels(), onNext(), onMute() }`.
`progress = { [levelId]: { stars, best } }`. HUD-State: `{ goals, tool, tools, moon, time, par, shards: {found,total} }` (≈ 10× je Sekunde).
`result = { level, time, par, stars, shards: {found,total}, hasNext }`. Das HUD wird bei Menüs (showTitle/showLevels) ausgeblendet.
Der Titelbildschirm liegt über der live laufenden Szene (halbtransparent). `#ui` darf Zeigereingaben nur auf seinen Bedienelementen abfangen.

`createInput(target /* canvas */)` → `{ px, py /* CSS-Pixel */, seen, primary, secondary, invert, onCommand(fn), reset() }`.
Kommandos: `'tool:tide'|'tool:frost'|'tool:cloud'|'next-tool'|'pause'|'restart'|'mute'`. Maus: links = primär, rechts = Gegenaktion (Kontextmenü unterdrücken),
Rad = Werkzeug wechseln. Tasten: 1/2/3, Leertaste = primär, Shift oder X = Gegenaktion, Esc/P, R, M. Touch: ein Finger = primär,
zweiter Finger = Gegenaktion; `invert` (HUD-Umschalter) vertauscht für den ersten Finger. Auf Touch soll der Mond etwas oberhalb des Fingers schweben
(px/py entsprechend versetzt liefern), damit der Finger ihn nicht verdeckt. Voll nutzbar ab 360×640.
