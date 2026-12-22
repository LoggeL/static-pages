import numpy as np, math
W0,H0=1920,1080; LENS=35.0; F=LENS/36*W0; HOR=500.0       # Horizont bei y=HOR
TH=math.atan((H0/2-HOR)/F)                                 # Neigung nach unten
RI=np.array([1,0,0.]); FW=np.array([0,math.cos(TH),-math.sin(TH)]); UP=np.array([0,math.sin(TH),math.cos(TH)])
SD=F/80                                                    # Kantentiefe bei Bandbreite 1
def px(x,y,d): return d*(FW+(x-W0/2)/F*RI-(y-H0/2)/F*UP)
def proj(p):
    p=np.asarray(p,float); d=p@FW; return np.stack([W0/2+p@RI/d*F, H0/2-p@UP/d*F, d],-1)
