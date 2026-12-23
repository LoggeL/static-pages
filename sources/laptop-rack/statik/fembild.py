"""FEM-Bild: python fembild.py <vorher.npz> <jetzt.npz> <ausgabe.png>"""
import sys, numpy as np, pyvista as pv, trimesh
from pathlib import Path
from matplotlib.colors import LinearSegmentedColormap
from PIL import Image, ImageDraw, ImageFont
pv.OFF_SCREEN = True; X = 6.0; VMAX = 8.0; SZ = Path(__file__).parent.parent/'model/szene'
cm = LinearSegmentedColormap.from_list('sag', ['#e9eef0','#f6d3b8','#f0a06a','#dd5f22','#8e2f0a'])
def ansicht(npz):
    d = np.load(npz); p = d['p'][:,:3]+d['p'][:,3:]*[1,1,1]*X; f = np.c_[np.full(len(d['f']),3), d['f']].ravel()
    m = pv.PolyData(p, f); m['w'] = d['w']; pl = pv.Plotter(off_screen=True, window_size=(1000,1000)); pl.set_background('white')
    pl.add_mesh(m, scalars='w', cmap=cm, clim=(0,VMAX), show_scalar_bar=False, smooth_shading=False, ambient=.38, diffuse=.68, specular=0)
    fu = trimesh.load(SZ/'fuss.stl')
    for x, y, r in ((0,0,0),(289,0,0),(11,296,180),(300,296,180)):
        q = fu.copy(); q.apply_transform(trimesh.transformations.rotation_matrix(np.radians(r),[0,0,1])); q.apply_translation((x,y,0)); pl.add_mesh(pv.wrap(q), color='#7d8a8d', ambient=.38, diffuse=.68)
    pl.camera_position = [(-330,-900,640),(150,140,148),(0,0,1)]; pl.camera.view_angle = 24; pl.enable_anti_aliasing('ssaa'); b = pl.screenshot(return_img=True); pl.close(); return Image.fromarray(b)
if __name__ == '__main__':
    A, B = ansicht(sys.argv[1]), ansicht(sys.argv[2]); W, H = 1920, 1120; bild = Image.new('RGB', (W,H), 'white'); z = ImageDraw.Draw(bild)
    sch = lambda g, fett=False: ImageFont.truetype('/System/Library/Fonts/Avenir Next.ttc', g, index=0 if fett else 7)
    for im, x in ((A,0),(B,960)): bild.paste(im.crop((20,20,980,960)), (x,90))
    tinte, leise = '#14201f', '#52615f'
    z.text((60,34), 'Erster Entwurf, 6 mm Boden', font=sch(38,True), fill=tinte); z.text((1020,34), 'Jetzt, 10 mm Boden', font=sch(38,True), fill=tinte)
    x0, x1, y = 560, 1360, 1040
    for i in range(x1-x0): z.line([(x0+i,y),(x0+i,y+22)], fill=tuple(int(255*c) for c in cm(i/(x1-x0))[:3]))
    for v in range(0,9,2): z.text((x0+(x1-x0)*v/VMAX, y+30), f'{v} mm', font=sch(24), fill=leise, anchor='ma')
    z.text((x0,y-38), 'Durchhang des Bodens nach Monaten unter Last', font=sch(26), fill=tinte); z.text((60,y-4), 'Verformung', font=sch(24), fill=leise); z.text((60,y+26), f'{X:.0f}-fach überzeichnet', font=sch(24), fill=leise)
    bild.save(sys.argv[3]); print(bild.size)
