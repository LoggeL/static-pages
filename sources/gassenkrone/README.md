# Gassenkrone

Am Fluss stehen sechs Hütten. Sechs Menschen leben dort, zwei weitere könnten schon einziehen. Willst du deine Nahrung für den Zuzug ausgeben oder lieber eine Schleuderin ausbilden? Auf der anderen Seite der Berge warten sieben Gebiete. Manche Nachbarn kennen die Bronzeverarbeitung schon, andere wohnen in Burgen aus Stein.

[Auf Static Pages spielen](https://loggel.github.io/static-pages/gassenkrone/) oder nach dem Entpacken `index.html` in einem aktuellen Browser öffnen. Die Einzeldatei `Gassenkrone.html` funktioniert auch ohne den übrigen Ordner. Der Ton ist bei jedem Start ausgeschaltet.

## Den ersten Aufstieg schaffen

1. Baue das Holzlager aus und hole deine Belohnung unter Aufträge ab. Bringe danach die Stammeshütte auf Stufe 2.
2. Unter Stadt kannst du freie Arbeitskräfte verteilen, Rationen ändern und zwei Personen einladen. Für die Bronzezeit müssen acht Menschen in der Siedlung leben.
3. Erforsche zwei Erfindungen in der Steinzeit. Die Boni bleiben dir erhalten. Die erste vollständig erforschte Reihe jeder Epoche bestimmt den Schwerpunkt. Du kannst ihn später wechseln.
4. Greife auf der Weltkarte Mühlenhain oder Windacker an. Die erste Einheit startet die Uhr. Dir bleiben 150 Sekunden, um das andere Tor einzureißen. Deine Truppen kehren nach der Schlacht zurück. Jedes eroberte Gebiet liefert stündlich Rohstoffe.
5. Öffne Forschung. Mit einem eroberten Gebiet und ausreichend Vorräten kannst du jetzt in die Bronzezeit aufsteigen. Auch deine Truppen wechseln die Epoche. Danach folgen Eisenzeit und Mittelalter.

## Die Stadt ausbauen

- Im Bauviertel wählst du auf acht Grundstücken zwischen sieben Bauarten. Eine Forsthütte bringt am Waldrand besonders viel Holz. Neben einem Tauschplatz produzieren die Betriebe für Holz, Nahrung und Feuerstein mehr. Die Bauleute erledigen bis zu drei vorgemerkte Aufträge nacheinander.
- Vom Stadtmenü aus kannst du Einwohner auf Einsätze schicken. Sie arbeiten dabei weiter in ihrem Beruf. Prüfe unter Versorgung, wie viel Nahrung nach dem Verbrauch übrig bleibt.
- Ein Streifzug bringt Funde für den Tausch an der Feuerstelle. Kämpfe im Runenwald bringen Erfahrung und Vorräte. Über das Heldenporträt kannst du Punkte verteilen, deinen Namen ändern und ein anderes Porträt wählen.
- Unter Heer kannst du die zwölf Figuren der vier Epochen ansehen. Zieh am Modell oder drücke die Pfeiltasten zum Drehen. Ohne WebGL zeigt das Spiel vorberechnete Ansichten der gleichen Figuren. Im Jägerlager bildest du Truppen aus. Ab Stufe 2 stehen auch Bärenkrieger bereit.

| Taste | In der Schlacht |
| --- | --- |
| 1, 2, 3 | Nahkampf, Fernkampf oder schwere Truppe |
| R | Runensturm |
| E | Ansturm für 35 Ruhm, acht Sekunden mehr Tempo und Schaden |
| Leertaste oder Escape | Pause ein- oder ausschalten |

## Spielstände

Deine Einzelspieler-Kampagne wird im Browser gespeichert. Gegner und die übrigen Stammesmitglieder steuert das Spiel. Es gibt keine Benutzerkonten. Wechsle zwischen Geräten, Browsern oder Webadressen mit dem Export und Import unter Einstellungen. Spiele dieselbe Partie möglichst nur in einem Tab. Beim Löschen der Browserdaten verschwindet auch der dort gespeicherte Spielstand.

Beim ersten Start am selben Speicherort liest das Spiel eine vorhandene Partie der ersten Version ein und legt einen eigenen Speicherstand für Version 2 an. Gebäude, Truppen und Vorräte bleiben erhalten. Die Epochen beginnen in der Steinzeit.

Die Siedlung holt bei der Rückkehr bis zu acht Stunden Produktion, Zuzug, Erholung, Forschung und Bauzeit nach. Einen Streifzug kannst du fortsetzen. Eine laufende Echtzeitschlacht endet beim Neuladen ohne Belohnung oder Truppenverlust.

## Quellcode

Alle für das Spiel benötigten Dateien liegen im Ordner. Die folgenden optionalen Befehle benötigen nur eine aktuelle Node.js-Version. Die Tests laufen ohne Browser.

```sh
node test.mjs
node build.mjs
node serve.mjs
```

Der zweite Befehl erzeugt die eigenständige HTML-Datei inklusive Schriftarten, Bildern und Lizenzen. Der dritte stellt diese Datei lokal unter [127.0.0.1 auf Port 5187](http://127.0.0.1:5187/) bereit. Strg+C beendet den Server.

| Datei | Inhalt |
| --- | --- |
| `src/state.js` | Ressourcen, Aufträge, Held und Speicherstand |
| `src/city.js`, `src/plots.js`, `src/eras.js` | Berufe, Versorgung, Bauviertel und Forschung |
| `src/combat.js`, `src/battle.js` | Kampfsimulation, Befehle und Schlachtfeld |
| `src/models.js`, `src/military.js` | 3D-Modelle, Animation, Ausbildung und Heerschau |
| `src/ui.js`, `src/panels.js`, `src/main.js` | Karte, Benutzeroberfläche, Zeit und Aktionen |
| `art/`, `Bildprompts.md` | Spielgrafiken und Bildvorlagen |
| `fonts/`, `licenses/` | Cinzel und Source Sans 3, Lizenztexte für die Schriftarten, Lucide und die mitgelieferte Three.js-Bibliothek |
