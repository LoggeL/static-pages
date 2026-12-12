"""Build the small first-view maps from an existing Kindenheim export.

Usage: python3 scripts/prepare_terrain.py dist
The original imagery, manifests and attribution stay in the export. The large
maps remain available to the high-quality renderer after the first frame.
"""

import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter


def bake_occlusion(root: Path, target: Path) -> None:
    """R = contact occlusion, G = half-metre elevation steps under and around it."""

    def data(name: str):
        return json.loads((root / name).read_text(encoding='utf-8'))

    meta = data('data/meta.json')
    side = int(meta['mapSizeM'])
    grid = int(meta['gridSize'])
    size = (side, side)
    # Height samples sit on grid vertices. Map the first and last *centres* to
    # the edge of the height field so UVs agree with getTerrainHeight.
    raw = (root / 'data/terrain/heightmap.bin').read_bytes()
    heights = Image.frombytes('F', (grid, grid), raw, 'raw', 'F;32F')
    lo, hi = heights.getextrema()
    if lo < 0 or hi > 127.5:
        raise ValueError('Ground heights no longer fit the occlusion texture')
    heights = heights.resize(size, Image.Resampling.BILINEAR, box=(0.5, 0.5, grid - 0.5, grid - 0.5))
    heights = heights.point(lambda value: value * 2 + 0.5).convert('L')

    # Use the same walls and open courtyards as the game collision geometry.
    landmarks = data('assets/models/landmarks/manifest.json')['landmarks']
    colliders = data('assets/models/landmarks/colliders.json')
    replaced = {
        osm_id for lm in landmarks if colliders[lm['key']]['replaceFootprint'] for osm_id in lm['osmIds']
    }
    buildings = data('data/osm/kindenheim_scene.json')['buildings']
    footprints = [b['footprint'] for b in buildings if b['id'] not in replaced]
    footprints.extend(polygon for entry in colliders.values() for polygon in entry['solids'])

    # Supersample narrow walls, then soften the contact strip and the wider
    # ambient shadow independently. Fade deep interiors to avoid solid patches.
    scale = 3
    walls = Image.new('L', (side * scale, side * scale))
    draw = ImageDraw.Draw(walls)
    for polygon in footprints:
        draw.polygon([((x + side / 2) * scale, (z + side / 2) * scale) for x, z in polygon], fill=255)
    del draw
    walls = walls.resize(size, Image.Resampling.BOX)
    narrow = walls.filter(ImageFilter.GaussianBlur(0.75))
    broad = walls.filter(ImageFilter.GaussianBlur(3.35))
    contact = Image.blend(narrow, broad, 0.32).point(lambda p: min(212, p * 1.10))
    contact = ImageChops.subtract(contact, broad.point(lambda p: (max(0, p - 160) / 95) ** 2 * 108))

    # Overlapping trees should never accumulate into dense black pools.
    canopy = Image.new('L', (side * 2, side * 2))
    draw = ImageDraw.Draw(canopy)
    for tree in sorted(data('data/osm/vegetation_layout.json')['trees'], key=lambda t: t['conf']):
        cx, cz = tree['x'] * 2 + side, tree['z'] * 2 + side
        radius = min(9, 1.55 * tree['crownRadiusM'])
        draw.ellipse((cx - radius, cz - radius, cx + radius, cz + radius), fill=round(34 + tree['conf'] * 42))
    canopy = canopy.resize(size, Image.Resampling.BOX).filter(ImageFilter.GaussianBlur(1.25))
    contact = ImageChops.lighter(contact, canopy)

    # Quantize only the soft occlusion term. A one-texel height halo around
    # nonzero samples keeps bilinear filtering valid even at the last edge.
    contact = contact.point(lambda p: round(p / 12) * 12)
    halo = contact.point(lambda p: 255 if p else 0).filter(ImageFilter.MaxFilter(3))
    packed = Image.merge('RGB', (contact, ImageChops.multiply(heights, halo), Image.new('L', size)))
    packed.save(target, lossless=True)


def prepare(root: Path) -> None:
    src = root / 'data/terrain'
    ground = root / 'assets/textures/ground'
    dst = root / 'assets/terrain-fast'
    dst.mkdir(parents=True, exist_ok=True)
    bake_occlusion(root, dst / 'occlusion.webp')

    def resized(path: Path, side: int) -> Image.Image:
        with Image.open(path) as image:
            if image.width != image.height or image.width < side:
                raise ValueError(f'Unexpected dimensions {image.size} in {path}')
            return image.convert('RGB').resize((side, side), Image.Resampling.LANCZOS)

    resized(src / 'ortho/base.webp', 2048).save(dst / 'base.webp', quality=70)
    for name in ('inner.webp', 'outer.webp'):
        resized(src / 'far' / name, 1024).save(dst / name, quality=70)
    # Slope and roughness channels are independent data, avoid chroma subsampling.
    resized(src / 'relief.jpg', 1024).save(dst / 'relief.jpg', quality=85, subsampling=0, optimize=True)

    # These bytes drive BOTH vegetation placement and the ground shader.
    with Image.open(src / 'ground_splat.png') as splat:
        target = dst / 'ground_splat.webp'
        splat.save(target, lossless=True, exact=True)
        with Image.open(target) as packed:
            if packed.mode != splat.mode or ImageChops.difference(splat, packed).getbbox():
                raise ValueError(f'Ground mask changed during conversion to {target}')

    # Two atlas downloads replace sixteen small files. The shader still uses
    # independent array layers with individual mipmaps and seamless wrapping.
    layers = json.loads((ground / 'ground.json').read_text(encoding='utf-8'))['layers']
    if len(layers) != 8:
        raise ValueError('Expected eight layers in the shared ground library')
    for key in ('albedo', 'normalRoughness'):
        atlas = Image.new('RGB', (2048, 1024))
        for index, layer in enumerate(layers):
            atlas.paste(resized(ground / layer[key], 512), (index % 4 * 512, index // 4 * 512))
        if key == 'albedo':
            atlas.save(dst / 'ground.webp', quality=78)
        else:
            atlas.save(dst / 'ground-nr.jpg', quality=77, subsampling=0, optimize=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('export', type=Path)
    prepare(parser.parse_args().export)
