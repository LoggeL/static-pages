import {V,X,Y,Z,Q,TAU,rng,clamp} from './math.js'
import {MeshBatch} from './geometry.js'
import {box,rod,quad,pipe,rail} from './building.js'
import {program,bind} from './render.js'
import {prefix} from './shaders.js'

// Two disjoint height fields. Jets bridge the free-flight gap between the
// upstream head, the actual open cross-section, and the flood front.
const vs=prefix+`
uniform mat4 vp;
uniform highp sampler2D liquid;
uniform highp sampler2D jets;
uniform vec4 grid;
uniform vec3 region;
uniform float lip;
uniform float time;
uniform int stream;
out vec3 world;
out vec3 N;
out vec3 flow;
out float mask;
out float edge;
vec4 sampleCell(ivec2 cell,int side){
  int start=side==0?0:side==1?int(grid.z):int(grid.w);
  int end=side==0?int(grid.z):side==1?int(grid.w):int(grid.y);
  return texelFetch(liquid,clamp(cell,ivec2(0,start),ivec2(int(grid.x)-1,end-1)),0);
}
float noise(vec2 p){return sin(p.x*7.7+p.y*5.4)*cos(p.y*8.6+p.x*2.7);}
void main(){
  int width=int(grid.x);
  float dx=region.x,halfway=region.y,gap=region.z;
  if(stream==0){
    int i=gl_VertexID%width,j=gl_VertexID/width;
    int side=int(j>=int(grid.z))+int(j>=int(grid.w));
    ivec2 at=ivec2(i,j);
    vec4 c=sampleCell(at,side);
    float ax=sampleCell(at+ivec2(-1,0),side).r-sampleCell(at+ivec2(1,0),side).r;
    float az=sampleCell(at+ivec2(0,-1),side).r-sampleCell(at+ivec2(0,1),side).r;
    float x=(float(i)+.5-grid.x*.5)*dx;
    float z=(float(j)+.5-(side==2?grid.w:grid.z))*dx+(side==0?-gap:gap)+(side==2?halfway:-halfway);
    if(i==0||i==width-1)x*=1.026;
    if(j==int(grid.z)-1)z=-halfway+.04+lip*smoothstep(5.96,6.14,c.x);
    if(j==int(grid.z))z=-halfway-.02;
    if(j==int(grid.w)-1&&halfway>0.)z=halfway+.04;
    if(j==int(grid.w))z=halfway-.02;
    vec2 vel=c.yz/max(.014,c.x);
    float w=sin(.94*x+.7*z+time*1.52)*.019+sin(x*1.23-z*2.24-time*1.57)*.012;
    world=vec3(x,c.x+w*min(1.,c.x*5.),z);
    N=normalize(vec3(ax,dx*2.,az));
    flow=vec3(vel,clamp(c.w/max(.003,c.x)*.46+.039*length(vel),0.,.77));
    mask=c.r;edge=0.;
  }else{
    int slot=gl_InstanceID/3,k=gl_InstanceID%3;
    int gate=slot/width,lane=slot%width;
    int corner=gl_VertexID%6;
    int segment=gl_VertexID/6;
    int face=segment/22;
    int local=segment%22;
    vec4 jet=texelFetch(jets,ivec2(k,slot),0);
    float u=corner==0||corner==3||corner==5?0.:1.;
    float v=(float(local)+(corner==2||corner==4||corner==5?1.:0.))/22.;
    float mid=.5*(jet.y+jet.x),height=jet.y-jet.x;
    float end=sqrt(max(.0,jet.y)*.203874);
    float flight=min(jet.w,end+.079)*v;
    float d=flight*jet.z;
    float center=(float(lane)+.5-grid.x*.5)*dx;
    float x=center+(u-.5)*(dx*1.065+.106*v);
    float side=face==0?1.:0.;
    if(face>1){
      x=center+(face==2?-.5:.5)*(dx*1.065+.106*v);
      side=u;
    }
    float tt=flight-time;
    float a=sin(52.*tt+x*4.)*cos(22.*tt+x*3.8)+.54*cos(27.*tt-x*6.28);
    float y=mix(jet.x,jet.y,side)-4.905*flight*flight;
    y+=v*(a*.19+sin(tt*26.+x)*.146);
    world=vec3(x+a*v*.084,y,d-.12+lip+(gate==0?-halfway:halfway));
    N=face>1?vec3(face==2?-1.:1.,0.,0.):normalize(vec3(-.14*a,1.,9.81*flight/max(.1,jet.z)));
    flow=vec3(0.,jet.z,clamp(.18+v*.45+.17*a,0.,1.));
    mask=jet.z;
    edge=v;
  }
  gl_Position=mask<.001&&stream==1?vec4(2.,2.,2.,1.):vp*vec4(world,1.);
}`
export const waterSurface=prefix+`
uniform float time;
uniform int stream;
uniform vec3 eye;
uniform vec3 sun;
uniform highp sampler2DArray nm;
uniform sampler2D clouds;
uniform sampler2D reflected;
uniform mat4 mirrorVP;
uniform vec2 mirror;
uniform sampler2DShadow shadows;
uniform mat4 lightVP;
in vec3 world;
in vec3 N;
in vec3 flow;
in float mask;
in float edge;
out vec4 outColor;
void main(){
  if(mask<.012||world.y<-.01)discard;
  vec3 v=normalize(eye-world);
  vec2 coords=world.xz*.147;
  float speed=length(flow.xy);
  if(stream==1)coords=vec2(world.x*.31,world.z*.057-world.y*.083);
  float phase=time*.086;
  vec2 p1=coords-vec2(phase*.39,phase)-flow.xy*.044;
  vec2 p2=vec2(coords.y,-coords.x)*2.1+vec2(-phase*.71,.26*phase);
  if(stream==1){p1.y-=time*.48;p2.x-=time*.67;}
  vec3 a=texture(nm,vec3(p1,6.)).xyz*2.-1.;
  vec3 b=texture(nm,vec3(p2,8.)).xyz*2.-1.;
  vec3 n=normalize(N+vec3(a.x+b.x,.03,a.y+b.y)*(.136+.47*flow.z));
  if(dot(n,v)<0.)n=-n;
  float fres=pow(max(0.,1.-max(0.,dot(n,v))),3.45);
  vec3 r=reflect(-v,n);
  vec2 uv=vec2(.46+atan(r.x,-r.z)/6.283,.863-asin(clamp(r.y,-.08,.98))*.554);
  vec3 reflection=textureLod(clouds,uv,3.).rgb*1.31+vec3(.11,.18,.21);
  float lake=0.;
  if(stream==0&&mirror.x>0.&&world.z<mirror.y+.05){
    vec4 projected=mirrorVP*vec4(world.x,mirror.x,world.z,1.);
    vec2 screen=projected.xy/max(.001,projected.w)*.5+.5;
    float rim=max(abs(screen.x-.5),abs(screen.y-.5));
    lake=(1.-smoothstep(.41,.5,rim))*(1.-smoothstep(.39,2.1,abs(world.y-mirror.x)));
    vec2 ripple=vec2(n.x,n.z)*vec2(.042,.087);
    vec3 mirrored=texture(reflected,clamp(screen+ripple,.001,.999)).rgb;
    reflection=mix(reflection,mirrored,lake);
  }
  vec2 advect=world.xz*.19-vec2(0.,time*.55);
  if(stream==1)advect=vec2(world.x*.61,.23*world.z-.09*world.y-time*1.5);
  vec3 froth=texture(nm,vec3(advect,3.)).rgb;
  float noise=clamp((froth.r-.4)*6.8+1.6*a.x+.94*b.y,0.,1.);
  float foam=clamp(flow.z*(.33+.97*noise+.54*a.x+.62*b.y),0.,.99);
  vec3 lp=(lightVP*vec4(world,1.)).xyz*.5+.5;
  float shadow=mix(.49,1.,texture(shadows,lp-vec3(0,0,.0013)));
  if(max(abs(lp.x-.5),abs(lp.y-.5))>.48)shadow=1.;
  float spec=pow(max(0.,dot(sun,r)),131.)*1.82;
  vec3 water=mix(vec3(.027,.27,.323),vec3(.087,.494,.557),clamp(.28+speed*.06+.36*n.x+.34*n.z,.0,1.));
  if(stream==1)water=vec3(.086,.467,.54)+.172*edge;
  vec3 base=mix(water*shadow,reflection,.168+fres*.74+lake*(1.-fres)*.22);
  vec3 spray=vec3(.912,.981,.991)*(.79+.14*a.x+.11*b.y+.17*max(0.,dot(n,sun)));
  base=mix(base,spray*(.66+.34*shadow),smoothstep(.056,.99,foam));
  base+=spec*shadow*vec3(1.,.86,.66);
  outColor=vec4(base,1.);
}`
export function liquidTexture(g,w,h){
  const t=g.createTexture()
  g.bindTexture(g.TEXTURE_2D,t)
  g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,w,h)
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST)
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST)
  return t
}
export class River {
  constructor(g,water){
    this.g=g
    const {width:w,height:h,first,second,stages}=water
    this.shader=program(g,vs,waterSurface)
    this.liquid=liquidTexture(g,w,h)
    this.jets=liquidTexture(g,3,w*stages)
    this.vao=g.createVertexArray();g.bindVertexArray(this.vao)
    const indices=[]
    for(let j=0;j<h-1;j++)if(j+1!==first&&j+1!==second)for(let i=0;i<w-1;i++){
      const n=j*w+i
      indices.push(n,n+w,n+w+1,n,n+w+1,n+1)
    }
    this.count=indices.length
    const index=g.createBuffer()
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,index)
    g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),g.STATIC_DRAW)
    g.bindVertexArray(null)
  }
  draw(renderer,cam,water,t){
    const g=this.g,s=this.shader
    const upload=(slot,tex,w,h,data)=>{
      bind(g,slot,tex)
      g.texSubImage2D(g.TEXTURE_2D,0,0,0,w,h,g.RGBA,g.FLOAT,data)
    }
    const {width:w,height:h,first,second,dx,half,gap,stages}=water
    upload(7,this.liquid,w,h,water.cells)
    upload(8,this.jets,3,w*stages,water.jets)
    g.bindVertexArray(this.vao)
    s.use()
    s.v4('grid',w,h,first,second);s.v3('region',V(dx,half,gap));s.f('lip',water.surge?.88:0)
    if(renderer.mirrorLevel>0){
      bind(g,9,renderer.mirror.color)
      s.matrix('mirrorVP',renderer.mirrorVP)
    }
    s.i('reflected',renderer.mirrorLevel>0?9:5)
    s.v2('mirror',renderer.mirrorLevel,-half)
    s.i('liquid',7);s.i('jets',8);s.i('nm',2);s.i('clouds',5);s.i('shadows',4)
    s.matrix('lightVP',renderer.lightVP);s.matrix('vp',cam.vp);s.v3('eye',cam.eye);s.v3('sun',renderer.sun);s.f('time',t)
    s.i('stream',0)
    g.drawElements(g.TRIANGLES,this.count,g.UNSIGNED_SHORT,0)
    if(water.report[5]+water.report[10]>.001){
      s.i('stream',1)
      g.drawArraysInstanced(g.TRIANGLES,0,4*22*6,w*stages*3)
      return 2
    }
    return 1
  }
}

export function makeRavine(){
  const o={extras:[]},mesh=new MeshBatch(98304),trees=new MeshBatch(12288),r=rng(507)
  const cliff=cliffFactory(mesh,r)
  quad(o,V(0,-.055,0),V(280,0,0),V(0,0,-280),'soil',0x96948a,[0,0,25,25])
  quad(o,V(0,-.012,10),V(23,0,0),V(0,0,-79),'cliff',0xaaa18c,[0,0,3.8,12])
  for(const s of [-1,1]){
    box(o,V(s*12.23,5.06,0),V(2.07,10.12,45.1),'concrete',0xacac9e)
    box(o,V(s*12.23,10.19,0),V(2.09,.14,45.1),'dark')
    for(let i=0;i<10;i++){
      const z=2.19+i*2.6
      if(i<8){
        box(o,V(s*11.74,4.74,z),V(.86,9.48,.81),'cement')
        box(o,V(s*11.57,9.62,z-1.04),V(.72,.3,2.66),'frame')
      }
    }
    for(let j=0;j<14;j++){
      const z=(j-7)*3.2
      rail(o,V(s*11.36,10.25,z),V(s*11.36,10.25,z+3.18),.94)
      if(j%4===0){
        pipe(o,V(s*12,10,z),V(s*12,13,z),.063,'zinc')
        box(o,V(s*12,13,z),V(.73,.18,.35),'light')
      }
    }
    for(let i=0;i<90;i++){
      const x=s*(15+r()*19),z=r()*81-49,y=6.2+r()*13
      const w=2+r()*7,h=4+r()*8,d=3+r()*8
      cliff(x,y*.44,z,w*1.72,y*1.19,d*1.59)
      if(i%3===0)cliff(x,y*.84,z,w,h*.66,d)
    }
    for(let j=0;j<35;j++){
      const z=-22.14+r()*18,x=s*(10.78+r()*1.23)
      cliff(x,5.75,z,3.54,6.49,4.21)
    }
    for(let i=0;i<250;i++){
      const x=s*(17.5+r()*34),z=r()*95-58,h=4+r()*15
      const center=V(x,6+r()*10+h*.48,z)
      for(const a of [.2,1.78]){
        trees.detail({type:'quad',center,right:V(Math.cos(a)*h*.58,0,-Math.sin(a)*h*.58),up:V(0,h,0),skin:'pinetree',tint:0x9ca99e})
      }
    }
    for(let i=0;i<8;i++){
      const x=(10.7+r()*.4)*s
      pipe(o,V(x,0,i*3.1),V(x,7.77,i*3.1),.124,'rust')
      pipe(o,V(x,7.77,i*3.1),V(x,7.77,i*3.1+3.11),.144,'yellow')
    }
  }
  // A continuous sill at the back keeps the last row of the water
  // surface sealed when looking downstream across the reservoir.
  box(o,V(0,4.59,-23.25),V(23.4,9.24,2.38),'cement',0x979e98)
  box(o,V(0,9.22,-23.22),V(23.26,.14,2.46),'road')
  rail(o,V(-11.25,9.29,-22.18),V(11.25,9.29,-22.18))
  for(let i=0;i<86;i++){
    const x=r()*63-31.5,z=-23.75-r()*16,h=7+r()*8
    cliff(x,h*.49,z,7+r()*8,h*1.15,7.36)
    const y=5+r()*11
    trees.detail({type:'quad',center:V(x,h+y*.42,z),right:V(y*.59,0,0),up:V(0,y,0),skin:'pinetree',tint:0xb6b8aa})
  }
  for(let i=0;i<436;i++){
    const x=(r()-.5)*22.3,z=r()*28+2.65,s=.09+r()**4*.62
    box(o,V(x,-s*.13,z),V(s*1.2,s*.8,s),'grit',0xaaa79f,Q().setFromAxisAngle(V(.4,1,.56),r()*.89))
  }
  for(const obj of o.extras)mesh.detail(obj)
  return {mesh,trees}
}

function cliffFactory(mesh,r){
  return function cliff(x,y,z,w,h,d){
    const n=7,angle=r()*TAU,rings=[]
    const sizes=[.71,1,.95,.53]
    const facing=V(.51-r(),.46,.5-r())
    for(let i=0;i<4;i++){
      const row=[]
      for(let j=0;j<n;j++){
        const a=angle+j*TAU/n+(.5-r())*.32
        const k=sizes[i]*(.86+r()*.26)
        row.push(V(x+w*.5*Math.cos(a)*k+facing.x*i,y+h*(i/3-.5+.18*(r()-.5)),z+d*.5*Math.sin(a)*k+facing.z*i))
      }
      rings.push(row)
    }
    const tone=r()>.5?0xc8c3bc:0xb8c3cb
    for(let i=0;i<3;i++)for(let j=0;j<n;j++){
      const k=(j+1)%n
      mesh.face([rings[i][j],rings[i+1][j],rings[i+1][k]],'cliff',tone)
      mesh.face([rings[i][j],rings[i+1][k],rings[i][k]],'cliff',tone)
    }
    mesh.face(rings[3].reverse(),'cliff',0x9ca486)
  }
}
export function makeCanyon(){
  const o={extras:[]},mesh=new MeshBatch(131072),trees=new MeshBatch(16384),r=rng(42941)
  const cliff=cliffFactory(mesh,r)
  const pine=(x,y,z,h)=>{
    const dir=r()*TAU
    for(const angle of [dir,dir+1.57]){
      const center=V(x,y+h*.46,z)
      trees.detail({type:'quad',center,right:V(Math.cos(angle)*h*.608,0,Math.sin(angle)*h*.608),up:V(0,h,0),skin:'pinetree',tint:0x9dae92})
    }
  }
  quad(o,V(0,-.06,0),V(500,0,0),V(0,0,-500),'soil',0x909a88,[0,0,51,51])
  quad(o,V(0,-.014,0),V(67,0,0),V(0,0,-190),'cliff',0x969185,[0,0,8.29,21])
  for(const s of [-1,1]){
    for(let i=0;i<34;i++){
      const z=4*i-62
      const h=z<-20?17:z<24?11:5
      box(o,V(33.05*s,h*.5,z),V(2.072,h,4.03),'cement',0xaaa79c)
      box(o,V(33.06*s,h+.06,z),V(2.22,.184,4.03),'road')
      box(o,V(31.87*s,h*.49,z+1.77),V(.317,h-.23,.48),'concrete')
      box(o,V(31.87*s,h-.57,z),V(.318,.33,4),'frame')
      if(i%2===0){
        pipe(o,V(33.14*s,h,z),V(33.14*s,h+3.46,z),.086,'zinc',0xffffff,7)
        box(o,V(32.76*s,h+3.32,z),V(1.05,.31,.51),'iron')
        box(o,V(32.69*s,h+3.23,z),V(.81,.25,.32),'light')
      }
      rail(o,V(32.14*s,h+.11,z-2),V(32.14*s,h+.11,z+2),.993)
      for(let j=0;j<3;j++){
        const a=V(s*31.49,h-1.42-.41*j,z-2)
        pipe(o,a,a.clone().addScaledVector(Z,4.03),.17,j===0?'yellow':'zinc',0xffffff,7)
      }
    }
    for(let i=0;i<93;i++){
      const z=(r()-.53)*248
      const x=s*(42+18*r())
      const h=12+24*r()+Math.max(0,14-z*.26)
      cliff(x,h*.36,z,14+r()*7,h,13+r()*11)
      if(i%3===0)cliff(x*1.52,h*.5,z,28,h+13,21)
      for(let j=0;j<9;j++){
        const u=x+s*(r()*21-2),d=z+r()*15-7.5
        pine(u,h*.55+r()*.24*h,d,7+r()*16)
      }
    }
    for(let z=25;z<=89;z+=2.53){
      cliff((32.8+r())*s,1.71,z,2.7+r()*3.84,5.7+r()*2,6)
    }
  }
  box(o,V(0,7.99,-62.15),V(64.14,16.12,2.05),'concrete',0xa59486)
  for(let i=0;i<83;i++){
    const x=r()*114-57,z=-66-r()*51,h=13+r()*37
    cliff(x,h*.43,z,18,Math.max(h,24),17)
    if(i>47)cliff(x,10,-62-r()*.64,7.4,15+r()*8,8.5)
    for(let j=0;j<4;j++)pine(x+6*r()-3,h*.61+r()*h*.21,z,8+r()*15)
  }
  for(let i=0;i<750;i++){
    const z=r()*93-12,s=.07+r()**4*1.11
    const a=V((r()-.5)*62,.032-s*.27,z)
    if(Math.abs(a.x)<24&&z<23)continue
    box(o,a,V(s*1.61,s,s*1.31),'grit',0x9b9794,Q().setFromAxisAngle(V(r(),.63,r()).normalize(),r()*5))
  }
  for(const d of o.extras)mesh.detail(d)
  return {mesh,trees}
}

export function makeQuarry(){
  const o={extras:[]},mesh=new MeshBatch(147456),trees=new MeshBatch(32768),r=rng(3079)
  const cliff=cliffFactory(mesh,r)
  const pine=(x,y,z,h)=>{
    const dir=r()*TAU
    for(const angle of [dir,dir+1.57]){
      const center=V(x,y+h*.45,z)
      trees.detail({type:'quad',center,right:V(Math.cos(angle)*h*.62,0,Math.sin(angle)*h*.62),up:V(0,h,0),skin:'pinetree',tint:0xb1b598})
    }
  }
  quad(o,V(0,-.12,0),V(550,0,0),V(0,0,-550),'soil',0x909a88,[0,0,51,51])
  quad(o,V(0,-.052,0),V(47,0,0),V(0,0,-94),'ground',0xb7bbb4,[0,0,7,14])
  for(const a of [-1,1]){
    box(o,V(a*27.4,2.4,-16),V(3.92,11.02,33),'grit')
    box(o,V(a*26.97,1.56,13),V(2.84,3.62,28.46),'road')
    for(let i=0;i<36;i++){
      const z=4*i-78,y=z<0?8.1:3.58
      for(let j=0;j<2;j++){
        const w=10+r()*11,h=(14+18*r()-z*.17)*(j?1.5:1)
        const x=(29+j*17+w*.5+r()*1.3)*a
        cliff(x,h*.32,z,w,h,7+r()*13)
        for(let l=0;l<6;l++)pine(x+(r()-.53)*w*.84,Math.max(y-1,h*(.42+.21*r())),z+r()*5,6+r()*11)
      }
      if(z<26){
        const h=z<0?7.1:3.78
        cliff(a*(29.35+2*r()),h*.36,z,7+r()*2,h*1.41,7.6)
        for(let j=0;j<4;j++)pine(a*(27.83+4*r()),h-.86,z+r()*4,5+r()*7)
      }
    }
    for(let j=0;j<=4;j++){
      const z=-30+7.13*j,x=a*22.38
      pipe(o,V(x,8.05,z),V(x,12.41,z),.107,'iron',0xffffff,9)
      box(o,V(x,11.59,z),V(.29,.93,.34),'yellow')
      box(o,V(x,12.53,z),V(1.11,.34,.81),'iron')
      box(o,V(x,12.43,z),V(.92,.24,.63),'light')
    }
    for(let i=0;i<13;i++){
      const y=3.33+i*.51
      box(o,V(a*21.88,y,-1.57),V(.27,.5,.68),i%2?'white':'red')
    }
    for(const z of [-29.12,-4.51,7.16,18.55]){
      const y=z<0?8.16:3.64,x=a*23.85
      box(o,V(x,y+.78,z),V(2.37,1.46,3.86),'blue')
      box(o,V(x,y+1.55,z),V(2.54,.18,4.07),'zinc')
      box(o,V(x,y+.78,z+1.95),V(2.06,1.21,.13),'shutter')
    }
    for(let i=0;i<140;i++){
      const z=r()*35+1.5,s=.06+r()**4*1.07
      const x=a*(17.18+r()*4.76)
      box(o,V(x,-.29*s,z),V(s*1.51,s,s*1.29),'grit',0xababa1,Q().setFromAxisAngle(V(r(),.71,r()).normalize(),r()*5))
    }
  }
  for(let i=0;i<105;i++){
    const x=r()*115-57.5,z=-46-r()*62,h=15+r()*36
    cliff(x,h*.43,z,20,h,20)
    if(i>75)cliff(x,10.36,-38.57-r()*1.21,11.24,21,9.3)
    for(let j=0;j<6;j++)pine(x+(r()-.5)*17,h*(.62+r()*.13),z-6+r()*5,7+14*r())
  }
  for(let i=-21;i<=21;i++)pine(i,10.32,-33.95-3*r(),4+r()*8.9)
  for(const d of o.extras)mesh.detail(d)
  return {mesh,trees}
}
