"""Kleine Mesh-Werkzeuge: Loft-Ringe, Gewichte, Objekte mit Vertexgruppen."""
import math
import bpy
from mathutils import Vector
from skel import V, BONES


class Builder:
    """Sammelt Vertices (mit Knochengewichten) und Faces (mit UVs in Metern je Insel)."""

    def __init__(self):
        self.v, self.w, self.f, self.uv, self.isl, self.mi = [], [], [], [], [], []

    def vert(self, p, w):
        self.v.append(Vector(p))
        self.w.append(w)
        return len(self.v) - 1

    def face(self, idx, uvs, island, mat=0):
        self.f.append(list(idx))
        self.uv.append([tuple(u) for u in uvs])
        self.isl.append(island)
        self.mi.append(mat)

    def extend(self, other, island_prefix=''):
        o = len(self.v)
        self.v += other.v
        self.w += other.w
        for f, uv, isl, mi in zip(other.f, other.uv, other.isl, other.mi):
            self.face([i + o for i in f], uv, island_prefix + isl, mi)


def smoothstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def mix_weights(*pairs):
    """pairs: (Gewichtsdict oder Knochenname, Faktor)."""
    out = {}
    for w, k in pairs:
        if k <= 0:
            continue
        if isinstance(w, str):
            w = {w: 1.0}
        for b, x in w.items():
            out[b] = out.get(b, 0.0) + x * k
    return out


def chain(x, stops):
    """Gewichte entlang eines Parameters. stops = [(x_mitte, halbe_breite, knochen_davor, knochen_danach), ...]."""
    w = {stops[0][2]: 1.0}
    for xm, hw, a, b in stops:
        t = smoothstep(xm - hw, xm + hw, x)
        if t <= 0:
            continue
        moved = w.pop(a, 0.0)
        if moved:
            w[a] = moved * (1 - t)
            w[b] = w.get(b, 0.0) + moved * t
    return {k: v for k, v in w.items() if v > 1e-4}


def superellipse(a, b, n, ang):
    """Punkt auf Superellipse (Halbachsen a, b; Exponent n) beim Winkel ang."""
    c, s = math.cos(ang), math.sin(ang)
    return (a * math.copysign(abs(c) ** (2.0 / n), c), b * math.copysign(abs(s) ** (2.0 / n), s))


def ring(center, axis, ref, rx, ry, count, n=2.2, ry_back=None, phase=0.0):
    """Ring quer zu `axis`. ref = Richtung, die bei Winkel 90 Grad liegt (meist 'vorn').
    rx = Halbbreite quer, ry = Halbtiefe Richtung ref, ry_back = Halbtiefe gegen ref."""
    axis = Vector(axis).normalized()
    front = Vector(ref) - axis * Vector(ref).dot(axis)
    front.normalize()
    side = front.cross(axis).normalized()
    out = []
    for i in range(count):
        ang = phase + i * math.tau / count
        x, y = superellipse(rx, ry, n, ang)
        if y < 0 and ry_back is not None:
            y *= ry_back / ry
        out.append(Vector(center) + side * x + front * y)
    return out


def loft(B, rings, weights, island, cap_start=False, cap_end=False, flip=False, seam=0, mat=0, v0=0.0):
    """rings: Liste gleich langer Punktlisten. weights: Liste (je Ring) von Dicts oder fn(ringindex, punkt).
    UV: u = Umfang in Metern, v = Laenge in Metern."""
    n = len(rings[0])
    ids = []
    for k, r in enumerate(rings):
        ids.append([B.vert(p, weights(k, p) if callable(weights) else weights[k]) for p in r])
    # Umfang gemittelt, damit die Insel rechteckig bleibt
    circ = [0.0] * (n + 1)
    for i in range(n):
        a, b = (seam + i) % n, (seam + i + 1) % n
        circ[i + 1] = circ[i] + sum((r[b] - r[a]).length for r in rings) / len(rings)
    vlen = [v0]
    for k in range(1, len(rings)):
        vlen.append(vlen[-1] + sum((rings[k][i] - rings[k - 1][i]).length for i in range(n)) / n)
    for k in range(len(rings) - 1):
        for i in range(n):
            a, b = (seam + i) % n, (seam + i + 1) % n
            q = [ids[k][a], ids[k][b], ids[k + 1][b], ids[k + 1][a]]
            uv = [(circ[i], vlen[k]), (circ[i + 1], vlen[k]), (circ[i + 1], vlen[k + 1]), (circ[i], vlen[k + 1])]
            if flip:
                q, uv = q[::-1], uv[::-1]
            B.face(q, uv, island, mat)
    for end, do in ((0, cap_start), (len(rings) - 1, cap_end)):
        if not do:
            continue
        c = sum(rings[end], Vector()) / n
        w = weights(end, c) if callable(weights) else weights[end]
        ci = B.vert(c, w)
        side = V(1, 0, 0)
        up = V(0, 1, 0)
        nrm = (rings[end][1] - c).cross(rings[end][0] - c).normalized()
        side = nrm.orthogonal().normalized()
        up = nrm.cross(side)
        for i in range(n):
            a, b = ids[end][i], ids[end][(i + 1) % n]
            tri = [b, a, ci] if end == 0 else [a, b, ci]
            if flip:
                tri = tri[::-1]
            uv = [((B.v[j] - c).dot(side), (B.v[j] - c).dot(up)) for j in tri]
            B.face(tri, uv, island + ('_c0' if end == 0 else '_c1'), mat)
    return ids


def make_object(name, B, mats, arm=None, smooth=True, uv=True):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in B.v], [], B.f)
    me.update()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    for m in (mats if isinstance(mats, (list, tuple)) else [mats]):
        me.materials.append(m)
    me.polygons.foreach_set('material_index', B.mi)
    if uv:
        lay = me.uv_layers.new(name='UVMap')
        flat = []
        for face_uv in B.uv:
            for u in face_uv:
                flat += [u[0], u[1]]
        lay.data.foreach_set('uv', flat)
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    if arm is not None:
        skin(obj, B.w, arm)
    return obj


def skin(obj, weights, arm):
    groups = {}
    for i, w in enumerate(weights):
        top = sorted(w.items(), key=lambda kv: -kv[1])[:4]
        s = sum(v for _, v in top) or 1.0
        for b, v in top:
            if b not in groups:
                assert b in BONES, b
                groups[b] = obj.vertex_groups.get(b) or obj.vertex_groups.new(name=b)
            groups[b].add([i], v / s, 'REPLACE')
    mod = obj.modifiers.new('rig', 'ARMATURE')
    mod.object = arm
    obj.parent = arm


def simple_mat(name, color, rough=0.8, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (color[0], color[1], color[2], 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    m.diffuse_color = (color[0], color[1], color[2], 1)
    return m


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    objs[0].data.name = name
    return objs[0]
