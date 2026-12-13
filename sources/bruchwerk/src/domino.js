import {V,Y,Q} from './math.js'
import {box,quad,pipe} from './building.js'
import {boxFaces,solid} from './fracture.js'

// A mirrored pair of switchbacks. Only the initial poses are specified.
// Success depends entirely on the contacts between the falling plates.
export const domino={
  id:'fallwerk',name:'Fallwerk',tag:'Kettenreaktion',domino:true,
  aim:[0,1.42,.65],yaw:.085,pitch:.705,ballScale:.29,distance:48.6,width:39,height:8,range:32,pan:[19,16],
  build:buildDomino,hint:'Die breite rote Startplatte steht vor beiden Reihen. Von vorn getroffen kann sie beide Bahnen auf einmal in Bewegung setzen.'
}
const turn=3.48,dx=1.09
function route(){
  const path=[]
  for(let i=0;i<13;i++)path.push([1.54,8.35-i*dx,0])
  const z0=path.at(-1)[1]
  for(let i=1;i<=11;i++){
    const a=i*Math.PI/11
    path.push([1.54+turn*(1-Math.cos(a)),z0-turn*Math.sin(a),a])
  }
  for(let i=1;i<=7;i++)path.push([1.54+2*turn,z0+i*dx,Math.PI])
  const z1=path.at(-1)[1]
  for(let i=1;i<=11;i++){
    const a=Math.PI-i*Math.PI/11
    path.push([1.54+turn*(3+Math.cos(a)),z1+turn*Math.sin(a),a])
  }
  for(let i=1;i<=9;i++)path.push([1.54+4*turn,z1-i*dx,0])
  return path
}
export const lane=route()
export const totalTiles=lane.length*2

function buildDomino(c){
  const first=c.add('steel',0,1.92,9.82,5.1,3.83,.56,'red',{
    role:'starter',mass:5100,domino:true,free:true,manual:true,anchored:true,friction:.87,bounce:.055,tough:14})
  for(const s of [-1,1]){
    box(first,V(0,1.88,9.82+s*.29),V(4.44,2.52,.04),'ink')
    quad(first,V(0,1.9,9.82+s*.327),V(3.21*s,0,0),V(0,1.66,0),'logo')
    for(const y of [.23,3.59])quad(first,V(0,y,9.82+s*.32),V(4.86*s,0,0),V(0,.29,0),'hazard')
    box(first,V(2.44*s,1.92,9.82),V(.23,3.86,.62),'yellow')
  }
  const warm=[0xffbb0e,0xff950d,0xf3631b,0xd64623,0xe45a17,0xf99816]
  const cold=[0x17bdd8,0x139bdd,0x086cbc,0x364ba8,0x247add,0x04aac6]
  for(const s of [-1,1]){
    const colors=s<0?warm:cold
    for(const [i,[rx,z,angle]] of lane.entries()){
      const x=rx*s,h=2.78+i*.023,d=.347+i*.0017,w=1.83
      const axis=V(s*Math.cos(angle),0,Math.sin(angle)),dir=V(s*Math.sin(angle),0,-Math.cos(angle))
      const q=Q().setFromAxisAngle(Y,-angle*s)
      const shape=solid(boxFaces(V(w,h,d)).map(f=>({points:f.points.map(v=>v.clone().applyQuaternion(q))})))
      const color=colors[Math.floor(i/9)]
      const p=c.add('steel',x,h*.5+.002,z,0,0,0,'enamel',{
        role:'tile',domino:true,free:true,manual:true,anchored:true,bounce:.062,friction:.92,
        mass:1320*h/2.95,tough:13,solid:shape,side:s,order:i,tint:color})
      const local=(u,y,v)=>V(x,y,z).addScaledVector(axis,u).addScaledVector(dir,v)
      for(const sign of [-1,1]){
        box(p,local(0,sign===1?h-.23:.22,0),V(w+.025,.112,d+.024),'ink',0xffffff,q)
        if(i%5===0)quad(p,local(0,h*.72,sign*(d*.5+.009)),axis.clone().multiplyScalar(-s*sign*1.36),V(0,.28,0),'hazard')
        for(const y of [.22,h-.23]){
          const a=local(.7,y,sign*d*.5)
          pipe(p,a,a.clone().addScaledVector(dir,.038*sign),.04,'zinc',0xffffff,6)
        }
      }
    }
    const [ex,ez]=lane.at(-1),x=ex*s,z=ez-1.6
    // Each glass column carries a cap. Once its lower panes shatter the
    // remaining panes and caps become falling loads of their own.
    for(let i=-1;i<=1;i++){
      const tx=x+1.14*i
      for(let j=0;j<4;j++){
        const y=.86+j*1.72
        const pane=c.add('glass',tx,y,z,1.14,1.72,.26,'curtain',{role:'finish',side:s,tint:s<0?0xffd692:0x9fe5ff,tough:.068})
        for(const side of [-1,1]){
          box(pane,V(tx+side*.553,y,z),V(.038,1.72,.295),'zinc')
          box(pane,V(tx,y+.835*side,z),V(1.14,.051,.292),'iron')
        }
        if(j===0)quad(pane,V(tx,y,z+.142),V(.91,0,0),V(0,.35,0),'stripes')
      }
      const top=c.add('steel',tx,7.23,z,1.14,.7,.84,'enamel',{role:'cap',side:s,tint:colors[0],mass:132})
      box(top,V(tx,7.64,z),V(1.15,.11,.92),'iron')
      if(i===0)box(top,V(tx,7.84,z),V(.26,.31,.26),'beacon')
    }
  }
}

export function toppled(p){
  if(p.gone)return false
  // dot(local up, world up) computed without allocating a vector.
  return 1-2*(p.rot.x*p.rot.x+p.rot.z*p.rot.z)<.62
}
