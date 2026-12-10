# Gemeinsame Geometrie-Helfer fuer die Viewmodel-Waffen und -Arme.
# Einheiten: Eingaben in Millimetern, Blender-Szene in Metern.
# Blender-Achsen: +Y = Muendungsrichtung, +Z = oben, +X = rechts  (glTF: -Z vorn, +Y oben).
import math
import bpy
import bmesh
from mathutils import Vector, Matrix, noise

MM = 0.001

# Materialklassen (werden pro Flaeche gespeichert, die Texturen entstehen daraus)
ANODIZED = 0    # eloxiertes Aluminium (Gehaeuse)
PARKER = 1      # parkerisierter Stahl (Lauf, Pins, Kleinteile)
POLYMER = 2     # Kunststoff (Griff, Schaft, Magazin)
RUBBER = 3      # Gummi (Schaftkappe, Tasten, TPR)
BOLT = 4        # blanker/nitrierter Stahl (Verschluss)
BRASS = 5       # Messing
STEEL_DK = 6    # dunkler nitrierter Stahl (Pistolenschlitten)
GLOVE_KNIT = 7  # Handschuh Stretchgewebe
GLOVE_LEATHER = 8
GLOVE_TPR = 9
VELCRO = 10
JACKET = 11     # Jackengewebe (Ripstop)
JACKET_CUFF = 12
REFLECTOR = 13  # Reflektor der Lampe
COPPER = 14     # Geschoss
INNER = 15      # Innenflaechen (Laufbohrung, Schacht) tief dunkel
PAINT_WHITE = 16

# Muster-Codes (Oberflaechenstruktur)
PAT_NONE = 0
PAT_STIPPLE = 1      # Griffpunkte
PAT_MOLD = 2         # feine Spritzgussstruktur
PAT_KNURL = 3        # Raendelung
PAT_CHECKER = 4      # Fischhaut (Tasten)
PAT_GRIP_RIFLE = 5   # Griff: Punktfelder je nach Lage (in textures.py)
PAT_GRIP_PISTOL = 6


class Group:
    """Sammelt Objekte eines Texturatlas samt scharfer Kanten fuer die Abriebmaske."""

    def __init__(self, name):
        self.name = name
        self.objects = []
        self.edges = []  # (p0, p1, wear)

    def add(self, obj):
        self.objects.append(obj)
        return obj


def new_object(name, verts, faces, coll=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def recalc_normals(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def obj_from_mm(name, verts_mm, faces):
    ob = new_object(name, [Vector(v) * MM for v in verts_mm], faces)
    recalc_normals(ob)
    return ob


def prism(name, pts, axis, lo, hi):
    """2D-Polygon entlang einer Achse extrudieren. axis X: pts=(y,z); Y: (x,z); Z: (x,y)."""
    n = len(pts)

    def p3(a, b, t):
        if axis == 'X':
            return (t, a, b)
        if axis == 'Y':
            return (a, t, b)
        return (a, b, t)

    verts = [p3(a, b, lo) for a, b in pts] + [p3(a, b, hi) for a, b in pts]
    faces = [list(range(n)), list(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append([i, j, j + n, i + n])
    return obj_from_mm(name, verts, faces)


def box(name, x0, x1, y0, y1, z0, z1):
    return prism(name, [(y0, z0), (y1, z0), (y1, z1), (y0, z1)], 'X', x0, x1)


def rounded_rect(w, h, r, n=5, cx=0.0, cy=0.0):
    """Punkte eines abgerundeten Rechtecks (gegen den Uhrzeigersinn)."""
    r = min(r, w / 2 - 1e-4, h / 2 - 1e-4)
    pts = []
    for qx, qy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
        ox = cx + qx * (w / 2 - r)
        oy = cy + qy * (h / 2 - r)
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((ox + r * math.cos(a), oy + r * math.sin(a)))
    return pts


def circle(r, n=32, cx=0.0, cy=0.0, a0=0.0):
    return [(cx + r * math.cos(a0 + 2 * math.pi * i / n), cy + r * math.sin(a0 + 2 * math.pi * i / n))
            for i in range(n)]


def stadium(length, width, n=8, cx=0.0, cy=0.0, along='x'):
    """Langloch."""
    r = width / 2
    half = length / 2 - r
    pts = []
    for i in range(n + 1):
        a = math.radians(-90 + 180 * i / n)
        pts.append((half + r * math.cos(a), r * math.sin(a)))
    for i in range(n + 1):
        a = math.radians(90 + 180 * i / n)
        pts.append((-half + r * math.cos(a), r * math.sin(a)))
    if along == 'y':
        pts = [(-b, a) for a, b in pts]
    return [(a + cx, b + cy) for a, b in pts]


def lathe(name, profile, seg=32, axis='Y', center=(0, 0, 0), closed=False, cap=True):
    """Rotationskoerper. profile = [(t, r), ...] entlang der Achse; center = Achsenpunkt bei t=0 (mm)."""
    cx, cy, cz = center
    verts = []
    faces = []
    n = len(profile)

    def p3(t, r, a):
        c, s = math.cos(a), math.sin(a)
        if axis == 'Y':
            return (cx + r * c, cy + t, cz + r * s)
        if axis == 'X':
            return (cx + t, cy + r * c, cz + r * s)
        return (cx + r * c, cy + r * s, cz + t)

    rows = []
    for t, r in profile:
        if r <= 1e-6:
            rows.append([len(verts)])
            verts.append(p3(t, 0, 0))
        else:
            start = len(verts)
            for i in range(seg):
                verts.append(p3(t, r, 2 * math.pi * i / seg))
            rows.append(list(range(start, start + seg)))
    pairs = [(k, k + 1) for k in range(n - 1)]
    if closed:
        pairs.append((n - 1, 0))
    for k, l in pairs:
        a, b = rows[k], rows[l]
        if len(a) == 1 and len(b) == 1:
            continue
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1:
                faces.append([a[0], b[j], b[i]])
            elif len(b) == 1:
                faces.append([a[i], a[j], b[0]])
            else:
                faces.append([a[i], a[j], b[j], b[i]])
    if cap and not closed:
        if len(rows[0]) > 1:
            faces.append(list(reversed(rows[0])))
        if len(rows[-1]) > 1:
            faces.append(list(rows[-1]))
    return obj_from_mm(name, verts, faces)


def cyl(name, p0, p1, r, seg=24, r1=None):
    """Zylinder/Kegel zwischen zwei Punkten (mm)."""
    p0 = Vector(p0)
    p1 = Vector(p1)
    d = p1 - p0
    d.normalize()
    u = d.orthogonal().normalized()
    v = d.cross(u)
    r1 = r if r1 is None else r1
    verts = []
    for pt, rr in ((p0, r), (p1, r1)):
        for i in range(seg):
            a = 2 * math.pi * i / seg
            verts.append(pt + u * (rr * math.cos(a)) + v * (rr * math.sin(a)))
    faces = [list(range(seg)), list(range(seg, 2 * seg))]
    for i in range(seg):
        j = (i + 1) % seg
        faces.append([i, j, j + seg, i + seg])
    return obj_from_mm(name, verts, faces)


def loft(name, rings, caps=True):
    """rings: Liste gleich langer 3D-Punktlisten (mm)."""
    n = len(rings[0])
    verts = []
    for ring in rings:
        verts.extend(ring)
    faces = []
    for k in range(len(rings) - 1):
        for i in range(n):
            j = (i + 1) % n
            a = k * n
            faces.append([a + i, a + j, a + n + j, a + n + i])
    if caps:
        faces.append(list(range(n)))
        faces.append(list(range((len(rings) - 1) * n, len(rings) * n)))
    return obj_from_mm(name, verts, faces)


def sweep(name, path, section, up=(1, 0, 0), caps=True, scales=None):
    """section [(a,b)] entlang path (mm); a-Achse = up, b-Achse = tangente x up."""
    rings = []
    up = Vector(up).normalized()
    for k, p in enumerate(path):
        p = Vector(p)
        t = Vector(path[min(k + 1, len(path) - 1)]) - Vector(path[max(k - 1, 0)])
        t.normalize()
        a = (up - t * up.dot(t)).normalized()
        b = t.cross(a)
        s = 1.0 if scales is None else scales[k]
        rings.append([p + a * (u * s) + b * (v * s) for u, v in section])
    return loft(name, rings, caps)


def apply_mods(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    bpy.data.meshes.remove(old)
    return ob


def boolean(ob, cutters, op='DIFFERENCE', keep=False):
    if not isinstance(cutters, (list, tuple)):
        cutters = [cutters]
    for c in cutters:
        m = ob.modifiers.new('bool', 'BOOLEAN')
        m.operation = op
        m.object = c
        m.solver = 'EXACT'
        apply_mods(ob)
        if not keep:
            bpy.data.objects.remove(c, do_unlink=True)
    return ob


def transform(ob, loc=(0, 0, 0), rot=None, pivot=(0, 0, 0)):
    """Mesh-Daten verschieben/drehen (mm). rot = (achse, grad) oder Liste davon."""
    piv = Vector(pivot) * MM
    mat = Matrix.Identity(4)
    if rot:
        rots = rot if isinstance(rot, list) else [rot]
        for axis, deg in rots:
            mat = Matrix.Rotation(math.radians(deg), 4, axis) @ mat
    full = Matrix.Translation(Vector(loc) * MM + piv) @ mat @ Matrix.Translation(-piv)
    ob.data.transform(full)
    ob.data.update()
    return ob


def duplicate(ob, name=None):
    nb = ob.copy()
    nb.data = ob.data.copy()
    nb.name = name or ob.name + '_dup'
    bpy.context.scene.collection.objects.link(nb)
    return nb


def mirror_x(ob):
    ob.data.transform(Matrix.Scale(-1, 4, (1, 0, 0)))
    ob.data.flip_normals()
    return ob


def tri_count(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def collect_edges(ob, group, wear, min_angle=32):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.normal_update()
    lim = math.radians(min_angle)
    for e in bm.edges:
        if len(e.link_faces) != 2:
            continue
        if not e.is_convex:
            continue
        try:
            ang = e.calc_face_angle()
        except ValueError:
            continue
        if ang < lim:
            continue
        group.edges.append((e.verts[0].co.copy(), e.verts[1].co.copy(), wear))
    bm.free()


def face_attr(ob, name, value):
    me = ob.data
    at = me.attributes.get(name)
    if at is None:
        at = me.attributes.new(name, 'FLOAT', 'FACE')
    at = me.attributes[name]
    for i in range(len(at.data)):
        at.data[i].value = value


def finish(ob, group, mclass, wear=1.0, pattern=PAT_NONE, bevel=0.45, segs=2, sharp=38,
           weighted=True, edges=True, tex_scale=1.0):
    """Fase, gewichtete Normalen, Materialklasse; Objekt in die Atlasgruppe aufnehmen."""
    if edges and wear > 0:
        collect_edges(ob, group, wear)
    if bevel and bevel > 0:
        m = ob.modifiers.new('bevel', 'BEVEL')
        m.width = bevel * MM
        m.segments = segs
        m.limit_method = 'ANGLE'
        m.angle_limit = math.radians(32)
        m.use_clamp_overlap = True
        m.harden_normals = False
        apply_mods(ob)
    me = ob.data
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.set_sharp_from_angle(angle=math.radians(sharp))
    if weighted:
        m = ob.modifiers.new('wn', 'WEIGHTED_NORMAL')
        m.keep_sharp = True
        m.weight = 50
        m.mode = 'FACE_AREA_WITH_ANGLE'
        apply_mods(ob)
    face_attr(ob, 'mclass', float(mclass))
    face_attr(ob, 'pattern', float(pattern))
    ob['tex_scale'] = tex_scale
    group.add(ob)
    return ob


def join(objs, name):
    """Mehrere Meshobjekte zu einem verbinden (eigene Normalen bleiben erhalten)."""
    objs = [o for o in objs]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = name
    ob.data.name = name
    return ob


def set_origin(ob, origin_mm):
    """Objektursprung verschieben, Geometrie bleibt in der Welt an Ort und Stelle."""
    o = Vector(origin_mm) * MM
    delta = o - ob.location
    ob.data.transform(Matrix.Translation(-delta))
    ob.location = o
    ob.data.update()
    return ob


def empty(name, loc_mm=(0, 0, 0), parent=None, matrix=None, size=0.02):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = 'ARROWS'
    e.empty_display_size = size
    bpy.context.scene.collection.objects.link(e)
    if matrix is not None:
        e.matrix_world = matrix
    else:
        e.location = Vector(loc_mm) * MM
    if parent:
        parent_keep(e, parent)
    return e


def parent_keep(child, parent):
    bpy.context.view_layer.update()
    mw = child.matrix_world.copy()
    child.parent = parent
    child.matrix_parent_inverse = Matrix.Identity(4)
    child.matrix_basis = parent.matrix_world.inverted() @ mw
    bpy.context.view_layer.update()


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def fbm(p, octaves=4, scale=1.0):
    return noise.fractal(Vector(p) * scale, 1.0, 2.0, octaves)
