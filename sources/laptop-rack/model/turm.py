"""Laptop-Turm: parametrisches Modell (build123d). Alle Masse in mm.

Aufruf:  python turm.py [zielordner]     erzeugt teile/, szene/, step/, manifest.json, laptop-turm.3mf
Braucht: build123d, shapely, trimesh
Achsen:  X = Breite (0 = linke Aussenkante), Y = Tiefe (0 = Vorderkante der Geraete, + = hinten), Z = hoch (Tisch = 0)
"""
import json, math, sys, datetime
from pathlib import Path
import shapely.geometry as sg
from shapely.ops import unary_union
from build123d import *

# ================================================================= Aufbau: eine Etage = eine Zeile (von unten nach oben)
ETAGEN = [                     # Modulart, Geraet (oder None fuer eine leere Etage)
    ('hoch',  'e6510'),
    ('hoch',  'x230'),
    ('flach', 'e15'),
    ('flach', 'surface'),
    ('flach', 'ipad'),
    ('flach', 'probook'),
    ('flach', 'e16'),
]
MODULHOEHE = dict(hoch=52.0, flach=40.0)

# ---------------------------------------------------------------- Hauptmasse
BREITE    = 300.0
Y0, Y1    = 30.0, 266.0        # Rahmen vorn / hinten
XM, YM    = BREITE/2, (Y0+Y1)/2   # Drehachse der beiden Halbschalen
BODEN     = 10.0               # Bodendicke = Oberkante der Gleitrippen
POST_X, POST_Y = 11.0, 26.0    # Pfosten
WAND      = 3.0                # duenne Seitenwand zwischen den Pfosten
RIPPE, SCHLITZ = 2.4, 8.0      # Gleitrippen und die Schlitze dazwischen
BALKEN_H  = 9.8                # Querbalken liegen 0,2 mm tiefer als die Gleitrippen
BALKEN_B  = 5.0                # halbe Breite der Querbalken
RAND      = 3.4                # Randsteg vorn und hinten
MULDE     = 8.0                # Tiefe der Griffmulde
SPALT     = 0.1                # je Seite in der Mitte
# Mittelstoss: 6 Finger im Wechsel, Teilung so, dass y und 296-y immer ein Paar bilden
FINGER_Y  = tuple(52.0 + 38.4*i for i in range(6))
EIGENE, FREMDE = FINGER_Y[0::2], FINGER_Y[1::2]
FINGER_L  = 45.0               # Ueberlappung ueber die Mitte hinaus
FINGER_B  = 6.0                # halbe Fingerbreite
FEDER     = 2.2                # 45-Grad-Feder an den Fingerflanken
GLEIT     = 0.4                # Schiebespiel je Seite
HAKEN, HAKEN_TIEF = 2.0, 1.6   # Raste: Haken steht so weit vor dem Finger / greift so tief hinter die Wange
SCHIENE_B = 12.0               # Kanal samt Wangen, halbe Breite
# Stapelsteckung
PASS      = 0.3                # Steckspiel je Seite
ZAPFEN_X, ZAPFEN_Y, ZAPFEN_H = 5.6, 20.6, 13.0
RIPPCHEN  = 0.2                # Zentrierrippen am Zapfen: dort nur 0,1 mm Spiel je Seite in X, gegen seitliches Wackeln
SLOT_Y, SLOT_Z = 12.0, (3.5, 9.0)     # Querschlitz: Breite, Hoehe ueber der Modulunterkante
FUSS_H    = 14.0
FUSS_VOR  = 35.0               # Fuss steht vorn/hinten ueber den Rahmen
# Kabelhalter
OESE_LADE, MAUL_LADE = 6.0, 3.4
OESE_DOCK, MAUL_DOCK = 7.4, 4.2
LADE_XZ, DOCK_XZ = (-5.4, 5.0), (-6.1, 13.5)      # Mitte der Oesen: X, Z ueber der Modulunterkante
KABELRESERVE = 300.0
DOCK_XY   = (430.0, 60.0)     # Dock steht rechts neben dem Turm auf dem Tisch
# Anschlag und Seitenfuehrung
TUNNEL_B, TUNNEL_Z = 6.0, (BODEN-4.8, BODEN-1.8)     # knapp unter der Bodenoberseite, damit man die Zungen von oben erreicht
LEISTE_T, LEISTE_H = 2.4, 8.0

# ---------------------------------------------------------------- Geraete (Masse aus geraete.json)
# fuss = Zuschlag fuer Gummifuesse, y = Versatz nach hinten, x0 = feste linke Kante (sonst zwischen zwei Leisten),
# port_h = Porthoehe ueber der Geraeteunterkante ohne Fuesse (SCHAETZUNG)
VORGABE = {
 'e6510':   dict(fuss=2.0, y=0.0,  scharnier='links',  x0=34.2, port_h=17.0),  # links bleiben 21,7 mm fuer den 9-Zellen-Akku
 'x230':    dict(fuss=0.0, y=15.0, scharnier='links',  x0=12.5, port_h=14.0),  # Netzbuchse liegt hinter dem Pfosten
 'e15':     dict(fuss=2.0, y=0.0,  scharnier='links',  port_h=7.5),
 'surface': dict(fuss=0.0, y=0.0,  scharnier='rechts', port_h=4.3),
 'ipad':    dict(fuss=0.0, y=0.0,  scharnier='rechts', port_h=2.95),
 'probook': dict(fuss=2.0, y=0.0,  scharnier='rechts', port_h=7.5),
 'e16':     dict(fuss=2.0, y=0.0,  scharnier='links',  port_h=8.5),
}
def _lade():
    for ort in (Path(__file__).parent, Path(__file__).parent.parent):
        if (ort/'geraete.json').exists(): return json.loads((ort/'geraete.json').read_text())['geraete']
    raise SystemExit('geraete.json fehlt')
GERAETE = {}
for _g in _lade():
    _l = _g['laden']
    GERAETE[_g['id']] = dict(id=_g['id'], name=_g['name'], lang=_g['lang'], kurz=_g['kurz'], kurz_max=_g.get('kurz_9zellen', _g['kurz']),
        dicke=_g['dicke'], kg=_g['kg'], kg_max=_g.get('kg_9zellen', _g['kg']), ab_vorn=_l.get('ab_vorn'), ab_scharnier=_l.get('ab_scharnier'),
        zweiter=_l.get('zweiter'), tol=_l.get('tol', 0), dock=_g['dock'], **VORGABE[_g['id']])

# ================================================================= Helfer
def quader(x0,x1,y0,y1,z0,z1): return Pos((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)*Box(x1-x0,y1-y0,z1-z0)
def _flaeche(p):
    f = make_face(Polyline(*[c[:2] for c in p.exterior.coords[:-1]], close=True))
    for r in p.interiors: f -= make_face(Polyline(*[c[:2] for c in r.coords[:-1]], close=True))
    return f
def platte(geo, z0, z1):
    """Shapely-Flaeche in XY -> Koerper"""
    teile = [geo] if geo.geom_type == 'Polygon' else list(geo.geoms)
    k = [Pos(0,0,z0)*extrude(_flaeche(sg.polygon.orient(p.simplify(1e-4))), amount=z1-z0) for p in teile]
    return k[0] + k[1:] if len(k) > 1 else k[0]
def poly_xy(pts, z0, z1): return platte(sg.Polygon(pts), z0, z1)
def poly_yz(pts, x0, x1):
    f = Plane.YZ*_flaeche(sg.polygon.orient(sg.Polygon(pts))); return Pos(x0,0,0)*extrude(f, amount=x1-x0)
def geo_xz(geo, y0, y1):
    """Shapely-Flaeche in XZ -> Koerper entlang Y"""
    teile = [geo] if geo.geom_type == 'Polygon' else list(geo.geoms)
    k = [Pos(0,y1,0)*extrude(Plane.XZ*_flaeche(sg.polygon.orient(p.simplify(1e-3))), amount=y1-y0) for p in teile]
    return k[0] + k[1:] if len(k) > 1 else k[0]
def r2(x0,x1,y0,y1): return sg.box(x0,y0,x1,y1)

# ================================================================= Halbschale
XI = XM - SPALT                                             # Innenkante der Halbschale
RIPPEN = [(XI-k*(RIPPE+SCHLITZ)-RIPPE, XI-k*(RIPPE+SCHLITZ)) for k in range(14)]
SCHLITZE = [RIPPEN[k][0]-SCHLITZ/2 for k in range(13)]     # Mitten der Schlitze, von innen nach aussen
X_ARM = SCHLITZE[5]                                         # dort sitzt der hintere Anschlag
POST_M = (Y0+13.0+0.0, Y1-13.0)                             # Pfostenmitten 43 und 253
def umriss():
    m, a, b = MULDE, 105.0, 115.0
    return sg.Polygon([(0,Y0),(a,Y0),(b,Y0+m),(XI,Y0+m),(XI,Y1-m),(b,Y1-m),(a,Y1),(0,Y1)])
def zapfen(yc, z):
    """Zapfen des Pfostens, oben rundum angefast, mit Querschlitz fuer Riegel oder Kabelhalter."""
    xm = POST_X/2
    k = Pos(xm, yc, z+ZAPFEN_H/2)*Box(ZAPFEN_X, ZAPFEN_Y, ZAPFEN_H)
    k = chamfer(k.edges().group_by(Axis.Z)[-1], 1.5)
    k += quader(xm-ZAPFEN_X/2, xm+ZAPFEN_X/2, yc-ZAPFEN_Y/2, yc+ZAPFEN_Y/2, z-0.5, z+1)
    a, b = xm-ZAPFEN_X/2, xm+ZAPFEN_X/2; q = RIPPCHEN
    for dy in (-8.4, 8.4):                                  # Trapez, laeuft oben in die Fase aus
        for x, s in ((a,-1),(b,1)):
            k += geo_xz(sg.Polygon([(x-s*0.5,z+0.5),(x+s*q,z+0.5),(x+s*q,z+9.5),(x,z+11),(x-s*0.5,z+11)]), yc+dy-0.8, yc+dy+0.8)
    return k - quader(0, POST_X, yc-SLOT_Y/2, yc+SLOT_Y/2, z+SLOT_Z[0], z+SLOT_Z[1])
def tasche(yc, z=0.0):
    xm = POST_X/2; hx, hy = ZAPFEN_X/2+PASS, ZAPFEN_Y/2+PASS
    k = quader(xm-hx, xm+hx, yc-hy, yc+hy, z-1, z+ZAPFEN_H+0.4)
    f = 0.4                                                 # Fase gegen Elefantenfuss, hilft beim Einfaedeln
    fa = Pos(xm, yc, z)*extrude(Rectangle(2*(hx+f), 2*(hy+f)), amount=f, taper=45)
    k += fa
    k += quader(-1, xm, yc-SLOT_Y/2, yc+SLOT_Y/2, z+SLOT_Z[0], z+SLOT_Z[1])                   # aussen
    return k + quader(xm, POST_X, yc-SLOT_Y/2, yc+SLOT_Y/2, z+2.4, z+SLOT_Z[1])               # innen, Platz fuer die Rastnase
def feder(y, s, x0, x1, luft=0.0):
    b = y + s*(FINGER_B+luft)
    return poly_yz([(b-s*0.5,0.8),(b,0.8),(b+s*FEDER,3.0),(b,5.2),(b-s*0.5,5.2)], x0, x1)
def halbschale(art):
    H = MODULHOEHE[art]; u = umriss()
    innen = u.buffer(-RAND, join_style=2)
    rand = u.difference(innen).intersection(unary_union([r2(0,XI,Y0,Y0+MULDE+RAND), r2(0,XI,Y1-MULDE-RAND,Y1)]))
    F = lambda y, b: (y-b, y+b)
    # alles, was bis zur vollen Bodenhoehe reicht
    voll = [r2(a,b,Y0,Y1) for a,b in RIPPEN] + [rand]
    voll += [r2(97,XI,*F(y,SCHIENE_B)) for y in FREMDE] + [r2(97,XI,*F(y,FINGER_B)) for y in EIGENE]
    voll += [r2(113,XI,Y0+MULDE,EIGENE[0])]
    voll += [r2(X_ARM-6.4,X_ARM+6.4,*F(y,BALKEN_B)) for y in (FINGER_Y[0],FINGER_Y[-1])]     # Gurt ueber dem Anschlagtunnel
    voll += [r2(0,WAND,Y0,Y1), r2(0,POST_X,Y0,Y0+POST_Y), r2(0,POST_X,Y1-POST_Y,Y1)]
    voll = unary_union(voll).intersection(u)
    voll = voll.difference(unary_union([r2(103-0.0,XI+1,*F(y,FINGER_B+GLEIT)) for y in FREMDE]))
    k = platte(voll, 0, BODEN)
    k += platte(unary_union([r2(1,103,*F(y,BALKEN_B)) for y in FINGER_Y]).intersection(u).difference(unary_union([r2(103,XI,*F(y,FINGER_B+GLEIT)) for y in FREMDE])), 0, BALKEN_H)
    # Finger mit 45-Grad-Federn, vorn verjuengt
    xe = XM+FINGER_L
    for i, y in enumerate(EIGENE):
        f = quader(XI-6, xe, y-FINGER_B, y+FINGER_B, 0, BODEN)
        rast = i == 1
        f += [feder(y, 1, XM+1, xe), feder(y, -1, XM+1, XM+7 if rast else xe)]
        b = FINGER_B+FEDER+0.5
        f = f & poly_xy([(XI-6,y-b),(xe-7,y-b),(xe,y-FINGER_B+1.2),(xe,y+FINGER_B-1.2),(xe-7,y+b),(XI-6,y+b)], 0, BODEN)
        if rast:                                            # Federarm mit Haken auf der Seite y-
            f -= [quader(XM+8, xe+1, y-FINGER_B+2.4, y-FINGER_B+4.4, -1, BODEN+1), quader(xe-3.5, xe+1, y-9, y-FINGER_B+4.4, -1, BODEN+1)]
            # Haken mit 10 Grad Hinterschnitt: Zug zieht ihn tiefer in die Tasche statt heraus
            f += poly_xy([(xe-11,y-FINGER_B+1),(xe-11,y-FINGER_B),(xe-11.35,y-FINGER_B-HAKEN),(xe-9.4,y-FINGER_B-HAKEN),(xe-3.5,y-FINGER_B+0.8),(xe-3.5,y-FINGER_B+1)], 0, BODEN)
        k += f
    # Nuten in den Kanalwangen, Rasttasche fuer den Haken der anderen Halbschale
    for y in FREMDE:
        for s in (1,-1): k -= feder(y, s, 102.9, XI+1, GLEIT)
    yr = 2*YM-EIGENE[1]
    xr = BREITE-(xe-11)+0.25
    k -= poly_xy([(BREITE-(xe-3.0),yr+FINGER_B+0.3),(xr,yr+FINGER_B+0.3),(xr,yr+FINGER_B+GLEIT),(xr+0.5,yr+FINGER_B+3.2),(BREITE-(xe-3.0),yr+FINGER_B+3.2)], -1, BODEN+1)
    # Pfosten, Zapfen, Taschen
    for y in POST_M:
        p = quader(0, POST_X, y-POST_Y/2, y+POST_Y/2, 0, H)
        p = chamfer(p.edges().filter_by(Axis.Z), 1.5)
        k += [p, zapfen(y, H)]
    # Seitenwand mit Fenstern: oben 45 Grad, 16 oder 20 mm Bruecke
    w = quader(0, WAND, Y0+POST_Y-2, Y1-POST_Y+2, 0, H-0.3)
    ya, yb, st = 58.0, 238.0, 6.0; b = (yb-ya-2*st)/3; zo = H-4.5
    br = 20 if art == 'hoch' else 16; zu = 8.0              # Bruecke oben; im hohen Modul groesser fuer den Rundstecker des X230
    for i in range(3):
        a = ya+i*(b+st); e = a+b; s = (b-br)/2
        w -= poly_yz([(a,zu),(e,zu),(e,zo-s),(e-s,zo),(a+s,zo),(a,zo-s)], -1, WAND+1)
    k += w
    for y in POST_M: k -= tasche(y)
    # Tunnel fuer den hinteren Anschlag (vorn und hinten, weil die Schale gedreht wird)
    k -= quader(X_ARM-TUNNEL_B/2, X_ARM+TUNNEL_B/2, Y0-1, FINGER_Y[0]+BALKEN_B+0.01, *TUNNEL_Z)
    k -= quader(X_ARM-TUNNEL_B/2, X_ARM+TUNNEL_B/2, FINGER_Y[-1]-BALKEN_B-0.01, Y1+1, *TUNNEL_Z)
    # Einlauffase vorn und hinten
    for s, y in ((1,Y0),(-1,Y1)): k -= poly_yz([(y-s,BODEN+1),(y-s,BODEN-2),(y,BODEN-2),(y+s*2,BODEN),(y+s*2,BODEN+1)], POST_X, 106)
    for s, y in ((1,Y0+MULDE),(-1,Y1-MULDE)): k -= poly_yz([(y-s,BODEN+1),(y-s,BODEN-2),(y,BODEN-2),(y+s*2,BODEN),(y+s*2,BODEN+1)], 114, XM+FINGER_L)
    return k

# ================================================================= Kleinteile
def _riegelprofil():
    """Steckzapfen fuer den Querschlitz, Profil XZ: fester Steg oben, Federarm mit Rastnase unten."""
    z0, z1 = SLOT_Z[0]+0.25, SLOT_Z[1]-0.25; xs = POST_X/2+ZAPFEN_X/2; e = POST_X-0.4
    steg = sg.Polygon([(-0.5,z1-2.4),(e-1,z1-2.4),(e-0.2,z1-1.6),(e-0.2,z1-0.8),(e-1,z1),(-0.5,z1)])
    arm = sg.Polygon([(-0.5,z0),(xs+0.2,z0),(xs+0.95,z0-0.8),(xs+1.25,z0-0.8),(e,z0+0.5),(e,z0+1.5),(-0.5,z0+1.5)])
    return unary_union([steg, arm])
def riegel():
    """Vorn links gezeichnet. Kopf mit Fase oben zum Anfassen mit dem Fingernagel."""
    kopf = sg.Polygon([(0,1.6),(0,9.8),(-1.2,11.4),(-2.6,11.4),(-2.6,2.4),(-1.8,1.6)])
    return geo_xz(unary_union([kopf,_riegelprofil()]), POST_M[0]-5.7, POST_M[0]+5.7)
def kabelhalter():
    (xl,zl),(xd,zd) = LADE_XZ, DOCK_XZ; rl, rd = OESE_LADE/2, OESE_DOCK/2
    kr = lambda x,z,r: sg.Point(x,z).buffer(r, quad_segs=24)
    g = unary_union([kr(xl,zl,rl+1.8), kr(xd,zd,rd+1.8), r2(-2.2,0,zl-rl-1.8,zd+rd+1.0), r2(xl,-1,zl-rl-1.8,zl), r2(xd+1,-1,zd,zd+rd+1.0),_riegelprofil()])
    g = g.difference(unary_union([kr(xl,zl,rl), kr(xd,zd,rd)]))
    for x,z,m in ((xl,zl,MAUL_LADE),(xd,zd,MAUL_DOCK)):
        g = g.difference(sg.Polygon([(x,z-m/2),(x-4.4,z-m/2),(x-6.4,z-m/2-1.6),(x-6.4,z+m/2+1.6),(x-4.4,z+m/2),(x,z+m/2)]))
    return geo_xz(g, POST_M[0]-5.7, POST_M[0]+5.7)
def fuss():
    """Vorn links gezeichnet, in X symmetrisch: dasselbe Teil passt an alle vier Ecken. Unten zwei Mulden fuer 10-mm-Gummifuesse."""
    xm = POST_X/2; a, b, y0, y1 = xm-9, xm+9, Y0-FUSS_VOR, Y0+POST_Y
    k = quader(a, b, y0, y1, 0, FUSS_H)
    k = chamfer(k.edges().filter_by(Axis.Z), 3)
    k -= poly_yz([(y0-1,8),(y0,8),(Y0-2,FUSS_H),(Y0-2,FUSS_H+1),(y0-1,FUSS_H+1)], a-1, b+1)
    k += zapfen(POST_M[0], FUSS_H)
    for y in FUSS_GUMMI: k -= Pos(xm, y, 0.5)*Cylinder(5.3, 1.0)
    return k
FUSS_GUMMI = (Y0-FUSS_VOR+7.5, POST_M[0])
KAPPE_H = 15.6
def kappe():
    """Vorn links gezeichnet, Unterkante Z = 0. Zwei Federzungen rasten im Querschlitz des Zapfens."""
    y = POST_M[0]; xm = POST_X/2; hx, hy = ZAPFEN_X/2+PASS, ZAPFEN_Y/2+PASS
    k = quader(0, POST_X, y-POST_Y/2, y+POST_Y/2, 0, KAPPE_H)
    k = chamfer(k.edges().filter_by(Axis.Z), 1.5); k = chamfer(k.edges().group_by(Axis.Z)[-1], 1.2)
    k -= quader(xm-hx, xm+hx, y-hy, y+hy, -1, ZAPFEN_H+0.4)
    for s in (-1,1):
        x = lambda d: xm+s*d
        for yy in (y-5.5, y+4.5): k -= quader(min(x(2),x(6)),max(x(2),x(6)),yy,yy+1,-1,11)
        k -= quader(min(x(hx+1.5),x(7)),max(x(hx+1.5),x(7)),y-5,y+5,-1,10)
        nase = sg.Polygon([(x(hx+0.4),5.2),(x(hx),5.2),(x(hx-0.8),6.8),(x(hx-0.8),8.2),(x(hx),8.9),(x(hx+0.4),8.9)])
        k += geo_xz(nase, y-4, y+4)
    return k
ANSCHLAG_H = BODEN+10.0
def anschlag(tief):
    """Hinterer Anschlag in Rackachsen, Unterkante des Moduls = 0. Steckt von hinten in zwei Tunneln, die Nasen haben eine steile Flanke:
    zum Loesen beide Zungen von oben im Schlitz zusammendruecken. tief = Rueckkante des Geraets."""
    ys = tief+0.5; z0, z1 = TUNNEL_Z[0]+0.3, TUNNEL_Z[1]-0.3; yb = FINGER_Y[-1]-BALKEN_B
    k = quader(X_ARM-3, BREITE-X_ARM+3, ys, ys+3, z0, ANSCHLAG_H)
    for xm in (X_ARM, BREITE-X_ARM):
        arm = unary_union([r2(xm-2.6,xm+2.6,yb-11,Y1+3)] + [sg.Polygon([(xm+s*1,yb-0.4),(xm+s*2.6,yb-0.4),(xm+s*3.7,yb-0.3),(xm+s*3.7,yb-2.5),(xm+s*2.2,yb-11),(xm+s*1,yb-11)]) for s in (1,-1)])
        arm = arm.difference(r2(xm-0.8,xm+0.8,yb-12,yb+8))
        k += platte(arm, z0, z1)
        k += quader(xm-3, xm+3, Y1+0.6, ys+9, z0, BODEN-0.6)
        k += poly_yz([(ys+2,z0),(ys+9,z0),(ys+9,z0+3),(ys+2,ANSCHLAG_H-3)], xm-1.5, xm+1.5)
    return k
LEISTE_L = 100.0
def fuehrung():
    """Seitenfuehrung: klemmt von oben auf zwei Querbalken. Ursprung = Schlitzmitte / Mitte zwischen den Balken; Fuehrungsflaeche bei X = +3,6,
    um 180 Grad gedreht bei X = -1,2 der anderen Seite: so laesst sich die Lage in Schritten von rund 5 mm waehlen."""
    d = FINGER_Y[1]-FINGER_Y[0]; z0, z1 = BALKEN_H+0.2, BODEN+LEISTE_H; zw = 11.4
    st = r2(-LEISTE_L/2, LEISTE_L/2, z0, z1); beine = []
    for c in (-d, d):
        for s in (1,-1):
            y = lambda v: c+s*v; b = BALKEN_B
            st = st.difference(sg.Polygon([(y(b-0.5),z0-1),(y(b+3.2),z0-1),(y(b+3.2),zw),(y(b-0.5),zw)]))
            beine.append(sg.Polygon([(y(b+0.3),zw+0.5),(y(b+0.3),-0.1),(y(b-0.4),-0.8),(y(b-0.4),-1.0),(y(b+0.4),-1.9),(y(b+1.9),-1.9),(y(b+1.9),zw+0.5)]))
    x0, x1 = 3.6-LEISTE_T, 3.6
    k = poly_yz_geo(unary_union([st]+beine), x0, x1) + poly_yz_geo(unary_union([b.intersection(r2(-99,99,-9,BALKEN_H-0.2)) for b in beine]), -3.6, x1)
    # Einlauf an beiden Enden
    for s in (1,-1): k -= poly_xy([(x1+1,s*(LEISTE_L/2+1)),(x1-1.4,s*(LEISTE_L/2+1)),(x1-1.4,s*LEISTE_L/2),(x1,s*(LEISTE_L/2-1.4)),(x1+1,s*(LEISTE_L/2-1.4))], -3, z1+1)
    return k
def poly_yz_geo(geo, x0, x1):
    teile = [geo] if geo.geom_type == 'Polygon' else list(geo.geoms)
    k = [Pos(x0,0,0)*extrude(Plane.YZ*_flaeche(sg.polygon.orient(p.simplify(1e-4))), amount=x1-x0) for p in teile]
    return k[0] + k[1:] if len(k) > 1 else k[0]

# ================================================================= Lage der Geraete
FLAECHEN = sorted([(round(BREITE-0-(BREITE-(x+3.6)),3), round(x,3), 0) for x in SCHLITZE[7:]] + [(round(x-1.2,3), round(x,3), 180) for x in SCHLITZE[7:]])
def _leisten(breit, luft=1.6):
    """Waehlt links und rechts die Stellung der Leisten mit dem kleinsten Spiel (mindestens luft zusammen)."""
    best = None
    for a in FLAECHEN:
        for b in FLAECHEN:
            spiel = BREITE-a[0]-b[0]-breit
            if spiel >= luft and (best is None or (round(spiel,2), abs(a[0]-b[0])) < best[0]): best = ((round(spiel,2), abs(a[0]-b[0])), a, b)
    return best[1], best[2], best[0][0]
def aufbau():
    """Etagen mit Hoehe, Geraetelage, Port und Leisten."""
    z = FUSS_H; out = []
    for n, (art, gid) in enumerate(ETAGEN, 1):
        e = dict(nr=n, modul=art, z=z, hoehe=MODULHOEHE[art], geraet=None, leisten=[]); z += MODULHOEHE[art]
        if gid:
            g = dict(GERAETE[gid]); g['etage'] = n
            if 'x0' in g:
                x = g['x0']; e['spiel'] = None
                if g['kurz_max']+x < 270:                    # rechts eine Leiste, links fuehrt der Pfosten
                    fr = max((f for f in FLAECHEN if BREITE-f[0]-POST_X-g['kurz'] >= 1.6), key=lambda f: f[0])
                    e['leisten'] = [(BREITE-fr[1], fr[2]+180, 'vorn')]; e['spiel'] = round(BREITE-fr[0]-POST_X-g['kurz'], 2)
                    x = POST_X + e['spiel']/2
            else:
                a, b, sp = _leisten(g['kurz']); x = a[0]+sp/2; e['spiel'] = sp
                e['leisten'] = [(a[1], a[2], 'vorn'), (BREITE-b[1], b[2]+180, 'vorn')]
            g['x'] = round(x, 2); g['z'] = e['z']+BODEN; g['hoch'] = g['dicke']+g['fuss']
            links = g['scharnier'] == 'links'; pz = round(g['z']+g['fuss']+g['port_h'], 2); aus = lambda d: round(x+d if links else x+g['kurz']-d, 2)
            if g['ab_vorn'] is not None: g['port'] = [aus(0), g['y']+g['ab_vorn'], pz]; g['port_seite'] = 'scharnier'
            else: g['port'] = [aus(g['ab_scharnier']), g['y'], pz]; g['port_seite'] = 'vorn'
            g['dockport'] = ([aus(g['zweiter'] or g['ab_scharnier']), g['y'], pz]) if g['dock'] else None
            e['geraet'] = g
        out.append(e)
    return out

# ================================================================= Zusammenbau
def T(x=0,y=0,z=0,rz=0): return dict(position=[round(v,3) for v in (x,y,z)], rotation=[0,0,rz % 360])
def lage(k, i): return Pos(*i['position'])*Rot(0,0,i['rotation'][2])*k
def ecke(name, z):
    """Lage eines vorn links gezeichneten Riegels oder Kabelhalters an einer der vier Ecken."""
    return {'vl':T(0,0,z), 'hl':T(0,POST_M[1]-POST_M[0],z), 'vr':T(BREITE,2*POST_M[0],z,180), 'hr':T(BREITE,POST_M[0]+POST_M[1],z,180)}[name]
def leiste_lage(l, z): return T(l[0], {'vorn':FINGER_Y[1],'hinten':FINGER_Y[4]}[l[2]], z, l[1])
GRAU, HELL, AKZENT = '#3b3f45', '#c9ccd1', '#e8622c'
def teile(etagen=None):
    et = etagen or aufbau(); oben = et[-1]['z']+et[-1]['hoehe']; t = {}
    def neu(id, name, koerper, farbe, waende, druck, inst):
        if inst: t[id] = dict(id=id, name=name, koerper=koerper, farbe=farbe, waende=waende, druck=druck, inst=inst)   # inst: (Etage, Lage)
    for art in MODULHOEHE:
        n = [e for e in et if e['modul'] == art]
        if n: neu('halbschale_'+art, 'Halbschale '+art, halbschale(art), GRAU, 3, None, [(e['nr'], l) for e in n for l in (T(0,0,e['z']), T(BREITE,2*YM,e['z'],180))])
    halter, rieg = [], []                                   # Ladekabel auf der Scharnierseite, Dock-Kabel immer vorn rechts
    for e in et:
        g = e['geraet']; seite = '' if not g else ('l' if g['scharnier'] == 'links' else 'r')
        for c in ('vl','hl','vr','hr'): (halter if c[1] == seite or (c == 'vr' and g and g['dock']) else rieg).append((e['nr'], ecke(c, e['z'])))
    neu('riegel','Riegel',riegel(),AKZENT,4,('x',90),rieg)
    neu('kabelhalter','Kabelhalter',kabelhalter(),AKZENT,4,('x',90),halter)
    for e in et:
        g = e['geraet']
        if g: neu('anschlag_'+g['id'],'Anschlag '+g['name'],anschlag(g['y']+g['lang']),HELL,4,None,[(e['nr'], T(0,0,e['z']))])
    neu('adapter_fuehrung','Seitenführung',fuehrung(),HELL,4,('y',90),[(e['nr'], leiste_lage(l, e['z'])) for e in et for l in e['leisten']])
    neu('fuss','Fuß (austauschbar)',fuss(),GRAU,4,None,[(0,l) for l in (T(0,0,0),T(BREITE-POST_X,0,0),T(POST_X,2*YM,0,180),T(BREITE,2*YM,0,180))])
    dy = POST_M[1]-POST_M[0]
    neu('kappe','Kappe',kappe(),AKZENT,4,('x',180),[(0,T(x,y,oben)) for x in (0,BREITE-POST_X) for y in (0,dy)])
    return t

# ================================================================= Kabelwege
def rundweg(P, r, schritt=8.0):
    """Streckenzug mit ausgerundeten Ecken, gleichmaessig abgetastet. Erster und letzter Punkt bleiben."""
    import numpy as np
    P = [np.array(p, float) for p in P]; out = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, v = a-b, c-b; lu, lv = np.linalg.norm(u), np.linalg.norm(v); u, v = u/lu, v/lv
        w = math.acos(max(-1, min(1, float(u@v))))                     # Winkel zwischen den Schenkeln
        if w > math.pi-0.02: out.append(b); continue
        t = min(r/math.tan(w/2), 0.499*lu, 0.499*lv); q = t*math.tan(w/2); m = (u+v)/np.linalg.norm(u+v); mitte = b+m*(q/math.sin(w/2))
        e1 = b+u*t-mitte; e2 = b+v*t-mitte; g = math.pi-w; n = max(2, int(g/0.1))
        out += [mitte+(e1*math.sin((1-i/n)*g)+e2*math.sin(i/n*g))/math.sin(g) if g < 3.1 else mitte+e1 for i in range(n+1)]
    out.append(P[-1]); Q = np.array(out); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]
    Q = Q[np.r_[True, np.diff(d) > 1e-6]]; d = d[np.r_[True, np.diff(d) > 1e-6]]; L = d[-1]; s = np.linspace(0, L, max(3, round(L/schritt)+1))
    return [[float(np.interp(x, d, Q[:,k])) for k in range(3)] for x in s], float(L)
BOGEN = 14.0                                                # kleinster geplanter Biegeradius
def kabelwege(et=None):
    """Mittellinien: Tisch hinten -> Ring mit 300 mm Reserve auf dem Tisch -> hinterer Halter -> Aussenwand -> vorderer Halter -> Port.
    Jedes Kabel steigt hinten auf eigener Bahn auf, hoehere Etagen weiter hinten: so kreuzt sich nichts."""
    et = et or aufbau(); laden, dock = [], []; zahl = {'links':0,'rechts':0}; ym = POST_M[0]
    def fertig(P, spiegeln, **k):
        p, L = rundweg(P, BOGEN); f = (lambda q: [BREITE-q[0], q[1], q[2]]) if spiegeln else (lambda q: q)
        return dict(k, laenge_mm=round(L), punkte=[[round(v,1) for v in f(q)] for q in p])
    for e in et:
        g = e['geraet']
        if not g: continue
        s = g['scharnier']; j = zahl[s]; zahl[s] += 1; sp = s == 'rechts'
        px, py, pz = g['port']; px = BREITE-px if sp else px; xl, zl = LADE_XZ[0], e['z']+LADE_XZ[1]
        r = KABELRESERVE/(2*math.pi); cx, cy = -58.0, 352.0+6*j; z0 = 2.3+10.2*j; yr = cy-r
        p = [[cx-r, 500, 2.3+4.4*j], [cx-r, cy+10, z0]]
        p += [[cx+r*math.cos(math.pi+w), cy+r*math.sin(math.pi+w), z0+4.5*w/(2*math.pi)] for w in (math.radians(15*i) for i in range(0, 31))]
        ze = p[-1][2]
        p += [[xl-1.6, yr, ze]] + ([[xl-1.6, yr, zl]] if zl-ze > 30 else []) + [[xl, 270, zl], [xl, 262, zl]]
        if g['port_seite'] == 'scharnier' and py > Y0:        # X230: Stecker von aussen durch das Seitenfenster
            p += [[xl, 170, zl], [-34, 130, pz-2], [-34, py, pz], [px, py, pz]]
        elif g['port_seite'] == 'scharnier':                  # E6510: seitlich vor dem Pfosten
            p += [[xl, -24, zl], [-35, -24, zl+12], [-35, py, pz], [px, py, pz]]
        else:
            p += [[xl, ym-8, zl], [xl, -54, zl+2], [px, -54, pz], [px, py, pz]]
        laden.append(fertig(p, sp, id='laden_'+g['id'], typ='laden', geraet=g['id'], etage=e['nr'], radius=2.1, stecker='rund' if g['port_seite'] == 'scharnier' else 'usb-c'))
        if g['dock']:
            # Dock-Kabel: vom Dock rechts neben dem Turm aussen am Pfosten hoch, nur durch die Aussenoese vorn rechts, dann vor dem eigenen Geraet zum Port
            dx, _, dz = g['dockport']; xd, zd = BREITE-DOCK_XZ[0], e['z']+DOCK_XZ[1]; xa, ya, x0 = BREITE+17, ym+42, DOCK_XY[0]-42
            p = [[x0, ya, 8], [x0-22, ya, 3.2], [xa, ya, 3.2], [xa, ya, zd], [xd, ym+13, zd], [xd, ym+6, zd], [xd, ym-8, zd], [xd, -54, zd], [dx, -54, dz], [dx, g['y'], dz]]
            dock.append(fertig(p, False, id='dock_'+g['id'], typ='dock', geraet=g['id'], etage=e['nr'], radius=2.6, stecker='usb-c'))
    am = next((d for d in dock if d['geraet'] == 'e16'), dock[-1] if dock else None)
    return laden + ([dict(am, id='dock')] if am else []), dock

# ================================================================= Gewicht, Export
DICHTE, BAHN, FUELLUNG = 1.27, 0.42, 0.15              # PETG g/cm3
def drucklage(t):
    k = t['koerper']
    if t['druck']: a, w = t['druck']; k = (Rot(w,0,0) if a == 'x' else Rot(0,w,0))*k
    b = k.bounding_box(); return Pos(-b.min.X,-b.min.Y,-b.min.Z)*k
def gramm(stl, waende, schritt=0.6, deckel=0.8):
    """Schaetzung aus Schichtflaechen: Waende und je 0,8 mm Boden/Decke massiv, innen 15 % Fuellung. Ohne Brim und Spuelen."""
    import trimesh, numpy as np
    m = trimesh.load(str(stl)); h = m.extents[2]; z0 = m.bounds[0][2]; zs = np.arange(schritt/2, h, schritt); L = []
    for s in m.section_multiplane([0,0,z0],[0,0,1],zs): L.append(unary_union([p.buffer(0) for p in s.polygons_full]) if s is not None else sg.Polygon())
    n = max(1, round(deckel/schritt)); v = 0.0
    for i, p in enumerate(L):
        kern = p.buffer(-waende*BAHN)
        for d in range(1, n+1):
            for q in (i-d, i+d): kern = kern.intersection(L[q]) if 0 <= q < len(L) else sg.Polygon()
        v += (p.area - kern.area*(1-FUELLUNG))*schritt
    return v/1000*DICHTE
GRUPPE = dict(halbschale='halbschale', riegel='riegel', kabelhalter='kabelhalter', anschlag='adapter', adapter='adapter', fuss='fuss', kappe='kappe')
def exportiere(ziel):
    ziel = Path(ziel); et = aufbau(); alle = teile(et); liste, szene = [], []; oben = et[-1]['z']+et[-1]['hoehe']
    for d in ('teile','szene','step'):
        (ziel/d).mkdir(parents=True, exist_ok=True)
        for f in (ziel/d).iterdir():
            if f.stem not in alle: f.unlink()
    m = Mesher(); xo = yo = zeile = 0.0
    for id, t in alle.items():
        dk = drucklage(t)
        export_stl(t['koerper'], str(ziel/'szene'/f'{id}.stl'), tolerance=0.04, angular_tolerance=0.2)
        export_stl(dk, str(ziel/'teile'/f'{id}.stl'), tolerance=0.02, angular_tolerance=0.15)
        export_step(t['koerper'], str(ziel/'step'/f'{id}.step'))
        b = dk.bounding_box().size; gr = GRUPPE[id.split('_')[0]]
        if xo+b.X > 620: xo, yo, zeile = 0.0, yo+zeile+12, 0.0
        q = Pos(xo,yo,0)*dk; q.label = f"{len(t['inst'])}x {t['name']}"
        m.add_shape(q, linear_deflection=0.02, angular_deflection=0.15, part_number=id); xo += b.X+12; zeile = max(zeile, b.Y)
        for n, l in t['inst']: szene.append(dict(stl=f'szene/{id}.stl', teil=id, gruppe=gr, etage=n, **l))
        liste.append(dict(id=id, gruppe=gr, stl=f'teile/{id}.stl', name=t['name'], anzahl=len(t['inst']), farbe=t['farbe'], gramm=round(gramm(ziel/'teile'/f'{id}.stl', t['waende']),1),
            waende=t['waende'], fuellung_prozent=int(FUELLUNG*100), groesse_druck=[round(b.X,1),round(b.Y,1),round(b.Z,1)], szene=f'szene/{id}.stl', druck=f'teile/{id}.stl'))
        print(f"  {id}: {liste[-1]['gramm']} g, {liste[-1]['groesse_druck']}", flush=True)
    m.write(str(ziel/'laptop-turm.3mf'))
    rel = lambda teil, l, z=0.0: dict(teil=teil, stl=f'szene/{teil}.stl', position=[round(l['position'][0]-XM,3), round(l['position'][1]-YM,3), round(l['position'][2]-z,3)], rotation=l['rotation'])
    module = {art: dict(hoehe=h, instanzen=[rel('halbschale_'+art, T(0,0,0)), rel('halbschale_'+art, T(BREITE,2*YM,0,180))] + [rel('riegel', ecke(c,0)) for c in ('vl','hl','vr','hr')],
                        ecken={c: rel('kabelhalter', ecke(c,0)) for c in ('vl','hl','vr','hr')}) for art, h in MODULHOEHE.items()}
    ger = []
    for e in et:
        g = e['geraet']
        if not g: continue
        ger.append(dict(id=g['id'], name=g['name'], etage=e['nr'], position=[g['x'], g['y'], g['z']], groesse=[g['kurz'], g['lang'], round(g['hoch'],2)], fuss=g['fuss'], scharnier=g['scharnier'],
            port=g['port'], port_seite=g['port_seite'], dockport=g['dockport'], dock=g['dock'], adapter='anschlag_'+g['id'], fuehrungen=len(e['leisten']), spiel_seite=e['spiel'], spiel_oben=round(e['hoehe']-BODEN-g['hoch'],2), kg=g['kg']))
    kab, ziele = kabelwege(et)
    tief = max(g['position'][1]+g['groesse'][1] for g in ger)
    man = dict(einheit='mm', stand=datetime.datetime.now().isoformat(timespec='seconds'),
        turm=dict(hoehe=oben, hoehe_mit_kappen=oben+KAPPE_H, breite=BREITE, breite_mit_haltern=BREITE+2*11.6, tiefe=Y1-Y0, tiefe_mit_geraeten=tief, fach_breite=BREITE-2*POST_X, fuss_hoehe=FUSS_H, boden_dicke=BODEN,
                  licht_hoch=MODULHOEHE['hoch']-BODEN, licht_flach=MODULHOEHE['flach']-BODEN, etagen=[dict(nr=e['nr'], modul=e['modul'], z=e['z'], hoehe=e['hoehe'], geraet=e['geraet'] and e['geraet']['id']) for e in et]),
        gramm_gesamt=round(sum(t['gramm']*t['anzahl'] for t in liste)), kabelreserve=KABELRESERVE,
        teile=liste, szene=szene, module=module, fuesse=[rel('fuss', l) for _, l in alle['fuss']['inst']], kappen=[rel('kappe', l, oben) for _, l in alle['kappe']['inst']],
        geraete=ger, kabel=kab, dock_ziele=ziele, dock=dict(position=[*DOCK_XY, 0], hinweis='Dock steht rechts neben dem Turm auf dem Tisch'))
    import kippen; man['stapeln'] = kippen.rechne(man)
    (ziel/'manifest.json').write_text(json.dumps(man, ensure_ascii=False, indent=1))
    return man
if __name__ == '__main__':
    r = exportiere(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent)
    for t in r['teile']: print(f"{t['anzahl']:2d}x {t['name']:32s} {t['gramm']:6.1f} g  {t['groesse_druck']}")
    print('gesamt', r['gramm_gesamt'], 'g, Hoehe', r['turm']['hoehe'])
