"""Schneidet die generierten Bögen (Graffiti, Flecken, Papier, Bilder) und packt einen RGBA-Decal-Atlas.

Ergebnis: tex/decal_atlas_col.webp und tex/decals.json {name: [u0, v0, u1, v1, aspect]} (Blender-UV, v unten).
"""
import json
import os

import numpy as np
from PIL import Image, ImageFilter

from common import RAW, TEX
from imglib import dilate_color, fbm, key_white, load, lum, smooth

G = os.path.join(RAW, 'gen')
A = 2048
PAD = 6


def bbox_trim(rgba, thr=0.06):
    m = rgba[..., 3] > thr
    if not m.any():
        return rgba
    ys = np.where(m.any(1))[0]
    xs = np.where(m.any(0))[0]
    return rgba[ys[0]:ys[-1] + 1, xs[0]:xs[-1] + 1]


def keep_largest(rgba):
    """Nur das größte zusammenhängende Stück behalten (entfernt Streifen aus Nachbarzellen)."""
    h, w = rgba.shape[:2]
    sm = Image.fromarray((rgba[..., 3] * 255).astype(np.uint8)).resize((w // 3, h // 3), Image.NEAREST)
    m = np.asarray(sm) > 80
    seen = np.zeros(m.shape, np.int32)
    best, bn, lab = 0, 0, 0
    for y0, x0 in zip(*np.where(m)):
        if seen[y0, x0]:
            continue
        lab += 1
        stack = [(y0, x0)]
        seen[y0, x0] = lab
        n = 0
        while stack:
            y, x = stack.pop()
            n += 1
            for yy, xx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                if 0 <= yy < m.shape[0] and 0 <= xx < m.shape[1] and m[yy, xx] and not seen[yy, xx]:
                    seen[yy, xx] = lab
                    stack.append((yy, xx))
        if n > bn:
            best, bn = lab, n
    keep = Image.fromarray(((seen == best) * 255).astype(np.uint8)).resize((w, h), Image.BILINEAR)
    k = np.asarray(keep.filter(ImageFilter.MaxFilter(7)), np.float32) / 255
    out = rgba.copy()
    out[..., 3] *= k
    return out


def cells(img, cols, rows):
    h, w = img.shape[:2]
    return [img[j * h // rows:(j + 1) * h // rows, i * w // cols:(i + 1) * w // cols]
            for j in range(rows) for i in range(cols)]


def largest_content(rgba):
    """Reste von Nachbarzellen am Rand abschneiden: Zeilen/Spalten-Lücken suchen."""
    return bbox_trim(rgba)


def resize(rgba, w, h):
    im = Image.fromarray((np.clip(rgba, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    # vormultipliziert skalieren
    a = np.asarray(im, np.float32) / 255
    pm = np.dstack([a[..., :3] * a[..., 3:4], a[..., 3]])
    im = Image.fromarray((pm * 255 + 0.5).astype(np.uint8), 'RGBA').resize((w, h), Image.LANCZOS)
    b = np.asarray(im, np.float32) / 255
    c = np.where(b[..., 3:4] > 0.004, b[..., :3] / np.maximum(b[..., 3:4], 0.004), 0)
    return np.dstack([np.clip(c, 0, 1), b[..., 3]]).astype(np.float32)


items = []   # (name, rgba, target_longest_px)


def add(name, rgba, longest):
    items.append((name, rgba, longest))


def main():
    img = load(os.path.join(G, 'graffiti_black.png'))
    for i, c in enumerate(cells(img, 3, 4)):
        k = key_white(c, 0.85, 0.06)
        k[..., :3] *= 0.35
        k[..., 3] *= 0.93
        add(f'tag{i}', bbox_trim(k), 330)
    img = load(os.path.join(G, 'graffiti_paint.png'))
    names = ['red_x', 'arrow', 'noexit', 'getout', 'tally', 'null']
    for n, c in zip(names, cells(img, 2, 3)):
        k = key_white(c, 0.9, 0.05)
        if n in ('red_x', 'noexit', 'tally'):
            k[..., :3] *= np.array([0.78, 0.55, 0.55], np.float32)
        else:
            k[..., :3] *= 0.4
        k[..., 3] *= 0.92
        add('paint_' + n, bbox_trim(k), 400)
    img = load(os.path.join(G, 'stains.png'))
    for i, c in enumerate(cells(img, 3, 3)):
        k = key_white(c, 1.0, 0.025)
        k[..., :3] *= 0.8
        k[..., 3] *= 0.8
        add(f'stain{i}', bbox_trim(k, 0.02), 256)
    img = load(os.path.join(G, 'streaks.png'))
    for i, c in enumerate(cells(img, 6, 1)):
        k = key_white(c, 1.0, 0.03)
        k[..., :3] *= 0.75
        k[..., 3] *= 0.85
        add(f'streak{i}', bbox_trim(k, 0.03), 512)
    # Papiere auf Schwarz
    img = load(os.path.join(G, 'papers.png'))
    for i, c in enumerate(cells(img, 3, 3)):
        L = lum(c)
        m = Image.fromarray(((L > 0.07) * 255).astype(np.uint8))
        m = m.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.MinFilter(9)).filter(ImageFilter.GaussianBlur(0.8))
        a = np.asarray(m, np.float32) / 255
        k = np.dstack([c * 0.92, a])
        add(f'paper{i}', bbox_trim(keep_largest(k), 0.5), 200)
    img = load(os.path.join(G, 'paintings.png'))
    for i, c in enumerate(cells(img, 2, 2)):
        h, w = c.shape[:2]
        c = c[6:h - 6, 6:w - 6] * 0.9
        add(f'painting{i}', np.dstack([c, np.ones(c.shape[:2])]).astype(np.float32), 256)
    img = load(os.path.join(G, 'map.png'))
    add('map', np.dstack([img * 0.85, np.ones(img.shape[:2])]).astype(np.float32), 440)

    # Kritzelwände: viele einzelne Tags nebeneinander (wie von Dutzenden Besuchern), kaum übereinander
    import random
    rr = random.Random(8)
    tags = [rgba for n, rgba, _ in items if n.startswith('tag')]
    for k in range(3):
        W_, H_ = 640, 460
        sheet = np.zeros((H_, W_, 4), np.float32)
        placed = 0
        for _ in range(500):
            if placed >= 17:
                break
            t = tags[rr.randrange(len(tags))]
            h, w = t.shape[:2]
            tw = rr.randint(75, 190)
            im = Image.fromarray((np.clip(t, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((tw, max(10, int(tw * h / w))), Image.LANCZOS)
            im = im.rotate(rr.uniform(-14, 14), expand=True, resample=Image.BICUBIC)
            a = np.asarray(im, np.float32) / 255
            hh, ww = a.shape[:2]
            if ww >= W_ or hh >= H_:
                continue
            # zur Mitte hin dichter, zum Rand hin auslaufend
            x = int((W_ - ww) * min(1, max(0, rr.gauss(0.5, 0.33))))
            y = int((H_ - hh) * min(1, max(0, rr.gauss(0.5, 0.3))))
            reg = sheet[y:y + hh, x:x + ww]
            mine = a[..., 3] > 0.2
            if (mine & (reg[..., 3] > 0.15)).sum() > mine.sum() * 0.1:
                continue
            al = a[..., 3:4] * rr.uniform(0.5, 0.95)
            na = al + reg[..., 3:4] * (1 - al)
            reg[..., :3] = np.where(na > 1e-4, (a[..., :3] * al + reg[..., :3] * reg[..., 3:4] * (1 - al)) / np.maximum(na, 1e-4), 0)
            reg[..., 3:4] = na
            placed += 1
        add(f'scrawl{k}', sheet, 620)

    # packen (Regale nach Höhe)
    prepared = []
    for name, rgba, longest in items:
        h, w = rgba.shape[:2]
        s = longest / max(h, w)
        prepared.append((name, resize(rgba, max(8, int(w * s)), max(8, int(h * s)))))
    scale = 1.0
    while True:
        rects = {}
        x = y = rowh = 0
        ok = True
        order = sorted(prepared, key=lambda it: -it[1].shape[0])
        # first-fit über mehrere Regale
        shelves = []  # [y, h, x]
        for name, rgba in order:
            h, w = int(rgba.shape[0] * scale), int(rgba.shape[1] * scale)
            placed = False
            for sh in shelves:
                if h <= sh[1] and sh[2] + w + 2 * PAD <= A:
                    rects[name] = (sh[2] + PAD, sh[0] + PAD, w, h)
                    sh[2] += w + 2 * PAD
                    placed = True
                    break
            if not placed:
                yy = shelves[-1][0] + shelves[-1][1] + 2 * PAD if shelves else 0
                if yy + h + 2 * PAD > A:
                    ok = False
                    break
                shelves.append([yy, h, w + 2 * PAD])
                rects[name] = (PAD, yy + PAD, w, h)
        if ok:
            break
        scale *= 0.96
    print('decal atlas scale', round(scale, 3), len(rects))
    atlas = np.zeros((A, A, 4), np.float32)
    for name, rgba in prepared:
        x, y, w, h = rects[name]
        atlas[y:y + h, x:x + w] = resize(rgba, w, h) if (w, h) != (rgba.shape[1], rgba.shape[0]) else rgba
    atlas = dilate_color(atlas, 8)
    im = Image.fromarray((np.clip(atlas, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    im.save(os.path.join(TEX, 'decal_atlas_col.webp'), quality=86, alpha_quality=88, method=6, exact=True)
    out = {}
    for name, (x, y, w, h) in rects.items():
        out[name] = [x / A, 1 - (y + h) / A, (x + w) / A, 1 - y / A, w / h]
    json.dump(out, open(os.path.join(TEX, 'decals.json'), 'w'), indent=1)
    mj = os.path.join(TEX, 'materials.json')
    m = json.load(open(mj))
    m['decals'] = {'tile': [1, 1], 'surface': 'plaster', 'rough': 0.8, 'metal': 0, 'alpha': 'BLEND',
                   'col': 'decal_atlas_col.webp', 'avg': [0.1, 0.1, 0.1]}
    json.dump(m, open(mj, 'w'), indent=1)


if __name__ == '__main__':
    main()
