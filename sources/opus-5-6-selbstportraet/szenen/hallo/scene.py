import os; WAND=[float(x) for x in os.environ.get("WAND","6,6").split(",")]
import sys; sys.path.insert(0,'../../kit'); import tape, bpy, math, numpy as np, time
from mathutils import Vector
a=sys.argv[sys.argv.index('--')+1:]; src,out=a[0],a[1]; pct=int(a[2]) if len(a)>2 else 40; spp=int(a[3]) if len(a)>3 else 24
O='./'
d=np.load(O+src+'.npz'); W=1.0; D,DS,H,LENS=[float(d[k]) for k in ('D','DS','H','LENS')]; pos,up,tag=d['pos'],d['up'],d['tag']
tape.reset(); tape.cycles(spp,bounces=6); cam=tape.camera((0,0,H),(0,10,H),LENS)
b=tape.tape(pos,up,W,across=9)
# Papierkante der Rolle
m=tag=='roll'; T=np.gradient(pos,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]; N=np.cross(T,up)
def rim(m,t,name,ext=26):
    a,b=np.where(m)[0][[0,-1]]; i=np.arange(a-ext,b+ext+1); w=np.clip(np.minimum(i-(a-ext),b+ext-i)/ext,0,1)[:,None]*t/2
    e=pos[i]+up[i]*(W*.5+.002); n=N[i]; V=np.stack([e-n*w,e+n*w],1); F=[(2*j,2*j+1,2*j+3,2*j+2) for j in range(len(i)-1)]
    me=bpy.data.meshes.new(name); me.from_pydata(V.reshape(-1,3).tolist(),[],F); me.update(); o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o)
    me.materials.append(tape.mat('Kante','#F3EFE6',.7))
if m.any(): rim(m,.047,'Rand')
from mathutils.bvhtree import BVHTree
if m.any():
    P0=[v.co[:] for v in b.data.vertices]; PG=[p.vertices[:] for p in b.data.polygons]; bv=BVHTree.FromPolygons(P0,PG); mc=8
    hit=sorted({(round(i//mc*.05,1),round(j//mc*.05,1)) for i,j in bv.overlap(bv) if j//mc-i//mc>12}); print('DURCHDRINGUNG',len(hit),[(h,str(tag[int(h[0]/.05)]),str(tag[int(h[1]/.05)])) for h in hit[::max(1,len(hit)//8)]])
# Raum mit Hohlkehle
YW=DS+WAND[0]; Rk=WAND[1]; prof=[(-6,0),(YW-Rk,0)]+[(YW-Rk+Rk*math.sin(t),Rk-Rk*math.cos(t)) for t in np.linspace(0,math.pi/2,48)[1:]]+[(YW,40)]
V=[(x,y,z) for y,z in prof for x in (-70,70)]; F=[(2*i,2*i+1,2*i+3,2*i+2) for i in range(len(prof)-1)]
me=bpy.data.meshes.new('Raum'); me.from_pydata(V,[],F); me.polygons.foreach_set('use_smooth',[True]*len(F)); me.update(); ro=bpy.data.objects.new('Raum',me); bpy.context.collection.objects.link(ro)
me.materials.append(tape.mat("Raum","#1B34E0",.9)); me.materials[0].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value=(.0065,.035,.84,1); _p=me.materials[0].node_tree.nodes["Principled BSDF"]; _p.inputs["Emission Color"].default_value=(*tape.lin("#1B34E0"),1); _p.inputs["Emission Strength"].default_value=float(os.environ.get("GLUT",".10"))
nt=me.materials[0].node_tree; lp=nt.nodes.new('ShaderNodeLightPath'); mu=nt.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; mu.inputs[1].default_value=float(os.environ.get('NEUTRAL','.4')); nt.links.new(lp.outputs['Is Diffuse Ray'],mu.inputs[0])
mx=nt.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[6].default_value=_p.inputs['Base Color'].default_value; mx.inputs[7].default_value=(.34,.33,.30,1); nt.links.new(mu.outputs[0],mx.inputs[0]); nt.links.new(mx.outputs[2],_p.inputs['Base Color'])
import importlib.util
sp=importlib.util.spec_from_file_location('licht',O+'licht.py'); L=importlib.util.module_from_spec(sp); sp.loader.exec_module(L); L.setup(tape,bpy,D,DS,H)
def fahrt(q):
    """q=0..1: Kamera gleitet nach links/unten, versetzte Projektion haelt die Ebene der Slide-Kante (Tiefe DS) exakt fest. Licht wandert mit."""
    dx,dz=-1.15*q,-.45*q; cam.location=(dx,0,H+dz); cam.data.shift_x=-dx*80/1920; cam.data.shift_y=-dz*80/1920; L.licht(q)
def paket(npy,ziel):
    """ID-Bild auf den Bandbereich beschnitten und als 16 Bit gepackt."""
    d=np.load(npy); k=d.shape[0]//1080; ok=np.isfinite(d[...,0]); ys,xs=np.where(ok); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; c=d[y0:y1,x0:x1]; o=ok[y0:y1,x0:x1]
    np.savez(ziel,box=(y0,y1,x0,x1),k=k,u=np.where(o,np.clip(np.nan_to_num(c[...,0])/85*65000,0,65000),65535).astype(np.uint16),v=(c[...,1].clip(0,1)*65535).astype(np.uint16),f=c[...,2]>.5); os.remove(npy)
if __name__=='__main__':
    if 'FRAMES' in os.environ:
        f0,f1,NF=[int(x) for x in os.environ['FRAMES'].split(',')]; tape.cycles(spp,bounces=6); L.ansicht()
        for f in range(f0,f1):
            if os.path.exists(O+f'f/{f:03d}.npz'): continue
            fahrt(math.sin(math.pi*f/NF)**2); t=time.time(); tape.beauty(O+f'f/{f:03d}.png',100); tape.id_pass(O+f'f/{f:03d}.npy',scale=2); paket(O+f'f/{f:03d}.npy',O+f'f/{f:03d}.npz'); print('BILD',f,round(time.time()-t,1),flush=True)
        sys.exit()
    q=float(os.environ.get("Q","0")); fahrt(q)
    t=time.time(); tape.beauty(O+'r/'+out+'.png',pct); print('BEAUTY',time.time()-t)
    t=time.time(); tape.id_pass(O+'r/'+out+'.npy',scale=int(a[4]) if len(a)>4 else 1); print('ID',time.time()-t)
