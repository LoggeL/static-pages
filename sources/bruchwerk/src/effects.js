import {V,X,Y,Z,C,clamp,mix,randomV,rng} from './math.js'
import {materials} from './sites.js'
import {program,bind,imageTex} from './render.js'
import {prefix} from './shaders.js'

// Parameters are submitted once, trajectories evaluated by the GPU. The same
// buffers can be sampled at an earlier simulation time in the replay editor.
const attr=`
layout(location=0) in vec4 start;
layout(location=1) in vec4 motion;
layout(location=2) in vec4 appearance;
layout(location=3) in vec4 param;
uniform mat4 vp;
uniform float time;
uniform vec3 right, up;
uniform vec3 eye;
out vec3 tint;
out vec2 uv;
out vec3 params;
vec2 quad(int i){
  return vec2((i==1||i==2||i==4)?1.:-1.,(i==2||i==4||i==5)?1.:-1.);
}
vec3 path(float t,float drag,float grav){
  float t1=(1.-exp(-drag*t))/drag;
  return start.xyz+motion.xyz*t1-vec3(0.,grav*t*t,0.);
}
vec3 ballistic(float t){
  float fall=4.905;
  float initial=max(.02,start.y);
  float touch=(motion.y+sqrt(motion.y*motion.y+4.*fall*initial))/(2.*fall);
  float air=min(t,touch),after=max(0.,t-touch);
  vec3 p=start.xyz+motion.xyz*air;
  p.y-=fall*air*air;
  if(after>0.){
    float vy=(2.*fall*touch-motion.y)*.32;
    float t2=min(after,vy/fall);
    float t3=max(0.,after-t2);
    p.xz+=motion.xz*(.51*t2+.11*(1.-exp(-3.*t3)));
    p.y=max(.023,vy*t2-fall*t2*t2+(vy*.27-fall*t3)*t3);
  }
  return p;
}
`
const chipVS=prefix+attr+`
uniform vec3 sun;
vec3 tetra(int i){
  if(i==0||i==4||i==6)return vec3(-.84,-.23,-.52);
  if(i==2||i==3||i==11)return vec3(.91,.03,-.52);
  if(i==1||i==8||i==9)return vec3(-.38,.04,.89);
  return vec3(.09,.91,.08);
}
void main(){
  float t=time-start.w;
  if(t<0.||t>motion.w){gl_Position=vec4(2.,2.,2.,1.);return;}
  int k=int(param.y);
  float seed=param.x;
  vec3 p=ballistic(t);
  float decay=1.-smoothstep(.72,1.,t/motion.w);
  vec3 scale=vec3(.62+seed*1.17,k==1?.047:k==2?.21:.73,k==2?.24:.84);
  float angle=seed*74.1+min(t,1.4+seed)*(.45+seed)*15.;
  vec3 axis=normalize(vec3(cos(seed*24.),sin(seed*22.),sin(seed*52.)));
  vec3 f=tetra(gl_VertexID)*scale;
  vec3 spun=cos(angle)*f+sin(angle)*cross(axis,f)+(1.-cos(angle))*axis*dot(axis,f);
  vec3 pos=p+spun*appearance.w*decay;
  tint=appearance.rgb;
  uv=vec2(0.);
  params=vec3(float(k),seed,t);
  gl_Position=vp*vec4(pos,1.);
  local=pos;
}`
const chipFS=prefix+`
in vec3 tint;in vec3 params;in vec3 local;
uniform vec3 sun,eye;
out vec4 outColor;
void main(){
  vec3 n=normalize(cross(dFdx(local),dFdy(local)));
  float diffuse=max(0.,dot(n,sun));
  vec3 c=tint*(.55+diffuse*.66);
  if(params.x>.5){
    vec3 v=normalize(eye-local);
    float glitter=pow(max(0.,dot(sun,reflect(-v,n))),18.);
    float fres=pow(1.-abs(dot(v,n)),2.);
    c=c*(.6+.62*fres)+(.12+glitter)*vec3(.78,.92,1.1);
  }
  outColor=vec4(c,1.);
}`
const airVS=prefix+attr+`
void main(){
  float t=time-start.w;
  if(t<0.||t>motion.w){gl_Position=vec4(2.,2.,2.,1.);return;}
  float age=t/motion.w,seed=param.x;
  int k=int(param.y);
  uv=quad(gl_VertexID);
  float fade=(1.-smoothstep(.19,1.,age));
  float angle=seed*6.283+(seed-.5)*t*.92;
  vec2 q=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*uv;
  vec3 pos;
  if(k==0){
    vec3 p=path(t,1.85,.29);
    p.y=max(.16,p.y)+age*.57;
    p.x+=age*age*(seed+.28);
    float size=appearance.w*(.14+sqrt(age)*1.44);
    pos=p+size*(right*q.x+up*q.y*param.w);
    fade*=smoothstep(0.,.065,age);
  }else if(k==1||k==4){
    vec3 a,b;
    if(k==1){
      a=ballistic(t);b=ballistic(max(0.,t-.032));
    }else{
      a=start.xyz;b=motion.xyz;
      fade=1.-age;
    }
    vec3 axis=normalize(cross(b-a,eye-a)+.0001);
    pos=mix(a,b,uv.y*.5+.5)+axis*uv.x*appearance.w*(1.-age*.79);
  }else if(k==2){
    vec3 p=start.xyz;
    float size=appearance.w*(1.-pow(1.-age,2.4));
    pos=p+size*(right*uv.x+up*uv.y);
    fade*=1.-age;
  }else if(k==5){
    float a=seed*6.283+age*7.;
    vec3 p=mix(start.xyz,motion.xyz,smoothstep(.04,1.,age));
    p+=vec3(cos(a),0.,sin(a))*(1.-age)*1.88;
    pos=p+appearance.w*(right*uv.x+up*uv.y);
    fade*=smoothstep(.0,.27,age);
  }else{
    pos=start.xyz+appearance.w*(right*uv.x+up*uv.y)*(.74+age*.93);
    fade=1.-age;
  }
  tint=appearance.rgb;
  params=vec3(float(k),seed,fade*param.z);
  gl_Position=vp*vec4(pos,1.);
}`
const airFS=prefix+`
in vec3 tint;in vec2 uv;in vec3 params;
uniform vec2 inv,nearFar;
uniform sampler2D noiseMap;
uniform sampler2D sceneDepth;
out vec4 outColor;
float lin(float z){return nearFar.x*nearFar.y/(nearFar.y+z*(nearFar.x-nearFar.y));}
void main(){
  float depth=lin(texture(sceneDepth,gl_FragCoord.xy*inv).r);
  float front=depth-lin(gl_FragCoord.z);
  int k=int(params.x);
  float alpha=params.z*clamp(front*(k==0?1.18:8.)+.16,.0,1.);
  vec3 c=tint;
  float r=length(uv);
  if(k==0){
    vec3 f=texture(noiseMap,uv*.5+.5).rgb;
    float body=smoothstep(.23,.72,f.r+.196-r*r*.34);
    alpha*=body*(1.-smoothstep(.5,.998,r));
    c*=.77+f.g*.2+f.r*.23+.09*uv.y;
  }else if(k==1||k==4){
    alpha*=pow(max(0.,1.-abs(uv.x)),.6)*(1.-uv.y*uv.y);
  }else if(k==2){
    alpha*=exp(-abs(r-.89)*34.)+.113*(1.-smoothstep(.72,1.,r));
  }else{
    alpha*=pow(max(0.,1.-r),k==5?1.6:3.);
  }
  outColor=vec4(c,alpha);
}`

function cloud(){
  const n=256,c=document.createElement('canvas')
  c.width=c.height=n
  const g=c.getContext('2d'),im=g.createImageData(n,n),r=rng(2664)
  const values=Float32Array.from({length:65536},r),smooth=x=>x*x*(3-2*x)
  function noise(x,y){
    const i=Math.floor(x),j=Math.floor(y)
    const fx=smooth(x-i),fy=smooth(y-j)
    const read=(x,y)=>values[(x&255)+256*(y&255)]
    return mix(mix(read(i,j),read(i+1,j),fx),mix(read(i,j+1),read(i+1,j+1),fx),fy)
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let f=0,amp=.42
    for(let k=3;k<=192;k*=2){
      f+=amp*noise(7+x/n*k,11+y/n*k)
      amp*=.61
    }
    const i=(x+n*y)*4
    im.data[i]=clamp((f-.18)*1.5)*255
    im.data[i+1]=160+clamp(f-im.data[i-4]/255,-.42,.37)*209
    im.data[i+2]=0;im.data[i+3]=255
  }
  g.putImageData(im,0,0)
  return c
}

class Pool {
  constructor(g,n,vertices){
    this.g=g;this.capacity=n;this.count=0;this.next=0;this.vertices=vertices
    this.data=new Float32Array(n*16)
    this.vao=g.createVertexArray()
    g.bindVertexArray(this.vao)
    this.buf=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.buf)
    g.bufferData(g.ARRAY_BUFFER,this.data.byteLength,g.DYNAMIC_DRAW)
    for(let i=0;i<4;i++){
      g.enableVertexAttribArray(i)
      g.vertexAttribPointer(i,4,g.FLOAT,false,64,i*16)
      g.vertexAttribDivisor(i,1)
    }
    this.clear()
    g.bindVertexArray(null)
  }
  clear(){this.count=0;this.next=0;this.min=this.capacity;this.max=0;this.end=-1}
  add(p,t,v,life,tint,size,seed,type,alpha=1,stretch=1){
    const i=this.next
    this.min=Math.min(i,this.min)
    this.max=Math.max(i+1,this.max)
    const a=this.data,k=i*16
    p.toArray(a,k);a[k+3]=t;v.toArray(a,k+4);a[k+7]=life
    a[k+8]=tint.r;a[k+9]=tint.g;a[k+10]=tint.b;a[k+11]=size
    a[k+12]=seed;a[k+13]=type;a[k+14]=alpha;a[k+15]=stretch
    this.next=(i+1)%this.capacity;this.count=Math.min(this.count+1,this.capacity)
    this.end=Math.max(this.end,t+life)
  }
  draw(t){
    if(!this.count||this.end<t)return 0
    const g=this.g
    g.bindVertexArray(this.vao)
    if(this.max>this.min){
      g.bindBuffer(g.ARRAY_BUFFER,this.buf)
      g.bufferSubData(g.ARRAY_BUFFER,this.min*64,this.data,this.min*16,(this.max-this.min)*16)
      this.min=this.capacity;this.max=0
    }
    g.drawArraysInstanced(g.TRIANGLES,0,this.vertices,this.count)
    return 1
  }
}

export class Effects {
  constructor(renderer){
    const g=renderer.g
    this.g=g
    this.renderer=renderer
    this.chip=program(g,chipVS.replace('uniform vec3 sun;','uniform vec3 sun;out vec3 local;'),chipFS)
    this.air=program(g,airVS,airFS)
    this.noise=imageTex(g,cloud())
    this.chips=new Pool(g,14500,12)
    this.dust=new Pool(g,5000,6)
    this.glow=new Pool(g,6000,6)
    this.clear()
  }
  clear(){
    this.r=rng(3302)
    this.chips.clear();this.dust.clear();this.glow.clear()
    this.flashes=[];this.kicks=[]
    this.kick=0;this.flash=null;this.time=0;this.lastRumble=0
    this.emitted=0;this.tick=-1;this.expiry=0
  }
  advance(t){
    this.time=t
    this.flash=null
    for(let i=this.flashes.length-1;i>=0;i--){
      const f=this.flashes[i],a=t-f.time
      if(a>=0&&a<.32){
        this.flash={p:f.point,color:f.color,intensity:f.power*Math.exp(-a*23)}
        break
      }
    }
    this.kick=0
    for(let i=this.kicks.length-1;i>=0;i--){
      const k=this.kicks[i],a=t-k.time
      if(a>=0&&a<.88)this.kick=Math.max(this.kick,k.power*Math.exp(-a*6.1))
    }
  }
  event(e){
    const {kind,point,dir,power:f,mat,time:t}=e
    const r=this.r
    if(this.tick!==t){this.tick=t;this.emitted=0}
    const heavy=kind==='hit'||kind==='wave'||kind==='field'
    if(!heavy&&this.emitted>12&&kind!=='glass')return
    if(kind==='impact'&&f<.23&&r()<.8)return
    this.emitted++
    const density=this.renderer.quality===0?.52:1
    const grit=C(materials[mat]?.grit||0xaaa79b)
    const scale=clamp(.45+f*.68,.3,1.45)
    const cloudColor=C(mat==='brick'?0xb88967:mat==='plate'||mat==='steel'?0x99928a:0xc2b39e)
    const debris=(num,size,v,type=0)=>{
      for(let i=0;i<num*density;i++){
        const d=randomV(r,1)
        const velocity=d.clone().multiplyScalar(v*(r()*.7+.4)).addScaledVector(dir,.11*v)
        velocity.y+=v*.49
        const pos=point.clone().addScaledVector(d,r()*.29)
        this.chips.add(pos,t,velocity,1.56+r()*2.57,grit,size*(.21+r()**2),r(),type)
      }
    }
    const dust=(num,size,v,opacity,spread=.44)=>{
      for(let i=0;i<num*density;i++){
        const n=randomV(r,1)
        const pos=point.clone().addScaledVector(n,spread*r())
        const vel=n.clone().multiplyScalar(v*(.3+r()*.84))
        vel.y+=v*.42
        const lifespan=1.04+r()*1.69
        this.dust.add(pos,t+r()*.037,vel,lifespan,cloudColor,size*(.72+r()*.84),r(),0,opacity*(.62+r()*.56),.63+r()*.5)
      }
    }
    const spark=(pos,count,speed,offset=0)=>{
      for(let i=0;i<count*density;i++){
        const v=randomV(r,speed)
        v.y+=speed*.34
        this.glow.add(pos,t+offset,v,.13+r()*.55,C(r()>.55?0xffae35:0xffe6a9),.012+r()*.026,r(),1,.93)
      }
    }
    const shake=power=>this.kicks.push({time:t,power})
    const flash=(power,color)=>this.flashes.push({point,time:t,power,color})
    if(kind==='swing'||kind==='drop')shake(.18)
    if(kind==='splash'){
      spark(point,18*f,4.2+f*3.1)
      this.glow.add(point,t,Y,.36,C(0xff7311),1.43*f,r(),3,.53)
      for(let j=0;j<2;j++){
        const d=randomV(r,1)
        this.dust.add(point.clone().addScaledVector(d,.57),t,V(d.x*.72,1.8+r()*4,d.z*.94),1.12+r()*1.34,C(j?0x85817c:0xedb175),.81+r()*.96,r(),0,.105,.63)
      }
    }else if(kind==='plunge'){
      shake(.42*f)
      for(let i=0;i<13*density;i++){
        const d=randomV(r,1)
        const p=point.clone().addScaledVector(d,.61)
        const v=V(d.x*3.47,f*(3+r()*7.8),d.z*3.33)
        this.dust.add(p,t,v,.62+r()*.93,C(0xdcf6f7),(.85+r()*1.64)*f,r(),0,.353,.74)
        this.chips.add(p,t,v.clone().multiplyScalar(1.34),.66+r()*.94,C(0xdeebf7),.051+r()*.102,r(),1)
      }
    }else if(kind==='efflux'){
      const width=e.vy<0?3.2:1.55
      for(let j=0;j<(6+7*f)*density;j++){
        const d=dir.clone().multiplyScalar(e.across*(.91+r()*.26))
        const b=(r()-.5)*2
        d.x+=dir.z*b*e.across*.22
        d.z-=dir.x*b*e.across*.22
        d.y=e.vy+(r()-.47)*2.1
        const p=V(point.x+dir.z*b*width,point.y+(r()-.5)*.49,point.z-dir.x*b*width)
        this.chips.add(p,t,d,e.flight+.37*r(),C(r()>.55?0x77c8dd:0xe9fcff),.039+r()*.126,r(),1)
        if(j<3){
          const age=e.flight*(.36+.56*r())
          p.addScaledVector(d,age);p.y-=4.905*age*age
          this.dust.add(p,t+age,V(d.x*.72,-5-r()*9,d.z*.72),.34+r()*.35,C(0xdeeef1),.59+r()*1.42,r(),0,.183,1.56)
        }
      }
    }else if(kind==='spray'){
      for(let i=0;i<6;i++){
        const d=randomV(r,1)
        this.dust.add(point.clone().addScaledVector(d,.59),t,V(d.x*2,f*(1+r()*4.87),d.z*2+1.6),.61+r()*.64,C(0xd5ecf1),.29+f*.676,r(),0,.236,.82)
        this.chips.add(point.clone().addScaledVector(d,.31),t,V(d.x*2,f*(1+r()*6),d.z*1.9+1.21),.34+r()*.74,C(0xd6f4fd),.042+r()*.056,r(),1)
      }
    }else if(kind==='hit'||kind==='wave'){
      const pulse=kind==='wave'
      shake(clamp(f*.86,.21,1.31))
      flash((pulse?31:9)*f,V(1,.63,.24))
      this.glow.add(point,t,Y,.17,C(0xffc574),pulse?3:1.55,r(),3,.89)
      if(pulse)this.glow.add(point,t,Y,.41,C(0xffe9bd),7.4*scale,r(),2,.79)
      dust(pulse?22:14,1.24*scale,5.75*scale,.34,.43)
      debris(65*scale,.135*scale,8.5*scale)
      spark(point,mat==='glass'?6:23,8)
    }else if(kind==='glass'){
      const size=e.size
      const count=clamp(20*size.length()+44,36,142)
      for(let i=0;i<count*density;i++){
        const d=randomV(r,.47).multiply(size).applyQuaternion(e.rot)
        const pos=point.clone().add(d)
        const v=randomV(r,3.8*scale).addScaledVector(d,1.9).addScaledVector(e.vel,.75)
        this.chips.add(pos,t,v,1.6+r()*1.77,C(r()>.47?0x9eceec:0xe9fdff),.037+r()**2*.196,r(),1)
      }
      dust(2,.76,1.46,.13)
    }else if(kind==='crack'||kind==='chip'||kind==='dust'||kind==='impact'||kind==='snap'){
      const num=kind==='crack'?19:kind==='impact'?5:kind==='chip'?6:2
      if(kind!=='dust')debris(num*scale,.103*scale,4.27*scale,mat==='steel'?2:0)
      dust((kind==='crack'?4:kind==='impact'?1.25:1.68)*scale,.91*scale,3.05*scale,.20*scale)
      if(mat==='steel'||mat==='plate')spark(point,num,5.83)
      if(kind==='impact'&&f>.61&&t-this.lastRumble>.079){shake(f*.38);this.lastRumble=t}
    }else if(kind==='spark'){
      spark(point,29,6)
    }else if(kind==='slice'){
      shake(.28)
      this.glow.add(point,t,e.end,.39,C(0xff6606),.084,r(),4,1)
      this.glow.add(point,t,e.end,.25,C(0xfff0cc),.028,r(),4,1)
      for(let i=0;i<=24;i++)spark(point.clone().lerp(e.end,i/24),7,4.61,i*.006)
    }else if(kind==='field'){
      flash(34,V(.1,.49,1));shake(.32)
      this.glow.add(point,t,Y,.67,C(0x75dafa),5.24*scale,r(),2,.63)
      for(let i=0;i<150;i++){
        const p=point.clone().add(randomV(r,3.47))
        this.glow.add(p,t+r()*1.39,e.target,.68,C(0x8debff),.034+r()*.078,r(),5,.76)
      }
    }else if(kind==='release'){
      flash(21,V(.21,.6,1));this.glow.add(point,t,Y,.49,C(0x72d9ff),3.7,r(),2,.52)
    }else if(kind==='fall'){
      shake(.56*f);dust(4,.98,2.92,.17)
    }
    if(this.kicks.length>190)this.kicks.splice(0,40)
    if(this.flashes.length>110)this.flashes.splice(0,21)
    this.expiry=Math.max(this.expiry,this.chips.end,this.dust.end,this.glow.end)
  }
  common(s,cam){
    s.use()
    s.matrix('vp',cam.vp);s.v3('eye',cam.eye);s.v3('sun',this.renderer.sun)
    s.v3('up',cam.up);s.v3('right',cam.right)
    s.f('time',this.time)
  }
  draw(cam){
    if(this.time>this.chips.end)return 0
    this.common(this.chip,cam)
    return this.chips.draw(this.time)
  }
  drawAir(cam){
    const g=this.g,screen=this.renderer.frame
    if(this.time>Math.max(this.dust.end,this.glow.end))return 0
    this.common(this.air,cam)
    this.air.v2('inv',1/screen.width,1/screen.height)
    this.air.v2('nearFar',cam.near,cam.far)
    bind(g,0,this.noise);bind(g,1,screen.depth)
    this.air.i('noiseMap',0);this.air.i('sceneDepth',1)
    g.enable(g.BLEND)
    g.blendFunc(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA)
    let calls=this.dust.draw(this.time)
    g.blendFunc(g.SRC_ALPHA,g.ONE)
    calls+=this.glow.draw(this.time)
    g.disable(g.BLEND);g.bindVertexArray(null)
    return calls
  }
}
