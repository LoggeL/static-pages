import sys; sys.path.insert(0,'../../kit'); import compose as c, numpy as np, cv2, os, subprocess, time
from multiprocessing import Pool
from kante import kante
NF=300; H2=NF//2; TXT='hallo, ich bin neu hier und bestehe aus wörtern · '; ST=c.strip(TXT,h=256); P=ST.shape[1]/ST.shape[0]; OFF=-.04/P
def lade(i):
    z=np.load(f'f/{i:03d}.npz'); y0,y1,x0,x1=z['box']; k=int(z['k']); d=np.zeros((1080*k,1920*k,3),np.float32); d[...,0]=np.nan
    u=z['u'].astype(np.float32); u=np.where(u>65001,np.nan,u/65000*85); d[y0:y1,x0:x1,0]=u; d[y0:y1,x0:x1,1]=z['v'].astype(np.float32)/65535; d[y0:y1,x0:x1,2]=z['f']; return d
def bild(j,ks=None):
    """fertige Bilder fuer Renderbild j: Film-Bilder j und NF-j"""
    cv2.setNumThreads(2); idp=lade(j); im=kante(c.load(f'f/{j:03d}.png'),idp,say=j%50==0); k=c.Ink(idp,ST); r={}
    for i in {j,(NF-j)%NF}: r[i]=c.ink(im,k.at(OFF+i/NF))
    return r
def schreib(j):
    for i,b in bild(j).items(): rng=np.random.default_rng(i); np.save(f'f/out{i:03d}.npy',c.dither8(b,rng))
    return j
if __name__=='__main__':
    if sys.argv[1]=='still': cv2.imwrite('../../assets/hallo-bild.jpg',np.clip(bild(0)[0]*255+.5,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,95,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]); print(os.path.getsize('../../assets/hallo-bild.jpg')/1e6,'MB')
    if sys.argv[1]=='rahmen':
        a,b=int(sys.argv[2]),int(sys.argv[3]); t=time.time()
        with Pool(2) as p:
            for j in p.imap_unordered(schreib,range(a,b)): pass
        print('fertig',a,b,round(time.time()-t),'s')
    if sys.argv[1]=='video':
        crf,out=sys.argv[2],sys.argv[3]
        p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s','1920x1080','-r','30','-i','-','-an','-vf','scale=out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_inp+full_chroma_int','-c:v','libx264','-preset','slow','-crf',crf,'-x264-params','aq-mode=3:aq-strength=1.0:deblock=-1,-1','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',out],stdin=subprocess.PIPE)
        for i in range(NF): p.stdin.write(np.load(f'f/out{i:03d}.npy').tobytes())
        p.stdin.close(); p.wait(); print(out,round(os.path.getsize(out)/1e6,2),'MB')
