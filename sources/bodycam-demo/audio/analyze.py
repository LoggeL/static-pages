#!/usr/bin/env python3
"""Wertet die gerenderten Szenen aus (Pegel, Crest, Spektrum, Nachhall, Tinnitus) und zeichnet Übersichten.

Aufruf: python3 analyze.py <work-Verzeichnis>
"""
import os
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy import signal
from scipy.io import wavfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from measure import SR, band_levels, db  # noqa: E402


def load(path):
    sr, x = wavfile.read(path)
    return x.astype(np.float64) / 32767.0


def rms(x):
    return float(db(np.sqrt((x ** 2).mean() + 1e-18)))


def env(mono, win=0.01):
    h = int(win * SR)
    m = len(mono) // h
    return db(np.sqrt((mono[: m * h].reshape(m, h) ** 2).mean(axis=1) + 1e-18))


def shot_stats(x, at, until):
    """Ein einzelner Schuss ab Sekunde `at`: Spektrum, Crest, Abklingen bis `until`."""
    mono = x.mean(axis=1)
    a = int((at - 0.01) * SR)
    seg = mono[a: int(until * SR)]
    i = int(np.argmax(np.abs(seg) > 0.5 * np.abs(seg).max()))
    s = seg[i: i + int(0.17 * SR)]
    bands, med, roll = band_levels(s)
    half = seg[i: i + int(0.5 * SR)]
    r = env(seg[i:])
    top = r[:4].max()
    dec = {}
    for d in (10, 20, 28, 40):
        idx = np.where(r < top - d)[0]
        dec[d] = int(idx[0] * 10) if len(idx) else None
    return {
        "peak": round(float(db(np.abs(seg).max())), 1),
        "rms170": round(rms(s), 1),
        "crest500": round(float(db(np.abs(half).max())) - rms(half), 1),
        "bands": [round(float(b), 1) for b in bands],
        "median_hz": int(med),
        "roll95_hz": int(roll),
        "decay_ms": dec,
    }


def window(x, a, b):
    s = x[int(a * SR): int(b * SR)]
    return {"peak": round(float(db(np.abs(s).max() + 1e-9)), 1), "rms": round(rms(s.mean(axis=1)), 1)}


def picture(x, path, title):
    W, H = 1500, 420
    img = Image.new("RGB", (W, H), (0, 0, 0))
    d = ImageDraw.Draw(img)
    mono = x.mean(axis=1)
    m = len(mono) // W
    for ch, y0, col in ((0, 55, (90, 200, 120)), (1, 125, (90, 160, 220))):
        pk = np.abs(x[: m * W, ch]).reshape(W, m).max(axis=1)
        for i, v in enumerate(pk):
            h = int(v * 33)
            d.line([(i, y0 - h), (i, y0 + h)], fill=col)
    f, t, S = signal.spectrogram(mono, SR, nperseg=2048, noverlap=max(0, 2048 - m))
    S = 10 * np.log10(S + 1e-13)
    # logarithmische Frequenzachse 40 Hz .. 16 kHz
    freqs = np.geomspace(16000, 40, 250)
    rows = np.array([np.interp(freqs, f, S[:, i]) for i in range(S.shape[1])]).T
    rows = np.clip((rows + 120) / 90, 0, 1)
    img.paste(Image.fromarray((rows * 255).astype(np.uint8)).resize((W, 250)).convert("RGB"), (0, 165))
    for hz in (100, 1000, 4000, 10000):
        y = 165 + int(250 * np.log(16000 / hz) / np.log(16000 / 40))
        d.line([(0, y), (12, y)], fill=(255, 255, 0))
        d.text((15, y - 6), f"{hz}", fill=(255, 255, 0))
    dur = len(mono) / SR
    for s in range(int(dur) + 1):
        X = int(s / dur * W)
        d.line([(X, 158), (X, 165)], fill=(255, 80, 80))
        d.text((X + 2, 152), f"{s}", fill=(160, 160, 160))
    d.text((4, 2), title, fill=(255, 255, 0))
    img.save(path)


def main():
    work = sys.argv[1]
    sd = os.path.join(work, "scenes")
    scenes = {f[:-4]: load(os.path.join(sd, f)) for f in sorted(os.listdir(sd)) if f.endswith(".wav")}
    print("Szene            Spitze   RMS  >-0.32dBFS  Boden(5%)  Crest  L/R-Korr")
    for name, x in scenes.items():
        mono = x.mean(axis=1)
        r50 = env(mono, 0.05)
        corr = np.corrcoef(x[:, 0], x[:, 1])[0, 1]
        clip = (np.abs(x).max(axis=1) > 0.964).mean() * 100
        print(f"{name:15s} {db(np.abs(x).max()):6.1f} {rms(mono):6.1f}  {clip:8.2f}%  {np.percentile(r50, 5):8.1f}  {db(np.abs(mono).max()) - rms(mono):5.1f}  {corr:6.2f}")
        picture(x, os.path.join(work, f"sc_{name}.png"), f"{name}  {len(x) / SR:.1f}s  peak {db(np.abs(x).max()):.1f}  rms {rms(mono):.1f} dBFS")

    print("\nEinzelschuss (STYLE 8: Bänder [-9,-19,-24,-32,-39,-46,<-55], Median 170-290 Hz, Rolloff ~2,7 kHz, Crest 9-11,6, -10 dB 110-150 ms, -20 dB 220-500, -28 dB 400-750)")
    for name, at, until in (("shot_indoor", 1.0, 3.4), ("shot_indoor", 3.5, 5.9), ("shot_outdoor", 1.0, 3.4), ("shot_outdoor", 3.5, 5.9)):
        if name in scenes:
            print(f"  {name}@{at}: {shot_stats(scenes[name], at, until)}")

    if "burst_indoor" in scenes:
        x = scenes["burst_indoor"]
        print("\nFeuerstoß innen: ", window(x, 0.8, 1.8), " Ambiente davor:", window(x, 0.1, 0.75))
    if "reload" in scenes:
        x = scenes["reload"]
        print("\nNachladen, Spitzen (STYLE 7: magOut -18..-11, magIn -14..-11, magStow -4, magDrop -6, bolt -11,5)")
        for n, a, b in (("mag_out", 0.5, 1.35), ("mag_stow", 1.4, 2.4), ("mag_in", 2.5, 3.35), ("bolt_release", 3.4, 4.3), ("mag_drop", 4.4, 5.3), ("dry_fire", 5.4, 5.9), ("radio", 6.0, 6.9)):
            print(f"  {n:13s} {window(x, a, b)}")
    if "tinnitus" in scenes:
        x = scenes["tinnitus"]
        mono = x.mean(axis=1)
        sos = signal.butter(4, [4000, 4160], "bandpass", fs=SR, output="sos")
        t4 = signal.sosfilt(sos, mono)
        print("\nTinnitus: Pegel 4-4,16 kHz (dBFS) je Sekunde:", [int(rms(t4[int(s * SR): int((s + 0.5) * SR)])) for s in range(0, 16)])
        hf = signal.sosfilt(signal.butter(4, [1500, 3500], "bandpass", fs=SR, output="sos"), mono)
        print("          Schritte 1,5-3,5 kHz Spitze (Dumpfheit klingt ab):", [int(db(np.abs(hf[int((2.5 + 0.6 * k) * SR): int((3.0 + 0.6 * k) * SR)]).max())) for k in range(8)])
    if "steps_indoor" in scenes:
        x = scenes["steps_indoor"]
        print("\nSchritte innen: gehen", window(x, 0.5, 3.6), "schleichen", window(x, 3.8, 6.9), "rennen", window(x, 7.0, 9.4), "Landung", window(x, 9.5, 10))
    if "steps_surfaces" in scenes:
        x = scenes["steps_surfaces"]
        names = ["wood", "concrete", "tile", "metal", "glass", "dirt", "grass", "gravel", "fabric"]
        print("Schritte je Oberfläche (Spitze/RMS):", ", ".join(f"{n} {window(x, 0.4 + k * 1.5, 1.75 + k * 1.5)['peak']}/{window(x, 0.4 + k * 1.5, 1.75 + k * 1.5)['rms']}" for k, n in enumerate(names)))
    if "body" in scenes:
        x = scenes["body"]
        print("\nAtem/Herz (Spitze/RMS): ruhig", window(x, 1, 6), "belastet", window(x, 8, 13), "Panik", window(x, 15, 20), "Luft angehalten", window(x, 20.5, 22.4))
    if "distance" in scenes:
        x = scenes["distance"]
        print("\nGegnerschuss 5 / 20 / 60 m (Spitze/RMS):", ", ".join(f"{window(x, 1 + 2.8 * i, 2 + 2.8 * i)['peak']}/{window(x, 1 + 2.8 * i, 2 + 2.8 * i)['rms']}" for i in range(3)))
    if "burst_indoor" in scenes:
        from measure import measure
        r = measure(os.path.join(sd, "burst_indoor.wav"), verbose=False)
        print("burst_indoor nach measure.py:", {k: (round(v, 1) if isinstance(v, float) else v) for k, v in r.items()})
    if "firefight" in scenes:
        x = scenes["firefight"]
        print("\nFeuergefecht: Gegner 23 m", window(x, 1.4, 2.0), "eigener Stoß", window(x, 2.4, 3.1), "Gegner 63 m", window(x, 3.8, 4.5), "Stimme", window(x, 8.4, 9.1))


if __name__ == "__main__":
    main()
