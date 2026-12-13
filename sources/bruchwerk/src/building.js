import {V,X,Y,Z,Q,TAU} from './math.js'
import {ringSector,boxFaces,solid} from './fracture.js'

// Decorative geometry is authored in the same rest frame as its parent. It
// follows that part through separation, rotation, collision and replay.
export function box(owner,center,size,skin,tint=0xffffff,rotation=null) {
  owner.extras.push({type:'box',center,size,skin,tint,rotation})
}
export function pipe(owner,a,b,r,skin,tint=0xffffff,sides=10,r2=r) {
  owner.extras.push({type:'pipe',a,b,r,r2,skin,tint,sides})
}
export function quad(owner,center,right,up,skin,tint=0xffffff,uv=null) {
  owner.extras.push({type:'quad',center,right,up,skin,tint,uv})
}
export function sphere(owner,center,r,skin,tint=0xffffff,sides=16) {
  owner.extras.push({type:'sphere',center,r,skin,tint,sides})
}
export function rod(owner,a,b,w,h,skin,tint=0xffffff) {
  owner.extras.push({type:'rod',a,b,w,h,skin,tint})
}
export function rail(owner,a,b,h=1.02,skin='yellow') {
  const count=Math.ceil(a.distanceTo(b)/1.82)
  for(let i=0;i<=count;i++){
    const p=a.clone().lerp(b,i/count)
    pipe(owner,p,p.clone().addScaledVector(Y,h),.033,skin,0xffffff,6)
    box(owner,p.clone().addScaledVector(Y,.062),V(.11,.12,.11),'dark')
  }
  for(const height of [.49*h,h])pipe(owner,a.clone().addScaledVector(Y,height),b.clone().addScaledVector(Y,height),.035,skin,0xffffff,7)
  rod(owner,a.clone().addScaledVector(Y,.085),b.clone().addScaledVector(Y,.085),.036,.14,skin)
}
export function ladder(p,o,x,y,z,len,w=.46,skin='yellow') {
  const right=V(o.z,0,-o.x)
  const base=V(x,y,z),d=base.clone().addScaledVector(Y,len)
  for(const s of [-1,1]){
    const f=base.clone().addScaledVector(right,s*w*.5)
    pipe(p,f,f.clone().addScaledVector(Y,len),.026,skin,0xffffff,7)
    for(const dy of [.14,len-.14]){
      const a=f.clone().addScaledVector(Y,dy)
      pipe(p,a,a.clone().addScaledVector(o,-.21),.029,'dark')
    }
  }
  for(let t=.12;t<len;t+=.285) {
    const a=base.clone().addScaledVector(Y,t).addScaledVector(right,-w*.5)
    pipe(p,a,a.clone().addScaledVector(right,w),.022,skin,0xffffff,6)
  }
}
export function ring(c,{x,z,y,radii,step,thick,n=10,mat='concrete',skin='cement',decorate,base,cap}){
  let lower
  const rows=[]
  for(let k=0;k<radii.length-1;k++){
    const row=[],r=radii[k],r1=radii[k+1]
    for(let i=0;i<n;i++){
      const a=i*TAU/n,b=(i+1)*TAU/n
      const s=ringSector(r,r1,thick,step,a,b)
      const pos=V(x,y+step*(k+.5),z).add(s.center)
      const p=c.add(mat,pos.x,pos.y,pos.z,0,0,0,typeof skin==='function'?skin(k,i):skin,
        {role:'shell',solid:s,manual:true,anchored:y<.01&&k===0})
      p.arc={i,k,n,x,z,r,r1,y:y+step*k,step}
      row.push(p)
      if(lower)c.link(lower[i],p,thick*(r-thick*.5)*Math.sin(TAU/n))
      else if(base)base(p,i,a,b)
      if(cap&&k===radii.length-2)cap(p,i,a,b)
      if(decorate)decorate(p,k,i,a,b,r,r1,y+k*step)
    }
    for(let i=0;i<n;i++)c.link(row[i],row[(i+1)%n],step*thick,false)
    lower=row;rows.push(row)
  }
  return rows
}
export function beam(c,a,b,width,depth,mat='steel',skin='yellow',role='brace'){
  const d=b.clone().sub(a),len=d.length()
  const mid=a.clone().lerp(b,.5)
  d.normalize()
  const side=V().crossVectors(d,Math.abs(d.y)<.98?Y:Z).normalize(),up=V().crossVectors(side,d)
  const shape=solid(boxFaces(V(len,width,depth)).map(f=>({points:f.points.map(v=>V().addScaledVector(d,v.x).addScaledVector(up,v.y).addScaledVector(side,v.z))})))
  return c.add(mat,mid.x,mid.y,mid.z,0,0,0,skin,{solid:shape,manual:true,role})
}

export function car(c,x,y,z,color){
  const p=c.add('steel',x,y+.69,z,1.92,1.38,3.95,'paint',{tint:color,mass:1290,role:'car',free:true,manual:true,anchored:true,custom:true})
  box(p,V(x,y+.568,z),V(1.93,.55,4.12),'paint',color)
  box(p,V(x,y+.868,z),V(1.91,.191,4.05),'paint',color)
  box(p,V(x,y+1.148,z-.17),V(1.75,.56,2.16),'glassDark')
  box(p,V(x,y+1.463,z-.17),V(1.76,.112,2.21),'paint',color)
  for(const s of [-1,1]){
    box(p,V(x,y+.386,z+2.053*s),V(1.876,.18,.146),'dark')
    box(p,V(x,y+.628,z+2.079*s),V(.78,.203,.044),'frame')
    box(p,V(x,y+.421,z+2.14*s),V(.58,.14,.026),'white')
    box(p,V(x+.872*s,y+1.154,z-.16),V(.068,.58,.122),'dark')
    for(const j of [-1,1]){
      const a=V(x+s*.84,y+.365,z+j*1.34)
      pipe(p,a,a.clone().addScaledVector(X,s*.21),.355,'dark',0xffffff,16)
      pipe(p,a,a.clone().addScaledVector(X,s*.225),.202,'zinc',0xffffff,12)
      pipe(p,a,a.clone().addScaledVector(X,s*.24),.106,'frame',0xffffff,8)
      box(p,V(x+s*.74,y+.756,z+2.068*j),V(.36,.148,.073),j===1?'light':'red')
      box(p,V(x+s*.861,y+1.121,z-.17+j*1.04),V(.082,.55,.09),'paint',color)
    }
  }
}
