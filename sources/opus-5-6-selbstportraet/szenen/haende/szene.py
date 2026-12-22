import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE, HERE+'/../../kit']
import tape, bpy, math, json, numpy as np, hand as H, band as B, ei
from mathutils import Vector, Matrix
arg=dict(a.split('=') for a in (sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []))
PCT=int(arg.get('pct',40)); SMP=int(arg.get('smp',24)); OUT=arg.get('out','t'); SOLID=int(arg.get('solid',0))
# ---- Lage der Hand im Raum
PHI=float(arg.get('phi',-50)); ROLL=float(arg.get('roll',24)); PITCH=float(arg.get('pitch',-6)); POS=(float(arg.get('x',12.3)),0,float(arg.get('z',-7.3))); SCALE=float(arg.get('sc',1.045)); GAP=float(arg.get('gap',1.5)); WF=float(arg.get('wf',1.0)); WP=float(arg.get('wp',1.15))
from lage import handmatrix
R,T0=handmatrix(PHI,ROLL,PITCH,POS,SCALE); W=lambda p: np.asarray(p)@R.T+T0
def build_bands(cam, griff, breath=0.0):
    pose=dict(H.POSE); pose['zeige']=griff['zeige']; b=breath
    pose['mittel']=(pose['mittel'][0]+1.6*b,pose['mittel'][1]+2.2*b,pose['mittel'][2]+1.2*b,pose['mittel'][3]); pose['ring']=(pose['ring'][0]+2.0*b,pose['ring'][1]+2.4*b,pose['ring'][2]+1.2*b,pose['ring'][3]); pose['klein']=(pose['klein'][0]+2.4*b,pose['klein'][1]+2.6*b,pose['klein'][2]+1.4*b,pose['klein'][3])
    F={n:H.finger(n,pose) for n in H.MCP}; F['daumen']=H.thumb(griff['daumen']); P=H.Palm(F['daumen'])
    out={}; th_f=PHI*math.pi/180
    ws=lambda e: tuple(W(x) for x in e)
    #            t0, Breite, Ganghöhe, Phase
    spec={n:(t0,w*WF,w*WF*GAP,ph) for n,(t0,w,ph) in dict(zeige=(-1.0,.96,2.2),mittel=(-1.0,.98,2.3),ring=tuple(float(q) for q in arg.get('ri','-1.0,.94,2.3').split(',')),klein=tuple(float(q) for q in arg.get('kl','-.45,.84,3.0').split(',')),daumen=(3.3,1.0,2.6)).items()}
    for n,(t0,w,p,ph) in spec.items(): out[n]=ws(B.wind_finger(F[n],t0,w,p,ph))
    dep=tape.seam_depth(cam,1.0)            # Tiefe je cm Bandbreite
    WS=1.42                                  # Bandbreite am Slide-Rand
    def seam(side,y,run): return [(np.array(p),np.array(u)) for p,u in tape.seam(cam,side,y,WS,run)]
    # Hauptband: Rand links -> Handwurzel -> Handteller
    PG=WP*GAP; pal=B.mid(ws(B.wind_palm(P,T_IN,T_TOP,WP,PG,th_f+A_IN,off=TOPOFF))); st=int(200*.055)
    ctl=[np.concatenate([p,u,[WS]]) for p,u in seam('L',720,(0,170))]
    px=lambda x,y,d: np.array(tape.px2world(cam,x,y,d)); d0=dep*WS
    for x,y,d,u,w in FLUG: ctl.append(np.concatenate([px(x,y+5*breath*math.sin((x-400)/800*math.pi),d0+d),np.array(u,float),[w]]))
    ctl+=[np.concatenate([pal[0][i],pal[1][i],[pal[2][i]]]) for i in range(0,st*5,st)]
    fl=B.catmull(ctl); fl=twist(fl,cam); cut=np.argmin(np.linalg.norm(fl[:,:3]-pal[0][st*2],axis=1)); M=np.vstack([fl[:cut],np.column_stack([pal[0],pal[1],pal[2]])[st*2+1:]]); out['haupt']=M
    # Unterarm von unten -> löst sich -> Rand rechts
    t0=T_OUT-11*PG; nn=int(abs(T_OUT-t0)/PG*200); arm=B.mid(ws(B.wind_palm(P,t0,T_OUT,WP,PG,th_f+A_OUT+nn*B.TAU/200))); ctl=[np.concatenate([arm[0][i],arm[1][i],[arm[2][i]]]) for i in range(len(arm[0])-1-st*4,len(arm[0]),st)]
    for x,y,d,u,w in FLUG_R: ctl.append(np.concatenate([px(x,y,d0+d),np.array(u,float),[w]]))
    ctl+=[np.concatenate([p,u,[WS]]) for p,u in seam('R',860,(0,70))]
    if 'dbg' in arg:
        for i in range(len(arm[0])-1-200,len(arm[0]),25): print('px arm',np.round(tape.world2px(cam,arm[0][i]),1), 'Kante',round(d0,1))
    fl=B.catmull(ctl); A=np.column_stack([arm[0],arm[1],arm[2]]); e=len(A)-1-st*2; cut=np.argmin(np.linalg.norm(fl[:,:3]-A[e,:3],axis=1)); out['arm']=np.vstack([A[:e],fl[cut:]])
    return out,F,P
TOPOFF=lambda t: .04+.16*B.sm((t-7.0)/1.6)
T_IN,A_IN,T_TOP,T_OUT,A_OUT=1.2,.95,float(arg.get('tt',9.25)),-.75,.55
#  x, y (px), Tiefe hinter der Kante (cm), up, Breite
FLUG=[(420,718,1.0,(0,0,1),1.40),(690,731,2.6,(.0,-.1,1),1.35),(850,794,3.6,(.25,-.1,1),1.31),(1000,884,4.6,(.35,-.05,1),1.26),(1170,936,5.4,(.15,0,1),1.2)]
FLUG_R=[(1575,884,2.9,(-.05,0,1),1.24),(1690,866,1.0,(0,0,1),1.34),(1775,861,.2,(0,0,1),1.40)]
TW=arg.get('tw','')
def twist(fl,cam):
    if not TW: return fl
    a,b,n=[float(q) for q in TW.split(',')]; x=np.array([tape.world2px(cam,q[:3])[0] for q in fl]); psi=B.sm((x-a)/(b-a))*n*2*np.pi
    T=np.gradient(fl[:,:3],axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; U=fl[:,3:6]-(fl[:,3:6]*T).sum(1)[:,None]*T; U/=np.linalg.norm(U,axis=1)[:,None]
    fl=fl.copy(); fl[:,3:6]=U*np.cos(psi)[:,None]+np.cross(T,U)*np.sin(psi)[:,None]; return fl
def ribbon(M, name, u0=0.0, across=5, curl=0.0):
    if isinstance(M,tuple): p,u,w=B.mid(M); M=np.column_stack([p,u,w])
    M=B.resample(M,.06); p,u,w=M[:,:3],M[:,3:6],M[:,6]; n=len(p)
    T=np.gradient(p,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-12
    U=u-.0*T; U/=np.linalg.norm(U,axis=1)[:,None]; N=np.cross(T,U)
    ds=np.linalg.norm(np.diff(p,axis=0),axis=1); s=np.concatenate([[0],np.cumsum(ds/((w[1:]+w[:-1])/2))])+u0; v=np.linspace(0,1,across)
    V=p[:,None]+U[:,None]*((v-.5)[None,:]*w[:,None])[...,None]+N[:,None]*(curl*w[:,None]*(1-(2*v-1)**2)[None,:])[...,None]
    idx=np.arange(n*across).reshape(n,across); F=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
    me=bpy.data.meshes.new(name); me.from_pydata(V.reshape(-1,3).tolist(),[],F.tolist())
    uv=np.stack([np.repeat(s,across),np.tile(v,n)],1)[F.reshape(-1)]; lay=me.uv_layers.new(name='band'); lay.data.foreach_set('uv',uv.astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); me.update(); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); o['band']=1; me.materials.append(tape.tape_material()); return o
def grid(V, name, m):
    n,k=V.shape[:2]; idx=np.arange(n*k).reshape(n,k); F=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
    me=bpy.data.meshes.new(name); me.from_pydata(V.reshape(-1,3).tolist(),[],F.tolist()); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); me.materials.append(m); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); return o
def egg(m):
    e=ei.EGG; a,b,c=ei.egg_frame(); t=np.linspace(0,np.pi,60); f=np.linspace(0,2*np.pi,97); t,f=np.meshgrid(t,f,indexing='ij'); z=np.cos(t); k=1-e['taper']*z; r=np.sin(t)*k*e['r']
    return grid(W(e['c']+(z*e['h'])[...,None]*a+(r*np.cos(f))[...,None]*b+(r*np.sin(f))[...,None]*c)[:,::-1],'Ei',m)
def room(m, wall=float(arg.get('wall',13)), floor=-17.5, rad=16., x=90.):
    a=np.linspace(0,np.pi/2,40); yz=[(-70,floor)]+[(wall-rad+rad*math.sin(q),floor+rad-rad*math.cos(q)) for q in a]+[(wall,70)]
    V=np.array([[(X,y,z) for X in (x,-x)] for y,z in yz]); return grid(V,'Raum',m)
def bounce(m):
    # indirektes Licht der Wand etwas neutraler, sonst wird das Papier rosa
    nt=m.node_tree; b=nt.nodes['Principled BSDF']; lp=nt.nodes.new('ShaderNodeLightPath'); mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'
    mx.inputs[6].default_value=(*tape.lin(RAUM),1); mx.inputs[7].default_value=(*tape.lin(arg.get('bn','#BC8E7D')),1); nt.links.new(lp.outputs['Is Diffuse Ray'],mx.inputs[0]); nt.links.new(mx.outputs[2],b.inputs['Base Color'])
def setup():
    tape.reset(); tape.cycles(SMP,bounces=5,view=arg.get('view_t','Khronos PBR Neutral'),look='None',exposure=float(arg.get('ex',-.12))); cam=tape.camera((0,-55.6,0),(0,0,0),50)
    raum=tape.mat('raum',RAUM,.85); bounce(raum); room(raum)
    global KEY; KEY=tape.area(tuple(float(q) for q in arg.get('lp','-37,-42,27').split(',')),(9,0,0),float(arg.get('ls',3)),float(arg.get('key',50000))); tape.area((30,-30,6),(8,0,0),20,float(arg.get('fill',900)))
    w=bpy.context.scene.world.node_tree.nodes['Background']; w.inputs[0].default_value=tuple(float(q) for q in arg.get('wc','.95,.965,.95').split(','))+(1,); w.inputs[1].default_value=.35
    return cam
RAUM=arg.get('raum','#EC4A34')
def licht(b):
    p=Vector([float(q) for q in arg.get('lp','-37,-42,27').split(',')])+Vector((2.6*b,0,-.8*b)); KEY.location=p; KEY.rotation_euler=(Vector((9,0,0))-p).to_track_quat('-Z','Y').to_euler()
def bandset(cam,griff,b):
    for o in [o for o in bpy.data.objects if 'band' in o]: me=o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    O,F,P=build_bands(cam,griff,b)
    for i,(n,M) in enumerate(O.items()): ribbon(M,n,u0=0 if n=='haupt' else 3.7*i)
    licht(b); return F,P
if __name__=='__main__' and 'maske' in arg:      # maske=von,bis : Deckung von Hand, Ei, Band gegen die Wand (geglättet, gleicher Filter wie das Schönbild)
    import time; griff=json.load(open(HERE+'/griff.json')); cam=setup(); eo=egg(tape.mat('ei','#EFE6D8',.75)); D=HERE+'/masken'; os.makedirs(D,exist_ok=True); a,b=[int(q) for q in arg['maske'].split(',')]
    def em(n,v):
        m=bpy.data.materials.new(n); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); e=nt.nodes.new('ShaderNodeEmission'); e.inputs[0].default_value=(v,v,v,1); o=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0],o.inputs[0]); return m
    weiss,schwarz=em('w',1),em('s',0); sc=bpy.context.scene; r=sc.render; c=sc.cycles; sc.world=None; c.samples=32; c.use_adaptive_sampling=False; c.use_denoising=False; c.max_bounces=0
    sc.view_settings.view_transform='Raw'; sc.view_settings.look='None'; sc.view_settings.exposure=0; r.resolution_percentage=100; r.image_settings.file_format='PNG'; r.image_settings.color_mode='BW'; r.image_settings.color_depth='16'
    bpy.data.objects['Raum'].data.materials[0]=schwarz; eo.data.materials[0]=weiss; t=time.time()
    for k in range(a,b):
        if os.path.exists(f'{D}/{k:02d}.png'): continue
        bandset(cam,griff,k/60)
        for o in sc.objects:
            if 'band' in o: o.data.materials[0]=weiss
            if o.type=='LIGHT': o.hide_render=True
        r.filepath=f'{D}/{k:02d}.png'; bpy.ops.render.render(write_still=True)
    print('ZEIT Masken',a,b,round(time.time()-t,1)); sys.exit()
if __name__=='__main__' and 'keys' in arg:
    import time; griff=json.load(open(HERE+'/griff.json')); cam=setup(); egg(tape.mat('ei','#EFE6D8',.75)); n=int(arg['keys']); D=HERE+'/keys'; os.makedirs(D,exist_ok=True)
    for k in range(n):
        if os.path.exists(f'{D}/{k:02d}.npy'): continue
        t=time.time(); bandset(cam,griff,k/(n-1)); tape.beauty(f'{D}/{k:02d}.png',100); t1=time.time(); tape.id_pass(f'{D}/{k:02d}.npy',scale=2); print('ZEIT Schlüsselbild',k,round(t1-t,1),round(time.time()-t1,1),flush=True)
    sys.exit()
if __name__=='__main__':
    import time; griff=json.load(open(HERE+'/griff.json')); cam=setup(); O,F,P=build_bands(cam,griff,float(arg.get('b',0)))
    if SOLID:
        m=tape.mat('h','#F3EFE6'); th=np.linspace(0,2*np.pi,49)
        for n,f in F.items(): a,b=np.meshgrid(np.linspace(-1,f.tmax,90),th,indexing='ij'); grid(W(f.S(a,b)),n,m)
        a,b=np.meshgrid(np.linspace(-13,9.6,120),th,indexing='ij'); grid(W(P.S(a,b)),'palm',m)
    if SOLID!=1:
        for i,(n,M) in enumerate(O.items()): ribbon(M,n,u0=0 if n=='haupt' else 3.7*i)
    egg(tape.mat('ei','#EFE6D8',.75))
    for n,f in F.items(): print(n,'Spitze px',np.round(tape.world2px(cam,W(f.at(f.L)))[:2]))
    if 'view' in arg:     # Kontrollansichten: um die Hand herum
        a=float(arg['view'])*math.pi/180; c=Vector(W(np.array([0.5,8,3]))); cam2=tape.camera(c+Vector((math.sin(a)*55,-math.cos(a)*55,4)),c,50)
    t=time.time(); tape.beauty(f'{HERE}/{OUT}.png',PCT); print('ZEIT',round(time.time()-t,1))
    if int(arg.get('id',0)): tape.id_pass(f'{HERE}/{OUT}.npy',scale=int(arg['id']))
