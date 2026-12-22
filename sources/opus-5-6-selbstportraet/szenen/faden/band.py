import cv2,numpy as np,sys
c=cv2.VideoCapture(sys.argv[1]); c.set(1,95); ok,v=c.read()
cv2.imwrite('band.png',cv2.resize(np.clip((v.astype(np.float32)-8)*3.2,0,255).astype(np.uint8),None,fx=.6,fy=.6,interpolation=cv2.INTER_AREA)); print(cv2.PSNR(cv2.imread('bild.jpg'),(lambda z:(z.set(1,0),z.read()[1])[1])(cv2.VideoCapture(sys.argv[1]))))
