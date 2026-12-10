#!/usr/bin/env python3
# Muendungsfeuer als additive Sprites: eigene Volumen-Raymarching-Rechnung (numpy), keine Fremdbilder.
# muzzle_0..3: Blick von hinten/schraeg (Muendung in Bildmitte). muzzle_side_0/1: Seitenansicht,
# Muendung bei u=0.12, v=0.5, Flamme nach rechts.
# Aufruf: python3 fx_muzzle.py <zielordner>
import os
import sys
import numpy as np
from PIL import Image

RES = 512
rng_perm = np.random.default_rng(7).permutation(256)
PERM = np.concatenate([rng_perm, rng_perm]).astype(np.int32)
VAL = np.random.default_rng(11).random(256).astype(np.float32)


def vnoise(x, y, z):
    xi, yi, zi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32), np.floor(z).astype(np.int32)
    xf, yf, zf = x - xi, y - yi, z - zi
    u, v, w = (t * t * (3 - 2 * t) for t in (xf, yf, zf))
    xi &= 255
    yi &= 255
    zi &= 255

    def h(a, b, c):
        return VAL[PERM[PERM[PERM[a] + b] + c] & 255]

    x1, y1, z1 = (xi + 1) & 255, (yi + 1) & 255, (zi + 1) & 255
    a = h(xi, yi, zi) * (1 - u) + h(x1, yi, zi) * u
    b = h(xi, y1, zi) * (1 - u) + h(x1, y1, zi) * u
    c = h(xi, yi, z1) * (1 - u) + h(x1, yi, z1) * u
    d = h(xi, y1, z1) * (1 - u) + h(x1, y1, z1) * u
    return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w


def fbm(x, y, z, oct_=4):
    s, a, f = 0.0, 0.5, 1.0
    for k in range(oct_):
        s = s + a * vnoise(x * f + 17.3 * k, y * f + 5.1 * k, z * f + 9.7 * k)
        a *= 0.55
        f *= 2.1
    return s


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Flash:
    """Flammenraum: Laufachse +Z, Muendung im Ursprung."""

    def __init__(self, seed, prongs=4, length=1.0, jets=1.0, core=1.0):
        r = np.random.default_rng(seed)
        self.off = r.random(3) * 50
        self.core = core
        self.length = length
        self.jets = []
        base = r.random() * 2 * np.pi
        for k in range(prongs):
            a = base + 2 * np.pi * k / prongs + r.uniform(-0.25, 0.25)
            tilt = np.radians(r.uniform(52, 74))
            d = np.array([np.cos(a) * np.sin(tilt), np.sin(a) * np.sin(tilt), np.cos(tilt)])
            self.jets.append((d, r.uniform(0.45, 0.95) * jets, r.uniform(0.028, 0.055)))
        for k in range(r.integers(3, 6)):   # kleine Nebenzungen
            a = r.uniform(0, 2 * np.pi)
            tilt = np.radians(r.uniform(25, 85))
            d = np.array([np.cos(a) * np.sin(tilt), np.sin(a) * np.sin(tilt), np.cos(tilt)])
            self.jets.append((d, r.uniform(0.2, 0.5) * jets, r.uniform(0.014, 0.028)))

    def __call__(self, x, y, z):
        ox, oy, oz = self.off
        # Verwirbelung
        wx = fbm(x * 6 + ox, y * 6 + oy, z * 6 + oz, 3) - 0.5
        wy = fbm(x * 6 + oy, y * 6 + oz, z * 6 + ox, 3) - 0.5
        wz = fbm(x * 6 + oz, y * 6 + ox, z * 6 + oy, 3) - 0.5
        px, py, pz = x + 0.13 * wx, y + 0.13 * wy, z + 0.13 * wz
        fine = fbm(px * 17 + ox, py * 17 + oy, pz * 11 + oz, 4)
        r2 = px * px + py * py
        r = np.sqrt(r2)
        # Kern direkt vor der Muendung
        dens = 2.2 * self.core * np.exp(-(r2 / 0.07 ** 2 + (pz - 0.07) ** 2 / 0.10 ** 2))
        # Hauptfahne nach vorn
        t = np.clip(pz / self.length, 0, 1)
        rmax = 0.035 + 0.20 * np.sin(np.pi * np.clip(t, 0, 1) ** 0.75) ** 0.9
        body = smooth(1.15, 0.25, r / rmax) * smooth(-0.02, 0.05, pz) * smooth(1.0, 0.45, t)
        dens = dens + body * smooth(0.34, 0.66, fine) * 1.3
        # Strahlen durch die Schlitze des Muendungsfeuerdaempfers
        hj, k_jet = 0.0, 0
        for d, length, width in self.jets:
            s = px * d[0] + py * d[1] + (pz - 0.02) * d[2]
            q = np.sqrt(np.maximum((px ** 2 + py ** 2 + (pz - 0.02) ** 2) - s * s, 0))
            tt = np.clip(s / length, 0, 1)
            w = width * (0.35 + 1.5 * tt * (1 - tt) * 2) * (1.05 - tt * 0.6)
            streak = np.exp(-(q / np.maximum(w, 1e-3)) ** 2) * smooth(0.0, 0.06, s) * smooth(1.0, 0.35, tt)
            dens = dens + streak * (0.9 + 2.6 * smooth(0.3, 0.7, fine))
            hj = np.maximum(hj, streak) if k_jet else streak
            k_jet += 1
        heat = np.clip(1.20 - np.sqrt(r2 + (pz * 0.55) ** 2) * 2.2 + (fine - 0.5) * 0.7, 0, 1)
        heat = np.maximum(heat, 0.55 * np.clip(hj, 0, 1))   # Strahlen bleiben orange statt dunkelrot
        return dens, heat


STOPS = np.array([0.0, 0.18, 0.40, 0.65, 0.85, 1.0])
COLS = np.array([[0.25, 0.025, 0.0], [0.78, 0.11, 0.0], [1.0, 0.27, 0.008],
                 [1.0, 0.48, 0.055], [1.0, 0.76, 0.30], [1.0, 0.96, 0.84]])


def render(flash, view, scale, center, steps=112, depth=1.1):
    """view: 3x3, Zeilen = Bild-rechts, Bild-oben, Blickachse im Flammenraum."""
    u = (np.arange(RES) + 0.5) / RES
    uu, vv = np.meshgrid(u, u)
    sx = ((uu - center[0]) * scale).astype(np.float32)
    sy = ((center[1] - vv) * scale).astype(np.float32)
    acc = np.zeros((RES, RES, 3), np.float32)
    ds = 2 * depth / steps
    right, up, fwd = (np.asarray(a, np.float32) for a in view)
    for k in range(steps):
        d = -depth + (k + 0.5) * ds
        x = sx * right[0] + sy * up[0] + d * fwd[0]
        y = sx * right[1] + sy * up[1] + d * fwd[1]
        z = sx * right[2] + sy * up[2] + d * fwd[2]
        dens, heat = flash(x, y, z)
        for c in range(3):
            acc[..., c] += dens * np.interp(heat, STOPS, COLS[:, c]).astype(np.float32) * ds
    return acc


def sparks(img, rng, center, n, spread, direction=None, length=(0.02, 0.09)):
    h = np.zeros((RES, RES), np.float32)
    yy, xx = np.mgrid[0:RES, 0:RES].astype(np.float32)
    for _ in range(n):
        if direction is None:
            a = rng.uniform(0, 2 * np.pi)
        else:
            a = direction + rng.normal(0, 0.45)
        d0 = rng.uniform(0.07, spread) * RES
        ln = rng.uniform(*length) * RES
        ax, ay = np.cos(a), np.sin(a)
        x0, y0 = center[0] * RES + ax * d0, center[1] * RES + ay * d0
        px, py = xx - x0, yy - y0
        t = np.clip(px * ax + py * ay, 0, ln)
        dist = np.hypot(px - ax * t, py - ay * t)
        w = rng.uniform(0.6, 1.4)
        h = np.maximum(h, np.exp(-(dist / w) ** 2) * rng.uniform(0.25, 0.9) * (0.3 + 0.7 * t / ln))
    img += h[..., None] * np.array([1.0, 0.62, 0.22], np.float32)


def finish(acc, rng, center, path, glow=0.16, gain=5.2, nsparks=34, spread=0.40, direction=None):
    img = 1.0 - np.exp(-acc * gain)
    # weicher Schein um die Muendung
    u = (np.arange(RES) + 0.5) / RES
    uu, vv = np.meshgrid(u, u)
    r = np.hypot(uu - center[0], vv - center[1])
    img += (glow * np.exp(-(r / 0.13) ** 2))[..., None] * np.array([1.0, 0.55, 0.2])
    sparks(img, rng, center, nsparks, spread, direction)
    # Rand sicher schwarz (additives Sprite)
    edge = np.minimum(np.minimum(uu, 1 - uu), np.minimum(vv, 1 - vv))
    img *= smooth(0.0, 0.07, edge)[..., None]
    Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').save(path, 'WEBP', quality=90, method=6)
    print(os.path.basename(path), os.path.getsize(path), 'Bytes')


def view_matrix(yaw, pitch, roll):
    """Kamera blickt von hinten (entlang +Z der Flamme), gekippt um yaw/pitch."""
    cy, sy, cp, sp, cr, sr = np.cos(yaw), np.sin(yaw), np.cos(pitch), np.sin(pitch), np.cos(roll), np.sin(roll)
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    m = ry @ rx @ rz
    return m[:, 0], m[:, 1], m[:, 2]


def main():
    out = sys.argv[1]
    os.makedirs(out, exist_ok=True)
    front = [(3, 4, 0.10, 0.22), (21, 3, -0.38, 0.12), (42, 5, 0.30, 0.30), (77, 4, -0.15, -0.26)]
    for i, (seed, prongs, yaw, pitch) in enumerate(front):
        f = Flash(seed, prongs=prongs, length=0.75, jets=0.82, core=1.2)
        acc = render(f, view_matrix(yaw, pitch, 0.0), 1.55, (0.5, 0.5))
        finish(acc, np.random.default_rng(seed + 100), (0.5, 0.5), os.path.join(out, f'muzzle_{i}.webp'),
               gain=4.2, nsparks=20)
    for i, seed in enumerate((9, 58)):
        f = Flash(seed, prongs=4, length=1.05, jets=0.62, core=1.0)
        # Seitenansicht: Bild-rechts = Laufachse
        view = (np.array([0.0, 0.0, 1.0]), np.array([0.0, 1.0, 0.0]), np.array([1.0, 0.0, 0.0]))
        acc = render(f, view, 1.30, (0.12, 0.5))
        finish(acc, np.random.default_rng(seed + 100), (0.12, 0.5), os.path.join(out, f'muzzle_side_{i}.webp'),
               gain=5.5, nsparks=18, spread=0.65, direction=0.0)


if __name__ == '__main__':
    main()
