import numpy as np
FOCAL=20; HOR=500; CAMH=2.6
BOUNCES=6; VIEW='AgX'; LOOK='AgX - Medium High Contrast'; EXPO=0.0
SMOOTH=[.7]; ACROSS=9; FLOORCLAMP=True
GREEN=(.02,.56,.22)
WALL=26; COVE=9
def path(add,addw):
    # Lauf 1: nach hinten rechts hinauf
    add(520,632,78,90,13.8); add(800,570,72,92,14.8); add(1080,440,68,95,15.6); add(1340,300,70,97,15.6); add(1580,190,76,97,14.6)
    # rechte Kehre
    add(1745,150,84,95,13.4); add(1800,165,92,92,12.2); add(1720,215,98,90,11.4)
    # Rückseite, nach links hinunter
    add(1450,330,96,92,11.0); add(1100,455,88,94,11.0); add(800,540,80,92,11.0)
    # linke Kehre
    add(620,580,74,90,10.8); add(560,596,74,88,10.2); add(620,606,78,86,9.7)
    # Vorderlauf
    add(800,614,88,80,9.6); add(1050,622,112,68,9.6); add(1300,640,150,52)
    add(1520,675,200,36); add(1690,735,270,20); add(1740,830,400,6)
    addw(3.9,5.6,.02,3.6,0); addw(3.1,3.6,.02,4.0,0); addw(2.4,1.6,.02,4.2,0); addw(1.8,-.6,.02,4.2,0)
CUR_AFTER=50; CUR_PX=1500; CUR_SIZE=(.2,.16,1.35); CUR_V=0; CUR_GAP=.12; CUR_YAW=.5; CUR_SINK=.3
def curl(u,v,s): return np.zeros((len(u),len(v)))+.03*(1-(2*v-1)**2)[None,:]*0
def lights(tape,bpy,math,Vector):
    tape.area((-14,-4,14),(2,9,1),5,5200,(1,.965,.90))
    w=bpy.context.scene.world.node_tree.nodes['Background']; w.inputs[0].default_value=(.93,.98,1,1); w.inputs[1].default_value=.55
