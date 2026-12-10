# Gegnermodell: Quellen und Lizenzen

Datei: `models/enemy.glb`, erzeugt mit `sources/bodycam-demo/blender/enemy/build.py`. Kleidung, Ausrüstung, Gewehr,
Rig, Gewichte, Tarnmuster, Nähte und Verschmutzung sind in diesen Skripten selbst erzeugt.

## Fremdquellen

| Quelle | Autor | Lizenz | Verwendet für |
|---|---|---|---|
| [MakeHuman base.obj](https://github.com/makehumancommunity/makehuman/blob/master/makehuman/data/3dobjs/base.obj) | MakeHuman Community | CC0 1.0 | Kopfform unter der Sturmhaube, Augen und Augenpartie, Form der Handschuhe |
| [ambientCG Fabric061](https://ambientcg.com/view?id=Fabric061) | ambientCG (Lennart Demes) | CC0 1.0 | Jacke, Helmbezug |
| [ambientCG Fabric066](https://ambientcg.com/view?id=Fabric066) | ambientCG (Lennart Demes) | CC0 1.0 | Hose |
| [ambientCG Fabric019](https://ambientcg.com/view?id=Fabric019) | ambientCG (Lennart Demes) | CC0 1.0 | Sturmhaube |
| [ambientCG Fabric030](https://ambientcg.com/view?id=Fabric030) | ambientCG (Lennart Demes) | CC0 1.0 | Nylon der Ausrüstung, Stiefelschaft, Handschuhe |
| [ambientCG Leather031](https://ambientcg.com/view?id=Leather031) | ambientCG (Lennart Demes) | CC0 1.0 | Stiefel, Handschuhe, Holster |
| [ambientCG Wood049](https://ambientcg.com/view?id=Wood049) | ambientCG (Lennart Demes) | CC0 1.0 | Holzteile des Gewehrs |
| [ambientCG Metal038](https://ambientcg.com/view?id=Metal038) | ambientCG (Lennart Demes) | CC0 1.0 | Metallteile des Gewehrs |

Heruntergeladen, aber nicht verwendet: ambientCG Fabric048, Leather027, Metal032 (alle CC0 1.0).

## Selbst generiert

| Datei | Quelle | Verwendet für |
|---|---|---|
| Gesichtsfoto einer erfundenen Person | OpenAI-Bildgenerierung (`gpt-image-2`), Prompt `sources/bodycam-demo/imagegen/enemy_face.txt` | `mat_skin` (Augenpartie) |
