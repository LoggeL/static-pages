"""Lädt die verwendeten CC0-Assets von Poly Haven in den Rohdatenordner (nur offizielle API).

python3 -I fetch_assets.py <rohdaten-ordner>
"""
import json
import os
import re
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
UA = {'User-Agent': 'bodycam-demo-assets/1.0'}
ALLOWED = ('https://api.polyhaven.com/', 'https://dl.polyhaven.org/')


def get(url):
    assert url.startswith(ALLOWED), url
    for i in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120).read()
        except Exception:
            if i == 2:
                raise
            time.sleep(2)


def save(url, root, rel):
    path = os.path.normpath(os.path.join(root, rel))
    assert path.startswith(root + os.sep), rel
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return
    os.makedirs(os.path.dirname(path), exist_ok=True)
    data = get(url)
    with open(path + '.part', 'wb') as f:
        f.write(data)
    os.replace(path + '.part', path)


def wanted():
    src = open(os.path.join(HERE, 'textures.py')).read()
    tex = sorted(set(re.findall(r"(?:ph|detail)\('([a-z0-9_]+)'", src))
                 | set(re.findall(r"simple\('[a-z_]+', '([a-z0-9_]+)'", src)))
    cfg = open(os.path.join(HERE, 'props_config.py')).read()
    models = sorted(set(re.findall(r"^    '([A-Za-z0-9_]+)': M\(", cfg, re.M)))
    return tex, models, ['overcast_soil_puresky', 'kloppenheim_07_puresky']


def main(root):
    root = os.path.abspath(root)
    tex, models, hdris = wanted()
    for kind, name in (('textures', 'textures'), ('models', 'models'), ('hdris', 'hdris')):
        save(f'https://api.polyhaven.com/assets?t={name}', root, f'api/ph_{kind}.json')
    for i in tex:
        f = json.loads(get(f'https://api.polyhaven.com/files/{i}'))
        res = '2k' if '2k' in f.get('Diffuse', {}) else '1k'
        for key, out in (('Diffuse', 'diff'), ('nor_gl', 'nor'), ('arm', 'arm'), ('Rough', 'rough')):
            if key in f:
                save(f[key][res]['jpg']['url'], root, f'textures/{i}/{out}.jpg')
        print('Textur', i)
    for i in models:
        f = json.loads(get(f'https://api.polyhaven.com/files/{i}'))
        g = f['gltf']['1k']['gltf']
        save(g['url'], root, f'models/{i}/{i}.gltf')
        for rel, d in g.get('include', {}).items():
            save(d['url'], root, f'models/{i}/{rel}')
        print('Modell', i)
    for i in hdris:
        f = json.loads(get(f'https://api.polyhaven.com/files/{i}'))
        save(f['hdri']['2k']['hdr']['url'], root, f'hdris/{i}/{i}_2k.hdr')
        print('HDRI', i)


if __name__ == '__main__':
    main(sys.argv[1])
