# Statik des Laptop-Turms

Stand 23.12.2026, Modell vom 23.12.2026. Alles ist gerechnet, nichts gedruckt oder belastet.

## Ergebnis

**Der Turm hält rechnerisch, und die Böden sind jetzt steif genug.** Im ersten Entwurf waren sie mit 6 mm zu weich: Sie hingen nach Monaten bis 7,8 mm durch, und weil sie die vier Pfosten verbinden, schwankte mit ihnen der ganze Turm. Mit 10 mm sind Durchhang und Schwanken rund halbiert, und die Reserve gegen Bruch ist doppelt so groß. Der Turm ist dadurch 28 mm höher und braucht rund 740 g PETG mehr.

**Ein Ziel bleibt offen:** Ist nur die oberste Etage belegt, kann der Turm beim Herausziehen kippen. Das hängt am Gewicht unten, nicht an der Steifigkeit. Immer von unten füllen oder den Turm festhalten.

| Nachweis | Ziel (selbst gesetzt) | Vorher, 6 mm Boden | Jetzt, 10 mm Boden |
|---|---|---|---|
| Bruch in Ruhe, Reserve | mindestens 3-fach | 3,9-fach | 8,1-fach |
| Bruch beim Anstoßen mit 30 N, Reserve | mindestens 3-fach | **2,0-fach, nicht erfüllt** | 4,0-fach |
| Ausknicken nach Monaten | mindestens 3-fach | 6-fach | 14-fach |
| Kippen, voll beladen, Riegel gesteckt | mindestens 25 N | 52,8 N | 51,4 N |
| Kippen, nur oberste Etage belegt | mindestens 10 N | 11,1 N (knapp) | 13,4 N |
| Oberstes Gerät herausziehen, zwei untere Etagen belegt | mindestens 1,5-fach | 2,9-fach | 2,9-fach |
| Oberstes Gerät herausziehen, Turm sonst leer | mindestens 1,5-fach | **0,8-fach, nicht erfüllt** | **1,0-fach, nicht erfüllt** |
| Luft zum Gerät darunter nach Monaten | mindestens 2 mm | **0,3 mm, nicht erfüllt** | 4,0 mm |
| Seitliches Nachgeben bei 10 N | höchstens 4 mm | 3,5 mm (knapp) | 1,6 mm |

**Riegel immer stecken.** Drückt man den vollen Turm nach hinten, hebt er vorn ab rund 40 N vom Fuß ab. Danach halten ihn nur noch die Riegel, bis er bei 51,4 N über die hinteren Gummifüße kippt.

**Am höchsten belastet** ist in Etage 1 die scharfe Ecke zwischen Pfosten und Boden: 4,2 N/mm² in Ruhe, 8,4 N/mm² bei 30 N von der Seite. Mit 6 mm Boden waren es 8,8 und 17,0 N/mm².

## Durchhang je Etage

Gewicht gleichmäßig verteilt, das ist der ungünstige Fall. In Klammern: Das Laptopgehäuse ist steif und liegt nur an seinen Rändern auf.

| Etage | Vorher, frisch | Vorher, nach Monaten | Jetzt, frisch | Jetzt, nach Monaten |
|---|---|---|---|---|
| 7 ThinkPad E16 Gen 3 | 5,4 (3,0) mm | 7,8 (4,2) mm | 2,7 (1,5) mm | 4,1 (2,2) mm |
| 6 ProBook 14 Zoll | 3,1 (1,7) mm | 4,9 (2,6) mm | 1,6 (1,1) mm | 2,4 (1,4) mm |
| 5 iPad Pro 12,9 (2018) | 1,5 (1,2) mm | 2,3 (1,5) mm | 1,1 (0,7) mm | 1,3 (0,9) mm |
| 4 Surface Pro 7 | 2,2 (1,5) mm | 3,5 (2,2) mm | 1,3 (1,0) mm | 1,9 (1,3) mm |
| 3 ThinkPad E15 Gen 3 | 3,1 (1,5) mm | 5,0 (2,2) mm | 1,7 (0,9) mm | 2,5 (1,2) mm |
| 2 ThinkPad X230 | 3,1 (1,6) mm | 4,9 (2,5) mm | 1,6 (0,9) mm | 2,4 (1,3) mm |
| 1 Latitude E6510 | 4,4 (1,8) mm | 7,5 (2,8) mm | 2,2 (1,0) mm | 3,3 (1,5) mm |

## Was bringt welche Verstärkung?

| Variante | Durchhang nach Monaten | Seitlich bei 10 N |
|---|---|---|
| Erster Entwurf: 6 mm Boden, 15 % Füllung | 7,8 mm | 3,5 mm |
| 6 mm Boden, 100 % Füllung | 6,5 mm | 2,8 mm |
| 6 mm Boden, Pfosten 14 statt 11 mm | 7,9 mm | 3,3 mm |
| 8 mm Boden | 5,4 mm | 2,2 mm |
| **Jetzt: 10 mm Boden, 15 % Füllung** | 4,1 mm | 1,6 mm |
| 10 mm Boden, 5 Wandlinien | 3,6 mm | 1,3 mm |

Die Pfosten sind nicht das Problem. Der oberste Boden hängt am stärksten, weil über ihm keine Etage mehr die Pfosten festhält.

## Wie hoch darf er werden?

Nach den Zielen oben darf er frei stehend **bis 12 Etagen** wachsen. Höher ist nicht auf Bruch gerechnet.

| Etagen | Höhe | Seitlich bei 10 N | Reserve bei 30 N | Ausknicken nach Monaten | Kippen, voll beladen |
|---|---|---|---|---|---|
| 7 | 318 mm | 1,6 mm | 4,0-fach | 13,5-fach | 51,4 N |
| 8 | 358 mm | 1,8 mm | 4,1-fach | 11,8-fach | 52,1 N |
| 9 | 398 mm | 1,9 mm | 4,1-fach | 10,5-fach | 52,6 N |
| 10 | 438 mm | 2,1 mm | 4,0-fach | 9,5-fach | 53,0 N |
| 11 | 478 mm | 2,2 mm | 4,0-fach | 8,6-fach | 53,4 N |
| 12 | 518 mm | 2,4 mm | 4,0-fach | 7,8-fach | 53,7 N |

Die Reserve gegen Bruch sinkt mit der Höhe kaum: Beim Anstoßen muss jede Etage dieselbe Seitenkraft tragen, egal wie viele darüber stehen. Gerechnet sind die zusätzlichen Etagen als flache Module mit je 1,4 kg. Die Spannung ist dabei nur in Etage 1 ausgewertet, dort ist sie im geplanten Turm am höchsten.

## Rechenweg

1. Jede Halbschale wird als 3D-Körper aus der STEP-Datei vernetzt (quadratische Tetraeder, rund 100.000 Knoten) und auf ihre Anschlüsse reduziert: Pfosten oben und unten, Flanken der sechs Finger im Mittelstoß.
2. 14 Halbschalen und vier Füße werden zum Turm zusammengesetzt. Alle Fugen sind Kontakte mit Spiel: Sie übertragen Druck und Reibung, aber keinen Zug.
3. Gewicht aufbringen, dann Seitenkraft schrittweise steigern. Das zusätzliche Moment aus dem schiefen Turm (Theorie 2. Ordnung) ist enthalten.
4. Kippen ist als starrer Körper über die Mitte der äußeren Gummifüße gerechnet (`model/kippen.py`).

## Annahmen

- **Steifigkeit** 1.810 N/mm² in der Schicht, 1.540 quer dazu. **Zugfestigkeit** 34 und 23 N/mm². Datenblattwerte für Bambu PETG HF ([Produktdaten](https://botland.com.pl/img/art/inne/25540_karta_produktu.pdf)). Generisches PETG kann abweichen.
- **Druck** mit 3 Wandlinien und 15 % Gyroid. Der Kern ist mit 4 % der vollen Steifigkeit angesetzt (Schätzung).
- **Nach Monaten**: Steifigkeit halbiert. Das ist eine Annahme. Einen gemessenen Langzeitwert für gedrucktes PETG bei kleiner Last habe ich nicht gefunden. Eine [Studie von 2025](https://www.mdpi.com/2073-4360/17/15/2075) zeigt Kriechen schon nach Stunden, endet aber nach 20 Stunden.
- **Reibung** PETG auf PETG 0,25, Gummi auf Tisch 0,6 (Schätzung).
- **Nicht enthalten**: Druckfehler, schlechte Schichthaftung, Stürze und Wärme der Geräte.
- **Kerbspannung**: An der scharfen Ecke wächst der Wert eines einzelnen Rechenpunkts mit jeder Netzverfeinerung. Gezählt wird deshalb das Mittel in einer Kugel mit 1 mm Radius. Zwei Netzfeinheiten (0,8 und 0,5 mm) ergeben 4,1 und 4,2 N/mm².
- **Ziel 3-fach**: Kunststoff hält unter Dauerlast weniger aus als im kurzen Zugversuch, und gedruckte Teile streuen.

## Wie verlässlich ist das?

**Unabhängige Gegenrechnung.** Ein zweites Modell (räumliches Stabwerk) wurde ohne Kenntnis dieser Ergebnisse aufgestellt. Es kommt zum selben Urteil:

| Größe | Vorher: FEM | Vorher: Stabwerk | Jetzt: FEM | Jetzt: Stabwerk |
|---|---|---|---|---|
| Durchhang Etage 1, frisch | 4,4 mm | 3,5 mm (2,3 bis 4,1) | 2,2 mm | 1,9 mm |
| Durchhang Etage 7, frisch | 5,4 mm | 4,7 mm (2,7 bis 5,7) | 2,7 mm | 2,6 mm |
| Seitlich bei 10 N | 3,5 mm | 2,9 mm (2,2 bis 3,5) | 1,6 mm | 1,2 mm (1,1 bis 1,4) |
| Nach hinten bei 10 N | 1,2 mm | 1,0 mm (0,4 bis 2,0) | 1,1 mm | 0,9 mm |
| Biegespannung im Boden | 8,8 N/mm² mit Kerbe | 7 N/mm² ohne Kerbe (5 bis 9) | 4,2 N/mm² mit Kerbe | 3 N/mm² ohne Kerbe |
| Kippen, voll beladen | 52,8 N | 53 N (41 bis 53) | 51,4 N | nicht verglichen |
| Ausknicken, frisch | 12-fach | 18-fach | 25-fach | nicht verglichen |

Die FEM liefert durchweg die etwas ungünstigeren Werte, sie stehen deshalb oben. Aus der Gegenrechnung stammen auch zwei Korrekturen: die höhere Kerbspannung und der Hinweis auf die Riegel.

Weitere Proben:

- **Kragbalken gegen Formel**: 1 % Abweichung massiv, 3 % mit dünn gefülltem Kern.
- **Feineres Netz** (3 statt 4 mm, geprüft am ersten Entwurf): Werte ändern sich um höchstens 3 %.
- **Andere Kontaktwerte** (Reibung 0,15 bis 0,4, Kontakte und Gummifüße deutlich weicher): seitliches Nachgeben 1,5 bis 1,7 mm.
- **PETG 20 % weicher oder steifer**: seitliches Nachgeben 1,9 oder 1,4 mm.
- **Stärkeres Kriechen** (Steifigkeit auf ein Drittel statt auf die Hälfte, Gegenrechnung): Der oberste Boden hängt dann 4,8 statt 4,1 mm durch.
- **Probe am echten Teil**: Ein einzelnes hohes Modul mit dem E6510 darauf muss sofort 2 bis 4 mm durchhängen, siehe Belastungsprobe in `aufbau.md`.

## Selbst rechnen

`rechnen.py` rechnet einen Modellstand (`ruhe`, `stoss`, `hoehe`, `pruefung`, `aufstuetzen`), `spannung.py` die Kerbe in Etage 1, `hoeher.py` höhere Türme, `zusammenfassen.py` schreibt daraus `statik.json`. Nötig sind Python mit numpy, scipy, gmsh, trimesh, shapely und build123d sowie macOS, weil der Gleichungslöser aus Apples Accelerate kommt.
