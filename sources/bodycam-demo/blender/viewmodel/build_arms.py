# Arme mit taktischen Handschuhen und Jackenaermeln, Rig und Gewichte.
# Handkoordinaten (mm): Handgelenk im Ursprung, +Y zu den Fingern, +Z Handruecken, Daumen bei -X (rechte Hand).
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, noise
from mathutils.bvhtree import BVHTree
from vm_lib import *

UPPER_LEN = 300.0
FORE_LEN = 270.0
SHOULDER_R = Vector((190.0, -120.0, -40.0))      # Riglage (Blender-mm): Schulter rechts
ELBOW_R = SHOULDER_R + Vector((0, UPPER_LEN, 0))
WRIST_R = ELBOW_R + Vector((0, FORE_LEN, 0))

FINGERS = ['thumb', 'index', 'middle', 'ring', 'pinky']


def _chain(mcp, splay, lengths):
    d = Vector((math.sin(math.radians(splay)), math.cos(math.radians(splay)), 0))
    pts = [Vector(mcp)]
    for l in lengths:
        pts.append(pts[-1] + d * l)
    return pts


JOINTS = {
    'thumb': [Vector((-19, 24, -9)), Vector((-45, 53, -16)), Vector((-61, 79, -20)), Vector((-72, 101, -22))],
    'index': _chain((-25, 92, 0), -7.5, [42, 25, 22]),
    'middle': _chain((-3.5, 96, 1), -1.5, [45, 28, 23]),
    'ring': _chain((17.5, 92, 0), 5.5, [42, 27, 22]),
    'pinky': _chain((36, 83, -3), 14.0, [33, 21, 20]),
}
RADII = {
    'thumb': [18.5, 13.4, 11.6, 9.2],
    'index': [11.6, 10.2, 9.1, 8.1],
    'middle': [11.8, 10.4, 9.3, 8.3],
    'ring': [11.1, 9.9, 8.9, 8.0],
    'pinky': [10.1, 8.8, 7.9, 7.2],
}


def finger_dir(f):
    return (JOINTS[f][3] - JOINTS[f][0]).normalized()


def dorsal(f):
    """Richtung zum Nagelruecken."""
    if f == 'thumb':
        d = finger_dir(f)
        n = Vector((-0.72, 0.05, 0.69))
        return (n - d * n.dot(d)).normalized()
    return Vector((0, 0, 1))


# Handflaechen-Kapseln (p0, p1, r0, r1, Abflachung)
def palm_capsules():
    out = []
    for f, base in (('index', (-13, 12, -2)), ('middle', (-3, 12, -1.5)), ('ring', (8, 12, -2)),
                    ('pinky', (17, 14, -3.5))):
        out.append((Vector(base), JOINTS[f][0] + Vector((0, -2, 0)), 15.5, RADII[f][0] + 0.3, 0.80))
    out.append((Vector((-13, 16, -7)), JOINTS['thumb'][1], 17.5, 13.0, 0.85))
    out.append((Vector((-24, 26, -11)), Vector((-34, 50, -15)), 14.5, 11.5, 0.8))   # Daumenballen
    out.append((Vector((22, 20, -7)), Vector((31, 62, -6)), 13.0, 10.5, 0.8))      # Kleinfingerballen
    out.append((JOINTS['thumb'][1] + Vector((7, -2, 3)), Vector((-23, 76, -4)), 7.5, 6.5, 0.8))  # Schwimmhaut
    out.append((Vector((-16, 72, -3)), Vector((24, 70, -4)), 10.5, 9.5, 0.75))
    return out


def tapered_capsule(name, p0, p1, r0, r1, flat=1.0, seg=24):
    p0 = Vector(p0)
    p1 = Vector(p1)
    d = (p1 - p0)
    ln = d.length
    d.normalize()
    u = Vector((0, 0, 1)) - d * d.z
    u.normalize()
    v = d.cross(u)
    verts = []
    faces = []
    rows = []
    prof = []
    for i in range(6, 0, -1):
        a = math.pi / 2 * i / 6
        prof.append((-math.sin(a) * r0, math.cos(a) * r0))
    prof += [(0, r0), (ln, r1)]
    for i in range(1, 7):
        a = math.pi / 2 * i / 6
        prof.append((ln + math.sin(a) * r1, math.cos(a) * r1))
    for t, r in prof:
        if r < 1e-4:
            rows.append([len(verts)])
            verts.append(p0 + d * t)
        else:
            s = len(verts)
            for k in range(seg):
                a = 2 * math.pi * k / seg
                verts.append(p0 + d * t + v * (r * math.cos(a)) + u * (r * flat * math.sin(a)))
            rows.append(list(range(s, s + seg)))
    for a, b in zip(rows, rows[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1:
                faces.append([a[0], b[i], b[j]])
            elif len(b) == 1:
                faces.append([a[i], a[j], b[0]])
            else:
                faces.append([a[i], a[j], b[j], b[i]])
    return obj_from_mm(name, verts, faces)


def ellipse_loft(name, stations, seg=40, closed_ends=True):
    """stations: [(y, a, b, cx, cz)]"""
    rings = []
    for y, a, b, cx, cz in stations:
        rings.append([(cx + a * math.cos(2 * math.pi * i / seg), y, cz + b * math.sin(2 * math.pi * i / seg))
                      for i in range(seg)])
    return loft(name, rings, caps=closed_ends)


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared))
    return (p - (a + ab * t)).length, t


def smoothstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- Grundform der Hand
def hand_base():
    prims = []
    for f in FINGERS:
        j, r = JOINTS[f], RADII[f]
        for k in range(3):
            if f == 'thumb' and k == 0:
                prims.append(tapered_capsule(f'{f}{k}', j[0], j[1], r[0] * 0.86, r[1], 0.9))
                continue
            prims.append(tapered_capsule(f'{f}{k}', j[k], j[k + 1], r[k], r[k + 1], 0.94))
        # Gelenkwuelste
        if f != 'thumb':
            for k in (1, 2):
                d = finger_dir(f)
                prims.append(tapered_capsule(f'{f}kn{k}', j[k] - d * 2.5 + Vector((0, 0, 0.9)),
                                             j[k] + d * 2.5 + Vector((0, 0, 0.9)), r[k] * 0.97, r[k] * 0.95, 0.93))
    for i, (p0, p1, r0, r1, fl) in enumerate(palm_capsules()):
        prims.append(tapered_capsule(f'palm{i}', p0, p1, r0, r1, fl))
    # endet rund kurz hinter dem Gelenk: dreht und knickt die Hand, bleibt die Buendchen-Oeffnung gefuellt
    prims.append(ellipse_loft('wrist', [(-20, 14, 12, 0, -1), (-15, 21, 18, 0, -1), (-7, 25.5, 21, 0, -1.5),
                                        (4, 29, 20, 0, -2.5), (20, 34, 17.5, 2, -4), (34, 35, 14, 3, -4)]))
    hand = join(prims, 'handbase')
    m = hand.modifiers.new('re', 'REMESH')
    m.mode = 'VOXEL'
    m.voxel_size = 0.9 * MM
    m.use_smooth_shade = True
    apply_mods(hand)
    s = hand.modifiers.new('sm', 'SMOOTH')
    s.factor = 0.55
    s.iterations = 14
    apply_mods(hand)
    _sculpt_hand(hand)
    # Reduktion
    d = hand.modifiers.new('dec', 'DECIMATE')
    d.ratio = min(1.0, 9000 / max(1, tri_count(hand)))
    apply_mods(hand)
    s = hand.modifiers.new('sm2', 'SMOOTH')
    s.factor = 0.4
    s.iterations = 2
    apply_mods(hand)
    return hand


def _sculpt_hand(ob):
    """Beugefalten, leichte Stoffwellen."""
    me = ob.data
    me.calc_loop_triangles()
    normals = [v.normal.copy() for v in me.vertices]
    creases = []
    for f in FINGERS:
        j = JOINTS[f]
        d = finger_dir(f)
        for k in (1, 2):
            creases.append((j[k], d, dorsal(f), RADII[f][k]))
        if f != 'thumb':
            creases.append((j[0] + d * 9, d, dorsal(f), RADII[f][0]))
    for i, v in enumerate(me.vertices):
        p = v.co / MM
        n = normals[i]
        off = 0.0
        for c, d, up, r in creases:
            rel = p - c
            t = rel.dot(d)
            radial = rel - d * t
            if radial.length > r * 1.35 or abs(t) > 9:
                continue
            side = radial.normalized().dot(up)
            if side < -0.15:      # Beugeseite: Doppelfalte
                off -= 1.25 * math.exp(-(t / 1.5) ** 2) * min(1.0, (-side - 0.15) / 0.55)
            elif side > 0.35:     # Streckseite: Stoffstauchung
                off += 0.55 * math.sin(t * 1.6) * math.exp(-(t / 4.5) ** 2)
        off += 0.35 * noise.noise(p * 0.11) + 0.18 * noise.noise(p * 0.3)
        v.co = v.co + n * (off * MM)
    me.update()


# ---------------------------------------------------------------- aufliegende Teile
def conform_patch(name, bvh, nu, nv, ray, height, closed_u=False, sink=0.7):
    """ray(u,v)->(ursprung, richtung) mit u,v in [0,1]; height(u,v) in mm (0 am Rand)."""
    grid = []
    for iv in range(nv + 1):
        row = []
        v = iv / nv
        for iu in range(nu if closed_u else nu + 1):
            u = iu / nu
            o, d = ray(u, v)
            hit = bvh.ray_cast(Vector(o) * MM, Vector(d).normalized(), 0.4)
            if hit[0] is None:
                near = bvh.find_nearest((Vector(o) + Vector(d).normalized() * 40) * MM)
                p, n = near[0], near[1]
            else:
                p, n = hit[0], hit[1]
            row.append((p / MM, n.normalized()))
        grid.append(row)
    # Normalen glaetten
    w = len(grid[0])
    for _ in range(2):
        new = []
        for iv in range(nv + 1):
            row = []
            for iu in range(w):
                acc = Vector((0, 0, 0))
                for du, dv in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1)):
                    a = (iu + du) % w if closed_u else min(max(iu + du, 0), w - 1)
                    b = min(max(iv + dv, 0), nv)
                    acc += grid[b][a][1]
                row.append((grid[iv][iu][0], acc.normalized()))
            new.append(row)
        grid = new
    verts = []
    for iv in range(nv + 1):
        for iu in range(w):
            p, n = grid[iv][iu]
            u = iu / nu
            v = iv / nv
            h = height(u, v)
            edge_u = 1.0 if closed_u else min(u, 1 - u) * nu
            edge = min(edge_u, min(v, 1 - v) * nv)
            if edge < 0.5:
                h = -sink
            verts.append((p + n * h) * MM)
    faces = []
    for iv in range(nv):
        for iu in range(nu if closed_u else nu):
            a = iv * w + iu
            b = iv * w + (iu + 1) % w
            faces.append([a, b, b + w, a + w])
    ob = new_object(name, verts, faces)
    recalc_normals(ob)
    # Normalen nach aussen: Mehrheit der Flaechen mit der Oberflaechennormale
    me = ob.data
    me.update()
    s = 0.0
    for poly in me.polygons:
        i = poly.vertices[0]
        iv, iu = i // w, i % w
        s += poly.normal.dot(grid[iv][iu][1])
    if s < 0:
        me.flip_normals()
    return ob


def _round_edge(x, y, hx, hy, r):
    """Abstand zum Rand eines abgerundeten Rechtecks (innen positiv)."""
    r = min(r, hx, hy)
    qx = abs(x) - (hx - r)
    qy = abs(y) - (hy - r)
    sd = math.hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - r
    return -sd


def _edge_profile(d, w):
    """0 am Rand -> 1 ab Abstand w (weiche Kante)."""
    t = max(0.0, min(1.0, d / w))
    return math.sqrt(1 - (1 - t) ** 2)


def bvh_of(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    t = BVHTree.FromBMesh(bm)
    bm.free()
    return t


def mcp_arc(x):
    pts = [(-37, 88), (-25, 92), (-3.5, 96), (17.5, 92), (36, 83), (47, 76)]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return pts[-1][1]


def glove_parts(base):
    """Liefert [(objekt, materialklasse, muster)] und Nahtlinien."""
    bvh = bvh_of(base)
    parts = []
    seams = []

    def on_surface(pts, lift=0.0):
        out = []
        for p in pts:
            h = bvh.find_nearest(Vector(p) * MM)
            out.append(tuple(h[0] / MM + h[1] * lift))
        return out

    # Knoechelschutz
    def kray(u, v):
        x = -34 + 80 * u
        y = mcp_arc(x) - 11 + 21 * v
        return (x, y, 70), (0, 0, -1)

    def kh(u, v):
        x = -34 + 80 * u
        dv = (v * 21 - 11) / 21.0
        e = min(min(u, 1 - u) * 80, min(v, 1 - v) * 21)
        bumps = 0.0
        for f in ('index', 'middle', 'ring', 'pinky'):
            bumps = max(bumps, math.exp(-((x - JOINTS[f][0].x) / 7.6) ** 4))
        ridge = 1.9 + 3.6 * bumps * math.exp(-((v * 21 - 12.0) / 6.0) ** 2)
        return -0.5 + (ridge + 0.5) * _edge_profile(e, 3.2)

    parts.append((conform_patch('knuckle', bvh, 64, 18, kray, kh), GLOVE_TPR, PAT_MOLD))
    # Polster auf den Fingergliedern
    for f in ('index', 'middle', 'ring', 'pinky'):
        j = JOINTS[f]
        d = finger_dir(f)
        side = d.cross(Vector((0, 0, 1))).normalized()
        for k, (s0, s1, wd, h) in enumerate(((13, -8, 6.4, 2.3), (6.5, -5, 5.2, 1.6))):
            a = j[k] + d * s0
            b = j[k + 1] + d * s1
            ln = (b - a).length

            def pray(u, v, a=a, b=b, side=side, wd=wd):
                p = a.lerp(b, v) + side * (wd * (2 * u - 1))
                return (p.x, p.y, 70), (0, 0, -1)

            def ph(u, v, wd=wd, ln=ln, h=h):
                e = _round_edge((u - 0.5) * 2 * wd, (v - 0.5) * ln, wd, ln / 2, wd * 0.85)
                return -0.45 + (h * 0.82 + 0.45) * _edge_profile(e, 2.8)

            parts.append((conform_patch(f'pad_{f}{k}', bvh, 12, 12, pray, ph), GLOVE_TPR, PAT_MOLD))
    # Daumenpolster
    j = JOINTS['thumb']
    td = (j[2] - j[1]).normalized()
    tn = dorsal('thumb')
    ts = td.cross(tn).normalized()

    def tray(u, v):
        p = (j[1] + td * 5).lerp(j[2] + td * 8, v) + ts * (6.0 * (2 * u - 1))
        return tuple(p + tn * 50), tuple(-tn)

    def th(u, v):
        e = _round_edge((u - 0.5) * 12, (v - 0.5) * 32, 6, 16, 5.4)
        return -0.45 + 2.2 * _edge_profile(e, 2.8)

    parts.append((conform_patch('pad_thumb', bvh, 12, 12, tray, th), GLOVE_TPR, PAT_MOLD))

    # Handflaechenverstaerkung (Kunstleder)
    def palm_ray(u, v):
        x = -26 + 58 * u
        y = 6 + 78 * v
        x += 4.0 * (v - 0.5)
        return (x, y, -70), (0, 0, 1)

    def palm_h(u, v):
        e = min(min(u, 1 - u) * 58, min(v, 1 - v) * 78)
        return -0.35 + 1.25 * _edge_profile(e, 2.0)

    parts.append((conform_patch('palmpatch', bvh, 30, 38, palm_ray, palm_h), GLOVE_LEATHER, PAT_NONE))
    # Seitenstreifen Kleinfinger
    seams.append(on_surface([(-26 + 4.0 * -0.5, 6 + 78 * v, -22) for v in [i / 20 for i in range(21)]]))

    def heel_ray(u, v):
        x = 6 + 24 * u
        y = 2 + 40 * v
        return (x, y, -70), (0, 0, 1)

    def heel_h(u, v):
        e = min(min(u, 1 - u) * 24, min(v, 1 - v) * 40)
        return -0.3 + 2.6 * _edge_profile(e, 4.0)

    parts.append((conform_patch('heelpad', bvh, 14, 22, heel_ray, heel_h), GLOVE_LEATHER, PAT_NONE))

    # Klettriemen ums Handgelenk
    def strap_ray(u, v):
        a = 2 * math.pi * u
        y = 9 + 17 * v + 2.0 * math.sin(a)
        o = Vector((70 * math.cos(a), y, -2 + 70 * math.sin(a)))
        return tuple(o), tuple(Vector((-math.cos(a), 0, -math.sin(a))))

    def strap_h(u, v):
        e = min(v, 1 - v) * 17
        return -0.3 + 3.2 * _edge_profile(e, 1.6)

    parts.append((conform_patch('strap', bvh, 64, 14, strap_ray, strap_h, closed_u=True), VELCRO, PAT_NONE))

    # Zugasche auf dem Handruecken
    def tab_ray(u, v):
        x = -8 + 36 * u
        y = 10 + 15 * v
        return (x, y, 70), (0, 0, -1)

    def tab_h(u, v):
        e = min(min(u, 1 - u) * 36, min(v, 1 - v) * 15)
        return -0.2 + 4.8 * _edge_profile(e, 2.0)

    parts.append((conform_patch('tab', bvh, 24, 14, tab_ray, tab_h), GLOVE_TPR, PAT_MOLD))

    # Nahtlinien an den Fingerseiten und Kuppen
    for f in FINGERS:
        j = JOINTS[f]
        d = finger_dir(f)
        up = dorsal(f)
        side = d.cross(up).normalized()
        for s in (-1, 1):
            pts = []
            for k in range(3):
                for i in range(8):
                    t = i / 8
                    if f == 'thumb' and k == 0 and t < 0.5:
                        continue
                    p = j[k].lerp(j[k + 1], t)
                    r = RADII[f][k] * (1 - t) + RADII[f][k + 1] * t
                    pts.append(p + side * s * (r + 0.5) - up * 1.0)
            pts.append(j[3] + side * s * 5 + d * 3)
            pts.append(j[3] + d * (RADII[f][3] + 0.5) - up * 1.0)
            seams.append(on_surface(pts))
        # Kuppenverstaerkung
        ring = []
        tip_c = j[2].lerp(j[3], 0.35)
        rr = RADII[f][2] * 0.65 + RADII[f][3] * 0.35
        for i in range(25):
            a = 2 * math.pi * i / 24
            tilt = 4.0 * math.sin(a)
            ring.append(tip_c + side * math.cos(a) * rr + up * math.sin(a) * rr + d * tilt)
        seams.append(on_surface(ring))
    # Ruecken: Fingerzwischennaehte zum Handgelenk
    for x0, f in ((-14, 'index'), (6, 'middle'), (22, 'ring')):
        mc = JOINTS[f][0]
        pts = [(x0 + (mc.x + 11 - x0) * t, 8 + (mc.y - 20 - 8) * t, 40) for t in [i / 14 for i in range(15)]]
        seams.append(on_surface(pts))
    # Patchraender
    for rng, fn in (((-34, 46), kray),):
        for v in (0.07, 0.93):
            seams.append(on_surface([tuple(Vector(fn(u, v)[0]) - Vector((0, 0, 55))) for u in
                                     [0.03 + 0.94 * i / 40 for i in range(41)]], lift=1.2))
    return parts, seams


# ---------------------------------------------------------------- Aermel
SLEEVE_PROFILE = [  # (y, halbe Breite x, halbe Tiefe z)
    (6, 32.5, 28.0), (-10, 32.5, 28.5), (-30, 34.0, 30.0), (-40, 38.5, 32.0), (-70, 42.0, 36.5), (-100, 44.0, 39.0),
    (-160, 49.0, 44.0), (-230, 49.0, 46.0), (-270, 51.0, 50.0), (-310, 53.0, 52.0), (-400, 59.0, 59.0),
    (-500, 67.0, 68.0), (-560, 70.0, 72.0), (-590, 56.0, 58.0), (-608, 30.0, 32.0)]


def sleeve_radius(y):
    pr = SLEEVE_PROFILE
    if y >= pr[0][0]:
        return pr[0][1], pr[0][2]
    for (y0, a0, b0), (y1, a1, b1) in zip(pr, pr[1:]):
        if y >= y1:
            t = (y0 - y) / (y0 - y1)
            return a0 + (a1 - a0) * t, b0 + (b1 - b0) * t
    return pr[-1][1], pr[-1][2]


def sleeve_offset(theta, y):
    s = -y
    c, sn = math.cos(theta), math.sin(theta)
    base = Vector((c * 50, y, sn * 50))
    o = 0.0
    big = noise.noise(base * 0.020)
    o += 4.6 * big * smoothstep(30, 90, s)
    o += 1.9 * noise.noise(base * 0.052 + Vector((9, 2, 4))) * smoothstep(20, 50, s)
    # Querfalten (Stauchung) ueber der Buendchen-Kante
    env = smoothstep(28, 45, s) * (1 - smoothstep(95, 150, s))
    ph = s / 17.0 * math.pi * 2 * 0.8 + 3.0 * noise.noise(Vector((c * 1.6, s * 0.018, sn * 1.6))) + 0.9 * math.sin(theta * 2 + s * 0.03)
    o += 3.1 * env * (abs(math.sin(ph * 0.5)) ** 0.55 - 0.6) * 2.0 * (0.65 + 0.35 * noise.noise(base * 0.06))
    # Ellbogen
    env2 = math.exp(-((s - 262) / 48.0) ** 2)
    inner = 0.5 - 0.5 * sn   # Innenseite = unten
    ph2 = s / 22.0 * math.pi * 2 * 0.8 + 2.0 * noise.noise(Vector((c * 1.2, s * 0.02, sn * 1.2 + 7)))
    o += 6.0 * env2 * (abs(math.sin(ph2 * 0.5)) ** 0.6 - 0.6) * (0.35 + inner)
    # lange schraege Zugfalten
    for k, (s0, tilt, amp) in enumerate(((75, 38, 3.2), (140, -50, 3.8), (200, 44, 3.0), (345, -36, 3.5),
                                          (440, 52, 3.8))):
        dist = s - (s0 + tilt * math.sin(theta + k * 1.7))
        o += amp * math.exp(-(dist / 7.5) ** 2) * (0.5 + 0.5 * math.sin(theta * 1.5 + k * 2.1))
    # scharfe Knitter
    r = 1.0 - abs(noise.noise(Vector((base.x * 0.030, y * 0.062, base.z * 0.030)) + Vector((3, 5, 1))))
    o += 2.4 * (r ** 5) * smoothstep(30, 60, s)
    # Laengsnaht unten
    d = math.atan2(math.sin(theta + math.pi / 2), math.cos(theta + math.pi / 2))
    o += 0.9 * math.exp(-(d * 18 / 1.0) ** 2) - 0.7 * math.exp(-((abs(d) - 0.09) * 40) ** 2)
    return o


def sleeve_point(theta, y, extra=0.0):
    a, b = sleeve_radius(y)
    off = sleeve_offset(theta, y) + extra
    c, sn = math.cos(theta), math.sin(theta)
    nx, nz = c / a, sn / b
    ln = math.hypot(nx, nz)
    return Vector((a * c + off * nx / ln, y, b * sn + off * nz / ln - 1.0))


def sleeve_parts():
    parts = []
    seams = []
    ys = []
    y = -24.0
    while y > -608:
        ys.append(y)
        s = -y
        if s < 140:
            y -= 3.6
        elif 210 < s < 320:
            y -= 4.2
        elif s < 320:
            y -= 6.0
        else:
            y -= 9.0
    ys.append(-608.0)
    seg = 72
    rings = [[tuple(sleeve_point(2 * math.pi * i / seg, y)) for i in range(seg)] for y in ys]
    body = loft('sleeve', rings, caps=True)
    parts.append((body, JACKET, PAT_NONE))
    # Buendchen
    cy = [-10, 3, 8, 6.5, 2, -8, -18, -27, -30, -31]
    ex = [-6.8, -4.8, -3.0, 0.4, 1.6, 1.2, 1.5, 1.6, 0.4, -3.5]
    cuff_rings = []
    for y, e in zip(cy, ex):
        ring = []
        for i in range(seg):
            th = 2 * math.pi * i / seg
            a, b = 33.2, 29.2 + max(0.0, (-y - 10) * 0.05)
            c, sn = math.cos(th), math.sin(th)
            rib = 0.45 * math.sin(th * 34) * (0.6 if -29 < y < 3 else 0.0)
            wob = 0.8 * noise.noise(Vector((c * 2.5, y * 0.06, sn * 2.5)))
            nx, nz = c / a, sn / b
            ln = math.hypot(nx, nz)
            ring.append((a * c + (e + rib + wob) * nx / ln, y, b * sn + (e + rib + wob) * nz / ln - 1.0))
        cuff_rings.append(ring)
    cuff = loft('cuff', cuff_rings, caps=False)
    parts.append((cuff, JACKET_CUFF, PAT_NONE))
    for y in (-1.5, -23.5):
        seams.append([tuple(Vector((34.8 * math.cos(a), y, 30.8 * math.sin(a) - 1))) for a in
                      [2 * math.pi * i / 48 for i in range(49)]])

    def surf_patch(name, nu, nv, f, h, cls, pat=PAT_NONE, border_seam=True):
        verts = []
        for iv in range(nv + 1):
            for iu in range(nu + 1):
                u, v = iu / nu, iv / nv
                th, y = f(u, v)
                edge = min(min(u, 1 - u) * nu, min(v, 1 - v) * nv)
                extra = -1.0 if edge < 0.5 else h(u, v)
                verts.append(sleeve_point(th, y, extra) * MM)
        faces = []
        w = nu + 1
        for iv in range(nv):
            for iu in range(nu):
                a = iv * w + iu
                faces.append([a, a + 1, a + 1 + w, a + w])
        ob = new_object(name, verts, faces)
        recalc_normals(ob)
        me = ob.data
        s = sum(p.normal.dot(Vector((p.center.x, 0, p.center.z + 1 * MM))) for p in me.polygons)
        if s < 0:
            me.flip_normals()
        parts.append((ob, cls, pat))
        if border_seam:
            pts = []
            n = 30
            for u, v in ([(i / n, 0.07) for i in range(n + 1)] + [(0.93, i / n) for i in range(n + 1)] +
                         [(1 - i / n, 0.93) for i in range(n + 1)] + [(0.07, 1 - i / n) for i in range(n + 1)]):
                u = 0.05 + 0.9 * u
                th, y = f(u, v)
                pts.append(tuple(sleeve_point(th, y, h(u, v) + 0.2)))
            seams.append(pts)

    def edge_h(thick, nu_mm, nv_mm):
        def h(u, v):
            e = min(min(u, 1 - u) * nu_mm, min(v, 1 - v) * nv_mm)
            return 0.2 + thick * _edge_profile(e, 3.0)

        return h

    # Ellbogenbesatz (Streckseite)
    # Ellbogen zeigt in Gebrauchshaltung nach unten-aussen
    surf_patch('elbowpatch', 28, 30, lambda u, v: (-math.pi / 2 + 0.5 + (u - 0.5) * 1.9, -205 - 135 * v),
               edge_h(1.3, 100, 135), JACKET_CUFF)
    # Unterarm-Verstaerkung aussen
    surf_patch('forepatch', 18, 30, lambda u, v: (0.55 + (u - 0.5) * 1.1, -62 - 120 * v), edge_h(1.0, 55, 120),
               JACKET)
    # Klettlasche am Buendchen
    surf_patch('cufftab', 16, 8, lambda u, v: (math.pi * 0.62 + (u - 0.5) * 1.15, -33 - 22 * v),
               edge_h(3.2, 45, 22), VELCRO)
    # Aermeltasche am Oberarm
    surf_patch('pocket', 24, 26, lambda u, v: (0.35 + (u - 0.5) * 1.35, -362 - 108 * v), edge_h(2.8, 85, 108), JACKET)
    surf_patch('flap', 24, 10, lambda u, v: (0.35 + (u - 0.5) * 1.42, -358 - 34 * v), edge_h(4.4, 90, 34), JACKET)
    surf_patch('loop', 16, 16, lambda u, v: (0.35 + (u - 0.5) * 0.8, -400 - 50 * v), edge_h(3.8, 52, 50), VELCRO)
    seams.append([tuple(sleeve_point(-math.pi / 2 + 0.13, y, 0.3)) for y in range(-35, -590, -5)])
    seams.append([tuple(sleeve_point(math.pi / 2 + 1.35, y, 0.3)) for y in range(-35, -590, -5)])
    return parts, seams


# ---------------------------------------------------------------- Gewichte
def finger_weights(p):
    """p in Handkoordinaten (mm) -> dict Knochen(ohne Seite) -> Gewicht."""
    best = None
    for f in FINGERS:
        j = JOINTS[f]
        s_acc = 0.0
        bf = None
        for k in range(3):
            a, b = j[k], j[k + 1]
            ab = b - a
            ln = ab.length
            t = (p - a).dot(ab) / (ln * ln)
            tc = max(0.0, min(1.0, t))
            dist = (p - (a + ab * tc)).length
            r = RADII[f][k] * (1 - tc) + RADII[f][k + 1] * tc
            if f == 'thumb' and k == 0:
                r *= 0.9
            sd = dist - r
            s = s_acc + (t if (k == 0 and t < 0) or (k == 2 and t > 1) else tc) * ln
            if bf is None or sd < bf[0]:
                bf = (sd, s)
            s_acc += ln
        if best is None or bf[0] < best[0]:
            best = (bf[0], bf[1], f)
    palm = min(seg_dist(p, a, b)[0] - (r0 + (r1 - r0) * seg_dist(p, a, b)[1]) for a, b, r0, r1, _ in palm_capsules())
    sd, s, f = best
    j = JOINTS[f]
    l1 = (j[1] - j[0]).length
    l2 = (j[2] - j[1]).length
    if f == 'thumb':
        w_in = smoothstep(-8, 20, s) * smoothstep(6.0, -1.0, sd - min(palm, sd))
        if s > l1:
            w_in = 1.0
        b1, b2 = 8.0, 6.0
    else:
        w_in = smoothstep(-9, 8, s)
        if s < 4:
            w_in *= smoothstep(4.0, 0.0, sd - min(palm, sd))
        b1, b2 = 6.5, 5.0
    c1 = smoothstep(l1 - b1, l1 + b1, s)
    c2 = smoothstep(l1 + l2 - b2, l1 + l2 + b2, s)
    w = {
        f'{f}_01': w_in * (1 - c1),
        f'{f}_02': w_in * (c1 - c2),
        f'{f}_03': w_in * c2,
        'hand': 1 - w_in,
    }
    return {k: v for k, v in w.items() if v > 1e-4}


def glove_weights(p):
    """Handschuh haengt starr an Hand und Fingern (keine Mischung zum Unterarm: kein Einschnueren bei Drehung)."""
    return finger_weights(p)


def sleeve_weights(p):
    s = -p.y
    u = smoothstep(228, 318, s)
    w = {}
    if u > 0:
        w['upperarm'] = u
    if u < 1:
        w['forearm'] = 1 - u
    return w


def assign_weights(ob, fn, smooth_iter=0):
    me = ob.data
    ws = [fn(v.co / MM) for v in me.vertices]
    if smooth_iter:
        adj = [[] for _ in me.vertices]
        for e in me.edges:
            a, b = e.vertices
            adj[a].append(b)
            adj[b].append(a)
        for _ in range(smooth_iter):
            new = []
            for i, w in enumerate(ws):
                acc = dict((k, v * 2.0) for k, v in w.items())
                n = 2.0
                for j in adj[i]:
                    for k, v in ws[j].items():
                        acc[k] = acc.get(k, 0) + v
                    n += 1
                new.append({k: v / n for k, v in acc.items()})
            ws = new
    groups = {}
    for i, w in enumerate(ws):
        top = sorted(w.items(), key=lambda kv: -kv[1])[:4]
        tot = sum(v for _, v in top)
        for k, v in top:
            if v / tot < 0.004:
                continue
            g = groups.get(k)
            if g is None:
                g = groups[k] = ob.vertex_groups.new(name=f'{k}_R')
            g.add([i], v / tot, 'REPLACE')


# ---------------------------------------------------------------- Rig
def bone_table(side):
    """[(name, parent, head, tail, dorsal)] in Riglage (mm)."""
    sx = 1 if side == 'R' else -1

    def mir(v):
        return Vector((v.x * sx, v.y, v.z))

    sh, el, wr = mir(SHOULDER_R), mir(ELBOW_R), mir(WRIST_R)
    out = [(f'upperarm_{side}', None, sh, el, Vector((0, 0, 1))),
           (f'forearm_{side}', f'upperarm_{side}', el, wr, Vector((0, 0, 1))),
           (f'hand_{side}', f'forearm_{side}', wr, wr + Vector((0, 90, 0)), Vector((0, 0, 1)))]
    for f in FINGERS:
        parent = f'hand_{side}'
        for k in range(3):
            name = f'{f}_0{k + 1}_{side}'
            h = wr + mir(JOINTS[f][k])
            t = wr + mir(JOINTS[f][k + 1])
            out.append((name, parent, h, t, mir(dorsal(f))))
            parent = name
    return out


def build_rig():
    arm = bpy.data.armatures.new('arms_rig')
    ob = bpy.data.objects.new('arms_rig', arm)
    bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    for side in 'RL':
        for name, parent, head, tail, up in bone_table(side):
            b = arm.edit_bones.new(name)
            b.head = head * MM
            b.tail = tail * MM
            b.align_roll(up)
            if parent:
                b.parent = arm.edit_bones[parent]
                b.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    return ob


def build(group):
    """Baut den rechten Arm (Atlas 'arms'); links entsteht spaeter durch Spiegeln."""
    base = hand_base()
    parts, seams = glove_parts(base)
    wr = WRIST_R
    meshes = []

    def place(ob, cls, pat, weights_fn, smooth=0, sharp=60):
        finish(ob, group, cls, wear=0.0, pattern=pat, bevel=0, sharp=sharp, weighted=False, edges=False)
        assign_weights(ob, weights_fn, smooth)
        ob.data.transform(Matrix.Translation(wr * MM))
        meshes.append(ob)

    place(base, GLOVE_KNIT, PAT_NONE, glove_weights, smooth=3)
    for ob, cls, pat in parts:
        if ob.name.startswith('knuckle'):
            place(ob, cls, pat, glove_weights, smooth=4, sharp=45)
        else:
            place(ob, cls, pat, glove_weights, smooth=1, sharp=45)
    sparts, sseams = sleeve_parts()
    for ob, cls, pat in sparts:
        place(ob, cls, pat, sleeve_weights, smooth=1, sharp=50)
    all_seams = [[tuple(Vector(p) + wr) for p in s] for s in seams + sseams]
    return meshes, all_seams
