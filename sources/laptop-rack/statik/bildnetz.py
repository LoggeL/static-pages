"""Verformte Oberflaeche des Turms unter Dauerlast fuer das Bild auf der Seite. python bildnetz.py <modellordner> <ausgabe.npz>"""
import sys; ziel, aus = sys.argv[1], sys.argv[2]; sys.argv = ['x', ziel, 'x', 'x']
import rechnen as A, numpy as np, turm as R, turmstatik as T
tu = A.turm(A.ET, 0.5); P, F, W, o = [], [], [], 0
for i in range(A.N):
    for d in (0,1):
        h = tu.M[tu.et[i][0]]; n = h.netz; u = T.oertlich(tu, tu.q0, i, d).reshape(-1,3); q = tu.off[2*i+d]; b = np.mean([tu.q0[q+2], tu.q0[q+8]])
        k, f = np.unique(n.f[:,:3], return_inverse=True); f = f.reshape(-1,3); x, v = n.x[k], u[k]
        um = np.einsum('ij,ij->i', np.cross(x[f[:,1]]-x[f[:,0]], x[f[:,2]]-x[f[:,0]]), n.fn) < 0; f[um] = f[um][:,::-1]
        if d: x = np.c_[R.BREITE-x[:,0], 2*R.YM-x[:,1], x[:,2]]; v = v*[-1,-1,1]
        P.append(np.c_[x[:,:2], x[:,2]+tu.z[i], v]); W.append(np.maximum(b-u[k][:,2], 0)); F.append(f+o); o += len(k)
np.savez_compressed(aus, p=np.vstack(P), f=np.vstack(F), w=np.concatenate(W), hoehe=tu.z[-1]); print('ok', o, np.concatenate(W).max())
