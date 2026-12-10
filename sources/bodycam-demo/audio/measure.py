#!/usr/bin/env python3
"""Kennwerte nach STYLE.md Abschnitt 8, gleich angewandt auf Referenzspuren und eigene Renderings.

Aufruf: measure.py a.wav [b.wav ...] [--spec out.png]
  Schüsse = Ereignisse mit Spitze über -3 dBFS. Spektrum: 170 ms ab Einsatz, mittlere Leistungsdichte je Band
  relativ zum lautesten Terzbereich. Abklingen: 10-ms-RMS nach dem letzten Schuss eines Feuerstoßes.
"""
import subprocess
import sys

import numpy as np

SR = 48000


def load(path):
    """(n, 2). Mono wird ohne Pegeländerung verdoppelt (ffmpeg -ac 2 würde 3 dB abziehen)."""
    ch = int(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=channels",
                             "-of", "csv=p=0", path], capture_output=True, text=True, check=True).stdout.strip().split(",")[0])
    use = 1 if ch == 1 else 2
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", str(use), "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).reshape(-1, use)
    return np.repeat(x, 2, axis=1) if use == 1 else x


def db(v):
    return 20 * np.log10(np.maximum(v, 1e-9))


def frames(x, n):
    m = len(x) // n
    return x[: m * n].reshape(m, n)


def events(mono, thr_db=-3.0, gap=0.06):
    hop = int(0.005 * SR)
    pk = db(np.abs(frames(mono, hop)).max(axis=1))
    loud = np.where(pk > thr_db)[0]
    out = []
    for i in loud:
        t = i * hop
        if not out or t - out[-1][1] > gap * SR:
            out.append([t, t])
        else:
            out[-1][1] = t
    return out


def band_levels(seg):
    seg = seg * np.hanning(len(seg)) if len(seg) < 4096 else seg * np.r_[np.hanning(256)[:128], np.ones(len(seg) - 256), np.hanning(256)[128:]]
    n = 1 << 14
    p = np.abs(np.fft.rfft(seg, n)) ** 2
    f = np.fft.rfftfreq(n, 1 / SR)
    thirds = [p[(f >= fc / 1.122) & (f < fc * 1.122)].mean() for fc in 1000 * 2 ** (np.arange(-15, 13) / 3.0)]
    ref = max(thirds)
    bands = [(20, 1000), (1000, 2000), (2000, 4000), (4000, 8000), (8000, 12000), (12000, 16000), (16000, 23000)]
    lv = [10 * np.log10(p[(f >= a) & (f < b)].mean() / ref + 1e-12) for a, b in bands]
    c = np.cumsum(p[f >= 20])
    ff = f[f >= 20]
    med = ff[np.searchsorted(c, 0.5 * c[-1])]
    roll = ff[np.searchsorted(c, 0.95 * c[-1])]
    return lv, med, roll


def decay_after(mono, end):
    hop = int(0.01 * SR)
    seg = mono[end: end + SR]
    if len(seg) < SR // 2:
        return None
    r = db(np.sqrt((frames(seg, hop) ** 2).mean(axis=1)))
    top = r[:4].max()
    out = {}
    for d in (10, 20, 28):
        idx = np.where(r < top - d)[0]
        out[d] = idx[0] * 10 if len(idx) else None
    return out


def measure(path, verbose=True):
    x = load(path)
    mono = x.mean(axis=1).astype(np.float64)
    absmax = np.abs(x).max(axis=1)
    r50 = db(np.sqrt((frames(mono, SR // 20) ** 2).mean(axis=1)))
    res = {
        "peak_db": float(db(absmax.max())),
        "rms_db": float(db(np.sqrt((mono ** 2).mean()))),
        "floor_db": float(np.percentile(r50, 5)),
        "median_db": float(np.percentile(r50, 50)),
        "pct_over_097": float((absmax > 0.965).mean() * 100),
        "dc": float(mono.mean()),
    }
    ev = events(mono)
    res["shots"] = len(ev)
    if ev:
        specs, crest = [], []
        for a, _ in ev:
            seg = mono[a: a + int(0.17 * SR)]
            if len(seg) == int(0.17 * SR):
                specs.append(band_levels(seg))
        # Crest in 1-s-Fenstern, die mindestens drei Schüsse enthalten (Feuerstoß)
        for a, _ in ev:
            w = mono[a: a + SR // 2]
            if sum(1 for b, _ in ev if a <= b < a + SR // 2) >= 3:
                crest.append(db(np.abs(w).max()) - db(np.sqrt((w ** 2).mean())))
        if specs:
            res["bands_db"] = [float(np.median([s[0][i] for s in specs])) for i in range(7)]
            res["median_hz"] = float(np.median([s[1] for s in specs]))
            res["rolloff95_hz"] = float(np.median([s[2] for s in specs]))
        if crest:
            res["crest_burst_db"] = float(np.median(crest))
        # Abklingen: Ereignisse, nach denen 0,7 s lang kein weiterer lauter Anteil folgt
        dec = []
        for i, (a, b) in enumerate(ev):
            if i + 1 < len(ev) and ev[i + 1][0] - b < 0.7 * SR:
                continue
            tail = mono[b + int(0.06 * SR): b + int(0.7 * SR)]
            if len(tail) and np.abs(tail).max() < 0.55:
                d = decay_after(mono, b + int(0.005 * SR))
                if d:
                    dec.append(d)
        if dec:
            res["decay_ms"] = {k: (float(np.median([d[k] for d in dec if d[k] is not None])) if any(d[k] is not None for d in dec) else None) for k in (10, 20, 28)}
            res["decay_n"] = len(dec)
    if verbose:
        print(f"== {path.split('/')[-1]}")
        for k, v in res.items():
            if isinstance(v, float):
                v = round(v, 3 if k == "dc" else 1)
            elif isinstance(v, list):
                v = [round(a, 1) for a in v]
            print(f"   {k}: {v}")
    return res


def spectrogram(path, out, seconds=None, start=0.0):
    args = ["ffmpeg", "-v", "error", "-y", "-ss", str(start)]
    if seconds:
        args += ["-t", str(seconds)]
    args += ["-i", path, "-lavfi", "showspectrumpic=s=1400x520:legend=1:scale=log:fscale=log:drange=100", out]
    subprocess.run(args, check=True)


if __name__ == "__main__":
    args = sys.argv[1:]
    spec = None
    if "--spec" in args:
        i = args.index("--spec")
        spec = args[i + 1]
        del args[i: i + 2]
    for p in args:
        measure(p)
    if spec and args:
        spectrogram(args[0], spec)
