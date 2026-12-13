import { V,Q,vec,quat } from './math.js'

export const CAPACITY=16384

// The solver never grows memory. These views survive resets and site changes.
export class Kernel {
  constructor(binary) {
    const module=binary instanceof WebAssembly.Module?binary:new WebAssembly.Module(binary)
    this.api=new WebAssembly.Instance(module).exports
    const a=this.api,buf=a.memory.buffer
    this.io=new Float32Array(buf,a.input(),4096)
    this.hits=new Float32Array(buf,a.hits(),12288*10)
    this.state=new Float32Array(buf,a.states(),a.capacity()*a.stride())
    this.stride=a.stride()
    if(a.capacity()!==CAPACITY)throw Error('Physikkern und Renderer haben unterschiedliche Versionen')
    this.reset()
  }
  reset() {
    this.api.reset()
    this.bodies=new Map()
    this.parts=[null]
    this.proxies=0
  }
  add(p) {
    const id=this.parts.length
    if(id>=CAPACITY)throw Error('Bauteilgrenze überschritten')
    this.parts.push(p)
    p.id=id
    p.body=null
    p.offset=V()
    const {size,faces,radius}=p,a=this.io
    a[0]=p.mass;a[1]=p.friction;a[2]=p.bounce
    let made=false
    if(radius) {
      a[3]=radius
      made=this.api.make(id,1)
    }else if(faces){
      const verts=[],indices=[]
      for(const f of faces){
        const ids=f.points.map(point=>{
          let i=verts.findIndex(v=>v.distanceToSquared(point)<1e-10)
          if(i<0){i=verts.length;verts.push(point)}
          return i
        })
        indices.push(ids.length,...ids)
      }
      a[3]=verts.length;a[4]=faces.length
      let k=5
      for(const v of verts){v.toArray(a,k);k+=3}
      a.set(indices,k)
      made=this.api.make(id,2)
      if(!made)this.proxies++
    }
    if(!made){
      a[3]=size.x*.5;a[4]=size.y*.5;a[5]=size.z*.5
      this.api.make(id,0)
    }
    if(p.lift)this.api.buoyancy(id,p.lift)
    if(p.tool)this.api.markTool(id)
    const {x,y,z}=p.pos
    this.api.attach(id,0,x,y,z)
    return p
  }
  retire(p) {
    this.api.removeShape(p.id)
    p.gone=true
    p.body=null
  }
  // Body coordinates are the current center of mass and the common rotation.
  // Reassembling a subset preserves linear and angular velocity at every point.
  assemble(parts,base=null) {
    if(!parts.length)return null
    const mass=parts.reduce((m,p)=>m+p.mass,0),pos=V()
    for(const p of parts)pos.addScaledVector(p.pos,p.mass/mass)
    const rot=quat(parts[0].rot),inv=rot.clone().invert()
    const id=parts[0].id
    const vel=base?this.velocity(base,pos):V(),omega=base?vec(base.omega):V()
    const body={id,parts,mass,pos,rot,vel,omega,sleeping:false}
    this.bodies.set(id,body)
    pos.toArray(this.io,0)
    rot.toArray(this.io,3)
    vel.toArray(this.io,7)
    omega.toArray(this.io,10)
    this.api.beginBody(id)
    for(const p of parts){
      p.body=body
      p.offset.copy(p.pos).sub(pos).applyQuaternion(inv)
      const {x,y,z}=p.offset
      this.api.attach(p.id,id,x,y,z)
    }
    this.api.endBody(id)
    return body
  }
  remove(body){
    if(!body)return
    this.api.stopBody(body.id)
    this.bodies.delete(body.id)
    for(const p of body.parts)p.body=null
  }
  velocity(body,point) {
    return body?vec(body.omega).cross(point.clone().sub(body.pos)).add(body.vel):V()
  }
  impulse(body,impulse,point=body.pos) {
    this.api.impulse(body.id,impulse.x,impulse.y,impulse.z,point.x,point.y,point.z)
    this.read(body)
  }
  wake(pos,radius) { this.api.wakeAt(pos.x,pos.y,pos.z,radius) }
  read(b){
    const s=this.state,i=b.id*this.stride
    if(b.sleeping&&s[i+15])return
    b.sleeping=!!s[i+15]
    b.pos.fromArray(s,i)
    b.rot.fromArray(s,i+3)
    b.vel.fromArray(s,i+7)
    b.omega.fromArray(s,i+10)
    for(const p of b.parts){
      p.pos.copy(p.offset).applyQuaternion(b.rot).add(b.pos)
      p.rot.copy(b.rot)
    }
  }
  step(dt,impact,gravity=9.81){
    const a=this.api
    const n=a.detect()
    if(n&&impact&&impact(n,this.hits,this.parts))a.detect()
    const count=a.contacts()
    a.step(dt,count>1200?5:count>400?7:count>120?10:14,gravity)
    for(const body of this.bodies.values())this.read(body)
  }
  ray(origin,dir,ignoreTools=false){
    const i=this.api.ray(origin.x,origin.y,origin.z,dir.x,dir.y,dir.z,+ignoreTools)
    if(i<0)return null
    const distance=this.io[0]
    return {part:this.parts[i],point:origin.clone().addScaledVector(dir,distance),distance,normal:V().fromArray(this.io,1)}
  }
}
export function piece(pos,size,spec){
  const {density,solid}=spec
  const p={pos,home:pos.clone(),rot:Q(),size,
    min:size.clone().multiplyScalar(-.5),max:size.clone().multiplyScalar(.5),
    volume:size.x*size.y*size.z,friction:.73,bounce:.09,
    extras:[],gone:false,damage:0,generation:0,...spec}
  if(solid){p.size=solid.size;p.faces=solid.faces;p.min=solid.min;p.max=solid.max;p.volume=solid.volume}
  if(!p.mass)p.mass=Math.max(.02,density*p.volume)
  return p
}
