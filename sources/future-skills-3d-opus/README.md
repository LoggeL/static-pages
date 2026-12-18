# Lichtkegel · Ein Museum lernt hinschauen

Interaktive 3D-Bühnenpräsentation (deutsch, 10 Folien) für einen Team-Pitch im Modul
BA3000 *Future Skills & Tools* (Hochschule Worms, WiSe 2026/27): eine anwendbare Lerneinheit zu
**Design-Thinking-Kompetenz** (NextSkills-Profil 10) und **Innovationskompetenz** (Profil 11).

Erfundener Fall: Ein Stadtmuseum merkt, dass Schulklassen durch die Ausstellung laufen, ohne stehen zu
bleiben. Mit einem Lichtkegel als Perspektive leuchtet das Publikum Spuren und Sichtweisen aus,
schärft eine „Wie könnten wir …?“-Frage, durchläuft die sechs HPI-Phasen, wählt einen Prototyp,
erlebt einen Fehlschlag im Test, bessert nach und plant einen Pilot. Am Ende ordnet es beide
Kompetenzen dem Kompetenzmodell aus den Kursfolien zu (eigene Zuordnung) und überträgt sie in den
eigenen Arbeitsalltag.

- Moderationsnotizen mit `N`, Pfeiltasten/Leertaste/Home/End, Klick, Touch, Vollbild, Neustart
- Echtes WebGL-3D (three.js), 2D-Ersatzansicht ohne WebGL (`?nogl`) und reduzierte Bewegung (`?reduced`)
- Kein Audio, alle Assets lokal; `uebung-offline.html` läuft ohne Server

Die [Gruppenübung](https://loggel.github.io/static-pages/future-skills-3d-opus/uebung.html) hat einen eigenen Link. Die [Vortragsfolien](../vortrag/) liegen im selben Zielordner als `index.html`.

## Bauen

```sh
npm ci
node build.mjs                      # → ../../public/future-skills-3d-opus
node build.mjs --only s04 --out DIR # einzelne Folie zum Testen
```

Struktur: `src/main.js` (Bühne, Navigation, Notizen), `src/core/` (gemeinsames 3D-Kit, Speicher,
Quellen), `src/slides/sNN*.js|css` (je Folie), `static/` (wird unverändert kopiert).
