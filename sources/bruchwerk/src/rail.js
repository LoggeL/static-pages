import {V,X,Y,Z,Q,rng,clamp} from './math.js'
import {box,rod,pipe,quad,rail,ladder,beam} from './building.js'

const height=11.4
const length=7.8
export const railBridge={
  id:'hochbahn',name:'Hochbahn',tag:'Schrägseilbrücke',rail:true,range:99,scale:1.55,
  airScale:.31,lightScale:3.74,pan:[84,25],aim:[-10,11.36,0],yaw:.49,pitch:.231,distance:110,width:143,height:36,
  build:viaduct,hint:'Mit dem ersten Zug fährt die führerlose Testbahn los. Die Wagen sind miteinander gekuppelt. Du kannst auch während der Fahrt in Zeitlupe eingreifen.'
}

function freight(c,i,x,y){
  const engine=i===0
  const p=c.add('steel',x,y+1.797,0,7.23,2.426,3.16,engine?'yellow':'iron',{
    role:engine?'engine':'wagon',train:true,number:i,manual:true,anchored:true,free:true,
    mass:engine?17450:10500,friction:.062,bounce:.09,tough:4.7,custom:true})
  // Four rolling contact patches on the two bogies. Their curved profile
  // passes deck joints that would snag the sharp corners of a single box.
  p.axles=[]
  for(const a of [-1,1])for(const v of [-1,1]){
    const wheel=c.add('steel',x+2.42*a,y+.478,v*1.14,.956,.956,.956,'iron',
      {manual:true,anchored:true,free:true,custom:true,train:true,wheel:true,mass:146,radius:.478,friction:.016,bounce:.026,tough:4.7})
    p.axles.push(wheel)
  }
  const at=(u,h,z=0)=>V(x+u,y+h,z)
  const block=(u,a,z,w,h,d,m,t)=>box(p,at(u,a,z),V(w,h,d),m,t)
  const color=[0xe8a213,0xa43e21,0x3784a8,0xd97526,0x325d75,0xdb4b29,0x376b8a,0xd9a833][i]
  block(0,.71,0,7.26,.34,3.21,'iron')
  block(0,.93,0,7.32,.19,3.27,engine?'red':'yellow')
  block(0,.455,0,2.77,.67,2.25,'frame')
  for(const s of [-1,1]){
    block(3.21*s,.58,0,.62,.43,2.77,'iron')
    block(3.69*s,.64,0,.41,.25,.35,'frame')
    for(const j of [-1,1]){
      const axle=2.28*s+.49*j
      pipe(p,at(axle,.478,-1.34),at(axle,.478,1.34),.355,'dark',0xffffff,12)
      for(const q of [-1,1]){
        pipe(p,at(axle,.48,1.04*q),at(axle,.48,1.29*q),.43,'iron',0xffffff,15)
        pipe(p,at(axle,.48,1.31*q),at(axle,.48,1.36*q),.206,'zinc',0xffffff,12)
        block(2.28*s,.549,1.44*q,1.92,.291,.176,'ink')
      }
    }
  }
  if(engine){
    block(-1.22,1.62,0,4.19,1.3,2.88,'yellow')
    block(-1.22,2.34,0,4.19,.25,2.91,'ink')
    block(1.97,1.68,0,2.54,1.39,3.03,'yellow')
    block(1.97,2.63,0,2.47,.85,2.93,'glassDark')
    block(1.97,3.14,0,2.78,.22,3.19,'ink')
    block(0,2.63,0,.67,.53,1.83,'zinc')
    for(const s of [-1,1]){
      block(1.72,2.59,s*1.49,.12,.87,.104,'ink')
      block(3.17,2.61,s*1.49,.14,.89,.118,'ink')
      block(-1.38,1.66,1.451*s,2.86,.94,.062,'frame')
      for(let j=0;j<12;j++)block(-2.61+j*.22,1.66,1.501*s,.088,.84,.111,'iron')
      block(3.28,1.588,.96*s,.19,.43,.67,'light')
      block(3.357,1.14,1.31*s,.12,.22,.33,'beacon')
      block(1.95,1.594,1.528*s,1.93,.74,.053,'ink')
      quad(p,at(1.957,1.58,s*1.566),V(1.367*s,0,0),V(0,.615,0),'logo')
    }
    block(3.36,.63,0,.32,.61,3.31,'red')
    quad(p,at(3.55,.69),V(0,0,-2.61),V(0,.42,0),'hazard')
    pipe(p,at(-1.52,2.37),at(-1.52,3.11),.245,'iron',0xffffff,10)
  }else if(i===2||i===5){
    pipe(p,at(-2.86,2.02),at(2.86,2.02),1.22,'zinc',0xffffff,20)
    for(const s of [-1,1]){
      pipe(p,at(2.86*s,2.02),at(3.28*s,2.02),1.22,'zinc',0xffffff,20,.78)
      for(const d of [1,2.58])pipe(p,at(s*d,2.02),at(s*(d+.15),2.02),1.252,'blue',0xffffff,20)
      block(0,1.84,s*1.17,3.27,.72,.127,'blue')
      quad(p,at(0,1.82,s*1.25),V(1.41*s,0,0),V(0,.62,0),'logo')
    }
    pipe(p,at(0,3.23),at(0,3.43),.47,'iron')
  }else{
    block(0,2.04,0,6.53,2.04,2.93,'container',color)
    for(const s of [-1,1]){
      block(0,2.04+s*.99,0,6.73,.14,3.04,'paint',color)
      for(const j of [-1,1]){
        block(3.24*s,2.04,1.441*j,.18,2.07,.15,'paint',color)
        block(3.28*s,2.04,.65*j,.08,1.87,.11,'zinc')
      }
      quad(p,at(-1.36*s,2.38,s*1.485),V(2.25*s,0,0),V(0,1.04,0),'logo')
      quad(p,at(2.56*s,1.39,s*1.48),V(.63*s,0,0),V(0,.53,0),'warn')
    }
  }
  return p
}

function viaduct(c){
  // The deck is a chain of independent 3.6 m segments. The stays are slender
  // convex rods with yielding connections at the pylon and the deck.
  const step=3.6,t=.84,base=height-t
  const rows=[]
  for(let i=0;i<44;i++){
    const x=(i-21.5)*step,row=[]
    for(const s of [-1,1]){
      const z=1.86*s
      const p=c.add('concrete',x,height-t*.5,z,step,t,3.72,'cement',{role:'deck',jointFactor:2.1,density:1570})
      box(p,V(x,base-.268,s*2.88),V(step,.58,.54),'ink')
      box(p,V(x,height-.24,s*3.68),V(step,.24,.14),'red')
      box(p,V(x,height+.139,s*1.176),V(step,.196,.163),'zinc')
      box(p,V(x,height+.071,s*1.176),V(step,.135,.236),'iron')
      for(let j=0;j<5;j++)box(p,V(x+(j-2)*.72,height+.049,s*1.04),V(.23,.095,2.08),'wood')
      for(let j=0;j<=2;j++)box(p,V(x+(j-1)*1.79,height+.52,s*3.54),V(.07,1.04,.07),'white')
      for(const h of [.48,1.03])box(p,V(x,height+h,s*3.54),V(3.61,.064,.091),h>1?'yellow':'zinc')
      if(i%4===0){
        pipe(p,V(x,height,3.39*s),V(x,height+4.06,3.39*s),.079,'frame',0xffffff,6)
        rod(p,V(x,height+4.02,3.39*s),V(x,height+4.53,2.14*s),.104,.114,'frame')
        box(p,V(x,height+4.49,s*2.14),V(.41,.152,.83),'light')
      }
      row.push(p)
    }
    rows.push(row)
  }
  for(const n of [-20,-15,-8,8,15,20]){
    const x=step*n,tower=Math.abs(n)===8
    for(const s of [-1,1]){
      const z=(tower?4.52:2.13)*s
      let previous=null
      const levels=tower?10:4
      for(let k=0;k<levels;k++){
        const dy=k<4?base/4:3.71,y=k<4?(k+.5)*dy:base+(k-3.5)*dy
        const w=k<4?2.16:tower?1.67:1.41
        const a=c.add('concrete',x,y,z,w,dy,tower?1.61:2.12,k===0?'cement':tower&&k>=4?'red':'concrete',
          {role:tower?'pylon':'post',jointFactor:2.34})
        if(k===0)box(a,V(x,.56,z),V(3.61,1.14,3.42),'cement')
        if(tower){
          box(a,V(x,y,z+.806*s),V(.63,dy,.124),'white')
          box(a,V(x,y+dy*.46,z),V(w+.12,.29,1.73),'ink')
          if(k===9){
            box(a,V(x,y+dy*.55,z),V(1.44,.45,1.47),'white')
            box(a,V(x,y+dy*.68,z),V(.46,.51,.46),'beacon')
          }
          if(k===3||k===9){
            const cap=c.add('steel',x,y+(k===3?.79:.98),s*1.858,2.32,1.05,3.716,k===3?'ink':'red',{role:'header',jointFactor:4})
            c.link(cap,a,2.31,false)
            if(k===3){
              for(const i of [n+21,n+22])c.link(cap,rows[i][s<0?0:1],1.74)
            }else{
              box(cap,V(x,y+.91,1.858*s),V(2.41,.46,3.72),'white')
            }
          }
        }
        if(tower&&k>=6)for(const side of [-1,1]){
          const index=21+n+(side>0?1:0)+side*(2+(k-6)*2)
          const mount=rows[index][s<0?0:1]
          const u=V(x+side*.79,y+.57,z),v=V(mount.pos.x,height-.24,s*3.6)
          const stay=beam(c,u,v,.135,.135,'steel','zinc','stay')
          stay.custom=true;stay.tough=1.26
          pipe(stay,u,v,.088,'white',0xffffff,7)
          for(const pt of [u,v])pipe(stay,pt,pt.clone().lerp(pt===u?v:u,.093),.166,'yellow',0xffffff,8)
          c.link(a,stay,.46);c.link(stay,mount,.46)
        }
        previous=a
      }
    }
  }
  for(let i=0;i<8;i++)freight(c,i,-13.6-length*i,height+.036)
}

// Couplers apply equal and opposite impulses at the buffers. With no support
// below the wheel line a car stops receiving traction and can rotate freely.
export class Train{
  constructor(sim){
    this.sim=sim
    this.cars=sim.parts.filter(p=>p.train&&!p.wheel)
    this.coupled=this.cars.map((_,i)=>i>0)
    this.roll=0;this.next=0;this.stopped=false
    this.attached=this.cars.length
  }
  update(dt){
    const s=this.sim
    if(!s.actions)return
    if(!this.start)this.start=s.time
    const elapsed=s.time-this.start
    const head=this.cars[0]
    const speed=Math.min(9.34,3.8*elapsed,Math.max(0,(67-head.pos.x)*1.57))
    let driving=true
    for(const p of this.cars){
      const i=p.number,b=p.body
      if(p.gone||!b){driving=false;continue}
      const q=this.cars[i-1]
      const up=V(0,1,0).applyQuaternion(p.rot)
      const centered=up.y>.84&&Math.abs(p.pos.z)<1.76
      const supported=Math.abs(p.pos.y-height-1.797)<.24&&centered
      if(i&&this.coupled[i]){
        if(!q.body||q.gone){
          this.coupled[i]=false
        }else{
          const a=V(3.48,-.77,0).applyQuaternion(p.rot).add(p.pos)
          const end=V(-3.48,-.77,0).applyQuaternion(q.rot).add(q.pos)
          const dir=end.clone().sub(a)
          const dist=dir.length()
          dir.normalize()
          const rel=s.k.velocity(q.body,end).sub(s.k.velocity(b,a)).dot(dir)
          const force=(dist-(length-6.96))*142+rel*10
          if(dist>1.82||Math.abs(force)>111){
            this.coupled[i]=false
            s.effect('spark',a,1,'steel');s.effect('snap',a,.83,'steel')
          }else{
            const impulse=dir.multiplyScalar(clamp(force,-46,46)*dt/(1/q.mass+1/p.mass))
            s.k.impulse(b,impulse,a)
            s.k.impulse(q.body,impulse.negate(),end)
          }
        }
      }
      if(i&&!this.coupled[i]||!supported)driving=false
      if(driving&&(!this.stopped||Math.abs(b.vel.x)>.11)){
        // Wheel guidance acts laterally only while a bogie rides the deck.
        const lateral=-p.pos.z*11-b.vel.z*4
        const traction=clamp((speed-b.vel.x)*6.8,-6.7,4.87)
        s.k.impulse(b,V(traction,0,lateral).multiplyScalar(dt*p.mass))
        if(i===0&&speed<.083&&elapsed>4&&Math.abs(b.vel.x)<.087)this.stopped=true
        if(i===0&&speed>1&&elapsed>this.next){
          this.next=elapsed+1.8/speed
          s.effect('rail',p.pos,.6,'steel')
        }
      }
      if(!p.arrived&&p.pos.x>53&&supported)p.arrived=true
    }
  }
}
