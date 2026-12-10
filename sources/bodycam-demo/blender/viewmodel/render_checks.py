# Pruefrenderings in Blender (Cycles): Huefte, Zielen, jede Handpose am Anker.
# Aufruf: blender -b --factory-startup <arbeit>/stage2.blend --python render_checks.py -- <arbeitsordner> <ausgabe> [ansicht ...]
import sys
import os
import json
import math

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy
from mathutils import Vector, Matrix
from vm_lib import MM
import pose_arms as pa
import render_util as ru

args = sys.argv[sys.argv.index('--') + 1:]
WORK, OUT = args[0], args[1]
VIEWS = args[2:]
os.makedirs(OUT, exist_ok=True)
DATA = json.load(open(os.path.join(WORK, 'poses.json')))
PRE = json.load(open(os.path.join(HERE, 'presets.json')))
C = Matrix.Rotation(math.radians(-90), 4, 'X')      # Blender -> glTF/three
CI = C.inverted()


def three_to_blender(M):
    return CI @ M @ C


def vec(v):          # three -> Blender (Meter)
    return Vector((v[0], -v[2], v[1]))


def root_matrix(cfg):
    p = cfg['pos']
    rx, ry, rz = [math.radians(a) for a in cfg.get('rot', (0, 0, 0))]
    M = (Matrix.Translation(Vector(p)) @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X') @
         Matrix.Rotation(rz, 4, 'Z'))
    return three_to_blender(M)


def anchor_world(name, root):
    H = Matrix(DATA['anchors_blender_mm'][name])
    H.translation = H.translation * MM
    W = root @ H
    W.translation = W.translation / MM
    return W


def show(weapon):
    for pref in ('rifle', 'pistol'):
        root = bpy.data.objects[pref + '_root']
        vis = pref == weapon
        for o in [root] + list(root.children_recursive):
            o.hide_render = not vis
    for n in ('casing_rifle', 'casing_pistol'):
        bpy.data.objects[n].hide_render = True


def pose(side, pose_name, H_mm, shoulder=None, pole=None):
    rig = bpy.data.objects['arms_rig']
    p = DATA['angles'][pose_name]['fingers']
    pa.apply_pose(rig, side, H_mm, p, shoulder=shoulder, pole=pole)


def reset():
    rig = bpy.data.objects['arms_rig']
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


def setup_hands(weapon, left=None, right=None, fp=None, hide=()):
    reset()
    show(weapon)
    root = bpy.data.objects[weapon + '_root']
    root.matrix_world = root_matrix(fp) if fp else Matrix.Identity(4)
    bpy.context.view_layer.update()
    for side, spec in (('R', right), ('L', left)):
        ob = bpy.data.objects['arm_' + side]
        ob.hide_render = spec is None
        if spec is None:
            continue
        anchor, pname = spec
        H = anchor_world(anchor, root.matrix_world)
        sh = vec(PRE['shoulder' + side]) / MM if fp else None
        pole = vec(PRE['pole' + side]) if fp else None
        pose(side, pname, H, sh, pole)
        if fp:
            print('reach', weapon, side, anchor, round((H.translation - sh).length, 1), 'mm (max 570)')


def lights(center, scale=1.0, key=1.0):
    for o in list(bpy.context.scene.collection.objects):
        if o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    c = Vector(center)
    ru.area('key', c + Vector((-0.5, 0.1, 0.7)) * scale, c, 9 * scale * scale * key, 0.5 * scale, (1.0, 0.93, 0.82))
    ru.area('rim', c + Vector((0.6, 0.5, 0.25)) * scale, c, 5 * scale * scale * key, 0.3 * scale, (0.8, 0.87, 1.0))
    ru.area('fill', c + Vector((0.2, -0.6, -0.1)) * scale, c, 1.6 * scale * scale * key, 0.6 * scale)


def want(name):
    return not VIEWS or any(name.startswith(v) for v in VIEWS)


def shot(name, pos, target, lens=70, res=(1000, 750), vfov=None, samples=32, exposure=0.0):
    ru.setup(res=res, samples=samples, world=(0.22, 0.20, 0.18), exposure=exposure)
    for o in list(bpy.context.scene.collection.objects):
        if o.type == 'CAMERA':
            bpy.data.objects.remove(o)
    ru.camera(pos, target, lens=lens, vfov=vfov, near=0.012)
    ru.render(os.path.join(OUT, name + '.png'))


def fp_shot(name, weapon, fpcfg, left, right, exposure=0.0):
    setup_hands(weapon, left, right, fp=fpcfg)
    lights((0.05, 0.45, -0.1), 1.2)
    shot(name, Vector((0, 0, 0)), Vector((0, 1, 0)), vfov=82, res=(1600, 900), samples=48, exposure=exposure)


RIFLE_R = ('rifle_hand_R', 'grip_trigger_R')
RIFLE_L = ('rifle_hand_L', 'grip_handguard_L')
PIST_R = ('pistol_hand_R', 'grip_pistol_R')
PIST_L = ('pistol_hand_L', 'grip_pistol_support_L')

if want('hip_rifle'):
    fp_shot('hip_rifle', 'rifle', PRE['rifle_hip'], RIFLE_L, RIFLE_R)
if want('ads_rifle'):
    fp_shot('ads_rifle', 'rifle', PRE['rifle_ads'], RIFLE_L, RIFLE_R)
if want('hip_pistol'):
    fp_shot('hip_pistol', 'pistol', PRE['pistol_hip'], PIST_L, PIST_R)
if want('ads_pistol'):
    fp_shot('ads_pistol', 'pistol', PRE['pistol_ads'], PIST_L, PIST_R)
if want('reload'):
    fp_shot('reload_rifle', 'rifle', PRE['rifle_reload'], ('rifle_mag_grab', 'grip_mag_L'), RIFLE_R)
    fp_shot('reload_pistol', 'pistol', PRE['pistol_reload'], ('pistol_mag_grab', 'grip_mag_L'), PIST_R)

# ---- Nahansichten der Griffe (Waffe im Ursprung)
CLOSE = [
    ('pose_trigger_R', 'rifle', None, RIFLE_R, (0.0, 0.01, -0.035), [(0.42, 0.12, 0.05), (-0.40, 0.10, 0.04),
                                                                    (0.05, -0.30, 0.30)]),
    ('pose_handguard_L', 'rifle', RIFLE_L, None, (0.0, 0.27, 0.045), [(-0.42, 0.10, 0.18), (0.32, 0.30, -0.14),
                                                                     (-0.10, -0.30, 0.30)]),
    ('pose_mag_L', 'rifle', ('rifle_mag_grab', 'grip_mag_L'), None, (0.0, 0.11, -0.085),
     [(-0.44, 0.12, 0.06), (0.36, 0.30, -0.02), (-0.15, 0.40, -0.10)]),
    ('pose_charge_L', 'rifle', ('rifle_charge_grab', 'grip_charge_L'), None, (-0.02, -0.04, 0.07),
     [(-0.30, -0.22, 0.30), (0.05, -0.35, 0.25), (-0.40, 0.05, 0.12)]),
    ('pose_boltcatch_L', 'rifle', ('rifle_boltcatch_grab', 'relaxed_L'), None, (-0.02, 0.08, 0.03),
     [(-0.38, 0.0, 0.18), (-0.20, 0.30, 0.15), (0.05, -0.30, 0.25)]),
    ('pose_pistol_R', 'pistol', None, PIST_R, (0.0, 0.02, -0.015), [(0.36, 0.08, 0.04), (-0.36, 0.08, 0.04),
                                                                   (0.04, -0.30, 0.20)]),
    ('pose_pistol_both', 'pistol', PIST_L, PIST_R, (0.0, 0.02, -0.015), [(-0.40, 0.14, 0.08), (0.34, 0.20, 0.02),
                                                                        (0.0, -0.32, 0.22)]),
    ('pose_pistolmag_L', 'pistol', ('pistol_mag_grab', 'grip_mag_L'), PIST_R, (0.0, 0.0, -0.08),
     [(-0.40, 0.10, -0.02), (-0.2, -0.3, 0.1), (0.35, 0.1, -0.05)]),
    ('pose_pistolcharge_L', 'pistol', ('pistol_charge_grab', 'grip_charge_L'), PIST_R, (0.0, 0.0, 0.03),
     [(-0.36, -0.08, 0.20), (0.02, -0.34, 0.20), (0.30, 0.15, 0.20)]),
]
for name, weapon, left, right, tgt, cams in CLOSE:
    if not want(name):
        continue
    setup_hands(weapon, left, right)
    lights(tgt, 0.9)
    for k, off in enumerate(cams):
        t = Vector(tgt)
        shot(f'{name}_{k}', t + Vector(off), t, lens=80, res=(800, 700), samples=24)
