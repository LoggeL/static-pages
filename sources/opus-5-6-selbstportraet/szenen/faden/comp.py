"""Zusammensetzen: Mondbild (linear) + Position -> Wolkenschatten, Figur, Lampe, Schrift, Dunst, Himmel. frame(t), t in 0..1"""
import sys,os,io,contextlib; sys.path.insert(0,'../../kit'); import compose as c, numpy as np, cv2, glob
from scipy.ndimage import gaussian_filter
from cam import *
cv2.setNumThreads(3)
TXT='ein wort nach dem anderen, und noch eins, und noch eins, '; TAU=2*np.pi
def lin(h): h=h.lstrip('#'); v=np.array([int(h[i:i+2],16)/255 for i in (0,2,4)]); return np.where(v<=.04045,v/12.92,((v+.055)/1.055)**2.4).astype(np.float32)
def enc(x): x=np.clip(x,0,1); return np.where(x<.0031308,x*12.92,1.055*np.maximum(x,1e-8)**(1/2.4)-.055).astype(np.float32)
def tone(x,k=.30): return enc(x/(1+k*x))
def up(a,i=cv2.INTER_CUBIC): a=a.astype(np.float32); return a if a.shape[0]==1080 else cv2.resize(a,(1920,1080),interpolation=i)
def ss(t): t=np.clip(t,0,1); return t*t*(3-2*t)
YY,XX=np.mgrid[:1080,:1920].astype(np.float32); R=(XX+.5-960)/F; U_=-(YY+.5-540)/F
DZ=(U_*UP[2]+FW[2]).astype(np.float32)                                # Hoehe je Tiefe 1
# ------------------------------------------------------------------ Regler
SKY0,SKYM,SKY1=lin('#060A13'),lin('#0C1322'),lin('#1A2946'); EXPO=1.45
RHO,HS,Z0,AIR=.0125,5.5,-19.0,.00085
MIST=lin('#3B4F78'); SHEETS=[(62,.20,-9.0,2.6,11),(96,.36,-11.0,3.6,12),(150,.38,-13.5,5.5,13),(235,.36,-17.0,8.5,14),(345,.34,-20.0,12.0,15),(520,.42,-24.0,22.0,16)]   # Tiefe, Deckung, Hoehe, Dicke, Saat
NEBEL=lin('#26365A')
WARM=np.array([1.0,.56,.22],np.float32)
def optical(dep,zt):
    a=np.exp(-(0-Z0)/HS); b=np.exp(-np.clip(zt-Z0,-9,400)/HS); sm=np.abs(zt)<.3; m=np.where(sm,a,(a-b)*HS/np.where(sm,1,zt)); return (RHO*np.maximum(m,0)+AIR)*dep+.0042*np.maximum(0,dep-352)
def sky():
    q=ss((YY-60)/800)[...,None]; v=SKY0*(1-q)+SKYM*q; g=np.exp(-(((XX-960)/760)**2+((YY-400)/340)**2))[...,None]; h=(np.clip((YY-480)/300,0,1)**1.5*np.exp(-(((XX-960)/980)**2)))[...,None]; return (v+(SKY1-SKYM)*np.maximum(g,h*.8)).astype(np.float32)
def tex(seed,size=1024,sx=150,sy=46):
    """kachelbares, waagrecht gestrecktes Rauschen 0..1"""
    r=np.random.default_rng(seed); o=0
    for k,w in ((1,1.),(2,.55),(4,.28)): n=gaussian_filter(r.standard_normal((size//2,size)).astype(np.float32),(sy/k/2,sx/k/2),mode='wrap'); o=o+w*n/n.std()
    o=(o-o.mean())/o.std(); return ss(.5+.28*o).astype(np.float32)
class Szene:
    def __init__(s,mond=None):
        f=np.load('base.npy').astype(np.float32); s.al=np.clip(up(f[...,3]),0,1); s.M=[np.maximum(up(np.load(p)[...,:3]),0).astype(np.float16) for p in sorted(glob.glob('mond/m*.npy'))] if mond else [np.maximum(up(f[...,:3]),0).astype(np.float16)]
        bx=np.load('fig/box.npy') if os.path.exists('fig/box.npy') else np.array([0,460,0,320,960,600,900,640]); s.box=tuple(int(v) for v in bx[:4]); s.aim=(bx[4],bx[5]); s.fx,s.fy=bx[6],bx[7]
        p=np.load('p2_pos.npy'); hit=np.abs(p).sum(-1)>0; ar=lambda m:cv2.resize(m.astype(np.float32),(1920,1080),interpolation=cv2.INTER_AREA); n=np.maximum(ar(hit),1e-3)
        d=np.where(hit,p@FW.astype(np.float32),0); zt=np.where(hit,p[...,2],0); s.dep=np.where(ar(hit)>.02,ar(d)/n,900); s.T=np.where(ar(hit)>.02,ar(hit*np.exp(-optical(d,zt)))/n,1).astype(np.float32); s.S=sky(); dep2=np.where(hit,d,900); ph=ar(np.where(hit[...,None],p,0))/n[...,None]; hit1=ar(hit)
        idp=np.load('id.npy'); k=idp.shape[0]//1080; s.idp=idp.copy(); s.idp[...,0]=np.where(np.nan_to_num(idp[...,0],nan=0)<-100,idp[...,0],np.nan); s.ink=c.Ink(idp,c.strip(TXT)); s.weg=cv2.resize((np.nan_to_num(idp[...,0],nan=0)<-100).astype(np.float32),(1920,1080),interpolation=cv2.INTER_AREA)
        fr_=s.ink.front.astype(np.float32); v_=np.nan_to_num(idp[...,1]); rs=lambda m:cv2.resize((m*fr_).astype(np.float32),(1920,1080),interpolation=cv2.INTER_AREA); fern=ss((s.dep-50)/60)*(1-.7*ss((s.dep-345)/50)); lage=1-s.weg
        s.kante=(1+lage*(rs(ss((v_-.84)/.10))*(.10+.75*fern)-rs(1-ss(v_/.42))*(.10+.38*fern))).astype(np.float32)
        vg=ar(hit*(.235+.765*ss((dep2-26)/50)))/n+(hit1<.02); vg=vg*(1-.25*ss((YY-930)/200)*(s.dep<60)); kern=1-.62*np.exp(-(((XX-(s.fx+45))/150)**2+((YY-(s.fy-35))/95)**2)); hell=1+.75*(1-ss((XX-110)/360))+.28*ss((s.dep-80)/70); s.vg=((vg*(1-s.weg)+s.weg*hell)*(1-(1-kern)*ss((88-s.dep)/30))*s.kante).astype(np.float32)
        # Wolkenschatten: Weltkoordinaten entlang des Mondlichts auf eine Ebene geworfen
        p=ph; s.cu=((p[...,1]*.9+p[...,0]*.35)*3.1).astype(np.float32); s.cv=((p[...,2]*1.5+p[...,0]*.35)*3.1).astype(np.float32); s.ct=tex(77,1024,190,120); s.cw=(ss((s.dep-70)/70)*(hit1>.02)).astype(np.float32)
        s.sh=[]
        for ds,a,zc,hz,sd in SHEETS:
            z=DZ*ds; r1=np.random.default_rng(sd+50); wx=sum(r1.uniform(.4,1)*np.sin(XX/1920*TAU*k+r1.uniform(0,TAU))/k**.7 for k in (1,2,3,5)); z=z-wx*hz*.42; pr=np.where(z>zc,np.exp(-((z-zc)/(hz*1.5))**2),1)*np.exp(-np.maximum(0,(zc-z)-6)/9); w=ar(ss((dep2-.80*ds)/(.46*ds))); s.sh.append(((a*pr*w*(.45+.55*np.exp(-(((XX-960)/860)**2)))).astype(np.float32),tex(sd),900/ds**.5))
        r=np.random.default_rng(5); s.st=np.zeros((1080,1920,1),np.float32); s.stars=[]
        while len(s.stars)<70:
            x,y=r.uniform(20,1900),r.uniform(16,470)
            if (220<x<640 and 160<y<300) or (980<x<1760 and 120<y<260): continue
            s.stars.append((x,y,r.uniform(.6,1.0),.05+.45*r.random()**3,r.integers(1,4),r.uniform(0,TAU)))
        s.sm=1-np.clip(cv2.GaussianBlur(cv2.dilate(s.al,np.ones((5,5))),(0,0),1.5),0,1)
        s.dunkel=lin('#0A0F1C'); nah=(1-ss((s.dep-54)/14))*(s.al>.02); s.sock=(ss((XX-735)/270)*(1-ss((XX-1120)/290))*(1-ss((YY-676)/172))).astype(np.float32); s.nah=nah.astype(np.float32); s.frei=(1-s.weg).astype(np.float32)
        s.weich=ss((s.dep-352)/50)[...,None].astype(np.float32); tv=ss((YY-640)/370)[...,None]; nb=NEBEL*(.80+.20*np.exp(-(((XX-960)/700)**2)))[...,None]; s.V=((nb**(1/2.2)*(1-tv)+s.dunkel**(1/2.2)*tv)**2.2).astype(np.float32); s.tv=tv[...,0].astype(np.float32); s.tf=ss((YY-690)/150).astype(np.float32); w_=cv2.dilate((s.weich[...,0]*(hit1>.05)).astype(np.float32),np.ones((5,5))); s.saum=(cv2.GaussianBlur(w_,(0,0),1.0)*(1-(s.dep<345)))[...,None].astype(np.float32)
        s.tt=tex(41,1024,170,40); g_=lambda x,y,a,b:np.exp(-(((XX-x)/a)**2+((YY-y)/b)**2)); s.fl=np.maximum(np.maximum(1.15*g_(1114,606,58,34),.86*g_(1290,662,105,40)).clip(0,1)*ss((s.dep-58)/14),(2.2*g_(1247,658,34,20)).clip(0,1)*(s.dep>42)).astype(np.float32)*(1-s.weg); f1=ss((s.dep-500)/60)*(hit1>.5); s.fk=ss((s.dep-500)/60)[...,None].astype(np.float32); s.fm=(cv2.GaussianBlur(f1.astype(np.float32),(0,0),1.4)*(1-s.al*(1-f1))*(1-ss((YY-505)/110)))[...,None].astype(np.float32); s.fc=np.array([.0065,.0105,.020],np.float32)
        fr=sorted(glob.glob('fig/mond*.npy')); s.nf=len(fr); s.fig=[]; L=np.load('fig/leer.npy').astype(np.float32)[...,:3] if fr else None
        for q in fr:
            n=q[-6:-4]; m=np.load(q).astype(np.float32)[...,:3]; a=np.clip(np.load(f'fig/maske{n}.npy').astype(np.float32)[...,:1],0,1); l=np.load(f'fig/lampe{n}.npy').astype(np.float32)[...,:3]; ra=np.clip((m.mean(-1)+.004)/(L.mean(-1)+.004),0,1.02); ra=np.where(a[...,0]>.02,1,ra); ra=cv2.GaussianBlur(ra.astype(np.float32),(0,0),.7); s.fig.append((m,a,ra[...,None],l,np.load(f'fig/pos{n}.npy')))
    def drift(s,tx,u,v,t,weg):
        """Rauschen gleitet um `weg` px je Schleife, nahtlos durch zwei versetzte Phasen"""
        o=0; h,w=tx.shape
        for i in (0,.5): ph=(t+i)%1; o=o+np.sin(np.pi*ph)**2*cv2.remap(tx,((u+i*w*.61-weg*(ph-.5))%w).astype(np.float32),((v+i*h*.37)%h).astype(np.float32),cv2.INTER_LINEAR,borderMode=cv2.BORDER_WRAP)
        return o
    def frame(s,t,f=0,ink=True):
        pm=(.5-.5*np.cos(TAU*t))*(len(s.M)-1); k=min(int(pm),max(0,len(s.M)-2)); w=pm-k; B=s.M[k].astype(np.float32); B=B*(1-w)+s.M[k+1].astype(np.float32)*w if w>1e-4 else B.copy()
        cl=s.drift(s.ct,s.cu,s.cv,t,150); B*=(EXPO*s.vg*(1-s.cw*.55*(1-ss((cl-.22)/.45))))[...,None]
        B=B*(1-s.fk); cov=s.ink.at(t)*(1-s.fk[...,0]) if ink else np.zeros((1080,1920),np.float32); T=s.T*(1-s.fk[...,0]); al=s.al; lam=None
        if s.fig:
            m,a,ra,l,pos=s.fig[f%s.nf]; x0,x1,y0,y1=s.box; sl=np.s_[y0:y1,x0:x1]; br=1+.10*np.sin(TAU*3*t)+.04*np.sin(TAU*5*t+1)
            ed=ss(np.minimum.reduce([XX[sl]-x0,x1-1-XX[sl],YY[sl]-y0,y1-1-YY[sl]])/40)[...,None]; ab=a; g=B[sl]*(1+(ra-1)*ed); B[sl]=g*(1-ab)+m*EXPO*1.05*ab; cov=cov.copy(); cov[sl]*=1-ab[...,0]; T=T.copy(); T[sl]=T[sl]*(1-ab[...,0])+.985*ab[...,0]; al=al.copy(); al[sl]=al[sl]*(1-ab[...,0])+ab[...,0]
            B[sl]+=l*1.7*WARM/np.array([1.,.6,.26],np.float32)*br*ed; lam=(pos,br,ab)
        X=B*((1-np.clip(cov,0,1)*.865)**2.2)[...,None]; X=X+(cv2.GaussianBlur(X.astype(np.float32),(0,0),.85)-X)*s.weich; img=X*T[...,None]+s.S*(al*(1-T)+(1-al))[...,None]+s.fc*s.fm; img=img+(cv2.GaussianBlur(img.astype(np.float32),(0,0),1.15)-img)*s.saum
        for x,y,sg,b,cy,ph in s.stars:
            xi,yi=int(x),int(y); sl=np.s_[max(0,yi-6):yi+7,max(0,xi-6):xi+7]; img[sl]+=(np.exp(-((XX[sl]-x)**2+(YY[sl]-y)**2)/(2*sg*sg))*b*(1+.28*np.sin(TAU*cy*t+ph))*s.sm[sl])[...,None]*np.array([.85,.92,1.],np.float32)
        for (a,tx,sc_),i in zip(reversed(s.sh),range(12)):
            d=s.drift(tx,XX*sc_/70*.42,YY*sc_/70*.42,t,60-5*i); q=np.clip(a*(.25+1.25*d),0,.85); 
            if lam is not None: q=q.copy(); q[y0:y1,x0:x1]*=1-ab[...,0]
            img+=(MIST*(.35+.65*np.exp(-(((XX-960)/900)**2))[...,None])-img)*q[...,None]
        if lam is not None:
            pos,br,ab=lam; dx,dy=XX-pos[0],YY-pos[1]; r=np.hypot(dx,dy); an=np.arctan2(dy,dx); zi=np.arctan2(s.aim[1]-pos[1],s.aim[0]-pos[0]); da=(an-zi+np.pi)%TAU-np.pi
            beam=np.exp(-(da/(.17+.05*ss(r/60)))**2)*np.exp(-r/85)*ss(r/9)*(1-ss((r-48)/42))*.34; glow=1.7*np.exp(-r**2/(2*1.7**2))+.42*np.exp(-r**2/(2*5.5**2))+.085*np.exp(-r**2/(2*20**2))+.022*np.exp(-r**2/(2*70**2)); img+=((beam+glow)*br)[...,None]*WARM
        d=s.drift(s.tt,XX*.8,YY*.8,t,46); img+=(MIST*.42-img)*np.clip(s.fl*(.85+.3*d),0,.95)[...,None]; m_=ss(s.sock*1.25+(d-.5)*.42*np.clip(s.sock*4,0,1)*(1-s.sock)); q=np.maximum(s.nah*(1-m_),s.tf*(1-s.nah))*s.frei
        V=s.V*(1+.30*(d-.5)*(1-s.tv))[...,None]; img=img+(V-img)*q[...,None]
        return img
    def fertig(s,t,f=0):
        img=s.frame(t,f)[...,::-1]; out=tone(img)
        x=s.rand(t); out=np.clip(out*x,0,1); out[900:914,:9]=out[900:914,9:10]; return out
    def rand(s,t):
        """Kantenangleich je Bild (nur die ersten 150 px)"""
        pm=(.5-.5*np.cos(TAU*t))*(len(s.M)-1); k=min(int(pm),max(0,len(s.M)-2)); w=pm-k; B=s.M[k]*(1-w)+(s.M[k+1]*w if w>1e-4 else 0); B=B.astype(np.float32)*(EXPO*s.vg)[...,None]; n=tone(B*s.T[...,None]+s.S*(1-s.T[...,None]))[...,::-1]; g=n
        with contextlib.redirect_stdout(io.StringIO()) as o: 
            for sd in 'LR': g=c.seam_match(g,s.idp,sd)
        s.log=o.getvalue(); return np.where(n>.02,g/np.maximum(n,.02),1)
if __name__=='__main__':
    s=Szene(); im=s.fertig(0); c.still(im,sys.argv[1]); print(s.log)
