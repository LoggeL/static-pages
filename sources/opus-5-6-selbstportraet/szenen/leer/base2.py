import numpy as np
FOCAL=20; HOR=430; CAMH=3.5
BOUNCES=6; VIEW='Khronos PBR Neutral'; LOOK='None'; EXPO=0.0
SMOOTH=[.7]; ACROSS=33; FLOORCLAMP=True
import tape as _t
GREEN=(.050,.455,.197); BOUNCE=(.40,.50,.42)
WALL=26; COVE=9
BACKROUGH=.42; GRAIN=110; GRAINS=.05; APERT=.05; FOCUS=12.2
B1,B2,B3=44,36,18
def path(add,addw):
    add(450,638,78,89,13.9); add(700,598,72,91,15.4); add(960,490,70,94,16.4); add(1230,312,78,96,16.0); add(1470,162,98,98,14.0); add(1670,108,124,97,11.4)
    add(1808,165,146,94,9.6); add(1775,265,150,91,9.0)
    add(1600,345,136,90,10.2); add(1370,420,114,92,12.0); add(1110,490,95,93,13.6); add(840,548,80,92,14.6)
    add(630,578,72,90,14.6); add(520,594,70,88,13.8); add(590,604,72,86,12.9)
    vorn(add)
def vorn_a(add):
    add(790,606,82,83,12.4); add(1000,608,103,76,12.2); add(1190,616,134,64,11.9); add(1370,638,182,48,11.6)
    add(1520,680,232,30); add(1650,745,300,20); add(1715,845,430,8); add(1650,985,650,2); add(1530,1130,900,0); add(1400,1330,1250,0); add(1280,1720,1950,0)
def vorn_b(add):
    add(790,606,82,83,12.4); add(1000,608,103,76,12.2); add(1190,616,134,64,11.9); add(1370,640,184,46,11.6)
    add(1530,690,236,24); add(1690,765,290,14); add(1760,870,400,5); add(1690,1000,620,0); add(1550,1140,880,0); add(1400,1330,1250,0); add(1280,1720,1950,0)
vorn=vorn_a
JOIN=960; SMOOTH2=[.35]
STATIONS=[(1130,667,.95,1130,559,'k',1.04),(1270,693,.62,1275,557,'k',1.07),(1385,727,.30,1410,571,'k',1.12),
 (1475,766,.08,1545,596,'k',1.35),(1540,822,0,1690,640,'z',.75),(1500,886,0,1830,712,'z',.42),(1378,931,0,1960,830,'z',.2),(1200,982,0,2080,985,'z',.08),
 (985,1036,0,2200,1200,'z',0),(740,1100,0,2350,1550,'z',0),(420,1230,0,2550,2000,'z',0),(120,1450,0,2800,2900,'z',0)]
SMOOTHC=.9
CUR_AFTER=50; CUR_PX=1572; CUR_SIZE=(.13,.12,1.02); CUR_V=-.30; CUR_GAP=.13; CUR_YAW=-14; CUR_SINK=.3
def curl(u,v,s): return np.zeros((len(u),len(v)))
SUN=(.67,.50,-.55); SUNE=3.3; SUNA=4; WORLD=.6; SOFT=700
def lights(tape,bpy,math,Vector,sun=None):
    l=bpy.data.lights.new('Sonne','SUN'); l.energy=SUNE; l.angle=math.radians(SUNA); l.color=(1,.97,.915)
    o=bpy.data.objects.new('Sonne',l); bpy.context.collection.objects.link(o); o.rotation_euler=Vector(SUN).to_track_quat('-Z','Y').to_euler()
    # zweite, gleiche Sonne nur fürs Papier: dort wirft allein der Cursor Schatten, das leere Papier bleibt makellos
    def samml(n,obs):
        c=bpy.data.collections.new(n); bpy.context.scene.collection.children.link(c); [c.objects.link(bpy.data.objects[q]) for q in obs]; return c
    o.light_linking.receiver_collection=samml('Rest',['Raum','Cursor'])
    q=bpy.data.objects.new('SonnePapier',l.copy()); bpy.context.collection.objects.link(q); q.rotation_euler=o.rotation_euler
    q.light_linking.receiver_collection=samml('Papier',['Band']); q.light_linking.blocker_collection=samml('Schattenwerfer',['Cursor'])
    w=bpy.context.scene.world.node_tree.nodes['Background']; w.inputs[0].default_value=(.95,.97,1,1); w.inputs[1].default_value=WORLD
    if SOFT:
        ar=tape.area((-9,-3,11),(4,11,3),6,SOFT,(1,.98,.95)); ar.data.use_shadow=False
    if PAPER:                                     # Aufheller nur fürs Papier (Light Linking)
        c=bpy.data.collections.new('NurPapier'); bpy.context.scene.collection.children.link(c); c.objects.link(bpy.data.objects['Band'])
        p=tape.area((-2,1,9),(3,5.5,0),5,PAPER,(1,.985,.96)); p.data.use_shadow=False; p.light_linking.receiver_collection=c
    if GOBO:
        d=Vector(SUN); d.normalize(); t=30; vs=[]
        for px,py in GOBO:                         # Pixel auf der Wand -> Punkt auf der Sichtblende
            r=(px-960)/1067*WALL; z=CAMH-(py-HOR)/1067*WALL; vs.append((r-t*d.x,WALL-t*d.y,z-t*d.z))
        m=bpy.data.meshes.new('Blende'); m.from_pydata(vs,[],[tuple(range(len(vs)))]); o2=bpy.data.objects.new('Blende',m); bpy.context.collection.objects.link(o2); o2.visible_camera=False; o2.visible_diffuse=False; o2.visible_glossy=False
PAPER=110
GOBO=[(1040,-600),(1040,-20),(2360,900),(2600,-600)]
PH=0.0
def schwung(Lo,Up,u):
    """Schleife atmet, Kanten, Cursor und Schriftzone bleiben fest"""
    r=lambda q:np.clip(q,0,1)**2*(3-2*np.clip(q,0,1)); w=(r((u-12)/10)*(1-r((u-33)/9)))[:,None]; lag=(u-12)/30*1.6
    sn=lambda q:np.sin(2*np.pi*PH-lag-q)[:,None]; X,Y,Z=np.eye(3)
    d=w*(AMP*(.6*sn(0)*X+sn(.5)*Z+.4*sn(1)*Y)); e=w*AMP*.5*sn(1.2)*(.7*Y+.3*Z); return Lo+d-e*.5,Up+d+e*.5
AMP=.065
def post(V,u,v,s,wd):
    """sanfte Wellen im Teppich, Ränder leicht angehoben; PH bewegt sie langsam"""
    d=V[:,len(v)//2,1]; on=(s>s[-1]*.7); r3=lambda q:np.clip(q,0,1)**2*(3-2*np.clip(q,0,1)); a=2*np.pi*PH
    bump=lambda c,w,h: h*np.exp(-.5*((d-c)/w)**2)*on
    quer=(np.sin(np.pi*np.clip(v/.7,0,1)-np.pi/2)*.5+.5)
    V[...,2]+=(bump(6.3+.35*np.sin(a),.88,WAVE*(1+.18*np.sin(a+1)))+bump(4.0+.25*np.sin(a-.8),.6,WAVE*.5))[:,None]*quer[None,:]
    edge=np.abs(2*v-1)**3.2
    V[...,2]+=on[:,None]*(r3((8.2-d)/4.5)*(1+.25*np.sin(a-1.2)))[:,None]*EDGE*edge[None,:]
    return V
WAVE=.62; EDGE=.17
