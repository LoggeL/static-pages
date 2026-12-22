import numpy as np, cv2, sys
sys.path.insert(0,'../../kit'); import compose as c
def kante(img,idp,reach=150,say=True):
    """wie compose.seam_match fuer rechts, aber nur auf dem auslaufenden Bandstueck (u nahe Ende), damit die 6 davor unberuehrt bleibt."""
    u=idp[...,0]; k=idp.shape[0]//1080; ed=u[:,-1]; fin=np.isfinite(ed)&(idp[:,-1,2]>.5); ue=np.median(ed[fin]); m=(np.isfinite(u)&(idp[...,2]>.5)&(u>ue-4.2)).astype(np.float32)
    fr=cv2.resize(m,(1920,1080),interpolation=cv2.INTER_AREA); ys=np.where(fr[:,1919]>.9)[0]; lo,hi=ys.min()-6,ys.max()+7; out=img.copy()
    if say: print(f'Kante R: Band y={ys.min()}..{ys.max()} Mitte {(ys.min()+ys.max())/2:.1f} Hoehe {len(ys)}')
    for i,x in enumerate(range(1919,1919-reach,-1)):
        q=fr[lo:hi,x]; full=q>.98
        if full.sum()<4: break
        g=c.CANON/np.maximum(img[lo:hi,x][full],.02); w=.5+.5*np.cos(np.pi*i/reach)
        gg=np.ones((hi-lo,3),np.float32)*np.median(g,0); gg[full]=g; out[lo:hi,x]=img[lo:hi,x]*(1+(gg-1)*w*q[:,None])
    return np.clip(out,0,1)
