import sys, os, time, math, numpy as np; sys.path.insert(0,'../../kit'); import compose as c, wand, cv2
from multiprocessing import Process
N=360; K=int(os.environ.get('K',61)); TEXT='finger = [daumen, zeige, mittel, ring, klein]; assert len(finger) == 5  # '
def key(k):
    idp=np.load(f'keys/{k:02d}.npy'); im=c.load(f'keys/{k:02d}.png'); im=c.seam_match(c.seam_match(im,idp,'L',340),idp,'R',340); al=cv2.imread(f'masken/{k:02d}.png',cv2.IMREAD_UNCHANGED).astype(np.float32)/65535; return wand.malen(im,al,COV,FARBE), c.Ink(idp,ST)
ST=c.strip(TEXT,size=.58)
FARBE='#17110E'; COV=wand.titel([('Ich habe',92,253,297,-.028),('keine',92,478,297,-.028),('Hände',92,703,297,-.028)])
plan={}; OFF=.0095   # Buchstabengrenze liegt in Bild 0 auf der Slide-Kante
for t in range(N):
    p=(1-math.cos(2*math.pi*t/N))/2*(K-1); k=min(int(p+1e-9),K-2); w=p-k; w=0. if w<1e-6 else w; plan.setdefault(k,[]).append((t,w))
def work(ks):
    M=np.memmap('frames.dat',np.uint8,'r+',shape=(N,1080,1920,3)); have={}; 
    for k in ks:
        have={q:have.get(q) or key(q) for q in (k,k+1)}
        for t,w in plan[k]:
            f=0
            for q,g in ((k,1-w),(k+1,w)):
                if g>0: f=f+g*c.ink(have[q][0],have[q][1].at(t/N+OFF))
            M[t]=c.dither8(f,np.random.default_rng(1000+t))
if __name__=='__main__':
    t0=time.time()
    if 'still' in sys.argv: im,k=key(0); c.still(c.ink(im,k.at(OFF)),'../../assets/haende-bild.jpg'); sys.exit()
    # Abschnitt: film.py <von> <bis> (Schlüsselbild-Intervalle), höchstens 2 Prozesse
    a,b=int(sys.argv[1]),int(sys.argv[2])
    if not os.path.exists('frames.dat'): np.memmap('frames.dat',np.uint8,'w+',shape=(N,1080,1920,3)).flush()
    ks=[k for k in sorted(plan) if a<=k<b]; tot=np.cumsum([len(plan[k])+3 for k in ks]); parts=[[k for k,q in zip(ks,tot) if (q<=tot[-1]/2)==bool(j)] for j in (1,0)]
    ps=[Process(target=work,args=(p,)) for p in parts if p]; [p.start() for p in ps]; [p.join() for p in ps]; print('Abschnitt',a,b,round(time.time()-t0),'s',[p.exitcode for p in ps])
