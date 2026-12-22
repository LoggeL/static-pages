import sys, os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE, HERE+'/../../kit']
import tape, bpy, math, numpy as np, hand as H
from mathutils import Vector
tape.reset(); tape.cycles(24)
def grid(V, name, m):
    n, k = V.shape[:2]; idx=np.arange(n*k).reshape(n,k); F=np.stack([idx[:-1,:-1],idx[1:,:-1],idx[1:,1:],idx[:-1,1:]],-1).reshape(-1,4)
    me=bpy.data.meshes.new(name); me.from_pydata(V.reshape(-1,3).tolist(),[],F.tolist()); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); me.materials.append(m)
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); return o
cols=dict(daumen='#E8C547',zeige='#4FA3D1',mittel='#6BBF59',ring='#C86BC1',klein='#E07A3F',palm='#F3EFE6',ei='#FFFFFF')
F={n:H.finger(n) for n in H.MCP}; F['daumen']=H.thumb(); P=H.Palm(F['daumen'])
th=np.linspace(0,2*np.pi,49)
obs=[]
for n,f in F.items():
    tt=np.linspace(-1.2 if n!='daumen' else 0,f.tmax,90); a,b=np.meshgrid(tt,th,indexing='ij'); obs.append(grid(f.S(a,b),n,tape.mat(n,cols[n])))
    print(n,'Spitze',np.round(f.at(f.L),2), 'Beere', np.round(f.S(np.array([f.tmax-1.1]),np.array([np.pi]))[0],2))
a,b=np.meshgrid(np.linspace(-13,9.6,120),th,indexing='ij'); obs.append(grid(P.S(a,b),'palm',tape.mat('palm',cols['palm'])))
import json; cfg=json.load(open(HERE+'/ei.json')) if os.path.exists(HERE+'/ei.json') else None
if cfg:
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,radius=1); e=bpy.context.object
    for v in e.data.vertices: z=v.co.z; k=1-.16*z; v.co=(v.co.x*cfg['r']*k,v.co.y*cfg['r']*k,z*cfg['h'])
    e.rotation_mode='QUATERNION'; e.rotation_quaternion=Vector(cfg['axis']).to_track_quat('Z','X'); e.location=cfg['c']; bpy.ops.object.shade_smooth(); e.data.materials.append(tape.mat('ei','#FFFFFF')); obs.append(e)
w=bpy.context.scene.world.node_tree.nodes['Background']; w.inputs[0].default_value=(.8,.8,.85,1); w.inputs[1].default_value=.5
sun=bpy.data.lights.new('s','SUN'); sun.energy=3; so=bpy.data.objects.new('s',sun); bpy.context.collection.objects.link(so)
views=[('A',-30),('B',0),('C',-75),('D',90),('E',200)] if '--' not in sys.argv else [(a,float(a)) for a in sys.argv[sys.argv.index('--')+1:]]
from mathutils import Matrix
for nm,phi in views:
    p=phi*math.pi/180; V=Vector((math.cos(p),0,math.sin(p))); c=Vector((1.2,7.5,3)); cam=tape.camera(c+V*55,c,50)
    # Kamera: oben = +Y der Hand
    z=V.normalized(); x=Vector((0,1,0)).cross(z).normalized(); y=z.cross(x); m=Matrix((x,y,z)).transposed().to_4x4(); m.translation=c+V*55; cam.matrix_world=m
    so.rotation_euler=(z+y*.8-x*.6).to_track_quat('Z','Y').to_euler(); bpy.context.view_layer.update(); tape.beauty(f'{HERE}/pose_{nm}.png',35)
