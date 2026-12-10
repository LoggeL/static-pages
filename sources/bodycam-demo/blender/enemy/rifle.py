"""AK-artiges Gewehr, eigene Form. Blender: Muendung +Y, oben +Z, rechts +X; Ursprung oben am Pistolengriff."""
import math
from mathutils import Vector, Matrix
from skel import V
from meshlib import Builder, loft
from prims import rbox, rot_x, rot_y, rot_z, sweep, lathe, rrect, catmull

MUZZLE = V(0.0, 0.575, 0.036)
BORE = 0.036


def profile_loft(B, stations, island, n=3, caps=True):
    """stations: [(y, z_mitte, halbe_breite, halbe_hoehe, radius)] - Querschnitte entlang der Waffe."""
    rings = []
    for y, zc, hx, hz, r in stations:
        rings.append([V(x, y, zc + z) for x, z in rrect(hx, hz, min(r, hx * 0.98, hz * 0.98), n)])
    loft(B, rings, [{}] * len(rings), island, cap_start=caps, cap_end=caps, seam=len(rings[0]) * 3 // 4)
    return B


def build(detail=0):
    B = Builder()
    d = detail
    n = 5 if d else 3
    cyl = 20 if d else 10
    bev = 3 if d else 1
    N = {}

    def box(w, h, dp, r, island, pos, m=None, mids=(1, 1, 1)):
        rbox(B, w, h, dp, r, N, island, mids=mids, bevel=bev, mat3=m, pos=pos)

    def tube(y0, y1, z, r, island, segs=None, x=0.0):
        lathe(B, (x, y0, z), (0, 1, 0), [(0.0, r), (y1 - y0, r)], N, island, segs=segs or cyl)

    # Gehaeuse (gestanztes Blech) und Deckel
    profile_loft(B, [(-0.092, 0.028, 0.0175, 0.030, 0.004), (0.172, 0.028, 0.0175, 0.030, 0.004)], 'steel|receiver', n)
    profile_loft(B, [(-0.098, 0.058, 0.0150, 0.010, 0.006), (-0.080, 0.063, 0.0168, 0.0155, 0.012), (0.080, 0.064, 0.0170, 0.0165, 0.013),
                     (0.134, 0.062, 0.0168, 0.0140, 0.012)], 'steel|cover', n)
    for y in (-0.062, 0.016, 0.142):                              # Nieten
        for s in (-1, 1):
            lathe(B, (s * 0.0168, y, 0.012), (s, 0, 0), [(0.0, 0.0045), (0.0022, 0.0032)], N, 'steel|rivet%d%d' % (s, int(y * 1000)), segs=6 if not d else 12)
    box(0.026, 0.034, 0.042, 0.004, 'steel|trunnion', (0, 0.152, 0.052))
    # Verschlusstraeger-Griff rechts, Sicherungshebel
    box(0.022, 0.012, 0.014, 0.004, 'steel|charge', (0.026, 0.036, 0.047))
    box(0.004, 0.012, 0.105, 0.002, 'steel|safety', (0.0195, -0.014, 0.020), rot_x(math.radians(-8)))
    # Visier hinten
    box(0.020, 0.018, 0.052, 0.004, 'steel|sightbase', (0, 0.162, 0.077))
    box(0.014, 0.006, 0.070, 0.002, 'steel|leaf', (0, 0.150, 0.090), rot_x(math.radians(-4)))
    # Lauf, Gasrohr, Gasblock, Korn
    tube(0.17, 0.520, BORE, 0.0092, 'steel|barrel')
    tube(0.18, 0.425, 0.064, 0.0100, 'steel|gastube')
    box(0.028, 0.050, 0.030, 0.006, 'steel|gasblock', (0, 0.432, 0.050), rot_x(math.radians(0)))
    box(0.024, 0.042, 0.032, 0.005, 'steel|sightblock', (0, 0.496, 0.045))
    box(0.007, 0.045, 0.012, 0.002, 'steel|post', (0, 0.498, 0.083))
    for s in (-1, 1):
        box(0.004, 0.044, 0.016, 0.0015, 'steel|ear%d' % s, (s * 0.0095, 0.498, 0.081), rot_y(s * math.radians(13)))
    tube(0.37, 0.505, 0.0175, 0.0032, 'steel|rod', segs=6 if not d else 12)
    # Muendungsbremse, schraeg geschnitten
    rings = []
    for y, r, slant in ((0.518, 0.0118, 0.0), (0.548, 0.0128, 0.0), (0.560, 0.0128, 0.0), (0.572, 0.0124, 0.010)):
        ring = []
        for i in range(cyl):
            a = math.tau * i / cyl
            ring.append(V(math.cos(a) * r, y + slant * math.sin(a), BORE + math.sin(a) * r))
        rings.append(ring)
    loft(B, rings, [{}] * len(rings), 'steel|brake', cap_start=True, cap_end=True)
    # Handschutz (Holz): unten mit Griffwulst, oben ueber dem Gasrohr
    profile_loft(B, [(0.178, 0.023, 0.0205, 0.0235, 0.009), (0.200, 0.020, 0.0235, 0.0250, 0.012), (0.255, 0.018, 0.0250, 0.0265, 0.014),
                     (0.310, 0.021, 0.0228, 0.0240, 0.012), (0.368, 0.024, 0.0205, 0.0215, 0.010)], 'wood|handguard', n)
    profile_loft(B, [(0.196, 0.067, 0.0170, 0.0145, 0.011), (0.225, 0.068, 0.0185, 0.0160, 0.012), (0.352, 0.068, 0.0172, 0.0150, 0.011)], 'wood|upper', n)
    box(0.047, 0.014, 0.055, 0.008, 'steel|ferrule', (0, 0.374, 0.026))
    box(0.040, 0.012, 0.036, 0.007, 'steel|ferrule2', (0, 0.357, 0.065))
    # Schaft (Holz) mit Schaftkappe
    profile_loft(B, [(-0.090, 0.022, 0.0150, 0.0235, 0.008), (-0.130, 0.014, 0.0145, 0.0230, 0.009), (-0.200, 0.002, 0.0170, 0.0335, 0.011),
                     (-0.280, -0.010, 0.0188, 0.0475, 0.013), (-0.338, -0.019, 0.0190, 0.0570, 0.013)], 'wood|stock', n)
    profile_loft(B, [(-0.338, -0.019, 0.0200, 0.0585, 0.013), (-0.350, -0.019, 0.0194, 0.0575, 0.014)], 'steel|buttplate', n)
    # Pistolengriff
    path = [(0, 0.006, 0.002), (0, -0.006, -0.034), (0, -0.019, -0.068), (0, -0.031, -0.099)]
    sweep(B, path, 0.0135, 0.0200, N, 'bakelite|grip', segs=16 if d else 10, n=3.0, side_hint=(1, 0, 0), per=4 if d else 1)
    # Abzug und Buegel
    sweep(B, [(0, 0.006, -0.002), (0, 0.014, -0.034), (0, 0.036, -0.045), (0, 0.062, -0.040), (0, 0.073, -0.002)], 0.0055, 0.0018,
          N, 'steel|guard', segs=8 if d else 5, n=4, side_hint=(1, 0, 0), per=4 if d else 2)
    sweep(B, [(0, 0.031, 0.000), (0, 0.027, -0.014), (0, 0.031, -0.028)], 0.0032, 0.0028, N, 'steel|trigger', segs=6, side_hint=(1, 0, 0), per=3 if d else 2)
    box(0.012, 0.009, 0.034, 0.003, 'steel|magcatch', (0, 0.074, -0.012), rot_x(math.radians(15)))
    # Gebogenes Magazin
    curve = catmull([(0, 0.104, 0.006), (0, 0.110, -0.050), (0, 0.128, -0.112), (0, 0.158, -0.166), (0, 0.190, -0.202)], 6 if d else 2)
    rings = []
    for i, c in enumerate(curve):
        tang = (curve[min(i + 1, len(curve) - 1)] - curve[max(i - 1, 0)]).normalized()
        side = V(1, 0, 0)
        fwd = tang.cross(side).normalized()
        if fwd.y < 0:
            fwd = -fwd
        t = i / (len(curve) - 1)
        k = 1.0 + (0.12 if t > 0.965 else 0.0)
        rings.append([c + side * (x * k) + fwd * (y * k) for x, y in rrect(0.0132, 0.0345, 0.006, n)])
    loft(B, rings, [{}] * len(rings), 'mag|body', cap_start=True, cap_end=True, seam=len(rings[0]) * 3 // 4)
    # Riemenoesen
    box(0.008, 0.012, 0.022, 0.003, 'steel|swivel', (-0.022, -0.29, -0.055))
    box(0.008, 0.014, 0.018, 0.003, 'steel|swivel2', (-0.027, 0.372, 0.040))
    return B
