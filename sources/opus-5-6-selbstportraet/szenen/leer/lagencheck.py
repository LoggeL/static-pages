"""jede Cursorlage gegen das leere Grundbild: schwarze Aussetzer, helle Ausreißer, Randabweichung"""
import sys,json,glob,os,cv2,numpy as np
D=sys.argv[1]+'/'; b=cv2.imread(D+'leer.png').astype(int); L=json.load(open('lagen.json')); bad=0; R=[]
print('leer: dunkle Pixel',int((b.max(2)<30).sum()),'Mittel',b.mean((0,1)).round(1))
for n,z,p in L:
    if not os.path.exists(D+n+'.json'): print('FEHLT',n); bad+=1; continue
    x0,x1,y0,y1=json.load(open(D+n+'.json')); a=cv2.imread(D+n+'.png').astype(int)[y0+2:y1-2,x0+2:x1-2]; g=b[y0+2:y1-2,x0+2:x1-2]; r=np.concatenate([(a-g)[:6].reshape(-1,3),(a-g)[-6:].reshape(-1,3),(a-g)[:,:6].reshape(-1,3)]); dk=(a.max(2)<60).mean(); rd=np.abs(r).mean(); R.append((dk,rd))
    if rd>4 or dk>.2 or dk<.02: print('AUFFÄLLIG',n,'dunkel %.3f'%dk,'Rand %.2f'%rd); bad+=1
R=np.array(R); print(len(L),'Lagen, auffällig',bad,'| Anteil dunkel %.3f bis %.3f'%(R[:,0].min(),R[:,0].max()),'| Rand gegen Grundbild im Mittel max %.2f'%R[:,1].max())
