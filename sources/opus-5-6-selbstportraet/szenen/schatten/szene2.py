import sys,os,json,math,time; KIT='../../kit'; HERE=KIT+'/../work/schatten/'
sys.path[:0]=[KIT,HERE]; import tape,bpy,numpy as np; from mathutils import Vector
import kg as g
a=json.loads(sys.argv[sys.argv.index('--')+1]); G=lambda k,d: a.get(k,d)
tape.reset(); tape.cycles(G('spp',32),bounces=G('bounces',5),view='Standard',look='None',exposure=-1.)
sc=bpy.context.scene; sc.cycles.sample_clamp_indirect=4; cam=tape.camera(tuple(g.CAM),tuple(g.TARGET),g.LENS); cam.data.clip_start=.5
b=np.load(HERE+a['band']); X,V,Wi=b['X'],b['V'],b['W']; n=len(X); AC=G('quer',7)
T=np.gradient(X,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(X,axis=0),axis=1)*2/(Wi[1:]+Wi[:-1]))]); v=np.linspace(0,1,AC)
VV=X[:,None]+V[:,None]*((v-.5)[None]*Wi[:,None])[:,:,None]; idx=np.arange(n*AC).reshape(n,AC); F=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
me=bpy.data.meshes.new('Band'); me.from_pydata(VV.reshape(-1,3).tolist(),[],F.tolist()); uv=np.stack([np.repeat(s,AC),np.tile(v,n)],1)[F.reshape(-1)]; lay=me.uv_layers.new(name='band'); lay.data.foreach_set('uv',uv.astype(np.float32).ravel()); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); me.update()
ob=bpy.data.objects.new('Band',me); bpy.context.collection.objects.link(ob); ob['band']=1; me.materials.append(tape.tape_material(rough=G('papier',.6),translucent=G('durch',0.)))
# Wand: grosse Fläche, unten weiche Kehle weit ausserhalb des Bildes
bpy.ops.mesh.primitive_plane_add(size=1,location=(0,0,g.Z0),rotation=(math.pi/2,0,0)); w=bpy.context.object; w.scale=(80,60,1)
m=tape.mat('raum','#F5B90F',.9); B=m.node_tree.nodes['Principled BSDF']; B.inputs['Specular IOR Level'].default_value=.0
if 'lin' in a: B.inputs['Base Color'].default_value=(*a['lin'],1)
w.data.materials.append(m)
if G('putz',0):   # ganz feine Wandstruktur
    nt=m.node_tree; tc=nt.nodes.new('ShaderNodeTexCoord'); no=nt.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value=G('putzs',9.); no.inputs['Detail'].default_value=6; bu=nt.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value=G('putz',.1); bu.inputs['Distance'].default_value=.02
    nt.links.new(tc.outputs['Object'],no.inputs['Vector']); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(80,60,1); nt.links.new(tc.outputs['Object'],mp.inputs[0]); nt.links.new(mp.outputs[0],no.inputs['Vector']); nt.links.new(no.outputs[0],bu.inputs['Height']); nt.links.new(bu.outputs[0],B.inputs['Normal'])
# Lampe: winziger Punkt, Helligkeit hängt nicht vom Abstand ab (Falloff konstant), Strahlen echt
l=bpy.data.lights.new('Lampe','POINT'); l.shadow_soft_size=G('radius',.012); l.color=G('lfarbe',(1,.97,.91)); l.energy=1.; l.use_nodes=True; nt=l.node_tree; em=[q for q in nt.nodes if q.type=='EMISSION'][0]; fo=nt.nodes.new('ShaderNodeLightFalloff'); fo.inputs['Strength'].default_value=G('lampe',100.); nt.links.new(fo.outputs['Constant'],em.inputs['Strength'])
lo=bpy.data.objects.new('Lampe',l); bpy.context.collection.objects.link(lo); lo.visible_camera=False
def lampe(p): lo.location=tuple(p)
lampe(G('pos',list(g.LAMPE)))
wn=sc.world.node_tree.nodes['Background']; wn.inputs[0].default_value=(*G('himmel',(1.,.82,.6)),1); wn.inputs[1].default_value=G('welt',.2)
if __name__=='__main__':
    t=time.time()
    if 'out' in a: tape.beauty(HERE+a['out'],G('pct',50)); print('BEAUTY',round(time.time()-t,1))
    if 'id' in a: t=time.time(); tape.id_pass(HERE+a['id'],G('scale',2)); print('ID',round(time.time()-t,1))
    if 'serie' in a:
        for i,p in a['serie']:
            f=f"{HERE}{a['ordner']}/f{i:03d}.png"
            if os.path.exists(f): continue
            t=time.time(); lampe(p); tape.beauty(f+'.tmp.png',G('pct',100)); os.rename(f+'.tmp.png',f); print('F',i,round(time.time()-t,1),flush=True)
