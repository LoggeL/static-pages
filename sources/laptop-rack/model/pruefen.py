"""Prueft das Rack: Ueberschneidungen, Spiel, Auszug, Kippen, Wand, Druckbarkeit, Wanne, Kabelwege.  Aufruf: python pruefen.py <ordner mit rack.py>"""
import sys, json, math, itertools; sys.path.insert(0, sys.argv[1]); import rack as R
from build123d import *
import trimesh, numpy as np, pathlib
Z=pathlib.Path(sys.argv[1]); T=R.teile(); L=R.geraete_lage()
def lage(k,M):
    rz=math.degrees(math.atan2(M[1][0],M[0][0])); return Pos(M[0][3],M[1][3],M[2][3])*Rot(0,0,rz)*k
inst=[(f"{k}#{i}",lage(t['koerper'],M)) for k,t in T.items() for i,M in enumerate(t['inst'])]
bb={n:k.bounding_box() for n,k in inst}
def nah(a,b,e=0.0): return all(getattr(a.min,c)<=getattr(b.max,c)+e and getattr(b.min,c)<=getattr(a.max,c)+e for c in 'XYZ')
def schnitt(a,b):
    r=a&b
    if r is None: return 0.0
    if hasattr(r,'volume'): return r.volume
    return sum(x.volume for x in r)
print('== 1 Ueberschneidungen zwischen Teilen'); n=0; schlecht={}
for (a,ka),(b,kb) in itertools.combinations(inst,2):
    if nah(bb[a],bb[b]):
        n+=1; v=schnitt(ka,kb)
        if v>0.02: schlecht.setdefault((a.split('#')[0],b.split('#')[0]),[]).append((a.split('#')[1],b.split('#')[1],round(v,2)))
print(' geprueft',n,'Paare; Ueberschneidung >0,02 mm3:',schlecht or 'keine')
print('== 2 Geraete: Spiel und Auszug nach vorn (Quader inkl. Fusszuschlag und 9-Zellen-Hoehe)',flush=True)
def geraet(g,lang=0):
    d=g['dick']+g['zuschlag']
    return R.quader(g['x']-d/2,g['x']+d/2,R.GERAET_Y-lang,R.GERAET_Y+g['lang'],g['z'],g['z']+g['hoch_max'])
for g in L:
    d0=geraet(g); weg=geraet(g,400); b0,b1=d0.bounding_box(),weg.bounding_box()
    v0=[(n,round(schnitt(d0,k),2)) for n,k in inst if nah(bb[n],b0) and schnitt(d0,k)>0.02]
    v1=[(n,round(schnitt(weg,k),2)) for n,k in inst if nah(bb[n],b1) and schnitt(weg,k)>0.02]
    ab=sorted((round(weg.distance_to(k),2),n) for n,k in inst if n.startswith(('mast','reiter')) and nah(bb[n],b1,20))
    frei=(R.LICHT_FUEHR-g['dick']-g['zuschlag']-2*g['filz']) if g['direkt'] else 2*R.SPIEL
    andere=[h['id'] for h in L if h['id']!=g['id'] and schnitt(weg,geraet(h))>0.02]
    print(f" {g['id']:8s} Kollision stehend {v0 or '-'} / Auszug {v1 or '-'} / Nachbargeraete {andere or '-'} | Restspiel nach Filz {frei:.1f} mm + {g['zuschlag']:.0f} mm Fusszuschlag | Mast/Reiter am Auszugsweg {ab[:2]}",flush=True)
print('== 3 Kippen')
def masse(t): return R.gramm(t['koerper'],t['waende'])/1000
einz=[(masse(T[n.split('#')[0]]),k.center(CenterOf.MASS)) for n,k in inst]
def kipp(ger,rackteile,x0,x1,y0,y1,name):
    P=[(m,c.X,c.Y,c.Z) for m,c in rackteile]+[(g['kg_max'],g['x'],R.GERAET_Y+g['lang']/2,g['z']+g['hoch_max']/2) for g in ger]
    M=sum(p[0] for p in P); X,Y,H=(sum(p[0]*p[i] for p in P)/M for i in (1,2,3)); hoch=max(g['z']+g['hoch_max'] for g in ger)
    print(f"  {name}: Masse {M:.2f} kg, Schwerpunkt X {X:.0f} Y {Y:.0f} Z {H:.0f}")
    print("    "+"; ".join(f"{r} {math.degrees(math.atan2(a,H)):.0f} Grad / {M*9.81*a/hoch:.1f} N oben" for r,a in (('links',X-x0),('rechts',x1-X),('vorn',Y-y0),('hinten',y1-Y))))
yv,yh=R.SCHIENE_Y[0]-R.S_BASIS-R.S_RAND, R.SCHIENE_Y[1]+R.S_BASIS+R.S_RAND
e=[g for g in L if g['id']=='e6510']; tk=Pos(50,0,0)*T['traeger']['koerper']
kipp(e,[(masse(T['traeger']),tk.center(CenterOf.MASS))],50+R.FUSS_X0,50+R.FUSS_X0+R.FUSS_B,yv,yh,'ein Traeger ohne Schiene, E6510')
kipp(e,einz,0,300,yv,yh,'Rack, nur E6510 in Fach 2')
kipp([dict(e[0],x=25.0)],einz,0,300,yv,yh,'Rack, nur E6510 in Fach 1')
kipp(L,einz,0,300,yv,yh,'Rack voll')
for g in L:
    y=R.GERAET_Y+g['lang']/2; print(f"   {g['id']:8s} Schwerpunkt Y {y:.0f}: {y-R.SATTEL_Y[0]:.0f} mm hinter der vorderen, {R.SATTEL_Y[1]+R.SATTEL_T-y:.0f} mm vor der hinteren Auflagekante")
print('== 4 Traegerwand (Kragbalken, SCHAETZUNG)')
b,t1,t2,w2=40.0,R.WAND,R.FUEHR_T,R.FUEHR_HALS+R.FUEHR_T
A1,A2=b*t1,w2*t2; ys=(A1*t1/2+A2*(t1+t2/2))/(A1+A2); I=b*t1**3/12+A1*(ys-t1/2)**2+w2*t2**3/12+A2*(t1+t2/2-ys)**2
c=max(ys,t1+t2-ys); W=I/c; print(f"  Querschnitt je Station: I={I:.0f} mm4, W={W:.0f} mm3")
for F in (5,10,20):
    g=[h for h in L if h['id']=='e16'][0]; H=g['hoch']-3; M=F*H/2; hebel=R.ADAPTER_H-6
    print(f"  {F:2d} N quer an der E16-Oberkante, aeussere Wand allein: {M/W:.1f} N/mm2, Sicherheit {25/(M/W):.1f} gegen 25 N/mm2, Auslenkung {(M/hebel)*hebel**3/(3*1900*I):.1f} mm am Adapterkopf")
print('== 5 Druckbarkeit',flush=True)
for k,t in T.items():
    m=trimesh.load(str(Z/'teile'/f'{k}.stl')); s=m.extents; n=m.face_normals; zc=m.triangles_center[:,2]
    w=np.degrees(np.arccos(np.clip(-n[:,2],-1,1))); ueber=(w<44)&(zc>0.05); br=[]
    if ueber.any():
        for q in m.submesh([np.where(ueber)[0]],append=True).split(only_watertight=False):
            e_=q.extents
            if q.area>1.5: br.append((round(float(min(e_[0],e_[1])),1),round(float(max(e_[0],e_[1])),1),round(float(q.bounds[0][2]),1)))
    print(f"  {k:16s} {s[0]:.0f}x{s[1]:.0f}x{s[2]:.0f} dicht={m.is_watertight} Koerper={m.body_count} passt250={max(s)<250} Auflage {m.area_faces[zc<0.02].sum()/100:.1f} cm2 | flache Unterseiten (kurz, lang, Z): {sorted(set(br),reverse=True)[:6]}")
print('== 6 Wanne')
iy=R.WANNE_Y1-2.4-(R.SCHIENE_Y[1]+R.S_BASIS+R.S_RAND+2.7); ix=R.RASTER*6; tief=21.6
v=7*(R.KABELRESERVE+ix*0.5)*math.pi*4.5**2/4
print(f"  innen {ix:.0f} x {iy:.1f} x {tief} mm; 7 Kabel x (300 Reserve + 150 Weg), 4,5 mm: {v/1000:.0f} cm3 = {v/(iy*tief*ix)*100:.0f} % des Raums; Schlaufenradius bis {iy/2-2.3:.0f} mm; Luft zum tiefsten Geraet {min(g['z'] for g in L)-26:.1f} mm")

print('== 7 Kabelwege (Mittellinie, Abstand minus Radius)')
def bahn(P):
    P=np.array(P,float); Q=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); out=[]
    for i in range(1,len(Q)-2):
        a,b_,c_,d=Q[i-1:i+3]
        for u in np.linspace(0,1,10,endpoint=False): out.append(.5*((2*b_)+(-a+c_)*u+(2*a-5*b_+4*c_-d)*u*u+(-a+3*b_-3*c_+d)*u**3))
    return np.array(out+[P[-1]])
K=R.kabelwege(); B={k['id']:bahn(k['punkte']) for k in K}; netz={}
for k,t in T.items():
    m0=trimesh.load(str(Z/'szene'/f'{k}.stl'))
    for i,M in enumerate(t['inst']): m=m0.copy(); m.apply_transform(np.array(M,float)); netz[f'{k}#{i}']=m
from trimesh.proximity import signed_distance
for k in K:
    b_=B[k['id']]; eng=[]
    for n_,m in netz.items():
        lo,hi=m.bounds; sel=b_[np.all((b_>lo-6)&(b_<hi+6),axis=1)]
        if len(sel): d=-signed_distance(m,sel); eng.append((round(float(d.min())-k['radius'],1),n_))
    ger_=[]
    for g in L:
        lo=np.array([g['x']-g['dick']/2,R.GERAET_Y,g['z']]); hi=np.array([g['x']+g['dick']/2,R.GERAET_Y+g['lang'],g['z']+g['hoch']])
        q_=b_[:-14] if g['id']==k['geraet'] else b_
        d=np.linalg.norm(np.maximum(np.maximum(lo-q_,q_-hi),0),axis=1).min()-k['radius']; ger_.append((round(float(d),1),g['id']))
    kab=[(round(float(np.linalg.norm(b_[:,None]-B[o['id']][None],axis=2).min())-k['radius']-o['radius'],1),o['id']) for o in K if o['id']!=k['id']]
    s_=np.linalg.norm(np.diff(b_,axis=0),axis=1).sum()
    print(f"  {k['id']:14s} Laenge ab Wanne {s_:.0f} mm | engste Teile {sorted(eng)[:3]} | Geraete {sorted(ger_)[:2]} | Kabel {sorted(kab)[:2]}")

print('== 8 Steckverbindungen (kleinster Abstand der Flaechen, Eingriff)')
fu,tr=lage(T['fuss']['koerper'],T['fuss']['inst'][0]),T['traeger']['koerper']; sc=lage(T['schiene']['koerper'],T['schiene']['inst'][0])
print('  Fuss: Rasteingriff 0,6 mm, Dehnung beim Einrasten', round(1.5*1.6*0.6/8.0**2*100,1),'% (Biegebalken 8 mm lang, 1,6 mm dick)')
for a,b_,z,w in (('Fuss in Schiene (Heben 1 mm)',fu,sc,(0,0,1)),('Fuss in Traeger (Ziehen 1,5 mm)',tr,fu,(0,0,1.5)),('Mast in Pfosten (nach vorn 1 mm)',T['mast_lang']['koerper'],tr,(0,-1,0)),('Reiter auf Mast (nach vorn 1,5 mm)',lage(T['reiter']['koerper'],T['reiter']['inst'][0]),T['mast_lang']['koerper'],(0,-1.5,0)),('Adapter quer am Traeger (0,6 mm nach vorn)',lage(T['adapter_e16']['koerper'],[[1,0,0,0],[0,1,0,16],[0,0,1,0]]),tr,(0,-0.6,0))):
    print(f"  {a}: gehalten={'ja' if schnitt(Pos(*w)*b_,z)>0.5 else 'NEIN'}")
