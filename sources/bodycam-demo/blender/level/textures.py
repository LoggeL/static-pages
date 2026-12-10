"""Erzeugt die Materialtexturen (WebP) und materials.json aus CC0-Scans + eigenen Masken.

Aufruf (System-Python mit numpy/PIL):  python3 textures.py [name ...]
"""
import json
import os
import sys

import numpy as np
from PIL import Image

from common import RAW, TEX
from imglib import (blur, col, combine_normals, dilate_color, fbm, key_white, lin, load, lum, mix,
                    normal_from_height, paste_wrap, save, smooth, worley)

T = os.path.join(RAW, 'textures')
G = os.path.join(RAW, 'gen')


def ph(name, kind='diff', size=1024):
    return load(os.path.join(T, name, kind + '.jpg'), size)


def detail(name, size, radius=24, power=1.0):
    L = lum(ph(name, 'diff', size))
    hp = L / (blur(L, radius) + 1e-3)
    return np.clip(hp, 0.45, 1.25) ** power


def stain_cells():
    img = load(os.path.join(G, 'stains.png'))
    h, w = img.shape[:2]
    out = []
    for j in range(3):
        for i in range(3):
            c = img[j * h // 3:(j + 1) * h // 3, i * w // 3:(i + 1) * w // 3]
            out.append(key_white(c, 1.0, 0.03))
    return out


def streak_cells():
    img = load(os.path.join(G, 'streaks.png'))
    h, w = img.shape[:2]
    out = []
    for i in range(6):
        c = img[:, i * w // 6:(i + 1) * w // 6]
        out.append(key_white(c, 1.0, 0.03))
    return out


def rs(rgba, w, h):
    im = Image.fromarray((np.clip(rgba, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((w, h), Image.BILINEAR)
    return np.asarray(im, np.float32) / 255


def add_stains(base, n, size_rng, strength, seed, cells=None):
    r = np.random.default_rng(seed)
    cells = cells or stain_cells()
    S = base.shape[0]
    for _ in range(n):
        c = cells[r.integers(len(cells))]
        s = int(r.uniform(*size_rng) * S)
        c = rs(c, s, int(s * r.uniform(0.6, 1.2)))
        if r.random() < 0.5:
            c = c[:, ::-1]
        if r.random() < 0.5:
            c = c[::-1]
        paste_wrap(base, c, int(r.uniform(0, S)), int(r.uniform(0, S)), strength=r.uniform(*strength), mode='mul')


def add_streaks(base, n, strength, seed, from_top=True, hfrac=(0.2, 0.6), y0=0):
    r = np.random.default_rng(seed)
    cells = streak_cells()
    S = base.shape[0]
    for _ in range(n):
        c = cells[r.integers(len(cells))]
        hh = int(r.uniform(*hfrac) * S)
        ww = int(r.uniform(0.05, 0.16) * S)
        c = rs(c, ww, hh)
        paste_wrap(base, c, int(r.uniform(0, S)), y0, strength=r.uniform(*strength), mode='mul')


def peeling(S, base_color, under, seed, cells=11, flake_p=0.55, cluster=0.35, crack_w=1.6, tint_var=0.05,
            patch_p=0.5):
    """Abblätternde Farbe: große Voronoi-Schollen, in Schadensnestern fehlen Schollen (Putz darunter)."""
    r = np.random.default_rng(seed)
    f1, f2, ids = worley(S, S, cells, cells, seed=seed, warp=S * 0.012)
    s1, s2, sid = worley(S, S, cells * 3, cells * 3, seed=seed + 5, warp=S * 0.006)
    D = fbm(S, S, 3.0, 1, seed=seed + 11)          # Schadensverteilung
    D2 = fbm(S, S, 2.2, 3, seed=seed + 12)
    rand = r.random(cells * cells)
    srand = r.random(cells * cells * 9)
    # große fehlende Schollen
    big = (rand[ids] < flake_p) & (D + D2 * 0.35 > cluster + 0.45)
    # kleine Splitter an den Rändern der Nester
    small = (srand[sid] < patch_p) & (D + D2 * 0.5 > cluster)
    miss = (big | small).astype(np.float32)
    miss = smooth(0.4, 0.6, blur(miss, 0.8))
    edge = f2 - f1
    crack = (1 - smooth(crack_w * 0.4, crack_w * 1.8, edge)) * smooth(-0.6, 0.9, D + D2 * 0.4)
    scrack = (1 - smooth(crack_w * 0.2, crack_w, s2 - s1)) * smooth(0.0, 1.2, D + D2 * 0.6) * 0.75
    crack = np.maximum(crack, scrack)

    paint = np.broadcast_to(base_color, (S, S, 3)).copy()
    mott = fbm(S, S, 2.6, 1, seed=seed + 20)
    mott2 = fbm(S, S, 1.6, 20, seed=seed + 21)
    paint *= (1 + mott * tint_var + mott2 * 0.018)[..., None]
    # leichte Farbunterschiede je Scholle
    paint *= (1 + (rand[ids] - 0.5) * 0.05)[..., None]

    # Kanten: Schatten oben im Loch, Lichtkante an der hochstehenden Farbe
    shift = max(2, S // 512)
    shadow = np.clip(miss - np.roll(miss, shift * 2, 0), 0, 1)
    lift = np.clip(np.roll(miss, shift, 0) - miss, 0, 1)
    out = mix(paint, under, miss)
    out *= (1 - shadow * 0.45 * miss)[..., None]
    out += (lift * (1 - miss) * 0.10)[..., None]
    out *= (1 - crack * 0.42 * (1 - miss))[..., None]
    height = 1.0 - miss * 1.0 - crack * 0.45
    # hochgebogene Schollenränder
    height += (1 - smooth(2, S / 90, edge)) * smooth(0.4, 1.4, D) * 0.35 * (1 - miss)
    return out.astype(np.float32), height.astype(np.float32), miss


def under_plaster(S, tint=(0.95, 0.93, 0.9), seed=0, gain=1.0):
    u = ph('rough_plaster_brick_04', 'diff', S)
    u = u * np.array(tint, np.float32) * gain
    u *= (1 + fbm(S, S, 2.5, 2, seed=seed + 3) * 0.1)[..., None]
    return u.astype(np.float32)


def grime_bottom(a, frac=0.16, strength=0.55, seed=3, color=(0.45, 0.38, 0.28)):
    S = a.shape[0]
    y = np.linspace(1, 0, S, dtype=np.float32)[:, None]   # 1 oben
    n = fbm(S, S, 2.2, 3, seed=seed)
    m = smooth(frac * 1.6, 0.0, y + n * frac * 0.35) * strength
    m += smooth(frac * 0.45, 0.0, y + n * frac * 0.2) * strength * 0.6
    return a * (1 - m[..., None] * (1 - np.array(color, np.float32)))


def specks(a, density, seed, dark=0.45):
    S = a.shape[0]
    n = fbm(S, S, 0.6, S / 12, seed=seed)
    cl = fbm(S, S, 2.4, 2, seed=seed + 1)
    m = smooth(3.0 - density, 3.4 - density, n + cl * 0.55)
    return a * (1 - m[..., None] * (1 - dark))


materials = {}


def mat(name, color, tile, surface, nor=None, rough=0.85, metal=0.0, orm=None, q=84, nq=80, size=None,
        nsize=None, **extra):
    S = color.shape[0]
    size = size or S
    entry = {'tile': tile, 'surface': surface, 'rough': rough, 'metal': metal, 'alpha': 'OPAQUE', **extra}
    entry['col'] = name + '_col.webp'
    save(color, os.path.join(TEX, entry['col']), q=q, size=size)
    if color.shape[-1] == 4:
        entry['alpha'] = extra.get('alpha', 'BLEND')
        rgb = color[..., :3][color[..., 3] > 0.5]
        entry['avg'] = [float(v) for v in lin(rgb).mean(0)] if len(rgb) else [0.3, 0.3, 0.3]
    else:
        entry['avg'] = [float(v) for v in lin(color).reshape(-1, 3).mean(0)]
    if nor is not None:
        entry['nor'] = name + '_nor.webp'
        save(nor, os.path.join(TEX, entry['nor']), q=nq, size=nsize or size)
    if orm is not None:
        entry['orm'] = name + '_orm.webp'
        save(orm, os.path.join(TEX, entry['orm']), q=78, size=512)
    materials[name] = entry


# ---------------------------------------------------------------------------------------------- Wände
def wall_painted(name, base, seed, flake_p=0.5, cluster=0.35, under_tint=(0.98, 0.95, 0.9), size=2048,
                 grime=0.5, stains=5, streaks=7, cells=13, gain=1.18, specks_d=0.55, tile=2.75):
    S = 2048
    under = under_plaster(S, under_tint, seed, gain)
    c, h, miss = peeling(S, base, under, seed, cells=cells, flake_p=flake_p, cluster=cluster)
    d = detail('preconcrete_wall_001', S, 20, 0.55)
    c *= (d * (1 - miss) + miss)[..., None]
    add_stains(c, stains, (0.12, 0.34), (0.25, 0.65), seed + 30)
    add_streaks(c, streaks, (0.2, 0.55), seed + 31, hfrac=(0.15, 0.55))
    c = grime_bottom(c, 0.17, grime, seed + 32)
    c = specks(c, specks_d, seed + 33)
    pn = ph('preconcrete_wall_001', 'nor', S)
    un = ph('rough_plaster_brick_04', 'nor', S)
    base_n = mix(pn, un, miss)
    n = combine_normals(base_n.astype(np.float32), normal_from_height(blur(h, 0.9), 3.2), 1.0)
    mat(name, c.astype(np.float32), [tile, tile], 'plaster', nor=n, rough=0.82, size=size, nsize=min(size, 1024))


def t_wall_cream():
    wall_painted('wall_cream', col(214, 208, 190), 1, flake_p=0.55, cluster=0.3, grime=0.42, stains=4,
                 under_tint=(1.0, 0.99, 0.96), gain=1.38, specks_d=0.4)


def t_wall_cream2():
    wall_painted('wall_cream2', col(206, 200, 184), 41, flake_p=0.35, cluster=0.6, grime=0.4, stains=6,
                 size=1024, under_tint=(1.0, 0.99, 0.96), gain=1.35)


def t_wall_kitchen():
    wall_painted('wall_kitchen', col(170, 178, 148), 81, flake_p=0.45, cluster=0.45, grime=0.6, stains=9,
                 size=1024, specks_d=1.0)


def t_wall_bath():
    wall_painted('wall_bath', col(142, 166, 160), 121, flake_p=0.65, cluster=0.15, grime=0.5, stains=8,
                 streaks=14, size=1024, under_tint=(0.92, 0.9, 0.84))


def t_wall_dark():
    S = 2048
    c = ph('rough_plaster_brick_04', 'diff', S) * np.array([0.9, 0.9, 0.9], np.float32)
    c2, h, miss = peeling(S, col(86, 98, 82), c, 161, cells=12, flake_p=0.75, cluster=-0.05)
    add_stains(c2, 10, (0.15, 0.4), (0.4, 0.8), 190)
    add_streaks(c2, 12, (0.3, 0.7), 191)
    c2 = grime_bottom(c2, 0.2, 0.6, 192)
    n = combine_normals(ph('rough_plaster_brick_04', 'nor', S), normal_from_height(blur(h, 0.9), 3.0))
    mat('wall_dark', c2.astype(np.float32), [2.75, 2.75], 'plaster', nor=n, rough=0.9, size=1024)


def t_ceiling():
    S = 2048
    under = under_plaster(S, (0.98, 0.93, 0.85), 5, 1.08)
    c, h, miss = peeling(S, col(212, 207, 192), under, 201, cells=17, flake_p=0.2, cluster=0.55, patch_p=0.4)
    c *= detail('preconcrete_wall_001', S, 20, 0.3)[..., None]
    add_stains(c, 6, (0.1, 0.34), (0.25, 0.6), 230)
    # Schimmelflecken
    n = fbm(S, S, 1.7, 6, seed=231)
    cl = fbm(S, S, 3.0, 1, seed=232)
    m = smooth(1.6, 3.0, n * 0.8 + cl * 0.9) * 0.6
    c = c * (1 - m[..., None] * (1 - np.array([0.36, 0.35, 0.27], np.float32)))
    c = specks(c, 0.5, 233)
    nm = combine_normals(ph('preconcrete_wall_001', 'nor', S), normal_from_height(blur(h, 1.0), 3.0))
    mat('ceiling', c.astype(np.float32), [3.0, 3.0], 'plaster', nor=nm, rough=0.9, size=2048, nsize=1024, q=82)


def seamless_pattern(img):
    """Periode eines regelmäßigen Musters per Autokorrelation finden und ganzzahlig zuschneiden."""
    L = lum(img)
    L = L - blur(L, 40)
    px = L.mean(0)
    py = L.mean(1)

    def period(sig, lo, hi):
        sig = sig - sig.mean()
        n = len(sig)
        best, bv = lo, -1e18
        for p in range(lo, hi):
            v = np.dot(sig[:n - p], sig[p:]) / (n - p)
            if v > bv:
                best, bv = p, v
        return best

    tx = period(px, 60, 420)
    # vertikale Periode über 2D-Korrelation, weil das Spaltenmittel schwach sein kann
    bv, ty = -1e18, 100
    for p in range(60, 420):
        v = np.mean(L[:-p] * L[p:])
        if v > bv:
            bv, ty = v, p
    nx = max(1, img.shape[1] // tx - 1)
    ny = max(1, img.shape[0] // ty - 1)
    return img[:ny * ty, :nx * tx], tx, ty, nx, ny


def t_wall_paper():
    S = 2048
    src = load(os.path.join(G, 'wallpaper.png'))
    crop, tx, ty, nx, ny = seamless_pattern(src)
    # eine Musterperiode (Streifen) = 0.14 m
    ppm = S / 2.75
    scale = 0.14 * ppm / tx
    tw, th = int(round(crop.shape[1] * scale)), int(round(crop.shape[0] * scale))
    reps_x = max(1, int(round(S / tw)))
    reps_y = max(1, int(round(S / th)))
    tile = np.asarray(Image.fromarray((crop * 255).astype(np.uint8)).resize((S // reps_x + 1, S // reps_y + 1),
                      Image.LANCZOS), np.float32) / 255
    c = np.tile(tile, (reps_y + 1, reps_x + 1, 1))[:S, :S].copy()
    # ausbleichen und vergilben
    g = lum(c)[..., None]
    c = (g + (c - g) * 0.52) * np.array([0.98, 0.98, 0.93], np.float32)
    c *= (1 + fbm(S, S, 2.6, 1, seed=301) * 0.07)[..., None]
    # Bahnstöße
    strip = int(0.53 * ppm)
    x = np.arange(S)
    seam = np.exp(-((np.mod(x, strip) - 2) / 2.0) ** 2)
    c *= (1 - seam[None, :, None] * 0.22)
    # abgerissene Stellen -> Trägerpapier und Putz
    f1, f2, ids = worley(S, S, 7, 7, seed=302, warp=S * 0.03)
    D = fbm(S, S, 2.9, 1, seed=303)
    D2 = fbm(S, S, 1.8, 8, seed=304)
    tear = smooth(1.05, 1.12, D + D2 * 0.45)
    rim = np.clip(smooth(0.9, 1.05, D + D2 * 0.45) - tear, 0, 1)
    paper_back = col(190, 175, 140) * (1 + D2 * 0.04)[..., None]
    under = under_plaster(S, (1.0, 0.96, 0.9), 305, 1.15)
    c = mix(c.astype(np.float32), paper_back.astype(np.float32), rim)
    c = mix(c.astype(np.float32), under, tear).astype(np.float32)
    shadow = np.clip(tear - np.roll(tear, 5, 0), 0, 1)
    c *= (1 - shadow * 0.4)[..., None]
    add_stains(c, 7, (0.12, 0.36), (0.25, 0.65), 306)
    add_streaks(c, 10, (0.25, 0.6), 307)
    c = grime_bottom(c, 0.18, 0.55, 308)
    c = specks(c, 0.6, 309)
    h = 1 - tear * 1.0 - seam[None, :] * 0.2 + rim * 0.25
    n = combine_normals(ph('preconcrete_wall_001', 'nor', S), normal_from_height(blur(h.astype(np.float32), 1.0), 2.6), 1)
    mat('wall_paper', c.astype(np.float32), [2.75, 2.75], 'plaster', nor=n, rough=0.85, size=2048, nsize=1024, q=82)


# ---------------------------------------------------------------------------------------------- Lack auf Holz
def chip_mask(S, seed, amount=1.0):
    src = ph('wood_peeling_paint_weathered', 'diff', S)
    wood = smooth(0.04, 0.14, src[..., 0] - src[..., 2])
    n = fbm(S, S, 2.6, 2, seed=seed)
    return (wood * smooth(0.4 - amount * 0.5, 1.2, n)).astype(np.float32)


def painted_wood(S, paint, seed, chips=1.0, wood_gain=1.0):
    src = ph('wood_peeling_paint_weathered', 'diff', S)
    wood = ph('raw_wooden_floor_01', 'diff', S) * 0.62 * wood_gain
    m = chip_mask(S, seed, chips)
    p = np.broadcast_to(paint, (S, S, 3)).copy()
    L = lum(src)
    grain = np.clip(L / (blur(L, 6) + 1e-3), 0.6, 1.4) ** 0.22
    p *= grain[..., None]
    p *= (1 + fbm(S, S, 2.4, 2, seed=seed + 1) * 0.05)[..., None]
    c = mix(p.astype(np.float32), wood.astype(np.float32), m).astype(np.float32)
    shadow = np.clip(m - np.roll(m, 2, 0), 0, 1)
    c *= (1 - shadow * 0.35)[..., None]
    h = 1 - m + (grain - 1) * 0.6
    return c, h.astype(np.float32), m


def t_trim():
    S = 1024
    c, h, m = painted_wood(S, col(206, 200, 184), 400, chips=0.75)
    add_stains(c, 6, (0.15, 0.4), (0.2, 0.5), 401)
    c = specks(c, 0.7, 402)
    n = normal_from_height(blur(h, 0.7), 1.6)
    mat('trim', c, [1.0, 1.0], 'wood', nor=n, rough=0.55, q=82, size=1024, nsize=512)


def t_door_paint():
    S = 1024
    c, h, m = painted_wood(S, col(188, 183, 168), 440, chips=0.22)
    add_stains(c, 5, (0.15, 0.4), (0.2, 0.45), 441)
    add_streaks(c, 4, (0.2, 0.45), 442)
    c = grime_bottom(c, 0.14, 0.5, 443)
    c = specks(c, 0.55, 444)
    mat('door_paint', c.astype(np.float32), [2.2, 2.2], 'wood', nor=normal_from_height(blur(h, 0.8), 1.2), rough=0.5,
        size=1024, nsize=512)


def t_wainscot():
    S = 1024
    c, h, m = painted_wood(S, col(197, 192, 176), 460, chips=1.0)
    x = np.arange(S)
    bw = S / 10
    ph_ = np.mod(x, bw)
    groove = np.exp(-((ph_ - 3) / 2.4) ** 2) + np.exp(-((ph_ - 13) / 1.6) ** 2) * 0.5
    r = np.random.default_rng(461).uniform(0.93, 1.05, 11)
    shade = r[(x // bw).astype(int)]
    c *= (shade[None, :] * (1 - groove[None, :] * 0.45))[..., None]
    c = grime_bottom(c.astype(np.float32), 0.25, 0.6, 462)
    c = specks(c, 0.8, 463)
    n = normal_from_height((h - groove[None, :] * 2.2).astype(np.float32), 1.6)
    mat('wainscot', c.astype(np.float32), [1.0, 1.0], 'wood', nor=n, rough=0.55, nsize=512)


def t_siding():
    S = 2048
    src = ph('weathered_plank_siding', 'diff', S)
    L = lum(src)
    rel = np.clip(L / (blur(L, 40) + 1e-3), 0.35, 1.6) ** 0.5
    zone = fbm(S, S, 3.0, 2, seed=479)                       # Schadensnester
    # waagerecht gedehntes Rauschen: Abplatzungen laufen mit der Maserung
    n = fbm(S, S, 2.4, 3, seed=481, aniso=(7.0, 1.0)) + fbm(S, S, 1.0, 20, seed=485, aniso=(5.0, 1.0)) * 0.5
    n = n + zone * 0.55
    shadow = smooth(0.92, 0.7, rel)                          # an den Brettkanten blättert es zuerst
    m = smooth(1.3, 1.55, n + shadow * 0.8)
    paint = (np.broadcast_to(col(201, 198, 187), (S, S, 3)) * rel[..., None]).astype(np.float32)
    g = lum(src)[..., None]
    wood = (g + (src - g) * 0.5) * np.array([1.55, 1.48, 1.38], np.float32)   # silbergrau verwittert
    wood = wood * 0.55 + col(156, 145, 128) * 0.45
    edge = np.clip(m - np.roll(m, 4, 0), 0, 1)
    c = mix(paint, wood.astype(np.float32), m).astype(np.float32)
    c *= (1 - edge * 0.3)[..., None]
    add_streaks(c, 10, (0.25, 0.65), 482)
    add_stains(c, 6, (0.1, 0.3), (0.15, 0.45), 483)
    c = specks(c, 0.5, 484)
    mat('siding', c.astype(np.float32), [2.4, 2.4], 'wood', nor=ph('weathered_plank_siding', 'nor', S), rough=0.75,
        size=2048, nsize=1024, q=80)


# ---------------------------------------------------------------------------------------------- Böden
def dusty(c, seed, amount=0.5, color=(0.52, 0.47, 0.40)):
    S = c.shape[0]
    n = fbm(S, S, 2.7, 1, seed=seed)
    n2 = fbm(S, S, 1.4, 12, seed=seed + 1)
    m = smooth(-0.2, 1.9, n + n2 * 0.35) * amount
    return mix(c.astype(np.float32), np.array(color, np.float32), m).astype(np.float32)


def t_floor_wood():
    S = 2048
    c = ph('old_planks_02', 'diff', S) * np.array([1.12, 1.04, 0.95], np.float32)
    # zweite, kontrastreichere Holzstruktur dazumischen (Kratzer, helle Abnutzung)
    w = ph('weathered_brown_planks', 'diff', S).transpose(1, 0, 2)
    c = c * 0.78 + w * 0.22
    g = lum(c)[..., None]
    c = g + (c - g) * 0.74                # ausgeblichen, weniger Orange
    c = dusty(c, 500, 0.42)
    add_stains(c, 16, (0.05, 0.22), (0.3, 0.75), 501)
    c = specks(c, 1.0, 502)
    r = np.random.default_rng(503)
    for _ in range(900):          # helle Putz-/Papierkrümel
        x, y = r.integers(S), r.integers(S)
        rr = int(r.integers(1, 5))
        c[max(0, y - rr // 2):y + rr // 2 + 1, max(0, x - rr):x + rr] = mix(
            c[max(0, y - rr // 2):y + rr // 2 + 1, max(0, x - rr):x + rr], col(196, 188, 170),
            np.full(c[max(0, y - rr // 2):y + rr // 2 + 1, max(0, x - rr):x + rr].shape[:2], 0.75, np.float32))
    orm = ph('old_planks_02', 'arm', 1024)
    orm[..., 2] = 0
    orm[..., 1] = np.clip(orm[..., 1] * 0.9 + 0.12, 0, 1)
    mat('floor_wood', c.astype(np.float32), [1.55, 1.55], 'wood', nor=ph('old_planks_02', 'nor', S), orm=orm,
        rough=0.7, size=2048, nsize=1024, q=80)


def t_floor_wood_dark():
    S = 1024
    c = ph('dark_wooden_planks', 'diff', S) * 1.15
    c = dusty(c, 520, 0.45)
    add_stains(c, 10, (0.08, 0.25), (0.3, 0.7), 521)
    c = specks(c, 0.9, 522)
    mat('floor_wood_dark', c.astype(np.float32), [2.0, 2.0], 'wood', nor=ph('dark_wooden_planks', 'nor', S),
        rough=0.72, nsize=1024)


def t_floor_lino():
    S = 1024
    c = ph('old_linoleum_flooring_01', 'diff', S)
    g = lum(c)[..., None]
    c = (g + (c - g) * 0.45) * np.array([0.8, 0.8, 0.75], np.float32)
    f1, f2, ids = worley(S, S, 6, 6, seed=540, warp=S * 0.04)
    D = fbm(S, S, 2.8, 1, seed=541)
    D2 = fbm(S, S, 1.8, 10, seed=542)
    worn = smooth(0.95, 1.05, D + D2 * 0.45)
    under = ph('damaged_concrete_floor_02', 'diff', S) * np.array([0.9, 0.8, 0.66], np.float32)
    c = mix(c.astype(np.float32), under.astype(np.float32), worn).astype(np.float32)
    shadow = np.clip(worn - np.roll(worn, 3, 0), 0, 1)
    c *= (1 - shadow * 0.4)[..., None]
    c = dusty(c, 543, 0.5, (0.34, 0.29, 0.21))
    add_stains(c, 14, (0.06, 0.28), (0.4, 0.9), 544)
    c = specks(c, 1.1, 545)
    n = combine_normals(ph('old_linoleum_flooring_01', 'nor', S), normal_from_height(blur(1 - worn, 1.0), 2.0))
    mat('floor_lino', c.astype(np.float32), [1.5, 1.5], 'tile', nor=n, rough=0.45)


def t_floor_checker():
    S = 1024
    c = ph('floor_tiles_06', 'diff', S)
    c = dusty(c * 1.05, 560, 0.45, (0.36, 0.31, 0.23))
    add_stains(c, 14, (0.08, 0.3), (0.4, 0.85), 561)
    c = specks(c, 1.1, 562)
    mat('floor_checker', c.astype(np.float32), [1.6, 1.6], 'tile', nor=ph('floor_tiles_06', 'nor', S), rough=0.35)


def t_floor_concrete():
    S = 2048
    a = ph('damaged_concrete_floor_02', 'diff', S)
    b = ph('garage_floor', 'diff', S)
    m = smooth(-0.5, 0.8, fbm(S, S, 2.6, 1, seed=580))
    c = mix(a, b, m).astype(np.float32) * np.array([1.1, 1.08, 1.05], np.float32)
    add_stains(c, 20, (0.05, 0.25), (0.5, 0.95), 581)
    c = specks(c, 1.0, 582)
    c = dusty(c, 583, 0.3, (0.45, 0.42, 0.37))
    mat('floor_concrete', c.astype(np.float32), [3.2, 3.2], 'concrete', nor=ph('damaged_concrete_floor_02', 'nor', S),
        rough=0.65, size=2048, nsize=1024, q=78)


def t_tile_white():
    S = 1024
    n = 8
    r = np.random.default_rng(600)
    yy, xx = np.mgrid[0:S, 0:S]
    cell = S / n
    ix, iy = (xx // cell).astype(int), (yy // cell).astype(int)
    fx, fy = np.mod(xx, cell) / cell, np.mod(yy, cell) / cell
    edge = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy))
    grout = 1 - smooth(0.012, 0.03, edge)
    shade = r.uniform(0.9, 1.04, (n, n))[iy, ix]
    c = (np.broadcast_to(col(202, 203, 194), (S, S, 3)) * shade[..., None]).astype(np.float32)
    c *= (1 + fbm(S, S, 2.0, 4, seed=601) * 0.025)[..., None]
    missing = (r.random((n, n)) < 0.09)[iy, ix].astype(np.float32)
    missing *= (smooth(0.0, 0.06, edge + fbm(S, S, 2.0, 12, seed=602) * 0.03))
    under = ph('rough_plaster_brick_04', 'diff', S) * 0.8
    c = mix(c, col(92, 82, 66), grout).astype(np.float32)
    c = mix(c, under.astype(np.float32), missing).astype(np.float32)
    # Sprünge
    f1, f2, ids = worley(S, S, 11, 11, seed=603, warp=S * 0.02)
    cr = (1 - smooth(0.5, 2.0, f2 - f1)) * smooth(0.6, 1.4, fbm(S, S, 2.6, 2, seed=604))
    c *= (1 - cr * 0.5)[..., None]
    add_streaks(c, 12, (0.35, 0.8), 605)
    add_stains(c, 10, (0.1, 0.3), (0.25, 0.7), 606)
    c = specks(c, 0.9, 607)
    h = smooth(0.0, 0.05, edge) - missing - cr * 0.3
    mat('tile_white', c.astype(np.float32), [1.2, 1.2], 'tile', nor=normal_from_height(blur(h.astype(np.float32), 0.8), 3.0),
        rough=0.28)


# ---------------------------------------------------------------------------------------------- Außen / Sonstiges
def simple(name, src, tile, surface, size=1024, tint=(1, 1, 1), sat=1.0, rough=0.85, metal=0.0, dirt=0.0,
           nsize=None, seed=0, stains=0, turn=False, **extra):
    c = ph(src, 'diff', size) * np.array(tint, np.float32)
    if turn:                              # Maserung waagerecht (u), so wie die Bauteile abgewickelt sind
        c = np.rot90(c).copy()
    if sat != 1.0:
        g = lum(c)[..., None]
        c = g + (c - g) * sat
    c = c.astype(np.float32)
    if stains:
        add_stains(c, stains, (0.08, 0.3), (0.3, 0.8), seed + 1)
    if dirt:
        c = specks(c, dirt, seed + 2)
    nor = None
    if os.path.exists(os.path.join(T, src, 'nor.jpg')):
        nor = ph(src, 'nor', nsize or size)
        if turn:
            v = np.rot90(nor) * 2 - 1
            nor = (np.stack([-v[..., 1], v[..., 0], v[..., 2]], -1) * 0.5 + 0.5).astype(np.float32)
    mat(name, c.astype(np.float32), [tile, tile], surface, nor=nor, rough=rough, metal=metal, size=size,
        nsize=nsize, **extra)


def t_outdoor():
    simple('brick_ext', 'whitewashed_brick', 2.0, 'concrete', tint=(0.82, 0.8, 0.76), stains=14, dirt=0.9, seed=700)
    simple('brick_shop', 'whitewashed_brick', 1.7, 'concrete', tint=(0.97, 0.95, 0.9), stains=10, dirt=0.7, seed=701)
    simple('brick_red', 'red_brick_plaster_patch_02', 2.2, 'concrete', size=1024, sat=0.75, stains=4, seed=702)
    simple('roof', 'grey_roof_tiles', 2.2, 'concrete', sat=0.6, tint=(0.8, 0.8, 0.8), rough=0.7, nsize=512, seed=703)
    simple('corrugated', 'worn_corrugated_iron', 2.0, 'metal', rough=0.5, metal=0.6, nsize=1024, seed=704, stains=6)
    simple('rusty_corr', 'rusty_corrugated_iron', 2.0, 'metal', rough=0.65, metal=0.35, seed=705, nsize=512)
    simple('metal_rust', 'rusty_metal_02', 1.0, 'metal', size=512, rough=0.6, metal=0.4, seed=706)
    simple('wood_raw', 'rough_wood', 1.2, 'wood', tint=(0.8, 0.72, 0.62), rough=0.8, seed=707, dirt=0.4, nsize=512, turn=True)
    simple('wood_old', 'weathered_planks', 1.4, 'wood', tint=(1.25, 1.18, 1.08), rough=0.8, seed=708, nsize=512, turn=True)
    simple('fence', 'wood_planks_grey', 1.6, 'wood', tint=(0.92, 0.9, 0.86), sat=0.8, rough=0.85, seed=709, dirt=0.6)
    simple('concrete', 'concrete_wall_007', 2.0, 'concrete', size=1024, rough=0.85, stains=10, dirt=0.8, seed=710,
           nsize=512)
    simple('ground_dirt', 'brown_mud_leaves_01', 2.6, 'dirt', size=2048, sat=0.38, tint=(0.82, 0.8, 0.74),
           rough=0.95, nsize=1024, seed=711)
    simple('ground_leaves', 'forest_floor', 2.4, 'dirt', sat=0.5, tint=(0.8, 0.77, 0.72), rough=0.95, seed=712)
    simple('bark', 'pine_bark', 1.0, 'wood', size=512, sat=0.5, tint=(0.8, 0.78, 0.74), rough=0.95, seed=713)
    simple('metal_green', 'rusty_painted_metal', 1.0, 'metal', size=512, tint=(0.7, 0.85, 0.75), sat=0.35,
           rough=0.55, metal=0.3, seed=714)


def t_ground_overlays():
    S = 1024
    c = ph('gravel_floor_02', 'diff', S) * np.array([0.6, 0.56, 0.5], np.float32)
    x = np.linspace(0, 1, S, dtype=np.float32)[None, :]
    n = fbm(S, S, 2.0, 4, seed=720)
    n2 = fbm(S, S, 1.0, 40, seed=721)
    edge = np.minimum(x, 1 - x)
    a = smooth(0.02, 0.2, edge + n * 0.07 + n2 * 0.035)
    mat('path_gravel', np.dstack([c, a]).astype(np.float32), [2.0, 2.0], 'gravel', rough=0.95,
        nor=ph('gravel_floor_02', 'nor', 512), q=80)
    c = ph('forest_floor', 'diff', S) * np.array([0.8, 0.76, 0.66], np.float32)
    g = lum(c)[..., None]
    c = g + (c - g) * 0.6
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S - 0.5
    r = np.sqrt(xx ** 2 + yy ** 2)
    a = smooth(0.5, 0.22, r + fbm(S, S, 2.0, 4, seed=722) * 0.07 + fbm(S, S, 1.0, 40, seed=723) * 0.03)
    mat('patch_leaves', np.dstack([c, a]).astype(np.float32), [1.0, 1.0], 'dirt', rough=0.95, size=1024, q=80)
    c = ph('withered_grass', 'diff', S) * np.array([0.86, 0.84, 0.66], np.float32)
    g = lum(c)[..., None]
    c = g + (c - g) * 0.75
    a = smooth(0.5, 0.16, r + fbm(S, S, 2.0, 5, seed=724) * 0.1 + fbm(S, S, 0.8, 60, seed=725) * 0.05)
    mat('patch_grass', np.dstack([c, a]).astype(np.float32), [1.0, 1.0], 'grass', rough=0.95, size=1024, q=80)


def t_fabrics():
    S = 512
    linen = detail('rough_linen', S, 8, 0.7)
    c = (np.broadcast_to(col(150, 136, 108), (S, S, 3)) * linen[..., None]).astype(np.float32)
    add_stains(c, 8, (0.2, 0.5), (0.3, 0.8), 800)
    c = grime_bottom(c, 0.3, 0.55, 801)
    mat('curtain', c.astype(np.float32), [1.0, 1.0], 'fabric', nor=ph('rough_linen', 'nor', S), rough=0.95,
        double_sided=True)
    c = (np.broadcast_to(col(178, 166, 140), (S, S, 3)) * linen[..., None]).astype(np.float32)
    x = np.arange(S)
    stripe = ((np.mod(x, 64) < 10) | ((np.mod(x, 64) > 16) & (np.mod(x, 64) < 20))).astype(np.float32)
    c = mix(c, col(112, 80, 66), np.broadcast_to(stripe[None, :] * 0.75, (S, S))).astype(np.float32)
    add_stains(c, 12, (0.15, 0.55), (0.4, 0.95), 802)
    c = specks(c, 0.8, 803)
    mat('mattress', c.astype(np.float32), [1.0, 1.0], 'fabric', nor=ph('rough_linen', 'nor', S), rough=0.95)
    c = (np.broadcast_to(col(92, 98, 84), (S, S, 3)) * detail('hessian_230', S, 8, 0.8)[..., None]).astype(np.float32)
    add_stains(c, 8, (0.2, 0.5), (0.3, 0.8), 804)
    mat('blanket', c.astype(np.float32), [0.8, 0.8], 'fabric', nor=ph('hessian_230', 'nor', S), rough=0.95)


def t_misc():
    S = 512
    c = np.broadcast_to(col(146, 116, 78), (S, S, 3)) * (1 + fbm(S, S, 1.4, 6, seed=900) * 0.04 +
                                                         fbm(S, S, 1.0, 60, seed=901, aniso=(0.3, 1)) * 0.035)[..., None]
    c = c.astype(np.float32)
    add_stains(c, 6, (0.2, 0.5), (0.3, 0.8), 902)
    mat('cardboard', c, [1.0, 1.0], 'wood', rough=0.9)
    # dürres Gras: Halm-Verlauf (u = quer, v = Höhe)
    y = np.linspace(1, 0, 256, dtype=np.float32)[:, None]
    base = mix(np.broadcast_to(col(86, 76, 48), (256, 256, 3)).copy(), col(176, 156, 100),
               np.broadcast_to(smooth(0.0, 0.8, y), (256, 256)))
    base = base * (1 + fbm(256, 256, 1.2, 3, seed=903, aniso=(1, 0.1)) * 0.16)[..., None]
    mat('grass', base.astype(np.float32), [1.0, 1.0], 'grass', rough=0.95, double_sided=True)
    mat('void', np.broadcast_to(col(9, 8, 7), (8, 8, 3)).astype(np.float32).copy(), [1, 1], 'wood', rough=1.0)
    mat('metal_dark', (np.broadcast_to(col(52, 50, 46), (256, 256, 3)) *
                       (1 + fbm(256, 256, 2.0, 2, seed=904) * 0.18)[..., None]).astype(np.float32),
        [1, 1], 'metal', rough=0.45, metal=0.7)
    brass = (np.broadcast_to(col(146, 116, 66), (256, 256, 3)) * (1 + fbm(256, 256, 2.2, 2, seed=905) * 0.14)[..., None])
    mat('brass', brass.astype(np.float32), [0.5, 0.5], 'metal', rough=0.38, metal=0.85)
    enamel = (np.broadcast_to(col(196, 195, 186), (512, 512, 3)) *
              (1 + fbm(512, 512, 2.4, 2, seed=906) * 0.03)[..., None]).astype(np.float32)
    add_stains(enamel, 7, (0.15, 0.4), (0.3, 0.75), 907)
    enamel = specks(enamel, 0.9, 908)
    mat('enamel', enamel.astype(np.float32), [1.0, 1.0], 'tile', rough=0.22)
    cab = painted_wood(1024, col(186, 172, 140), 909, chips=0.35)
    c = grime_bottom(cab[0], 0.1, 0.35, 910)
    add_stains(c, 8, (0.1, 0.35), (0.2, 0.55), 911)
    c = specks(c, 0.8, 912)
    mat('cabinet', c.astype(np.float32), [1.2, 1.2], 'wood', nor=normal_from_height(blur(cab[1], 0.8), 1.0), rough=0.45,
        size=1024, nsize=512)
    shade = (np.broadcast_to(col(188, 164, 120), (256, 256, 3)) * detail('rough_linen', 256, 6, 0.9)[..., None])
    shade = shade.astype(np.float32)
    add_stains(shade, 5, (0.2, 0.5), (0.3, 0.7), 913)
    mat('lampshade', shade, [0.5, 0.5], 'fabric', rough=0.9, double_sided=True)
    mat('bulb', np.broadcast_to(col(255, 226, 170), (8, 8, 3)).astype(np.float32).copy(), [1, 1], 'glass',
        rough=0.3, emissive=[1.0, 0.72, 0.42])
    mat('bulb_cold', np.broadcast_to(col(222, 232, 255), (8, 8, 3)).astype(np.float32).copy(), [1, 1], 'glass',
        rough=0.3, emissive=[0.72, 0.82, 1.0])
    bottle = np.broadcast_to(col(52, 72, 40), (64, 64, 3)).astype(np.float32).copy()
    mat('glass_green', bottle, [1, 1], 'glass', rough=0.08)
    brown = np.broadcast_to(col(78, 46, 20), (64, 64, 3)).astype(np.float32).copy()
    mat('glass_brown', brown, [1, 1], 'glass', rough=0.1)
    spines = np.zeros((256, 256, 3), np.float32)
    r = np.random.default_rng(920)
    pal = [(96, 44, 34), (40, 56, 70), (88, 78, 52), (52, 66, 48), (120, 96, 66), (34, 34, 38), (150, 136, 108),
           (92, 60, 40)]
    for i in range(32):
        cc = col(*pal[r.integers(len(pal))])
        spines[:, i * 8:(i + 1) * 8] = cc
        spines[:, i * 8] = cc * 0.5
        for yb in (30, 200):
            spines[yb:yb + 6, i * 8 + 1:(i + 1) * 8] = col(170, 150, 100)
    spines *= (1 + fbm(256, 256, 2.0, 3, seed=921) * 0.14)[..., None]
    mat('books', spines, [1.0, 1.0], 'wood', rough=0.6)
    paper = (np.broadcast_to(col(190, 182, 160), (256, 256, 3)) *
             (1 + fbm(256, 256, 2.2, 2, seed=922) * 0.07)[..., None]).astype(np.float32)
    mat('paper', paper, [1.0, 1.0], 'wood', rough=0.9, double_sided=True)
    plank_cut = painted_wood(512, col(120, 40, 34), 923, chips=0.8)
    mat('paint_red', plank_cut[0], [1.0, 1.0], 'metal', rough=0.4, metal=0.2)


def t_glass():
    S = 512
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S
    edge = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy))
    n = fbm(S, S, 2.2, 3, seed=950)
    n2 = fbm(S, S, 1.0, 50, seed=951)
    a = 0.07 + smooth(0.16, 0.0, edge + n * 0.04) * 0.35 + smooth(0.8, 2.4, n + n2 * 0.5) * 0.25
    a += smooth(2.4, 3.2, n2) * 0.3
    streak = fbm(S, S, 1.8, 4, seed=952, aniso=(1, 0.08))
    a += smooth(0.8, 2.2, streak) * 0.12
    c = np.broadcast_to(col(128, 128, 116), (S, S, 3))
    mat('glass', np.dstack([c, np.clip(a, 0, 0.8)]).astype(np.float32), [1.0, 1.0], 'glass', rough=0.06,
        double_sided=True)


def t_rug():
    img = load(os.path.join(G, 'rug.png'))
    # Rand der Aufnahme leicht beschneiden
    h, w = img.shape[:2]
    img = img[int(h * 0.01):int(h * 0.99), int(w * 0.01):int(w * 0.99)]
    img = np.asarray(Image.fromarray((img * 255).astype(np.uint8)).resize((1024, 704), Image.LANCZOS), np.float32) / 255
    h, w = img.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    edge = np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy))
    n = fbm(h, w, 1.0, 40, seed=960)
    a = smooth(0.0, 9.0, edge + n * 5.0)
    img = dusty_rect(img, 961)
    mat('rug', np.dstack([img, a]).astype(np.float32), [1.0, 1.0], 'fabric', rough=0.98, q=82, alpha='BLEND')


def dusty_rect(c, seed):
    h, w = c.shape[:2]
    m = smooth(0.0, 2.0, fbm(h, w, 2.4, 1, seed=seed)) * 0.45
    return mix(c.astype(np.float32), col(110, 100, 84), m).astype(np.float32)


ALL = [t_wall_cream, t_wall_cream2, t_wall_kitchen, t_wall_bath, t_wall_dark, t_ceiling, t_wall_paper, t_trim,
       t_door_paint, t_wainscot, t_siding, t_floor_wood, t_floor_wood_dark, t_floor_lino, t_floor_checker,
       t_floor_concrete, t_tile_white, t_outdoor, t_ground_overlays, t_fabrics, t_misc, t_glass, t_rug]

if __name__ == '__main__':
    mj = os.path.join(TEX, 'materials.json')
    if os.path.exists(mj):
        materials.update(json.load(open(mj)))
    want = sys.argv[1:]
    for f in ALL:
        if want and f.__name__[2:] not in want:
            continue
        f()
        print(f.__name__, flush=True)
    json.dump(materials, open(mj, 'w'), indent=1)
    print(len(materials), 'materials')
