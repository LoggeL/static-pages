# Gaben des Aschenhofs

Die PNG-Datei aus dem integrierten Bildwerkzeug `image_gen` enthält drei freigestellte Gaben auf 2172 × 724 Pixeln mit Alphakanal. Im zweiten Durchgang erhielten die Motive mehr Abstand zu den Rändern. Die unveränderte Ausgabe dieses Durchgangs ist die Vorlage für das Spiel.

| Motiv | x | y | Breite | Höhe |
| --- | ---: | ---: | ---: | ---: |
| Lederbeutel mit Goldmünzen | 169 | 167 | 400 | 400 |
| Pergament mit Amethystsiegel | 867 | 159 | 408 | 408 |
| Kelch mit Lebenselixier | 1564 | 126 | 460 | 460 |

Die Ausschnitte zentrieren jedes Objekt und lassen rund 5 % Rand. Die sichtbaren Motivgrenzen bei einem Alphawert ab 16 von 255 liegen an folgenden Pixeln, einschließlich der rechten und unteren Kante.

| Motiv | Links | Oben | Rechts | Unten |
| --- | ---: | ---: | ---: | ---: |
| Beutel | 204 | 191 | 534 | 543 |
| Pergament | 890 | 181 | 1252 | 544 |
| Kelch | 1671 | 152 | 1917 | 560 |

## Erster Prompt

```text
Use case: stylized-concept
Asset type: one ready-to-use transparent inventory sprite atlas for a lavish dark medieval fantasy RPG.
Composition: render a wide horizontal 3:1 aspect ratio PNG with transparent RGBA background, three invisible square cells across ONE ROW. Each cell has ONE centered item, isolated, with margins of 11% on all sides of its invisible square. The centers are at exactly x=16.67%, 50%, 83.33% of canvas width and y=50% of canvas height. Each isolated object must fit in a square of side 26% of canvas WIDTH, not touching any edge. All items the same apparent scale. Transparent negative space all around. Do not draw any visible grid, border, divider or backgrounds.
Left third: An open, bulging, rich chestnut and rust-red aged leather coin pouch, detailed gold foliate embroidery, a thick gold drawstring, the open top absolutely brimming with shiny freshly minted golden sun coins. Keep all coins inside or touching the pouch, all one compact shape. Rich folds in the leather with reflected amber and red highlights.
Middle third: A rolled-up ivory parchment scroll, tilted diagonally from lower left to upper right, two ornate end caps of gilded bronze, the central band clasped shut by a LARGE, clearly recognizable bright faceted purple amethyst wax seal in a sculpted golden brooch setting. Violet ribbon tails curl around the sealed roll. Dynamic diagonal compact silhouette.
Right third: An upright glowing ornate golden medieval chalice full to its visible rim with luminous cherry red elixir, a broad golden foot, a short stem, gothic relief ornament, and a single large blazing ruby set into the front face. Clearly visible sculptural scarlet flames with hot yellow-orange highlights rise from the liquid in a tight spiral that stays connected to the wide cup. Keep entire chalice including flames IN the safe square.
Style: highly polished, painterly realism, exquisite handcrafted RPG loot items. Rich burnished metal, crisp contact shadows within folds, sharp eye-catching white specular glints on gold and precious stones, bold reflected color, fine worn microtexture, clear strong silhouettes at thumbnail size. Strong three-quarter key light from upper left, subtle icy rim light so even the darkest edges read against a dark background. Each piece seen from very slightly above, 3/4 front view. No cast shadows, floating sparkles, loose objects, external glows, text, letters, runes, UI, logos, frames, labels, checkerboard, black backdrop or floor. All canvas not occupied by the three objects must be fully transparent alpha.
```

## Zweiter Prompt mit der ersten Ausgabe als Vorlage

```text
Use case: precise-object-edit
Edit the existing 3:1 transparent RPG inventory sprite sheet, preserve its aspect ratio and transparent background. Change ONLY the empty spacing by uniformly scaling down the three items, to fit each exactly inside its own invisible square with very generous transparent padding all around. Keep the rust-red and gold bag of coins, the amethyst sealed scroll and the flaming golden chalice absolutely identical in design, color, detail, angle, proportions, rendering and order. The THREE objects MUST BE SMALLER. Keep the individual centers exactly anchored at (16.67%,50%), (50%,50%) and (83.33%,50%) respectively. Scale each object about its OWN center to 72% of its current width and height, so that each sits inside the inner 65% of its square cell. The completely empty transparent strips above AND below each object should take at least 16% of image height. Large transparent gaps between icons. The image is a wide HORIZONTAL 3:1 aspect ratio RGBA sprite atlas. Do not add any lines, grid, background, letters, labels, UI, borders, shadows, or any other elements. Keep high resolution micro-details and sharp silhouettes for all three icons. All space around the objects must be transparent.
```
