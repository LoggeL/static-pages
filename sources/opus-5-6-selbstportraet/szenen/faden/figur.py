"""Bergsteiger aus einfachen Koerpern. Meter-artige Masse (Koerperhoehe 1.8), x = Laufrichtung, y = links, z = oben."""
import numpy as np, math
def _sph(nu=20,nv=12):
    th=np.linspace(0,2*np.pi,nu,endpoint=False); ph=np.linspace(0,np.pi,nv); return th,ph
def loft(rings):
    """rings: [k,n,3] geschlossene Ringe -> verts, quads (Enden als Fast-Punkt)"""
    k,n,_=rings.shape; i=np.arange(k*n).reshape(k,n); j=np.roll(i,-1,1); F=np.stack([i[:-1],i[1:],j[1:],j[:-1]],-1).reshape(-1,4); return rings.reshape(-1,3),F
def frame(d):
    d=d/np.linalg.norm(d); a=np.array([0,1.,0]) if abs(d[1])<.9 else np.array([1.,0,0]); u=np.cross(a,d); u/=np.linalg.norm(u); return u,np.cross(d,u),d
def capsule(a,b,ra,rb,flat=1.0,n=18,m=7):
    a,b=np.asarray(a,float),np.asarray(b,float); u,v,d=frame(b-a); th=np.linspace(0,2*np.pi,n,endpoint=False); R=[]
    for p in np.linspace(-np.pi/2,0,m): R.append((a+d*ra*np.sin(p),max(ra*np.cos(p),1e-4)))
    for p in np.linspace(0,np.pi/2,m): R.append((b+d*rb*np.sin(p),max(rb*np.cos(p),1e-4)))
    return loft(np.array([c+r*(np.cos(th)[:,None]*u+flat*np.sin(th)[:,None]*v) for c,r in R]))
def sup(c,ax,R,e=.45,n=28,m=16):
    """Superellipsoid = gerundeter Kasten; ax Halbachsen, R 3x3 Drehung"""
    f=lambda w,q:np.sign(w)*np.abs(w)**q; th=np.linspace(0,2*np.pi,n,endpoint=False); ph=np.linspace(-np.pi/2+1e-3,np.pi/2-1e-3,m); r=[]
    for p in ph: r.append(np.stack([f(np.cos(p),e)*f(np.cos(th),e)*ax[0],f(np.cos(p),e)*f(np.sin(th),e)*ax[1],np.full(n,f(np.sin(p),e)*ax[2])],1)@np.asarray(R).T+c)
    return loft(np.array(r))
def Ry(a): c,s=math.cos(a),math.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def Rz(a): c,s=math.cos(a),math.sin(a); return np.array([[c,-s,0],[s,c,0],[0,0,1.]])
def ik(h,f,l1,l2,s=1):
    """Knie zwischen Huefte und Knoechel, nach vorn gebeugt"""
    d=f-h; L=min(np.linalg.norm(d),l1+l2-1e-3); e=d/np.linalg.norm(d); a=(l1*l1-l2*l2+L*L)/(2*L); q=math.sqrt(max(l1*l1-a*a,0)); fw=np.array([s*1.,0,0]); n=fw-e*(fw@e); n/=np.linalg.norm(n); return h+e*a+n*q, h+e*L
def foot(ph,half=.41,lift=.13):
    ph%=1; duty=.60
    if ph<duty: t=ph/duty; x=half*(1-2*t); up=.10*max(0,(t-.70)/.30)**1.6; pitch=-.18*max(0,1-t/.15)+.75*max(0,(t-.65)/.35)**1.3
    else: t=(ph-duty)/(1-duty); e=t*t*(3-2*t); x=-half+2*half*e; up=.10*(1-t)**2+lift*math.sin(math.pi*t)**1.2; pitch=.75*(1-t)**1.5-.18*t
    return x,up,pitch
def body(ph,grade=.18,yaw=0.,bank=0.):
    """-> Teile {name: (V,F)}, Lampenort, Blickrichtung"""
    P={}; add=lambda n,vf:P.setdefault(n,[]).append(vf)
    bob=.022*math.cos(4*math.pi*(ph-.12)); hip=np.array([0.02,0,.885+bob]); lean=.24; sway=.018*math.sin(2*math.pi*ph)
    ground=lambda x,y:x*grade+y*bank
    for sd,o in ((1,0.),(-1,.5)):
        x,u,pi_=foot(ph+o); y=.095*sd; an=np.array([x,y,.105+u+ground(x,y)]); h=hip+np.array([.03*math.cos(2*math.pi*(ph+o)),.10*sd+sway,0]); k,an=ik(h,an,.43,.42)
        add('hose',capsule(h,k,.098,.066)); add('hose',capsule(k,an+np.array([0,0,.02]),.066,.052)); add('stulpe',capsule(k+(an-k)*.62,an+np.array([0,0,.01]),.064,.060))
        R=Ry(pi_-math.atan(grade)); add('schuh',sup(an+R@np.array([.055,0,-.045]),(.145,.052,.055),R,.6))
    RT=Ry(lean); ch=lambda *v:hip+np.array([0,sway,0])+RT@np.array(v,float); tw=.10*math.sin(2*math.pi*ph)
    add('jacke',capsule(ch(0,0,.0),ch(.01,0,.20),.150,.148,1.0)); add('jacke',capsule(ch(.01,0,.18),ch(.0,0,.44),.150,.128,1.18)); add('jacke',capsule(ch(0,-.15,.47),ch(0,.15,.47),.082,.082))
    add('ruck',sup(ch(-.235,0,.30),(.125,.175,.285),RT,.42)); add('ruck',sup(ch(-.245,0,.60),(.115,.155,.075),RT,.5)); add('rolle',capsule(ch(-.25,-.21,.01),ch(-.25,.21,.01),.068,.068)); add('ruck',sup(ch(-.375,0,.22),(.04,.11,.13),RT,.5))
    neck=ch(.03,0,.55); hd=neck+np.array([.055,0,.125]); add('haut',capsule(neck,hd,.055,.07)); RH=Rz(yaw)@Ry(.20)
    add('haut',sup(hd,(.098,.082,.115),RH,.95)); add('muetze',sup(hd+RH@np.array([-.012,0,.045]),(.112,.098,.098),RH,.95)); add('muetze',capsule(hd+RH@np.array([-.09,-.05,-.055]),hd+RH@np.array([-.09,.05,-.055]),.05,.05))
    lamp=hd+RH@np.array([.118,0,.062]); add('lampe_g',sup(hd+RH@np.array([.10,0,.062]),(.022,.036,.026),RH,.6)); add('lampe',sup(lamp,(.014,.028,.022),RH,.9))
    # Arme: rechter (Betrachterseite, y<0) mit Stock, linker schwingt
    for sd,o in ((-1,0.),(1,.5)):
        sh=ch(.0,.195*sd,.46); a=math.cos(2*math.pi*(ph+o+.02)); 
        hand=sh+np.array([.27+.13*a,.045*sd,-.30+.05*a]); el,hand=ik(sh,hand,.27,.25,-1); add('jacke',capsule(sh,el,.066,.052)); add('jacke',capsule(el,hand,.052,.040)); add('hand',sup(hand,(.045,.036,.045),np.eye(3),.9))
        q=(ph+o+.02)%1; tx=hand[0]+.12+.02*a if q>.6 else None
        # Stockspitze: im Stand am Boden mitlaufend, sonst leicht angehoben
        t=q/.6 if q<=.6 else (q-.6)/.4; xs=.62-.80*t if q<=.6 else -.18+.80*(t*t*(3-2*t)); up=0 if q<=.6 else .10*math.sin(math.pi*t); tip=np.array([xs,.27*sd,up+ground(xs,.27*sd)]); d=hand-tip; d/=np.linalg.norm(d); add('stock',capsule(tip,hand+d*.07,.011,.014,n=10,m=3)); add('stock',capsule(tip+d*.06,tip+d*.068,.045,.045,n=12,m=3))
    out={}
    for n,l in P.items():
        V=[];F=[];b=0
        for v,f in l: V.append(v); F.append(f+b); b+=len(v)
        out[n]=(np.vstack(V),np.vstack(F))
    return out,lamp,RH@np.array([1.,0,0])
