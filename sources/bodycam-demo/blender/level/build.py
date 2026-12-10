"""Baut die komplette Level-Szene: blender --background --factory-startup --python build.py

Ergebnis: work/level/level.blend und work/level/meta.json.
"""
import json
import math
import os
import random
import sys
import time

sys.dont_write_bytecode = True    # Blenders Python soll kein __pycache__ ins Repo legen
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Matrix, Vector

import arch
import furnish
import gameplay
import layout as L
import lmpack
import yard
from common import BLEND, TEX, WORK
from props import PropLibrary

t0 = time.time()
V = Vector


def to_bl(p):
    return (p[0], -p[2], p[1])


MATS = None
_matcache = {}


def image(fn, noncolor=False):
    img = bpy.data.images.load(os.path.join(TEX, fn), check_existing=True)
    if noncolor:
        img.colorspace_settings.name = 'Non-Color'
    return img


def material(name):
    if name in _matcache:
        return _matcache[name]
    base = name.split('@')[0]
    d = MATS[base]
    m = bpy.data.materials.new(base if '@' not in name else name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    uv = nt.nodes.new('ShaderNodeUVMap')
    uv.uv_map = 'uv0'

    def tex(fn, noncolor=False):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = image(fn, noncolor)
        nt.links.new(uv.outputs['UV'], n.inputs['Vector'])
        return n

    c = tex(d['col'])
    nt.links.new(c.outputs['Color'], bsdf.inputs['Base Color'])
    if d.get('alpha') == 'BLEND':
        nt.links.new(c.outputs['Alpha'], bsdf.inputs['Alpha'])
        m.surface_render_method = 'BLENDED'
    if d.get('nor'):
        n = tex(d['nor'], True)
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.uv_map = 'uv0'
        nt.links.new(n.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    if d.get('orm'):
        o = tex(d['orm'], True)
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(o.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
        nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    else:
        bsdf.inputs['Roughness'].default_value = d.get('rough', 0.8)
        bsdf.inputs['Metallic'].default_value = d.get('metal', 0.0)
    if d.get('emissive'):
        bsdf.inputs['Emission Color'].default_value = (*d['emissive'], 1.0)
        bsdf.inputs['Emission Strength'].default_value = 6.0
    m.use_backface_culling = not d.get('double_sided', False)
    _matcache[name] = m
    return m


def make_mesh(name, faces, mats_of_face=None, matnames=None):
    """faces: [(pts_three, uv0, uv1, normals)], mats_of_face: Materialindex je Fläche."""
    verts, index, polys, l_uv0, l_uv1, l_n, midx = [], {}, [], [], [], [], []
    for fi, (pts, uv0, uv1, nrm) in enumerate(faces):
        ids = []
        keep = []
        for k, p in enumerate(pts):
            key = (round(p[0], 4), round(p[1], 4), round(p[2], 4))
            if key not in index:
                index[key] = len(verts)
                verts.append(to_bl(p))
            i = index[key]
            if i not in ids:
                ids.append(i)
                keep.append(k)
        if len(ids) < 3:
            continue
        polys.append(ids)
        l_uv0.extend(uv0[k] for k in keep)
        l_uv1.extend(uv1[k] for k in keep)
        l_n.extend(to_bl(nrm[k]) for k in keep)
        midx.append(mats_of_face[fi] if mats_of_face else 0)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], polys)
    for ln, data in (('uv0', l_uv0), ('lm', l_uv1)):
        layer = me.uv_layers.new(name=ln)
        layer.uv.foreach_set('vector', [c for uv in data for c in uv])
    for p, mi in zip(me.polygons, midx):
        p.use_smooth = True
        p.material_index = mi
    for n in matnames:
        me.materials.append(material(n))
    me.normals_split_custom_set(l_n)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def bucket_faces(b):
    return [([b.v[i] for i in f], [b.uv0[i] for i in f], [b.uv1[i] for i in f], [b.n[i] for i in f]) for f in b.f]


def main():
    global MATS
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS = json.load(open(os.path.join(TEX, 'materials.json')))
    random.seed(1)
    lib = PropLibrary()
    lv = arch.Level()
    print('Architektur')
    arch.build_rooms(lv, MATS)
    arch.build_ceilings(lv, MATS)
    arch.build_openings(lv, MATS)
    arch.build_exterior(lv, MATS)
    arch.curtains_and_rods(lv, MATS)
    print('Ausstattung')
    f = furnish.furnish(lv, MATS, lib)
    print('Werkstatt')
    yard.workshop(f)
    print('Hof')
    yard.yard(f)
    print('Lightmap-UV')
    lmpack.pack(lv.B)

    print('Netze')
    meta = dict(objects={}, tris=0)
    for (kind, room, mat), b in sorted(lv.B.buckets.items()):
        name = 'proxy' if kind == 'proxy' else f'{kind}_{room}_{mat}'
        ob = make_mesh(name, bucket_faces(b), matnames=[mat])
        ob['kind'], ob['room'], ob['mat'] = kind, room, mat
        ob['atlas'] = lmpack.atlas_of(room)
        meta['tris'] += sum(len(fc) - 2 for fc in b.f)
    for d in lv.doors:
        D = d['builder']
        names = sorted({mat for (_, _, mat) in D.buckets})
        faces, mi = [], []
        for (_, _, mat), b in D.buckets.items():
            fs = bucket_faces(b)
            faces += fs
            mi += [names.index(mat)] * len(fs)
        ob = make_mesh(d['name'], faces, mi, names)
        ob.location = to_bl(d['pos'])
        ob.rotation_euler = (0, 0, d['yaw'])
        ob['kind'] = 'door'
        for k, v in d['extras'].items():
            ob[k] = v
    for gid, panes in lv.glass.items():
        faces = []
        for pts, uvs in panes:
            n = arch.newell([V(p) for p in pts])
            faces.append((pts, uvs, [(0, 0)] * 4, [n] * 4))
        ob = make_mesh(f'glass_{gid}', faces, matnames=['glass'])
        ob['kind'] = 'glass'

    meta.update(
        col=[(s, list(c), list(sz), yaw) for s, c, sz, yaw in lv.col],
        col_glass={k: [list(c), list(s)] for k, (c, s) in lv.col_glass.items()},
        lamps=lv.lamps,
        blockers=[[list(p) for p in q] for q in lv.blockers],
        cover=f.covers,
        spawns=gameplay.SPAWNS,
        patrols=gameplay.PATROLS,
        probes=gameplay.probes(),
        rooms=gameplay.rooms(),
        sun=gameplay.SUN,
        doors=[dict(name=d['name'], pos=list(d['pos']), yaw=d['yaw'], closed=d['closed'], **d['extras'])
               for d in lv.doors],
    )
    json.dump(meta, open(os.path.join(WORK, 'meta.json'), 'w'))
    bpy.ops.wm.save_as_mainfile(filepath=BLEND, compress=False)
    print(f'fertig: {meta["tris"]} Dreiecke, {len(lv.col)} Kollisionsboxen, {len(lv.doors)} Türen, '
          f'{len(lv.glass)} Glasgruppen, {len(f.covers)} Deckungen, {time.time() - t0:.0f} s')


main()
