import {height,biome,trail} from './terrain.js'
import {clamp,damp,dist,smooth,wrap,PI} from './math.js'

// The ground sampler and model use the same axle anchors in metres.
export const wheelPositions=[[.484,.69],[-.484,.69],[.484,-.69],[-.484,-.69]]
const {sin,cos,hypot,abs,min,max,sign}=Math
export class Rover{
  constructor(space){
    this.space=space
    this.travel=[0,0,0,0];this.elevation=[0,0,0,0]
    this.reset()
  }
  reset(){
    Object.assign(this,{x:0,y:0,z:0,yaw:0,parked:false,riding:false,speed:0,steer:0,slip:0,gas:0,brake:false,spin:0,
      pitch:0,roll:0,lean:0,heave:0,velocity:0,vibration:0,viewYaw:0,viewTilt:.288,viewWait:0,chase:5.7,
      rotation:0,stopTime:0,driveNoise:0,road:0,collided:false,accel:0,freeLook:false,zoom:1})
    this.travel.fill(0)
  }
  passable(x,z,yaw,animals,margin=0){
    if(abs(x)>496.8||abs(z)>496.8)return false
    const sx=sin(yaw),sz=cos(yaw),cy=height(x,z)
    if(cy<-.24)return false
    for(const n of [-.51,.51]){
      const xx=x+n*sx,zz=z-n*sz,hy=height(xx,zz)
      if(hy<-.31||abs(hy-cy)>.38||this.space.blocked(xx,zz,.635+margin,hy))return false
    }
    for(const a of animals){
      if(!a.visible)continue
      const x0=a.x-x,z0=a.z-z
      if(abs(x0)>6||abs(z0)>6)continue
      const n=clamp(sx*x0-sz*z0,-.55,.55)
      const gap2=(x0-n*sx)**2+(z0+n*sz)**2
      const limit2=(.685+a.radius+margin)**2
      if(gap2>=limit2)continue
      // An animal can move inside the parked rider's clearance between ticks.
      // Allow only outward or tangential steps which do not deepen that overlap.
      if(!this.riding||margin!==0||(x===this.x&&z===this.z))return false
      const dx=a.x-this.x,dz=a.z-this.z
      if(dx*(x-this.x)+dz*(z-this.z)>0)return false
      const u=sin(this.yaw),v=cos(this.yaw),old=clamp(u*dx-v*dz,-.55,.55)
      const previous2=(dx-u*old)**2+(dz+v*old)**2
      if(previous2>=limit2||gap2<previous2-1e-10)return false
    }
    return true
  }
  park(p,animals,initial=false){
    let best=null,high=-1e3
    for(const length of initial?[3.4,4.4,5.7]:[0,1.52,3.2,5.1,6.8]){
      const count=length?16:1
      for(let j=0;j<count;j++){
        const angle=p.yaw+(initial?2.16:0)+Math.ceil(j/2)*(j%2?1:-1)*PI/8
        const x=p.x+length*sin(angle),z=p.z-length*cos(angle)
        for(const shift of [0,.38,-.38,.83,-.83,1.57,-1.57,PI]){
          const yaw=wrap(p.yaw+shift)
          let score=14-length*.86-abs(shift)*1.62-(initial?j*.51:0)
          if(score+9<high||!this.passable(x,z,yaw,animals,.04))continue
          if(!initial&&length>1&&this.space.occluded?.({x:p.x,y:p.y+1.24,z:p.z},{x,y:height(x,z)+1.2,z}))continue
          for(let k=1;k<=9;k++){
            if(!this.passable(x+k*sin(yaw),z-k*cos(yaw),yaw,animals))break
            score+=1
          }
          if(score>high){
            high=score;best={x,z,yaw}
            if(high>22.995)break
          }
        }
      }
      if(high>21.5-length*.86)break
    }
    if(!best)return false
    this.reset();Object.assign(this,best);this.parked=true
    this.suspension(.016,true)
    return true
  }
  mount(p,animals){
    if(p.swim||p.tower)return false
    if(!this.parked||dist(this,p)>2.94){
      if(!this.park(p,animals))return false
    }
    this.riding=true
    p.warp(this.x,this.z,this.yaw,this.y)
    p.blink=.38;p.sprint=false;p.aim=0;p.lean=0;p.shake=0;p.noise=.8
    this.viewYaw=0;this.viewTilt=.288;this.chase=5.7;this.viewWait=0;this.stopTime=0
    return true
  }
  unmount(p,animals){
    this.speed=this.slip=this.gas=this.lean=this.steer=0
    this.brake=false
    for(const r of [1.48,2.1,2.9,3.8]){
      for(const delta of [PI/2,-PI/2,1.07,-1.07,2.19,-2.19,0,PI,.47,-.47,2.7,-2.7]){
        const x=this.x+sin(this.yaw+delta)*r,z=this.z-cos(this.yaw+delta)*r,y=height(x,z)
        if(y<-.22||abs(y-this.y)>1.4||this.space.blocked(x,z,.37,y)||animals.some(a=>a.visible&&dist(a,{x,z})<a.radius+.35))continue
        if(this.space.occluded?.({x:this.x,y:this.y+1.04,z:this.z},{x,y:y+1.04,z}))continue
        p.warp(x,z,wrap(this.yaw+this.viewYaw));p.blink=.25
        this.riding=false;this.suspension(.016,true)
        return true
      }
    }
    return false
  }
  suspension(dt,instant=false){
    const l=this.elevation,s=sin(this.yaw),c=cos(this.yaw)
    for(let i=0;i<4;i++){
      const [x,z]=wheelPositions[i]
      l[i]=height(this.x-x*c+z*s,this.z-x*s-z*c)
    }
    const ground=(l[0]+l[1]+l[2]+l[3])*.25
    const pitch=-Math.atan2(l[0]+l[1]-l[2]-l[3],2*1.38)
    const roll=Math.atan2(l[0]+l[2]-l[1]-l[3],2*.968)
    if(instant){
      this.pitch=pitch;this.roll=roll;this.y=ground;this.velocity=0
    }else{
      const k=dt*24
      this.velocity=(this.velocity+(ground-this.y)*24*k)/(1+1.44*k+k*k)
      this.y=clamp(this.y+this.velocity*dt,ground-.047,ground+.079)
      this.pitch=damp(this.pitch,pitch-clamp(this.accel*.0028,-.042,.035),19,dt)
      this.roll=damp(this.roll,roll-this.lean*.27,18,dt)
    }
    const xTilt=sin(this.roll),zTilt=-sin(this.pitch)
    for(let i=0;i<4;i++){
      const [x,z]=wheelPositions[i]
      this.travel[i]=clamp(l[i]-this.y-x*xTilt-z*zTilt,-.105,.105)
    }
  }

  update(dt,p,input,animals,settings){
    const held=k=>Number(input.keys.has(k))
    const turn=clamp(held('KeyD')-held('KeyA')+input.side,-1,1)
    const power=clamp(held('KeyW')-held('KeyS')+input.forward,-1,1)
    const speed0=this.speed
    const pace=abs(speed0)
    this.brake=!!(held('Space')||input.padBrake||input.braking||power*speed0<-.32)
    this.gas=damp(this.gas,this.brake?0:abs(power),11,dt)
    this.road=trail(this.x,this.z)
    const wet=height(this.x,this.z)<.06
    const maxSpeed=wet?8:17.65+this.road*4.25
    const rolling=power===0?2.16+pace*.093:.14
    const pull=power>0?8.64*(1-(pace/maxSpeed)**1.68):power<0?5.83*(1-(pace/6.57)**1.55):0
    let speed=speed0
    if(this.brake||power===0){
      speed-=sign(speed)*min(pace,dt*(this.brake?17.32:rolling))
    }else{
      const hill=clamp(sin(this.pitch)*10.13,-4.2,3.8)
      speed+=dt*(power*pull+hill*.794-sign(speed)*rolling)
    }
    this.speed=clamp(speed,-6.8,22.64)
    this.accel=damp(this.accel,(this.speed-speed0)/dt,11,dt)
    const slow=smooth(2,18,pace)
    this.steer=damp(this.steer,-turn*(.557-.381*slow),10,dt)
    this.rotation=damp(this.rotation,clamp(-Math.tan(this.steer)*this.speed/1.53,-1.7,1.7),15-6*slow,dt)
    this.lean=damp(this.lean,clamp(this.rotation*this.speed*.0097,-.196,.196),7,dt)
    this.slip=damp(this.slip,clamp((abs(this.rotation)*pace-11)*.043+(this.brake&&pace>4?.51:0)),9,dt)
    const steps=max(1,Math.ceil(abs(this.speed)*dt/.18))
    this.collided=false
    let path=0
    for(let i=0;i<steps;i++){
      const delta=this.speed*dt/steps,angle=wrap(this.yaw+this.rotation*dt/steps)
      const x=this.x+sin(angle)*delta,z=this.z-cos(angle)*delta
      let tx=x,tz=z
      if(!this.passable(x,z,angle,animals)){
        if(this.passable(x,this.z,angle,animals)&&abs(x-this.x)>=.47*abs(delta))tz=this.z
        else if(this.passable(this.x,z,angle,animals)&&abs(z-this.z)>=.47*abs(delta))tx=this.x
        else{
          this.speed=0;this.collided=pace>3
          this.rotation=0;this.vibration=max(this.vibration,min(.14,pace*.012))
          break
        }
        this.speed*=.96
      }
      path+=sign(delta)*hypot(tx-this.x,tz-this.z)
      this.x=tx;this.z=tz;this.yaw=angle
    }
    this.spin=wrap(this.spin+path/.344)
    this.suspension(dt)
    this.vibration=damp(this.vibration,0,9,dt)
    const mx=input.lookX*.0036+(held('ArrowRight')-held('ArrowLeft')+input.stickRX)*2.77*dt
    const my=input.lookY*.00314+(held('ArrowDown')-held('ArrowUp')+input.stickRY)*2.094*dt
    if(abs(mx)+abs(my)>.0001){
      this.viewYaw=wrap(this.viewYaw+mx*settings.sensitivity)
      this.viewTilt=clamp(this.viewTilt+my*(settings.invert?-1:1)*settings.sensitivity,-.102,.96)
      this.viewWait=1.07
      input.lookX=input.lookY=0
    }
    this.viewWait-=dt
    if(this.viewWait<0&&pace>.72){
      this.viewYaw=damp(this.viewYaw,0,5.6,dt)
      this.viewTilt=damp(this.viewTilt,.293+.092*slow,3.1,dt)
    }
    // The herd hears the engine, but encounters and collection use the real
    // location of the rider, never the offset chase camera.
    p.x=this.x;p.z=this.z;p.y=this.y;p.yaw=wrap(this.yaw+this.viewYaw)
    p.noise=clamp(.65+.13*this.gas+.24*slow)
    p.vis=1;p.cover=0;p.speed=abs(path)/dt;p.zone=biome(p.x,p.z)
    p.grounded=true;p.vy=0;p.sprint=false;p.lean=0;p.shake=0;p.binocular=false;p.optic=0;p.aim=0
    p.timeSinceDamage+=dt
    if(p.timeSinceDamage>17)p.hp=min(100,p.hp+dt*2.37)
    p.stamina=min(100,p.stamina+dt*11)
    p.blink=max(0,p.blink-2.4*dt)
    p.damageFlash=max(0,p.damageFlash-1.13*dt)
  }
}
