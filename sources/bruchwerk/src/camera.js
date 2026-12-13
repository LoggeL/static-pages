import {V,X,Y,Z,cameraFrame,perspective,unprojectRay,clamp,damp,vec} from './math.js'

// The frustum, rather than the distance, adapts to a portrait display. Moving
// back behind the perimeter sheds would block the building on narrow phones.
export class Camera {
  constructor(){
    this.shake=1
    this.center=V()
    this.goal=V()
    this.keys=new Set()
    this.resetNeeded=true
  }
  home(site,instant=false){
    this.site=site
    this.goal.fromArray(site.aim)
    this.yawTarget=site.yaw
    this.pitchTarget=site.pitch
    this.zoomTarget=1
    if(instant){
      this.center.copy(this.goal)
      this.yaw=this.yawTarget;this.pitch=this.pitchTarget;this.zoom=1
    }
    this.resetNeeded=true
  }
  wheel(delta){
    this.zoomTarget=clamp(this.zoomTarget*Math.exp(delta*.00105),this.site.city?12/this.site.distance:.218,this.site.city?1496/this.site.distance:1.75)
    this.resetNeeded=true
  }
  pan(dx,dy,frame=this.frame){
    const scale=2*this.site.distance*this.zoom*frame.t/innerHeight
    this.goal.addScaledVector(frame.right,-dx*scale).addScaledVector(frame.up,dy*scale)
    this.confine()
    this.resetNeeded=true
  }
  confine(){
    const s=this.site
    const [x,z]=s.pan||[Math.max(13,s.width*.55),12]
    this.goal.x=clamp(this.goal.x,-x,x)
    this.goal.z=clamp(this.goal.z,-z,z)
    this.goal.y=clamp(this.goal.y,.36,Math.max(20,s.height))
  }
  focus(p,distance,pitch){
    this.goal.copy(p)
    this.confine()
    this.zoomTarget=clamp(distance/this.site.distance,this.site.city?12/this.site.distance:.218,this.site.city?1496/this.site.distance:1.75)
    if(pitch!==undefined)this.pitchTarget=pitch
    this.resetNeeded=true
  }
  overview(){
    const [w,d]=this.site.pan
    const aspect=innerWidth/innerHeight
    const half=Math.min(1.16,Math.max(Math.tan(.353),this.site.width/(2*this.site.distance*aspect)*.975))
    const portrait=aspect<.94
    const distance=Math.max(w/aspect,d)*(portrait?1.09:1.41)/half
    this.focus(V(0,8,portrait?0:42),distance,1.49)
    this.yawTarget=Math.round(this.yaw/(Math.PI*2))*Math.PI*2
  }
  visit(lot){
    const h=lot.height*(1-.71*clamp(lot.mass?lot.cleared/lot.mass:0))
    const dist=lot.type==='D'?90:Math.max(48,43+h*1.075)
    this.focus(V(lot.x,Math.max(2,h*.41),lot.z),dist,.53)
  }
  orbit(dx,dy){
    const speed=Math.min(.01,5.5/Math.max(620,innerWidth))
    this.yawTarget-=dx*speed
    this.pitchTarget=clamp(this.pitchTarget+dy*speed,-.135,1.49)
    this.resetNeeded=true
  }
  get moving(){
    return this.resetNeeded||this.keys.size>0||Math.abs(this.zoom-this.zoomTarget)>.0004||Math.abs(this.pitch-this.pitchTarget)>.0001||
      Math.abs(this.yaw-this.yawTarget)>.0001||this.center.distanceToSquared(this.goal)>.00001
  }
  // Valley walls and the rear embankment are scenery. Keep the line
  // of sight over their crests while orbiting low beside the reservoirs.
  clearBanks(aim,yaw,pitch,distance){
    const multi=this.site.stages===2,surge=this.site.surge
    const width=multi?32:surge?22:11.2
    const back=multi?-61.2:surge?-31.6:-22.4,front=multi?72:surge?27:22.3
    const dx=Math.sin(yaw),dz=Math.cos(yaw)
    const reach=distance*Math.cos(pitch)
    const cross=(along,edge,level)=>{
      if(along<.5||along>reach||edge<=0)return
      const factor=clamp((reach-along)/2)*clamp(edge/3)
      const needed=Math.atan2(level+1.7-aim.y,along)
      pitch+=Math.max(0,needed-pitch)*factor
    }
    if(Math.abs(dx)>.01){
      const t=(Math.sign(dx)*width-aim.x)/dx,z=aim.z+dz*t
      const level=multi?5+6*clamp((28-z)/7)+6*clamp((-15-z)/7):surge?3.5+4.52*clamp((4-z)/5):10.18
      cross(t,Math.min(z-back+4,front-z+4),level)
    }
    if(dz<-.01){
      const t=(back-aim.z)/dz
      cross(t,width+5-Math.abs(aim.x+dx*t),multi?17:surge?10.83:11.4)
    }
    return Math.min(1.49,pitch)
  }
  update(dt,t,kick=0){
    const held=this.keys
    const down=(a,b)=>+(held.has(a)||held.has(b))
    const dx=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')
    const dy=down('KeyW','ArrowUp')-down('KeyS','ArrowDown')
    if(this.site.city){
      const cross=+held.has('KeyD')-held.has('KeyA')
      const along=+held.has('KeyW')-held.has('KeyS')
      const rise=+held.has('KeyE')-held.has('KeyQ')
      const s=Math.sin(this.yaw),c=Math.cos(this.yaw)
      const speed=(held.has('ShiftLeft')?2:1)*dt*Math.min(112,12+this.zoom*this.site.distance*.38)
      this.goal.addScaledVector(V(c*cross-s*along,rise*.52,-s*cross-c*along),speed)
      this.confine()
    }
    const turn=this.site.city?+held.has('ArrowRight')-held.has('ArrowLeft'):dx
    const tilt=this.site.city?+held.has('ArrowUp')-held.has('ArrowDown'):dy
    this.yawTarget+=turn*dt*1.36
    this.pitchTarget=clamp(this.pitchTarget+tilt*dt*1.05,-.135,1.49)
    if(held.has('Equal')||held.has('NumpadAdd'))this.wheel(-dt*1150)
    if(held.has('Minus')||held.has('NumpadSubtract'))this.wheel(dt*1150)
    const factor=this.site.city&&Math.abs(this.zoom-this.zoomTarget)>.12?8:21
    this.yaw=damp(this.yaw,this.yawTarget,21,dt)
    this.pitch=damp(this.pitch,this.pitchTarget,21,dt)
    this.zoom=damp(this.zoom,this.zoomTarget,Math.min(factor,16),dt)
    this.center.lerp(this.goal,1-Math.exp(-dt*factor))
    const site=this.site,aspect=innerWidth/innerHeight
    const half=Math.max(Math.tan(.353),site.width/(2*site.distance*aspect)*.975)
    const fov=2*Math.atan(Math.min(1.16,half))
    const bump=kick*this.shake
    const aim=this.center.clone().add(V(Math.sin(t*82)*.083,Math.sin(t*71)*.14,Math.cos(t*87)*.081).multiplyScalar(bump))
    let pitch=this.pitch+Math.cos(t*64)*.0031*bump
    const yaw=this.yaw+.0027*Math.sin(t*77)*bump
    const dist=this.zoom*site.distance*Math.max(1,half/1.16)*(1-bump*.012)
    if(site.water)pitch=this.clearBanks(aim,yaw,pitch,dist)
    const eye=aim.clone().addScaledVector(V(Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)),dist)
    eye.y=Math.max(.68,eye.y)
    this.frame=perspective(cameraFrame(eye,aim),fov,aspect,site.city?clamp(dist*.003,.14,1.5):.16,site.city?2470:480)
    this.frame.focusDistance=eye.distanceTo(aim)
    this.resetNeeded=false
    return this.frame
  }
  visible(p,r){
    const f=this.frame,v=p.clone().sub(f.eye),d=-v.dot(f.back)
    return d>-r&&Math.abs(v.dot(f.right))<f.t*f.aspect*d+r&&Math.abs(v.dot(f.up))<f.t*d+r
  }
  ray(x,y){
    return unprojectRay(this.frame,x/innerWidth*2-1,1-y/innerHeight*2)
  }
  plane(x,y,depth){
    const ray=this.ray(x,y)
    return this.frame.eye.clone().addScaledVector(ray,depth/Math.max(.1,-ray.dot(this.frame.back)))
  }
  hit(k,x,y,tool){
    const direction=this.ray(x,y)
    const frame=this.frame
    let hit=k.ray(frame.eye,direction,true)
    const range=this.site.range||23
    // A stroke starting in the street belongs to the foreground block.
    // Avoid projecting its entire cutting plane onto a distant facade.
    const distant=this.site.city&&tool===4&&hit&&-direction.dot(frame.back)*hit.distance>this.center.distanceTo(frame.eye)+17
    if(!hit||distant||!hit.part&&(tool===4||Math.hypot(hit.point.x,hit.point.z)>range)){
      const p=this.plane(x,y,this.center.distanceTo(frame.eye))
      if(Math.hypot(p.x,p.z)>range||p.y>Math.max(31,this.site.height+9)||p.y<-.01)return null
      hit={point:p,distance:p.distanceTo(frame.eye),normal:direction.clone().negate(),part:null,air:true}
    }
    if(tool===2&&hit.air)hit.point.y=this.site.height
    hit.dir=direction
    return hit
  }
}
