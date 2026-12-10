"""Packt die Texturen aller Poly-Haven-Modelle in wenige Atlanten (weniger Draw Calls, weniger Bytes).

Ergebnis: tex/atlas<n>_col/nor/orm.webp, tex/slots.json, Einträge 'atlas<n>' in tex/materials.json.
"""
import json
import os

import numpy as np
from PIL import Image

from common import ATLAS_SIZE, RAW, TEX
from props_config import PROPS, zone

A = ATLAS_SIZE
PAD = 6
M = os.path.join(RAW, 'models')


def material_info(model):
    d = os.path.join(M, model)
    g = json.load(open(os.path.join(d, model + '.gltf')))
    out = {}
    for m in g.get('materials', []):
        p = m.get('pbrMetallicRoughness', {})

        def img(t):
            if not t:
                return None
            uri = g['images'][g['textures'][t['index']]['source']]['uri']
            path = os.path.normpath(os.path.join(d, uri))
            assert path.startswith(d + os.sep), uri
            return path

        out[m['name']] = dict(col=img(p.get('baseColorTexture')), nor=img(m.get('normalTexture')),
                              mr=img(p.get('metallicRoughnessTexture')),
                              colf=p.get('baseColorFactor', [1, 1, 1, 1]),
                              rf=p.get('roughnessFactor', 1.0), mf=p.get('metallicFactor', 1.0))
    return out


def rule(model, mname):
    for k, v in PROPS[model]['mats'].items():
        if k in mname:
            return True, v
    return False, None


def srgb(v):
    return v * 12.92 if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055


def main():
    entries = []   # (model, matname, size, info)
    for model, cfg in PROPS.items():
        if not os.path.isdir(os.path.join(M, model)):
            print('fehlt', model)
            continue
        infos = material_info(model)
        used = [(n, i) for n, i in infos.items() if not rule(model, n)[0]]
        # mehrere Materialien mit derselben Textur teilen sich einen Slot
        seen = {}
        for n, i in used:
            key = (i['col'], tuple(i['colf']) if not i['col'] else None)
            if key in seen:
                seen[key][1].append(n)
                continue
            seen[key] = (i, [n])
        count = len(seen)
        for i, names in seen.values():
            size = cfg['slot']
            if count >= 3:
                size = max(256, size // 2)
            if not i['col']:
                size = 64
            entries.append((model, names, size, i))
    # Shelf-Packing, große zuerst
    zones = ['home', 'work', 'yard']
    entries.sort(key=lambda e: (zones.index(zone(e[0])), -e[2]))
    atlases = []  # list of shelves
    atlas_zone = []
    placed = []

    def try_place(shelves, s):
        for sh in shelves:
            if s <= sh[1] and sh[2] + s <= A:
                pos = (sh[2], sh[0])
                sh[2] += s
                return pos
        y = shelves[-1][0] + shelves[-1][1] if shelves else 0
        if y + s > A:
            return None
        shelves.append([y, s, s])
        return (0, y)

    for model, names, size, info in entries:
        z = zone(model)
        pos = None
        for ai, shelves in enumerate(atlases):
            if atlas_zone[ai] != z:
                continue
            pos = try_place(shelves, size)
            if pos:
                break
        if not pos:
            atlases.append([])
            atlas_zone.append(z)
            ai = len(atlases) - 1
            pos = try_place(atlases[ai], size)
        placed.append((model, names, size, info, ai, pos))
    print(len(placed), 'Slots in', len(atlases), 'Atlanten', atlas_zone)
    for ai, sh in enumerate(atlases):
        print('  atlas', ai, atlas_zone[ai], 'belegt bis y =', sh[-1][0] + sh[-1][1])

    cols = [Image.new('RGB', (A, A), (90, 80, 70)) for _ in atlases]
    nors = [Image.new('RGB', (A, A), (128, 128, 255)) for _ in atlases]
    orms = [Image.new('RGB', (A, A), (255, 200, 0)) for _ in atlases]
    slots = {}

    def put(canvas, im, x, y, size):
        inner = size - 2 * PAD
        im = im.resize((inner, inner), Image.LANCZOS)
        arr = np.asarray(im)
        arr = np.pad(arr, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
        canvas.paste(Image.fromarray(arr), (x, y))

    for model, names, size, info, ai, (x, y) in placed:
        pad = PAD
        if info['col']:
            im = Image.open(info['col']).convert('RGB')
            f = info['colf'][:3]
            if any(abs(v - 1) > 0.01 for v in f):
                a = np.asarray(im, np.float32) * np.array([srgb(v) for v in f], np.float32)
                im = Image.fromarray(a.clip(0, 255).astype(np.uint8))
        else:
            im = Image.new('RGB', (64, 64), tuple(int(srgb(v) * 255) for v in info['colf'][:3]))
        put(cols[ai], im, x, y, size)
        if info['nor']:
            put(nors[ai], Image.open(info['nor']).convert('RGB'), x, y, size)
        if info['mr']:
            a = np.asarray(Image.open(info['mr']).convert('RGB'), np.float32)
            a[..., 0] = 255
            a[..., 1] *= info['rf']
            a[..., 2] *= info['mf']
            put(orms[ai], Image.fromarray(a.clip(0, 255).astype(np.uint8)), x, y, size)
        else:
            rough = info['rf'] if info['rf'] < 0.99 else 0.65
            put(orms[ai], Image.new('RGB', (64, 64), (255, int(rough * 255), 0)), x, y, size)
        inner = size - 2 * pad
        for n in names:
            slots.setdefault(model, {})[n] = dict(atlas=ai, uv=[(x + pad) / A, 1 - (y + size - pad) / A,
                                                              inner / A, inner / A])
    mats = json.load(open(os.path.join(TEX, 'materials.json')))
    for k in list(mats):
        if k.startswith('atlas'):
            del mats[k]
    for i in range(len(atlases)):
        cols[i].save(os.path.join(TEX, f'atlas{i}_col.webp'), quality=82, method=6)
        nors[i].resize((A // 2, A // 2), Image.LANCZOS).save(os.path.join(TEX, f'atlas{i}_nor.webp'), quality=80,
                                                             method=6)
        orms[i].resize((A // 4, A // 4), Image.LANCZOS).save(os.path.join(TEX, f'atlas{i}_orm.webp'), quality=78,
                                                             method=6)
        mats[f'atlas{i}'] = dict(tile=[1, 1], surface='wood', rough=1.0, metal=1.0, alpha='OPAQUE',
                                 col=f'atlas{i}_col.webp', nor=f'atlas{i}_nor.webp', orm=f'atlas{i}_orm.webp',
                                 avg=[0.2, 0.18, 0.15])
    json.dump(slots, open(os.path.join(TEX, 'slots.json'), 'w'), indent=1)
    json.dump(mats, open(os.path.join(TEX, 'materials.json'), 'w'), indent=1)
    for i in range(len(atlases)):
        print(i, os.path.getsize(os.path.join(TEX, f'atlas{i}_col.webp')) // 1024, 'KB')


if __name__ == '__main__':
    main()
