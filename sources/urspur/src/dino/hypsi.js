import {height} from '../terrain.js'
import {PI,TAU,clamp,smooth,mix,damp,noise,col,v3} from '../math.js'
import {spline} from '../sculpt.js'

const {abs,sin,cos,sqrt,exp,max,min,hypot}=Math
const sides=[-1,1]
const gauss=x=>exp(-x*x)
const tint=(old,a,t)=>old.clone().lerp(a,clamp(t))
const cloud=(x,y,z)=>.16*noise(x*8+y*4,z*6)+.102*noise(z*18,y*16-x*10)+.071*noise(y*47,z*53+x*28)
const tag=(i)=>i<0?'L':'R'
const kneePoint=v3(),elbowPoint=v3()

export function configure(S){
  // The resting radius used for rolling over is in the local sculpt's units.
  S.radius=.691
}

function paint(c){
  const [base,dark,belly,mark,ink]=c.pal
  const olive=col(c.rare?0xcfbea4:0x818355), rust=col(c.rare?0xe9bf91:0x97452d)
  const blaze=col(c.rare?0xffdea6:0xf28a2b),cream=col(c.rare?0xfffcf6:0xffe6af)
  const warm=col(c.rare?0xd89887:0x653324),teal=col(c.rare?0xa2938d:0x29413a)
  const beak=col(c.rare?0x7d5a50:0x302b26),ivory=col(c.rare?0xfae8c6:0xc2a271)
  function hide(x,y,z,s,q){
    const l=abs(x), grain=cloud(l,y,z), f=q+.37*grain
    const stripe=z*13.9+sin(4.4*z+8.7*l)+.93*sin(4*y+f*2.7)+f*3.1+grain*1.95
    const band=cos(stripe)
    const marking=smooth(.396,.888,band+f*.245)
    const neck=smooth(.694,1.56,z), tail=smooth(-1,-2.61,z)
    const side=smooth(-.32,.19,f)*smooth(.76,.38,f)
    const shaft=f-.102-.065*sin(z*5)+.063*band
    const spots=gauss((f-.416-.055*sin(z*5))/.13)*smooth(-.21,-.995,band)
    const secondary=gauss((f+.12+.083*cos(z*7))/.131)*smooth(.22,.944,cos(stripe-.91))
    const result=tint(base,olive,(1-neck)*smooth(-.16,.65,f)*.81)
    result.lerp(rust,.26+.19*sin(z*6.67+f*3.271))
      .lerp(blaze,.41*side+.311*neck)
      .lerp(olive,.524*tail).lerp(cream,smooth(-.661,-.95,f)*.86)
      .lerp(teal,smooth(.06,.618,f+.28*band)*(1-.32*neck)*.92)
      .lerp(ink,smooth(.82,.98,f)*.77)
      .lerp(dark,marking*smooth(-.08,.54,f+.39+.34*tail)*.99)
      .lerp(ink,marking**2*smooth(.17,.53,f)*.52)
      .lerp(belly,smooth(-.127,-.483,f+grain*.14)*.932)
      .lerp(warm,smooth(.19,.035,abs(shaft))*.92)
      .lerp(mark,smooth(.093,.02,abs(shaft+.078))*.85)
      .lerp(cream,clamp(spots*.806+secondary*.951))
    return result.multiplyScalar(.95+.69*grain+.049*sin(z*49+l*43-y*19))
  }
  return {base,dark,belly,mark,ink,cream,olive,rust,blaze,warm,teal,beak,ivory,hide}
}

function torso(c,p){
  const {m,S,head,neck,torso,bodyWeights}=c
  const mid=m.joint('hyCervix',0,2.42,1.39,neck)
  m.joints[head].parent=mid
  const breath=m.joint('hyBreath',0,2.05,.34,torso)
  const weights=(x,y,z,s,q)=>{
    if(z<-.24)return bodyWeights(x,y,z)
    if(z<.716)return [torso,breath,smooth(-.24,.146,z)*smooth(.716,.463,z)*smooth(.97,-.54,q??0)]
    if(z<1.216)return [torso,neck,smooth(.716,1.216,z)]
    if(z<1.55)return [neck,mid,smooth(1.216,1.55,z)]
    return [mid,head,smooth(1.55,1.924,z)]
  }
  // The flanks and the roots of all four limbs share actual boundary
  // vertices. The square parameter patches are relaxed into ellipses.
  const N=64,L=(S.body.length-1)*8
  const holes=[]
  c.socket={}
  for(const s of sides)for(const fore of [true,false]){
    const name=fore?'arm'+tag(s):s<0?'bl':'br'
    const n=fore?5:8
    c.socket[name]=new Int32Array(n*8).fill(-1)
    holes.push({i:fore?89:64,j:(s<0?32:0)+(fore?0:-s),n,name})
  }
  const grid=new Int32Array((L+1)*N).fill(-1)
  for(let i=0;i<=L;i++){
    const k=S.body,j=i/8,[Z,Y,W,H]=spline(k,j)
    const [z0,y0]=spline(k,j-.03),[z1,y1]=spline(k,j+.03)
    const a=1/hypot(z1-z0,y1-y0),yAxis=a*(z1-z0),zAxis=-a*(y1-y0)
    azimuth:for(let j=0;j<N;j++){
      let u=i,v=j
      for(const h of holes){
        const x=i-h.i,y=((j-h.j+96)%64)-32
        if(abs(x)>1.65*h.n||abs(y)>1.65*h.n)continue
        const rad=max(abs(x),abs(y))
        if(rad<h.n)continue azimuth
        const edge=abs(y)>=abs(x)?(y>0?x:4*rad-x):(x>0?2*rad-y:6*rad+y)
        const angle=PI*.25*edge/rad
        const blend=smooth(1.65,1,rad/h.n)
        u=mix(i,h.i+rad*sin(angle),blend)
        v=mix(j,j-y+rad*cos(angle),blend)
        if(rad===h.n)c.socket[h.name][(edge+h.n*8)%(h.n*8)]=m.p.length/3
      }
      let z=Z,y=Y,w=W,h=H,dy=yAxis,dz=zAxis
      if(u!==i){
        const t=u/8
        ;[z,y,w,h]=spline(k,t)
        const [za,ya]=spline(k,t-.02),[zb,yb]=spline(k,t+.02)
        const d=1/hypot(zb-za,yb-ya)
        dy=d*(zb-za);dz=-d*(yb-ya)
      }
      const s=cos(v*TAU/N),q=sin(v*TAU/N)
      const ribs=gauss((z-.422)*3.54)*sin(z*39.62-2.67*q)
      const spine=gauss(s*6.1)*max(q,0)
      const folds=sin((z+y)*39.9-.764*abs(s))*smooth(1.038,1.716,z)
      const hh=q*h+w*(.058*spine*(1+.27*sin(23*z))+.009*ribs*q+.022*folds*q)
      const xx=s*w*(1+.017*ribs+.021*folds-.093*spine+.036*gauss(7.5*(z-.75)+q*.51))
      grid[i*N+j]=m.p.length/3
      m.point(xx,y+dy*hh,z+dz*hh,p.hide,weights,s,q,u/L)
    }
    if(i>0)for(let j=0;j<N;j++){
      const k=(i-1)*N,a=grid[k+j],b=grid[k+(j+1)%N],x=grid[k+N+j],y=grid[k+N+(j+1)%N]
      if(min(a,b,x,y)>=0)m.indices.push(a,b,x,b,y,x)
    }
  }
  ridge(c,p,grid,N)
}

// Low, overlapping scales follow the actual skin normals. Keeping each
// one on the same pair of bones as its centre avoids floating details.
function ridge(c,p,grid,N){
  const {m}=c
  const at=(i,j)=>grid[i*N+j]
  const point=(i,j)=>v3().fromArray(m.p,3*at(i,j))
  const accents=(i,j,l,w,h,hue)=>{
    if(min(at(i+1,j),at(i-1,j),at(i,j-1),at(i,j+1),at(i,j))<0)return
    const index=at(i,j),v=point(i,j)
    const length=point(i+1,j).sub(point(i-1,j)).normalize()
    const side=point(i,j-1).sub(point(i,j+1)).normalize()
    const normal=v3().crossVectors(length,side).normalize()
    side.crossVectors(normal,length)
    const base=col().fromArray(m.c,index*3)
    const bone=index*4
    const bind=[m.bones[bone],m.bones[bone+1],m.weights[bone+1]]
    const shape=(d,u,r,t)=>[...v.clone().addScaledVector(normal,d*h)
      .addScaledVector(length,l*u).toArray(),l*r,w*t]
    m.loft([shape(-.88,-.02,1.05,1.12),shape(.09,0,1,.97),shape(.73,-.22,.639,.6),
      shape(1,-.632,.085,.081)],(x,y,z,a,b,t)=>tint(base,hue,smooth(.198,.98,t))
        .multiplyScalar(.681+.45*t-.112*abs(b)),bind,8,1,[length,side])
  }
  let prev=point(12,16)
  for(let i=14;i<124;i++){
    const top=point(i,16)
    const scale=.371+.627*smooth(-3.164,-1.288,top.z)
    if(top.distanceTo(prev)<scale*.078)continue
    prev=top
    const h=scale*(.038-.008*cos(4.2*i)+.007*sin(i*1.704))
    accents(i,16,.061*scale,.029*scale,h,i%4?p.olive:p.rust)
  }
  for(let i=19;i<116;i+=3){
    const j=9+Math.round(.96*sin(i*.36))
    const k=.58+.42*sin(i*.517)**2
    const color=i%4?p.warm:p.cream
    for(let s of [j,32-j])accents(i,s,.044*k,.031*k,.014*k,color)
  }
}

function bridge(c,p,name,limb,first,n,fore,s){
  const {m,torso}=c, ring=c.socket[name], size=ring.length
  const count=fore?6:9
  let prev=ring
  for(let row=1;row<=count+1;row++){
    const t=row/(count+1),f=sin(PI*t),low=new Int32Array(size)
    for(let i=0;i<size;i++){
      const a=i/size*TAU,ax=cos(a),az=sin(a)
      const outside=smooth(-.59,.66,ax*s)
      const u=i*n/size,lo=first+Math.floor(u),hi=first+Math.ceil(u)%n,src=ring[i]
      const end=(data,k)=>mix(data[lo*3+k],data[hi*3+k],u%1)
      if(row===count+1&&u%1===0){low[i]=lo;continue}
      const a1=mix(t,t*t*(2-t),outside*.416)
      const sample=(data,k)=>mix(data[src*3+k],end(data,k),a1)
      const bend=gauss((az+.027-.69*t)*4.2)*.012-gauss((az-.28+.51*t)*8.23)*.0071
      const b=fore?.46:1
      const x=sample(m.p,0)+f*b*ax*(.047+outside*(.123+bend))
      const y=sample(m.p,1)+f*b*(outside*.065-(1-outside)*.043)
      const z=sample(m.p,2)+f*b*(az*.071+outside*(fore?-.078:.021))
      const hue=col().setRGB(sample(m.c,0),sample(m.c,1),sample(m.c,2))
      const streak=sin(-11*y+14.2*z+.56*sin(t*4.25)+.38*az)
      hue.lerp(p.dark,f*.61*smooth(.28,.92,streak))
        .lerp(p.cream,.593*gauss((az-.21)*6.47)*gauss((t-.496)*5.98))
        .multiplyScalar(1+f*(.16*(outside-.41)+cloud(x,y,z)+bend*4))
      const w=smooth(.038,1,t)
      low[i]=m.p.length/3
      m.point(x,y,z,hue,[torso,limb,w])
    }
    for(let i=0;i<size;i++){
      const j=(i+1)%size
      m.indices.push(prev[i],prev[j],low[i],prev[j],low[j],low[i])
    }
    prev=low
  }
  // Split boundary edges of the lower limb in two and reuse odd vertices.
  const offset=c.splitStart
  const replacement=[]
  for(let i=0;i<n;i++){
    const base=first+i,mid=prev[2*i+1],next=first+(i+1)%n
    const a=offset+6*i
    m.indices[a+1]=mid
    replacement.push(mid,next,base+n)
  }
  m.indices.push(...replacement)
}

function forelimbs(c,p){
  const {m,torso}=c
  for(const s of sides){
    const side=tag(s)
    const arm=m.joint('arm'+side,.27*s,1.969,.789,torso)
    const elbow=m.joint('elbow'+side,.397*s,1.508,.621,arm)
    const wrist=m.joint('wrist'+side,.395*s,1.409,1.043,elbow)
    const skin=(x,y,z,a,b,t)=>tint(p.base,p.belly,.715*smooth(.28,-.85,a*s))
      .lerp(p.olive,.48*smooth(.19,.692,t)).lerp(p.ink,.72*smooth(.682,.971,t))
      .multiplyScalar(.885+.092*sin(51.8*t)+cloud(x,y,z))
    const bind=(x,y,z,a,b,t)=>t<.58?[arm,elbow,smooth(.112,.423,t)]:[elbow,wrist,smooth(.585,.865,t)]
    const path=[[.349,1.785,.692,.095,.123],[.38,1.61,.639,.069,.083],[.41,1.503,.64,.064,.067],
      [.412,1.464,.747,.063,.071],[.402,1.438,.923,.041,.046],[.396,1.413,1.033,.049,.043],
      [.403,1.34,1.136,.064,.042],[.414,1.298,1.169,.033,.026],[.414,1.28,1.18,.009,.009]]
    const start=m.p.length/3
    c.splitStart=m.indices.length
    m.loft(path.map(([x,...r])=>[x*s,...r]),skin,bind,20,4)
    bridge(c,p,'arm'+side,arm,start,20,true,s)
    for(let i=-2;i<=2;i++){
      const end=1.145+.034*abs(i)+.016*i, f=.414+.024*i,z=1.174+.004*i
      const x=(f+i*.009)*s
      m.loft([[f*s,1.37,1.109,.021,.018],[f*s,1.325,z-.031,.021,.018],
        [x,1.268,z,.018,.02],[x,end+.052,z+.004,.014,.017],[x,end+.022,z-.018,.008,.01]],
        (x,y,z,a,b,t)=>tint(p.dark,p.ivory,.23*abs(sin(t*20))+.12*b),wrist,7,3)
      if(i<2)m.thorn([x,end+.041,z-.01],[x,end-.022,z-.052],.014,p.ivory,wrist,[0,-.013,.018],8)
    }
  }
}

function rearLimbs(c,p){
  const {m}=c
  c.legs()
  // Keep the shared hip/knee/ankle solver and replace the generic
  // geometry with the haunches, tendons and long toes of a runner.
  m.p.length=m.c.length=m.bones.length=m.weights.length=m.indices.length=0
  torso(c,p)
  for(const leg of c.limbs){
    const {prefix:key,side:s,foot}=leg
    const hip=m.byName[key+'hip'],knee=m.byName[key+'knee']
    const ankle=m.byName[key+'ankle'],toes=m.byName[key+'toes']
    const path=[
      [.385,1.638,-.154,.218,.314],
      [.397,1.511,-.061,.193,.258],
      [.389,1.345,.144,.132,.209],
      [.388,1.198,.221,.111,.145],
      [.383,1.113,.138,.101,.148],
      [.376,1.05,-.076,.125,.211],
      [.387,.937,-.27,.116,.19],
      [.38,.834,-.481,.078,.152],
      [.37,.736,-.626,.063,.138],
      [.373,.635,-.744,.078,.104],
      [.374,.543,-.693,.068,.094],
      [.375,.414,-.547,.05,.077],
      [.375,.282,-.374,.047,.067],
      [.377,.194,-.228,.055,.091],
      [.377,.117,-.129,.09,.122],
      [.377,.073,-.044,.096,.117],
      [.377,.043,.005,.046,.039]
    ].map(([x,...r])=>[x*s,...r])
    const bind=(x,y,z,side,q,t)=>{
      if(t<.376)return [hip,knee,smooth(.087,.281,t)]
      if(t<.725)return [knee,ankle,smooth(.483,.633,t)]
      return [ankle,toes,smooth(.828,.962,t)]
    }
    const skin=(x,y,z,a,b,t)=>{
      const grain=cloud(abs(x),y,z), stripe=sin(y*14+b*2+z*13.9+grain)
      const u=tint(p.base,p.belly,.729*smooth(.28,-.85,a*s))
      return u.lerp(p.rust,.219+.111*stripe)
        .lerp(p.olive,.721*smooth(.23,.479,t))
        .lerp(p.dark,smooth(.27,.957,stripe)*(.49-.22*t))
        .lerp(p.ink,.693*smooth(.47,.834,t))
        .multiplyScalar(.96+.107*sin(135.8*t)+grain+.032*cos(62*z+4*y))
    }
    const start=m.p.length/3
    c.splitStart=m.indices.length
    m.loft(path,skin,bind,32,3,'down',(v,a,b,t)=>{
      const groove=.032*gauss(b*6.86+.92*sin(23*t))-.079*gauss((b-.266)*7.5+sin(21*t))
      v.x+=a*groove*.116*smooth(.71,.32,t)
      v.y+=.023*b*gauss((t-.413)*9.3)
      v.z+=.048*b*gauss((t-.06)*14.4)
    })
    bridge(c,p,key,hip,start,32,false,s)
    const [fx,fy,fz]=foot
    const onyx=col(0x282425)
    for(let i=-1;i<=1;i++){
      const l=i===0?.493:i*s>0?.408:.383
      const point=(u,y,r,height)=>[fx+i*.119*(.436+u*.927),y,fz+u*l,r,height]
      const toe=[
        point(-.092,.094,.035,.043),point(.16,.073,.06,.065),
        point(.38,.057,.046,.049),point(.515,.052,.054,.047),
        point(.661,.043,.039,.037),point(.803,.045,.045,.041),
        point(.946,.047,.025,.023),point(1,.052,.012,.014)]
      m.loft(toe,(x,y,z,a,q,t)=>tint(p.dark,p.ivory,.35*smooth(.01,.87,q)+.12*sin(t*37))
        .lerp(p.ink,.43*gauss(q*2.7)).multiplyScalar(.872+cloud(x,y,z)),toes,10,3,'z',
        (v,s,q,t)=>v.y+=q*.004*cos(t*76.5))
      for(let j=0;j<7;j++){
        const [x,y,z,w,h]=spline(toe,1+j*.68)
        const f=y+h
        m.loft([[x,f-.026,z,w,.032],[x,f-.003,z,w*.806,.028],
          [x,f+.011,z-.008,w*.123,.014]],
          (x,y,z,a,q,t)=>tint(p.beak,p.ivory,.144+.337*t+.09*sin(j*4.49)-.137*abs(a)),
          toes,8,1,'up')
      }
      const end=point(1,.06,.034,.025)
      m.loft([point(.806,.067,.034,.025),point(.877,.072,.036,.027),end,
        point(1.11,.032,.016,.015),point(1.19,.011,.002,.001)],
        (x,y,z,a,q,t)=>tint(onyx,p.ivory,.14+.64*t+.04*q),toes,8,2,'z')
    }
    // Raised hallux with an inward curve.
    m.loft([[fx-s*.047,.176,fz-.107,.028,.034],[fx-s*.101,.128,fz-.173,.031,.026],
      [fx-s*.13,.098,fz-.215,.023,.019],[fx-s*.141,.054,fz-.238,.001,.003]],
      (x,y,z,a,q,t)=>tint(p.ink,p.ivory,smooth(.4,.99,t)*.83),toes,8,2)
  }
}

function detail(c,start,strength,frequency=1.5){
  const n=c.m.p.length/3
  for(let i=start;i<n;i++){
    c.extra.skinStrength[i]=strength
    c.extra.skinFrequency[i]=frequency
  }
}

// The iris is embedded in the curved corneal surface. Eyelids rotate
// independently around the same sphere while the animal tracks movement.
function eyes(c,p,s){
  const {m,head}=c
  const side=tag(s)
  const x=.181*s,y=2.83,z=2.066
  const eye=m.joint('eye'+side,x,y,z,head)
  const lid=m.joint('upperLid'+side,x,y,z,head)
  const lower=m.joint('lowerLid'+side,x,y,z,head)
  const start=m.p.length/3
  const velvet=col(0x171517),black=col(0x081016),pupil=col(0x100f10),shadow=col(0x422718)
  const amber=col(c.rare?0xde7679:0xe79512),light=col(c.rare?0xffc7ba:0xf9d361)
  const N=32
  m.point(x+s*.065,y,z,pupil,eye)
  for(let j=0;j<N;j++){
    const a=start+1+j,b=start+1+(j+1)%N
    if(s===1)m.indices.push(start,a,b)
    else m.indices.push(start,b,a)
  }
  const rings=[.012,.143,.252,.308,.342,.363,.389,.423,.465,.503,.529,.548,.563,.598,.64,.706,.874,1.02,1.196,1.384,1.73]
  for(let i=0;i<rings.length;i++){
    const start=m.p.length/3
    for(let j=0;j<N;j++){
      const a=TAU*j/N,b=rings[i],r=sin(b)
      const u=cos(a),v=sin(a)
      const streak=sin(a*39.71-2.122*b)*.31+sin(a*13.4-14.26*b)*.23
      const color=tint(velvet,shadow,smooth(.74,.52,b))
        .lerp(amber,smooth(.345,.418,b)*smooth(.56,.488,b))
        .lerp(light,smooth(.393,.365,b)*smooth(.344,.36,b)*.77)
        .multiplyScalar(clamp(1.11-u*.64+streak*.67,.15,1.57))
        .lerp(pupil,smooth(.365,.341,b))
        .lerp(black,.51*smooth(-.23,.81,u))
      if(u>.39)color.lerp(col(0x738a98),.106*(u-.39))
      m.point(x+s*(.063*cos(b)+.002*gauss(b*2)),y+.063*r*u,z+.064*r*v,color,eye)
    }
    if(i)m.join(start-N,N,s===1)
  }
  m.oval(x+s*.0625,y+.011,z+.011,.0027,.0062,.0089,0xfffcf6,eye,9,6)
  m.oval(x+s*.0626,y+.003,z+.017,.0018,.0027,.0025,0xf5ebd3,eye,7,4)
  m.oval(x+s*.0571,y-.022,z-.016,.0015,.0029,.0085,0xd99051,eye,7,4,-.0046)
  detail(c,start,0)
  const skin=m.p.length/3
  for(const k of [-1,1]){
    const bone=k===1?lid:lower
    const radius=k===1?.0685:.0679, initial=k===1?.562:.646
    const A=23,B=9,grid=new Int32Array((A+1)*(B+1))
    for(let i=0;i<=B;i++)for(let j=0;j<=A;j++){
      const idx=i*(A+1)+j
      if(i&&(j===0||j===A)){grid[idx]=grid[j];continue}
      const a=(j/A-.5)*PI,b=initial+i/B*1.666
      const o=cos(a), f=sin(a)
      const folds=.0033*sin(i*1.91)+.00144*cos(j*2.7+.129*i)
      const r=radius+(i===0?0:folds)*smooth(.03,.5,i/B)
      const vx=x+s*o*cos(b)*r,vy=y+k*o*sin(b)*r,vz=z+f*.067
      grid[idx]=m.p.length/3
      const color=tint(velvet,p.olive,.48*smooth(.0,.24,i/B))
        .lerp(p.warm,.48*smooth(.26,.9,i/B))
        .lerp(p.ivory,i===1?.39:.018)
        .multiplyScalar(.793+cloud(vx,vy,vz)+folds*41)
      m.point(vx,vy,vz,color,bone)
    }
    for(let i=1;i<=B;i++)for(let j=1;j<=A;j++){
      const b=i*(A+1)+j,a=b-A-1
      const p0=grid[a-1],p1=grid[a],p2=grid[b-1],p3=grid[b]
      if(p0!==p2)m.indices.push(p0,s===k?p2:p1,s===k?p1:p2)
      if(p1!==p3)m.indices.push(p1,s===k?p2:p3,s===k?p3:p2)
    }
  }
  detail(c,skin,.18,2.1)
  // Brow, palpebral crease and tapered cheek plates.
  const back=m.p.length/3
  const arch=[]
  for(let j=0;j<=32;j++){
    const a=TAU*j/32,b=sin(a),f=cos(a)
    const zz=z+.071*b,yy=y+.058*f
    const w=.0099+.0051*f*f
    arch.push([s*(.214-.013*b+.0055*cos(2*a)),yy,zz,w,w+.002])
  }
  m.loft(arch,(x,y,z,a,b,t)=>tint(p.warm,p.ink,.62+.29*cos(b*PI)).lerp(p.olive,.437*smooth(.24,.91,b))
    .multiplyScalar(1+.036*sin(108*t)+cloud(x,y,z)),head,9,1)
  m.loft([[.142*s,2.878,1.803,.006,.007],[.185*s,2.912,1.897,.027,.035],
    [.198*s,2.923,1.995,.032,.037],[.206*s,2.916,2.09,.031,.038],
    [.19*s,2.889,2.179,.024,.029],[.164*s,2.839,2.245,.019,.016],
    [.141*s,2.795,2.296,.003,.009]],
    (x,y,z,a,q,t)=>tint(p.warm,p.cream,smooth(-.53,.1,q)*.93)
      .lerp(p.blaze,smooth(.364,.99,q)*.69).multiplyScalar(.961+cloud(x,y,z)),head,12,4,'z')
  m.loft([[s*.182,2.812,1.847,.009,.009],[s*.21,2.791,1.957,.021,.022],
    [s*.225,2.762,2.055,.019,.019],[s*.216,2.769,2.118,.014,.017],
    [s*.197,2.791,2.188,.005,.006]],
    (x,y,z,a,q,t)=>tint(p.warm,p.rust,smooth(.98,-.38,q))
      .lerp(p.ivory,.54*gauss((q+.41)*3.324)).multiplyScalar(.89+cloud(x,y,z)),head,11,3,'z')
  for(let j=0;j<7;j++){
    const zz=1.985+j*.028,yy=2.742-.034*sin(j*.47)
    const xx=.221-.041*((zz-2.024)*4.3)**2
    m.oval(s*xx,yy,zz,.009,.009,.013,j%3===0?p.cream:p.warm,head,7,4,.004)
  }
  // Slim mobile fleshy rim over an inset nostril.
  const nose=m.joint('naris'+side,s*.128,2.733,2.393,head)
  m.loft([[.13*s,2.739,2.338,.005,.011],[.136*s,2.739,2.36,.017,.024],
    [.129*s,2.737,2.401,.017,.027],[.115*s,2.725,2.438,.009,.02],
    [.104*s,2.713,2.46,.004,.003]],(x,y,z,a,q,t)=>tint(p.beak,p.warm,.57*smooth(-.09,.651,q))
      .lerp(p.ivory,.29*gauss((q-.51)*5)).multiplyScalar(.94+cloud(x,y,z)),nose,12,3,'z')
  m.loft([[s*.147,2.733,2.355,.001,.005],[s*.149,2.733,2.372,.007,.013],
    [s*.144,2.729,2.404,.004,.011],[s*.133,2.722,2.427,.001,.003]],0x110e10,nose,10,3,'z')
  detail(c,back,.56,2.16)
}
function mouth(c,p){
  const {m,head,jaw}=c
  const gum=col(0x623936),coral=col(0xb76660),red=col(0x4c1f23),ivory=col(0xf4ddae)
  const start=m.p.length/3
  const flesh=(x,y,z,a,q,t)=>tint(red,coral,q*.26+.15*cos(t*22.4)+.43)
    .multiplyScalar(.87+.22*sin(t*16.8)+cloud(x,y,z))
  m.loft([[0,2.625,2.054,.151,.02],[0,2.606,2.198,.138,.027],
    [0,2.602,2.374,.116,.017],[0,2.609,2.513,.091,.012],
    [0,2.614,2.561,.038,.007]],flesh,head,17,3,'z')
  m.loft([[0,2.634,2.063,.132,.032],[0,2.597,2.194,.14,.037],
    [0,2.584,2.372,.11,.031],[0,2.578,2.513,.081,.017],
    [0,2.588,2.549,.034,.008]],flesh,jaw,16,3,'z')
  const tongue=m.joint('hyTongue',0,2.622,2.147,jaw)
  m.loft([[0,2.648,2.053,.091,.032],[0,2.635,2.162,.109,.04],
    [0,2.619,2.295,.088,.027],[0,2.613,2.398,.065,.023],
    [0,2.615,2.452,.03,.017],[0,2.614,2.461,.002,.001]],
    (x,y,z,a,q,t)=>tint(gum,coral,.7+.18*q-.35*gauss(42*x)*smooth(0,.71,q)),
    (x,y,z)=>[jaw,tongue,smooth(2.07,2.306,z)],17,3,'z',(v,s,q,t)=>v.y-=.0061*gauss(v.x*43)*max(q,0))
  for(const s of sides){
    // Soft web at the rear of the mouth follows both mandible and cheek.
    m.loft([[s*.113,2.635,2.119,.004,.005],[s*.119,2.629,2.148,.012,.066],
      [s*.115,2.615,2.181,.01,.063],[s*.114,2.606,2.214,.007,.062],
      [s*.104,2.603,2.239,.006,.051],[s*.091,2.597,2.258,.003,.038]],flesh,
      (x,y,z,a,q,t)=>[jaw,head,smooth(-.74,.65,q)],10,3,'z')
    for(let i=0;i<7;i++){
      const t=i/6,zz=2.224+t*.171,xx=.112+.003*sin(t*3)-.036*t
      const high=2.594+.008*cos(t*5.01)
      const paint=(x,y,z,a,q,t)=>tint(p.ivory,ivory,.23+.76*t).multiplyScalar(.93+.055*a)
      m.thorn([s*xx,high+.017,zz],[s*xx,high-.011,zz+.005],.0096,paint,head,[.0015*s,0,0],7)
      m.thorn([s*(xx-.017),high-.022,zz+.013],[s*(xx-.017),high+.015,zz+.016],.0093,paint,jaw,[.003*s,0,0],7)
    }
  }
  detail(c,start,.069,2.27)
}

function skull(c,p){
  const {m,head,jaw}=c
  const upper=[[1.661,2.783,.041,.069],[1.739,2.784,.162,.188],[1.887,2.794,.224,.247],
    [2.023,2.804,.231,.241],[2.149,2.797,.202,.193],[2.272,2.735,.164,.135],
    [2.384,2.709,.125,.112],[2.492,2.695,.118,.098],[2.547,2.68,.083,.086],[2.572,2.674,.034,.03]]
  m.loft(upper.map(([z,y,w,h])=>[0,y,z,w,h]),(x,y,z,a,b,t)=>{
    const gran=cloud(abs(x),y,z)
    const line=y-2.84+.121*(z-2.04)+.064*sin(4.67*(z-2.04))
    const stripe=gauss((line+.008+gran*.073)/.083)
    return tint(p.base,p.blaze,smooth(2.59,2.998,y)*.81)
      .lerp(p.cream,smooth(2.738,2.57,y))
      .lerp(p.ink,.93*stripe).lerp(p.cream,.93*gauss((line-.108)/.036))
      .lerp(p.dark,smooth(2.977,3.073,y)*.81)
      .multiplyScalar(.97+.87*gran)
  },head,46,5,'z',(v,s,q,t)=>{
    const orbit=gauss((v.y-2.836)*13.2)*gauss((v.z-2.062)*10.9)
    v.x*=1-.103*orbit+.069*gauss((v.y-2.703)*28+(v.z-2)*7)
    if(q<0){
      v.y+=.028*q*smooth(2.712,2.56,v.y)*gauss((v.z-2.06)*5)
      v.y-=.088*(1+q)*(-q)**.39*smooth(2.045,2.215,v.z)
      v.x*=1-.105*q
    }
  })
  const lower=[[1.873,2.626,.063,.047],[1.982,2.601,.171,.098],[2.116,2.573,.178,.094],
    [2.238,2.564,.138,.071],[2.416,2.558,.102,.049],[2.523,2.573,.092,.03],[2.583,2.592,.014,.009]]
  m.loft(lower.map(([z,y,w,h])=>[0,y,z,w,h]),(x,y,z,a,q,t)=>tint(p.belly,p.warm,smooth(-.21,.981,q)*.53)
    .lerp(p.beak,smooth(2.409,2.566,z)).multiplyScalar(.94+cloud(x,y,z)),jaw,34,4,'z',
    (v,s,q,t)=>{if(q>0){v.y+=.041*(1-q)*q**.33;v.x*=1+.077*q}})
  m.loft([[0,2.689,2.434,.124,.103],[0,2.69,2.507,.128,.101],[0,2.685,2.586,.097,.077],
    [0,2.636,2.642,.056,.053],[0,2.589,2.651,.005,.006]],
    (x,y,z,s,q,t)=>tint(p.beak,p.ivory,.4*smooth(.382,1,t)+.098*q*q+.079*cos(85*x+28*t)),head,30,4,'z')
  mouth(c,p)
  for(const s of sides){
    m.loft([[s*.144,2.663,1.866,.008,.012],[s*.176,2.632,1.934,.021,.074],
      [s*.181,2.624,2.048,.035,.093],[s*.172,2.61,2.142,.022,.079],
      [s*.154,2.606,2.227,.019,.048],[s*.135,2.607,2.277,.012,.013],
      [s*.113,2.609,2.314,.003,.006]],
      (x,y,z,a,q,t)=>tint(p.belly,p.base,smooth(-.63,.66,q)*.84)
        .lerp(p.warm,.57*gauss((q-.012)*4.6)*smooth(.28,.926,t))
        .multiplyScalar(.927+cloud(x,y,z)+.049*sin(t*42-q*4)),
      (x,y,z,a,q,t)=>[jaw,head,smooth(-.68,.489,q)],16,4,'z')
    m.loft([[s*.16,2.618,2.194,.004,.003],[s*.152,2.6,2.244,.009,.009],
      [s*.13,2.59,2.338,.008,.008],[s*.109,2.595,2.426,.01,.009],
      [s*.085,2.603,2.53,.014,.009],[s*.058,2.611,2.578,.005,.006]],
      (x,y,z,a,q,t)=>tint(p.warm,p.beak,.39+.26*sin(t*4.21)).multiplyScalar(.74+.14*a),
      head,9,3,'z')
    eyes(c,p,s)
  }
}

function sortRig(m){
  // Put the intermediate cervical joint ahead of the skull in the bind hierarchy.
  const ci=m.byName.hyCervix,hi=m.byName.head
  const reorder=i=>i===ci?hi:i>=hi&&i<ci?i+1:i
  m.joints.splice(hi,0,m.joints.splice(ci,1)[0])
  for(const [i,j] of m.joints.entries()){
    if(j.parent!==null)j.parent=reorder(j.parent)
    m.byName[j.name]=i
  }
  for(let i=0;i<m.bones.length;i++)m.bones[i]=reorder(m.bones[i])
}

export function sculpt(c){
  c.extra.skinStrength=[];c.extra.skinFrequency=[]
  const p=paint(c)
  rearLimbs(c,p)
  forelimbs(c,p)
  skull(c,p)
  sortRig(c.m)
  for(let i=0;i<c.m.p.length/3;i++){c.extra.skinStrength[i]??=.784;c.extra.skinFrequency[i]??=1.57}
}

function ground(d,a,x,z,preview){
  if(preview)return 0
  const factor=d.spec.size*a.size,s=sin(a.yaw),c=cos(a.yaw)
  const altitude=height(a.x+(x*c+z*s)*factor,a.z+(z*c-x*s)*factor)
  return clamp((altitude-a.y)/factor+d.terrainPitch*z-d.terrainRoll*x,-.29,.29)
}

// Match the speed of the supporting foot to the ground. With increasing
// speed the next support starts later, creating an airborne running phase.
function legs(d,a,preview,walk,run,stance,stride,jump,kick){
  const r=d.rig
  r.torso.updateMatrix()
  const e=r.torso.matrix.elements,det=e[5]*e[10]-e[6]*e[9]
  const pitch=r.torso.rotation.x
  for(const limb of d.limbs){
    const {prefix:key,side,foot,linkA,linkB,linkC}=limb
    const [A,alpha]=linkA,[B,beta]=linkB,[C,gamma]=linkC
    const [x,y,z]=foot,attacking=side===kick
    const p=(d.hyPhase+(side===1?.5:0))%1
    const u=clamp((p-stance)/(1-stance))
    const travel=p<stance?.5-p/stance:
      -.5+u*u*(3-2*u)-.542*(1-stance)/stance*u*(1-u)*(1-2*u)
    const swing=sin(PI*u)**1.39*walk
    const move=travel*stride*walk+(attacking?2.16:-.743)*jump
    const toeAngle=swing*(.31+.463*run)*(1-1.42*u)+jump*(attacking?-.399:.643)
    const ankle=gamma+move*.251+swing*.115-.139*walk*run+jump*(attacking?-.053:.409)
    const lift=swing*(.28+run*.321)+jump*(attacking?1.51:1.04)
    const floor=ground(d,a,x,z+move+.212,preview)
    // Project the contact into the hip's own plane, including torso sway
    // and pitch. The resulting two-link solution keeps both toe pads level.
    const Y=y+floor+lift-e[13]-x*e[1],Z=z+move-e[14]-x*e[2]
    const dy=(e[9]*Z-e[10]*Y)/det-C*cos(ankle+pitch)
    const dz=(e[5]*Z-e[6]*Y)/det-limb.z-C*sin(ankle+pitch)
    const D=clamp(hypot(dy,dz),abs(A-B)+.001,A+B-.001)
    const theta=Math.atan2(dz,dy)
    const q=theta+Math.acos(clamp((A*A+D*D-B*B)/(2*A*D),-1,1))
    const v=theta-Math.acos(clamp((B*B+D*D-A*A)/(2*B*D),-1,1))
    r[key+'hip'].rotation.set(alpha-q,0,0)
    r[key+'knee'].rotation.x=beta-v-(alpha-q)
    r[key+'ankle'].rotation.x=gamma-ankle-pitch-(beta-v)
    r[key+'toes'].rotation.set(ankle-gamma+toeAngle,0,-r.torso.rotation.z)
  }
}

function face(d,a,time,feed,chew,run,jump){
  const r=d.rig,live=1-d.down
  const t=time+a.id*2.731,call=a.call||0
  const blinkTime=((t%4.36)+4.36)%4.36
  const blink=clamp(gauss((blinkTime-.837)*18)+gauss((blinkTime-3.489)*24)+.57*gauss((blinkTime-3.691)*24))
  const shut=1-live*(1-blink)*(1-.31*jump-.13*feed)
  const look=.147*Math.tanh(5.2*sin(1.63*t))+.043*sin(8.9*t)
  const breath=sin(t*3.771+sin(t*1.11)*.87)
  const jaw=.025+live*(.0075*sin(t*5.7)+.096*chew+.423*call+.262*jump+.068*run)+.056*d.down
  r.jaw.rotation.set(jaw,.028*chew*sin(t*13.61),.012*chew*cos(t*13.61))
  r.hyTongue.rotation.set(-jaw*(.351+.101*sin(t*19.2)),.107*chew*sin(t*14.19),0)
  r.hyTongue.scale.z=1+.123*jaw
  r.hyBreath.scale.set(1+.036*breath*live,1+.023*breath*live,1)
  for(const s of sides){
    const b=tag(s)
    r['eye'+b].rotation.set(0,-s*live*(.084+look),s*live*(.072*sin(t*1.7)-feed*.12))
    r['upperLid'+b].rotation.z=-s*.764*shut
    r['lowerLid'+b].rotation.z=s*.551*shut
    r['naris'+b].scale.y=1+.105*breath*live+.25*call+.22*run
  }
}

export function animate(d,a,time,dt,preview){
  const r=d.rig,live=1-d.down,t=time+a.id*1.413
  const call=a.call||0,lean=a.lean||0
  const run=smooth(1.52,6.6,a.speed)*live
  const stance=mix(.633,.351,run),stride=mix(1.15,1.891,run)
  d.hyPhase=((d.hyPhase||0)+dt*a.speed*stance/(d.spec.size*a.size*stride))%1
  const phase=d.hyPhase*TAU
  const reach=clamp(a.strike||0)*live,jump=smooth(.137,.896,reach)
  const kick=a.id%2===0?-1:1
  const walk=d.walk*(1-jump)*live
  const rhythm=-cos(2*phase-TAU*stance)*walk
  const wind=gauss((reach-.185)*8.7)*smooth(.013,.164,reach)
  const lift=jump*.72-wind*.207
  const watch=smooth(.526,.96,cos(.785*a.age+(preview?0:(a.id-1)*1.61)))
  const grazing=a.state==='graze'?1-watch:0
  d.hyEat=damp(d.hyEat||0,grazing,5.92,dt)
  const feed=d.hyEat*live,chew=feed*(.5+.5*sin(t*13.61))
  const test=smooth(.631,1,feed)
  const nibble=(.5+.5*sin(t*4.63))**3
  const step=sin(phase)*walk
  const pitch=.047*walk+.053*run+rhythm*.036+feed*.315-jump*.294+.163*d.down
  const bob=rhythm*(.048+.073*run)+live*.016*sin(t*3.2)-.161*feed-.456*d.down
  r.torso.position.y=d.spec.hind[1]+bob+lift
  r.torso.rotation.set(pitch,.047*step-.119*kick*jump,.037*step+.062*lean+.068*jump*kick)
  legs(d,a,preview,walk,run,stance,stride,jump,kick)
  // Look, then cock the head slightly as the eyes settle. The base and
  // upper neck flex separately so a low feeding pose retains an S curve.
  const scan=Math.tanh(4.41*sin(t*1.72))*live*(1-feed*.772)*(1-walk*.76)
  const tilt=.121*sin(t*2.591)*scan
  const search=sin(t*1.03)*.169*live*(1-.526*walk)
  const counter=.046*sin(t*1.814)*live*(1-feed)
  const slope=test*ground(d,a,0,2.52,preview)
  r.neck.rotation.set(counter+.292*run+.037*walk+.26*jump+.359*d.down
    +feed*1.017-.47*slope-.064*test*nibble-.105*call,search+lean*.13,.027*step)
  r.hyCervix.rotation.set(.061*sin(t*2.91)*live*(1-feed)+feed*.142-.108*call-.126*jump,
    scan*.112,.45*tilt)
  r.head.rotation.set(-counter*.806+.047*sin(t*4.82)*live*(1-feed)-feed*.358
    -.304*run-.079*walk+.15*jump+.223*d.down-.074*call+.044*chew,
    scan*.221+.073*step,tilt-.06*lean)
  face(d,a,time,feed,chew,run,jump)
  const sway=live*(.098*sin(t*2.54)+.125*step)-.286*lean
  r.tail.rotation.set(-pitch*.82+.039*cos(t*2.43)*live-.209*jump,sway+.199*jump*kick,.029*step)
  r.tip.rotation.set(.049*cos(t*2.43-.853)*live-.062*run,.14*sin(t*2.54-.783)*live+.441*sway,0)
  r.end.rotation.set(.083*cos(t*2.43-1.6)*live,.191*sin(t*2.54-1.51)*live+.227*sway,0)
  for(const s of sides){
    const b=tag(s),swing=walk*s*cos(phase-1.81)
    const arm=r['arm'+b],elbow=r['elbow'+b]
    arm.rotation.set((.206-.062*run)*swing-.178*walk-.344*walk*run-.528*jump+.114*feed+.255*d.down,
      s*(jump*.238-.034*walk),s*(.047+.254*jump+.083*walk))
    // The advancing knee comes close to the short forearm, especially
    // while springing out of a crouch. Fold it forward to clear the knee.
    const key=s<0?'bl':'br',hip=r[key+'hip']
    kneePoint.copy(r[key+'knee'].position).applyQuaternion(hip.quaternion).add(hip.position)
    elbowPoint.copy(elbow.position).applyQuaternion(arm.quaternion).add(arm.position)
    const fold=max(0,.307+.038*d.down-kneePoint.distanceTo(elbowPoint))*2.41
    arm.rotation.x-=fold
    elbow.rotation.set(-.257*swing+.136*feed+.214*walk*run-.176*jump+fold*.519,.045*step,0)
    r['wrist'+b].rotation.set(.117*sin(t*3.29+s*.537)*live+.242*jump+.17*run,0,s*.081)
  }
}
