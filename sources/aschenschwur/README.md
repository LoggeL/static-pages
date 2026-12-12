# Aschenschwur

[Jetzt spielen](https://loggel.github.io/static-pages/aschenschwur/) · [Galerie](https://loggel.github.io/static-pages/)

Vor der Zuflucht steht noch ein Wachturm. Die erste Prozession zieht mit Laternen über die Brücke. Ab Welle 5 läutet Malkor seine Glocke und bringt ganze Turmreihen zum Schweigen.

## Deine erste Wacht

Zieh einen Scheiterhain für 95 Gold und eine Reifspitze für 80 Gold an die erste Kehre. Beide zusammen kosten fast dein gesamtes Startgold. Treffen Feuer und Frost denselben Gegner, entsteht ein Dampfstoß. Sobald die Eisenwachen mit ihren Schilden eintreffen, lohnt sich eine Sturmspule.

- Tippe auf die Wellenzahl, um Gegner, Schwächen und Resistenzen zu sehen. Mit einem Klick auf einen Feind gibst du allen Türmen in Reichweite dasselbe Ziel.
- Über den Turm selbst änderst du seine Zielwahl oder baust ihn aus. Auf Stufe III wählst du einen Pfad. Die zweite Spezialisierung jedes Turms sowie Stufe IV und V kannst du im Schrein erlernen.
- Nach Welle 2 und 4 jedes Fünferzyklus entscheidest du dich für ein Relikt. Eine überstandene Bosswelle bringt dir ein Vermächtnis. In der Chronik kannst du alle 39 Relikte und deine Funde ansehen.
- Wenn ein Boss zum Schlag ausholt, wandert eine Marke auf einen goldenen Abschnitt zu. Kontere erst im Gold. Die Parade stoppt seinen Angriff und macht ihn 4 Sekunden lang verwundbar. Ein zu früher Versuch verbraucht diese Gelegenheit.
- Wer den Boss besiegt, gewinnt sein Echo dauerhaft. Im Schrein kannst du vor dem nächsten Lauf eines von sechs Echos binden.

Gold, Bauwerke und die Wirkung der Relikte gelten für einen Lauf. Fällt die Zuflucht oder brichst du den Lauf im Menü ab, behältst du die verdienten Seelen. Kaufe im Schrein Talente und Ausrüstung. Einige Angebote erscheinen erst nach einer bestimmten Welle. Die Chronik vergibt einmalige Prämien.

## Ausrüstung und Gegner

Du beginnst mit vier Turmtypen und zwei Zaubern. Mit allen Freischaltungen wählst du für einen Lauf bis zu sechs von acht Turmtypen und vier von acht Zaubern. Platz 1 bestimmt den bereits aufgestellten Turm. Sein Preis wird vom Startbudget abgezogen. Änderungen der Ausrüstung vor Welle 1 setzen die erste Bauphase zurück.

In vier Rüstungssets verleihen zwei und vier passende Teile eigene Boni. Du kannst auch mischen. Die Wache gibt dir beispielsweise mit zwei Teilen mehr Stahlschaden, mit allen vier Teilen eine zweite Chance. Schwüre verändern die Regeln und Erträge des nächsten Laufs.

Auf die Totengracht folgen Reifsee und Glutdom. Jede Karte hat einen eigenen Weg, zwölf Bauplätze und einen eigenen Seelenmultiplikator. 13 Gegnertypen, Elitevarianten und sechs Bosse stellen deine Verteidigung auf die Probe. Vorzeichen können eine ganze Welle verändern. Nach Welle 30 kehren die Bosse in stärkerer Form zurück. Das Leben der Gegner steigt immer schneller, die Türme haben eine feste Ausbaugrenze.

| Welle | Boss | Womit du rechnen musst |
| --- | --- | --- |
| 5 | Malkor | Das Läuten betäubt Türme. In der zweiten Gestalt erreicht es alle. |
| 10 | Ilva | Die Dornwitwe ruft Rosenbrut. Spare Flächenschaden auf. |
| 15 | Orun | Sein Schneesturm halbiert das Angriffstempo. In der zweiten Gestalt schützt ihn ein Schild. |
| 20 | Garos | Der Ofen trifft die Zuflucht direkt. Die Goldene Wacht kann dich retten. |
| 25 | Syrith | Jede Häutung vertauscht ihre Stärken und Schwächen. |
| 30 | Aureth | Das Urteil trifft Zuflucht und Türme. In der zweiten Gestalt erscheinen zusätzlich Kronenträger. |

## Steuerung

| Eingabe | Aktion |
| --- | --- |
| Klick, Tippen oder Ziehen | Turm wählen und auf einen freien Sockel setzen |
| 1 bis 6 | Turm wählen, in der Reliktauswahl eine der Karten 1 bis 3 nehmen |
| Q, E, R, F | Zauber aktivieren, bei Flächenzaubern anschließend zielen |
| Leertaste | Welle starten, im Bossangriff kontern, sonst im Kampf pausieren |
| P, T, M | Pause, Tempo, Ton |
| B, H | Bestiarium, Spielhilfe |
| Esc | Auswahl abbrechen, Fenster schließen oder pausieren |
| Lupe oder zwei Finger | Vergrößern, anschließend die Karte durch Ziehen verschieben |

Der automatische Start wartet vor Bossen. Während eines Bossangriffs geht das Spiel vorübergehend auf einfache Geschwindigkeit zurück.

## Spielstand

Das Spiel speichert Profil und Wacht unter `aschenschwur-v1` im lokalen Speicher des Browsers. Nach dem Neuladen ist ein laufender Kampf pausiert. In **Menü → Einstellungen → Spielstand** kannst du eine JSON-Datei exportieren und auf einem anderen Gerät importieren. Auch beim Wechsel zwischen Web- und Offline-Fassung brauchst du den Export. Eine Sicherung schützt deinen Fortschritt, wenn du Browserdaten löschst.

## Lokal bauen und prüfen

Mit Node.js 24 und npm im Ordner `sources/aschenschwur/` ausführen.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run test:balance
npm run build
npx playwright install chromium webkit
npm run test:browser
npm run offline
```

- `npm test` prüft die Simulation, das Speichern, Wellen, Echos, Zauber, Relikte und Ausbaupfade.
- `npm run test:balance` simuliert 336 Läufe mit festen Startwerten. Zwei Ausbaustände treffen auf drei Gebiete, sechs Echos und einen Durchlauf ohne Echo, jeweils mit acht Startwerten. Der Testspieler kontert perfekt. Die Ergebnisse beziehen sich auf diese Strategien. Der Test prüft auch Speicherstände während der Bosswellen und nach der Niederlage.
- `npm run test:browser` öffnet die gebaute Fassung mit Chromium und einer WebKit-Touchansicht. Mit `GAME_URL` lässt sich stattdessen eine veröffentlichte URL prüfen. Die Tests benutzen eigene Browserprofile.
- `npm run offline` bündelt den letzten Web-Build inklusive aller Bilder, Schriften und Schriftlizenzen in `offline/Aschenschwur.html`. Öffne die Datei direkt im Browser.

Die Dateien aus `dist/` gehören nach `public/aschenschwur/` im Galerieprojekt. Dessen Build erstellt die Veröffentlichung unter `docs/`. Die Pfade im Spiel sind relativ.

## Technik und Gestaltung

Die Simulation unter `src/sim/` arbeitet mit 30 festen Schritten pro Spielsekunde. Die Kartendaten und Spielwerte stehen unter `src/data/`. Die Gegner und Bosse in `src/actors/` werden mit Canvas 2D gezeichnet und animiert. Die Musik und Geräusche entstehen zur Laufzeit mit Web Audio in `src/audio.ts` und `src/sound/`.

Die Illustrationen wurden für das Spiel mit dem integrierten OpenAI-Bildwerkzeug `image_gen` erstellt. Die [Prompts](./prompts/) und die [WebP-Dateien](./public/art/) liegen im Projekt. Die Karten, Turmvarianten, Zaubersymbole, Rüstungsteile und Relikte lädt das Spiel lokal. Es gibt keine externen Laufzeitdienste. Cinzel, Cormorant Garamond und Source Sans 3 werden über Fontsource eingebunden. Die jeweiligen Lizenzen liegen in [public/licenses](./public/licenses/).
