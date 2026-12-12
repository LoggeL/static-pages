"""Build cacheable GLB and shared image packs from the original production models.

Each pack is u32le JSON length + JSON {path:[offset,length]} + concatenated files.
Offsets are relative to the payload. Keep the original Draco/Meshopt streams intact.
"""
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import struct
import sys

from PIL import Image


def json_bytes(value):
    return json.dumps(value, separators=(',', ':'), ensure_ascii=False).encode()


def write_pack(folder, label, entries):
    index, body = {}, bytearray()
    for path, data in sorted(entries.items()):
        index[path] = [len(body), len(data)]
        body.extend(data)
    header = json_bytes(index)
    pack = struct.pack('<I', len(header)) + header + body
    name = f'{label}-{sha256(pack).hexdigest()[:12]}.bin'
    (folder / name).write_bytes(pack)
    return name


def image_versions(item):
    key, (name, data) = item
    image = Image.open(BytesIO(data))
    alpha = 'A' in image.getbands() or 'transparency' in image.info
    normal = '_normal' in name
    scalar = '_orm' in name
    # Match the in-game area budgets. Keep foliage silhouettes and lettering crisp.
    small = 256 if scalar else 1024 if alpha or 'details' in name or 'ortsschild' in name else 512
    large = 512 if scalar else 1024 if normal or 'emissive' in name else 2048

    def dimensions(cap):
        w, h = image.size
        while w * h > cap * cap * 1.5 and min(w, h) >= 64:
            w, h = w // 2, h // 2
        return w, h

    def encode(size):
        if size == image.size and (image.format == 'WEBP' or len(data) < 40000 or alpha):
            return data
        im = image.convert('RGBA' if alpha else 'RGB')
        if size != im.size:
            # Transparent pixels around vegetation carry colour bleed. Resize RGB
            # and alpha independently so premultiplication does not erase it.
            im = Image.merge(im.mode, [channel.resize(size, Image.Resampling.LANCZOS) for channel in im.split()])
        out = BytesIO()
        im.save(out, 'WEBP', quality=86 if normal or scalar else 82, method=5, exact=True)
        return out.getvalue() if size != image.size or out.tell() < len(data) else data

    start, detail = dimensions(small), dimensions(large)
    tier = 'fine' if detail[0] * detail[1] > 1024 ** 2 * 1.5 else 'detail'
    # Ultra retains the original normal-map resolution and a 1K ORM budget.
    ultra = dimensions(1024) if scalar or 'emissive' in name else image.size
    return key, encode(start), tier, encode(detail) if start != detail else None, encode(ultra) if ultra != detail else None


def extract_model(path, images):
    glb = path.read_bytes()
    magic, version, length, n, chunk = struct.unpack_from('<4sIII4s', glb)
    if (magic, version, length, chunk) != (b'glTF', 2, len(glb), b'JSON'):
        raise ValueError(f'Invalid glTF 2.0 data in {path}')
    doc = json.loads(glb[20:20+n])
    if not doc.get('images'):
        return glb
    binary = memoryview(glb)[28+n:]
    image_views = set()
    for image in doc['images']:
        if 'uri' in image:
            data = (path.parent / image['uri']).read_bytes()
        else:
            index = image.pop('bufferView')
            image_views.add(index)
            view = doc['bufferViews'][index]
            offset = view.get('byteOffset', 0)
            data = bytes(binary[offset:offset+view['byteLength']])
        key = sha256(data).hexdigest()[:24]
        images.setdefault(key, (image['name'], data))
        image.pop('mimeType', None)
        image['uri'] = 'shared/' + key

    # Keep view indices stable (including references inside extensions). The
    # removed image views become unused aliases of the first four bytes.
    body = bytearray()

    def move(view):
        if view.get('buffer', 0) != 0:
            return
        offset, size = view.get('byteOffset', 0), view['byteLength']
        if offset + size > len(binary):
            raise ValueError(f'Truncated buffer in {path}')
        view['byteOffset'] = len(body)
        body.extend(binary[offset:offset+size])
        body.extend(bytes(-len(body) % 4))

    for i, view in enumerate(doc['bufferViews']):
        if i in image_views:
            doc['bufferViews'][i] = {'buffer': 0, 'byteLength': 4}
        else:
            move(view)
            compressed = view.get('extensions', {}).get('EXT_meshopt_compression')
            if compressed:
                move(compressed)
    doc['buffers'][0]['byteLength'] = len(body)
    desc = json_bytes(doc)
    desc += b' ' * (-len(desc) % 4)
    header = struct.pack('<4sIII4s', magic, version, 28 + len(desc) + len(body), len(desc), chunk)
    return header + desc + struct.pack('<I4s', len(body), b'BIN\0') + body


def build(root):
    folder = root / 'assets' / 'launch'
    models = root / 'assets' / 'models'
    folder.mkdir(parents=True, exist_ok=True)
    packs = {k: {} for k in ('world', 'village', 'tractor', 'textures', 'detail', 'fine', 'ultra')}
    images = {}
    for path in sorted(models.rglob('*.glb')):
        rel = path.relative_to(models).as_posix()
        group = 'village' if rel.startswith('village/village_') else 'tractor' if rel.startswith('tractor/') else 'world'
        packs[group][rel] = extract_model(path, images)
    with ThreadPoolExecutor(max_workers=6) as pool:
        for key, base, tier, upgrade, ultra in pool.map(image_versions, images.items()):
            packs['textures'][key] = base
            if upgrade:
                packs[tier][key] = upgrade
            if ultra:
                packs['ultra'][key] = ultra
    files = {k: write_pack(folder, k, v) for k, v in packs.items() if v}
    print(json.dumps(files))


if __name__ == '__main__':
    build(Path(sys.argv[1]))
