# Vorschau-Renderings (Cycles, GPU).
import math
import bpy
from mathutils import Vector, Matrix

CLASS_PREVIEW = {  # Farbe, Metall, Rauheit
    0: ((0.030, 0.031, 0.033), 0.9, 0.42), 1: ((0.060, 0.058, 0.056), 1.0, 0.55), 2: ((0.018, 0.018, 0.019), 0.0, 0.55),
    3: ((0.012, 0.012, 0.012), 0.0, 0.8), 4: ((0.25, 0.24, 0.22), 1.0, 0.3), 5: ((0.80, 0.58, 0.22), 1.0, 0.3),
    6: ((0.035, 0.036, 0.040), 1.0, 0.35), 7: ((0.020, 0.021, 0.022), 0.0, 0.85), 8: ((0.016, 0.014, 0.012), 0.0, 0.6),
    9: ((0.012, 0.012, 0.013), 0.0, 0.45), 10: ((0.014, 0.014, 0.015), 0.0, 0.95), 11: ((0.035, 0.040, 0.040), 0.0, 0.9),
    12: ((0.022, 0.025, 0.026), 0.0, 0.9), 13: ((0.8, 0.8, 0.8), 1.0, 0.12), 14: ((0.65, 0.30, 0.18), 1.0, 0.3),
    15: ((0.002, 0.002, 0.002), 0.0, 1.0), 16: ((0.8, 0.8, 0.78), 0.0, 0.5),
}


def class_material(i):
    name = f'prev_{i}'
    m = bpy.data.materials.get(name)
    if m:
        return m
    col, met, rough = CLASS_PREVIEW[i]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Metallic'].default_value = met
    b.inputs['Roughness'].default_value = rough
    return m


def apply_preview_materials(objs):
    for ob in objs:
        me = ob.data
        at = me.attributes.get('mclass')
        if at is None:
            continue
        vals = [int(round(d.value)) for d in at.data]
        used = sorted(set(vals))
        me.materials.clear()
        for u in used:
            me.materials.append(class_material(u))
        idx = {u: k for k, u in enumerate(used)}
        for p in me.polygons:
            p.material_index = idx[vals[p.index]]


def setup(res=(1280, 720), samples=48, exposure=0.0, world=(0.35, 0.36, 0.38), strength=1.0):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'METAL'
    sc.cycles.device = 'GPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = True
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.exposure = exposure
    w = bpy.data.worlds.get('pw') or bpy.data.worlds.new('pw')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    mr = nt.nodes.new('ShaderNodeMapRange')
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    mr.inputs['From Min'].default_value = -1
    mr.inputs['From Max'].default_value = 1
    nt.links.new(mr.outputs['Result'], ramp.inputs['Fac'])
    cr = ramp.color_ramp
    cr.elements[0].position = 0.0
    cr.elements[0].color = (world[0] * 0.25, world[1] * 0.22, world[2] * 0.2, 1)
    cr.elements[1].position = 1.0
    cr.elements[1].color = (world[0] * 2.2, world[1] * 2.3, world[2] * 2.5, 1)
    e = cr.elements.new(0.52)
    e.color = (*world, 1)
    nt.links.new(ramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = strength
    nt.links.new(bg.outputs[0], out.inputs[0])


def area(name, pos, target, energy, size=0.5, color=(1, 1, 1)):
    l = bpy.data.lights.new(name, 'AREA')
    l.energy = energy
    l.size = size
    l.color = color
    o = bpy.data.objects.new(name, l)
    bpy.context.scene.collection.objects.link(o)
    o.location = pos
    d = Vector(target) - Vector(pos)
    o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return o


def camera(pos, target=None, vfov=None, lens=None, matrix=None, near=0.01, ortho=None):
    cam = bpy.data.cameras.new('c')
    cam.clip_start = near
    cam.sensor_fit = 'VERTICAL'
    if ortho:
        cam.type = 'ORTHO'
        cam.ortho_scale = ortho
    elif vfov:
        cam.angle_y = math.radians(vfov)
        cam.sensor_height = 24
        cam.lens = 12 / math.tan(math.radians(vfov) / 2)
    else:
        cam.lens = (lens or 70) * 24 / 36
    o = bpy.data.objects.new('c', cam)
    bpy.context.scene.collection.objects.link(o)
    if matrix is not None:
        o.matrix_world = matrix
    else:
        o.location = pos
        d = Vector(target) - Vector(pos)
        o.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = o
    return o


def render(path):
    sc = bpy.context.scene
    sc.render.filepath = path
    sc.render.image_settings.file_format = 'PNG'
    bpy.ops.render.render(write_still=True)
