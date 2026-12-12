// Stegosaurus. The row of plates changes from little neck shields to broad
// rhomboids above the pelvis, then swept blades near the end of the tail.
import {PI,TAU,clamp,smooth,mix,noise,col,rand,damp} from '../math.js'
import {spline} from '../sculpt.js'

const {abs,sin,cos,sqrt,pow,exp,max,min}=Math
const sides=[-1,1]
const lerp=(a,b,t)=>a.clone().lerp(b,clamp(t))
const bulge=(u,center,width)=>{const k=(u-center)/width;return exp(-k*k)}

export function configure(S){
  S.palette=[0x697659,0x293d35,0xcab98b,0xc4512f,0x181e1c]
  // Width used by the final side-rest pose, including the haunches.
  S.radius=1.47
  S.tail=-1.52
  S.neck=1.48
  S.head=[2.825,1.237]
  S.jaw=[3.005,1.107]
  S.body=[
    [-5.655,1.566,.004,.004],[-5.58,1.562,.054,.051],[-5.33,1.532,.136,.141],
    [-4.996,1.531,.155,.172],[-4.53,1.578,.206,.193],[-4.02,1.666,.254,.245],
    [-3.23,1.83,.346,.37],[-2.63,1.985,.46,.501],[-2.058,2.139,.648,.716],
    [-1.52,2.187,.782,.918],[-.916,2.144,.979,1.11],[-.373,1.955,1.041,1.184],
    [.226,1.823,.999,1.11],[.87,1.722,.856,.944],[1.274,1.661,.71,.768],
    [1.71,1.548,.493,.553],[2.075,1.48,.382,.403],[2.469,1.359,.316,.329],
    [2.786,1.259,.234,.26],[2.995,1.241,.178,.187],[3.1,1.216,.034,.052]
  ]
  // Denser guide rings are reserved for folds beneath the throat.
  const dense=S.body.slice(0,14)
  for(let i=14;i<19;i++)dense.push(S.body[i],spline(S.body,i+.333),spline(S.body,i+.667))
  S.body=[...dense,S.body[19],S.body[20]]
  S.hind=[-1.159,2.256,.65,.532,.136]
  S.front=[1.298,1.54,.48,.355,.107]
}

// One body surface for the neck, loin, haunches and the four-link tail.
// The same longitudinal sections are used to seat scales and plate roots.
function section(rings,z){
  let a=0,b=rings.length-1
  for(let n=0;n<13;n++){
    const t=(a+b)*.5
    if(spline(rings,t)[0]<z)a=t
    else b=t
  }
  return spline(rings,(a+b)*.5)
}
function skinColor(c,x,y,z,s,q){
  const [base,dark,belly,mark,ink]=c.pal
  const side=abs(x),bend=noise(z*4.3+side,y*4.96+.839)
  const bark=noise(y*13.4+side,z*12.7+y*2)
  const grain=noise(z*28.3,y*25)
  const spot=sin(z*8.15+1.23*sin(3.84*y)+2.53*side+.741*bend)
  const scarp=.175*sin(z*2.7+.3)+.089*bend
  const lateral=spot*.254+.56+scarp
  const mask=q+.12*bend+.094*bark
  const c0=lerp(base,dark,.15+.782*smooth(-.24,.71,mask))
  c0.lerp(ink,.55*smooth(lateral-.33,lateral,mask)*smooth(.08,.82,spot+.3*bark))
  c0.lerp(mark,.34*bulge(mask,lateral+.05,.185)*smooth(.34,-.67,spot-.33*bend))
  c0.lerp(belly,.48*bulge(mask,.15+scarp,.06)*smooth(.25,.55,bark*.59+spot))
  c0.lerp(belly,.91*smooth(-.188,-.851,mask-.202*scarp))
  const folds=sin(z*32+4.8*side+5.73*y)
  const ao=.76+.24*smooth(-.66,.08,q)
  return c0.multiplyScalar(ao*(.924+.088*folds+.164*bend+.142*bark+.1*grain))
}
function anatomy(c){
  const {m,S,torso,end,bodyWeights}=c
  const rib=m.joint('stegoRibs',0,1.94,.035,torso)
  const whip=m.joint('stegoWhip',0,1.603,-4.375,end)
  // Blend the mobile rib cage smoothly into the fixed shoulder blades.
  const blend=(x,y,z)=>{
    if(z< -4.148)return [end,whip,smooth(-4.148,-4.636,z)]
    if(z>-.911&&z<.86)return [torso,rib,smooth(.9,.38,abs(z))*smooth(2.81,1.624,y)]
    return bodyWeights(x,y,z)
  }
  const hide=(x,y,z,s,q)=>skinColor(c,x,y,z,s,q)
  function foldHide(p,s,q){
    const {x,y,z}=p
    const fold=sin(z*31+2.64*sin(y*3)+q*2.9)
    const ribs=bulge(z,-.18,.856)*sin(20*z+1.66*y)
    const shoulder=bulge(z,1.37,.344)*bulge(y,1.781,.49)
    const flank=bulge(z,-1.052,.524)*bulge(y,2.242,.527)
    const nape=smooth(1.42,2.34,z)
    p.x*=1+.017*fold+.014*ribs+.077*shoulder+.126*flank+.044*fold*nape
    p.x*=1-.106*smooth(.28,.92,q)
    p.y+=smooth(-.2,-.92,q)*(.011*fold+.011*ribs)*smooth(-4.4,-2.36,z)
    p.y-=nape*max(-q,0)*(.071+.021*fold)
  }
  m.loft(S.body.map(([z,y,w,h])=>[0,y,z,w,h]),hide,blend,46,4,'z',foldHide)
  armour(c,blend,foldHide)
  // Preserve the IK coordinates, widen the loaded heel and blend the upper
  // edge of the leg back into the hide. Vary folds over tendons and joints.
  const start=m.p.length/3
  c.legs(hide)
  for(let i=start;i<m.p.length/3;i++){
    const j=i*3,b=i*4,[x,y,z]=[m.p[j],m.p[j+1],m.p[j+2]]
    const [hz,hy,hw,r]=z>0?S.front:S.hind
    const side=x>0?1:-1
    const t=y/hy
    const crease=sin(y*35+z*2.63+abs(x)*4.65)*smooth(1,.51,t)
    const breadth=.1*smooth(.73,.312,t)+.025*crease
    m.p[j]+=(x-side*hw)*breadth
    m.p[j+2]+=(z-hz)*(.51*breadth)
    const top=smooth(.793,1.126,t)
    if(top){
      m.bones[b+1]=torso
      m.weights[b]=1-top
      m.weights[b+1]=top
      m.p[j]-=side*r*.185*top
    }
    const front=hz+.028*hy
    if(t<.25&&z>front+1.092*r){
      // Round off the end of the generic toes beneath the hoof caps.
      m.p[j+2]=front+1.092*r+.125*(z-front-1.092*r)
      m.p[j+1]=max(.037,y)
    }
    const a=lerp(c.pal[0],c.pal[1],smooth(.689,1.18,t))
    const bled=.44*smooth(.5,.947,t)
    const skin=[a.r,a.g,a.b]
    const lit=.917+.099*crease+.107*noise(y*14.64,z*15.668)
    for(let k=0;k<3;k++)m.c[j+k]=mix(m.c[j+k],skin[k],bled)*lit
  }
  // Carry a little shoulder movement into the contiguous body skin,
  // retaining the torso/neck blend as the leg moves around the hip.
  for(let i=0;i<start;i++){
    const x=m.p[3*i],y=m.p[3*i+1],z=m.p[3*i+2]
    if(y>2.65||abs(x)<.411)continue
    const front=z>0,[hz,hy,hw,r]=front?S.front:S.hind
    const amount=.263*bulge(z,hz,r*1.28)*bulge(y,hy,r*.991)*smooth(hw*.81,hw*1.08,abs(x))
    if(amount<.008)continue
    const j=i*4
    m.weights[j]*=1-amount
    m.weights[j+1]*=1-amount
    m.weights[j+2]=amount
    m.bones[j+2]=m.byName[(front?'f':'b')+(x>0?'r':'l')+'hip']
  }
  for(const a of sides){
    for(const front of [true,false]){
      const label=(front?'f':'b')+(a>0?'r':'l')
      const [z,y,w,r]=front?S.front:S.hind
      const x=w*1.14*a
      const foot=m.byName[label+'toes']
      const footZ=z+y*.028
      const soleColor=lerp(c.pal[1],c.pal[0],.415)
      m.loft([[x,.682*r,footZ,.234*r,.273*r],
        [x,.409*r,footZ+.112*r,.572*r,.791*r],
        [x,.241*r,footZ+.167*r,.654*r,.824*r],
        [x,.082*r,footZ+.167*r,.578*r,.743*r],
        [x,.006*r,footZ+.187*r,.473*r,.671*r],
        [x,.001,footZ+.18*r,.01,.01]],
        (x,y,z,s,q,t)=>soleColor.clone().multiplyScalar(.934-.38*t+.111*noise(y*14,z*23)),foot,14,2,'down')
      const hoof=(x,y,z,s,q,t)=>lerp(c.pal[4],c.pal[2],.11+.32*t+.03*sin(x*91+z*14)).multiplyScalar(.866+.13*q)
      for(let i=-1;i<=1;i++){
        const toe=x+i*.46*r
        // Blunt hoof caps protrude only at the toe, with a pale wear face.
        m.loft([[toe,r*.266,footZ+.854*r,.111*r,.102*r],
          [toe,r*.231,footZ+1.042*r,.211*r,.187*r],
          [toe+i*.055*r,r*.18,footZ+1.193*r,.212*r,.15*r],
          [toe+i*.088*r,r*.117,footZ+1.321*r,.143*r,.084*r],
          [toe+i*.096*r,r*.096,footZ+1.346*r,.002,.001]],hoof,foot,9,2,'z')
      }
      if(front){
        m.oval(x+a*r*.608,r*.218,footZ+.336*r,.19*r,.185*r,.426*r,hoof,foot,8,5,-.029)
      }
    }
  }
  return blend
}

// Values are centre on the spine, height and half breadth. The paired
// offsets are deliberately unequal so the silhouettes interleave.
const plates=[
 [2.63,.133,.097],[2.43,.181,.115],[2.196,.248,.149],[1.924,.306,.174],
 [1.618,.373,.196],[1.29,.49,.229],[.941,.638,.298],[.559,.849,.358],
 [.146,1.053,.409],[-.319,1.166,.484],[-.833,1.26,.526],[-1.331,1.161,.49],
 [-1.792,.944,.446],[-2.232,.766,.386],[-2.631,.601,.31],[-2.985,.447,.253],
 [-3.312,.368,.225],[-3.598,.304,.185],[-3.863,.216,.145]
]
function dorsalPlates(c,weights){
  const {m,S,pal,rare}=c
  const [,dark,,red,ink]=pal
  const garnet=col(rare?0xab6336:0x781f1c)
  const rust=col(rare?0xf9cb75:0xcb5c25)
  const amber=col(rare?0xf8e2a4:0xf6a04e)
  const burnt=col(rare?0x9a7046:0x462928)
  const ivory=col(rare?0xf4ecd1:0xcc9d65)
  const rng=rand(75310)
  for(let j=0;j<plates.length;j++){
    const [z,h,w]=plates[j],dir=j%2===0?-1:1
    const [,y,s,b]=section(S.body,z)
    const root=s*.163*dir
    const foot=y+b*.974
    const toHeight=(z)=>{const [,y,,h]=section(S.body,z);return y+h}
    const slope=(toHeight(z+.1)-toHeight(z-.1))*5
    const bank=dir*(.071+.108*rng())
    const rake=mix(-.59,.189,smooth(-3.49,2.11,z))-.131*rng()
    const irregular=.137*rng()-.069
    const stalk=(.032+.061*h)*min(1,w/.179)
    const height=h*(.904+.169*rng())
    const tile=8+j*4.283
    const joint=weights(root,foot,z)
    const sides=h>.75?40:h>.42?32:20,rows=h>.75?21:h>.42?16:12
    const tip=mix(-.288,.216,rng())
    const rootTilt=slope*.61*w
    m.oval(root,foot-.089*h,z,1.43*stalk,h*.164,.797*w,(x,y,z,s,q,t)=>
      lerp(dark,burnt,.022+.44*q+.215*sin(12*t)).multiplyScalar(.957+.182*noise(y*25,z*36)),
      weights,10,6,rootTilt)
    // Growth lines radiate from a broad root. Both sides share a worn rim,
    // small edge chips and fine ridges that follow the crest's curvature.
    for(let n=0;n<=rows;n++){
      const t=n/rows,u=(t-.181)/.819
      const start=m.p.length/3
      const profile=spline([[.586,.971],[.67,1.089],[.739,.921],[.82+irregular,.716],
        [.938,.513],[1.028+irregular,.363],[.735,.211],[.412-irregular,.106],[.0002,.0002]],t*8)
      const reach=w*profile[0]
      const tiltZ=z+h*u*rake+w*tip*u*u*u
      const tiltX=root+h*bank*u+s*.044*sin(u*3.09)*dir
      for(let k=0;k<sides;k++){
        const ang=TAU*k/sides
        const l=Math.asin(sin(ang))*2/PI, sideSign=cos(ang)>0?1:-1
        const vein=l*1.19+u*(.29*l-.043)+.038*sin(l*5.7+t*4.3+tile)
        const rib=sin(vein*15.5+tile+.497*sin(t*6.2))
        const scuff=noise(vein*14.3+tile,u*7.9+6.6)
        const grain=noise(vein*29.8+tile,u*9.3)
        const channel=pow(.5-.5*cos(vein*23.4+j),3.1)
        const nick=smooth(.681,.955,abs(l))*max(0.,scuff-.22)
        // A few weathered, chipped margins interrupt the repeated outline.
        const wear=(j===9?bulge(t,.762,.033)*smooth(.673,.992,l):
          j===10?bulge(t,.617,.041)*smooth(.671,.996,-l):
          j===12?bulge(t,.666,.036)*smooth(.661,.981,l):0)
        const section=sqrt(max(0,1-l*l))*(1-.228*abs(l))
        const edgeDepth=profile[1]*(.842+.151*rib-.292*channel+.134*grain)
        const px=tiltX+sideSign*section*stalk*edgeDepth
        const pitch=mix(-slope,.225+.654*irregular,smooth(-.04,.552,u))
        const py=foot+height*u+reach*l*pitch+abs(l)*.039*reach*sin(tile+t*13)
        const pz=tiltZ-reach*l*(1+.043*scuff+.045*l-.143*nick-.258*wear)
        const heat=.091*scuff+.073*grain+.068*rib+.067*l+.033*sin(tile)
        const grow=u+heat-.043*channel
        const color=lerp(dark,burnt,smooth(-.024,.298,grow))
        color.lerp(garnet,smooth(.043,.39,grow))
        color.lerp(red,smooth(.196,.671,grow)*.89)
        color.lerp(rust,smooth(.414,.791,grow)*.8)
        color.lerp(amber,.401*smooth(.401,.916,grow+.2*abs(l)))
        const rim=smooth(.767,1,abs(l)+.042*grain+.055*t)
        color.lerp(burnt,rim*.807+.164*channel)
        color.lerp(ivory,smooth(.979,1,abs(l))*.747+.154*smooth(.835,1,t))
        color.lerp(ink,.187*smooth(.3,.72,scuff+grain*.36))
        color.multiplyScalar((.793+.114*rib+.214*grain+.204*scuff-.263*channel)*mix(.46,1,smooth(-.07,.167,u)))
        color.lerp(burnt,.419*smooth(.668,1.,u+.239*grain))
        const fleck=noise(vein*8.14+j,u*11.52+j)
        color.lerp(ink,.224*smooth(.452,.782,fleck-.16*channel))
        color.lerp(amber,.206*smooth(-.421,-.784,fleck)*smooth(.124,.58,u))
        color.lerp(ivory,.687*wear)
        color.multiplyScalar(.968+.148*fleck+.129*sin(l*33.8+u*5.2+.67*scuff))
        m.point(px,py,pz,color,t<.215?weights(px,py,pz):joint)
      }
      if(n)m.join(start-sides,sides)
    }
  }
}
function terminalSpines(c,weights){
  const {m,S,pal}=c
  const base=pal[4], horn=col(0xdac392),weather=col(0x75614c)
  for(const a of sides)for(let k=0;k<2;k++){
    const z=k?-5.209:-4.593
    const [,y,w,h]=section(S.body,z)
    const length=k?.926:1.066
    const r=k?.116:.137
    const root=[a*w*.597,y+h*.176,z]
    const angle=k?.271:.419
    const weight=weights(...root)
    const sectionPt=(t,f)=>{
      const x=root[0]+a*length*t
      const height=root[1]+angle*t+.113*t*t
      return [x,height,z-(k?.49:.38)*t-.064*sin(t*PI),r*f,r*f*.966]
    }
    // Broad bony bases transition into lengthwise keratin striations.
    const path=[[0,.713],[.055,1.086],[.116,1.12],[.168,.836],[.206,.771],[.318,.766],[.516,.55],[.748,.273],[.942,.07],[1,.001]]
    m.loft(path.map(([t,f])=>sectionPt(t,f)),(x,y,z,s,q,t)=>{
      const line=sin(7*Math.atan2(q,s)+t*.78+.137*noise(x*21,z*31))
      const c0=lerp(pal[1],pal[0],smooth(.172,.032,t))
      c0.lerp(weather,smooth(.21,.468,t))
      c0.lerp(horn,smooth(.407,.769,t)*.794)
      c0.lerp(weather,smooth(.71,.957,t))
      c0.lerp(base,smooth(.884,1,t))
      return c0.multiplyScalar(.904+.19*line+.127*sin(t*49+line)+.131*noise(y*21,x*19))
    },weight,24,2,'curve',(v,s,q,t)=>{
      const amount=.009*sin(7*Math.atan2(q,s)+t)*max(0,1-t)
      v.y+=q*amount;v.z+=s*amount
    })
  }
}

// Concentric, slightly teardrop-shaped folds. Inner rings follow the moving
// eye or nostril while the outside is anchored to the cheekbones.
function aperture(m,a,head,bone,y,z,sections,n,slant){
  for(let i=0;i<sections.length;i++){
    const [x,h,w,paint,weight]=sections[i]
    const start=m.p.length/3
    for(let k=0;k<n;k++){
      const u=TAU*k/n,up=cos(u),along=sin(u)
      const depth=((z>3.4?-.019:.003)*up-.013*along-.0035*along*along)*min(1,w/.064)
      const color=col(paint).multiplyScalar(.837+.193*up+.073*sin(11*u+1.528*i))
      m.point(a*(x+depth),y+up*h*(1-.152*along)-slant*w*along,z+along*w,color,[head,bone,weight])
    }
    if(i)m.join(start-n,n,a<0)
  }
}
function skull(c){
  const {m,pal,head,jaw,rare}=c
  const [base,dark,belly,mark,ink]=pal
  const bridge=lerp(base,belly,.34),shade=lerp(dark,ink,.45)
  const eyerim=lerp(base,dark,.562), horn=col(rare?0xab9876:0x5d4936)
  const cream=lerp(bridge,belly,.59)
  const mouth=col(0x321f24),blood=col(0x894944)
  const p=(z,y,w,h)=>[0,y,z,w,h]
  const beak=(x,y,z,s,q,t)=>{
    const line=sin(21*Math.atan2(q,s)+t*.78+.32*noise(x*72,z*33))
    const color=lerp(horn,ink,smooth(.24,.81,t))
    color.lerp(cream,.51*smooth(-.69,-.974,q)+.386*smooth(.88,.987,t))
    return color.multiplyScalar(.976+.145*line+.117*noise(z*71,y*16)+.101*noise(y*127,x*53))
  }
  const cranium=(x,y,z,s,q,t)=>{
    const n=noise(x*22+z*13.9,y*28.43),side=abs(x)
    const trail=sin(17*z+7*y+13*side+n*.482)
    const color=lerp(base,shade,.24+.37*q+.226*trail)
    color.lerp(ink,.55*bulge(y,1.31-.23*(z-3.18),.061)*smooth(3.43,3.051,z))
    color.lerp(bridge,.751*bulge(y,1.381-.266*(z-3.18),.018)*smooth(3.66,3.051,z))
    color.lerp(mark,.411*bulge(y,1.31-.23*(z-3.18),.028)*smooth(3.109,2.911,z))
    color.lerp(belly,.707*smooth(-.25,-.951,q))
    return color.multiplyScalar(.903+.142*n+.119*noise(x*54+z*21,y*66))
  }
  m.loft([
    p(2.789,1.269,.154,.169),p(2.938,1.251,.211,.208),p(3.019,1.232,.228,.226),
    p(3.088,1.241,.226,.221),p(3.182,1.247,.229,.193),p(3.257,1.231,.195,.16),
    p(3.324,1.203,.163,.126),p(3.431,1.175,.135,.117),p(3.532,1.139,.137,.126),
    p(3.619,1.101,.118,.098),p(3.676,1.081,.061,.041),p(3.683,1.068,.011,.008)
  ],cranium,head,28,3,'z',(v,s,q,t)=>{
    const temple=bulge(v.z,3.15,.16)
    v.x*=1+temple*bulge(q,-.173,.25)*.056-.178*bulge(q,.361,.233)*temple
    v.y+=.034*temple*bulge(q,.732,.348)-.012*bulge(s,.02,.38)*smooth(.58,.93,q)
  })
  // A continuous lower jaw and a toothed grinding surface behind the beak.
  const mandible=(x,y,z,s,q,t)=>{
    const grain=noise(x*57+z*23,y*72)
    const color=lerp(bridge,belly,.28-.245*q)
    color.lerp(shade,smooth(.569,.946,q))
    return color.multiplyScalar(.821+.144*grain+.133*sin(z*63+4*y))
  }
  m.loft([
    p(2.914,1.12,.126,.118),p(3.017,1.093,.218,.153),p(3.138,1.067,.203,.146),
    p(3.24,1.025,.173,.104),p(3.364,.998,.153,.063),p(3.501,.963,.136,.053),
    p(3.606,.948,.112,.053),p(3.663,.941,.064,.043),p(3.699,.945,.011,.011)
  ],mandible,jaw,20,2,'z')
  m.loft([
    p(3.11,1.122,.166,.04),p(3.256,1.077,.138,.027),p(3.358,1.052,.119,.021),
    p(3.497,1.011,.113,.024),p(3.646,.973,.1,.028),p(3.704,.964,.067,.012)
  ],mouth,(x,y,z,s,q)=>[jaw,head,smooth(-.78,.53,q)],14,2,'z')
  m.oval(0,1.016,3.393,.114,.036,.248,blood,jaw,13,7,-.053)
  m.loft([
    p(3.498,1.038,.057,.032),p(3.564,1.071,.13,.076),p(3.651,1.073,.126,.091),
    p(3.717,1.034,.106,.08),p(3.757,.978,.069,.051),p(3.768,.94,.004,.004)
  ],beak,head,25,3,'z',(v,s,q,t)=>{
    v.x*=1+.017*sin(19*Math.atan2(q,s))
    v.y+=.021*abs(s)*(1-t)
  })
  m.loft([p(3.553,.955,.111,.037),p(3.638,.938,.132,.049),
    p(3.693,.938,.096,.037),p(3.72,.943,.052,.025),p(3.731,.948,.003,.003)],beak,jaw,16,2,'z')
  for(const a of sides){
    const tag=a<0?'L':'R'
    const eye=m.joint('stegoEye'+tag,a*.217,1.303,3.174,head)
    const nostril=m.joint('stegoNose'+tag,a*.13,1.176,3.533,head)
    // The lower cheek stretches between the skull and moving mandible.
    m.loft([[a*.125,1.138,2.895,.06,.105],[a*.161,1.174,3.016,.087,.136],
      [a*.188,1.131,3.119,.061,.107],[a*.162,1.101,3.262,.036,.075],[a*.14,1.088,3.348,.016,.018]],
      (x,y,z,s,q)=>lerp(base,dark,.15+.308*q+.226*sin(63*z+19*y)).multiplyScalar(.786+.152*noise(y*46,z*41)),
      (x,y,z,s,q)=>[jaw,head,smooth(-.91,.73,q)],13,3,'z')
    m.loft([[a*.131,1.375,2.974,.025,.031],[a*.177,1.397,3.052,.052,.054],
      [a*.188,1.376,3.149,.066,.049],[a*.174,1.339,3.247,.039,.037],
      [a*.13,1.278,3.366,.018,.02],[a*.105,1.262,3.391,.003,.002]],
      (x,y,z,s,q,t)=>lerp(eyerim,bridge,.217+.37*q+.147*sin(z*91+q*7)),
      head,14,2,'z')
    aperture(m,a,head,eye,1.303,3.174,[
      [.147,.106,.119,base,0],[.212,.083,.101,eyerim,0],[.233,.061,.079,eyerim,0],
      [.239,.054,.072,shade,.07],[.241,.048,.068,bridge,.14],[.244,.034,.054,dark,.39],
      [.248,.031,.047,ink,.68],[.252,.023,.042,eyerim,1],[.249,.02,.039,ink,1],
      [.239,.018,.03,ink,1],[.218,.002,.001,ink,1]
    ],24,.174)
    // Deep bronze iris with a dark pupil, corneal highlight and a tight lid.
    m.oval(a*.236,1.303,3.174,.016,.022,.035,0x151510,eye,12,8,-.005)
    m.oval(a*.244,1.303,3.176,.009,.018,.021,0xb68134,eye,14,8,-.003)
    m.oval(a*.25,1.303,3.18,.005,.012,.014,0x120f0a,eye,12,7,-.002)
    m.oval(a*.254,1.311,3.179,.0026,.0032,.0047,0xe7eeed,eye,7,5)
    aperture(m,a,head,nostril,1.176,3.533,[
      [.073,.071,.091,base,0],[.12,.048,.077,base,0],[.139,.034,.055,eyerim,.55],
      [.142,.018,.038,shade,1],[.139,.013,.031,0x0b100e,1],[.132,.002,.003,0x080a08,1]
    ],16,.256)
    m.oval(a*.136,1.177,3.533,.006,.014,.033,0x090d0b,nostril,9,5,-.008)
    m.loft([[a*.156,1.139,3.218,.026,.043],[a*.145,1.154,3.292,.036,.067],
      [a*.116,1.131,3.39,.033,.061],[a*.111,1.098,3.47,.029,.056],
      [a*.109,1.072,3.52,.024,.059],[a*.104,1.071,3.575,.015,.028]],
      (x,y,z,s,q,t)=>lerp(base,ink,smooth(.012,-.86,q)*.78+.115*sin(t*48)),
      head,12,2,'z')
    aperture(m,a,head,head,1.318,2.966,[
      [.17,.052,.054,base,0],[.213,.043,.045,eyerim,0],[.221,.033,.037,dark,0],
      [.227,.022,.031,ink,0],[.226,.016,.027,shade,0],[.221,.001,.002,shade,0]
    ],13,-.36)
    const freckle=rand(a>0?4356:2213)
    for(let i=0;i<11;i++){
      const t=i*.1, r=.007+.006*freckle()
      const x=.193+.048*sin(t*PI)-.044*t
      const y=1.392-.05*t+.016*sin(t*3.5)
      const z=3.046+t*.21
      m.oval(a*x,y,z,.013,r,.013,lerp(base,belly,.112+.134*freckle()),head,6,4)
    }
    for(let i=0;i<8;i++){
      const t=i/7, r=.008+.006*freckle()
      m.oval(a*(.228+.013*sin(PI*t)-.049*t*t),1.136-.027*t+.019*sin(PI*t),
        3.053+t*.204,.013,r,.017,lerp(dark,base,.412+.41*freckle()),head,6,4)
    }
    for(let i=0;i<3;i++){
      const y=1.136-.032*i
      m.loft([[a*.168,y+.043,2.955,.006,.008],[a*.209,y+.017,3.01,.015,.007],
        [a*.234,y,3.07,.008,.01],[a*.239,y+.017,3.142,.007,.006],[a*.203,y+.03,3.193,.001,.002]],
        (x,y,z,s,q)=>lerp(bridge,dark,.459-.32*q), (x,y)=>[head,jaw,smooth(1.191,1.058,y)],6,1,'z')
    }
  }
}

// Low convex scales follow the local surface, including its folds. Behind
// the jaws the small ossicles form a patch of loosely tessellated armour.
function armour(c,weights,foldHide){
  const {m,S,pal}=c
  const rng=rand(4786)
  function scute(z,angle,r,stretch,rise,tint){
    const [,y,w,h]=section(S.body,z)
    const sx=cos(angle),sy=sin(angle)
    const point={x:w*sx,y:y+sy*h,z}
    foldHide(point,sx,sy)
    const offset=rng()*.614
    const n=7,first=m.p.length/3
    for(let i=0;i<2;i++){
      const radius=i?r*.768:r
      const lift=r*(i?.133:-.53)
      for(let j=0;j<n;j++){
        const theta=TAU*j/n+offset
        const arc=cos(theta)*radius*(.866+.192*rng()),along=sin(theta)*radius*stretch
        const x=point.x-sy*arc+sx*lift,y=point.y+sx*arc+sy*lift
        const shade=tint.clone().multiplyScalar(i?.816+.244*rng():.343)
        m.point(x,y,z+along,shade,weights(x,y,z+along))
      }
    }
    m.join(first,n)
    const apex=m.p.length/3
    m.point(point.x+r*rise*sx,point.y+r*rise*sy,z-r*.213,tint.clone().multiplyScalar(1.121),weights(point.x,point.y,z))
    for(let i=0;i<n;i++)m.indices.push(first+n+i,first+n+(i+1)%n,apex)
  }
  for(const a of sides){
    for(let j=0;j<12;j++){
      const z=1.894+.081*j
      const thickness=.067-.0021*j
      for(let k=0;k<6;k++){
        if((k===0||k===5)&&rng()<.28)continue
        const ss=.332+.196*k+.029*rng()
        const mixTone=lerp(pal[0],pal[2],.016+.081*k+.273*rng())
        scute(z+.026*(k%2)+.018*rng(),a<0?PI+ss:-ss,thickness*(.742+.21*rng()),1.024,.32,mixTone)
      }
    }
    for(let j=0;j<46;j++){
      const z=2.383-j*.152+.031*rng()
      const upper=.734+.22*sin(z*2.7+.713)+.133*rng()
      const radius=(.039+.036*rng())*(.62+.38*smooth(0,1.3,4.4-abs(z)))
      const color=lerp(pal[1],j%4===0?pal[3]:pal[0],.079+.234*rng())
      scute(z,a<0?PI-upper:upper,radius,1.391,.376,color)
      if(j%3!==0){
        const lower=upper-.22-.118*rng()
        scute(z-.07,a<0?PI-lower:lower,radius*.704,1.182,.289,color)
      }
    }
  }
}

export function sculpt(c){
  const {m,extra}=c
  const segments=[]
  function set(strength,frequency){segments.push([m.p.length/3,strength,frequency])}
  const blend=anatomy(c)
  set(1,1.31)
  dorsalPlates(c,blend)
  set(.686,2.01)
  terminalSpines(c,blend)
  set(.269,2.5)
  skull(c)
  set(.874,2.64)
  const count=m.p.length/3
  const strength=extra.skinStrength=new Float32Array(count)
  const frequency=extra.skinFrequency=new Float32Array(count)
  let begin=0
  for(const [to,amp,hz] of segments){
    strength.fill(amp,begin,to)
    frequency.fill(hz,begin,to)
    begin=to
  }
  for(let i=segments[2][0];i<count;i++){
    const j=i*4
    if(m.bones[j]>=m.byName.stegoEyeL)strength[i]=.056
    else if(m.bones[j+1]>=m.byName.stegoEyeL)strength[i]=mix(.86,.194,m.weights[j+1])
    else if(m.p[3*i+2]>3.553)strength[i]=.351
  }
}

// A Stegosaurus does not bite to attack. First it pivots, coils the tail on
// one side and braces its shoulders. The sweep travels from pelvis to tip.
// Seconds are relative to the contact time used by the herd simulation.
function tailPose(d,a,time,dt,preview){
  const r=d.rig, s=a.strike||0, age=a.age||0
  const attacking=a.state==='charge',swing=a._swing||0
  const recoil=a.state==='recover'&&(d.stegoLoaded||s>.1)&&age<.726
  const cocked=attacking&&(a._tail||s>.03||swing>0)
  if(cocked&&!d.stegoLoaded)d.stegoSide=abs(a.lean)>.25?Math.sign(a.lean):a.id%2?1:-1
  const side=d.stegoSide||1
  d.stegoLoaded=cocked||recoil
  const real=!!(a._tail||swing>0||recoil)
  // A pivot can end slightly short of perpendicular. Phase the travelling
  // bend so that the tail crosses the last sighting at the impact cue.
  if(!recoil){
    let targetPhase=0
    if(swing>0&&a._last){
      const cross=((a._last.x-a.x)*cos(a.yaw)-(a._last.z-a.z)*sin(a.yaw))/a.size
      targetPhase=clamp(-.012-.038*cross*side,-.096,.088)
    }
    d.stegoImpactOffset=damp(d.stegoImpactOffset||0,targetPhase,18,dt)
  }
  const cue=recoil?age:swing>0?-swing:!real&&s>0?-.44+s*.58:-.455
  const contact=cue+(d.stegoImpactOffset||0)
  const release=smooth(.15,.698,cue)
  const drive=cocked||recoil?1-release:preview?s:0
  d.stegoForce=damp(d.stegoForce||0,clamp(drive),d.stegoLoaded?12:8,dt)
  const force=d.stegoForce*(1-d.down)
  const tv=time*1.17+a.id*2.081,phase=TAU*d.phase
  const walk=d.walk*(1-d.down)
  const fluid=1-d.down
  const whip=[r.tail,r.tip,r.end,r.stegoWhip]
  const angle=[.44,.392,.358,.225]
  for(let i=0;i<4;i++){
    const stage=contact+.022-.026*i
    const sweep=-1+1.925*smooth(-.185,.151,stage)-.442*smooth(.259,.523,stage)
    const windup=1-smooth(-.262,-.026,stage)
    const lift=smooth(.016,.257,stage)*(1-smooth(.263,.58,stage))
    const curve=sin(tv-.636*i)
    const neutral=.089*curve+.088*sin(tv*.67-1.11*i)+.071*walk*cos(phase-.194*i)-a.lean*.112
    const yaw=side*angle[i]*sweep
    const pitch=.052*windup+.061*lift-.014*exp(-16*stage*stage)
    whip[i].rotation.set(
      mix((.041*sin(.771*tv-.68*i)+.023*sin(phase*2-.722*i)*walk)*fluid,pitch,force)-.056*d.down,
      mix(neutral*fluid,yaw,force),.048*force*side*cos(10*stage+i*.42))
  }
  r.torso.rotation.y+=side*.062*force*sin(contact*9.714)
  r.torso.rotation.z-=side*.017*force
  return side*force
}

export function animate(d,a,time,dt,preview){
  const {rig:r}=d,w=d.walk*(1-d.down),g=d.grazing*(1-d.down)
  const offset=a.id*.9131,cycle=time*1.267+offset,beat=d.phase*TAU
  const stopped=a.state==='fallen',active=1-d.down
  const call=(a.call||0)*active,strike=tailPose(d,a,time,dt,preview)
  const aware=a.state==='alert'||a.state==='stalk'||a.state==='charge'
  d.stegoAlert=damp(d.stegoAlert||0,aware?1:0,6.237,dt)
  const alert=d.stegoAlert*active
  const pulse=sin(cycle*1.74+.392*sin(cycle*1.379))+call*.55
  const heave=pulse*(stopped?0:.017+.009*w)
  r.stegoRibs.scale.set(1+heave,1+heave*.743,1)
  r.stegoRibs.rotation.z=.013*w*cos(beat)
  // Nasal dilation, asymmetric grazing bites and a brief blink are layered
  // independently on the walking cycle and remain visible at close range.
  const bite=.5+.5*cos(8.7*time+offset+.307*cycle)
  const blinkA=pow(max(0,cos(cycle*1.295)),233)
  const blinkB=pow(max(0,cos(cycle*.738+1.98)),367)
  const shut=clamp(max(blinkA,blinkB,d.down*.982))
  const inhale=1+.117*pulse*active+.25*call+.089*alert
  r.stegoNoseL.scale.set(1,inhale,sqrt(inhale))
  r.stegoNoseR.scale.copy(r.stegoNoseL.scale)
  r.stegoEyeL.scale.y=1-.973*shut
  r.stegoEyeR.scale.y=1-.973*shut
  r.jaw.rotation.set(.011+.082*g*bite+.064*w+.225*call+.143*abs(strike)+.054*d.down,
    .034*g*sin(9.33*time+offset),.012*g*sin(8*time+offset))
  const nod=.052*sin(cycle*.972)+.014*sin(cycle*3.4)
  const turn=sin(.627*cycle+.411*sin(cycle*1.19))
  const nibble=.036*sin(6.221*time+offset)*g
  r.neck.rotation.set(-.057+active*nod+g*.403-.187*alert+.049*w*cos(beat*2)
    +.178*d.down-.108*call-.178*abs(strike),
    (.136+.086*g)*turn*active+.448*strike+.147*a.lean,
    active*.049*sin(cycle*1.407)+.126*strike)
  r.head.rotation.set(.021+active*.044*sin(1.297*cycle)+.045*g+nibble+.111*d.down
    -.126*call-.048*w*sin(beat*2)+.066*abs(strike),
    .124*sin(cycle*1.248)*active+.528*strike+.063*g*sin(4*time+offset),
    .059*cos(.671*cycle)*active-.157*strike)
  if(stopped){
    // Let the muzzle settle into the grass with the dependent shoulder.
    const roll=(a.id%2===0?-1:1)*smooth(.214,.943,a.age||0)
    r.neck.rotation.y-=.716*roll
    r.head.rotation.y+=.199*roll
    r.tail.rotation.y+=.009*roll
  }
}
