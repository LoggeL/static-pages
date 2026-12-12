import {ragdoll,releaseRagdoll} from './ragdoll.js'
import {plumeShader} from './plumage.js'
import * as tri from './dino/tri.js'
import * as para from './dino/para.js'
import * as stego from './dino/stego.js'
import * as raptor from './dino/raptor.js'
import * as rex from './dino/rex.js'
import * as brachio from './dino/brachio.js'
import * as spino from './dino/spino.js'
import * as hypsi from './dino/hypsi.js'
import * as plesio from './dino/plesio.js'
import * as mosa from './dino/mosa.js'
const designs={tri,para,stego,raptor,rex,brachio,spino,hypsi,plesio,mosa}
import * as T from 'three'
import {col,hexMix,smooth,mix,clamp,TAU,rand,noise,PI,damp} from './math.js'
import {species} from './species.js'
import {makeSkull} from './skulls.js'
import {Sculpt,instance,spline} from './sculpt.js'
import {height} from './terrain.js'

const sides=[-1,1]
const nail=(x,y,z,s,q,t)=>hexMix(0x302728,0xc0ad85,smooth(0,1,t)*.72+.1*q)
function addLeg(m,spec,id,pal,pelt,side,front,torso){
  const [base,dark,belly,mark,ink]=pal
  const S=front?spec.front:spec.hind
  const [z,y,w,r,bend]=S,x=w*side, dir=front?-1:1, long=!spec.front||(!front&&id==='para')
  const k=[x*1.1,y*.61,z+y*bend*.71*dir]
  const h=[x*1.12,y*(long?.316:.254),z-y*bend*.478*dir]
  const foot=[x*1.14,r*.361,z+(long?.13:.028)*y]
  const prefix=(front?'f':'b')+(side<0?'l':'r')
  const hip=m.joint(prefix+'hip',x,y,z,torso)
  const knee=m.joint(prefix+'knee',...k,hip), ankle=m.joint(prefix+'ankle',...h,knee), toes=m.joint(prefix+'toes',...foot,ankle)
  function weights(x,y2,z,a,b,t){
    if(y2>k[1])return [hip,knee,smooth(k[1]+.67*r,k[1]-.67*r,y2)]
    if(y2>h[1]+.5*r)return [hip,knee,smooth(k[1]+.67*r,k[1]-.67*r,y2)]
    if(y2>foot[1]+r*.42)return [knee,ankle,smooth(h[1]+.5*r,h[1]-.5*r,y2)]
    return [ankle,toes,smooth(foot[1]+.42*r,foot[1]-.13*r,y2)]
  }
  const muscle=long?1.19:1
  const legs=[
    [x*.875,y+r*.958,z,r*.06,r*.06],
    [x*.906,y+r*.722,z,r*.72,r*.91*muscle],
    [x,y+r*.198,z+r*.161,r,r*1.214*muscle],
    [x*1.065,y*.875,mix(k[2],z,.75),r*1.036,r*1.274*muscle],
    [x*1.09,y*.728,mix(k[2],z,.426),r*.812,r*1.057*muscle],
    [k[0],k[1],k[2]-.147*r*dir,r*.641,r*.801],
    [x*1.128,y*.491,mix(k[2],h[2],.548),r*.571,r*.783],
    [h[0],h[1],h[2],r*(long?.405:.543),r*(long?.453:.551)],
    [x*1.13,mix(foot[1],h[1],.52),mix(foot[2],h[2],.51),r*(long?.342:.514),r*(long?.35:.59)],
    [foot[0],foot[1],foot[2],r*(long?.463:.658),r*.63],
    [foot[0],r*.094,foot[2]+r*.13,r*.442,r*.54],
    [foot[0],.017,foot[2],.01,.01]
  ]
  m.loft(legs,(x,y2,z,a,b,t)=>{
    const wave=smooth(.3,.78,Math.sin(y2*7/y*PI+a*2+b))
    return pelt(x,y2,z,a,Math.abs(a)*.177+.36).lerp(base,.52).lerp(dark,t*.48+.386*wave)
      .lerp(belly,.27*clamp(-a*side)).multiplyScalar(.65+.37*clamp(y2/(.8*y))+.092*Math.cos(12*y2/r))
  },weights,18,3,'down')
  const [fx,fy,fz]=foot
  m.oval(fx,fy,fz+.262*r,r*.718,r*.355,r*(long?.96:.887),dark,toes,16,8,-.012)
  for(let i=-1;i<=1;i++){
    const L=long?(i===0?1.85:1.55):1.036, l=r*(L+.174),tx=fx+i*r*(long?.563:.467)
    m.loft([[fx+i*r*.32,r*.366,fz+r*.16,r*.328,r*.251],
      [tx-i*r*.096,r*.251,fz+l*.64,r*.248,r*.24],[tx,r*.184,fz+l*.93,r*.183,r*.16],
      [tx,r*.182,fz+l,r*.056,r*.055]],(x,y,z,s,q,t)=>hexMix(dark,base,.1+.26*q+.21*Math.sin(t*21)),toes,9,2,'z')
    m.thorn([tx,r*.225,fz+.858*l],[tx+i*.127*r,.033,fz+l+(long?.45:.185)*r],r*(long?.153:.172),nail,toes,[0,r*.075,r*.04],9)
  }
  if(id==='raptor'){
    const cx=fx-side*r*.569
    m.loft([[cx,r*.364,fz+r*.94,.058,.06],[cx,r*.827,fz+r*1.19,.079,.084],[cx,r*1.128,fz+r*1.67,.05,.056],[cx,r*.574,fz+r*2.016,.002,.003]],nail,toes,9,3)
  }
  // Store the dimensions of each limb so the IK pass can plant the toes.
  const link=(u,v)=>[Math.hypot(u[1]-v[1],u[2]-v[2]),Math.atan2(v[2]-u[2],u[1]-v[1])]
  return {prefix,side,front,z,y,dir,r,k,h,foot,linkA:link([x,y,z],k),linkB:link(k,h),linkC:link(h,foot),long}
}
function forearms(m,id,spec,pal,pelt,torso){
  const [base,dark,belly,mark,ink]=pal
  const rex=id==='rex',spi=id==='spino',length=rex?.725:spi?1.066:.694
  const X=rex?.728:spi?.642:.397,Y=rex?2.708:spi?2.374:1.772,Z=rex?1.5:spi?1.68:.831
  for(const a of sides){
    const ha=m.joint(a<0?'armL':'armR',X*a,Y,Z,torso),s=length
    const pt=(x,y,z,r,h=r)=>[(X+x*s)*a,Y+y*s,Z+z*s,r*s,h*s]
    m.loft([pt(-.13,.37,0,.131),pt(0,.08,0,.274,.32),pt(.14,-.34,-.13,.212),pt(.24,-.67,-.18,.153),
      pt(.275,-.853,.189,.126,.136),pt(.216,-.814,.664,.087),pt(.239,-.986,.796,.145,.096),pt(.281,-1.16,.821,.033)],pelt,ha,12,3)
    const n=rex?2:3
    for(let i=0;i<n;i++){
      const dx=.153+i*.102
      m.loft([pt(dx,-.968,.738,.058),pt(dx,-1.1,.851,.061),pt(dx,-1.312,.828-.04*i,.052)],dark,ha,8)
      m.thorn(pt(dx,-1.246,.834-.04*i,0).slice(0,3),pt(dx,-1.547,.665-.027*i,0).slice(0,3),.059*s,nail,ha,[0,0,.066],8)
    }
    if(id==='raptor')for(let j=0;j<7;j++){
      const t=j/6
      m.thorn(pt(.261,-.71,-.19+.661*t,0).slice(0,3),pt(.439,-1.426+.18*t,-.698+.857*t,0).slice(0,3),.113*s,j%2?dark:mark,ha)
    }
  }
}

function ornament(m,id,spec,pal,skin,bodyWeights){
  const [base,dark,belly,mark,ink]=pal
  const rings=spec.body
  function top(z){
    let u=0,v=rings.length-1
    for(let i=0;i<11;i++){
      const mid=(u+v)*.5
      if(spline(rings,mid)[0]<z)u=mid
      else v=mid
    }
    const [,y,w,h]=spline(rings,(u+v)*.5)
    return {y:y+h,w,h}
  }
  if(id==='stego') {
    for(let j=0;j<20;j++){
      const z=2.368-j*.309,a=j%2?1:-1,k=(z+.72)/2.69
      const {y,w}=top(z)
      const h=.231+1.018*Math.exp(-2.87*k*k),x=w*.17*a
      const paint=(x,y,z,s,q,t)=>hexMix(dark,mark,smooth(0,.606,t)).lerp(belly,clamp((t-.674)*2.71))
        .multiplyScalar(.761+.21*Math.cos(9*q+2*t)+.079*Math.sin(13*t))
      m.loft([[x,y-.21,z,.078,.199],[x*1.236,y+.092,z,.071,.232*h+.096],
        [x*1.628,y+h*.599,z-.074,.058,.31*h+.102],[x*1.87,y+h*.91,z-.107,.034,.127*h],
        [x*1.935,y+h,z-.138,.01,.01]],paint,bodyWeights,14,2,'up')
    }
    for(const a of sides)for(let i=0;i<2;i++){
      const z=-4.47-.597*i
      m.thorn([a*.125,1.676,z],[a*(1.145-.23*i),2.223,z-.565],.135,(x,y,z,s,q,t)=>hexMix(dark,0xf5d796,t*1.74),bodyWeights)
    }
  }
  if(id==='spino'){
    const path=[]
    for(let i=0;i<=42;i++){
      const t=i/42,z=-3.9+6.05*t,{y}=top(z)
      const h=(.219+1.039*Math.sin(PI*t)**.66+.619*smooth(.0,.5,t))*(1-smooth(.83,1,t))+.083*Math.cos(21*PI*t)
      path.push([0,y+h*.445-.214,z,.123,h*.552+.169])
    }
    m.loft(path,(x,y,z,s,q,t)=>hexMix(base,mark,smooth(-.41,.84,q)).lerp(ink,smooth(.74,.97,q)*.86)
      .multiplyScalar(.713+.271*Math.sin(42*PI*t+q*.5)),bodyWeights,30,2,'z')
  }
  const total=id==='brachio'?39:id==='spino'?26:25
  const start=rings[0][0]*.806, end=spec.neck+(spec.head[0]-spec.neck)*.728
  for(let i=0;i<total;i++){
    const z=mix(start,end,i/total),{y,w,h}=top(z)
    const r=(.044+.065*w)*(.906+Math.sin(i*12)*.149)
    if(id!=='stego'&&(id!=='spino'||z< -3.76)){
      const feather=id==='raptor'?2.16:id==='para'?.98:.454
      m.thorn([0,y-.066,z],[0,y+r*feather,z-r*feather*.679],r*(id==='tri'?.79:1),
        (x,y,z,s,q,t)=>hexMix(dark,(id==='raptor'||id==='para')?mark:base,t*.91),bodyWeights,[0,.019,0],7)
    }
    for(const a of sides){
      const lat=.78+.126*Math.sin(i*.68), u=w*lat*.984, v=h*Math.sqrt(1-lat*lat)*.984
      m.oval(u*a,y-h+v,z,r*.498,r*.498,r*(id==='tri'?1.26:.96),i%4?dark:hexMix(base,mark,.67),bodyWeights,7,5)
    }
  }
}
function model(id,rare){
  const spec=structuredClone(species[id]), m=new Sculpt(rand(835))
  const design=designs[id]
  design.configure?.(spec,rare)
  const rings=spec.body
  const pal=(rare?[0xd8cdad,0x897060,0xffefd1,0xeba747,0x56434a]:spec.palette).map(col)
  const [base,dark,belly,mark,ink]=pal
  const torso=m.joint('torso',0,spec.hind[1],0)
  const create=(name,z,parent)=>{
    const i=Math.max(0,rings.findLastIndex(p=>p[0]<z))
    const y=mix(rings[i][1],rings[i+1][1],(z-rings[i][0])/(rings[i+1][0]-rings[i][0]))
    return m.joint(name,0,y,z,parent)
  }
  const neck=create('neck',spec.neck,torso)
  const [zh,yh]=spec.head,head=m.joint('head',0,yh,zh,neck),jaw=m.joint('jaw',0,spec.jaw[1],spec.jaw[0],head)
  const z1=spec.tail,z2=mix(z1,rings[0][0],.31),z3=mix(z1,rings[0][0],.64)
  const tail=create('tail',z1,torso),tip=create('tip',z2,tail),end=create('end',z3,tip)
  const bodyWeights=(x,y,z)=>{
    if(z<.5*(z2+z3))return [tip,end,smooth(.5*(z2+z3),z3-(z2-z3)*.51,z)]
    if(z<.5*(z1+z2))return [tail,tip,smooth(.5*(z1+z2),.5*(z2+z3),z)]
    if(z<0)return [torso,tail,smooth(.6*z1,.5*(z1+z2),z)]
    if(z<.5*(spec.neck+zh))return [torso,neck,smooth(spec.neck*.59,.5*(spec.neck+zh),z)]
    return [neck,head,smooth(.5*(spec.neck+zh),zh+.243,z)]
  }
  const skin=(x,y,z,s,q)=>{
    const n=noise(z*3.1+y*.35,Math.abs(x)*2.7+y*2.23)
    const strip=Math.sin(z*(id==='rex'?4.41:6.63)+.883*Math.sin(y*4.112)+.98*y+Math.abs(x)*1.903+.61*n)
    const c=base.clone().lerp(dark,smooth(.48,.81,strip+.71*q+.19*n)*smooth(-.2,.73,q+.2*strip))
    c.lerp(dark,smooth(.8,1,q)*.63)
    c.lerp(mark,smooth(.842,.977,-strip)*smooth(.54,.74,q))
    c.lerp(mark,.75*smooth(.3,.05,Math.abs(q-.04+.058*Math.sin(z*1.83)))*smooth(-.3,.73,n))
    c.lerp(belly,smooth(-.054,-.67,q+.13*n))
    c.multiplyScalar(.909+.115*n+.044*noise(z*11,y*14)+.058*Math.sin(z*26)*smooth(.36,.9,q))
    return c
  }
  const limbs=[],extra={}
  function body(paint=skin,warp){m.loft(rings.map(([z,y,w,h])=>[0,y,z,w,h]),paint,bodyWeights,42,6,'curve',
    warp||((v,s,q,t)=>{
      if(q>0)v.y+=.018*Math.sin(v.z*8.342)*q
      v.x*=1+.009*Math.sin(v.z*18.621-v.y*3.7)
    }))}
  function legs(paint=skin){for(const a of sides){
    limbs.push(addLeg(m,spec,id,pal,paint,a,false,torso))
    if(spec.front)limbs.push(addLeg(m,spec,id,pal,paint,a,true,torso))
  }}
  function arms(paint=skin){if(!spec.front)forearms(m,id,spec,pal,paint,torso)}
  function dorsal(){ornament(m,id,spec,pal,skin,bodyWeights)}
  function skull(paint=skin){makeSkull(m,id,spec,head,jaw,pal,paint)}
  design.sculpt({m,id,S:spec,pal,skin,bodyWeights,torso,neck,head,jaw,tail,tip,end,rare,body,legs,arms,dorsal,skull,extra,limbs})
  const meshData=m.finish(),count=meshData.geo.attributes.position.count
  const scales=new Float32Array(count*2)
  for(let i=0;i<count;i++){
    scales[2*i]=extra.skinStrength?.[i]??1
    scales[2*i+1]=extra.skinFrequency?.[i]??1
  }
  meshData.geo.setAttribute('dermis',new T.BufferAttribute(scales,2))
  return {...meshData,limbs,spec,extra}
}

const sculpts=new Map()
function loadSculpt(kind,rare){
  const key=kind+'_'+rare
  if(!sculpts.has(key)){
    const result=model(kind,rare)
    if(typeof __OCCLUSION__!=='undefined'){
      const raw=atob(__OCCLUSION__[kind]||''),c=result.geo.attributes.color.array
      if(raw.length*3===c.length)for(let k=0;k<c.length;k+=3){
        const f=raw.charCodeAt(k/3)/255
        c[k]*=f;c[k+1]*=f;c[k+2]*=f
      }
    }
    sculpts.set(key,result)
  }
  return sculpts.get(key)
}
function scales(){
  const side=512, count=26, tex=new Uint8Array(side*side*4), rng=rand(123)
  const centers=Array.from({length:count*count},()=>[rng()*.74+.12,rng()*.74+.12,rng()])
  for(let i=0;i<side*side;i++){
    const x=(i%side)*count/side, y=Math.floor(i/side)*count/side
    let m=20,n=20,v=0
    for(let a=(x|0)-1;a<=(x|0)+1;a++)for(let b=(y|0)-1;b<=(y|0)+1;b++){
      const c=centers[(a+count)%count+((b+count)%count)*count]
      const d=(x-a-c[0])**2+(y-b-c[1])**2
      if(d<m){n=m;m=d;v=c[2]}else if(d<n)n=d
    }
    const edge=smooth(.008,.127,n-m)
    const f=clamp(.113+.466*edge+.24*(.723-m)+.138*v+.096*rng())
    tex[4*i]=Math.floor(f*255);tex[4*i+1]=Math.floor(v*255);tex[4*i+2]=Math.floor(rng()*255);tex[4*i+3]=255
  }
  const map=new T.DataTexture(tex,side,side)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true
  map.needsUpdate=true
  return map
}
export function dinosaurMaterial(env,stasis=false){
  const mat=new T.MeshStandardMaterial({vertexColors:true,roughness:.854})
  const custom=shader=>{
    shader.uniforms.scalesTex={value:env.scalesTex??=scales()}
    shader.uniforms.gameTime=env.time
    shader.vertexShader='attribute vec2 dermis; varying vec2 vDermis; varying vec3 vBind; varying vec3 vAn;\n'+shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBind=position; vAn=normal; vDermis=dermis;')
    shader.fragmentShader=plumeShader+'\nvarying vec2 vDermis; varying vec3 vBind; varying vec3 vAn; uniform sampler2D scalesTex; uniform float gameTime;\n'+shader.fragmentShader
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float skinRatio=max(0.,vDermis.x);
      vec3 wt=pow(abs(vAn),vec3(3.0));
      wt/=max(0.001,wt.x+wt.y+wt.z);
      vec3 sb=vBind*vDermis.y*vec3(.817,1.19,.961);
      sb+=.0062*sin(31.*sb.yzx + 2.43*sin(17.2*sb.zxy))+.023*sin(3.*sb.zxy);
      vec3 s=texture2D(scalesTex,sb.zy).rgb*wt.x+texture2D(scalesTex,sb.xz).rgb*wt.y+texture2D(scalesTex,sb.xy).rgb*wt.z;
      float blotch=texture2D(scalesTex,sb.zy*0.211).g;
      vec3 broad=texture2D(scalesTex,sb.zy*.355).rgb*wt.x+texture2D(scalesTex,sb.xz*.355).rgb*wt.y+texture2D(scalesTex,sb.xy*.355).rgb*wt.z;
      float hide=.62*s.r+.33*broad.r+.05*s.b;
      float lines=sin(vBind.y*61.+16.*sin(vBind.z*4.3+.81)+7.*vBind.x);
      float pigmentation=.169*(blotch-.4)+.158*(broad.g-.46)+lines*.038;
      pigmentation*=skinRatio;
      diffuseColor.rgb*=vec3(1.+pigmentation*.93,1.+pigmentation*.84,1.+pigmentation*.753);
      diffuseColor.rgb*=mix(1.,0.055+1.31*hide+.16*s.b,skinRatio);
      diffuseColor.rgb*=0.554+.446*smoothstep(0.0,1.38,vBind.y);
      `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(.25,0.924-0.389*hide,skinRatio);')
      .replace('#include <normal_fragment_maps>',`
        #include <normal_fragment_maps>
        vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition);
        vec3 rx=cross(sy,normal), ry=cross(normal,sx);
        float det=dot(sx,rx);
        float relief=(.0062*hide+.0011*lines+.00136*broad.r)*skinRatio/max(.35,vDermis.y);
        plumage(vDermis, diffuseColor.rgb, roughnessFactor, relief);
        vec3 surfaceGradient=sign(det)*(dFdx(relief)*rx+dFdy(relief)*ry);
        normal=normalize(max(abs(det),.000000001)*normal-surfaceGradient);
      `)
      .replace('#include <opaque_fragment>',`
        float edge=pow(1.0-max(0.,dot(normal,normalize(vViewPosition))),3.5);
        outgoingLight+=vec3(.106,.092,.057)*edge*mix(.28,1.,smoothstep(.1,2.1,sb.y));
        ${stasis?`float scan=smoothstep(.87,.99,sin(vBind.y*15.-gameTime*5.));
          outgoingLight=mix(outgoingLight,outgoingLight*vec3(.24,1.1,1.15)+vec3(0.,.11,.16),.52)+vec3(.04,.77,.71)*(.87*edge+.29*scan);`:''}
        #include <opaque_fragment>
      `)
  }
  env.decorate(mat,'skin'+Number(stasis),custom)
  return mat
}

export function createDinosaur(kind,rare,material){
  const sculpt=loadSculpt(kind,!!rare)
  const parts=instance(sculpt,kind==='rex'?rex.material(material):material),{mesh}=parts
  return {...parts,spec:sculpt.spec,extra:sculpt.extra,limbs:sculpt.limbs,kind,phase:0,walk:0,grazing:0,down:0,lean:0,headYaw:0,terrainPitch:0,terrainRoll:0}
}

// Solve the hip/knee plane against the foot target. Down is the neutral leg
// direction, positive travel is local +Z, all angles are in skeleton space.
function plant(limb,rig,phase,weight,run,bob,deltaY,down){
  const {prefix:key,side,front,y,z,dir,foot,linkA,linkB,linkC,long}=limb
  const p=(phase+(side===1?.5:0)+(front?.31:0))%1
  const plantFraction=mix(.635,.45,run)
  const stride=weight*y*mix(.312,long?.582:.439,run)
  const move=p<=plantFraction?1-2*p/plantFraction:-Math.cos(PI*(p-plantFraction)/(1-plantFraction))
  const lift=p<=plantFraction?0:Math.sin(PI*(p-plantFraction)/(1-plantFraction))
  const [A,a]=linkA,[B,b]=linkB,[C,c]=linkC
  const ankle=c+weight*(lift*(long?.52:.16)+move*.13)-down*.21
  const tz=foot[2]+move*stride-C*Math.sin(ankle)-z
  const ty=y+bob-(foot[1]+deltaY*clamp(1-down)+lift*y*weight*(.121+.144*run)+C*Math.cos(ankle))
  const D=clamp(Math.hypot(ty,tz),Math.abs(A-B)+.001,A+B-.001)
  const theta=Math.atan2(tz,ty)
  const q=theta+dir*Math.acos(clamp((A*A+D*D-B*B)/(2*A*D),-1,1))
  const u=theta-dir*Math.acos(clamp((B*B+D*D-A*A)/(2*B*D),-1,1))
  rig[key+'hip'].rotation.z=0
  rig[key+'hip'].rotation.x=a-q
  rig[key+'knee'].rotation.x=b-u-(a-q)
  rig[key+'ankle'].rotation.x=c-ankle-(b-u)
  rig[key+'toes'].rotation.x=ankle-c+lift*weight*.56
}
export function pose(d,a,time,dt,preview=false){
  if(d.spec.aquatic)return swimPose(d,a,time,dt,preview)
  if(a.state==='fallen')return ragdoll(d,a,time,dt,preview,poseSkeleton)
  releaseRagdoll(d)
  poseSkeleton(d,a,time,dt,preview)
}
// Swimmers pivot about their centre of buoyancy. Rolling a whole rig about
// the model origin would throw the animal sideways and down through the lake.
function swimPose(d,a,time,dt,preview){
  const {mesh,spec:S,rig:r}=d,sz=S.size*a.size
  const fallen=a.state==='fallen',tired=fallen||a.state==='dazed'||a.state==='stasis'
  const seed=time*.97+a.id*2.813,rate=clamp(a.speed/(S.speed*a.size))
  d.walk=damp(d.walk,smooth(.01,.46,rate),7,dt)
  d.down=fallen?smooth(.012,1.05,a.age):damp(d.down,tired?1:0,4.4,dt)
  d.grazing=damp(d.grazing,a.state==='graze'?1:0,2,dt)
  d.phase=(d.phase+dt*(.24+rate*1.12)*(1-.94*d.down))%1
  const dir=a.fall?Math.sign(a.fall.dx*Math.cos(a.yaw)-a.fall.dz*Math.sin(a.yaw))||1:1
  const roll=fallen?-dir*smooth(0,1.37,a.age)*(1.36+.29*Math.sin(a.age*4.74)*Math.exp(-a.age*.76)):0
  const wave=preview?0:.029*Math.sin(seed*1.91)+.018*Math.cos(seed*2.63)
  const H=S.hind[1]*sz,off=H*Math.sin(roll)
  mesh.position.set(a.x+Math.cos(a.yaw)*off,a.y+wave+H*(1-Math.cos(roll))+(fallen?.047*d.down:0),a.z-Math.sin(a.yaw)*off)
  mesh.rotation.set(wave*.34,a.yaw,roll+wave*.69,'YXZ')
  mesh.scale.setScalar(sz)
  r.torso.position.set(0,S.hind[1],0)
  for(const name of ['torso','neck','head','jaw','tail','tip','end'])r[name].rotation.set(0,0,0)
  designs[d.kind].animate(d,a,time,dt,preview)
}
function poseSkeleton(d,a,time,dt,preview=false){
  const {mesh,rig:r,limbs,kind}=d,S=d.spec,factor=S.size*a.size
  const fallen=a.state==='fallen'
  if(fallen) time-=Math.max(0,a.age-.74)
  const step=S.hind[1],speed=a.speed/factor
  const rate=clamp(speed/step,0,4)
  const bio=time*(1.9/Math.sqrt(S.view))+a.id*2.813
  const run=smooth(.5,2.4,rate),strike=a.strike||0,dead=fallen||a.state==='stasis'||a.state==='dazed'
  const feeding=a.state==='graze'&&S.temper!==1, eat=.5+.5*Math.sin(bio*.84)
  const flex=kind==='brachio'?.186:kind==='tri'?.451:kind==='stego'?.197:.459
  d.walk=damp(d.walk,smooth(.012,.264,rate),9,dt)
  d.down=damp(d.down,dead?1:0,5,dt)
  d.grazing=damp(d.grazing,feeding?smooth(.14,.83,eat):0,1.98,dt)
  d.phase=(d.phase+dt*rate/(mix(.624,limbs[0].long?1.164:.878,run)/mix(.635,.45,run)))%1
  const w=d.walk*(1-d.down),theta=d.phase*TAU,g=d.grazing
  const bob=step*(w*(.024+.022*run)*-Math.cos(theta*2)+Math.sin(2*bio)*.0076-d.down*(S.front?.116:.22))
  const sx=Math.sin(a.yaw),sz=Math.cos(a.yaw),Y=a.y
  let pitch=0,roll=0
  if(!preview){
    const L=S.view*.6
    pitch=clamp((height(a.x-sx*L,a.z-sz*L)-height(a.x+sx*L,a.z+sz*L))/(2*L),-.38,.38)
    roll=clamp((height(a.x+sz*L*.6,a.z-sx*L*.6)-height(a.x-sz*L*.6,a.z+sx*L*.6))/(1.2*L),-.285,.285)
  }
  d.terrainPitch=damp(d.terrainPitch,pitch,8,dt);d.terrainRoll=damp(d.terrainRoll,roll,8,dt)
  mesh.position.set(a.x,Y,a.z)
  mesh.scale.setScalar(factor)
  mesh.rotation.set(d.terrainPitch,a.yaw,d.terrainRoll,'YXZ')
  r.torso.position.y=step+bob
  r.torso.rotation.set(.017*w*Math.cos(2*theta),.031*w*Math.cos(theta),.035*w*Math.sin(theta)+.073*w*a.lean)
  const attack=a.state==='charge'?1:0, call=a.call||0
  r.neck.rotation.set(.046*Math.sin(bio*.77)+g*flex+.36*d.down-.09*call+.024*w*Math.sin(2*theta)+.2*attack-.37*strike,Math.sin(.69*bio)*.148+.165*a.lean,Math.cos(bio)*.049)
  r.head.rotation.set(.054*Math.sin(1.58*bio)+.117*g+.142*d.down-.15*call+strike*.24,.166*Math.sin(bio*.897)+.05*w*Math.sin(theta),.065*Math.cos(bio*.906))
  r.jaw.rotation.x=.021+.046*(.5+.5*Math.sin(bio*6.82))*(1+g)+call*(S.front?.26:.51)+attack*.21+strike*.29+d.down*.063
  const tail=.126*Math.sin(bio*1.243)+.096*w*Math.cos(theta)-.186*a.lean
  r.tail.rotation.set(.063*Math.sin(bio*.97)-.026*w,tail+(kind==='stego'?strike*.6:0),0)
  r.tip.rotation.set(.074*Math.sin(bio*.97-.876),.168*Math.sin(bio*1.243-.766)+tail*.35,0)
  r.end.rotation.set(.112*Math.sin(bio*.97-1.42),.273*Math.sin(bio*1.24-1.536)+tail*.26,0)
  if(r.armL){r.armL.rotation.x=.121*Math.sin(bio*2)+.32*w*Math.sin(theta)-.23*strike;r.armR.rotation.x=-.14*Math.sin(bio*2)-.32*w*Math.sin(theta)-.23*strike}
  for(const limb of limbs){
    const [x,y,z]=limb.foot
    const dy=preview?0:(height(a.x+(x*sz+z*sx)*factor,a.z+(z*sz-x*sx)*factor)-Y)/factor + d.terrainPitch*z-d.terrainRoll*x
    plant(limb,r,d.phase,w,run,bob,clamp(dy,-.18,.18),d.down)
  }
  designs[kind].animate?.(d,a,time,dt,preview)
  if(fallen){
    // Buckle, then roll the body around its long axis, keeping the ribs
    // above the local ground plane. The feet fold under the hip joints.
    const z=smooth(.076,.963,a.age)
    const turn=(a.id%2===0?-1:1)*z*(1.59+.109*Math.sin(Math.PI*z))
    const offset=Math.sin(turn)*S.view*.61
    mesh.rotation.z+=turn
    mesh.position.x+=sz*offset;mesh.position.z-=sx*offset
    mesh.position.y+=factor*Math.sin(turn)**2*S.radius*.84
    for(const limb of limbs){
      r[limb.prefix+'hip'].rotation.x-=z*limb.dir*.38
      r[limb.prefix+'knee'].rotation.x+=z*limb.dir*.721
      r[limb.prefix+'ankle'].rotation.x-=z*limb.dir*.322
      r[limb.prefix+'hip'].rotation.z=-turn*.068
    }
    r.jaw.rotation.x+=.1*z
    r.neck.rotation.y+=turn*.073
    r.torso.rotation.x+=.06*z
  }
}

export function dinosaurScene(scene,env){
  const normal=dinosaurMaterial(env), tagged=dinosaurMaterial(env,true)
  const all=new Map()
  const raycaster=new T.Raycaster(), frustum=new T.Frustum(),vp=new T.Matrix4(), bounds=new T.Sphere()
  const update=(dt,animals,time,menu=false)=>{
    const cam=env.camera
    cam.updateMatrixWorld()
    vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
    frustum.setFromProjectionMatrix(vp)
    for(const a of animals){
      const dx=a.x-cam.position.x,dz=a.z-cam.position.z,r2=dx*dx+dz*dz,S=species[a.kind]
      let d=all.get(a.id)
      if(a.visible===false||a.state==='hidden'){if(d)d.mesh.visible=false;continue}
      if(d&&(d.kind!==a.kind||d.rare!==!!a.rare)){scene.remove(d.mesh);d.mesh.skeleton.dispose();all.delete(a.id);d=null}
      bounds.center.set(a.x,a.y+S.view*a.size,a.z)
      bounds.radius=(S.aquatic?S.view*5.7:S.view*(a.kind==='brachio'?3.39:3.1))*a.size
      if(r2>Math.min(495,229+S.view*59)**2||r2>225&&!frustum.intersectsSphere(bounds)){
        if(d)d.mesh.visible=false
        continue
      }
      if(!d){
        d=createDinosaur(a.kind,a.rare,normal)
        d.rare=!!a.rare
        all.set(a.id,d);scene.add(d.mesh)
      }
      d.a=a;d.mesh.visible=true;d.mesh.material=a.state==='stasis'?tagged:a.kind==='rex'?rex.material(normal):normal
      d.mesh.castShadow=r2<60*60
      pose(d,a,time,dt)
    }
  }
  function trace(origin,dir,limit=220){
    // Keep both faces of the intersected skin, including the far side of
    // swimmers, but only accept a first contact in front of water or terrain.
    raycaster.set(origin,dir);raycaster.far=limit+25
    let nearest=null
    for(const d of all.values()){
      if(!d.mesh.visible)continue
      const a=d.a,S=species[a.kind],r=S.view*a.size
      bounds.center.set(a.x,a.y+r,a.z);bounds.radius=r*(S.aquatic?5.7:3.39)
      if(!raycaster.ray.intersectsSphere(bounds))continue
      d.mesh.updateMatrixWorld(true)
      const {material}=d.mesh,side=material.side
      let hits
      try{
        material.side=T.DoubleSide
        hits=raycaster.intersectObject(d.mesh,false)
      }finally{material.side=side}
      if(hits.length&&hits[0].distance<=limit&&(!nearest||hits[0].distance<nearest.distance)){
        nearest={animal:a,point:hits[0].point,distance:hits[0].distance,contact:hits[0],hits,model:d}
      }
    }
    return nearest
  }
  return {update,trace,all,normal,tagged}
}
