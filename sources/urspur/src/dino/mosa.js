import {TAU,PI,clamp,smooth,mix,damp,noise,col,v3} from '../math.js'
import {spline} from '../sculpt.js'

const {sin,cos,abs,max,exp,sign}=Math
const sides=[-1,1]
const sideTag=s=>s<0?'L':'R'
const mixColor=(a,b,k)=>a.clone().lerp(b,clamp(k))
const ridge=(x,w)=>exp(-x*x/(w*w))
const count=c=>c.m.p.length/3
const tint=(c,from,strength,frequency=1)=>c.extra.hide.push([from,count(c),strength,frequency])
const roundEdge=(x,p)=>sign(x)*abs(x)**p

// Irregular, countershaded bands wrap around the hull. The copper, broken
// lateral line runs above the waterline and continues onto the cheek.
function coat(c){
  const [base,dark,belly,mark,ink]=c.pal
  const blue=col(c.rare?0xd4b996:0x38818a), silver=col(c.rare?0xfff9e4:0x8db4b1)
  const gold=col(c.rare?0xffe6ac:0xf4c172), amber=col(c.rare?0xe09b74:0xbe682e)
  const light=col(c.rare?0xfffaeb:0xeee1c0),purple=col(c.rare?0x695a53:0x222e43)
  function paint(x,y,z,s,q){
    const u=abs(x),veins=noise(z*5.1+u*1.1,y*6.2),grit=noise(17.3*z+5*u,19.1*y+2.5*x)
    const n=veins*.119+grit*.074
    const stripe=z*6.92-.97*q+1.6*sin(z*1.6+u*1.23)+.53*cos(5.1*y+3.16*z)+n*2.7
    const scales=sin(27*z+2.15*u-3*y)
    const tail=smooth(-2,-4.8,z)
    const side=smooth(-.62,.08,q+.51*n)
    const wave=sin(stripe)
    const shoulder=sin(stripe*1.93+.37*y)*.24
    const depth=q+.134*wave+n
    const bar=smooth(.04,.714,wave+shoulder+.86*q)*smooth(-.28,.56,depth+.2*tail)
    const line=q-.199+.053*sin(2.85*z)+n*.75
    const spots=sin(9.68*z+1.63*cos(4.31*z+u)+.73*veins+.126*y)
    const color=mixColor(blue,base,.384+.34*veins+.252*wave)
    color.lerp(silver,.161+.091*grit)
      .lerp(dark,.77*smooth(.28,.99,q))
      .lerp(purple,bar*.78)
      .lerp(ink,smooth(.353,1.14,wave+shoulder+.3*grit)*side*.69)
      .lerp(ink,.52*ridge(line,.204))
      .lerp(amber,.69*ridge(line,.119)*smooth(-1,.35,spots))
      .lerp(gold,.9*ridge(line-.041,.067)*smooth(-.39,.741,spots+.35*wave))
      .lerp(silver,.67*ridge(line-.393-.045*wave,.075)*smooth(-.23,-.81,wave+n*.64))
      .lerp(belly,.944*smooth(-.198,-.61,depth-.08*tail))
      .lerp(light,.59*smooth(-.714,-.978,q))
    return color.multiplyScalar(.95+n*1.14+.047*scales+.037*cos(y*39.4-z*14.5+u))
  }
  return {paint,base,dark,belly,mark,ink,blue,silver,gold,amber,light,purple}
}

function trunk(c,p){
  const {m,S,torso,bodyWeights,end}=c
  const {paint,dark,base}=p
  const fluke=m.joint('mosaFluke',0,1.243,-5.066,end)
  const air=m.joint('mosaChest',0,1.42,.51,torso)
  const throat=m.joint('mosaThroat',0,1.454,2.117,c.neck)
  const n=52,steps=6
  const caudal=(x,y,z)=>z< -4.85?[end,fluke,smooth(-4.85,-5.63,z)]:bodyWeights(x,y,z)
  m.loft(S.body.map(([z,y,w,h])=>[0,y,z,w,h]),paint,caudal,n,steps,'z',(v,s,q)=>{
    const y=v.y,z=v.z
    const fine=sin(24.28*z+2.18*y+.37*sin(6.41*y))
    const ribs=sin(14.03*z+2.46*q)*ridge(z-.146,1.31)
    const neck=smooth(1.194,2.73,z)
    const fin=smooth(-2.01,-4.54,z)
    const muscle=1+.016*fine*(neck+.31)+.009*ribs+.044*ridge(q-.018-.063*sin(1.584*z),.133)
    v.x*=muscle-.041*ridge(q+.139,.083)-.15*fin*q+.017*noise(4.938*z,y*5.27)
    v.y+=.045*ridge(s,.136)*max(q,0)+.017*(1-fin)*smooth(-.26,-.97,q)*sin(21*z+5*abs(s))
  })
  // Respiratory expansion is local to the chest and throat, independent
  // of the two weights already conveying the longitudinal swimming wave.
  for(let i=0;i<count(c);i++){
    const y=m.p[i*3+1],z=m.p[i*3+2],k=i*4
    const w=z<1.6?smooth(-1,.226,z)*smooth(1.533,.846,z)*smooth(1.958,.967,y):
      smooth(1.62,2.129,z)*smooth(2.849,2.37,z)*smooth(1.718,1.036,y)
    if(!w)continue
    m.weights[k]*=1-w;m.weights[k+1]*=1-w
    m.bones[k+2]=z<1.6?air:throat;m.weights[k+2]=w
  }
  // Flat, overlapping scutes give a low irregular silhouette when surfacing.
  let previous=-6
  for(let i=steps*4;i<steps*17;i++){
    const index=n*i+n/4
    const y=m.p[index*3+1],z=m.p[index*3+2]
    const k=.58+.42*smooth(-4.34,-1.92,z)
    if(z-previous<.087*k)continue
    previous=z
    const shade=col().fromArray(m.c,index*3)
    const scute=(x,y,z,s,q,t)=>mixColor(shade,i%4?dark:base,t*.57).multiplyScalar(.73+.381*t)
    const h=(.052+.015*sin(2.4*i))*k
    m.loft([[0,y-.029*k,z,.043*k,.126*k],[0,y+.016*k,z-.018*k,.035*k,.109*k],
      [0,y+h,z-.084*k,.017*k,.054*k],[0,y+h*1.02,z-.122*k,.002,.003]],scute,caudal,8,1,'up')
  }
  // Asymmetric crescent. Near the peduncle the fin shares the exact
  // weights of the trunk; the tips flex separately during a power stroke.
  const lower=m.joint('mosaLower',0,.769,-5.756,fluke)
  const upper=m.joint('mosaUpper',0,1.71,-5.696,fluke)
  const paintFin=(x,y,z,s,q,t)=>{
    const u=abs(t-.49)*2
    const bands=sin(t*39+.65*sin(17*z)+z*4.29+.55*noise(z*6,y*6))
    const light=smooth(.35,.967,-q)*smooth(.034,.65,u)+smooth(.746,.978,u)*.69
    const shade=mixColor(base,p.blue,.26-.25*bands).lerp(dark,.25+.42*u+.23*bands)
      .lerp(p.ink,.75*smooth(-.13,.955,bands+.24*q))
      .lerp(p.silver,.69*light).lerp(p.gold,.66*smooth(.879,.996,u))
      .multiplyScalar(.86+.061*cos(104*t+6*z)+.069*noise(z*11,y*11))
    if(z> -5.799){
      const [,Y,W,H]=sample(S.body,z)
      shade.lerp(paint(x,y,z,x/W,clamp((y-Y)/H,-1,1)),smooth(-5.799,-5.112,z)*ridge(y-1.23,.42))
    }
    return shade
  }
  const weights=(x,y,z)=>{
    if(z> -5.63)return caudal(x,y,z)
    return [fluke,y<1.2?lower:upper,smooth(.293,1.086,abs(y-1.228))]
  }
  const section=[
    [.163,-6.703,.002,.004],[.218,-6.663,.024,.094],[.283,-6.535,.039,.159],
    [.425,-6.376,.057,.225],[.647,-6.139,.079,.308],[.863,-5.911,.091,.368],
    [1.01,-5.679,.114,.48],[1.191,-5.517,.127,.582],[1.403,-5.584,.124,.523],
    [1.634,-5.752,.106,.424],[1.848,-5.928,.078,.297],[2.102,-6.084,.055,.207],
    [2.302,-6.256,.039,.134],[2.411,-6.358,.023,.079],[2.449,-6.397,.002,.003]
  ]
  c.extra.fluke={section,weights}
  m.loft(section.map(([y,z,w,h])=>[0,y,z,w,h]),paintFin,weights,24,4,'up',(v,s,q,t)=>{
    v.x*=1-.372*q+.037*cos(93*t+6*v.z)
    v.z+=.021*ridge(q,.811)*sin(74*t)*abs(t-.5)
  })
}

function paddle(c,p,side,front){
  const {m,torso}=c
  const prefix=(front?'f':'b')+(side<0?'l':'r')
  const k=front?1:.798
  const X=front?.674:.589,Y=front?.982:.857,Z=front?1.19:-1.42
  const pt=(x,y,z,w,h)=>[side*(X+x*k),Y+y*k,Z+z*k,w*k,h*k]
  const shoulder=m.joint(prefix+'hip',...pt(0,0,0,0,0).slice(0,3),torso)
  const wrist=m.joint(prefix+'knee',...pt(.635,-.234,-.351,0,0).slice(0,3),shoulder)
  const blade=m.joint(prefix+'ankle',...pt(1.054,-.346,-.638,0,0).slice(0,3),wrist)
  const path=[
    pt(-.175,.032,.075,.104,.09),pt(.026,-.008,0,.382,.262),
    pt(.294,-.067,-.162,.333,.207),pt(.484,-.152,-.248,.327,.137),
    pt(.717,-.256,-.385,.399,.108),pt(.956,-.32,-.528,.471,.093),
    pt(1.184,-.365,-.78,.421,.079),pt(1.353,-.377,-1.016,.356,.067),
    pt(1.472,-.354,-1.246,.244,.056),pt(1.526,-.312,-1.38,.123,.039),
    pt(1.545,-.289,-1.488,.002,.003)
  ]
  const color=(x,y,z,s,q,t)=>{
    const rim=s*side,bands=sin(24.023*t+3.462*rim+noise(4.719*x,8.48*z))
    const lines=.079*cos((rim+.331*t)*PI*5)*smooth(.3,.72,t)
    const spot=smooth(.28,.947,-bands)*smooth(.23,.71,t)*smooth(.73,.41,t)*.68
    return mixColor(p.base,p.blue,.19+.316*bands)
      .lerp(p.dark,smooth(.262,.77,t)*.78+.176*bands)
      .lerp(p.ink,smooth(.265,.77,-bands)*.575)
      .lerp(p.silver,.63*smooth(.637,.973,rim)+spot)
      .lerp(p.belly,smooth(.021,-.782,q)*smooth(1,.571,t))
      .lerp(p.gold,.81*smooth(.846,.986,t))
      .multiplyScalar(.947+lines+.061*noise(x*17,z*23))
  }
  const bind=(x,y,z,s,q,t)=>t<.265?[torso,shoulder,smooth(-.049,.238,t)]:
    t<.596?[shoulder,wrist,smooth(.258,.578,t)]:[wrist,blade,smooth(.594,.876,t)]
  c.extra.paddles??={}
  c.extra.paddles[prefix]={rows:path,weights:t=>bind(0,0,0,0,0,t)}
  m.loft(path,color,bind,24,3,[v3(0,0,-side),v3(0,1,0)],(v,s,q,t)=>{
    const chord=s*side
    v.y-=.036*k*chord*smooth(.306,.621,t)
    v.y+=.009*k*q*cos((chord+.331*t)*PI*5)*smooth(.26,.671,t)
    v.z+=.02*k*sin(48*t)*smooth(.654,.937,chord)
  })
}

// [centreline distance, lip plane, half width, depth]. Using the lip plane
// as a reference keeps the tooth beds, palate, gum line and upper snout on
// the same curve despite the undulating edges of the closed mouth.
const maxilla=[
  [2.023,1.31,.17,.265],[2.242,1.209,.481,.711],[2.495,1.196,.587,.842],
  [2.719,1.219,.622,.851],[2.925,1.263,.568,.765],[3.102,1.299,.512,.669],
  [3.369,1.344,.451,.542],[3.654,1.362,.397,.502],[3.91,1.353,.349,.447],
  [4.127,1.367,.309,.397],[4.34,1.416,.274,.32],[4.539,1.451,.244,.269],
  [4.691,1.443,.207,.228],[4.794,1.437,.151,.195],[4.848,1.45,.077,.139],
  [4.868,1.497,.004,.005]
]
const mandible=[
  [2.259,1.292,.128,.177],[2.421,1.362,.409,.409],[2.592,1.384,.551,.547],
  [2.765,1.324,.596,.526],[2.944,1.276,.554,.471],[3.112,1.285,.479,.432],
  [3.372,1.313,.417,.409],[3.654,1.341,.378,.368],[3.884,1.334,.333,.33],
  [4.128,1.348,.297,.294],[4.346,1.384,.257,.264],[4.51,1.406,.217,.254],
  [4.662,1.4,.163,.236],[4.745,1.382,.096,.18],[4.784,1.327,.003,.008]
]
function sample(P,z){
  const i=clamp(P.findLastIndex(a=>a[0]<z),0,P.length-2)
  return spline(P,i+(z-P[i][0])/(P[i+1][0]-P[i][0]))
}

// Shallow folds are deformed directly into the cheek instead of attaching
// floating ornaments over the hinge.
function cheekFold(x,y,z){
  const mask=ridge(z-2.724,.311)*ridge(y-1.511,.197)
  return mask*sin(36*y+5*z+1.328*sin(6.639*z+6.46*y)+2.694*abs(x))
}

function snout(c,p,above){
  const {m,head,jaw}=c
  const path=above?maxilla:mandible,sign=above?1:-1,bone=above?head:jaw
  const paint=(x,y,z,s,q)=>{
    const vein=noise(12.2*z,y*14.19+abs(x)*4.6)
    const n=.101*vein+.083*noise(22*z+6.07*x,19*y)
    const flecks=cos(z*24+3.546*y+2.754*sin(z*9.433+q)+5*n)
    const cheek=smooth(3.621,2.786,z)
    const scales=sin(21*z+2.347*q)+.761*cos(y*39+5*abs(x))
    const color=mixColor(p.base,p.blue,.456+.34*vein)
    if(above){
      const orbit=q+.179-.487*(z-2.67)+n*.73
      const tear=ridge(orbit,.413)*cheek
      const streak=smooth(.98,-.61,cos(14.842*z+2.549*q))*.33+.66
      color.lerp(p.dark,smooth(.232,.886,q)*.809+.092*flecks)
        .lerp(p.ink,.921*tear)
        .lerp(p.dark,.536*ridge(q-.214+.15*sin(z*2.7)+n,.248))
        .lerp(p.ink,.387*smooth(.25,.883,flecks)*ridge(q-.14+n,.481))
        .lerp(p.ink,.465*cheek*smooth(.28,.976,sin(z*11.8+.46*y+2.948*n)+q*.327))
        .lerp(p.amber,.842*ridge(orbit-.493,.146)*cheek)
        .lerp(p.gold,.792*ridge(orbit-.59,.117)*cheek*streak)
        .lerp(p.silver,.398*smooth(-.119,-.462,q+n*1.72))
        .lerp(p.belly,.861*smooth(-.38,-.88,q+n))
        .lerp(p.ink,smooth(-.898,-.996,q)*.838)
    }else{
      const stain=smooth(1.064,1.31,y-.08*flecks+.68*n)
      color.lerp(p.belly,smooth(.62,-.329,q+n))
        .lerp(p.light,.695*smooth(-.131,-.886,q+n*.72))
        .lerp(p.dark,.536*stain)
        .lerp(p.ink,.844*smooth(.786,.973,q))
    }
    if(above&&z<2.886){
      const [,Y,W,H]=sample(c.S.body,z)
      color.lerp(p.paint(x,y,z,x/W,(y-Y)/H),smooth(2.886,2.218,z))
    }
    if(above){
      const fold=cheekFold(x,y,z)
      color.lerp(p.dark,.64*max(0,-fold)).lerp(p.silver,.26*max(0,fold))
    }
    return color.multiplyScalar(.962+n*1.4+.064*scales)
  }
  const rings=path.map(([z,y,w,h])=>[0,y+sign*h*.5,z,w,h*.5])
  const skin=above?(x,y,z)=>c.bodyWeights(x,y,z):bone
  m.loft(rings,paint,skin,40,5,'z',(v,s,q,t)=>{
    const [x,y,z,w,h]=spline(rings,t*(rings.length-1))
    v.x=x+w*roundEdge(s,.762)*(1-.127*smooth(.25,.967,sign*q))
    v.y=y+h*roundEdge(q,sign*q>0?.879:.562)
    const grain=sin(28.7*z+4.41*q)+.391*cos(8.42*z+5*q)
    v.x*=1+.017*grain+.013*noise(14.62*z,11.23*v.y)
    if(above){
      const groove=ridge(z-3.022,.178)*ridge(q-.251,.556)
      const brow=ridge(q-.694,.19)*ridge(z-3.069,.359)
      v.x*=1-.081*groove+.126*brow+.016*ridge(z-2.624,.231)
      v.y+=.049*ridge(s,.205)*max(0,q)*smooth(4.779,3.994,z)
      v.y+=.038*max(0,q)*ridge(abs(s)-.353,.179)*ridge(z-3.835,.485)
      // Blend the occiput into the same longitudinal sections as the
      // nape, but leave the underside free to open over the jaw hinge.
      if(z<2.859){
        const [,Y,W,H]=sample(c.S.body,z)
        const amount=smooth(2.837,2.168,z)
        const back=smooth(2.352,2.017,z)
        v.x=mix(v.x,s*W*(1.021-.072*back),amount)
        v.y=mix(v.y,Y+q*H*(1.02-.081*back)*(.61+.39*smooth(-.59,0,q)),amount)
      }
      v.x*=1+.026*cheekFold(v.x,v.y,z)
    }else{
      v.y-=.036*ridge(s,.179)*max(-q,0)
      v.x*=1+.061*ridge(z-2.619,.237)+.013*grain
    }
  })
  // Both jaw interiors and the ridges of the palate remain visible
  // underneath a widely opened head, including in the rotating viewer.
  const start=count(c)
  const inside=[]
  for(let i=0;i<17;i++){
    const t=i/16,z=mix(2.694,above?4.774:4.689,t),[,y,w]=sample(path,z)
    const edge=smooth(-.026,.111,t)*smooth(1.01,.896,t)
    inside.push([0,y+.016*sign,z,.891*w*edge,.059*edge])
  }
  const palate=col(0x75333d),throat=col(0x311728),lip=col(0x9b5b54)
  m.loft(inside,(x,y,z,s,q,t)=>mixColor(throat,palate,.33+.17*sin(43*z+8*abs(s))+.51*t)
    .lerp(lip,.518*smooth(.71,.965,abs(s))),bone,28,2,'z',
    (v,s,q)=>{v.y+=.009*sign*cos(v.z*39-7.63*abs(s))})
  for(const a of sides){
    const gum=[]
    for(let i=0;i<=18;i++){
      const t=i/18,z=mix(2.793,above?4.811:4.742,t)
      const [,y,w]=sample(path,z)
      const fade=smooth(-.005,.111,t)*smooth(1.015,.817,t)
      gum.push([a*w*(above?.741:.656),y+.078*sign,z,fade*.064,fade*.083])
    }
    m.loft(gum,(x,y,z,s,q,t)=>mixColor(palate,lip,.53+.236*sin(52.22*z+q*3)+.255*abs(s)),bone,10,2,'z')
  }
  tint(c,start,.166,1.642)
  const first=count(c)
  // Closely spaced, swept cones, with smaller, inward-facing palate teeth.
  const ivory=col(0xffefd7),enamel=col(0xc7a185),base=col(0x785145)
  const cone=(x,y,z,r,h,a,inner)=>{
    const point=(t,k)=>[x+a*r*(.316*t-.814*t*t+(inner?-.319*t:0)),y+sign*(.026-h*t),
      z+h*(.032-.266*t*t+.153*t-.091*t**3),r*k,r*k*.868]
    const paint=(x,y,z,s,q,t)=>mixColor(base,enamel,smooth(-.034,.23,t))
      .lerp(ivory,smooth(.055,.524,t)).multiplyScalar(.986+.12*q+.119*sin(14*s+.86*t))
    m.loft([point(-.125,.76),point(.054,1),point(.33,.884),point(.625,.609),point(.91,.228),point(1,.025)],
      paint,bone,inner?6:9,1,above?'down':'up')
  }
  for(const a of sides){
    const n=above?15:14
    for(let i=0;i<n;i++){
      const t=(i+(above?0:.481))/14,z=2.997+t*1.742
      const [,y,w]=sample(path,z)
      const k=.704+.311*sin(PI*t)+.125*sin(13.13*t)+.088*cos(17.129*t)
      const h=(.154+.098*sin(PI*t)**.66+.028*sin(4.546*i)+.044*ridge(t-.921,.079)+.034*sin(i*1.008+.3))*(above?1:.761)
      cone(a*w*(above?.811:.577),y,z,.059*k,h,a,false)
    }
    if(above)for(let i=0;i<8;i++){
      const z=3.032+.127*i,[,y,w]=sample(path,z)
      cone(a*w*.359,y-.018,z,.044,.126+.041*sin(2.93*i/8),a,true)
    }
  }
  tint(c,first,.063,2.814)
  // Finer lip scales, ivory margins and a stippled row of sensory pits.
  for(const a of sides){
    const scale=above?p.silver:p.base
    for(let i=0;i<17;i++){
      const t=i/16,z=3.083+1.619*t,[,y,w,h]=sample(path,z)
      const r=.018+.004*cos(19.643*t),u=a*w*(above?.924:.902)
      const yy=y+sign*h*(.219+.018*cos(7*t))
      m.oval(u,yy,z,r*.678,r*1.11,.037,mixColor(p.dark,scale,.316+.132*sin(i*2.7)),bone,7,4,.008)
      if(i%2===0)m.oval(u+a*.009,yy+.001,z,.008,.008,.012,p.ink,bone,6,4)
    }
  }
}

function mouth(c){
  const {m,head,jaw}=c
  const floor=count(c)
  const dark=col(0x271322),muscle=col(0x782d3a),rose=col(0xcb7264)
  const tongue=m.joint('tongue',0,1.231,3.073,jaw)
  const pink=(x,y,z,s,q,t)=>mixColor(muscle,rose,.342+.148*cos(z*29.31+2.14*s)+.224*t+.151*q)
    .lerp(dark,.37*ridge(x,.018)).multiplyScalar(.816+.146*noise(21*x,z*14.55))
  m.loft([[0,1.237,2.617,.13,.106],[0,1.274,2.873,.307,.183],[0,1.291,3.238,.247,.111],
      [0,1.321,3.673,.188,.107],[0,1.349,4.031,.137,.096],[0,1.391,4.349,.078,.073],
      [0,1.419,4.402,.006,.003]],pink,tongue,22,4,'z',(v,s,q)=>{v.y-=.031*ridge(v.x,.026)*max(q,0)})
  // A fan of weighted folds between the maxilla and mandible closes the
  // back of the mouth as the jaw drops. The broad interior is concave.
  for(let i=0;i<=13;i++){
    const k=i/13
    const base=m.p.length/3
    for(let j=0;j<33;j++){
      const s=j/16-1,z=2.677+.493*abs(s)**3+.048*sin(PI*k)+.042*cos(18*s)
      const x=.359*s*(1-.09*sin(k*PI))
      const y=mix(1.476,1.125,k)
      const color=mixColor(dark,muscle,s*s*.59+.08*cos(13*s))
        .lerp(rose,.578*smooth(.883,.99,abs(s))+.161*abs(cos(21*s+4*k)))
      m.point(x,y,z,color,[head,jaw,k])
      if(i>0&&j>0){
        const d=base+j
        m.indices.push(d,d-34,d-1,d,d-33,d-34,d,d-1,d-34,d,d-34,d-33)
      }
    }
  }
  for(const a of sides){
    const edges=[]
    for(let j=0;j<=8;j++){
      const k=j/8
      edges.push([a*(.371-.053*sin(PI*k)),1.45-.306*k,3.178+.077*sin(PI*k),.029,.026])
    }
    m.loft(edges,pink,(x,y,z,s,q,k)=>[head,jaw,k],8,1,'down')
  }
  tint(c,floor,.214,1.132)
}

export function sculpt(c){
  const skin=coat(c)
  c.extra.jaws={upper:maxilla,lower:mandible}
  c.extra.hide=[]
  trunk(c,skin)
  for(const s of sides)for(const fore of [true,false])paddle(c,skin,s,fore)
  for(const top of [true,false])snout(c,skin,top)
  mouth(c)
  for(const s of sides)face(c,skin,s)
  const strength=c.extra.skinStrength=new Float32Array(count(c)).fill(.735)
  const frequency=c.extra.skinFrequency=new Float32Array(count(c)).fill(1.397)
  for(const [a,b,s,f] of c.extra.hide){
    strength.fill(s,a,b);frequency.fill(f,a,b)
  }
  delete c.extra.hide
}

function face(c,p,s){
  const {m,head}=c
  const side=sideTag(s), x=.489,y=1.722,z=3.018
  const eye=m.joint('eye'+side,s*x,y,z,head)
  const lid=m.joint('lid'+side,s*.539,y+.085,z,head)
  const naris=m.joint('naris'+side,s*.247,1.797,3.713,head)
  // Eye discs are inclined towards the snout instead of pointing outwards.
  const forward=v3(.945*s,.084,.316).normalize()
  const lateral=v3(-.316,0,.945*s).normalize()
  const down=v3().crossVectors(forward,lateral)
  const at=(d,w,h)=>[s*x+forward.x*d,y+forward.y*d,z+forward.z*d,w,h]
  const black=col(0x080f14),russet=col(0x8e4822),hot=col(0xffbe38)
  const fire=col(0xffea91)
  const socket=(x,y,z,s,q,t)=>mixColor(p.dark,black,.19+.311*q+.331*t+.193*sin(36*q+23*s))
  m.loft([at(-.079,.024,.021),at(-.019,.201,.141),at(.026,.182,.123),at(.06,.156,.105),
    at(.067,.107,.079),at(.027,.011,.009)],socket,head,22,2,[lateral,down])
  const irisStart=count(c)
  m.loft([at(.023,.011,.011),at(.042,.137,.116),at(.076,.122,.091),at(.098,.088,.079),
    at(.111,.077,.074),at(.121,.064,.067),at(.128,.039,.049),at(.133,.032,.043),
    at(.136,.022,.025),at(.137,.001,.001)],(x,y,z,u,q,t)=>{
      const angle=Math.atan2(q,u)
      const glint=cos(17*angle)*.39+.254*sin(29*angle+cos(4*angle))+.423*q
      return mixColor(black,russet,smooth(.202,.434,t))
        .lerp(hot,smooth(.324,.505,t)).lerp(fire,clamp(smooth(.43,.608,t)*(.34+glint)))
        .lerp(black,smooth(.604,.725,t)).multiplyScalar(.853+.759*glint)
    },eye,53,2,[lateral,down])
  m.oval(s*.603,1.767,3.086,.008,.015,.013,0xfffbdf,eye,8,5)
  m.oval(s*.618,1.72,3.045,.007,.006,.009,0xacc7c7,eye,7,5)
  tint(c,irisStart,.027,1.413)
  const hood=(x,y,z,a,b,t)=>mixColor(p.dark,p.base,.58+.21*cos(31*t)+.21*noise(y*14,z*11))
    .lerp(p.ink,smooth(.22,-.891,b)*.78)
  m.loft([[s*.544,1.747,2.78,.008,.016],[s*.589,1.804,2.929,.047,.046],
    [s*.586,1.796,3.017,.051,.041],[s*.544,1.744,3.119,.047,.032],
    [s*.421,1.734,3.221,.009,.009]],hood,lid,11,3,'z')
  m.loft([[s*.54,1.642,2.717,.013,.012],[s*.551,1.631,2.918,.045,.042],
    [s*.54,1.643,3.047,.046,.039],[s*.458,1.665,3.162,.031,.027],[s*.397,1.697,3.301,.008,.006]],
    (x,y,z,a,b,t)=>mixColor(p.ink,p.silver,smooth(.146,-.94,b)*.324+.12*noise(17*z,21*y)),
    head,10,3,'z')
  // Rugose supratemporal crest over the eye and the fan of cheek folds.
  const brow=(x,y,z,a,b,t)=>mixColor(p.dark,p.base,.42+.333*b)
    .lerp(p.mark,ridge(t-.521,.219)*smooth(.172,.911,b)*.581)
    .multiplyScalar(.98+.197*noise(y*12,z*21)+.137*sin(55*t+2*a))
  m.loft([[s*.321,1.885,2.212,.013,.012],[s*.414,1.897,2.53,.1,.11],
    [s*.467,1.874,2.787,.118,.112],[s*.491,1.863,2.963,.094,.084],
    [s*.428,1.838,3.122,.079,.072],[s*.342,1.753,3.241,.048,.054],
    [s*.248,1.71,3.448,.013,.012]],brow,c.bodyWeights,16,6,'z',
    (v,a,b,t)=>{v.x+=a*.009*cos(34.15*t+3.516*b);v.y+=b*.012*cos(43.19*t+2.434*a)})
  const noseStart=count(c)
  const nostril=(x,y,z,a,b,t)=>mixColor(p.base,p.silver,.291+.12*sin(11*t)+.173*b)
    .lerp(p.dark,smooth(.99,.31,b)*.499)
  m.oval(s*.232,1.768,3.727,.083,.05,.157,nostril,head,15,10,-.041)
  m.oval(s*.249,1.794,3.713,.053,.027,.134,p.ink,naris,13,8,-.037)
  m.oval(s*.255,1.811,3.713,.032,.016,.097,black,naris,11,6,-.029)
  tint(c,noseStart,.316,1.722)
}

// The stern drives the travelling wave. The skull counter-rotates to keep
// the line of sight steady, while the forepaddles act as brakes and rudders.
export function animate(d,a,time,dt,preview=false){
  const r=d.rig,turn=a.lean||0,run=smooth(.41,d.spec.speed,a.speed),cycle=TAU*d.phase
  const p=time+a.id*2.813,down=d.down,awake=1-down
  const reset=preview&&time===0
  const ease=(key,x,k)=>d[key]=reset?x:damp(d[key]??x,x,k,dt)
  const chase=ease('pursuit',a.state==='charge'?1:0,6.12)*awake
  const focus=ease('tracking',a.state==='charge'||a.state==='stalk'?1:0,4.27)*awake
  const alarm=ease('display',a.call||0,11.74)*awake
  const stroke=ease('strike',a.strike||0,18.632)*awake
  const dive=ease('dive',a.state==='graze'?1:0,5.337)*awake
  const swimming=clamp(.65*d.walk+.76*run),speed=swimming*awake
  const fallen=a.state==='fallen',f=fallen?down:0
  const exhale=sin(1.678*p+.217*sin(1.13*p))
  const scan=sin(.921*p+.69*sin(.42*p))*(1-focus)
  const sign=(a.id%2===1?1:-1)
  const pause=sin(p*.773+.37*cos(p*.647))
  // Follow a shoal, dip, close the jaw quickly and swallow. The bulge in
  // the throat follows the snap, rather than appearing as the jaw opens.
  const t=(preview?a.age:abs(p))%8
  const dip=smooth(.27,1.52,t)*smooth(2.782,1.85,t)*dive
  const snap=smooth(.781,1.395,t)*smooth(1.721,1.541,t)*dive
  const gulp=(ridge(t-2.512,.243)+.53*ridge(t-2.99,.172))*dive
  const breath=(.77*exhale+.23*sin(1.346*p))*awake
  const hold=ease('seized',a.state==='recover'?1:0,9.3)*awake
  if(stroke<.12||reset)d.locked=false
  if(stroke>.914||a.state==='recover')d.locked=true
  const bite=d.locked?0:1-smooth(.587,.925,stroke)
  const spread=ease('spread',max(alarm,bite*(.49*chase+.51*smooth(.054,.528,stroke))),35)
  const forward=smooth(.317,.981,stroke)
  const heave=spread*.342+.102*stroke
  const slide=run+.6*focus*(1-run)
  const yaw=.018*scan*awake+.018*speed*sin(cycle+1.41)
  const flinch=fallen?sin(a.age*13.8)*exp(-a.age*2.47):0
  const side=a.fall?Math.sign(a.fall.dx*cos(a.yaw)-a.fall.dz*sin(a.yaw))||1:sign
  r.torso.position.y=d.spec.hind[1]+.017*breath+.214*heave-.072*dip-.052*speed+.088*flinch
  r.torso.rotation.set(.008*breath-.012*spread+.014*dip,yaw+.099*turn*awake,
    (.043*speed*sin(cycle)+.027*pause+.16*turn)*awake+.051*flinch)
  r.mosaChest.scale.set(1+.058*breath+.062*spread,1+.034*breath+.071*spread,1)
  r.mosaThroat.scale.set(1+.095*spread+.119*gulp+.057*breath,1+.158*spread+.29*gulp+.026*breath,1)
  r.neck.rotation.set(.014*breath+.037*slide*awake-.469*heave+.094*dip-.097*gulp-.054*forward+.025*hold,
    .058*scan*awake+.091*turn*awake+.146*sign*dip-.076*stroke*sign+.097*f*side,
    .035*pause*awake-.061*sign*alarm+.119*sign*stroke)
  r.head.rotation.set(-.513*heave+.012*slide*awake+.053*dip+.028*gulp+.116*forward+.011*breath+.057*down,
    -yaw+.083*scan*awake+.104*sign*dip-.123*stroke*sign+.051*sign*hold,
    -.033*breath-.126*sign*alarm+.148*sign*dip+.087*sign*hold)
  const idleGape=(.031+.011*breath+.036*run+.039*focus+.054*hold)*bite
  const gape=.733*spread+.244*snap+.026*gulp
  r.jaw.rotation.set(.113*down+awake*max(idleGape,gape+.004),0,0)
  r.tongue.rotation.x=-(.033+.019*sin(11*p))*spread-.059*gulp
  const blink=max(ridge((p%6.13)-2.94,.101),ridge((p%8.357)-1.979,.083))
  const shut=clamp(blink+down+.46*forward+.37*snap)
  for(const s of sides){
    const tag=sideTag(s),eye=r['eye'+tag],lid=r['lid'+tag],nose=r['naris'+tag]
    eye.scale.y=1-.98*shut
    eye.rotation.y=.138*scan*awake-.186*s*focus
    eye.position.x=s*(.489-.039*shut)
    lid.position.y=.085-.079*shut
    lid.position.x=s*(.05+.009*shut)
    lid.scale.y=1+1.21*shut
    nose.scale.set(1+.119*breath,1+.198*breath+.142*alarm-.538*dip,1+.057*breath)
    // The inside paddle folds before the outside one on a bank or a roll.
    for(const front of [true,false]){
      const prefix=(front?'f':'b')+(s<0?'l':'r')
      const phase=cycle+(front?.34:-1.098)+s*.241
      const paddle=sin(phase)*(1-run)*(.074+.118*swimming)*awake
      const braking=spread*.11+.097*stroke
      const flex=sin(phase-.73)*(.04+.09*swimming)*(1-run)*awake
      const fold=fallen?smooth(.012,s===side?.766:1.021,a.age):.31*down
      const lift=.108*turn*awake+.153*spread*s+.074*f*s
      r[prefix+'hip'].rotation.set(.045*breath-braking+flex,
        s*(.265*speed-.146*spread+paddle+.99*fold)+.091*turn*awake,
        s*(.052*breath+.027*speed+paddle*.543+.246*fold)+lift)
      r[prefix+'knee'].rotation.set(.038*breath+.08*speed+.04*dip,
        s*(.121*speed+.062*fold+flex),s*(flex+.106*fold))
      r[prefix+'ankle'].rotation.set(.07*flex-.08*speed,s*flex*.637,s*(.092*speed+.028*breath))
    }
  }
  const theta=cycle+sin(.517*p)*.144
  const wag=(phase,strength,rest)=>awake*(strength*swimming*sin(theta-phase)+
    rest*(1-.767*swimming)*sin(.837*p-phase+.421*pause))
  r.tail.rotation.set(.008*breath+.009*run,wag(.26,.19,.064)-.117*turn*awake+.061*side*f,.024*breath)
  r.tip.rotation.set(.014*speed+.018*spread,wag(1.218,.278,.102)-.16*turn*awake+.064*side*f+.092*flinch,.019*breath)
  r.end.rotation.set(.023*speed+.027*spread,wag(2.066,.389,.136)-.095*turn*awake+.093*side*f+.107*flinch,.044*pause*awake)
  r.mosaFluke.rotation.set(.016*speed,wag(3.128,.387,.154)+.101*flinch,.064*speed*cos(theta-2.91))
  r.mosaUpper.rotation.y=wag(3.831,.149,.061)
  r.mosaLower.rotation.y=wag(4.056,.213,.069)
}
