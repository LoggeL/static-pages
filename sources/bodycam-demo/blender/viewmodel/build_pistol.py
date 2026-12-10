# Kompakte Pistole (eigenes Design) und Huelsen. mm, +Y = Muendung, Ursprung oben hinten am Griff.
import math
from mathutils import Vector
from vm_lib import *
from build_rifle import pin, hex_screw

PBZ = 32.0             # Laufachse
PSIGHT = 51.2          # Zielachse (Oberkante Korn / Kimme)
GRIP_ANG = 18.5        # Grad
PEYE_Y = -430.0        # Augpunkt beim Zielen


def gyc(z):
    """Mittellinie des Griffs (y) in Hoehe z."""
    return -3.0 + min(z, 4.0) * math.tan(math.radians(GRIP_ANG))


def slide(p):
    parts = []
    sec = [(-12.8, 20.6), (-12.0, 19.8), (12.0, 19.8), (12.8, 20.6), (12.8, 38.2), (10.6, 43.0), (8.2, 45.2),
           (-8.2, 45.2), (-10.6, 43.0), (-12.8, 38.2)]
    sl = prism('slide', sec, 'Y', -29, 147)
    # Muendungsoeffnung, Federfuehrung, Innenraum
    boolean(sl, cyl('sbore', (0, 120, PBZ), (0, 160, PBZ), 6.7, seg=32))
    boolean(sl, cyl('sguide', (0, 135, 23.2), (0, 160, 23.2), 3.7, seg=20))
    boolean(sl, box('chamber', -8.4, 8.4, 24, 74, 19, 43.6))
    boolean(sl, prism('eject', rounded_rect(40, 17, 3, n=3, cx=46, cy=48), 'X', 0.0, 30))
    boolean(sl, box('ejecttop', -2.5, 30, 26, 66, 39.5, 60))
    # Griffrillen hinten und vorn
    for s in (-1, 1):
        for k in range(7):
            c = prism(f'ser{s}{k}', [(-23 + k * 4.3, 17), (-21.2 + k * 4.3, 17), (-17.2 + k * 4.3, 40),
                                     (-19.0 + k * 4.3, 40)], 'X', *((11.7, 20) if s > 0 else (-20, -11.7)))
            boolean(sl, c)
        for k in range(5):
            c = prism(f'fser{s}{k}', [(112 + k * 4.3, 17), (113.8 + k * 4.3, 17), (117.8 + k * 4.3, 40),
                                      (116 + k * 4.3, 40)], 'X', *((11.7, 20) if s > 0 else (-20, -11.7)))
            boolean(sl, c)
        # Zierfasen vorne
        boolean(sl, prism(f'ch{s}', [(s * 9.4, 50), (s * 15, 36.5), (s * 15, 50)], 'Y', 136, 160))
    parts.append(finish(sl, p, STEEL_DK, wear=1.0, bevel=0.55))
    plate = prism('slideplate', rounded_rect(20, 20, 3, n=4, cx=0, cy=31.5), 'Y', -30.2, -28.8)
    parts.append(finish(plate, p, POLYMER, wear=0.6, bevel=0.5, segs=1))
    # Auszieher
    ex = prism('extractor', [(4, 29), (23, 30), (24, 35), (6, 34.5)], 'X', 12.0, 13.5)
    parts.append(finish(ex, p, PARKER, wear=1.0, bevel=0.4, segs=1))
    # Korn
    front = prism('fsight', [(133, 44.8), (142, 44.8), (141, PSIGHT), (136.5, PSIGHT)], 'X', -1.75, 1.75)
    parts.append(finish(front, p, PARKER, wear=0.9, bevel=0.3, segs=1))
    fdot = cyl('fdot', (0, 136.9, 48.9), (0, 137.9, 48.9), 0.95, seg=14)
    parts.append(finish(fdot, p, PAINT_WHITE, wear=0.0, bevel=0))
    # Kimme
    rear = prism('rsight', [(-24, 44.8), (-11, 44.8), (-13.5, PSIGHT), (-21.5, PSIGHT)], 'X', -8.4, 8.4)
    boolean(rear, box('notch', -1.9, 1.9, -30, -5, 47.2, 60))
    parts.append(finish(rear, p, PARKER, wear=1.0, bevel=0.45))
    for s in (-1, 1):
        d = cyl(f'rdot{s}', (s * 4.2, -22.8, 48.7), (s * 4.2, -22.1, 48.7), 0.85, seg=12)
        transform(d, loc=(0, 0, 0))
        parts.append(finish(d, p, PAINT_WHITE, wear=0.0, bevel=0))
    return parts


def barrel(p):
    parts = []
    hood = box('hood', -8.0, 8.0, 27, 70, 24.5, 44.6)
    parts.append(finish(hood, p, BOLT, wear=0.9, bevel=0.9))
    tube = lathe('pbarrel', [(66, 0), (66, 6.4), (143, 6.4), (144.5, 6.2), (148.5, 6.2), (149.2, 5.6),
                             (149.2, 4.55), (136, 4.55), (136, 0)], seg=40, center=(0, 0, PBZ))
    parts.append(finish(tube, p, BOLT, wear=0.9, bevel=0.35, segs=1))
    bore = cyl('pbore', (0, 135.8, PBZ), (0, 137, PBZ), 4.6, seg=24)
    parts.append(finish(bore, p, INNER, wear=0.0, bevel=0))
    guide = lathe('guide', [(130, 0), (130, 3.4), (146.2, 3.4), (146.8, 2.6), (146.8, 0)], seg=20,
                  center=(0, 0, 23.2))
    parts.append(finish(guide, p, STEEL_DK, wear=0.8, bevel=0.3, segs=1))
    return parts


def frame(p):
    parts = []
    dust = prism('dustcover', [(-30, 20), (146, 20), (146, 14), (140, 6.5), (76, 5), (26, 3), (-14, 6),
                               (-30, 14)], 'X', -13.3, 13.3)
    boolean(dust, box('fchan', -9.5, 9.5, -10, 160, 17, 30))
    parts.append(finish(dust, p, POLYMER, wear=0.8, pattern=PAT_MOLD, bevel=1.1))
    # Schiene unter dem Lauf
    for k in range(5):
        t = prism(f'prail{k}', [(-10.2, 5.8), (10.2, 5.8), (10.2, 3.2), (8, 1.4), (-8, 1.4), (-10.2, 3.2)], 'Y',
                  86 + k * 10, 90.8 + k * 10)
        parts.append(finish(t, p, POLYMER, wear=1.0, pattern=PAT_MOLD, bevel=0.35, segs=1))
    # Griff
    rings = []
    levels = [12, 5, -3, -13, -26, -40, -54, -68, -77, -80]
    depth = [44, 48, 49, 48, 48.5, 49.5, 50.5, 52, 54, 53]
    width = [25, 27, 28.5, 29.5, 30, 30.2, 30.2, 30.6, 31.6, 30.4]
    for z, d, w in zip(levels, depth, width):
        yc = gyc(z)
        ring = []
        n = 44
        for i in range(n):
            a = 2 * math.pi * i / n
            c, s = math.cos(a), math.sin(a)
            x = w / 2 * math.copysign(abs(c) ** 0.6, c)
            y = d / 2 * math.copysign(abs(s) ** 0.7, s)
            if s > 0:
                y += 1.8 * math.exp(-((z + 14) / 6.0) ** 2) * s
            ring.append((x, yc + y, z))
        rings.append(ring)
    grip = loft('pgrip', rings)
    boolean(grip, loft('magcut', [[(x, gyc(z) + y, z) for x, y in rounded_rect(23, 34.5, 6, n=3)]
                                  for z in (-100, -46, 4)]))
    parts.append(finish(grip, p, POLYMER, wear=0.8, pattern=PAT_GRIP_PISTOL, bevel=1.4, segs=2, sharp=55))
    beaver = prism('pbeaver', [(-16, 6), (-29, 8), (-38, 13), (-39, 17), (-31, 19.5), (-14, 20)], 'X', -9.8, 9.8)
    parts.append(finish(beaver, p, POLYMER, wear=0.7, pattern=PAT_MOLD, bevel=1.8, segs=3))
    flare = prism('flare', [(gyc(-80) - 27, -77.5), (gyc(-80) + 27, -77.5), (gyc(-84) + 28, -81.5),
                            (gyc(-84) - 28, -81.5)], 'X', -16.2, 16.2)
    boolean(flare, loft('magcut2', [[(x, gyc(z) + y, z) for x, y in rounded_rect(23, 34.5, 6, n=3)]
                                    for z in (-100, -60)]))
    parts.append(finish(flare, p, POLYMER, wear=1.0, pattern=PAT_MOLD, bevel=1.0))
    # Abzugsbuegel
    path = [(0, 20, -2), (0, 25, -14), (0, 33, -20.5), (0, 52, -21.5), (0, 66, -20.5), (0, 73, -14),
            (0, 77.5, -4), (0, 80, 7)]
    tg = sweep('ptg', path, [(-5, -2), (5, -2), (5.6, 0), (5, 2.2), (-5, 2.2), (-5.6, 0)], up=(1, 0, 0))
    parts.append(finish(tg, p, POLYMER, wear=1.0, pattern=PAT_MOLD, bevel=0.7, segs=1))
    # Bedienelemente links
    stop = prism('slidestop', [(8, 17.6), (36, 18.4), (45, 16), (44, 12.8), (28, 13), (18, 11.4), (8, 12.6)], 'X',
                 -15.2, -13.0)
    parts.append(finish(stop, p, STEEL_DK, wear=1.0, bevel=0.5, segs=1))
    for k in range(4):
        r = box(f'ssr{k}', -16.0, -14.8, 10 + k * 3, 11.4 + k * 3, 12.8, 17.8)
        parts.append(finish(r, p, STEEL_DK, wear=1.0, bevel=0.25, segs=1))
    for s in (-1, 1):
        td = box(f'takedown{s}', *((12.8, 14.4) if s > 0 else (-14.4, -12.8)), 55, 66, 11, 14.6)
        parts.append(finish(td, p, STEEL_DK, wear=1.0, bevel=0.6))
    btn = cyl('pmagbtn', (-11, gyc(-6) + 15, -6), (-17.0, gyc(-6) + 15, -6), 4.9, seg=24)
    parts.append(finish(btn, p, POLYMER, wear=1.0, pattern=PAT_CHECKER, bevel=1.0))
    parts += pin(p, 'ppin1', 62, 8.5, 13.2, r=2.4, proud=0.6)
    parts += pin(p, 'ppin2', 20, 10, 13.2, r=2.0, proud=0.6)
    parts += pin(p, 'ppin3', -8, 12, 13.2, r=2.0, proud=0.6)
    return parts


def ptrigger(p):
    t = prism('ptrigger', [(33.5, 9), (40.5, 9), (40, 0), (37.4, -8), (33, -15.5), (30.4, -14.6), (33, -8),
                           (34.4, -1)], 'X', -3.6, 3.6)
    a = finish(t, p, POLYMER, wear=0.8, bevel=0.9)
    blade = prism('pblade', [(36.8, 2), (39.8, 1), (36.6, -9), (34.0, -13.5), (33.4, -11), (35.6, -4)], 'X',
                  -1.2, 1.2)
    transform(blade, loc=(0, 1.3, 0))
    b = finish(blade, p, STEEL_DK, wear=1.0, bevel=0.4, segs=1)
    return [a, b]


def plight(p):
    parts = []
    body = prism('plbody', [(80, 1.8), (136, 1.8), (141, -2), (141, -16), (134, -20.5), (106, -20.5), (96, -13),
                            (80, -9)], 'X', -13.8, 13.8)
    boolean(body, cyl('plbore', (0, 128, -8.6), (0, 160, -8.6), 9.6, seg=32))
    parts.append(finish(body, p, ANODIZED, wear=1.0, bevel=1.4, segs=2))
    ring = lathe('plring', [(136, 9.6), (136, 12.4), (143, 12.4), (143.8, 11.4), (143.8, 9.8), (141, 9.4)],
                 seg=40, center=(0, 0, -8.6))
    parts.append(finish(ring, p, ANODIZED, wear=1.0, bevel=0.45))
    refl = lathe('plrefl', [(139.6, 9.6), (136, 7.6), (132, 5), (129.4, 2), (129.4, 0)], seg=40,
                 center=(0, 0, -8.6))
    if sum(f.normal.y for f in refl.data.polygons) < 0:
        refl.data.flip_normals()
    parts.append(finish(refl, p, REFLECTOR, wear=0.0, bevel=0, sharp=60, weighted=False))
    led = lathe('plled', [(129.4, 1.8), (130.4, 1.2), (130.6, 0)], seg=12, center=(0, 0, -8.6))
    parts.append(finish(led, p, BRASS, wear=0.0, bevel=0))
    for s in (-1, 1):
        pad = prism(f'plsw{s}', [(78, -2), (92, -3), (95, -12), (88, -14), (80, -11), (76, -6)], 'X',
                    *((13.6, 17.2) if s > 0 else (-17.2, -13.6)))
        parts.append(finish(pad, p, POLYMER, wear=0.9, pattern=PAT_CHECKER, bevel=1.1))
        parts.append(hex_screw(p, f'plsc{s}', (s * 13.8, 112, -4), (s, 0, 0), r=3.2, h=1.0))
    lens = lathe('plens', [(139.8, 9.4), (140.5, 6), (140.9, 0)], seg=40, center=(0, 0, -8.6))
    return parts, lens


def pmag(p):
    parts = []

    def ring(z, w, d, r, dz=0.0):
        return [(x, gyc(z) + y, z + dz) for x, y in rounded_rect(w, d, r, n=4)]

    body = loft('pmagbody', [ring(z, 22.0, 33.0, 6.5) for z in (9, -20, -50, -82)])
    boolean(body, loft('pmouth', [ring(z, 16, 27, 4) for z in (-8, 20)]))
    parts.append(finish(body, p, STEEL_DK, wear=1.0, bevel=0.5, segs=1))
    base = loft('pmagbase', [ring(-81.6, 28.6, 52, 8), ring(-85, 30.4, 54, 9), ring(-90, 30.4, 54, 9),
                             ring(-92, 27.4, 51, 8)])
    parts.append(finish(base, p, POLYMER, wear=1.0, pattern=PAT_MOLD, bevel=1.1))
    for s in (-1, 1):
        lip = prism(f'pmlip{s}', [(s * 6.4, 8), (s * 10.9, 8), (s * 10.2, 11.2), (s * 5.4, 12.4)], 'Y',
                    gyc(8) - 15, gyc(8) + 6)
        parts.append(finish(lip, p, STEEL_DK, wear=1.0, bevel=0.35, segs=1))
    case = lathe('pcase', [(-12, 0), (-12, 4.95), (-10.8, 4.95), (-10.5, 4.3), (-9.6, 4.3), (-9, 4.9), (7, 4.8),
                           (7.4, 4.55)], seg=20, center=(0, gyc(7) + 0.0, 7.2))
    parts.append(finish(case, p, BRASS, wear=0.3, bevel=0.2, segs=1))
    bullet = lathe('pbullet', [(7.2, 4.5), (10, 4.4), (13.5, 3.6), (16, 2.0), (17, 0)], seg=20,
                   center=(0, gyc(7), 7.2))
    parts.append(finish(bullet, p, COPPER, wear=0.2, bevel=0, sharp=60))
    return parts


def pmarkings():
    return [
        ('VP-9C', -1, 70, 31, 4.6, 'engrave'),
        ('9x19', -1, 92, 31, 3.8, 'engrave'),
        ('NR 5521-K', 1, 92, 29, 3.6, 'engrave'),
    ]


def casing(g, name, length, rim_r, base_r, body_r, shoulder_t, neck_r):
    h = length / 2
    if shoulder_t:
        prof = [(-h, 2.4), (-h, rim_r - 0.5), (-h + 0.35, rim_r), (-h + 1.25, rim_r), (-h + 1.5, rim_r - 0.8),
                (-h + 2.3, rim_r - 0.8), (-h + 3.0, base_r), (-h + shoulder_t, body_r),
                (-h + shoulder_t + 3.2, neck_r), (h - 0.15, neck_r), (h, neck_r - 0.18), (h - 0.15, neck_r - 0.35),
                (h - 8, neck_r - 0.4), (h - 8, 0)]
    else:
        prof = [(-h, 2.3), (-h, rim_r - 0.5), (-h + 0.35, rim_r), (-h + 1.1, rim_r), (-h + 1.35, rim_r - 0.75),
                (-h + 2.0, rim_r - 0.75), (-h + 2.7, base_r), (h - 0.2, body_r), (h, body_r - 0.15),
                (h - 0.2, body_r - 0.35), (h - 11, body_r - 0.5), (h - 11, 0)]
    c = lathe(name, prof, seg=18, center=(0, 0, 0))
    a = finish(c, g, BRASS, wear=0.6, bevel=0, sharp=40)
    pr = lathe(name + '_primer', [(-h + 0.5, 0), (-h + 0.12, 1.8), (-h + 0.15, 2.35), (-h + 0.5, 2.45)], seg=18,
               center=(0, 0, 0))
    b = finish(pr, g, BOLT, wear=0.3, bevel=0, sharp=40)
    return [a, b]


def build_casings(g):
    return {'casing_rifle': casing(g, 'c556', 44.7, 4.8, 4.78, 4.5, 36.2, 3.22),
            'casing_pistol': casing(g, 'c9', 19.15, 4.98, 4.96, 4.82, None, None)}


def build(p):
    sl = slide(p)
    bar = barrel(p)
    fr = frame(p)
    tr = ptrigger(p)
    light, lens = plight(p)
    mag = pmag(p)
    return {'body': bar + fr + light, 'slide': sl, 'mag': mag, 'trigger': tr, 'glass': [lens]}
