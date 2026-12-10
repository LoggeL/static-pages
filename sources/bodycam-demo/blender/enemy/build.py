"""Baut den Milizionaer und exportiert public/bodycam-demo/assets/models/enemy.glb.

Aufruf:  blender -b --factory-startup -noaudio --python build.py -- [--preview] [--no-bake]
  --preview  nur Geometrie (einfarbig), speichert work/enemy/preview.blend, kein Export
Voraussetzung (nicht im Repo): MakeHuman base.obj und ambientCG-1K-JPG-Texturen unter RAW (siehe skel.py),
sowie das erfundene, per Bildgenerator erzeugte Gesicht enemy_face.jpg neben diesem Skript.
"""
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

from skel import J, V, HERE, WORK, build_armature, add_rifle_anchors, export_glb, tri_count
from meshlib import Builder, make_object, simple_mat, reset_scene
import clothing
import body
import gear
import rifle as rifle_mod
import textures as tx

ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
PREVIEW = '--preview' in ARGS
NOBAKE = '--no-bake' in ARGS
T0 = time.time()


def log(*a):
    print('[%6.1fs]' % (time.time() - T0), *a, flush=True)


# Grundfarbfaktoren (linear). Die Engine kann material.color fuer Varianten ueberschreiben.
FACTORS = {'mat_outfit': (0.200, 0.215, 0.135), 'mat_pants': (0.215, 0.175, 0.115), 'mat_gear': (0.255, 0.250, 0.175),
           'mat_boots': (0.78, 0.70, 0.60), 'mat_skin': (0.88, 0.86, 0.84), 'mat_rifle': (1.0, 1.0, 1.0)}
PREVIEW_COL = {'mat_outfit': (0.08, 0.09, 0.055), 'mat_pants': (0.13, 0.105, 0.07), 'mat_gear': (0.045, 0.048, 0.032),
               'mat_boots': (0.025, 0.021, 0.018), 'mat_skin': (0.4, 0.24, 0.17), 'mat_rifle': (0.03, 0.03, 0.035)}
SIZES = {'mat_outfit': 1024, 'mat_pants': 1024, 'mat_gear': 1024, 'mat_boots': 1024, 'mat_rifle': 1024}


def follow(G, source, prefixes):
    """Gurte uebernehmen die Gewichte der Hosenflaeche direkt darunter, sonst loesen sie sich beim Beugen.
    Gesucht wird nur auf dem eigenen Bein: die Innenschenkel liegen so dicht beieinander, dass sonst
    Gewichte des anderen Beins uebernommen werden."""
    trees = {}
    for side, s in (('L', 1), ('R', -1)):
        faces = [f for f in source.f if sum(source.v[j].x for j in f) * s > 0]
        trees[side] = (BVHTree.FromPolygons(source.v, faces), faces)
    ids = {}
    for f, isl in zip(G.f, G.isl):
        if isl.startswith(prefixes):
            for i in f:
                ids[i] = 'L' if isl.startswith('strap|kneeL') else 'R'
    for i, side in ids.items():
        tree, faces = trees[side]
        hit, _, fi, _ = tree.find_nearest(G.v[i])
        acc = {}
        total = 0.0
        for j in faces[fi]:
            k = 1.0 / ((source.v[j] - hit).length + 0.004) ** 2
            total += k
            for bone, w in source.w[j].items():
                acc[bone] = acc.get(bone, 0.0) + w * k
        G.w[i] = {bone: w / total for bone, w in acc.items()}


def leg_on_pants(pants):
    """Oberflaechenfunktion fuer Beingurte: Strahl von der Beinachse auf die echte Hosenflaeche."""
    tree = BVHTree.FromPolygons(pants.v, pants.f)

    def fn(side, z, ang, off=0.0):
        p, n = gear.leg_surf(side, z, ang, 0.0)
        s = 1 if side == 'L' else -1
        axis = Vector((s * gear._interp(clothing.LEG, z, 1), gear._interp(clothing.LEG, z, 2), z))
        d = (p - axis).normalized()
        hit = tree.ray_cast(axis, d, 0.14)[0]
        base = hit if hit is not None else p
        return base + d * off, d
    return fn


def piece_of(island):
    """Teilname ohne Seitenendung, fuer die auseinandergezogene Normalen-Bake."""
    for end in ('_front', '_back', '_left', '_right', '_top', '_bottom', '_c0', '_c1'):
        if island.endswith(end):
            return island[:-len(end)]
    return island


def explode(B):
    """Kopie, in der jedes Bauteil weit von den anderen entfernt liegt."""
    names = {}
    out = Builder()
    out.v = [v.copy() for v in B.v]
    out.w = B.w
    out.f, out.uv, out.isl, out.mi = B.f, B.uv, B.isl, B.mi
    moved = set()
    for f, isl in zip(B.f, B.isl):
        k = names.setdefault(piece_of(isl), len(names))
        off = Vector((3.0 + (k % 12) * 0.7, (k // 12) * 0.7, 0))
        for i in f:
            if i not in moved:
                out.v[i] += off
                moved.add(i)
    return out


def plain_object(name, B):
    o = make_object(name, B, simple_mat('hp_' + name, (0.5, 0.5, 0.5)), uv=False)
    return o


def orient_builder(B):
    """Face-Orientierung je zusammenhaengendem Teil nach aussen drehen (UVs mitfuehren)."""
    import bmesh
    me = bpy.data.meshes.new('tmp')
    me.from_pydata([tuple(p) for p in B.v], [], B.f)
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.faces.ensure_lookup_table()
    before = [[v.index for v in f.verts] for f in bm.faces]
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for i, f in enumerate(bm.faces):
        after = [v.index for v in f.verts]
        k = after.index(before[i][0])
        if after[(k + 1) % len(after)] != before[i][1]:
            B.f[i] = B.f[i][::-1]
            B.uv[i] = B.uv[i][::-1]
    bm.free()
    bpy.data.meshes.remove(me)


def garment(name, B, fold_fn, levels=3):
    """Highpoly = unterteilter Kaefig plus Falten; Lowpoly = Kaefigpunkte auf diese Flaeche gelegt."""
    orient_builder(B)
    o = plain_object(name + '_hp', B)
    m = o.modifiers.new('s', 'SUBSURF')
    m.levels = m.render_levels = levels
    m.boundary_smooth = 'PRESERVE_CORNERS'
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    o.modifiers.clear()
    o.data = me
    n = len(me.vertices)
    co = np.empty(n * 3, np.float32)
    me.vertices.foreach_get('co', co)
    co = co.reshape(n, 3).astype(np.float64)
    nr = np.empty(n * 3, np.float32)
    me.vertex_normals.foreach_get('vector', nr)
    nr = nr.reshape(n, 3)
    disp = fold_fn(co)
    co += nr * disp[:, None]
    me.vertices.foreach_set('co', co.astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.update()
    tree = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
    for i, p in enumerate(B.v):
        hit = tree.find_nearest(p, 0.04)
        if hit[0] is not None:
            B.v[i] = hit[0]
    o.hide_render = True
    log(name, 'HP verts', n)
    return o


def vertex_normals(obj):
    n = len(obj.data.vertices)
    a = np.empty(n * 3, np.float32)
    obj.data.vertex_normals.foreach_get('vector', a)
    return a.reshape(n, 3).astype(np.float64)


def main():
    reset_scene()
    arm = build_armature()
    mh = body.MH()

    log('Kleidung')
    jak, _ = clothing.jacket_cage()
    jak_hp = garment('jacket', jak, clothing.folds_jacket)
    pan, _ = clothing.pants_cage()
    pan_hp = garment('pants', pan, clothing.folds_pants)
    boots = Builder()
    for s in ('L', 'R'):
        boots.extend(clothing.boots_cage(s), island_prefix='')
    log('Kopf und Haende')
    bal, skin = body.build_head(mh)
    hands = Builder()
    guards = Builder()
    from prims import rbox
    for side, trig in (('L', False), ('R', True)):
        hand, info = body.build_hand(mh, side, trig)
        hands.extend(hand)
        d, p = info['d'], info['p']
        z = p.copy()
        for kn in info['knuckles']:
            back = -p
            x = back.cross(d).normalized()
            y = -back
            m = Matrix((x, y, d)).transposed()
            rbox(guards, 0.017, 0.026, 0.011, 0.0045, {'hand_' + side: 1.0}, 'poly|guard%s%d' % (side, len(guards.v)),
                 mat3=m, pos=kn, bevel=1)
    log('Ausruestung')
    on_pants = leg_on_pants(pan)
    G = gear.build(0, on_pants)
    G_hp = gear.build(1, on_pants)
    follow(G, pan, ('strap|thigh', 'strap|knee'))
    R_lp = rifle_mod.build(0)
    R_hp = rifle_mod.build(1)
    for B in (boots, hands, guards, G, G_hp, R_lp, R_hp):
        orient_builder(B)

    groups = {'mat_outfit': [jak, bal], 'mat_pants': [pan], 'mat_gear': [G], 'mat_boots': [boots, hands, guards],
              'mat_rifle': [R_lp]}
    packed = {k: tx.pack(v, SIZES[k]) for k, v in groups.items()}

    names = {id(jak): 'enemy_jacket', id(bal): 'enemy_balaclava', id(pan): 'enemy_pants', id(G): 'enemy_gear',
             id(boots): 'enemy_boots', id(hands): 'enemy_gloves', id(guards): 'enemy_knuckles'}
    flat = {k: simple_mat(k, c, 0.85) for k, c in PREVIEW_COL.items()}
    for m in flat.values():
        m.use_backface_culling = True
    objs = {}
    for mat, builders in groups.items():
        for B in builders:
            if B is R_lp:
                continue
            objs[names[id(B)]] = make_object(names[id(B)], B, flat[mat], arm)
    objs['enemy_skin'] = make_object('enemy_skin', skin, flat['mat_skin'], arm)
    rifle_obj = make_object('enemy_rifle', R_lp, flat['mat_rifle'])
    # scharfe Kanten am Gewehr und an harten Teilen
    for o, ang in ((rifle_obj, 42), (objs['enemy_gear'], 55)):
        bpy.context.view_layer.objects.active = o
        o.data.set_sharp_from_angle(angle=np.radians(ang))
    add_rifle_anchors(rifle_obj, arm, rifle_mod.MUZZLE)

    tris = {n: tri_count([o]) for n, o in objs.items()}
    tris['enemy_rifle'] = tri_count([rifle_obj])
    log('Dreiecke', tris, 'gesamt', sum(tris.values()))

    if PREVIEW:
        for o in (jak_hp, pan_hp):
            bpy.data.objects.remove(o)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'preview.blend'))
        log('Preview gespeichert')
        return

    # ------------------------------------------------------------------ Bake
    log('Bake')
    tx.setup_cycles()
    normals = {}
    for mat, builders in groups.items():
        normals[mat] = []
        for B in builders:
            o = rifle_obj if B is R_lp else objs[names[id(B)]]
            normals[mat].append(vertex_normals(o))
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            o.hide_render = True
    gear_hp = plain_object('gear_hp', G_hp)
    gear_hp.data.set_sharp_from_angle(angle=np.radians(80))
    rifle_hp = plain_object('rifle_hp', R_hp)
    rifle_hp.data.set_sharp_from_angle(angle=np.radians(60))

    def lpcopy(name, B, smooth_angle):
        o = make_object(name, B, simple_mat(name, (0.5, 0.5, 0.5)))
        o.data.set_sharp_from_angle(angle=np.radians(smooth_angle))
        o.hide_render = True
        return o

    def duplicate(o):
        c = o.copy()
        c.data = o.data.copy()
        c.modifiers.clear()
        c.parent = None
        bpy.context.collection.objects.link(c)
        c.hide_render = True
        return c

    results = {}
    if not NOBAKE:
        # Normalen: Kleidung am Ort, Ausruestung und Gewehr auseinandergezogen
        lp = {n: duplicate(objs[n]) for n in ('enemy_jacket', 'enemy_balaclava', 'enemy_pants', 'enemy_gear',
                                              'enemy_boots', 'enemy_gloves', 'enemy_knuckles')}
        lp['rifle'] = duplicate(rifle_obj)
        gx = lpcopy('gear_x', explode(G), 55)
        gx_hp = plain_object('gear_x_hp', explode(G_hp))
        gx_hp.data.set_sharp_from_angle(angle=np.radians(80))
        gx_hp.hide_render = True
        rx = lpcopy('rifle_x', explode(R_lp), 42)
        rx_hp = plain_object('rifle_x_hp', explode(R_hp))
        rx_hp.data.set_sharp_from_angle(angle=np.radians(60))
        rx_hp.hide_render = True
        gear_hp.hide_render = rifle_hp.hide_render = True
        norm = {}
        norm['mat_outfit'] = tx.bake('NORMAL', [(lp['enemy_jacket'], jak_hp, 0.014)], 1024, 'n_outfit')
        norm['mat_pants'] = tx.bake('NORMAL', [(lp['enemy_pants'], pan_hp, 0.014)], 1024, 'n_pants')
        jak_hp.hide_render = pan_hp.hide_render = True
        norm['mat_gear'] = tx.bake('NORMAL', [(gx, gx_hp, 0.006)], 1024, 'n_gear')
        gx_hp.hide_render = True
        norm['mat_rifle'] = tx.bake('NORMAL', [(rx, rx_hp, 0.004)], 1024, 'n_rifle')
        rx_hp.hide_render = True
        log('Normalen fertig')

        # AO: alles an seinem Platz sichtbar (Highpolys bzw. Lowpolys ohne Highpoly)
        solid = [jak_hp, pan_hp, gear_hp]
        loose = [lp['enemy_balaclava'], lp['enemy_boots'], lp['enemy_gloves'], lp['enemy_knuckles'], objs['enemy_skin']]

        def scene_for(skip=()):
            for o in solid + loose:
                o.hide_render = o in skip

        ao = {}
        scene_for()
        ao['mat_outfit'] = tx.bake('AO', [(lp['enemy_jacket'], jak_hp, 0.014)], 1024, 'ao_outfit')
        scene_for()
        # Sturmhaube: ohne Highpoly direkt backen und in dasselbe Bild schreiben
        bal_ao = tx.bake('AO', [(lp['enemy_balaclava'], None, 0)], 1024, 'ao_bal')
        a_rgb, a_a = ao['mat_outfit']
        pick = bal_ao[1] > 0.5
        a_rgb[pick] = bal_ao[0][pick]
        a_a[pick] = 1
        scene_for()
        ao['mat_pants'] = tx.bake('AO', [(lp['enemy_pants'], pan_hp, 0.014)], 1024, 'ao_pants')
        scene_for()
        ao['mat_gear'] = tx.bake('AO', [(lp['enemy_gear'], gear_hp, 0.006)], 1024, 'ao_gear')
        scene_for()
        acc = None
        for n in ('enemy_boots', 'enemy_gloves', 'enemy_knuckles'):
            scene_for()
            r = tx.bake('AO', [(lp[n], None, 0)], 1024, 'ao_' + n)
            if acc is None:
                acc = r
            else:
                pick = r[1] > 0.5
                acc[0][pick] = r[0][pick]
                acc[1][pick] = 1
        ao['mat_boots'] = acc
        for o in solid + loose:
            o.hide_render = True
        ao['mat_rifle'] = tx.bake('AO', [(lp['rifle'], rifle_hp, 0.004)], 1024, 'ao_rifle')
        rifle_hp.hide_render = True
        log('AO fertig')
    else:
        norm, ao = {}, {}

    # ------------------------------------------------------------------ Texturen
    mats = {}
    for mat, builders in groups.items():
        R = tx.Raster(builders, packed[mat], SIZES[mat], normals[mat])
        base, nrm, orm = tx.compose(mat, R, norm.get(mat), ao.get(mat))
        imgs = [tx.save_image('%s_%s' % (mat[4:], k), a, k == 'base') for k, a in (('base', base), ('normal', nrm), ('orm', orm))]
        mats[mat] = imgs
        log('Textur', mat)

    # Haut: Ausschnitt aus dem generierten Gesichtsfoto
    face = tx.load(os.path.join(HERE, 'enemy_face.jpg'))
    x0, y0, x1, y1 = body.FACE_CROP
    h = face.shape[0]
    crop = face[h - y1:h - y0, x0:x1]
    W, H = 512, int(round(512 * (y1 - y0) / (x1 - x0)))
    gx_, gy_ = np.meshgrid((np.arange(W) + 0.5) / W, (np.arange(H) + 0.5) / H)
    uv = np.stack((gx_.ravel(), gy_.ravel()), axis=1)
    base = tx.sample(crop, uv).reshape(H, W, 3)
    lum = base @ np.array((0.2126, 0.7152, 0.0722))
    base = lum[:, :, None] * 0.12 + base * 0.88
    sy = np.gradient(lum, axis=0) * 1.4
    sx = np.gradient(lum, axis=1) * 1.4
    nn = np.stack((-sx, -sy, np.ones_like(lum) * 0.35), axis=2)
    nn /= np.linalg.norm(nn, axis=2, keepdims=True)
    orm = np.zeros((H, W, 3))
    orm[:, :, 0] = 1
    orm[:, :, 1] = np.clip(0.62 - (lum - lum.mean()) * 0.2, 0.4, 0.8)
    imgs = [tx.save_image('skin_base', base, True), tx.save_image('skin_normal', nn * 0.5 + 0.5, False),
            tx.save_image('skin_orm', orm, False)]
    mats['mat_skin'] = imgs

    # Aufraeumen und Materialien zuweisen
    keep = set(objs.values()) | {arm, rifle_obj} | set(rifle_obj.children)
    for o in list(bpy.context.scene.objects):
        if o not in keep:
            bpy.data.objects.remove(o)
    for m in list(bpy.data.materials):
        bpy.data.materials.remove(m)
    final = {}
    for name, imgs in mats.items():
        final[name] = tx.pbr_material(name, imgs[0], imgs[1], imgs[2], FACTORS[name], metal=name in ('mat_gear', 'mat_rifle'))
    assign = {'enemy_jacket': 'mat_outfit', 'enemy_balaclava': 'mat_outfit', 'enemy_pants': 'mat_pants', 'enemy_gear': 'mat_gear',
              'enemy_boots': 'mat_boots', 'enemy_gloves': 'mat_boots', 'enemy_knuckles': 'mat_boots', 'enemy_skin': 'mat_skin'}
    for oname, o in objs.items():
        o.data.materials.clear()
        o.data.materials.append(final[assign[oname]])
    rifle_obj.data.materials.clear()
    rifle_obj.data.materials.append(final['mat_rifle'])
    for o in list(objs.values()) + [rifle_obj]:
        o.hide_render = False

    # Meshes je Material zusammenfassen (weniger Draw Calls)
    from meshlib import join
    merged = {}
    for oname, mname in assign.items():
        merged.setdefault(mname, []).append(objs[oname])
    out = []
    for mname, lst in merged.items():
        nm = 'enemy_' + mname[4:]
        for o in lst:
            o.name = o.name + '_part'
        out.append(join(lst, nm) if len(lst) > 1 else lst[0])
        out[-1].name = nm
        out[-1].data.name = nm
    total = tri_count(out + [rifle_obj])
    log('Dreiecke gesamt', total)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'enemy.blend'))
    export_glb()
    log('fertig')


main()
