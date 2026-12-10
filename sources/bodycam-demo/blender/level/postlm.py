"""Lightmaps fertigstellen: Ränder ausdehnen, entrauschen (OIDN im Compositor), skalieren, WebP schreiben.

blender --background --factory-startup --python postlm.py -- --mood day [--atlas 0,1,2,3] [--tag _q]
Schreibt public/.../lm_<mood>_<n>.webp und work/level/lm.json (Skalen).
"""
import argparse
import json
import os
import sys

import bpy
import numpy as np

sys.dont_write_bytecode = True    # Blenders Python soll kein __pycache__ ins Repo legen
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BAKE, LM_SIZE, OUT, WORK

argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument('--mood', default='day,night')
ap.add_argument('--atlas', default='0,1,2,3')
ap.add_argument('--tag', default='')
args = ap.parse_args(argv)

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def dilate(a, cov, it):
    a = np.where(cov[..., None], a, 0.0).astype(np.float32)
    cov = cov.copy()
    for _ in range(it):
        if cov.all():
            break
        acc = np.zeros_like(a)
        n = np.zeros(cov.shape, np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            acc += np.roll(a * cov[..., None], (dy, dx), (0, 1))
            n += np.roll(cov, (dy, dx), (0, 1))
        new = (~cov) & (n > 0)
        a[new] = acc[new] / n[new][:, None]
        cov |= new
    return a, cov


def denoise(rgb):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new('in', w, h, alpha=True, float_buffer=True)
    a = np.ones((h, w, 4), np.float32)
    a[..., :3] = rgb
    img.pixels.foreach_set(a.ravel())
    nt = bpy.data.node_groups.new('c', 'CompositorNodeTree')
    sc.compositing_node_group = nt
    ni = nt.nodes.new('CompositorNodeImage')
    ni.image = img
    dn = nt.nodes.new('CompositorNodeDenoise')
    nt.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    out = nt.nodes.new('NodeGroupOutput')
    nt.links.new(ni.outputs['Image'], dn.inputs['Image'])
    nt.links.new(dn.outputs['Image'], out.inputs['Image'])
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = w, h, 100
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.image_settings.color_depth = '32'
    path = os.path.join(BAKE, '_dn.exr')
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    r = bpy.data.images.load(path)
    p = np.empty(w * h * 4, np.float32)
    r.pixels.foreach_get(p)
    bpy.data.images.remove(r)
    bpy.data.images.remove(img)
    bpy.data.node_groups.remove(nt)
    return p.reshape(h, w, 4)[..., :3].copy()


def srgb(v):
    return np.where(v <= 0.0031308, v * 12.92, 1.055 * np.power(v, 1 / 2.4) - 0.055)


info_path = os.path.join(WORK, 'lm.json')
info = json.load(open(info_path)) if os.path.exists(info_path) else {}
rng = np.random.default_rng(5)
for mood in args.mood.split(','):
    for atlas in args.atlas.split(','):
        src = os.path.join(BAKE, f'{mood}_{atlas}{args.tag}.npy')
        if not os.path.exists(src):
            print('fehlt', src)
            continue
        a = np.load(src)
        cov = (a[..., 0] >= 0) & np.isfinite(a).all(-1)
        a = np.nan_to_num(a, posinf=0.0, neginf=0.0)
        a = np.maximum(a, 0)
        # Ausreißer (Glühwürmchen) auf Nachbarschaftsmaß begrenzen
        full, fcov = dilate(a, cov, 6)
        acc = np.zeros_like(full)
        mx = np.zeros_like(full)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1)):
            s = np.roll(full, (dy, dx), (0, 1))
            acc += s
            mx = np.maximum(mx, s)
        lim = acc / 8 * 2.5 + 0.02
        full = np.where((full > lim) & (full >= mx), lim, full)
        d = denoise(full)
        d = np.maximum(d, 0)
        d, _ = dilate(np.where(cov[..., None], d, 0), cov, 8)
        v = d[cov].max(-1)
        scale = float(max(0.05, np.percentile(v, 99.6)))
        enc = srgb(np.clip(d / scale, 0, 1))
        enc += (rng.random(enc.shape[:2]) - 0.5)[..., None] / 255
        rgba = np.ones((LM_SIZE, LM_SIZE, 4), np.float32)
        rgba[..., :3] = np.clip(enc, 0, 1)
        img = bpy.data.images.new('o', LM_SIZE, LM_SIZE, alpha=False)
        img.pixels.foreach_set(rgba.ravel())
        img.file_format = 'WEBP'
        fn = f'lm_{mood}_{atlas}.webp'
        img.filepath_raw = os.path.join(OUT, fn)
        img.save(quality=92)
        bpy.data.images.remove(img)
        info[f'{mood}_{atlas}'] = dict(file=fn, scale=round(scale, 5))
        dark = float((v < 0.002).mean())
        print(f'LM {mood} {atlas}: Skala {scale:.3f}, Median {np.median(v):.4f}, fast schwarz {dark * 100:.1f} %, '
              f'{os.path.getsize(os.path.join(OUT, fn)) // 1024} KB', flush=True)
json.dump(info, open(info_path, 'w'), indent=1)
if os.path.exists(os.path.join(BAKE, '_dn.exr')):
    os.remove(os.path.join(BAKE, '_dn.exr'))
