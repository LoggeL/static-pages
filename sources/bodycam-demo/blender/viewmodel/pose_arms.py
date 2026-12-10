# Griffposen: Handlage je Anker, Finger schliessen bis zur Beruehrung mit der Waffe.
# Rechnet in Millimetern im Waffenraum (= Blender-Welt, Waffe im Ursprung).
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, Quaternion
from mathutils.bvhtree import BVHTree
from vm_lib import MM
import build_arms as ba
from build_pistol import gyc

FINGERS = ba.FINGERS
UP = ba.UPPER_LEN
FO = ba.FORE_LEN


class Sdf:
    """Vereinigung vorzeichenbehafteter Abstaende aller Einzelteile."""

    def __init__(self, objects=()):
        self.parts = []
        for o in objects:
            self.add(o)

    def add(self, ob, evaluated=False):
        bm = bmesh.new()
        if evaluated:
            dg = bpy.context.evaluated_depsgraph_get()
            me = ob.evaluated_get(dg).to_mesh()
        else:
            me = ob.data
        bm.from_mesh(me)
        bm.transform(ob.matrix_world)
        bm.transform(Matrix.Scale(1 / MM, 4))
        bm.normal_update()
        if not bm.verts:
            return
        lo = Vector([min(v.co[i] for v in bm.verts) for i in range(3)])
        hi = Vector([max(v.co[i] for v in bm.verts) for i in range(3)])
        self.parts.append((BVHTree.FromBMesh(bm), lo, hi))
        bm.free()

    def __call__(self, p, reach=40.0):
        best = reach
        for t, lo, hi in self.parts:
            dx = max(lo.x - p.x, 0, p.x - hi.x)
            dy = max(lo.y - p.y, 0, p.y - hi.y)
            dz = max(lo.z - p.z, 0, p.z - hi.z)
            box = math.sqrt(dx * dx + dy * dy + dz * dz)
            if box >= best:
                continue
            co, n, _, d = t.find_nearest(p)
            if co is None:
                continue
            if box == 0.0 and (p - co).dot(n) < 0:
                d = -d
            if d < best:
                best = d
        return best


def frame(wrist, fwd, dors):
    """Handknochen-Matrix: Y = Fingerrichtung, Z = Handruecken."""
    y = Vector(fwd).normalized()
    z = Vector(dors)
    z = (z - y * z.dot(y)).normalized()
    x = y.cross(z)
    m = Matrix((x, y, z)).transposed().to_4x4()
    m.translation = Vector(wrist)
    return m


def place(local_pt, world_pt, fwd, dors):
    """Handlage so, dass der Handpunkt local_pt (Handkoordinaten) bei world_pt liegt."""
    m = frame((0, 0, 0), fwd, dors)
    wrist = Vector(world_pt) - m.to_3x3() @ Vector(local_pt)
    m.translation = wrist
    return m


class Hand:
    def __init__(self, rig, side):
        self.side = side
        arm = rig.data
        self.rest = {}
        for b in arm.bones:
            if b.name.endswith('_' + side):
                m = b.matrix_local.copy()
                m.translation = m.translation / MM
                self.rest[b.name[:-2]] = m
        self.len = {k: arm.bones[f'{k}_{side}'].length / MM for k in self.rest}

    def local(self, name, parent):
        return self.rest[parent].inverted() @ self.rest[name]

    @staticmethod
    def quat(a):
        """a = (beugen, spreizen, drehen) in Grad -> Quaternion im Knochenraum."""
        flex, splay, twist = a
        return (Quaternion((0, 0, 1), math.radians(splay)) @ Quaternion((1, 0, 0), math.radians(-flex)) @
                Quaternion((0, 1, 0), math.radians(twist)))

    def chain(self, H, f, angles):
        """Welt-Matrizen der drei Fingerknochen."""
        out = []
        parent_world, parent = H, 'hand'
        # Winkel stehen in rechtshaendiger Konvention; links wird Spreizen/Drehen gespiegelt
        sx = 1 if self.side == 'R' else -1
        for k in range(3):
            n = f'{f}_0{k + 1}'
            a = angles[k]
            q = self.quat((a[0], a[1] * sx, a[2] * sx))
            w = parent_world @ self.local(n, parent) @ q.to_matrix().to_4x4()
            out.append(w)
            parent_world, parent = w, n
        return out

    def samples(self, H, f, angles, seg):
        """Kapselpunkte (Punkt, Radius) des Segments seg."""
        ws = self.chain(H, f, angles)
        r0, r1 = ba.RADII[f][seg], ba.RADII[f][seg + 1]
        L = self.len[f'{f}_0{seg + 1}']
        out = []
        for t in (0.3, 0.55, 0.8, 1.0):
            out.append((ws[seg] @ Vector((0, L * t, 0)), r0 + (r1 - r0) * t))
        return out

    def hit(self, sdf, H, f, angles, seg, allow):
        for p, r in self.samples(H, f, angles, seg):
            if sdf(p) < r - allow:
                return True
        return False

    def close(self, sdf, H, f, start, limit, splay=0.0, allow=1.6, ratio=(1.0, 1.05, 0.75), first=0, twist=0.0):
        """Gelenke gleichzeitig beugen; beruehrt ein Glied, werden alle Gelenke davor gesperrt."""
        ang = [[start[0], splay, twist], [start[1], 0, 0], [start[2], 0, 0]]
        locked = [k < first for k in range(3)]
        armed = [not self.hit(sdf, H, f, ang, seg, allow) for seg in range(3)]
        for _ in range(140):
            if all(locked):
                break
            prev = [a[:] for a in ang]
            for k in range(3):
                if not locked[k]:
                    ang[k][0] = min(limit[k], ang[k][0] + 1.5 * ratio[k])
                    if ang[k][0] >= limit[k]:
                        locked[k] = True
            for seg in range(2, -1, -1):
                if f == 'thumb' and seg == 0:
                    continue
                moving = any(ang[k][0] != prev[k][0] for k in range(seg + 1))
                if not armed[seg]:
                    armed[seg] = not self.hit(sdf, H, f, ang, seg, allow)
                    continue
                if moving and self.hit(sdf, H, f, ang, seg, allow):
                    for k in range(seg + 1):
                        ang[k][0] = prev[k][0]
                        locked[k] = True
        return ang

    def aim(self, sdf, H, f, target, normal, init, iters=900, seed=3):
        """Fingerkuppe auf einen Punkt legen (Abzug)."""
        import random
        rnd = random.Random(seed)
        L = self.len[f'{f}_03']
        n = Vector(normal).normalized()

        def cost(v):
            a = [[v[0], v[3], 0], [v[1], 0, 0], [v[2], 0, 0]]
            ws = self.chain(H, f, a)
            p = ws[2] @ Vector((0, L * 0.45, 0))
            pad = -(ws[2].to_3x3() @ Vector((0, 0, 1)))
            c = (p - Vector(target)).length
            c += 5.0 * (1 - pad.dot(n))
            for seg in (0, 1):
                for q, r in self.samples(H, f, a, seg):
                    c += 0.6 * max(0.0, r - 2.2 - sdf(q))
            c += 0.02 * abs(v[1] - 1.4 * v[2]) + 0.03 * abs(v[3])
            return c

        lo = (-15, 0, 0, -16)
        hi = (85, 105, 80, 16)
        best = list(init)
        bc = cost(best)
        for f1 in range(-10, 61, 10):
            for f2 in range(10, 101, 12):
                for f3 in range(0, 71, 14):
                    for sp in (-10, 0, 10):
                        cand = [f1, f2, f3, sp]
                        c = cost(cand)
                        if c < bc:
                            best, bc = cand, c
        for i in range(iters):
            step = 12.0 * (1 - i / iters) + 1.0
            cand = [min(hi[k], max(lo[k], best[k] + rnd.uniform(-step, step))) for k in range(4)]
            c = cost(cand)
            if c < bc:
                best, bc = cand, c
        return [[best[0], best[3], 0], [best[1], 0, 0], [best[2], 0, 0]], bc

    def aim_thumb(self, sdf, H, target, direction, iters=2600, seed=5, allow=2.0, ceil=None):
        """Daumenkuppe an einen Punkt legen, Kuppe zeigt in direction; Durchdringung kostet."""
        import random
        rnd = random.Random(seed)
        L = self.len['thumb_03']
        want = Vector(direction).normalized()
        T = Vector(target)

        def cost(v):
            a = [[v[0], v[1], v[2]], [v[3], 0, 0], [v[4], 0, 0]]
            ws = self.chain(H, 'thumb', a)
            p = ws[2] @ Vector((0, L * 0.55, 0))
            d = (ws[2].to_3x3() @ Vector((0, 1, 0))).normalized()
            c = (p - T).length + 9.0 * (1 - d.dot(want))
            for seg in (0, 1, 2):
                for q, r in self.samples(H, 'thumb', a, seg)[(2 if seg == 0 else 0):]:
                    c += 0.7 * max(0.0, r - allow - sdf(q))
                    if ceil is not None:
                        c += 0.8 * max(0.0, q.z + 0.5 * r - ceil)
            c += 0.035 * (abs(v[0] - 12) + abs(v[1]) + abs(v[2]) + abs(v[3] - 12) + abs(v[4] - 12))
            return c

        lo = (-25, -40, -50, -12, -15)
        hi = (60, 45, 50, 70, 80)
        best = [12.0, 0.0, 0.0, 15.0, 15.0]
        bc = cost(best)
        for f1 in (-15, 0, 15, 30, 45):
            for sp in (-30, -15, 0, 15, 30):
                for tw in (-30, 0, 30):
                    for f2 in (0, 25, 50):
                        cand = [f1, sp, tw, f2, f2 * 0.8]
                        c = cost(cand)
                        if c < bc:
                            best, bc = cand, c
        for i in range(iters):
            step = 16.0 * (1 - i / iters) + 1.0
            cand = [min(hi[k], max(lo[k], best[k] + rnd.uniform(-step, step) * (1 if rnd.random() < 0.6 else 0)))
                    for k in range(5)]
            c = cost(cand)
            if c < bc:
                best, bc = cand, c
        return [[best[0], best[1], best[2]], [best[3], 0, 0], [best[4], 0, 0]], bc

    def thumb(self, sdf, H, a1, start=(0, 0), limit=(70, 80), allow=2.0):
        """Daumen: Grundglied vorgegeben (beugen, spreizen, drehen), Endglieder schliessen."""
        res = self.close(sdf, H, 'thumb', (a1[0], start[0], start[1]), (a1[0], limit[0], limit[1]),
                         splay=a1[1], twist=a1[2], allow=allow, first=1)
        return res

    def palm_clear(self, sdf, H):
        """Kleinster Abstand der Handflaechen-Stuetzpunkte zur Waffe (negativ = Durchdringung)."""
        worst = 1e9
        sx = 1 if self.side == 'R' else -1
        for x, y, z, r in ((0, 55, -2, 14), (16, 50, -3, 13), (-12, 76, -1, 11), (6, 76, -1, 11), (24, 70, -3, 10)):
            worst = min(worst, sdf(H @ Vector((x * sx, y, z))) - r)
        return worst

    def settle(self, sdf, H, direction, target=-2.5, span=14.0):
        """Hand entlang direction an die Waffe legen (oder herausziehen), bis die Handflaeche gerade anliegt."""
        d = Vector(direction).normalized()

        def at(off):
            m = H.copy()
            m.translation = H.translation + d * off
            return m

        off = 0.0
        if self.palm_clear(sdf, H) < target:
            while off > -span and self.palm_clear(sdf, at(off)) < target:
                off -= 0.6
        else:
            while off < span and self.palm_clear(sdf, at(off + 0.6)) >= target:
                off += 0.6
        return at(off)


def deg(v):
    return [list(x) for x in v]


def solve_rifle(hr, hl, sdf):
    anchors, poses = {}, {}
    # ---- rechte Hand am Pistolengriff
    gd = Vector((0, -0.36, -0.933))
    yaw = Matrix.Rotation(math.radians(-17), 3, -gd)
    fwd = yaw @ Vector((0, 0.933, -0.36))
    dors = yaw @ Vector((1, 0, 0))
    H = place((-3.5, 96, -2), (25.5, -6, -33), fwd, dors)
    p = {}
    p['index'], c = hr.aim(sdf, H, 'index', (4.0, 43.5, -2.0), (0.1, -1, 0.1), (10, 65, 35, 0))
    print('rifle trigger cost', round(c, 2), [round(a[0]) for a in p['index']])
    p['middle'] = hr.close(sdf, H, 'middle', (0, 40, 22), (92, 105, 75), splay=0)
    p['ring'] = hr.close(sdf, H, 'ring', (0, 5, 0), (92, 105, 75), splay=-3)
    p['pinky'] = hr.close(sdf, H, 'pinky', (0, 5, 0), (92, 105, 75), splay=-8)
    p['thumb'], c = hr.aim_thumb(sdf, H, (-21.0, 6.0, 21.0), (0.0, 1.0, 0.05))
    print('rifle thumb R', round(c, 1))
    anchors['rifle_hand_R'] = H
    poses['grip_trigger_R'] = ('R', p)

    # ---- linke Hand am Handschutz (Daumen vorn, Handflaeche unten links)
    dors = Vector((-0.78, 0.0, -0.62))
    fwd = Vector((0.55, 0.50, -0.68))
    H = place((0, 60, -15), (-17, 292, 40), fwd, dors)
    H = hl.settle(sdf, H, -(H.to_3x3() @ Vector((0, 0, 1))), target=-2.0)
    p = {}
    p['index'] = hl.close(sdf, H, 'index', (0, 0, 0), (88, 100, 70), splay=0)
    p['middle'] = hl.close(sdf, H, 'middle', (0, 0, 0), (88, 100, 70), splay=0)
    p['ring'] = hl.close(sdf, H, 'ring', (0, 0, 0), (88, 100, 70), splay=1)
    p['pinky'] = hl.close(sdf, H, 'pinky', (0, 0, 0), (88, 100, 70), splay=4)
    p['thumb'], c = hl.aim_thumb(sdf, H, (-23.0, 338.0, 72.0), (0.1, 1.0, 0.05))
    print('rifle thumb L', round(c, 1))
    anchors['rifle_hand_L'] = H
    poses['grip_handguard_L'] = ('L', p)

    # ---- linke Hand am Magazin
    yc = 112 + ((110 - 24) ** 2) / 880.0
    dors = Vector((-1, -0.12, -0.1))
    fwd = Vector((0.06, 0.92, 0.38))
    H = place((0, 62, -15), (-13, yc - 6, -106), fwd, dors)
    H = hl.settle(sdf, H, -(H.to_3x3() @ Vector((0, 0, 1))), target=-2.0)
    p = {}
    for f, s in (('index', -2), ('middle', 0), ('ring', 2), ('pinky', 6)):
        p[f] = hl.close(sdf, H, f, (0, 5, 0), (90, 105, 70), splay=s)
    p['thumb'] = hl.thumb(sdf, H, (28, 10, -10), limit=(55, 60))
    anchors['rifle_mag_grab'] = H
    poses['grip_mag_L'] = ('L', p)

    # ---- Ladehebel (links)
    dors = Vector((-0.15, -0.30, 0.94))
    fwd = Vector((0.86, 0.46, -0.22))
    H = place((25, 100, -6), (-24, -52, 83), fwd, dors)
    p = {}
    p['index'] = [[38, 0, 0], [62, 0, 0], [38, 0, 0]]
    p['middle'] = [[55, 2, 0], [78, 0, 0], [45, 0, 0]]
    p['ring'] = [[66, 3, 0], [85, 0, 0], [50, 0, 0]]
    p['pinky'] = [[72, 6, 0], [85, 0, 0], [55, 0, 0]]
    p['thumb'] = [[30, 8, -15], [22, 0, 0], [20, 0, 0]]
    anchors['rifle_charge_grab'] = H
    poses['grip_charge_L'] = ('L', p)

    # ---- Verschlussfang (links, offene Hand schlaegt dagegen)
    dors = Vector((-0.97, 0.05, -0.2))
    fwd = Vector((0.12, 0.62, 0.78))
    H = place((8, 62, -22), (-17.5, 88, 25), fwd, dors)
    anchors['rifle_boltcatch_grab'] = H
    return anchors, poses


def solve_pistol(hr, hl, sdf, rig_apply):
    anchors, poses = {}, {}
    gd = Vector((0, -math.sin(math.radians(18.5)), -math.cos(math.radians(18.5))))
    yaw = Matrix.Rotation(math.radians(-16), 3, -gd)
    fwd = yaw @ Vector((0, 0.985, -0.17))
    dors = yaw @ Vector((1, 0, 0))
    H = place((-3.5, 96, -2), (24.5, 14, -30), fwd, dors)
    p = {}
    p['index'], c = hr.aim(sdf, H, 'index', (4.0, 44.5, -4.0), (0.1, -1, 0.1), (10, 65, 35, 0))
    print('pistol trigger cost', round(c, 2), [round(a[0]) for a in p['index']])
    p['middle'] = hr.close(sdf, H, 'middle', (0, 40, 22), (92, 105, 75), splay=0)
    p['ring'] = hr.close(sdf, H, 'ring', (0, 5, 0), (92, 105, 75), splay=-3)
    p['pinky'] = hr.close(sdf, H, 'pinky', (0, 5, 0), (92, 105, 75), splay=-8)
    p['thumb'], c = hr.aim_thumb(sdf, H, (-22.0, 36.0, 8.0), (0.0, 1.0, 0.0), ceil=20.0)
    print('pistol thumb R', round(c, 1))
    anchors['pistol_hand_R'] = H
    poses['grip_pistol_R'] = ('R', p)

    # ---- Stuetzhand: Hindernis ist auch die rechte Hand
    glove_r = rig_apply('R', H, p)
    sdf2 = Sdf()
    sdf2.parts = list(sdf.parts)
    for o in glove_r:
        sdf2.add(o, evaluated=True)
    dors = Vector((-0.97, -0.2, -0.12))
    fwd = Vector((0.16, 0.89, -0.42))
    H = place((-2, 66, -15), (-27, 14, -35), fwd, dors)
    H = hl.settle(sdf2, H, -(H.to_3x3() @ Vector((0, 0, 1))), target=-2.5)
    p = {}
    p['index'] = hl.close(sdf2, H, 'index', (0, 42, 26), (92, 105, 75), splay=0, allow=2.8)
    p['middle'] = hl.close(sdf2, H, 'middle', (0, 5, 0), (92, 100, 70), splay=0, allow=2.5)
    p['ring'] = hl.close(sdf2, H, 'ring', (0, 5, 0), (92, 100, 70), splay=-2, allow=2.5)
    p['pinky'] = hl.close(sdf2, H, 'pinky', (0, 5, 0), (92, 100, 70), splay=-5, allow=2.5)
    p['thumb'], c = hl.aim_thumb(sdf2, H, (-22.0, 56.0, -4.0), (0.05, 1.0, 0.1), allow=2.8, ceil=12.0)
    print('pistol thumb L', round(c, 1))
    anchors['pistol_hand_L'] = H
    poses['grip_pistol_support_L'] = ('L', p)

    # ---- Magazin: Handflaeche unter dem Boden
    dors = Vector((-0.1, 0.14, -1))
    fwd = Vector((0.45, 0.89, 0.07))
    H = place((6, 50, -17), (0, gyc(-92) - 2, -93), fwd, dors)
    anchors['pistol_mag_grab'] = H
    # ---- Schlitten durchladen
    dors = Vector((-0.2, -0.05, 0.98))
    fwd = Vector((0.9, 0.42, -0.08))
    H = place((4, 74, -17), (2, 2, 46), fwd, dors)
    anchors['pistol_charge_grab'] = H
    return anchors, poses


def relaxed_poses():
    out = {}
    for side in 'LR':
        p = {'index': [[16, 0, 0], [28, 0, 0], [14, 0, 0]], 'middle': [[24, 0, 0], [36, 0, 0], [18, 0, 0]],
             'ring': [[30, 0, 0], [42, 0, 0], [20, 0, 0]], 'pinky': [[34, 2, 0], [42, 0, 0], [22, 0, 0]],
             'thumb': [[10, 6, 0], [12, 0, 0], [10, 0, 0]]}
        out[f'relaxed_{side}'] = (side, p)
    return out


def pose_quats(side, pose):
    """{knochen: quaternion} einer Pose."""
    sx = 1 if side == 'R' else -1
    out = {}
    for f in FINGERS:
        for k in range(3):
            flex, splay, twist = pose[f][k]
            # Spreizen/Drehen sind fuer rechts formuliert; links gespiegelt
            out[f'{f}_0{k + 1}_{side}'] = Hand.quat((flex, splay * sx, twist * sx))
    return out


def solve_ik(shoulder, H, pole, side_len=(UP, FO)):
    """Zwei-Knochen-IK (mm). Liefert (M_oberarm, M_unterarm, M_hand) als Knochenmatrizen."""
    L1, L2 = side_len
    S = Vector(shoulder)
    W = H.translation.copy()
    d = W - S
    dist = max(abs(L1 - L2) + 1, min(d.length, L1 + L2 - 0.5))
    u = d.normalized()
    a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist)
    h = math.sqrt(max(L1 * L1 - a * a, 0))
    pp = Vector(pole)
    pp = (pp - u * pp.dot(u)).normalized()
    E = S + u * a + pp * h
    yu = (E - S).normalized()
    zu = -(pp - yu * pp.dot(yu)).normalized()   # Ellbogenspitze zeigt zur lokalen -Z
    Mu = frame(S, yu, zu)
    yf = (W - E).normalized()
    zf = yu.rotation_difference(yf) @ zu      # Unterarm schwenkt nur; das Handgelenk ist ein Kugelgelenk
    Mf = frame(E, yf, zf)
    Mh = H.copy()
    Mh.translation = E + yf * L2
    return Mu, Mf, Mh


def apply_pose(rig, side, H, pose, shoulder=None, pole=None):
    """Pose auf das Blender-Rig anwenden (nur fuer Renderings und Kollision)."""
    sx = 1 if side == 'R' else -1
    if shoulder is None:
        # Schulter hinter der Hand, wie in Gebrauchshaltung
        shoulder = H.translation + Vector((sx * 90, -400, 130))
    if pole is None:
        pole = (sx * 0.7, -0.2, -1.0)
    Mu, Mf, Mh = solve_ik(shoulder, H, pole)
    pb = rig.pose.bones
    for name, m in (('upperarm', Mu), ('forearm', Mf), ('hand', Mh)):
        mm = m.copy()
        mm.translation = mm.translation * MM
        pb[f'{name}_{side}'].matrix = rig.matrix_world.inverted() @ mm
        bpy.context.view_layer.update()
    for bone, q in pose_quats(side, pose).items():
        pb[bone].rotation_mode = 'QUATERNION'
        pb[bone].rotation_quaternion = q
    bpy.context.view_layer.update()
