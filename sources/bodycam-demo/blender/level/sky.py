"""sky_day.webp / sky_night.webp (Equirect 2048x1024) mit kahlen Baumsilhouetten; schreibt work/level/sky.json.

blender --background --factory-startup --python sky.py
"""
import json
import math
import os
import random
import sys

sys.dont_write_bytecode = True    # Blenders Python soll kein __pycache__ ins Repo legen
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
import numpy as np

import gameplay
from common import OUT, RAW, WORK

HDRIS = dict(day='overcast_soil_puresky', night='kloppenheim_07_puresky')
W, H = 4096, 2048


def load_hdr(name):
    img = bpy.data.images.load(os.path.join(RAW, 'hdris', name, name + '_2k.hdr'))
    w, h = img.size
    px = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(px)
    bpy.data.images.remove(img)
    return px.reshape(h, w, 4)[..., :3].copy()   # Zeile 0 = unten


def lum(c):
    return c[..., 0] * 0.2126 + c[..., 1] * 0.7152 + c[..., 2] * 0.0722


def srgb(v):
    v = np.clip(v, 0, 1)
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)


def stamp(mask, x, y, r, a=1.0):
    r = max(r, 0.5)
    x0, x1 = int(x - r - 1), int(x + r + 2)
    y0, y1 = max(0, int(y - r - 1)), min(H, int(y + r + 2))
    if y1 <= y0 or x1 <= x0:
        return
    xs = np.arange(x0, x1)
    yy = np.arange(y0, y1)
    d = np.sqrt((xs[None, :] - x) ** 2 + (yy[:, None] - y) ** 2)
    c = np.clip(r + 0.5 - d, 0, 1) * a
    cols = xs % W
    sub = mask[y0:y1][:, cols]
    mask[np.ix_(yy, cols)] = np.maximum(sub, c)


def branch(mask, r, x, y, ang, length, width, depth):
    steps = max(2, int(length / max(width * 0.7, 1.0)))
    a = ang
    for i in range(steps):
        a += r.uniform(-0.12, 0.12)
        x += math.sin(a) * length / steps
        y += math.cos(a) * length / steps
        stamp(mask, x, y, width * (1 - 0.45 * i / steps) * 0.5)
        if depth < 4 and r.random() < 1.6 / steps and i > steps * 0.2:
            branch(mask, r, x, y, a + r.choice((-1, 1)) * r.uniform(0.45, 1.1), length * r.uniform(0.35, 0.65),
                   width * 0.5, depth + 1)
    if depth < 4:
        for s in (-1, 1):
            branch(mask, r, x, y, a + s * r.uniform(0.2, 0.7), length * r.uniform(0.4, 0.6), width * 0.45, depth + 1)


def silhouettes():
    r = random.Random(12)
    mask = np.zeros((H, W), np.float32)
    horizon = H / 2
    deg = H / 180.0
    # geschlossene ferne Waldkante
    xs = np.arange(W)
    top = np.zeros(W)
    for k, (n, amp) in enumerate(((13, 0.9), (41, 0.6), (130, 0.45), (420, 0.3), (1100, 0.2))):
        pts = np.array([r.random() for _ in range(n)] + [0])
        pts[-1] = pts[0]
        top += np.interp(xs / W * n, np.arange(n + 1), pts) * amp
    top = horizon + (0.4 + top * 1.25) * deg
    yy = np.arange(H)[:, None]
    mask = np.clip(top[None, :] - yy + 0.5, 0, 1).astype(np.float32)
    for _ in range(520):   # Wipfel der Waldkante
        x = r.random() * W
        base = horizon + r.uniform(0, 0.6) * deg
        branch(mask, r, x, base, r.uniform(-0.2, 0.2), r.uniform(1.0, 2.2) * deg, r.uniform(1.5, 3.0), 2)
    for _ in range(46):    # einzelne hohe Bäume davor
        x = r.random() * W
        h = r.uniform(4.0, 11.0) * deg
        branch(mask, r, x, horizon - 6, r.uniform(-0.12, 0.12), h * 0.5, h * 0.055, 0)
    return mask


def main():
    out = {}
    sil = silhouettes()
    for mood, name in HDRIS.items():
        a = load_hdr(name)
        h, w = a.shape[:2]
        el = (np.arange(h) + 0.5) / h * math.pi - math.pi / 2
        L_ = lum(a)
        up = el > 0.02
        wsum = (np.sin(el[up]) * np.cos(el[up]))[:, None]
        cosmean = float((L_[up] * wsum).sum() / (wsum.sum() * w))
        med = float(np.median(L_[up]))
        info = dict(hdri=name, cosmean=cosmean)
        if mood == 'day':
            info['strength'] = 1.15 / cosmean
            info['tint'] = [1.0, 0.99, 0.97]
        else:
            info['strength'] = 0.020 / cosmean
            info['tint'] = [0.50, 0.66, 1.0]
        # hellste Himmelsregion
        k = 16
        small = L_[:h // k * k, :w // k * k].reshape(h // k, k, w // k, k).mean((1, 3))
        small[:h // k // 2 + 3] = 0
        iy, ix = np.unravel_index(np.argmax(small), small.shape)
        u, v = (ix + 0.5) * k / w, (iy + 0.5) * k / h
        az, e = (0.5 - u) * 2 * math.pi, (v - 0.5) * math.pi
        b = (math.cos(e) * math.cos(az), math.cos(e) * math.sin(az), math.sin(e))
        info['brightest'] = [round(b[0], 3), round(b[2], 3), round(-b[1], 3)]
        out[mood] = info
        print(mood, info, 'median', med)

        # LDR-Bild
        c = np.repeat(np.repeat(a, H // h, 0), W // w, 1)
        if mood == 'day':
            x = c * (0.50 / med)   # Engine zeigt den Tageshimmel mit Intensität 2,4
            x = x / np.power(1 + np.power(x / 1.15, 3), 1 / 3)
            x *= np.array([0.99, 0.995, 1.0], np.float32)
        else:
            g = lum(c)[..., None] / med
            x = np.power(g, 1.7) * np.array([0.020, 0.030, 0.052], np.float32)
        elev = ((np.arange(H) + 0.5) / H - 0.5)[:, None] * 180.0
        if mood == 'night':
            d = np.array(gameplay.SUN['night']['dir'], float)
            d /= np.linalg.norm(d)
            uu = math.atan2(d[2], d[0]) / (2 * math.pi) + 0.5
            vv = math.asin(d[1]) / math.pi + 0.5
            azg = ((np.arange(W) + 0.5) / W - uu + 0.5) % 1.0 - 0.5
            dx = azg[None, :] * 360 * math.cos(math.radians((vv - 0.5) * 180))
            dy = elev - (vv - 0.5) * 180
            dist = np.sqrt(dx ** 2 + dy ** 2)
            cloud = np.clip(lum(c) / med, 0.3, 2.0)
            glow = (np.exp(-(dist / 14.0) ** 2) * 0.09 + np.exp(-(dist / 3.0) ** 2) * 0.28) * (0.4 + 0.6 * cloud)
            x = x + glow[..., None] * np.array([0.55, 0.68, 0.95], np.float32)
            moon = np.clip((0.55 - dist) * 12, 0, 1)
            x = x * (1 - moon[..., None]) + moon[..., None] * np.array([0.82, 0.87, 0.95], np.float32) * (
                0.8 + 0.2 * np.clip(lum(c) / med, 0, 1.2))[..., None]
        x = x.astype(np.float32)
        # Horizontdunst, Bäume, Boden
        haze = np.clip(1 - np.abs(elev) / 12.0, 0, 1)[..., None] * 0.35
        hcol = np.array([0.55, 0.56, 0.55] if mood == 'day' else [0.022, 0.030, 0.048], np.float32)
        x = x * (1 - haze) + hcol * haze
        tcol = np.array([0.052, 0.047, 0.040] if mood == 'day' else [0.0022, 0.0030, 0.0048], np.float32)
        m = (sil * np.where(elev < 1.5, 0.9, 0.96))[..., None]
        x = x * (1 - m) + tcol * m
        gcol = np.array([0.055, 0.048, 0.038] if mood == 'day' else [0.0025, 0.003, 0.0045], np.float32)
        below = np.clip((0.2 - elev) / 1.0, 0, 1)[..., None]
        x = x * (1 - below) + gcol * below
        y = srgb(x)
        y = (y[0::2, 0::2] + y[1::2, 0::2] + y[0::2, 1::2] + y[1::2, 1::2]) / 4
        y += (np.random.default_rng(1).random(y.shape) - 0.5) / 255
        img = bpy.data.images.new('s', W // 2, H // 2, alpha=False)
        rgba = np.ones((H // 2, W // 2, 4), np.float32)
        rgba[..., :3] = np.clip(y, 0, 1)
        img.pixels.foreach_set(rgba.ravel())
        img.file_format = 'WEBP'
        img.filepath_raw = os.path.join(OUT, f'sky_{mood}.webp')
        img.save(quality=88)
        bpy.data.images.remove(img)
    json.dump(out, open(os.path.join(WORK, 'sky.json'), 'w'), indent=1)


main()
