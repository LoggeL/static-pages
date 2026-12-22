"""Band auf Hüllen wickeln. Alles in Handkoordinaten, Rückgabe: Kanten unten/oben [n,3]."""
import numpy as np, hand as H
TAU = 2*np.pi
def sm(x): x = np.clip(x, 0, 1); return x*x*(3-2*x)
def wind_finger(f, t0, w, pitch, phase=0.0, per=110, shingle=.045, stop=.30, wfun=None):
    """Schraube zur Fingerspitze, Oberkante schließt die Kuppe. phase = Startwinkel."""
    ds = 1/per; tl = [t0]; 
    while tl[-1] < f.tmax-stop: 
        p = pitch(tl[-1]) if callable(pitch) else pitch; p *= .62+.38*sm((f.tmax-tl[-1])/2.0); tl.append(tl[-1]+p*ds)
    tl = np.array(tl); th = phase+np.arange(len(tl))*TAU*ds; ww = np.full(len(tl), w) if wfun is None else w*wfun(tl)
    tu = np.minimum(tl+ww, f.tmax-.03); x, C, T, N, B, r = f.frame((tl+tu)/2); al = np.arctan2(np.gradient(tl), np.maximum(r, .3)*np.gradient(th))
    d = (tu-tl)/2*np.tan(al)*.9/np.maximum(r, .55)
    return f.S(tl, th+d, shingle), f.S(tu, th-d, -shingle*.6)
def wind_palm(P, t0, t1, w, pitch, th0, per=200, off=0.0, shingle=.04, wfun=None):
    n = int(abs(t1-t0)/pitch*per); t = np.linspace(t0, t1, n); th = th0-np.arange(n)*TAU/per; ww = np.full(n, w) if wfun is None else w*wfun(t)
    Rm = np.linalg.norm(P.S(t, th)-P.S(t, th+np.pi), axis=-1)/2; al = pitch/(TAU*np.maximum(Rm, 1.5)); d = ww/2*al/np.maximum(Rm, 1.5)
    if callable(off): off = off(t)
    return P.S(t-ww/2, th-d, off+shingle), P.S(t+ww/2, th+d, off-shingle)
def mid(e): lo, up = e; d = up-lo; w = np.linalg.norm(d, axis=1); return (lo+up)/2, d/np.maximum(w, 1e-6)[:, None], w
def catmull(P, n=60):
    P = np.asarray(P, float); P = np.vstack([2*P[0]-P[1], P, 2*P[-1]-P[-2]]); k = np.concatenate([[0], np.cumsum(np.maximum(np.linalg.norm(np.diff(P[:, :3], axis=0), axis=1), 1e-9)**.5)]); out = []
    for i in range(1, len(P)-2):
        t = np.linspace(k[i], k[i+1], n, endpoint=False)[:, None]; L = lambda a, b, ta, tb: (tb-t)/(tb-ta)*a+(t-ta)/(tb-ta)*b
        A1, A2, A3 = L(P[i-1], P[i], k[i-1], k[i]), L(P[i], P[i+1], k[i], k[i+1]), L(P[i+1], P[i+2], k[i+1], k[i+2])
        B1, B2 = L(A1, A2, k[i-1], k[i+1]), L(A2, A3, k[i], k[i+2]); out.append(L(B1, B2, k[i], k[i+1]))
    return np.vstack(out+[P[-2][None]])
def resample(M, step):
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(M[:, :3], axis=0), axis=1))]); n = max(int(s[-1]/step), 2); t = np.linspace(0, s[-1], n); return np.stack([np.interp(t, s, M[:, i]) for i in range(M.shape[1])], 1)
