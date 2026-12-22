"""Rechte Hand als Hülle: X = radial (Daumenseite), Y = distal (zu den Fingerspitzen), Z = palmar. Einheit cm."""
import numpy as np
from scipy_free import gauss1, hull_radius
D2R = np.pi/180
def nrm(a): return a/np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)

MCP = dict(zeige=(2.9, 9.2, .05), mittel=(.75, 9.55, -.25), ring=(-1.4, 9.05, -.15), klein=(-3.3, 8.0, .25))
LEN = dict(zeige=(4.7, 2.75, 2.35), mittel=(5.2, 3.2, 2.5), ring=(4.8, 3.0, 2.45), klein=(3.8, 2.2, 2.2))
RAD = dict(zeige=(1.08, .98, .86, .76), mittel=(1.1, 1.0, .88, .78), ring=(1.04, .94, .83, .73), klein=(.92, .82, .72, .64))
#            MCP, PIP, DIP Beugung, Spreizung (+ = ulnar)
POSE = dict(zeige=(46, 40, 26, -8), mittel=(27, 36, 18, -1), ring=(8, 26, 14, 6), klein=(-8, 18, 12, 17))
THUMB = dict(p=((1.9, 1.3, 1.0), (4.5, 4.0, 4.0), (5.1, 5.3, 7.1), (4.0, 6.4, 9.7)), r=(1.55, 1.28, 1.12, .95))

class Finger:
    """Achse als glatte Kurve, Hülle S(tau, th): tau = Meridianbogenlänge ab Grundgelenk, th = Winkel (0 = dorsal)."""
    def __init__(s, P, rad, dorsal, bend=.55, base=2.6, wide=1.06, sag=.05, pre=None):
        P = np.asarray(P, float); seg = np.linalg.norm(np.diff(P, axis=0), axis=1); s.L = seg.sum(); s.k = np.concatenate([[0], np.cumsum(seg)])
        h = .02; x = np.arange(-base, s.L+h/2, h); d = nrm(np.diff(P, axis=0)); T = d[np.clip(np.searchsorted(s.k, x, 'right')-1, 0, len(d)-1)]
        if pre is not None: T = np.where(x[:, None] < 0, nrm(np.array(pre, float)), T)
        T = nrm(gauss1(T, bend/h)); C = np.vstack([[0, 0, 0], np.cumsum((T[1:]+T[:-1])/2*h, axis=0)]); i0 = np.argmin(abs(x)); C += P[0]-C[i0]
        N = np.zeros_like(T); n = np.asarray(dorsal, float)
        for i in range(len(T)): n = n-T[i]*(n@T[i]); n /= np.linalg.norm(n); N[i] = n
        s.x, s.C, s.T, s.N, s.B = x, C, T, N, np.cross(T, N); s.wide = wide; s.sag = sag
        # Profil: Radius entlang der Achse, Kuppe als Halbellipse
        s.rk = np.interp(x, [-base, *s.k], [rad[0]*.98, *rad]); s.rk = gauss1(s.rk[:, None], .7/h)[:, 0]
        for j, a in ((1, .055), (2, .035)):
            if j < len(s.k)-1: s.rk *= 1+a*np.exp(-((x-s.k[j])/.55)**2)
        tip = rad[-1]*1.12; q = np.clip((x-(s.L-tip))/tip, 0, 1); s.rk *= np.sqrt(np.maximum(1-q**2.2, 0))
        s.tau = np.concatenate([[0], np.cumsum(np.hypot(np.diff(x), np.diff(s.rk)))]); s.tau -= np.interp(0, x, s.tau); s.tmax = s.tau[-1]
    def frame(s, tau):
        x = np.interp(tau, s.tau, s.x); f = lambda a: np.stack([np.interp(x, s.x, a[:, i]) for i in range(3)], -1)
        return x, f(s.C), f(s.T), f(s.N), f(s.B), np.interp(x, s.x, s.rk)
    def S(s, tau, th, off=0.0):
        x, C, T, N, B, r = s.frame(tau); c, si = np.cos(th), np.sin(th)
        pad = 0
        for a, b in zip(s.k[:-1], s.k[1:]):             # weiche Polster auf der Beugeseite zwischen den Gelenken
            m = (a+b)/2; pad = pad+np.exp(-((x-m)/((b-a)*.36))**2)
        g = 1+s.sag*pad*np.clip(-c, 0, 1)**2-.05*np.clip(c, 0, 1)**2
        R = (r*g+off*np.minimum(1, r/.3))
        return C+(R*c)[..., None]*N+(R*si*s.wide)[..., None]*B
    def at(s, x): return np.array([np.interp(x, s.x, s.C[:, i]) for i in range(3)])

def finger(n, pose=None):
    f1, f2, f3, a = (pose or POSE)[n]; P = [np.array(MCP[n], float)]; ab = -a*D2R; f = 0
    for L, df in zip(LEN[n], (f1, f2, f3)):
        f += df*D2R; P.append(P[-1]+L*(np.cos(f)*np.array([np.sin(ab), np.cos(ab), 0])+np.sin(f)*np.array([0, 0, 1])))
    return Finger(P, RAD[n], (0, 0, -1), pre=np.array(MCP[n])*(.62, 1, 1))
def thumb(p=None):
    P = np.array(THUMB['p'] if p is None else p, float); return Finger(P, THUMB['r'], (1, -.2, -.2), bend=.6, base=.3, wide=1.08, sag=.05)

# ---- Handteller und Unterarm: gerundete Kegel, weich vereinigt
def cone(p, a, b, ra, rb):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b-a; t = np.clip(((p-a)@d)/(d@d), 0, 1); return np.linalg.norm(p-a-t[..., None]*d, axis=-1)-(ra+(rb-ra)*t)
def smin(a, b, k): h = np.clip(.5+.5*(b-a)/k, 0, 1); return b+(a-b)*h-k*h*(1-h)
class Palm:
    def __init__(s, th, arm=(0.4, -1, -.12), y0=-14, y1=9.6):
        s.arm = nrm(np.array(arm, float)); M = MCP
        def sdf(p, withthumb):
            q = p; d = cone(q, (1.3, .2, 0), s.arm*16+(1.1, 0, 0), 1.85, 2.6); d = smin(d, cone(q, (-1.3, .2, 0), s.arm*16+(-1.1, 0, 0), 1.8, 2.5), 1.0)
            d = smin(d, cone(q, (0, .5, .2), s.arm*16+(0, 0, .3), 1.95, 3.0), 1.0)
            for n, x0, r0, r1 in (('zeige', 1.35, 1.6, 1.28), ('mittel', .4, 1.65, 1.3), ('ring', -.5, 1.6, 1.24), ('klein', -1.4, 1.55, 1.1)):
                m = np.array(M[n]); d = smin(d, cone(q, (x0, 1.2, .1), m+(0, 0, .05), r0, r1), .8)
            d = smin(d, cone(q, (-1.7, 1.2, .8), (-2.9, 6.6, .75), 1.35, 1.2), .9)
            d2 = cone(q, (1.7, 1.0, .9), th.at(th.k[1]*.95), 1.75, 1.42)
            return np.where(withthumb > 0, smin(d, d2+(1-withthumb)*4, 1.3), d)
        s.sdf = sdf
        # Achse und Schnittebenen
        s.t = np.linspace(y0, y1, 240); A = np.where(s.t[:, None] < 0, -s.arm*s.t[:, None], np.array([0, 1, 0])*s.t[:, None]+0)
        A = gauss1(A, 14); s.A = A+np.array([0, 0, .3]); s.T = nrm(np.gradient(A, axis=0))
        w = np.clip(s.t/9, 0, 1); w = w*w*(3-2*w); nk = nrm(np.array([-.17, 1, .10])); s.T = nrm(s.T*(1-w[:, None])+nk*w[:, None])
        X = np.array([1., 0, 0]); s.X = nrm(X-s.T*(s.T@X)[:, None]); s.Z = np.cross(s.X, s.T)
        s.th = np.linspace(0, 2*np.pi, 181); c, si = np.cos(s.th), np.sin(s.th)
        dirs = s.X[:, None]*c[None, :, None]+s.Z[:, None]*si[None, :, None]          # th=0 radial, 90 = palmar
        wt = np.clip((5.6-s.t)/1.2, 0, 1); wt = wt*wt*(3-2*wt); R = np.zeros((len(s.t), len(s.th)))
        rr = np.linspace(11, .2, 260); prev = np.full(R.shape, 1e3); done = np.zeros(R.shape, bool); wtg = np.repeat(wt[:, None], len(s.th), 1)
        for r in rr:
            d = sdf(s.A[:, None]+dirs*r, wtg); hit = (d < 0) & ~done; fr = d/(d-prev+1e-9); R = np.where(hit, r+fr*(rr[0]-rr[1]), R); done |= hit; prev = d
        R = np.stack([hull_radius(R[i, :-1], s.th[:-1]) for i in range(len(s.t))]); R = np.hstack([R, R[:, :1]])
        R = gauss1(R, 5); R = gauss1(np.hstack([R[:, :-1]]*3).T, 2.0).T[:, 180:361]; s.R = R
    def S(s, t, th, off=0.0):
        th = np.mod(th, 2*np.pi); i = np.clip((t-s.t[0])/(s.t[1]-s.t[0]), 0, len(s.t)-1.001); j = th/(s.th[1]); a, b = i.astype(int), np.clip(j.astype(int), 0, 179); u, v = i-a, j-b
        R = (1-u)*((1-v)*s.R[a, b]+v*s.R[a, b+1])+u*((1-v)*s.R[a+1, b]+v*s.R[a+1, b+1])+off
        f = lambda M: (1-u)[..., None]*M[a]+u[..., None]*M[a+1]
        return f(s.A)+(R*np.cos(th))[..., None]*f(s.X)+(R*np.sin(th))[..., None]*f(s.Z)
