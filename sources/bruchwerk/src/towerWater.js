import {program,bind} from './render.js'
import {waterSurface,liquidTexture} from './river.js'
import {prefix} from './shaders.js'
import {radius,bottom,ports,history,sectors} from './tanks.js'

// A pair of successive launch samples describes a strip of water in flight.
// The vertex shader reconstructs its ballistic arc at the current film time.
// This keeps the changing jet length independent of the display frame rate.
const vertex=prefix+`
layout(location=0) in vec4 first;
layout(location=1) in vec4 last;
layout(location=2) in vec2 lane;
uniform mat4 vp;
uniform sampler2D liquid;
uniform int stream;
uniform float time;
uniform vec4 tank;
out vec3 world;
out vec3 N;
out vec3 flow;
out float mask;
out float edge;
vec4 cell(ivec2 p){return texelFetch(liquid,clamp(p,ivec2(0),textureSize(liquid,0)-1),0);}
vec3 radial(float a){return vec3(sin(a),0,cos(a));}
const float turn=.5235987755982988;
const vec3 up=vec3(0,1,0);
void main(){
  int id=gl_VertexID;
  vec3 center=vec3(tank.x,0,tank.y);
  float r=tank.z,h=tank.w;
  mask=1.;edge=.0;
  flow=vec3(0.);
  if(stream==0){
    int w=textureSize(liquid,0).x;
    ivec2 at=ivec2(id%w,id/w);
    vec4 c=cell(at);
    float ax=cell(at-ivec2(1,0)).x-cell(at+ivec2(1,0)).x;
    float az=cell(at-ivec2(0,1)).x-cell(at+ivec2(0,1)).x;
    vec2 loc=vec2(at)-float(w-1)*.5;
    float chop=sin(1.7*loc.x+2.6*loc.y-time*4.2)*.018;
    world=center+vec3(loc.x,c.x+min(.19*c.x,.009)+chop*min(1.,c.x*5.),loc.y);
    N=normalize(vec3(ax,2.,az));
    mask=c.x;
    vec2 vel=c.yz/max(.01,c.x);
    flow=vec3(vel,clamp(c.w/max(.01,c.x)*.82+.073*length(vel),0.,1.));
  }else if(stream==1){
    int strip=id/6,c=id%6;
    int face=strip<12?strip%2:strip-10;
    float across=c==0||c==3||c==5?0.:1.;
    float along=c==2||c==4||c==5?1.:0.;
    float t=lane.y+along/30.;
    vec4 packet=mix(first,last,along);
    float v=packet.y;
    bool falling=v<.0;
    float a=lane.x*turn;
    vec3 outDir=radial(a+.5*turn);
    vec3 side=vec3(outDir.z,0,-outDir.x);
    float u=face<2?(float(strip/2)+across)/6.:float(face-2);
    float top=face<2?float(face):across;
    float seed=a+turn*u;
    float rough=sin(29.*(t-time)+seed*4.)*cos(17.*t+seed*19.)+.45*sin(63.*t-41.*time+25.*seed);
    float swirl=cos(17.*(t-time)+seed*15.)*.6+sin(25.*t+seed*20.)*.45;
    float foam=smoothstep(.03,1.93,t);
    vec3 origin=mix(radial(a),radial(a+turn),u);
    if(falling){
      float reach=mix(.22,r,top)+2.16*t+.31*rough+.35*swirl;
      world=center+origin*reach+up*(packet.x+v*t-4.905*t*t);
      N=face<2?outDir:side;
    }else{
      float w=packet.z*clamp(v/max(1.,length(vec2(v,t*9.81))),.21,1.);
      vec3 travel=mix(outDir,origin,.71);
      vec3 skew=side*(.29*swirl+rough*.14)*foam;
      world=center+origin*r+travel*(v*t+rough*.39*foam)+skew
        +up*(packet.x+(top-.5)*w-4.905*t*t+foam*rough*.41);
      N=face<2?normalize(travel*(9.81*t)+up*max(.001,v)+skew):side;
    }
    flow=vec3(outDir.xz*abs(v),clamp(.17+.49*foam+.16*rough,0.,1.));
    edge=foam;
  }else{
    int c=id%9;
    float a=float(id/9)*turn;
    vec3 radialA=radial(a),radialB=radial(a+turn);
    float xz=(c==0||c==1||c==3||c==6||c==8)?0.:1.;
    float y=(c<=2||c==5||c>=7)?1.:0.;
    vec3 p=mix(radialA,radialB,xz);
    world=center+p*(c==0?0.:r-.012)+up*(${bottom}.+y*h);
    N=c<=2?up:radial(a+.5*turn);
    flow=vec3(.18,.07,.092);
  }
  gl_Position=vp*vec4(world,1.);
}`

export class TankRenderer{
  constructor(g,size){
    this.g=g
    this.shader=program(g,vertex,waterSurface)
    g.activeTexture(g.TEXTURE7)
    this.field=liquidTexture(g,size,size)
    this.tile=g.createVertexArray()
    g.bindVertexArray(this.tile)
    const indices=[]
    for(let j=0;j<size-1;j++)for(let i=0;i<size-1;i++){
      const n=j*size+i
      indices.push(n,n+size,n+size+1,n,n+size+1,n+1)
    }
    this.count=indices.length
    const index=g.createBuffer()
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,index)
    g.bufferData(g.ELEMENT_ARRAY_BUFFER,new Uint16Array(indices),g.STATIC_DRAW)
    this.fans=g.createVertexArray();g.bindVertexArray(this.fans)
    this.packets=new Float32Array(ports*history*10)
    this.buffer=g.createBuffer()
    g.bindBuffer(g.ARRAY_BUFFER,this.buffer)
    g.bufferData(g.ARRAY_BUFFER,this.packets.byteLength,g.DYNAMIC_DRAW)
    for(let k=0;k<3;k++){
      g.enableVertexAttribArray(k)
      g.vertexAttribPointer(k,k===2?2:4,g.FLOAT,false,40,k*16)
      g.vertexAttribDivisor(k,1)
    }
    g.bindVertexArray(null)
  }
  strips(tank,time){
    let n=0
    const buf=this.packets,rows=tank.history
    const age=Math.max(0,time-tank.stamp)
    for(let j=0;j<rows.length;j++){
      const row=rows[j]
      if(!row)continue
      const old=rows[j+1]
      const dt=j/30+age
      for(let k=0;k<ports;k++){
        const i=k*4
        if(!row[i]||row[i]+Math.min(0,row[i+1])*dt-4.905*dt*dt< -1.02)continue
        const adjacent=old?.[i]?old:row
        for(let l=0;l<4;l++){
          buf[n+l]=row[i+l];buf[n+l+4]=adjacent[i+l]
        }
        buf[n+8]=k%sectors;buf[n+9]=dt;n+=10
      }
    }
    return n/10
  }
  draw(renderer,cam,tanks,time){
    const g=this.g,s=this.shader
    let calls=0
    s.use()
    bind(g,7,this.field)
    s.i('liquid',7);s.i('reflected',5);s.i('nm',2);s.i('clouds',5);s.i('shadows',4)
    s.v2('mirror',0,0)
    s.matrix('lightVP',renderer.lightVP);s.matrix('vp',cam.vp);s.v3('eye',cam.eye);s.v3('sun',renderer.sun);s.f('time',time)
    for(const t of tanks)if(t?.exposed){
      s.v4('tank',t.x,t.z,radius,t.level)
      if(t.wet>.001){
        s.i('stream',0)
        g.texSubImage2D(g.TEXTURE_2D,0,0,0,t.width,t.height,g.RGBA,g.FLOAT,t.cells)
        g.bindVertexArray(this.tile)
        g.drawElements(g.TRIANGLES,this.count,g.UNSIGNED_SHORT,0)
        calls++
      }
      if(t.level>.008){
        g.bindVertexArray(null)
        s.i('stream',2)
        g.drawArrays(g.TRIANGLES,0,sectors*9);calls++
      }
      const n=t.history.length?this.strips(t,time):0
      if(n){
        s.i('stream',1)
        g.bindVertexArray(this.fans)
        g.bindBuffer(g.ARRAY_BUFFER,this.buffer)
        g.bufferSubData(g.ARRAY_BUFFER,0,this.packets,0,n*10)
        g.drawArraysInstanced(g.TRIANGLES,0,84,n);calls++
      }
    }
    g.bindVertexArray(null)
    return calls
  }
}
