# Stufe 3: Materialien, Hierarchie, Posen und Anker; Export als GLB.
# Aufruf: blender -b --factory-startup <arbeit>/stage1.blend --python export.py -- <arbeitsordner> <ziel.glb> [--flat]
import sys
import os
import json
import math

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy
from mathutils import Vector, Matrix
from vm_lib import *
import build_arms
import build_pistol
import build_rifle
import pose_arms as pa
import render_util as ru

args = sys.argv[sys.argv.index('--') + 1:]
WORK, TARGET = args[0], args[1]
FLAT = '--flat' in args

C3 = Matrix.Rotation(math.radians(-90), 4, 'X')   # Blender -> glTF


def mesh_objects():
    return [o for o in bpy.context.scene.collection.objects if o.type == 'MESH']


def load_img(path, srgb):
    img = bpy.data.images.load(path)
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    return img


def gltf_output_group():
    g = bpy.data.node_groups.get('glTF Material Output')
    if g:
        return g
    g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    g.nodes.new('NodeGroupInput')
    return g


def textured_material(atlas):
    m = bpy.data.materials.new(f'mat_{atlas}')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']

    def tex(kind, srgb):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = load_img(os.path.join(WORK, f'tex_{atlas}_{kind}.webp'), srgb)
        n.interpolation = 'Linear'
        return n

    al = tex('albedo', True)
    orm = tex('orm', False)
    nm = tex('normal', False)
    nt.links.new(al.outputs['Color'], b.inputs['Base Color'])
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(orm.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], b.inputs['Roughness'])
    nt.links.new(sep.outputs['Blue'], b.inputs['Metallic'])
    grp = nt.nodes.new('ShaderNodeGroup')
    grp.node_tree = gltf_output_group()
    nt.links.new(sep.outputs['Red'], grp.inputs['Occlusion'])
    nmap = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(nm.outputs['Color'], nmap.inputs['Color'])
    nt.links.new(nmap.outputs['Normal'], b.inputs['Normal'])
    return m


def simple_material(name, color, rough, metal=0.0, alpha=1.0, emission=None, strength=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if alpha < 1:
        b.inputs['Specular IOR Level'].default_value = 0.12      # Scheiben: kaum Spiegelflecken
        b.inputs['Alpha'].default_value = alpha
        m.surface_render_method = 'BLENDED'
    if emission:
        b.inputs['Emission Color'].default_value = (*emission, 1)
        b.inputs['Emission Strength'].default_value = strength
    return m


def assign_materials():
    objs = mesh_objects()
    atlases = sorted(set(o['atlas'] for o in objs if o.get('atlas') and o['atlas'] != 'glass'))
    mats = {}
    if not FLAT:
        for a in atlases:
            mats[a] = textured_material(a)
    glass = simple_material('mat_glass', (0.012, 0.030, 0.028), 0.20, 0.0, alpha=0.075)
    lens = simple_material('mat_lens', (0.10, 0.13, 0.15), 0.03, 0.0, alpha=0.22)
    for o in objs:
        a = o.get('atlas')
        if a == 'glass':
            o.data.materials.clear()
            o.data.materials.append(glass if o['node'] == 'rifle_glass' and o.name == 'rglass' else lens)
        elif FLAT:
            ru.apply_preview_materials([o])
        else:
            o.data.materials.clear()
            o.data.materials.append(mats[a])


def rifle_dot():
    ring = [(0.7 * math.cos(a), 76.6, build_rifle.SIGHT_Z + 0.7 * math.sin(a))
            for a in [2 * math.pi * i / 12 for i in range(12)]]
    ob = obj_from_mm('rifle_dot', ring, [list(range(12))])
    if ob.data.polygons[0].normal.y > 0:
        ob.data.flip_normals()
    ob.data.materials.append(simple_material('mat_dot', (0, 0, 0), 1.0, 0.0, emission=(1.0, 0.0, 0.0), strength=2.2))
    return ob


# ---------------------------------------------------------------- Posen
def solve_poses(rig):
    parts = {}
    for o in mesh_objects():
        parts.setdefault(o.get('node'), []).append(o)
    rifle_solid = [o for n in ('rifle_body', 'rifle_bolt', 'rifle_charging', 'rifle_mag', 'rifle_trigger')
                   for o in parts[n]]
    pistol_solid = [o for n in ('pistol_body', 'pistol_slide', 'pistol_mag', 'pistol_trigger') for o in parts[n]]
    arm_r = parts['arm_R']
    hr, hl = pa.Hand(rig, 'R'), pa.Hand(rig, 'L')

    anchors, poses = pa.solve_rifle(hr, hl, pa.Sdf(rifle_solid))

    # rechte Handschuhteile (ohne Aermel) als Hindernis fuer die Stuetzhand
    glove = [o for o in arm_r if o.data.vertices and not o.name.startswith(
        ('sleeve', 'cuff', 'elbow', 'fore', 'pocket', 'flap', 'loop'))]

    def posed_glove(side, H, pose):
        pa.apply_pose(rig, side, H, pose)
        return glove

    for o in glove:
        bind(o, rig)
    a2, p2 = pa.solve_pistol(hr, hl, pa.Sdf(pistol_solid), posed_glove)
    for o in glove:
        unbind(o)
    reset_pose(rig)
    anchors.update(a2)
    poses.update(p2)
    poses.update(pa.relaxed_poses())
    return anchors, poses


def bind(ob, rig):
    m = ob.modifiers.new('arm', 'ARMATURE')
    m.object = rig


def unbind(ob):
    ob.modifiers.clear()


def reset_pose(rig):
    for pb in rig.pose.bones:
        pb.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()


# ---------------------------------------------------------------- Hierarchie
def merge(node, origin=(0, 0, 0), rot_x=0.0, parent=None):
    objs = [o for o in mesh_objects() if o.get('node') == node]
    ob = join(objs, node) if len(objs) > 1 else objs[0]
    ob.name = node
    ob.data.name = node
    M = Matrix.Translation(Vector(origin) * MM) @ Matrix.Rotation(math.radians(rot_x), 4, 'X')
    ob.data.transform(M.inverted() @ ob.matrix_world)
    ob.matrix_world = M
    if parent:
        parent_keep(ob, parent)
    return ob


def anchor(name, H, parent):
    m = H.copy()
    m.translation = m.translation * MM
    return empty(name, matrix=m @ C3, parent=parent, size=0.03)


def main():
    rig = bpy.data.objects['arms_rig']
    assign_materials()
    anchors, poses = solve_poses(rig)

    rr = empty('rifle_root')
    pr = empty('pistol_root')
    nodes = {}
    nodes['rifle_body'] = merge('rifle_body', parent=rr)
    nodes['rifle_mag'] = merge('rifle_mag', (0, 112, -20), parent=rr)
    nodes['rifle_charging'] = merge('rifle_charging', (0, -50, 72), parent=rr)
    nodes['rifle_bolt'] = merge('rifle_bolt', (0, 90, 55), parent=rr)
    nodes['rifle_trigger'] = merge('rifle_trigger', (0, 35, 14), parent=rr)
    nodes['rifle_glass'] = merge('rifle_glass', parent=rr)
    dot = rifle_dot()
    dot['node'] = 'rifle_dot'
    set_origin(dot, (0, 78, build_rifle.SIGHT_Z))
    parent_keep(dot, rr)

    nodes['pistol_body'] = merge('pistol_body', parent=pr)
    nodes['pistol_slide'] = merge('pistol_slide', (0, 60, 32), parent=pr)
    nodes['pistol_mag'] = merge('pistol_mag', (0, build_pistol.gyc(-80), -80), rot_x=-build_pistol.GRIP_ANG,
                                parent=pr)
    nodes['pistol_trigger'] = merge('pistol_trigger', (0, 37, 8), parent=pr)
    nodes['pistol_glass'] = merge('pistol_glass', parent=pr)

    for name, loc in (('rifle_muzzle', (0, 562.5, 55)), ('rifle_sight', (0, build_rifle.EYE_Y, build_rifle.SIGHT_Z)),
                      ('rifle_ejection', (16, 80, 57)), ('rifle_light', (39.5, 467, 54))):
        empty(name, loc, parent=rr)
    for name, loc in (('pistol_muzzle', (0, 150, 32)), ('pistol_sight', (0, build_pistol.PEYE_Y, build_pistol.PSIGHT)),
                      ('pistol_ejection', (14, 48, 43)), ('pistol_light', (0, 145, -8.6)),
                      ('pistol_dot', (0, 136.5, 48.9))):
        empty(name, loc, parent=pr)
    empty('pistol_charging', (0, -29, 32), parent=nodes['pistol_slide'])

    for name, H in anchors.items():
        par = rr if name.startswith('rifle') else pr
        if name == 'rifle_charge_grab':
            par = nodes['rifle_charging']
        if name == 'pistol_charge_grab':
            par = nodes['pistol_slide']
        anchor(name, H, par)

    cr = merge('casing_rifle')
    cp = merge('casing_pistol')

    # ---- Arme: rechts zusammenfassen, links spiegeln
    arm_r = merge('arm_R')
    arm_l = duplicate(arm_r, 'arm_L')
    arm_l.data.name = 'arm_L'
    bpy.ops.object.select_all(action='DESELECT')
    arm_l.select_set(True)
    bpy.context.view_layer.objects.active = arm_l
    arm_l.scale = (-1, 1, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for vg in arm_l.vertex_groups:
        vg.name = vg.name[:-2] + '_L'
    arm_l['node'] = 'arm_L'
    for o in (arm_r, arm_l):
        parent_keep(o, rig)
        bind(o, rig)

    # Hilfsattribute nicht mit exportieren
    for o in mesh_objects():
        for nm in ('mclass', 'pattern'):
            at = o.data.attributes.get(nm)
            if at:
                o.data.attributes.remove(at)
        for k in ('atlas', 'node', 'tex_scale'):
            if k in o:
                del o[k]

    # ---- Daten fuer Nachbearbeitung und Pruefrenderings
    data = {
        'poses': {name: {bone: list(q) for bone, q in pa.pose_quats(side, p).items()}
                  for name, (side, p) in poses.items()},
        'angles': {name: {'side': side, 'fingers': p} for name, (side, p) in poses.items()},
        'anchors_blender_mm': {name: [list(row) for row in H] for name, H in anchors.items()},
    }
    with open(os.path.join(WORK, 'poses.json'), 'w') as f:
        json.dump(data, f)
    reset_pose(rig)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'stage2.blend'), compress=True)

    bpy.ops.export_scene.gltf(
        filepath=TARGET, export_format='GLB', export_yup=True, export_apply=False, export_animations=False,
        export_skins=True, export_image_format='AUTO', export_tangents=False, export_extras=False,
        export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
        export_draco_position_quantization=15, export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=14, export_draco_generic_quantization=12,
        export_rest_position_armature=True, export_def_bones=False, export_cameras=False, export_lights=False,
    )
    print('exported', os.path.getsize(TARGET))


main()
