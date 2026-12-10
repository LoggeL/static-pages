"""Skelett, Handgriff-Rahmen und Export fuer den Gegner (ENEMY-MODEL).

Blender-Koordinaten: Z oben, Figur blickt nach -Y, linke Seite = +X.
three.js: (x, y, z) = (X, Z, -Y), also Blick +Z, Fuesse y = 0.
"""
import math
import os
import bpy
from mathutils import Vector, Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = os.path.abspath(os.path.join(HERE, '..', '..'))                      # sources/bodycam-demo
REPO = os.path.abspath(os.path.join(DEMO, '..', '..'))                      # static-pages
OUT_GLB = os.path.join(REPO, 'public', 'bodycam-demo', 'assets', 'models', 'enemy.glb')
# Rohdaten liegen außerhalb des Repos; Ordner per Umgebungsvariable wählbar.
SCRATCH = os.environ.get('BODYCAM_RAW', os.path.join(os.path.expanduser('~'), '.cache', 'bodycam-demo'))
RAW = os.path.join(SCRATCH, 'raw', 'enemy')
WORK = os.path.join(SCRATCH, 'work', 'enemy')


def V(x, y, z):
    return Vector((x, y, z))


# --------------------------------------------------------------------------- Gelenke (Ruhepose, linke Seite)
J = {
    'root': (V(0, 0, 0), V(0, 0, 0.12)),
    'hips': (V(0, 0.0, 0.97), V(0, 0.0, 1.09)),
    'spine': (V(0, 0.0, 1.09), V(0, 0.005, 1.23)),
    'chest': (V(0, 0.005, 1.23), V(0, 0.015, 1.48)),
    'neck': (V(0, 0.015, 1.505), V(0, 0.0, 1.595)),
    'head': (V(0, 0.0, 1.595), V(0, 0.0, 1.79)),
}
_SH = V(0.19, 0.015, 1.44)
_A = math.radians(40.0)
_EL = _SH + V(math.sin(_A) * 0.30, 0.012, -math.cos(_A) * 0.30)
_WR = _EL + V(math.sin(_A) * 0.27, -0.032, -math.cos(_A) * 0.27)
_HD = (_WR - _EL).normalized()
LIMBS = {
    'shoulder': (V(0.025, 0.0, 1.455), V(0.175, 0.015, 1.45)),
    'upperarm': (_SH, _EL),
    'forearm': (_EL, _WR),
    'hand': (_WR, _WR + _HD * 0.09),
    'thigh': (V(0.095, 0.0, 0.935), V(0.108, -0.008, 0.505)),
    'shin': (V(0.108, -0.008, 0.505), V(0.115, 0.018, 0.095)),
    'foot': (V(0.115, 0.018, 0.095), V(0.121, -0.112, 0.032)),
    'toe': (V(0.121, -0.112, 0.032), V(0.123, -0.19, 0.030)),
}
for _n, (_h, _t) in LIMBS.items():
    J[_n + '_L'] = (_h.copy(), _t.copy())
    J[_n + '_R'] = (V(-_h.x, _h.y, _h.z), V(-_t.x, _t.y, _t.z))

PARENT = {'hips': 'root', 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
for _s in ('_L', '_R'):
    PARENT.update({'shoulder' + _s: 'chest', 'upperarm' + _s: 'shoulder' + _s, 'forearm' + _s: 'upperarm' + _s,
                   'hand' + _s: 'forearm' + _s, 'thigh' + _s: 'hips', 'shin' + _s: 'thigh' + _s,
                   'foot' + _s: 'shin' + _s, 'toe' + _s: 'foot' + _s})
BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head'] + \
        [b + s for s in ('_L', '_R') for b in ('shoulder', 'upperarm', 'forearm', 'hand', 'thigh', 'shin', 'foot', 'toe')]


def build_armature():
    arm = bpy.data.armatures.new('enemy_rig')
    obj = bpy.data.objects.new('enemy_rig', arm)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT')
    for name in BONES:
        b = arm.edit_bones.new(name)
        b.head, b.tail = J[name]
        # Lokale Z-Achse nach vorn (-Y), bei Fuss/Zeh nach oben. So ist "+Rotation um lokal X" auf
        # beiden Seiten dieselbe Beugerichtung.
        b.align_roll(V(0, 0, 1) if name.startswith(('foot', 'toe')) else V(0, -1, 0))
    for name, p in PARENT.items():
        arm.edit_bones[name].parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    return obj


# --------------------------------------------------------------------------- Handgriff
GRIP_R = 0.021          # Radius des Zylinders, um den die Handflaeche liegt


def _ortho(v, *axes):
    v = v.copy()
    for a in axes:
        v -= a * v.dot(a)
    return v.normalized()


def hand_frame_rest(side):
    """Rahmen der Hand in der Ruhepose. side = 'L' | 'R'. Liefert dict mit Weltvektoren."""
    s = 1.0 if side == 'L' else -1.0
    W, T = J['hand_' + side]
    d = (T - W).normalized()                         # Handgelenk -> Knoechel
    t = _ortho(V(0, -1, 0), d)                       # Daumenseite zeigt nach vorn
    p = _ortho(V(-s, 0, 0), d, t)                    # Handflaechen-Normale nach innen
    C = W + d * 0.076 + p * (GRIP_R + 0.012)         # Griffmitte in der gekruemmten Hand
    a = (t + d * 0.30).normalized()                  # Griffachse (Richtung Daumen)
    n = _ortho(-p, a)                                # Griffmitte -> Handflaeche
    return {'W': W.copy(), 'd': d, 't': t, 'p': p, 'C': C, 'a': a, 'n': n}


# Griffe am Gewehr in Gewehr-Koordinaten (Blender: Muendung +Y, oben +Z, rechts +X).
# c = Griffmitte, a = Griffachse in Daumenrichtung, n = Griffmitte -> Handflaeche
RIFLE_GRIPS = {
    'R': {'c': V(0.0, -0.014, -0.052), 'a': V(0.0, 0.34, 1.0).normalized(), 'n': V(0.86, -0.51, 0.0)},
    'L': {'c': V(0.0, 0.262, 0.020), 'a': V(0.0, 1.0, 0.0), 'n': V(-0.55, 0.0, -0.84)},
}


def _frame(a, n):
    a = a.normalized()
    n = _ortho(n, a)
    b = a.cross(n)
    return Matrix(((a.x, n.x, b.x), (a.y, n.y, b.y), (a.z, n.z, b.z)))


def hand_pose_for_rifle(side, rifle_obj_bones):
    """Gewuenschte Welt-Matrix des Knochens hand_<side> im Gewehr-Raum (4x4)."""
    h = hand_frame_rest(side)
    g = RIFLE_GRIPS[side]
    Rd = _frame(g['a'], g['n']) @ _frame(h['a'], h['n']).transposed()
    Rm = rifle_obj_bones['hand_' + side].to_3x3()
    R = Rd @ Rm
    W = g['c'] - Rd @ (h['C'] - h['W'])
    M = R.to_4x4()
    M.translation = W
    return M


def add_empty(name, matrix, parent):
    e = bpy.data.objects.new(name, None)
    e.empty_display_size = 0.05
    bpy.context.collection.objects.link(e)
    e.parent = parent
    e.matrix_parent_inverse = Matrix.Identity(4)
    e.matrix_basis = matrix
    return e


def add_rifle_anchors(rifle_obj, arm_obj, muzzle_pos):
    """Anker. glTF-Export dreht Objekte als C*M*C^-1, Knochen als C*M. Deshalb M = M_Knochen * Rx(-90)."""
    bones = {b.name: b.matrix_local.copy() for b in arm_obj.data.bones}
    conv = Matrix.Rotation(math.radians(-90.0), 4, 'X')
    add_empty('enemy_rifle_muzzle', Matrix.Translation(muzzle_pos), rifle_obj)
    for side in ('R', 'L'):
        add_empty('enemy_rifle_hand_' + side, hand_pose_for_rifle(side, bones) @ conv, rifle_obj)


def export_glb(path=OUT_GLB, draco=True, quality=92):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    tmp = os.path.join(WORK, 'export_tmp.glb')
    kw = dict(filepath=tmp, export_format='GLB', export_yup=True, export_apply=False,
              export_animations=False, export_skins=True, export_influence_nb=4,
              export_def_bones=False, export_tangents=False, export_extras=True,
              export_image_format='WEBP', export_image_quality=quality)
    if draco:
        kw.update(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
                  export_draco_position_quantization=14, export_draco_normal_quantization=10,
                  export_draco_texcoord_quantization=12, export_draco_generic_quantization=12)
    bpy.ops.export_scene.gltf(**kw)
    os.replace(tmp, path)                            # atomar: der KI-Agent liest nie eine halbe Datei
    print('EXPORT', path, os.path.getsize(path))


def tri_count(objs):
    n = 0
    dg = bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type != 'MESH':
            continue
        me = o.evaluated_get(dg).to_mesh()
        me.calc_loop_triangles()
        n += len(me.loop_triangles)
        o.evaluated_get(dg).to_mesh_clear()
    return n
