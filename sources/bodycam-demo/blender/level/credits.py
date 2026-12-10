"""Schreibt public/bodycam-demo/assets/CREDITS-level.md aus den tatsächlich verwendeten Quellen."""
import json
import os
import re

from common import OUT, RAW, SRC
from props_config import PROPS


def info(kind):
    return json.load(open(os.path.join(RAW, 'api', f'ph_{kind}.json')))


def line(db, i, kind):
    d = db[i]
    authors = ', '.join(f'{a} ({r})' if r != 'All' else a for a, r in d.get('authors', {}).items())
    return f'| {d.get("name", i)} | https://polyhaven.com/a/{i} | {authors} | CC0 1.0 |'


def main():
    tex_db, mod_db, hdr_db = info('textures'), info('models'), info('hdris')
    src = open(os.path.join(SRC, 'textures.py')).read()
    used_tex = sorted(i for i in os.listdir(os.path.join(RAW, 'textures')) if re.search(r"'" + re.escape(i) + r"'", src))
    used_mod = sorted(PROPS)
    used_hdr = ['kloppenheim_07_puresky', 'overcast_soil_puresky']
    out = ['# Quellen und Lizenzen: Level', '',
           'Alle Dritt-Assets stammen von Poly Haven (https://polyhaven.com) und stehen unter CC0 1.0.',
           'Die Texturen in `level.glb` sind daraus abgeleitet (umgefärbt, Putz- und Farbschäden prozedural ergänzt,',
           'zu Atlanten gepackt). Alles Übrige (Architektur, prozedurale Objekte, Bäume, Gras, Lightmaps, Skripte)',
           'ist eigene Arbeit.', '',
           '## Texturen', '', '| Name | Quelle | Autor | Lizenz |', '|---|---|---|---|']
    out += [line(tex_db, i, 'textures') for i in used_tex]
    out += ['', '## Modelle (dezimiert, Texturen in Atlanten gepackt)', '', '| Name | Quelle | Autor | Lizenz |',
            '|---|---|---|---|']
    out += [line(mod_db, i, 'models') for i in used_mod]
    out += ['', '## HDRIs (Beleuchtung beim Backen und Himmelsbilder `sky_day.webp`, `sky_night.webp`)', '',
            '| Name | Quelle | Autor | Lizenz |', '|---|---|---|---|']
    out += [line(hdr_db, i, 'hdris') for i in used_hdr]
    out += ['', '## Erzeugte Bilder', '',
            'Graffiti, Wasserflecken, Rostläufer, Teppich, Papiere, Gemälde, Tapete und Karte wurden für dieses Projekt',
            'mit OpenAI gpt-image-2 (über Codex) erzeugt. Prompts: `sources/bodycam-demo/imagegen/level/`.', '']
    path = os.path.join(os.path.dirname(OUT), 'CREDITS-level.md')
    open(path, 'w').write('\n'.join(out))
    print(path, len(used_tex), 'Texturen', len(used_mod), 'Modelle')


main()
