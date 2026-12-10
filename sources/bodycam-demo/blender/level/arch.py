"""Architektur: Räume, Öffnungen, Türen, Fenster, Außenhaut, Dach, Veranda."""
import math
import random

from mathutils import Matrix, Vector

import layout as L
from geo import Builder, newell

V = Vector
UP = V((0, 1, 0))
CASING = 0.085
rnd = random.Random(11)


class Level:
    """Sammelt alles, was build.py später in Blender-Objekte verwandelt."""

    def __init__(self):
        self.B = Builder()
        self.col = []        # (surface, center, size, yaw, rot3 oder None)
        self.col_mesh = []   # (surface, points, faces)
        self.glass = {}      # id -> [(pts, uvs)]
        self.col_glass = {}  # id -> (center, size)
        self.doors = []      # dict(name, pos, yaw, extras, builder)
        self.lamps = []      # dict(pos, color, power, day, night, node, size)
        self.emitters = {}   # node -> Builder (Leuchtmittel, je Lampe schaltbar)
        self.blockers = []   # (pts) nur fürs Backen: geschlossene Türen

    def cbox(self, surface, center, size, yaw=0.0):
        if min(size) <= 0.001:
            return
        self.col.append((surface, tuple(center), tuple(size), yaw))


# ---------------------------------------------------------------------------------------------- Hilfen
def side_frame(rect, side):
    x0, x1, z0, z1 = rect
    if side == 'n':
        return V((x0, 0, z0)), V((1, 0, 0)), V((0, 0, 1)), x1 - x0
    if side == 's':
        return V((x1, 0, z1)), V((-1, 0, 0)), V((0, 0, -1)), x1 - x0
    if side == 'w':
        return V((x0, 0, z1)), V((0, 0, -1)), V((1, 0, 0)), z1 - z0
    return V((x1, 0, z0)), V((0, 0, 1)), V((-1, 0, 0)), z1 - z0


def side_coord(rect, side):
    x0, x1, z0, z1 = rect
    return {'n': ('x', z0), 's': ('x', z1), 'w': ('z', x0), 'e': ('z', x1)}[side]


def openings_on(origin, right, length, axis, coord, y_base=0.0):
    """Öffnungen auf einer Wandfläche -> [(s0, s1, y0, y1, op)]."""
    out = []
    for op in L.OPENINGS:
        if op['axis'] != axis or not any(abs(f - coord) < 0.02 for f in op['faces']):
            continue
        a0, a1 = op['c'] - op['w'] / 2, op['c'] + op['w'] / 2
        if axis == 'x':
            s0, s1 = sorted(((a0 - origin.x) * right.x, (a1 - origin.x) * right.x))
        else:
            s0, s1 = sorted(((a0 - origin.z) * right.z, (a1 - origin.z) * right.z))
        if s1 <= 0.001 or s0 >= length - 0.001:
            continue
        out.append((s0, s1, op['y0'], op['y1'], op))
    return sorted(out, key=lambda o: o[0])


def wall_rects(length, holes, y0, y1):
    """Rechteck (0..length, y0..y1) minus Löcher [(s0,s1,hy0,hy1)] -> [(sa, sb, ya, yb)]."""
    xs = {0.0, length}
    for h in holes:
        xs.add(min(max(h[0], 0), length))
        xs.add(min(max(h[1], 0), length))
    xs = sorted(xs)
    out = []
    for a, b in zip(xs, xs[1:]):
        if b - a < 0.002:
            continue
        mid = (a + b) / 2
        cuts = sorted((h[2], h[3]) for h in holes if h[0] < mid < h[1])
        y = y0
        for c0, c1 in cuts:
            if c0 > y:
                out.append((a, b, y, min(c0, y1)))
            y = max(y, c1)
        if y < y1:
            out.append((a, b, y, y1))
    return [r for r in out if r[3] - r[2] > 0.002 and r[1] - r[0] > 0.002]


def intervals(length, blocks):
    """0..length minus Blöcke [(a,b)] -> freie Abschnitte mit Flags (Ecke am Anfang/Ende)."""
    out = []
    s = 0.0
    for a, b in sorted(blocks):
        a, b = max(a, 0.0), min(b, length)
        if a > s + 0.01:
            out.append((s, a, s <= 0.001, False))
        s = max(s, b)
    if s < length - 0.01:
        out.append((s, length, s <= 0.001, True))
    return out


def floor_quad(lv, room, mat, x0, x1, z0, z1, y, chart, org, along_x, tile, kind='vis', dens=1.0):
    pts = [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)]
    off = (0.37, 0.11)
    uvs = []
    for p in pts:
        if along_x:   # Bretter laufen entlang x
            uvs.append(((p[2] + off[0]) / tile[0], (p[0] + off[1]) / tile[1]))
        else:
            uvs.append(((p[0] + off[0]) / tile[0], (p[2] + off[1]) / tile[1]))
    lv.B.chart(chart, room, dens)
    lv.B.face(room, mat, pts, uvs, chart, [(p[0] - org[0], p[2] - org[1]) for p in pts], kind=kind)


# ---------------------------------------------------------------------------------------------- Räume
PROFILE_BASE = [(0.022, 0.0), (0.022, 0.085), (0.015, 0.105), (0.006, 0.118), (0.0, 0.122)]
PROFILE_CROWN = [(0.0, -0.095), (0.014, -0.09), (0.02, -0.068), (0.045, -0.04), (0.062, -0.022), (0.082, -0.016),
                 (0.085, 0.0)]
PROFILE_RAIL = [(0.012, 0.928), (0.03, 0.94), (0.034, 0.965), (0.024, 0.972), (0.024, 0.99), (0.0, 0.998)]


def build_rooms(lv, mats):
    B = lv.B
    for name, R in L.ROOMS.items():
        rect = R['rect']
        x0, x1, z0, z1 = rect
        h = R['h']
        for side in 'nswe':
            origin, right, normal, length = side_frame(rect, side)
            axis, coord = side_coord(rect, side)
            ops = openings_on(origin, right, length, axis, coord)
            mat = R.get('sides', {}).get(side, R['wall'])
            holes = []
            for s0, s1, y0, y1, op in ops:
                m = CASING - 0.012 if op['kind'] != 'gate' else 0.0
                holes.append((s0 - m, s1 + m, y0 - m if y0 > 0 else -1, y1 + m))
            yb = 0.112 if R.get('base') else 0.0
            if R.get('wainscot'):
                yb = 0.97
            if R.get('tiles'):
                yb = R['tiles']
            yt = h - 0.088 if R.get('crown') else h
            tm = mats[mat]['tile']
            uoff = rnd.random() * tm[0]
            chart = f'{name}:wall:{side}'
            B.chart(chart, name, 1.0)
            for a, b, ya, ybb in wall_rects(length, holes, yb, yt):
                B.rect(name, mat, origin + right * a + UP * ya, right, UP, b - a, ybb - ya, tile=tm,
                       uvoff=(uoff, 0), chart=chart, cuv=(a, ya))
            # Kollision: halbe Wandstärke nach außen, Enden um die Wandstärke verlängert
            surf = 'concrete' if mat.startswith('brick') else 'plaster'
            ext = 0.08
            choles = [(s0 + ext, s1 + ext, y0 if y0 > 0 else -1, y1) for s0, s1, y0, y1, op in ops]
            for a, b, ya, ybb in wall_rects(length + 2 * ext, choles, 0.0, h + 0.05):
                s = (a + b) / 2 - ext
                c = origin + right * s - normal * 0.045 + UP * ((ya + ybb) / 2)
                size = (b - a, ybb - ya, 0.09) if abs(right.x) > 0.5 else (0.09, ybb - ya, b - a)
                lv.cbox(surf, c, size)

            # Fliesenspiegel (Bad)
            if R.get('tiles'):
                th = R['tiles']
                blocks = [(o[0] - CASING + 0.012, o[1] + CASING - 0.012) for o in ops if o[2] < th]
                for a, b, c0, c1 in intervals(length, blocks):
                    B.rect(name, 'tile_white', origin + right * a + normal * 0.012, right, UP, b - a, th,
                           tile=mats['tile_white']['tile'], uvoff=(0.0, 0.0), chart=f'{name}:tile:{side}',
                           cuv=(a, 0))
                    B.molding(name, 'trim', origin + right * a, right, normal, b - a,
                              [(0.012, th - 0.002), (0.026, th + 0.004), (0.026, th + 0.03), (0.0, th + 0.036)],
                              mitre=(c0, c1))
            # Täfelung
            if R.get('wainscot'):
                blocks = [(o[0] - CASING, o[1] + CASING) for o in ops if o[2] < 0.95]
                for a, b, c0, c1 in intervals(length, blocks):
                    B.rect(name, 'wainscot', origin + right * a + normal * 0.012 + UP * 0.11, right, UP, b - a,
                           0.83, tile=(1.0, 1.0), uvoff=(rnd.random(), 0.02), chart=f'{name}:wains:{side}',
                           cuv=(a, 0.11))
                    B.molding(name, 'trim', origin + right * a, right, normal, b - a, PROFILE_RAIL, mitre=(c0, c1))
            # Sockelleisten
            if R.get('base'):
                blocks = [(o[0] - CASING, o[1] + CASING) for o in ops if o[2] <= 0.01]
                for a, b, c0, c1 in intervals(length, blocks):
                    B.molding(name, 'trim', origin + right * a, right, normal, b - a, PROFILE_BASE, mitre=(c0, c1))
            if R.get('crown'):
                B.molding(name, 'trim', origin + right * 0, right, normal, length,
                          [(d, y + h) for d, y in PROFILE_CROWN], mitre=(True, True))

        # Boden
        fm = R['floor']
        floor_quad(lv, name, fm, x0, x1, z0, z1, 0.0, f'{name}:floor', (x0, z0), (x1 - x0) > (z1 - z0),
                   mats[fm]['tile'], dens=1.0)
        lv.cbox(mats[fm]['surface'], ((x0 + x1) / 2, -0.15, (z0 + z1) / 2), (x1 - x0 + 0.16, 0.3, z1 - z0 + 0.16))


def ceiling_rect(lv, room, x0, x1, z0, z1, y, org, mats, mat='ceiling', dens=0.8):
    pts = [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)]
    tm = mats[mat]['tile']
    uvs = [((p[0] + org[0] * 0.3) / tm[0], (p[2] + 1.3) / tm[1]) for p in pts]
    chart = f'{room}:ceil'
    lv.B.chart(chart, room, dens)
    lv.B.face(room, mat, pts, uvs, chart, [(p[0] - org[0], p[2] - org[1]) for p in pts])


def ragged_edge(lv, room, hx0, hx1, hz0, hz1, y, org, mats, seed=3):
    """Ausgefranster Putzrand rund um ein Deckenloch."""
    r = random.Random(seed)
    corners = [(hx0, hz0, hx1, hz0, 0, 1), (hx1, hz0, hx1, hz1, -1, 0), (hx1, hz1, hx0, hz1, 0, -1),
               (hx0, hz1, hx0, hz0, 1, 0)]
    tm = mats['ceiling']['tile']
    for ax, az, bx, bz, nx, nz in corners:
        n = max(3, int(math.hypot(bx - ax, bz - az) / 0.09))
        prev = 0.01
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            d = r.random() ** 2 * 0.16 + 0.005
            p0 = (ax + (bx - ax) * t0, y - 0.002, az + (bz - az) * t0)
            p1 = (ax + (bx - ax) * t1, y - 0.002, az + (bz - az) * t1)
            q1 = (p1[0] + nx * d, y - 0.002 - d * 0.25, p1[2] + nz * d)
            q0 = (p0[0] + nx * prev, y - 0.002 - prev * 0.25, p0[2] + nz * prev)
            prev = d
            pts = [p0, p1, q1, q0]
            if newell([V(p) for p in pts]).y > 0:
                pts = pts[::-1]
            uvs = [(p[0] / tm[0], p[2] / tm[1]) for p in pts]
            lv.B.face(room, 'ceiling', pts, uvs, f'{room}:ceil', [(p[0] - org[0], p[2] - org[1]) for p in pts])
            # Rückseite (von oben im Loch unsichtbar) weggelassen
            # Putzkante
            e = [q0, q1, (q1[0], y + 0.025, q1[2]), (q0[0], y + 0.025, q0[2])]
            if newell([V(p) for p in e]).dot(V((nx, 0, nz))) < 0:
                e = e[::-1]
            lv.B.face(room, 'void', e, [(0, 0)] * 4, f'{room}:ceil', [(p[0] - org[0], p[2] - org[1]) for p in e],
                      kind='borrow')


def hole_shaft(lv, room, hx0, hx1, hz0, hz1, y, mats, depth=0.9, joist_axis='z'):
    """Dunkler Hohlraum mit Balken über dem Deckenloch."""
    B = lv.B
    top = y + depth
    m = 0.25
    X0, X1, Z0, Z1 = hx0 - m, hx1 + m, hz0 - m, hz1 + m
    chart = f'{room}:shaft'
    B.rect(room, 'wood_raw', (X0, y + 0.03, Z0), V((1, 0, 0)), UP, X1 - X0, top - y - 0.03, tile=(1.2, 1.2),
           chart=chart + 'n', dens=0.35)
    B.rect(room, 'wood_raw', (X1, y + 0.03, Z1), V((-1, 0, 0)), UP, X1 - X0, top - y - 0.03, tile=(1.2, 1.2),
           chart=chart + 's', dens=0.35)
    B.rect(room, 'wood_raw', (X0, y + 0.03, Z1), V((0, 0, -1)), UP, Z1 - Z0, top - y - 0.03, tile=(1.2, 1.2),
           chart=chart + 'w', dens=0.35)
    B.rect(room, 'wood_raw', (X1, y + 0.03, Z0), V((0, 0, 1)), UP, Z1 - Z0, top - y - 0.03, tile=(1.2, 1.2),
           chart=chart + 'e', dens=0.35)
    pts = [(X0, top, Z0), (X1, top, Z0), (X1, top, Z1), (X0, top, Z1)]
    B.chart(chart + 't', room, 0.35)
    B.face(room, 'wood_raw', pts, [(p[2] / 1.2, p[0] / 1.2) for p in pts], chart + 't',
           [(p[0] - X0, p[2] - Z0) for p in pts])
    n = max(2, int((hx1 - hx0 if joist_axis == 'z' else hz1 - hz0) / 0.45) + 1)
    for i in range(n):
        t = (i + 0.5) / n
        if joist_axis == 'z':
            B.box(room, 'wood_raw', (hx0 + (hx1 - hx0) * t, y + 0.13, (hz0 + hz1) / 2), (0.07, 0.18, Z1 - Z0 - 0.02),
                  grain='z', dens=0.5)
        else:
            B.box(room, 'wood_raw', ((hx0 + hx1) / 2, y + 0.13, hz0 + (hz1 - hz0) * t), (X1 - X0 - 0.02, 0.18, 0.07),
                  grain='x', dens=0.5)


CEIL_HOLES = {
    'hall': [(-0.45, 0.6, -10.1, -9.1)],
    'stairs': [(2.55, 5.55, -9.0, -8.0)],
    'bedroom': [(3.9, 4.9, -3.3, -2.4)],
}


def build_ceilings(lv, mats):
    for name, R in L.ROOMS.items():
        if R.get('ceiling', 'x') is None:
            continue
        x0, x1, z0, z1 = R['rect']
        h = R['h']
        holes = CEIL_HOLES.get(name, [])
        # Rechteck minus Löcher
        xs = sorted({x0, x1, *[v for hh in holes for v in hh[:2]]})
        zs = sorted({z0, z1, *[v for hh in holes for v in hh[2:]]})
        for a, b in zip(xs, xs[1:]):
            for c, d in zip(zs, zs[1:]):
                mx, mz = (a + b) / 2, (c + d) / 2
                if any(hh[0] < mx < hh[1] and hh[2] < mz < hh[3] for hh in holes):
                    continue
                ceiling_rect(lv, name, a, b, c, d, h, (x0, z0), mats)
        for i, hh in enumerate(holes):
            if name != 'stairs':
                ragged_edge(lv, name, *hh, h, (x0, z0), mats, seed=5 + i)
            hole_shaft(lv, name, *hh, h, mats, joist_axis='z' if name != 'stairs' else 'x')
        lv.cbox('plaster', ((x0 + x1) / 2, h + 0.1, (z0 + z1) / 2), (x1 - x0, 0.16, z1 - z0))


# ---------------------------------------------------------------------------------------------- Öffnungen
def op_frame(op):
    """(a, y, d) -> Weltpunkt; d = Tiefe von faces[0] nach faces[1]."""
    fa, fb = op['faces']
    if op['axis'] == 'x':
        return lambda a, y, d: V((a, y, fa + d)), V((1, 0, 0)), V((0, 0, 1)), fb - fa
    return lambda a, y, d: V((fa + d, y, a)), V((0, 0, 1)), V((1, 0, 0)), fb - fa


def face_quad(lv, room, mat, pts, normal, mats, chart, uv1, tile=None):
    n = newell(pts)
    if n.dot(normal) < 0:
        pts = pts[::-1]
        uv1 = uv1[::-1]
    t = tile or mats[mat]['tile']
    ax = max(range(3), key=lambda k: abs(normal[k]))
    u, v = [(2, 1), (0, 2), (0, 1)][ax]
    lv.B.chart(chart, room, 0.9)
    lv.B.face(room, mat, pts, [(p[u] / t[0], p[v] / t[1]) for p in pts], chart, uv1)


def op_rooms(op):
    return [r for r in op['rooms'] if r]


def box_axis(lv, room, mat, P, A, Dn, a, y, d, sa, sy, sd, **kw):
    """Box in Öffnungskoordinaten (a entlang Wand, d Tiefe)."""
    c = P(a, y, d)
    size = (sa, sy, sd) if abs(A.x) > 0.5 else (sd, sy, sa)
    if kw.get('grain') == 'a':
        kw['grain'] = 'x' if abs(A.x) > 0.5 else 'z'
    lv.B.box(room, mat, c, size, **kw)


def build_openings(lv, mats):
    for op in L.OPENINGS:
        P, A, Dn, depth = op_frame(op)
        a0, a1 = op['c'] - op['w'] / 2, op['c'] + op['w'] / 2
        y0, y1 = op['y0'], op['y1']
        rooms = op_rooms(op)
        room = rooms[0]
        rmat = 'trim'
        if op['kind'] in ('window',):
            rmat = 'trim'
        if op['kind'] == 'gate' or op.get('industrial'):
            rmat = 'concrete'
        cid = f"{room}:rev:{op['id']}"
        # Laibungen
        face_quad(lv, room, rmat, [P(a0, y0, 0), P(a0, y0, depth), P(a0, y1, depth), P(a0, y1, 0)], A, mats,
                  cid + 'L', [(0, 0), (depth, 0), (depth, y1 - y0), (0, y1 - y0)])
        face_quad(lv, room, rmat, [P(a1, y0, 0), P(a1, y0, depth), P(a1, y1, depth), P(a1, y1, 0)], -A, mats,
                  cid + 'R', [(0, 0), (depth, 0), (depth, y1 - y0), (0, y1 - y0)])
        face_quad(lv, room, rmat, [P(a0, y1, 0), P(a1, y1, 0), P(a1, y1, depth), P(a0, y1, depth)], V((0, -1, 0)),
                  mats, cid + 'T', [(0, 0), (op['w'], 0), (op['w'], depth), (0, depth)])
        if y0 > 0:
            face_quad(lv, room, rmat, [P(a0, y0, 0), P(a1, y0, 0), P(a1, y0, depth), P(a0, y0, depth)], V((0, 1, 0)),
                      mats, cid + 'B', [(0, 0), (op['w'], 0), (op['w'], depth), (0, depth)])
        else:
            fm = L.ROOMS[room]['floor']
            face_quad(lv, room, fm, [P(a0, 0, 0), P(a1, 0, 0), P(a1, 0, depth), P(a0, 0, depth)], V((0, 1, 0)), mats,
                      cid + 'F', [(0, 0), (op['w'], 0), (op['w'], depth), (0, depth)])
            lv.cbox(mats[fm]['surface'], P(op['c'], -0.15, depth / 2),
                    (op['w'], 0.3, depth) if abs(A.x) > 0.5 else (depth, 0.3, op['w']))
            if op['kind'] == 'door':   # Schwelle
                box_axis(lv, room, 'wood_old', P, A, Dn, op['c'], 0.007, depth / 2, op['w'], 0.014, depth + 0.02,
                         bevel=0.005, grain='a', skip=('-y',))
        # Zargen / Bekleidung auf beiden Seiten
        if op['kind'] != 'gate' and not op.get('industrial'):
            for d, sg, rm in ((0.0, -1, None), (depth, 1, None)):
                face_val = op['faces'][0] if sg < 0 else op['faces'][1]
                rm = None
                for r in rooms:
                    x0, x1, z0, z1 = L.ROOMS[r]['rect']
                    vals = (z0, z1) if op['axis'] == 'x' else (x0, x1)
                    if any(abs(face_val - v) < 0.02 for v in vals):
                        rm = r
                exterior = rm is None
                rm = rm or room
                dc = d + sg * 0.0105
                top = y1
                bottom = y0 if y0 > 0 else 0.0
                for ac in (a0 - CASING / 2 + 0.006, a1 + CASING / 2 - 0.006):
                    box_axis(lv, rm, 'trim', P, A, Dn, ac, (bottom + top) / 2, dc, CASING, top - bottom, 0.021,
                             bevel=0.007, grain='y', skip=('-y',) if bottom == 0 else ())
                box_axis(lv, rm, 'trim', P, A, Dn, op['c'], top + CASING / 2 - 0.006, dc + sg * 0.001,
                         op['w'] + 2 * CASING, CASING, 0.022, bevel=0.007, grain='a')
                box_axis(lv, rm, 'trim', P, A, Dn, op['c'], top + CASING - 0.002, d + sg * 0.018,
                         op['w'] + 2 * CASING + 0.04, 0.022, 0.036, bevel=0.006, grain='a')
                if y0 > 0:
                    # Fensterbank + Schürze
                    box_axis(lv, rm, 'trim', P, A, Dn, op['c'], y0 - 0.018, d + sg * 0.03, op['w'] + 2 * CASING + 0.06,
                             0.034, 0.075, bevel=0.008, grain='a')
                    box_axis(lv, rm, 'trim', P, A, Dn, op['c'], y0 - 0.075, dc, op['w'] + 2 * CASING - 0.02,
                             0.08, 0.018, bevel=0.005, grain='a')
        if op['kind'] == 'window':
            build_window(lv, mats, op)
        if op['kind'] == 'door':
            build_door(lv, mats, op)


def build_window(lv, mats, op):
    P, A, Dn, depth = op_frame(op)
    room = op_rooms(op)[0]
    x0, x1, z0, z1 = L.ROOMS[room]['rect']
    vals = (z0, z1) if op['axis'] == 'x' else (x0, x1)
    inner_is_0 = any(abs(op['faces'][0] - v) < 0.02 for v in vals)
    outer_d = depth if inner_is_0 else 0.0
    sg = -1 if inner_is_0 else 1                     # Richtung von außen nach innen in d
    d0 = outer_d + sg * 0.085
    a0, a1 = op['c'] - op['w'] / 2, op['c'] + op['w'] / 2
    y0, y1 = op['y0'], op['y1']
    ind = op.get('industrial')
    fm = 'metal_dark' if ind else 'trim'
    gid = op['id']
    broken = op.get('broken')
    r = random.Random(sum(map(ord, gid)))
    F = 0.045 if ind else 0.055

    def bx(a, y, w, h, dd=0.06, mat=fm, **kw):
        box_axis(lv, room, mat, P, A, Dn, a, y, d0, w, h, dd, bevel=0.004 if ind else 0.007,
                 grain='a' if w > h else 'y', **kw)

    bx(a0 + F / 2, (y0 + y1) / 2, F, y1 - y0, 0.075)
    bx(a1 - F / 2, (y0 + y1) / 2, F, y1 - y0, 0.075)
    bx(op['c'], y1 - F / 2, op['w'] - 2 * F, F, 0.074)
    bx(op['c'], y0 + F / 2, op['w'] - 2 * F, F + 0.004, 0.077)
    glass = lv.glass.setdefault(gid, [])
    ia0, ia1, iy0, iy1 = a0 + F, a1 - F, y0 + F, y1 - F
    if ind:
        nx, ny = 4, 3
        pw, ph = (ia1 - ia0) / nx, (iy1 - iy0) / ny
        for i in range(1, nx):
            bx(ia0 + pw * i, (iy0 + iy1) / 2, 0.026, iy1 - iy0, 0.036)
        for j in range(1, ny):
            bx(op['c'], iy0 + ph * j, ia1 - ia0, 0.025, 0.034)
        for i in range(nx):
            for j in range(ny):
                if broken and r.random() < 0.45:
                    continue
                add_pane(glass, P, ia0 + pw * i, ia0 + pw * (i + 1), iy0 + ph * j, iy0 + ph * (j + 1), d0, r)
    else:
        two = op['w'] >= 0.95
        spans = [(ia0, op['c'] - 0.025), (op['c'] + 0.025, ia1)] if two else [(ia0, ia1)]
        if two:
            bx(op['c'], (iy0 + iy1) / 2, 0.05, iy1 - iy0, 0.066)
        S = 0.038
        rows = 1 if op.get('transom') else 3
        cols = 3 if op.get('transom') else 2
        for si, (s0, s1) in enumerate(spans):
            bx(s0 + S / 2, (iy0 + iy1) / 2, S, iy1 - iy0, 0.045)
            bx(s1 - S / 2, (iy0 + iy1) / 2, S, iy1 - iy0, 0.046)
            bx((s0 + s1) / 2, iy1 - S / 2, s1 - s0 - 2 * S, S, 0.044)
            bx((s0 + s1) / 2, iy0 + S / 2, s1 - s0 - 2 * S, S + 0.006, 0.047)
            ga0, ga1, gy0, gy1 = s0 + S, s1 - S, iy0 + S, iy1 - S
            gw, gh = (ga1 - ga0) / cols, (gy1 - gy0) / rows
            for i in range(1, cols):
                bx(ga0 + gw * i, (gy0 + gy1) / 2, 0.02, gy1 - gy0, 0.03)
            for j in range(1, rows):
                if broken and r.random() < 0.25:
                    continue
                bx((ga0 + ga1) / 2, gy0 + gh * j, ga1 - ga0, 0.019, 0.028)
            for i in range(cols):
                for j in range(rows):
                    if broken and r.random() < 0.55:
                        continue
                    add_pane(glass, P, ga0 + gw * i, ga0 + gw * (i + 1), gy0 + gh * j, gy0 + gh * (j + 1), d0, r)
    if not glass:
        del lv.glass[gid]
    else:
        size = (op['w'], y1 - y0, 0.03) if abs(A.x) > 0.5 else (0.03, y1 - y0, op['w'])
        lv.col_glass[gid] = (P(op['c'], (y0 + y1) / 2, d0), size)
    # feste Kollision: Brüstung wird durch die Wand abgedeckt; Rahmen hält Kugeln nicht auf
    if op.get('boards'):
        inner_d = 0.0 if inner_is_0 else depth
        for k, (yy, tilt) in enumerate(((y0 + 0.2, 0.10), (y0 + 0.62, -0.07), (y0 + 1.08, 0.13))):
            c = P(op['c'] + (r.random() - 0.5) * 0.08, yy, inner_d - sg * 0.0 + (1 if not inner_is_0 else -1) * 0.04)
            rot = Matrix.Rotation(tilt, 3, 'X' if abs(A.z) > 0.5 else 'Z')
            size = (op['w'] + 0.32, 0.16, 0.028) if abs(A.x) > 0.5 else (0.028, 0.16, op['w'] + 0.32)
            lv.B.box(room, 'wood_old', c, size, rot=rot, grain='x' if abs(A.x) > 0.5 else 'z', bevel=0.004)
            lv.cbox('wood', c, size)


def add_pane(glass, P, a0, a1, y0, y1, d, r):
    u, v = r.random(), r.random()
    sx, sy = (a1 - a0) / 1.0, (y1 - y0) / 1.0
    pts = [P(a0, y0, d), P(a1, y0, d), P(a1, y1, d), P(a0, y1, d)]
    glass.append((pts, [(u, v), (u + sx, v), (u + sx, v + sy), (u, v + sy)]))


# ---------------------------------------------------------------------------------------------- Türen
def door_leaf(mats, w, h, t, style, hinge_side_hi, seed):
    """Türblatt in lokalen Koordinaten: x 0..w ab Scharnier, y 0..h, z = Dicke."""
    D = Builder()
    r = random.Random(seed)
    room = 'door'
    st = 0.115                          # Rahmenholzbreite
    mat = 'door_paint'

    def bx(x, y, sx, sy, sz=t, z=0.0, m=mat, bevel=0.004, **kw):
        D.box(room, m, (x, y, z), (sx, sy, sz), bevel=bevel, tile=2.2, **kw)

    ybot = 0.008
    H_ = h - ybot
    bx(st / 2, ybot + H_ / 2, st, H_, grain='y')
    bx(w - st / 2, ybot + H_ / 2, st, H_, grain='y')
    rails = [(ybot, 0.22), (0.86, 0.15), (h - 0.50, 0.11), (h - 0.12, 0.12)]
    for yy, hh in rails:
        bx(w / 2, yy + hh / 2, w - 2 * st, hh, grain='x')
    mull = 0.09
    if style == 'panel':
        for (ya, yb) in ((ybot + 0.22, 0.86), (1.01, h - 0.50), (h - 0.39, h - 0.12)):
            bx(w / 2, (ya + yb) / 2, mull, yb - ya, grain='y')
            for xa, xb in ((st, w / 2 - mull / 2), (w / 2 + mull / 2, w - st)):
                bx((xa + xb) / 2, (ya + yb) / 2, xb - xa, yb - ya, sz=t * 0.3)
                # erhabene Füllung beidseitig
                for sz_ in (1, -1):
                    bx((xa + xb) / 2, (ya + yb) / 2, xb - xa - 0.07, yb - ya - 0.07, sz=t * 0.3,
                       z=sz_ * t * 0.22, bevel=0.011)
                    for yy in (ya + 0.009, yb - 0.009):
                        bx((xa + xb) / 2, yy, xb - xa, 0.018, sz=0.012, z=sz_ * (t * 0.38), bevel=0.005)
                    for xx in (xa + 0.009, xb - 0.009):
                        bx(xx, (ya + yb) / 2, 0.018, yb - ya - 0.036, sz=0.0118, z=sz_ * (t * 0.38), bevel=0.005)
    else:
        ya, yb = ybot + 0.22, 0.86
        bx(w / 2, (ya + yb) / 2, w - 2 * st, yb - ya, sz=t * 0.35)
        for sz_ in (1, -1):
            bx(w / 2, (ya + yb) / 2, w - 2 * st - 0.08, yb - ya - 0.08, sz=t * 0.3, z=sz_ * t * 0.2, bevel=0.01)
        ga0, ga1, gy0, gy1 = st, w - st, 1.01, h - 0.12
        bx(w / 2, h - 0.445, w - 2 * st, 0.11, sz=t * 0.98)
        cols = 2 if w < 0.8 else 3
        for i in range(1, cols):
            bx(ga0 + (ga1 - ga0) * i / cols, (gy0 + gy1) / 2, 0.024, gy1 - gy0, sz=t * 0.7)
        for j in range(1, 4):
            bx(w / 2, gy0 + (gy1 - gy0) * j / 4, ga1 - ga0, 0.022, sz=t * 0.66)
        pts = [(ga0, gy0, 0.0), (ga1, gy0, 0.0), (ga1, gy1, 0.0), (ga0, gy1, 0.0)]
        D.face(room, 'glass', pts, [(0, 0), (1, 0), (1, 1), (0, 1)], 'door:g', [(0, 0)] * 4)
    # Griffe: Rosette + Knauf auf beiden Seiten, Schlossplatte
    kx, ky = w - 0.062, 0.99
    for sz_ in (1, -1):
        zf = sz_ * t / 2
        D.box(room, 'brass', (kx, ky - 0.03, zf + sz_ * 0.003), (0.042, 0.16, 0.006), bevel=0.0025)
        rot = Matrix.Rotation(math.radians(90) * sz_, 3, 'X')
        D.lathe(room, 'brass', (kx, ky, zf), [(0.011, 0.004), (0.011, 0.03), (0.021, 0.038), (0.03, 0.052),
                                              (0.027, 0.066), (0.012, 0.073), (0.0, 0.074)], seg=12, rot=rot)
    # Scharniere
    for yy in (0.22, h / 2, h - 0.22):
        D.lathe(room, 'brass', (-0.004, yy - 0.05, 0.0), [(0.009, 0.0), (0.009, 0.1)], seg=8, cap_top=True,
                cap_bottom=True)
    return D


def merge_static(lv, D, pos, yaw, name, w, h, t):
    """Dauerhaft offenes Türblatt: statische Geometrie mit Lightmap und Kollision (Scheiben sind zerbrochen).

    Die Engine kennt nur eine Ruhelage je Tür; weit offen stehende Blätter wären dort "geschlossen".
    """
    B = lv.B
    R = Matrix.Rotation(yaw, 3, 'Y')
    P0 = Vector(pos)
    c = P0 + R @ Vector((w / 2, h / 2, 0))
    room = next((n for n, r in L.ROOMS.items()
                 if r['rect'][0] <= c.x <= r['rect'][1] and r['rect'][2] <= c.z <= r['rect'][3]), 'out')
    for (kind, _, mat), b in D.buckets.items():
        if mat == 'glass':
            continue
        for fi, f in enumerate(b.f):
            old = b.chart[fi]
            cid = f'{name}:{old}'
            B.chart(cid, room, D.charts.get(old, {}).get('dens', 1.0))
            B.face(room, mat, [P0 + R @ b.v[i] for i in f], [b.uv0[i] for i in f], cid, [b.uv1[i] for i in f],
                   normals=[R @ b.n[i] for i in f], kind=kind)
    lv.cbox('wood', c, (w, h, t), yaw)


def build_door(lv, mats, op):
    spec = op['door']
    P, A, Dn, depth = op_frame(op)
    a0, a1 = op['c'] - op['w'] / 2, op['c'] + op['w'] / 2
    fa, fb = op['faces']
    into = spec['into']
    into_is_a = abs(into - fa) < 0.02
    t = 0.045
    d_leaf = t / 2 + 0.008 if into_is_a else depth - t / 2 - 0.008
    h = op['y1'] - 0.025
    leaves = []
    if spec.get('double'):
        w = op['w'] / 2 - 0.012
        leaves = [('lo', w, spec['open'][0], '_a'), ('hi', w, spec['open'][1], '_b')]
    else:
        leaves = [(spec['hinge'], op['w'] - 0.022, spec['open'], '')]
    for hinge, w, open_, suffix in leaves:
        a = a0 + 0.011 if hinge == 'lo' else a1 - 0.011
        pos = P(a, 0.0, d_leaf)
        if op['axis'] == 'x':
            if hinge == 'lo':
                yaw0, sw = 0.0, (1 if into_is_a else -1)
            else:
                yaw0, sw = math.pi, (1 if not into_is_a else -1)
        else:
            if hinge == 'lo':
                yaw0, sw = -math.pi / 2, (1 if not into_is_a else -1)
            else:
                yaw0, sw = math.pi / 2, (1 if into_is_a else -1)
        name = f"door_{op['id']}{suffix}"
        D = door_leaf(mats, w, h, t, spec['style'], hinge == 'hi', len(lv.doors) + 3)
        # Engine: startAngle ist die absolute Anfangslage um +Y (Winkel 0 der Türphysik), gleich der Knotenrotation
        yaw = yaw0 + sw * open_
        if open_ >= 0.8:
            merge_static(lv, D, pos, yaw, name, w, h, t)
            continue
        lv.doors.append(dict(name=name, pos=pos, yaw=yaw, closed=yaw0, builder=D, op=op['id'],
                             extras=dict(width=round(w, 3), height=round(h, 3), thickness=t, swing=sw,
                                         startAngle=round(yaw, 4), surface='wood')))
    # Backen: fast geschlossene Türen sperren das Licht ab
    opens = spec['open'] if isinstance(spec['open'], (list, tuple)) else [spec['open']]
    if max(opens) < 0.2:
        lv.blockers.append([P(a0, 0, d_leaf), P(a1, 0, d_leaf), P(a1, op['y1'], d_leaf), P(a0, op['y1'], d_leaf)])


# ---------------------------------------------------------------------------------------------- Außenhaut
def build_exterior(lv, mats):
    B = lv.B
    room = 'out'
    segs = list(L.EXTERIOR)
    for i, (p0, p1, h, mat) in enumerate(segs):
        o = V((p0[0], 0, p0[1]))
        e = V((p1[0], 0, p1[1]))
        right = (e - o).normalized()
        length = (e - o).length
        normal = right.cross(UP).normalized()
        axis = 'x' if abs(right.x) > 0.5 else 'z'
        coord = p0[1] if axis == 'x' else p0[0]
        ops = openings_on(o, right, length, axis, coord)
        holes = [(s0 - 0.07, s1 + 0.07, y0 - 0.05 if y0 > 0 else -1, y1 + 0.07) if op['kind'] != 'gate' and
                 not op.get('industrial') else (s0, s1, y0 if y0 > 0 else -1, y1) for s0, s1, y0, y1, op in ops]
        tm = mats[mat]['tile']
        chart = f'out:ext{i}'
        for a, b, ya, yb in wall_rects(length, holes, 0.0, h):
            B.rect(room, mat, o + right * a + UP * ya, right, UP, b - a, yb - ya, tile=tm, uvoff=(i * 0.7, 0),
                   chart=chart, cuv=(a, ya))
        # Sockel
        dholes = [(s0, s1, -1, 1) for s0, s1, y0, y1, op in ops if y0 == 0]
        for a, b, ya, yb in wall_rects(length, dholes, 0.0, 1.0):
            B.rect(room, 'concrete', o + right * a + normal * 0.03 + UP * L.GROUND, right, UP, b - a,
                   -L.GROUND + 0.015, tile=(1.2, 1.2), chart=f'out:found{i}', cuv=(a, 0))
            B.rect(room, 'concrete', o + right * a + UP * 0.015 + normal * 0.03, right, -normal, b - a, 0.03,
                   tile=(1.2, 1.2), chart=f'out:foundt{i}', cuv=(a, 0))
        choles = [(s0, s1, y0 if y0 > 0 else -1, y1) for s0, s1, y0, y1, op in ops]
        surf = 'wood' if mat == 'siding' else 'concrete'
        for a, b, ya, yb in wall_rects(length, choles, -0.2, h):
            c = o + right * ((a + b) / 2) - normal * 0.1 + UP * ((ya + yb) / 2)
            size = (b - a, yb - ya, 0.2) if axis == 'x' else (0.2, yb - ya, b - a)
            lv.cbox(surf, c, size)
        # Eckbretter
        if mat == 'siding':
            B.box(room, 'trim', o + normal * 0.01 + right * 0.04 + UP * (h / 2), (0.1, h, 0.1), bevel=0.01, grain='y',
                  skip=('-y',))
    # Obergeschoss-Wand der Halle über dem Hausdach
    B.rect(room, 'brick_ext', (5.76, 3.0, -12.48), V((0, 0, 1)), UP, 9.76, 1.5, tile=mats['brick_ext']['tile'],
           chart='out:shopw', dens=0.5)
    build_roof(lv, mats)
    build_porch(lv, mats)
    build_gate(lv, mats)
    # Trittstein hinten
    for cx, w in ((-5.6, 1.5), (0.0, 1.5)):
        B.box(room, 'concrete', (cx, L.GROUND / 2 - 0.04, -12.72), (w, 0.08, 0.46), bevel=0.012, skip=('-y',))
        lv.cbox('concrete', (cx, L.GROUND / 2 - 0.1, -12.72), (w, 0.2, 0.46))
    B.box(room, 'concrete', (9.0, L.GROUND / 2 - 0.04, -2.46), (1.5, 0.08, 0.52), bevel=0.012, skip=('-y',))
    lv.cbox('concrete', (9.0, L.GROUND / 2 - 0.1, -2.46), (1.5, 0.2, 0.52))


def slab(lv, room, p00, p10, p11, p01, thick, top, bottom, edge, mats, chart, dens=0.6, tile_top=None):
    """Dachplatte: p00-p10 Traufe, p01-p11 First (von oben gegen den Uhrzeigersinn)."""
    B = lv.B
    p = [V(p00), V(p10), V(p11), V(p01)]
    if newell(p).y < 0:
        p = [p[1], p[0], p[3], p[2]]
    n = newell(p)
    q = [v - UP * thick for v in p]
    lu = (p[1] - p[0]).length
    lv_ = (p[3] - p[0]).length
    for pts, mat, cname, flip in ((p, top, chart + 't', False), (q, bottom, chart + 'b', True)):
        t = tile_top if (tile_top and not flip) else mats[mat]['tile']
        uvs = [(0, 0), (lu / t[0], 0), (lu / t[0], lv_ / t[1]), (0, lv_ / t[1])]
        uv1 = [(0, 0), (lu, 0), (lu, lv_), (0, lv_)]
        B.chart(cname, room, dens)
        if flip:
            pts, uvs, uv1 = pts[::-1], uvs[::-1], uv1[::-1]
        B.face(room, mat, pts, uvs, cname, uv1)
    for k in range(4):
        a, b = p[k], p[(k + 1) % 4]
        pts = [a, a - UP * thick, b - UP * thick, b]
        mid = (a + b) / 2
        ctr = (p[0] + p[1] + p[2] + p[3]) / 4
        if newell(pts).dot(mid - ctr) < 0:
            pts = pts[::-1]
        l = (b - a).length
        B.chart(f'{chart}e{k}', room, dens)
        B.face(room, edge, pts, [(0, 0), (0, thick), (l, thick), (l, 0)], f'{chart}e{k}',
               [(0, 0), (0, thick), (l, thick), (l, 0)])


def build_roof(lv, mats):
    B = lv.B
    ye, yr = 3.04, 5.15
    zs, zn, zr = 0.74, -12.94, -6.1
    xa, xb = -7.85, 5.76
    slope = (yr - ye) / (zs - 0.28 - zr + 0.28)
    # Süd- und Nordhang (leicht durchhängend wäre schöner, bleibt eben)
    slab(lv, 'out', (xa, ye, zs), (xb, ye, zs), (xb, yr, zr), (xa, yr, zr), 0.09, 'roof', 'wood_old', 'wood_old',
         mats, 'out:roofS')
    slab(lv, 'out', (xb, ye, zn), (xa, ye, zn), (xa, yr, zr), (xb, yr, zr), 0.09, 'roof', 'wood_old', 'wood_old',
         mats, 'out:roofN')
    # Giebel
    for x, nx in ((-7.38, -1), (5.88, 1)):
        base_y = 3.0
        tri = [V((x, base_y, 0.28)), V((x, base_y, -12.48)), V((x, yr - 0.14, zr))]
        if newell(tri).x * nx < 0:
            tri = [tri[1], tri[0], tri[2]]
        t = mats['siding']['tile']
        B.chart(f'out:gable{nx}', 'out', 0.5)
        B.face('out', 'siding', tri, [(p.z / t[0], p.y / t[1]) for p in tri], f'out:gable{nx}',
               [(p.z + 13, p.y) for p in tri])
    # Schornstein
    B.box('out', 'brick_red', (-4.4, 4.95, -7.2), (0.7, 1.5, 0.6), bevel=0.012, tile=2.2, dens=0.6)
    B.box('out', 'concrete', (-4.4, 5.75, -7.2), (0.86, 0.12, 0.76), bevel=0.02)
    # Dachrinne + Fallrohre
    for z in (zs + 0.03, zn - 0.03):
        B.tube('out', 'metal_rust', [(xa, ye - 0.07, z), (-1.0, ye - 0.085, z), (xb, ye - 0.1, z)], 0.055, sides=8)
    for x, z in ((-7.5, 0.4), (-7.5, -12.6), (5.7, 0.4)):
        B.tube('out', 'metal_rust', [(x, ye - 0.1, z + (0.35 if z > -1 else -0.35)), (x, ye - 0.35, z),
                                     (x, 0.25, z), (x, 0.05, z + (0.18 if z > -1 else -0.18))], 0.038, sides=8)
        lv.cbox('metal', (x, 1.4, z), (0.09, 2.8, 0.09))

    # Hallendach mit Oberlicht-Loch, Unterseite innen sichtbar
    hx0, hx1, hz0, hz1 = 8.9, 10.7, -8.6, -6.9
    X0, X1, Z0, Z1 = 5.5, 14.15, -12.75, -2.45
    y = L.HW
    xs = [X0, 5.76, hx0, hx1, 13.6, X1]
    zs_ = [Z0, -12.2, hz0, hz1, -3.0, Z1]
    for i in range(5):
        for j in range(5):
            a, b, c, d = xs[i], xs[i + 1], zs_[j], zs_[j + 1]
            if hx0 <= (a + b) / 2 <= hx1 and hz0 <= (c + d) / 2 <= hz1:
                continue
            inside = 5.76 <= (a + b) / 2 <= 13.6 and -12.2 <= (c + d) / 2 <= -3.0
            rm = 'workshop' if inside else 'out'
            # Unterseite
            pts = [(a, y, c), (b, y, c), (b, y, d), (a, y, d)]
            B.chart(f'{rm}:roofu', rm, 0.8 if inside else 0.4)
            B.face(rm, 'corrugated', pts, [(p[2] / 2.0, p[0] / 2.0) for p in pts], f'{rm}:roofu',
                   [(p[0] - X0, p[2] - Z0) for p in pts])
            top = [(a, y + 0.14, d), (b, y + 0.14, d), (b, y + 0.14, c), (a, y + 0.14, c)]
            B.chart('out:shoproof', 'out', 0.35)
            B.face('out', 'rusty_corr', top, [(p[0] / 2.0, p[2] / 2.0) for p in top], 'out:shoproof',
                   [(p[0] - X0, p[2] - Z0) for p in top])
    # Blende außen
    for (ax, az, bx_, bz) in ((X0, Z1, X1, Z1), (X1, Z1, X1, Z0), (X1, Z0, X0, Z0), (X0, Z0, X0, Z1)):
        o = V((ax, y, az))
        r = (V((bx_, y, bz)) - o)
        B.rect('out', 'metal_rust', o, r.normalized(), UP, r.length, 0.16, tile=(1, 1), dens=0.4)
    # Lochrand + herabhängendes Blech
    for (ax, az, bx_, bz, n) in ((hx0, hz1, hx0, hz0, (1, 0, 0)), (hx0, hz0, hx1, hz0, (0, 0, 1)),
                                 (hx1, hz0, hx1, hz1, (-1, 0, 0)), (hx1, hz1, hx0, hz1, (0, 0, -1))):
        o = V((ax, y, az))
        r = V((bx_, y, bz)) - o
        right = r.normalized()
        if right.cross(UP).dot(V(n)) < 0:
            o = o + r
            right = -right
        B.rect('workshop', 'metal_rust', o, right, UP, r.length, 0.14, tile=(1, 1))
    rot = Matrix.Rotation(math.radians(52), 3, 'Z') @ Matrix.Rotation(math.radians(12), 3, 'X')
    B.box('workshop', 'rusty_corr', (9.15, y - 0.42, -7.7), (1.15, 0.015, 0.8), rot=rot, bevel=0.0, tile=2.0)
    for a, b, c, d in ((X0, X1, Z0, hz0), (X0, X1, hz1, Z1), (X0, hx0, hz0, hz1), (hx1, X1, hz0, hz1)):
        lv.cbox('metal', ((a + b) / 2, y + 0.1, (c + d) / 2), (b - a, 0.14, d - c))
    # Stahlbinder
    for x in (7.5, 9.8, 11.9):
        za, zb = -12.2, -3.0
        for yy in (y - 0.04, y - 0.5):
            B.box('workshop', 'metal_rust', (x, yy, (za + zb) / 2), (0.06, 0.07, zb - za), bevel=0.004)
        n = 12
        for k in range(n):
            z0_ = za + (zb - za) * k / n
            z1_ = za + (zb - za) * (k + 1) / n
            a_, b_ = (y - 0.5, y - 0.04) if k % 2 == 0 else (y - 0.04, y - 0.5)
            B.tube('workshop', 'metal_rust', [(x, a_, z0_), (x, b_, z1_)], 0.018, sides=4, cap=False)
    for z in (-11.0, -9.2, -6.2, -4.2):
        B.box('workshop', 'metal_rust', (9.68, y - 0.035, z), (7.82, 0.05, 0.05), bevel=0.004)


def build_porch(lv, mats):
    B = lv.B
    x0, x1, z0, z1 = -3.3, 3.3, 0.30, 2.45
    n = int((x1 - x0) / 0.145)
    r = random.Random(5)
    for i in range(n):
        w = (x1 - x0) / n
        cx = x0 + w * (i + 0.5)
        end = z1 - (r.random() * 0.05 if r.random() < 0.8 else r.random() * 0.2)
        B.box('out', 'wood_old', (cx, -0.021 + r.random() * 0.004 - 0.002, (z0 + end) / 2), (w - 0.008, 0.04, end - z0),
              bevel=0.005, grain='z', dens=0.9)
    lv.cbox('wood', (0, -0.1, (z0 + z1) / 2), (x1 - x0, 0.2, z1 - z0))
    B.box('out', 'wood_raw', (0, -0.1, z1 - 0.06), (x1 - x0, 0.12, 0.03), grain='x', skip=('-y', '+y'))
    # Stufe
    B.box('out', 'wood_old', (0, -0.1, 2.62), (1.7, 0.05, 0.3), bevel=0.008, grain='x')
    B.box('out', 'wood_raw', (0, -0.145, 2.55), (1.6, 0.04, 0.04), grain='x', skip=('-y',))
    lv.cbox('wood', (0, -0.12, 2.62), (1.7, 0.1, 0.3))
    posts = [-3.18, -1.05, 1.05, 3.18]
    for px in posts:
        B.box('out', 'trim', (px, 1.28, 2.34), (0.12, 2.58, 0.12), bevel=0.012, grain='y', skip=('-y',))
        B.box('out', 'trim', (px, 0.09, 2.34), (0.16, 0.18, 0.16), bevel=0.012, skip=('-y',))
        lv.cbox('wood', (px, 1.28, 2.34), (0.13, 2.6, 0.13))

    def rail(a, b, broken=()):
        a, b = V(a), V(b)
        d = b - a
        l = d.length
        along_x = abs(d.x) > abs(d.z)
        mid = (a + b) / 2
        size = (l, 0.06, 0.08) if along_x else (0.08, 0.06, l)
        B.box('out', 'trim', (mid.x, 0.9, mid.z), size, bevel=0.012, grain='x' if along_x else 'z')
        size = (l, 0.05, 0.05) if along_x else (0.05, 0.05, l)
        B.box('out', 'trim', (mid.x, 0.14, mid.z), size, bevel=0.006, grain='x' if along_x else 'z')
        k = int(l / 0.13)
        for i in range(1, k):
            if i in broken:
                continue
            p = a + d * (i / k)
            B.box('out', 'trim', (p.x, 0.52, p.z), (0.035, 0.72, 0.035), bevel=0.006, grain='y', skip=('-y', '+y'))
        size = (l, 0.95, 0.07) if along_x else (0.07, 0.95, l)
        lv.cbox('wood', (mid.x, 0.47, mid.z), size)

    rail((-3.12, 0, 2.34), (-1.11, 0, 2.34), broken=(4, 5, 11))
    rail((1.11, 0, 2.34), (3.12, 0, 2.34), broken=(9,))
    rail((-3.18, 0, 2.28), (-3.18, 0, 0.35))
    # Dach
    slab(lv, 'out', (-3.55, 2.60, 2.75), (3.55, 2.60, 2.75), (3.55, 2.98, 0.30), (-3.55, 2.98, 0.30), 0.045,
         'rusty_corr', 'wood_old', 'wood_old', mats, 'out:porchroof', dens=0.7)
    B.box('out', 'trim', (0, 2.555, 2.34), (6.5, 0.14, 0.1), bevel=0.012, grain='x')
    for px in posts:
        B.box('out', 'wood_old', (px, 2.70, 1.35), (0.08, 0.1, 2.1), rot=Matrix.Rotation(math.radians(8.6), 3, 'X'),
              grain='z')
    lv.cbox('metal', (0, 2.87, 1.5), (7.1, 0.1, 2.4))


def build_gate(lv, mats):
    """Halb aufgeschobenes Schiebetor der Werkstatt (Südhälfte offen)."""
    B = lv.B
    op = next(o for o in L.OPENINGS if o['id'] == 'shop_gate')
    za, zb = op['c'] - op['w'] / 2, op['c'] + op['w'] / 2
    pw = op['w'] / 2 + 0.1
    cz = za + pw / 2 - 0.14
    B.box('workshop', 'rusty_corr', (13.575, 1.55, cz), (0.03, 3.0, pw), bevel=0.0, tile=2.0)
    for zz in (cz - pw / 2 + 0.05, cz, cz + pw / 2 - 0.05):
        B.box('workshop', 'metal_rust', (13.545, 1.55, zz), (0.04, 3.0, 0.08), bevel=0.005)
    for yy in (0.1, 1.55, 2.98):
        B.box('workshop', 'metal_rust', (13.543, yy, cz), (0.044, 0.08, pw - 0.04), bevel=0.005)
    B.box('workshop', 'metal_dark', (13.55, 3.16, op['c']), (0.07, 0.09, op['w'] + 1.4), bevel=0.006)
    for zz in (cz - pw * 0.35, cz + pw * 0.35):
        B.box('workshop', 'metal_dark', (13.56, 3.08, zz), (0.05, 0.12, 0.06))
    lv.cbox('metal', (13.57, 1.55, cz), (0.1, 3.1, pw))
    B.box('out', 'concrete', (14.3, L.GROUND / 2 - 0.045, op['c']), (0.85, 0.07, op['w'] + 0.2), bevel=0.015,
          skip=('-y',))
    lv.cbox('concrete', (14.3, L.GROUND / 2 - 0.1, op['c']), (0.85, 0.2, op['w'] + 0.2))


def curtain(lv, room, mat, top_center, along, width, height, normal, seed, torn=False):
    """Vorhangbahn mit Falten; top_center an der Stange."""
    r = random.Random(seed)
    top_center = V(top_center)
    along, normal = V(along), V(normal)
    ph = r.random() * 6
    k = 5 + r.randrange(3)

    def fn(a, b):
        spread = 0.82 + 0.18 * b + (0.08 if torn else 0) * b * math.sin(a * 9 + ph)
        s = (a - 0.5) * width * spread
        h = height * (1 - b)
        if torn:
            h *= 1 - 0.22 * max(0, math.sin(a * 7 + ph * 2)) ** 3
        y = -height * (1 - b)
        if torn:
            y *= 1 - 0.25 * (1 - b) * max(0, math.sin(a * 11 + ph)) ** 4
        d = 0.035 + math.sin(a * k * 6.283 + ph) * (0.018 + 0.03 * (1 - b)) + math.sin(a * 17 + b * 4 + ph) * 0.008
        return top_center + along * s + UP * y + normal * d

    lv.B.grid(room, mat, fn, 40, 10, lambda a, b, p: (a * width * 1.6, b * height), size=(width * 1.3, height),
              dens=0.5)


def curtains_and_rods(lv, mats):
    for op in L.OPENINGS:
        if not op.get('curtain'):
            continue
        P, A, Dn, depth = op_frame(op)
        room = op['rooms'][0]
        x0, x1, z0, z1 = L.ROOMS[room]['rect']
        vals = (z0, z1) if op['axis'] == 'x' else (x0, x1)
        inner_d = 0.0 if any(abs(op['faces'][0] - v) < 0.02 for v in vals) else depth
        sg = -1 if inner_d == 0.0 else 1
        n = Dn * sg
        y = op['y1'] + 0.16
        c = P(op['c'], y, inner_d) + n * 0.075
        w = op['w']
        seed = sum(map(ord, op['id']))
        r = random.Random(seed)
        lv.B.tube(room, 'metal_dark', [c - A * (w / 2 + 0.28), c + A * (w / 2 + 0.28)], 0.011, sides=6)
        torn = r.random() < 0.5
        curtain(lv, room, 'curtain', c - A * (w / 2 + 0.06) - UP * 0.01, A, 0.46, y - 0.22 - r.random() * 0.2, n,
                seed, torn)
        curtain(lv, room, 'curtain', c + A * (w / 2 + 0.06 - r.random() * 0.12) - UP * 0.01, A,
                0.42 + r.random() * 0.12, y - 0.2 - r.random() * 0.4, n, seed + 1, not torn)
