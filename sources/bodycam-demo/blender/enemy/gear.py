"""Ausruestung: Plattentraeger, Taschen, Funkgeraet, Guertel, Holster, Knieschoner, Helm, Gehoerschutz.

build(detail) liefert einen Builder: detail=0 Lowpoly (Spiel), detail=1 feine Fassung fuer das Normal-Bake.
Inselnamen: 'art|name...' - die Art steuert die Bemalung in textures.py.
"""
import math
from mathutils import Vector, Matrix
from skel import V
from meshlib import Builder, smoothstep, mix_weights, superellipse, loft
from clothing import grid_faces, TORSO, LEG
from prims import rbox, rot_x, rot_y, rot_z, sweep, band, lathe, catmull


def _interp(table, z, col):
    rows = sorted(table, key=lambda r: r[0])
    if z <= rows[0][0]:
        return rows[0][col]
    for a, b in zip(rows, rows[1:]):
        if a[0] <= z <= b[0]:
            t = (z - a[0]) / (b[0] - a[0])
            return a[col] * (1 - t) + b[col] * t
    return rows[-1][col]


def torso_surf(z, ang, off=0.0, n=2.45):
    """Punkt und Normale auf der Jackenoberflaeche. ang 90 Grad = vorn."""
    cy, rx, ryf, ryb = (_interp(TORSO, z, i) for i in (1, 2, 3, 4))
    x, y = superellipse(rx, ryf, n, ang)
    if y < 0:
        y *= ryb / ryf
    p = V(-x, cy - y, z)
    nx = math.copysign(abs(x / rx) ** (n - 1), x) / rx
    ny = math.copysign(abs(y / (ryf if y >= 0 else ryb)) ** (n - 1), y) / (ryf if y >= 0 else ryb)
    nrm = V(-nx, -ny, 0).normalized()
    return p + nrm * off, nrm


def leg_surf(side, z, ang, off=0.0):
    s = 1 if side == 'L' else -1
    cx, cy, rx, ryf, ryb = (_interp(LEG, z, i) for i in (1, 2, 3, 4, 5))
    x, y = superellipse(rx, ryf, 2.15, ang)
    if y < 0:
        y *= ryb / ryf
    p = V(s * cx - x, cy - y, z)
    nrm = V(-x / rx ** 2, -y / (ryf if y >= 0 else ryb) ** 2, 0).normalized()
    return p + nrm * off, nrm


def chest_w(p):
    k = smoothstep(1.18, 1.27, p.z)
    return mix_weights(('spine', 1 - k), ('chest', k))


CHEST = {'chest': 1.0}
HIPS = {'hips': 0.72, 'spine': 0.28}


def build(detail=0, leg_fn=None):
    leg = leg_fn or leg_surf
    B = Builder()
    d = detail
    seg = lambda lo, hi: hi if d else lo
    bev = seg(1, 3)

    def box(w, h, dp, r, wf, island, pos, mats=None, mids=(1, 1, 1), bend=0.0, skip=()):
        m = tuple(mm * (4 if d else 1) for mm in mids)
        deform = (lambda p: V(p.x, p.y + bend * p.x * p.x, p.z)) if bend else None
        rbox(B, w, h, dp, r, wf, island, mids=m, bevel=bev, mat3=mats, pos=pos, deform=deform, skip=skip)

    # ------------------------------------------------------------ Plattentraeger
    tilt = rot_x(math.radians(-3))
    box(0.285, 0.295, 0.040, 0.016, chest_w, 'molle|plate_f', (0, -0.147, 1.305), tilt, mids=(5, 1, 4), bend=1.35)
    box(0.295, 0.345, 0.046, 0.018, chest_w, 'molle|plate_b', (0, 0.164, 1.305), None, mids=(5, 1, 4), bend=-1.25)

    # Kummerbund: nur die Seiten, Mitte liegt unter den Platten
    sides = lambda a: abs(math.cos(a)) > 0.42
    band(B, lambda z, a: torso_surf(z, a, 0.006), 1.158, 1.262, 0.017, chest_w, 'molle|cummer', count=seg(28, 84), keep=sides)

    # Schultergurte
    for s in (-1, 1):
        path = [(s * 0.100, -0.158, 1.428), (s * 0.108, -0.128, 1.472), (s * 0.114, -0.072, 1.508),
                (s * 0.116, 0.012, 1.530), (s * 0.115, 0.085, 1.508), (s * 0.110, 0.140, 1.470), (s * 0.104, 0.170, 1.440)]

        def strap_w(p, s=s):
            k = smoothstep(1.46, 1.51, p.z) * 0.35
            return mix_weights(('chest', 1 - k), ('shoulder_' + ('L' if s > 0 else 'R'), k))
        sweep(B, path, 0.032, 0.008, strap_w, 'strap|shoulder%d' % s, segs=seg(8, 16), n=3.5, side_hint=(1, 0, 0), per=seg(1, 5))

    # Magazintaschen: drei vorn, mit Klappen; links offen mit herausstehendem Magazin
    for i, x in enumerate((-0.089, 0.0, 0.089)):
        yy = -0.182 + 1.35 * x * x
        a = -x * 2.7
        box(0.083, 0.148, 0.036, 0.012, chest_w, 'pouch|mag%d' % i, (x, yy, 1.207), rot_z(a), mids=(2, 1, 2), skip=('back',))
        if i < 2:
            box(0.086, 0.050, 0.044, 0.014, chest_w, 'flap|mag%d' % i, (x, yy - 0.001, 1.276), rot_z(a), mids=(2, 1, 1), skip=('back',))
        else:
            box(0.064, 0.060, 0.024, 0.006, chest_w, 'poly|magtop', (x - 0.004, yy + 0.002, 1.297), rot_z(a) @ rot_x(math.radians(-6)))
            box(0.012, 0.075, 0.040, 0.004, chest_w, 'strap|bungee', (x, yy - 0.002, 1.262), rot_z(a))

    # Brusttasche oben, PTT-Taste
    box(0.175, 0.082, 0.028, 0.012, CHEST, 'pouch|admin', (-0.006, -0.176, 1.378), rot_x(math.radians(-5)), mids=(3, 1, 1), bend=1.2, skip=('back',))
    box(0.040, 0.055, 0.022, 0.008, CHEST, 'poly|ptt', (0.113, -0.172, 1.438), rot_x(math.radians(-25)))

    # Funktasche links hinten mit Geraet und Antenne
    box(0.050, 0.135, 0.078, 0.012, chest_w, 'pouch|radio', (0.198, 0.062, 1.235), rot_z(math.radians(8)), mids=(1, 2, 2), skip=('right',))
    box(0.036, 0.070, 0.058, 0.008, CHEST, 'poly|radio', (0.199, 0.060, 1.328), rot_z(math.radians(8)))
    lathe(B, (0.200, 0.080, 1.355), (0, 0.06, 1), [(0.0, 0.0095), (0.025, 0.0095)], CHEST, 'poly|knob', segs=seg(6, 12))
    sweep(B, [(0.200, 0.080, 1.378), (0.203, 0.096, 1.47), (0.207, 0.108, 1.56), (0.214, 0.115, 1.655)], 0.0055, 0.0045, CHEST,
          'poly|antenna', segs=seg(5, 8), side_hint=(1, 0, 0), per=seg(1, 4), taper=lambda t: 1.0 - 0.45 * t)

    # Verbandtasche rechts hinten, Rueckentasche
    box(0.060, 0.115, 0.095, 0.020, chest_w, 'pouch|ifak', (-0.198, 0.062, 1.215), rot_z(math.radians(-8)), mids=(1, 2, 2), skip=('left',))
    box(0.215, 0.235, 0.050, 0.023, chest_w, 'molle|backpack', (0, 0.205, 1.285), None, mids=(3, 1, 3), bend=-0.8, skip=('front',))
    box(0.150, 0.080, 0.022, 0.010, chest_w, 'flap|backlid', (0, 0.229, 1.345), None, mids=(2, 1, 1), bend=-0.8, skip=('front',))

    # Kabel vom Funkgeraet zur PTT-Taste und zum Gehoerschutz
    sweep(B, [(0.185, 0.045, 1.352), (0.165, 0.10, 1.43), (0.128, 0.085, 1.525), (0.122, -0.02, 1.545), (0.118, -0.125, 1.490), (0.113, -0.172, 1.462)],
          0.0042, 0.0042, CHEST, 'poly|cable', segs=seg(4, 8), per=seg(1, 4), caps=False)

    def cable_w(p):
        k = smoothstep(1.52, 1.62, p.z)
        return mix_weights(('chest', 1 - k), ('head', k))
    sweep(B, [(0.122, 0.02, 1.545), (0.112, 0.062, 1.585), (0.106, 0.040, 1.630)], 0.0038, 0.0038, cable_w, 'poly|cable2',
          segs=seg(4, 8), per=seg(2, 5), caps=False)

    # ------------------------------------------------------------ Guertel
    band(B, lambda z, a: torso_surf(z, a, 0.004, n=2.35), 1.040, 1.100, 0.014, HIPS, 'strap|belt', count=seg(28, 84))
    box(0.070, 0.052, 0.016, 0.006, HIPS, 'metal|buckle', (0, -0.129, 1.070))

    def hipbox(ang_deg, z, w, h, dp, r, island, off=0.016, mids=(1, 1, 1), skip=(), wf=HIPS):
        a = math.radians(ang_deg)
        p, n = torso_surf(z, a, off + dp / 2, n=2.35)
        m = rot_z(math.atan2(n.x, -n.y))
        box(w, h, dp, r, wf, island, p, m, mids=mids, skip=skip)

    hipbox(232, 0.985, 0.145, 0.160, 0.058, 0.026, 'sack|dump', off=0.006, mids=(3, 2, 3))
    hipbox(122, 1.035, 0.040, 0.105, 0.034, 0.010, 'pouch|pmag0')
    hipbox(139, 1.035, 0.040, 0.105, 0.034, 0.010, 'pouch|pmag1')
    hipbox(318, 1.035, 0.095, 0.115, 0.055, 0.018, 'pouch|util', mids=(2, 1, 2))
    hipbox(52, 1.048, 0.072, 0.075, 0.040, 0.014, 'pouch|small')
    hipbox(272, 1.040, 0.120, 0.085, 0.048, 0.018, 'pouch|rear', mids=(2, 1, 1))

    # ------------------------------------------------------------ Holster am rechten Oberschenkel
    T = {'thigh_R': 1.0}

    def drop_w(p):
        k = smoothstep(1.03, 0.90, p.z)
        return mix_weights(('hips', 1 - k), ('thigh_R', k))
    sweep(B, [(-0.178, -0.012, 1.060), (-0.200, -0.016, 0.995), (-0.206, -0.016, 0.890), (-0.204, -0.012, 0.798)], 0.026, 0.005, drop_w,
          'strap|drop', segs=seg(6, 12), n=4, side_hint=(0, 1, 0), per=seg(1, 4))
    box(0.022, 0.135, 0.100, 0.008, T, 'poly|platform', (-0.208, -0.006, 0.748), mids=(1, 2, 2))
    box(0.040, 0.165, 0.064, 0.016, T, 'leather|holster', (-0.236, -0.012, 0.741), rot_x(math.radians(-6)), mids=(1, 1, 2))
    box(0.030, 0.045, 0.082, 0.008, T, 'metal|slide', (-0.236, 0.000, 0.836), rot_x(math.radians(-6)))
    box(0.030, 0.095, 0.036, 0.011, T, 'poly|pgrip', (-0.236, 0.040, 0.841), rot_x(math.radians(26)), mids=(1, 1, 2))
    for z0 in (0.752, 0.686):
        band(B, lambda z, a: leg('R', z, a, 0.004), z0, z0 + 0.032, 0.007, T, 'strap|thigh%d' % int(z0 * 100), count=seg(24, 72))

    # ------------------------------------------------------------ Knieschoner
    for side, s in (('L', 1), ('R', -1)):
        wp = {'shin_' + side: 0.85, 'thigh_' + side: 0.15}
        n = seg(14, 28)
        prof = [(-0.070, 0.058, 0.086), (-0.086, 0.064, 0.091), (-0.100, 0.060, 0.086), (-0.109, 0.050, 0.074),
                (-0.115, 0.032, 0.052), (-0.118, 0.012, 0.022)]
        if d:
            prof = [tuple(c) for c in catmull(prof, 3)]
        rings = []
        for yy, rx, rz in prof:
            r = []
            for i in range(n):
                a = math.tau * i / n
                x, z = superellipse(rx, rz, 3.0, a)
                r.append(V(s * 0.108 + x, yy + 3.2 * x * x + 0.9 * z * z, 0.508 + z))
            rings.append(r)
        loft(B, rings, [dict(wp)] * len(rings), 'knee|%s' % side, cap_end=True, flip=True)
        for z0, bone in ((0.570, 'thigh_'), (0.418, 'shin_')):
            band(B, lambda z, a, side=side: leg(side, z, a, 0.004), z0, z0 + 0.024, 0.006, {bone + side: 1.0},
                 'strap|knee%s%d' % (side, int(z0 * 100)), count=seg(22, 66))

    helmet(B, d, box)
    return B


# --------------------------------------------------------------------------- Helm, Gehoerschutz, Kinnriemen
HC = V(0.0, 0.006, 1.702)
HA, HB, HCZ = 0.116, 0.134, 0.119


def _rim(phi):
    """Unterkante je Richtung. phi = 90 Grad vorn."""
    pts = [(0, 1.714), (35, 1.712), (65, 1.722), (90, 1.727), (115, 1.722), (145, 1.712), (180, 1.714),
           (210, 1.700), (240, 1.668), (270, 1.660), (300, 1.668), (330, 1.700), (360, 1.714)]
    a = math.degrees(phi) % 360
    for (a0, z0), (a1, z1) in zip(pts, pts[1:]):
        if a0 <= a <= a1:
            t = (a - a0) / (a1 - a0)
            t = t * t * (3 - 2 * t)
            return z0 + (z1 - z0) * t
    return 1.714


def helmet_point(phi, z, off=0.0):
    k = (z - HC.z) / HCZ
    f = math.sqrt(max(0.0, 1 - max(0.0, k) ** 2)) if k > 0 else 1.0 - 0.1 * k * k
    x, y = superellipse(HA + off, HB + off, 2.15, phi)
    return V(x * f, HC.y - y * f, z)


def helmet(B, d, box):
    H = {'head': 1.0}
    n = 56 if d else 24
    m = 16 if d else 7
    rows = []
    thick = [(-0.012, 0.014), (-0.006, 0.000)]             # (Versatz, Hoehe ueber Kante): Innenfutter, Kante
    for off, dz in thick:
        rows.append([B.vert(helmet_point(math.tau * i / n, _rim(math.tau * i / n) + dz, off), H) for i in range(n)])
    for j in range(m):
        t = j / m
        ang = t * math.pi / 2
        row = []
        for i in range(n):
            phi = math.tau * i / n
            z0 = _rim(phi) + (0.004 if j == 0 else 0.0)
            if j == 0:
                z = z0
            else:
                z = z0 + (HC.z + HCZ - z0) * math.sin(ang) ** 0.92
            row.append(B.vert(helmet_point(phi, z, 0.0035 if j == 0 else 0.0), H))
        rows.append(row)
    grid_faces(B, rows[:2], 'poly|helmliner', seam=n * 3 // 4)
    grid_faces(B, rows[1:], 'helmet|shell', seam=n * 3 // 4)
    top = B.vert(V(0, HC.y, HC.z + HCZ), H)
    r = rows[-1]
    for i in range(n):
        tri = [r[i], r[(i + 1) % n], top]
        B.face(tri, [(B.v[v].x, B.v[v].y) for v in tri], 'helmet|top')
    # Anbauten
    box(0.052, 0.040, 0.016, 0.005, H, 'metal|shroud', helmet_point(math.pi / 2, 1.772, 0.004), rot_x(math.radians(-38)))
    for s, phi in ((1, math.pi), (-1, 0.0)):
        p = helmet_point(phi, 1.738, 0.003)
        box(0.010, 0.020, 0.125, 0.004, H, 'poly|rail%d' % s, (p.x, p.y + 0.004, p.z), rot_x(math.radians(3)), mids=(1, 2, 1))
    box(0.074, 0.046, 0.026, 0.010, H, 'pouch|counter', helmet_point(3 * math.pi / 2, 1.712, 0.008), rot_x(math.radians(14)), mids=(2, 1, 1), skip=('front',))
    # Gehoerschutz
    for s in (-1, 1):
        box(0.044, 0.092, 0.070, 0.022, H, 'headset|cup%d' % s, (s * 0.1025, 0.012, 1.668), rot_z(s * math.radians(3)), mids=(1, 2, 2))
        box(0.016, 0.060, 0.044, 0.008, H, 'poly|cuplid%d' % s, (s * 0.127, 0.012, 1.668), rot_z(s * math.radians(3)))
        sweep(B, [(s * 0.113, 0.012, 1.708), (s * 0.116, 0.010, 1.735)], 0.006, 0.004, H, 'metal|hsarm%d' % s, segs=6, side_hint=(0, 1, 0))
    # Kinnriemen
    path = [(0.105, -0.022, 1.716), (0.087, -0.048, 1.662), (0.068, -0.067, 1.610), (0.036, -0.092, 1.575), (0.0, -0.103, 1.565),
            (-0.036, -0.092, 1.575), (-0.068, -0.067, 1.610), (-0.087, -0.048, 1.662), (-0.105, -0.022, 1.716)]
    sweep(B, path, 0.0072, 0.0022, H, 'strap|chin', segs=6 if not d else 12, n=4, side_hint=(0, 0, 1), per=1 if not d else 4)
