"""Einrasten: die Bandkanten wandern innerhalb eines Strichs auf genau die Strahlen, die die Ziffernkante treffen. Danach stimmt der Schatten exakt."""
from kunst import *
GR=[('a','b'),('k',),('c','d'),('o',),('s',),('q',)]
def rein(Q,ks,luft=.6):
    """Nächster Punkt in einem der Striche ks (Mittellinie + halbe Breite)"""
    best=np.full(len(Q),1e9); O=Q.copy()
    for k in ks:
        _,g,nq,tq,b,m=TAB[k]; i=((Q[:,None]-g[None])**2).sum(2).argmin(1); la=np.clip(((Q-g[i])*nq[i]).sum(1),-b/2+luft,b/2-luft); q=g[i]+nq[i]*la[:,None]; d=np.linalg.norm(q-Q,axis=1); in_=(d<1.2); d=np.where(in_,0,d); m_=d<best; O[m_]=np.where(in_[:,None],Q,q)[m_]; best=np.minimum(best,d)
    return O,best
def rast(z,n=9000,aus=26.,hoch0=30.,hoch1=150.,w0=12.,w1=25.,schmal=.8):
    P,U,_,lab,so,Wi=z; N=len(P); i=np.arange(N)
    C=CubicSpline(i,P); CU=CubicSpline(i,U)
    # dichte Abtastung: im Strich und an den Kehren feiner
    j0=np.linspace(0,N-1,N*12); X0=C(j0); s0=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X0,axis=0),axis=1))]*PX; g=np.interp(j0,i,np.where(np.isin(lab,list(TAB)),1.,.35))
    for k in TAB:
        I=np.where(lab==k)[0]
        for e in (I[0],I[-1]): g=g+3*np.exp(-((s0-np.interp(e,j0,s0))/110)**2)
    s0=s0/PX; c=np.r_[0,np.cumsum((g[1:]+g[:-1])/2*np.diff(s0))]
    jj=np.interp(np.linspace(0,c[-1],n),c,j0)
    kn=[(k,np.where(lab==k)[0]) for k in TAB]; ext=np.concatenate([[I[0],I[-1]] for _,I in kn]).astype(float); jj=np.unique(np.r_[jj,ext])   # Strichenden exakt treffen
    X=C(jj); V=CU(jj); T=nrm(np.gradient(X,axis=0)); V=nrm(V-(V*T).sum(1)[:,None]*T); W=np.interp(jj,i,Wi); A=X-V*W[:,None]/2; B=X+V*W[:,None]/2; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1))]*PX
    dA=np.zeros_like(A); dB=np.zeros_like(B); gA=np.zeros(len(jj)); info=[]
    seg=[]
    for k,I in kn:
        J=np.where((jj>=I[0]-1e-9)&(jj<=I[-1]+1e-9))[0]; ss=np.interp(jj[J],I,so[I]); w3,g2,nq,tq,b,m=TAB[k]; f=lambda a: np.stack([np.interp(ss,np.arange(m),a[:,q]) for q in range(2)],1)
        G=f(g2); Nq=nrm(f(nq)); qa=w2px(shadow(A[J]))[0]; qb=w2px(shadow(B[J]))[0]; sg=np.sign(((qb-qa)*Nq).sum()); ta=on_wall(G-sg*Nq*b/2); tb=on_wall(G+sg*Nq*b/2)
        for E_,t_,d_ in ((A,ta,dA),(B,tb,dB)):
            r=nrm(t_-LAMPE); neu=LAMPE+r*((E_[J]-LAMPE)*r).sum(1)[:,None]; d_[J]=neu-E_[J]
        seg.append((J[0],J[-1])); info.append((k,round(float(np.linalg.norm(dA[J],axis=1).max()*PX),1),round(float(np.linalg.norm(dB[J],axis=1).max()*PX),1)))
    seg.sort()
    # Verschiebung weich auslaufen lassen (zwischen zwei Strichen linear gemischt)
    lücken=[(None,seg[0][0])]+[(seg[q][1],seg[q+1][0]) for q in range(len(seg)-1)]+[(seg[-1][1],None)]
    for l,r in lücken:
        a0=0 if l is None else l+1; b0=len(jj) if r is None else r
        for q in range(a0,b0):
            wl=0 if l is None else 1-smst((s[q]-s[l])/aus); wr=0 if r is None else 1-smst((s[r]-s[q])/aus); t=max(1.,wl+wr)
            for d_ in (dA,dB): d_[q]=(wl*d_[l] if l is not None else 0)/t+(wr*d_[r] if r is not None else 0)/t
    A=A+dA; B=B+dB; X=(A+B)/2; W2=np.linalg.norm(B-A,axis=1); V=(B-A)/W2[:,None]; q=W2/W
    # Verbindungen: Papier genau hochkant zur Lampe drehen (kein Schatten), nur wo ihr Schatten im Bild läge
    T=nrm(np.gradient(X,axis=0)); e=X-LAMPE; r_=np.linalg.norm(e,axis=1); e=e/r_[:,None]; V0=e-(e*T).sum(1)[:,None]*T; q_=np.linalg.norm(V0,axis=1); V0=V0/np.maximum(q_,1e-9)[:,None]; V0*=np.sign((V0*V).sum(1))[:,None]
    cw=np.abs((V0*V).sum(1)); win=np.degrees(np.arccos(np.clip(cw,-1,1))); sp=np.sign((np.cross(V0,V)*T).sum(1))*win
    frei=np.ones(len(jj),bool); ab=np.full(len(jj),1e9)
    for l,r in seg: frei[l:r+1]=False; ab=np.minimum(ab,np.where(np.arange(len(jj))<l,s[l]-s,np.where(np.arange(len(jj))>r,s-s[r],0)))
    vorn=X[:,1]-LAMPE[1]>.02; pq=w2px(shadow(X))[0]; iL=np.interp(np.where(lab=='L')[0][-1],jj,s); iR=np.interp(np.where(lab=='R')[0][0],jj,s); nb=smst((s-iL-120)/200)*smst((iR-120-s)/200); imb=vorn&(pq[:,0]>-160)&(pq[:,0]<2080)&(pq[:,1]>-160)&(pq[:,1]<1240)
    # zu welcher Strichgruppe gehört ein freies Stück (nächstes Strichende)
    G_=[(min(np.where(lab==k)[0][0] for k in ks),max(np.where(lab==k)[0][-1] for k in ks),ks) for ks in GR]; gs=[(np.interp(a0,jj,s),np.interp(b0,jj,s),ks) for a0,b0,ks in G_]; dg=np.stack([np.maximum(np.maximum(a0-s,s-b0),0) for a0,b0,_ in gs]); wer=dg.argmin(0); dgm=dg.min(0)
    def raus(E_):
        q=w2px(shadow(E_))[0]; O=q.copy(); d=np.zeros(len(q))
        for j,(_,_,ks) in enumerate(gs):
            m=np.where((wer==j)&frei&imb&(dgm<900))[0]
            if len(m): O[m],d[m]=rein(q[m],ks)
        return q,O,d
    _,_,d1=raus(X-V*W2[:,None]/2); _,_,d2=raus(X+V*W2[:,None]/2); do=np.maximum(d1,d2)
    st=np.linspace(0,s[-1],int(s[-1]/2)); fs=lambda a,sg: np.interp(s,st,gf(np.interp(st,s,a.astype(float)),sg/2))
    w_=np.maximum(smst((ab-hoch0)/hoch1),smst((do-4)/24)); w_=np.maximum(w_,fs(w_,14))*smst(ab/40); w_=np.minimum(fs(w_*imb,7),1)*frei*nb; w_*=smst((q_-.002)/.01)*(1-smst((fs(np.abs(sp),4)-w0)/w1)); dreh=lambda t_: np.cos(t_)[:,None]*V0+np.sin(t_)[:,None]*np.cross(T,V0); V=nrm(V+dreh(np.radians(sp)*(1-w_))-dreh(np.radians(sp)))
    # Rest: Kanten, die noch neben dem Strich landen, auf dessen Rand ziehen (wenige Papierpixel)
    A,B=X-V*W2[:,None]/2,X+V*W2[:,None]/2; mv=[]
    for E_ in (A,B):
        q,O,d=raus(E_); c=(1-smst((d-70)/160))*(1-smst((dgm-350)/300)); ziel=on_wall(q+(O-q)*c[:,None]); r=nrm(ziel-LAMPE); neu=LAMPE+r*((E_-LAMPE)*r).sum(1)[:,None]; dl=np.where((frei&imb&(d>0))[:,None],neu-E_,0); mv.append(np.linalg.norm(dl,axis=1).max()*PX); E_+=dl
    X=(A+B)/2; W2=np.linalg.norm(B-A,axis=1); V=(B-A)/W2[:,None]; print('Kanten gezogen max px',np.round(mv,1))
    print('Restwinkel frei im Bild: Median %.1f°, 90 %% %.1f°'%tuple(np.percentile(np.abs(sp[frei&imb&(ab>hoch1)]),[50,90])))
    # Faden unter den Ziffern (y > 640): Band dort auf einem kurzen Stück im Knäuel schmaler, der Rest seines Schattens geht in der Lampengröße unter
    tip=np.stack([w2px(shadow(X+V*(v_*W2)[:,None]))[0] for v_ in (-.5,-.25,0,.25,.5)],1); inn=(tip[...,0]>-40)&(tip[...,0]<1960)&(tip[...,1]>-40)&(tip[...,1]<1110); Gm=cv2.dilate((maske(1.,1)>.02).astype(np.uint8),np.ones((9,9)))>0; tq_=np.clip(tip,0,[1919,1079]).astype(int); drau=inn&~Gm[tq_[...,1],tq_[...,0]]
    for x0,x1,y0,y1 in ((380,530,-50,110),(655,760,515,565),(880,1235,-50,200)): drau&=~((tip[...,0]>x0)&(tip[...,0]<x1)&(tip[...,1]>y0)&(tip[...,1]<y1))
    lang=np.abs(tip[:,-1]-tip[:,0]).max(1)>90   # nur wo ein Stück fast in Lichtrichtung läuft (langer Schattenstrich)
    unten=(frei&imb&(nb>.9)&lang&drau.any(1)).astype(float)
    eng=np.clip(fs(np.maximum(unten,0),30)*1.6,0,1); eng*=smst((ab-6)/50); W2=W2*(1-schmal*eng); print('schmaler: ',int((eng>.5).sum()),'Punkte, Länge px',round(float(np.gradient(s)[eng>.5].sum())),'Bild',w2px(X[eng>.5])[0].min(0).round() if (eng>.5).any() else '',w2px(X[eng>.5])[0].max(0).round() if (eng>.5).any() else '')
    # Was danach noch bis in die Textreihe reicht (y > 735), nochmals schmaler
    tip=np.stack([w2px(shadow(X+V*(v_*W2)[:,None]))[0] for v_ in (-.5,-.25,0,.25,.5)],1); tf=(frei&imb&(nb>.9)&((tip[...,1]>735)&(tip[...,1]<1100)&(tip[...,0]>-20)&(tip[...,0]<1940)).any(1)).astype(float); t2=np.clip(fs(tf,14)*2,0,1)*smst((ab-4)/20); W2=W2*(1-.8*t2); print('Textreihe: ',int(tf.sum()),'Punkte, kleinste Breite',round(float((W2/WK).min()),3))
    # Kantenbreite genau 80 px, weich in den Verlauf eingeblendet
    a_,b_=w2px(X-V*W2[:,None]/2)[0],w2px(X+V*W2[:,None]/2)[0]; bp=np.linalg.norm(a_-b_,axis=1); x=w2px(X)[0][:,0]; i0,i1=seg[0][0],seg[-1][1]; L_=np.where(np.maximum.accumulate(x[:i0])<1040)[0]; R_=np.where(np.minimum.accumulate(x[i1:][::-1])[::-1]>1600)[0]+i1
    wl=np.interp(25,x[L_],bp[L_]); wr=np.interp(1895,x[R_],bp[R_]); W2[L_]*=np.clip(1+(80/bp[L_]-1)*(x[L_]<25)+(80/wl-1)*(1-smst((x[L_]-25)/950))*(x[L_]>=25),.5,2); W2[R_]*=np.clip(1+(80/bp[R_]-1)*(x[R_]>1895)+(80/wr-1)*(1-smst((1895-x[R_])/280))*(x[R_]<=1895),.5,2)
    # Bandanfang/-ende: Schattenzipfel in den Bildecken wegnehmen (Band dort ein paar Prozent schmaler)
    for _ in range(40):
        tp=np.stack([w2px(shadow(X+V*(v_*W2)[:,None]))[0] for v_ in (-.5,.5)],1); ek=frei&vorn&(nb<=.95)&(((tp[...,0]>-8)&(tp[...,0]<1928)&(tp[...,1]>640)&(tp[...,1]<1088)).any(1))
        if not ek.any(): break
        W2=W2*(1-.05*np.clip(fs(ek.astype(float),60)*4,0,1))
    print('Ecke: Durchläufe',_)
    print('Striche',[(k,a_,b_) for (a_,b_),k in zip(seg,sorted(TAB,key=lambda k: np.where(lab==k)[0][0]))])
    print('Einrasten px:',info,'Breite im Strich %.2f–%.2f'%(q.min(),q.max())); return X,V,W2
if __name__=='__main__':
    z=pickle.load(open(sys.argv[1]+'.z','rb')); X,V,W=rast(z); np.savez(sys.argv[1]+'_r.npz',X=X,V=V,W=W); cv2.imwrite(sys.argv[1]+'_r.png',vorschau(X,V,W,1.,every=1))
