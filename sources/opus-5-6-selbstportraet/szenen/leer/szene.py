# Slide 5 "leer". Aufruf: VAR=... blender -b --factory-startup -P szene.py
import sys, os, math, time, json
KIT='../../kit'; sys.path.insert(0, KIT)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tape, bpy, numpy as np
from mathutils import Vector, Matrix
T0=time.time()
try: os.nice(max(0,10-os.nice(0)))
except OSError: pass
E=os.environ.get; O=os.path.dirname(os.path.abspath(__file__))+'/'
if E('STATES') and E('OUT','st')=='st' and not os.path.exists(O+'FREIGABE'): os.environ.update(OUT='mini2',STATES='1',KOFF='0',PCT='60',SMP='40')   # erst nur Test
NAME=E('NAME','t'); PCT=int(E('PCT','40')); SMP=int(E('SMP','24')); IDS=int(E('IDS','1'))
CFG=E('CFG','cfg'); cfg=__import__(CFG); cfg=sys.modules.get('base2',cfg)
tape.reset(); tape.cycles(SMP, bounces=cfg.BOUNCES, view=cfg.VIEW, look=cfg.LOOK, exposure=cfg.EXPO)
bpy.context.scene.render.threads_mode='FIXED'; bpy.context.scene.render.threads=6
H=cfg.CAMH; F=cfg.FOCAL; hor=cfg.HOR; fpx=F/36*1920
th=math.atan((540-hor)/fpx)                       # Neigung nach unten
cam=tape.camera((0,0,H),(0,math.cos(th),H-math.sin(th)),F)
if cfg.APERT: cam.data.dof.use_dof=True; cam.data.dof.focus_distance=cfg.FOCUS; cam.data.dof.aperture_fstop=F/1000/cfg.APERT
up=(cam.matrix_world.to_3x3()@Vector((0,1,0))).normalized()

def papier():
    m=tape.tape_material(rough=.6); nt=m.node_tree; b=[x for x in nt.nodes if x.type=='BSDF_PRINCIPLED'][0]; g=[x for x in nt.nodes if x.type=='NEW_GEOMETRY'][0]
    r=nt.nodes.new('ShaderNodeMix'); r.data_type='FLOAT'; r.inputs[2].default_value=.62; r.inputs[3].default_value=cfg.BACKROUGH; nt.links.new(g.outputs['Backfacing'],r.inputs[0]); nt.links.new(r.outputs[0],b.inputs['Roughness'])
    # feine Papierfaser: Uv-Rauschen als Bump
    uv=nt.nodes.new('ShaderNodeUVMap'); uv.uv_map='band'; no=nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=cfg.GRAIN; no.inputs['Detail'].default_value=6
    bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=cfg.GRAINS; bu.inputs['Distance'].default_value=.02
    nt.links.new(uv.outputs[0],no.inputs['Vector']); nt.links.new(no.outputs[0],bu.inputs['Height']); nt.links.new(bu.outputs[0],b.inputs['Normal']); return m
# ---------- Bandverlauf: Pixel, Höhe in px, Tiefe oder Bodenkontakt, Neigung ----------
P=[];Wd=[];B=[]
def add(px,py,hp,b,d=None,lift=0.02):
    if d is None:                                 # liegt mit der unteren Kante auf dem Boden
        a=tape.px2world(cam,px,py,1.0); k=H-a.z
        d=(H-lift)/(k+.5*hp/fpx*abs(math.sin(math.radians(b))))
    p=tape.px2world(cam,px,py,d); P.append(list(p)); Wd.append(hp*d/fpx); B.append(b); return p
def addw(x,y,z,w,b): P.append([x,y,z]); Wd.append(w); B.append(b)
sd=tape.seam_depth(cam,1.0)
for x in (-420,-300,-160,0,130,250): add(x,640,80,90-math.degrees(th),sd)
nseam=len(P)
cfg.path(add,addw)
P=np.array(P);Wd=np.array(Wd);B=np.array(B)
def cr(P,X,n):
    """zentripetale Catmull-Rom, X = Zusatzspalten"""
    A=np.hstack([P,X]); A=np.vstack([2*A[0]-A[1],A,2*A[-1]-A[-2]]); Q=A[:,:3]
    k=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1)**.5)]); out=[]
    for i in range(1,len(A)-2):
        t=np.linspace(k[i],k[i+1],120,endpoint=False)[:,None]
        L=lambda a,b,ta,tb:(tb-t)/(tb-ta)*a+(t-ta)/(tb-ta)*b
        A1,A2,A3=L(A[i-1],A[i],k[i-1],k[i]),L(A[i],A[i+1],k[i],k[i+1]),L(A[i+1],A[i+2],k[i+1],k[i+2])
        B1,B2=L(A1,A2,k[i-1],k[i+1]),L(A2,A3,k[i],k[i+2]); out.append(L(B1,B2,k[i],k[i+1]))
    out=np.vstack(out+[A[-2][None]]); s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(out[:,:3],axis=0),axis=1))])
    t=np.linspace(0,s[-1],n); return np.stack([np.interp(t,s,out[:,i]) for i in range(out.shape[1])],1),t
n=6000; A,s=cr(P,np.stack([Wd,B],1),n)
def gauss(A,sig):
    r=int(sig*3.2/(s[1]-s[0])); g=np.exp(-.5*(np.arange(-r,r+1)*(s[1]-s[0])/sig)**2); g/=g.sum()
    pad=np.vstack([2*A[0]-A[1:r+1][::-1],A,2*A[-1]-A[-r-1:-1][::-1]]); return np.stack([np.convolve(pad[:,i],g,'valid') for i in range(A.shape[1])],1)
s0=np.linalg.norm(P[nseam-1]-P[0])                # Ende des geraden Anschlusses
for sig in cfg.SMOOTH:
    G=gauss(A,sig); w=np.clip((s-s0+.6)/(3.0),0,1); w=(w*w*(3-2*w))[:,None]; A=A*(1-w)+G*w
pos,wd,be=A[:,:3],A[:,3],np.radians(A[:,4])
T=np.gradient(pos,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
HH=np.cross([0,0,1.],T); HH/=np.linalg.norm(HH,axis=1)[:,None]; V=np.cross(T,HH)
U=np.cos(be)[:,None]*HH+np.sin(be)[:,None]*V; N=np.cross(T,U)
Lo=pos-U*wd[:,None]/2; Up=pos+U*wd[:,None]/2
if cfg.STATIONS:                                  # vorderer Teil: beide Kanten einzeln geführt
    q=np.array([tape.world2px(cam,p)[0] for p in pos]); last=np.where(q<cfg.JOIN)[0]; last=last[s[last]>s[-1]*.5]
    k=np.arange(len(s)); brk=np.where(np.diff(last)>1)[0]; end=last[brk[0]] if len(brk) else last[-1]
    pick=np.unique(np.concatenate([[0],np.searchsorted(s,np.arange(.0,s[end]-.25,.45)),[end]]))
    def pt(px,py,z):
        a=np.array(tape.px2world(cam,px,py,1.0)); c0=np.array([0,0,H]); r=a-c0; return c0+r*((z-H)/r[2])
    EL,EU=[Lo[i] for i in pick],[Up[i] for i in pick]
    for xL,yL,zL,xU,yU,mode,val in cfg.STATIONS:
        a=pt(xL,yL,zL)
        if mode=='z': b=pt(xU,yU,val)
        else:                                      # Breite = val x Bildlänge, Punkt auf dem Sehstrahl suchen (hintere Lösung)
            dL=(Matrix(cam.matrix_world).inverted()@Vector(a)).z*-1; w=val*math.hypot(xU-xL,yU-yL)*dL/fpx
            c0=np.array([0,0,H]); r=np.array(tape.px2world(cam,xU,yU,1.0))-c0; r/=np.linalg.norm(r); t0=r@(a-c0); h2=((a-c0)@(a-c0))-t0*t0
            b=c0+r*(t0+math.sqrt(max(w*w-h2,0)))
        EL.append(a); EU.append(b)
    EL,EU=np.array(EL),np.array(EU); C2,s=cr((EL+EU)/2,np.hstack([EL,EU]),n); A2=C2[:,3:]
    for sig in cfg.SMOOTH2:
        G=gauss(A2,sig); w=np.clip((s-s0+.6)/3.0,0,1); w=(w*w*(3-2*w))[:,None]; A2=A2*(1-w)+G*w
    G=gauss(A2,cfg.SMOOTHC); q=np.array([tape.world2px(cam,p) for p in (A2[:,:3]+A2[:,3:])/2]); c0=np.where((q[:,1]>720)&(s>s[-1]*.8))[0][0]
    w=np.clip((s-s[c0])/2.2,0,1); w=(w*w*(3-2*w))[:,None]; A2=A2*(1-w)+G*w   # Teppich nach dem Cursor ruhiger
    Lo,Up=A2[:,:3],A2[:,3:]
Lo0,Up0=Lo,Up
def netz(Lo,Up,ph):
    global pos,wd,U,T,N,s
    pos=(Lo+Up)/2; wd=np.linalg.norm(Up-Lo,axis=1); U=(Up-Lo)/wd[:,None]; T=np.gradient(pos,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    N=np.cross(T,U); N/=np.linalg.norm(N,axis=1)[:,None]; s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(pos,axis=0),axis=1))])
    u_=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(pos,axis=0),axis=1)/((wd[1:]+wd[:-1])/2))]); cfg.PH=ph
    Vt=Lo[:,None]*(1-v)[None,:,None]+Up[:,None]*v[None,:,None]; Vt=cfg.post(Vt,u_,v,s,wd); z=Vt[...,2]; Vt[...,2]=np.where(s[:,None]>s[-1]*.7,.5*(z+.012+np.sqrt((z-.012)**2+.05**2)),z); return Vt,u_
ac=cfg.ACROSS; v=np.linspace(0,1,ac); _,u=netz(Lo0,Up0,0.0)          # u aus der Ruhelage, bleibt in allen Zuständen gleich
def zustand(ph):
    cfg.PH=ph; return netz(*cfg.schwung(Lo0,Up0,u),ph)[0]
PHASE=float(E('PHASE','0')); Vtx=zustand(PHASE)
be=np.degrees(np.arctan2(U[:,2],np.linalg.norm(U[:,:2],axis=1)))
idx=np.arange(n*ac).reshape(n,ac); Fc=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
me=bpy.data.meshes.new('Band'); me.from_pydata(Vtx.reshape(-1,3).tolist(),[],Fc.tolist())
uv=np.stack([np.repeat(u,ac),np.tile(v,n)],1)[Fc.reshape(-1)]; lay=me.uv_layers.new(name='band'); lay.data.foreach_set('uv',uv.astype(np.float32).ravel())
me.polygons.foreach_set('use_smooth',np.ones(len(Fc),bool)); me.update()
band=bpy.data.objects.new('Band',me); bpy.context.collection.objects.link(band); band['band']=1; me.materials.append(papier())

# ---------- Cursor ----------
def at(px=None,uu=None):
    if uu is None:
        q=np.array([tape.world2px(cam,p)[0] for p in pos[::10]]); f=np.array(u[::10])
        ok=np.where((f>cfg.CUR_AFTER)&(q>px))[0]; uu=f[ok[0]]
    i=int(np.searchsorted(u,uu)); return i,uu
ci,cu=at(px=cfg.CUR_PX); c=pos[ci]; cw=wd[ci]; t2=T[ci].copy(); t2[2]=0; t2/=np.linalg.norm(t2)
cx,cy,cz=cfg.CUR_SIZE; cx*=cw; cy*=cw; cz*=cw
base=c+U[ci]*cfg.CUR_V*cw+T[ci]*(cx/2+cfg.CUR_GAP*cw)
yaw=math.radians(cfg.CUR_YAW)
bpy.ops.mesh.primitive_cube_add(size=1,location=(base[0],base[1],base[2]+cz/2-cfg.CUR_SINK*cw),rotation=(0,0,yaw)); cur=bpy.context.object; cur.name='Cursor'; cur.scale=(cx,cy,cz+0)
bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
bv=cur.modifiers.new('b','BEVEL'); bv.width=.02*cw; bv.segments=4
cm=tape.mat('cur','#17110E',.5); cm.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=.3; cur.data.materials.append(cm)

# ---------- Raum ----------
def room():
    prof=[]; D,R,Z=cfg.WALL,cfg.COVE,60
    prof.append((-30,0)); prof.append((D-R,0))
    for i in range(1,33):
        a=i/32*math.pi/2; prof.append((D-R+R*math.sin(a),R-R*math.cos(a)))
    prof.append((D,Z)); vs=[];fs=[]
    for (y,z) in prof: vs+= [(-90,y,z),(90,y,z)]
    for i in range(len(prof)-1): fs.append((2*i,2*i+1,2*i+3,2*i+2))
    m=bpy.data.meshes.new('Raum'); m.from_pydata(vs,[],fs); m.polygons.foreach_set('use_smooth',[True]*len(fs)); m.update()
    o=bpy.data.objects.new('Raum',m); bpy.context.collection.objects.link(o); mt=tape.mat('raum','#35C481',.85); mt.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(*cfg.GREEN,1); mt.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value=.25
    nt=mt.node_tree; b=nt.nodes['Principled BSDF']; lp=nt.nodes.new('ShaderNodeLightPath'); mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'
    mx.inputs[6].default_value=(*cfg.GREEN,1); mx.inputs[7].default_value=(*cfg.BOUNCE,1); nt.links.new(lp.outputs['Is Diffuse Ray'],mx.inputs[0]); nt.links.new(mx.outputs[2],b.inputs['Base Color'])
    m.materials.append(mt); return o
raum=room()
cfg.lights(tape,bpy,math,Vector)
info=dict(u_cur=float(cu), u_edge=float(cu+cfg.CUR_GAP*0), u_end=float(u[-1]), cursor_px=tape.world2px(cam,c)[:2])
_z=[tape.world2px(cam,cur.matrix_world@Vector(q)) for q in ((0,0,-cz/2),(0,0,cz/2))]; _l=[min(tape.world2px(cam,cur.matrix_world@Vector((a*cx/2,b*cy/2,z*cz/2)))[0] for a in (-1,1) for b in (-1,1)) for z in (-1,1)]
info['stele']=dict(mitte=[[q[0],q[1]] for q in _z],links=[[_l[0],_z[0][1]],[_l[1],_z[1][1]]])
# Plan ausgeben
print('PLAN  u   px   py    d    x     y     z    w  beta')
for i in range(0,n,n//46):
    a=tape.world2px(cam,pos[i]); print('%6.1f %6.0f %6.0f %5.1f %6.2f %6.2f %5.2f %5.2f %5.0f'%(u[i],a[0],a[1],a[2],*pos[i],wd[i],be[i]))
# sichtbare Rückseite: Bereich für den Textwechsel
C=np.array([0,0,H]); fac=((C-pos)*N).sum(1)/np.linalg.norm(C-pos,axis=1); bk=np.where(fac<-.05)[0]
if len(bk): info['back']=[float(u[bk[0]]),float(u[bk[-1]])]
pr=lambda A:np.array([tape.world2px(cam,p) for p in A]); np.savez(O+NAME+'_e.npz',L0=pr(Lo),U0=pr(Up),L=pr(Vtx[:,0]),U=pr(Vtx[:,-1]),s=s)
json.dump(info,open(O+NAME+'.json','w')); print(info)
if E('DRY'): sys.exit()
blende=bpy.data.objects.get('Blende')
def setz(ph):
    me.vertices.foreach_set('co',zustand(ph).astype(np.float32).ravel()); me.update()
    if blende: blende.location.x=.5*math.sin(2*math.pi*ph)
def fenster(b):
    r=bpy.context.scene.render; r.use_border=b is not None
    if b: r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=b[0]/1920,b[1]/1920,1-b[3]/1080,1-b[2]/1080
OFFB=(1440,1920,420,800)
def shoot(sfx,**k):
    t=time.time(); tape.beauty(O+NAME+sfx+'.png',PCT); print('BEAUTY',sfx,round(time.time()-t,1),flush=True)
def leer(sfx):
    cur.hide_render=True; fenster(OFFB); shoot(sfx); fenster(None); cur.hide_render=False
if E('STATES'):                                   # Film: K Zustände, Cursor aus nur für die ersten KO
    K,KO=int(E('STATES')),int(E('KOFF')); D=O+E('OUT','st')+'/'; os.makedirs(D,exist_ok=True); NAME=E('OUT','st')+'/'
    json.dump(info,open(D+'info.json','w')); done=0
    for k in range(K):
        if os.path.exists(D+'ok%02d'%k): continue
        if done and time.time()-T0+(time.time()-T0)/done*1.1>float(E('BUDGET','165')): print('Zeitbudget erreicht vor',k); break
        setz(k/K); shoot('s%02d'%k)
        if k<=KO: leer('off%02d'%k)
        tape.id_pass(D+'id%02d.npy'%k,scale=2)
        if k: a=np.load(D+'id%02d.npy'%k); np.save(D+'id%02d.npy'%k,a[0:1160,1660:3720])
        open(D+'ok%02d'%k,'w').close(); done+=1
    print('FERTIG' if all(os.path.exists(D+'ok%02d'%k) for k in range(K)) else 'OFFEN',round(time.time()-T0)); sys.exit()
if blende: blende.location.x=.5*math.sin(2*math.pi*PHASE)
if E('BLINK'): leer('_off')
if not E('IDONLY'): shoot('')
if IDS: t=time.time(); tape.id_pass(O+NAME+'.npy',scale=IDS); print('ID',round(time.time()-t,1))
