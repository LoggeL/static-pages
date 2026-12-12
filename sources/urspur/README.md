# Urspur

Ein eigenständiges 3D-Jagdspiel im Nebeltal für Browser mit WebGL 2. Die Spielwelt mit acht Dinosaurierarten an Land und zwei Meeresreptilien im Wasser, die Vegetation, das Wetter und die Klänge entstehen lokal. Der 3D-Betrachter ist eine zweite, eigenständig ausführbare HTML-Datei.

## Spielen

[Im Browser spielen](https://loggel.github.io/static-pages/urspur/) · [Dino-Galerie](https://loggel.github.io/static-pages/urspur/Urspur-Dinos.html) · [Größenvergleich](https://loggel.github.io/static-pages/urspur/Urspur-Dinos.html#vergleich)

Die erste Fährte liegt vor dir am Bernsteinsee. Lies sie mit E. Nimm das Fernglas mit B, schau den Hypsilophodon einen Moment lang an und markiere ihn mit E. Mit B setzt du das Glas ab. Mit einem Linksklick schießt du einen Kristall ab. Der Knall scheucht die Tiere in der Nähe auf, auch wenn du verfehlst. Überlebt der Dino oder verfehlst du ihn knapp, kann er dich angreifen. Gehe nach der Jagd zum Tier und drücke E, um die Trophäe einzutragen.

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

## Treffer und Trophäen

Die Position der Trefferzone folgt der Bewegung des Tiers. Das Spiel prüft, wo der Kristall das animierte Modell berührt und welche Bereiche er im Modell durchquert. Bei einem Streifschuss kann selbst ein kleiner Dino die Begegnung überleben. Wenn das Tier entkommt, erholt es sich nach 20 Sekunden allmählich. Ist es wieder ganz gesund, beginnt die nächste Begegnung mit einer neuen Wertung.

| Wertung | Bedingung | Marken |
| --- | --- | --- |
| ★★★ Perfekt | Der erste Treffer geht ins Herz. | Rund 35 % zusätzlich, mindestens eine Bonusmarke |
| ★★ Sauber | Volle Treffer ohne schwache Treffer oder Streifschüsse. | Grundwert |
| ★ Einfach | Mindestens ein Treffer streift das Tier oder trifft eine schwache Zone. | Eine Marke Abzug, mindestens eine Marke bleibt |

Der Hypsilophodon hat einen Grundwert von einer Marke, der Deinonychus von zwei. Seltene Varianten verdoppeln die Belohnung nach der Wertung. Die vier Upgrades kosten 3, 7, 12 und 18 Marken. Deine Trophäen bleiben beim Kauf erhalten.

Wähle nach dem Sichern mit E „Treffer inspizieren“ oder öffne später mit T den Trophäenraum. Die Analyse zeigt das Tier in seiner Haltung zum Zeitpunkt des Treffers. Wechsle zwischen Haut und Röntgenansicht, drehe das Modell oder zoome zur markierten Stelle. Mit „Abspielen“ verfolgst du den Kristall erneut. Mit den Pfeilen neben der Treffernummer siehst du die Wirkung der letzten 24 Treffer des jeweiligen Funds. Bei älteren Trophäen ohne gespeicherte Aufnahme bleibt die ursprüngliche Wertung erhalten.

## Reviere und Rückkehr

Im Feldbuch (J) kannst du unter „Arten“ ein Revier markieren und die Rückkehrzeiten im nächsten Gebiet nachsehen. Der [Plesiosaurus](https://loggel.github.io/static-pages/urspur/Urspur-Dinos.html#plesio) lebt unter anderem am Bernsteinsee. Du kannst ihn ab Stufe 2 jagen. Der [Mosasaurus](https://loggel.github.io/static-pages/urspur/Urspur-Dinos.html#mosa) lebt in tieferen Gewässern und erfordert Stufe 4. Beide bleiben im Wasser. Erlegte Tiere treiben an der Oberfläche, wo du sie mit E bergen kannst.

Am Roten Grat lebt ein T. rex. Er lässt sich erst auf Stufe 5 erlegen. Du kannst Zeitlupe und Schreckmoment in den Einstellungen abschalten.

Für eine Trophäe hast du vier Minuten Spielzeit. Nach dem Einsammeln oder Verfallen kehren Tiere ihrer Art ins jeweilige Heimatgebiet zurück. Die Wartezeit richtet sich nach Art und Revier. Am See beträgt sie für den Hypsilophodon 30 bis 44 Sekunden. In entlegenen Gebieten dauert es bis zu elf Sekunden länger. Der T. rex braucht 110 bis 145 Sekunden. Die Uhr läuft nur im Spiel. Die Tiere erscheinen mit Abstand zum Spieler außerhalb der Lager. Der Countdown schützt Funde auch nach einem Neuladen.

Bei der ersten Jagd auf eine Art, bei Herztreffern, beim T. rex, bei seltenen Varianten und bei besonders weiten Treffern verfolgt die Kamera das Projektil bis in die stilisierte Röntgenansicht. Die Optionen "Immer" und "Aus" findest du in den Einstellungen. Im Trophäenraum kannst du die Pose wechseln, einen Favoriten ausstellen und ein Foto machen.

Der Browser speichert Trophäen, Punkte, Upgrades, Aufträge, Sichtungen, Einstellungen, Herden, Quad und Position sowie die Trefferaufnahmen lokal. Die Daten liegen in localStorage unter `urspur.nebeltal.profile.v2`. Spielstände der ersten Version werden beim Laden übernommen, einschließlich der verdienten Marken. Der neue Spielstand ergänzt die bisherigen 78 Landtiere um fünf Plesiosaurier und drei Mosasaurier. Offene Funde und laufende Rückkehrzeiten bleiben erhalten. Ein fahrendes Quad steht nach dem Laden still. Die entdeckten Bären bleiben im Feldbuch, eine laufende Begegnung startet nach einem Neuladen nicht an derselben Stelle. Offline-Datei und Website haben getrennte Spielstände.

## Galerie

Wähle eine der zehn Arten aus. Ziehen dreht das Modell, Rechtsziehen verschiebt die Kamera, das Mausrad zoomt. Mit dem Augensymbol springst du zum Kopf. R zeigt die Gelenke und H die Kopfansicht. Über die Zeitleiste kannst du einen Bewegungsablauf anhalten und Bild für Bild ansehen. Unter "Erlegt" kannst du beim Sturz die Fallseite wechseln. Bei den Meeresreptilien kannst du die Schwimmbewegung der Flossen und des Schwanzes verfolgen. Die Vergleichsansicht misst die Spielmodelle in ihrer dargestellten Haltung.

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
