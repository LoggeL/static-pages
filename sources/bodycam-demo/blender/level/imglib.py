"""Kleine Bild-Helfer (numpy/PIL), System-Python."""
import numpy as np
from PIL import Image, ImageFilter

rng = np.random.default_rng(7)


def load(path, size=None, mode='RGB'):
    im = Image.open(path).convert(mode)
    if size:
        im = im.resize((size, size) if isinstance(size, int) else size, Image.LANCZOS)
    return np.asarray(im, np.float32) / 255.0


def save(a, path, q=86, size=None):
    a = np.clip(a, 0, 1)
    im = Image.fromarray((a * 255 + 0.5).astype(np.uint8))
    if size and im.size != (size, size):
        im = im.resize((size, size), Image.LANCZOS)
    if path.endswith('.webp'):
        im.save(path, quality=q, method=6, alpha_quality=92)
    else:
        im.save(path, quality=q)


def lum(a):
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def lin(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


def col(r, g, b):
    return np.array([r, g, b], np.float32) / 255.0


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0 + 1e-9), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, m):
    if a.ndim == 1:
        a = a[None, None, :]
    if b.ndim == 1:
        b = b[None, None, :]
    if m.ndim == 2:
        m = m[..., None]
    return a * (1 - m) + b * m


def fbm(h, w, beta=2.0, lo=1.0, hi=None, seed=0, aniso=(1.0, 1.0)):
    """Kachelbares Rauschen per FFT, Ergebnis auf Mittel 0, Std 1. lo/hi in Perioden je Kachel."""
    r = np.random.default_rng(seed + 100)
    n = r.standard_normal((h, w)).astype(np.float32)
    f = np.fft.rfft2(n)
    ky = np.fft.fftfreq(h) * h * aniso[1]
    kx = np.fft.rfftfreq(w) * w * aniso[0]
    k = np.sqrt(ky[:, None] ** 2 + kx[None, :] ** 2)
    amp = np.zeros_like(k)
    m = k >= lo
    amp[m] = k[m] ** (-beta / 2 - 0.5)
    if hi:
        amp *= np.exp(-(k / hi) ** 2)
    out = np.fft.irfft2(f * amp, s=(h, w)).astype(np.float32)
    out -= out.mean()
    out /= out.std() + 1e-9
    return out


def blur(a, radius):
    """Gauß per FFT (kachelnd)."""
    if a.ndim == 3:
        return np.stack([blur(a[..., i], radius) for i in range(a.shape[2])], -1)
    h, w = a.shape
    ky = np.fft.fftfreq(h)[:, None]
    kx = np.fft.rfftfreq(w)[None, :]
    g = np.exp(-2 * (np.pi * radius) ** 2 * (kx ** 2 + ky ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * g, s=(h, w)).astype(np.float32)


def worley(h, w, nx, ny, seed=0, warp=0.0, warp_beta=2.5):
    """Kachelbares Voronoi auf gejittertem Gitter -> (F1, F2, zell_id), Abstände in Pixeln."""
    r = np.random.default_rng(seed)
    px = (np.arange(nx)[None, :] + r.uniform(0.05, 0.95, (ny, nx))) * (w / nx)
    py = (np.arange(ny)[:, None] + r.uniform(0.05, 0.95, (ny, nx))) * (h / ny)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    if warp:
        xx = xx + fbm(h, w, warp_beta, 3, seed=seed + 1) * warp
        yy = yy + fbm(h, w, warp_beta, 3, seed=seed + 2) * warp
    cx = np.floor(xx / (w / nx)).astype(np.int32)
    cy = np.floor(yy / (h / ny)).astype(np.int32)
    f1 = np.full((h, w), 1e9, np.float32)
    f2 = np.full((h, w), 1e9, np.float32)
    ids = np.zeros((h, w), np.int32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            gx, gy = cx + dx, cy + dy
            mx, my = np.mod(gx, nx), np.mod(gy, ny)
            qx = px[my, mx] + (gx - mx) * (w / nx)
            qy = py[my, mx] + (gy - my) * (h / ny)
            d = np.sqrt((xx - qx) ** 2 + (yy - qy) ** 2).astype(np.float32)
            closer = d < f1
            f2 = np.where(closer, f1, np.minimum(f2, d))
            ids = np.where(closer, my * nx + mx, ids)
            f1 = np.where(closer, d, f1)
    return f1, f2, ids


def normal_from_height(hm, strength):
    """hm in beliebiger Einheit, strength = Höhe pro Pixel -> OpenGL-Normalmap (0..1)."""
    dx = (np.roll(hm, -1, 1) - np.roll(hm, 1, 1)) * 0.5 * strength
    dy = (np.roll(hm, 1, 0) - np.roll(hm, -1, 0)) * 0.5 * strength  # +Y nach oben (Bildzeile 0 = oben)
    n = np.stack([-dx, -dy, np.ones_like(hm)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def combine_normals(a, b, wb=1.0):
    na, nb = a * 2 - 1, b * 2 - 1
    n = np.stack([na[..., 0] + nb[..., 0] * wb, na[..., 1] + nb[..., 1] * wb, na[..., 2]], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-9
    return n * 0.5 + 0.5


def paste_wrap(canvas, alpha_img, x, y, color=None, strength=1.0, mode='mix'):
    """RGBA-Bild (float) kachelnd auf canvas legen."""
    h, w = canvas.shape[:2]
    sh, sw = alpha_img.shape[:2]
    ys = np.mod(np.arange(y, y + sh), h)
    xs = np.mod(np.arange(x, x + sw), w)
    a = alpha_img[..., 3:4] * strength
    c = alpha_img[..., :3] if color is None else np.broadcast_to(color, (sh, sw, 3))
    reg = canvas[np.ix_(ys, xs)]
    if mode == 'mul':
        reg = reg * (1 - a + a * c)
    else:
        reg = reg * (1 - a) + c * a
    canvas[np.ix_(ys, xs)] = reg


def key_white(rgb, gamma=1.0, floor=0.04):
    """Bild auf Weiß -> RGBA (Farbe entmischt)."""
    a = 1.0 - rgb.min(-1)
    a = np.clip((a - floor) / (1 - floor), 0, 1) ** gamma
    c = np.where(a[..., None] > 0.02, (rgb - (1 - a[..., None])) / np.maximum(a[..., None], 0.02), 0)
    return np.dstack([np.clip(c, 0, 1), a]).astype(np.float32)


def dilate_color(rgba, iterations=12):
    """Farbe in transparente Pixel fortsetzen (gegen dunkle Säume in Mipmaps)."""
    c = rgba[..., :3].copy()
    known = rgba[..., 3] > 0.02
    for _ in range(iterations):
        acc = np.zeros_like(c)
        cnt = np.zeros(known.shape, np.float32)
        for ax, s in ((0, 1), (0, -1), (1, 1), (1, -1)):
            k = np.roll(known, s, ax)
            acc += np.roll(c, s, ax) * k[..., None]
            cnt += k
        new = (~known) & (cnt > 0)
        c[new] = acc[new] / cnt[new][:, None]
        known = known | new
    return np.dstack([c, rgba[..., 3]])
