import {clamp,col,damp,mix,noise,smooth,PI,TAU} from '../math.js'
import {spline} from '../sculpt.js'

const {abs,sin,cos,pow,max,min,exp}=Math
const sides=[-1,1]
const first=c=>c.m.p.length/3
function texture(c,start,strength,frequency=1){
  c.extra.surfaces.push([start,first(c),strength,frequency])
}
const bell=x=>exp(-x*x)
const cap=(x,f)=>Math.sign(x)*pow(abs(x),f)
const blend=(a,b,t)=>a.clone().lerp(b,clamp(t))

export function configure(S){
  S.palette=[0x476267,0x243841,0xc3ac82,0xc46033,0x101f25]
  S.hind=[-.83,2.4,.638,.554,.298]
  S.radius=1.366 // Resting width for the roll onto one flank.
  S.head=[3.47,3.407]
  S.jaw=[3.625,3.222]
  S.neck=1.93
  S.tail=-1.945
  // The caudal sections are deep, thin blades with a heavier ventral keel.
  S.body=[
    [-8.055,1.56,.005,.012],[-7.87,1.578,.057,.206],[-7.625,1.603,.083,.392],
    [-7.12,1.646,.116,.542],[-6.27,1.73,.147,.687],[-5.37,1.88,.201,.778],
    [-4.47,1.982,.313,.752],[-3.72,2.083,.419,.618],[-3.05,2.178,.505,.64],
    [-2.26,2.28,.627,.767],[-1.42,2.401,.748,.901],[-.875,2.453,.823,1.002],
    [.042,2.399,.923,1.173],[.816,2.378,.907,1.166],[1.414,2.42,.783,1.004],
    [1.971,2.452,.609,.764],[2.355,2.616,.5,.602],[2.776,2.969,.455,.543],
    [3.126,3.295,.423,.498],[3.385,3.415,.405,.445],[3.636,3.404,.333,.349],
    [3.797,3.406,.105,.174]
  ]
}

// Countershading, broken dorsolateral bars and a line of ochre spots appear
// at the same anatomical level along the tail, the flanks and the neck.
function torso(c){
  const {m,S,pal,bodyWeights}=c
  const [base,dark,belly,mark,ink]=pal
  const spot=blend(mark,belly,.638),light=blend(base,belly,.174)
  function hide(x,y,z,s,q){
    const paddle=smooth(-3.2,-6.8,z)
    const rough=noise(7.771*z+1.6*x,y*10.1),n=noise(3.21*z,y*3.94+abs(x)*.531)
    const diagonal=y*.75+z*6.79+1.36*sin(1.81*z+.99*y)+n*1.41+rough*.415
    const bands=sin(diagonal)
    const bandMask=smooth(.41,.82,bands+q*.572+rough*.26)*smooth(-.255,.393,q+n*.291+.19*paddle)
    const shade=blend(base,light,.287+.5*n+.15*rough)
    shade.lerp(dark,smooth(.23,1,q)*.61).lerp(ink,bandMask*.888)
    const line=abs(q-.096-.047*sin(4*z)+.045*n+.031*rough)
    shade.lerp(spot,.67*smooth(.104,.012,line)*smooth(-.34,.864,n+.266*bands+rough*.33))
    shade.lerp(belly,smooth(-.172,-.761,q+.18*n+.081*rough+.26*paddle))
    shade.lerp(dark,paddle*.7*smooth(.59,.964,abs(q)))
    shade.lerp(mark,paddle*smooth(.771,.934,q+.067*n)*smooth(.24,-.58,bands)*.73)
    const folds=sin(z*24.16+sin(y*4.2)+1.4*x)
    return shade.multiplyScalar(.927+.097*n+.123*rough+.085*folds+.052*cos(y*39.13+z*6.23))
  }
  m.loft(S.body.map(([z,y,w,h])=>[0,y,z,w,h]),hide,bodyWeights,42,6,'z',
    (v,s,q)=>{
      const z=v.z,y=v.y,paddle=smooth(-3.21,-6,z)
      const wave=sin(z*23.75+y*2.15+sin(y*3.81)), neck=smooth(1.446,2.69,z)
      // The tail fin has raised rays and a pinched leading edge.
      const keel=bell((q+.178)/.195)*.195-bell((q-.587)/.312)*.146
      v.x*=1+paddle*(keel-.179*q+.06*wave)
      v.x*=1+.017*wave+.024*noise(z*5.04,y*3.72)+.031*neck*sin(13.45*z-8*y)
      const seam=bell((q-.16-.13*sin(1.51*z))/.146)
      v.x+=s*.019*(seam-bell((q+.026)/.109))*(1-paddle)
      v.y+=.011*paddle*q*wave
      v.y-=.016*smooth(.4,.96,-q)*sin(19.2*z+.4*sin(10*v.x))*(1-paddle)
    })
  // Keep the expansion joints local to the belly and throat. Their
  // weights share the existing spine influences even in a full turn.
  const chest=m.joint('chest',0,2.77,.491,c.torso)
  const throat=m.joint('throat',0,2.956,2.671,c.neck)
  const fin=m.joint('fin',0,1.686,-6.649,c.end)
  for(let i=0;i<first(c);i++){
    const y=m.p[i*3+1],z=m.p[i*3+2],b=i*4
    let j=chest,t=smooth(-.852,.286,z)*smooth(1.81,1.17,z)*smooth(3.21,2.177,y)
    if(z>1.91){
      j=throat;t=smooth(2.005,2.564,z)*smooth(3.571,2.987,z)*smooth(3.261,2.633,y)
    }
    if(z< -5.68){j=fin;t=smooth(-5.852,-7.632,z)}
    if(t>0){m.weights[b]*=1-t;m.weights[b+1]*=1-t;m.bones[b+2]=j;m.weights[b+2]=t}
  }
  for(const side of sides)hindLeg(c,side,hide)
  // Slim scutes along the leading rim of the neck.
  for(let i=0;i<11;i++){
    const t=i/10,z=2.102+1.13*t,y=3.186+.693*smooth(.07,.997,t)
    const r=.079+.031*sin(PI*t)
    m.thorn([0,y-.095,z],[0,y+.116-.053*t,z-.138],r,
      (x,y,z,s,q,t)=>blend(dark,spot,t*t*.538),bodyWeights,[0,.023,.023],7)
  }
}


function hindLeg(c,side,hide){
  const {m,S,pal,torso}=c,[base,dark,,,ink]=pal
  const [z,y,w,r,bend]=S.hind
  const x=w*side,prefix=side<0?'bl':'br'
  const k=[x*1.135,y*.593,z+y*bend*.738]
  const h=[x*1.167,y*.363,z-y*bend*.481]
  const foot=[x*1.192,r*.379,z+.115*y]
  const hip=m.joint(prefix+'hip',x,y,z,torso)
  const knee=m.joint(prefix+'knee',...k,hip)
  const ankle=m.joint(prefix+'ankle',...h,knee)
  const toes=m.joint(prefix+'toes',...foot,ankle)
  const link=(u,v)=>[Math.hypot(u[1]-v[1],u[2]-v[2]),Math.atan2(v[2]-u[2],u[1]-v[1])]
  c.limbs.push({prefix,side,front:false,z,y,dir:1,r,k,h,foot,
    linkA:link([x,y,z],k),linkB:link(k,h),linkC:link(h,foot),long:true})
  const paint=(x,y,z,s,q,t)=>{
    const rim=noise(y*13.9,z*6.831)
    const bands=sin(9.74*z-2.1*y+1.23*sin(5.413*y)+.59*rim)
    const color=hide(x,y,z,s,clamp((y-1.752)*.643,-.15,.823))
    color.lerp(base,.436).lerp(ink,.589*smooth(.28,.92,bands)*smooth(1.532,2.911,y))
    color.lerp(dark,smooth(1.922,.432,y)*.632)
    return color.multiplyScalar((.907+.087*rim+.043*sin(y*31+q*2))*(.744+.252*smooth(.438,.772,abs(x))))
  }
  // The upper leg keeps a broad pelvic anchor. Below the knee each tube is
  // normal to the corresponding long bone to prevent sharp folds at speed.
  m.loft([
    [x*.651,3.126,z-.13,.014,.017],
    [x*.742,2.935,z-.031,.257,.388],
    [x*.834,2.769,z-.016,.394,.508],
    [x*.927,2.549,z+.033,.482,.599],
    [x*1.031,2.212,z+.117,.549,.682],
    [x*1.068,1.971,z+.199,.521,.69],
    [x*1.084,1.741,z+.336,.438,.583],
    [x*1.104,1.512,k[2]-.157,.373,.452],
    [k[0],k[1]-.063,k[2]-.062,.344,.369],
    [k[0],k[1]-.212,k[2]-.098,.237,.268],
    [k[0],k[1]-.293,k[2]-.181,.054,.072]
  ],paint,(x,y,z,s,q,t)=>{
    if(t<.64)return [torso,hip,smooth(-.04,.64,t)]
    return [hip,knee,smooth(.706,1,t)*.432]
  },20,3,'down',(v,s,q,t)=>{
    v.x*=1+.017*q+.027*sin(q*5.604+1.328*t)+.014*sin(t*16.41+s*4.653)
  })
  m.loft([
    [k[0],k[1]+.119,k[2]+.191,.094,.111],
    [k[0],k[1]-.008,k[2]+.039,.291,.302],
    [k[0],k[1]-.039,k[2]-.191,.343,.337],
    [k[0],1.29,-.71,.346,.303],
    [h[0],1.139,-.918,.288,.226],
    [h[0],.968,-1.084,.229,.188],
    [...h,.191,.181],
    [h[0],h[1]-.092,h[2]-.09,.123,.119],
    [h[0],h[1]-.15,h[2]-.117,.004,.004]
  ],paint,(x,y,z,s,q,t)=>t<.39?[hip,knee,smooth(-.09,.314,t)]:[knee,ankle,.385*smooth(.568,.937,t)],
    14,3,'curve')
  m.oval(...h,.206,.191,.188,paint,knee,12,8)
  const [fx,fy,fz]=foot
  m.loft([
    [h[0],h[1]+.087,h[2]-.076,.101,.118],
    [...h,.18,.163],
    [h[0],.759,-1.032,.167,.16],
    [h[0],.611,-.892,.151,.139],
    [fx,.413,-.733,.166,.142],
    [fx,.277,fz-.076,.215,.173],
    [fx,.168,fz+.049,.263,.141],
    [fx,.139,fz+.164,.163,.099]
  ],paint,(x,y,z,s,q,t)=>t<.388?[knee,ankle,smooth(-.06,.22,t)]:[ankle,toes,smooth(.673,.992,t)],
    14,3,'curve')
  const scales=(x,y,z,s,q,t)=>blend(dark,base,.36+.367*q+.191*sin(44*t))
  // Large metatarsal scales lie flush with the sloping front of the shin.
  for(let i=0;i<5;i++){
    const t=i/4,z=-1.006+t*.368,y=.865-t*.384
    m.oval(fx,y,z,.135,.041,.046,scales,ankle,8,4,-.056)
  }
  m.oval(fx,fy-.022,fz+.155,.323,.186,.484,scales,toes,14,9)
  const keratin=col(0x937759),nail=(x,y,z,s,q,t)=>blend(ink,keratin,.238+.35*t+.109*s)
  for(const i of [-1,0,1]){
    const len=i===0?1.319:i===side?1.032:1.101
    const finger=(t,h,r,d)=>[fx+i*(.109+.288*t),h,fz+len*t,r,d]
    m.loft([finger(.04,.213,.091,.065),finger(.205,.194,.168,.132),
      finger(.381,.162,.178,.16),finger(.472,.131,.142,.124),
      finger(.596,.139,.149,.129),finger(.71,.112,.128,.104),
      finger(.786,.11,.109,.106),finger(.86,.111,.072,.077),finger(.896,.097,.012,.014)],
    scales,toes,11,2,'z')
    const claw=first(c)
    m.loft([finger(.786,.111,.077,.056),finger(.853,.123,.084,.076),
      finger(.918,.107,.059,.054),finger(1.015,.043,.018,.021),finger(1.032,.024,.002,.003)],
    nail,toes,8,2,'z')
    texture(c,claw,.173,1.248)
    for(let j=0;j<4;j++){
      const t=.396+.12*j, [tx,,tz]=finger(t),ty=[.285,.251,.235,.198][j]
      m.oval(tx,ty,tz,.136-.011*j,.038,.092,scales,toes,7,4,-.014)
    }
  }
  m.thorn([fx-.13*side,.383,fz-.204],[fx-.309*side,.181,fz-.472],.071,nail,ankle,[0,.037,0],7)
}


// Parallel bands of tissue stretch between independently angled dorsal rays.
// Rings are built along the length of the sail, returning down the other face.
function sail(c){
  const {m,pal,bodyWeights,rare}=c
  const [base,dark,belly,mark,ink]=pal
  const amber=blend(mark,belly,.461), burnt=col(rare?0xab7744:0x782f22)
  // z, root height, rim height and fore-aft offset at the tip of each ray.
  const rays=[
    [-3.597,2.36,2.57,-.15],[-3.243,2.429,2.903,-.221],[-2.881,2.484,3.27,-.286],
    [-2.504,2.644,3.737,-.277],[-2.171,2.727,4.217,-.258],[-1.897,2.843,4.571,-.218],
    [-1.661,2.974,4.845,-.165],[-1.397,3.061,4.97,-.086],[-1.136,3.135,5.012,-.062],
    [-.876,3.175,4.966,-.052],[-.599,3.218,4.958,-.009],[-.326,3.276,5.034,.015],
    [-.012,3.278,5.168,.021],[.255,3.275,5.306,.036],[.557,3.294,5.349,.073],
    [.823,3.276,5.325,.091],[1.08,3.246,5.254,.127],[1.317,3.183,5.049,.135],
    [1.527,3.143,4.758,.137],[1.728,3.056,4.327,.132],[1.967,2.994,3.757,.09],
    [2.236,2.936,3.25,.04],[2.427,2.99,3.16,0]
  ]
  const sections=(rays.length-1)*7,rows=16, n=2*rows
  for(let i=0;i<=sections;i++){
    const t=i/7,[z,root,lip,sweep]=spline(rays,t)
    const u=i/sections, furrow=sin(PI*t)**2
    const nick=.064*bell((t-8.385)/.137)+.093*bell((t-15.657)/.163)+.038*bell((t-3.586)/.158)
    const top=lip-.052*furrow-.037*noise(z*19,28)-nick
    const baseIndex=m.p.length/3
    for(let j=0;j<n;j++){
      const side=j<rows?1:-1
      const f=1-abs(j/rows-1)
      const lateral=smooth(0,.044,u)*smooth(1,.971,u)
      const flare=sin(PI*f)
      const tz=z+sweep*pow(f,1.405)+.076*sin(PI*f)*cos(t*.39)
      const ty=mix(root,top,f)
      const relief=pow(1-furrow,1.624)
      const stipple=noise(tz*11.2,ty*9.137)
      const bands=noise(2.745*tz,3.063*ty)
      let thickness=(.028+.165*(1-f)**2+.043*relief+.009*stipple+.019*flare)
      thickness*=lateral*smooth(0,.065,f)*smooth(1,.932,f)
      if(!thickness)thickness=.0004
      const tx=side*thickness+.035*f*sin(t*.532)
      const dusk=f+.089*bands+.072*stipple+.057*cos(tz*8.02+ty)+.036*cos(PI*t)
      const tint=blend(dark,base,smooth(.029,.278,f))
      tint.lerp(burnt,smooth(.113,.566,dusk))
      tint.lerp(mark,smooth(.344,.592,dusk)*(.843+.145*bands))
      // Warm membranes and a torn dark border with small ochre windows.
      tint.lerp(amber,.934*smooth(.61,.838,dusk)*smooth(.25,.78,.28*bands+relief+.21*stipple))
      tint.lerp(burnt,smooth(.76,.985,dusk+.113*(furrow-.5)))
      tint.lerp(ink,.958*smooth(.829,.995,f+.035*stipple+.089*bands+.036*furrow))
      tint.lerp(amber,.783*bell((f-.838+.032*bands)/.046)*smooth(.679,.98,furrow+stipple*.228))
      tint.multiplyScalar(.736+.392*relief+.146*stipple+.161*bands+.08*sin(t*16.31+ty*.915))
      m.point(tx,ty,tz,tint,bodyWeights(0,root,z))
    }
    if(i)m.join(baseIndex-n,n)
  }
}


// From occiput to rosette: Z, upper lip, roof, upper width, lower width,
// and dentary depth. Each arch follows the same undulating tooth line.
const profile=[
  [3.232,3.239,3.479,.145,.042,.026],
  [3.405,3.21,3.756,.357,.206,.167],
  [3.639,3.207,3.878,.406,.33,.287],
  [3.911,3.237,3.883,.384,.311,.236],
  [4.131,3.268,3.765,.298,.267,.194],
  [4.361,3.233,3.656,.251,.232,.17],
  [4.595,3.185,3.563,.215,.199,.158],
  [4.864,3.153,3.466,.189,.172,.143],
  [5.083,3.162,3.424,.167,.162,.137],
  [5.205,3.191,3.416,.165,.161,.156],
  [5.36,3.158,3.442,.196,.181,.159],
  [5.524,3.126,3.485,.232,.219,.156],
  [5.643,3.143,3.457,.216,.213,.148],
  [5.722,3.177,3.385,.164,.174,.134],
  [5.772,3.18,3.285,.11,.122,.089],
  [5.801,3.19,3.209,.002,.078,.069],
  [5.825,3.179,3.184,.001,.002,.008]
]
const cross=z=>{
  let a=0,b=profile.length-1
  for(let i=0;i<13;i++){
    const u=(a+b)*.5
    if(spline(profile,u)[0]<z)a=u
    else b=u
  }
  return spline(profile,(a+b)*.5)
}
const gap=z=>.051+.012*cos(6*z)
const gingiva=col(0x753736),pharynx=col(0x2d0e17)
function skull(c){
  const {m,pal,head,jaw}=c
  const [base,dark,belly,mark,ink]=pal
  const chin=blend(belly,base,.381), start=first(c)
  for(const upper of [true,false]){
    const sign=upper?1:-1,bone=upper?head:jaw
    const n=upper?28:20, steps=(profile.length-(upper?2:1))*5
    for(let i=0;i<=steps;i++){
      const [z,lip,roof,w,wh,deep]=spline(profile,i/5)
      const width=upper?w:wh, edge=upper?lip:lip-gap(z)
      const size=upper?roof-lip:deep
      const ring=m.p.length/3
      for(let j=0;j<n;j++){
        const a=j*TAU/n,s=cos(a),q=sin(a)*sign
        const flank=abs(s), h=max(0,q), gum=smooth(.03,-.52,q)
        const gumRise=.047*smooth(.976,.58,flank)-.019*bell((flank-.79)/.131)
        const innerH=min(size,gumRise*smooth(.002,.134,width))
        const relief=pow(h,.916)*(1+.014*cos(23*z+5*h))
        let y=edge+sign*(q<0?innerH:size*relief)
        const socket=bell((z-3.906)/.112)*bell((y-3.662)/.105)
        const rim=bell((y-3.739+.167*(z-3.89))/.072)*bell((z-3.955)/.186)
        const cheek=bell((z-3.838)/.249)*bell((y-3.437-.177*(z-3.778))/.159)
        const slit=bell((y-3.463+.23*(z-4.566))/.053)*bell((z-4.568)/.092)
        let x=width*cap(s,q>0?.733:1)
        if(upper)x*=1-.193*socket+.184*rim+.143*cheek-.093*slit+.017*sin(43*z+.64*y)
        else x*=1-.026*sin(15.83*z+.746)+.085*bell((z-3.936)/.277)
        // The rear of each jaw rounds into a continuous cheek at the hinge.
        const hinge=smooth(4.024,3.722,z)*smooth(.321,0,h)
        x*=1-.178*hinge
        y+=sign*.035*hinge
        if(h>0){
          y+=.005*sin(z*45+2.3*h)*pow(h,.308)
          if(upper)y+=.034*bell((z-3.962)/.166)*h**2
        }
        // A muscular cheek and a dull dark band through the eye.
        const rough=noise(19.2*z,24*y),broad=noise(6.53*z,9.21*y)
        const pigment=h+.086*rough+.084*broad
        const tint=blend(upper?chin:base,upper?base:chin,smooth(.028,.423,pigment))
        if(upper){
          const mask=bell((y-3.64+.239*(z-3.88)+.061*sin(7.81*z)+.039*rough)/.118)
          tint.lerp(dark,smooth(.45,.94,pigment)*.73)
          tint.lerp(ink,.745*mask)
          tint.lerp(ink,.833*socket)
          tint.lerp(mark,.318*rim)
          tint.lerp(dark,.734*slit)
        }else tint.lerp(dark,.548*smooth(.414,.91,broad+.515*rough+.3*abs(s)))
        tint.multiplyScalar(.934+.126*rough+.174*broad)
        if(q<0)tint.lerp(gingiva,gum).lerp(pharynx,.885*smooth(.798,.439,flank))
        m.point(x,y,z,tint,bone)
      }
      if(i)m.join(ring-n,n)
    }
  }
  texture(c,start,.923,1.635)
  // Each lip wraps the full rosette. Use the horizontal normal at the bend
  // so that the edge of the lower jaw remains smooth under a wide gape.
  for(const upper of [true,false]){
    const arch=[],lips=first(c)
    for(let i=0;i<26;i++){
      const z=mix(3.892,5.701,i/25)
      const [,edge,,w,wh]=cross(z)
      const extend=smooth(0,4,i)
      const y=upper?edge+.019:edge-gap(z)-.024
      const x=(upper?w:wh)*(.921+.031*extend)
      const r=.022*extend
      arch.push([x,y,z,r,r*(1.243+.128*sin(z*57))])
    }
    for(let i=1;i<=5;i++){
      const a=i/5*PI/2
      const z=5.701+sin(a)*(upper?.079:.098)
      const y=upper?3.194:3.102
      arch.push([.181*cos(a),y,z,.019,.023])
    }
    const path=arch.concat(arch.slice(0,-1).reverse().map(([x,...rest])=>[-x,...rest]))
    m.loft(path,(x,y,z,s,q)=>blend(base,chin,.537+.159*q+.175*noise(y*14,z*21)),upper?head:jaw,7,2,'z',
      (v,s,q,t)=>{
        const u=t*(path.length-1)
        const [x0,,z0]=spline(path,u-.05),[x1,,z1]=spline(path,u+.05)
        const [x,,z,r]=spline(path,u)
        const k=s*r/Math.hypot(x1-x0,z1-z0)
        v.x=x+(z1-z0)*k;v.z=z-(x1-x0)*k
      })
    texture(c,lips,.752,1.635)
  }
  const interior=first(c)
  // Restrict the webbed corners to the rear gap. The inner fold stretches
  // as the mandible drops, while the cranium remains independently posed.
  for(const side of sides){
    const stages=8,n=12
    for(let i=0;i<=stages;i++){
      const v=i/stages,z=mix(3.39,4.075,v)
      const [,edge,,width,w]=cross(z)
      const ring=m.p.length/3
      for(let j=0;j<n;j++){
        const a=j*TAU/n,t=.5+.5*sin(a)
        const x=side*mix(width,w,t)*(.916-.081*v)+cos(a)*(.072-.068*v)
        const color=blend(gingiva,pharynx,.364+.458*v+.1*cos(28*t))
        if(Math.sign(cos(a))===side)color.lerp(chin,.9*smooth(.873,.459,v))
        m.point(x,edge+.115-.26*t,z-.113*sin(t*PI),color,[head,jaw,t])
      }
      if(i)m.join(ring-n,n)
    }
  }
  m.oval(0,3.209,3.626,.294,.176,.28,pharynx,(x,y)=>[head,jaw,smooth(3.235,3.085,y)],12,8)
  // Rounded tongue base closes the back of the throat during a bellow.
  m.loft([[0,3.111,3.372,.19,.075],[0,3.156,3.593,.276,.139],
    [0,3.129,3.881,.242,.094],[0,3.146,4.125,.185,.087],
    [0,3.098,4.469,.131,.047],[0,3.069,4.734,.039,.037]],
    (x,y,z,s,q,t)=>blend(pharynx,gingiva,.25+.295*t+.086*q),
    (x,y,z)=>[head,jaw,smooth(3.043,3.92,z)],12,2,'z')
  const tongue=m.joint('tongue',0,3.107,3.897,jaw)
  const tonguePath=[]
  for(let i=0;i<=16;i++){
    const f=i/16,z=3.579+f*1.936,[,edge,,,w]=cross(z)
    tonguePath.push([0,edge-gap(z)+.009,z,w*(.638-.261*f)*smooth(1,.849,f),(.091-.063*f)*smooth(1,.857,f)])
  }
  m.loft(tonguePath,(x,y,z,s,q,t)=>blend(pharynx,col(0xb95f53),.296+.46*t+.096*sin(51.5*z+2.1*s)),
    (x,y,z)=>[jaw,tongue,smooth(3.89,5.442,z)],12,2,'z',(v,s,q)=>{v.y-=.019*max(q,0)*bell(s/.214)})
  texture(c,interior,.142,1.81)
  const enamelStart=first(c)
  teeth(c)
  texture(c,enamelStart,.046,2.1)
  face(c)
}

function teeth(c){
  const {m,head,jaw}=c
  const stain=col(0x926540),enamel=col(0xecdcb9),tip=col(0xffefd4)
  // Two independent arcs. Enlarged rosette teeth and shorter posterior
  // cones interlock instead of producing a uniform serrated saw edge.
  const row=[
    [3.996,.069,.024],[4.103,.078,.025],[4.205,.083,.026],[4.319,.093,.027],
    [4.402,.095,.026],[4.502,.112,.033],[4.607,.121,.035],[4.718,.124,.036],
    [4.825,.139,.034],[4.935,.136,.031],[5.039,.109,.029],[5.128,.081,.026],
    [5.219,.068,.025],[5.318,.086,.029],[5.411,.111,.031],[5.502,.162,.037],
    [5.591,.176,.039],[5.665,.17,.036],[5.728,.134,.03],[5.765,.092,.025]
  ]
  for(const a of sides)for(const upper of [true,false]){
    for(let i=0;i<row.length;i++){
      const [zi,l,r]=row[i]
      const f=upper?0:.502
      const z=zi+f*((row[i+1]?.[0]??5.79)-zi)+.0032*(m.seed()-.5)
      const [,lip,,w,wh]=cross(z)
      const x=a*(upper?w*.839:wh*.777)*(1-.31*smooth(5.613,5.802,z))
      const dir=upper?-1:1,edge=upper?lip:lip-gap(z)
      const length=(upper?l:.941*l)*(1.063-.232*m.seed())
      const curve=(.011+.016*m.seed())*(1.-1.611*smooth(5.07,5.737,z))
      const radius=r*(upper?1:.876)*(1-.159*smooth(5.62,5.812,z)), bone=upper?head:jaw
      const shade=.873+.123*m.seed()
      const color=(x,y,z,s,q,t)=>blend(stain,enamel,smooth(.115,.649,t))
        .lerp(tip,smooth(.627,.985,t)).multiplyScalar(shade*(.968+.064*Math.sin(16*(s+q))))
      m.loft([[x,edge-dir*.033,z-.008*smooth(5.661,5.801,z),radius*.923,radius*.826],
        [x,edge+dir*.028,z+.002,radius*.981,radius*.853],
        [x-a*.002,edge+dir*length*.683,z-curve*.162,radius*.553,radius*.491],
        [x-a*.007,edge+dir*length,z-curve,.0021,.0026]],color,bone,8,1,upper?'down':'up')
    }
  }
}


function face(c){
  const {m,pal,head,jaw,rare}=c
  const [base,dark,belly,mark,ink]=pal
  const ochre=blend(mark,belly,.476)
  const ridge=(x,y,z,s,q,t)=>blend(dark,base,.56+.459*q+.24*noise(17*z,11*y))
  // Singular midline crest with a warm, striated keratin sheath.
  const crest=first(c)
  const peak=rare?4.493:4.144
  m.loft([[0,3.47,4.096,.076,.524],[0,3.685,4.061,.102,.441],
    [0,3.902,4.036,.079,.297],[0,mix(3.9,peak,.47),3.974,.049,.218],
    [0,peak-.052,3.868,.033,.116],[0,peak,3.813,.007,.015]],
    (x,y,z,s,q,t)=>blend(dark,mark,smooth(.194,.716,t))
      .lerp(ochre,smooth(.75,.981,t)).multiplyScalar(.884+.139*sin(z*56+y*37)+.112*noise(z*18,y*13)),
    head,22,4,'up',(v,s,q,t)=>{
      v.z+=.015*sin(v.y*42)*t
      v.y-=.166*smooth(4.036,4.605,v.z)*smooth(.0,.175,t)
      v.x*=.941+.101*cos(v.z*41.4+v.y*18)
    })
  texture(c,crest,.429,2.136)
  for(const a of sides){
    const P=(x,y,z,r,h=r)=>[a*x,y,z,r,h]
    // Heavy adductor at the hinge and the fold leading into the lower lip.
    const jowl=first(c)
    m.loft([P(.181,3.222,3.281,.061,.096),P(.287,3.179,3.497,.128,.168),P(.297,3.181,3.57,.096,.142),
      P(.329,3.186,3.696,.086,.164),P(.314,3.178,3.823,.064,.117),
      P(.284,3.146,3.982,.011,.029)],(x,y,z,s,q,t)=>blend(base,belly,.322-.119*q+.15*noise(y*21,z*12))
        .lerp(pharynx,smooth(.01,-.69,s*a)*smooth(3.49,3.73,z)),
      (x,y,z)=>[head,jaw,smooth(3.284,3.158,y)],12,3,'z')
    m.loft([P(.186,3.206,3.504,.011,.036),P(.324,3.118,3.695,.047,.093),
      P(.324,3.121,3.834,.043,.106),P(.301,3.147,3.993,.026,.067),
      P(.211,3.113,4.479,.002,.013)],(x,y,z,s,q)=>blend(base,belly,.34+.34*q),jaw,10,3,'z')
    // Bony brow forming a shaded eye socket and a shallow nasal trough.
    m.loft([P(.245,3.565,3.496,.01),P(.33,3.642,3.619,.059,.084),
      P(.329,3.722,3.779,.068,.084),P(.31,3.747,3.916,.061,.071),
      P(.268,3.724,4.074,.042,.065),P(.227,3.621,4.223,.049,.041),
      P(.169,3.509,4.491,.004)],ridge,head,12,3,'z',(v,s,q,t)=>{
        const wrinkle=.061*sin(49.17*v.z+v.y*12.23)+.032*sin(69*v.z+t*9)
        v.x+=.057*s*max(0,-a*s)*smooth(.974,.638,t)
        v.y+=.043*wrinkle
        v.x+=a*.043*wrinkle
      })
    // An irregular line of raised supraorbital scales.
    for(let i=0;i<6;i++){
      const t=i/5, z=3.724+.313*t
      const x=.385-.081*t+.009*sin(t*PI), y=3.731+.046*sin(t*2.7+.116)
      const n=noise(37*z,17.4*a)
      m.oval(a*x,y,z,.014+.005*n,.018+.007*n,.037+.009*n,
        blend(base,ochre,.059+.045*n),head,6,3,.009*sin(2.7*t))
    }
    const ex=.324,ey=3.651,ez=3.913
    m.oval(a*(ex-.049),ey,ez,.073,.082,.117,dark,head,14,8,-.012)
    texture(c,jowl,.879,1.635)
    const cornea=first(c)
    const eye=m.joint(a<0?'eyeL':'eyeR',a*ex,ey,ez,head)
    const iris=col(rare?0x8c4e23:0xa16a29), gold=col(0xe6b446), pupil=col(0x0c1114)
    // Convex cornea and flecked iris. Both blend into the stationary socket.
    const rings=[[-.01,.102,.072,dark],[.017,.087,.058,ink],[.036,.065,.044,pupil],
      [.048,.038,.036,ink],[.051,.032,.031,iris],[.053,.022,.023,gold],
      [.054,.014,.019,iris],[.055,.011,.017,pupil],[.056,.0006,.0006,pupil]]
    const segments=32
    for(let i=0;i<rings.length;i++){
      const [x,l,h,color]=rings[i], baseIndex=m.p.length/3
      for(let j=0;j<segments;j++){
        const f=j/segments*TAU
        const u=cos(f),v=sin(f)
        const spoke=(sin(13*f)+sin(9*f+1.6)+sin(16*f+.3))*.147
        const tint=color.clone().multiplyScalar((1-.39*v)*(i>3?.706+spoke+.452*m.seed():1))
        m.point(a*(ex+x-u*l*.215),ey+v*h-u*l*.129,ez+u*l+.087*x,tint,eye)
      }
      if(i)m.join(baseIndex-segments,segments,a===1)
    }
    m.oval(a*(ex+.053),ey+.011,ez+.012,.004,.005,.005,0xf5f2d5,eye,6,4)
    texture(c,cornea,.002,1)
    const facial=first(c)
    const lid=m.joint(a<0?'lidL':'lidR',a*ex,c.S.head[1],ez,head)
    m.loft([P(.29,3.682,3.791,.008,.009),P(.357,3.705,3.836,.024,.021),
      P(.368,3.716,3.899,.022,.031),P(.35,3.707,3.942,.022,.031),
      P(.321,3.686,3.984,.029,.026),P(.25,3.631,4.039,.005,.009)],
      (x,y,z,s,q)=>blend(ink,base,.241+.431*q+.21*noise(87*z,y*5)),
      (x,y,z,s,q,t)=>[head,lid,smooth(.889,-.648,q)*smooth(.087,.344,t)*smooth(.913,.653,t)],
      9,2,'z')
    m.loft([P(.248,3.601,3.595,.012),P(.365,3.615,3.801,.024,.021),
      P(.363,3.607,3.901,.021,.015),P(.322,3.596,4.001,.021,.017),
      P(.221,3.544,4.169,.007,.011)],ridge,head,8,2,'z')
    // Recessed nares nearer the orbits than the end of the snout.
    const nostril=m.joint(a<0?'narisL':'narisR',a*.154,3.463,4.567,head)
    m.oval(a*.151,3.463,4.567,.043,.045,.086,dark,nostril,12,7,-.029)
    m.oval(a*.174,3.465,4.575,.027,.025,.059,0x0f181a,nostril,12,6,-.017)
    m.loft([P(.114,3.499,4.35,.007),P(.134,3.513,4.414,.012),P(.177,3.501,4.518,.026,.021),
      P(.165,3.468,4.628,.024,.017),P(.106,3.409,4.734,.004)],ridge,head,9,2,'z')
    // A soft fold under the eye, tapering into the nasal canal.
    m.loft([P(.217,3.581,3.462,.003),P(.358,3.533,3.659,.033,.021),
      P(.389,3.521,3.806,.057,.024),P(.362,3.494,3.944,.048,.024),
      P(.301,3.456,4.108,.019,.016),P(.175,3.421,4.228,.002)],
      (x,y,z,s,q)=>blend(base,dark,.236+.237*q),head,9,2,'z')
    // Scattered pits and raised lip scales along the terminal rosette.
    for(let j=0;j<21;j++){
      const z=4.123+.075*j+.025*m.seed()
      const [,edge,roof,w,wh]=cross(z)
      const r=.007+.009*m.seed()
      m.oval(a*w*.966,edge+.041+.047*m.seed(),z,r*1.224,r*.742,r*1.35,
        j%4===0?ink:dark,head,6,3,-.004)
      if(j%2)m.oval(a*wh*.914,edge-gap(z)-.057,z+.015,r*1.35,r*.821,r*1.061,dark,jaw,6,3)
      if(j<5||j>13)m.oval(a*w*.661,mix(edge,roof,.773),z,r*1.459,r*1.091,r*2.35,
        blend(base,belly,.133),head,6,4,-.006)
    }
    texture(c,facial,.78,1.635)
  }
}

function forelimbs(c){
  const {m,torso,pal}=c
  const [base,dark,belly]=pal
  const clawBase=col(0x443329),clawTip=col(0xcbb58e)
  const nail=(x,y,z,s,q,t)=>blend(clawBase,clawTip,.034+.527*t**3)
    .multiplyScalar(.928+.172*noise(x*28,y*17)+.119*sin(8*s+13*q+t*2))
  const armColor=(x,y,z,s,q,t)=>blend(base,dark,smooth(.089,.726,t)*.56+.264*sin(z*17.27-9.83*y)+.246*noise(y*8,z*5.13))
    .lerp(belly,.166*smooth(.976,.58,abs(x))).multiplyScalar(.93+.14*noise(y*21,z*12))
  for(const a of sides){
    const id=a<0?'L':'R'
    const upper=m.joint('arm'+id,.65*a,2.407,1.553,torso)
    const elbow=m.joint('elbow'+id,1.021*a,1.691,1.317,upper)
    const wrist=m.joint('wrist'+id,.962*a,1.329,2.037,elbow)
    const knuckle=m.joint('fingers'+id,.932*a,1.131,2.213,wrist)
    const P=(x,y,z,r,h=r)=>[x*a,y,z,r,h]
    const weights=(x,y,z,s,q,t)=>{
      if(t<.134)return [torso,upper,smooth(.028,.134,t)]
      if(t<.585)return [upper,elbow,smooth(.285,.56,t)]
      if(t<.863)return [elbow,wrist,smooth(.645,.823,t)]
      return [wrist,knuckle,smooth(.863,.978,t)]
    }
    m.loft([P(.336,3.019,1.574,.11,.174),P(.536,2.672,1.588,.298,.408),
      P(.662,2.379,1.549,.341,.415),P(.827,2.116,1.433,.285,.339),
      P(.982,1.917,1.332,.217,.289),P(1.027,1.712,1.291,.213,.244),
      P(1.037,1.583,1.441,.183,.196),P(1.034,1.479,1.643,.179,.214),
      P(.989,1.406,1.875,.139,.166),P(.958,1.324,2.051,.131,.148),
      P(.952,1.23,2.177,.158,.216),P(.929,1.102,2.241,.149,.181),
      P(.916,1.012,2.2,.03,.019)],armColor,weights,16,3,'curve',
      (v,s,q,t)=>{v.x*=1+.0081*sin(t*62+1.173*s)})
    m.oval(1.026*a,1.678,1.324,.197,.224,.201,armColor,elbow,11,6)
    // The strongly curved first digit remains visibly distinct in profile.
    for(let j=0;j<3;j++){
      const f=j-1,x=.922+.082*f,z=2.201-.134*f,y=1.056+.028*f,r=.084-.014*j
      const length=.446-.08*j
      m.loft([P(x-.071*f,1.206,z+.101*f-.031,.021,.036),P(x,1.153,z-.032,r*.93,r*1.11),P(x-.021,y,z+.03,r*1.19),
        P(x-.039,y-.112,z+.093,r*1.007),P(x-.073,y-.163,z+.089,r*.87),
        P(x-.071,y-.233,z+.088,r*.283)],armColor,knuckle,10,2)
      m.oval(a*(x-.066),y-.141,z+.107,r*.974,r*.759,r*1.024,dark,knuckle,8,5)
      const nailStart=first(c)
      m.loft([P(x-.063,y-.142,z+.091,r*.758,r*.775),
        P(x-.088,y-.211,z+.121,r*.757,r*.718),
        P(x-.142,y-.2-length*.435,z+.074,r*.465,r*.531),
        P(x-.183,y-.174-length*.677,z-.043,r*.241,r*.289),
        P(x-.206,y-.15-length*.721,z-.129,.003,.003)],nail,knuckle,10,3)
      texture(c,nailStart,.254,1.662)
      m.oval(a*(x-.033),y-.063,z+.118,r*.778,r*.741,r*.717,blend(base,dark,.363),knuckle,8,5)
    }
    for(let k=0;k<4;k++){
      const t=k/3
      m.loft([P(1.008,1.626-.156*t,1.62+.267*t,.03,.01),
        P(1.123,1.537-.164*t,1.627+.27*t,.031,.023),
        P(1.029,1.332-.062*t,1.575+.257*t,.008,.009)],
        (x,y,z,s,q)=>blend(base,dark,.2+.47*q),elbow,7,2)
    }
  }
}

export function sculpt(c){
  c.extra.surfaces=[]
  torso(c)
  const sailStart=first(c)
  sail(c)
  texture(c,sailStart,.748,1.584)
  forelimbs(c)
  skull(c)
  c.extra.skinStrength=new Float32Array(first(c)).fill(1)
  c.extra.skinFrequency=new Float32Array(first(c)).fill(1.09)
  for(const [start,end,intensity,scale] of c.extra.surfaces){
    c.extra.skinStrength.fill(intensity,start,end)
    c.extra.skinFrequency.fill(scale,start,end)
  }
  delete c.extra.surfaces
}


// In quiet water the animal dips its long jaw toward the surface. During a
// strike the neck drives first, the jaws snap, the wrists turn and the tail
// counters the motion. State transitions are filtered per instance.
export function animate(d,a,time,dt,preview=false){
  const r=d.rig
  const p=time+a.id*2.237, stride=TAU*d.phase
  const walk=d.walk*(1-d.down)
  const alive=1-d.down
  const water=smooth(-.06,-.917,a.y)
  const stalk=a.state==='stalk',charge=a.state==='charge',recover=a.state==='recover'
  const advance=stalk||charge
  // Seeking the gallery replays the motion from time zero and then samples
  // once at dt=0. Keep the impact history on that final sample.
  const restart=preview&&time===0
  const eased=(id,to,speed)=>d[id]=restart?to:damp(d[id]??to,to,speed,dt)
  const focus=eased('attention',advance?1:a.state==='alert'?.517:0,6.51)
  const snap=a.strike||0
  const hunt=eased('pursuit',charge?1:0,5.86)
  const roar=eased('display',smooth(0,.63,a.call||0),12.8)
  const bite=eased('lunge',snap,19.5)
  const idle=eased('fishing',a.state==='graze'?1:0,4.7)*(1-roar)
  const fishingPhase=preview?time*TAU/8+.035:p*.753+.387
  const plunge=sin(fishingPhase)
  const dip=idle*smooth(.107,.966,plunge)
  const gulp=idle*bell((cos(fishingPhase)+.353)/.123)*smooth(.66,.876,plunge)
  const pluck=idle*bell((cos(fishingPhase)-.141)/.152)*smooth(.85,.962,plunge)
  const lag=recover?smooth(.66,.09,a.age):0
  if(snap<.18||restart)d.followThrough=false
  if(snap>.955||recover)d.followThrough=true
  const force=sin(PI*smooth(.278,1,snap))*(d.followThrough?.093:1)
  const breath=sin(2.033*p+.119*sin(4.127*p))
  const scan=sin(.849*p+.684*sin(1.174*p))
  const left=a.id%2===0?-1:1
  const turn=a.lean||0
  // At rest on one flank, the large thigh and palm take the weight.
  // Curve the neck and tail back down to the resting plane of the trunk.
  const roll=a.state==='fallen'?smooth(.148,.961,a.age):0
  const rest=left*roll
  const buckle=a.state==='fallen'?smooth(.092,.349,a.age)*smooth(.564,.376,a.age):0
  const run=smooth(.74,6.35,a.speed)
  r.chest.scale.set(1+.061*breath*alive,1+.028*breath*alive+.064*roar,1)
  r.throat.scale.set(1+.217*roar+.148*force,1+.26*roar+.067*sin(10.27*p)*roar+.053*breath*alive+.288*gulp,1)
  const swing=walk*sin(stride)
  const rocking=walk*sin(stride*2-.38)
  const low=.108*hunt+.036*focus+.343*bite-.082*lag
  r.neck.rotation.set(
    .014+low+.035*breath*alive+.034*rocking+(.556-.19*water)*dip-.079*gulp-.27*roar+.201*d.down-.094*force,
    .171*scan*alive*(1-focus)+.109*turn+.037*swing+left*(.163*force-.16*bite+.077*lag),
    .049*cos(p*1.231)*alive+.064*turn-.194*left*force)
  r.head.rotation.set(
    .049+.038*sin(1.4*p)*alive-.046*rocking+.071*hunt+.214*dip-.134*gulp-.097*roar-.136*bite+.093*lag,
    .159*sin(.76*p-.82)*alive*(1-.934*focus)+.056*swing+.097*left*bite,
    .057*sin(p*1.276-.816)*alive-.162*left*roar+.247*force*left+.102*gulp*left)
  r.neck.rotation.y-=.317*rest
  r.head.rotation.y-=.074*rest
  const hinged=d.followThrough?1-smooth(.142,.81,snap):1-smooth(.756,.978,snap)
  const gape=.016+.019*(1+sin(2.54*p))+.059*hunt+.066*focus+.032*run
  r.jaw.rotation.x=mix(.051,(gape+.529*roar+.352*force+.071*lag+.051*pluck)*hinged+.008,alive)
  r.tongue.rotation.x=-(.031+.018*sin(14.98*p))*roar+.009*force
  const blink=max(bell(((p+.57)%5.736-.744)/.096),bell((p%9.12-2.971)/.069))
  const wide=clamp((1-blink)*alive*(1-.28*bite-.48*pluck)+.121*roar,.012,1.064)
  r.eyeL.scale.y=.5+.5*wide
  r.eyeR.scale.y=.5+.5*wide
  r.lidL.position.y=-.079*(1-wide)
  r.lidR.position.y=-.079*(1-wide)
  r.lidL.position.x=-.324-.009*(1-wide)
  r.lidR.position.x=.324+.009*(1-wide)
  const gaze=.179*scan*alive*(1-focus)
  r.eyeL.position.x=-.324+.012*(1-wide)
  r.eyeR.position.x=.324-.012*(1-wide)
  r.eyeL.rotation.y=gaze+.091*focus
  r.eyeR.rotation.y=gaze-.091*focus
  // The travelling wave gains amplitude toward the end of the paddle.
  const wave=1.447*p+1.285*sin(.394*p)
  r.tail.rotation.set(.039*sin(p*1.37)+.067*run-.042*water,
    alive*(.084*sin(wave)+.074*swing-.263*turn+.092*bite*left),0)
  r.tip.rotation.set(.058*sin(p*1.335-.816)+.039*run,
    alive*((.171+.163*water)*sin(wave-.857)+.057*swing-.134*turn),.054*sin(wave-.51))
  r.end.rotation.set(.076*sin(p*1.42-1.388)+.035*run,
    alive*((.19+.166*water)*sin(wave-1.741)-.17*turn-.062*rocking),.089*cos(wave-1.41))
  r.fin.rotation.set(.047*sin(wave-.792),alive*(.198+.058*water)*sin(wave-2.441),.119*sin(wave-2.069))
  r.tail.rotation.y+=.083*rest
  r.tip.rotation.y+=.106*rest
  r.end.rotation.y+=.061*rest
  // Rake the long toes backward only on the recovery part of a stride.
  // Counter the chest roll while the corresponding foot is carrying weight.
  const pace=smooth(.5,2.4,a.speed/(d.spec.size*a.size*d.spec.hind[1]))
  const grounded=mix(.635,.45,pace)
  for(const {prefix,side,foot} of d.limbs){
    const p=(d.phase+(side===1?.5:0))%1
    const u=clamp((p-grounded)/(1-grounded))
    const lift=sin(PI*u)*walk
    const hip=r[prefix+'hip'],knee=r[prefix+'knee'],ankle=r[prefix+'ankle'],toes=r[prefix+'toes']
    const angle=-(hip.rotation.x+knee.rotation.x+ankle.rotation.x)
    const offset=r.torso.rotation.x*foot[2]-r.torso.rotation.z*foot[0]
    hip.position.y=offset*(1-.83*lift)+(left===side?0:.164*buckle)
    hip.position.x=side*d.spec.hind[2]+(left===side?0:.18*rest)
    ankle.rotation.z=left===side?0:.16*rest
    toes.rotation.x=angle-r.torso.rotation.x+lift*(.092+.147*pace)*(1.18-.53*u)
    toes.rotation.z=-r.torso.rotation.z*(1-.74*lift)
  }
  for(const aSide of sides){
    const id=aSide<0?'L':'R'
    const flare=alive*(.061*breath+.214*roar+.148*force)
    r['naris'+id].scale.set(1+.298*flare,.97+flare,1+.12*flare)
    const swipe=(.749+.251*aSide*left)*eased('swipe'+id,.79*force+.42*bite,16.2)
    r['arm'+id].rotation.set(
      -.059-.223*aSide*swing+.038*breath-.431*swipe-.163*hunt+.471*d.down,
      -.094*aSide*swipe,
      aSide*(.036+.164*roar+.353*swipe+.071*run-.141*d.down))
    if(aSide!==left)r['arm'+id].rotation.z+=.105*rest
    r['elbow'+id].rotation.x=-.111+.065*aSide*swing-.218*swipe-.219*roar-.128*run-.264*d.down
    r['wrist'+id].rotation.set(-.088+.133*swipe+.043*sin(1.985*p)+.15*lag+.119*run,
      aSide*(.049-.335*swipe),.092*aSide)
    r['fingers'+id].rotation.x=.075+.054*sin(p*2.521)-.451*swipe+.367*bite
  }
}
