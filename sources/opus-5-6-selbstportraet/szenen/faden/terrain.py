"""Gelaende, Hoehenlinien, Weg -> geo.npz"""
import os; os.environ.setdefault('NUMBA_NUM_THREADS','4')
import numpy as np, cv2, contourpy, sys, time
from numba import njit, prange
from scipy.ndimage import gaussian_filter, map_coordinates
from cam import *
from scipy.ndimage import maximum_filter1d
import cam as _c
def px(x,y,d): return _c.px(x,y,d+(max(0,d-100)*.45 if d<400 else 0))
rng=np.random.default_rng(7); T0=time.time()
def cr(P,n):                                               # zentripetale Catmull-Rom, gleichmaessig
    P=np.asarray(P,float); P=np.vstack([2*P[0]-P[1],P,2*P[-1]-P[-2]]); k=np.concatenate([[0],np.cumsum(np.maximum(np.linalg.norm(np.diff(P,axis=0),axis=1),1e-6)**.5)]); o=[]
    for i in range(1,len(P)-2):
        t=np.linspace(k[i],k[i+1],60,endpoint=False)[:,None]; L=lambda a,b,ta,tb:(tb-t)/(tb-ta)*a+(t-ta)/(tb-ta)*b
        A1,A2,A3=L(P[i-1],P[i],k[i-1],k[i]),L(P[i],P[i+1],k[i],k[i+1]),L(P[i+1],P[i+2],k[i+1],k[i+2])
        o.append(L(L(A1,A2,k[i-1],k[i+1]),L(A2,A3,k[i],k[i+2]),k[i],k[i+1]))
    o=np.vstack(o+[P[-2][None]]); s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(o,axis=0),axis=1))]); t=np.linspace(0,s[-1],n)
    return np.stack([np.interp(t,s,o[:,j]) for j in range(o.shape[1])],1)
def crest(P,step=1.0):
    q=np.array([px(*p) for p in P]); L=np.linalg.norm(np.diff(q,axis=0),axis=1).sum(); return cr(q,max(8,int(L/step)))
@njit(parallel=True,fastmath=True)
def env(X,Y,Q,K1,K2,LL):
    H=np.full(X.shape,-1e9)
    for i in prange(X.shape[0]):
        for j in range(X.shape[1]):
            m=-1e9
            for q in range(len(Q)):
                d=np.sqrt((X[i,j]-Q[q,0])**2+(Y[i,j]-Q[q,1])**2)
                h=Q[q,2]-K2[q]*d-(K1[q]-K2[q])*LL[q]*(1-np.exp(-d/LL[q]))
                if h>m: m=h
            H[i,j]=m
    return H
ss=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
def noise(shape,sig,seed):
    r=np.random.default_rng(seed).standard_normal([int(s/sig*2)+6 for s in shape]).astype(np.float32); r=gaussian_filter(r,1.0); r=(r-r.mean())/r.std()
    yy,xx=np.mgrid[:shape[0],:shape[1]]; return map_coordinates(r,[yy/sig*2+2,xx/sig*2+2],order=3).astype(np.float32)
def spurs(base,n,az,grade,length,seed,lo=0.05,hi=.95,wig=.5):
    """Nebenrippen, die von einem Grat herunterlaufen"""
    r=np.random.default_rng(seed); out=[]
    for t in np.linspace(lo,hi,n)+r.uniform(-.3,.3,n)/n:
        p=base[int(np.clip(t,0,1)*(len(base)-1))].copy(); a=np.radians(r.uniform(*az)); L=r.uniform(*length); g=r.uniform(*grade); q=[p.copy()]
        for k in range(int(L)): a+=r.normal(0,.03*wig); p=p+np.array([np.cos(a),np.sin(a),-g*(1+.25*np.sin(k*.21+t*30))]); q.append(p.copy())
        out.append(np.array(q))
    return out
S=(960,163,260)
YR=760                                                     # Bandmitte rechts
# --- Grate (Bild-x, Bild-y, Tiefe)
G={}
LP=[(-420,902,SD),(-160,902,SD),(0,902,SD),(130,899,SD+.1),(245,878,23.9),(345,842,25.0),(450,800,26.8),(565,760,29.4),(680,722,33),(790,684,37.6),(895,645,43.4),(982,608,51),(1034,577,63),(1050,552,84),(1032,534,105)]
G['grat']=crest(LP+[(1000,505,132),(975,440,168),(958,350,203),(964,258,235),S],.7)
G['links']=crest([S,(930,206,262),(884,254,265),(846,292,267),(812,352,269),(764,398,270),(716,430,271),(676,496,271),(606,572,268),(520,650,262),(430,730,255)])
G['rechts2']=crest([S,(996,208,264),(1040,248,267),(1092,300,269),(1130,364,270),(1190,410,271),(1226,470,271),(1300,560,268),(1392,640,262),(1490,720,255)])
RT_=[(972,172,259),(1003,214,257),(1046,262,253),(1090,322,246),(1126,386,234),(1152,446,214),(1166,502,178),(1168,548,136)]
RP=[(1166,574,104),(1168,602,76),(1182,640,54),(1204,674,41.5),(1244,704,33.5),(1334,728,28.9),(1470,756,26.2),(1630,784,24.5),(1790,800,23.6),(1920,802,SD),(2080,802,SD),(2340,802,SD)]
G['rechts']=crest(RT_+RP[:2]); G['aus']=crest(RP,.6)
G['kl']=crest([(800,420,292),(742,384,318),(690,352,330),(640,398,334),(580,440,340),(500,392,352),(452,372,356),(390,430,362),(300,476,370),(210,446,380),(120,470,386),(20,520,392),(-170,540,398)])
G['kr']=crest([(1120,430,292),(1182,392,318),(1246,364,332),(1290,410,336),(1350,446,340),(1424,396,350),(1482,352,356),(1546,404,362),(1640,470,370),(1724,440,380),(1800,452,386),(1910,512,392),(2100,540,398)])
Q=[];K=[]
def add(q,k1,k2,L):
    Q.append(q); K.append(np.tile([k1,k2,L],(len(q),1)))
zk=lambda q,a,sd:q+np.array([0,0,1.])*(a*np.clip((q[:,1]-90)/80,0,1)*gaussian_filter(np.random.default_rng(sd).standard_normal(len(q)),3)*4)[:,None]
for kk_,a_,s_ in (('grat',.7,1),('links',1.1,2),('rechts2',1.1,3),('kl',1.3,4),('kr',1.3,5)): G[kk_]=zk(G[kk_],a_,s_)
add(px(960,141,260)[None],3.4,1.3,9); add(G['grat'],1.7,.9,25); add(G['links'],2.1,1.05,35); add(G['rechts2'],2.1,1.05,35); add(G['rechts'],1.9,1.0,28); add(G['kl'],1.8,.95,40); add(G['kr'],1.8,.95,40); add(G['aus'],1.2,.8,18)
g=G['grat']; far=g[g[:,1]>95]
for s in spurs(far,8,(-160,-120),(.75,1.0),(30,60),1): add(s,2.0,1.15,18)
for s in spurs(far,7,(-60,-20),(.75,1.0),(25,50),2): add(s,2.0,1.15,18)
for s in spurs(G['links'],8,(-118,-85),(.8,1.05),(50,95),3): add(s,2.1,1.2,18)
for s in spurs(G['rechts2'],8,(-95,-62),(.8,1.05),(50,95),4): add(s,2.1,1.2,18)
for s in spurs(G['kl'],14,(-125,-70),(.7,.95),(50,95),5): add(s,1.9,1.1,20)
for s in spurs(G['kr'],14,(-110,-55),(.7,.95),(50,95),6): add(s,1.9,1.1,20)
a=G['aus']; for_=a[(a[:,1]>45)&(a[:,1]<120)]
Q=np.vstack(Q);K=np.vstack(K)
st=.42; xs=np.arange(-345,345,st); ys=np.arange(6,610,st); X,Y=np.meshgrid(xs,ys)
sh=X.shape; w1,w2=noise(sh,26/st,11),noise(sh,26/st,12); fa=np.clip((Y-30)/120,0,1)
X1,Y1=X+w1*3.2*fa,Y+w2*3.2*fa; jn=int((125-ys[0])/st); H=np.empty(sh); H[:jn]=env(X1[:jn],Y1[:jn],Q,K[:,0],K[:,1],K[:,2])
hc=env(X1[jn-4::3,::3],Y1[jn-4::3,::3],Q,K[:,0],K[:,1],K[:,2]); ry,rx=np.mgrid[jn:sh[0],:sh[1]]; H[jn:]=map_coordinates(hc,[(ry-(jn-4))/3,rx/3],order=1,mode='nearest')
H+=fa*noise(sh,16/st,13)*1.1+(1-fa)*noise(sh,7/st,15)*.22
FLOOR=-42.; fl=FLOOR+noise(sh,60/st,16)*2; k=3.0; H=np.logaddexp(H/k,fl/k)*k                              # weicher Talboden
fb=ss((Y-55)/45); b1,b2=gaussian_filter(H,1.4/st),gaussian_filter(H,3.6/st); H=b1*(1-fb)+b2*fb
print('H',time.time()-T0)
def samp(F_,x,y,o=1): return map_coordinates(F_,[(np.asarray(y)-ys[0])/st,(np.asarray(x)-xs[0])/st],order=o,mode='nearest')
def ray(x,y,d0=60,d1=560,ds=.15):
    """Bildpunkt aufs Gelaende: erste Beruehrung"""
    d=np.arange(d0,d1,ds); p=d[:,None]*px(x,y,1.0)[None]; hit=np.where(p[:,2]<samp(H,p[:,0],p[:,1]))[0]; return p[hit[0]] if len(hit) else None
# --- Weg: Vordergrund am Grat, dann Serpentinen im Bild gezeichnet und aufs Gelaende geworfen
zz=[(1168,585)]
ZL=[(934,505),(1052,467),(888,430),(1036,394),(902,360),(1020,327),(917,296),(1000,267),(934,241),(984,217),(948,197)]
scr=[(1050,552),(1036,534)]+ZL+[(962,172)]
sp=cr(np.array(scr,float),1600)
from scipy.ndimage import median_filter
mt=[]
for x,y in sp:
    p=ray(x,y+3)
    if p is not None: mt.append((x,y,proj(p)[2]))
mt=np.array(mt); de=np.maximum.accumulate(median_filter(mt[:,2],41,mode='nearest')); de=gaussian_filter(de,28,mode='nearest'); mt=np.array([_c.px(x,y,d) for (x,y,_),d in zip(mt,de)])
vor=cr(np.array([px(*p) for p in LP[:-1]]),500)
top=np.array([px(*p) for p in RT_]); aus=np.array([px(*p) for p in RP])
weg=np.vstack([vor,mt[8:-20],top,aus]) if True else None
np.save('weg_roh.npy',weg)
far_=np.clip((weg[:,1]-75)/30,0,1); keep=[0]
for i in range(1,len(weg)):
    if np.linalg.norm(weg[i]-weg[keep[-1]])>1.1: keep.append(i)
weg=cr(weg[keep],9000)
# Hoehe glaetten
s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(weg,axis=0),axis=1))]); pp=proj(weg); dep=pp[:,2]
zt=samp(H,weg[:,0],weg[:,1]); m=0*dep; z=weg[:,2]*(1-m)+zt*m; dsm=s[1]-s[0]; z=gaussian_filter(z,1.2/dsm); weg[:,2]=z
# Querneigung: 90 Grad (steht frontal) an den Kanten, liegt im Berg
L=s[-1]; ss=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1))
iL=np.argmin(np.abs(pp[:len(pp)//2,0]-0)); iR=len(pp)//2+np.argmin(np.abs(pp[len(pp)//2:,0]-1920)); sL,sR=s[iL],s[iR]
beta=90-(90-38)*ss((s-sL-1.3)/6.2)*ss((sR-.5-s)/4.2); be=np.radians(beta)
Nd=np.stack([0*be,-np.sin(be),np.cos(be)],1); Tn=np.gradient(weg,axis=0); Tn/=np.linalg.norm(Tn,axis=1)[:,None]
N=Nd-(Nd*Tn).sum(1)[:,None]*Tn; N/=np.linalg.norm(N,axis=1)[:,None]; U=np.cross(N,Tn)
wc=weg+np.array([0,0,1.])*(.5*np.sin(be)+.03)[:,None]
# exakt an den Kanten: Mitte 860 / 600
for (i,y,sgn) in ((iL,860,1),(iR,YR,-1)):
    want=px(pp[i,0],y,SD); w=ss(1-(sgn*(s-s[i])-2)/7); wc+=(want-wc[i])[None]*w[:,None]
print('weg',L,'px links',proj(wc[iL]),'rechts',proj(wc[iR]))
# Gelaende unter dem Weg einebnen
from scipy.spatial import cKDTree
kd=cKDTree(weg[:,:2]); dd,ii=kd.query(np.stack([X.ravel(),Y.ravel()],1),distance_upper_bound=4); dd=dd.reshape(sh); ii=np.minimum(ii,len(weg)-1).reshape(sh)
nb=N.copy(); nb[beta[:]>45]=np.array([0,-np.sin(np.pi/4),np.cos(np.pi/4)]); c=wc[ii]; n=nb[ii]
roh=-((X-c[...,0])*n[...,0]+(Y-c[...,1])*n[...,1])/np.maximum(n[...,2],.35); rise=roh; rise=np.where(rise>0,np.minimum(rise,.28*np.abs(U[ii][...,2]))-.55*np.maximum(0,np.minimum(dd,6)-.55),rise)
pl=c[...,2]+rise-.10-.5*np.sin(np.radians(np.maximum(beta[ii]-45,0)))
w=np.where(np.isfinite(dd),1-ss((dd-.75)/2.6),0); H=H*(1-w)+pl*w; hi_=(roh>0)&(dd<7)&(c[...,1]<78)&(c[...,1]>24.5); H=np.where(hi_,np.minimum(H,c[...,2]-.05-.42*np.maximum(0,np.minimum(dd,7)-.5)),H); H=np.where(w>0,gaussian_filter(H,.9/st)*(1-(dd<1.2))+H*(dd<1.2),H)
# Sichtlinie auf den Weg freihalten
from numba import njit as _nj
@_nj
def carve(cap,W,d,TH,x0,y0,st,F_):
    s_,c_=np.sin(TH),np.cos(TH)
    for k in range(len(W)):
        for t in np.arange(1.0,min(100.0,d[k]*.5),.4):
            f=1-t/d[k]; x,y,z=W[k,0]*f,W[k,1]*f,W[k,2]*f-.98-.012*t
            for o in np.arange(-5.2,5.21,.4):
                zz=z+max(0.0,abs(o)-1.3)*1.0; i=int(round((y-y0)/st)); j=int(round((x+o-x0)/st))
                if 0<=i<cap.shape[0] and 0<=j<cap.shape[1] and zz<cap[i,j]: cap[i,j]=zz
cap=np.full(sh,1e3); dw=proj(wc)[:,2]; sel=np.where((dw>62))[0][::3]; carve(cap,wc[sel],dw[sel],TH,xs[0],ys[0],st,F)
H0=H.copy(); nah=np.where(np.isfinite(dd),np.clip((dd-.62)/.5,0,1),1.); H=np.where(cap<H,H*(1-nah)+np.minimum(H,cap)*nah,H); ch=gaussian_filter((np.abs(H-H0)>.05).astype(float),1.6); Hb=gaussian_filter(H,1.1); H=np.where(dd<1.4,H,H*(1-np.clip(ch*2,0,1))+Hb*np.clip(ch*2,0,1))
dg=np.where(np.isfinite(dd),dd,9.); wb=ss((dg-.7)/.8)*(1-ss((dg-6)/3)); far2=ss((Y-60)/30); H=H*(1-wb)+wb*(gaussian_filter(H,.6/st)*(1-far2)+gaussian_filter(H,1.5/st)*far2)
# zuletzt hart: nichts ragt ueber den Weg, Sichtlinie bleibt frei
r2=np.clip(roh,-.5*np.abs(U[ii][...,2])-.1,.5*np.abs(U[ii][...,2])+.1); cap2=np.where(np.isfinite(dd)&(c[...,1]>62),c[...,2]+r2-.14+1.15*np.maximum(0,np.minimum(dd,4)-.95),1e3)
cg_=gaussian_filter(np.minimum(cap,H+4),1.8); frei=np.where(dg>1.1,cg_,1e3); H=np.minimum(np.minimum(H,cap2),frei)
Hg=np.minimum(gaussian_filter(H,.35/st)-.36*ss((dg-.9)/1.4)-.03,cap2-.03)
assert np.isfinite(H).all(),'NaN im Gelaende'
# --- Hoehenlinien
def contours(xs,ys,H,h,W,lean,seed,lo,hi,wob,minlen,warp=None,glatt=None):
    r=np.random.default_rng(seed); cg=contourpy.contour_generator(xs,ys,H if warp is None else H+warp); gy,gx=np.gradient(H,ys[1]-ys[0],xs[1]-xs[0]); out=[]
    f=lambda F_,p:map_coordinates(F_,[(p[:,1]-ys[0])/(ys[1]-ys[0]),(p[:,0]-xs[0])/(xs[1]-xs[0])],order=1,mode='nearest')
    for z in lo+h*np.cumsum(r.uniform(.86,1.16,int((hi-lo)/h))):
        for ln in cg.lines(z):
            closed=np.allclose(ln[0],ln[-1]);
            if closed: k0=int(np.argmax(ln[:,1])); ln=np.vstack([ln[k0:-1],ln[:k0+1]])
            d=np.linalg.norm(np.diff(ln,axis=0),axis=1); Ls=d.sum()
            if Ls<minlen: continue
            step=.35*W; n=max(12,int(Ls/step)); t=np.concatenate([[0],np.cumsum(d)]); u=np.linspace(0,Ls,n); p=np.stack([np.interp(u,t,ln[:,j]) for j in (0,1)],1)
            sg=1.6 if glatt is None else (5.5 if ln[:,1].mean()<62 else glatt); p=np.stack([gaussian_filter(p[:-1,j],sg,mode='wrap') for j in (0,1)],1) if closed else np.stack([gaussian_filter(p[:,j],sg,mode='nearest') for j in (0,1)],1); p=np.vstack([p,p[:1]]) if closed else p
            T=np.gradient(p,axis=0); 
            if closed: T[0]=T[-1]=(p[1]-p[-2])/2
            T/=np.linalg.norm(T,axis=1)[:,None]+1e-9; g=np.stack([f(gx,p),f(gy,p)],1)
            # T x z = (Ty,-Tx) soll bergab zeigen (-g)
            if np.sum(T[:,1]*-g[:,0]+-T[:,0]*-g[:,1])<0: p=p[::-1]; T=-T[::-1]
            o=np.stack([T[:,1],-T[:,0]],1)                              # nach aussen
            fade=np.minimum(1,np.minimum(u,Ls-u)/(4*W)) 
            def wv(l,a):
                q=np.zeros(n)
                for _ in range(4):
                    k=np.maximum(1,round(Ls/(l*r.uniform(.7,1.6)))); q+=np.cos(u/Ls*2*np.pi*k+r.uniform(0,6.28))
                return q*a/2
            nah_=1-ss((p[:,1]-50)/40) if warp is not None else 1.; off=wv(9*W,wob*W)+wv(3.2*W,wob*.35*W)*nah_+(1-nah_)*(wv(22*W,.16*W)+abs(r.normal(0,.12*W))); le=np.radians(lean+r.normal(0,3)+wv(12*W,4.0)); dz=r.normal(0,.03*W)+wv(20*W,.05*W)
            P3=np.column_stack([p+o*(off+.20*W)[:,None],(np.full(n,z) if warp is None else z+(f(H,p)-z)*ss((p[:,1]-52)/22))+dz]); Up=np.column_stack([-o*np.sin(le)[:,None],np.cos(le)]); out.append((P3,Up,W))
    return out
pm=np.zeros((1080,1920),np.float32); pw=proj(wc); hw=(np.abs(U)@np.array([.3,0,1.])*.5+.25)*F/pw[:,2]
for k in np.where(pw[:,2]>52)[0][::4]:
    x,y,r=int(pw[k,0]),int(pw[k,1]),max(2,int(round(F/pw[k,2]*.45)))
    if 0<=x<1920 and 0<=y<1080: cv2.circle(pm,(x,y),r,float(pw[k,2]),-1)
def davor(P3,Up,W):
    b=np.zeros(len(P3),bool)
    for q in (0,.25,.5,.75,1.05):
        pr=proj(P3+Up*W*q); x,y=pr[:,0].round().astype(int),pr[:,1].round().astype(int); ok=(x>=0)&(x<1920)&(y>=0)&(y<1080); b|=ok&(pm[np.clip(y,0,1079),np.clip(x,0,1919)]>pr[:,2]+.6)
    return b
WP_=ss((Y-58)/60)*(noise(sh,46/st,91)*4.2+noise(sh,24/st,92)*1.3)
strips=[]
for P3,Up,W in contours(xs,ys,H,1.0,.80,16,21,-48,100,.10,7,warp=WP_,glatt=4.5):
    d,i=kd.query(P3[:,:2]); vorn=(P3[:,1]<weg[i,1]+.3); zg=wc[i,2]-.5*U[i,2]; 
    weg_=((d<np.where(P3[:,1]>70,1.3,3.4))&vorn&(P3[:,2]+.8>zg+.12))|(d<1.15+1.1*ss((P3[:,1]-55)/8)*(1-ss((P3[:,1]-110)/40)))|davor(P3,Up,W); fe=P3[:,1].mean()>62; m_=maximum_filter1d(weg_.astype(float),13 if fe else 41); m_=1-maximum_filter1d(1-m_,9 if fe else 31); sink=1.45*gaussian_filter(m_,2.6 if fe else 5.)
    P3=P3.copy(); P3[:,2]-=sink
    fern_=P3[:,1]>62; P3[:,2]+=sink*(~fern_); qr=proj(P3); rand_=np.zeros(len(P3),bool)
    Tq=np.gradient(P3,axis=0); vz=(np.cross(Tq,Up)*-P3).sum(1)/(np.linalg.norm(Tq,axis=1)*np.linalg.norm(P3,axis=1)+1e-9); hint=(P3[:,1]<150)&(P3[:,1]>58)&(gaussian_filter(vz,2)<.03)
    idx=np.where((sink<np.where(fern_,.75,.10))&~rand_&~hint&~((P3[:,1]>75)&(P3[:,2]<-31)))[0]
    if len(idx)<12: continue
    for seg in np.split(idx,np.where(np.diff(idx)>1)[0]+1):
        if P3[seg,1].mean()<62:
            q_=proj(P3[seg]); vi=(q_[:,0]>0)&(q_[:,0]<1920)&(q_[:,1]<1080)&(q_[:,2]>4)
            if vi.any() and 1190<q_[vi,0].mean()<1330 and 600<q_[vi,1].mean()<700: continue
            if len(seg)<46 or (vi.any() and np.ptp(q_[vi,0])<130 and q_[vi,0].max()>1500): continue
        else:
            q_=proj(P3[seg]); x_,y_=q_[:,0].mean(),q_[:,1].mean(); dx_,dy_=np.abs(np.diff(q_[:,0])).sum(),np.abs(np.diff(q_[:,1])).sum()
            if 1075<x_<1175 and 455<y_<620 and dy_>.75*dx_: continue
            if 1185<x_<1420 and 600<y_<760 and P3[seg,1].mean()<140: continue
        if len(seg)>=(12 if P3[seg,1].mean()<=62 or proj(P3[seg].mean(0))[1]<262 else 20): strips.append((P3[seg],Up[seg],W))
# --- Fernketten
def fern(P,k1,k2,LL,seed,box,st2,h,W):
    q=[];kk=[]
    for l in P:
        c=crest(l,2.5); q.append(c); q+=spurs(c,10,(-130,-50),(.35,.55),(60,140),seed)
    q=np.vstack(q); x=np.arange(box[0],box[1],st2); y=np.arange(box[2],box[3],st2); X2,Y2=np.meshgrid(x,y); s2=X2.shape
    H2=env(X2+noise(s2,60/st2,seed)*8,Y2+noise(s2,60/st2,seed+1)*8,q,np.full(len(q),k1),np.full(len(q),k2),np.full(len(q),LL)); H2+=noise(s2,30/st2,seed+2)*2.5; H2=np.maximum(H2,-60+noise(s2,90/st2,seed+3)*4); H2=gaussian_filter(H2,4/st2)
    return x,y,H2,contours(x,y,H2,h,W,16,seed,-70,150,.1,40,warp=noise(s2,120/st2,seed+7)*9,glatt=4)
f1=fern([[(-260,540,700),(-80,500,700),(60,470,700),(190,500,700),(330,520,700),(470,480,700),(620,470,700),(760,500,700)],[(1160,500,700),(1300,476,700),(1450,500,700),(1590,520,700),(1720,480,700),(1850,466,700),(1990,500,700),(2180,540,700)]],1.2,.75,60,31,(-560,560,560,800),2.0,2.8,2.2)
f2=fern([[(-300,520,1050),(-40,478,1050),(120,500,1050),(260,456,1050),(400,486,1050),(560,446,1050),(700,480,1050)],[(1220,486,1050),(1380,452,1050),(1520,484,1050),(1660,446,1050),(1800,490,1050),(1960,470,1050),(2220,520,1050)]],1.1,.7,80,41,(-860,860,880,1150),3.0,4.6,3.6)
allS=strips+f1[3]+f2[3]
P=np.vstack([a for a,_,_ in allS]); Us=np.vstack([b for _,b,_ in allS]); n=np.array([len(a) for a,_,_ in allS]); Ws=np.array([c for _,_,c in allS])
print('Streifen',len(n),'Punkte',len(P),'Laenge',sum(np.linalg.norm(np.diff(a,axis=0),axis=1).sum() for a,_,_ in allS))
zS=float(H[(Y>200)].max()); iS=np.unravel_index(np.argmax(np.where(Y>200,H,-99)),sh); pS=np.array([X[iS],Y[iS],zS]); iw=int(np.argmax(wc[:,2])); top_=wc[iw] if wc[iw,2]>zS else pS
h_=lambda m:proj(np.array([top_[0],top_[1],FLOOR+(top_[2]-FLOOR)*m/6350.]))[:2]
print('Gipfel px',proj(top_),'z',top_[2],'| 5895 m bei',h_(5895),'| 0 m bei',h_(0)); np.save('mass.npy',np.array([h_(6350),h_(5895),h_(0)]))
sf=.14; xf=np.arange(-45,62,sf); yf=np.arange(6,140,sf); XF,YF=np.meshgrid(xf,yf); Hf=map_coordinates(Hg,[(YF-ys[0])/st,(XF-xs[0])/st],order=3,mode='nearest'); Hw=gaussian_filter(Hf,1.3/sf); Hf=gaussian_filter(Hf,.38/sf)
wegd=map_coordinates(np.where(np.isfinite(dd),dd,4.),[(YF-ys[0])/st,(XF-xs[0])/st],order=1); wf=ss((wegd-1.3)/1.6); Hf=Hf*(1-wf)+Hw*wf; Hf-=.12*(1-ss((wegd-.8)/.8))
np.savez('geo.npz',xf=xf,yf=yf,Hf=Hf,Hg=Hg,beta=beta,xs=xs,ys=ys,H=H,x1=f1[0],y1=f1[1],H1=f1[2],x2=f2[0],y2=f2[1],H2=f2[2],P=P,U=Us,n=n,W=Ws,weg=wc,wegU=U,wegs=s,wegpx=proj(wc),TH=TH,LENS=LENS)
print('fertig',time.time()-T0)
