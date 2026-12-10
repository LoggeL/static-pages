"""Grundformen fuer Ausruestung und Gewehr: abgerundete Kaesten, Schlaeuche, Baender, Drehkoerper."""
import math
from mathutils import Vector, Matrix
from skel import V
from meshlib import Builder, superellipse, loft
from clothing import grid_faces


def _samples(half, r, mids, bevel):
    out = [-half]
    for i in range(1, bevel):
        out.append(-half + r * i / bevel)
    inner = half - r
    out += [-inner + 2 * inner * i / mids for i in range(mids + 1)]
    for i in range(bevel - 1, 0, -1):
        out.append(half - r * i / bevel)
    out.append(half)
    return out


def rbox(B, w, h, d, r, w_fn, island, mids=(1, 1, 1), bevel=1, mat3=None, pos=(0, 0, 0), deform=None, skip=()):
    """Abgerundeter Kasten. Lokal: x Breite, z Hoehe, y Tiefe (vorn = -y).
    island: 'art|name'; je Seite entsteht eine Insel 'art|name_seite', UV = lokale Meter ab Seitenmitte."""
    half = (w / 2, d / 2, h / 2)
    r = min(r, 0.49 * min(w, h, d))
    sm = [_samples(half[a], r, mids[a], bevel) for a in range(3)]
    M = mat3 or Matrix.Identity(3)
    pos = Vector(pos)
    cache = {}

    def vert(q):
        key = tuple(round(c, 6) for c in q)
        if key not in cache:
            c = Vector([max(-(half[a] - r), min(half[a] - r, q[a])) for a in range(3)])
            n = Vector(q) - c
            p = c + (n.normalized() * r if n.length > 1e-9 else Vector())
            if deform:
                p = deform(p)
            p = M @ p + pos
            cache[key] = B.vert(p, w_fn(p) if callable(w_fn) else dict(w_fn))
        return cache[key]

    # (Name, Normalachse, Vorzeichen, u-Achse, u-Vorz., v-Achse)
    sides = (('front', 1, -1, 0, 1, 2), ('back', 1, 1, 0, -1, 2), ('left', 0, 1, 1, 1, 2),
             ('right', 0, -1, 1, -1, 2), ('top', 2, 1, 0, 1, 1), ('bottom', 2, -1, 0, -1, 1))
    for name, na, ns, ua, us, va in sides:
        if name in skip:
            continue
        su = sm[ua] if us > 0 else sm[ua][::-1]
        sv = sm[va]
        grid = []
        for v in sv:
            row = []
            for u in su:
                q = [0.0, 0.0, 0.0]
                q[na], q[ua], q[va] = ns * half[na], u, v
                row.append((vert(q), (u * us, v)))
            grid.append(row)
        for j in range(len(grid) - 1):
            for i in range(len(grid[0]) - 1):
                quad = [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
                B.face([c[0] for c in quad], [c[1] for c in quad], island + '_' + name)
    return B


def rot_z(a):
    return Matrix.Rotation(a, 3, 'Z')


def rot_x(a):
    return Matrix.Rotation(a, 3, 'X')


def rot_y(a):
    return Matrix.Rotation(a, 3, 'Y')


def catmull(points, per):
    """Glatter Pfad durch die Punkte."""
    P = [Vector(p) for p in points]
    ext = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1:i + 3]
        for k in range(per):
            t = k / per
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                              + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t))
    out.append(P[-1])
    return out


def sweep(B, path, a, b, w_fn, island, segs=8, n=2.0, side_hint=(1, 0, 0), caps=True, taper=None, per=1):
    """Querschnitt (Halbachsen a quer, b dick) entlang eines Pfads."""
    pts = catmull(path, per) if per > 1 else [Vector(p) for p in path]
    rings = []
    for i, c in enumerate(pts):
        tang = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        side = Vector(side_hint)
        side = (side - tang * side.dot(tang)).normalized()
        nrm = tang.cross(side)
        k = taper(i / (len(pts) - 1)) if taper else 1.0
        ring = []
        for s in range(segs):
            ang = math.tau * (s + 0.5) / segs
            x, y = superellipse(a * k, b * k, n, ang)
            ring.append(c + side * x + nrm * y)
        rings.append(ring)
    weights = (lambda k, p: w_fn(p)) if callable(w_fn) else [dict(w_fn)] * len(rings)
    loft(B, rings, weights, island, cap_start=caps, cap_end=caps)
    return B


def band(B, center_fn, z0, z1, thick, w_fn, island, count=28, keep=None, bevel=0.003):
    """Guertel/Riemen um einen Koerper. center_fn(z, winkel) -> Punkt auf der Oberflaeche, normal nach aussen."""
    prof = [(z0, 0.0), (z0, thick - bevel), (z0 + bevel, thick), (z1 - bevel, thick), (z1, thick - bevel), (z1, 0.0)]
    rows = []
    for z, off in prof:
        row = []
        for i in range(count):
            p, n = center_fn(z, math.tau * i / count)
            q = p + n * off
            row.append(B.vert(q, w_fn(q) if callable(w_fn) else dict(w_fn)))
        rows.append(row)
    skip = (lambda k, i: not keep(math.tau * (i + 0.5) / count)) if keep else None
    grid_faces(B, rows, island, seam=count * 3 // 4, skip=skip)
    return B


def lathe(B, base, axis, profile, w_fn, island, segs=10, caps=True):
    """Drehkoerper: profile = [(abstand_entlang_achse, radius)]."""
    base, axis = Vector(base), Vector(axis).normalized()
    side = axis.orthogonal().normalized()
    nrm = axis.cross(side)
    rings = [[base + axis * t + (side * math.cos(math.tau * s / segs) + nrm * math.sin(math.tau * s / segs)) * r
              for s in range(segs)] for t, r in profile]
    loft(B, rings, [dict(w_fn)] * len(rings), island, cap_start=caps, cap_end=caps)
    return B


def rrect(hx, hy, r, n=3):
    """Abgerundetes Rechteck als Punktliste (x, y) gegen den Uhrzeigersinn."""
    pts = []
    for cx, cy, a0 in ((hx - r, hy - r, 0), (-(hx - r), hy - r, 90), (-(hx - r), -(hy - r), 180), (hx - r, -(hy - r), 270)):
        for k in range(n):
            t = math.radians(a0 + 90 * k / (n - 1))
            pts.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return pts
