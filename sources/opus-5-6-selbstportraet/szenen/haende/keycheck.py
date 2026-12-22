import cv2,numpy as np
B=[];MA=[];I=[]
for k in range(61):
    a=cv2.imread(f'keys/{k:02d}.png',-1)/65535.; B.append(cv2.resize(a,(64,36),interpolation=cv2.INTER_AREA))
    m=cv2.imread(f'masken/{k:02d}.png',-1)/65535.; MA.append(cv2.resize(m,(64,36),interpolation=cv2.INTER_AREA))
    i=np.load(f'keys/{k:02d}.npy',mmap_mode='r'); u=np.array(i[::4,::4,0]); f=np.array(i[::4,::4,2]); I.append([np.isfinite(u).mean(),(f>.5).mean(),np.nanmean(u)])
B,MA,I=np.array(B),np.array(MA),np.array(I)
for n,X in (('Schönbild',B),('Maske',MA)):
    d=np.abs(np.diff(X,axis=0)).reshape(60,-1).max(1); print(n,'max. Blocksprung',d.max().round(3),'Median',np.median(d).round(4),'auffällig',np.where(d>max(.06,4*np.median(d)))[0])
print('ID: Sprünge',np.abs(np.diff(I,axis=0)).max(0).round(4),'Werte',I[0].round(3),I[60].round(3))
