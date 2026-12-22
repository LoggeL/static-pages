"""Schattenkunst mit Punktlicht. Frontale Kamera, Wand y=0. Alles, was Geometrie ist."""
import numpy as np
W0,H0=1920,1080
LENS=220.; F=LENS/36*W0
WS=.5; WK=.215                         # Bandbreite an der Kante / im Knäuel (Welt)
DS=WS*F/80; RS=.565; DW=DS/RS; Z0=20.
R=np.array([1.,0,0]); FW=np.array([0,1.,0]); UP=np.array([0,0,1.]); CAM=np.array([0,-DW,Z0]); TARGET=np.array([0,0,Z0])
YK=760                                # Kantenhöhe links und rechts
PX=61.5/WK                               # "Papier-Pixel" je Einheit: Bandbreite im Knäuel = 61.5
nrm=lambda a: a/(np.linalg.norm(a,axis=-1,keepdims=True)+1e-12)
def ray(px):
    px=np.atleast_2d(np.asarray(px,float)); return (px[:,:1]-W0/2)/F*R-(px[:,1:2]-H0/2)/F*UP+FW
def px2w(px,depth): return CAM+ray(px)*np.reshape(depth,(-1,1))
def w2px(P):
    q=np.atleast_2d(P)-CAM; z=q[:,1]; return np.stack([W0/2+q[:,0]/z*F,H0/2-q[:,2]/z*F],1),z
def on_wall(px): return px2w(px,DW)
LI=np.array([1372.,640.]); RL=.5      # Lampe: Ort im Bild, Tiefe
LAMPE=px2w([LI],RL*DW)[0]
def shadow(P,L=None):
    L=LAMPE if L is None else L; P=np.atleast_2d(P); d=P-L; k=np.maximum(d[:,1:2],1e-3); return L+d*(-L[1]/k)
# ---------- Glyphen (Bildpixel auf der Wand) ----------
YT,YB=62,634; SW=112.; SWO=82.; SWS=82.; SWK=104.; X0=112
BREITE=dict(a=SW,b=SW,c=SW,d=SW,k=SWK,o=SWO,q=SWO,s=SWS)
def arc(cx,cy,rx,ry,a0,a1,n=400):
    a=np.radians(np.linspace(a0,a1,n)); return np.stack([cx+rx*np.cos(a),cy+ry*np.sin(a)],1)
def three(x):
    h=SW/2; t,b=YT+h,YB-h; m=t+(b-t)*.472; cx=x+h+142
    up=np.vstack([arc(cx-4,(t+m)/2,130,(m-t)/2,-155,90),[[cx-62,m]]]); lo=np.vstack([[[cx-62,m]],arc(cx,(m+b)/2,142,(b-m)/2,-90,155)]); return up,lo
def glyphs():
    a,b=three(X0); c,d=three(X0+602); kx=X0+398+92; px=X0+1112; h=SWO/2; rx,ry=79,97
    k=np.array([[kx+16,YB-104],[kx-22,YB+48]],float)
    o=arc(px+h+rx,YT+h+ry,rx,ry,-150,-150+396); q=arc(px+576-h-rx,YB-h-ry,rx,ry,150,150+396)
    s=np.array([[px+432,YT+14],[px+146,YB-14]],float)
    return dict(a=a,b=b,k=k,c=c,d=d,o=o,s=s,q=q)
def rs(p,n):
    s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(p,axis=0),axis=1))]; t=np.linspace(0,s[-1],n); return np.stack([np.interp(t,s,p[:,i]) for i in range(p.shape[1])],1)
def maske(s=.5,ss=4):
    import cv2
    im=np.zeros((int(H0*s)*ss,int(W0*s)*ss),np.uint8)
    for k,g in glyphs().items():
        g=rs(g,500); t=nrm(np.gradient(g,axis=0)); n=np.stack([-t[:,1],t[:,0]],1)*BREITE[k]/2
        for i in range(len(g)-1): cv2.fillConvexPoly(im,(np.stack([g[i]-n[i],g[i]+n[i],g[i+1]+n[i+1],g[i+1]-n[i+1]])*s*ss*16).astype(np.int32),255,cv2.LINE_8,4)
    return cv2.resize(im,None,fx=1/ss,fy=1/ss,interpolation=cv2.INTER_AREA)/255.
if __name__=='__main__':
    import cv2
    m=maske(1.,2); im=np.ones((1080,1920,3))*np.array([15,185,245]); im=im*(1-.6*m[...,None]); cv2.circle(im,(1290,590),6,(255,255,255),-1); cv2.rectangle(im,(1000,440),(1450,812),(255,0,0),2)
    cv2.rectangle(im,(0,720),(1920,800),(230,240,245),-1); cv2.imwrite('glyph.png',im); print('DW',DW,'Lampe',LAMPE,'Einheit im Knäuel px',F/(.57*DW))
    for x in (0,1000,1920): print(x,w2px(shadow(px2w([[x,720]],DS)))[0])
