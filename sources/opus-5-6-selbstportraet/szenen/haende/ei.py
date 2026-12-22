"""Ei + Kontakt: Abstand der Fingerhüllen zum Ei, und Einpassen von Zeigefinger und Daumen."""
import numpy as np, hand as H, math
from lage import handmatrix
R = handmatrix()[0]; KIPP = 62*math.pi/180         # Eiachse im Bild: Spitze nach links oben
EGG = dict(c=np.array([3.45, 8.95, 9.15]), r=1.8, h=2.4, axis=R.T@np.array([-math.cos(KIPP), -.15, math.sin(KIPP)]), taper=.11)
def egg_frame(e=EGG):
    a = H.nrm(np.array(e['axis'], float)); b = H.nrm(np.cross(a, [0, 1, .2])); return a, b, np.cross(a, b)
def dist(p, e=EGG):
    a, b, c = egg_frame(e); q = p-e['c']; z = q@a/e['h']; k = 1-e['taper']*np.clip(z, -1, 1); x, y = q@b/(e['r']*k), q@c/(e['r']*k)
    n = np.sqrt(x*x+y*y+z*z); return (n-1)*np.linalg.norm(q, axis=-1)/np.maximum(n, 1e-6)
def clearance(f, t0=2.0):
    tt = np.linspace(t0, f.tmax, 80); th = np.linspace(0, 2*np.pi, 48, endpoint=False); a, b = np.meshgrid(tt, th, indexing='ij'); d = dist(f.S(a, b, .03)); i = np.unravel_index(d.argmin(), d.shape)
    return d.min(), tt[i[0]], th[i[1]]/np.pi*180
if __name__ == '__main__':
    from scipy.optimize import minimize; import json; out = {}
    P0 = np.array(H.POSE['zeige'][:3], float)
    def ci(v):
        f = H.finger('zeige', {'zeige': (*v, H.POSE['zeige'][3])}); d, t, th = clearance(f); return 40*d**2+.4*(t-(f.tmax-1.25))**2+3*((th-180)/60)**2+.004*((v-P0)**2).sum()
    r = minimize(ci, P0, method='Nelder-Mead', options=dict(maxiter=160)); out['zeige'] = [*r.x, H.POSE['zeige'][3]]; print('zeige', np.round(r.x, 1), clearance(H.finger('zeige', {'zeige': (*r.x, H.POSE['zeige'][3])})))
    p = np.array(H.THUMB['p'], float); L2, L3 = 3.55, 2.95
    def th(v):
        q = p.copy(); d2 = H.nrm(v[:3]); d3 = H.nrm(v[3:]); q[2] = q[1]+L2*d2; q[3] = q[2]+L3*d3; return q
    v0 = np.concatenate([H.nrm(p[2]-p[1]), H.nrm(p[3]-p[2])])
    def ct(v):
        f = H.thumb(th(v)); d, t, _ = clearance(f, 5); d3 = f.at(f.L)-f.at(f.L-1.5); return 40*d**2+.4*(t-(f.tmax-1.3))**2+4*((v-v0)**2).sum()
    r = minimize(ct, v0, method='Nelder-Mead', options=dict(maxiter=500)); q = th(r.x); out['daumen'] = q.tolist(); json.dump(out, open('griff.json', 'w')); print('daumen', np.round(q, 2).tolist(), clearance(H.thumb(q), 5))
    for n in ('mittel', 'ring', 'klein'): print(n, clearance(H.finger(n)))
