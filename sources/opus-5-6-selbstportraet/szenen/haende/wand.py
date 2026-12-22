"""Titel als Wandfarbe: in die Wandpixel multiplizieren, Licht und Schatten bleiben, Hand/Ei/Band verdecken."""
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
F='../../fonts/bricolage-800.ttf'
def titel(zeilen, ss=3):
    """zeilen = [(text, x, grundlinie, größe, laufweite in em)] -> Deckung [1080,1920]"""
    im=Image.new('L',(1920*ss,1080*ss),0); d=ImageDraw.Draw(im)
    for t,x,y,s,ls in zeilen:
        f=ImageFont.truetype(F,int(s*ss)); p=x*ss-f.getbbox(t[0],anchor='ls')[0]
        for i,ch in enumerate(t):
            d.text((p,y*ss),ch,font=f,fill=255,anchor='ls'); n=t[i+1] if i+1<len(t) else ''; p+=f.getlength(ch+n)-f.getlength(n)+ls*s*ss
        print(t,'x',x,'bis',round(p/ss),'Versalhöhe',round(-f.getbbox('H',anchor='ls')[1]/ss),'x-Höhe',round(-f.getbbox('x',anchor='ls')[1]/ss),'Oberlänge',round(-f.getbbox('b',anchor='ls')[1]/ss))
    return cv2.resize(np.asarray(im,np.float32)/255,(1920,1080),interpolation=cv2.INTER_AREA)
def lin(c): return np.where(c<=.04045,c/12.92,((np.maximum(c,0)+.055)/1.055)**2.4)
def srgb(c): return np.where(c<=.0031308,c*12.92,1.055*np.maximum(c,1e-9)**(1/2.4)-.055)
def malen(img, alpha, cov, farbe='#17110E', wand='#F04E37', glanz=0.0):
    """img BGR sRGB 0..1, alpha = Objektdeckung. Reflexionsverhältnis Farbe/Wand in linearem Licht."""
    L=lin(img).astype(np.float32); a=alpha[...,None].astype(np.float32); w=(alpha<.004).astype(np.float32)
    k=lambda x,s: cv2.GaussianBlur(x,(0,0),s)
    den=k(w,2.0); near=k(L*w[...,None],2.0)/np.maximum(den,1e-6)[...,None]; d2=k(w,9.0); far=k(L*w[...,None],9.0)/np.maximum(d2,1e-6)[...,None]
    W=np.where((den>.02)[...,None],near,far); W=np.where((alpha<.004)[...,None],L,W)          # Wandlicht hinter Kantenpixeln
    h=lambda s: lin(np.array([int(s.lstrip('#')[i:i+2],16)/255 for i in (4,2,0)])); q=(h(farbe)/h(wand)).astype(np.float32)
    lum=W@np.array([.0722,.7152,.2126],np.float32); ziel=W*np.minimum(q,3)*(1-.0)+0
    return srgb(np.clip(L-(1-a)*cov[...,None]*(W-ziel),0,1)).astype(np.float32)
