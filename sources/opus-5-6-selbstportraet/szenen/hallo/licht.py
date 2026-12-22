import math,os
from mathutils import Vector
def ansicht():
    import bpy; v=bpy.context.scene.view_settings; v.view_transform='Standard'; v.look='None'; v.exposure=0
def setup(tape,bpy,D,DS,H):
    global licht
    az,el,key,amb,size,sw,r=[float(x) for x in os.environ.get('LICHT','37,32,.95,.32,.85,-7,17').split(',')]   # az>0: Licht von rechts
    sc=bpy.context.scene; sc.view_settings.view_transform='Standard'; sc.view_settings.look='None'; sc.view_settings.exposure=0
    t=Vector((3.5,D,2.6)); o=tape.area((0,0,9),t,size,key*9.87*r*r,(1,.985,.86))
    w=sc.world.node_tree.nodes['Background']; w.inputs[0].default_value=(1,.99,.89,1); w.inputs[1].default_value=amb
    wa=float(os.environ.get('WASCH','.24')); YW=DS+float(os.environ.get('WAND','6,6').split(',')[0])
    if wa: a2=tape.area((5,D+2.5,13),(3,YW,4.5),7,wa*9.87*150,(1,.985,.86)); a2.data.spread=math.radians(120)
    def licht(q):
        a,e=math.radians(az+sw*q),math.radians(el); o.location=(t[0]+r*math.sin(a)*math.cos(e),t[1]-r*math.cos(a)*math.cos(e),t[2]+r*math.sin(e))
        o.rotation_euler=(t-o.location).to_track_quat('-Z','Y').to_euler()
