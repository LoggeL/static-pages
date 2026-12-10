#!/usr/bin/env python3
"""Schneidet, schichtet und kodiert alle Spielklänge.

Aufruf: python3 build.py <raw-Verzeichnis> <work-Verzeichnis> [--only prefix]
Ergebnis: public/bodycam-demo/assets/audio/*.mp3 + sounds.json und CREDITS-audio.md, Prüfbericht in <work>/qa.json
"""
import json
import os
import shutil
import subprocess
import sys

import numpy as np
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import dsp  # noqa: E402
from dsp import SR, bp, burst, cut, env_exp, fade, fs, gun, hp, lp, mix, noise, norm, onset, peaking  # noqa: E402
from dsp import pitch, rms_norm, sat, shelf, shot, sweep, t, trim, yell  # noqa: E402
from sources import OGA  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
OUT = os.path.join(ROOT, "public", "bodycam-demo", "assets", "audio")
CREDITS = os.path.join(ROOT, "public", "bodycam-demo", "assets", "CREDITS-audio.md")

rng = np.random.default_rng(20261210)
SOUNDS = {}   # name -> {"clips": [...], "actors": [...], "loop": {...}, "kbps": int}
USED = {}     # name -> set der Quellen


def S(*ids):
    """Lädt freesound-Quellen (mit Herkunftsangabe)."""
    out = [fs(i) for i in ids]
    return out if len(out) > 1 else out[0]


G = gun
Y = yell


def add(name, clips, kbps=128, actors=None, level=-1.0, normalize=True):
    done = []
    for c in clips:
        c = dsp.dc(c)
        if normalize:
            c = norm(c, level)
        done.append(c)
    SOUNDS[name] = {"clips": done, "kbps": kbps}
    if actors:
        SOUNDS[name]["actors"] = actors
    USED[name] = set(dsp.sources_of(clips)) or {"synth"}


def seg(sid, a, b, fin=0.002, fout=0.02):
    return fade(cut(S(sid), a, b), fin, fout)


def tight(x, rel=-46, fin=0.0015, fout=0.03):
    return fade(trim(x, rel, 0.002, 0.03), fin, fout)


# =====================================================================  Waffen

def body_eq(x, low=5.0, high=-8.0, lpf=7500):
    """Dumpf-wuchtiger Bodycam-Charakter (STYLE 8: Energie unter 1 kHz, darüber steil abfallend)."""
    x = hp(x, 38)
    x = shelf(x, 170, low)
    x = shelf(x, 2300, high, high=True)
    return lp(x, lpf, 2)


def shot_eq(x, low=-0.5, presence=3.5):
    """Klangbild der Referenz (Median 170-290 Hz, Rolloff ~2,7 kHz) inklusive Präsenz-Anhebung der Engine."""
    x = hp(x, 42)
    x = shelf(x, 170, low)
    x = shelf(x, 4500, -2.0, high=True)
    return peaking(x, 1900, presence, 0.6)


def shots():
    ar = [("AR-15", "D_32P", 0.70), ("AR-15", "D_32P", 5.64)]
    ak = [("AK-47", "C_28P", a) for a in (0.61, 3.25, 6.02, 9.15)]
    sks = [("SKS", "U_14P", a) for a in (3.58, 6.75, 10.21, 13.29, 16.77)]
    sav = [("Savage 10 .300 Blackout", "T_27P", a) for a in (0.95, 4.96)]

    def take(spec, dur):
        folder, name, at = spec
        return norm(shot(G(folder, name), at, dur), 0)

    # eigene Waffe: Knall (AR) + Körper (AK/SKS/.300) + Druckstoß (synthetisch)
    clips = []
    for k, (c, b) in enumerate([(0, ak[0]), (1, ak[1]), (0, sks[0]), (1, sav[0]), (0, ak[2]), (1, sks[2])]):
        crack = take(ar[c], 0.09)
        body = take(b, 0.4)
        thump = sweep(0.22, 120 + 6 * k, 48, 0.055)
        air = burst(0.12, 0.022, rng, 60, 700)
        x = mix((fade(crack, 0.0002, 0.04), -3), (body, -2), (thump, -11), (air, -12))
        x = lp(sat(shot_eq(x), 3.5), 12500)
        x = env_exp(pad_to(x, 0.46), 0.05, 0.1)
        clips.append(fade(x, 0.0003, 0.08))
    add("shot_rifle", clips)

    # Mechanik: Verschlussschlag beim Schuss (aus echten Verschlussgeräuschen, gekürzt)
    parts = [(263513, 3.46), (263513, 2.88), (263513, 1.57), (589849, 4.69)]
    clips = []
    for sid, at in parts:
        x = hp(cut(S(sid), at, at + 0.085), 800)
        x2 = hp(cut(S(sid), at + 0.02, at + 0.07), 1500)
        clips.append(fade(env_exp(mix((x, 0), (x2, -7, 0.038)), 0.014, 0.022), 0.0005, 0.03))
    add("shot_rifle_mech", clips)

    pist = [("Walther PPQ", "X_39P", a) for a in (1.41, 6.44, 10.66)] + [("1911", "A_42P", a) for a in (0.94, 5.00)] + [("Bersa", "F_47P", 0.33)]
    clips = []
    for k, spec in enumerate(pist):
        crack = take(spec, 0.3)
        thump = sweep(0.14, 170 + 5 * k, 80, 0.032)
        x = mix((crack, 0), (thump, -11), (burst(0.08, 0.014, rng, 200, 2500), -10))
        x = lp(sat(shot_eq(x, -1.0, 3.0), 3.0), 12500)
        x = env_exp(pad_to(x, 0.34), 0.03, 0.065)
        clips.append(fade(x, 0.0003, 0.06))
    add("shot_pistol", clips)

    clips = []
    for sid, at in [(589849, 1.87), (589849, 6.05), (589849, 10.11)]:
        clips.append(fade(hp(cut(S(sid), at, at + 0.075), 900), 0.0005, 0.03))
    add("shot_pistol_mech", clips)

    # Hallfahnen außen: echte Aufnahmen, Direktschall weggeschnitten
    def tail_out(spec, dur=2.1, start=0.055, cutoff=3600):
        folder, name, at = spec
        x = G(folder, name)
        o = onset(x, at)
        y = cut(x, o + start, o + start + dur)
        y = body_eq(y, 2.0, -4.0, cutoff)
        return fade(y, 0.025, 0.6)

    add("tail_rifle_out", [tail_out(("AR-15", "D_24P", 0.55), 2.2), tail_out(("AR-15", "D_24P", 3.91), 2.2),
                           tail_out(("AK-47", "C_34P", 0.74)), tail_out(("AK-47", "C_34P", 9.11)),
                           tail_out(("SKS", "U_19P", 2.61))])
    add("tail_pistol_out", [tail_out(("Walther PPQ", "X_31P", 1.08), 1.7), tail_out(("1911", "A_34P", 1.54), 1.7),
                            tail_out(("Bersa", "F_41P", 0.43), 1.7), tail_out(("Walther PPQ", "X_31P", 5.24), 1.7)])

    # Hallfahnen innen: echter trockener Schuss in synthetischem Holzhaus-Raum
    def tail_in(spec, rt, damp, dur):
        dry = take(spec, 0.12)
        y = dsp.convolve(dry, dsp.room_ir(rt, rng, pre=0.006, damp=damp, early=18, span=0.04))
        y = body_eq(y[: t(dur)], 2.0, -4.0, 4800)
        return fade(y, 0.004, 0.3)

    add("tail_rifle_in", [tail_in(ak[0], 0.8, 3800, 1.0), tail_in(ar[0], 0.9, 3300, 1.1), tail_in(sks[1], 0.75, 4000, 0.95), tail_in(ak[3], 0.85, 3500, 1.05)])
    add("tail_pistol_in", [tail_in(pist[0], 0.7, 4200, 0.9), tail_in(pist[3], 0.75, 3900, 0.95), tail_in(pist[1], 0.65, 4400, 0.85)])

    # Gegner (AK): nah
    clips = []
    for spec in ak + [("AK-47", "C_27P", 0.27), ("AK-47", "C_29P", 1.06)]:
        x = take(spec, 0.092 if spec[1] in ("C_27P", "C_29P") else 0.5)
        x = fade(x, 0.0003, 0.012)
        x = mix((x, 0), (sweep(0.18, 130, 55, 0.045), -12))
        x = lp(sat(shot_eq(x, -0.5, 3.0), 2.6), 12000)
        x = env_exp(pad_to(x, 0.42), 0.04, 0.09)
        clips.append(fade(x, 0.0003, 0.08))
    add("shot_enemy", clips)

    clips = []
    for spec in [("AK-47", "C_31P", 0.34), ("AK-47", "C_31P", 4.40), ("AK-47", "C_34P", 0.74), ("AK-47", "C_34P", 5.17), ("AK-47", "C_34P", 13.55)]:
        folder, name, at = spec
        x = G(folder, name)
        o = onset(x, at)
        dur = 0.9
        y = cut(x, max(0, o - 0.002), o + dur)
        y = lp(hp(sat(y, 1.8), 70), 2100, 2)
        y = pad_to(y, 0.9)
        clips.append(fade(y, 0.001, 0.25))
    add("shot_enemy_far", clips)

    add("tail_enemy_out", [fade(lp(tail_out(("AK-47", "C_34P", a), 1.9, 0.09), 2400), 0.03, 0.6) for a in (5.17, 13.55, 17.93, 21.53)])
    add("tail_enemy_in", [lp(tail_in(spec, rt, 2600, 1.2), 3200) for spec, rt in ((ak[1], 1.0), (ak[2], 1.1), (ak[0], 0.95))])


def pad_to(x, dur):
    return dsp.pad(x, t(dur))


# =====================================================================  Mechanik

def mechanics():
    def m(sid, a, b, hpf=120, drive=1.4, fout=0.03):
        x = hp(cut(S(sid), a, b), hpf)
        return fade(trim(sat(x, drive), -34, 0.003, 0.03), 0.0015, fout)

    add("mag_out", [m(725397, 0.20, 0.66), m(815879, 0.03, 0.36), m(693124, 0.01, 0.36)])
    add("mag_in", [m(725397, 2.15, 2.78), m(815879, 1.34, 1.60), m(693124, 0.70, 1.02), m(254497, 3.54, 3.96)])
    add("bolt_release", [env_exp(x, 0.045, 0.05) for x in (m(725397, 4.90, 5.14), m(263513, 1.55, 1.75), m(263513, 2.85, 3.06))])
    add("charging", [m(171632, 0.17, 0.62), m(348157, 3.68, 4.10), m(855598, 0.01, 0.63, 150, 1.8)])
    add("slide_back", [m(589849, 0.10, 0.47, 200), m(589849, 3.35, 3.68, 200), m(442560, 0.91, 1.17, 200)])
    add("slide_release", [m(589849, 1.84, 2.06, 200), m(589849, 4.65, 4.90, 200), m(442560, 1.22, 1.46, 200)])
    add("dry_fire", [m(725402, 0.0, 0.16, 250, 1.2), m(674568, 0.02, 0.14, 250, 1.2), fade(pitch(cut(S(725402), 0.0, 0.16), 0.9), 0.001, 0.03)])
    add("fire_mode", [m(263513, 1.04, 1.13, 400, 1.2), m(263513, 4.26, 4.36, 400, 1.2), fade(pitch(S(502506), 0.82), 0.001, 0.02)])
    add("light_click", [tight(S(502506)), tight(cut(S(187335), 0.05, 0.16)), tight(cut(S(770346), 0.17, 0.28))])

    cl = S(118259)
    swish = [fade(cut(cl, a, b), 0.04, 0.08) for a, b in ((5.00, 5.35), (6.30, 6.72), (14.62, 15.05), (18.58, 19.00))]
    wo = S(349863)
    woosh = [fade(cut(wo, a, b), 0.03, 0.1) for a, b in ((2.19, 2.66), (4.04, 4.52), (6.24, 6.76), (8.20, 8.74), (15.34, 15.72))]
    grab = S(237047)
    grabs = [fade(cut(grab, a, b), 0.01, 0.06) for a, b in ((0.48, 0.92), (3.71, 4.15), (9.89, 10.22))]
    add("cloth", [norm(x, -1) for x in swish + woosh], kbps=96)

    clips_g = S(405043)
    back = S(788366)
    bp2 = S(777866)
    carab = S(457460)
    gear = []
    for k, (a, b, c, d) in enumerate([(1.75, 2.10, 0.75, 1.15), (3.98, 4.40, 3.02, 3.42), (5.90, 6.30, 6.00, 6.45), (10.12, 10.52, 8.03, 8.40), (13.66, 14.05, 4.65, 5.05), (14.67, 15.10, 9.09, 9.45)]):
        x = mix((norm(cut(clips_g, a, b), 0), -3), (norm(cut(back, c, d), 0), -7))
        if k % 3 == 0:
            x = mix((x, 0), (norm(cut(carab, 0.50, 0.58), 0), -16, 0.07))
        if k % 3 == 1:
            x = mix((x, 0), (norm(cut(bp2, 0.1, 0.45), 0), -10, 0.03))
        gear.append(fade(x, 0.015, 0.07))
    add("gear", gear, kbps=96)

    add("ads_in", [fade(mix((norm(swish[i], 0), 0), (norm(cut(carab, 0.69, 0.76), 0), -22, 0.12))[: t(0.26)], 0.02, 0.1) for i in (0, 2, 3)], kbps=96)
    add("ads_out", [fade(pitch(swish[i], 0.9)[: t(0.24)], 0.02, 0.09) for i in (1, 2, 0)], kbps=96)
    add("weapon_raise", [fade(mix((norm(woosh[i], 0), 0), (norm(cut(clips_g, a, a + 0.3), 0), -9, 0.08)), 0.01, 0.09) for i, a in ((0, 1.75), (2, 3.98), (4, 10.12))], kbps=96)
    pf = S(725400)
    add("weapon_switch", [fade(mix((norm(cut(pf, 1.40, 1.97), 0), 0), (norm(woosh[1], 0), -8)), 0.005, 0.1),
                          fade(mix((norm(cut(pf, 2.12, 2.40), 0), -2), (norm(woosh[3], 0), -4), (norm(cut(carab, 0.50, 0.58), 0), -14, 0.3)), 0.005, 0.1),
                          fade(mix((norm(grabs[1], 0), 0), (norm(cut(pf, 4.99, 5.34), 0), -5, 0.2)), 0.005, 0.08)])

    # Magazin in die Tasche: Stoff, dumpfes Einsetzen, Riemen
    stow = []
    for k, (g_i, w_i) in enumerate([(0, 0), (1, 2), (2, 3)]):
        thud = lp(norm(cut(S(171620), 0.02, 0.28), 0), 1100 + 200 * k)
        x = mix((norm(grabs[g_i], 0), -3), (thud, -2, 0.12 + 0.02 * k), (norm(woosh[w_i], 0), -10), (norm(cut(clips_g, 5.9, 6.2), 0), -14, 0.16))
        stow.append(fade(x, 0.01, 0.1))
    add("mag_stow", stow)

    # Magazin schlägt auf: echte Aufschläge (Magazin, Tasche) plus Holzboden-Körper
    drops = []
    sources = [(736382, 0.17, 0.55), (171620, 0.02, 0.52), (123010, 17.14, 17.50), (123010, 8.78, 9.12)]
    for k, (sid, a, b) in enumerate(sources):
        x = norm(cut(S(sid), a, b), 0)
        wood = sweep(0.12, 190 - 15 * k, 95, 0.028)
        clack = hp(norm(cut(S(460853), 4.93, 5.2), 0), 700)
        y = mix((x, 0), (wood, -8), (clack, -17, 0.0), (pitch(x, 1.2), -13, 0.13 + 0.03 * k))
        drops.append(fade(y, 0.001, 0.08))
    add("mag_drop", drops)


# =====================================================================  Hülsen, Einschläge

def casings():
    brass = S(210102)
    hard = [fade(cut(brass, a - 0.004, a + 0.75), 0.001, 0.2) for a in (0.07, 2.33, 5.45, 7.62)]
    sh = S(205126)
    hard += [fade(cut(sh, onset(sh, a, 0.1) - 0.003, onset(sh, a, 0.1) + 0.62), 0.001, 0.2) for a in (0.47, 5.18)]
    add("casing_hard", [hp(x, 350) for x in hard])

    var = S(318964)
    wood = []
    for k, a in enumerate((2.64, 4.67, 8.31, 11.19, 15.0)):
        o = onset(var, a, 0.2)
        x = lp(cut(var, o - 0.003, o + 0.55), 7000)
        knock = lp(burst(0.09, 0.016, rng, 150, 900), 900)
        wood.append(fade(mix((norm(x, 0), 0), (knock, -9), (knock, -16, 0.11 + 0.012 * k)), 0.001, 0.15))
    add("casing_wood", wood)

    metal = S(460859)
    add("casing_metal", [fade(shelf(cut(metal, onset(metal, a, 0.15) - 0.003, onset(metal, a, 0.15) + 0.9), 4000, 3, True), 0.001, 0.25) for a in (0.27, 3.35, 6.11)])

    soft = []
    for k, a in enumerate((0.07, 4.09, 7.62, 9.94)):
        x = lp(cut(brass, a - 0.003, a + 0.09), 1700 - 150 * k, 4)
        thud = lp(burst(0.12, 0.022, rng, 60, 600), 600)
        soft.append(fade(mix((norm(x, 0), -6), (thud, 0), (norm(x, 0), -16, 0.1)), 0.001, 0.05))
    add("casing_soft", soft)


def snap(k, bright=1.0):
    """Geschossaufschlag: sehr kurzer, harter Anriss (synthetisch)."""
    return burst(0.03, 0.0022 + 0.0003 * k, rng, 900, 15000 * bright, 0.00008)


def hit(x, a, dur, pre=0.002):
    o = onset(x, a, 0.12, 0.2)
    return norm(cut(x, max(0, o - pre), o + dur), 0)


def impacts():
    def finish(x, drive=2.0, fout=0.1):
        return fade(sat(hp(x, 55), drive), 0.0002, fout)

    plank = S(857862)
    w2 = S(325274)
    w3 = S(569723)
    srcs = [hit(plank, 0.76, 0.35), hit(plank, 3.86, 0.35), hit(w2, 0.51, 0.3), hit(plank, 11.52, 0.35), hit(w2, 1.62, 0.3)]
    add("impact_wood", [env_exp(finish(mix((x, 0), (snap(k), -5), (hp(norm(w3, 0), 1200), -12, 0.006), (sweep(0.08, 260, 120, 0.018), -8))), 0.07, 0.07) for k, x in enumerate(srcs)])

    mallet = S(354111)
    deb = S(554148)
    rub = S(569510)
    c1 = S(544396)
    mh = [hit(mallet, a, 0.22) for a in (2.81, 4.13, 5.67, 7.29, 8.71)]
    debris = [norm(cut(deb, a, a + 0.45), 0) * np.linspace(1, 0, t(0.45)) ** 1.5 for a in (0.12, 1.20, 4.10, 4.55, 5.20)]
    add("impact_concrete", [finish(mix((snap(k), 0), (mh[k], -3), (norm(c1, 0), -10 - k), (debris[k], -9, 0.025), (norm(rub, 0), -11, 0.004)), 2.2, 0.15) for k in range(5)])
    add("impact_plaster", [finish(mix((snap(k, 0.55), -4), (lp(mh[(k + 2) % 5], 2800), -2), (lp(burst(0.35, 0.07, rng, 300, 5000, 0.004), 4200), -8), (debris[(k + 3) % 5], -7, 0.03)), 1.6, 0.15) for k in range(4)])

    tiles = S(554367)
    add("impact_tile", [finish(mix((hit(tiles, a, 0.5), 0), (snap(k), -4)), 1.8, 0.18) for k, a in enumerate((0.01, 1.60, 3.01, 4.55, 6.29))])

    steel = S(182263)
    ric = S(148840)
    ric2 = S(30932)
    ms = [hit(steel, a, 0.55) for a in (0.10, 2.46, 4.46, 7.29, 10.56)]
    clips = [finish(mix((snap(k), -2), (x, 0)), 1.7, 0.25) for k, x in enumerate(ms)]
    clips[1] = finish(mix((snap(1), -2), (ms[1], -2), (hit(ric, 0.43, 0.38), -8, 0.01)), 1.7, 0.2)
    clips[3] = finish(mix((snap(3), -2), (ms[3], -3), (hit(ric2, 0.02, 0.5), -9, 0.005)), 1.7, 0.2)
    add("impact_metal", clips)

    shards = S(778608)
    sh2 = S(221536)
    gl = S(221528)
    add("impact_glass", [finish(mix((snap(k), -3), (norm(cut(gl, 0.34, 0.34 + 0.16 + 0.03 * k), 0) * np.linspace(1, 0, t(0.16 + 0.03 * k)) ** 1.4, -2),
                                    (norm(cut(sh2, 0.8 + 0.25 * k, 1.15 + 0.25 * k), 0), -11, 0.03), (norm(cut(shards, 0.02, 0.3), 0), -9)), 1.4, 0.12) for k in range(4)])

    gnd = S(789388)
    r1 = S(319229)
    r2 = S(319222)
    dirt_src = [hit(gnd, 0.30, 0.45), hit(r1, 0.34, 0.35), hit(r2, 0.28, 0.4), hit(r2, 0.84, 0.4)]
    add("impact_dirt", [finish(mix((x, -1), (sweep(0.12, 150, 60, 0.03), -3), (lp(burst(0.2, 0.04, rng, 80, 1800), 1800), -7), (snap(k, 0.4), -9)), 1.8) for k, x in enumerate(dirt_src)])
    add("impact_grass", [finish(mix((lp(x, 2600), -3), (sweep(0.1, 140, 60, 0.025), -4), (bp(burst(0.2, 0.045, rng, 20, 20000, 0.006), 1500, 6500), -12)), 1.5) for x in dirt_src])
    add("impact_gravel", [finish(mix((snap(k, 0.6), -6), (debris[k], 0), (dirt_src[k % 4], -5), (sweep(0.1, 150, 70, 0.025), -7)), 1.7, 0.15) for k in range(4)])

    face = S(460509)
    punches = [hit(face, a, 0.3) for a in (0.39, 1.69, 2.98)]
    add("impact_fabric", [finish(mix((lp(x, 1500), 0), (lp(burst(0.12, 0.02, rng, 200, 3000), 2500), -8), (snap(k, 0.3), -14)), 1.5) for k, x in enumerate(punches)])
    vis = S(423301)
    wet = [norm(cut(vis, a, a + 0.14), 0) for a in (0.17, 0.51, 0.90, 1.22, 1.60)]
    add("impact_flesh", [finish(mix((lp(punches[k % 3], 2200), -1), (lp(fade(wet[k], 0.012, 0.05), 2600, 4), -7, 0.004), (sweep(0.13, 120, 55, 0.035), -3), (snap(k, 0.25), -13)), 1.9) for k in range(5)])


def crack():
    """Überschallknall eines nahen Fehlschusses: N-Welle + Zischen, mit echtem Vorbeiflug unterlegt."""
    fly = S(855248)
    app = S(789388)
    clips = []
    for k in range(6):
        n = t(0.00045 + 0.00005 * k)
        nwave = np.concatenate([np.linspace(1, -1, n), np.zeros(8)])
        slap = bp(noise(0.05, rng), 1200, 11000) * np.exp(-np.arange(t(0.05)) / SR / 0.006)
        whiz_n = np.arange(t(0.2)) / SR
        whiz = bp(noise(0.2, rng), 1800 - 150 * k, 5600) * np.exp(-((whiz_n - 0.02) / 0.04) ** 2)
        parts = [(nwave, 0), (norm(slap, 0), -4, 0.0004), (norm(whiz, 0), -13, 0.004)]
        if k % 2 == 0:
            parts.append((norm(cut(fly, 0.0, 0.08), 0), -8, 0.006))
        else:
            parts.append((fade(norm(cut(app, 0.04, 0.27), 0), 0.12, 0.02), -14, 0.01))
        x = mix(*parts)
        clips.append(fade(sat(x, 1.6), 0.0001, 0.05))
    add("crack", clips)


# =====================================================================  Schritte

STEP_SRC = {
    # Oberfläche: [(Quelle, [Zeitbereiche] oder None, Länge s)]
    "wood": [(798870, None, 0.36), (798871, None, 0.40), (735343, [(11, 23)], 0.36), (614291, None, 0.36)],
    "concrete": [(465299, None, 0.34), (459964, None, 0.34)],
    "gravel": [(556002, [(0.3, 11.0), (43, 53)], 0.36), (530589, None, 0.42)],
    "grass": [(556042, [(0, 14), (25, 36)], 0.36)],
    "tile": [(555868, [(0, 12), (25, 33)], 0.32)],
    "metal": [(749711, None, 0.46)],
    "glass": [(511784, None, 0.42), (369071, None, 0.42)],
    "dirt": [(452633, None, 0.38), (832849, [(0, 8)], 0.36)],
    "fabric": [(150444, [(0, 14)], 0.34), (148466, None, 0.34)],
    "wood_run": [(273409, None, 0.30)],
    "concrete_run": [(418545, None, 0.28), (272302, None, 0.28)],
}


def pick_steps(x, ranges, length, count):
    ons = dsp.onsets(hp(x, 60), -22, 0.28)
    cand = []
    for i, o in enumerate(ons):
        if ranges and not any(a <= o <= b for a, b in ranges):
            continue
        a = max(0, o - 0.012)
        nxt = ons[i + 1] if i + 1 < len(ons) else len(x) / SR
        b = min(a + length, nxt - 0.015)
        if b - a < min(0.2, length):
            continue
        s = hp(cut(x, a, b), 45)
        lead = int(np.argmax(np.abs(s) > 0.22 * dsp.peak(s)))
        a = a + max(0, lead - t(0.008)) / SR
        s = hp(cut(x, a, b), 45)
        if len(s) < t(0.18):
            continue
        early = np.sqrt((s[: t(0.1)] ** 2).mean()) + 1e-9
        late = np.sqrt((s[t(0.18):] ** 2).mean()) if len(s) > t(0.22) else 0.0
        r = 10 * np.log10((s[: t(0.18)] ** 2).mean() + 1e-12)
        cand.append((o, a, b, r, dsp.centroid(s), late / early))
    if not cand:
        return []
    r = np.array([c[3] for c in cand])
    c = np.array([c[4] for c in cand])
    # typische, kräftige Tritte: Pegel nahe dem 65. Perzentil, Klangfarbe nahe dem Median
    sustain = np.array([k[5] for k in cand])
    score = np.abs(r - np.percentile(r, 65)) / 4 + np.abs(np.log(c / np.median(c))) * 2 + 4 * np.maximum(0, sustain - 0.45)
    chosen = []
    for i in np.argsort(score):
        o = cand[i][0]
        if all(abs(o - cand[j][0]) > 0.5 for j in chosen):
            chosen.append(i)
        if len(chosen) == count:
            break
    out = []
    for i in chosen:
        _, a, b, *_ = cand[i]
        s = hp(cut(x, a, b), 55)
        out.append(fade(env_exp(s, length * 0.45, length * 0.2), 0.004, 0.06))
    return out


def steps():
    for surface, spec in STEP_SRC.items():
        total = 8 if not surface.endswith("_run") else 6
        per = int(np.ceil(total / len(spec)))
        clips = []
        for sid, ranges, length in spec:
            clips += pick_steps(S(sid), ranges, length, per)
        # Quellen auf gleiche Lautheit, sonst springt der Pegel zwischen den Varianten
        clips = [rms_norm(c, -22) for c in clips[:total]]
        clips = [np.tanh(c * 1.1) / 1.1 for c in clips]
        top = max(dsp.peak(c) for c in clips)
        clips = [c * (10 ** (-1 / 20) / top) for c in clips]
        add(f"step_{surface}", clips, kbps=96, normalize=False)


def handling():
    clips = []
    for k in range(4):
        x = lp(burst(0.24, 0.05, rng, 30, 400, 0.01), 150, 3)
        x = mix((norm(x, 0), 0), (sweep(0.18, 70 - 5 * k, 40, 0.045, 0.012), -8))
        clips.append(fade(x, 0.008, 0.06))
    add("handling", clips, kbps=96)


# =====================================================================  Türen, Glas, Körper

def doors():
    d1 = S(453978)
    d2 = S(637494)
    d3 = S(244425)
    creak = S(346267)
    c4 = S(502507)
    add("door_open", [fade(norm(cut(d3, 0.44, 1.05), 0), 0.002, 0.15),
                      fade(mix((norm(cut(d1, 15.97, 16.55), 0), 0), (norm(cut(d3, 0.5, 1.0), 0), -9, 0.1)), 0.002, 0.15),
                      fade(trim(mix((norm(cut(d1, 21.74, 22.55), 0), 0), (norm(cut(c4, 0.0, 0.7), 0), -14, 0.15)), -24), 0.002, 0.2)])
    add("door_creak", [fade(cut(creak, 1.9, 3.6), 0.12, 0.4), fade(cut(creak, 11.0, 12.9), 0.08, 0.4),
                       fade(cut(creak, 19.2, 20.9), 0.1, 0.5), fade(cut(creak, 31.8, 33.4), 0.1, 0.4),
                       fade(cut(c4, 3.0, 3.8), 0.02, 0.2)])
    s1 = norm(S(444409), 0)
    slam = [cut(d1, 4.30, 5.30), cut(d1, 7.07, 8.30), cut(d1, 9.68, 10.55), cut(d2, 12.02, 12.75)]
    add("door_slam", [fade(sat(mix((norm(x, 0), 0), (cut_trim(s1), -6), (sweep(0.2, 140, 55, 0.05), -7)), 2.0), 0.001, 0.2) for x in slam])

    plank = S(857862)
    k1 = S(160213)
    k2 = S(441665)
    kicks = []
    for k, (a, extra) in enumerate([(k1, 11.52), (k2, 3.86), (k1, 14.71)]):
        x = mix((cut_trim(a), 0), (hit(plank, extra, 0.45), -7, 0.012), (sweep(0.25, 150, 45, 0.06), -3), (burst(0.06, 0.008, rng, 100, 3000), -6),
                (norm(slam[k], 0), -8, 0.19), (norm(cut(c4, 1.95, 2.55), 0), -16, 0.3))
        kicks.append(fade(env_exp(sat(x, 2.2), 0.09, 0.17), 0.0005, 0.25))
    add("door_kick", kicks)

    knock = S(402441)
    ons = [o for o in dsp.onsets(knock, -20, 0.2) if 2.8 < o < 12]
    hits = [fade(sat(cut(knock, o - 0.004, o + 0.19), 1.4), 0.001, 0.06) for o in ons[1::5][:5]]
    add("door_hit", hits)

    gl = S(221528)
    gw = S(452667)
    g3 = S(861044)
    sh = S(778608)
    sh2 = S(221536)
    add("glass_break", [fade(mix((norm(cut(gl, 0.33, 1.7), 0), 0), (norm(cut(sh2, 0.3, 1.6), 0), -12, 0.12)), 0.0005, 0.3),
                        fade(norm(cut(gw, 0.28, 1.8), 0), 0.001, 0.3),
                        fade(mix((norm(cut(g3, 0.02, 0.5), 0), -2), (norm(cut(sh, 0.0, 1.5), 0), 0, 0.02), (sweep(0.1, 200, 90, 0.025), -10)), 0.001, 0.3)])

    a = S(417994)
    b = S(346694)
    c = S(181177)
    d = S(128103)
    e = S(504626)
    gear = S(788366)
    falls = []
    for k, (main, thud_at) in enumerate([(cut(a, 0.24, 1.1), 0.48), (cut(b, 0.46, 1.35), 9.99), (cut(c, 1.12, 2.35), 18.82), (cut(e, 0.35, 1.3), 38.19)]):
        x = mix((norm(main, 0), 0), (norm(cut(d, thud_at - 0.01, thud_at + 0.4), 0), -4, 0.03), (norm(cut(gear, 0.75 + k, 1.45 + k), 0), -13, 0.02),
                (sweep(0.2, 110, 45, 0.05), -8, 0.03))
        falls.append(fade(x, 0.003, 0.2))
    add("body_fall", falls)


def cut_trim(x):
    return trim(x, -36, 0.001, 0.05)


# =====================================================================  Atem, Herz

def breaths():
    def take(sid, ranges, hpf=110):
        x = S(sid)
        return [fade(hp(cut(x, max(0, a - 0.03), b + 0.05), hpf, 2), 0.05, 0.09) for a, b in ranges]

    def level(clips):
        # alle Phasen eines Zustands auf gleiche Lautheit
        out = [rms_norm(c, -20) for c in clips]
        top = max(dsp.peak(c) for c in out)
        g = min(1.0, 10 ** (-1 / 20) / top)
        return [c * g for c in out]

    def entry(sid, ranges, hpf=110):
        return (sid, ranges, hpf)

    # Phasen aus den Aufnahmen (breath_seg: Beginn/Ende je Atemzug)
    for name, ins, outs in [
        ("calm",
         [entry(336531, [(0.09, 0.94), (3.47, 4.46), (6.67, 7.74), (10.79, 11.70)], 150), entry(271045, [(2.94, 3.74), (8.56, 9.26)], 150)],
         [entry(336531, [(1.10, 1.76), (4.55, 5.63), (7.97, 8.94), (11.84, 12.73)], 150), entry(271045, [(4.05, 4.57), (9.57, 10.07)], 150)]),
        ("heavy",
         [entry(554907, [(0.07, 0.47), (1.09, 1.45), (2.07, 2.53), (3.10, 3.54)]), entry(319103, [(0.75, 1.20), (3.39, 3.86), (6.02, 6.51)], 200)],
         [entry(554907, [(0.56, 0.96), (1.55, 2.02), (2.60, 2.99), (3.64, 4.01)]), entry(319103, [(1.41, 2.02), (4.02, 4.61), (6.68, 7.28)], 200)]),
        ("panic",
         [entry(554906, [(1.07, 1.87), (3.46, 4.42), (5.86, 6.64)]), entry(554307, [(0.41, 0.69), (2.00, 2.55), (3.29, 3.78), (8.88, 9.11), (9.46, 9.70)])],
         [entry(554906, [(0.06, 0.87), (2.18, 3.14), (4.65, 5.55)]), entry(554307, [(0.07, 0.34), (1.61, 1.96), (2.79, 3.16), (8.30, 8.79), (9.17, 9.38)])]),
    ]:
        for part, spec in (("in", ins), ("out", outs)):
            got = []
            for sid, ranges, hpf in spec:
                got += take(sid, ranges, hpf)
            add(f"breath_{name}_{part}", level(got), kbps=96, normalize=False)

    add("gasp", [tight(hp(S(i), 100), -40, 0.01, 0.08) for i in (344407, 344415, 344416, 344417, 509880)], kbps=96)

    ecg = S(860298)
    beats = []
    for a in (0.02, 0.70, 1.50, 2.23, 2.96):
        x = lp(cut(ecg, a, a + 0.46), 400)
        x = norm(x, 0)
        # leichte Verzerrung, damit der Schlag auch auf kleinen Lautsprechern trägt
        y = mix((x, 0), (lp(hp(np.tanh(x * 5), 90), 320), -8))
        beats.append(fade(y, 0.008, 0.08))
    add("heartbeat", beats, kbps=96)


# =====================================================================  Stimmen

def voices():
    radio = 843758
    h = []  # (signal, actor)

    def shout(x, lpf=7000, drive=2.2, hpf=130):
        x = hp(norm(trim(x, -34, 0.008, 0.05), 0), hpf)
        x = peaking(x, 1800, 3, 0.8)
        x = lp(sat(x, drive), lpf)
        return fade(x, 0.005, 0.07)

    def level(items):
        clips = [rms_norm(c, -15) for c, _ in items]
        clips = [np.tanh(c * 1.05) / 1.05 for c in clips]
        top = max(dsp.peak(c) for c in clips)
        g = 10 ** (-1 / 20) / top
        return [c * min(g, 1.2) for c in clips], [a for _, a in items]

    def voice(name, items):
        clips, actors = level(items)
        add(name, clips, kbps=96, actors=actors, normalize=False)

    def Rl(a, b):
        return (shout(cut(S(radio), a, b), 6500, 1.6, 160), 0)

    def Hl(file, actor, **kw):
        return (shout(Y(file), **kw), actor)

    voice("vo_alert", [Rl(17.35, 18.62), Rl(4.35, 5.2), Hl("1yell4", 1), Hl("1yell12", 1), Hl("3yell14", 3),
                       (shout(S(57204)), 4), Hl("yell12", 4)])
    voice("vo_contact", [Rl(23.8, 25.2), Rl(21.4, 23.1), (shout(cut(S(520342), 0.0, 1.45)), 5), Hl("1yell11", 1), Hl("2yell11", 2),
                         Hl("3yell12", 3), Hl("yell7", 4)])
    voice("vo_combat", [Hl("1yell1", 1), Hl("1yell3", 1), Hl("1yell5", 1), Hl("1yell8", 1), Hl("1yell13", 1),
                        Hl("2yell1", 2), Hl("2yell2", 2), Hl("2yell7", 2), Hl("2yell9", 2),
                        Hl("3yell3", 3), Hl("3yell4", 3), Hl("3yell5", 3), Hl("3yell7", 3),
                        Hl("yell7", 4), Hl("yell13", 4), (shout(cut(S(855894), 0.0, 0.78)), 5)])
    voice("vo_reload", [(shout(S(822697)), 6), (shout(S(844417)), 7)])
    voice("vo_search", [Rl(6.4, 7.4), Rl(4.35, 5.2), Rl(33.35, 36.2), Rl(49.2, 50.2), Rl(46.65, 48.55), Rl(43.45, 46.1)])

    pg = S(610998)
    pg2 = S(524558)
    pg3 = S(567989)
    pg4 = S(166944)
    voice("vo_pain", [(shout(cut(pg, a, a + 0.75), drive=1.5, hpf=90), 1) for a in (1.11, 12.68, 19.27)]
          + [(shout(cut(pg2, a, b), drive=1.5, hpf=90), 2) for a, b in ((9.30, 9.50), (19.37, 19.63), (29.57, 29.72), (33.0, 33.12))]
          + [(shout(cut(pg3, a, b), drive=1.3, hpf=90), 3) for a, b in ((0.24, 0.53), (2.84, 3.36), (8.18, 8.67), (14 - 0.04, 14.37))]
          + [Hl(f"3grunt{i}", 4, drive=1.5) for i in (1, 2, 3, 5)]
          + [(shout(cut(pg4, a, b), drive=1.3, hpf=90), 5) for a, b in ((0.97, 1.54), (2.73, 3.32))])
    sc = S(556976)
    mil = S(166943)
    voice("vo_death", [(shout(cut(sc, 7.93, 8.40), drive=1.6, hpf=90), 1), (shout(cut(sc, 9.51, 10.02), drive=1.6, hpf=90), 1),
                       (shout(cut(sc, 0.62, 2.1), drive=1.5, hpf=90), 1), (shout(cut(mil, 3.79, 4.40), drive=1.4, hpf=90), 2),
                       (shout(cut(mil, 4.96, 6.0), drive=1.4, hpf=90), 2), (shout(S(221544), drive=1.4, hpf=90), 3),
                       (shout(S(554443), drive=1.4, hpf=90), 3), Hl("3yell1", 4, drive=1.4), Hl("3yell2", 4, drive=1.4),
                       Hl("2yell4", 5, drive=1.4), Hl("yell2", 6, drive=1.4)])

    own = S(218895)

    def self_voice(x):
        # eigene Stimme: näher, dumpfer (Körperschall am Mikrofon)
        x = hp(norm(trim(x, -34, 0.006, 0.05), 0), 80)
        return fade(lp(shelf(sat(x, 1.4), 250, 3), 5200), 0.006, 0.08)

    add("player_pain", [self_voice(cut(own, a, b)) for a, b in ((0.0, 0.5), (1.23, 1.75), (2.65, 2.96), (5.79, 6.15), (8.34, 8.70), (9.76, 10.11))], kbps=96)
    sigh = S(336531)
    add("player_death", [self_voice(mix((norm(cut(own, a, b), 0), 0), (norm(hp(cut(sigh, 7.97, 8.94), 150), 0), -11, (b - a) + 0.12)))
                         for a, b in ((12.51, 12.80), (4.19, 4.57))], kbps=96)


# =====================================================================  Funk, Störung

def radio_fx():
    clips = []
    for k in range(3):
        dur = 0.38 + 0.03 * k
        n = np.arange(t(dur)) / SR
        am = np.repeat(rng.uniform(0.45, 1.0, int(len(n) / 240) + 1), 240)[: len(n)]
        hiss = bp(noise(dur, rng), 450, 3200, 3)
        env = np.where((n > 0.018) & (n < dur - 0.1), 0.5 * am, 0.0) + np.where((n >= dur - 0.1) & (n < dur - 0.032), 1.0, 0.0)
        x = hiss * lp(env, 400, 1)
        for at, g, f in ((0.002, 1.1, 1150), (dur - 0.028, 0.7, 950)):
            m = np.arange(t(0.008)) / SR
            x[t(at): t(at) + len(m)] += g * np.sin(2 * np.pi * f * m) * np.exp(-m / 0.0018)
        x = np.tanh(x * 3.5)
        clips.append(fade(bp(x, 400, 3600, 2), 0.001, 0.015))
    add("radio", clips, kbps=96)

    clips = []
    for k in range(2):
        dur = 0.7
        n = np.arange(t(dur)) / SR
        hold = np.repeat(rng.uniform(-1, 1, len(n) // (34 + 9 * k) + 1), 34 + 9 * k)[: len(n)]
        gate = np.where(np.sin(2 * np.pi * (14 + 3 * k) * n) > -0.35, 1.0, 0.08)
        buzz = np.sign(np.sin(2 * np.pi * 120 * n)) * 0.18
        x = (0.55 * hold + 0.45 * noise(dur, rng) + buzz) * gate * np.linspace(1, 0.25, len(n))
        clips.append(fade(lp(hp(x, 120), 9000), 0.001, 0.06))
    add("glitch", clips, kbps=96)


# =====================================================================  Ambiente

def ambience():
    def amb(ids_mix, length, xfade=2.5):
        beds = []
        for sid, gain, lpf, hpf in ids_mix:
            x = fs(sid, stereo=True)
            need = length + xfade
            at = dsp.steadiest(x, need) if len(x) / SR > need + 1 else 0.0
            y = cut(x, at, at + need)
            y = hp(lp(y, lpf), hpf)
            beds.append(rms_norm(y, -23) * 10 ** (gain / 20))
        n = min(len(b) for b in beds)
        total = sum(b[:n] for b in beds)
        return total, n / SR - xfade

    def loop(name, spec, length, kbps=128, xfade=2.5):
        x, real = amb(spec, length, xfade)
        real = int(real * 10) / 10
        body = dsp.loop_body(x, real, xfade)
        body = rms_norm(body, -23)
        # einzelne Spitzen (Knackser, nahe Vogelrufe) begrenzen
        body = np.tanh(body / 0.45) * 0.45
        pad = t(0.25)
        wrapped = np.concatenate([body[-pad:], body, body[:pad]])
        SOUNDS[name] = {"clips": [wrapped], "kbps": kbps, "loop": {"start": 0.25, "length": real}}
        USED[name] = {str(i) for i, *_ in spec}

    loop("amb_day", [(627061, 0, 11000, 90), (698255, -9, 5000, 60)], 38)
    loop("amb_night", [(425425, 0, 9000, 120), (380781, -3, 3000, 50)], 38)
    loop("amb_room", [(761024, 0, 5000, 35)], 20, kbps=96, xfade=2.0)

    birds = []
    a, b, c = S(855957), S(855955), S(810883)
    for x, s0, s1 in ((a, 4.12, 4.90), (a, 5.05, 6.55), (b, 1.60, 2.25), (b, 2.38, 3.15), (b, 29.18, 30.55), (c, 7.45, 8.40), (c, 15.9 + 1.25, 18.15)):
        birds.append(fade(hp(cut(x, s0, s1), 900 if x is not c else 500), 0.08, 0.2))
    add("bird", birds, kbps=96, level=-3)

    cr = [S(502511), S(502505), S(502504)]
    wf = S(822745)
    add("creak", [tight(x, -34, 0.01, 0.15) for x in cr] + [fade(cut(wf, a, b), 0.02, 0.15) for a, b in ((1.13, 1.56), (4.55, 5.06), (9.62, 10.35), (18.10, 18.55))], kbps=96)

    d1, d2 = S(813116), S(581478)
    far = []
    for k in range(2):
        far.append(fade(lp(np.concatenate([norm(d1, 0), np.zeros(t(0.22 + 0.1 * k)), norm(pitch(d1, 0.95), -2)]), 2600 - 500 * k), 0.01, 0.1))
    far.append(fade(lp(norm(d2, 0), 3000), 0.1, 0.3))
    for folder, name, at in (("AK-47", "C_36P", 4.46), ("AK-47", "C_29P", 5.52)):
        x = G(folder, name)
        o = onset(x, at)
        y = lp(hp(cut(x, o - 0.01, o + 2.4), 80), 750, 3)
        far.append(fade(y, 0.02, 0.8))
    add("distant", far, kbps=96, level=-3)


# =====================================================================  Export

def encode(wav, mp3, kbps, channels):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", wav, "-c:a", "libmp3lame", "-b:a", f"{kbps if channels == 1 else max(kbps, 128)}k",
                    "-ar", str(SR), "-ac", str(channels), "-map_metadata", "-1", mp3], check=True)


def check(name, i, x, decoded, loop):
    """Fehlschnitt, Stille, DC, Klicks, Übersteuerung nach dem Kodieren."""
    x = np.asarray(x)
    mono = x if x.ndim == 1 else x.mean(axis=1)
    p = dsp.peak(x)
    flags = []
    if p < 10 ** (-20 / 20):
        flags.append("leise")
    if abs(mono.mean()) > 0.004 * max(p, 1e-9) + 0.002:
        flags.append(f"dc={mono.mean():.4f}")
    if not loop:
        if abs(mono[0]) > 0.05:
            flags.append(f"klick_anfang={abs(mono[0]):.3f}")
        if abs(mono[-1]) > 0.02:
            flags.append(f"klick_ende={abs(mono[-1]):.3f}")
        lead = np.argmax(np.abs(mono) > p * 0.05) / SR
        if lead > 0.12 and not name.startswith(("breath", "bird", "tail", "door_creak", "creak", "ads", "cloth", "weapon", "gear", "mag_", "charging", "distant", "vo_", "gasp", "step", "casing", "impact_flesh", "heartbeat")):
            flags.append(f"vorlauf={lead:.2f}s")
        # abgeschnitten: letztes Zehntel noch so laut wie der Rest
        q = max(1, len(mono) // 10)
        if len(mono) > t(0.15) and np.sqrt((mono[-q:] ** 2).mean()) > 0.7 * np.sqrt((mono ** 2).mean()) and not name.startswith(("breath", "bird", "radio", "vo_", "door_creak")):
            flags.append("endet_laut")
    dp = dsp.peak(decoded)
    if dp > 1.0:
        flags.append(f"mp3_ueber={20 * np.log10(dp):.2f}dB")
    rms = 20 * np.log10(np.sqrt((mono ** 2).mean()) + 1e-12)
    return {"clip": f"{name}_{i}", "dur": round(len(mono) / SR, 3), "peak": round(20 * np.log10(p + 1e-12), 2), "rms": round(rms, 1), "flags": flags}


def export(work):
    wavdir = os.path.join(work, "wav")
    shutil.rmtree(wavdir, ignore_errors=True)
    os.makedirs(wavdir)
    os.makedirs(OUT, exist_ok=True)
    for f in os.listdir(OUT):
        if f.endswith(".mp3"):
            os.remove(os.path.join(OUT, f))
    manifest, report, files = {}, [], {}
    for name, d in SOUNDS.items():
        entry = {"files": []}
        for i, x in enumerate(d["clips"]):
            x = np.clip(x, -0.999, 0.999)
            ch = 1 if x.ndim == 1 else x.shape[1]
            wav = os.path.join(wavdir, f"{name}_{i + 1}.wav")
            mp3 = f"{name}_{i + 1}.mp3"
            wavfile.write(wav, SR, x.astype(np.float32))
            encode(wav, os.path.join(OUT, mp3), d["kbps"], ch)
            dec = dsp._decode(os.path.join(OUT, mp3), ch)
            for _ in range(3):
                if dsp.peak(dec) <= 0.999:
                    break
                x = x * (0.97 / dsp.peak(dec))
                wavfile.write(wav, SR, x.astype(np.float32))
                encode(wav, os.path.join(OUT, mp3), d["kbps"], ch)
                dec = dsp._decode(os.path.join(OUT, mp3), ch)
            report.append(check(name, i + 1, x, dec, "loop" in d))
            entry["files"].append(mp3)
        if "actors" in d:
            entry["actors"] = d["actors"]
        if "loop" in d:
            entry["loop"] = d["loop"]
        manifest[name] = entry
        files[name] = entry["files"]
    with open(os.path.join(OUT, "sounds.json"), "w") as f:
        json.dump({"version": 1, "sampleRate": SR, "sounds": manifest}, f, separators=(",", ":"))
    with open(os.path.join(work, "qa.json"), "w") as f:
        json.dump(report, f, indent=1)
    size = sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT))
    bad = [r for r in report if r["flags"]]
    print(f"{len(report)} Clips in {len(manifest)} Gruppen, {size / 1e6:.2f} MB")
    print(f"{len(bad)} mit Hinweisen:")
    for r in bad:
        print("  ", r["clip"], r["dur"], r["peak"], r["flags"])
    return files


def credits(files):
    lock = json.load(open(os.path.join(HERE, "sources.lock.json")))
    users = {}
    for name, srcs in USED.items():
        for s in srcs:
            users.setdefault(s, []).append(name)
    lines = ["# Ton: Quellen und Lizenzen", "",
             "Alle Aufnahmen sind CC0 1.0 (Public Domain). Jede freesound-Quelle wurde einzeln auf der Klangseite geprüft",
             "(`sources/bodycam-demo/audio/fetch.py`); verwendet wurden die HQ-Vorschauen (MP3). Geschnitten, geschichtet,",
             "gefiltert und kodiert mit `sources/bodycam-demo/audio/build.py`.", "",
             "## OpenGameArt", "", "| Quelle | Autor | Lizenz | Verwendet für |", "|---|---|---|---|"]
    for key, o in OGA.items():
        if key in users:
            lic = "CC0 1.0 (auch OGA-BY 3.0; hier unter CC0 genutzt)" if key == "yells" else "CC0 1.0"
            lines.append(f"| [{o['title']}]({o['page']}) | {o['author']} | {lic} | {', '.join(sorted(users[key]))} |")
    lines += ["", "## freesound.org", "", "| ID | Titel | Autor | Lizenz | Verwendet für |", "|---|---|---|---|---|"]
    for sid in sorted((k for k in users if k.isdigit()), key=int):
        e = lock[sid]
        title = e["title"].replace("|", "/").split(" by " + e["author"])[0]
        lines.append(f"| [{sid}]({e['page']}) | {title} | {e['author']} | CC0 1.0 | {', '.join(sorted(users[sid]))} |")
    synth = sorted(n for n, s in USED.items() if s == {"synth"})
    lines += ["", "## Selbst erzeugt (CC0)", "",
              f"- Vollständig synthetisiert: {', '.join(synth)}.",
              "- Synthetische Anteile (Druckstoß unter den Schüssen, N-Welle im Überschallknall, Anriss in den Einschlägen,",
              "  Raum-Impulsantworten der Innen-Hallfahnen) in `build.py`.",
              "- Hall (Faltung), Mikrofonrauschen und Tinnitus erzeugt die Engine zur Laufzeit.", ""]
    with open(CREDITS, "w") as f:
        f.write("\n".join(lines))


def main():
    raw, work = sys.argv[1], sys.argv[2]
    dsp.setup(raw)
    for step in (shots, mechanics, casings, impacts, crack, steps, handling, doors, breaths, voices, radio_fx, ambience):
        step()
        print("gebaut:", step.__name__, flush=True)
    files = export(work)
    credits(files)


if __name__ == "__main__":
    main()
