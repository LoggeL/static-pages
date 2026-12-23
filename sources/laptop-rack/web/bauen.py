#!/usr/bin/env python3
"""Erzeugt daten.js, modell.js und einzeldatei.html für index.html.

Aufruf:  python3 web/bauen.py            (aus jedem Ordner, braucht nur numpy)

Quellen
  geraete.json               recherchierte Gerätemaße
  kabel.json                 Kabelplan, Netzteile, Einkaufsliste
  aufbau.md                  Druckwerte und Anleitung, abschnittsweise übernommen
  model/manifest.json        Etagen, Module, Druckteile, Lage aller Teile, Kabelwege, Kipptabelle
  model/szene, teile, step   Geometrie für die Ansicht und zum Herunterladen
  model/pruefung.txt         Prüfprotokoll
  statik/statik.json         Tragfähigkeit: Nachweise, Kurven, Vergleich mit dem ersten Entwurf
  render/web/<id>.webp       Render, fehlende fallen auf der Seite weg
  web/basis.json             Texte und Aussehen der Geräte, von Hand gepflegt

modell_freigegeben in basis.json: Mit true bricht der Bau ab, solange {{TURM:…}}-Marken offen sind, die Kipptabelle
fehlt oder Teile neben dem Rahmen liegen. Mit false (Entwurf) gibt es dafür nur Hinweise, und die Seite zeigt oben,
dass noch nichts gedruckt werden soll.

Pfade zu Nachbarordnern stehen nur an drei Stellen: "../model/ und "../render/web/ in daten.js, "../aufbau.md" in
index.html. Wer die Seite flach in einen Ordner legt, ersetzt nur diese drei Anfänge.

einzeldatei.html ist dieselbe Seite mit eingebetteten Skripten und Rendern, für Vorschauen, die keine Nachbardateien
laden. Die Downloads darin funktionieren nur, solange sie in web/ liegt.
"""
import base64
import html
import json
import re
import struct
import sys
from pathlib import Path

import numpy as np

WEB = Path(__file__).resolve().parent
TURM = WEB.parent
MODEL = TURM / "model"
RENDER = TURM / "render" / "web"
GRENZE = 3_000_000          # Zielgröße für modell.js in Byte
MARKE = re.compile(r"\{\{[^{}]*\}\}")


# ---------- Netze ----------

def stl_lesen(pfad):
    roh = Path(pfad).read_bytes()
    if len(roh) >= 84:
        n = struct.unpack("<I", roh[80:84])[0]
        if len(roh) == 84 + n * 50:
            satz = np.frombuffer(roh, dtype=np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]), offset=84)
            return satz["v"].astype(float).reshape(-1, 3)
    zahlen = [z.split()[1:4] for z in roh.decode("utf8", "ignore").splitlines() if z.strip().startswith("vertex")]
    if not zahlen:
        raise ValueError(f"{pfad}: weder binäres noch ASCII-STL")
    return np.array(zahlen, dtype=float)


def verschmelzen(dreiecke, raster=0.001):
    """Dreiecksliste -> Ecken und Index. Ein gröberes Raster fasst Ecken zusammen und senkt so die Dreieckszahl."""
    schluessel = np.round(dreiecke / raster).astype(np.int64)
    _, erste, index = np.unique(schluessel, axis=0, return_index=True, return_inverse=True)
    f = index.reshape(-1, 3)
    f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
    return dreiecke[erste], f


def packen(ecken, flaechen):
    lo, hi = ecken.min(0), ecken.max(0)
    schritt = np.maximum(hi - lo, 1e-6) / 65535
    q = np.round((ecken - lo) / schritt).astype("<u2")
    typ = "<u2" if len(ecken) < 65536 else "<u4"
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()
    return {"lo": [round(float(x), 4) for x in lo], "schritt": [float(f"{x:.6g}") for x in schritt],
            "v": b64(q), "i": b64(flaechen.astype(typ)), "breit": typ == "<u4", "dreiecke": int(len(flaechen))}


# ---------- Modell ----------

def rolle(teil):
    """Aufgabe eines Teils aus seinem Namen. Danach richten sich Farbe und Weg in der Explosionsansicht."""
    for muster, r in (("riegel", "riegel"), ("halter", "kabelhalter"), ("adapter|anschlag", "adapter"), ("fuss", "fuss"), ("kappe", "kappe")):
        if re.search(muster, teil):
            return r
    return "schale"


def lage(ecken, position, rotation):
    """Ecken eines Netzes an ihren Platz drehen (Grad, Reihenfolge wie three.js XYZ) und schieben."""
    a, b, c = np.radians(rotation)
    rx = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    ry = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    rz = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    return ecken @ (rx @ ry @ rz).T + position


def netze_ecken(netze, name):
    return netze[name].reshape(-1, 3)


def modell_lesen(b, m, wurzel, warnung):
    """Netze und Lage aller Teile, nach Etagen sortiert. Gleiche Teile stehen nur einmal im Netz-Verzeichnis."""
    netze, turm, daneben = {}, m["turm"], []

    def netz(pfad):
        name = Path(pfad).stem
        if name not in netze:
            netze[name] = stl_lesen(wurzel / pfad)
        return name
    etage = {e["nr"]: e for e in turm["etagen"]}
    oben = max(e["z"] + e["hoehe"] for e in etage.values())
    aus = {"stuecke": {n: [] for n in etage}, "module": {}, "fuesse": [], "kappen": []}
    for s in m["szene"]:
        r = rolle(s["teil"])
        x, y, z = s["position"]
        if r in ("schale", "riegel", "kabelhalter", "kappe"):       # gehört an den Rahmen
            e = lage(netze_ecken(netze, netz(s["stl"])), s["position"], s["rotation"])
            if e[:, 0].min() < -40 or e[:, 0].max() > turm["breite"] + 40 or e[:, 1].min() < 0 or e[:, 1].max() > turm["tiefe"] + 60:
                daneben.append(f"{s['teil']} Etage {s['etage']} (Y {e[:, 1].min():.0f} bis {e[:, 1].max():.0f})")
                continue
        stueck = lambda z0: {"netz": netz(s["stl"]), "rolle": r, "position": [x, y, round(z - z0, 3)], "rotation": s["rotation"]}
        if r == "fuss":
            aus["fuesse"].append(stueck(0))
        elif r == "kappe":
            aus["kappen"].append(stueck(oben))
        elif s.get("etage") in etage:
            aus["stuecke"][s["etage"]].append(stueck(etage[s["etage"]]["z"]))
        else:
            warnung.append(f"Szene: {s['teil']} hat keine gültige Etage und fehlt in der Ansicht")

    if daneben:
        text = f"{len(daneben)} Teile liegen laut manifest.json neben dem Rahmen: {', '.join(daneben[:3])}{' …' if len(daneben) > 3 else ''}"
        if b["modell_freigegeben"]:
            sys.exit(text + ". Nichts geschrieben.")
        warnung.append(text + ". In der Ansicht weggelassen")

    # Module sind relativ zur Mitte einer Etage angegeben. Der Versatz wird an der fertigen Szene abgelesen, nicht angenommen.
    b["module"] = {}
    gramm = {t["id"]: t["gramm"] for t in m["teile"]}
    for art, mod in m["module"].items():
        nr = next((e["nr"] for e in turm["etagen"] if e["modul"] == art), None)
        schalen = [i for i in mod["instanzen"] if rolle(i["teil"]) == "schale"]
        echt = [s for s in aus["stuecke"].get(nr, []) if s["rolle"] == "schale"]
        versatz = np.array([0.0, 0, 0])
        if len(schalen) == len(echt) and echt:
            versatz = np.mean([s["position"] for s in echt], 0) - np.mean([i["position"] for i in schalen], 0)
            for i, s in zip(schalen, echt):
                if np.abs(np.add(i["position"], versatz) - s["position"]).max() > 0.05 or i["rotation"] != s["rotation"]:
                    warnung.append(f"Modul {art}: Halbschalen liegen anders als in Etage {nr}")
        else:
            warnung.append(f"Modul {art}: Lage nicht an der Szene prüfbar")
        teile = [{"netz": netz(i["stl"]), "rolle": rolle(i["teil"]), "position": [round(float(v), 3) for v in np.add(i["position"], versatz)], "rotation": i["rotation"]} for i in mod["instanzen"]]
        aus["module"][art] = [k for k in teile if lage(netze_ecken(netze, k["netz"]), k["position"], k["rotation"])[:, 1].max() < turm["tiefe"] + 60]
        fehlt = {i["teil"] for i in mod["instanzen"]} - set(gramm)
        if fehlt:
            warnung.append(f"Modul {art}: kein Gewicht für {', '.join(sorted(fehlt))}")
        b["module"][art] = {"hoehe": mod["hoehe"], "licht": turm[f"licht_{art}"], "gramm": round(sum(gramm.get(i["teil"], 0) for i in mod["instanzen"]))}
        zahl = [sum(rolle(i["teil"]) == r for i in mod["instanzen"]) for r in ("schale", "riegel")]
        if zahl != [2, 4]:                      # so stehen die Handgriffe unter „Etage drauf“
            warnung.append(f"Modul {art}: {zahl[0]} Halbschalen und {zahl[1]} Riegel, die Seite nennt 2 und 4")

    b["teile"] = []
    for t in m["teile"]:
        neu = {k: t[k] for k in ("id", "name", "anzahl", "gramm")} | {"masse": t["groesse_druck"]}
        for art, pfad in (("stl", MODEL / t["stl"]), ("step", MODEL / "step" / f"{t['id']}.step")):
            if pfad.is_file():
                neu[art] = "../model/" + pfad.relative_to(MODEL).as_posix()
        b["teile"].append(neu)
    ohne = [t["name"] for t in b["teile"] if "stl" not in t]
    if ohne:
        warnung.append(f"Kein STL-Download für {len(ohne)} von {len(b['teile'])} Teilen")
    b["modell_stand"] = m["stand"]
    dreimf = sorted(MODEL.glob("*.3mf"))
    b["dreimf"] = f"../model/{dreimf[0].name}" if dreimf else None

    # Rahmentiefe aus den Halbschalen, lichte Breite zwischen den Pfosten aus dem Manifest
    wand = np.concatenate([lage(netze_ecken(netze, s["netz"]), s["position"], s["rotation"]) for s in aus["stuecke"][1] if s["rolle"] == "schale"])
    b["turm"] = {k: turm[k] for k in ("breite", "tiefe", "fuss_hoehe", "boden_dicke", "etagen")} | {
        "hoehe": oben, "rahmen_vorn": round(float(wand[:, 1].min()), 1), "rahmen_hinten": round(float(wand[:, 1].max()), 1),
        "tief_hinten": max(g["position"][1] + g["groesse"][1] for g in m["geraete"])}
    b["turm"]["licht_breite"] = turm["fach_breite"]
    return netze, aus


def dockziel(m, gid):
    z = m["dock_ziele"].get(gid) if isinstance(m["dock_ziele"], dict) else next((z for z in m["dock_ziele"] if z["geraet"] == gid), None)
    return z["punkte"] if isinstance(z, dict) else z


def geraete_ergaenzen(b, m, warnung):
    """Etage, Lage und Ports aus dem Manifest. Der Rechner der Seite wird hier an den eigenen Geräten gegengeprüft."""
    echt = {g["id"]: g for g in m["geraete"]}
    for g in b["geraete"]:
        e = echt[g["id"]]
        g |= {k: e[k] for k in ("etage", "position", "groesse", "port", "scharnier", "adapter", "fuss")}
        g["portseite"] = g["portseite_modell"] = "links" if e["scharnier"] == "links" else "rechts"
        x, breit = e["position"][0], e["groesse"][0]
        von_kante = lambda px: round(px - x if e["scharnier"] == "links" else x + breit - px, 1)
        if not g["lade"].get("kante"):
            g["lade"]["abstand"] = von_kante(e["port"][0])
        g["modul"] = next(s for s in b["turm"]["etagen"] if s["nr"] == e["etage"])["modul"]
        g["luft_oben"] = round(b["module"][g["modul"]]["licht"] - e["groesse"][2], 1)
        g["luft_seite"] = round((b["turm"]["licht_breite"] - breit) / 2, 1)
        passt = [a for a, mod in sorted(b["module"].items(), key=lambda x: x[1]["licht"]) if e["groesse"][2] + b["luft_richtwert"] <= mod["licht"]]
        if not passt or passt[0] != g["modul"] or breit > b["turm"]["licht_breite"]:
            warnung.append(f"Rechnerregel weicht beim {g['name']} ab: Modell {g['modul']}, Regel {passt[0] if passt else 'passt nicht'}")
        ziel = dockziel(m, g["id"]) if e["dock"] else None
        if e["dock"] and not ziel:
            warnung.append(f"{g['name']}: Weg des Dock-Kabels fehlt")
        g["dock"] = {"abstand": von_kante(e["dockport"][0])} if ziel else None
        if ziel:
            g["dockport"] = e["dockport"]
        for v in g.get("varianten", []):                    # andere Generation: Seite und Zahl der Ports aus basis.json
            s = 1 if g["portseite"] == "links" else -1
            v["portseite"] = portseite(v["vorn"])
            zweiter = g["lade"]["abstand"] + (g["portabstand"] if v["usbc"] == 2 else 0)
            v["dock"] = {"abstand": zweiter}
            v["dockport"] = [(x if s > 0 else x + breit) + s * zweiter, *g["port"][1:]]
        if g.get("varianten"):
            g |= {k: w for k, w in g["varianten"][0].items() if k not in ("id", "name")}
        g.pop("portabstand", None)
    b["geraete"].sort(key=lambda g: g["etage"])
    b["fuss_zuschlag"] = max(g["fuss"] for g in b["geraete"])       # so hoch rechnet das Modell Gummifüße


def oesen_finden(b, m, netze, aus, warnung):
    """Je Kabel den Weg bis zu seiner Öse. Ab dort bewegt die Seite Stecker und Kabel selbst.

    Ladekabel: der letzte Halter auf der Portseite, durch den das Kabel läuft. Beim X230 sitzt die Buchse hinter dem
    vorderen, dort ist es der hintere. Dock-Kabel: immer der Halter vorn rechts, weil das Dock rechts steht."""
    turm, z = b["turm"], {e["nr"]: e["z"] for e in b["turm"]["etagen"]}
    quer, laengs = turm["breite"] / 2, (turm["rahmen_vorn"] + turm["rahmen_hinten"]) / 2

    def bis_oese(g, punkte, wofuer, rechts, vorn):
        halter = [lage(netze_ecken(netze, s["netz"]), s["position"], s["rotation"]) + [0, 0, z[g["etage"]]] for s in aus["stuecke"][g["etage"]] if s["rolle"] == "kabelhalter"]
        halter = [h for h in halter if (h[:, 0].mean() > quer) == rechts and (h[:, 1].mean() < laengs or not vorn)]
        if not halter:
            sys.exit(f"manifest.json: {g['name']}, {wofuer}: kein Kabelhalter {'vorn ' if vorn else ''}{'rechts' if rechts else 'links'}, nichts geschrieben.")
        abstand = [[np.linalg.norm(np.maximum(0, np.maximum(h.min(0) - p, p - h.max(0)))) for p in map(np.array, punkte)] for h in halter]
        i = max((i for d in abstand for i, v in enumerate(d) if v <= min(d) + 0.5 and v < 8), default=None)
        if i is None:
            i = int(np.argmin(np.min(abstand, 0)))
            warnung.append(f"{g['name']}: {wofuer} läuft durch keinen Kabelhalter, nächster Punkt {np.min(abstand):.0f} mm entfernt")
        return punkte[:i + 1]
    b["kabelwege"], b["dockwege"] = {}, {}
    laden = {k["geraet"]: k["punkte"] for k in m["kabel"] if k["typ"] == "laden"}
    for g in b["geraete"]:
        if g["id"] not in laden:
            sys.exit(f"manifest.json: Kabelweg fehlt für {g['name']}, nichts geschrieben.")
        b["kabelwege"][g["id"]] = bis_oese(g, laden[g["id"]], "Ladekabel", g["scharnier"] == "rechts", False)
        if g["dock"]:
            b["dockwege"][g["id"]] = bis_oese(g, dockziel(m, g["id"]), "Dock-Kabel", True, True)
    b["dock_platz"] = m["dock"]["position"]
    b["dock_am_start"] = next((k["geraet"] for k in m["kabel"] if k["typ"] == "dock"), "e16")


def laengen_pruefen(b, m, warnung):
    """Reicht das Kabel, das der Kabelplan zu kaufen empfiehlt, für den Weg im Modell?"""
    weg = {(k["typ"], k["geraet"]): k["laenge_mm"] for k in [*m["kabel"], *m["dock_ziele"]]}
    plan = [("laden", l["id"], l["kaufen_m"]) for l in b["kabel"]["ladekabel"]] + [("dock", z["id"], b["kabel"]["dock"]["kaufen_m"]) for z in b["kabel"]["dock"]["ziele"]]
    for typ, gid, meter in plan:
        if isinstance(meter, (int, float)) and weg[typ, gid] > meter * 1000:
            warnung.append(f"Kabel zu kurz: {typ} {gid} braucht im Modell {weg[typ, gid]} mm, der Kabelplan nennt {meter} m")


def offenes_lesen(b, m, warnung):
    """Zahlen für „Was noch offen ist“ aus dem Prüfprotokoll des Modells."""
    pfad = MODEL / "pruefung.txt"
    text = pfad.read_text("utf8") if pfad.is_file() else ""
    if m["stand"] not in text:
        warnung.append("model/pruefung.txt gehört nicht zum Stand von manifest.json")
    zahl = {"{boden}": round(b["statik"]["jetzt"]["durchhang"], 1), "{luft}": b["statik"]["jetzt"]["luft"]} if b["statik"] else {}
    for o in b["offen"]:
        for marke, wert in zahl.items():
            o["text"] = o["text"].replace(marke, f"{wert:g}".replace(".", ","))


def statik_lesen(b, m, warnung):
    """Ergebnisse aus statik/. Passt der Modellstand nicht, muss die Rechnung vor einer Freigabe neu laufen."""
    pfad = TURM / "statik" / "statik.json"
    b["statik"] = json.loads(pfad.read_text("utf8")) if pfad.is_file() else None
    if b["statik"] is None or b["statik"]["modell_stand"] != m["stand"]:
        meldung = "statik/statik.json fehlt oder gehört zu einem anderen Modellstand, erst statik/ neu rechnen"
        if b["modell_freigegeben"]:
            sys.exit(meldung + ". Nichts geschrieben.")
        warnung.append(meldung)
    if b["statik"] and (RENDER / "statik.webp").is_file():
        b["statik"]["bild"] = "../render/web/statik.webp"


def stapeln_lesen(b, m, warnung):
    """Kipptabelle: Etagenzahl gegen Kraft an der Oberkante in Newton."""
    s = m["stapeln"]
    if not s:
        if b["modell_freigegeben"]:
            sys.exit("manifest.json: stapeln ist leer, ohne Kipptabelle keine Freigabe. Nichts geschrieben.")
        warnung.append("manifest.json: stapeln ist noch leer, die Seite zeigt dafür „wird noch gerechnet“")
        b["stapeln"], b["etagen_max"] = None, 14
        return
    feld = lambda z, *n: next((z[k] for k in n if k in z), None)
    b["stapeln"] = {"max": s["max_etagen_frei"], "kriterium": s["kriterium"], "annahmen": s.get("annahmen"), "tabelle": [
        {"etagen": feld(z, "etagen", "n"), "hoehe": feld(z, "hoehe", "hoehe_mm"), "voll": feld(z, "voll_n", "voll"), "oben": feld(z, "oben_n", "nur_oben_n", "nur_oben", "oben"), "nachgeben": feld(z, "nachgeben_seitlich_mm")} | ({"reserve": z["reserve_stoss"]} if z.get("reserve_stoss") else {}) for z in s["tabelle"]]}
    # Grenzwerte für seitliches Nachgeben und Bruchreserve stehen nur im Satz des Kriteriums.
    grenze = re.search(r"höchstens ([\d,]+) mm nach", s["kriterium"])
    b["stapeln"]["nachgeben_grenze"] = float(grenze[1].replace(",", ".")) if grenze else None
    fest = re.search(r"mindestens (\d+)-fache Reserve gegen Bruch", s["kriterium"])
    b["stapeln"]["reserve_grenze"] = int(fest[1]) if fest else None
    # Ist nur oben etwas belegt, kippt der Turm nach dieser Rechnung schon beim Herausziehen. Das muss neben dem Knopf stehen.
    b["stapeln"]["unten_zuerst"] = any(z.get("auszug_nur_oben", {}).get("sicherheit", 0) < 1 for z in s["tabelle"])
    if any(None in z.values() for z in b["stapeln"]["tabelle"]):
        sys.exit("manifest.json: In der Tabelle unter stapeln fehlen Werte, nichts geschrieben.")
    b["etagen_max"] = max(z["etagen"] for z in b["stapeln"]["tabelle"])
    if b["etagen_max"] <= len(b["turm"]["etagen"]):
        warnung.append("stapeln: Die Tabelle endet am heutigen Turm, „Etage drauf“ hätte keine Werte")
    if s["max_etagen_frei"] < len(b["turm"]["etagen"]):
        warnung.append(f"stapeln: Schon der geplante Turm mit {len(b['turm']['etagen'])} Etagen liegt über der Grenze für freies Stehen ({s['max_etagen_frei']}), so steht es auch auf der Seite")


# ---------- Texte, Kabel, Geräte ----------

def portseite(text):
    return "links" if "linke" in text and "rechte" not in text else "rechts"


def md_zeile(t):
    t = html.escape(t.strip(), quote=False)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    return re.sub(r"`(.+?)`", r"<code>\1</code>", t)


def md_html(zeilen):
    """Kleiner Markdown-Umsetzer für aufbau.md: Absätze, Listen mit einer Unterebene, Tabellen, fett, code."""
    aus, offen, i = [], [], 0          # offen: Stapel aus (Einrückung, Listenart)

    def schliessen(bis=-1):
        while offen and offen[-1][0] > bis:
            aus.append(f"</li></{offen.pop()[1]}>")
    while i < len(zeilen):
        z = zeilen[i]
        punkt = re.match(r"(\s*)(\d+\.|-)\s+(.*)", z)
        if z.startswith("|"):
            schliessen()
            tab = []
            while i < len(zeilen) and zeilen[i].startswith("|"):
                tab.append([md_zeile(c) for c in zeilen[i].strip().strip("|").split("|")])
                i += 1
            aus.append("<table class=stapel><thead><tr>" + "".join(f"<th>{c}</th>" for c in tab[0]) + "</tr></thead><tbody>" + "".join(
                "<tr>" + "".join(f'<td data-l="{html.escape(re.sub("<.*?>", "", k))}">{c}</td>' if n else f"<td>{c}</td>" for n, (k, c) in enumerate(zip(tab[0], r))) + "</tr>" for r in tab[2:]) + "</tbody></table>")
            continue
        if punkt:
            tief, art = len(punkt[1]), "ul" if punkt[2] == "-" else "ol"
            schliessen(tief)
            if offen and offen[-1][0] == tief:
                aus.append("</li>")
            else:
                aus.append(f"<{art}>")
                offen.append((tief, art))
            aus.append("<li>" + md_zeile(punkt[3]))
        elif z.strip():
            schliessen()
            aus.append(f"<p>{md_zeile(z)}</p>")
        i += 1
    schliessen()
    return "".join(aus)


def aufbau_lesen(b, text):
    """aufbau.md in Abschnitte teilen. Die erste Tabelle unter 'Drucken' wird zur Einstellungsliste der Seite."""
    b["anleitung"], b["druck"] = [], []
    vorspann, *bloecke = re.split(r"^## ", text, flags=re.M)
    # Die Warnung im Vorspann (fett begonnener Absatz) steht auf der Seite über dem Aufbau. Ohne sie wird nicht gebaut.
    b["warnung"] = [md_zeile(" ".join(a.split())) for a in vorspann.split("\n\n") if a.startswith("**")]
    if not any("nie nur oben beladen" in w for w in b["warnung"]):
        sys.exit("aufbau.md: Im Vorspann fehlt die Warnung „Den Turm nie nur oben beladen und nie beladen tragen“, nichts geschrieben.")
    for block in bloecke:
        titel, *zeilen = block.rstrip().splitlines()
        titel = re.sub(r"^\d+\.\s*", "", titel)
        if titel.startswith("Erst messen"):
            continue                    # steht auf der Seite schon als Messliste aus geraete.json
        if titel.startswith("Drucken"):
            a = next(i for i, z in enumerate(zeilen) if z.startswith("|"))
            e = next(i for i in range(a, len(zeilen)) if not zeilen[i].startswith("|"))
            b["druck"] = [[md_zeile(c) for c in z.strip().strip("|").split("|")] for z in zeilen[a + 2:e]]
            zeilen = zeilen[:a] + zeilen[e:]
            titel = "Teile und Lage auf der Platte"
        b["anleitung"].append({"titel": titel, "html": md_html(zeilen)})


def kabel_lesen(b, text):
    k = json.loads(text)
    b["einkauf"] = k["einkauf"]
    b["kabel"] = {n: k[n] for n in ("reserve", "ladekabel", "weitere_etagen", "dock", "netzteile", "alte_geraete", "magnetstecker", "offen", "quellen")}
    b["kabel"]["grundlage"] = k["grundlage"]
    b["kabel"]["ladekabel"].sort(key=lambda l: -l["etage"])


def geraete_lesen(b, warnung):
    """geraete.json in die Form bringen, die die Seite braucht. Das Aussehen ergänzt basis.json, die Lage kommt aus dem Manifest."""
    quelle = json.loads((TURM / "geraete.json").read_text("utf8"))
    dazu, liste = {g["id"]: g for g in b["geraete"]}, []
    for q in quelle["geraete"]:
        if q["id"] not in dazu:
            warnung.append(f"geraete.json: für {q['id']!r} fehlt die Farbe in basis.json")
        lad = q["laden"]
        g = {k: q[k] for k in ("id", "name", "lang", "kurz", "dicke", "vorn", "messen", "guete") if k in q}
        g["gewicht_g"] = round(q["kg"] * 1000)
        g["lade"] = {"typ": "USB-C" if "USB-C" in lad["art"] else "Rundstecker", "art": lad["art"], "tol": lad.get("tol")}
        if "ab_vorn" in lad:
            g["lade"].update(kante="scharnier", ab_vorn=lad["ab_vorn"])
        g["portabstand"] = quelle["kabel"]["portabstand_paar"]
        liste.append(g | dazu.get(q["id"], {}))
    b["geraete"] = liste


# ---------- Ausgabe ----------

def einzeldatei(daten):
    """index.html mit allen Skripten und Rendern in einer Datei."""
    text = (WEB / "index.html").read_text("utf8")
    for name in re.findall(r'<script src="([^"]+)"></script>', text):
        code = (WEB / name).read_text("utf8")
        if name == "daten.js":
            for r in daten["render"] + ([{"datei": daten["statik"]["bild"]}] if (daten["statik"] or {}).get("bild") else []):
                bild = base64.b64encode((RENDER / Path(r["datei"]).name).read_bytes()).decode()
                code = code.replace(json.dumps(r["datei"]), json.dumps("data:image/webp;base64," + bild))
        text = text.replace(f'<script src="{name}"></script>', "<script>" + re.sub(r"</(script)", r"<\\/\1", code, flags=re.I) + "</script>")
    (WEB / "einzeldatei.html").write_text(text, "utf8")
    return len(text)


def main():
    warnung = []
    b = json.loads((WEB / "basis.json").read_text("utf8"))
    frei = b["modell_freigegeben"] is True
    # Zahlen aus dem Modell stehen in kabel.json und aufbau.md als {{TURM:…}}, bis sie jemand einträgt
    text = {n: (TURM / n).read_text("utf8") for n in ("kabel.json", "aufbau.md")}
    marken = {n: MARKE.findall(t) for n, t in text.items()}
    offen = "; ".join(f"{n}: {len(v)} ({', '.join(dict.fromkeys(v[:3]))}{' …' if len(v) > 3 else ''})" for n, v in marken.items() if v)
    if offen and frei:
        sys.exit(f"Freigabe nicht möglich, es fehlen noch Zahlen aus dem Modell. Offene Marken: {offen}. Nichts geschrieben.")
    if offen:
        warnung.append(f"Offene Marken, auf der Seite steht dafür „(folgt)“: {offen}")
    text = {n: MARKE.sub("(folgt)", t) for n, t in text.items()}

    # Die Seite soll nicht verraten, wofür welches Gerät benutzt wird. aufbau.md ist auch direkt verlinkt.
    rollen = {}
    for n, t in {**text, **{f"web/{n}": (WEB / n).read_text("utf8") for n in ("index.html", "seite.js", "basis.json")}}.items():
        if funde := re.findall(r"\b(?:Server\w*|privat\w*|Arbeits(?:gerät|laptop|rechner)\w*|während der Arbeit)", t):
            rollen[n] = ", ".join(f"{w} ({funde.count(w)}x)" for w in dict.fromkeys(funde))
    if rollen:
        meldung = "Der Text verrät, wofür Geräte benutzt werden: " + "; ".join(f"{n}: {w}" for n, w in rollen.items())
        if frei:
            sys.exit(meldung + ". Nichts geschrieben.")
        warnung.append(meldung)

    if not (MODEL / "manifest.json").is_file():
        sys.exit("model/manifest.json fehlt, nichts geschrieben.")
    m = json.loads((MODEL / "manifest.json").read_text("utf8"))
    weg = sorted({s["stl"] for s in m["szene"]} - {f"szene/{f.name}" for f in (MODEL / "szene").glob("*.stl")})
    if weg:
        sys.exit(f"Im Modell fehlen {len(weg)} Netze ({', '.join(weg[:3])}). Läuft der CAD-Export gerade? Nichts geschrieben.")
    geraete_lesen(b, warnung)
    kabel_lesen(b, text["kabel.json"])
    aufbau_lesen(b, text["aufbau.md"])
    netze, aus = modell_lesen(b, m, MODEL, warnung)
    geraete_ergaenzen(b, m, warnung)
    oesen_finden(b, m, netze, aus, warnung)
    stapeln_lesen(b, m, warnung)
    laengen_pruefen(b, m, warnung)
    statik_lesen(b, m, warnung)
    offenes_lesen(b, m, warnung)
    for l in b["kabel"]["ladekabel"]:
        g = next(g for g in b["geraete"] if g["id"] == l["id"])
        if (l["etage"], l["wand"]) != (g["etage"], g["portseite"]):
            warnung.append(f"kabel.json und Modell widersprechen sich beim {g['name']}: Etage {l['etage']} {l['wand']} gegen {g['etage']} {g['portseite']}")
    fehlt = [r["id"] for r in b["render"] if not (RENDER / f"{r['id']}.webp").is_file()]
    b["render"] = [r | {"datei": f"../render/web/{r['id']}.webp"} for r in b["render"] if r["id"] not in fehlt]

    # Passt modell.js nicht in die Zielgröße, wird schrittweise immer nur das jeweils größte Netz vergröbert
    stufen = (0.001, 0.05, 0.1, 0.2, 0.35, 0.5, 0.8)
    stufe = dict.fromkeys(netze, 0)
    gepackt = {k: packen(*verschmelzen(tri)) for k, tri in netze.items()}
    gross = lambda k: len(gepackt[k]["v"]) + len(gepackt[k]["i"])
    while sum(map(gross, gepackt)) > GRENZE:
        feiner = [k for k in gepackt if stufe[k] < len(stufen) - 1]
        if not feiner:
            warnung.append("modell.js bleibt über der Zielgröße, STLs gröber exportieren")
            break
        k = max(feiner, key=gross)
        stufe[k] += 1
        gepackt[k] = packen(*verschmelzen(netze[k], stufen[stufe[k]]))
    warnung += [f"Netz {k} für die Ansicht auf {stufen[n]} mm vergröbert" for k, n in stufe.items() if n]
    kopf = "// Erzeugt von bauen.py, nicht von Hand ändern.\n"
    modell = "window.MODELL=" + json.dumps({"netze": gepackt} | aus, separators=(",", ":"), ensure_ascii=False) + ";\n"
    (WEB / "modell.js").write_text(kopf + modell, "utf8")
    (WEB / "daten.js").write_text(kopf + "window.DATEN = " + json.dumps(b, indent=1, ensure_ascii=False) + ";\n", "utf8")
    print(f"modell.js: {len(modell)/1e6:.2f} MB, {len(netze)} Netze, {len(b['turm']['etagen'])} Etagen, {b['turm']['hoehe']:.0f} mm, Modellstand {b['modell_stand']}")
    print(f"einzeldatei.html: {einzeldatei(b)/1e6:.2f} MB | Render: {len(b['render'])}" + (f", es fehlen {', '.join(fehlt)}" if fehlt else ""))
    for w in warnung:
        print("Hinweis:", w)


if __name__ == "__main__":
    main()
