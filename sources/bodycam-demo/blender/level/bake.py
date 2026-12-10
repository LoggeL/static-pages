"""Backt die Lightmaps in Cycles (Metal).

blender --background work/level/level.blend --python bake.py -- --mood day --samples 256 [--atlas 0,1]
Ergebnis: work/level/bake/<mood>_<atlas>.npy (float32, lineare Beleuchtung V, Zeile 0 = unten, -1 = unbedeckt).
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True    # Blenders Python soll kein __pycache__ ins Repo legen
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layout as L
from common import BAKE, LM_SIZE, RAW, TEX, WORK

V = Vector
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument('--mood', default='day')
ap.add_argument('--samples', type=int, default=128)
ap.add_argument('--atlas', default='0,1,2,3')
ap.add_argument('--tag', default='')
args = ap.parse_args(argv)
MOOD = args.mood

meta = json.load(open(os.path.join(WORK, 'meta.json')))
MATS = json.load(open(os.path.join(TEX, 'materials.json')))
scene = bpy.context.scene


def to_bl(p):
    return V((p[0], -p[2], p[1]))


# ------------------------------------------------------------------ Sichtbarkeit
targets = {i: [] for i in range(L.N_ATLAS)}
for ob in scene.collection.objects:
    kind = ob.get('kind')
    if kind in ('vis', 'proxy'):
        targets[ob['atlas']].append(ob)
    else:
        ob.hide_render = True
        ob.hide_set(True)

# geschlossene Türen als Lichtsperre
blk = bpy.data.materials.new('blocker')
blk.use_nodes = True
for q in meta['blockers']:
    me = bpy.data.meshes.new('blocker')
    me.from_pydata([to_bl(p) for p in q], [], [[0, 1, 2, 3]])
    me.materials.append(blk)
    ob = bpy.data.objects.new('blocker', me)
    scene.collection.objects.link(ob)

# ------------------------------------------------------------------ reine Diffus-Materialien
image_nodes = []
for m in bpy.data.materials:
    base = m.name.split('@')[0].split('.')[0]
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    dif = nt.nodes.new('ShaderNodeBsdfDiffuse')
    nt.links.new(dif.outputs['BSDF'], out.inputs['Surface'])
    d = MATS.get(base)
    if d and base not in ('bulb', 'bulb_cold'):
        uv = nt.nodes.new('ShaderNodeUVMap')
        uv.uv_map = 'uv0'
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = bpy.data.images.load(os.path.join(TEX, d['col']), check_existing=True)
        nt.links.new(uv.outputs['UV'], tex.inputs['Vector'])
        nt.links.new(tex.outputs['Color'], dif.inputs['Color'])
    else:
        dif.inputs['Color'].default_value = (0.6, 0.6, 0.6, 1) if m.name == 'blocker' else (0.4, 0.35, 0.3, 1)
    bk = nt.nodes.new('ShaderNodeTexImage')
    bk.name = 'bake_target'
    nt.nodes.active = bk
    bk.select = True
    image_nodes.append(bk)

for obs in targets.values():
    for ob in obs:
        uvs = ob.data.uv_layers
        uvs.active = uvs['lm']

# ------------------------------------------------------------------ Licht
sky = json.load(open(os.path.join(WORK, 'sky.json')))[MOOD]
world = bpy.data.worlds.new('w')
scene.world = world
world.use_nodes = True
nt = world.node_tree
bg = nt.nodes['Background']
env = nt.nodes.new('ShaderNodeTexEnvironment')
env.image = bpy.data.images.load(os.path.join(RAW, 'hdris', sky['hdri'], sky['hdri'] + '_2k.hdr'))
tint = nt.nodes.new('ShaderNodeMix')
tint.data_type = 'RGBA'
tint.blend_type = 'MULTIPLY'
tint.inputs['Factor'].default_value = 1.0
nt.links.new(env.outputs['Color'], tint.inputs['A'])
tint.inputs['B'].default_value = (*sky['tint'], 1.0)
nt.links.new(tint.outputs['Result'], bg.inputs['Color'])
bg.inputs['Strength'].default_value = sky['strength']


def light(kind, name, loc, color, energy, **kw):
    li = bpy.data.lights.new(name, kind)
    li.color = color
    li.energy = energy
    for k, v in kw.items():
        setattr(li, k, v)
    ob = bpy.data.objects.new(name, li)
    ob.location = loc
    scene.collection.objects.link(ob)
    return ob


sun = meta['sun'][MOOD]
so = light('SUN', 'sun', (0, 0, 20), sun['color'], sun['intensity'], angle=math.radians(14 if MOOD == 'day' else 2))
so.rotation_euler = to_bl(sun['dir']).normalized().to_track_quat('Z', 'Y').to_euler()

for lm in meta['lamps']:
    if lm[MOOD]:
        # am Tag brennen die Hauslampen mit, damit die Innenräume warm und lesbar bleiben
        scale = 1.35 if MOOD == 'day' and lm['room'] != 'workshop' else 1.0
        light('POINT', 'lamp_' + lm['name'], to_bl(lm['pos']), lm['color'], lm['power'] * scale,
              shadow_soft_size=lm['radius'])
# Lampenschirme lassen Licht durch (sonst bleibt der Raum um die Stehlampe schwarz)
for obs in targets.values():
    for ob in obs:
        if ob.get('mat') == 'lampshade':
            ob.visible_shadow = False


def portal(center, normal, w, h):
    li = bpy.data.lights.new('portal', 'AREA')
    li.shape = 'RECTANGLE'
    li.size, li.size_y = w, h
    li.cycles.is_portal = True
    ob = bpy.data.objects.new('portal', li)
    ob.location = to_bl(center)
    ob.rotation_euler = (-to_bl(normal)).to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(ob)


def fill(center, normal, w, h, watts, color=(1.0, 0.93, 0.82)):
    """Streulicht am Tag: weiches Flächenlicht in der Fensterlaibung (das Fensterlicht darf fast ausbrennen)."""
    o = light('AREA', 'fill', to_bl(center), color, watts, shape='RECTANGLE', size=w, size_y=h)
    o.rotation_euler = (-to_bl(normal)).to_track_quat('Z', 'Y').to_euler()


# Portale an Fenstern und offenen Außentüren (normal zeigt ins Rauminnere)
for op in L.OPENINGS:
    if op['kind'] not in ('window', 'gate') and op['id'] not in ('front', 'hall_back', 'kitchen_back', 'shop_side'):
        continue
    if not any(any(abs(f - c) < 0.02 for f in op['faces'] for c in
                   ((L.ROOMS[r]['rect'][2], L.ROOMS[r]['rect'][3]) if op['axis'] == 'x' else
                    (L.ROOMS[r]['rect'][0], L.ROOMS[r]['rect'][1]))) for r in op['rooms']):
        continue
    r = op['rooms'][0]
    x0, x1, z0, z1 = L.ROOMS[r]['rect']
    fa, fb = op['faces']
    mid = (fa + fb) / 2
    y = (op['y0'] + op['y1']) / 2
    if op['axis'] == 'x':
        n = (0, 0, 1) if mid < (z0 + z1) / 2 else (0, 0, -1)
        c = (op['c'], y, (fb if n[2] > 0 else fa) - n[2] * 0.2)
    else:
        n = (1, 0, 0) if mid < (x0 + x1) / 2 else (-1, 0, 0)
        c = ((fb if n[0] > 0 else fa) - n[0] * 0.2, y, op['c'])
    portal(c, n, op['w'], op['y1'] - op['y0'])
    area = op['w'] * (op['y1'] - op['y0'])
    at = tuple(V(c) + V(n) * 0.14)
    if MOOD == 'day':
        per = 7.0 if r == 'workshop' else 23.0 if op['kind'] == 'window' else 14.0
        fill(at, n, op['w'] * 0.85, (op['y1'] - op['y0']) * 0.85, per * area)
    else:   # ein Hauch Mondlicht, damit man in dunklen Räumen noch Umrisse liest
        fill(at, n, op['w'] * 0.85, (op['y1'] - op['y0']) * 0.85, 0.7 * area, (0.45, 0.6, 1.0))
portal((9.8, L.HW + 0.1, -7.75), (0, -1, 0), 1.8, 1.7)
if MOOD == 'day':
    # Licht von oben durch die Löcher in der Decke (Dachschaden) über Treppe, Flur und Schlafzimmer
    for x, z, watts in ((4.1, -8.5, 30.0), (0.07, -9.6, 12.0), (4.4, -2.85, 12.0)):
        fill((x, L.H - 0.04, z), (0, -1, 0), 0.8, 0.7, watts, (0.88, 0.92, 1.0))

# ------------------------------------------------------------------ Cycles
scene.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
prefs.compute_device_type = 'METAL'
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type != 'CPU'
cy = scene.cycles
cy.device = 'GPU'
cy.samples = args.samples
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.006 if args.samples >= 256 else 0.02
cy.adaptive_min_samples = min(64, args.samples // 4)
cy.use_denoising = False
cy.max_bounces = 7
cy.diffuse_bounces = 5
cy.glossy_bounces = 0
cy.transmission_bounces = 0
cy.sample_clamp_indirect = 6.0 if MOOD == 'day' else 2.0
cy.sample_clamp_direct = 0.0
cy.blur_glossy = 1.0
cy.caustics_reflective = False
cy.caustics_refractive = False
scene.render.use_persistent_data = False

bake = scene.render.bake
bake.use_pass_direct = True
bake.use_pass_indirect = True
bake.use_pass_color = False
bake.margin = 0
bake.use_clear = False
bake.target = 'IMAGE_TEXTURES'

for atlas in [int(a) for a in args.atlas.split(',')]:
    t0 = time.time()
    obs = targets[atlas]
    if not obs:
        continue
    img = bpy.data.images.new(f'lm{atlas}', LM_SIZE, LM_SIZE, alpha=True, float_buffer=True)
    px = np.full(LM_SIZE * LM_SIZE * 4, -1.0, np.float32)
    px[3::4] = 1.0
    img.pixels.foreach_set(px)
    for n in image_nodes:
        n.image = img
    bpy.ops.object.select_all(action='DESELECT')
    for ob in obs:
        ob.hide_set(False)
        ob.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=0, use_clear=False)
    img.pixels.foreach_get(px)
    arr = px.reshape(LM_SIZE, LM_SIZE, 4)[..., :3].copy()
    np.save(os.path.join(BAKE, f'{MOOD}_{atlas}{args.tag}.npy'), arr)
    cov = arr[..., 0] >= 0
    v = arr[cov]
    print(f'BAKE {MOOD} Atlas {atlas}: {time.time() - t0:.0f} s, bedeckt {cov.mean() * 100:.0f} %, '
          f'Median {np.median(v):.4f}, p99 {np.percentile(v, 99):.3f}', flush=True)
    bpy.data.images.remove(img)
