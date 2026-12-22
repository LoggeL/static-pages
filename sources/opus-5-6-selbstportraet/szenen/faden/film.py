"""python3 film.py <von> <bis> [schritt] [rest]: Bilder als yuv420p (BT.709, tv), feste Koernung in Y, Cb und Cr gegen Baender. Fertige werden uebersprungen."""
import sys,os,time,numpy as np,cv2; import comp
cv2.setNumThreads(3); N=360; a,b=int(sys.argv[1]),int(sys.argv[2]); st=int(sys.argv[3]) if len(sys.argv)>3 else 1; r=int(sys.argv[4]) if len(sys.argv)>4 else 0; os.makedirs('y',exist_ok=True)
g=np.random.default_rng(12); tp=lambda *s:(g.random(s)-g.random(s)).astype(np.float32); KY=tp(1080,1920)*1.15; KC=[tp(540,960)*1.15 for _ in '12']
def yuv(im):
    B,G,R=im[...,0],im[...,1],im[...,2]; Y=.2126*R+.7152*G+.0722*B; out=[np.clip(16+219*Y+KY+.5,16,235).astype(np.uint8)]
    for C,k in (((B-Y)/1.8556,KC[0]),((R-Y)/1.5748,KC[1])):
        c=cv2.sepFilter2D(C,-1,np.array([.25,.5,.25],np.float32),np.array([1.],np.float32))[:,::2]; c=(c[::2]+c[1::2])/2; out.append(np.clip(128+224*c+k+.5,16,240).astype(np.uint8))
    return b''.join(o.tobytes() for o in out)
if __name__=='__main__':
    s=comp.Szene(True); t0=time.time(); n=0
    for i in range(a,b):
        if i%st!=r or os.path.exists(f'y/{i:03d}.yuv'): continue
        im=s.fertig(i/N,i).astype(np.float32)
        if i==0: comp.c.still(im,'bild.jpg',95)
        with open(f'y/_{i:03d}','wb') as fh: fh.write(yuv(im))
        os.rename(f'y/_{i:03d}',f'y/{i:03d}.yuv'); n+=1
        if time.time()-t0>165: break
    print('Bilder',n,'je',round((time.time()-t0)/max(1,n),2),'s',s.log.replace('\n',' | '))
