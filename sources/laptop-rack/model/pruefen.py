"""Prueft den Laptop-Turm an den exportierten Netzen.  Aufruf: python pruefen.py <modellordner>   (vorher turm.py laufen lassen)
Braucht: trimesh, manifold3d, numpy, shapely"""
import sys, json, math, itertools; from pathlib import Path
import numpy as np, trimesh, manifold3d as m3
Z = Path(sys.argv[1]).resolve(); sys.path.insert(0, str(Z)); import turm as R
M = json.loads((Z/'manifest.json').read_text()); FEHLER = []; E_PETG = 1900.0
def sagt(t): print(t, flush=True)
def urteil(ok, text): sagt(f"  [{'ok' if ok else 'FEHLER'}] {text}"); FEHLER.extend([] if ok else [text])
def netz(p): return trimesh.load(str(Z/p))
def voll(m): return m3.Manifold(m3.Mesh(np.asarray(m.vertices, np.float32), np.asarray(m.faces, np.uint32)))
ROH = {t['id']: netz(t['szene']) for t in M['teile']}; K = {k: voll(m) for k, m in ROH.items()}
def an(k, pos, rz=0): return k.rotate((0,0,rz)).translate(tuple(pos))
def quader(x0,x1,y0,y1,z0,z1): return m3.Manifold.cube((x1-x0,y1-y0,z1-z0)).translate((x0,y0,z0))
def bb(k): return np.array(k.bounding_box())
def nah(a, b, e=0.0): return bool(np.all(a[:3] <= b[3:]+e) and np.all(b[:3] <= a[3:]+e))
def ueb(a, b): return (a ^ b).volume()
S = [(f"{s['teil']}@{s['etage']}{'v' if s['position'][1] < 150 or s['teil'].startswith('halb') else 'h'}#{i}", s, an(K[s['teil']], s['position'], s['rotation'][2])) for i, s in enumerate(M['szene'])]
B = {n: bb(k) for n, _, k in S}; G = {g['id']: g for g in M['geraete']}
def geraet(g, dx=0, dz=0, dy=0, breit=None):
    p, s = g['position'], g['groesse']; x0 = p[0]-(breit-s[0] if breit else 0)
    return quader(x0-dx, p[0]+s[0]+dx, p[1]+dy, p[1]+s[1]+dy, p[2]+0.02, p[2]+s[2]+dz)
def bahn(P, n=4):
    P = np.array(P, float); Q = np.vstack([2*P[0]-P[1], P, 2*P[-1]-P[-2]]); out = []
    for i in range(1, len(Q)-2):
        a,b,c,d = Q[i-1:i+3]
        for u in np.linspace(0,1,n,endpoint=False): out.append(.5*((2*b)+(-a+c)*u+(2*a-5*b+4*c-d)*u*u+(-a+3*b-3*c+d)*u**3))
    return np.array(out+[P[-1]])
def schlauch(P, r):
    k = [m3.Manifold.sphere(r, 12).translate(tuple(p)) for p in P]
    return m3.Manifold.batch_boolean([m3.Manifold.batch_hull([a,b]) for a,b in zip(k,k[1:])], m3.OpType.Add)

sagt(f"Modellstand {M['stand']}, geprüft an den exportierten STL-Netzen. Es ist nichts gedruckt.")
sagt('== 1 Teile einzeln (Drucklage)')
ecke = quader(-1,18,-1,28,-1,300)
for t in M['teile']:
    m = netz(t['druck']); e = m.extents; n = m.face_normals; zc = m.triangles_center[:,2]
    dx = (250-e[0])/2; frei = ueb(voll(m).translate(((256-e[0])/2,(256-e[1])/2,0)), ecke) < 1e-3
    w = np.degrees(np.arccos(np.clip(-n[:,2],-1,1))); u = (w < 44.5) & (zc > 0.05); br = []
    if u.any():
        for q in m.submesh([np.where(u)[0]], append=True).split(only_watertight=False):
            if q.area > 1.0:
                # Spannweite: kleinste Breite der Flaeche (gedrehtes Rechteck)
                r = trimesh.path.polygons.projected(q, (0,0,1)); r = r.minimum_rotated_rectangle.exterior.coords if r is not None and r.area > 0.2 else [(0,0),(0,0),(0,0)]
                a, b = sorted((math.dist(r[0],r[1]), math.dist(r[1],r[2]))); br.append((round(a,1), round(b,1), round(float(q.bounds[0][2]),1)))
    kurz = max([b[0] for b in br], default=0)
    urteil(m.is_watertight and m.body_count == 1 and max(e[:2]) <= 250 and e[2] <= 250 and frei and kurz <= 20.05, f"{t['id']}: {e[0]:.0f} x {e[1]:.0f} x {e[2]:.0f} mm, dicht {m.is_watertight}, Körper {m.body_count}, Bettecke frei {frei}, Auflage {m.area_faces[zc<0.02].sum()/100:.1f} cm², flache Unterseiten (Spannweite, Länge, Höhe): {sorted(set(br), reverse=True)[:5] or 'keine'}")

sagt('== 2 Überschneidungen in Einbaulage')
schl, n = [], 0
for (a,_,ka),(b,_,kb) in itertools.combinations(S, 2):
    if nah(B[a],B[b]):
        n += 1; v = ueb(ka,kb)
        if v > 0.02: schl.append((a,b,round(v,2)))
urteil(not schl, f"{n} benachbarte Paare von {len(S)} Teilen, größer 0,02 mm³: {schl or 'keine'}")
sitz = []
for a, s, k in S:
    if s['gruppe'] in ('riegel','kabelhalter','fuss','kappe'):     # Steckt der Zapfen wirklich in Pfosten und Zapfen? Huellkoerper gegen Modulumriss
        x, y = (B[a][0]+B[a][3])/2, (B[a][1]+B[a][4])/2
        pf = [quader(x0,x0+R.POST_X,ym-13,ym+13,0,400) for x0 in (0,R.BREITE-R.POST_X) for ym in R.POST_M]
        innen = max(ueb(k,p) for p in pf); soll = {'riegel':250,'kabelhalter':250,'fuss':1500,'kappe':2000}[s['gruppe']]
        lift = 0.0
        if s['gruppe'] in ('riegel','kabelhalter'):                # sperrt er gegen Abheben? Modul 1 mm anheben, der Zapfen darunter bleibt
            unten = [q for b,t,q in S if (t['gruppe'] == 'fuss' if s['etage'] == 1 else t['gruppe'] == 'halbschale' and t['etage'] == s['etage']-1) and nah(B[a],B[b],2)]
            lift = sum(ueb(k.translate((0,0,1)),q) for q in unten); ok = innen > soll and lift > 2
        else: ok = innen > soll
        if not ok: sitz.append((a, round(innen), round(lift,1)))
urteil(not sitz, f"jeder Riegel, Kabelhalter, Fuß und jede Kappe steckt in einem Pfosten, Riegel und Halter sperren gegen Abheben. Ausnahmen: {sitz or 'keine'}")
v = [(g['id'],a,round(ueb(geraet(g),k),2)) for g in G.values() for a,_,k in S if nah(bb(geraet(g)),B[a]) and ueb(geraet(g),k) > 0.02]
urteil(not v, f"Geräte (Quader mit Fußzuschlag) gegen alle Teile: {v or 'keine Überschneidung'}")

sagt('== 3 Halbschale: zwei identische Exemplare, eines um 180 Grad gedreht')
for art in R.MODULHOEHE:
    a = K['halbschale_'+art]; b = an(a, (R.BREITE,2*R.YM,0), 180); H = R.MODULHOEHE[art]
    urteil(ueb(a,b) < 0.02, f"{art}: Überschneidung im Mittelstoß {ueb(a,b):.3f} mm³")
    for name, s in (('vl',0),('hl',0),('vr',0),('hr',0)):
        l = R.ecke(name,0); teil = a if name[1] == 'l' else b
        drin = {k: ueb(an(K[k],l['position'],l['rotation'][2]), teil) for k in ('riegel','kabelhalter')}
        hebt = ueb(an(K['riegel'],l['position'],l['rotation'][2]).translate((0,0,0.6)), teil); seit = min(ueb(an(K['riegel'],l['position'],l['rotation'][2]).translate((0,d,0)), teil) for d in (0.8,-0.8))
        urteil(max(drin.values()) < 0.02 and hebt > 0.5 and seit > 0.5, f"{art}, Ecke {name}: Querschlitz nimmt Riegel und Kabelhalter auf (Überschneidung {max(drin.values()):.3f}), führt sie in Höhe und Tiefe")

sagt('== 4 Mittelstoß')
a = K['halbschale_flach']; b = an(a, (R.BREITE,2*R.YM,0), 180); xe = R.XM+R.FINGER_L; e1 = R.EIGENE[1]
haken = quader(xe-12, xe-3, e1-R.FINGER_B-3, e1-R.FINGER_B+0.05, -1, 9)
ohne = a - haken; bo = an(ohne, (R.BREITE,2*R.YM,0), 180)
w = max((ueb(ohne, bo.translate((d,0,0))), d) for d in np.arange(0, 60, 1.0)); urteil(w[0] < 0.02, f"waagerecht zusammenschieben über 60 mm Weg, ohne die federnden Haken: größte Überschneidung {w[0]:.3f} mm³")
for d in (0.25,0.6,1,2,3): sagt(f"     auseinandergezogen {d} mm: Haken überdecken die Rasttaschen mit {ueb(a, b.translate((d,0,0))):.1f} mm³")
urteil(ueb(a,b.translate((1,0,0))) > 5, 'Raste sperrt spätestens nach 1 mm')
for nme, d in (('nach vorn',(0,-0.8,0)),('nach hinten',(0,0.8,0)),('auf',(0,0,0.8)),('ab',(0,0,-0.8)),('zusammen',(-0.6,0,0))): urteil(ueb(a,b.translate(d)) > 1, f"eine Hälfte 0,8 mm {nme}: gehalten, {ueb(a,b.translate(d)):.0f} mm³")
t, br = 2.4, 6.0; ex = t/2+R.HAKEN-R.HAKEN_TIEF/2; W = br*t*t/6; fz = 40/(1/(t*br)+ex/W); fl = 25*R.HAKEN_TIEF*br
arm = 30.0; sagt(f"     SCHÄTZUNG Haltekraft je Haken: Federarm {fz:.0f} N (40 N/mm², Zug mit {ex:.1f} mm Hebel, ohne Abstützung), Hakenflanke {fl:.0f} N (25 N/mm²). Zwei Haken je Modul: rund {2*min(fz,fl):.0f} N, mit Sicherheit 2 rund {min(fz,fl):.0f} N. Dehnung beim Einrasten {1.5*t*R.HAKEN_TIEF/arm**2*100:.1f} %")

sagt('== 5 Geräte herausziehen (gerade nach vorn, Kabelhalter bestückt)')
park = []
for s in M['szene']:
    if s['teil'] == 'kabelhalter' and s['position'][1] < 100:                 # Stecker steht vor der vorderen Oese
        for (x,z),lab in ((R.LADE_XZ,'Lade'),(R.DOCK_XZ,'Dock')): park.append((f"{lab}stecker@{s['etage']}", an(quader(x-3.25,x+3.25,R.POST_M[0]-5.7-30,R.POST_M[0]-5.8,z-3.25,z+3.25), s['position'], s['rotation'][2]) if s['rotation'][2] == 0 else quader(R.BREITE-x-3.25,R.BREITE-x+3.25,R.POST_M[0]-5.7-30,R.POST_M[0]-5.8,s['position'][2]+z-3.25,s['position'][2]+z+3.25)))
KAB = [(k['geraet'], k['typ'], schlauch(bahn(k['punkte'],2), k['radius'])) for k in M['kabel']]
def bahnfrei(g, dx=0, dz=0, breit=None):
    p, s = g['position'], g['groesse']; w = geraet(g,dx,dz,0,breit); lang = quader(*[f(w.bounding_box()) for f in (lambda q:q[0],lambda q:q[3],lambda q:-s[1]-60,lambda q:q[4],lambda q:q[2],lambda q:q[5])]); bl = bb(lang)
    return [(n,round(ueb(lang,k),2)) for n,_,k in S if nah(bl,B[n]) and ueb(lang,k) > 0.02]
DOCKS = {d['geraet']: schlauch(bahn(d['punkte'],2), d['radius']) for d in M['dock_ziele']}
for g in G.values():
    faelle = [('',None)] + ([(', mit 9-Zellen-Akku 275 mm',275.0)] if g['id'] == 'e6510' else [])
    for txt, breit in faelle:
        v = bahnfrei(g, breit=breit); lang = quader(g['position'][0]-(breit-g['groesse'][0] if breit else 0), g['position'][0]+g['groesse'][0], -g['groesse'][1]-60, g['position'][1]+g['groesse'][1], g['position'][2]+.02, g['position'][2]+g['groesse'][2])
        st = [n for n,k in park if ueb(lang,k) > 0.02]; an_ = [h for h in G if h != g['id'] and ueb(lang,geraet(G[h])) > 0.02]
        ka = [(q,t) for q,t,k in KAB if q != g['id'] and ueb(lang,k) > 0.05] + [('Dock an '+q) for q,k in DOCKS.items() if q != g['id'] and ueb(lang,k) > 0.05]
        # Restspiel: Geraet versetzen, bis etwas anstoesst
        def bis(ax, s):
            w = geraet(g, breit=breit)
            for i in range(1, 400):
                if any(ueb(w.translate(tuple(s*0.1*i if j == ax else 0 for j in range(3))),k) > 0.05 for n,_,k in S if nah(bb(w),B[n],41)): return (i-1)/10
            return 40.0
        l_, r_, o_ = bis(0,-1), bis(0,1), bis(2,1)
        urteil(not (v or st or an_ or ka), f"{g['id']}{txt}: Weg frei {'ja' if not v else v}, geparkte Stecker {st or 'frei'}, Nachbargeräte {an_ or 'frei'}, fremde Kabel {ka or 'frei'} | Restspiel links {l_:.1f}, rechts {r_:.1f}, oben {o_:.1f} mm")

for gid, k in DOCKS.items():
    n = G[gid]['etage']; u = next((g for g in G.values() if g['etage'] == n-1), None); b_ = bb(k)
    if u: p, s = u['position'], u['groesse']; w = quader(p[0],p[0]+s[0],-s[1]-60,p[1]+s[1],p[2],p[2]+s[2]); d = k.min_gap(w, 60.0); urteil(d >= 3, f"Dock an {gid} (Etage {n}): Etage darunter ({u['id']}) lässt sich herausziehen, Abstand Kabel zum Auszugsweg {d:.1f} mm; Kabel reicht bis X {b_[3]:.0f}, Y {b_[1]:.0f}")
sagt('== 6 Netzbuchsen an der Scharnierkante (Stecker 13 mm dick, 45 mm lang, von links)')
for gid in ('e6510','x230'):
    g = G[gid]; q = R.GERAETE[gid]; x, y, z = g['port']; v, tr = [], []
    for dy in (-q['tol'],0,q['tol']):
        for dz in (-5,0,5):
            st = m3.Manifold.cylinder(45,6.5,6.5,32).rotate((0,-90,0)).translate((x-0.1,y+dy,z+dz)); hand = quader(x-75,x-20,y+dy-6.5,y+dy+6.5,z+dz-6.5,z+dz+6.5)
            tr += [(dy,dz,n) for n,_,k in S if nah(bb(st),B[n]) and ueb(st,k) > 0.02] + [(dy,dz,n,'Zuführung') for n,_,k in S if nah(bb(hand),B[n]) and ueb(hand,k) > 0.02]
    eng = [t for t in tr]; urteil(not [t for t in tr if t[1] == 0], f"{gid}: Port Y {y-q['tol']:.0f} bis {y+q['tol']:.0f}, Z {z:.0f}: in ganzer Y-Toleranz erreichbar; bei ±5 mm Höhenfehler {'auch' if not tr else 'stößt an: '+str(sorted(set(eng)))}; Steckerende bei X {x-45:.0f}")

sagt('== 7 Module aufsetzen, abheben, verriegeln, in jeder Reihenfolge')
def modul(art, dz=0): h = K['halbschale_'+art]; return h.translate((0,0,dz)) + an(h,(R.BREITE,2*R.YM,dz),180)
fu = m3.Manifold.batch_boolean([an(K['fuss'],f['position'],f['rotation'][2]) for f in M['szene'] if f['teil'] == 'fuss'], m3.OpType.Add)
ka = m3.Manifold.batch_boolean([an(K['kappe'],(f['position'][0],f['position'][1],0)) for f in M['szene'] if f['teil'] == 'kappe'], m3.OpType.Add)
def senkrecht(unten, oben, h): return max(ueb(unten, oben.translate((0,0,h+d))) for d in np.arange(0,16,0.5))
for u in ('Fuß','hoch','flach'):
    k, h = (fu, R.FUSS_H) if u == 'Fuß' else (modul(u), R.MODULHOEHE[u])
    for o in ('hoch','flach'):
        w = senkrecht(k, modul(o), h); auf = ueb(k, modul(o,h-0.05)); urteil(w < 0.02 and auf > 10, f"{o} auf {u}: senkrecht auf und ab ohne Überschneidung ({w:.3f} mm³), sitzt auf {auf/0.05:.0f} mm² Pfostenfläche auf")
    if u != 'Fuß':
        zunge = ueb(k, ka.translate((0,0,h))); zieh = ueb(k, ka.translate((0,0,h+1.2))); urteil(zunge < 0.02 and zieh > 1, f"Kappe auf {u}: Überschneidung {zunge:.3f} mm³, Rastnasen greifen nach 1,2 mm Abziehen mit {zieh:.1f} mm³")
turm2 = modul('flach') + modul('flach',36)
for teil in ('riegel','kabelhalter'):
    kk = K[teil]; nase = quader(R.POST_X/2+R.ZAPFEN_X/2+0.15, 12, 30, 56, 0, R.SLOT_Z[0]+0.26); starr = kk - nase
    w = [round(max(ueb(turm2, an(starr,(l['position'][0]+s*d,l['position'][1],36),l['rotation'][2])) for d in np.arange(0,16,0.5)),3) for c in ('vl','hl','vr','hr') for l,s in ((R.ecke(c,0), -1 if c[1] == 'l' else 1),)]
    urteil(max(w) < 0.02, f"{teil}: an allen vier Ecken waagerecht einstecken, ohne federnde Rastnase, Überschneidung {w}")
    l = R.ecke('vl',36); p = an(kk,l['position']); halt = {n: round(ueb(turm2,p.translate(d)),1) for n,d in (('heraus',(-1,0,0)),('hinein',(1,0,0)),('auf',(0,0,.6)),('ab',(0,0,-.6)),('vor',(0,-.6,0)),('zurück',(0,.6,0)))}; urteil(min(halt.values()) > 0.2, f"{teil} sitzt fest in allen Richtungen, Überdeckung in mm³: {halt}")
sperre = m3.Manifold.batch_boolean([an(K['riegel'],R.ecke(c,36)['position'],R.ecke(c,36)['rotation'][2]) for c in ('vl','hl','vr','hr')], m3.OpType.Add)
o_, u_ = modul('flach',36)+sperre, modul('flach'); hoch = next(d for d in np.arange(0,3,0.05) if ueb(o_.translate((0,0,d)),u_) > 0.05)
halt = {n: round(ueb(o_.translate(d),u_),1) for n,d in (('auf',(0,0,1)),('links',(-.6,0,0)),('rechts',(.6,0,0)),('vor',(0,-.6,0)),('zurück',(0,.6,0)))}
urteil(min(halt.values()) > 1, f"verriegeltes Modul in allen Richtungen gehalten: {halt}; Luft beim Anheben {hoch:.2f} mm")
A = (R.SLOT_Y*2*0+4*2*(R.ZAPFEN_Y-R.SLOT_Y)/2*R.ZAPFEN_X); steg = R.ZAPFEN_H-R.SLOT_Z[1]-0.75; W = R.ZAPFEN_X*steg**2/6
gew = sum(g['kg'] for g in G.values())+M['gramm_gesamt']/1000; Q = gew*9.81/4
sagt(f"     SCHÄTZUNG Tragen am obersten Modul: {gew:.1f} kg, je Pfosten {Q:.0f} N: Zug in den Zapfenflanken {Q/(A/4):.1f} N/mm² (Schichthaftung rund 25), Biegung im Steg über dem Schlitz {Q*R.SLOT_Y/8/W:.0f} N/mm² (Bahnrichtung rund 40)")

sagt('== 8 Anschlag und Seitenführung')
unten = modul('flach')
for gid in ('ipad','e6510'):
    k = K['anschlag_'+gid]; yb = R.FINGER_Y[-1]-R.BALKEN_B
    nasen = m3.Manifold.batch_boolean([quader(xm+(2.65 if s>0 else -5), xm+(5 if s>0 else -2.65), yb-12, yb, 0, 6) for xm in (R.X_ARM,R.BREITE-R.X_ARM) for s in (1,-1)], m3.OpType.Add); starr = k-nasen
    w = max(ueb(unten, starr.translate((0,d,0))) for d in np.arange(0,42,1.0)); urteil(w < 0.02, f"anschlag_{gid}: von hinten einschieben, ohne federnde Nasen: {w:.3f} mm³; hält gegen Zug nach hinten {ueb(unten,k.translate((0,1.2,0))):.1f} mm³, nach vorn {ueb(unten,k.translate((0,-1.5,0))):.1f}, auf {ueb(unten,k.translate((0,0,.8))):.1f}, ab {ueb(unten,k.translate((0,0,-.8))):.1f}"); urteil(ueb(unten,k.translate((0,1.2,0))) > 5, f"anschlag_{gid}: Nasen sperren mit voller Flanke")
fz = 40/(1/(1.8*2.4)+1.65/(2.4*1.8**2/6)); sagt(f"     SCHÄTZUNG Anschlag: {fz:.0f} N je Zunge (40 N/mm², Zug mit 1,65 mm Hebel), vier Zungen {4*fz:.0f} N, mit Sicherheit 2 rund {2*fz:.0f} N gegen ein eingeschobenes Gerät")
kr = 3*E_PETG*11.4*1.5**3/12/8.8**3*0.75*(1+0.3)/(1-0.3); sagt(f"     SCHÄTZUNG Riegel und Kabelhalter: rund {kr:.0f} N zum Herausziehen (45-Grad-Nase, Reibwert 0,3)")
l = next(s for s in M['szene'] if s['teil'] == 'adapter_fuehrung'); f = an(K['adapter_fuehrung'],(l['position'][0],l['position'][1],0),l['rotation'][2])
urteil(ueb(unten,f) < 0.02 and all(ueb(unten,f.translate(d)) > 0.3 for d in ((.8,0,0),(-.8,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-.6))), 'Seitenführung sitzt fest in allen Richtungen: '+str([round(ueb(unten,f.translate(d)),1) for d in ((.8,0,0),(-.8,0,0),(0,1,0),(0,-1,0),(0,0,1),(0,0,-.6))]))

sagt('== 9 Kabelwege (Schläuche mit Kabelradius gegen Netze; Geräte mit nur einem USB-C-Port: Ladekabel geparkt, wenn das Dock steckt)')
WEGE = {k['id']: k for k in M['kabel']} | {d['id']: d for d in M['dock_ziele'] if d['geraet'] != 'e16'}
P_ = {i: bahn(k['punkte'],3) for i,k in WEGE.items()}; SCH = {i: schlauch(P_[i], WEGE[i]['radius']) for i in WEGE}
for i, k in WEGE.items():
    s, b_ = SCH[i], bb(SCH[i]); v = [(n,round(ueb(s,q),1)) for n,_,q in S if nah(b_,B[n]) and ueb(s,q) > 0.05]
    gg = [h for h,g in G.items() if h != k['geraet'] and ueb(s,geraet(g)) > 0.05]; eig = ueb(schlauch(P_[i][:-2],k['radius']),geraet(G[k['geraet']])) > 0.05
    kk = [j for j in WEGE if j != i and not (i.startswith('dock') and j.startswith('dock')) and not (k['geraet'] == WEGE[j]['geraet'] and G[k['geraet']]['dockport'] == G[k['geraet']]['port']) and nah(b_,bb(SCH[j])) and ueb(s,SCH[j]) > 0.05]
    d = np.diff(P_[i],axis=0); L = np.linalg.norm(d,axis=1); w = np.arccos(np.clip((d[1:]*d[:-1]).sum(1)/(L[1:]*L[:-1]+1e-9),-1,1)); rmin = float(np.min(((L[1:]+L[:-1])/2/np.maximum(w,1e-6))[2:-2]))
    urteil(not (v or gg or eig or kk) and rmin >= 9, f"{i}: Länge {L.sum():.0f} mm, engster Bogen {rmin:.0f} mm | Teile {v or 'frei'}, Geräte {gg or ('eigenes' if eig else 'frei')}, Kabel {kk or 'frei'}")

sagt('== 10 Durchbiegung und Lasten (Balkenrechnung, SCHÄTZUNG)')
E, L = 1900.0, R.BREITE-R.POST_X; b_ = 2*R.BALKEN_B; I = 6*b_*R.BALKEN_H**3/12; g = R.GERAETE['e6510']; F = g['kg_max']*9.81
spiel_z = R.GLEIT; knick = 2*spiel_z/R.FINGER_L; dspiel = knick*L/4
for name, a in (('Füße 20 mm vom Geräterand',G['e6510']['position'][0]+20-R.POST_X/2),('gleichmäßig verteilt',None)):
    d = F/2*a*(3*L*L-4*a*a)/(24*E*I) if a else 5*F*L**3/(384*E*I); mm = F/2*a if a else F*L/8
    sagt(f"  E6510 {g['kg_max']} kg, {name}: Biegung {d:.1f} mm (Wände gelenkig, ungünstig) + Spiel im Mittelstoß {dspiel:.1f} mm = {d+dspiel:.1f} mm in der Mitte; Spannung {mm/(I/(R.BALKEN_H/2)):.1f} N/mm² längs der Bahnen")
stufe = sorted(G.values(), key=lambda g: g['etage'])
for g, o in zip(stufe, stufe[1:]):
    d = 5*o['kg']*9.81*L**3/(384*E*I)+dspiel; rest = g['spiel_oben']-d; urteil(rest >= 1.5, f"{g['id']}: Boden darüber hängt unter {o['id']} höchstens {d:.1f} mm durch (gleichmäßig verteilt, ungünstig), in der Mitte bleiben {rest:.1f} von {g['spiel_oben']:.1f} mm Luft")
sagt(f"  Kraft je Finger im Mittelstoß {F*L/8/(2*R.FINGER_L)/3:.1f} N auf die 45-Grad-Federn; Luft unter dem Boden der 1. Etage bis zum Tisch {R.FUSS_H:.0f} mm")
ges = gew-0.03; A = R.POST_X*R.POST_Y-(R.ZAPFEN_X+.6)*(R.ZAPFEN_Y+.6); q = ges*9.81/4
sagt(f"  unterste Steckung: {ges:.1f} kg, {q:.0f} N je Pfosten auf {A:.0f} mm² = {q/A:.2f} N/mm²; bei 50 N an der Oberkante zusätzlich {50*(M['turm']['hoehe']-14)/(R.POST_M[1]-R.POST_M[0])/2:.0f} N je Pfosten: {(q+50*(M['turm']['hoehe']-14)/(R.POST_M[1]-R.POST_M[0])/2)/A:.2f} N/mm²")

sagt('== 11 Kippen und Stapelhöhe (kippen.py)')
s = M['stapeln']; sagt('  Etagen  Höhe | N an der Oberkante: voll / nur oben / leer | Kippwinkel voll/oben/leer | Gerät oben 160 mm heraus: kippt ab Reibwert (nur oben / zwei untere belegt) | gibt bei 10 N seitlich nach')
for z in s['tabelle']: sagt(f"  {z['etagen']:4d} {z['hoehe']:6d} | {z['voll_n']:5.1f} / {z['oben_n']:4.1f} / {z['leer_n']:4.1f} | {z['voll_grad']} / {z['oben_grad']} / {z['leer_grad']} | {z['auszug_nur_oben']['kippt_ab_reibwert']:.2f} / {z['auszug_unten_zwei_belegt']['kippt_ab_reibwert']:.2f} | {z['nachgeben_seitlich_mm']} mm {'' if z['ok'] else '  > Grenze'}")
z = s['tabelle'][len(R.ETAGEN)-1]; sagt(f"  heutiger Turm nach Richtung: voll {z['voll_richtungen_n']}, nur oben {z['oben_richtungen_n']}, leer {z['leer_richtungen_n']}"); sagt(f"  frei stehend bis {s['max_etagen_frei']} Etagen. {s['kriterium']}")
fehlt = [t[k] for t in M['teile'] for k in ('stl','szene','druck') if not (Z/t[k]).exists()]; urteil(not fehlt and (Z/'laptop-turm.3mf').exists(), f"Manifest: fehlende Dateien {fehlt or 'keine'}")
sagt(f"\nERGEBNIS: {'alle Prüfungen bestanden' if not FEHLER else str(len(FEHLER))+' FEHLER'}"); [sagt('  - '+f) for f in FEHLER]
