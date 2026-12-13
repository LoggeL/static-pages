import {V,X,Y,Z,Q,rng} from './math.js'
import {box,rod,pipe,quad,beam} from './building.js'
import {boxFaces,solid} from './fracture.js'

// Additional neighbourhoods share the same collision world as the central
// towers. Upland farms, brick housing and the port use independent load zones.
const pick=(r,items)=>items[Math.floor(r()*items.length)]
export function outskirtsType(i,j){
  const r=rng((i+11)*14519+(j+9)*7103)
  if(i===-6)return [-5,-2,2,5].includes(j)?'=':'~'
  if(i< -6)return pick(r,i===-7?'CYIYCCP':'IICYPIMY')
  if(j===-7&&i%2===0||j===-6&&i===-3)return 'V'
  if(j===-6&&i===4||j===6&&i===-2||i===8&&j===0)return 'D'
  if(j<=-5)return pick(r,'IIPYYMPR')
  if(j>=4)return pick(r,'RRRMMPIR')
  if(i>=5)return pick(r,'MMRMIMPR')
  return pick(r,'IYMPC')
}

function houses(c,lot,r){
  const {x,z}=lot
  lot.w=22;lot.d=17;lot.height=8.36
  const tiles=pick(r,['oxide','plate','iron'])
  const wall=pick(r,['factoryWall','porcelain','porcelain'])
  for(const s of [-1,1]){
    const cx=x+s*5.49,h=6.01
    const front=[]
    const tint=pick(r,[0xbfc6bf,0xe9c9ad,0xe2e1cd,0xb5c6cf])
    for(const a of [-1,1]){
      const facade=c.add('brick',cx,h*.5,z+7.13*a,9.86,h,.42,wall,{role:'panel',tint})
      front.push(facade)
      box(facade,V(cx,h*.495,z+7.34*a),V(10,.2,.21),'cement')
      if(a>0){
        box(facade,V(cx+1.79,1.22,z+7.38),V(1.63,2.44,.14),'dark')
        box(facade,V(cx+1.79,2.53,z+7.96),V(2.42,.19,1.35),'plate')
      }
      const gable=c.add('brick',cx+4.72*a,h*.5,z,.42,h,13.84,wall,{role:'panel',tint})
      gable.extras.push({type:'triangle',points:[V(cx+4.72*a,h,z-7.33),V(cx+4.72*a,h+2.32,z),V(cx+4.72*a,h,z+7.33)],skin:'brick'})
    }
    const ridge=V(cx,h+2.3,z)
    const roof=[]
    for(const [j,a] of [-1,1].entries()){
      const cap=beam(c,ridge,V(cx,h-.04,z+7.81*a),.26,10.43,'plate',tiles,'roof')
      c.link(front[j],cap,.91)
      roof.push(cap)
      box(cap,V(cx,h-.16,z+7.75*a),V(10.49,.18,.22),'iron')
      if(a<0)box(cap,V(cx+2.8,h+2.03,z-3.1),V(.95,2.46,1.11),'brick')
    }
    c.link(roof[0],roof[1],1.28,false)
  }
}
function apartments(c,lot,r){
  const {x,z}=lot
  const w=lot.w=15+Math.floor(r()*6),d=lot.d=12+Math.floor(r()*6)
  const n=3+Math.floor(r()*5),trim=pick(r,['ink','red','dark','zinc','white'])
  const skin=pick(r,['factoryWall','porcelain','mirror','porcelain'])
  const tint=pick(r,[0xddccbb,0xb6c4cd,0xeeeeee,0xcac1b2])
  lot.height=n*3.6
  for(let k=0;k<n;k++){
    const y=k*3.6
    for(const a of [-1,1]){
      const post=c.add('brick',x,y+1.61,z+(d*.5-.26)*a,w,3.22,.52,skin,{tint,role:'panel',floor:k})
      c.add('brick',x+(w*.5-.26)*a,y+1.61,z,.52,3.22,d-1.04,skin,{tint,role:'panel',floor:k})
      if(!k)box(post,V(x,y+1.44,z+a*(d*.5+.09)),V(2.69,2.88,.18),'glassDark')
      else if(a>0&&skin==='porcelain'){
        box(post,V(x+3,y,z+d*.5+.56),V(4.32,.22,1.33),'cement')
        box(post,V(x+3,y+.62,z+d*.5+1.16),V(4.32,1,.12),trim)
      }
    }
    for(const a of [-1,1]){
      const p=c.add('concrete',x+w*.25*a,y+3.41,z,w/2,.38,d,trim,{role:k===n-1?'roof':'deck',floor:k})
      if(k===n-1){
        box(p,V(x+w*.27*a,y+3.86,z),V(2.94,.83,4.52),'plate')
        box(p,V(x+w*.27*a,y+4.29,z),V(3.21,.2,4.77),'ink')
      }
    }
  }
}

function workshop(c,lot,r){
  const {x,z}=lot,w=lot.w=21.6,d=lot.d=18
  const h=7+Math.floor(r()*5)
  lot.height=h+2.2
  const skin=pick(r,['container','blue','shed'])
  const tint=skin==='container'?pick(r,[0xad5a3f,0x485c71,0xab9575]):0xffffff
  for(let i=0;i<3;i++){
    const px=x+(i-1)*7.2
    const walls=[]
    for(const a of [-1,1]){
      const p=c.add('steel',px,h/2,z+a*(d/2-.23),7.2,h,.46,skin,{role:'panel',tint})
      walls.push(p)
      box(p,V(px,h-.93,z+a*d/2),V(6.78,1.29,.1),'glassDark')
      if(a===1){
        box(p,V(px,2.53,z+d/2+.11),V(5.41,5.06,.22),'frame')
        box(p,V(px,2.31,z+d/2+.23),V(4.54,4.62,.12),'shutter')
        box(p,V(px,5.07,z+d/2+.26),V(5.68,.22,.33),'yellow')
      }
    }
    for(const a of [-1,1])if(i===0&&a<0||i===2&&a>0)
      for(let j=0;j<3;j++){
        const side=c.add('steel',x+a*(w*.5-.22),h*.5,z+(j-1)*5.69,.44,h,5.69,skin,{role:'panel',tint})
        box(side,V(x+a*w*.5,h-.95,side.pos.z),V(.16,1.16,4.9),'glassDark')
      }
    for(const a of [-1,1]){
      const p=beam(c,V(px-3.6,h,z+a*d*.25),V(px+3.6,h+2.21,z+a*d*.25),.29,d*.5,'plate','zinc','roof')
      box(p,V(px+3.51,h+1.04,p.pos.z),V(.17,2.09,d*.5),'glassDark')
      c.link(walls[a>0?1:0],p,1.19)
      if(a===1)for(const wall of walls)wall.extras.push({type:'triangle',
        points:[V(px-3.6,h,wall.pos.z),V(px+3.6,h+2.21,wall.pos.z),V(px+3.6,h,wall.pos.z)],skin})
    }
  }
}

function gantry(c,lot){
  const {x,z}=lot
  lot.w=22;lot.d=16;lot.height=19.75
  for(const a of [-1,1]){
    const px=x+a*9.39
    for(const j of [-1,1]){
      const pz=z+5.88*j
      for(let k=0;k<4;k++){
        const p=c.add('steel',px,2.1+4.2*k,pz,1.08,4.2,1.09,'yellow',{role:'post'})
        box(p,V(px,k*4.2+.22,pz),V(1.53,.39,1.66),'frame')
        rod(p,V(px,k*4.2,pz),V(px,k*4.2+4.2,z-5.88*j),.34,.3,'yellow')
      }
    }
    c.add('steel',px,17.42,z,1.39,1.24,13.42,'yellow',{role:'deck'})
  }
  for(const a of [-1,1]){
    const rail=c.add('steel',x,18.75,z+4.39*a,22,1.42,1.05,'yellow',{role:'deck'})
    box(rail,V(x,19.5,rail.pos.z),V(22,.31,1.09),'iron')
    for(let i=-1;i<=1;i++)quad(rail,V(x+i*7,18.74,rail.pos.z+.543*a),V(5.71*a,0,0),V(0,.84,0),'hazard')
  }
  const cap=c.add('steel',x-3.11,20.44,z,3.9,1.96,10.32,'red',{role:'hoist'})
  box(cap,V(x-3.11,21.6,z),V(4.34,.38,10.67),'frame')
  box(cap,V(x-3.11,20.29,z+5.33),V(3.7,1.23,.46),'glass')
  const boxcar=c.add('steel',x-3.11,7.88,z,6.12,2.6,2.55,'container',{role:'crate',tint:0xbe4f28,manual:true})
  for(const a of [-1,1])for(const j of [-1,1]){
    const p=V(x-3.11+2.67*a,9,z+j)
    rod(boxcar,p,V(p.x,19.56,z+j*2.39),.057,.057,'iron')
  }
  c.link(cap,boxcar,.23)
  for(const a of [-1,1])for(let i=-1;i<=1;i++){
    c.add('steel',x+3.39*i,1.27,z+9.3*a,3.28,2.54,5.51,'container',{role:'crate',mass:4420,tint:i===0?0xc5592e:0x487182})
  }
}
function canalBridge(c,lot){
  const {x,z}=lot
  lot.w=36;lot.d=10;lot.height=10
  for(const a of [-1,1]){
    for(const i of [-1,1]){
      const col=c.add('concrete',x+a*12.6,1.81,z+3.28*i,1.56,3.62,1.81,'concrete',{role:'post'})
      box(col,V(col.pos.x,.78,col.pos.z),V(1.71,.42,1.93),'yellow')
    }
  }
  const arch=t=>5.3+4.41*Math.sin(Math.PI*t/10)
  for(let j=0;j<10;j++){
    const px=x+(j-4.5)*3.6
    for(const a of [-1,1]){
      const p=c.add('concrete',px,4.01,z+a*2.23,3.6,.78,4.46,'cement',{role:'deck',jointFactor:2})
      box(p,V(px,4.42,p.pos.z),V(3.61,.045,4.45),'road')
      box(p,V(px,4.46,z+.21*a),V(1.94,.04,.13),'line')
      const at=t=>V(x+(t-5)*3.6,arch(t),z+4.25*a)
      const foot=V(px-1.8,4.42,z+4.25*a)
      rod(p,at(j),at(j+1),.43,.57,'red')
      rod(p,foot,at(j),.25,.25,'ink')
      rod(p,foot,at(j+1),.19,.24,'red')
    }
  }
}

function turbine(c,lot){
  const {x,z}=lot
  lot.w=23;lot.d=7;lot.height=44
  const head=V(x,30.2,z+3.46)
  for(let i=0;i<7;i++){
    const p=c.add('concrete',x,2.1+i*4.2,z,1.92,4.2,1.92,'white',{role:'column',custom:true})
    pipe(p,V(x,i*4.2,z),V(x,(i+1)*4.2,z),1.81-i*.146,i<1?'red':'white',0xffffff,12,1.81-(i+1)*.146)
    box(p,V(x,1.6+i*4.2,z+.96),V(.19,.62,.22),'zinc')
  }
  const nacelle=c.add('steel',x,30.29,z,2.86,1.78,5.67,'white',{role:'nacelle'})
  box(nacelle,V(x,31.29,z-1.6),V(1.46,.29,1.64),'frame')
  box(nacelle,V(x,31.67,z-1.6),V(.27,.44,.27),'beacon')
  const rotor={anchor:nacelle,origin:head,members:[],omega:.64+x*.00053,free:false}
  const hub=c.add('steel',head.x,head.y,head.z,1.36,1.36,1.2,'ink',{manual:true,anchored:true,free:true,rotor,role:'hub',mass:1602})
  rotor.members.push(hub)
  pipe(hub,head,head.clone().addScaledVector(Z,1.3),1.06,'red',0xffffff,12,.21)
  for(let i=0;i<3;i++){
    const a=2*Math.PI*i/3+.23
    const dir=V(Math.sin(a),Math.cos(a),0)
    const center=head.clone().addScaledVector(dir,7)
    const q=Q().setFromAxisAngle(Z,-a)
    const shape=solid(boxFaces(V(1,12.58,.44)).map(f=>({points:f.points.map(v=>v.clone().applyQuaternion(q))})))
    const blade=c.add('steel',center.x,center.y,center.z,0,0,0,'white',{
      role:'blade',mass:1440,free:true,manual:true,anchored:true,rotor,solid:shape})
    for(const n of [10.33,12.15])box(blade,head.clone().addScaledVector(dir,n),V(1.13,1.18,.5),'red',0xffffff,q)
    rotor.members.push(blade)
    c.link(hub,blade,.45)
  }
}
export const builders={R:houses,M:apartments,I:workshop,Y:gantry,'=':canalBridge,V:turbine}
export function attachRotors(sim){
  const rotors=sim.parts.filter(p=>p.role==='hub'&&p.rotor).map(p=>p.rotor)
  for(const a of rotors){
    a.body=sim.k.assemble(a.members)
    for(const p of a.members)for(const e of p.edges)e.internal=true
    a.base=a.body.pos.clone().sub(a.origin)
    a.rot=Q();a.p=V();a.v=V()
    driveRotor(sim.k,a,0)
  }
  return rotors
}
export function driveRotor(k,a,t){
  const q=a.rot.setFromAxisAngle(Z,t*a.omega)
  const p=a.p.copy(a.base).applyQuaternion(q)
  const vel=a.v.set(-p.y*a.omega,p.x*a.omega,0)
  p.add(a.origin)
  p.toArray(k.io);q.toArray(k.io,3);vel.toArray(k.io,7)
  k.io[10]=k.io[11]=0;k.io[12]=a.omega
  k.api.drive(a.body.id)
  k.read(a.body)
}
export function detachRotor(k,a){
  if(a.free)return
  a.free=true
  k.remove(a.body)
  k.assemble(a.members,a.body)
}
