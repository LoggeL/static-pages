#!/usr/bin/env python3
# Stufe 2: PBR-Texturen (Albedo, Normal OpenGL, ORM) aus den Rohdaten von build.py synthetisieren.
# Alles haengt an der 3D-Position der Texel, UV-Naehte bleiben dadurch unsichtbar.
# Aufruf: python3 textures.py <arbeitsordner> [atlas ...]
import json
import math
import os
import sys
import numpy as np
from PIL import Image, ImageDraw

(ANODIZED, PARKER, POLYMER, RUBBER, BOLT, BRASS, STEEL_DK, GLOVE_KNIT, GLOVE_LEATHER, GLOVE_TPR, VELCRO, JACKET,
 JACKET_CUFF, REFLECTOR, COPPER, INNER, PAINT_WHITE) = range(17)
PAT_NONE, PAT_STIPPLE, PAT_MOLD, PAT_KNURL, PAT_CHECKER, PAT_GRIP_RIFLE, PAT_GRIP_PISTOL = range(7)

F32 = np.float32


# ------------------------------------------------------------------ Rasterung
def rasterize(d, S):
    P, N, UV, C, PT = d['P'].astype(F32), d['N'].astype(F32), d['UV'].astype(np.float64), d['C'], d['PT']
    tri = np.full((S, S), -1, np.int32)
    bary = np.zeros((S, S, 2), F32)
    px = UV[..., 0] * S
    py = (1.0 - UV[..., 1]) * S
    x0 = np.clip(np.floor(px.min(1) - 1).astype(int), 0, S - 1)
    x1 = np.clip(np.ceil(px.max(1) + 1).astype(int), 0, S - 1)
    y0 = np.clip(np.floor(py.min(1) - 1).astype(int), 0, S - 1)
    y1 = np.clip(np.ceil(py.max(1) + 1).astype(int), 0, S - 1)
    score = np.full((S, S), -1e9, F32)
    for k in range(len(P)):
        ax, bx, cx = px[k]
        ay, by, cy = py[k]
        den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(den) < 1e-9:
            continue
        xs = np.arange(x0[k], x1[k] + 1) + 0.5
        ys = np.arange(y0[k], y1[k] + 1) + 0.5
        gx, gy = np.meshgrid(xs, ys)
        w0 = ((by - cy) * (gx - cx) + (cx - bx) * (gy - cy)) / den
        w1 = ((cy - ay) * (gx - cx) + (ax - cx) * (gy - cy)) / den
        w2 = 1 - w0 - w1
        m = np.minimum(np.minimum(w0, w1), w2)
        # Abstand in Pixeln zur naechsten Kante (negativ = ausserhalb)
        area = abs(den)
        h0 = area / max(math.hypot(bx - cx, by - cy), 1e-6)
        h1 = area / max(math.hypot(cx - ax, cy - ay), 1e-6)
        h2 = area / max(math.hypot(ax - bx, ay - by), 1e-6)
        dist = np.minimum(np.minimum(w0 * h0, w1 * h1), w2 * h2)
        inside = np.where(m >= 0, 1.0, dist)
        sel = inside > -0.75
        if not sel.any():
            continue
        iy, ix = np.nonzero(sel)
        yy = iy + y0[k]
        xx = ix + x0[k]
        sc = inside[iy, ix].astype(F32)
        better = sc > score[yy, xx]
        yy, xx, iy, ix = yy[better], xx[better], iy[better], ix[better]
        score[yy, xx] = sc[better]
        tri[yy, xx] = k
        bary[yy, xx, 0] = w0[iy, ix]
        bary[yy, xx, 1] = w1[iy, ix]
    idx = np.nonzero(tri.ravel() >= 0)[0]
    t = tri.ravel()[idx]
    b0 = bary[..., 0].ravel()[idx]
    b1 = bary[..., 1].ravel()[idx]
    b0 = np.clip(b0, 0, 1)
    b1 = np.clip(b1, 0, 1)
    b2 = np.clip(1 - b0 - b1, 0, 1)
    s = b0 + b1 + b2
    b0, b1, b2 = b0 / s, b1 / s, b2 / s
    pos = P[t, 0] * b0[:, None] + P[t, 1] * b1[:, None] + P[t, 2] * b2[:, None]
    nor = N[t, 0] * b0[:, None] + N[t, 1] * b1[:, None] + N[t, 2] * b2[:, None]
    nor /= np.linalg.norm(nor, axis=1, keepdims=True) + 1e-9
    # Tangentenraum je Dreieck: Richtung wachsender u bzw. v (v nach oben = OpenGL)
    e1 = P[:, 1] - P[:, 0]
    e2 = P[:, 2] - P[:, 0]
    du1 = (UV[:, 1] - UV[:, 0]).astype(F32)
    du2 = (UV[:, 2] - UV[:, 0]).astype(F32)
    det = du1[:, 0] * du2[:, 1] - du2[:, 0] * du1[:, 1]
    det = np.where(np.abs(det) < 1e-12, 1e-12, det)
    T = (e1 * du2[:, 1:2] - e2 * du1[:, 1:2]) / det[:, None]
    B = (e2 * du1[:, 0:1] - e1 * du2[:, 0:1]) / det[:, None]
    T = T[t]
    B = B[t]
    T -= nor * np.sum(T * nor, 1, keepdims=True)
    T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9
    hand = np.sign(np.sum(np.cross(nor, T) * B, 1, keepdims=True))
    hand[hand == 0] = 1
    B = np.cross(nor, T) * hand
    # Texeldichte (px/mm)
    world = 0.5 * np.linalg.norm(np.cross(e1, e2), axis=1).sum()
    uvarea = 0.5 * np.abs(det).sum() * S * S
    density = math.sqrt(uvarea / max(world, 1e-6))
    return dict(idx=idx, p=pos, n=nor, t=T.astype(F32), b=B.astype(F32), c=C[t].astype(np.int16),
                pat=PT[t].astype(np.int16), ob=d['OB'][t], density=density)


# ------------------------------------------------------------------ Rauschen mit Gradient
_rng = np.random.default_rng(11)
_L = _rng.random((64, 64, 64)).astype(F32).ravel()


def vnoise(p, scale, seed=0):
    """Wertrauschen mit Wellenlaenge scale (mm). -> (wert in [-1,1], gradient pro mm)."""
    f = 1.0 / scale
    q = p * f + np.array([seed * 17.31, seed * 5.77, seed * 11.13], F32)
    i = np.floor(q).astype(np.int32)
    r = q - i
    u = r * r * (3 - 2 * r)
    du = 6 * r * (1 - r)
    i0 = i & 63
    i1 = (i + 1) & 63
    x0, y0, z0 = i0[:, 0] * 4096, i0[:, 1] * 64, i0[:, 2]
    x1, y1, z1 = i1[:, 0] * 4096, i1[:, 1] * 64, i1[:, 2]
    c000 = _L[x0 + y0 + z0]
    c100 = _L[x1 + y0 + z0]
    c010 = _L[x0 + y1 + z0]
    c110 = _L[x1 + y1 + z0]
    c001 = _L[x0 + y0 + z1]
    c101 = _L[x1 + y0 + z1]
    c011 = _L[x0 + y1 + z1]
    c111 = _L[x1 + y1 + z1]
    ux, uy, uz = u[:, 0], u[:, 1], u[:, 2]
    k1 = c100 - c000
    k2 = c010 - c000
    k3 = c001 - c000
    k4 = c000 - c100 - c010 + c110
    k5 = c000 - c010 - c001 + c011
    k6 = c000 - c100 - c001 + c101
    k7 = -c000 + c100 + c010 - c110 + c001 - c101 - c011 + c111
    v = c000 + k1 * ux + k2 * uy + k3 * uz + k4 * ux * uy + k5 * uy * uz + k6 * uz * ux + k7 * ux * uy * uz
    g = np.empty_like(p)
    g[:, 0] = du[:, 0] * (k1 + k4 * uy + k6 * uz + k7 * uy * uz)
    g[:, 1] = du[:, 1] * (k2 + k5 * uz + k4 * ux + k7 * uz * ux)
    g[:, 2] = du[:, 2] * (k3 + k6 * ux + k5 * uy + k7 * ux * uy)
    return v * 2 - 1, g * (2 * f)


def fbm(p, scale, octaves=3, seed=0, gain=0.55):
    v = np.zeros(len(p), F32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        n, _ = vnoise(p, scale / (2 ** o), seed + o * 3)
        v += n * amp
        tot += amp
        amp *= gain
    return v / tot


_J = _rng.random((64, 64, 64, 3)).astype(F32).reshape(-1, 3)


def worley(p, cell, seed=0):
    """-> F1, F2 (in Zellen), Vektor zum naechsten Punkt (Zellen)."""
    q = p / cell + seed * 3.71
    base = np.floor(q).astype(np.int32)
    n = len(p)
    f1 = np.full(n, 9.0, F32)
    f2 = np.full(n, 9.0, F32)
    vec = np.zeros((n, 3), F32)
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1):
            for dz in (-1, 0, 1):
                c = base + np.array([dx, dy, dz], np.int32)
                w = c & 63
                pt = c + _J[w[:, 0] * 4096 + w[:, 1] * 64 + w[:, 2]]
                diff = q - pt
                d = np.sqrt(np.einsum('ij,ij->i', diff, diff))
                closer = d < f1
                f2 = np.where(closer, f1, np.minimum(f2, d))
                vec[closer] = diff[closer]
                f1 = np.where(closer, d, f1)
    return f1, f2, vec


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ Linienabstaende
class Grid:
    """Raeumlicher Index der Texel fuer Abstandsabfragen zu Strecken."""

    def __init__(self, p, cell=3.0):
        self.p = p
        self.cell = cell
        self.lo = p.min(0) - 10
        k = np.floor((p - self.lo) / cell).astype(np.int64)
        self.dims = k.max(0) + 8
        key = (k[:, 0] * self.dims[1] + k[:, 1]) * self.dims[2] + k[:, 2]
        self.order = np.argsort(key, kind='stable')
        self.keys, self.start = np.unique(key[self.order], return_index=True)
        self.end = np.append(self.start[1:], len(p))

    def candidates(self, lo, hi):
        a = np.maximum(np.floor((lo - self.lo) / self.cell).astype(np.int64), 0)
        b = np.minimum(np.floor((hi - self.lo) / self.cell).astype(np.int64), self.dims - 1)
        if np.any(b < a):
            return np.empty(0, np.int64)
        out = []
        for i in range(a[0], b[0] + 1):
            for j in range(a[1], b[1] + 1):
                base = (i * self.dims[1] + j) * self.dims[2]
                s = np.searchsorted(self.keys, base + a[2])
                e = np.searchsorted(self.keys, base + b[2], side='right')
                if e > s:
                    out.append(self.order[self.start[s]:self.end[e - 1]])
        return np.concatenate(out) if out else np.empty(0, np.int64)


def segments_distance(grid, segs, radius, weights=None, arclen=None):
    """Naechste Strecke je Texel: Abstand, Richtung vom Fusspunkt, Gewicht, Bogenlaenge."""
    p = grid.p
    n = len(p)
    dist = np.full(n, radius, F32)
    away = np.zeros((n, 3), F32)
    w = np.zeros(n, F32)
    s = np.zeros(n, F32)
    for k, (a, b) in enumerate(segs):
        c = grid.candidates(np.minimum(a, b) - radius, np.maximum(a, b) + radius)
        if not len(c):
            continue
        q = p[c]
        ab = b - a
        l2 = float(ab @ ab)
        t = np.clip((q - a) @ ab / max(l2, 1e-9), 0, 1)
        diff = q - (a + t[:, None] * ab)
        d = np.sqrt(np.einsum('ij,ij->i', diff, diff))
        better = d < dist[c]
        ci = c[better]
        dist[ci] = d[better]
        away[ci] = diff[better] / (d[better, None] + 1e-6)
        if weights is not None:
            w[ci] = weights[k]
        if arclen is not None:
            s[ci] = arclen[k] + t[better] * math.sqrt(l2)
    return dist, away, w, s


# ------------------------------------------------------------------ Hilfen
def srgb(r, g, b):
    return np.array([r, g, b], F32) / 255.0


class Mat:
    def __init__(self, n):
        self.col = np.zeros((n, 3), F32)
        self.rough = np.full(n, 0.5, F32)
        self.metal = np.zeros(n, F32)
        self.grad = np.zeros((n, 3), F32)   # Gradient der Hoehe (mm/mm)

    def set(self, i, col, rough, metal):
        self.col[i] = col
        self.rough[i] = rough
        self.metal[i] = metal

    def blend(self, i, mask, col=None, rough=None, metal=None):
        m = mask[:, None]
        if col is not None:
            self.col[i] = self.col[i] * (1 - m) + np.asarray(col, F32) * m
        if rough is not None:
            self.rough[i] = self.rough[i] * (1 - mask) + rough * mask
        if metal is not None:
            self.metal[i] = self.metal[i] * (1 - mask) + metal * mask


def bump(m, i, p, scale, amp, seed=0, density=3.0):
    """Rauschkorn in die Hoehe; unterhalb der Texelaufloesung abgeschwaecht."""
    fade = min(1.0, max(0.0, (scale * density - 1.0) / 1.5))
    if fade <= 0:
        return
    _, g = vnoise(p, scale, seed)
    m.grad[i] += g * (amp * fade)


# Eigene Strichschrift fuer Gravuren (Raster 4 x 6, y nach unten); keine Fremdschrift in den Texturen.
GLYPHS = {
    'A': '06 02 20 42 46|04 44', 'B': '00 06|00 30 41 42 33 03|33 44 45 36 06', 'C': '41 30 10 01 05 16 36 45',
    'E': '40 00 06 46|03 33', 'F': '40 00 06|03 33', 'I': '00 06', 'K': '00 06|40 04|13 46', 'L': '00 06 46',
    'M': '06 00 23 40 46', 'N': '06 00 46 40', 'O': '10 30 41 45 36 16 05 01 10', 'P': '06 00 30 41 42 33 03',
    'R': '06 00 30 41 42 33 03|23 46', 'S': '41 30 10 01 02 13 33 44 45 36 16 05', 'T': '00 40|20 26',
    'U': '00 05 16 36 45 40', 'V': '00 26 40', 'x': '02 36|32 06', '0': '10 30 41 45 36 16 05 01 10',
    '1': '11 20 26', '2': '01 10 30 41 42 06 46', '3': '00 40 22 32 43 45 36 16 05', '4': '36 30 04 44',
    '5': '40 00 02 32 43 45 36 16 05', '6': '30 11 03 05 16 36 45 44 33 03', '7': '00 40 16',
    '9': '43 13 02 01 10 30 41 43 35 16', '-': '03 33', '.': '06 06', ' ': '',
}
ADVANCE = {'I': 0.0, '1': 2.0, 'x': 3.0, '-': 3.0, '.': 0.0, ' ': 1.0}


def text_bitmap(text, h=64):
    ss = 4
    uy = h * ss / 6.0          # Rastereinheit senkrecht
    ux = uy * 0.74             # schmal laufend
    wid = max(2, int(h * ss * 0.13))
    pad = wid
    total = sum(ADVANCE.get(ch, 4.0) * ux + 1.7 * ux for ch in text) - 1.7 * ux
    im = Image.new('L', (int(total + 2 * pad), int(6 * uy + 2 * pad)), 0)
    dr = ImageDraw.Draw(im)
    x = pad
    for ch in text:
        for line in GLYPHS[ch].split('|'):
            pts = [(x + int(t[0]) * ux, pad + int(t[1]) * uy) for t in line.split()]
            if len(pts) > 1:
                dr.line(pts, fill=255, width=wid, joint='curve')
            for px, py in pts[:1] + pts[-1:]:
                dr.ellipse((px - wid / 2, py - wid / 2, px + wid / 2, py + wid / 2), fill=255)
        x += ADVANCE.get(ch, 4.0) * ux + 1.7 * ux
    im = im.resize((max(1, im.width // ss), max(1, im.height // ss)), Image.LANCZOS)
    return np.asarray(im, F32) / 255.0


def sample(img, u, v):
    h, w = img.shape[:2]
    x = np.clip(u * w - 0.5, 0, w - 1.001)
    y = np.clip(v * h - 0.5, 0, h - 1.001)
    ix, iy = x.astype(int), y.astype(int)
    fx, fy = x - ix, y - iy
    return ((img[iy, ix] * (1 - fx) + img[iy, ix + 1] * fx) * (1 - fy) +
            (img[iy + 1, ix] * (1 - fx) + img[iy + 1, ix + 1] * fx) * fy)


# ------------------------------------------------------------------ Waffenmaterialien
def weapon_materials(r, meta, d, ao, rng):
    p, n, c, pat = r['p'], r['n'], r['c'], r['pat']
    N = len(p)
    dens = r['density']
    m = Mat(N)
    grid = Grid(p)
    names = meta['objects']
    big = fbm(p, 55, 3, 1)
    med = fbm(p, 14, 3, 2)
    fine = fbm(p, 2.4, 3, 3)
    chip, _ = vnoise(p, 0.9, 4)

    # Grundmaterialien
    base = {
        ANODIZED: (srgb(44, 44, 46), 0.46, 0.85),
        PARKER: (srgb(58, 56, 54), 0.58, 0.9),
        POLYMER: (srgb(33, 33, 35), 0.56, 0.0),
        RUBBER: (srgb(23, 23, 24), 0.82, 0.0),
        BOLT: (srgb(132, 126, 116), 0.34, 1.0),
        BRASS: (srgb(196, 158, 92), 0.30, 1.0),
        STEEL_DK: (srgb(40, 41, 45), 0.36, 0.92),
        REFLECTOR: (srgb(214, 216, 218), 0.14, 1.0),
        COPPER: (srgb(168, 104, 74), 0.34, 1.0),
        INNER: (srgb(7, 7, 7), 0.9, 0.0),
        PAINT_WHITE: (srgb(205, 214, 190), 0.45, 0.0),
    }
    for cls, (col, rough, metal) in base.items():
        i = np.nonzero(c == cls)[0]
        if len(i):
            m.set(i, col, rough, metal)
    # Magazin leicht anders getoentes Polymer
    mag_ids = [k for k, nm in enumerate(names) if nm.startswith(('magbody', 'magrib', 'magband', 'magfloor',
                                                                 'magcollar', 'maglip'))]
    i = np.nonzero(np.isin(r['ob'], mag_ids) & (c == POLYMER))[0]
    if len(i):
        m.col[i] = srgb(43, 42, 39)
        m.rough[i] = 0.52

    metal_mask = np.isin(c, (ANODIZED, PARKER, STEEL_DK))
    poly_mask = np.isin(c, (POLYMER, RUBBER))
    # Farb- und Glanzschwankung
    m.col *= (1 + 0.10 * med + 0.05 * fine)[:, None]
    m.rough += 0.07 * med + 0.035 * fine

    # Oberflaechenkorn
    i = np.nonzero(c == ANODIZED)[0]
    bump(m, i, p[i], 0.9, 0.014, 5, dens)
    i = np.nonzero(c == STEEL_DK)[0]
    bump(m, i, p[i], 0.9, 0.009, 6, dens)
    i = np.nonzero(c == PARKER)[0]
    bump(m, i, p[i], 0.95, 0.03, 7, dens)
    i = np.nonzero(c == RUBBER)[0]
    bump(m, i, p[i], 0.9, 0.03, 8, dens)
    i = np.nonzero((c == POLYMER) & (pat != PAT_STIPPLE))[0]
    bump(m, i, p[i], 1.05, 0.042, 9, dens)
    # Drehriefen auf blankem Stahl
    i = np.nonzero(np.isin(c, (BOLT, BRASS)))[0]
    if len(i):
        q = p[i] * np.array([0.15, 1.0, 0.15], F32)
        v, g = vnoise(q, 0.8, 10)
        m.grad[i] += g * np.array([0.15, 1.0, 0.15], F32) * 0.006
        m.rough[i] += 0.07 * v

    # Punktstruktur (Griffe, Magazinbaender)
    st = pat == PAT_STIPPLE
    gr = (pat == PAT_GRIP_RIFLE)
    if gr.any():
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        side = (np.abs(n[:, 0]) > 0.55) & (z < -10) & (z > -86)
        fb = (np.abs(n[:, 1]) > 0.75) & (z < -26) & (z > -88)
        st = st | (gr & (side | fb))
    gp = (pat == PAT_GRIP_PISTOL)
    if gp.any():
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        yc = -3.0 + np.minimum(z, 4.0) * math.tan(math.radians(18.5))
        side = (np.abs(n[:, 0]) > 0.75) & (z < -7) & (z > -73) & (np.abs(y - yc) < 17.5)
        fb = (np.abs(n[:, 1]) > 0.75) & (z < -18) & (z > -73)
        st = st | (gp & (side | fb))
    i = np.nonzero(st)[0]
    if len(i):
        cell = max(1.25, 3.2 / dens)
        f1, _, vec = worley(p[i], cell, 2)
        hh = 0.24
        # Kuppen: h = hh * (1 - (f1/0.55)^2)
        inside = f1 < 0.55
        g = np.where(inside[:, None], -2 * hh * vec / (0.55 ** 2 * cell), 0).astype(F32)
        m.grad[i] += g
        dome = np.where(inside, 1 - (f1 / 0.55) ** 2, 0)
        m.col[i] *= (0.86 + 0.3 * dome)[:, None]
        m.rough[i] += 0.08 - 0.12 * dome
    # Gussform-Vertiefungen an den Griffrandern
    for kind, pitch, depth in ((PAT_KNURL, 1.7, 0.2), (PAT_CHECKER, 1.5, 0.16)):
        i = np.nonzero(pat == kind)[0]
        if not len(i):
            continue
        q = p[i]
        nn = np.abs(n[i])
        ax = np.argmax(nn, 1)
        a = np.where(ax == 0, q[:, 1], q[:, 0])
        b = np.where(ax == 2, q[:, 1], q[:, 2])
        da = np.zeros_like(q)
        db = np.zeros_like(q)
        da[ax == 0, 1] = 1
        da[ax != 0, 0] = 1
        db[ax == 2, 1] = 1
        db[ax != 2, 2] = 1
        if kind == PAT_KNURL:
            # Rautenraendel um die Zylinderachse: Querrichtung aus Umfangslage
            a, b = q[:, 1], q[:, 0] * 0.72 + q[:, 2] * 0.72
            da = np.tile(np.array([0, 1, 0], F32), (len(q), 1))
            db = np.tile(np.array([0.72, 0, 0.72], F32), (len(q), 1))
            u1, u2 = (a + b) * math.pi / pitch, (a - b) * math.pi / pitch
            d1, d2 = (da + db) * (math.pi / pitch), (da - db) * (math.pi / pitch)
        else:
            u1, u2 = a * math.pi / pitch, b * math.pi / pitch
            d1, d2 = da * (math.pi / pitch), db * (math.pi / pitch)
        s1, s2 = np.sin(u1), np.sin(u2)
        h = np.abs(s1 * s2)
        g1 = np.sign(s1) * np.cos(u1) * np.abs(s2)
        g2 = np.sign(s2) * np.cos(u2) * np.abs(s1)
        m.grad[i] += (d1 * g1[:, None] + d2 * g2[:, None]) * depth
        m.col[i] *= (0.8 + 0.34 * h)[:, None]
        m.rough[i] -= 0.07 * h

    # ---- Kantenabrieb
    E = d['E']
    segs = [(e[0:3], e[3:6]) for e in E]
    ed, _, ew, _ = segments_distance(grid, segs, 3.0, weights=E[:, 6])
    edge = smooth(1.5, 0.35, ed)
    patchy = smooth(-0.25, 0.45, big * 0.8 + med * 0.7)
    wear = smooth(0.52, 0.86, edge * (0.50 + 0.50 * patchy) + 0.30 * fine + 0.20 * chip + 0.10 * big - 0.02)
    wear *= np.clip(ew, 0, 1) * smooth(0.25, 0.7, ao)
    soft = smooth(2.8, 0.4, ed) * np.clip(ew, 0, 1) * (0.35 + 0.65 * patchy)
    for cls, col, rough, metal, amt in ((ANODIZED, srgb(150, 146, 140), 0.33, 1.0, 0.9),
                                        (STEEL_DK, srgb(150, 148, 146), 0.28, 1.0, 0.9),
                                        (PARKER, srgb(128, 122, 114), 0.36, 1.0, 0.8),
                                        (POLYMER, srgb(70, 69, 68), 0.40, 0.0, 0.6),
                                        (RUBBER, srgb(54, 52, 50), 0.7, 0.0, 0.5),
                                        (BOLT, srgb(190, 184, 172), 0.24, 1.0, 0.7)):
        i = np.nonzero(c == cls)[0]
        if not len(i):
            continue
        m.blend(i, soft[i] * 0.22, col=col, rough=rough)
        m.blend(i, wear[i] * amt, col=col, rough=rough, metal=metal)

    # ---- Kratzer
    area_idx = np.nonzero(np.isin(c, (ANODIZED, PARKER, STEEL_DK, POLYMER)))[0]
    if len(area_idx):
        count = int(min(900, 120 + len(area_idx) / 2600))
        sa, sb, sw, sk = [], [], [], []
        picks = rng.choice(area_idx, count)
        for q in picks:
            t = r['t'][q] * rng.normal() + r['b'][q] * rng.normal() + np.array([0, 0.8, 0], F32) * rng.normal()
            t -= n[q] * (t @ n[q])
            t /= np.linalg.norm(t) + 1e-6
            ln = float(rng.uniform(1.0, 6) if rng.random() < 0.85 else rng.uniform(8, 26))
            a = p[q] - t * ln / 2
            bend = np.cross(n[q], t) * rng.uniform(-0.8, 0.8)
            mid = p[q] + bend.astype(F32)
            b2 = p[q] + t * ln / 2
            wd = float(rng.uniform(0.07, 0.17))
            k = float(rng.uniform(0.15, 0.75))
            for u, v in ((a, mid), (mid, b2)):
                sa.append(u.astype(F32))
                sb.append(v.astype(F32))
                sw.append(wd)
                sk.append(k)
        wdt = np.array(sw, F32)
        # Breite und Staerke je Strecke getrennt abfragen
        sd, away, idxw, _ = segments_distance(grid, list(zip(sa, sb)), 0.7, weights=np.arange(1, len(sa) + 1, dtype=F32))
        sid = idxw.astype(np.int64) - 1
        has = sid >= 0
        width = np.where(has, wdt[np.clip(sid, 0, None)], 0.1)
        width = np.maximum(width, 0.55 / dens)
        strength = np.where(has, np.array(sk, F32)[np.clip(sid, 0, None)], 0)
        sm = np.clip(1 - sd / width, 0, 1) * strength * (np.abs(n[:, :]).max(1) > 0)
        i = np.nonzero((sm > 0.01) & metal_mask)[0]
        m.blend(i, np.clip(sm[i] * 0.9, 0, 1), col=srgb(140, 137, 132), rough=0.3)
        i = np.nonzero((sm > 0.01) & poly_mask)[0]
        m.blend(i, sm[i] * 0.7, col=srgb(84, 82, 80), rough=0.42)
        i = np.nonzero(sm > 0.01)[0]
        m.grad[i] += away[i] * ((0.035 * strength[i] / width[i]) * (sd[i] < width[i]))[:, None]

    # ---- Wischspuren und Fingerabdruecke
    smudge = smooth(0.12, 0.6, fbm(p, 23, 4, 20)) * (0.5 + 0.5 * smooth(-0.3, 0.3, fbm(p, 5, 2, 21)))
    i = np.nonzero(metal_mask | poly_mask)[0]
    m.rough[i] -= 0.13 * smudge[i]
    m.col[i] *= (1 + 0.07 * smudge[i])[:, None]
    cand = np.nonzero((metal_mask | poly_mask) & (ao > 0.75))[0]
    if len(cand):
        for q in rng.choice(cand, int(min(46, 6 + len(cand) / 60000))):
            c0 = p[q]
            c_idx = grid.candidates(c0 - 9, c0 + 9)
            if not len(c_idx):
                continue
            rel = p[c_idx] - c0
            tt = r['t'][q]
            bb = r['b'][q]
            u = rel @ tt
            v = rel @ bb
            hgt = rel @ n[q]
            ang = rng.uniform(0, math.pi)
            uu = u * math.cos(ang) + v * math.sin(ang)
            vv = -u * math.sin(ang) + v * math.cos(ang)
            rr = np.sqrt((uu / 6.0) ** 2 + (vv / 8.5) ** 2)
            msk = smooth(1.0, 0.55, rr) * (np.abs(hgt) < 2.5) * (np.sum(n[c_idx] * n[q], 1) > 0.6)
            warp, _ = vnoise(p[c_idx], 4.0, 25)
            ridges = 0.5 + 0.5 * np.sin((np.sqrt((uu * 1.25) ** 2 + (vv + 3) ** 2) + warp * 0.9) * 2 * math.pi / max(0.85, 2.6 / dens))
            f = msk * smooth(0.35, 0.75, ridges)
            m.rough[c_idx] -= 0.17 * f
            m.col[c_idx] *= (1 + 0.16 * f)[:, None]

    # ---- Schmutz in Ecken, Staub
    cav = smooth(0.78, 0.38, ao)
    dust_n = fbm(p, 3.5, 3, 30)
    dust = np.clip(cav * smooth(-0.15, 0.5, dust_n + med * 0.5) * 0.7, 0, 1)
    up = smooth(0.6, 0.95, n[:, 2]) * smooth(0.18, 0.6, fbm(p, 9, 3, 31)) * 0.22
    sp, _ = vnoise(p, 0.8, 32)
    speck = smooth(0.62, 0.86, sp) * smooth(0.0, 0.5, fbm(p, 18, 2, 33)) * 0.5
    dust = np.clip(dust + up + speck * (n[:, 2] > -0.2), 0, 0.85)
    i = np.nonzero((dust > 0.01) & (c != INNER) & (c != REFLECTOR))[0]
    m.blend(i, dust[i], col=srgb(106, 94, 76), rough=0.9, metal=0.0)
    m.col *= (1 - 0.38 * (1 - ao))[:, None]
    return m


def apply_markings(m, r, meta):
    p, n = r['p'], r['n']
    colors = {'white': (srgb(198, 198, 192), 0.5, 0.0), 'red': (srgb(165, 36, 28), 0.45, 0.0),
              'engrave': (srgb(120, 117, 110), 0.45, 0.7)}
    for text, side, y0, z0, h, col in meta.get('markings', []):
        bmp = text_bitmap(text)
        w = h * bmp.shape[1] / bmp.shape[0]
        u = (p[:, 1] - y0) * side / w + 0.5
        v = (z0 - p[:, 2]) / h + 0.5
        i = np.nonzero((n[:, 0] * side > 0.8) & (u > 0) & (u < 1) & (v > 0) & (v < 1) & (np.abs(p[:, 0]) > 10))[0]
        if not len(i):
            continue
        a = sample(bmp, u[i], v[i]).astype(F32)
        c, rough, metal = colors[col]
        m.blend(i, a * 0.92, col=c, rough=rough, metal=metal)
    # Punkte der Sicherung
    for (y, z, col) in ((16.5, 36.0, 'white'), (-17.0, 33.0, 'red'), (-12.0, 20.0, 'red')):
        if not meta.get('markings') or meta['markings'][0][0] != 'SAFE':
            break
        d = np.hypot(p[:, 1] - y, p[:, 2] - z)
        i = np.nonzero((n[:, 0] < -0.8) & (d < 1.5) & (p[:, 0] < -10))[0]
        if len(i):
            m.blend(i, smooth(1.4, 0.9, d[i]), col=colors[col][0], rough=0.45, metal=0.0)


# ------------------------------------------------------------------ Arme
def arm_materials(r, meta, d, ao, rng):
    p, n, c = r['p'], r['n'], r['c']
    N = len(p)
    dens = r['density']
    m = Mat(N)
    grid = Grid(p, 4.0)
    wrist = np.array(meta['wrist'], F32)
    names = meta['objects']
    big = fbm(p, 90, 3, 1)
    med = fbm(p, 22, 3, 2)
    fine = fbm(p, 3.0, 3, 3)
    chip, _ = vnoise(p, 1.1, 4)

    # ---- Handschuhregionen: welcher Finger, Handflaeche oder Ruecken, Fingerkuppe
    fing = list(meta['joints'].keys())
    best = np.full(N, 1e9, F32)
    fid = np.zeros(N, np.int8)
    along = np.zeros(N, F32)
    tipd = np.full(N, 1e9, F32)
    axisvec = np.zeros((N, 3), F32)
    for k, f in enumerate(fing):
        J = np.array(meta['joints'][f], F32)
        R = meta['radii'][f]
        acc = 0.0
        for s in range(3):
            a, b = J[s], J[s + 1]
            ab = b - a
            ln = float(np.linalg.norm(ab))
            t = np.clip((p - a) @ ab / (ln * ln), 0, 1)
            diff = p - (a + t[:, None] * ab)
            dd = np.sqrt(np.einsum('ij,ij->i', diff, diff)) - (R[s] * (1 - t) + R[s + 1] * t)
            if s == 0 and f == 'thumb':
                dd += 2.0
            better = dd < best
            best = np.where(better, dd, best)
            fid[better] = k
            along[better] = acc + t[better] * ln
            axisvec[better] = (ab / ln)
            acc += ln
        tipd = np.minimum(tipd, np.linalg.norm(p - (J[3] - (J[3] - J[2]) * 0.25), axis=1))
    dors = np.array([meta['dorsal'][f] for f in fing], F32)
    facing = np.einsum('ij,ij->i', n, dors[fid])
    rel = p - wrist
    is_glove = c == GLOVE_KNIT
    warp = fbm(p, 9, 2, 40)
    leather = is_glove & ((facing < -0.25 + warp * 0.12) | (tipd < 12.5 + warp * 2.0))
    # Daumen-Zeigefinger-Sattel
    leather |= is_glove & (np.linalg.norm(rel - np.array([-33, 66, -10], F32), axis=1) < 17 + warp * 3)
    c = c.copy()
    c[leather] = GLOVE_LEATHER

    base = {
        GLOVE_KNIT: (srgb(44, 45, 47), 0.86, 0.0),
        GLOVE_LEATHER: (srgb(38, 35, 31), 0.55, 0.0),
        GLOVE_TPR: (srgb(28, 29, 30), 0.55, 0.0),
        VELCRO: (srgb(31, 31, 33), 0.96, 0.0),
        JACKET: (srgb(60, 63, 57), 0.84, 0.0),
        JACKET_CUFF: (srgb(46, 48, 45), 0.88, 0.0),
    }
    for cls, (col, rough, metal) in base.items():
        i = np.nonzero(c == cls)[0]
        if len(i):
            m.set(i, col, rough, metal)
    m.col *= (1 + 0.14 * med + 0.08 * fine + 0.10 * big)[:, None]
    m.rough += 0.06 * med

    jacket = np.isin(c, (JACKET, JACKET_CUFF))
    glove = np.isin(c, (GLOVE_KNIT, GLOVE_LEATHER, GLOVE_TPR))
    # Gewebe
    i = np.nonzero(c == GLOVE_KNIT)[0]
    if len(i):
        per = max(1.25, 3.0 / dens)
        k = 2 * math.pi / per
        q = p[i]
        w1, _ = vnoise(q, 5.0, 41)
        a = (q[:, 0] + q[:, 1] * 0.35 + w1 * 0.5) * k
        b = (q[:, 1] - q[:, 0] * 0.35 + q[:, 2] * 0.7 + w1 * 0.5) * k
        h = np.sin(a) * np.sin(b)
        g = np.zeros_like(q)
        da = np.array([1, 0.35, 0], F32) * k
        db = np.array([-0.35, 1, 0.7], F32) * k
        g += da[None, :] * (np.cos(a) * np.sin(b))[:, None]
        g += db[None, :] * (np.sin(a) * np.cos(b))[:, None]
        m.grad[i] += g * 0.045
        m.col[i] *= (1 + 0.12 * h)[:, None]
    i = np.nonzero(c == GLOVE_LEATHER)[0]
    if len(i):
        cell = max(1.5, 4.0 / dens)
        f1, f2, vec = worley(p[i], cell, 5)
        crease = np.clip(1 - (f2 - f1) / 0.22, 0, 1)
        m.grad[i] += vec / (f1[:, None] + 1e-5) * (0.07 * (1 - crease) * (-1) / cell)[:, None] * (f1 < 0.9)[:, None]
        m.col[i] *= (1 - 0.18 * crease)[:, None]
        m.rough[i] += 0.14 * crease
        bump(m, i, p[i], 0.9, 0.02, 42, dens)
        # abgegriffene Stellen
        wornm = smooth(-0.05, 0.5, fbm(p[i], 16, 3, 43) + 0.15 * big[i])
        m.blend(i, wornm * (1 - crease) * 0.55, col=srgb(70, 62, 52), rough=0.4)
    i = np.nonzero(c == GLOVE_TPR)[0]
    if len(i):
        bump(m, i, p[i], 0.9, 0.018, 44, dens)
        scuff = smooth(0.1, 0.55, fbm(p[i], 7, 4, 45))
        m.blend(i, scuff * 0.45, col=srgb(78, 76, 72), rough=0.68)
    i = np.nonzero(c == VELCRO)[0]
    if len(i):
        bump(m, i, p[i], max(0.9, 3.0 / dens), 0.14, 46, dens)
        v, _ = vnoise(p[i], max(0.9, 2.6 / dens), 47)
        m.col[i] *= (1 + 0.35 * v)[:, None]
    i = np.nonzero(jacket)[0]
    if len(i):
        q = p[i]
        w1, _ = vnoise(q, 11.0, 50)
        # Koper: feine Diagonalrippen
        per = max(1.7, 3.2 / dens)
        k = 2 * math.pi / per
        a = (q[:, 1] + q[:, 0] * 0.8 + q[:, 2] * 0.8 + w1 * 1.6) * k
        g = np.array([0.8, 1.0, 0.8], F32)[None, :] * (np.cos(a) * k * 0.03)[:, None]
        m.col[i] *= (1 + 0.07 * np.sin(a))[:, None]
        # Ripstop-Gitter
        cell = 7.0
        for ax_i, ax in enumerate((np.array([0.707, 0, 0.707], F32), np.array([0, 1, 0], F32))):
            u = (q @ ax + w1 * 1.2) / cell
            du = (u - np.floor(u + 0.5)) * cell
            wl = max(0.45, 1.1 / dens)
            line = np.exp(-(du / wl) ** 2)
            g += ax[None, :] * (-2 * du / (wl * wl) * line * 0.055)[:, None]
            m.col[i] *= (1 + 0.045 * line)[:, None]
        m.grad[i] += g
        bump(m, i, q, 5.5, 0.22, 51, dens)
        bump(m, i, q * np.array([1.0, 2.8, 1.0], F32), 7.0, 0.20, 52, dens)
        bump(m, i, q, 1.3, 0.03, 53, dens)
        # Ausbleichen auf der Oberseite, Staub, Schlammspritzer
        fade = smooth(-0.1, 0.6, fbm(q, 60, 3, 54)) * smooth(-0.3, 0.9, n[i][:, 2])
        m.blend(i, fade * 0.35, col=srgb(88, 88, 78))
        dirt = smooth(0.12, 0.55, fbm(q, 34, 4, 55) + 0.2 * fine[i])
        m.blend(i, dirt * 0.55, col=srgb(96, 82, 62), rough=0.95)
        mud, _ = vnoise(q, 3.5, 56)
        spl = smooth(0.45, 0.75, mud) * smooth(0.05, 0.4, fbm(q, 40, 2, 57))
        m.blend(i, spl * 0.6, col=srgb(60, 48, 34), rough=0.8)

    # Staub auf den Handschuhen
    dn = smooth(0.1, 0.6, fbm(p, 13, 4, 60) + 0.25 * fine)
    i = np.nonzero(glove | (c == VELCRO))[0]
    m.blend(i, dn[i] * 0.28 * (c[i] != GLOVE_TPR) + dn[i] * 0.12, col=srgb(110, 96, 76), rough=0.95)

    # ---- Naehte mit Stichen
    segs, arc = [], []
    for line in meta['seams']:
        s = 0.0
        for a, b in zip(line, line[1:]):
            a = np.array(a, F32)
            b = np.array(b, F32)
            segs.append((a, b))
            arc.append(s)
            s += float(np.linalg.norm(b - a))
    sd, away, _, sa = segments_distance(grid, segs, 4.0, arclen=np.array(arc, F32))
    wpx = 1.0 / dens
    gw = max(0.36, 0.7 * wpx)
    # Rille und beidseitige Wuelste
    i = np.nonzero(sd < 3.9)[0]
    d_ = sd[i]
    groove = np.exp(-(d_ / gw) ** 2)
    welt = np.exp(-((d_ - 1.25) / 0.7) ** 2)
    amp = np.where(jacket[i], 1.5, 1.0).astype(F32)
    dh = (0.22 * 2 * d_ / (gw * gw) * groove - 0.11 * 2 * (d_ - 1.25) / (0.7 * 0.7) * welt) * amp
    m.grad[i] += away[i] * dh[:, None]
    m.col[i] *= (1 - 0.35 * groove)[:, None]
    for off in (1.25, 2.5):
        sw = max(0.26, 0.6 * wpx)
        on = (np.mod(sa[i] + off, 2.7) < 1.9).astype(F32)
        mask = np.exp(-((d_ - off) / sw) ** 2) * on * (1.0 if off < 2 else 0.0 + jacket[i])
        thread = np.where(jacket[i][:, None], srgb(104, 104, 92), srgb(84, 80, 72))
        m.col[i] = m.col[i] * (1 - mask[:, None] * 0.85) + thread * mask[:, None] * 0.85
        m.grad[i] += away[i] * (-0.14 * 2 * (d_ - off) / (sw * sw) * np.exp(-((d_ - off) / sw) ** 2) * on)[:, None] * (
            1.0 if off < 2 else jacket[i][:, None].astype(F32))

    # ---- Faltenspitzen abgerieben, Vertiefungen dunkel
    E = d['E']
    m.col *= (1 - 0.42 * (1 - ao))[:, None]
    rub = smooth(0.2, 0.7, fbm(p, 6, 3, 70)) * smooth(0.82, 1.0, ao)
    i = np.nonzero(jacket)[0]
    m.blend(i, rub[i] * 0.16, col=srgb(120, 118, 104))
    r['c_final'] = c
    return m


# ------------------------------------------------------------------ Ausgabe
def dilate(img, mask, steps=12):
    out = img.copy()
    have = mask.copy()
    for _ in range(steps):
        if have.all():
            break
        acc = np.zeros_like(out)
        cnt = np.zeros(have.shape, F32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            hs = np.roll(have, (dy, dx), (0, 1))
            acc += np.roll(out, (dy, dx), (0, 1)) * hs[..., None]
            cnt += hs
        new = (~have) & (cnt > 0)
        out[new] = acc[new] / cnt[new][:, None]
        have |= new
    return out, have


def bake_atlas(work, name):
    d = dict(np.load(os.path.join(work, f'data_{name}.npz')))
    meta = json.load(open(os.path.join(work, f'meta_{name}.json')))
    S = meta['size']
    r = rasterize(d, S)
    print(name, 'texel', len(r['idx']), 'dichte px/mm', round(r['density'], 2), flush=True)
    iy, ix = np.divmod(r['idx'], S)
    aop = os.path.join(work, f'ao_{name}.png')
    if os.path.exists(aop):
        aoimg = np.asarray(Image.open(aop).convert('L'), F32) / 255.0
        ao = sample(aoimg, (ix + 0.5) / S, (iy + 0.5) / S).astype(F32)
    else:
        ao = np.ones(len(ix), F32)
    ao = np.clip(ao, 0, 1)
    # Bewegliche Teile (Haende, Magazine, Schlitten ...) werden aus der Bake-Lage herausbewegt:
    # dort keine fast schwarze Verdeckung einbacken, sonst entstehen dunkle Flecken.
    if name == 'arms':
        ao = np.maximum(ao, 0.6)
    else:
        moving = ('magbody', 'magrib', 'magband', 'magcollar', 'magfloor', 'maglip', 'magcase', 'magbullet',
                  'pmag', 'pmlip', 'slide', 'boltcarrier', 'ch_', 'trigger', 'ptrigger')
        ids = [k for k, nm in enumerate(meta['objects']) if nm.startswith(moving)]
        sel = np.isin(r['ob'], ids)
        ao[sel] = np.maximum(ao[sel], 0.55)
    rng = np.random.default_rng(sum(map(ord, name)))
    if name == 'arms':
        m = arm_materials(r, meta, d, ao, rng)
    else:
        m = weapon_materials(r, meta, d, ao, rng)
        apply_markings(m, r, meta)
    # Normalen im Tangentenraum
    dt = np.einsum('ij,ij->i', m.grad, r['t'])
    db = np.einsum('ij,ij->i', m.grad, r['b'])
    lim = 1.6
    dt = np.clip(dt, -lim, lim)
    db = np.clip(db, -lim, lim)
    nts = np.stack([-dt, -db, np.ones_like(dt)], 1)
    nts /= np.linalg.norm(nts, axis=1, keepdims=True)
    mask = np.zeros(S * S, bool)
    mask[r['idx']] = True
    mask = mask.reshape(S, S)

    def to_img(vals, fill):
        a = np.empty((S * S, vals.shape[1]), F32)
        a[:] = fill
        a[r['idx']] = vals
        a = a.reshape(S, S, -1)
        a, have = dilate(a, mask)
        return np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)

    albedo = to_img(np.clip(m.col, 0, 1), m.col.mean(0))
    normal = to_img(nts * 0.5 + 0.5, (0.5, 0.5, 1.0))
    occ = np.clip(ao ** 0.9, 0, 1)
    orm = to_img(np.stack([occ, np.clip(m.rough, 0.06, 1), np.clip(m.metal, 0, 1)], 1), (1.0, 0.6, 0.0))
    for kind, arr in (('albedo', albedo), ('normal', normal), ('orm', orm)):
        Image.fromarray(arr).save(os.path.join(work, f'tex_{name}_{kind}.png'))
    q = {'albedo': 87, 'normal': 91, 'orm': 84}
    total = 0
    for kind, arr in (('albedo', albedo), ('normal', normal), ('orm', orm)):
        out = os.path.join(work, f'tex_{name}_{kind}.webp')
        Image.fromarray(arr).save(out, 'WEBP', quality=q[kind], method=6)
        total += os.path.getsize(out)
    print(name, 'webp', round(total / 1024), 'KiB', flush=True)


if __name__ == '__main__':
    work = sys.argv[1]
    atlases = sys.argv[2:] or ['rifle_a', 'rifle_b', 'pistol', 'casing', 'arms']
    for a in atlases:
        bake_atlas(work, a)
