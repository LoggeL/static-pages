"""Check the packed web export without WebGL. Run after npm run build."""
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import struct
import sys


class Packs(HTMLParser):
    def __init__(self):
        super().__init__()
        self.files = {}

    def handle_starttag(self, tag, attrs):
        info = dict(attrs)
        if tag == 'meta' and 'data-model-pack' in info:
            self.files[info['data-model-pack']] = info['content']


def read_pack(path):
    data = path.read_bytes()
    assert path.stem.endswith(sha256(data).hexdigest()[:12]), path
    start = 4 + struct.unpack_from('<I', data)[0]
    index = json.loads(data[4:start])
    end = start
    for key, (offset, size) in index.items():
        assert size > 0 and start + offset == end, (path, key, size, offset)
        end += size
        yield key, memoryview(data)[start+offset:end]
    assert end == len(data), path


def verify(root):
    manifest = Packs()
    manifest.feed((root / 'index.html').read_text(encoding='utf-8'))
    assert set(manifest.files) == {'world', 'village', 'tractor', 'textures', 'detail', 'fine', 'ultra'}
    packs = {name: dict(read_pack(root / file)) for name, file in manifest.files.items()}
    for key in ('detail', 'fine', 'ultra'):
        assert packs[key].keys() <= packs['textures'].keys(), key
    found = set()
    for name in ('world', 'village', 'tractor'):
        for path, model in packs[name].items():
            assert path not in found, path
            found.add(path)
            magic, version, length, size, kind = struct.unpack_from('<4sIII4s', model)
            assert (magic, version, length, kind) == (b'glTF', 2, len(model), b'JSON'), path
            doc = json.loads(bytes(model[20:20+size]))
            for image in doc.get('images', []):
                prefix, key = image['uri'].split('/')
                assert prefix == 'shared' and key in packs['textures'], (path, image)
            for view in doc.get('bufferViews', []):
                compressed = view.get('extensions', {}).get('EXT_meshopt_compression')
                for part in (view, compressed):
                    if part and part.get('buffer', 0) == 0:
                        assert part.get('byteOffset', 0) + part['byteLength'] <= length - size - 28, path
    project = Path(__file__).resolve().parent.parent
    models = project / 'public/assets/models'
    if not models.exists():
        models = project / 'originals/assets/models'
    raw = {path.relative_to(models).as_posix() for path in models.rglob('*.glb')}
    assert found == raw, found ^ raw
    shipped = list((root / 'assets/models').rglob('*.glb'))
    assert not shipped, f'originals must not ship next to the packs: {shipped[:3]}'
    print(f'{len(found)} models, {len(packs["textures"])} shared images and {len(packs)} packs verified.')


if __name__ == '__main__':
    verify(Path(sys.argv[1] if len(sys.argv) > 1 else 'dist'))
