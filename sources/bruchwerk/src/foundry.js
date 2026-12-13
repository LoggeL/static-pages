import {V,X,Q,clamp} from './math.js'
import {box,rod,pipe,quad,rail,ladder,beam} from './building.js'

export const foundry={
  id:'giesserei',name:'Gießerei',tag:'Flüssigmetall',casting:true,
  aim:[0,3.8,.56],yaw:.25,pitch:.49,distance:36.4,width:26.3,height:13,
  range:29,pan:[13,13],build:buildFoundry,
  hint:'Klicke zum Kippen auf einen Kessel. Ein zweiter Klick dreht ihn zurück. Bereits ausgetretenes Metall fließt weiter, bis es erstarrt.'
}
const cx=4.8,cy=7.21,cz=-6.37,wide=3.62,h=1.61,d=1.71
const capacity=wide*4*h*d,initial=capacity*.732
const pivot=side=>V(side*cx,cy,cz)

function buildFoundry(c){
  // The drive and axle are permanent equipment. The casting walls below
  // are individual destructible blocks, also sampled by the liquid solver.
  for(const side of [-1,1]){
    const x=side*cx
    const base=pivot(side)
    const actuator={manual:true,anchored:true,drive:side,machine:true,role:'drive',tough:Infinity}
    const plate=(dx,y,z,w,th,depth,skin)=>{
      const p=c.add('steel',x+dx,cy+y,cz+z,w,th,depth,skin,{...actuator,role:'vat',free:true,vat:side})
      return p
    }
    const floor=plate(0,-h-.19,0,wide+.68,.38,d*2+.72,'iron')
    for(let i=0;i<5;i++)box(floor,V(x+(i-2)*.79,cy-h-.44,cz),V(.23,.18,4.29),'rust')
    for(const a of [-1,1]){
      const flank=plate(a*(wide*.5+.169),0,0,.338,h*2,d*2+.72,'rust')
      const face=plate(0,0,a*(d+.18),wide,h*2,.36,'ink')
      for(let j=0;j<4;j++){
        const py=cy-h+.23+.88*j
        box(flank,V(x+a*(wide*.5+.372),py,cz),V(.12,.15,4.21),'iron')
        box(face,V(x,py,cz+a*2.091),V(4.29,.165,.11),'iron')
      }
      for(let j=0;j<6;j++){
        const px=x-1.785+j*.714
        box(face,V(px,cy,cz+2.123*a),V(.085,3.31,.15),'plate')
      }
      box(face,V(x,cy+.19,cz+a*2.22),V(3.88,1.3,.16),'red')
      quad(face,V(x,cy+.19,cz+a*2.313),V(a*2.17,0,0),V(0,1.01,0),'logo')
      for(const sign of [-1,1])box(face,V(x+sign*1.77,cy+.19,cz+a*2.31),V(.17,1.18,.076),'yellow')
      box(face,V(x,cy+h-.078,cz+a*2.042),V(4.45,.19,.33),'iron')
      quad(face,V(x,cy-1.03,cz+a*2.204),V(4.16*a,0,0),V(0,.27,0),'hazard')
      for(const v of [-1,1]){
        box(flank,V(x+a*(wide*.5+.04),cy+.28,cz+v*1.92),V(.26,2.77,.22),'oxide')
      }
      box(flank,V(x+a*(wide*.5+.13),cy+h,cz),V(.41,.19,4.52),'iron')
      pipe(flank,base.clone().addScaledVector(X,2.16*a),base.clone().addScaledVector(X,3.2*a),.57,'plate',0xffffff,24)
      const sx=x+3.1*a
      const post=c.add('steel',sx,cy*.5,cz,.92,cy,1.47,'ink',actuator)
      box(post,V(sx,.57,cz),V(1.54,1.14,2.24),'cement')
      for(let j=0;j<4;j++){
        box(post,V(sx,1.2+j*1.62,cz),V(1.05,.17,1.6),'zinc')
        box(post,V(sx,2+j*1.62,cz+.74),V(.22,1.52,.1),'yellow')
      }
      for(const sign of [-1,1])rod(post,V(sx,1.03,cz+sign*2.16),V(sx,cy-.15,cz),.44,.37,'yellow')
      pipe(post,V(sx-.57,cy,cz),V(sx+.57,cy,cz),.95,'yellow',0xffffff,24)
      for(const sign of [-1,1])pipe(post,V(sx+.57*sign,cy,cz),V(sx+.698*sign,cy,cz),.61,'ink',0xffffff,18)
      if(a===side){
        const sw=c.add('steel',sx,4.9,cz+1.23,1.36,1.78,.41,'red',actuator)
        quad(sw,V(sx,4.9,cz+1.443),V(1.09,0,0),V(0,1.33,0),'warn')
        box(post,V(sx,8.48,cz),V(.52,.25,.5),'beacon')
        ladder(post,V(a,0,0),sx+a*.62,1.14,cz,5.56)
      }
    }
    const bed=beam(c,V(x,.51,-6.11),V(x,-.093,4),.183,4.9,'steel','rust','bed')
    Object.assign(bed,{anchored:true,machine:true,tough:Infinity})
    const wall=(px,pz,w,l,outer=false)=>{
      const p=c.add('concrete',px,.63,pz,w,1.26,l,'cement',{role:'channel',tough:2.79})
      box(p,V(px,1.25,pz),V(w+.035,.12,l+.035),'iron')
      box(p,V(px,1.23,pz),V(w+.064,.083,l+.064),outer?'yellow':'oxide')
      for(let j=0;j<2;j++){
        const u=(j-.5)*.51
        box(p,V(px+(w>l?w*u:0),.67,pz+(l>w?l*u:0)),V(w>l?.12:w+.046,1.22,l>w?.12:l+.046),'frame')
      }
      return p
    }
    wall(x,-6.28,5.24,.39)
    for(const a of [-1,1]){
      for(let k=0;k<4;k++)wall(x+a*2.48,-4.8+2.48*k,.39,2.48)
      wall(x+a*3.13,3.84,.93,.4)
      for(let k=0;k<3;k++)wall(x+3.81*a,4.92+2.2*k,.4,2.2,true)
    }
    for(let k=-1;k<=1;k++){
      const cap=wall(x+k*2.41,10.43,2.41,.4,true)
      quad(cap,V(x+k*2.41,.77,10.654),V(2.07,0,0),V(0,.33,0),'hazard')
      if(k===0)box(cap,V(x,.22,10.68),V(1.58,.22,.11),'yellow')
    }
    const cat=c.add('steel',x,5.14,-10.16,9.6,.38,1.7,'plate',{machine:true,manual:true,anchored:true,tough:Infinity})
    rail(cat,V(x-4.8,5.33,-10.87),V(x+4.8,5.33,-10.87))
    box(cat,V(x+side*3.77,2.5,-10.2),V(.38,5.01,.44),'ink')
    for(let j=0;j<3;j++)
      pipe(cat,V(x-4.8,4.55-j*.5,-10.21),V(x+4.8,4.55-j*.5,-10.21),.19,j?'iron':'red')
  }
}

// Cross-section of a tilted rectangular crucible clipped by a horizontal
// free surface. Its area determines the liquid level for a given volume.
function section(angle,y){
  const u=Math.cos(angle),v=Math.sin(angle)
  const base=[[-h,-d],[h,-d],[h,d],[-h,d]].map(([a,b])=>[a*u-b*v,b*u+a*v])
  const poly=[]
  let rear=Infinity,front=-Infinity
  let a=base[3]
  for(const b of base){
    if((a[0]<y)!==(b[0]<y)){
      const z=a[1]+(b[1]-a[1])*(y-a[0])/(b[0]-a[0])
      rear=Math.min(z,rear);front=Math.max(z,front)
      poly.push([y,z])
    }
    if(b[0]<y)poly.push(b)
    a=b
  }
  let sum=0
  a=poly.at(-1)
  for(const b of poly){sum+=a[0]*b[1]-a[1]*b[0];a=b}
  return {volume:Math.abs(sum)*.5*wide,rear,front}
}
export function lineAt(angle,volume){
  let low=-3,high=3
  for(let i=0;i<18;i++){
    const middle=(low+high)*.5
    if(section(angle,middle).volume<volume)low=middle
    else high=middle
  }
  const level=(high+low)*.5
  const {rear,front}=section(angle,level)
  return [cy+level,cz+(Number.isFinite(rear)?rear:0),cz+(Number.isFinite(front)?front:0)]
}
const segments=36,strip=segments+2
class Ladle {
  constructor(s,side){
    const k=s.k
    this.side=side
    this.origin=pivot(side)
    this.body=k.assemble(s.parts.filter(p=>p.vat===side))
    this.offset=this.body.pos.clone().sub(this.origin)
    this.rot=Q();this.pos=V();this.velocity=V()
    this.angle=0;this.speed=0;this.open=false
    this.volume=initial
    this.falling=[];this.rate=0;this.flowTime=0
    this.updatePose(k)
    this.line=lineAt(0,initial)
  }
  updatePose(k){
    const q=this.rot.setFromAxisAngle(X,this.angle)
    const p=this.pos.copy(this.offset).applyQuaternion(q)
    const vel=this.velocity.set(0,-this.speed*p.z,this.speed*p.y)
    p.add(this.origin)
    p.toArray(k.io);q.toArray(k.io,3);vel.toArray(k.io,7)
    k.io[10]=this.speed;k.io[11]=k.io[12]=0
    k.api.drive(this.body.id)
    k.read(this.body)
  }
  step(s,dt){
    const goal=this.open?Math.PI*.4995:0
    if(this.angle!==goal||this.speed!==0){
      const diff=goal-this.angle
      this.speed+=clamp(clamp(diff*3.35,-.84,.49)-this.speed,-1.6*dt,1.93*dt)
      if(Math.abs(diff)<1.e-4||Math.abs(this.speed*dt)>Math.abs(diff)&&diff*this.speed>0){this.angle=goal;this.speed=0}
      else this.angle=clamp(this.angle+this.speed*dt,0,Math.PI*.5)
      this.updatePose(s.k)
    }
    const a=this.angle
    const lipY=cy+h*Math.cos(a)-d*Math.sin(a),lipZ=cz+d*Math.cos(a)+h*Math.sin(a)
    if(this.rate||this.speed||this.open)this.line=lineAt(a,this.volume)
    const head=clamp(this.line[0]-lipY,0,2.4)
    this.rate=head>.002&&this.volume>.001?Math.min(this.volume/dt,wide*2.52*head**1.5):0
    if(this.rate>0){
      const amount=this.rate*dt
      this.volume-=amount
      const speed=.62+Math.sqrt(19.62*head)*.69
      this.falling.push({age:0,y:lipY+head*.39,z:lipZ+.11,vy:-.34-speed*Math.sin(a)*.35,
        vz:speed*(.66+.23*Math.cos(a)),amount,thick:head*.59})
    }
    this.flowTime-=dt
    for(const f of this.falling){
      f.age+=dt
      f.y+=f.vy*dt-4.905*dt*dt;f.vy-=9.81*dt;f.z+=f.vz*dt
      const bed=clamp(.059*(4-f.z),0,.61)
      if(f.y>bed+.06)continue
      s.k.api.castPour(this.origin.x,f.z,f.amount,f.vz)
      f.landed=true
      if(this.flowTime<=0&&f.amount>.0015){
        this.flowTime=.071
        const point=V(this.origin.x+1.53*Math.sin(s.time*37),bed+.37,f.z)
        s.effect('splash',point,clamp(f.amount*13,.16,1.18),'steel')
      }
    }
    if(this.falling.length)this.falling=this.falling.filter(f=>!f.landed)
  }
  encode(a,start){
    a.set([...this.line,this.volume],start)
    const list=this.falling,n=list.length
    a.set([this.angle,this.rate,n,+this.open],start+4)
    // Keep an actual flight history, so a closing tap cuts the stream off
    // at its source and the detached tail continues down to the floor.
    for(let i=0;i<segments;i++){
      const bin=list[Math.round((n-1)*i/(segments-1))],k=start+8+i*4
      if(bin)a.set([bin.y,bin.z,bin.thick,bin.age],k)
      else a.fill(0,k,k+4)
    }
  }
}

export class Casting {
  constructor(s){
    const {api}=s.k,buf=api.memory.buffer
    api.castReset()
    this.ladles=[new Ladle(s,-1),new Ladle(s,1)]
    this.width=104;this.height=96;this.casting=true;this.segments=segments
    this.cells=new Float32Array(buf,api.castData(),this.width*this.height*4)
    this.report=new Float32Array(buf,api.castReport(),8)
    this.jets=new Float32Array(2*strip*4)
    this.capacity=initial*2
    this.settled=0
    this.encode()
  }
  turn(s,side){
    const pit=this.ladles[side<0?0:1]
    pit.open=!pit.open
    s.effect('gate',pit.origin,.88,'steel')
    this.encode()
  }
  get active(){
    return this.report[5]>.002||this.ladles.some(p=>p.speed||p.rate||p.falling.length||p.angle!==(p.open?Math.PI*.4995:0))
  }
  get inFlight(){return this.ladles.reduce((v,p)=>v+p.falling.reduce((a,f)=>a+f.amount,0),0)}
  get remaining(){return this.ladles[0].volume+this.ladles[1].volume}
  encode(){
    this.ladles[0].encode(this.jets,0)
    this.ladles[1].encode(this.jets,strip*4)
  }
  step(s,dt){
    for(const pit of this.ladles)pit.step(s,dt)
    const before=this.report[1]+this.report[2]
    s.k.api.castStep(dt)
    const change=Math.abs(this.report[1]+this.report[2]-before)/dt
    const closed=this.ladles.every(p=>!p.open&&!p.angle&&!p.falling.length)
    this.settled=closed&&change<.095?this.settled+dt:0
    this.encode()
  }
}
