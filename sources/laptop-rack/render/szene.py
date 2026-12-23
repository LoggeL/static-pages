"""Laptop-Turm: fotorealistische Szene, komplett aus Daten aufgebaut.

Aufruf:
  nice -n 15 blender -b --factory-startup -P szene.py -- --preset hero --breite 640 --samples 16 --out tests/hero.png

Daten: ../model/manifest.json, sonst platzhalter.json (gleiches Schema, siehe ../konzept.md; mm, Tisch = 0, Etage 1 = unten).
  teile[] + szene[]  Bauteile und ihre Instanzen (position, rotation in Grad); STL in Einbaulage
  geraete[]          etage, position, groesse, scharnier links|rechts, port: liegen flach, Deckel oben, Portseite vorn (-Y)
  kabel[]            typ laden|dock, Mittellinie, letzter Punkt = Port
"""
import bpy, bmesh, json, math, os, sys, time, argparse
from mathutils import Euler, Matrix, Vector

HIER = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--preset", default="hero", choices=["hero", "front", "explosion", "detail", "wechsel", "stapeln"])
ap.add_argument("--daten", default="")
ap.add_argument("--breite", type=int, default=960)
ap.add_argument("--hoehe", type=int, default=0)
ap.add_argument("--samples", type=int, default=48)
ap.add_argument("--rechner", default="gpu", choices=["gpu", "cpu"])
ap.add_argument("--threads", type=int, default=4)
ap.add_argument("--etage", type=int, default=0, help="Etage fuer explosion/wechsel")
ap.add_argument("--out", default="")
ap.add_argument("--kam", default="", help="Kamera zum Ausprobieren: x,y,z,zx,zy,zz,Brennweite")
ap.add_argument("--luft", type=float, default=64, help="stapeln: Abstand des schwebenden Moduls")
ap.add_argument("--kipp", type=float, default=0, help="stapeln: Vorderkante des Moduls um so viele Grad angehoben")
ap.add_argument("--pruefen", action="store_true", help="nur Kabel und Geraete auf Durchdringung pruefen, nicht rendern")
ap.add_argument("--blend", default="", help="Szene zusaetzlich als .blend speichern")
A = ap.parse_args(argv)
t0 = time.time()

# ------------------------------------------------------------------ Grundlagen
S = 0.001  # mm -> m
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene


def lin(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c] + [1]


def add(me_or_cu, name, mat=None, coll=None):
    o = bpy.data.objects.new(name, me_or_cu)
    (coll or sc.collection).objects.link(o)
    if mat:
        o.data.materials.append(mat)
    return o


def glatt(o, winkel=35):
    for p in o.data.polygons:
        p.use_smooth = True
    m = o.modifiers.new("wn", "WEIGHTED_NORMAL")
    m.keep_sharp = True
    o.data.set_sharp_from_angle(angle=math.radians(winkel))


def fase(o, w, seg=3):
    if w > 0:
        b = o.modifiers.new("fase", "BEVEL")
        b.width = w * S
        b.segments = seg
        b.limit_method = "ANGLE"
        b.angle_limit = math.radians(40)
        b.harden_normals = False
    for p in o.data.polygons:
        p.use_smooth = True
    m = o.modifiers.new("wn", "WEIGHTED_NORMAL")
    m.keep_sharp = True
    return o


def box(name, x0, y0, z0, x1, y1, z1, mat, bev=0.6, seg=2):
    x0, x1 = sorted((x0, x1)); y0, y1 = sorted((y0, y1)); z0, z1 = sorted((z0, z1))
    v = [(x * S, y * S, z * S) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    o = add(me, name, mat)
    return fase(o, min(bev, 0.45 * min(x1 - x0, y1 - y0, z1 - z0)), seg)


def rundeck(a0, b0, a1, b1, r, n=8):
    r = min(r, (a1 - a0) / 2 - 1e-3, (b1 - b0) / 2 - 1e-3)
    pts = []
    for cx, cy, s in ((a1 - r, b1 - r, 0), (a0 + r, b1 - r, 90), (a0 + r, b0 + r, 180), (a1 - r, b0 + r, 270)):
        for i in range(n + 1):
            w = math.radians(s + 90 * i / n)
            pts.append((cx + r * math.cos(w), cy + r * math.sin(w)))
    return pts


def platte(name, x0, x1, y0, z0, y1, z1, r, mat, bev=1.0, seg=3):
    """Gerundete Platte in der YZ-Ebene, Dicke entlang X."""
    x0, x1 = sorted((x0, x1)); z0, z1 = sorted((z0, z1))
    p = rundeck(y0, z0, y1, z1, r)
    n = len(p)
    v = [(x0 * S, a * S, b * S) for a, b in p] + [(x1 * S, a * S, b * S) for a, b in p]
    f = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = add(me, name, mat)
    return fase(o, min(bev, 0.45 * (x1 - x0)), seg)


def zyl(name, a, b, r, mat, n=32, bev=0.0):
    a, b = Vector(a) * S, Vector(b) * S
    bpy_me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r * S, radius2=r * S, depth=(b - a).length)
    bm.to_mesh(bpy_me); bm.free()
    o = add(bpy_me, name, mat)
    o.matrix_world = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat("Z", "Y").to_matrix().to_4x4()
    fase(o, bev, 2)
    return o


def abrunden(pts, r, n=5):
    if r <= 0:
        return pts
    out = []
    m = len(pts)
    for i in range(m):
        p, a, b = Vector(pts[i]), Vector(pts[i - 1]), Vector(pts[(i + 1) % m])
        da, db = (a - p), (b - p)
        k = min(r, da.length * 0.45, db.length * 0.45)
        s, e = p + da.normalized() * k, p + db.normalized() * k
        for j in range(n + 1):
            t = j / n
            out.append(tuple((1 - t) ** 2 * s + 2 * t * (1 - t) * p + t * t * e))
    return out


def prisma(name, d, mat):
    """Extrudierte Kontur (YZ) mit Loechern, fuer Platzhalterwaende und die Lochplatte der Konsole."""
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions = "2D"; cu.fill_mode = "BOTH"
    for ring in [d["kontur"]] + d.get("loecher", []):
        pts = abrunden(ring, d.get("radius", 0)) if len(ring) < 12 else ring
        sp = cu.splines.new("POLY"); sp.points.add(len(pts) - 1); sp.use_cyclic_u = True
        for p, (a, b) in zip(sp.points, pts):
            p.co = (a * S, b * S, 0, 1)
    dick = d["bis"] - d["von"]
    cu.extrude = dick / 2 * S - 0.0003
    cu.bevel_depth = 0.0003; cu.bevel_resolution = 1
    o = add(cu, name, mat)
    mitte = (d["von"] + d["bis"]) / 2 * S
    if d["achse"] == "x":
        o.matrix_world = Matrix(((0, 0, 1, mitte), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    else:
        o.matrix_world = Matrix.Translation((0, 0, mitte))
    return o


# ------------------------------------------------------------------ Materialien
class N:
    """Kleiner Helfer fuer Knotenbaeume."""
    def __init__(s, name):
        s.m = bpy.data.materials.new(name)
        try:
            s.m.use_nodes = True
        except Exception:
            pass
        s.t = s.m.node_tree
        s.b = next((n for n in s.t.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if s.b is None:
            s.b = s.t.nodes.new("ShaderNodeBsdfPrincipled")
            o = s.t.nodes.new("ShaderNodeOutputMaterial")
            s.t.links.new(s.b.outputs[0], o.inputs[0])

    def n(s, typ, **kw):
        k = s.t.nodes.new("ShaderNode" + typ)
        for a, v in kw.items():
            if a.startswith("i_"):
                key = a[2:]
                k.inputs[int(key) if key.isdigit() else key.replace("_", " ")].default_value = v
            else:
                setattr(k, a, v)
        return k

    def l(s, a, b):
        s.t.links.new(a, b)

    def set(s, **kw):
        for a, v in kw.items():
            s.b.inputs[a.replace("_", " ")].default_value = v
        return s


def mat_einfach(name, farbe, rau=0.5, metall=0.0, korn=0.0, korn_groesse=900, coat=0.0):
    k = N(name).set(Base_Color=lin(farbe), Roughness=rau, Metallic=metall, Coat_Weight=coat)
    if korn:
        tc = k.n("TexCoord"); no = k.n("TexNoise", i_Scale=korn_groesse, i_Detail=3.0)
        bu = k.n("Bump", i_Strength=korn, i_Distance=0.0002)
        k.l(tc.outputs["Object"], no.inputs["Vector"]); k.l(no.outputs[0], bu.inputs["Height"]); k.l(bu.outputs[0], k.b.inputs["Normal"])
        mr = k.n("MapRange", i_3=rau - 0.06, i_4=rau + 0.1)
        n2 = k.n("TexNoise", i_Scale=14.0, i_Detail=5.0)
        k.l(tc.outputs["Object"], n2.inputs["Vector"]); k.l(n2.outputs[0], mr.inputs[0]); k.l(mr.outputs[0], k.b.inputs["Roughness"])
    return k.m


LAGE = 0.28 * S     # sichtbare Schichthoehe
LAGE_STAERKE = {"detail": 0.75, "explosion": 0.45}.get(A.preset, 0.25)


def mat_petg(name, farbe, achse="z", rau=0.34):
    """PETG aus dem Drucker: Schichtlinien quer zur Druckachse, leichter Glanz, minimale Wolkigkeit."""
    k = N(name).set(Base_Color=lin(farbe), Roughness=rau, Coat_Weight=0.15, Coat_Roughness=0.25)
    k.b.inputs["Subsurface Weight"].default_value = 0.0
    g = k.n("NewGeometry"); sx = k.n("SeparateXYZ")
    k.l(g.outputs["Position"], sx.inputs[0])
    wob = k.n("TexNoise", i_Scale=60.0, i_Detail=2.0)
    k.l(g.outputs["Position"], wob.inputs["Vector"])
    w2 = k.n("Math", operation="MULTIPLY", i_1=0.6)
    k.l(wob.outputs[0], w2.inputs[0])
    mu = k.n("Math", operation="MULTIPLY", i_1=2 * math.pi / LAGE)
    k.l(sx.outputs["XYZ".index(achse.upper())], mu.inputs[0])
    ad = k.n("Math", operation="ADD"); k.l(mu.outputs[0], ad.inputs[0]); k.l(w2.outputs[0], ad.inputs[1])
    si = k.n("Math", operation="SINE"); k.l(ad.outputs[0], si.inputs[0])
    ab = k.n("Math", operation="ABSOLUTE"); k.l(si.outputs[0], ab.inputs[0])
    bu = k.n("Bump", i_Strength=LAGE_STAERKE, i_Distance=0.00006)
    k.l(ab.outputs[0], bu.inputs["Height"]); k.l(bu.outputs[0], k.b.inputs["Normal"])
    # leichte Farb- und Glanzwolken
    no = k.n("TexNoise", i_Scale=22.0, i_Detail=4.0); k.l(g.outputs["Position"], no.inputs["Vector"])
    mr = k.n("MapRange", i_3=rau - 0.07, i_4=rau + 0.1); k.l(no.outputs[0], mr.inputs[0]); k.l(mr.outputs[0], k.b.inputs["Roughness"])
    return k.m


def mat_holz():
    """Leimholzplatte: Lamellen entlang X, versetzt gestossen, Maserung in Laengsrichtung."""
    k = N("holz").set(Roughness=0.42, Coat_Weight=0.12, Coat_Roughness=0.3)
    tc = k.n("TexCoord")
    br = k.n("TexBrick", offset=0.37, offset_frequency=2, squash=1.0,
             i_Color1=(0, 0, 0, 1), i_Color2=(1, 1, 1, 1), i_Mortar=(0.5, 0.5, 0.5, 1),
             i_Scale=1.0, i_Mortar_Size=0.00012, i_Brick_Width=1.9, i_Row_Height=0.09, i_Bias=0.0, i_Mortar_Smooth=0.1)
    k.l(tc.outputs["Object"], br.inputs["Vector"])
    # jede Lamelle bekommt eine eigene Verschiebung der Maserung
    ve = k.n("VectorMath", operation="MULTIPLY"); ve.inputs[1].default_value = (3.7, 9.1, 5.3)
    k.l(br.outputs["Color"], ve.inputs[0])
    va = k.n("VectorMath", operation="ADD"); k.l(tc.outputs["Object"], va.inputs[0]); k.l(ve.outputs[0], va.inputs[1])
    mp = k.n("Mapping"); mp.inputs["Scale"].default_value = (1.6, 34.0, 34.0)
    k.l(va.outputs[0], mp.inputs["Vector"])
    n1 = k.n("TexNoise", i_Scale=1.6, i_Detail=8.0, i_Roughness=0.62, i_Distortion=0.5)
    k.l(mp.outputs[0], n1.inputs["Vector"])
    mp2 = k.n("Mapping"); mp2.inputs["Scale"].default_value = (6.0, 420.0, 420.0)
    k.l(va.outputs[0], mp2.inputs["Vector"])
    n2 = k.n("TexNoise", i_Scale=1.0, i_Detail=3.0); k.l(mp2.outputs[0], n2.inputs["Vector"])
    ra = k.n("ValToRGB"); cr = ra.color_ramp
    cr.elements[0].position = 0.28; cr.elements[0].color = lin("#8a6446")
    cr.elements[1].position = 0.74; cr.elements[1].color = lin("#c9a681")
    e = cr.elements.new(0.5); e.color = lin("#ab8460")
    k.l(n1.outputs[0], ra.inputs[0])
    hs = k.n("HueSaturation")
    mv = k.n("MapRange", i_3=0.9, i_4=1.07); k.l(br.outputs["Color"], mv.inputs[0]); k.l(mv.outputs[0], hs.inputs["Value"])
    k.l(ra.outputs[0], hs.inputs["Color"])
    fi = k.n("MixRGB", blend_type="MULTIPLY", i_0=0.35)
    fr = k.n("MapRange", i_1=0.35, i_2=0.62, i_3=0.55, i_4=1.0); k.l(n2.outputs[0], fr.inputs[0])
    k.l(hs.outputs[0], fi.inputs[1]); k.l(fr.outputs[0], fi.inputs[2])
    fu = k.n("MixRGB", blend_type="MIX"); fu.inputs[2].default_value = lin("#6d4f38")
    k.l(br.outputs["Fac"], fu.inputs[0]); k.l(fi.outputs[0], fu.inputs[1]); k.l(fu.outputs[0], k.b.inputs["Base Color"])
    bu = k.n("Bump", i_Strength=0.25, i_Distance=0.0003); k.l(n2.outputs[0], bu.inputs["Height"]); k.l(bu.outputs[0], k.b.inputs["Normal"])
    return k.m


def mat_wand(farbe="#e9e4db"):
    k = N("wand").set(Base_Color=lin(farbe), Roughness=0.9)
    tc = k.n("TexCoord"); no = k.n("TexNoise", i_Scale=260.0, i_Detail=4.0)
    bu = k.n("Bump", i_Strength=0.18, i_Distance=0.0008)
    k.l(tc.outputs["Object"], no.inputs["Vector"]); k.l(no.outputs[0], bu.inputs["Height"]); k.l(bu.outputs[0], k.b.inputs["Normal"])
    return k.m


ANTHRAZIT, AKZENT = "#3b3f45", "#e8622c"   # wie im CAD-Skript
M = dict(
    schwarz=mat_einfach("tp_schwarz", "#17181a", 0.56, korn=0.25),
    schwarz2=mat_einfach("tp_schwarz_unten", "#1d1e20", 0.62, korn=0.35),
    dell=mat_einfach("dell_dunkel", "#26282b", 0.42, metall=0.35, korn=0.15),
    dellrand=mat_einfach("dell_rand", "#8d9196", 0.34, metall=0.9),
    silber=mat_einfach("alu_silber", "#b9bcc0", 0.33, metall=0.92, korn=0.06, korn_groesse=2500),
    platin=mat_einfach("platin", "#9a9da1", 0.4, metall=0.75, korn=0.06),
    grau=mat_einfach("spacegrau", "#6d7075", 0.36, metall=0.9),
    glas=mat_einfach("glas", "#050607", 0.08, coat=0.6),
    gummi=mat_einfach("gummi", "#0b0b0c", 0.8),
    loch=mat_einfach("loch", "#020202", 0.9),
    metall=mat_einfach("metall", "#c9ccd0", 0.22, metall=1.0),
    gelb=mat_einfach("gelb", "#e2b100", 0.4),
    etikett=mat_einfach("etikett", "#c9c8c2", 0.6),
    etikett2=mat_einfach("etikett_text", "#6b6b68", 0.7),
    notiz=mat_einfach("notiz", "#e8d774", 0.8),
    kabel=mat_einfach("kabel", "#1b1c1e", 0.5),
    kabelhell=mat_einfach("stecker_dunkel", "#2a2b2e", 0.42),
    dock=mat_einfach("dockkabel", AKZENT, 0.55),
    dockstecker=mat_einfach("dockstecker", "#d8d9db", 0.35),
    konsole=mat_einfach("konsole", "#141516", 0.6, korn=0.3),
    led=mat_einfach("led", "#ffffff", 0.4),
)
k_ = next(n for n in M["led"].node_tree.nodes if n.type == "BSDF_PRINCIPLED")
k_.inputs["Emission Color"].default_value = lin("#ff7a2a"); k_.inputs["Emission Strength"].default_value = 6
PETG = {}


def petg(farbe, achse):
    key = (farbe, achse)
    if key not in PETG:
        PETG[key] = mat_petg(f"petg_{farbe}_{achse}", farbe, achse)
    return PETG[key]


# ------------------------------------------------------------------ Daten laden
def lade_daten():
    pfad = A.daten or os.path.join(HIER, "..", "model", "manifest.json")
    if not os.path.exists(pfad):
        pfad = os.path.join(HIER, "platzhalter.json")
    d = json.load(open(pfad, encoding="utf-8"))
    print("DATEN", os.path.abspath(pfad))
    return d, os.path.dirname(os.path.abspath(pfad))


GRUPPEN = [("halbschale", "modul"), ("modul", "modul"), ("schale", "modul"), ("riegel", "riegel"), ("kabelhalter", "halter"), ("halter", "halter"),
           ("adapter", "adapter"), ("anschlag", "adapter"), ("fuehrung", "adapter"), ("fuss", "fuss"), ("kappe", "kappe")]


def matrix_aus(pos, rot):
    m = Matrix.Translation(pos) @ Euler([math.radians(w) for w in rot], "XYZ").to_matrix().to_4x4()
    return [list(z) for z in m]


def normalisiere(d, basis):
    """Bringt Varianten des Manifests auf ein Format: eine Zeile je Instanz, Geraete mit box."""
    tn = {t.get("id") or t["name"]: t for t in d["teile"]}
    zahl, aus = {}, []
    if not d.get("szene"):
        d["szene"] = [dict(teil=n, **i) if isinstance(i, dict) else dict(teil=n, matrix=i) for n, t in tn.items() for i in t.get("instanzen", [])]
    for e in d["szene"]:
        n = e["teil"]; t = tn.get(n, {}); i = zahl.get(n, 0); zahl[n] = i + 1
        inst = t.get("instanzen") or []
        m = e.get("matrix") or (inst[i] if i < len(inst) and isinstance(inst[i], list) else matrix_aus(e["position"], e.get("rotation", (0, 0, 0))))
        g = next((b for a, b in GRUPPEN if n.startswith(a)), e.get("gruppe") or t.get("gruppe", ""))
        aus.append(dict(t, id=n, name=f"{n}_{i}", gruppe=g, stl=e.get("stl") or t.get("szene"), matrix=m, etage=e.get("etage") or 0, farbe=e.get("farbe") or t.get("farbe")))
    d["teile"] = aus
    recherche = {}
    q = os.path.join(HIER, "..", "geraete.json")
    if os.path.exists(q):
        recherche = {g["id"]: g for g in json.load(open(q, encoding="utf-8"))["geraete"]}
    dockkabel = {k["geraet"]: k for k in d.get("dock_ziele", []) + d.get("kabel", []) if k.get("typ", "dock") == "dock"}
    for g in d["geraete"]:
        z = recherche.get(g["id"], {}); la = z.get("laden", {})
        (x, y, zz), (bx, by, bz) = g["position"], g["groesse"]
        g["box"] = [x, y, zz, x + bx, y + by, zz + bz]
        g["links"] = g.get("scharnier") != "rechts"
        g["am_scharnier"] = "ab_vorn" in la
        g["akku"] = 23 if g["id"] == "x230" else 0
        g["fuss"] = max(0, min(6, bz - z.get("dicke", bz)))      # Geraetefuesse, falls im Manifest mitgerechnet
        ab = (lambda px: px - x if g["links"] else x + bx - px)
        po = g.get("port")
        g["laden"] = (po[1] - y if g["am_scharnier"] else ab(po[0])) if po else la.get("ab_vorn", la.get("ab_scharnier", 30))
        k = dockkabel.get(g["id"])
        g["dockport"] = None
        if k and not g["am_scharnier"]:
            w = ab(k["punkte"][-1][0])
            g["dockport"] = w if abs(w - g["laden"]) > 9 else None
    return d


D, BASIS = lade_daten()
D = normalisiere(D, BASIS)
AKZENTGRUPPEN = {"halter", "riegel", "kappe"}


def matrix_mm(m):
    m = [m[i:i + 4] for i in range(0, 16, 4)] if len(m) == 16 else m
    r = Matrix(m)
    r.translation = r.translation * S
    return r


STL = {}


def lade_stl(pfad):
    if pfad not in STL:
        vorher = set(bpy.data.objects)
        bpy.ops.wm.stl_import(filepath=pfad, global_scale=S, forward_axis="Y", up_axis="Z")
        o = (set(bpy.data.objects) - vorher).pop()
        me = o.data
        me.transform(o.matrix_basis)      # der Importer legt Skalierung und Achsen am Objekt ab
        bpy.data.objects.remove(o)
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6); bm.to_mesh(me); bm.free()
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(28))
        STL[pfad] = me
    return STL[pfad]


def baue_teil(t):
    if t.get("stl") and "druckachse" not in t and t.get("groesse_druck"):
        me = lade_stl(os.path.join(BASIS, t["stl"]))
        ma = [max(v.co[a] for v in me.vertices) - min(v.co[a] for v in me.vertices) for a in range(3)]
        t["druckachse"] = "xyz"[min(range(3), key=lambda a: abs(ma[a] / S - t["groesse_druck"][2]))]
    farbe = t.get("farbe") or (AKZENT if t.get("gruppe") in AKZENTGRUPPEN else ANTHRAZIT)
    mat = petg(farbe, t.get("druckachse", "z"))
    leer = bpy.data.objects.new(t["name"], None); sc.collection.objects.link(leer)
    objs = []
    if t.get("stl"):
        me = lade_stl(os.path.join(BASIS, t["stl"]))
        o = bpy.data.objects.new(t["name"] + "_netz", me); sc.collection.objects.link(o)
        if not me.materials:
            me.materials.append(mat)
        o.material_slots[0].link = "OBJECT"; o.material_slots[0].material = mat
        objs.append(o)
    for i, b in enumerate(t.get("boxen", [])):
        objs.append(box(f"{t['name']}_b{i}", *b, mat, bev=0.7))
    for i, p in enumerate(t.get("prismen", [])):
        objs.append(prisma(f"{t['name']}_p{i}", p, mat))
    for o in objs:
        o.parent = leer
    leer.matrix_world = matrix_mm(t.get("matrix", [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]))
    leer["gruppe"] = t.get("gruppe", ""); leer["etage"] = t["etage"]; leer["teil"] = t.get("id") or t["name"]
    return leer


# ------------------------------------------------------------------ Geraete
class Geraet:
    """Lokales System: u = Dicke (0 Geraeteboden .. t Deckel), v = Tiefe ab Portseite, w = Abstand ab Scharnierkante.
    Gebaut wird hochkant (u in X, w in Z), ende() legt das Geraet per reiner Drehung flach an seinen Platz."""
    def __init__(s, g):
        s.g = g
        x0, s.y0, z0, x1, s.y1, z1 = g["box"]
        s.akku = g["akku"]
        s.x0, s.x1, s.z0, s.z1 = 0, z1 - z0 - g["fuss"], s.akku, x1 - x0
        s.t, s.L, s.H = s.x1 - s.x0, s.y1 - s.y0, s.z1 - s.z0
        s.rechts = not g["links"]; s.unten = True
        zb = z0 + g["fuss"]
        if g["links"]:      # Scharnier bei kleinem X: x = w, z = u
            s.lage = Matrix(((0, 0, 1, x0), (0, 1, 0, 0), (-1, 0, 0, zb + s.t), (0, 0, 0, 1)))
        else:               # Scharnier bei grossem X
            s.lage = Matrix(((0, 0, -1, x1), (0, 1, 0, 0), (1, 0, 0, zb), (0, 0, 0, 1)))
        s.vorher = set(bpy.data.objects)

    def welt(s, x, y, z): return tuple(s.lage @ Vector((x, y, z)))
    def X(s, u): return s.x0 + u if s.rechts else s.x1 - u
    def Z(s, w): return s.z0 + w if s.unten else s.z1 - w

    def slab(s, n, u0, u1, v0, v1, w0, w1, r, mat, bev=1.0):
        return platte(f"{s.g['id']}_{n}", s.X(u0), s.X(u1), s.y0 + v0, s.Z(w0), s.y0 + v1, s.Z(w1), r, mat, bev)

    def kasten(s, n, u0, u1, v0, v1, w0, w1, mat, bev=0.3):
        return box(f"{s.g['id']}_{n}", s.X(u0), s.y0 + v0, s.Z(w0), s.X(u1), s.y0 + v1, s.Z(w1), mat, bev)

    def port(s, w, u, hoch, breit, rahmen=None, r=0.45, tief=0.25):
        """Oeffnung in der Portseite (v = 0): hoch entlang w, breit entlang u."""
        def fl(n, h, b, v, mat):
            pts = rundeck(s.X(u) - b / 2, s.Z(w) - h / 2, s.X(u) + b / 2, s.Z(w) + h / 2, r * min(b, h), 6)
            me = bpy.data.meshes.new(n)
            me.from_pydata([(a * S, (s.y0 + v) * S, c * S) for a, c in pts], [], [tuple(range(len(pts)))])
            return add(me, f"{s.g['id']}_{n}", mat)
        if rahmen:
            fl("rahmen", hoch + 0.9, breit + 0.9, -0.05, rahmen)
        fl("port", hoch, breit, -0.1, M["loch"])

    def usbc(s, w, u): s.port(w, u, 8.6, 2.9, M["metall"], 0.5)
    def usba(s, w, u): s.port(w, u, 13.2, 5.4, M["metall"], 0.08); s.zunge(w, u, 11, 1.6)
    def hdmi(s, w, u): s.port(w, u, 14.5, 5.0, M["metall"], 0.18)
    def zunge(s, w, u, h, b):
        box(f"{s.g['id']}_zunge", s.X(u) - b / 2 + 0.7, s.y0 - 0.14, s.Z(w) - h / 2, s.X(u) + b / 2 + 0.7, s.y0 - 0.12, s.Z(w) + h / 2, M["gummi"], 0)

    def gitter(s, w0, n, u0, u1, h=1.5, abst=3.0):
        for i in range(n):
            s.port(w0 + i * abst, (u0 + u1) / 2, h, u1 - u0, None, 0.4)

    def boden(s, mat_fuss, luefter=((60, 70), (200, 70)), etikett=False):
        """Details auf der Geraeteunterseite (u = 0)."""
        for v in (20, s.L - 60):
            for w in (14, s.H - 20):
                s.kasten("fuss", -max(1.2, s.g["fuss"]) + .05, 0.2, v, v + 40, w, w + 6, mat_fuss, 0.5)
        for v0, br in luefter:
            for i in range(9):
                s.kasten("luft", -0.06, 0.2, v0, v0 + br, 42 + i * 4.2, 43.8 + i * 4.2, M["loch"], 0)
        for v in (10, s.L / 2, s.L - 10):
            for w in (30, s.H - 32):
                a = (s.X(-0.08), s.y0 + v, s.Z(w)); b = (s.X(0.3), s.y0 + v, s.Z(w))
                zyl("schraube", a, b, 2.3, M["metall"], 16)
        if etikett:
            s.kasten("etikett", -0.12, 0.1, s.L * .55, s.L * .55 + 62, s.H * .56, s.H * .56 + 26, M["etikett"], 0)
            for i in range(5):
                s.kasten("zeile", -0.16, 0, s.L * .55 + 4, s.L * .55 + 34 + (i * 7) % 19, s.H * .56 + 4 + i * 4, s.H * .56 + 5.2 + i * 4, M["etikett2"], 0)

    def buchse(s, v, u, ringe):
        """Runde Netzbuchse in der Scharnierkante. ringe: (Radius, Ueberstand, Material)"""
        for r, h, m in ringe:
            zyl("dc", (s.X(u), s.y0 + v, s.Z(-h)), (s.X(u), s.y0 + v, s.Z(6)), r, m, 32)

    def klapp(s, m_unten, m_deckel, teil=0.6, spalt=0.9, r=7, bev=1.1, rand=None, scharniere=None):
        t = s.t
        ub = t * teil
        s.slab("gehaeuse", 0, ub, 0, s.L, 0, s.H, r, m_unten, bev)
        s.slab("deckel", ub + spalt, t, 0.6, s.L - 0.6, 6, s.H - 0.4, r, m_deckel, bev * 0.8)
        s.slab("spalt", ub - 0.3, ub + spalt + 0.3, 3, s.L - 3, 9, s.H - 3, r * 0.8, M["gummi"], 0)
        if rand:
            s.slab("rand", ub + spalt - 0.02, ub + spalt + 1.4, 0.3, s.L - 0.3, 5.6, s.H, r, rand, 0.4)
        # Scharniere: zwei Rollen, dazwischen Luftschlitz
        for v0, v1 in scharniere or ((26, 62), (s.L - 62, s.L - 26)):
            zyl("scharnier", (s.X(ub + spalt / 2), s.y0 + v0, s.Z(5.2)), (s.X(ub + spalt / 2), s.y0 + v1, s.Z(5.2)), min(4.6, t * .22), M["gummi"], 24, 0.5)
        return ub

    def ende(s):
        leer = bpy.data.objects.new("geraet_" + s.g["id"], None); sc.collection.objects.link(leer)
        for o in set(bpy.data.objects) - s.vorher - {leer}:
            if o.parent is None:
                o.parent = leer
        m = s.lage.copy(); m.translation = m.translation * S
        leer.matrix_world = m
        leer["etage"] = s.g["etage"]; leer["geraet"] = s.g["id"]
        return leer


PORTS = {}


def baue_geraet(g):
    d = Geraet(g); i = g["id"].lower(); L = g.get("laden"); K = g["dockport"]
    if "x230" in i:
        # linke Seite vorn: Luftauslass, zwei USB, Bildausgang. Netzbuchse (gelb) oben in der Scharnierkante.
        ub = d.klapp(M["schwarz2"], M["schwarz"], 0.62, 1.0, 5, 1.0, scharniere=((d.L - 46, d.L - 14), (18, 46)))
        a = g.get("akku", 23)
        d.slab("akku", 1.5, ub + 3.5, (L or 64) + 14, d.L - 50, -a, 12, 9, M["schwarz2"], 5.5)
        d.kasten("akkufuge", ub * .45, ub * .45 + .5, (L or 64) + 13.6, d.L - 49.6, -a + 6, 4, M["loch"], 0)
        d.buchse(L or 64, ub * .5, ((5.8, .1, M["gummi"]), (4.9, .5, M["gelb"]), (3.4, .55, M["loch"]), (.7, .6, M["metall"])))
        d.gitter(16, 13, ub * .2, ub * .8, 1.6, 3.1)
        d.port(74, ub * .5, 18, 7.5, M["metall"], .15)
        d.usba(100, ub * .5); d.usba(122, ub * .5)
        d.port(150, ub * .45, 30, 2.2, None, .3)
        d.boden(M["gummi"], ((70, 60),), True)
    elif "6510" in i:
        # linke Seite vorn: Luftauslass in der Mitte, Netzbuchse oben in der Scharnierkante
        ub = d.klapp(M["dell"], M["dell"], 0.62, 1.0, 6, 1.2, rand=M["dellrand"], scharniere=((30, 66), (d.L - 66, d.L - 30)))
        d.buchse(L or 10, ub * .5, ((5.6, .1, M["metall"]), (4.5, .2, M["loch"]), (.6, .3, M["metall"])))
        d.port(26, ub * .5, 17, 7.5, M["metall"], .15); d.usba(50, ub * .5); d.usba(68, ub * .5)
        d.gitter(92, 17, ub * .16, ub * .84, 2.0, 3.6)
        d.port(178, ub * .5, 5, 5, M["metall"], .5); d.port(188, ub * .5, 5, 5, M["metall"], .5)
        d.port(220, ub * .4, 54, 3, None, .1)
        d.boden(M["gummi"], ((40, 64), (240, 80)), True)
    elif "surface" in i:
        t = d.t; dick = min(t, 8.6)
        d.slab("rumpf", 0, dick - 1.2, 0, d.L, 0, d.H, 6, M["platin"], 0.9)
        d.slab("glas", dick - 1.3, dick, 0.4, d.L - 0.4, 0.4, d.H - 0.4, 6, M["glas"], 0.5)
        d.slab("staender", -0.05, 0.6, 3, d.L - 3, 2, d.H * .56, 4, M["platin"], 0.2)
        d.kasten("fuge", -0.08, 0.4, 2, d.L - 2, d.H * .56, d.H * .56 + .7, M["loch"], 0)
        d.usbc(L or 62, dick * .5); d.usba((L or 62) + 18, dick * .5)
        d.port((L or 62) + 72, dick * .5, 27, 3.4, M["metall"], .5)
    elif "ipad" in i:
        d.slab("rumpf", 0, d.t - .8, 0, d.L, 0, d.H, 18, M["grau"], 0.8)
        d.slab("glas", d.t - .9, d.t, .5, d.L - .5, .5, d.H - .5, 17.5, M["glas"], 0.4)
        d.usbc(L or d.H / 2, d.t * .5)
        for s_ in (-1, 1):
            for n in range(6):
                d.port((L or d.H / 2) + s_ * (24 + n * 4), d.t * .5, 1.8, 1.8, None, .5)
    elif "probook" in i:
        ub = d.klapp(M["silber"], M["silber"], 0.6, 0.8, 9, 1.4)
        w = L or 44
        u = ub * .48
        if K:
            d.usbc(w, u); d.usbc(K, u)
        else:
            d.usbc(w, u)
        d.hdmi(max(w, K or 0) + 20, u); d.usba(max(w, K or 0) + 40, u)
        d.port(max(20, w - 24), u, 6.5, 2.6, None, .3)
        d.boden(M["gummi"])
    else:  # ThinkPad E15 / E16
        ub = d.klapp(M["schwarz2"], M["schwarz"], 0.6, 0.8, 6, 0.9)
        w = L or 28; u = ub * .5
        d.usbc(w, u)
        if K:
            d.usbc(K, u)
        b = max(w, K or 0)
        d.hdmi(b + 20, u); d.usba(b + 42, u); d.port(b + 62, u, 5, 5, M["gummi"], .5)
        d.boden(M["gummi"], ((50, 86), (210, 86)), True)
        d.kasten("led", u - .5, u + .5, -0.12, .3, max(8, w - 10), max(8, w - 10) + 1.4, M["led"], 0)
    if not g["am_scharnier"]:      # USB-C sitzt in der Gehaeusehaelfte, nicht in der Dickenmitte
        u = dick * .5 if "surface" in i else d.t * .5 if "ipad" in i else (ub * .48 if "probook" in i else ub * .5)
        la = d.welt(d.X(u), d.y0, d.Z(L))
        PORTS[g["id"]] = dict(laden=la, dock=d.welt(d.X(u), d.y0, d.Z(K)) if K else la)
    else:
        PORTS[g["id"]] = dict(laden=d.welt(d.X(ub * .5), d.y0 + L, d.Z(0)), dock=None)
    if g.get("port"):
        print("PORT", g["id"], "Manifest", [round(q, 1) for q in g["port"]], "Modell", [round(q, 1) for q in PORTS[g["id"]]["laden"]])
    return d.ende()


# ------------------------------------------------------------------ Kabel
def glaette(pts, n=14):
    p = [Vector(q) for q in pts]
    p = [p[0] * 2 - p[1]] + p + [p[-1] * 2 - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        # zentripetale Catmull-Rom-Kurve: keine Schlaufen
        t = [0]
        for q, r in ((a, b), (b, c), (c, d)):
            t.append(t[-1] + max(1e-4, (r - q).length) ** 0.5)
        for j in range(n):
            x = t[1] + (t[2] - t[1]) * j / n
            A1 = a.lerp(b, (x - t[0]) / (t[1] - t[0])); A2 = b.lerp(c, (x - t[1]) / (t[2] - t[1])); A3 = c.lerp(d, (x - t[2]) / (t[3] - t[2]))
            B1 = A1.lerp(A2, (x - t[0]) / (t[2] - t[0])); B2 = A2.lerp(A3, (x - t[1]) / (t[3] - t[1]))
            out.append(B1.lerp(B2, (x - t[1]) / (t[2] - t[1])))
    return out + [p[-2]]


def baue_kabel(k, name):
    dock = k.get("typ") == "dock"
    m_k, m_s = (M["dock"], M["dockstecker"]) if dock else (M["kabel"], M["kabelhell"])
    pts = [Vector(p) for p in k["punkte"]]
    q = (PORTS.get(k.get("geraet")) or {}).get(k.get("typ"))
    if q:            # Kabelende auf den modellierten Port ziehen, zum Halter hin auslaufend
        dv = Vector(q) - pts[-1]
        for n, a in ((1, 1), (2, 1), (3, 1), (4, .5)):
            pts[-n] = pts[-n] + dv * a
    ziel = pts[-1]
    ri = (pts[-1] - pts[-2]).normalized()
    laenge = 21 if k.get("stecker") != "rund" else 24
    hinten = ziel - ri * laenge
    vor = [p for p in pts[:-1] if (p - ziel).dot(ri) < -laenge - 6 or (p - ziel).length > laenge + 20]
    weg = glaette([tuple(p) for p in vor] + [tuple(hinten - ri * 9), tuple(hinten + ri * 2)])
    cu = bpy.data.curves.new(name, "CURVE"); cu.dimensions = "3D"
    cu.bevel_depth = k.get("radius", 2.0) * S; cu.bevel_resolution = 5
    sp = cu.splines.new("POLY"); sp.points.add(len(weg) - 1); sp.use_smooth = True
    for q, p in zip(sp.points, weg):
        q.co = (p.x * S, p.y * S, p.z * S, 1)
    objs = [add(cu, name, m_k)]
    R = ri.to_track_quat("Z", "Y").to_matrix().to_4x4()
    # lokale Achsen des Steckers: Z = Steckrichtung, lange Seite des USB-C soll waagerecht liegen
    hoch = Vector((1, 0, 0)) if abs(ri.x) < 0.9 else Vector((0, 1, 0)); q = hoch.cross(ri).normalized(); hoch = ri.cross(q)
    R = Matrix((q, hoch, ri)).transposed().to_4x4()
    def stueck(n, bx, by, z0, z1, mat, r):
        p2 = rundeck(-bx / 2, -by / 2, bx / 2, by / 2, r, 6); c = len(p2)
        v = [(a * S, b * S, z0 * S) for a, b in p2] + [(a * S, b * S, z1 * S) for a, b in p2]
        f = [tuple(range(c - 1, -1, -1)), tuple(range(c, 2 * c))] + [(i, (i + 1) % c, c + (i + 1) % c, c + i) for i in range(c)]
        me = bpy.data.meshes.new(n); me.from_pydata(v, [], f)
        o = add(me, f"{name}_{n}", mat); fase(o, 0.7, 3)
        o.matrix_world = Matrix.Translation(ziel * S) @ R
        objs.append(o)
    rad = k.get("radius", 2.0)
    if k.get("stecker") == "rund":
        stueck("kragen", 11, 11, -laenge + 2, -0.6, m_s, 5.4); stueck("tuelle", 8, 8, -laenge - 7, -laenge + 3, m_k, 3.9)
        stueck("ring", 7.6, 7.6, -0.8, 3, M["metall"], 3.7)
    else:
        stueck("huelle", 6.6, 11.6, -laenge + 1, -0.9, m_s, 2.6); stueck("tuelle", rad * 2 + 1.6, rad * 2 + 1.8, -laenge - 9, -laenge + 2, m_k, rad + .7)
        stueck("zunge", 2.5, 8.3, -1.2, 4, M["metall"], 1.2)
    leer = bpy.data.objects.new("kabel_" + name, None); sc.collection.objects.link(leer)
    for o in objs:
        mw = o.matrix_world.copy(); o.parent = leer; o.matrix_world = mw
    leer["etage"] = k.get("etage") or 0; leer["geraet"] = k.get("geraet", ""); leer["typ"] = k.get("typ", "")
    return leer


# ------------------------------------------------------------------ Umgebung
def konsole(x, y):
    """Schlichter schwarzer Quader 151 x 151 x 301 mm mit Lochplatte oben, nur als Groessenvergleich."""
    b, h = 151, 301
    box("konsole", x, y, 4, x + b, y + b, h - 5, M["konsole"], 1.6, 3)
    box("konsole_fuss", x + 14, y + 14, 0, x + b - 14, y + b - 14, 5, M["gummi"], 1)
    lo, n = [], 13
    for r in range(n):
        for c in range(n):
            cx = 8.5 + c * 11.2; cy = 8.5 + r * 11.2
            lo.append([(x + cx + 4.6 * math.cos(w * math.pi / 9), y + cy + 4.6 * math.sin(w * math.pi / 9)) for w in range(18)])
    prisma("konsole_deckel", dict(achse="z", von=h - 5, bis=h, kontur=rundeck(x + .4, y + .4, x + b - .4, y + b - .4, 3), loecher=lo), M["konsole"])
    box("konsole_innen", x + 3, y + 3, h - 4.95, x + b - 3, y + b - 3, h - 4.8, M["loch"], 0)


def flaeche(name, ecken, mat):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(c * S for c in e) for e in ecken], [], [(0, 1, 2, 3)])
    return add(me, name, mat)


def licht(name, typ, pos, ziel, energie, farbe, groesse=300, spread=None):
    l = bpy.data.lights.new(name, typ); l.energy = energie; l.color = farbe
    if typ == "AREA":
        l.shape = "RECTANGLE"; l.size = groesse[0] * S if isinstance(groesse, tuple) else groesse * S
        l.size_y = groesse[1] * S if isinstance(groesse, tuple) else groesse * S
        if spread:
            l.spread = math.radians(spread)
    o = add(l, name)
    v = (Vector(ziel) - Vector(pos))
    o.matrix_world = Matrix.Translation(Vector(pos) * S) @ v.to_track_quat("-Z", "Y").to_matrix().to_4x4()
    return o


def welt(farbe, st):
    w = bpy.data.worlds.new("welt"); sc.world = w
    try:
        w.use_nodes = True
    except Exception:
        pass
    b = next((n for n in w.node_tree.nodes if n.type == "BACKGROUND"), None)
    if b is None:
        b = w.node_tree.nodes.new("ShaderNodeBackground"); o = w.node_tree.nodes.new("ShaderNodeOutputWorld")
        w.node_tree.links.new(b.outputs[0], o.inputs[0])
    b.inputs[0].default_value = (*farbe, 1); b.inputs[1].default_value = st


# ------------------------------------------------------------------ Aufbau
M["filz"] = mat_einfach("filz", "#2c2d30", 0.95, korn=0.6, korn_groesse=1800)
M["lader"] = mat_einfach("lader", "#2a2c30", 0.45)
AUSZUG = 160
T = D["turm"]; TB, TT, HT = T["breite"], T["tiefe"], T["hoehe"]
ETAGEN = {e["nr"]: e for e in T["etagen"]}
OBEN = max(ETAGEN)
ENR = {g["id"]: g["etage"] for g in D["geraete"]}
WE = A.etage or ENR.get("probook", OBEN)      # Wechsel-Etage
XE = A.etage or OBEN                          # Explosions-Etage
teile = [baue_teil(t) for t in D["teile"]]
geraete = [baue_geraet(g) for g in D["geraete"]]
if A.preset == "wechsel":
    for g in D["geraete"]:
        for k in D["kabel"]:
            if g["etage"] == WE and k["geraet"] == g["id"] and k.get("typ") == "laden":
                # Geraet kommt nach vorn, das Kabel gleitet durch die Oese mit und legt sich in einem Bogen vor den Port
                px, py, pz = PORTS[g["id"]]["laden"]; py -= AUSZUG
                i = max(n for n, q in enumerate(k["punkte"]) if q[1] > 28)
                ox, oy, oz = k["punkte"][i]; a = -1 if g["links"] else 1
                PORTS[g["id"]]["laden"] = (px, py, pz)
                k["punkte"] = k["punkte"][:i + 1] + [[ox, oy - 30, oz], [ox + a * 5, oy - 80, oz + 2], [ox + a * 6, py + 30, pz], [ox + a * 2, py - 22, pz], [(ox * 2 + px) / 3, py - 58, pz],
                                                     [px + a * 6, py - 64, pz], [px, py - 50, pz], [px, py - 34, pz], [px, py, pz]]
kabel = [baue_kabel(k, f"{k.get('typ','k')}_{k.get('geraet', i)}") for i, k in enumerate(D.get("kabel", []))]
GB = TB
bpy.context.view_layer.update()


def verschiebe(o, dx, dy, dz):
    o.matrix_world = Matrix.Translation((dx * S, dy * S, dz * S)) @ o.matrix_world


def verstecke(o):
    for c in [o] + list(o.children_recursive):
        c.hide_render = True


def mitte(o):
    bpy.context.view_layer.update()
    e = [(c.matrix_world @ Vector(q)) / S for c in o.children for q in c.bound_box]
    return [(min(p[a] for p in e) + max(p[a] for p in e)) / 2 for a in range(3)]


STUDIO = A.preset == "explosion"
ZE = ETAGEN[XE]["z"]; HE = ETAGEN[XE]["hoehe"]
if STUDIO:
    # eine Etage zerlegt: Fuesse und Kappen des Turms ruecken an diese Etage heran
    for o in teile:
        g = o["gruppe"]; x, y, z = mitte(o); a = -1 if x < TB / 2 else 1; vorn = y < 148
        if g == "fuss":
            verschiebe(o, a * 50, 0, ZE - T["fuss_hoehe"] - 82)
        elif g == "kappe":
            verschiebe(o, a * 50, 0, ZE + HE - HT + 76)
        elif o["etage"] != XE:
            verstecke(o)
        elif g == "modul":
            verschiebe(o, a * 50, 0, 0)
        elif g in ("riegel", "halter"):
            verschiebe(o, a * (165 if g == "riegel" else 80), 0, 0)      # Riegel weiter heraus, sonst verdeckt ihn die Wand
        elif g == "adapter":
            verschiebe(o, *((0, -40, 185) if o["teil"].startswith("anschlag") else (a * 14, 0, 128)))
    for o in kabel + geraete:
        verstecke(o)
if A.preset == "wechsel":
    for o in geraete:
        if o["etage"] == WE:
            verschiebe(o, 0, -AUSZUG, 0)
if A.preset == "stapeln":
    # leeres Modul schwebt ueber der obersten Etage; die Kappen sind abgezogen und sitzen schon auf dem neuen Modul
    neu = max((e for e in T["etagen"] if e["modul"] == "flach"), key=lambda e: e["nr"])
    dz = HT - neu["z"] + A.luft
    dreh = Vector((0, 266 * S, (HT + A.luft) * S))      # Kippachse: hintere Unterkante
    KP = Matrix.Translation(dreh) @ Matrix.Rotation(math.radians(-A.kipp), 4, "X") @ Matrix.Translation(-dreh)
    for o in list(teile):
        if o["gruppe"] == "modul" and o["etage"] == neu["nr"]:
            c = o.copy(); sc.collection.objects.link(c)
            for q in o.children:
                qc = q.copy(); sc.collection.objects.link(qc); qc.parent = c
            verschiebe(c, 0, 0, dz); c.matrix_world = KP @ c.matrix_world
        elif o["gruppe"] == "kappe":
            verschiebe(o, 0, 0, neu["hoehe"] + A.luft); o.matrix_world = KP @ o.matrix_world

if STUDIO:
    m = mat_einfach("studio", "#7f8a92", 0.8)
    n, r, y1, zb = 16, 500, 900, ZE - 150
    prof = [(-3000, zb)] + [(y1 + r * math.sin(math.radians(90 * i / n)), zb + r - r * math.cos(math.radians(90 * i / n))) for i in range(n + 1)] + [(y1 + r, 4000)]
    v = [(x * S, a * S, b * S) for a, b in prof for x in (-4000, 4000)]
    me = bpy.data.meshes.new("hohlkehle"); me.from_pydata(v, [], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(len(prof) - 1)])
    o = add(me, "hohlkehle", m)
    for p in me.polygons:
        p.use_smooth = True
    welt((0.9, 0.95, 1.0), 0.35)
    zi = (150, 140, ZE)
    licht("haupt", "AREA", (900, -700, ZE + 1100), zi, 34, (1, 0.93, 0.84), (700, 700))
    licht("kante", "AREA", (-900, 500, ZE + 700), zi, 22, (0.82, 0.9, 1), (500, 900))
    licht("front", "AREA", (-300, -1300, ZE + 300), zi, 11, (1, 1, 1), (900, 700))
else:
    TV, TH, WY = -620, 577, 580
    box("tisch", -1100, TV, -32, 1500, TH, 0, mat_holz(), 2.0, 3)
    flaeche("wand", [(-3000, WY, -1200), (3500, WY, -1200), (3500, WY, 2600), (-3000, WY, 2600)], mat_wand())
    flaeche("boden", [(-3000, -4000, -720), (3500, -4000, -720), (3500, WY, -720), (-3000, WY, -720)], mat_einfach("boden", "#5b5148", 0.6))
    konsole(TB + 124, 152)
    M["lader"] = mat_einfach("lader", "#2a2c30", 0.45)
    box("leiste", -180, 498, 0, 470, 548, 36, M["lader"], 5, 4)      # Steckdosenleiste hinten, dort enden die Ladekabel
    ro = mat_einfach("dose", "#4a4d52", 0.4)
    for i in range(10):
        zyl("dose", (-146 + i * 64, 523, 36), (-146 + i * 64, 523, 36.4), 20, M["gummi"], 32); zyl("dose_rand", (-146 + i * 64, 523, 35), (-146 + i * 64, 523, 36.2), 22, ro, 32)
    dk = next((k for k in D["kabel"] if k["typ"] == "dock"), None)
    if dk and D.get("dock"):      # schlichter Quader als Dock, die Buchse liegt am Kabelanfang
        dx, dy, dz = dk["punkte"][0]
        qx, qy, _ = D["dock"]["position"]
        box("dock", dx + 1, qy - 36, 1.5, 2 * qx - dx, qy + 36, 25, mat_einfach("dock_quader", "#33363b", 0.42, korn=0.2), 4, 4)
        box("dock_fuss", dx + 7, qy - 30, 0, 2 * qx - dx - 6, qy + 30, 2, M["gummi"], .4)
        box("dock_led", 2 * qx - dx - 9, qy - 36.1, 12, 2 * qx - dx - 7, qy - 35, 13.5, M["led"], 0)
        box("dock_stecker", dx - 20, dy - 5.8, dz - 3.3, dx + 1.5, dy + 5.8, dz + 3.3, M["dockstecker"], 2, 3)
    welt((0.80, 0.88, 1.0), 0.30)
    # warmes Seitenlicht von rechts zeichnet Kanten, kuehles Fensterlicht von links vorn fuellt
    zi = (150, 120, 150)
    licht("lampe", "AREA", (1040, 60, 900), zi, 17.0, (1.0, 0.78, 0.55), (240, 240))
    licht("fenster", "AREA", (-1000, -1100, 1150), zi, 36, (0.86, 0.92, 1.0), (900, 1200))
    licht("wandlicht", "AREA", (TB + 30, 400, 480), (TB - 40, 523, 120), 0.5, (1.0, 0.74, 0.50), (420, 160))
    licht("front", "AREA", (420, -1500, 620), (170, 0, 150), 16, (1.0, 0.95, 0.9), (1000, 500))
    licht("kante", "AREA", (-150, 300, 1350), (150, 120, 280), 9, (1.0, 0.97, 0.93), (700, 250))
    if A.preset == "front":        # weiches Licht auf Kamerahoehe, sonst sind die Anschlaege tief in den Faechern schwarz
        licht("kameralicht", "AREA", (300, -1420, 262), (150, 200, 190), 2.6, (1.0, 0.97, 0.94), (420, 260))
    if A.preset == "stapeln":      # hellt die Unterseite des schwebenden Moduls auf, damit die Taschen lesbar sind
        licht("unten", "AREA", (520, -520, 120), (230, 60, HT + A.luft), 1.1, (1.0, 0.96, 0.92), (260, 260))

# ------------------------------------------------------------------ Kameras
VO = next((mitte(o) for o in teile if o["gruppe"] == "halter" and o["etage"] == OBEN and mitte(o)[1] < 148 and mitte(o)[0] > TB / 2), (TB + 5, 43, HT - 30))   # Kabelhalter vorn rechts, oberste Etage
KAM = dict(  # Position, Ziel, Brennweite, Blende, Schaerfepunkt, Seitenverhaeltnis
    hero=((715, -985, 494), (266, 70, 147), 54, 9, (260, 0, 220), 10 / 16),
    front=((TB / 2 + 105, -1300, 268), (TB / 2 + 116, 0, 162), 69, 11, (TB / 2, 0, 165), 10 / 16),
    explosion=((-560, -860, ZE + 560), (136, 126, ZE + 24), 65, 16, (60, 40, ZE), 5 / 4),
    detail=((500, -225, 362), (280, 6, 277), 55, 11, (300, 36, 286), 10 / 16),
    wechsel=((735, -1065, 524), (270, 0, 151), 53, 9, (220, -120, 240), 10 / 16),
    stapeln=((505, -470, HT - 142), (188, 80, HT + 2), 50, 14, (296, 40, HT + 30), 5 / 4),
)
pos, ziel, brenn, bl, scharf, sv = KAM[A.preset]
if A.kam:
    q = [float(c) for c in A.kam.split(",")]; pos, ziel, brenn = q[:3], q[3:6], q[6]
cam = bpy.data.cameras.new("kamera"); cam.lens = brenn; cam.clip_start = 0.01
cam.dof.use_dof = True; cam.dof.aperture_fstop = bl
v = Vector(ziel) - Vector(pos)
cam.dof.focus_distance = (Vector(scharf) - Vector(pos)).dot(v.normalized()) * S
ko = add(cam, "kamera")
ko.matrix_world = Matrix.Translation(Vector(pos) * S) @ v.to_track_quat("-Z", "Y").to_matrix().to_4x4()
sc.camera = ko

# ------------------------------------------------------------------ Pruefung
def pruefe():
    from mathutils.bvhtree import BVHTree
    dg = bpy.context.evaluated_depsgraph_get()
    def baum(o):
        e = o.evaluated_get(dg); me = e.to_mesh(); mw = o.matrix_world
        t = BVHTree.FromPolygons([mw @ v.co for v in me.vertices], [p.vertices[:] for p in me.polygons]); e.to_mesh_clear(); return t
    rack = [(o["teil"] + f"/{o['etage']}", baum(c)) for o in teile for c in o.children if not c.hide_render]
    kern = ("gehaeuse", "deckel", "akku", "rumpf", "glas")
    ger = [(o["geraet"], c.name, baum(c)) for o in geraete for c in o.children if any((c.name.split("_", 1) + [""])[1].startswith(q) for q in kern)]
    schlecht = 0
    for o in kabel:
        cu = next(c for c in o.children if c.type == "CURVE")
        r_ = cu.data.bevel_depth
        P_ = [cu.matrix_world @ q.co.to_3d() for q in cu.data.splines[0].points]
        eng = {}
        for n, b in rack + [(f"{g}:{c}", b) for g, c, b in ger]:
            m = min((b.find_nearest(p, 0.03)[3] if b.find_nearest(p, 0.03)[0] else 9, i) for i, p in enumerate(P_))
            if m[0] < 1 and (n not in eng or (m[0] - r_) / S < eng[n][0]):      # gleiche Namen: der engste Wert zaehlt
                eng[n] = ((m[0] - r_) / S, P_[m[1]] / S)
        for n, (a, p) in sorted(eng.items(), key=lambda q: q[1][0])[:3]:
            z = "  DURCHDRINGUNG" if a < -0.15 else ""; schlecht += bool(z)
            print(f"PRUEF {o.name:24s} {n:28s} Abstand {a:6.2f} mm bei ({p.x:.0f},{p.y:.0f},{p.z:.0f}){z}")
        tisch = min(p.z for p in P_) - r_
        if tisch < -0.0003:
            schlecht += 1; print(f"PRUEF {o.name} {tisch / S:.1f} mm im Tisch")
    for o in geraete:       # 0,1 mm anheben: aufliegen ist kein Schneiden
        verschiebe(o, 0, 0, 0.1)
    bpy.context.view_layer.update()
    ger = [(o["geraet"], c.name, baum(c)) for o in geraete for c in o.children if any((c.name.split("_", 1) + [""])[1].startswith(q) for q in kern)]
    for g, c, b in ger:
        for n, t in rack:
            u = b.overlap(t)
            if u:
                schlecht += 1; print(f"PRUEF Geraet {g} ({c}) schneidet {n}: {len(u)} Flaechenpaare")
    e = [(c.matrix_world @ Vector(q)) / S for o in teile for c in o.children for q in c.bound_box]
    ma = [(min(p[a] for p in e), max(p[a] for p in e)) for a in range(3)]
    print("MASS Teile x {:.1f}..{:.1f}  y {:.1f}..{:.1f}  z {:.1f}..{:.1f}".format(*[q for a in ma for q in a]), f"| Manifest: {TB} x {TT} x {HT}")
    print("PRUEF Ergebnis:", "ok" if not schlecht else f"{schlecht} Stellen")


if A.pruefen:
    bpy.context.view_layer.update(); pruefe(); sys.stdout.flush(); os._exit(0)

# ------------------------------------------------------------------ Rendern
sc.render.engine = "CYCLES"
cy = sc.cycles
if A.rechner == "gpu":
    pr = bpy.context.preferences.addons["cycles"].preferences
    pr.compute_device_type = "METAL"; pr.get_devices()
    for d in pr.devices:
        d.use = d.type == "METAL"
    cy.device = "GPU"
else:
    cy.device = "CPU"
sc.render.threads_mode = "FIXED"; sc.render.threads = A.threads
cy.samples = A.samples; cy.use_adaptive_sampling = True; cy.adaptive_threshold = 0.02 if A.samples >= 48 else 0.03
cy.use_denoising = True; cy.denoiser = "OPENIMAGEDENOISE"
cy.max_bounces = 6; cy.diffuse_bounces = 3; cy.glossy_bounces = 3; cy.transmission_bounces = 2
cy.caustics_reflective = False; cy.caustics_refractive = False; cy.sample_clamp_indirect = 6
sc.render.use_persistent_data = False
sc.render.resolution_x = A.breite
sc.render.resolution_y = A.hoehe or round(A.breite * sv)
sc.view_settings.view_transform = "AgX"
try:
    sc.view_settings.look = "AgX - Medium High Contrast"
except Exception as e:
    print("look:", e)
sc.view_settings.exposure = 0.0
sc.render.image_settings.file_format = "PNG"
sc.render.filepath = os.path.abspath(A.out or os.path.join(HIER, f"test_{A.preset}.png"))
if A.blend:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(A.blend))
print("FARBE", sc.display_settings.display_device, sc.view_settings.view_transform, "|", sc.view_settings.look, "|", sc.view_settings.exposure)
print(f"AUFBAU {time.time() - t0:.1f}s, Objekte {len(bpy.data.objects)}")
t1 = time.time()
bpy.ops.render.render(write_still=True)
print(f"RENDER {time.time() - t1:.1f}s -> {sc.render.filepath}")
