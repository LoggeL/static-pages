import * as T from 'three'
import {rand,clamp,smooth,TAU} from './math.js'
import {height} from './terrain.js'

// A short-lived spray of ballistic drops and a slower, wind-driven cloud
// of fine material. All impacts share one dynamic buffer and one draw call.
export function surfaceFX(scene,env){
  const max=540,random=rand(99241)
  const geometry=new T.BufferGeometry()
  const position=new T.BufferAttribute(new Float32Array(max*3),3).setUsage(T.DynamicDrawUsage)
  const meta=new T.BufferAttribute(new Float32Array(max*4),4).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position',position);geometry.setAttribute('particle',meta)
  const uniforms={...env.uni,scalePx:{value:0}}
  const shader=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,
    vertexShader:`
      attribute vec4 particle;
      uniform float scalePx;
      varying vec4 p;
      void main(){
        vec4 v=modelViewMatrix*vec4(position,1.);
        gl_Position=projectionMatrix*v;
        float px=scalePx*particle.x*projectionMatrix[1][1]/max(.11,-v.z);
        gl_PointSize=clamp(px,1.,154.);
        p=vec4(particle.yzw,smoothstep(.12,1.58,px)*smoothstep(.15,.55,-v.z));
      }`,
    fragmentShader:`
      uniform float uDay,uWarm;
      uniform vec3 uHazeLight;
      varying vec4 p;
      void main(){
        vec2 uv=gl_PointCoord*2.-1.;
        float t=p.x,d=dot(uv,uv),alpha;
        vec3 col;
        float seed=p.z;
        if(p.y>.5){
          uv.x+=.253*seed*uv.y;
          float d2=dot(uv*vec2(1.43,1.),uv*vec2(1.43,1.));
          float gloss=1.-smoothstep(.01,.17,dot(uv+.22,uv+.22));
          float rim=smoothstep(.24,.74,d2);
          col=mix(vec3(.29,.57,.65),uHazeLight*(1.12+gloss*2.3),.5+.39*rim+.27*gloss);
          alpha=(1.-smoothstep(.49,1.,d2))*(.32+.51*rim+.61*gloss)*(1.-smoothstep(.61,1.,t));
        }else{
          d+=.073*sin(uv.x*9.+seed*9.+t*3.)*cos(uv.y*11.+t)*smoothstep(.05,.6,d);
          col=mix(vec3(.29,.19,.09),vec3(.69,.51,.31),.48+.38*seed);
          alpha=pow(max(0.,1.-d),2.)*(1.-t)*(.22+.11*seed);
        }
        col*=vec3(1.+.22*uWarm,1.,1.-.22*uWarm)*(.203+.797*uDay);
        gl_FragColor=vec4(col,alpha*p.w);
      }`
  })
  const mesh=new T.Points(geometry,shader)
  mesh.frustumCulled=mesh.visible=false
  mesh.renderOrder=7;scene.add(mesh)
  const particles=[]
  let nextStroke=0,last=-1,side=1
  function burst(x,z,strength=1,water=false,reach=0,yaw=0){
    const y=water?0:height(x,z)
    const n=Math.ceil((water?64+reach*118:32+reach*9)*strength)
    for(let i=0;i<n&&particles.length<max;i++){
      const m=random(),angle=random()*TAU
      const u=Math.cos(angle),v=Math.sin(angle)
      const width=(water?.087:.62)*Math.sqrt(strength)*random()
      const along=reach*(random()-.45)*2.87
      const xx=x+u*(width+reach*.86)+Math.sin(yaw)*along
      const zz=z+v*(width+reach*.86)+Math.cos(yaw)*along
      if(water&&reach&&height(xx,zz)>.05)continue
      const v0=(water?.61+1.89*m:.54+1.33*m)*Math.sqrt(strength)
      const vy=water?(1.8+(3.74+1.43*reach)*(1.-m)*random())*Math.sqrt(strength):.27+random()*.81
      const life=water?.214*vy:.745+random()*.683
      const radius=water?(.019+(.067+.092*reach)*random()**3)*Math.sqrt(strength):(.29+.68*random())*strength
      particles.push({x:xx,z:zz,y:(reach&&!water?height(xx,zz):y)+.031,vx:u*v0,vz:v*v0,vy,life,water,radius,seed:random()*2-1,age:0})
    }
  }
  const trails=new WeakMap()
  function spray(dt,player,time,rigs){
    for(const d of rigs.values()){
      if(!d.spec.aquatic||!d.mesh.visible)continue
      const a=d.a
      if(!a?.visible||(a.x-player.x)**2+(a.z-player.z)**2>72*72)continue
      const large=d.spec.waterline>.8
      let trail=trails.get(a)
      if(!trail||trail.time>time||time-trail.time>.45||trail.generation!==a.generation){
        trail={fraction:0,generation:a.generation,fallen:false}
        trails.set(a,trail)
      }
      trail.time=time
      if(a.state==='fallen'&&!trail.fallen&&a.age>.32){
        trail.fallen=true
        if(a.age<.8)burst(a.x,a.z,large?.86:.68,true,a.radius,a.yaw)
      }
      const push=smooth(1.2,.89*d.spec.speed,a.speed)
      if(!push)continue
      // Emit droplets at the two shoulders of the bow wave. Keeping the
      // fractional count avoids tying the rate of spray to the frame rate.
      trail.fraction+=dt*push*(large?243:176)*(env.quality===0?.53:1)
      let count=Math.floor(trail.fraction)
      trail.fraction-=count
      const s=Math.sin(a.yaw),c=Math.cos(a.yaw),size=a.size
      while(count-->0&&particles.length<max){
        const side=random()<.5?-1:1
        const reach=(large?2.36:.77)*(1+random()*.91)
        const across=side*((large?.683:.61)+.31*random())
        const x=a.x+size*(s*reach+c*across),z=a.z+size*(c*reach-s*across)
        const rise=(.82+2.42*random())*push*(large?1:.86)
        const vx=side*(.4+1.79*random())*push,vz=a.speed*(.04+random()*.23)
        particles.push({x,y:.038,z,vx:s*vz+c*vx,vy:rise,vz:c*vz-s*vx,
          life:.214*rise,water:true,radius:(.014+.079*random()**3)*size,seed:random()*2-1,age:0})
      }
    }
  }
  function update(dt,player,riding,time,menu,rigs){
    if(menu||time<last){particles.length=0;nextStroke=0}
    if(!menu&&rigs&&time>last)spray(dt,player,time,rigs)
    last=time
    if(!menu&&!riding&&player.water&&player.speed>.54&&time>=nextStroke){
      const pace=clamp(player.speed/3.5)
      const a=player.yaw+side*(player.swim?.81:1.04)
      side=-side;nextStroke=time+(player.swim?.61:.48)-.24*pace
      burst(player.x+Math.sin(a)*.64,player.z-Math.cos(a)*.64,(player.swim?.155:.091)+.19*pace,true)
    }
    let i=0
    for(let j=particles.length-1;j>=0;j--){
      const a=particles[j]
      a.age+=dt
      const t=a.age/a.life
      if(t>=1){particles.splice(j,1);continue}
      const u=a.age,vel=a.water?u:(1-Math.exp(-1.68*u))*.596,drift=a.water?0:.18*u*u
      const x=a.x+a.vx*vel+drift*env.wind.x,z=a.z+a.vz*vel+drift*env.wind.z
      const y=a.y+a.vy*u-(a.water?4.905:.13)*u*u
      position.setXYZ(i,x,y,z)
      meta.setXYZW(i++,a.radius*(a.water?1:.56+1.8*t),t,+a.water,a.seed)
    }
    mesh.visible=i>0;geometry.setDrawRange(0,i)
    if(i>0){
      position.needsUpdate=meta.needsUpdate=true
      uniforms.scalePx.value=.5*Math.min(innerHeight*devicePixelRatio,1914)
    }
  }
  return {burst,update}
}
