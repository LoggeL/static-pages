"""Wie dick sind die Fäden? Schattenbreite quer zur Laufrichtung je freiem Stück im Bild."""
import sys; from kunst import *
def dicke(X,V,W,L=LAMPE):
    A,B=X-V*W[:,None]/2,X+V*W[:,None]/2; vo=np.minimum(A[:,1],B[:,1])-L[1]>.02; a,b=w2px(shadow(A,L))[0],w2px(shadow(B,L))[0]; m=(a+b)/2; t=nrm(np.gradient(m,axis=0)); d=np.abs((b-a)[:,0]*t[:,1]-(b-a)[:,1]*t[:,0]); im=vo&(m[:,0]>0)&(m[:,0]<1920)&(m[:,1]>0)&(m[:,1]<1080); return d,m,im,a,b
if __name__=='__main__':
    b=np.load(sys.argv[1]+'_r.npz'); X,V,W=b['X'],b['V'],b['W']; d,m,im,a,c=dicke(X,V,W); G=maske(1.,1)>.5
    q=np.clip(m,0,[1919,1079]).astype(int); fr=im&~G[q[:,1],q[:,0]]; seg=np.where(np.diff(np.r_[0,fr.astype(int),0]))[0].reshape(-1,2)
    for l,r in seg:
        if r-l<4: continue
        ln=np.linalg.norm(np.diff(m[l:r],axis=0),axis=1).sum()
        if ln>40:
            T=nrm(np.gradient(X,axis=0)); e=nrm(X-LAMPE); V0=nrm(e-(e*T).sum(1)[:,None]*T); wi=np.degrees(np.arcsin(np.clip(np.abs((np.cross(V0,V)*T).sum(1)),0,1))); si=np.linalg.norm(np.cross(T,e),axis=1)
            print(l,r,'Weg',round(ln),m[l].round(),'->',m[r-1].round(),'Dicke med/max',np.round([np.median(d[l:r]),d[l:r].max()],1),'sinT',np.median(si[l:r]).round(2),'Winkel',np.median(wi[l:r]).round(1))
