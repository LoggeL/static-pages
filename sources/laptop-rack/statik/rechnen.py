"""Alle Lastfaelle fuer einen Modellstand. Aufruf: python rechnen.py <modellordner> <ausgabe.json> <teil> [Etagenzahlen bei hoehe, z. B. 11,12]
teil: bereit | ruhe | stoss | hoehe | pruefung | aufstuetzen (einzeln, damit sie parallel laufen koennen); Reduktion wird im Temp-Ordner zwischengespeichert."""
import os, sys, json, math, pickle, tempfile, hashlib, time
from pathlib import Path
ziel = Path(sys.argv[1]).resolve(); os.environ['TURM_MODELL'] = str(ziel); sys.path.insert(0, str(Path(__file__).parent))
import numpy as np, scipy.linalg as sl, turmstatik as T, turm as R
G = 9.81; KLEIN = bool(os.environ.get('TURM_KLEIN')) or sys.argv[3] in ('hoehe','stoss','pruefung')
def lade():
    h = hashlib.sha1(b''.join((ziel/f'step/halbschale_{a}.step').read_bytes() for a in ('hoch','flach'))+Path(T.__file__).read_bytes()).hexdigest()[:12]
    f = Path(tempfile.gettempdir())/f'turmred_{h}.pkl'
    if not f.exists(): n = f.with_suffix(f'.{os.getpid()}'); n.write_bytes(pickle.dumps(T.baue(ziel))); n.rename(f)
    k = f.with_suffix('.klein')                         # nur reduzierte Matrizen und die Senkung der Bodenoberseite: spart rund 800 MB Arbeitsspeicher
    if (KLEIN and not k.exists()) or not KLEIN:
        alles = pickle.loads(f.read_bytes())            # nur selbst erzeugte Zwischenstaende
        if not KLEIN: return alles
        for h in alles[0].values(): k_ = np.unique(h.netz.f[h.top][:,3:]); h.k_xy = h.netz.x[k_,:2].copy(); h.U = h.U[3*k_+2].copy(); h.Uf = h.Uf[3*k_+2].copy(); h.netz = h.w = None
        k.write_bytes(pickle.dumps(alles))
    return pickle.loads(k.read_bytes())
mod, man, ger = lade(); ger |= {k+'_steif': v for k, v in ger.items()}
gr = {t['id']: t['gramm']/1000 for t in man['teile']}; mas = {a: gr['halbschale_'+a]+0.005 for a in mod}
ET = [(e['modul'], e['geraet']) for e in man['turm']['etagen']]; N = len(ET); r = lambda x, n=2: round(float(x), n)
def etagen(n, voll=True): return [(a, g if voll else None) for a, g in (ET+[('flach','probook')]*20)[:n]]
def turm(et, c=1.0, **k): m = {a: h.gealtert(c) for a, h in mod.items()} if c != 1 else mod; tu = T.Turm(m, et, ger, mas, **k); tu.q0 = tu.loese(tu.f0); return tu
def schub(tu, F, schritt=5.0, q=None):
    q = tu.q0 if q is None else q; F = np.array(F, float); n = max(1, math.ceil(np.linalg.norm(F)/schritt))
    for s in range(1, n+1): q = tu.loese(tu.f0+tu.kopf(F*s/n), q)
    return q, tu.ort(q, len(tu.et)-1)-tu.ort(tu.q0, len(tu.et)-1)
def spannungen(tu, q, etagen=None):
    """Groesste Werte je Etage: Zug in der Schicht (groesste Hauptspannung in XY), Zug quer zur Schicht, Schub zwischen den Schichten"""
    out = []
    for i in etagen if etagen is not None else range(len(tu.et)):
        w = dict(xy=(0,None), z=(0,None), druck=(0,None), schub=(0,None)); h = tu.M[tu.et[i][0]]
        for d in (0,1):
            S, ok = T.knotenspannung(h, T.oertlich(tu, q, i, d)); X = h.netz.x; a, b, t = S[:,0], S[:,1], S[:,3]
            v = dict(xy=(a+b)/2+np.sqrt(((a-b)/2)**2+t**2), z=S[:,2], druck=-S[:,:3].min(1), schub=np.hypot(S[:,4], S[:,5]))
            for k, f in v.items():
                j = np.where(ok)[0][np.argsort(f[ok])[-15]]      # 15. groesster Knoten: blendet einzelne Netzspitzen an Kerben aus
                if f[j] > w[k][0]: w[k] = (r(f[j],1), [r(x,0) for x in X[j]])
        out.append({k: dict(wert=x[0], ort=x[1]) for k, x in w.items()})
    return out
def durchhang(tu, q, i):
    art = tu.et[i][0]; h = tu.M[art]; w = 0; lin = {}
    for d in (0,1):
        o = tu.off[2*i+d]; u = T.oertlich(tu, q, i, d)
        if h.netz is None: X, Y = h.k_xy.T                 # kleiner Zwischenstand: u enthaelt schon nur die Bodenoberseite
        else: k = np.unique(h.netz.f[h.top][:,3:]); u = u[3*k+2]; X, Y = h.netz.x[k,0], h.netz.x[k,1]
        b = np.mean([q[o+2], q[o+8]]); w = max(w, float((b-u).max()))
        if d: X, Y = R.BREITE-X, 2*R.YM-Y
        for x, y, v in zip(X, Y, b-u): lin.setdefault((int(x//10), 'v' if y < 70 else 'h' if y > 226 else 'm'), []).append(float(v))
    return w, {z: [[10*x+5, r(max(v))] for (x, t), v in sorted(lin.items()) if t == z] for z in 'vmh'}
def bereit(): return {}
def ruhe():
    out = {}
    for name, c in (('frisch',1.0), ('dauer',0.5)):
        tu = turm(ET, c); q = tu.q0; P = tu.pfosten(tu.N); o = dict(etagen=[], it=tu.it_, rest=float(tu.rest)); sp = spannungen(tu, q)
        for i in range(N):
            w, l = durchhang(tu, q, i); o['etagen'].append(dict(etage=i+1, geraet=ET[i][1], kg=ger[ET[i][1]]['kg'], durchhang=r(w), linie=l, spannung=sp[i], pfosten_max_n=r(P[i].max(),1), finger_max_n=r(max(tu.N[j] for j, a in enumerate(tu.art) if a == f'finger{i}'),1)))
        ts = turm([(a, g+'_steif') for a, g in ET], c)
        for i in range(N): o['etagen'][i]['durchhang_steif'] = r(durchhang(ts, ts.q0, i)[0])
        # Knicken: Vielfaches der heutigen Last, bei dem der Turm seitlich ausweicht
        KG = tu.kg(tu.pfosten(tu.N)).toarray(); K = tu.K.toarray()-KG; ev = sl.eigh(-KG, (K+K.T)/2, eigvals_only=True, subset_by_index=[tu.n-1, tu.n-1]); o['knick_faktor'] = r(1/ev[0],0)
        if c == 1.0:                                    # Eigenschwingung um die Ruhelage (Massen in Bodenhoehe)
            M = np.zeros(tu.n)
            for i, (a, g) in enumerate(ET):
                for d in (0,1):
                    for e in range(2): M[tu.off[2*i+d]+6*e:tu.off[2*i+d]+6*e+3] += (ger[g]['kg']+2*mas[a])/4
            K = tu.K.toarray(); K = (K+K.T)/2; w2, v = sl.eigh(np.diag(M/1000), K, subset_by_index=[tu.n-3, tu.n-1]); o['frequenz_hz'] = [r(math.sqrt(1/x)/2/math.pi) for x in w2[::-1]]
            o['form'] = [['x','y','z'][int(np.argmax(np.abs(np.diag([1,1,1])@[sum(abs(v[tu.off[2*i]+k+j,m]) for i in range(N) for j in (0,6)) for k in range(3)])))] for m in (2,1,0)]
        out[name] = o
    return out
def stoss():
    out = {}; tu = turm(ET); te = turm(etagen(N, False)); nur = turm([(a, None) for a, _ in ET[:-1]]+[ET[-1]])
    for name, t, Fs in (('voll',tu,(2,5,10,15,20,30,40)), ('nur_oben',nur,(2,5,8)), ('leer',te,(2,5,7))):
        z = out[name] = dict(x=[], y=[]); 
        for a, ri in (('x',(1,0,0)), ('y',(0,1,0))):
            q = t.q0; vor = 0
            for F in Fs:
                for s in np.linspace(vor, F, max(2, math.ceil((F-vor)/5)+1))[1:]: q = t.loese(t.f0+t.kopf(np.array(ri)*s), q)
                vor = F; w = t.ort(q, N-1)-t.ort(t.q0, N-1); ok = t.rest < 0.01 and abs(w).max() < 60
                z[a].append([F, r(w['xy'.index(a)]) if ok else None])
                if name == 'voll' and F == 10: z['je_etage_'+a] = [r((t.ort(q,i)-t.ort(t.q0,i))['xy'.index(a)]) for i in range(N)]
    # aufstuetzen: 150 N senkrecht auf einen Pfosten vorn rechts oben
    f = np.zeros(tu.n); o = tu.off[2*(N-1)+1]+12+6; f[o+2] = -150; q = tu.loese(tu.f0+f/2); q = tu.loese(tu.f0+f, q); P = tu.pfosten(tu.N)          # Spannung dazu: spannung.py
    out['aufstuetzen_150'] = dict(senkung=r(-(q[o+2]-tu.q0[o+2])), pfosten_max_n=r(P.max(),0), rest=float(tu.rest))
    # Herausziehen des obersten Geraets: Reibung 0,8 nach vorn auf dem Boden der obersten Etage
    F = 0.8*ger[ET[-1][1]]['kg']*G; f = np.zeros(tu.n); i = N-1
    for d in (0,1):
        for e in range(2): f[tu.off[2*i+d]+6*e+1] += -F/4*(1 if d == 0 else -1)
    q = tu.loese(tu.f0+f/2); q = tu.loese(tu.f0+f, q); out['herausziehen'] = dict(kraft=r(F,1), weg=r(abs((tu.ort(q,i,False)-tu.ort(tu.q0,i,False))[1])))
    return out
def hoehe():
    out = []
    for n in ([int(x) for x in sys.argv[4].split(',')] if len(sys.argv) > 4 else range(1, 15)):
        t = turm(etagen(n)); a, b = schub(t, (10,0,0))[1][0], schub(t, (0,10,0))[1][1]; out.append(dict(etagen=n, hoehe=r(t.z[-1],0), x=r(a), y=r(b), rest=float(t.rest)))
    return out
def aufstuetzen():
    """150 N auf eine obere Ecke: Spannungen in der untersten und obersten Etage, braucht den vollen Zwischenstand"""
    t = turm(ET); f = np.zeros(t.n); f[t.off[2*(N-1)+1]+12+6+2] = -150; q = t.loese(t.f0+f, t.loese(t.f0+f/2)); sp = spannungen(t, q, [0, N-1])
    return dict(spannung={k: max(e[k]['wert'] for e in sp) for k in ('xy','z','druck','schub')}, rest=float(t.rest))
def pruefung():
    """Wie stark haengen Durchhang (E6510, oberste Etage) und Seitenweg an den geschaetzten Kontaktwerten?"""
    alt = {k: getattr(T, k) for k in ('K_RING','K_FINGER','MU','GUMMI_N','GUMMI_T','K_ZAPFEN')}; out = {}
    for name, neu in dict(grund={}, ring_weich=dict(K_RING=3000.0), ring_hart=dict(K_RING=30000.0), finger_weich=dict(K_FINGER=500.0), reibung_015=dict(MU=0.15), reibung_040=dict(MU=0.4), gummi_weich=dict(GUMMI_N=100.0, GUMMI_T=15.0), zapfen_weich=dict(K_ZAPFEN=(700.0,130.0))).items():
        for k, v in (alt | neu).items(): setattr(T, k, v)
        t = turm(ET, mu=T.MU); out[name] = dict(etage1=r(durchhang(t,t.q0,0)[0]), oben=r(durchhang(t,t.q0,N-1)[0]), x10=r(schub(t,(10,0,0))[1][0]), rest=float(t.rest))
    for k, v in alt.items(): setattr(T, k, v)
    for name, c in (('e_minus20',0.8), ('e_plus20',1.2)): t = turm(ET, c); out[name] = dict(etage1=r(durchhang(t,t.q0,0)[0]), oben=r(durchhang(t,t.q0,N-1)[0]), x10=r(schub(t,(10,0,0))[1][0]), rest=float(t.rest))
    t = turm(ET, spiel=0.0); out['ohne_spiel'] = dict(etage1=r(durchhang(t,t.q0,0)[0]), oben=r(durchhang(t,t.q0,N-1)[0]), x10=r(schub(t,(10,0,0))[1][0]), rest=float(t.rest))
    return out
if __name__ == '__main__':
    teil = sys.argv[3]; t = time.time(); erg = globals()[teil](); Path(sys.argv[2]).write_text(json.dumps(erg, ensure_ascii=False, indent=1)); print(teil, f'{time.time()-t:.0f} s')
