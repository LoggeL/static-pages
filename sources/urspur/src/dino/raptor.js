// Deinonychus. The arm is a folded, feathered forelimb. Each manus,
// eyelid and raised second toe moves independently in the single skin.
import {clamp,smooth,mix,PI,TAU,col,damp,noise,v3} from '../math.js'
import {spline} from '../sculpt.js'

const sides=[-1,1]
const {sin,cos,abs,min,max,sqrt,pow}=Math
const fall=u=>Math.exp(-u*u)
const bone=col(0xfdeac0),black=col(0x110e10),horn=col(0x282528)
const band=(x,w)=>1-smooth(w*.36,w,abs(x))
const tag=a=>a<0?'L':'R'

export function configure(S){
  S.palette=[0x525b60,0x29303b,0xcdba92,0xb05a2c,0x161b22]
  S.hind=[-.425,1.862,.323,.307,.36]
  // Body depth on its flank, used by the shared collapse animation.
  S.radius=.901
  S.tail=-.935
  S.neck=.937
  S.head=[1.926,2.447]
  S.jaw=[2.033,2.283]
  S.body=[
    [-4.25,1.793,.006,.008],[-3.97,1.811,.051,.056],
    [-3.34,1.824,.092,.098],[-2.43,1.824,.136,.147],
    [-1.671,1.842,.195,.205],[-1.126,1.859,.301,.277],
    [-.693,1.861,.414,.384],[-.273,1.822,.441,.462],
    [.192,1.759,.446,.519],[.572,1.767,.427,.497],
    [.866,1.827,.362,.431],[1.098,1.921,.277,.341],
    [1.32,2.104,.219,.278],[1.478,2.313,.205,.226],
    [1.646,2.451,.209,.204],[1.905,2.476,.217,.202],
    [2.089,2.461,.143,.137]
  ]
}

function faceColors(c){
  const [base,dark,belly,rust,ink]=c.pal
  const ivory=belly.clone().lerp(bone,.38)
  const ochre=rust.clone().lerp(belly,.17)
  const copper=rust.clone().lerp(dark,.36)
  const ash=base.clone().lerp(belly,.21)
  const skin=(x,y,z,s,q)=>{
    const g=noise(z*19+x*3,y*25)
    const n=noise(z*7.9+x*.393,y*11)
    const line=2.568-.16*(z-2.244)+.021*sin((z-2.211)*11)
    const flank=1-Math.abs(q)*.63
    const cap=smooth(2.33,2.15,z)
    const streak=band(y-line+.011*n,.098+.014*g)*smooth(2.45,2.235,z)
    const r=base.clone().lerp(ash,.31).lerp(ochre,.21+.084*n)
    r.lerp(dark,smooth(2.38,2.6,y)*.84)
    r.lerp(copper,smooth(2.57,2.686,y)*.9)
    r.lerp(ink,streak*.956)
    r.lerp(ivory,.715*band(y-(line-.116)+n*.023,.046)*cap)
    r.lerp(belly,smooth(2.376,2.266,y+.025*g)*.76)
    r.lerp(ink,smooth(2.794,2.986,z)*.73)
    r.lerp(dark,.51*fall((z-2.59)/.124)*fall((y-2.416)/.06))
    return r.multiplyScalar(.94+.184*g+.086*n-.129*flank*cap)
  }
  return {skin,ivory,ochre,copper,ash}
}

const cranium=[
  [1.75,.139,2.335,2.622],[1.887,.22,2.236,2.69],
  [2.006,.251,2.213,2.723],[2.125,.255,2.249,2.734],
  [2.245,.213,2.276,2.701],[2.345,.186,2.266,2.633],
  [2.502,.151,2.236,2.543],[2.678,.129,2.223,2.515],
  [2.786,.131,2.238,2.504],[2.871,.113,2.251,2.48],
  [2.928,.073,2.259,2.447],[2.954,.031,2.277,2.378],
  [2.964,.001,2.308,2.31]
]
const mandible=[
  [1.936,.101,2.187,2.302],[1.99,.171,2.131,2.334],
  [2.09,.205,2.081,2.255],[2.258,.18,2.074,2.249],
  [2.469,.145,2.064,2.216],[2.682,.12,2.071,2.198],
  [2.821,.113,2.09,2.21],[2.901,.089,2.123,2.226],
  [2.929,.043,2.165,2.217],[2.94,.008,2.204,2.208]
]
function sample(path,z){
  const maxI=path.length-2
  let i=0
  while(i<maxI && path[i+1][0]<z)i++
  return spline(path,i+clamp((z-path[i][0])/(path[i+1][0]-path[i][0])))
}

function boneContours(c,fc){
  const {m,head,jaw,pal}=c
  const [base,dark,belly,rust,ink]=pal
  for(const upper of [true,false]){
    const path=upper?cranium:mandible
    const steps=upper?3:2,n=upper?32:22
    const joint=upper?head:jaw
    for(let i=0;i<=(path.length-1)*steps;i++){
      const [z,w,b,t]=spline(path,i/steps)
      const start=m.p.length/3
      for(let j=0;j<n;j++){
        const s=cos(TAU*j/n),q=sin(TAU*j/n)
        const y=mix(b,t,upper?pow(.5+.5*q,1.33):1-pow(.5-.5*q,1.46))
        let x=w*Math.sign(s)*pow(abs(s),.609)
        const fossa=fall((z-2.526)/.137)*fall((y-2.421)/.059)
        const eye=fall((z-2.248)/.079)*fall((y-2.563)/.075)
        if(upper)x*=1-.157*max(q,0)-.163*fossa-.181*eye+.034*sin(z*30)*smooth(2.33,2.42,y)
        const p=upper?fc.skin(x,y,z,s,q):
          belly.clone().lerp(fc.ash,.18+.14*sin(y*31+z*4)).lerp(ink,.52*smooth(2.775,2.936,z))
            .multiplyScalar(.79+.14*noise(y*88,z*41)+.081*sin(z*63))
        p.lerp(upper?ink:dark,smooth(.74,.988,upper?-q:q)*.78)
        m.point(x,y,z,p,joint)
      }
      if(i)m.join(start-n,n)
    }
  }
  // The retroarticular region tapers towards the fused throat fold.
  for(const a of sides){
    const c1=base.clone().lerp(fc.copper,.54)
    m.loft([[a*.171,2.371,1.799,.015,.022],[a*.19,2.361,1.926,.061,.16],
      [a*.203,2.339,2.041,.071,.128],[a*.214,2.351,2.133,.054,.083],
      [a*.2,2.411,2.255,.032,.029],[a*.177,2.444,2.355,.008,.008]],
      (x,y,z,s,q,t)=>fc.skin(x,y,z,s,q).lerp(c1,band(t-.394,.247)*.42),head,11,2,'z')
    m.loft([[a*.178,2.258,1.922,.008,.008],[a*.213,2.223,2.019,.044,.085],[a*.203,2.16,2.166,.021,.046],
      [a*.134,2.139,2.364,.008,.017],[a*.106,2.131,2.536,.003,.003]],
      (x,y,z,s,q,t)=>fc.ash.clone().lerp(belly,.34+.53*t).lerp(dark,.25*fall((t-.184)/.1)),jaw,9,2,'z')
    // Brow and jugal ridges. Their silhouette screens the recessed eye.
    m.loft([[a*.13,2.598,1.897,.024,.044],[a*.174,2.646,2.039,.085,.064],
      [a*.169,2.654,2.152,.093,.052],[a*.169,2.639,2.25,.081,.044],
      [a*.15,2.593,2.336,.063,.045],[a*.093,2.535,2.411,.004,.006]],
      (x,y,z,s,q,t)=>dark.clone().lerp(fc.ochre,smooth(-.23,.78,q)*.86).lerp(ink,smooth(.15,-.93,q))
        .multiplyScalar(.91+.117*cos(162*z)+noise(x*72,z*41)*.08),head,12,3,'z')
    m.loft([[a*.204,2.454,2.024,.012,.013],[a*.246,2.451,2.111,.031,.034],
      [a*.21,2.462,2.232,.026,.026],[a*.188,2.504,2.305,.016,.018],
      [a*.172,2.53,2.362,.008,.01]],
      (x,y,z,s,q,t)=>ink.clone().lerp(belly,.084+.618*smooth(-.36,.86,q)),head,10,2,'z')
    // Tear-shaped external naris and an irregular rim.
    m.loft([[a*.104,2.442,2.737,.007,.01],[a*.104,2.439,2.774,.021,.029],
      [a*.107,2.423,2.817,.021,.024],[a*.102,2.417,2.85,.012,.013],
      [a*.084,2.414,2.876,.005,.005]],(x,y,z,s,q,t)=>fc.ash.clone().lerp(ink,.387+.231*q),head,9,2,'z')
    m.loft([[a*.107,2.44,2.749,.003,.002],[a*.122,2.435,2.782,.011,.015],
      [a*.124,2.424,2.819,.009,.016],[a*.115,2.416,2.847,.001,.004]],black,head,10,2,'z')
    // Light catching scales over the brow and a row of jaw pits.
    for(let j=0;j<8;j++){
      const t=j/7,z=2.04+t*.274
      const x=.246+.016*sin(t*4)-t*.011
      const y=2.662+.012*sin(t*4)-.041*t*t
      m.oval(a*x,y,z,.011,.011,.024,fc.ochre.clone().lerp(dark,j%3===0?.37:.12),head,6,4,-.01*t)
    }
    for(let j=0;j<12;j++){
      const z=2.389+j*.0465
      const [,w,h]=sample(cranium,z)
      const r=.0046+.0017*sin(j*4)
      m.oval(a*(w*.931),h+.056+.005*sin(j*2.7),z,r*.612,r*.75,r*1.04,dark,head,6,4)
    }
  }
}

function iris(c,a){
  const {m,head,pal}=c
  const [base,dark,belly,rust,ink]=pal
  m.oval(a*.162,2.555,2.188,.056,.084,.144,(x,y,z,s,q)=>ink.clone().lerp(dark,.58*abs(q)),head,12,8,-.028)
  const center=v3(a*.211,2.551,2.234)
  const N=v3(.765*a,.01,.643),U=v3(-.643*a,-.173,.765),V=v3(0,1,0)
  const eye=(u,v,n)=>center.clone().addScaledVector(U,u).addScaledVector(V,v).addScaledVector(N,n)
  const n=32, lid=m.joint('lid'+tag(a),center.x,center.y,center.z,head)
  const radii=[0,.184,.314,.354,.444,.536,.622,.693,.742,.822,.932,1,1.084,1.217,1.362,1.487,1.72]
  const amber=col(c.rare?0x88c4dd:0xe8931a),light=col(c.rare?0xc6f8ef:0xffe57b)
  for(let i=0;i<radii.length;i++){
    const r=radii[i],baseI=m.p.length/3
    for(let j=0;j<n;j++){
      const theta=TAU*j/n,s=cos(theta),q=sin(theta)
      const sx=s*r*(.623+.377*smooth(.707,1,r)),sy=q*r
      const u=.068*sx,v=.042*sy
      const radial=r+.017*sy
      const rim=.011+.032*(1-min(1,r*r))
      const p=eye(u,v,rim+.008*band(r-1.11,.162)-.11*max(0,r-1.137))
      const tint=black.clone().lerp(amber,smooth(.314,.438,radial)*smooth(.783,.652,radial))
      tint.lerp(light,.57*smooth(.398,.528,radial)*smooth(.693,.566,radial))
      tint.multiplyScalar(.966+.217*sin(11*theta)+.139*cos(7*theta)-q*.24)
      if(r>.843)tint.lerp(ink,.42).lerp(dark,smooth(.98,1.488,r))
      if(r>1.062)tint.lerp(rust,.42*band(r-1.19,.264))
      m.point(p.x,p.y,p.z,tint,head)
    }
    if(i)m.join(baseI-n,n,a<0)
  }
  for(const [u,v,r] of [[.013,.018,.006],[.027,.007,.0026]]){
    const p=eye(u,v,.036)
    m.oval(p.x,p.y,p.z,r,r,r,bone,head,7,5)
  }
  // Sliding nictitating membrane with fixed corners, fully closes on blink.
  const k=16
  for(let j=0;j<=4;j++)for(let i=0;i<=k;i++){
    const u=i/k*2-1,w=sqrt(1-u*u),g=j/4
    const p=eye(.069*u,.044*w+.008*(1-g)-.004*g,.016+.017*sin(PI*g)+.004*g)
    const index=m.p.length/3
    m.point(p.x,p.y,p.z,ink.clone().lerp(rust,.27*(1-g)),[head,lid,w*g])
    if(i*j){
      const bl=index-k-2,br=bl+1,tl=index-1,tr=index
      if(a>0)m.indices.push(bl,br,tr,tr,tl,bl)
      else m.indices.push(bl,tr,br,tr,bl,tl)
    }
  }
}

function dentition(c,fc){
  const {m,head,jaw,neck,pal}=c
  const flesh=col(0x692633),pink=col(0xa34b46),gum=col(0x622932),throat=col(0x29121a)
  const tongue=m.joint('tongue',0,2.208,2.219,jaw)
  const tint=(x,y,z,s,q,t)=>flesh.clone().lerp(pink,.45+.37*sin(61*z)+.134*sin(s*11))
  m.loft([[0,2.282,2.064,.132,.029],[0,2.258,2.205,.139,.032],[0,2.227,2.482,.107,.026],
    [0,2.214,2.693,.092,.024],[0,2.228,2.828,.086,.023],[0,2.255,2.931,.03,.021]],
    (x,y,z,s,q,t)=>tint(x,y,z,s,q,t).lerp(throat,.9*(1-smooth(.02,.631,t))),head,14,2,'z',
    (p,s,q,t)=>{p.y+=.012*(1-s*s)+.003*cos(p.z*94)})
  m.loft([[0,2.225,2.034,.137,.037],[0,2.212,2.185,.147,.039],[0,2.192,2.452,.128,.033],
    [0,2.164,2.683,.082,.038],[0,2.194,2.873,.07,.021],[0,2.208,2.923,.026,.017]],gum,jaw,14,2,'z')
  m.loft([[0,2.223,2.066,.084,.013],[0,2.243,2.228,.122,.03],[0,2.218,2.445,.081,.035],
    [0,2.208,2.686,.057,.032],[0,2.244,2.783,.041,.018],[0,2.248,2.824,.001,.001]],
    (x,y,z,s,q,t)=>flesh.clone().lerp(pink,.358+.427*t).lerp(throat,.47*band(x,.009)+.325*(1-t)),
    (x,y,z)=>[jaw,tongue,smooth(2.219,2.47,z)],12,3,'z',
    (p,s,q,t)=>{p.y-=.009*band(s,.43)+.003*sin(99*p.z)})
  for(const a of sides){
    for(let j=0;j<=6;j++){
      const t=j/6
      for(let i=0;i<=8;i++){
        const f=i/8,z=2.009+.338*f-.045*sin(t*PI)*f
        const base=m.p.length/3
        const x=(.162+.046*sin(f*PI)-.025*f-.037*t-.014*sin(PI*t)+.004*cos(31*t))*a
        const y=mix(2.345-.037*f,2.184-.038*f,t)+.005*sin(15*f)
        const material=flesh.clone().lerp(pink,f*.57+.25*pow(sin(24*t),2)).lerp(throat,(1-f)*.73)
        m.point(x,y,z,material,[head,jaw,t])
        if(i*j){
          const bl=base-10,br=base-9,tl=base-1
          if(a>0)m.indices.push(bl,br,base,base,tl,bl)
          else m.indices.push(bl,base,br,base,bl,tl)
        }
      }
    }
    for(const upper of [true,false]){
      const path=upper?cranium:mandible,sign=upper?-1:1
      const count=upper?15:13,binding=upper?head:jaw
      const r=m.seed
      const lip=[]
      for(let i=0;i<=14;i++){
        const z=2.172+(upper?.754:.736)*i/14
        const [,w,b,t]=sample(path,z)
        lip.push([a*w*.768,upper?b+.018:t-.013,z,.028,.021])
      }
      lip[0][0]*=.8;lip[0][3]=.004;lip[0][4]=.004
      lip.push([a*.011,upper?2.287:2.194,upper?2.944:2.927,.005,.006])
      m.loft(lip,(x,y,z,s,q,t)=>fc.copper.clone().lerp(fc.ash,.39).lerp(horn,smooth(-.48,.57,q*sign))
        .multiplyScalar(.62+.16*cos(139*z)),binding,7,1,'z')
      for(let j=0;j<count;j++){
        const t=j/(count-1),z=(upper?2.301:2.324)+(upper?.599:.558)*t+(r()-.5)*.009
        const [,w,b,v]=sample(path,z)
        const y=upper?b+.012:v-.006,x=a*w*(upper?.667:.62),radius=.014+.004*r()-.003*t
        const h=sign*(upper?.093:.069)*(.72+.21*sin(PI*t)+.251*sin(1.7*j)**2-.22*t)
        const enamel=(x,y,z,s,q,t)=>gum.clone().lerp(bone,smooth(.05,.56,t)).multiplyScalar(.76+.17*t+.08*s)
        m.loft([[x,y,z,radius*.98,radius*1.221],[x-a*.001,y+h*.347,z+.002,radius*.831,radius],
          [x-a*.003,y+h*.733,z-.004,radius*.477,radius*.55],[x-a*.006,y+h,z-.016,.00076,.00081]],
          enamel,binding,7,1)
      }
    }
  }
  m.loft([[0,2.166,1.304,.063,.049],[0,2.203,1.564,.142,.144],[0,2.181,1.808,.164,.136],[0,2.165,2.023,.161,.114],
    [0,2.12,2.248,.092,.062],[0,2.113,2.47,.038,.023]],
    (x,y,z,s,q,t)=>fc.ash.clone().lerp(fc.ivory,.415+.127*cos(t*43)+.091*s),
    (x,y,z,s,q,t)=>[neck,jaw,smooth(1.602,2.074,z)],12,2,'z')
}
// Pennaceous feathers are closed, cambered vanes. The leading and trailing
// edges sweep by different amounts, so the secondary feathers nest together.
function plume(c,root,tip,span,normal,width,binding,tint,flags=0){
  const {m}=c
  const axis=tip.clone().sub(root)
  const length=axis.length()
  if(length<.0001)return
  const d=axis.clone().normalize()
  const u=span.clone().addScaledVector(d,-span.dot(d)).normalize()
  const v=d.clone().cross(u)
  if(v.dot(normal)<0){u.negate();v.negate()}
  const detail=flags>0,primary=flags===2
  const path=detail?[0,.14,.322,.496,.68,.82,.925,1]:[0,.38,.748,1]
  const cross=detail?[[1,0],[.103,.61],[0,.993],[-.132,.54],[-1,0],[0,-.43]]:
    [[1,0],[0,.91],[-1,0],[0,-.44]]
  const point=v3(),bend=primary?.061:.034
  const fleck=m.seed()-.5
  const col0=tint.clone().multiplyScalar(.69+fleck*.21)
  const barColor=c.pal[2].clone().lerp(c.pal[1],primary?.264:.682)
  for(let i=0;i<path.length;i++){
    const t=path[i],sw=sin(PI*t),r=width*(.013+pow(sw,.582)*(.822+.426*t))
    const b=m.p.length/3
    for(const [s,q] of cross){
      const offset=s*(1+.152*s)
      const tth=t-abs(s)*r/length*.412
      point.copy(root).addScaledVector(axis,tth).addScaledVector(u,r*offset+fleck*.062*sw*length)
        .addScaledVector(v,bend*length*sw+r*q*(detail?.185:.272))
      const color=col0.clone().lerp(tint,smooth(.01,.68,t))
      if(detail){
        const stripe=band(t-.824+fleck*.023,.07)
        color.lerp(barColor,(primary?.74:.38)*stripe).lerp(c.pal[4],smooth(.855,1,t)*.83)
        if(q>.9)color.lerp(c.pal[2],.166*smooth(1,.51,t))
      }
      color.multiplyScalar((.89+.146*q+.132*s+.052*sin(11*t))*(.91+.151*t))
      m.point(point.x,point.y,point.z,color,binding,s,q,t)
      c.vanes.push(m.p.length/3-1,-s-2,t)
    }
    if(i)m.join(b-cross.length,cross.length)
  }
}

function mantle(c,fc){
  const {S,bodyWeights,m,pal,head}=c
  const [base,dark,belly,rust,ink]=pal
  const rng=m.seed
  const blue=base.clone().lerp(c.rare?fc.ash:col(0x244755),.53)
  const feathers=(x,y,z,s,q)=>{
    const g=noise(z*14+y*7,abs(x)*16-y*4)
    const n=noise(z*6.66+y*9,x*4.54+2*y)
    const tail=smooth(-.4,-1.47,z)
    const stripe=.5+.5*cos(z*11.762+g*.67+(s*.576)+q*.373)
    const tuft=blue.clone().lerp(dark,.28+.21*n+.22*q)
    tuft.lerp(ink,.745*tail*smooth(.28,.74,stripe))
    tuft.lerp(belly,smooth(.16,-.694,q+n*.21)*(.97-.739*tail))
    tuft.lerp(fc.copper,smooth(.7,1.468,z)*smooth(.336,-.17,q)*.86)
    tuft.lerp(fc.ivory,smooth(.834,1.5,z)*smooth(-.07,-.761,q))
    tuft.lerp(ink,band(q-.229-.253*sin(z*1.791),.181)*smooth(.95,1.633,z))
    const mottle=.884+.192*g+.081*n+.057*sin(84*z+11*q)
    return tuft.multiplyScalar(mottle)
  }
  c.body(feathers,(p,s,q,t)=>{
    const r=sin(1.742*p.z+19*p.y+7*s)
    p.x*=1+.021*r
    p.y+=smooth(.01,.776,t)*q*.009*r
  })
  const frame=(z,angle,offset)=>{
    const [,y,w,h]=sample(S.body,z)
    const dy=(sample(S.body,z+.02)[1]-sample(S.body,z-.02)[1])/.04
    const l=1/Math.hypot(dy,1)
    const s=sin(angle),q=cos(angle)
    return {
      point:v3(s*(w+offset),y+q*l*(h+offset),z-q*dy*l*(h+offset)),
      span:v3(q,-s*l,s*dy*l),normal:v3(s,q*l,-q*dy*l)
    }
  }
  for(const [begin,finish,rows,arc,count,width,len] of [
    [-3.88,-1.394,13,1.495,5,.059,.331],
    [-1.32,.895,16,1.363,10,.088,.346],
    [.986,1.961,11,2.548,14,.063,.253]
  ]){
    for(let i=0;i<rows;i++)for(let j=0;j<count;j++){
      const z=mix(begin,finish,(i+.16*rng())/rows)
      const alpha=arc*2*((j+.17+.414*(i&1)+.259*rng())/count-.5)
      const q=cos(alpha),s=sin(alpha),neck=z>.927,back=smooth(1.39,.19,abs(alpha))
      const a=frame(z,alpha,-.012)
      const L=len*(.829+.327*rng())
      const b=frame(z-L,alpha*(1.021+.147*rng()),(.013+.028*rng())*(neck?1.67:1))
      const tint=feathers(a.point.x,a.point.y,z,s,q).multiplyScalar(.806+.617*rng())
      if(neck)tint.lerp(fc.copper,.651*back*smooth(1.222,1.839,z))
      if(j%3===0)tint.lerp(belly,.083*max(0,sin(z*13+1.6)))
      plume(c,a.point,b.point,a.span,a.normal,width*(.81+.34*rng()),bodyWeights,tint)
    }
  }
  const crest=m.joint('crown',0,2.615,1.962,head)
  for(const a of sides){
    for(let j=0;j<20;j++){
      const f=j/20,b=sin(f*3.1)
      const x=a*(.033+.202*f)
      const root=v3(x,2.692-.141*f*f,2.137-.197*f+.034*rng())
      const tip=v3(x*1.396+(.03*rng()-.017),2.719-.246*f+.112*rng(),1.563-.132*b+.19*rng())
      const tint=fc.copper.clone().lerp(dark,.524*f).lerp(rust,.42*rng())
      plume(c,root,tip,v3(a*(1-f),-f,0),v3(a*f,1-f,0),.044+.022*rng(),crest,tint)
    }
    for(let i=0;i<5;i++){
      const z=2.14-.023*i
      for(let j=0;j<5;j++){
        const f=j/4
        const root=v3(a*(.189+.016*sin(3*f)),2.543-.206*f,z-.025)
        const tip=v3(a*(.251+.035*rng()),2.549-.246*f-.057*rng(),z-.251-.172*rng())
        const tint=(f<.32?ink:f<.56?belly:fc.copper).clone().lerp(dark,.196*rng())
        plume(c,root,tip,v3(0,1,0),v3(a,0,0),.042+.021*rng(),bodyWeights,tint)
      }
    }
  }
  // Slim tail fan with asymmetrical growth, one joint per lateral vane group.
  for(const a of sides){
    const hinge=m.joint('fan'+tag(a),0,1.824,-3.246,c.end)
    for(let i=0;i<19;i++){
      const f=i/18,[z,y,w]=sample(S.body,-2.262-f*1.782)
      const root=v3(a*w*.69,y,z)
      const tip=v3(a*(.125+.223*sin(f*PI)+.037*rng()),y-.086+.075*f+.041*rng(),z-.405-.358*(1-f))
      const tint=blue.clone().lerp(ink,.153+.401*sin(11.62*z)).lerp(fc.ash,.41*fall((f-.65)/.089))
      const fanWeights=(x,y,z)=>[c.tip,hinge,smooth(-2.436,-3.317,z)]
      plume(c,root,tip,v3(1,0,0),v3(0,1,0),.076+.037*rng(),fanWeights,tint,1)
    }
    for(let i=0;i<5;i++){
      const root=v3(a*.038,1.809,-3.864-.046*i)
      const tip=v3(a*.041*i,1.798-.015*i,-4.551+.044*i)
      plume(c,root,tip,v3(1,0,0),v3(0,1,0),.079,hinge,blue.clone().lerp(ink,.408),2)
    }
  }
}

function wing(c,a,fc){
  const {m,torso,pal}=c
  const [base,dark,belly,rust,ink]=pal
  const rng=m.seed,s=tag(a)
  const shoulder=m.joint('arm'+s,a*.301,1.853,.837,torso)
  const elbow=m.joint('elbow'+s,a*.539,1.476,.494,shoulder)
  const wrist=m.joint('wrist'+s,a*.636,1.289,1.102,elbow)
  const hand=m.joint('hand'+s,a*.637,1.149,1.142,wrist)
  const color=(x,y,z,o,q,t)=>dark.clone().lerp(base,.63*abs(o)).lerp(fc.copper,.061*q+.139*t)
  const p=(x,y,z,r,h=r)=>[a*x,y,z,r,h]
  m.loft([p(.196,1.992,.903,.078),p(.322,1.841,.792,.156,.223),
    p(.436,1.693,.603,.148,.176),p(.526,1.517,.53,.127,.148),
    p(.553,1.463,.497,.104,.11),p(.568,1.403,.672,.103,.119),
    p(.603,1.351,.856,.086,.102),p(.624,1.309,1.039,.061,.069),
    p(.641,1.278,1.125,.074,.071),p(.637,1.19,1.149,.068,.084),
    p(.631,1.127,1.153,.048,.077),p(.63,1.096,1.147,.021,.063)],
    color,(x,y,z,s,q,t)=>t<.552?[shoulder,elbow,smooth(.263,.476,t)]:
      t<.836?[elbow,wrist,smooth(.591,.781,t)]:[wrist,hand,smooth(.819,.989,t)],12,2)
  const talon=(x,y,z,s,q,t)=>horn.clone().lerp(fc.ivory,.095+.24*t*t+.052*s)
  for(let j=0;j<3;j++){
    const side=j-1,offset=side*.067,l=j===1?.061:j===0?-.014:0
    const x=.621+.029*side
    m.loft([p(x,1.193,1.151+offset,.041),p(x,1.089,1.16+offset,.043),
      p(x-.014,1.027-l,1.211+offset,.031),p(x-.021,.972-l,1.207+offset,.029),
      p(x-.03,.931-l,1.183+offset,.028)],
      (x,y,z,s,q,t)=>fc.ash.clone().lerp(horn,.66+.194*cos(21*t)),hand,7,2)
    m.loft([p(x-.026,.943-l,1.185+offset,.03,.036),
      p(x-.04,.88-l,1.169+offset,.021,.031),p(x-.06,.829-l,1.113+offset,.014,.019),
      p(x-.085,.822-l,1.046+offset,.001,.001)],talon,hand,8,2)
  }
  const blue=base.clone().lerp(c.rare?fc.ash:col(0x234656),.619)
  const dir=v3(a,0,0)
  // Primaries follow the wrist, secondaries fold over the forearm.
  for(let j=0;j<15;j++){
    const t=j/14
    const start=v3(a*(.623+.025*t),1.142+.22*t,1.119-.139*t)
    const end=v3(a*(.789+.048*t),.677+.68*t+.033*rng(),.213-.681*sin(1.714*t)-.05*rng())
    const tint=blue.clone().lerp(ink,.828-.526*t)
    plume(c,start,end,v3(0,1,0),dir,.081+.017*rng(),wrist,tint,2)
  }
  for(let j=0;j<13;j++){
    const t=j/12
    const start=v3(a*(.626-.065*t),1.339+.156*t,1.049-.548*t)
    const end=v3(a*(.827-.044*t),1.217+.332*t+.033*rng(),-.399+.105*t-.033*rng())
    const tint=blue.clone().lerp(ink,.182+.321*rng())
    plume(c,start,end,v3(0,1,0),dir,.084+.019*rng(),elbow,tint,2)
  }
  for(let layer=0;layer<3;layer++){
    for(let j=0;j<14;j++){
      const t=j/13
      const start=v3(a*(.671-.071*t),1.202+.352*t,1.113-.558*t)
      const end=v3(a*(.809-.042*layer+.032*rng()),.888+.818*t+.024*rng()+.095*layer,
        .348-.414*sin(1.463*t)+.196*layer+.024*rng())
      const tint=(layer===1?fc.ash:layer===2?dark:base).clone().lerp(ink,.491*rng())
      const joint=t<.274?wrist:elbow
      plume(c,start,end,v3(0,1,0),dir,.058+.019*rng(),joint,tint)
    }
  }
  for(let i=0;i<5;i++)for(let j=0;j<6;j++){
    const t=i/4,f=j/5
    const start=v3(a*(.383+.184*t),1.944-.43*t+.057*f,.946-.259*t-.171*f)
    const end=v3(a*(.533+.252*t),1.751-.323*t+.125*f,start.z-.437-.118*rng())
    const tint=base.clone().lerp(fc.copper,.46*t*(1-f)).lerp(ink,.34*rng())
    plume(c,start,end,v3(.4*a,1,0),v3(a,.43,0),.074+.014*rng(),shoulder,tint)
  }
  for(let j=0;j<7;j++)for(let i=0;i<6;i++){
    const t=j/6,q=i/5,w=.134*sin(q*PI)
    const start=v3(a*(.282+.21*t+.091*q),1.955-.384*t+.08*q,.958-.339*t-.146*q)
    const end=v3(a*(.376+.24*t+.145*q+w*.203),1.711-.391*t+.122*q-.033*rng(),start.z-.177-.071*rng())
    const tint=dark.clone().lerp(base,.67*rng()).lerp(fc.copper,.53*(1-q))
    plume(c,start,end,v3(.323*a,.079,1),v3(a,.23,0),.052+.017*rng(),shoulder,tint)
  }
}

// Digits III and IV bear weight. Digit II articulates from the inside of the
// foot, above the ground, with a much deeper, laterally compressed claw.
function hindlimb(c,limb,fc){
  const {m,pal,torso}=c,[base,dark,belly,rust,ink]=pal
  const {prefix,side:a,k:[kx,ky,kz],h:[hx,hy,hz],foot:[fx,fy,fz]}=limb
  const hip=m.byName[prefix+'hip'],knee=m.byName[prefix+'knee']
  const ankle=m.byName[prefix+'ankle'],toes=m.byName[prefix+'toes']
  const rng=m.seed
  const tarsus=fc.ash.clone().lerp(fc.copper,.54)
  const keratin=(x,y,z,s,q,t)=>horn.clone().lerp(ink,.211).lerp(fc.ivory,.04+.18*t*t+.052*q).multiplyScalar(.951+.084*cos(23*t))
  const scutes=(x,y,z,s,q,t)=>tarsus.clone().lerp(ink,.65-.16*q+.146*cos(z*83+y*19))
    .multiplyScalar(.825+.129*sin(81*z)*sin(72*y))
  const p=(x,y,z,w,h=w)=>[a*x,y,z,w,h]
  const path=[
    p(.22,2.184,-.553,.04,.05),p(.269,2.092,-.493,.241,.287),p(.307,1.953,-.407,.287,.416),
    p(.332,1.729,-.354,.307,.441),p(.346,1.532,-.255,.268,.368),
    p(.35,1.32,-.085,.212,.271),[kx,ky+.038,kz-.06,.163,.197],
    [kx,ky-.074,kz-.134,.153,.211],p(.363,.96,-.291,.144,.186),
    p(.366,.845,-.471,.124,.159),p(.362,.728,-.649,.091,.109),
    [hx,hy+.026,hz,.081,.1],[hx,hy-.047,hz+.027,.087,.089],
    p(.361,.451,-.589,.06,.073),p(.366,.269,-.365,.068,.084),
    [fx,fy+.043,fz-.031,.106,.106],[fx,fy-.03,fz+.043,.117,.11],[fx,.021,fz+.06,.058,.068],
    [fx,.014,fz+.062,.01,.004]
  ]
  const legWeights=(x,y,z,s,q,t)=>{
    if(t<.127)return [torso,hip,smooth(.0,.118,t)]
    if(t<.46)return [hip,knee,smooth(.262,.416,t)]
    if(t<.748)return [knee,ankle,smooth(.531,.69,t)]
    return [ankle,toes,smooth(.771,.873,t)]
  }
  m.loft(path,(x,y,z,s,q,t)=>{
    const tint=base.clone().lerp(dark,.377+.271*sin(y*13+z*9))
    tint.lerp(fc.copper,.416*band(t-.44,.082))
    tint.lerp(fc.ash,.237*smooth(.28,-.48,s*a))
    tint.lerp(scutes(x,y,z,s,q,t),smooth(.439,.677,t))
    return tint.multiplyScalar(.91+.14*noise(z*47,x*36+y*9)+.062*cos(117*t))
  },legWeights,14,2,'down')
  for(let i=0;i<8;i++){
    const u=12.32+2.52*i/7
    const [x,y,z,rx,rz]=spline(path,u)
    m.oval(x,y,z+rz*.893,rx*.861,.035,.038,scutes,
      (x,y,z)=>legWeights(x,y,z,0,0,u/18),7,4,-.023)
  }
  // Downy thigh coverts overlap the transition into the bare shank.
  for(let row=0;row<8;row++){
    for(let i=0;i<10;i++){
      const t=1.074+.606*row+.124*rng()
      const ang=-1.38+2.589*(i+.33*(row%2))/9
      const u=cos(ang),w=sin(ang)
      const [x,y,z,rx,rz]=spline(path,t)
      const [X,Y,Z,RX,RZ]=spline(path,t+1.79+.427*rng())
      const root=v3(x+a*rx*u*.902,y,z+rz*w*.925)
      const end=v3(X+a*u*(RX+.03+.052*rng()),Y,Z+(RZ+.076)*w-.087)
      const color=base.clone().lerp(dark,.176+.591*rng())
      color.lerp(fc.ash,.106*band(t-3.74,.72)).lerp(fc.copper,.69*smooth(4.241,5.94,t))
      const weight=(x,y,z,s,q,f)=>legWeights(x,y,z,s,q,(t+1.68*f)/18)
      plume(c,root,end,v3(-a*w,0,u),v3(a*u,0,w),.083+.021*rng(),weight,color)
    }
  }
  for(const outer of [false,true]){
    const L=outer?.448:.558
    const position=(t,y,r,r2=r)=>[fx+a*(outer?.052+.142*t:.003-.002*t),y,fz+L*t,r,r2]
    m.loft([position(-.144,.09,.032),position(.06,.099,.085,.078),position(.249,.082,.07,.07),
      position(.365,.068,.059,.054),position(.501,.066,.059,.057),position(.656,.064,.067,.058),
      position(.787,.051,.056,.046),position(.92,.067,.054,.053),position(1,.058,.041,.037),
      position(1.062,.056,.004,.004)],scutes,toes,9,2,'z')
    for(let j=0;j<6;j++){
      const t=.275+j*.126
      const [x,y,z]=position(t,.116-.022*t)
      m.oval(x,y-.009,z,.046,.023,.042,scutes,toes,6,4,.004)
    }
    m.loft([position(.936,.069,.042,.043),position(1.101,.086,.036,.034),
      position(1.219,.053,.019,.016),position(1.269,.013,.002,.001)],keratin,toes,8,2)
  }
  const sickle=m.joint('sickle'+tag(a),fx-.11*a,.136,fz+.067,toes)
  const b=(dx,y,dz,w,h=w)=>[fx-a*dx,y,fz+dz,w,h]
  m.loft([b(.032,.118,.004,.056),b(.105,.142,.082,.073,.081),b(.14,.213,.162,.065,.061),
    b(.162,.272,.214,.06,.067),b(.174,.333,.244,.065,.075),b(.184,.371,.262,.064,.061)],
    scutes,(x,y,z,s,q,t)=>[toes,sickle,smooth(.066,.471,t)],9,2)
  m.loft([b(.166,.331,.201,.048,.057),b(.176,.372,.256,.063,.078),
    b(.178,.392,.324,.048,.068),b(.181,.363,.389,.036,.049),
    b(.184,.303,.431,.027,.039),b(.182,.228,.443,.016,.026),
    b(.176,.167,.432,.008,.013),b(.17,.126,.408,.001,.001)],
    keratin,sickle,11,2)
  m.loft([b(.034,.252,-.12,.038),b(.091,.151,-.107,.046),b(.117,.098,-.128,.027),
    b(.135,.021,-.177,.001)],(x,y,z,s,q,t)=>t>.63?keratin(x,y,z,s,q,t):scutes(x,y,z,s,q,t),ankle,7,2)
}

export function sculpt(c){
  const fc=faceColors(c),{m}=c
  const stop=[]
  c.vanes=[]
  const group=(weight,freq)=>stop.push([m.p.length/3,weight,freq])
  // Keep the same IK dimensions and joints as the locomotion solver.
  // Replace only the generic leg surface with the feathered hindlimb.
  c.legs()
  for(const key of ['p','c','indices','bones','weights'])m[key].length=0
  for(const limb of c.limbs)hindlimb(c,limb,fc)
  group(.72,2.64)
  mantle(c,fc)
  group(.57,2.62)
  sides.forEach(a=>wing(c,a,fc))
  group(.661,2.42)
  boneContours(c,fc)
  group(.74,2.24)
  dentition(c,fc)
  group(.143,2.1)
  sides.forEach(a=>iris(c,a))
  group(.013,1)
  c.extra.skinStrength=new Float32Array(m.p.length/3)
  c.extra.skinFrequency=new Float32Array(m.p.length/3)
  let begin=0
  for(const [end,weight,freq] of stop){
    c.extra.skinStrength.fill(weight,begin,end)
    c.extra.skinFrequency.fill(freq,begin,end)
    begin=end
  }
  for(let i=0;i<c.vanes.length;i+=3){
    c.extra.skinStrength[c.vanes[i]]=c.vanes[i+1]
    c.extra.skinFrequency[c.vanes[i]]=c.vanes[i+2]
  }
}

export function animate(d,a,t,dt,preview){
  const r=d.rig,slack=d.down,live=1-slack
  const watch=a.state==='alert'?1:0,run=a.state==='charge'?1:0,hunt=a.state==='stalk'?1:0
  if(preview&&a.age===0)d.raptorMood=null
  const mood=d.raptorMood??={watch,run,hunt,probe:0}
  mood.watch=damp(mood.watch,watch,6.1,dt)
  mood.run=damp(mood.run,run,9.3,dt)
  mood.hunt=damp(mood.hunt,hunt,6.8,dt)
  const C=mood.run*live,H=mood.hunt*live,W=mood.watch*live
  const strike=clamp(a.strike||0)*live,call=clamp(a.call||0)*live
  const stopped=(a.speed||0)<.18
  const spring=smooth(.249,.973,strike)
  const crouch=band(strike-.327,.285)*.129
  const beat=d.phase*TAU,gait=d.walk*live,fast=smooth(2,7,a.speed||0)
  const cycle=t+1.648*a.id,lean=a.lean||0
  const focus=clamp(C+.844*H+.532*W+spring)
  const probe=a.state==='graze'&&!preview?band((cycle%8.36)-3.72,1.08):0
  mood.probe=damp(mood.probe,probe,7.23,dt)
  const low=mood.probe*live
  const tilt=Math.tanh(5.1*sin(1.43*cycle+.27*sin(4*cycle)))
  const scan=Math.tanh(4.93*sin(1.82*cycle+.76*cos(1.49*cycle)))
  const breathe=sin(4.75*cycle)
  const inert=a.state==='fallen'||a.state==='stasis'
  const collapse=a.state==='fallen'?smooth(.027,.91,a.age):0
  const roll=(a.id%2===0?-1:1)*collapse
  r.torso.position.y+=.826*spring-.64*crouch
  r.torso.position.z=.347*spring
  r.torso.rotation.x+=.048*H+.027*C-.064*spring
  // The head locks onto the target before the feet leave the ground.
  const alertScan=live*(1-.921*focus)*(1-.392*gait)
  const nod=.102*alertScan*band((cycle%4.5)-2,.366)
  r.neck.rotation.set(.052*live+.048*breathe*live-.23*W+.247*H+.138*C+.064*spring-.179*call+.29*slack+nod+crouch+.48*low,
    .194*scan*alertScan+.147*lean*live,.039*tilt*alertScan-.094*lean*gait)
  r.head.rotation.set(-.056*live+.083*W-.202*H-.176*C+.169*spring-.143*call+.031*slack-.51*nod-.032*cos(beat*2)*gait+.381*low,
    .174*scan*alertScan+.127*sin(2.94*cycle)*alertScan-.049*lean,
    -.158*tilt*alertScan+.079*W+.081*lean*gait)
  r.jaw.rotation.x=clamp(.015+.023*breathe+.059*gait+.462*spring+.178*C+.123*W+.586*call+.146*slack,.004,.791)
  r.tongue.rotation.x=.021*sin(cycle*9)+.13*call-.09*spring
  r.crown.rotation.x=.192*W+.235*call+.158*spring+.03*breathe-.031
  r.tail.rotation.y=.058*sin(cycle*2.311)+.102*gait*cos(beat)-.297*lean
  r.tip.rotation.y=.089*sin(cycle*2.312-1.41)+.059*gait*cos(beat-1.1)-.11*lean
  r.end.rotation.y=.114*sin(cycle*2.312-2.37)-.07*lean
  r.tail.rotation.x=.058*sin(3.13*cycle)-.12*spring-.062*H
  r.tip.rotation.x=.069*sin(3.13*cycle-1.338)-.083*spring
  r.end.rotation.x=.074*sin(3.13*cycle-2.247)
  // Let the jaws and the feathered tail settle on the side of impact.
  if(collapse>0){
    r.neck.rotation.y=mix(r.neck.rotation.y,-.441*roll,collapse)
    r.head.rotation.y=mix(r.head.rotation.y,.116*roll,collapse)
    r.tail.rotation.y=mix(r.tail.rotation.y,.111*roll,collapse)
    r.tip.rotation.y=mix(r.tip.rotation.y,.041*roll,collapse)
    r.end.rotation.y=mix(r.end.rotation.y,-.096*roll,collapse)
    r.head.rotation.z+=.145*roll
  }
  if(!spring||!d.raptorSide)d.raptorSide=sin(.8*cycle)>0?1:-1
  for(const a of sides){
    const s=tag(a),leg=a<0?'bl':'br'
    const wink=1-smooth(.011,.082,abs((cycle+.011*a)%3.24-1.33))
    const blink=inert?max(slack,wink):wink
    // Close the lids towards the lower orbit while clearing the cornea.
    r['lid'+s].position.set(a*(.211+.04*blink),.104-.09*blink,.308+.033*blink)
    r['fan'+s].rotation.set(.019*sin(4.2*cycle+1.3*a),-a*(.085*spring+.025*gait+.023*sin(3*cycle)),a*.026*cos(cycle))
    const drive=a*.123*gait*sin(beat-.4)
    r['arm'+s].rotation.set(-.074+drive+.153*C-.402*spring-.033*breathe,-a*(.042+.094*C+.165*spring),a*(.043+.132*C+.087*call+.932*spring+.153*fast))
    r['elbow'+s].rotation.set(-.072-.51*drive+.063*H-.19*spring,a*(.078*spring+.084*fast),a*(.067*C+.17*spring))
    r['wrist'+s].rotation.set(.022+.052*drive+.089*sin(6.32*cycle)*gait-.241*spring,a*.106*spring,0)
    r['hand'+s].rotation.x=.075*breathe+.152*C-.452*spring
    r['sickle'+s].rotation.x=-.048+.073*sin(4.91*cycle+.93*a)+.139*gait*a*sin(beat)+.146*spring
    const pinned=max(0,-a*roll)
    r['arm'+s].rotation.z-=a*.551*pinned
    r['elbow'+s].rotation.z-=a*.131*pinned
    r['elbow'+s].rotation.y+=a*.042*pinned
    r['wrist'+s].rotation.y+=a*.091*pinned
    r['arm'+s].rotation.x-=.222*collapse
    r[leg+'hip'].rotation.x-=.049*H+.028*C+.49*crouch
    r[leg+'knee'].rotation.x+=1.02*crouch
    r[leg+'ankle'].rotation.x-=.53*crouch
    // Halt the forward curl when the animal stops in mid-stride.
    if(stopped)r[leg+'toes'].rotation.x*=1-.66*gait
    r[leg+'toes'].rotation.y=.051*a
    if(spring>0){
      const cross=a*d.raptorSide
      r[leg+'hip'].rotation.x=mix(r[leg+'hip'].rotation.x,-.927+.137*cross,spring)
      r[leg+'hip'].rotation.z=.172*a*spring
      r[leg+'knee'].rotation.x=mix(r[leg+'knee'].rotation.x,-.235+.42*cross,spring)
      r[leg+'ankle'].rotation.x=mix(r[leg+'ankle'].rotation.x,1.03-.445*cross,spring)
      r[leg+'toes'].rotation.x=mix(r[leg+'toes'].rotation.x,-.626+.062*cross,spring)
    }
  }

  // The shared gait caps stride at four body heights per second. Advance
  // the next stride faster at sprint speed so this small runner keeps up.
  const rate=(a.speed||0)/(a.size*d.spec.size*d.spec.hind[1])
  d.phase=(d.phase+dt*.282*max(0,min(12,rate)-4))%1
}
