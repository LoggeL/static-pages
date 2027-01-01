"""Validate all Stand 208 assets, including packs only fetched near the edge of the map."""

import json
import struct
import zlib
from pathlib import Path

import numpy as np

SRC = Path(__file__).resolve().parents[1] / 'src'
MODELS = SRC / 'jonny'
scene = json.loads((MODELS / 'scene.json').read_text())
water = {74, 75, 292, 293, 294}


def inflate(name):
    return zlib.decompress((MODELS / (name + '.bin')).read_bytes())


def check_models():
    used = set()
    triangles = 0
    assert {file.stem for file in MODELS.glob('models*.bin')} == set(scene['packs'])
    for name in scene['packs']:
        buf = inflate(name)
        at = 4 + struct.unpack_from('<I', buf)[0]
        rows = json.loads(buf[4:at])
        tiles = set()
        for tile, kind, distance, mid, n, count in rows:
            assert kind in (0, 1, 2, 3, 11)
            assert bool(distance) == (name in scene['detail'])
            assert n > 0 and count > 0 and count % 3 == 0
            tiles.add(tile)
            used.add(mid)
            # Reverse the byte planes and index deltas, just as the browser does.
            at += n * 26
            lanes = np.frombuffer(buf, 'u1', count=4 * count, offset=at).reshape(4, count)
            indices = np.cumsum(np.frombuffer(lanes.T.tobytes(), '<i4'))
            assert indices.min() >= 0 and indices.max() < n, (name, tile, mid)
            at += count * 4
            triangles += count // 3
        assert at == len(buf)
        if name in scene['detail']:
            assert sorted(tiles) == scene['detail'][name]
    assert used == set(map(int, scene['materials'])) | water
    assert triangles == scene['triangles'] == 6_717_449
    return triangles


def check_textures():
    surfaces = (MODELS / 'surfaces.bin').read_bytes()
    keys = {row[i] for row in scene['materials'].values() for i in [3, 5] if row[i]}
    assert keys == set(scene['textures'])
    end = 0
    for start, size in sorted(scene['textures'].values()):
        assert start == end and surfaces[start : start + 4] == b'RIFF'
        assert surfaces[start + 8 : start + 12] == b'WEBP'
        assert struct.unpack_from('<I', surfaces, start + 4)[0] + 8 == size
        end = start + size
    assert end == len(surfaces)
    assert len(inflate('ground')) == 15 * 512 * 512 * 4
    land = inflate('land')
    cells = (scene['size'] // 2 + 1) ** 2
    assert len(land) == cells * 6
    assert np.frombuffer(land, '<u2', count=cells).min() > 0
    assert max(land[2 * cells :: 4]) < 15


def check_map():
    atlas = json.loads((SRC / 'atlas/map.json').read_text())
    ids = {row[0] for row in atlas['spots']}
    assert 'hof' in ids and len(ids) == len(atlas['spots']) == 33
    numbers = {row[0] for row in atlas['fields']}
    assert 949 in numbers and len(numbers) == len(atlas['fields'])
    assert any(h[0] == 'Triftstraße 3' for h in atlas['houses'])
    assert len(atlas['streets']) == 210


if __name__ == '__main__':
    check_map()
    check_textures()
    print(check_models(), 'triangles validated in', len(scene['packs']), 'packs')
