from pathlib import Path
import cv2, sys
import numpy as np
cv2.setNumThreads(1)
def shots(folder):
 def get(f,ns):
  cap=cv2.VideoCapture(str(folder/f))
  assert cap.isOpened()
  dst={}
  for n in range(max(ns)+1):
   if n in ns:
    ok,dst[n]=cap.read()
    assert ok
   else:assert cap.grab()
  cap.release()
  return dst
 def save(name,img):
  assert cv2.imwrite(str(folder/(name+'.jpg')),img,[cv2.IMWRITE_JPEG_QUALITY,94])
 for i,frame in enumerate([32,27,24,37],1):
  save('paar'+str(i),get('vergleich-'+str(i)+'.mp4',[frame])[frame])
 detail=[480,481,482,1202,1203,1204]
 imgs=get('training.mp4',[*detail,559,327,1077,750,1381,819,885,483,1203,468,1188,1267,413,341])
 for n in detail:
  save('bahn-'+str(n),imgs[n][120:560,136:576])
  if n!=1203:imgs.pop(n)
 save('training',imgs.pop(559))
 for n,im in imgs.items():
  if n in (483,1203,468,1188):
   view=im[419:1024,0:484]
  else:view=im[102:822]
  save('f'+str(n),view)
if __name__=='__main__':shots(Path(sys.argv[1]))
