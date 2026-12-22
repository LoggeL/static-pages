"""Band-Werkzeuge für Blender 5.2 (in `blender -b --factory-startup -P szene.py` benutzen).
import sys; sys.path.insert(0, KIT); import tape
Einheiten frei. Kamera sieht 1920x1080, Pixel (0,0) = oben links."""
import bpy, math, os, numpy as np
from mathutils import Vector, Matrix
W0, H0 = 1920, 1080
TAPE = (0.905, 0.871, 0.800)   # linear, entspricht etwa #F3EFE6
INK = (0.008, 0.0065, 0.006)

def lin(hexcol):
    h = hexcol.lstrip('#'); c = [int(h[i:i+2], 16)/255 for i in (0, 2, 4)]
    return tuple(x/12.92 if x <= .04045 else ((x+.055)/1.055)**2.4 for x in c)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = W0, H0, 100
    w = bpy.data.worlds.new('World'); sc.world = w; w.use_nodes = True
    return sc

def cycles(samples=128, bounces=6, view='AgX', look='AgX - Medium High Contrast', exposure=0.0, persistent=True):
    sc = bpy.context.scene; sc.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    p.compute_device_type = 'METAL'; p.get_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    c = sc.cycles; c.device = 'GPU'; c.samples = samples; c.use_adaptive_sampling = True; c.adaptive_threshold = 0.015
    c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.max_bounces = bounces
    c.sample_clamp_indirect = 8; c.caustics_reflective = c.caustics_refractive = False
    sc.render.use_persistent_data = persistent
    sc.view_settings.view_transform = view
    try: sc.view_settings.look = look
    except Exception: sc.view_settings.look = 'None'
    sc.view_settings.exposure = exposure

def camera(loc, target, focal=50.0):
    cd = bpy.data.cameras.new('Cam'); cd.lens = focal; cd.sensor_width = 36; cd.clip_end = 1e5
    ob = bpy.data.objects.new('Cam', cd); bpy.context.collection.objects.link(ob)
    ob.location = loc; ob.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob; bpy.context.view_layer.update(); return ob

def _f(cam): return cam.data.lens/cam.data.sensor_width*W0       # Brennweite in px

def px2world(cam, x, y, depth):
    """Weltpunkt, der bei Pixel (x,y) liegt, `depth` vor der Kamera (entlang der Blickachse)."""
    f = _f(cam); return cam.matrix_world @ Vector(((x-W0/2)/f*depth, -(y-H0/2)/f*depth, -depth))

def world2px(cam, p):
    q = cam.matrix_world.inverted() @ Vector(p); f = _f(cam)
    return (W0/2+q.x/-q.z*f, H0/2-q.y/-q.z*f, -q.z)

def seam_depth(cam, width, px=80): return width*_f(cam)/px

def seam(cam, side, y, width, run=(0, 260), px=80):
    """Kontrollpunkte [(pos, up)] für den Bandanschluss am Slide-Rand, in Laufrichtung links->rechts.
    side='L' (Band kommt herein) oder 'R' (geht hinaus). Das Band läuft dort exakt waagrecht,
    frontal zur Kamera, 80 px hoch, Mitte bei y. run = Strecke in px innerhalb des Bildes, die gerade bleibt."""
    d = seam_depth(cam, width, px); up = (cam.matrix_world.to_3x3() @ Vector((0, 1, 0))).normalized()
    xs = [-420, -300, -160, 0, run[1]*.5, run[1]] if side == 'L' else [W0-run[1], W0-run[1]*.5, W0, W0+160, W0+300, W0+420]
    return [(px2world(cam, x, y, d), up.copy()) for x in xs]

def smooth(points, n=2400):
    """Zentripetale Catmull-Rom durch [(pos, up)], gleichmäßig nach Bogenlänge. -> pos[n,3], up[n,3], s[n]"""
    P = np.array([list(p) for p, _ in points], float); U = np.array([list(u) for _, u in points], float)
    P = np.vstack([2*P[0]-P[1], P, 2*P[-1]-P[-2]]); U = np.vstack([U[0], U, U[-1]])
    k = np.concatenate([[0], np.cumsum(np.maximum(np.linalg.norm(np.diff(P, axis=0), axis=1), 1e-9)**.5)])
    out, ups = [], []
    for i in range(1, len(P)-2):
        t = np.linspace(k[i], k[i+1], 80, endpoint=False)[:, None]
        def L(a, b, ta, tb): return (tb-t)/(tb-ta)*a+(t-ta)/(tb-ta)*b
        A1, A2, A3 = L(P[i-1], P[i], k[i-1], k[i]), L(P[i], P[i+1], k[i], k[i+1]), L(P[i+1], P[i+2], k[i+1], k[i+2])
        B1 = (k[i+1]-t)/(k[i+1]-k[i-1])*A1+(t-k[i-1])/(k[i+1]-k[i-1])*A2
        B2 = (k[i+2]-t)/(k[i+2]-k[i])*A2+(t-k[i])/(k[i+2]-k[i])*A3
        out.append((k[i+1]-t)/(k[i+1]-k[i])*B1+(t-k[i])/(k[i+1]-k[i])*B2)
        w = (t-k[i])/(k[i+1]-k[i]); w = w*w*(3-2*w); ups.append((1-w)*U[i]+w*U[i+1])
    out = np.vstack(out+[P[-2][None]]); ups = np.vstack(ups+[U[-2][None]])
    return resample(out, ups, n)

def resample(pos, up, n):
    pos, up = np.asarray(pos, float), np.asarray(up, float)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pos, axis=0), axis=1))]); t = np.linspace(0, s[-1], n)
    f = lambda a: np.stack([np.interp(t, s, a[:, i]) for i in range(3)], 1)
    return f(pos), f(up), t

def tape(pos, up, width, name='Band', across=5, curl=0.0, u0=0.0, thickness=0.0):
    """Bandnetz aus dichten Punkten (pos[n,3], up[n,3] = Richtung quer zum Band, 'oben' für die Schrift).
    Vorderseite (Schrift) zeigt nach tangente x up. UV: u = Bogenlänge/width (+u0), v = 0 unten .. 1 oben.
    curl = Wölbung quer als Anteil der Breite."""
    pos, up = np.asarray(pos, float), np.asarray(up, float); n = len(pos)
    T = np.gradient(pos, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]+1e-12
    U = up-(up*T).sum(1)[:, None]*T; U /= np.linalg.norm(U, axis=1)[:, None]+1e-12; N = np.cross(T, U)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pos, axis=0), axis=1))])/width+u0
    v = np.linspace(0, 1, across)
    V = pos[:, None]+U[:, None]*((v-.5)*width)[None, :, None]+N[:, None]*(curl*width*(1-(2*v-1)**2))[None, :, None]
    idx = np.arange(n*across).reshape(n, across)
    F = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name); me.from_pydata(V.reshape(-1, 3).tolist(), [], F.tolist())
    uv = np.stack([np.repeat(s, across), np.tile(v, n)], 1)[F.reshape(-1)]
    lay = me.uv_layers.new(name='band'); lay.data.foreach_set('uv', uv.astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.update()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); ob['band'] = 1
    me.materials.append(tape_material()); return ob

def tape_material(front=TAPE, back=INK, rough=0.55, translucent=0.0, name='BandMat'):
    """Leeres Papierband: Vorderseite warmweiß, Rückseite tintenschwarz. Die Schrift kommt später in compose.py dazu."""
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new
    g = N('ShaderNodeNewGeometry'); mix = N('ShaderNodeMix'); mix.data_type = 'RGBA'
    mix.inputs[6].default_value = (*front, 1); mix.inputs[7].default_value = (*back, 1); L(g.outputs['Backfacing'], mix.inputs[0])
    b = N('ShaderNodeBsdfPrincipled'); L(mix.outputs[2], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    o = N('ShaderNodeOutputMaterial')
    if translucent:
        t = N('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value = (*front, 1); x = N('ShaderNodeMixShader'); x.inputs[0].default_value = translucent
        L(b.outputs[0], x.inputs[1]); L(t.outputs[0], x.inputs[2]); L(x.outputs[0], o.inputs[0])
    else: L(b.outputs[0], o.inputs[0])
    return m

def mat(name, hexcol, rough=0.6, metallic=0.0, **kw):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*lin(hexcol), 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metallic
    for k, v in kw.items(): b.inputs[k.replace('_', ' ')].default_value = v
    return m

def area(loc, target, size, power, color=(1, 1, 1)):
    l = bpy.data.lights.new('Area', 'AREA'); l.size = size; l.energy = power; l.color = color
    o = bpy.data.objects.new('Area', l); bpy.context.collection.objects.link(o); o.location = loc
    o.rotation_euler = (Vector(target)-Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return o

def beauty(path, pct=100):
    """Schönbild mit leerem Band als 16-Bit-PNG."""
    r = bpy.context.scene.render; r.resolution_percentage = pct; r.image_settings.file_format = 'PNG'; r.image_settings.color_mode = 'RGB'
    r.image_settings.color_depth = '16'; r.filepath = path; bpy.ops.render.render(write_still=True)

def id_pass(path_npy, scale=2, skip=()):
    """Speichert je Pixel (scale-fach aufgelöst): u, v, Vorderseite(1/0), als float32-npy.
    Objekte in `skip` (z.B. Glas, Nebel) verdecken das Band dabei nicht. Danach ist die Szene wieder wie vorher."""
    import OpenImageIO as oiio
    sc = bpy.context.scene; r = sc.render; c = sc.cycles
    def em(name, tape):
        m = bpy.data.materials.get(name)
        if m: return m
        m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; nt.nodes.clear(); e = nt.nodes.new('ShaderNodeEmission'); o = nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(e.outputs[0], o.inputs[0]); e.inputs[0].default_value = (0, 0, 0, 1)
        if tape:
            uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'band'; s = nt.nodes.new('ShaderNodeSeparateXYZ'); k = nt.nodes.new('ShaderNodeCombineColor')
            g = nt.nodes.new('ShaderNodeNewGeometry'); iv = nt.nodes.new('ShaderNodeMath'); iv.operation = 'SUBTRACT'; iv.inputs[0].default_value = 1
            off = nt.nodes.new('ShaderNodeMath'); off.inputs[1].default_value = 1000
            nt.links.new(uv.outputs[0], s.inputs[0]); nt.links.new(s.outputs[0], off.inputs[0]); nt.links.new(off.outputs[0], k.inputs[0]); nt.links.new(s.outputs[1], k.inputs[1])
            nt.links.new(g.outputs['Backfacing'], iv.inputs[1]); nt.links.new(iv.outputs[0], k.inputs[2]); nt.links.new(k.outputs[0], e.inputs[0])
        return m
    A, B = em('_id_band', True), em('_id_rest', False); saved = []; hidden = []
    for o in sc.objects:
        if o in skip or o.name in skip: hidden.append((o, o.hide_render)); o.hide_render = True; continue
        if o.type == 'LIGHT': hidden.append((o, o.hide_render)); o.hide_render = True; continue
        if o.type not in ('MESH', 'CURVE', 'FONT', 'SURFACE', 'META'): continue
        if not o.material_slots: o.data.materials.append(None)
        for sl in o.material_slots: saved.append((sl, sl.material)); sl.material = A if 'band' in o else B
    old = (sc.world, r.resolution_percentage, c.samples, c.use_denoising, c.use_adaptive_sampling, c.pixel_filter_type, c.filter_width, sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure, c.max_bounces, r.film_transparent, sc.camera.data.dof.use_dof, r.use_motion_blur)
    sc.world = None; r.resolution_percentage = 100*scale; c.samples = 1; c.use_denoising = False; c.use_adaptive_sampling = False; c.pixel_filter_type = 'BOX'; c.filter_width = 0.01
    sc.view_settings.look = 'None'; sc.view_settings.view_transform = 'Raw'; sc.view_settings.exposure = 0; c.max_bounces = 0; sc.camera.data.dof.use_dof = False; r.use_motion_blur = False
    f = path_npy+'.exr'; r.image_settings.file_format = 'OPEN_EXR'; r.image_settings.color_mode = 'RGB'; r.image_settings.color_depth = '32'; r.image_settings.exr_codec = 'ZIP'; r.filepath = f
    bpy.ops.render.render(write_still=True)
    i = oiio.ImageInput.open(f); a = np.array(i.read_image('float32'))[..., :3]; i.close(); os.remove(f)
    a[..., 0] = np.where(a[..., 0] > 1, a[..., 0]-1000, np.nan); np.save(path_npy, a.astype(np.float32))
    for sl, m in saved: sl.material = m
    for o, h in hidden: o.hide_render = h
    (sc.world, r.resolution_percentage, c.samples, c.use_denoising, c.use_adaptive_sampling, c.pixel_filter_type, c.filter_width) = old[:7]
    sc.view_settings.view_transform = old[7]; sc.view_settings.look = old[8]; sc.view_settings.exposure = old[9]; c.max_bounces = old[10]; r.film_transparent = old[11]; sc.camera.data.dof.use_dof = old[12]; r.use_motion_blur = old[13]
