import {TAU,clamp,col,damp,mix,noise,smooth} from '../math.js'
import {spline} from '../sculpt.js'

const {abs,sin,cos,sqrt,exp,max,min}=Math
const sides=[-1,1]
const sideName=s=>s===1?'R':'L'
const finName=(s,fore)=>(fore?'f':'b')+(s===1?'r':'l')
const bell=x=>exp(-x*x)
const tint=(a,b,t)=>a.clone().lerp(b,clamp(t))
const grain=(x,y,z)=>.16*noise(x*5+z*2,y*4+z*5)+.095*noise(x*14+y*7,z*16)+.067*noise(z*42+y*25,x*27-y*17)

function colors({rare,pal}){
  const [base,dark,belly,mark,ink]=pal
  return {base,dark,belly,mark,ink,pearl:col(rare?0xffffff:0xffe6a8),
    sea:col(rare?0xffefdb:0x47c3b4),blue:col(rare?0xaa8e84:0x174d74),
    rust:col(rare?0xecad8e:0xbd552e),lip:col(rare?0x917567:0x3c4956),
    gum:col(0x9b5551),wine:col(0x421f2d),ivory:col(0xffedc4)}
}
function relief(c,start,strength,frequency=1.2){
  for(let i=start;i<c.m.p.length/3;i++){
    c.extra.skinStrength[i]=strength
    c.extra.skinFrequency[i]=frequency
  }
}

// The cervical chain sits between the two standard neck and head joints.
// Insert it before emitting any vertices, so every parent precedes its child.
function spine(c){
  const {m,S}=c
  const head=m.joints[c.head]
  const links=[16.48,19.36,22.69].map((t,i)=>{
    const [z,y]=spline(S.body,t)
    return {name:'cervical'+(i+1),x:0,y,z,parent:i?c.head+i-1:c.neck}
  })
  for(const j of m.joints)if(j.parent>=c.head)j.parent+=links.length
  head.parent=c.head+links.length-1
  m.joints.splice(c.head,0,...links)
  m.joints.forEach(({name},i)=>{m.byName[name]=i})
  const {end,tip,tail,torso,neck,cervical1,cervical2,cervical3}=m.byName
  const chain=[[-2.376,end],[-1.88,tip],[-1.404,tail],[-.702,torso],[.82,torso],
    [1.31,neck],[1.88,cervical1],[2.45,cervical2],[3.055,cervical3],[3.391,m.byName.head]]
  return z=>{
    for(let i=1;i<chain.length;i++){
      const [a,A]=chain[i-1],[b,B]=chain[i]
      if(z<=a)return A
      if(z<b)return A===B?A:[A,B,smooth(a,b,z)]
    }
    return m.byName.head
  }
}

function mantle(c,p){
  const {m,S}=c
  const weight=spine(c),start=m.p.length/3
  const headTone=(x,y,z,s,q)=>{
    const l=abs(x),fleck=grain(l*1.76,y*3,z*2.8)
    const brow=y-2.159+.047*smooth(3.43,3.83,z)+.0065*fleck-.006*sin(27*z)+.045*smooth(3.367,3.154,z)
    const bridge=smooth(3.389,3.771,z),stripe=bell((y-2.106-.013*sin(z*13.8))/.058)
    const flecks=sin(63*z+sin(28*y)+1.2*fleck)
    const mask=smooth(3.202,3.383,z)*smooth(3.789,3.638,z)*smooth(.049,.122,l)
    return tint(p.blue,p.base,.517+.26*sin(l*24+z*28))
      .lerp(p.dark,smooth(.18,.85,q))
      .lerp(p.ink,stripe*mask*.949)
      .lerp(p.dark,smooth(.74,.97,q)*.709)
      .lerp(p.ink,mask*smooth(.094,.043,Math.hypot(y-2.104,z-3.548)))
      .lerp(p.rust,bell(brow/.031)*mask)
      .lerp(p.mark,bell(brow/.019)*mask)
      .lerp(p.pearl,bell((brow-.008)/.008)*mask*.52)
      .lerp(p.belly,smooth(2.07,1.972,y+.022*fleck)*smooth(.2,-.634,q))
      .lerp(p.sea,bridge*.221*smooth(.6,.95,flecks))
      .lerp(p.pearl,.55*bell((q+.41+.067*sin(24*z))/.16))
      .lerp(p.lip,smooth(-.4,-.78,q))
      .multiplyScalar(.926+.95*fleck)
  }
  // One continuous surface runs from the tail tip to the snout. Let the
  // amber line climb from the side of the neck to meet the brow ridge.
  const rows=profile([...S.body.slice(0,25),...roof.slice(1)])
  // Sample the centreline before raising each cross section. This keeps the
  // underside and dorsal ridge in sync around even the tightest neck bend.
  let center,profileRing
  m.loft(rows,(x,y,z,s,q,t)=>{
    if(z>=3.452)return headTone(x,y,z,s,q)
    const l=abs(x),fleck=grain(l,y,z),k=q+.28*fleck
    const neck=smooth(.91,2.38,z)
    const phase=z*14.34+.846*sin(6.11*z)+.92*l+1.41*k+.3*sin(7*k+3*z)+2.4*fleck
    const band=smooth(.17,.87,cos(phase)+.27*sin(k*9.6+z*3))
    const mantle=smooth(-.23,.54,k+.24*band)
    const cord=k-.113-.075*sin(z*5.26)-.053*sin(phase*.84)-.481*smooth(2.94,3.456,z)
    const ring=(k-.474-.078*sin(z*5))/.19
    const oval=ring*ring+2.42*(1+cos(phase-.54))
    const shell=smooth(2.2,1.08,oval)*smooth(-2.51,-1.47,z)*(1-.76*neck)
    const cream=bell((k+.316+.045*sin(phase))/.104)
    const dorsal=smooth(.76,.994,k-.061*sin(phase*.59))
    const color=tint(p.sea,p.base,.28+.36*neck+.23*sin(z*4.68+k*3.2))
      .lerp(p.blue,mantle*.72)
      .lerp(p.dark,smooth(.39,.91,k)*.634)
      .lerp(p.ink,band*mantle*(.912-.11*neck))
      .lerp(p.sea,shell*.74)
      .lerp(p.ink,smooth(1.05,.26,oval)*shell)
      .lerp(p.pearl,smooth(.41,.084,oval)*shell*.92)
      .lerp(p.dark,exp(-22*cord*cord)*.806)
      .lerp(p.rust,bell(cord/.123)*.897)
      .lerp(p.mark,smooth(.128,.007,abs(cord))*.934)
      .lerp(p.pearl,bell((cord-.056)/.048)*.728)
      .lerp(p.sea,.76*cream)
      .lerp(p.belly,smooth(-.283,-.564,k+.026*sin(phase)))
      .lerp(p.ink,dorsal*.828)
      .multiplyScalar(1.025+.58*fleck+.057*cos(z*38+y*10+3*s))
    if(z>3.113)color.lerp(headTone(x,y,z,s,q),smooth(3.113,3.452,z))
    return color
  },()=>center,60,6,'curve',(v,s,q,t)=>{
    if(s===1){
      profileRing=spline(rows,t*(rows.length-1))
      center=weight(profileRing[2])
    }
    const [,cy,cz,w,h]=profileRing
    if(cz>=3.126){
      v.set(s*w,cy+q*h,cz)
      v.x*=1+.142*max(0,-q)*smooth(3.331,3.647,cz)
      if(q<0)v.y+=.0048*bell((q+.988)/.24)*smooth(3.46,3.59,cz)
      if(q>0)v.y+=.011*bell((abs(v.x)-.048)/.026)*smooth(3.713,3.826,cz)*smooth(4.022,3.934,cz)
      return
    }
    const z=v.z,wave=.5+.5*cos(z*28.7+v.y*8)
    const ridge=bell(s*7)*max(0,q)*smooth(-2.7,-1.6,z)*smooth(3.21,2.74,z)
    v.y+=.019*ridge*(.6+.4*wave)
    v.x*=1+.017*wave*bell((z-.026)*1.98)+.015*bell((z-1.42)*2.1)*cos(z*49+2*q)
    if(q<0)v.y+=.007*wave*bell((z-1.6)*2.6)
  })
  relief(c,start,.64,1.58)
}

// Section columns are half-span, elevation, sweep, half-chord, thickness.
// The forward set has a broad leading edge. The shorter rear pair trails
// further aft and changes angle independently during the recovery stroke.
const front=[
  [.362,.584,.669,.119,.105],[.504,.552,.651,.214,.147],[.632,.546,.65,.225,.143],
  [.765,.545,.653,.181,.105],[.913,.553,.644,.196,.091],[1.063,.549,.595,.249,.088],
  [1.219,.52,.513,.292,.084],[1.391,.478,.406,.313,.076],[1.553,.432,.288,.313,.063],
  [1.727,.397,.148,.294,.056],[1.889,.367,-.013,.253,.046],[2.039,.351,-.171,.179,.038],
  [2.148,.349,-.313,.103,.029],[2.212,.36,-.408,.036,.017],[2.238,.372,-.45,.002,.003]]
const rear=[
  [.304,.594,-.834,.114,.091],[.433,.556,-.856,.19,.132],[.55,.533,-.879,.199,.126],
  [.701,.519,-.933,.153,.102],[.842,.506,-1.007,.161,.085],[.968,.481,-1.103,.212,.077],
  [1.092,.446,-1.207,.244,.068],[1.244,.392,-1.336,.273,.06],[1.397,.354,-1.476,.27,.053],
  [1.541,.326,-1.634,.258,.049],[1.658,.306,-1.786,.216,.041],[1.772,.288,-1.931,.148,.035],
  [1.866,.273,-2.083,.084,.026],[1.923,.279,-2.183,.03,.016],[1.939,.285,-2.229,.002,.003]]
function paddle(c,p,s,fore){
  const {m,torso}=c,rows=fore?front:rear,key=finName(s,fore)
  const ids=[torso],names=['hip','knee','ankle','toes']
  for(const [i,t] of [1.55,4.55,7.26,10.48].entries()){
    const [x,y,z]=spline(rows,t)
    ids.push(m.joint(key+names[i],s*x,y,z,ids[i]))
  }
  const weights=u=>{
    if(u<=2.94)return [torso,ids[1],smooth(.17,2.78,u)]
    if(u<=6.01)return [ids[1],ids[2],smooth(2.94,6.01,u)]
    if(u<=8.91)return [ids[2],ids[3],smooth(6.01,8.91,u)]
    return [ids[3],ids[4],smooth(8.91,12.41,u)]
  }
  // The cutaway renderer samples this very same paddle and skinning field.
  const paddles=c.extra.paddles??={}
  paddles[key]={rows:rows.map(([x,...rest])=>[s*x,...rest]),weights:t=>weights(t*14)}
  const start=m.p.length/3,N=30
  for(let j=0;j<=42;j++){
    const [x,y,z,w,h]=spline(rows,j/3),t=j/42,k=weights(j/3),base=m.p.length/3
    for(let i=0;i<N;i++){
      const q=sin(TAU*i/N),u=cos(TAU*i/N),l=u*.5+.5
      const f=bell((t-.623)*3.94)
      const tendon=cos(17.34*u+t*4.97)*f
      const v=h*q*(.958+.51*u-.09*tendon)+w*(.046*u+.074*f*u*u)
      const patch=grain(x,y,z+w*u)
      const leading=smooth(.626,.952,u+.51*patch)
      const vein=smooth(-.21,.68,tendon+.47*patch+.24*sin(19*t))*f
      const spots=sin(21*u+12*t+.87*sin(8*t))
      const trail=smooth(-.527,-.968,u+.29*patch)
      const color=tint(p.base,p.blue,.217+.65*t)
        .lerp(p.sea,.32*vein+.17*(1-l))
        .lerp(p.dark,smooth(.182,.947,spots+.73*patch)*.72)
        .lerp(p.belly,smooth(.11,-.69,q)*.97)
        .lerp(p.ink,leading*.854)
        .lerp(p.mark,trail*.81)
        .lerp(p.ink,smooth(.742,.945,t+.051*spots)*.87)
        .lerp(p.pearl,smooth(.719,.946,t)*leading*.867)
        .multiplyScalar(.81+.91*patch+.24*vein+.151*sin(t*4.23))
      if(t<.31){
        const [,cy,,ch]=surface(c.S.body,z+w*u)
        const height=(y+v-cy)/ch
        color.lerp(tint(p.sea,p.belly,smooth(-.21,-.54,height)),.925*smooth(.311,.116,t))
      }
      m.point(x*s,y+v,z+w*u,color,k)
    }
    if(j)m.join(base-N,N,s===1)
  }
  relief(c,start,.58,1.51)
}

// The orbital disc is a spherical cap. The iris, its short radial striations
// and the wet glint swivel together. Two other caps roll over it on a blink.
function eyes(c,p,s){
  const {m}=c,head=m.byName.head,tag=sideName(s)
  const x=s*.144,y=2.103,z=3.55,a=.958,b=sqrt(1-a*a)
  const eye=m.joint('eye'+tag,x,y,z,head)
  const put=(u,v,w,color,bone)=>{
    m.point(x+s*(a*w-b*v),y+u,z+b*w+a*v,color,bone)
  }
  const start=m.p.length/3,black=col(0x080c14),bronze=col(0x7d401f)
  const N=46,ring=[0,.09,.22,.33,.41,.437,.456,.484,.527,.567,.615,.674,.716,.767,.788,.826,.906,1,1.14,1.41,1.71]
  for(let i=0;i<ring.length;i++){
    const angle=ring[i],base=m.p.length/3
    for(let j=0;j<N;j++){
      const phi=TAU*j/N,U=cos(phi),V=sin(phi),r=.0501
      const ray=.382*sin(phi*18+.71*sin(j*4)+angle*8)+.271*cos(phi*11-4*angle)
      const pigment=tint(black,bronze,smooth(.409,.471,angle)*smooth(.817,.73,angle))
        .lerp(p.mark,smooth(.454,.532,angle)*smooth(.73,.592,angle)*.791)
        .lerp(p.pearl,.51*bell((angle-.47)*51))
        .multiplyScalar(clamp(.982-.719*U+ray,.163,1.721))
      put(r*U*sin(angle),r*V*sin(angle),r*cos(angle)+.0018*bell(angle*2.7),pigment,eye)
    }
    if(i)m.join(base-N,N,s===1)
  }
  m.oval(x+s*.044,y+.0115,z+.0195,.0039,.0047,.0049,0xfffcf4,eye,12,7)
  m.oval(x+s*.0435,y+.0064,z+.0239,.0028,.0026,.0023,0xdaeaff,eye,9,5)
  relief(c,start,.024,1.3)
  for(const u of sides){
    const base=m.p.length/3
    const lid=m.joint((u===1?'upperLid':'lowerLid')+tag,x,y,z,head)
    const L=26
    for(let i=0;i<=9;i++){
      const h=i/9,r=.0537+(u===1?.0019:.00026)+.00126*bell((h-.119)*9)
      for(let j=0;j<L;j++){
        const angle=(j/L-.5)*TAU
        const rise=(u===1?.681:.576)*(.495+.505*max(0,cos(angle)))
        const lift=mix(rise,1.571,h)
        const color=tint(p.ink,p.dark,smooth(.06,.42,h)).lerp(
          u===1?p.mark:p.base,.419*bell((h-.273)*5.22)*smooth(-.1,.81,cos(angle)))
        put(u*r*sin(lift),r*cos(lift)*sin(angle),r*cos(lift)*cos(angle),color,lid)
      }
      if(i)m.join(base+(i-1)*L,L,s===u)
    }
    relief(c,base,.46,2.1)
  }
}

const roof=[
  [3.161,2.055,.052,.054],[3.254,2.058,.135,.129],[3.348,2.064,.173,.154],
  [3.425,2.082,.182,.139],[3.501,2.09,.169,.125],[3.575,2.081,.155,.112],
  [3.644,2.068,.139,.087],[3.723,2.056,.118,.071],[3.804,2.049,.101,.063],
  [3.873,2.046,.092,.057],[3.937,2.043,.096,.054],[3.999,2.037,.091,.044],
  [4.035,2.029,.056,.031],[4.052,2.028,.002,.001]]
const chin=[
  [3.288,1.997,.059,.054],[3.365,1.974,.132,.071],[3.447,1.957,.158,.066],
  [3.54,1.946,.142,.054],[3.644,1.945,.118,.044],[3.739,1.945,.097,.039],
  [3.839,1.947,.079,.036],[3.918,1.948,.076,.034],[3.99,1.953,.073,.031],
  [4.018,1.96,.041,.021],[4.024,1.961,.002,.001]]
const profile=path=>path.map(([z,y,w,h])=>[0,y,z,w,h])
function surface(path,z){
  const j=clamp(path.findLastIndex(r=>r[0]<z),0,path.length-2)
  return spline(path,j+clamp((z-path[j][0])/(path[j+1][0]-path[j][0])))
}

function face(c,p){
  const {m}=c,{head,jaw}=m.byName
  let start=m.p.length/3
  m.loft(profile(chin),(x,y,z,s,q)=>{
    const f=grain(abs(x),y*2,z*3)
    return tint(p.belly,p.sea,.328+.142*sin(z*56))
      .lerp(p.blue,smooth(-.38,.483,q+.12*f)*.893)
      .lerp(p.pearl,bell((q+.2)/.26)*.96)
      .lerp(p.lip,smooth(.436,.894,q))
      .multiplyScalar(.912+.7*f+.041*cos(z*131))
  },jaw,32,4,'z',(v,s,q,t)=>v.x*=1+.174*max(0,q)*smooth(.26,.64,t))
  relief(c,start,.694,2.12)
  // Low cheek arches shelter the eyes. Two rows of pits break up the jaw
  // edges. Each nostril has a dark slit that contracts on a dive.
  for(const s of sides){
    eyes(c,p,s)
    start=m.p.length/3
    m.loft([[.126*s,2.141,3.306,.002,.003],[.15*s,2.138,3.385,.017,.017],
      [.147*s,2.148,3.475,.02,.02],[.157*s,2.155,3.528,.028,.022],
      [.148*s,2.154,3.58,.025,.02],[.129*s,2.127,3.627,.018,.017],
      [.09*s,2.108,3.682,.011,.01],[.058*s,2.093,3.735,.001,.005]],
    (x,y,z,u,q,t)=>tint(p.dark,p.mark,.718*smooth(.879,-.099,q)).lerp(p.ink,smooth(-.53,-.964,q)*.86)
      .lerp(p.pearl,bell((q+.148)/.26)*.62).multiplyScalar(.91+.139*cos(t*94)),head,11,3,'z')
    m.loft([[.137*s,2.017,3.323,.01,.004],[.179*s,2.039,3.404,.014,.013],
      [.172*s,2.036,3.481,.018,.016],[.159*s,2.041,3.559,.013,.012],
      [.143*s,2.054,3.614,.008,.009],[.11*s,2.071,3.714,.002,.003]],
    (x,y,z,u,q,t)=>tint(p.dark,p.sea,.291+.196*cos(38*t))
      .lerp(p.mark,.52*bell((q+.21)*2.22)),head,10,3,'z')
    const key='nostril'+sideName(s)
    const naris=m.joint(key,.077*s,2.097,3.76,head)
    m.oval(.075*s,2.094,3.76,.021,.015,.039,tint(p.blue,p.dark,.43),head,16,10,-.009)
    m.oval(.08*s,2.104,3.761,.0158,.0071,.0294,p.dark,naris,14,9,-.006)
    m.oval(.081*s,2.108,3.758,.0093,.00472,.0246,0x101522,naris,14,9,-.0052)
    for(let j=0;j<12;j++){
      const z=3.639+j*.0342
      const [,y,w,h]=surface(roof,z)
      const r=.0021+.001*cos(16.38*j+.372*s)
      m.oval(s*w*1.003,y-.261*h+.0031*sin(17*j),z,r*.925,r*.973,r*1.32,p.ink,head,7,5)
      const [,yl,wl,hl]=surface(chin,z)
      m.oval(s*wl,yl-.031*hl,z,r*.82,r*.86,r*1.12,p.dark,jaw,6,4)
    }
    relief(c,start,.48,2.67)
  }
}

function mouth(c,p){
  const {m}=c,{head,jaw}=m.byName
  const tongue=m.joint('tongue',0,1.976,3.67,jaw)
  const tints=(_,y,z,s,q,t)=>tint(p.wine,p.gum,.43+.174*sin(43*z)+.127*q)
  const start=m.p.length/3
  const palate=roof.slice(4).map(([z,y,w,h],i)=>[0,y-.88*h,z,w*.847,(i===0||i>7)?.002:.013])
  const lower=chin.slice(2).map(([z,y,w,h],i)=>[0,y+.77*h,z,w*.843,(i===0||i>6)?.002:.0114])
  m.loft(palate,tints,head,16,3,'z')
  m.loft(lower,tints,jaw,16,3,'z')
  m.loft([[0,1.978,3.477,.024,.016],[0,1.99,3.562,.083,.026],
    [0,1.984,3.702,.061,.021],[0,1.983,3.851,.04,.013],[0,1.981,3.953,.003,.001]],
  (x,y,z,s,q)=>tint(p.gum,p.wine,.227+.461*bell(x*81)+.112*cos(z*168)),
  (x,y,z)=>[jaw,tongue,smooth(3.605,3.756,z)],18,4,'z',(v,s,q)=>v.y-=.0061*max(0,q)*bell(s*4.32))
  for(const s of sides){
    const vertex=(x,y,z,w,h)=>[s*x,y,z,w,h]
    // A fan of elastic tissue connects both sides of the gape.
    m.loft([vertex(.076,1.981,3.426,.048,.045),vertex(.111,1.982,3.506,.022,.041),
      vertex(.095,1.981,3.548,.014,.027),vertex(.081,1.981,3.588,.001,.005)],
    (x,y,z,s,q,t)=>tint(p.lip,p.wine,.56), (x,y)=>[jaw,head,smooth(1.956,2.016,y)],10,4,'z')
  }
  relief(c,start,.182,2.17)
  const teeth=m.p.length/3
  const enamel=(x,y,z,s,q,t)=>tint(p.lip,p.ivory,smooth(.004,.621,t)).multiplyScalar(.884+.13*q)
  const tooth=(s,upper,x,y,z,len,r,slant)=>{
    const sign=upper?-1:1
    const point=(t,w)=>[s*(x+.021*t*(1-t)-.004*t*t),y+sign*len*t,z+len*(slant*t-.377*t*t),w,w*1.04]
    m.loft([point(0,r),point(.314,r*.913),point(.69,r*.488),point(1,.00038)],
      enamel,upper?head:jaw,8,2,upper?'down':'up')
  }
  for(const s of sides)for(const upper of [true,false]){
    for(let i=0;i<17;i++){
      const z=3.583+.0262*i+(upper?.012:.002)+.0021*sin(i*3.67+s*4.8)
      const [,y,w,h]=surface(upper?roof:chin,z)
      const tip=smooth(3.84,4.016,z)
      const len=(.047+.027*tip+.0064*sin(5.14*i+.715*s)+.0063*cos(1.9*i-s))*(upper?1:.913)
      const x=w*(upper?.866:.721)
      const from=y+(upper?-.381:.56)*h
      tooth(s,upper,x,from,z,len,.0069+.00268*tip,.262+.171*tip+.042*cos(i*1.66))
    }
    // A small fan of recurved teeth at the front of the narrow muzzle.
    for(let n=0;n<3;n++){
      const x=(upper?.011:.008)+n*(upper?.02:.0165)
      const z=upper?4.038-.0039*n*n:4.012-.0036*n*n
      tooth(s,upper,x,upper?2.013:1.961,z,(upper?.052:.046)+.008*sin(n*3.81+s),.0076,.782-.079*n)
    }
  }
  relief(c,teeth,.061,2.2)
}

export function sculpt(c){
  const p=colors(c)
  c.extra.skinStrength=[];c.extra.skinFrequency=[]
  c.extra.jaws={upper:roof,lower:chin}
  mantle(c,p)
  for(const s of sides)for(const fore of [true,false])paddle(c,p,s,fore)
  face(c,p)
  mouth(c,p)
}

// Each hydrofoil pitches into its power stroke, rotates to feather the
// return, then lets the flexible end follow. The rear pair follows the wake.
function stroke(r,s,fore,phase,w,run,turn,down,fall,side){
  const key=finName(s,fore)
  const phi=phase-(fore?0:1.04)+s*.118*turn
  const thrust=.343+.477*w+.18*run
  const flap=thrust*(1-.16*s*turn)*(1-down)
  const low=side===s
  const tuck=fall*(low?.114:.524)
  const sweep=.209+.329*sin(phi-.171)*flap-.071*w+.113*turn*s
  const lift=(.057+.026*run+.021*abs(turn))*smooth(.28,-.771,cos(phi-.586))*flap
  const drive=(fore?-.035:.019)+.081*flap*cos(phi)-.041*turn*s+lift
  const hip=r[key+'hip'],knee=r[key+'knee'],ankle=r[key+'ankle'],end=r[key+'toes']
  hip.rotation.set(.022*flap*sin(phi),s*mix(sweep,tuck+.124,down),
    s*mix(drive,(low?1.352:.141)*fall-.021,down),'YZX')
  knee.rotation.set(.046*flap*sin(phi-.491),s*(.057*flap*sin(phi-.72)+.056*down),
    s*(.044*flap*cos(phi-.79)+.035-.047*down),'YZX')
  ankle.rotation.set(.093*flap*sin(phi-.873),s*.056*flap*sin(phi-1.113),
    s*(.058*flap*cos(phi-1.49)-.029+.053*down),'YZX')
  end.rotation.set(.047*flap*sin(phi-1.229),s*.062*flap*sin(phi-1.568),
    s*(.093*flap*cos(phi-1.98)+.029*down),'YZX')
}

export function animate(d,a,time,dt,preview){
  const r=d.rig,dead=a.state==='fallen',down=clamp(d.down),live=1-down
  const age=a.age||0,t=time+a.id*2.319,phase=TAU*d.phase
  const run=smooth(.19,1,a.speed/(d.spec.speed*a.size))
  const w=d.walk*live,turn=(a.lean||0)*live,call=(a.call||0)*live,hit=(a.strike||0)*live
  const falling=dead?smooth(0,.84,age):0
  const side=a.fall?Math.sign(a.fall.dx*cos(a.yaw)-a.fall.dz*sin(a.yaw))||1:1
  const swoop=(a.state==='charge'||a.state==='stalk')
  d.rush=damp(d.rush||0,swoop?1:0,swoop?6.8:4.7,dt)
  const rush=d.rush*live
  const startle=live*(a.state==='alert'?bell((age-.32)/.273):0)
  // Two quick snatches separated by a slow search below the surface.
  const hunt=(preview?age:t)%8,rescan=bell((hunt-4.3)/1.33)
  const bite=bell((hunt-1.97)/.48)+bell((hunt-5.67)/.41)
  const snap=bell((hunt-1.754)/.193)+bell((hunt-5.508)/.162)
  const feed=d.grazing*live*(1-hit)
  const plunge=feed*(.306+.18*rescan+.473*bite)
  const breathe=sin(1.736*t),scan=sin(.781*t+.68*cos(t*.416))
  const focus=live*(1-.864*max(call,w,hit,plunge))
  const twitch=dead?sin(age*18.6)*exp(-age*3.1):0
  const low=clamp(.691*run*live+.518*rush+.53*hit)
  const roll=.026*w*sin(phase)+.047*turn+.014*live*sin(t*1.173)+.084*twitch
  r.torso.position.y=d.spec.hind[1]+.017*live*breathe+.029*w*cos(phase*2)+.205*falling
  r.torso.rotation.set(.018*live*sin(t*1.451)+.022*w*sin(phase*2-.5)+.047*plunge-.045*call,
    .034*w*sin(phase-.941)-.021*turn,roll)
  r.torso.scale.set(1+.013*live*breathe-.077*falling,1+.019*live*breathe,1)

  // Curvature propagates along the neck. The skull partly cancels the last
  // two joints, keeping the snout level in the glide and aimed in a lunge.
  const tilt=.303*low+.327*plunge-.208*call-.076*startle
  const dartY=.072*sin(phase-.58)*w
  const hanging=down*(dead?.345:.428)
  r.neck.rotation.set(tilt+.031*focus*sin(t*.74)+hanging+.061*twitch,
    .042*focus*scan+turn*.12+dartY*.281,-.286*roll)
  r.cervical1.rotation.set(.112*low+.137*plunge-.094*call-.053*focus*cos(t*1.419)+.067*down,
    .076*focus*sin(.744*t-.281)+.053*turn-.383*dartY,roll*.184)
  r.cervical2.rotation.set(-.021*low+.168*plunge+.062*call+.039*focus*cos(.922*t)+.104*down,
    .089*focus*sin(.71*t+.287)+.041*turn+dartY*.122,.043*focus*scan)
  r.cervical3.rotation.set(-.18*low+.172*plunge+.13*call+.057*focus*sin(t*1.49)+.068*down,
    .096*focus*sin(.746*t+.916)+dartY*.409+.14*down*side,.092*focus*cos(.93*t)-.19*roll)
  r.head.rotation.set(-.184*low+.221*plunge-.074*call+.081*focus*cos(1.594*t)
    +.091*hit+.077*feed*sin(hunt*6.28)-.203*down,
    .123*focus*sin(t*1.069)-.064*turn-.47*dartY+.136*down*side,
    .076*focus*sin(1.207*t-.424)-.698*roll-.084*down*side)
  const swallow=.118*feed*bell((hunt-2.65)/.36)*(1+.46*sin(t*15))
  const gape=.014+.013*live*sin(t*3.87)+call*(.631+.041*sin(t*16.42))
    +rush*(.382-.369*hit)+.153*hit+feed*.425*snap+swallow+.104*down
  r.jaw.rotation.set(min(.78,gape),0,0)
  r.tongue.rotation.set(-.117*gape+.054*gape*sin(t*16.74)*live,0,0)
  r.tail.rotation.set(.04*sin(t*.859)*live-.058*plunge,.138*live*sin(phase-.784)-.163*turn,0)
  r.tip.rotation.set(.058*live*sin(t*1.177-.741)+.136*plunge,.196*live*sin(phase-1.525)-.194*turn+.063*down*side,0)
  r.end.rotation.set(.081*live*sin(t*1.134-1.193)+.129*plunge,.237*live*sin(phase-2.148)-.067*turn+.116*down*side,0)
  const blink=t%5.53
  const close=clamp(down+bell((blink-1.221)/.067)+bell((blink-4.271)/.077)+.732*hit+.738*bite*feed)
  for(const s of sides){
    const tag=sideName(s)
    r['eye'+tag].rotation.set(0,-s*(.093+focus*.078*scan+.22*hit),s*.083*live*cos(t*1.477))
    r['upperLid'+tag].rotation.set(.237*close,0,-s*.831*close)
    r['lowerLid'+tag].rotation.set(-.188*close,0,s*.678*close)
    r['nostril'+tag].scale.setScalar(1-.55*plunge-.47*down+.049*breathe*live+.066*call)
    for(const fore of [true,false])stroke(r,s,fore,phase,w,run,turn,down,falling,side)
  }
}
