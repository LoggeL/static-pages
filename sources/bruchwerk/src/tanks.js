import {V,TAU,clamp} from './math.js'

// The city water towers share their dimensions with district.cylinders.
// A 12-sided tank has 5 independently breakable rings and one bottom outlet.
// Each packet retains its launch speed while pressure in the tank falls.
export const sectors=12,layers=5,ports=sectors*(layers+1),history=72
export const radius=5.89,step=1.96,bottom=16
const area=sectors*.5*radius**2*Math.sin(TAU/sectors)
const width=2*radius*Math.sin(Math.PI/sectors)
const gravity=9.81,startLevel=9.27
const sides=Array.from({length:sectors},(_,i)=>{
  const angle=(i+.5)*TAU/sectors
  return {x:Math.sin(angle),z:Math.cos(angle)}
})
const open=p=>p.gone||!p.fixed&&(p.pos.distanceToSquared(p.home)>.14||Math.abs(p.rot.w)<.976)

export function createTanks(s){
  const lots=s.lots.filter(l=>l.type==='D')
  return lots.map((l,i)=>new Tank(s,l,i))
}

class Tank {
  constructor(s,lot,id){
    this.id=id;this.x=lot.x;this.z=lot.z;this.lot=lot
    const parts=s.parts.filter(p=>p.lot===lot)
    this.base=parts.find(p=>p.role==='deck')
    this.plates=parts.filter(p=>p.arc).sort((a,b)=>a.arc.k-b.arc.k||a.arc.i-b.arc.i)
    this.full=this.volume=area*startLevel
    this.level=startLevel
    this.flying=this.wet=this.drained=this.rate=0
    this.active=false;this.exposed=false;this.broken=false;this.next=0
    this.frame=0;this.last=-10
    this.history=[]
    this.queue=Array.from({length:history},()=>[])
    const k=s.k
    const mem=k.api.streetInit(id,this.x,this.z)
    this.width=this.height=k.io[0]
    this.cells=new Float32Array(k.api.memory.buffer,mem,this.width*this.height*4)
  }
  emit(s,dt){
    const sheet=new Float32Array(ports*4)
    let target=0,threshold=Infinity
    if(open(this.base))this.broken=true
    if(this.broken&&this.volume>0){
      // A detached floor opens the whole bottom. Fluid leaves as an annulus
      // split into sectors, with a much shorter flight than a horizontal jet.
      const speed=Math.sqrt(2*gravity*this.level)*.74
      const amount=Math.min(this.volume,Math.max(.7,speed)*area*dt)/sectors
      for(let i=sectors*layers;i<ports;i++){
        sheet.set([bottom,-speed,1,amount],i*4);target+=amount
      }
      threshold=0
    }else{
      for(let i=0;i<this.plates.length;i++){
        const plate=this.plates[i]
        if(!open(plate))continue
        this.exposed=true
        const base=plate.arc.k*step
        const h=clamp(this.level-base,0,step)
        if(h<.012)continue
        threshold=Math.min(threshold,base)
        // Integrate sqrt(2 g head) over the wetted height of this opening.
        const lower=this.level-base,upper=Math.max(0,lower-h)
        const speed=.83*(2/3)*Math.sqrt(2*gravity)*(lower**1.5-upper**1.5)/h
        const amount=width*h*speed*.79*dt
        sheet.set([bottom+base+h*.5,speed,h,amount],i*4);target+=amount
      }
    }
    const available=Math.max(0,this.volume-threshold*area)
    const out=target>0?Math.min(available,target):0
    this.rate=out/dt
    if(out>0){
      this.exposed=true
      this.last=s.time;this.active=true
      const scale=out/target
      this.volume-=out;this.level=this.volume/area
      this.flying+=out
      for(let i=0;i<ports;i++){
        const y=sheet[i*4],v=sheet[i*4+1]
        if(!y)continue
        const amount=sheet[i*4+3]*scale
        const vy=Math.min(0,v)
        const flight=(Math.sqrt(vy*vy+2*gravity*y)+vy)/gravity
        const steps=Math.round(flight/dt)
        const {x,z}=sides[i%sectors]
        const across=v<0?2.16:v
        const range=(v<0?3.7:radius)+flight*across
        this.queue[(this.frame+steps)%history].push({x,z,range,speed:across,amount,down:v<0})
        if((this.frame+i)%3===0&&amount>.03){
          const d=v<0?5.8:radius
          s.effect('efflux',V(this.x+d*x,y,this.z+d*z),clamp(amount*2,.24,1),'steel',V(x,0,z),{across,vy,flight})
        }
      }
      if(this.frame%5===0)this.sound(s)
    }
    if(this.active){
      this.history.unshift(out>0?sheet:null)
      if(this.history.length>history)this.history.pop()
      this.stamp=s.time
    }
    this.land(s)
    this.frame++
  }
  sound(s){
    s.effect('flow',V(this.x,bottom,this.z),clamp(this.rate/100,.09,1))
  }
  land(s){
    const slot=this.queue[this.frame%history]
    if(!slot.length)return
    let strong=0
    for(const {x,z,range,speed,amount,down} of slot){
      this.flying-=amount
      // Split the fan into five strips. Rotating both velocity and contact
      // position preserves symmetry in the street solver.
      for(let j=-2;j<=2;j++){
        const a=j*(down?.107:.072+.19/range)
        const dx=x*Math.cos(a)-z*Math.sin(a),dz=z*Math.cos(a)+x*Math.sin(a)
        const d=down?range+1.09*j:range
        s.k.api.streetDrop(this.id,d*dx,d*dz,dx*speed*.58,dz*speed*.58,amount*.2)
      }
      if(amount>.096&&strong++<6&&this.frame%2===0){
        const p=V(this.x+range*x,.28,this.z+range*z)
        s.effect('spray',p,clamp(.19+amount*.85,.2,1.52),'steel',V(x,0,z))
      }
    }
    slot.length=0
  }
  advance(s,dt){
    if(!this.lot.removed)return
    if(this.next--<=0){
      this.next=2
      this.emit(s,dt*3)
    }
    if(!this.active)return
    if(this.wet||this.flying||s.time-this.last<3.12){
      const k=s.k
      k.api.streetStep(this.id,dt)
      this.wet=k.io[0];this.drained=k.io[1]
    }
    if(this.wet<.00001&&s.time-this.last>3.1){
      this.active=false;this.history=[]
    }
  }
}
