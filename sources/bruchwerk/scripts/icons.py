# Build original toolbox models and render them on transparent film.
# blender -b --factory-startup --python scripts/icons.py
import bpy, math, mathutils, os, sys
from math import sin,cos,pi,radians as rad
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene
S.render.engine="CYCLES"
S.cycles.samples=36
S.cycles.max_bounces=5
S.cycles.use_denoising=True
S.render.resolution_x=S.render.resolution_y=384
S.render.resolution_percentage=100
S.render.film_transparent=True
S.render.image_settings.file_format='PNG'
S.render.image_settings.color_mode='RGBA'
S.render.threads_mode='FIXED'
S.render.threads=8
S.view_settings.view_transform='AgX'
S.view_settings.look='AgX - Medium High Contrast'
S.view_settings.exposure=-.08
S.world=bpy.data.worlds.new('Studio')
S.world.use_nodes=True
S.world.node_tree.nodes.get('Background').inputs[0].default_value=(.42,.51,.66,1)
S.world.node_tree.nodes.get('Background').inputs[1].default_value=.48
output=os.path.join(os.getcwd(),'assets','tools')
os.makedirs(output,exist_ok=True)
def mat(name,rgb,metal=.6,rough=.3,wear=.12,emit=0):
    a=bpy.data.materials.new(name)
    a.use_nodes=True
    tree=a.node_tree
    bs=tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*rgb,1)
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    if emit:
        bs.inputs['Emission Color'].default_value=(*rgb,1)
        bs.inputs['Emission Strength'].default_value=emit
    if wear:
        noise=tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=18
        noise.inputs['Detail'].default_value=4.8
        bump=tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=wear
        bump.inputs['Distance'].default_value=.034
        tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        tree.links.new(bump.outputs['Normal'],bs.inputs['Normal'])
        ramp=tree.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position=.28
        ramp.color_ramp.elements[0].color=(*[x*.35 for x in rgb],1)
        ramp.color_ramp.elements[1].position=.66
        ramp.color_ramp.elements[1].color=(*[x*1.45 for x in rgb],1)
        tree.links.new(noise.outputs['Fac'],ramp.inputs[0])
        tree.links.new(ramp.outputs[0],bs.inputs['Base Color'])
    return a
iron=mat('Gunmetal',(.081,.096,.117),.89,.32,.38)
rubber=mat('Rubber',(.015,.021,.027),.05,.51,.24)
chrome=mat('Nickel',(.56,.64,.72),.87,.21,.03)
steel=mat('Machined',(.34,.38,.43),.89,.29,.12)
gold=mat('Safety',(.98,.44,.012),.34,.31,.14)
orange=mat('Orange',(.98,.146,.008),.55,.29,.09)
red=mat('Enamel',(.82,.018,.01),.41,.2,.05)
amber=mat('Plasma',(1,.225,.016),.1,.22,0,3.8)
hot=mat('Core',(1,.74,.12),.04,.18,0,4)
blue=mat('Arc',(.09,.5,1),.01,.26,0,3.7)
def light(loc,color,energy,size):
    bpy.ops.object.light_add(type='AREA',location=loc)
    ob=bpy.context.object
    ob.data.energy=energy
    ob.data.color=color
    ob.data.size=size
    ob.rotation_euler=(-ob.location).to_track_quat('-Z','Y').to_euler()
light((-4,-5,6),(1,.89,.76),890,4.2)
light((1,3,3),(.88,.96,1),1240,3.4)
light((5,-.4,1),(.72,.86,1),740,2.1)
light((0,-5,-3),(.82,.87,1),330,2.7)
light((-4,1,-1),(1,.55,.18),520,2.8)
bpy.ops.object.camera_add(location=(3.6,-7.2,3.3))
S.camera=bpy.context.object
S.camera.data.type='ORTHO'
def finish(ob,m,b=.0,smooth=False):
    ob.data.materials.append(m)
    if b:
        bevel=ob.modifiers.new('Chamfer','BEVEL')
        bevel.width=b;bevel.segments=3
        ob.modifiers.new('Normals','WEIGHTED_NORMAL')
    if smooth:
        for f in ob.data.polygons:f.use_smooth=True
    return ob
def cube(pos,size,m,b=.025,ang=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=pos)
    ob=bpy.context.object;ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    ob.rotation_euler[2]=ang
    return finish(ob,m,b)
def cyl(pos,r,h,m,b=.01,n=64,rotation=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=n,radius=r,depth=h,location=pos,rotation=rotation)
    return finish(bpy.context.object,m,b)
def ball(pos,r,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=72,ring_count=48,radius=r,location=pos)
    return finish(bpy.context.object,m,smooth=True)
def torus(pos,r,t,m,rotation=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=t,major_segments=72,minor_segments=18,location=pos,rotation=rotation)
    return finish(bpy.context.object,m,smooth=True)
def polyloop(name,pos,vertices,thickness,m,bev=.01):
    count=len(vertices)
    coords=[(x,y,z) for z in [-thickness/2,thickness/2] for x,y in vertices]
    faces=[list(reversed(range(count))),list(range(count,count*2))]
    for i in range(count):
        j=(i+1)%count
        faces.append([i,j,j+count,i+count])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(coords,[],faces)
    ob=bpy.data.objects.new(name,mesh)
    ob.location=pos
    S.collection.objects.link(ob)
    return finish(ob,m,bev)
def save(name,scale,focus=(0,0,0),cam=(3.6,-7.2,3.3),roll=0):
    S.camera.location=cam
    S.camera.rotation_euler=(Vector(focus)-Vector(cam)).to_track_quat('-Z','Y').to_euler()
    S.camera.rotation_euler.rotate_axis('Z',roll)
    S.camera.data.ortho_scale=scale
    S.render.filepath=os.path.join(output,name+'.png')
    bpy.ops.render.render(write_still=True)
    for ob in list(S.objects):
        if ob.type=='MESH':bpy.data.objects.remove(ob,do_unlink=True)
ball((0,0,0),1,iron)
for z in [-.27,.27]:
    torus((0,0,z),.966,.018,steel)
    torus((0,0,z*.8),.983,.014,rubber)
cyl((0,0,0),1.012,.29,gold,.021)
for i in range(12):
    a=i*pi/6
    ball((cos(a)*1.01,sin(a)*1.01,.0),.044,rubber)
cyl((0,0,.948),.4,.15,steel,.033)
cyl((0,0,1.044),.32,.12,rubber,.018)
torus((0,0,1.216),.226,.095,iron,(pi/2,0,.19))
torus((0,0,1.535),.195,.079,steel,(pi/2,0,pi/2+.24))
save('ball',2.92,(0,0,.33),cam=(3,-9,2.84),roll=.47)
# A short-stroke pulse exciter. Its luminous rings read even at 40 px.
for z,r,d,m in [(-.51,.83,.16,rubber),(-.39,.92,.16,iron),(-.24,.823,.21,orange),(-.15,.88,.094,steel),(-.08,.76,.14,rubber),(.07,.53,.18,chrome)]:
    cyl((0,0,z),r,d,m,.035)
for i in range(12):
    a=i*pi/6
    cube((.84*cos(a),.84*sin(a),-.265),(.19,.21,.29),iron,.028,a)
    cyl((.79*cos(a),.79*sin(a),-.06),.053,.052,chrome,.009,6)
ball((0,0,.164),.427,amber)
for z,r,t,m in [(-.18,1.08,.029,orange),(-.01,1.23,.032,amber),(.236,.91,.042,amber),(.468,.666,.036,hot),(.7,.47,.03,amber),(.89,.22,.022,hot)]:
    torus((0,0,z),r,t,m)
save('pulse',2.76,(0,0,.08),cam=(1,-7,4.86),roll=-.18)
# Striped falling mass.
cube((0,0,0),(1.72,1.72,1.48),gold,.116)
for z in [-.66,.66]:
    cube((0,0,z),(1.85,1.85,.22),iron,.056)
    cube((0,0,z*.85),(1.78,1.78,.056),chrome,.016)
for rot in [0,pi/2,pi,pi*1.5]:
    for x in [-.495,0,.495]:
        ob=polyloop('Paint',(0,0,0),[(x-.24,-.41),(x-.02,-.41),(x+.24,.41),(x+.02,.41)],.017,rubber,.003)
        ob.rotation_euler=(pi/2,0,rot)
        ob.location=(.862*sin(rot),-.862*cos(rot),0)
for x in [-.69,.69]:
    for y in [-.69,.69]:
        cyl((x,y,.78),.092,.075,chrome,.011,6)
cyl((0,0,.813),.425,.101,steel,.022)
torus((0,0,1.003),.259,.096,iron,(pi/2,0,-.17))
save('drop',3.09,(0,0,.105),cam=(4.8,-7,4.4),roll=-.09)
# Enamel horseshoe with plated poles.
v=[(.94,-.77),(.94,.18)]+[(.94*cos(i*pi/40),.18+.94*sin(i*pi/40)) for i in range(1,41)]+[(-.94,-.77),(-.389,-.77),(-.389,.18)]+[(.389*cos(i*pi/40),.18+.389*sin(i*pi/40)) for i in range(39,-1,-1)]+[(.389,-.77)]
polyloop('Magnet',(0,0,0),v,.53,red,.062)
for s in [-1,1]:
    cube((s*.665,-.884,0),(.57,.4,.55),chrome,.033)
    cube((s*.665,-.693,0),(.571,.055,.565),iron,.009)
    for z in [-.174,.174]:
        cyl((s*.665,-.937,z),.079,.242,steel,.012,8)
polyloop('Arc',(0,-.88,0),[(-.41,.13),(-.09,-.01),(-.05,.13),(.44,-.16),(.055,-.013),(.03,-.138)],.028,blue,.005)
save('magnet',2.86,cam=(3,-4.5,8),roll=-.51)
# Carbide blade with staggered gullets and machined concentric rings.
cyl((0,0,0),1.014,.097,steel,.02,128)
for r in [.43,.51,.76,.805,.85,.914]:torus((0,0,.044),r,.009,chrome)
for i in range(20):
    a=i*pi/10
    v=[(r*cos(t+a),r*sin(t+a)) for t,r in [(0,.94),(.067,1.16),(.16,1.21),(.166,1.07),(.28,.976),(.28,.94)]]
    polyloop('Tooth',(0,0,.0),v,.13,chrome,.012)
    if not i%2:
        cyl((.678*cos(a),.678*sin(a),.05),.079,.018,iron,.005,26)
for z,r,d,m in [(.067,.397,.077,rubber),(.127,.337,.099,orange),(.192,.251,.06,gold),(.232,.165,.08,iron),(.298,.11,.08,chrome)]:
    cyl((0,0,z),r,d,m,.011,6 if z>.21 else 48)
save('saw',2.66,cam=(4.7,-4,9),roll=-.24)
