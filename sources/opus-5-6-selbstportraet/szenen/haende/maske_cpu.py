"""Objektmaske ohne Blender: alles liegt vor der Wand, also ist die Deckung die Vereinigung der projizierten Flächen. Gleiche Geometrie wie szene.py."""
import sys, os, types, json, numpy as np, cv2
FX=50/36*1920; CAM=np.array([0,-55.6,0.])
t=types.ModuleType('tape')
t.seam_depth=lambda cam,w,px=80: w*FX/px
t.px2world=lambda cam,x,y,d: CAM+np.array([(x-960)/FX*d, d, -(y-540)/FX*d])
t.world2px=lambda cam,p: (960+(p[0]-CAM[0])/(p[1]-CAM[1])*FX, 540-(p[2]-CAM[2])/(p[1]-CAM[1])*FX, p[1]-CAM[1])
def seam(cam,side,y,width,run=(0,260),px=80):
    d=t.seam_depth(cam,width,px); xs=[-420,-300,-160,0,run[1]*.5,run[1]] if side=='L' else [1920-run[1],1920-run[1]*.5,1920,2080,2220,2340]
    return [(t.px2world(cam,x,y,d),np.array([0,0,1.])) for x in xs]
t.seam=seam; sys.modules['tape']=t; sys.modules['bpy']=types.ModuleType('bpy'); m=types.ModuleType('mathutils'); m.Vector=m.Matrix=object; sys.modules['mathutils']=m
a=sys.argv[1:]; sys.argv=['x']; import szene as z, ei, band as B
SS=6; proj=lambda P: np.stack([960+(P[...,0])/(P[...,1]+55.6)*FX, 540-P[...,2]/(P[...,1]+55.6)*FX],-1)
def eimaske():
    e=ei.EGG; u,b,c=ei.egg_frame(); q,f=np.meshgrid(np.linspace(0,np.pi,60),np.linspace(0,2*np.pi,97),indexing='ij'); zc=np.cos(q); k=1-e['taper']*zc; r=np.sin(q)*k*e['r']
    return cv2.convexHull(proj(z.W(e['c']+(zc*e['h'])[...,None]*u+(r*np.cos(f))[...,None]*b+(r*np.sin(f))[...,None]*c)).reshape(-1,2).astype(np.float32))[:,0]
def maske(b, griff):
    O,_,_=z.build_bands(None,griff,b); im=np.zeros((1080*SS,1920*SS),np.uint8); polys=[eimaske()]
    for M in O.values():
        if isinstance(M,tuple): p,u,w=B.mid(M); M=np.column_stack([p,u,w])
        M=B.resample(M,.06); p,u,w=M[:,:3],M[:,3:6],M[:,6:]; u=u/np.linalg.norm(u,axis=1,keepdims=True); lo,up=proj(p-u*w/2),proj(p+u*w/2)
        polys+=list(np.stack([lo[:-1],lo[1:],up[1:],up[:-1]],1))
    for q in polys: cv2.fillConvexPoly(im,np.round((np.clip(q,-500,2500)*SS-.5)*16).astype(np.int32),255,cv2.LINE_8,4)
    f=im.astype(np.float32)/255; f=cv2.GaussianBlur(f,(0,0),SS*SIG) if SIG else f; return cv2.resize(f,(1920,1080),interpolation=cv2.INTER_AREA)
SIG=.12
if __name__=='__main__':
    griff=json.load(open('griff.json')); os.makedirs('masken_cpu',exist_ok=True)
    for k in range(int(a[0]),int(a[1])):
        f=f'masken_cpu/{k:02d}.png'
        if not os.path.exists(f): cv2.imwrite(f,np.round(maske(k/60,griff)*65535).astype(np.uint16))
