import * as T from 'three'
import {height,biome,camps} from './terrain.js'
import {clamp,damp,wrap,smooth,mix,dist,v3,DEG} from './math.js'
import {species} from './species.js'
import {hullGap} from './swim-space.js'

export const zoneNames={ridge:'Roter Grat',lake:'Bernsteinsee',forest:'Farnhain',swamp:'Nebelsumpf',valley:'Breittal'}

// Grid broadphase for the player's cylinder, animal movement and sight lines.
export function makeSpace(objects){
  const cells=new Map(),index=(x,z)=>Math.floor(x/9)+1024*Math.floor(z/9)
  for(const o of objects){
    const limit=o.r+2.7
    o.g=height(o.x,o.z)
    for(let i=Math.floor((o.x-limit)/9);i<=Math.floor((o.x+limit)/9);i++)
      for(let j=Math.floor((o.z-limit)/9);j<=Math.floor((o.z+limit)/9);j++){
        const key=i+1024*j
        if(!cells.has(key))cells.set(key,[])
        cells.get(key).push(o)
      }
  }
  const empty=[]
  function blocked(x,z,r=.37,y=-Infinity){
    const list=cells.get(index(x,z))||empty
    for(const o of list)if(o.g+o.h>y+.16&&(x-o.x)**2+(z-o.z)**2<(o.r+r)**2)return true
    return false
  }
  function march(from,dir,maxDistance){
    // Accurately intersect the terrain and cylinders, even along grazing rays.
    let lastCell=-1e9,stop=maxDistance
    const {x:ox,y:oy,z:oz}=from,{x:dx,y:dy,z:dz}=dir,l=dx*dx+dz*dz
    for(let t=.06;t<stop;){
      const x=ox+t*dx,y=oy+t*dy,z=oz+t*dz
      const floor=height(x,z)
      if(y<floor-.034){
        let close=Math.max(0,t-1.42),far=t
        for(let i=0;i<5;i++){
          const mid=(close+far)*.5
          if(oy+dy*mid<height(ox+dx*mid,oz+dz*mid))far=mid;else close=mid
        }
        return far
      }
      const cell=index(x,z)
      if(lastCell!==cell){
        lastCell=cell
        const local=cells.get(cell)||empty
        for(const o of local){
          const a=o.x-ox,b=o.z-oz,proj=a*dx+b*dz
          const c=a*a+b*b-o.r*o.r
          const disc=proj*proj-l*c
          if(disc<0||l<1e-8)continue
          const near=(proj-Math.sqrt(disc))/l,far=(proj+Math.sqrt(disc))/l
          if(far<=.05||near>=stop)continue
          let entry=Math.max(.04,near),exit=far
          const low=o.g-.33,high=o.g+o.h
          if(Math.abs(dy)>.000001){
            const s1=(low-oy)/dy,s2=(high-oy)/dy
            entry=Math.max(entry,Math.min(s1,s2));exit=Math.min(exit,Math.max(s1,s2))
          }else if(oy<low||oy>high)continue
          if(entry<=exit&&entry<stop)stop=entry
        }
      }
      t+=clamp((y-floor)*.49,.18,1.35)
    }
    return stop
  }
  const dir=v3()
  function occluded(from,to){
    dir.subVectors(to,from)
    const length=dir.length()
    if(length<.1)return false
    dir.multiplyScalar(1/length)
    return march(from,dir,length)<length-.123
  }
  return {blocked,occluded,march}
}

export class Explorer{
  constructor(space,flora,fx){
    this.space=space;this.flora=flora;this.fx=fx;this.reset()
  }
  reset(){
    Object.assign(this,{x:0,z:0,y:height(0,0),yaw:.18,pitch:-.128,vy:0,dx:0,dz:0,speed:0,bob:0,
      crouch:false,low:false,sprint:false,water:false,swim:false,grounded:true,exhausted:false,
      stamina:100,hp:100,noise:0,cover:0,energy:1,damageFlash:0,blink:0,timeSinceDamage:100,
      shake:0,lean:0,eye:1.715,swayF:0,aim:0,binocular:false,optic:0,zoom:3,reticle:0,tower:null,
      kickX:0,kickZ:0,footfall:0,velocityX:0,velocityZ:0,card:0,vis:1})
  }
  warp(x,z,yaw=0,y=height(x,z)){
    Object.assign(this,{x,z,y,yaw,pitch:-.11,dx:0,dz:0,vy:0,kickX:0,kickZ:0,crouch:false,low:false,
      eye:1.72,speed:0,stamina:100,blink:1,shake:0,grounded:true,binocular:false,swim:false,water:y<-.06,optic:0,tower:null})
  }
  jump(){
    if(!this.grounded||this.swim||this.tower||this.stamina<12)return
    if(this.low){this.low=false;return}
    this.vy=5.1;this.stamina-=12;this.grounded=false;this.fx('jump')
  }
  hurt({damage,dx,dz}){
    if(this.tower)return
    this.hp=clamp(this.hp-damage,0,100)
    this.kickX=dx*8.15;this.kickZ=dz*8.15;this.vy=Math.max(this.vy,2.38)
    this.grounded=false;this.damageFlash=1;this.timeSinceDamage=0
    this.shake=.087;this.binocular=false
    this.fx('hurt')
  }
  update(dt,control,animals,t,settings){
    const keys=control.keys
    const key=k=>keys.has(k)?1:0
    const modifiers=(this.binocular?1/this.zoom:mix(1,.407,this.aim))*settings.sensitivity
    const invert=settings.invert?-1:1
    const mx=(control.lookX*.00227+((key('ArrowRight')-key('ArrowLeft'))*1.72+control.stickRX*2.7)*dt)*modifiers
    const my=(control.lookY*.00227+((key('ArrowDown')-key('ArrowUp'))*1.26+control.stickRY*1.97)*dt)*modifiers*invert
    this.yaw=wrap(this.yaw+mx);this.pitch=clamp(this.pitch-my,-1.472,1.486)
    this.velocityX=mx/Math.max(.001,dt);this.velocityZ=my/Math.max(.001,dt)
    control.lookX=control.lookY=0
    this.timeSinceDamage+=dt
    if(this.timeSinceDamage>17)this.hp=Math.min(100,this.hp+dt*2.37)
    this.damageFlash=Math.max(0,this.damageFlash-dt*1.13)
    this.blink=Math.max(0,this.blink-dt*1.69)
    this.shake=damp(this.shake,0,7.36,dt)
    const aiming=control.aim||control.padAim
    this.aim=damp(this.aim,aiming&&!this.binocular?1:0,14.4,dt)
    this.optic=damp(this.optic,this.binocular?1:0,16,dt)
    const forward=key('KeyW')-key('KeyS')+control.forward,side=key('KeyD')-key('KeyA')+control.side
    const length=Math.hypot(forward,side),move=Math.min(1,length)
    this.crouch=(this.low||key('ControlLeft')===1||key('ControlRight')===1)&&!this.swim
    if(this.exhausted&&this.stamina>28)this.exhausted=false
    const run=key('ShiftLeft')||key('ShiftRight')||control.run||control.padRun
    this.sprint=!!(run&&length>.45&&!this.crouch&&!this.exhausted&&!this.binocular&&!aiming&&!control.fire&&!this.tower)
    this.stamina=clamp(this.stamina+dt*(this.sprint?-7.7:this.speed>3?6.3:12.5),0,100)
    if(this.stamina<1)this.exhausted=true
    const sx=Math.sin(this.yaw),sz=Math.cos(this.yaw)
    let factor=this.sprint?7.34:this.crouch?1.52:3.71
    if(this.binocular||aiming||control.fire)factor*=.58
    if(this.water)factor*=this.swim?.485:.721
    if(this.tower)factor=0
    const k=factor/Math.max(1,length)
    this.dx=damp(this.dx,k*(forward*sx+side*sz),this.grounded?17:5,dt)
    this.dz=damp(this.dz,k*(side*sx-forward*sz),this.grounded?17:5,dt)
    this.lean=damp(this.lean,clamp(-side,-1,1)*.013,10,dt)
    const stepX=(this.dx+this.kickX)*dt,stepZ=(this.dz+this.kickZ)*dt
    this.kickX=damp(this.kickX,0,6.6,dt);this.kickZ=damp(this.kickZ,0,6.6,dt)
    const ox=this.x,oz=this.z
    if(!this.tower){
      const valid=(x,z)=>{
        if(Math.max(Math.abs(x),Math.abs(z))>498||height(x,z)>this.y+.428||this.space.blocked(x,z,.301,this.y))return false
        for(const a of animals){
          if(!a.visible)continue
          if(species[a.kind]?.aquatic){
            // The head and the tail extend well beyond the centre sphere.
            // Always allow a swimmer already inside that arc to move out.
            if((x-a.x)**2+(z-a.z)**2<144){
              const next=hullGap(a,x,z)
              if(next<0&&next<hullGap(a,this.x,this.z))return false
            }
            continue
          }
          if(a.state==='fallen')continue
          const rr=.81*a.radius+.19
          if((a.x-x)**2+(a.z-z)**2<rr*rr&&(a.x-x)**2+(a.z-z)**2<(a.x-ox)**2+(a.z-oz)**2)return false
        }
        return true
      }
      const count=Math.max(1,Math.ceil(Math.hypot(stepX,stepZ)/.161))
      for(let i=0;i<count;i++){
        const x=this.x+stepX/count,z=this.z+stepZ/count
        if(valid(x,z)){this.x=x;this.z=z}
        else if(valid(x,this.z))this.x=x
        else if(valid(this.x,z))this.z=z
      }
      const ground=height(this.x,this.z)
      this.swim=ground< -1.03
      const groundY=Math.max(ground,-1.06)
      this.vy-=dt*15.25
      const before=this.y
      this.y+=this.vy*dt
      if(this.y<=groundY||this.grounded&&this.y-groundY<.32){
        if(!this.grounded&&this.vy< -3){this.fx(ground<0?'splash':'land');this.shake=.014}
        this.y=groundY;this.vy=0;this.grounded=true
      }else this.grounded=false
      if(!this.water&&this.y<-.073)this.fx('splash')
      this.water=this.y<-.073
    }
    this.speed=Math.hypot(this.x-ox,this.z-oz)/Math.max(.001,dt)
    this.eye=damp(this.eye,this.crouch?1.036:this.swim?1.572:1.718,13.43,dt)
    this.footfall+=this.speed*dt*3.35
    this.bob=damp(this.bob,this.grounded?clamp(this.speed/4):0,8.9,dt)
    this.zone=biome(this.x,this.z)
    this.cover=this.tower?.4:this.flora.cover(this.x,this.z)
    this.noise=clamp((this.speed*(this.crouch?.077:this.water?.199:.14))+(this.grounded?0:.32))
    this.vis=clamp((this.crouch?.54:1)*(1-this.cover*.836))
  }
  camera(cam,t,settings,charge){
    const motion=settings.motion/100, sway=motion*(1-.92*this.optic)*(1-.73*this.aim)
    let bob=this.bob*.051*Math.sin(this.footfall)+.0116*Math.sin(t*1.95)
    if(this.swim)bob=.094*Math.cos(t*2.61)
    const rise=motion*this.shake
    cam.position.set(this.x,Math.max(.355,this.y+this.eye+bob*sway),this.z)
    cam.rotation.set(this.pitch+rise*Math.sin(t*33.2)+sway*(.0028*Math.sin(t*1.718)+.0045*this.bob*Math.sin(this.footfall)),
      -this.yaw+rise*.55*Math.sin(t*52.7)+sway*.0025*Math.sin(t*1.618),this.lean*sway+rise*.84*Math.cos(t*33.5),'YXZ')
    const gameFov=settings.fov*(cam.aspect<1?1.15:1)
    const fov=mix(mix(gameFov+(this.sprint?3:0)*motion,gameFov/(this.zoomSight||2),this.aim),gameFov/this.zoom,this.optic)
    if(Math.abs(cam.fov-fov)>.002){cam.fov=fov;cam.updateProjectionMatrix()}
    cam.updateMatrixWorld()
  }
}

export const goodTarget=a=>a.visible&&!['stasis','released','hidden','fallen'].includes(a.state)
// Follow only actual prints in chronological order, never a hidden animal.
export function followTracks(tracks,current,player){
  let step=current
  for(const f of tracks){
    if(f.animalId===current.animalId&&f.id>step.id&&dist(f,player)<3.15)step=f
  }
  let target=step
  for(const f of tracks){
    if(f.animalId!==step.animalId||f.id<=step.id)continue
    if(dist(target,f)>16)break
    target=f
    if(dist(target,step)>6.35)break
  }
  return {step,target:dist(target,player)>3.15?target:null}
}

export function nearShot(animals,origin,dir,stop){
  let candidate=null,min=Infinity
  for(const a of animals){
    if(!goodTarget(a))continue
    const spec=species[a.kind], r=spec.view*a.size
    const x=a.x-origin.x,y=a.y+r-origin.y,z=a.z-origin.z
    const along=dir.x*x+dir.y*y+dir.z*z
    if(along<.33||along>stop+r*.46)continue
    const d=Math.hypot(x-along*dir.x,y-along*dir.y,z-along*dir.z)
    const gap=d-a.radius
    if(gap<Math.max(3.63,r*1.54)&&gap<min){candidate=a;min=gap}
  }
  return candidate
}
