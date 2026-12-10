# Karabiner (AR-15-Bauart, eigenes Design). Masse in Millimetern, +Y = Muendung, Ursprung oben am Pistolengriff.
import math
from mathutils import Vector
from vm_lib import *

BZ = 55.0          # Laufachse
RAIL = 86.0        # Oberkante Schiene
SIGHT_Z = 124.0    # Zielachse der Optik
EYE_Y = -122.0     # Augpunkt beim Zielen


def rail(g, name, y0, y1, top=RAIL, x=0.0, mclass=ANODIZED, wear=1.0):
    """Picatinny-Schiene: Steg 9.9 mm, Zaehne 4.77 mm im Raster 10 mm."""
    base = prism(name + '_base', [(x - 7.8, top - 9), (x + 7.8, top - 9), (x + 7.8, top - 5.2),
                                  (x + 9.7, top - 3.0), (x - 9.7, top - 3.0), (x - 7.8, top - 5.2)], 'Y', y0, y1)
    out = [finish(base, g, mclass, wear=0.4, bevel=0.3, segs=1)]
    y = y0 + 0.4
    k = 0
    while y + 4.77 <= y1:
        t = prism(f'{name}_t{k}', [(x - 9.6, top - 3.1), (x + 9.6, top - 3.1), (x + 10.6, top - 2.1),
                                   (x + 10.6, top - 0.8), (x + 9.8, top), (x - 9.8, top), (x - 10.6, top - 0.8),
                                   (x - 10.6, top - 2.1)], 'Y', y, y + 4.77)
        out.append(finish(t, g, mclass, wear=wear, bevel=0.35, segs=2))
        y += 10.0
        k += 1
    return out


def pin(g, name, y, z, hw, r=4.6, proud=1.3, sides=(-1, 1), mclass=PARKER):
    out = []
    for s in sides:
        prof = [(0.0, r), (proud * 0.65, r), (proud, r - 0.8), (proud, 2.2), (proud - 0.7, 1.4), (proud - 0.7, 0)]
        p = lathe(f'{name}{s}', [(s * (hw - 0.2 + t), rr) for t, rr in prof], seg=24, axis='X',
                  center=(0, y, z))
        recalc_normals(p)
        out.append(finish(p, g, mclass, wear=0.8, bevel=0.2, segs=1))
    return out


def hex_screw(g, name, pos, normal, r=3.4, h=1.8, mclass=PARKER, wear=0.8):
    p = Vector(pos)
    n = Vector(normal).normalized()
    head = cyl(name, p - n * 1.0, p + n * h, r, seg=20)
    sock = cyl(name + 's', p + n * (h - 1.4), p + n * (h + 2), r * 0.52, seg=6)
    boolean(head, sock)
    return finish(head, g, mclass, wear=wear, bevel=0.22, segs=1)


def upper_receiver(a):
    parts = []
    sec = [(-11, 41), (11, 41), (14.2, 45.5), (15.2, 56), (14.4, 66), (11.5, 72.5), (8.6, 75), (8.2, 78.5),
           (-8.2, 78.5), (-8.6, 75), (-11.5, 72.5), (-14.4, 66), (-15.2, 56), (-14.2, 45.5)]
    up = prism('upper', sec, 'Y', -40, 160)
    # Schlossgang und Auswurffenster
    boolean(up, cyl('cav', (0, 30, BZ), (0, 170, BZ), 13.1, seg=40))
    port = prism('port', rounded_rect(70, 21.5, 5, n=4, cx=80, cy=57), 'X', 4, 40)
    boolean(up, port)
    # flache Vertiefung links (Gussform)
    boolean(up, prism('relief', rounded_rect(86, 11, 5, n=4, cx=78, cy=60), 'X', -40, -14.4))
    parts.append(finish(up, a, ANODIZED, wear=1.0, bevel=0.7))
    # Verstaerkungsrippe vorne/Laufmutter-Sitz
    nut = lathe('upper_nut', [(150, 15.6), (151.5, 17.2), (166, 17.2), (167, 16)], seg=40, center=(0, 0, BZ))
    parts.append(finish(nut, a, ANODIZED, bevel=0.5))
    # Rahmen ums Auswurffenster
    outer = prism('lip', rounded_rect(76, 27, 7, n=4, cx=80, cy=57), 'X', 13.2, 15.6)
    boolean(outer, prism('lipc', rounded_rect(70.2, 21.6, 5, n=4, cx=80, cy=57), 'X', 5, 30))
    parts.append(finish(outer, a, ANODIZED, wear=1.0, bevel=0.45))
    # offene Staubschutzklappe mit Scharnierstab
    cover = prism('dustcover', [(15.0, 45.2), (16.6, 44.8), (18.4, 40), (19.0, 33), (18.6, 25.5), (17.4, 24.8),
                                (17.4, 32), (16.8, 39), (15.4, 43.4)], 'Y', 42, 117)
    parts.append(finish(cover, a, PARKER, wear=0.7, bevel=0.35, segs=1))
    rib = prism('dustrib', rounded_rect(48, 8, 3.5, n=3, cx=80, cy=34), 'X', 18.4, 19.6)
    parts.append(finish(rib, a, PARKER, wear=0.6, bevel=0.4, segs=1))
    rod = cyl('hinge', (15.6, 36, 44.2), (15.6, 124, 44.2), 1.55, seg=12)
    parts.append(finish(rod, a, BOLT, wear=0.4, bevel=0.2, segs=1))
    for y in (38, 121):
        k = box(f'hk{y}', 13.8, 17.2, y - 2.5, y + 2.5, 41.6, 47)
        parts.append(finish(k, a, ANODIZED, bevel=0.5, segs=1))
    # Schliesshilfe
    boss = cyl('fa_boss', (9, 12, 58), (18.5, -8, 64.5), 9.2, seg=28)
    parts.append(finish(boss, a, ANODIZED, bevel=0.8))
    shaft = cyl('fa_shaft', (18.0, -7, 64.2), (21.5, -14.5, 66.6), 5.2, seg=20)
    parts.append(finish(shaft, a, PARKER, bevel=0.4, segs=1))
    cap = cyl('fa_cap', (21.0, -13.4, 66.3), (24.0, -19.8, 68.4), 7.6, seg=28, r1=6.6)
    boolean(cap, cyl('fa_d', (23.4, -18.6, 68.0), (26, -24, 70), 3.2, seg=16))
    parts.append(finish(cap, a, PARKER, wear=1.0, pattern=PAT_KNURL, bevel=0.5))
    # Huelsenabweiser
    defl = prism('deflector', [(12.5, 26), (19.5, 33), (21.0, 41), (14.0, 47.5), (12.5, 47)], 'Z', 49, 69)
    parts.append(finish(defl, a, ANODIZED, wear=1.0, bevel=1.4, segs=3))
    # Kerben und Pin links
    parts += pin(a, 'camstop', 120, 66, 14.2, r=2.6, proud=0.8, sides=(-1,))
    parts += rail(a, 'toprail', -39.5, 169.2)
    return parts


def bolt_carrier(a):
    prof = [(36, 0), (36, 11.0), (39, 12.3), (118, 12.3), (119, 11.6), (131, 11.6), (132, 12.3), (150, 12.3),
            (151, 9.5), (156, 9.5), (156, 0)]
    bolt = lathe('boltcarrier', prof, seg=40, center=(0, 0, BZ))
    # Kerben fuer die Schliesshilfe und Gasaustrittsloecher
    for k in range(9):
        boolean(bolt, box(f'n{k}', 9.6, 18, 46 + k * 3.3, 47.6 + k * 3.3, BZ - 1, BZ + 7))
    for y in (92, 103):
        boolean(bolt, cyl('gh', (7, y, BZ + 3), (18, y, BZ + 5), 1.9, seg=14))
    slot = prism('camslot', rounded_rect(26, 7, 3.4, n=4, cx=120, cy=BZ + 3), 'X', 10.2, 20)
    boolean(bolt, slot)
    return finish(bolt, a, BOLT, wear=0.9, bevel=0.35, segs=1)


def charging_handle(a):
    parts = []
    bar = box('ch_bar', -5.5, 5.5, -50, 42, 69.8, 74.8)
    parts.append(finish(bar, a, ANODIZED, wear=0.3, bevel=0.3, segs=1))
    head = prism('ch_head', [(-23, -55.5), (-21, -58), (21, -58), (23, -55.5), (23, -50.5), (18, -46.5),
                             (9, -44.5), (9, -41), (-9, -41), (-9, -44.5), (-18, -46.5), (-23, -50.5)],
                 'Z', 68.6, 76.4)
    boolean(head, box('ch_cut', -9, 9, -64, -55.2, 71.4, 80))
    parts.append(finish(head, a, ANODIZED, wear=1.0, bevel=0.8))
    latch = prism('ch_latch', [(-30, -57), (-22.5, -58.6), (-19, -55), (-19.5, -44.5), (-25, -43), (-30.5, -49)],
                  'Z', 68.0, 77.0)
    parts.append(finish(latch, a, PARKER, wear=1.0, pattern=PAT_CHECKER, bevel=0.9))
    parts += pin(a, 'ch_pin', -50, 77.0 - 0.6, 0.1, r=1.6, proud=0.2, sides=(1,))
    return parts


def lower_receiver(a):
    parts = []
    side = [(-44, 41), (156, 41), (160, 37), (160.5, 25), (153, 17), (146, 12), (145, -4), (76, -2), (75, 8),
            (62, 12), (8, 12), (3, 2), (-2, -2), (-18, -2), (-22, 6), (-30, 13), (-40, 20), (-44, 28)]
    lo = prism('lower', side, 'X', -12.3, 12.3)
    well_cut = lambda nm: prism(nm, rounded_rect(23.4, 63.4, 5, n=4, cx=0, cy=112), 'Z', -80, 33)
    boolean(lo, well_cut('wc1'))
    # Fraestaschen ueber dem Abzug
    for s in (-1, 1):
        boolean(lo, prism(f'pock{s}', [(50, 26), (66, 26), (70, 31), (66, 36), (50, 36), (46, 31)], 'X',
                          *((11.4, 20) if s > 0 else (-20, -11.4))))
    parts.append(finish(lo, a, ANODIZED, wear=1.0, bevel=0.8))
    # Magazinschacht mit Trichter
    well = prism('magwell', [(77.5, 39.5), (147.5, 39.5), (147.8, 30), (146.8, -20), (150, -25), (149, -28.5),
                             (79, -23), (74.5, -18), (77, -12)], 'X', -14.2, 14.2)
    boolean(well, well_cut('wc2'))
    parts.append(finish(well, a, ANODIZED, wear=1.0, bevel=1.1, segs=2))
    # Rippen an der Schachtfront
    for k in range(5):
        r = box(f'mwr{k}', -9.5, 9.5, 146.6, 148.4, -14 + k * 8.5, -10 + k * 8.5)
        parts.append(finish(r, a, ANODIZED, wear=1.0, bevel=0.6, segs=1))
    # Seitenfelder am Schacht
    for s in (-1, 1):
        pl = prism(f'mwplate{s}', [(92, 30), (135, 30), (139, 24), (137, -8), (130, -13), (90, -11), (87, -5),
                                   (88, 24)], 'X', *((13.6, 15.0) if s > 0 else (-15.0, -13.6)))
        parts.append(finish(pl, a, ANODIZED, wear=0.8, bevel=0.55, segs=1))
    # Pufferrohr-Aufnahme
    ring = lathe('ext_boss', [(-45.5, 15), (-45.5, 20), (-38, 20), (-34, 16.5), (-34, 14)], seg=40,
                 center=(0, 0, BZ))
    parts.append(finish(ring, a, ANODIZED, wear=0.9, bevel=0.6))
    # Stifte
    parts += pin(a, 'takedown', -24, 33.5, 12.3, r=5.2, proud=1.7)
    parts += pin(a, 'pivot', 150, 30, 12.3, r=5.2, proud=1.5)
    parts += pin(a, 'trigpin', 41, 21, 12.3, r=2.6, proud=0.7)
    parts += pin(a, 'hampin', 18, 24, 12.3, r=2.6, proud=0.7)
    # Magazinhalter rechts mit Schutzrippe
    fence = prism('mr_fence', [(79, 4), (82, -3), (101, -3), (106, 4), (106, 13), (101, 19), (101, 16),
                               (102.5, 12), (102.5, 5), (98, 0.5), (84, 0.5), (79, 7)], 'X', 11.5, 17.2)
    parts.append(finish(fence, a, ANODIZED, wear=1.0, bevel=0.8))
    btn = cyl('mr_btn', (11.5, 91, 9), (17.6, 91, 9), 6.4, seg=28)
    parts.append(finish(btn, a, PARKER, wear=1.0, pattern=PAT_CHECKER, bevel=0.8))
    # Verschlussfang links
    bc = prism('boltcatch', [(80, 41), (93, 40), (94, 30), (99, 23), (97, 13), (87, 11), (83, 19), (84, 27),
                             (80, 31)], 'X', -17.0, -13.6)
    parts.append(finish(bc, a, PARKER, wear=1.0, bevel=0.9))
    for k in range(5):
        s = box(f'bcs{k}', -17.9, -16.6, 85.5, 96, 14.5 + k * 2.3, 15.6 + k * 2.3)
        parts.append(finish(s, a, PARKER, wear=1.0, bevel=0.3, segs=1))
    parts += pin(a, 'bcpin', 88, 33, 16.6, r=2.0, proud=0.7, sides=(-1,))
    # Sicherungshebel beidseitig
    for s in (-1, 1):
        hub = cyl(f'sel_hub{s}', (s * 11.5, -3, 28), (s * 15.0, -3, 28), 7.4, seg=32)
        parts.append(finish(hub, a, PARKER, wear=0.9, bevel=0.6))
        xr = (14.2, 17.6) if s > 0 else (-17.6, -14.2)
        end = 17 if s > 0 else 23
        lev = prism(f'sel_lev{s}', [(-8, 32), (-3, 34), (end - 5, 27), (end + 1, 25.5), (end + 2, 21.5),
                                    (end - 3, 19.5), (-6, 23), (-9, 27)], 'X', *xr)
        parts.append(finish(lev, a, PARKER, wear=1.0, bevel=0.9))
        parts += pin(a, f'sel_c{s}', -3, 28, 17.3, r=2.2, proud=0.5, sides=(s,))
    # Abzugsbuegel
    path = [(0, 2, 12), (0, 6, -5), (0, 13, -14), (0, 24, -18.5), (0, 60, -18.5), (0, 70, -13), (0, 77, -2),
            (0, 80, 8)]
    tg = sweep('trigguard', path, [(-5.2, -1.6), (5.2, -1.6), (5.8, 0), (5.2, 1.7), (-5.2, 1.7), (-5.8, 0)],
               up=(1, 0, 0))
    parts.append(finish(tg, a, ANODIZED, wear=1.0, bevel=0.5, segs=1))
    parts += pin(a, 'tgpin', 3, 8, 6.0, r=1.8, proud=0.6)
    return parts


def trigger(a):
    t = prism('trigger', [(31.5, 17), (39, 17), (38.5, 9), (36.0, 2), (35.6, -3), (37.6, -9), (40.5, -12.5),
                          (38.5, -13.5), (34, -11), (30.6, -4), (30.2, 3), (31.4, 10)], 'X', -3.6, 3.6)
    return finish(t, a, PARKER, wear=1.0, bevel=0.9, segs=2)


def pistol_grip(b):
    parts = []
    rings = []
    levels = [10, 4, -3, -12, -22, -34, -48, -62, -76, -88, -95, -99]
    depth = [39, 40, 37, 36, 37.5, 37, 37.5, 39, 40, 42, 43, 41]
    width = [24, 26, 28, 29.5, 30.5, 31, 31, 31, 31.5, 32, 32, 30]
    for z, d, w in zip(levels, depth, width):
        yc = -13.5 + min(z, 2) * math.tan(math.radians(21))
        ring = []
        n = 40
        for i in range(n):
            a = 2 * math.pi * i / n
            c, s = math.cos(a), math.sin(a)
            x = w / 2 * math.copysign(abs(c) ** 0.72, c)
            y = d / 2 * math.copysign(abs(s) ** 0.62, s)
            if s > 0:  # Vorderseite: schmaler, Fingerrille
                x *= 1 - 0.16 * s
                y += 1.6 * math.exp(-((z + 17) / 7.0) ** 2) * s
            ring.append((x, yc + y, z))
        rings.append(ring)
    g = loft('grip', rings)
    parts.append(finish(g, b, POLYMER, wear=0.7, pattern=PAT_GRIP_RIFLE, bevel=1.6, segs=2, sharp=55))
    beaver = prism('beaver', [(-14, 12), (-27, 7), (-36, 8), (-40, 14), (-33, 15), (-24, 17), (-16, 19)],
                   'X', -9.5, 9.5)
    parts.append(finish(beaver, b, POLYMER, wear=0.6, pattern=PAT_MOLD, bevel=2.2, segs=3))
    cap = prism('gripcap', [(-72, -96), (-24, -96), (-25, -102), (-31, -104), (-66, -104), (-72, -101)], 'X',
                -14.5, 14.5)
    parts.append(finish(cap, b, POLYMER, wear=0.8, bevel=1.5))
    parts += pin(b, 'gripscrew', -44, -92, 14.8, r=3.0, proud=0.9)
    return parts


def buffer_and_stock(b):
    parts = []
    tube = lathe('buffertube', [(-236, 0), (-236, 12.5), (-233, 14.6), (-62, 14.6), (-60, 15.6), (-44, 15.6),
                                (-44, 0)], seg=40, center=(0, 0, BZ))
    parts.append(finish(tube, b, ANODIZED, wear=0.8, bevel=0.5))
    rib = box('tuberib', -4.5, 4.5, -228, -62, BZ - 19, BZ - 12)
    for k in range(6):
        boolean(rib, cyl(f'notch{k}', (-8, -100 - k * 19, BZ - 19.5), (8, -100 - k * 19, BZ - 19.5), 3.2, seg=16))
    parts.append(finish(rib, b, ANODIZED, wear=0.8, bevel=0.4, segs=1))
    castle = lathe('castlenut', [(-58, 14), (-58, 17.5), (-48, 17.5), (-48, 14)], seg=48, center=(0, 0, BZ))
    for k in range(6):
        c = box(f'cn{k}', -2.6, 2.6, -59, -52, BZ + 15.4, BZ + 22)
        transform(c, rot=('Y', 60 * k), pivot=(0, 0, BZ))
        boolean(castle, c)
    parts.append(finish(castle, b, PARKER, wear=1.0, bevel=0.45))
    plate = lathe('endplate', [(-48, 14), (-48, 19.5), (-44.5, 19.5), (-44.5, 14)], seg=40, center=(0, 0, BZ))
    parts.append(finish(plate, b, PARKER, wear=0.8, bevel=0.5))

    # Schulterstuetze
    side = [(-104, 74), (-118, 77), (-258, 76), (-276, 72), (-282, 62), (-288, -40), (-272, -47), (-252, -38),
            (-200, 6), (-164, 22), (-124, 28), (-104, 36)]
    st = prism('stock', side, 'X', -16.5, 16.5)
    boolean(st, prism('slot', [(-248, 36), (-224, 37), (-236, 4), (-262, -22), (-270, -18), (-266, 24)],
                      'X', -40, 40))
    boolean(st, prism('light1', [(-206, 33), (-170, 36), (-148, 34), (-160, 30), (-198, 17)], 'X', -40, 40))
    parts.append(finish(st, b, POLYMER, wear=0.9, pattern=PAT_MOLD, bevel=3.0, segs=3))
    for s in (-1, 1):
        wing = prism(f'wing{s}', [(-112, 72), (-262, 71), (-270, 52), (-212, 46), (-190, 42), (-118, 46)], 'X',
                     *((15.5, 19.5) if s > 0 else (-19.5, -15.5)))
        parts.append(finish(wing, b, POLYMER, wear=0.9, pattern=PAT_MOLD, bevel=1.8, segs=2))
    pad = prism('buttpad', [(-281, 66), (-289, 64), (-297, 20), (-299, -40), (-292, -45), (-286, -40),
                            (-280, 30)], 'X', -18.5, 18.5)
    for k in range(10):
        boolean(pad, box(f'pg{k}', -30, 30, -305, -294.5 + k * 0.55, -34 + k * 9.5, -30.6 + k * 9.5))
    parts.append(finish(pad, b, RUBBER, wear=0.5, bevel=1.2, segs=2))
    latch = prism('stocklatch', [(-108, 35), (-160, 22), (-166, 15), (-150, 14), (-120, 24), (-108, 27)], 'X',
                  -8, 8)
    parts.append(finish(latch, b, POLYMER, wear=1.0, bevel=1.2))
    for k in range(4):
        r = box(f'lr{k}', -8.4, 8.4, -156 + k * 5, -153.6 + k * 5, 14.0 + k * 1.15, 18 + k * 1.15)
        parts.append(finish(r, b, POLYMER, wear=1.0, bevel=0.5, segs=1))
    parts += pin(b, 'stockpin', -126, 40, 16.5, r=4.0, proud=1.0)
    # QD-Buchse links
    qd = lathe('qdstock', [(-18.4, 8.5), (-21.6, 8.5), (-22.2, 7.4), (-22.2, 5.4), (-19.0, 5.0)], seg=28,
               axis='X', center=(0, -232, 58))
    parts.append(finish(qd, b, PARKER, wear=0.8, bevel=0.4, segs=1))
    return parts


def handguard(a):
    parts = []
    sec = [(-9.5, 33.5), (9.5, 33.5), (19.8, 43), (21.4, 49), (21.4, 63), (19.8, 69), (12, 76.2), (9.6, 78.6),
           (-9.6, 78.6), (-12, 76.2), (-19.8, 69), (-21.4, 63), (-21.4, 49), (-19.8, 43)]
    hg = prism('handguard', sec, 'Y', 167.5, 458)
    boolean(hg, cyl('hgbore', (0, 150, BZ), (0, 480, BZ), 17.2, seg=48))
    for k in range(7):
        y = 196 + k * 40
        boolean(hg, prism(f'ml_s{k}', stadium(32, 7.2, cx=y, cy=BZ + 1, along='x'), 'X', -40, 40))
        boolean(hg, prism(f'ml_b{k}', stadium(32, 7.2, cx=0, cy=y, along='y'), 'Z', 5, BZ))
    # schraege Schlitze unten
    for ang in (-45, 45):
        for k in range(5):
            y = 216 + k * 52
            c = prism(f'ml_d{ang}{k}', stadium(22, 6.0, cx=0, cy=y, along='y'), 'Z', BZ - 40, BZ - 10)
            transform(c, rot=('Y', ang), pivot=(0, 0, BZ))
            boolean(hg, c)
    # obere seitliche Lueftung
    for s in (-1, 1):
        for k in range(8):
            y = 206 + k * 31
            c = prism(f'vent{s}{k}', stadium(17, 4.4, cx=0, cy=y, along='y'), 'Z', BZ + 10, BZ + 40)
            transform(c, rot=('Y', s * 45), pivot=(0, 0, BZ))
            boolean(hg, c)
    parts.append(finish(hg, a, ANODIZED, wear=1.0, bevel=0.55, segs=2, tex_scale=1.0))
    # Klemmring hinten mit Schrauben
    clamp = prism('hgclamp', [(-10.5, 31), (10.5, 31), (21, 41), (23, 50), (23, 61), (20, 61), (16, 45),
                              (-16, 45), (-20, 61), (-23, 61), (-23, 50), (-21, 41)], 'Y', 168, 189)
    boolean(clamp, cyl('clb', (0, 150, BZ), (0, 200, BZ), 17.4, seg=48))
    parts.append(finish(clamp, a, ANODIZED, wear=1.0, bevel=0.8))
    for y in (173.5, 183.5):
        parts.append(hex_screw(a, f'cs{y}', (-6, y, 31.2), (0, 0, -1), r=3.4, h=1.4))
        parts.append(hex_screw(a, f'cs2{y}', (6, y, 31.2), (0, 0, -1), r=3.4, h=1.4))
        parts.append(hex_screw(a, f'cs3{y}', (-22.8, y, 55), (-1, 0, 0), r=3.4, h=1.4))
    parts += rail(a, 'hgrail', 169.5, 457)
    # Nummern-Stege an der Schiene (kleine Stege seitlich)
    front = prism('hgfront', sec, 'Y', 456.8, 459.5)
    boolean(front, cyl('fb', (0, 440, BZ), (0, 470, BZ), 17.2, seg=48))
    parts.append(finish(front, a, ANODIZED, wear=1.0, bevel=0.7))
    return parts


def barrel_group(b):
    parts = []
    barrel = lathe('barrel', [(150, 0), (150, 12), (176, 12), (178, 10.2), (330, 9.8), (362, 9.8), (362, 9.2),
                              (470, 9.2), (472, 8.8), (499, 8.8), (499, 10.4), (505, 10.4), (505, 0)],
                   seg=40, center=(0, 0, BZ))
    parts.append(finish(barrel, b, PARKER, wear=0.7, bevel=0.45))
    gas = lathe('gasblock', [(332, 9.9), (332, 13.4), (362, 13.4), (362, 9.5)], seg=32, center=(0, 0, BZ))
    parts.append(finish(gas, b, PARKER, wear=0.6, bevel=0.6))
    gtop = box('gastop', -5.5, 5.5, 333, 361, BZ + 9, BZ + 17)
    parts.append(finish(gtop, b, PARKER, wear=0.6, bevel=1.2))
    tube = cyl('gastube', (0, 158, BZ + 14.5), (0, 340, BZ + 14.5), 2.35, seg=14)
    parts.append(finish(tube, b, BOLT, wear=0.3, bevel=0.2, segs=1))
    washer = lathe('washer', [(504.6, 6), (504.6, 10.2), (507.4, 9.6), (507.4, 6)], seg=40, center=(0, 0, BZ))
    parts.append(finish(washer, b, BOLT, wear=0.6, bevel=0.3, segs=1))
    fh = lathe('flashhider', [(507, 0), (507, 10.2), (509, 11.1), (517, 11.1), (519, 10.2), (521.5, 11.1),
                              (558.5, 11.1), (562, 9.4), (562, 4.2), (560, 3.4), (516, 3.4), (516, 0)],
               seg=48, center=(0, 0, BZ))
    # Schlitze: oben und seitlich, unten geschlossen
    for ang in (0, 52, -52, 104, -104):
        c = prism(f'fh{ang}', stadium(31, 3.3, cx=0, cy=541, along='y'), 'Z', BZ + 1.5, BZ + 20)
        transform(c, rot=('Y', ang), pivot=(0, 0, BZ))
        boolean(fh, c)
    for s in (-1, 1):  # Schluesselflaechen
        boolean(fh, box(f'flat{s}', *((9.9, 20) if s > 0 else (-20, -9.9)), 508.5, 517.5, BZ - 14, BZ + 14))
    parts.append(finish(fh, b, STEEL_DK, wear=1.0, bevel=0.45))
    bore = cyl('boredark', (0, 515.6, BZ), (0, 517.0, BZ), 3.6, seg=24)
    parts.append(finish(bore, b, INNER, wear=0.0, bevel=0))
    return parts


def weapon_light(a):
    parts = []
    X, Z = 39.5, 54.0
    clamp = prism('lclamp', [(20.4, 43), (29.5, 44), (31, 48), (31, 60), (29.5, 64), (20.4, 65)], 'Y', 374, 412)
    parts.append(finish(clamp, a, ANODIZED, wear=1.0, bevel=1.0))
    knob = cyl('lknob', (25, 393, 43.5), (25, 393, 36.5), 7.0, seg=32)
    boolean(knob, box('lks', 18, 32, 391.8, 394.2, 30, 38.4))
    parts.append(finish(knob, a, PARKER, wear=1.0, pattern=PAT_KNURL, bevel=0.6))
    for y in (381, 405):
        parts.append(hex_screw(a, f'lsc{y}', (30.4, y, 62), (0.5, 0, 0.85), r=2.6, h=1.0))
    sw = lathe('lswitch', [(337, 0), (337, 6.2), (339, 7.6), (345, 7.6)], seg=28, center=(X, 0, Z))
    parts.append(finish(sw, a, RUBBER, wear=0.3, bevel=0.6))
    tail = lathe('ltail', [(342.5, 7.4), (342.5, 11), (345, 12.4), (360, 12.4), (361, 11)], seg=36,
                 center=(X, 0, Z))
    parts.append(finish(tail, a, ANODIZED, wear=1.0, pattern=PAT_KNURL, bevel=0.6))
    body = lathe('lbody', [(360, 10.6), (367, 11.3), (370, 12), (418, 12), (421, 11.3), (426, 11.3), (434, 15.2),
                           (436, 15.6)], seg=40, center=(X, 0, Z))
    parts.append(finish(body, a, ANODIZED, wear=1.0, bevel=0.5))
    grp = lathe('lgrip', [(371, 11.8), (372, 12.45), (404, 12.45), (405, 11.8)], seg=40, center=(X, 0, Z))
    parts.append(finish(grp, a, ANODIZED, wear=1.0, pattern=PAT_KNURL, bevel=0.35, segs=1))
    head = lathe('lhead', [(435, 14), (436, 15.8), (446, 15.8), (447, 14.8), (449, 14.8), (450, 16.2),
                           (463, 16.2), (465, 15.0), (465, 13.4), (461.5, 12.8), (461.5, 12.6)], seg=48,
                 center=(X, 0, Z))
    for k in range(6):
        c = prism(f'crn{k}', stadium(9, 5, cx=0, cy=466, along='x'), 'Z', Z + 10, Z + 22)
        transform(c, rot=('Y', 30 + 60 * k), pivot=(X, 0, Z))
        boolean(head, c)
    parts.append(finish(head, a, ANODIZED, wear=1.0, bevel=0.45))
    refl = lathe('lrefl', [(461.6, 12.8), (458, 10.6), (453, 7.6), (449, 4.6), (447.5, 2.4), (447.5, 0)], seg=48,
                 center=(X, 0, Z))
    if sum(p.normal.y for p in refl.data.polygons) < 0:
        refl.data.flip_normals()
    parts.append(finish(refl, a, REFLECTOR, wear=0.0, bevel=0, sharp=60, weighted=False))
    led = lathe('led', [(447.5, 2.2), (449.0, 1.6), (449.2, 0)], seg=16, center=(X, 0, Z))
    parts.append(finish(led, a, BRASS, wear=0.0, bevel=0))
    lens = lathe('rlens', [(460.2, 12.7), (461.0, 8), (461.4, 0)], seg=48, center=(X, 0, Z))
    return parts, lens


def pressure_switch(a):
    parts = []
    n = Vector((-0.64, 0, 0.77)).normalized()
    c = Vector((-15.9, 322, 72.6))
    t = Vector((0, 1, 0))
    s = t.cross(n).normalized()

    def slab(name, w, l, h0, h1, rr):
        rings = []
        for h, k in ((h0, 1.0), (h1 - 0.8, 1.0), (h1, 0.86)):
            ring = []
            for u, v in rounded_rect(w * k, l - (1 - k) * w, rr * k, n=4):
                p = c + s * u + t * v + n * h
                ring.append(tuple(p))
            rings.append(ring)
        return loft(name, rings)

    parts.append(finish(slab('pswbase', 12.5, 46, 0.0, 2.6, 5), a, POLYMER, wear=0.6, bevel=0.5, segs=1))
    parts.append(finish(slab('pswpad', 9.6, 34, 2.4, 5.0, 4.4), a, RUBBER, wear=0.3, pattern=PAT_CHECKER,
                        bevel=0.6))
    path = [(-14.5, 344, 74), (-17, 352, 73), (-22.4, 361, 64), (-22.6, 364, 50), (-14, 366, 34),
            (0, 365, 30.5), (15, 363, 33), (26, 355, 40), (33, 347, 49), (36, 343, 52)]
    smooth = []
    for i in range(len(path) - 1):
        p0 = Vector(path[max(i - 1, 0)])
        p1 = Vector(path[i])
        p2 = Vector(path[i + 1])
        p3 = Vector(path[min(i + 2, len(path) - 1)])
        for k in range(4):
            u = k / 4
            q = 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u +
                       (-p0 + 3 * p1 - 3 * p2 + p3) * u ** 3)
            smooth.append(tuple(q))
    smooth.append(path[-1])
    cable = sweep('cable', smooth, circle(1.9, 8), up=(0.15, 0.4, 1))
    parts.append(finish(cable, a, RUBBER, wear=0.2, bevel=0, edges=False))
    return parts


def optic(a):
    parts = []
    # Montagesockel
    base = prism('opt_base', [(-15, 85.8), (15, 85.8), (18.6, 90), (19.5, 98), (18, 101.8), (-18, 101.8),
                              (-19.5, 98), (-18.6, 90)], 'Y', 2, 96)
    boolean(base, box('obc', -10.8, 10.8, -5, 105, 80, 87.4))
    boolean(base, prism('obs', rounded_rect(52, 6, 2.8, n=4, cx=56, cy=94.5), 'X', 18.2, 30))
    parts.append(finish(base, a, ANODIZED, wear=1.0, bevel=1.1))
    for s in (-1, 1):
        claw = prism(f'claw{s}', [(s * 10.9, 79.5), (s * 13.0, 79.0), (s * 15.0, 82), (s * 15.0, 90),
                                  (s * 10.9, 90), (s * 10.9, 84.4), (s * 9.9, 82.6)], 'Y', 8, 90)
        parts.append(finish(claw, a, ANODIZED, wear=1.0, bevel=0.6))
    # Fensterrahmen (Haube)
    cz = SIGHT_Z

    def frame_ring(y, w, h, r, zc):
        return [(x, y, z) for x, z in rounded_rect(w, h, r, n=7, cy=zc)]

    outer = loft('opt_frame', [frame_ring(34, 45, 47, 10, cz - 0.3), frame_ring(40, 48, 50.5, 11, cz),
                               frame_ring(86, 49.5, 52, 11, cz + 0.4), frame_ring(94, 47.5, 50, 10, cz + 0.4)])
    inner = loft('opt_inner', [frame_ring(20, 36.5, 40.5, 6.5, cz + 0.6), frame_ring(40, 35.5, 40, 6, cz + 0.6),
                               frame_ring(87, 38, 42, 6.5, cz + 0.8), frame_ring(104, 40, 43, 7, cz + 0.8)])
    boolean(outer, inner)
    parts.append(finish(outer, a, ANODIZED, wear=1.0, bevel=0.9, segs=3, sharp=40))
    # Schutzbuegel oben
    for s in (-1, 1):
        bar = prism(f'hood{s}', [(30, 140), (36, 150.5), (46, 153), (84, 153.5), (94, 151), (98, 146), (92, 145),
                                 (86, 149), (44, 148.5), (36, 145)], 'X',
                    *((14.5, 19.5) if s > 0 else (-19.5, -14.5)))
        parts.append(finish(bar, a, ANODIZED, wear=1.0, bevel=0.9))
    # Lamellen an den Haubenseiten
    for s in (-1, 1):
        for k in range(3):
            y = 52 + k * 11
            rib = box(f'orib{s}{k}', *((23.4, 25.2) if s > 0 else (-25.2, -23.4)), y, y + 4, cz - 14, cz + 13)
            parts.append(finish(rib, a, ANODIZED, wear=1.0, bevel=0.7, segs=1))
    # Frontlippe
    lip_o = loft('lipo', [frame_ring(92.5, 49.5, 52, 11, cz + 0.4), frame_ring(97, 49.5, 52, 11, cz + 0.4)])
    boolean(lip_o, loft('lipi', [frame_ring(80, 40.5, 43.5, 7.4, cz + 0.8), frame_ring(110, 40.5, 43.5, 7.4, cz + 0.8)]))
    parts.append(finish(lip_o, a, ANODIZED, wear=1.0, bevel=0.8))
    # Emitter unten im Fenster
    em = prism('emitter', [(35, 100), (50, 100), (47, 105.2), (38, 105.6)], 'X', -9, 9)
    parts.append(finish(em, a, ANODIZED, wear=0.2, bevel=0.6))
    # Tasten hinten
    plate = box('keyplate', -14.5, 14.5, 4, 33, 101.0, 103.2)
    parts.append(finish(plate, a, ANODIZED, wear=0.8, bevel=0.8))
    for k, x in enumerate((-7.2, 7.2)):
        key = prism(f'key{k}', rounded_rect(10, 13, 3, n=4, cx=x, cy=17), 'Z', 102.8, 105.4)
        parts.append(finish(key, a, RUBBER, wear=0.4, pattern=PAT_CHECKER, bevel=1.0))
    # Batteriefach quer rechts
    batt = lathe('batt', [(14, 10.5), (27, 10.5), (27.6, 9.8)], seg=36, axis='X', center=(0, 19, 94.5))
    parts.append(finish(batt, a, ANODIZED, wear=1.0, bevel=0.7))
    bcap = lathe('battcap', [(27.3, 11.4), (33.4, 11.4), (34.6, 10.2), (34.6, 4), (33.8, 3.2), (33.8, 0)], seg=36,
                 axis='X', center=(0, 19, 94.5))
    boolean(bcap, box('coin', 33.0, 40, 18.1, 19.9, 86, 103))
    parts.append(finish(bcap, a, PARKER, wear=1.0, pattern=PAT_KNURL, bevel=0.6))
    # Justiertuerme
    turret = lathe('turret', [(18, 6.8), (21.8, 6.8), (22.4, 6.0), (22.4, 0)], seg=28, axis='X',
                   center=(0, 66, 96))
    boolean(turret, box('ts', 21.2, 26, 65.1, 66.9, 91, 101))
    parts.append(finish(turret, a, PARKER, wear=1.0, bevel=0.45))
    for y in (36, 78):
        parts.append(hex_screw(a, f'oscr{y}', (19.2, y, 90.5), (1, 0, -0.2), r=3.0, h=1.2))
    # Schnellspannhebel links
    lever = prism('qdlever', [(24, 94), (34, 96), (80, 93.5), (86, 88), (80, 83), (62, 85), (34, 85), (24, 88)],
                  'X', -23.8, -19.4)
    parts.append(finish(lever, a, PARKER, wear=1.0, bevel=1.2))
    for y in (31, 73):
        parts += pin(a, f'qdpin{y}', y, 90, 23.2, r=3.2, proud=0.9, sides=(-1,))
    glass = prism('rglass', rounded_rect(38.4, 41.6, 6.5, n=7, cx=0, cy=cz + 0.8), 'Y', 78.0, 78.3)
    transform(glass, rot=('X', -7), pivot=(0, 78, cz))
    return parts, glass


def backup_sights(a):
    parts = []
    for nm, y0, y1 in (('buisF', 422, 452), ('buisR', -36, -6)):
        base = prism(nm, [(-11.8, 80.5), (-10.9, 79.8), (-10.9, 85.8), (10.9, 85.8), (10.9, 79.8), (11.8, 80.5),
                          (12.2, 90), (10, 92.4), (-10, 92.4), (-12.2, 90)], 'Y', y0, y1)
        parts.append(finish(base, a, ANODIZED, wear=1.0, bevel=0.8))
        leaf = prism(nm + 'leaf', [(y0 + 4, 92), (y1 - 3, 92), (y1 - 5, 96.6), (y0 + 8, 97.4)], 'X', -6.5, 6.5)
        parts.append(finish(leaf, a, PARKER, wear=1.0, bevel=0.9))
        for s in (-1, 1):
            ear = prism(f'{nm}ear{s}', [(y0 + 2, 91.6), (y0 + 14, 91.6), (y0 + 12, 96.2), (y0 + 5, 96.2)], 'X',
                        *((7.4, 10.4) if s > 0 else (-10.4, -7.4)))
            parts.append(finish(ear, a, ANODIZED, wear=1.0, bevel=0.7, segs=1))
        parts += pin(a, nm + 'pin', y0 + 8, 93.5, 10.4, r=2.0, proud=0.7)
        parts.append(hex_screw(a, nm + 'sc', (12.0, (y0 + y1) / 2, 85), (1, 0, 0), r=3.0, h=1.2))
    return parts


def sling_mounts(b):
    parts = []
    for nm, x, y, z in (('sf', -21.2, 178, 50),):
        sock = lathe(nm + 'sock', [(x, 7.8), (x - 3.4, 7.8), (x - 4.0, 6.6), (x - 4.0, 4.6), (x - 1.0, 4.2)],
                     seg=28, axis='X', center=(0, y, z))
        recalc_normals(sock)
        parts.append(finish(sock, b, PARKER, wear=0.8, bevel=0.4, segs=1))
        ball = cyl(nm + 'stud', (x - 1, y, z), (x - 8.5, y, z), 3.6, seg=20)
        parts.append(finish(ball, b, BOLT, wear=0.8, bevel=0.6))
        path = []
        for i in range(25):
            a = math.pi * 2 * i / 24
            path.append((x - 7.5 - 1.5 * (1 - math.cos(a)), y + 8.5 * math.sin(a), z - 10.5 + 10.5 * math.cos(a)))
        loop = sweep(nm + 'loop', path, circle(1.7, 8), up=(1, 0, 0.0), caps=False)
        parts.append(finish(loop, b, PARKER, wear=0.8, bevel=0, edges=False))
    return parts


def mag_center(z):
    d = max(0.0, -24.0 - z)
    return 112.0 + d * d / (2 * 440.0), math.atan(d / 440.0)


def mag_ring(z, w, depth, r, dz=0.0, yoff=0.0, xoff=0.0):
    yc, al = mag_center(z)
    ring = []
    for x, y in rounded_rect(w, depth, r, n=4):
        y += yoff
        ring.append((x + xoff, yc + y * math.cos(al) + dz * math.sin(al), z + y * math.sin(al) - dz * math.cos(al)))
    return ring


def magazine(b):
    parts = []
    zs = [27, 14, 0, -12, -24, -36, -50, -64, -78, -92, -106, -120, -134, -148, -158]
    body = loft('magbody', [mag_ring(z, 22.2, 60.5, 5.0) for z in zs])
    boolean(body, prism('mouth', rounded_rect(16, 52, 4, n=3, cx=0, cy=112), 'Z', 10, 60))
    parts.append(finish(body, b, POLYMER, wear=1.0, pattern=PAT_MOLD, bevel=1.1, segs=2))
    # Laengsrippen
    for yoff in (-17.5, -2.0, 17.5):
        rib = loft(f'magrib{yoff}', [mag_ring(z, 23.9, 5.2, 0.9, yoff=yoff) for z in
                                     [-30, -42, -56, -70, -84, -98, -106]])
        parts.append(finish(rib, b, POLYMER, wear=1.0, pattern=PAT_MOLD, bevel=0.55, segs=1))
    # Griffbaender unten
    for k in range(4):
        z0 = -116 - k * 10.5
        band = loft(f'magband{k}', [mag_ring(z0, 24.6, 62.6, 5.6), mag_ring(z0 - 5.2, 24.6, 62.6, 5.6)])
        parts.append(finish(band, b, POLYMER, wear=1.0, pattern=PAT_STIPPLE, bevel=1.0, segs=2))
    # Anschlagwulst unter dem Schacht
    collar = loft('magcollar', [mag_ring(-27, 24.0, 63.0, 5.5), mag_ring(-31, 24.0, 63.0, 5.5)])
    parts.append(finish(collar, b, POLYMER, wear=0.8, pattern=PAT_MOLD, bevel=0.8, segs=1))
    # Boden
    floor = loft('magfloor', [mag_ring(-157, 25.0, 64.5, 6), mag_ring(-157, 27.0, 68, 7, dz=4),
                              mag_ring(-157, 27.0, 68, 7, dz=9), mag_ring(-157, 24.0, 63, 6, dz=11)])
    parts.append(finish(floor, b, POLYMER, wear=1.0, pattern=PAT_MOLD, bevel=1.2, segs=2))
    # Lippen
    for s in (-1, 1):
        lip = prism(f'maglip{s}', [(s * 7.6, 26.5), (s * 11.1, 26.5), (s * 10.8, 30.2), (s * 7.2, 31.4),
                                   (s * 5.8, 30.2)], 'Y', 83, 128)
        parts.append(finish(lip, b, POLYMER, wear=1.0, bevel=0.5, segs=1))
    # oberste Patrone sichtbar
    case = lathe('magcase', [(86, 0), (86, 4.8), (87.4, 4.8), (87.4, 4.2), (88.4, 4.2), (89, 4.75), (118, 4.55),
                             (122, 3.25), (126, 3.2)], seg=20, center=(0, 0, 23.5))
    parts.append(finish(case, b, BRASS, wear=0.3, bevel=0.2, segs=1))
    bullet = lathe('magbullet', [(125.5, 2.9), (130, 2.85), (135, 2.2), (139.5, 1.0), (141, 0)], seg=20,
                   center=(0, 0, 23.5))
    parts.append(finish(bullet, b, COPPER, wear=0.2, bevel=0, sharp=60))
    return parts


def markings():
    """Beschriftungen, projiziert in die Texturen: (text, seite(+1 rechts/-1 links), y, z, hoehe_mm, farbe)."""
    return [
        ('SAFE', -1, 9.5, 38.5, 3.0, 'white'),
        ('SEMI', -1, -24, 27.0, 3.0, 'red'),
        ('AUTO', -1, -9, 16.0, 3.0, 'red'),
        ('VT-4 CARBINE', -1, 116, 20, 4.2, 'engrave'),
        ('CAL 5.56x45', -1, 116, 12, 3.6, 'engrave'),
        ('NR 071413', -1, 116, 4, 3.6, 'engrave'),
        ('UP', 1, 31, 94.5, 2.6, 'engrave'),
    ]


def build(a, b):
    upper = upper_receiver(a)
    bolt = bolt_carrier(a)
    charging = charging_handle(a)
    lower = lower_receiver(a)
    trig = trigger(a)
    grip = pistol_grip(b)
    stock = buffer_and_stock(b)
    hg = handguard(a)
    bar = barrel_group(b)
    light, lens = weapon_light(a)
    psw = pressure_switch(a)
    opt, glass = optic(a)
    buis = backup_sights(a)
    sling = sling_mounts(b)
    mag = magazine(b)
    body_a = upper + lower + hg + light + psw + opt + buis
    body_b = grip + stock + bar + sling
    return {
        'body_a': body_a, 'body_b': body_b, 'bolt': [bolt], 'charging': charging, 'mag': mag, 'trigger': [trig],
        'glass': [glass, lens],
    }
