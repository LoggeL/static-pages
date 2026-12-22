"""Gemeinsame Feinoptimierung von Mittellinie und Papierrichtung (torch): glatt, wenig Hochkantbiegung, sauberer Schatten, keine Kollision."""
import sys,json,pickle,time,numpy as np,cv2,torch
import suche as S
from band import *
torch.set_num_threads(1); D=torch.float64; tt=lambda a: torch.tensor(np.asarray(a),dtype=D)
PX=123.
def soll_maske(s=.5):
    im=np.zeros((int(H0*s)*4,int(W0*s)*4),np.uint8)
    for k,g in S.glyphs().items():
        w=width(k,np.array([1e3]),2e3)[0]; l=0.; g=rs(g,400); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(g,axis=0),axis=1))]; g=g[(L>=l)&(L<=L[-1]-l)]
        nr=nrm(np.gradient(g,axis=0)); nr=np.stack([-nr[:,1],nr[:,0]],1)*w/2
        for i in range(len(g)-1): cv2.fillConvexPoly(im,((np.stack([g[i]-nr[i],g[i]+nr[i],g[i+1]+nr[i+1],g[i+1]-nr[i+1]]))*s*4*16).astype(np.int32),255,cv2.LINE_8,4)
    return cv2.resize(im,None,fx=.25,fy=.25,interpolation=cv2.INTER_AREA)/255.
M=soll_maske()
def optimiere(p,N=620,it=1500,gew={},verbose=False,start=None,lr=.02,glatt=12.):
    g=dict(bieg=1.,knick=30.,hoch=3.,dreh=1.6,dreh2=8.,raum=8.,fuell=.02,spill=.05,rand=.02,stoss=6.,ziel=2e-6,vorn=.05,duenn=.6); g.update(gew)
    if start is None:
        X,U,q,c,ii,kind,nm=S.build(p,N,coarse=N,NS=120,K=7,refine=False); nmi=nm[np.clip(np.round(ii).astype(int),0,len(nm)-1)]; sa=None
    else:
        X,U,nmi,sa=start; n0=len(X)
        if N!=n0: raise SystemExit('N')
    G=S.glyphs(); fix=np.isin(nmi,['L','R'])
    var=np.zeros(N,int); Qt,mt,off,wd,Lk={},{},{},{},{}
    names=[k for k in 'abkcdosq']; q=w2px(shadow(X))[0]
    si=np.zeros(N); st=np.zeros(N,int)-1; tb=[];mb=[];wb=[];o=0; ends=np.zeros(N,bool); lab=np.where(np.isin(nmi,['L','R']),nmi,'-').astype(object); OF={}
    for j,k in enumerate(names):
        gl=G[k]; l=0.; gl=rs(gl,2000); L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(gl,axis=0),axis=1))]; gl=gl[(L>=l)&(L<=L[-1]-l)]; L=np.r_[0,np.cumsum(np.linalg.norm(np.diff(gl,axis=0),axis=1))]
        n=int(L[-1])+1; gl=rs(gl,n); Lk[k]=(o,n); w3=on_wall(gl); tq=nrm(np.gradient(gl,axis=0)); nq=np.stack([-tq[:,1],tq[:,0]],1)
        m=np.zeros((n,3))
        for ax in range(3): e=np.eye(3)[ax]*.05; m[:,ax]=((w2px(shadow(w3+e))[0]-w2px(shadow(w3-e))[0])*nq).sum(1)/.1*W
        tb.append(w3);mb.append(m);wb.append(np.full(n,width(k,np.array([1e3]),2e3)[0]))
        I=np.where(nmi==k)[0]; qq=q[I]; LL=np.r_[0,np.cumsum(np.linalg.norm(np.diff(qq,axis=0),axis=1))]; lq=np.r_[0,np.cumsum(np.linalg.norm(np.diff(rs(G[k],2000),axis=0),axis=1))][-1]; a=LL/LL[-1]*lq-l; I=I[(a>=-1)&(a<=n)]; a=a[(a>=-1)&(a<=n)]; st[I]=j
        a=(a-a[0])/(a[-1]-a[0])*(n-1); si[I]=a+o
        if sa is not None: I=np.where(nmi==k)[0]; st[I]=j; si[I]=np.clip(sa[I],0,n-1)+o
        lab[I]=k; OF[k]=o; ends[I[0]]=ends[I[-1]]=True; o+=n
    tb=tt(np.vstack(tb));mb=tt(np.vstack(mb));wb=tt(np.concatenate(wb)); isS=st>=0; isF=fix; isL=~isS&~isF
    iS,iL=np.where(isS)[0],np.where(isL)[0]; sun=tt(SUN)
    def Qof(s): i=s.detach().floor().clamp(0,len(tb)-2).long(); f=(s-i)[:,None]; return tb[i]*(1-f)+tb[i+1]*f,mb[i]*(1-f)+mb[i+1]*f,wb[i]
    s0=tt(si[iS]); Q0,_,_=Qof(s0); t0=((Q0-tt(X[iS]))@sun)
    vs=torch.zeros(N,dtype=D,requires_grad=True); vP=torch.zeros((N,3),dtype=D,requires_grad=True); vU=torch.zeros((N,3),dtype=D,requires_grad=True); X0=tt(X); U0=tt(U)
    Lp=np.diag(np.full(N,2.))-np.diag(np.ones(N-1),1)-np.diag(np.ones(N-1),-1); Lp[0,0]=Lp[-1,-1]=1
    def kern(lam): A=np.linalg.inv(np.eye(N)+lam*Lp); return tt(A@A)
    KP=kern(glatt); KU=kern(glatt*.7); iF=np.where(isF)[0]
    df=np.min(np.abs(np.arange(N)[:,None]-iF[None]),axis=1).astype(float); dS=np.min(np.abs(np.arange(N)[:,None]-iS[None]),axis=1).astype(float)
    rF=tt(1-np.exp(-(df/6)**2))[:,None]; rS=tt(1-np.exp(-(dS/4)**2))[:,None]
    es=tt((~ends[iS]).astype(float)); stS=torch.tensor(st[iS]); sameS=(stS[1:]==stS[:-1])
    Fx=tt(isF.astype(float))[:,None]; up=tt(UP); r_,u_,f_,cam=tt(R),tt(UP),tt(FW),tt(CAM)
    def px(P): a=P-cam; z=a@f_; return torch.stack([W0/2+(a@r_)/z*F,H0/2-(a@u_)/z*F],-1)
    def sh(P): return P+sun*(-P[...,1:2]/sun[1])
    MM=torch.nn.functional.avg_pool2d(tt(M)[None,None],3,1,1)
    def aussen(p2):
        a=torch.stack([p2[...,0]/W0*2-1,p2[...,1]/H0*2-1],-1); v=torch.nn.functional.grid_sample(MM,a[None],align_corners=False,padding_mode='zeros')[0,0]
        fr=torch.sigmoid((1935-p2[...,0])/6)*torch.sigmoid((p2[...,0]+20)/6); return (1-v)*fr
    Is,Il=torch.tensor(iS),torch.tensor(iL); pairs=torch.triu_indices(N,N,offset=1)
    opt=torch.optim.Adam([dict(params=[vs],lr=lr*25),dict(params=[vP],lr=lr*1.5),dict(params=[vU],lr=lr)])
    sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda i: .1+.9*np.cos(np.pi/2*min(1,i/it))**2)
    tA=tt([OF[k]*1. for k in lab[iS]]); tE=tt([OF[k]+Lk[k][1]-1. for k in lab[iS]])
    def zust():
        s=s0+(KP@vs)[Is]*es; Q,m,w=Qof(s); dp=(KP@vP)*rF; al=(dp@sun)[:,None]*sun; P=X0+al+(dp-al)*rS; P=P.index_copy(0,Is,Q-t0[:,None]*sun+al[Is])
        T=torch.zeros_like(P); T[1:-1]=P[2:]-P[:-2]; T[0]=P[1]-P[0]; T[-1]=P[-1]-P[-2]; T=T/T.norm(dim=1,keepdim=True)
        U=(U0+(KU@vU)*rF); U=U-(U*T).sum(1,keepdim=True)*T; U=U/U.norm(dim=1,keepdim=True); return s,m,w,P,T,U
    for k in range(it):
        s,m,w,P,T,U=zust(); dP=(P[1:]-P[:-1])*PX; ln=dP.norm(dim=1); h=ln.mean().detach(); E={}
        E['raum']=(((ln[1:]-ln[:-1])/h)**2).sum()+((ln/h-1)**2).sum()*.05
        ds=s[1:]-s[:-1]; E['raum']=E['raum']+ (torch.relu(.02-ds[sameS])**2).sum()*.3
        dT=(T[1:]-T[:-1]); kv=dT/ln[:,None]; ka=kv.norm(dim=1); Um=(U[1:]+U[:-1])/2; ke=(kv*Um).sum(1).abs(); dl=ln/PX
        E['bieg']=((ka*60)**2*dl).sum(); E['knick']=(torch.relu(ka*48-1)**2*dl).sum()
        E['hoch']=((ke*110)**2*dl).sum()+(torch.relu(ke*80-1)**2*dl).sum()*10+(torch.relu(ke*52-1)**2*dl).sum()*150
        Nn=torch.cross(T,U,dim=1); tw=((U[1:]-U[:-1])*(Nn[1:]+Nn[:-1])/2).sum(1)/ln; E['dreh']=((tw*70)**2*dl).sum(); E['dreh2']=(((tw[1:]-tw[:-1])*70)**2).sum()+(torch.relu(tw.abs()*50-1)**2*dl).sum()*2
        ww=(m*U[Is]).sum(1).abs(); wt=torch.zeros_like(s); 
        dq=torch.zeros_like(s); dq[:-1]=dq[:-1]+torch.where(sameS,ds,torch.zeros_like(ds))/2; dq[1:]=dq[1:]+torch.where(sameS,ds,torch.zeros_like(ds))/2
        rand_=torch.clamp(torch.minimum(s-tA,tE-s)/14,0,1)*.9+.1; E['fuell']=(torch.relu(w-ww)**2*dq*rand_).sum()/40+ (torch.relu(ww-w-1)**2*dq).sum()/40
        # Überlauf: projizierte Fläche mal ausserhalb der Glyphe
        SP=sh(P); vv=tt([-.49,-.25,0,.25,.49])*W; cr=torch.stack([px(sh(P+U*v)) for v in vv],1); a=aussen(cr); a=(a[1:]+a[:-1])/2
        pr=px(SP); dd=pr[1:]-pr[:-1]; eU=cr[:,-1]-cr[:,0]; eU=(eU[1:]+eU[:-1])/2; fl=(dd[:,0]*eU[:,1]-dd[:,1]*eU[:,0]); fl=torch.sqrt(fl**2+.25)-.5
        E['spill']=(fl*a.mean(1)).sum()/20
        A,B=px(P-U*W/2),px(P+U*W/2); nf=tt((~isF).astype(float)); e=0
        for pp in (A,B):
            x,y=pp[:,0],pp[:,1]
            wl=torch.sigmoid((500-x)/8); wr=torch.sigmoid((1050-x)/8); wo=torch.sigmoid((y-60)/4)*torch.sigmoid((594-y)/4)
            e=e+(wl*torch.relu(402-y)+(1-wl)*torch.relu(258-y)+wr*torch.relu(y-662)+(1-wr)*torch.relu(y-684)+wo*torch.relu(x-908)+torch.relu(40-x))@nf
        E['rand']=e
        if k%3==0 or k==0:
            with torch.no_grad(): dm=torch.cdist(P,P)*PX; sepi=torch.abs(torch.arange(N)[:,None]-torch.arange(N)[None])*h; I,J=torch.where((dm<78)&(sepi>200)&(torch.arange(N)[:,None]<torch.arange(N)[None]))
        E['stoss']=(torch.relu(1-(P[I]-P[J]).norm(dim=1)*PX/72)**2).sum()*float(h)/13 if len(I) else torch.zeros((),dtype=D)
        dx=(px(P)-px(X0))[:,0]; E['ziel']=(dx**2).sum()
        vw=cam-P; vw=vw/vw.norm(dim=1,keepdim=True); nv=(Nn*vw).sum(1); nl=-(Nn@sun); E['vorn']=(torch.relu(-nv)+.6*torch.relu(nv)*torch.sigmoid(-nl*8)).sum(); E['duenn']=(torch.relu(.3-nv.abs())/.3).sum()
        L=sum(g[a]*b for a,b in E.items()); opt.zero_grad(); L.backward(); opt.step(); sch.step()
        if verbose and (k%300==0 or k==it-1): print(k,round(float(L.detach()),2),{a:round(float(g[a]*b.detach()),2) for a,b in E.items()},'h',round(float(h),1))
    with torch.no_grad(): s,m,w,P,T,U=zust()
    s=s.numpy(); so=np.zeros(N); so[iS]=s-np.array([OF[k] for k in lab[iS]]); return P.numpy(),U.numpy(),float(L.detach()),lab,so
def verfeinern(z,N):
    from scipy.interpolate import CubicSpline
    P,U,L,lab,so=z; n=len(P); j=np.linspace(0,n-1,N); r=np.clip(np.round(j).astype(int),0,n-1); la=lab[r]; s2=np.zeros(N)
    for k in 'abkcdosq':
        I=np.where(lab==k)[0]; J=np.where((j>=I[0]-1e-9)&(j<=I[-1]+1e-9))[0]; R_=np.where(la==k)[0]; la[R_]='-'; la[J]=k; v=np.interp(j[J],I,so[I]); v=(v-v[0])/(v[-1]-v[0])*so[I[-1]]; s2[J]=v
    X=CubicSpline(np.arange(n),P)(j); V=nrm(CubicSpline(np.arange(n),U)(j)); return X,V,la,s2
def dicht(P,U,n=3600):
    from scipy.interpolate import CubicSpline
    i=np.arange(len(P)); j=np.linspace(0,len(P)-1,n*2); X=CubicSpline(i,P)(j); V=CubicSpline(i,U)(j); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]; t=np.linspace(0,s[-1],n); jj=np.interp(t,s,j)
    X=CubicSpline(i,P)(jj); V=CubicSpline(i,U)(jj); T=nrm(np.gradient(X,axis=0)); return X,nrm(V-(V*T).sum(1)[:,None]*T)
