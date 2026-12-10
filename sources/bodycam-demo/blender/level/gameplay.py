"""Spawns, Patrouillen, Probes und Räume (three.js-Koordinaten)."""
import math

import layout as L

G = L.GROUND


def yaw_to(p, target):
    dx, dz = target[0] - p[0], target[2] - p[2]
    return round(math.atan2(-dx, -dz), 3)


def spawn(x, z, room, look, y=0.0):
    return dict(pos=[x, y, z], yaw=yaw_to((x, y, z), (look[0], 0, look[1])), room=room)


SPAWNS = [
    spawn(-5.4, -3.4, 'living', (-1.0, -1.2)),
    spawn(-3.9, -5.38, 'living', (-1.1, -4.4)),
    spawn(-2.3, -10.6, 'kitchen', (-4.2, -6.0)),
    spawn(-5.95, -10.0, 'kitchen', (-1.1, -8.0)),
    spawn(3.3, -3.4, 'bedroom', (1.1, -3.5)),
    spawn(4.4, -5.45, 'bath', (1.1, -5.9)),
    spawn(0.15, -11.35, 'hall', (0.0, -3.0)),
    spawn(4.2, -10.55, 'dark', (1.1, -10.6)),
    spawn(12.4, -7.2, 'workshop', (8.0, -5.0)),
    spawn(7.4, -10.7, 'workshop', (6.0, -3.8)),
    spawn(12.3, -4.4, 'workshop', (9.0, -3.0)),
    spawn(-3.0, -16.0, 'yard', (0.0, -12.0), G),
    spawn(9.0, -17.0, 'yard', (8.0, -12.0), G),
    spawn(-10.6, -4.5, 'yard', (-7.0, 5.0), G),
    spawn(17.2, -10.4, 'yard', (14.0, -8.0), G),
    spawn(-10.8, -14.5, 'yard', (-5.0, -13.0), G),
]


def path(pts, y=0.0):
    return [[x, y, z] for x, z in pts]


PATROLS = [
    path([(0.0, -2.0), (0.0, -7.9), (-2.4, -8.0), (-4.2, -6.7), (-4.2, -5.1), (-4.9, -3.3), (-2.3, -1.2),
          (0.0, -1.2)]),
    path([(7.0, -4.6), (7.3, -10.0), (9.0, -10.75), (11.7, -10.85), (12.4, -7.3), (10.0, -4.5)]),
    path([(-9.0, -14.6), (0.0, -14.4), (6.5, -17.0), (14.6, -16.2), (17.0, -9.8)], G),
    path([(7.5, 9.5), (15.2, 6.0), (17.0, -4.5), (16.8, -8.0), (15.6, 0.5), (9.0, 8.0)], G),
    path([(0.0, -3.5), (2.3, -3.45), (3.5, -3.5), (4.6, -4.2), (4.55, -5.55), (2.3, -5.95), (0.0, -5.95)]),
    path([(-10.5, 7.0), (-10.8, -2.0), (-10.2, -11.5), (-4.0, -13.8)], G),
]

PROBES = [
    ('foyer', 0.0, -1.2), ('hall', 0.0, -4.6), ('hall', 0.0, -9.8), ('living', -4.2, -2.6), ('living', -2.2, -4.8),
    ('kitchen', -3.6, -9.6), ('kitchen', -5.2, -7.2), ('bedroom', 3.2, -2.3), ('bath', 3.0, -5.7),
    ('stairs', 1.6, -7.7), ('dark', 3.0, -10.6), ('workshop', 7.8, -5.8), ('workshop', 11.6, -9.6),
    ('workshop', 12.2, -4.6), ('yard', 0.0, 7.5), ('yard', 0.0, 1.5), ('yard', -10.5, -4.0), ('yard', 3.0, -16.0),
    ('yard', 17.0, -6.0), ('yard', 12.0, 3.0),
]


def probes():
    return [dict(pos=[x, 1.5 if r != 'yard' else 1.4, z], room=r) for r, x, z in PROBES]


def rooms():
    reverb = dict(foyer='small', hall='room', living='room', kitchen='room', bedroom='room', bath='small',
                  stairs='small', dark='small', workshop='hall')
    out = []
    for n, R in L.ROOMS.items():
        x0, x1, z0, z1 = R['rect']
        # bis zur Wandmitte erweitert: sonst liegen Türdurchgänge nur in 'yard' (Außen-Probe/-Hall im Haus)
        m = 0.085
        out.append(dict(name=n, min=[round(x0 - m, 3), 0.0, round(z0 - m, 3)],
                        max=[round(x1 + m, 3), R['h'], round(z1 + m, 3)], indoor=True, reverb=reverb[n]))
    out.append(dict(name='porch', min=[-3.4, 0.0, 0.28], max=[3.4, 2.7, 2.5], indoor=False, reverb='outdoor'))
    out.append(dict(name='yard', min=L.BOUNDS['min'], max=L.BOUNDS['max'], indoor=False, reverb='outdoor'))
    return out


SUN = dict(day=dict(dir=[-0.46, 0.68, 0.57], color=[1.0, 0.95, 0.87], intensity=1.1),
           night=dict(dir=[0.46, 0.68, 0.57], color=[0.52, 0.66, 1.0], intensity=0.16))
