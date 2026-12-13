import {V,X,Z} from './math.js'
import {box,pipe,quad,rail,rod} from './building.js'

export const canal={x:-216,width:36,length:540,depth:4.2,surface:.075}
export const berths=['B4','E4','I4','L4']

export function harbor(c,lots){
  const {x,width,length,depth}=canal
  const side=width/2
  // The concrete quay faces close the boundary between the ordinary street
  // ground and the recessed bed. The visible parapets are part of the yard.
  const quay={role:'quay',zone:'canal',custom:true,manual:true,anchored:true,machine:true,tough:Infinity}
  for(const a of [-1,1]){
    for(let i=0;i<15;i++)c.add('concrete',x+a*side,-depth/2,-length/2+18+i*36,1.04,depth,36,'cement',quay)
    c.add('concrete',x,-depth/2,a*length/2,36,depth,1.04,'cement',quay)
  }
  // Hull and freight have different densities. Moorings hold them until
  // released, the deck then carries the containers by ordinary contacts.
  for(const [i,code] of berths.entries()){
    const lot=lots.find(p=>p.code===code),z=lot.z,cx=x+(i%2?-6:6)
    const m={manual:true,zone:'harbor'+i,anchored:true,tough:2.1}
    const h=c.add('steel',cx,.19,z,7.44,1.62,17.4,'ink',{...m,mass:56000,role:'barge'})
    h.mooring={hull:h,cargo:[],code}
    box(h,V(cx,.94,z),V(7.5,.19,17.52),'zinc')
    for(const a of [-1,1]){
      const side=cx+3.68*a
      box(h,V(side,.54,z),V(.19,.28,17.47),'red')
      box(h,V(cx,.54,z+8.66*a),V(7.45,.28,.19),'red')
      for(const b of [-1,1]){
        const end=z+8.18*b
        pipe(h,V(cx+a*3.13,.97,end),V(cx+a*3.13,1.41,end),.17,'iron')
        box(h,V(cx+a*3.13,1.41,end),V(.38,.1,.51),'yellow')
      }
      for(const j of [-3,-1,1,3]){
        const u=V(side,.56,z+2*j)
        pipe(h,u,u.clone().addScaledVector(X,.33*a),.48,'iron',0xffffff,12)
      }
    }
    const deck=V(cx,1.69,z-6.78)
    box(h,deck,V(5.24,1.47,2.16),'white')
    box(h,V(cx,2.88,z-6.78),V(5.09,.92,2.04),'glassDark')
    box(h,V(cx,3.44,z-6.78),V(5.49,.21,2.37),'red')
    box(h,V(cx,3.35,z-5.67),V(1.48,.21,.23),'light')
    rail(h,V(cx-2.85,1.01,z-8.28),V(cx+2.85,1.01,z-8.28),.93,'white')
    for(let j=0;j<4;j++){
      const dz=z-3.66+j*3.04
      const crate=c.add('steel',cx,2.29,dz,6.11,2.56,2.88,'container',{
        ...m,anchored:false,mass:6100,role:'freight',mooring:h.mooring,
        tint:[0xb44a2c,0x356288,0xc58233,0x508078][(i+j)%4]
      })
      for(const a of [-1,1]){
        box(crate,V(cx+a*3.055,2.29,dz),V(.051,2.41,2.66),'frame')
        for(const b of [-1,1]){
          box(crate,V(cx+a*3.09,2.31,dz+b*.63),V(.08,2.28,1.21),'plate')
          rod(crate,V(cx+a*3.16,1.31,dz+b*.43),V(cx+a*3.16,3.32,dz+b*.43),.068,.068,'zinc')
        }
        quad(crate,V(cx+1.97*a,2.88,dz+1.46*a),V(1.34*a,0,0),V(0,.64,0),'logo')
      }
      h.mooring.cargo.push(crate)
      c.link(h,crate,.67)
    }
  }
}

export function createCanal(k){
  const {api,io}=k,mem=api.memory.buffer
  const {x,width,length,depth,surface}=canal
  api.canalReset(x,width,length,depth,surface)
  const w=io[0],h=io[1]
  return {w,h,data:new Float32Array(mem,api.canalData(),w*h*2),
    impacts:new Float32Array(mem,api.canalImpacts(),48),revision:0,first:h,last:-1}
}
export function animateCanal(sim,dt){
  const c=sim.canal,k=sim.k
  const n=k.api.canalStep(dt)
  c.revision=k.io[0];c.first=k.io[1];c.last=k.io[2]
  for(let i=0;i<n;i++){
    const p=V().fromArray(c.impacts,i*4),f=c.impacts[i*4+3]
    sim.effect('plunge',p,f)
  }
}

// Indexed surface, one vertex per solver sample. Grid subscripts travel in
// the UV attribute so the vertex shader can fetch height and surface slope.
export function canalSurface(mesh){
  const w=41,h=601,first=mesh.nv
  mesh.space(w*h,(w-1)*(h-1)*6)
  const {s,b,u,f,indices}=mesh
  for(let z=0;z<h;z++)for(let x=0;x<w;x++){
    const i=mesh.nv++,k=i*8,o=k*4
    f[k]=canal.x+canal.width*(x/(w-1)-.5)
    f[k+1]=canal.surface;f[k+2]=canal.length*(z/(h-1)-.5)
    s[o+13]=127;f[k+4]=x;f[k+5]=z
    b[o+24]=b[o+25]=b[o+26]=128;b[o+27]=255
    u[k*2+14]=0;u[k*2+15]=24
    if(z===h-1||x===w-1)continue
    const a=first+z*w+x
    indices[mesh.ni++]=a;indices[mesh.ni++]=a+w;indices[mesh.ni++]=a+1
    indices[mesh.ni++]=a+1;indices[mesh.ni++]=a+w;indices[mesh.ni++]=a+w+1
  }
}

export const finishZ=-161

// The Westhafen contract takes place inside Nordstadt. Two extra containers
// make the approaching vessel taller than the arch deck clearance.
export function addFreight(c){
  const first=c.parts.find(p=>p.role==='barge'&&p.mooring.code===berths[0])
  first.courier=true
  for(const base of first.mooring.cargo.slice(1,3)){
    const {x,y,z}=base.home
    const boxcar=c.add('steel',x,y+2.56,z,6.11,2.56,2.88,'container',{
      role:'freight',manual:true,anchored:false,zone:first.zone,mass:5100,tint:0xe69725,
      mooring:first.mooring
    })
    for(const a of [-1,1]){
      box(boxcar,V(x+3.066*a,y+2.56,z),V(.09,2.46,2.6),'shutter')
      box(boxcar,V(x+3.14*a,y+2.56,z),V(.08,2.37,.11),'zinc')
      quad(boxcar,V(x,y+2.56,z+1.449*a),V(3.64*a,0,0),V(0,1.54,0),'logo')
    }
    first.mooring.cargo.push(boxcar)
    c.link(base,boxcar,.74)
  }
  for(const a of [-1,1]){
    const x=canal.x+15.2*a,z=finishZ
    const p=c.add('steel',x,2.93,z,1.32,5.86,1.32,'frame',{zone:'finish',role:'marker',anchored:true,manual:true})
    box(p,V(x,5.76,z),V(1.87,.56,1.84),'yellow')
    for(let i=0;i<5;i++){
      box(p,V(x,.82+.89*i,z),V(1.42,.37,1.42),'white')
    }
    pipe(p,V(x,5.95,z),V(x,9.43,z),.116,'zinc')
    for(let i=0;i<6;i++)for(let j=0;j<4;j++){
      box(p,V(x-a*(.32+i*.53),7.58+j*.49,z),V(.53,.49,.092),(i+j)%2?'white':'dark')
    }
    box(p,V(x,9.5,z),V(.43,.29,.49),'light')
  }
}

export function depart(sim,mooring){
  const {hull,cargo}=mooring
  for(const p of [hull,...cargo])if(p.fixed){
    sim.release(p)
    sim.k.assemble([p])
  }
  if(hull.body&&!hull.courier)sim.k.impulse(hull.body,V(0,0,hull.mass*1.52))
  sim.effect('gate',hull.pos,.74,'steel')
  sim.effect('spray',hull.pos.clone().addScaledVector(Z,-8),.75)
}

export class Shipment{
  constructor(s){
    this.hull=s.parts.find(p=>p.courier)
    this.cargo=this.hull.mooring.cargo
    this.supports=s.parts.filter(p=>p.lot?.code==='C4'&&p.role==='post'&&p.home.x<canal.x)
    this.alive=6;this.aboard=6;this.arrived=0;this.speed=0
    this.distance=finishZ-this.hull.pos.z
    this.launch=-1
  }
  motor(s,dt){
    const p=this.hull,b=p.body
    if(!b||p.gone)return
    if(this.launch<0)this.launch=s.time
    const dir=V(0,0,1).applyQuaternion(p.rot)
    const target=Math.min(4.6,Math.max(0,finishZ+13-p.pos.z)*.76)
    const acceleration=Math.max(-2.2,Math.min(6.7,(s.time-this.launch)*3.1,2.4*(target-b.vel.dot(dir))))
    if(p.pos.z<=finishZ+12)s.k.impulse(b,dir.multiplyScalar(p.mass*dt*acceleration))
  }
  measure(){
    const p=this.hull
    let aboard=0,arrived=0,alive=0
    this.speed=p.body?.vel.length()||0
    this.distance=0
    const inv=p.rot.clone().invert()
    for(const q of this.cargo){
      if(q.gone||q.pos.y<.56)continue
      alive++
      const at=q.pos.clone().sub(p.pos).applyQuaternion(inv)
      if(!p.gone&&Math.abs(at.x)<3.8&&Math.abs(at.z)<8.7&&at.y>.98&&at.y<6.12){
        aboard++
        this.distance=Math.max(this.distance,finishZ-q.pos.z)
        if(q.pos.z>=finishZ)arrived++
      }
    }
    this.alive=alive;this.aboard=aboard;this.arrived=arrived
    return arrived
  }
}
