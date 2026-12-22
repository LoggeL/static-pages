"""Neuer Aufbau: Striche enden stumpf, weil das Band dort ins Licht abknickt und unsichtbar über den Strich zurückläuft."""
import wende as Wm; from opt import *
SEQ=[('a','b'),('k',),('c','d'),('o',),('s',),('q',)]
def pfad(names,G,n,r=48.,w=42.):
    p=[rs(G[k],1500) for k in names]; Ls=[np.linalg.norm(np.diff(a,axis=0),axis=1).sum() for a in p]; r=min(r,Ls[0]*.55,Ls[-1]*.55)
    kn=np.r_[0,r,r+np.cumsum(Ls)]; tot=kn[-1]+r; lam=np.linspace(0,tot,6000); turn=kn[1:]
    v=np.sqrt(np.minimum(1,(np.abs(lam[:,None]-turn[None]).min(1)+.02)/w)); u=np.r_[0,np.cumsum((1/v[1:]+1/v[:-1])/2*np.diff(lam))]; u/=u[-1]
    un=np.linspace(0,1,n); ut=np.interp(turn,lam,u); 
    # Wendepunkte genau treffen
    it=np.round(ut*(n-1)).astype(int); un=np.interp(np.arange(n),np.r_[0,it,n-1],np.r_[0,ut,1]); la=np.interp(un,u,lam); Q=np.zeros((n,2)); lab=np.array(['-']*n,object)
    f=lambda a,L,s: np.stack([np.interp(np.clip(s,0,L),np.linspace(0,L,1500),a[:,i]) for i in range(2)],1)
    i=np.arange(n); m=i<it[0]; Q[m]=f(p[0],Ls[0],r-la[m]); m=i>it[-1]; Q[m]=f(p[-1],Ls[-1],Ls[-1]-(la[m]-kn[-1]))
    for j,k in enumerate(names):
        m=(i>=it[j])&(i<=it[j+1]) if j==0 else (i>it[j])&(i<=it[j+1]); Q[m]=f(p[j],Ls[j],la[m]-kn[j+1]); lab[m]=k
    return Q,lab,ut
def anfang(p,N,step=13.,it=3,xl=70,xr=1300):
    G=S.glyphs(); L0=px2w([[x,600] for x in range(-60,xl,10)],DS); R0=px2w([[x,640] for x in range(xr,1990,10)],DS)
    nn=[int((sum(np.linalg.norm(np.diff(G[k],axis=0),axis=1).sum() for k in s)+110)*1.7/step) for s in SEQ]; l=[p['l0']]+list(p['l'])+[p['l1']]
    for j in range(it):
        segs=[('fix',L0,'L'),('link',p['way0'],l[0])]
        for i,s in enumerate(SEQ):
            Q,lab,ut=pfad(s,G,max(24,nn[i])); x=p['x'][i]
            fr=[ut[0],(ut[0]+ut[1])/2,ut[1],(ut[1]+ut[2])/2,ut[2]] if len(s)==2 else ([ut[0],(ut[0]+ut[1])/2,ut[1]] if len(x)==3 else [ut[0],ut[1]] if len(x)==2 else [.5])
            segs+=[('roh',lab,Q,list(zip(fr,x))),('link',p['way'][i] if i<5 else p['way1'],l[i+1])]
        segs.append(('fix',R0,'R')); P,kd,nm=solve(segs,step=step,wsoft=p.get('w',.03)); 
        g=np.r_[0,np.cumsum([len(s[1]) if s[0]=='fix' else (len(s[2]) if s[0]=='roh' else max(4,int(s[2]/step))) for s in segs])]
        if j==it-1: break
        d=np.r_[np.linalg.norm(np.diff(P,axis=0),axis=1),0]*PX; L=[d[g[i]:g[i+1]].sum() for i in range(len(segs))]
        l=[.35*a+.65*max(50,L[1+2*i]) for i,a in enumerate(l)]; nn=[int(.3*nn[i]+.7*L[2+2*i]/step) for i in range(len(SEQ))]
    X,ii=dense(P,kd,nm,N); la=np.array(nm,object)[np.clip(np.round(ii).astype(int),0,len(nm)-1)]; so=np.zeros(N); q=w2px(shadow(X))[0]
    for k in 'abkcdosq':
        I=np.where(la==k)[0]; gl=rs(G[k],2000); LL=np.linalg.norm(np.diff(gl,axis=0),axis=1).sum(); n=int(LL)+1; a=np.r_[0,np.cumsum(np.linalg.norm(np.diff(q[I],axis=0),axis=1))]; so[I]=a/a[-1]*(n-1)
    T=nrm(np.gradient(X,axis=0)); return X,la,so
def loese(p,N=620,it=500,gew={},lr=.03):
    X,la,so=anfang(p,N); z=(X,np.broadcast_to(UP,X.shape).copy(),0.,la,so); g=dict(spill=1.,fuell=.3,vorn=.8,rand=.08); g.update(gew); z=Wm.wende(z,dict(spill=g['spill'],fuell=g['fuell'],vorn=.4,hoch=1.,dreh=.8)); return optimiere(None,N=N,it=it,gew=g,start=(z[0],z[1],la,so),lr=lr)
def zufall(r):
    u=lambda a,b:float(r.uniform(a,b)); lo,hi=430,880
    xs=[[u(lo,hi) for _ in range(5)],[u(480,850)],[u(lo,hi) for _ in range(5)],[u(lo,hi) for _ in range(3)],[u(lo,hi),u(lo,hi)],[u(520,870) for _ in range(3)]]
    return dict(x=xs,l=[u(200,500),u(200,500),u(200,500),u(150,400),u(200,500)],l0=u(700,1100),l1=u(500,900),way0=[(u(180,360),u(500,600),.82),(u(380,520),u(420,600),.88)],way1=[(u(860,930),u(590,640),u(.79,.81))],way=[[]]*5)
if __name__=='__main__':
    sd=int(sys.argv[1]); r=np.random.default_rng(sd); t=time.time(); out=[]
    while time.time()-t<float(sys.argv[2]):
        p=zufall(r)
        try: z=loese(p,N=600,it=420)
        except Exception as e: print('x',repr(e)[:90]); continue
        out.append((z[2],z))
    out.sort(key=lambda o:o[0]); pickle.dump(out[:12],open(f'bau{sd}.pkl','wb')); print(sd,len(out),[round(o[0]) for o in out[:8]])
