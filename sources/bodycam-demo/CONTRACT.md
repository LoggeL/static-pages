# Bodycam Demo – Schnittstellen

Vereinbarungen zwischen Engine, Assets, Ton und Gegner-KI. Was beim Bauen anders wurde, steht unten unter
„Abweichungen“.

## 0. Ziel

Ein Browserspiel (three.js 0.187, WebGL2, statisch auf GitHub Pages), das sich so nah wie möglich wie das Spiel
„Bodycam“ anfühlt: Brustkamera mit Weitwinkel, fotorealistische verfallene Räume, freies Waffenzielen, Trägheit,
laute übersteuerte Mikrofon-Akustik, schnelle tödliche Gegner, Panik und Adrenalin. Messwerte zum Look, Gehen,
Rückstoß, Nachladen und Ton stehen in `research/STYLE.md` (zuerst lesen).

**Alles ist eigene Arbeit oder CC0.** Keine Assets, Logos, Namen oder Figuren aus „Bodycam“ oder anderen Spielen,
keine YouTube-Rips.

## 1. Pfade

| Bereich | Schreibt nach |
|---|---|
| LEVEL | `sources/bodycam-demo/blender/level/`, `public/bodycam-demo/assets/level/`, `assets/CREDITS-level.md` |
| VIEWMODEL | `sources/bodycam-demo/blender/viewmodel/`, `public/bodycam-demo/assets/models/viewmodel.glb`, `assets/textures/muzzle_*.webp`, `assets/CREDITS-viewmodel.md` |
| ENEMY-MODEL | `sources/bodycam-demo/blender/enemy/`, `public/bodycam-demo/assets/models/enemy.glb`, `assets/CREDITS-enemy.md` |
| AUDIO | `sources/bodycam-demo/src/audio/`, `sources/bodycam-demo/audio/`, `public/bodycam-demo/assets/audio/`, `assets/CREDITS-audio.md` |
| ENEMY-AI | `sources/bodycam-demo/src/enemy/`, `sources/bodycam-demo/dev/enemy/` |
| ENGINE | alles Übrige: `src/{core,render,world,player,weapon,ui}`, `src/main.js`, `index.html`, `styles.css`, `tools/` |

Größenbudget `public/bodycam-demo/` ≤ 80 MB: Level ≤ 45 MB (inkl. Lightmaps), viewmodel.glb ≤ 8 MB,
enemy.glb ≤ 6 MB, Audio ≤ 12 MB, FX ≤ 3 MB.

## 2. Konventionen

- three.js-Koordinaten: **Y oben, Meter**. Blender (x, y, z) → three (x, z, −y). JSON-Werte immer in three-Koordinaten.
- **yaw** in JSON: Blickrichtung = (−sin yaw, 0, −cos yaw), Radiant (wie `camera.rotation.y`).
- GLB: Principled-Materialien nur mit Bildtexturen (keine prozeduralen Knoten), Texturen als WebP, Normalmaps OpenGL,
  Draco erlaubt (Engine nutzt DRACOLoader).

## 4. LEVEL → ENGINE

Dateien: `assets/level/level.glb`, `assets/level/level.json`, `assets/level/lm_day_<n>.webp`, `lm_night_<n>.webp`,
`sky_day.webp`, `sky_night.webp` (equirect, LDR, 2048×1024).

Knotennamen in `level.glb`:
- `vis_*` statische Sichtgeometrie, UV0 = Kacheltextur, **UV1 = Lightmap**, `extras.lm` = Lightmap-Index (0, 1, …).
  Pro Material und Raum zusammenfassen (Ziel ≤ 200 Draw Calls).
- `decal_*` Graffiti/Schmutz als alpha-geblendete Flächen mit 3 mm Abstand, ebenfalls `extras.lm` + UV1.
- `door_*` bewegliche Türblätter: Ursprung am Scharnier unten, Blatt entlang lokal +X (`width`), Höhe +Y.
  extras `{width, height, thickness, swing: 1|-1, startAngle, closedAngle, surface}`.
  `swing` bezeichnet das Vorzeichen der bevorzugten Drehung um +Y. Die absoluten Winkel in Radiant um +Y
  beschreiben die Startlage und die Lage in der Zarge. Bei der alten Hausdatei ohne `closedAngle` gilt das
  nächste Vielfache von π/2 als geschlossene Lage. Keine Lightmap (Licht aus Probes).
- `col_<surface>_*` unsichtbare Kollision (Boxen/konvex), surface ∈ wood, concrete, plaster, tile, metal, glass, dirt,
  grass, gravel, fabric. Deckt alles Begehbare und Massive ab (Böden, Wände, Möbel, Außenzaun als Wand). Kollision
  dient auch für Einschläge und Sichtlinien.
- `glass_*` Fensterscheiben (eigene Quads; zusätzlich `col_glass_*` mit gleichem Suffix, damit sie zerbrechen können).

Lightmaps: Cycles-Bake „Diffuse, direct + indirect, ohne Color“ = V. Gespeichert wird **sRGB(V / scale)**
(8-bit WebP, hohe Qualität, entrauscht, Margin ≥ 4 px). Die Engine rechnet `lightMapIntensity = π · scale`.

`level.json`:
```json
{
  "lightmaps": { "day": [{"file": "lm_day_0.webp", "scale": 4}], "night": [{"file": "lm_night_0.webp", "scale": 2}] },
  "sky": { "day": "sky_day.webp", "night": "sky_night.webp" },
  "sun": { "day": {"dir": [x,y,z], "color": [r,g,b], "intensity": 3}, "night": {"dir": [x,y,z], "color": [r,g,b], "intensity": 0.2} },
  "spawnPlayer": { "pos": [x,y,z], "yaw": 0 },
  "spawnEnemies": [ {"pos": [x,y,z], "yaw": 0, "room": "kitchen"} ],
  "cover": [ {"pos": [x,y,z], "normal": [x,0,z], "low": true} ],
  "patrols": [ [[x,y,z], [x,y,z]] ],
  "probes": [ {"pos": [x,y,z], "room": "hall"} ],
  "lamps": [ {"pos": [x,y,z], "color": [r,g,b], "intensity": 1, "day": false, "night": true} ],
  "rooms": [ {"name": "hall", "min": [x,y,z], "max": [x,y,z], "indoor": true, "reverb": "small|room|hall|outdoor"} ],
  "bounds": { "min": [x,y,z], "max": [x,y,z] }
}
```
`pos` bei Spawns/Cover/Patrols = Fußpunkt auf dem Boden. `cover.normal` zeigt vom Deckungsobjekt weg zum Kauernden.
`low: true` = Deckung nur geduckt. Mindestens 14 Gegner-Spawns, 24 Deckungen, 4 Patrouillen, 1 Probe je Raum
(Höhe ~1,5 m) plus Außen-Probes. Türöffnungen ≥ 0,95 m breit und ≥ 2,1 m hoch, Flure ≥ 1,3 m (die Engine baut
das Navigationsraster mit 0,25 m Zellen und 0,3 m Radius aus der Kollision). Boden innen y = 0, Stufen ≤ 0,25 m.
Spawn des Spielers außen vor dem Gebäude.

## 5. VIEWMODEL → ENGINE (`assets/models/viewmodel.glb`)

- `rifle_root` am Ursprung, **Mündung zeigt −Z**, oben +Y, rechts +X; Ursprung oben am Pistolengriff. Karabiner im
  AR-15-Stil, ~0,84 m, Rotpunktvisier mit Fensterrahmen, Handschutz mit Waffenlampe, eigenes Design, keine Markennamen.
- Kinder: `rifle_muzzle`, `rifle_sight` (Augpunkt fürs Zielen: Kamera genau dorthin, Blick −Z, zeigt mittig durch das
  Visier; ~0,13 m hinter der Optik), `rifle_mag` (eigenes Mesh, Ursprung am Magazinschacht, wird beim Nachladen entlang
  lokal −Y herausgezogen), `rifle_charging` (Ladehebel, bewegt sich +Z), `rifle_bolt` (optional),
  `rifle_ejection`, `rifle_light`, `rifle_hand_R`, `rifle_hand_L`, `rifle_mag_grab` (Ziel der linken Hand am Magazin bei
  eingesetztem Magazin), `rifle_dot` (kleines emissives Mesh/Empty an der Stelle des roten Punkts).
- `pistol_root` ebenfalls am Ursprung, gleiche Namen mit `pistol_`-Präfix plus `pistol_slide` (bewegt sich +Z).
- `casing_rifle`, `casing_pistol` (Hülsen am Ursprung, Längsachse Z).
- **Arme:** Armature `arms_rig`, geriggte Meshes (taktische Handschuhe + Jackenärmel, matt, abgenutzt). Knochen je Seite
  `upperarm_R`, `forearm_R`, `hand_R`, `thumb_01_R`…`thumb_03_R`, `index_*`, `middle_*`, `ring_*`, `pinky_*` (analog `_L`).
  Oberarm 0,30 m, Unterarm 0,27 m. Die Engine macht Zwei-Knochen-IK von der Schulter zum Handziel.
- Posen als Animationsclips (1 Frame, Fingerrotationen): `grip_trigger_R`, `grip_handguard_L`, `grip_mag_L`,
  `grip_charge_L`, `grip_pistol_R`, `grip_pistol_support_L`, `relaxed_L`, `relaxed_R`.
- **Hand-Anker:** Die Welttransformation von `*_hand_R/L` bzw. `*_mag_grab` ist **exakt die gewünschte
  Welttransformation des Knochens `hand_R/L`** (Position und Orientierung), sodass die Hand mit der passenden Pose
  sauber greift. Das mit Renderings belegen.
- FX: `assets/textures/muzzle_0.webp`…`muzzle_3.webp` (512², Mündungsfeuer von vorn/schräg auf Schwarz, für additive
  Sprites) und `muzzle_side_0.webp`, `muzzle_side_1.webp`.

## 6. ENEMY-MODEL → ENEMY-AI/ENGINE (`assets/models/enemy.glb`)

- Armature `enemy_rig`, Knochen exakt: `root`, `hips`, `spine`, `chest`, `neck`, `head`,
  `shoulder_L`, `upperarm_L`, `forearm_L`, `hand_L`, `thigh_L`, `shin_L`, `foot_L`, `toe_L` (und `_R`).
  Hierarchie: root→hips→spine→chest→neck→head; chest→shoulder→upperarm→forearm→hand; hips→thigh→shin→foot→toe.
- Ruhepose: aufrecht, Arme A-Pose (~40° abgespreizt), **Gesicht Richtung +Z**, Füße auf y = 0, Größe 1,82 m,
  Hände schon locker um einen Griff gekrümmt (keine Fingerknochen nötig).
- Geriggte Meshes mit Materialien `mat_outfit`, `mat_gear`, `mat_skin`, `mat_boots` (ggf. weitere). Originelles Design:
  bewaffnete Milizionäre mit Sturmhaube, Helm oder Mütze, Plattenträger mit Taschen, Cargohose, Stiefel, Handschuhe.
  ≤ 25k Dreiecke gesamt, Texturen ≤ 1024².
- Getrennter Knoten `enemy_rifle` (nicht geriggt, AK-artig, Ursprung am Griff, **Mündung −Z**, oben +Y) mit Kindern
  `enemy_rifle_muzzle`, `enemy_rifle_hand_R`, `enemy_rifle_hand_L`; die Anker-Welttransformation = gewünschte
  Welttransformation von `hand_R`/`hand_L`.

## 7. AUDIO → ENGINE

`src/audio/engine.js` exportiert `class AudioEngine`, nur Web Audio, ohne three-Abhängigkeit (Vektoren sind `{x,y,z}`).
Assets unter `assets/audio/` mit `sounds.json`. Alle Methoden müssen vor `load()` bzw. ohne Dateien gefahrlos sein
(synthetischer Ersatz).

```js
const audio = new AudioEngine({ baseUrl: './assets/audio/' });
await audio.resume();                  // aus einer Nutzergeste
await audio.load(p => {});             // p: 0..1
audio.setListener(pos, forward, up);   // jedes Frame
audio.setOcclusion(fn);                // fn(sourcePos) -> 0..1 (1 = Wand dazwischen), von der Engine
audio.setWeather(intensity);                          // 0..1, folgt der Intensität des sichtbaren Regens
audio.setEnvironment('small'|'room'|'hall'|'outdoor');   // Raum des Hörers
audio.gunshot({ weapon: 'rifle'|'pistol'|'enemy', pos: null /* eigene Waffe */ | {x,y,z}, env: 'room' });
audio.bulletCrack(pos);                // Überschallknall/Zischen eines nahen Fehlschusses
audio.impact(pos, surface);            // surfaces wie im Level, plus 'flesh'
audio.casing(pos, surface, 'rifle'|'pistol');
audio.footstep(pos /* null = selbst */, surface, intensity /* 0..1 */, gait /* 'sneak'|'walk'|'sprint'|'land' */);
audio.foley(name, pos /* oder null */); // 'mag_out','mag_in','mag_stow','mag_drop','bolt_release','charging',
   // 'slide_back','slide_release','ads_in','ads_out','weapon_raise','weapon_switch','dry_fire','fire_mode',
   // 'light_click','door_open','door_creak','door_slam','door_kick','door_hit','cloth','gear','glass_break','body_fall'
audio.voice(pos, type, speakerId);     // 'alert','combat','contact','reload','pain','death','search'
audio.playerHurt(amount01, dirPos);
audio.playerDeath();
audio.tinnitus(amount01);              // Nahschuss/Treffer: 4,08-kHz-Pfeifen, dumpfes Hören, klingt langsam ab
audio.setPlayerState({ exertion, health, stress, crouched, holdingBreath }); // treibt Atem + Herzschlag (0..1)
audio.ambience('day'|'night');
audio.update(dt);
audio.setMasterVolume(v); audio.suspend(); audio.stopAll();
```

## 8. ENEMY-AI ↔ ENGINE

`src/enemy/manager.js` exportiert `class EnemyManager` (three erlaubt, `import * as THREE from 'three'`).

```js
const manager = new EnemyManager({ scene, world, events, assets: { enemyGltf }, difficulty: 'normal'|'hard' });
manager.spawn([{pos:[x,y,z], yaw, room}], { patrols: level.patrols });
manager.update(dt, player);
// player: { position: Vector3 /*Füße*/, eye: Vector3, velocity: Vector3, crouched, alive, lightOn }
manager.hitscan(origin, dir, maxDist) // -> {enemy, zone:'head'|'torso'|'arm'|'leg', point, normal, distance} | null
manager.damage(hit, amount /* Rumpf ~ 34-45 je Gewehrtreffer, Leben 100 */, dir)
manager.aliveCount; manager.total;
manager.capsules() // [{a:Vector3, b:Vector3, radius}] für Kontaktschatten (auch Leichen), neu je Frame
manager.blockers() // lebende Gegner als [{x, z, radius}] für Spielerkollision
manager.materials  // alle THREE-Materialien der Gegner (die Engine setzt envMap)
manager.updateProbes?(fn) // fn(position) -> envMap; je Gegner anwenden
manager.dispose()
```

`world` stellt die Engine bereit (für Tests in `dev/enemy/` selbst nachbauen):
```js
world.raycast(origin, dirNormalized, maxDist)  // -> {point, normal, distance, surface, doorId?} | null (Wände + Türen)
world.lineOfSight(a, b)                        // -> true, wenn frei
world.collideCapsule(feetPos, radius, height)  // verschiebt feetPos aus Wänden; -> {onGround}
world.collideSphere(center, radius)            // verschiebt center; -> Normalenvektor | null
world.groundHeight(x, z, fromY = 2.0)          // -> y | null
world.doors   // [{center: Vector3, isOpen(): boolean, shouldClose(): boolean, open(fromPos, speed), close(), reset()}]
world.level   // level.json
```
Ereignisse über `events.emit(name, payload)` / `events.on(name, fn)`:
- Manager sendet `enemy:shot {origin, dir /* inkl. Streuung */, enemy}`, `enemy:voice {pos, type, id}`,
  `enemy:footstep {pos, surface, running}`, `enemy:death {enemy, pos}`, `enemy:bodyfall {pos, surface}`,
  `enemy:reload {pos}`.
- Manager hört `player:shot {origin, dir}`, `player:footstep {pos, loudness /*0..1*/}`,
  `bullet:impact {point, normal}` (Unterdrückung), `door:moved {pos, loudness}`.
Die Engine allein berechnet Ballistik der Gegnerschüsse (Treffer am Spieler, Fehlschuss-Knall, Einschläge).

## Abweichungen

- AUDIO: Stereobreite der Welt 0,82 statt Mono-Summe (STYLE 8), damit die HRTF-Ortung erhalten bleibt; nur die Ambiente-Schleifen sind auf rund 20 % begrenzt.
- AUDIO: Gegnerschüsse laufen wie eigene Schüsse am Kompressor vorbei (sonst höchstens etwa -10 dBFS).
- AUDIO: zusätzlich `foley("radio", null)` (Funk-Squelch, synthetisch). `ambience()` kennt nur `day`/`night`; der Raumton läuft automatisch mit.
- AUDIO: `casing()` wird beim ersten Aufschlag der Hülse erwartet, nicht beim Auswurf.
- LEVEL: `sun.<mood>.dir` ist die normierte Richtung von der Szene **zur** Lichtquelle.
- LEVEL: `door_*`: Knotenrotation = `startAngle` = absolute Startlage um +Y (so liest es `world/doors.js`). Nur geschlossene oder angelehnte Türen sind bewegliche Knoten (8 Stück); weit offene Blätter sind statische `vis_`-Geometrie mit Lightmap und Kollision.
- LEVEL: Zur Einhaltung der Draw Calls sind Kleinteile je Material und Lightmap-Atlas raumübergreifend zusammengefasst (`vis_a<n>_<material>`, `decal_a<n>_decals`); große Flächen bleiben `vis_<raum>_<material>`.
- LEVEL: `lamps[]` hat ein zusätzliches Feld `node` (Name des leuchtenden Birnenmeshs oder `null`); `intensity` = Blender-Watt / 4π.
- LEVEL: `rooms[]` der Innenräume reichen 8,5 cm in die Wände (bis zur Wandmitte), damit Türdurchgänge und geschlossene Türblätter zum Innenraum zählen (Probe, Raumhall) und nicht zum Hof.
- ENEMY-AI: `world.raycast` meldet Türtreffer als `door` (Objekt), nicht als `doorId`; der Gegner-Code versteht beides.
- ENEMY-AI: Gegner schieben halb offene Türen über das vierte Argument von `world.collideCapsule(…, pushVel)` weg.
- ENEMY-AI: Erweiterungen der API (alle optional): Konstruktor `seed`, `night`; `manager.setLighting(mode)`, `manager.enemies`; Ereignis `enemy:weapondrop`; Manager hört `player:reload` (alternativ `player.reloading`). `hitscan` trifft auch Leichen (stößt sie an); `damage` liefert `{killed, health, zone}`, bei Leichen `{killed:false, dead:true}`.
- VIEWMODEL: Hände/Arme sind prozedural gebaut (MakeHuman-Basismesh nicht verwendet); keine fremden Texturen oder Bilder.
- VIEWMODEL: Das Handgelenk ist als Kugelgelenk gebaut (Handschuh starr zur Hand, Bündchen starr zum Unterarm); jede Zwei-Knochen-IK passt, die `hand_*` exakt auf den Anker dreht. Referenz (optional): `blender/viewmodel/armik.js`. Armmeshes brauchen `frustumCulled = false`.
- VIEWMODEL: `pistol_sight` liegt 0,43 m hinter dem Griffursprung (`rifle_sight` wie vorgesehen 0,13 m hinter dem Visier).
- VIEWMODEL: zusätzliche Knoten `rifle_trigger`, `pistol_trigger`, `rifle_glass`, `pistol_glass`, `pistol_dot`, `pistol_charging` (Kind von `pistol_slide`), `rifle_charge_grab` (Kind von `rifle_charging`), `pistol_charge_grab` (Kind von `pistol_slide`), `rifle_boltcatch_grab`. `pistol_mag` ist um die Griffachse geneigt: entlang seines lokalen -Y herausziehen.
- VIEWMODEL: Seitliche Mündungsfeuer (`muzzle_side_*`) haben die Mündung bei u = 0,12, v = 0,5, Flamme nach rechts.

## Einsatzvarianten und Testläufe

- `settings.mission` ist `raid` oder `evidence`. Jede Variante merkt sich ihren Schwierigkeitsgrad. Nur `evidence` bietet die Wahl `quiet` für einen Rundgang ohne weitere Figuren.
- Beim Start erzeugt die Engine zwei Fotoabzüge aus Ansichten des geladenen Hauses. Die Spuren sind in beiden Varianten sichtbar. In `evidence` speichert G oder die Taste PHOTO ein Bild, wenn das Motiv frei und vollständig im Bild liegt. Im leeren Haus funktioniert auch die linke Maustaste. Nach zwei Aufnahmen endet der Einsatz auf der vorderen Veranda. JPEGs bleiben bis zum nächsten Einsatz oder der Rückkehr ins Menü im Arbeitsspeicher. Ein Download erfolgt nur auf Wunsch.
- `world.update(dt, manager.enemies, player)` prüft die Bewegung der Türblätter vor dem nächsten Schritt der Figuren. Die Freiräume für Gelenke sind Näherungen für lebende Figuren. Statische, weit geöffnete Türen bleiben Teil der Hauskollision.
- Eine eigene Zufallsfolge je Einsatz bestimmt die kurzen Handbewegungen unter Stress. Die Ereignisse `player:startle` und `player:recover` gehören zur laufenden Animation. Abbruch und Neustart verwerfen deren Zeitgeber.
- Die Prüfungen im Projektstamm laufen mit `node sources/bodycam-demo/dev/<name>.mjs`. Verfügbar sind `gestures`, `armExpression`, `weather`, `evidence`, `enemy/doors`, `enemy/crossings`, `enemy/clearance` und `enemy/hiding`.
