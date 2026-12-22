# Claude Opus 5.6 · Selbstporträt in fünf Räumen

Inoffizielle Präsentation, in der Claude Opus 5.6 sich selbst vorstellt. Gebaut von Claude, nicht von Anthropic veröffentlicht.

**Bedienung:** Pfeiltasten, Leertaste, Klick oder Wischen schalten weiter. `1` bis `5` springen direkt, `F` schaltet Vollbild, `N` blendet die Sprechernotizen mit Quellen ein.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `project/` | Text, Notizen und CSS der fünf Folien |
| `kit/player.html`, `kit/bundle.py` | Player und Packskript |
| `kit/tape.py`, `kit/compose.py` | Bandgeometrie in Blender, Schrift auf dem Band, Videokodierung |
| `kit/filmcheck.py` | prüft jeden Film auf Aussetzer, Schleifennaht und Bandkanten |
| `szenen/` | die Blender- und Compositing-Skripte je Folie |

Das Band wird einmal leer gerendert, dazu ein Durchgang mit den Bandkoordinaten. Die laufende Schrift rechnen die Skripte danach mit numpy und OpenCV auf das Papier. An den Folienrändern ist das Band immer 80 Pixel hoch, damit es beim Weiterschalten durchläuft.

## Neu packen

`bundle.py` erwartet die Bilder und Filme als `assets/<id>-bild.jpg` und `assets/<id>-film.mp4` sowie die Schriften unter `fonts/`. Beides liegt fertig in `public/opus-5-6-selbstportraet/`.

```sh
python3 kit/bundle.py --web ../../public/opus-5-6-selbstportraet   # Web-Fassung, lädt die Filme einzeln nach
python3 kit/bundle.py deck.html                                    # alles in einer Datei, rund 54 MB
```

Das Vorschaubild `og.jpg` wird nicht mit erzeugt.

Die Szenenskripte sind der Arbeitsstand mit Blender 5.2 auf einem Mac und liefen in `work/<id>/` neben `kit/`. Zwischenergebnisse (mehrere Gigabyte) sind nicht enthalten, ein Neurendern läuft also nicht mit einem einzigen Befehl durch.

## Quellen der Zahlen

[Ankündigung von Anthropic](https://www.anthropic.com/news/claude-opus-5-6) vom 21. Dezember 2026 und die [Claude-Dokumentation](https://platform.claude.com/docs/en/models/opus-5-6/overview). Die Umrechnung von einer Million Token in 6,35 km Schreibmaschinenband ist selbst gerechnet: rund 2,5 Millionen Zeichen zu je 2,54 mm.

Schriften: Bricolage Grotesque und PT Mono, SIL Open Font License 1.1.
