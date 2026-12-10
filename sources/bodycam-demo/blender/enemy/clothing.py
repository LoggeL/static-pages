"""Jacke, Hose, Stiefel: Kaefige mit sauberer Topologie, Gewichten und UVs; Highpoly mit Falten."""
import math
import numpy as np
from mathutils import Vector
from skel import V, J
from meshlib import Builder, ring, smoothstep, chain, mix_weights, superellipse

UP = V(0, 0, 1)
FRONT = V(0, -1, 0)


def grid_faces(B, rows, island, seam=0, closed=True, v0=0.0, skip=None, mat=0):
    """Vierecke zwischen aufeinanderfolgenden Vertex-Ringen (Indizes in B). UV in Metern."""
    n = len(rows[0])
    P = B.v
    m = n if closed else n - 1
    u = [0.0] * (n + 1)
    for i in range(m):
        a, b = (seam + i) % n, (seam + i + 1) % n
        u[i + 1] = u[i] + sum((P[r[b]] - P[r[a]]).length for r in rows) / len(rows)
    v = [v0]
    for k in range(1, len(rows)):
        v.append(v[-1] + sum((P[rows[k][i]] - P[rows[k - 1][i]]).length for i in range(n)) / n)
    for k in range(len(rows) - 1):
        for i in range(m):
            a, b = (seam + i) % n, (seam + i + 1) % n
            if skip and skip(k, a):
                continue
            B.face([rows[k][a], rows[k][b], rows[k + 1][b], rows[k + 1][a]],
                   [(u[i], v[k]), (u[i + 1], v[k]), (u[i + 1], v[k + 1]), (u[i], v[k + 1])], island, mat)


# =========================================================================== Hose
PN = 24
# z, cy, halbe Breite, Tiefe vorn, Tiefe hinten
PELVIS = [(1.078, 0.002, 0.152, 0.104, 0.108),
          (1.050, 0.002, 0.154, 0.106, 0.110),
          (1.015, 0.002, 0.163, 0.110, 0.120),
          (0.975, 0.004, 0.172, 0.112, 0.131),
          (0.935, 0.006, 0.176, 0.110, 0.136),
          (0.892, 0.006, 0.174, 0.104, 0.128)]
CROTCH = [(0.092, 0.862), (0.052, 0.832), (0.008, 0.822), (-0.034, 0.832), (-0.070, 0.856)]  # hinten -> vorn
# z, Mitte x, Mitte y, halbe Breite, Tiefe vorn, Tiefe hinten
LEG = [(0.822, 0.103, 0.004, 0.093, 0.100, 0.110),
       (0.778, 0.105, 0.003, 0.091, 0.098, 0.103),
       (0.728, 0.106, 0.002, 0.088, 0.095, 0.097),
       (0.672, 0.107, 0.000, 0.084, 0.091, 0.090),
       (0.616, 0.108, -0.002, 0.079, 0.086, 0.083),
       (0.568, 0.108, -0.004, 0.073, 0.081, 0.077),
       (0.532, 0.108, -0.006, 0.071, 0.080, 0.073),
       (0.505, 0.108, -0.006, 0.070, 0.079, 0.071),
       (0.478, 0.108, -0.004, 0.069, 0.077, 0.071),
       (0.446, 0.109, -0.001, 0.069, 0.073, 0.076),
       (0.405, 0.110, 0.003, 0.072, 0.072, 0.083),
       (0.358, 0.111, 0.008, 0.073, 0.073, 0.086),
       (0.312, 0.112, 0.012, 0.074, 0.075, 0.085),
       (0.274, 0.113, 0.015, 0.078, 0.080, 0.086),
       (0.246, 0.113, 0.016, 0.083, 0.087, 0.090),
       (0.222, 0.114, 0.017, 0.080, 0.084, 0.086),
       (0.206, 0.114, 0.018, 0.072, 0.076, 0.078),
       (0.190, 0.114, 0.018, 0.052, 0.056, 0.058),
       (0.168, 0.114, 0.018, 0.047, 0.051, 0.053)]


def pants_cage():
    B = Builder()
    meta = []                       # je Vertex ('pelvis'|'leg_L'|'leg_R')

    def add(p, w, tag):
        meta.append(tag)
        return B.vert(p, w)

    def pelvis_w(p):
        k = smoothstep(1.0, 0.86, p.z) * smoothstep(0.015, 0.10, abs(p.x))
        k *= 0.55 if p.y < 0 else 0.42
        s = 'L' if p.x > 0 else 'R'
        w = mix_weights(('hips', 1 - k), ('thigh_' + s, k))
        sp = smoothstep(1.03, 1.1, p.z) * 0.45
        return mix_weights((w, 1 - sp), ('spine', sp))

    rows = []
    for z, cy, rx, ryf, ryb in PELVIS:
        pts = ring((0, cy, z), UP, FRONT, rx, ryf, PN, n=2.35, ry_back=ryb)
        rows.append([add(p, pelvis_w(p), 'pelvis') for p in pts])
    grid_faces(B, rows, 'pelvis', seam=18)
    bottom = rows[-1]
    crotch = [add(V(0, y, z), {'hips': 0.6, 'thigh_L': 0.2, 'thigh_R': 0.2}, 'pelvis') for y, z in CROTCH]

    for side, s in (('L', 1), ('R', -1)):
        if side == 'L':
            top = [bottom[i] for i in range(6, 19)] + crotch
            ang = [90 + i * 15 for i in range(13)] + [270 + k * 30 for k in range(1, 6)]
        else:
            top = [bottom[i % PN] for i in range(18, 31)] + crotch[::-1]
            ang = [270 + i * 15 for i in range(13)] + [90 + k * 30 for k in range(1, 6)]
        legrows = [top]
        for z, cx, cy, rx, ryf, ryb in LEG:
            r = []
            for a in ang:
                t = math.radians(a)
                x, y = superellipse(rx, ryf, 2.15, t)
                if y < 0:
                    y *= ryb / ryf
                p = V(s * cx - x, cy - y, z)
                back = max(0.0, -math.sin(t))
                knee = chain(0.505 - z + (back - 0.5) * 0.012, [(0.0, 0.062 - 0.026 * back, 'thigh_' + side, 'shin_' + side)])
                h = smoothstep(0.70, 0.86, z) * (0.28 if back < 0.5 else 0.36)
                inner = max(0.0, math.cos(t) * s)
                w = mix_weights((knee, 1 - h), ('hips', h))
                if z > 0.8 and inner > 0.6:
                    w = mix_weights((w, 0.85), ('hips', 0.15))
                r.append(add(p, w, 'leg_' + side))
            legrows.append(r)
        # Naht innen
        grid_faces(B, legrows, 'leg_' + side, seam=15, v0=0.0)
    return B, meta


# =========================================================================== Jacke
JN = 28
# z, cy, halbe Breite, Tiefe vorn, Tiefe hinten
TORSO = [(0.948, 0.004, 0.188, 0.126, 0.146),
         (0.975, 0.004, 0.186, 0.123, 0.144),
         (1.012, 0.003, 0.172, 0.114, 0.128),
         (1.055, 0.002, 0.163, 0.111, 0.118),
         (1.095, 0.002, 0.160, 0.110, 0.114),
         (1.135, 0.002, 0.166, 0.118, 0.116),
         (1.180, 0.003, 0.170, 0.122, 0.118),
         (1.222, 0.004, 0.176, 0.127, 0.122),
         (1.262, 0.006, 0.182, 0.132, 0.126),
         (1.300, 0.008, 0.186, 0.135, 0.130),   # 9: Achsel unten
         (1.336, 0.010, 0.190, 0.136, 0.132),
         (1.372, 0.012, 0.193, 0.134, 0.133),
         (1.408, 0.014, 0.195, 0.126, 0.132),
         (1.444, 0.016, 0.192, 0.112, 0.128),
         (1.478, 0.016, 0.172, 0.092, 0.114),   # 14: Achsel oben
         (1.505, 0.015, 0.122, 0.080, 0.096),
         (1.526, 0.012, 0.078, 0.072, 0.082),
         (1.550, 0.006, 0.068, 0.072, 0.074),
         (1.578, 0.002, 0.067, 0.072, 0.072)]
ARM_LO, ARM_HI, ARM_C0 = 9, 14, 12
# s (ab Schultergelenk), Radius oben/unten, Radius vorn/hinten, Versatz nach oben-aussen
SLEEVE = [(0.040, 0.066, 0.078, -0.010),
          (0.068, 0.064, 0.072, -0.006),
          (0.098, 0.062, 0.067, -0.002),
          (0.130, 0.061, 0.064, 0.000),
          (0.165, 0.058, 0.061, 0.000),
          (0.200, 0.056, 0.059, 0.000),
          (0.232, 0.054, 0.058, 0.000),
          (0.262, 0.053, 0.057, 0.000),
          (0.285, 0.053, 0.056, 0.000),
          (0.302, 0.054, 0.057, 0.000),
          (0.320, 0.055, 0.058, 0.000),
          (0.345, 0.058, 0.059, 0.000),
          (0.375, 0.057, 0.058, 0.000),
          (0.408, 0.054, 0.055, 0.000),
          (0.442, 0.050, 0.052, 0.000),
          (0.474, 0.047, 0.049, 0.000),
          (0.503, 0.048, 0.050, 0.000),
          (0.525, 0.044, 0.047, 0.000),
          (0.540, 0.036, 0.040, 0.000),
          (0.566, 0.035, 0.039, 0.000)]


def arm_point(side, s):
    """Punkt auf der Armachse (Schulter-Ellbogen-Handgelenk) im Abstand s, plus Richtung."""
    sh, el = J['upperarm_' + side]
    wr = J['forearm_' + side][1]
    l1 = (el - sh).length
    d1, d2 = (el - sh).normalized(), (wr - el).normalized()
    k = smoothstep(l1 - 0.035, l1 + 0.035, s)
    d = d1.lerp(d2, k).normalized()
    p = sh + d1 * s if s < l1 else el + d2 * (s - l1)
    return p, d


def jacket_cage():
    B = Builder()
    meta = []

    def add(p, w, tag):
        meta.append(tag)
        return B.vert(p, w)

    def torso_w(p, k):
        w = chain(p.z, [(1.085, 0.055, 'hips', 'spine'), (1.235, 0.07, 'spine', 'chest')])
        side = 'L' if p.x > 0 else 'R'
        sh = smoothstep(0.07, 0.19, abs(p.x)) * smoothstep(1.30, 1.45, p.z)
        w = mix_weights((w, 1 - 0.75 * sh), ('shoulder_' + side, 0.75 * sh))
        up = smoothstep(0.155, 0.2, abs(p.x)) * smoothstep(1.33, 1.46, p.z) * 0.35
        w = mix_weights((w, 1 - up), ('upperarm_' + side, up))
        if k >= 16:
            n = {16: 0.25, 17: 0.55, 18: 0.75}[k]
            w = mix_weights((w, 1 - n), ('neck', n))
        # Saum haengt ueber den Beinen
        if p.z < 1.02 and abs(p.x) > 0.04:
            t = smoothstep(1.02, 0.94, p.z) * 0.22 * smoothstep(0.04, 0.14, abs(p.x))
            w = mix_weights((w, 1 - t), ('thigh_' + side, t))
        return w

    rows = []
    for k, (z, cy, rx, ryf, ryb) in enumerate(TORSO):
        pts = ring((0, cy, z), UP, FRONT, rx, ryf, JN, n=2.45 if k < 15 else 2.0, ry_back=ryb)
        if k >= 17:                                   # V-Ausschnitt vorn
            for i, p in enumerate(pts):
                f = max(0.0, 1 - abs(i - 7) / 3.0)
                p.z -= f * (0.020 if k == 17 else 0.042)
        rows.append([add(p, torso_w(p, k), 'torso') for p in pts])

    def col_in(i, c):                                 # Spalte i..i+1 im Armloch um c?
        return (i - (c - 2)) % JN < 4

    def skip(k, i):
        return ARM_LO <= k < ARM_HI and (col_in(i, 14) or col_in(i, 0))

    grid_faces(B, rows, 'torso', seam=21, skip=skip)

    for side, s in (('L', 1), ('R', -1)):
        if side == 'L':
            cols, ang0, step = [12, 13, 14, 15, 16], 135.0, 20.0
        else:
            cols, ang0, step = [2, 1, 0, 27, 26], 45.0, -20.0
        loop = [rows[ARM_LO][c] for c in cols]
        loop += [rows[k][cols[-1]] for k in range(ARM_LO + 1, ARM_HI + 1)]
        loop += [rows[ARM_HI][c] for c in cols[::-1][1:]]
        loop += [rows[k][cols[0]] for k in range(ARM_HI - 1, ARM_LO, -1)]
        n = len(loop)
        assert n == 18
        sleeve = [loop]
        for sv, rx, ry, off in SLEEVE:
            c, d = arm_point(side, sv)
            front = (FRONT - d * FRONT.dot(d)).normalized()
            sidev = front.cross(d).normalized()
            upout = sidev if side == 'L' else -sidev
            c = c + upout * off
            r = []
            for i in range(n):
                t = math.radians(ang0 + i * step)
                p = c + sidev * (math.cos(t) * rx) + front * (math.sin(t) * ry)
                top = (p - c).normalized().dot(upout)       # 1 oben, -1 Achsel
                inner = max(0.0, math.sin(t))               # Beugeseite = vorn
                el = chain(sv + (inner - 0.5) * 0.014, [(0.30, 0.062 - 0.030 * inner, 'upperarm_' + side, 'forearm_' + side)])
                w = el
                if sv < 0.15:
                    a = smoothstep(-0.01, 0.13, sv + 0.028 * top)
                    arm = 0.30 + 0.70 * a
                    rest = 1 - arm
                    w = mix_weights(('upperarm_' + side, arm), ('shoulder_' + side, rest * (0.55 + 0.3 * max(0, top))),
                                    ('chest', rest * (0.45 - 0.3 * max(0, top))))
                r.append(add(p, w, 'arm_' + side))
            sleeve.append(r)
        grid_faces(B, sleeve, 'sleeve_' + side, seam=10 if side == 'L' else 0, v0=0.0)
    return B, meta


# =========================================================================== Falten (vektorisiert)
def vnoise(P, scale, seed=0):
    q = P / scale
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)

    def h(dx, dy, dz):
        n = (i[:, 0] + dx) * 374761393 + (i[:, 1] + dy) * 668265263 + (i[:, 2] + dz) * 1442695041 + seed * 982451653
        n = (n ^ (n >> 13)) * 1274126177
        n = n ^ (n >> 16)
        return (n & 0xFFFFF).astype(np.float64) / 0xFFFFF * 2 - 1

    x0 = h(0, 0, 0) * (1 - f[:, 0]) + h(1, 0, 0) * f[:, 0]
    x1 = h(0, 1, 0) * (1 - f[:, 0]) + h(1, 1, 0) * f[:, 0]
    x2 = h(0, 0, 1) * (1 - f[:, 0]) + h(1, 0, 1) * f[:, 0]
    x3 = h(0, 1, 1) * (1 - f[:, 0]) + h(1, 1, 1) * f[:, 0]
    y0 = x0 * (1 - f[:, 1]) + x1 * f[:, 1]
    y1 = x2 * (1 - f[:, 1]) + x3 * f[:, 1]
    return y0 * (1 - f[:, 2]) + y1 * f[:, 2]


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def gauss(x, c, w):
    return np.exp(-((x - c) / w) ** 2)


def crease(phase, sharp=1.7):
    """Faltenprofil: breite Woelbung, schmales tiefes Tal. Bereich etwa -0.6..0.4."""
    s = np.abs(np.sin(phase * np.pi))
    return s ** (1.0 / sharp) - 0.64


def _arm_coords(P, side):
    sh, el = (np.array(v) for v in J['upperarm_' + side])
    wr = np.array(J['forearm_' + side][1])
    out_s = np.zeros(len(P))
    out_d = np.full(len(P), 9.0)
    out_th = np.zeros(len(P))
    s0 = 0.0
    for a, b in ((sh, el), (el, wr)):
        ab = b - a
        L = np.linalg.norm(ab)
        d = ab / L
        t = np.clip((P - a) @ d, -0.05 if s0 == 0 else 0, L + (0.02 if s0 else 0))
        rad = P - a - t[:, None] * d
        dist = np.linalg.norm(rad, axis=1)
        front = np.array((0.0, -1.0, 0.0))
        front = front - d * front.dot(d)
        front /= np.linalg.norm(front)
        sidev = np.cross(front, d)
        th = np.arctan2(rad @ front, rad @ sidev * (1 if side == 'L' else -1))
        m = dist < out_d
        out_d[m] = dist[m]
        out_s[m] = s0 + t[m]
        out_th[m] = th[m]
        s0 += L
    return out_s, out_d, out_th


def folds_jacket(P):
    """Verschiebung entlang der Normale (Meter)."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    n1, n2, n3 = vnoise(P, 0.055, 1), vnoise(P, 0.028, 2), vnoise(P, 0.11, 3)
    disp = 0.0038 * vnoise(P, 0.075, 4) + 0.0014 * n2 + 0.0005 * vnoise(P, 0.011, 5)

    arm_mask = np.zeros(len(P))
    for side in ('L', 'R'):
        s, d, th = _arm_coords(P, side)
        mx = (x > 0) if side == 'L' else (x < 0)
        m = sstep(0.025, 0.095, s) * sstep(0.115, 0.085, d) * mx
        arm_mask = np.maximum(arm_mask, m)
        front = np.clip(np.sin(th), 0, 1)
        # Ellbogen: gestauchte Ringe innen, Zugfalten aussen
        g = gauss(s, 0.30, 0.058)
        ph = s / 0.031 + 0.55 * np.sin(th * 2 + 1.3) + 0.8 * n1
        elbow = g * (0.30 + 0.70 * front) * 0.0088 * crease(ph) * (0.6 + 0.6 * sstep(-0.4, 0.4, n2))
        elbow += g * np.clip(-np.sin(th), 0, 1) * 0.004 * crease(th * 2.2 + s * 9 + n3)
        # Oberarm: schraege Zugfalten
        g2 = sstep(0.04, 0.09, s) * sstep(0.27, 0.19, s)
        twist = g2 * 0.0062 * crease((s + 0.028 * np.sin(th + 0.6)) / 0.068 + 0.9 * n3) * sstep(-0.5, 0.3, n1 + 0.2)
        # Unterarm: lose Wellen, Stau ueber dem Buendchen
        g3 = sstep(0.34, 0.39, s) * sstep(0.47, 0.43, s)
        loose = g3 * 0.0052 * crease((s - 0.02 * np.cos(th)) / 0.055 + 0.8 * n1)
        cuff = gauss(s, 0.492, 0.030) * 0.0085 * crease(s / 0.024 + 0.35 * np.sin(th * 3) + 0.8 * n2)
        band = -0.003 * gauss(s, 0.533, 0.004) + 0.002 * sstep(0.534, 0.542, s)
        disp += m * (elbow + twist + loose + cuff + band)

    t = 1 - arm_mask
    # Bauch ueber dem Guertel: gestauchter Stoff
    hem = sstep(0.95, 1.0, z) * sstep(1.20, 1.11, z)
    disp += t * hem * 0.0080 * crease(z / 0.043 + 1.3 * n3 + 0.4 * n1) * (0.5 + 0.5 * sstep(-0.4, 0.4, n1))
    # Zugfalten von den Achseln zur Mitte
    diag = sstep(1.13, 1.22, z) * sstep(1.43, 1.33, z)
    disp += t * diag * 0.0055 * crease((z - 0.55 * np.abs(x)) / 0.062 + 0.9 * n1) * sstep(-0.6, 0.2, n3)
    # senkrechte Falten im Ruecken
    disp += t * sstep(0.0, 0.06, y) * diag * 0.004 * crease(x / 0.055 + 0.8 * n3)
    # Reissverschlussleiste
    front = sstep(-0.02, -0.07, y)
    disp += front * sstep(1.52, 1.46, z) * 0.003 * gauss(x, 0.0, 0.012)
    disp -= front * 0.002 * gauss(np.abs(x), 0.016, 0.0028)
    # Brusttaschen
    for cx in (-0.085, 0.085):
        inx = sstep(0.056, 0.050, np.abs(x - cx))
        inz = sstep(1.27, 1.276, z) * sstep(1.383, 1.377, z)
        disp += front * inx * inz * (0.0035 - 0.0025 * gauss(z, 1.352, 0.0035))
    # Kragenkante
    disp += sstep(1.535, 1.548, z) * 0.0025
    # Saumnaht
    disp += -0.0025 * gauss(z, 0.975, 0.004) * t
    return disp


def folds_pants(P):
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    n1, n2, n3 = vnoise(P, 0.06, 11), vnoise(P, 0.028, 12), vnoise(P, 0.12, 13)
    disp = 0.0036 * vnoise(P, 0.08, 14) + 0.0013 * n2 + 0.0005 * vnoise(P, 0.012, 15)
    side = np.where(x >= 0, 1.0, -1.0)
    lx = np.abs(x) - 0.108                     # quer zur Beinachse
    ly = y
    r = np.sqrt(lx ** 2 + ly ** 2) + 1e-6
    back = np.clip(ly / r, 0, 1)
    fr = np.clip(-ly / r, 0, 1)
    th = np.arctan2(-ly, lx * side)

    # Schritt: strahlenfoermige Falten
    cr = np.sqrt(x ** 2 + (z - 0.845) ** 2)
    ang = np.arctan2(z - 0.845, np.abs(x) + 1e-5)
    g = sstep(0.20, 0.06, cr) * sstep(0.015, 0.04, cr)
    disp += g * 0.0075 * crease(ang * 3.6 + 1.1 * n1 + side * 0.4)
    # Oberschenkel: schraege Falten
    g = sstep(0.55, 0.64, z) * sstep(0.88, 0.80, z)
    disp += g * 0.0052 * crease((z + side * 0.45 * lx - 0.25 * ly) / 0.078 + 1.0 * n3) * sstep(-0.55, 0.25, n1)
    # Kniekehle gestaucht
    g = gauss(z, 0.490, 0.062)
    disp += g * (0.15 + 0.85 * back) * 0.0105 * crease(z / 0.031 + 0.6 * np.sin(th * 2) + 0.9 * n1)
    # Knie vorn: Querfalten ueber und unter der Scheibe
    disp += fr * (gauss(z, 0.570, 0.022) + gauss(z, 0.438, 0.022)) * 0.0060 * crease(z / 0.029 + 1.2 * n3 + lx * 8)
    # Wade: lose senkrechte Beulen
    g = sstep(0.27, 0.33, z) * sstep(0.45, 0.39, z)
    disp += g * 0.0030 * sstep(-0.3, 0.4, n1) * crease((z + 0.018 * np.sin(th + n3)) / 0.09 + 0.5 * n3)
    # Stau ueber dem Stiefel
    g = gauss(z, 0.245, 0.048)
    n4 = vnoise(P, 0.045, 16)
    disp += g * 0.0085 * sstep(-0.35, 0.35, n4) * crease(z / 0.052 + 0.30 * np.sin(th + side * 1.7) + 0.7 * n3 + 0.35 * n1)
    disp += g * 0.0045 * vnoise(P * (1, 1, 2.0), 0.045, 17)
    # Naehte
    seam = np.abs(np.sin(th * 0.5 - np.pi / 4))
    disp += -0.0016 * gauss(np.abs(lx), 0.075, 0.004) * (z < 0.82) * (np.abs(ly) < 0.02)
    disp += -0.002 * gauss(x, 0.0, 0.004) * (z > 0.86) * (y < 0)
    disp += -0.002 * gauss(x, 0.0, 0.006) * (z > 0.83) * (y > 0)
    # Guertelbund
    disp += 0.002 * sstep(1.04, 1.05, z)
    # Cargotaschen aussen am Oberschenkel
    outer = sstep(0.55, 0.8, side * lx / r)
    inz = sstep(0.575, 0.582, z) * sstep(0.735, 0.728, z)
    iny = sstep(0.058, 0.050, np.abs(ly))
    pocket = outer * inz * iny
    disp += pocket * (0.012 + 0.002 * n2 - 0.006 * gauss(z, 0.707, 0.0045) + 0.003 * sstep(0.707, 0.712, z))
    return disp * sstep(0.188, 0.226, z)      # am Stiefelrand glatt, sonst zackiger Schnitt


# =========================================================================== Stiefel
# y, halbe Breite, Hoehe (Oberkante), Mitte x
FOOT = [(0.084, 0.018, 0.070, 0.115),
        (0.077, 0.036, 0.104, 0.115),
        (0.058, 0.046, 0.124, 0.115),
        (0.030, 0.049, 0.126, 0.115),
        (-0.005, 0.048, 0.116, 0.116),
        (-0.045, 0.048, 0.098, 0.118),
        (-0.085, 0.052, 0.080, 0.120),
        (-0.125, 0.056, 0.073, 0.122),
        (-0.160, 0.054, 0.069, 0.123),
        (-0.188, 0.047, 0.063, 0.124),
        (-0.206, 0.034, 0.054, 0.125),
        (-0.214, 0.014, 0.042, 0.125)]
SHAFT = [(0.085, 0.052, 0.064, 0.014), (0.115, 0.051, 0.060, 0.018), (0.145, 0.053, 0.059, 0.019),
         (0.180, 0.058, 0.063, 0.019), (0.208, 0.062, 0.067, 0.019), (0.218, 0.060, 0.065, 0.019)]


def boot_foot_w(side, y, z):
    t = smoothstep(-0.085, -0.14, y)
    w = mix_weights(('foot_' + side, 1 - t), ('toe_' + side, t))
    s = smoothstep(0.09, 0.14, z) * smoothstep(-0.03, 0.02, y) * 0.5
    return mix_weights((w, 1 - s), ('shin_' + side, s))


def boots_cage(side):
    s = 1 if side == 'L' else -1
    B = Builder()
    N = 16
    zb = 0.027
    rows = []
    for y, w, h, cx in FOOT:
        zc = zb + (h - zb) * 0.40
        pts = []
        for i in range(N):
            t = math.tau * (i + 0.5) / N
            c, sn = math.cos(t), math.sin(t)
            if sn >= 0:
                px, pz = superellipse(w, h - zc, 2.3, t)
            else:
                px, pz = superellipse(w * 0.99, zc - zb, 4.5, t)
            pts.append(V(s * cx + px, y, zc + pz))
        rows.append([B.vert(p, boot_foot_w(side, y, p.z)) for p in pts])
    grid_faces(B, rows, 'upper', seam=12)
    for end in (0, -1):                                   # Kappen vorn/hinten
        r = rows[end]
        c = sum((B.v[i] for i in r), Vector()) / len(r)
        c.y += 0.006 if end == 0 else -0.006
        ci = B.vert(c, boot_foot_w(side, c.y, c.z))
        for i in range(N):
            a, b = r[i], r[(i + 1) % N]
            tri = [a, b, ci]
            B.face(tri, [(B.v[j].x, B.v[j].z) for j in tri], 'cap%d' % (end + 1))
    srows = []
    for k, (z, rx, ry, cy) in enumerate(SHAFT):
        pts = ring((s * 0.114, cy, z), UP, FRONT, rx, ry, N, n=2.2)
        w = {}
        t = smoothstep(0.09, 0.165, z)
        w = mix_weights(('foot_' + side, 1 - t), ('shin_' + side, t))
        srows.append([B.vert(p, w) for p in pts])
    grid_faces(B, srows, 'shaft', seam=12)
    # Sohle
    outline = [(y, w * 1.09, cx) for y, w, h, cx in FOOT]
    loop = [V(s * cx + w, y, 0) for y, w, cx in outline] + [V(s * cx - w, y, 0) for y, w, cx in outline[::-1]]
    sole = []
    for z, k in ((0.0, 0.96), (0.007, 1.0), (0.031, 1.0)):
        row = []
        for p in loop:
            cx = s * 0.119
            q = V(cx + (p.x - cx) * k, -0.065 + (p.y + 0.065) * (1.0 + (k - 1) * 0.4), z)
            if z < 0.001 and q.y < -0.17:
                q.z += (-0.17 - q.y) * 0.16                    # Zehensprung
            if z == 0.007 and q.y < -0.17:
                q.z += (-0.17 - q.y) * 0.10
            row.append(B.vert(q, boot_foot_w(side, q.y, 0.02)))
        sole.append(row)
    grid_faces(B, sole, 'sole', seam=len(loop) // 2)
    n = len(outline)
    for k, rowi in ((0, 0), (1, 2)):                       # Ober- und Unterseite der Sohle
        r = sole[rowi]
        for i in range(n - 1):
            q = [r[i], r[i + 1], r[2 * n - 2 - i], r[2 * n - 1 - i]]
            B.face(q, [(B.v[j].x, B.v[j].y) for j in q], 'tread' if k == 0 else 'welt')
    return B
