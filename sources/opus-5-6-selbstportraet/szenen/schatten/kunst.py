"""Band als Schattenkunst: Aufbau (kleinste Biegeenergie), Papierrichtung (Viterbi), gemeinsame Feinoptimierung (torch)."""
import sys,json,pickle,time,numpy as np,cv2,torch
import scipy.sparse as sp, scipy.sparse.linalg as sl
from scipy.interpolate import CubicSpline
from scipy.ndimage import map_coordinates,gaussian_filter1d as gf
from kg import *
torch.set_num_threads(2); D=torch.float64; tt=lambda a: torch.tensor(np.asarray(a),dtype=D)
M=maske(.5); SEQ=[('a','b'),('k',),('c','d'),('o',),('s',),('q',)]
BOX=(1128,1535,476,812)    # Knäuelbereich im Bild
smst=lambda x: (lambda x: x*x*x*(x*(6*x-15)+10))(np.clip(x,0,1))
def tabelle():
    T={}
    for k,g in glyphs().items():
        n=int(np.linalg.norm(np.diff(g,axis=0),axis=1).sum())+1; g=rs(g,n); w3=on_wall(g); tq=nrm(np.gradient(g,axis=0)); nq=np.stack([-tq[:,1],tq[:,0]],1); T[k]=(w3,g,nq,tq,BREITE[k],n)
    return T
TAB=tabelle()
# ---------------- Aufbau ----------------
def pfad(names,n,r=90.,w=80.):
    p=[TAB[k][1] for k in names]; Ls=[len(a)-1. for a in p]; r0=min(r,Ls[0]*.55); r1=min(r,Ls[-1]*.55)
    kn=np.r_[0,r0,r0+np.cumsum(Ls)]; tot=kn[-1]+r1; lam=np.linspace(0,tot,8000); turn=kn[1:]
    v=np.sqrt(np.minimum(1,(np.abs(lam[:,None]-turn[None]).min(1)+.02)/w)); u=np.r_[0,np.cumsum((1/v[1:]+1/v[:-1])/2*np.diff(lam))]; u/=u[-1]; ut=np.interp(turn,lam,u)
    it=np.round(ut*(n-1)).astype(int); la=np.interp(np.interp(np.arange(n),np.r_[0,it,n-1],np.r_[0,ut,1]),u,lam); Q=np.zeros((n,2)); lab=np.array(['-']*n,object); i=np.arange(n)
    f=lambda a,s: np.stack([np.interp(s,np.arange(len(a)),a[:,j]) for j in range(2)],1)
    m=i<it[0]; Q[m]=f(p[0],r0-la[m]); m=i>it[-1]; Q[m]=f(p[-1],Ls[-1]-(la[m]-kn[-1]))
    for j,k in enumerate(names):
        m=(i>=it[j])&(i<=it[j+1]) if j==0 else (i>it[j])&(i<=it[j+1]); Q[m]=f(p[j],la[m]-kn[j+1]); lab[m]=k
    return Q,lab,ut
def mu2rho(Qw,mu):
    """Bildmaßstab mu (Abstand vom Lampenort im Bild relativ zum Schatten) -> Länge entlang des Strahls"""
    # tau = mu*r, r=RL+tau(1-RL)  -> tau = mu RL/(1-mu(1-RL))
    tau=mu*RL/(1-mu*(1-RL)); return tau*np.linalg.norm(Qw-LAMPE,axis=-1)
def loese_linear(segs,step,wsoft):
    kind=[];base=[];e=[];tar=[];lab=[]
    for s in segs:
        if s[0]=='fix':
            for p in s[1]: kind.append(0);base.append(p);e.append(np.zeros(3));tar.append(None);lab.append(s[2])
        elif s[0]=='roh':
            Qw=on_wall(s[2]); ee=nrm(Qw-LAMPE); n=len(Qw); T={int(round(f*(n-1))):x for f,x in s[3]}
            for i in range(n): kind.append(1);base.append(LAMPE);e.append(ee[i]);lab.append(s[1][i]);tar.append(float(mu2rho(Qw[i],T[i])) if i in T else None)
        else:
            n=max(5,int(s[2]/step)); T={int(round((j+1)/(len(s[1])+1)*(n-1))):w for j,w in enumerate(s[1])}
            for i in range(n): kind.append(2);base.append(np.zeros(3));e.append(np.zeros(3));lab.append('-');tar.append(px2w([T[i][:2]],[T[i][2]*DW])[0] if i in T else None)
    N=len(kind); off=np.zeros(N,int); m=0
    for i in range(N): off[i]=m; m+=(0,1,3)[kind[i]]
    r_,c_,v_,b_=[],[],[],[]; row=0
    def add(terms,rhs,w):
        nonlocal row
        for ax in range(3):
            c=rhs[ax]
            for i,a in terms:
                if kind[i]<2: c-=a*base[i][ax]
                if kind[i]==1: r_.append(row);c_.append(off[i]);v_.append(a*e[i][ax]*w)
                if kind[i]==2: r_.append(row);c_.append(off[i]+ax);v_.append(a*w)
            b_.append(c*w); row+=1
    z=np.zeros(3)
    for i in range(1,N-1): add([(i-1,1),(i,-2),(i+1,1)],z,1.)
    for i in range(1,N-2): add([(i-1,-1),(i,3),(i+1,-3),(i+2,1)],z,2.)
    for i in range(N):
        if tar[i] is None: continue
        if kind[i]==1: r_.append(row);c_.append(off[i]);v_.append(wsoft);b_.append(tar[i]*wsoft);row+=1
        else: add([(i,1)],tar[i],wsoft)
    A=sp.csr_matrix((v_,(r_,c_)),shape=(row,m)); x=sl.spsolve((A.T@A+1e-14*sp.eye(m)).tocsc(),A.T@np.array(b_)); P=np.array(base,float)
    for i in range(N):
        if kind[i]==1: P[i]=LAMPE+x[off[i]]*e[i]
        if kind[i]==2: P[i]=x[off[i]:off[i]+3]
    return P,np.array(lab,object)
def rlinie(x):
    """Tiefe der geraden Bandstrecke über x (Bild): vorn an der Kante, leicht zurück zum Knäuel"""
    return RS+.012*smst(np.minimum(x-60,1860-x)/900)
def anfang(p,N,step=13.,it=3):
    xl=np.arange(-60,p.get('xl',1010),12); xr=np.arange(p.get('xr',1625),1985,12); L0=px2w(np.stack([xl,0*xl+YK],1),rlinie(xl)*DW); R0=px2w(np.stack([xr,0*xr+YK],1),rlinie(xr)*DW)
    st=step/PX*1.; l=[p['l0']]+list(p['l'])+[p['l1']]; nn=[int(sum(TAB[k][5] for k in s)*.2*1.55*1.7/step)+16 for s in SEQ]
    for j in range(it):
        segs=[('fix',L0,'L'),('link',p['way0'],l[0])]
        for i,s in enumerate(SEQ):
            Q,lab,ut=pfad(s,max(20,nn[i])); x=p['x'][i]; fr=[ut[0],(ut[0]+ut[1])/2,ut[1],(ut[1]+ut[2])/2,ut[2]] if len(s)==2 else ([ut[0],(ut[0]+ut[1])/2,ut[1]] if len(x)==3 else [ut[0],ut[1]] if len(x)==2 else [.5])
            segs+=[('roh',lab,Q,list(zip(fr,x))),('link',p['way'][i] if i<5 else p['way1'],l[i+1])]
        segs.append(('fix',R0,'R')); P,lab=loese_linear(segs,step,p.get('w',.03)); g=np.r_[0,np.cumsum([len(s[1]) if s[0]=='fix' else (len(s[2]) if s[0]=='roh' else max(5,int(s[2]/step))) for s in segs])]
        if j==it-1: break
        d=np.r_[np.linalg.norm(np.diff(P,axis=0),axis=1),0]*PX; L=[d[g[i]:g[i+1]].sum() for i in range(len(segs))]
        l=[.35*a+.65*max(60,L[1+2*i]) for i,a in enumerate(l)]; nn=[int(.3*nn[i]+.7*L[2+2*i]/step) for i in range(len(SEQ))]
    # gleichmäßig neu abtasten
    f=CubicSpline(np.arange(len(P)),P); jj=neu_index(P,lab,N); X=f(jj); la=lab[np.clip(np.round(jj).astype(int),0,len(P)-1)]; so=np.zeros(N); q=w2px(shadow(X))[0]
    for k in 'abkcdosq':
        I=np.where(la==k)[0]; a=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q[I],axis=0),axis=1))]; so[I]=a/max(a[-1],1e-6)*(TAB[k][5]-1)
    return X,la,so,breite(X,la)
def breite(X,la):
    """Bandbreite je Punkt: 80 px an der Kante, läuft auf das Knäuelmaß zusammen"""
    x=w2px(X)[0][:,0]; n=len(X); i0=np.where(la=='a')[0][0]; i1=np.where(la=='q')[0][-1]; f=np.zeros(n); a=np.arange(n); L=a<=i0; R_=a>=i1
    L&=np.minimum.accumulate(np.where(a<=i0,1,0))>0; mL=np.maximum.accumulate(np.where(L,x,-1e9)); f[L]=1-smst((mL[L]-180)/840); mR=np.minimum.accumulate(np.where(R_,x,1e9)[::-1])[::-1]; mR=np.minimum.accumulate(np.where(R_,x,-1e9)[::-1])[::-1] if False else np.minimum.accumulate(np.where(R_,x,1e9)[::-1])[::-1]
    f[R_]=1-smst((1840-mR[R_])/300); return WK+(WS-WK)*gf(f,3)
# ---------------- Papierrichtung ----------------
def rmf(X,T,u0):
    n=len(X); A=np.zeros((n,3)); A[0]=nrm(u0-(u0@T[0])*T[0])
    for i in range(n-1):
        v=X[i+1]-X[i]; c=v@v+1e-15; r=A[i]-2/c*(v@A[i])*v; t=T[i]-2/c*(v@T[i])*v; w=T[i+1]-t; c2=w@w+1e-15; A[i+1]=r-2/c2*(w@r)*w
    A=nrm(A-(A*T).sum(1)[:,None]*T); return A,np.cross(T,A)
VV=np.array([-.49,-.33,-.165,0,.165,.33,.49])
def kosten(P,U,Wi,lab,so,g):
    N,NS=U.shape[:2]; q=w2px(shadow(P))[0]; dd=np.gradient(q,axis=0); Tn=nrm(np.gradient(P,axis=0)); ds=np.linalg.norm(np.gradient(P,axis=0),axis=1)*PX
    pp=(P[:,None,None]+U[:,:,None]*(VV[None,:]*Wi[:,None])[:,None,:,None]).reshape(-1,3); cr=w2px(shadow(pp))[0].reshape(N,NS,len(VV),2); vorn=(pp[:,1]-LAMPE[1]>.05).reshape(N,NS,len(VV))
    mk=map_coordinates(M,[cr[...,1]*.5-.25,cr[...,0]*.5-.25],order=1,cval=0.); fr=vorn&(cr[...,0]<1935)&(cr[...,0]>-15)&(cr[...,1]<1090)&(cr[...,1]>-10); aus=((1-mk)*fr).mean(2)
    eU=cr[:,:,-1]-cr[:,:,0]; ar=np.abs(dd[:,None,0]*eU[...,1]-dd[:,None,1]*eU[...,0]); ar=np.minimum(ar,4e4); spi=ar*aus/20; fu=np.zeros((N,NS)); ka=np.zeros((N,NS))
    for k,(w3,_,nq,tq,w,n) in TAB.items():
        I=np.where(lab==k)[0]; i=np.clip(so[I].round().astype(int),0,n-1); ed=eU[I]/.98; ww=np.abs((ed*nq[i][:,None]).sum(2)); sk=(ed*tq[i][:,None]).sum(2); dq=np.gradient(so[I])[:,None]; en=np.exp(-(np.minimum(so[I],n-1-so[I])/22)**2)[:,None]
        fu[I]=(ww-w)**2/(1+np.abs(ww-w)/60)*(dq+.6)/60; ka[I]=sk**2/(1+np.abs(sk)/80)*en/60*(dq+.6)
    kv=np.gradient(Tn,axis=0)/ds[:,None]; ke=np.abs((kv[:,None]*U).sum(2)); dl=ds[:,None]/123; ws=(Wi/WK)[:,None]
    ho=((ke*110)**2+10*np.maximum(ke*80*ws-1,0)**2+150*np.maximum(ke*52*ws-1,0)**2)*dl
    v=nrm(CAM-P); Nn=np.cross(np.broadcast_to(Tn[:,None],U.shape),U); nv=(Nn*v[:,None]).sum(2); li=nrm(LAMPE-P); nl=(Nn*li[:,None]).sum(2); vo=(np.maximum(-nv,0)+.6*np.maximum(nv,0)/(1+np.exp(np.clip(nl*8,-50,50))))*dl*8; du=np.maximum(.3-np.abs(nv),0)/.3*dl*8
    return g['spill']*spi+g['fuell']*fu+g['kappe']*ka+g['hoch']*ho+g['vorn']*vo+g['duenn']*du,dict(spill=spi,fuell=fu,kappe=ka)
G0=dict(bieg=1.,knick=30.,hoch=3.,dreh=1.6,dreh2=8.,raum=8.,fuell=.3,kappe=.3,spill=.3,rand=.08,stoss=6.,vorn=.12,duenn=.1,flach=.5,ziel=.12,text=1.,band=1.,weit=1.,lampe=10.)
def wende(z,gew={},NS=180,K=10):
    P,U,L,lab,so,Wi=z; g=dict(G0,hoch=1.,dreh=.8,vorn=.06,duenn=.05); g.update(gew); N=len(P); Tn=nrm(np.gradient(P,axis=0)); A,B=rmf(P,Tn,UP); ps=np.arange(NS)*2*np.pi/NS
    Us=np.cos(ps)[None,:,None]*A[:,None]+np.sin(ps)[None,:,None]*B[:,None]; C,_=kosten(P,Us,Wi,lab,so,g); fix=np.isin(lab,['L','R']); C=np.where(fix[:,None],1e4*(1-(Us*UP).sum(2)),C)
    ds=np.linalg.norm(np.diff(P,axis=0),axis=1)*PX; dl=2*np.pi/NS; ks=np.arange(-K,K+1); J=(np.arange(NS)[:,None]+ks)%NS; V=C[0].copy(); bk=np.zeros((N,NS),int); r=np.arange(NS)
    for i in range(1,N):
        tw=np.abs(ks*dl)/ds[i-1]; Mx=V[J]+(g['dreh']*(tw*70)**2+16*np.maximum(tw*50-1,0)**2)*ds[i-1]/123; a=Mx.argmin(1); bk[i]=J[r,a]; V=Mx[r,a]+C[i]
    j=int(V.argmin()); pa=np.zeros(N,int)
    for i in range(N-1,-1,-1): pa[i]=j; j=bk[i,j]
    psi=gf(np.unwrap(pa*dl),1.5); return (P,np.cos(psi)[:,None]*A+np.sin(psi)[:,None]*B,float(V.min()),lab,so,Wi)
def bericht(z,txt=''):
    P,U,L,lab,so,Wi=z; _,t=kosten(P,U[:,None],Wi,lab,so,G0); seg=np.r_[0,np.where(lab[1:]!=lab[:-1])[0]+1,len(lab)]; print(txt,'Überlauf px²',round(t['spill'].sum()*20),'Breite',round(t['fuell'].sum(),1),'Kappen',round(t['kappe'].sum(),1),' | '.join(f"{lab[a]}{a}-{b} {t['spill'][a:b].sum()*20:.0f}/{t['fuell'][a:b].sum():.1f}/{t['kappe'][a:b].sum():.1f}" for a,b in zip(seg[:-1],seg[1:])))
# ---------------- Feinoptimierung ----------------
MM=torch.nn.functional.avg_pool2d(tt(M)[None,None],3,1,1)
def optimiere(z,it=500,gew={},lr=.03,glatt=None,verbose=False,box=BOX):
    gew=dict(gew); gf_=gew.pop('_glatt',1.); lr=gew.pop('_lr',lr); g=dict(G0); g.update(gew); X,U,_,lab,so,Wi=z; N=len(X); X0,U0,W_=tt(X),tt(U),tt(Wi); isF=np.isin(lab,['L','R']); isS=np.isin(lab,list(TAB)); iS=np.where(isS)[0]; Is=torch.tensor(iS)
    OF={};o=0;tb=[];nb=[];qb=[];wb=[]
    for k,(w3,_,nq,tq,w,n) in TAB.items(): OF[k]=o; o+=n; tb.append(w3);nb.append(nq);qb.append(tq);wb.append(np.full(n,w))
    tb,nb,qb,wb=[tt(np.concatenate(a)) for a in (tb,nb,qb,wb)]; lk=lab[iS]; s0=tt(so[iS]+np.array([OF[k] for k in lk])); tA=tt([OF[k]*1. for k in lk]); tE=tt([OF[k]+TAB[k][5]-1. for k in lk]); same=torch.tensor(lk[1:]==lk[:-1])
    en0=np.zeros(len(iS),bool); en0[0]=en0[-1]=True; c=np.where(lk[1:]!=lk[:-1])[0]; en0[c]=en0[c+1]=True; es=tt((~en0).astype(float)); La=tt(LAMPE)
    def Qof(s): i=s.detach().floor().clamp(0,len(tb)-2).long(); f=(s-i)[:,None]; return tb[i]*(1-f)+tb[i+1]*f,nb[i],qb[i],wb[i]
    grp=[np.where(lk==k)[0] for k in TAB]; idx=torch.tensor(np.concatenate([np.full(len(I)-1,j) for j,I in enumerate(grp)])); I1=torch.tensor(np.concatenate([I[1:] for I in grp])); I0=torch.tensor(np.concatenate([I[:-1] for I in grp])); inc0=(s0[I1]-s0[I0]).clamp(min=.4); Lg=tt([TAB[k][5]-1. for k in TAB]); Og=tt([OF[k]*1. for k in TAB])
    def monoton(wv):
        inc=inc0*torch.exp(torch.tanh((wv[I1]+wv[I0])/2)*1.6); tot=torch.zeros(len(grp),dtype=D).index_add(0,idx,inc); c=torch.cumsum(inc/tot[idx]*Lg[idx],0); vor=torch.cumsum(torch.cat([torch.zeros(1,dtype=D),Lg]),0)[:-1]; return Og.new_zeros(len(lk)).index_copy(0,Is0,Og).index_copy(0,I1,c-vor[idx]+Og[idx])
    Is0=torch.tensor(np.array([I[0] for I in grp]))
    s0=monoton(torch.zeros(len(lk),dtype=D)); Q0=Qof(s0)[0]; rho0=(X0[Is]-La).norm(dim=1); glatt=(glatt or 12*(N/620)**2)*gf_
    Lp=np.diag(np.full(N,2.))-np.diag(np.ones(N-1),1)-np.diag(np.ones(N-1),-1); Lp[0,0]=Lp[-1,-1]=1
    def kern(lam): A=np.linalg.inv(np.eye(N)+lam*Lp); return tt(A@A)
    KP,KU=kern(glatt),kern(glatt*.6); iF=np.where(isF)[0]; a=np.arange(N); df=np.abs(a[:,None]-iF[None]).min(1).astype(float); dS=np.abs(a[:,None]-iS[None]).min(1).astype(float); rF=tt(1-np.exp(-(df/6)**2))[:,None]; rS=tt(1-np.exp(-(dS/4)**2))[:,None]
    Fx=tt(isF*1.); up,cam=tt(UP),tt(CAM); vs=torch.zeros(N,dtype=D,requires_grad=True); vP=torch.zeros((N,3),dtype=D,requires_grad=True); vU=torch.zeros((N,3),dtype=D,requires_grad=True)
    def px(P): d=P-cam; return torch.stack([W0/2+d[...,0]/d[...,1]*F,H0/2-d[...,2]/d[...,1]*F],-1)
    def sh(P): d=P-La; return La+d*(-La[1]/d[...,1:2].clamp(min=.02))
    def aussen(p2,vor):
        q=torch.stack([p2[...,0]/W0*2-1,p2[...,1]/H0*2-1],-1); v=torch.nn.functional.grid_sample(MM,q[None],align_corners=False,padding_mode='zeros')[0,0]
        x,y=p2[...,0],p2[...,1]; sg=torch.sigmoid; return ((1-v)*sg((1940-x)/8)*sg((x+20)/8)*sg((1095-y)/8)*sg((y+15)/8))*vor
    opt=torch.optim.Adam([dict(params=[vs],lr=lr*4),dict(params=[vP],lr=lr*.9),dict(params=[vU],lr=lr)]); sch=torch.optim.lr_scheduler.LambdaLR(opt,lambda i: .08+.92*np.cos(np.pi/2*min(1,i/it))**2); vv=tt(VV); eX=torch.nn.functional.normalize(X0-La,dim=1); lauf=tt((~isF).astype(float))
    # gerade Anläufe ausserhalb der Box sollen flach bleiben
    def zust():
        s=monoton((KP@vs)[Is]); Q,nq,tq,w=Qof(s); dp=(KP@vP)*rF; al=(dp*eX).sum(1,keepdim=True); P=X0+al*eX+(dp-al*eX)*rS; e=torch.nn.functional.normalize(Q-La,dim=1); P=P.index_copy(0,Is,La+e*(rho0+al[Is,0])[:,None])
        T=torch.zeros_like(P); T[1:-1]=P[2:]-P[:-2]; T[0]=P[1]-P[0]; T[-1]=P[-1]-P[-2]; T=torch.nn.functional.normalize(T,dim=1); U=U0+(KU@vU)*rF; U=U-(U*T).sum(1,keepdim=True)*T; return s,nq,tq,w,P,T,torch.nn.functional.normalize(U,dim=1),(P[Is]-La).norm(dim=1)
    gi=torch.tensor(np.array([list(TAB).index(k) for k in lk])); vz0=None; rhoZ=rho0.clone(); ws=W_/WK; wm=(ws[1:]+ws[:-1])/2; h0=tt(np.linalg.norm(np.diff(X,axis=0),axis=1)*PX); h0=h0*1.
    for k in range(it):
        s,nq,tq,w,P,T,U,rho_=zust(); dP=(P[1:]-P[:-1])*PX; ln=dP.norm(dim=1); rl=ln/h0; hm=rl.mean().detach(); sm=torch.cat([torch.zeros(1,dtype=D),ln.detach().cumsum(0)]); lp=torch.nn.functional.pad(ln.detach(),(0,1),value=1.); E={}
        ds=s[1:]-s[:-1]; dsS=torch.where(same,ds,torch.zeros_like(ds)); E['raum']=(((rl[1:]-rl[:-1])/hm)**2).sum()+((rl/hm-1)**2).sum()*.05
        dT=T[1:]-T[:-1]; kv=dT/ln[:,None]; ka=kv.norm(dim=1); Um=(U[1:]+U[:-1])/2; ke=(kv*Um).sum(1).abs(); dl=ln/123
        E['bieg']=((ka*60)**2*dl).sum(); E['knick']=(torch.relu(ka*48-1)**2*dl).sum(); E['hoch']=((ke*110)**2*dl).sum()+(torch.relu(ke*80*wm-1)**2*dl).sum()*10+(torch.relu(ke*52*wm-1)**2*dl).sum()*150
        Nn=torch.cross(T,U,dim=1); tw=((U[1:]-U[:-1])*(Nn[1:]+Nn[:-1])/2).sum(1)/ln; E['dreh']=((tw*70)**2*dl).sum(); E['dreh2']=(((tw[1:]-tw[:-1])*70)**2).sum()+(torch.relu(tw.abs()*50-1)**2*dl).sum()*2
        dq=torch.nn.functional.pad(dsS,(0,1))/2+torch.nn.functional.pad(dsS,(1,0))/2
        PV=P[:,None]+U[:,None]*(vv[None]*W_[:,None])[:,:,None]; vor=torch.sigmoid((PV[...,1]-La[1]-.03)/.03); cr=px(sh(PV)); eU=(cr[:,-1]-cr[:,0]); ed=eU[Is]/.98; ww=(ed*nq).sum(1); vzk=vz0 if vz0 is not None else torch.sign(torch.zeros(len(grp),dtype=D).index_add(0,gi,ww.detach()))[gi]; vz0=vzk; ww=ww*vzk; sk=(ed*tq).sum(1); en=torch.exp(-(torch.minimum(s-tA,tE-s)/22)**2)
        E['fuell']=((ww-w)**2/(1+(ww-w).abs()/60)*(dq+.6)).sum()/60; E['kappe']=(sk**2/(1+sk.abs()/80)*en*(dq+.6)).sum()/60
        a=aussen(cr,vor); a=(a[1:]+a[:-1])/2; pr=cr[:,3]; dd=pr[1:]-pr[:-1]; eM=(eU[1:]+eU[:-1])/2; fl=dd[:,0]*eM[:,1]-dd[:,1]*eM[:,0]; fl=(torch.sqrt(fl**2+1.)-1.); fl=fl/(1+fl/1.5e4); ddj=cr[1:]-cr[:-1]; fj=ddj[...,0]*eM[:,None,1]-ddj[...,1]*eM[:,None,0]; fj=torch.sqrt(fj**2+1.)-1.; fj=fj/(1+fj/1.5e4); my=(cr[1:,:,1]+cr[:-1,:,1])/2; tx=1+40.*torch.sigmoid((my-800)/10)*torch.sigmoid((1050-my)/10); E['spill']=(fj*a*tx).mean(1).sum()/20; rv=(PV[...,1]+DW)/DW; bx,by=cr[...,0],cr[...,1]; b_=torch.sigmoid((by-985)/15)*torch.sigmoid((1345-by)/15)*(torch.sigmoid((-20-bx)/20)+torch.sigmoid((bx-1960)/20))*vor*torch.sigmoid((.546-rv)/.003); b_=b_[1:]+b_[:-1]; E['lampe']=(torch.relu(1-(PV-La).norm(dim=2)*PX/140)**2).mean(1).mul(lp).sum()*2.; E['band']=(fl*b_.mean(1)).sum()/200; tau=((P[Is,1]+DW)/DW-RL)/(1-RL); mu=tau/((P[Is,1]+DW)/DW); E['weit']=((torch.relu(mu-.205)/.02)**2*lp[Is]/123).sum()*4
        pm=(pr[1:]+pr[:-1])/2; sg=torch.sigmoid; E['text']=((dd**2).sum(1)+1e-6).sqrt().mul(sg((pm[:,1]-828)/12)*sg((1035-pm[:,1])/12)*sg((pm[:,0]-60)/12)*sg((1860-pm[:,0])/12)*(vor[1:,3]+vor[:-1,3])/2).clamp(max=400).sum()/10
        A,B=px(P-U*W_[:,None]/2),px(P+U*W_[:,None]/2); e=0; sg=torch.sigmoid
        for pp in (A,B):
            x,y=pp[:,0],pp[:,1]; inn=sg((x-1080)/10)*sg((1580-x)/10); e=e+((1-inn)*(torch.relu(718-y)+torch.relu(y-803))+inn*(torch.relu(box[2]-y)+torch.relu(y-box[3]))+sg((730-y)/6)*(torch.relu(box[0]-x)+torch.relu(x-box[1])))@lauf
        E['rand']=e
        if k%4==0:
            with torch.no_grad(): dm=torch.cdist(P,P)*PX; se=torch.abs(sm[:,None]-sm[None]); I,J=torch.where((dm<80)&(se>200)&(torch.arange(N)[:,None]<torch.arange(N)[None]))
        E['stoss']=(torch.relu(1-(P[I]-P[J]).norm(dim=1)*PX/74)**2).sum()*float(lp.median())/13 if len(I) else torch.zeros((),dtype=D)
        v=torch.nn.functional.normalize(cam-P,dim=1); l=torch.nn.functional.normalize(La-P,dim=1); nv=(Nn*v).sum(1); nl=(Nn*l).sum(1); dn=lauf*lp/123*8; E['vorn']=((torch.relu(-nv)+.6*torch.relu(nv)*sg(-nl*8))*dn).sum(); E['duenn']=(torch.relu(.3-nv.abs())/.3*dn).sum()
        E['ziel']=(((rho_-rhoZ)/.8)**2*lp[Is]/13).sum(); xx=px(P); aussn=(sg((1090-xx[:,0])/12)+sg((xx[:,0]-1565)/12))*lauf; E['flach']=((U@up-1)**2*aussn).sum()*20
        Lo=sum(g[a]*b for a,b in E.items()); opt.zero_grad(); Lo.backward(); opt.step(); sch.step()
        if verbose and (k%250==0 or k==it-1): print(k,round(float(Lo.detach()),1),{a:round(float(g[a]*b.detach()),1) for a,b in E.items()},'h',round(float(lp.median()),1),flush=True)
    with torch.no_grad(): s,nq,tq,w,P,T,U,_=zust()
    so2=np.zeros(N); so2[iS]=s.numpy()-np.array([OF[k] for k in lk]); return P.numpy(),U.numpy(),float(Lo.detach()),lab,so2,Wi
def dichte(X,lab,strich=1.,frei=.36,gerade=.13):
    d=np.where(np.isin(lab,list(TAB)),strich,np.where(lab=='-',frei,gerade)); x=w2px(X)[0][:,0]; d=np.where((lab=='-')&((x<1040)|(x>1600)),gerade*1.5,d); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]*PX
    t=np.linspace(0,s[-1],int(s[-1]/4)); iS_=np.isin(lab,list(TAB)); en=[I[j] for k in TAB for I in [np.where(lab==k)[0]] if len(I) for j in (0,-1)]; g=gf(np.interp(t,s,d.astype(float)),14); g=np.maximum(g,np.interp(t,s,d.astype(float))); KAPP=3.5
    for e in set(en): g=g+KAPP*np.exp(-((t-s[e])/140)**2)
    return s,t,g
def neu_index(X,lab,N):
    s,t,g=dichte(X,lab); c=np.r_[0,np.cumsum((g[1:]+g[:-1])/2*np.diff(t))]; return np.interp(np.interp(np.linspace(0,c[-1],N),c,t),s,np.arange(len(X)))
def verfeinern(z,N):
    P,U,L,lab,so,Wi=z; n=len(P); j=neu_index(P,lab,N); la=lab[np.clip(np.round(j).astype(int),0,n-1)].copy(); s2=np.zeros(N)
    for k in TAB: la[la==k]='-'
    for k in TAB:
        I=np.where(lab==k)[0]; J=np.where((j>=I[0]-1e-9)&(j<=I[-1]+1e-9))[0]; la[J]=k; v=np.interp(j[J],I,so[I]); s2[J]=(v-v[0])/(v[-1]-v[0])*(TAB[k][5]-1)
    return CubicSpline(np.arange(n),P)(j),nrm(CubicSpline(np.arange(n),U)(j)),L,la,s2,np.interp(j,np.arange(n),Wi)
def dicht(z,n=5000):
    P,U,Wi=z[0],z[1],z[5]; i=np.arange(len(P)); j=np.linspace(0,len(P)-1,n*2); X=CubicSpline(i,P)(j); s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]; jj=np.interp(np.linspace(0,s[-1],n),s,j)
    X=CubicSpline(i,P)(jj); V=CubicSpline(i,U)(jj); T=nrm(np.gradient(X,axis=0)); return X,nrm(V-(V*T).sum(1)[:,None]*T),np.interp(jj,i,Wi)
def vorschau(X,V,Wi,s=.5,L=None,every=2,box=False):
    L=LAMPE if L is None else L; im=np.zeros((int(H0*s),int(W0*s),3),np.float32); im[:]=(.06,.72,.96); A,B=X-V*Wi[:,None]/2,X+V*Wi[:,None]/2; N=np.cross(nrm(np.gradient(X,axis=0)),V); m=np.zeros(im.shape[:2],np.uint8); qa=w2px(shadow(A,L))[0]*s; qb=w2px(shadow(B,L))[0]*s; ok=(np.minimum(A[:,1],B[:,1])-L[1]>.015)
    u_=qa[1:]-qa[:-1]; v_=qb[:-1]-qa[:-1]; ar=np.abs(u_[:,0]*v_[:,1]-u_[:,1]*v_[:,0])/2
    lq=np.linalg.norm((qa[1:]+qb[1:]-qa[:-1]-qb[:-1])/2,axis=1)
    for i in range(len(X)-1):
        if ok[i] and ok[i+1] and ar[i]>.12*s*s and ar[i]>.8*s*lq[i]: cv2.fillConvexPoly(m,(np.clip(np.stack([qa[i],qb[i],qb[i+1],qa[i+1]]),-3000,6000)*16).astype(np.int32),255,cv2.LINE_AA,4)
    im*=1-.68*(m[...,None]/255.); pa,pb=w2px(A)[0]*s,w2px(B)[0]*s; dep=X[:,1]
    for i in sorted(range(0,len(X)-every,every),key=lambda i:-dep[i]):
        v=nrm(CAM-X[i]); f=N[i]@v>0; l=max((N[i]@nrm(L-X[i]))*(1 if f else -1),0); c=np.array([.8,.9,.95])*(.3+.68*l**.6) if f else np.array([.05]*3)+.25*l
        cv2.fillConvexPoly(im,(np.stack([pa[i],pb[i],pb[i+every],pa[i+every]])*16).astype(np.int32),c.tolist(),cv2.LINE_AA,4)
    return (np.clip(im,0,1)*255).astype(np.uint8)
def sicht(z,s=.3):
    """Anteil jedes Strichs, den die Kamera unverdeckt sieht"""
    P,U,_,lab,so,Wi=z; A,B=P-U*Wi[:,None]/2,P+U*Wi[:,None]/2; pa,pb=w2px(A)[0]*s*16,w2px(B)[0]*s*16; ks=list(TAB); im=np.zeros((int(H0*s),int(W0*s)),np.uint8); ges={}
    qd=lambda i: np.stack([pa[i],pb[i],pb[i+1],pa[i+1]]).astype(np.int32)
    for j,k in enumerate(ks):
        t=np.zeros_like(im); [cv2.fillConvexPoly(t,qd(i),1,cv2.LINE_8,4) for i in np.where(lab==k)[0] if i<len(P)-1]; ges[k]=max(int(t.sum()),1)
    for i in sorted(range(len(P)-1),key=lambda i:-P[i,1]): cv2.fillConvexPoly(im,qd(i),ks.index(lab[i])+1 if lab[i] in TAB else 100,cv2.LINE_8,4)
    return {k:float((im==j+1).sum()/ges[k]) for j,k in enumerate(ks)}
def zufall(r):
    u=lambda a,b:float(r.uniform(a,b))
    def drei(hi): t=r.random()<.5; A,B=(lambda: u(hi-.03,hi)),(lambda: u(.12,.145)); return [A(),(hi+.115)/2,B(),(hi+.115)/2,A()] if t else [B(),(hi+.115)/2,A(),(hi+.115)/2,B()]
    def ring(): v=u(.125,.15); w=u(.18,.21); return [v,(v+w)/2,w] if r.random()<.5 else [w,(v+w)/2,v]
    xs=[drei(.20),[u(.12,.19)],drei(.215),ring(),([u(.12,.15),u(.19,.22)] if r.random()<.5 else [u(.19,.22),u(.12,.15)]),ring()]; dr=r.choice([-1,1]); a=[u(0,2*np.pi)]
    def nest(n):
        out=[]
        for _ in range(n):
            a[0]+=dr*u(1.2,2.0); quer=r.random()<.35; f=u(.35,.7) if quer else u(.7,1.); tief=u(.468,.488) if quer else u(.512,.545); out.append((1332+185*f*np.cos(a[0]),646+150*f*np.sin(a[0]),tief))
        if r.random()<.3: pass
        return out
    return dict(x=xs,l=[u(800,1300) for _ in range(5)],l0=u(900,1300),l1=u(900,1300),way0=[(u(1060,1130),u(745,785),u(.565,.58))]+nest(1),way1=nest(1)+[(u(1535,1580),u(745,785),u(.565,.58))],way=[nest(int(r.integers(2,4))) for _ in range(5)],w=.08)
def loese(p,N=1150,it=420,gew={},**k):
    X,la,so,Wi=anfang(p,N); z=(X,None,0.,la,so,Wi); z=wende(z,dict(vorn=.4,duenn=.4)); return optimiere(z,it=it,gew=dict(dict(vorn=.8,duenn=.8),**gew),**k)
if __name__=='__main__':
    if sys.argv[1]=='suche':
        sd=int(sys.argv[2]); r=np.random.default_rng(sd); t=time.time(); out=[]
        while time.time()-t<float(sys.argv[3]):
            p=zufall(r)
            try: z=loese(p,it=700,gew=dict(spill=1.,fuell=1.,kappe=1.))
            except Exception as e: print('x',repr(e)[:120]); continue
            vi=sicht(z); out.append((z[2]+1500*sum(vi.values()),z))
        out.sort(key=lambda o:o[0]); pickle.dump(out[:12],open(f'k{sd}.pkl','wb')); print(sd,len(out),[round(o[0]) for o in out[:8]])
    if sys.argv[1]=='blatt':
        o=[]
        for f in sys.argv[3:]: o+=pickle.load(open(f,'rb'))
        o.sort(key=lambda t:t[0]); T=[]
        for i,(L,z) in enumerate(o[:12]): im=vorschau(*dicht(z,2600),.5); vi=sicht(z); cv2.putText(im,f'{i}: {L:.0f} '+' '.join(f'{k}{v*100:.0f}' for k,v in vi.items()),(20,520),0,.8,(0,0,0),2); T.append(cv2.resize(im[:430],None,fx=.68,fy=.68,interpolation=cv2.INTER_AREA))
        cv2.imwrite(sys.argv[2]+'.png',np.vstack([np.hstack(T[j:j+3]) for j in range(0,len(T)//3*3,3)])); pickle.dump([z for _,z in o[:12]],open(sys.argv[2]+'.pkl','wb'))
    if sys.argv[1]=='fein':   # fein quelle ziel N it json
        z=pickle.load(open(sys.argv[2]+'.z','rb')); z=verfeinern(z,int(sys.argv[4])); z=optimiere(z,it=int(sys.argv[5]),gew=json.loads(sys.argv[6]),verbose=True); pickle.dump(z,open(sys.argv[3]+'.z','wb')); bericht(z,sys.argv[3]); X,V,Wi=dicht(z,4500); np.savez(sys.argv[3]+'.npz',X=X,V=V,W=Wi); cv2.imwrite(sys.argv[3]+'.png',vorschau(X,V,Wi,1.))
