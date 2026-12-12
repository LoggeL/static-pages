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
 for i,frame in enumerate([24,20,24,31],1):
  save('paar'+str(i),get('vergleich-'+str(i)+'.mp4',[frame])[frame])
 import json,subprocess
 js=Path(__file__).with_name('ansatz.js').read_text() + '\nconsole.log(JSON.stringify({RUNS,DIP,JACKET}))'
 db=json.loads(subprocess.check_output(['node','-e',js],text=True))
 pairs=[]
 for rows in db['RUNS'].values():
  rows=[r for r in rows[1:] if r[1] is not None]
  pairs.extend([rows[0][0],max(rows,key=lambda r:r[3]-r[1])[0]])
 assert len(pairs)==32
 # 16 gleiche Zeitschritte je Seite. Das Bildfenster ist x=0:576, y=48:976.
 starts=[row[0] for row in db['JACKET']]
 # Zwei Bilder vor und nach dem lokalen Tiefpunkt. Pro Paar liegen zwei Zeilen nebeneinander.
 dips=[item for row in db['DIP'] for item in row]
 ref=[v[0] for key in [4,14,16,17,18] for v in db['RUNS'][str(key)][1:11]]
 assert len(ref)==50
 needed=sorted(set(pairs+starts+ref+[p+d for p in dips for d in range(-2,3)]+[474,1194,547,651]))
 photos=get('training.mp4',needed)
 # 5 Reihen mit je 10 Bildschritten für den Wechsel des Bezugspunkts.
 cut=[cv2.resize(photos[f][48:768],(336,420),interpolation=cv2.INTER_AREA) for f in ref]
 save('bezug',np.vstack([np.hstack(cut[i:i+10]) for i in range(0,len(cut),10)]))
 # 16 Zweierfolgen mit den beiden in der Abstandsrechnung benutzten Bildern.
 shots=[cv2.resize(photos[f][48:768],(336,420),interpolation=cv2.INTER_AREA) for f in pairs]
 save('serie-punkte',np.vstack([np.hstack(shots[r:r+8]) for r in range(0,len(shots),8)]))
 for i,start in enumerate([468,1188]):
  cuts=[cv2.resize(photos[f][48:976],(432,696),interpolation=cv2.INTER_AREA) for f in range(start,start+16)]
  save('start-'+str(i+1),np.vstack([np.hstack(cuts[r:r+4]) for r in range(0,16,4)]))
 cuts=[[cv2.resize(photos[n+d][120:768],(320,360),interpolation=cv2.INTER_AREA) for d in range(-2,3)] for n in dips]
 save('fenster',np.vstack([np.hstack(r) for r in cuts]))
 for n in (474,1194,547,651):
  save('f'+str(n),photos[n][102:822])
 detail=[480,481,482,1202,1203,1204]
 imgs=get('training.mp4',[*detail,546,327,1077,750,1381,819,885,483,1203,468,1188,1267,413,341])
 for n in detail:
  save('bahn-'+str(n),imgs[n][120:560,136:576])
  if n!=1203:imgs.pop(n)
 save('training',imgs.pop(546))
 for n,im in imgs.items():
  if n in (483,1203,468,1188):
   view=im[419:1024,0:484]
  else:view=im[102:822]
  save('f'+str(n),view)
if __name__=='__main__':shots(Path(sys.argv[1]))
