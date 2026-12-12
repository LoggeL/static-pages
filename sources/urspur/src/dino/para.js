
import {clamp,col,damp,mix,noise,smooth,PI,TAU,v3} from '../math.js'
import {spline} from '../sculpt.js'

const {sin,cos,abs,exp,min,max,sqrt,sign,pow,hypot}=Math
const sides=[-1,1]
const sq=x=>x*x
const bell=x=>exp(-x*x)
const between=(lo,hi,x,r)=>smooth(lo-r,lo+r,x)*smooth(hi+r,hi-r,x)
const marble=(y,z,x)=>.17*noise(y*4+z*.6,z*4+x)+.115*noise(y*12+z,z*13+x*12)+.07*noise(y*26-x*8,z*26)
const at=(c,x,y,z,paint,weight)=>c.m.point(x,y,z,paint,weight)
const tints=(a,b,t)=>a.clone().lerp(b,clamp(t))

// The tail is a continuation of the lumbar musculature. Angles on the last
// rings turn the cross-section with the base of the neck.
export function configure(S){
  S.palette=[0xa77546,0x3e4033,0xe6c591,0xc35327,0x202929]
  S.body=[
    [-5.77,1.56,.004,.006,0],[-5.58,1.56,.04,.063,0],[-5.09,1.63,.094,.153,.08],
    [-4.25,1.806,.173,.284,.141],[-3.362,1.97,.282,.471,.173],
    [-2.49,2.104,.421,.658,.117],[-1.85,2.219,.564,.78,.08],
    [-1.23,2.297,.697,.932,.028],[-.83,2.307,.782,1.006,0],
    [-.45,2.218,.844,1.063,-.074],[.14,2.068,.829,1.018,-.133],
    [.632,2.029,.727,.946,-.048],[1.098,2.063,.598,.791,.112],
    [1.364,2.152,.489,.614,.351],[1.637,2.414,.422,.502,.698],
    [1.833,2.716,.364,.416,.946],[1.965,2.994,.335,.366,.971],
    [2.148,3.239,.283,.305,.662],[2.378,3.357,.224,.247,.218],
    [2.545,3.332,.218,.221,0],[2.684,3.326,.051,.056,0]
  ]
  S.radius=1.3 // local body clearance for the roll, independent of collision
  S.neck=1.12
  S.head=[2.411,3.36]
  S.jaw=[2.58,3.184]
  S.hind=[-.785,2.382,.526,.492,.238]
  S.front=[1.142,1.872,.48,.251,.189]
}

function pigments(ctx) {
  const [base,dark,belly,mark,ink]=ctx.pal
  const olive=col(ctx.rare?0xc0ad8e:0x857a50),ochre=col(ctx.rare?0xf9dcad:0xcc9351)
  const russet=col(ctx.rare?0xbd734c:0x853323),vermilion=col(ctx.rare?0xf6bc7e:0xcc4a21)
  const gray=col(ctx.rare?0x89796a:0x554838),charcoal=col(0x2a2923),gold=col(ctx.rare?0xffdfae:0xf2b65f)
  const warm=col(ctx.rare?0x997c67:0x613326),blue=col(ctx.rare?0x896a72:0x29413f)
  const horn=col(0x332a24),ivory=col(ctx.rare?0xeed6aa:0xcaae88)
  function hide(x,y,z,s,q,u=z){
    const l=abs(x), grain=marble(y,z,x)
    const n=grain+.12*noise(7*y+3*l,2*z)
    const tail=smooth(-1.7,-3.95,u),neck=smooth(1.11,1.83,u)
    const h=q+n*.39
    const slash=9.17*u+.53*y+1.47*noise(.95*u+7,.6*y)+2.36*q+1.24*sin(4*q-1.85*u)+n*1.54
    const ribs=sin(slash)
    const vert=smooth(.03,.44,h-.1*sin(6.7*u)-.077*cos(2.17*u)+.31*ribs)
    const line=sin(5.9*u+3.06*h+.6*sin(14*h)+.273*n)
    const edge=abs(h-.225-.065*line-.058*sin(3.43*u))
    const result=tints(base,olive,smooth(-.21,.93,h)*.82)
      .lerp(ochre,.2+.123*line)
      .lerp(dark,smooth(-.62,.92,h)*.4)
      .lerp(belly,.98*smooth(-.083,-.64,h))
    const stripe=vert*smooth(-.533,.31,ribs-.9*h+.436+tail*.486)
    result.lerp(blue,stripe*.928).lerp(ink,smooth(.66,.977,h)*.682)
    result.lerp(warm,smooth(.08,.635,h)*smooth(.28,.92,cos(slash-.42))*.58)
    result.lerp(gold,smooth(.173,.036,edge)*smooth(-.84,.49,-ribs)*.734)
    const stain=sin(47.2*u+18.74*h+2.344*n)+sin(18.06*u-36.94*h-grain)
    result.lerp(ink,.281*smooth(.636,1.72,stain)*smooth(-.247,.31,h))
    const spear=abs(h-.04+.16*neck-.055*sin(2.3*u)-n*.27)
    result.lerp(dark,smooth(.18,.06,spear)*(.25+.55*neck)*(1-tail*.73))
    result.lerp(ochre,smooth(.042,.005,spear)*.46)
    const wattle=smooth(.77,1.79,u)*smooth(2.69,2.04,u)*smooth(-.525,-.995,h)
    result.lerp(mark,.64*wattle)
    result.multiplyScalar(.948+.78*grain+.044*sin(z*16+y*21)+.024*sin(y*59-z*37))
    return result
  }
  return {base,dark,belly,mark,ink,olive,ochre,russet,vermilion,gray,charcoal,gold,warm,blue,horn,ivory,hide}
}


// Cut an elliptical opening in the flank around each limb. The perimeter
// is a closed sequence of original torso vertices used again by the thigh.
function socketLayout(c,N){
  const patches=[]
  for(const s of sides)for(const front of [true,false]){
    const center=front?96:65,half=front?8:12
    const name=(front?'f':'b')+(s>0?'r':'l')
    const ring=new Int32Array(4*(half+6)).fill(-1)
    patches.push({center,half,y:s>0?-3:27,name,ring})
  }
  c.sockets=Object.fromEntries(patches.map(p=>[p.name,p.ring]))
  return function point(i,j,vertex){
    for(const {center,half,y,ring} of patches){
      let dx=i-center,dy=j-y
      if(abs(dx)>1.5*half)continue
      if(dy>N*.5)dy-=N
      if(dy< -N*.5)dy+=N
      const u=dx/half,v=dy/6,r=max(abs(u),abs(v))
      if(r<1)return null
      if(r>1.46)continue
      const a=abs(v)>=abs(u)?(v>0?dx/r:ring.length/2-dx/r):
        (u>0?half+6-dy/r:-half-6+dy/r)
      const theta=a*TAU/ring.length
      if(r===1)ring[(ring.length+Math.round(a))%ring.length]=vertex
      const blend=smooth(1.46,1,r)
      return [mix(i,center+half*sin(theta)*r,blend),mix(y+dy,y+6*cos(theta)*r,blend)]
    }
    return [i,j]
  }
}

// Transition between rings with a 1:1, 2:1, or 3:1 sample ratio.
function sew(m,outer,inner){
  const step=outer.length/inner.length
  for(let i=0;i<inner.length;i++){
    const ia=inner[i],ib=inner[(i+1)%inner.length]
    for(let j=0;j<step;j++){
      const a=outer[i*step+j],b=outer[(i*step+j+1)%outer.length]
      m.indices.push(a,b,j<step/2?ia:ib)
      if(j===Math.ceil(step/2)-1)m.indices.push(b,ib,ia)
    }
  }
}

function shoulder(c,p,prefix,front,side,hip,knee,start,endN){
  const m=c.m,outer=c.sockets[prefix],N=outer.length,steps=front?8:12
  const get=(a,i)=>v3().fromArray(a,3*i)
  const interp=v=>get(m.p,start+Math.floor(v)%endN).lerp(get(m.p,start+Math.ceil(v)%endN),v%1)
  let ring=outer
  for(let i=1;i<steps;i++){
    const child=new Int32Array(N)
    const t=i/steps,L=sin(t*PI)
    for(let j=0;j<N;j++){
      const u=j*endN/N,phi=TAU*j/N,a=cos(phi),b=sin(phi),outside=smooth(-.52,.76,a*side)
      const upper=outer[j],lower=start+Math.round(u)%endN
      const from=get(m.p,upper),to=interp(u)
      const low=mix(t,t*t*(2.15-1.15*t),.42*outside)
      const bulge=front?.073:.221
      const groove=.009*L*L*cos(3*b+4*t)
      const v=from.clone().lerp(to,low)
      v.x+=L*(a*(.036+outside*(bulge-.036))+groove)
      v.z+=L*(b*(front?.051:.111)+(front?-.043:.112)*outside)
      v.y+=L*(front?.013:.081)*outside
      const hue=col().fromArray(m.c,3*upper).lerp(col().fromArray(m.c,3*lower),smooth(0,.886,t))
      const q=sin(14*v.z+v.y*3.86+t*5.2)
      hue.lerp(p.dark,smooth(.13,.93,q)*L*.328)
      hue.multiplyScalar(1+L*(.113*outside-.126*(1-outside)+.46*marble(v.y,v.z,v.x)+groove*3.1))
      const k=4*lower,stop=m.weights[k+1]
      const w=m.bones[k]===hip?stop:1
      const bind=t<.814?[c.torso,hip,smooth(.037,.814,t)]:[hip,knee,w*smooth(.814,1,t)]
      child[j]=m.p.length/3
      at(c,v.x,v.y,v.z,hue,bind)
    }
    sew(m,ring,child)
    ring=child
  }
  sew(m,ring,Int32Array.from({length:endN},(_,i)=>start+i))
}


function dorsal(c,p,track){
  // Stay attached during neck flexion. An intermediate section inherits
  // both neighbours' endpoint weights, not just the nearest joint.
  const m=c.m,segments=2*(track.length-28),n=10,base=m.p.length/3
  const get=i=>v3().fromArray(m.p,track[i]*3)
  for(let i=0;i<=segments;i++){
    const u=14+i/2,a=Math.floor(u),b=Math.ceil(u)
    const v=get(a).lerp(get(b),.5)
    const tangent=get(b+1).sub(get(a-1)).normalize()
    const envelope=between(20,139,u,6)
    const scale=.035+between(34,116,u,16)*(.014+.007*sin(u*3.13))
    const fold=sin(u*3.73+.571*sin(u*1.56))
    const peak=scale*envelope*(.688+.311*fold)
    const width=scale*.628*envelope*(1+.183*fold)
    const ia=4*track[a],ib=4*track[b]
    const skin=[m.bones[ia],m.bones[ia+1],m.weights[ia+1]]
    const tint=col().fromArray(m.c,3*track[a]).lerp(p.warm,.34)
    for(let j=0;j<n;j++){
      const s=cos(TAU*j/n),q=sin(TAU*j/n)
      const r=q<0?q*.027:q*peak*(.59+.41*q)
      const hue=tints(tint,p.ochre,q*q*(.099+.072*fold))
      at(c,s*width,v.y+tangent.z*r,v.z-tangent.y*r,hue,skin)
      if(a!==b){
        const k=m.weights.length-4
        m.bones[k+2]=m.bones[ib]
        m.bones[k+3]=m.bones[ib+1]
        m.weights[k]*=.5
        m.weights[k+1]*=.5
        m.weights[k+2]=m.weights[ib]*.5
        m.weights[k+3]=m.weights[ib+1]*.5
      }
    }
    if(i>0)m.join(base+(i-1)*n,n)
  }
}

function trunk(c,p){
  const {m,S,torso,neck,head,bodyWeights}=c
  const ribs=m.joint('lungs',0,2.382,0,torso)
  const nape=m.joint('cervical',0,2.914,1.929,neck)
  const throat=m.joint('throat',0,3.072,2.089,nape)
  const N=48,M=8*(S.body.length-1)
  const patch=socketLayout(c,N)
  let prev
  const ridge=[]
  for(let i=0;i<=M;i++){
    const row=new Int32Array(N).fill(-1)
    for(let j=0;j<N;j++){
      const pair=patch(i,j,m.p.length/3)
      if(!pair)continue
      row[j]=m.p.length/3
      const [u,h,w,d,angle]=spline(S.body,pair[0]/8)
      const posture=between(-1.71,1.12,u,.55)
      const n=smooth(1.15,1.84,u)
      const a=pair[1]*TAU/N,s=cos(a),q=sin(a)
      const shoulder=bell((u-1.097)/.21)*bell((q-.04)/.645)
      const spine=bell(s/.227)*smooth(.48,.98,q)
      const mid=smooth(-2,-.8,u)*smooth(1.268,.53,u)
      const hip=bell((u+.819)/.531)*bell((q-.256)/.722)
      const tucking=bell((q+.725)/.163)*posture
      const wrinkle=sin(29*u+q*4.68+.62*sin(7*q))
      const neckFold=sin(52.2*u+4.4*q+1.12*sin(2.8*q+4*u))
      let rad=w*(1+shoulder*.192+hip*.139-.084*tucking+.028*posture*q)
      rad*=1+mid*.0103*wrinkle+n*.019*neckFold+.008*noise(8*u,7*q+2*s)
      const x=rad*s
      let v=q*d*(1-.047*posture*s*s+.04*spine+n*.235*bell(s/.33)*smooth(-.38,-.88,q))
      v+=spine*(.008*posture+.009*n)*sin(39*u)
      const y=h+v*cos(angle),z=u-v*sin(angle)
      const col=p.hide(x,y,z,s,q,u)
      col.multiplyScalar(.954+spine*.243+shoulder*.14+wrinkle*mid*.048+neckFold*n*.087)
      const rr=smooth(-.31,-.88,q)
      let weight
      if(u<-.83)weight=bodyWeights(x,y,u)
      else if(u<.695)weight=[torso,ribs,mid*.93*(1-spine)]
      else if(u<1.46)weight=[torso,neck,smooth(.695,1.46,u+.037*q)]
      else if(u<2.103)weight=[neck,nape,smooth(1.46,2.103,u+.05*q)]
      else weight=[nape,head,smooth(2.117,2.52,u+.045*q)]
      at(c,x,y,z,col,weight)
      if(u>1.82&&u<2.383&&rr>.001){
        // A separate patch of skin under the throat resonates during calls.
        const k=m.weights.length-4
        const part=rr*between(1.927,2.245,u,.116)*.9
        m.bones[k+2]=throat
        m.weights[k]*=1-part
        m.weights[k+1]*=1-part
        m.weights[k+2]=part
      }
    }
    if(i>0)for(let j=0;j<N;j++){
      const j1=(j+1)%N
      const a=prev[j],b=prev[j1],u=row[j],v=row[j1]
      if(min(a,b,u,v)>=0)m.indices.push(a,b,u,b,v,u)
    }
    ridge.push(row[N/4])
    prev=row
  }
  dorsal(c,p,ridge)
}

function limb(c,p,side,front){
  const {m,S}=c
  const prefix=(front?'f':'b')+(side===1?'r':'l')
  const hip=m.byName[prefix+'hip'],knee=m.byName[prefix+'knee'],ankle=m.byName[prefix+'ankle'],toes=m.byName[prefix+'toes']
  const [,y,,r]=(front?S.front:S.hind)
  const k=m.joints[knee],h=m.joints[ankle],f=m.joints[toes]
  const D=front?-1:1
  const points=front?[
    [k.x,k.y-.054,k.z-.024,.153,.187],
    [h.x*.974,mix(k.y,h.y,.344),mix(k.z,h.z,.366),.156,.185],
    [h.x,mix(k.y,h.y,.742),mix(k.z,h.z,.809),.119,.135],
    [h.x,h.y+.064,h.z,.099,.103],
    [h.x,h.y,h.z,.111,.108],
    [f.x,(h.y+f.y)/2,(h.z+f.z)/2,.106,.114],
    [f.x,f.y+.092,f.z,.138,.141],[f.x,f.y,f.z,.13,.14],[f.x,.048,f.z,.035,.043]
  ]:[
    [k.x,k.y-.114,k.z-.159,.249,.313],
    [h.x,mix(k.y,h.y,.373),mix(k.z,h.z,.522),.248,.327],
    [h.x,mix(k.y,h.y,.749),mix(k.z,h.z,.878),.204,.265],
    [h.x,h.y+.073,h.z+.017,.181,.217],
    [h.x,h.y-.026,h.z+.017,.171,.194],
    [h.x,h.y-.141,h.z+.112,.157,.186],
    [f.x,mix(h.y,f.y,.56),mix(h.z,f.z,.594),.149,.186],
    [f.x,f.y+.098,f.z-.038,.234,.295],
    [f.x,f.y,f.z,.241,.25],[f.x,.082,f.z,.14,.12],[f.x,.039,f.z,.02,.026]
  ]
  const creases=(x,y,z,a,b)=>{
    const heel=bell((y-h.y-.124*b)/(.148*r/.25))
    const joint=bell((y-k.y-.098*b)/(.2*r/.25))
    const above=bell((y-h.y)/(.537*r/.25))
    return sin(y*(front?77:48)+4.78*b+2.56*a+1.2*sin(2*a+5*b)+z*3)*(.5*heel+.46*joint+.18*above)
  }
  const weights=(x1,y1,z1,s,q,t)=>{
    if(y1>k.y-.67*r)return [hip,knee,smooth(k.y+.67*r,k.y-.67*r,y1)]
    if(y1>f.y+.399*r)return [knee,ankle,smooth(h.y+.523*r,h.y-.523*r,y1)]
    return [ankle,toes,smooth(f.y+.41*r,f.y-.133*r,y1)]
  }
  function muscle(x1,y1,z1,a,b,t){
    const inner=smooth(.16,-1,a*side)
    const height=clamp((y1-y+.61)/(front?1.14:1.482))
    const top=(y1-(front?2.068:2.238))/(front?.82:1.03)
    const stripe=smooth(.875,.26,t)*smooth(-.51,.67,sin(z1*14.09+3.83*y1+1.72*sin(7.21*y1)))
    const c=p.hide(x1,y1,z1,a,top)
      .lerp(p.base,.35+.45*(1-height))
      .lerp(p.dark,stripe*.36)
      .lerp(p.belly,.43*inner)
      .lerp(p.gray,smooth(.32,.844,t)*.48)
      .lerp(p.ink,smooth(.41,.923,t)*.51)
      .lerp(p.gold,.214*smooth(.67,.931,sin(19*y1+a*2.99))*smooth(.9,.6,t))
    c.multiplyScalar(.78+.18*height+.14*a*side+.156*creases(x1,y1,z1,a,b)+.28*marble(y1,z1,x1))
    return c
  }
  const begin=m.p.length/3,N=front?28:24
  const map=t=>mix(front?.467:.5,1,t)
  m.loft(points,(x,y,z,a,b,t)=>muscle(x,y,z,a,b,map(t)),
    (x,y,z,a,b,t)=>weights(x,y,z,a,b,map(t)),N,3,'down',(v,a,b,t)=>{
    t=map(t)
    const w=creases(v.x,v.y,v.z,a,b)
    const g=sin(5.22*b-1.36*D*v.y+2.2*sin((v.y-1)*2.46))
    const shape=.038*bell((t-.3)/.22)*g+.047*w+.019*D*b
    v.x+=r*a*shape
    v.z+=r*b*w*.044
  })
  shoulder(c,p,prefix,front,side,hip,knee,begin,N)
  // Blunt keratin hooves, three weight-bearing hind digits and a narrow
  // knuckle pad in front. Their bases overlap so the foot moves as a unit.
  const l=front?.65:1
  m.oval(f.x,.164*l,f.z+.056*l,.302*l,.162*l,.314*l,p.gray,toes,18,10,.001*l)
  for(let j=-1;j<=1;j++){
    const length=(front?.296:j===0?.652:.542)
    const base=front?.066:.167, spread=front?.098:.236,rad=front?.073:.141
    const P=(u,y,v,w,h)=>[f.x+j*u,l*y,f.z+v*length,w*rad,h*l]
    const path=[P(base*.45,.174,-.183,.093,.027),P(base*.688,.151,.041,.826,.122),P(base,.139,.218,.936,.131),
      P(mix(base,spread,.67),.133,.425,1.034,.121),P(spread,.121,.634,.942,.108),P(spread,.111,.805,.729,.08),P(spread,.08,.882,.26,.026)]
    const tint=(x,y,z,s,q,t)=>tints(p.gray,p.ochre,.107+.121*q+.082*sin(25*t+q)).multiplyScalar(.77+.11*q+.167*sin(35*t))
    m.loft(path,tint,toes,14,2,'z')
    const hoof=[P(spread,.132,.588,.62,.045),P(spread,.126,.698,.923,.111),P(spread,.121,.778,.936,.108),
      P(spread,.094,.938,.801,.081),P(spread,.076,.997,.607,.056),P(spread,.072,1.009,.068,.011)]
    m.loft(hoof,(x,y,z,s,q,t)=>tints(p.horn,p.ivory,.029+t*t*.19+.043*sin(s*24+q*.5)).multiplyScalar(.872+.19*q),toes,15,2,'z')
  }
}

function limbs(c,p){
  const {m}=c
  // Ask the common IK builder to place exactly the same joints as the gait
  // solver, then replace the default skin surfaces with our hadrosaur shapes.
  const vertex=m.p.length/3,index=m.indices.length
  c.legs()
  m.p.length=m.c.length=vertex*3
  m.indices.length=index
  m.weights.length=m.bones.length=vertex*4
  for(const s of sides){limb(c,p,s,true);limb(c,p,s,false)}
}


// Crest, cranium, nasal bridge and upper bill share a single surface.
// Each row holds [z, dorsal profile, ventral profile, half width].
const profile=[
  [-1.351,.709,.708,.002],[-1.331,.758,.654,.044],[-1.279,.801,.608,.083],
  [-1.164,.832,.577,.098],[-.929,.825,.535,.115],[-.684,.783,.469,.129],
  [-.458,.704,.38,.147],[-.318,.64,.293,.165],[-.241,.591,.184,.186],
  [-.153,.536,-.074,.229],[-.086,.502,-.196,.257],[.006,.456,-.263,.29],
  [.085,.414,-.272,.307],[.164,.372,-.267,.306],[.22,.338,-.249,.292],
  [.269,.305,-.243,.277],[.323,.263,-.239,.258],[.393,.216,-.236,.221],
  [.511,.126,-.237,.179],[.638,.034,-.25,.148],[.735,-.014,-.265,.137],
  [.839,-.074,-.298,.15],[.899,-.141,-.322,.157],[.953,-.188,-.329,.172],
  [1.035,-.235,-.323,.18],[1.084,-.273,-.34,.153],[1.117,-.31,-.347,.109],[1.128,-.341,-.343,.006]
]
const orbit=(y,z)=>hypot((y-.086)*1.103,(z-.23)*.876)
const naris=(y,z)=>hypot((y+.096+.35*(z-.76))*1.74,(z-.76)*.775)
function halfWidth(row,q){
  const [z,top,bottom,w]=row
  const side=sqrt(max(0,1-q*q))
  const y=mix(bottom,top,.5+.5*q)
  const crest=smooth(.353,-.377,z)
  const flute=.056*cos(q*8.15+1.79*z)*crest
  const bridge=.042*sin(q*9.52+.78+1.46*z)*between(.297,.899,z,.259)
  const beak=smooth(.741,.982,z)
  const maxilla=between(-.147,.418,z,.183)
  const scale=pow(side,1-.38*beak-.244*maxilla)
  let r=w*scale*(1+flute+bridge-.083*smooth(.0,.91,q)*maxilla)
  const cheek=bell((y+.129+.194*(z-.164))/.066)*bell((z-.132)/.214)
  const temple=bell((y-.218+.767*(z-.195))/.062)*bell((z-.204)/.181)
  const eye=orbit(y,z), nostril=naris(y,z)
  r+=side*(.033*cheek+.021*temple-.024*bell(eye/.062)+.01*bell((eye-.084)/.034))
  r+=side*(-.019*bell(nostril/.035)+.012*bell((nostril-.051)/.021))
  r*=1+.011*sin(38*y+z*48)*maxilla+.005*sin(112*z-53*y)
  return max(.0001,r)
}
function skinWidth(z,y){
  let a=0,b=profile.length-1
  for(let i=0;i<14;i++){
    const t=(a+b)*.5
    if(spline(profile,t)[0]<z)a=t
    else b=t
  }
  const row=spline(profile,(a+b)*.5)
  return halfWidth(row,clamp((2*y-row[1]-row[2])/(row[1]-row[2]),-.998,.998))
}

function skullColor(p,x,y,z,s,q){
  const grit=marble(y*1.52,z*1.52,x*1.52)
  const banner=smooth(.067,.277,y+z*.331+grit*.041)
  const cheek=between(-.149,.49,z,.165)
  const orbital=orbit(y,z), nostril=naris(y,z)
  const rake=.12*sin(12*z+2.6*y)+.069*sin(26*z+.5*y)+.26*grit
  const mineral=sin(68*y+21*z+2.78*sin(6.32*z)+1.2*grit)
  const base=tints(p.olive,p.base,.49+.31*mineral+.7*grit)
  base.lerp(p.belly,smooth(-.04,-.29,y+.12*z+grit*.049)*.83)
  base.lerp(p.blue,smooth(.175,.025,abs(y-.079+.339*(z-.23)+.018*sin(z*18)+grit*.05))*.9)
  base.lerp(p.ink,smooth(.133,.041,orbital)*.93)
  base.lerp(p.gold,smooth(.039,.009,abs(y-.221+.66*(z-.23)+grit*.044))*cheek*.811)
  base.lerp(p.warm,smooth(.14,.02,abs(y+.127+.126*(z-.16)))*cheek*.57)
  base.lerp(p.belly,smooth(.033,.011,abs(y+.069+.173*(z-.17)+grit*.05))*cheek*.53)
  base.lerp(p.dark,smooth(.088,.04,nostril))
  base.lerp(p.ink,smooth(.05,.024,nostril))
  // Fading iron-oxide bands around the two resonating channels.
  const stripe=q+.44*rake+.078*sin(z*13.4)
  const tube=tints(p.russet,p.vermilion,.47+.41*cos(stripe*4.21+1.8*z))
  const bars=sin(z*22.2+q*3.47+2.37*cos(z*5)+grit*.348)
  tube.lerp(p.warm,.81*smooth(.11,.87,bars)*smooth(-.62,.781,stripe))
  tube.lerp(p.gold,.881*smooth(.171,.025,abs(stripe-.345))*(1-.37*smooth(.44,.894,bars)))
  const gap=sin(31.3*z+stripe*2.7+1.414*sin(6.7*z)+grit*.53)
  tube.lerp(p.ink,smooth(-.427,-1.23,z)*smooth(.156,.951,gap)*.72)
  tube.lerp(p.belly,smooth(.156,.061,abs(gap+.12))*smooth(-.741,-1.279,z)*.744)
  tube.lerp(p.ink,.92*smooth(.609,.966,q+rake*.451))
  tube.lerp(p.blue,smooth(-.304,-.671,stripe)*.86)
  tube.lerp(p.ochre,smooth(.047,.006,abs(stripe+.361))*.65)
  tube.lerp(p.dark,smooth(-1.164,-1.34,z)*.51)
  base.lerp(tube,banner)
  const scaleLine=sin(118*y+z*44+sin(z*3.8)*6+grit*2)
  const keratin=tints(p.horn,p.ivory,.06+.183*smooth(.854,1.126,z)+.034*sin(119*z+58*y)+.034*scaleLine)
  keratin.lerp(p.horn,smooth(-.236,-.317,y)*.58)
  const joint=smooth(.739,.817,z-.366*(y+.17)+grit*.026-.039*sin(q*3.8))
  base.lerp(keratin,joint)
  return base.multiplyScalar(.909+grit*.689+.059*scaleLine+.069*mineral+.066*q)
}

function face(c,p){
  const {m,S,head}=c
  const [Z,Y]=S.head
  const M=(profile.length-1)*4,N=46,start=m.p.length/3
  for(let i=0;i<=M;i++){
    const row=spline(profile,i/4),[z,top,bot]=row
    for(let j=0;j<N;j++){
      const s=cos(TAU*j/N),q=sin(TAU*j/N)
      let y=mix(bot,top,.5+.5*q)
      const x=halfWidth(row,q)*sign(s)
      const duct=smooth(.824,-.245,z)*smooth(-1.367,-1.2,z)
      y-=duct*.029*bell(s/.226)*smooth(.81,.98,q)
      y+=duct*.008*bell(s/.331)*smooth(-.88,-1,q)
      const lip=smooth(.748,.938,z)*smooth(1.13,1.066,z)
      y+=lip*(.012*sq(s)-.012*bell(s/.436))
      const hinge=between(-.151,.246,z,.144)*smooth(-.286,-.95,q)
      const pigment=skullColor(p,x,y,z,s,q)
      at(c,x,Y+y,Z+z,pigment,[head,c.jaw,.36*hinge])
    }
    if(i>0)m.join(start+(i-1)*N,N)
  }
  c.eyePolish=[]
  for(const a of sides){
    nostril(c,p,a)
    eye(c,p,a)
  }
}

function nostril(c,p,a){
  const {m,head,S}=c,[Z,Y]=S.head
  const center=skinWidth(.76,-.096)
  const nostril=m.joint(a<0?'narisL':'narisR',center*a,Y-.096,Z+.76,head)
  const n=19,k=m.p.length/3
  for(const [j,[r,d,tint]] of [
    [.021,.013,col(0x0d0e0a)],[.51,.011,col(0x171811)],
    [.69,.011,p.ink],[.815,.014,p.charcoal],[.908,.015,p.olive],
    [1.043,.01,p.gray],[1.232,-.004,p.warm]
  ].entries()){
    for(let i=0;i<n;i++){
      const s=cos(i*TAU/n),q=sin(i*TAU/n),z=.76+.058*s*r,y=-.096-.371*(z-.76)+.024*q*r*(1+.271*s)
      at(c,a*(skinWidth(z,y)+d),Y+y,Z+z,tint,[head,nostril,smooth(1.2,.92,r)])
    }
    if(j)m.join(k+(j-1)*n,n,a<0)
  }
}

function eye(c,p,a){
  const {m,head,S}=c,[Z,Y]=S.head,suffix=a<0?'L':'R'
  const center=[.265*a,Y+.086,Z+.23]
  const iris=m.joint('gaze'+suffix,...center,head)
  const angle=.29,h=cos(angle),k=sin(angle)
  const point=(u,v,n,tint,weight)=>at(c,center[0]+a*(h*n-k*u),center[1]+v,center[2]+h*u+k*n,tint,weight)
  const pupil=col(0x101715),amber=col(0xd09942),border=col(0x533016)
  const radius=.046,N=38,base=m.p.length/3
  const rings=[.004,.166,.251,.275,.337,.385,.452,.493,.563,.611,.675,.788,1,1.313,1.697,2.1,2.7,PI]
  for(let j=0;j<rings.length;j++){
    const angle=rings[j]
    for(let i=0;i<N;i++){
      const ph=TAU*i/N
      const u=sin(angle)*cos(ph),v=sin(angle)*sin(ph)
      const ring=tints(amber,border,.349+.304*sin(13*ph)+.23*v+.112*cos(angle*36+27*ph))
      ring.lerp(pupil,smooth(.547,.647,angle)).lerp(pupil,smooth(.287,.251,angle))
      ring.lerp(col(0x98c8d8),smooth(.003,.71,v)*.35)
      point(radius*u,radius*v,radius*cos(angle),ring,iris)
    }
    if(j)m.join(base+(j-1)*N,N,a<0)
  }

  c.eyePolish.push([base,m.p.length/3])
  // Two overlapping, articulated shells close over the cornea. Their outer
  // portions disappear into the brow, leaving an almond-shaped opening.
  for(const u of sides){
    const upper=u>0
    const lid=m.joint((upper?'lid':'rim')+suffix,...center,head)
    const begin=m.p.length/3,width=19
    const bands=[[0,p.ink],[.059,p.ink],[.143,p.ochre],[.232,p.dark],[.39,p.olive],[.74,p.warm],[1.34,p.dark],[1.863,p.blue]]
    for(let j=0;j<bands.length;j++){
      const [beta,paint]=bands[j]
      for(let i=0;i<width;i++){
        const s=(i/(width-1)-.5)*PI
        const b=(upper?.505:.443)+.091*cos(2*s)-.101*u*sin(s)
        const arc=u*(b+beta)
        const R=radius+.0028+.0037*bell((beta-.143)/.067)+.006*smooth(.201,.72,beta)
        point(R*sin(s),R*cos(s)*sin(arc),R*cos(s)*cos(arc),paint,lid)
      }
      if(j)for(let i=0;i<width-1;i++){
        const l=begin+(j-1)*width+i,r=l+1
        if(a*u>0)m.indices.push(l,l+width,r,r,l+width,r+width)
        else m.indices.push(l,r,l+width,r,r+width,l+width)
      }
    }
  }
  // A folded socket follows the surrounding curved skull all the way to
  // the exposed edge of the eyelid. Each layer has its own tissue depth.
  const pad=m.p.length/3
  const bands=[
    [.042,.022,.932,p.ink],[.046,.026,.987,p.warm],[.054,.031,1.107,p.dark],
    [.061,.039,.873,p.ochre],[.066,.045,.503,p.gray],[.074,.052,.662,p.olive],
    [.082,.061,.581,p.dark],[.093,.071,.392,p.ochre],[.107,.087,.07,p.warm],
    [.124,.105,-.24,p.dark]
  ]
  const n=34
  for(let j=0;j<bands.length;j++){
    const [lon,lat,bulge,tint]=bands[j]
    for(let i=0;i<n;i++){
      const s=cos(i*TAU/n),q=sin(i*TAU/n)
      const y=.086+lat*q*(1-.316*sq(s))+s*.005
      const z=.23+s*lon+.008*sin(3*q)*smooth(4,9,j)
      const skin=skinWidth(z,y)
      const aperture=.265+h*.046*sqrt(max(.01,1-.712*s*s-.271*q*q))-k*s*lon
      const blend=smooth(2,7,j)
      const x=mix(aperture+.024*(bulge-.917),skin+.023*bulge,blend)
      const hue=skinHighlight(p,a*x,y,z).lerp(tint,.144+.696*smooth(8,1,j))
      hue.multiplyScalar(.95+.341*marble(y*4,z*4,x)+.046*q)
      at(c,a*x,Y+y,Z+z,hue,head)
    }
    if(j)m.join(pad+(j-1)*n,n,a<0)
  }
}

function skinHighlight(p,x,y,z){
  return skullColor(p,x,y,z,1,clamp((y-.061)/.287,-1,1))
}

function mandible(c,p){
  const {m,S,head,jaw}=c,[Z,Y]=S.head
  const lower=[
    [-.064,-.227,-.251,.116],[.046,-.176,-.306,.256],[.173,-.186,-.332,.277],
    [.298,-.204,-.338,.243],[.405,-.221,-.345,.204],[.535,-.238,-.369,.157],
    [.67,-.263,-.391,.12],[.751,-.294,-.41,.115],[.846,-.313,-.414,.138],
    [.918,-.328,-.414,.154],[.996,-.329,-.403,.144],[1.057,-.34,-.383,.097],
    [1.072,-.36,-.363,.006]
  ]
  const path=lower.map(([z,t,b,w])=>[0,Y+.5*(t+b),Z+z,w,.5*(t-b)])
  m.loft(path,(x,y,z,s,q,t)=>{
    const l=z-Z,h=y-Y
    const g=marble(y*1.3,z*1.3,x)
    const color=tints(p.ochre,p.belly,.571-q*.38+.29*g)
    color.lerp(p.horn,smooth(.75,.804,l+q*.029+.03*g))
    color.lerp(p.ivory,smooth(.78,1.05,l)*(.11+.051*cos(48*s-21*l)))
    return color.lerp(p.ink,smooth(.451,.97,q)*.83).multiplyScalar(.82+.61*g-.13*q)
  },jaw,29,3,'z',(v,s,q,t)=>{
    v.x*=1+.33*smooth(-.11,.947,q)
    v.y+=.0032*sin(73*v.z)*smooth(.16,.53,t)
  })
  const lowerGum=lower.slice(0,-1).map(([z,t,b,w])=>[0,Y+t-.013,Z+z,w*.886,.012])
  const palate=lower.slice(0,-2).map(([z,t,b,w])=>[0,Y+t+.018,Z+z,w*.843,.017])
  lowerGum.push([0,Y-.369,Z+1.062,.014,.002])
  palate.push([0,Y-.311,Z+1.051,.004,.002])
  m.loft(lowerGum,0x391e1a,jaw,14,2,'z')
  m.loft(palate,0x33211b,head,14,2,'z')
  const tongue=m.joint('tongue',0,Y-.256,Z+.585,jaw)
  const T=(z,y,w,v)=>[0,Y+y,Z+z,w,v]
  m.loft([T(.27,-.206,.056,.019),T(.466,-.234,.117,.021),T(.654,-.263,.078,.032),T(.788,-.296,.087,.027),T(.894,-.319,.072,.022),T(.945,-.323,.003,.006)],
    (x,y,z,s,q,t)=>tints(col(0x452628),col(0xa06257),.22+.42*t+.157*q-.174*bell(s/.287)),
    (x,y,z)=>[jaw,tongue,smooth(.57,.823,z-Z)],15,2,'z')
  for(const a of sides){
    // Jugal ridge and stretchable, folded corner of the mouth.
    const C=(x,y,z,w,v)=>[a*x,Y+y,Z+z,w,v]
    m.loft([
      C(.186,-.072,-.164,.006,.02),C(.24,-.093,-.081,.047,.097),
      C(.274,-.113,.047,.052,.139),C(.284,-.15,.152,.048,.128),
      C(.259,-.152,.254,.052,.119),C(.21,-.176,.331,.056,.112),
      C(.166,-.191,.401,.049,.097),C(.139,-.223,.459,.037,.071),
      C(.133,-.236,.486,.009,.017),C(.131,-.236,.493,.002,.003)
    ],(x,y,z,s,q,t)=>{
      const k=y-Y,l=z-Z,grain=marble(y*1.72,z*1.72,x)
      const stripe=sin(l*29+k*8+grain*1.1)
      const folds=sin(l*112+k*16+grain*1.79)*smooth(.38,.724,t)
      return tints(p.base,p.blue,.51+.236*stripe+.138*q)
        .lerp(p.ochre,smooth(.56,.9,stripe)*.69)
        .lerp(p.belly,smooth(-.33,-.94,q)*.68)
        .lerp(p.warm,smooth(.6,.9,t)*.432)
        .multiplyScalar(.95+grain*.77+.16*folds)
    },(x,y,z,s,q)=>[head,jaw,smooth(.342,-.825,q)],24,4,'z',(v,s,q,t)=>{
      const hinge=between(.582,.884,t,.119)
      v.z+=.113*hinge*q*q
      v.x-=a*.044*hinge*q*q
      v.x+=.003*sin((v.z-Z)*95+q*1.2)*s
    })
  }
}

function faceScutes(c,p){
  const {m,head,S}=c,[Z,Y]=S.head
  for(const a of sides){
    for(let k=0;k<4;k++){
      const n=k===0?11:7
      for(let i=0;i<n;i++){
        const t=i/(n-1)
        let z,y,r
        if(k===0){z=.36+t*.379;y=.131-.171*t;r=.013+.005*sin(t*PI)}
        if(k===1){z=.641+t*.19;y=-.147-.035*t;r=.009+.004*sin(t*PI)}
        if(k===2){z=.11+t*.229;y=.197+.031*sin(t*PI)-.051*t;r=.009+.005*sin(7*t)**2}
        if(k===3){z=.044+.055*t;y=.172-.177*t;r=.012+.005*t}
        const tint=tints(p.dark,k===2?p.ochre:p.belly,.12+.098*sin(3*i+.71*k))
        const j0=m.p.length/3,count=7
        for(let band=0;band<3;band++){
          for(let f=0;f<count;f++){
            const l=[.044,.74,1.17][band]
            const u=cos(f*TAU/count)*r*l
            const v=sin(f*TAU/count)*r*l
            const V=y+v*.716-u*.39,U=z+u
            const x=skinWidth(U,V)+[.0057,.0039,-.0027][band]
            const color=skinHighlight(p,x,V,U).lerp(tint,[.39,.568,.3][band])
            at(c,a*x,Y+V,Z+U,color,head)
          }
          if(band)m.join(j0+count*(band-1),count,a<0)
        }
      }
    }
  }
}

export function sculpt(c){
  const p=pigments(c),m=c.m
  trunk(c,p)
  limbs(c,p)
  const skullStart=m.p.length/3
  face(c,p)
  mandible(c,p)
  faceScutes(c,p)
  const total=m.p.length/3
  c.extra.skinStrength=new Float32Array(total).fill(1)
  c.extra.skinFrequency=new Float32Array(total).fill(1)
  c.extra.skinFrequency.fill(1.34,0,skullStart)
  c.extra.skinFrequency.fill(1.92,skullStart)
  c.extra.skinStrength.fill(.687,skullStart)
  for(const [a,b] of c.eyePolish)c.extra.skinStrength.fill(.01,a,b)
}

function faceAnimation(r,t,w,alive,call,graze,charge,strike,down){
  const chirp=sin(t*16.1)*.5+.5,breath=sin(t*1.72)
  const chewing=.5+.5*sin(t*9.15+.53*sin(t*2.7))
  const rest=.006+.005*breath
  const chew=graze*(.017+.069*chewing)
  r.jaw.rotation.set(rest+chew+call*(.288+.053*chirp)+charge*.068+strike*.116+.056*down,
    graze*.026*sin(t*9.15+1.5),graze*.028*sin(t*9.15))
  r.tongue.rotation.x=-.006-.057*call-.019*chew
  const first=(t+84)%4.27
  const blink=max(smooth(.109,.013,abs(first-.394)),.73*smooth(.063,.014,abs(first-.682))*smooth(-.1,.56,sin(t*.381)))
  const squint=clamp(max(blink,down,.216*charge,.11*w,.18*call,.69*strike))
  const glance=(.114*sin(1.3*t)+.078*sin(2.26*t))*(1-charge)*alive
  const inhale=breath*.056+.21*call+.09*charge+.067*w+.044*call*chirp
  for(const a of sides){
    const suffix=a===1?'R':'L'
    const gaze=r['gaze'+suffix]
    gaze.rotation.set(.0,-glance+.037*a*sin(3.2*t),.091*a*sin(.79*t)*alive)
    r['naris'+suffix].scale.set(1,1+inhale,1+.32*inhale)
    const axis=r['lid'+suffix].userData.axis??=v3(-.286*a,0,.958).normalize()
    r['lid'+suffix].quaternion.setFromAxisAngle(axis,-a*.733*squint)
    r['rim'+suffix].quaternion.setFromAxisAngle(axis,a*.59*squint)
  }
  r.lungs.scale.set(1+.028*breath*alive+.027*call,1+.016*breath*alive+.012*call,1)
  r.throat.scale.set(1+.12*call+.026*breath*alive,1+.152*call+.022*chewing*graze,1+.227*call+.038*breath*alive+.082*graze*chewing)
}

export function animate(d,a,time,dt){
  const r=d.rig
  const out=a.state==='fallen',faint=d.down
  const alive=1-faint,w=d.walk*alive,t=time+a.id*.73471
  const phase=d.phase*TAU
  const pulse=a.call||0
  const call=d.paraCall=damp(d.paraCall??pulse,smooth(0,.719,pulse),pulse>.64?11:8,dt)*alive
  const strike=(a.strike||0)*alive
  const run=smooth(2.33,6.44,a.speed)*alive
  const charge=d.charge=damp(d.charge??0,a.state==='charge'?1:0,6.67,dt)*alive
  const alarm=d.paraAlert=damp(d.paraAlert??0,a.state==='alert'||a.state==='stalk'?1:0,5.51,dt)*alive
  const graze=smooth(.03,.93,d.grazing)*alive*(1-call)*(1-charge)*(1-alarm)
  const rest=clamp(1-run-alarm-charge-call-graze)*alive
  const swing=sin(phase), bounce=sin(phase*2-1.071)
  const slant=(sin(t*.849)*.092+sin(2.421*t)*.049)*alive
  // Shift weight on the hind hips before a fast stride or an attack.
  // Counter-rotate both femurs to retain the solver's planted foot targets.
  const wind=smooth(.29,.64,strike)*smooth(1,.66,strike)*(a.state==='recover'?0:1)
  const smack=smooth(.635,.988,strike)
  const balance=clamp(.65*run+.315*charge+.88*wind)*(1-.812*smack)
  const tilt=-.291*balance
  r.torso.rotation.x+=tilt
  r.torso.position.y+=d.spec.hind[0]*sin(tilt)
  r.torso.position.z=d.spec.hind[0]*(1-cos(tilt))
  for(const side of ['l','r']){
    const leg='b'+side,arm='f'+side
    r[leg+'hip'].rotation.x-=tilt
    const front=(side==='l'?1:-1)*swing
    const tuck=balance
    r[arm+'hip'].rotation.x=mix(r[arm+'hip'].rotation.x,.355+.226*front-.21*wind,tuck)
    r[arm+'knee'].rotation.x=mix(r[arm+'knee'].rotation.x,-.765+.11*front-.328*wind,tuck)
    r[arm+'ankle'].rotation.x=mix(r[arm+'ankle'].rotation.x,.611+.211*front,tuck)
    r[arm+'toes'].rotation.x=mix(r[arm+'toes'].rotation.x,.305,tuck)
  }
  const browse=graze*(.997+.015*sin(4*t)+.017*sin(6.23*t))
  const step=w*(1-.725*graze)
  r.neck.rotation.set(.029*sin(t*1.748)*rest+1.071*browse-.224*call-.103*alarm+.025*bounce*step+.527*run+.264*charge+.274*faint+.341*smack-.221*wind,
    slant*rest+.153*sin(.933*t)*graze+.096*alarm*sin(3.217*t)+.055*swing*w+.158*a.lean,.02*sin(t)*rest)
  r.cervical.rotation.set(.023*sin(t*1.66+.947)*rest+.59*browse-.096*call+.122*run+.194*smack-.071*alarm+.226*faint,
    .82*slant*rest+.066*graze*sin(2.287*t)+.093*alarm*sin(1.78*t),-.047*sin(t)*rest)
  const aim=.037*sin(t*1.062)+.021*sin(t*2.639)
  r.head.rotation.set(aim*rest-.561*graze-.24*call-.079*alarm-.09*run-.085*charge+.264*smack-.021*step*bounce+.22*faint,
    -.058*graze*sin(t*1.45)+.134*sin(t*.641)*rest+.136*sin(t*2.166)*alarm+.052*swing*step+.044*call*sin(t*6.2),
    .08*slant+.152*sin(1.62*t)*graze-.112*call-.207*smack)
  if(out){
    const gravity=(a.id%2===0?1:-1)*smooth(.12,.99,a.age)
    r.neck.rotation.y+=.443*gravity
    r.cervical.rotation.y+=.076*gravity
    r.head.rotation.z+=.184*gravity
  }
  // The generic head joint is parented to the base of the neck. Compose
  // this species' second cervical transform without altering the shared rig.
  r.head.position.set(0,d.spec.head[1]-2.914,d.spec.head[0]-1.929)
    .applyQuaternion(r.cervical.quaternion).add(r.cervical.position)
  r.head.quaternion.premultiply(r.cervical.quaternion)
  r.tail.rotation.x=.021*sin(.93*t)-.87*tilt+.031*run+.017*bounce*w
  r.tip.rotation.x=.04*sin(.93*t-.994)-.091*tilt
  r.end.rotation.x=.05*sin(.93*t-1.882)
  r.tail.rotation.y=.071*sin(t*.982)+.123*swing*w-.111*a.lean
  r.tip.rotation.y=.088*sin(t*.982-.633)+.111*sin(phase-.981)*w-.193*a.lean
  r.end.rotation.y=.1*sin(t*1.18-1.672)+.151*sin(phase-1.479)*w-.176*a.lean
  if(out){
    const gravity=(a.id%2===0?1:-1)*smooth(.111,.978,a.age)
    r.tail.rotation.y=mix(r.tail.rotation.y,-.205*gravity,abs(gravity))
    r.tip.rotation.y=mix(r.tip.rotation.y,-.022*gravity,abs(gravity))
    r.end.rotation.y*=1-abs(gravity)
  }
  faceAnimation(r,t,w,alive,call,graze,charge,strike,faint)
}
