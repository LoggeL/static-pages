"""Plausibilitätsprüfung: Nav-Raster 0,25 m / Radius 0,3 m aus der Kollision, Erreichbarkeit, Draufsicht.

python3 check_nav.py [bild.png]
"""
import json
import math
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

import layout as L
from common import OUT, WORK

CELL, RAD = 0.25, 0.3
meta = json.load(open(os.path.join(WORK, 'meta.json')))
level = json.load(open(os.path.join(OUT, 'level.json')))
x0, _, z0 = L.BOUNDS['min']
x1, _, z1 = L.BOUNDS['max']
nx, nz = int((x1 - x0) / CELL) + 1, int((z1 - z0) / CELL) + 1
xs = x0 + (np.arange(nx) + 0.5) * CELL
zs = z0 + (np.arange(nz) + 0.5) * CELL
X, Z = np.meshgrid(xs, zs)

blocked = np.zeros((nz, nx), bool)
floor = np.zeros((nz, nx), bool)
for surf, c, s, yaw in meta['col']:
    cy, h = c[1], s[1]
    lo, hi = cy - h / 2, cy + h / 2
    ca, sa = math.cos(yaw), math.sin(yaw)
    dx, dz = X - c[0], Z - c[2]
    lx = dx * ca - dz * sa          # Rotation um -yaw
    lz = dx * sa + dz * ca
    if hi <= 0.2:                   # Boden / Stufe
        floor |= (np.abs(lx) <= s[0] / 2) & (np.abs(lz) <= s[2] / 2)
        continue
    if lo >= 1.6:                   # über Kopf
        continue
    blocked |= (np.abs(lx) <= s[0] / 2 + RAD) & (np.abs(lz) <= s[2] / 2 + RAD)
free = floor & ~blocked


def cell(p):
    return int((p[2] - z0) / CELL), int((p[0] - x0) / CELL)


def nearest_free(p, r=1):
    i, j = cell(p)
    for rr in range(r + 1):
        for a in range(-rr, rr + 1):
            for b in range(-rr, rr + 1):
                if 0 <= i + a < nz and 0 <= j + b < nx and free[i + a, j + b]:
                    return i + a, j + b
    return None


start = nearest_free(level['spawnPlayer']['pos'])
assert start, 'Spieler-Spawn blockiert'
reach = np.zeros_like(free)
reach[start] = True
q = deque([start])
while q:
    i, j = q.popleft()
    for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        u, v = i + a, j + b
        if 0 <= u < nz and 0 <= v < nx and free[u, v] and not reach[u, v] and free[i, v] and free[u, j]:
            reach[u, v] = True
            q.append((u, v))


def ok(p):
    c = nearest_free(p, 1)
    return c is not None and reach[c]


problems = []
for k, s in enumerate(level['spawnEnemies']):
    i, j = cell(s['pos'])
    if blocked[i, j]:
        problems.append(f"Spawn {k} ({s['room']}) steckt in Kollision {s['pos']}")
    elif not ok(s['pos']):
        problems.append(f"Spawn {k} ({s['room']}) nicht erreichbar {s['pos']}")
for k, s in enumerate(level['cover']):
    if not ok(s['pos']):
        problems.append(f"Deckung {k} nicht erreichbar {s['pos']} n={s['normal']}")
for k, p in enumerate(level['patrols']):
    for m, pt in enumerate(p):
        if not ok(pt):
            problems.append(f'Patrouille {k} Punkt {m} nicht erreichbar {pt}')
for r in level['rooms']:
    if not r['indoor']:
        continue
    m = (X > r['min'][0]) & (X < r['max'][0]) & (Z > r['min'][2]) & (Z < r['max'][2])
    frac = (reach & m).sum() / max(1, m.sum())
    print(f"  {r['name']:9s} begehbar {frac * 100:3.0f} % der Grundfläche")
    if frac < 0.12 and r['name'] != 'stairs':
        problems.append(f"Raum {r['name']} kaum erreichbar ({frac * 100:.0f} %)")
print(f"Spawns {len(level['spawnEnemies'])}, Deckungen {len(level['cover'])}, Patrouillen {len(level['patrols'])}, "
      f"Probes {len(level['probes'])}")
print('\n'.join(problems) if problems else 'Keine Probleme: alles vom Spieler-Spawn erreichbar.')

# Draufsicht
S = 36
W, Hh = int((x1 - x0) * S), int((z1 - z0) * S)
img = Image.new('RGB', (W, Hh), (30, 30, 34))
d = ImageDraw.Draw(img)


def P(x, z):
    return ((x - x0) * S, (z - z0) * S)


for i in range(nz):
    for j in range(nx):
        if free[i, j]:
            d.rectangle([*P(x0 + j * CELL, z0 + i * CELL), *P(x0 + (j + 1) * CELL - 0.02, z0 + (i + 1) * CELL - 0.02)],
                        fill=(70, 96, 74) if reach[i, j] else (120, 50, 120))
for surf, c, s, yaw in meta['col']:
    if c[1] + s[1] / 2 <= 0.2 or c[1] - s[1] / 2 >= 1.6:
        continue
    ca, sa = math.cos(yaw), math.sin(yaw)
    pts = []
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        lx, lz = a * s[0] / 2, b * s[2] / 2
        pts.append(P(c[0] + lx * ca + lz * sa, c[2] - lx * sa + lz * ca))
    d.polygon(pts, fill=(190, 186, 176))
for dr in meta['doors']:
    x, _, z = dr['pos']
    for a, col in ((dr['closed'], (150, 110, 60)), (dr['yaw'], (250, 160, 40))):
        d.line([P(x, z), P(x + math.cos(a) * dr['width'], z - math.sin(a) * dr['width'])], fill=col, width=3)
for p in level['patrols']:
    d.line([P(a[0], a[2]) for a in p + p[:1]], fill=(210, 200, 60), width=2)
for c in level['cover']:
    x, _, z = c['pos']
    n = c['normal']
    d.ellipse([*P(x - 0.1, z - 0.1), *P(x + 0.1, z + 0.1)], fill=(60, 140, 255))
    d.line([P(x, z), P(x - n[0] * 0.45, z - n[2] * 0.45)], fill=(60, 140, 255), width=2)
for k, s in enumerate(level['spawnEnemies']):
    x, _, z = s['pos']
    d.ellipse([*P(x - 0.18, z - 0.18), *P(x + 0.18, z + 0.18)], fill=(230, 60, 50))
    d.line([P(x, z), P(x - math.sin(s['yaw']) * 0.5, z - math.cos(s['yaw']) * 0.5)], fill=(230, 60, 50), width=3)
    d.text(P(x + 0.2, z - 0.3), str(k), fill=(255, 255, 255))
x, _, z = level['spawnPlayer']['pos']
d.ellipse([*P(x - 0.25, z - 0.25), *P(x + 0.25, z + 0.25)], fill=(80, 255, 120))
for n, R in L.ROOMS.items():
    a, b, c_, dd = R['rect']
    d.text(P((a + b) / 2 - 0.5, (c_ + dd) / 2), n, fill=(255, 255, 255))
out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(WORK, 'nav.png')
img.save(out)
print('Draufsicht:', out)
