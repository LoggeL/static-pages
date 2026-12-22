import numpy as np,cv2
def s2l(x): return np.where(x<=.04045,x/12.92,((x+.055)/1.055)**2.4)
def l2s(x): x=np.maximum(x,0); return np.where(x<=.0031308,x*12.92,1.055*x**(1/2.4)-.055)
LUT=s2l(np.linspace(0,1,65536)).astype(np.float32)
def lade(p,mul=2.):
    a=cv2.imread(p,cv2.IMREAD_UNCHANGED)[...,:3]; return LUT[a]*mul
def ton(l,knie=.86,ende=2.6):
    """linear bis knie, darüber weicher Auslauf nach 1"""
    x=np.maximum(l-knie,0); r=1-knie; y=r*(1-np.exp(-x/r)); return np.where(l<=knie,l,knie+y)
def grade(p,mul=2.,**k): return l2s(ton(lade(p,mul),**k)).astype(np.float32)
