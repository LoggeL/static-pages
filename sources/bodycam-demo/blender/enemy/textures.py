"""UV-Packen, Rastern, Cycles-Bake (Normalen, AO) und Zusammensetzen der PBR-Texturen in numpy."""
import math
import os
import numpy as np
import bpy
from mathutils import Vector
from skel import RAW, WORK
from clothing import vnoise, sstep, gauss, SLEEVE

PAD = 4


# =========================================================================== UV-Packen
def _density(island):
    kind = island.split('|')[0]
    if kind == 'balaclava':
        return 1.5
    if island.startswith(('back', 'palm', 'cuff')):
        return 1.25
    if kind in ('tread', 'welt'):
        return 0.55
    if kind in ('helmetliner',):
        return 0.3
    if island.startswith('poly|helmliner'):
        return 0.3
    if island.startswith(('poly|cable', 'poly|antenna')):
        return 0.4
    if island.endswith(('_back', '_bottom')) and kind in ('molle', 'pouch', 'flap', 'poly', 'metal', 'headset', 'leather'):
        return 0.55
    if island.startswith('torso'):
        return 0.8
    return 1.0


def pack(builders, size):
    """builders: Liste von Buildern, die sich einen Atlas teilen. Ueberschreibt B.uv mit Atlas-UVs und
    legt B.loc (lokale Meter je Ecke), B.fid (Insel-Nummer je Face) an. Rueckgabe: Inselliste."""
    groups = {}
    for bi, B in enumerate(builders):
        for fi, isl in enumerate(B.isl):
            groups.setdefault((bi, isl), []).append(fi)
    islands = []
    for (bi, name), faces in groups.items():
        B = builders[bi]
        uv = np.array([c for fi in faces for c in B.uv[fi]])
        lo, hi = uv.min(axis=0), uv.max(axis=0)
        wh = np.maximum(hi - lo, 0.002) * _density(name)
        islands.append(dict(b=bi, name=name, faces=faces, lo=lo, wh=wh, rot=bool(wh[1] > wh[0]), dens=_density(name)))
    order = sorted(range(len(islands)), key=lambda i: -min(islands[i]['wh']))

    def attempt(s):
        sky = np.zeros(size, dtype=np.int32)
        pos = {}
        for i in order:
            isl = islands[i]
            w, h = isl['wh'][::-1] if isl['rot'] else isl['wh']
            pw, ph = int(math.ceil(w * s)) + PAD, int(math.ceil(h * s)) + PAD
            if pw > size or ph > size:
                return None
            # niedrigste Stelle in der Skyline
            if pw == size:
                x, y = 0, int(sky.max())
            else:
                win = np.lib.stride_tricks.sliding_window_view(sky, pw).max(axis=1)
                x = int(np.argmin(win))
                y = int(win[x])
            if y + ph > size:
                return None
            sky[x:x + pw] = y + ph
            pos[i] = (x, y)
        return pos

    lo, hi = 20.0, 6000.0
    best = None
    for _ in range(22):
        mid = (lo + hi) / 2
        r = attempt(mid)
        if r is None:
            hi = mid
        else:
            lo, best, bs = mid, r, mid
    for B in builders:
        B.loc = [list(u) for u in B.uv]
        B.fid = [0] * len(B.f)
    for i, isl in enumerate(islands):
        B = builders[isl['b']]
        x, y = best[i]
        isl['mpp'] = 1.0 / (bs * isl['dens'])            # Meter je Texel auf dem Modell
        isl['bbox'] = (float(isl['lo'][0]), float(isl['lo'][1]),
                       float(isl['lo'][0] + isl['wh'][0] / isl['dens']), float(isl['lo'][1] + isl['wh'][1] / isl['dens']))
        for fi in isl['faces']:
            B.fid[fi] = i
            new = []
            for u, v in B.loc[fi]:
                a, b = (u - isl['lo'][0]) * isl['dens'], (v - isl['lo'][1]) * isl['dens']
                if isl['rot']:
                    a, b = isl['wh'][1] - b, a
                new.append(((x + PAD / 2 + a * bs) / size, (y + PAD / 2 + b * bs) / size))
            B.uv[fi] = new
    print('PACK', size, 'inseln', len(islands), 'px/m %.0f' % bs)
    return islands


# =========================================================================== Rastern
class Raster:
    def __init__(self, builders, islands, size, normals):
        H = W = size
        self.size = size
        self.islands = islands
        self.mask = np.zeros((H, W), bool)
        self.pos = np.zeros((H, W, 3), np.float32)
        self.loc = np.zeros((H, W, 2), np.float32)
        self.nrm = np.zeros((H, W, 3), np.float32)
        self.isl = np.full((H, W), -1, np.int32)
        for bi, B in enumerate(builders):
            P = np.array([tuple(v) for v in B.v])
            N = normals[bi]
            for fi, face in enumerate(B.f):
                for k in range(1, len(face) - 1):
                    tri = (0, k, k + 1)
                    uv = np.array([B.uv[fi][t] for t in tri]) * size - 0.5
                    d = (uv[1, 0] - uv[0, 0]) * (uv[2, 1] - uv[0, 1]) - (uv[2, 0] - uv[0, 0]) * (uv[1, 1] - uv[0, 1])
                    if abs(d) < 1e-9:
                        continue
                    x0, y0 = np.floor(uv.min(axis=0) - 1).astype(int).clip(0, size - 1)
                    x1, y1 = np.ceil(uv.max(axis=0) + 1).astype(int).clip(0, size - 1)
                    gx, gy = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
                    l1 = ((gx - uv[0, 0]) * (uv[2, 1] - uv[0, 1]) - (uv[2, 0] - uv[0, 0]) * (gy - uv[0, 1])) / d
                    l2 = ((uv[1, 0] - uv[0, 0]) * (gy - uv[0, 1]) - (gx - uv[0, 0]) * (uv[1, 1] - uv[0, 1])) / d
                    l0 = 1 - l1 - l2
                    tol = -0.02
                    ins = (l0 >= tol) & (l1 >= tol) & (l2 >= tol)
                    if not ins.any():
                        continue
                    yy, xx = gy[ins], gx[ins]
                    w = np.stack((l0[ins], l1[ins], l2[ins]), axis=1)
                    ids = [face[t] for t in tri]
                    self.mask[yy, xx] = True
                    self.pos[yy, xx] = w @ P[ids]
                    self.nrm[yy, xx] = w @ N[ids]
                    self.loc[yy, xx] = w @ np.array([B.loc[fi][t] for t in tri])
                    self.isl[yy, xx] = B.fid[fi]
        self.nrm /= np.maximum(np.linalg.norm(self.nrm, axis=2, keepdims=True), 1e-6)
        m = self.mask
        self.p = self.pos[m].astype(np.float64)
        self.l = self.loc[m].astype(np.float64)
        self.n = self.nrm[m].astype(np.float64)
        self.i = self.isl[m]
        self.mpp = np.array([it['mpp'] for it in islands])[self.i]
        self.rot = np.array([it['rot'] for it in islands])[self.i]
        names = [it['name'] for it in islands]
        self.names = names
        bb = np.array([it['bbox'] for it in islands])[self.i]
        self.edge = np.minimum.reduce((self.l[:, 0] - bb[:, 0], bb[:, 2] - self.l[:, 0], self.l[:, 1] - bb[:, 1], bb[:, 3] - self.l[:, 1]))
        self.cx = (bb[:, 0] + bb[:, 2]) / 2
        self.cy = (bb[:, 1] + bb[:, 3]) / 2
        self.hw = (bb[:, 2] - bb[:, 0]) / 2
        self.hh = (bb[:, 3] - bb[:, 1]) / 2

    def where(self, *prefixes, contains=None, ends=None):
        ok = np.array([n.startswith(prefixes) if prefixes else True for n in self.names])
        if contains:
            ok &= np.array([contains in n for n in self.names])
        if ends:
            ok &= np.array([n.endswith(ends) for n in self.names])
        return ok[self.i]

    def grad_normal(self, height):
        """Hoehenfeld (Meter, je Texel) -> Tangentennormale (nur x, y) im Atlasraum."""
        H = np.zeros((self.size, self.size))
        H[self.mask] = height
        I = self.isl
        gx = np.zeros_like(H)
        gy = np.zeros_like(H)
        sx = (I[:, 2:] == I[:, 1:-1]) & (I[:, :-2] == I[:, 1:-1])
        sy = (I[2:, :] == I[1:-1, :]) & (I[:-2, :] == I[1:-1, :])
        gx[:, 1:-1] = np.where(sx, (H[:, 2:] - H[:, :-2]) / 2, 0)
        gy[1:-1, :] = np.where(sy, (H[2:, :] - H[:-2, :]) / 2, 0)
        return np.stack((-gx[self.mask] / self.mpp, -gy[self.mask] / self.mpp), axis=1)


# =========================================================================== Quelltexturen
_cache = {}


def load(path, srgb=False):
    key = (path, srgb)
    if key not in _cache:
        img = bpy.data.images.load(path, check_existing=False)
        img.colorspace_settings.name = 'Non-Color'
        w, h = img.size
        a = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(a)
        a = a.reshape(h, w, 4)[:, :, :3].astype(np.float64)
        bpy.data.images.remove(img)
        _cache[key] = to_lin(a) if srgb else a
    return _cache[key]


def to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def sample(tex, uv):
    h, w = tex.shape[:2]
    x = np.mod(uv[:, 0], 1.0) * w - 0.5
    y = np.mod(uv[:, 1], 1.0) * h - 0.5
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[:, None], (y - y0)[:, None]
    x0, y0, x1, y1 = x0 % w, y0 % h, (x0 + 1) % w, (y0 + 1) % h
    return (tex[y0, x0] * (1 - fx) * (1 - fy) + tex[y0, x1] * fx * (1 - fy)
            + tex[y1, x0] * (1 - fx) * fy + tex[y1, x1] * fx * fy)


def mip_sample(tex, uv, texel_m, tile_m):
    """Vorgefilterte Abtastung: Quelle so weit verkleinern, dass etwa 1 Quelltexel je Zieltexel bleibt."""
    ratio = tex.shape[0] / tile_m * float(np.median(texel_m))
    t = tex
    while ratio > 1.4 and t.shape[0] > 32:
        t = (t[0::2, 0::2] + t[1::2, 0::2] + t[0::2, 1::2] + t[1::2, 1::2]) / 4
        ratio /= 2
    return sample(t, uv)


class Cloth:
    """Stoff/Leder: Helligkeit (Mittel 1), Detailnormale, Rauheit."""

    def __init__(self, asset, R, tile_m, mask=None):
        base = os.path.join(RAW, asset, 'x', asset + '_1K-JPG_')
        uv = R.l / tile_m
        col = load(base + 'Color.jpg', srgb=True)
        lum = col @ np.array((0.2126, 0.7152, 0.0722))
        lum = (lum / lum.mean())[:, :, None]
        self.v = mip_sample(lum, uv, R.mpp, tile_m)[:, 0]
        nm = mip_sample(load(base + 'NormalGL.jpg') * 2 - 1, uv, R.mpp, tile_m)[:, :2]
        self.n = np.where(R.rot[:, None], np.stack((-nm[:, 1], nm[:, 0]), axis=1), nm)
        self.r = mip_sample(load(base + 'Roughness.jpg'), uv, R.mpp, tile_m)[:, 0]


# =========================================================================== Mal-Werkzeug
class Canvas:
    def __init__(self, R):
        n = len(R.i)
        self.R = R
        self.col = np.zeros((n, 3))          # linear
        self.rough = np.full(n, 0.85)
        self.metal = np.zeros(n)
        self.height = np.zeros(n)            # Meter, wird zur Normale
        self.detail = np.zeros((n, 2))       # Detailnormale (Stoff)

    def fill(self, m, color, rough=None, metal=0.0):
        self.col[m] = np.asarray(color) if np.ndim(color) == 1 else np.asarray(color)[m]
        if rough is not None:
            self.rough[m] = rough if np.ndim(rough) == 0 else rough[m]
        self.metal[m] = metal

    def cloth(self, m, cloth, value, strength=0.9, rough=0.9, contrast=1.0):
        v = np.asarray(value)
        if v.ndim == 1:
            v = np.broadcast_to(v, self.col.shape)
        tex = 1 + (cloth.v - 1) * contrast
        self.col[m] = v[m] * tex[m, None]
        self.detail[m] = cloth.n[m] * strength
        self.rough[m] = np.clip(rough + (cloth.r[m] - cloth.r.mean()) * 0.4, 0.05, 1)
        self.metal[m] = 0

    def shade(self, m, factor):
        """Helligkeit mit Maske 0..1 multiplizieren."""
        self.col *= (1 + (factor - 1) * m)[:, None]

    def tint(self, m, color, rough=None):
        self.col += (np.asarray(color)[None, :] - self.col) * m[:, None]
        if rough is not None:
            self.rough += (rough - self.rough) * m

    def stitch(self, dist, width=0.0016, period=0.0055, along=None, depth=0.0007, dash=True, tone=0.72):
        """Steppnaht: Linie bei dist == 0."""
        line = np.exp(-(dist / width) ** 2)
        if dash and along is not None:
            line = line * (0.45 + 0.55 * (np.mod(along / period, 1.0) < 0.65))
        self.height -= line * depth
        self.shade(line, tone)

    def seam(self, dist, depth=0.0012, tone=0.7):
        """Zusammengesetzte Naht mit Wulst und zwei Steppreihen."""
        self.height += gauss(dist, 0, 0.006) * depth * 0.6
        groove = gauss(dist, 0, 0.0016)
        self.height -= groove * depth
        self.shade(groove, tone)
        for o in (-0.0055, 0.0055):
            self.shade(gauss(dist, o, 0.0011), 0.82)
            self.height -= gauss(dist, o, 0.0011) * depth * 0.4


def rect_dist(u, v, hw, hh):
    """Vorzeichenbehafteter Abstand zum Rechteck (negativ innen)."""
    dx, dy = np.abs(u) - hw, np.abs(v) - hh
    out = np.hypot(np.maximum(dx, 0), np.maximum(dy, 0))
    return out + np.minimum(np.maximum(dx, dy), 0)


def camo(P, seed=40):
    """Drei neutrale Toene, die auch eingefaerbt als Tarnmuster lesbar bleiben."""
    warp = np.stack((vnoise(P, 0.05, seed + 1), vnoise(P, 0.05, seed + 2), vnoise(P, 0.05, seed + 3)), axis=1) * 0.035
    Q = (P + warp) * np.array((1.0, 1.0, 1.35))
    a = vnoise(Q, 0.085, seed) + 0.45 * vnoise(Q, 0.032, seed + 5) + 0.18 * vnoise(Q, 0.012, seed + 6)
    b = vnoise(Q, 0.07, seed + 9) + 0.45 * vnoise(Q, 0.028, seed + 10) + 0.18 * vnoise(Q, 0.011, seed + 11)
    out = np.ones((len(P), 3))
    dark = sstep(0.16, 0.22, a)
    light = sstep(0.24, 0.30, b) * (1 - dark)
    out += (np.array((0.46, 0.47, 0.44)) - out) * dark[:, None]
    out += (np.array((1.55, 1.40, 1.12)) - out) * light[:, None]
    return out


def dirt(c, amount, color=(0.23, 0.19, 0.135), seed=60):
    """Staub und Schmutz: amount je Texel 0..1, durch Rauschen aufgebrochen."""
    P = c.R.p
    n = vnoise(P, 0.07, seed) * 0.55 + vnoise(P, 0.022, seed + 1) * 0.3 + vnoise(P, 0.006, seed + 2) * 0.25
    m = np.clip(amount * (0.75 + 1.3 * n), 0, 0.92)
    c.tint(m, color, rough=0.97)


def scuffs(c, mask, strength, color, seed=70):
    P = c.R.p
    s = sstep(0.34, 0.55, vnoise(P * np.array((1.0, 1.0, 4.5)), 0.018, seed) * 0.6 + vnoise(P, 0.05, seed + 1) * 0.55)
    c.tint(mask * s * strength, color)


# =========================================================================== Bemalung je Material
def paint_outfit(c):
    R = c.R
    P = R.p
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    bal = R.where('balaclava')
    jak = ~bal
    cl = Cloth('Fabric061', R, 0.11)
    c.cloth(jak, cl, np.array((0.46, 0.46, 0.44)) * camo(P), strength=0.8, rough=0.9, contrast=0.55)
    knit = Cloth('Fabric019', R, 0.09)
    c.cloth(bal, knit, (0.036, 0.036, 0.038), strength=1.0, rough=0.95, contrast=1.6)
    ear = bal * sstep(0.012, 0.0, np.abs(rect_dist(x, z - 1.674, 0.062, 0.0185)))
    c.shade(ear, 1.35)
    c.height += bal * (0.0022 * vnoise(P, 0.028, 21) + 0.0012 * vnoise(P * (1, 1, 3.5), 0.03, 22))

    front = sstep(-0.02, -0.06, y) * jak
    torso = R.where('torso')
    # Reissverschluss
    zipm = front * torso * sstep(1.52, 1.50, z)
    teeth = gauss(x, 0, 0.0038) * zipm
    c.tint(teeth * (0.35 + 0.65 * (np.mod(z / 0.0042, 1) < 0.55)), (0.03, 0.03, 0.03), rough=0.45)
    c.height += teeth * 0.0006
    for off in (-0.0115, 0.0115, 0.024):
        d = np.where(zipm > 0.5, x - off, 1.0)
        c.stitch(d, along=z)
    # Brusttaschen mit Klappe
    for cx in (-0.085, 0.085):
        d = np.where(front * torso > 0.5, rect_dist(x - cx, z - 1.326, 0.052, 0.055), 1.0)
        c.stitch(d + 0.0035, along=x + z)
        c.stitch(d - 0.0015, along=x + z, tone=0.8)
        flap = np.where(np.abs(x - cx) < 0.053, z - 1.352, 1.0)
        c.stitch(np.where(front * torso > 0.5, flap, 1.0), width=0.0024, dash=False, depth=0.0016, tone=0.55)
    # Schulterpasse, Seitennaht, Saum, Kragen
    yoke = np.where(torso > 0, z - 1.425 - 0.1 * np.abs(x), 1.0)
    c.seam(np.where((y > 0.04) & (np.abs(x) < 0.17), yoke, 1.0))
    c.seam(np.where(torso & (np.abs(x) > 0.1), y - 0.012, 1.0))
    c.seam(np.where(torso > 0, z - 0.975, 1.0), tone=0.8)
    c.stitch(np.where(torso > 0, z - 0.99, 1.0), along=x * 1 + y)
    c.stitch(np.where(torso > 0, z - 1.532, 1.0), along=x + y)
    # Aermel: Naht unten, Buendchen mit Klettriegel, Ellbogenflicken, Schulterklett
    slv = R.where('sleeve')
    v = R.l[:, 1]
    circ = R.l[:, 0] - (R.cx - R.hw)
    smax = SLEEVE[-1][0] - SLEEVE[0][0]
    s_along = SLEEVE[0][0] + v * 1.0
    c.seam(np.where(slv, np.minimum(circ, 2 * R.hw - circ), 1.0))
    c.seam(np.where(slv & (v < 0.03), v - 0.008, 1.0))
    cuffd = np.where(slv, s_along - 0.538, 1.0)
    c.stitch(cuffd, along=circ)
    c.stitch(np.where(slv, s_along - 0.560, 1.0), along=circ)
    tab = slv * sstep(0.012, 0.009, np.abs(s_along - 0.55)) * (np.abs(circ - R.hw * 0.7) < 0.028)
    c.tint(tab * 0.9, (0.06, 0.06, 0.055))
    c.height += tab * 0.0018
    back = slv & (y > np.where(z > 1.2, 0.04, -0.01))
    elb = np.where(slv, rect_dist(circ - R.hw, s_along - 0.31, 0.055, 0.075), 1.0)
    patch = sstep(0.003, -0.003, elb)
    c.height += patch * 0.0014
    c.shade(patch, 0.86)
    c.stitch(elb + 0.005, along=circ + s_along)
    for side in (-1, 1):
        # Klettflaeche aussen am Oberarm
        pm = slv & (x * side > 0)
        velc = np.where(pm, rect_dist(circ - R.hw * 1.0, s_along - 0.135, 0.040, 0.046), 1.0)
        inside = sstep(0.002, -0.002, velc)
        c.tint(inside * 0.8, (0.19, 0.18, 0.15), rough=1.0)
        c.height += inside * (0.001 + 0.0006 * vnoise(P, 0.004, 25))
        c.stitch(velc + 0.003, along=circ + s_along)
    # Schmutz: Ellbogen, Buendchen, Saum, Schultern
    am = jak * (0.10 + 0.36 * gauss(s_along, 0.31, 0.07) * slv + 0.42 * sstep(0.45, 0.56, s_along) * slv
                + 0.25 * sstep(1.06, 0.95, z) * torso)
    dirt(c, am + 0.04 * bal)
    c.shade(jak, 1 - 0.16 * np.clip(vnoise(P, 0.16, 27), 0, 1))
    scuffs(c, jak * (gauss(s_along, 0.31, 0.06) * slv + 0.2), 0.35, (0.62, 0.60, 0.55))


def paint_pants(c):
    R = c.R
    P = R.p
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    cl = Cloth('Fabric066', R, 0.12)
    c.cloth(np.ones(len(z), bool), cl, (0.44, 0.43, 0.40), strength=0.85, rough=0.9, contrast=0.6)
    c.shade(np.ones(len(z)), 1 + 0.13 * vnoise(P, 0.13, 31) + 0.07 * vnoise(P, 0.035, 32))
    side = np.where(x >= 0, 1.0, -1.0)
    lx = np.abs(x) - 0.108
    r = np.hypot(lx, y) + 1e-6
    leg = R.where('leg_')
    outer = leg & (lx > 0.01)
    # Seiten- und Innennaht, Mittelnaht
    c.seam(np.where(outer & (lx > 0.04), y - 0.004, 1.0))
    c.seam(np.where(leg & (lx < -0.04) & (z < 0.80), y - 0.004, 1.0))
    c.seam(np.where((z > 0.82), x, 1.0), tone=0.65)
    # Cargotasche mit Klappe
    pm = np.abs(x) > 0.15
    d = np.where(pm, rect_dist(y, z - 0.655, 0.058, 0.078), 1.0)
    c.stitch(d + 0.004, along=y + z)
    c.stitch(d - 0.002, along=y + z, tone=0.8)
    c.stitch(np.where(pm & (np.abs(y) < 0.062), z - 0.707, 1.0), width=0.0026, dash=False, depth=0.0018, tone=0.5)
    c.stitch(np.where(pm & (np.abs(y) < 0.058), z - 0.714, 1.0), along=y)
    for yy in (-0.032, 0.032):
        snap = np.where(pm, np.hypot(y - yy, z - 0.722), 1.0)
        m = sstep(0.0085, 0.0065, snap)
        c.tint(m, (0.05, 0.05, 0.045), rough=0.4)
        c.height += m * 0.0016
    # Knieverstaerkung
    kn = np.where(leg & (y < -0.02), rect_dist(lx, z - 0.505, 0.058, 0.098), 1.0)
    patch = sstep(0.003, -0.003, kn)
    c.height += patch * 0.0015
    c.shade(patch, 0.84)
    c.stitch(kn + 0.006, along=lx + z)
    c.stitch(kn - 0.001, along=lx + z)
    # Gesaesstaschen, Bund, Guertelschlaufen
    for sx in (-1, 1):
        d = np.where(y > 0.07, rect_dist(x - sx * 0.082, z - 0.955, 0.055, 0.055), 1.0)
        c.stitch(d + 0.003, along=x + z)
    c.seam(np.where(z > 1.0, z - 1.042, 1.0))
    # Schmutz: Knie, Unterschenkel, Saum, Gesaess
    am = (0.10 + 0.62 * gauss(z, 0.50, 0.075) * (y < -0.025) + 0.55 * sstep(0.46, 0.17, z)
          + 0.22 * gauss(z, 0.9, 0.08) * (y > 0.05) + 0.18 * gauss(z, 0.66, 0.1))
    dirt(c, am)
    dirt(c, 0.45 * sstep(0.30, 0.18, z), color=(0.085, 0.062, 0.042), seed=66)
    # dunkle Flecken (Fett, Naesse)
    stain = sstep(0.30, 0.62, vnoise(P * (1, 1, 0.55), 0.075, 34) + 0.5 * vnoise(P, 0.022, 35) + 0.3 * vnoise(P, 0.007, 36))
    c.shade(stain, 0.84)
    scuffs(c, gauss(z, 0.50, 0.08) * (y < -0.02) + 0.15, 0.4, (0.60, 0.57, 0.50))


def _local(R):
    return R.l[:, 0] - R.cx, R.l[:, 1] - R.cy


def paint_gear(c):
    R = c.R
    P = R.p
    n = len(R.i)
    u, v = _local(R)
    ny = Cloth('Fabric030', R, 0.075)
    allm = np.ones(n, bool)
    c.cloth(allm, ny, (0.34, 0.34, 0.31), strength=1.0, rough=0.82, contrast=0.8)
    c.shade(allm, 1 + 0.12 * vnoise(P, 0.09, 41) + 0.06 * vnoise(P, 0.025, 42))

    molle = R.where('molle|')
    pouch = R.where('pouch|', 'flap|', 'sack|')
    strap = R.where('strap|')
    poly = R.where('poly|')
    metal = R.where('metal|')
    helm = R.where('helmet|')
    knee = R.where('knee|')
    leather = R.where('leather|')
    head = R.where('headset|')
    face = R.where(ends=('_front',)) | (R.where('molle|backpack') & R.where(ends=('_back',))) | \
        (R.where('molle|plate_b') & R.where(ends=('_back',))) | (R.where('molle|backpack') & R.where(ends=('_left', '_right'))) | \
        (R.where('molle|cummer'))
    # MOLLE-Gurtbaender: 25 mm breit alle 50 mm, Riegel alle 38 mm
    mm = molle & face
    cum = R.where('molle|cummer')
    zz = np.where(cum, P[:, 2] - 1.158, v + 0.0)
    uu = np.where(cum, P[:, 1] + P[:, 0], u)
    row = np.mod(zz + 0.004, 0.048) - 0.024
    web = sstep(0.0135, 0.0115, np.abs(row)) * mm * sstep(0.004, 0.012, np.where(cum, 1.0, R.edge))
    c.shade(web, 1.14)
    c.height += web * 0.0022
    tack = np.mod(uu + 0.019, 0.038) - 0.019
    bar = gauss(tack, 0, 0.0022) * web
    c.height -= bar * 0.0018
    c.shade(bar, 0.62)
    c.shade(gauss(np.abs(row), 0.0145, 0.0022) * mm, 0.62)
    c.detail[web > 0.5] = c.detail[web > 0.5][:, ::-1] * 1.2
    # Kantenband und Steppnaehte an Platten und Taschen
    flat = (molle | pouch) & ~cum
    c.stitch(np.where(flat, R.edge - 0.010, 1.0), along=u + v)
    bind = sstep(0.0075, 0.004, np.where(flat, R.edge, 1.0))
    c.shade(bind, 0.72)
    c.height += bind * 0.0006
    pf = R.where('pouch|mag') & R.where(ends=('_front',))
    c.stitch(np.where(pf, np.abs(u) - 0.022, 1.0), along=v)
    band_ = pf * sstep(0.016, 0.013, np.abs(v + 0.012))
    c.shade(band_, 0.7)
    c.height += band_ * 0.0016
    fl = R.where('flap|') & R.where(ends=('_front',))
    snap = sstep(0.0095, 0.007, np.where(fl, np.hypot(u, v + 0.008), 1.0))
    c.tint(snap, (0.06, 0.06, 0.055), rough=0.35)
    c.height += snap * 0.0022
    tab = R.where('pouch|admin') & R.where(ends=('_front',))
    velc = np.where(tab, rect_dist(u + 0.025, v - 0.002, 0.040, 0.022), 1.0)
    ins = sstep(0.001, -0.001, velc)
    c.tint(ins, (0.20, 0.20, 0.17), rough=1.0)
    c.height += ins * (0.0012 + 0.0007 * vnoise(P, 0.0035, 43))
    c.stitch(velc + 0.0028, along=u + v)
    zipm = R.where('pouch|admin', 'pouch|util', 'pouch|rear', 'pouch|ifak') & ~R.where(ends=('_back',))
    zl = np.where(zipm & (P[:, 2] > 0), v - R.hh * 0.45, 1.0)
    c.tint(gauss(zl, 0, 0.0028) * (0.4 + 0.6 * (np.mod(u / 0.004, 1) < 0.5)), (0.025, 0.025, 0.025), rough=0.4)
    c.height -= gauss(zl, 0, 0.004) * 0.0008
    # Sanitaetstasche nur mit schlichtem Klettstreifen (kein Rotes Kreuz, das Zeichen ist geschuetzt)
    tag = R.where('pouch|ifak') & R.where(ends=('_right',)) & (np.abs(u) < 0.025) & (np.abs(v + 0.008) < 0.008)
    c.tint(tag * 0.75, (0.30, 0.055, 0.04))
    # Riemen und Gurte: dichtere Webung, Randnaehte
    c.stitch(np.where(strap, R.edge - 0.0045, 1.0), along=R.l[:, 1])
    ribs = strap * (0.5 + 0.5 * np.cos(R.l[:, 0] / 0.004 * math.tau))
    c.height += ribs * 0.00035
    c.shade(strap, 0.88)
    belt = R.where('strap|belt')
    c.shade(belt, 0.7)
    c.shade(R.where('strap|chin'), 0.45)
    # Hartplastik, Metall, Leder
    c.fill(poly, (0.062, 0.062, 0.060), rough=0.46)
    c.detail[poly] *= 0.08
    c.fill(metal, (0.12, 0.12, 0.115), rough=0.38, metal=0.75)
    c.detail[metal] *= 0.05
    lt = Cloth('Leather031', R, 0.14)
    c.cloth(leather, lt, (0.085, 0.075, 0.062), strength=1.2, rough=0.55)
    c.stitch(np.where(leather, R.edge - 0.006, 1.0), along=u + v)
    c.fill(head, (0.105, 0.115, 0.085), rough=0.5)
    c.detail[head] *= 0.1
    c.height += head * (-0.0012 * gauss(R.edge, 0.008, 0.0025))
    lid = R.where('poly|cuplid')
    c.fill(lid, (0.075, 0.082, 0.062), rough=0.45)
    antenna = R.where('poly|antenna')
    c.fill(antenna, (0.03, 0.03, 0.03), rough=0.6)
    mag = R.where('poly|magtop')
    c.fill(mag, (0.045, 0.045, 0.048), rough=0.35, metal=0.6)
    c.height -= mag * 0.0012 * gauss(np.mod(v, 0.018) - 0.009, 0, 0.003)
    # Funkgeraet: Lautsprechergitter, Display, gruene LED
    rd = R.where('poly|radio')
    grill = rd * sstep(0.001, 0.0, rect_dist(u, v + 0.008, 0.022, 0.015)) * (np.mod(v / 0.0055, 1) < 0.45)
    c.height -= grill * 0.0014
    c.shade(grill, 0.35)
    # Knieschoner: harte Kappe mit Naht zum Polster
    c.fill(knee, (0.12, 0.12, 0.105), rough=0.5)
    c.detail[knee] *= 0.15
    ku = R.l[:, 0] - R.cx
    kr = np.where(knee, rect_dist(P[:, 0] - np.sign(P[:, 0]) * 0.108, P[:, 2] - 0.512, 0.043, 0.056) - 0.004, 1.0)
    c.height += knee * (0.002 * sstep(0.003, -0.003, kr) - 0.0012 * gauss(kr, 0.004, 0.002))
    c.shade(knee * sstep(0.0, 0.006, kr), 0.55)
    for k in (-0.022, 0.0, 0.022):
        c.height -= knee * 0.0014 * gauss(P[:, 2] - 0.512 - k, 0, 0.0028) * (kr < -0.008)
    scuffs(c, knee * 1.0, 0.8, (0.34, 0.32, 0.27), seed=72)
    # Helm: Stoffbezug in Camo, Klett, Gummizug
    hv = np.array((0.36, 0.36, 0.33)) * camo(P, seed=80)
    hc = Cloth('Fabric061', R, 0.09)
    c.cloth(helm, hc, hv, strength=0.9, rough=0.88, contrast=0.5)
    c.stitch(np.where(helm, np.abs(P[:, 0]) - 0.036, 1.0), along=P[:, 1] + P[:, 2])
    c.seam(np.where(helm, P[:, 2] - 1.752, 1.0), tone=0.75)
    for sx in (-1, 1):
        vr = np.where(helm & (P[:, 0] * sx > 0.05), rect_dist(P[:, 1] - 0.032, P[:, 2] - 1.772, 0.030, 0.020), 1.0)
        m = sstep(0.0015, -0.0015, vr)
        c.tint(m, (0.20, 0.19, 0.15), rough=1.0)
        c.height += m * (0.001 + 0.0006 * vnoise(P, 0.0035, 44))
        c.stitch(vr + 0.003, along=P[:, 1] + P[:, 2])
    elastic = helm * sstep(0.007, 0.004, np.abs(P[:, 2] - 1.793 + 0.12 * (P[:, 1] - 0.006) ** 2))
    c.tint(elastic * 0.85, (0.05, 0.05, 0.045))
    c.height += elastic * 0.0016
    rimz = helm * sstep(0.006, 0.002, np.abs(R.l[:, 1] - (R.cy - R.hh)))
    c.fill(rimz > 0.5, (0.05, 0.05, 0.048), rough=0.5)
    # Falten im Taschenstoff
    sack = R.where('sack|')
    c.height += sack * 0.004 * vnoise(P * (1, 1, 2.2), 0.04, 45) + pouch * 0.0012 * vnoise(P, 0.03, 46)
    # Gebrauchsspuren und Staub
    edgewear = sstep(0.009, 0.001, R.edge) * (molle | pouch | poly | metal | head)
    c.tint(edgewear * sstep(-0.1, 0.5, vnoise(P, 0.02, 47)) * 0.45, (0.42, 0.40, 0.34))
    up = np.clip(R.n[:, 2], 0, 1)
    am = 0.07 + 0.30 * up + 0.2 * sstep(1.1, 0.85, P[:, 2]) + 0.4 * knee
    dirt(c, am, seed=62)


def paint_boots(c):
    R = c.R
    P = R.p
    n = len(R.i)
    x, y, z = P[:, 0], P[:, 1], P[:, 2]
    u, v = _local(R)
    upper = R.where('upper', 'cap', 'shaft')
    sole = R.where('sole', 'tread', 'welt')
    boot = upper | sole
    glove = R.where('back', 'palm', 'cuff')
    guard = R.where('poly|')
    lt = Cloth('Leather031', R, 0.16)
    c.cloth(upper, lt, (0.078, 0.064, 0.052), strength=1.4, rough=0.6, contrast=0.8)
    ax = np.abs(x) - 0.119
    # Nylonschaft mit Lederbesatz
    ny = Cloth('Fabric030', R, 0.06)
    nyl = upper & (((R.where('shaft')) & (z > 0.115) & (z < 0.200) & (y > -0.02)) | ((z > 0.075) & (z < 0.118) & (np.abs(y + 0.01) < 0.03)))
    c.cloth(nyl, ny, (0.068, 0.058, 0.047), strength=1.0, rough=0.85)
    c.stitch(np.where(upper, z - 0.200, 1.0), along=x + y)
    c.stitch(np.where(upper, z - 0.115, 1.0), along=x + y)
    c.stitch(np.where(upper & (y < -0.09), y + 0.150 + 6.0 * ax * ax, 1.0), along=x)
    c.stitch(np.where(upper & (y > 0.03), z - 0.075 - (y - 0.05) * 0.2, 1.0), along=y)
    collar = upper * sstep(0.203, 0.206, z)
    c.height += collar * 0.0025
    c.shade(collar, 0.7)
    # Schnuerung vorn: Zunge, Oesen, gekreuzte Baender
    lacing = upper & (np.abs(ax) < 0.030) & (y < 0.0) & ((y > -0.115) | (z > 0.1))
    t = np.where(z > 0.10, z, 0.10 - (y + 0.045) * 0.75)       # Laufkoordinate der Schnuerung
    ll = np.where(R.where('shaft'), (y < -0.025) & (np.abs(ax) < 0.030), lacing & ~R.where('shaft'))
    ll = ll & upper & (t > 0.07) & (t < 0.2)
    c.shade(ll, 0.62)
    for sgn in (-1, 1):
        d = np.mod(t + sgn * ax * 0.42, 0.027) - 0.0135
        lace = sstep(0.0036, 0.0022, np.abs(d)) * ll * (np.abs(ax) < 0.024)
        c.tint(lace, (0.045, 0.042, 0.038), rough=0.8)
        c.height += lace * 0.0022
    eye = np.hypot(np.abs(ax) - 0.0255, np.mod(t + 0.0105, 0.027) - 0.0135)
    em = sstep(0.0048, 0.0032, eye) * (ll | (upper & (np.abs(ax) < 0.034) & (y < -0.025) & (t > 0.07) & (t < 0.2)))
    c.tint(em, (0.16, 0.15, 0.13), rough=0.35)
    c.height += em * 0.0012
    # Sohle: Gummi mit Rand und Profil
    c.fill(sole, (0.04, 0.037, 0.033), rough=0.8)
    c.detail[sole] = 0
    tread = R.where('tread')
    c.height += tread * 0.004 * (np.mod(y / 0.022 + np.abs(ax) * 18, 1) < 0.55)
    welt = R.where('sole')
    c.height -= welt * 0.0016 * gauss(z - 0.019, 0, 0.0022)
    c.height += welt * 0.0012 * (np.mod((x + y) / 0.009, 1) < 0.5) * sstep(0.012, 0.008, z)
    c.tint(welt * sstep(0.022, 0.026, z) * 0.8, (0.09, 0.075, 0.055))
    # Handschuhe: Ruecken Gewebe, Innenflaeche Leder
    gl_back = R.where('back')
    gl_palm = R.where('palm')
    cuff = R.where('cuff')
    gny = Cloth('Fabric030', R, 0.05)
    c.cloth(gl_back, gny, (0.085, 0.085, 0.078), strength=1.0, rough=0.85)
    glt = Cloth('Leather031', R, 0.1)
    c.cloth(gl_palm, glt, (0.12, 0.102, 0.08), strength=1.0, rough=0.6)
    c.cloth(cuff, gny, (0.07, 0.07, 0.065), strength=1.0, rough=0.85)
    strapm = cuff * sstep(0.013, 0.010, np.abs(v + 0.006))
    c.shade(strapm, 0.7)
    c.height += strapm * 0.0017
    c.stitch(np.where(cuff, np.abs(v + 0.006) - 0.0085, 1.0), along=u)
    seams = vnoise(P, 0.014, 52)
    c.stitch(np.where(gl_back | gl_palm, seams, 1.0) * 0.012, along=x + z, depth=0.0006)
    c.height += (gl_back | gl_palm) * 0.0007 * vnoise(P, 0.006, 53)
    # Knoechelschutz
    c.fill(guard, (0.075, 0.075, 0.070), rough=0.5)
    c.detail[guard] = 0
    scuffs(c, guard * 1.0, 0.7, (0.3, 0.28, 0.24), seed=75)
    # Abrieb und Schmutz
    scuffs(c, upper * (sstep(-0.12, -0.19, y) + 0.35 * sstep(0.05, 0.08, y) + 0.12), 0.7, (0.27, 0.22, 0.16), seed=76)
    am = boot * (0.22 + 0.6 * sstep(0.095, 0.02, z) + 0.2 * np.clip(R.n[:, 2], 0, 1) * sstep(-0.05, -0.12, y)) + glove * 0.10 + guard * 0.12
    dirt(c, am * 0.85, color=(0.15, 0.12, 0.085), seed=63)


def paint_rifle(c):
    R = c.R
    P = R.p
    n = len(R.i)
    allm = np.ones(n, bool)
    u, v = _local(R)
    base = os.path.join(RAW, 'Metal038', 'x', 'Metal038_1K-JPG_')
    muv = np.stack((P[:, 1], P[:, 2] + P[:, 0]), axis=1) / 0.35
    mcol = load(base + 'Color.jpg', srgb=True) @ np.array((0.2126, 0.7152, 0.0722))
    mv = mip_sample((mcol / mcol.mean())[:, :, None], muv, R.mpp, 0.35)[:, 0]
    mr = mip_sample(load(base + 'Roughness.jpg'), muv, R.mpp, 0.35)[:, 0]
    c.col[:] = np.array((0.052, 0.052, 0.055)) * (1 + (mv - 1) * 0.9)[:, None]
    c.rough[:] = np.clip(0.42 + (mr - mr.mean()) * 1.2, 0.2, 0.8)
    c.metal[:] = 0.82
    c.shade(allm, 1 + 0.25 * vnoise(P, 0.04, 90))
    wood = R.where('wood|')
    wbase = os.path.join(RAW, 'Wood049', 'x', 'Wood049_1K-JPG_')
    wuv = np.stack((P[:, 1] / 0.42, (P[:, 2] + 0.55 * P[:, 0] + 0.006 * vnoise(P, 0.07, 91)) / 0.16), axis=1)
    wcol = mip_sample(load(wbase + 'Color.jpg', srgb=True), wuv, R.mpp, 0.3)
    c.col[wood] = (wcol * np.array((0.80, 0.46, 0.30)))[wood]
    c.rough[wood] = 0.42
    c.metal[wood] = 0
    c.height -= wood * 0.00025 * np.clip(1 - wcol @ np.array((3.0, 3.0, 3.0)), 0, 1)
    # Rillen im Handschutz, Griffriffelung, Magazinsicken
    hg = R.where('wood|handguard')
    c.height -= hg * 0.0022 * gauss(P[:, 2] - 0.022, 0, 0.0035) * sstep(0.215, 0.23, P[:, 1]) * sstep(0.345, 0.33, P[:, 1])
    up = R.where('wood|upper')
    for yy in (0.250, 0.275, 0.300, 0.325):
        slot = up * sstep(0.001, -0.001, rect_dist(P[:, 1] - yy, P[:, 2] - 0.072, 0.0085, 0.0035))
        c.tint(slot, (0.006, 0.005, 0.004), rough=0.9)
        c.height -= slot * 0.003
    grip = R.where('bakelite|')
    c.fill(grip, (0.075, 0.030, 0.016), rough=0.36)
    c.shade(grip, 1 + 0.5 * vnoise(P, 0.012, 92))
    c.height += grip * 0.0005 * (np.mod((P[:, 2] + 0.35 * P[:, 1]) / 0.008, 1) < 0.5) * sstep(-0.012, -0.022, P[:, 2])
    mag = R.where('mag|')
    c.col[mag] *= 1.15
    c.rough[mag] = np.clip(c.rough[mag] - 0.04, 0.2, 1)
    for k in (-0.018, 0.0, 0.018):
        d = np.abs(P[:, 1] - (0.104 + 1.6 * np.clip(-P[:, 2], 0, 0.2) ** 2 + 0.10 * np.clip(-P[:, 2], 0, 0.2)) - k)
        rib = mag * (np.abs(P[:, 0]) > 0.011) * sstep(0.0045, 0.0015, d) * sstep(-0.01, -0.03, P[:, 2]) * sstep(-0.20, -0.17, P[:, 2])
        c.height += rib * 0.0016
    cover = R.where('steel|cover')
    c.height += cover * 0.0012 * gauss(np.mod(P[:, 1] + 0.01, 0.045) - 0.022, 0, 0.004) * sstep(-0.02, 0.0, P[:, 1])
    # Kantenabrieb: blankes Metall, helles Holz
    wearn = sstep(-0.05, 0.45, vnoise(P, 0.03, 93) + 0.5 * vnoise(P, 0.008, 94))
    e = sstep(0.0042, 0.0006, R.edge) * wearn
    steel = ~(wood | grip)
    c.tint(e * steel * 0.8, (0.27, 0.255, 0.235), rough=0.3)
    c.tint(e * wood * 0.55, (0.30, 0.17, 0.085))
    scuffs(c, allm * 0.5, 0.5, (0.19, 0.17, 0.15), seed=95)
    brake = R.where('steel|brake')
    c.shade(brake * sstep(0.54, 0.575, P[:, 1]), 0.45)
    dirt(c, np.full(n, 0.06) + 0.12 * wood, color=(0.12, 0.095, 0.07), seed=64)
    c.metal[c.rough > 0.9] *= 0.3


PAINTERS = {'mat_outfit': paint_outfit, 'mat_pants': paint_pants, 'mat_gear': paint_gear,
            'mat_boots': paint_boots, 'mat_rifle': paint_rifle}


# =========================================================================== Bake
def setup_cycles():
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    try:
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for dev in prefs.devices:
            dev.use = True
        sc.cycles.device = 'GPU'
    except Exception as err:                    # CPU reicht auch
        print('GPU-Bake nicht verfuegbar:', err)
    sc.cycles.samples = 64
    sc.render.bake.margin = 0
    if sc.world is None:
        sc.world = bpy.data.worlds.new('w')
    sc.world.light_settings.distance = 0.16


def _target(obj, img):
    mat = bpy.data.materials.new('bake_tmp')
    mat.use_nodes = True
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = img
    mat.node_tree.nodes.active = node
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    for p in obj.data.polygons:
        p.material_index = 0


def bake(kind, jobs, size, name):
    """jobs: [(lp_obj, hp_obj | None, extrusion)]. Liefert (rgb, alpha) als numpy."""
    img = bpy.data.images.new(name, size, size, alpha=True, float_buffer=True)
    img.colorspace_settings.name = 'Non-Color'
    img.generated_color = (0.5, 0.5, 1.0, 0.0) if kind == 'NORMAL' else (1, 1, 1, 0)
    px = np.zeros(size * size * 4, np.float32)
    for lp, hp, ext in jobs:
        _target(lp, img)
        bpy.ops.object.select_all(action='DESELECT')
        lp.hide_render = False
        lp.select_set(True)
        bpy.context.view_layer.objects.active = lp
        kw = dict(type=kind, use_clear=False, margin=0)
        if hp is not None:
            hp.hide_render = False
            hp.select_set(True)
            kw.update(use_selected_to_active=True, cage_extrusion=ext, max_ray_distance=ext * 2.5)
        bpy.ops.object.bake(**kw)
        lp.hide_render = True
    img.pixels.foreach_get(px)
    a = px.reshape(size, size, 4).astype(np.float64)
    bpy.data.images.remove(img)
    return a[:, :, :3], a[:, :, 3]


# =========================================================================== Zusammensetzen
def dilate(a, mask, steps=10):
    a = a.copy()
    m = mask.copy()
    for _ in range(steps):
        acc = np.zeros_like(a)
        cnt = np.zeros(m.shape)
        for ax, sh in ((0, 1), (0, -1), (1, 1), (1, -1)):
            mm = np.roll(m, sh, axis=ax)
            acc += np.roll(a, sh, axis=ax) * mm[:, :, None]
            cnt += mm
        new = (~m) & (cnt > 0)
        a[new] = acc[new] / cnt[new][:, None]
        m = m | new
    return a, m


def save_image(name, arr, srgb):
    size_h, size_w = arr.shape[:2]
    img = bpy.data.images.new(name, size_w, size_h, alpha=False)
    img.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    rgba = np.ones((size_h, size_w, 4), np.float32)
    rgba[:, :, :3] = np.clip(arr, 0, 1)
    img.pixels.foreach_set(rgba.ravel())
    path = os.path.join(WORK, 'tex', name + '.png')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)
    out = bpy.data.images.load(path, check_existing=False)
    out.name = name
    out.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    return out


def compose(mat, R, nbake, abake):
    """Bemalen und mit Bake-Ergebnissen verrechnen. Liefert (basecolor, normal, orm)."""
    c = Canvas(R)
    PAINTERS[mat](c)
    size = R.size
    m = R.mask
    if abake is not None:
        rgb, alpha = abake
        ao = rgb[:, :, :1].copy()
        got = (alpha > 0.5)[:, :, None]
        ao, am = dilate(np.where(got, ao, 1.0), got[:, :, 0], 6)
        ao[~am] = 1
        ao = _blur(ao[:, :, 0])[m]
    else:
        ao = np.ones(len(R.i))
    ao = np.clip(ao, 0, 1)
    if mat in ('mat_outfit', 'mat_pants'):
        ao = 1 - (1 - ao) * 0.65
    if nbake is not None:
        rgb, alpha = nbake
        got = alpha > 0.5
        nb, gm = dilate(np.where(got[:, :, None], rgb, np.array((0.5, 0.5, 1.0))), got, 6)
        nb[~gm] = (0.5, 0.5, 1.0)
        nb = nb[m] * 2 - 1
    else:
        nb = np.tile((0.0, 0.0, 1.0), (len(R.i), 1))
    hn = R.grad_normal(c.height)
    hl = np.linalg.norm(hn, axis=1, keepdims=True)
    hn = hn / np.maximum(1.0, hl / 1.6)
    xy = nb[:, :2] / np.maximum(nb[:, 2:3], 0.35) + hn + c.detail * 0.85
    nrm = np.concatenate((xy, np.ones((len(xy), 1))), axis=1)
    nrm /= np.linalg.norm(nrm, axis=1, keepdims=True)
    # AO in die Grundfarbe teilweise einrechnen (wirkt auch im Direktlicht)
    col = c.col * (0.45 + 0.55 * ao)[:, None]
    hgt_ao = np.clip(1 + c.height / 0.012, 0.8, 1.05)
    col *= hgt_ao[:, None]

    def full(values, bg):
        a = np.empty((size, size, values.shape[1]))
        a[:] = bg
        a[m] = values
        a, _ = dilate(a, m, 12)
        return a

    base = full(to_srgb(col), to_srgb(col.mean(axis=0)))
    normal = full(nrm * 0.5 + 0.5, (0.5, 0.5, 1.0))
    orm = full(np.stack((ao, np.clip(c.rough, 0.04, 1), np.clip(c.metal, 0, 1)), axis=1), (1.0, 0.9, 0.0))
    return base, normal, orm


def _blur(a):
    k = (a + np.roll(a, 1, 0) + np.roll(a, -1, 0) + np.roll(a, 1, 1) + np.roll(a, -1, 1)) / 5
    return (k + np.roll(k, 1, 0) + np.roll(k, -1, 0) + np.roll(k, 1, 1) + np.roll(k, -1, 1)) / 5


# =========================================================================== Material
def _gltf_group():
    g = bpy.data.node_groups.get('glTF Material Output')
    if g is None:
        g = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
        g.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    return g


def pbr_material(name, base, normal, orm, factor, metal=True):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    mat.use_backface_culling = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    def tex(img):
        node = nt.nodes.new('ShaderNodeTexImage')
        node.image = img
        return node
    tb = tex(base)
    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    mix.blend_type = 'MULTIPLY'
    mix.inputs[0].default_value = 1.0
    nt.links.new(tb.outputs['Color'], mix.inputs[6])
    mix.inputs[7].default_value = (factor[0], factor[1], factor[2], 1.0)
    nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
    tn = tex(normal)
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    to = tex(orm)
    sep = nt.nodes.new('ShaderNodeSeparateColor')
    nt.links.new(to.outputs['Color'], sep.inputs['Color'])
    nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
    if metal:
        nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])
    else:
        bsdf.inputs['Metallic'].default_value = 0.0
    grp = nt.nodes.new('ShaderNodeGroup')
    grp.node_tree = _gltf_group()
    nt.links.new(sep.outputs['Red'], grp.inputs['Occlusion'])
    return mat
