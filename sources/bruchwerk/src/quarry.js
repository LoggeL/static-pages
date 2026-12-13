import {V,X,Y,Z,Q,rng} from './math.js'
import {boxFaces,clip,solid} from './fracture.js'
import {box,pipe,quad,rail,ladder,rod} from './building.js'

// A three-carriage drop rig over a test basin. The moment of release is the
// only scripted event. All contacts, immersion, waves and spills follow from
// the same solid and liquid states the camera sees.
export const quarry={
  id:'steinbruch',name:'Steinbruch',tag:'Schwallwelle',water:5.59,surge:true,
  aim:[0,12.4,-12],distance:86,yaw:-.31,pitch:.375,width:64,height:39,range:60,pan:[36,38],
  lightScale:1.75,airScale:.61,scale:1.39,build:quarryRig,
  hint:'Klicke auf die roten Kupplungen, um die Felsen auszuklinken. Die Welle schwappt über das helle Wehr. Du kannst auch direkt in den Fels schneiden.'
}

function basalt(w,h,d,r){
  const half=V(w*.5,h*.5,d*.5)
  let faces=boxFaces(half.clone().multiplyScalar(2))
  // Trim the corners and selected edges in local unit-box coordinates.
  for(const a of [-1,1])for(const b of [-1,1])for(const c of [-1,1]){
    const raw=V(a*(.77+.38*r())/half.x,b*(.8+.45*r())/half.y,c*(.78+.48*r())/half.z)
    const limit=(1.61+r()*.42)/raw.length()
    faces=clip(faces,raw.normalize(),limit)
  }
  for(const a of [-1,1])for(const b of [-1,1]){
    const raw=V(a/half.x,(r()-.5)*.24/half.y,b/half.z)
    const limit=(1.28+.46*r())/raw.length()
    faces=clip(faces,raw.normalize(),limit)
  }
  return solid(faces.map(f=>({...f,inside:false})))
}

function quarryRig(c){
  const r=rng(4113)
  const fixed={machine:true,manual:true,anchored:true,role:'basin',tough:Infinity}
  const wall=c.add('concrete',0,3.025,0,44.1,6.05,1.58,'cement',fixed)
  for(let i=0;i<16;i++){
    const x=(i-7.5)*2.75
    box(wall,V(x,5.87,.81),V(2.74,.34,.12),'white')
    box(wall,V(x,4.87,.79),V(2.73,1.2,.06),'ink')
    if(i%4===0)quad(wall,V(x+4.03,4.88,.84),V(3.2,0,0),V(0,.63,0),'hazard')
    box(wall,V(x-1.355,2.4,.89),V(.09,4.78,.23),'frame')
  }
  c.add('concrete',0,5.4,-32.55,48,10.8,1.9,'cliff',fixed)
  const columns=[]
  for(const side of [-1,1]){
    const bank=c.add('concrete',side*24,4.01,-16.2,4,8.02,33.2,'cement',fixed)
    const walk=c.add('concrete',side*24,1.75,13.8,4,3.5,26.8,'cement',fixed)
    for(const [object,y,z1,z2] of [[bank,8.02,-31.2,-.12],[walk,3.5,.6,27.18]]){
      const x=side*24
      box(object,V(x,y+.021,(z1+z2)*.5),V(4.09,.064,z2-z1),'road')
      rail(object,V(x-side*1.72,y+.084,z1),V(x-side*1.72,y+.084,z2))
      for(let z=z1+.27;z<z2;z+=3.8){
        box(object,V(side*21.84,y*.5,z),V(.29,y,.34),'concrete')
        box(object,V(side*21.83,y-.33,z),V(.32,.23,.38),'yellow')
      }
    }
    const foot=[]
    for(const offset of [-1,1]){
      const x=23.8*side,z=-16+offset*4
      for(let i=0;i<5;i++){
        const y=8.02+5.42*i
        const part=c.add('steel',x,y+2.71,z,1.46,5.42,1.5,'yellow',{role:'pillar',anchored:i===0,tough:2.86})
        for(const a of [-1,1]){
          box(part,V(x+.73*a,y+2.71,z),V(.19,5.4,1.74),'crane')
          rod(part,V(x+.87*a,y,z),V(x+.87*a,y+5.42,z-offset*8),.22,.25,'yellow')
        }
        box(part,V(x,y+.185,z),V(1.81,.37,1.88),'frame')
        if(!i)quad(part,V(x,y+.97,z+.778),V(1.45,0,0),V(0,.78,0),'hazard')
        if(i%2===0)rod(part,V(x,y,z),V(x,y,z-offset*8),.44,.45,'frame')
        if(i===4)foot.push(part)
      }
    }
    const cross=c.add('steel',23.8*side,35.87,-16,2.46,1.5,10.71,'ink',{role:'portal'})
    columns.push(cross)
    for(const p of foot)c.link(p,cross,2.2)
    ladder(cross,Z,23.72*side,8.02,-11.08,28.46,.86)
    for(const a of [-1,1]){
      const p=V(23.8*side,36.61,-16+a*4.77)
      pipe(cross,p,p.clone().addScaledVector(Y,.72),.12,'iron')
      box(cross,p.clone().addScaledVector(Y,.79),V(.36,.23,.32),'beacon')
    }
  }
  const span=[]
  for(let i=0;i<13;i++){
    const x=(i-6)*3.54
    const p=c.add('steel',x,35.87,-16,3.54,1.5,3.4,'crane',{role:'portal',manual:true,anchored:false})
    if(i)c.link(span[i-1],p,4.8,false)
    if(i===0||i===12)c.link(p,columns[+(i===12)],3.8,false)
    span.push(p)
    for(const a of [-1,1]){
      const z=-16+a*1.72
      box(p,V(x,35.22,z),V(3.54,.22,.46),'ink')
      box(p,V(x,36.6,z),V(3.54,.19,.52),'zinc')
      box(p,V(x-1.63,35.87,z),V(.15,1.55,.14),'yellow')
      rod(p,V(x-1.65,35.22,z),V(x+1.66,36.54,z),.14,.16,'yellow')
    }
    box(p,V(x,36.76,-16),V(3.53,.24,2.51),'iron')
    rail(p,V(x-1.77,36.82,-14.57),V(x+1.77,36.82,-14.57),1.08)
    if(i===6)quad(p,V(0,35.87,-14.1),V(3.24,0,0),V(0,1.26,0),'logo')
  }
  const specs=[[-13.7,18.6,10.7,10.8,10.25],[0,21.2,12.43,11.67,12.8],[13.7,16.3,10.95,9.79,11.12]]
  for(const [i,[x,y,w,h,d]] of specs.entries()){
    const top=y+.5*h,z=-16
    const carriage=c.add('steel',x,33.97,z,6.42,2.3,4.1,'yellow',{manual:true,role:'winch'})
    c.link(span[2+4*i],carriage,4.56)
    for(const a of [-1,1]){
      const u=x+a*2.15
      pipe(carriage,V(u,34.8,z+2.14),V(u,34.8,z+2.58),.97,'iron',0xffffff,20)
      pipe(carriage,V(u,34.8,z+2.61),V(u,34.8,z+2.66),.51,'zinc',0xffffff,20)
      box(carriage,V(u,32.87,z),V(.81,.8,4.56),'frame')
      box(carriage,V(x,33.6,z+a*2.071),V(2.81,.52,.11),'ink')
      for(let l=0;l<4;l++)box(carriage,V(x+l*.52-.76,33.6,z+a*2.14),V(.24,.23,.06),'light')
    }
    const shape=basalt(w,h,d,r)
    const center=V(x,y,z).add(shape.center)
    const rock=c.add('concrete',center.x,center.y,center.z,0,0,0,'cliff',{
      manual:true,anchored:false,role:'boulder',solid:shape,density:2635,tough:2.7,
      tint:[0xc3bbae,0xa9b8cb,0xb8b3a5][i],lift:3.72
    })
    const latch=c.add('steel',x,top+1.26,z,6.4,2.52,4.13,'red',{
      manual:true,anchored:false,role:'latch',trip:rock,tough:2.65
    })
    c.link(carriage,latch,.67)
    c.link(latch,rock,2.42)
    for(const a of [-1,1]){
      for(const b of [-1,1]){
        const a0=V(x+a*2.3,top+2.52,z+1.53*b)
        pipe(latch,a0,V(x+a*2.13,32.9,z+b*1.63),.092,'iron',0xffffff,7)
        box(latch,a0,V(.72,.49,.69),'zinc')
      }
      const zf=z+a*2.15
      quad(latch,V(x,top+.51,zf),V(a*5.96,0,0),V(0,.5,0),'stripes')
      box(latch,V(x,top+1.67,zf),V(4.4,.87,.19),'frame')
      for(let n=0;n<i+1;n++)box(latch,V(x+(n-i*.5)*.71,top+1.67,zf+a*.116),V(.42,.58,.12),'light')
      box(latch,V(x+2.89*a,top+1.52,z),V(.59,1.34,4.46),'red')
    }
  }
}
