# python3 filmcheck.py <id> [links_y] [rechts_y]: jedes Filmbild auf Aussetzer, Schleife und Bandkanten pruefen
import cv2,numpy as np,sys
i=sys.argv[1]; kanten=[(n,int(y)) for n,y in zip('LR',sys.argv[2:4]) if y!='-']
c=cv2.VideoCapture(f'../assets/{i}-film.mp4'); klein=[]; k={n:set() for n,_ in kanten}; auswahl={}; n=0
N=int(c.get(cv2.CAP_PROP_FRAME_COUNT)); fps=c.get(cv2.CAP_PROP_FPS)
while True:
    ok,f=c.read()
    if not ok: break
    klein.append(cv2.resize(f,(240,135),interpolation=cv2.INTER_AREA).astype(np.float32))
    for s,_ in kanten:
        sp=f[:,1:5] if s=='L' else f[:,-5:-1]; m=np.where(sp.min(axis=2).mean(axis=1)>190)[0]
        k[s].add((int(m.min()),int(m.max())) if len(m) else None)
    if n in [N*j//4 for j in range(4)]: auswahl[n]=cv2.resize(f,(960,540),interpolation=cv2.INTER_AREA)
    n+=1
a=np.stack(klein); d=np.abs(np.roll(a,-1,0)-a).mean((1,2,3)); h=a.mean((1,2,3)); med=np.median(a,0); ab=np.abs(a-med).mean((1,2,3))
b=cv2.resize(cv2.imread(f'../assets/{i}-bild.jpg'),(240,135),interpolation=cv2.INTER_AREA).astype(np.float32)
print(i,f'{n} Bilder, {fps:.0f} fps, {n/fps:.1f} s'); print(' Helligkeit min/median/max',h.min().round(1),np.median(h).round(1),h.max().round(1))
print(' Bildwechsel median/max',np.median(d).round(2),d.max().round(2),'bei',int(d.argmax()),'| Naht',d[-1].round(2),'| Abweichung vom Median max',ab.max().round(1),'bei',int(ab.argmax()))
print(' Standbild gegen Bild 0',np.abs(b-a[0]).mean().round(2)); [print(' Kante',s,'Soll-Mitte',y,'gefunden',sorted(k[s],key=str)[:6]) for s,y in kanten]
v=list(auswahl.values()); cv2.imwrite(f'blatt_{i}.jpg',np.vstack([np.hstack(v[:2]),np.hstack(v[2:])]))
