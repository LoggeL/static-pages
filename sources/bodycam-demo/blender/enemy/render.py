"""Testrenderings der Posen aus work/enemy/<datei>.blend.

Aufruf: blender -b -noaudio work/enemy/enemy.blend --python render.py -- <ausgabe-praefix> [ansicht ...]
Ansichten: front back side face hands feet aim aimside crouch step handsup lying rifle
"""
import math
import os
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy
from mathutils import Vector, Matrix, Quaternion, Euler
from skel import J, BONES

args = sys.argv[sys.argv.index('--') + 1:]
OUT, VIEWS = args[0], args[1:] or ['front']
CONV = Matrix.Rotation(math.radians(-90), 4, 'X')


def b(x, y, z):
    """three.js -> Blender"""
    return Vector((x, -z, y))


sc = bpy.context.scene
arm = bpy.data.objects['enemy_rig']
rifle = bpy.data.objects['enemy_rifle']
pb = arm.pose.bones
bpy.context.view_layer.update()
REST = {n: arm.data.bones[n].matrix_local.copy() for n in BONES}


def update():
    bpy.context.view_layer.update()


def reset():
    for p in pb:
        p.matrix_basis = Matrix.Identity(4)
    rifle.matrix_world = Matrix.Translation(b(-0.8, 0.9, 0)) @ Matrix.Rotation(math.radians(75), 4, 'X')
    update()


def set_world(name, R, pos=None):
    update()
    M = R.to_4x4()
    M.translation = pos if pos is not None else pb[name].matrix.translation
    pb[name].matrix = M
    update()


def basis(X, Y, Z):
    return Matrix((X, Y, Z)).transposed()


def rot(name, x=0.0, y=0.0, z=0.0):
    """lokale Drehung auf die Ruhelage (wie in der three-Testseite)"""
    pb[name].rotation_mode = 'QUATERNION'
    pb[name].rotation_quaternion = Euler((x, y, z), 'ZYX').to_quaternion()
    update()


def ik(up, lo, end, target, pole, sign):
    update()
    S = pb[up].matrix.translation.copy()
    l1 = (J[lo][0] - J[up][0]).length
    l2 = (J[end][0] - J[lo][0]).length
    dv = target - S
    d = min(max(dv.length, abs(l1 - l2) + 1e-4), (l1 + l2) * 0.9999)
    dr = dv.normalized()
    o = pole - S
    o -= dr * o.dot(dr)
    o.normalize()
    ca = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)
    E = S + dr * (l1 * ca) + o * (l1 * math.sqrt(max(0.0, 1 - ca * ca)))
    T = S + dr * d
    u, f = (E - S).normalized(), (T - E).normalized()
    X = u.cross(f).normalized() * sign
    set_world(up, basis(X, u, X.cross(u)))
    set_world(lo, basis(X, f, X.cross(f)))


def set_hand(side, R, share=0.6):
    hn, fn = 'hand_' + side, 'forearm_' + side
    set_world(hn, R)
    q = pb[hn].matrix_basis.to_quaternion()
    # Verdrehung um die Handachse teilweise in den Unterarm
    qr = REST[hn].to_quaternion()
    rel = qr @ q @ qr.inverted()
    rest_f = REST[fn].to_quaternion()
    loc = rest_f.inverted() @ rel @ rest_f
    tw = Quaternion((loc.w, 0, loc.y, 0)).normalized()
    pb[fn].rotation_mode = 'QUATERNION'
    base = pb[fn].matrix_basis.to_quaternion()
    pb[fn].rotation_quaternion = base @ Quaternion().slerp(tw, share)
    update()
    set_world(hn, R)


def hips(dx, y, dz, rx=0.0, ry=0.0, rz=0.0):
    rest = REST['hips']
    R = Matrix.Rotation(rx, 3, 'X') @ Matrix.Rotation(ry, 3, 'Z') @ Matrix.Rotation(-rz, 3, 'Y')
    set_world('hips', R @ rest.to_3x3(), Vector((dx, -dz, y)))


def leg(side, ankle, yaw=0.0, pitch=0.0):
    s = 1 if side == 'L' else -1
    update()
    pole = pb['thigh_' + side].matrix.translation + b(s * 0.15 + math.sin(yaw), -0.3, math.cos(yaw))
    ik('thigh_' + side, 'shin_' + side, 'foot_' + side, ankle, pole, -1)
    R = Matrix.Rotation(yaw, 3, 'Z') @ Matrix.Rotation(pitch, 3, 'X')
    set_world('foot_' + side, R @ REST['foot_' + side].to_3x3())


def arm_to(side, wrist, R, pole):
    ik('upperarm_' + side, 'forearm_' + side, 'hand_' + side, wrist, pole, 1)
    if R is not None:
        set_hand(side, R)


def hold(pos, yaw, pitch, poleR, poleL):
    rifle.matrix_world = Matrix.Translation(pos) @ Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(-pitch, 4, 'X')
    update()
    for s, pole in (('R', poleR), ('L', poleL)):
        a = bpy.data.objects['enemy_rifle_hand_' + s]
        M = rifle.matrix_world @ a.matrix_basis @ CONV.inverted()
        arm_to(s, M.translation.copy(), M.to_3x3(), pole)
        err = (pb['hand_' + s].matrix.translation - M.translation).length
        print('GRIFF', s, 'Abweichung %.4f m' % err)


def pose(name):
    reset()
    if name in ('aim', 'aimside'):
        hips(0, 0.93, 0, 0.06, -0.35)
        rot('spine', 0.08, 0.08)
        rot('chest', 0.1, 0.1)
        rot('neck', 0.02, 0.1, -0.1)
        rot('head', 0.02, 0.07, -0.12)
        rot('shoulder_L', 0.25)
        leg('L', b(0.13, 0.095, 0.22), 0.05)
        leg('R', b(-0.18, 0.095, -0.24), -0.6)
        hold(b(-0.085, 1.485, 0.355), math.pi, 0.0, b(-0.8, 0.8, 0.0), b(0.35, 0.6, 0.4))
    elif name == 'crouch':
        hips(0, 0.5, -0.1, 0.25, -0.3)
        rot('spine', 0.2, 0.05)
        rot('chest', 0.2, 0.05)
        rot('neck', -0.3, 0.1)
        rot('head', -0.25, 0.05)
        leg('L', b(0.17, 0.095, 0.16), 0.15)
        leg('R', b(-0.19, 0.17, -0.34), -0.45, 0.75)
        hold(b(-0.09, 1.01, 0.38), math.pi + 0.05, -0.05, b(-0.9, 0.4, 0.0), b(0.5, 0.2, 0.5))
    elif name == 'step':
        hips(0.02, 0.91, 0.02, 0.1, 0.12, 0.03)
        rot('spine', 0.06, -0.1)
        rot('chest', 0.04, -0.12, -0.02)
        leg('L', b(0.11, 0.11, 0.46), 0.04, -0.25)
        leg('R', b(-0.12, 0.16, -0.44), -0.08, 0.7)
        hold(b(-0.09, 1.19, 0.3), math.pi + 0.45, -0.4, b(-0.9, 0.8, -0.4), b(0.8, 0.7, 0.2))
    elif name == 'handsup':
        rot('chest', -0.04)
        for s, k in (('L', 1), ('R', -1)):
            update()
            p = pb['shoulder_' + s]
            M = Matrix.Rotation(-k * 0.35, 3, 'Y') @ p.matrix.to_3x3()
            set_world('shoulder_' + s, M)
            arm_to(s, b(k * 0.36, 1.86, 0.06), None, b(k * 1.5, 1.35, 0.1))
            set_hand(s, basis(b(0, 0, -k), b(0, 1, 0), b(k, 0, 0)))
        rifle.matrix_world = Matrix.Translation(b(0.55, 0.06, 0.35)) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
    elif name == 'lying':
        set_world('hips', Matrix.Rotation(-math.pi / 2, 3, 'X') @ REST['hips'].to_3x3(), b(0, 0.17, 0))
        rot('spine', 0.05, 0.1, 0.05)
        rot('chest', 0.02, 0.1)
        rot('neck', 0.1, 0.3, 0.1)
        rot('head', 0.1, 0.4, 0.15)
        leg('L', b(0.28, 0.12, 0.84), 0.5, -1.2)
        ik('thigh_R', 'shin_R', 'foot_R', b(-0.36, 0.1, 0.55), b(-0.8, 0.8, 0.4), -1)
        rot('foot_R', -0.4)
        arm_to('L', b(0.7, 0.07, -0.45), None, b(0.6, 0.0, 0.2))
        arm_to('R', b(-0.45, 0.07, 0.02), None, b(-0.8, 0.2, -0.5))
        rifle.matrix_world = Matrix.Translation(b(-0.68, 0.025, -0.35)) @ Matrix.Rotation(2.4, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'Y')


# --------------------------------------------------------------------------- Szene
sc.render.engine = 'CYCLES'
prefs = bpy.context.preferences.addons['cycles'].preferences
try:
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for dv in prefs.devices:
        dv.use = True
    sc.cycles.device = 'GPU'
except Exception as err:
    print(err)
sc.cycles.samples = 48
sc.cycles.use_denoising = True
sc.view_settings.view_transform = 'AgX'
sc.view_settings.exposure = 0.35
w = sc.world or bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
bg = w.node_tree.nodes['Background']
bg.inputs['Color'].default_value = (0.32, 0.31, 0.29, 1)
bg.inputs['Strength'].default_value = 1.0
for o in list(sc.collection.objects):
    if o.type in ('LIGHT', 'CAMERA'):
        bpy.data.objects.remove(o)


def light(kind, loc, energy, color=(1, 1, 1), size=1.0):
    ld = bpy.data.lights.new(kind, kind)
    ld.energy = energy
    ld.color = color
    if kind == 'AREA':
        ld.size = size
    if kind == 'SUN':
        ld.angle = 0.05
    o = bpy.data.objects.new(kind, ld)
    sc.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (-Vector(loc) + Vector((0, 0, 1))).to_track_quat('-Z', 'Y').to_euler()
    return o


light('SUN', (2.2, -2.5, 3.6), 3.2, (1.0, 0.94, 0.85))
light('AREA', (-2.6, -1.6, 1.8), 40, (0.85, 0.9, 1.0), 1.5)
light('AREA', (-1.0, 2.6, 2.6), 70, (0.9, 0.93, 1.0), 1.0)
me = bpy.data.meshes.new('floor')
me.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)])
floor = bpy.data.objects.new('floor', me)
sc.collection.objects.link(floor)
fm = bpy.data.materials.new('floor')
fm.use_nodes = True
fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.16, 0.145, 0.125, 1)
fm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
me.materials.append(fm)
cam = bpy.data.cameras.new('cam')
co = bpy.data.objects.new('cam', cam)
sc.collection.objects.link(co)
sc.camera = co


def shoot(name, az, el, target, dist, lens=85, res=(800, 1100)):
    a, e = math.radians(az), math.radians(el)
    t = Vector(target)
    co.location = t + Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
    co.rotation_euler = (t - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.lens = lens
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.filepath = '%s_%s.png' % (OUT, name)
    bpy.ops.render.render(write_still=True)
    print('RENDER', sc.render.filepath)


for v in VIEWS:
    if v in ('front', 'back', 'side', 'quarter'):
        reset()
        rifle.hide_render = True
        for c in rifle.children:
            c.hide_render = True
        shoot(v, {'front': 0, 'back': 180, 'side': 90, 'quarter': 35}[v], 4, (0, 0, 0.93), 4.6)
        rifle.hide_render = False
    elif v == 'face':
        reset()
        shoot(v, 18, 2, (0, -0.02, 1.64), 1.35, 85, (900, 900))
    elif v == 'hands':
        reset()
        pose('aim')
        shoot(v, -55, 12, b(-0.08, 1.45, 0.45), 1.7, 85, (1100, 800))
        shoot(v + '2', 65, 18, b(-0.08, 1.45, 0.45), 1.7, 85, (1100, 800))
    elif v == 'feet':
        reset()
        shoot(v, 35, 18, (0, 0, 0.25), 2.0, 85, (1000, 800))
    elif v == 'rifle':
        reset()
        rifle.matrix_world = Matrix.Translation((0, -1.2, 1.2)) @ Matrix.Rotation(math.radians(0), 4, 'Z')
        update()
        shoot(v, 90, 6, (0, -1.09, 1.18), 2.3, 85, (1400, 600))
        shoot(v + '2', -62, 22, (0, -1.09, 1.18), 2.3, 85, (1400, 700))
    else:
        pose(v)
        az = {'aim': 40, 'aimside': 90, 'crouch': 55, 'step': 70, 'handsup': 12, 'lying': 25}[v]
        el = 42 if v == 'lying' else 6
        tgt = {'lying': b(0, 0.1, 0.1), 'crouch': b(0, 0.7, 0.1), 'handsup': b(0, 1.04, 0)}.get(v, b(0, 0.95, 0.1))
        shoot(v, az, el, tgt, {'crouch': 3.9, 'handsup': 5.4, 'lying': 5.4}.get(v, 4.8),
              85, (1100, 900) if v == 'lying' else (800, 1100))
