"""Pack Jonny's Stand 208 model tiles and shader inputs for the playable Kindenheim scene.

Python 3 + NumPy. Read data only, never evaluate scripts from the offline viewer.
"""

import argparse
import base64
import collections
import json
import struct
import zlib
from pathlib import Path
from zipfile import ZipFile

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'src/jonny'
BASE = 'Daten/Kindenheim-Flug/'
VTX = np.dtype([('pos', '<3f'), ('uv', '<2f'), ('normal', '4i1'), ('color', '4u1')])
META = json.loads((ROOT / '../../public/kindenheim-3d/data/meta.json').read_text())
DX = 439700 - META['projection']['centerUtmE']
DZ = META['projection']['centerUtmN'] - 5495200
DX, DZ = int(DX), int(DZ)
GROUND = META['minElevationM'] - 64
HALF = int(META['mapSizeM']) // 2


def raw(path):
    return archive.read(BASE + path + '.js')


def obj(path):
    s = raw(path).decode('utf-8-sig')
    return json.JSONDecoder().raw_decode(s[s.index('{') :])[0]


def const(name):
    return json.JSONDecoder().raw_decode(motor.split(name + '=', 1)[1])[0]


def blob(path):
    return zlib.decompress(base64.b64decode(raw(path).split(b'"')[3]))


def write(name, data, compress=True):
    packed = zlib.compress(data, 6) if compress else data
    (OUT / (name + '.bin')).write_bytes(packed)
    print(name, len(data), '->', len(packed), flush=True)


def shaders():
    # Keep GLSL verbatim apart from the cell extent, map offset and engine chunks.
    def save(name, code):
        text = '\n'.join(line.rstrip() for line in code.strip().splitlines()) + '\n'
        (OUT / (name + '.glsl')).write_text(text)

    water = motor.split('function waterSurface(id){', 1)[1]
    save('water.vert', water.split('vertexShader:`', 1)[1].split('`', 1)[0])
    save('water.frag', water.split('fragmentShader:`', 1)[1].split('`', 1)[0])
    ground = motor.split('function earthMaterial(texture,origin,drill)', 1)[1]
    src = ground.split('shader.fragmentShader=`', 1)[1]
    save('soil.common', src.split('`', 1)[0].replace('259.', str(HALF + 1) + '.'))
    src = src.split("replace('#include <map_fragment>',`", 1)[1].split('`', 1)[0]
    src = src.replace('drillMap,(worldXZ-origin)', 'drillMap,(worldXZ-origin+vec2(2.))')
    save('soil.frag', src.replace('259.', str(HALF + 1) + '.').replace('/512.', '/' + str(HALF * 2) + '.'))
    joints = (
        motor.split('if(kind===2&&id===287)', 1)[1]
        .split("replace('#include <map_fragment>',`", 1)[1]
        .split('`', 1)[0]
    )
    save('concrete.frag', joints)


def terrain():
    # 512 m square tiles include a one-sample border on all sides. Retain the
    # height field in its native 16-bit representation and the four shader inputs.
    n = HALF + 1
    heights = np.zeros((n, n), '<u2')
    cells = np.zeros((n, n, 4), 'u1')
    start = (-HALF - DX, -HALF - DZ)
    surface, banks = const('kh78Surface'), const('bankette78')
    for j in range((start[1] + 8192) // 512, (start[1] + HALF * 2 + 8192) // 512 + 1):
        for i in range((start[0] + 8192) // 512, (start[0] + HALF * 2 + 8192) // 512 + 1):
            tile = str(j * 32 + i)
            buf = blob('stand32/t/' + tile)
            a = np.frombuffer(buf, 'u1', count=259 * 259 * 4).reshape(-1, 4).copy()
            e = np.frombuffer(buf, 'u1', offset=259 * 259 * 4).reshape(259, 259, 2)
            for k, s, c, u, v in np.array(surface.get(tile, [])).reshape(-1, 5):
                if tuple(a[k, 2:]) == (s, c):
                    a[k, 2:] = [u, v]
            for k in banks.get(tile, []):
                if tuple(a[k, 2:]) == (12, 0):
                    a[k, 2] = 5
            a = a.reshape(259, 259, 4)
            x, z = (i * 512 - 8192 - start[0]) // 2, (j * 512 - 8192 - start[1]) // 2
            s, t = max(x, 0), max(z, 0)
            w, h = min(n, x + 257) - s, min(n, z + 257) - t
            area = np.s_[1 + t - z : 1 + t - z + h, 1 + s - x : 1 + s - x + w]
            heights[t : t + h, s : s + w] = a[area][:, :, :2].copy().view('<u2').reshape(h, w)
            cells[t : t + h, s : s + w] = np.concatenate((a[area][:, :, 2:], e[area]), axis=-1)
    assert np.min(heights) > 0 and np.max(cells[:, :, 0]) < 15
    write('land', heights.tobytes() + cells.tobytes())
    swatches = np.frombuffer(blob('karte/erdtextur'), 'u1').reshape(15, -1, 4).copy()
    for layer in swatches:
        brightness = layer[:, :3].sum(1)
        valid = layer[::16, :3][brightness[::16] > 110]
        if len(valid):
            layer[brightness < 91, :3] = valid.mean(0)
    write('ground', swatches.tobytes())


def textures(used):
    pack = base64.b64decode(raw('karte/farben1').split(b'"')[1])
    table = obj('karte/farbindex')['packs'][1]
    materials = {}
    keys = set()
    for mid in sorted(used):
        if mid in [74, 75, 292, 293, 294]:
            continue
        row = mats[str(mid)]
        cfg = material['kh56']
        materials[mid] = row + [cfg['rough'].get(str(mid)), cfg['exposure'].get(str(mid))]
        keys.update(q for q in (row[3], row[5]) if q)
    out = bytearray()
    ranges = {}
    for key in sorted(keys):
        if key in table:
            at, length, _ = table[key]
            data = pack[at : at + length]
        else:
            f = ('stand29/f/' if key.startswith('o') else 'karte/f/') + key
            data = base64.b64decode(raw(f).split(b'"')[3])
        assert data[:4] == b'RIFF' and data[8:12] == b'WEBP', key
        ranges[key] = [len(out), len(data)]
        out.extend(data)
    write('surfaces', out, False)
    return {'materials': materials, 'textures': ranges}


def parts(tile):
    # Apply the viewer's guarded edits to the road markings and the replacement masks.
    main = next(
        (
            p
            for p in ['stand32/m/', 'stand31/m/', 'stand29/auen/m/', 'stand29/m/']
            if BASE + p + tile + '.js' in files
        ),
        None,
    )
    base = bytearray(blob(main + tile)) if main else bytearray(4)
    patch = 'karte/neu58/' + tile
    sources = [(base, 4 + struct.unpack_from('<I', base)[0], False)]
    if BASE + patch + '.js' in files:
        aux = blob(patch)
        size, n = struct.unpack_from('<II', aux)
        if n:
            assert size == len(base)
            for at, old, value in struct.iter_unpack('<III', aux[8 : 8 + 12 * n]):
                assert struct.unpack_from('<I', base, at)[0] == old
                struct.pack_into('<I', base, at, value)
        sources.append((aux, 8 + 12 * n, True))
    for buf, at, extra in sources:
        while at < len(buf):
            key = str(at)
            mid, n, tri, tag, kind = struct.unpack_from('<5I', buf, at)
            at += 20
            v = np.frombuffer(buf, VTX, n, at)
            at += n * 28
            idx = np.frombuffer(buf, '<u4', tri * 3, at).reshape(-1, 3)
            at += tri * 12
            if not extra:
                if tag not in [0, 2, 35, 36, 37, 38, 39, 40, 46]:
                    continue  # doors open
                cut = paving.get(tile, {}).get(key) or verges.get(tile, {}).get(key)
                trim = cut[1:] if cut else retired.get(tile, {}).get(key)
                if trim:
                    assert trim[:2] == [n, tri]
                    mask = np.ones(tri, bool)
                    for a, b in zip(trim[2::2], trim[3::2]):
                        mask[a:b] = False
                    idx = idx[mask]
            if not len(idx) or kind not in (0, 1, 2, 3, 11):
                continue
            yield v, idx, mid, kind, tag if extra else 0, extra, key
        assert at == len(buf)


def pack_part(rows):
    # Vertex attributes are byte-transposed for deflate. Store positions in
    # integer millimetres, UVs at 1/16384 of a repeat, and preserve normals and colours.
    vertices = []
    indices = []
    offset = 0
    for v, idx in rows:
        vertices.append(v)
        indices.append(idx + offset)
        offset += len(v)
    v = np.concatenate(vertices)
    idx = np.concatenate(indices).reshape(-1)
    xyz = np.rint(v['pos'] * 1000).astype('<i4')
    uv = np.rint(v['uv'] * 16384).astype('<i4')
    a = np.concatenate((xyz, uv), axis=1)
    small = np.concatenate((v['normal'][:, :3].view('u1'), v['color'][:, :3]), axis=1)
    # Weld only identical complete vertices, in first-use order (preserving UV seams).
    if len(v) > 1000:
        keys = np.concatenate((a.view('u1'), small), axis=1).view('V26').ravel()
        _, first, remap = np.unique(keys, return_index=True, return_inverse=True)
        if len(first) < len(a):
            order = np.argsort(first)
            keep = first[order]
            a, small = a[keep], small[keep]
            idx = np.argsort(order)[remap[idx]]
    a[1:] = np.diff(a, axis=0)
    indices = idx.astype('<i4')
    indices[1:] = np.diff(indices)
    return (
        len(a),
        len(idx),
        a.view('u1').T.tobytes() + small.T.tobytes() + indices.view('u1').reshape(-1, 4).T.tobytes(),
    )


def geometry():
    stats = collections.Counter()
    used = set()
    groups = collections.defaultdict(list)
    for j in range((8192 - HALF - DZ) // 256, (8192 + HALF - DZ) // 256 + 1):
        for i in range((8192 - HALF - DX) // 256, (8192 + HALF - DX) // 256 + 1):
            tile = str(j * 64 + i)
            for v, idx, mid, kind, tag, extra, key in parts(tile):
                p = v['pos']
                inside = (abs(p[:, 0] + DX) <= HALF) & (abs(p[:, 2] + DZ) <= HALF)
                if not np.all(inside):
                    idx = idx[inside[idx].all(axis=1)]
                    if not len(idx):
                        continue
                if idx.size < len(v) * 2 or not np.all(inside):
                    subset, idx = np.unique(idx, return_inverse=True)
                    v = v[subset]
                    idx = idx.astype('<u4').reshape(-1, 3)
                # Source draw distances are grouped into a few equivalent tiers.
                distance = 0 if not tag or tag > 460 else 340 if tag > 225 else 190 if tag > 115 else 100
                if kind == 11:
                    distance = 115 if mid == 9531 else 340
                if kind == 0:
                    distance = 250
                if extra and (mid in [268, 269] or (mid == 265 and tag == 365)):
                    v = v.copy()
                    v['color'][:, :3] = np.minimum(v['color'][:, :3].astype(int) * 2, 255)
                used.add(mid)
                groups[tile, kind, distance, mid].append((v, idx))
                stats[kind] += len(idx)
    print('Triangles per layer', stats, 'materials', len(used), flush=True)
    records = []
    data = bytearray()
    names = []
    detail = {}
    sector = None

    def finish():
        name = 'models' + str(len(names))
        if sector is not None:
            detail[name] = sorted({r[0] for r in records})
        header = json.dumps(records, separators=(',', ':')).encode()
        write(name, struct.pack('<I', len(header)) + header + data)
        names.append(name)
        records.clear()
        data.clear()

    # Nearby surfaces share a pack. Groups within each tile stay independently cullable.
    for (tile, kind, distance, mid), rows in sorted(
        groups.items(), key=lambda x: (bool(x[0][2]), x[0][0], x[0][1])
    ):
        area = (int(tile) // 64, int(tile) % 64 // 2) if distance else None
        if area != sector and data:
            finish()
        sector = area
        n, count, block = pack_part(rows)
        records.append([int(tile), kind, distance, mid, n, count])
        data.extend(block)
        if len(data) > 32 * 1024**2:
            finish()
    if data:
        finish()
    for file in OUT.glob('models*.bin'):
        if file.stem not in names:
            file.unlink()
    manifest = textures(used)
    manifest.update(
        packs=names, detail=detail, triangles=sum(stats.values()), offset=[DX, -GROUND, DZ], size=HALF * 2
    )
    (OUT / 'scene.json').write_text(json.dumps(manifest, ensure_ascii=False, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('zip', type=Path)
    OUT.mkdir(exist_ok=True)
    with ZipFile(parser.parse_args().zip) as archive:
        files = set(archive.namelist())
        assert obj('version86')['seq'] == 208
        motor = raw('motor29').decode('utf-8-sig')
        material = obj('karte/material')
        mats = {**material['materials'], **obj('stand29/orte')['dorfMat']}
        mats['259'] = ['Rotbraun', [0.397, 0.062, 0.025], 1, '', 'solid', '']
        mats['9531'] = ['Ufergras', [1, 1, 1], 1, '', 'solid', '']
        paving, verges, retired = map(const, ['belag66', 'verge59', 'retired58'])
        shaders()
        terrain()
        geometry()
