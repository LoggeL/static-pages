"""Kopf (Sturmhaube, Augenpartie, Augen) und Handschuhe aus dem CC0-Basismesh von MakeHuman."""
import math
import os
import numpy as np
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from skel import V, J, RAW, GRIP_R, hand_frame_rest
from meshlib import Builder, smoothstep, mix_weights, ring
from clothing import grid_faces

MH_OBJ = os.path.join(RAW, 'makehuman_base', 'base.obj')
EYE_Z, EYE_Y = 1.672, -0.085
# Augenlage im generierten Gesichtsfoto (Pixel, Ursprung oben links) und Meter je Pixel
FACE_CX, FACE_EY, FACE_MPP = 655.5, 526.0, 0.0616 / 327.0
FACE_CROP = (275, 368, 1035, 684)           # x0, y0, x1, y1


class MH:
    def __init__(self):
        self.V, self.faces, g = [], {}, None
        for line in open(MH_OBJ):
            if line.startswith('v '):
                self.V.append(tuple(float(c) for c in line.split()[1:4]))
            elif line.startswith('g '):
                g = line[2:].strip()
            elif line.startswith('f '):
                self.faces.setdefault(g, []).append([int(t.split('/')[0]) - 1 for t in line.split()[1:]])

    def joint(self, name):
        ids = {i for f in self.faces['joint-' + name] for i in f}
        return Vector([sum(self.V[i][k] for i in ids) / len(ids) for k in range(3)])


def mh_to_head(p):
    return V(0.1 * p[0], -(0.1 * (p[2] - 1.245)) + EYE_Y, 0.1 * (p[1] - 7.284) + EYE_Z)


def _submesh(pts, faces):
    used = sorted({i for f in faces for i in f})
    idx = {o: n for n, o in enumerate(used)}
    return [pts[i] for i in used], [[idx[i] for i in f] for f in faces]


def _obj(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def _apply_mod(o, kind, **kw):
    m = o.modifiers.new(kind.lower(), kind)
    for k, v in kw.items():
        setattr(m, k, v)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)


def _tris(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


def decimate(o, target):
    n = _tris(o)
    if n > target:
        _apply_mod(o, 'DECIMATE', ratio=target / n)


def to_builder(o, weight_fn, uv_fn, island, mat=0):
    """Blender-Mesh in den Builder uebernehmen. uv_fn(Liste der Eckpunkte, Face-Normale) -> UVs in Metern."""
    B = Builder()
    me = o.data
    for v in me.vertices:
        B.vert(v.co, weight_fn(v.co))
    for p in me.polygons:
        pts = [me.vertices[i].co for i in p.vertices]
        B.face(list(p.vertices), uv_fn(pts, p.normal), island(p) if callable(island) else island, mat)
    return B


# --------------------------------------------------------------------------- Kopf
def head_weights(p):
    k = smoothstep(1.53, 1.62, p.z + 0.25 * min(0.0, p.y))
    w = mix_weights(('neck', 1 - k), ('head', k))
    c = smoothstep(1.55, 1.50, p.z)
    return mix_weights((w, 1 - c), ('chest', c))


def _cyl_uv(pts, nrm):
    """Zylinderabwicklung um die Kopfachse, Naht hinten."""
    us = [math.atan2(p.x, -(p.y - 0.01)) for p in pts]
    if max(us) - min(us) > math.pi:
        us = [u + math.tau if u < 0 else u for u in us]
    return [(u * 0.092, p.z) for u, p in zip(us, pts)]


def face_uv(pts, nrm=None):
    x0, y0, x1, y1 = FACE_CROP
    out = []
    for p in pts:
        px = FACE_CX + p.x / FACE_MPP
        py = FACE_EY - (p.z - EYE_Z) / FACE_MPP
        out.append(((px - x0) / (x1 - x0), 1 - (py - y0) / (y1 - y0)))
    return out


def build_head(mh):
    P = [mh_to_head(p) for p in mh.V]
    head = [f for f in mh.faces['body'] if all(mh.V[i][1] > 5.45 and abs(mh.V[i][0]) < 1.15 for i in f)]

    def centroid(f):
        return sum((P[i] for i in f), Vector()) / len(f)

    # ---------------- Sturmhaube: saubere Huelle, von aussen auf den Kopf projiziert
    verts, faces = _submesh(P, head)
    tree = BVHTree.FromPolygons(verts, faces)
    ez = EYE_Z + 0.002
    # Spalten (Winkel ab vorn), vorn dichter
    half = [0, 7, 14, 21, 29, 38, 48, 60, 74, 90, 108, 126, 144, 162]
    az = [math.radians(a) for a in half] + [math.pi] + [math.radians(-a) for a in half[:0:-1]]
    zs = [1.505, 1.524, 1.543, 1.560, 1.574, 1.588, 1.601, 1.614, 1.627, 1.640, 1.6545, 1.665, 1.676, 1.687, 1.698, 1.712]
    els = [14, 28, 43, 58, 72, 84]
    centre = V(0.0, 0.012, 1.712)

    def hit(origin, direction):
        h = tree.ray_cast(origin, direction)
        return h[0] if h[0] is not None else origin + direction * 0.33

    def axis_y(z):
        return 0.02 if z < 1.56 else 0.02 - 0.008 * smoothstep(1.56, 1.64, z)

    grid = []
    for z in zs:
        row = []
        for a in az:
            out = V(math.sin(a), -math.cos(a), 0)
            row.append(hit(V(0, axis_y(z), z) + out * 0.4, -out))
        grid.append(row)
    for el in els:
        e = math.radians(el)
        row = []
        for a in az:
            out = V(math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))
            row.append(hit(centre + out * 0.4, -out))
        grid.append(row)
    top = hit(centre + V(0, 0, 0.4), V(0, 0, -1))
    n = len(az)
    # glaetten (Stoff ueberspannt Nasenfluegel, Lippen, Ohren)
    for it in range(2):
        new = [list(r) for r in grid]
        for k in range(1, len(grid) - 1):
            for i in range(n):
                avg = (grid[k - 1][i] + grid[k + 1][i] + grid[k][i - 1] + grid[k][(i + 1) % n]) / 4
                q = grid[k][i].lerp(avg, 0.45)
                p0 = grid[k][i]
                # nur nach aussen glaetten, sonst stossen Nase und Brauen durch den Stoff
                if math.hypot(q.x, q.y - 0.012) >= math.hypot(p0.x, p0.y - 0.012):
                    new[k][i] = q
        grid = new
    for k, row in enumerate(grid):
        for i, p in enumerate(row):
            if abs(p.x) > 0.073 and 1.62 < p.z < 1.73:                   # Ohren anlegen
                p.x = math.copysign(0.073 + (abs(p.x) - 0.073) * 0.2, p.x)
            ctr = V(0, axis_y(min(p.z, centre.z)), min(p.z, centre.z))
            grid[k][i] = p + (p - ctr).normalized() * 0.0072
    top = top + V(0, 0, 0.0062)
    B = Builder()
    ids = [[B.vert(p, head_weights(p)) for p in row] for row in grid]

    def inside(p):
        return p.y < -0.04 and (p.x / 0.060) ** 2 + ((p.z - ez) / 0.0150) ** 2 < 1

    holes = set()
    for k in range(len(ids) - 1):
        for i in range(n):
            quad = [ids[k][i], ids[k][(i + 1) % n], ids[k + 1][(i + 1) % n], ids[k + 1][i]]
            c = sum((B.v[v] for v in quad), Vector()) / 4
            if inside(c):
                holes.add((k, i))
                continue
            B.face(quad, _cyl_uv([B.v[v] for v in quad], None), 'balaclava')
    r = ids[-1]
    ti = B.vert(top, head_weights(top))
    for i in range(n):
        tri = [r[i], r[(i + 1) % n], ti]
        B.face(tri, _cyl_uv([B.v[v] for v in tri], None), 'balaclava')
    # Rand des Augenschlitzes auf eine Ellipse ziehen und als Stoffkante umschlagen
    edges = {}
    for k, i in holes:
        quad = [ids[k][i], ids[k][(i + 1) % n], ids[k + 1][(i + 1) % n], ids[k + 1][i]]
        for a, b in zip(quad, quad[1:] + quad[:1]):
            if (b, a) in edges:
                del edges[(b, a)]
            else:
                edges[(a, b)] = True
    rim = {v for e in edges for v in e}
    for v in rim:
        p = B.v[v]
        rr = math.hypot(p.x / 0.060, (p.z - ez) / 0.0165)
        if rr > 1e-3:
            p.x /= rr
            p.z = ez + (p.z - ez) / rr
        h = tree.ray_cast(V(p.x, -0.4, p.z), V(0, 1, 0))[0]
        if h is not None:
            p.y = min(p.y, h.y - 0.0072)
        B.w[v] = head_weights(p)
    inner = {}
    for v in rim:
        p = B.v[v]
        q = p + V(-p.x * 0.035, 0.0065, (ez - p.z) * 0.10)
        inner[v] = B.vert(q, head_weights(q))
    for a, b in edges:
        quad = [a, b, inner[b], inner[a]]
        B.face(quad, _cyl_uv([B.v[v] for v in quad], None), 'balaclava')
    bal = B

    # ---------------- Haut hinter dem Schlitz
    skin_faces = [f for f in head if (lambda c: c.y < -0.035 and (c.x / 0.070) ** 2 + ((c.z - ez) / 0.0245) ** 2 < 1)(centroid(f))]
    verts, faces = _submesh(P, skin_faces)
    o = _obj('faceskin', verts, faces)
    decimate(o, 520)
    skin = to_builder(o, head_weights, face_uv, 'face')
    bpy.data.objects.remove(o)
    for side in ('l', 'r'):
        verts, faces = _submesh(P, mh.faces['helper-%s-eye' % side])
        o = _obj('eye', verts, faces)
        eye = to_builder(o, lambda p: {'head': 1.0}, face_uv, 'eye_' + side)
        skin.extend(eye)
        bpy.data.objects.remove(o)
    return bal, skin


# --------------------------------------------------------------------------- Handschuhe
def build_hand(mh, side, trigger):
    """Linke MakeHuman-Hand in den kanonischen Griff biegen; rechte Hand durch Spiegeln."""
    fr = hand_frame_rest('L')
    W, d, t, p = fr['W'], fr['d'], fr['t'], fr['p']
    a, C = fr['a'], fr['C']
    wm = mh.joint('l-hand')
    k3 = mh.joint('l-finger-3-1')
    k2, k5 = mh.joint('l-finger-2-1'), mh.joint('l-finger-5-1')
    dm = (k3 - wm).normalized()
    tm = (k2 - k5)
    tm = (tm - dm * tm.dot(dm)).normalized()
    pm = dm.cross(tm).normalized()
    if pm.dot(mh.joint('l-finger-1-3') - wm) < 0:
        pm = -pm
    Mm = Matrix((dm, tm, pm)).transposed()              # MH-Handrahmen
    Mt = Matrix((d, t, p)).transposed()                 # Zielrahmen
    R = Mt @ Mm.transposed()
    sc = 0.103                                          # Hand etwas kraeftiger als 0.1

    def T(q):
        return W + R @ ((Vector(q) - wm) * sc)

    P = [T(q) for q in mh.V]
    hand_ids = {i for f in mh.faces['body'] for i in f
                if mh.V[i][0] > 3.3 and (Vector(mh.V[i]) - wm).dot(dm) > -0.17 and (Vector(mh.V[i]) - wm).length < 2.3}
    faces = [f for f in mh.faces['body'] if all(i in hand_ids for i in f)]
    verts, faces = _submesh(P, faces)

    joints = {f: [T(mh.joint('l-finger-%d-%d' % (f, j))) for j in range(1, 5)] for f in range(1, 6)}
    segs = []                                           # (finger, segment, a, b)
    for f in range(1, 6):
        segs.append((f, 0, W, joints[f][0]))
        for j in range(3):
            segs.append((f, j + 1, joints[f][j], joints[f][j + 1]))

    def segdist(q, a0, b0):
        ab = b0 - a0
        u = max(0.0, min(1.0, (q - a0).dot(ab) / ab.dot(ab)))
        return (q - a0 - ab * u).length

    # weiche Zuordnung Vertex -> Segment, danach ueber die Nachbarn geglaettet
    S = len(segs)
    wts = np.zeros((len(verts), S))
    for n, q in enumerate(verts):
        ds = np.array([segdist(q, s[2], s[3]) - (0.006 if s[1] == 0 else 0.0) for s in segs])
        e = np.exp(-(ds - ds.min()) / 0.0016)
        wts[n] = e / e.sum()
    nbr = [set() for _ in verts]
    for f in faces:
        for i, j in zip(f, f[1:] + f[:1]):
            nbr[i].add(j)
            nbr[j].add(i)
    for _ in range(2):
        wts = np.array([0.5 * wts[n] + 0.5 * wts[list(nbr[n])].mean(axis=0) if nbr[n] else wts[n] for n in range(len(verts))])

    # Zielgelenke: Finger legen sich um den Griffzylinder
    e1 = (d - a * d.dot(a)).normalized()
    e2 = (p - a * p.dot(a)).normalized()

    def wrap_chain(base, lengths, radii, direction):
        pts = [base]
        for L, rho in zip(lengths, radii):
            q = pts[-1] - C
            along = q.dot(a)
            qx, qy = q.dot(e1), q.dot(e2)
            r0 = math.hypot(qx, qy)
            phi0 = math.atan2(qy, qx)
            cosd = (r0 * r0 + rho * rho - L * L) / (2 * r0 * rho)
            dphi = math.acos(max(-1.0, min(1.0, cosd)))
            phi = phi0 + dphi * direction
            pts.append(C + a * along + (e1 * math.cos(phi) + e2 * math.sin(phi)) * rho)
        return pts

    new = {}
    for f in range(2, 6):
        lengths = [(joints[f][j + 1] - joints[f][j]).length for j in range(3)]
        radii = [GRIP_R + 0.0115, GRIP_R + 0.0095, GRIP_R + 0.0085]
        if f == 2 and trigger:
            radii = [GRIP_R + 0.022, GRIP_R + 0.019, GRIP_R + 0.013]
        base = joints[f][0].copy()
        new[f] = wrap_chain(base, lengths, radii, 1.0)
    lengths = [(joints[1][j + 1] - joints[1][j]).length for j in range(3)]
    base = joints[1][0].copy()
    base += p * 0.006
    new[1] = wrap_chain(base, lengths, [0.036, 0.033, 0.031], -1.0)

    def frame(dirv, up):
        dirv = dirv.normalized()
        up = (up - dirv * up.dot(dirv)).normalized()
        return Matrix((dirv, up, dirv.cross(up))).transposed()

    xf = []                                             # (Matrix, alt, neu) je Segment
    for f, j, a0, b0 in segs:
        if j == 0:
            n0, n1 = W, new[f][0]
            xf.append((frame(n1 - n0, p) @ frame(b0 - a0, p).transposed(), a0, n0, (n1 - n0).length / (b0 - a0).length))
        else:
            n0, n1 = new[f][j - 1], new[f][j]
            mid = (n0 + n1) * 0.5
            toax = C + a * (mid - C).dot(a) - mid
            if f == 1:
                up0 = p - t * 0.6
            else:
                up0 = p
            xf.append((frame(n1 - n0, toax) @ frame(b0 - a0, up0).transposed(), a0, n0, 1.0))
    out = []
    for n, q in enumerate(verts):
        acc = Vector()
        for s in range(S):
            if wts[n, s] < 1e-3:
                continue
            Rm, a0, n0, k = xf[s]
            local = q - a0
            if k != 1.0:                                # Mittelhand strecken, damit die Basis passt
                axis = (segs[s][3] - a0).normalized()
                local += axis * local.dot(axis) * (k - 1)
            acc += (n0 + Rm @ local) * wts[n, s]
        out.append(acc / sum(w for w in wts[n] if w >= 1e-3))

    o = _obj('glove_' + side, out, faces)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.normal_update()
    off = {v: v.normal.copy() for v in bm.verts}
    for v, n in off.items():
        v.co += n * 0.0021
    bm.to_mesh(o.data)
    bm.free()
    decimate(o, 1150)
    mirror = side == 'R'
    if mirror:
        for v in o.data.vertices:
            v.co.x = -v.co.x
        o.data.flip_normals()
    o.data.update()

    s = 1 if side == 'L' else -1
    dd = V(d.x * s, d.y, d.z)
    Ww = V(W.x * s, W.y, W.z)

    def weights(q):
        # Starr an der Hand: ohne Twist-Knochen schnuert jede Mischung bei Drehung ein.
        # Das Aermelende bleibt starr am Unterarm, die beiden Roehren drehen ineinander.
        return {'hand_' + side: 1.0}

    def uvf(pts, nrm):
        out_uv = []
        for q in pts:
            l = V(q.x * s, q.y, q.z) - W
            back = V(nrm.x * s, nrm.y, nrm.z).dot(p) < 0
            out_uv.append((l.dot(t) + (0.0 if back else 0.13) + 0.2 * 0, l.dot(d) + l.dot(p) * (0.5 if back else -0.5)))
        return out_uv

    def island(poly):
        n = poly.normal
        return 'back' if V(n.x * s, n.y, n.z).dot(p) < 0 else 'palm'

    B = to_builder(o, weights, uvf, island)
    bpy.data.objects.remove(o)

    # Stulpe ueber dem Aermelende
    C0 = Builder()
    rows = []
    wrist_x = t
    for sv, rx, ry in ((-0.024, 0.030, 0.035), (-0.006, 0.034, 0.040), (0.006, 0.033, 0.040), (0.020, 0.029, 0.041)):
        pts = ring(W + d * sv, d, t, ry * 0.86, rx, 12, n=2.2)
        w = {'hand_L': 1.0}
        if mirror:
            pts = [V(-q.x, q.y, q.z) for q in pts]
            w = {k.replace('_L', '_R'): v for k, v in w.items()}
        rows.append([C0.vert(q, w) for q in pts])
    grid_faces(C0, rows, 'cuff', seam=6)
    B.extend(C0)
    knuckles = [new[f][0] - p * 0.0135 + d * 0.004 for f in range(2, 6)]
    if mirror:
        knuckles = [V(-q.x, q.y, q.z) for q in knuckles]
    return B, {'knuckles': knuckles, 'p': V(p.x * s, p.y, p.z), 'd': dd, 't': t.copy()}
