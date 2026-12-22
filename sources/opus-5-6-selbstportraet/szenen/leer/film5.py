"""python3 film5.py plan | still ziel.jpg | test f.. | seg a b crf i | html     (Ordner per ND=…, Einstellungen per CFG)"""
import os; [os.environ.setdefault(k,'2') for k in ('OMP_NUM_THREADS','VECLIB_MAXIMUM_THREADS','OPENBLAS_NUM_THREADS')]
import sys, json, math, subprocess, importlib, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
sys.path[:0]=['../../kit','.']; import compose as c
cv2.setNumThreads(2); cfg=importlib.import_module(os.environ.get('CFG','g9')); D=os.environ.get('ND','n2')+'/'
T,FPS=420,30; Z=('Ab hier ist','das Band leer.'); TA='fünf räume, eine hand, ein berg, ein schatten, und was bauen wir als nächstes? '
r3=lambda q:np.clip(q,0,1)**2*(3-2*np.clip(q,0,1))
# ---------------- Ablauf: steht, wird gelöscht, kurz leer, wird getippt ----------------
STEHT=204; PER=34
def ablauf():
    """je Frame (z, p) des Cursors; z = Zeile 0..1, p = Zeichen"""
    r=np.random.default_rng(3); L=[(1.0,14.0)]*STEHT
    def loesch(z,n,fr): 
        for i in range(1,fr+1): L.append((z,n*(1-(i/fr)**1.18)))
    loesch(1.0,14,30)
    for i in range(1,6): q=float(r3(i/6)); L.append((1-q,11*q))
    L.append((0.0,11.0)); loesch(0.0,11,21); L.extend([(0.0,0.0)]*24)
    def tipp(z,t):
        for i,ch in enumerate(t):
            fr=int(r.integers(4,6))+(1 if ch==' ' else 0)+(1 if i and t[i-1]==' ' else 0)+(3 if ch=='.' else 0)
            for k in range(1,fr+1): L.append((z,i+float(r3(k/3.4))))
    tipp(0.0,Z[0]); L.extend([(0.0,11.0)]*4)
    for i in range(1,8): q=float(r3(i/8)); L.append((q,11*(1-q)))
    L.append((1.0,0.0)); L.extend([(1.0,0.0)]*3); tipp(1.0,Z[1]); assert len(L)<=T,len(L); L.extend([(1.0,14.0)]*(T-len(L))); return [(round(z,3),round(p,2)) for z,p in L]
ABL=ablauf(); nm=lambda z,p:'c%04d_%04d'%(round(z*1000),round(p*100))
def sicht(f):                                            # Cursor sichtbar 1..0, blinkt nur, wenn alles steht
    if f>=STEHT: return 1.0
    q=(f%PER)/FPS; return float(1-r3((q-.56)/.16)*(1-r3((q-.94)/.17)))
if len(sys.argv)>1 and sys.argv[1]=='plan':
    seen=[]; [seen.append((z,p)) for z,p in [(1.0,14.0)]+ABL if (z,p) not in seen]; json.dump([[nm(z,p),z,p] for z,p in seen],open('lagen.json','w'))
    end=max(i for i,x in enumerate(ABL) if x!=(1.0,14.0))+1; print(len(seen),'Lagen, Tippen fertig bei Frame',end,'von',T,'| Bandtempo px/s',round(len(TA)*.372*80/(T/FPS))); sys.exit()
info=json.load(open(D+'info.json')); un,UT,em,adv=info['un'],info['UT'],info['em'],info['adv']; BASE=info['base']
sp=np.array(info['spalten']); u_x=lambda x:float(np.interp(x,sp[:,1],sp[:,0]))
class Bild:
    def __init__(s,tail=True):
        roh=c.load(D+'leer.png'); idp=np.load(D+'id.npy')
        if idp.shape[0]!=2160: idp=cv2.resize(idp,(3840,2160),interpolation=cv2.INTER_NEAREST)
        fr=np.isfinite(idp[...,0])&(idp[...,2]>.5); u=np.where(fr,idp[...,0],0).astype(np.float32); v=np.where(fr,idp[...,1],0).astype(np.float32); s.u,s.v,s.fr=u,v,fr; s.roh=roh
        klein=lambda a:cv2.resize(a.astype(np.float32),(1920,1080),interpolation=cv2.INTER_AREA); s.maske=klein(fr)
        # Papierrelief mit passender Auflösungsstufe
        F=np.load('faser.npy'); R=F.shape[0]; X=(u-un+.12)*R; Y=(1-v)*R; du=np.abs(cv2.Sobel(np.where(fr,u,np.nan),cv2.CV_32F,1,0,ksize=1))/2*R; du=np.nan_to_num(du,nan=30.); lod=np.clip(np.log2(np.maximum(cv2.blur(du,(5,5)),1e-3)),0,5.99); rel=np.zeros(u.shape,np.float32); m=F
        for i in range(7):
            w=np.clip(1-np.abs(lod-i),0,1)
            if w.max()>0: rel+=w*cv2.remap(m,X/2**i,Y/2**i,cv2.INTER_LINEAR,borderMode=cv2.BORDER_REFLECT)
            m=cv2.resize(m,(m.shape[1]//2,m.shape[0]//2),interpolation=cv2.INTER_AREA)
        s.rel2=rel; rel=klein(rel*fr); im=c.seam_match(roh,idp,'L'); im=s.zulauf(roh)
        # Schärfentiefe: scharf um Titel, Zulauf und Textzeilen, weich in den Ecken
        yy,xx=np.mgrid[0:1080,0:1920].astype(np.float32); un1=klein(u)
        s.weich=np.clip(r3((np.hypot((xx-1150)/1250,(yy-520)/760)-.62)/.55)*r3((xx-430)/300),0,1)
        rel=rel*(1-s.weich)+cv2.GaussianBlur(rel,(0,0),3.2)*s.weich; s.pap=im*(1+cfg.RELIEF*rel*s.maske*r3((xx-300)/420))[...,None]
        s.pap=s.pap*(1-s.weich[...,None])+cv2.GaussianBlur(s.pap,(0,0),2.6)*s.weich[...,None]
        # laufende Schrift auf dem kleinen Band, verliert nach rechts ihre Tinte
        x1,x0=cfg.FADE; g=idp.copy(); g[...,0]=np.where(fr&(u<u_x(x0)+.02),u,np.nan); st=c.strip(TA,h=320); s.A=c.Ink(g,st); s.fA=(-(u_x(cfg.SATZENDE))/s.A.P)%1; s.fade=1-r3((un1/np.maximum(s.maske,.01)-u_x(x1))/(u_x(x0)-u_x(x1)))
        # Titel, zeichenweise mit winzigen Schreibmaschinenfehlern
        R2=4600; s.box=None; r=np.random.default_rng(11); ft=ImageFont.truetype(c.PTMONO,int(em*R2),index=0); asc=ft.getmetrics()[0]; s.zeilen=[]
        for z,t in enumerate(Z):
            W=int((15.5*adv)*R2); H=int(1.75*em*R2); tex=np.zeros((H,W),np.float32); by=1.25*em*R2
            for i,ch in enumerate(t):
                if ch==' ': continue
                L=Image.new('L',(W,H),0); ImageDraw.Draw(L).text((i*adv*R2+r.normal(0,.006)*em*R2,by-asc+r.normal(0,.008)*em*R2),ch,font=ft,fill=255); tex=np.maximum(tex,np.asarray(L,np.float32)/255*r.uniform(.95,1.0))
            ys,xs=np.where(fr&(u>UT-.3*em)&(u<UT+15.2*adv)&(v>BASE[z]-.5*em)&(v<BASE[z]+1.2*em)); b=(ys.min()//2*2,ys.max()//2*2+2,xs.min()//2*2,xs.max()//2*2+2); q=np.s_[b[0]:b[1],b[2]:b[3]]
            n=s.rel2[q]; mx=((u[q]-UT)*R2+n*.7).astype(np.float32); my=(by-(v[q]-BASE[z])*R2+n*.6).astype(np.float32); cov=cv2.remap(cv2.GaussianBlur(tex,(0,0),1.3),mx,my,cv2.INTER_AREA if 0 else cv2.INTER_LINEAR,borderValue=0)
            cov=np.clip(cov*(1-.035*np.maximum(n,0)),0,1); s.zeilen.append((b,cov,u[q]))
        s.cc={}; s.tc={}; rr=np.random.default_rng(2); s.n=rr.uniform(-.5,.5,(1080,1920))[...,None].astype(np.float32)
    def zulauf(s,roh):
        # Papierton je Spalte: an der Kante genau Bandfarbe, dann weicher Übergang in das gerenderte Licht (kein Absatz bei x=180)
        X1=300; m=s.maske>.995; sp=np.array([np.median(roh[m[:,x],x],axis=0) if m[:,x].any() else [np.nan]*3 for x in range(X1+60)],np.float32); sp=cv2.GaussianBlur(sp[:,None],(1,9),0)[:,0]
        x=np.arange(X1+60); ziel0=np.repeat(c.CANON[None],X1+60,0); t=np.clip((x-25)/(X1-25),0,1)[:,None]; m1=(sp[X1+20]-sp[X1-20])/40*(X1-25); ziel=(2*t**3-3*t**2+1)*c.CANON+(-2*t**3+3*t**2)*sp[X1]+(t**3-t**2)*m1; ziel[X1:]=sp[X1:]; fak=ziel/sp
        f=np.ones((1,1920,3),np.float32); f[0,:X1+60]=fak; a=s.maske[...,None]; gr=roh.copy(); print('Faktor Zulauf',fak[2].round(3),fak[180].round(3),fak[X1].round(3)); return roh*(1+(f-1)*a)
    def titel(s,z,p):
        out=np.zeros((1080,1920),np.float32)
        for i,(b,cov,u) in enumerate(s.zeilen):
            if i==0: g=cov if z>0 else cov*(u<UT+p*adv+.12*em)
            else: g=cov*(u<UT+p*adv+.12*em) if z>=1 else cov*0
            out[b[0]//2:b[1]//2,b[2]//2:b[3]//2]=np.maximum(out[b[0]//2:b[1]//2,b[2]//2:b[3]//2],cv2.resize(g,((b[3]-b[2])//2,(b[1]-b[0])//2),interpolation=cv2.INTER_AREA))
        return out
    def cur(s,z,p):
        k=nm(z,p)
        if k not in s.cc:
            if len(s.cc)>6: s.cc.pop(next(iter(s.cc)))
            x0,x1,y0,y1=json.load(open(D+k+'.json')); a=c.load(D+k+'.png')[y0+1:y1-1,x0+1:x1-1]; R=s.roh[y0+1:y1-1,x0+1:x1-1]; r=a/np.maximum(R,.02); lum=r.mean(2); al=1-r3((lum-.22)/.2)
            d=cv2.GaussianBlur(np.abs(1-lum),(0,0),4); h,w=lum.shape; yy,xx=np.mgrid[0:h,0:w]; rand=r3(np.minimum(np.minimum(xx,w-1-xx),np.minimum(yy,h-1-yy))/14); g=r3((d-.006)/.02)*rand; s.cc[k]=((y0+1,y1-1,x0+1,x1-1),1+(r-1)*g[...,None],a,al[...,None])
        return s.cc[k]
    def ort(s,f): x0,x1,y0,y1=json.load(open(D+nm(*ABL[f%T])+'.json')); return np.array([x0,y0],float)
    def wisch(s,f):
        # Cursorlage mit Bewegungsunschärfe entlang des Wegs (Belichtung ein halbes Bild)
        bx,r,C,al=s.cur(*ABL[f%T]); d=(s.ort(f+1)-s.ort(f-1))/2*.5; L=float(np.hypot(*d))
        if L<1.5: return bx,r,C,al
        k=int(L/2)+3; K=np.zeros((2*k+1,2*k+1),np.float32); a=(k-d/2)*16; b=(k+d/2)*16; cv2.line(K,tuple(int(round(q)) for q in a),tuple(int(round(q)) for q in b),1.0,1,cv2.LINE_AA,4); K=K.astype(np.float32); K/=K.sum()
        P=lambda A,v:cv2.copyMakeBorder(A,k,k,k,k,cv2.BORDER_CONSTANT,value=v); F=lambda A:cv2.filter2D(A,-1,K,borderType=cv2.BORDER_REPLICATE); al2=F(P(al[...,0],0)); r2=F(P(r*(1-al)+al,(1,1,1))); C2=F(P(C*al,(0,0,0)))/np.maximum(al2,1e-3)[...,None]
        y0,y1,x0,x1=bx; y0,y1,x0,x1=y0-k,y1+k,x0-k,x1+k; cy0,cx0=max(0,-y0),max(0,-x0); cy1,cx1=max(0,y1-1080),max(0,x1-1920); h,w=al2.shape; q=np.s_[cy0:h-cy1,cx0:w-cx1]
        return (y0+cy0,y1-cy1,x0+cx0,x1-cx1),r2[q],C2[q],al2[q][...,None]
    def frame(s,f):
        f=f%T; z,p=ABL[f]; key=(z,p)
        if key not in s.tc:
            if len(s.tc)>4: s.tc.pop(next(iter(s.tc)))
            t=s.titel(z,p); hell=np.clip(np.roll(t,(1,1),(0,1))-t,0,1)*.035; s.tc[key]=(t,hell)
        t,hell=s.tc[key]; cov=s.A.at(s.fA+f/T)*np.clip(s.fade,0,1); im=s.pap*(1+hell[...,None]); im=c.ink(im,np.clip(np.maximum(cov,t),0,1)); a=sicht(f)
        if a>0 and os.path.exists(D+nm(z,p)+".png"):
            (y0,y1,x0,x1),r,C,al=s.wisch(f); q=im[y0:y1,x0:x1]; mit=q*r*(1-al)+C*al; im[y0:y1,x0:x1]=q*(1-a)+mit*a
        return im
if __name__=='__main__':
    m=sys.argv[1]; B=Bild()
    if m=='still': im=B.frame(0); c.still(im,sys.argv[2],int(sys.argv[3]) if len(sys.argv)>3 else 93); print(round(os.path.getsize(sys.argv[2])/1e6,2),'MB')
    if m=='test':
        for f in map(int,sys.argv[2:]): cv2.imwrite(f'f_{f:03d}.png',np.clip(B.frame(f)*255+.5,0,255).astype(np.uint8))
    if m=='seg':
        a,b,crf,i=map(int,sys.argv[2:6]); P=subprocess.Popen(['nice','-n','10','ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s','1920x1080','-r',str(FPS),'-i','-','-an','-vf','scale=out_color_matrix=bt709:out_range=tv','-c:v','libx264','-preset','slow','-threads','3','-crf',str(crf),'-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',f'{D}seg{i}.mp4'],stdin=subprocess.PIPE)
        for f in range(a,b): P.stdin.write(np.clip(B.frame(f)*255+B.n+.5,0,255).astype(np.uint8).tobytes())
        P.stdin.close(); P.wait(); print('seg',a,b)
