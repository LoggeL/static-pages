"""Hof: Boden, Wege, Zaun, Schuppen, Wrack, Schrott, kahle Bäume, Gras. Plus Werkstatthalle."""
import math
import random

from mathutils import Matrix, Vector, noise

import layout as L
from geo import newell

V = Vector
UP = V((0, 1, 0))
PI = math.pi
G = L.GROUND
ORG = (-15.0, -20.5)
FOOT = [(-7.38, 5.88, -12.48, 0.28), (5.88, 13.88, -12.48, -2.72)]
PORCH = (-3.35, 3.35, 0.28, 2.78)


def inside(x, z, rects, m=0.0):
    return any(a - m < x < b + m and c - m < z < d + m for a, b, c, d in rects)


def ground_y(x, z):
    d = min(max(a - x, x - b, c - z, z - d_) for a, b, c, d_ in FOOT)
    k = min(1.0, max(0.0, d - 0.15) / 0.8)
    n = noise.noise(V((x * 0.45, z * 0.45, 0.3))) * 0.022 + noise.noise(V((x * 1.7, z * 1.7, 4.0))) * 0.006
    return G + n * k


def ground_uv1(x, z):
    return (x - ORG[0], z - ORG[1])


def ground(f):
    B = f.B
    xs = sorted({*[-15.0 + i for i in range(36)], 20.5, -7.38, 5.88, 13.88})
    zs = sorted({*[-20.5 + i for i in range(35)], 14.0, -12.48, 0.28, -2.72})
    B.chart('out:ground', 'out', 0.42)
    for a, b in zip(xs, xs[1:]):
        for c, d in zip(zs, zs[1:]):
            if inside((a + b) / 2, (c + d) / 2, FOOT):
                continue
            mat = 'ground_dirt'     # Laub liegt als weiche Flecken darüber, ohne harte Kanten
            tm = f.mats[mat]['tile']
            pts = [(a, ground_y(a, d), d), (b, ground_y(b, d), d), (b, ground_y(b, c), c), (a, ground_y(a, c), c)]
            B.face('out', mat, pts, [(p[0] / tm[0], p[2] / tm[1]) for p in pts], 'out:ground',
                   [ground_uv1(p[0], p[2]) for p in pts], normals=[(0, 1, 0)] * 4)
    # Umland hinter dem Zaun
    B.chart('out:farground', 'out', 0.05)
    X = [-48.0, -15.0, 20.5, 54.0]
    Z = [-54.0, -20.5, 14.0, 46.0]
    for i in range(3):
        for j in range(3):
            if i == 1 and j == 1:
                continue
            a, b, c, d = X[i], X[i + 1], Z[j], Z[j + 1]
            pts = [(a, G - 0.005, d), (b, G - 0.005, d), (b, G - 0.005, c), (a, G - 0.005, c)]
            B.face('out', 'ground_leaves', pts, [(p[0] / 3.5, p[2] / 3.5) for p in pts], 'out:farground',
                   [(p[0] + 48, p[2] + 54) for p in pts])
    # Boden-Kollision
    for a, b, c, d in ((-15, 20.5, 0.28, 14.0), (-15, 20.5, -20.5, -12.48), (-15, -7.38, -12.48, 0.28),
                       (13.88, 20.5, -12.48, 0.28), (5.88, 13.88, -2.72, 0.28)):
        f.lv.cbox('dirt', ((a + b) / 2, G - 0.15, (c + d) / 2), (b - a, 0.3, d - c))


def ground_quad(f, mat, cx, cz, w, l, yaw, lift, uv=((0, 0), (1, 0), (1, 1), (0, 1))):
    R = Matrix.Rotation(yaw, 3, 'Y')
    nx, m = max(1, int(w / 0.9)), max(1, int(l / 0.9))
    for i in range(nx):
        for j in range(m):
            q = []
            uvs = []
            for a, b in ((i / nx, (j + 1) / m), ((i + 1) / nx, (j + 1) / m), ((i + 1) / nx, j / m), (i / nx, j / m)):
                p = V((cx, 0, cz)) + R @ V(((a - 0.5) * w, 0, (b - 0.5) * l))
                p.y = ground_y(p.x, p.z) + lift
                q.append(p)
                uvs.append((a * uv[1][0], (1 - b) * uv[2][1]))
            f.B.face('out', mat, q, uvs, 'out:ground', [ground_uv1(p.x, p.z) for p in q], normals=[(0, 1, 0)] * 4,
                     kind='decal')


def path(f, pts, width, lift=0.012, mat='path_gravel'):
    """Kiesweg als Band entlang eines Polygonzugs; u quer (Alpha-Ränder), v längs."""
    samples = []
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.6))
        for i in range(n):
            t = i / n
            samples.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))
    samples.append(pts[-1])
    acc = 0.0
    rows = []
    for i, p in enumerate(samples):
        q0, q1 = samples[max(i - 1, 0)], samples[min(i + 1, len(samples) - 1)]
        t = V((q1[0] - q0[0], 0, q1[1] - q0[1])).normalized()
        side = t.cross(UP).normalized()
        if i:
            acc += math.hypot(p[0] - samples[i - 1][0], p[1] - samples[i - 1][1])
        w = width * (1 + 0.12 * noise.noise(V((acc * 0.6, 3.0, width))))
        row = []
        for k, u in ((-1, 0.0), (-0.33, 0.333), (0.33, 0.666), (1, 1.0)):
            x, z = p[0] + side.x * k * w / 2, p[1] + side.z * k * w / 2
            row.append((V((x, ground_y(x, z) + lift, z)), u, acc / 2.0))
        rows.append(row)
    for r0, r1 in zip(rows, rows[1:]):
        for k in range(3):
            q = [r0[k], r0[k + 1], r1[k + 1], r1[k]]
            p = [v[0] for v in q]
            if newell(p).y < 0:
                q = q[::-1]
                p = p[::-1]
            f.B.face('out', mat, p, [(v[1], v[2]) for v in q], 'out:ground', [ground_uv1(v.x, v.z) for v in p],
                     normals=[(0, 1, 0)] * 4, kind='decal')


def patches(f):
    r = random.Random(99)
    for _ in range(95):
        x, z = r.uniform(-13.7, 19.2), r.uniform(-19.0, 12.6)
        if inside(x, z, FOOT + [PORCH], 0.7):
            continue
        s = r.uniform(0.9, 2.8)
        ground_quad(f, 'patch_grass' if r.random() < 0.62 else 'patch_leaves', x, z, s, s, r.random() * 6.28,
                    0.006 + r.random() * 0.004)
    # Laubstreifen entlang des Zauns
    edge = ([(-13.0, z) for z in range(-18, 13, 2)] + [(18.6, z) for z in range(-18, 13, 2)] +
            [(x, -18.4) for x in range(-12, 19, 2)] + [(x, 12.2) for x in range(-12, 19, 3)])
    for x, z in edge:
        s = r.uniform(2.2, 3.4)
        ground_quad(f, 'patch_leaves', x + r.uniform(-0.4, 0.4), z + r.uniform(-0.4, 0.4), s, s, r.random() * 6.28,
                    0.008 + r.random() * 0.003)
    for x, z in ((-7.8, -2), (-7.9, -6), (-7.8, -10), (6.2, -0.4), (-3, -13), (3, -13.1), (9, -13), (12, -13),
                 (14.4, -4), (14.3, -11), (-5, 0.9), (4.3, 1.1), (-6.4, 1.0), (7.6, -2.1), (12.3, -2.0)):
        s = r.uniform(1.0, 1.9)
        ground_quad(f, 'patch_leaves', x + r.uniform(-0.3, 0.3), z + r.uniform(-0.3, 0.3), s, s, r.random() * 6.28,
                    0.011 + r.random() * 0.003)


def tufts(f):
    r = random.Random(5)
    B = f.B
    paths_free = [(-1.2, 1.2, 2.6, 13.5), (13.8, 20.0, -9.9, -6.1), PORCH]
    n = 0
    spots = []
    # entlang Zaun und Wänden dichter
    for (a, b) in zip(L.FENCE, L.FENCE[1:]):
        length = math.hypot(b[0] - a[0], b[1] - a[1])
        for i in range(int(length * 2.2)):
            t = r.random()
            x = a[0] + (b[0] - a[0]) * t + r.uniform(-0.55, 0.55)
            z = a[1] + (b[1] - a[1]) * t + r.uniform(-0.55, 0.55)
            spots.append((x, z, 1.15))
    for (p0, p1, h, mat) in L.EXTERIOR:
        length = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
        for i in range(int(length * 3.0)):
            t = r.random()
            x = p0[0] + (p1[0] - p0[0]) * t
            z = p0[1] + (p1[1] - p0[1]) * t
            nx, nz = (p1[1] - p0[1]) / length, -(p1[0] - p0[0]) / length
            right = V((p1[0] - p0[0], 0, p1[1] - p0[1])).normalized()
            nn = right.cross(UP).normalized()
            d = 0.06 + r.random() ** 2 * 0.5
            spots.append((x + nn.x * d, z + nn.z * d, 0.9))
    for i in range(520):
        cx, cz = r.uniform(-14, 19.5), r.uniform(-19.5, 13)
        for j in range(r.randrange(2, 6)):
            spots.append((cx + r.uniform(-0.5, 0.5), cz + r.uniform(-0.5, 0.5), 0.85))
    tm = f.mats['grass']['tile']
    for x, z, sc in spots:
        if inside(x, z, FOOT, 0.04) or inside(x, z, paths_free) or not (-14.6 < x < 20.2 and -20.2 < z < 13.8):
            continue
        y = ground_y(x, z) - 0.004
        uv1 = ground_uv1(x, z)
        blades = r.randrange(5, 9)
        hh = (0.08 + r.random() ** 2 * 0.3) * sc
        for k in range(blades):
            ang = r.random() * 6.283
            lean = r.uniform(0.15, 0.75)
            h = hh * r.uniform(0.55, 1.1)
            base = V((x + r.uniform(-0.05, 0.05), y, z + r.uniform(-0.05, 0.05)))
            d = V((math.cos(ang), 0, math.sin(ang)))
            side = d.cross(UP) * (0.004 + r.random() * 0.004)
            mid = base + d * (h * lean * 0.4) + UP * (h * 0.65)
            tip = base + d * (h * lean * 1.15) + UP * (h * (1 - 0.35 * lean))
            u = r.random()
            q = [base - side, base + side, mid + side * 0.7, mid - side * 0.7]
            B.face('out', 'grass', q, [(u, 0), (u + 0.05, 0), (u + 0.05, 0.6), (u, 0.6)], 'out:ground', [uv1] * 4,
                   normals=[(0, 1, 0)] * 4, kind='borrow')
            B.face('out', 'grass', [mid - side * 0.7, mid + side * 0.7, tip], [(u, 0.6), (u + 0.05, 0.6), (u, 1.0)],
                   'out:ground', [uv1] * 3, normals=[(0, 1, 0)] * 3, kind='borrow')
        n += 1
    print('  Grasbüschel', n)


def proxy_card(f):
    """Gebackene Karte hoch über dem Hof: Lichtspender für Zweige und ferne Bäume."""
    B = f.B
    B.chart('out:proxy', 'out', 0.2)
    c = V((2.0, 24.0, 8.0))
    right, up = V((0.94, 0, -0.34)), UP
    pts = [c - right * 1.5 - up * 1.5, c + right * 1.5 - up * 1.5, c + right * 1.5 + up * 1.5, c - right * 1.5 + up * 1.5]
    B.face('out', 'bark', pts, [(0, 0), (1, 0), (1, 1), (0, 1)], 'out:proxy', [(0, 0), (3, 0), (3, 3), (0, 3)],
           kind='proxy')


def tree(f, x, z, height, r0, seed, far=False):
    r = random.Random(seed)
    B = f.B
    P = (1.5, 1.5)

    def branch(start, d, length, radius, depth):
        pts = [start]
        cur = start
        dirv = d.normalized()
        n = 4 if depth < 2 else 3
        for i in range(n):
            wob = V((r.uniform(-1, 1), r.uniform(-0.5, 0.8), r.uniform(-1, 1)))
            dirv = (dirv + wob * (0.16 if depth == 0 else 0.34)).normalized()
            if depth == 0:
                dirv = (dirv + UP * 0.35).normalized()
            cur = cur + dirv * (length / n)
            pts.append(cur)
        radii = [radius * (1 - 0.5 * i / n) for i in range(n + 1)]
        if depth == 0:
            radii[0] = radius * 1.35
        sides = [9, 6, 4, 3, 3][min(depth, 4)]
        if far:
            sides = [5, 4, 3, 3, 3][min(depth, 4)]
        if depth < 2 and not far:
            B.tube('out', 'bark', pts, radii, sides=sides, tile=0.9, dens=0.28, cap=False)
        else:
            B.tube('out', 'bark', pts, radii, sides=sides, tile=0.9, kind='borrow', cap=False, chart='out:proxy',
                   uv1_fixed=P)
        maxd = 3 if far else 4
        if depth >= maxd:
            return
        k = r.randrange(3, 6) if depth < 3 else r.randrange(2, 5)
        if far and depth >= 2:
            k = 2
        for i in range(k):
            t = r.uniform(0.35, 1.0) if i else 1.0
            j = min(int(t * n), n - 1)
            base = pts[j].lerp(pts[j + 1], t * n - j)
            ang = r.random() * 6.283
            side = V((math.cos(ang), r.uniform(0.0, 0.9), math.sin(ang))).normalized()
            nd = (dirv * 0.55 + side * 0.9).normalized()
            rad = radius * (1 - 0.5 * t) * r.uniform(0.55, 0.8)
            branch(base, nd, length * r.uniform(0.55, 0.78), max(rad, 0.006), depth + 1)

    y = ground_y(x, z) - 0.05 if -15 < x < 20.5 and -20.5 < z < 14 else G
    branch(V((x, y, z)), V((r.uniform(-0.12, 0.12), 1, r.uniform(-0.12, 0.12))), height * 0.55, r0, 0)
    if not far:
        f.lv.cbox('wood', (x, 1.0, z), (r0 * 2.1, 2.4, r0 * 2.1), r.random())


def trees(f):
    for x, z, h, r0, sd in ((-11.5, 5.5, 8.0, 0.24, 1), (-12.2, -8.5, 7.0, 0.19, 2), (-5.5, -17.0, 8.5, 0.26, 3),
                            (11.5, -16.5, 7.5, 0.2, 4), (17.4, 3.2, 8.2, 0.25, 5), (9.8, 10.4, 5.5, 0.12, 6)):
        tree(f, x, z, h, r0, sd)
    r = random.Random(77)
    n = 0
    while n < 46:
        a = r.random() * 6.283
        d = r.uniform(0, 1)
        x = 2.5 + math.cos(a) * (21 + 18 * d)
        z = -3.0 + math.sin(a) * (21 + 18 * d)
        if -15.5 < x < 21 and -21 < z < 14.8:
            continue
        tree(f, x, z, r.uniform(6, 11), r.uniform(0.14, 0.3), 200 + n, far=True)
        n += 1


def fence(f):
    r = random.Random(21)
    B = f.B
    gate = (-1.7, 1.7)
    for a, b in zip(L.FENCE, L.FENCE[1:]):
        a, b = V((a[0], 0, a[1])), V((b[0], 0, b[1]))
        d = b - a
        length = d.length
        right = d / length
        nin = V((2.5, 0, -3.0)) - (a + b) / 2
        side = right.cross(UP).normalized()
        if side.dot(nin) < 0:
            side = -side
        along_x = abs(right.x) > 0.5

        def is_gate(p):
            return along_x and p.z > 12 and gate[0] < p.x < gate[1]

        nposts = int(length / 2.1) + 1
        for i in range(nposts + 1):
            p = a + right * (length * i / nposts)
            if is_gate(p):
                continue
            B.box('out', 'fence', (p.x - side.x * 0.045, G + 0.72, p.z - side.z * 0.045), (0.11, 1.48, 0.11),
                  bevel=0.012, grain='y', skip=('-y',), dens=0.3)
        nseg = int(length / 2.1)
        for i in range(nseg):
            s0, s1 = length * i / nseg, length * (i + 1) / nseg
            mid = a + right * ((s0 + s1) / 2)
            if is_gate(mid):
                continue
            for h in (0.32, 1.12):
                droop = r.random() * 0.1 if r.random() < 0.12 else 0.0
                rot = Matrix.Rotation(droop, 3, 'Z' if along_x else 'X')
                size = (s1 - s0, 0.09, 0.035) if along_x else (0.035, 0.09, s1 - s0)
                B.box('out', 'fence', (mid.x + side.x * 0.026, G + h - droop, mid.z + side.z * 0.026), size, rot=rot,
                      bevel=0.004, grain='x' if along_x else 'z', dens=0.3)
        s = 0.07
        k = 0
        while s < length - 0.05:
            w = 0.12 + r.random() * 0.025
            p = a + right * s
            s += w + 0.018 + (0.0 if r.random() > 0.04 else 0.04)
            k += 1
            if is_gate(p) or r.random() < 0.045:
                continue
            h = 1.46 + r.random() * 0.16 - (0.45 if r.random() < 0.04 else 0.0)
            lean = r.uniform(-0.035, 0.035) + (0.18 if r.random() < 0.015 else 0.0)
            up = V((right.x * math.sin(lean), math.cos(lean), right.z * math.sin(lean)))
            base = V((p.x + side.x * 0.058, G + 0.03, p.z + side.z * 0.058))
            q = [base - right * (w / 2), base + right * (w / 2), base + right * (w / 2) + up * h,
                 base + up * (h + 0.045), base - right * (w / 2) + up * h]
            u = r.random() * 3
            tm = f.mats['fence']['tile']
            for sign, off in ((1, 0.011), (-1, -0.011)):
                pts = [v + side * off for v in q]
                if newell(pts).dot(side * sign) < 0:
                    pts = pts[::-1]
                local = [((v - base).dot(right) + w / 2, (v - base).dot(up)) for v in pts]
                cid = B.uid('out:plank')
                B.chart(cid, 'out', 0.28)
                B.face('out', 'fence', pts, [((ly + u) / tm[0], lx / tm[1]) for lx, ly in local], cid, local)
    # Kollision (ringsum geschlossen, Tor zu 2/3 versperrt)
    for a, b in zip(L.FENCE, L.FENCE[1:]):
        cx, cz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        w, d = abs(b[0] - a[0]) + 0.2, abs(b[1] - a[1]) + 0.2
        f.lv.cbox('wood', (cx, 1.0, cz), (w, 2.4, d))
    # Torflügel (offen, schief)
    for hx, sgn, ang in ((-1.7, 1, 1.9), (1.7, -1, 0.35)):
        dirv = V((sgn * math.cos(ang), 0, -math.sin(ang)))
        hinge = V((hx, G, 12.96))
        rot = Matrix((dirv, UP, dirv.cross(UP))).transposed()
        for i in range(11):
            p = hinge + dirv * (0.08 + i * 0.145)
            h = 1.3 + 0.12 * math.sin(i * 0.31)
            B.box('out', 'fence', p + UP * (h / 2 + 0.08), (0.12, h, 0.022), rot=rot, bevel=0.004, grain='y', dens=0.3)
        for h in (0.4, 1.05):
            B.box('out', 'metal_rust', hinge + dirv * 0.8 + UP * h + dirv.cross(UP) * 0.026, (1.58, 0.07, 0.03),
                  rot=rot, bevel=0.003, dens=0.3)
        B.box('out', 'wood_old', (hx, G + 0.82, 13.0), (0.16, 1.68, 0.16), bevel=0.016, grain='y', skip=('-y',))


def shed(f):
    B = f.B
    x0, x1, z0, z1 = -13.2, -10.2, -18.8, -16.0
    walls = [((x0, z1), (x0 + 0.9, z1), 0), ((x1 - 0.9, z1), (x1, z1), 0), ((x1, z1), (x1, z0), 0),
             ((x1, z0), (x0, z0), 0), ((x0, z0), (x0, z1), 0)]
    for (ax, az), (bx, bz), _ in walls:
        a, b = V((ax, G, az)), V((bx, G, bz))
        d = b - a
        l = d.length
        r = d / l
        n = r.cross(UP)
        for sign, off in ((1, 0.015), (-1, -0.015)):
            o = a + n * off if sign > 0 else b + n * off
            B.rect('out', 'rusty_corr' if sign > 0 else 'wood_raw', o, r * sign, UP, l, 2.15, tile=(2.0, 2.0), dens=0.35)
        size = (l, 2.2, 0.08) if abs(r.x) > 0.5 else (0.08, 2.2, l)
        f.lv.cbox('metal', ((a.x + b.x) / 2, G + 1.1, (a.z + b.z) / 2), size)
    rot = Matrix.Rotation(0.14, 3, 'X')
    B.box('out', 'corrugated', ((x0 + x1) / 2, G + 2.3, (z0 + z1) / 2), (x1 - x0 + 0.4, 0.03, z1 - z0 + 0.5),
          rot=rot, bevel=0.0, tile=2.0, dens=0.35)
    for px in (x0 + 0.9, x1 - 0.9):
        B.box('out', 'wood_old', (px, G + 1.07, z1), (0.09, 2.14, 0.09), bevel=0.008, grain='y', dens=0.4)
    B.box('out', 'wood_old', ((x0 + x1) / 2, G + 2.1, z1), (x1 - x0, 0.1, 0.09), bevel=0.008, grain='x', dens=0.4)
    f.P('Barrel_01', 'out', (-12.6, G, -18.2), 0.4, dens=0.35)
    f.P('wooden_crate_01', 'out', (-11.2, G, -18.3), 0.3, dens=0.35)
    f.P('rusted_wheel_rim_01', 'out', (-10.7, G, -17.4), 1.4, col=False, dens=0.35)
    f.P('wooden_ladder', 'out', (-12.9, G, -17.0), PI / 2, col=False, dens=0.35)


def pallet(f, room, x, y, z, yaw, col=True, dens=0.5):
    R = Matrix.Rotation(yaw, 3, 'Y')
    c = V((x, y, z))
    for i in range(7):
        f.box(room, 'wood_raw', c + R @ V((-0.54 + i * 0.18, 0.131, 0)), (0.12, 0.022, 0.8), yaw=yaw, grain='z',
              bevel=0.003, dens=dens)
    for dz in (-0.35, 0, 0.35):
        for dx in (-0.54, 0, 0.54):
            f.box(room, 'wood_old', c + R @ V((dx, 0.07, dz)), (0.1, 0.098, 0.1), yaw=yaw, bevel=0.004, dens=dens * 0.7)
        f.box(room, 'wood_raw', c + R @ V((0, 0.011, dz)), (1.2, 0.02, 0.1), yaw=yaw, grain='x', bevel=0.003,
              dens=dens * 0.7)
    if col:
        f.lv.cbox('wood', c + UP * 0.072, (1.2, 0.144, 0.8), yaw)


def junk(f):
    r = random.Random(8)
    P = f.P
    O = 'out'
    # Wrack unter der Plane (vom Startpunkt aus sichtbar)
    P('covered_car', O, (8.4, G, 4.4), 0.62, dens=0.7)
    f.cover(10.1, 3.2, 0.82, -0.57)
    f.cover(6.7, 5.7, -0.82, 0.57)
    f.cover(9.8, 6.4, 0.57, 0.82)
    # Betonsperren
    for x, z, yaw in ((-3.4, 7.3, 0.12), (3.7, 6.7, -0.2), (-8.6, 3.8, 1.35), (16.2, -7.0, 1.52),
                      (-4.0, -15.6, -0.08), (4.8, -15.0, 0.25)):
        P('concrete_road_barrier', O, (x, G, z), yaw, dens=0.5)
        nx, nz = math.sin(yaw), math.cos(yaw)
        if z > 0:
            f.cover(x - nx * 0.8, z - nz * 0.8, -nx, -nz, y=G)
        else:
            f.cover(x + nx * 0.8, z + nz * 0.8, nx, nz, y=G)
    # Fässer
    for x, z, m, yaw in ((-5.6, 4.6, 'Barrel_01', 0.3), (-5.0, 4.95, 'barrel_03', 2.0), (-5.75, 5.3, 'Barrel_01', 4.0),
                         (14.7, -3.7, 'barrel_03', 0.7), (15.35, -3.9, 'Barrel_01', 1.5), (-1.6, -13.4, 'barrel_03', 2.4)):
        P(m, O, (x, G, z), yaw, dens=0.5)
    f.cover(-5.4, 4.0, 0, -1, y=G)
    P('barrel_03', O, (-6.7, G + 0.32, 5.9), 0.5, roll=1.57, dens=0.5)
    P('barrel_stove', O, (-8.9, G, -3.2), 0.9, dens=0.5)
    f.rubble('out', -8.9, -3.2, 0.7, 70, mat='void', rmax=0.04, y=G + 0.02)
    # Reifenstapel
    for x, z, n in ((6.4, 8.2, 4), (-10.6, -7.8, 5), (15.4, -11.3, 3)):
        for i in range(n):
            P('old_tyre', O, (x + r.uniform(-0.05, 0.05), G + i * 0.164 + 0.0, z + r.uniform(-0.05, 0.05)),
              r.random() * 6.28, tilt=PI / 2, col=False, dens=0.45)
        f.lv.cbox('fabric', (x, G + n * 0.083, z), (0.62, n * 0.166, 0.62))
        f.cover(x, z - 0.75, 0, -1, y=G)
    P('old_tyre', O, (6.95, G, 8.5), 0.6, col=False, tilt=-0.25, dens=0.45)
    P('old_tyre', O, (-9.9, G, -7.2), 2.6, col=False, tilt=0.2, dens=0.45)
    # Paletten
    for i in range(4):
        pallet(f, O, -9.4, G + i * 0.145, 1.5, 0.15 + r.uniform(-0.08, 0.08), col=False)
    f.lv.cbox('wood', (-9.4, G + 0.29, 1.5), (1.2, 0.58, 0.8), 0.15)
    f.cover(-9.5, 0.75, 0, -1, y=G)
    for i in range(7):
        pallet(f, O, 15.8, G + i * 0.145, -12.9, -0.1 + r.uniform(-0.07, 0.07), col=False, dens=0.4)
    f.lv.cbox('wood', (15.8, G + 0.51, -12.9), (1.2, 1.02, 0.8), -0.1)
    f.cover(15.8, -13.7, 0, -1, y=G)
    # Holzstapel an der Westwand
    for row in range(5):
        for i in range(17 - row):
            z = -11.2 + i * 0.17 + row * 0.085 + r.uniform(-0.02, 0.02)
            rad = 0.07 + r.random() * 0.018
            x0 = -7.52 - 0.45 - r.uniform(0, 0.06)
            f.B.tube(O, 'bark', [(x0, G + 0.08 + row * 0.145, z), (-7.5, G + 0.08 + row * 0.145, z + r.uniform(-0.01, 0.01))],
                     rad, sides=7, dens=0.3, cap=False)
            ring = [V((x0, G + 0.08 + row * 0.145 + math.sin(a) * rad, z + math.cos(a) * rad))
                    for a in [2 * PI * k / 7 for k in range(7)]]
            if newell(ring).x > 0:
                ring = ring[::-1]
            cid = f.B.uid('out:logend')
            f.B.chart(cid, 'out', 0.3)
            f.B.face(O, 'wood_raw', ring, [(p.z, p.y) for p in ring], cid, [(p.z - z + rad, p.y - G) for p in ring])
    f.lv.cbox('wood', (-7.75, G + 0.37, -9.85), (0.6, 0.74, 2.9))
    f.cover(-8.5, -8.0, 0, 1, y=G)
    # Baumstamm, Stümpfe, Äste
    P('dead_tree_trunk_02', O, (-9.6, G - 0.08, 8.8), 0.42, dens=0.5)
    f.cover(-9.9, 7.9, -0.4, -0.92, y=G)
    P('tree_stump_01', O, (11.6, G - 0.06, 9.4), 1.0, dens=0.5)
    P('tree_stump_01', O, (-12.4, G - 0.1, -2.0), 3.0, scale=0.8, dens=0.4)
    for x, z in ((-10.5, 6.8), (13.0, 9.8), (-6.0, -14.5), (7.5, -15.6), (17.8, -1.0)):
        P('dry_branches_medium_01', O, (x, G, z), r.random() * 6.28, col=False, borrow=True)
    # Müll am Haus
    P('metal_trash_can', O, (4.35, G, 0.78), 0.4, dens=0.5)
    P('metal_trash_can', O, (-4.55, G, 0.72), -0.9, dens=0.5)
    P('trashbag', O, (5.1, G, 0.72), 1.0, dens=0.5)
    P('trashbag', O, (-5.2, G, 0.66), 2.9, dens=0.5)
    P('trashbag', O, (-6.2, G, -13.0), 0.7, dens=0.45)
    P('rusted_spade_01', O, (-6.6, G, 0.46), 0.1, tilt=-0.16, col=False, dens=0.4)
    P('picke_dirty_01', O, (-7.52, G, -1.4), PI / 2, roll=0.2, col=False, dens=0.4)
    P('watering_can_metal_01', O, (2.9, 0.0, 0.62), 1.9, col=False, dens=0.5)
    P('wicker_basket_01', O, (-2.9, 0.0, 0.55), 0.3, col=False, dens=0.5)
    P('rubber_boots', O, (-0.95, 0.0, 0.56), 0.2, col=False, dens=0.5)
    P('plastic_monobloc_chair_01', O, (-2.35, 0.0, 1.25), 0.5, dens=0.5)
    P('Rockingchair_01', O, (2.3, 0.0, 1.15), -0.35, dens=0.5)
    P('wooden_crate_01', O, (2.75, 0.0, 1.95), 0.15, dens=0.5)
    P('industrial_wall_lamp', O, (0.92, 1.72, 0.355), 0, col=False, dens=0.5)
    f.bulb('porch', 'out', (0.92, 1.9, 0.44), 0.028)
    f.lamp('porch', 'out', (0.92, 1.9, 0.5), 20.0, False, True, radius=0.04)
    P('utility_box_02', O, (-7.62, G, -4.6), -PI / 2, dens=0.4)
    P('wooden_crate_01', O, (6.6, G, -1.9), 0.1, dens=0.4)
    P('wooden_crate_01', O, (6.65, G + 0.35, -1.92), -0.2, dens=0.4, col=False)
    P('propane_tank', O, (7.4, G, -2.25), 0.5, dens=0.4)
    P('metal_jerrycan', O, (14.35, G, -5.9), 1.7, dens=0.4)
    # Alte Wanne und Kühlschrank im Hof
    from furnish import bathtub, fridge
    bathtub(f, 'out', -11.3, -2.2, 0.8)
    fridge(f, 'out', -8.05, -6.2, -PI / 2)
    # Briefkasten
    f.box(O, 'wood_old', (2.35, G + 0.55, 12.6), (0.09, 1.1, 0.09), grain='y', skip=('-y',), col='wood')
    f.loft(O, 'metal_green', (2.35, G + 1.1, 12.6), 0.0, [(0.0, 0.11, 0.2), (0.14, 0.11, 0.2), (0.2, 0.08, 0.2),
                                                       (0.23, 0.02, 0.2)], seg=16, power=4, cap_top=True,
           cap_bottom=True)
    # Wäscheleine
    for x in (-12.6, -8.4):
        f.box(O, 'metal_rust', (x, G + 1.0, 6.2), (0.07, 2.0, 0.07), grain='y', skip=('-y',), col='metal')
        f.box(O, 'metal_rust', (x, G + 1.98, 6.2), (0.07, 0.06, 0.7))
    f.cable(O, (-12.6, G + 1.98, 6.45), (-8.4, G + 1.98, 6.45), sag=0.12, radius=0.004, n=14)
    f.cable(O, (-12.6, G + 1.98, 5.95), (-8.4, G + 1.98, 5.95), sag=0.09, radius=0.004, n=14)
    for cx, w, h, mat, sd in ((-11.4, 1.1, 1.15, 'curtain', 1), (-9.9, 0.8, 0.8, 'mattress', 2)):
        ph = sd * 1.7

        def fn(a, b, cx=cx, w=w, h=h, ph=ph):
            x = cx + (a - 0.5) * w
            t = 1 - b
            sag = 0.12 * 4 * ((x + 12.6) / 4.2) * (1 - (x + 12.6) / 4.2)
            y = G + 1.975 - sag - t * h * (1 - 0.12 * math.sin(a * 5 + ph) ** 2 * t)
            zz = 6.45 + math.sin(a * 11 + ph) * 0.05 * t + t * t * 0.12
            return V((x, y, zz))

        f.B.grid(O, mat, fn, 16, 10, lambda a, b, p: (a * w, b * h), size=(w, h), dens=0.4)
    # Straßenschutt, Ziegel, Müll
    for x, z, rad, n, mat in ((4.9, 2.6, 0.8, 90, 'brick_red'), (-7.9, 0.7, 0.6, 60, 'concrete'),
                              (14.6, -10.4, 1.0, 90, 'concrete'), (-3.5, -13.2, 0.9, 70, 'brick_red'),
                              (6.8, -13.3, 0.8, 60, 'concrete'), (0.8, 4.5, 2.5, 90, 'concrete')):
        f.rubble('out', x, z, rad, n, mat=mat, rmax=0.07, y=G + 0.004)
    for x, z in ((-1.8, 3.4), (4.4, 1.9), (-6.0, 2.6), (12.5, 1.0), (15.0, -5.2)):
        for i in range(r.randrange(3, 7)):
            px, pz = x + r.uniform(-0.8, 0.8), z + r.uniform(-0.8, 0.8)
            k = r.random()
            uv = ground_uv1(px + 0.1, pz + 0.1)
            if k < 0.5:
                prof = [(0.0, 0.0), (0.036, 0.0), (0.037, 0.17), (0.013, 0.23), (0.014, 0.29), (0.0, 0.29)]
                rot = Matrix.Rotation(r.random() * 6.28, 3, 'Y') @ Matrix.Rotation(PI / 2, 3, 'Z')
                f.B.lathe(O, r.choice(['glass_green', 'glass_brown']), (px, ground_y(px, pz) + 0.036, pz), prof, seg=9,
                          rot=rot, kind='borrow', chart='out:ground', uv1_fixed=uv)
            else:
                prof = [(0.0, 0.0), (0.033, 0.0), (0.033, 0.1), (0.0, 0.1)]
                rot = Matrix.Rotation(r.random() * 6.28, 3, 'Y') @ Matrix.Rotation(PI / 2, 3, 'Z')
                f.B.lathe(O, 'metal_rust', (px, ground_y(px, pz) + 0.03, pz), prof, seg=9, rot=rot, kind='borrow',
                          chart='out:ground', uv1_fixed=uv)
    # Papier im Hof
    # nichts auf die Veranda: das Papier leiht sich die Lightmap vom Boden darunter und wäre dort schwarz
    for x, z, n in ((0.5, 3.8, 9), (-0.8, 3.7, 5), (13.0, -1.0, 5), (-5.0, -13.4, 6)):
        for i in range(n):
            px, pz = x + r.uniform(-1.2, 1.2), z + r.uniform(-0.7, 0.7)
            yy = 0.004 if inside(px, pz, [PORCH]) else ground_y(px, pz) + 0.008
            u0, v0, u1, v1, asp = f.rects[f'paper{r.randrange(9)}']
            w = r.uniform(0.16, 0.28)
            h = w / asp
            R = Matrix.Rotation(r.random() * 6.28, 3, 'Y')
            q = [V((px, yy, pz)) + R @ V((dx, r.random() * 0.012, dz))
                 for dx, dz in ((-w / 2, h / 2), (w / 2, h / 2), (w / 2, -h / 2), (-w / 2, -h / 2))]
            f.B.face(O, 'decals', q, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], 'out:ground',
                     [ground_uv1(p.x, p.z) for p in q], kind='decal')


def facade_decals(f):
    """Schmierereien und Wasserläufe außen."""
    def ext(seg, a, y, w, name, off=0.004, ang=0.0):
        p0, p1, h, mat = L.EXTERIOR[seg]
        o = V((p0[0], 0, p0[1]))
        e = V((p1[0], 0, p1[1]))
        right = (e - o).normalized()
        normal = right.cross(UP).normalized()
        s = (a - o.x) / right.x if abs(right.x) > 0.5 else (a - o.z) / right.z
        u0, v0, u1, v1, asp = f.rects[name]
        hh = w / asp
        c = o + right * s + UP * y + normal * off
        pts, uv1 = [], []
        for dx, dy in ((-w / 2, -hh / 2), (w / 2, -hh / 2), (w / 2, hh / 2), (-w / 2, hh / 2)):
            pts.append(c + right * dx + UP * dy)
            uv1.append((s + dx, y + dy))
        f.B.face('out', 'decals', pts, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], f'out:ext{seg}', uv1, kind='decal')

    ext(0, -4.46, 1.55, 0.9, 'paint_getout')     # frei neben Fenster und Verandapfosten
    ext(0, -6.55, 1.2, 0.55, 'tag8')
    ext(0, 4.7, 1.45, 0.8, 'tag1')
    ext(0, 2.0, 1.7, 0.45, 'paint_red_x')
    ext(0, -1.5, 2.2, 0.5, 'streak0')
    ext(0, 5.4, 2.0, 0.55, 'streak2')
    ext(2, 8.2, 1.7, 1.7, 'paint_noexit')
    ext(2, 11.5, 1.3, 1.2, 'tag4')
    ext(2, 7.0, 3.2, 0.8, 'streak1')
    ext(2, 12.9, 3.0, 0.7, 'streak4')
    ext(3, -4.2, 1.6, 1.1, 'paint_arrow')
    ext(3, -11.0, 3.0, 0.9, 'streak3')
    ext(4, 10.0, 1.4, 1.5, 'tag5')
    ext(6, -6.6, 1.5, 0.9, 'tag10')
    ext(6, -2.0, 2.2, 0.6, 'streak5')


def yard(f):
    ground(f)
    path(f, [(0.0, 13.9), (0.15, 9.0), (-0.1, 5.5), (0.0, 2.75)], 1.9)
    path(f, [(20.4, -8.0), (17.0, -7.9), (14.6, -8.0)], 3.2, lift=0.013)
    path(f, [(-0.2, 5.0), (3.5, 3.4), (7.0, 1.6), (10.5, 0.6), (14.8, -1.8), (15.4, -6.0)], 1.5, lift=0.016)
    f.lv.cbox('gravel', (0.0, G - 0.0995, 8.3), (1.7, 0.2, 11.0))
    f.lv.cbox('gravel', (17.2, G - 0.0993, -8.0), (6.4, 0.2, 3.0))
    patches(f)
    tufts(f)
    fence(f)
    shed(f)
    junk(f)
    facade_decals(f)
    proxy_card(f)
    trees(f)


# ---------------------------------------------------------------------------------------------- Werkstatt
def workbench(f, x0, x1, z, depth):
    R = 'workshop'
    cx, w = (x0 + x1) / 2, x1 - x0
    cz = z - depth / 2
    f.box(R, 'wood_old', (cx, 0.9, cz), (w, 0.07, depth), grain='x', bevel=0.01)
    f.box(R, 'wood_raw', (cx, 0.28, cz), (w - 0.2, 0.035, depth - 0.12), grain='x', bevel=0.005)
    for px in (x0 + 0.08, cx, x1 - 0.08):
        for pz in (cz - depth / 2 + 0.08, cz + depth / 2 - 0.08):
            f.box(R, 'metal_dark', (px, 0.435, pz), (0.07, 0.86, 0.07), grain='y', skip=('-y', '+y'))
    f.lv.cbox('wood', (cx, 0.47, cz), (w, 0.94, depth))


def tool_silhouette(f, x, y, z, kind):
    R = 'workshop'
    if kind == 0:    # Hammer
        f.box(R, 'wood_old', (x, y, z), (0.03, 0.32, 0.022), grain='y')
        f.box(R, 'metal_dark', (x, y + 0.17, z), (0.14, 0.04, 0.035))
    elif kind == 1:  # Schraubenschlüssel
        f.box(R, 'metal_rust', (x, y, z), (0.024, 0.26, 0.012))
        for dy in (-0.14, 0.14):
            f.B.tube(R, 'metal_rust', [(x - 0.028, y + dy + 0.02 * (1 if dy > 0 else -1), z), (x - 0.016, y + dy, z),
                                       (x + 0.016, y + dy, z), (x + 0.028, y + dy + 0.02 * (1 if dy > 0 else -1), z)],
                     0.009, sides=5)
    elif kind == 2:  # Säge
        pts = [V((x - 0.04, y - 0.2, z)), V((x + 0.04, y - 0.2, z)), V((x + 0.07, y + 0.14, z)),
               V((x - 0.04, y + 0.14, z))]
        if newell(pts).z > 0:
            pts = pts[::-1]
        cid = f.B.uid('workshop:saw')
        f.B.chart(cid, R, 0.6)
        f.B.face(R, 'metal_rust', pts, [(p.x, p.y) for p in pts], cid, [(p.x - x + 0.1, p.y - y + 0.2) for p in pts])
        f.box(R, 'wood_old', (x + 0.015, y + 0.2, z), (0.11, 0.12, 0.024))
    else:            # Zange / Schraubendreher
        for dx in (-0.015, 0.015):
            f.B.tube(R, 'paint_red', [(x + dx * 2.4, y - 0.12, z), (x + dx * 0.5, y, z)], 0.009, sides=5)
            f.B.tube(R, 'metal_dark', [(x + dx * 0.5, y, z), (x - dx * 0.6, y + 0.1, z)], 0.007, sides=5)


def workshop(f):
    R = 'workshop'
    f.wd(R, 'w', -7.4, 1.6, 1.5, 'scrawl2')
    f.wd(R, 'n', 9.8, 1.55, 1.3, 'scrawl0')
    r = random.Random(314)
    P = f.P
    # Werkbank an der Südwand
    workbench(f, 5.95, 8.2, -3.02, 0.72)
    f.P('bench_vice_01', R, (6.3, 0.935, -3.55), PI, col=False)
    f.P('metal_toolbox', R, (7.55, 0.935, -3.3), PI + 0.2, col=False)
    f.P('handsaw_wood', R, (7.0, 0.935, -3.45), 1.1, roll=PI / 2, col=False)
    f.P('crowbar_01', R, (6.75, 0.94, -3.25), 1.4, tilt=PI / 2, col=False)
    f.P('spray_paint_bottles_02', R, (7.9, 0.935, -3.5), 0.3, col=False)
    for i in range(5):
        f.can(R, 6.55 + i * 0.12, 0.935, -3.13 - (i % 2) * 0.05)
    f.fd(R, 7.2, -3.4, 0.22, 'paper5', 0.5, y=0.938)
    f.P('plastic_crate_02', R, (6.5, 0.3, -3.35), 0.05, col=False)
    f.carton(R, 7.5, 0.3, -3.35, 0.4, 0.28, 0.34, 0.1, col=False)
    f.box(R, 'wood_raw', (7.05, 1.65, -3.022), (1.9, 0.85, 0.025), grain='x')
    for i, x in enumerate((6.3, 6.55, 6.82, 7.1, 7.36, 7.62, 7.86)):
        tool_silhouette(f, x, 1.66 + (i % 3) * 0.04, -3.052, i % 4)
    f.wd(R, 's', 7.05, 2.55, 0.9, 'tag7')
    # Regale an der Nordwand
    P('steel_frame_shelves_03', R, (6.95, 0, -11.82), 0)
    P('steel_frame_shelves_03', R, (9.8, 0, -11.82), 0)
    for x, n in ((6.95, 7), (9.8, 6)):
        for i in range(n):
            yy = r.choice([0.12, 0.76, 1.4])
            px = x + r.uniform(-0.95, 0.95)
            k = r.random()
            if k < 0.4:
                f.carton(R, px, yy, -11.82, r.uniform(0.26, 0.42), r.uniform(0.18, 0.34), r.uniform(0.28, 0.45),
                         r.uniform(-0.2, 0.2), col=False)
            elif k < 0.6:
                P('metal_jerrycan', R, (px, yy, -11.82), r.uniform(-0.3, 0.3), col=False)
            else:
                for j in range(r.randrange(2, 5)):
                    f.can(R, px + j * 0.09, yy, -11.75 - r.random() * 0.15)
    f.cover(6.95, -11.0, 0, 1, low=False)
    P('old_military_compressor', R, (12.95, 0, -11.2), PI / 2, dens=0.55)
    P('portable_generator', R, (12.15, 0, -11.75), 0.15)
    # Fässer in der Nordostecke
    for x, z, m, yw in ((13.2, -10.0, 'Barrel_01', 0.2), (12.6, -10.15, 'barrel_03', 1.8), (13.15, -9.4, 'barrel_03', 3.0)):
        P(m, R, (x, 0, z), yw)
    f.cover(11.9, -10.15, -1, 0)
    # Mittlere Deckungen: Kisten, Paletten
    P('wooden_military_crate', R, (9.3, 0, -8.45), 0.15)
    P('wooden_military_crate', R, (9.35, 0.47, -8.47), 0.02)
    P('old_military_crate', R, (10.75, 0, -8.35), 1.7)
    P('wooden_crate_01', R, (10.65, 0.0, -9.1), 0.4)
    P('wooden_crate_01', R, (10.62, 0.35, -9.08), 0.15)
    f.cover(9.3, -9.25, 0, -1)
    f.cover(9.2, -7.65, 0, 1)
    f.cover(11.5, -8.4, 1, 0)
    for i in range(3):
        pallet(f, R, 11.35, i * 0.145, -5.7, 0.08 + r.uniform(-0.1, 0.1), col=False)
    f.carton(R, 11.15, 0.435, -5.75, 0.5, 0.4, 0.45, 0.2)
    f.carton(R, 11.7, 0.435, -5.65, 0.42, 0.34, 0.5, -0.3)
    f.carton(R, 11.3, 0.835, -5.75, 0.4, 0.3, 0.36, -0.1, open_=True, col=False)
    f.lv.cbox('wood', (11.35, 0.45, -5.7), (1.2, 0.9, 0.8), 0.08)
    f.cover(11.35, -6.45, 0, -1)
    f.cover(11.35, -4.95, 0, 1)
    P('Barrel_01', R, (8.15, 0, -5.9), 0.9)
    P('barrel_03', R, (8.75, 0, -5.55), 2.1)
    f.cover(8.4, -6.5, 0, -1)
    pallet(f, R, 8.0, 0, -7.9, 0.9)
    # Ostwand: Rolli, Gestelle, Bohrmaschine
    P('worn_metal_rack', R, (13.25, 0, -3.95), -PI / 2)
    P('worn_metal_rack', R, (13.25, 0, -5.0), -PI / 2)
    for yy in (0.28, 0.78, 1.3, 1.82):
        for z in (-3.9, -5.0):
            if r.random() < 0.55:
                f.carton(R, 13.25, yy, z + r.uniform(-0.15, 0.15), 0.4, r.uniform(0.18, 0.3), 0.34, r.uniform(-0.15, 0.15),
                         col=False)
            else:
                for j in range(3):
                    f.can(R, 13.2 + r.uniform(-0.1, 0.1), yy, z - 0.2 + j * 0.16)
    P('old_drill_press', R, (12.5, 0, -3.35), PI)
    P('metal_tool_chest', R, (11.5, 0, -3.32), PI)
    P('tool_cart', R, (10.65, 0, -3.5), PI + 0.15)
    P('hand_truck', R, (13.2, 0, -6.15), -PI / 2 + 0.2, col=False)
    P('portable_welding_cart', R, (6.45, 0, -7.5), PI / 2 + 0.3)
    P('barrel_stove', R, (6.35, 0, -8.7), 0.4)
    f.B.tube(R, 'metal_rust', [(6.35, 0.85, -8.7), (6.35, 2.4, -8.7), (6.2, 2.62, -8.7), (5.76, 2.72, -8.7)], 0.085,
             sides=10)
    P('propane_tank', R, (6.05, 0, -6.65), 0.3)
    P('propane_tank', R, (6.1, 0, -6.28), 2.3)
    P('wooden_ladder', R, (6.1, 0, -5.1), PI / 2, col=False)
    P('wooden_broom', R, (5.9, 0, -9.5), PI / 2, roll=0.0, tilt=0.0, col=False)
    P('sledgehammer_01', R, (8.35, 0, -3.15), 0.2, tilt=-0.12, col=False)
    P('rusted_wheel_rim_01', R, (12.2, 0.0, -11.0), 0.7, tilt=PI / 2, col=False)
    P('old_tyre', R, (13.35, 0, -11.95), PI / 2, col=False)
    for i in range(4):
        P('old_tyre', R, (12.55 + r.uniform(-0.04, 0.04), i * 0.164, -9.0 + r.uniform(-0.04, 0.04)), r.random() * 6.28,
          tilt=PI / 2, col=False)
    f.lv.cbox('fabric', (12.55, 0.33, -9.0), (0.62, 0.66, 0.62))
    # Boden: Ölflecken, Schutt, Papier, Dosen
    for x, z, w, a, nm in ((9.0, -10.2, 2.0, 0.4, 'stain7'), (7.4, -6.2, 1.5, 2.0, 'stain4'),
                           (12.0, -7.6, 1.8, 1.1, 'stain1'), (10.2, -4.4, 1.2, 0.2, 'stain8'),
                           (8.2, -9.6, 1.0, 2.6, 'stain5'), (12.8, -5.6, 1.1, 1.4, 'stain2')):
        f.fd(R, x, z, w, nm, a, y=0.003 + r.random() * 0.003)
    f.papers(R, 7.0, -4.6, 1.0, 10)
    f.papers(R, 9.8, -10.4, 1.2, 8)
    f.rubble(R, 9.7, -7.8, 0.9, 120, mat='concrete', rmax=0.05)
    f.rubble(R, 13.1, -12.0, 0.5, 50, mat='brick_shop', rmax=0.07)
    f.rubble(R, 6.2, -11.9, 0.6, 60, mat='brick_shop', rmax=0.07)
    f.splinters(R, 9.6, -7.2, 1.5, 22, 0.15, 0.8)
    f.litter(R, 6.4, -4.4, 0.4, 8)
    f.litter(R, 12.9, -8.6, 0.4, 6)
    f.litter(R, 8.6, -11.2, 0.35, 5)
    # Wände
    f.wd(R, 'w', -5.6, 1.9, 1.2, 'tag3')
    f.wd(R, 'w', -9.4, 1.6, 0.8, 'tag11')
    f.wd(R, 'n', 11.6, 1.45, 1.1, 'paint_arrow', flip=True)
    f.wd(R, 'e', -10.4, 1.9, 1.2, 'tag5', check=False)
    f.wd(R, 'e', -3.4, 2.6, 0.8, 'streak2', h=1.6)
    f.wd(R, 'n', 6.2, 3.2, 0.7, 'streak0', h=1.8)
    f.wd(R, 'n', 13.0, 3.3, 0.8, 'streak3', h=1.6)
    f.wd(R, 'w', -11.3, 3.3, 0.9, 'streak4', h=1.7)
    f.wd(R, 's', 10.3, 2.2, 1.0, 'paint_tally')
    P('dartboard', R, (5.785, 1.75, -6.0), PI / 2, col=False)
    f.wire(R, 'w', -3.1, 2.9, -12.1, 3.0, sag=0.12)
    f.wire(R, 'n', 5.8, 3.0, 13.5, 3.1, sag=0.18)
    P('power_box_01', R, (5.93, 1.4, -4.4), PI / 2, col=False)
    # Kettenzug am Binder
    x, z = 9.8, -6.6
    for k in range(34):
        y = L.HW - 0.55 - k * 0.055
        f.B.tube(R, 'metal_dark', [(x - 0.012 * (k % 2), y, z - 0.012 * ((k + 1) % 2)),
                                   (x + 0.012 * (k % 2), y - 0.035, z + 0.012 * ((k + 1) % 2)),
                                   (x - 0.012 * (k % 2), y - 0.062, z - 0.012 * ((k + 1) % 2))], 0.0055, sides=4,
                 dens=0.2, cap=False)
    f.B.tube(R, 'metal_rust', [(x, 1.89, z), (x, 1.78, z), (x + 0.07, 1.74, z), (x + 0.09, 1.82, z)], 0.016, sides=6)
    # Hängelampen
    for name, lx, lz, night, power in (('shop_a', 7.9, -5.4, True, 55.0), ('shop_b', 11.2, -9.3, False, 55.0)):
        P('hanging_industrial_lamp', R, (lx, L.HW - 0.04, lz), 0, anchor='top', col=False)
        y = L.HW - 0.04 - 1.25
        f.bulb(name, R, (lx, y, lz), 0.05, glow=night)
        f.lamp(name, R, (lx, y - 0.12, lz), power, True, night, radius=0.08)
