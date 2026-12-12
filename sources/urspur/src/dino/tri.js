// Triceratops. Continuous shoulder and hip sockets share the body's vertices,
// so the scapula and the thigh stay joined throughout the charge.
import {clamp,col,damp,hexMix,mix,noise,PI,rand,smooth,TAU,v3} from '../math.js'
import {spline} from '../sculpt.js'
import {Quaternion} from 'three'
import {height} from '../terrain.js'
const {abs,atan2,cos,exp,hypot,max,min,pow,sin,sqrt}=Math
const sides=[-1,1]
const bell=(n,w)=>exp(-(n*n)/(w*w))
const mottling=(x,y,z)=>.62*noise(z*4.86+y*.39,x*4.2+y*4.6)+.38*noise(x*13.4+z*13.7,y*14.1+z*.87)

export function configure(S){
  S.palette=[0x69786b,0x293734,0xc0ad87,0xb96832,0x211d1c]
  S.radius=1.546
  S.hind=[-1.026,2.117,.642,.528,.14]
  S.front=[1.196,1.888,.687,.45,.134]
  S.head=[2.095,2.156]
  S.jaw=[2.437,2.082]
  S.neck=1.023
  S.tail=-1.52
  S.body=[
    [-4.707,1.305,.003,.006],[-4.452,1.274,.082,.096],[-4.03,1.275,.141,.184],
    [-3.34,1.414,.257,.325],[-2.755,1.573,.392,.464],[-2.026,1.896,.574,.617],
    [-1.593,2.046,.728,.806],[-1.064,2.102,.879,1.028],[-.602,2.011,1.006,1.11],
    [-.12,1.922,1.1,1.124],[.436,1.944,1.073,1.048],[.795,1.985,1.002,.978],
    [1.223,2.012,.906,.9],[1.534,2.043,.796,.762],[1.812,2.072,.684,.669],
    [2.148,2.122,.595,.598],[2.43,2.211,.396,.44],[2.61,2.24,.088,.123]
  ]
}

// Tangents use actual ring spacing, so the contour is continuous at the hips.
function section(path,z){
  const k=max(0,min(path.length-2,path.findLastIndex(p=>p[0]<=z)))
  const a=path[max(0,k-1)], b=path[k], c=path[k+1],e=path[min(path.length-1,k+2)]
  const dz=c[0]-b[0], t=clamp((z-b[0])/dz),v=1-t,l=dz*t*v*v/(c[0]-a[0]),r=dz*t*t*v/(e[0]-b[0])
  const s=t*t*(3-2*t)
  const axis=j=>mix(b[j],c[j],s)+l*(c[j]-a[j])-r*(e[j]-b[j])
  return [axis(1),axis(2),axis(3)]
}

function pelt(ctx,x,y,z,t){
  const [base,dark,belly,mark]=ctx.pal,ax=abs(x)
  const n=mottling(x,y,z),spot=noise(ax*4.11+z*.51,y*3.23-z*3.02)
  const coal=sin(z*7.63+1.85*y+.74*sin(2.4*z+1.94*y)+1.08*ax+n*1.1)
  const saddle=smooth(.08,.89,t+.31*coal+.16*n)
  const fork=smooth(.41,.886,coal+.29*n)*smooth(-.23,.43,t+.25*spot)
  const c=base.clone().lerp(dark,.553*saddle+.43*fork)
  c.lerp(mark,(.136+.328*saddle)*smooth(.13,.96,spot+.32*n))
  c.lerp(belly,smooth(-.23,-.81,t+.123*n+.046*spot)*.82)
  c.lerp(belly,.17*smooth(.37,.84,abs(n))+.075*smooth(.38,.89,spot))
  return c.multiplyScalar(.94+.179*n+.091*spot+.047*cos(23*y-3*z+2.68*ax))
}
function back(ctx){
  const {m,S,bodyWeights,torso,pal}=ctx
  const breath=m.joint('ribs',0,2.146,-.04,torso)
  const throat=m.joint('gular',0,2.04,1.843,ctx.neck)
  const skin=(x,y,z)=>{
    const w=bodyWeights(x,y,z)
    const tongue=smooth(1.562,1.86,z)*smooth(2.289,1.879,z)*smooth(1.927,1.346,y)
    if(tongue>.002)return [ctx.neck,throat,tongue*.885]
    if(!Array.isArray(w)||(!w.includes(torso)))return w
    const f=smooth(.875,.217,abs(z))*smooth(3.018,2.43,y)*smooth(.12,.76,abs(x)+max(0,1.793-y))
    if(f<.004)return w
    return [torso,breath,.943*f]
  }
  const rings=S.body
  function contours(z,ang){
    const [cy,w,h]=section(rings,z)
    const s=cos(ang), t=sin(ang)
    const ribs=bell(z-.042,.721)*bell(t-.065,.551)
    const flutes=ribs*(.013*cos(22.8*z+3.46*t)+.006*sin(41*z+5*t))
    const fold=cos(z*24.3-t*4.3+.52*sin(21*z+5*t))
    const dewlap=bell(z-1.928,.634)*smooth(-.427,-1,t)
    const tail=smooth(-1.11,-3.18,z)
    const ridge=smooth(.92,1,t)*(.049+.03*cos(z*12.01))*smooth(1.87,.74,z)
    const foldWidth=bell(z-1.646,.503)*(.023*fold+.008*cos(z*47-t*7.15))
    const skinNoise=noise(z*6.32+t*1.37,t*5.2+s*4.86)
    const x=(s*w*(1-.087*t+.029*sin(z*3.26+t))-s*.046*ribs*t+s*flutes)*(1+foldWidth*1.42+.012*skinNoise) +tail*.116*sin(3.26+z*.95)
    const y=cy+(h*t*(1+.013*skinNoise)+ridge-.177*dewlap*(1+.157*fold))*(1+.45*foldWidth)
    return [x,y,z]
  }
  const N=64,I=TAU/N
  const ranges=[[-4.707,-1.818,26],[-1.818,-.284,10],[-.284,.5,10],[.5,1.866,10],[1.866,2.587,20]]
  const rows=[]
  for(const [x,y,n] of ranges)for(let i=0;i<n;i++)rows.push(mix(x,y,i/n))
  rows.push(2.587)
  const start=m.p.length/3, index=(j,i)=>start+j*N+(i+N)%N
  const openings=[{lo:26,hi:36,front:false},{lo:46,hi:56,front:true}]
  const aLo=-13, aHi=6, central=(aLo+aHi)*.5
  const sideIndex=(a,side)=>side>0?a:N*.5-a
  function socketCut(j,i){
    if(j<26||j>=56||j>=36&&j<46)return false
    const a=atan2(sin((i+.5)*I),abs(cos((i+.5)*I)))/I
    return a>aLo&&a<aHi
  }
  for(let j=0;j<rows.length;j++){
    const z0=rows[j]
    for(let i=0;i<N;i++){
      let z=z0, u=i*I
      const side=cos(u)>0?1:-1
      const polar=atan2(sin(u),abs(cos(u)))/I
      const hole=j<41?openings[0]:openings[1]
      const b=(j-(hole.hi+hole.lo)*.5)/5, c=(polar-central)/((aHi-aLo)*.5), lim=max(abs(c),abs(b))
      if(lim<1.53 && abs(polar)<16){
        const scale=1-smooth(1,1.53,lim),concentrate=pow(max(1,lim),2)
        const shiftB=b*(sqrt(1-.48*c*c/concentrate)-1)*scale
        const shiftC=c*(sqrt(1-.48*b*b/concentrate)-1)*scale
        z+=shiftB*(rows[hole.hi]-rows[hole.lo])*.5
        u+=shiftC*I*(aHi-aLo)*.5*side
      }
      const [x,y]=contours(z,u)
      const tint=pelt(ctx,x,y,z,sin(u))
      if(z>1.635 && sin(u)<0)tint.multiplyScalar(.83+.137*cos(z*24.3-sin(u)*4.3))
      m.point(x,y,z,tint,skin)
      if(j<rows.length-1&&!socketCut(j,i)){
        const A=index(j,i),B=index(j,i+1),C=A+N,D=B+N
        m.indices.push(A,B,C,B,D,C)
      }
    }
  }
  for(let k=1;k<N-1;k++){
    const end=start+(rows.length-1)*N
    m.indices.push(start,start+k+1,start+k,end,end+k,end+k+1)
  }
  for(const side of sides)for(const {lo,hi,front} of openings){
    const seam=[]
    const add=(j,i)=>{
      const u=(i-central)/((aHi-aLo)*.5),v=(j-(hi+lo)/2)/5,k=hypot(u,v)
      seam.push({ix:index(j,sideIndex(i,side)),s:u/k,f:v/k})
    }
    for(let i=aLo;i<aHi;i++)add(lo,i)
    for(let j=lo;j<hi;j++)add(j,aHi)
    for(let i=aHi;i>aLo;i--)add(hi,i)
    for(let j=hi;j>lo;j--)add(j,aLo)
    if(side<0)seam.reverse()
    leg(ctx,side,front,seam)
  }
  // Embedded enlarged scales gradually give way to a low dorsal ridge.
  const rng=rand(127)
  function boss(z,a,r,center){
    const c=contours(z,a),s=cos(a),t=sin(a)
    const [x,y]=c
    const extent=r*(1.07+.24*rng())
    const tint=pelt(ctx,x,y,z,t).lerp(pal[1],.17+.28*rng())
    const height=r*(center?.82:.297)
    const n=7,base=m.p.length/3
    for(let j=0;j<3;j++){
      const radius=[1,.72,.126][j],h=[-.051,.48,1][j]*height
      for(let i=0;i<n;i++){
        const theta=TAU*i/n
        const len=sin(theta)*extent*radius
        const curve=cos(theta)*r*radius
        const p=contours(z+len-h*.24,a+curve/max(.14,section(rings,z)[1]))
        const paint=tint.clone().lerp(pal[2],(j===0?0:j===1?.018:.07)*(.63+rng()*.538)).multiplyScalar(j===0?.493:1)
        m.point(p[0]+s*h,p[1]+t*h,p[2],paint,skin)
      }
      if(j>0)m.join(base+(j-1)*n,n)
    }
    for(let i=1;i<n-1;i++)m.indices.push(base+n*2,base+n*2+i,base+n*2+i+1)
  }
  for(let z=-4.05;z<1.71;){
    const size=smooth(-4.58,-1.54,z)*.055+.021
    boss(z,PI*.5+rng()*.056-.028,size*(.58+rng()*.44),true)
    z+=size*(1.786+.517*rng())
  }
  for(const side of sides){
    for(let z=-3.96;z<1.604;){
      const size=smooth(-4.58,-1.54,z)*.071+.026
      const a=.814+rng()*.17+.083*sin(z*4.728)
      boss(z,side>0?a:PI-a,size*(.516+rng()*.39))
      z+=size*(1.931+rng()*1.97)
    }
    for(let j=0;j<13;j++){
      const a=.54-(j%3)*.249+rng()*.105
      boss(-.247+j*.047+sin(j)*.04,side>0?a:PI-a,.033+rng()*.041)
    }
  }
}

function limbRig({m,torso,S,limbs}){
  // Bind the two forelimbs at the shoulder girdle, the hind pair further
  // inward at the pelvis. Elbows bend back, knees bend forward.
  const link=([,y0,z0],[,y1,z1])=>[hypot(y0-y1,z1-z0),atan2(z1-z0,y0-y1)]
  for(const side of sides)for(const front of [false,true]){
    const [z,y,w,r,bend]=front?S.front:S.hind
    const x=side*w,dir=front?-1:1,root=[x,y,z]
    const k=[x*(front?1.18:1.074),y*.61,z+y*bend*.71*dir]
    const h=[x*1.12,y*.254,z-y*bend*.478*dir]
    const foot=[x*1.14,r*.361,z+.028*y]
    const prefix=(front?'f':'b')+(side<0?'l':'r')
    const hip=m.joint(prefix+'hip',...root,torso)
    const knee=m.joint(prefix+'knee',...k,hip)
    const ankle=m.joint(prefix+'ankle',...h,knee)
    m.joint(prefix+'toes',...foot,ankle)
    limbs.push({prefix,x,side,front,z,y,dir,r,k,h,foot,long:false,linkA:link(root,k),linkB:link(k,h),linkC:link(h,foot)})
  }
}

function leg(ctx,side,front,seam){
  const {m,pal,torso}=ctx, [,dark,belly,mark]=pal
  const kw=(front?'f':'b')+(side<0?'l':'r')
  const hip=m.byName[kw+'hip'],knee=m.byName[kw+'knee'],ankle=m.byName[kw+'ankle'],toes=m.byName[kw+'toes']
  const H=m.joints[hip],K=m.joints[knee],A=m.joints[ankle],F=m.joints[toes]
  // [width offset, central Y, central Z, X radius, Z radius, slope, skinning, occlusion]
  const origin=front?.707:.689
  const bands=[
    [origin-.036,H.y-.159,H.z,front?.459:.524,front?.541:.6,.498,[torso,hip,.117],.88],
    [origin+.018,H.y-.282,H.z,front?.512:.574,front?.533:.609,.472,[torso,hip,.36],1],
    [origin+.04,H.y-.433,mix(H.z,K.z,.47),front?.462:.524,front?.475:.566,.363,[torso,hip,.716],1],
    [origin+.077,K.y+.186,mix(H.z,K.z,.804),front?.403:.471,front?.399:.461,.228,hip,.988],
    [origin+.091,K.y+.072,K.z,.359,.401,.128,[hip,knee,.22],.83],
    [origin+.099,K.y-.006,K.z,.354,.387,.065,[hip,knee,.52],.88],
    [origin+.106,K.y-.083,K.z,.341,.374,.019,[hip,knee,.82],.95],
    [origin+.092,mix(K.y,A.y,.343),mix(K.z,A.z,.306),.315,.361,0,knee,1],
    [origin+.075,mix(K.y,A.y,.567),mix(K.z,A.z,.552),.306,.33,0,knee,1],
    [origin+.054,mix(K.y,A.y,.756),mix(K.z,A.z,.835),.273,.293,0,[knee,ankle,.167],.93],
    [origin+.039,A.y+.042,A.z,.28,.315,0,[knee,ankle,.432],.84],
    [origin+.041,A.y-.028,A.z,.269,.304,0,[knee,ankle,.628],.9],
    [origin+.036,mix(A.y,F.y,.332),mix(A.z,F.z,.262),.273,.328,0,[knee,ankle,.914],.82],
    [origin+.029,mix(A.y,F.y,.494),mix(A.z,F.z,.567),.284,.337,0,ankle,.87],
    [abs(F.x),F.y+.071,F.z+.048,.318,.378,.014,[ankle,toes,.654],1],
    [abs(F.x),F.y+.004,F.z+.061,.353,.411,.016,toes,1],
    [abs(F.x),.082,F.z+.072,.363,.421,.008,toes,.93],
    [abs(F.x),.023,F.z+.083,.329,.393,.004,toes,.72],
    [abs(F.x),.007,F.z+.091,.311,.342,0,toes,.48]
  ]
  const n=seam.length, first=m.p.length/3
  const frame=(row,idx)=>row<0?seam[(idx+n)%n].ix:first+n*row+(idx+n)%n
  for(let j=0;j<bands.length;j++){
    const [cx,cy,cz,rx,rz,rise,weights,shade]=bands[j]
    for(let i=0;i<n;i++){
      const {ix,s,f}=seam[i]
      const s0=ix*3,X=m.p[s0],Y=m.p[s0+1],Z=m.p[s0+2]
      const proximal=1-smooth(.5,6,j),width=front?.94:1.04
      const twist=.09*pow(max(0,f),2)*smooth(.48,.183,cy)
      const skinCrease=.011*cos(24.26*cy+3.23*s+1.37*f+.26*side)
      const tendon=(.023*cos(f*6+cy*3)+skinCrease*1.12)*smooth(8,4,abs(j-9))
      let x=side*(cx+rx*s*width+twist+tendon*s),z=cz+rz*f*width
      let y=cy+rise*s-.031*f*smooth(1,5,j)*smooth(14,9,j)+.021*sin(s*4.18+f*2.88+side)*smooth(.12,.42,cy)*smooth(1.7,.74,cy)
      if(j<3){
        const i0=smooth(2.55,-.56,j)*.78
        x=mix(x,X,i0);z=mix(z,Z,i0);y=mix(y,Y,i0)
      }
      if(j>=14&&f>0){
        const fold=cos(atan2(s,f)*13.766)
        z+=.018*fold*f;y+=.022*fold*f*smooth(18,15,j)
      }
      const color=pelt(ctx,x,y,z,mix(-.087,.331,proximal)+s*.17)
      const occlusion=.672+.328*smooth(-.725,.3,s)
      color.lerp(dark,.31*smooth(1.6,.24,y)+.137*proximal)
      color.lerp(belly,.047+.091*(1-proximal))
      color.lerp(mark,.093*smooth(.53,.19,y))
      color.multiplyScalar(shade*occlusion*(.77+.21*clamp(y))+.105*cos(29.8*cy+3*s+1.14*f+side)+.049*sin(f*9+3.1*cy))
      m.point(x,y,z,color,weights)
      const a=frame(j-1,i),b=frame(j-1,i+1),c=frame(j,i),d=frame(j,i+1)
      m.indices.push(a,b,c,b,d,c)
    }
  }
  for(let i=1;i<n-1;i++)m.indices.push(frame(bands.length-1,0),frame(bands.length-1,i),frame(bands.length-1,i+1))
  const count=front?3:4
  for(let i=0;i<count;i++){
    const f=(i-(count-1)*.5),a=f*(front?.57:.49)+.107
    const length=.507-.049*abs(f)+(front?0:.036),space=front?.135:.116
    const toe=(t,y,rw,rh)=>[F.x+side*(.04+sin(a)*t*length),y,F.z+.072+cos(a)*t*length,space*rw,rh]
    const axis=[v3(cos(a),0,-side*sin(a)),v3(0,1,0)]
    m.loft([toe(.44,.13,.86,.093),toe(.649,.144,1.128,.151),toe(.8,.125,1.063,.128),toe(.941,.097,.94,.096),toe(1,.066,.788,.058),toe(1.022,.042,.55,.033),toe(1.023,.037,.005,.001)],
      (x,y,z,s,q,t)=>hexMix(0x2d2626,0xb7a286,smooth(.1,.926,t)*.84).multiplyScalar((.89+.107*sin(s*21+t)+.127*sin(s*8-2*t))*(.817+q*.261)),
      toes,14,2,axis,(p,s,q,t)=>{p.y=max(.008,p.y-.016*abs(s)+.006*sin(t*7+f*.42+s))})
  }
}

function shield(ctx){
  const {m,pal,head,rare}=ctx,[base,dark,belly,mark,ink]=pal
  const ochre=rare?col(0xd5a058):col(0xd27735)
  const rust=rare?col(0xb6753d):col(0x923b23)
  const ivory=rare?col(0xfde5bb):col(0xd4bd94)
  const border=rare?col(0x92755d):col(0x443329)
  // The parietal and squamosal margins are one rolled surface. The little
  // shields along the margin grow out of the rim, with one worn-down point.
  const N=144, radii=[.001,.094,.226,.389,.484,.559,.626,.682,.739,.798,.851,.9,.935,.966,.985,.995,1]
  function point(a,r,f){
    const u=sin(a),v=cos(a),n=noise(6.6*r*u,5.17*r*v)
    const phase=18*a+.151*sin(a*7)+.09*sin(11*a+.38)
    const scallop=.5+.5*cos(phase)
    const chipped=1-.65*bell(a-.711,.106)-.45*bell(a-TAU+1.073,.092)
    const upper=smooth(-.875,-.53,v)
    const edge=(.004+.141*pow(scallop,1.79)*chipped)*upper
    const radius=r+edge*smooth(.855,1,r)
    const x=u*(1.106+.261*v)*radius
    const arc=.74+.48*smooth(-.62,.35,v)
    const y=2.431+v*arc*radius+.093*radius-.109*bell(u,.18)*radius*smooth(.775,.99,v)
    const ridge=.031*cos(10*a+.37*sin(7*a)+.17*r)*smooth(.28,.92,r)+.017*cos(phase)*r
    const thick=.193-.108*r+.028*bell(r-.884,.073)+ridge+.031*n
    const margin=thick*(1-.39*scallop*smooth(.894,.995,r))*sqrt(max(0,1-smooth(.896,1,r)))*f
    const z=2.532-.637*(y-2.435)-.221*x*x-.263*radius*radius+.128*bell(x,.185)*r+margin+.018*n
    return [x,y+.386*margin,z]
  }
  function dye(a,r,f,x,y,z){
    const n=mottling(x,y,z),u=sin(a),v=cos(a)
    const v1=.5+.5*cos(18*a+.61*sin(8*a)+.63*r+n)
    const motif=r+.044*sin(7*a+1.52*r)+.033*cos(19*a+.16)+.054*n
    const streak=sin(a*14.23+.6*sin(8*a+4*r)+1.08*r+n*.55)
    const wash=smooth(-.69,.55,v)*smooth(.466,.73,motif)*smooth(.947,.804,r)
    const c=base.clone().lerp(dark,.33+.38*r+.13*n)
    if(f>0){
      c.lerp(ink,.5*bell(motif-.519,.102))
      c.lerp(rust,smooth(.349,.657,motif)*smooth(.938,.804,r)*.84)
      c.lerp(ochre,wash*(.553+.337*streak+.102*n))
      c.lerp(belly,smooth(.72,.983,streak)*wash*.941)
      c.lerp(dark,smooth(.08,.137,abs(motif-.744))*.269)
    }else{
      c.lerp(rust,.371*wash)
      c.lerp(ochre,smooth(.34,.821,r)*v1*.181)
    }
    const edge=r+.059*(v1-.5)+.011*n
    c.lerp(border,smooth(.831,.925,edge))
    c.lerp(ivory,smooth(.902,.987,edge)*(.617+.314*v1))
    return c.multiplyScalar(.873+.178*n+.17*v1+.091*cos(9*a+r*3.93))
  }
  const first=m.p.length/3
  const profile=[...radii,...radii.slice(0,-1).reverse()]
  for(let j=0;j<profile.length;j++){
    const r=profile[j], face=j<radii.length?-1:1
    for(let i=0;i<N;i++){
      const a=i*TAU/N,[x,y,z]=point(a,r,face)
      m.point(x,y,z,dye(a,r,face,x,y,z),head)
    }
    if(j)m.join(first+(j-1)*N,N,true)
  }
  const rng=rand(593)
  for(const a0 of sides){
    for(let i=0;i<17;i++){
      const a=a0*(.071+i*.118+.043*rng()),r=.855+.081*rng()
      const [x,y,z]=point(a,r,1)
      const sz=.015+.027*rng()
      m.oval(x,y,z-.007,sz,sz*.92,sz*.68,hexMix(border,ivory,.18+.18*rng()),head,6,4)
    }
  }
}

function horn(ctx,path,n,steps,baseTint,short,side=1){
  const {m,head,pal}=ctx
  const tip=col(0xe3d3b3),middle=col(0xbb9c73),root=col(0x634736)
  const stain=(a,t)=>sin(a*9+1.4*t+.21*side)+.45*sin(a*15-t*1.52)+.361*cos(a*3+2*t)
  m.loft(path,(x,y,z,s,q,t)=>{
    const a=atan2(q,s),streak=stain(a,t),k=t+.022*streak+.018*sin(a*3+t*4.6)
    const color=baseTint.clone().lerp(root,smooth(.078,.249,k))
    color.lerp(middle,smooth(.247,.579,k)).lerp(tip,smooth(.448,.88,k))
    color.lerp(pal[4],smooth(.945,1,t)*.35)
    return color.multiplyScalar(.884+.14*streak+.099*mottling(x,y,z)+.078*sin(84*t+2.48*a)*smooth(.917,.324,t))
  },head,n,steps,'curve',(p,s,q,t)=>{
    const a=atan2(q,s)
    const groove=.0087*stain(a,t)+.008*sin(t*84+a*2.88)
    const d=(short?.76:1)*groove*smooth(.02,.21,t)*smooth(.917,.276,t)
    p.x+=s*d;p.y+=q*d*.76;p.z-=q*d*.53
  })
  const tipRing=m.p.length/3-n
  for(let i=1;i<n-1;i++)m.indices.push(tipRing,tipRing+i,tipRing+i+1)
}

function horns(ctx){
  const {m,pal,head}=ctx,[base,dark,belly]=pal
  for(const side of sides){
    const root=base.clone().lerp(dark,.378)
    const worn=side<0?.03:0
    // A broad postorbital boss narrows into forward-swept keratin.
    horn(ctx,[
      [side*.415,2.565,2.431,.254,.239],
      [side*.452,2.664,2.579,.267,.249],
      [side*.484,2.786,2.746,.229,.234],
      [side*.508,2.927,2.924,.189,.198],
      [side*.536,3.051,3.181,.15,.154],
      [side*.556,3.126,3.423,.112,.118],
      [side*.558,3.191,3.669,.082,.084],
      [side*.54,3.246,3.907,.054,.054],
      [side*.501,3.32-worn,4.137-worn,.031,.029],
      [side*.438,3.405-worn,4.313-worn*2,.003+2*worn*.21,.003+2*worn*.21]
    ],32,4,root,false,side)
    m.loft([[side*.411,2.646,2.337,.118,.128],[side*.496,2.601,2.576,.148,.176],
      [side*.573,2.585,2.759,.094,.084],[side*.486,2.5,2.945,.081,.072],[side*.329,2.398,3.151,.013,.012]],
      (x,y,z,s,q)=>hexMix(dark,base,.457+.27*q+.14*mottling(x,y,z)),head,14,3,'z')
  }
  horn(ctx,[
    [0,2.197,3.525,.19,.228],[0,2.336,3.566,.187,.219],
    [.006,2.431,3.624,.157,.186],[.008,2.573,3.715,.117,.127],
    [.002,2.7,3.758,.065,.076],[-.016,2.864,3.733,.006,.003]
  ],24,4,base.clone().lerp(dark,.33),true)
}

const skullProfile=[
  [1.961,2.134,.381,.472],[2.116,2.237,.544,.636],[2.398,2.33,.662,.646],
  [2.609,2.355,.674,.556],[2.806,2.358,.627,.454],[3.022,2.305,.531,.367],
  [3.237,2.231,.445,.311],[3.451,2.191,.401,.292],[3.618,2.151,.374,.283],
  [3.744,2.09,.308,.263],[3.873,2.012,.224,.198],[3.941,1.951,.111,.134],[4,1.895,.016,.079]
]
function facePoint(z,s,q){
  const [cy,w,h]=section(skullProfile,z)
  const lip=smooth(2.732,3.19,z)
  const eye=bell(z-2.835,.14)*bell(q-.215,.261)
  const crest=bell(z-3.201,.516)*smooth(.461,.94,q)
  const jaw=bell(z-2.604,.29)*bell(q+.51,.357)
  const nose=bell(z-3.626,.164)*bell(q-.036,.364)
  const folds=bell(z-3.064,.239)*.013*cos(42*z+6.6*q+.431*sin(q*8))*(1-q*q)
  const shape=1-.088*q+.081*lip-.162*eye-.216*nose+.176*jaw-.124*crest+folds
  const x=s*w*shape
  const y=cy+h*(q-.87*smooth(-.124,-.497,q)*lip*(1+q))+.013*mottling(x,cy+h*q,z)
  return [x,y,z]
}
function faceX(z,y){
  const [cy,w,h]=section(skullProfile,z)
  const q=clamp((y-cy)/h,-.97,.97)
  return facePoint(z,sqrt(1-q*q),q)[0]
}
function visage(ctx){
  const {m,pal,head}=ctx,[base,dark,belly,mark,ink]=pal
  const N=42,p0=m.p.length/3
  const length=skullProfile.length-1,count=length*5
  for(let j=0;j<=count;j++){
    const z=spline(skullProfile,j/5)[0]
    for(let i=0;i<N;i++){
      const a=TAU*i/N, s=cos(a),q=sin(a)
      const [x,y]=facePoint(z,s,q)
      const n=mottling(x,y,z),k=sin(21*z+6.29*q)
      const stripe=y-.173*(z-2.76)
      const dirt=bell(z-3.35,.221)*bell(q+.261,.513)
      const c=base.clone().lerp(dark,.228+.08*n+.115*k)
      const mask=bell(stripe-2.4,.194)*smooth(3.553,2.795,z)+.331*bell(z-3.633,.155)
      c.lerp(ink,min(.78,.764*mask))
      c.lerp(mark,smooth(.26,.671,q)*bell(z-3.34,.193)*.381)
      c.lerp(belly,.32*dirt+.49*smooth(-.32,-.819,q+.163*n))
      c.lerp(dark,smooth(1.98,1.878,y)*.812)
      c.lerp(mark,bell(z-3.132,.279)*bell(q-.364,.154)*.419)
      c.lerp(belly,bell(z-3.123,.266)*bell(q+.133,.164)*.283)
      c.multiplyScalar(.93+.141*n+.099*k+.142*sin(y*31+z*13)*bell(z-3.053,.379))
      m.point(x,y,z,c,head)
    }
    if(j>0)m.join(p0+(j-1)*N,N)
  }
  // Strong jugal arc with outward and rearward facing hornlets.
  for(const side of sides){
    m.loft([
      [side*.501,2.178,2.432,.158,.172],[side*.566,2.122,2.521,.174,.259],
      [side*.603,2.109,2.648,.177,.238],[side*.584,2.14,2.759,.15,.172],
      [side*.512,2.193,2.914,.091,.156],[side*.47,2.219,3.02,.051,.056]
    ],(x,y,z,s,q,t)=>hexMix(base,dark,.31+.19*q+.13*sin(9*t)).lerp(belly,.13*smooth(.4,-1,q)).multiplyScalar(.913+.276*mottling(x,y,z)),head,16,3,'z')
    horn(ctx,[
      [side*.509,2.243,2.652,.206,.191],[side*.636,2.08,2.583,.178,.171],
      [side*.756,1.946,2.5,.121,.126],[side*.867,1.879,2.389,.072,.077],
      [side*.962,1.842,2.245,.001,.002]],
      14,3,base.clone().lerp(dark,.486),true,side)
  }
}

function mouth(ctx){
  const {m,pal,head,jaw}=ctx,[base,dark,belly,,ink]=pal
  const keratin=(x,y,z,s,q,t)=>{
    const wave=sin(s*21.35+z*6.28+y*7.14)
    const c=hexMix(0x231f20,0x695844,.311+.273*q+.129*wave)
    c.lerp(ink,.36*smooth(.86,.06,t))
    c.lerp(belly,.267*smooth(.792,.991,t))
    return c.multiplyScalar(1+.108*sin(y*64+z*14+s*7)+.126*mottling(x,y,z))
  }
  const seam=(x,y,z,s,q,t)=>hexMix(0x221918,0x512d2d,.284+.29*q)
  // A pair of skin webs folds into the cheek as the beak closes. Its upper
  // edge rides the skull and the lower edge is dragged by the jaw.
  for(const side of sides){
    const patch=[
      [2.651,2.095,.515,1.738,.334],[2.816,2.028,.558,1.789,.397],
      [3.013,1.979,.46,1.842,.376],[3.154,1.947,.386,1.84,.324],
      [3.26,1.93,.313,1.829,.27],[3.293,1.929,.241,1.84,.208],
      [3.241,1.939,.078,1.846,.07],[3.114,1.95,-.006,1.854,-.006]
    ]
    const first=m.p.length/3, n=8
    for(let i=0;i<=(patch.length-1)*3;i++){
      const [z,up,widthUp,low,widthLow]=spline(patch,i/3)
      for(let j=0;j<=n;j++){
        const t=j/n
        const reach=smooth(2.914,3.24,z)
        const corner=sin(PI*t)*(1-reach)
        const x=side*(mix(widthUp,widthLow,t)+corner*.016+.013*cos(42*z+2*t))
        const y=mix(up,low,t)+.028*t
        const c=hexMix(base,belly,smooth(.3,.935,t)*.914)
        c.lerp(dark,.226+.12*corner).lerp(ink,smooth(3.034,3.214,z)*.746)
        c.multiplyScalar(.827+.106*cos(42*z+2*t)+.18*mottling(x,y,z))
        m.point(x,y,z-.162*sin(t*PI)*smooth(2.82,3.14,z),c,[head,jaw,smooth(.06,.983,t)])
        if(i>0&&j<n){
          const a=first+(i-1)*(n+1)+j,b=a+n+1
          if(side<0)m.indices.push(a,a+1,b,a+1,b+1,b)
          else m.indices.push(a,b,a+1,a+1,b,b+1)
        }
      }
    }
  }
  // Lower edge of the maxilla, wedge-shaped mandible and its cutting plate.
  m.loft([[0,1.949,2.533,.189,.091],[0,1.959,2.855,.407,.057],
    [0,1.926,3.108,.366,.051],[0,1.889,3.356,.304,.055],
    [0,1.859,3.613,.271,.056],[0,1.817,3.817,.19,.064],[0,1.765,3.938,.046,.026]],seam,head,20,3,'z')
  m.loft([[0,2.04,2.232,.373,.296],[0,1.956,2.49,.491,.328],
    [0,1.847,2.794,.498,.267],[0,1.803,3.092,.427,.183],
    [0,1.777,3.293,.378,.129],[0,1.742,3.574,.315,.108],
    [0,1.702,3.774,.241,.124],[0,1.688,3.907,.084,.093]],
    (x,y,z,s,q,t)=>{
      const c=hexMix(belly,base,.32+.33*bell(z-2.565,.32)+.121*q)
      const f=cos(37*z+4*q)
      c.lerp(dark,smooth(-.31,.492,q)*smooth(3.38,2.587,z)*.746)
      return c.multiplyScalar(.858+.09*f+.158*mottling(x,y,z))
    },jaw,22,3,'z',(p,s,q,t)=>{
      p.x*=1+.017*cos(36.163*p.z+6.9*q)
      p.y+=smooth(.091,.447,q)*smooth(2.78,3.24,p.z)*.109*(1-q)
      p.y+=.023*sin(p.z*23.54+q*7.31)*smooth(3.153,2.733,p.z)
    })
  m.loft([[0,1.938,2.81,.11,.08],[0,1.916,3.09,.324,.066],[0,1.849,3.423,.263,.071],
    [0,1.806,3.66,.221,.059],[0,1.759,3.889,.154,.034]],seam,jaw,16,2,'z')
  m.oval(0,1.891,3.379,.218,.048,.367,0x623632,jaw,18,8,-.064)
  m.loft([[0,1.764,3.424,.246,.071],[0,1.731,3.623,.334,.142],[0,1.707,3.815,.29,.145],
    [0,1.699,3.931,.186,.139],[0,1.734,4.005,.051,.067],[0,1.776,4.031,.003,.001]],keratin,jaw,20,3,'z')
  m.loft([[0,1.901,3.41,.295,.078],[0,1.954,3.653,.337,.125],[0,1.964,3.76,.352,.154],
    [0,1.928,3.914,.31,.186],[0,1.833,4.039,.225,.173],[0,1.736,4.107,.145,.106],
    [0,1.624,4.158,.058,.066],[0,1.503,4.16,.001,.001]],
    keratin,head,28,4,'curve',(p,s,q,t)=>{p.x*=1-.09*q+.013*sin(s*11+t*4)})
}

function aperture(ctx,side,nose){
  const {m,head,pal}=ctx,[base,dark]=pal
  const name=(nose?'nostril':'lid')+(side<0?'L':'R')
  const z0=nose?3.613:2.837,y0=nose?2.151:2.449
  const x0=nose?.375:.604
  const joint=m.joint(name,side*x0,y0,z0,head)
  const n=nose?26:36
  const rings=nose?[
    // z radius, y radius, lateral height, tint, moving skin weight
    [.001,.001,-.014,0x100f10,1],[.051,.028,-.009,0x161313,1],
    [.083,.04,.003,0x271f1a,1],[.095,.045,.015,0x352c23,.97],
    [.105,.056,.022,0x64533a,.83],[.127,.072,.018,base,.67],
    [.166,.083,.012,dark,.24],[.188,.109,-.005,base,.1],[.201,.127,-.044,base,0],
  ]:[
    [.001,.001,.012,0x101715,1],[.018,.021,.011,0x080c0e,1],[.02,.022,.01,0x362519,1],
    [.024,.026,.008,0xb06920,1],[.032,.034,.006,0xd18d32,1],
    [.035,.036,.004,0x55391c,1],[.043,.038,.003,0x211c14,1],
    [.059,.039,0,0x1a1615,1],[.064,.043,.01,0x261e1b,1],
    [.073,.047,.021,0x635444,.97],[.082,.054,.027,dark,.81],
    [.092,.067,.028,base,.57],[.098,.072,.014,dark,.397],
    [.117,.083,.023,base,.201],[.145,.097,.012,dark,.09],
    [.167,.118,.004,base,0],[.202,.157,-.034,dark,0]
  ]
  const start=m.p.length/3
  for(let j=0;j<rings.length;j++){
    const [rw,rh,h,tint,weight]=rings[j]
    for(let i=0;i<n;i++){
      const a=i*TAU/n,s=cos(a),q=sin(a)
      const u=rw*s, tilt=nose?-.377:-.114
      const aperture=nose?1-.19*s:1-.244*s*s*smooth(4,8,j)
      const v=q*rh*aperture+tilt*u+.009*sin(5*a+2.56*rw)*smooth(9,15,j)
      const y=y0+v,z=z0+u
      const lid=nose?0:smooth(7,11,j)
      const x=x0+h-(nose?.278:.285)*u-(nose?.056:.346)*v+.013*lid*max(0,q)+.008*lid*sin(8*a+1.6*side+5.8*rw)
      const edge=smooth(rings.length-6,rings.length-1,j)
      const amplitude=nose?.011:.003
      const X=side*mix(x,faceX(z,y)+h-amplitude,edge)
      const grain=nose||j>=9?.154*mottling(X,y,z):.113*sin(17*a)
      const shade=nose?.874+.077*q:(j<8?.71-.381*q:.862+.094*q)
      const c=col(tint).multiplyScalar(shade+grain)
      c.lerp(base,smooth(nose?7:12,nose?9:17,j)*.56)
      if(!nose&&j>2&&j<7)c.multiplyScalar(1.04)
      m.point(X,y,z,c,[head,joint,weight])
    }
    if(j)m.join(start+n*(j-1),n,side<0)
  }
  if(!nose){
    m.oval(side*.609,y0+.014,z0+.012,.006,.007,.009,0xffefbf,joint,8,6)
    m.oval(side*.603,y0+.023,z0+.022,.004,.0028,.0037,0xb1cccf,joint,6,4)
  }
}
function complexion(ctx){
  const {m,head,pal}=ctx,[base,dark,belly]=pal, rng=rand(115)
  // Small non-uniform skull plates, flush to the maxillary surface.
  for(const side of sides){
    for(let j=0;j<29;j++){
      const t=j/29,ring=j%3
      const z=3.012+.44*t+.039*rng()
      const y=2.256+.076*sin(t*4.18+.26)+ring*.086-.09*t+.038*rng()
      const x=faceX(z,y),r=.017+.022*rng()
      const c=base.clone().lerp(dark,.174+rng()*.58).lerp(belly,.217*rng())
      m.oval(side*(x-.006),y,z,r*.564,r*.89,r,c,head,7,5,-r*.45)
    }
  }
}

export function sculpt(ctx){
  const {m,extra}=ctx
  limbRig(ctx)
  back(ctx)
  const torso=m.p.length/3
  shield(ctx)
  const face=m.p.length/3
  visage(ctx)
  const hornStart=m.p.length/3
  horns(ctx)
  const jawStart=m.p.length/3
  mouth(ctx)
  const eyes=m.p.length/3
  const eyeStarts=[]
  for(const side of sides){eyeStarts.push(m.p.length/3);aperture(ctx,side,false)}
  const nose=m.p.length/3
  for(const side of sides)aperture(ctx,side,true)
  const spots=m.p.length/3
  complexion(ctx)
  extra.skinStrength=new Float32Array(m.p.length/3).fill(1)
  extra.skinFrequency=new Float32Array(m.p.length/3).fill(1)
  extra.skinFrequency.fill(1.376,torso,face).fill(1.634,face,hornStart).fill(1.94,hornStart,jawStart).fill(1.396,jawStart,eyes).fill(2.48,eyes,spots).fill(1.714,spots)
  extra.skinStrength.fill(.42,hornStart,jawStart).fill(.613,jawStart,eyes).fill(.747,eyes,nose).fill(.847,nose,spots)
  for(const start of eyeStarts)extra.skinStrength.fill(.042,start,start+36*9)
}

// The heavy, widely spaced feet need separate terrain contacts. Resolve each
// stance in the shoulder's local plane after cancelling body sway and breathing.
const contact=v3(),unrotate=new Quaternion(),unroll=new Quaternion()
function feet(d,a,preview){
  const rig=d.rig, root=rig.torso
  const factor=d.spec.size*a.size
  const step=d.spec.hind[1],run=smooth(.5,2.4,a.speed/(factor*step))
  const amount=d.walk*(1-d.down),plant=mix(.635,.45,run)
  const stride=amount*step*mix(.312,.439,run)
  const sx=sin(a.yaw),sz=cos(a.yaw),fallen=a.state==='fallen'
  // During a roll the trunk settles to the side of its former footprint.
  // Shift along its local lateral axis to meet that part of the slope.
  root.position.x=0
  if(fallen&&!preview){
    const side=a.id%2===0?-1:1,span=side*d.spec.view*.61
    const bank=height(a.x+span*sz,a.z-span*sx)-a.y
    root.position.x=side*clamp(bank/factor,-.29,.29)*smooth(.076,.963,a.age)
  }
  unrotate.copy(d.mesh.quaternion).invert()
  unroll.copy(root.quaternion).invert()
  for(const limb of d.limbs){
    const {front,prefix:key,y,z,side,dir,foot,linkA,linkB,linkC}=limb
    const hip=rig[key+'hip'],knee=rig[key+'knee'],ankle=rig[key+'ankle'],toes=rig[key+'toes']
    hip.position.set(limb.x,y-step,z)
    toes.rotation.z=0
    if(fallen)continue
    const p=(d.phase+(side===1?.5:0)+(front?.31:0))%1
    const gait=clamp((p-plant)/(1-plant)),lift=sin(PI*gait)
    const move=p<=plant?1-2*p/plant:-cos(PI*gait)
    // One warning scrape. The leading foot strikes the ground before
    // the head settles into the charge, decoupled from the gait cycle.
    const threat=a.state==='stalk'||a.state==='alert'
    const scrape=front&&side===(a.id%2?1:-1)&&threat?clamp(((a.age||0)-.034)/.71):0
    const paw=sin(PI*scrape)*(1-amount)*smooth(1,.17,d.down)
    const longitudinal=foot[2]+stride*move+paw*(.175+.357*cos(PI*scrape))
    const worldX=(sz*foot[0]+sx*longitudinal)*factor
    const worldZ=(sz*longitudinal-sx*foot[0])*factor
    const x=a.x+worldX,v=a.z+worldZ
    const ground=preview?0:(height(x,v)-a.y)/factor
    const u=.33*factor, slope=preview?0:(height(x-u*sx,v-u*sz)-height(x+u*sx,v+u*sz))/(2*u)
    const cross=preview?0:(height(x+u*sz,v-u*sx)-height(x-u*sz,v+u*sx))/(2*u)
    const pitch=clamp(slope,-.39,.39)-d.terrainPitch-root.rotation.x
    const bank=clamp(cross,-.31,.31)-d.terrainRoll-root.rotation.z
    const rise=amount*lift*mix(.252,.518,run)+paw*(.155+.074*cos(PI*scrape))
    contact.set(worldX/factor,ground+foot[1]+rise-.004,worldZ/factor)
    // Undo the world and parent rotations without allocating matrices.
    contact.applyQuaternion(unrotate).sub(root.position).applyQuaternion(unroll)
    const [A,upper]=linkA,[B,lower]=linkB,[C,pad]=linkC
    const anklePitch=pad+amount*(lift*.31+move*.12)-d.down*.087
    const dz=contact.z-z-C*sin(anklePitch)
    const dy=hip.position.y-contact.y-C*cos(anklePitch)
    const extent=hypot(dy,dz),angle=atan2(dz,dy)
    const reach=clamp(extent,abs(A-B)+.001,A+B-.002)
    // Let the scapula translate as well as rotate during a long stride.
    const extra=clamp(extent-reach,0,.231)
    hip.position.y-=cos(angle)*extra
    hip.position.z+=sin(angle)*extra
    hip.position.x+=clamp(contact.x-foot[0],-.156,.156)
    const q=angle+dir*Math.acos(clamp((A*A+reach*reach-B*B)/(2*A*reach),-1,1))
    const b=angle-dir*Math.acos(clamp((B*B+reach*reach-A*A)/(2*B*reach),-1,1))
    hip.rotation.x=upper-q
    knee.rotation.x=lower-b-hip.rotation.x
    ankle.rotation.x=pad-anklePitch-(lower-b)
    toes.rotation.x=anklePitch-pad+pitch+amount*lift*(.24+.19*cos(PI*gait))
    toes.rotation.z=bank*(1-lift*.68)
  }
}

export function animate(d,a,time,dt,preview){
  feet(d,a,preview)
  const r=d.rig, phase=d.phase*TAU
  const t=time+(a.id||0)*2.621, age=a.age??time
  const walk=d.walk*(1-d.down),run=walk*smooth(.97,5.067,a.speed)
  const fallen=a.state==='fallen',faint=fallen||a.state==='stasis'
  const warning=a.state==='stalk'||a.state==='alert'
  const rush=a.state==='charge', headButt=clamp(a.strike||0)
  const wounded=clamp(d.down),alive=1-wounded
  const growl=clamp(a.call||0)*alive
  const bite=sin(t*5.7+.38*sin(t*1.711))
  const chewing=.5+.5*bite, survey=.5+.5*sin(.674*t)
  const grazing=d.grazing*alive*(1-growl)
  const breath=sin(t*1.83+.47*sin(t*1.26)),pant=sin(5.43*t)
  const hoof=sin(phase),stride=cos(phase*2)
  const roll=(a.id||1)%2?-1:1
  const alarm=warning?1:0
  // The head braces against the chest before the upward and lateral toss.
  const wind=bell(headButt-.514,.197)*smooth(.12,.39,headButt)
  const slash=smooth(.72,.993,headButt)
  const shake=warning?bell(age-.326,.29):0
  d.ready=damp(d.ready??alarm,alarm,9,dt)
  d.charging=damp(d.charging??(rush?1:0),rush?1:0,8,dt)
  d.toss=damp(d.toss??slash,slash,slash>(d.toss||0)?26:7,dt)
  d.brace=damp(d.brace??wind,wind,22,dt)
  const challenge=d.ready*alive,charge=d.charging*alive,toss=d.toss*alive
  const steady=alive*(1-.82*charge)*(1-challenge*.74)
  const intake=(breath*.523+.477)*(.706+.42*challenge)+(.43+.48*pant)*run
  r.ribs.scale.set(1+.028*intake*alive,1+.013*intake*alive,1)
  const swallow=grazing*bell(sin(t*1.475),.316)
  r.gular.scale.set(1+.04*intake+.112*growl,1+.057*intake+.157*growl-.073*swallow,1)
  r.gular.rotation.x=.084*swallow
  const flick=bell(sin(t*.329+.61),.129)
  r.tail.rotation.y=.097*sin(t*1.14)-.136*hoof*walk-.144*(a.lean||0)+roll*(.13*toss-.082*challenge)
  r.tail.rotation.x=.038+.096*sin(t*.71)-.073*stride*walk-.106*charge
  r.tip.rotation.y=.136*sin(t*1.14-.8)-.089*sin(phase-.58)*walk-.15*(a.lean||0)+.193*flick*alive*sin(t*11.77)
  r.tip.rotation.x=.072*sin(t*.799-.723)-.04*run
  r.end.rotation.x=.138*sin(t*1.012-1.153)-.088*flick*alive
  r.end.rotation.y=.172*sin(t*1.141-1.651)+.39*flick*alive*sin(t*11.8-.824)+.087*run*sin(phase+2.67)
  const quiet=.77*sin(t*.911)+.23*sin(t*1.79)
  const lean=a.lean||0
  const hum=(.54+.23*survey)*quiet
  const jerk=.058*shake*sin(17.41*age)-.055*growl
  const nod=.018*breath+(.02+.032*run)*stride*walk
  r.neck.rotation.set(
    .016+nod+.397*grazing+.027*challenge+.231*charge+.178*d.brace-.224*toss+jerk+.25*wounded,
    .143*quiet*steady+.087*lean+.094*shake*sin(age*12.23)+.094*roll*(d.brace-toss),
    .022*hum+.041*walk*hoof+roll*(.137*d.brace-.123*toss))
  r.head.rotation.set(
    .037+steady*(.043*sin(1.195*t+.47)+.054*grazing+.021*bite*grazing)-.078*growl-.134*challenge+.118*charge+.041*d.brace-.199*toss+.11*wounded,
    steady*(.156*sin(.844*t+.55)+.028*bite*grazing)+.029*walk*cos(phase)+.17*shake*sin(14*age-.38)+roll*(.103*d.brace-.248*toss),
    .042*sin(t*1.04)+.025*walk*sin(phase-.671)+roll*(.162*d.brace-.252*toss)+.104*shake*sin(18.14*age))
  if(a.state==='dazed'){
    r.head.rotation.z+=.19*sin(age*3.32)
    r.head.rotation.y+=.173*cos(age*3.32)
  }
  // Probe the actual tip of the beak, including the head toss. Keep the
  // neck from pushing into an uphill bank when the tracks turn sharply.
  if(!fallen){
    contact.set(0,1.503-d.spec.head[1],4.16-d.spec.head[0])
    for(const bone of [r.head,r.neck,r.torso])contact.applyQuaternion(bone.quaternion).add(bone.position)
    contact.multiplyScalar(d.spec.size*a.size).applyQuaternion(d.mesh.quaternion).add(d.mesh.position)
    const gap=contact.y-(preview?0:height(contact.x,contact.z))
    const adjustment=clamp((.085-gap)/max(1.51,2.13*d.spec.size*a.size),0,.678)
    d.clearance=max(adjustment,damp(d.clearance||0,adjustment,9,dt))
    r.neck.rotation.x-=.754*d.clearance
    r.head.rotation.x-=.246*d.clearance
  }
  r.jaw.rotation.set(.003+.007*intake+.088*chewing*grazing+.022*run+.271*growl+.041*challenge+.059*headButt+.043*wounded,
    .019*grazing*sin(5.68*t+.98),.009*bite*grazing)
  // Paired palpebral folds roll together. A wider intake visibly expands
  // the nostril rims just before the animal breaks into a charge.
  for(const s of sides){
    const suffix=s<0?'L':'R'
    const cycle=t*.847+.164*sin(t*.79)+.017*s+.836
    const blink=bell(sin(cycle),.105)
    const close=max(faint?wounded:0,blink,headButt*.32)
    r['lid'+suffix].scale.y=max(.023,1-close*.997-.138*challenge-.23*charge)
    const nose=r['nostril'+suffix]
    nose.scale.y=.891+.191*intake+.137*charge+.271*challenge+.162*growl
    nose.scale.z=1-.049*intake+.111*challenge+.06*charge
  }
}
