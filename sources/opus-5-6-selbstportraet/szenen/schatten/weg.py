"""Lichtweg als Bilderliste: weg.py band ziel.json  (Tempo so, dass sich der Schatten gleichmäßig weich beschleunigt)"""
import sys; sys.argv=[sys.argv[0],sys.argv[1],'0','0']+sys.argv[2:]
from wegsuche import *
WEG=(-176.1,23.7,48.0,-22.7,-1.4); E=np.linspace(0,1,400); Q0=w2px(shadow(Xk))[0]; gut=(Xk[:,1]-LAMPE[1]>.05*DW*.3)&(Q0[:,0]>0)&(Q0[:,0]<1920)&(Q0[:,1]>0)&(Q0[:,1]<700)
D=[]
for e in E: q=w2px(shadow(Xk,ort(WEG,e)))[0][gut]; D.append(np.minimum(np.linalg.norm(q-Q0[gut],axis=1),1600).mean())
D=np.maximum.accumulate(np.array(D)+E*20); ss=lambda x: x*x*x*(x*(6*x-15)+10); t=np.arange(85)/84; e=np.interp(ss(t)*D[-1],D,E); json.dump([(k,ort(WEG,x).tolist()) for k,x in enumerate(e)],open(sys.argv[4],'w')); print('Dmax',D[-1].round(),'e',e[::12].round(3),'nah',min(nah(Xk,Vk,Wk,ort(WEG,x),5).min() for x in e).round())
