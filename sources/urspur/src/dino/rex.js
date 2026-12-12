
// A heavy, blunt-snouted tyrannosaur. All lengths are in the neutral bind pose.
import {clamp,col,damp,hexMix,mix,noise,PI,rand,smooth,TAU,v3} from '../math.js'
import {spline} from '../sculpt.js'
import {height} from '../terrain.js'

const sides=[-1,1]
const {sin,cos,abs,exp,sqrt,pow}=Math
const fall=u=>exp(-u*u)
const spot=(s,t)=>exp(-s*s-t*t)
const Z=3
const tongueBase=0x94332d
const gums=0x682f2a
const throat=0x29121a

export function configure(S){
  S.palette=[0x79563c,0x262522,0xb39c7b,0x9a623b,0x161a17]
  S.hind=[-.63,3.16,.684,.615,.32]
  S.tail=-1.52
  S.neck=1.35
  S.head=[3,3.66]
  S.jaw=[3.195,3.465]
  S.body=[
    [-7.19,2.12,.001,.001],[-6.94,2.06,.052,.059],[-6.52,2.016,.106,.133],
    [-5.7,2.13,.185,.244],[-4.87,2.283,.297,.365],[-4.02,2.512,.409,.496],
    [-3.34,2.693,.499,.589],[-2.64,2.876,.62,.738],[-2.08,2.973,.698,.855],
    [-1.47,3.04,.808,.94],[-.96,3.016,.873,1.044],[-.415,2.939,.921,1.121],
    [.075,2.817,1.018,1.218],[.604,2.773,1.03,1.202],[1.079,2.792,.944,1.075],
    [1.525,2.839,.815,.929],[1.93,2.946,.68,.827],[2.25,3.156,.602,.8],
    [2.474,3.357,.574,.757],[2.713,3.534,.55,.697],[2.974,3.619,.52,.64],
    [3.14,3.744,.47,.473],[3.339,3.819,.288,.351],[3.399,3.872,.017,.024]
  ]
}

// A ring profile from the throat to the tip of the premaxilla.
// z, half width, upper lip, crown and mandibular depth.
const skullSections=[
  [-.33,.291,3.417,4.049,.366],
  [-.154,.484,3.429,4.228,.468],
  [.064,.604,3.491,4.335,.536],
  [.26,.654,3.558,4.38,.559],
  [.412,.642,3.561,4.408,.552],
  [.559,.629,3.532,4.342,.516],
  [.692,.591,3.483,4.307,.46],
  [.792,.513,3.442,4.308,.415],
  [.911,.434,3.418,4.271,.367],
  [1.121,.394,3.39,4.213,.338],
  [1.335,.378,3.367,4.198,.323],
  [1.553,.397,3.367,4.181,.328],
  [1.726,.405,3.392,4.149,.337],
  [1.866,.366,3.41,4.079,.357],
  [1.956,.26,3.423,4.004,.341],
  [1.995,.164,3.429,3.94,.322],
  [2.021,.096,3.436,3.887,.311],
  [2.035,0,3.447,3.838,.284]
]
function dimensionsAt(sections,z){
  const count=sections.length-1
  let i=0
  while(i<count-1&&sections[i+1][0]<z)i++
  const a=sections[i][0],b=sections[i+1][0]
  return spline(sections,i+clamp((z-a)/(b-a)))
}
const skullAt=z=>dimensionsAt(skullSections,z)
const maxilla=[
  [0,.163],[.199,.16],[.376,.134],[.562,.091],[.753,.041],
  [.814,.04],[.893,.028],[.961,.005],[.988,.036],[.983,.086],
  [.966,.114],[.975,.152],[.995,.213],[1,.289],[.99,.39],[.961,.484],
  [.911,.586],[.891,.678],[.812,.784],[.756,.866],[.658,.93],
  [.501,.966],[.35,.993],[.193,.997],[0,1]
]
const dentary=[
  [0,.963],[.283,.97],[.527,.908],[.71,.812],[.831,.702],
  [.913,.588],[.97,.403],[.96,.299],[.983,.251],[1,.153],
  [.971,.113],[.884,.123],[.817,.134],[.743,.176],[.613,.281],
  [.412,.386],[.224,.416],[0,.442]
]
function facePoint(k,yf,upper){
  const [,w,edge,roof,depth]=skullAt(k)
  const points=upper?maxilla:dentary
  let d=0
  for(let i=1;i<points.length;i++){
    const [x0,y0]=points[i-1],[x1,y1]=points[i]
    if((y1-yf)*(yf-y0)>=0 && abs(y1-y0)>.00001)d=Math.max(d,mix(x0,x1,(yf-y0)/(y1-y0)))
  }
  return {x:w*d,y:edge+(upper?(roof-edge)*yf:-depth*yf),z:Z+k}
}
function cheek(k,y,f){
  const upper=1-smooth(.83,1,f)
  const temporal=spot((k-.353)/.166,(y-4.019)/.209)
  const orbit=spot((k-.66)/.118,(y-4.045)/.096)
  const ridge=spot((k-.484)/.127,(y-4.085)/.21)
  const antorbital=spot((k-1.205)/.294,(y-3.816+.183*(k-1.2))/.191)
  const channel=spot((k-1.324)/.292,(y-3.814+.096*(k-1.33))/.054)
  const lachrymal=spot((k-.807)/.082,(y-4.026)/.189)
  const nostril=spot((k-1.752)/.117,(y-3.906+.29*(k-1.749))/.055)
  const maxilla=spot((k-1.32)/.43,(f-.275)/.126)
  const wrinkle=.004*sin(82*k+2.67*sin(y*13.4))+noise(k*21,y*16)*.012
  return upper*(-.039*temporal-.093*orbit+.026*ridge-.071*antorbital-.039*channel+
    .039*lachrymal-.045*nostril+.017*maxilla+wrinkle)*smooth(2.04,1.926,k)
}
function outer(k,y){
  const [,,edge,roof]=skullAt(k),f=(y-edge)/(roof-edge)
  return facePoint(k,f,true).x+cheek(k,y,f)
}
function skullSkin(c,k,y,f,inner,lower){
  const [base,dark,belly,mark,ink]=c.pal
  const n=noise(k*7.1,y*6.28),patch=noise(16*k-18,24*y),micro=noise(33*k,41*y-37)
  let t=base.clone()
  if(inner>0.1){
    const border=smooth(.01,.5,inner)
    t.lerp(col(gums),border).lerp(col(throat),smooth(.537,1,inner))
    if(inner>.87)t.lerp(col(0x68232b),clamp(.489+.438*cos(31*k)))
    return t.multiplyScalar(.81+.26*n+.111*micro)
  }
  if(lower){
    const rim=smooth(.16,.27,f)*smooth(.74,.396,f)
    t.lerp(belly,smooth(.83,.335,k)*.19+smooth(.206,.728,f)*.631)
     .lerp(dark,.225+.195*n+.26*rim)
     .lerp(ink,.55*smooth(.315,.12,f))
  }else{
    const eye=spot((k-.578)/.385,(y-4.041)/.166)
    const temp=spot((k-.24)/.208,(y-4.02)/.225)
    const hollow=spot((k-1.157)/.298,(y-3.835+.184*(k-1.2))/.161)
    const scruff=clamp(.26+n*.253+patch*.172)
    t.lerp(dark,scruff+.425*smooth(.665,.98,f)+.168*hollow)
    t.lerp(ink,clamp(.924*eye+.613*temp+.56*hollow))
    t.lerp(mark,smooth(.865,.959,f)*.323*.5*(1+sin(k*19+patch)))
    const mask=sin(16.33*k+sin(y*11)*.862+4*y+patch*.723)
    t.lerp(mark,.222*smooth(.832,.217,f)*smooth(.067,.234,f))
    t.lerp(dark,smooth(-.04,.74,mask)*.575*smooth(.153,.866,f))
    t.lerp(belly,.392*smooth(.311,.09,f))
    t.lerp(dark,.61*smooth(.15,.021,f))
    t.lerp(ink,.73*smooth(.053,.002,f))
    t.lerp(ink,.6*spot((k-1.748)/.117,(y-3.904+.29*(k-1.748))/.063))
  }
  return t.multiplyScalar(.91+.285*n+.21*patch+.234*micro)
}
function sculptJaws(c){
  const {m,head,jaw}=c
  c.extra.faceStart=m.p.length
  c.extra.inner=[]
  for(const upper of [true,false]){
    const section=upper?maxilla:dentary, width=section.length*2-2
    const steps=(skullSections.length-1)*(upper?4:3)
    const bone=upper?head:jaw
    for(let i=0;i<=steps;i++){
      const [k,w,edge,roof,depth]=spline(skullSections,i/steps*(skullSections.length-1))
      const kf=upper?k:k*.956+.004
      const rear=smooth(.31,.544,k),antic=smooth(2.02,1.87,k)
      const block=m.p.length/3
      for(let j=0;j<width;j++){
        const s=j<section.length?1:-1,q=s>0?j:width-j
        const [u,f]=section[q]
        let x,y,inside
        if(upper){
          y=mix(edge,roof,f)
          inside=smooth(7,3,q)
          const jawSwell=.009*cos(65*k+.71)*smooth(.899,.65,k)
          const peak=spot((k-.5)/.172,(u-.667)/.24)*smooth(.573,.964,f)
          const ridge=spot((u-.34)/.284,(k-1.31)/.559)*smooth(.758,.981,f)
          const ruffle=(.007*sin(65*k+.84*sin(k*7.52))-.021)*smooth(.3,.037,f)*antic*rear
          y+=peak*.091+ridge*(.027+.009*sin(73*k))+ruffle
          y+=.043*u*smooth(1.711,2.025,k)*smooth(.492,.038,f)
          x=w*u+u*cheek(k,y,f)*(1-inside)
          x+=peak*.033+(.007*sin(63*k+.71)+jawSwell)*u*rear*antic*fall((f-.142)/.117)
          if(inside>.15)y+=.014*sin(k*49.1-1.6*u)*inside+.009*cos(29*u+k*7)
        }else{
          inside=smooth(10,14,q)
          const cords=.022*sin(26*k+9*f+sin(5*f))*smooth(.32,.08,k)
          x=(w*u*(1-.149*rear)+(.012*noise(k*18,16*f)+cords)*u*antic)
          x+=.021*spot((k-1.536)/.35,(f-.645)/.15)
          y=edge-depth*f-.019+.005*sin(65*k+f*10)
          if(k>1.92)y+=.026*smooth(1.92,2.026,k)
        }
        const index=m.p.length/3
        if(inside>.15)c.extra.inner.push([index,index+1,.159,4.13])
        m.point(i===steps?0:s*x,y,Z+kf,skullSkin(c,k,y,f,inside,!upper),bone)
      }
      if(i)m.join(block-width,width)
    }
  }
  const web=m.p.length/3
  // Bridge the hinged cheek and line the inside of the throat. The thin web
  // has an inside and an outside, both interpolated between the skull and jaw.
  for(const side of sides){
    const U=11,V=9
    for(let i=0;i<=V;i++){
      const f=i/V
      for(let j=0;j<=U;j++){
        const t=j/U,k=.178+t*(.581-.18*sin(PI*f))
        const x=side*(mix(.53,.386,t)-.051*f+.037*sin(f*PI)*sin(t*PI))
        const y=mix(3.717,3.339,f)+.068*(1-t)
        const pigment=hexMix(0x3e1a1b,0x925141,t+.107*sin(36*t))
        m.point(x,y,Z+k,pigment,[head,jaw,f])
        if(i&&j){
          const a=m.p.length/3-1,b=a-1,d=a-U-1,e=d-1
          m.indices.push(a,b,d,b,e,d,a,d,b,b,d,e)
        }
      }
    }
  }
  throatLining(c)
  return web
}

// The pharynx folds inwards behind the mobile tongue. Its lower half opens
// with the mandible, while the top stays attached to the palate.
function throatLining(c){
  const {m,head,jaw}=c
  const p=m.p.length/3
  const rings=[
    [0,3.54,3.188,.38,.29],[0,3.523,3.391,.49,.332],
    [0,3.493,3.544,.488,.309],[0,3.49,3.635,.421,.269],
    [0,3.474,3.647,.349,.23],[0,3.481,3.66,.319,.201],
    [0,3.475,3.634,.282,.187],[0,3.47,3.577,.222,.153],
    [0,3.497,3.551,.186,.121],[0,3.53,3.54,.018,.012],
    [0,3.53,3.533,.001,.001]
  ]
  m.loft(rings,(x,y,z,s,q,t)=>{
    const rim=fall((t-.423)/.112)*(.62+.16*noise(x*32,y*35)+.14*cos(23*s))
    return hexMix(0x0d0306,0x994339,rim)
  },(x,y)=>[head,jaw,smooth(3.76,3.283,y)],37,2,'z',
    (v,s,q,t)=>{
      const h=fall((t-.477)/.29)
      v.z+=.016*h*(.73*sin(23*s+1.57*q)+.42*cos(42*q))
      v.y+=.022*h*sin(11*s+q)
    })
  c.extra.inner.push([p,m.p.length/3,.158,4.81])
}

// Each filament tapers, stretches between both jaws and curls back into
// the gingival margin when the mouth shuts.
function moisture(c){
  const {m,head,jaw}=c
  const start=m.p.length/3
  for(const [a,k,r,drift] of [[1,.829,.0053,.049],[1,.916,.0027,-.064],
    [-1,.996,.0044,.087],[-1,1.353,.0024,-.052],[1,1.621,.0038,.053]]){
    const [,w,y]=skullAt(k)
    const path=[]
    for(let i=0;i<11;i++){
      const u=i*.1,h=sin(u*PI),x=a*w*(.813-.228*u-.07*h)
      const width=r*(1+.18*sin(14*u)+3.6*pow(1-h,4)+1.2*fall((u-.754)/.081))
      path.push([x,y+.048-.201*u,Z+k+drift*u-.038*h,width,width])
    }
    m.loft(path,(x,y,z,s,q,t)=>hexMix(0x301c19,0x9e8d7a,.5+.28*q+.148*sin(14*t)),
      (x,y,z,s,q,t)=>[head,jaw,t],7,1,'down')
  }
  for(const [a,k,h] of [[-1,1.68,.083],[1,1.105,.171],[1,1.779,.097],[-1,1.479,.153]]){
    const [,w,y]=skullAt(k)
    const x=a*w*.772,z=Z+k
    m.loft([[x,y+.06,z,.012,.014],[x,y,z,.006,.007],[x,y-.55*h,z-.013,.003,.003],
      [x,y-.883*h,z-.019,.007,.008],[x,y-.97*h,z-.021,.009,.009],[x,y-h,z-.022,.001,.001]],
      (x,y,z,s,q,t)=>hexMix(0x423129,0x96826b,.44+.261*s),head,8,2,'down')
  }
  surface(c,start,.021,6.11)
}

function mouth(c){
  const {m,head,jaw}=c
  const rng=rand(8246)
  // Teeth continue around the front of the snout. The shorter lower row bites
  // inside the broad upper arc. Tooth depth, curve, tilt and colour all vary.
  const teeth=[.677,.746,.822,.908,1.005,1.107,1.214,1.326,1.438,1.548,1.653,1.75,1.837,1.912,1.96,1.986,2.002]
  for(const a of sides)for(const upper of [true,false]){
    const crown=upper?head:jaw,dir=upper?-1:1
    for(let i=0;i<teeth.length;i++){
      const n=teeth[i]
      const k=n+.006*(rng()-.5)+(upper?0:.012*(1-smooth(1.81,2,n)))
      const [,w,edge,,depth]=skullAt(k)
      const inc=smooth(1.805,2.003,k)
      const x=a*(i>=14?[.206,.134,.05][i-14]:(upper?.837:.815)*w)*(upper?1:.719)
      const y=upper?edge+.061:edge-depth*.273-.017
      const z=Z+(upper?k:k*.956+.004)-inc*.034
      const thickness=.027+.019*fall((n-1.383)/.496)
      const r=thickness*(.89+.137*rng())*(upper?1:.83)
      const L=(upper?.138:.111)+(upper?.133:.063)*fall((k-1.35)/.413)
      const length=L*(.831+.204*rng())*((i===2&&a===1||i===13&&a===-1)?.64:1)
      const rear=-(.13+.176*rng())*(1-inc)+.052*inc
      const twist=a*(rng()*.102+(upper?.037:.062))
      const toothAt=(t,b)=>{
        const point=[x+length*(-twist*t+.047*a*sin(t*PI)),
          y+dir*length*t,z+length*(rear*t+.036*inc*t+.064*sin(t*PI)),r*b,r*b*(upper?1.14:1.04)]
        return point
      }
      const gum=m.p.length/3
      m.oval(x*.973,y+dir*.009,z,r*1.286,r*.88,r*1.497,
        (x,y,z,s,q,t)=>hexMix(0x40161a,0x944339,.46+.259*s+.128*sin(t*16.5+3*q)),
        crown,8,4)
      c.extra.inner.push([gum,m.p.length/3,.19,4.08])
      const root=hexMix(0x865235,0xb28c69,rng()), ivory=hexMix(0xcbb88d,0xffefbf,rng())
      const enamel=(x,y,z,s,q,t)=>root.clone().lerp(ivory,smooth(.01,.687,t))
        .multiplyScalar(.875+.137*q+.04*cos(9*s+q))
      const chipped=(i===3&&a===-1&&upper)||(i===9&&a===1&&!upper)
      m.loft([toothAt(-.156,.72),toothAt(.131,1.002),toothAt(.273,.979),
        toothAt(.492,.84),toothAt(.753,.493),toothAt(chipped?.812:.932,chipped?.422:.163),
        toothAt(chipped?.863:1,.018)],enamel,crown,13,1,upper?'down':'up',(v,s,q,t)=>{
          const ridge=.0015*sin(21*s+14*q+1.5*t)*sin(PI*t)
          v.x+=ridge*s
          v.z+=ridge*q
          if(chipped)v.y+=.014*sin(3*q+1.15*s)*smooth(.62,.95,t)
        })
    }
  }
  const enamelEnd=m.p.length/3
  const muscle=m.joint('tongue',0,3.389,3.522,jaw)
  const tip=m.joint('tongueTip',0,3.285,4.217,muscle)
  const path=[
    [0,3.38,3.293,.095,.028],[0,3.399,3.532,.324,.129],[0,3.332,3.817,.299,.123],
    [0,3.25,4.118,.206,.102],[0,3.232,4.386,.171,.087],[0,3.224,4.523,.16,.056],
    [0,3.21,4.577,.122,.035],[0,3.202,4.625,.066,.016],[0,3.194,4.645,.002,.001]
  ]
  m.loft(path,(x,y,z,s,q,t)=>hexMix(throat,tongueBase,smooth(.13,.74,t)).lerp(col(0xb85552),.47*clamp(q))
    .multiplyScalar(.901+.12*noise(z*74,x*95)-.21*fall(s/.089)),(x,y,z)=>[muscle,tip,smooth(4.09,4.358,z)],20,4,'z',
    (v,s,q,t)=>{if(q>0)v.y+=q*(.005*cos(66*v.z+s*2)*sin(PI*t)-.022*fall(s/.204)*smooth(4.567,4.115,v.z)+.004*sin(83*v.x+v.z*9)*sin(PI*t))})
  return enamelEnd
}

// Stamp a gently curved ornament into a nearly vertical patch of skin.
function plate(c,at,n,r,h,path,paint,bone,steps=12){
  const tangent=v3(n.z,0,-n.x).normalize()
  const up=v3().crossVectors(n,tangent)
  c.m.loft(path.map(([d,w,h1=w])=>[at.x+d*n.x,at.y+d*n.y,at.z+d*n.z,
    r*w,h*h1]),paint,bone,steps,1,[tangent,up])
}

// Intersect the actual already-triangulated upper face in profile. The rim
// and healed marks conform to the cheek even in the antorbital hollow.
function facialSurface(c,k,y){
  const first=c.extra.faceStart,vertices=c.m.p
  const n=2*maxilla.length-2,count=4*(skullSections.length-1)
  let r=0, x=0
  while(r<count-1&&vertices[first+(r+1)*n*3+2]<Z+k)r++
  const start=first+r*n*3
  const t=clamp((Z+k-vertices[start+2])/(vertices[start+n*3+2]-vertices[start+2]))
  function intersect(a,b){
    if((a[1]-y)*(y-b[1])<0||abs(a[1]-b[1])<1e-8)return
    x=Math.max(x,mix(a[0],b[0],(y-a[1])/(b[1]-a[1])))
  }
  for(let i=0;i<maxilla.length-1;i++){
    const a=start+3*i,b=a+n*3
    const u=[mix(vertices[a],vertices[b],t),mix(vertices[a+1],vertices[b+1],t)]
    const v=[mix(vertices[a+3],vertices[b],t),mix(vertices[a+4],vertices[b+1],t)]
    const w=[mix(vertices[a+3],vertices[b+3],t),mix(vertices[a+4],vertices[b+4],t)]
    intersect(u,v);intersect(v,w)
  }
  return x||outer(k,y)
}
// Fixed orbital fascia. The wet inner rim is tangent to the globe, with
// mobile upper and lower lids behind it. The outer folds land on the skin.
function rim(c,side,origin,n,tangent,up){
  const {m,head,pal:[base,dark,,,ink]}=c
  const start=m.p.length/3,segments=46
  const apron=[
    [.06,.029,.034,.004,0,.929],[.068,.034,.041,.009,0,.72],
    [.072,.039,.053,.008,0,.31],[.08,.046,.062,-.007,.06,.82],
    [.091,.055,.073,-.002,.08,.51],[.107,.066,.085,-.006,.17,.24],
    [.122,.083,.101,-.021,.39,.66],[.141,.088,.109,-.017,.68,.23],
    [.161,.097,.128,-.012,.971,.26],[.175,.107,.153,-.014,1,.26]
  ]
  for(let i=0;i<apron.length;i++)for(let j=0;j<segments;j++){
    const [w,h,l,off,tone,shade]=apron[i]
    const theta=j*TAU/segments,s=cos(theta),q=sin(theta)
    const cut=side>0?fall((s+.35)/.31):0
    const vertical=.171*s*side*w+q*(q>0?h:l)*(1+.065*sin(7*theta+i))+.006*cut
    const d=sqrt(Math.max(.00041,.00488-.00331*s*s-(q>0?.00089:.00169)*q*q))
    const pt=origin.clone().addScaledVector(tangent,s*w)
      .addScaledVector(up,vertical).addScaledVector(n,d+off+.003*sin(theta*14+2.18*i))
    pt.x=mix(pt.x,side*(facialSurface(c,pt.z-Z,pt.y)+(i===9?-.011:.001)),tone)
    const matter=base.clone().lerp(dark,.632+.23*q).lerp(ink,shade)
      .multiplyScalar(.69+.26*noise(pt.z*64,pt.y*98)+.18*s)
    if(i===1)matter.lerp(col(0x612f25),.221)
    m.point(pt.x,pt.y,pt.z,matter,head)
    if(j===segments-1&&i)m.join(m.p.length/3-segments*2,segments,true)
  }
  c.extra.coats.push([start,start+segments*2,.128,3.8])
  c.extra.coats.push([start+segments*2,m.p.length/3,.774,2.526])
}

function orbit(c,side,origin,normal,tangent){
  const {m,pal,head}=c,[base,dark,,,ink]=pal
  const up=v3().crossVectors(normal,tangent)
  const eye=m.joint(side>0?'eyeR':'eyeL',origin.x,origin.y,origin.z,head)
  const eyeStart=m.p.length/3, n=37
  const rings=[
    [-.021,.052,0x231d18],[.017,.063,0x241914],[.037,.052,0x150f0a],
    [.047,.047,0x291e0d],[.051,.042,0x875223],[.053,.04,0xcc7022],
    [.055,.034,0xe89c33],[.058,.03,0xffce52],[.059,.028,0xcd8934],
    [.06,.025,0x100b06],[.062,.019,0x0b0806],[.063,.008,0x0b0806],[.064,.001,0x0b0806]
  ]
  m.loft(rings.map(([d,w])=>[origin.x+d*normal.x,origin.y+d*normal.y,
    origin.z+d*normal.z,w,w]),(x,y,z,s,q,t)=>{
      const i=Math.round(t*(rings.length-1))
      const c=col(rings[i][2])
      const r=sin(28.83*s+31.71*q+.98*t)*.267
      return c.multiplyScalar(.979-q*.33+r)
    },eye,n,1,[tangent,up])
  const p=origin.clone().addScaledVector(normal,.061).addScaledVector(tangent,.013)
  p.y+=.014
  m.oval(p.x,p.y,p.z,.0055,.004,.0064,0xfff7dd,eye,8,5)
  surface(c,eyeStart,0,1.3)
  const lidStart=m.p.length/3
  for(const upper of [true,false]){
    const sign=upper?1:-1
    const lid=m.joint((upper?'lid':'lower')+(side>0?'R':'L'),origin.x,origin.y,origin.z,head)
    const bands=9,segments=30
    const apron=[.002,.016,.005,-.009]
    for(let i=0;i<=bands+4;i++)for(let j=0;j<=segments;j++){
      const u=j/segments*2-1,t=Math.min(1,i/bands),off=u*side
      const r=Math.sqrt(1-u*u)
      const theta=mix((upper?.31:-.597)+.228*off,sign*1.57,t)
      const ring=i-bands
      const wide=Math.max(0,ring)
      const radius=.073+.0022*cos(3*TAU*t)
      const w=u*(.086+.012*wide)
      const h=r*sin(theta)*(radius+.012*wide)
      const depth=r*cos(theta)*radius
      const point=origin.clone().addScaledVector(tangent,w).addScaledVector(normal,depth).addScaledVector(up,h)
      if(ring>0){
        const x=facialSurface(c,point.z-Z,point.y)
        point.x=mix(point.x,side*(x+apron[ring-1]),smooth(0,4,ring))
      }
      const pigment=dark.clone().lerp(base,clamp(.19+.222*t+.097*sin(1.43*j+i)))
        .lerp(ink,.818*smooth(.62,.049,t))
        .multiplyScalar(.69+.19*cos(2.34*i)+.179*sin(3.47*j))
      m.point(point.x,point.y,point.z,pigment,[head,lid,1-t*t])
      if(i&&j){
        const a=m.p.length/3-1,b=a-1,d=a-segments-1,e=d-1
        if(upper)m.indices.push(e,d,b,b,d,a)
        else m.indices.push(e,b,d,b,a,d)
      }
    }
  }
  surface(c,lidStart,.72,2.38)
  rim(c,side,origin,normal,tangent,up)
}
const ocular=v3(outer(.663,4.036)-.004,4.036,Z+.663)
function brow(c,side){
  const {m,head,pal}=c
  const [,dark,,mark,ink]=pal
  const origin=v3(side*ocular.x,ocular.y,ocular.z),normal=v3(.6931*side,-.046,.7216).normalize()
  const tangent=v3(normal.z,0,-normal.x).normalize()
  orbit(c,side,origin,normal,tangent)
  const path=[
    [.273,4.201,.049,.048],[.348,4.265,.079,.095],[.462,4.273,.071,.147],
    [.537,4.214,.073,.118],[.651,4.168,.064,.092],[.782,4.128,.074,.08],
    [.843,4.067,.053,.105],[.924,4.007,.019,.046],[.978,3.97,.003,.022]
  ]
  const keratin=(x,y,z,s,q,t)=>dark.clone().lerp(mark,clamp(.236+.157*q+.183*noise(48*z,y*24)))
    .lerp(ink,smooth(.057,-.73,q)*.56)
  m.loft(path.map(([k,y,r,h])=>[side*(outer(k,y)-.004),y,Z+k,r,h]),keratin,head,18,5,'z',
    (v,s,q,t)=>{
      const notch=side>0?fall((v.z-3.66+.581*(v.y-4.033))/.033):0
      v.y+=.0097*sin(v.z*55+3*s)+.006*cos(v.z*113-.673*s)-.034*notch
      v.x-=side*.027*notch
    })
  for(let i=0;i<7;i++){
    const k=.48+i*.045
    if(i===3&&side>0)continue
    const y=4.144+.113*fall((k-.4)/.15)
    const r=.021+.015*fall((k-.51)/.086)
    m.oval(side*(outer(k,y)+.044),y,Z+k,r,.034,r*.914,keratin,head,7,5,-.017)
  }
}
function facialDetails(c,side){
  const {m,head,pal}=c
  const [base,dark,belly,,ink]=pal
  const a=side
  // Nasal pit and the breathing rim of the nostril.
  const k=1.744,y=3.913
  const anchor=v3(side*(outer(k,y)+.021),y,Z+k)
  const nasalStart=m.p.length/3
  const normal=v3(.807*side,.463,.374).normalize()
  const r=m.joint(side>0?'narisR':'narisL',anchor.x,anchor.y,anchor.z,head)
  plate(c,anchor,normal,.121,.063,[[-.057,.64],[-.017,1],[.016,.86],[.027,.722],[.024,.609],[.02,.514],[.02,.002]],
    (x,y,z,s,q,t)=>t<.59?dark.clone().lerp(base,.359+.198*q+.128*sin(s*16)):col(0x090806),r,16)
  surface(c,nasalStart,.869,2.724)
  // Pebbled nasals, tapering from the brows across the median ridge.
  for(let j=0;j<20;j++){
    const k=.78+.056*j
    const [,w,,roof]=skullAt(k)
    const r=.031+.018*sin(j*.81)+.004*sin(j*6.32)
    const hump=.013+.008*sin(k*73)
    m.oval(side*w*(.37+.101*sin(j*.371)),roof+hump-.026,Z+k,r,.031,r*1.117,
      base.clone().lerp(dark,.384+.247*cos(19*k)),head,6,4)
  }
  // Infraorbital line, coarse labial plaques and sensory pits above the lip.
  for(let j=0;j<24;j++){
    const k=.612+.057*j
    const [,,edge,roof]=skullAt(k)
    const t=.192+.039*sin(3.43*j)
    const y=mix(edge,roof,t)
    const r=.016+.007*cos(.72*j)
    m.oval(a*(outer(k,y)-.004),y,Z+k,.013,r,r*1.321,
      base.clone().lerp(dark,.432+.292*sin(8*k)),head,6,4)
    if(j%2)m.oval(a*outer(k,y),y-.003,Z+k+.001,.009,.007,.008,ink,head,6,4)
  }
  // The mandibular adductor bulges at the cheek, narrowing at the hinge.
  const arc=[
    [-.18,3.579,.37,.087,.117],[-.061,3.641,.46,.103,.313],
    [.098,3.636,.479,.159,.47],[.26,3.641,.489,.18,.444],
    [.416,3.674,.523,.125,.318],[.526,3.721,.548,.079,.169],[.61,3.773,.526,.012,.029]
  ]
  m.loft(arc.map(([k,y,x,r,h])=>[a*x,y,Z+k,r,h]),(x,y,z,s,q,t)=>{
    const shade=.541+.209*noise(z*7,y*9)+.105*sin(34*z+11*y)
    return base.clone().lerp(dark,shade+.234*cos(14*y+21*z)).lerp(belly,.388*smooth(-.21,-.941,q))
  },(x,y,z)=>[head,c.jaw,smooth(3.7,3.134,y)*.836],16,3,'z',
  (v,s,q,t)=>{v.x+=a*.012*sin(47*v.z+9*v.y+sin(q*14))})
  // Old healed marks interrupt the colour at one side of the muzzle.
  // Small folded auditory opening behind the temporal bar.
  const canal=v3(a*.55,4.027,3.126)
  plate(c,canal,v3(a*.968,.237,-.096).normalize(),.062,.081,
    [[-.065,.621],[-.027,1],[.005,.913],[.018,.697],[.014,.463],[.009,.231],[.005,.003]],
    (x,y,z,s,q,t)=>dark.clone().lerp(ink,smooth(.49,.68,t)).lerp(base,.181*(1-t)),head,11)
  const broad=m.p.length/3

  if(side===1){
    const tones=[.069,.147,.46,.268,.041],height=[-.003,.001,.005,.003,-.002]
    for(let i=0;i<3;i++){
      const N=32
      for(let j=0;j<=N;j++){
        const f=j/N
        const local=.043*sin(i*7.14)
        const z=1.089+.096*i+.232*f+.0095*sin(j*.47)+.012*cos(16*f+i)
        const y=4.061+local-.388*f-.071*i+.009*sin(13.45*f)-.023*i*f
        const r=(.0162+.004*cos(18*f+i))*(.017+pow(sin(PI*f),.64))
        for(let l=0;l<5;l++){
          const k=z+(l-2)*r*.58,h=y+(l-2)*r*.316
          const x=facialSurface(c,k,h)+height[l]
          const colour=dark.clone().lerp(belly,tones[l]+.031*sin(11*k+33*h))
          m.point(side*x,h,Z+k,colour,head)
          if(l&&j){
            const a=m.p.length/3-1,b=a-1,d=a-5,e=d-1
            m.indices.push(e,d,b,b,d,a)
          }
        }
      }
    }
  }
  surface(c,broad,.42,1.73)
}

// The femur, shank and metatarsal keep the common foot-planting contract.
// Their skin, however, runs continuously into the hip and back.
function legs(c){
  const {m,S,torso,limbs}=c
  const [z,y,w,r,bend]=S.hind
  const link=(u,v)=>[Math.hypot(u[1]-v[1],u[2]-v[2]),Math.atan2(v[2]-u[2],u[1]-v[1])]
  for(const side of sides){
    const x=side*w, prefix=side<0?'bl':'br'
    const k=[x*1.104,y*.61,z+y*bend*.71]
    const h=[x*1.10,y*.316,z-y*bend*.478]
    const foot=[x*1.06,r*.34,z+.13*y]
    const hip=m.joint(prefix+'hip',x,y,z,torso)
    const knee=m.joint(prefix+'knee',...k,hip), ankle=m.joint(prefix+'ankle',...h,knee), toes=m.joint(prefix+'toes',...foot,ankle)
    limbs.push({prefix,side,front:false,z,y,dir:1,r,k,h,foot,long:true,
      linkA:link([x,y,z],k),linkB:link(k,h),linkC:link(h,foot),hip,knee,ankle,toes})
  }
}
function coat(c,x,y,z,f){
  const [base,dark,belly,mark,ink]=c.pal
  const grain=noise(16.1*y+4*x,13.964*z-2*x)
  const stain=noise(5.1*y+8*x,4.27*z+1)
  const u=noise(y*1.9+x,(z-.3)*2.1)
  const tail=smooth(-1.6,-5.4,z),shoulder=smooth(.74,2.1,z)
  const p=z*4.93-.196*Math.min(0,z+1.6)**2+y*.65+.851*sin(2.78*y+z*2)+u*1.04+stain*.732
  const band=sin(p)
  const salience=band+.19*cos(2.015*p)+.37*u+.26*grain
  const gradient=smooth(-.571,.463,f+tail*.19+stain*.181)
  const sep=clamp(smooth(.16,.76,salience+.38*f)*gradient+smooth(.57,1.04,f)*.537)
  const bellyMask=smooth(-.23,-.807,f+.066*grain+.106*stain)
  const spot=clamp(1.59*stain+grain*.44-.3)
  let t=base.clone().lerp(dark,clamp(.17+sep*.87+.309*u+.23*spot))
  t.lerp(ink,.66*smooth(.412,1.012,salience)*gradient)
   .lerp(mark,.408*smooth(-.183,-.763,band)*gradient*clamp(1.36-abs(f)))
   .lerp(belly,.862*bellyMask)
  t.lerp(dark,.216*spot*smooth(1,.15,abs(f)))
  return t.multiplyScalar(.937+.251*stain+.251*grain+.067*sin(33*z+y*5)*shoulder)
}
function legColour(c,x,y,z){
  const [base,dark,belly,,ink]=c.pal
  const grain=noise(13.13*z+3.46*x,17.41*y)
  const shade=noise(4.197*y,6.15*z+2.36*x)
  const bar=sin(z*8.46+2.2*sin(2.83*y)+y*6.831+shade*1.45)
  const low=smooth(2.481,.391,y),inner=smooth(.661,.33,abs(x))
  const t=base.clone().lerp(dark,.233+.302*low+.21*shade+.29*smooth(.018,.831,bar))
  t.lerp(belly,.451*inner).lerp(ink,.49*smooth(.26,.64,low)*smooth(.21,.57,shade))
  return t.multiplyScalar(.855+.15*grain+.102*shade+.071*sin(62*y+6*x)-.275*inner)
}
const legSections=[
  [.029,.729,-.18,.019,.03],[.084,.729,-.171,.239,.31],
  [.19,.723,-.231,.272,.39],[.292,.724,-.325,.243,.328],
  [.47,.729,-.59,.189,.276],[.66,.745,-.831,.174,.262],
  [.834,.76,-1.007,.196,.231],[1.005,.78,-1.037,.235,.259],
  [1.124,.788,-.947,.24,.315],[1.271,.797,-.793,.276,.416],
  [1.479,.813,-.474,.352,.522],[1.69,.815,-.167,.357,.523],
  [1.89,.817,-.036,.357,.462],[2.124,.842,-.061,.406,.541],
  [2.361,.852,-.222,.453,.746],[2.65,.83,-.443,.502,.876],
  [2.89,.788,-.561,.577,.939],[3.212,.741,-.671,.586,.94],
  [3.434,.69,-.773,.556,.847],[3.652,.636,-.817,.447,.72],
  [3.794,.547,-.872,.249,.51],[3.832,.41,-.94,.061,.14]
]
function legAt(y){
  if(y<.03||y>3.83)return null
  return dimensionsAt(legSections,y)
}
function sectionAt(sections,z){
  if(z<sections[0][0]||z>sections[sections.length-1][0])return null
  return dimensionsAt(sections,z)
}
// Smooth union distance for a rib cage and an articulated pair of legs.
// Separate ellipses let the gut hang low while the back remains muscular.
function sectionField(x,y,z,axial,leg,meta=null){
  let trunk=20,thigh=20
  const u=abs(x)
  if(axial){
    const [,mid,w,h]=axial,f=(y-mid)/h
    trunk=(sqrt((u/w)**2+f*f)-1)*Math.min(w,h)
    if(trunk<.19){
      const neck=smooth(1.35,2.4,z)
      const ridge=fall(x/.149)*smooth(.43,.934,f)*smooth(-6.37,-2.613,z)
      const hamstring=.053*spot((f+.237)/.18,(z+2.417)/1.266)
      const breastbone=.084*spot((f+.29)/.42,(z-1.42-.526*f)/.43)
      const arch=.047*spot((f-.34)/.177,(z-1.56-.168*f)/.472)
      const flank=.036*spot((f+.35)/.097,(z-.468)/1.184)
      const shoulder=.089*spot((f+.168)/.334,(z-1.489+.22*f)/.262)
      const ribbed=.015*cos(19*z+4.2*f-1.4*f*f)*spot((z-.79)/.831,(f-.159)/.466)
      const fold=sin(28*z+6.6*f+1.23*sin(4*f))
      const neckFlex=neck*(.026*fold-.038*fall((f+.477)/.13)+.043*fall((f-.353)/.2))
      const gullet=neck*.112*fall(x/.236)*smooth(-.375,-.873,f)
      trunk-=(.052+.034*fall(((z+.112)% .153-.076)/.047))*ridge+hamstring+shoulder+ribbed+neckFlex+gullet+breastbone-flank+arch
    }
  }
  if(leg&&z> -1.98&&z<.972){
    const [,cross,axis,w,h]=leg,t=(z-axis)/h
    thigh=(sqrt(((u-cross)/w)**2+t*t)-1)*Math.min(w,h)
    if(thigh<.165){
      const tendon=fall((t+.824)/.21)*fall((y-1.154)/.374)
      const calf=spot((t-.237)/.38,(y-1.417)/.376)
      const gluteus=spot((t+.316)/.37,(y-3.097)/.367)
      const quad=spot((t-.434)/.327,(y-2.615)/.591)
      const crease=fall((t-.14-.277*(y-2.441))/.138)*fall((y-2.731)/.56)
      const fillet=spot((t+.488)/.196,(y-2.623)/.441)
      const folds=.018*sin(y*39-4*t)*fall((y-1.863)/.214)
      thigh-=.036*tendon+.041*calf+.049*gluteus+.066*quad-.048*crease+.031*fillet+folds
    }
  }
  // Tuck the belly behind the legs. A narrow negative space underneath
  // the sockets keeps the free knees independent throughout a long stride.
  const tuck=mix(.166,-.713,smooth(2.214,2.861,y))
  const gap=Math.max(0,.162-abs(trunk-(tuck-thigh)))
  trunk=Math.max(trunk,tuck-thigh)+gap*gap/(.162*4)
  const K=mix(.034,.244,smooth(2.273,3.368,y))
  const h=clamp(.5+(trunk-thigh)*.5/K)
  if(meta){
    const relaxed=smooth(-.696,.711,trunk-thigh)*smooth(.067,.369,u)*smooth(.972,.429,z)*smooth(-1.98,-1.47,z)
    meta.weight=mix(h,relaxed,smooth(1.901,2.293,y))
    meta.leg=h
    meta.bend=4*h*(1-h)
  }
  return mix(trunk,thigh,h)-K*h*(1-h)
}
function bodyVertex(c,x,y,z){
  const {m,S,limbs,bodyWeights}=c
  const axial=sectionAt(S.body,z), leg=legAt(y),meta={}
  sectionField(x,y,z,axial,leg,meta)
  const f=axial?clamp((y-axial[1])/axial[3],-1,1):0, L=limbs[x<0?0:1]
  const coatT=coat(c,x,y,z,f),legT=legColour(c,x,y,z)
  const colour=coatT.lerp(legT,meta.leg*smooth(3.772,2.472,y))
  colour.multiplyScalar(1-meta.bend*(.14+.197*smooth(3.263,1.982,y)))
  const shoulder=smooth(1.51,2.654,z)*smooth(3.211,2.715,y)
  const ventral=smooth(2.86,1.989,y)*smooth(.838,.337,abs(x))*smooth(1.035,-.086,z)
  colour.multiplyScalar(1-.51*ventral)
  const ridge=.0132*noise(17*z+6*x,12.76*y+.15*x)+.011*noise(9*z,7.86*y-.17*x)
  const muscles=.011*sin(43*z+13.76*y+2.13*sin(6.411*x))*(.21+.68*shoulder)
  const rib=(ridge+muscles)*smooth(-7.12,-4.973,z)
  x+=rib*clamp(x*1.6,-1,1)
  y+=rib*f
  const w=bodyWeights(x,y,z)
  let joints=w
  if(meta.weight>0){
    if(y>1.41){
      const thigh=meta.weight*smooth(3.608,2.219,y)
      const calf=smooth(2.269,1.529,y)
      m.point(x,y,z,colour,[c.torso,L.hip,thigh])
      const offset=m.weights.length-4
      m.bones[offset+2]=L.knee
      m.weights[offset+1]=thigh*(1-calf)
      m.weights[offset+2]=thigh*calf
      return
    }else if(y>.403)joints=[L.knee,L.ankle,smooth(1.253,.804,y)]
    else joints=[L.ankle,L.toes,smooth(.411,.18,y)]
  }else if(z>-.537&&z<1.346){
    const t=smooth(-.537,.155,z)*smooth(1.346,.733,z)*smooth(3.71,2.261,y)
    joints=[c.torso,m.byName.ribs,t]
  }
  m.point(x,y,z,colour,joints)
}
// Surface nets on a small, transient grid. Every edge crossing contributes
// one quad shared by its four neighbouring cells. Only the skinned mesh remains.
function trunk(c){
  const m=c.m,step=.088,N=39,M=54,K=125,H=N*M
  const dist=new Float32Array(H*K),points=new Int32Array(H*K)
  const lx=-1.67,ly=-.042,lz=-7.302
  const leg=Array.from({length:M},(_,j)=>legAt(ly+step*j))
  m.joint('ribs',0,3.13,.572,c.torso)
  for(let k=0;k<K;k++){
    const z=lz+step*k,axial=sectionAt(c.S.body,z)
    for(let j=0;j<M;j++){
      const y=ly+step*j
      for(let i=0;i<N;i++)dist[i+j*N+k*H]=sectionField(lx+step*i,y,z,axial,leg[j])
    }
  }
  const corner=[0,1,N,N+1,H,H+1,H+N,H+N+1]
  const stride=[1,N,H]
  const faces=(p,u,v,flip)=>{
    const a=points[p],b=points[p-u],d=points[p-v],e=points[p-u-v]
    if(flip)m.indices.push(a,d,b,b,d,e)
    else m.indices.push(a,b,d,b,e,d)
  }
  for(let k=0;k<K-1;k++)for(let j=0;j<M-1;j++)for(let i=0;i<N-1;i++){
    const p=i+j*N+k*H,isIn=dist[p]<0
    let mask=0
    for(let a=0;a<8;a++)if(dist[p+corner[a]]<0)mask|=1<<a
    if(mask===255||mask===0)continue
    let x=0,y=0,z=0,count=0
    for(let a=0;a<8;a++)for(let dim=0;dim<3;dim++){
      if(a&(1<<dim))continue
      const u=p+corner[a],v=u+stride[dim]
      if((dist[u]<0)===(dist[v]<0))continue
      const f=clamp(dist[u]/(dist[u]-dist[v]))
      x+=dim===0?f:a&1
      y+=dim===1?f:(a>>1)&1
      z+=dim===2?f:(a>>2)&1
      count++
    }
    points[p]=m.p.length/3
    bodyVertex(c,lx+step*(i+x/count),ly+step*(j+y/count),lz+step*(k+z/count))
    if(isIn!==(dist[p+1]<0))faces(p,N,H,!isIn)
    if(isIn!==(dist[p+N]<0))faces(p,H,1,!isIn)
    if(isIn!==(dist[p+H]<0))faces(p,1,N,!isIn)
  }
}

const clawColour=(x,y,z,s,t,f)=>hexMix(0x282320,0x80684c,smooth(.21,.98,f))
  .multiplyScalar(.83+.274*t+.179*cos(13.13*s+.157*t+1.317*f))
function feet(c,limb){
  const {m,pal}=c
  const [base,dark,,,ink]=pal
  const {side,toes,foot,prefix,ankle}=limb
  const [fx,fy,fz]=foot
  const toeColour=(x,y,z,s,q,t)=>{
    const band=smooth(.227,.876,cos(74*t+1.5*sin(6.6*t)+.931*s))
    return dark.clone().lerp(base,clamp(.373+band*.271+.167*noise(13.1*z,x*8)))
      .lerp(ink,smooth(.39,-.75,q)*.616).multiplyScalar(.79+.316*band)
  }
  m.oval(fx,fy*.783,fz+.129,.376,.159,.372,toeColour,toes,12,8)
  for(let i=-1;i<=1;i++){
    const len=i===0?1.06:(side===i?.841:.785)
    const w=i===0?1:.86
    const baseZ=fz+.083
    const x=t=>fx+side*.017*t+i*(.118+.327*t)
    const joint=m.joint(prefix+'digit'+(i+1),x(.579),.113,baseZ+len*.579,toes)
    const point=(t,y,r,h)=>[x(t),y,baseZ+len*t,r*w,h*w]
    m.loft([point(-.19,.176,.107,.116),point(.047,.154,.166,.146),
      point(.273,.134,.172,.13),point(.46,.106,.133,.102),
      point(.598,.125,.141,.124),point(.761,.091,.102,.093),
      point(.839,.101,.117,.099),point(.914,.095,.089,.084),point(.941,.087,.014,.028)],
      toeColour,(x,y,z)=>[toes,joint,smooth(.416,.807,(z-baseZ)/len)],11,2,'z',
      (v,s,q,t)=>{
        v.y+=.009*cos(64*t-.51*s)
        if(v.y<.021)v.y=.014+.79*v.y
      })
    const start=m.p.length/3
    m.loft([point(.778,.121,.063,.071),point(.906,.118,.089,.094),
      point(1.038,.116,.067,.067),point(1.122,.096,.041,.046),
      point(1.229,.029,.006,.008)],clawColour,joint,9,2,'z')
    surface(c,start,.19,1.3)
  }
  // Vestigial hallux, suspended above the ground.
  m.loft([[fx-side*.126,.578,-.62,.056,.084],[fx-side*.192,.489,-.691,.089,.078],
    [fx-side*.239,.371,-.776,.046,.048]],toeColour,ankle,8,2)
  const start=m.p.length/3
  m.thorn([fx-side*.236,.401,-.749],[fx-side*.261,.274,-.85],.053,clawColour,ankle,[0,-.002,-.038],8)
  surface(c,start,.27,1.2)
}
function forelimb(c,s){
  const {m,pal,torso}=c,[base,dark,belly]=pal
  const side=s<0?'L':'R'
  const upper=m.joint('arm'+side,.884*s,2.669,1.478,torso)
  const elbow=m.joint('elbow'+side,1.003*s,2.164,1.308,upper)
  const wrist=m.joint('wrist'+side,.922*s,2.031,1.749,elbow)
  const path=[
    [.69,2.971,1.49,.114,.139],[.801,2.818,1.514,.169,.193],
    [.922,2.646,1.477,.178,.204],[.979,2.476,1.387,.161,.183],
    [.995,2.257,1.315,.138,.136],[1.005,2.158,1.337,.121,.118],
    [1.01,2.07,1.491,.115,.126],[.986,2.045,1.626,.094,.1],
    [.938,2.049,1.739,.066,.081],[.918,2.081,1.841,.071,.069],
    [.89,2.04,1.907,.044,.071],[.89,2.01,1.934,.01,.024]
  ]
  const armColour=(x,y,z,u,q,t)=>{
    const front=.154*noise(9.3*z,7.821*y)
    return base.clone().lerp(dark,clamp(.436+front+.138*sin(17.434*y+z*14.317)))
      .lerp(belly,.242*smooth(.37,-.92,q))
  }
  m.loft(path.map(([x,...rest])=>[x*s,...rest]),armColour,
    (x,y,z,u,q,t)=>t<.28?[torso,upper,smooth(.061,.244,t)]:t<.658?
      [upper,elbow,smooth(.338,.548,t)]:[elbow,wrist,smooth(.659,.819,t)],15,3)
  for(const i of [-1,1]){
    const long=i===1
    const x=.888*s+.042*i*s
    const end=long?1.991:1.946
    m.loft([[x,2.084,1.842,.042,.053],[x,2.044,1.923,.052,.044],
      [x+i*.017*s,1.974,end,.045,.043],[x+i*.032*s,1.881,end+.035,.038,.034]],
      armColour,wrist,8,2)
    const start=m.p.length/3
    const root=x+i*.029*s
    m.loft([[root,1.943,end+.025,.031,.029],[root,1.872,end+.036,.049,.043],
      [root,1.779,end+.003,.038,.028],[root-s*.016,1.748,end-.044,.021,.015],
      [root-s*.03,long?1.709:1.732,end-.122,.002,.003]],clawColour,wrist,8,2)
    surface(c,start,.232,1.476)
  }
}
function neckFolds(c){
  const {m,neck,jaw,pal}=c
  const [base,dark,belly]=pal
  // The throat membrane stretches between the neck and vibrating mandible.
  const bag=m.joint('gular',0,2.848,2.67,neck)
  m.loft([[0,2.236,1.812,.246,.089],[0,2.309,2.045,.313,.211],
    [0,2.519,2.323,.34,.298],[0,2.745,2.612,.397,.318],
    [0,2.909,2.941,.398,.231],[0,3.124,3.277,.383,.226],
    [0,3.195,3.581,.276,.134],[0,3.232,3.763,.085,.081]],
    (x,y,z,s,q,t)=>belly.clone().lerp(base,.533+.098*cos(21*x+8*y)+.119*noise(15*x,6.11*z))
      .lerp(dark,.25+.181*sin(51*x+8*z+.69*sin(7*z))),
    (x,y,z)=>z<2.591?[neck,bag,smooth(1.91,2.591,z)]:[bag,jaw,smooth(2.591,3.476,z)],21,4,'z',
    (v,s,q,t)=>{v.y+=.018*sin(v.x*52+6.05*t)*q+.013*cos(46*t+2*sin(6*q))})
}
function spine(c){
  const {m,S,pal,bodyWeights}=c,[base,dark]=pal
  const rng=rand(2163)
  for(let i=0;i<52;i++){
    const z=-5.543+.153*i
    const [,y,w,h]=dimensionsAt(S.body,z)
    const size=.04+.039*rng()
    const peak=y+h+.04*smooth(-6.37,-2.613,z)
    const dx=.025*(rng()-.5)
    const t=dark.clone().lerp(base,.41*rng())
    m.oval(dx,peak-.017,z,.79*size,size*.74,size*1.63,t,bodyWeights,6,4,.013)
  }
}
function surface(c,first,strength,freq){
  c.extra.coats.push([first,c.m.p.length/3,strength,freq])
}
export function sculpt(c){
  const {m,extra}=c
  extra.coats=[]
  legs(c)
  trunk(c)
  for(const limb of c.limbs)feet(c,limb)
  for(const s of sides)forelimb(c,s)
  spine(c)
  neckFolds(c)
  const face=m.p.length/3
  const web=sculptJaws(c)
  surface(c,face,.94,1.43)
  surface(c,web,.17,2.62)
  const dental=m.p.length/3
  const tongue=mouth(c)
  surface(c,dental,.067,2.33)
  surface(c,tongue,.226,3.58)
  for(const s of sides){brow(c,s);facialDetails(c,s)}
  moisture(c)
  extra.coats.push(...extra.inner)
  delete extra.inner
  const n=m.p.length/3
  extra.skinStrength=new Float32Array(n).fill(1)
  extra.skinFrequency=new Float32Array(n).fill(1.07)
  for(const [a,b,x,y] of extra.coats){
    extra.skinStrength.fill(x,a,b)
    extra.skinFrequency.fill(y,a,b)
  }
  delete extra.coats
  delete extra.faceStart
}

// Sample the actual footprint after the stride, then flex the femur and
// shank, preserving the angle of the metatarsal. Long toes follow the local
// surface even on slopes steeper than the body's lean limit.
function placeOnSlope(d,limb,run,lift){
  const {rig:r,mesh}=d,{prefix:k,linkA:[A,a],linkB:[B,b],linkC:[C,c]}=limb
  const hip=r[k+'hip'],knee=r[k+'knee'],ankle=r[k+'ankle'],toes=r[k+'toes']
  const q=a-hip.rotation.x,u=b-hip.rotation.x-knee.rotation.x
  const v=c-hip.rotation.x-knee.rotation.x-ankle.rotation.x
  const y=A*cos(q)+B*cos(u),z=A*sin(q)+B*sin(u)
  const footZ=limb.z+z+C*sin(v), scale=mesh.scale.x
  const p=d.footProbe??=v3()
  const sample=(x,dz)=>{
    p.set(limb.foot[0]+x,0,footZ+dz).applyQuaternion(mesh.quaternion)
    const world=height(mesh.position.x+p.x*scale,mesh.position.z+p.z*scale)
    return ((world-mesh.position.y)/scale-p.y)*cos(d.terrainPitch)*cos(d.terrainRoll)
  }
  const pad=sample(0,-.07),tip=sample(0,1.12)
  const pitch=clamp(Math.atan2(pad-tip,1.19),-.43,.43)
  const bank=clamp(Math.atan2(sample(.41,.44)-sample(-.41,.44),.82),-.41,.41)
  const active=1-d.down
  toes.rotation.x+=pitch*active
  toes.rotation.z=bank*active
  const home=r.torso.position.y-C*cos(v)-limb.foot[1]
  const rise=pad-.07*Math.tan(pitch)+lift*limb.y*(.121+.144*run)
  const target=y-clamp(rise-(home-y),-.48,.55)*active
  const D=clamp(Math.hypot(target,z),abs(A-B)+.001,A+B-.001)
  const theta=Math.atan2(z,target)
  const dq=q-theta-Math.acos(clamp((A*A+D*D-B*B)/(2*A*D),-1,1))
  const du=u-theta+Math.acos(clamp((B*B+D*D-A*A)/(2*B*D),-1,1))
  hip.rotation.x+=dq
  knee.rotation.x+=du-dq
  ankle.rotation.x-=du
}

const axes=[v3(.7216,0,.6931).normalize(),v3(.7216,0,-.6931).normalize()]
function follow(d,key,to,hz,dt){
  return d[key]=damp(d[key]??to,to,hz,dt)
}
export function animate(d,a,time,dt,preview){
  if(d.finaleProps){
    d.finaleProps.mist.visible=d.finaleProps.silhouette.visible=false
    d.mesh.renderOrder=d.finaleProps.order
  }
  const rig=d.rig
  const down=d.down, awake=1-down, id=a.id||1
  const speed=a.speed/(a.size||1)
  const t=time+.47*id, rush=smooth(2.4,8.1,speed),moving=d.walk*awake
  const phase=d.phase*TAU
  const alert=follow(d,'attention',['charge','stalk','alert'].includes(a.state)?1:0,6.94,dt)
  const hunt=follow(d,'hunting',a.state==='stalk'?1:0,6.47,dt)*awake
  const charge=follow(d,'attack',a.state==='charge'?1:0,9.92,dt)*awake
  const relax=follow(d,'sniff',a.state==='graze'?1:0,3.8,dt)*awake
  const strike=clamp(a.strike||0)
  if(strike>.986||strike<.01)d.clampedBite=strike>.986
  const returning=a.state==='recover'||d.clampedBite
  const pull=returning?0:smooth(.188,.596,strike)*(1-smooth(.599,.921,strike))
  const bite=returning?smooth(.129,.931,strike):smooth(.59,.986,strike)
  const snap=returning?bite:smooth(.876,1,strike)
  const call=clamp(a.call||0)
  const roar=follow(d,'bellow',smooth(.021,.5,call),call>.49?14:7.6,dt)*(1-bite)*awake
  const pant=.5+.5*sin(1.841*t+.18*sin(3.71*t)+rush*.361*sin(4.281*t))
  const tremor=sin(t*34.7)+.561*sin(t*24.8)
  const sway=sin(phase), weight=cos(phase*2)
  const probe=relax*pow(.5+.5*sin(.846*t),4)
  const sniff=probe*sin(11*t)
  const still=smooth(.76,.11,moving)*(1-alert)*awake
  // The head counter-rotates against the shoulder swing. When walking, the
  // gaze stays on its target rather than following the gait cycle exactly.
  rig.torso.rotation.x+=(-.021*roar+.037*bite-.016*pull+.012*rush)
  rig.torso.rotation.z*=.621
  rig.ribs.scale.set(1+.033*pant+.027*roar,1+.034*pant+.025*roar,1)
  rig.gular.scale.set(1+.038*pant+.094*roar+.012*roar*tremor,1+.023*pant+.072*roar,1)
  const aim=mix(.073,.159,hunt)+.176*charge+.137*probe+.451*down
  const headPitch=aim+.019*sin(2.28*t)*awake-.202*roar+
    moving*(.031+.015*rush)*weight-.217*pull
  const hold=.084*sin(.814*t)+.047*cos(.598*t)
  const look=hold*still-.042*roar*sin(5.2*t)+.117*(a.lean||0)
  rig.neck.rotation.set(mix(headPitch,.55,bite),look+.008*sway*moving,
    .034*still*sin(.618*t)-.082*bite+.037*roar)
  rig.head.rotation.set(
    mix(-.018*awake-.092*charge+.071*probe+.028*sniff-.126*roar+.018*roar*tremor-.11*pull+
        .153*down-.023*moving*cos(phase*2-.871)+.026*sin(1.7*t),-.157,bite),
    .172*sin(.591*t)*still+.03*roar*sin(9.8*t)-.028*charge*cos(.88*t)+.045*bite,
    .085*still*sin(.832*t)+.036*alert*sin(1.391*t)+.023*roar*tremor-.134*down)
  const inhale=-.027+.031*pant+.017*sniff+.023*moving
  const gape=clamp(inhale+.323*charge+.076*hunt+.68*roar+.018*roar*tremor+
    .415*pull+.174*bite+.156*down-.015*alert,-.027,.827)
  rig.jaw.rotation.x=mix(gape,.007,snap)
  rig.tongue.rotation.x=-.179*rig.jaw.rotation.x+.024*roar*tremor
  rig.tongueTip.rotation.x=-.066*roar-.039*charge+.082*roar*sin(16*t-.281)
  rig.tongueTip.rotation.y=.125*roar*cos(9.3*t)
  // Tip the sternum down before the feet are planted. When feeding, a
  // short lateral wrench and a delayed tongue motion follow each bite.
  const feed=a.state==='graze'?smooth(.08,1.43,a.age||0)*(1-smooth(5.4,7.31,a.age||0)):0
  const lean=follow(d,'feeding',feed,9.8,dt)*(1-roar)*awake*(preview?1:.77)
  if(lean>0){
    const chew=.5+.5*sin(t*5.31+.47*sin(2.51*t))
    rig.torso.rotation.x+=.162*lean
    rig.neck.rotation.x=mix(rig.neck.rotation.x,.559+.05*chew,lean)
    rig.neck.rotation.y+=.078*sin(2.61*t)*lean
    rig.head.rotation.x=mix(rig.head.rotation.x,.443+.047*sin(4.4*t),lean)
    rig.head.rotation.z+=.13*lean*cos(4.39*t)
    rig.jaw.rotation.x=mix(rig.jaw.rotation.x,.009+.216*chew,lean)
    rig.tongue.rotation.x+=.051*lean*cos(5.31*t)
  }
  // Tail lag and forelimb follow-through give mass to the lunge and recovery.
  const balance=1-.674*rush
  rig.tail.rotation.y=rig.tail.rotation.y*.527*balance+.054*moving*sway-.093*pull
  rig.tip.rotation.y=rig.tip.rotation.y*.616*balance+.046*moving*sin(phase-.76)
  rig.end.rotation.y=rig.end.rotation.y*.582*balance+.065*moving*sin(phase-1.42)
  rig.tail.rotation.x=.021+.029*sin(.892*t)+.044*rush-.056*roar+.034*bite
  rig.tip.rotation.x=.046*sin(.795*t-.818)-.019
  rig.end.rotation.x=.062*sin(1.08*t-1.69)+.016
  // Look first, then turn the weight of the head. A short hold separates
  // the quick neck contraction from a second breath through the nostrils.
  const scan=(a.age||0)%5.92
  const side=1-2*hunt
  const watch=alert*awake*(1-charge)*(1-roar)*(1-bite)
  const focus=smooth(.151,.268,scan)*(1-smooth(.97,1.267,scan))*watch
  const jerk=smooth(.204,.285,scan)*(1-smooth(.285,.418,scan))*watch
  const breath=smooth(1.093,1.289,scan)*(1-smooth(1.294,1.644,scan))*watch
  const search=(smooth(.018,.122,scan)-smooth(.151,.237,scan))*watch
  const flinch=(smooth(1.375,1.46,scan)-smooth(1.461,1.674,scan))*watch
  const tight=focus+.362*jerk
  // Lower the snout toward a human eye line. The sideways cant lets the
  // nearer eye clear the width of the premaxilla even at very close range.
  // Track only the last position this animal detected. A hillside changes
  // both the elevation of that point and how far the neck should incline.
  let inclination=1
  if(watch>.01&&a._known>0&&a._last){
    const scale=a.size||1,grade=d.terrainPitch||0
    const longitudinal=3.63*cos(grade)+3.86*sin(grade)
    const vertical=3.86*cos(grade)-3.63*sin(grade)
    const dx=a._last.x-a.x,dz=a._last.z-a.z
    const range=Math.max(2.84,Math.hypot(dx,dz)-longitudinal*scale)
    const drop=a.y+vertical*scale-height(a._last.x,a._last.z)-1.65
    inclination=clamp((Math.atan2(drop,range)-grade-.078-.061*hunt)/.43,-.533,1.08)
  }
  const pitch=follow(d,'eyeLine',inclination,11,dt)
  const bow=watch*follow(d,'inspect',smooth(.031,.39,scan)*(1-smooth(1.076,1.946,scan)),16,dt)
  rig.neck.rotation.x+=(.029+.026*pitch)*tight+.018*breath+pitch*(.146*bow+.052*watch)
  rig.neck.rotation.y+=side*(.068*search-.046*jerk+.018*flinch)
  rig.head.rotation.x+=(.024+.037*pitch)*tight-.091*jerk+.033*flinch+pitch*(.121*bow+.039*watch)
  rig.head.rotation.y+=side*(.096*search+.038*jerk-.062*flinch-.217*focus-.077*bow)
  rig.head.rotation.z+=side*(.139*tight-.034*breath-.043*flinch)
  rig.jaw.rotation.x+=.036*focus+.066*breath+.017*flinch
  rig.gular.scale.y+=.072*breath+.016*jerk
  rig.gular.scale.x+=.038*breath
  rig.tongueTip.rotation.x-=.073*breath
  const blinkWindow=(t+12)%4.63
  const wink=clamp(smooth(.0,.046,blinkWindow)*smooth(.214,.073,blinkWindow)*(1-focus)+down+.32*roar+.586*snap)
  // Remove trunk sway from the planted foot targets. The skin over the
  // pelvis follows the chest while the heels remain attached to the ground.
  const unroll=(d.unroll??=rig.torso.quaternion.clone()).copy(rig.torso.quaternion).invert()
  for(let i=0;i<2;i++){
    const s=i?1:-1,q=i?'R':'L',prefix=i?'br':'bl'
    const twitch=i?.088+.085*flinch:.032*breath
    rig['lid'+q].quaternion.setFromAxisAngle(axes[i],.714*clamp(wink+twitch*(1-wink)))
    rig['lower'+q].quaternion.setFromAxisAngle(axes[i],-.367*clamp(wink+.05*flinch))
    rig['eye'+q].rotation.set(.096*charge+.027*sin(.83*t)+.104*watch-.049*tight,
      s*(.093*still-.144*alert)+side*.189*focus+.039*sin(2.97*t)*(1-focus)-side*(.213*search+.028*jerk),0)
    rig['naris'+q].scale.y=1+.192*sniff+.114*pant+.17*roar+.245*breath-.043*jerk
    rig['arm'+q].rotation.set(.219*moving*s*sway+.059*sin(t*1.76)-.352*pull+.154*bite-.173*roar,
      -.123*s*charge,s*(.062+.216*roar+.069*pull+.145*bite+.092*moving*cos(phase)))
    rig['elbow'+q].rotation.x=-.186*roar+.157*charge+.166*s*moving*sin(phase-.571)+.021*sin(2.14*t)
    rig['wrist'+q].rotation.x=.317*roar-.126*charge+.17*pull+.063*cos(.69*t)+.148*s*moving*sin(phase-1.2)
    const running=smooth(.5,2.4,speed/(d.spec.size*d.spec.hind[1]))
    const p=(d.phase+i*.5)%1,plant=mix(.635,.45,running)
    const roll=sin(PI*clamp((p-plant)/(1-plant)))*moving
    rig[prefix+'toes'].rotation.z=0
    if(!preview&&a.state!=='fallen')placeOnSlope(d,d.limbs[i],running,roll)
    const hip=rig[prefix+'hip']
    hip.position.set(s*d.spec.hind[2],0,d.spec.hind[0]).applyQuaternion(unroll)
    hip.rotation.y=0
    hip.quaternion.premultiply(unroll)
    rig[prefix+'toes'].rotation.x-=roll*(.432-.216*rush)
    for(let j=0;j<3;j++){
      rig[prefix+'digit'+j].rotation.x=roll*(.068+.029*j)
      rig[prefix+'digit'+j].rotation.y=(j-1)*(.113*roll-.032)
    }
  }
  rig.blknee.rotation.z=rig.brknee.rotation.z=0
  rig.torso.position.x=0
  if(a.state==='fallen'){
    // Let the pelvis settle against the outer thigh while the neck and tail
    // fold into the plane of the ground, independent of the side of the fall.
    const side=a.id%2===0?-1:1, z=smooth(.076,.963,a.age)
    const land=smooth(.4,.96,a.age), twist=side*land
    // Express the clearance in local coordinates before pose() rolls the rig.
    const turn=side*z*(1.59+.109*sin(PI*z))
    const lift=.185*(1-clamp(1-z/.408)**2)+.31*smooth(.462,.823,z)
    rig.torso.position.x=sin(turn)*lift
    rig.torso.position.y+=cos(turn)*lift
    rig.neck.rotation.y=mix(rig.neck.rotation.y,-side*.543,land)
    rig.head.rotation.y=mix(rig.head.rotation.y,side*.24,land)
    rig.head.rotation.z=mix(rig.head.rotation.z,-side*.054,land)
    rig.tail.rotation.y=mix(rig.tail.rotation.y,side*.477,land)
    rig.tip.rotation.y=mix(rig.tip.rotation.y,-side*.295,land)
    rig.end.rotation.y=mix(rig.end.rotation.y,-side*.106,land)
    rig['arm'+(side===1?'L':'R')].rotation.z-=.45*twist
    rig.jaw.rotation.x-=.081*land
    const curl=smooth(.496,.923,a.age)
    for(const sign of sides){
      const free=sign===side,key=sign===1?'br':'bl'
      rig[key+'hip'].rotation.x=mix(rig[key+'hip'].rotation.x,free?.537:.106,curl)
      rig[key+'knee'].rotation.x=mix(rig[key+'knee'].rotation.x,free?-.41:-.105,curl)
      rig[key+'ankle'].rotation.x=mix(rig[key+'ankle'].rotation.x,free?.532:.133,curl)
      rig[key+'toes'].rotation.x=mix(rig[key+'toes'].rotation.x,free?.21:.128,curl)
      rig[key+'knee'].rotation.z=twist*(free?-.646:.08+.031*sin(PI*land))
    }
  }
}

// Keep the shared air, lighting and hide shaders. A dedicated variant adds
// a thin water film and glints to living tissue without touching other species.
const finishes=new WeakMap()
export function material(source){
  if(!source?.isMeshStandardMaterial)return source
  if(finishes.has(source))return finishes.get(source)
  const mat=source.clone()
  mat.customProgramCacheKey=()=>source.customProgramCacheKey()+'-rex'
  mat.onBeforeCompile=(shader,renderer)=>{
    source.onBeforeCompile(shader,renderer)
    if(!shader.fragmentShader.includes('vDermis'))return
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        // Furrow and raised edges of the old break through the brow. Local
        // bind-space placement continues across the crests and both lids.
        float faceSkin=smoothstep(.33,.73,skinRatio)*smoothstep(3.21,3.57,vBind.z);
        vec2 orbit=vec2(vBind.z-3.66,vBind.y-4.033);
        float socket=1.-smoothstep(.06,.388,length(orbit*vec2(.81,1.12)));
        float sideMask=smoothstep(.228,.415,vBind.x);
        float fadeCut=smoothstep(-.381,-.236,orbit.y)*(1.-smoothstep(.234,.387,orbit.y))*sideMask*faceSkin;
        float scar=orbit.x+.581*orbit.y+.0042*sin(orbit.y*28.)+.0021*cos(orbit.y*54.)+.0027*(s.g-.48);
        float lip=.0089+.0017*cos(107.*orbit.y)+.0023*(broad.b-.5);
        float spur=abs(scar-.087*(orbit.y+.21)-max(0.,-.153-orbit.y)*.482);
        float damage=min(abs(scar),.0008+spur*1.72)/lip;
        float raised=fadeCut*(1.-smoothstep(.43,1.52,abs(damage-1.37)));
        float gouge=fadeCut*(1.-smoothstep(.27,1.26,damage));
        float bruiseMask=fadeCut*(1.-smoothstep(.014,.073,abs(scar)));
        float flecks=smoothstep(.42,.69,broad.b+.064*sin(15.*vBind.z));
        float wash=faceSkin*(.583*socket+.172*flecks+.119*bruiseMask);
        diffuseColor.rgb*=max(.22,1.-wash);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.161,.122,.089)*(1.14-.266*s.r),raised*.744);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.053,.026,.018),gouge*.666);
        roughnessFactor=mix(roughnessFactor,.645,raised);
        float glass=1.-smoothstep(.003,.01,vDermis.x);
        float thread=smoothstep(5.5,5.9,vDermis.y);
        float ivory=1.-smoothstep(.002,.006,abs(vDermis.x-.067));
        float tissue=smoothstep(2.74,3.088,vBind.z)*smoothstep(.104,.154,vDermis.x)*(1.-smoothstep(.24,.315,vDermis.x));
        float innerMouth=1.-smoothstep(.06,.14,abs(vDermis.y-4.81));
        float wet=max(.253*tissue*(1.-innerMouth),max(glass,thread));
        float ripple=sin(vBind.z*152.+3.7*sin(vBind.x*48.+vBind.y*66.));
        float stria=sin(167.*(vBind.x+vBind.z)+1.2*sin(24.*vBind.y));
        diffuseColor.rgb*=1.+.037*ivory*stria+.149*tissue*(s.b-.54+.17*ripple);
        roughnessFactor=mix(roughnessFactor,.24+.054*stria,ivory);
        roughnessFactor=mix(roughnessFactor,.26+.085*(hide-.53),tissue);
        roughnessFactor=mix(roughnessFactor,.143,max(glass,thread));
      `)
      .replace('plumage(vDermis,',`
        relief+=.00227*raised-.00316*gouge;
        relief+=tissue*(.00057*(broad.b-.5)+.00031*s.g+.00047*ripple)+.00013*stria*ivory;
        plumage(vDermis,`)
      .replace('#include <opaque_fragment>',`
        vec3 viewR=reflect(-normalize(vViewPosition),normal);
        float upperSky=smoothstep(.29,.92,viewR.y+.16*viewR.z);
        float windowLight=pow(max(0.,dot(viewR,vec3(-.6,.64,.48))),24.);
        float catchlight=pow(max(0.,dot(viewR,vec3(.52,.48,.706))),136.);
        float reflected=.057*upperSky+.41*windowLight+.86*catchlight;
        float coatLight=reflected*(.444*ivory+wet)+.018*wet+.16*edge*wet;
        outgoingLight*=mix(vec3(1.),vec3(.746,.546,.553),innerMouth);
        float oralShade=mix(.26,1.,smoothstep(3.43,4.72,vBind.z));
        outgoingLight*=mix(1.,oralShade,tissue);
        outgoingLight+=tissue*(1.-innerMouth)*vec3(.031,.004,.003);
        float detail=1.-smoothstep(5.,11.,length(vViewPosition));
        outgoingLight+=detail*(coatLight*vec3(.899,.865,.836)+
          thread*vec3(.298,.337,.34)*(.077+edge+upperSky*.53));
        if(glass>.001){
          // Small-scale iris fibres follow the eyeball's undeformed coordinates.
          // On the scarred side, an old corneal opacity only covers part of it.
          vec3 ep=vec3(abs(vBind.x),vBind.yz)-vec3(${ocular.x.toFixed(7)},${ocular.y},${ocular.z});
          vec2 uvEye=vec2(dot(ep,vec3(.7216,0.,-.6931)),dot(ep,vec3(.0318,.9989,.0332)));
          float radiusEye=length(uvEye);
          float pupilEdge=.0209+.00083*sin(157.*uvEye.y);
          float pigmentEye=1.-smoothstep(.039,.046,radiusEye);
          float iris=pigmentEye*smoothstep(pupilEdge-.0006,pupilEdge+.0004,radiusEye);
          float irisAngle=atan(uvEye.y,uvEye.x+.00001);
          float sharp=1.-smoothstep(.0012,.015,fwidth(radiusEye));
          float spoke=sin(43.*irisAngle+113.*radiusEye+sin(7.*irisAngle))
            +.72*sin(103.*irisAngle+121.*radiusEye)+.61*sin(64.*irisAngle-211.*radiusEye);
          float striation=1.+sharp*(.136*spoke+.127*sin(22.*irisAngle));
          float pearl=smoothstep(.003,.026,uvEye.x*.947+uvEye.y+.0039*sin(145.*uvEye.x));
          float bruise=step(.24,vBind.x)*pearl*pigmentEye;
          vec3 irisColour=mix(vec3(.26,.108,.02),vec3(.862,.443,.113),
            1.-smoothstep(.021,.038,radiusEye))*striation;
          vec3 eyeball=vec3(.0051,.004,.0038)+irisColour*iris;
          eyeball=mix(eyeball,vec3(.21,.238,.222),bruise*.683);
          float glint=smoothstep(.89,.99,diffuseColor.g);
          vec2 sheen=uvEye-vec2(.008,-.002);
          glint+=.624*(1.-smoothstep(.0012,.0038,length(sheen*vec2(.81,1.))));
          vec3 eyeLight=eyeball+vec3(.967,1.,1.)*(glint+.241*windowLight+1.136*catchlight);
          outgoingLight=mix(outgoingLight,outgoingLight*.153+eyeLight,glass*detail);
        }
        #include <opaque_fragment>
      `)
  }
  finishes.set(source,mat)
  finishes.set(mat,mat)
  return mat
}
