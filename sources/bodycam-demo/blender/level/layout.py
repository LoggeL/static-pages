"""Grundriss in three.js-Koordinaten (x Ost, y oben, z Süd; Spieler startet im Süden und blickt nach -z).

Haus: Windfang + langer Flur in der Mitte, westlich Wohnzimmer und Küche, östlich Schlafzimmer, Bad,
versperrte Treppe und fensterloser Raum; östlich angebaut die Werkstatthalle. Ringsum Hof mit Zaun.
"""
H = 2.75          # Raumhöhe Haus
HW = 4.3          # Werkstatt
GROUND = -0.16    # Hofniveau
TI, TE = 0.16, 0.28

# rect = (x0, x1, z0, z1); z0 = Nordseite
ROOMS = {
    'foyer':    dict(rect=(-0.95, 0.95, -2.40, 0.00), h=H, atlas=0, wall='wall_cream', floor='floor_wood',
                     wainscot=True, crown=True, base=True),
    'hall':     dict(rect=(-0.95, 0.95, -12.20, -2.56), h=H, atlas=0, wall='wall_cream', floor='floor_wood',
                     wainscot=True, crown=True, base=True),
    'living':   dict(rect=(-7.10, -1.11, -5.80, 0.00), h=H, atlas=0, wall='wall_cream', floor='floor_wood',
                     sides={'n': 'wall_paper', 'w': 'wall_paper'}, wainscot=True, crown=True, base=True),
    'kitchen':  dict(rect=(-7.10, -1.11, -12.20, -5.96), h=H, atlas=1, wall='wall_kitchen', floor='floor_lino',
                     crown=True, base=True),
    'bedroom':  dict(rect=(1.11, 5.60, -4.60, 0.00), h=H, atlas=1, wall='wall_paper', floor='floor_wood_dark',
                     crown=True, base=True),
    'bath':     dict(rect=(1.11, 5.60, -7.14, -4.76), h=H, atlas=1, wall='wall_bath', floor='floor_checker',
                     tiles=1.45, base=False, crown=False),
    'stairs':   dict(rect=(1.11, 5.60, -9.04, -7.30), h=H, atlas=1, wall='wall_cream2', floor='floor_wood_dark',
                     base=True, crown=False),
    'dark':     dict(rect=(1.11, 5.60, -12.20, -9.20), h=H, atlas=1, wall='wall_dark', floor='floor_concrete',
                     base=False, crown=False),
    'workshop': dict(rect=(5.76, 13.60, -12.20, -3.00), h=HW, atlas=2, wall='brick_shop', floor='floor_concrete',
                     base=False, crown=False, ceiling=None),
}
ATLAS_OUT = 3
N_ATLAS = 4

# axis 'x': Wand läuft entlang x, faces = (z_a, z_b); axis 'z': Wand läuft entlang z, faces = (x_a, x_b).
# c = Mitte entlang der Wand. into = Seite, in die die Tür aufschlägt.
def O(id, axis, faces, c, w, y0, y1, kind, rooms, **kw):
    return dict(id=id, axis=axis, faces=faces, c=c, w=w, y0=y0, y1=y1, kind=kind, rooms=rooms, **kw)


OPENINGS = [
    # Türen
    O('front', 'x', (0.00, 0.28), 0.0, 1.12, 0, 2.22, 'door', ('foyer',),
      door=dict(hinge='lo', into=0.00, open=0.4, style='panel')),
    O('arch_foyer', 'x', (-2.56, -2.40), 0.0, 1.30, 0, 2.38, 'arch', ('hall', 'foyer')),
    O('living_fd', 'z', (-1.11, -0.95), -1.20, 1.30, 0, 2.30, 'door', ('living', 'foyer'),
      door=dict(double=True, into=-1.11, open=(1.5, 0.5), style='glass')),
    O('living_hall', 'z', (-1.11, -0.95), -4.40, 1.06, 0, 2.20, 'door', ('living', 'hall'),
      door=dict(hinge='lo', into=-1.11, open=1.6, style='panel')),
    O('kitchen_hall', 'z', (-1.11, -0.95), -8.00, 1.06, 0, 2.20, 'door', ('kitchen', 'hall'),
      door=dict(hinge='hi', into=-1.11, open=1.5, style='panel')),
    O('living_kitchen', 'x', (-5.96, -5.80), -4.20, 1.85, 0, 2.38, 'arch', ('living', 'kitchen')),
    O('bed_hall', 'z', (0.95, 1.11), -3.50, 1.06, 0, 2.20, 'door', ('hall', 'bedroom'),
      door=dict(hinge='hi', into=1.11, open=0.35, style='panel')),
    O('bath_hall', 'z', (0.95, 1.11), -5.95, 1.06, 0, 2.20, 'door', ('hall', 'bath'),
      door=dict(hinge='lo', into=1.11, open=0.3, style='panel')),
    O('stairs_open', 'z', (0.95, 1.11), -8.17, 1.50, 0, 2.45, 'arch', ('hall', 'stairs')),
    O('dark_hall', 'z', (0.95, 1.11), -10.60, 1.06, 0, 2.20, 'door', ('hall', 'dark'),
      door=dict(hinge='lo', into=1.11, open=0.0, style='panel')),
    O('hall_back', 'x', (-12.48, -12.20), 0.0, 1.10, 0, 2.20, 'door', ('hall',),
      door=dict(hinge='hi', into=-12.20, open=0.35, style='panel')),
    O('kitchen_back', 'x', (-12.48, -12.20), -5.60, 1.06, 0, 2.20, 'door', ('kitchen',),
      door=dict(hinge='lo', into=-12.48, open=1.55, style='glass')),
    O('bed_shop', 'z', (5.60, 5.76), -3.80, 1.06, 0, 2.20, 'door', ('bedroom', 'workshop'),
      door=dict(hinge='hi', into=5.60, open=0.0, style='panel')),
    O('dark_shop', 'z', (5.60, 5.76), -10.60, 1.06, 0, 2.20, 'door', ('dark', 'workshop'),
      door=dict(hinge='lo', into=5.60, open=0.0, style='panel')),
    O('bed_bath', 'x', (-4.76, -4.60), 4.60, 1.05, 0, 2.20, 'door', ('bath', 'bedroom'),
      door=dict(hinge='hi', into=-4.76, open=1.25, style='panel')),
    O('shop_gate', 'z', (13.60, 13.88), -8.00, 3.20, 0, 3.05, 'gate', ('workshop',)),
    O('shop_side', 'x', (-3.00, -2.72), 9.00, 1.10, 0, 2.20, 'door', ('workshop',),
      door=dict(hinge='lo', into=-2.72, open=1.5, style='panel')),
    # Fenster
    O('w_liv_s1', 'x', (0.00, 0.28), -5.55, 1.10, 0.85, 2.25, 'window', ('living',), curtain=True),
    O('w_liv_s2', 'x', (0.00, 0.28), -2.95, 1.10, 0.85, 2.25, 'window', ('living',), curtain=True),
    O('w_liv_w', 'z', (-7.38, -7.10), -2.90, 1.20, 0.85, 2.25, 'window', ('living',), broken=True),
    O('w_kit_n', 'x', (-12.48, -12.20), -3.10, 1.25, 1.12, 2.25, 'window', ('kitchen',)),
    O('w_kit_w', 'z', (-7.38, -7.10), -9.00, 1.10, 1.00, 2.25, 'window', ('kitchen',), curtain=True),
    O('w_bed_s', 'x', (0.00, 0.28), 3.35, 1.15, 0.85, 2.25, 'window', ('bedroom',), curtain=True),
    O('w_bed_e', 'z', (5.60, 5.88), -1.35, 1.00, 0.85, 2.25, 'window', ('bedroom',), boards=True),
    O('w_hall_n', 'x', (-12.48, -12.20), 0.0, 0.80, 2.30, 2.62, 'window', ('hall',), transom=True),
    O('w_shop_e1', 'z', (13.60, 13.88), -4.60, 1.40, 2.35, 3.65, 'window', ('workshop',), industrial=True),
    O('w_shop_e2', 'z', (13.60, 13.88), -11.20, 1.40, 2.35, 3.65, 'window', ('workshop',), industrial=True,
      broken=True),
    O('w_shop_n1', 'x', (-12.48, -12.20), 8.20, 1.70, 2.20, 3.50, 'window', ('workshop',), industrial=True),
    O('w_shop_n2', 'x', (-12.48, -12.20), 11.40, 1.70, 2.20, 3.50, 'window', ('workshop',), industrial=True),
    O('w_shop_s', 'x', (-3.00, -2.72), 11.80, 1.50, 2.20, 3.50, 'window', ('workshop',), industrial=True),
]

# Außenhaut: Umlauf, Normale zeigt nach außen. (Anfang, Ende, Höhe, Material)
EXTERIOR = [
    ((-7.38, 0.28), (5.88, 0.28), 3.05, 'siding'),
    ((5.88, 0.28), (5.88, -2.72), 3.05, 'siding'),
    ((5.88, -2.72), (13.88, -2.72), 4.50, 'brick_ext'),
    ((13.88, -2.72), (13.88, -12.48), 4.50, 'brick_ext'),
    ((13.88, -12.48), (5.76, -12.48), 4.50, 'brick_ext'),
    ((5.76, -12.48), (-7.38, -12.48), 3.05, 'siding'),
    ((-7.38, -12.48), (-7.38, 0.28), 3.05, 'siding'),
]

FENCE = [(-14.0, 13.0), (-14.0, -19.5), (19.5, -19.5), (19.5, 13.0), (-14.0, 13.0)]
BOUNDS = dict(min=[-15.0, -1.0, -20.5], max=[20.5, 8.0, 14.0])
SPAWN_PLAYER = dict(pos=[0.0, GROUND, 10.2], yaw=0.0)
