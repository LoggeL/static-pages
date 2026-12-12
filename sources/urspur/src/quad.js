import * as T from 'three'
import {makeQuad} from './quad-model.js'
import {Rover} from './vehicle.js'
import {height} from './terrain.js'
import {decals} from './effects.js'
import {v3,rand,clamp,smooth,damp,dist,col,PI} from './math.js'

const {sin,cos,hypot,abs,min,max}=Math
function tread(){
  const c=document.createElement('canvas'),s=128;c.width=c.height=s
  const p=c.getContext('2d')
  const cut=p.createLinearGradient(0,0,s,0)
  ;['#fff0','#fffa','#ffffffff','#fffa','#fff0'].forEach((a,i)=>cut.addColorStop(i*.25,a))
  p.fillStyle=cut;p.fillRect(0,0,s,s)
  p.globalCompositeOperation='destination-out'
  p.lineWidth=7;p.strokeStyle='#fff9'
  for(let i=-1;i<4;i++){
    p.beginPath();p.moveTo(-2,46*i);p.lineTo(64,46*i+24);p.lineTo(130,46*i);p.stroke()
  }
  p.fillStyle='#fffb'
  const rnd=rand(63)
  for(let i=0;i<420;i++)p.fillRect(s*rnd(),s*rnd(),rnd()*6,rnd()*6)
  return new T.CanvasTexture(c)
}

function dust(group){
  const count=140,geom=new T.BufferGeometry(),pts=[],rng=rand(546)
  const pos=new T.Float32BufferAttribute(new Float32Array(count*3),3)
  const size=new T.Float32BufferAttribute(new Float32Array(count*2),2)
  geom.setAttribute('position',pos);geom.setAttribute('phase',size)
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{bias:{value:1},shade:{value:1}},
    vertexShader:`
    uniform float bias;
    attribute vec2 phase;
    varying vec2 info;
    void main(){
      vec4 mv=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(bias*(.23+1.23*phase.x)/(-mv.z),1.,112.);
      info=phase;
    }
    `,
    fragmentShader:`
    varying vec2 info;
    uniform float shade;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      float t=info.x;
      float ring=max(0.,1.-dot(p,p));
      float ripple=.92+.05*sin(17.*p.y+t)+.07*sin(8.*p.x+12.*p.y);
      vec3 tint=mix(vec3(.413,.284,.154),vec3(.69,.814,.915),info.y);
      gl_FragColor=vec4(tint*shade,ring*ring*(1.-t)*(1.-t)*ripple*.327);
    }`})
  const m=new T.Points(geom,mat);m.frustumCulled=m.visible=false;group.add(m)
  let amount=0
  return {clear(){pts.length=0;amount=0},step(dt,q,day,night){
    const speed=abs(q.speed),u=sin(q.yaw),v=cos(q.yaw)
    const wet=height(q.x,q.z)<.02
    if(q.riding&&speed>1.2)amount+=dt*min(113,(3.7*speed+15*q.slip)*(wet?1.8:1))
    while(amount>=1){
      amount--
      const w=(rng()>.5?1:-1)*(.51+.1*rng())
      const d=(.54+.34*rng())*(q.speed<0?-1:1)
      const x=q.x-u*d+v*w,z=q.z+v*d+u*w
      if(pts.length<count)pts.push({x,y:height(x,z)+.08,z,u:-u*q.speed*.119+v*w*.95,
        v:v*q.speed*.119+u*w*.95,vy:.44+rng()*(wet?4.7:1.074),age:0,life:wet?.433:.63+.57*rng(),wet:+wet})
    }
    let i=0
    for(let j=pts.length-1;j>=0;j--){
      const a=pts[j];a.age+=dt
      if(a.age>=a.life){pts.splice(j,1);continue}
      a.x+=a.u*dt;a.y+=a.vy*dt;a.z+=a.v*dt;a.vy-=dt*(a.wet?15:.81)
      pos.setXYZ(i,a.x,a.y,a.z);size.setXY(i++,a.age/a.life,a.wet)
    }
    m.visible=i>0;geom.setDrawRange(0,i);pos.needsUpdate=size.needsUpdate=true
    mat.uniforms.bias.value=Math.min(innerHeight*.71,1200);mat.uniforms.shade.value=.21+.71*day
  }}
}
export class Quad extends Rover{
  constructor(scene,env,space){
    super(space)
    this.env=env;this.layer=new T.Group();scene.add(this.layer)
    const {root,update}=makeQuad(env)
    this.layer.add(root);this.root=root;this.animate=update
    this.layer.visible=false
    this.mud=decals(this.layer,tread(),450)
    this.dust=dust(this.layer);this.prints=[]
    this.trackPos=null;this.tone=col(0x302319)
    this.pivot=v3();this.dir=v3();this.goal=v3()
  }
  clear(){
    this.reset();this.prints.length=0;this.trackPos=null;this.dust.clear()
    this.layer.visible=false;this.env.uni.lamp.value.w=0
  }
  render(dt,time,menu,p){
    const {root,env}=this
    const light=env.uni.lamp.value,night=1-smooth(.03,.89,env.daylight.value)
    this.layer.visible=this.parked&&!menu
    light.w=0
    if(!this.layer.visible)return
    const u=sin(this.yaw),v=cos(this.yaw)
    root.visible=dist(this,p)<152
    if(root.visible){
      root.position.set(this.x,this.y+.007,this.z)
      root.rotation.set(this.pitch,PI-this.yaw,this.roll,'YXZ')
      this.animate({time,speed:this.speed,steer:this.steer,spin:this.spin,rider:this.riding,braking:this.brake,
        night,lean:this.lean,travel:this.travel})
    }
    if(this.riding){
      light.set(this.x+u*.88,this.y+.839-this.pitch*.77,this.z-v*.88,night)
      env.uni.beamDir.value.set(u,-.139-this.pitch,-v).normalize()
      const last=this.trackPos
      if(!last||dist(last,this)>.268){
        const span=last?dist(last,this):0
        if(span>0&&span<2.1&&height(this.x,this.z)>0){
          const alpha=.155+.186*this.road+this.slip*.113
          for(const s of [-1,1]){
            this.prints.push({x:(last.x+this.x)*.5+s*v*.484-u*.67,z:(last.z+this.z)*.5+s*u*.484+v*.67,
              yaw:PI-this.yaw,l:span+.056,t:time,alpha})
          }
          if(this.prints.length>440)this.prints.splice(0,2)
        }
        this.trackPos={x:this.x,z:this.z}
      }
    }else this.trackPos=null
    if(this.prints.length){
      while(this.prints.length&&time-this.prints[0].t>57)this.prints.shift()
      for(const item of this.prints){
        if(dist(item,p)>63)continue
        this.mud.place(item.x,item.z,.364,item.l,item.yaw,this.tone,item.alpha*smooth(57,36,time-item.t),.031)
      }
      this.mud.finish()
    }else this.mud.finish()
    this.dust.step(dt,this,env.daylight.value,night)
  }
  camera(cam,dt,t,s){
    const yaw=this.yaw+this.viewYaw,speed=abs(this.speed),f=smooth(2,20,speed)
    const h=this.y+1.21+.047*f
    const arc=this.viewTilt+clamp(this.pitch,-.2,.26)*cos(this.viewYaw)*.733
    const maxLength=(5.57+f*.761)*this.zoom
    this.pivot.set(this.x,h,this.z)
    const direction=(a)=>this.dir.set(-sin(yaw)*cos(a),sin(a),cos(yaw)*cos(a))
    let safe=maxLength,angle=arc
    for(let i=0;i<4;i++){
      const cap=this.space.march(this.pivot,direction(angle),maxLength+.32)-.32
      safe=Math.max(1.106,cap)
      if(safe>maxLength*.64||angle>.85||i===3)break
      angle+=.212
    }
    this.chase=min(safe,damp(this.chase,safe,7,dt))
    cam.position.copy(this.pivot).addScaledVector(this.dir,this.chase)
    cam.position.y=max(cam.position.y,height(cam.position.x,cam.position.z)+.49)
    const shake=(.012*f+.33*this.vibration)*s.motion/100
    cam.position.y+=shake*sin(42*t)
    this.goal.copy(this.pivot)
    this.goal.y+=.152+.46*f
    this.goal.x+=sin(yaw)*.792
    this.goal.z-=cos(yaw)*.792
    cam.lookAt(this.goal)
    cam.rotateZ(.33*this.lean*s.motion/100+shake*.45*sin(t*34))
    const fov=clamp(s.fov*.851,49,71)+f*5.1+(cam.aspect<1?15:0)+smooth(4,1,this.chase)*18
    if(abs(cam.fov-fov)>.002){cam.fov=fov;cam.updateProjectionMatrix()}
    cam.updateMatrixWorld()
  }
}
