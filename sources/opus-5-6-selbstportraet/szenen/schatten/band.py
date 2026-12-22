"""Pfad: Striche (Schatten vorgegeben, Tiefe frei) + Verbindungen (frei, Schmalkante zum Licht). Kleinste Biegeenergie."""
import numpy as np, cv2
import scipy.sparse as sp, scipy.sparse.linalg as sl
from geo import *
YT,YB=208,550; SW=59
EASE=.85
def arc(cx,cy,rx,ry,a0,a1,n=60):
    a=np.radians(np.linspace(a0,a1,n)); return np.stack([cx+rx*np.cos(a),cy+ry*np.sin(a)],1)
LEAD=0.
def lead(p,l0=LEAD,l1=LEAD):
    a=nrm(p[0]-p[1]); b=nrm(p[-1]-p[-2]); return np.vstack([p[0]+a*l0,p,p[-1]+b*l1])
def three(x):
    h=SW/2; t,b=YT+h,YB-h; m=t+(b-t)*.47; cx=x+h+80
    up=np.vstack([arc(cx-3,(t+m)/2,77,(m-t)/2,-166,90),[[cx-32,m]]])
    lo=np.vstack([[[cx-32,m]],arc(cx,(m+b)/2,84,(b-m)/2,-90,166)])
    return up,lo
def glyphs(x0=944):
    a,b=three(x0); c,d=three(x0+326)
    k=np.array([[x0+269,YB-40],[x0+271,YB-16],[x0+265,YB+10],[x0+249,YB+36]],float)
    px=x0+590; h=SWO/2; rx,ry=53,59
    o=arc(px+h+rx,YT+h+ry,rx,ry,-140,-140+418,90); q=arc(px+h+rx+162,YB-h-ry,rx,ry,95,95+418,90)
    s=np.array([[px+h+rx+150,YT+10],[px+h+rx+16,YB-10]],float)
    return dict(a=a,b=b,k=k,c=c,d=d,o=o,s=s,q=q)
SWO=44.; SWS=42.; SWK=50.
def width(name,L,tot):
    w={'o':SWO,'q':SWO,'s':SWS,'k':SWK}.get(name,SW); l=0.
    e=(16.,26.) if name=='k' else ((18.,18.))
    f=np.minimum(np.clip((L-l)/e[0],0,1),np.clip((tot-l-L)/e[1],0,1)); return w*np.sin(f*np.pi/2)**.7
def rs(p,n,ease=0.):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; u=np.linspace(0,1,n); u=(1-ease)*u+ease*(u*u*(3-2*u))
    t=u*s[-1]; return np.stack([np.interp(t,s,p[:,i]) for i in range(p.shape[1])],1)

def solve(segs, step=9., wsoft=2e-3):
    """segs: Liste ('fix',P[n,3]) | ('stroke',name,Qpx,[(frac,Sx)],länge_px) | ('link',[(Sx,Sy,r)],länge_px). -> P[N,3], Q-Pixel, Breite(0..1), Kennung"""
    kind=[];Qw=[];tar=[];fixP=[];name=[]
    for s in segs:
        if s[0]=='fix':
            for p in s[1]: kind.append(0);fixP.append(p);Qw.append(np.zeros(3));tar.append(None);name.append(s[2])
        elif s[0]=='roh':
            q=on_wall(s[2]); T={int(round(f*(len(q)-1))):x for f,x in s[3]}
            for i in range(len(q)):
                kind.append(1);Qw.append(q[i]);fixP.append(np.zeros(3));name.append(s[1][i]); tar.append(float(t_for_x(q[i][None],T[i])[0]) if i in T else None)
        elif s[0]=='stroke':
            n=max(8,int(s[4]/step)); q=on_wall(rs(s[2],n,EASE)); T={int(round(f*(n-1))):x for f,x in s[3]}
            for i in range(n):
                kind.append(1);Qw.append(q[i]);fixP.append(np.zeros(3));name.append(s[1])
                tar.append(float(t_for_x(q[i][None],T[i])[0]) if i in T else None)
        else:
            n=max(4,int(s[2]/step)); T={int(round((j+1)/(len(s[1])+1)*(n-1))):w for j,w in enumerate(s[1])}
            for i in range(n):
                kind.append(2);Qw.append(np.zeros(3));fixP.append(np.zeros(3));name.append('-')
                tar.append(px2w([T[i][:2]],[T[i][2]*DW])[0] if i in T else None)
    N=len(kind); off=np.zeros(N,int); m=0
    for i in range(N): off[i]=m; m+={0:0,1:1,2:3}[kind[i]]
    r_,c_,v_,b_=[],[],[],[]; row=0
    def add(terms,rhs,w):
        nonlocal row
        # terms: [(i,coef)], 3 Zeilen
        for ax in range(3):
            c=rhs[ax]
            for i,a in terms:
                if kind[i]==0: c-=a*fixP[i][ax]
                elif kind[i]==1: c-=a*Qw[i][ax]; r_.append(row);c_.append(off[i]);v_.append(-a*SUN[ax]*w)
                else: r_.append(row);c_.append(off[i]+ax);v_.append(a*w)
            b_.append(c*w); row+=1
    z=np.zeros(3)
    for i in range(1,N-1): add([(i-1,1),(i,-2),(i+1,1)],z,1.)
    for i in range(1,N-2): add([(i-1,-1),(i,3),(i+1,-3),(i+2,1)],z,2.)
    for i in range(N):
        if tar[i] is None: continue
        if kind[i]==1: r_.append(row);c_.append(off[i]);v_.append(wsoft);b_.append(tar[i]*wsoft);row+=1
        else: add([(i,1)],tar[i],wsoft)
    A=sp.csr_matrix((v_,(r_,c_)),shape=(row,m)); x=sl.spsolve((A.T@A+1e-14*sp.eye(m)).tocsc(),A.T@np.array(b_))
    P=np.zeros((N,3))
    for i in range(N): P[i]=fixP[i] if kind[i]==0 else (Qw[i]-x[off[i]]*SUN if kind[i]==1 else x[off[i]:off[i]+3])
    return P,np.array(kind),np.array(name)

def dense(P,kind,name,n=3200):
    """Catmull-Rom-artig verdichten (kubisch), gleichmäßig nach Bogenlänge; Strichmaske mitführen."""
    from scipy.interpolate import CubicSpline
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1)+1e-9)]
    f=CubicSpline(np.arange(len(P)),P); i=np.linspace(0,len(P)-1,20*len(P)); X=f(i)
    ss=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]; t=np.linspace(0,ss[-1],n); ii=np.interp(t,ss,i)
    return f(ii),ii

def rmf(X,T,u0):
    """verdrehungsfreier Rahmen (double reflection)"""
    n=len(X); A=np.zeros((n,3)); A[0]=nrm(u0-(u0@T[0])*T[0])
    for i in range(n-1):
        v=X[i+1]-X[i]; c=v@v+1e-15; r=A[i]-2/c*(v@A[i])*v; t=T[i]-2/c*(v@T[i])*v; w=T[i+1]-t; c2=w@w+1e-15; A[i+1]=r-2/c2*(w@r)*w
    A=nrm(A-(A*T).sum(1)[:,None]*T); return A,np.cross(T,A)
def smst(x): x=np.clip(x,0,1); return x*x*x*(x*(6*x-15)+10)
def target(X,ii,kind,name,width):
    q=w2px(shadow(X))[0]; n=len(X); wd=np.zeros(n); seam=np.zeros(n,bool); i=0; N=len(kind)
    while i<N:
        j=i
        while j+1<N and name[j+1]==name[i]: j+=1
        m=(ii>=i-.001)&(ii<=j+.001)
        if m.any():
            if kind[i]==1: qq=q[m]; L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(qq,axis=0),axis=1))]; wd[m]=width(name[i],L,L[-1])
            elif kind[i]==0: seam|=m
        i=j+1
    return q,wd,seam
def orient(X,ii,kind,name,width,NS=180,kT=700.,kE=.25,kF=.02,kA=.012,K=9,seam_up=UP,verbose=False,coarse=1000,refine=True,free=None,**kw):
    """Papierrichtung als globales Minimum (Viterbi): Schattenbreite, wenig Verdrehung, wenig Hochkantbiegung, Schrift nach vorn."""
    n=len(X); T=nrm(np.gradient(X,axis=0)); A,B=rmf(X,T,seam_up); q,wd,seam=target(X,ii,kind,name,width)
    st=max(1,int(round(n/coarse))); I=np.arange(0,n,st); 
    if I[-1]!=n-1: I=np.r_[I,n-1]
    Xc,Tc,Ac,Bc=X[I],T[I],A[I],B[I]; m=len(I); qc=q[I]; dq=np.gradient(qc,axis=0); sp=np.linalg.norm(dq,axis=1); tq=dq/(sp[:,None]+1e-9); nq=np.stack([-tq[:,1],tq[:,0]],1)
    ds=np.linalg.norm(np.gradient(Xc,axis=0),axis=1)*123
    pa=((w2px(shadow(Xc+Ac*W/2))[0]-w2px(shadow(Xc-Ac*W/2))[0])*nq).sum(1); pb=((w2px(shadow(Xc+Bc*W/2))[0]-w2px(shadow(Xc-Bc*W/2))[0])*nq).sum(1)
    kv=np.gradient(Tc,axis=0)/ds[:,None]; ka=(kv*Ac).sum(1); kb=(kv*Bc).sum(1); v=nrm(CAM-Xc)
    # N = T x U ; T x A = B, T x B = -A
    va=(v*Bc).sum(1); vb=-(v*Ac).sum(1); tg=wd[I]; sm=seam[I]
    vis=np.where((qc[:,0]>1935)|(qc[:,0]<-30)|(qc[:,1]>1090),0.,1.)
    if free is not None: vis*=~free[I]
    us=(seam_up*Ac).sum(1),(seam_up*Bc).sum(1); psS=np.arctan2(us[1],us[0])
    def data(c,s,idx=slice(None)):
        f=lambda z: z[idx].reshape((-1,)+(1,)*(c.ndim-1)) if c.ndim>1 else z[idx]
        w=np.abs(f(pa)*c+f(pb)*s); e=(w-f(tg))**2*f(sp)*f(vis)*kA*np.where(f(tg)>0,1.,1.2)
        g=(f(ka)*c+f(kb)*s)*62; e=e+kE*g*g*f(ds)
        fr=(f(va)*c+f(vb)*s); e=e+kF*f(ds)*np.clip(-fr*2+.3,0,1)
        sd=np.cos(f(psS))*c+np.sin(f(psS))*s; return e+np.where(f(sm),1e4*(1-sd),0)
    ps=np.arange(NS)*2*np.pi/NS; C=data(np.cos(ps)[None].repeat(m,0),np.sin(ps)[None].repeat(m,0))
    dl=2*np.pi/NS; ks=np.arange(-K,K+1); J=(np.arange(NS)[:,None]+ks[None])%NS; back=np.zeros((m,NS),np.int16); V=C[0].copy(); tc=(ks*dl)**2*kT; dsm=(ds[1:]+ds[:-1])/2
    for i in range(1,m):
        M=V[J]+tc/dsm[i-1]; a=M.argmin(1); back[i]=J[np.arange(NS),a]; V=M[np.arange(NS),a]+C[i]
    j=int(V.argmin()); cost=float(V[j]); path=np.zeros(m,int)
    for i in range(m-1,-1,-1): path[i]=j; j=back[i,j]
    psi=np.unwrap(path*dl)
    if refine:
        from scipy.optimize import minimize
        def fun(x):
            h=1e-3; e0=data(np.cos(x),np.sin(x)); g=(data(np.cos(x+h),np.sin(x+h))-data(np.cos(x-h),np.sin(x-h)))/(2*h); d=np.diff(x); k=2*kT/dsm*d
            dd=np.diff(d); kk=kT*3/ dsm[1:]     # Verdrehung selbst weich
            G=g.copy(); G[1:]+=k; G[:-1]-=k; r=2*kk*dd; G[2:]+=r; G[1:-1]-=2*r; G[:-2]+=r
            return e0.sum()+(kT/dsm*d*d).sum()+(kk*dd*dd).sum(),G
        r=minimize(fun,psi,jac=True,method='L-BFGS-B',options=dict(maxiter=400)); psi=r.x
    from scipy.interpolate import CubicSpline
    pd=CubicSpline(I,psi)(np.arange(n)); U=np.cos(pd)[:,None]*A+np.sin(pd)[:,None]*B
    if verbose: print('Kosten',round(cost,1),'Verdrehung gesamt',round(np.degrees(np.abs(np.diff(psi)).sum())),'max Grad/50px',round(np.degrees((np.abs(np.diff(psi))/dsm).max()*50),1))
    return U,q,cost

def quads(X,U,wd=W):
    T=nrm(np.gradient(X,axis=0)); U=nrm(U-(U*T).sum(1)[:,None]*T); return X-U*wd/2,X+U*wd/2,np.cross(T,U)

def preview(X,U,scale=.5,sun=None,text=True,every=2):
    s=scale; sun=SUN if sun is None else sun; img=np.zeros((int(H0*s),int(W0*s),3),np.float32); img[:]=(.06,.72,.96)
    A,B,N=quads(X,U); sh=np.zeros(img.shape[:2],np.uint8)
    qa=w2px(shadow(A,sun))[0]*s; qb=w2px(shadow(B,sun))[0]*s; idx=range(0,len(X)-every,every)
    for i in idx: cv2.fillConvexPoly(sh,(np.stack([qa[i],qb[i],qb[i+every],qa[i+every]])*16).astype(np.int32),255,cv2.LINE_AA,4)
    img=img*(1-.62*(sh[...,None]/255.))
    pa=w2px(A)[0]*s; pb=w2px(B)[0]*s; z=w2px(X)[1]
    for i in sorted(idx,key=lambda i:-z[i]):
        v=nrm(CAM-X[i]); fr=(N[i]@v)>0; l=-(N[i]@sun)*(1 if fr else -1); l=max(l,0)
        col=np.array([.80,.9,.95])*(.42+.55*l**.5) if fr else np.array([.05,.05,.05])+.25*l
        cv2.fillConvexPoly(img,(np.stack([pa[i],pb[i],pb[i+every],pa[i+every]])*16).astype(np.int32),col.tolist(),cv2.LINE_AA,4)
    if text:
        for (x,y,x1,y1) in ((128,125,925,215),(128,255,450,360),(128,712,890,940)): cv2.rectangle(img,(int(x*s),int(y*s)),(int(x1*s),int(y1*s)),(.05,.06,.08),1)
    return (np.clip(img,0,1)*255).astype(np.uint8)
