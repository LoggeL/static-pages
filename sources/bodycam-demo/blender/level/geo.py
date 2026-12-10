"""Geometrie-Baukasten. Alle Koordinaten sind three.js-Koordinaten (Y oben, -Z = Norden).

Jede Fläche landet in einem Bucket (kind, room, mat). Für die Lightmap trägt jede Fläche eine Chart-Id und
Chart-Koordinaten in Metern; lmpack.py packt die Charts später in die Atlanten.
kind: 'vis' (wird gebacken), 'borrow' (sichtbar, leiht sich Lightmap-Texel einer anderen Chart, nicht gebacken),
      'decal' (alpha, leiht sich Texel), 'proxy' (nur fürs Backen, wird nicht exportiert).
"""
import math
import random
from mathutils import Vector, Matrix, noise

V = Vector


class Bucket:
    __slots__ = ('v', 'f', 'uv0', 'uv1', 'n', 'chart')

    def __init__(self):
        self.v, self.f, self.uv0, self.uv1, self.n, self.chart = [], [], [], [], [], []


def newell(pts):
    n = V((0, 0, 0))
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        n.x += (a.y - b.y) * (a.z + b.z)
        n.y += (a.z - b.z) * (a.x + b.x)
        n.z += (a.x - b.x) * (a.y + b.y)
    return n.normalized() if n.length > 1e-12 else V((0, 1, 0))


class Builder:
    def __init__(self):
        self.buckets = {}
        self.charts = {}   # chart id -> {'room':..., 'dens':float}
        self._uid = 0

    def uid(self, prefix):
        self._uid += 1
        return f'{prefix}#{self._uid}'

    def chart(self, cid, room, dens=1.0):
        if cid not in self.charts:
            self.charts[cid] = {'room': room, 'dens': dens}
        return cid

    def face(self, room, mat, pts, uv0, chart, uv1, normals=None, kind='vis'):
        key = (kind, room, mat)
        b = self.buckets.get(key)
        if b is None:
            b = self.buckets[key] = Bucket()
        pts = [V(p) for p in pts]
        if normals is None:
            nn = newell(pts)
            normals = [nn] * len(pts)
        base = len(b.v)
        b.v.extend(pts)
        b.f.append(list(range(base, base + len(pts))))
        b.uv0.extend(uv0)
        b.uv1.extend(uv1)
        b.n.extend(normals)
        b.chart.append(chart)

    # ------------------------------------------------------------------ Rechtecke
    def rect(self, room, mat, origin, right, up, w, h, tile=(1, 1), uvoff=(0, 0), chart=None,
             cuv=(0, 0), kind='vis', dens=1.0, uvswap=False, subdiv=None):
        """Rechteck: origin unten links, right/up Einheitsvektoren, Normale = right x up."""
        origin, right, up = V(origin), V(right), V(up)
        if w <= 1e-4 or h <= 1e-4:
            return
        if chart is None:
            chart = self.uid(f'{room}:r')
        self.chart(chart, room, dens)
        s0, t0 = cuv
        nx = max(1, int(math.ceil(w / subdiv))) if subdiv else 1
        ny = max(1, int(math.ceil(h / subdiv))) if subdiv else 1
        for i in range(nx):
            for j in range(ny):
                a0, a1 = w * i / nx, w * (i + 1) / nx
                c0, c1 = h * j / ny, h * (j + 1) / ny
                corners = [(a0, c0), (a1, c0), (a1, c1), (a0, c1)]
                pts = [origin + right * a + up * c for a, c in corners]
                uvs = []
                for a, c in corners:
                    u, v = (s0 + a + uvoff[0]) / tile[0], (t0 + c + uvoff[1]) / tile[1]
                    uvs.append((v, u) if uvswap else (u, v))
                self.face(room, mat, pts, uvs, chart, [(s0 + a, t0 + c) for a, c in corners], kind=kind)

    # ------------------------------------------------------------------ Gefaste Box
    def box(self, room, mat, center, size, yaw=0.0, bevel=0.006, tile=1.0, skip=(), rot=None,
            kind='vis', dens=1.0, chart_override=None, uvoff=None, grain=None):
        """Box mit gefasten Kanten. skip: Menge aus '+x','-x','+y','-y','+z','-z' (verdeckte Seiten).
        grain='x'|'y'|'z' dreht die Textur so, dass die Maserung (u) entlang dieser Achse läuft."""
        cx, cy, cz = center
        hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
        b = max(0.0, min(bevel, hx * 0.45, hy * 0.45, hz * 0.45))
        if rot is None:
            rot = Matrix.Rotation(yaw, 3, 'Y')
        c = V((cx, cy, cz))
        H = V((hx, hy, hz))
        uid = self.uid(f'{room}:b')
        if uvoff is None:
            uvoff = (random.random() * 3, random.random() * 3)

        def corner(s, axis):
            # Eckpunkt mit Vorzeichen s, auf der Seite 'axis' liegend (die anderen Achsen eingerückt)
            p = [s[k] * (H[k] - (0 if k == axis else b)) for k in range(3)]
            return V(p)

        faces = []  # (list of local pts, local normal)
        for axis in range(3):
            for sg in (1, -1):
                a1, a2 = [(1, 2), (2, 0), (0, 1)][axis]
                signs = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
                if sg < 0:
                    signs = signs[::-1]
                pts = []
                for u, v in signs:
                    s = [0, 0, 0]
                    s[axis], s[a1], s[a2] = sg, u, v
                    pts.append(corner(s, axis))
                n = V((0, 0, 0))
                n[axis] = sg
                faces.append((pts, n, (axis, sg)))
        if b > 0:
            for a1, a2 in ((0, 1), (1, 2), (2, 0)):
                a3 = 3 - a1 - a2
                for s1 in (1, -1):
                    for s2 in (1, -1):
                        s = [0, 0, 0]
                        s[a1], s[a2] = s1, s2
                        s[a3] = -1
                        p0, p1 = corner(s, a1), corner(s, a2)
                        s[a3] = 1
                        p2, p3 = corner(s, a2), corner(s, a1)
                        n = V((0, 0, 0))
                        n[a1], n[a2] = s1, s2
                        n.normalize()
                        pts = [p0, p1, p2, p3]
                        if newell(pts).dot(n) < 0:
                            pts = pts[::-1]
                        faces.append((pts, n, (a1, s1, a2, s2)))
            for sx in (1, -1):
                for sy in (1, -1):
                    for sz in (1, -1):
                        s = [sx, sy, sz]
                        pts = [corner(s, 0), corner(s, 1), corner(s, 2)]
                        n = V(s).normalized()
                        if newell(pts).dot(n) < 0:
                            pts = pts[::-1]
                        faces.append((pts, n, (0, sx, 1, sy, 2, sz)))
        names = {(0, 1): '+x', (0, -1): '-x', (1, 1): '+y', (1, -1): '-y', (2, 1): '+z', (2, -1): '-z'}
        for pts, n, tag in faces:
            # dominante Achse
            ax = max(range(3), key=lambda k: abs(n[k]) + (0.001 if k == 1 else 0))
            sg = 1 if n[ax] > 0 else -1
            if names[(ax, sg)] in skip:
                continue
            if len(tag) > 2:
                # Fase nur, wenn keine der angrenzenden Seiten weggelassen wurde
                adj = [names[(tag[i], tag[i + 1])] for i in range(0, len(tag), 2)]
                if any(a in skip for a in adj):
                    continue
            u_ax, v_ax = [(2, 1), (0, 2), (0, 1)][ax]
            if grain == 'x' and 0 in (u_ax, v_ax):
                u_ax, v_ax = 0, (v_ax if u_ax == 0 else u_ax)
            elif grain == 'y' and 1 in (u_ax, v_ax):
                u_ax, v_ax = 1, (v_ax if u_ax == 1 else u_ax)
            elif grain == 'z' and 2 in (u_ax, v_ax):
                u_ax, v_ax = 2, (v_ax if u_ax == 2 else u_ax)
            uvs = [((p[u_ax] + uvoff[0]) / tile, (p[v_ax] + uvoff[1]) / tile) for p in pts]
            cid = chart_override or f'{uid}:{ax}{sg}'
            self.chart(cid, room, dens)
            cu, cv = [(2, 1), (0, 2), (0, 1)][ax]
            uv1 = [(p[cu] + H[cu], p[cv] + H[cv]) for p in pts]
            wpts = [c + rot @ p for p in pts]
            wn = rot @ n
            self.face(room, mat, wpts, uvs, cid, uv1, normals=[wn] * len(pts), kind=kind)

    # ------------------------------------------------------------------ Profil-Leisten
    def molding(self, room, mat, start, right, normal, length, profile, mitre=(False, False), tile=1.0,
                chart=None, dens=1.0, y0=0.0):
        """Leiste entlang 'right' ab 'start' (Punkt auf der Wand, Höhe 0). profile: [(tiefe, höhe), ...]
        von unten nach oben (Wand->Raum). mitre: Gehrung an Anfang/Ende (Innenecke)."""
        start, right, normal = V(start), V(right), V(normal)
        if length <= 0.01:
            return
        cid = chart or self.uid(f'{room}:m')
        self.chart(cid, room, dens)
        up = V((0, 1, 0))
        acc = 0.0
        pts2 = []
        for d, h in profile:
            pts2.append((d, h + y0))
        off = random.random() * 2
        for i in range(len(pts2) - 1):
            (d0, h0), (d1, h1) = pts2[i], pts2[i + 1]
            seg = math.hypot(d1 - d0, h1 - h0)
            s00 = d0 if mitre[0] else 0.0
            s01 = length - (d0 if mitre[1] else 0.0)
            s10 = d1 if mitre[0] else 0.0
            s11 = length - (d1 if mitre[1] else 0.0)
            p = [start + right * s00 + normal * d0 + up * h0,
                 start + right * s01 + normal * d0 + up * h0,
                 start + right * s11 + normal * d1 + up * h1,
                 start + right * s10 + normal * d1 + up * h1]
            n = newell(p)
            if n.dot(normal) + (n.dot(up) * 0.01) < -0.01:
                p = [p[1], p[0], p[3], p[2]]
                uvs = [((s01 + off) / tile, acc / tile), ((s00 + off) / tile, acc / tile),
                       ((s10 + off) / tile, (acc + seg) / tile), ((s11 + off) / tile, (acc + seg) / tile)]
                uv1 = [(s01, acc), (s00, acc), (s10, acc + seg), (s11, acc + seg)]
            else:
                uvs = [((s00 + off) / tile, acc / tile), ((s01 + off) / tile, acc / tile),
                       ((s11 + off) / tile, (acc + seg) / tile), ((s10 + off) / tile, (acc + seg) / tile)]
                uv1 = [(s00, acc), (s01, acc), (s11, acc + seg), (s10, acc + seg)]
            self.face(room, mat, p, uvs, cid, uv1)
            acc += seg

    # ------------------------------------------------------------------ Rotationskörper
    def lathe(self, room, mat, base, profile, seg=16, tile=1.0, rot=None, dens=1.0, kind='vis',
              chart=None, cap_top=False, cap_bottom=False, arc=2 * math.pi, uv1_fixed=None, smooth=True):
        """profile: [(radius, höhe), ...]; base = Mittelpunkt unten."""
        base = V(base)
        rot = rot or Matrix.Identity(3)
        cid = chart or self.uid(f'{room}:l')
        self.chart(cid, room, dens)
        n = len(profile)
        pn = []
        for i in range(n):
            nr = V((0, 0))
            for j in (i - 1, i):
                if 0 <= j < n - 1:
                    dr, dh = profile[j + 1][0] - profile[j][0], profile[j + 1][1] - profile[j][1]
                    l = math.hypot(dr, dh)
                    if l > 1e-9:
                        nr += V((dh / l, -dr / l))
            pn.append(nr.normalized() if nr.length > 1e-9 else V((1, 0)))
        rmax = max(r for r, _ in profile) or 0.01
        acc = [0.0]
        for i in range(n - 1):
            acc.append(acc[-1] + math.hypot(profile[i + 1][0] - profile[i][0], profile[i + 1][1] - profile[i][1]))

        def P(i, k):
            a = arc * k / seg
            r, h = profile[i]
            return base + rot @ V((r * math.cos(a), h, -r * math.sin(a)))

        def N(i, k):
            a = arc * k / seg
            nr, nh = pn[i]
            return (rot @ V((nr * math.cos(a), nh, -nr * math.sin(a)))).normalized()

        for i in range(n - 1):
            for k in range(seg):
                pts = [P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)]
                nrm = [N(i, k), N(i, k + 1), N(i + 1, k + 1), N(i + 1, k)]
                uvs = [(arc * rmax * kk / seg / tile, acc[ii] / tile) for ii, kk in
                       ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))]
                uv1 = [(arc * rmax * kk / seg, acc[ii]) for ii, kk in
                       ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))]
                if uv1_fixed is not None:
                    uv1 = [uv1_fixed] * 4
                if not smooth:
                    nrm = None
                # entartete Vierecke (Spitze) als Dreieck
                if profile[i][0] < 1e-5:
                    pts, uvs, uv1 = [pts[0], pts[2], pts[3]], [uvs[0], uvs[2], uvs[3]], [uv1[0], uv1[2], uv1[3]]
                    nrm = nrm and [nrm[0], nrm[2], nrm[3]]
                elif profile[i + 1][0] < 1e-5:
                    pts, uvs, uv1 = pts[:3], uvs[:3], uv1[:3]
                    nrm = nrm and nrm[:3]
                self.face(room, mat, pts, uvs, cid, uv1, normals=nrm, kind=kind)
        for flag, i, sgn in ((cap_top, n - 1, 1), (cap_bottom, 0, -1)):
            if not flag:
                continue
            pts = [P(i, k) for k in range(seg)]
            if sgn < 0:
                pts = pts[::-1]
            r = profile[i][0]
            local = [rot.transposed() @ (p - base) for p in pts]
            uvs = [(p.x / tile, p.z / tile) for p in local]
            c2 = self.uid(f'{room}:lc')
            self.chart(c2, room, dens)
            uv1 = [(p.x + r, p.z + r) for p in local]
            if uv1_fixed is not None:
                c2, uv1 = cid, [uv1_fixed] * len(pts)
            nn = (rot @ V((0, sgn, 0))).normalized()
            self.face(room, mat, pts, uvs, c2, uv1, normals=[nn] * len(pts), kind=kind)

    # ------------------------------------------------------------------ Röhren (Kabel, Rohre, Äste)
    def tube(self, room, mat, path, radii, sides=6, tile=0.5, dens=1.0, kind='vis', cap=True,
             chart=None, uv1_fixed=None):
        path = [V(p) for p in path]
        if not isinstance(radii, (list, tuple)):
            radii = [radii] * len(path)
        cid = chart or self.uid(f'{room}:t')
        self.chart(cid, room, dens)
        frames = []
        prev_n = None
        for i, p in enumerate(path):
            t = (path[min(i + 1, len(path) - 1)] - path[max(i - 1, 0)]).normalized()
            if prev_n is None:
                a = V((0, 1, 0)) if abs(t.y) < 0.9 else V((1, 0, 0))
                nrm = t.cross(a).normalized()
            else:
                nrm = (prev_n - t * prev_n.dot(t)).normalized()
            prev_n = nrm
            frames.append((nrm, t.cross(nrm).normalized()))
        acc = [0.0]
        for i in range(len(path) - 1):
            acc.append(acc[-1] + (path[i + 1] - path[i]).length)
        rmax = max(radii)

        def PN(i, k):
            a = 2 * math.pi * k / sides
            n1, n2 = frames[i]
            d = n1 * math.cos(a) + n2 * math.sin(a)
            return path[i] + d * radii[i], d

        for i in range(len(path) - 1):
            for k in range(sides):
                q = [PN(i, k), PN(i, k + 1), PN(i + 1, k + 1), PN(i + 1, k)]
                idx = [(i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k)]
                uvs = [(acc[ii] / tile, 2 * math.pi * rmax * kk / sides / tile) for ii, kk in idx]
                uv1 = [(acc[ii], 2 * math.pi * rmax * kk / sides) for ii, kk in idx]
                if uv1_fixed is not None:
                    uv1 = [uv1_fixed] * 4
                self.face(room, mat, [a for a, _ in q], uvs, cid, uv1, normals=[b for _, b in q], kind=kind)
        if cap:
            for i, sgn in ((0, -1), (len(path) - 1, 1)):
                if radii[i] < 0.004:
                    continue
                pts = [PN(i, k)[0] for k in range(sides)]
                if sgn < 0:
                    pts = pts[::-1]
                uvs = [((p - path[i]).x / tile, (p - path[i]).z / tile) for p in pts]
                c2 = cid if uv1_fixed is not None else self.chart(self.uid(f'{room}:tc'), room, dens)
                uv1 = [((p - path[i]).dot(frames[i][0]) + radii[i], (p - path[i]).dot(frames[i][1]) + radii[i])
                       for p in pts]
                if uv1_fixed is not None:
                    uv1 = [uv1_fixed] * len(pts)
                self.face(room, mat, pts, uvs, c2, uv1, kind=kind)

    # ------------------------------------------------------------------ Gitterfläche aus Funktion
    def grid(self, room, mat, fn, nu, nv, uvfn, chart=None, dens=1.0, kind='vis', flip=False,
             size=(1, 1), smooth=True, uv1fn=None):
        """fn(a, b) -> Punkt, a,b in 0..1. Normalen werden gemittelt."""
        cid = chart or self.uid(f'{room}:g')
        self.chart(cid, room, dens)
        P = [[V(fn(i / nu, j / nv)) for j in range(nv + 1)] for i in range(nu + 1)]
        Nn = [[V((0, 0, 0)) for j in range(nv + 1)] for i in range(nu + 1)]
        for i in range(nu):
            for j in range(nv):
                q = [P[i][j], P[i + 1][j], P[i + 1][j + 1], P[i][j + 1]]
                n = newell(q)
                if flip:
                    n = -n
                for a, b in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)):
                    Nn[a][b] += n
        for i in range(nu):
            for j in range(nv):
                idx = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                if flip:
                    idx = idx[::-1]
                pts = [P[a][b] for a, b in idx]
                nrm = [Nn[a][b].normalized() for a, b in idx] if smooth else None
                uvs = [uvfn(a / nu, b / nv, P[a][b]) for a, b in idx]
                if uv1fn:
                    uv1 = [uv1fn(a / nu, b / nv, P[a][b]) for a, b in idx]
                else:
                    uv1 = [(a / nu * size[0], b / nv * size[1]) for a, b in idx]
                self.face(room, mat, pts, uvs, cid, uv1, normals=nrm, kind=kind)

    # ------------------------------------------------------------------ Schutt
    def rock(self, room, mat, center, r, chart, uv1, flat=0.5, seed=0, kind='borrow', tile=0.6):
        """Unregelmäßiger Brocken (20 Dreiecke), leiht sich die Lightmap am Boden (uv1 = ein Punkt)."""
        rnd = random.Random(seed)
        t = (1 + 5 ** 0.5) / 2
        vs = [V(p).normalized() for p in
              [(-1, t, 0), (1, t, 0), (-1, -t, 0), (1, -t, 0), (0, -1, t), (0, 1, t), (0, -1, -t), (0, 1, -t),
               (t, 0, -1), (t, 0, 1), (-t, 0, -1), (-t, 0, 1)]]
        fs = [(0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2),
              (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5),
              (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1)]
        rot = Matrix.Rotation(rnd.random() * 6.28, 3, 'Y')
        c = V(center)
        P = []
        for v in vs:
            s = r * (0.6 + rnd.random() * 0.8)
            q = V((v.x * s * (0.8 + rnd.random() * 0.5), v.y * s * flat, v.z * s))
            P.append(c + rot @ q + V((0, r * flat * 0.6, 0)))
        off = (rnd.random() * 3, rnd.random() * 3)
        for f in fs:
            pts = [P[i] for i in f]
            n = newell(pts)
            ax = max(range(3), key=lambda k: abs(n[k]))
            u, v = [(2, 1), (0, 2), (0, 1)][ax]
            uvs = [((p[u]) / tile + off[0], (p[v]) / tile + off[1]) for p in pts]
            self.face(room, mat, pts, uvs, chart, [uv1] * 3, kind=kind)

    def quad_borrow(self, room, mat, pts, uvs, chart, uv1, kind='borrow'):
        self.face(room, mat, pts, uvs, chart, uv1, kind=kind)
