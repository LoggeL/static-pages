import {program,bind} from './render.js'
import {prefix} from './shaders.js'

// Two height fields and the ribbon of metal between them. The pouring
// stream is sampled from particles actually in flight, not an animation.
const vertex=prefix+`
uniform mat4 vp;
uniform highp sampler2D pool,history;
uniform float time;
uniform int layer;
out vec3 world,norm;
out vec2 motion;
out float heat,depth,edge;
float bed(float x,float z){
  return abs(abs(x)-4.8)<2.5&&z> -6.2&&z<4.? .059*(4.-z):0.;
}
float level(ivec2 cell){
  return texelFetch(pool,clamp(cell,ivec2(0),ivec2(103,95)),0).r;
}
vec4 trace(int k){return texelFetch(history,ivec2(k,gl_InstanceID),0);}
void main(){
  edge=0.;
  float t=time;
  if(layer==0){
    int i=gl_VertexID%104,j=gl_VertexID/104;
    ivec2 at=ivec2(i,j);
    vec4 c=texelFetch(pool,at,0);
    float x=(float(i)-51.5)*.2,z=float(j)*.2-7.5;
    depth=c.r;
    float inv=1./max(.001,c.r);
    heat=clamp(c.a*inv,0.,1.);
    motion=clamp(c.gb*inv,vec2(-4.),vec2(4.));
    float l=level(at-ivec2(1,0)),r=level(at+ivec2(1,0));
    float b=level(at-ivec2(0,1)),a=level(at+ivec2(0,1));
    float wave=.021*heat*sin(4.*x+t*1.6)*sin(2.6*z-t*4.85);
    float smoothDepth=mix(c.r,(l+r+b+a)*.25,.58);
    world=vec3(x,bed(x,z)+smoothDepth+.009+wave*min(1.,depth*7.),z);
    norm=normalize(vec3(l-r,.56,b-a));
  }else{
    int corner=gl_VertexID%6;
    int point=gl_VertexID/6;
    int h=point/28+(corner==2||corner==4||corner==5?1:0);
    int w=point%28+(corner==0||corner==3||corner==5?0:1);
    float f=float(w)/28.-.5;
    vec4 surface=trace(0),pour=trace(1);
    float center=gl_InstanceID==0?-4.8:4.8;
    if(layer==1){
      float z=mix(surface.y,surface.z,float(h)/9.);
      float dy=.031*sin(f*16.+z+t*2.7)*sin(4.03*z+t*2.1);
      world=vec3(center+f*3.71,surface.x+dy*min(1.,surface.w)+.013,z);
      motion=vec2(0.,.34);
      heat=.991;depth=surface.w;
      norm=vec3(0.,1.,0.);
    }else{
      vec4 node=trace(2+clamp(36-h,0,35));
      float a=node.w;
      float seed=a-t;
      float ripple=sin(f*36.+seed*15.)*.48+cos(f*17.+seed*29.)*.43+.34*sin(f*53.-seed*6.);
      float width=3.62*smoothstep(0.,.24,node.z)*(.94+.05*sin(14.*seed));
      float x=center+f*(width+.46*a)+.14*a*ripple;
      float z=node.y+.134*ripple*(.3+a);
      float y=node.x+node.z*.28*ripple;
      if(h==0&&pour.y>.001){y=surface.x+.021;z=surface.z-.08;x=center+3.62*f;}
      if(h==1&&pour.y>.001){y=max(y,surface.x-.07);z=max(z,surface.z+.18);}
      world=vec3(x,y,z);
      depth=pour.z>.5?node.z:0.;
      heat=.987;
      motion=vec2(f,a);
      norm=normalize(vec3(-.23*ripple,.86,1.9*a));
      edge=abs(f)*2.;
    }
  }
  gl_Position=depth<.00005&&layer!=0?vec4(2.,2.,2.,1.):vp*vec4(world,1.);
}`
const fragment=prefix+`
uniform float time;
uniform int layer;
uniform highp sampler2DArray maps;
uniform highp sampler2DArray bumps;
uniform vec3 eye;
in vec3 world,norm;
in vec2 motion;
in float heat,depth,edge;
out vec4 outColor;
void main(){
  if(depth<.006||world.y<0.)discard;
  float hot=clamp(heat,0.,1.);
  vec2 p=world.xz*.54;
  float speed=length(motion);
  if(layer==2)p=vec2(world.x*.61,.67*world.z-world.y*.19);
  vec2 d=layer==2?vec2(0.,1.48):vec2(.01,.18+min(speed,2.)*.26);
  vec2 a=p-d*time*hot*.46;
  vec2 b=p.yx*1.93+vec2(.5,.2)-d.yx*time*hot*.34;
  vec3 rough=texture(maps,vec3(a,3.)).rgb;
  vec3 fine=texture(maps,vec3(b,6.)).rgb;
  vec3 normal=texture(bumps,vec3(a,3.)).rgb*2.-1.;
  float c=.67*rough.r+.34*fine.g+.26*normal.g;
  if(layer==2)c+=.062*sin(21.*world.x+4.*sin(4.*world.x+world.y));
  float crust=smoothstep(.19,.62,c);
  float mask=layer==2?1.:layer==1?.96:smoothstep(.03,.16,depth);
  float t=clamp(.64*hot+crust*.41+.036*mask-.298-.046*edge,0.,1.);
  if(layer==2)t+=.082;
  vec3 n=normalize(norm+normal*.38);
  vec3 view=normalize(eye-world);
  float fres=pow(max(0.,1.-abs(dot(view,n))),3.);
  vec3 dark=vec3(.179,.188,.207)*(.23+.81*fine.r+1.37*rough.r)+vec3(.223,.26,.31)*fres;
  vec3 steel=mix(dark,vec3(.294,.098,.039),smoothstep(.08,.27,t));
  steel=mix(steel,vec3(.974,.119,.006),smoothstep(.21,.51,t));
  steel=mix(steel,vec3(1.,.456,.012),smoothstep(.49,.69,t));
  steel=mix(steel,vec3(1.,.896,.336),smoothstep(.71,.96,t));
  steel+=vec3(.178,.162,.13)*smoothstep(.91,1.02,t);
  outColor=vec4(mix(dark,steel,smoothstep(.06,.41,hot)),1.);
}`
function texture(g,w,h){
  const t=g.createTexture()
  g.bindTexture(g.TEXTURE_2D,t)
  g.texStorage2D(g.TEXTURE_2D,1,g.RGBA32F,w,h)
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST)
  g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST)
  return t
}
export class CastingRenderer{
  constructor(g){
    this.g=g
    this.shader=program(g,vertex,fragment)
    this.pool=texture(g,104,96);this.history=texture(g,38,2)
    const indices=[]
    for(let j=0;j<95;j++)for(let i=0;i<103;i++){
      const n=j*104+i
      indices.push(n,n+104,n+105,n,n+105,n+1)
    }
    this.vao=g.createVertexArray()
    g.bindVertexArray(this.vao)
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,g.createBuffer())
    g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),g.STATIC_DRAW)
    this.length=indices.length
    g.bindVertexArray(null)
  }
  upload(data,m){
    const g=this.g
    const put=(unit,texture,w,h,array)=>{
      bind(g,unit,texture)
      g.texSubImage2D(g.TEXTURE_2D,0,0,0,w,h,g.RGBA,g.FLOAT,array)
    }
    put(7,this.pool,data.width,data.height,data.cells)
    put(8,this.history,data.segments+2,2,data.jets)
    const a=data.jets,k=(data.segments+2)*4
    m.i('floorHeat',7)
    m.v4('furnace',a[3],a[5],a[k+3],a[k+5])
  }
  draw(cam,time){
    const g=this.g,s=this.shader
    g.bindVertexArray(this.vao)
    s.use()
    s.matrix('vp',cam.vp);s.v3('eye',cam.eye);s.f('time',time)
    s.i('pool',7);s.i('history',8);s.i('maps',1);s.i('bumps',2)
    s.i('layer',0)
    g.drawElements(g.TRIANGLES,this.length,g.UNSIGNED_SHORT,0)
    s.i('layer',1)
    g.drawArraysInstanced(g.TRIANGLES,0,28*9*6,2)
    s.i('layer',2)
    g.drawArraysInstanced(g.TRIANGLES,0,28*36*6,2)
    return 3
  }
}
