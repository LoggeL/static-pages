# Slide 5, weißes Makro. Immer: ../../kit/gpu.sh blender -b --factory-startup -P s5.py   (Einstellungen per Umgebung)
import sys, os, math, time, json
T0=time.time(); KIT='../../kit'; O=os.path.dirname(os.path.abspath(__file__))+'/'; sys.path[:0]=[KIT,O]
import tape, bpy, numpy as np
from mathutils import Vector, Matrix
import importlib; E=os.environ.get; cfg=importlib.import_module(E('CFG','g5'))
NAME=E('NAME','n'); PCT=int(E('PCT','50')); SMP=int(E('SMP','32')); D=O+NAME+'/'; os.makedirs(D,exist_ok=True)
tape.reset(); tape.cycles(SMP,bounces=5,view='Khronos PBR Neutral',look='None',exposure=cfg.EXPO); sc=bpy.context.scene; sc.render.threads_mode='FIXED'; sc.render.threads=6
F=cfg.FOCAL; f=F/36*1920; cam=tape.camera((0,0,0),(0,1,0),F); px=lambda x,y,d:np.array(tape.px2world(cam,x,y,d)); w2p=lambda p:tape.world2px(cam,p)
# ---- Blatt: ebenes Rechteckband, kommt schräg auf die Kamera zu ----
a=math.radians(cfg.YAW); Tn=np.array([math.cos(a),-math.sin(a),-math.sin(a)*(540-cfg.HOR)/f]); Tn/=np.linalg.norm(Tn)
tau=math.radians(cfg.LEAN); Un=np.array([0,math.sin(tau),math.cos(tau)]); Un-=Un@Tn*Tn; Un/=np.linalg.norm(Un); Nn=np.cross(Tn,Un)
C0=px(cfg.CPX,cfg.CPY,cfg.CD); W2=cfg.CH*cfg.CD/f
def blatt(x):                                       # Mittellinienpunkt, dessen Bild bei Spalte x liegt
    X=(x-960)/f; t=(X*C0[1]-C0[0])/(Tn[0]-X*Tn[1]); return C0+Tn*t
sd=tape.seam_depth(cam,1.0); EL,EU=[],[]
for x in (-420,-300,-160,0,90,180): EL.append(px(x,cfg.KY+40,sd)); EU.append(px(x,cfg.KY-40,sd))
ns=len(EL); dz=blatt(cfg.NEAR[0])[1]
for x,yu,yl,q in cfg.FLARE: d=sd+(dz-sd)*q; EL.append(px(x,yl,d)); EU.append(px(x,yu,d))
for x in cfg.NEAR: c=blatt(x); EL.append(c-Un*W2/2); EU.append(c+Un*W2/2)
A=np.hstack([EL,EU]); C=(A[:,:3]+A[:,3:])/2
def cr(Q,X,n):
    A=np.hstack([Q,X]); A=np.vstack([2*A[0]-A[1],A,2*A[-1]-A[-2]]); Q=A[:,:3]; k=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(Q,axis=0),axis=1)**.5)]); out=[]
    for i in range(1,len(A)-2):
        t=np.linspace(k[i],k[i+1],160,endpoint=False)[:,None]; L=lambda a,b,ta,tb:(tb-t)/(tb-ta)*a+(t-ta)/(tb-ta)*b
        A1,A2,A3=L(A[i-1],A[i],k[i-1],k[i]),L(A[i],A[i+1],k[i],k[i+1]),L(A[i+1],A[i+2],k[i+1],k[i+2]); out.append(L(L(A1,A2,k[i-1],k[i+1]),L(A2,A3,k[i],k[i+2]),k[i],k[i+1]))
    out=np.vstack(out+[A[-2][None]]); s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(out[:,:3],axis=0),axis=1))]); t=np.linspace(0,s[-1],n)
    return np.stack([np.interp(t,s,out[:,i]) for i in range(out.shape[1])],1),t
n=5000; Q,s=cr(C,A,n); Q=Q[:,3:]; s0=np.linalg.norm(C[ns-1]-C[0]); r3=lambda q:np.clip(q,0,1)**2*(3-2*np.clip(q,0,1))
def gauss(A,sig):
    r=int(sig*3.2/(s[1]-s[0])); g=np.exp(-.5*(np.arange(-r,r+1)*(s[1]-s[0])/sig)**2); g/=g.sum(); pad=np.vstack([2*A[0]-A[1:r+1][::-1],A,2*A[-1]-A[-r-1:-1][::-1]])
    return np.stack([np.convolve(pad[:,i],g,'valid') for i in range(A.shape[1])],1)
for sig in cfg.SMOOTH: w=r3((s-s0+.3)/2.0)[:,None]; Q=Q*(1-w)+gauss(Q,sig)*w
Lo,Up=Q[:,:3],Q[:,3:]; pos=(Lo+Up)/2; wd=np.linalg.norm(Up-Lo,axis=1); u=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(pos,axis=0),axis=1)/((wd[1:]+wd[:-1])/2))])
U=(Up-Lo)/wd[:,None]; T=np.gradient(pos,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; N=np.cross(T,U); N/=np.linalg.norm(N,axis=1)[:,None]
q=np.array([w2p(p) for p in pos]); ac=61; v=np.linspace(0,1,ac)
un=float(np.interp(cfg.NEAR[0],q[:,0],u)); nah=r3((u-un+.12)/.5)[:,None]       # 0 im Zulauf, 1 auf dem Blatt
def wolb(uu,vv): return cfg.wolb(uu-un,vv)
Vt=Lo[:,None]*(1-v)[None,:,None]+Up[:,None]*v[None,:,None]+N[:,None]*(wolb(u[:,None],v[None,:])*nah*wd[:,None])[...,None]
idx=np.arange(n*ac).reshape(n,ac); Fc=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
me=bpy.data.meshes.new('Band'); me.from_pydata(Vt.reshape(-1,3).tolist(),[],Fc.tolist()); uv=np.stack([np.repeat(u,ac),np.tile(v,n)],1)[Fc.reshape(-1)]
me.uv_layers.new(name='band').data.foreach_set('uv',uv.astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth',np.ones(len(Fc),bool)); me.update()
band=bpy.data.objects.new('Band',me); bpy.context.collection.objects.link(band); band['band']=1; me.materials.append(tape.tape_material(rough=.7))
# ---- Punkt auf dem Blatt aus (u,v) ----
def auf(uu,vv,h=0.0):
    i=min(max(int(np.searchsorted(u,uu)),1),n-1); g=(uu-u[i-1])/(u[i]-u[i-1]); L=lambda A:A[i-1]*(1-g)+A[i]*g
    ww=float(L(wd)); Nl=L(N); return L(Lo)*(1-vv)+L(Up)*vv+Nl*ww*(float(wolb(np.array(uu),np.array(vv)))*float(r3((uu-un+.12)/.5))+h), L(T),L(U),Nl,ww
# ---- Cursor: Quader in Zeilenhöhe, liegt mit der Breitseite auf dem Papier ----
em=cfg.EM; adv=.6*em; UT=un+cfg.TU
def cursor(z,p):                                    # Zeile z (0/1), Position p in Zeichen
    bx,by,bz=cfg.BAR; uu=UT+p*adv+(cfg.BARGAP+bx/2)*em; vv=cfg.BASE[0]*(1-z)+cfg.BASE[1]*z+cfg.BARV*em; P,t,uq,nn,ww=auf(uu,vv); e=em*ww
    M=Matrix((( *t,),( *uq,),( *nn,))).transposed().to_4x4(); M.translation=Vector(P+nn*bz*e/2); return M,(bx*e,by*e,bz*e)
bpy.ops.mesh.primitive_cube_add(size=1); cur=bpy.context.object; cur.name='Cursor'; M,dim=cursor(1,14); cur.scale=dim; bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
bv=cur.modifiers.new('b','BEVEL'); bv.width=.03*em*W2; bv.segments=5; cm=tape.mat('cur','#17110E',.42); cur.data.materials.append(cm)
bpy.context.view_layer.update()
def setz(z,p): cur.matrix_world=cursor(z,p)[0]; bpy.context.view_layer.update()
setz(1,14)
# ---- Raum: grüne Wand ----
bpy.ops.mesh.primitive_plane_add(size=300,location=(0,cfg.WALL,0),rotation=(math.pi/2,0,0)); wall=bpy.context.object; wall.name='Raum'; mt=tape.mat('raum','#35C481',.85); wall.data.materials.append(mt)
nt=mt.node_tree; b=nt.nodes['Principled BSDF']; b.inputs['Specular IOR Level'].default_value=.2; lp=nt.nodes.new('ShaderNodeLightPath'); mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'
mx.inputs[6].default_value=(*cfg.GREEN,1); mx.inputs[7].default_value=(.45,.5,.45,1); nt.links.new(lp.outputs['Is Diffuse Ray'],mx.inputs[0]); nt.links.new(mx.outputs[2],b.inputs['Base Color'])
# ---- Licht: Streiflicht in Blattkoordinaten (el über dem Blatt, phi nach unten rechts) ----
el,ph=math.radians(cfg.SUNEL),math.radians(cfg.SUNPHI); d=math.cos(el)*(math.cos(ph)*Tn-math.sin(ph)*Un)-math.sin(el)*Nn
l=bpy.data.lights.new('Sonne','SUN'); l.energy=cfg.SUNE; l.angle=math.radians(cfg.SUNA); l.color=(1,.965,.90); o=bpy.data.objects.new('Sonne',l); bpy.context.collection.objects.link(o); o.rotation_euler=Vector(d).to_track_quat('-Z','Y').to_euler()
w=sc.world.node_tree.nodes['Background']; w.inputs[0].default_value=(.94,.97,1,1); w.inputs[1].default_value=cfg.WORLD
if cfg.FILL: g=tape.area((-14,-6,10),(-6,14,-2),9,cfg.FILL,(1,.98,.96)); g.data.use_shadow=False
# ---- Kenndaten für compose ----
def p2(uu,vv): return list(w2p(auf(uu,vv)[0])[:2])
info=dict(un=un,UT=UT,em=em,adv=adv,W2=float(W2),base=cfg.BASE,bargap=cfg.BARGAP,gitter=[[uu,vv,*p2(uu,vv)] for uu in np.linspace(un+.05,un+1.35,14) for vv in np.linspace(.1,.95,10)],
  el_tail=float(math.degrees(math.asin(np.clip(-(d@N[int(np.searchsorted(q[:,0],60))]),-1,1)))),el_blatt=cfg.SUNEL, spalten=[[float(u[i]),float(q[i,0])] for i in range(0,n,25) if 0<q[i,0]<2300])
json.dump(info,open(D+'info.json','w')); print('KANTE',w2p(Lo[np.searchsorted(q[:,0],0)])[:2],w2p(Up[np.searchsorted(q[:,0],0)])[:2],'Licht am Zulauf',round(info['el_tail']),'W2',round(W2,2))
print('TITEL links/rechts',p2(UT,cfg.BASE[0]),p2(UT+14*adv,cfg.BASE[1]),'em px',[round(math.dist(p2(UT+k*adv,cfg.BASE[1]),p2(UT+k*adv,cfg.BASE[1]+em))) for k in (0,7,14)])
np.savez(D+'e.npz',L=np.array([w2p(p) for p in Lo]),U=np.array([w2p(p) for p in Up]),s=s)
def fenster(b):
    r=sc.render; r.use_border=b is not None
    if b: r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=b[0]/1920,b[1]/1920,1-b[3]/1080,1-b[2]/1080
def feld():                                          # Bildausschnitt mit Cursor und Schatten
    M=cur.matrix_world; P=[]; hv=[Vector(c) for c in cur.bound_box]; un_=Vector(Nn)
    for c in hv:
        p=M@c; h=(p-Vector(auf(UT,.5)[0])).dot(un_); P+=[p,p+Vector(d)*max(h,0)/math.sin(el)*1.35]
    q=np.array([w2p(p)[:2] for p in P]); m=44; return [max(0,int(q[:,0].min()-m)),min(1920,int(q[:,0].max()+m)),max(0,int(q[:,1].min()-m)),min(1080,int(q[:,1].max()+m))]
def shoot(name): t=time.time(); tape.beauty(D+name,PCT); return round(time.time()-t,1)
if E('LEER','1')=='1' and not os.path.exists(D+'leer.png'):
    cur.hide_render=True; print('LEER',shoot('leer.png')); t=time.time(); tape.id_pass(D+'id.npy',scale=int(E('IDS','2'))); print('ID',round(time.time()-t,1)); cur.hide_render=False
if E('LAGEN'):                                       # Liste [[name,z,p],...] mit Zeitbudget
    done=0; lag=json.load(open(E('LAGEN'))); offen=[x for x in lag if not os.path.exists(D+x[0]+'.json')]; t1=time.time()
    for k,(nm,z,p) in enumerate(offen):
        if k and time.time()-T0+(time.time()-t1)/k*1.2>float(E('BUDGET','160')): break
        setz(z,p); fb=feld(); fenster(fb); shoot(nm+'.png'); json.dump(fb,open(D+nm+'.json','w')); done+=1
    print('FERTIG' if done==len(offen) else 'OFFEN',done,'von',len(offen),round(time.time()-T0))
