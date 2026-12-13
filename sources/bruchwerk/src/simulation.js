import {createCanal,animateCanal,depart,Shipment} from './canal.js'
import {attachRotors,driveRotor,detachRotor} from './boroughs.js'
import {createTanks} from './tanks.js'
import {Casting} from './foundry.js'
import {Train} from './rail.js'
import {V,X,Y,Z,Q,vec,quat,clamp,mix,rng,randomV} from './math.js'
import {piece,CAPACITY} from './kernel.js'
import {boxFaces,fracture,cleave,closestPoint,projectedRadius} from './fracture.js'
import {createSite,materials} from './sites.js'
import {box,pipe,quad,sphere} from './building.js'
import {Structure} from './structure.js'

export const H=1/90
export const tools=[
  {name:'Abrissbirne',icon:'ball',hint:'Auf eine Wand zielen und klicken. Die Kugel durchschlägt auch mehrere Schichten.'},
  {name:'Druckwelle',icon:'pulse',hint:'Ein Klick erzeugt am Treffpunkt eine Druckwelle in alle Richtungen.'},
  {name:'Fallgewicht',icon:'drop',hint:'Das Gewicht trifft von oben. Drehe die Kamera nach oben, um auf ein Dach zu zielen.'},
  {name:'Magnet',icon:'magnet',hint:'Anklicken oder ziehen. Das Feld reißt Teile heraus, hebt sie an und lässt sie fallen.'},
  {name:'Trennsäge',icon:'saw',hint:'Ziehe eine Schnittlinie durch das Bauwerk. Ein Klick setzt einen kurzen waagerechten Schnitt.'}
]
function toolPart(tool,pos,power,scale){
  const ball=tool===0
  const diameter=(ball?1.19+.77*power:1.75+1.26*power)*scale
  const h=ball?diameter:(1.55+power*.78)*scale
  const r=diameter*.5
  const p=piece(pos,V(diameter,h,diameter),{tool:true,toolIndex:tool,
    radius:ball?r:0,mat:'steel',skin:ball?'iron':'yellow',variation:1,tint:0xffffff,
    mass:(ball?5400+power*10700:13000+power*31000)*scale**3,friction:.59,bounce:ball?.15:.07,
    power,ttl:ball?6.7:5.7,lastImpact:-10,hitCount:0})
  if(ball){
    const v=y=>V(0,y*r,0)
    pipe(p,v(-.135),v(.135),r*1.011,'yellow',0xffffff,40)
    for(const s of [-1,1])pipe(p,v(.155*s),v(.2*s),r*.999,'zinc',0xffffff,40)
    pipe(p,v(.92),v(1.05),r*.33,'iron',0xffffff,24)
    for(let i=0;i<16;i++){
      const point=k=>V(r*.21*Math.sin(k*Math.PI/8),r*(1.17+.21*Math.cos(k*Math.PI/8)),0)
      pipe(p,point(i),point(i+1),r*.069,'iron',0xffffff,8)
    }
  }else{
    for(const s of [-1,1]){
      box(p,V(0,s*h*.42,0),V(diameter+.07,.158*h,diameter+.07),'dark')
      for(const x of [-r*.74,r*.74])box(p,V(x,0,s*r),V(.11,h*.8,.088),'iron')
      quad(p,V(0,0,s*(r+.01)),V(diameter*.66*s,0,0),V(0,.39*h,0),'hazard')
      quad(p,V(s*(r+.01),0,0),V(0,0,-diameter*.85*s),V(0,.43*h,0),'hazard')
    }
    for(const x of [-r*.64,r*.64])pipe(p,V(x,h*.5,0),V(x,h*.61,0),r*.11,'iron')
  }
  return p
}

export class Simulation {
  constructor(kernel,{onPiece=()=>{},onEffect=()=>{},onChange=()=>{}}={}){
    this.k=kernel
    this.onPiece=onPiece
    this.emit=onEffect
    this.onChange=onChange
    this.handleHits=this.hits.bind(this)
  }
  load(index){
    this.index=index
    this.k.reset()
    this.random=rng(784+index)
    const blueprint=createSite(index)
    this.site=blueprint.site
    this.lots=blueprint.lots||[]
    this.pendingLots=[]
    this.cityTick=0
    this.scale=this.site.scale||1
    this.range=this.site.range||32
    this.graph=new Structure(blueprint)
    this.parts=blueprint.parts
    for(const p of this.parts)this.add(p)
    this.splitSinceAction=0
    this.grains=this.parts.filter(p=>p.grain)
    this.gates=this.parts.filter(p=>p.gate)
    this.water=null
    this.canal=this.site.city?createCanal(this.k):null
    this.shipment=this.site.voyage?new Shipment(this):null
    if(this.site.water){
      const a=this.k.api,buf=a.memory.buffer
      a.waterReset(this.site.water,this.site.surge?3:this.site.stages||1)
      const [width,height,first,second,dx,half,gap,stages,streams]=new Float32Array(buf,a.waterLayout(),10)
      this.water={width,height,first,second,dx,half,gap,stages,streams,
        surge:this.site.surge,splashes:this.site.surge?new Float32Array(buf,a.splashes(),64):null,
        cells:new Float32Array(buf,a.waterData(),width*height*4),
        jets:new Float32Array(buf,a.jetData(),width*stages*streams*4),
        report:new Float32Array(buf,a.waterReport(),16),percent:0,middle:0,escaped:0}
    }
    this.initialMass=this.parts.reduce((s,p)=>s+(p.cargo||p.free||p.machine?0:p.mass),0)
    this.cable=null
    for(const p of this.parts)if(p.free||p.cargo){
      this.graph.release(p)
      if(!p.wheel&&!p.vat&&!p.rotor)this.k.assemble(p.axles?[p,...p.axles]:[p])
      if(p.cargo){
        const hook=this.parts.find(p=>p.hook)
        const top=hook.pos.clone().addScaledVector(Y,-.46)
        const bottom=p.pos.clone().addScaledVector(Y,1.54)
        const length=top.distanceTo(bottom)
        const rope=piece(top.clone().lerp(bottom,.5),V(.063,length,.063),{tool:true,skin:'dark',mass:1,variation:1,friction:0,bounce:0})
        this.add(rope)
        this.k.api.removeShape(rope.id)
        this.cable={top,bottom,hook,cargo:p,rope,length}
      }
    }
    this.rotors=this.site.city?attachRotors(this):[]
    this.cast=this.site.casting?new Casting(this):null
    this.train=this.site.rail?new Train(this):null
    this.k.api.sync()
    this.tanks=this.site.city?createTanks(this):[]
    this.removed=0;this.progress=0;this.detached=0;this.shards=0
    this.time=0;this.actions=0;this.lastAction=-10;this.lastBreak=-10
    this.objects=[];this.toolPool=[];this.fields=[];this.batch=0;this.wave=0
    this.changed=false;this.revision=0;this.freeze=false
    this.strikes=new Map()
    this.budget=0;this.totalGlass=0;this.hardHits=0
    return this
  }
  add(p){
    this.k.add(p)
    this.onPiece(p)
    return p
  }
  effect(kind,point,power,mat='concrete',dir=Y,extra={}){
    this.emit({kind,point:vec(point),power,dir:vec(dir),mat,time:this.time,...extra})
  }
  act(tool,hit,direction,power=1,options={}){
    if(!hit||!hit.point||!Number.isFinite(hit.point.x+hit.point.y+hit.point.z))return false
    const point=hit.point.clone(),dir=direction.clone().normalize()
    if(Math.hypot(point.x,point.z)>this.range||point.y>Math.max(40,this.site.height+12)||point.y<-.2)return false
    if(this.k.parts.length>CAPACITY-12)return false
    const p=clamp(power,.08,1.3)
    this.actions++
    this.lastAction=this.time
    this.batch++
    this.wave=0
    this.budget=15
    this.splitSinceAction=0
    this.strikes.clear()
    if(hit.part?.mooring?.hull.fixed){
      depart(this,hit.part.mooring)
    }else if(hit.part?.trip?.fixed){
      const rock=hit.part.trip
      this.release(rock)
      this.k.assemble([rock])
      this.effect('gate',hit.part.pos,1.3,'steel')
      this.effect('spark',hit.part.pos,.86,'steel')
    }else if(hit.part?.drive){
      this.cast.turn(this,hit.part.drive)
    }else if(hit.part?.gate&&hit.part.fixed){
      this.openGate(hit.part)
    }else if(tool===0||tool===2){
      const center=point.clone()
      let v
      if(tool===0){
        const dist=clamp((hit.distance||20)*.69,1.4,8.5),speed=21+19*p
        center.addScaledVector(dir,-dist)
        center.y+=4.905*(dist/speed)**2
        v=dir.clone().multiplyScalar(speed)
      }else{
        let y=point.y
        for(const a of this.parts)if(a.fixed&&Math.abs(a.pos.x-point.x)<a.size.x/2+1&&Math.abs(a.pos.z-point.z)<a.size.z/2+1)y=Math.max(y,a.hi.y)
        center.y=y+6.85+p*4
        v=V(0,-6.7-p*5.7,0)
      }
      // IDs index immutable GPU geometry. Reuse an expired tool only when
      // its shape and inertia match, keeping long free builds bounded.
      const index=this.toolPool.findIndex(o=>o.toolIndex===tool&&o.power===p)
      const t=index<0?toolPart(tool,center,p,tool===0&&this.site.ballScale||this.scale):this.toolPool.splice(index,1)[0]
      center.y=Math.max(t.size.y*.5+.03,center.y)
      t.home.copy(center)
      if(index<0)this.add(t)
      else{
        t.pos.copy(center);t.rot.set(0,0,0,1);t.gone=false
        t.hitCount=0;t.lastImpact=-10;t.ttl=tool===0?6.7:5.7
      }
      const b=this.k.assemble([t])
      this.k.impulse(b,v.multiplyScalar(t.mass))
      if(tool===0)this.k.impulse(b,V(.22*t.mass,0,.22*t.mass),center.clone().addScaledVector(Y,.72))
      this.objects.push(t)
      if(this.objects.length>6)this.expire(this.objects.shift())
      this.effect(tool===0?'swing':'drop',point,p,'steel',dir,{center})
    }else if(tool===1){
      const pt=point.clone().addScaledVector(dir,.28)
      this.effect('wave',pt,p,'concrete',hit.normal||Y)
      this.pressure(pt,(2.78+p*3.35)*this.scale,1.35+1.48*p,dir,'wave')
    }else if(tool===3){
      const target=point.clone().addScaledVector(dir,-1.7)
      target.y+=2.6+p*1.54
      this.fields.push({target,point,age:0,power:p,dir})
      this.effect('field',point,p,'steel',dir,{target})
      this.pressure(point,(2.2+p*2.85)*this.scale,1.1+1.22*p,dir,'field')
    }else this.cut(point,dir,p,{...options,centered:hit.air})
    if(this.actions===1&&this.shipment?.hull.fixed)depart(this,this.shipment.hull.mooring)
    this.changed=true
    this.cascade(true)
    this.k.api.sync()
    this.revision++
    this.onChange()
    return true
  }
  openGate(p){
    if(!p.fixed)return
    this.release(p)
    this.k.assemble([p])
    p.open=true
    this.effect('snap',p.pos,1,'steel')
    this.effect('spark',p.pos,.74,'steel')
    this.effect('gate',p.pos,1,'steel')
    this.k.wake(p.pos,7.21)
  }
  slides(){
    for(const p of this.gates)if(p.open){
      const remaining=p.home.z-3.85-p.pos.z
      const speed=clamp(remaining/H,-8.6,0)
      this.k.api.motor(p.id,0,0,speed)
      if(Math.abs(speed)<.001)p.open=false
    }
  }
  drag(target){
    const f=this.fields.at(-1)
    if(!f||f.age>1.92)return
    f.target.copy(target)
    const r=this.range*.96
    f.target.x=clamp(f.target.x,-r,r)
    f.target.z=clamp(f.target.z,-r,r)
    f.target.y=clamp(f.target.y+3,1.3,Math.max(25,this.site.height+6))
  }
  expire(p){
    if(p.gone)return
    this.k.wake(p.pos,3.8)
    this.k.remove(p.body)
    this.k.retire(p)
    this.toolPool.push(p)
    this.revision++
  }
  release(p){
    if(!p.fixed)return false
    this.graph.release(p)
    this.removed+=p.mass
    if(p.lot){p.lot.removed+=p.mass;this.pendingLots.push(p)}
    this.detached++
    this.wave++
    this.progress=clamp(this.removed/this.initialMass)*100
    this.lastBreak=this.time
    this.changed=true
    return true
  }
  // A free-standing building can still balance on severed columns. Only
  // count individual parts once their volume breaks or leaves its old seat.
  scoreLots(){
    const a=this.pendingLots
    let n=0
    for(const p of a){
      const dx=p.pos.x-p.home.x,dz=p.pos.z-p.home.z,lot=p.lot
      const displaced=dx*dx+dz*dz>Math.max(3,lot.w*lot.d*.039)
      const fallen=p.home.y-p.pos.y>clamp(p.home.y*.32,.47,4.5)
      if(p.gone||fallen||displaced)lot.cleared+=p.mass
      else a[n++]=p
    }
    a.length=n
  }
  // Extract a struck component from a moving compound without resetting the
  // momentum of its neighbours. Each remaining connected island gets a body.
  separate(p){
    const b=p.body
    if(!b){this.release(p);return null}
    this.k.remove(b)
    if(b.parts.length>1){
      const set=new Set(b.parts)
      set.delete(p)
      for(const start of set){
        const component=[start];set.delete(start)
        for(let i=0;i<component.length;i++){
          const cur=component[i]
          for(const e of cur.edges){
            if(!e.internal)continue
            const other=e.a===cur?e.b:e.a
            if(set.delete(other))component.push(other)
          }
        }
        this.k.assemble(component,b)
      }
    }
    return b
  }
  // Detachment preserves the shape. Fracture replaces the convex volume
  // with exact clipped cells in the material's original texture coordinates.
  breakPart(p,point,energy=1,mode='crack',plane=null){
    if(p.tool||p.gone||p.grain||p.train||p.machine)return []
    if(p.rotor&&!p.rotor.free)detachRotor(this.k,p.rotor)
    if(p.domino&&!plane&&p.body)return [p.body]
    if(p.gate){this.openGate(p);return []}
    if(p.body?.parts.length===1&&mode==='detach')return [p.body]
    const base=this.separate(p)
    const dir=point.clone().sub(p.pos)
    const glass=p.mat==='glass',crush=mode==='crush'
    if(!p.generation)this.k.wake(p.pos,Math.max(1.8,p.size.length()*.75))
    const local=dir.applyQuaternion(p.rot.clone().invert())
    const awake=this.k.bodies.size-this.k.api.asleep()
    const detail=plane||this.site.stages===2&&this.splitSinceAction<46||
      this.site.stages!==2&&(!this.site.city||this.splitSinceAction<(awake>390?36:116))
    const canSplit=detail&&this.k.parts.length<CAPACITY-260&&this.budget>0&&this.shards<(this.site.city?3500:plane?1550:920)
      &&(!p.generation||(plane||crush&&p.kerf)&&p.generation<2)&&p.volume>.045
    let cells=null
    if(plane&&canSplit&&!glass){
      const n=plane.clone().applyQuaternion(p.rot.clone().invert())
      const split=cleave(p.faces||boxFaces(p.size),n,local)
      if(split.length===2&&split.every(s=>s.volume>p.volume*.019))cells=split
    }
    if(!cells&&(mode==='crack'||crush)&&canSplit&&!glass&&p.mat!=='plate'){
      const count=crush?4:clamp(Math.round(2.5+energy+p.volume*.48),3,8)
      cells=fracture(p,local,count,this.random)
      if(cells.length<2)cells=null
    }
    const bodies=[]
    if(glass){
      this.k.retire(p)
      this.totalGlass++
      this.effect('glass',p.pos,clamp(energy,.45,1.55),p.mat,Y,{size:p.size,rot:quat(p.rot),vel:base?vec(base.vel):V()})
    }else if(cells){
      this.budget--
      this.k.retire(p)
      this.shards+=cells.length
      this.splitSinceAction+=cells.length
      const children=[]
      for(const s of cells){
        const pos=s.center.clone().applyQuaternion(p.rot).add(p.pos)
        const child=piece(pos,s.size,{...materials[p.mat],solid:s,mat:p.mat,skin:p.skin,tint:p.tint,
          variation:p.variation,generation:p.generation+1,source:p.source||p,kerf:!!plane,
          mass:p.mass*s.volume/p.volume})
        child.home=p.home.clone().add(s.center)
        child.rot.copy(p.rot)
        children.push(child)
      }
      // Large fittings follow the nearest fragment. Mullions and fine trim
      // instead become the short-lived splinters in the impact emitter.
      for(const detail of p.extras){
        if(!plane&&p.mat!=='steel')continue
        const point=detail.center||detail.a
        if(!point)continue
        let child=children[0]
        for(const q of children)if(q.home.distanceToSquared(point)<child.home.distanceToSquared(point))child=q
        child.extras.push(detail)
      }
      for(const child of children){
        this.add(child)
        const b=this.k.assemble([child],base)
        bodies.push(b)
      }
      this.effect('crack',point,clamp(energy*.67,.33,1.42),p.mat)
    }else{
      const body=this.k.assemble([p],base)
      bodies.push(body)
      if(!p.generation&&energy>.4)this.effect('chip',point,clamp(.45*energy,.16,1),p.mat)
    }
    this.revision++
    return bodies
  }
  pressure(point,radius,energy,direction,kind,source=null){
    const r=this.random,affected=[]
    for(let i=1;i<this.k.parts.length;i++){
      const p=this.k.parts[i]
      if(p.gone||p.tool||p.machine||p.pos.distanceToSquared(point)>(radius+p.size.length()*.65)**2)continue
      const q=closestPoint(p,point),d=q.distanceTo(point)
      if(d>radius)continue
      const falloff=(1-d/radius)**1.39
      const axis=p.pos.clone().sub(point)
      const push=kind==='ball'?clamp(.92+axis.clone().normalize().dot(direction)*.26,.65,1.15):1
      const value=falloff*energy*push
      if(value<.025)continue
      affected.push({p,q,d,falloff,value})
    }
    affected.sort((a,b)=>a.d-b.d)
    const done=new Set()
    for(const {p,q,d,falloff,value} of affected){
      const hit=p===source
      let targets=[]
      if(p.fixed){
        const stress=value/p.tough
        p.damage=clamp(p.damage+stress*.91)
        if(stress>.18)p.loadGroup.dirty=true
        const threshold=p.mat==='glass'?.53:.75
        if(hit||p.damage>=threshold||stress>=threshold*.97){
          const split=kind!=='field'&&(hit||stress>1.17)&&d<radius*.54
          targets=this.breakPart(p,q,value,split?'crack':'detach')
        }else if(stress>.37){
          this.effect('dust',q,stress*.5,p.mat,direction)
        }
      }else if(p.body){
        if(p.gate)continue
        if(p.rotor&&!p.rotor.free){
          if(value<1&&!hit)continue
          detachRotor(this.k,p.rotor)
        }
        if(!p.train&&!p.grain&&(hit||value>1.62*p.tough)&&!p.generation&&this.budget>0)targets=this.breakPart(p,q,value,'crack')
        else targets=[p.body]
      }
      for(const b of targets){
        if(done.has(b)||!this.k.bodies.has(b.id))continue
        done.add(b)
        const radial=b.pos.clone().sub(point).normalize()
        if(kind==='field')radial.multiplyScalar(-.65).addScaledVector(Y,1.5)
        else if(kind==='ball'||kind==='drop')radial.multiplyScalar(.63).addScaledVector(direction,.79)
        else radial.addScaledVector(Y,.21)
        radial.add(randomV(r,.21)).normalize()
        const thrust=(kind==='field'?3.45:kind==='wave'?12.4:kind==='secondary'?3.9:6.7)
        const speed=thrust*(.21+falloff)*clamp(Math.pow(630/b.mass,.22),.48,1.65)*clamp(energy*.5,.48,1.4)
        this.k.impulse(b,radial.multiplyScalar(speed*b.mass),b.pos.clone().lerp(q,.24).add(randomV(r,.064)))
      }
    }
  }
  cut(point,dir,power,{end,right=X,centered=false}){
    let start=point.clone(),delta=end&&end.clone().sub(point)
    if(!delta||delta.length()<.24){
      const axis=right.clone().normalize()
      start.addScaledVector(axis,(-1.65-1.6*power)*this.scale)
      delta=axis.multiplyScalar((3.3+3.2*power)*this.scale)
    }
    const len=clamp(delta.length(),.45,(7+14*power)*this.scale),line=delta.normalize()
    const plane=V().crossVectors(line,dir).normalize()
    if(plane.length()<.1)return
    // Resolve the depth perpendicular to the stroke. Projecting on the ray
    // itself makes one end of a long diagonal saw stroke shallower than the other.
    const deep=V().crossVectors(plane,line).normalize()
    const reach=(3.7+power*10)*this.scale
    const front=centered?reach*.61:3.4*this.scale
    const back=centered?reach*.61:reach
    const finish=start.clone().addScaledVector(line,len)
    this.effect('slice',start,power,'steel',line,{end:finish})
    if(this.cable){
      const {top,bottom}=this.cable
      const u=top.clone().sub(start).dot(plane),v=bottom.clone().sub(start).dot(plane)
      if(u*v<=0){
        const at=top.clone().lerp(bottom,Math.abs(u-v)>.0001?u/(u-v):.5).sub(start)
        if(at.dot(line)>-.2&&at.dot(line)<len+.2&&Math.abs(at.dot(deep))<reach)this.cutCable()
      }
    }
    const parts=this.k.parts.slice(1).filter(p=>!p.gone&&!p.tool)
    for(const p of parts){
      const d=p.pos.clone().sub(start),t=d.dot(line),z=d.dot(deep)
      const span=projectedRadius(p,line)*.65
      if(t< -span||t>len+span)continue
      const extent=projectedRadius(p,deep)
      if(z< -front-extent||z>back+extent)continue
      const distance=d.dot(plane)
      if(Math.abs(distance)>projectedRadius(p,plane)+.023)continue
      const hit=p.pos.clone().addScaledVector(plane,-distance)
      if(p.generation>1||(!p.fixed&&p.pos.y<.14))continue
      const chunks=this.breakPart(p,hit,1.17,'cut',plane)
      for(const b of chunks){
        const sign=b.pos.clone().sub(start).dot(plane)>0?1:-1
        this.k.impulse(b,plane.clone().multiplyScalar(sign*b.mass*.87),b.pos)
      }
      if(this.random()<.54)this.effect('spark',hit,power,'steel',line)
    }
  }
  cutCable(){
    if(!this.cable)return
    const {rope,cargo}=this.cable
    this.effect('snap',rope.pos,1,'steel')
    rope.gone=true
    this.k.wake(cargo.pos,3)
    this.cable=null
  }
  tension(dt){
    if(!this.cable)return
    const {hook,cargo,length,rope,top,bottom}=this.cable
    if(hook.gone||cargo.gone||!cargo.body){this.cutCable();return}
    top.copy(Y).multiplyScalar(-.46).applyQuaternion(hook.rot).add(hook.pos)
    bottom.copy(Y).multiplyScalar(1.54).applyQuaternion(cargo.rot).add(cargo.pos)
    const n=top.clone().sub(bottom),l=n.length()
    n.normalize()
    rope.pos.copy(top).lerp(bottom,.5)
    rope.rot.set(n.z,0,-n.x,1+n.y).normalize()
    if(l>length+.62||l<length*.57){this.cutCable();return}
    if(l<length-.023)return
    const rel=this.k.velocity(hook.body,top).sub(this.k.velocity(cargo.body,bottom)).dot(n)
    const k=1/cargo.body.mass+(hook.body?1/hook.body.mass:0)
    const j=clamp((rel+9.81*dt+(l-length)*.24/dt)*.67/k,0,9.2*cargo.body.mass)
    if(j>0){
      this.k.impulse(cargo.body,n.clone().multiplyScalar(j),bottom)
      if(hook.body)this.k.impulse(hook.body,n.multiplyScalar(-j),top)
    }
  }
  cascade(force=false){
    const changed=this.graph.tick(H,group=>{
      // Preserve whole unsupported spans. Their first impact can split them
      // again. Break weak rows into neighbourhoods when a large shell tears.
      let mass=0
      for(const p of group){
        mass+=p.mass
        this.removed+=p.mass;this.detached++;this.wave++
        if(p.lot){p.lot.removed+=p.mass;this.pendingLots.push(p)}
        if(p.mat==='glass')continue
        if(this.random()<.23)this.effect('dust',p.pos,.41,p.mat)
      }
      this.progress=clamp(this.removed/this.initialMass)*100
      this.changed=true
      this.lastBreak=this.time
      const b=this.k.assemble(group)
      const center=group[0].lot||{x:0,z:0}
      const dx=clamp(b.pos.x-center.x,-14,14),dz=clamp(b.pos.z-center.z,-14,14)
      const away=V(dx*.05,.03,dz*.05)
      if(away.length()<.12)away.add(randomV(this.random,.09))
      const lever=V(b.pos.x-dx*.55,Math.max(0,b.pos.y-1),b.pos.z-dz*.55)
      this.k.impulse(b,away.multiplyScalar(mass*.69),lever)
      if(mass>2600)this.effect('fall',b.pos,clamp(Math.sqrt(mass/95000),.15,1.18),'concrete')
    },e=>{
      const point=e.a.pos.clone().lerp(e.b.pos,.5)
      this.effect('snap',point,.46,e.a.mat)
    },force)
    if(changed)this.revision++
  }
  hits(n,h,parts){
    let changed=false,events=0
    const used=new Set()
    // Prioritise the tool's first contact, then the most energetic impacts.
    const order=[]
    for(let i=0;i<n;i++){
      const k=i*10,a=parts[h[k]],b=parts[h[k+1]]
      const speed=h[k+8],score=speed*speed*h[k+9]
      if(a?.tool||b?.tool||speed>2.4)order.push({k,a,b,score:score+(a?.tool||b?.tool?1e10:0)})
    }
    order.sort((a,b)=>b.score-a.score)
    for(const {k,a,b} of order){
      if(a.gone||b?.gone)continue
      const pt=V().fromArray(h,k+2),normal=V().fromArray(h,k+5)
      const speed=h[k+8],mass=h[k+9]
      const tool=a.tool?a:b?.tool?b:null
      if(tool){
        const target=tool===a?b:a
        if(speed<2.1||this.time-tool.lastImpact<.078)continue
        tool.lastImpact=this.time
        tool.hitCount++
        const intensity=clamp(speed/(tool.toolIndex===0?28:15),.13,1.28)
        this.effect('hit',pt,intensity,target?.mat||'concrete',tool===a?normal:normal.negate(),{heavy:true})
        if(target&&!target.tool&&!target.domino&&speed>3.1&&tool.hitCount<8){
          const incoming=tool.body.vel.clone().normalize()
          const scale=(tool.toolIndex===0?1.02:1.19)*Math.sqrt(intensity)
          this.pressure(pt,(2.25+1.64*tool.power)*scale*this.scale,(1.62+1.62*tool.power)*scale,incoming,tool.toolIndex===0?'ball':'drop',target)
          changed=true
        }
        if(!target)tool.ttl=Math.min(tool.ttl,2.8)
        continue
      }
      if((a.train||b?.train)&&speed>3.64&&events<3){
        this.effect('spark',pt,.77,'steel',normal)
        if(!b&&Math.abs(pt.x)<41)for(let i=0;i<5;i++)this.effect('spray',pt.clone().add(randomV(this.random,1.35)),1.18,'steel')
      }
      if((a.domino||b?.domino)&&!a.fixed&&!b?.fixed&&a.mat!=='glass'&&b?.mat!=='glass'){
        if(speed>2.42&&events<3)this.effect('clack',pt,clamp(speed/4.5,.19,.92),'steel',normal)
        events++
        continue
      }
      if(a.grain||b?.grain){
        if(speed>2.75&&events<3)this.effect('roll',pt,clamp(speed/10,.18,.84),'steel',normal)
        events++
        continue
      }
      if(used.has(a)||used.has(b)||events>10)continue
      const e=.5*speed*speed*mass
      if(e<180&&a.mat!=='glass'&&b?.mat!=='glass')continue
      if(events<5&&this.time-(a.lastSound||-3)>.12){
        this.effect('impact',pt,clamp(.13+Math.sqrt(e/170000),.12,1.15),a.mat,normal)
        a.lastSound=this.time
      }
      events++
      const compound=a.body?.parts.length>1&&!a.train||b?.body?.parts.length>1&&!b.train
      if(e>10000&&speed>3.3&&compound&&this.hardHits<3){
        this.hardHits++
        const f=clamp(Math.sqrt(e/280000),.2,1.3)
        this.pressure(pt,1.65+f*1.6,.88+f,normal,'secondary',a.body?.parts.length>1&&!a.train?a:b)
        changed=true
        used.add(a);if(b)used.add(b)
      }else{
        for(const p of [a,b])if(p&&!p.gone&&!p.generation&&!p.train){
          if(p.mat==='glass'&&speed>2.5||p.fixed&&e>17500*p.tough&&speed>4.1
            ||p.body?.parts.length>1&&speed>3.05&&e>1500*p.tough
            ||p.body?.parts.length===1&&speed>6.75&&e>23700*p.tough&&this.budget>0&&(!this.site.city||this.splitSinceAction<80)){
            this.breakPart(p,pt,clamp(speed/6,.39,1.4),speed>5.85?'crack':'detach')
            changed=true
            used.add(p)
          }
        }
      }
    }
    return changed
  }
  // A cut column can be pinched between two heavy floors without a high
  // impact speed. Compare the actual vertical impulse to the bearing area.
  // This also stops intact panes from supporting whole multi-storey stacks.
  compression(dt){
    const k=this.k,h=k.hits
    const n=k.api.reactions(1/dt,38000)
    if(!n)return
    const overloaded=new Map()
    for(let i=0;i<n;i++){
      const off=i*10
      const load=h[off+8]
      for(let j=0;j<2;j++){
        const p=k.parts[h[off+j]]
        if(!p||p.tool||p.gone||p.fixed||!p.body||p.buckled||p.generation&&!p.kerf)continue
        const part=p.source||p
        if(!part.lot||part.size.y<1.26||part.role==='crate'||part.role==='nacelle'||part.rotor)continue
        const area=part.size.x*part.size.z
        const vertical=1-2*(p.rot.x**2+p.rot.z**2)
        if(Math.abs(vertical)<.81)continue
        const quality=p.kerf?.193:p.body.parts.length===1?.36:.92
        const limit=part.crush*area*quality*Math.max(.28,1-part.damage)
        if(load<limit)continue
        const ratio=load/limit
        if((overloaded.get(p)?.ratio||0)<ratio)overloaded.set(p,{p,ratio,off})
      }
    }
    if(!overloaded.size)return
    const worst=Array.from(overloaded.values()).sort((a,b)=>b.ratio-a.ratio)
    for(const {p,ratio,off} of worst.slice(0,6)){
      if(p.gone||!p.body)continue
      const point=V().fromArray(h,off+2)
      p.buckled=true
      const children=this.breakPart(p,point,clamp(Math.sqrt(ratio)*.87,.76,1.39),'crush')
      if(children.length===1){
        // Past the fragment budget, represent buckling as angular motion
        // rather than spawning ever more tiny individual bodies.
        const b=children[0]
        const axis=V(this.random()-.5,0,this.random()-.5).normalize()
        const speed=Math.min(3.21,Math.sqrt(4.905*p.size.y)*clamp((ratio-1)*.52,.38,1))
        const force=axis.multiplyScalar(speed*b.mass*.68)
        const arm=Math.min(p.size.y*.48,1.36)
        k.impulse(b,force,b.pos.clone().addScaledVector(Y,arm))
        k.impulse(b,force.clone().negate(),b.pos.clone().addScaledVector(Y,-arm))
      }
    }
  }
  tickFields(){
    for(const f of this.fields){
      f.age+=H
      if(f.age>2.06)continue
      const radius=(4.5+f.power*3.55)*this.scale
      const focus=f.point.clone().lerp(f.target,clamp(f.age*2.45))
      for(const b of this.k.bodies.values()){
        if(b.parts[0].tool||b.parts[0].gate||b.parts[0].machine)continue
        const offset=focus.clone().sub(b.pos)
        const d=offset.length()
        if(d>radius)continue
        const swirl=V(-offset.z,0,offset.x)
        const dv=offset.multiplyScalar(15).addScaledVector(swirl,5).addScaledVector(Y,9.81).addScaledVector(b.vel,-3.15)
        dv.multiplyScalar(H*clamp(1.65-d/radius,.31,1))
        this.k.impulse(b,dv.multiplyScalar(b.mass))
      }
      if(f.age+H>2.06)this.effect('release',focus,.69,'steel')
    }
    this.fields=this.fields.filter(f=>f.age<=2.06)
  }
  get looseBodies(){
    let awake=this.k.bodies.size-this.k.api.asleep()
    for(const a of this.rotors)if(!a.free)awake--
    return awake
  }
  wind(){
    for(const a of this.rotors)if(!a.free){
      if(!a.anchor.fixed)detachRotor(this.k,a)
      else driveRotor(this.k,a,this.time)
    }
  }
  step(dt=H){
    this.time+=dt
    this.budget=4;this.hardHits=0
    if(this.water&&this.actions>0){
      this.k.api.waterStep(dt)
      const w=this.water
      const pct=100*(1-w.report[1]/w.report[0])
      if(Math.floor(pct)!==Math.floor(w.percent))this.changed=true
      w.percent=clamp(pct,0,100)
      w.middle=clamp(w.report[8]/w.report[0])*100
      w.escaped=clamp((w.report[4]+w.report[9])/w.report[0])*100
      if(w.surge&&w.report[15]&&Math.round(this.time/H)%3===0){
        const n=Math.min(6,w.report[15])
        for(let i=0;i<n;i++){
          const j=i*4
          this.effect('plunge',V().fromArray(w.splashes,j),clamp(w.splashes[j+3]*.078,.24,1.64))
        }
      }
      if(w.report[5]+w.report[10]>0&&Math.floor(this.time*90)%5===0){
        for(let stage=0;stage<w.stages;stage++){
          let emitted=0
          const start=stage?w.second:w.first,wall=stage?w.half:-w.half
          for(let i=0;i<w.width&&emitted<7;i++)for(let j=0;j<w.streams;j++){
            const a=((i+stage*w.width)*w.streams+j)*4,speed=w.jets[a+2],h=.5*(w.jets[a+1]+w.jets[a])
            if(speed<.45||this.random()>.19)continue
            const t=Math.sqrt(2*h/9.81)
            if(w.jets[a+3]>t-.1){
              const z=Math.floor(speed*t/w.dx)+start
              const y=w.cells[(z*w.width+i)*4]||0
              const end=speed*Math.sqrt(2*Math.max(.015,h-y)/9.81)
              this.effect('spray',V((i-.5*(w.width-1))*w.dx,y+.13,wall+w.gap+end),clamp(speed/10,.15,1.15),'concrete',Z)
              emitted++
            }
          }
        }
        if(w.report[5]+w.report[10]>8)this.effect('flow',V(0,0,w.report[5]>w.report[10]?-w.half:w.half),clamp((w.report[5]+w.report[10])/800,.19,1.03))
      }
    }
    if(this.rotors.length)this.wind()
    for(const tank of this.tanks)tank.advance(this,dt)
    if(this.canal&&this.actions&&(this.looseBodies||this.canal.last>=0))animateCanal(this,dt)
    if(this.cast&&this.actions>0&&this.cast.active)this.cast.step(this,dt)
    const active=this.k.bodies.size>this.k.api.asleep()||this.objects.length||this.fields.length||this.graph.dirty||this.water&&this.water.report[5]+this.water.report[10]>.02
    if(!active||(this.grains.length||this.train)&&!this.actions)return
    if(this.shipment&&this.actions)this.shipment.motor(this,dt)
    if(this.train)this.train.update(dt)
    if(this.cable)this.tension(dt)
    if(this.gates.length)this.slides()
    if(this.fields.length)this.tickFields()
    this.k.step(dt,this.handleHits)
    if(this.site.city)this.compression(dt)
    this.cascade()
    if(this.pendingLots.length&&++this.cityTick%3===0)this.scoreLots()
    for(const p of this.objects){
      p.ttl-=dt
      if(p.ttl<0||p.pos.length()>this.range+46)this.expire(p)
    }
    this.objects=this.objects.filter(p=>!p.gone)
    if(this.changed){this.changed=false;this.onChange()}
  }
}
