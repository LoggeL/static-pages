export function V(x=0,y=0,z=0){return new Vector3(x,y,z)}
export function Q(){return new Quaternion()}
export function C(c){return new Color(c)}

export const TAU = Math.PI*2
export const clamp = (n,min=0,max=1) => Math.min(max,Math.max(min,n))
export const mix = (a,b,t) => a+(b-a)*t
export const damp = (a,b,lambda,dt) => mix(a,b,1-Math.exp(-lambda*dt))
export const vec = v => V(v.x,v.y,v.z)
export const quat = q => Q().copy(q)
export const pad = x => String(x).padStart(2,'0')
export function rng(seed) {
  return () => {
    seed |= 0
    seed = seed + 0x6D2B79F5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}
export function randomV(r,scale=1) {
  return V(r()*2-1, r()*2-1, r()*2-1).multiplyScalar(scale)
}
export function hash(n) {
  n = Math.imul(n^(n>>>16), 0x7feb352d)
  n = Math.imul(n^(n>>>15), 0x846ca68b)
  return ((n^(n>>>16))>>>0)/4294967296
}

export class Vector3 {
  constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this}
  clone(){return V(this.x,this.y,this.z)}
  copy(v){return this.set(v.x,v.y,v.z)}
  add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this}
  addScaledVector(v,k){this.x+=v.x*k;this.y+=v.y*k;this.z+=v.z*k;return this}
  sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this}
  subVectors(a,b){return this.set(a.x-b.x,a.y-b.y,a.z-b.z)}
  multiplyScalar(k){this.x*=k;this.y*=k;this.z*=k;return this}
  divideScalar(k){return this.multiplyScalar(1/k)}
  multiply(v){this.x*=v.x;this.y*=v.y;this.z*=v.z;return this}
  min(v){return this.set(Math.min(this.x,v.x),Math.min(this.y,v.y),Math.min(this.z,v.z))}
  max(v){return this.set(Math.max(this.x,v.x),Math.max(this.y,v.y),Math.max(this.z,v.z))}
  clamp(lo,hi){return this.min(hi).max(lo)}
  negate(){return this.multiplyScalar(-1)}
  lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z}
  length(){return Math.sqrt(this.lengthSq())}
  normalize(){return this.divideScalar(this.length()||1)}
  setLength(k){return this.normalize().multiplyScalar(k)}
  distanceToSquared(v){const x=this.x-v.x,y=this.y-v.y,z=this.z-v.z;return x*x+y*y+z*z}
  distanceTo(v){return Math.sqrt(this.distanceToSquared(v))}
  dot(v){return this.x*v.x+this.y*v.y+this.z*v.z}
  cross(v){return this.crossVectors(this,v)}
  crossVectors(a,b){return this.set(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x)}
  lerp(v,k){this.x+=(v.x-this.x)*k;this.y+=(v.y-this.y)*k;this.z+=(v.z-this.z)*k;return this}
  applyQuaternion(q){
    const ax=2*(q.y*this.z-q.z*this.y), ay=2*(q.z*this.x-q.x*this.z), az=2*(q.x*this.y-q.y*this.x)
    return this.set(this.x+q.w*ax+q.y*az-q.z*ay,this.y+q.w*ay+q.z*ax-q.x*az,this.z+q.w*az+q.x*ay-q.y*ax)
  }
  toArray(a=[],i=0){a[i]=this.x;a[i+1]=this.y;a[i+2]=this.z;return a}
  fromArray(a,i=0){return this.set(a[i],a[i+1],a[i+2])}
}
export class Quaternion {
  constructor(x=0,y=0,z=0,w=1){this.x=x;this.y=y;this.z=z;this.w=w}
  set(x,y,z,w){this.x=x;this.y=y;this.z=z;this.w=w;return this}
  clone(){return Q().copy(this)}
  copy(q){return this.set(q.x,q.y,q.z,q.w)}
  invert(){return this.set(-this.x,-this.y,-this.z,this.w)}
  setFromAxisAngle(v,angle){const s=Math.sin(angle*.5);return this.set(v.x*s,v.y*s,v.z*s,Math.cos(angle*.5))}
  multiply(b){
    const {x,y,z,w}=this
    return this.set(x*b.w+w*b.x+y*b.z-z*b.y,y*b.w+w*b.y+z*b.x-x*b.z,z*b.w+w*b.z+x*b.y-y*b.x,w*b.w-x*b.x-y*b.y-z*b.z)
  }
  normalize(){
    const d=Math.sqrt(this.x*this.x+this.y*this.y+this.z*this.z+this.w*this.w)||1
    return this.set(this.x/d,this.y/d,this.z/d,this.w/d)
  }
  toArray(a=[],i=0){a[i]=this.x;a[i+1]=this.y;a[i+2]=this.z;a[i+3]=this.w;return a}
  fromArray(a,i=0){return this.set(a[i],a[i+1],a[i+2],a[i+3])}
}

export class Color {
  constructor(c){
    if(typeof c==='string')c=parseInt(c.replace('#',''),16)
    this.r=(c>>16&255)/255;this.g=(c>>8&255)/255;this.b=(c&255)/255
  }
  multiplyScalar(s){this.r*=s;this.g*=s;this.b*=s;return this}
  toArray(){return [this.r,this.g,this.b]}
}

// Column-major transforms with a right-handed world, +Y up, camera looking down -Z.
export function matrixProduct(a,b){
  const c=new Float32Array(16)
  for(let i=0;i<16;i+=4)for(let j=0;j<4;j++)c[i+j]=a[j]*b[i]+a[j+4]*b[i+1]+a[j+8]*b[i+2]+a[j+12]*b[i+3]
  return c
}
export function cameraFrame(eye,aim,up=Y){
  const back=eye.clone().sub(aim).normalize()
  const right=V().crossVectors(up,back).normalize()
  const vertical=V().crossVectors(back,right)
  const {x:a,y:b,z:c}=right,{x:d,y:e,z:f}=vertical,{x:g,y:h,z:i}=back
  return {eye,back,right,up:vertical,view:new Float32Array([a,d,g,0,b,e,h,0,c,f,i,0,-eye.dot(right),-eye.dot(vertical),-eye.dot(back),1])}
}
export function perspective(frame,fov,aspect,near=.16,far=430){
  const t=Math.tan(fov*.5), k=1/(near-far)
  const projection=new Float32Array([1/(t*aspect),0,0,0,0,1/t,0,0,0,0,(far+near)*k,-1,0,0,2*far*near*k,0])
  return {...frame,near,far,t,aspect,projection,vp:matrixProduct(projection,frame.view)}
}
export function orthographic(frame,half,near,far){
  const k=1/(near-far)
  return matrixProduct(new Float32Array([1/half,0,0,0,0,1/half,0,0,0,0,2*k,0,0,0,(near+far)*k,1]),frame.view)
}
export function project(frame,p){
  const v=p.clone().sub(frame.eye),z=-v.dot(frame.back)
  return V(v.dot(frame.right)/(frame.aspect*frame.t*z),v.dot(frame.up)/(frame.t*z),z)
}
export function unprojectRay(frame,x,y){
  return frame.back.clone().negate().addScaledVector(frame.up,y*frame.t).addScaledVector(frame.right,frame.aspect*x*frame.t).normalize()
}

export const Y=V(0,1,0), X=V(1,0,0), Z=V(0,0,1)
