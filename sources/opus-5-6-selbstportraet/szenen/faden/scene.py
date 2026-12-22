"""blender -b --factory-startup -P scene.py -- base <pct> <samples>"""
import sys; sys.path.insert(0,'../../kit'); sys.path.insert(0,'./')
import tape, bpy, math, os, time, numpy as np
from mathutils import Vector
import cam as CM
A=sys.argv[sys.argv.index('--')+1:]; mode=A[0]
O='./'; g=np.load(O+'geo.npz')
sc=tape.reset(); tape.cycles(int(A[2]) if len(A)>2 else 64,bounces=4,view='Raw',look='None')
cam=tape.camera((0,0,0),(0,math.cos(CM.TH),-math.sin(CM.TH)),CM.LENS); cam.data.clip_end=5000; cam.data.clip_start=.1
def paper(name,col,rough=.6,trans=0.):
    m=tape.tape_material(front=col,back=(.03,.03,.034),rough=rough,name=name); return m
def ground(name,xs,ys,H,m,dz=0):
    ny,nx=H.shape; X,Y=np.meshgrid(xs,ys); V=np.stack([X,Y,H+dz],-1).reshape(-1,3).astype(np.float32); i=np.arange(ny*nx).reshape(ny,nx)
    F=np.stack([i[:-1,:-1],i[:-1,1:],i[1:,1:],i[1:,:-1]],-1).reshape(-1,4); return mesh(name,V,F,m)
def mesh(name,V,F,m,uv=None):
    me=bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.astype(np.float32).ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel())
    me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(len(F),dtype=np.int32)*4); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
    if uv is not None: l=me.uv_layers.new(name='band'); l.data.foreach_set('uv',uv.astype(np.float32).ravel())
    me.validate(); ob=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(ob); me.materials.append(m); return ob
def strips(name,sel,m,across=3,curl=.03,seed=3):
    r=np.random.default_rng(seed); off=np.concatenate([[0],np.cumsum(g['n'])]); v=np.linspace(0,1,across); VV=[];FF=[];UV=[];b=0
    for k in sel:
        P=g['P'][off[k]:off[k+1]]; U=g['U'][off[k]:off[k+1]]; W=g['W'][k]; n=len(P); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9; N=np.cross(T,U)
        c=1-(2*v-1)**2; V=P[:,None]+U[:,None]*(v*W)[None,:,None]+N[:,None]*(curl*W*c)[None,:,None]
        s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))])/W+r.uniform(0,21); i=np.arange(n*across).reshape(n,across)
        F=np.stack([i[:-1,:-1],i[1:,:-1],i[1:,1:],i[:-1,1:]],-1).reshape(-1,4); VV.append(V.reshape(-1,3)); FF.append(F+b); UV.append(np.stack([np.repeat(s,across),np.tile(v,n)],1)[F.reshape(-1)]); b+=n*across
    ob=mesh(name,np.vstack(VV),np.vstack(FF),m,np.vstack(UV)); ob['band']=1; return ob
PAP=(.80,.80,.80)
core=tape.mat('kern','#0C1018',.95); core2=tape.mat('kern2','#1A2130',.9)
def stapel(m):
    """Boden als dicht gestapeltes Papier: feine Kanten nach Hoehe"""
    nt=m.node_tree; N_=nt.nodes; L_=nt.links; b=N_['Principled BSDF']; geo=N_.new('ShaderNodeNewGeometry'); sx=N_.new('ShaderNodeSeparateXYZ'); L_.new(geo.outputs['Position'],sx.inputs[0])
    no=N_.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=.11; no.inputs['Detail'].default_value=2; L_.new(geo.outputs['Position'],no.inputs['Vector'])
    def ma(op,*v):
        n=N_.new('ShaderNodeMath'); n.operation=op
        for i,x in enumerate(v): (L_.new(x,n.inputs[i]) if hasattr(x,'links') else setattr(n.inputs[i],'default_value',x))
        return n.outputs[0]
    z=ma('ADD',sx.outputs[2],ma('MULTIPLY',no.outputs[0],.7)); fern=ma('MULTIPLY',ma('SUBTRACT',sx.outputs[1],62.),1/40.); fern=ma('MINIMUM',ma('MAXIMUM',fern,0.),1.)
    def lin_(per):                                       # Papierkante hell, Fuge dunkel
        f=ma('FRACT',ma('DIVIDE',z,per)); d=ma('ABSOLUTE',ma('SUBTRACT',f,.5)); return ma('MINIMUM',ma('MAXIMUM',ma('MULTIPLY',ma('SUBTRACT',.47,d),7.),0.),1.)
    v=ma('ADD',ma('MULTIPLY',ma('ADD',.42,ma('MULTIPLY',lin_(.17),.58)),ma('SUBTRACT',1.,fern)),ma('MULTIPLY',ma('ADD',.30,ma('MULTIPLY',lin_(1.0),.70)),fern)); v=ma('MULTIPLY',v,ma('ADD',.30,ma('MULTIPLY',fern,.32))); tal=ma('MINIMUM',ma('MAXIMUM',ma('MULTIPLY',ma('ADD',sx.outputs[2],37.),.14),0.),1.); v=ma('MULTIPLY',v,tal)
    co=N_.new('ShaderNodeCombineColor'); [L_.new(ma('ADD',v,.012+.004*i),co.inputs[i]) for i in range(3)]; L_.new(co.outputs[0],b.inputs['Base Color'])
stapel(core)
_H=g['Hg'].copy(); _ix=(g['xs']>-44)&(g['xs']<61); _iy=(g['ys']<139); _H[np.ix_(_iy,_ix)]-=6.; ground('Berg',g['xs'],g['ys'],_H,core,0); ground('BergF',g['xf'],g['yf'],g['Hf'],core,0); ground('Fern1',g['x1'],g['y1'],g['H1'],core2); ground('Fern2',g['x2'],g['y2'],g['H2'],core2)
mp=paper('Lagen',PAP); mp=tape.tape_material(front=PAP,back=(.22,.23,.26),rough=.6,name='Lagen2'); _o=np.concatenate([[0],np.cumsum(g['n'])]); _nah=[k for k in range(len(g['n'])) if g['P'][_o[k]:_o[k+1],1].mean()<62]; _s=set(_nah)
strips('Lagen',[k for k in range(len(g['n'])) if k not in _s],mp); strips('LagenNah',_nah,mp,seed=4).visible_shadow=False
weg=tape.tape(g['weg'],g['wegU'],1.0,name='Weg',across=7,curl=.03,u0=-900); weg.data.materials.clear(); weg.data.materials.append(paper('WegM',tape.TAPE))
# Mond
def sun(az,el,power,ang,col):
    l=bpy.data.lights.new('Mond','SUN'); l.energy=power; l.angle=math.radians(ang); l.color=col; o=bpy.data.objects.new('Mond',l); bpy.context.collection.objects.link(o)
    d=Vector((math.sin(math.radians(az))*math.cos(math.radians(el)),math.cos(math.radians(az))*math.cos(math.radians(el)),math.sin(math.radians(el)))); o.rotation_euler=d.to_track_quat('Z','Y').to_euler(); return o
nur=bpy.data.collections.new('NurWeg'); nur.objects.link(weg)
def nurweg(o): o.light_linking.receiver_collection=nur; return o
AZ,EL=(float(os.environ.get('AZ',-105)),float(os.environ.get('EL',30)))
mond=sun(AZ,EL,3.7,1.5,(.62,.78,1.0)); hilfe=nurweg(sun(-150,48,1.05,8,(.97,.97,1.0))); mondw=nurweg(sun(AZ,EL,1.9,1.5,(.93,.95,1.0)))
ohne=bpy.data.collections.new('OhneWeg'); ohne.objects.link(weg); mond.light_linking.receiver_collection=ohne; ohne.collection_objects[0].light_linking.link_state='EXCLUDE'
w=sc.world.node_tree.nodes['Background']; w.inputs[0].default_value=(.32,.5,1.0,1); w.inputs[1].default_value=.075
def exr(path,pct,passes=True):
    import OpenImageIO as oiio
    r=sc.render; vl=bpy.context.view_layer; vl.use_pass_position=passes; vl.use_pass_normal=False; r.resolution_percentage=pct; s=r.image_settings; s.media_type='MULTI_LAYER_IMAGE'; s.file_format='OPEN_EXR_MULTILAYER'; s.color_depth='32'; s.color_mode='RGBA'; r.film_transparent=True; s.exr_codec='ZIP'; r.filepath=path+'.exr'; bpy.ops.render.render(write_still=True)
    i=oiio.ImageInput.open(path+'.exr'); names=[]; a=[]; k=0
    while i.seek_subimage(k,0): names+=list(i.spec().channelnames); a.append(np.array(i.read_image(k,0,0,i.spec().nchannels,'float32')).reshape(i.spec().height,i.spec().width,-1)); k+=1
    a=np.concatenate(a,-1); i.close(); os.remove(path+'.exr')
    def pick(k):
        ix=[j for j,n in enumerate(names) if ('.'+k+'.') in ('.'+n)]
        if len(ix)<3: raise SystemExit('Kanaele: '+str(names))
        order={'R':0,'G':1,'B':2,'X':0,'Y':1,'Z':2}; ix=[j for j in ix if names[j].split('.')[-1].upper() in order]; ix.sort(key=lambda j:order[names[j].split('.')[-1].upper()]); return a[...,ix[:3]]
    np.save(path+'.npy',np.concatenate([pick('Combined'),a[...,[j for j,n in enumerate(names) if 'Combined' in n and n.endswith('.A')][:1]]],-1).astype(np.float16)); 
    if passes: np.save(path+'_pos.npy',pick('Position').astype(np.float32))
def idp(path,scale):
    sc.render.film_transparent=False
    s=sc.render.image_settings; s.media_type='IMAGE'; tape.id_pass(path,scale)

# ---------------- Bergsteiger
import figur
FX=float(os.environ.get('FX',902)); FH=float(os.environ.get('FH',1.72))/1.8
q=g['wegpx']; half=len(q)//2; i0=int(np.argmin(np.abs(q[:half,0]-FX)+1e3*((q[:half,2]<34)|(q[:half,2]>62)))); WP=g['weg'][i0]; WU=g['wegU'][i0]/np.linalg.norm(g['wegU'][i0]); WT=g['weg'][i0+12]-g['weg'][i0-12]; grade=WT[2]/np.linalg.norm(WT[:2]); hx=np.array([WT[0],WT[1],0])/np.linalg.norm(WT[:2]); hy=np.array([-hx[1],hx[0],0]); bank=float(WU[2]/max(1e-6,WU@hy))
WN=np.cross(WT/np.linalg.norm(WT),WU); print('Figur bei',q[i0],'Steigung',round(grade,2),'Quer',round(bank,2),'Breite px',CM.F/q[i0,2])
MATS={'hose':'#20242E','stulpe':'#2B303C','schuh':'#15171C','jacke':'#3E4C6C','ruck':'#5E3730','rolle':'#2E3444','haut':'#8C6B58','muetze':'#2A3040','lampe_g':'#222222','lampe':'#FFFFFF','hand':'#22262F','stock':'#A8ACB4'}
OB={}
def mat2(n,h):
    m=tape.mat('F_'+n,h,.7); 
    if n=='lampe': b=m.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value=(1,.62,.28,1); b.inputs['Emission Strength'].default_value=0
    return m
def pose(ph,yaw):
    parts,lamp,look=figur.body(ph,grade,yaw,bank*0+bank); M=np.stack([hx,hy,[0,0,1]],1)*FH; O0=WP+WN*.03-np.array([0,0,0])
    for n,(V,F) in parts.items():
        V=V@M.T+O0
        if n in OB: OB[n].data.vertices.foreach_set('co',V.astype(np.float32).ravel()); OB[n].data.update()
        else: OB[n]=mesh('F_'+n,V,F,mat2(n,MATS[n]))
    return O0+M@lamp, M@look/FH
def show(v):
    for o in OB.values(): o.hide_render=not v
_x,_y=int(q[i0,0]),int(q[i0,1]); CROP=(_x-190,_x+270,_y-200,_y+120)          # x0,x1,y0,y1 im Bild
def crop(on,box=CROP):
    r=sc.render; r.use_border=on; r.use_crop_to_border=on
    if on: r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=box[0]/1920,box[1]/1920,1-box[3]/1080,1-box[2]/1080
def lampe(pos,look):
    l=bpy.data.lights.get('Stirn'); 
    if not l:
        l=bpy.data.lights.new('Stirn','SPOT'); l.energy=float(os.environ.get('LP',230)); l.color=(1.0,.60,.26); l.spot_size=math.radians(58); l.spot_blend=.95; l.shadow_soft_size=.06; l.use_nodes=True; nt=l.node_tree; fo=nt.nodes.new('ShaderNodeLightFalloff'); fo.inputs[0].default_value=1; em_=[n for n in nt.nodes if n.type=='EMISSION'][0]; nt.links.new(fo.outputs['Linear'],em_.inputs['Strength']); o=bpy.data.objects.new('Stirn',l); bpy.context.collection.objects.link(o)
    o=bpy.data.objects['Stirn']; d=Vector(look); o.location=Vector(pos)+d*.09; o.rotation_euler=d.to_track_quat('-Z','Y').to_euler(); return o
def lampe_link():
    k=bpy.data.collections.get('Schein') or bpy.data.collections.new('Schein'); 
    for ob in [weg]+list(OB.values()):
        if ob.name not in k.objects: k.objects.link(ob)
    bpy.data.objects['Stirn'].light_linking.receiver_collection=k
def ziel(lp,yaw,vor=3.3):
    k=min(len(q)-1,i0+int(vor/(g['wegs'][1]-g['wegs'][0]))); d=g['weg'][k]-lp; c_,s_=math.cos(yaw),math.sin(yaw); d=np.array([c_*d[0]-s_*d[1],s_*d[0]+c_*d[1],d[2]]); return d/np.linalg.norm(d)
def maske(path):
    """Deckung der Figur, geglaettet"""
    m=bpy.data.materials.get('_w') or bpy.data.materials.new('_w'); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear(); e=nt.nodes.new('ShaderNodeEmission'); o_=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0],o_.inputs[0])
    hid=[]; 
    for ob in sc.objects:
        if ob.name.startswith('F_'): continue
        if ob.type in('MESH','LIGHT') and not ob.hide_render: hid.append(ob); ob.hide_render=True
    sv=[(ob,ob.data.materials[0]) for ob in OB.values()]
    for ob,_ in sv: ob.data.materials[0]=m
    w_=sc.world; sc.world=None; n=sc.cycles.samples; dn=sc.cycles.use_denoising; sc.cycles.samples=32; sc.cycles.use_denoising=False; exr(path,100,False); sc.cycles.samples=n; sc.cycles.use_denoising=dn; sc.world=w_
    for ob,mm in sv: ob.data.materials[0]=mm
    for ob in hid: ob.hide_render=False
def nurlampe(on):
    mond.hide_render=on; hilfe.hide_render=on; mondw.hide_render=on; w.inputs[1].default_value=0 if on else .075
    if 'Stirn' in bpy.data.objects: bpy.data.objects['Stirn'].hide_render=not on
    if 'lampe' in OB: OB['lampe'].data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=60 if on else 0
if mode=='base':
    t=time.time(); exr(O+'base',int(A[1])); print('BASE',time.time()-t)
    t=time.time(); cy=sc.cycles; o_=(cy.samples,cy.use_denoising,cy.use_adaptive_sampling,cy.pixel_filter_type,cy.filter_width); cy.samples=1; cy.use_denoising=False; cy.use_adaptive_sampling=False; cy.pixel_filter_type='BOX'; cy.filter_width=.01
    exr(O+'p2',200); os.remove(O+'p2.npy'); cy.samples,cy.use_denoising,cy.use_adaptive_sampling,cy.pixel_filter_type,cy.filter_width=o_; print('POS',time.time()-t)
    t=time.time(); idp(O+'id.npy',2); print('ID',time.time()-t)
if mode=='fig':                                     # fig pct samples frames(list) ordner
    os.makedirs(O+'fig',exist_ok=True); _k=min(len(q)-1,i0+int(3.0/(g['wegs'][1]-g['wegs'][0]))); np.save(O+'fig/box.npy',np.array(list(CROP)+[q[_k,0],q[_k,1],q[i0,0],q[i0,1]])); fr=[int(v) for v in A[3].split(',')] if len(A)>3 and ',' in A[3] else (range(int(A[3])) if len(A)>3 and int(A[3])>1 else [0]); NF=60; t=time.time()
    crop(True)
    if not os.path.exists(O+'fig/leer.npy'): exr(O+'fig/leer',100,False)
    for f in fr:
        if os.path.exists(O+f'fig/pos{f:02d}.npy'): continue
        ph=f/30; yaw=math.radians(5)*math.sin(2*math.pi*f/NF); lp,_=pose(ph%1,.0); look=ziel(lp,yaw)
        hl=np.array([look[0],look[1]]); y2=math.atan2(hl@hy[:2],hl@hx[:2]); lp,_=pose(ph%1,y2*.9); lampe(lp,look); lampe_link(); show(True)
        nurlampe(False); exr(O+f'fig/mond{f:02d}',100,False); nurlampe(True); exr(O+f'fig/lampe{f:02d}',100,False); nurlampe(False); maske(O+f'fig/maske{f:02d}')
        p=cam.matrix_world.inverted()@Vector(lp); fp=CM.F; np.save(O+f'fig/pos{f:02d}.npy',np.array([960+p.x/-p.z*fp,540-p.y/-p.z*fp,-p.z]))
    print('FIG',len(list(fr)),time.time()-t)

if mode=='mond':                                    # mond <samples> <von> <bis> <anzahl>
    os.makedirs(O+'mond',exist_ok=True); K=int(A[4]); sc.cycles.samples=int(A[1])
    for k in range(int(A[2]),int(A[3])):
        if os.path.exists(O+f'mond/m{k:02d}.npy'): continue
        x=k/max(1,K-1); az=-113+16*x; el=27+7*x
        for l in (mond,mondw):
            d=Vector((math.sin(math.radians(az))*math.cos(math.radians(el)),math.cos(math.radians(az))*math.cos(math.radians(el)),math.sin(math.radians(el)))); l.rotation_euler=d.to_track_quat('Z','Y').to_euler()
        t=time.time(); exr(O+f'mond/m{k:02d}',100,False); print('MOND',k,round(time.time()-t,1),flush=True)
