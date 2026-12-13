import { V,clamp } from './math.js'

// Load path model: a scalar vertical displacement at each intact part.
// Horizontal interfaces carry shear. Bed joints carry compression or tension.
// The sparse grounded graph Laplacian is solved with preconditioned CG after
// changes in topology. Unsupported components pass to the rigid-body solver.
class LoadGroup {
  constructor({parts,links}) {
    this.parts=parts
    this.edges=[]
    this.alive=parts.length
    this.dirty=false
    this.delay=0
    this.maxStress=0
    const n=parts.length
    let node=0
    for(const p of parts){
      p.node=node++
      p.loadGroup=this
      p.fixed=true
      p.anchor=p.anchored??(p.pos.y+p.min.y<.012)
      p.stress=0
      p.edges=[]
      p.lo=p.home.clone().add(p.min)
      p.hi=p.home.clone().add(p.max)
    }
    for(const {a,b,area,vertical} of links)this.bond(a,b,area,vertical)
    for(let i=0;i<n;i++){
      const a=parts[i];if(a.manual)continue
      for(let j=i+1;j<n;j++){
        const b=parts[j];if(b.manual)continue
        const dx=Math.min(a.hi.x,b.hi.x)-Math.max(a.lo.x,b.lo.x)
        const dy=Math.min(a.hi.y,b.hi.y)-Math.max(a.lo.y,b.lo.y)
        const dz=Math.min(a.hi.z,b.hi.z)-Math.max(a.lo.z,b.lo.z)
        if(Math.min(dx,dy,dz)<-.026)continue
        if(dy<=.022&&dx>.018&&dz>.018)this.bond(a,b,dx*dz,true)
        else if(dx<=.022&&dy>.018&&dz>.018)this.bond(a,b,dy*dz,false)
        else if(dz<=.022&&dy>.018&&dx>.018)this.bond(a,b,dx*dy,false)
      }
    }
    for(const key of ['diag','u','r','z','v','av'])this[key]=new Float64Array(n)
    this.seen=new Uint8Array(n)
    this.solve(true)
    this.initialStress=this.maxStress
  }
  bond(a,b,area,vertical){
    if(vertical&&a.home.y>b.home.y)[a,b]=[b,a]
    const distance=Math.max(.15,a.home.distanceTo(b.home))
    const stiffness=2*a.stiff*b.stiff/(a.stiff+b.stiff)
    const factor=Math.min(a.jointFactor||1,b.jointFactor||1)
    const edge={a,b,area,vertical,dead:false,load:0,ratio:0,
      k:area*stiffness*(vertical?1:.24)*factor/distance,
      pos:area*Math.min(vertical?a.crush:a.shear,vertical?b.crush:b.shear)*factor,
      neg:area*Math.min(vertical?a.tear:a.shear,vertical?b.tear:b.shear)*factor}
    a.edges.push(edge);b.edges.push(edge)
    this.edges.push(edge)
  }
  release(p) {
    if(!p.fixed)return
    p.fixed=false;p.stress=0
    this.alive--
    for(const e of p.edges)e.dead=true
    this.dirty=true
  }
  components(){
    const {parts,seen}=this
    seen.fill(0)
    const free=[]
    for(const p of parts)if(p.fixed&&!seen[p.node]){
      let anchored=false
      const group=[p]
      seen[p.node]=1
      for(let j=0;j<group.length;j++){
        const cur=group[j]
        if(cur.anchor)anchored=true
        for(const e of cur.edges){
          if(e.dead)continue
          const t=e.a===cur?e.b:e.a
          if(!seen[t.node]){group.push(t);seen[t.node]=1}
        }
      }
      if(!anchored)free.push(group)
    }
    return free
  }
  solve(initial=false) {
    const {parts,edges,diag,u,r,z,v,av}=this
    const n=parts.length
    this.dirty=false
    diag.fill(0);r.fill(0);u.fill(0)
    for(const p of parts)if(p.fixed){
      p.stress=0
      if(!p.anchor)r[p.node]=p.mass*9.81
    }
    const active=[]
    for(const e of edges)if(!e.dead){
      const {a,b}=e
      e.strength=Math.max(.045,1-.87*Math.max(a.damage,b.damage))
      e.mod=e.k*e.strength
      if(!a.anchor)diag[a.node]+=e.mod
      if(!b.anchor)diag[b.node]+=e.mod
      if(!a.anchor&&!b.anchor)active.push(e)
    }
    let rz=0
    for(let i=0;i<n;i++){
      z[i]=v[i]=diag[i]?r[i]/diag[i]:0
      rz+=v[i]*r[i]
    }
    const eps=rz*1e-10
    for(let it=0;it<100&&rz>eps;it++){
      for(let i=0;i<n;i++)av[i]=diag[i]*v[i]
      for(const e of active){
        const i=e.a.node,j=e.b.node
        av[i]-=e.mod*v[j];av[j]-=e.mod*v[i]
      }
      let den=0
      for(let i=0;i<n;i++)den+=av[i]*v[i]
      if(den<=1e-16)break
      const alpha=rz/den
      let next=0
      for(let i=0;i<n;i++){
        u[i]+=alpha*v[i]
        r[i]-=alpha*av[i]
        z[i]=diag[i]?r[i]/diag[i]:0
        next+=r[i]*z[i]
      }
      const beta=next/rz
      for(let i=0;i<n;i++)v[i]=z[i]+beta*v[i]
      rz=next
    }
    this.maxStress=0
    const broken=[]
    for(const e of edges)if(!e.dead){
      const {a,b}=e
      const load=(u[b.node]-u[a.node])*e.mod
      if(initial){
        // Commissioned structure must carry its own dead weight. Size the joint
        // once, never raise its rating as damage redistributes that load.
        if(e.vertical){
          e.pos=Math.max(e.pos,load*1.36)
          e.neg=Math.max(e.neg,-load*1.36)
        }else e.pos=e.neg=Math.max(e.pos,Math.abs(load)*1.38)
        e.initial=load
      }
      const limit=(load>0?e.pos:e.neg)*e.strength
      const ratio=Math.abs(load)/limit
      e.ratio=ratio;e.load=load
      a.stress=Math.max(a.stress,ratio)
      b.stress=Math.max(b.stress,ratio)
      this.maxStress=Math.max(this.maxStress,ratio)
      if(ratio>1&&!initial)broken.push(e)
    }
    return broken
  }
  tick(dt,fall,snap,immediate=false) {
    this.delay-=dt
    if(!this.dirty||(!immediate&&this.delay>0))return false
    const groups=this.components()
    for(const group of groups){
      for(const p of group){
        for(const e of p.edges)if(!e.dead)e.internal=true
        this.release(p)
      }
      fall(group)
    }
    const overloaded=this.solve()
    if(overloaded.length){
      overloaded.sort((a,b)=>b.ratio-a.ratio)
      const n=Math.min(28,overloaded.length)
      for(let i=0;i<n;i++){
        const e=overloaded[i]
        e.dead=true
        if(i<3)snap(e)
      }
      this.dirty=true
      this.delay=clamp(.17/overloaded[0].ratio,.033,.115)
    }else this.delay=.047
    return true
  }
}

// A zone is an independent load path (it can span several buildings).
// Rigid bodies still share one collision world across the whole site.
export class Structure {
  constructor({parts,links}){
    const map=new Map()
    for(const p of parts){
      if(!map.has(p.zone))map.set(p.zone,{parts:[],links:[]})
      map.get(p.zone).parts.push(p)
    }
    for(const link of links){
      if(link.a.zone!==link.b.zone)throw Error('Verbindung außerhalb der Tragstruktur')
      map.get(link.a.zone).links.push(link)
    }
    this.groups=Array.from(map.values(),spec=>new LoadGroup(spec))
    this.parts=parts
    this.edges=this.groups.flatMap(g=>g.edges)
    this.initialStress=this.maxStress
  }
  get dirty(){return this.groups.some(g=>g.dirty)}
  get alive(){return this.groups.reduce((n,g)=>n+g.alive,0)}
  get maxStress(){return Math.max(0,...this.groups.map(g=>g.maxStress))}
  components(){return this.groups.flatMap(g=>g.components())}
  release(p){p.loadGroup.release(p)}
  tick(dt,fall,snap,immediate=false){
    let changed=false
    for(const group of this.groups)if(group.dirty||group.delay>0){
      if(group.tick(dt,fall,snap,immediate))changed=true
    }
    return changed
  }
}
