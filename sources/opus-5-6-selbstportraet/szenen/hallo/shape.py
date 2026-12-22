"""Bandform fuer 'hallo' in Bildkoordinaten entworfen. Kamera waagrecht in (0,0,H), Blick +Y. Bandbreite W=1."""
import numpy as np, sys, math
from scipy.ndimage import gaussian_filter1d
LENS=32.0; F=LENS/36*1920; WPX=124.0; W=1.0
D=F/WPX; DS=F/80.0; HOR=540; BASE=905; H=(BASE-HOR)/F*D
def P(x,y,z):                       # Pixel + Tiefe z (Bandbreiten hinter der Ziffernebene)
    d=D+z; return np.array([(x-960)/F*d, d, H-(y-540)/F*d])
def px(p): return np.array([960+p[...,0]/p[...,1]*F, 540-(p[...,2]-H)/p[...,1]*F]).T
def cam(u): return np.array([u[0],-u[2],u[1]],float)   # (rechts, hoch, zum Betrachter) -> Welt
CAM=np.array([0,0,H])
class Path:
    def __init__(s): s.p=[]; s.u=[]; s.tag=[]
    def a(s,p,u,tag=''): s.p.append(np.asarray(p,float)); s.u.append(u); s.tag.append(tag); return s
    def pt(s,x,y,z,u,tag=''): return s.a(P(x,y,z),u if np.isscalar(u) else cam(u),tag)
    def build(s,ds=.05,sm=2.0):
        p=np.array(s.p); q=np.vstack([2*p[0]-p[1],p,2*p[-1]-p[-2]])
        k=np.concatenate([[0],np.cumsum(np.maximum(np.linalg.norm(np.diff(q,axis=0),axis=1),1e-9)**.5)])
        T=[]
        for i in range(1,len(q)-1):
            a=(q[i]-q[i-1])/(k[i]-k[i-1]); b=(q[i+1]-q[i])/(k[i+1]-k[i]); w=(k[i]-k[i-1])/(k[i+1]-k[i-1]); t=(1-w)*a+w*b; T.append(t/np.linalg.norm(t))
        U=[]
        for i,u in enumerate(s.u):
            if np.isscalar(u):
                v=CAM-p[i]; v/=np.linalg.norm(v); u0=np.cross(v,T[i]); u0/=np.linalg.norm(u0); n0=np.cross(T[i],u0); a=math.radians(u); u=math.cos(a)*u0+math.sin(a)*n0
            u=u-(u@T[i])*T[i]; U.append(u/np.linalg.norm(u))
        U=np.array(U); s.U=U; Q=np.vstack([U[0],U,U[-1]]); out=[];up=[];idx=[]
        def cr(A,i,t):
            def L(a,b,ta,tb): return (tb-t)/(tb-ta)*a+(t-ta)/(tb-ta)*b
            A1,A2,A3=L(A[i-1],A[i],k[i-1],k[i]),L(A[i],A[i+1],k[i],k[i+1]),L(A[i+1],A[i+2],k[i+1],k[i+2])
            B1=L(A1,A2,k[i-1],k[i+1]);B2=L(A2,A3,k[i],k[i+2]); return L(B1,B2,k[i],k[i+1])
        for i in range(1,len(q)-2):
            m=60; t=np.linspace(k[i],k[i+1],m,endpoint=False)[:,None]; out.append(cr(q,i,t)); up.append(cr(Q,i,t)); idx.append(i-1+np.arange(m)/m)
        out=np.vstack(out+[p[-1][None]]); up=np.vstack(up+[U[-1][None]]); idx=np.concatenate(idx+[[len(p)-1.0]])
        l=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(out,axis=0),axis=1))]); n=int(l[-1]/ds)+1; t=np.linspace(0,l[-1],n)
        f=lambda a:np.stack([np.interp(t,l,a[:,j]) for j in range(3)],1)
        pos,up=f(out),f(up); idx=np.interp(t,l,idx)
        if sm: pos2=gaussian_filter1d(pos,sm,axis=0,mode='nearest'); up=gaussian_filter1d(up,sm*2.5,axis=0,mode='nearest'); pos2[:3]=pos[:3]; pos2[-3:]=pos[-3:]; pos=pos2
        s.idx=idx; return pos,orth(pos,up),t
def orth(pos,up):
    T=np.gradient(pos,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-12
    U=up-(up*T).sum(1)[:,None]*T; return U/(np.linalg.norm(U,axis=1)[:,None]+1e-12)
def fold(path,c,a,e,r,steps=7,sgn=1,s0=1):
    """weicher 45-Grad-Falz um Zylinder. c=Mitte (Welt), a=Achse in Bildebene (rechts,hoch), e=Aussenseite. Beginnt hinten (sgn=1) und endet vorn."""
    a=cam((*a,0));e=cam((*e,0));b=cam((0,0,-1))*sgn
    for i in range(steps+1):
        ps=math.pi*i/steps; p=c+a*r*(ps-math.pi/2)+r*(math.cos(ps)*b+math.sin(ps)*e); t=-math.sin(ps)*b+math.cos(ps)*e
        path.a(p,s0*(-a+t)/math.sqrt(2),'fold')
def roll(path,c,R,n,yaw,r0=.10,step=20):
    """Doppelspirale: herein unten nach rechts, hinaus oben nach rechts. Rueckgabe Achse."""
    ex=np.array([math.cos(yaw),math.sin(yaw),0]);ez=np.array([0,0,1.]);ax=np.cross(ex,ez)   # ex x ez = -Y : zum Betrachter
    u=ax; N=int(360*n/step); I=[]
    for i in range(N+1):
        th=math.radians(i*step); r=R-(R-r0)*i/N; al=-math.pi/2+th; I.append(r*(math.cos(al)*ex+math.sin(al)*ez))
    for q in I: path.a(c+q,u,'roll')
    # S durch die Mitte
    path.a(c+I[-1]*.0,u,'roll')
    for q in I[::-1]: path.a(c-q,u,'roll')
    return ax
