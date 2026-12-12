# Urspur

Ein eigenständiges 3D-Jagdspiel im Nebeltal für Browser mit WebGL 2. Die Spielwelt, acht animierte Dinosaurier, Vegetation, Wettereffekte, 3D-Modelle und Klänge entstehen lokal. Der 3D-Betrachter ist eine zweite, eigenständig ausführbare HTML-Datei.

## Spielen

[Im Browser spielen](https://loggel.github.io/static-pages/urspur/) · [Dino-Galerie](https://loggel.github.io/static-pages/urspur/Urspur-Dinos.html) · [Größenvergleich](https://loggel.github.io/static-pages/urspur/Urspur-Dinos.html#vergleich)

Die erste Fährte liegt vor dir am Bernsteinsee. Lies sie mit E. Nimm das Fernglas mit B, schau den Hypsilophodon einen Moment lang an und markiere ihn mit E. Mit B setzt du das Glas ab. Mit einem Linksklick schießt du einen Kristall ab. Überlebt das Tier oder verfehlst du es knapp, greift es an. Gehe nach der Jagd zum Tier und drücke E, um die Trophäe einzutragen.

| Eingabe | Funktion |
| --- | --- |
| WASD, Umschalt, C, Leertaste | Laufen, sprinten, ducken, springen |
| Maus oder Pfeiltasten | Umsehen |
| E | Fährte lesen, Tier markieren, Trophäe sichern, Lager oder Turm benutzen |
| B, Mausrad | Fernglas, Vergrößerung |
| Q | Fährten der Umgebung aufleuchten lassen |
| Rechte Maustaste oder Z | Anvisieren |
| Linke Maustaste oder F | Schießen |
| R | Kristalle nachladen |
| U, T | Werkstatt, Trophäenraum |
| X | Quad rufen, aufsteigen oder absteigen |
| Leertaste | Zeitlupe überspringen, auf dem Quad bremsen |
| M | Reservatskarte. Klick auf einen Lagernamen für die Schnellreise |
| J | Feldbuch, Aufträge, Trophäen, seltene Begegnungen |
| P, V | Foto speichern, Anzeigen ein- oder ausblenden |
| H, Esc | Hilfe, Pause |

Auf dem Quad fährst du mit W und S, lenkst mit A und D und bremst mit der Leertaste. Zum Absteigen drückst du X. Am Lager lässt sich mit E die Tageszeit ändern. Rasten setzt die Herden zurück. Sichere offene Funde vorher.

Bei gesperrtem Mauszeiger löst Esc die Sperre. Unterstützt der Browser die Sperre nicht, ziehst du die Sicht mit gedrückter Maustaste. Eine Touchsteuerung ist integriert.

Im Modus Jagd kannst du Dinos erlegen. In Stasis hast du 90 Sekunden für eine Probe, danach wacht der Dino auf. Die sechs Bären aus der Bildvorlage tauchen nur gelegentlich auf. Ihre Comic-Raketen lösen einen kurzen Sternenwirbel aus. Nach sechs Sichtungen lässt sich die Bande im Feldbuch rufen.

Die vier Upgrades kosten 3, 7, 12 und 18 Marken. Ein Hypsilophodon bringt eine Marke, ein Deinonychus zwei. Seltene Tiere bringen doppelt so viele Marken. Die Trophäen bleiben erhalten. Am Roten Grat lebt ein T. rex. Er lässt sich erst auf Stufe 5 erlegen. Du kannst Zeitlupe und Schreckmoment in den Einstellungen abschalten.

Für eine Trophäe hast du vier Minuten Spielzeit. Nach dem Einsammeln oder Verfallen besiedeln neue Tiere die Reviere. Das dauert bei Hypsilophodon 30 bis 55 Sekunden, beim T. rex 110 bis 145 Sekunden und bei den übrigen Arten 50 bis 85 Sekunden. Die Uhr läuft nur im Spiel. Die Tiere erscheinen mit Abstand zum Spieler außerhalb der Lager. Der Countdown schützt Funde auch nach einem Neuladen.

Bei der ersten Jagd auf eine Art sowie bei seltenen und besonders weiten Treffern verfolgt die Kamera das Projektil bis in die stilisierte Röntgenansicht. Die Optionen "Immer" und "Aus" findest du in den Einstellungen. Im Trophäenraum kannst du die Pose wechseln, einen Favoriten ausstellen und ein Foto machen.

Der Browser speichert Trophäen, Punkte, Upgrades, Aufträge, Sichtungen, Einstellungen, Herden, Quad und Position lokal. Die Daten liegen in localStorage unter `urspur.nebeltal.profile.v2`. Spielstände der ersten Version werden beim Laden übernommen, einschließlich der verdienten Marken. Ein fahrendes Quad steht nach dem Laden still. Die entdeckten Bären bleiben im Feldbuch, eine laufende Begegnung startet nach einem Neuladen nicht an derselben Stelle. Offline-Datei und Website haben getrennte Spielstände.

## Galerie

Wähle die Art links aus. Ziehen dreht das Modell, Rechtsziehen verschiebt die Kamera, das Mausrad zoomt. Mit dem Augensymbol springst du zum Kopf. R zeigt die Gelenke und H die Kopfansicht. Über die Zeitleiste kannst du einen Bewegungsablauf anhalten und Bild für Bild ansehen. Unter "Erlegt" kannst du beim Sturz die Fallseite wechseln. Die Vergleichsansicht misst die Spielmodelle in ihrer dargestellten Haltung.

## Lokal bauen

Node.js 22 oder neuer und npm werden für den Build benötigt. Führe im Ordner mit package.json die folgenden Befehle aus.

```sh
npm ci
npm test
npm run build
```

Danach liegen Urspur.html und Urspur-Dinos.html unter dist. Lege beide Dateien nebeneinander ab und öffne Urspur.html im Browser. Zum Spielen ist keine Netzverbindung nötig.

Für statisches Hosting erzeugt `SITE=1 DEST=dist-web node tools/build.mjs` die Startseite index.html sowie die verlinkte Galerie. Beim Build wird die Umgebungsverdeckung für die Dinosauriermodelle vorberechnet.

## Quellen

Three.js und die Schriften Barlow und Barlow Condensed kommen aus den in package-lock.json festgeschriebenen npm-Paketen. Lizenztexte sind in den beiden HTML-Dateien eingebettet. Die Bären sind stilisierte 3D-Adaptionen der bereitgestellten Bildvorlage für dieses inoffizielle Fanprojekt. Die Spielmaße und das Verhalten der Dinos sind für das Spiel gestaltet.
