"""Kleine DSP-Bausteine für build.py (numpy/scipy, 48 kHz)."""
import functools
import os
import subprocess

import numpy as np
from scipy import signal

SR = 48000
FFSL = None
FS = None
YELLS = None
_cache = {}


class Tagged(np.ndarray):
    """Signal mit Herkunftsangabe (für CREDITS-audio.md): `src` = Menge der Quell-IDs."""
    src = frozenset()

    def __array_finalize__(self, obj):
        self.src = getattr(obj, "src", frozenset())

    def __array_function__(self, func, types, args, kwargs):
        found = sources_of((args, kwargs))
        out = super().__array_function__(func, types, args, kwargs)
        return tag(out, found) if isinstance(out, np.ndarray) else out


def sources_of(obj):
    if isinstance(obj, Tagged):
        return obj.src
    found = frozenset()
    if isinstance(obj, (list, tuple)):
        for o in obj:
            found |= sources_of(o)
    elif isinstance(obj, dict):
        found = sources_of(list(obj.values()))
    return found


def tag(x, src):
    y = np.asarray(x).view(Tagged)
    y.src = frozenset(src)
    return y


def traced(fn):
    """Die Ausgabe erbt die Herkunft aller Eingangssignale."""
    @functools.wraps(fn)
    def wrapper(*args, **kwargs):
        found = sources_of((args, kwargs))
        out = fn(*args, **kwargs)
        return tag(out, found) if found and isinstance(out, np.ndarray) else out
    return wrapper


def setup(raw):
    global FFSL, FS, YELLS
    FFSL = os.path.join(raw, "ffsl", "x", "Prepared SFX Library")
    FS = os.path.join(raw, "fs")
    YELLS = os.path.join(raw, "yells", "x", "yelling sounds")


def _decode(path, ch):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", str(ch), "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64).reshape(-1, ch)


def load(path, stereo=False):
    key = (path, stereo)
    if key not in _cache:
        x = _decode(path, 2)
        _cache[key] = x if stereo else x.mean(axis=1)
    return _cache[key]


def fs(sound_id, stereo=False):
    return tag(load(os.path.join(FS, str(sound_id), f"{sound_id}.mp3"), stereo), {str(sound_id)})


def gun(folder, name):
    return tag(load(os.path.join(FFSL, folder, name + ".wav")), {"ffsl"})


def yell(name):
    return tag(load(os.path.join(YELLS, name + ".wav")), {"yells"})


# ---------------------------------------------------------------- Schnitt

def t(s):
    return int(round(s * SR))


@traced
def cut(x, a, b):
    return x[t(a): t(b)].copy()


def onset(x, around, window=0.25, rel=0.12):
    """Erster Einsatz in der Nähe von `around` (Sekunden)."""
    a = max(0, t(around - window))
    seg = np.abs(x[a: t(around + window)])
    if not len(seg):
        return around
    i = np.argmax(seg > rel * seg.max())
    return (a + i) / SR


def shot(x, around, dur, pre=0.002, window=0.25, rel=0.12):
    o = onset(x, around, window, rel)
    return cut(x, max(0, o - pre), o + dur)


@traced
def fade(x, fin=0.001, fout=0.012):
    x = x.copy()
    a, b = min(len(x), max(1, t(fin))), min(len(x), max(1, t(fout)))
    ra = np.linspace(0, 1, a)
    rb = np.linspace(1, 0, b) ** 2
    if x.ndim == 2:
        ra, rb = ra[:, None], rb[:, None]
    x[:a] *= ra
    x[-b:] *= rb
    return x


@traced
def pad(x, n):
    if len(x) >= n:
        return x[:n]
    shape = (n - len(x),) + x.shape[1:]
    return np.concatenate([x, np.zeros(shape)])


@traced
def mix(*parts):
    """parts: (signal, gain_db[, offset_s])"""
    items = [(p[0], p[1], t(p[2]) if len(p) > 2 else 0) for p in parts]
    n = max(len(s) + o for s, _, o in items)
    y = np.zeros(n)
    for s, g, o in items:
        y[o: o + len(s)] += s * 10 ** (g / 20)
    return y


# ---------------------------------------------------------------- Pegel

def peak(x):
    return float(np.abs(np.asarray(x)).max()) if len(x) else 0.0


@traced
def norm(x, db=-1.0):
    p = peak(x)
    return x * (10 ** (db / 20) / p) if p > 0 else x


@traced
def rms_norm(x, db):
    r = np.sqrt((x ** 2).mean())
    return x * (10 ** (db / 20) / r) if r > 0 else x


@traced
def trim(x, rel_db=-48, pre=0.002, post=0.02):
    """Stille am Anfang und Ende abschneiden."""
    a = np.abs(x if x.ndim == 1 else x.mean(axis=1))
    idx = np.where(a > a.max() * 10 ** (rel_db / 20))[0]
    if not len(idx):
        return x
    return x[max(0, idx[0] - t(pre)): min(len(x), idx[-1] + t(post))]


@traced
def sat(x, drive):
    """tanh-Sättigung auf Spitze 1 bezogen."""
    y = norm(x, 0)
    return np.tanh(y * drive) / np.tanh(drive)


@traced
def env_exp(x, hold, tau):
    n = np.arange(len(x)) / SR
    e = np.where(n < hold, 1.0, np.exp(-np.maximum(0, n - hold) / tau))
    return x * (e if x.ndim == 1 else e[:, None])


# ---------------------------------------------------------------- Filter

@traced
def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, "highpass", fs=SR, output="sos"), x, axis=0)


@traced
def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, "lowpass", fs=SR, output="sos"), x, axis=0)


@traced
def bp(x, a, b, order=2):
    return signal.sosfilt(signal.butter(order, [a, b], "bandpass", fs=SR, output="sos"), x, axis=0)


def _biquad(b, a, x):
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


@traced
def peaking(x, f, db, q=1.0):
    A = 10 ** (db / 40)
    w = 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    c = np.cos(w)
    return _biquad([1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A], x)


@traced
def shelf(x, f, db, high=False):
    A = 10 ** (db / 40)
    w = 2 * np.pi * f / SR
    c, s = np.cos(w), np.sin(w)
    al = s / 2 * np.sqrt(2)
    k = 2 * np.sqrt(A) * al
    if high:
        b = [A * ((A + 1) + (A - 1) * c + k), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - k)]
        a = [(A + 1) - (A - 1) * c + k, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - k]
    else:
        b = [A * ((A + 1) - (A - 1) * c + k), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - k)]
        a = [(A + 1) + (A - 1) * c + k, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - k]
    return _biquad(b, a, x)


@traced
def dc(x):
    return hp(x, 18, 2)


@traced
def pitch(x, factor):
    """Tonhöhe und Länge gemeinsam (factor > 1 = höher, kürzer)."""
    n = int(len(x) / factor)
    return np.interp(np.arange(n) * factor, np.arange(len(x)), x)


# ---------------------------------------------------------------- Erzeugen

def noise(dur, rng):
    return rng.uniform(-1, 1, t(dur))


def sweep(dur, f0, f1, tau, attack=0.001):
    n = np.arange(t(dur)) / SR
    f = f1 + (f0 - f1) * np.exp(-n / (tau * 0.6))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-n / tau) * np.minimum(1, n / attack)


def burst(dur, tau, rng, lo=20, hi=16000, attack=0.0003):
    n = np.arange(t(dur)) / SR
    x = bp(noise(dur, rng), max(20, lo), min(22000, hi))
    return norm(x * np.exp(-n / tau) * np.minimum(1, n / attack), 0)


def room_ir(rt60, rng, pre=0.004, damp=3500, dur=None, early=14, span=0.035):
    """Raum-Impulsantwort ohne Direktschall: frühe Reflexionen plus abklingendes Rauschen."""
    dur = dur or rt60 * 1.1
    n = np.arange(t(dur)) / SR
    w = rng.standard_normal(len(n))
    low = lp(w, 500, 1)
    mid = lp(w, damp, 1) - low
    high = w - lp(w, damp, 1)

    def env(m):
        return 0.55 * np.exp(-6.9 * n / (rt60 * 0.42 * m)) + 0.45 * np.exp(-6.9 * n / (rt60 * m))

    ir = (1.5 * low * env(1.15) + mid * env(1.0) + 0.25 * high * env(0.5)) * np.minimum(1, n / 0.008)
    ir /= np.sqrt((ir ** 2).sum())
    for _ in range(early):
        i = t(0.002 + rng.uniform(0, span))
        ir[i] += rng.choice([-1, 1]) * rng.uniform(0.12, 0.4) * (1 - i / t(span + 0.01))
    return np.concatenate([np.zeros(t(pre)), ir])


@traced
def convolve(x, ir):
    return signal.fftconvolve(x, ir)


@traced
def loop_body(x, length, xfade):
    """Aus (n, ch) eine nahtlose Schleife der Länge `length` bauen (Gleichleistungs-Überblendung)."""
    n, k = t(length), t(xfade)
    body = x[:n].copy()
    u = np.linspace(0, 1, k)[:, None]
    body[:k] = x[:k] * np.sin(u * np.pi / 2) + x[n: n + k] * np.cos(u * np.pi / 2)
    return body


def steadiest(x, length, step=1.0):
    """Beginn (s) des gleichmäßigsten Abschnitts der Länge `length`."""
    mono = x.mean(axis=1)
    hop = t(0.25)
    m = len(mono) // hop
    r = 20 * np.log10(np.sqrt((mono[: m * hop].reshape(m, hop) ** 2).mean(axis=1)) + 1e-9)
    w = int(length / 0.25)
    best, at = 1e9, 0.0
    for i in range(0, max(1, m - w), int(step / 0.25)):
        seg = r[i: i + w]
        score = seg.std() + 0.4 * (seg.max() - np.median(seg))
        if score < best:
            best, at = score, i * 0.25
    return at


# ---------------------------------------------------------------- Segmentieren

def segments(x, rel_db=-30, gap=0.09, hop=0.005, min_len=0.02):
    """(start, ende) in Sekunden aller Abschnitte über der Schwelle."""
    h = t(hop)
    n = len(x) // h
    r = np.sqrt((x[: n * h].reshape(n, h) ** 2).mean(axis=1) + 1e-12)
    thr = max(r.max() * 10 ** (rel_db / 20), np.percentile(r, 10) * 2.5)
    on = r > thr
    out, i = [], 0
    while i < n:
        if on[i]:
            j, last = i, i
            while j < n and (j - last) * hop < gap:
                if on[j]:
                    last = j
                j += 1
            if (last + 1 - i) * hop >= min_len:
                out.append((i * hop, (last + 1) * hop))
            i = j
        else:
            i += 1
    return out


def onsets(x, rel_db=-20, min_gap=0.28, hop=0.005):
    """Anschläge (Schritte, Treffer): Pegelsprung gegenüber den 60 ms davor."""
    h = t(hop)
    n = len(x) // h
    pk = np.abs(x[: n * h]).reshape(n, h).max(axis=1)
    thr = np.percentile(pk, 99.5) * 10 ** (rel_db / 20)
    out, last = [], -1e9
    for i in range(2, n):
        if pk[i] > thr and pk[i] > 2.0 * pk[max(0, i - 12): i - 1].max() and i * hop - last > min_gap:
            out.append(i * hop)
            last = i * hop
    return out


def centroid(x):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    p = np.abs(np.fft.rfft(x * np.hanning(len(x)))) ** 2
    return float((f * p).sum() / (p.sum() + 1e-12))
