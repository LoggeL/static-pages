"""Statik des Laptop-Turms. Jede Halbschale wird als 3D-FEM-Modell auf ihre Anschlussstellen reduziert (Pfosten oben/unten, Fingerflanken im
Mittelstoss) und dann zum ganzen Turm zusammengesetzt. Steckungen, Finger, Riegel und Gummifuesse sind echte Kontakte: Druck ja, Zug nein,
mit Spiel und Reibung. Einheiten mm, N. Nichts davon ist gemessen."""
import os, sys, json, math, time, numpy as np, scipy.sparse as sp
from pathlib import Path
HIER = Path(__file__).parent; MODELL = Path(os.environ.get('TURM_MODELL', HIER.parent/'model'))
sys.path[:0] = [str(HIER), str(MODELL)]
import fem, turm as R
G = 9.81
ECKEN = ('v','h')                                   # vorn, hinten (in Achsen der Halbschale)
# ---------------------------------------------------------------- Steifigkeit der Kontakte und Reibung (SCHAETZUNG)
K_RING, K_FINGER, K_STOSS, K_HAKEN = 10000.0, 1500.0, 5000.0, 300.0
K_ZAPFEN = (2000.0, 400.0)                          # unten / oben am Zapfen, je Seite
K_RIEGEL, RIEGEL_LUFT = 500.0, 0.3
MU, MU_TISCH, K_TANG = 0.25, 0.6, 5000.0
GUMMI_N, GUMMI_T, GUMMI_R = 300.0, 40.0, 3.5        # je Gummifuss 10 x 3 mm, rund 65 Shore A
FBIN = 5
def last_geraete(manifest):
    """Schwerpunkt und Grundflaeche je Geraet"""
    out = {}
    for g in manifest['geraete']:
        kg = R.GERAETE[g['id']]['kg_max']; (x,y,_), (a,b,h) = g['position'], g['groesse']
        out[g['id']] = dict(kg=kg, x=(x,x+a), y=(y,y+b), sx=x+a/2, sy=y+b/2, h=h)
    return out
class Halbschale:
    """Reduziertes Modell: q = Verschiebungen der Anschluesse, Kc q = p + r_last"""
    def __init__(s, step, stl, H, geraete, netz=4.0, fuellung=fem.KERN, wand=fem.WAND, stoffwerte=(fem.E_XY, fem.E_Z), fein=None):
        n = s.netz = fem.Netz(step, netz, fein=fein); s.H = H; s.C = fem.stoff(*stoffwerte); P = n.punkte()
        w = np.ones(P.shape[:2]) if fuellung >= 1 else fem.kernanteil(stl, P, wand=wand, kern=fuellung)
        s.w = w; K = n.steif(s.C, w); fx, fy, fz = n.fm.T; nx, ny, nz = n.fn.T; B, s.namen = [], []
        def mittel(ix):                              # Gewichte der Knoten fuer Flaechenmittel (quadratisches Dreieck: nur Kantenmitten)
            g = np.zeros(n.n); [np.add.at(g, n.f[ix][:,k], n.fa[ix]/3) for k in (3,4,5)]; return g
        def ref(name, ix, p):
            g = mittel(ix); k = np.where(g > 0)[0]; g = g[k]; W = g.sum(); c = (g[:,None]*n.x[k]).sum(0)/W; r = n.x[k]-c
            J = (g[:,None,None]*((r**2).sum(1)[:,None,None]*np.eye(3)-r[:,:,None]*r[:,None,:])).sum(0); Ji = np.linalg.inv(J)
            kreuz = np.array([[[0,-a[2],a[1]],[a[2],0,-a[0]],[-a[1],a[0],0]] for a in r])       # r x u
            rot = np.einsum('ij,k,kjl->ikl', Ji, g, kreuz); t = np.einsum('k,ij->ikj', g/W, np.eye(3)); d = np.array(p)-c
            t += np.stack([rot[1]*d[2]-rot[2]*d[1], rot[2]*d[0]-rot[0]*d[2], rot[0]*d[1]-rot[1]*d[0]])
            for i, M in enumerate((t, rot)):
                for a in range(3): b = np.zeros(3*n.n); b[(3*k[:,None]+np.arange(3)).ravel()] = M[a].ravel(); B.append(b); s.namen.append(name+('t','r')[i]+'xyz'[a])
        s.ref = {}
        for o, z, sg_ in (('u',0.0,-1),('o',H,1)):
            for e, yc in zip(ECKEN, R.POST_M):
                ix = np.where((np.abs(fz-z) < 1e-4) & (nz*sg_ > .99) & (fx < R.POST_X) & (np.abs(fy-yc) < R.POST_Y/2))[0]
                s.ref[e+o] = np.array([R.POST_X/2, yc, z]); ref(e+o, ix, s.ref[e+o])
                if o == 'u': s.ring = n.fa[ix].sum()
        s.flank = {}; xa, xe = R.XM+1, R.XM+R.FINGER_L; kante = np.linspace(xa, xe, FBIN+1); zm = R.BODEN/2
        for art, ys, luft in (('f',R.EIGENE,0.0),('n',R.FREMDE,R.GLEIT)):
            for i, y0 in enumerate(ys):
                for sy in (1,-1):
                    for o in (1,-1):
                        m = 1 if art == 'f' else -1
                        ok = (np.abs(ny-m*sy*math.sqrt(.5)) < .02) & (np.abs(nz-m*o*math.sqrt(.5)) < .02) & ((fy-y0)*sy > R.FINGER_B-0.01) & ((fy-y0)*sy < R.FINGER_B+R.FEDER+luft+.01) & (fz > .7) & (fz < R.BODEN-.7)
                        X = fx if art == 'f' else R.BREITE-fx
                        for b in range(FBIN):
                            ix = np.where(ok & (X > kante[b]) & (X < kante[b+1]))[0]
                            if len(ix) == 0 or n.fa[ix].sum() < 3: continue
                            g = mittel(ix); W = g.sum(); v = np.zeros(3*n.n); v[1::3] = g*m*sy*math.sqrt(.5)/W; v[2::3] = g*m*o*math.sqrt(.5)/W
                            s.flank[(art,i,sy,o,b)] = len(B); B.append(v); s.namen.append(f'{art}{i}{sy:+d}{o:+d}{b}')
        g = mittel(np.where((np.abs(fx-R.XI) < 1e-3) & (nx > .99))[0]); v = np.zeros(3*n.n); v[0::3] = g/g.sum(); s.ix = len(B); B.append(v); s.namen.append('innen')
        # Lasten: Flaechendruck auf der Bodenoberseite, in Y linear veraendert, damit der Schwerpunkt stimmt
        s.top = np.where((np.abs(fz-R.BODEN) < 1e-4) & (nz > .99))[0]; s.lasten = {}; F = []
        def in_(g, dreh): X, Y = (R.BREITE-fx[s.top], 2*R.YM-fy[s.top]) if dreh else (fx[s.top], fy[s.top]); return (X > g['x'][0]) & (X < g['x'][1]) & (Y > g['y'][0]) & (Y < g['y'][1]), X, Y
        RAND_B = 25.0                                  # steifes Geraet: traegt nur auf zwei Streifen an seinen Raendern
        for gid, g in list(geraete.items())+[(k+'_steif', dict(v, nur_rand=True)) for k, v in geraete.items()]:
            q = [in_(g, d) for d in (0,1)]
            if g.get('nur_rand'): q = [(m & ((xx < g['x'][0]+RAND_B) | (xx > g['x'][1]-RAND_B)), xx, yy) for m, xx, yy in q]
            A = np.concatenate([n.fa[s.top]*m for m,_,_ in q]); Y = np.concatenate([y for _,_,y in q]); ym = (A*Y).sum()/A.sum(); I = (A*(Y-ym)**2).sum()
            d = (Y-ym)*(g['sy']-ym)/I+1/A.sum(); d = np.maximum(d, 0); d /= (A*d).sum(); g['druck_min'] = float(d.min())
            for dreh in (0,1):
                a = (A*d)[dreh*len(s.top):(dreh+1)*len(s.top)]; f = np.zeros(n.n); [np.add.at(f, n.f[s.top][:,k], a/3) for k in (3,4,5)]
                v = np.zeros(3*n.n); v[2::3] = -f; s.lasten[(gid,dreh)] = (len(F), float(a.sum())); F.append(v)
        B, F = np.array(B).T, np.array(F).T; nb = B.shape[1]
        s.D = np.full(nb, 200.0); s.D[[i for i, x in enumerate(s.namen) if x[2:3] == 'r' and i < 24]] = 2e4
        # K + B D B' waere dicht: stattdessen weiche Bettung an wenigen Knoten und Woodbury-Korrektur ueber q
        fest = np.argsort(((n.x[:,:2]-[5.5,43])**2).sum(1)+n.x[:,2]**2)[:1]; ecken = [int(np.argmin(((n.x-np.array(p))**2).sum(1))) for p in ((0,32,0),(0,264,0),(149.9,148,0))]
        bett = np.zeros(3*n.n); 
        for k in ecken: bett[3*k:3*k+3] = 50.0
        s.bettdof = np.where(bett)[0]; E = np.zeros((3*n.n, len(s.bettdof))); E[s.bettdof, np.arange(len(s.bettdof))] = 1
        ch = fem.Cholesky(K+sp.diags(bett)); X = ch(np.hstack([B, E, F])); _ = ch
        BE = np.hstack([B, E]); U = X[:,:BE.shape[1]]; Uf = X[:,BE.shape[1]:]; FF = BE.T@U; qf = BE.T@Uf
        # Bettung wieder herausrechnen: Bettknoten tragen keine aeussere Kraft
        Fi = np.linalg.inv((FF+FF.T)/2); Kall = Fi.copy(); Kall[np.arange(nb,len(Fi)), np.arange(nb,len(Fi))] -= 50.0; r = Fi@qf
        a, b = slice(0,nb), slice(nb,None); Kbb = np.linalg.inv(Kall[b,b]); s.T = -Kbb@Kall[b,a]; s.tf = Kbb@r[b]
        s.Kc = Kall[a,a]+Kall[a,b]@s.T; s.Kc = (s.Kc+s.Kc.T)/2; s.r = r[a]-Kall[a,b]@s.tf
        s.U, s.Uf, s.Kall, s.rall, s.nb = U, Uf, Kall, r, nb
    c = 1.0
    def gealtert(s, c):
        """Kopie mit c-facher Steifigkeit (Kriechen unter Dauerlast)"""
        import copy; k = copy.copy(s); k.c = c; k.Kc = s.Kc*c; return k
    def feld(s, q, last=None):
        """Verschiebungsfeld der ganzen Halbschale aus den Anschlusswerten"""
        last = last/s.c if last is not None else None
        qa = np.r_[q, s.T@q+(s.tf@last if last is not None else 0)]; Fi = s.Kall.copy(); i = np.arange(s.nb, len(qa)); Fi[i,i] += 50.0
        p = Fi@qa-(s.rall@last if last is not None else 0); return s.U@p+(s.Uf@last if last is not None else 0)
class Turm:
    """etagen: Liste (Modulart, Geraet oder None). module: {art: Halbschale}"""
    def __init__(s, module, etagen, geraete, massen, mu=MU, spiel=1.0):
        s.M, s.et, s.g, s.mu, s.sp = module, etagen, geraete, mu, spiel; s.off = []; k = 24                       # 4 Fuesse mit je 6 Werten zuerst
        for art, _ in etagen:
            for d in (0,1): s.off.append(k); k += module[art].nb
        s.n = k; s.K0 = np.zeros((k,k)); s.f0 = np.zeros(k); s.z = [R.FUSS_H]
        for i, (art, gid) in enumerate(etagen):
            h = module[art]; s.z.append(s.z[-1]+h.H)
            for d in (0,1):
                o = s.off[2*i+d]; sl = slice(o, o+h.nb); s.K0[sl,sl] += h.Kc
                if gid: j, _ = h.lasten[(gid,d)]; s.f0[sl] += h.r[:,j]*geraete[gid]['kg']*G
                for e in range(2): s.f0[o+6*e+2] -= massen[art]*G/2                                               # Eigengewicht in die Pfosten
        s.vor = np.array([1.,1.,1.]); s.kont = []; s._kontakte(); s.q = np.zeros(k)
    def _punkt(s, basis, ref, p):
        """Zeilen, die aus (t, r) am Bezugspunkt die Verschiebung im Punkt p machen"""
        d = np.array(p)-ref; Z = np.zeros((3, s.n)); Z[:,basis:basis+3] = np.eye(3); Z[:,basis+3:basis+6] = [[0,d[2],-d[1]],[-d[2],0,d[0]],[d[1],-d[0],0]]; return Z
    def _kontakte(s):
        s.nK, s.tK = [], []                          # Normalkontakte (Zeile, Spalt, k), Reibung (2 Zeilen, k, zugehoeriger Normalkontakt, mu)
        def druck(zeile, luft, k, art, reib=None):
            s.nK.append((zeile, luft, k, art)); 
            if reib: s.tK.append((reib[0], reib[1], len(s.nK)-1, reib[2]))
        a, b = R.POST_X/2-0.5, R.POST_Y/2-0.7; ring = [(x,y) for x in (-a,0,a) for y in (-b,0,b) if (x,y) != (0,0)]
        for d in (0,1):
            for e in range(2):
                yc = R.POST_M[e]; f = 6*(2*d+e); s_ = -1 if e == 0 else 1; rf = np.array([R.POST_X/2, yc, 0.0])
                for yg in (yc, yc+s_*(R.POST_M[0]-R.FUSS_GUMMI[0])):                                               # Gummifuesse auf dem Tisch
                    for dx, dy in ((1,0),(-1,0),(0,1),(0,-1)):
                        Z = s._punkt(f, rf, (R.POST_X/2+dx*GUMMI_R, yg+dy*GUMMI_R, -R.FUSS_H)); druck(-Z[2], 0.0, GUMMI_N/4, 'gummi', (Z[:2], GUMMI_T/4, MU_TISCH))
                for i, (art, _) in enumerate(s.et):
                    h = s.M[art]; oben = s.off[2*i+d]+6*e; ro = np.array([R.POST_X/2, yc, 0.0])
                    unten = f if i == 0 else s.off[2*(i-1)+d]+12+6*e
                    for x, y in ring:
                        p = ro+(x,y,0); Z = s._punkt(oben, ro, p)-s._punkt(unten, ro, p); druck(-Z[2], 0.0, K_RING/len(ring), f'ring{i}', (Z[:2], K_TANG/len(ring), s.mu))
                    for hz, kz in zip((1.5, 9.0), K_ZAPFEN):
                        for y in (-8.4, 8.4):
                            p = ro+(0,y,hz); Z = s._punkt(oben, ro, p)-s._punkt(unten, ro, p)
                            for v in (1,-1): druck(v*Z[0], (R.PASS-R.RIPPCHEN)*s.sp, kz/2, f'zapfen{i}')
                        p = ro+(0,0,hz); Z = s._punkt(oben, ro, p)-s._punkt(unten, ro, p)
                        for v in (1,-1): druck(v*Z[1], R.PASS*s.sp, kz*3, f'zapfen{i}')
                    Z = s._punkt(oben, ro, ro)-s._punkt(unten, ro, ro); druck(Z[2], RIEGEL_LUFT, K_RIEGEL, f'riegel{i}')
        for i, (art, _) in enumerate(s.et):
            h = s.M[art]; A = [s.off[2*i], s.off[2*i+1]]
            for d in (0,1):
                for (t, j, sy, o, b), k in h.flank.items():
                    if t != 'f' or ('n',2-j,-sy,o,b) not in h.flank: continue
                    Z = np.zeros(s.n); Z[A[d]+k] = 1; Z[A[1-d]+h.flank[('n',2-j,-sy,o,b)]] = 1; druck(Z, R.GLEIT*math.sqrt(.5)*s.sp, K_FINGER, f'finger{i}')
            Z = np.zeros(s.n); Z[A[0]+h.ix] = Z[A[1]+h.ix] = 1; druck(Z, 2*R.SPALT, K_STOSS, f'stoss{i}'); druck(-Z, 0.25, K_HAKEN, f'haken{i}')
        s.Zn = np.array([k[0] for k in s.nK]); s.gn = np.array([k[1] for k in s.nK]); s.kn = np.array([k[2] for k in s.nK]); s.art = [k[3] for k in s.nK]
        s.Zt = np.array([t[0] for t in s.tK]); s.kt = np.array([t[1] for t in s.tK]); s.it = np.array([t[2] for t in s.tK]); s.mt = np.array([t[3] for t in s.tK])
    def kg(s, N):
        """Geometrische Steifigkeit (Theorie 2. Ordnung): N = Druckkraft je Pfosten"""
        i, j, v = [], [], []
        for m, (art, _) in enumerate(s.et):
            for d in (0,1):
                for e in range(2):
                    o = s.off[2*m+d]; w = N[m,d,e]/s.M[art].H
                    for a in (0,1): u, t = o+6*e+a, o+12+6*e+a; i += [u,t,u,t]; j += [u,t,t,u]; v += [-w,-w,w,w]
        return sp.csr_matrix((v,(i,j)), shape=(s.n,s.n))
    def _bloecke(s):
        g = [0]+[s.off[2*i] for i in range(1, len(s.et))]+[s.n]; return [slice(a,b) for a, b in zip(g, g[1:])]
    def gleichung(s, K, r):
        """Block-Tridiagonal: jede Etage haengt nur an ihren Nachbarn"""
        K = K.tocsr(); B = s._bloecke(); D, U, y = [], [], []
        for i, b in enumerate(B):
            A = K[b,b].toarray(); z = r[b].copy()
            if i: X = np.linalg.solve(D[-1], np.c_[U[-1], y[-1]]); A -= U[-1].T@X[:,:-1]; z -= U[-1].T@X[:,-1]
            D.append(A); y.append(z); U.append(K[b,B[i+1]].toarray() if i+1 < len(B) else None)
        x = [None]*len(B)
        for i in reversed(range(len(B))): x[i] = np.linalg.solve(D[i], y[i]-(U[i]@x[i+1] if U[i] is not None else 0))
        return np.concatenate(x)
    def loese(s, f, q=None, zweite=True, maxit=400, tol=5e-5):
        """Kontaktzustand iterieren, bis sich kein Spalt mehr als tol (mm) aendert"""
        if not hasattr(s, 'Zs'): s.Zs = sp.csr_matrix(s.Zn); s.Ts = sp.csr_matrix(s.Zt.reshape(-1, s.n)); s.Ks = sp.csr_matrix(s.K0)+1e-3*sp.eye(s.n, format='csr')
        q = s.q.copy() if q is None else q.copy()
        for it in range(maxit):
            w = s.Zs@q-s.gn; N = np.where(w > 0, s.kn*w, 0); kn = np.where(w > 0, s.kn, 0)
            tb = np.linalg.norm((s.Ts@q).reshape(-1,2), axis=1); gr = s.mt*N[s.it]; ks = np.repeat(np.where(s.kt*tb <= gr, s.kt, gr/np.maximum(tb,1e-12)), 2)
            K = s.Ks+s.Zs.T@sp.diags(kn)@s.Zs+s.Ts.T@sp.diags(ks)@s.Ts; r = f+s.Zs.T@(kn*s.gn)
            if zweite and it > 2: K = K+s.kg(s.pfosten(N))
            neu = s.gleichung(K, r); d = np.abs(s.Zs@(neu-q)).max(); q = q+(1.0 if it < 12 else 0.6 if it < 60 else 0.3)*(neu-q)
            if d < tol and it > 3: break
        w = s.Zs@q-s.gn; s.N = np.where(w > 0, s.kn*w, 0); s.it_, s.rest, s.K = it, d, K; return q
    def pfosten(s, N):
        """Druckkraft in der Steckung unter jedem Pfosten: [Etage, Halbschale, Ecke]"""
        if not hasattr(s, '_ringix'):
            s._ringix = {}; z = {}
            for j, a in enumerate(s.art):
                if a.startswith('ring'): i = int(a[4:]); z.setdefault(i, []).append(j)
            for i, v in z.items(): s._ringix[i] = np.array(v).reshape(2,2,8)
        return np.array([N[s._ringix[i]].sum(-1) for i in range(len(s.et))])
    def kopf(s, F):
        """Kraft (Fx, Fy, Fz) an der Oberkante, auf die vier obersten Pfosten verteilt"""
        f = np.zeros(s.n); i = len(s.et)-1
        for d in (0,1):
            v = np.array(F, float)*(1 if d == 0 else [-1,-1,1])
            for e in range(2): o = s.off[2*i+d]+12+6*e; f[o:o+3] += v/4
        return f
    def ort(s, q, i, oben=True):
        """Mittlere Verschiebung (global) der vier Pfosten von Etage i"""
        out = []
        for d in (0,1):
            for e in range(2): o = s.off[2*i+d]+(12 if oben else 0)+6*e; out.append(q[o:o+3]*(1 if d == 0 else [-1,-1,1]))
        return np.mean(out,0)
def oertlich(tu, q, i, d):
    """Verschiebungsfeld (Achsen der Halbschale) und Knotenspannungen von Etage i, Haelfte d"""
    art, gid = tu.et[i]; h = tu.M[art]; last = None
    if gid: j, _ = h.lasten[(gid,d)]; last = np.zeros(h.r.shape[1]); last[j] = tu.g[gid]['kg']*G
    return h.feld(q[tu.off[2*i+d]:tu.off[2*i+d]+h.nb], last)
def knotenspannung(h, u):
    n = h.netz; S = np.zeros((n.n,6)); V = np.zeros(n.n); d = (3*n.e[:,:,None]+np.arange(3)).reshape(len(n.e),30); ue = u[d]
    for k in range(4):
        L = [0.]*4; L[k] = 1.; sg = np.einsum('ij,ejk,ek->ei', h.C*h.c, n.B(L), ue, optimize=True); np.add.at(S, n.e[:,k], sg*n.V[:,None]); np.add.at(V, n.e[:,k], n.V)
    ok = V > 0; S[ok] /= V[ok,None]; return S, ok
def baue(modell=MODELL, netz=4.0, nur=None, **k):
    man = json.loads((Path(modell)/'manifest.json').read_text()); ger = last_geraete(man); out = {}
    for art in ('hoch','flach'):
        if nur and art not in nur: continue
        t = time.time(); gg = {g['id']: ger[g['id']] for g in man['geraete'] if man['turm']['etagen'][g['etage']-1]['modul'] == art}
        out[art] = Halbschale(Path(modell)/f'step/halbschale_{art}.step', Path(modell)/f'szene/halbschale_{art}.stl', R.MODULHOEHE[art], gg, netz=netz, **k)
        print(f"{art}: {out[art].netz.n} Knoten, {out[art].nb} Anschlusswerte, {time.time()-t:.0f} s", file=sys.stderr, flush=True)
    return out, man, ger
