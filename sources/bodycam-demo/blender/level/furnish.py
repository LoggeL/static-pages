"""Innenausstattung: jeder Raum erzählt etwas. Möbel aus Poly Haven, Rest prozedural."""
import json
import math
import os
import random

from mathutils import Matrix, Vector

import layout as L
from arch import side_frame, side_coord, openings_on, PROFILE_BASE
from common import TEX
from geo import newell
from props import instance
from props_config import PROPS

V = Vector
UP = V((0, 1, 0))
PI = math.pi
YARD_ORG = (-15.0, -20.5)
WARM = (1.0, 0.70, 0.42)


class F:
    def __init__(self, lv, mats, lib):
        self.lv, self.B, self.mats, self.lib = lv, lv.B, mats, lib
        self.rects = json.load(open(os.path.join(TEX, 'decals.json')))
        self.r = random.Random(4217)
        self.covers = []
        lv.covers = self.covers

    # ------------------------------------------------------------------ Grundfunktionen
    def org(self, room):
        if room in L.ROOMS:
            x0, _, z0, _ = L.ROOMS[room]['rect']
            return x0, z0
        return YARD_ORG

    def floor_chart(self, room):
        return f'{room}:floor' if room in L.ROOMS else 'out:ground'

    def floor_uv(self, room, x, z):
        ox, oz = self.org(room)
        return (x - ox, z - oz)

    def P(self, model, room, pos, yaw=0.0, col=True, borrow=False, part=None, surface=None, dens=0.6, **kw):
        T = self.lib.get(model, part)
        if borrow:
            borrow = (self.floor_chart(room), self.floor_uv(room, pos[0], pos[2]))
        center, size, yw = instance(self.B, T, room, pos, yaw, dens=dens, borrow=borrow or None, **kw)
        if col and max(size[0], size[2]) > 0.28 and size[1] > 0.22:
            self.lv.cbox(surface or PROPS[model]['surface'], center, size, yw)
        return center, size

    def cover(self, x, z, nx, nz, low=True, y=0.0):
        l = math.hypot(nx, nz)
        self.covers.append(dict(pos=[x, y, z], normal=[nx / l, 0, nz / l], low=low))

    def box(self, room, mat, c, size, yaw=0.0, col=None, **kw):
        self.B.box(room, mat, c, size, yaw=yaw, **kw)
        if col:
            self.lv.cbox(col, c, size, yaw)

    def loft(self, room, mat, center, yaw, rings, seg=24, power=2.0, tile=1.0, dens=0.8, cap_top=False,
             cap_bottom=False, flip=False, kind='vis'):
        """rings: [(höhe, halbe_breite_x, halbe_tiefe_z)] – Superellipsen-Querschnitte."""
        R = Matrix.Rotation(yaw, 3, 'Y')
        c = V(center)

        def pt(i, k):
            h, a, b = rings[i]
            t = 2 * PI * k / seg
            ct, st = math.cos(t), math.sin(t)
            x = a * math.copysign(abs(ct) ** (2 / power), ct)
            z = -b * math.copysign(abs(st) ** (2 / power), st)
            return c + R @ V((x, h, z))

        n = len(rings)
        self.B.grid(room, mat, lambda u, v: pt(round(v * (n - 1)), round(u * seg)), seg, n - 1,
                    lambda u, v, p: (u * 2.6 / tile, p.y / tile), dens=dens, size=(2.6, 1.0), flip=flip, kind=kind)
        for flag, i, up in ((cap_top, n - 1, True), (cap_bottom, 0, False)):
            if not flag:
                continue
            pts = [pt(i, k) for k in range(seg)]
            if (newell(pts).y > 0) != up:
                pts = pts[::-1]
            cid = self.B.uid(f'{room}:cap')
            self.B.chart(cid, room, dens)
            h, a, b = rings[i]
            self.B.face(room, mat, pts, [(p.x / tile, p.z / tile) for p in pts], cid,
                        [(p.x - c.x + max(a, b), p.z - c.z + max(a, b)) for p in pts], kind=kind)

    def check_wall(self, room, side, s, y, w, h, tag):
        rect = L.ROOMS[room]['rect']
        origin, right, normal, length = side_frame(rect, side)
        axis, coord = side_coord(rect, side)
        for s0, s1, y0, y1, op in openings_on(origin, right, length, axis, coord):
            if s + w / 2 > s0 - 0.08 and s - w / 2 < s1 + 0.08 and y + h / 2 > y0 - 0.08 and y - h / 2 < y1 + 0.08:
                print(f'  WARNUNG {tag} in {room}/{side} überlappt Öffnung {op["id"]}')
        if s - w / 2 < -0.01 or s + w / 2 > length + 0.01:
            print(f'  WARNUNG {tag} in {room}/{side} ragt über die Wand ({s - w / 2:.2f}..{s + w / 2:.2f} von {length:.2f})')

    def wall_s(self, room, side, a):
        x0, x1, z0, z1 = L.ROOMS[room]['rect']
        return {'n': a - x0, 's': x1 - a, 'w': z1 - a, 'e': a - z0}[side]

    def wall_point(self, room, side, a, y, off=0.0):
        origin, right, normal, _ = side_frame(L.ROOMS[room]['rect'], side)
        return origin + right * self.wall_s(room, side, a) + UP * y + normal * off, right, normal

    def wd(self, room, side, a, y, w, name, off=0.003, flip=False, ang=0.0, h=None, check=True):
        """Decal an der Wand; a = Weltkoordinate entlang der Wand (x bei n/s, z bei w/e)."""
        u0, v0, u1, v1, asp = self.rects[name]
        h = h or w / asp
        s = self.wall_s(room, side, a)
        if check:
            self.check_wall(room, side, s, y, w, h, name)
        c, right, normal = self.wall_point(room, side, a, y, off)
        ca, sa = math.cos(ang), math.sin(ang)
        pts, uv1 = [], []
        for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)):
            x_, y_ = dx * ca - dy * sa, dx * sa + dy * ca
            pts.append(c + right * x_ + UP * y_)
            uv1.append((s + x_, y + y_))
        if flip:
            u0, u1 = u1, u0
        self.B.face(room, 'decals', pts, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], f'{room}:wall:{side}', uv1,
                    kind='decal')

    def fd(self, room, x, z, w, name, yaw=0.0, y=0.004, h=None, curl=0.0):
        """Decal auf dem Boden."""
        u0, v0, u1, v1, asp = self.rects[name]
        h = h or w / asp
        R = Matrix.Rotation(yaw, 3, 'Y')
        pts = [V((x, y, z)) + R @ V((dx, curl * self.r.random(), dz))
               for dx, dz in ((-w / 2, h / 2), (w / 2, h / 2), (w / 2, -h / 2), (-w / 2, -h / 2))]
        self.B.face(room, 'decals', pts, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], self.floor_chart(room),
                    [self.floor_uv(room, p.x, p.z) for p in pts], kind='decal')

    def cd(self, room, x, z, w, name, yaw=0.0):
        """Decal an der Decke."""
        u0, v0, u1, v1, asp = self.rects[name]
        h = w / asp
        y = L.ROOMS[room]['h'] - 0.003
        R = Matrix.Rotation(yaw, 3, 'Y')
        pts = [V((x, y, z)) + R @ V((dx, 0, dz))
               for dx, dz in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2))]
        self.B.face(room, 'decals', pts, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], f'{room}:ceil',
                    [self.floor_uv(room, p.x, p.z) for p in pts], kind='decal')

    # ------------------------------------------------------------------ Kleinkram
    def papers(self, room, x, z, rad, n, y=0.0):
        for _ in range(n):
            a, d = self.r.random() * 6.283, rad * math.sqrt(self.r.random())
            self.fd(room, x + math.cos(a) * d, z + math.sin(a) * d, 0.17 + self.r.random() * 0.13,
                    f'paper{self.r.randrange(9)}', self.r.random() * 6.28, y=y + 0.004 + self.r.random() * 0.005,
                    curl=0.012)

    def rubble(self, room, x, z, rad, n, mat='ceiling', rmin=0.008, rmax=0.05, y=0.0):
        for i in range(n):
            a, d = self.r.random() * 6.283, rad * self.r.random() ** 0.8
            px, pz = x + math.cos(a) * d, z + math.sin(a) * d
            r = rmin + (rmax - rmin) * self.r.random() ** 2.5
            self.B.rock(room, mat, (px, y - r * 0.15, pz), r, self.floor_chart(room), self.floor_uv(room, px, pz),
                        flat=0.45, seed=self.r.randrange(10 ** 6))

    def splinters(self, room, x, z, rad, n, lmin=0.08, lmax=0.5, mat='wood_old', y=0.0):
        for _ in range(n):
            a, d = self.r.random() * 6.283, rad * math.sqrt(self.r.random())
            px, pz = x + math.cos(a) * d, z + math.sin(a) * d
            l = lmin + (lmax - lmin) * self.r.random()
            yaw = self.r.random() * 6.283
            R = Matrix.Rotation(yaw, 3, 'Y')
            w, t = 0.012 + self.r.random() * 0.028, 0.006 + self.r.random() * 0.008
            c = V((px, y + t / 2 + self.r.random() * 0.012, pz))
            pts = [c + R @ V((sx * l / 2, t / 2, sz * w / 2)) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
            uv1 = [self.floor_uv(room, px, pz)] * 4
            self.B.face(room, mat, pts, [(0, 0), (l / 1.4, 0), (l / 1.4, w / 1.4), (0, w / 1.4)],
                        self.floor_chart(room), uv1, kind='borrow')
            for k in (0, 2):
                a_, b_ = pts[k], pts[k + 1]
                q = [a_ - V((0, t, 0)), b_ - V((0, t, 0)), b_, a_]
                self.B.face(room, mat, q, [(0, 0), (l / 1.4, 0), (l / 1.4, t), (0, t)], self.floor_chart(room), uv1,
                            kind='borrow')

    def bottle(self, room, x, y, z, mat='glass_green', lying=False, borrow=None):
        s = 0.9 + self.r.random() * 0.2
        prof = [(0.0, 0.002), (0.034, 0.0), (0.037, 0.012), (0.037, 0.17), (0.03, 0.2), (0.014, 0.228),
                (0.0125, 0.285), (0.016, 0.288), (0.016, 0.3), (0.0, 0.3)]
        prof = [(r * s, h * s) for r, h in prof]
        floor = borrow if borrow is not None else y < 0.05
        kw = {}
        if floor:
            kw = dict(kind='borrow', chart=self.floor_chart(room), uv1_fixed=self.floor_uv(room, x + 0.12, z + 0.08))
        if lying:
            rot = Matrix.Rotation(self.r.random() * 6.28, 3, 'Y') @ Matrix.Rotation(PI / 2, 3, 'Z')
            self.B.lathe(room, mat, (x, y + 0.037 * s, z), prof, seg=10, rot=rot, dens=0.5, **kw)
        else:
            self.B.lathe(room, mat, (x, y, z), prof, seg=10, dens=0.5, **kw)

    def can(self, room, x, y, z, lying=False, mat='metal_rust'):
        prof = [(0.0, 0.004), (0.031, 0.0), (0.033, 0.006), (0.031, 0.012), (0.031, 0.095), (0.033, 0.1),
                (0.031, 0.106), (0.0, 0.102)]
        kw = {}
        if y < 0.05:
            kw = dict(kind='borrow', chart=self.floor_chart(room), uv1_fixed=self.floor_uv(room, x + 0.09, z + 0.06))
        rot = None
        if lying:
            rot = Matrix.Rotation(self.r.random() * 6.28, 3, 'Y') @ Matrix.Rotation(PI / 2, 3, 'Z')
            y += 0.032
        self.B.lathe(room, mat, (x, y, z), prof, seg=10, rot=rot, dens=0.5, **kw)

    def litter(self, room, x, z, rad, n):
        for _ in range(n):
            a, d = self.r.random() * 6.283, rad * math.sqrt(self.r.random())
            px, pz = x + math.cos(a) * d, z + math.sin(a) * d
            k = self.r.random()
            if k < 0.35:
                self.bottle(room, px, 0, pz, self.r.choice(['glass_green', 'glass_brown']), lying=self.r.random() < 0.7)
            elif k < 0.6:
                self.can(room, px, 0, pz, lying=self.r.random() < 0.6)
            else:
                self.rubble(room, px, pz, 0.12, 6, mat='wall_cream', rmax=0.03)

    def cable(self, room, a, b, sag=0.1, radius=0.006, n=12, mat='metal_dark'):
        a, b = V(a), V(b)
        pts = [a.lerp(b, i / n) - UP * (sag * 4 * (i / n) * (1 - i / n)) for i in range(n + 1)]
        self.B.tube(room, mat, pts, radius, sides=5, dens=0.4, cap=False)

    def laths(self, room, hx0, hx1, hz0, hz1, n=9):
        """Herunterhängende Latten am Deckenloch."""
        h = L.ROOMS[room]['h']
        for i in range(n):
            z = hz0 + (hz1 - hz0) * (i + 0.5) / n
            self.box(room, 'wood_old', ((hx0 + hx1) / 2, h + 0.022, z), (hx1 - hx0 + 0.06, 0.008, 0.032), grain='x',
                     bevel=0.002, dens=0.5) if self.r.random() < 0.6 else None
        for _ in range(4):
            x = self.r.uniform(hx0, hx1)
            z = self.r.uniform(hz0, hz1)
            l = self.r.uniform(0.3, 0.75)
            ang = self.r.uniform(-1.0, 1.0)
            rot = Matrix.Rotation(self.r.random() * 3, 3, 'Y') @ Matrix.Rotation(PI / 2 - 0.6 * ang, 3, 'Z')
            d = rot @ V((l / 2, 0, 0))
            c = V((x, h - abs(d.y) + 0.04, z))
            self.B.box(room, 'wood_old', c, (l, 0.008, 0.03), rot=rot, grain='x', bevel=0.002, dens=0.4)

    # ------------------------------------------------------------------ Möbel
    def table(self, room, c, sx, sz, h=0.76, mat='wood_old', yaw=0.0, col=True):
        R = Matrix.Rotation(yaw, 3, 'Y')
        c = V(c)
        self.box(room, mat, c + UP * (h - 0.02), (sx, 0.04, sz), yaw=yaw, grain='x', bevel=0.006)
        for dx in (-1, 1):
            for dz in (-1, 1):
                self.box(room, mat, c + R @ V((dx * (sx / 2 - 0.07), (h - 0.04) / 2, dz * (sz / 2 - 0.07))),
                         (0.065, h - 0.04, 0.065), yaw=yaw, grain='y', skip=('-y', '+y'))
        for dz in (-1, 1):
            self.box(room, mat, c + R @ V((0, h - 0.09, dz * (sz / 2 - 0.07))), (sx - 0.2, 0.09, 0.025), yaw=yaw,
                     grain='x')
        for dx in (-1, 1):
            self.box(room, mat, c + R @ V((dx * (sx / 2 - 0.07), h - 0.09, 0)), (0.025, 0.09, sz - 0.2), yaw=yaw,
                     grain='z')
        if col:
            self.lv.cbox('wood', c + UP * h / 2, (sx, h, sz), yaw)

    def radiator(self, room, side, a, width, y0=0.13, h=0.58):
        c, right, normal = self.wall_point(room, side, a, y0 + h / 2, 0.085)
        n = int(width / 0.065)
        for i in range(n):
            p = c + right * ((i - (n - 1) / 2) * 0.065)
            size = (0.044, h, 0.09) if abs(right.x) > 0.5 else (0.09, h, 0.044)
            self.box(room, 'enamel', p, size, bevel=0.018, dens=0.5)
        for dy in (-h / 2 + 0.06, h / 2 - 0.06):
            self.B.tube(room, 'enamel', [c - right * (n * 0.033) + UP * dy, c + right * (n * 0.033) + UP * dy], 0.016,
                        sides=6, dens=0.4)
        e = c + right * (n * 0.033)
        self.B.tube(room, 'metal_rust', [e - UP * (h / 2 - 0.06), e + right * 0.07 - UP * (h / 2 - 0.06),
                                         V((e.x + right.x * 0.08, 0.0, e.z + right.z * 0.08))], 0.012, sides=6)
        size = (n * 0.065, h + y0, 0.14) if abs(right.x) > 0.5 else (0.14, h + y0, n * 0.065)
        self.lv.cbox('metal', V((c.x, (h + y0) / 2, c.z)), size)

    def lamp(self, name, room, pos, power, day, night, color=WARM, radius=0.05):
        # die Engine schaltet Leuchtkörper nicht je Stimmung: Glühen nur, wenn die Lampe nachts an ist
        self.lv.lamps.append(dict(node=f'vis_bulb_{name}' if night else None, name=name, room=room, pos=list(pos), color=color,
                                  power=power, day=day, night=night, radius=radius))

    def bulb(self, name, room, pos, r=0.032, glow=True):
        prof = [(0.0, -r), (r * 0.7, -r * 0.7), (r, 0.0), (r * 0.8, r * 0.6), (r * 0.42, r), (r * 0.4, r * 1.3)]
        x, y, z = pos
        ch = f'{room}:ceil' if room in L.ROOMS and L.ROOMS[room].get('ceiling', 'x') is not None else \
            self.floor_chart(room)
        self.B.lathe(room, f'bulb@{name}' if glow else 'enamel', (x, y, z), prof, seg=10, kind='borrow', chart=ch,
                     uv1_fixed=self.floor_uv(room, x + 0.2, z + 0.2))

    def socket(self, room, x, y_top, z, drop):
        self.B.tube(room, 'metal_dark', [(x, y_top, z), (x + 0.008, y_top - drop * 0.5, z + 0.006),
                                          (x, y_top - drop, z)], 0.0045, sides=5)
        self.B.lathe(room, 'metal_dark', (x, y_top, z), [(0.055, -0.014), (0.05, 0.0)], seg=12, cap_bottom=True)
        self.B.lathe(room, 'enamel', (x, y_top - drop - 0.06, z), [(0.017, 0.0), (0.022, 0.012), (0.022, 0.06),
                                                                  (0.008, 0.066)], seg=10)

    def bare_bulb(self, name, room, x, z, drop, power, day=True, night=True):
        h = L.ROOMS[room]['h']
        self.socket(room, x, h, z, drop)
        y = h - drop - 0.1
        self.bulb(name, room, (x, y, z), glow=night)
        self.lamp(name, room, (x, y, z), power, day, night, radius=0.035)

    def pendant(self, name, room, x, z, y_shade, power, day=True, night=True, mat='metal_green', top=None):
        h = top or L.ROOMS[room]['h']
        self.socket(room, x, h, z, h - y_shade - 0.16)
        self.B.lathe(room, mat, (x, y_shade, z), [(0.2, 0.0), (0.19, 0.03), (0.13, 0.085), (0.06, 0.11),
                                                  (0.03, 0.15)], seg=20)
        self.B.lathe(room, 'enamel', (x, y_shade, z), [(0.028, 0.14), (0.125, 0.075), (0.185, 0.022), (0.2, 0.0)],
                     seg=20)
        self.bulb(name, room, (x, y_shade + 0.04, z), 0.036)
        self.lamp(name, room, (x, y_shade + 0.015, z), power, day, night, radius=0.05)

    def floor_lamp(self, name, room, x, z, power, day=True, night=True):
        self.B.lathe(room, 'brass', (x, 0.0, z), [(0.16, 0.0), (0.155, 0.02), (0.05, 0.045), (0.02, 0.09)], seg=18)
        self.B.tube(room, 'brass', [(x, 0.07, z), (x, 1.38, z)], 0.012, sides=8)
        self.B.lathe(room, 'lampshade', (x, 1.28, z), [(0.24, 0.0), (0.13, 0.31)], seg=20)
        self.B.lathe(room, 'lampshade', (x, 1.28, z), [(0.127, 0.31), (0.236, 0.0)], seg=20)
        self.bulb(name, room, (x, 1.40, z), 0.035)
        self.lamp(name, room, (x, 1.40, z), power, day, night, radius=0.07)
        self.lv.cbox('metal', (x, 0.8, z), (0.3, 1.6, 0.3))

    def mattress(self, room, c, yaw, w=0.9, l=1.95, h=0.19, mat='mattress'):
        R = Matrix.Rotation(yaw, 3, 'Y')
        c = V(c)
        nu, nv = 14, 22
        r = self.r.random() * 9

        def top(a, b, lift):
            x, z = (a - 0.5) * w, (b - 0.5) * l
            ex = min(a, 1 - a) * w
            ez = min(b, 1 - b) * l
            round_ = min(1.0, (min(ex, ez) / 0.06)) ** 0.5
            sag = -0.035 * math.exp(-((x / (w * 0.35)) ** 2 + (z / (l * 0.28)) ** 2))
            y = h * (0.62 + 0.38 * round_) + sag * lift + 0.006 * math.sin(a * 23 + r) * math.sin(b * 31)
            return c + R @ V((x, y, z))

        self.B.grid(room, mat, lambda a, b: top(a, b, 1), nu, nv, lambda a, b, p: (a * w, b * l), size=(w, l),
                    flip=True, dens=0.8)
        edge = [(a / nu, 0.0) for a in range(nu)] + [(1.0, b / nv) for b in range(nv)] + \
               [(1 - a / nu, 1.0) for a in range(nu)] + [(0.0, 1 - b / nv) for b in range(nv)]
        edge.append(edge[0])
        m = len(edge) - 1

        def side(u, v):
            a, b = edge[round(u * m)]
            t = top(a, b, 1)
            if v < 0.5:
                return V((t.x, c.y + 0.004, t.z))
            return t

        per = 2 * (w + l)
        self.B.grid(room, mat, side, m, 1, lambda u, v, p: (u * per, v * h), size=(per, h), smooth=False, dens=0.6)

    def drape(self, room, mat, c, yaw, w, l, top_y, over, z0=-0.5, z1=0.5, wr=0.025, seed=1):
        """Decke über einem Bett: Breite w, Länge l (Anteil z0..z1), hängt 'over' an den Seiten herunter."""
        R = Matrix.Rotation(yaw, 3, 'Y')
        c = V(c)
        r = random.Random(seed)
        p1, p2, p3 = r.random() * 6, r.random() * 6, r.random() * 6
        W = w + 2 * over

        def fn(a, b):
            x = (a - 0.5) * W
            z = (z0 + (z1 - z0) * b) * l
            dx = max(0.0, abs(x) - w / 2)
            y = top_y + 0.015 + wr * (math.sin(x * 9 + z * 4 + p1) * math.sin(z * 7 + p2) +
                                      0.5 * math.sin(x * 21 - z * 13 + p3))
            if dx > 0:
                y -= dx * 0.92
                x = math.copysign(w / 2 + dx * 0.22 + 0.012 * math.sin(z * 17 + p1), x)
            z += 0.05 * math.sin(a * 7 + p2) * (1 if b in (0.0, 1.0) else 0)
            return c + R @ V((x, max(y, 0.02), z))

        self.B.grid(room, mat, fn, 26, 22, lambda a, b, p: (a * W / 0.8, b * (z1 - z0) * l / 0.8),
                    size=(W, (z1 - z0) * l), flip=True, dens=0.7)

    def pillow(self, room, c, yaw, w=0.6, d=0.38, h=0.12, mat='mattress'):
        R = Matrix.Rotation(yaw, 3, 'Y')
        c = V(c)

        def make(sign):
            def fn(a, b):
                x, z = (a - 0.5) * w, (b - 0.5) * d
                e = max(0.0, 1 - (2 * a - 1) ** 4) * max(0.0, 1 - (2 * b - 1) ** 4)
                x *= 1 - 0.08 * (1 - math.sin(PI * b))
                z *= 1 - 0.1 * (1 - math.sin(PI * a))
                return c + R @ V((x, h / 2 + sign * h / 2 * e ** 0.5, z))
            return fn

        self.B.grid(room, mat, make(1), 12, 8, lambda a, b, p: (a * w, b * d), size=(w, d), flip=True, dens=0.8)
        self.B.grid(room, mat, make(-0.45), 12, 8, lambda a, b, p: (a * w, b * d), size=(w, d), dens=0.3)

    def cloth_heap(self, room, mat, x, z, rad, h, seed):
        r = random.Random(seed)
        ph = [r.random() * 6 for _ in range(4)]

        def fn(a, b):
            ang = a * 2 * PI
            rr = rad * b * (1 + 0.28 * math.sin(ang * 3 + ph[0]) + 0.15 * math.sin(ang * 7 + ph[1]))
            y = h * (1 - b ** 1.6) * (1 + 0.45 * math.sin(ang * 5 + ph[2] + b * 8)) + 0.012 * math.sin(
                ang * 11 + b * 17 + ph[3]) + 0.008
            return V((x + math.cos(ang) * rr, max(0.006, y * (1 if b < 0.98 else 0.2)), z - math.sin(ang) * rr))

        self.B.grid(room, mat, fn, 22, 7, lambda a, b, p: (p.x / 0.7, p.z / 0.7), size=(rad * 5, rad), dens=0.6)

    def books(self, room, x, y, z, right, count, depth=0.2):
        right = V(right)
        p = V((x, y, z))
        s = 0.0
        yaw = 0.0 if abs(right.x) > 0.5 else PI / 2
        for i in range(count):
            t = 0.022 + self.r.random() * 0.03
            h = 0.19 + self.r.random() * 0.08
            lean = 0.0
            if self.r.random() < 0.1:
                lean = 0.28
            c = p + right * (s + t / 2) + UP * (h / 2)
            rot = Matrix.Rotation(yaw, 3, 'Y') @ Matrix.Rotation(lean, 3, 'Z')
            self.B.box(room, 'books', c, (t, h, depth - self.r.random() * 0.03), rot=rot, bevel=0.003, dens=0.4,
                       uvoff=(self.r.random() * 5, 0.0), skip=('-y',))
            s += t + 0.002 + (0.04 if lean else 0)

    def carton(self, room, x, y, z, w, h, d, yaw, open_=False, col=True):
        R = Matrix.Rotation(yaw, 3, 'Y')
        c = V((x, y + h / 2, z))
        self.box(room, 'cardboard', c, (w, h, d), yaw=yaw, bevel=0.007, skip=('-y', '+y') if open_ else ('-y',))
        if open_:
            for sx, sz, ww, dd in ((1, 0, d, w), (-1, 0, d, w), (0, 1, w, d), (0, -1, w, d)):
                ang = self.r.uniform(0.2, 1.9)
                axis_x = sz == 0
                flap = dd * 0.42
                out = V((sx, 0, sz))
                base = V((sx * w / 2, h, sz * d / 2))
                tip = base + out * (flap * math.sin(ang)) + UP * (flap * math.cos(ang))
                side = V((0, 0, 1)) if axis_x else V((1, 0, 0))
                q = [base - side * (ww / 2), base + side * (ww / 2), tip + side * (ww / 2), tip - side * (ww / 2)]
                q = [V((x, y, z)) + R @ v for v in q]
                for pts in (q, q[::-1]):
                    cid = self.B.uid(f'{room}:flap')
                    self.B.chart(cid, room, 0.5)
                    self.B.face(room, 'cardboard', pts, [(0, 0), (ww, 0), (ww, flap), (0, flap)], cid,
                                [(0, 0), (ww, 0), (ww, flap), (0, flap)])
        else:
            self.box(room, 'paper', V((x, y + h + 0.001, z)), (w - 0.01, 0.002, 0.055), yaw=yaw, bevel=0.0,
                     skip=('-y',), dens=0.3)
        if col and h > 0.2:
            self.lv.cbox('wood', c, (w, h, d), yaw)

    def frame(self, room, side, a, y, w, painting, tilt=0.0, ratio=None, fm='wood_raw'):
        """Bilderrahmen mit Leinwand aus dem Decal-Atlas."""
        asp = self.rects[painting][4]
        h = w / (ratio or asp)
        s = self.wall_s(room, side, a)
        self.check_wall(room, side, s, y, w, h, 'Bild')
        c, right, normal = self.wall_point(room, side, a, y, 0.014)
        rot_n = Matrix.Rotation(tilt, 3, normal)
        r2, u2 = rot_n @ right, rot_n @ UP
        basis = Matrix((r2, u2, normal)).transposed()
        t = 0.035
        for off, size in ((u2 * (h / 2 + t / 2), (w + 2 * t, t, 0.026)), (-u2 * (h / 2 + t / 2), (w + 2 * t, t, 0.027)),
                          (r2 * (w / 2 + t / 2), (t, h, 0.025)), (-r2 * (w / 2 + t / 2), (t, h, 0.024))):
            self.B.box(room, fm, c + off, size, rot=basis, bevel=0.009, dens=0.5)
        u0, v0, u1, v1, _ = self.rects[painting]
        p = c - normal * 0.002
        pts = [p - r2 * w / 2 - u2 * h / 2, p + r2 * w / 2 - u2 * h / 2, p + r2 * w / 2 + u2 * h / 2,
               p - r2 * w / 2 + u2 * h / 2]
        self.B.face(room, 'decals', pts, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)], f'{room}:wall:{side}',
                    [(s - w / 2, y - h / 2), (s + w / 2, y - h / 2), (s + w / 2, y + h / 2), (s - w / 2, y + h / 2)],
                    kind='decal')

    def switch(self, room, side, a, y=1.22, outlet=False):
        c, right, normal = self.wall_point(room, side, a, y, 0.006)
        sz = (0.085, 0.085, 0.012) if abs(right.x) > 0.5 else (0.012, 0.085, 0.085)
        self.box(room, 'enamel', c, sz, bevel=0.003, dens=0.5)
        if outlet:
            for dx in (-0.016, 0.016):
                self.box(room, 'void', c + normal * 0.0065 + right * dx,
                         (0.008, 0.008, 0.002) if abs(right.x) > 0.5 else (0.002, 0.008, 0.008), bevel=0)
        else:
            self.box(room, 'metal_dark', c + normal * 0.009, (0.016, 0.028, 0.012) if abs(right.x) > 0.5 else
                     (0.012, 0.028, 0.016), bevel=0.003)

    def wire(self, room, side, a0, y0, a1, y1, sag=0.0):
        p0, _, _ = self.wall_point(room, side, a0, y0, 0.008)
        p1, _, _ = self.wall_point(room, side, a1, y1, 0.008)
        self.cable(room, p0, p1, sag=sag, radius=0.004, n=10)


# ====================================================================== Räume
def foyer(f):
    R = 'foyer'
    f.wd(R, 'e', -0.95, 1.55, 0.9, 'scrawl0')
    f.P('painted_wooden_nightstand', R, (0.69, 0, -1.78), -PI / 2)
    f.P('alarm_clock_01', R, (0.74, 0.62, -1.68), -1.9, col=False)
    f.P('jug_01', R, (0.68, 0.62, -1.96), 0.7, col=False)
    f.fd(R, 0.66, -1.74, 0.2, 'paper3', 0.4, y=0.622)
    f.P('ornate_mirror_01', R, (0.925, 1.15, -1.78), -PI / 2, col=False)
    # Garderobenhaken mit Jacke
    f.box(R, 'wood_raw', (0.935, 1.68, -0.72), (0.03, 0.12, 0.8), grain='z')
    for z in (-0.4, -0.62, -0.84, -1.04):
        f.B.tube(R, 'brass', [(0.92, 1.68, z), (0.87, 1.665, z), (0.855, 1.7, z)], 0.008, sides=5)
    coat(f, R, (0.845, 1.66, -0.62), -PI / 2, 'blanket', 3)
    f.P('rubber_boots', R, (0.72, 0, -0.38), -PI / 2 - 0.2, col=False)
    f.P('wicker_basket_01', R, (-0.72, 0, -0.3), 0.4, col=False)
    f.carton(R, -0.72, 0, -2.12, 0.38, 0.3, 0.34, 0.15)
    f.carton(R, -0.74, 0.3, -2.14, 0.3, 0.22, 0.28, -0.35, open_=True, col=False)
    f.papers(R, -0.1, -1.2, 0.85, 14)
    f.rubble(R, -0.75, -0.2, 0.35, 40, mat='wall_cream', rmax=0.03)
    f.fd(R, 0.05, -0.55, 0.9, 'stain6', 0.8)
    f.wd(R, 'e', -1.1, 2.12, 0.62, 'tag2')
    f.wd(R, 'w', -0.25, 1.45, 0.34, 'paint_tally', off=0.003)
    f.wd(R, 's', -0.76, 1.8, 0.28, 'streak1', h=1.3, check=False)
    f.switch(R, 's', -0.75)
    f.cd(R, 0.3, -1.4, 1.1, 'stain3', 1.0)
    f.cover(-0.45, -2.1, 0, 1)


def coat(f, room, top, yaw, mat, seed):
    r = random.Random(seed)
    R = Matrix.Rotation(yaw, 3, 'Y')
    top = V(top)
    ph = r.random() * 6

    def fn(a, b):
        t = 1 - b
        wid = 0.13 + 0.14 * min(1.0, t * 2.4) + 0.02 * math.sin(t * 7 + ph)
        x = math.cos(a * 2 * PI) * wid
        z = math.sin(a * 2 * PI) * (0.035 + 0.03 * math.sin(PI * min(1, t * 1.3))) + 0.012 * math.sin(
            a * 25 + t * 9) * t
        y = -t * (0.92 + 0.05 * math.sin(a * 12 + ph))
        return top + R @ V((x, y, z + 0.03))

    f.B.grid(room, mat, fn, 24, 10, lambda a, b, p: (a * 1.4, b * 1.0), size=(1.2, 0.9), flip=True, dens=0.5)


def hall(f):
    R = 'hall'
    f.wd(R, 'w', -3.0, 1.7, 0.8, 'scrawl1')
    f.wd(R, 'e', -4.75, 1.65, 0.85, 'scrawl2')
    f.wd(R, 'w', -9.85, 1.5, 0.9, 'scrawl0')
    f.wd(R, 'e', -12.0, 1.8, 0.36, 'tag3')
    f.bare_bulb('hall', R, 0.0, -6.9, 0.22, 22.0, True, True)
    f.cable(R, (0.03, 2.74, -6.9), (-0.93, 2.6, -7.2), sag=0.05)
    f.radiator(R, 'w', -6.35, 0.8)
    f.P('painted_wooden_chair_02', R, (0.62, 0, -4.78), -PI / 2 - 0.35)
    f.P('vintage_grandfather_clock_01', R, (-0.73, 0, -9.35), PI / 2)
    f.carton(R, -0.68, 0, -11.75, 0.48, 0.36, 0.44, 0.08)
    f.carton(R, -0.66, 0.36, -11.73, 0.42, 0.3, 0.4, -0.2)
    f.carton(R, -0.7, 0.66, -11.76, 0.34, 0.26, 0.32, 0.25, open_=True, col=False)
    f.carton(R, -0.64, 0, -11.25, 0.4, 0.3, 0.36, -0.45, open_=True)
    f.cover(-0.55, -10.8, 0.1, -1)
    f.cover(-0.5, -8.95, 0.35, 1, low=False)
    f.P('power_box_01', R, (0.82, 1.35, -11.75), -PI / 2, col=False)
    f.wire(R, 'e', -11.75, 1.9, -11.75, 2.7)
    f.wire(R, 'e', -11.75, 2.7, -9.3, 2.68, sag=0.07)
    # Schutt unter dem Deckenloch
    f.laths(R, -0.45, 0.6, -10.1, -9.1)
    f.rubble(R, 0.15, -9.6, 0.75, 260, mat='ceiling', rmax=0.075)
    f.splinters(R, 0.1, -9.55, 0.8, 34, 0.15, 0.7)
    f.cable(R, (0.2, 2.9, -9.7), (0.35, 1.9, -9.45), sag=-0.15)
    f.box(R, 'ceiling', (0.35, 0.035, -9.35), (0.55, 0.018, 0.4), yaw=0.7, bevel=0.004)
    f.box(R, 'ceiling', (-0.15, 0.055, -9.75), (0.4, 0.018, 0.34), yaw=-0.3, bevel=0.004)
    f.papers(R, 0.0, -3.6, 0.8, 9)
    f.papers(R, 0.1, -7.4, 0.8, 10)
    f.papers(R, 0.0, -11.2, 0.7, 7)
    f.litter(R, 0.5, -7.0, 0.35, 5)
    f.litter(R, -0.6, -3.1, 0.3, 4)
    f.wd(R, 'w', -2.95, 1.62, 0.62, 'tag7')
    f.wd(R, 'w', -5.6, 1.75, 0.55, 'paint_arrow', flip=True)
    f.wd(R, 'w', -10.4, 1.55, 0.9, 'paint_noexit')
    f.wd(R, 'e', -6.95, 1.9, 0.5, 'tag4')
    f.wd(R, 'e', -9.55, 1.45, 0.65, 'tag9')
    f.wd(R, 'e', -2.62, 2.05, 0.28, 'streak4', h=1.1, check=False)
    f.frame(R, 'e', -4.85, 1.55, 0.36, 'painting1', tilt=0.09)
    f.frame(R, 'w', -6.35, 1.52, 0.42, 'painting0', tilt=-0.05)
    f.frame(R, 'w', -11.55, 1.62, 0.3, 'painting3', tilt=0.2)
    f.box(R, 'wood_raw', (0.86, 0.2, -7.0), (0.035, 0.42, 0.32), yaw=0.0)
    f.switch(R, 'e', -4.3)
    f.switch(R, 'w', -8.75)
    f.switch(R, 'e', -6.9, 0.32, outlet=True)
    f.cd(R, -0.2, -3.6, 1.2, 'stain1', 0.3)
    f.cd(R, 0.3, -11.3, 1.0, 'stain4', 2.0)
    f.wd(R, 'w', -9.75, 2.35, 0.75, 'stain0', check=False)
    f.fd(R, -0.2, -8.2, 1.0, 'stain8', 1.4)


def fireplace(f, room, x):
    z = -5.8
    d = 0.34
    for sx in (-1, 1):
        f.box(room, 'brick_red', (x + sx * 0.58, 0.5, z + d / 2), (0.28, 1.0, d), bevel=0.008, tile=2.2,
              col='concrete')
    f.box(room, 'brick_red', (x, 0.9, z + d / 2), (0.88, 0.2, d - 0.004), bevel=0.008, tile=2.2)
    f.box(room, 'void', (x, 0.4, z + 0.025), (0.86, 0.8, 0.03), bevel=0.0)
    f.box(room, 'wood_old', (x, 1.05, z + d / 2 + 0.04), (1.66, 0.09, d + 0.13), grain='x', bevel=0.014, col='wood')
    f.box(room, 'trim', (x, 0.975, z + d / 2 + 0.02), (1.52, 0.06, d + 0.05), grain='x', bevel=0.012)
    f.box(room, 'brick_red', (x, 1.9, z + 0.09), (1.2, 1.62, 0.16), bevel=0.008, tile=2.2, col='concrete')
    f.box(room, 'concrete', (x, 0.02, z + d + 0.13), (1.6, 0.04, 0.3), bevel=0.008)
    for i in range(5):
        f.B.tube(room, 'bark', [(x - 0.28 + 0.12 * i, 0.07 + (i % 2) * 0.06, z + 0.06),
                                (x - 0.2 + 0.1 * i, 0.09 + (i % 3) * 0.03, z + 0.33)], 0.035, sides=6, dens=0.4)
    f.rubble(room, x, z + 0.3, 0.35, 60, mat='void', rmax=0.025, y=0.02)


def living(f):
    R = 'living'
    f.wd(R, 'n', -6.35, 1.6, 1.3, 'scrawl2')
    f.wd(R, 'e', -5.40, 1.75, 0.72, 'scrawl1')
    f.wd(R, 's', -1.65, 2.3, 0.85, 'scrawl0')
    fireplace(f, R, -2.15)
    f.P('wall_clock', R, (-2.15, 2.2, -5.62), 0, col=False)
    f.P('vintage_oil_lamp', R, (-2.65, 1.095, -5.52), 0.4, col=False)
    f.P('standing_picture_frame_01', R, (-1.8, 1.095, -5.55), -0.3, col=False)
    f.bottle(R, -1.55, 1.095, -5.48)
    f.bottle(R, -1.66, 1.095, -5.55, 'glass_brown')
    f.books(R, -2.45, 1.095, -5.56, (1, 0, 0), 6, depth=0.16)
    # Sitzgruppe vor dem Kamin
    f.P('sofa_03', R, (-2.78, 0, -2.78), PI)
    f.cover(-2.8, -2.02, 0, 1)
    f.cover(-3.9, -2.02, 0, 1)
    f.P('CoffeeTable_01', R, (-2.65, 0, -4.1), 0.06)
    f.fd(R, -2.9, -4.1, 0.24, 'paper1', 0.7, y=0.53)
    f.fd(R, -2.5, -4.02, 0.3, 'paper0', 2.1, y=0.534)
    f.bottle(R, -2.25, 0.53, -4.2, borrow=False)
    f.bottle(R, -3.05, 0.53, -3.95, 'glass_brown', borrow=False)
    f.P('pot_enamel_01', R, (-2.55, 0.52, -4.28), 0.8, col=False)
    rug(f, R, -2.8, -3.9, 2.7, 1.85, 0.03)
    f.P('ArmChair_01', R, (-4.55, 0, -4.35), 1.05)
    f.cover(-5.1, -4.7, -0.8, -0.6)
    f.P('Rockingchair_01', R, (-6.25, 0, -2.55), 1.75)
    f.P('wooden_bookshelf_worn', R, (-6.79, 0, -5.0), PI / 2)
    for yy, n in ((0.455, 13), (0.855, 17), (1.255, 9), (1.655, 15)):
        f.books(R, -6.86, yy, -5.55 + f.r.random() * 0.2, (0, 0, 1), n, depth=0.24)
    f.P('painted_wooden_cabinet', R, (-4.25, 0, -0.33), PI)
    f.P('television_02', R, (-4.35, 1.182, -0.36), PI + 0.2)
    f.books(R, -3.98, 1.182, -0.3, (1, 0, 0), 5)
    f.floor_lamp('living', R, -5.35, -4.9, 38.0)
    f.radiator(R, 's', -5.55, 0.95, y0=0.1, h=0.55)
    f.radiator(R, 's', -2.95, 0.95, y0=0.1, h=0.55)
    # Lager eines Hausbesetzers in der Südwestecke
    f.mattress(R, (-6.42, 0.005, -1.0), 0.07)
    f.drape(R, 'blanket', (-6.42, 0.0, -1.0), 0.07, 0.9, 1.95, 0.2, 0.16, z0=-0.5, z1=0.2, wr=0.035, seed=4)
    f.pillow(R, (-6.45, 0.18, -0.3), 0.2, 0.55, 0.34)
    f.carton(R, -5.65, 0, -0.35, 0.44, 0.34, 0.36, 0.3)
    f.can(R, -5.68, 0.34, -0.38)
    f.can(R, -5.55, 0.34, -0.3)
    f.bottle(R, -5.74, 0.34, -0.26, borrow=False)
    f.lv.cbox('fabric', (-6.42, 0.1, -1.0), (0.95, 0.2, 1.97), 0.07)
    f.litter(R, -5.8, -1.6, 0.55, 12)
    f.P('vintage_suitcase', R, (-6.75, 0, -2.05), 1.9, col=False)
    f.cloth_heap(R, 'curtain', -5.75, -2.2, 0.36, 0.14, 7)
    # Papier, Schutt
    f.papers(R, -4.3, -3.2, 1.5, 26)
    f.papers(R, -1.9, -1.4, 0.8, 9)
    f.papers(R, -5.4, -5.1, 0.7, 8)
    f.rubble(R, -6.7, -3.9, 0.45, 90, mat='wall_cream', rmax=0.04)
    f.rubble(R, -1.35, -3.0, 0.3, 50, mat='wall_cream', rmax=0.035)
    f.splinters(R, -5.0, -3.0, 1.2, 12)
    # Kartons an der Ostwand
    f.carton(R, -1.4, 0, -2.5, 0.42, 0.34, 0.5, 0.1)
    f.carton(R, -1.4, 0.34, -2.52, 0.38, 0.3, 0.4, -0.18, open_=True)
    f.P('cardboard_box_01', R, (-1.42, 0, -3.15), 0.5)
    # Wände
    f.frame(R, 'n', -2.15, 1.72, 0.74, 'painting2', tilt=0.015, ratio=1.35)
    f.frame(R, 's', -1.65, 1.62, 0.5, 'painting0', tilt=-0.07)
    f.frame(R, 'e', -3.2, 1.65, 0.56, 'painting3', tilt=0.05)
    f.frame(R, 'e', -2.45, 1.52, 0.3, 'painting1', tilt=-0.12)
    f.wd(R, 'e', -5.4, 1.65, 0.7, 'tag5')
    f.wd(R, 'e', -3.2, 2.35, 0.55, 'tag1')
    f.wd(R, 'w', -1.2, 1.7, 1.25, 'paint_getout', ang=0.03)
    f.wd(R, 'n', -6.2, 1.95, 0.8, 'tag10')
    f.wd(R, 's', -4.3, 2.0, 0.55, 'tag3')
    f.wd(R, 'w', -0.5, 2.2, 0.7, 'stain2', check=False)
    f.wd(R, 'n', -5.8, 2.4, 0.9, 'stain0', check=False)
    f.wd(R, 's', -1.55, 2.35, 0.7, 'stain7')
    f.wd(R, 'e', -5.55, 1.5, 0.25, 'streak0', h=1.3, check=False)
    f.cd(R, -5.7, -1.4, 1.7, 'stain2', 0.5)
    f.cd(R, -2.0, -4.6, 1.3, 'stain5', 2.4)
    f.cd(R, -6.3, -5.0, 1.2, 'stain8', 1.1)
    f.fd(R, -3.8, -1.5, 1.5, 'stain4', 0.6)
    f.switch(R, 'e', -2.15)
    f.switch(R, 'e', -0.3, 0.32, outlet=True)
    f.switch(R, 's', -4.8, 0.32, outlet=True)


def rug(f, room, x, z, w, l, yaw):
    R = Matrix.Rotation(yaw, 3, 'Y')
    nx, nz = 14, 10

    def fn(a, b):
        p = R @ V(((a - 0.5) * w, 0, (b - 0.5) * l))
        wr = 0.004 * math.sin(a * 17) * math.sin(b * 13) + (0.025 if (a > 0.9 and b > 0.85) else 0)
        return V((x + p.x, 0.009 + wr, z + p.z))

    x0, _, z0, _ = L.ROOMS[room]['rect']
    f.B.grid(room, 'rug', fn, nx, nz, lambda a, b, p: (a, b), flip=True, chart=f'{room}:floor', kind='borrow',
             uv1fn=lambda a, b, p: (p.x - x0, p.z - z0))


def counter(f, room, a, b, normal, doors_open=(), top='wood_old'):
    """Küchenzeile von a nach b (x,z an der Wand), normal in den Raum."""
    a, b, n = V((a[0], 0, a[1])), V((b[0], 0, b[1])), V((normal[0], 0, normal[1]))
    d = b - a
    l = d.length
    r = d.normalized()
    along_x = abs(r.x) > 0.5

    def sz(la, h, dp):
        return (la, h, dp) if along_x else (dp, h, la)

    mid = a + r * (l / 2)
    f.box(room, 'void', mid + n * 0.27 + UP * 0.045, sz(l - 0.02, 0.09, 0.5), bevel=0.002)
    f.box(room, 'cabinet', mid + n * 0.29 + UP * 0.48, sz(l, 0.78, 0.56), bevel=0.006, skip=('-y',))
    f.box(room, top, mid + n * 0.31 + UP * 0.89, sz(l + 0.02, 0.042, 0.63), bevel=0.01, grain='x' if along_x else 'z')
    f.lv.cbox('wood', mid + n * 0.31 + UP * 0.455, sz(l, 0.91, 0.62))
    m = max(1, round(l / 0.52))
    for i in range(m):
        c = a + r * (l * (i + 0.5) / m)
        w = l / m - 0.03
        f.box(room, 'cabinet', c + n * 0.575 + UP * 0.775, sz(w, 0.15, 0.022), bevel=0.006)
        f.B.lathe(room, 'brass', c + n * 0.586 + UP * 0.775, [(0.006, 0.0), (0.015, 0.012), (0.013, 0.022),
                                                              (0.0, 0.025)], seg=8,
                  rot=Matrix((r, n, r.cross(n))).transposed())
        if i in doors_open:
            hinge = c - r * (w / 2) + n * 0.585 + UP * 0.38
            ang = 1.25
            dirv = (r * math.cos(ang) + n * math.sin(ang)).normalized()
            cc = hinge + dirv * (w / 2)
            rot = Matrix((dirv, UP, dirv.cross(UP))).transposed()
            f.B.box(room, 'cabinet', cc, (w, 0.57, 0.02), rot=rot, bevel=0.005)
            f.box(room, 'void', c + n * 0.571 + UP * 0.38, sz(w - 0.05, 0.52, 0.004), bevel=0)
            continue
        f.box(room, 'cabinet', c + n * 0.575 + UP * 0.38, sz(w, 0.57, 0.022), bevel=0.006)
        f.box(room, 'cabinet', c + n * 0.588 + UP * 0.38, sz(w - 0.12, 0.45, 0.012), bevel=0.01)
        k = c + r * (w / 2 - 0.05) * (1 if i % 2 == 0 else -1) + n * 0.593 + UP * 0.56
        f.B.lathe(room, 'brass', k, [(0.006, 0.0), (0.016, 0.012), (0.014, 0.024), (0.0, 0.027)], seg=8,
                  rot=Matrix((r, n, r.cross(n))).transposed())


def upper(f, room, a, b, normal, y0=1.45, y1=2.25):
    """Offene Hängeschränke mit Sprossenrahmen."""
    a, b, n = V((a[0], 0, a[1])), V((b[0], 0, b[1])), V((normal[0], 0, normal[1]))
    d = b - a
    l = d.length
    r = d.normalized()
    along_x = abs(r.x) > 0.5

    def sz(la, h, dp):
        return (la, h, dp) if along_x else (dp, h, la)

    mid = a + r * (l / 2)
    h = y1 - y0
    f.box(room, 'cabinet', mid + n * 0.012 + UP * ((y0 + y1) / 2), sz(l, h, 0.02), bevel=0.002)
    for yy in (y0, y0 + h * 0.52, y1):
        f.box(room, 'cabinet', mid + n * 0.17 + UP * yy, sz(l + 0.01, 0.028, 0.31), bevel=0.004)
    f.box(room, 'trim', mid + n * 0.17 + UP * (y1 + 0.045), sz(l + 0.06, 0.06, 0.36), bevel=0.015)
    m = max(1, round(l / 0.55))
    for i in range(m + 1):
        f.box(room, 'cabinet', a + r * (l * i / m) + n * 0.17 + UP * ((y0 + y1) / 2), sz(0.024, h, 0.31), bevel=0.004)
    for i in range(m):
        c = a + r * (l * (i + 0.5) / m)
        w = l / m - 0.04
        if f.r.random() < 0.72:
            for sx in (-1, 1):
                f.box(room, 'cabinet', c + r * (sx * (w / 2 - 0.025)) + n * 0.322 + UP * ((y0 + y1) / 2),
                      sz(0.045, h - 0.04, 0.018), bevel=0.004)
            for yy in (y0 + 0.04, y1 - 0.04):
                f.box(room, 'cabinet', c + n * 0.322 + UP * yy, sz(w - 0.09, 0.045, 0.016), bevel=0.004)
            f.box(room, 'cabinet', c + n * 0.322 + UP * ((y0 + y1) / 2), sz(0.018, h - 0.12, 0.012), bevel=0.002)
            f.box(room, 'cabinet', c + n * 0.322 + UP * ((y0 + y1) / 2), sz(w - 0.09, 0.018, 0.01), bevel=0.002)
        # Inhalt
        for yy in (y0 + 0.016, y0 + h * 0.52 + 0.016):
            for k in range(f.r.randrange(0, 4)):
                p = c + r * f.r.uniform(-w / 2 + 0.07, w / 2 - 0.07) + n * f.r.uniform(0.1, 0.2)
                q = f.r.random()
                if q < 0.4:
                    for j in range(f.r.randrange(2, 7)):
                        f.B.lathe(room, 'enamel', (p.x, yy + j * 0.008, p.z),
                                  [(0.03, 0.0), (0.075, 0.008), (0.08, 0.016)], seg=12, dens=0.3)
                elif q < 0.75:
                    f.B.lathe(room, f.r.choice(['enamel', 'paint_red', 'metal_green']), (p.x, yy, p.z),
                              [(0.045, 0.0), (0.052, 0.01), (0.052, 0.12), (0.035, 0.14), (0.036, 0.155),
                               (0.0, 0.156)], seg=10, dens=0.3)
                else:
                    f.B.lathe(room, 'enamel', (p.x, yy, p.z), [(0.025, 0.0), (0.04, 0.02), (0.042, 0.075),
                                                               (0.038, 0.078)], seg=10, dens=0.3)


def fridge(f, room, x, z, yaw):
    R = Matrix.Rotation(yaw, 3, 'Y')
    c = V((x, 0, z))
    f.box(room, 'enamel', c + UP * 0.9, (0.66, 1.72, 0.62), yaw=yaw, bevel=0.05, col='metal')
    f.box(room, 'void', c + R @ V((0, 1.22, 0.312)), (0.62, 0.012, 0.004), yaw=yaw, bevel=0)
    for y0, y1 in ((0.09, 1.2), (1.24, 1.72)):
        f.box(room, 'enamel', c + R @ V((0, (y0 + y1) / 2, 0.322)), (0.62, y1 - y0, 0.026), yaw=yaw, bevel=0.012)
        f.B.tube(room, 'brass', [c + R @ V((0.23, y1 - 0.35, 0.34)), c + R @ V((0.23, y1 - 0.33, 0.375)),
                                 c + R @ V((0.23, y1 - 0.1, 0.375)), c + R @ V((0.23, y1 - 0.08, 0.34))], 0.011,
                 sides=6)
    for dx in (-0.26, 0.26):
        f.box(room, 'metal_dark', c + R @ V((dx, 0.02, 0.22)), (0.07, 0.04, 0.07), yaw=yaw)


def sink(f, room, x, z):
    """Spülbecken auf der Nordzeile."""
    y = 0.91
    f.box(room, 'enamel', (x, y + 0.008, z), (0.72, 0.016, 0.46), bevel=0.006)
    f.box(room, 'metal_dark', (x - 0.12, y + 0.018, z), (0.36, 0.004, 0.32), bevel=0.0)
    for dx, dz, sx, sz in ((-0.31, 0, 0.022, 0.35), (0.07, 0, 0.022, 0.35), (-0.12, -0.17, 0.36, 0.022),
                           (-0.12, 0.17, 0.36, 0.022)):
        f.box(room, 'enamel', (x + dx, y + 0.032, z + dz), (sx, 0.035, sz), bevel=0.008)
    f.B.tube(room, 'brass', [(x + 0.14, y, z - 0.17), (x + 0.14, y + 0.24, z - 0.17), (x + 0.07, y + 0.29, z - 0.1),
                             (x - 0.04, y + 0.27, z - 0.03), (x - 0.06, y + 0.22, z - 0.01)], 0.014, sides=8)
    for dx in (0.05, 0.23):
        f.B.lathe(room, 'brass', (x + dx, y + 0.016, z - 0.17), [(0.016, 0.0), (0.016, 0.04), (0.028, 0.05),
                                                                 (0.0, 0.058)], seg=8)


def kitchen(f):
    R = 'kitchen'
    f.wd(R, 's', -2.3, 1.7, 1.5, 'scrawl1')
    f.wd(R, 'w', -7.4, 1.75, 1.35, 'scrawl0')
    f.wd(R, 's', -6.1, 1.5, 1.2, 'scrawl2')
    counter(f, R, (-4.62, -12.2), (-1.14, -12.2), (0, 1), doors_open=(4,))
    counter(f, R, (-1.11, -11.56), (-1.11, -9.05), (-1, 0), doors_open=(1,))
    upper(f, R, (-4.62, -12.2), (-3.9, -12.2), (0, 1))
    upper(f, R, (-2.32, -12.2), (-1.14, -12.2), (0, 1))
    upper(f, R, (-1.11, -11.6), (-1.11, -9.1), (-1, 0))
    # Fliesenspiegel
    for (o, right, w) in (((-4.62, 0.91, -12.192), (1, 0, 0), 0.8), ((-2.35, 0.91, -12.192), (1, 0, 0), 1.21),
                          ((-1.118, 0.91, -11.6), (0, 0, 1), 2.55)):
        f.B.rect(R, 'tile_white', o, V(right), UP, w, 0.52, tile=(1.2, 1.2), dens=0.8)
    sink(f, R, -3.05, -11.88)
    f.P('vintage_microwave', R, (-4.15, 0.91, -11.9), 0.12, col=False)
    f.P('pot_enamel_01', R, (-2.0, 0.91, -11.85), 0.9, col=False)
    f.P('brass_pan_01', R, (-1.55, 0.91, -11.9), 2.4, col=False)
    f.P('wooden_cutting_board', R, (-2.35, 0.91, -11.75), 0.3, col=False)
    f.P('jug_01', R, (-1.42, 0.91, -11.0), 2.0, col=False)
    f.P('russian_food_cans_01', R, (-1.45, 0.91, -9.9), -1.2, col=False)
    f.bottle(R, -1.5, 0.91, -10.35, borrow=False)
    f.bottle(R, -1.38, 0.91, -10.22, 'glass_brown', borrow=False)
    f.can(R, -1.42, 0.91, -9.55)
    f.P('tea_set_01', R, (-1.52, 0.91, -9.35), -1.3, col=False)
    f.fd(R, -3.7, -11.82, 0.26, 'paper7', 0.3, y=0.913)
    fridge(f, R, -6.72, -11.45, PI / 2)
    f.cover(-6.65, -10.7, 0, 1, low=False)
    f.P('wine_bottles_01', R, (-6.72, 1.76, -11.5), 1.4, col=False)
    # Tisch mit Stühlen, einer umgefallen
    f.P('round_wooden_table_01', R, (-4.35, 0, -8.75), 0.3, scale=0.79)
    f.P('painted_wooden_chair_01', R, (-4.3, 0, -7.95), PI + 0.35)
    f.P('painted_wooden_chair_01', R, (-5.15, 0, -9.0), 1.9)
    f.P('painted_wooden_chair_02', R, (-3.55, 0, -9.45), -0.7)
    f.P('wooden_stool_02', R, (-3.4, 0, -8.1), 0.8, col=False, scale=2.0)
    f.P('tea_set_01', R, (-4.35, 0.79, -8.75), 0.9, col=False)
    f.fd(R, -4.6, -8.55, 0.3, 'paper6', 1.0, y=0.793)
    f.bottle(R, -3.98, 0.793, -8.62, borrow=False)
    f.cover(-4.35, -9.65, 0, -1)
    f.cover(-5.2, -8.2, -1, 0.5)
    f.pendant('kitchen', R, -4.35, -8.75, 1.92, 34.0)
    # Ecke: Müll
    f.P('trashbag', R, (-6.65, 0, -6.5), 0.4)
    f.P('trashbag', R, (-6.25, 0, -6.3), 2.2)
    f.P('cardboard_box_01', R, (-6.7, 0, -7.15), -0.3)
    f.carton(R, -6.72, 0, -7.75, 0.4, 0.3, 0.46, 0.15, open_=True)
    f.P('wooden_broom', R, (-6.95, 0.0, -10.4), PI / 2, col=False, tilt=0.0, roll=0.17)
    f.P('wooden_bucket_01', R, (-6.7, 0, -10.0), 0.9)
    f.litter(R, -6.3, -6.7, 0.6, 14)
    f.papers(R, -3.4, -9.8, 1.6, 20)
    f.papers(R, -5.6, -7.3, 0.8, 8)
    f.rubble(R, -1.5, -6.4, 0.35, 60, mat='wall_kitchen', rmax=0.035)
    f.rubble(R, -6.8, -9.0, 0.25, 40, mat='wall_kitchen', rmax=0.03)
    f.splinters(R, -2.6, -7.0, 0.7, 8)
    f.radiator(R, 'w', -9.0, 0.85, y0=0.12, h=0.55)
    f.P('wall_clock', R, (-1.14, 2.35, -7.05), -PI / 2, col=False)
    f.frame(R, 's', -2.4, 1.55, 0.42, 'painting3', tilt=0.1)
    f.wd(R, 'w', -7.1, 1.6, 0.8, 'tag11')
    f.wd(R, 's', -6.2, 1.75, 0.75, 'paint_null')
    f.wd(R, 'e', -6.75, 1.55, 0.7, 'tag8')
    f.wd(R, 'w', -10.4, 2.3, 0.7, 'stain1', check=False)
    f.wd(R, 'n', -6.7, 2.3, 0.8, 'stain3', check=False)
    f.wd(R, 's', -1.5, 2.3, 0.65, 'streak2', h=0.8)
    f.wd(R, 'n', -2.75, 0.55, 0.1, 'streak5', h=0.3, check=False, off=0.6)
    f.cd(R, -5.9, -7.0, 1.6, 'stain0', 0.7)
    f.cd(R, -2.4, -11.2, 1.1, 'stain6', 1.9)
    f.fd(R, -4.0, -10.4, 1.3, 'stain5', 0.3)
    f.fd(R, -2.0, -8.6, 0.9, 'stain8', 2.1)
    f.switch(R, 'e', -7.25)
    f.switch(R, 's', -1.7, 1.15, outlet=True)


def bedroom(f):
    R = 'bedroom'
    f.wd(R, 'e', -2.6, 1.8, 1.0, 'scrawl2')
    # Bett an der Ostwand, Kopfende im Süden
    bx, bz = 5.05, -1.45
    f.P('old_bed_frame', R, (bx, 0, bz), PI, col=False)
    f.mattress(R, (bx, 0.4, bz + 0.02), 0.0, 0.82, 1.86, 0.17)
    f.drape(R, 'blanket', (bx - 0.02, 0, bz), 0.02, 0.82, 1.86, 0.585, 0.24, z0=-0.52, z1=0.16, wr=0.03, seed=9)
    f.pillow(R, (bx, 0.55, bz + 0.68), 0.12)
    f.lv.cbox('fabric', (bx, 0.36, bz), (0.92, 0.72, 2.0))
    f.cover(3.95, -1.5, -1, 0)
    f.P('painted_wooden_nightstand', R, (4.28, 0, -0.3), PI)
    f.P('alarm_clock_01', R, (4.4, 0.62, -0.32), PI + 0.5, col=False)
    f.P('vintage_oil_lamp', R, (4.15, 0.62, -0.28), 0.2, col=False)
    f.P('vintage_wooden_drawer_01', R, (1.62, 0, -1.55), PI / 2, scale=0.78)
    f.books(R, 1.25, 0.86, -2.05, (0, 0, 1), 7)
    f.P('standing_picture_frame_01', R, (1.35, 0.86, -1.2), PI / 2 + 0.3, col=False)
    f.P('vintage_cabinet_01', R, (2.5, 0, -4.24), 0, scale=0.92)
    f.cover(3.75, -4.15, 1, 0, low=False)
    f.P('painted_wooden_chair_02', R, (2.3, 0, -0.65), 2.55)
    cloth = [(3.1, -1.1, 0.34, 0.12, 'curtain', 1), (2.35, -3.0, 0.28, 0.09, 'blanket', 2),
             (4.2, -3.9, 0.3, 0.16, 'mattress', 3)]
    for x, z, rad, h, m, sd in cloth:
        f.cloth_heap(R, m, x, z, rad, h, sd)
    f.P('vintage_suitcase', R, (3.1, 0, -2.0), 0.5, col=False)
    # Deckenloch
    f.laths(R, 3.9, 4.9, -3.3, -2.4)
    f.rubble(R, 4.45, -2.85, 0.7, 190, mat='ceiling', rmax=0.065)
    f.splinters(R, 4.4, -2.8, 0.75, 22, 0.15, 0.6)
    f.box(R, 'ceiling', (4.7, 0.04, -3.05), (0.5, 0.018, 0.36), yaw=-0.8, bevel=0.004)
    rug(f, R, 3.0, -2.15, 1.9, 1.35, 1.52)
    f.papers(R, 2.6, -2.2, 1.2, 18)
    f.litter(R, 1.5, -4.2, 0.35, 6)
    f.carton(R, 1.4, 0, -0.35, 0.42, 0.3, 0.4, 0.2)
    f.carton(R, 1.42, 0.3, -0.36, 0.34, 0.26, 0.34, -0.3, open_=True, col=False)
    # Lampe an der Decke
    # flache Deckenleuchte aus Milchglas
    f.B.lathe(R, 'brass', (3.2, L.H - 0.028, -2.1), [(0.17, 0.0), (0.19, 0.012), (0.185, 0.028)], seg=24)
    f.B.lathe(R, 'enamel', (3.2, L.H - 0.115, -2.1), [(0.0, 0.0), (0.07, 0.008), (0.13, 0.035), (0.168, 0.088)],
              seg=24)
    f.lamp('bedroom', R, (3.2, L.H - 0.2, -2.1), 18.0, True, False, radius=0.12)
    f.frame(R, 'w', -1.5, 1.7, 0.6, 'painting0', tilt=-0.04)
    f.frame(R, 'n', 3.6, 1.75, 0.3, 'painting1', tilt=0.16)
    f.wd(R, 's', 1.95, 1.55, 0.36, 'paper7', ang=0.1)
    f.wd(R, 's', 2.35, 1.35, 0.28, 'paper3', ang=-0.2)
    f.wd(R, 'e', -2.55, 1.6, 0.95, 'tag6')
    f.wd(R, 'w', -0.5, 1.85, 0.6, 'tag0')
    f.wd(R, 'w', -4.35, 2.1, 0.45, 'streak3', h=1.2)
    f.wd(R, 'n', 1.7, 2.35, 0.8, 'stain1', check=False)
    f.wd(R, 'e', -0.45, 2.3, 0.85, 'stain6', check=False)
    f.cd(R, 2.0, -3.4, 1.4, 'stain3', 0.2)
    f.fd(R, 2.4, -1.4, 1.1, 'stain2', 1.7)
    f.switch(R, 'w', -2.7)
    f.switch(R, 's', 2.4, 0.32, outlet=True)


def bathtub(f, room, cx, cz, yaw):
    rings = [(0.13, 0.62, 0.23), (0.17, 0.74, 0.3), (0.3, 0.82, 0.36), (0.52, 0.85, 0.375), (0.575, 0.88, 0.4),
             (0.6, 0.865, 0.385), (0.585, 0.81, 0.33), (0.35, 0.74, 0.28), (0.22, 0.66, 0.22), (0.2, 0.55, 0.15)]
    f.loft(room, 'enamel', (cx, 0, cz), yaw, rings, seg=36, power=3.2, cap_top=True, cap_bottom=True)
    R = Matrix.Rotation(yaw, 3, 'Y')
    for sx in (-0.62, 0.62):
        for sz in (-0.24, 0.24):
            f.B.lathe(room, 'metal_rust', V((cx, 0, cz)) + R @ V((sx, 0, sz)),
                      [(0.04, 0.0), (0.028, 0.04), (0.04, 0.1), (0.055, 0.17)], seg=8, dens=0.4)
    e = V((cx, 0, cz)) + R @ V((0.88, 0, 0))
    f.B.tube(room, 'brass', [e + V((0, 0.0, 0)), e + V((0, 0.72, 0)), e + R @ V((-0.12, 0.76, 0)),
                             e + R @ V((-0.15, 0.7, 0))], 0.015, sides=8)
    f.lv.cbox('tile', (cx, 0.3, cz), (1.78, 0.6, 0.8), yaw)


def toilet(f, room, x, z, yaw):
    R = Matrix.Rotation(yaw, 3, 'Y')
    c = V((x, 0, z))
    f.loft(room, 'enamel', c + R @ V((0, 0, 0.06)), yaw,
           [(0.0, 0.12, 0.17), (0.05, 0.1, 0.15), (0.18, 0.095, 0.14), (0.29, 0.16, 0.22), (0.39, 0.19, 0.26),
            (0.41, 0.18, 0.25), (0.40, 0.13, 0.19), (0.27, 0.09, 0.13), (0.24, 0.05, 0.07)], seg=22,
           cap_top=True)
    f.loft(room, 'wood_old', c + R @ V((0, 0, 0.07)), yaw,
           [(0.41, 0.19, 0.255), (0.43, 0.192, 0.258), (0.435, 0.14, 0.2), (0.425, 0.128, 0.188),
            (0.41, 0.13, 0.19)], seg=22)
    f.box(room, 'enamel', c + R @ V((0, 0.6, -0.22)), (0.42, 0.36, 0.17), yaw=yaw, bevel=0.025)
    f.box(room, 'enamel', c + R @ V((0, 0.795, -0.22)), (0.45, 0.035, 0.19), yaw=yaw, bevel=0.012)
    f.B.tube(room, 'metal_rust', [c + R @ V((0.1, 0.43, -0.2)), c + R @ V((0.1, 0.3, -0.27)),
                                  c + R @ V((0.1, 0.05, -0.28))], 0.014, sides=6)
    f.lv.cbox('tile', c + UP * 0.4, (0.45, 0.8, 0.7), yaw)


def washbasin(f, room, x, z, yaw):
    R = Matrix.Rotation(yaw, 3, 'Y')
    c = V((x, 0, z))
    f.loft(room, 'enamel', c, yaw, [(0.0, 0.12, 0.1), (0.04, 0.09, 0.08), (0.45, 0.065, 0.065), (0.7, 0.085, 0.08),
                                    (0.74, 0.13, 0.11)], seg=18)
    f.loft(room, 'enamel', c + R @ V((0, 0, 0.03)), yaw,
           [(0.72, 0.17, 0.13), (0.8, 0.28, 0.215), (0.85, 0.29, 0.225), (0.855, 0.265, 0.2), (0.8, 0.22, 0.15),
            (0.755, 0.1, 0.07), (0.75, 0.03, 0.02)], seg=28, power=2.8, cap_top=True)
    for dx in (-0.1, 0.1):
        p = c + R @ V((dx, 0.85, -0.16))
        f.B.tube(room, 'brass', [p, p + UP * 0.07, p + R @ V((0, 0.08, 0.08))], 0.011, sides=6)
    f.lv.cbox('tile', c + UP * 0.43, (0.58, 0.86, 0.46), yaw)


def bath(f):
    R = 'bath'
    f.bare_bulb('bath', R, 3.1, -5.8, 0.32, 14.0, True, False)
    bathtub(f, R, 3.55, -6.72, 0.0)
    f.cover(3.4, -6.05, 0, 1)
    toilet(f, R, 1.5, -6.78, 0.0)
    washbasin(f, R, 5.34, -5.75, -PI / 2)
    # Spiegel (dunkles Glas im Rahmen)
    f.box(R, 'metal_dark', (5.585, 1.42, -5.75), (0.014, 0.62, 0.46), bevel=0.002)
    for dy, dz, sy, sz in ((0.325, 0, 0.035, 0.53), (-0.325, 0, 0.035, 0.53), (0, 0.25, 0.62, 0.035),
                           (0, -0.25, 0.62, 0.035)):
        f.box(R, 'trim', (5.575, 1.42 + dy, -5.75 + dz), (0.035, sy, sz), bevel=0.008)
    f.box(R, 'trim', (5.52, 1.04, -5.75), (0.11, 0.02, 0.55), bevel=0.005)
    for dz, m in ((-0.18, 'glass_brown'), (0.0, 'glass_green'), (0.17, 'enamel')):
        f.B.lathe(R, m, (5.52, 1.05, -5.75 + dz), [(0.022, 0.0), (0.024, 0.09), (0.01, 0.11), (0.011, 0.14),
                                                   (0.0, 0.141)], seg=10, dens=0.4)
    f.P('bleach_bottle', R, (1.28, 0, -5.1), 0.4, col=False)
    f.P('all_purpose_cleaner', R, (1.42, 0, -4.95), 1.9, col=False)
    f.P('plunger', R, (1.95, 0, -7.0), 0.0, col=False)
    f.P('wooden_bucket_01', R, (4.75, 0, -6.85), 0.2, col=False)
    f.P('metal_jug', R, (2.35, 0, -6.95), 1.0, col=False)
    # Duschvorhang
    f.B.tube(R, 'metal_rust', [(2.66, 1.98, -6.28), (4.45, 1.98, -6.28), (4.45, 1.98, -7.13)], 0.012, sides=6)
    from arch import curtain
    curtain(f.lv, R, 'curtain', (3.0, 1.96, -6.28), (1, 0, 0), 0.55, 1.62, (0, 0, 1), 31, True)
    f.rubble(R, 5.2, -6.9, 0.35, 60, mat='tile_white', rmax=0.05)
    f.rubble(R, 1.5, -5.2, 0.3, 30, mat='wall_bath', rmax=0.03)
    f.cloth_heap(R, 'mattress', 4.7, -5.15, 0.25, 0.08, 12)
    f.papers(R, 2.5, -5.5, 0.9, 6)
    f.litter(R, 1.8, -5.4, 0.4, 4)
    f.wd(R, 'w', -6.8, 1.95, 0.42, 'paint_tally')
    f.wd(R, 'n', 2.4, 2.0, 0.7, 'tag9')
    f.wd(R, 'n', 4.9, 2.3, 0.7, 'stain4', check=False)
    f.wd(R, 'e', -6.7, 2.2, 0.75, 'stain5', check=False)
    f.wd(R, 's', 1.7, 2.1, 0.8, 'stain1')
    f.wd(R, 'n', 3.6, 1.1, 0.25, 'streak1', h=0.75, off=0.014, check=False)
    f.cd(R, 4.6, -6.4, 1.3, 'stain4', 1.0)
    f.cd(R, 2.0, -5.5, 0.9, 'stain7', 0.0)
    f.fd(R, 3.6, -6.0, 1.2, 'stain2', 0.9)
    f.fd(R, 1.5, -6.5, 0.7, 'stain5', 2.9)


STAIR = dict(x0=1.95, run=0.27, rise=0.2, n=12, z0=-9.04, z1=-8.04)


def stairs(f):
    R = 'stairs'
    f.wd(R, 's', 1.85, 1.7, 1.2, 'scrawl0')
    S = STAIR
    zc = (S['z0'] + S['z1']) / 2
    w = S['z1'] - S['z0']
    for i in range(S['n']):
        x = S['x0'] + S['run'] * i
        y = S['rise'] * (i + 1)
        f.box(R, 'wood_old', (x + S['run'] / 2 - 0.012, y - 0.022, zc), (S['run'] + 0.045, 0.04, w), grain='z',
              bevel=0.011)
        f.box(R, 'wood_raw', (x + 0.012, y - 0.11, zc + 0.004), (0.022, 0.18, w - 0.02), grain='z', bevel=0.003)
        # Verkleidung unter der Treppe (zur offenen Seite)
        f.box(R, 'wainscot', (x + S['run'] / 2, (y - 0.04) / 2, S['z1'] - 0.03), (S['run'] - 0.002, y - 0.04, 0.025),
              bevel=0.002, skip=('-y',))
    # Handlauf + Stäbe
    for i in range(0, S['n'], 1):
        x = S['x0'] + S['run'] * (i + 0.5)
        y = S['rise'] * (i + 1)
        if i in (3, 7, 8):
            continue
        f.box(R, 'trim', (x, y + 0.42, S['z1'] - 0.03), (0.034, 0.84, 0.034), grain='y', bevel=0.006,
              skip=('-y', '+y'))
    x1 = S['x0'] + S['run'] * S['n']
    f.B.tube(R, 'wood_old', [(S['x0'] - 0.02, 1.05, S['z1'] - 0.03), (S['x0'] + 0.14, 1.12, S['z1'] - 0.03),
                             (x1, S['rise'] * S['n'] + 0.88, S['z1'] - 0.03)], 0.034, sides=10)
    f.box(R, 'trim', (S['x0'] - 0.05, 0.58, S['z1'] - 0.03), (0.11, 1.16, 0.11), grain='y', bevel=0.014,
          skip=('-y',))
    f.box(R, 'trim', (S['x0'] - 0.05, 1.19, S['z1'] - 0.03), (0.14, 0.06, 0.14), bevel=0.02)
    f.lv.cbox('wood', ((S['x0'] - 0.1 + 5.6) / 2, 1.38, zc), (5.6 - S['x0'] + 0.1, 2.76, w))
    # Bretterverschlag davor: zwischen zwei Kanthölzern festgenagelt
    xb = S['x0'] - 0.15
    za, zb = S['z0'] + 0.02, S['z1'] + 0.02
    for z in (za + 0.045, zb - 0.045):
        f.box(R, 'wood_raw', (xb + 0.05, 0.92, z), (0.05, 1.84, 0.075), grain='y', bevel=0.007, skip=('-y',))
    boards = ((0.26, 0.04), (0.55, -0.07), (0.9, 0.12), (1.16, -0.02), (1.5, -0.1), (1.74, 0.03))
    for k, (y, tilt) in enumerate(boards):
        rot = Matrix.Rotation(tilt, 3, 'X')
        x = xb + 0.005 - 0.011 * (k % 2)
        f.B.box(R, 'wood_old' if k % 2 else 'wood_raw', (x, y, (za + zb) / 2), (0.024, 0.13 + 0.035 * (k % 3 == 0),
                zb - za - 0.01), rot=rot, grain='z', bevel=0.005)
        for z in (za + 0.045, zb - 0.045):
            yy = y - math.sin(tilt) * (z - (za + zb) / 2)
            for dy in (-0.03, 0.032):
                f.box(R, 'metal_dark', (x - 0.0135, yy + dy, z), (0.005, 0.013, 0.013), bevel=0.002)
    f.lv.cbox('wood', (S['x0'] - 0.15, 0.95, zc), (0.08, 1.9, 1.1))
    f.P('painted_wooden_chair_01', R, (1.45, 0.0, -8.75), 1.1, roll=1.5, col=False)
    # Gerümpel unter/neben der Treppe
    f.carton(R, 5.25, 0, -7.55, 0.46, 0.4, 0.42, 0.1)
    f.carton(R, 5.28, 0.4, -7.55, 0.38, 0.3, 0.36, -0.25)
    f.carton(R, 4.72, 0, -7.5, 0.42, 0.34, 0.34, -0.12, open_=True)
    f.P('wooden_bucket_01', R, (4.2, 0, -7.55), 0.7)
    f.P('wooden_broom', R, (3.75, 0, -7.4), 0.2, col=False, tilt=0.15)
    f.P('dustpan', R, (3.4, 0, -7.55), 2.5, col=False)
    f.P('old_tyre', R, (2.9, 0, -7.45), 0.15, tilt=-0.18)
    f.papers(R, 1.9, -7.6, 0.6, 7)
    f.rubble(R, 4.2, -7.7, 0.55, 50, mat='wall_cream', rmax=0.035)
    f.litter(R, 2.4, -7.55, 0.3, 4)
    f.wd(R, 's', 2.9, 1.6, 0.8, 'paint_red_x')
    f.wd(R, 's', 4.6, 1.8, 0.75, 'tag2')
    f.wd(R, 's', 5.2, 2.3, 0.7, 'stain0')
    f.cd(R, 1.9, -7.9, 0.9, 'stain2', 0.4)
    f.switch(R, 's', 1.4)


def dark(f):
    R = 'dark'
    f.wd(R, 'e', -11.72, 1.6, 0.9, 'scrawl1')
    # Funktisch an der Nordwand
    f.table(R, (3.15, 0, -11.78), 1.45, 0.68, 0.76)
    f.P('vintage_radio_transceiver', R, (2.9, 0.76, -11.85), 0.06, col=False)
    f.P('vintage_oil_lamp', R, (3.68, 0.76, -11.82), 0.4, col=False)
    f.bulb('dark', R, (3.68, 1.03, -11.82), 0.016)
    # Lichtpunkt knapp vor dem Zylinder: im Lampenmodell eingeschlossen käme beim Backen nichts heraus
    f.lamp('dark', R, (3.68, 1.07, -11.68), 6.0, True, True, color=(1.0, 0.55, 0.22), radius=0.04)
    f.P('binder_notebook', R, (3.38, 0.76, -11.62), -0.2, col=False)
    f.P('clipboard', R, (2.5, 0.76, -11.6), 0.4, col=False)
    f.fd(R, 3.2, -11.6, 0.22, 'paper2', 0.5, y=0.762)
    f.fd(R, 3.55, -11.58, 0.2, 'paper4', -0.4, y=0.763)
    f.can(R, 2.55, 0.76, -11.95)
    f.P('plastic_monobloc_chair_01', R, (3.05, 0, -11.05), PI - 0.3)
    f.wd(R, 'n', 3.15, 1.52, 0.9, 'map')
    for a, y, w, nm, an in ((2.35, 1.62, 0.2, 'paper0', 0.08), (2.42, 1.28, 0.17, 'paper4', -0.1),
                            (3.95, 1.55, 0.22, 'paper2', 0.05), (4.0, 1.2, 0.18, 'paper8', 0.2)):
        f.wd(R, 'n', a, y, w, nm, ang=an)
    f.wire(R, 'n', 2.9, 0.9, 1.6, 2.7, sag=0.1)
    f.wire(R, 'n', 1.6, 2.7, 1.15, 2.68)
    # Regale an der Südwand
    f.P('worn_metal_rack', R, (1.75, 0, -9.52), PI)
    f.P('worn_metal_rack', R, (4.85, 0, -9.52), PI)
    for yy in (0.28, 0.78, 1.3):
        for i in range(3):
            f.can(R, 1.5 + i * 0.17 + f.r.random() * 0.05, yy, -9.5 + f.r.random() * 0.12)
        f.bottle(R, 5.1, yy, -9.5, 'glass_brown', borrow=False)
        f.carton(R, 4.7, yy, -9.52, 0.34, 0.2, 0.3, f.r.random() * 0.3 - 0.15, col=False)
    f.cover(1.75, -10.15, 0, -1, low=False)
    f.cover(4.8, -10.1, 0, -1, low=False)
    f.P('old_gas_mask', R, (4.6, 0.0, -11.75), 0.5, col=False)
    f.P('old_military_crate', R, (4.95, 0, -11.85), 0.1)
    f.cloth_heap(R, 'blanket', 1.6, -11.7, 0.42, 0.13, 22)
    f.P('metal_jerrycan', R, (1.35, 0, -12.0), 0.9, col=False)
    f.litter(R, 1.9, -11.6, 0.5, 9)
    f.litter(R, 4.3, -11.3, 0.3, 5)
    f.papers(R, 3.0, -10.8, 1.1, 16)
    f.rubble(R, 5.3, -9.35, 0.3, 40, mat='wall_dark', rmax=0.035)
    f.wd(R, 's', 3.25, 1.6, 1.45, 'paint_getout')
    f.wd(R, 'w', -9.65, 1.55, 0.55, 'paint_tally')
    f.wd(R, 'w', -11.75, 1.35, 0.5, 'paint_tally', flip=True)
    f.wd(R, 'e', -9.65, 1.7, 0.6, 'paint_null')
    f.P('dartboard', R, (5.575, 1.55, -11.8), -PI / 2, col=False)
    f.wd(R, 'n', 4.9, 2.25, 0.9, 'stain8', check=False)
    f.wd(R, 'w', -11.6, 2.2, 0.9, 'stain5', check=False)
    f.cd(R, 2.4, -10.3, 1.5, 'stain2', 0.9)
    f.fd(R, 3.3, -10.2, 1.4, 'stain1', 0.2)
    f.fd(R, 4.6, -10.9, 0.8, 'stain4', 2.2)


def furnish(lv, mats, lib):
    f = F(lv, mats, lib)
    for fn in (foyer, hall, living, kitchen, bedroom, bath, stairs, dark):
        print('Raum', fn.__name__)
        fn(f)
    return f
