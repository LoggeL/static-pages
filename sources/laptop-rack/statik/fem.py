"""3D-FEM mit quadratischen Tetraedern (10 Knoten), quer-isotropes PETG, Kern mit duenner Fuellung.
Bausteine fuer turmstatik.py. Einheiten: mm, N, N/mm2."""
import ctypes, os, subprocess, tempfile, numpy as np, scipy.sparse as sp
from pathlib import Path
HIER = Path(__file__).parent
# ---------------------------------------------------------------- Werkstoff
E_XY, E_Z, NU = 1810.0, 1540.0, 0.38          # Bambu PETG HF, Datenblatt: in der Schicht / quer zur Schicht
WAND, DECKEL, KERN = 3*0.42, 0.8, 0.04        # 3 Wandlinien, 4 Schichten Boden/Decke; Steifigkeit des Kerns mit 15 % Gyroid relativ zu massiv (SCHAETZUNG)
def stoff(exy=E_XY, ez=E_Z, nu=NU):
    g = exy/2/(1+nu); gz = (exy+ez)/4/(1+nu); S = np.zeros((6,6))
    S[:3,:3] = [[1/exy,-nu/exy,-nu/exy],[-nu/exy,1/exy,-nu/exy],[-nu/exy,-nu/exy,1/ez]]; S[3,3] = 1/g; S[4,4] = S[5,5] = 1/gz
    return np.linalg.inv(S)                    # xx yy zz xy yz zx
# ---------------------------------------------------------------- Loeser
_bib = None
def _lib():
    global _bib
    if _bib is None:
        z = Path(tempfile.gettempdir())/f'cholesky_{os.getuid()}.dylib'
        subprocess.run(['clang','-O2','-shared','-framework','Accelerate','-o',str(z),str(HIER/'cholesky.c')], check=True)
        _bib = ctypes.CDLL(str(z)); _bib.faktor.restype = ctypes.c_void_p
        _bib.loese.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int, ctypes.c_void_p]; _bib.frei.argtypes = [ctypes.c_void_p]
    return _bib
class Cholesky:
    def __init__(s, A):
        L = sp.tril(A, format='csc'); L.sort_indices(); s.n = A.shape[0]
        s.p = L.indptr.astype(np.int64); s.i = L.indices.astype(np.int32); s.w = L.data.astype(float)
        s.F = _lib().faktor(ctypes.c_int(s.n), s.p.ctypes.data_as(ctypes.c_void_p), s.i.ctypes.data_as(ctypes.c_void_p), s.w.ctypes.data_as(ctypes.c_void_p))
        if not s.F: raise RuntimeError('Zerlegung gescheitert')
    def __call__(s, b):
        x = np.array(b, float, order='F'); m = 1 if x.ndim == 1 else x.shape[1]; _lib().loese(s.F, s.n, m, x.ctypes.data_as(ctypes.c_void_p)); return x
# ---------------------------------------------------------------- Element
def _form(L):
    """Formfunktionen und Ableitungen nach L1..L4 (gmsh-Reihenfolge der Kantenknoten)"""
    a,b,c,d = L; N = np.array([a*(2*a-1),b*(2*b-1),c*(2*c-1),d*(2*d-1),4*a*b,4*b*c,4*a*c,4*a*d,4*c*d,4*b*d])
    D = np.zeros((10,4)); D[0,0],D[1,1],D[2,2],D[3,3] = 4*a-1,4*b-1,4*c-1,4*d-1
    for k,(i,j) in enumerate([(0,1),(1,2),(0,2),(0,3),(2,3),(1,3)], 4): D[k,i] = 4*L[j]; D[k,j] = 4*L[i]
    return N, D
def _regel():                                  # Keast, 11 Punkte, Grad 4
    P = [([.25]*4, -0.013155555555555556*6)]; a, b = 11/14, 1/14
    P += [([a if i == j else b for i in range(4)], 0.007622222222222222*6) for j in range(4)]
    a, b = 0.3994035761667992, 0.1005964238332008
    P += [([a if k in q else b for k in range(4)], 0.024888888888888888*6) for q in ((0,1),(0,2),(0,3),(1,2),(1,3),(2,3))]
    return P
REGEL = _regel()
class Netz:
    def __init__(s, step, h, hmin=0.8, fein=None):
        """fein = (Punkte, Groesse): feineres Netz im Umkreis dieser Punkte"""
        import gmsh
        gmsh.initialize(); O = gmsh.option.setNumber
        for k, v in (('General.Verbosity',1),('General.NumThreads',12),('Mesh.MeshSizeMax',h),('Mesh.MeshSizeMin',hmin),('Mesh.Algorithm3D',10)): O(k, v)
        gmsh.model.occ.importShapes(str(step)); gmsh.model.occ.synchronize()
        if fein:
            F = gmsh.model.mesh.field; O('Mesh.MeshSizeMin', fein[1]); q = [F.add('Ball') for _ in fein[0]]
            for f, (x,y,z) in zip(q, fein[0]):
                for k, v in (('XCenter',x),('YCenter',y),('ZCenter',z),('Radius',2.5),('Thickness',5.0),('VIn',fein[1]),('VOut',h)): F.setNumber(f, k, v)
            m = F.add('Min'); F.setNumbers(m, 'FieldsList', q); F.setAsBackgroundMesh(m)
        gmsh.model.mesh.generate(3); gmsh.model.mesh.setOrder(2)
        t, x, _ = gmsh.model.mesh.getNodes(); u = np.zeros(int(t.max())+1, int); u[t.astype(int)] = np.arange(len(t)); s.x = x.reshape(-1,3)
        s.e = u[gmsh.model.mesh.getElementsByType(11)[1].astype(int)].reshape(-1,10)
        s.f = u[gmsh.model.mesh.getElementsByType(9)[1].astype(int)].reshape(-1,6); gmsh.finalize()
        # gerade Kanten: Geometrie ist eben, Mittelknoten genau auf die Kantenmitte
        for k,(i,j) in enumerate([(0,1),(1,2),(0,2),(0,3),(2,3),(1,3)], 4): s.x[s.e[:,k]] = (s.x[s.e[:,i]]+s.x[s.e[:,j]])/2
        X = s.x[s.e[:,:4]]; J = np.concatenate([np.ones((len(X),4,1)), X], 2); s.G = np.linalg.inv(J)[:,1:,:].transpose(0,2,1); s.V = np.abs(np.linalg.det(J))/6
        A = s.x[s.f]; n = np.cross(A[:,1]-A[:,0], A[:,2]-A[:,0]); s.fa = np.linalg.norm(n,axis=1)/2; s.fn = n/(2*s.fa[:,None]); s.fm = A[:,:3].mean(1); s.n = len(s.x)
        # Aussenrichtung der Randdreiecke
        ecke = {tuple(sorted(t)): i for i, t in enumerate(s.f[:,:3])}; M = X.mean(1)
        for q in ((0,1,2),(0,1,3),(0,2,3),(1,2,3)):
            for i, t in enumerate(np.sort(s.e[:,q],1)):
                k = ecke.get(tuple(t))
                if k is not None and (s.fm[k]-M[i])@s.fn[k] < 0: s.fn[k] *= -1
    def punkte(s): return np.stack([np.einsum('j,ijk->ik', np.array(L), s.x[s.e[:,:4]]) for L, _ in REGEL], 1)
    def B(s, L):
        _, D = _form(L); g = np.einsum('kl,elj->ekj', D, s.G); B = np.zeros((len(g),6,30))
        x,y,z = g[...,0],g[...,1],g[...,2]
        B[:,0,0::3]=x; B[:,1,1::3]=y; B[:,2,2::3]=z; B[:,3,0::3]=y; B[:,3,1::3]=x; B[:,4,1::3]=z; B[:,4,2::3]=y; B[:,5,0::3]=z; B[:,5,2::3]=x
        return B
    def steif(s, C, w):
        """w: (Elemente, Punkte) relative Steifigkeit"""
        K = np.zeros((len(s.e),30,30))
        for q,(L,g) in enumerate(REGEL): B = s.B(L); K += np.einsum('e,eji,jk,ekl->eil', s.V*g*w[:,q], B, C, B, optimize=True)
        d = (3*s.e[:,:,None]+np.arange(3)).reshape(len(s.e),30)
        return sp.coo_matrix((K.ravel(),(np.repeat(d,30,1).ravel(), np.tile(d,(1,30)).ravel())), shape=(3*s.n,3*s.n)).tocsc()
    def spannung(s, C, u):
        """Spannung an den vier Ecken gemittelt je Element (Schwerpunkt), Werkstoff massiv"""
        return np.einsum('ij,ejk,ek->ei', C, s.B([.25]*4), u[(3*s.e[:,:,None]+np.arange(3)).reshape(len(s.e),30)])
def kernanteil(stl, P, wand=WAND, deckel=DECKEL, kern=KERN, dz=0.2):
    """Relative Steifigkeit an den Punkten P: 1 in Wandlinien und Deckschichten, sonst kern."""
    import trimesh, shapely
    from shapely.ops import unary_union
    m = trimesh.load(str(stl)); z0 = m.bounds[0][2]; zs = np.arange(dz/2, m.extents[2], dz)
    S = [unary_union([p.buffer(0) for p in q.polygons_full]) if q is not None else shapely.Polygon() for q in m.section_multiplane([0,0,z0],[0,0,1],zs)]
    n = round(deckel/dz); out = np.ones(P.shape[:-1]); lage = np.clip(((P[...,2]-z0)/dz).astype(int), 0, len(S)-1)
    for i, q in enumerate(S):
        k = q.buffer(-wand)
        for d in range(1, n+1):
            for j in (i-d, i+d): k = k.intersection(S[j]) if 0 <= j < len(S) else shapely.Polygon()
        if k.is_empty: continue
        w = lage == i; shapely.prepare(k); v = out[w]; v[shapely.contains_xy(k, P[w][:,0], P[w][:,1])] = kern; out[w] = v
    return out
