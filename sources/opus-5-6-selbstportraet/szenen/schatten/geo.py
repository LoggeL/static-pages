"""Schattenkunst: Geometrie nur mit numpy. Bild-Pixel <-> Welt, Sonne, Glyphen, Bandlösung, schnelle Vorschau."""
import numpy as np
W0,H0=1920,1080
LENS=100.; F=LENS/36*W0
W=.5                                   # Bandbreite
DS=W*F/80                              # Tiefe der Kantenebene
RS=.785; DW=DS/RS                       # Wand auf der Blickachse
PITCH=np.radians(16.)
VP=np.array([9600.,-330.])             # Fluchtpunkt der Sonnenstrahlen im Bild
Z0=6.6
R=np.array([1.,0,0]); FW=np.array([0,np.cos(PITCH),-np.sin(PITCH)]); UP=np.array([0,np.sin(PITCH),np.cos(PITCH)])
CAM=np.array([0,-DW*np.cos(PITCH),Z0+DW*np.sin(PITCH)]); TARGET=np.array([0,0,Z0])
nrm=lambda a: a/(np.linalg.norm(a,axis=-1,keepdims=True)+1e-12)
def ray(px):
    px=np.atleast_2d(np.asarray(px,float)); return (px[:,:1]-W0/2)/F*R-(px[:,1:2]-H0/2)/F*UP+FW
def px2w(px,depth): return CAM+ray(px)*np.reshape(depth,(-1,1))
def w2px(P):
    q=np.atleast_2d(P)-CAM; z=q@FW; return np.stack([W0/2+q@R/z*F,H0/2-q@UP/z*F],1),z
def sun_dir(vp=VP): return nrm(ray(vp)[0])
SUN=sun_dir()
def on_wall(px): r=ray(px); return CAM+r*(-CAM[1]/r[:,1:2])
def shadow(P,d=None):
    d=SUN if d is None else d; P=np.atleast_2d(P); return P+d*(-P[:,1:2]/d[1])
def t_for_x(Q,sx):
    """t so, dass Q - t*SUN im Bild bei x=sx liegt"""
    k=(np.asarray(sx,float)-W0/2)/F; q=Q-CAM
    a=q@R; b=SUN@R; c=q@FW; e=SUN@FW      # (a-tb)=k(c-te)
    return (a-k*c)/(b-k*e)
if __name__=='__main__':
    print('Sonne',SUN,'Höhe',np.degrees(np.arcsin(-SUN[2])),'Azimut',np.degrees(np.arctan2(SUN[0],SUN[1])))
    print('Kamera',CAM,'DW',DW,'DS',DS)
    for p in ([0,600],[110,600],[960,640],[1920,640]): print(p,w2px(shadow(px2w([p],DS)))[0])
    q=on_wall([[960,1080],[960,900],[960,0]]); print('Wand z unten/900/oben',q[:,2])
    for x in (930,1400,1830):
        Q=on_wall([[x,244],[x,526]])
        for sx in (450,950):
            t=t_for_x(Q,sx); print(x,sx,'t',t,'S',w2px(Q-t[:,None]*SUN)[0].round().tolist(),'Tiefe/DW',(w2px(Q-t[:,None]*SUN)[1]/DW).round(3))
