#!/usr/bin/env python3
"""Erzeugt daten.js, modell.js und einzeldatei.html für index.html.

Aufruf:  python3 web/bauen.py            (aus jedem Ordner, braucht nur numpy)

Quellen
  geraete.json               recherchierte Gerätemaße
  kabel.json                 Kabelplan, Netzteile, Einkaufsliste
  aufbau.md                  Druckwerte und Anleitung, abschnittsweise übernommen
  model/manifest.json        Maße, Druckteile, Lage aller Teile, Kabelwege
  model/szene, teile, step   Geometrie für die Ansicht und zum Herunterladen
  model/rack.py              Passregeln für den Rechner (nur gelesen, nicht ausgeführt)
  model/pruefung.txt         Prüfergebnisse
  render/web/<id>.webp       Render, fehlende fallen auf der Seite weg
  web/basis.json             Texte und Aussehen der Geräte, von Hand gepflegt

einzeldatei.html ist dieselbe Seite mit eingebetteten Skripten und Rendern, für Vorschauen, die keine Nachbardateien
laden. Die Downloads darin funktionieren nur, solange sie in web/ liegt.
"""
import ast
import base64
import html
import json
import re
import struct
import sys
from pathlib import Path

import numpy as np

WEB = Path(__file__).resolve().parent
MODEL = WEB.parent / "model"
RENDER = WEB.parent / "render" / "web"
GRENZE = 3_000_000          # Zielgröße für modell.js in Byte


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

def modell_lesen(b, m, warnung):
    """Netze und Lage aller Teile. Gleiche Teile stehen nur einmal im Netz-Verzeichnis."""
    netze, szene = {}, []
    for e in m["szene"]:
        name = Path(e["stl"]).stem
        if name not in netze:
            netze[name] = stl_lesen(MODEL / e["stl"])
        szene.append({"netz": name, "gruppe": e["gruppe"], "position": e["position"], "rotation": e["rotation"]})
    b["teile"] = []
    for t in m["teile"]:
        neu = {k: t[k] for k in ("id", "name", "anzahl", "gramm")} | {"masse": t["groesse_druck"]}
        for art, pfad in (("stl", MODEL / t["stl"]), ("step", MODEL / "step" / f"{t['id']}.step")):
            if pfad.is_file():
                neu[art] = "../model/" + pfad.relative_to(MODEL).as_posix()
            else:
                warnung.append(f"{t['name']}: {pfad.name} fehlt")
        b["teile"].append(neu)
    b["aufbau"] |= m["aufbau"] | {"zwischen": m["rack"]["zwischen_fuehrungen"], "rand": m["rack"]["breite_mit_endkappen"] - m["rack"]["breite"]}
    b["modell_stand"] = m["stand"]
    b["dreimf"] = "../model/laptop-rack.3mf" if (MODEL / "laptop-rack.3mf").is_file() else None
    lage = {g["id"]: g for g in m["geraete"]}
    for g in b["geraete"]:
        g |= {k: lage[g["id"]][k] for k in ("x", "z", "filz")}
        paar = sum(x["fach"] == g["fach"] for x in b["geraete"]) > 1
        g["adapter"] = "duo" if paar else "eigen" if f"adapter_{g['id']}" in netze else None
    return netze, szene


def regeln_lesen(b, warnung):
    """Passregeln aus rack.py. Der Rechner der Seite nimmt genau diese Werte, hier werden sie an den sieben Geräten geprüft."""
    baum = ast.parse((MODEL / "rack.py").read_text("utf8"))
    k = {}
    for a in ast.walk(baum):
        if isinstance(a, ast.Assign) and len(a.targets) == 1 and isinstance(a.targets[0], ast.Name):
            try:
                k.setdefault(a.targets[0].id, ast.literal_eval(a.value))
            except ValueError:
                if a.targets[0].id == "VORGABE":
                    wert = lambda w: k[w.id] if isinstance(w, ast.Name) else ast.literal_eval(w)
                    k["VORGABE"] = {s.value: {p.arg: wert(p.value) for p in d.keywords} for s, d in zip(a.value.keys, a.value.values)}
    licht = k["RASTER"] - k["LUFT"] - 2 * k["WAND"]
    r = b["regeln"] = {
        "filz": k["FILZ"], "spiel": k["SPIEL"], "pass": k["PASS"], "fuss": k["FUSSZUSCHLAG"],
        "licht": round(licht, 2), "zwischen": round(licht - 2 * k["FUEHR_T"], 2),
        "rand": k["rand"],                                        # schmalster Rand, den ein Adapter im Modell hat
        "auflage_ende": k["SATTEL_Y"][1] + k["SATTEL_T"], "geraet_y": k["GERAET_Y"]}
    vor = k["VORGABE"]
    direkt = [g for g in b["geraete"] if vor[g["id"]]["direkt"]]
    voll = {g["id"]: g["dicke"] + vor[g["id"]]["zuschlag"] for g in b["geraete"]}
    r["filz_direkt"] = sorted({vor[g["id"]]["filz"] for g in direkt} | {k["FILZ"]}, reverse=True)
    r["rest_min"] = round(min(r["zwischen"] - voll[g["id"]] - 2 * vor[g["id"]]["filz"] for g in direkt), 2)
    r["lang_geprueft"], r["kg_geprueft"] = max(g["lang"] for g in b["geraete"]), max(g["gewicht_g"] for g in b["geraete"]) / 1000
    for g in b["geraete"]:
        g["zuschlag"] = vor[g["id"]]["zuschlag"]
        mit_adapter = (r["licht"] - 2 * r["pass"] - voll[g["id"]] - 2 * (r["filz"] + r["spiel"])) / 2 >= r["rand"]
        filz = r["filz"] if mit_adapter else next((f for f in r["filz_direkt"] if r["zwischen"] - voll[g["id"]] - 2 * f >= r["rest_min"] - 1e-6), None)
        g["rest"] = round(2 * r["spiel"] if mit_adapter else r["zwischen"] - voll[g["id"]] - 2 * (filz or 0), 2)
        if mit_adapter != bool(g["adapter"]) or filz != g["filz"]:
            warnung.append(f"Rechnerregel weicht beim {g['name']} vom Modell ab: Adapter {mit_adapter}/{bool(g['adapter'])}, Filz {filz}/{g['filz']}")
    if abs(r["licht"] - b["aufbau"]["licht"]) > 0.05 or abs(r["zwischen"] - b["aufbau"]["zwischen"]) > 0.05:
        warnung.append("rack.py und manifest.json haben verschiedene Fachbreiten")


def pruefung_lesen(b, warnung):
    """Die wichtigsten Zahlen aus pruefung.txt. Fehlt eine, bricht der Bau ab, statt etwas Altes zu zeigen."""
    t = (MODEL / "pruefung.txt").read_text("utf8")

    def finde(muster):
        f = re.search(muster, t, re.S)
        if not f:
            sys.exit(f"pruefung.txt: nichts gefunden zu {muster!r}")
        return f.groups()
    zahl = lambda s: float(s)
    kipp = lambda kopf: {n: [zahl(w), zahl(f)] for n, w, f in re.findall(r"(links|rechts|vorn|hinten) (\d+) Grad / ([\d.]+) N", finde(kopf + r"[^\n]*\n([^\n]*)")[0])}
    geraete = re.findall(r"^ (\w+) +Kollision stehend (.+?) / Auszug (.+?) / Nachbargeraete (.+?) \|", t, re.M)
    teile = re.findall(r"dicht=(\w+) Koerper=(\d+) passt250=(\w+)", t)
    b["pruefung"] = {
        "paare": int(finde(r"geprueft (\d+) Paare")[0]), "schnitt": finde(r"Ueberschneidung >0,02 mm3: ([^\n]+)")[0],
        "geraete": len(geraete), "geraete_frei": sum(x[1:] == ("-", "-", "-") for x in geraete),
        "kipp_einzeln": kipp("ein Traeger ohne Schiene"), "kipp_voll": kipp("Rack voll"), "kipp_schief": kipp("Rack, nur E6510 in Fach 1"),
        "kg_voll": zahl(finde(r"Rack voll: Masse ([\d.]+)")[0]),
        "wand": [[zahl(v) for v in w] for w in re.findall(r"(\d+) N quer.*?Sicherheit ([\d.]+).*?Auslenkung ([\d.]+) mm", t)],
        "teile": len(teile), "teile_gut": sum(x == ("True", "1", "True") for x in teile),
        "halt": len(re.findall("gehalten=ja", t)), "halt_nein": len(re.findall("gehalten=NEIN", t))}
    if len(b["pruefung"]["wand"]) < 2 or len(geraete) != len(b["geraete"]) or len(teile) != len(b["teile"]):
        sys.exit("pruefung.txt passt nicht zum Modell: Zahl der Geräte, Teile oder Wandwerte stimmt nicht.")
    if (MODEL / "pruefung.txt").stat().st_mtime < (MODEL / "manifest.json").stat().st_mtime - 60:
        warnung.append("pruefung.txt ist älter als manifest.json")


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


def aufbau_lesen(b):
    """aufbau.md in Abschnitte teilen. Die erste Tabelle unter 'Drucken' wird zur Einstellungsliste der Seite."""
    b["anleitung"], b["druck"] = [], []
    vorspann, *bloecke = re.split(r"^## ", (WEB.parent / "aufbau.md").read_text("utf8"), flags=re.M)
    # Die Warnung im Vorspann (fett begonnener Absatz) steht auf der Seite über dem Aufbau. Ohne sie wird nicht gebaut.
    b["warnung"] = [md_zeile(" ".join(a.split())) for a in vorspann.split("\n\n") if a.startswith("**")]
    if not any("ohne Schiene" in w for w in b["warnung"]):
        raise SystemExit("aufbau.md: Im Vorspann fehlt die Warnung zum einzelnen Träger ohne Schiene")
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
            titel = "Lage der Teile auf der Platte"
        b["anleitung"].append({"titel": titel, "html": md_html(zeilen)})


def oesen_aus_manifest(b, m):
    """Je Ladekabel den Weg von der Wanne bis zur Öse. Ab dort bewegt die Seite Stecker und Kabel selbst."""
    b["kabelwege"], b["dock_oese_y"] = {}, None
    hoehe = {g["id"]: g["reiter_z"] for g in m["geraete"]}
    for k in m["kabel"]:
        z, p = hoehe[k["geraet"]], k["punkte"]
        i = next((i for i in range(len(p) - 1) if abs(p[i][2] - z) < 0.2 and p[i][:2] == p[i + 1][:2] and p[i + 1][2] > p[i][2]), None)
        if i is None:
            continue
        if k["typ"] == "dock":
            b["dock_oese_y"] = p[i][1]
        else:
            b["kabelwege"][k["geraet"]] = p[:i + 2]


def kabel_lesen(b):
    k = json.loads((WEB.parent / "kabel.json").read_text("utf8"))
    b["einkauf"] = k["einkauf"]
    b["kabel"] = {n: k[n] for n in ("reserve", "ladekabel", "dock", "netzteile", "alte_geraete", "magnetstecker", "offen", "quellen")}
    b["kabel"]["raster_geplant"] = k["grundlage"]["geometrie"]


def geraete_lesen(b, warnung):
    """geraete.json in die Form bringen, die die Seite braucht. Aussehen und Rolle ergänzt basis.json."""
    quelle = json.loads((WEB.parent / "geraete.json").read_text("utf8"))
    dazu, liste = {g["id"]: g for g in b["geraete"]}, []
    for q in quelle["geraete"]:
        if q["id"] not in dazu:
            warnung.append(f"geraete.json: für {q['id']!r} fehlen Farbe und Rolle in basis.json")
        lad = q["laden"]
        g = {k: q[k] for k in ("id", "name", "fach", "lang", "kurz", "dicke", "scharnier", "vorn", "luft", "messen", "guete") if k in q}
        g["gewicht_g"] = round(q["kg"] * 1000)
        g["portseite"] = portseite(q["vorn"])
        g["lade"] = {"typ": "USB-C" if "USB-C" in lad["art"] else "Rundstecker", "art": lad["art"], "ort": lad["ort"], "tol": lad.get("tol")}
        if "ab_vorn" in lad:
            g["lade"].update(kante="scharnier", ab_vorn=lad["ab_vorn"])
        else:
            g["lade"]["abstand"] = lad["ab_scharnier"]
        g["dock"] = {"abstand": lad.get("zweiter", lad.get("ab_scharnier"))} if q["dock"] else None
        g.update(dazu.get(q["id"], {}))
        for v in g.get("varianten", []):
            v["portseite"] = portseite(v["vorn"])
            v["dock"] = {"abstand": g["lade"]["abstand"] + (quelle["kabel"]["portabstand_paar"] if v["usbc"] == 2 else 0)}
        if g.get("varianten"):
            g.update({k: w for k, w in g["varianten"][0].items() if k not in ("id", "name")})
        liste.append(g)
    return liste


# ---------- Ausgabe ----------

def einzeldatei(daten):
    """index.html mit allen Skripten und Rendern in einer Datei."""
    text = (WEB / "index.html").read_text("utf8")
    for name in re.findall(r'<script src="([^"]+)"></script>', text):
        code = (WEB / name).read_text("utf8")
        if name == "daten.js":
            for r in daten["render"]:
                bild = base64.b64encode((RENDER / Path(r["datei"]).name).read_bytes()).decode()
                code = code.replace(json.dumps(r["datei"]), json.dumps("data:image/webp;base64," + bild))
        text = text.replace(f'<script src="{name}"></script>', "<script>" + re.sub(r"</(script)", r"<\\/\1", code, flags=re.I) + "</script>")
    (WEB / "einzeldatei.html").write_text(text, "utf8")
    return len(text)


def main():
    b = json.loads((WEB / "basis.json").read_text("utf8"))
    m = json.loads((MODEL / "manifest.json").read_text("utf8"))
    warnung = []
    b["geraete"] = geraete_lesen(b, warnung)
    kabel_lesen(b)
    aufbau_lesen(b)
    netze, szene = modell_lesen(b, m, warnung)
    regeln_lesen(b, warnung)
    pruefung_lesen(b, warnung)
    oesen_aus_manifest(b, m)
    ohne = [g["id"] for g in b["geraete"] if g["id"] not in b["kabelwege"]]
    if ohne or b["dock_oese_y"] is None:
        sys.exit(f"manifest.json: Kabelweg fehlt für {', '.join(ohne) or 'das Dock'}, nichts geschrieben.")
    fehlt = [r["id"] for r in b["render"] if not (RENDER / f"{r['id']}.webp").is_file()]
    b["render"] = [r | {"datei": f"../render/web/{r['id']}.webp"} for r in b["render"] if r["id"] not in fehlt]

    # Passt modell.js nicht in die Zielgröße, wird schrittweise immer nur das jeweils größte Netz vergröbert
    stufen = (0.001, 0.05, 0.1, 0.2, 0.35, 0.5, 0.8)
    stufe = dict.fromkeys(netze, 0)
    gepackt = {k: packen(*verschmelzen(tri)) for k, tri in netze.items()}
    gross = lambda k: len(gepackt[k]["v"]) + len(gepackt[k]["i"])
    while sum(map(gross, gepackt)) > GRENZE:
        offen = [k for k in gepackt if stufe[k] < len(stufen) - 1]
        if not offen:
            warnung.append("modell.js bleibt über der Zielgröße, STLs gröber exportieren")
            break
        k = max(offen, key=gross)
        stufe[k] += 1
        gepackt[k] = packen(*verschmelzen(netze[k], stufen[stufe[k]]))
    warnung += [f"Netz {k} für die Ansicht auf {stufen[n]} mm vergröbert" for k, n in stufe.items() if n]
    kopf = "// Erzeugt von bauen.py, nicht von Hand ändern.\n"
    modell = "window.MODELL=" + json.dumps({"netze": gepackt, "szene": szene}, separators=(",", ":"), ensure_ascii=False) + ";\n"
    (WEB / "modell.js").write_text(kopf + modell, "utf8")
    (WEB / "daten.js").write_text(kopf + "window.DATEN = " + json.dumps(b, indent=1, ensure_ascii=False) + ";\n", "utf8")
    print(f"modell.js: {len(modell)/1e6:.2f} MB, {len(netze)} Teile, {len(szene)} Stück, Modellstand {b['modell_stand']}")
    print(f"einzeldatei.html: {einzeldatei(b)/1e6:.2f} MB | Render: {len(b['render'])}" + (f", es fehlen {', '.join(fehlt)}" if fehlt else ""))
    for w in warnung:
        print("Hinweis:", w)


if __name__ == "__main__":
    main()
