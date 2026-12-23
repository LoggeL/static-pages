"""Spannung an der hoechstbelasteten Etage 1 mit feinem Netz an den Ecken zwischen Pfosten und Boden.
An der scharfen Kerbe waechst der Knotenwert mit jeder Netzverfeinerung, deshalb zaehlt das Mittel in einer Kugel mit 1 mm Radius.
Aufruf: python spannung.py <modellordner> <ausgabe.json> [Netzgroesse an der Kerbe]"""
import os, sys, json, numpy as np; from pathlib import Path; os.environ['TURM_KLEIN'] = '1'
ziel, aus = sys.argv[1], sys.argv[2]; d0 = float(sys.argv[3]) if len(sys.argv) > 3 else 0.8; sys.argv = ['x', ziel, 'x', 'x']
import rechnen as A, turmstatik as T, turm as R, fem
ecken = [(R.POST_X, y+s*R.POST_Y/2, z) for y in R.POST_M for s in (1,-1) for z in (0.0, R.BODEN/2, R.BODEN)]
m, _, _ = T.baue(ziel, nur=['hoch'], fein=(ecken, d0)); A.mod['hoch'] = m['hoch']; h = m['hoch']; n = h.netz
P = n.punkte(); V = np.array([g for _, g in fem.REGEL])[None,:]*n.V[:,None]; GP = [(np.array(L)) for L, _ in fem.REGEL]
def groesste(tu, q, radius=1.0):
    out = {}
    for d in (0,1):
        u = T.oertlich(tu, q, 0, d); S, ok = T.knotenspannung(h, u); dof = (3*n.e[:,:,None]+np.arange(3)).reshape(len(n.e),30); tri = n.x[n.e[:,:4]].mean(1)
        hs = lambda S: dict(xy=(S[...,0]+S[...,1])/2+np.sqrt(((S[...,0]-S[...,1])/2)**2+S[...,3]**2), z=S[...,2]); W = hs(S)
        for k, f in W.items():
            kand = np.where(ok)[0][np.argsort(-f[ok])[:60]]; best = (0, None)
            for j in kand:
                e = np.where(((tri-n.x[j])**2).sum(1) < (radius+4)**2)[0]; Sg = np.stack([np.einsum('ij,ejk,ek->ei', h.C, B, u[dof[e]]) for B in (teil(n, e, L) for L in GP)], 1)
                w = (((P[e]-n.x[j])**2).sum(-1) < radius**2)*np.abs(V[e])*(h.w[e] > .5); 
                if w.sum() == 0: continue
                mittel = (Sg*w[...,None]).sum((0,1))/w.sum(); v = float(hs(mittel)[k]); best = max(best, (v, [round(float(x),0) for x in n.x[j]]), key=lambda t: t[0])
            if best[0] > out.get(k, (0,))[0]: out[k] = (round(best[0],1), best[1], round(float(f[ok].max()),1))
    return out
def teil(n, e, L):
    class K: pass
    k = K(); k.G = n.G[e]; return fem.Netz.B(k, L)
if __name__ == '__main__':
    t = A.turm(A.ET); f = np.zeros(t.n); f[t.off[2*(A.N-1)+1]+12+6+2] = -150; auf = t.loese(t.f0+f, t.loese(t.f0+f/2))        # 150 N auf eine obere Ecke
    erg = dict(knoten=n.n, kerbnetz=d0, ruhe=groesste(t, t.q0), x30=groesste(t, A.schub(t,(30,0,0))[0]), y30=groesste(t, A.schub(t,(0,30,0))[0]), ecke150=groesste(t, auf))
    Path(aus).write_text(json.dumps(erg, ensure_ascii=False, indent=1)); print(ziel[-12:], json.dumps(erg, ensure_ascii=False))
