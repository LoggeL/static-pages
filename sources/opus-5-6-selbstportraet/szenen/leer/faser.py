"""Papierrelief: Höhenkarte aus tausenden feinen Fasern, daraus die Schattierung im Streiflicht. -> faser.npy [H,W] um 0, Std 1"""
import numpy as np, cv2, sys
R=2300; W,H=int(1.35*R),R; rng=np.random.default_rng(7); cv2.setNumThreads(2)
h=np.zeros((H,W),np.float32)
for lage,(n,lmin,lmax,th,amp,kru) in enumerate([(9000,14,46,1,.55,.10),(5200,30,90,1,.60,.10),(1100,70,190,1,.85,.07),(150,120,320,2,.95,.05),(16,200,420,2,1.2,.04)]):
    for teil in range(3):
        im=np.zeros((H,W),np.uint8); m=n//3; k=18
        x,y=rng.uniform(-60,W+60,m),rng.uniform(-60,H+60,m); L=rng.uniform(lmin,lmax,m); a=rng.normal(0,.7,m)+np.where(rng.random(m)<.35,rng.uniform(0,np.pi,m),0); kr=rng.normal(0,.55,(m,1))/L[:,None]+np.cumsum(rng.normal(0,kru*3,(m,k)),1)/L[:,None]
        ds=L[:,None]/k; an=a[:,None]+np.cumsum(kr*ds*2,1); px=x[:,None]+np.cumsum(np.cos(an)*ds,1); py=y[:,None]+np.cumsum(np.sin(an)*ds,1); P=np.stack([px,py],2)
        for q in range(m): cv2.polylines(im,[(P[q]*8).astype(np.int32)],False,int(rng.integers(120,255)),th,cv2.LINE_AA,3)
        h+=cv2.GaussianBlur(im.astype(np.float32)/255,(0,0),.7+.25*th)*amp
g=lambda s:(lambda z:z/z.std())(cv2.GaussianBlur(rng.normal(0,1,(H,W)).astype(np.float32),(0,0),s))
h=(h-h.mean())/h.std()+.30*g(1.0)+.75*g(2.2)+1.5*g(5)+2.0*g(12)+3.2*g(38)+6*g(150)
ph=np.radians(112); gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8; gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8
s=-(gx*np.cos(ph)+gy*np.sin(ph)); s=-s; s/=s.std(); s=np.tanh(s/2.6)*2.6; s/=s.std(); np.save('faser.npy',s.astype(np.float32)); print(s.shape,s.min(),s.max())
cv2.imwrite('m.png',np.clip(236+s[600:1300,600:1900]*5,0,255).astype(np.uint8))
