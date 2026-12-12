// A parametric skin modeller. Continuous rings are shared by all sections,
// including pieces whose vertices fall between moving joints.
import * as T from 'three'
import {mix, clamp, TAU, v3, geometry, col} from './math.js'

export function spline(path,t) {
  t=clamp(t,0,path.length-1)
  const i=Math.min(Math.floor(t),path.length-2)
  const a=path[Math.max(0,i-1)], b=path[i], c=path[i+1], d=path[Math.min(path.length-1,i+2)]
  const f=t-i, f2=f*f, f3=f*f2
  return b.map((val,k)=>val+.5*((c[k]-a[k])*f+(2*a[k]-5*val+4*c[k]-d[k])*f2+(-a[k]+3*val-3*c[k]+d[k])*f3))
}
const axis=v3(1,0,0), up=v3(0,1,0)
const colors=new Map()
function getColor(c){
  if(c.isColor)return c
  if(!colors.has(c))colors.set(c,col(c))
  return colors.get(c)
}
export class Sculpt {
  constructor(seed){
    this.p=[];this.c=[];this.indices=[];this.bones=[];this.weights=[]
    this.joints=[];this.byName={};this.seed=seed
  }
  joint(name,x,y,z,parent=null){
    const id=this.joints.length
    this.joints.push({name,x,y,z,parent})
    this.byName[name]=id
    return id
  }
  point(x,y,z,paint,skin,side,top,t){
    this.p.push(x,y,z)
    const color=getColor(typeof paint==='function'?paint(x,y,z,side,top,t):paint)
    this.c.push(color.r,color.g,color.b)
    const w=typeof skin==='function'?skin(x,y,z,side,top,t):skin
    if(typeof w==='number'){
      this.bones.push(w,0,0,0);this.weights.push(1,0,0,0)
    }else{
      const k=clamp(w[2])
      this.bones.push(w[0],w[1],0,0);this.weights.push(1-k,k,0,0)
    }
  }
  join(base,n,rev=false){
    for(let i=0;i<n;i++){
      const a=base+i,b=base+(i+1)%n
      if(rev)this.indices.push(a,a+n,b,b,a+n,b+n)
      else this.indices.push(a,b,a+n,b,b+n,a+n)
    }
  }
  loft(path,paint,skin,n=12,steps=2,basis='curve',warp=null){
    const count=(path.length-1)*steps, u=v3(),v=v3(),center=v3()
    for(let j=0;j<=count;j++) {
      const t=j/steps,[x,y,z,rx,ry]=spline(path,t)
      if(basis==='curve'){
        const t0=spline(path,t-.02),t1=spline(path,t+.02)
        const d=v3(t1[0]-t0[0],t1[1]-t0[1],t1[2]-t0[2]).normalize()
        u.copy(Math.abs(d.x)<.96?axis:up)
        u.addScaledVector(d,-u.dot(d)).normalize()
        v.crossVectors(d,u)
      }else if(basis==='z'){u.set(1,0,0);v.set(0,1,0)}
      else if(basis==='down'){u.set(1,0,0);v.set(0,0,1)}
      else if(basis==='up'){u.set(1,0,0);v.set(0,0,-1)}
      else {u.copy(basis[0]);v.copy(basis[1])}
      u.multiplyScalar(Math.max(.0008,rx));v.multiplyScalar(Math.max(.0008,ry??rx))
      const base=this.p.length/3
      for(let i=0;i<n;i++){
        const a=i*TAU/n,s=Math.cos(a),q=Math.sin(a)
        center.set(x,y,z).addScaledVector(u,s).addScaledVector(v,q)
        if(warp)warp(center,s,q,j/count)
        this.point(center.x,center.y,center.z,paint,skin,s,q,j/count)
      }
      if(j)this.join(base-n,n)
    }
    return this
  }
  oval(x,y,z,w,h,l,paint,skin,n=12,steps=8,tilt=0){
    const path=[]
    for(let i=0;i<=steps;i++){
      const a=Math.PI*(i/steps-.5),f=Math.cos(a)
      path.push([x,y+tilt*Math.sin(a),z+l*Math.sin(a),w*f,h*f])
    }
    return this.loft(path,paint,skin,n,1,'z')
  }
  thorn(start,end,r,paint,skin,bend=[0,0,0],n=8){
    const a=([...start]),b=([...end])
    return this.loft([
      [...a,r,r],
      [mix(a[0],b[0],.38)+bend[0],mix(a[1],b[1],.38)+bend[1],mix(a[2],b[2],.38)+bend[2],r*.72,r*.74],
      [...b,0,0]
    ],paint,skin,n,2)
  }
  finish(){
    const geo=geometry(this.p,this.c,this.indices)
    geo.setAttribute('skinIndex',new T.Uint16BufferAttribute(this.bones,4))
    geo.setAttribute('skinWeight',new T.Float32BufferAttribute(this.weights,4))
    geo.computeBoundingSphere()
    return {geo,joints:this.joints}
  }
}

export function instance(sculpt,material){
  const mesh=new T.SkinnedMesh(sculpt.geo,material)
  const bones=[],rig={}
  for(const {name,x,y,z,parent} of sculpt.joints){
    const b=new T.Bone()
    b.name=name;b.position.set(x,y,z)
    if(parent===null)mesh.add(b)
    else{
      const p=sculpt.joints[parent]
      b.position.sub(v3(p.x,p.y,p.z))
      bones[parent].add(b)
    }
    bones.push(b);rig[name]=b
  }
  mesh.bind(new T.Skeleton(bones))
  mesh.castShadow=mesh.receiveShadow=true
  mesh.boundingSphere=sculpt.geo.boundingSphere.clone()
  mesh.boundingSphere.radius*=1.24
  return {mesh,rig}
}
