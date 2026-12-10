"""Lädt Poly-Haven-Modelle als Vorlagen (dezimiert, Atlas-UV, Lightmap-UV) und setzt Instanzen in die Welt."""
import json
import math
import os

import bpy
from mathutils import Matrix, Vector

from common import RAW, TEX
from props_config import PROPS

V = Vector
MODELS = os.path.join(RAW, 'models')


class Template:
    def __init__(self):
        self.tris = []     # (mat, [p0,p1,p2], [n0,n1,n2], [uv0...], [uv1...]) in three-Koordinaten
        self.lo = V((0, 0, 0))
        self.hi = V((0, 0, 0))


class PropLibrary:
    def __init__(self):
        self.slots = json.load(open(os.path.join(TEX, 'slots.json')))
        self.cache = {}

    def get(self, model, part=None):
        key = (model, part)
        if key not in self.cache:
            self.cache[key] = self._load(model, part)
        return self.cache[key]

    def _load(self, model, part):
        cfg = PROPS[model]
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(MODELS, model, model + '.gltf'))
        new = [o for o in bpy.data.objects if o not in before]
        meshes = [o for o in new if o.type == 'MESH']
        bpy.context.view_layer.update()
        keep = []
        for o in meshes:
            n = o.name.split('.0')[0]
            if cfg['only'] and not any(s in n for s in cfg['only']):
                continue
            if any(s in n for s in cfg['drop']):
                continue
            if part and part not in n:
                continue
            keep.append(o)
        assert keep, (model, part, [o.name for o in meshes])
        total = sum(len(o.data.loop_triangles) or (o.data.calc_loop_triangles() or len(o.data.loop_triangles))
                    for o in keep)
        target = cfg['tris'] * (0.35 if part else 1.0)
        ratio = min(1.0, target / max(total, 1))
        scale = cfg['scale']
        raw = []   # (matname, pts(world, blender), normals, uvs)
        for o in keep:
            mod = None
            if ratio < 0.93 and len(o.data.loop_triangles) > 60:
                mod = o.modifiers.new('dec', 'DECIMATE')
                mod.ratio = ratio
                mod.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get()
            ev = o.evaluated_get(dg)
            me = ev.to_mesh()
            me.calc_loop_triangles()
            M = o.matrix_world
            N = M.to_3x3().inverted().transposed()
            uvl = me.uv_layers.active
            cn = me.corner_normals
            for t in me.loop_triangles:
                mat = me.materials[t.material_index] if me.materials else None
                mname = mat.name.split('.0')[0] if mat else ''
                pts = [(M @ me.vertices[v].co) * scale for v in t.vertices]
                nrm = [(N @ cn[li].vector).normalized() for li in t.loops]
                uvs = [uvl.uv[li].vector.copy() if uvl else Vector((0, 0)) for li in t.loops]
                raw.append((mname, pts, nrm, uvs))
            ev.to_mesh_clear()
        for o in new:
            bpy.data.objects.remove(o, do_unlink=True)

        def rule(mname):
            for k, v in cfg['mats'].items():
                if k in mname:
                    return True, v
            return False, None

        kept = []
        for mname, pts, nrm, uvs in raw:
            hit, val = rule(mname)
            if hit and val is None:
                continue
            area = (pts[1] - pts[0]).cross(pts[2] - pts[0]).length * 0.5
            if area < 1e-9:
                continue
            kept.append((mname, pts, nrm, uvs, val if hit else None, area))

        # Lightmap-UV: verschweißtes Netz, Smart-Projektion
        verts, index, faces, good = [], {}, [], []
        for item in kept:
            pts = item[1]
            f = []
            for p in pts:
                k = (round(p.x, 5), round(p.y, 5), round(p.z, 5))
                if k not in index:
                    index[k] = len(verts)
                    verts.append(p)
                f.append(index[k])
            if len(set(f)) < 3:   # beim Verschweißen entartet (sonst Endlosschleife im Edit-Modus)
                continue
            faces.append(f)
            good.append(item)
        kept = good
        me = bpy.data.meshes.new('lmtmp')
        me.from_pydata(verts, [], faces)
        ob = bpy.data.objects.new('lmtmp', me)
        bpy.context.collection.objects.link(ob)
        me.uv_layers.new(name='lm')
        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        # Bei vielen Inseln frisst der Rand sonst die ganze Fläche: Rand verkleinern, bis genug übrig bleibt
        for margin in (0.012, 0.005, 0.002, 0.0008, 0.0):
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.smart_project(angle_limit=math.radians(72), island_margin=margin, margin_method='FRACTION')
            bpy.ops.object.mode_set(mode='OBJECT')
            uv = me.uv_layers['lm'].uv
            lm = []
            area_uv = 0.0
            for poly in me.polygons:
                q = [uv[li].vector.copy() for li in poly.loop_indices]
                lm.append(q)
                a, b = q[1] - q[0], q[2] - q[0]
                area_uv += abs(a.x * b.y - a.y * b.x) * 0.5
            if area_uv > 0.3:
                break
        assert len(lm) == len(kept), (model, len(lm), len(kept))
        area3 = sum(k[5] for k in kept)
        s = math.sqrt(area3 / max(area_uv, 1e-9))
        assert s < 60, (model, 'Lightmap-UV entartet', area3, area_uv, margin)
        bpy.data.objects.remove(ob, do_unlink=True)
        bpy.data.meshes.remove(me)

        T = Template()
        lo = V((1e9, 1e9, 1e9))
        hi = -lo

        def conv(p):
            return V((p.x, p.z, -p.y))

        for (mname, pts, nrm, uvs, override, area), q in zip(kept, lm):
            p3 = [conv(p) for p in pts]
            for p in p3:
                for k in range(3):
                    lo[k] = min(lo[k], p[k])
                    hi[k] = max(hi[k], p[k])
            if override:
                mat = override
                nn = (p3[1] - p3[0]).cross(p3[2] - p3[0])
                ax = max(range(3), key=lambda k: abs(nn[k]))
                a, b = [(2, 1), (0, 2), (0, 1)][ax]
                uv0 = [(p[a], p[b]) for p in p3]
            else:
                slot = self.slots[model].get(mname)
                if slot is None:
                    slot = next(iter(self.slots[model].values()))
                mat = f"atlas{slot['atlas']}"
                U0, V0, Sw, Sh = slot['uv']
                us = [u.x for u in uvs]
                vs = [u.y for u in uvs]
                du = dv = 0.0
                if min(us) < -0.002 or max(us) > 1.002:
                    du = math.floor(sum(us) / 3)
                if min(vs) < -0.002 or max(vs) > 1.002:
                    dv = math.floor(sum(vs) / 3)
                uv0 = [(U0 + min(max(u.x - du, 0), 1) * Sw, V0 + min(max(u.y - dv, 0), 1) * Sh) for u in uvs]
            T.tris.append((mat, p3, [conv(n).normalized() for n in nrm], uv0, [(u.x * s, u.y * s) for u in q]))
        # Mitte x/z auf 0, Unterkante y auf 0
        off = V(((lo.x + hi.x) / 2, lo.y, (lo.z + hi.z) / 2))
        T.tris = [(m, [p - off for p in ps], n, a, b) for m, ps, n, a, b in T.tris]
        T.lo, T.hi = lo - off, hi - off
        T.lm_size = s
        print(f'  Vorlage {model} {part or ""}: {len(T.tris)} Dreiecke, '
              f'{T.hi.x - T.lo.x:.2f} x {T.hi.y - T.lo.y:.2f} x {T.hi.z - T.lo.z:.2f}, lm {s:.2f} m / {area_uv:.2f}')
        return T


def transform_for(T, pos, yaw=0.0, scale=1.0, tilt=0.0, roll=0.0, anchor='bottom'):
    """Matrix: erst Neigung um den Fußpunkt, dann Gier, dann Verschiebung. Gibt auch die Welt-AABB zurück."""
    s = Vector(scale) if isinstance(scale, (tuple, list)) else Vector((scale, scale, scale))
    S = Matrix.Diagonal(s)
    R = Matrix.Rotation(yaw, 3, 'Y') @ Matrix.Rotation(tilt, 3, 'X') @ Matrix.Rotation(roll, 3, 'Z')
    base = Vector((0, 0, 0))
    if anchor == 'top':
        base.y = -T.hi.y * s.y
    corners = [R @ (S @ Vector((x, y, z))) for x in (T.lo.x, T.hi.x) for y in (T.lo.y, T.hi.y)
               for z in (T.lo.z, T.hi.z)]
    p = Vector(pos) + base
    if tilt or roll:   # gekippte Dinge wieder aufsetzen
        p.y -= min(c.y for c in corners)
    return R, S, p


def instance(B, T, room, pos, yaw=0.0, scale=1.0, tilt=0.0, roll=0.0, anchor='bottom', kind='vis', dens=0.6,
             borrow=None, matmap=None):
    """Setzt eine Instanz. borrow=(chart, uv1) leiht Lightmap statt eigener Chart."""
    R, S, p = transform_for(T, pos, yaw, scale, tilt, roll, anchor)
    Nm = R @ S.inverted()
    s = S[0][0] if S[0][0] == S[1][1] == S[2][2] else (abs(S[0][0] * S[1][1] * S[2][2])) ** (1 / 3)
    cid = B.uid(f'{room}:p')
    dens = dens * min(1.0, 4.5 / max(T.lm_size, 0.1)) ** 0.5   # große Abwicklungen etwas gröber
    flip = S[0][0] * S[1][1] * S[2][2] < 0
    for mat, pts, nrm, uv0, uv1 in T.tris:
        wp = [p + R @ (S @ q) for q in pts]
        wn = [(Nm @ n).normalized() for n in nrm]
        a, b = list(uv0), [(u * s, v * s) for u, v in uv1]
        if flip:
            wp, wn, a, b = wp[::-1], wn[::-1], a[::-1], b[::-1]
        m = matmap.get(mat, mat) if matmap else mat
        if borrow:
            B.face(room, m, wp, a, borrow[0], [borrow[1]] * 3, normals=wn, kind='borrow')
        else:
            B.chart(cid, room, dens)
            B.face(room, m, wp, a, cid, b, normals=wn, kind=kind)
    # Welt-Box (um die Gier gedreht) für Kollision
    lo = Vector((T.lo.x * S[0][0], T.lo.y * S[1][1], T.lo.z * S[2][2]))
    hi = Vector((T.hi.x * S[0][0], T.hi.y * S[1][1], T.hi.z * S[2][2]))
    c = (lo + hi) / 2
    if not (tilt or roll):
        center = p + Matrix.Rotation(yaw, 3, 'Y') @ c
        size = (abs(hi.x - lo.x), abs(hi.y - lo.y), abs(hi.z - lo.z))
        return center, size, yaw
    cs = [p + R @ Vector((x, y, z)) for x in (lo.x, hi.x) for y in (lo.y, hi.y) for z in (lo.z, hi.z)]
    mn = Vector((min(c.x for c in cs), min(c.y for c in cs), min(c.z for c in cs)))
    mx = Vector((max(c.x for c in cs), max(c.y for c in cs), max(c.z for c in cs)))
    return (mn + mx) / 2, tuple(mx - mn), 0.0
