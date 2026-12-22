"""Schrift aufs Band, Bandanschluss am Rand, Video. Läuft im normalen python3 (numpy, cv2, PIL).
Idee: Blender rendert das Band EINMAL leer in hoher Qualität (tape.beauty) plus u/v je Pixel (tape.id_pass).
Die laufende Schrift wird hier pro Frame aufmultipliziert, das kostet keine GPU."""
import numpy as np, cv2, subprocess, os
from PIL import Image, ImageDraw, ImageFont
PTMONO = '/System/Library/Fonts/Supplemental/PTMono.ttc'
CANON = np.array([0xE6, 0xEF, 0xF3], np.float32)/255   # BGR von #F3EFE6

def strip(text, h=160, size=0.62, bold=True):
    """Nahtlos wiederholbarer Schriftstreifen. Rückgabe: Tintenmaske [h, L] 0..1, L/h = Periode in Bandbreiten."""
    f = ImageFont.truetype(PTMONO, int(h*size), index=1 if bold else 0); cw = f.getlength('0'); L = int(round(cw*len(text)))
    im = Image.new('L', (L, h), 0); d = ImageDraw.Draw(im); a, b = f.getbbox('Hg')[1], f.getbbox('Hg')[3]
    d.text((0, (h-(b-a))/2-a), text, font=f, fill=255); return np.asarray(im, np.float32)/255

def mips(st, n=5):
    m = [st]
    for _ in range(n-1):
        p = m[-1]; m.append(cv2.resize(p, (max(8, p.shape[1]//2), max(4, p.shape[0]//2)), interpolation=cv2.INTER_AREA))
    return m

class Ink:
    """ink = Ink(np.load('id.npy'), strip(text)); cov = ink.at(flow) -> Tintendeckung [1080,1920] 0..1.
    flow 0->1 verschiebt die Schrift genau um eine Periode (nahtlose Schleife), Schrift läuft dabei Richtung Bandanfang."""
    def __init__(s, idp, st):
        s.H = st.shape[0]; s.P = st.shape[1]/st.shape[0]; s.m = mips(st); u, v = idp[..., 0], idp[..., 1]
        s.front = np.isfinite(u) & (idp[..., 2] > .5); s.u = np.where(s.front, u, 0).astype(np.float32); s.v = v.astype(np.float32)
        d = np.abs(cv2.Sobel(s.u, cv2.CV_32F, 1, 0, ksize=1))/2+np.abs(cv2.Sobel(s.u, cv2.CV_32F, 0, 1, ksize=1))/2
        e = np.abs(cv2.Sobel(s.v, cv2.CV_32F, 1, 0, ksize=1))/2+np.abs(cv2.Sobel(s.v, cv2.CV_32F, 0, 1, ksize=1))/2
        s.lod = np.clip(np.log2(np.maximum(np.maximum(np.minimum(d, 4), np.minimum(e, 4))*s.H, 1)), 0, len(s.m)-1.001)
        s.lod = cv2.blur(s.lod.astype(np.float32), (3, 3)); s.k = idp.shape[0]//1080
        ys, xs = np.where(s.front); s.box = (ys.min(), ys.max()+1, xs.min(), xs.max()+1) if len(ys) else None
    def at(s, flow=0.0, umin=None, umax=None):
        out = np.zeros(s.u.shape, np.float32)
        if s.box is None: return cv2.resize(out, (1920, 1080))
        a, b, c, d = s.box; u, v, lod, fr = s.u[a:b, c:d], s.v[a:b, c:d], s.lod[a:b, c:d], s.front[a:b, c:d]
        x = (u/s.P+flow) % 1.0; res = np.zeros(u.shape, np.float32)
        for i, m in enumerate(s.m):
            w = np.clip(1-np.abs(lod-i), 0, 1)*fr
            if w.max() <= 0: continue
            pad = np.concatenate([m[:, -2:], m, m[:, :2]], 1)
            res += w*cv2.remap(pad, (x*m.shape[1]+1.5).astype(np.float32), ((1-v)*m.shape[0]-.5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        if umin is not None: res = res*(u >= umin)
        if umax is not None: res = res*(u <= umax)
        out[a:b, c:d] = res; return cv2.resize(out, (1920, 1080), interpolation=cv2.INTER_AREA)

def load(path):
    """PNG (8/16 Bit) -> BGR float 0..1 (sRGB), auf 1920x1080 verkleinert, falls größer."""
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED); a = a[..., :3].astype(np.float32)/np.iinfo(a.dtype).max
    return a if a.shape[0] == 1080 else cv2.resize(a, (1920, 1080), interpolation=cv2.INTER_AREA)

def seam_match(img, idp, side, reach=150):
    """Zieht die Bandfarbe an der Slide-Kante auf #F3EFE6, damit das Band beim Schieben nahtlos weiterläuft."""
    k = idp.shape[0]//1080; fr = cv2.resize((np.isfinite(idp[..., 0]) & (idp[..., 2] > .5)).astype(np.float32), (1920, 1080), interpolation=cv2.INTER_AREA)
    cols = range(reach) if side == 'L' else range(1919, 1919-reach, -1); out = img.copy(); edge = 0 if side == 'L' else 1919
    ys = np.where(fr[:, edge] > .9)[0]
    if not len(ys): print('WARNUNG: kein Band an Kante', side); return out
    lo, hi = ys.min()-6, ys.max()+7
    for i, x in enumerate(cols):
        c = fr[lo:hi, x]; full = c > .98
        if full.sum() < 4: break
        g = CANON/np.maximum(img[lo:hi, x][full], .02); w = (.5+.5*np.cos(np.pi*i/reach))
        gg = np.ones((hi-lo, 3), np.float32)*np.median(g, 0); gg[full] = g
        out[lo:hi, x] = img[lo:hi, x]*(1+(gg-1)*w*c[:, None])
    print(f'Kante {side}: Band y={ys.min()}..{ys.max()} Mitte {(ys.min()+ys.max())/2:.1f} Höhe {len(ys)}'); return np.clip(out, 0, 1)

def ink(img, cov, strength=0.93, color=(0.075, 0.068, 0.065)):
    """Multipliziert Tinte auf (color = sRGB-Anteil BGR, der an Volltinte übrig bleibt)."""
    m = 1-cov[..., None]*strength*(1-np.array(color, np.float32)); return img*m

def dither8(img, rng): return np.clip(img*255+rng.uniform(-.5, .5, img.shape[:2])[..., None]+.5, 0, 255).astype(np.uint8)

def video(frames, path, fps=30, crf=15):
    """frames = Iterator über BGR-float-Bilder. Schreibt H.264 (yuv420p, faststart), prüft < 32 MB."""
    p = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-s', '1920x1080', '-r', str(fps), '-i', '-', '-an',
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', path], stdin=subprocess.PIPE)
    rng = np.random.default_rng(1); n = 0
    for f in frames: p.stdin.write(dither8(f, rng).tobytes()); n += 1
    p.stdin.close(); p.wait(); mb = os.path.getsize(path)/1e6; print(f'{path}: {n} Frames, {mb:.1f} MB', 'ZU GROSS' if mb > 31 else 'ok')

def still(img, path, q=93):
    cv2.imwrite(path, np.clip(img*255+.5, 0, 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, q])
