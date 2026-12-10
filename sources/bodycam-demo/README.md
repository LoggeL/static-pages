# Bodycam Demo

Taktischer Ego-Shooter im Browser, gesehen durch eine Brustkamera: ein verlassenes Haus, Bewaffnete darin, wenige
Treffer reichen. Live: <https://loggel.github.io/static-pages/bodycam-demo/>

Inoffizielle Fan-Tech-Demo. Nicht mit Reissad Studio oder dem Spiel „Bodycam“ verbunden. Alle Inhalte sind selbst
erzeugt oder CC0, Quellen stehen in `public/bodycam-demo/assets/CREDITS.md`.

## Steuerung

| Taste | Wirkung |
|---|---|
| W A S D, Shift, C | gehen, rennen, ducken |
| Maus, linke/rechte Taste | zielen (die Waffe bewegt sich zuerst, der Körper folgt), schießen, anlegen |
| Q / E | lehnen |
| R, T, B | nachladen, Magazin prüfen, Feuerart |
| F | Tür öffnen; beim Rennen eintreten |
| L | Taschenlampe |
| 1 / 2 / V / Mausrad | Waffe wechseln |
| Leertaste | Atem anhalten |

Auf Touch-Geräten erscheinen Stick und Knöpfe.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/render` | HDR-Pipeline: Bewegungsunschärfe, Belichtungsautomatik, Bloom, Linse, Sensorrauschen, Einblendung |
| `src/world` | Level laden, Lightmaps, Umgebungsbilder, Kollision (BVH), Türen, Glas |
| `src/weapon` | Waffenhaltung, Rückstoß, Nachlade-Choreografien, Arm-IK |
| `src/enemy` | Gegner: Navigation, Wahrnehmung, Taktik, prozedurale Animation, Ragdoll |
| `src/audio` | WebAudio-Engine (Hall, Verdeckung, Tinnitus, Atem und Herzschlag) |
| `blender/` | Skripte, die Haus, Waffen und Gegner erzeugen und das Licht backen |
| `audio/` | Skripte, die die Klänge aus CC0-Aufnahmen schneiden und schichten |
| `research/STYLE.md` | vermessener Bildlook und Klang als Vorlage |
| `CONTRACT.md` | Schnittstellen zwischen Engine und Assets |

## Bauen

```bash
npm install
```

```bash
node tools/build.mjs --publish
```

Der Build bündelt `src/main.js` nach `public/bodycam-demo/game.js` und spiegelt den Ordner mit `--publish` nach
`docs/bodycam-demo` (GitHub Pages).

Lokal testen (aus dem Repo-Wurzelordner):

```bash
npx vite preview --outDir docs
```

Testparameter: `?auto=day` oder `?auto=night` startet sofort, `?quality=low|medium|high` legt die Grafikstufe fest,
`?devlevel` lädt einen kleinen Testraum.

## Assets neu erzeugen

Die fertigen Dateien liegen im Repo. Zum Neubauen braucht es Blender 5.2, Python mit NumPy, SciPy und Pillow sowie die
CC0-Rohdaten, die nicht im Repo liegen:

- Haus: `blender/level/run.sh` (Stufe `fetch` lädt die Rohdaten)
- Waffen und Arme: `blender/viewmodel/make.sh <arbeitsordner>`
- Gegner: `blender -b --factory-startup --python blender/enemy/build.py` (Rohdaten unter `BODYCAM_RAW`)
- Klänge: `audio/fetch.py`, dann `audio/build.py <raw> <work>`
