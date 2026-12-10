"""Exportiert level.glb + level.json.

blender --background work/level/level.blend --python export.py
"""
import json
import math
import os
import sys

import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True    # Blenders Python soll kein __pycache__ ins Repo legen
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
from common import OUT, WORK

V = Vector
meta = json.load(open(os.path.join(WORK, 'meta.json')))
lm = json.load(open(os.path.join(WORK, 'lm.json'))) if os.path.exists(os.path.join(WORK, 'lm.json')) else {}
scene = bpy.context.scene


def to_bl(p):
    return V((p[0], -p[2], p[1]))


def select_only(obs, active=None):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    for o in obs:
        o.hide_set(False)
        o.hide_viewport = False
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or obs[0]


# ------------------------------------------------------------------ zusammenführen
# Große Flächen je Raum und Material; Kleinteile je Material nur nach Lightmap-Atlas (hält die Draw Calls klein)
STRUCT = ('floor_', 'wall_', 'tile_white', 'wainscot', 'brick_', 'corrugated', 'trim')
SMALL = 3000
size = {}
for ob in scene.collection.objects:
    if ob.get('kind') in ('vis', 'borrow', 'decal'):
        k = (ob['kind'] == 'decal', ob['room'], ob['mat'])
        size[k] = size.get(k, 0) + sum(len(p.vertices) - 2 for p in ob.data.polygons)
groups = {}
for ob in list(scene.collection.objects):
    kind = ob.get('kind')
    if kind == 'proxy':
        bpy.data.objects.remove(ob, do_unlink=True)
        continue
    if kind in ('vis', 'borrow', 'decal'):
        mat, room, atlas = ob['mat'], ob['room'], int(ob['atlas'])
        dec = kind == 'decal'
        if mat.startswith('bulb@'):
            name = f'vis_bulb_a{atlas}'
        else:
            total = size[(False, room, mat)] if (False, room, mat) in size and not dec else size.get((dec, room, mat), 0)
            own = not dec and (mat.startswith(STRUCT) or total >= SMALL)
            name = ('decal_' if dec else 'vis_') + (f'{room}_{mat}' if own else f'a{atlas}_{mat}')
        groups.setdefault(name, []).append(ob)

bulb_node = {}
for name, obs in sorted(groups.items()):
    atlas = obs[0]['atlas']
    if name.startswith('vis_bulb_'):
        for o in obs:
            bulb_node['vis_bulb_' + o['mat'].split('@')[1]] = name
    # vis zuerst, damit die Reihenfolge stabil ist
    obs.sort(key=lambda o: o['kind'] != 'vis')
    first = obs[0]
    if len(obs) > 1:
        select_only(obs, first)
        bpy.ops.object.join()
    first.name = name
    first.data.name = name
    for k in list(first.keys()):
        del first[k]
    first['lm'] = int(atlas)
    first.hide_render = False
    first.hide_set(False)
    if name.startswith('vis_bulb_'):
        m = first.data.materials[0].copy()
        m.name = name[4:]
        first.data.materials.clear()
        first.data.materials.append(m)
        for p in first.data.polygons:
            p.material_index = 0

for ob in scene.collection.objects:
    ob.hide_render = False
    ob.hide_set(False)
    if ob.get('kind') == 'glass':
        for k in list(ob.keys()):
            del ob[k]
    elif ob.get('kind') == 'door':
        del ob['kind']
    # Chart-Reste: nur die beiden UV-Sätze behalten
    if ob.type == 'MESH':
        me = ob.data
        if me.validate(clean_customdata=False):
            print('REPARIERT', ob.name)
        if not (ob.name.startswith('vis_') or ob.name.startswith('decal_')) and 'lm' in me.uv_layers:
            me.uv_layers.remove(me.uv_layers['lm'])
        if 'uv0' in me.uv_layers:
            me.uv_layers.active = me.uv_layers['uv0']
            me.uv_layers['uv0'].active_render = True


# ------------------------------------------------------------------ Kollision
def box_object(name, center, size, yaw):
    cx, cy, cz = center
    hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
    R = Matrix.Rotation(yaw, 3, 'Y')
    c = V(center)
    P = [c + R @ V((sx * hx, sy * hy, sz * hz)) for sx in (-1, 1) for sy in (-1, 1) for sz in (-1, 1)]
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new(name)
    me.from_pydata([to_bl(p) for p in P], [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


for i, (surf, c, s, yaw) in enumerate(meta['col']):
    box_object(f'col_{surf}_{i:04d}', c, s, yaw)
for gid, (c, s) in meta['col_glass'].items():
    box_object(f'col_glass_{gid}', c, s, 0.0)

# ------------------------------------------------------------------ Export
for m in bpy.data.materials:
    if m.users == 0:
        bpy.data.materials.remove(m)
bpy.ops.object.select_all(action='DESELECT')
path = os.path.join(OUT, 'level.glb')
bpy.ops.export_scene.gltf(
    filepath=path, export_format='GLB', export_extras=True, export_yup=True, export_apply=False,
    export_cameras=False, export_lights=False, export_animations=False, export_skins=False,
    export_morph=False, export_tangents=False, export_materials='EXPORT',
    export_image_format='AUTO', export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6, export_draco_position_quantization=16,
    export_draco_normal_quantization=10, export_draco_texcoord_quantization=16,
    export_draco_generic_quantization=14)

# ------------------------------------------------------------------ level.json
lamps = [dict(pos=[round(v, 3) for v in l['pos']], color=l['color'], intensity=round(l['power'] / (4 * math.pi), 3),
              day=l['day'], night=l['night'], node=bulb_node.get(l['node'])) for l in meta['lamps']]


def rnd(x):
    if isinstance(x, float):
        return round(x, 3)
    if isinstance(x, list):
        return [rnd(v) for v in x]
    if isinstance(x, dict):
        return {k: rnd(v) for k, v in x.items()}
    return x


sun = {}
for mood, s in meta['sun'].items():
    d = V(s['dir']).normalized()
    sun[mood] = dict(dir=[round(v, 4) for v in d], color=s['color'], intensity=s['intensity'])
level = dict(
    lightmaps={mood: [lm.get(f'{mood}_{i}', dict(file=f'lm_{mood}_{i}.webp', scale=1.0))
                      for i in range(L.N_ATLAS)] for mood in ('day', 'night')},
    sky=dict(day='sky_day.webp', night='sky_night.webp'),
    sun=sun,
    spawnPlayer=L.SPAWN_PLAYER,
    spawnEnemies=meta['spawns'],
    cover=rnd(meta['cover']),
    patrols=rnd(meta['patrols']),
    probes=rnd(meta['probes']),
    lamps=lamps,
    rooms=rnd(meta['rooms']),
    bounds=L.BOUNDS,
)
json.dump(level, open(os.path.join(OUT, 'level.json'), 'w'), indent=1)

tris = 0
draws = 0
for ob in scene.collection.objects:
    if ob.type == 'MESH' and not ob.name.startswith('col_'):
        ob.data.calc_loop_triangles()
        tris += len(ob.data.loop_triangles)
        draws += max(1, len({p.material_index for p in ob.data.polygons}))
print(f'EXPORT {os.path.getsize(path) / 1e6:.2f} MB, {tris} Dreiecke sichtbar, {draws} Draw Calls, '
      f'{len(meta["col"])} Kollisionsboxen')
