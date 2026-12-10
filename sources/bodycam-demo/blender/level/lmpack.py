"""Packt die Lightmap-Charts (Meter) in vier 2048er Atlanten (Skyline-Verfahren) und rechnet UV1 um."""
import math

import numpy as np

import layout as L
from common import LM_SIZE

PAD = 2          # Texel je Seite -> 4 Texel Abstand zwischen Charts


def atlas_of(room):
    return L.ROOMS[room]['atlas'] if room in L.ROOMS else L.ATLAS_OUT


def skyline(sizes, A):
    """sizes: [(w, h)] schon absteigend nach h sortiert. Gibt Positionen oder None."""
    H = np.zeros(A, np.int32)
    out = []
    for w, h in sizes:
        if w > A or h > A:
            return None
        tops = np.lib.stride_tricks.sliding_window_view(H, w).max(axis=1) if w > 1 else H
        x = int(np.argmin(tops))
        y = int(tops[x])
        if y + h > A:
            return None
        H[x:x + w] = y + h
        out.append((x, y))
    return out


def pack(B):
    bounds = {}
    for (kind, room, mat), b in B.buckets.items():
        if kind not in ('vis', 'proxy'):
            continue
        li = 0
        for fi, face in enumerate(b.f):
            c = b.chart[fi]
            bb = bounds.get(c)
            if bb is None:
                bb = bounds[c] = [1e9, 1e9, -1e9, -1e9]
            for i in face:
                s, t = b.uv1[i]
                bb[0] = min(bb[0], s)
                bb[1] = min(bb[1], t)
                bb[2] = max(bb[2], s)
                bb[3] = max(bb[3], t)
    rects = {}
    for atlas in range(L.N_ATLAS):
        ids = [c for c in bounds if atlas_of(B.charts[c]['room']) == atlas]
        dims = []
        for c in ids:
            s0, t0, s1, t1 = bounds[c]
            w, h = s1 - s0, t1 - t0
            rot = h > w
            if rot:
                w, h = h, w
            dims.append((c, w, h, rot, B.charts[c]['dens']))

        def sizes(d):
            out = []
            for c, w, h, rot, dens in dims:
                wt = min(LM_SIZE - 2 * PAD, max(2, int(math.ceil(w * d * dens)) + 1))
                ht = min(LM_SIZE - 2 * PAD, max(2, int(math.ceil(h * d * dens)) + 1))
                out.append((c, wt, ht, rot))
            out.sort(key=lambda e: (-e[2], -e[1]))
            return out

        lo, hi = 2.0, 400.0
        best = None
        for _ in range(14):
            mid = (lo + hi) / 2
            sz = sizes(mid)
            area = sum((w + 2 * PAD) * (h + 2 * PAD) for _, w, h, _ in sz)
            pos = None
            if area < LM_SIZE * LM_SIZE:
                pos = skyline([(w + 2 * PAD, h + 2 * PAD) for _, w, h, _ in sz], LM_SIZE)
            if pos is None:
                hi = mid
            else:
                lo = mid
                best = (mid, sz, pos)
            if hi - lo < 0.6:
                break
        if not best:
            for c, w, h, rot, dens in sorted(dims, key=lambda e: -e[1] * e[2])[:8]:
                print('   groß:', c, round(w, 2), round(h, 2), dens)
            print('   Charts', len(dims), 'Fläche m2', sum(w * h for _, w, h, _, _ in dims))
        assert best, f'Atlas {atlas}: nichts passt'
        d, sz, pos = best
        used = sum(w * h for _, w, h, _ in sz) / LM_SIZE ** 2
        print(f'  Lightmap-Atlas {atlas}: {len(sz)} Charts, {d:.1f} px/m, Belegung {used * 100:.0f} %')
        for (c, w, h, rot), (x, y) in zip(sz, pos):
            rects[c] = (x + PAD, y + PAD, w, h, rot)

    missing = {}
    for (kind, room, mat), b in B.buckets.items():
        for fi, face in enumerate(b.f):
            c = b.chart[fi]
            if c not in rects:
                missing[c] = missing.get(c, 0) + 1
                for i in face:
                    b.uv1[i] = (0.0005, 0.0005)
                continue
            x, y, w, h, rot = rects[c]
            s0, t0, s1, t1 = bounds[c]
            for i in face:
                s, t = b.uv1[i]
                a = (min(max(s, s0), s1) - s0) / (s1 - s0) if s1 - s0 > 1e-9 else 0.5
                q = (min(max(t, t0), t1) - t0) / (t1 - t0) if t1 - t0 > 1e-9 else 0.5
                if rot:
                    a, q = q, a
                b.uv1[i] = ((x + 0.5 + a * (w - 1)) / LM_SIZE, (y + 0.5 + q * (h - 1)) / LM_SIZE)
    if missing:
        print('  WARNUNG Charts ohne gebackene Fläche:', dict(list(missing.items())[:12]))
