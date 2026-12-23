"""Laptop-Rack: parametrisches Modell (build123d). Alle Masse in mm.

Aufruf:  python rack.py [zielordner]     erzeugt teile/, szene/, step/, manifest.json, laptop-rack.3mf
Achsen:  X = Breite (links -> rechts), Y = Tiefe (0 = vorn, + = hinten), Z = hoch (Tisch = 0)
"""
import json, math, sys, datetime
from pathlib import Path
from build123d import *

# ---------------------------------------------------------------- Hauptmasse
FAECHER   = 6       # Anzahl Faecher
RASTER    = 50.0    # Abstand von Fach zu Fach
LUFT      = 0.4     # Spalt zwischen zwei Traegern
WAND      = 3.2     # Dicke der Traegerwand (4 Bahnen je Seite)
TIEFE     = 236.0   # Traegertiefe, passt gerade auf das P1S-Bett
Z_TRAEGER = 14.0    # Unterkante Traeger ueber dem Tisch
SATTEL_H  = 14.0    # Hoehe der beiden Auflagen
SATTEL_T  = 28.0    # Tiefe der beiden Auflagen
SATTEL_Y  = (16.0, 200.0)   # Vorderkante vordere / hintere Auflage
WAND_VORN, WAND_HINTEN = 108.0, 118.0   # Oberkante der Wand
FUEHR_T   = 2.4     # Fuehrung steht so weit nach innen vor (45-Grad-Schwalbenschwanz)
FUEHR_HALS= 18.0    # breite Rippe, versteift die Wand
ADAPTER_H = 78.0    # Hoehe der Adapter ueber der Auflage
ADAPTER_BODEN = 2.4
FILZ      = 1.5     # selbstklebender Filz
SPIEL     = 0.75    # Luft je Seite zwischen Filz und Geraet
PASS      = 0.3     # Steckspiel je Seite
GERAET_Y  = -4.0    # Vorderkante aller Geraete
# Kabel: Mast steckt vorn am Traeger in der Luecke zwischen zwei Geraeten, Reiter laeuft darauf
MAST_X    = RASTER - 0.4            # Mastmitte (Traegerachsen)
MAST_D    = 7.0                     # Dicke in X
MAST_VORN = -18.0                   # Vorderkante
MAST_KURZ, MAST_LANG = 131.0, 252.0 # Oberkante ueber dem Tisch
PFOSTEN_Y = (3.0, 14.0)             # Steckplatz am Traeger
PFOSTEN_Z = 90.0
NUT_BODEN = 3.0
TEILUNG   = 6.0                     # Rastschritt der Reiter
OESE_LADE, MAUL_LADE = 6.0, 3.4     # Loch / Einclip-Oeffnung Ladekabel (3,8 bis 4,5 mm gleitet frei, Stecker bleibt haengen)
OESE_DOCK, MAUL_DOCK = 7.4, 4.2     # Loch / Einclip-Oeffnung Dock-Kabel
OESE_Y    = (-38.0, -54.0)          # Lade-Oese, Dock-Oese
REITER_H  = 8.0
KABELRESERVE = 300.0                # je Ladekabel als Schlaufe in der Wanne

# ---------------------------------------------------------------- Geraete (Masse aus geraete.json)
FUSSZUSCHLAG = 2.0      # Gummifuesse der Laptops stehen in den Datenblaettern meist nicht drin
# direkt = steht ohne Adapter zwischen den Fuehrungen; mast = benutzt den Mast rechts von Fach n
VORGABE = {
 'x230':    dict(direkt=True,  zuschlag=0.0, mast=1, filz=3.0),
 'e6510':   dict(direkt=True,  zuschlag=FUSSZUSCHLAG, mast=2, filz=1.0),
 'e15':     dict(direkt=False, zuschlag=FUSSZUSCHLAG, mast=2, filz=1.5),
 'surface': dict(direkt=False, zuschlag=0.0, mast=3, filz=1.5),
 'ipad':    dict(direkt=False, zuschlag=0.0, mast=4, filz=1.5),
 'probook': dict(direkt=False, zuschlag=FUSSZUSCHLAG, mast=5, filz=1.5),
 'e16':     dict(direkt=False, zuschlag=FUSSZUSCHLAG, mast=6, filz=1.5),
}
def _lade():
    for ort in (Path(__file__).parent, Path(__file__).parent.parent):
        if (ort/'geraete.json').exists():
            return json.loads((ort/'geraete.json').read_text())['geraete']
    raise SystemExit('geraete.json fehlt')
GERAETE = []
for _g in _lade():
    _l = _g['laden']
    GERAETE.append(dict(id=_g['id'], name=_g['name'], fach=_g['fach'], lang=_g['lang'], hoch=_g['kurz'],
        hoch_max=_g.get('kurz_9zellen', _g['kurz']), dick=_g['dicke'], kg=_g['kg'], kg_max=_g.get('kg_9zellen', _g['kg']),
        scharnier=_g['scharnier'], ab_vorn=_l.get('ab_vorn'), ab_unten=_l.get('ab_scharnier'), zweiter=_l.get('zweiter'),
        dock=_g['dock'], **VORGABE[_g['id']]))
G = {g['id']: g for g in GERAETE}

# ---------------------------------------------------------------- abgeleitet
XA, XE = LUFT/2, RASTER - LUFT/2              # Aussenkanten Traeger
XL, XR = XA + WAND, XE - WAND                 # Innenkanten
LICHT  = XR - XL                              # lichte Weite
LICHT_FUEHR = LICHT - 2*FUEHR_T               # zwischen den Fuehrungen
XM     = RASTER/2
Z_AUFL = Z_TRAEGER + SATTEL_H                 # Oberkante Auflage
Z_ADAP = Z_AUFL + ADAPTER_H
KANAL_X = XR - 12.0                           # linke Kante der Kabelrinne
SEG_L  = RASTER*FAECHER/2                     # Laenge eines Schienensegments
SCHIENE_Y = tuple(y + SATTEL_T/2 for y in SATTEL_Y)
S_HALS, S_KOPF, S_H0, S_H1, S_H2 = 20.0, 30.0, 3.0, 8.4, 10.0   # Schienenprofil
S_BASIS, S_RAND, S_RANDH = 24.0, 4.5, 8.5     # halbe Basisbreite, Randsteg fuer die Kabelwanne
FUSS_X0, FUSS_B, ARM_B = XL + 0.4, 42.0, 26.0
FUSS_H = 19.5

def offen(g):               # Oeffnung im Adapter fuer ein Geraet
    return g['dick'] + g['zuschlag'] + 2*FILZ + 2*SPIEL
def quader(x0,x1,y0,y1,z0,z1):
    return Pos((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)*Box(x1-x0,y1-y0,z1-z0)
def prisma_yz(pts, x0, x1, r=None):
    f = make_face(Polyline(*[(p[0],p[1]) for p in pts], close=True))
    if r: f = fillet(f.vertices(), r)
    return Pos(x0,0,0)*extrude(Plane.YZ*f, amount=x1-x0)
def prisma_xy(pts, z0, z1):
    return Pos(0,0,z0)*extrude(make_face(Polyline(*pts, close=True)), amount=z1-z0)

def fuehrung(xw, yc, richtung, z0, z1, luft=0.0):
    """Schwalbenschwanz an der Wand xw, zeigt in +X (richtung=1) oder -X."""
    h = FUEHR_HALS/2 + luft; t = FUEHR_T + luft
    x = lambda d: xw + richtung*d
    pts = [(x(-0.01),yc-h),(x(t),yc-h-t),(x(t),yc+h+t),(x(-0.01),yc+h)]
    return prisma_xy(pts, z0, z1)
def raste(xw, yc, richtung, tief, z, breite):
    """Halbrunder Quersteg: haelt den Adapter beim Hochziehen des Geraets."""
    x = xw + richtung*FUEHR_T
    return Pos(x, yc, z)*Rot(90,0,0)*scale(Cylinder(1.6, breite), (tief/1.6,1,1))

# ---------------------------------------------------------------- Traeger
WAND_Y0 = 15.0            # Wandbeginn; davor ist Platz fuer den Mast
def traeger():
    f = make_face(Polyline((WAND_Y0,Z_TRAEGER),(TIEFE,Z_TRAEGER),(TIEFE,WAND_HINTEN),(WAND_Y0,WAND_VORN), close=True))
    f = fillet([f.vertices().sort_by(Axis.Y)[2]], 7); f = fillet([f.vertices().sort_by(Axis.Y)[-1]], 16)
    # Lamellenfenster: schraeg nach hinten, auf das Mittelfeld beschnitten
    y0, y1 = SATTEL_Y[0]+SATTEL_T+3, SATTEL_Y[1]-3
    feld = make_face(Polyline((y0,24),(y1,24),(y1,108),(y0,102), close=True))
    neig, breit, steg = 34.0, 20.0, 6.0
    y = y0 - neig + 4
    while y < y1:
        streif = make_face(Polyline((y,24),(y+breit,24),(y+breit+neig,109),(y+neig,109), close=True))
        w = streif & feld
        for g in (w.faces() if w else []):
            if g.area < 90: continue
            try: g = fillet(g.vertices(), 2.5)
            except Exception: pass
            f -= g
        y += breit + steg
    wand = extrude(Plane.YZ*f, amount=WAND)
    t = Pos(XA,0,0)*wand + Pos(XR,0,0)*wand
    for ys in SATTEL_Y:
        yc = ys + SATTEL_T/2
        t += quader(XA, XE, ys, ys+SATTEL_T, Z_TRAEGER, Z_AUFL)
        t -= quader(FUSS_X0-0.4, FUSS_X0+ARM_B+0.4, yc-11, yc+11, Z_TRAEGER-1, Z_TRAEGER+10.5)   # Tasche fuer den Fuss
        for r in (-1, 1):                                                                       # Rastfenster
            t -= quader(FUSS_X0+5, FUSS_X0+ARM_B-5, yc+r*12.5-3, yc+r*12.5+3, Z_TRAEGER+7.0, Z_TRAEGER+10.2)
        t -= quader(KANAL_X, XR, ys-1, ys+SATTEL_T+1, Z_TRAEGER+3.5, Z_AUFL+1)                  # Kabelrinne
        t += fuehrung(XL, yc, 1, Z_TRAEGER+10.5, Z_ADAP) + fuehrung(XR, yc, -1, Z_TRAEGER, Z_ADAP)   # links erst ueber der Fusstasche
        for xw, r in ((XL,1),(XR,-1)): t += raste(xw, yc, r, 0.5, Z_ADAP-8, 12)
    t += quader(XA, XE, TIEFE/2-6, TIEFE/2+6, Z_TRAEGER, Z_TRAEGER+4)                            # Mittelsteg
    # Steckplatz fuer den Mast: Pfosten vor der rechten Wand, Nut nach vorn offen
    p0, p1 = PFOSTEN_Y; h = 5.6
    t += prisma_yz([(p0,Z_TRAEGER),(p1,Z_TRAEGER),(p1,PFOSTEN_Z+10),(p0,PFOSTEN_Z)], MAST_X-h, MAST_X+h)
    t += quader(XR, XE, p1-0.1, WAND_Y0+3, Z_TRAEGER, PFOSTEN_Z+10)
    t -= mast_zapfen(0.25, Z_TRAEGER+NUT_BODEN, PFOSTEN_Z+20)
    return t

# ---------------------------------------------------------------- Mast und Reiter
def mast_zapfen(luft, z0, z1):
    """Schwalbenschwanz an der Rueckkante des Masts (Mitte MAST_X)."""
    y = PFOSTEN_Y[0]; h, k, t = 1.8+luft, MAST_D/2+luft, 3.2+luft
    return prisma_xy([(MAST_X-h,y-0.4),(MAST_X-h,y),(MAST_X-k,y+t-0.8),(MAST_X-k,y+t),(MAST_X+k,y+t),(MAST_X+k,y+t-0.8),(MAST_X+h,y),(MAST_X+h,y-0.4)], z0, z1)
MAST_Z0 = Z_TRAEGER+NUT_BODEN+0.2+13           # erste Rastkerbe
def mast(oben):
    z0 = Z_TRAEGER+NUT_BODEN+0.2; yh = PFOSTEN_Y[0]-0.3; v = MAST_VORN
    f = make_face(Polyline((v,z0),(yh,z0),(yh,PFOSTEN_Z),(v+13,PFOSTEN_Z+26),(v+13,oben),(v,oben), close=True))
    f = fillet(f.vertices().sort_by(Axis.Y)[-2:], 4)
    z = MAST_Z0
    while z < oben-8:                                      # Rastkerben fuer die Reiter
        f -= make_face(Polyline((v-0.5,z-1.7),(v+1.0,z),(v-0.5,z+1.7), close=True)); z += TEILUNG
    m = Pos(MAST_X-MAST_D/2,0,0)*extrude(Plane.YZ*f, amount=MAST_D)
    for r in (-1,1):                                       # Laufnuten beidseitig
        a, b = sorted((MAST_X+r*(MAST_D/2+1), MAST_X+r*(MAST_D/2-1.2)))
        m -= quader(a, b, v+5.5, v+8.7, z0+6, oben+1)
    return m + mast_zapfen(0, z0, PFOSTEN_Z-2)
def reiter_z(ziel):
    """naechste Rastlage (Unterkante Reiter) zu ziel"""
    return MAST_Z0 + round((ziel + REITER_H/2 - MAST_Z0)/TEILUNG)*TEILUNG - REITER_H/2
def reiter():
    """X und Y in Traegerachsen, Z 0..REITER_H. Gewendet zeigen die Oesen nach links."""
    v, l, w = MAST_VORN, 0.3, 2.4
    b = MAST_D/2 + l
    k = quader(-b-w, b+w, v-l-3.0, v+8.4, 0, REITER_H)
    k -= quader(-b, b, v-l, v+9, -1, REITER_H+1)
    for r in (-1,1):
        x0, x1 = sorted((r*(b+0.1), r*(b-1.15)))
        k += quader(x0, x1, v+5.9, v+8.4, 0, REITER_H)
    k += prisma_yz([(v-l-0.1,REITER_H/2-1.3),(v-l+0.8,REITER_H/2),(v-l-0.1,REITER_H/2+1.3)], -b+0.4, b-0.4)   # Rastnase
    k += prisma_xy([(-b-w,v-l-2.9),(b+w,v-l-2.9),(3.2,v-l-9),(3.2,OESE_Y[0]+3),(-5.5,OESE_Y[0]+3)], 0, REITER_H)
    k += quader(-5.9, -2.2, OESE_Y[1], OESE_Y[0], 0, REITER_H)
    neg = None
    for y, loch, maul in ((OESE_Y[0],OESE_LADE,MAUL_LADE),(OESE_Y[1],OESE_DOCK,MAUL_DOCK)):
        ra = loch/2 + 2.4; a = maul/2; xa = math.sqrt((loch/2)**2-a*a)
        k += Pos(0,y,REITER_H/2)*Cylinder(ra, REITER_H)
        n = Pos(0,y,REITER_H/2)*Cylinder(loch/2, REITER_H+2)
        n += prisma_xy([(xa-0.6,y-a),(ra-1.4,y-a),(ra+1,y-a-2.2),(ra+1,y+a+2.2),(ra-1.4,y+a),(xa-0.6,y+a)], -1, REITER_H+1)
        neg = n if neg is None else neg + n
    return Pos(MAST_X,0,0)*(k - neg)

# ---------------------------------------------------------------- Adapter
def adapter(oeffnungen):
    """oeffnungen: Liste (x0, x1) in Traegerachsen. Einteiliges U, sitzt auf der Auflage. Y = 0..SATTEL_T."""
    a = quader(XL+PASS, XR-PASS, 0, SATTEL_T, Z_AUFL, Z_ADAP)
    for x0, x1 in oeffnungen:
        z = Z_AUFL + ADAPTER_BODEN
        a -= quader(x0, x1, -1, SATTEL_T+1, z, Z_ADAP+1)
        # Einfuehrschraegen vorn, hinten und oben
        for y, d in ((0,1),(SATTEL_T,-1)):
            a -= prisma_xy([(x0-2,y-d*0.01),(x1+2,y-d*0.01),(x1,y+d*3),(x0,y+d*3)], z, Z_ADAP+1)
        a -= Pos(0,-1,0)*extrude(Plane.XZ*make_face(Polyline((x0,Z_ADAP-4),(x1,Z_ADAP-4),(x1+2.2,Z_ADAP+0.01),(x0-2.2,Z_ADAP+0.01),close=True)), amount=-(SATTEL_T+2))
    yc = SATTEL_T/2
    a -= fuehrung(XL, yc, 1, Z_AUFL-1, Z_ADAP+1, PASS) + fuehrung(XR, yc, -1, Z_AUFL-1, Z_ADAP+1, PASS)
    for xw, r in ((XL,1),(XR,-1)): a -= raste(xw, yc, r, 0.9, Z_ADAP-8, 13)
    return a
def oeffnung_einzel(g):
    w = offen(g); return [(XM-w/2, XM+w/2)]
def oeffnung_duo():
    a, b = offen(G['surface']), offen(G['ipad'])
    rand = 4.4
    return [(XL+PASS+rand, XL+PASS+rand+a), (XR-PASS-rand-b, XR-PASS-rand)]

# ---------------------------------------------------------------- Schiene, Fuss
def bowtie(x, luft, z0, z1, halb=0, laenge=11.0):
    """Schwalbenschwanz-Schluessel um x; halb=-1/+1 nur eine Seite."""
    a, b, l = 3.5+luft, 6.0+luft, laenge+luft
    r = [(x,-a),(x+l,-b),(x+l,b),(x,a)]; m = [(x,-a),(x-l,-b),(x-l,b),(x,a)]
    out = None
    if halb >= 0: out = prisma_xy(r, z0, z1)
    if halb <= 0: out = prisma_xy(m, z0, z1) if out is None else out + prisma_xy(m, z0, z1)
    return out
def schiene():
    """Segment, X 0..SEG_L, Profilmitte Y = 0, Randsteg auf der Seite +Y."""
    p = [(-S_BASIS,0),(S_BASIS+S_RAND,0),(S_BASIS+S_RAND,S_RANDH),(S_BASIS,S_RANDH),(S_BASIS,S_H0),
         (S_HALS/2,S_H0),(S_KOPF/2,S_H1),(S_KOPF/2,S_H2),(-S_KOPF/2,S_H2),(-S_KOPF/2,S_H1),(-S_HALS/2,S_H0),(-S_BASIS,S_H0)]
    s = prisma_yz(p, 0.1, SEG_L-0.1)
    s -= bowtie(0, 0.15, 1.8, S_H2+1, 1) + bowtie(SEG_L, 0.15, 1.8, S_H2+1, -1)
    for x in (SEG_L*0.2, SEG_L*0.8):                 # Mulden fuer 10-mm-Gummifuesse
        for y in (-16.5, 16.5): s -= Pos(x,y,0.4)*Cylinder(5.3, 0.8+0.0001)
    for x in WANNE_X: s -= wannen_zapfen(x, S_BASIS+S_RAND, 0.25, -1, S_RANDH+1)
    return s
WANNE_X = (SEG_L*0.25, SEG_L*0.75)
def wannen_zapfen(x, y, luft, z0, z1):
    h, t = 5.0+luft, 2.6+luft
    return prisma_xy([(x-h,y+0.3),(x-h,y),(x-h-t,y-t),(x+h+t,y-t),(x+h,y),(x+h,y+0.3)], z0, z1)
def schluessel():
    return bowtie(0, 0, 2.0, S_H2-0.2, 0)
def endkappe():
    """Rechte Endkappe an X = 0, Koerper bei X 0..6."""
    k = prisma_yz([(-20,0),(20,0),(20,12.5),(-20,12.5)], 0.1, 6, 3)
    return k + prisma_xy([(0.2,-3.5),(-11,-6),(-11,6),(0.2,3.5)], 2.0, S_H2-0.2)
def fuss():
    """Profil in YZ, Profilmitte Y = 0. Unten Schwalbenschwanz fuer die Schiene, oben zwei Rastarme."""
    l = 0.35; o = S_KOPF/2 + l + 4.2; zu = S_H0 + 0.5
    nh = lambda z: S_HALS/2 + (z-S_H0)*(S_KOPF-S_HALS)/2/(S_H1-S_H0) + l*1.35
    p = [(-o,zu),(-nh(zu),zu),(-S_KOPF/2-l,S_H1+0.0),(-S_KOPF/2-l,S_H2+l),(S_KOPF/2+l,S_H2+l),(S_KOPF/2+l,S_H1+0.0),(nh(zu),zu),(o,zu),(o,Z_TRAEGER),(-o,Z_TRAEGER)]
    f = prisma_yz(p, 0, FUSS_B)
    for s in (-1,1):
        z = Z_TRAEGER
        f += prisma_yz([(s*10.7,z-0.1),(s*10.7,z+8.8),(s*10.1,z+10.1),(s*9.1,z+10.1),(s*9.1,z-0.1)], 0, ARM_B)
        # Rastnase nur so breit wie das Fenster im Traeger (5 .. ARM_B-5)
        f += prisma_yz([(s*10.6,z+7.3),(s*11.6,z+7.7),(s*11.6,z+8.4),(s*10.6,z+9.8)], 5.4, ARM_B-5.4)
    return f

# ---------------------------------------------------------------- Kabelwanne
WANNE_Y1 = 304.0
def kabelwanne():
    """Steckt von oben in den Randsteg der hinteren Schiene. X 0..SEG_L, Y in Rackachsen."""
    L0, L1 = 0.3, SEG_L-0.3
    yr = SCHIENE_Y[1]+S_BASIS+S_RAND
    w = quader(L0, L1, yr+0.3, WANNE_Y1, 0.4, 2.4)                        # Boden
    w += quader(L0, L1, yr+0.3, yr+2.7, 0.4, 12)                          # Vorderwand
    w += quader(L0, L1, WANNE_Y1-2.4, WANNE_Y1, 0.4, 26)                  # Rueckwand
    for x0 in (L0, L1-2.4): w += quader(x0, x0+2.4, yr+0.3, WANNE_Y1, 0.4, 9)
    for x in WANNE_X: w += wannen_zapfen(x, yr, 0, 0.4, S_RANDH-0.5)
    for i in range(3):                                                    # Kerben fuer die Kabel vom Ladegeraet
        x = RASTER*i + KANAL_X + 4.8                                      # fluchtet mit der Kabelrinne
        w -= quader(x-7, x+7, WANNE_Y1-4, WANNE_Y1+1, 14, 27)
        w -= Pos(x, WANNE_Y1-1, 14)*Rot(90,0,0)*Cylinder(7, 8)
    return w

# ================================================================= Zusammenbau
def T(x=0,y=0,z=0,rz=0):
    c, s = round(math.cos(math.radians(rz)),9), round(math.sin(math.radians(rz)),9)
    return [[c,-s,0,x],[s,c,0,y],[0,0,1,z],[0,0,0,1]]
GRAU, HELL, AKZENT = '#3b3f45', '#c9ccd1', '#e8622c'
def teile():
    P, B = RASTER, RASTER*FAECHER
    yf, yh = SATTEL_Y
    t = {}
    def neu(id, name, koerper, inst, farbe, waende, druck):
        t[id] = dict(id=id, name=name, koerper=koerper, inst=inst, farbe=farbe, waende=waende, druck=druck)
    neu('traeger','Träger',traeger(),[T(i*P) for i in range(FAECHER)],GRAU,4,None)
    neu('schiene','Schienensegment',schiene(),
        [T(SEG_L,SCHIENE_Y[0],0,180),T(2*SEG_L,SCHIENE_Y[0],0,180),T(0,SCHIENE_Y[1]),T(SEG_L,SCHIENE_Y[1])],GRAU,3,None)
    neu('schluessel','Schienenverbinder',schluessel(),[T(SEG_L,SCHIENE_Y[0]),T(SEG_L,SCHIENE_Y[1])],AKZENT,4,None)
    neu('endkappe','Endkappe',endkappe(),[T(B,SCHIENE_Y[0]),T(B,SCHIENE_Y[1]),T(0,SCHIENE_Y[0],0,180),T(0,SCHIENE_Y[1],0,180)],AKZENT,4,('y',90))
    neu('fuss','Schienenfuß (austauschbar)',fuss(),[T(i*P+FUSS_X0,y) for i in range(FAECHER) for y in SCHIENE_Y],GRAU,4,('y',-90))
    def ad(id, name, oeff, fach): neu(id, name, adapter(oeff), [T((fach-1)*P,yf),T((fach-1)*P,yh)], HELL, 3, None)
    for g in GERAETE:
        if g['direkt'] or g['fach']==4: continue
        ad('adapter_'+g['id'], 'Adapter '+g['name'], oeffnung_einzel(g), g['fach'])
    ad('adapter_duo','Duo-Adapter Surface + iPad',oeffnung_duo(),4)
    lang = [1,2]
    neu('mast_lang','Mast lang',mast(MAST_LANG),[T((n-1)*P) for n in lang],AKZENT,4,('y',90))
    neu('mast_kurz','Mast kurz',mast(MAST_KURZ),[T((n-1)*P) for n in range(1,FAECHER+1) if n not in lang],AKZENT,4,('y',90))
    neu('reiter','Kabelreiter mit Doppelöse',reiter(),[T((g['mast']-1)*P,0,g['reiter_z']) for g in geraete_lage()],AKZENT,4,None)
    neu('kabelwanne','Kabelwanne',kabelwanne(),[T(0),T(SEG_L)],GRAU,3,None)
    return t
def geraete_lage():
    """Lage der Geraete im Rack, Ladebuchse und passende Reiterhoehe."""
    out = []
    for g in GERAETE:
        fx = (g['fach']-1)*RASTER; x = fx + XM
        z = Z_AUFL + FILZ + (0 if g['direkt'] else ADAPTER_BODEN)
        if g['id'] == 'surface': x = fx + sum(oeffnung_duo()[0])/2
        if g['id'] == 'ipad':    x = fx + sum(oeffnung_duo()[1])/2
        if g['scharnier'] == 'oben':
            port = [x, GERAET_Y+g['ab_vorn'], z+g['hoch']]; rz = reiter_z(MAST_LANG-16)
        else:
            port = [x, GERAET_Y, z+g['ab_unten']]; rz = reiter_z(port[2]-26)
        out.append(dict(g, x=x, z=z, port=port, reiter_z=rz))
    return out
def kabelwege():
    """Stuetzpunkte fuer weiche Kurven: Wanne -> Kabelrinne -> Reiter -> Buchse."""
    rinne = Z_TRAEGER+3.5+2.8
    # Rinne: (Fach, Lage). E15 und Surface nutzen die Rinne links daneben, weil dort ihr Mast steht.
    rinnen = {'x230':(1,4.8),'e6510':(2,7.2),'e15':(2,2.4),'surface':(3,4.8),'ipad':(4,4.8),'probook':(5,4.8),'e16':(6,4.8)}
    out = []; ger = geraete_lage(); y0 = OESE_Y[0]
    for g in ger:
        n, d = rinnen[g['id']]; xr = (n-1)*RASTER + KANAL_X + d
        xm = (g['mast']-1)*RASTER + MAST_X; rz = g['reiter_z']; px, py, pz = g['port']
        p = [[xr,WANNE_Y1+45,24],[xr,WANNE_Y1+8,20],[xr,WANNE_Y1-12,14],[xr,268,8],[xr,SCHIENE_Y[1]+24,rinne-3],[xr,SCHIENE_Y[1]+13,rinne],[xr,SCHIENE_Y[1]-13,rinne],
             [xr,TIEFE/2,Z_TRAEGER+7],[xr,SCHIENE_Y[0]+13,rinne],[xr,SCHIENE_Y[0]-13,rinne],[xr-0.5,2,15]]
        if g['id'] == 'e6510':                         # rechts am Reiter des E15 vorbei
            xs = xm + 11
            p += [[xr+6.5,-22,6],[(xr+xs)/2+5,y0-9,8],[xs,y0-4,24],[xs,y0-2,60],[xs-2,y0,110],[xm+1,y0,rz-40],[xm,y0,rz],[xm,y0,rz+REITER_H]]
        else:
            p += [[(xr*2+xm)/3,-26,6],[xm-1.5,y0-1,max(9,min(rz-20,14))],[xm,y0,rz],[xm,y0,rz+REITER_H]]
        if g['scharnier'] == 'oben':
            p += [[xm,y0+2,pz+25],[(xm+px)/2,(y0+py)/2,pz+62],[px,py,pz+50],[px,py,pz+30],[px,py,pz]]
        else:
            p += [[xm-4,y0-6,pz-7],[(xm+px)/2,y0-9,pz],[px,y0+3,pz],[px,py,pz]]
        out.append(dict(id='laden_'+g['id'], typ='laden', geraet=g['id'], fach=g['fach'], radius=2.1, stecker='rund' if g['scharnier']=='oben' else 'usb-c', punkte=[[round(v,1) for v in q] for q in p]))
    g = [h for h in ger if h['id']=='e16'][0]; xm = (g['mast']-1)*RASTER+MAST_X; rz = g['reiter_z']; pz = g['z']+g['zweiter']; px = g['x']; y1 = OESE_Y[1]
    p = [[xm+150,-72,3],[xm+60,-64,3],[xm+18,y1-1,6],[xm+1,y1,26],[xm,y1,rz],[xm,y1,rz+REITER_H],[xm-3,y1-7,pz-9],[(xm+px)/2,y1-11,pz],[px,y0+2,pz],[px,GERAET_Y,pz]]
    out.append(dict(id='dock', typ='dock', geraet='e16', fach=6, radius=2.6, stecker='usb-c', punkte=[[round(v,1) for v in q] for q in p]))
    return out

# ================================================================= Export
DICHTE = 1.27; BAHN = 0.42; FUELLUNG = 0.15        # PETG g/cm3
def gramm(koerper, waende):
    """Schaetzung: Aussenhaut (waende x Bahnbreite) massiv, Rest 15 % Fuellung. Ohne Brim und Spuelen."""
    v = koerper.volume; haut = min(v, koerper.area*waende*BAHN*0.9)
    return (haut + (v-haut)*FUELLUNG)/1000*DICHTE
GRUPPE = dict(traeger='traeger', schiene='schiene', schluessel='schiene', endkappe='schiene', fuss='fuss', mast='halter', reiter='halter', kabelwanne='wanne', adapter='wange')
def drucklage(t):
    k = t['koerper']
    if t['druck']: k = Rot(0, t['druck'][1], 0)*k
    b = k.bounding_box()
    return Pos(-b.min.X, -b.min.Y, -b.min.Z)*k
def exportiere(ziel):
    ziel = Path(ziel); alle = teile(); liste = []; szene = []
    for d in ('teile','szene','step'): (ziel/d).mkdir(parents=True, exist_ok=True)
    m = Mesher(); xo = yo = zeile = 0.0
    for id, t in alle.items():
        dk = drucklage(t)
        export_stl(t['koerper'], str(ziel/'szene'/f'{id}.stl'), tolerance=0.04, angular_tolerance=0.2)
        export_stl(dk, str(ziel/'teile'/f'{id}.stl'), tolerance=0.02, angular_tolerance=0.15)
        export_step(t['koerper'], str(ziel/'step'/f'{id}.step'))
        b = dk.bounding_box().size
        if xo + b.X > 620: xo, yo, zeile = 0.0, yo+zeile+12, 0.0
        q = Pos(xo, yo, 0)*dk; q.label = f"{len(t['inst'])}x {t['name']}"
        m.add_shape(q, linear_deflection=0.02, angular_deflection=0.15, part_number=id); xo += b.X+12; zeile = max(zeile, b.Y)
        gr = GRUPPE[id.split('_')[0]]
        for M in t['inst']:
            fa = 0 if gr in ('schiene','wanne') else int((M[0][3]+0.5)//RASTER)+1
            szene.append(dict(stl=f'szene/{id}.stl', teil=id, gruppe=gr, fach=fa, position=[M[0][3],M[1][3],M[2][3]], rotation=[0,0,round(math.degrees(math.atan2(M[1][0],M[0][0])))]))
        liste.append(dict(id=id, gruppe=gr, stl=f'teile/{id}.stl', name=t['name'], anzahl=len(t['inst']), farbe=t['farbe'], gramm=round(gramm(t['koerper'],t['waende']),1),
            waende=t['waende'], fuellung_prozent=int(FUELLUNG*100), groesse_druck=[round(b.X,1),round(b.Y,1),round(b.Z,1)],
            szene=f'szene/{id}.stl', druck=f'teile/{id}.stl', instanzen=t['inst']))
    m.write(str(ziel/'laptop-rack.3mf'))
    ger = [dict(id=g['id'], name=g['name'], fach=g['fach'], x=round(g['x'],2), z=round(g['z'],2), groesse=[g['dick'],g['lang'],g['hoch']],
        position=[round(g['x']-g['dick']/2,2), GERAET_Y, round(g['z'],2)], box=[round(g['x']-g['dick']/2,2),GERAET_Y,round(g['z'],2),round(g['x']+g['dick']/2,2),GERAET_Y+g['lang'],round(g['z']+g['hoch'],2)],
        scharnier=g['scharnier'], port=[round(v,1) for v in g['port']],
        port_vorn_z=round(g['port'][2],1) if g['scharnier']=='unten' else None, reiter_z=round(g['reiter_z'],1), mast=g['mast'], filz=g['filz'], dock=g['dock'], kg=g['kg']) for g in geraete_lage()]
    man = dict(einheit='mm', stand=datetime.datetime.now().isoformat(timespec='seconds'),
        rack=dict(faecher=FAECHER, raster=RASTER, breite=FAECHER*RASTER, breite_mit_endkappen=FAECHER*RASTER+12, tiefe_traeger=TIEFE, lichte_weite=round(LICHT,2),
                  zwischen_fuehrungen=round(LICHT_FUEHR,2), auflage_z=Z_AUFL, vorn_y=OESE_Y[1]-6.2, hinten_y=WANNE_Y1),
        gramm_gesamt=round(sum(t['gramm']*t['anzahl'] for t in liste)), raster=RASTER, geraet_y=GERAET_Y,
        aufbau=dict(faecher=FAECHER, raster=RASTER, licht=round(LICHT,1), tiefe=TIEFE, auflage_z=Z_AUFL, geraet_vorn_y=GERAET_Y, faecher_je_segment=FAECHER//2, kabelreserve=KABELRESERVE),
        teile=liste, szene=szene, geraete=ger, kabel=kabelwege())
    (ziel/'manifest.json').write_text(json.dumps(man, ensure_ascii=False, indent=1))
    return man
if __name__ == '__main__':
    r = exportiere(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent)
    for t in r['teile']: print(f"{t['anzahl']:2d}x {t['name']:32s} {t['gramm']:6.1f} g  {t['groesse_druck']}")
    print('gesamt', r['gramm_gesamt'], 'g, Breite', r['rack']['breite_mit_endkappen'])
