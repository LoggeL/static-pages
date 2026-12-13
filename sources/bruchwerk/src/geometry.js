import { V,X,Y,Z,C,Q,TAU,clamp,vec } from './math.js'
import { boxFaces,normal } from './fracture.js'

// material = shading family, sRGB multiplier, physical repeat in metres, gain
const skins={
  woodland:[25,0xffffff,1,1],skyline:[26,0xffffff,1,1],
  brook:[24,0xffffff,1,1],enamel:[23,0xffffff,1,1.3],
  ocean:[20,0x327088,1,1],mirror:[20,0x6d91a6,1,1],copper:[20,0xa37e60,1,1],
  factoryWall:[21,0xf7dfc7,1,1],porcelain:[22,0xe3dbc8,1,1],
  concrete:[0,0xfffcf4,3.8,1.31], brick:[1,0xf3dbcc,2.24,1.12],blue:[2,0x5384a0,3.35,1.56],
  rust:[3,0xffc28b,2.4,1.45],cement:[4,0xf6f7fa,4.4,1.13],
  ground:[5,0xe1e7eb,9.3,1.15],core:[6,0xdfd7ca,.81,1.08],brickCore:[6,0xf98152,.74,1.13],
  road:[7,0xd4d8df,7.8,1],soil:[8,0xf5ebdf,8,1.1],
  paint:[9,0xffffff,3.5,1],iron:[9,0x343b44,1.13,1],dark:[9,0x343a3b,2,1],zinc:[9,0xabb6b8,2,1],
  frame:[9,0x24343d,1.8,1],yellow:[9,0xff9f09,1.65,1.11],red:[9,0xb73820,3.8,1.04],white:[9,0xe1dfd2,2,1.03],
  ink:[9,0x293d49,3.3,1],shutter:[9,0x59676c,3,1],plate:[9,0x808689,2,1],
  glass:[10,0x6a8b96,3,1],glassDark:[10,0x365568,3,1],curtain:[10,0x547381,2,1.2],
  light:[11,0xffdc92,1,1.4],beacon:[11,0xff3408,1,1.9],
  hazard:[12,0xffb616,1,1],stripes:[12,0xe85322,1,1],
  sign01:[13,0xffffff,1,1],logo:[13,0xffffff,1,1],warn:[13,0xffffff,1,1],access:[13,0xffffff,1,1],
  sign03:[13,0xffffff,1,1],pinetree:[14,0xffffff,1,1],shrub:[14,0xffffff,1,1],grass:[14,0xffffff,1,1],
  shed:[2,0xaab4b3,5,1.9],oxide:[2,0xd05425,3,1.97],container:[2,0xffffff,2.46,2],
  cliff:[18,0xd1dfe8,6.6,1.3],wood:[19,0xf6daba,2.1,1.36],woodCore:[19,0xffdb9c,1.25,1.77],
  terrain:[15,0xfef1d4,19,1.13],line:[16,0xffcf46,1,1],grit:[6,0xaaa79d,.79,1.24],
  crack:[17,0xffffff,1,1],crane:[9,0xff9f14,3,1.2],skyglass:[10,0x436271,3,.8]
}
const tiles={sign01:[0,0,.5,.5],logo:[0,.5,.5,.75],warn:[.75,.75,1,1],access:[0,.75,.5,.875],sign03:[.5,.75,.75,1],
  pinetree:[.5,0,.75,.5],shrub:[.75,0,1,.5],grass:[.5,.5,1,.75],crack:[0,.875,.5,1]}
const white=0xffffff
const origin=V()

export class MeshBatch {
  constructor(capacity=16384){
    this.buf=new ArrayBuffer(capacity*32)
    this.indices=new Uint32Array(capacity*2)
    this.views()
    this.reset()
  }
  views(){
    this.f=new Float32Array(this.buf)
    this.b=new Uint8Array(this.buf)
    this.s=new Int8Array(this.buf)
    this.u=new Uint16Array(this.buf)
  }
  reset(){
    this.nv=this.ni=0
    this.id=0;this.base=origin;this.variation=1
    this.start=0
  }
  space(nv,ni){
    if((this.nv+nv)*32>this.buf.byteLength){
      const a=new ArrayBuffer(this.buf.byteLength*2)
      new Uint8Array(a).set(this.b)
      this.buf=a;this.views()
    }
    if(this.ni+ni>this.indices.length){
      const idx=new Uint32Array(this.indices.length*2)
      idx.set(this.indices)
      this.indices=idx
    }
  }
  face(points,skin,tint=white,uv=null,normals=null){
    if(points.length<3)return
    const n=normals?normals[0]:normal(points)
    if(n.lengthSq()<.5)return
    const [code,color,scale,gain]=skins[skin]||skins.paint
    const col=C(color),mul=C(tint)
    const value=this.variation*gain*127.5
    const cr=clamp(Math.round(col.r*mul.r*value),0,255)
    const cg=clamp(Math.round(col.g*mul.g*value),0,255)
    const cb=clamp(Math.round(col.b*mul.b*value),0,255)
    const ay=Math.abs(n.y),ax=Math.abs(n.x),az=Math.abs(n.z)
    const axis=ay>ax&&ay>az?1:ax>az?0:2
    const start=this.nv,base=this.base
    this.space(points.length,(points.length-2)*3)
    const {b,s,u,f}=this
    for(let i=0;i<points.length;i++){
      const p=points[i],nor=normals?normals[i]:n,k=this.nv++*8,o=k*4
      f[k]=p.x-base.x;f[k+1]=p.y-base.y;f[k+2]=p.z-base.z
      s[o+12]=Math.round(nor.x*127);s[o+13]=Math.round(nor.y*127);s[o+14]=Math.round(nor.z*127)
      if(uv){f[k+4]=uv[i][0];f[k+5]=uv[i][1]}
      else{
        f[k+4]=(axis===0?p.z:p.x)/scale
        f[k+5]=(axis===1?p.z:-p.y)/scale
      }
      b[o+24]=cr;b[o+25]=cg;b[o+26]=cb;b[o+27]=255
      u[k*2+14]=this.id;u[k*2+15]=code
    }
    for(let i=2;i<points.length;i++){
      this.indices[this.ni++]=start
      this.indices[this.ni++]=start+i-1
      this.indices[this.ni++]=start+i
    }
  }
  box(p,size,skin,tint,rot=null){
    const h=size.clone().multiplyScalar(.5)
    const v=[]
    for(let i=0;i<8;i++){
      const a=V(i&1?h.x:-h.x,i&2?h.y:-h.y,i&4?h.z:-h.z)
      if(rot)a.applyQuaternion(rot)
      v.push(a.add(p))
    }
    for(const f of sides)this.face(f.map(i=>v[i]),skin,tint)
  }
  pipe(a,b,r,r2,skin,tint,sides){
    const d=b.clone().sub(a).normalize()
    const u=V().crossVectors(d,Math.abs(d.y)>.96?X:Y).normalize()
    const v=V().crossVectors(d,u)
    const bottom=[],top=[],normals=[]
    const slope=(r-r2)/Math.max(.0001,a.distanceTo(b))
    for(let i=0;i<sides;i++){
      const theta=i*TAU/sides
      const n=u.clone().multiplyScalar(Math.cos(theta)).addScaledVector(v,Math.sin(theta))
      normals.push(n.clone().addScaledVector(d,slope).normalize())
      bottom.push(a.clone().addScaledVector(n,r))
      top.push(b.clone().addScaledVector(n,r2))
    }
    for(let i=0;i<sides;i++){
      const j=(i+1)%sides
      this.face([bottom[i],bottom[j],top[j],top[i]],skin,tint,null,[normals[i],normals[j],normals[j],normals[i]])
    }
    this.face(bottom.reverse(),skin,tint)
    this.face(top,skin,tint)
  }
  sphere(center,r,skin,tint,n=16){
    let last
    for(let j=0;j<=n/2;j++){
      const b=j*TAU/n-Math.PI/2,row=[]
      for(let i=0;i<n;i++)row.push(V(Math.sin(i*TAU/n)*Math.cos(b),Math.sin(b),Math.cos(i*TAU/n)*Math.cos(b)))
      if(last)for(let i=0;i<n;i++){
        const k=(i+1)%n,normals=[last[i],last[k],row[k],row[i]]
        this.face(normals.map(a=>center.clone().addScaledVector(a,r)),skin,tint,null,normals)
      }
      last=row
    }
  }
  detail(o){
    const {type,center,size,a,b,skin,tint}=o
    if(type==='box')this.box(center,size,skin,tint,o.rotation)
    if(type==='pipe')this.pipe(a,b,o.r,o.r2,skin,tint,o.sides)
    if(type==='sphere')this.sphere(center,o.r,skin,tint,o.sides)
    if(type==='triangle')this.face(o.points,skin,tint)
    if(type==='rod'){
      const d=b.clone().sub(a).normalize(),u=V().crossVectors(d,Math.abs(d.y)>.977?Z:Y).normalize()
      const v=V().crossVectors(u,d)
      const points=[]
      for(let i=0;i<8;i++)points.push((i&1?b:a).clone().addScaledVector(v,(i&2?.5:-.5)*o.h).addScaledVector(u,(i&4?.5:-.5)*o.w))
      for(const f of sides)this.face(f.map(i=>points[i]),skin,tint)
    }
    if(type==='quad'){
      const {right,up}=o
      const points=[[-.5,-.5],[.5,-.5],[.5,.5],[-.5,.5]].map(([x,y])=>center.clone().addScaledVector(right,x).addScaledVector(up,y))
      const [x0,y0,x1,y1]=o.uv||tiles[skin]||[0,0,1,1]
      this.face(points,skin,tint,[[x0,y1],[x1,y1],[x1,y0],[x0,y0]])
    }
  }
  part(p){
    this.id=p.id
    this.base=p.home
    this.variation=p.variation||1
    p.indexStart=this.ni
    if(p.custom){
      // Detailed silhouette supplied by fittings below.
    }else if(p.radius){
      this.base=origin
      this.sphere(origin,p.radius,p.skin,p.tint,p.detail||32)
    }else if(p.faces){
      for(const f of p.faces){
        const material=f.inside?(p.mat==='brick'?'brickCore':p.mat==='concrete'?'core':p.mat==='wood'?'woodCore':'zinc'):p.skin
        this.face(f.points.map(v=>v.clone().add(p.home)),material,p.tint)
      }
    }else this.box(p.home,p.size,p.skin,p.tint)
    if(p.tool)this.base=origin
    this.variation=1
    for(const o of p.extras)this.detail(o)
    p.indexCount=this.ni-p.indexStart
    this.id=0;this.base=origin
  }
}
const sides=[[0,4,6,2],[5,1,3,7],[0,1,5,4],[6,7,3,2],[1,0,2,3],[4,5,7,6]]
export class GpuMesh {
  constructor(gl,batch,dynamic=false){
    this.gl=gl;this.batch=batch;this.dynamic=dynamic
    this.vao=gl.createVertexArray()
    gl.bindVertexArray(this.vao)
    this.vertices=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,this.vertices)
    this.elements=gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.elements)
    const attrib=(n,k,t,norm,offset)=>{gl.enableVertexAttribArray(n);gl.vertexAttribPointer(n,k,t,norm,32,offset)}
    attrib(0,3,gl.FLOAT,false,0)
    attrib(1,3,gl.BYTE,true,12)
    attrib(2,2,gl.FLOAT,false,16)
    attrib(3,3,gl.UNSIGNED_BYTE,true,24)
    attrib(4,2,gl.UNSIGNED_SHORT,false,28)
    this.rewind()
    this.upload()
    gl.bindVertexArray(null)
  }
  rewind(){this.vsize=this.isize=this.vcount=this.icount=0}
  upload(){
    const g=this.gl,b=this.batch
    if(b.nv===this.vcount&&b.ni===this.icount)return
    g.bindVertexArray(this.vao)
    g.bindBuffer(g.ARRAY_BUFFER,this.vertices)
    if(b.nv*32>this.vsize){
      this.vsize=this.dynamic?b.buf.byteLength:b.nv*32
      g.bufferData(g.ARRAY_BUFFER,this.vsize,this.dynamic?g.DYNAMIC_DRAW:g.STATIC_DRAW)
      this.vcount=0
    }
    g.bufferSubData(g.ARRAY_BUFFER,this.vcount*32,b.b,this.vcount*32,(b.nv-this.vcount)*32)
    if(b.ni>this.isize){
      this.isize=this.dynamic?b.indices.length:b.ni
      g.bufferData(g.ELEMENT_ARRAY_BUFFER,this.isize*4,this.dynamic?g.DYNAMIC_DRAW:g.STATIC_DRAW)
      this.icount=0
    }
    g.bufferSubData(g.ELEMENT_ARRAY_BUFFER,this.icount*4,b.indices,this.icount,b.ni-this.icount)
    this.vcount=b.nv;this.icount=b.ni
  }
  draw(){
    const gl=this.gl
    gl.bindVertexArray(this.vao)
    gl.drawElements(gl.TRIANGLES,this.icount,gl.UNSIGNED_INT,0)
  }
  destroy(){
    const gl=this.gl
    gl.deleteBuffer(this.vertices);gl.deleteBuffer(this.elements);gl.deleteVertexArray(this.vao)
  }
}
