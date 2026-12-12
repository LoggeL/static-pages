# Ankerpunkte der freischaltbaren Türme

Für beide Ausbaupfade beträgt das Bildformat 1254 × 1254 px, RGBA. Beide Bilder wurden mit dem integrierten Werkzeug image_gen erstellt. Die zugehörigen Prompts stehen in a2.md und b2.md.

Koordinaten in Pixeln ab der linken oberen Ecke der Quelldatei. Die Umrisse verwenden Alpha > 10, rechte und untere Kante exklusiv. Der Anker bezeichnet die Mitte der Sockelellipse, gemessen an den breitesten Reihen des Sockels mit Alpha ≥ 128. Die Durchmesser beziehen sich auf dieselbe Messung. Die letzte Spalte enthält die visuell bestimmten Ursprünge der magischen Effekte.

| Turm | Datei | Umriss x0 y0 x1 y1 | Sockel x y | Durchmesser | Effekt x y |
| --- | --- | --- | --- | ---: | --- |
| Mittagssonne | a2.png | 76 11 572 559 | 323 502 | 334 | 325 150 |
| Pesthauch | a2.png | 689 17 1174 557 | 932 501 | 335 | 934 105 |
| Totenklage | a2.png | 98 579 566 1182 | 323 1108 | 409 | 362 1002 |
| Trümmerhagel | a2.png | 663 627 1182 1183 | 910 1102 | 491 | 804 744 |
| Gericht | b2.png | 167 9 511 576 | 336 520 | 326 | 337 150 |
| Ätzendes Blut | b2.png | 765 15 1075 576 | 919 520 | 308 | 877 116 |
| Seelenzehrung | b2.png | 137 597 536 1210 | 334 1146 | 372 | 336 775 |
| Mauerbrecher | b2.png | 668 631 1148 1213 | 908 1139 | 478 | 775 845 |

Wer die vollständigen Bilder direkt verwendet, kann bei x = 627 und bei y = 569 (a2) bzw. y = 586 (b2) trennen. Die Anordnung ist in der Vertikalen asymmetrisch. Ein auf allen Seiten um 8 Pixel erweiterter Umriss gemäß Tabelle passt jeweils in diese Grenzen. Für eine optisch lückenlose Übergabe an die Szene kann man außenliegende Pixel mit Alpha ≤ 1 beim Rendern als transparent behandeln. Die linke untere Totenklage hat einen besonders weichen Lichtschein, für den zusätzlich links und rechts 6 Pixel Platz sind.

Für Pesthauch liegen die seitlichen Effekte bei (766, 179) und (1100, 179). Für Trümmerhagel kommen die Positionen (748, 711) und (824, 660) hinzu. Seelenzehrung kann auch zwischen den beiden Augen (299, 766) und (375, 766) wechseln. Beim Spiegeln der Grafik die Positionen von Sockel und Effekt gemeinsam spiegeln.
