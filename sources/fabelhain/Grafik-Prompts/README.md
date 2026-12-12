# Grafiken

Die Titelbilder, Monster, Schauplätze, Gegenstände und Relikte entstanden mit der integrierten Bildgenerierung von ChatGPT. Die Textdateien in diesem Ordner dokumentieren die Prompts. Die 375 für das Spiel aufbereiteten Dateien liegen in `assets/`. Für einen Build genügt dieser Bestand. Die ursprünglichen großen Bildtafeln sind im Quellpaket nicht enthalten.

| Prompt | Ergebnis |
| --- | --- |
| `titelwald.txt` | Hauptmenü im Querformat mit Zundri, Quelli und Mooshorn, auf Basis ihrer Spielfiguren |
| `titelhoch.txt` und `titeltal.txt` | Titelbilder für Hochformat und kompakte Querformate, mit `titelwald` als Vorlage |
| `hain.txt` | Smaragdforst, `hain.webp` |
| `klippe.txt` und `mond.txt` | Glutklippen und Mondgarten, mit dem Smaragdforst als Vorlage für Perspektive und Bildaufbau |
| `linge1.txt` bis `linge4.txt` | Je sechs Basisformen, geordnet nach Preis von 1 bis 4 Gold. Die erste Tafel gab den Zeichenstil vor. |
| `evo1_2.txt` bis `evo4_2.txt` | Zweite Form je Preisklasse, mit der entsprechenden Basistafel als Referenz |
| `evo1_3.txt` bis `evo4_3.txt` | Dritte Form je Preisklasse, ebenfalls anhand der Basistafeln |
| `gegner.txt` | Drei Bosse und drei weitere wilde Gegner im Stil der Basisformen |
| `relic.txt` | Zwölf Reliktsymbole |
| `grat.txt`, `grotte.txt` und `kluft.txt` | Gewittergrat, Gezeitengrotte und Kristallkluft |
| `gear0.txt`, `gear1.txt` und `gear2.txt` | Je neun Ausrüstungssymbole, in Reihenfolge von `g0.webp` bis `g26.webp` |
| `*_wind.txt`, `*_hit.txt` und `*_cast.txt` zu den obigen Monstergruppen | Weitere einzeln gezeichnete Posen für Ausholen, Angriff und Fähigkeiten |
| `titanen.txt` | Drei neue Bosse mit je drei Posen, geordnet nach ID 30 bis 32 |
| `titanen_cast.txt` | Zauberpose und Wutpose der drei neuen Bosse |

Die Monsterdateien heißen `m<Art-ID>_<Sternstufe>.webp`. Die IDs 0 bis 23 haben je drei Formen. Die IDs 24 bis 32 sind Gegner mit je einer Form. Jede der 81 Formen hat vier Bilder einschließlich `_wind`, `_hit` und `_cast`. Die drei neuen Bosse haben zusätzlich eine Wutpose mit der Endung `_rage`. Damit gibt es insgesamt 327 Monsterbilder. Relikte heißen `r0.webp` bis `r11.webp`. Die Reihenfolge ergibt sich aus `src/data.js`. Alle übrigen Symbole stehen als SVG-Pfade in `src/icons.js`.
