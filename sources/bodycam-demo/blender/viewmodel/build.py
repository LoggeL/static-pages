# Stufe 1: Geometrie bauen, UVs packen, Rohdaten fuer die Texturen und AO backen.
# Aufruf: blender -b --factory-startup --python build.py -- <arbeitsordner> [--noao]
import sys
import os
import json
import math
import time

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy
import numpy as np
from mathutils import Vector, Matrix
from vm_lib import *
import build_rifle
import build_pistol
import build_arms

args = sys.argv[sys.argv.index('--') + 1:]
OUT = args[0]
NOAO = '--noao' in args
os.makedirs(OUT, exist_ok=True)

ATLAS_SIZE = {'rifle_a': 2048, 'rifle_b': 2048, 'pistol': 1024, 'arms': 2048, 'casing': 256}


def tag(objs, atlas, node):
    for o in objs:
        o['atlas'] = atlas
        o['node'] = node


def select_only(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.hide_set(False)
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]


def unwrap(objs):
    for o in objs:
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='UVMap')
    select_only(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.0,
                             correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:
        s = float(o.get('tex_scale', 1.0))
        if s != 1.0:
            uv = o.data.uv_layers.active.data
            for d in uv:
                d.uv = d.uv * s
    select_only(objs)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=0.0022, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')


def export_data(name, objs, edges, extra):
    P, N, UV, C, PT, OB = [], [], [], [], [], []
    names = []
    for k, o in enumerate(objs):
        me = o.data
        me.calc_loop_triangles()
        nt = len(me.loop_triangles)
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        mw = np.array(o.matrix_world, np.float32)
        co = co @ mw[:3, :3].T + mw[:3, 3]
        tv = np.empty(nt * 3, np.int32)
        me.loop_triangles.foreach_get('vertices', tv)
        tl = np.empty(nt * 3, np.int32)
        me.loop_triangles.foreach_get('loops', tl)
        tp = np.empty(nt, np.int32)
        me.loop_triangles.foreach_get('polygon_index', tp)
        nr = np.array([c.vector[:] for c in me.corner_normals], np.float32) @ mw[:3, :3].T
        uvl = np.empty(len(me.loops) * 2, np.float32)
        me.uv_layers.active.data.foreach_get('uv', uvl)
        uvl = uvl.reshape(-1, 2)
        P.append(co[tv].reshape(nt, 3, 3) / MM)
        N.append(nr[tl].reshape(nt, 3, 3))
        UV.append(uvl[tl].reshape(nt, 3, 2))
        mc = np.array([d.value for d in me.attributes['mclass'].data], np.float32)
        pt = np.array([d.value for d in me.attributes['pattern'].data], np.float32)
        C.append(np.rint(mc[tp]).astype(np.int16))
        PT.append(np.rint(pt[tp]).astype(np.int16))
        OB.append(np.full(nt, k, np.int16))
        names.append(o.name)
    E = np.array([[*(a / MM), *(b / MM), w] for a, b, w in edges], np.float32).reshape(-1, 7)
    np.savez(os.path.join(OUT, f'data_{name}.npz'), P=np.concatenate(P), N=np.concatenate(N),
             UV=np.concatenate(UV), C=np.concatenate(C), PT=np.concatenate(PT), OB=np.concatenate(OB), E=E)
    extra = dict(extra)
    extra['size'] = ATLAS_SIZE[name]
    extra['objects'] = names
    with open(os.path.join(OUT, f'meta_{name}.json'), 'w') as f:
        json.dump(extra, f)


def main():
    reset_scene()
    t0 = time.time()
    ra, rb, pg, cg, ag = Group('rifle_a'), Group('rifle_b'), Group('pistol'), Group('casing'), Group('arms')
    rifle = build_rifle.build(ra, rb)
    pistol = build_pistol.build(pg)
    casings = build_pistol.build_casings(cg)
    meshes, seams = build_arms.build(ag)

    for key, node in (('body_a', 'rifle_body'), ('body_b', 'rifle_body'), ('bolt', 'rifle_bolt'),
                      ('charging', 'rifle_charging'), ('mag', 'rifle_mag'), ('trigger', 'rifle_trigger'),
                      ('glass', 'rifle_glass')):
        for o in rifle[key]:
            o['node'] = node
    for g in (ra, rb, pg, cg, ag):
        for o in g.objects:
            o['atlas'] = g.name
    for key, node in (('body', 'pistol_body'), ('slide', 'pistol_slide'), ('mag', 'pistol_mag'),
                      ('trigger', 'pistol_trigger'), ('glass', 'pistol_glass')):
        for o in pistol[key]:
            o['node'] = node
    for k, objs in casings.items():
        for o in objs:
            o['node'] = k
    for o in meshes:
        o['node'] = 'arm_R'
    # die Linsenscheiben gehoeren zu keinem Atlas
    for o in rifle['glass'] + pistol['glass']:
        o['atlas'] = 'glass'
        o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))

    # sekundaere Flaechen kleiner belegen
    for o in ag.objects:
        if o.name.startswith(('sleeve', 'pocket', 'flap', 'loop')):
            o['tex_scale'] = 0.55
        elif o.name.startswith(('elbowpatch', 'forepatch', 'cuff')):
            o['tex_scale'] = 0.72
    for o in rb.objects:
        if o.name.startswith(('stock', 'wing', 'buttpad', 'buffer', 'tube', 'magcase', 'magbullet')):
            o['tex_scale'] = 0.55
    # beim Zielen dicht vor der Kamera: mehr Texel
    for o in ra.objects:
        if o.name.startswith(('ch_', 'opt_', 'key', 'qdlever', 'batt', 'buisR', 'hood', 'lipo', 'emitter', 'rear')):
            o['tex_scale'] = 1.5
        elif o.name.startswith(('hgrail', 'handguard', 'hgfront', 'cable', 'buisF')):
            o['tex_scale'] = 0.85

    print('geometry', round(time.time() - t0, 1))
    everything = [o for o in bpy.context.scene.collection.objects if o.type == 'MESH']
    for g in (ra, rb, pg, cg, ag):
        unwrap(g.objects)
        print('unwrapped', g.name, round(time.time() - t0, 1))

    export_data('rifle_a', ra.objects, ra.edges, {'markings': build_rifle.markings()})
    export_data('rifle_b', rb.objects, rb.edges, {'markings': build_rifle.markings()})
    export_data('pistol', pg.objects, pg.edges, {'markings': build_pistol.pmarkings()})
    export_data('casing', cg.objects, cg.edges, {})
    wr = build_arms.WRIST_R
    joints = {f: [list(p + wr) for p in build_arms.JOINTS[f]] for f in build_arms.FINGERS}
    export_data('arms', ag.objects, ag.edges,
                {'seams': seams, 'joints': joints, 'wrist': list(wr),
                 'radii': build_arms.RADII, 'dorsal': {f: list(build_arms.dorsal(f)) for f in build_arms.FINGERS}})

    if not NOAO:
        from render_util import setup
        setup(samples=48)
        sc = bpy.context.scene
        for name, g, dist in (('rifle_a', ra, 28), ('rifle_b', rb, 28), ('pistol', pg, 18), ('casing', cg, 5),
                              ('arms', ag, 22)):
            if name == 'casing':      # Huelsen liegen ineinander: AO bleibt weiss
                continue
            extra = rb.objects if name == 'rifle_a' else ra.objects if name == 'rifle_b' else []
            vis = set(o.name for o in g.objects) | set(o.name for o in extra)
            bake_visible(name, g.objects, vis, everything, dist)
            print('ao', name, round(time.time() - t0, 1))

    build_arms.build_rig()
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'stage1.blend'), compress=True)
    print('done', round(time.time() - t0, 1))


def bake_visible(name, objs, vis, everything, dist):
    sc = bpy.context.scene
    size = min(1024, ATLAS_SIZE[name])
    img = bpy.data.images.new(f'ao_{name}', size, size, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    mat = bpy.data.materials.new(f'bake_{name}')
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    ao = nt.nodes.new('ShaderNodeAmbientOcclusion')
    ao.samples = 16
    ao.inputs['Distance'].default_value = dist * MM
    tx = nt.nodes.new('ShaderNodeTexImage')
    tx.image = img
    nt.links.new(ao.outputs['AO'], em.inputs['Color'])
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    nt.nodes.active = tx
    saved = {}
    for o in objs:
        saved[o.name] = list(o.data.materials)
        o.data.materials.clear()
        o.data.materials.append(mat)
    for o in everything:
        o.hide_render = o.name not in vis
    select_only(objs)
    bpy.ops.object.bake(type='EMIT', use_clear=True, margin=8, margin_type='EXTEND')
    img.filepath_raw = os.path.join(OUT, f'ao_{name}.png')
    img.file_format = 'PNG'
    img.save()
    for o in objs:
        o.data.materials.clear()
        for m in saved[o.name]:
            o.data.materials.append(m)
    for o in everything:
        o.hide_render = False


main()
