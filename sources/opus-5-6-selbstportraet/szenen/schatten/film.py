"""Standbild und Film zusammensetzen. python3 film.py still <schoenbild.png> <id.npy> <ziel.jpg> [flow] | film <ordner> <id.npy> <pfad.json> <crf>"""
import sys,os,json; sys.path[:0]=['../../kit','.']
import numpy as np,cv2,compose as C,grad
TEXT='ich hab nichts gemacht · '
FARBE=dict(mul=2.)
def bild(p,idp):
    i=grad.grade(p).astype(np.float32); i=C.seam_match(i,idp,'L',620); return C.seam_match(i,idp,'R',330)
if __name__=='__main__':
    idp=np.load(sys.argv[3]); ink=C.Ink(idp,C.strip(TEXT,h=160))
    if sys.argv[1]=='still':
        fl=float(sys.argv[5]) if len(sys.argv)>5 else 0.; C.still(C.ink(bild(sys.argv[2],idp),ink.at(fl)),sys.argv[4]); print(sys.argv[4],os.path.getsize(sys.argv[4]))
    if sys.argv[1]=='film':   # film ordner id.npy ziel.mp4 crf [still.jpg]
        o,ziel,crf=sys.argv[2],sys.argv[4],int(sys.argv[5]); N,H0,K=360,96,84; key=lambda i: 0 if i<H0 or i>H0+2*K else min(i-H0,H0+2*K-i)
        from concurrent.futures import ThreadPoolExecutor
        import functools
        cache={}
        def hol(k):
            if k not in cache:
                if len(cache)>6: cache.clear()
                cache[k]=bild(f'{o}/f{k:03d}.png',idp)
            return cache[k]
        import io,contextlib
        def fr():
            for i in range(N):
                with contextlib.redirect_stdout(io.StringIO()): b=hol(key(i))
                yield C.ink(b,ink.at(2*i/N))
        C.video(fr(),ziel,crf=crf)
        if len(sys.argv)>6: C.still(C.ink(bild(f'{o}/f000.png',idp),ink.at(0.)),sys.argv[6]); print(os.path.getsize(sys.argv[6]))
