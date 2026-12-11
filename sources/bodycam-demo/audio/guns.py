"""Schussklänge: Knall, Fahnen innen/außen, Gegner nah und fern (wird von build.py aufgerufen).

Ziel ist ein Schuss, wie ihn ein übersteuerndes Brustkamera-Mikrofon aufnimmt: harter, heller Anriss, danach
100-200 ms dicht an der Aussteuerungsgrenze, dann der Raum. Zwei Fehler der früheren Fassung darf es nicht wieder
geben: (1) den Knall auf 50 ms abzuwürgen und mit einem Sinus-Wummern zu ersetzen, (2) Höhen und Tiefen gemeinsam
zu sättigen, wodurch der Bass die Höhen verschluckt. Deshalb wird in drei Bändern getrennt gesättigt.
"""
import numpy as np
from scipy import signal
from scipy.ndimage import uniform_filter1d

import dsp
from dsp import SR, bp, burst, cut, fade, fs, hp, lp, mix, norm, onset, peaking, shelf, sweep, t

rng = np.random.default_rng(20261211)


# ---------------------------------------------------------------- Quellen

def ch(folder, name, k):
    """Ein Kanal einer FFSL-Aufnahme. Nicht mitteln: die Mikrofone stehen auseinander, die Summe verschmiert den Anriss."""
    path = f"{dsp.FFSL}/{folder}/{name}.wav"
    return dsp.tag(dsp.load(path, stereo=True)[:, k], {"ffsl"})


def fsc(sid, k=0):
    return dsp.tag(dsp.fs(sid, stereo=True)[:, k], {str(sid)})


def take(x, around, dur, pre=0.0006, rel=0.18):
    o = onset(x, around, 0.2, rel)
    return norm(cut(x, max(0, o - pre), o + dur), 0)


# freesound: (ID, Kanal, ungefährer Einsatz)
AR_M = (427596, 0, 0.09)    # AR-15, hell, mit natürlichem Ausklang
AK_I1 = (402791, 0, 17.25)  # Schießhalle, Einzelschuss
AK_I2 = (402791, 1, 25.55)
AK_I3 = (402791, 0, 52.85)
AK_S = (520934, 1, 1.12)    # AK-47 Einzelschuss
AK_O = (136399, 0, 21.67)   # AK-47 Schießstand im Freien
P9_M = (427592, 0, 0.13)    # 9 mm
GLOCK = (828786, 1, 0.012)  # Glock 19X
POCKET = (803495, 1, 0.15)  # kleine Pistole in der Garage


def src(spec, dur, pre=0.0006):
    sid, k, at = spec
    return take(fsc(sid, k), at, dur, pre)


def gun(folder, name, k, at, dur):
    return take(ch(folder, name, k), at, dur)


# ---------------------------------------------------------------- Bearbeitung

@dsp.traced
def envelope(x, attack, release):
    """Spitzenhüllkurve mit getrenntem An- und Abstieg."""
    a = np.exp(-1.0 / (attack * SR))
    r = np.exp(-1.0 / (release * SR))
    y = np.empty(len(x))
    s = 0.0
    for i, v in enumerate(np.abs(np.asarray(x))):
        s = v + (s - v) * (a if v > s else r)
        y[i] = s
    return y


@dsp.traced
def agc(x, thr_db=-20.0, ratio=3.0, release=0.07, look=0.0012):
    """Mikrofon-Aussteuerung: alles über der Schwelle zusammenschieben, damit der Nachschlag laut bleibt."""
    x = np.asarray(x)
    x = x / (np.abs(x).max() + 1e-12)
    n = t(look)
    e = envelope(np.concatenate([x, np.zeros(n)]), 0.0003, release)[n:]
    lv = 20 * np.log10(e + 1e-6)
    gain = np.where(lv > thr_db, (thr_db + (lv - thr_db) / ratio) - lv, 0.0)
    gain = signal.sosfiltfilt(signal.butter(1, 400, fs=SR, output="sos"), gain)
    return x * 10 ** (gain / 20)


@dsp.traced
def drive(x, d):
    """tanh-Sättigung mit 4-facher Überabtastung (kein Aliasing, kein hartes Digital-Clipping)."""
    x = np.asarray(x)
    p = np.abs(x).max() + 1e-12
    up = signal.resample_poly(x / p, 4, 1)
    y = np.tanh(up * d) / np.tanh(d)
    return signal.resample_poly(y, 1, 4) * p


@dsp.traced
def knee(x, gain_db, k=0.62):
    """Weicher Begrenzer: linear bis k, darüber läuft das Signal sanft gegen 1."""
    x = np.asarray(x)
    x = x / (np.abs(x).max() + 1e-12) * 10 ** (gain_db / 20)
    up = signal.resample_poly(x, 4, 1)
    a = np.abs(up)
    y = np.where(a <= k, up, np.sign(up) * (k + (1 - k) * np.tanh((a - k) / (1 - k))))
    return signal.resample_poly(y, 1, 4)


@dsp.traced
def bands(x, lo=240.0, hi=2600.0):
    sos = lambda f, kind: signal.butter(4, f, kind, fs=SR, output="sos")
    x = np.asarray(x)
    low = signal.sosfilt(sos(lo, "lowpass"), x)
    high = signal.sosfilt(sos(hi, "highpass"), x)
    return low, x - low - high, high


@dsp.traced
def punch_env(x, db, tau):
    """Anriss anheben: +db am Anfang, klingt mit tau ab."""
    n = np.arange(len(x)) / SR
    return np.asarray(x) * 10 ** (db * np.exp(-n / tau) / 20)


@dsp.traced
def shape(x, low_db=0.0, high_db=0.0, d=(1.8, 3.0, 2.4), punch=4.0):
    """Dreiband: jedes Band für sich sättigen, Anriss in den Höhen anheben, wieder zusammensetzen."""
    low, mid, high = bands(x)
    p = np.abs(np.asarray(x)).max() + 1e-12
    low = drive(low / p, d[0]) * np.abs(low).max()
    mid = drive(mid / p, d[1]) * np.abs(mid).max()
    high = punch_env(high, punch, 0.012)
    high = drive(high / p, d[2]) * np.abs(high).max()
    return low * 10 ** (low_db / 20) + mid + high * 10 ** (high_db / 20)


@dsp.traced
def hold_decay(x, hold, tau):
    n = np.arange(len(x)) / SR
    return np.asarray(x) * np.exp(-np.maximum(0, n - hold) / tau)


@dsp.traced
def to_len(x, dur):
    return dsp.pad(x, t(dur))


@dsp.traced
def reshape(x, points, amount=0.85, window=0.022):
    """Hüllkurve auf eine Zielkurve ziehen [(s, dB), ...]: der Raum bleibt hörbar, statt nach 100 ms zu verschwinden."""
    x = np.asarray(x)
    e = np.sqrt(uniform_filter1d(x ** 2, t(window)) + 1e-12)
    e /= e[: t(0.05)].max()
    n = np.arange(len(x)) / SR
    target = 10 ** (np.interp(n, [p[0] for p in points], [p[1] for p in points]) / 20)
    g = np.minimum(10 ** (26 / 20), (target / (e + 1e-4)) ** amount)
    return x * g


def snap(dur=0.025, tau=0.0028, lo=1800):
    """Synthetischer Anriss: die Druckfront ist schneller, als eine MP3-Vorschau sie überliefert."""
    return burst(dur, tau, rng, lo, 17000, attack=0.00006)


@dsp.traced
def to_bright(x, share, f0=5000, dur=0.17):
    """Höhenanteil der Varianten angleichen: Anteil der Energie über f0 in den ersten `dur` Sekunden."""
    y = x
    for gain in np.arange(-4.0, 10.5, 1.0):
        y = shelf(x, 4200, gain, high=True)
        p = np.abs(np.fft.rfft(np.asarray(y)[: t(dur)])) ** 2
        f = np.fft.rfftfreq(t(dur), 1 / SR)
        if p[f >= f0].sum() >= share * p[f >= 20].sum():
            break
    return y


@dsp.traced
def crack_first(x, db=-3.0):
    """Der Anriss bleibt oben, der Nachschlag liegt etwas darunter: sonst wird aus dem Knall ein Klotz."""
    n = np.arange(len(x)) / SR
    return np.asarray(x) * 10 ** (np.interp(n, [0.008, 0.032], [0.0, db]) / 20)


@dsp.traced
def to_loudness(x, target_db, dur=0.12):
    """So weit in den weichen Begrenzer fahren, bis die ersten `dur` Sekunden `target_db` unter der Spitze liegen:
    alle Varianten knallen gleich laut."""
    y = x
    for gain in np.arange(0.0, 12.5, 0.5):
        y = knee(x, gain)
        r = np.sqrt((np.asarray(y)[: t(dur)] ** 2).mean()) / np.abs(np.asarray(y)).max()
        if 20 * np.log10(r) >= target_db:
            break
    return y


# ---------------------------------------------------------------- Eigener und gegnerischer Knall

def rifle_shot(crack, blast, near, k, thump_db=-13.0, high_db=3.0, dur=0.68, bright=0.17):
    c = hold_decay(hp(crack, 1400), 0.008, 0.022)
    b = hold_decay(hp(blast, 85), 0.09, 0.11)
    n = hold_decay(hp(near, 55), 0.02, 0.06)
    x = mix((c, -4), (b, -1), (n, -4), (sweep(0.2, 125 + 5 * k, 46, 0.05), thump_db, 0.003), (snap(), -8))
    x = shape(to_len(x, dur), -1.0, high_db)
    x = agc(to_bright(x, bright), -17, 3.2, 0.09)
    x = crack_first(to_loudness(x, -9.0))
    x = hold_decay(shelf(x, 7000, 1.5, high=True), 0.17, 0.16)
    return fade(hp(x, 36), 0.0002, 0.14)


def pistol_shot(crack, body, near, k, dur=0.5):
    c = hold_decay(hp(crack, 1600), 0.006, 0.018)
    b = hold_decay(hp(body, 170), 0.05, 0.075)
    n = hold_decay(hp(near, 120), 0.012, 0.035)
    x = mix((c, -3), (b, -1), (n, -3), (sweep(0.11, 230 + 8 * k, 105, 0.024), -13, 0.002), (snap(0.02, 0.0022, 2400), -7))
    x = peaking(to_len(x, dur), 750, 2.5, 1.1)
    x = shape(x, -4.0, 2.5, punch=4.0)
    x = agc(to_bright(x, 0.13), -16, 3.0, 0.06)
    x = crack_first(to_loudness(x, -9.5), -2.5)
    x = hold_decay(x, 0.09, 0.105)
    return fade(hp(x, 95), 0.0002, 0.1)


# ---------------------------------------------------------------- Räume

def slap_ir(rt60, damp, dur, taps, span, tap_level):
    """Raumantwort ohne Direktschall: harte frühe Rückwürfe von Wänden und Boden, dichter Nachhall."""
    n = np.arange(t(dur)) / SR
    w = rng.standard_normal(len(n))
    low = lp(w, 400, 1)
    mid = lp(w, damp, 1) - low
    high = w - lp(w, damp, 1)

    def env(m):
        return 0.6 * np.exp(-6.9 * n / (rt60 * 0.4 * m)) + 0.4 * np.exp(-6.9 * n / (rt60 * m))

    ir = (low * env(1.1) + mid * env(1.0) + 0.55 * high * env(0.6)) * np.minimum(1, n / 0.012)
    ir /= np.sqrt((ir ** 2).sum())
    first = np.zeros(len(n))
    times = np.sort(rng.uniform(0.0, span, taps))
    times[0] = 0.0
    for k, at in enumerate(times):
        first[t(at)] += rng.choice([-1, 1]) * tap_level * (1 - 0.65 * at / span) * rng.uniform(0.7, 1.0)
    return ir + first


ROOM_RIFLE = [(0, -6), (0.06, -1), (0.15, -3), (0.3, -6), (0.5, -11), (0.8, -19), (1.1, -29), (1.4, -44)]
ROOM_PISTOL = [(0, -6), (0.05, -1), (0.15, -4), (0.3, -9), (0.5, -16), (0.75, -26), (1.0, -40)]


def tail_indoor(dry, natural, rt, dur, damp=7500, nat_db=0.0, slap_db=-2.0, curve=ROOM_RIFLE):
    """Wandschlag (gefalteter trockener Schuss) plus echter Ausklang aus der Schießhalle."""
    wet = signal.fftconvolve(np.asarray(dry), slap_ir(rt, damp, dur, 11, 0.034, 0.75))[: t(dur)]
    wet = dsp.tag(wet, dsp.sources_of(dry))
    parts = [(norm(wet, 0), slap_db)]
    if natural is not None:
        sid, k, at = natural
        x = fsc(sid, k)
        o = onset(x, at, 0.2, 0.18)
        rec = cut(x, o + 0.085, o + 0.085 + dur)
        rec = shelf(hp(rec, 90), 2800, 5.0, high=True)
        parts.append((fade(norm(rec, 0), 0.02, 0.2), nat_db))
    y = to_len(mix(*parts), dur)
    y = reshape(y, [(at * rt, db) for at, db in curve])
    y = knee(y, 2.0)
    return fade(hp(y, 70), 0.0004, 0.2)


def echoes(dry, times, dur):
    """Rückwürfe im Freien (Hauswand, Schuppen, Waldrand): jeder später, leiser, dumpfer."""
    parts = []
    for i, (at, db, cutoff) in enumerate(times):
        e = lp(dry, cutoff, 2)
        smear = rng.standard_normal(t(0.035)) * np.exp(-np.arange(t(0.035)) / SR / 0.009)
        smear[0] += 3.0
        e = dsp.tag(signal.fftconvolve(np.asarray(e), smear), dsp.sources_of(dry))
        parts.append((norm(e, 0), db, at + rng.uniform(-0.012, 0.012)))
    return to_len(mix(*parts), dur)


def tail_outdoor(dry, spec, dur, start=0.045, cutoff=9000, echo_db=0.0):
    """Echter Ausklang aus mittlerer Entfernung (Direktschall abgeschnitten) plus deutliche Echos."""
    folder, name, k, at = spec
    x = ch(folder, name, k)
    o = onset(x, at)
    rec = cut(x, o + start, o + start + dur)
    rec = fade(norm(lp(hp(rec, 60), cutoff, 2), 0), 0.012, 0.5)
    ec = echoes(dry, [(0.07, -7, 6500), (0.21, -9, 4800), (0.39, -12, 3600), (0.66, -15, 2600), (1.05, -20, 1900)], dur)
    y = to_len(mix((rec, 0), (ec, echo_db)), dur)
    y = agc(y, -16, 2.0, 0.2)
    return fade(knee(y, 1.0), 0.002, 0.55)


# ---------------------------------------------------------------- Zusammenbau

def build(add):
    ar_n = [gun("AR-15", "D_32P", 0, 0.70, 0.25), gun("AR-15", "D_32P", 1, 5.65, 0.25)]
    ak_n = [gun("AK-47", "C_28P", k, a, 0.25) for k, a in ((0, 0.61), (1, 3.26), (0, 6.02), (1, 9.16))]
    sks_n = [gun("SKS", "U_14P", 1, a, 0.25) for a in (3.58, 10.21)]
    bright = [gun("AR-15", "D_24P", 1, 0.55, 0.06), gun("AR-15", "D_24P", 1, 3.91, 0.06)]

    # eigenes Gewehr: (Anriss, Druckkörper, Nahmikrofon)
    recipe = [
        (src(AR_M, 0.08), src(AR_M, 0.5), ar_n[0]),
        (src(AK_S, 0.08), src(AR_M, 0.5), ar_n[1]),
        (src(AR_M, 0.08), src(AK_I1, 0.45), ak_n[0]),
        (bright[0], src(AR_M, 0.5), sks_n[0]),
        (src(AK_S, 0.08), src(AK_I3, 0.45), ar_n[0]),
        (src(AK_I2, 0.08), src(AR_M, 0.5), ak_n[1]),
    ]
    add("shot_rifle", [rifle_shot(c, b, n, k) for k, (c, b, n) in enumerate(recipe)], kbps=192)

    # eigene Pistole
    wal = [gun("Walther PPQ", "X_39P", 1, a, 0.3) for a in (1.41, 6.44, 10.66)]
    m1911 = [gun("1911", "A_42P", 1, a, 0.3) for a in (0.94, 5.00)]
    bersa = gun("Bersa", "F_47P", 1, 0.33, 0.3)
    recipe = [
        (src(P9_M, 0.07), src(P9_M, 0.4), wal[0]),
        (src(GLOCK, 0.07), src(P9_M, 0.4), wal[1]),
        (src(P9_M, 0.07), src(GLOCK, 0.4), m1911[0]),
        (src(GLOCK, 0.07), src(P9_M, 0.4), bersa),
        (src(POCKET, 0.05), src(P9_M, 0.4), wal[2]),
        (src(P9_M, 0.07), src(GLOCK, 0.4), m1911[1]),
    ]
    add("shot_pistol", [pistol_shot(c, b, n, k) for k, (c, b, n) in enumerate(recipe)], kbps=192)

    # Raum innen: die Fahne beginnt mit dem ersten Wandrückwurf
    dry_r = [norm(mix((src(AR_M, 0.09), 0), (ak_n[k][: t(0.09)], -4)), 0) for k in range(4)]
    dry_p = [norm(mix((src(P9_M, 0.06), 0), (wal[k][: t(0.06)], -4)), 0) for k in range(3)]
    add("tail_rifle_in", [tail_indoor(dry_r[0], AK_I1, 1.0, 1.3), tail_indoor(dry_r[1], AK_I2, 1.05, 1.35),
                          tail_indoor(dry_r[2], AK_I3, 0.95, 1.25), tail_indoor(dry_r[3], AK_I1, 0.9, 1.2, damp=6800)], kbps=160)
    add("tail_pistol_in", [tail_indoor(dry_p[0], AK_I2, 0.95, 0.95, damp=8500, nat_db=-7, slap_db=0, curve=ROOM_PISTOL),
                           tail_indoor(dry_p[1], AK_I3, 0.9, 0.9, damp=9000, nat_db=-7, slap_db=0, curve=ROOM_PISTOL),
                           tail_indoor(dry_p[2], AK_I1, 1.0, 1.0, damp=8000, nat_db=-8, slap_db=0, curve=ROOM_PISTOL)], kbps=160)

    # Raum außen
    add("tail_rifle_out", [tail_outdoor(dry_r[i % 4], spec, 2.2) for i, spec in enumerate(
        [("AR-15", "D_24P", 0, 0.55), ("AR-15", "D_24P", 1, 3.91), ("AK-47", "C_34P", 0, 9.11),
         ("SKS", "U_19P", 0, 2.61), ("AR-15", "D_24P", 0, 3.91)])], kbps=128)
    add("tail_pistol_out", [tail_outdoor(dry_p[i % 3], spec, 1.7, echo_db=-3) for i, spec in enumerate(
        [("Walther PPQ", "X_31P", 0, 1.08), ("1911", "A_34P", 1, 1.54), ("Bersa", "F_41P", 0, 0.43),
         ("Walther PPQ", "X_31P", 0, 5.24)])], kbps=128)

    # Gegner nah: AK, so hart wie der eigene Schuss, weniger Körperschall
    recipe = [
        (src(AK_S, 0.08), src(AK_I1, 0.45), ak_n[0]),
        (src(AK_I2, 0.08), src(AK_S, 0.35), ak_n[1]),
        (src(AK_S, 0.08), src(AK_I3, 0.45), ak_n[2]),
        (src(AK_O, 0.08), src(AK_I2, 0.45), ak_n[3]),
        (src(AK_I1, 0.08), src(AK_S, 0.35), ak_n[0]),
        (src(AK_I3, 0.08), src(AK_I1, 0.45), ak_n[2]),
    ]
    add("shot_enemy", [rifle_shot(c, b, n, k, thump_db=-16, high_db=4.5, dur=0.6, bright=0.13)
                       for k, (c, b, n) in enumerate(recipe)], kbps=192)

    # Gegner fern: Knall und Rückwürfe aus mittlerer Entfernung, Höhen von der Luft geschluckt, aber nicht weg
    far = []
    for i, (name, k, at) in enumerate([("C_31P", 0, 0.34), ("C_31P", 1, 4.40), ("C_34P", 0, 0.74),
                                       ("C_34P", 0, 5.17), ("C_34P", 1, 13.55)]):
        x = take(ch("AK-47", name, k), at, 0.9, pre=0.001)
        x = hold_decay(x, 0.2, 0.28)
        body = hold_decay(hp(src(AK_O, 0.5), 80), 0.03, 0.12)
        y = mix((x, 0), (body, -5), (echoes(norm(x[: t(0.08)], 0), [(0.16, -8, 3000), (0.41, -13, 2000)], 1.0), 0))
        y = shape(to_len(y, 1.1), 0.0, -1.0, d=(1.8, 2.4, 1.8), punch=2.0)
        y = lp(agc(y, -18, 3.0, 0.14), 7500, 2)
        far.append(fade(knee(hp(y, 65), 2.5), 0.0006, 0.35))
    add("shot_enemy_far", far, kbps=128)

    add("tail_enemy_out", [fade(lp(tail_outdoor(dry_r[i % 4], ("AK-47", "C_34P", i % 2, a), 2.1, 0.09), 4200, 2), 0.03, 0.6)
                           for i, a in enumerate((5.17, 13.55, 17.93, 21.53))], kbps=112)
    add("tail_enemy_in", [lp(tail_indoor(norm(ak_n[i][: t(0.09)], 0), spec, rt, 1.3, damp=4500), 4800, 2)
                          for i, (spec, rt) in enumerate(((AK_I1, 1.05), (AK_I2, 1.1), (AK_I3, 1.0)))], kbps=112)
