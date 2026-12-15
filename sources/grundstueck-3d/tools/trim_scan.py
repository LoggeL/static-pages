#!/usr/bin/env python3
"""Schneidet die versetzte Doppelung der Nachbarmauer aus Scan und Orthofoto.

Hintergrund: In der zusammengeführten Aufnahme (14. + 21.11.2026) steht hinter der Mauer an der Grenze
213/214 (Haus Nr. 4) eine zweite, gekippte Kopie von Mauer und Fenstern: 0,6 m neben der Grenze bei
z = −10 m, 1,7 m bei z = +5 m und bis 1,4 m zu hoch. Die erste Begehung allein liegt dort auf der Linie
(Mauer bei x ≈ 5,05 … 5,35 m, die Linie bei 4,6 … 4,9 m). Die Kopie stammt aus schlecht registrierten Bildern
der zweiten Begehung; überall sonst liegen beide Aufnahmen deckungsgleich (Kreuzkorrelation je 6 × 6 m,
bester Versatz 0,0 m). Alles hinter der Mauer, das in diesem Streifen liegt, wird deshalb entfernt.

Zwei Schritte, beide mit demselben Schnitt (CUT_KNOTS, Weltkoordinaten in m):

  1. Scan:  python3 tools/trim_scan.py ply  garden.ply garden-getrimmt.ply --scene public/scene/scene.json
     PLY aus der zusammengeführten Quelle (npx @playcanvas/splat-transform@3.12.0 garden.sog garden.ply),
     danach die neue Quelle schreiben und die Stufen bauen:
       npx -y @playcanvas/splat-transform@3.12.0 -w garden-getrimmt.ply -m --sog-version 2 public/scene/garden.sog
       python3 tools/build_splat_tiers.py --scene public/scene/scene.json --scene-dir public/scene \\
         --work-dir <ordner> --new-source
  2. Karte: python3 tools/trim_scan.py ortho --scene public/scene/scene.json --scene-dir public/scene
     Setzt die Pixel im Schnitt in allen Kacheln auf „keine Daten“ (transparent), baut die Pyramide wie
     build_map.py neu und trägt Version, Größe und Kachelliste in scene.json ein.
"""
import argparse
import hashlib
import io
import json
import math
import sys
from pathlib import Path

import numpy as np

# (z, x): alles mit z in [erste, letzte] und x > Linie ist Doppelung. Zwischen den Stützstellen linear.
CUT_KNOTS = [(-11.5, 5.5), (-4.0, 5.5), (-1.0, 5.85), (6.4, 5.95)]
Z_MIN, Z_MAX = CUT_KNOTS[0][0], CUT_KNOTS[-1][0]


def die(msg):
    print(f'FEHLER: {msg}', file=sys.stderr)
    sys.exit(1)


def in_cut(x, z):
    """x, z: Arrays in Weltmetern → Maske der zu entfernenden Punkte."""
    zs, xs = zip(*CUT_KNOTS)
    return (z >= Z_MIN) & (z <= Z_MAX) & (x > np.interp(z, zs, xs))


def quat_matrix(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ])


def cmd_ply(a):
    cfg = json.loads(Path(a.scene).read_text(encoding='utf-8'))
    tf = cfg['transform']
    raw = Path(a.inp).read_bytes()
    marker = b'end_header\n'
    cut = raw.index(marker) + len(marker)
    header = raw[:cut].decode('ascii')
    lines = header.splitlines()
    n = int(next(l for l in lines if l.startswith('element vertex')).split()[2])
    names = [l.split()[2] for l in lines if l.startswith('property')]
    if 'binary_little_endian' not in header or any(l.split()[1] != 'float' for l in lines if l.startswith('property')):
        die('nur binäres Little-Endian-PLY mit float-Feldern (Ausgabe von splat-transform)')
    data = np.frombuffer(raw, dtype=np.dtype([(k, '<f4') for k in names]), count=n, offset=cut)
    local = np.stack([data['x'], data['y'], data['z']], 1).astype(np.float64)
    world = (local @ quat_matrix(tf['quaternion']).T) * tf['scale'] + np.array(tf['position'])
    drop = in_cut(world[:, 0], world[:, 2])
    keep = data[~drop]
    out = header.replace(f'element vertex {n}', f'element vertex {len(keep)}')
    Path(a.out).write_bytes(out.encode('ascii') + keep.tobytes())
    print(f'{drop.sum():,d} von {n:,d} Splats entfernt, {len(keep):,d} bleiben → {a.out}')


def cmd_ortho(a):
    from PIL import Image
    scene = Path(a.scene)
    cfg = json.loads(scene.read_text(encoding='utf-8'))
    im = cfg['map']['image']
    res, tile, overlap = im['res'], im['tile'], im['overlap']
    bx, _, bz, _ = im['bounds']
    W, H = im['size']
    mdir = Path(a.scene_dir) / im['dir']
    L0 = im['levels'][0]
    if L0['f'] != 1:
        die('erste Stufe ist nicht f=1')
    full = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for tx, ty in L0['tiles']:
        full.alpha_composite(Image.open(mdir / f't1_{tx}_{ty}.webp').convert('RGBA'), (tx * tile, ty * tile))
    arr = np.array(full)
    xs = bx + (np.arange(W) + 0.5) * res
    zs = bz + (np.arange(H) + 0.5) * res
    mask = in_cut(xs[None, :], zs[:, None])
    n = int((mask & (arr[:, :, 3] > 0)).sum())
    arr[mask] = 0
    print(f'{n:,d} Orthofoto-Pixel ({n * res * res:.1f} m²) auf „keine Daten“ gesetzt')
    rgba = Image.fromarray(arr, 'RGBA')

    for p in sorted(mdir.glob('t*_*_*.webp')):
        p.unlink()
    levels, h, total = [], hashlib.sha256(), 0
    f = 1
    while True:
        Wf, Hf = math.ceil(W / f), math.ceil(H / f)
        if f == 1:
            lv = rgba
        else:
            pad = Image.new('RGBA', (Wf * f, Hf * f), (0, 0, 0, 0))
            pad.paste(rgba, (0, 0))
            lv = pad.convert('RGBa').resize((Wf, Hf), Image.LANCZOS).convert('RGBA')
        A = np.array(lv)[:, :, 3]
        tiles = []
        for ty in range(math.ceil(Hf / tile)):
            for tx in range(math.ceil(Wf / tile)):
                xa, ya = tx * tile, ty * tile
                xb, yb = min(Wf, (tx + 1) * tile + overlap), min(Hf, (ty + 1) * tile + overlap)
                if not A[ya:yb, xa:xb].any():
                    continue
                buf = io.BytesIO()
                lv.crop((xa, ya, xb, yb)).save(buf, 'WEBP', quality=a.quality, method=6)
                data = buf.getvalue()
                (mdir / f't{f}_{tx}_{ty}.webp').write_bytes(data)
                h.update(f't{f}_{tx}_{ty}'.encode())
                h.update(data)
                total += len(data)
                tiles.append([tx, ty])
        if not tiles:
            die(f'Stufe f={f}: keine einzige gedeckte Kachel')
        levels.append({'f': f, 'size': [Wf, Hf], 'tiles': tiles})
        if Wf <= tile and Hf <= tile:
            break
        f *= 2
    if [(l['f'], l['size']) for l in levels] != [(l['f'], l['size']) for l in im['levels']]:
        die('Stufen oder Größen weichen von scene.json ab')
    im['levels'] = levels
    im['version'] = h.hexdigest()[:12]
    im['bytes'] = total
    scene.write_text(json.dumps(cfg, indent=1, ensure_ascii=False) + '\n', encoding='utf-8')
    print(f'{sum(len(l["tiles"]) for l in levels)} Kacheln, {total / 1024:.0f} KiB, Version {im["version"]} → {scene}')


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest='cmd', required=True)
    p = sub.add_parser('ply')
    p.add_argument('inp')
    p.add_argument('out')
    p.add_argument('--scene', required=True)
    p.set_defaults(fn=cmd_ply)
    p = sub.add_parser('ortho')
    p.add_argument('--scene', required=True)
    p.add_argument('--scene-dir', required=True)
    p.add_argument('--quality', type=int, default=75)
    p.set_defaults(fn=cmd_ortho)
    a = ap.parse_args()
    a.fn(a)


if __name__ == '__main__':
    main()
