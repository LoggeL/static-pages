import cv2,sys,numpy as np
o=[]
for n in sys.argv[1:]:
    a=cv2.imread(n+'/leer.png'); b=cv2.imread(n+'/c_end.png'); m=b.sum(2)>0; a[m]=b[m]; print(n,'gruen',a[150,100],a[480,60],'papier',a[60,500],a[270,600],a[500,900],a[380,45]); cv2.putText(a,n,(10,30),0,.8,(0,0,0),2); o.append(a)
cv2.imwrite('m.png',np.vstack([np.hstack(o[:2]),np.hstack(o[2:])]))
