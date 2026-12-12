import {Vector3,Quaternion,Matrix4} from 'three'
import {clamp,smooth,mix,noise,col,PI,TAU,DEG,rand,damp} from '../math.js'
import {spline} from '../sculpt.js'
import {height} from '../terrain.js'

const {sin,cos,abs,min,max,exp,sqrt,pow}=Math
const bell=x=>exp(-x*x)
const sides=[-1,1]
const sideName=side=>side===-1?'L':'R'

// Profiles in metres. The last coordinate tilts the cross section, keeping
// the shoulder continuous as the horizontal back turns into the rising neck.
const profile=[
  [-12.24,1.57,.012,.014,5],[-11.57,1.65,.074,.084,7],[-10.37,1.83,.136,.17,9],
  [-8.71,2.08,.22,.266,10],[-7.04,2.36,.346,.414,12],[-5.69,2.71,.478,.598,16],
  [-4.47,3.18,.623,.789,18],[-3.34,3.67,.886,1.138,15],[-2.22,3.936,1.317,1.552,7],
  [-1.14,4.021,1.619,1.896,2],[.037,4.13,1.791,2.132,0],[1.292,4.375,1.696,2.072,6],
  [2.41,4.676,1.468,1.862,16],[3.31,5.157,1.16,1.548,33],[3.947,5.843,.928,1.226,51],
  [4.364,6.574,.777,.989,66],[4.662,7.469,.68,.812,73],[4.886,8.382,.582,.694,76],
  [5.107,9.244,.487,.571,75],[5.342,10.03,.407,.489,69],[5.591,10.626,.358,.426,59],
  [5.881,11.027,.316,.376,44],[6.212,11.277,.296,.335,25],[6.488,11.373,.285,.287,6],
  [6.688,11.366,.249,.241,0],[6.805,11.34,.08,.105,0]
]
export function configure(S){
  S.body=profile.map(r=>r.slice(0,4))
  S.neck=profile[12][0]
  S.head=[profile[23][0],profile[23][1]]
  S.jaw=[S.head[0]+.16,S.head[1]-.151]
  S.tail=-2.866
  S.hind=[-1.855,4.025,1.001,.8,.099]
  S.front=[2.22,4.56,1.067,.735,.048]
  S.palette=[0x697f82,0x293f4d,0xc0ad88,0xb7773e,0x18272b]
}

function addSpine(c){
  const {m,neck,head,tail,tip,end,torso}=c
  const p=(name,i,parent)=>m.joint(name,0,profile[i][1],profile[i][0],parent)
  const n1=p('cervical1',14,neck),n2=p('cervical2',16,n1),n3=p('cervical3',18,n2)
  const n4=p('cervical4',20,n3),n5=p('cervical5',22,n4)
  m.joints[head].parent=n5
  const last=p('tailWhip',2,end)
  const zones=[[2,last],[3,end],[5,tip],[7.46,tail],[12,neck],[14,n1],[16,n2],[18,n3],[20,n4],[22,n5],[23.25,head]]
  return t=>{
    const tailSegment=t<9.5
    let a=tailSegment?last:torso
    for(let i=tailSegment?0:4;i<(tailSegment?4:zones.length);i++){
      const [center,b]=zones[i]
      const prev=tailSegment?b:a,next=tailSegment?(zones[i+1]?.[1]===neck?torso:zones[i+1][1]):b
      const start=i===4?10.39:i===0?1.27:(center+zones[i-1][0])*.5
      const finish=i===3?8.923:i===zones.length-1?24.12:(center+zones[i+1][0])*.5
      if(t<start)return prev
      if(t<=finish)return [prev,next,mix((t-start)/(finish-start),smooth(start,finish,t),.45)]
      a=next
    }
    return tailSegment?torso:head
  }
}

// The shared skeleton sets up head before the new cervical chain. Put all
// parents before their children, then remap all four influence slots.
function orderJoints(m){
  const original=m.joints,oldToNew=[],sorted=[]
  function add(i){
    if(oldToNew[i]!==undefined)return oldToNew[i]
    const b={...original[i]}
    if(b.parent!==null)b.parent=add(b.parent)
    const k=sorted.length
    sorted.push(b);m.byName[b.name]=k;oldToNew[i]=k
    return k
  }
  original.forEach((b,i)=>add(i))
  for(let i=0;i<m.bones.length;i++)m.bones[i]=oldToNew[m.bones[i]]
  m.joints=sorted
}

function hideColor(pal,x,y,z,q,span){
  const [base,dark,belly,mark,ink]=pal
  const coarse=noise(1.41*span+.3*q,.88*y+.62*x+3.1*q)
  const mottling=noise(3.54*z+1.9*y,3.7*x-2.6*y)
  const grain=noise(14*z-3*y,11*x+9*y)
  const neck=smooth(12.5,17,span)
  const side=q+.081*mottling+.133*coarse
  const c=base.clone().lerp(dark,smooth(-.21,.93,side)*.78)
  // The reticulation is continuous from haunch to throat. Its irregular
  // gold edges fade into the underside instead of forming a repeated stripe.
  const retic=sin(span*3.774+coarse*.91+1.133*sin(q*4.77+span))*.305+
    .39*coarse+.16*mottling+.17*sin(span*1.976+q*7.31)
  const active=smooth(-.55+neck*.21,.19,side)*smooth(1.22,.63,side)
  c.lerp(dark,smooth(-.15,.31,retic)*active*.84)
  c.lerp(mark,smooth(-.155,-.523,retic)*active*(.72+.21*neck))
  c.lerp(belly,smooth(.13,.006,abs(retic+.372))*active*.37)
  c.lerp(belly,smooth(-.251,-.816,side)*.952)
  c.lerp(ink,.443*smooth(.798,1,side))
  const line=abs(q-.045-.061*sin(span*2.345)-.08*mottling)
  c.lerp(mark,.4*smooth(.14,.013,line)*smooth(.14,.59,-coarse+.39))
  return c.multiplyScalar(.909+.102*grain+.073*mottling+.092*coarse)
}
function skinBody(c,bind){
  const {m,pal}=c
  const n=56,counts=[3,4,5,6,6,7,8,10,10,11,12,12,12,12,12,11,10,10,10,10,9,8,7,5,3]
  const top=[]
  let started=false
  for(let i=0;i<profile.length-1;i++){
    for(let j=0;j<counts[i]+(i===profile.length-2?1:0);j++){
      const t=i+j/counts[i], [z,y,w,h,ang]=spline(profile,t)
      const ca=cos(ang*DEG),sa=sin(ang*DEG),skin=bind(t)
      const shoulder=bell((t-11.94)/1.23),hip=bell((t-8.51)/1.16)
      const flank=bell((t-10.08)/1.55)
      const nr=smooth(12,15,t)*smooth(24,22,t)
      const stretch=smooth(1.93,7,t)*smooth(25,23,t)
      const base=m.p.length/3
      for(let k=0;k<n;k++){
        const a=k*TAU/n,s=cos(a),q=sin(a)
        const wave=sin(12.15*t+3.966*q+.651*sin(7.5*q+t)+.202*sin(19*t))
        const cross=cos(4.861*t+4.17*q+1.68*sin(2.975*q+t))
        const fold=pow(max(0,wave),4)*(.29+.27*cross+.4*abs(s))
        const ridges=smooth(.56,.982,q)*.049+smooth(.841,1,q)*.019
        const belly=smooth(-.72,-.99,q)
        const soft=bell((q+.036)/.53)
        const tensing=(shoulder*.133+hip*.115)*soft
        const neckTendon=nr*(bell((q+.27)/.135)*.042+bell((q-.522)/.17)*.067-bell((q-.31)/.107)*.025)
        const fluting=nr*belly*(.072+.019*sin(2*t))
        const rib=flank*soft*.018*sin(t*12.7-2.57*q)
        const crossHide=sin(q*22+1.63*t+1.18*sin(5*q+3*t))
        const wrinkling=stretch*(-.037*fold+.0081*crossHide*soft+.004*noise(37*s+t,23*q+t*9))
        const dx=1+wrinkling+tensing+neckTendon+rib
        const dy=1+wrinkling*.923+stretch*ridges+fluting+belly*flank*.029
        const X=w*s*dx
        const Y=y+h*q*dy*ca
        const Z=z-h*q*dy*sa
        const paint=hideColor(pal,X,Y,Z,q,t)
        const underArm=bell((q+.565)/.421)*(.52*shoulder+.57*hip)
        paint.multiplyScalar((1-underArm)*(1-.271*fold+.04*crossHide))
        m.point(X,Y,Z,paint,skin)
        if(k===n/4)top.push([X,Y,Z,t,ang])
      }
      if(started)m.join(base-n,n)
      started=true
    }
  }
  // Flat, irregular keratin scales rise gently along the vertebral ridge.
  const seed=rand(3671)
  for(let i=8;i<top.length-8;i+=2){
    const [,y,z,t,angle]=top[i],s=smooth(1.7,7,t)*smooth(23.7,18,t)
    if(!s||seed()<.17)continue
    const radius=(.058+.039*seed())*(.53+.47*s)
    const a=angle*DEG,d=radius*(.629+.48*seed()),r=.84*radius
    const ps=(l,xrad,zrad,back)=>[0,y+l*cos(a)-back*sin(a),z-l*sin(a)-back*cos(a),xrad,zrad]
    m.loft([ps(-r*.941,r*.7,r,0),ps(-r*.184,r,r*1.36,0),ps(d*.53,r*.49,r*.742,.021),ps(d,.001,.001,.043)],
      (x,y,z,s,q,u)=>pal[4].clone().lerp(pal[1],u).lerp(pal[3],u*u*.29),bind(t),7,1)
  }
}

// The top of each pillar meets the barrel at a shallow angle. Evaluate
// the matching section of the barrel and carry its pigment round the seam.
function socket(y,z){
  let low=5.52,high=14.85
  for(let i=0;i<10;i++){
    const t=(low+high)*.5,[cz,cy,w,h,ang]=spline(profile,t)
    if((y-cy)*sin(ang*DEG)+(z-cz)*cos(ang*DEG)>0)low=t
    else high=t
  }
  const t=(low+high)*.5,[cz,cy,w,h,ang]=spline(profile,t)
  const q=((y-cy)*cos(ang*DEG)-(z-cz)*sin(ang*DEG))/h
  if(abs(q)>=.98)return null
  const shoulder=bell((t-11.94)/1.23),hip=bell((t-8.51)/1.16)
  const expand=(shoulder*.133+hip*.115)*bell((q+.036)/.53)
  return {x:w*sqrt(1-q*q)*(1+expand),q,t}
}
function columns(c){
  const {m,pal,torso,S}=c
  const [base,dark,belly,mark,ink]=pal
  const mud=col(0x67503f)
  // Reuse the engine's exact hip/knee/ankle pivots for terrain and collision
  // poses, replacing the shared three-toed foot with sauropod hands and feet.
  const streams=[m.p,m.indices,m.c,m.weights,m.bones],start=streams.map(s=>s.length)
  c.legs()
  streams.forEach((s,i)=>s.length=start[i])
  for(const a of sides)for(const fore of [true,false]){
    const [z,y,w,r]=fore?S.front:S.hind
    const name=(fore?'f':'b')+(a<0?'l':'r')
    const hip=m.byName[name+'hip'],knee=m.byName[name+'knee']
    const heel=m.byName[name+'ankle'],foot=m.byName[name+'toes']
    const K=m.joints[knee],H=m.joints[heel],F=m.joints[foot]
    const x=w*a
    const X=F.x,Y=F.y,Z=F.z
    const L=fore?.463:.551,D=fore?.531:.692
    const legProfile=[
      [x*.745,y+1.339,z-.38,.062,.105],[x*.824,y+1.137,z-.291,.447,.64],
      [x*.89,y+.727,z-.116,.719,.953],[x*.976,y+.305,z-.019,r*1.096,r*1.326],
      [x*1.028,y-.223,z+.055,r*1.028,r*1.239],
      [x*1.074,mix(y,K.y,.422),mix(z,K.z,.236),r*.931,r*1.063],
      [x*1.086,mix(y,K.y,.731),mix(z,K.z,.74),r*.737,r*.912],
      [K.x,K.y+.126,K.z,r*.701,r*.842],[K.x,K.y-.124,K.z+.062,r*.735,r*.843],
      [mix(K.x,H.x,.35),mix(K.y,H.y,.374),mix(K.z,H.z,.403),r*.676,r*.796],
      [H.x,H.y+.327,H.z+.012,r*.592,r*.628],
      [H.x,H.y+.082,H.z,r*.605,r*.633],
      [H.x,H.y-.054,H.z,r*.638,r*.652],
      [H.x,H.y-.131,H.z+.014,r*.595,r*.609],
      [X,Y+.372,mix(H.z,Z,.645),L*.933,D*.721],
      [X,Y+.114,Z,L,D*.923],[X,.188,Z+.035,L*1.08,D*1.042],
      [X,.086,Z+.047,L*1.088,D*1.064],[X,.025,Z+.053,L*.991,D*.98],
      [X,.008,Z+.053,L*.857,D*.845],[X,.006,Z,.019,.019]
    ]
    const weights=(x2,y2)=>{
      if(y2>y-.661)return [torso,hip,smooth(y+.85,y-.661,y2)]
      if(y2>K.y-.61)return [hip,knee,smooth(K.y+.61,K.y-.61,y2)]
      if(y2>H.y-.357)return [knee,heel,smooth(H.y+.487,H.y-.357,y2)]
      return [heel,foot,smooth(Y+.343,Y-.088,y2)]
    }
    let neighbor=null
    const legColor=(px,py,pz,side,q)=>{
      const s=side*a,n=noise(pz*5+px*2,py*7)
      const shoulder=smooth(y-.89,y+.38,py)
      const folds=.6*sin(py*22+3.16*q+1.24*sin(4*s+py*3))+.36*sin(py*33+q*7)
      const shoulderQ=(py-y)*.561
      const c=hideColor(pal,px,py,pz,mix(-.181+.156*s+.121*q,shoulderQ,smooth(y-1.11,y+.17,py)),fore?11.784+.868*(pz-z):8.324+.961*(pz-z))
        .lerp(base,.63*(1-shoulder)).lerp(dark,.375*smooth(y+.17,.665,py))
        .lerp(belly,.279*smooth(-.23,-.81,s))
      const mottled=smooth(.099,.782,noise(px*3.661+py*2.82,pz*2.971+py*.597))*smooth(.55,1,s)
      c.lerp(mark,.261*mottled).lerp(ink,.3*smooth(.85,.41,py))
      c.lerp(mud,.41*smooth(.695,.109,py+n*.227))
      if(neighbor){
        const edge=smooth(.427,.047,abs(abs(px)-neighbor.x))*smooth(2.783,y+.055,py)
        c.lerp(hideColor(pal,px,py,pz,neighbor.q,neighbor.t),.941*edge)
      }
      const occlusion=.912+.069*s-.274*smooth(.626,1,1-abs(s))*smooth(1.5,2.77,py)
      return c.multiplyScalar(occlusion*(.919+.101*n+.086*folds)*(1-.633*smooth(.21,.045,py)))
    }
    m.loft(legProfile,legColor,weights,24,3,'down',(p,s,q)=>{
      const msk=bell((p.y-K.y)/.562)+bell((p.y-H.y)/.394)
      const striation=sin(p.y*19.28+2.764*q+1.52*sin(3.21*s+p.y*2))
      const wr=.014*striation*(.591+msk)+.006*sin(p.y*29+7*s)
      const soft=smooth(y+.5,1.9,p.y)*smooth(.203,.573,p.y)
      const tendon=bell((q-.061)/.214)*bell((p.y-1.618)/.81)*.039
      p.x+=s*((wr+tendon)*soft+.026*sin(q*8-p.y)*bell((p.y-y)/.78))
      p.z+=q*wr*soft
      neighbor=p.y>2.67&&abs(p.x)>.94?socket(p.y,p.z):null
      if(neighbor){
        const gap=abs(p.x)-neighbor.x
        const flare=.071*bell((gap+.035)/.157)*smooth(2.71,y,p.y)
        p.x+=a*flare
      }
      if(p.y<.46)p.z+=.013*sin(s*13.4)*smooth(.466,.107,p.y)
    })
    // Hind pes bears three short, inward-turned claws. The forehand has
    // just the single, thick pollex on the inside of its curved contact pad.
    const hornPaint=(px,py,pz,s,q,t)=>dark.clone().lerp(col(0x978064),.21+.53*t)
      .multiplyScalar(.775+.248*q+.067*cos(23*s+py*2))
    if(fore){
      const A=X-a*L*.77
      m.loft([[A,.283,Z+.052,.123,.127],[A-a*.088,.231,Z+.145,.116,.135],
        [A-a*.161,.153,Z+.249,.091,.112],[A-a*.186,.061,Z+.357,.018,.021]],hornPaint,foot,11,3)
    }else{
      for(let j=0;j<3;j++){
        const theta=(-.865+.665*j),tx=X+sin(theta)*a*L,tz=Z+cos(theta)*D+.026
        const k=1-.109*j
        m.loft([[tx-.029*a,.177,tz-.156,.161*k,.137*k],
          [tx,.196,tz-.039,.174*k,.153*k],[tx+.047*a,.152,tz+.095*k,.131*k,.123*k],
          [tx+.119*a,.079,tz+.197*k,.078*k,.062*k],
          [tx+.172*a,.044,tz+.233*k,.01,.009]],hornPaint,foot,10,2,'z')
      }
    }
  }
}

// Skull sections define the high nasal arch, orbit, cheek shelf and the
// broad muzzle as one continuous skull. z, dome, widest height, lip, width.
const eyeY=.139,eyeZ=.213
const cranium=[
  [-.388,.015,0,-.08,.011],[-.231,.207,.013,-.225,.25],[-.096,.311,.024,-.268,.33],
  [.022,.354,.028,-.269,.354],[.137,.396,.023,-.214,.358],[.245,.449,.018,-.179,.354],
  [.369,.537,.044,-.177,.338],[.482,.582,.062,-.197,.319],[.564,.563,.052,-.207,.307],
  [.666,.427,.02,-.209,.296],[.747,.285,-.011,-.207,.282],[.846,.175,-.054,-.218,.278],
  [.946,.124,-.082,-.241,.288],[1.074,.095,-.094,-.264,.291],[1.149,.066,-.114,-.266,.256],
  [1.207,-.009,-.126,-.237,.181],[1.228,-.077,-.137,-.188,.083],[1.236,-.116,-.135,-.153,.004]
]
const mandible=[
  [-.179,-.171,-.222,-.248,.064],[-.088,-.099,-.221,-.335,.219],[.067,-.104,-.219,-.374,.287],
  [.176,-.141,-.249,-.387,.288],[.267,-.168,-.248,-.379,.269],
  [.449,-.186,-.246,-.358,.245],[.691,-.211,-.276,-.368,.234],
  [.823,-.218,-.285,-.385,.24],[.985,-.246,-.318,-.426,.248],
  [1.098,-.274,-.344,-.433,.232],[1.166,-.292,-.356,-.399,.164],
  [1.207,-.322,-.343,-.37,.074],[1.215,-.337,-.344,-.35,.007]
]
function skull(c){
  const {m,pal,head,jaw,S}=c
  const headStart=m.p.length/3,detail=[]
  const [base,dark,belly,mark,ink]=pal,[Z,Y]=S.head
  const lip=col(0x392e2a),deep=col(0x201617),gum=col(0x51292b),tongue=col(0x974f48)
  function section(path,z){
    let u=0,v=path.length-1
    for(let i=0;i<13;i++){
      const t=(u+v)*.5
      if(spline(path,t)[0]<z)u=t
      else v=t
    }
    return spline(path,.5*(u+v))
  }
  function width(section,y,lower=false){
    const [z,U,C,D,W]=section,up=y>C
    const a=clamp((y-C)/(up?U-C:D-C))
    const q=pow(a,1/(lower?(up?.324:.79):(up?.954:.292)))
    let w=W*pow(max(0,1-q*q),lower?.376:.419)
    if(!lower){
      const orbit=bell((z-eyeZ)/.122)*bell((y-eyeY)/.098)
      const temple=bell((z+.049)/.114)*bell((y-.098)/.135)
      const cheek=bell((z-.13)/.209)*bell((y+.122)/.093)
      const rostrum=bell((z-.631)/.174)*bell((y-.072)/.128)
      const arch=bell((z-.472)/.193)*smooth(.039,.409,y)
      const t=(z-eyeZ)/.22
      const rim=bell((y-.218+.058*t*t)/.057)*bell(t*.882)
      const brow=bell((y-.246+.051*t*t)/.027)*bell(t*1.12)
      const pouch=bell((y-.071-.064*t*t)/.022)*bell(t*1.34)
      const fold=bell((y-.037-.053*t*t)/.013)*bell(t*1.77)
      const archBase=bell((y-.167-.134*t*t)/.185)*bell((z-.423)/.129)
      w+=-.019*orbit-.018*temple+.021*cheek-.021*rostrum-.029*arch
      w+=(1-a)*(.082*rim+.036*brow+.024*pouch+.01*fold-.019*archBase)
      w+=.0033*sin(24*z+14*y)*smooth(.74,.251,a)
    }
    return max(.00001,w)
  }
  const faceX=(z,y)=>width(section(cranium,z),y)
  function headColor(x,y,z,lower=false){
    const flecks=noise(z*27+x*6,y*31+x*10)+.54*noise(z*57,y*53)
    const n=noise(z*7.4+x*6,y*11+x)
    const wash=bell((y-.092-.116*sin(z*3.1))/.198)
    const crest=bell((z-.462)/.176)*smooth(.178,.55,y+n*.042)
    const band=bell((y-.147+.072*sin(z*3.1)-.027*n)/.089)
    const eye=bell((z-eyeZ)/.192)*bell((y-eyeY)/.105)
    const c=base.clone().lerp(dark,smooth(-.21,.36,y+.103*n))
    c.lerp(belly,smooth(.018,-.268,y+.076*n)*.594)
    c.lerp(dark,.64*wash).lerp(mark,.789*crest+.121*smooth(.12,.467,y))
    const brow=bell((y-.217+.039*((z-eyeZ)/.23)**2)/.046)*bell((z-eyeZ)/.19)
    c.lerp(mark,.427*band*(.697+.37*n)).lerp(ink,.897*eye).lerp(mark,.624*brow)
    if(lower)c.lerp(belly,smooth(-.037,-.416,y)*.687)
    if(!lower)c.lerp(belly,.292*bell((y+.164+.061*z)/.051))
    return c.multiplyScalar(.959+.165*n+.129*flecks)
  }
  function surface(path,bone,n,steps,lower){
    for(let j=0;j<=(path.length-1)*steps;j++){
      const section=spline(path,j/steps)
      const [z,u,center,d]=section,b=m.p.length/3
      for(let i=0;i<n;i++){
        const s=cos(i*TAU/n),q=sin(i*TAU/n)
        const y=center+(q>0?u-center:d-center)*pow(abs(q),lower?(q>0?.324:.79):(q>0?.954:.292))
        const x=Math.sign(s)*width(section,y,lower)*(j===(path.length-1)*steps?.01:1)
        const paint=headColor(x,y,z,lower)
        const mouthEdge=(lower?smooth(.57,.823,q):smooth(-.431,-.819,q))*smooth(1.235,1.126,z)
        paint.lerp(lip,mouthEdge*smooth(.16,.33,z)).lerp(deep,mouthEdge*.29)
        m.point(x,Y+y,Z+z,paint,bone)
      }
      if(j)m.join(b-n,n)
    }
  }
  surface(cranium,head,52,5,false)
  surface(mandible,jaw,32,4,true)

  // Soft tissue under the chin stretches with the mandible.
  m.loft([[-.411,-.112,.079,.063],[-.298,-.19,.147,.105],[-.177,-.261,.211,.144],
    [.008,-.34,.213,.124],[.183,-.345,.208,.07],[.427,-.319,.148,.037],[.56,-.297,.004,.004]]
    .map(([z,y,w,r])=>[0,Y+y,Z+z,w,r]),
    (x,y,z,s,q,t)=>headColor(x,y-Y,z-Z,true).multiplyScalar(.827+.106*sin(t*49+2*s)),
    (x,y,z,s,q,t)=>[head,jaw,smooth(.151,.88,t)],16,4,'z')
  const oralStart=m.p.length/3
  const tongueBone=m.joint('tongue',0,Y-.261,Z+.361,jaw)
  const gullet=[.144,.236,.357,.523,.736,.914,1.064,1.151,1.181]
  for(const lower of [false,true]){
    const path=gullet.map((z,i)=>{
      const [,u,C,d,w]=section(lower?mandible:cranium,z)
      return [0,Y+(lower?u-.006:d+.007),Z+z,w*(i===8?.154:.714),i===8?.008:.039]
    })
    m.loft(path,(x,y,z,s,q,t)=>deep.clone().lerp(gum,.67*s*s+.181*t),lower?jaw:head,14,2,'z')
  }
  m.loft([[.194,-.207,.044,.024],[.35,-.197,.136,.045],[.583,-.22,.168,.058],
    [.798,-.242,.18,.062],[.937,-.258,.133,.037],[1.021,-.288,.018,.014]]
    .map(([z,y,w,h])=>[0,Y+y,Z+z,w,h]),(x,y,z,s,q,t)=>gum.clone().lerp(tongue,
      smooth(.163,.88,t)*smooth(-.21,.711,q)),tongueBone,14,3,'z')
  // Rictal folds stay anchored inside both gums and pull inward as the
  // lower jaw opens. Closed contours keep the mouth opaque head-on, too.
  for(const a of sides){
    const n=20
    for(let j=0;j<=8;j++){
      const t=j/8,fold=sin(t*PI),b=m.p.length/3
      for(let i=0;i<n;i++){
        const s=cos(i*TAU/n),u=.5+.5*sin(i*TAU/n)
        const z=.14+(.436-.047*fold)*u
        const upper=section(cranium,z),lower=section(mandible,z)
        const y=mix(upper[3]+.042,lower[1]-.041,t)
        const x=a*mix(upper[4]*.698,lower[4]*.742,t)*(.995-.087*fold)+.042*s
        const paint=deep.clone().lerp(gum,.489+.297*u).lerp(lip,.42*(1-u))
        paint.multiplyScalar(.681+.615*abs(s)+.078*sin(20*u+fold))
        m.point(x,Y+y,Z+z,paint,[head,jaw,t])
      }
      if(j)m.join(b-n,n)
    }
  }
  detail.push([oralStart,m.p.length/3,.797])
  const enamel=m.p.length/3
  function toothPaint(x,y,z,s,q,t){
    return col(0xa08264).lerp(col(0xebd2a7),smooth(.078,.91,t)).multiplyScalar(.77+.158*s+.093*q)
  }
  for(const a of sides){
    // Short, broad spoon-shaped crowns at the front of the mouth.
    const crown=(x,y,z,reach,w,sign)=>m.loft([
      [x,y,z,w*.69,w*.64],[x,y+sign*reach*.52,z+.004,w,w*.892],
      [x,y+sign*reach*.92,z+.008,w*.839,w*.812],
      [x,y+sign*reach,z+.008,w*.481,w*.647],[x,y+sign*(reach+.004),z+.009,.001,.001]],
      toothPaint,sign<0?head:jaw,8,1,sign<0?'down':'up')
    for(let j=0;j<9;j++){
      const z=.633+.061*j,[,u,C,d,w]=section(cranium,z)
      const x=w*a*.651*(1-.17*smooth(6,8,j))
      crown(x,Y+d+.025,Z+z,.064+.01*sin(j*.869),.025,-1)
    }
    for(let j=0;j<3;j++){
      crown(a*(.021+.042*j),Y-.227,Z+1.151-.011*j,.078-.004*j,.021,-1)
      crown(a*(.021+.042*j),Y-.308,Z+1.126-.014*j,.054,.021,1)
    }
    for(let j=0;j<6;j++){
      const z=.806+.056*j,[,u,C,d,w]=section(mandible,z)
      const x=w*a*.62
      crown(x,Y+u-.021,Z+z,.046,.023,1)
    }
  }
  detail.push([enamel,m.p.length/3,.431])
  // Orbital rim, cornea, movable eyelids and nasal muscles lie on
  // the analytic skull surface, including on the far side of the muzzle.
  for(const a of sides){
    const key=sideName(a)
    function disk(z,y,w,h,ang,bone,layers,n,profile){
      const ca=cos(ang),sa=sin(ang)
      for(let j=0;j<=layers;j++){
        const d=max(.003,j/layers),start=m.p.length/3
        for(let i=0;i<n;i++){
          const s=cos(i*TAU/n),q=sin(i*TAU/n),u=d*w*s,v=d*h*q
          const pz=z+ca*u-sa*v,py=y+sa*u+ca*v
          const [relief,color]=profile(d,s,q,pz,py)
          m.point(a*(faceX(pz,py)+relief),Y+py,Z+pz,color,bone)
        }
        if(j)m.join(start-n,n,a<0)
      }
    }
    const ex=faceX(eyeZ,eyeY)
    const lid=m.joint('lid'+key,a*ex,Y+eyeY,Z+eyeZ,head)
    const orbit=m.joint('iris'+key,a*ex,Y+eyeY,Z+eyeZ,head)
    const nz=.937,ny=.016,nose=m.joint('naris'+key,a*faceX(nz,ny),Y+ny,Z+nz,head)
    const gloss=col(0x141c20),iris=col(0xb17b38),black=col(0x090d10)
    const eyeStart=m.p.length/3
    disk(eyeZ,eyeY,.073,.047,.032,head,5,20,(d,s,q)=>[
      .029*(1-d*d)-.002,gloss.clone().lerp(black,.571*d+.251*q)])
    disk(eyeZ+.007,eyeY-.003,.031,.029,.015,orbit,7,24,(d,s,q)=>[
      .031-.005*d*d,black.clone().lerp(iris,smooth(.49,.65,d)*(1-smooth(.798,1,d))*(.653-.351*q+.13*cos(13*s)))])
    disk(eyeZ+.018,eyeY+.008,.0051,.0042,0,orbit,2,9,(d)=>[.0333-d*.001,0xdee6dc])
    disk(eyeZ+.012,eyeY+.009,.0023,.0013,0,orbit,2,7,(d)=>[.0333-d*.001,0x8db7bd])
    detail.push([eyeStart,m.p.length/3,0])
    for(const upper of [true,false]){
      const horizontal=16,vertical=5
      for(let j=0;j<=vertical;j++){
        const t=j/vertical,b=m.p.length/3
        for(let i=0;i<=horizontal;i++){
          const f=i/horizontal*2-1,bulge=max(0,1-f*f),aY=upper?.034:-.022
          const py=eyeY+.005*f+bulge*aY+(upper?1:-1)*t*(.047+.012*bulge)
          const pz=eyeZ+f*(.082+.034*t)
          const relief=bulge*(.043+.004*sin(t*PI))-.051*t*t+.004*(1-bulge)
          const color=headColor(a*ex,py,pz).lerp(ink,.691*(1-t)).lerp(mark,.161*bell((t-.25)/.15))
          m.point(a*(faceX(pz,py)+relief),Y+py,Z+pz,color,upper?[head,lid,bulge*(1-t)]:head)
        }
        if(j){
          for(let k=0;k<horizontal;k++){
            const l=b-horizontal-1+k,r=l+1
            if(upper===(a>0))m.indices.push(l,b+k,r,r,b+k,b+k+1)
            else m.indices.push(l,r,b+k,r,b+k+1,b+k)
          }
        }
      }
    }
    function crease(points,shade,bone=head){
      m.loft(points.map(([z,y,r,offset=0])=>[a*(faceX(z,y)+offset),Y+y,Z+z,r,r*.79]),shade,bone,7,2,'z')
    }
    disk(nz,ny,.088,.046,-.325,nose,9,24,(d,s,q,z,y)=>{
      const rim=smooth(.419,.651,d)
      const c=ink.clone().lerp(black,.811).lerp(headColor(0,y,z),rim).lerp(mark,.094*rim)
      return [.011+.016*bell((d-.709)/.17)-.024*smooth(.731,1,d),c.multiplyScalar(1+.223*q)]
    })
    disk(-.111,.044,.039,.017,.823,head,4,10,(d,s,q)=>[
      .003+.002*d,dark.clone().lerp(black,smooth(.9,.417,d))])
    const rnd=rand(a<0?741:692)
    for(let j=0;j<29;j++){
      const u=rnd(),v=rnd(),z=.006+u*.661,y=-.123+.133*v+.061*sin(z*6.38)
      const w=.009+rnd()*.021,h=w*(.5+.518*rnd())
      const color=headColor(a*.31,y,z).lerp(rnd()<.426?belly:dark,.102+.27*rnd())
      disk(z,y,w,h,-.185+rnd()*.132,head,2,7,(d,s,q)=>[
        .0038+.004*q-.006*d*d,color.clone().multiplyScalar(.835+.22*q)])
    }
    for(let j=0;j<3;j++){
      const t=.026*j
      crease([[.439,-.087-t,.001],[.565,-.102-t,.009],[.679,-.112-t,.007],[.835,-.107-t,.002]],
        (x,y,z,s,q)=>headColor(x,y-Y,z-Z).multiplyScalar(.655+.239*q))
    }
  }
  const freq=c.extra.skinFrequency=new Float32Array(m.p.length/3).fill(1.127)
  const amount=c.extra.skinStrength=new Float32Array(m.p.length/3).fill(.931)
  freq.fill(2.161,headStart)
  amount.fill(.813,headStart)
  for(const [from,to,multiplier] of detail)amount.fill(multiplier,from,to)
}

export function sculpt(c){
  const bind=addSpine(c)
  skinBody(c,bind)
  columns(c)
  skull(c)
  orderJoints(c.m)
}

const scratchHip=new Vector3(),scratchKnee=new Vector3(),scratchHeel=new Vector3()
const scratchFoot=new Vector3(),invBody=new Quaternion(),xAxis=new Vector3(1,0,0)
const bodyFrame=new Matrix4()
const neckKeys=['neck','cervical1','cervical2','cervical3','cervical4','cervical5']
const tailKeys=['tail','tip','end','tailWhip']
const brace=[.111,.087,.134,.061,-.028,-.136]
const foldedTail=[.353,-.231,-.059,-.021]
const collapsedNeck=[.186,.104,.041,0,0,0]
const browse=[.106,.151,.172,.177,.083,-.123]
const pull=[-.084,-.126,-.142,-.107,-.048,.119]
const rest=[.157,.217,.294,.243,.177,.133]

// Long, nearly straight load-bearing legs need a four-beat walk rather than
// the generic bent-knee stride. Use the same travelled phase and solve
// against the projected ground throughout stance, even while the shoulders
// roll and the knees move outwards to clear the body in the recovery phase.
function surfaceHeight(a,scale,x,z){
  const e=bodyFrame.elements
  const u=a.x+scale*(e[0]*x+e[8]*z),v=a.z+scale*(e[2]*x+e[10]*z)
  const tilt=e[1]*x+e[9]*z
  const first=((height(u,v)-a.y)/scale-tilt)/e[5]
  return ((height(u+scale*e[4]*first,v+scale*e[6]*first)-a.y)/scale-tilt)/e[5]
}
function placeFoot(d,a,leg,preview,walk,run,stomp,hit,roll){
  const rig=d.rig,base=rig.torso
  const {prefix:key,side,front,y,z,dir,foot,linkA,linkB,linkC}=leg
  const hip=rig[key+'hip'],knee=rig[key+'knee'],heel=rig[key+'ankle'],toes=rig[key+'toes']
  const p=(d.phase+(side===1?.5:0)+(front?.744:0))%1
  const planted=mix(.693,.57,run)
  const stride=d.spec.hind[1]*mix(.624,.878,run)/mix(.635,.45,run)
  const u=clamp((p-planted)/(1-planted))
  const k=p<=planted?planted*.5-p:-planted*.5+u*u*(3-2*u)-u*(1-planted)
  const travel=walk*k*stride
  const arc=pow(max(0,sin(PI*u)),1.57)*walk
  const raise=front?stomp:0
  const reach=front?hit:0
  const lift=arc*(.357+.197*run)+raise*1.168
  const angle=arc*(.31-.53*u)+raise*.44
  const x=foot[0]+side*(.138*arc+.071*raise)
  const footZ=foot[2]+travel+.866*reach+.499*raise
  const scale=a.size*d.spec.size
  let terrain=0,slopeX=0,slopeZ=0
  if(!preview&&!roll){
    terrain=surfaceHeight(a,scale,x,footZ)
    const pitch=(surfaceHeight(a,scale,x,footZ-.41)-surfaceHeight(a,scale,x,footZ+.41))/.82
    const bank=(surfaceHeight(a,scale,x+.41,footZ)-surfaceHeight(a,scale,x-.41,footZ))/.82
    const weight=1-smooth(.06,.32,lift)
    slopeX=clamp(pitch,-.37,.37)*weight
    slopeZ=clamp(bank,-.37,.37)*weight
  }
  const fp=scratchFoot.set(x,foot[1]+clamp(terrain,-.702,.702)+lift-.012,footZ)
  const hp=scratchHip.set((front?d.spec.front[2]:d.spec.hind[2])*side,y-d.spec.hind[1],z+.185*travel+.181*reach)
    .applyQuaternion(base.quaternion).add(base.position)
  const [A,bA]=linkA,[B,bB]=linkB,[C,bC]=linkC
  const shank=bC+.181*travel+.31*arc+.219*raise
  const hh=scratchHeel.set(mix(hp.x,fp.x,.916),fp.y+C*cos(shank),fp.z-C*sin(shank))
  const dz=hh.z-hp.z,dy=hp.y-hh.y,D=max(.12,sqrt(dz*dz+dy*dy))
  const extension=clamp((A*A+D*D-B*B)/(2*D),D*.28,D*.69)
  const fold=sqrt(max(.0021,A*A-extension*extension))
  const bend=dir*min(.991,fold*.736+.083*arc+.054)
  const kn=scratchKnee.set(mix(hp.x,hh.x,.701)+side*(arc*.204+raise*.173),
    hp.y+(-dy*extension+dz*bend)/D,hp.z+(dz*extension+dy*bend)/D)
  const alpha=bA-Math.atan2(kn.z-hp.z,hp.y-kn.y)
  const beta=bB-Math.atan2(hh.z-kn.z,kn.y-hh.y)
  const gamma=bC-shank
  hip.position.copy(hp).sub(base.position).applyQuaternion(invBody)
  hip.quaternion.setFromAxisAngle(xAxis,alpha).premultiply(invBody)
  knee.position.copy(kn).sub(hp).applyAxisAngle(xAxis,-alpha)
  knee.rotation.set(beta-alpha,0,roll*(side*roll<0?.209:-.142))
  heel.position.copy(hh).sub(kn).applyAxisAngle(xAxis,-beta)
  heel.rotation.set(gamma-beta,0,0)
  toes.position.copy(fp).sub(hh).applyAxisAngle(xAxis,-gamma)
  toes.rotation.set(angle-gamma+slopeX,side*(front?.028:.069),slopeZ)
}

export function animate(d,a,time,dt,preview){
  const r=d.rig,fallen=a.state==='fallen',feeding=a.state==='graze'
  const alive=fallen?1-smooth(.06,.68,a.age):1
  const pulse=a.call||0,lean=a.lean||0,strike=a.strike||0
  const t=time+a.id*2.174
  const moving=smooth(.054,.547,d.walk)*(1-d.down)
  const phase=TAU*d.phase
  const tempo=smooth(.5,2.4,a.speed/(a.size*d.spec.hind[1]))
  const charge=a.state==='charge',alert=(a.state==='alert'&&a.alert>0)||a.state==='stalk'
  const warn=alert||charge||a.state==='recover'
  const fresh=!d.sauropod||time<d.sauropod.time-1e-5
    ||(preview&&(time===0||dt===0&&abs(time-d.sauropod.time)>.05))
  const motion=d.sauropod??={time,turn:0,defend:0,eat:0,voice:0,callStart:0,lastStrike:0,
    surge:0,step:0,bump:0,compression:0,press:0,push:0,lunge:0,sway:0,slam:false,
    pitch:new Float32Array(6),yaw:new Float32Array(6)}
  const blend=(v,to,rate)=>fresh?to:damp(v,to,rate,dt)
  motion.time=time
  motion.turn=blend(motion.turn,lean,3.8)
  motion.defend=blend(motion.defend,charge?1:warn?.41:0,4)
  motion.eat=blend(motion.eat,feeding?1:0,2.48)
  motion.callStart=blend(motion.callStart,pulse,12)
  motion.voice=blend(motion.voice,motion.callStart,8)
  const swing=motion.turn*alive,guard=motion.defend*alive
  const g=d.grazing*alive,call=motion.voice*alive
  // The strike pulse also fades through its lift range after impact.
  // Latch the landing so both feet stay down during recovery.
  if(fresh||strike<.1||!charge)motion.slam=false
  if(strike>.986||strike<motion.lastStrike-.002&&!fresh)motion.slam=true
  motion.lastStrike=strike
  const lifted=charge&&!motion.slam?smooth(.27,.609,strike)*(1-smooth(.63,.994,strike)):0
  motion.press=blend(motion.press,smooth(.13,.74,strike),14)
  motion.step=blend(motion.step,lifted,24)
  motion.surge=blend(motion.surge,motion.step,11)
  motion.push=blend(motion.push,smooth(.23,.99,strike),10)
  motion.lunge=blend(motion.lunge,motion.push,21)
  motion.bump=blend(motion.bump,smooth(.678,.985,strike),8.6)
  motion.compression=blend(motion.compression,motion.bump,20)
  const stride=alive*moving*(1-motion.press)
  const stamp=motion.surge*alive,hit=motion.lunge*alive,impact=motion.compression*alive
  const breath=sin(t*1.5)*alive
  const posture=d.down*(fallen?.58:1)
  const chew=(.5+.5*sin(t*5.31+.25*sin(t*2.04)))*motion.eat*alive
  const roll=fallen?smooth(.08,.98,a.age)*(a.id%2===0?-1:1):0
  motion.sway=blend(motion.sway,stride,16)
  const xTrot=.065*motion.sway*sin(phase-.58)
  const bob=.021*breath+motion.sway*(-.056-.035*cos(phase*2+.59))-.618*posture+.174*stamp-.201*impact
  r.torso.position.set(xTrot+.123*stamp,d.spec.hind[1]+bob,.28*hit-.133*stamp)
  r.torso.rotation.set(.013*motion.sway*sin(phase*2-.448)-.12*stamp+.084*impact-.021*call,
    .015*motion.sway*sin(phase+.37)+.034*swing,.016*motion.sway*sin(phase+.117)+.049*swing)
  invBody.copy(r.torso.quaternion).invert()
  bodyFrame.makeRotationFromQuaternion(d.mesh.quaternion)
  for(const limb of d.limbs)placeFoot(d,a,limb,preview,stride,tempo,motion.step*alive,hit,roll)

  // A glance starts in the skull and travels into the lower neck. During
  // browsing the middle vertebrae curve down while the poll compensates,
  // keeping the muzzle level. The shoulders absorb the stomp first.
  const scan=(1-.844*guard)*(1-.831*posture)
  const curl=sin(t*.386+.44*sin(t*.718))
  // Filter cumulative angles in the shoulder frame. The upper joints trail
  // the lower ones, letting the massive neck absorb a sudden footfall.
  let pitch=r.torso.rotation.x,yaw=r.torso.rotation.y
  let prevPitch=pitch,prevYaw=yaw
  for(let i=0;i<neckKeys.length;i++){
    const n=i/5,lag=(5-i)*.205,phaseTime=t-lag
    const sway=.036*sin(phaseTime*.592)+.017*sin(phaseTime*1.193)
    const cant=.016*sin(phaseTime*.749+.12*i)+.013*sin(phaseTime*1.41)
    const nod=.018*sin(phaseTime*.751+.234*i)+.012*sin(phaseTime*1.723)
    const protect=.844*guard*brace[i]
    const shock=(.118*impact-.056*stamp)*cos(n*PI)*.851
    const check=call*pull[i]*(.721+.24*n)
    pitch+=alive*nod*scan+check+g*browse[i]+protect+rest[i]*posture+shock
      +motion.sway*.015*sin(phase*2+.707*i)
    yaw+=alive*(sway*scan+.033*swing+.041*motion.sway*cos(phase-.51*i))+.051*stamp*(1-n)
    const z=alive*(cant*scan-.041*swing-.018*motion.sway*cos(phase-.459*i)-.021*curl*g)+roll*collapsedNeck[i]
    const rate=9-3.5*n
    motion.pitch[i]=blend(motion.pitch[i],pitch,rate)
    motion.yaw[i]=blend(motion.yaw[i],yaw,rate)
    r[neckKeys[i]].rotation.set(motion.pitch[i]-prevPitch,motion.yaw[i]-prevYaw,z,'YXZ')
    prevPitch=motion.pitch[i];prevYaw=motion.yaw[i]
  }
  const poll=alive*(.079*sin(.68*t)+.021*sin(1.864*t))*scan
  const tuck=.166*guard+.191*call-.138*chew*g
  r.head.rotation.set(poll-.211*g-tuck+.233*posture+.15*hit,
    scan*alive*(.224*sin(.773*t)+.089*sin(1.43*t))+.128*swing,
    scan*alive*(.047*sin(t*.811)+.052*curl)+.065*hit,'YXZ')
  r.jaw.rotation.set(-.029+.124*chew+.336*call+.054*guard+.068*posture+.011*breath,
    .026*sin(t*5.31)*motion.eat,.012*chew)
  r.tongue.rotation.x=.066*sin(t*5.31+.71)*motion.eat-.062*call
  for(const a of sides){
    const key=sideName(a)
    const glance=clamp(sin(t*1.018+.25)+.931*sin(t*2.32),-1,1)*alive
    const lids=pow(max(0,cos(t*1.206+a*.006)),274)
    r['lid'+key].position.y=eyeY-.059*max(lids,d.down)
    r['iris'+key].position.z=eyeZ+.0036*glance-.003*guard
    r['iris'+key].position.y=eyeY-.0017*breath-.004*guard
    const flare=1+.103*breath+.191*guard+.081*stamp+.138*call
    r['naris'+key].scale.set(1,flare,1+(flare-1)*.471)
  }
  const cy=cos(a.yaw),sy=sin(a.yaw),factor=a.size*d.spec.size
  let clear=0
  if(!preview&&!fallen)for(let k=5;k<13;k+=2){
    const y=(height(a.x-sy*k*factor,a.z-cy*k*factor)-a.y)/factor
    clear=max(clear,(y-.781)/k-d.terrainPitch)
  }
  const tailLift=clamp(clear,0,.57)
  for(let i=0;i<4;i++){
    const b=r[tailKeys[i]]
    const lateral=alive*((.09+.031*i)*sin(t*.826-i*.585)+.06*stride*sin(phase-.763*i)-.129*swing)
    b.rotation.set(alive*(.033*sin(t*.944-.788*i)+.015*stride*cos(phase-.644*i))
      +tailLift*(i===0?.793:i===1?.517:0)+.078*stamp-.032*impact,lateral+.061*hit+foldedTail[i]*roll,.004*breath)
  }
}
